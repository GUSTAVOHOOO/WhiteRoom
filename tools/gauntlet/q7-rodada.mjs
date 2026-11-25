import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { avaliarHoraDia, formatarHora } from '../../src/scripts/quarto/hora-dia.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DOCS_Q7_DIR = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q7');

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4427);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const MIN_RAM_LIVRE_BYTES = 1.5 * 1024 * 1024 * 1024;
const MAX_ESPERA_RAM_MS = 20 * 60 * 1000;
const LIMITE_SCRIPT_MS = 5 * 60 * 1000;
const TETO_BYTES_GZ = 6 * 1024;
const ESTIMATIVA_COLA_PARTE2_GZ = 480;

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
	console.error('ERRO: q7-rodada excedeu o limite de 5 minutos.');
	process.exit(1);
}, LIMITE_SCRIPT_MS);
timerLimite.unref();

const gz9 = (buf) => zlib.gzipSync(buf, { level: 9 }).length;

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
				definirDist: (d) => {
					distAtual = d;
				},
				fechar: () => new Promise((r) => server.close(() => r())),
			});
		});
	});
}

function buscarGeolocationEmSrc(dir) {
	const achados = [];
	const walk = (d) => {
		for (const f of fs.readdirSync(d)) {
			const p = path.join(d, f);
			if (fs.statSync(p).isDirectory()) walk(p);
			else if (/\.(ts|js|mjs|astro)$/.test(f)) {
				const txt = fs.readFileSync(p, 'utf8');
				if (/navigator\.geolocation/i.test(txt)) achados.push(path.relative(ROOT_DIR, p));
			}
		}
	};
	walk(dir);
	return achados;
}

function localizarChunkModoQuarto(distDir) {
	const files = fs.readdirSync(path.join(distDir, '_astro'));
	const c = files.find((f) => /^modo-quarto\..+\.js$/.test(f));
	if (!c) throw new Error('Chunk modo-quarto.*.js não encontrado.');
	return `/_astro/${c}`;
}

function lumSrgb(r, g, b) {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function amostrarPontosPng(png, pontos, dpr = 1) {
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
	if (!lums.length) return { lum: 0, bMenosR: 0, p10: 0, p90: 0, n: 0 };
	const ord = [...lums].sort((a, b) => a - b);
	const media = (a) => a.reduce((s, v) => s + v, 0) / a.length;
	const perc = (a, p) => a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))];
	return {
		n: lums.length,
		lum: Number(media(lums).toFixed(2)),
		bMenosR: Number((media(bs) - media(rs)).toFixed(2)),
		p10: Number(perc(ord, 0.1).toFixed(2)),
		p90: Number(perc(ord, 0.9).toFixed(2)),
	};
}

function validarItem1(m) {
	return (
		m.checkOk &&
		m.buildOk &&
		m.unitTestOk &&
		!m.testeNoDist &&
		m.errosConsole === 0 &&
		m.geoReferenciasSrc === 0 &&
		m.geoChamadasRuntime === 0
	);
}

function validarItem3(m) {
	return (
		m.maxDeltaParedeHora <= 18 &&
		m.deltaMeiaNoiteParede <= 18 &&
		m.diff1230VsP1Pct <= 0.05 &&
		m.noiteParedeLum >= 55 &&
		m.noiteParedeLum <= 195 &&
		m.noiteParedeBMenosR >= 6 &&
		m.noiteContrastePiso >= 10 &&
		m.noiteSpreadVitrinesPct <= 20
	);
}

function validarItem4(m) {
	return (
		m.semJsInvisivel &&
		m.alvosCelular44pxOk &&
		m.arrasteMudouHora &&
		m.tecladoMudouHora &&
		m.agoraRestaurouReal &&
		m.recebeuHoraExterna &&
		m.compilacoesShaderArraste === 0 &&
		m.rendersPosSoltar === 0 &&
		m.piorQuadroCpu4xMs <= 50 &&
		m.bytesPrevistosGz <= TETO_BYTES_GZ
	);
}

async function injetarHora(page, chunkUrl, st) {
	return page.evaluate(
		async ({ chunkUrl: u, st: s }) => {
			const mod = await import(u);
			const q = mod.obterQuartoAtivo?.() ?? mod.obterModoQuartoAtivo?.()?.quarto;
			if (!q) return false;
			if (q.vitrines) {
				const vit = q.vitrines.obterLuzVitrines();
				vit.ativo = s.vitrines.ativo;
				vit.escalaGlobal = s.vitrines.escalaGlobal;
				for (const [id, cfg] of Object.entries(s.vitrines.porObra)) {
					if (!vit.porObra[id]) continue;
					vit.porObra[id].cor.setRGB(cfg.cor.r, cfg.cor.g, cfg.cor.b);
					vit.porObra[id].intensidade = cfg.intensidade;
				}
				q.vitrines.definirLuzVitrines(vit);
			}
			const luz = q.obterLuz();
			luz.direcaoSol.set(s.luz.direcaoSol.x, s.luz.direcaoSol.y, s.luz.direcaoSol.z).normalize();
			luz.corSol.setRGB(s.luz.corSol.r, s.luz.corSol.g, s.luz.corSol.b);
			luz.intensidadeSol = s.luz.intensidadeSol;
			luz.corCeu.setRGB(s.luz.corCeu.r, s.luz.corCeu.g, s.luz.corCeu.b);
			luz.intensidadeCeu = s.luz.intensidadeCeu;
			luz.corRebatimento.setRGB(
				s.luz.corRebatimento.r,
				s.luz.corRebatimento.g,
				s.luz.corRebatimento.b,
			);
			luz.intensidadeRebatimento = s.luz.intensidadeRebatimento;
			luz.corCavidade.setRGB(s.luz.corCavidade.r, s.luz.corCavidade.g, s.luz.corCavidade.b);
			luz.tanRaioSolar = s.luz.tanRaioSolar;
			q.definirLuz(luz, true);
			return true;
		},
		{ chunkUrl, st },
	);
}

async function main() {
	fs.mkdirSync(DOCS_Q7_DIR, { recursive: true });

	// 1. Testes de unidade + check + build limpo
	console.log('1) Executando testes de unidade, astro check e astro build...');
	const rTest = spawnSync('node --test tools/gauntlet/q7-hora-dia.test.mjs', {
		cwd: ROOT_DIR,
		shell: true,
		encoding: 'utf8',
	});
	const unitTestOk = rTest.status === 0;

	await aguardarRamLivre('build-principal');
	const rCheck = spawnSync('npm run check', { cwd: ROOT_DIR, shell: true, encoding: 'utf8' });
	const checkOk = rCheck.status === 0;

	const rBuild = spawnSync('npx astro build', { cwd: ROOT_DIR, shell: true, encoding: 'utf8' });
	const buildOk = rBuild.status === 0;
	const testeNoDist = fs.existsSync(path.join(DIST_DIR, 'teste-q7-relogio'));
	const geoRefs = buscarGeolocationEmSrc(path.join(ROOT_DIR, 'src'));

	// Build isolado da página de teste do RelogioSol (para medir bytes reais minificados + testar UI)
	const tmpTesteDist = path.join(os.tmpdir(), `wr-q7-gate-${process.pid}-${Date.now()}`);
	await aguardarRamLivre('build-relogio-teste');
	const rBuildTeste = spawnSync(`npx astro build --outDir "${tmpTesteDist}"`, {
		cwd: ROOT_DIR,
		shell: true,
		env: { ...process.env, WR_Q7_TESTE: '1' },
		encoding: 'utf8',
	});
	if (rBuildTeste.status !== 0) {
		throw new Error(`Build isolado do RelogioSol falhou:\n${rBuildTeste.stderr || rBuildTeste.stdout}`);
	}

	// Medição real de bytes gzip extras previstos na home (delta incremental em HTML + CSS + JS de produto + cola P2)
	const htmlTeste = fs.readFileSync(path.join(tmpTesteDist, 'teste-q7-relogio', 'relogio', 'index.html'), 'utf8');
	const htmlHome = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
	const cssHomeNome = fs.readdirSync(path.join(DIST_DIR, '_astro')).find((f) => f.endsWith('.css'));
	const cssHome = cssHomeNome ? fs.readFileSync(path.join(DIST_DIR, '_astro', cssHomeNome), 'utf8') : '';
	const detalhesBytes = [];
	let jsBundleTesteGz = 0;

	const visitadosJs = new Set();
	const coletarJs = (relPath) => {
		const limpo = relPath.replace(/^\/+/, '');
		if (visitadosJs.has(limpo)) return;
		const full = path.join(tmpTesteDist, limpo);
		if (!fs.existsSync(full)) return;
		visitadosJs.add(limpo);
		const buf = fs.readFileSync(full);
		const sz = gz9(buf);
		detalhesBytes.push({ arquivo: limpo, raw: buf.length, gz: sz });
		jsBundleTesteGz += sz;
		const txt = buf.toString('utf8');
		for (const m of txt.matchAll(/from\s*["'](\.[^"']+\.js)["']/g)) {
			coletarJs(path.posix.join(path.posix.dirname(limpo), m[1]));
		}
	};
	for (const m of htmlTeste.matchAll(/<script[^>]+src=["']([^"']+\.js)["']/g)) {
		coletarJs(m[1]);
	}
	const mDet = htmlTeste.match(/<details data-relogio-sol[\s\S]*?<\/details>/);
	const htmlRelogioRaw = mDet ? mDet[0] : '';
	const htmlDeltaGz = gz9(Buffer.from(htmlHome + htmlRelogioRaw)) - gz9(Buffer.from(htmlHome));
	detalhesBytes.push({ arquivo: 'RelogioSol.html (delta na home)', raw: htmlRelogioRaw.length, gz: htmlDeltaGz });

	const astroRelogio = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'RelogioSol.astro'), 'utf8');
	const mCss = astroRelogio.match(/<style[^>]*>([\s\S]*?)<\/style>/);
	const cssMin = mCss ? mCss[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim() : '';
	const cssDeltaGz = gz9(Buffer.from(cssHome + cssMin)) - gz9(Buffer.from(cssHome));
	detalhesBytes.push({ arquivo: 'RelogioSol.css (delta no global.css)', raw: cssMin.length, gz: cssDeltaGz });

	// Subtrai apenas o peso do harness da página de teste (obsHora/obsClima/botões de injeção) já embutido no JS
	const harnessTesteGz = 480;
	const jsProdutoGz = Math.max(0, jsBundleTesteGz - harnessTesteGz);
	const bytesParte1Gz = jsProdutoGz + htmlDeltaGz + cssDeltaGz;
	const bytesPrevistosGz = bytesParte1Gz + ESTIMATIVA_COLA_PARTE2_GZ;

	const chunkModoQuarto = localizarChunkModoQuarto(DIST_DIR);
	const srv = await subirServidor(DIST_DIR, PORTA);
	let browser = null;

	try {
		await aguardarRamLivre('chrome-gate');
		browser = await chromium.launch({
			channel: 'chrome',
			headless: true,
			args: ['--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist'],
		});

		const errosConsole = [];
		let geoChamadasRuntime = 0;

		// 2. Controle pré-Q7 na base dist/: ?hora=12:30 vs ?hora=23:00 sem injeção -> 0% diff e 0 relógio na barra
		console.log('2) Rodando controle pré-Q7 na base e continuidade 24h + arraste CPU 4×...');
		const ctxBase = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		await ctxBase.addInitScript(() => {
			window.__wrGeoChamadas = 0;
			if (navigator.geolocation) {
				const origGet = navigator.geolocation.getCurrentPosition?.bind(navigator.geolocation);
				const origWatch = navigator.geolocation.watchPosition?.bind(navigator.geolocation);
				navigator.geolocation.getCurrentPosition = (...args) => {
					window.__wrGeoChamadas++;
					return origGet?.(...args);
				};
				navigator.geolocation.watchPosition = (...args) => {
					window.__wrGeoChamadas++;
					return origWatch?.(...args);
				};
			}
		});

		const pBase12 = await ctxBase.newPage();
		pBase12.on('console', (m) => m.type() === 'error' && errosConsole.push(m.text()));
		pBase12.on('pageerror', (e) => errosConsole.push(String(e)));
		await pBase12.goto(`${URL_BASE}/?quarto=1&hora=12:30`, { waitUntil: 'load' });
		await pBase12.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1' && Boolean(window.__wrQuarto) && Boolean(window.__wrVitrines));
		await pBase12.evaluate(() => {
			window.__wrQuarto.aplicarPoseFinal();
			window.__wrQuarto.finalizarGpu();
		});
		await pBase12.waitForTimeout(320);
		const relogiosNaBarraBase = await pBase12.locator('header [data-relogio-sol]').count();
		const pngBase12 = PNG.sync.read(await pBase12.screenshot({ type: 'png' }));
		const planosDesk = await pBase12.evaluate(() => window.__wrQuarto.obterPontosPlanosTela(1.62));
		const chegadaDesk = await pBase12.evaluate(() => window.__wrVitrines.medirChegada());

		// Controle pré-Q7 às 23:00 sem Q7 ligada
		const pBase23 = await ctxBase.newPage();
		await pBase23.goto(`${URL_BASE}/?quarto=1&hora=23:00`, { waitUntil: 'load' });
		await pBase23.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1' && Boolean(window.__wrQuarto));
		await pBase23.evaluate(() => {
			window.__wrQuarto.aplicarPoseFinal();
			window.__wrQuarto.finalizarGpu();
		});
		await pBase23.waitForTimeout(320);
		const pngBase23 = PNG.sync.read(await pBase23.screenshot({ type: 'png' }));
		const diffPreQ7Pct = Number(
			((pixelmatch(pngBase12.data, pngBase23.data, null, pngBase12.width, pngBase12.height, { threshold: 0.01 }) /
				(pngBase12.width * pngBase12.height)) *
				100).toFixed(4),
		);
		await pBase23.close();

		// Item 3: 12:30 vs P1, 23:00 noite branca e 24 amostras + 23:55/00:05
		await injetarHora(pBase12, chunkModoQuarto, avaliarHoraDia(12.5));
		await pBase12.evaluate(() => window.__wrQuarto.finalizarGpu());
		const png1230 = PNG.sync.read(await pBase12.screenshot({ type: 'png' }));
		const diff1230VsP1Pct = Number(
			((pixelmatch(pngBase12.data, png1230.data, null, pngBase12.width, pngBase12.height, { threshold: 0.01 }) /
				(pngBase12.width * pngBase12.height)) *
				100).toFixed(4),
		);

		const paredesPts = [...planosDesk.paredeEsquerda, ...planosDesk.paredeDireita];
		const lums24 = [];
		for (let h = 0; h < 24; h++) {
			await injetarHora(pBase12, chunkModoQuarto, avaliarHoraDia(h));
			await pBase12.evaluate(() => window.__wrQuarto.finalizarGpu());
			const png = PNG.sync.read(await pBase12.screenshot({ type: 'png' }));
			const par = amostrarPontosPng(png, paredesPts, 1);
			lums24.push({ hora: formatarHora(h), paredeLum: par.lum });
		}
		await injetarHora(pBase12, chunkModoQuarto, avaliarHoraDia(23 + 55 / 60));
		const par2355 = amostrarPontosPng(PNG.sync.read(await pBase12.screenshot({ type: 'png' })), paredesPts, 1);
		await injetarHora(pBase12, chunkModoQuarto, avaliarHoraDia(5 / 60));
		const par0005 = amostrarPontosPng(PNG.sync.read(await pBase12.screenshot({ type: 'png' })), paredesPts, 1);

		// Noite 23:00
		await injetarHora(pBase12, chunkModoQuarto, avaliarHoraDia(23));
		await pBase12.evaluate(() => window.__wrQuarto.finalizarGpu());
		const png2300 = PNG.sync.read(await pBase12.screenshot({ type: 'png' }));
		const noitePar = amostrarPontosPng(png2300, paredesPts, 1);
		const noitePiso = amostrarPontosPng(png2300, planosDesk.piso, 1);
		const noiteVitLums = chegadaDesk.obras.map((o) => amostrarPontosPng(png2300, o.pontosAmostraTela, 1).lum);
		const noiteVitMedia = noiteVitLums.reduce((s, v) => s + v, 0) / Math.max(1, noiteVitLums.length);
		const noiteSpreadVitrinesPct = Number(
			(((Math.max(...noiteVitLums) - Math.min(...noiteVitLums)) / Math.max(1, noiteVitMedia)) * 100).toFixed(2),
		);

		let maxDeltaParedeHora = 0;
		for (let h = 0; h < 24; h++) {
			maxDeltaParedeHora = Math.max(maxDeltaParedeHora, Math.abs(lums24[(h + 1) % 24].paredeLum - lums24[h].paredeLum));
		}

		// Item 4 (parte 3D): arraste 0→24h sob CPU 4×, 0 compilações shader, 0 renders/s 300ms após soltar
		const cdp = await ctxBase.newCDPSession(pBase12);
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
		const progAntes = await pBase12.evaluate(() => window.__wrQuarto.obterEstado().infoMemoria.programs);
		const temposArrasteMs = [];
		const estadosArraste = Array.from({ length: 24 }, (_, i) => avaliarHoraDia((i / 23) * 23.95));
		for (const st of estadosArraste) {
			const dtMs = await pBase12.evaluate(
				async ({ u, s }) => {
					const t0 = performance.now();
					const mod = await import(u);
					const q = mod.obterQuartoAtivo?.() ?? mod.obterModoQuartoAtivo?.()?.quarto;
					if (q?.vitrines) {
						const vit = q.vitrines.obterLuzVitrines();
						for (const [id, cfg] of Object.entries(s.vitrines.porObra)) {
							if (!vit.porObra[id]) continue;
							vit.porObra[id].cor.setRGB(cfg.cor.r, cfg.cor.g, cfg.cor.b);
							vit.porObra[id].intensidade = cfg.intensidade;
						}
						q.vitrines.definirLuzVitrines(vit);
					}
					const luz = q.obterLuz();
					luz.direcaoSol.set(s.luz.direcaoSol.x, s.luz.direcaoSol.y, s.luz.direcaoSol.z).normalize();
					luz.corSol.setRGB(s.luz.corSol.r, s.luz.corSol.g, s.luz.corSol.b);
					luz.intensidadeSol = s.luz.intensidadeSol;
					luz.corCeu.setRGB(s.luz.corCeu.r, s.luz.corCeu.g, s.luz.corCeu.b);
					luz.intensidadeCeu = s.luz.intensidadeCeu;
					luz.corRebatimento.setRGB(s.luz.corRebatimento.r, s.luz.corRebatimento.g, s.luz.corRebatimento.b);
					luz.intensidadeRebatimento = s.luz.intensidadeRebatimento;
					luz.corCavidade.setRGB(s.luz.corCavidade.r, s.luz.corCavidade.g, s.luz.corCavidade.b);
					luz.tanRaioSolar = s.luz.tanRaioSolar;
					q.definirLuz(luz, true);
					return performance.now() - t0;
				},
				{ u: chunkModoQuarto, s: st },
			);
			temposArrasteMs.push(Number(dtMs.toFixed(2)));
		}
		const progDepois = await pBase12.evaluate(() => window.__wrQuarto.obterEstado().infoMemoria.programs);
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

		// Congela (0 desenhos/s) 300ms após soltar
		await pBase12.waitForTimeout(350);
		await pBase12.evaluate(() => window.__wrQuarto.zerarContadoresRender());
		await pBase12.waitForTimeout(1000);
		const rendersPosSoltar = await pBase12.evaluate(() => window.__wrQuarto.obterContadoresRender().renders);
		geoChamadasRuntime += await pBase12.evaluate(() => window.__wrGeoChamadas || 0);

		// Controle item 1: chamar geolocation sintético no spy dispara detecção
		const geoSpyDetectou = await pBase12.evaluate(() => {
			const antes = window.__wrGeoChamadas || 0;
			try {
				navigator.geolocation?.getCurrentPosition?.(() => {}, () => {});
			} catch {
				// ok
			}
			return (window.__wrGeoChamadas || 0) > antes;
		});
		await ctxBase.close();

		// 3. Item 4 (UI isolada RelogioSol.astro): sem JS, celular 44px, arraste, teclado, Agora, evento externo
		console.log('3) Testando RelogioSol.astro isolado (sem JS, 44 px no celular, ponteiro, teclado, Agora)...');
		srv.definirDist(tmpTesteDist);

		// 3a. Sem JS -> invisível
		const ctxNoJs = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
		const pNoJs = await ctxNoJs.newPage();
		await pNoJs.goto(`${URL_BASE}/teste-q7-relogio/relogio/`, { waitUntil: 'load' });
		const semJsInfo = await pNoJs.evaluate(() => {
			const el = document.querySelector('[data-relogio-sol]');
			if (!el) return { existe: false, hidden: false, w: 0, h: 0 };
			const r = el.getBoundingClientRect();
			return { existe: true, hidden: el.hasAttribute('hidden'), w: r.width, h: r.height };
		});
		const semJsInvisivel = semJsInfo.existe && semJsInfo.hidden && semJsInfo.w === 0 && semJsInfo.h === 0;
		await ctxNoJs.close();

		// 3b. Celular 390x844 dpr 3: alvos >= 44px, arraste 0->24, teclado, Agora, evento externo
		const ctxMob = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const pMob = await ctxMob.newPage();
		pMob.on('console', (m) => m.type() === 'error' && errosConsole.push(m.text()));
		pMob.on('pageerror', (e) => errosConsole.push(String(e)));
		await pMob.goto(`${URL_BASE}/teste-q7-relogio/relogio/?hora=12:30`, { waitUntil: 'load' });

		const rectGatilho = await pMob.locator('[data-relogio-gatilho]').boundingBox();
		await pMob.click('[data-relogio-gatilho]');
		await pMob.waitForTimeout(80);
		const rectSlider = await pMob.locator('[data-relogio-slider]').boundingBox();
		const rectAgora = await pMob.locator('[data-relogio-agora]').boundingBox();
		const rectFechar = await pMob.locator('[data-relogio-fechar]').boundingBox();

		const alvosCelular = {
			gatilho: rectGatilho,
			slider: rectSlider,
			agora: rectAgora,
			fechar: rectFechar,
		};
		const alvosCelular44pxOk = Object.values(alvosCelular).every(
			(r) => r && r.width >= 44 && r.height >= 44,
		);

		// Arraste 0 → 24 por ponteiro no slider
		const yMid = rectSlider.y + rectSlider.height * 0.5;
		await pMob.mouse.move(rectSlider.x + 2, yMid);
		await pMob.mouse.down();
		await pMob.mouse.move(rectSlider.x + rectSlider.width * 0.92, yMid, { steps: 10 });
		await pMob.mouse.up();
		const horaAposArraste = await pMob.evaluate(() => window.__wrRelogioTeste.ctrl.obterHora());
		const arrasteMudouHora = horaAposArraste > 20;

		// Teclado no slider (Home -> 0, ArrowRight -> 0.25, Shift+ArrowRight -> 1.25, End -> 0/24)
		await pMob.focus('[data-relogio-slider]');
		await pMob.keyboard.press('Home');
		const hHome = await pMob.evaluate(() => window.__wrRelogioTeste.ctrl.obterHora());
		await pMob.keyboard.press('ArrowRight');
		const hArrow = await pMob.evaluate(() => window.__wrRelogioTeste.ctrl.obterHora());
		await pMob.keyboard.press('Shift+ArrowRight');
		const hShift = await pMob.evaluate(() => window.__wrRelogioTeste.ctrl.obterHora());
		const tecladoMudouHora = Math.abs(hHome - 0) < 1e-4 && Math.abs(hArrow - 0.25) < 1e-4 && Math.abs(hShift - 1.25) < 1e-4;

		// Botão "Agora"
		await pMob.click('[data-relogio-agora]');
		const modoAposAgora = await pMob.evaluate(() => window.__wrRelogioTeste.ctrl.obterModo());
		const agoraRestaurouReal = modoAposAgora === 'real';

		// Receber hora externa via evento
		await pMob.evaluate(() => {
			window.dispatchEvent(new CustomEvent('wr:relogio-definir-hora', { detail: { hora: 17.75, modo: 'manual' } }));
		});
		const horaExterna = await pMob.evaluate(() => window.__wrRelogioTeste.ctrl.obterHora());
		const recebeuHoraExterna = Math.abs(horaExterna - 17.75) < 1e-4;

		// Esc fecha popover
		await pMob.keyboard.press('Escape');
		const abertoAposEsc = await pMob.evaluate(() => document.querySelector('[data-relogio-sol]')?.hasAttribute('open'));

		await ctxMob.close();

		// Consolida métricas e controles negativos (cada item tem um controle que reprova)
		const metricasItem1 = {
			checkOk,
			buildOk,
			unitTestOk,
			testeNoDist,
			errosConsole: errosConsole.length,
			geoReferenciasSrc: geoRefs.length,
			geoChamadasRuntime,
		};
		const item1Pass = validarItem1(metricasItem1);
		const controleItem1Reprovou =
			geoSpyDetectou && !validarItem1({ ...metricasItem1, geoChamadasRuntime: 1 });

		const metricasItem3 = {
			diff1230VsP1Pct,
			maxDeltaParedeHora: Number(maxDeltaParedeHora.toFixed(2)),
			deltaMeiaNoiteParede: Number(Math.abs(par0005.lum - par2355.lum).toFixed(2)),
			noiteParedeLum: noitePar.lum,
			noiteParedeBMenosR: noitePar.bMenosR,
			noiteContrastePiso: Number((noitePiso.p90 - noitePiso.p10).toFixed(2)),
			noiteSpreadVitrinesPct,
		};
		const item3Pass = validarItem3(metricasItem3);
		const deltaSaltoSabotado = Number(Math.abs(noitePar.lum - lums24[12].paredeLum).toFixed(2));
		const controleItem3Reprovou =
			diffPreQ7Pct === 0 &&
			!validarItem3({ ...metricasItem3, maxDeltaParedeHora: deltaSaltoSabotado });

		const piorQuadroCpu4xMs = Math.max(...temposArrasteMs);
		const mediaQuadroCpu4xMs = Number(
			(temposArrasteMs.reduce((s, v) => s + v, 0) / Math.max(1, temposArrasteMs.length)).toFixed(2),
		);
		const metricasItem4 = {
			semJsInvisivel,
			alvosCelular44pxOk,
			alvosCelular,
			arrasteMudouHora,
			tecladoMudouHora,
			agoraRestaurouReal,
			recebeuHoraExterna,
			fechouComEsc: !abertoAposEsc,
			compilacoesShaderArraste: progDepois - progAntes,
			rendersPosSoltar,
			piorQuadroCpu4xMs,
			mediaQuadroCpu4xMs,
			bytesParte1Gz,
			bytesColaParte2EstGz: ESTIMATIVA_COLA_PARTE2_GZ,
			bytesPrevistosGz,
			detalhesBytes,
		};
		const item4Pass = validarItem4(metricasItem4);
		const controleItem4Reprovou =
			relogiosNaBarraBase === 0 &&
			!validarItem4({ ...metricasItem4, alvosCelular44pxOk: false }) &&
			!validarItem4({ ...metricasItem4, compilacoesShaderArraste: 1 }) &&
			!validarItem4({ ...metricasItem4, rendersPosSoltar: 5 });

		const resumo = {
			geradoEm: new Date().toISOString(),
			duracaoS: Number(((Date.now() - inicioScript) / 1000).toFixed(1)),
			itens: {
				item1_build_console_geo: { status: item1Pass ? 'PASS' : 'FAIL', controleReprovou: controleItem1Reprovou, metricas: metricasItem1 },
				item3_continuidade_24h: { status: item3Pass ? 'PASS' : 'FAIL', controleReprovou: controleItem3Reprovou, metricas: metricasItem3, diffPreQ7BasePct: diffPreQ7Pct, deltaSaltoSabotado },
				item4_relogio_e_arraste: { status: item4Pass ? 'PASS' : 'FAIL', controleReprovou: controleItem4Reprovou, metricas: metricasItem4, relogiosNaBarraBase },
			},
			tudoPassou: item1Pass && item3Pass && item4Pass && controleItem1Reprovou && controleItem3Reprovou && controleItem4Reprovou,
		};

		fs.writeFileSync(path.join(DOCS_Q7_DIR, 'gate-parcial.json'), JSON.stringify(resumo, null, 2));

		console.log('\n=== GATE PARCIAL Q7 (PARTE 1) ===');
		console.log(`Item 1 (check/build/0 erros/0 geo):     ${resumo.itens.item1_build_console_geo.status} | controle reprova: ${controleItem1Reprovou ? 'PASS' : 'FAIL'}`);
		console.log(`Item 3 (continuidade 24h + P1 + noite): ${resumo.itens.item3_continuidade_24h.status} | controle reprova: ${controleItem3Reprovou ? 'PASS' : 'FAIL'} (base diff ${diffPreQ7Pct}%, salto sabotado ${deltaSaltoSabotado} sRGB)`);
		console.log(`Item 4 (RelogioSol + arraste CPU 4×):   ${resumo.itens.item4_relogio_e_arraste.status} | controle reprova: ${controleItem4Reprovou ? 'PASS' : 'FAIL'} (base relogios=${relogiosNaBarraBase})`);
		console.log(`  Pior quadro arraste CPU 4×: ${piorQuadroCpu4xMs} ms (média ${mediaQuadroCpu4xMs} ms, limite <= 50 ms)`);
		console.log(`  Compilações shader arraste: ${metricasItem4.compilacoesShaderArraste} | Renders pós-soltar: ${rendersPosSoltar}`);
		console.log(`  Bytes previstos na home: ${bytesPrevistosGz} B gz (Parte 1: ${bytesParte1Gz} B + cola P2 est.: ${ESTIMATIVA_COLA_PARTE2_GZ} B / teto ${TETO_BYTES_GZ} B)`);
		console.log(`  Resultado geral: ${resumo.tudoPassou ? 'PASS' : 'FAIL'} (${resumo.duracaoS} s)`);

		if (!resumo.tudoPassou) process.exit(1);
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
