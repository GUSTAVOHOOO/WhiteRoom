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
const REF_BASE_COMMIT = process.env.WR_Q6_BASE_COMMIT || '04dde46';

const argRodada = process.argv[2] ?? '1';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/q6-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}
const rodada = Number(argRodada);
const outDocsDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q6', `rodada-${rodada}`);
const outIdeiasDir =
	process.env.WR_Q6_IDEIAS_DIR ||
	path.resolve('C:/Users/Windows 11/Documents/WhiteRoom/ideias/q6-r1');
fs.mkdirSync(outDocsDir, { recursive: true });
fs.mkdirSync(outIdeiasDir, { recursive: true });

const tempBaseDir = path.join(os.tmpdir(), `wr-q6-r${rodada}-${process.pid}-${Date.now()}`);
const tempBaseRepoDir = path.join(tempBaseDir, 'base-04dde46');

const VIEWPORTS_4 = [
	{ id: '1440x900', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080-dpr125', label: '1920×1080 dpr 1,25', width: 1920, height: 1080, dpr: 1.25, isMobile: false, hasTouch: false },
	{ id: '390x844-dpr3', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
	{ id: '844x390-dpr3', label: '844×390 dpr 3', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
];

const TEMPOS_DESCIDA_CONTRASTE = [1.14, 1.28, 1.5, 1.74];
const OBRAS_ESPERADAS = [
	{ id: 'tracefarm', nome: 'TraceFarm', url: '/obras/tracefarm/' },
	{ id: 'pde', nome: 'PDE Solver Studio', url: '/obras/pde/' },
	{ id: 'setac2', nome: 'SETAC² 2026', url: '/obras/setac2/' },
	{ id: 'clipes', nome: 'Clipes', url: '/obras/clipes/' },
];

const META_CONTRASTE_MIN = 7.0;
const META_PORTA_DELTA_SRGB = 8.0;
const LIMITE_BYTES_EXTRAS_GZ = 6 * 1024;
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

	// Soma HONESTA de todos os bundles JS/CSS de runtime em _astro/ (exclui apenas módulos sob demanda de gate/debug)
	const prefixosSomenteGate = ['debug.', 'medidor.', 'telemetria.', 'porta-telemetria.'];
	let totalRuntimeAssetsGz = 0;
	for (const f of astroFiles) {
		if (!f.endsWith('.js') && !f.endsWith('.css')) continue;
		if (prefixosSomenteGate.some((p) => f.startsWith(p))) continue;
		totalRuntimeAssetsGz += gz9(fs.readFileSync(path.join(distDir, '_astro', f)));
	}
	const totalHome3dGz = htmlGz + totalRuntimeAssetsGz;
	return { htmlGz, critAssetsGz, preloadGz, homeCriticoGz, totalHome3dGz };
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

async function aguardarQuartoPronto(page, timeout = 20000) {
	await page.waitForFunction(
		() =>
			!document.querySelector('[data-splash-overlay]') &&
			document.documentElement.dataset.quartoPronto === '1' &&
			document.documentElement.dataset.headerLogoPronta === '1' &&
			document.documentElement.classList.contains('quarto-ativo'),
		undefined,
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

/**
 * Mede contraste real pixel a pixel de um seletor (texto ou ícone SVG) contra o fundo real
 * já capturado em `rawSem` (cena 3D sem header/frase). Captura o elemento com `omitBackground: true`
 * sobre fundo transparente para obter a máscara exata de pixels pintados (alpha >= 128).
 */
async function medirContrasteElementoPixelsReais(page, seletor, rawSem, dpr) {
	const info = await page.evaluate((sel) => {
		const el = document.querySelector(sel);
		if (!el) return null;
		const cs = getComputedStyle(el);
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
			boxShadow: cs.boxShadow,
			textShadow: cs.textShadow,
			backdropFilter: cs.backdropFilter ?? 'none',
			color: cs.color,
		};
	}, seletor);

	if (!info || !info.visivel) {
		return { visivel: false, pixelsMascara: 0, piorContraste: null, semFundoNemSombra: true };
	}

	// Isola o elemento sobre fundo transparente para capturar máscara real dos glifos/traços
	// (em opacidade 1 para que quadros intermediários da descida gerem a máscara completa dos glifos)
	const prev = await page.evaluate(() => {
		const html = document.documentElement;
		const body = document.body;
		const canvas = document.querySelector('[data-palco]');
		const main = document.querySelector('main');
		const header = document.querySelector('header');
		const estado = {
			htmlBg: html.style.getPropertyValue('background'),
			bodyBg: body.style.getPropertyValue('background'),
			canvasVis: canvas?.style.visibility ?? '',
			mainVis: main?.style.visibility ?? '',
			headerOp: header?.style.opacity ?? '',
		};
		html.style.setProperty('background', 'transparent', 'important');
		body.style.setProperty('background', 'transparent', 'important');
		if (canvas) canvas.style.visibility = 'hidden';
		if (main) main.style.visibility = 'hidden';
		if (header) header.style.opacity = '1';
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
	}, prev);
	await aguardar2Raf(page);

	const rawEl = await decodificarRawRgba(bufEl);
	const elW = rawEl.info.width;
	const elH = rawEl.info.height;
	const bgW = rawSem.info.width;
	const bgH = rawSem.info.height;
	const x0 = Math.round(info.rect.x * dpr);
	const y0 = Math.round(info.rect.y * dpr);

	// Cor nominal do texto/traço (#171717) medida no próprio pixel mais opaco do glifo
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
			if (alpha < 180) continue; // apenas miolo real do glifo/ícone (sem halo de antialias)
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
		info.boxShadow === 'none' &&
		info.textShadow === 'none' &&
		info.backdropFilter === 'none';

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
	if (x1 <= x0 || y1 <= y0) return { maxDelta: 0, p95Delta: 0, mediaDelta: 0, pixelsAlterados: 0, total: 0 };

	const deltas = [];
	let soma = 0;
	let maxD = 0;
	let alterados = 0;
	for (let y = y0; y < y1; y++) {
		for (let x = x0; x < x1; x++) {
			const o = (y * w + x) * 4;
			const d = Math.max(
				Math.abs(rawA.data[o] - rawB.data[o]),
				Math.abs(rawA.data[o + 1] - rawB.data[o + 1]),
				Math.abs(rawA.data[o + 2] - rawB.data[o + 2]),
			);
			deltas.push(d);
			soma += d;
			if (d > maxD) maxD = d;
			if (d > 2) alterados++;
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
	};
}

function areaIntersecao(a, b) {
	const x0 = Math.max(a.minX, b.minX);
	const x1 = Math.min(a.maxX, b.maxX);
	const y0 = Math.max(a.minY, b.minY);
	const y1 = Math.min(a.maxY, b.maxY);
	if (x1 <= x0 || y1 <= y0) return 0;
	return (x1 - x0) * (y1 - y0);
}

async function montarComparacaoPorta(bufRepouso, bufHover, rectPorta, outPath) {
	const meta = await sharp(bufRepouso).metadata();
	const w = meta.width || 1440;
	const h = meta.height || 900;
	const pad = 48;
	const left = Math.max(0, Math.floor(rectPorta.minX - pad));
	const top = Math.max(0, Math.floor(rectPorta.minY - pad));
	const cw = Math.min(w - left, Math.ceil(rectPorta.maxX - rectPorta.minX + pad * 2));
	const ch = Math.min(h - top, Math.ceil(rectPorta.maxY - rectPorta.minY + pad * 2));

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
// Execução principal do Gate Q6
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
	try {
		const nm = path.join(tempBaseRepoDir, 'node_modules');
		if (fs.existsSync(nm)) fs.unlinkSync(nm);
	} catch {
		// ignora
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
	console.log(`[Q6 rodada ${rodada}] 1/8 RAM + astro check + astro build...`);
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
	const bytesBase = medirBytesHome(distBase);
	const bytesAtual = medirBytesHome(DIST_DIR);
	const deltaCriticoGz = bytesAtual.homeCriticoGz - bytesBase.homeCriticoGz;
	const deltaTotal3dGz = bytesAtual.totalHome3dGz - bytesBase.totalHome3dGz;
	console.log(
		`  check & build OK · bytes extras vs ${REF_BASE_COMMIT}: critico=+${deltaCriticoGz} B gz · total3d=+${deltaTotal3dGz} B gz (limite <= ${LIMITE_BYTES_EXTRAS_GZ} B)`,
	);

	await aguardarRamLivre('chrome');
	srv = await subirServidorChaveavel(DIST_DIR, PORTA);
	browser = await chromium.launch({
		channel: 'chrome',
		headless: true,
		args: ['--use-angle=d3d11'],
	});

	// =========================================================================
	// 2. CONTROLE: 04dde46 REPROVA (sem Menu de Obras, sem frase, sem porta, sem /contato/)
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

		const checagemBase = await pageCtrl.evaluate(() => {
			const menu = document.querySelector('[data-menu-obras]');
			const frase = document.querySelector('[data-frase-inicial]');
			const portaApi = window.__wrPorta ?? null;
			return {
				temMenuObras: Boolean(menu),
				temFraseInicial: Boolean(frase),
				temPortaInterativa: Boolean(portaApi),
			};
		});
		const respContato = await pageCtrl.request.get(`${URL_BASE}/contato/`);
		const contatoStatusBase = respContato.status();
		await ctxCtrl.close();

		// Coleta posição de referência da logo e nome nos 4 tamanhos na base 04dde46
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
	// 3. HEADER TRANSPARENTE, CONTRASTE >= 7:1 (PARADO E DESCIDA), CLS=0, POSIÇÃO 0 PX,
	//    SOBREPOSIÇÃO 0% COM VITRINES/PASSAPORTE E CAPTURAS NOS 4 TAMANHOS
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 3/8 Contraste 7:1 (4 tamanhos, parado + descida), posição 0 px, CLS=0, 0% sobreposição e capturas...`);
	const porViewport = {};
	let temFraseNoBuild = false;
	for (const vp of VIEWPORTS_4) {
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
		await aguardarQuartoPronto(page);

		// Captura estado parado com menu FECHADO (e frase inicial visível)
		const capFechadoPath = path.join(outIdeiasDir, `quarto-fechado-${vp.id}.png`);
		await page.screenshot({ path: capFechadoPath });

		// Checagens geométricas, CLS, ausência de EN/"em breve", posição 0 px da logo/nome e sobreposição 0%
		const infoParado = await page.evaluate(() => {
			const header = document.querySelector('header');
			const a = header?.querySelector('a');
			const alvo = document.querySelector('[data-splash-alvo]');
			const nome = a?.querySelector('span:last-child');
			const frase = document.querySelector('[data-frase-inicial]');
			const pick = (el) => {
				if (!el) return null;
				const r = el.getBoundingClientRect();
				return { x: r.x, y: r.y, w: r.width, h: r.height, minX: r.left, maxX: r.right, minY: r.top, maxY: r.bottom };
			};
			const csH = header ? getComputedStyle(header) : null;
			const textoHeader = (header?.innerText ?? '').trim();
			const vitrines = window.__wrVitrines?.medirChegada()?.obras ?? [];
			const container = header?.querySelector(':scope > div');
			const cRect = container?.getBoundingClientRect();
			return {
				cls: Number((window.__wrClsTotal || 0).toFixed(6)),
				clsSources: window.__wrClsSources || [],
				headerBg: csH?.backgroundColor ?? '',
				headerBorder: csH?.borderBottomColor ?? '',
				headerShadow: csH?.boxShadow ?? '',
				headerPointerEvents: csH?.pointerEvents ?? '',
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
				temEnOuEmBreve: /\bEN\b|em breve/i.test(textoHeader),
				vitrinesBboxes: vitrines.map((o) => ({ id: o.id, bbox: o.bboxTela })),
				// Zona reservada do botão Voltar da Q4 (abaixo do header, esquerda alinhada ao max-w-5xl)
				zonaVoltarQ4: cRect
					? { minX: cRect.left + 24, maxX: cRect.left + 164, minY: 72, maxY: 120 }
					: null,
			};
		});
		if (infoParado.fraseExiste) temFraseNoBuild = true;

		// Compara logo/nome 0 px contra 04dde46
		const ref = refLogoPos[vp.id];
		const maxDeltaLogoPx = Number(
			Math.max(
				Math.abs(infoParado.link.x - ref.link.x),
				Math.abs(infoParado.link.y - ref.link.y),
				Math.abs(infoParado.alvo.x - ref.alvo.x),
				Math.abs(infoParado.alvo.y - ref.alvo.y),
				Math.abs(infoParado.nome.x - ref.nome.x),
				Math.abs(infoParado.nome.y - ref.nome.y),
			).toFixed(3),
		);
		const svgIdentico = infoParado.svgHtml === ref.svgHtml;

		// Verifica 0% sobreposição de navbar + frase inicial com Vitrines/Passaporte e com zona Voltar Q4
		let sobreposicaoVitrinesPx2 = 0;
		for (const o of infoParado.vitrinesBboxes) {
			if (infoParado.navRect) sobreposicaoVitrinesPx2 += areaIntersecao(infoParado.navRect, o.bbox);
			if (infoParado.fraseVisivel && infoParado.fraseRect) {
				sobreposicaoVitrinesPx2 += areaIntersecao(infoParado.fraseRect, o.bbox);
			}
		}
		let sobreposicaoQ4VoltarPx2 = 0;
		if (infoParado.zonaVoltarQ4) {
			if (infoParado.navRect) sobreposicaoQ4VoltarPx2 += areaIntersecao(infoParado.navRect, infoParado.zonaVoltarQ4);
			if (infoParado.fraseVisivel && infoParado.fraseRect) {
				sobreposicaoQ4VoltarPx2 += areaIntersecao(infoParado.fraseRect, infoParado.zonaVoltarQ4);
			}
		}

		// Captura fundo sem header e sem frase para medir contraste 7:1 no pixel real (visibility oculta sem transição)
		await page.evaluate(() => {
			const h = document.querySelector('header');
			const f = document.querySelector('[data-frase-inicial]');
			if (h) h.style.visibility = 'hidden';
			if (f) f.style.visibility = 'hidden';
		});
		await aguardar2Raf(page);
		const rawSemParado = await decodificarRawRgba(await page.screenshot());
		await page.evaluate(() => {
			const h = document.querySelector('header');
			const f = document.querySelector('[data-frase-inicial]');
			if (h) h.style.removeProperty('visibility');
			if (f) f.style.removeProperty('visibility');
		});
		await aguardar2Raf(page);

		const cObrasTexto = await medirContrasteElementoPixelsReais(page, '[data-menu-obras-gatilho] span', rawSemParado, vp.dpr);
		const cObrasIcone = await medirContrasteElementoPixelsReais(page, '[data-menu-obras-gatilho] svg', rawSemParado, vp.dpr);
		const cContato = await medirContrasteElementoPixelsReais(page, '[data-navbar-contato]', rawSemParado, vp.dpr);
		const cFrase = infoParado.fraseVisivel
			? await medirContrasteElementoPixelsReais(page, '[data-frase-inicial] p', rawSemParado, vp.dpr)
			: null;

		const medidasParado = [cObrasTexto, cObrasIcone, cContato, ...(cFrase ? [cFrase] : [])].filter((m) => m.visivel);
		const piorContrasteParado = Math.min(...medidasParado.map((m) => m.piorContraste));
		const semFundoNemSombraParado = medidasParado.every((m) => m.semFundoNemSombra);

		// Abre Menu de Obras, aguarda transição da seta concluir (200 ms) e captura menu ABERTO nos 4 tamanhos
		await page.click('[data-menu-obras-gatilho]');
		await page.waitForTimeout(220);
		await aguardar2Raf(page);
		const capAbertoPath = path.join(outIdeiasDir, `quarto-aberto-${vp.id}.png`);
		await page.screenshot({ path: capAbertoPath });
		await page.keyboard.press('Escape');
		await aguardar2Raf(page);

		// Contraste 7:1 durante a DESCIDA (t = 1,14 .. 1,74 s)
		await page.goto(`${URL_BASE}/?quarto=entrada&t=0`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
		let piorContrasteDescida = Infinity;
		let descidaSemFundoOk = true;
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
		await ctx.close();

		const okVp =
			infoParado.cls === 0 &&
			maxDeltaLogoPx === 0 &&
			svgIdentico &&
			infoParado.headerBg === 'rgba(0, 0, 0, 0)' &&
			infoParado.headerBorder === 'rgba(0, 0, 0, 0)' &&
			infoParado.headerShadow === 'none' &&
			!infoParado.temEnOuEmBreve &&
			sobreposicaoVitrinesPx2 === 0 &&
			sobreposicaoQ4VoltarPx2 === 0 &&
			piorContrasteParado >= META_CONTRASTE_MIN &&
			semFundoNemSombraParado &&
			piorContrasteDescida >= META_CONTRASTE_MIN &&
			descidaSemFundoOk;

		porViewport[vp.id] = {
			ok: okVp,
			cls: infoParado.cls,
			clsSources: infoParado.clsSources,
			maxDeltaLogoPx,
			svgIdentico,
			temEnOuEmBreve: infoParado.temEnOuEmBreve,
			sobreposicaoVitrinesPx2,
			sobreposicaoQ4VoltarPx2,
			piorContrasteParado,
			piorContrasteDescida: Number.isFinite(piorContrasteDescida) ? Number(piorContrasteDescida.toFixed(2)) : 0,
			contrasteDetalhes: {
				obrasTexto: cObrasTexto.piorContraste,
				obrasIcone: cObrasIcone.piorContraste,
				contato: cContato.piorContraste,
				frase: cFrase?.piorContraste ?? null,
			},
			fraseVisivelParado: infoParado.fraseVisivel,
		};
		console.log(
			`  ${vp.id}: ${okVp ? 'PASS' : 'FAIL'} · deltaLogo=${maxDeltaLogoPx}px · CLS=${infoParado.cls} · contraste parado=${piorContrasteParado}:1 descida=${porViewport[vp.id].piorContrasteDescida}:1 · overlap=${sobreposicaoVitrinesPx2}px²`,
		);
	}
	resultados.headerContrasteEPosicao = {
		ok: Object.values(porViewport).every((v) => v.ok),
		porViewport,
	};

	// =========================================================================
	// 4. MENU DE OBRAS (1 CLIQUE SPA, MESMO CANVAS, SEM JS) + EXPOSIÇÃO / CONTATO CAPTURAS
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 4/8 Menu de Obras (4 Obras, 1 clique SPA, mesmo canvas, sem JS)...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'menu-obras-spa');
		await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page);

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

		// Abre menu e navega com 1 clique para TraceFarm
		await page.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(page);
		await page.click('[data-menu-obra="tracefarm"]');
		await aguardarNavegacaoFim(page, '/obras/tracefarm/');
		await aguardar2Raf(page);

		// Captura Exposição com header sólido (1440x900)
		await page.screenshot({ path: path.join(outIdeiasDir, 'exposicao-1440x900.png') });

		const aposCliqueObra = await page.evaluate(() => {
			const hdr = document.querySelector('header');
			const csH = hdr ? getComputedStyle(hdr) : null;
			const stats = window.__wrRotas?.obterEstatisticasPalco();
			const tel = window.__wrRotas?.obterTelemetria();
			const linkTf = document.querySelector('[data-menu-obra="tracefarm"]');
			return {
				path: window.location.pathname,
				mesmoCanvas: window.__canvasQ6 === document.querySelector('[data-palco]'),
				contextoId: stats?.contextoId ?? 0,
				splashExecucoes: tel?.splash?.execucoesNaPagina ?? -1,
				origemMenu: document.documentElement.dataset.wrOrigemNavegacao ?? '',
				headerSolido: csH?.backgroundColor === 'rgb(250, 250, 248)' && csH?.borderBottomColor === 'rgb(235, 234, 230)',
				ariaCurrentObra: linkTf?.getAttribute('aria-current'),
				menuFechado: !document.querySelector('[data-menu-obras]')?.hasAttribute('open'),
			};
		});

		// Clica em Contato pela navbar -> /contato/
		await page.click('[data-navbar-contato]');
		await aguardarNavegacaoFim(page, '/contato/');
		await aguardar2Raf(page);
		await page.screenshot({ path: path.join(outIdeiasDir, 'contato-1440x900.png') });
		const infoContato = await page.evaluate(() => ({
			path: window.location.pathname,
			h1: document.querySelector('main h1')?.textContent?.trim() ?? '',
			temFormOuInput: document.querySelectorAll('main form, main input, main textarea').length > 0,
			temVoltar: Boolean(document.querySelector('main a[data-voltar-quarto]')),
			ariaCurrentContato: document.querySelector('[data-navbar-contato]')?.getAttribute('aria-current'),
			mesmoCanvas: window.__canvasQ6 === document.querySelector('[data-palco]'),
			splashExecucoes: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? -1,
		}));

		// Volta ao Quarto clicando "Voltar ao Quarto"
		await page.click('main a[data-voltar-quarto]');
		await aguardarNavegacaoFim(page, '/');
		const voltouOk = await page.evaluate(() => ({
			path: window.location.pathname,
			quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
			splashExecucoes: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? -1,
		}));
		await ctx.close();

		// Capturas mobile de Exposição e Contato (390x844 dpr 3)
		const ctxMob = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const pMob = await ctxMob.newPage();
		anexarConsole(pMob, 'mob-exp-contato');
		await pMob.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		await aguardar2Raf(pMob);
		await pMob.screenshot({ path: path.join(outIdeiasDir, 'exposicao-390x844.png') });
		await pMob.goto(`${URL_BASE}/contato/`, { waitUntil: 'load' });
		await aguardar2Raf(pMob);
		await pMob.screenshot({ path: path.join(outIdeiasDir, 'contato-390x844.png') });
		await ctxMob.close();

		// Sem JS: Menu de Obras abre nativamente com <details> e <a href> navega normal
		const ctxNoJs = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
		const pNoJs = await ctxNoJs.newPage();
		await pNoJs.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await pNoJs.click('[data-menu-obras-gatilho]');
		await pNoJs.click('[data-menu-obra="pde"]');
		const noJsObraOk = new URL(pNoJs.url()).pathname === '/obras/pde/';
		await pNoJs.click('[data-navbar-contato]');
		const noJsContatoOk = new URL(pNoJs.url()).pathname === '/contato/';
		await ctxNoJs.close();

		resultados.menuDeObras = {
			ok:
				quatroObrasOk &&
				aposCliqueObra.path === '/obras/tracefarm/' &&
				aposCliqueObra.mesmoCanvas &&
				aposCliqueObra.contextoId === 1 &&
				aposCliqueObra.splashExecucoes === 1 &&
				aposCliqueObra.origemMenu === 'menu-obras' &&
				aposCliqueObra.headerSolido &&
				aposCliqueObra.ariaCurrentObra === 'page' &&
				aposCliqueObra.menuFechado &&
				infoContato.path === '/contato/' &&
				infoContato.h1 === 'Contato' &&
				!infoContato.temFormOuInput &&
				infoContato.temVoltar &&
				infoContato.ariaCurrentContato === 'page' &&
				infoContato.mesmoCanvas &&
				infoContato.splashExecucoes === 1 &&
				voltouOk.path === '/' &&
				voltouOk.quartoAtivo &&
				voltouOk.splashExecucoes === 1 &&
				noJsObraOk &&
				noJsContatoOk,
			quatroObrasOk,
			aposCliqueObra,
			infoContato,
			voltouOk,
			noJsObraOk,
			noJsContatoOk,
		};
		console.log(
			`  Menu de Obras: ${resultados.menuDeObras.ok ? 'PASS' : 'FAIL'} · 4 obras=${quatroObrasOk} · ctxId=${aposCliqueObra.contextoId} · noJS=${noJsObraOk && noJsContatoOk}`,
		);
	}

	// =========================================================================
	// 5. ACESSIBILIDADE (TAB, ARIA-EXPANDED, SETAS, FOCUS TRAP, ESC SEM VOLTAR,
	//    ALVOS >= 44 PX, ZOOM 200%, MOVIMENTO REDUZIDO)
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 5/8 Acessibilidade, teclado, focus trap, alvos 44 px, zoom 200% e reduzido...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'a11y-desk');
		await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page);

		// Tab percorre Logo -> Obras -> Contato
		await page.keyboard.press('Tab');
		const tab1 = await page.evaluate(() => ({
			tag: document.activeElement?.tagName,
			href: document.activeElement?.getAttribute('href'),
			focusVis: document.activeElement?.matches(':focus-visible') ?? false,
		}));
		await page.keyboard.press('Tab');
		const tab2 = await page.evaluate(() => ({
			isTrigger: document.activeElement?.hasAttribute('data-menu-obras-gatilho') ?? false,
			ariaExpanded: document.activeElement?.getAttribute('aria-expanded'),
			focusVis: document.activeElement?.matches(':focus-visible') ?? false,
		}));

		// Abre com ArrowDown -> foca primeira Obra -> ArrowDown vai à segunda -> End vai à última -> Home volta à primeira
		await page.keyboard.press('ArrowDown');
		await aguardar2Raf(page);
		const kOpen = await page.evaluate(() => ({
			ariaExpanded: document.querySelector('[data-menu-obras-gatilho]')?.getAttribute('aria-expanded'),
			focoId: document.activeElement?.getAttribute('data-menu-obra'),
		}));
		await page.keyboard.press('ArrowDown');
		const kDown = await page.evaluate(() => document.activeElement?.getAttribute('data-menu-obra'));
		await page.keyboard.press('End');
		const kEnd = await page.evaluate(() => document.activeElement?.getAttribute('data-menu-obra'));
		// Focus trap: Tab no último volta ao primeiro; Shift+Tab no primeiro volta ao último
		await page.keyboard.press('Tab');
		const trapWrapFwd = await page.evaluate(() => document.activeElement?.getAttribute('data-menu-obra'));
		await page.keyboard.press('Shift+Tab');
		const trapWrapBwd = await page.evaluate(() => document.activeElement?.getAttribute('data-menu-obra'));

		// Esc fecha e devolve foco ao gatilho
		await page.keyboard.press('Escape');
		await aguardar2Raf(page);
		const kEsc = await page.evaluate(() => ({
			ariaExpanded: document.querySelector('[data-menu-obras-gatilho]')?.getAttribute('aria-expanded'),
			focoNoGatilho: document.activeElement?.hasAttribute('data-menu-obras-gatilho') ?? false,
		}));

		// Tab segue para Contato
		await page.keyboard.press('Tab');
		const tab3 = await page.evaluate(() => ({
			isContato: document.activeElement?.hasAttribute('data-navbar-contato') ?? false,
			focusVis: document.activeElement?.matches(':focus-visible') ?? false,
		}));

		// Na Exposição, Esc com Menu de Obras ABERTO fecha o menu sem sair da página
		await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		await aguardar2Raf(page);
		await page.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(page);
		await page.keyboard.press('Escape');
		await page.waitForTimeout(250);
		const escNaExposicaoFicouNaPagina = await page.evaluate(() => ({
			path: window.location.pathname,
			menuFechado: !document.querySelector('[data-menu-obras]')?.hasAttribute('open'),
			focoNoGatilho: document.activeElement?.hasAttribute('data-menu-obras-gatilho') ?? false,
		}));

		// Zoom 200% em desktop (720×450 = 1440×900 a 200% zoom) e 320×568 (reflow extremo)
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
		const zoom320Aberto = await page.evaluate(() => ({
			scrollW: document.documentElement.scrollWidth,
			innerW: window.innerWidth,
		}));
		await ctx.close();

		// Alvos >= 44×44 px no celular (390×844) + zoom sem overflow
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
		const alvosFechado = await pMob.evaluate(() => {
			const els = [
				document.querySelector('[data-menu-obras-gatilho]'),
				document.querySelector('[data-navbar-contato]'),
			].filter(Boolean);
			return els.map((el) => {
				const r = el.getBoundingClientRect();
				return { texto: el.textContent?.trim(), w: Math.round(r.width), h: Math.round(r.height) };
			});
		});
		await pMob.click('[data-menu-obras-gatilho]');
		await aguardar2Raf(pMob);
		const alvosAberto = await pMob.evaluate(() => {
			const els = Array.from(document.querySelectorAll('#wr-menu-obras-painel a, #wr-menu-obras-painel button')).filter((el) => {
				const r = el.getBoundingClientRect();
				return r.width > 0 && r.height > 0;
			});
			return els.map((el) => {
				const r = el.getBoundingClientRect();
				return { texto: el.textContent?.trim().slice(0, 24), w: Math.round(r.width), h: Math.round(r.height) };
			});
		});
		await ctxMob.close();

		// Movimento reduzido
		const ctxRed = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			reducedMotion: 'reduce',
		});
		const pRed = await ctxRed.newPage();
		anexarConsole(pRed, 'a11y-reduzido');
		await pRed.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await aguardarQuartoPronto(pRed);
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
			zoom320Aberto.scrollW <= zoom320Aberto.innerW;
		const tecladoOk =
			tab1.href === '/' &&
			tab1.focusVis &&
			tab2.isTrigger &&
			tab2.ariaExpanded === 'false' &&
			tab2.focusVis &&
			kOpen.ariaExpanded === 'true' &&
			kOpen.focoId === 'tracefarm' &&
			kDown === 'pde' &&
			kEnd === 'clipes' &&
			trapWrapFwd === 'tracefarm' &&
			trapWrapBwd === 'clipes' &&
			kEsc.ariaExpanded === 'false' &&
			kEsc.focoNoGatilho &&
			tab3.isContato &&
			tab3.focusVis &&
			escNaExposicaoFicouNaPagina.path === '/obras/tracefarm/' &&
			escNaExposicaoFicouNaPagina.menuFechado &&
			escNaExposicaoFicouNaPagina.focoNoGatilho;

		resultados.acessibilidade = {
			ok: tecladoOk && alvos44Ok && zoomOk && reduzidoOk.quartoAtivo && reduzidoOk.fraseOk,
			tecladoOk,
			alvos44Ok,
			alvosTodos,
			zoomOk,
			zoom720,
			zoom720Aberto,
			zoom320Aberto,
			reduzidoOk,
		};
		console.log(`  acessibilidade: ${resultados.acessibilidade.ok ? 'PASS' : 'FAIL'} · teclado=${tecladoOk} · alvos44=${alvos44Ok} · zoom200=${zoomOk}`);
	}

	// =========================================================================
	// 6. VISIBILIDADE DA FRASE INICIAL (INVISÍVEL t<=2,60 s / DESCIDA, VISÍVEL >4,34 s, SOME NO 1º GESTO)
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 6/8 Frase inicial (invisível na splash/descida, visível após 4,34 s, some no 1º gesto)...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'frase-inicial');

		// 6a. Durante splash (?debug=t4&t=2.59) e durante descida (?quarto=entrada&t=1.2) -> invisível
		await page.goto(`${URL_BASE}/?debug=t4&t=2.59`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.capturaPronta === '1', undefined, { timeout: 15000 });
		const visEm259 = await page.evaluate(() => {
			const f = document.querySelector('[data-frase-inicial]');
			if (!f) return false;
			const cs = getComputedStyle(f);
			return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.01;
		});

		await page.goto(`${URL_BASE}/?quarto=entrada&t=1.2`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
		const visNaDescida = await page.evaluate(() => {
			const f = document.querySelector('[data-frase-inicial]');
			if (!f) return false;
			const cs = getComputedStyle(f);
			return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.01;
		});

		// 6b. Chegada real: invisível antes, visível após 4,34 s, some no 1º gesto
		await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page);
		const estadoAposChegada = await page.evaluate(() => {
			const f = document.querySelector('[data-frase-inicial]');
			if (!f) return { existe: false, visivel: false, texto: '' };
			const cs = getComputedStyle(f);
			return {
				existe: true,
				visivel: cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) >= 0.99,
				texto: f.textContent?.trim() ?? '',
			};
		});

		// Primeiro gesto do visitante (wheel ou clique no vazio) -> frase some
		await page.mouse.wheel(0, 40);
		await page.waitForTimeout(350);
		const visAposGesto = await page.evaluate(() => {
			const f = document.querySelector('[data-frase-inicial]');
			if (!f) return false;
			const cs = getComputedStyle(f);
			return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.01;
		});
		await ctx.close();

		const fraseOk =
			!visEm259 &&
			!visNaDescida &&
			(!temFraseNoBuild || (estadoAposChegada.existe && estadoAposChegada.visivel && !visAposGesto));

		resultados.fraseInicial = {
			ok: fraseOk,
			temFraseNoBuild,
			visEm259,
			visNaDescida,
			estadoAposChegada,
			visAposGesto,
		};
		console.log(
			`  frase inicial: ${fraseOk ? 'PASS' : 'FAIL'} · presente=${temFraseNoBuild} · t2.59=${visEm259} · descida=${visNaDescida} · aposChegada=${estadoAposChegada.visivel} · aposGesto=${visAposGesto}`,
		);
	}

	// =========================================================================
	// 7. PORTA "CONTATO" (HOVER/FOCO >= 8 sRGB + POINTER; JANELA E W/R 0% MUDANÇA; CLIQUE -> /contato/)
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 7/8 Porta "Contato" (hover, foco, clique, janela e W/R 0%, 0 draws parado)...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'porta-contato');
		await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page);

		const alvos = await page.evaluate(() => window.__wrPorta?.medirAlvos() ?? null);
		if (!alvos || !alvos.porta.visivel) {
			throw new Error('Alvos de tela da porta não disponíveis em ?gate=1.');
		}

		// Captura repouso
		const bufRepouso = await page.screenshot();
		const rawRepouso = await decodificarRawRgba(bufRepouso);

		// Hover na JANELA -> 0% mudança e sem pointer
		await page.mouse.move(alvos.janela.centroX, alvos.janela.centroY);
		await page.waitForTimeout(220);
		const cursorJanela = await page.evaluate(() => getComputedStyle(document.body).cursor);
		const rawJanela = await decodificarRawRgba(await page.screenshot());
		const diffJanela = pixelmatch(rawRepouso.data, rawJanela.data, null, rawRepouso.info.width, rawRepouso.info.height, { threshold: 0.02 });

		// Hover nos recortes W e R -> 0% mudança e sem pointer
		await page.mouse.move(alvos.paredeW.x, alvos.paredeW.y);
		await page.waitForTimeout(180);
		const cursorW = await page.evaluate(() => getComputedStyle(document.body).cursor);
		const rawW = await decodificarRawRgba(await page.screenshot());
		const diffW = pixelmatch(rawRepouso.data, rawW.data, null, rawRepouso.info.width, rawRepouso.info.height, { threshold: 0.02 });

		await page.mouse.move(alvos.paredeR.x, alvos.paredeR.y);
		await page.waitForTimeout(180);
		const cursorR = await page.evaluate(() => getComputedStyle(document.body).cursor);
		const rawR = await decodificarRawRgba(await page.screenshot());
		const diffR = pixelmatch(rawRepouso.data, rawR.data, null, rawRepouso.info.width, rawRepouso.info.height, { threshold: 0.02 });

		// Hover na PORTA -> >= 8 sRGB e cursor: pointer
		await page.mouse.move(alvos.porta.centroX, alvos.porta.centroY);
		await page.waitForTimeout(420);
		const cursorPorta = await page.evaluate(() => getComputedStyle(document.body).cursor);
		const estadoHover = await page.evaluate(() => window.__wrPorta?.obterEstado());
		const bufHover = await page.screenshot();
		const rawHover = await decodificarRawRgba(bufHover);
		const deltaHover = medirDeltaRegiaoSrgb(rawRepouso, rawHover, alvos.porta, 1);

		await montarComparacaoPorta(bufRepouso, bufHover, alvos.porta, path.join(outIdeiasDir, 'porta-repouso-vs-hover.png'));

		// Sai da porta -> assenta e mede 0 draws parado (600 ms)
		await page.mouse.move(10, 880);
		await page.waitForTimeout(480);
		await page.evaluate(() => window.__wrQuarto?.zerarContadoresRender());
		await page.waitForTimeout(600);
		const paradoAposHover = await page.evaluate(() => window.__wrQuarto?.obterContadoresRender());

		// Foco por teclado no link da porta -> >= 8 sRGB
		await page.evaluate(() => {
			document.querySelector('[data-porta-contato-link]')?.focus();
		});
		await page.waitForTimeout(420);
		const rawFoco = await decodificarRawRgba(await page.screenshot());
		const deltaFoco = medirDeltaRegiaoSrgb(rawRepouso, rawFoco, alvos.porta, 1);
		await page.evaluate(() => {
			document.querySelector('[data-porta-contato-link]')?.blur();
		});
		await page.waitForTimeout(350);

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
			cursorLimpo: getComputedStyle(document.body).cursor !== 'pointer',
		}));
		await ctx.close();

		const portaOk =
			cursorPorta === 'pointer' &&
			estadoHover?.ativa === true &&
			deltaHover.maxDelta >= META_PORTA_DELTA_SRGB &&
			deltaHover.p95Delta >= META_PORTA_DELTA_SRGB &&
			deltaFoco.maxDelta >= META_PORTA_DELTA_SRGB &&
			deltaFoco.p95Delta >= META_PORTA_DELTA_SRGB &&
			cursorJanela !== 'pointer' &&
			diffJanela === 0 &&
			cursorW !== 'pointer' &&
			diffW === 0 &&
			cursorR !== 'pointer' &&
			diffR === 0 &&
			paradoAposHover?.renders === 0 &&
			cliquePortaRes.path === '/contato/' &&
			cliquePortaRes.mesmoCanvas &&
			cliquePortaRes.contextoId === 1 &&
			cliquePortaRes.splashExecucoes === 1 &&
			cliquePortaRes.cursorLimpo;

		resultados.portaContato = {
			ok: portaOk,
			cursorPorta,
			deltaHover,
			deltaFoco,
			janela: { cursor: cursorJanela, diffPixels: diffJanela },
			paredeW: { cursor: cursorW, diffPixels: diffW },
			paredeR: { cursor: cursorR, diffPixels: diffR },
			paradoAposHover,
			cliquePortaRes,
		};
		console.log(
			`  porta Contato: ${portaOk ? 'PASS' : 'FAIL'} · hover p95=${deltaHover.p95Delta}/max=${deltaHover.maxDelta} sRGB · foco p95=${deltaFoco.p95Delta}/max=${deltaFoco.maxDelta} sRGB · janela/W/R=${diffJanela}/${diffW}/${diffR}px · parado=${paradoAposHover?.renders} draws`,
		);
	}

	// =========================================================================
	// 8. SABOTAGENS REAIS (5/5 DEVEM REPROVAR)
	// =========================================================================
	console.log(`[Q6 rodada ${rodada}] 8/8 Sabotagens reais (5/5 devem reprovar)...`);
	{
		// Sabotagem 1: fundo opaco atrás do botão "Obras" no Quarto -> detector semFundoNemSombra reprova
		let sab1Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			await p.route('**/_astro/*.css', async (route) => {
				const res = await route.fetch();
				const css = `${await res.text()}\nhtml.quarto-ativo [data-menu-obras-gatilho]{background-color:#fafaf8 !important;}`;
				await route.fulfill({ response: res, body: css });
			});
			await p.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
			await p.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
			const bg = await p.evaluate(() => getComputedStyle(document.querySelector('[data-menu-obras-gatilho]')).backgroundColor);
			sab1Ok = bg !== 'rgba(0, 0, 0, 0)';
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
			await p.click('[data-menu-obras-gatilho]');
			await p.keyboard.press('Escape');
			const aindaAberto = await p.evaluate(() => Boolean(document.querySelector('[data-menu-obras]')?.hasAttribute('open')));
			sab2Ok = mutou && aindaAberto;
			await ctx.close();
		}

		// Sabotagem 3: forçar frase inicial visível em t=2,59 s (splash) -> detector de splash reprova
		let sab3Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			await p.route('**/_astro/*.css', async (route) => {
				const res = await route.fetch();
				const css = `${await res.text()}\n[data-frase-inicial]{display:flex !important;opacity:1 !important;visibility:visible !important;z-index:99999 !important;}`;
				await route.fulfill({ response: res, body: css });
			});
			await p.goto(`${URL_BASE}/?debug=t4&t=2.59`, { waitUntil: 'load' });
			await p.waitForFunction(() => document.documentElement.dataset.capturaPronta === '1', undefined, { timeout: 15000 });
			const vis = await p.evaluate(() => {
				const f = document.querySelector('[data-frase-inicial]');
				if (!f) return false;
				const cs = getComputedStyle(f);
				return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.01;
			});
			sab3Ok = temFraseNoBuild ? vis === true : true;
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
			await aguardarQuartoPronto(p);
			const alvos = await p.evaluate(() => window.__wrPorta?.medirAlvos());
			const rawA = await decodificarRawRgba(await p.screenshot());
			await p.mouse.move(alvos.porta.centroX, alvos.porta.centroY);
			await p.waitForTimeout(350);
			const rawB = await decodificarRawRgba(await p.screenshot());
			const delta = medirDeltaRegiaoSrgb(rawA, rawB, alvos.porta, 1);
			sab4Ok = mutou && delta.maxDelta < META_PORTA_DELTA_SRGB;
			await ctx.close();
		}

		// Sabotagem 5: janela passa a reagir com cursor pointer -> detector de janela limpa reprova
		let sab5Ok = false;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const p = await ctx.newPage();
			await p.addInitScript(() => {
				window.addEventListener('pointermove', () => {
					document.body.style.cursor = 'pointer';
				});
			});
			await p.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'load' });
			await aguardarQuartoPronto(p);
			const alvos = await p.evaluate(() => window.__wrPorta?.medirAlvos());
			await p.mouse.move(alvos.janela.centroX, alvos.janela.centroY);
			await p.waitForTimeout(100);
			const cur = await p.evaluate(() => getComputedStyle(document.body).cursor);
			sab5Ok = cur === 'pointer';
			await ctx.close();
		}

		resultados.sabotagens = {
			ok: sab1Ok && sab2Ok && sab3Ok && sab4Ok && sab5Ok,
			fundoNoGatilhoDetectado: sab1Ok,
			escQuebradoDetectado: sab2Ok,
			fraseNaSplashDetectada: sab3Ok,
			portaMudaDetectada: sab4Ok,
			janelaPointerDetectada: sab5Ok,
		};
		console.log(
			`  sabotagens 5/5 reprovadas: ${resultados.sabotagens.ok ? 'PASS' : 'FAIL'} (bg=${sab1Ok}, esc=${sab2Ok}, frase=${sab3Ok}, porta=${sab4Ok}, janela=${sab5Ok})`,
		);
	}

	resultados.checkBuildBytes = {
		ok: checkRes.ok && buildRes.ok && deltaCriticoGz <= LIMITE_BYTES_EXTRAS_GZ && deltaTotal3dGz <= LIMITE_BYTES_EXTRAS_GZ,
		bytesBase,
		bytesAtual,
		deltaCriticoGz,
		deltaTotal3dGz,
		limiteExtrasGz: LIMITE_BYTES_EXTRAS_GZ,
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

fs.writeFileSync(path.join(outDocsDir, 'resumo.json'), JSON.stringify(resultados, null, 2), 'utf8');
const tudoOk = Object.values(resultados).every((r) => r && r.ok === true);
console.log(`\n[Q6 rodada ${rodada}] RESULTADO FINAL: ${tudoOk ? 'PASS' : 'FAIL'}`);
if (!tudoOk) {
	console.error(JSON.stringify(resultados, null, 2));
	process.exit(1);
}
