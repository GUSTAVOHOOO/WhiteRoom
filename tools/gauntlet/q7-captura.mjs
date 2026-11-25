import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import sharp from 'sharp';
import { avaliarHoraDia, formatarHora } from '../../src/scripts/quarto/hora-dia.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DOCS_Q7_DIR = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q7');
const IDEIAS_DIR =
	process.env.WR_Q7_IDEIAS_DIR ||
	path.resolve('C:/Users/Windows 11/Documents/WhiteRoom/ideias/q7-p1');

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4427);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const MIN_RAM_LIVRE_BYTES = 1.5 * 1024 * 1024 * 1024;
const MAX_ESPERA_RAM_MS = 20 * 60 * 1000;
const LIMITE_SCRIPT_MS = 5 * 60 * 1000;

const CLIMAS_4 = [
	{ id: '0800', hora: 8.0, label: '08:00 · Manhã' },
	{ id: '1230', hora: 12.5, label: '12:30 · Meio-dia (P1)' },
	{ id: '1745', hora: 17.75, label: '17:45 · Fim de tarde' },
	{ id: '2300', hora: 23.0, label: '23:00 · Noite branca' },
];

const MIME_TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'application/javascript; charset=utf-8',
	'.mjs': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.webp': 'image/webp',
	'.json': 'application/json; charset=utf-8',
};

const inicioScript = Date.now();
const timerLimite = setTimeout(() => {
	console.error('ERRO: q7-captura excedeu o limite de 5 minutos.');
	process.exit(1);
}, LIMITE_SCRIPT_MS);
timerLimite.unref();

async function aguardarRamLivre(etapa) {
	const inicio = Date.now();
	while (true) {
		const livre = os.freemem();
		const gb = (livre / 1073741824).toFixed(2);
		if (livre >= MIN_RAM_LIVRE_BYTES) {
			console.log(`  [RAM ${etapa}] livre: ${gb} GB`);
			return;
		}
		if (Date.now() - inicio >= MAX_ESPERA_RAM_MS) {
			throw new Error(`RAM livre abaixo de 1,5 GB por 20 min em ${etapa} (${gb} GB).`);
		}
		console.log(`  [RAM ${etapa}] livre ${gb} GB < 1,50 GB — aguardando 60 s...`);
		await new Promise((r) => setTimeout(r, 60_000));
	}
}

function subirServidor(distInicial, porta) {
	let distAtual = distInicial;
	const server = http.createServer((req, res) => {
		const rawPath = (req.url ?? '/').split('?')[0];
		let reqPath = rawPath;
		try {
			reqPath = decodeURIComponent(rawPath);
		} catch {
			// mantém
		}
		const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
		let full = path.join(distAtual, rel);
		if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
			full = path.join(full, 'index.html');
		} else if (!fs.existsSync(full) && fs.existsSync(`${full}.html`)) {
			full = `${full}.html`;
		}
		const resolvido = path.resolve(full);
		if (
			resolvido.startsWith(path.resolve(distAtual)) &&
			fs.existsSync(resolvido) &&
			fs.statSync(resolvido).isFile()
		) {
			const ext = path.extname(resolvido).toLowerCase();
			res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
			fs.createReadStream(resolvido).pipe(res);
		} else {
			res.writeHead(404);
			res.end('Not found');
		}
	});
	return new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(porta, HOST, () => {
			resolve({
				server,
				definirDist: (novoDist) => {
					distAtual = novoDist;
				},
				fechar: () => new Promise((res) => server.close(() => res())),
			});
		});
	});
}

function localizarChunkModoQuarto(distDir) {
	const astroDir = path.join(distDir, '_astro');
	const arquivos = fs.readdirSync(astroDir);
	const chunk = arquivos.find((f) => /^modo-quarto\..+\.js$/.test(f));
	if (!chunk) throw new Error('Chunk modo-quarto.*.js não encontrado em dist/_astro.');
	return `/_astro/${chunk}`;
}

function lumSrgb(r, g, b) {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function amostrarPontosPng(png, pontos, dpr) {
	const rs = [];
	const gs = [];
	const bs = [];
	const lums = [];
	for (const [cx, cy] of pontos) {
		const px = Math.min(png.width - 1, Math.max(0, Math.round(cx * dpr)));
		const py = Math.min(png.height - 1, Math.max(0, Math.round(cy * dpr)));
		const idx = (py * png.width + px) * 4;
		const r = png.data[idx];
		const g = png.data[idx + 1];
		const b = png.data[idx + 2];
		rs.push(r);
		gs.push(g);
		bs.push(b);
		lums.push(lumSrgb(r, g, b));
	}
	if (lums.length === 0) {
		return { n: 0, r: 0, g: 0, b: 0, lum: 0, bMenosR: 0, p10: 0, p50: 0, p90: 0 };
	}
	const ord = [...lums].sort((a, b) => a - b);
	const media = (arr) => arr.reduce((s, v) => s + v, 0) / arr.length;
	const perc = (arr, p) => arr[Math.min(arr.length - 1, Math.floor(p * (arr.length - 1)))];
	const rM = media(rs);
	const gM = media(gs);
	const bM = media(bs);
	return {
		n: lums.length,
		r: Number(rM.toFixed(1)),
		g: Number(gM.toFixed(1)),
		b: Number(bM.toFixed(1)),
		lum: Number(media(lums).toFixed(1)),
		bMenosR: Number((bM - rM).toFixed(1)),
		p10: Number(perc(ord, 0.1).toFixed(1)),
		p50: Number(perc(ord, 0.5).toFixed(1)),
		p90: Number(perc(ord, 0.9).toFixed(1)),
	};
}

function mediaQuadroPng(png) {
	let sr = 0;
	let sg = 0;
	let sb = 0;
	let n = 0;
	for (let y = 0; y < png.height; y += 4) {
		for (let x = 0; x < png.width; x += 4) {
			const idx = (y * png.width + x) * 4;
			sr += png.data[idx];
			sg += png.data[idx + 1];
			sb += png.data[idx + 2];
			n++;
		}
	}
	const r = sr / n;
	const g = sg / n;
	const b = sb / n;
	return {
		r: Number(r.toFixed(2)),
		g: Number(g.toFixed(2)),
		b: Number(b.toFixed(2)),
		lum: Number(lumSrgb(r, g, b).toFixed(2)),
	};
}

function criarBannerSvg(largura, altura, titulo, subtitulo = '') {
	const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	return Buffer.from(
		`<svg width="${largura}" height="${altura}" xmlns="http://www.w3.org/2000/svg">
			<rect width="${largura}" height="${altura}" fill="#fafaf8"/>
			<line x1="0" y1="${altura - 1}" x2="${largura}" y2="${altura - 1}" stroke="#d6d5d0" stroke-width="1"/>
			<text x="14" y="${subtitulo ? 20 : 24}" font-family="Segoe UI, system-ui, sans-serif" font-size="14" font-weight="600" fill="#171717">${esc(titulo)}</text>
			${subtitulo ? `<text x="14" y="36" font-family="Consolas, monospace" font-size="11" fill="#4a4a47">${esc(subtitulo)}</text>` : ''}
		</svg>`,
	);
}

async function montarTileComRotulo(bufPng, w, h, titulo, subtitulo = '') {
	const hBar = subtitulo ? 44 : 34;
	const img = await sharp(bufPng).resize(w, h, { fit: 'cover' }).png().toBuffer();
	const bar = criarBannerSvg(w, hBar, titulo, subtitulo);
	return sharp({
		create: { width: w, height: h + hBar, channels: 4, background: { r: 250, g: 250, b: 248, alpha: 1 } },
	})
		.composite([
			{ input: bar, top: 0, left: 0 },
			{ input: img, top: hBar, left: 0 },
		])
		.png()
		.toBuffer();
}

async function injetarEstadoHora(page, chunkModoQuarto, estadoHora) {
	const ok = await page.evaluate(
		async ({ chunkUrl, st }) => {
			const mod = await import(chunkUrl);
			const q = mod.obterQuartoAtivo?.() ?? mod.obterModoQuartoAtivo?.()?.quarto;
			if (!q) return false;
			if (q.vitrines) {
				const vit = q.vitrines.obterLuzVitrines();
				vit.ativo = st.vitrines.ativo;
				vit.escalaGlobal = st.vitrines.escalaGlobal;
				for (const [id, cfg] of Object.entries(st.vitrines.porObra)) {
					if (!vit.porObra[id]) continue;
					vit.porObra[id].cor.setRGB(cfg.cor.r, cfg.cor.g, cfg.cor.b);
					vit.porObra[id].intensidade = cfg.intensidade;
				}
				q.vitrines.definirLuzVitrines(vit);
			}
			const luz = q.obterLuz();
			luz.direcaoSol.set(st.luz.direcaoSol.x, st.luz.direcaoSol.y, st.luz.direcaoSol.z).normalize();
			luz.corSol.setRGB(st.luz.corSol.r, st.luz.corSol.g, st.luz.corSol.b);
			luz.intensidadeSol = st.luz.intensidadeSol;
			luz.corCeu.setRGB(st.luz.corCeu.r, st.luz.corCeu.g, st.luz.corCeu.b);
			luz.intensidadeCeu = st.luz.intensidadeCeu;
			luz.corRebatimento.setRGB(
				st.luz.corRebatimento.r,
				st.luz.corRebatimento.g,
				st.luz.corRebatimento.b,
			);
			luz.intensidadeRebatimento = st.luz.intensidadeRebatimento;
			luz.corCavidade.setRGB(st.luz.corCavidade.r, st.luz.corCavidade.g, st.luz.corCavidade.b);
			luz.tanRaioSolar = st.luz.tanRaioSolar;
			q.definirLuz(luz, true);
			window.__wrQuarto?.finalizarGpu?.();
			return true;
		},
		{ chunkUrl: chunkModoQuarto, st: estadoHora },
	);
	if (!ok) throw new Error('Falha ao injetar estado de hora via obterQuartoAtivo/definirLuz.');
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function prepararPaginaQuarto(browser, vp) {
	const context = await browser.newContext({
		viewport: { width: vp.width, height: vp.height },
		deviceScaleFactor: vp.dpr,
		isMobile: vp.isMobile,
		hasTouch: vp.hasTouch,
	});
	const page = await context.newPage();
	const erros = [];
	page.on('console', (m) => {
		if (m.type() === 'error') erros.push(m.text());
	});
	page.on('pageerror', (e) => erros.push(String(e)));

	await page.goto(`${URL_BASE}/?quarto=1`, { waitUntil: 'load', timeout: 30_000 });
	await page.waitForFunction(
		() =>
			document.documentElement.dataset.quartoPronto === '1' &&
			Boolean(window.__wrQuarto) &&
			Boolean(window.__wrVitrines),
		{ timeout: 25_000 },
	);
	await page.evaluate(() => {
		window.__wrQuarto.aplicarPoseFinal();
		window.__wrQuarto.finalizarGpu();
	});
	await page.waitForTimeout(320);
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
	return { context, page, erros };
}

async function main() {
	fs.mkdirSync(DOCS_Q7_DIR, { recursive: true });
	fs.mkdirSync(IDEIAS_DIR, { recursive: true });

	if (!fs.existsSync(DIST_DIR) || process.argv.includes('--build')) {
		await aguardarRamLivre('build-dist');
		const b = spawnSync('npm run build', { cwd: ROOT_DIR, shell: true, stdio: 'inherit' });
		if (b.status !== 0) throw new Error('npm run build falhou.');
	}

	const chunkModoQuarto = localizarChunkModoQuarto(DIST_DIR);
	console.log(`Chunk modo-quarto: ${chunkModoQuarto}`);

	// Constrói página isolada do RelogioSol em diretório temporário fora de dist/
	const tmpTesteDist = path.join(os.tmpdir(), `wr-q7-relogio-${process.pid}-${Date.now()}`);
	await aguardarRamLivre('build-teste-relogio');
	const bTeste = spawnSync(
		`npx astro build --outDir "${tmpTesteDist}"`,
		{
			cwd: ROOT_DIR,
			shell: true,
			env: { ...process.env, WR_Q7_TESTE: '1' },
			encoding: 'utf8',
		},
	);
	if (bTeste.status !== 0) {
		throw new Error(`Build isolado do RelogioSol falhou:\n${bTeste.stderr || bTeste.stdout}`);
	}

	const srv = await subirServidor(DIST_DIR, PORTA);
	let browser = null;

	try {
		await aguardarRamLivre('chrome');
		browser = await chromium.launch({
			channel: 'chrome',
			headless: true,
			args: ['--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist'],
		});

		const metricas = {
			geradoEm: new Date().toISOString(),
			chunkModoQuarto,
			errosConsole: [],
			p1Diff1230Pct: null,
			climas: { '1440x900': {}, '390x844': {} },
			ciclo24h: { amostras: [], maxDeltaParedeHora: 0, maxDeltaQuadroHora: 0, deltaMeiaNoiteParede: 0, deltaMeiaNoiteQuadro: 0 },
		};

		// 1. Desktop 1440x900: 4 climas + recorte noite + 24 amostras
		console.log('Capturando 1440x900 (4 climas + 24h)...');
		const vpDesk = { width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false };
		const desk = await prepararPaginaQuarto(browser, vpDesk);
		const planosDesk = await desk.page.evaluate(() => window.__wrQuarto.obterPontosPlanosTela(1.62));
		const chegadaDesk = await desk.page.evaluate(() => window.__wrVitrines.medirChegada());

		// Referência P1 intocada (antes de injetar qualquer hora)
		const bufP1Base = await desk.page.screenshot({ type: 'png' });
		const pngP1Base = PNG.sync.read(bufP1Base);

		const bufsClimasDesk = {};
		for (const c of CLIMAS_4) {
			const st = avaliarHoraDia(c.hora);
			await injetarEstadoHora(desk.page, chunkModoQuarto, st);
			const buf = await desk.page.screenshot({ type: 'png' });
			bufsClimasDesk[c.id] = buf;
			const png = PNG.sync.read(buf);

			if (c.id === '1230') {
				const diffPx = pixelmatch(pngP1Base.data, png.data, null, png.width, png.height, { threshold: 0.01 });
				metricas.p1Diff1230Pct = Number(((diffPx / (png.width * png.height)) * 100).toFixed(4));
			}

			const fe = amostrarPontosPng(png, planosDesk.paredeEsquerda, 1);
			const fd = amostrarPontosPng(png, planosDesk.paredeDireita, 1);
			const paredes = amostrarPontosPng(png, [...planosDesk.paredeEsquerda, ...planosDesk.paredeDireita], 1);
			const piso = amostrarPontosPng(png, planosDesk.piso, 1);
			const vitrines = {};
			const lumsVit = [];
			for (const obra of chegadaDesk.obras) {
				const m = amostrarPontosPng(png, obra.pontosAmostraTela, 1);
				vitrines[obra.id] = { lum: m.lum, r: m.r, g: m.g, b: m.b, n: m.n };
				if (m.n > 0) lumsVit.push(m.lum);
			}
			const meanVit = lumsVit.reduce((s, v) => s + v, 0) / Math.max(1, lumsVit.length);
			const spreadVitPct =
				lumsVit.length >= 2 && meanVit > 0
					? Number((((Math.max(...lumsVit) - Math.min(...lumsVit)) / meanVit) * 100).toFixed(1))
					: 0;

			metricas.climas['1440x900'][c.id] = {
				hora: formatarHora(c.hora),
				azimuteGraus: Number(st.luz.azimuteGraus.toFixed(1)),
				elevacaoGraus: Number(st.luz.elevacaoGraus.toFixed(1)),
				paredes,
				paredeEsquerda: fe,
				paredeDireita: fd,
				piso,
				contrasteSombraPiso: Number((piso.p90 - piso.p10).toFixed(1)),
				vitrines,
				spreadVitrinesPct: spreadVitPct,
			};
		}

		// Monta folha 2×2 1440×900
		const tilesDesk = [];
		for (const c of CLIMAS_4) {
			const m = metricas.climas['1440x900'][c.id];
			const sub = `Par ${m.paredes.lum} (B-R ${m.paredes.bMenosR >= 0 ? '+' : ''}${m.paredes.bMenosR}) · Sombra piso ${m.contrasteSombraPiso} · Vit spread ${m.spreadVitrinesPct}% · Az ${m.azimuteGraus}° El ${m.elevacaoGraus}°`;
			tilesDesk.push(await montarTileComRotulo(bufsClimasDesk[c.id], 720, 450, c.label, sub));
		}
		const hTileD = 450 + 44;
		await sharp({
			create: { width: 1440 + 12, height: hTileD * 2 + 12, channels: 4, background: { r: 235, g: 234, b: 230, alpha: 1 } },
		})
			.composite([
				{ input: tilesDesk[0], top: 4, left: 4 },
				{ input: tilesDesk[1], top: 4, left: 728 },
				{ input: tilesDesk[2], top: hTileD + 8, left: 4 },
				{ input: tilesDesk[3], top: hTileD + 8, left: 728 },
			])
			.png()
			.toFile(path.join(IDEIAS_DIR, 'climas-1440x900.png'));

		// Recorte das Vitrines à noite (23:00) + sombra lunar no piso
		const noiteBuf = bufsClimasDesk['2300'];
		const recortesNoite = [];
		for (const obra of chegadaDesk.obras) {
			const b = obra.bboxTela;
			const pad = 28;
			const left = Math.max(0, b.minX - pad);
			const top = Math.max(0, b.minY - pad);
			const width = Math.min(1440 - left, Math.max(80, b.maxX - b.minX + pad * 2));
			const height = Math.min(900 - top, Math.max(80, b.maxY - b.minY + pad * 2));
			const crop = await sharp(noiteBuf).extract({ left, top, width, height }).png().toBuffer();
			const mv = metricas.climas['1440x900']['2300'].vitrines[obra.id];
			recortesNoite.push(
				await montarTileComRotulo(
					crop,
					348,
					348,
					`${obra.nome} (23:00)`,
					`Lum ${mv.lum} sRGB (R${mv.r} G${mv.g} B${mv.b})`,
				),
			);
		}
		const pisoCrop = await sharp(noiteBuf)
			.extract({ left: 180, top: 430, width: 1080, height: 440 })
			.png()
			.toBuffer();
		const mNoite = metricas.climas['1440x900']['2300'];
		const tilePisoNoite = await montarTileComRotulo(
			pisoCrop,
			1424,
			460,
			'Noite branca (23:00) — Vitrines acesas e sombra lunar W/R no piso',
			`Paredes ${mNoite.paredes.lum} sRGB (B-R +${mNoite.paredes.bMenosR}) · Contraste piso ${mNoite.contrasteSombraPiso} sRGB · Spread Vitrines ${mNoite.spreadVitrinesPct}%`,
		);
		await sharp({
			create: { width: 1440, height: 460 + 44 + 348 + 44 + 24, channels: 4, background: { r: 235, g: 234, b: 230, alpha: 1 } },
		})
			.composite([
				{ input: tilePisoNoite, top: 8, left: 8 },
				{ input: recortesNoite[0], top: 460 + 44 + 16, left: 8 },
				{ input: recortesNoite[1], top: 460 + 44 + 16, left: 8 + 356 },
				{ input: recortesNoite[2], top: 460 + 44 + 16, left: 8 + 356 * 2 },
				{ input: recortesNoite[3], top: 460 + 44 + 16, left: 8 + 356 * 3 },
			])
			.png()
			.toFile(path.join(IDEIAS_DIR, 'recorte-vitrines-noite.png'));

		// 24 amostras horárias + 23:55 e 00:05
		const tiles24 = [];
		const amostras24 = [];
		for (let h = 0; h < 24; h++) {
			const st = avaliarHoraDia(h);
			await injetarEstadoHora(desk.page, chunkModoQuarto, st);
			const buf = await desk.page.screenshot({ type: 'png' });
			const png = PNG.sync.read(buf);
			const par = amostrarPontosPng(png, [...planosDesk.paredeEsquerda, ...planosDesk.paredeDireita], 1);
			const qm = mediaQuadroPng(png);
			amostras24.push({ hora: formatarHora(h), paredeLum: par.lum, paredeR: par.r, paredeG: par.g, paredeB: par.b, quadroLum: qm.lum });
			tiles24.push(await montarTileComRotulo(buf, 288, 180, `${formatarHora(h)}`, `Par ${par.lum} · B-R ${par.bMenosR}`));
		}
		// 23:55 e 00:05
		await injetarEstadoHora(desk.page, chunkModoQuarto, avaliarHoraDia(23 + 55 / 60));
		const png2355 = PNG.sync.read(await desk.page.screenshot({ type: 'png' }));
		const par2355 = amostrarPontosPng(png2355, [...planosDesk.paredeEsquerda, ...planosDesk.paredeDireita], 1);
		const q2355 = mediaQuadroPng(png2355);

		await injetarEstadoHora(desk.page, chunkModoQuarto, avaliarHoraDia(5 / 60));
		const png0005 = PNG.sync.read(await desk.page.screenshot({ type: 'png' }));
		const par0005 = amostrarPontosPng(png0005, [...planosDesk.paredeEsquerda, ...planosDesk.paredeDireita], 1);
		const q0005 = mediaQuadroPng(png0005);

		let maxDeltaParede = 0;
		let maxDeltaQuadro = 0;
		for (let h = 0; h < 24; h++) {
			const a = amostras24[h];
			const b = amostras24[(h + 1) % 24];
			maxDeltaParede = Math.max(maxDeltaParede, Math.abs(b.paredeLum - a.paredeLum));
			maxDeltaQuadro = Math.max(maxDeltaQuadro, Math.abs(b.quadroLum - a.quadroLum));
		}
		metricas.ciclo24h = {
			amostras: amostras24,
			maxDeltaParedeHora: Number(maxDeltaParede.toFixed(2)),
			maxDeltaQuadroHora: Number(maxDeltaQuadro.toFixed(2)),
			deltaMeiaNoiteParede: Number(Math.abs(par0005.lum - par2355.lum).toFixed(2)),
			deltaMeiaNoiteQuadro: Number(Math.abs(q0005.lum - q2355.lum).toFixed(2)),
		};

		// Folha 6×4 das 24 amostras
		const hT24 = 180 + 44;
		const comp24 = [];
		for (let i = 0; i < 24; i++) {
			const col = i % 6;
			const row = Math.floor(i / 6);
			comp24.push({ input: tiles24[i], top: 4 + row * (hT24 + 4), left: 4 + col * (288 + 4) });
		}
		await sharp({
			create: { width: 6 * 292 + 4, height: 4 * (hT24 + 4) + 4, channels: 4, background: { r: 235, g: 234, b: 230, alpha: 1 } },
		})
			.composite(comp24)
			.png()
			.toFile(path.join(IDEIAS_DIR, 'ciclo-24h-1440x900.png'));

		metricas.errosConsole.push(...desk.erros);
		await desk.context.close();

		// 2. Celular 390x844 dpr 3: 4 climas
		console.log('Capturando 390x844 dpr 3 (4 climas)...');
		const vpMob = { width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true };
		const mob = await prepararPaginaQuarto(browser, vpMob);
		const planosMob = await mob.page.evaluate(() => window.__wrQuarto.obterPontosPlanosTela(1.62));
		const chegadaMob = await mob.page.evaluate(() => window.__wrVitrines.medirChegada());

		const tilesMob = [];
		for (const c of CLIMAS_4) {
			const st = avaliarHoraDia(c.hora);
			await injetarEstadoHora(mob.page, chunkModoQuarto, st);
			const buf = await mob.page.screenshot({ type: 'png' });
			const png = PNG.sync.read(buf);
			const paredes = amostrarPontosPng(png, [...planosMob.paredeEsquerda, ...planosMob.paredeDireita], 3);
			const piso = amostrarPontosPng(png, planosMob.piso, 3);
			const vitrines = {};
			for (const obra of chegadaMob.obras) {
				const m = amostrarPontosPng(png, obra.pontosAmostraTela, 3);
				vitrines[obra.id] = { lum: m.lum, n: m.n };
			}
			metricas.climas['390x844'][c.id] = {
				hora: formatarHora(c.hora),
				paredes,
				piso,
				contrasteSombraPiso: Number((piso.p90 - piso.p10).toFixed(1)),
				vitrines,
			};
			tilesMob.push(
				await montarTileComRotulo(
					buf,
					390,
					844,
					c.label,
					`Par ${paredes.lum} (B-R ${paredes.bMenosR >= 0 ? '+' : ''}${paredes.bMenosR}) · Piso Δ ${Number((piso.p90 - piso.p10).toFixed(1))}`,
				),
			);
		}
		await sharp({
			create: { width: 390 * 4 + 20, height: 844 + 44 + 8, channels: 4, background: { r: 235, g: 234, b: 230, alpha: 1 } },
		})
			.composite([
				{ input: tilesMob[0], top: 4, left: 4 },
				{ input: tilesMob[1], top: 4, left: 398 },
				{ input: tilesMob[2], top: 4, left: 792 },
				{ input: tilesMob[3], top: 4, left: 1186 },
			])
			.png()
			.toFile(path.join(IDEIAS_DIR, 'climas-390x844.png'));

		metricas.errosConsole.push(...mob.erros);
		await mob.context.close();

		// 3. RelogioSol.astro aberto e fechado (desktop + celular) na página de teste isolada
		console.log('Capturando RelogioSol.astro aberto e fechado...');
		srv.definirDist(tmpTesteDist);

		const ctxRelDesk = await browser.newContext({ viewport: { width: 1440, height: 420 }, deviceScaleFactor: 1 });
		const pRelDesk = await ctxRelDesk.newPage();
		await pRelDesk.goto(`${URL_BASE}/teste-q7-relogio/relogio/?hora=12:30`, { waitUntil: 'load' });
		const bufRelDeskFechado = await pRelDesk.screenshot({ type: 'png', clip: { x: 200, y: 0, width: 1040, height: 220 } });
		await pRelDesk.click('[data-relogio-gatilho]');
		await pRelDesk.waitForTimeout(120);
		const bufRelDeskAberto = await pRelDesk.screenshot({ type: 'png', clip: { x: 200, y: 0, width: 1040, height: 260 } });
		await ctxRelDesk.close();

		const ctxRelMob = await browser.newContext({ viewport: { width: 390, height: 420 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
		const pRelMob = await ctxRelMob.newPage();
		await pRelMob.goto(`${URL_BASE}/teste-q7-relogio/relogio/?hora=23:00`, { waitUntil: 'load' });
		const bufRelMobFechado = await pRelMob.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 390, height: 220 } });
		await pRelMob.click('[data-relogio-gatilho]');
		await pRelMob.waitForTimeout(120);
		const bufRelMobAberto = await pRelMob.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 390, height: 260 } });
		await ctxRelMob.close();

		const tRD1 = await montarTileComRotulo(bufRelDeskFechado, 780, 165, 'Desktop 1440 — Relógio de sol fechado (12:30)');
		const tRD2 = await montarTileComRotulo(bufRelDeskAberto, 780, 195, 'Desktop 1440 — Relógio de sol aberto (12:30)');
		const tRM1 = await montarTileComRotulo(bufRelMobFechado, 390, 220, 'Celular 390 — Fechado (23:00)');
		const tRM2 = await montarTileComRotulo(bufRelMobAberto, 390, 260, 'Celular 390 — Popover aberto (23:00)');

		await sharp({
			create: { width: 796, height: 199 + 229 + 294 + 24, channels: 4, background: { r: 235, g: 234, b: 230, alpha: 1 } },
		})
			.composite([
				{ input: tRD1, top: 4, left: 8 },
				{ input: tRD2, top: 207, left: 8 },
				{ input: tRM1, top: 440, left: 8 },
				{ input: tRM2, top: 440, left: 402 },
			])
			.png()
			.toFile(path.join(IDEIAS_DIR, 'relogio-sol-aberto-fechado.png'));

		fs.writeFileSync(
			path.join(DOCS_Q7_DIR, 'captura-metricas.json'),
			JSON.stringify(metricas, null, 2),
		);

		console.log('\n=== RESUMO CAPTURA Q7 ===');
		console.log(`12:30 diff vs P1 base: ${metricas.p1Diff1230Pct}%`);
		for (const c of CLIMAS_4) {
			const m = metricas.climas['1440x900'][c.id];
			console.log(
				`  ${c.label.padEnd(24)} | Paredes ${String(m.paredes.lum).padStart(5)} (B-R ${String(m.paredes.bMenosR).padStart(5)}) | Piso Δ ${String(m.contrasteSombraPiso).padStart(4)} | Vit spread ${String(m.spreadVitrinesPct).padStart(4)}%`,
			);
		}
		console.log(
			`Ciclo 24h: max Δ/h paredes=${metricas.ciclo24h.maxDeltaParedeHora} sRGB, quadro=${metricas.ciclo24h.maxDeltaQuadroHora} sRGB | 23:55→00:05 paredes=${metricas.ciclo24h.deltaMeiaNoiteParede} sRGB`,
		);
		console.log(`Erros console: ${metricas.errosConsole.length} | Tempo: ${((Date.now() - inicioScript) / 1000).toFixed(1)} s`);
		console.log(`Folhas em: ${IDEIAS_DIR}`);
	} finally {
		clearTimeout(timerLimite);
		if (browser) await browser.close().catch(() => {});
		await srv.fechar().catch(() => {});
		fs.rmSync(tmpTesteDist, { recursive: true, force: true });
	}
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
