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

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4426);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const REF_BASE_COMMIT = process.env.WR_Q6_BASE_COMMIT || 'e797f78';
const REF_R1_COMMIT = process.env.WR_Q6_R1_COMMIT || '232c831';
const META_CRITICO_DIRETO_MAX_GZ = 45150;

const argRodada = process.argv[2] ?? '2';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/q6-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}
const rodada = Number(argRodada);
const outDocsDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q6', `rodada-${rodada}`);
const outIdeiasDir =
	process.env.WR_Q6_IDEIAS_DIR ||
	path.resolve(`C:/Users/Windows 11/Documents/WhiteRoom/ideias/q6-r${rodada}`);
fs.mkdirSync(outDocsDir, { recursive: true });
fs.mkdirSync(outIdeiasDir, { recursive: true });

const tempBaseDir = path.join(os.tmpdir(), `wr-q6-r${rodada}-${process.pid}-${Date.now()}`);
const tempBaseRepoDir = path.join(tempBaseDir, `base-${REF_BASE_COMMIT}`);
const tempR1RepoDir = path.join(tempBaseDir, `r1-${REF_R1_COMMIT}`);

const VIEWPORTS_4 = [
	{ id: '1440x900', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080-dpr125', label: '1920×1080 dpr 1,25', width: 1920, height: 1080, dpr: 1.25, isMobile: false, hasTouch: false },
	{ id: '390x844-dpr3', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
	{ id: '844x390-dpr3', label: '844×390 dpr 3', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
];
const VIEWPORTS_6 = [
	...VIEWPORTS_4,
	{ id: '720x450', label: '720×450 (zoom 200%)', width: 720, height: 450, dpr: 1, isMobile: false, hasTouch: false, extraR3: true },
	{ id: '320x568', label: '320×568 dpr 2', width: 320, height: 568, dpr: 2, isMobile: true, hasTouch: true, extraR3: true },
];

const TEMPOS_DESCIDA_CONTRASTE = [1.14, 1.28, 1.5, 1.74];
const OBRAS_ESPERADAS = [
	{ id: 'tracefarm', nome: 'TraceFarm', url: '/obras/tracefarm/' },
	{ id: 'clipes', nome: 'Clipes', url: '/obras/clipes/' },
	{ id: 'pde', nome: 'PDE Solver Studio', url: '/obras/pde/' },
	{ id: 'setac2', nome: 'SETAC² 2026', url: '/obras/setac2/' },
];

const META_CONTRASTE_MIN = 7.0;
const META_PORTA_DELTA_SRGB = 8.0;
const LIMITE_BYTES_EXTRAS_GZ = 6 * 1024;
const META_ECONOMIA_CRITICO_GZ = 1600;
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

function gz9(buf) {
	return zlib.gzipSync(buf, { level: 9 }).length;
}

async function aguardarRamLivre(etapa) {
	const inicio = Date.now();
	while (true) {
		const livre = os.freemem();
		const livreGb = (livre / (1024 * 1024 * 1024)).toFixed(2);
		if (livre >= MIN_RAM_LIVRE_BYTES) {
			console.log(`  [RAM ${etapa}] livre: ${livreGb} GB (>= 1,50 GB)`);
			return;
		}
		if (Date.now() - inicio >= MAX_ESPERA_RAM_MS) {
			throw new Error(`RAM livre abaixo de 1,5 GB por 20 min em ${etapa} (${livreGb} GB).`);
		}
		console.log(`  [RAM ${etapa}] livre ${livreGb} GB < 1,50 GB — aguardando 60 s...`);
		await new Promise((r) => setTimeout(r, 60_000));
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
		} catch {
			// mantém bruto
		}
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
		const alvo = path.posix.normalize(path.posix.join(dirRel, m[1]));
		coletarImportsEstaticos(distDir, alvo, visitados);
	}
	for (const m of txt.matchAll(/import\s*["'](\.[^"']+\.js)["']/g)) {
		const alvo = path.posix.normalize(path.posix.join(dirRel, m[1]));
		coletarImportsEstaticos(distDir, alvo, visitados);
	}
	return visitados;
}

function medirBytesHome(distDir) {
	const htmlPath = path.join(distDir, 'index.html');
	const html = fs.readFileSync(htmlPath, 'utf8');
	const htmlGz = gz9(Buffer.from(html));
	const scripts = [...html.matchAll(/src="(\/_astro\/[^"]+\.js)"/g)].map((m) => m[1]);
	const links = [...html.matchAll(/href="(\/_astro\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
	const critFiles = [...new Set([...scripts, ...links])];
	let critAssetsGz = 0;
	for (const f of critFiles) {
		critAssetsGz += gz9(fs.readFileSync(path.join(distDir, f)));
	}
	const astroFiles = fs.readdirSync(path.join(distDir, '_astro'));
	const preload = astroFiles.find((n) => n.startsWith('preload-helper'));
	const preloadGz = preload ? gz9(fs.readFileSync(path.join(distDir, '_astro', preload))) : 0;
	const homeCriticoGz = htmlGz + critAssetsGz + preloadGz;

	// Grafo crítico completo: arquivos diretos + todos os imports estáticos transitivos de JS
	const transitivos = new Set();
	for (const f of critFiles) {
		coletarImportsEstaticos(distDir, f.replace(/^\/+/, ''), transitivos);
	}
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

	// Soma HONESTA de todos os bundles JS/CSS de runtime em _astro/ (exclui apenas módulos sob demanda de gate/debug)
	const prefixosSomenteGate = ['debug.', 'medidor.', 'telemetria.', 'porta-telemetria.'];
	let totalRuntimeAssetsGz = 0;
	for (const f of astroFiles) {
		if (!f.endsWith('.js') && !f.endsWith('.css')) continue;
		if (prefixosSomenteGate.some((p) => f.startsWith(p))) continue;
		totalRuntimeAssetsGz += gz9(fs.readFileSync(path.join(distDir, '_astro', f)));
	}
	const totalHome3dGz = htmlGz + totalRuntimeAssetsGz;
	return {
		htmlGz,
		critAssetsGz,
		preloadGz,
		homeCriticoGz,
		homeCriticoTransitivoGz,
		totalHome3dGz,
		scriptsHome: scripts,
		scriptsObra,
		headerScriptSeparado: headerScriptsHome.length,
	};
}

function lumRelativa(r, g, b) {
	const lin = (c) => {
		const s = c / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrasteWcag(rgbA, rgbB) {
	const l1 = lumRelativa(rgbA[0], rgbA[1], rgbA[2]);
	const l2 = lumRelativa(rgbB[0], rgbB[1], rgbB[2]);
	const hi = Math.max(l1, l2);
	const lo = Math.min(l1, l2);
	return (hi + 0.05) / (lo + 0.05);
}

async function decodificarRawRgba(pngBuf) {
	return sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

async function aguardar2Raf(page) {
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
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
	await page.waitForTimeout(320);
	await aguardar2Raf(page);
}

async function aguardarNavegacaoFim(page, esperadoPath, timeout = 8000) {
	await page.evaluate(
		({ alvo, limiteMs }) =>
			new Promise((resolve, reject) => {
				const checar = () => {
					const t = window.__wrRotas?.obterTelemetria();
					const main = document.getElementById('wr-conteudo');
					const canvas = document.querySelector('[data-palco]');
					const quartoAtivo = document.documentElement.classList.contains('quarto-ativo');
					const opCanvas = canvas instanceof HTMLElement ? Number(canvas.style.opacity || '1') : 1;
					const opMain = main ? Number(main.style.opacity || '1') : 1;
					return Boolean(
						t &&
							t.caminhoAtual === alvo &&
							t.paginaMontada &&
							main &&
							!main.inert &&
							!main.hasAttribute('aria-busy') &&
							(alvo === '/' && quartoAtivo ? opCanvas >= 0.999 : opMain >= 0.999),
					);
				};
				if (checar()) return resolve();
				let fim = false;
				const limpar = () => {
					window.removeEventListener('wr:navegacao-fim', aoFim);
					clearInterval(iv);
					clearTimeout(tm);
				};
				const concluir = () => {
					if (fim) return;
					fim = true;
					limpar();
					resolve();
				};
				const aoFim = () => {
					if (checar()) concluir();
				};
				window.addEventListener('wr:navegacao-fim', aoFim);
				const iv = setInterval(() => {
					if (checar()) concluir();
				}, 100);
				const tm = setTimeout(() => {
					if (fim) return;
					fim = true;
					limpar();
					reject(new Error(`Timeout aguardando ${alvo} (atual=${window.location.pathname})`));
				}, limiteMs);
			}),
		{ alvo: esperadoPath, limiteMs: timeout },
	);
}

async function medirContrasteElementoPixelsReais(page, seletor, rawSem, dpr) {
	const info = await page.evaluate((sel) => {
		const el = document.querySelector(sel);
		if (!el) return null;
		const cs = getComputedStyle(el);
		const pai = el.closest('[data-menu-obras-gatilho], [data-navbar-contato], [data-frase-inicial]');
		const csPai = pai ? getComputedStyle(pai) : cs;
		const r = el.getBoundingClientRect();
		return {
			visivel:
				cs.display !== 'none' &&
				cs.visibility !== 'hidden' &&
				parseFloat(cs.opacity) > 0.05 &&
				r.width > 1 &&
				r.height > 1,
			rect: { x: r.x, y: r.y, width: r.width, height: r.height },
			bg: cs.backgroundColor,
			bgPai: csPai.backgroundColor,
			boxShadow: cs.boxShadow,
			boxShadowPai: csPai.boxShadow,
			textShadow: cs.textShadow,
			backdropFilter: cs.backdropFilter ?? 'none',
			backdropFilterPai: csPai.backdropFilter ?? 'none',
			color: cs.color,
		};
	}, seletor);

	if (!info || !info.visivel) {
		return { visivel: false, pixelsMascara: 0, piorContraste: null, semFundoNemSombra: true };
	}

	const prev = await page.evaluate(() => {
		const html = document.documentElement;
		const body = document.body;
		const canvas = document.querySelector('[data-palco]');
		const main = document.querySelector('main');
		const header = document.querySelector('header');
		const navQ4 = document.querySelector('[data-quarto-nav]');
		const estado = {
			htmlBg: html.style.getPropertyValue('background'),
			bodyBg: body.style.getPropertyValue('background'),
			canvasVis: canvas?.style.visibility ?? '',
			mainVis: main?.style.visibility ?? '',
			headerOp: header?.style.opacity ?? '',
			navVis: navQ4?.style.visibility ?? '',
		};
		html.style.setProperty('background', 'transparent', 'important');
		body.style.setProperty('background', 'transparent', 'important');
		if (canvas) canvas.style.visibility = 'hidden';
		if (main) main.style.visibility = 'hidden';
		if (header) header.style.opacity = '1';
		if (navQ4) navQ4.style.visibility = 'hidden';
		return estado;
	});
	await aguardar2Raf(page);
	const bufEl = await page.locator(seletor).first().screenshot({ omitBackground: true });
	await page.evaluate((estado) => {
		const html = document.documentElement;
		const body = document.body;
		const canvas = document.querySelector('[data-palco]');
		const main = document.querySelector('main');
		const header = document.querySelector('header');
		const navQ4 = document.querySelector('[data-quarto-nav]');
		if (estado.htmlBg) html.style.setProperty('background', estado.htmlBg);
		else html.style.removeProperty('background');
		if (estado.bodyBg) body.style.setProperty('background', estado.bodyBg);
		else body.style.removeProperty('background');
		if (canvas) {
			if (estado.canvasVis) canvas.style.visibility = estado.canvasVis;
			else canvas.style.removeProperty('visibility');
		}
		if (main) {
			if (estado.mainVis) main.style.visibility = estado.mainVis;
			else main.style.removeProperty('visibility');
		}
		if (header) {
			if (estado.headerOp) header.style.opacity = estado.headerOp;
			else header.style.removeProperty('opacity');
		}
		if (navQ4) {
			if (estado.navVis) navQ4.style.visibility = estado.navVis;
			else navQ4.style.removeProperty('visibility');
		}
	}, prev);
	await aguardar2Raf(page);

	const rawEl = await decodificarRawRgba(bufEl);
	const elW = rawEl.info.width;
	const elH = rawEl.info.height;
	const bgW = rawSem.info.width;
	const bgH = rawSem.info.height;
	const x0 = Math.round(info.rect.x * dpr);
	const y0 = Math.round(info.rect.y * dpr);

	let piorContraste = Infinity;
	let piorBgRgb = null;
	let piorFgRgb = null;
	let pixelsMascara = 0;

	for (let y = 0; y < elH; y++) {
		const gy = y0 + y;
		if (gy < 0 || gy >= bgH) continue;
		for (let x = 0; x < elW; x++) {
			const gx = x0 + x;
			if (gx < 0 || gx >= bgW) continue;
			const eo = (y * elW + x) * 4;
			const alpha = rawEl.data[eo + 3];
			if (alpha < 180) continue;
			pixelsMascara++;
			const fg = [rawEl.data[eo], rawEl.data[eo + 1], rawEl.data[eo + 2]];
			const bo = (gy * bgW + gx) * 4;
			const bg = [rawSem.data[bo], rawSem.data[bo + 1], rawSem.data[bo + 2]];
			const c = contrasteWcag(fg, bg);
			if (c < piorContraste) {
				piorContraste = c;
				piorBgRgb = bg;
				piorFgRgb = fg;
			}
		}
	}

	const semFundoNemSombra =
		info.bg === 'rgba(0, 0, 0, 0)' &&
		info.bgPai === 'rgba(0, 0, 0, 0)' &&
		info.boxShadow === 'none' &&
		info.boxShadowPai === 'none' &&
		info.textShadow === 'none' &&
		info.backdropFilter === 'none' &&
		info.backdropFilterPai === 'none';

	return {
		visivel: true,
		pixelsMascara,
		piorContraste: Number.isFinite(piorContraste) ? Number(piorContraste.toFixed(2)) : 0,
		piorBgRgb,
		piorFgRgb,
		semFundoNemSombra,
		rect: info.rect,
	};
}

function medirDeltaRegiaoSrgb(rawA, rawB, rectCss, dpr) {
	const w = rawA.info.width;
	const h = rawA.info.height;
	const x0 = Math.max(0, Math.floor(rectCss.minX * dpr));
	const x1 = Math.min(w, Math.ceil(rectCss.maxX * dpr));
	const y0 = Math.max(0, Math.floor(rectCss.minY * dpr));
	const y1 = Math.min(h, Math.ceil(rectCss.maxY * dpr));
	if (x1 <= x0 || y1 <= y0) {
		return {
			maxDelta: 0,
			p95Delta: 0,
			mediaDelta: 0,
			pixelsAlterados: 0,
			total: 0,
			pctAlterados: 0,
			warmShiftMedia: 0,
			quentePixelsAlterados: 0,
		};
	}

	const deltas = [];
	let soma = 0;
	let maxD = 0;
	let alterados = 0;
	let somaWarmShift = 0;
	let somaWarmAlterados = 0;
	for (let y = y0; y < y1; y++) {
		for (let x = x0; x < x1; x++) {
			const o = (y * w + x) * 4;
			const rA = rawA.data[o];
			const gA = rawA.data[o + 1];
			const bA = rawA.data[o + 2];
			const rB = rawB.data[o];
			const gB = rawB.data[o + 1];
			const bB = rawB.data[o + 2];
			const d = Math.max(Math.abs(rA - rB), Math.abs(gA - gB), Math.abs(bA - bB));
			const warmShift = (rB - bB) - (rA - bA);
			deltas.push(d);
			soma += d;
			somaWarmShift += warmShift;
			if (d > maxD) maxD = d;
			if (d > 2) {
				alterados++;
				somaWarmAlterados += rB - bB;
			}
		}
	}
	deltas.sort((a, b) => a - b);
	const p95 = deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * 0.95))] ?? 0;
	return {
		maxDelta: Number(maxD.toFixed(2)),
		p95Delta: Number(p95.toFixed(2)),
		mediaDelta: Number((soma / Math.max(1, deltas.length)).toFixed(2)),
		pixelsAlterados: alterados,
		total: deltas.length,
		pctAlterados: Number(((alterados / Math.max(1, deltas.length)) * 100).toFixed(4)),
		warmShiftMedia: Number((somaWarmShift / Math.max(1, deltas.length)).toFixed(2)),
		quentePixelsAlterados: Number((somaWarmAlterados / Math.max(1, alterados)).toFixed(2)),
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

async function montarComparacaoPorta(bufRepouso, bufHover, rectPorta, outPath, dpr = 1) {
	const meta = await sharp(bufRepouso).metadata();
	const w = meta.width || 1440;
	const h = meta.height || 900;
	const pad = Math.round(48 * dpr);
	const left = Math.max(0, Math.floor(rectPorta.minX * dpr - pad));
	const top = Math.max(0, Math.floor(rectPorta.minY * dpr - pad));
	const cw = Math.min(w - left, Math.ceil((rectPorta.maxX - rectPorta.minX) * dpr + pad * 2));
	const ch = Math.min(h - top, Math.ceil((rectPorta.maxY - rectPorta.minY) * dpr + pad * 2));
	if (cw < 4 || ch < 4) return;

	const tileW = 480;
	const tileH = Math.round((tileW * ch) / Math.max(1, cw));
	const labelH = 32;
	const gap = 16;
	const margin = 16;
	const totalW = margin * 2 + tileW * 2 + gap;
	const totalH = margin * 2 + labelH + tileH;

	const cropRep = await sharp(bufRepouso)
		.extract({ left, top, width: cw, height: ch })
		.resize(tileW, tileH, { fit: 'fill' })
		.png()
		.toBuffer();
	const cropHov = await sharp(bufHover)
		.extract({ left, top, width: cw, height: ch })
		.resize(tileW, tileH, { fit: 'fill' })
		.png()
		.toBuffer();

	const headerSvg = Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">
			<rect width="100%" height="100%" fill="#FAFAF8"/>
			<text x="${margin}" y="30" font-family="Segoe UI, system-ui, sans-serif" font-size="14" font-weight="600" fill="#171717">Porta "Contato" — Repouso (esquerda) vs Hover (direita)</text>
		</svg>`,
	);

	await sharp(headerSvg)
		.composite([
			{ input: cropRep, left: margin, top: margin + labelH },
			{ input: cropHov, left: margin + tileW + gap, top: margin + labelH },
		])
		.png({ compressionLevel: 9 })
		.toFile(outPath);
}

// ============================================================================
// Execução principal do Gate Q6 (Rodada 2 — com Q4 viva)
// ============================================================================
const consoleErros = [];
const consoleAvisosWebgl = [];

function anexarConsole(page, tag) {
	page.on('console', (msg) => {
		const txt = msg.text();
		if (msg.type() === 'error') {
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
	for (const d of [tempBaseRepoDir, tempR1RepoDir]) {
		try {
			const nm = path.join(d, 'node_modules');
			if (fs.existsSync(nm)) fs.unlinkSync(nm);
		} catch {
			// ignora
		}
	}
	try {
		fs.rmSync(tempBaseDir, { recursive: true, force: true });
	} catch {
		// ignora
	}
};

const timerGlobal = setTimeout(async () => {
	console.error('[Q6] Limite global de 15 min atingido — encerrando.');
	try {
		await browser?.close();
	} catch {
		// ignora
	}
	try {
		await srv?.fechar();
	} catch {
		// ignora
	}
	limparTemp();
	process.exit(124);
}, TIMEOUT_GLOBAL_MS);
timerGlobal.unref?.();

const resultados = {};

try {
	console.log(`[Q6 rodada ${rodada}] 1/8 RAM + astro check + astro build + peso (item f)...`);
	await aguardarRamLivre('build');
	const checkRes = rodarComando('npx', ['astro', 'check']);
	const buildRes = checkRes.ok
		? rodarComando('npx', ['astro', 'build'])
		: { ok: false, stdout: '', stderr: 'Ignorado' };
	if (!checkRes.ok || !buildRes.ok) {
		console.error(checkRes.stdout || checkRes.stderr || buildRes.stdout || buildRes.stderr);
		process.exit(1);
	}
	const distBase = extrairEBuildarCommit(REF_BASE_COMMIT, tempBaseRepoDir);
	const distR1 = extrairEBuildarCommit(REF_R1_COMMIT, tempR1RepoDir);
	const bytesBase = medirBytesHome(distBase);
	const bytesR1 = medirBytesHome(distR1);
	const bytesAtual = medirBytesHome(DIST_DIR);
	const deltaCriticoGz = bytesAtual.homeCriticoGz - bytesBase.homeCriticoGz;
	const deltaCriticoTransitivoGz = bytesAtual.homeCriticoTransitivoGz - bytesBase.homeCriticoTransitivoGz;
	const deltaTotal3dGz = bytesAtual.totalHome3dGz - bytesBase.totalHome3dGz;
	const economiaCriticoVsR1Gz = bytesR1.homeCriticoGz - bytesAtual.homeCriticoGz;
	const economiaCriticoTransitivoVsR1Gz = bytesR1.homeCriticoTransitivoGz - bytesAtual.homeCriticoTransitivoGz;
	const umScriptSo = bytesAtual.headerScriptSeparado === 0 && bytesAtual.scriptsObra.length === 1;

	console.log(
		`  check & build OK · vs ${REF_BASE_COMMIT}: critico=${deltaCriticoGz >= 0 ? '+' : ''}${deltaCriticoGz} B (transitivo ${deltaCriticoTransitivoGz >= 0 ? '+' : ''}${deltaCriticoTransitivoGz} B), total3d=${deltaTotal3dGz >= 0 ? '+' : ''}${deltaTotal3dGz} B · economia vs ${REF_R1_COMMIT}: direto=${economiaCriticoVsR1Gz} B, transitivo=${economiaCriticoTransitivoVsR1Gz} B (>= ${META_ECONOMIA_CRITICO_GZ} B) · umScriptSo=${umScriptSo}`,
	);

	await aguardarRamLivre('chrome');
	srv = await subirServidorChaveavel(DIST_DIR, PORTA);
	browser = await chromium.launch({
		channel: 'chrome',
		headless: true,
		args: ['--use-angle=d3d11'],
	});

	// =========================================================================
	// 2. CONTROLE NA BASE SEM Q6 (16a89e1): DEVE REPROVAR
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 2/8 Controle na base ${REF_BASE_COMMIT} (deve reprovar)...`);
	srv.definirDist(distBase);
	let refLogoPos = {};
	{
		const ctxCtrl = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pageCtrl = await ctxCtrl.newPage();
		await pageCtrl.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await pageCtrl.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
		await aguardar2Raf(pageCtrl);

		const checagemBase = await pageCtrl.evaluate(() => ({
			temMenuObras: Boolean(document.querySelector('[data-menu-obras]')),
			temFraseInicial: Boolean(document.querySelector('[data-frase-inicial]')),
			temPortaInterativa: Boolean(window.__wrPorta),
		}));
		const respContato = await pageCtrl.request.get(`${URL_BASE}/contato/`);
		const contatoStatusBase = respContato.status();
		await ctxCtrl.close();

		for (const vp of VIEWPORTS_4) {
			const ctxR = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const pR = await ctxR.newPage();
			await pR.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
			await pR.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
			await aguardar2Raf(pR);
			refLogoPos[vp.id] = await pR.evaluate(() => {
				const a = document.querySelector('header a');
				const alvo = document.querySelector('[data-splash-alvo]');
				const nome = a?.querySelector('span:last-child');
				const pick = (el) => {
					const r = el.getBoundingClientRect();
					return { x: r.x, y: r.y, w: r.width, h: r.height };
				};
				return {
					link: pick(a),
					alvo: pick(alvo),
					nome: pick(nome),
					svgHtml: alvo?.querySelector('svg')?.outerHTML ?? '',
				};
			});
			await ctxR.close();
		}

		const baseReprovou =
			!checagemBase.temMenuObras &&
			!checagemBase.temFraseInicial &&
			!checagemBase.temPortaInterativa &&
			contatoStatusBase === 404;

		resultados.controleBase = {
			ok: baseReprovou,
			commitBase: REF_BASE_COMMIT,
			...checagemBase,
			contatoStatusBase,
		};
		console.log(
			`  controle ${REF_BASE_COMMIT}: reprovou=${baseReprovou} (menu=${checagemBase.temMenuObras}, frase=${checagemBase.temFraseInicial}, porta=${checagemBase.temPortaInterativa}, /contato/=${contatoStatusBase})`,
		);
	}
	srv.definirDist(DIST_DIR);

	// =========================================================================
	// 3. HEADER TRANSPARENTE, CONTRASTE >= 7:1, CLS=0, LOGO 0 PX, CONVIVÊNCIA REAL COM Q4
	//    (6 tamanhos × 4 Obras: Voltar, Barra Móvel vs Frase, Frase oculta na Obra, Menu 844x390)
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 3/9 Convivência real com Q4 (6 tamanhos × 4 Obras), contraste 7:1 e capturas...`);
	const porViewport = {};
	let temFraseNoBuild = false;
	for (const vp of VIEWPORTS_6) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();
		anexarConsole(page, `vp-${vp.id}`);
		await page.addInitScript(() => {
			window.__wrClsTotal = 0;
			window.__wrClsSources = [];
			try {
				new PerformanceObserver((list) => {
					for (const e of list.getEntries()) {
						if (!e.hadRecentInput) {
							window.__wrClsTotal += e.value;
							window.__wrClsSources.push({
								val: e.value,
								nodes: (e.sources || []).map((s) => s.node?.tagName + ':' + (s.node?.className || '')),
							});
						}
					}
				}).observe({ type: 'layout-shift', buffered: true });
			} catch {
				// ignora
			}
		});

		await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page, true);

		// Captura 1/4: chegada (menu fechado + frase + barra móvel real no celular)
		await page.screenshot({ path: path.join(outIdeiasDir, `chegada-${vp.id}.png`) });

		const infoParado = await page.evaluate(() => {
			const header = document.querySelector('header');
			const a = header?.querySelector('a');
			const alvo = document.querySelector('[data-splash-alvo]');
			const nome = a?.querySelector('span:last-child');
			const frase = document.querySelector('[data-frase-inicial]');
			const barra = document.querySelector('[data-nav-barra-movel]');
			const pick = (el) => {
				if (!el) return null;
				const r = el.getBoundingClientRect();
				if (r.width === 0 && r.height === 0) return null;
				return { x: r.x, y: r.y, w: r.width, h: r.height, minX: r.left, maxX: r.right, minY: r.top, maxY: r.bottom };
			};
			const csH = header ? getComputedStyle(header) : null;
			const textoHeader = (header?.innerText ?? '').trim();
			const vitrines = window.__wrVitrines?.medirChegada()?.obras ?? [];
			return {
				navAtiva: Boolean(window.__wrNavegacao?.obterEstado()?.ativa),
				cls: Number((window.__wrClsTotal || 0).toFixed(6)),
				clsSources: window.__wrClsSources || [],
				headerBg: csH?.backgroundColor ?? '',
				headerBorder: csH?.borderBottomColor ?? '',
				headerShadow: csH?.boxShadow ?? '',
				link: pick(a),
				alvo: pick(alvo),
				nome: pick(nome),
				svgHtml: alvo?.querySelector('svg')?.outerHTML ?? '',
				headerRect: pick(header),
				navRect: pick(header?.querySelector('nav')),
				fraseExiste: Boolean(frase),
				fraseVisivel: Boolean(
					frase &&
						getComputedStyle(frase).display !== 'none' &&
						getComputedStyle(frase).visibility !== 'hidden' &&
						parseFloat(getComputedStyle(frase).opacity) >= 0.99,
				),
				fraseRect: pick(frase?.querySelector('p') ?? frase),
				barraMovelVisivel: Boolean(barra && !barra.hidden && getComputedStyle(barra).display !== 'none'),
				barraMovelRect: barra && !barra.hidden ? pick(barra) : null,
				temEnOuEmBreve: /\bEN\b|em breve/i.test(textoHeader),
				vitrinesBboxes: vitrines.map((o) => ({ id: o.id, bbox: o.bboxTela })),
			};
		});
		if (infoParado.fraseExiste) temFraseNoBuild = true;

		const ref = refLogoPos[vp.id] ?? null;
		const maxDeltaLogoPx = ref
			? Number(
					Math.max(
						Math.abs(infoParado.link.x - ref.link.x),
						Math.abs(infoParado.link.y - ref.link.y),
						Math.abs(infoParado.alvo.x - ref.alvo.x),
						Math.abs(infoParado.alvo.y - ref.alvo.y),
						Math.abs(infoParado.nome.x - ref.nome.x),
						Math.abs(infoParado.nome.y - ref.nome.y),
					).toFixed(3),
				)
			: 0;
		const svgIdentico = ref ? infoParado.svgHtml === ref.svgHtml : true;

		let sobreposicaoVitrinesPx2 = 0;
		for (const o of infoParado.vitrinesBboxes) {
			if (infoParado.navRect) sobreposicaoVitrinesPx2 += areaIntersecao(infoParado.navRect, o.bbox);
			if (infoParado.fraseVisivel && infoParado.fraseRect) {
				sobreposicaoVitrinesPx2 += areaIntersecao(infoParado.fraseRect, o.bbox);
			}
		}
		const sobreposicaoBarraMovelFrasePx2 =
			infoParado.fraseVisivel && infoParado.barraMovelVisivel
				? areaIntersecao(infoParado.fraseRect, infoParado.barraMovelRect)
				: 0;

		let piorContrasteParado = META_CONTRASTE_MIN;
		let semFundoNemSombraParado = true;
		let piorContrasteDescida = META_CONTRASTE_MIN;
		let descidaSemFundoOk = true;
		let menu844CobreObrasPx2 = 0;
		let overflowXMenu = false;

		if (!vp.extraR3) {
			// Contraste 7:1 no pixel real (parado)
			await page.evaluate(() => {
				const h = document.querySelector('header');
				const f = document.querySelector('[data-frase-inicial]');
				const n = document.querySelector('[data-quarto-nav]');
				if (h) h.style.visibility = 'hidden';
				if (f) f.style.visibility = 'hidden';
				if (n) n.style.visibility = 'hidden';
			});
			await aguardar2Raf(page);
			const rawSemParado = await decodificarRawRgba(await page.screenshot());
			await page.evaluate(() => {
				const h = document.querySelector('header');
				const f = document.querySelector('[data-frase-inicial]');
				const n = document.querySelector('[data-quarto-nav]');
				if (h) h.style.removeProperty('visibility');
				if (f) f.style.removeProperty('visibility');
				if (n) n.style.removeProperty('visibility');
			});
			await aguardar2Raf(page);

			const cObrasTexto = await medirContrasteElementoPixelsReais(page, '[data-menu-obras-gatilho] span', rawSemParado, vp.dpr);
			const cObrasIcone = await medirContrasteElementoPixelsReais(page, '[data-menu-obras-gatilho] svg', rawSemParado, vp.dpr);
			const cContato = await medirContrasteElementoPixelsReais(page, '[data-navbar-contato]', rawSemParado, vp.dpr);
			const cFrase = infoParado.fraseVisivel
				? await medirContrasteElementoPixelsReais(page, '[data-frase-inicial] p', rawSemParado, vp.dpr)
				: null;

			const medidasParado = [cObrasTexto, cObrasIcone, cContato, ...(cFrase ? [cFrase] : [])].filter((m) => m.visivel);
			piorContrasteParado = Math.min(...medidasParado.map((m) => m.piorContraste));
			semFundoNemSombraParado = medidasParado.every((m) => m.semFundoNemSombra);

			// Captura 2/4: menu ABERTO + verificação 844×390 (item d: sem cobrir TraceFarm e Clipes)
			await page.click('[data-menu-obras-gatilho]');
			await page.waitForTimeout(220);
			await aguardar2Raf(page);
			await page.screenshot({ path: path.join(outIdeiasDir, `menu-aberto-${vp.id}.png`) });
			const menuAbertoInfo = await page.evaluate(() => {
				const painel = document.querySelector('[data-menu-obras-painel]');
				const r = painel?.getBoundingClientRect();
				const painelRect = r ? { minX: r.left, maxX: r.right, minY: r.top, maxY: r.bottom, w: r.width, h: r.height } : null;
				const vitrines = window.__wrVitrines?.medirChegada()?.obras ?? [];
				const tf = vitrines.find((o) => o.id === 'tracefarm')?.bboxTela ?? null;
				const cl = vitrines.find((o) => o.id === 'clipes')?.bboxTela ?? null;
				return {
					painelRect,
					tf,
					cl,
					overflowX: document.documentElement.scrollWidth > window.innerWidth,
				};
			});
			overflowXMenu = menuAbertoInfo.overflowX;
			menu844CobreObrasPx2 =
				vp.id === '844x390-dpr3'
					? areaIntersecao(menuAbertoInfo.painelRect, menuAbertoInfo.tf) +
						areaIntersecao(menuAbertoInfo.painelRect, menuAbertoInfo.cl)
					: 0;
			await page.keyboard.press('Escape');
			await aguardar2Raf(page);

			// Captura 3/4: porta no tamanho atual (hover ou foco para 4 tamanhos)
			const alvosVp = await page.evaluate(() => window.__wrPorta?.medirAlvos() ?? null);
			if (alvosVp?.porta?.visivel) {
				if (!vp.hasTouch) {
					await page.mouse.move(alvosVp.porta.centroX, alvosVp.porta.centroY);
				} else {
					await page.evaluate(() => document.querySelector('[data-porta-contato-link]')?.focus());
				}
				await page.waitForTimeout(380);
				await aguardar2Raf(page);
				await page.screenshot({ path: path.join(outIdeiasDir, `porta-${vp.id}.png`) });
				if (!vp.hasTouch) {
					await page.mouse.move(10, Math.min(vp.height - 10, 880));
				} else {
					await page.evaluate(() => document.querySelector('[data-porta-contato-link]')?.blur());
				}
				await page.waitForTimeout(320);
			}
		}

		// Captura e medição das 4 OBRAS APROXIMADAS via Q4 real em TODOS os 6 tamanhos (item 1 R3)
		// Recarrega limpo para testar que a aproximação em si (sem gesto prévio no menu) oculta a frase!
		await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page, true);
		const porObraAprox = {};
		for (const obraSpec of OBRAS_ESPERADAS) {
			await page.evaluate((id) => window.__wrNavegacao?.aproximarObra(id, true), obraSpec.id);
			await page.waitForTimeout(320);
			await aguardar2Raf(page);
			if (vp.id === '390x844-dpr3') {
				await page.screenshot({ path: path.join(outIdeiasDir, `obra-aproximada-${obraSpec.id}-390x844.png`) });
			}
			if (!vp.extraR3 && obraSpec.id === 'tracefarm') {
				await page.screenshot({ path: path.join(outIdeiasDir, `obra-aproximada-${vp.id}.png`) });
			}

			const obraInfo = await page.evaluate((id) => {
				const btn = document.querySelector('[data-nav-voltar]');
				const header = document.querySelector('header');
				const logoA = header?.querySelector('a');
				const nav = header?.querySelector('nav');
				const obrasBtn = header?.querySelector('[data-menu-obras-gatilho]');
				const contatoA = header?.querySelector('[data-navbar-contato]');
				const barra = document.querySelector('[data-nav-barra-movel]');
				const frase = document.querySelector('[data-frase-inicial]');
				const pick = (el) => {
					if (!el) return null;
					const r = el.getBoundingClientRect();
					if (r.width === 0 && r.height === 0) return null;
					return { minX: r.left, maxX: r.right, minY: r.top, maxY: r.bottom, w: r.width, h: r.height, x: r.x, y: r.y };
				};
				const rb = pick(btn);
				const cx = rb ? rb.minX + rb.w * 0.5 : -1;
				const cy = rb ? rb.minY + rb.h * 0.5 : -1;
				const hit = rb ? document.elementFromPoint(cx, cy) : null;
				const clicavel = Boolean(btn && hit && (hit === btn || btn.contains(hit)));
				const cs = btn ? getComputedStyle(btn) : null;
				const csF = frase ? getComputedStyle(frase) : null;
				const fraseVisivel = Boolean(
					frase &&
						csF &&
						csF.display !== 'none' &&
						csF.visibility !== 'hidden' &&
						parseFloat(csF.opacity) > 0.01,
				);
				const obraMed = window.__wrVitrines?.medirChegada()?.obras?.find((o) => o.id === id) ?? null;
				const detalhado = window.__wrPorta?.medirPecaEPlaqueta?.(id) ?? null;
				const pontosOpacosSobVoltar =
					rb && obraMed?.pontosAmostraTela
						? obraMed.pontosAmostraTela.filter(
								([px, py]) => px >= rb.minX && px <= rb.maxX && py >= rb.minY && py <= rb.maxY,
							).length
						: 0;
				return {
					visivel: Boolean(
						btn &&
							btn.dataset.visivel === '1' &&
							cs &&
							cs.visibility !== 'hidden' &&
							parseFloat(cs.opacity) >= 0.99,
					),
					clicavel,
					hitTag: hit ? `${hit.tagName}${hit.getAttribute('data-nav-voltar') !== null ? '[voltar]' : ''}` : null,
					voltarRect: rb,
					headerRect: pick(header),
					logoRect: pick(logoA),
					navRect: pick(nav),
					obrasRect: pick(obrasBtn),
					contatoRect: pick(contatoA),
					barraRect: barra && !barra.hidden ? pick(barra) : null,
					fraseVisivel,
					vitrineRect: obraMed?.bboxTela ?? null,
					pecaRect: detalhado?.bboxPeca ?? null,
					plaquetaRect: detalhado?.bboxPlaqueta ?? null,
					baseRect: detalhado?.bboxBase ?? null,
					pontosOpacosSobVoltar,
				};
			}, obraSpec.id);

			const ovHeader =
				areaIntersecao(obraInfo.voltarRect, obraInfo.headerRect) +
				areaIntersecao(obraInfo.voltarRect, obraInfo.navRect) +
				areaIntersecao(obraInfo.voltarRect, obraInfo.obrasRect) +
				areaIntersecao(obraInfo.voltarRect, obraInfo.contatoRect) +
				areaIntersecao(obraInfo.voltarRect, obraInfo.logoRect);
			const ovBarra = areaIntersecao(obraInfo.voltarRect, obraInfo.barraRect);
			const ovVitrine = areaIntersecao(obraInfo.voltarRect, obraInfo.vitrineRect);
			const ovPeca = obraInfo.pecaRect ? areaIntersecao(obraInfo.voltarRect, obraInfo.pecaRect) : null;
			const ovPlaqueta = obraInfo.plaquetaRect ? areaIntersecao(obraInfo.voltarRect, obraInfo.plaquetaRect) : null;
			const ovBase = obraInfo.baseRect ? areaIntersecao(obraInfo.voltarRect, obraInfo.baseRect) : null;
			const semPecaNemPlaqueta =
				ovPeca !== null && ovPlaqueta !== null && ovBase !== null
					? ovPeca === 0 && ovPlaqueta === 0 && ovBase === 0
					: obraInfo.pontosOpacosSobVoltar === 0 && ovVitrine === 0;
			// Em 320x568 encostar só no vidro vazio é aceitável se não houver espaço; nos outros 5 tamanhos exige 0 px² na vitrine inteira
			const vitrineLivreOk = vp.id === '320x568' ? semPecaNemPlaqueta : ovVitrine === 0 && semPecaNemPlaqueta;
			const okObra =
				obraInfo.visivel &&
				obraInfo.clicavel &&
				obraInfo.voltarRect.w >= 44 &&
				obraInfo.voltarRect.h >= 44 &&
				ovHeader === 0 &&
				ovBarra === 0 &&
				!obraInfo.fraseVisivel &&
				vitrineLivreOk;

			porObraAprox[obraSpec.id] = {
				ok: okObra,
				visivel: obraInfo.visivel,
				clicavel: obraInfo.clicavel,
				hitTag: obraInfo.hitTag,
				fraseVisivel: obraInfo.fraseVisivel,
				ovHeader,
				ovBarra,
				ovVitrine,
				ovPeca,
				ovPlaqueta,
				ovBase,
				pontosOpacosSobVoltar: obraInfo.pontosOpacosSobVoltar,
			};
		}

		const voltarOk = Object.values(porObraAprox).every((o) => o.ok);
		const voltarDetalhes = porObraAprox;

		if (!vp.extraR3) {
			// Contraste 7:1 durante a DESCIDA (t = 1,14 .. 1,74 s)
			await page.goto(`${URL_BASE}/?quarto=entrada&t=0`, { waitUntil: 'load' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
			piorContrasteDescida = Infinity;
			descidaSemFundoOk = true;
			for (const tQ of TEMPOS_DESCIDA_CONTRASTE) {
				await page.evaluate((t) => window.__wrQuarto?.seek(t), tQ);
				await aguardar2Raf(page);
				const opPrev = await page.evaluate(() => {
					const h = document.querySelector('header');
					const prev = h?.style.opacity ?? '';
					if (h) h.style.opacity = '0';
					return prev;
				});
				await aguardar2Raf(page);
				const rawSemD = await decodificarRawRgba(
					await page.screenshot({ clip: { x: 0, y: 0, width: vp.width, height: 72 } }),
				);
				await page.evaluate((prev) => {
					const h = document.querySelector('header');
					if (h) {
						if (prev) h.style.opacity = prev;
						else h.style.removeProperty('opacity');
					}
				}, opPrev);
				await aguardar2Raf(page);

				for (const sel of ['[data-menu-obras-gatilho] span', '[data-menu-obras-gatilho] svg', '[data-navbar-contato]']) {
					const m = await medirContrasteElementoPixelsReais(page, sel, rawSemD, vp.dpr);
					if (m.visivel) {
						if (m.piorContraste < piorContrasteDescida) piorContrasteDescida = m.piorContraste;
						if (!m.semFundoNemSombra) descidaSemFundoOk = false;
					}
				}
			}
		}
		await ctx.close();

		const okVp =
			infoParado.navAtiva &&
			infoParado.cls === 0 &&
			maxDeltaLogoPx === 0 &&
			svgIdentico &&
			infoParado.headerBg === 'rgba(0, 0, 0, 0)' &&
			infoParado.headerBorder === 'rgba(0, 0, 0, 0)' &&
			infoParado.headerShadow === 'none' &&
			!infoParado.temEnOuEmBreve &&
			sobreposicaoVitrinesPx2 === 0 &&
			sobreposicaoBarraMovelFrasePx2 === 0 &&
			voltarOk &&
			menu844CobreObrasPx2 === 0 &&
			!overflowXMenu &&
			piorContrasteParado >= META_CONTRASTE_MIN &&
			semFundoNemSombraParado &&
			piorContrasteDescida >= META_CONTRASTE_MIN &&
			descidaSemFundoOk;

		const resumoObras = OBRAS_ESPERADAS.map(
			(o) => `${o.id}:${porObraAprox[o.id].ovVitrine}${porObraAprox[o.id].fraseVisivel ? '!F' : ''}`,
		).join(',');
		porViewport[vp.id] = {
			ok: okVp,
			navAtiva: infoParado.navAtiva,
			cls: infoParado.cls,
			maxDeltaLogoPx,
			svgIdentico,
			temEnOuEmBreve: infoParado.temEnOuEmBreve,
			sobreposicaoVitrinesPx2,
			sobreposicaoBarraMovelFrasePx2,
			voltarOk,
			voltarDetalhes,
			menu844CobreObrasPx2,
			piorContrasteParado,
			piorContrasteDescida: Number.isFinite(piorContrasteDescida) ? Number(piorContrasteDescida.toFixed(2)) : 0,
			fraseVisivelParado: infoParado.fraseVisivel,
		};
		console.log(
			`  ${vp.id}: ${okVp ? 'PASS' : 'FAIL'} · deltaLogo=${maxDeltaLogoPx}px · CLS=${infoParado.cls} · fraseVsBarra=${sobreposicaoBarraMovelFrasePx2}px² · fraseVsVit=${sobreposicaoVitrinesPx2}px² · voltar4Obras=${voltarOk} [${resumoObras}] · contraste=${piorContrasteParado}/${porViewport[vp.id].piorContrasteDescida}:1`,
		);
	}
	resultados.headerContrasteEPosicao = {
		ok: Object.values(porViewport).every((v) => v.ok),
		porViewport,
	};

	// =========================================================================
	// 4. MENU DE OBRAS (4 OBRAS, 1 CLIQUE SPA, MARCADOR VIVO + ESTILO ARIA-CURRENT, SEM JS)
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 4/8 Menu de Obras (SPA, marcador vivo + estilo aria-current, sem JS — item d)...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'menu-obras-spa');
		await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page, true);

		const itensMenu = await page.evaluate(() => {
			window.__canvasQ6 = document.querySelector('[data-palco]');
			return Array.from(document.querySelectorAll('[data-menu-obras-lista] a[data-menu-obra]')).map((a) => ({
				id: a.getAttribute('data-menu-obra'),
				nome: a.querySelector('span span')?.textContent?.trim() ?? '',
				href: a.getAttribute('href'),
			}));
		});
		const quatroObrasOk =
			itensMenu.length === OBRAS_ESPERADAS.length &&
			OBRAS_ESPERADAS.every((esp, i) => itensMenu[i].id === esp.id && itensMenu[i].nome === esp.nome && itensMenu[i].href === esp.url);

		// 1 clique SPA para TraceFarm
		await page.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(page);
		await page.click('[data-menu-obra="tracefarm"]');
		await aguardarNavegacaoFim(page, '/obras/tracefarm/');
		await aguardar2Raf(page);

		// Abre menu em /obras/tracefarm/ para verificar marcador vivo ('●') e estilo distinto de aria-current="page"
		await page.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(page);
		await page.screenshot({ path: path.join(outIdeiasDir, 'exposicao-1440x900.png') });

		const aposCliqueObra = await page.evaluate(() => {
			const hdr = document.querySelector('header');
			const csH = hdr ? getComputedStyle(hdr) : null;
			const stats = window.__wrRotas?.obterEstatisticasPalco();
			const tel = window.__wrRotas?.obterTelemetria();
			const linkTf = document.querySelector('[data-menu-obra="tracefarm"]');
			const linkPde = document.querySelector('[data-menu-obra="pde"]');
			const indTf = linkTf?.querySelector('.wr-menu-ind')?.textContent?.trim() ?? '';
			const indPde = linkPde?.querySelector('.wr-menu-ind')?.textContent?.trim() ?? '';
			const csTf = linkTf ? getComputedStyle(linkTf) : null;
			const csPde = linkPde ? getComputedStyle(linkPde) : null;
			const estiloDistinto = Boolean(
				csTf &&
					csPde &&
					(csTf.backgroundColor !== csPde.backgroundColor ||
						csTf.boxShadow !== csPde.boxShadow ||
						csTf.borderLeftColor !== csPde.borderLeftColor ||
						csTf.borderLeftWidth !== csPde.borderLeftWidth),
			);
			return {
				path: window.location.pathname,
				mesmoCanvas: window.__canvasQ6 === document.querySelector('[data-palco]'),
				contextoId: stats?.contextoId ?? 0,
				splashExecucoes: tel?.splash?.execucoesNaPagina ?? -1,
				origemMenu: document.documentElement.dataset.wrOrigemNavegacao ?? '',
				headerSolido: csH?.backgroundColor === 'rgb(250, 250, 248)' && csH?.borderBottomColor === 'rgb(235, 234, 230)',
				ariaCurrentTf: linkTf?.getAttribute('aria-current'),
				indTf,
				indPde,
				estiloDistinto,
			};
		});

		// Troca viva para PDE -> TraceFarm volta a '→' e PDE ganha '●' + aria-current="page"
		await page.click('[data-menu-obra="pde"]');
		await aguardarNavegacaoFim(page, '/obras/pde/');
		await aguardar2Raf(page);
		const aposTrocaPde = await page.evaluate(() => {
			const tf = document.querySelector('[data-menu-obra="tracefarm"]');
			const pde = document.querySelector('[data-menu-obra="pde"]');
			return {
				path: window.location.pathname,
				menuFechado: !document.querySelector('[data-menu-obras]')?.hasAttribute('open'),
				ariaCurrentTf: tf?.getAttribute('aria-current'),
				indTf: tf?.querySelector('.wr-menu-ind')?.textContent?.trim() ?? '',
				ariaCurrentPde: pde?.getAttribute('aria-current'),
				indPde: pde?.querySelector('.wr-menu-ind')?.textContent?.trim() ?? '',
			};
		});

		// Clica em Contato -> /contato/
		await page.click('[data-navbar-contato]');
		await aguardarNavegacaoFim(page, '/contato/');
		await aguardar2Raf(page);
		await page.screenshot({ path: path.join(outIdeiasDir, 'contato-1440x900.png') });
		const infoContato = await page.evaluate(() => {
			const menuContato = document.querySelector('[data-menu-contato]');
			return {
				path: window.location.pathname,
				h1: document.querySelector('main h1')?.textContent?.trim() ?? '',
				temFormOuInput: document.querySelectorAll('main form, main input, main textarea').length > 0,
				temVoltar: Boolean(document.querySelector('main a[data-voltar-quarto]')),
				ariaCurrentContato: document.querySelector('[data-navbar-contato]')?.getAttribute('aria-current'),
				ariaCurrentMenuContato: menuContato?.getAttribute('aria-current'),
				indMenuContato: menuContato?.querySelector('.wr-menu-ind')?.textContent?.trim() ?? '',
				nenhumaObraAtual: document.querySelectorAll('[data-menu-obra][aria-current="page"]').length === 0,
				mesmoCanvas: window.__canvasQ6 === document.querySelector('[data-palco]'),
				splashExecucoes: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? -1,
			};
		});

		await page.click('main a[data-voltar-quarto]');
		await aguardarNavegacaoFim(page, '/');
		const voltouOk = await page.evaluate(() => ({
			path: window.location.pathname,
			quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
			splashExecucoes: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? -1,
		}));
		await ctx.close();

		// Sem JS: <details> + <a href> (desktop e mobile 390x844 — botão Fechar deve fechar nativamente ou não aparecer)
		const ctxNoJs = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
		const pNoJs = await ctxNoJs.newPage();
		await pNoJs.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await pNoJs.click('[data-menu-obras-gatilho]');
		await pNoJs.click('[data-menu-obra="pde"]');
		const noJsObraOk = new URL(pNoJs.url()).pathname === '/obras/pde/';
		await pNoJs.click('[data-navbar-contato]');
		const noJsContatoOk = new URL(pNoJs.url()).pathname === '/contato/';
		await ctxNoJs.close();

		const ctxNoJsMob = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
			javaScriptEnabled: false,
		});
		const pNoJsMob = await ctxNoJsMob.newPage();
		await pNoJsMob.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await pNoJsMob.click('[data-menu-obras-gatilho]');
		const noJsFecharEstado = await pNoJsMob.evaluate(() => {
			const btn = document.querySelector('[data-menu-obras-fechar]');
			if (!btn) return { existe: false, visivel: false };
			const cs = getComputedStyle(btn);
			const r = btn.getBoundingClientRect();
			const visivel = !btn.hasAttribute('hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
			return { existe: true, visivel };
		});
		let noJsFecharOk = !noJsFecharEstado.visivel;
		if (noJsFecharEstado.visivel) {
			await pNoJsMob.click('[data-menu-obras-fechar]');
			const aindaAberto = await pNoJsMob.evaluate(() => Boolean(document.querySelector('[data-menu-obras]')?.hasAttribute('open')));
			noJsFecharOk = !aindaAberto;
		}
		await ctxNoJsMob.close();

		// Com JS em 390x844: botão Fechar aparece quando navbar.js liga e fecha o menu devolvendo foco ao gatilho
		const ctxJsMob = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const pJsMob = await ctxJsMob.newPage();
		anexarConsole(pJsMob, 'menu-fechar-js-mob');
		await pJsMob.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(pJsMob, true);
		await pJsMob.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(pJsMob);
		const jsFecharVisivel = await pJsMob.evaluate(() => {
			const btn = document.querySelector('[data-menu-obras-fechar]');
			if (!btn) return false;
			const cs = getComputedStyle(btn);
			const r = btn.getBoundingClientRect();
			return !btn.hasAttribute('hidden') && cs.display !== 'none' && r.width >= 44 && r.height >= 44;
		});
		let jsFecharOk = false;
		if (jsFecharVisivel) {
			await pJsMob.click('[data-menu-obras-fechar]');
			await aguardar2Raf(pJsMob);
			jsFecharOk = await pJsMob.evaluate(
				() =>
					!document.querySelector('[data-menu-obras]')?.hasAttribute('open') &&
					Boolean(document.activeElement?.hasAttribute('data-menu-obras-gatilho')),
			);
		}
		await ctxJsMob.close();

		resultados.menuDeObras = {
			ok:
				quatroObrasOk &&
				aposCliqueObra.path === '/obras/tracefarm/' &&
				aposCliqueObra.mesmoCanvas &&
				aposCliqueObra.contextoId === 1 &&
				aposCliqueObra.splashExecucoes === 1 &&
				aposCliqueObra.origemMenu === 'menu-obras' &&
				aposCliqueObra.headerSolido &&
				aposCliqueObra.ariaCurrentTf === 'page' &&
				aposCliqueObra.indTf === '●' &&
				aposCliqueObra.indPde === '→' &&
				aposCliqueObra.estiloDistinto &&
				aposTrocaPde.path === '/obras/pde/' &&
				aposTrocaPde.menuFechado &&
				aposTrocaPde.ariaCurrentTf === null &&
				aposTrocaPde.indTf === '→' &&
				aposTrocaPde.ariaCurrentPde === 'page' &&
				aposTrocaPde.indPde === '●' &&
				infoContato.path === '/contato/' &&
				infoContato.h1 === 'Contato' &&
				!infoContato.temFormOuInput &&
				infoContato.temVoltar &&
				infoContato.ariaCurrentContato === 'page' &&
				infoContato.ariaCurrentMenuContato === 'page' &&
				infoContato.indMenuContato === '●' &&
				infoContato.nenhumaObraAtual &&
				infoContato.mesmoCanvas &&
				infoContato.splashExecucoes === 1 &&
				voltouOk.path === '/' &&
				voltouOk.quartoAtivo &&
				voltouOk.splashExecucoes === 1 &&
				noJsObraOk &&
				noJsContatoOk &&
				noJsFecharOk &&
				jsFecharOk,
			quatroObrasOk,
			aposCliqueObra,
			aposTrocaPde,
			infoContato,
			voltouOk,
			noJsObraOk,
			noJsContatoOk,
			noJsFecharEstado,
			noJsFecharOk,
			jsFecharOk,
		};
		console.log(
			`  Menu de Obras: ${resultados.menuDeObras.ok ? 'PASS' : 'FAIL'} · marcadorSpa=${aposCliqueObra.indTf}/${aposTrocaPde.indPde} · estiloAtual=${aposCliqueObra.estiloDistinto} · ctxId=${aposCliqueObra.contextoId} · noJS=${noJsObraOk && noJsContatoOk && noJsFecharOk} · fecharMob=${jsFecharOk}`,
		);
	}

	// =========================================================================
	// 5. TECLADO COM Q4 VIVA (ITEM b), DISCLOSURE SEM FOCUS TRAP E LAYOUT 320 PX (ITEM d)
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 5/8 Teclado isolado da Q4 (item b), disclosure sem foco preso e 320px (item d)...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'a11y-desk');
		await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page, true);

		// Verifica ausência de role="region" incompatível no painel
		const painelRole = await page.evaluate(() => document.querySelector('[data-menu-obras-painel]')?.getAttribute('role') ?? null);

		// Tab percorre Logo -> Obras
		await page.keyboard.press('Tab');
		const tab1 = await page.evaluate(() => ({
			href: document.activeElement?.getAttribute('href'),
			focusVis: document.activeElement?.matches(':focus-visible') ?? false,
		}));
		await page.keyboard.press('Tab');
		const tab2 = await page.evaluate(() => ({
			isTrigger: document.activeElement?.hasAttribute('data-menu-obras-gatilho') ?? false,
			ariaExpanded: document.activeElement?.getAttribute('aria-expanded'),
			focusVis: document.activeElement?.matches(':focus-visible') ?? false,
		}));

		// Abre com ArrowDown -> Q4 NÃO pode aproximar nem viajar!
		await page.keyboard.press('ArrowDown');
		await page.waitForTimeout(180);
		const aposArrowDownGatilho = await page.evaluate(() => ({
			ariaExpanded: document.querySelector('[data-menu-obras-gatilho]')?.getAttribute('aria-expanded'),
			focoId: document.activeElement?.getAttribute('data-menu-obra'),
			q4: window.__wrNavegacao?.obterEstado(),
		}));

		// Com menu aberto: ArrowDown, ArrowUp, ArrowRight, ArrowLeft, End -> nada chega à Q4!
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowLeft');
		await page.keyboard.press('End');
		await page.waitForTimeout(180);
		const aposSetasNoMenu = await page.evaluate(() => ({
			focoId: document.activeElement?.getAttribute('data-menu-obra'),
			q4: window.__wrNavegacao?.obterEstado(),
		}));

		// Disclosure coerente (SEM foco preso): Tab após o último item sai do painel para Contato e fecha o menu!
		await page.keyboard.press('Tab');
		await aguardar2Raf(page);
		const aposTabSaiDoMenu = await page.evaluate(() => ({
			isContato: document.activeElement?.hasAttribute('data-navbar-contato') ?? false,
			menuFechado: !document.querySelector('[data-menu-obras]')?.hasAttribute('open'),
			ariaExpanded: document.querySelector('[data-menu-obras-gatilho]')?.getAttribute('aria-expanded'),
		}));

		// Shift+Tab volta para Obras; Enter abre menu SEM disparar Q4!
		await page.keyboard.press('Shift+Tab');
		await page.keyboard.press('Enter');
		await page.waitForTimeout(180);
		const aposEnterGatilho = await page.evaluate(() => ({
			aberto: Boolean(document.querySelector('[data-menu-obras]')?.hasAttribute('open')),
			focoId: document.activeElement?.getAttribute('data-menu-obra'),
			q4: window.__wrNavegacao?.obterEstado(),
		}));

		// Esc fecha menu e devolve foco ao gatilho
		await page.keyboard.press('Escape');
		await aguardar2Raf(page);
		const aposEscQuarto = await page.evaluate(() => ({
			aberto: Boolean(document.querySelector('[data-menu-obras]')?.hasAttribute('open')),
			ariaExpanded: document.querySelector('[data-menu-obras-gatilho]')?.getAttribute('aria-expanded'),
			focoNoGatilho: document.activeElement?.hasAttribute('data-menu-obras-gatilho') ?? false,
		}));

		// Com Obra APROXIMADA na Q4 + menu ABERTO:
		// Setas não trocam Obra na Q4; 1º Esc fecha só o menu (mantém Obra); 2º Esc sobe um nível na Q4!
		await page.evaluate(() => window.__wrNavegacao?.aproximarObra('tracefarm', true));
		await aguardar2Raf(page);
		await page.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(page);
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowUp');
		await page.waitForTimeout(180);
		const obraComMenuAberto = await page.evaluate(() => ({
			menuAberto: Boolean(document.querySelector('[data-menu-obras]')?.hasAttribute('open')),
			q4: window.__wrNavegacao?.obterEstado(),
		}));
		await page.keyboard.press('Escape');
		await page.waitForTimeout(220);
		const aposEsc1NaObra = await page.evaluate(() => ({
			menuFechado: !document.querySelector('[data-menu-obras]')?.hasAttribute('open'),
			focoNoGatilho: document.activeElement?.hasAttribute('data-menu-obras-gatilho') ?? false,
			q4: window.__wrNavegacao?.obterEstado(),
		}));
		await page.keyboard.press('Escape');
		await page.waitForFunction(() => window.__wrNavegacao?.obterEstado()?.nivel === 'quarto', undefined, { timeout: 5000 }).catch(() => {});
		const aposEsc2NaObra = await page.evaluate(() => window.__wrNavegacao?.obterEstado());

		// Na Exposição, Esc com menu aberto fecha o menu sem sair da página
		await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		await aguardar2Raf(page);
		await page.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(page);
		await page.keyboard.press('Escape');
		await page.waitForTimeout(220);
		const escNaExposicaoFicouNaPagina = await page.evaluate(() => ({
			path: window.location.pathname,
			menuFechado: !document.querySelector('[data-menu-obras]')?.hasAttribute('open'),
			focoNoGatilho: document.activeElement?.hasAttribute('data-menu-obras-gatilho') ?? false,
		}));

		// Zoom 200% (720×450) e 320×568 (reflow extremo + Contato horizontal, NÃO empilhado!)
		await page.setViewportSize({ width: 720, height: 450 });
		await aguardar2Raf(page);
		const zoom720 = await page.evaluate(() => ({
			scrollW: document.documentElement.scrollWidth,
			innerW: window.innerWidth,
		}));
		await page.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(page);
		const zoom720Aberto = await page.evaluate(() => ({
			scrollW: document.documentElement.scrollWidth,
			innerW: window.innerWidth,
		}));
		await page.setViewportSize({ width: 320, height: 568 });
		await aguardar2Raf(page);
		const zoom320Aberto = await page.evaluate(() => {
			const c = document.querySelector('[data-menu-contato]');
			const spans = c ? Array.from(c.querySelectorAll('span')).filter((s) => s.children.length === 0) : [];
			const rTxt = spans[0]?.getBoundingClientRect() ?? null;
			const rInd = spans[spans.length - 1]?.getBoundingClientRect() ?? null;
			return {
				scrollW: document.documentElement.scrollWidth,
				innerW: window.innerWidth,
				contatoHorizontal: Boolean(
					rTxt && rInd && spans.length >= 2 && Math.abs(rTxt.top - rInd.top) <= 6 && rInd.left > rTxt.right,
				),
				rTxt: rTxt ? { l: Math.round(rTxt.left), t: Math.round(rTxt.top), r: Math.round(rTxt.right) } : null,
				rInd: rInd ? { l: Math.round(rInd.left), t: Math.round(rInd.top), r: Math.round(rInd.right) } : null,
			};
		});
		await ctx.close();

		// Alvos >= 44×44 px no celular (390×844)
		const ctxMob = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const pMob = await ctxMob.newPage();
		anexarConsole(pMob, 'a11y-mob');
		await pMob.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await pMob.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
		await aguardar2Raf(pMob);
		const alvosFechado = await pMob.evaluate(() =>
			[document.querySelector('[data-menu-obras-gatilho]'), document.querySelector('[data-navbar-contato]')]
				.filter(Boolean)
				.map((el) => {
					const r = el.getBoundingClientRect();
					return { texto: el.textContent?.trim(), w: Math.round(r.width), h: Math.round(r.height) };
				}),
		);
		await pMob.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(pMob);
		const alvosAberto = await pMob.evaluate(() =>
			Array.from(document.querySelectorAll('#wr-menu-obras-painel a, #wr-menu-obras-painel button'))
				.filter((el) => {
					const r = el.getBoundingClientRect();
					return r.width > 0 && r.height > 0;
				})
				.map((el) => {
					const r = el.getBoundingClientRect();
					return { texto: el.textContent?.trim().slice(0, 24), w: Math.round(r.width), h: Math.round(r.height) };
				}),
		);
		await ctxMob.close();

		// Movimento reduzido
		const ctxRed = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
		const pRed = await ctxRed.newPage();
		anexarConsole(pRed, 'a11y-reduzido');
		await pRed.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await aguardarQuartoPronto(pRed, true);
		const reduzidoOk = await pRed.evaluate(() => {
			const f = document.querySelector('[data-frase-inicial]');
			return {
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				fraseOk: !f || parseFloat(getComputedStyle(f).opacity) >= 0.99,
			};
		});
		await ctxRed.close();

		const alvosTodos = [...alvosFechado, ...alvosAberto];
		const alvos44Ok = alvosTodos.length >= 6 && alvosTodos.every((a) => a.w >= 44 && a.h >= 44);
		const zoomOk =
			zoom720.scrollW <= zoom720.innerW &&
			zoom720Aberto.scrollW <= zoom720Aberto.innerW &&
			zoom320Aberto.scrollW <= zoom320Aberto.innerW &&
			zoom320Aberto.contatoHorizontal;
		const q4Isolado =
			aposArrowDownGatilho.q4?.nivel === 'quarto' &&
			aposArrowDownGatilho.q4?.obraAtual === null &&
			!aposArrowDownGatilho.q4?.emViagem &&
			aposSetasNoMenu.q4?.nivel === 'quarto' &&
			aposSetasNoMenu.q4?.obraAtual === null &&
			!aposSetasNoMenu.q4?.emViagem &&
			aposEnterGatilho.q4?.nivel === 'quarto' &&
			aposEnterGatilho.q4?.obraAtual === null &&
			!aposEnterGatilho.q4?.emViagem &&
			obraComMenuAberto.q4?.nivel === 'obra' &&
			obraComMenuAberto.q4?.obraAtual === 'tracefarm' &&
			aposEsc1NaObra.menuFechado &&
			aposEsc1NaObra.focoNoGatilho &&
			aposEsc1NaObra.q4?.nivel === 'obra' &&
			aposEsc1NaObra.q4?.obraAtual === 'tracefarm' &&
			aposEsc2NaObra?.nivel === 'quarto';
		const disclosureCoerente =
			painelRole !== 'region' &&
			aposTabSaiDoMenu.isContato &&
			aposTabSaiDoMenu.menuFechado &&
			aposTabSaiDoMenu.ariaExpanded === 'false';
		const tecladoOk =
			tab1.href === '/' &&
			tab1.focusVis &&
			tab2.isTrigger &&
			tab2.ariaExpanded === 'false' &&
			tab2.focusVis &&
			aposArrowDownGatilho.ariaExpanded === 'true' &&
			aposArrowDownGatilho.focoId === 'tracefarm' &&
			aposSetasNoMenu.focoId === 'setac2' &&
			aposEnterGatilho.aberto &&
			aposEnterGatilho.focoId === 'tracefarm' &&
			!aposEscQuarto.aberto &&
			aposEscQuarto.focoNoGatilho &&
			q4Isolado &&
			disclosureCoerente &&
			escNaExposicaoFicouNaPagina.path === '/obras/tracefarm/' &&
			escNaExposicaoFicouNaPagina.menuFechado &&
			escNaExposicaoFicouNaPagina.focoNoGatilho;

		resultados.acessibilidade = {
			ok: tecladoOk && alvos44Ok && zoomOk && reduzidoOk.quartoAtivo && reduzidoOk.fraseOk,
			tecladoOk,
			q4Isolado,
			disclosureCoerente,
			painelRole,
			alvos44Ok,
			zoomOk,
			zoom320Aberto,
			aposEsc1NaObra,
			aposEsc2Nivel: aposEsc2NaObra?.nivel ?? null,
			reduzidoOk,
		};
		console.log(
			`  acessibilidade: ${resultados.acessibilidade.ok ? 'PASS' : 'FAIL'} · q4Isolado=${q4Isolado} · disclosure=${disclosureCoerente} · contato320=${zoom320Aberto.contatoHorizontal} · alvos44=${alvos44Ok}`,
		);
	}

	// =========================================================================
	// 6. VISIBILIDADE DA FRASE INICIAL (TIMING + TODOS OS CAMINHOS + <180 MS + NÃO VOLTA)
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 6/9 Frase inicial (timing, todos os caminhos, <180ms, link direto)...`);
	{
		const lerFraseVis = (page) =>
			page.evaluate(() => {
				const f = document.querySelector('[data-frase-inicial]');
				if (!f) return { existe: false, visivel: false, dispensada: document.documentElement.dataset.fraseDispensada ?? null, op: 0 };
				const cs = getComputedStyle(f);
				const op = parseFloat(cs.opacity);
				return {
					existe: true,
					visivel: cs.display !== 'none' && cs.visibility !== 'hidden' && op > 0.01,
					dispensada: document.documentElement.dataset.fraseDispensada ?? null,
					op,
				};
			});

		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'frase-inicial');

		await page.goto(`${URL_BASE}/?debug=t4&t=2.59`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.capturaPronta === '1', undefined, { timeout: 15000 });
		const visEm259 = (await lerFraseVis(page)).visivel;

		await page.goto(`${URL_BASE}/?quarto=entrada&t=1.2`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
		const visNaDescida = (await lerFraseVis(page)).visivel;

		// Caminho A: chegada + clique em < 180 ms após headerLogoPronta='1' (não pode ser engolido!)
		await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await page.waitForFunction(
			() =>
				!document.querySelector('[data-splash-overlay]') &&
				document.documentElement.dataset.headerLogoPronta === '1' &&
				document.documentElement.classList.contains('quarto-ativo') &&
				!document.documentElement.classList.contains('quarto-entrada-header'),
			undefined,
			{ timeout: 20000 },
		);
		const estadoAposChegada = await page.evaluate(() => {
			const f = document.querySelector('[data-frase-inicial]');
			return {
				existe: Boolean(f),
				texto: f?.textContent?.trim() ?? '',
			};
		});
		// Clica imediatamente (< 100 ms após chegada)
		await page.mouse.click(720, 450);
		await page.waitForTimeout(350);
		const aposCliqueRapido = await lerFraseVis(page);

		// Caminho B: teclado (ArrowDown aproxima Obra -> frase some -> Esc volta ao Quarto -> frase NÃO volta)
		await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page, true);
		const visChegadaLimpa = (await lerFraseVis(page)).visivel;
		await page.keyboard.press('ArrowDown');
		await page.waitForFunction(() => window.__wrNavegacao?.obterEstado()?.nivel === 'obra', undefined, { timeout: 5000 }).catch(() => {});
		await page.waitForTimeout(350);
		const aposTecladoObra = await lerFraseVis(page);
		await page.keyboard.press('Escape');
		await page.waitForFunction(() => window.__wrNavegacao?.obterEstado()?.nivel === 'quarto', undefined, { timeout: 5000 }).catch(() => {});
		await page.waitForTimeout(350);
		const aposTecladoVolta = await lerFraseVis(page);

		// Caminho C: Menu de Obras -> /obras/tracefarm/ -> Voltar ao Quarto -> frase NÃO volta
		await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page, true);
		await page.click('[data-menu-obras-gatilho]');
		await page.click('[data-menu-obra="tracefarm"]');
		await aguardarNavegacaoFim(page, '/obras/tracefarm/');
		await page.click('main a[data-voltar-quarto]');
		await aguardarNavegacaoFim(page, '/');
		await page.waitForTimeout(350);
		const aposMenuEVolta = await lerFraseVis(page);
		await ctx.close();

		// Caminho D: link direto em /obras/tracefarm/ -> Voltar ao Quarto -> frase NÃO aparece
		const ctxDir = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pDir = await ctxDir.newPage();
		anexarConsole(pDir, 'frase-link-direto');
		await pDir.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		await pDir.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
		await aguardar2Raf(pDir);
		await pDir.click('main a[data-voltar-quarto]');
		await aguardarNavegacaoFim(pDir, '/');
		await pDir.waitForTimeout(450);
		const aposLinkDiretoVolta = await lerFraseVis(pDir);
		await ctxDir.close();

		// Caminho E: toque no celular (390x844 tap na barra móvel -> Obra -> Voltar -> frase NÃO volta)
		const ctxMobF = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const pMobF = await ctxMobF.newPage();
		anexarConsole(pMobF, 'frase-toque');
		await pMobF.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(pMobF, true);
		await pMobF.tap('[data-nav-nome-movel]');
		await pMobF.waitForFunction(() => window.__wrNavegacao?.obterEstado()?.nivel === 'obra', undefined, { timeout: 5000 }).catch(() => {});
		await pMobF.waitForTimeout(350);
		const aposToqueObra = await lerFraseVis(pMobF);
		await pMobF.tap('[data-nav-voltar]');
		await pMobF.waitForFunction(() => window.__wrNavegacao?.obterEstado()?.nivel === 'quarto', undefined, { timeout: 5000 }).catch(() => {});
		await pMobF.waitForTimeout(350);
		const aposToqueVolta = await lerFraseVis(pMobF);
		await ctxMobF.close();

		const fraseOk =
			!visEm259 &&
			!visNaDescida &&
			(!temFraseNoBuild ||
				(estadoAposChegada.existe &&
					visChegadaLimpa &&
					!aposCliqueRapido.visivel &&
					!aposTecladoObra.visivel &&
					!aposTecladoVolta.visivel &&
					!aposMenuEVolta.visivel &&
					!aposLinkDiretoVolta.visivel &&
					!aposToqueObra.visivel &&
					!aposToqueVolta.visivel));

		resultados.fraseInicial = {
			ok: fraseOk,
			temFraseNoBuild,
			visEm259,
			visNaDescida,
			estadoAposChegada: { ...estadoAposChegada, visivel: visChegadaLimpa },
			aposCliqueRapido,
			aposTecladoObra,
			aposTecladoVolta,
			aposMenuEVolta,
			aposLinkDiretoVolta,
			aposToqueObra,
			aposToqueVolta,
		};
		console.log(
			`  frase inicial: ${fraseOk ? 'PASS' : 'FAIL'} · chegada=${visChegadaLimpa} · <180ms=${!aposCliqueRapido.visivel} · tec=${!aposTecladoObra.visivel}/${!aposTecladoVolta.visivel} · menu=${!aposMenuEVolta.visivel} · direto=${!aposLinkDiretoVolta.visivel} · toque=${!aposToqueObra.visivel}/${!aposToqueVolta.visivel}`,
		);
	}

	// =========================================================================
	// 7. PORTA "CONTATO" UNIFICADA NA Q4, FRESTA QUENTE + FEIXE PISO, SEM FOLHA BEGE CHAPADA
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 7/9 Porta Contato (fresta quente, folha neutra, feixe piso, hover/foco/toque)...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'porta-contato');
		await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page, true);

		const alvos = await page.evaluate(() => window.__wrPorta?.medirAlvos() ?? null);
		const geomPorta = await page.evaluate(() => window.__wrPorta?.inspecionarFolhaEFresta() ?? null);
		if (!alvos || !alvos.porta.visivel) {
			throw new Error('Alvos de tela da porta não disponíveis em ?gate=1.');
		}

		const cursorNoPonto = (x, y) =>
			page.evaluate(
				({ px, py }) => {
					const el = document.elementFromPoint(px, py);
					return {
						cursor: el ? getComputedStyle(el).cursor : '',
						bodyCursorInline: document.body.style.cursor,
						isSup: el?.hasAttribute('data-nav-superficie') ?? false,
					};
				},
				{ px: x, py: y },
			);

		const bufRepouso = await page.screenshot();
		const rawRepouso = await decodificarRawRgba(bufRepouso);

		// Hover na JANELA -> 0% mudança e sem pointer
		await page.mouse.move(alvos.janela.centroX, alvos.janela.centroY);
		await page.waitForTimeout(220);
		const cursorJanela = await cursorNoPonto(alvos.janela.centroX, alvos.janela.centroY);
		const rawJanela = await decodificarRawRgba(await page.screenshot());
		const diffJanela = pixelmatch(rawRepouso.data, rawJanela.data, null, rawRepouso.info.width, rawRepouso.info.height, { threshold: 0.02 });

		// Hover em W e R -> 0% mudança e sem pointer
		await page.mouse.move(alvos.paredeW.x, alvos.paredeW.y);
		await page.waitForTimeout(180);
		const cursorW = await cursorNoPonto(alvos.paredeW.x, alvos.paredeW.y);
		const rawW = await decodificarRawRgba(await page.screenshot());
		const diffW = pixelmatch(rawRepouso.data, rawW.data, null, rawRepouso.info.width, rawRepouso.info.height, { threshold: 0.02 });

		await page.mouse.move(alvos.paredeR.x, alvos.paredeR.y);
		await page.waitForTimeout(180);
		const cursorR = await cursorNoPonto(alvos.paredeR.x, alvos.paredeR.y);
		const rawR = await decodificarRawRgba(await page.screenshot());
		const diffR = pixelmatch(rawRepouso.data, rawR.data, null, rawRepouso.info.width, rawRepouso.info.height, { threshold: 0.02 });

		// Hover na PORTA -> cursor 'pointer' via [data-nav-superficie] (sem body.style.cursor concorrente!)
		await page.mouse.move(alvos.porta.centroX, alvos.porta.centroY);
		await page.waitForTimeout(420);
		const cursorPorta = await cursorNoPonto(alvos.porta.centroX, alvos.porta.centroY);
		const estadoHover = await page.evaluate(() => ({
			porta: window.__wrPorta?.obterEstado(),
			q4Hover: window.__wrNavegacao?.obterEstado()?.obraHover ?? null,
		}));
		const bufHover = await page.screenshot();
		fs.writeFileSync(path.join(outIdeiasDir, 'porta-hover-1440x900.png'), bufHover);
		const rawHover = await decodificarRawRgba(bufHover);

		// Região ampliada (porta + fresta + feixe no piso)
		const pw = alvos.porta.maxX - alvos.porta.minX;
		const ph = alvos.porta.maxY - alvos.porta.minY;
		const rectFolhaCentro = {
			minX: alvos.porta.minX + pw * 0.25,
			maxX: alvos.porta.minX + pw * 0.65,
			minY: alvos.porta.minY + ph * 0.45,
			maxY: alvos.porta.minY + ph * 0.72,
		};
		const rectFrestaBorda = {
			minX: alvos.porta.minX + pw * 0.76,
			maxX: alvos.porta.maxX + 8,
			minY: alvos.porta.minY + ph * 0.04,
			maxY: alvos.porta.maxY,
		};
		const rectFeixePiso = {
			minX: alvos.porta.minX + pw * 0.2,
			maxX: alvos.porta.maxX + 100,
			minY: alvos.porta.maxY + 2,
			maxY: alvos.porta.maxY + 68,
		};
		const rectPortaComFeixe = {
			minX: alvos.porta.minX - 6,
			maxX: alvos.porta.maxX + 95,
			minY: alvos.porta.minY - 6,
			maxY: alvos.porta.maxY + 65,
		};

		const deltaHover = medirDeltaRegiaoSrgb(rawRepouso, rawHover, rectPortaComFeixe, 1);
		const deltaCentroFolha = medirDeltaRegiaoSrgb(rawRepouso, rawHover, rectFolhaCentro, 1);
		const deltaFrestaBorda = medirDeltaRegiaoSrgb(rawRepouso, rawHover, rectFrestaBorda, 1);
		const deltaFeixePiso = medirDeltaRegiaoSrgb(rawRepouso, rawHover, rectFeixePiso, 1);

		await montarComparacaoPorta(bufRepouso, bufHover, rectPortaComFeixe, path.join(outIdeiasDir, 'porta-repouso-vs-hover.png'), 1);

		// Arrasto começando SOBRE a porta -> gira a câmera da Q4 sem abrir /contato/ (prova ponto único!)
		await page.mouse.down();
		await page.mouse.move(alvos.porta.centroX + 100, alvos.porta.centroY, { steps: 8 });
		await page.mouse.up();
		await page.waitForTimeout(350);
		const aposArrastoNaPorta = await page.evaluate(() => ({
			path: window.location.pathname,
			yaw: window.__wrNavegacao?.obterEstado()?.yawGraus ?? 0,
		}));
		// Volta a olhar para o centro (recarrega ?gate=1 limpo para medir foco/parado/clique na pose padrão)
		await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page, true);
		const rawRepouso2 = await decodificarRawRgba(await page.screenshot());

		// Sai da porta -> 0 draws parado
		await page.mouse.move(alvos.porta.centroX, alvos.porta.centroY);
		await page.waitForTimeout(350);
		await page.mouse.move(10, 880);
		await page.waitForTimeout(500);
		await page.evaluate(() => window.__wrQuarto?.zerarContadoresRender());
		await page.waitForTimeout(600);
		const paradoAposHover = await page.evaluate(() => window.__wrQuarto?.obterContadoresRender());

		// Foco por teclado no link da porta (via teclado.ts da Q4) -> >= 8 sRGB
		await page.evaluate(() => document.querySelector('[data-porta-contato-link]')?.focus());
		await page.waitForTimeout(420);
		const bufFoco = await page.screenshot();
		fs.writeFileSync(path.join(outIdeiasDir, 'porta-foco-1440x900.png'), bufFoco);
		const rawFoco = await decodificarRawRgba(bufFoco);
		const deltaFoco = medirDeltaRegiaoSrgb(rawRepouso2, rawFoco, rectPortaComFeixe, 1);
		const deltaFocoFresta = medirDeltaRegiaoSrgb(rawRepouso2, rawFoco, rectFrestaBorda, 1);
		await page.evaluate(() => document.querySelector('[data-porta-contato-link]')?.blur());
		await page.waitForTimeout(380);

		// Clique real na porta -> navega para /contato/ mantendo canvas e 0 re-execuções da splash
		await page.evaluate(() => {
			window.__canvasPorta = document.querySelector('[data-palco]');
		});
		await page.mouse.click(alvos.porta.centroX, alvos.porta.centroY);
		await aguardarNavegacaoFim(page, '/contato/');
		const cliquePortaRes = await page.evaluate(() => ({
			path: window.location.pathname,
			mesmoCanvas: window.__canvasPorta === document.querySelector('[data-palco]'),
			contextoId: window.__wrRotas?.obterEstatisticasPalco()?.contextoId ?? 0,
			splashExecucoes: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? -1,
			cursorLimpo: document.body.style.cursor === '',
		}));
		await ctx.close();

		// Celular 390×844: fresta visível no foco e toque
		const ctxPortaMob = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const pPortaMob = await ctxPortaMob.newPage();
		anexarConsole(pPortaMob, 'porta-mob');
		await pPortaMob.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(pPortaMob, true);
		const alvosMob = await pPortaMob.evaluate(() => window.__wrPorta?.medirAlvos() ?? null);
		const rawMobRep = await decodificarRawRgba(await pPortaMob.screenshot());
		await pPortaMob.evaluate(() => document.querySelector('[data-porta-contato-link]')?.focus());
		await pPortaMob.waitForTimeout(420);
		const bufMobFoco = await pPortaMob.screenshot();
		fs.writeFileSync(path.join(outIdeiasDir, 'porta-foco-390x844.png'), bufMobFoco);
		const rawMobFoco = await decodificarRawRgba(bufMobFoco);
		const rectMobPorta = alvosMob?.porta
			? {
					minX: alvosMob.porta.minX,
					maxX: Math.min(390, alvosMob.porta.maxX + 60),
					minY: alvosMob.porta.minY,
					maxY: Math.min(844, alvosMob.porta.maxY + 60),
				}
			: { minX: 0, maxX: 120, minY: 200, maxY: 600 };
		const deltaMobFoco = medirDeltaRegiaoSrgb(rawMobRep, rawMobFoco, rectMobPorta, 3);
		await pPortaMob.evaluate(() => document.querySelector('[data-porta-contato-link]')?.blur());
		await pPortaMob.waitForTimeout(420);

		// Toque na porta em 390×844: acende no pointerdown e apaga suavemente no pointercancel sem navegar
		const toquePortaMob = await pPortaMob.evaluate(
			({ cx, cy }) =>
				new Promise((resolve) => {
					const sup = document.querySelector('[data-nav-superficie]');
					if (!sup) return resolve({ ativou: false, desativou: false, path: window.location.pathname });
					sup.dispatchEvent(
						new PointerEvent('pointerdown', {
							pointerId: 77,
							pointerType: 'touch',
							clientX: cx,
							clientY: cy,
							bubbles: true,
							isPrimary: true,
						}),
					);
					setTimeout(() => {
						const stAtivo = window.__wrPorta?.obterEstado();
						window.dispatchEvent(
							new PointerEvent('pointercancel', {
								pointerId: 77,
								pointerType: 'touch',
								clientX: cx,
								clientY: cy,
								bubbles: true,
							}),
						);
						setTimeout(() => {
							const stFim = window.__wrPorta?.obterEstado();
							resolve({
								ativou: Boolean(stAtivo?.ativa && (stAtivo?.progresso ?? 0) > 0.5),
								desativou: Boolean(stFim && !stFim.ativa && stFim.progresso < 0.05),
								path: window.location.pathname,
							});
						}, 420);
					}, 320);
				}),
			{
				cx: Math.max(8, (alvosMob?.porta?.minX ?? 0) + 18),
				cy: alvosMob?.porta?.centroY ?? 360,
			},
		);
		await ctxPortaMob.close();

		const portaUnificadaOk =
			cursorPorta.cursor === 'pointer' &&
			cursorPorta.isSup &&
			cursorPorta.bodyCursorInline === '' &&
			aposArrastoNaPorta.path === '/' &&
			Math.abs(aposArrastoNaPorta.yaw) > 1.5;

		const folhaCorDaParedeOk =
			deltaCentroFolha.p95Delta <= 5.0 &&
			deltaCentroFolha.mediaDelta <= 3.5 &&
			Math.abs(deltaCentroFolha.warmShiftMedia) <= 4.0;
		const frestaQuenteOk =
			deltaFrestaBorda.maxDelta >= 18.0 &&
			deltaFrestaBorda.p95Delta >= 8.0 &&
			deltaFrestaBorda.quentePixelsAlterados > 4.0 &&
			deltaFocoFresta.maxDelta >= 18.0;
		const feixePisoOk =
			deltaFeixePiso.maxDelta >= 5.0 &&
			deltaFeixePiso.pixelsAlterados >= 40 &&
			deltaFeixePiso.quentePixelsAlterados > 0;
		const portaMobOk =
			deltaMobFoco.maxDelta >= 14.0 &&
			toquePortaMob.ativou &&
			toquePortaMob.desativou &&
			toquePortaMob.path === '/';

		const portaOk =
			Boolean(geomPorta?.ok) &&
			portaUnificadaOk &&
			estadoHover.porta?.ativa === true &&
			estadoHover.q4Hover === null &&
			folhaCorDaParedeOk &&
			frestaQuenteOk &&
			feixePisoOk &&
			portaMobOk &&
			deltaHover.maxDelta >= META_PORTA_DELTA_SRGB &&
			deltaFoco.maxDelta >= META_PORTA_DELTA_SRGB &&
			cursorJanela.cursor !== 'pointer' &&
			diffJanela === 0 &&
			cursorW.cursor !== 'pointer' &&
			diffW === 0 &&
			cursorR.cursor !== 'pointer' &&
			diffR === 0 &&
			paradoAposHover?.renders === 0 &&
			cliquePortaRes.path === '/contato/' &&
			cliquePortaRes.mesmoCanvas &&
			cliquePortaRes.contextoId === 1 &&
			cliquePortaRes.splashExecucoes === 1 &&
			cliquePortaRes.cursorLimpo;

		resultados.portaContato = {
			ok: portaOk,
			geomPorta,
			portaUnificadaOk,
			folhaCorDaParedeOk,
			frestaQuenteOk,
			feixePisoOk,
			portaMobOk,
			cursorPorta,
			aposArrastoNaPorta,
			deltaHover,
			deltaCentroFolha,
			deltaFrestaBorda,
			deltaFeixePiso,
			deltaFoco,
			deltaFocoFresta,
			deltaMobFoco,
			toquePortaMob,
			janela: { cursor: cursorJanela.cursor, diffPixels: diffJanela },
			paredeW: { cursor: cursorW.cursor, diffPixels: diffW },
			paredeR: { cursor: cursorR.cursor, diffPixels: diffR },
			paradoAposHover,
			cliquePortaRes,
		};
		console.log(
			`  porta Contato: ${portaOk ? 'PASS' : 'FAIL'} · geom=${geomPorta?.ok} · folhaNeutra=${folhaCorDaParedeOk} (ctrMax=${deltaCentroFolha.maxDelta}, warm=${deltaCentroFolha.warmShiftMedia}) · fresta=${frestaQuenteOk} (max=${deltaFrestaBorda.maxDelta}/p95=${deltaFrestaBorda.p95Delta}) · feixePiso=${feixePisoOk} (max=${deltaFeixePiso.maxDelta}, px=${deltaFeixePiso.pixelsAlterados}) · mob=${portaMobOk} (max=${deltaMobFoco.maxDelta}) · parado=${paradoAposHover?.renders}`,
		);
	}

	// =========================================================================
	// 8. 3G ANTES DE navbar.*.js CARREGAR + ARIA-CURRENT/MARCADOR NA TROCA DO DOM (ITEM 3 R3)
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 8/9 3G antes de navbar.*.js (Esc + origem menu-obras) e marcador na troca do DOM...`);
	{
		// 8a. Bloqueia navbar.*.js simulando 3G lento em /obras/tracefarm/
		const ctx3g = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const p3g = await ctx3g.newPage();
		anexarConsole(p3g, '3g-pre-navbar');
		let liberarNavbar = null;
		const promNavbar = new Promise((r) => {
			liberarNavbar = r;
		});
		let interceptouNavbar = false;
		await p3g.route('**/_astro/navbar*.js', async (route) => {
			interceptouNavbar = true;
			await promNavbar;
			await route.continue().catch(() => {});
		});
		await p3g.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		await p3g.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
		await aguardar2Raf(p3g);

		// Abre <details> nativo e aperta Esc ANTES de navbar.*.js carregar
		await p3g.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(p3g);
		await p3g.keyboard.press('Escape');
		await p3g.waitForTimeout(300);
		const escAntesNavbar = await p3g.evaluate(() => ({
			path: window.location.pathname,
			menuFechado: !document.querySelector('[data-menu-obras]')?.hasAttribute('open'),
		}));

		// Se ainda estiver em /obras/tracefarm/, abre menu de novo e clica em PDE ANTES de navbar.*.js carregar
		let cliqueAntesNavbar = { path: '', origem: '', menuFechado: false };
		if (escAntesNavbar.path === '/obras/tracefarm/') {
			await p3g.click('[data-menu-obras-gatilho]');
			await aguardar2Raf(p3g);
			await p3g.click('[data-menu-obra="pde"]');
			await aguardarNavegacaoFim(p3g, '/obras/pde/');
			await aguardar2Raf(p3g);
			cliqueAntesNavbar = await p3g.evaluate(() => ({
				path: window.location.pathname,
				origem: document.documentElement.dataset.wrOrigemNavegacao ?? '',
				menuFechado: !document.querySelector('[data-menu-obras]')?.hasAttribute('open'),
			}));
		}
		liberarNavbar?.();
		await ctx3g.close();

		// 8a-quarto. 3G antes de navbar.*.js carregar no Quarto com Obra aproximada:
		// 1º Esc fecha só o menu e NÃO vaza para teclado.ts; 2º Esc sai da Obra aproximada.
		const ctx3gQ = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const p3gQ = await ctx3gQ.newPage();
		anexarConsole(p3gQ, '3g-pre-navbar-quarto');
		let liberarNavbarQ = null;
		const promNavbarQ = new Promise((r) => {
			liberarNavbarQ = r;
		});
		let interceptouNavbarQ = false;
		await p3gQ.route('**/_astro/navbar*.js', async (route) => {
			interceptouNavbarQ = true;
			await promNavbarQ;
			await route.continue().catch(() => {});
		});
		await p3gQ.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(p3gQ, true);
		await p3gQ.evaluate(() => window.__wrNavegacao?.aproximarObra('tracefarm', true));
		await aguardar2Raf(p3gQ);
		await p3gQ.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(p3gQ);
		await p3gQ.keyboard.press('Escape');
		await p3gQ.waitForTimeout(250);
		const apos1oEscQuarto = await p3gQ.evaluate(() => {
			const st = window.__wrNavegacao?.obterEstado();
			return {
				menuFechado: !document.querySelector('[data-menu-obras]')?.hasAttribute('open'),
				nivel: st?.nivel ?? null,
				obra: st?.obraAtual ?? null,
				emMovimento: Boolean(st?.emMovimento),
				focoNoGatilho: Boolean(document.activeElement?.hasAttribute('data-menu-obras-gatilho')),
			};
		});
		await p3gQ.keyboard.press('Escape');
		await p3gQ.waitForFunction(() => {
			const st = window.__wrNavegacao?.obterEstado();
			return st && st.nivel === 'quarto' && !st.emMovimento;
		}, undefined, { timeout: 6000 }).catch(() => {});
		const apos2oEscQuarto = await p3gQ.evaluate(() => window.__wrNavegacao?.obterEstado()?.nivel ?? null);
		liberarNavbarQ?.();
		await ctx3gQ.close();

		const escPreNavbarQuartoOk =
			interceptouNavbarQ &&
			apos1oEscQuarto.menuFechado &&
			apos1oEscQuarto.nivel === 'obra' &&
			apos1oEscQuarto.obra === 'tracefarm' &&
			!apos1oEscQuarto.emMovimento &&
			apos1oEscQuarto.focoNoGatilho &&
			apos2oEscQuarto === 'quarto';

		// 8b. aria-current e marcador '●' mudam NA TROCA DO DOM (antes de wr:navegacao-fim)
		const ctxDom = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pDom = await ctxDom.newPage();
		anexarConsole(pDom, 'marcador-troca-dom');
		await pDom.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		await pDom.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
		await pDom.waitForTimeout(250);

		await pDom.evaluate(() => {
			window.__wrTrocaDomEstado = { fimAntes: false, capturado: false };
			let fimVisto = false;
			window.addEventListener(
				'wr:navegacao-fim',
				() => {
					fimVisto = true;
				},
				{ once: true },
			);
			const obs = new MutationObserver((muts) => {
				for (const m of muts) {
					for (const n of m.addedNodes) {
						if (n instanceof HTMLElement && n.tagName === 'MAIN') {
							obs.disconnect();
							const registrar = () => {
								const pde = document.querySelector('[data-menu-obra="pde"]');
								const tf = document.querySelector('[data-menu-obra="tracefarm"]');
								window.__wrTrocaDomEstado = {
									capturado: true,
									antesDeNavFim: !fimVisto,
									pdeAria: pde?.getAttribute('aria-current') ?? null,
									pdeInd: pde?.querySelector('.wr-menu-ind')?.textContent?.trim() ?? '',
									tfAria: tf?.getAttribute('aria-current') ?? null,
									tfInd: tf?.querySelector('.wr-menu-ind')?.textContent?.trim() ?? '',
								};
							};
							// Microtask permite listeners síncronos disparados logo após replaceWith rodarem no mesmo turno
							queueMicrotask(registrar);
							return;
						}
					}
				}
			});
			obs.observe(document.body, { childList: true });
		});

		await pDom.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(pDom);
		await pDom.click('[data-menu-obra="pde"]');
		await aguardarNavegacaoFim(pDom, '/obras/pde/');
		await aguardar2Raf(pDom);
		const trocaDom = await pDom.evaluate(() => window.__wrTrocaDomEstado);
		await ctxDom.close();

		const ok3gETroca =
			interceptouNavbar &&
			escAntesNavbar.path === '/obras/tracefarm/' &&
			escAntesNavbar.menuFechado &&
			cliqueAntesNavbar.path === '/obras/pde/' &&
			cliqueAntesNavbar.origem === 'menu-obras' &&
			cliqueAntesNavbar.menuFechado &&
			escPreNavbarQuartoOk &&
			Boolean(trocaDom?.capturado) &&
			Boolean(trocaDom?.antesDeNavFim) &&
			trocaDom?.pdeAria === 'page' &&
			trocaDom?.pdeInd === '●' &&
			trocaDom?.tfAria === null &&
			trocaDom?.tfInd === '→';

		resultados.corrida3gETrocaDom = {
			ok: ok3gETroca,
			interceptouNavbar,
			escAntesNavbar,
			cliqueAntesNavbar,
			escPreNavbarQuarto: { ok: escPreNavbarQuartoOk, apos1oEscQuarto, apos2oEscQuarto },
			trocaDom,
		};
		console.log(
			`  3G + troca DOM: ${ok3gETroca ? 'PASS' : 'FAIL'} · escPreNav=${escAntesNavbar.path}/fechou=${escAntesNavbar.menuFechado} · escQuartoObra=${escPreNavbarQuartoOk} (1o=${apos1oEscQuarto.nivel}) · cliquePreNav=${cliqueAntesNavbar.origem}/fechou=${cliqueAntesNavbar.menuFechado} · marcadorNaTroca=${trocaDom?.pdeAria}/${trocaDom?.pdeInd} (antesFim=${trocaDom?.antesDeNavFim})`,
		);
	}

	// =========================================================================
	// 8. SABOTAGENS REAIS FORTES (5/5 DEVEM REPROVAR PELO PRÓPRIO MEDIDOR DO GATE)
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 9/9 Sabotagens reais fortes (5/5 devem reprovar)...`);
	{
		// Sabotagem 1 (FORTE): muta CSS real dando fundo ao gatilho E baixando contraste do texto ->
		// roda o PRÓPRIO medirContrasteElementoPixelsReais do gate e exige reprovação em ambos!
		let sab1Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			await p.route('**/_astro/*.css', async (route) => {
				const res = await route.fetch();
				const css = `${await res.text()}\nhtml.quarto-ativo [data-menu-obras-gatilho]{background-color:#fafaf8 !important;color:#9b9b97 !important;}`;
				await route.fulfill({ response: res, body: css });
			});
			await p.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
			await aguardarQuartoPronto(p, true);
			await p.evaluate(() => {
				const h = document.querySelector('header');
				const f = document.querySelector('[data-frase-inicial]');
				const n = document.querySelector('[data-quarto-nav]');
				if (h) h.style.visibility = 'hidden';
				if (f) f.style.visibility = 'hidden';
				if (n) n.style.visibility = 'hidden';
			});
			await aguardar2Raf(p);
			const rawSem = await decodificarRawRgba(await p.screenshot());
			await p.evaluate(() => {
				const h = document.querySelector('header');
				const f = document.querySelector('[data-frase-inicial]');
				const n = document.querySelector('[data-quarto-nav]');
				if (h) h.style.removeProperty('visibility');
				if (f) f.style.removeProperty('visibility');
				if (n) n.style.removeProperty('visibility');
			});
			await aguardar2Raf(p);
			const med = await medirContrasteElementoPixelsReais(p, '[data-menu-obras-gatilho] span', rawSem, 1);
			sab1Ok = med.visivel && !med.semFundoNemSombra && med.piorContraste < META_CONTRASTE_MIN;
			await ctx.close();
		}

		// Sabotagem 2: quebrar fechamento por Esc no bundle de navbar -> Esc deixa menu aberto
		let sab2Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				if (body.includes('data-menu-obras-gatilho') && /["'`]Escape["'`]/.test(body)) {
					mutou = true;
					body = body.replace(/["'`]Escape["'`]/g, '"__EscSabotado__"');
				}
				await route.fulfill({ response: res, body });
			});
			await p.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
			await p.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
			await aguardar2Raf(p);
			await p.click('[data-menu-obras-gatilho]');
			await p.keyboard.press('Escape');
			const aindaAberto = await p.evaluate(() => Boolean(document.querySelector('[data-menu-obras]')?.hasAttribute('open')));
			sab2Ok = mutou && aindaAberto;
			await ctx.close();
		}

		// Sabotagem 3 (FORTE): remove a trava `:not(.splash-ativa)` da regra REAL de `[data-frase-inicial]` no CSS
		// e mede em ?debug=t4&t=2.59 se o detector real do gate pega a frase vazando na splash!
		let sab3Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutouCss = false;
			await p.route('**/_astro/*.css', async (route) => {
				const res = await route.fetch();
				let css = await res.text();
				const reRegra = /html\.quarto-ativo:not\(\.splash-ativa\):not\(\.quarto-entrada-header\)\[data-header-logo-pronta=['"]?1['"]?\]:not\(\[data-frase-dispensada=['"]?1['"]?\]\)\s*\[data-frase-inicial\]/g;
				if (reRegra.test(css)) {
					mutouCss = true;
					css = css.replace(
						reRegra,
						'html.splash-ativa [data-frase-inicial]{display:flex}html.splash-ativa [data-frase-inicial]',
					);
				}
				await route.fulfill({ response: res, body: css });
			});
			await p.goto(`${URL_BASE}/?debug=t4&t=2.59`, { waitUntil: 'load' });
			await p.waitForFunction(() => document.documentElement.dataset.capturaPronta === '1', undefined, { timeout: 15000 });
			const vis = await p.evaluate(() => {
				const f = document.querySelector('[data-frase-inicial]');
				if (!f) return false;
				const cs = getComputedStyle(f);
				const r = f.getBoundingClientRect();
				return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.01 && r.height > 4;
			});
			sab3Ok = temFraseNoBuild ? mutouCss && vis === true : true;
			await ctx.close();
		}

		// Sabotagem 4: desativar brilho/abertura da porta no hover -> delta sRGB cai abaixo de 8
		let sab4Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const reHover = /definirHover\(([A-Za-z_$][\w$]*)\)\{/;
				if (reHover.test(body)) {
					mutou = true;
					body = body.replace(reHover, 'definirHover($1){return!1;');
				}
				await route.fulfill({ response: res, body });
			});
			await p.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
			await aguardarQuartoPronto(p, true);
			const alvos = await p.evaluate(() => window.__wrPorta?.medirAlvos());
			const rawA = await decodificarRawRgba(await p.screenshot());
			await p.mouse.move(alvos.porta.centroX, alvos.porta.centroY);
			await p.waitForTimeout(350);
			const rawB = await decodificarRawRgba(await p.screenshot());
			const delta = medirDeltaRegiaoSrgb(rawA, rawB, alvos.porta, 1);
			sab4Ok = mutou && delta.maxDelta < META_PORTA_DELTA_SRGB;
			await ctx.close();
		}

		// Sabotagem 5 (FORTE): muta o raycast real unificado em navegacao.*.js para que a porta
		// responda em qualquer ponto vazio (incluindo a janela) -> exige cursor 'pointer' E pixels alterados!
		let sab5Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			let mutou = false;
			await p.route('**/_astro/*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const reHit = /\.intersectObject\(([A-Za-z_$][\w$]*)\.hitbox,!1\)/;
				if (reHit.test(body)) {
					mutou = true;
					body = body.replace(reHit, '.intersectObject($1.hitbox,!1).concat([{distance:0.5}])');
				}
				await route.fulfill({ response: res, body });
			});
			await p.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
			await aguardarQuartoPronto(p, true);
			const alvos = await p.evaluate(() => window.__wrPorta?.medirAlvos());
			const rawAntes = await decodificarRawRgba(await p.screenshot());
			await p.mouse.move(alvos.janela.centroX, alvos.janela.centroY);
			await p.waitForTimeout(350);
			const curJanela = await p.evaluate(
				({ x, y }) => {
					const el = document.elementFromPoint(x, y);
					return el ? getComputedStyle(el).cursor : '';
				},
				{ x: alvos.janela.centroX, y: alvos.janela.centroY },
			);
			const rawDepois = await decodificarRawRgba(await p.screenshot());
			const diffPx = pixelmatch(rawAntes.data, rawDepois.data, null, rawAntes.info.width, rawAntes.info.height, { threshold: 0.02 });
			sab5Ok = mutou && curJanela === 'pointer' && diffPx > 0;
			await ctx.close();
		}

		resultados.sabotagens = {
			ok: sab1Ok && sab2Ok && sab3Ok && sab4Ok && sab5Ok,
			fundoEContrasteGatilhoDetectado: sab1Ok,
			escQuebradoDetectado: sab2Ok,
			fraseNaSplashDetectada: sab3Ok,
			portaMudaDetectada: sab4Ok,
			janelaHitboxDetectada: sab5Ok,
		};
		console.log(
			`  sabotagens fortes 5/5 reprovadas: ${resultados.sabotagens.ok ? 'PASS' : 'FAIL'} (bg/contraste=${sab1Ok}, esc=${sab2Ok}, frase=${sab3Ok}, porta=${sab4Ok}, janela=${sab5Ok})`,
		);
	}

	resultados.checkBuildBytes = {
		ok:
			checkRes.ok &&
			buildRes.ok &&
			umScriptSo &&
			bytesAtual.homeCriticoGz <= META_CRITICO_DIRETO_MAX_GZ &&
			deltaCriticoGz <= LIMITE_BYTES_EXTRAS_GZ &&
			deltaTotal3dGz <= LIMITE_BYTES_EXTRAS_GZ &&
			economiaCriticoVsR1Gz >= META_ECONOMIA_CRITICO_GZ &&
			economiaCriticoTransitivoVsR1Gz >= META_ECONOMIA_CRITICO_GZ,
		bytesBase,
		bytesR1,
		bytesAtual,
		deltaCriticoGz,
		deltaCriticoTransitivoGz,
		deltaTotal3dGz,
		economiaCriticoVsR1Gz,
		economiaCriticoTransitivoVsR1Gz,
		umScriptSo,
		limiteCriticoDiretoGz: META_CRITICO_DIRETO_MAX_GZ,
		limiteExtrasGz: LIMITE_BYTES_EXTRAS_GZ,
		metaEconomiaCriticoGz: META_ECONOMIA_CRITICO_GZ,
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
	} catch {
		// ignora
	}
	try {
		await srv?.fechar();
	} catch {
		// ignora
	}
	limparTemp();
}

const tudoOk = Object.values(resultados).every((r) => r && r.ok === true);
const resumo = {
	rodada,
	data: new Date().toISOString(),
	porta: PORTA,
	commitBase: REF_BASE_COMMIT,
	commitR1: REF_R1_COMMIT,
	ok: tudoOk,
	resultados,
};
fs.writeFileSync(path.join(outDocsDir, 'resumo.json'), JSON.stringify(resumo, null, 2));
console.log(`\n[Q6 rodada ${rodada}] RESULTADO GERAL: ${tudoOk ? 'PASS' : 'FAIL'}`);
for (const [k, v] of Object.entries(resultados)) {
	console.log(`  - ${k}: ${v?.ok ? 'PASS' : 'FAIL'}`);
}
if (!tudoOk) process.exit(1);
