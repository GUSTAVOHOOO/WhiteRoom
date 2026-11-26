import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4428);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const REF_BASE_COMMIT = process.env.WR_Q8_BASE_COMMIT || '4ea7185';

const argRodada = process.argv[2] ?? '2';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/q8-rodada.mjs [numero-da-rodada] [--somente-controle]');
	process.exit(1);
}
const SOMENTE_CONTROLE = process.argv.includes('--somente-controle');
const rodada = Number(argRodada);
const outDocsDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q8', `rodada-${rodada}`);
const outIdeiasDir =
	process.env.WR_Q8_IDEIAS_DIR ||
	path.resolve(`C:/Users/Windows 11/Documents/WhiteRoom/ideias/q8-r${rodada}`);
fs.mkdirSync(outDocsDir, { recursive: true });
fs.mkdirSync(outIdeiasDir, { recursive: true });

const tempBaseDir = path.join(os.tmpdir(), `wr-q8-r${rodada}-${process.pid}-${Date.now()}`);
const tempBaseRepoDir = path.join(tempBaseDir, `base-${REF_BASE_COMMIT}`);

const VIEWPORTS_6 = [
	{ id: '1440x900', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080', label: '1920×1080 dpr 1,25', width: 1920, height: 1080, dpr: 1.25, isMobile: false, hasTouch: false },
	{ id: '390x844', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
	{ id: '844x390', label: '844×390 dpr 3', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
	{ id: '720x450', label: '720×450 (zoom 200%)', width: 720, height: 450, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '320x568', label: '320×568 dpr 2', width: 320, height: 568, dpr: 2, isMobile: true, hasTouch: true },
];

const OBRAS_ESPERADAS = [
	{ id: 'tracefarm', nome: 'TraceFarm', url: '/obras/tracefarm/' },
	{ id: 'clipes', nome: 'Clipes', url: '/obras/clipes/' },
	{ id: 'pde', nome: 'PDE Solver Studio', url: '/obras/pde/' },
	{ id: 'setac2', nome: 'SETAC² 2026', url: '/obras/setac2/' },
];

const TETO_BYTES_GZ = 2000;
const ALVO_BYTES_GZ = 2000;
const META_CONTRASTE_TEXTO = 4.5;
const TIMEOUT_GLOBAL_MS = 15 * 60 * 1000;
const MIN_RAM_LIVRE_BYTES = 1.5 * 1024 * 1024 * 1024;
const MAX_ESPERA_RAM_MS = 20 * 60 * 1000;

const MIME_TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'application/javascript; charset=utf-8',
	'.mjs': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.ico': 'image/x-icon',
	'.json': 'application/json; charset=utf-8',
	'.webmanifest': 'application/manifest+json; charset=utf-8',
};

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const gz9 = (buf) => zlib.gzipSync(buf, { level: 9 }).length;

async function aguardarRamLivre(etapa) {
	const inicio = Date.now();
	while (true) {
		const livre = os.freemem();
		const livreGb = (livre / 1073741824).toFixed(2);
		if (livre >= MIN_RAM_LIVRE_BYTES) {
			console.log(`  [RAM ${etapa}] livre: ${livreGb} GB (>= 1,50 GB)`);
			return;
		}
		if (Date.now() - inicio >= MAX_ESPERA_RAM_MS) {
			throw new Error(`RAM livre abaixo de 1,5 GB por 20 min em ${etapa} (${livreGb} GB).`);
		}
		console.log(`  [RAM ${etapa}] livre ${livreGb} GB < 1,50 GB — aguardando 60 s...`);
		await dormir(60_000);
	}
}

function rodarComando(comando, args, cwd = ROOT_DIR) {
	const inicio = Date.now();
	const linha = `${comando} ${args.join(' ')}`;
	const res = spawnSync(linha, {
		cwd,
		encoding: 'utf8',
		shell: true,
		maxBuffer: 15 * 1024 * 1024,
	});
	return {
		comando: linha,
		exitCode: res.status ?? 1,
		ok: res.status === 0,
		duracaoMs: Date.now() - inicio,
		stdout: (res.stdout ?? '').trim(),
		stderr: (res.stderr ?? '').trim(),
	};
}

function portaOcupada(porta) {
	return new Promise((resolve) => {
		const req = http.get(`http://${HOST}:${porta}/`, (res) => {
			res.resume();
			resolve(true);
		});
		req.on('error', () => resolve(false));
		req.setTimeout(500, () => {
			req.destroy();
			resolve(false);
		});
	});
}

async function subirServidorChaveavel(distInicial, porta) {
	if (await portaOcupada(porta)) {
		throw new Error(`Porta ${porta} já está ocupada.`);
	}
	let distAtual = distInicial;
	const server = http.createServer((req, res) => {
		const rawPath = (req.url ?? '/').split('?')[0];
		let reqPath = rawPath;
		try {
			reqPath = decodeURIComponent(rawPath);
		} catch {}
		const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
		let full = path.join(distAtual, rel);
		if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
			full = path.join(full, 'index.html');
		} else if (!fs.existsSync(full) && fs.existsSync(`${full}.html`)) {
			full = `${full}.html`;
		}
		const resolvido = path.resolve(full);
		const dentroDist = resolvido.startsWith(path.resolve(distAtual));
		if (dentroDist && fs.existsSync(resolvido) && fs.statSync(resolvido).isFile()) {
			const ext = path.extname(resolvido).toLowerCase();
			res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
			fs.createReadStream(resolvido).pipe(res);
			return;
		}
		const pag404 = path.join(distAtual, '404.html');
		res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
		if (fs.existsSync(pag404)) fs.createReadStream(pag404).pipe(res);
		else res.end('404');
	});
	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(porta, HOST, () => resolve());
	});
	return {
		definirDist: (novo) => {
			distAtual = novo;
		},
		fechar: () => new Promise((resolve) => server.close(() => resolve())),
	};
}

function extrairEBuildarCommit(commit, destinoDir) {
	fs.mkdirSync(destinoDir, { recursive: true });
	const arch = rodarComando('git', ['archive', commit, '|', 'tar', '-x', '-C', `"${destinoDir}"`]);
	if (!arch.ok) throw new Error(`git archive ${commit} falhou: ${arch.stderr}`);
	const nm = path.join(destinoDir, 'node_modules');
	fs.symlinkSync(path.join(ROOT_DIR, 'node_modules'), nm, 'junction');
	const bld = rodarComando('npx', ['astro', 'build'], destinoDir);
	if (!bld.ok) throw new Error(`astro build de ${commit} falhou: ${bld.stderr || bld.stdout}`);
	return path.join(destinoDir, 'dist');
}

function coletarImportsEstaticos(distDir, relArquivo, visitados = new Set()) {
	if (visitados.has(relArquivo)) return visitados;
	visitados.add(relArquivo);
	if (!relArquivo.endsWith('.js')) return visitados;
	const full = path.join(distDir, relArquivo);
	if (!fs.existsSync(full)) return visitados;
	const txt = fs.readFileSync(full, 'utf8');
	const dirRel = path.posix.dirname(relArquivo);
	for (const m of txt.matchAll(/(?:import|export)[^"'()]*?from\s*["'](\.[^"']+\.js)["']/g)) {
		coletarImportsEstaticos(distDir, path.posix.normalize(path.posix.join(dirRel, m[1])), visitados);
	}
	for (const m of txt.matchAll(/import\s*["'](\.[^"']+\.js)["']/g)) {
		coletarImportsEstaticos(distDir, path.posix.normalize(path.posix.join(dirRel, m[1])), visitados);
	}
	return visitados;
}

function medirBytesHome(distDir) {
	const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
	const htmlGz = gz9(Buffer.from(html));
	const scripts = [...html.matchAll(/src="(\/_astro\/[^"]+\.js)"/g)].map((m) => m[1]);
	const links = [...html.matchAll(/href="(\/_astro\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
	const critFiles = [...new Set([...scripts, ...links])];
	let critAssetsGz = 0;
	for (const f of critFiles) critAssetsGz += gz9(fs.readFileSync(path.join(distDir, f)));
	const astroFiles = fs.readdirSync(path.join(distDir, '_astro'));
	const preload = astroFiles.find((n) => n.startsWith('preload-helper'));
	const preloadGz = preload ? gz9(fs.readFileSync(path.join(distDir, '_astro', preload))) : 0;
	const homeCriticoGz = htmlGz + critAssetsGz + preloadGz;

	const transitivos = new Set();
	for (const f of critFiles) coletarImportsEstaticos(distDir, f.replace(/^\/+/, ''), transitivos);
	let critTransitivoAssetsGz = 0;
	for (const rel of transitivos) {
		const full = path.join(distDir, rel);
		if (fs.existsSync(full)) critTransitivoAssetsGz += gz9(fs.readFileSync(full));
	}
	const homeCriticoTransitivoGz = htmlGz + critTransitivoAssetsGz + preloadGz;

	const headerScriptsHome = scripts.filter((s) => /Header\.astro/i.test(s));
	const obraHtmlPath = path.join(distDir, 'obras', 'tracefarm', 'index.html');
	const obraHtml = fs.existsSync(obraHtmlPath) ? fs.readFileSync(obraHtmlPath, 'utf8') : '';
	const scriptsObra = [...obraHtml.matchAll(/src="(\/_astro\/[^"]+\.js)"/g)].map((m) => m[1]);

	const prefixosSomenteGate = ['debug.', 'medidor.', 'telemetria.', 'porta-telemetria.'];
	let totalRuntimeAssetsGz = 0;
	const porArquivo = {};
	for (const f of astroFiles) {
		if (!f.endsWith('.js') && !f.endsWith('.css')) continue;
		if (prefixosSomenteGate.some((p) => f.startsWith(p))) continue;
		const sz = gz9(fs.readFileSync(path.join(distDir, '_astro', f)));
		totalRuntimeAssetsGz += sz;
		porArquivo[f] = sz;
	}
	const totalHome3dGz = htmlGz + totalRuntimeAssetsGz;
	return {
		htmlGz,
		critAssetsGz,
		preloadGz,
		homeCriticoGz,
		homeCriticoTransitivoGz,
		totalHome3dGz,
		headerScriptSeparado: headerScriptsHome.length,
		scriptsObraCount: scriptsObra.length,
		porArquivo,
	};
}

function areaIntersecao(a, b) {
	if (!a || !b) return 0;
	const x0 = Math.max(a.minX, b.minX);
	const x1 = Math.min(a.maxX, b.maxX);
	const y0 = Math.max(a.minY, b.minY);
	const y1 = Math.min(a.maxY, b.maxY);
	if (x1 <= x0 || y1 <= y0) return 0;
	return Number(((x1 - x0) * (y1 - y0)).toFixed(1));
}

function lumRel(r, g, b) {
	const f = (v) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
	};
	return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

async function medirContrastePixel(page, seletor) {
	const info = await page.evaluate((sel) => {
		const el = document.querySelector(sel);
		if (!el) return null;
		const rng = document.createRange();
		rng.selectNodeContents(el);
		const r = rng.getBoundingClientRect();
		const cs = getComputedStyle(el);
		return { x: r.left, y: r.top, w: r.width, h: r.height, texto: el.textContent?.trim() ?? '', color: cs.color };
	}, seletor);
	if (!info || info.w < 2 || info.h < 2) return { ok: false, seletor, erro: 'elemento-invisivel' };
	const buf = await page.screenshot();
	const { data, info: img } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const x0 = Math.max(0, Math.floor(info.x));
	const y0 = Math.max(0, Math.floor(info.y));
	const x1 = Math.min(img.width, Math.ceil(info.x + info.w));
	const y1 = Math.min(img.height, Math.ceil(info.y + info.h));
	const lums = [];
	for (let y = y0; y < y1; y++) {
		for (let x = x0; x < x1; x++) {
			const idx = (y * img.width + x) * 4;
			lums.push(lumRel(data[idx], data[idx + 1], data[idx + 2]));
		}
	}
	lums.sort((a, b) => a - b);
	const bgL = lums[Math.floor(lums.length * 0.95)];
	const fgL = lums[Math.min(lums.length - 1, Math.max(0, Math.floor(lums.length * 0.01)))];
	const contraste = Number(((Math.max(bgL, fgL) + 0.05) / (Math.min(bgL, fgL) + 0.05)).toFixed(2));
	return { ok: contraste >= META_CONTRASTE_TEXTO, seletor, texto: info.texto, color: info.color, contraste };
}

async function medirImpressao(page) {
	await page.emulateMedia({ media: 'print' });
	await raf2(page);
	const res = await page.evaluate(() => {
		const main = document.getElementById('wr-conteudo');
		const csM = main ? getComputedStyle(main) : null;
		const rM = main?.getBoundingClientRect();
		const h1 = main?.querySelector('h1');
		const rH1 = h1?.getBoundingClientRect();
		const palco = document.querySelector('[data-palco]');
		const nav = document.querySelector('[data-quarto-nav]');
		const btnSimp = document.querySelector('[data-btn-modo-simples]');
		const btn3d = document.querySelector('[data-btn-ver-3d]');
		const contato = main?.querySelector('a[data-porta-contato-link="1"]');
		const rCont = contato?.getBoundingClientRect();
		const obrasVis = Array.from(document.querySelectorAll('[data-quarto-obras="1"] a[data-obra-link]')).filter((a) => {
			const r = a.getBoundingClientRect();
			return r.width > 50 && r.height > 20;
		}).length;
		return {
			quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
			mainFluxoNormal: Boolean(csM && csM.position !== 'fixed'),
			mainClipNone: csM?.clipPath === 'none',
			mainRect: rM ? { w: Math.round(rM.width), h: Math.round(rM.height) } : null,
			h1Visivel: Boolean(rH1 && rH1.width > 50 && rH1.height > 20),
			obrasVis,
			contatoVisivel: Boolean(rCont && rCont.width > 40 && rCont.height > 20),
			palcoOculto: !palco || getComputedStyle(palco).display === 'none',
			navOculto: !nav || getComputedStyle(nav).display === 'none',
			btnSimplesOculto: !btnSimp || getComputedStyle(btnSimp).display === 'none',
			btn3dOculto: !btn3d || getComputedStyle(btn3d).display === 'none',
			overflowOk: getComputedStyle(document.documentElement).overflowY !== 'hidden' && getComputedStyle(document.body).overflowY !== 'hidden',
		};
	});
	res.ok =
		res.quartoAtivo &&
		res.mainFluxoNormal &&
		res.mainClipNone &&
		(res.mainRect?.w ?? 0) > 200 &&
		(res.mainRect?.h ?? 0) > 200 &&
		res.h1Visivel &&
		res.obrasVis === 4 &&
		res.contatoVisivel &&
		res.palcoOculto &&
		res.navOculto &&
		res.btnSimplesOculto &&
		res.btn3dOculto &&
		res.overflowOk;
	return res;
}

async function raf2(page) {
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function decodificarRawRgba(pngBuf) {
	return sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

async function aguardarQuartoPronto(page, exigirNav = true, timeout = 20000) {
	await page.waitForFunction(
		(precisaNav) =>
			!document.querySelector('[data-splash-overlay]') &&
			document.documentElement.dataset.quartoPronto === '1' &&
			document.documentElement.dataset.headerLogoPronta === '1' &&
			document.documentElement.classList.contains('quarto-ativo') &&
			(!precisaNav ||
				document.documentElement.dataset.navEstado === 'pronta' ||
				Boolean(window.__wrNavegacao?.obterEstado()?.ativa)),
		exigirNav,
		{ timeout },
	);
	await dormir(220);
	await raf2(page);
}

async function aguardarRotaPronta(page, caminhoEsperado, timeout = 8000) {
	await page.waitForFunction(
		(alvo) => {
			const t = window.__wrRotas?.obterTelemetria();
			const main = document.getElementById('wr-conteudo');
			const canvas = document.querySelector('[data-palco]');
			const quartoAtivo = document.documentElement.classList.contains('quarto-ativo');
			const opCanvas = canvas instanceof HTMLElement ? Number(canvas.style.opacity || '1') : 1;
			const opMain = main ? Number(main.style.opacity || '1') : 1;
			const passagemFim = document.documentElement.dataset.wrPassagem !== '1';
			return Boolean(
				t &&
					t.caminhoAtual === alvo &&
					t.paginaMontada &&
					passagemFim &&
					main &&
					!main.inert &&
					!main.hasAttribute('aria-busy') &&
					(alvo === '/' && quartoAtivo ? opCanvas >= 0.999 : opMain >= 0.999),
			);
		},
		caminhoEsperado,
		{ timeout },
	);
	await raf2(page);
}

async function medirEstadoSimples(page) {
	return page.evaluate(() => {
		const root = document.documentElement;
		const main = document.getElementById('wr-conteudo');
		const header = document.querySelector('header');
		const csH = header ? getComputedStyle(header) : null;
		const csM = main ? getComputedStyle(main) : null;
		const csR = getComputedStyle(root);
		const rMain = main?.getBoundingClientRect();
		const btn3d = document.querySelector('[data-btn-ver-3d]');
		const cs3d = btn3d ? getComputedStyle(btn3d) : null;
		const r3d = btn3d?.getBoundingClientRect();
		const aviso = document.querySelector('[data-aviso-sem-webgl]');
		const csAv = aviso ? getComputedStyle(aviso) : null;
		const linksObras = Array.from(document.querySelectorAll('[data-quarto-obras="1"] li[data-obra-id] a[data-obra-link]')).map(
			(a) => ({
				id: a.getAttribute('data-obra-link'),
				href: a.getAttribute('href'),
				nome: a.querySelector('h2')?.textContent?.trim() ?? '',
			}),
		);
		const textoMain = (main?.innerText ?? '').trim();
		const btnSimplesVisiveis = Array.from(document.querySelectorAll('[data-btn-modo-simples]')).filter((el) => {
			const cs = getComputedStyle(el);
			const r = el.getBoundingClientRect();
			return !el.hasAttribute('hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
		}).length;
		return {
			quartoAtivo: root.classList.contains('quarto-ativo'),
			splashAtiva: root.classList.contains('splash-ativa'),
			wrModoSimples: root.dataset.wrModoSimples ?? null,
			mainVisivel: Boolean(main && csM && csM.display !== 'none' && rMain && rMain.width > 200 && rMain.height > 200),
			rolavel: csR.overflowY !== 'hidden' && getComputedStyle(document.body).overflowY !== 'hidden',
			headerSolido:
				csH?.backgroundColor === 'rgb(250, 250, 248)' &&
				csH?.borderBottomColor === 'rgb(235, 234, 230)' &&
				parseFloat(csH?.borderBottomWidth || '0') >= 1,
			h1: main?.querySelector('h1')?.textContent?.trim() ?? '',
			temFrase: textoMain.includes('Software sob medida, exposto como obra.'),
			temContato: Boolean(main?.querySelector('a[href="/contato/"][data-porta-contato-link="1"]')),
			linksObras,
			btnVer3dExiste: Boolean(btn3d),
			btnVer3dVisivel: Boolean(
				btn3d &&
					!btn3d.hasAttribute('hidden') &&
					!btn3d.hasAttribute('disabled') &&
					cs3d &&
					cs3d.display !== 'none' &&
					cs3d.visibility !== 'hidden' &&
					r3d &&
					r3d.width >= 44 &&
					r3d.height >= 44,
			),
			btnVer3dRect: r3d ? { w: Math.round(r3d.width), h: Math.round(r3d.height) } : null,
			avisoSemWebglVisivel: Boolean(
				aviso && !aviso.hasAttribute('hidden') && csAv && csAv.display !== 'none' && (aviso.textContent?.trim().length ?? 0) > 5,
			),
			btnSimplesVisiveis,
			temEnOuEmBreve: /\bEN\b|em breve/i.test(textoMain),
			overflowX: root.scrollWidth > window.innerWidth + 1,
		};
	});
}

async function rodarBateriaControle(browser, distAlvo, tag) {
	const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
	const page = await ctx.newPage();
	try {
		await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page, true);
		const noQuarto = await page.evaluate(() => ({
			temBtnSimples: Boolean(document.querySelector('[data-btn-modo-simples]')),
			temBtnVer3d: Boolean(document.querySelector('[data-btn-ver-3d]')),
		}));

		const antesRed = await page.evaluate(() => ({
			q: window.__wrQuarto?.obterEstado()?.movimentoReduzido ?? null,
			n: window.__wrNavegacao?.obterEstado()?.movimentoReduzido ?? null,
			attr: document.documentElement.dataset.wrMovimentoReduzido ?? null,
		}));
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await dormir(120);
		const depoisRed = await page.evaluate(() => ({
			q: window.__wrQuarto?.obterEstado()?.movimentoReduzido ?? null,
			n: window.__wrNavegacao?.obterEstado()?.movimentoReduzido ?? null,
			attr: document.documentElement.dataset.wrMovimentoReduzido ?? null,
		}));
		await page.emulateMedia({ reducedMotion: 'no-preference' });

		await page.goto(`${URL_BASE}/?simples=1`, { waitUntil: 'load' });
		await dormir(350);
		const simplesUrl = await page.evaluate(() => ({
			quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
			splashAtiva: document.documentElement.classList.contains('splash-ativa'),
			wrModoSimples: document.documentElement.dataset.wrModoSimples ?? null,
			temBtnVer3d: Boolean(document.querySelector('[data-btn-ver-3d]')),
		}));

		await page.goto(`${URL_BASE}/?splash=falha`, { waitUntil: 'load' });
		await dormir(500);
		const falha = await page.evaluate(() => ({
			temAvisoSemWebgl: Boolean(document.querySelector('[data-aviso-sem-webgl]')),
			temFraseNoMain: (document.getElementById('wr-conteudo')?.innerText ?? '').includes(
				'Software sob medida, exposto como obra.',
			),
		}));

		return {
			tag,
			distAlvo,
			temBtnSimples: noQuarto.temBtnSimples,
			temBtnVer3d: noQuarto.temBtnVer3d,
			antesRed,
			depoisRed,
			liveReducedReagiu: depoisRed.q === true && depoisRed.n === true,
			simplesUrlRespeitado: !simplesUrl.quartoAtivo && !simplesUrl.splashAtiva && simplesUrl.wrModoSimples === '1',
			avisoFalhaPresente: falha.temAvisoSemWebgl && falha.temFraseNoMain,
			reprovouTodosCasosNovos:
				!noQuarto.temBtnSimples &&
				!noQuarto.temBtnVer3d &&
				!(depoisRed.q === true && depoisRed.n === true) &&
				!(!simplesUrl.quartoAtivo && !simplesUrl.splashAtiva && simplesUrl.wrModoSimples === '1') &&
				!(falha.temAvisoSemWebgl && falha.temFraseNoMain),
		};
	} finally {
		await ctx.close();
	}
}

const consoleErros = [];
const consoleAvisosWebgl = [];

function anexarConsole(page, tag, ignorar404 = false) {
	page.on('console', (msg) => {
		const txt = msg.text();
		if (msg.type() === 'error') {
			if (ignorar404 && (txt.includes('status of 404') || txt.includes('ERR_FAILED'))) return;
			consoleErros.push(`[${tag}] ${txt}`);
		} else if (msg.type() === 'warning' && /webgl|shader|gl_/i.test(txt)) {
			consoleAvisosWebgl.push(`[${tag}] ${txt}`);
		}
	});
	page.on('pageerror', (err) => {
		consoleErros.push(`[${tag}] pageerror: ${err.message}`);
	});
}

let srv = null;
let browser = null;

const limparTemp = () => {
	try {
		const nm = path.join(tempBaseRepoDir, 'node_modules');
		if (fs.existsSync(nm)) fs.unlinkSync(nm);
	} catch {}
	try {
		fs.rmSync(tempBaseDir, { recursive: true, force: true });
	} catch {}
};

const timerGlobal = setTimeout(async () => {
	console.error('[Q8] Limite global de 15 min atingido — encerrando.');
	try {
		await browser?.close();
	} catch {}
	try {
		await srv?.fechar();
	} catch {}
	limparTemp();
	process.exit(124);
}, TIMEOUT_GLOBAL_MS);
timerGlobal.unref?.();

const resultados = {};

try {
	console.log(`[Q8 rodada ${rodada}] 1/9 RAM + astro check + astro build + bytes vs ${REF_BASE_COMMIT}...`);
	await aguardarRamLivre('build');
	const checkRes = rodarComando('npx', ['astro', 'check']);
	const buildRes = checkRes.ok ? rodarComando('npx', ['astro', 'build']) : { ok: false, stdout: '', stderr: 'Ignorado' };
	if (!checkRes.ok || !buildRes.ok) {
		console.error(checkRes.stdout || checkRes.stderr || buildRes.stdout || buildRes.stderr);
		process.exit(1);
	}
	const distBase = SOMENTE_CONTROLE ? DIST_DIR : extrairEBuildarCommit(REF_BASE_COMMIT, tempBaseRepoDir);
	const bytesBase = medirBytesHome(distBase);
	const bytesAtual = medirBytesHome(DIST_DIR);
	const deltaCriticoGz = bytesAtual.homeCriticoGz - bytesBase.homeCriticoGz;
	const deltaCriticoTransitivoGz = bytesAtual.homeCriticoTransitivoGz - bytesBase.homeCriticoTransitivoGz;
	const deltaTotal3dGz = bytesAtual.totalHome3dGz - bytesBase.totalHome3dGz;
	console.log(
		`  check & build OK · vs ${REF_BASE_COMMIT}: critico=${deltaCriticoGz >= 0 ? '+' : ''}${deltaCriticoGz} B (transitivo ${deltaCriticoTransitivoGz >= 0 ? '+' : ''}${deltaCriticoTransitivoGz} B), total3d=${deltaTotal3dGz >= 0 ? '+' : ''}${deltaTotal3dGz} B (teto ${TETO_BYTES_GZ} B)`,
	);

	await aguardarRamLivre('chrome');
	srv = await subirServidorChaveavel(DIST_DIR, PORTA);
	browser = await chromium.launch({
		channel: 'chrome',
		headless: true,
		args: ['--use-angle=d3d11'],
	});

	// =========================================================================
	// 2. CONTROLE NA BASE 4ea7185: DEVE REPROVAR EM CADA CASO NOVO
	// =========================================================================
	console.log(`[Q8 rodada ${rodada}] 2/9 Controle na base ${REF_BASE_COMMIT} (deve reprovar)...`);
	srv.definirDist(distBase);
	const ctrl = await rodarBateriaControle(browser, distBase, REF_BASE_COMMIT);
	resultados.controleBase = {
		ok: ctrl.reprovouTodosCasosNovos,
		...ctrl,
	};
	console.log(
		`  controle ${REF_BASE_COMMIT}: reprovouTodos=${ctrl.reprovouTodosCasosNovos} (btnSimples=${ctrl.temBtnSimples}, btn3d=${ctrl.temBtnVer3d}, liveRed=${ctrl.liveReducedReagiu}, simplesUrl=${ctrl.simplesUrlRespeitado}, avisoFalha=${ctrl.avisoFalhaPresente})`,
	);

	if (SOMENTE_CONTROLE) {
		fs.writeFileSync(
			path.join(outDocsDir, `controle-${REF_BASE_COMMIT}.json`),
			JSON.stringify({ data: new Date().toISOString(), base: REF_BASE_COMMIT, controle: ctrl }, null, 2),
		);
		process.exit(ctrl.reprovouTodosCasosNovos ? 0 : 1);
	}
	srv.definirDist(DIST_DIR);

	// =========================================================================
	// 3. SEM JS E SEM WEBGL (?splash=falha + WebGL bloqueado)
	// =========================================================================
	console.log(`[Q8 rodada ${rodada}] 3/9 Sem JS e sem WebGL (bloqueado e ?splash=falha)...`);
	{
		const semJsDetalhes = {};
		for (const vp of [VIEWPORTS_6[0], VIEWPORTS_6[2]]) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
				javaScriptEnabled: false,
			});
			const page = await ctx.newPage();
			try {
				await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
				const st = await medirEstadoSimples(page);
				const temNoscript = await page.evaluate(() => Boolean(document.querySelector('main noscript')));
				const ordemOk =
					st.linksObras.length === 4 &&
					OBRAS_ESPERADAS.every((e, i) => st.linksObras[i].id === e.id && st.linksObras[i].href === e.url);
				await page.click('[data-quarto-obras="1"] a[data-obra-link="tracefarm"]');
				const obraPath = new URL(page.url()).pathname;
				await page.click('main a[data-voltar-quarto="1"]');
				const voltaPath = new URL(page.url()).pathname;
				await page.click('main a[data-porta-contato-link="1"]');
				const contatoPath = new URL(page.url()).pathname;
				const resp404 = await page.goto(`${URL_BASE}/nao-existe-q8/`, { waitUntil: 'load' });
				const status404 = resp404?.status() ?? 0;
				await page.click('main a[data-voltar-quarto="1"]');
				const volta404Path = new URL(page.url()).pathname;

				semJsDetalhes[vp.id] = {
					ok:
						!st.quartoAtivo &&
						st.mainVisivel &&
						st.rolavel &&
						st.headerSolido &&
						st.h1 === 'WhiteRoom' &&
						st.temFrase &&
						st.temContato &&
						ordemOk &&
						!st.btnVer3dVisivel &&
						st.btnSimplesVisiveis === 0 &&
						temNoscript &&
						!st.temEnOuEmBreve &&
						!st.overflowX &&
						obraPath === '/obras/tracefarm/' &&
						voltaPath === '/' &&
						contatoPath === '/contato/' &&
						status404 === 404 &&
						volta404Path === '/',
					st,
					temNoscript,
					ordemOk,
					obraPath,
					voltaPath,
					contatoPath,
					status404,
					volta404Path,
				};
			} finally {
				await ctx.close();
			}
		}

		let semWebglRes;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			await ctx.addInitScript(() => {
				const orig = HTMLCanvasElement.prototype.getContext;
				HTMLCanvasElement.prototype.getContext = function (type, ...args) {
					if (typeof type === 'string' && /webgl/i.test(type)) return null;
					return orig.call(this, type, ...args);
				};
			});
			const page = await ctx.newPage();
			anexarConsole(page, 'sem-webgl');
			try {
				await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
				await page.waitForFunction(
					() => !document.documentElement.classList.contains('splash-ativa') && !document.documentElement.classList.contains('quarto-ativo'),
					undefined,
					{ timeout: 10000 },
				);
				await dormir(350);
				const st = await medirEstadoSimples(page);
				await page.click('[data-quarto-obras="1"] a[data-obra-link="pde"]');
				await aguardarRotaPronta(page, '/obras/pde/');
				const pdeOk = new URL(page.url()).pathname === '/obras/pde/';
				await page.goBack();
				await aguardarRotaPronta(page, '/');
				const stVolta = await medirEstadoSimples(page);
				semWebglRes = {
					ok:
						!st.quartoAtivo &&
						st.mainVisivel &&
						st.rolavel &&
						st.headerSolido &&
						!st.btnVer3dVisivel &&
						st.avisoSemWebglVisivel &&
						pdeOk &&
						!stVolta.quartoAtivo &&
						!stVolta.btnVer3dVisivel &&
						stVolta.avisoSemWebglVisivel,
					st,
					pdeOk,
					stVolta,
				};
			} finally {
				await ctx.close();
			}
		}

		let splashFalhaRes;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarConsole(page, 'splash-falha');
			try {
				await page.goto(`${URL_BASE}/?splash=falha`, { waitUntil: 'load' });
				await page.waitForFunction(
					() => !document.documentElement.classList.contains('splash-ativa') && !document.documentElement.classList.contains('quarto-ativo'),
					undefined,
					{ timeout: 10000 },
				);
				await dormir(350);
				const st = await medirEstadoSimples(page);
				splashFalhaRes = {
					ok: !st.quartoAtivo && st.mainVisivel && st.rolavel && st.headerSolido && !st.btnVer3dVisivel && st.avisoSemWebglVisivel,
					st,
				};
			} finally {
				await ctx.close();
			}
		}

		resultados.semJsESemWebGL = {
			ok: Object.values(semJsDetalhes).every((d) => d.ok) && semWebglRes.ok && splashFalhaRes.ok,
			semJs: semJsDetalhes,
			semWebgl: semWebglRes,
			splashFalha: splashFalhaRes,
		};
		console.log(
			`  sem JS / sem WebGL: ${resultados.semJsESemWebGL.ok ? 'PASS' : 'FAIL'} · semJs1440=${semJsDetalhes['1440x900'].ok} · semJs390=${semJsDetalhes['390x844'].ok} · webglBloq=${semWebglRes.ok} · falha=${splashFalhaRes.ok}`,
		);
	}

	// =========================================================================
	// 4. ALTERNÂNCIA (10x), CONTEXTO WEBGL, ROTAS, ?simples SEM FANTASMA, PERDA PERMANENTE E REDE
	// =========================================================================
	console.log(`[Q8 rodada ${rodada}] 4/9 Alternância (10x), WebGL (ctxId=1), perda permanente, ?simples e retentativa de rede...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'alternancia', true);
		let fluxoPrincipal;
		try {
			await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
			await aguardarQuartoPronto(page, true);
			const inicio = await page.evaluate(() => ({
				ctxId: window.__wrRotas?.obterEstatisticasPalco()?.contextoId ?? 0,
				perdas: window.__wrRotas?.obterEstatisticasPalco()?.perdasContexto ?? -1,
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? -1,
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
			}));

			await page.click('[data-btn-modo-simples]');
			await raf2(page);
			const qAntesPausa = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? -1);
			await dormir(1500);
			const aposSimples = await page.evaluate(() => ({
				palco: window.__wrRotas?.obterEstatisticasPalco(),
				sessao: sessionStorage.getItem('wr_modo_simples'),
			}));
			const stSimples = await medirEstadoSimples(page);
			const desenhosEmPausa = (aposSimples.palco?.quadrosDesenhados ?? -1) - qAntesPausa;

			await page.click('[data-quarto-obras="1"] a[data-obra-link="tracefarm"]');
			await aguardarRotaPronta(page, '/obras/tracefarm/');
			const naObra = await page.evaluate(() => ({
				path: location.pathname,
				h1: document.querySelector('main h1')?.textContent?.trim() ?? '',
				pausado: window.__wrRotas?.obterEstatisticasPalco()?.pausado ?? false,
			}));
			await page.goBack();
			await aguardarRotaPronta(page, '/');
			const voltaObra = await medirEstadoSimples(page);

			await page.click('main a[data-porta-contato-link="1"]');
			await aguardarRotaPronta(page, '/contato/');
			const noContato = await page.evaluate(() => location.pathname === '/contato/' && document.querySelector('main h1')?.textContent?.trim() === 'Contato');
			await page.keyboard.press('Escape');
			await aguardarRotaPronta(page, '/');
			const voltaContato = await medirEstadoSimples(page);

			await page.evaluate(() => window.__wrRotas?.navegarPara('/inexistente-q8-r2/'));
			await aguardarRotaPronta(page, '/inexistente-q8-r2/');
			const na404 = await page.evaluate(() => document.querySelector('main')?.dataset.wrPagina === '404');
			await page.keyboard.press('Escape');
			await aguardarRotaPronta(page, '/');
			const volta404 = await medirEstadoSimples(page);

			await page.click('[data-menu-obras-gatilho]');
			await raf2(page);
			await page.keyboard.press('Escape');
			await raf2(page);
			const escMenuSimplesOk = await page.evaluate(
				() =>
					!document.querySelector('[data-menu-obras]')?.hasAttribute('open') &&
					location.pathname === '/' &&
					!document.documentElement.classList.contains('quarto-ativo'),
			);

			await page.evaluate(() => {
				window.__wrRotas?.navegarPara('/obras/clipes/');
				setTimeout(() => window.__wrRotas?.navegarPara('/obras/setac2/'), 40);
			});
			await aguardarRotaPronta(page, '/obras/setac2/');
			const duploCliqueOk = await page.evaluate(() => location.pathname === '/obras/setac2/' && !document.getElementById('wr-conteudo')?.inert);
			await page.keyboard.press('Escape');
			await aguardarRotaPronta(page, '/');

			// 10 alternâncias consecutivas 3D <-> simples mantendo 1 contexto WebGL, 0 perdas e 0 splashes extras
			let dezAlternanciasOk = true;
			for (let i = 0; i < 10; i++) {
				await page.click('[data-btn-ver-3d]');
				await aguardarQuartoPronto(page, true);
				if (i < 9) {
					await page.click('[data-btn-modo-simples]');
					await raf2(page);
					const paus = await page.evaluate(
						() => !document.documentElement.classList.contains('quarto-ativo') && window.__wrRotas?.obterEstatisticasPalco()?.pausado === true,
					);
					if (!paus) dezAlternanciasOk = false;
				}
			}
			const aposVolta3d = await page.evaluate(() => ({
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				sessao: sessionStorage.getItem('wr_modo_simples'),
				palco: window.__wrRotas?.obterEstatisticasPalco(),
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? -1,
				navAtiva: document.querySelector('[data-quarto-nav]')?.dataset.navAtiva === '1',
			}));

			await page.click('[data-btn-modo-simples]');
			await raf2(page);
			await page.reload({ waitUntil: 'load' });
			await dormir(400);
			const aposReloadSimples = await medirEstadoSimples(page);
			const splashAposReload = await page.evaluate(() => window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0);

			fluxoPrincipal = {
				ok:
					inicio.ctxId === 1 &&
					inicio.splashExec === 1 &&
					aposSimples.sessao === '1' &&
					aposSimples.palco?.pausado === true &&
					desenhosEmPausa === 0 &&
					!stSimples.quartoAtivo &&
					stSimples.headerSolido &&
					stSimples.mainVisivel &&
					stSimples.btnVer3dVisivel &&
					naObra.path === '/obras/tracefarm/' &&
					naObra.pausado &&
					!voltaObra.quartoAtivo &&
					voltaObra.headerSolido &&
					noContato &&
					!voltaContato.quartoAtivo &&
					na404 &&
					!volta404.quartoAtivo &&
					escMenuSimplesOk &&
					duploCliqueOk &&
					dezAlternanciasOk &&
					aposVolta3d.quartoAtivo &&
					aposVolta3d.sessao === null &&
					aposVolta3d.palco?.contextoId === 1 &&
					aposVolta3d.palco?.perdasContexto === 0 &&
					aposVolta3d.palco?.pausado === false &&
					aposVolta3d.splashExec === 1 &&
					aposVolta3d.navAtiva &&
					!aposReloadSimples.quartoAtivo &&
					aposReloadSimples.headerSolido &&
					aposReloadSimples.btnVer3dVisivel &&
					splashAposReload === 0,
				inicio,
				desenhosEmPausa,
				dezAlternanciasOk,
				aposSimples,
				naObra,
				noContato,
				na404,
				escMenuSimplesOk,
				duploCliqueOk,
				aposVolta3d,
				aposReloadSimples: {
					quartoAtivo: aposReloadSimples.quartoAtivo,
					headerSolido: aposReloadSimples.headerSolido,
					btnVer3dVisivel: aposReloadSimples.btnVer3dVisivel,
					splashAposReload,
				},
			};
		} finally {
			await ctx.close();
		}

		// 4b. ?simples=1 -> "Ver em 3D" sem splash, sem troca fantasma de main, preservando #wr-anuncio
		const ctxDir = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pDir = await ctxDir.newPage();
		anexarConsole(pDir, 'simples-url-direta');
		let urlDireta;
		try {
			await pDir.goto(`${URL_BASE}/?simples=1`, { waitUntil: 'load' });
			await pDir.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
			await dormir(350);
			const antes = await medirEstadoSimples(pDir);
			const palcoAntes = await pDir.evaluate(() => {
				window.__wrMainRef = document.getElementById('wr-conteudo');
				return {
					palco: window.__wrRotas?.obterEstatisticasPalco(),
					splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0,
					navIni: window.__wrRotas?.obterTelemetria()?.navegacoesIniciadas ?? 0,
				};
			});
			await pDir.click('[data-btn-ver-3d]');
			await aguardarQuartoPronto(pDir, true);
			await dormir(200);
			const depois = await pDir.evaluate((navAnt) => ({
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				palco: window.__wrRotas?.obterEstatisticasPalco(),
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0,
				navAtiva: document.querySelector('[data-quarto-nav]')?.dataset.navAtiva === '1',
				search: location.search,
				mesmoMain: document.getElementById('wr-conteudo') === window.__wrMainRef,
				anuncio: document.getElementById('wr-anuncio')?.textContent?.trim() ?? '',
				navDelta: (window.__wrRotas?.obterTelemetria()?.navegacoesIniciadas ?? 0) - navAnt,
			}), palcoAntes.navIni);
			urlDireta = {
				ok:
					!antes.quartoAtivo &&
					antes.mainVisivel &&
					antes.btnVer3dVisivel &&
					palcoAntes.palco === null &&
					palcoAntes.splashExec === 0 &&
					depois.quartoAtivo &&
					depois.palco?.contextoId === 1 &&
					depois.palco?.perdasContexto === 0 &&
					depois.splashExec === 0 &&
					depois.navAtiva &&
					depois.search === '' &&
					depois.mesmoMain &&
					depois.anuncio === 'Quarto em 3D ativado.' &&
					depois.navDelta === 0,
				antes: { quartoAtivo: antes.quartoAtivo, mainVisivel: antes.mainVisivel, btnVer3dVisivel: antes.btnVer3dVisivel },
				palcoAntes,
				depois,
			};
		} finally {
			await ctxDir.close();
		}

		// 4c. Link direto /contato/ com wr_modo_simples=1 -> voltar -> mantém simples sem carregar 3D
		const ctxCont = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		await ctxCont.addInitScript(() => {
			try {
				sessionStorage.setItem('wr_modo_simples', '1');
			} catch {}
		});
		const pCont = await ctxCont.newPage();
		anexarConsole(pCont, 'direto-contato-simples');
		let diretoContatoSimples;
		try {
			await pCont.goto(`${URL_BASE}/contato/`, { waitUntil: 'load' });
			await pCont.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
			await dormir(700);
			const palcoNoContato = await pCont.evaluate(() => window.__wrRotas?.obterEstatisticasPalco());
			await pCont.click('main a[data-voltar-quarto="1"]');
			await aguardarRotaPronta(pCont, '/');
			const stHome = await medirEstadoSimples(pCont);
			const palcoNaHome = await pCont.evaluate(() => window.__wrRotas?.obterEstatisticasPalco());
			diretoContatoSimples = {
				ok: palcoNoContato === null && palcoNaHome === null && !stHome.quartoAtivo && stHome.mainVisivel && stHome.btnVer3dVisivel,
				palcoNoContato,
				palcoNaHome,
				quartoAtivo: stHome.quartoAtivo,
			};
		} finally {
			await ctxCont.close();
		}

		// 4d. WebGL perdido de vez (isContextLost) + falha de rede ao baixar modo-quarto com retentativa
		let contextoPerdidoRes;
		{
			const ctxLost = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pLost = await ctxLost.newPage();
			anexarConsole(pLost, 'contexto-perdido');
			try {
				await pLost.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(pLost, true);
				await pLost.click('[data-btn-modo-simples]');
				await raf2(pLost);
				await pLost.evaluate(() => {
					const gl = document.querySelector('[data-palco]')?.getContext('webgl2');
					gl?.getExtension('WEBGL_lose_context')?.loseContext();
				});
				await dormir(200);
				const est = await pLost.evaluate(() => {
					const btn = document.querySelector('[data-btn-ver-3d]');
					const aviso = document.querySelector('[data-aviso-sem-webgl]');
					const gl = document.querySelector('[data-palco]')?.getContext('webgl2');
					return {
						isContextLost: Boolean(gl?.isContextLost()),
						btnHidden: Boolean(btn?.hasAttribute('hidden')),
						btnDisabled: Boolean(btn?.hasAttribute('disabled')),
						avisoVisivel: Boolean(aviso && !aviso.hasAttribute('hidden')),
						quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					};
				});
				contextoPerdidoRes = {
					ok: est.isContextLost && est.btnHidden && est.btnDisabled && est.avisoVisivel && !est.quartoAtivo,
					est,
				};
			} finally {
				await ctxLost.close();
			}
		}

		let falhaRedeRetryRes;
		{
			const ctxNet = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pNet = await ctxNet.newPage();
			anexarConsole(pNet, 'falha-rede-modo-quarto', true);
			try {
				let tent = 0;
				await pNet.route('**/_astro/modo-quarto*.js', async (route) => {
					tent += 1;
					if (tent === 1) return route.abort('failed');
					await route.continue();
				});
				await pNet.goto(`${URL_BASE}/?simples=1`, { waitUntil: 'load' });
				await pNet.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
				await dormir(250);
				await pNet.click('[data-btn-ver-3d]');
				await pNet.waitForFunction(() => !document.querySelector('[data-btn-ver-3d]')?.hasAttribute('aria-busy'), undefined, { timeout: 8000 });
				await dormir(150);
				const aposFalha = await pNet.evaluate(() => {
					const btn = document.querySelector('[data-btn-ver-3d]');
					const aviso = document.querySelector('[data-aviso-sem-webgl]');
					return {
						wrSemWebgl: document.documentElement.dataset.wrSemWebgl ?? null,
						search: location.search,
						btnHidden: Boolean(btn?.hasAttribute('hidden')),
						btnDisabled: Boolean(btn?.hasAttribute('disabled')),
						avisoVisivel: Boolean(aviso && !aviso.hasAttribute('hidden')),
						avisoTexto: aviso?.textContent?.trim() ?? '',
					};
				});
				await pNet.click('[data-btn-ver-3d]');
				await aguardarQuartoPronto(pNet, true);
				const aposRetry = await pNet.evaluate(() => ({
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					ctxId: window.__wrRotas?.obterEstatisticasPalco()?.contextoId ?? 0,
					search: location.search,
				}));
				const msgPropria =
					aposFalha.avisoVisivel &&
					/rede|carregar|tent/i.test(aposFalha.avisoTexto) &&
					!/indisponível neste navegador/i.test(aposFalha.avisoTexto);
				falhaRedeRetryRes = {
					ok:
						tent >= 2 &&
						aposFalha.wrSemWebgl !== '1' &&
						aposFalha.search.includes('simples=1') &&
						!aposFalha.btnHidden &&
						!aposFalha.btnDisabled &&
						msgPropria &&
						aposRetry.quartoAtivo &&
						aposRetry.ctxId === 1 &&
						aposRetry.search === '',
					tent,
					aposFalha,
					msgPropria,
					aposRetry,
				};
			} finally {
				await ctxNet.close();
			}
		}

		// 4e. Entrada direta (e reload) em /obras/tracefarm/, /contato/ e /404/ -> volta por Voltar, logo e Esc mantém [data-btn-modo-simples]
		const entradaDiretaVoltaQuarto = {};
		for (const caso of [
			{ id: 'obraVoltar', url: '/obras/tracefarm/', reload: true, volta: 'voltar' },
			{ id: 'contatoLogo', url: '/contato/', reload: false, volta: 'logo' },
			{ id: 'erro404Esc', url: '/nao-existe-q8-r3/', reload: false, volta: 'esc' },
		]) {
			const ctxDirVolta = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pDv = await ctxDirVolta.newPage();
			anexarConsole(pDv, `direto-${caso.id}`, caso.id === 'erro404Esc');
			try {
				await pDv.goto(`${URL_BASE}${caso.url}`, { waitUntil: 'load' });
				await pDv.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
				if (caso.reload) {
					await pDv.reload({ waitUntil: 'load' });
					await pDv.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
				}
				await dormir(250);
				if (caso.volta === 'voltar') await pDv.click('main a[data-voltar-quarto="1"]');
				else if (caso.volta === 'logo') await pDv.click('header a[href="/"]');
				else await pDv.keyboard.press('Escape');
				await aguardarRotaPronta(pDv, '/');
				await aguardarQuartoPronto(pDv, true);
				const btnEst = await pDv.evaluate(() => {
					const btns = document.querySelectorAll('[data-btn-modo-simples]');
					const b = btns[0] ?? null;
					const cs = b ? getComputedStyle(b) : null;
					const r = b?.getBoundingClientRect();
					return {
						qtd: btns.length,
						visivel: Boolean(b && cs && cs.display !== 'none' && cs.visibility !== 'hidden' && r && r.width >= 44 && r.height >= 44),
					};
				});
				let alternouSimples = false;
				if (btnEst.visivel) {
					await pDv.click('[data-btn-modo-simples]');
					await raf2(pDv);
					const stS = await medirEstadoSimples(pDv);
					alternouSimples = !stS.quartoAtivo && stS.mainVisivel && stS.btnVer3dVisivel;
				}
				entradaDiretaVoltaQuarto[caso.id] = {
					ok: btnEst.qtd === 1 && btnEst.visivel && alternouSimples,
					...btnEst,
					alternouSimples,
				};
			} finally {
				await ctxDirVolta.close();
			}
		}
		const entradaDiretaOk = Object.values(entradaDiretaVoltaQuarto).every((c) => c.ok);

		resultados.alternanciaEContexto = {
			ok:
				fluxoPrincipal.ok &&
				urlDireta.ok &&
				diretoContatoSimples.ok &&
				contextoPerdidoRes.ok &&
				falhaRedeRetryRes.ok &&
				entradaDiretaOk,
			fluxoPrincipal,
			urlDireta,
			diretoContatoSimples,
			contextoPerdidoRes,
			falhaRedeRetryRes,
			entradaDiretaVoltaQuarto,
		};
		console.log(
			`  alternância (10x) + perda + rede + entrada direta: ${resultados.alternanciaEContexto.ok ? 'PASS' : 'FAIL'} · pausaDraws=${fluxoPrincipal.desenhosEmPausa} · 10x=${fluxoPrincipal.dezAlternanciasOk} · ctxId=${fluxoPrincipal.aposVolta3d.palco?.contextoId} · replaceLimpo=${urlDireta.ok} · ctxPerdido=${contextoPerdidoRes.ok} · redeRetry=${falhaRedeRetryRes.ok} · direta3=${entradaDiretaOk}`,
		);
	}

	// =========================================================================
	// 5. MOVIMENTO REDUZIDO (INICIAL + AO VIVO SEM RECRIAR NAV + SIMPLES/EXPOSIÇÃO)
	// =========================================================================
	console.log(`[Q8 rodada ${rodada}] 5/9 Movimento reduzido (inicial, olhar/arrasto/foco/celular, simples->3D, exposição->3D)...`);
	{
		const ctxRed = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			deviceScaleFactor: 1,
			reducedMotion: 'reduce',
		});
		const pRed = await ctxRed.newPage();
		anexarConsole(pRed, 'reduzido-inicial');
		await pRed.addInitScript(() => {
			window.__wrQ8Fade = { inicio: null, fim: null };
			const rastrear = () => {
				const ov = document.querySelector('[data-splash-overlay]');
				if (ov instanceof HTMLElement) {
					if (window.__wrQ8Fade.inicio === null && (ov.style.zIndex === '9999' || (ov.style.opacity !== '' && Number(ov.style.opacity) < 1))) {
						window.__wrQ8Fade.inicio = performance.now();
					}
					requestAnimationFrame(rastrear);
				} else if (window.__wrQ8Fade.inicio !== null && window.__wrQ8Fade.fim === null) {
					window.__wrQ8Fade.fim = performance.now();
				} else if (window.__wrQ8Fade.fim === null) {
					requestAnimationFrame(rastrear);
				}
			};
			requestAnimationFrame(rastrear);
		});
		let reduzidoInicial;
		try {
			await pRed.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
			await pRed.waitForFunction(
				() =>
					!document.querySelector('[data-splash-overlay]') &&
					document.documentElement.dataset.quartoPronto === '1' &&
					document.documentElement.classList.contains('quarto-ativo'),
				undefined,
				{ timeout: 15000 },
			);
			await dormir(100);
			const estadoChegada = await pRed.evaluate(() => {
				const q = window.__wrQuarto?.obterEstado();
				const btn = document.querySelector('[data-btn-modo-simples]');
				const cs = btn ? getComputedStyle(btn) : null;
				const r = btn?.getBoundingClientRect();
				const fd = window.__wrQ8Fade ?? { inicio: null, fim: null };
				return {
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					movimentoReduzido: q?.movimentoReduzido ?? false,
					cameraMoveu: q?.cameraMoveuEmReduzido ?? true,
					wrMovRed: document.documentElement.dataset.wrMovimentoReduzido ?? null,
					fadeInicioMs: fd.inicio,
					fadeFimMs: fd.fim,
					btnSimplesVisivel: Boolean(btn && cs && cs.display !== 'none' && r && r.width > 0 && r.height > 0),
				};
			});
			const durFadeChegadaMs =
				estadoChegada.fadeInicioMs !== null && estadoChegada.fadeFimMs !== null
					? Number((estadoChegada.fadeFimMs - estadoChegada.fadeInicioMs).toFixed(1))
					: 9999;

			const q0 = await pRed.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0);
			const bufA = await pRed.screenshot();
			await dormir(2000);
			const bufB = await pRed.screenshot();
			const q1 = await pRed.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0);
			const rawA = await decodificarRawRgba(bufA);
			const rawB = await decodificarRawRgba(bufB);
			const diffPx2s = pixelmatch(rawA.data, rawB.data, null, rawA.info.width, rawA.info.height, { threshold: 0.01 });
			const pctDiff2s = Number(((diffPx2s / (rawA.info.width * rawA.info.height)) * 100).toFixed(4));

			await pRed.evaluate(() => window.__wrRotas?.prebuscarObra('tracefarm'));
			await dormir(150);
			const tIda0 = Date.now();
			await pRed.evaluate(() => window.__wrRotas?.entrarNaObra('tracefarm'));
			await aguardarRotaPronta(pRed, '/obras/tracefarm/');
			const durPassagemIdaMs = Date.now() - tIda0;

			const tVolta0 = Date.now();
			await pRed.goBack();
			await aguardarRotaPronta(pRed, '/');
			const durPassagemVoltaMs = Date.now() - tVolta0;

			reduzidoInicial = {
				ok:
					estadoChegada.quartoAtivo &&
					estadoChegada.movimentoReduzido &&
					!estadoChegada.cameraMoveu &&
					estadoChegada.wrMovRed === '1' &&
					estadoChegada.btnSimplesVisivel &&
					durFadeChegadaMs <= 300 &&
					pctDiff2s === 0 &&
					q1 - q0 === 0 &&
					durPassagemIdaMs <= 200 &&
					durPassagemVoltaMs <= 200,
				estadoChegada,
				durFadeChegadaMs,
				diffPx2s,
				pctDiff2s,
				draws2s: q1 - q0,
				durPassagemIdaMs,
				durPassagemVoltaMs,
			};
		} finally {
			await ctxRed.close();
		}

		// 5b. Alternância ao vivo no Quarto ativo (yaw, arrasto em curso, foco teclado), celular, simples->3D e exposição->3D
		let reduzidoAoVivo;
		{
			const ctxLive = await browser.newContext({
				viewport: { width: 1440, height: 900 },
				deviceScaleFactor: 1,
				reducedMotion: 'no-preference',
			});
			const pLive = await ctxLive.newPage();
			anexarConsole(pLive, 'reduzido-live');
			try {
				await pLive.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(pLive, true);
				const antes = await pLive.evaluate(() => ({
					q: window.__wrQuarto?.obterEstado()?.movimentoReduzido ?? null,
					n: window.__wrNavegacao?.obterEstado()?.movimentoReduzido ?? null,
					attr: document.documentElement.dataset.wrMovimentoReduzido ?? null,
				}));

				// Arrasta para girar o olhar + foca Obra no teclado
				await pLive.mouse.move(720, 450);
				await pLive.mouse.down();
				await pLive.mouse.move(500, 440, { steps: 10 });
				await pLive.mouse.up();
				await pLive.waitForFunction(() => !window.__wrNavegacao?.obterEstado()?.emMovimento, undefined, { timeout: 3000 });
				const yawAntes = await pLive.evaluate(() => window.__wrNavegacao?.obterEstado()?.yawGraus ?? 0);
				await pLive.evaluate(() => document.querySelector('[data-quarto-obras] a[data-obra-link="tracefarm"]')?.focus());

				await pLive.emulateMedia({ reducedMotion: 'reduce' });
				await dormir(100);
				const ligado = await pLive.evaluate(() => ({
					q: window.__wrQuarto?.obterEstado()?.movimentoReduzido ?? null,
					n: window.__wrNavegacao?.obterEstado()?.movimentoReduzido ?? null,
					attr: document.documentElement.dataset.wrMovimentoReduzido ?? null,
					yaw: window.__wrNavegacao?.obterEstado()?.yawGraus ?? 0,
					foco: document.activeElement?.getAttribute('data-obra-link') ?? null,
				}));

				// Arrasto em curso durante troca ao vivo
				await pLive.emulateMedia({ reducedMotion: 'no-preference' });
				await dormir(80);
				await pLive.mouse.move(720, 450);
				await pLive.mouse.down();
				await pLive.mouse.move(620, 450, { steps: 6 });
				await dormir(80);
				const yawMeio = await pLive.evaluate(() => window.__wrNavegacao?.obterEstado()?.yawGraus ?? 0);
				await pLive.emulateMedia({ reducedMotion: 'reduce' });
				await pLive.mouse.move(540, 450, { steps: 6 });
				await pLive.mouse.up();
				await pLive.waitForFunction(() => !window.__wrNavegacao?.obterEstado()?.emMovimento, undefined, { timeout: 3000 });
				const yawPosArrasto = await pLive.evaluate(() => window.__wrNavegacao?.obterEstado()?.yawGraus ?? 0);

				// Aproximar Obra agora usa fade (<= 450 ms)
				const tAprox0 = Date.now();
				await pLive.evaluate(() => window.__wrNavegacao?.aproximarObra('tracefarm', false));
				await pLive.waitForFunction(
					() => {
						const st = window.__wrNavegacao?.obterEstado();
						return st && st.nivel === 'obra' && st.obraAtual === 'tracefarm' && !st.emViagem;
					},
					undefined,
					{ timeout: 3000 },
				);
				const durAproxRedMs = Date.now() - tAprox0;

				const b0 = await pLive.screenshot();
				await dormir(2000);
				const b1 = await pLive.screenshot();
				const r0 = await decodificarRawRgba(b0);
				const r1 = await decodificarRawRgba(b1);
				const diffLivePx = pixelmatch(r0.data, r1.data, null, r0.info.width, r0.info.height, { threshold: 0.01 });

				// Desliga -> liga na versão simples -> volta ao 3D -> fade <= 450 ms
				await pLive.emulateMedia({ reducedMotion: 'no-preference' });
				await dormir(80);
				const desligado = await pLive.evaluate(() => ({
					q: window.__wrQuarto?.obterEstado()?.movimentoReduzido ?? null,
					n: window.__wrNavegacao?.obterEstado()?.movimentoReduzido ?? null,
					attr: document.documentElement.dataset.wrMovimentoReduzido ?? null,
				}));
				await pLive.click('[data-btn-modo-simples]');
				await raf2(pLive);
				await pLive.emulateMedia({ reducedMotion: 'reduce' });
				await dormir(80);
				await pLive.click('[data-btn-ver-3d]');
				await aguardarQuartoPronto(pLive, true);
				const tSimp0 = Date.now();
				await pLive.evaluate(() => window.__wrNavegacao?.aproximarObra('pde', false));
				await pLive.waitForFunction(() => {
					const st = window.__wrNavegacao?.obterEstado();
					return st && st.nivel === 'obra' && st.obraAtual === 'pde' && !st.emViagem;
				}, undefined, { timeout: 3000 });
				const durSimples3dMs = Date.now() - tSimp0;
				const navRedSimples = await pLive.evaluate(() => window.__wrNavegacao?.obterEstado()?.movimentoReduzido ?? false);

				// Desliga -> vai à Exposição -> liga lá -> volta ao 3D -> fade <= 450 ms
				await pLive.emulateMedia({ reducedMotion: 'no-preference' });
				await dormir(80);
				await pLive.evaluate(() => window.__wrRotas?.entrarNaObra('tracefarm'));
				await aguardarRotaPronta(pLive, '/obras/tracefarm/');
				await pLive.emulateMedia({ reducedMotion: 'reduce' });
				await dormir(80);
				await pLive.goBack();
				await aguardarRotaPronta(pLive, '/');
				await aguardarQuartoPronto(pLive, true);
				const tExp0 = Date.now();
				await pLive.evaluate(() => window.__wrNavegacao?.aproximarObra('clipes', false));
				await pLive.waitForFunction(() => {
					const st = window.__wrNavegacao?.obterEstado();
					return st && st.nivel === 'obra' && st.obraAtual === 'clipes' && !st.emViagem;
				}, undefined, { timeout: 3000 });
				const durExp3dMs = Date.now() - tExp0;
				const navRedExp = await pLive.evaluate(() => window.__wrNavegacao?.obterEstado()?.movimentoReduzido ?? false);

				reduzidoAoVivo = {
					ok:
						antes.q === false &&
						antes.n === false &&
						antes.attr === '0' &&
						Math.abs(yawAntes) > 5 &&
						Math.abs(ligado.yaw - yawAntes) < 0.5 &&
						ligado.foco === 'tracefarm' &&
						ligado.q === true &&
						ligado.n === true &&
						ligado.attr === '1' &&
						Math.abs(yawPosArrasto) > Math.abs(yawMeio) - 0.5 &&
						Math.sign(yawPosArrasto) === Math.sign(yawMeio) &&
						durAproxRedMs <= 450 &&
						diffLivePx === 0 &&
						desligado.q === false &&
						desligado.n === false &&
						desligado.attr === '0' &&
						navRedSimples === true &&
						durSimples3dMs <= 450 &&
						navRedExp === true &&
						durExp3dMs <= 450,
					yawAntes: Number(yawAntes.toFixed(2)),
					ligado: { ...ligado, yaw: Number(ligado.yaw.toFixed(2)) },
					yawMeio: Number(yawMeio.toFixed(2)),
					yawPosArrasto: Number(yawPosArrasto.toFixed(2)),
					durAproxRedMs,
					diffLivePx,
					desligado,
					navRedSimples,
					durSimples3dMs,
					navRedExp,
					durExp3dMs,
				};
			} finally {
				await ctxLive.close();
			}
		}

		// 5c. Celular 390x844: alternar reducedMotion ao vivo preserva obraEnquadrada
		let reduzidoCelular;
		{
			const ctxMob = await browser.newContext({
				viewport: { width: 390, height: 844 },
				deviceScaleFactor: 3,
				isMobile: true,
				hasTouch: true,
				reducedMotion: 'no-preference',
			});
			const pMob = await ctxMob.newPage();
			anexarConsole(pMob, 'reduzido-celular');
			try {
				await pMob.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(pMob, true);
				await pMob.click('[data-nav-prox]');
				await dormir(350);
				const obraAntes = await pMob.evaluate(() => window.__wrNavegacao?.obterEstado()?.obraEnquadrada ?? null);
				await pMob.emulateMedia({ reducedMotion: 'reduce' });
				await dormir(120);
				const obraDepois = await pMob.evaluate(() => window.__wrNavegacao?.obterEstado()?.obraEnquadrada ?? null);
				const navRed = await pMob.evaluate(() => window.__wrNavegacao?.obterEstado()?.movimentoReduzido ?? false);
				reduzidoCelular = { ok: obraAntes === 'clipes' && obraDepois === 'clipes' && navRed === true, obraAntes, obraDepois, navRed };
			} finally {
				await ctxMob.close();
			}
		}

		// 5d. voltarAoQuarto(false) com histórico e movimento reduzido resolve pendPop após o fade (~220 ms)
		let pendPopReduzido;
		{
			const ctxPop = await browser.newContext({
				viewport: { width: 1440, height: 900 },
				deviceScaleFactor: 1,
				reducedMotion: 'reduce',
			});
			const pPop = await ctxPop.newPage();
			anexarConsole(pPop, 'reduzido-pendpop');
			try {
				await pPop.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(pPop, true);
				await pPop.evaluate(() => window.__wrNavegacao?.aproximarObra('tracefarm', false));
				await pPop.waitForFunction(
					() => {
						const st = window.__wrNavegacao?.obterEstado();
						return st && st.nivel === 'obra' && !st.emViagem;
					},
					undefined,
					{ timeout: 3000 },
				);
				const resPop = await pPop.evaluate(async () => {
					const t0 = performance.now();
					const r = await Promise.race([
						window.__wrNavegacao.voltarAoQuarto(false).then(() => ({ resolveu: true, ms: Math.round(performance.now() - t0) })),
						new Promise((res) => setTimeout(() => res({ resolveu: false, ms: Math.round(performance.now() - t0) }), 1000)),
					]);
					const st = window.__wrNavegacao?.obterEstado();
					return { ...r, nivelFinal: st?.nivel ?? null, emViagem: Boolean(st?.emViagem) };
				});
				pendPopReduzido = {
					ok: resPop.resolveu && resPop.ms <= 600 && resPop.nivelFinal === 'quarto' && !resPop.emViagem,
					...resPop,
				};
			} finally {
				await ctxPop.close();
			}
		}

		resultados.movimentoReduzido = {
			ok: reduzidoInicial.ok && reduzidoAoVivo.ok && reduzidoCelular.ok && pendPopReduzido.ok,
			reduzidoInicial,
			reduzidoAoVivo,
			reduzidoCelular,
			pendPopReduzido,
		};
		console.log(
			`  movimento reduzido: ${resultados.movimentoReduzido.ok ? 'PASS' : 'FAIL'} · chegadaFade=${reduzidoInicial.durFadeChegadaMs}ms · yaw=${reduzidoAoVivo.yawAntes}->${reduzidoAoVivo.ligado.yaw} · simp3d=${reduzidoAoVivo.durSimples3dMs}ms · exp3d=${reduzidoAoVivo.durExp3dMs}ms · mob=${reduzidoCelular.ok} · pendPop=${pendPopReduzido.ok} (${pendPopReduzido.ms}ms)`,
		);
	}

	// =========================================================================
	// 6. SEIS TAMANHOS (PONTO ÚNICO), TAB/ENTER (focoNoSimples), CONTRASTE PIXEL E IMPRESSÃO
	// =========================================================================
	console.log(`[Q8 rodada ${rodada}] 6/9 Seis tamanhos (ponto único), Tab/Enter, contraste pixel (>=4,5:1), @media print e capturas...`);
	{
		const porViewport = {};
		for (const vp of VIEWPORTS_6) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarConsole(page, `vp-${vp.id}`);
			try {
				await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(page, true);
				await page.screenshot({ path: path.join(outIdeiasDir, `quarto-${vp.id}.png`) });

				const medirChegada3d = await page.evaluate(() => {
					const pick = (el) => {
						if (!el) return null;
						const r = el.getBoundingClientRect();
						if (r.width === 0 && r.height === 0) return null;
						return { minX: r.left, maxX: r.right, minY: r.top, maxY: r.bottom, w: r.width, h: r.height };
					};
					const btns = document.querySelectorAll('[data-btn-modo-simples]');
					const btn = btns[0] ?? null;
					const cs = btn ? getComputedStyle(btn) : null;
					const barra = document.querySelector('[data-nav-barra-movel]');
					const header = document.querySelector('header');
					const vitrines = window.__wrVitrines?.medirChegada()?.obras ?? [];
					const plaquetas = vitrines.map((o) => window.__wrPorta?.medirPecaEPlaqueta?.(o.id)?.bboxPlaqueta ?? null);
					return {
						qtdBtns: btns.length,
						btnVisivel: Boolean(btn && cs && cs.display !== 'none' && pick(btn)),
						btnRect: btn && cs?.display !== 'none' ? pick(btn) : null,
						headerRect: pick(header),
						barraMovelRect: barra && !barra.hidden ? pick(barra) : null,
						vitrines: vitrines.map((o) => ({ id: o.id, bbox: o.bboxTela })),
						plaquetas,
						overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
					};
				});

				let ov3dTotal = 0;
				const btnAlvo = medirChegada3d.btnRect;
				for (const v of medirChegada3d.vitrines) ov3dTotal += areaIntersecao(btnAlvo, v.bbox);
				for (const p of medirChegada3d.plaquetas) ov3dTotal += areaIntersecao(btnAlvo, p);
				ov3dTotal += areaIntersecao(btnAlvo, medirChegada3d.headerRect);
				ov3dTotal += areaIntersecao(btnAlvo, medirChegada3d.barraMovelRect);

				let btnAproxTodosOk = true;
				const btnAproxDetalhes = {};
				for (const obraSpec of OBRAS_ESPERADAS) {
					await page.evaluate((id) => window.__wrNavegacao?.aproximarObra(id, true), obraSpec.id);
					await dormir(160);
					await raf2(page);
					if (vp.id === '390x844' || vp.id === '320x568') {
						if (obraSpec.id === 'tracefarm') {
							await page.screenshot({ path: path.join(outIdeiasDir, `quarto-obra-${vp.id}.png`) });
						} else if (vp.id === '320x568' && obraSpec.id === 'pde') {
							await page.screenshot({ path: path.join(outIdeiasDir, `quarto-obra-pde-${vp.id}.png`) });
						}
					}
					const mAprox = await page.evaluate((id) => {
						const pick = (el) => {
							if (!el) return null;
							const r = el.getBoundingClientRect();
							if (r.width === 0 && r.height === 0) return null;
							return { minX: r.left, maxX: r.right, minY: r.top, maxY: r.bottom, w: r.width, h: r.height };
						};
						const btn = document.querySelector('[data-btn-modo-simples]');
						const csB = btn ? getComputedStyle(btn) : null;
						const btnRect = btn && csB && csB.display !== 'none' && csB.visibility !== 'hidden' ? pick(btn) : null;
						const voltar = document.querySelector('[data-nav-voltar]');
						const barra = document.querySelector('[data-nav-barra-movel]');
						const header = document.querySelector('header');
						const ob = window.__wrVitrines?.medirChegada()?.obras?.find((o) => o.id === id)?.bboxTela ?? null;
						const pl = window.__wrPorta?.medirPecaEPlaqueta?.(id)?.bboxPlaqueta ?? null;
						return {
							btnVisivel: Boolean(btnRect && btnRect.w >= 44 && btnRect.h >= 44),
							btnDentroTela: Boolean(
								btnRect && btnRect.minX >= 0 && btnRect.maxX <= window.innerWidth + 0.5 && btnRect.minY >= 0 && btnRect.maxY <= window.innerHeight + 0.5,
							),
							btnBg: csB?.backgroundColor ?? null,
							btnRect,
							headerRect: pick(header),
							voltarRect: pick(voltar),
							barraRect: barra && !barra.hidden ? pick(barra) : null,
							obRect: ob,
							plRect: pl,
						};
					}, obraSpec.id);
					if (!mAprox.btnVisivel || !mAprox.btnDentroTela) btnAproxTodosOk = false;
					btnAproxDetalhes[obraSpec.id] = {
						visivel: mAprox.btnVisivel,
						dentro: mAprox.btnDentroTela,
						rect: mAprox.btnRect ? { w: Math.round(mAprox.btnRect.w), h: Math.round(mAprox.btnRect.h) } : null,
					};
					ov3dTotal += areaIntersecao(mAprox.btnRect, mAprox.headerRect);
					ov3dTotal += areaIntersecao(mAprox.btnRect, mAprox.voltarRect);
					ov3dTotal += areaIntersecao(mAprox.btnRect, mAprox.barraRect);
					ov3dTotal += areaIntersecao(mAprox.btnRect, mAprox.obRect);
					ov3dTotal += areaIntersecao(mAprox.btnRect, mAprox.plRect);
				}

				const fundoMobOk =
					vp.width >= 640 ||
					(await page.evaluate(() => {
						const b = document.querySelector('[data-btn-modo-simples]');
						const bg = b ? getComputedStyle(b).backgroundColor : '';
						return Boolean(bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'rgb(255, 255, 255)');
					}));

				// Em celular (390x844 e 320x568), clica no botão diretamente com Obra aproximada; nos demais volta antes
				if (vp.id !== '390x844' && vp.id !== '320x568') {
					await page.evaluate(() => window.__wrNavegacao?.voltarAoQuarto(true));
					await raf2(page);
				}
				await page.click('[data-btn-modo-simples]');
				await raf2(page);
				await dormir(150);
				await page.screenshot({ path: path.join(outIdeiasDir, `simples-${vp.id}.png`) });
				const stSimples = await medirEstadoSimples(page);

				const alvo44Ok = Boolean(btnAlvo && btnAlvo.w >= 44 && btnAlvo.h >= 44 && stSimples.btnVer3dVisivel);
				const okVp =
					medirChegada3d.qtdBtns === 1 &&
					medirChegada3d.btnVisivel &&
					btnAproxTodosOk &&
					fundoMobOk &&
					ov3dTotal === 0 &&
					!medirChegada3d.overflowX &&
					alvo44Ok &&
					!stSimples.quartoAtivo &&
					stSimples.headerSolido &&
					stSimples.mainVisivel &&
					stSimples.temFrase &&
					stSimples.temContato &&
					!stSimples.overflowX &&
					!stSimples.temEnOuEmBreve;

				porViewport[vp.id] = {
					ok: okVp,
					qtdBtns: medirChegada3d.qtdBtns,
					btnAproxTodosOk,
					fundoMobOk,
					btnAproxDetalhes,
					ov3dTotal,
					btnAlvo: btnAlvo ? { w: Math.round(btnAlvo.w), h: Math.round(btnAlvo.h) } : null,
					btnVer3dRect: stSimples.btnVer3dRect,
					overflow3d: medirChegada3d.overflowX,
					overflowSimples: stSimples.overflowX,
				};
				console.log(
					`    ${vp.id} (ponto único): ${okVp ? 'PASS' : 'FAIL'} · ov=${ov3dTotal}px² · aproxVis=${btnAproxTodosOk} · btn=${porViewport[vp.id].btnAlvo?.w}x${porViewport[vp.id].btnAlvo?.h} · ver3d=${stSimples.btnVer3dRect?.w}x${stSimples.btnVer3dRect?.h}`,
				);
			} finally {
				await ctx.close();
			}
		}

		// Tab / Enter entre modos (exigindo focoNoVer3d E focoNoSimples diretamente!)
		let tabEntreModos;
		{
			const ctxTab = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pTab = await ctxTab.newPage();
			anexarConsole(pTab, 'tab-entre-modos');
			try {
				await pTab.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(pTab, true);
				let achouSimples = false;
				for (let i = 0; i < 8; i++) {
					await pTab.keyboard.press('Tab');
					const eh = await pTab.evaluate(() => document.activeElement?.hasAttribute('data-btn-modo-simples') ?? false);
					if (eh) {
						achouSimples = true;
						break;
					}
				}
				await pTab.keyboard.press('Enter');
				await raf2(pTab);
				const aposEnterSimples = await pTab.evaluate(() => ({
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					focoNoVer3d: document.activeElement?.hasAttribute('data-btn-ver-3d') ?? false,
				}));
				await pTab.keyboard.press('Enter');
				await aguardarQuartoPronto(pTab, true);
				const aposEnter3d = await pTab.evaluate(() => ({
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					ctxId: window.__wrRotas?.obterEstatisticasPalco()?.contextoId ?? 0,
					focoNoSimples: document.activeElement?.hasAttribute('data-btn-modo-simples') ?? false,
				}));
				tabEntreModos = {
					ok:
						achouSimples &&
						!aposEnterSimples.quartoAtivo &&
						aposEnterSimples.focoNoVer3d &&
						aposEnter3d.quartoAtivo &&
						aposEnter3d.ctxId === 1 &&
						aposEnter3d.focoNoSimples,
					achouSimples,
					aposEnterSimples,
					aposEnter3d,
				};
			} finally {
				await ctxTab.close();
			}
		}

		// Contraste medido no pixel (>= 4.5:1) em todos os 4 textos pequenos + @media print com 3D ativo
		let contrasteEImpressao;
		{
			const ctxCp = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pCp = await ctxCp.newPage();
			anexarConsole(pCp, 'contraste-print', true);
			try {
				const contrastes = {};
				for (const a of [
					{ id: 'home', url: '/?simples=1', sel: 'main p.uppercase' },
					{ id: 'exposicao', url: '/obras/tracefarm/', sel: 'main p.uppercase' },
					{ id: 'contato', url: '/contato/', sel: 'main p.uppercase' },
					{ id: '404', url: '/nao-existe-q8/', sel: 'main p.uppercase' },
				]) {
					await pCp.goto(`${URL_BASE}${a.url}`, { waitUntil: 'load' });
					await dormir(200);
					contrastes[a.id] = await medirContrastePixel(pCp, a.sel);
				}
				await pCp.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(pCp, true);
				const impressao = await medirImpressao(pCp);
				await pCp.screenshot({ path: path.join(outIdeiasDir, 'impressao-1440x900.png') });
				await pCp.emulateMedia({ media: 'screen' });
				contrasteEImpressao = {
					ok: Object.values(contrastes).every((c) => c.ok) && impressao.ok,
					contrastes,
					impressao,
				};
			} finally {
				await ctxCp.close();
			}
		}

		resultados.layoutEAcessibilidade = {
			ok: Object.values(porViewport).every((v) => v.ok) && tabEntreModos.ok && contrasteEImpressao.ok,
			porViewport,
			tabEntreModos,
			contrasteEImpressao,
		};
		console.log(
			`  layout 6 tamanhos + Tab/foco + contraste + print: ${resultados.layoutEAcessibilidade.ok ? 'PASS' : 'FAIL'} · tab=${tabEntreModos.ok} (focoSimples=${tabEntreModos.aposEnter3d.focoNoSimples}) · contraste=${Object.values(contrasteEImpressao.contrastes).map((c) => c.contraste).join('/')} · print=${contrasteEImpressao.impressao.ok}`,
		);
	}

	// =========================================================================
	// 7. CENÁRIOS DE ESTRESSE: CHEGADA, PASSAGEM, OBRA APROXIMADA, MENU, ABA OCULTA, REDE LENTA + CONTEXTO PERDIDO EM CADA UM
	// =========================================================================
	console.log(`[Q8 rodada ${rodada}] 7/9 Cenários de estresse (chegada, Passagem, Obra aproximada, menu, aba oculta, rede lenta + contexto perdido)...`);
	{
		const est = {};

		// 7a. Meio da chegada (alternar simples <-> 3D + contexto perdido)
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			anexarConsole(p, 'estresse-chegada');
			try {
				await p.goto(`${URL_BASE}/?quarto=entrada&gate=1`, { waitUntil: 'load' });
				await p.waitForFunction(() => document.documentElement.classList.contains('quarto-ativo'), undefined, { timeout: 10000 });
				await dormir(250);
				// Força clique no meio da chegada (mesmo se ainda em entrada)
				await p.evaluate(() => document.querySelector('[data-btn-modo-simples]')?.click());
				await raf2(p);
				const aposSimp = await p.evaluate(() => ({
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					opCanvas: Number(document.querySelector('[data-palco]')?.style.opacity || '1'),
					pausado: window.__wrRotas?.obterEstatisticasPalco()?.pausado ?? true,
				}));
				await p.click('[data-btn-ver-3d]');
				await aguardarQuartoPronto(p, true);
				const apos3d = await p.evaluate(() => ({
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					ctxId: window.__wrRotas?.obterEstatisticasPalco()?.contextoId ?? 0,
				}));
				// Contexto perdido no meio da chegada em nova carga
				await p.goto(`${URL_BASE}/?quarto=entrada&gate=1`, { waitUntil: 'load' });
				await p.waitForFunction(() => Boolean(window.__wrRotas?.obterEstatisticasPalco()), undefined, { timeout: 10000 });
				await dormir(150);
				await p.evaluate(() => document.querySelector('[data-palco]')?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
				await dormir(200);
				const aposLost = await medirEstadoSimples(p);
				est.chegada = {
					ok: !aposSimp.quartoAtivo && aposSimp.opCanvas === 0 && aposSimp.pausado && apos3d.quartoAtivo && apos3d.ctxId === 1 && !aposLost.quartoAtivo && aposLost.mainVisivel && !aposLost.btnVer3dVisivel && aposLost.avisoSemWebglVisivel,
					aposSimp,
					apos3d,
					aposLost: { quartoAtivo: aposLost.quartoAtivo, mainVisivel: aposLost.mainVisivel, btn3d: aposLost.btnVer3dVisivel, aviso: aposLost.avisoSemWebglVisivel },
				};
			} finally {
				await ctx.close();
			}
		}

		// 7b. Meio da Passagem (alternar para simples + contexto perdido durante volta ao Quarto)
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			anexarConsole(p, 'estresse-passagem');
			try {
				await p.route('**/obras/tracefarm/**', async (route) => {
					await dormir(350);
					await route.continue();
				});
				await p.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(p, true);
				await p.evaluate(() => window.__wrRotas?.entrarNaObra('tracefarm'));
				await dormir(120);
				await p.evaluate(() => document.querySelector('[data-btn-modo-simples]')?.click());
				await aguardarRotaPronta(p, '/obras/tracefarm/');
				await p.goBack();
				await aguardarRotaPronta(p, '/');
				const voltaSimp = await medirEstadoSimples(p);
				await p.click('[data-btn-ver-3d]');
				await aguardarQuartoPronto(p, true);
				// Contexto perdido enquanto vai/volta da Exposição
				await p.evaluate(() => window.__wrRotas?.entrarNaObra('clipes'));
				await aguardarRotaPronta(p, '/obras/clipes/');
				await p.evaluate(() => document.querySelector('[data-palco]')?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
				await dormir(150);
				await p.goBack();
				await aguardarRotaPronta(p, '/');
				const voltaLost = await medirEstadoSimples(p);
				est.passagem = {
					ok: !voltaSimp.quartoAtivo && voltaSimp.mainVisivel && !voltaLost.quartoAtivo && voltaLost.mainVisivel && !voltaLost.btnVer3dVisivel && voltaLost.avisoSemWebglVisivel,
					voltaSimp: { quartoAtivo: voltaSimp.quartoAtivo, mainVisivel: voltaSimp.mainVisivel },
					voltaLost: { quartoAtivo: voltaLost.quartoAtivo, mainVisivel: voltaLost.mainVisivel, btn3d: voltaLost.btnVer3dVisivel, aviso: voltaLost.avisoSemWebglVisivel },
				};
			} finally {
				await ctx.close();
			}
		}

		// 7c. Com Obra aproximada (alternar + contexto perdido)
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			anexarConsole(p, 'estresse-obra-aproximada');
			try {
				await p.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(p, true);
				await p.evaluate(() => window.__wrNavegacao?.aproximarObra('tracefarm', true));
				await raf2(p);
				await p.click('[data-btn-modo-simples]');
				await raf2(p);
				const emSimp = await p.evaluate(() => ({
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					navOculta: Boolean(document.querySelector('[data-quarto-nav]')?.hasAttribute('hidden')),
				}));
				await p.click('[data-btn-ver-3d]');
				await aguardarQuartoPronto(p, true);
				await p.evaluate(() => window.__wrNavegacao?.aproximarObra('pde', true));
				await raf2(p);
				await p.evaluate(() => document.querySelector('[data-palco]')?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
				await dormir(200);
				const aposLost = await medirEstadoSimples(p);
				const navOcultaLost = await p.evaluate(() => Boolean(document.querySelector('[data-quarto-nav]')?.hasAttribute('hidden')));
				est.obraAproximada = {
					ok: !emSimp.quartoAtivo && emSimp.navOculta && !aposLost.quartoAtivo && aposLost.mainVisivel && !aposLost.btnVer3dVisivel && aposLost.avisoSemWebglVisivel && navOcultaLost,
					emSimp,
					navOcultaLost,
				};
			} finally {
				await ctx.close();
			}
		}

		// 7d. Menu aberto (alternar 3D->simples e simples->3D fecha menu + contexto perdido com menu aberto)
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			anexarConsole(p, 'estresse-menu');
			try {
				await p.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(p, true);
				await p.click('[data-menu-obras-gatilho]');
				await raf2(p);
				await p.click('[data-btn-modo-simples]');
				await raf2(p);
				const fechouParaSimp = await p.evaluate(() => !document.querySelector('[data-menu-obras]')?.hasAttribute('open') && !document.documentElement.classList.contains('quarto-ativo'));
				await p.click('[data-menu-obras-gatilho]');
				await raf2(p);
				await p.click('[data-btn-ver-3d]');
				await aguardarQuartoPronto(p, true);
				const fechouPara3d = await p.evaluate(() => !document.querySelector('[data-menu-obras]')?.hasAttribute('open') && document.documentElement.classList.contains('quarto-ativo'));
				await p.click('[data-menu-obras-gatilho]');
				await raf2(p);
				await p.evaluate(() => document.querySelector('[data-palco]')?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
				await dormir(200);
				const aposLost = await medirEstadoSimples(p);
				est.menuAberto = {
					ok: fechouParaSimp && fechouPara3d && !aposLost.quartoAtivo && aposLost.mainVisivel && !aposLost.btnVer3dVisivel && aposLost.avisoSemWebglVisivel,
					fechouParaSimp,
					fechouPara3d,
				};
			} finally {
				await ctx.close();
			}
		}

		// 7e. Aba oculta (alternar enquanto oculta + contexto perdido enquanto oculta)
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			anexarConsole(p, 'estresse-aba-oculta');
			try {
				await p.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(p, true);
				await p.evaluate(() => {
					Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
					document.dispatchEvent(new Event('visibilitychange'));
					document.querySelector('[data-btn-modo-simples]')?.click();
				});
				await dormir(200);
				await p.evaluate(() => {
					Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
					document.dispatchEvent(new Event('visibilitychange'));
				});
				await raf2(p);
				const visSimp = await medirEstadoSimples(p);
				await p.click('[data-btn-ver-3d]');
				await aguardarQuartoPronto(p, true);
				// Contexto perdido enquanto oculta
				await p.evaluate(() => {
					Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
					document.dispatchEvent(new Event('visibilitychange'));
					document.querySelector('[data-palco]')?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
				});
				await dormir(150);
				await p.evaluate(() => {
					Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
					document.dispatchEvent(new Event('visibilitychange'));
				});
				await raf2(p);
				const visLost = await medirEstadoSimples(p);
				est.abaOculta = {
					ok: !visSimp.quartoAtivo && visSimp.mainVisivel && !visLost.quartoAtivo && visLost.mainVisivel && !visLost.btnVer3dVisivel && visLost.avisoSemWebglVisivel,
					visSimpOk: !visSimp.quartoAtivo && visSimp.mainVisivel,
					visLostOk: !visLost.quartoAtivo && !visLost.btnVer3dVisivel && visLost.avisoSemWebglVisivel,
				};
			} finally {
				await ctx.close();
			}
		}

		// 7f. Rede lenta ao carregar 3D a partir de ?simples=1 (duplo clique, navegação aborta, + contexto perdido)
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			anexarConsole(p, 'estresse-rede-lenta');
			try {
				await p.route('**/_astro/modo-quarto*.js', async (route) => {
					await dormir(800);
					await route.continue();
				});
				await p.goto(`${URL_BASE}/?simples=1`, { waitUntil: 'load' });
				await p.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
				await dormir(200);
				// Clique em Ver em 3D e navega para Obra antes de concluir -> não pode ativar 3D na Exposição!
				await p.click('[data-btn-ver-3d]');
				await dormir(100);
				const busyOk = await p.evaluate(() => document.querySelector('[data-btn-ver-3d]')?.getAttribute('aria-busy') === 'true');
				await p.click('[data-quarto-obras="1"] a[data-obra-link="tracefarm"]');
				await aguardarRotaPronta(p, '/obras/tracefarm/');
				await dormir(900);
				const naoVazouNaObra = await p.evaluate(() => location.pathname === '/obras/tracefarm/' && !document.documentElement.classList.contains('quarto-ativo'));
				await p.goBack();
				await aguardarRotaPronta(p, '/');
				await p.unroute('**/_astro/modo-quarto*.js');
				// Agora deixa concluir e testa contexto perdido
				if (!(await p.evaluate(() => document.documentElement.classList.contains('quarto-ativo')))) {
					await p.click('[data-btn-ver-3d]');
					await aguardarQuartoPronto(p, true);
				}
				const ctxIdLento = await p.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.contextoId ?? 0);
				await p.evaluate(() => document.querySelector('[data-palco]')?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
				await dormir(200);
				const lostLento = await medirEstadoSimples(p);
				est.redeLenta = {
					ok: busyOk && naoVazouNaObra && ctxIdLento === 1 && !lostLento.quartoAtivo && !lostLento.btnVer3dVisivel && lostLento.avisoSemWebglVisivel,
					busyOk,
					naoVazouNaObra,
					ctxIdLento,
				};
			} finally {
				await ctx.close();
			}
		}

		resultados.cenariosEstresse = {
			ok: Object.values(est).every((v) => v.ok),
			...est,
		};
		console.log(
			`  estresse (6 cenários + perda): ${resultados.cenariosEstresse.ok ? 'PASS' : 'FAIL'} · chegada=${est.chegada.ok} · passagem=${est.passagem.ok} · obraAprox=${est.obraAproximada.ok} · menu=${est.menuAberto.ok} · oculta=${est.abaOculta.ok} · redeLenta=${est.redeLenta.ok}`,
		);
	}

	// =========================================================================
	// 8. SABOTAGENS DE VERDADE (11 MUTAÇÕES NO CÓDIGO QUE CADA CASO TEM DE PEGAR)
	// =========================================================================
	console.log(`[Q8 rodada ${rodada}] 8/9 Sabotagens de verdade (11 mutações no código -> 11/11 devem reprovar)...`);
	{
		// Sab 1: temWebgl ignora isContextLost / estaContextoPerdido
		let sab1Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/navbar*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const re = /!([A-Za-z_$][\w$]*)\.estaContextoPerdido\(\)&&!\1\.renderer\.getContext\(\)\.isContextLost\(\)/;
				if (re.test(body)) {
					mutou = true;
					body = body.replace(re, '!0');
				}
				await route.fulfill({ response: res, body });
			});
			try {
				await p.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(p, true);
				await p.click('[data-btn-modo-simples]');
				await raf2(p);
				await p.evaluate(() => document.querySelector('[data-palco]')?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
				await dormir(150);
				const btnAindaVisivel = await p.evaluate(() => !document.querySelector('[data-btn-ver-3d]')?.hasAttribute('hidden'));
				sab1Ok = mutou && btnAindaVisivel;
			} finally {
				await ctx.close();
			}
		}

		// Sab 2: pausarQuarto deixa de chamar palco.pausar()
		let sab2Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/rotas*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const re = /(if\(([A-Za-z_$][\w$]*)\))\2\.pausar\(\),(\2\.canvas\.style\.opacity)/;
				if (re.test(body)) {
					mutou = true;
					body = body.replace(re, '$1$3');
				}
				await route.fulfill({ response: res, body });
			});
			try {
				await p.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(p, true);
				await p.click('[data-btn-modo-simples]');
				await raf2(p);
				const naoPausou = await p.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.pausado === false);
				sab2Ok = mutou && naoPausou;
			} finally {
				await ctx.close();
			}
		}

		// Sab 3: navegacao deixa de ler prefers-reduced-motion ao vivo
		let sab3Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/navegacao*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const re = /matchMedia\([`'"]\(prefers-reduced-motion:\s*reduce\)[`'"]\)/;
				if (re.test(body)) {
					mutou = true;
					body = body.replace(re, 'null');
				}
				await route.fulfill({ response: res, body });
			});
			try {
				await p.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(p, true);
				await p.click('[data-btn-modo-simples]');
				await raf2(p);
				await p.emulateMedia({ reducedMotion: 'reduce' });
				await p.click('[data-btn-ver-3d]');
				await aguardarQuartoPronto(p, true);
				const ficouFalse = await p.evaluate(() => window.__wrNavegacao?.obterEstado()?.movimentoReduzido === false);
				sab3Ok = mutou && ficouFalse;
			} finally {
				await ctx.close();
			}
		}

		// Sab 4: cor ocre #cd9016 volta em "SOFTWARE HOUSE" -> medidor pixel reprova (< 4,5:1)
		let sab4Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/*.css', async (route) => {
				const res = await route.fetch();
				mutou = true;
				await route.fulfill({ response: res, body: `${await res.text()}\nmain p.uppercase{color:#cd9016!important}` });
			});
			try {
				await p.goto(`${URL_BASE}/?simples=1`, { waitUntil: 'load' });
				await dormir(200);
				const med = await medirContrastePixel(p, 'main p.uppercase');
				sab4Ok = mutou && !med.ok && med.contraste < META_CONTRASTE_TEXTO;
			} finally {
				await ctx.close();
			}
		}

		// Sab 5: remove regras @media print e @media screen -> medidor de impressão reprova
		let sab5Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/*.css', async (route) => {
				const res = await route.fetch();
				let css = await res.text();
				if (css.includes('@media print{') && css.includes('@media screen{')) {
					mutou = true;
					css = css.replace('@media print{', '@media speech{').replace('@media screen{', '@media all{');
				}
				await route.fulfill({ response: res, body: css });
			});
			try {
				await p.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(p, true);
				const imp = await medirImpressao(p);
				sab5Ok = mutou && !imp.ok && !imp.mainFluxoNormal && !imp.palcoOculto;
			} finally {
				await ctx.close();
			}
		}

		// Sab 6: roteador para de ignorar ?simples -> replaceState dispara troca fantasma
		let sab6Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/rotas*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const re = /\.delete\([`'"]simples[`'"]\)/;
				if (re.test(body)) {
					mutou = true;
					body = body.replace(re, '.delete("__sab__")');
				}
				await route.fulfill({ response: res, body });
			});
			try {
				await p.goto(`${URL_BASE}/?simples=1`, { waitUntil: 'load' });
				await p.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
				await dormir(200);
				await p.evaluate(() => {
					window.__wrMainRef = document.getElementById('wr-conteudo');
				});
				await p.click('[data-btn-ver-3d]');
				await aguardarQuartoPronto(p, true);
				await dormir(250);
				const trocouFantasma = await p.evaluate(
					() => document.getElementById('wr-conteudo') !== window.__wrMainRef || document.getElementById('wr-anuncio')?.textContent?.trim() !== 'Quarto em 3D ativado.',
				);
				sab6Ok = mutou && trocouFantasma;
			} finally {
				await ctx.close();
			}
		}

		// Sab 7: erro de rede deixa de oferecer retentativa e marca wrSemWebgl=1
		let sab7Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/navbar*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const re = /(if\(![A-Za-z_$][\w$]*\)return )[A-Za-z_$][\w$]*\(\)\?/;
				if (re.test(body)) {
					mutou = true;
					body = body.replace(re, '$1!1?');
				}
				await route.fulfill({ response: res, body });
			});
			await p.route('**/_astro/modo-quarto*.js', (route) => route.abort('failed'));
			try {
				await p.goto(`${URL_BASE}/?simples=1`, { waitUntil: 'load' });
				await p.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
				await dormir(200);
				await p.click('[data-btn-ver-3d]');
				await p.waitForFunction(() => !document.querySelector('[data-btn-ver-3d]')?.hasAttribute('aria-busy'), undefined, { timeout: 8000 });
				await dormir(150);
				const marcouSemWebgl = await p.evaluate(
					() => document.documentElement.dataset.wrSemWebgl === '1' && Boolean(document.querySelector('[data-btn-ver-3d]')?.hasAttribute('hidden')),
				);
				sab7Ok = mutou && marcouSemWebgl;
			} finally {
				await ctx.close();
			}
		}

		// Sab 8: AlternadorModo só em index.astro (removido da rota direta /obras/tracefarm/) -> volta ao Quarto sem botão no DOM
		let sab8Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/obras/tracefarm/**', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const re = /<button[^>]*data-btn-modo-simples[^>]*>[\s\S]*?<\/button>/;
				if (re.test(body)) {
					mutou = true;
					body = body.replace(re, '');
				}
				await route.fulfill({ response: res, body });
			});
			try {
				await p.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
				await p.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
				await dormir(200);
				await p.click('main a[data-voltar-quarto="1"]');
				await aguardarRotaPronta(p, '/');
				await aguardarQuartoPronto(p, true);
				const sumiu = await p.evaluate(() => !document.querySelector('[data-btn-modo-simples]'));
				sab8Ok = mutou && sumiu;
			} finally {
				await ctx.close();
			}
		}

		// Sab 9: CSS volta a esconder .wr-btn-simples no celular com Obra aproximada
		let sab9Ok = false;
		{
			const ctx = await browser.newContext({
				viewport: { width: 390, height: 844 },
				deviceScaleFactor: 3,
				isMobile: true,
				hasTouch: true,
			});
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/*.css', async (route) => {
				const res = await route.fetch();
				mutou = true;
				await route.fulfill({
					response: res,
					body: `${await res.text()}\n@media (max-width:639.98px){html:has([data-nav-nivel='obra']) .wr-btn-simples{display:none!important}}`,
				});
			});
			try {
				await p.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(p, true);
				await p.evaluate(() => window.__wrNavegacao?.aproximarObra('tracefarm', true));
				await raf2(p);
				const sumiuMob = await p.evaluate(() => {
					const b = document.querySelector('[data-btn-modo-simples]');
					return !b || getComputedStyle(b).display === 'none';
				});
				sab9Ok = mutou && sumiuMob;
			} finally {
				await ctx.close();
			}
		}

		// Sab 10: rodarFade deixa de resolver pendPop -> voltarAoQuarto(false) com histórico + reduzido trava Promise
		let sab10Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/navegacao*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const re = /(\.fade\([^)]+\)[^;]*;)let ([A-Za-z_$][\w$]*)=([A-Za-z_$][\w$]*);\3=null,\2\?\.\(\),/;
				if (re.test(body)) {
					mutou = true;
					body = body.replace(re, '$1');
				}
				await route.fulfill({ response: res, body });
			});
			try {
				await p.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuartoPronto(p, true);
				await p.evaluate(() => window.__wrNavegacao?.aproximarObra('tracefarm', false));
				await p.waitForFunction(
					() => {
						const st = window.__wrNavegacao?.obterEstado();
						return st && st.nivel === 'obra' && !st.emViagem;
					},
					undefined,
					{ timeout: 3000 },
				);
				const travou = await p.evaluate(async () => {
					const r = await Promise.race([
						window.__wrNavegacao.voltarAoQuarto(false).then(() => true),
						new Promise((res) => setTimeout(() => res(false), 700)),
					]);
					return !r;
				});
				sab10Ok = mutou && travou;
			} finally {
				await ctx.close();
			}
		}

		// Sab 11: modo-simples tira ?simples=1 antes de baixar modo-quarto -> falha de rede já perde ?simples=1 da URL
		let sab11Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/navbar*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const re = /(let [A-Za-z_$][\w$]*=[A-Za-z_$][\w$]*=new AbortController,)/;
				if (re.test(body)) {
					mutou = true;
					body = body.replace(
						re,
						'(()=>{const _u=new URL(location.href);if(_u.searchParams.has("simples")){_u.searchParams.delete("simples");history.replaceState(history.state,"",_u.href)}})();$1',
					);
				}
				await route.fulfill({ response: res, body });
			});
			await p.route('**/_astro/modo-quarto*.js', (route) => route.abort('failed'));
			try {
				await p.goto(`${URL_BASE}/?simples=1`, { waitUntil: 'load' });
				await p.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
				await dormir(200);
				await p.click('[data-btn-ver-3d]');
				await p.waitForFunction(() => !document.querySelector('[data-btn-ver-3d]')?.hasAttribute('aria-busy'), undefined, { timeout: 8000 });
				await dormir(100);
				const perdeuSimples = await p.evaluate(() => !location.search.includes('simples=1'));
				sab11Ok = mutou && perdeuSimples;
			} finally {
				await ctx.close();
			}
		}

		resultados.sabotagens = {
			ok:
				sab1Ok &&
				sab2Ok &&
				sab3Ok &&
				sab4Ok &&
				sab5Ok &&
				sab6Ok &&
				sab7Ok &&
				sab8Ok &&
				sab9Ok &&
				sab10Ok &&
				sab11Ok,
			sabContextoPerdido: sab1Ok,
			sabPausaPalco: sab2Ok,
			sabMovimentoReduzido: sab3Ok,
			sabContrasteOcre: sab4Ok,
			sabImpressao: sab5Ok,
			sabReplaceFantasma: sab6Ok,
			sabErroRede: sab7Ok,
			sabEntradaDiretaBotao: sab8Ok,
			sabCelularObraEsconde: sab9Ok,
			sabPendPopReduzido: sab10Ok,
			sabRemoveSimplesAntes: sab11Ok,
		};
		console.log(
			`  sabotagens 11/11 pegas: ${resultados.sabotagens.ok ? 'PASS' : 'FAIL'} (ctx=${sab1Ok}, pausa=${sab2Ok}, red=${sab3Ok}, contraste=${sab4Ok}, print=${sab5Ok}, replace=${sab6Ok}, rede=${sab7Ok}, direta=${sab8Ok}, mobObra=${sab9Ok}, pendPop=${sab10Ok}, simplesUrl=${sab11Ok})`,
		);
	}

	// =========================================================================
	// 9. CHECK, BUILD, BYTES (<= 2000 B) E CONSOLE
	// =========================================================================
	resultados.checkBuildBytes = {
		ok:
			checkRes.ok &&
			buildRes.ok &&
			bytesAtual.headerScriptSeparado === 0 &&
			bytesAtual.scriptsObraCount === 1 &&
			deltaTotal3dGz <= TETO_BYTES_GZ,
		bytesBase,
		bytesAtual,
		deltaCriticoGz,
		deltaCriticoTransitivoGz,
		deltaTotal3dGz,
		tetoBytesGz: TETO_BYTES_GZ,
		alvoBytesGz: ALVO_BYTES_GZ,
	};

	const avisosNaoX4000 = consoleAvisosWebgl.filter((a) => !a.includes('X4000'));
	resultados.consoleLimpo = {
		ok: consoleErros.length === 0 && avisosNaoX4000.length === 0,
		erros: consoleErros,
		avisosWebglX4000ConhecidosQ24: consoleAvisosWebgl.length - avisosNaoX4000.length,
		avisosWebglOutros: avisosNaoX4000,
	};
} finally {
	clearTimeout(timerGlobal);
	try {
		await browser?.close();
	} catch {}
	try {
		await srv?.fechar();
	} catch {}
	limparTemp();
}

const tudoOk = Object.values(resultados).every((r) => r && r.ok === true);
const resumo = {
	rodada,
	data: new Date().toISOString(),
	porta: PORTA,
	commitBase: REF_BASE_COMMIT,
	ok: tudoOk,
	resultados,
};
fs.writeFileSync(path.join(outDocsDir, 'resumo.json'), JSON.stringify(resumo, null, 2));
console.log(`\n[Q8 rodada ${rodada}] RESULTADO GERAL: ${tudoOk ? 'PASS' : 'FAIL'}`);
for (const [k, v] of Object.entries(resultados)) {
	console.log(`  - ${k}: ${v?.ok ? 'PASS' : 'FAIL'}`);
}
if (!tudoOk) process.exit(1);
