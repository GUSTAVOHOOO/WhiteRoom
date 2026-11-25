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

const argRodada = process.argv[2] ?? '1';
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

const TETO_BYTES_GZ = 5 * 1024;
const ALVO_BYTES_GZ = 3 * 1024;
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
		// 1. No Quarto 3D, existe botão "Versão simples"?
		await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page, true);
		const noQuarto = await page.evaluate(() => ({
			temBtnSimples: Boolean(document.querySelector('[data-btn-modo-simples]')),
			temBtnVer3d: Boolean(document.querySelector('[data-btn-ver-3d]')),
		}));

		// 2. Alteração ao vivo de prefers-reduced-motion pausa/atualiza em tempo real?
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

		// 3. ?simples=1 entra direto na versão simples (sem quarto-ativo / splash)?
		await page.goto(`${URL_BASE}/?simples=1`, { waitUntil: 'load' });
		await dormir(350);
		const simplesUrl = await page.evaluate(() => ({
			quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
			splashAtiva: document.documentElement.classList.contains('splash-ativa'),
			wrModoSimples: document.documentElement.dataset.wrModoSimples ?? null,
			temBtnVer3d: Boolean(document.querySelector('[data-btn-ver-3d]')),
		}));

		// 4. ?splash=falha exibe aviso claro sem WebGL e oculta/desabilita Ver em 3D?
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
			if (ignorar404 && txt.includes('status of 404')) return;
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
	console.log(`[Q8 rodada ${rodada}] 1/7 RAM + astro check + astro build + bytes vs ${REF_BASE_COMMIT}...`);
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
		`  check & build OK · vs ${REF_BASE_COMMIT}: critico=${deltaCriticoGz >= 0 ? '+' : ''}${deltaCriticoGz} B (transitivo ${deltaCriticoTransitivoGz >= 0 ? '+' : ''}${deltaCriticoTransitivoGz} B), total3d=${deltaTotal3dGz >= 0 ? '+' : ''}${deltaTotal3dGz} B (teto ${TETO_BYTES_GZ} B, alvo ${ALVO_BYTES_GZ} B)`,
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
	console.log(`[Q8 rodada ${rodada}] 2/7 Controle na base ${REF_BASE_COMMIT} (deve reprovar)...`);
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
		console.log(`  [somente-controle] salvo em docs/gauntlet/q8/rodada-${rodada}/controle-${REF_BASE_COMMIT}.json`);
		process.exit(ctrl.reprovouTodosCasosNovos ? 0 : 1);
	}
	srv.definirDist(DIST_DIR);

	// =========================================================================
	// 3. SEM JS E SEM WEBGL (?splash=falha + WebGL bloqueado)
	// =========================================================================
	console.log(`[Q8 rodada ${rodada}] 3/7 Sem JS e sem WebGL (bloqueado e ?splash=falha)...`);
	{
		// 3a. Sem JS (1440x900 e 390x844)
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
				// Navegar para Obra, Contato e 404 sem JS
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

		// 3b. WebGL bloqueado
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

		// 3c. ?splash=falha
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
					ok:
						!st.quartoAtivo &&
						st.mainVisivel &&
						st.rolavel &&
						st.headerSolido &&
						!st.btnVer3dVisivel &&
						st.avisoSemWebglVisivel,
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
	// 4. ALTERNÂNCIA, CONTEXTO WEBGL, ROTAS, RECARREGAR, 404, /contato/, TRAVA E ESC
	// =========================================================================
	console.log(`[Q8 rodada ${rodada}] 4/7 Alternância simples ↔ 3D, WebGL (ctxId=1), rotas, reload, 404, /contato/ e Esc...`);
	{
		// 4a. Fluxo completo a partir do Quarto 3D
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

			// Clicar "Versão simples" -> pausa palco (0 desenhos em 1,5 s), revela header sólido e <main>
			await page.click('[data-btn-modo-simples="barra"]');
			await raf2(page);
			const qAntesPausa = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? -1);
			await dormir(1500);
			const aposSimples = await page.evaluate(() => ({
				palco: window.__wrRotas?.obterEstatisticasPalco(),
				sessao: sessionStorage.getItem('wr_modo_simples'),
			}));
			const stSimples = await medirEstadoSimples(page);
			const desenhosEmPausa = (aposSimples.palco?.quadrosDesenhados ?? -1) - qAntesPausa;

			// Navegar para /obras/tracefarm/ -> voltar (Back) -> mantém versão simples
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

			// Navegar para /contato/ -> Esc volta um nível mantendo versão simples
			await page.click('main a[data-porta-contato-link="1"]');
			await aguardarRotaPronta(page, '/contato/');
			const noContato = await page.evaluate(() => location.pathname === '/contato/' && document.querySelector('main h1')?.textContent?.trim() === 'Contato');
			await page.keyboard.press('Escape');
			await aguardarRotaPronta(page, '/');
			const voltaContato = await medirEstadoSimples(page);

			// Navegar para 404 -> Esc volta um nível mantendo versão simples
			await page.evaluate(() => window.__wrRotas?.navegarPara('/inexistente-q8-r1/'));
			await aguardarRotaPronta(page, '/inexistente-q8-r1/');
			const na404 = await page.evaluate(() => document.querySelector('main')?.dataset.wrPagina === '404');
			await page.keyboard.press('Escape');
			await aguardarRotaPronta(page, '/');
			const volta404 = await medirEstadoSimples(page);

			// Trava de Passagem + Esc de um nível com menu aberto na versão simples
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
			// Clique duplo rápido em Obras diferentes na versão simples termina na última sem travar
			await page.evaluate(() => {
				window.__wrRotas?.navegarPara('/obras/clipes/');
				setTimeout(() => window.__wrRotas?.navegarPara('/obras/setac2/'), 40);
			});
			await aguardarRotaPronta(page, '/obras/setac2/');
			const duploCliqueOk = await page.evaluate(() => location.pathname === '/obras/setac2/' && !document.getElementById('wr-conteudo')?.inert);
			await page.keyboard.press('Escape');
			await aguardarRotaPronta(page, '/');

			// Clicar "Ver em 3D" -> retoma MESMO WebGL (contextoId=1, 0 splashes extras, 0 perdas)
			await page.click('[data-btn-ver-3d]');
			await aguardarQuartoPronto(page, true);
			const aposVolta3d = await page.evaluate(() => ({
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				sessao: sessionStorage.getItem('wr_modo_simples'),
				palco: window.__wrRotas?.obterEstatisticasPalco(),
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? -1,
				navAtiva: document.querySelector('[data-quarto-nav]')?.dataset.navAtiva === '1',
			}));

			// Ativar simples de novo e RECARREGAR -> permanece em versão simples sem splash!
			await page.click('[data-btn-modo-simples="barra"]');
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

		// 4b. Entrada direta com ?simples=1 -> 0 splashes -> clicar "Ver em 3D" -> monta em pose final sem splash (ctxId=1)
		const ctxDir = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pDir = await ctxDir.newPage();
		anexarConsole(pDir, 'simples-url-direta');
		let urlDireta;
		try {
			await pDir.goto(`${URL_BASE}/?simples=1`, { waitUntil: 'load' });
			await pDir.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
			await dormir(350);
			const antes = await medirEstadoSimples(pDir);
			const palcoAntes = await pDir.evaluate(() => ({
				palco: window.__wrRotas?.obterEstatisticasPalco(),
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0,
			}));
			await pDir.click('[data-btn-ver-3d]');
			await aguardarQuartoPronto(pDir, true);
			const depois = await pDir.evaluate(() => ({
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				palco: window.__wrRotas?.obterEstatisticasPalco(),
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0,
				navAtiva: document.querySelector('[data-quarto-nav]')?.dataset.navAtiva === '1',
				search: location.search,
			}));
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
					depois.navAtiva,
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

		resultados.alternanciaEContexto = {
			ok: fluxoPrincipal.ok && urlDireta.ok && diretoContatoSimples.ok,
			fluxoPrincipal,
			urlDireta,
			diretoContatoSimples,
		};
		console.log(
			`  alternância: ${resultados.alternanciaEContexto.ok ? 'PASS' : 'FAIL'} · pausaDraws=${fluxoPrincipal.desenhosEmPausa} · voltaCtxId=${fluxoPrincipal.aposVolta3d.palco?.contextoId} · perdas=${fluxoPrincipal.aposVolta3d.palco?.perdasContexto} · splashes=${fluxoPrincipal.aposVolta3d.splashExec} · urlDireta=${urlDireta.ok} · contatoDireto=${diretoContatoSimples.ok}`,
		);
	}

	// =========================================================================
	// 5. MOVIMENTO REDUZIDO (CHEGADA <=300ms, PASSAGEM <=200ms, 0,00% MINI-MUNDOS EM 2s, LIVE TOGGLE)
	// =========================================================================
	console.log(`[Q8 rodada ${rodada}] 5/7 Movimento reduzido (chegada <=300ms, Passagem <=200ms, 0,00% em 2s e troca ao vivo)...`);
	{
		// 5a. Carga inicial com reducedMotion: 'reduce'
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
			// Mede a duração real do esmaecimento de chegada (do início do fade do overlay até sua remoção)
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
				const btn = document.querySelector('[data-btn-modo-simples="barra"]');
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

			// 2 s de observação dos Mini-mundos: 0,00% de mudança e 0 desenhos
			const q0 = await pRed.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0);
			const bufA = await pRed.screenshot();
			await dormir(2000);
			const bufB = await pRed.screenshot();
			const q1 = await pRed.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0);
			const rawA = await decodificarRawRgba(bufA);
			const rawB = await decodificarRawRgba(bufB);
			const diffPx2s = pixelmatch(rawA.data, rawB.data, null, rawA.info.width, rawA.info.height, { threshold: 0.01 });
			const pctDiff2s = Number(((diffPx2s / (rawA.info.width * rawA.info.height)) * 100).toFixed(4));

			// Passagem ida e volta <= 200 ms (usando obra já pré-buscada para medir a Passagem sem ruído de rede)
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

		// 5b. Alternância AO VIVO via emulateMedia
		const ctxLive = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			deviceScaleFactor: 1,
			reducedMotion: 'no-preference',
		});
		const pLive = await ctxLive.newPage();
		anexarConsole(pLive, 'reduzido-live');
		let reduzidoAoVivo;
		try {
			await pLive.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
			await aguardarQuartoPronto(pLive, true);
			const antes = await pLive.evaluate(() => ({
				q: window.__wrQuarto?.obterEstado()?.movimentoReduzido ?? null,
				n: window.__wrNavegacao?.obterEstado()?.movimentoReduzido ?? null,
				attr: document.documentElement.dataset.wrMovimentoReduzido ?? null,
			}));

			// Liga movimento reduzido ao vivo -> pausa na hora
			await pLive.emulateMedia({ reducedMotion: 'reduce' });
			await dormir(100);
			const ligado = await pLive.evaluate(() => ({
				q: window.__wrQuarto?.obterEstado()?.movimentoReduzido ?? null,
				n: window.__wrNavegacao?.obterEstado()?.movimentoReduzido ?? null,
				attr: document.documentElement.dataset.wrMovimentoReduzido ?? null,
			}));

			// Aproximar obra agora deve usar esmaecimento rápido (<= 450 ms, sem viagem de ~1 s)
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

			// 2 s após ligar reduzido ao vivo: 0,00% diff
			const b0 = await pLive.screenshot();
			await dormir(2000);
			const b1 = await pLive.screenshot();
			const r0 = await decodificarRawRgba(b0);
			const r1 = await decodificarRawRgba(b1);
			const diffLivePx = pixelmatch(r0.data, r1.data, null, r0.info.width, r0.info.height, { threshold: 0.01 });

			// Desliga movimento reduzido ao vivo -> volta para false
			await pLive.emulateMedia({ reducedMotion: 'no-preference' });
			await dormir(100);
			const desligado = await pLive.evaluate(() => ({
				q: window.__wrQuarto?.obterEstado()?.movimentoReduzido ?? null,
				n: window.__wrNavegacao?.obterEstado()?.movimentoReduzido ?? null,
				attr: document.documentElement.dataset.wrMovimentoReduzido ?? null,
			}));

			reduzidoAoVivo = {
				ok:
					antes.q === false &&
					antes.n === false &&
					antes.attr === '0' &&
					ligado.q === true &&
					ligado.n === true &&
					ligado.attr === '1' &&
					durAproxRedMs <= 450 &&
					diffLivePx === 0 &&
					desligado.q === false &&
					desligado.n === false &&
					desligado.attr === '0',
				antes,
				ligado,
				durAproxRedMs,
				diffLivePx,
				desligado,
			};
		} finally {
			await ctxLive.close();
		}

		resultados.movimentoReduzido = {
			ok: reduzidoInicial.ok && reduzidoAoVivo.ok,
			reduzidoInicial,
			reduzidoAoVivo,
		};
		console.log(
			`  movimento reduzido: ${resultados.movimentoReduzido.ok ? 'PASS' : 'FAIL'} · chegadaFade=${reduzidoInicial.durFadeChegadaMs}ms · passagem=${reduzidoInicial.durPassagemIdaMs}/${reduzidoInicial.durPassagemVoltaMs}ms · diff2s=${reduzidoInicial.pctDiff2s}% · live=${reduzidoAoVivo.ok} (aprox=${reduzidoAoVivo.durAproxRedMs}ms)`,
		);
	}

	// =========================================================================
	// 6. SEIS TAMANHOS (2 MODOS × 6 VIEWPORTS) + ACESSIBILIDADE + CAPTURAS
	// =========================================================================
	console.log(`[Q8 rodada ${rodada}] 6/7 Seis tamanhos (3D + Versão simples), sobreposição 0%, alvos 44px, Tab/Enter e capturas...`);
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

				// Captura modo 3D (chegada)
				await page.screenshot({ path: path.join(outIdeiasDir, `quarto-${vp.id}.png`) });

				const naBarra = vp.width >= 640;
				const medirChegada3d = await page.evaluate((emBarra) => {
					const pick = (el) => {
						if (!el) return null;
						const r = el.getBoundingClientRect();
						if (r.width === 0 && r.height === 0) return null;
						return { minX: r.left, maxX: r.right, minY: r.top, maxY: r.bottom, w: r.width, h: r.height };
					};
					const btnBarra = document.querySelector('[data-btn-modo-simples="barra"]');
					const btnMenu = document.querySelector('[data-btn-modo-simples="menu"]');
					const frase = document.querySelector('[data-frase-inicial]');
					const barra = document.querySelector('[data-nav-barra-movel]');
					const vitrines = window.__wrVitrines?.medirChegada()?.obras ?? [];
					const plaquetas = vitrines.map((o) => window.__wrPorta?.medirPecaEPlaqueta?.(o.id)?.bboxPlaqueta ?? null);
					const csBarra = btnBarra ? getComputedStyle(btnBarra) : null;
					return {
						btnBarraVisivel: Boolean(btnBarra && csBarra && csBarra.display !== 'none' && pick(btnBarra)),
						btnBarraRect: btnBarra && csBarra?.display !== 'none' ? pick(btnBarra) : null,
						btnMenuExiste: Boolean(btnMenu),
						fraseRect: frase ? pick(frase.querySelector('p') ?? frase) : null,
						barraMovelRect: barra && !barra.hidden ? pick(barra) : null,
						vitrines: vitrines.map((o) => ({ id: o.id, bbox: o.bboxTela })),
						plaquetas,
						overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
						emBarra,
					};
				}, naBarra);

				// Verifica sobreposição com TraceFarm aproximada + Voltar
				await page.evaluate(() => window.__wrNavegacao?.aproximarObra('tracefarm', true));
				await dormir(250);
				await raf2(page);
				const medirAprox3d = await page.evaluate(() => {
					const pick = (el) => {
						if (!el) return null;
						const r = el.getBoundingClientRect();
						if (r.width === 0 && r.height === 0) return null;
						return { minX: r.left, maxX: r.right, minY: r.top, maxY: r.bottom, w: r.width, h: r.height };
					};
					const btnBarra = document.querySelector('[data-btn-modo-simples="barra"]');
					const csB = btnBarra ? getComputedStyle(btnBarra) : null;
					const voltar = document.querySelector('[data-nav-voltar]');
					const barra = document.querySelector('[data-nav-barra-movel]');
					const tf = window.__wrVitrines?.medirChegada()?.obras?.find((o) => o.id === 'tracefarm')?.bboxTela ?? null;
					const pl = window.__wrPorta?.medirPecaEPlaqueta?.('tracefarm')?.bboxPlaqueta ?? null;
					return {
						btnBarraRect: btnBarra && csB?.display !== 'none' ? pick(btnBarra) : null,
						voltarRect: pick(voltar),
						barraRect: barra && !barra.hidden ? pick(barra) : null,
						tfRect: tf,
						plRect: pl,
					};
				});

				// Calcula sobreposições do botão na barra (se >= 640px)
				let ov3dTotal = 0;
				let btnAlvo = null;
				if (naBarra) {
					btnAlvo = medirChegada3d.btnBarraRect;
					for (const v of medirChegada3d.vitrines) ov3dTotal += areaIntersecao(btnAlvo, v.bbox);
					for (const p of medirChegada3d.plaquetas) ov3dTotal += areaIntersecao(btnAlvo, p);
					ov3dTotal += areaIntersecao(btnAlvo, medirChegada3d.fraseRect);
					ov3dTotal += areaIntersecao(btnAlvo, medirChegada3d.barraMovelRect);
					ov3dTotal += areaIntersecao(medirAprox3d.btnBarraRect, medirAprox3d.voltarRect);
					ov3dTotal += areaIntersecao(medirAprox3d.btnBarraRect, medirAprox3d.barraRect);
					ov3dTotal += areaIntersecao(medirAprox3d.btnBarraRect, medirAprox3d.tfRect);
					ov3dTotal += areaIntersecao(medirAprox3d.btnBarraRect, medirAprox3d.plRect);
					await page.click('[data-btn-modo-simples="barra"]');
				} else {
					// Mobile retrato (< 640px): abre Menu de Obras e mede botão no rodapé do menu
					await page.click('[data-menu-obras-gatilho]');
					await raf2(page);
					btnAlvo = await page.evaluate(() => {
						const btn = document.querySelector('[data-btn-modo-simples="menu"]');
						if (!btn) return null;
						const cs = getComputedStyle(btn);
						if (cs.display === 'none') return null;
						const r = btn.getBoundingClientRect();
						return { minX: r.left, maxX: r.right, minY: r.top, maxY: r.bottom, w: r.width, h: r.height };
					});
					await page.click('[data-btn-modo-simples="menu"]');
				}

				await raf2(page);
				await dormir(150);
				// Captura Versão simples
				await page.screenshot({ path: path.join(outIdeiasDir, `simples-${vp.id}.png`) });
				const stSimples = await medirEstadoSimples(page);

				const alvo44Ok = Boolean(btnAlvo && btnAlvo.w >= 44 && btnAlvo.h >= 44 && stSimples.btnVer3dVisivel);
				const okVp =
					(naBarra ? medirChegada3d.btnBarraVisivel : !medirChegada3d.btnBarraVisivel && medirChegada3d.btnMenuExiste) &&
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
					onde: naBarra ? 'barra' : 'menu-obras',
					ov3dTotal,
					btnAlvo: btnAlvo ? { w: Math.round(btnAlvo.w), h: Math.round(btnAlvo.h) } : null,
					btnVer3dRect: stSimples.btnVer3dRect,
					overflow3d: medirChegada3d.overflowX,
					overflowSimples: stSimples.overflowX,
				};
				console.log(
					`    ${vp.id} (${porViewport[vp.id].onde}): ${okVp ? 'PASS' : 'FAIL'} · ov=${ov3dTotal}px² · btn=${porViewport[vp.id].btnAlvo?.w}x${porViewport[vp.id].btnAlvo?.h} · ver3d=${stSimples.btnVer3dRect?.w}x${stSimples.btnVer3dRect?.h} · ovX=${medirChegada3d.overflowX}/${stSimples.overflowX}`,
				);
			} finally {
				await ctx.close();
			}
		}

		// Tab / Enter entre modos no teclado (1440x900)
		const ctxTab = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pTab = await ctxTab.newPage();
		anexarConsole(pTab, 'tab-entre-modos');
		let tabEntreModos;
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
			if (!aposEnterSimples.focoNoVer3d) {
				for (let i = 0; i < 10; i++) {
					await pTab.keyboard.press('Tab');
					const eh = await pTab.evaluate(() => document.activeElement?.hasAttribute('data-btn-ver-3d') ?? false);
					if (eh) break;
				}
			}
			const focadoVer3d = await pTab.evaluate(() => document.activeElement?.hasAttribute('data-btn-ver-3d') ?? false);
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
					focadoVer3d &&
					aposEnter3d.quartoAtivo &&
					aposEnter3d.ctxId === 1,
				achouSimples,
				aposEnterSimples,
				focadoVer3d,
				aposEnter3d,
			};
		} finally {
			await ctxTab.close();
		}

		resultados.layoutEAcessibilidade = {
			ok: Object.values(porViewport).every((v) => v.ok) && tabEntreModos.ok,
			porViewport,
			tabEntreModos,
		};
		console.log(`  layout 6 tamanhos + Tab/Enter: ${resultados.layoutEAcessibilidade.ok ? 'PASS' : 'FAIL'} · tab=${tabEntreModos.ok}`);
	}

	// =========================================================================
	// 7. CHECK, BUILD, BYTES E CONSOLE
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
		dentroDoAlvo3Kb: deltaTotal3dGz <= ALVO_BYTES_GZ,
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
