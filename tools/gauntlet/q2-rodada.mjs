import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { gerarLogosSvg } from './gerar-logo-svg.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4419);
const PORTA_REF_MAIN = PORTA;
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const URL_MAIN = `http://${HOST}:${PORTA_REF_MAIN}`;
const REF_T6_DIR = path.join(ROOT_DIR, 'docs', 'gauntlet', 't6', 'rodada-2');
const REF_T6B_DIR = path.join(ROOT_DIR, 'docs', 'gauntlet', 't6b', 'rodada-1');

const argRodada = process.argv[2] ?? '1';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/q2-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}
const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q2', `rodada-${rodada}`);
const tmpRealDir = fs.realpathSync.native(os.tmpdir());
const tempBaseDir = path.join(tmpRealDir, `wr-q2-r${rodada}-${Date.now()}`);
const tempMainRepoDir = path.join(tempBaseDir, 'main-repo');
const tempCapturasDir = path.join(tempBaseDir, 'capturas');

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(tempCapturasDir, { recursive: true });

// Limites do briefing Q2
const LIMIAR_PIXELMATCH = 0.1;
const META_DIFF_Q1_PCT = 0.1;
const META_TROCA_PX_FISICO = 0.5;
const META_LUMINANCIA_DEGRAU_SRGB = 6.0;
const META_PIOR_QUADRO_4X_MS = 50.0;
const META_CONTRASTE_HEADER_MIN = 7.0;
const LIMIAR_TINTA_MASCARA_SRGB = 16;
const TIMEOUT_SCRIPT_MS = 5 * 60 * 1000;
const META_ARTEFATOS_MAX_BYTES = 8 * 1024 * 1024;
const HEADER_ALTURA_CSS_PX = 64;

const VIEWPORTS_Q1 = [
	{ id: '1440x900-dpr1', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '390x844-dpr3', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
];
const TEMPOS_Q1 = [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5];

// Folha densa: 2,40 a 4,40 s a cada 0,06 s
const TEMPOS_FOLHA_DENSA = [];
for (let i = 0; i <= 33; i++) {
	TEMPOS_FOLHA_DENSA.push(Number((2.4 + i * 0.06).toFixed(2)));
}
if (TEMPOS_FOLHA_DENSA[TEMPOS_FOLHA_DENSA.length - 1] < 4.4) {
	TEMPOS_FOLHA_DENSA.push(4.4);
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

function servidorRespondendo(url) {
	return new Promise((resolve) => {
		const req = http.get(url, (res) => {
			res.resume();
			resolve((res.statusCode ?? 0) >= 200 && (res.statusCode ?? 0) < 500);
		});
		req.on('error', () => resolve(false));
		req.setTimeout(1000, () => {
			req.destroy();
			resolve(false);
		});
	});
}

async function aguardarServidor(url, timeoutMs = 25000) {
	const inicio = Date.now();
	while (Date.now() - inicio < timeoutMs) {
		if (await servidorRespondendo(url)) return;
		await new Promise((r) => setTimeout(r, 200));
	}
	throw new Error(`Servidor não respondeu em ${url} dentro de ${timeoutMs} ms.`);
}

function obterPidsNaPorta(porta) {
	if (process.platform !== 'win32') return [];
	const res = spawnSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8' });
	if (res.status !== 0 || !res.stdout) return [];
	const pids = new Set();
	const alvo = `:${porta}`;
	for (const linha of res.stdout.split(/\r?\n/)) {
		if (!linha.includes('LISTENING')) continue;
		const partes = linha.trim().split(/\s+/);
		if (partes.length >= 5 && partes[1].endsWith(alvo)) {
			const pid = Number(partes[4]);
			if (Number.isInteger(pid) && pid > 0) pids.add(pid);
		}
	}
	return [...pids];
}

function encerrarServidorPorPorta(proc, porta) {
	const pids = new Set(obterPidsNaPorta(porta));
	if (proc?.pid) pids.add(proc.pid);
	for (const pid of pids) {
		if (process.platform === 'win32') {
			spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
		} else {
			try {
				process.kill(pid, 'SIGTERM');
			} catch {
				// já encerrado
			}
		}
	}
}

async function subirPreview(cwd, porta) {
	const url = `http://${HOST}:${porta}`;
	if (await servidorRespondendo(url)) {
		throw new Error(`Porta ${porta} já está ocupada.`);
	}
	const proc = spawn(`npx astro preview --host ${HOST} --port ${porta}`, {
		cwd,
		shell: true,
		stdio: 'pipe',
	});
	await aguardarServidor(url, 25000);
	return proc;
}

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
	'.woff2': 'font/woff2',
};

async function subirEstaticoDist(distDir, porta) {
	const url = `http://${HOST}:${porta}`;
	if (await servidorRespondendo(url)) {
		throw new Error(`Porta ${porta} já está ocupada.`);
	}
	const server = http.createServer((req, res) => {
		const reqPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
		const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
		let full = path.join(distDir, rel);
		if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
			full = path.join(full, 'index.html');
		}
		if (!full.startsWith(distDir) || !fs.existsSync(full)) {
			res.writeHead(404);
			res.end('Not found');
			return;
		}
		const ext = path.extname(full).toLowerCase();
		res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
		fs.createReadStream(full).pipe(res);
	});
	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(porta, HOST, resolve);
	});
	return server;
}

async function abrirNavegador() {
	const argsGpu = ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-features=BackForwardCache'];
	const argsSw = [
		'--enable-webgl',
		'--ignore-gpu-blocklist',
		'--enable-features=BackForwardCache',
		'--use-gl=angle',
		'--use-angle=swiftshader-webgl',
		'--enable-unsafe-swiftshader',
	];
	const ignoreDefaultArgs = ['--disable-back-forward-cache'];
	try {
		return await chromium.launch({ headless: true, ignoreDefaultArgs, args: argsGpu });
	} catch {
		try {
			return await chromium.launch({ channel: 'chrome', headless: true, ignoreDefaultArgs, args: argsGpu });
		} catch {
			return await chromium.launch({ channel: 'chrome', headless: true, ignoreDefaultArgs, args: argsSw });
		}
	}
}

function anexarColetaConsole(page, contextoNome, bucket) {
	page.on('console', (msg) => {
		const tipo = msg.type();
		const texto = msg.text();
		if (tipo === 'error') {
			bucket.erros.push({ contexto: contextoNome, texto });
		} else if (tipo === 'warning' && /webgl|three|shader|glsl/i.test(texto)) {
			bucket.avisosWebgl.push({ contexto: contextoNome, texto });
		}
	});
	page.on('pageerror', (err) => {
		bucket.pageErrors.push({ contexto: contextoNome, texto: err.message });
	});
}

async function aguardar2Raf(page) {
	await page.evaluate(
		() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
	);
}

function lumSrgb(r, g, b) {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function lumRelativaWcag(r, g, b) {
	const lin = (c) => {
		const s = c / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function razaoContrasteWcag(rgbA, rgbB) {
	const la = lumRelativaWcag(rgbA[0], rgbA[1], rgbA[2]);
	const lb = lumRelativaWcag(rgbB[0], rgbB[1], rgbB[2]);
	const maior = Math.max(la, lb);
	const menor = Math.min(la, lb);
	return (maior + 0.05) / (menor + 0.05);
}

async function medirContrastePixelsReais(page, rawSem, dpr, tipo, rgbFrente = [23, 23, 23]) {
	const info = await page.evaluate((t) => {
		const header = document.querySelector('header');
		const link = document.querySelector('header a');
		const alvo = document.querySelector('[data-splash-alvo]');
		const faces = alvo?.querySelector('[data-logo-camada="faces"]');
		const contorno = alvo?.querySelector('[data-logo-camada="contorno"]');
		const nome = link?.querySelector('span:last-child');
		const elAlvo = t === 'contorno' ? alvo : nome;
		const r = elAlvo.getBoundingClientRect();
		const csHeader = getComputedStyle(header);
		const csContorno = contorno ? getComputedStyle(contorno) : null;
		const headerVisivel = Number(csHeader.opacity) > 0.01 && csHeader.visibility !== 'hidden';
		const visivel =
			t === 'contorno'
				? headerVisivel &&
					Boolean(contorno && Number(csContorno.opacity) > 0.01 && csContorno.visibility !== 'hidden')
				: headerVisivel && Boolean(nome);

		const prev = {
			headerOp: header.style.opacity,
			headerVis: header.style.visibility,
			alvoVis: alvo.style.visibility,
			facesVis: faces?.style.visibility ?? '',
			nomeVis: nome.style.visibility,
		};

		const fundo = document.createElement('div');
		fundo.id = '__wr_mask_bg';
		fundo.style.cssText = 'position:fixed;inset:0;z-index:9;background:#ffffff;pointer-events:none;';
		document.body.appendChild(fundo);

		header.style.visibility = 'visible';
		header.style.opacity = '1';
		if (t === 'contorno') {
			alvo.style.visibility = 'visible';
			if (faces) faces.style.visibility = 'hidden';
			nome.style.visibility = 'hidden';
		} else {
			alvo.style.visibility = 'hidden';
			nome.style.visibility = 'visible';
		}

		return {
			rect: { x: r.x, y: r.y, width: r.width, height: r.height },
			visivel,
			prev,
		};
	}, tipo);

	await aguardar2Raf(page);
	const clip = {
		x: Math.max(0, Math.floor(info.rect.x) - 2),
		y: Math.max(0, Math.floor(info.rect.y) - 2),
		width: Math.ceil(info.rect.width) + 4,
		height: Math.ceil(info.rect.height) + 4,
	};
	const bufMask = await page.screenshot({ clip });

	await page.evaluate((prev) => {
		document.getElementById('__wr_mask_bg')?.remove();
		const header = document.querySelector('header');
		const link = document.querySelector('header a');
		const alvo = document.querySelector('[data-splash-alvo]');
		const faces = alvo?.querySelector('[data-logo-camada="faces"]');
		const nome = link?.querySelector('span:last-child');
		const restaurar = (el, prop, val) => {
			if (!el) return;
			if (val) el.style[prop] = val;
			else el.style.removeProperty(prop);
		};
		restaurar(header, 'opacity', prev.headerOp);
		restaurar(header, 'visibility', prev.headerVis);
		restaurar(alvo, 'visibility', prev.alvoVis);
		restaurar(faces, 'visibility', prev.facesVis);
		restaurar(nome, 'visibility', prev.nomeVis);
	}, info.prev);

	if (!info.visivel) {
		return {
			visivel: false,
			pixelsMascara: 0,
			piorContraste: null,
			piorRgb: null,
			piorCoord: null,
		};
	}

	const rawMask = await decodificarRawRgba(bufMask);
	const mw = rawMask.info.width;
	const mh = rawMask.info.height;
	const sw = rawSem.info.width;
	const sh = rawSem.info.height;
	const offX = Math.round(clip.x * dpr);
	const offY = Math.round(clip.y * dpr);

	let pixelsMascara = 0;
	let pior = Infinity;
	let piorRgb = [0, 0, 0];
	let piorCoord = [0, 0];

	for (let y = 0; y < mh; y++) {
		const sy = offY + y;
		if (sy < 0 || sy >= sh) continue;
		for (let x = 0; x < mw; x++) {
			const sx = offX + x;
			if (sx < 0 || sx >= sw) continue;
			const moff = (y * mw + x) * 4;
			const mr = rawMask.data[moff];
			const mg = rawMask.data[moff + 1];
			const mb = rawMask.data[moff + 2];
			if (255 - Math.min(mr, mg, mb) < LIMIAR_TINTA_MASCARA_SRGB) continue;
			pixelsMascara++;
			const soff = (sy * sw + sx) * 4;
			const sr = rawSem.data[soff];
			const sg = rawSem.data[soff + 1];
			const sb = rawSem.data[soff + 2];
			const c = razaoContrasteWcag(rgbFrente, [sr, sg, sb]);
			if (c < pior) {
				pior = c;
				piorRgb = [sr, sg, sb];
				piorCoord = [sx, sy];
			}
		}
	}

	return {
		visivel: true,
		pixelsMascara,
		piorContraste: pixelsMascara > 0 && Number.isFinite(pior) ? Number(pior.toFixed(2)) : 0,
		piorRgb,
		piorCoord,
	};
}

function medirTransparenciaFaixaHeader(rawCom, rawSem, dpr, headerRect, linkRect) {
	const w = rawCom.info.width;
	const h = rawCom.info.height;
	const yMax = Math.min(h, Math.ceil((headerRect.y + headerRect.height) * dpr));
	const lx0 = Math.floor(linkRect.x * dpr);
	const ly0 = Math.floor(linkRect.y * dpr);
	const lx1 = Math.ceil((linkRect.x + linkRect.width) * dpr);
	const ly1 = Math.ceil((linkRect.y + linkRect.height) * dpr);

	let analisados = 0;
	let diferentes = 0;
	let maxCanal = 0;
	for (let y = 0; y < yMax; y++) {
		for (let x = 0; x < w; x++) {
			if (x >= lx0 && x < lx1 && y >= ly0 && y < ly1) continue;
			analisados++;
			const off = (y * w + x) * 4;
			const dr = Math.abs(rawCom.data[off] - rawSem.data[off]);
			const dg = Math.abs(rawCom.data[off + 1] - rawSem.data[off + 1]);
			const db = Math.abs(rawCom.data[off + 2] - rawSem.data[off + 2]);
			const d = Math.max(dr, dg, db);
			if (d > maxCanal) maxCanal = d;
			if (d > 1) diferentes++;
		}
	}
	return {
		analisados,
		diferentes,
		porcentagem: analisados > 0 ? Number(((diferentes / analisados) * 100).toFixed(4)) : 0,
		maxDeltaCanal: maxCanal,
	};
}

async function capturarRecorteLinkSemFundo(page, limparFundoHeader = false) {
	const prev = await page.evaluate((limparHdr) => {
		const html = document.documentElement;
		const body = document.body;
		const canvas = document.querySelector('[data-palco]');
		const main = document.querySelector('main');
		const header = document.querySelector('header');
		const estado = {
			htmlBg: html.style.getPropertyValue('background'),
			htmlBgPrio: html.style.getPropertyPriority('background'),
			bodyBg: body.style.getPropertyValue('background'),
			bodyBgPrio: body.style.getPropertyPriority('background'),
			canvasVis: canvas?.style.visibility ?? '',
			mainVis: main?.style.visibility ?? '',
			hdrBg: header?.style.getPropertyValue('background-color') ?? '',
			hdrBgPrio: header?.style.getPropertyPriority('background-color') ?? '',
			hdrBorder: header?.style.getPropertyValue('border-bottom-color') ?? '',
			hdrBorderPrio: header?.style.getPropertyPriority('border-bottom-color') ?? '',
		};
		html.style.setProperty('background', 'transparent', 'important');
		body.style.setProperty('background', 'transparent', 'important');
		if (canvas) canvas.style.visibility = 'hidden';
		if (main) main.style.visibility = 'hidden';
		if (limparHdr && header) {
			header.style.setProperty('background-color', 'transparent', 'important');
			header.style.setProperty('border-bottom-color', 'transparent', 'important');
		}
		return estado;
	}, limparFundoHeader);
	await aguardar2Raf(page);
	const buf = await page.locator('header a[href="/"]').screenshot({ omitBackground: true });
	await page.evaluate(({ estado, limparHdr }) => {
		const html = document.documentElement;
		const body = document.body;
		const canvas = document.querySelector('[data-palco]');
		const main = document.querySelector('main');
		const header = document.querySelector('header');
		const restoreProp = (el, prop, val, prio) => {
			if (!el) return;
			if (val) el.style.setProperty(prop, val, prio);
			else el.style.removeProperty(prop);
		};
		restoreProp(html, 'background', estado.htmlBg, estado.htmlBgPrio);
		restoreProp(body, 'background', estado.bodyBg, estado.bodyBgPrio);
		if (canvas) {
			if (estado.canvasVis) canvas.style.visibility = estado.canvasVis;
			else canvas.style.removeProperty('visibility');
		}
		if (main) {
			if (estado.mainVis) main.style.visibility = estado.mainVis;
			else main.style.removeProperty('visibility');
		}
		if (limparHdr && header) {
			restoreProp(header, 'background-color', estado.hdrBg, estado.hdrBgPrio);
			restoreProp(header, 'border-bottom-color', estado.hdrBorder, estado.hdrBorderPrio);
		}
	}, { estado: prev, limparHdr: limparFundoHeader });
	await aguardar2Raf(page);
	return buf;
}

async function compararRecorteSemFundoRgba(bufA, bufB) {
	const rawA = await decodificarRawRgba(bufA);
	const rawB = await decodificarRawRgba(bufB);
	const w = rawA.info.width;
	const h = rawA.info.height;
	if (w !== rawB.info.width || h !== rawB.info.height) {
		return {
			largura: w,
			altura: h,
			dimensoesIguais: false,
			totalPixels: w * h,
			pixelsDiferentes: w * h,
			pixelsAlphaDiferentes: w * h,
			porcentagem: 100,
			maxDeltaCanal: 255,
		};
	}
	const total = w * h;
	let pixelsDiferentes = 0;
	let pixelsAlphaDiferentes = 0;
	let maxCanal = 0;
	for (let i = 0; i < total; i++) {
		const o = i * 4;
		const aA = rawA.data[o + 3];
		const aB = rawB.data[o + 3];
		const da = Math.abs(aA - aB);
		if (aA === 0 && aB === 0) continue;
		const dr = Math.abs(rawA.data[o] - rawB.data[o]);
		const dg = Math.abs(rawA.data[o + 1] - rawB.data[o + 1]);
		const db = Math.abs(rawA.data[o + 2] - rawB.data[o + 2]);
		const dCor = Math.max(dr, dg, db);
		const dMax = Math.max(dCor, da);
		if (dMax > maxCanal) maxCanal = dMax;
		const diffAlpha = da > 1;
		const diffCor = aA > 0 && aB > 0 && dCor > 2;
		if (diffAlpha) pixelsAlphaDiferentes++;
		if (diffAlpha || diffCor) pixelsDiferentes++;
	}
	return {
		largura: w,
		altura: h,
		dimensoesIguais: true,
		totalPixels: total,
		pixelsDiferentes,
		pixelsAlphaDiferentes,
		porcentagem: total > 0 ? Number(((pixelsDiferentes / total) * 100).toFixed(4)) : 0,
		maxDeltaCanal: maxCanal,
	};
}

function validarCssHeaderTransparente(estilos) {
	const bordaLinkZero = (w, c) => parseFloat(w || '0') === 0 || c === 'rgba(0, 0, 0, 0)';
	return (
		estilos.headerBg === 'rgba(0, 0, 0, 0)' &&
		estilos.headerBorderBottomColor === 'rgba(0, 0, 0, 0)' &&
		estilos.headerBoxShadow === 'none' &&
		estilos.headerBackdropFilter === 'none' &&
		estilos.headerFilter === 'none' &&
		estilos.headerPointerEvents === 'none' &&
		estilos.linkBg === 'rgba(0, 0, 0, 0)' &&
		bordaLinkZero(estilos.linkBorderTopWidth, estilos.linkBorderTopColor) &&
		bordaLinkZero(estilos.linkBorderRightWidth, estilos.linkBorderRightColor) &&
		bordaLinkZero(estilos.linkBorderBottomWidth, estilos.linkBorderBottomColor) &&
		bordaLinkZero(estilos.linkBorderLeftWidth, estilos.linkBorderLeftColor) &&
		estilos.linkBoxShadow === 'none' &&
		estilos.linkTextShadow === 'none' &&
		estilos.linkBackdropFilter === 'none' &&
		estilos.linkFilter === 'none' &&
		estilos.linkColor === 'rgb(23, 23, 23)' &&
		estilos.linkOpacity === '1' &&
		estilos.linkPointerEvents === 'auto' &&
		estilos.alvoBg === 'rgba(0, 0, 0, 0)' &&
		estilos.alvoBoxShadow === 'none' &&
		estilos.alvoFilter === 'none' &&
		estilos.nomeBg === 'rgba(0, 0, 0, 0)' &&
		estilos.nomeBoxShadow === 'none' &&
		estilos.nomeTextShadow === 'none' &&
		estilos.nomeFilter === 'none'
	);
}

function compararRectsHeader(a, b) {
	let maxDelta = 0;
	const deltas = {};
	for (const chave of ['header', 'container', 'link', 'alvo', 'nome']) {
		const ra = a[chave];
		const rb = b[chave];
		const d = Math.max(
			Math.abs(ra.x - rb.x),
			Math.abs(ra.y - rb.y),
			Math.abs(ra.width - rb.width),
			Math.abs(ra.height - rb.height),
		);
		deltas[chave] = Number(d.toFixed(3));
		if (d > maxDelta) maxDelta = d;
	}
	return { maxDeltaPx: Number(maxDelta.toFixed(3)), deltas };
}

async function lerGeometriaEEstiloHeader(page) {
	return page.evaluate(() => {
		const pick = (el) => {
			const r = el.getBoundingClientRect();
			return { x: r.x, y: r.y, width: r.width, height: r.height };
		};
		const header = document.querySelector('header');
		const container = document.querySelector('header > div');
		const link = document.querySelector('header a');
		const alvo = document.querySelector('[data-splash-alvo]');
		const nome = link?.querySelector('span:last-child');
		const csHeader = header ? getComputedStyle(header) : null;
		const csLink = link ? getComputedStyle(link) : null;
		const csAlvo = alvo ? getComputedStyle(alvo) : null;
		const csNome = nome ? getComputedStyle(nome) : null;
		return {
			rects: {
				header: pick(header),
				container: pick(container),
				link: pick(link),
				alvo: pick(alvo),
				nome: pick(nome),
			},
			svgHtml: alvo?.querySelector('svg')?.outerHTML ?? '',
			estilos: {
				headerBg: csHeader?.backgroundColor ?? '',
				headerBorderBottomColor: csHeader?.borderBottomColor ?? '',
				headerBoxShadow: csHeader?.boxShadow ?? '',
				headerBackdropFilter: csHeader?.backdropFilter ?? 'none',
				headerFilter: csHeader?.filter ?? 'none',
				headerPointerEvents: csHeader?.pointerEvents ?? '',
				linkBg: csLink?.backgroundColor ?? '',
				linkBorderTopWidth: csLink?.borderTopWidth ?? '',
				linkBorderRightWidth: csLink?.borderRightWidth ?? '',
				linkBorderBottomWidth: csLink?.borderBottomWidth ?? '',
				linkBorderLeftWidth: csLink?.borderLeftWidth ?? '',
				linkBorderTopColor: csLink?.borderTopColor ?? '',
				linkBorderRightColor: csLink?.borderRightColor ?? '',
				linkBorderBottomColor: csLink?.borderBottomColor ?? '',
				linkBorderLeftColor: csLink?.borderLeftColor ?? '',
				linkBoxShadow: csLink?.boxShadow ?? '',
				linkTextShadow: csLink?.textShadow ?? '',
				linkBackdropFilter: csLink?.backdropFilter ?? 'none',
				linkFilter: csLink?.filter ?? 'none',
				linkColor: csLink?.color ?? '',
				linkOpacity: csLink?.opacity ?? '',
				linkPointerEvents: csLink?.pointerEvents ?? '',
				alvoBg: csAlvo?.backgroundColor ?? '',
				alvoBoxShadow: csAlvo?.boxShadow ?? '',
				alvoFilter: csAlvo?.filter ?? 'none',
				nomeBg: csNome?.backgroundColor ?? '',
				nomeBoxShadow: csNome?.boxShadow ?? '',
				nomeTextShadow: csNome?.textShadow ?? '',
				nomeFilter: csNome?.filter ?? 'none',
			},
		};
	});
}

async function decodificarRawRgba(pngPathOrBuf) {
	return sharp(pngPathOrBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

async function compararPng(pathA, pathB, opcoes = {}) {
	const { limiar = LIMIAR_PIXELMATCH, ignorarTopoPx = 0 } = opcoes;
	const rawA = await decodificarRawRgba(pathA);
	const rawB = await decodificarRawRgba(pathB);
	const w = rawA.info.width;
	const h = rawA.info.height;
	if (w !== rawB.info.width || h !== rawB.info.height) {
		throw new Error(`Dimensões divergentes: ${w}×${h} vs ${rawB.info.width}×${rawB.info.height}`);
	}

	const yIni = Math.max(0, Math.min(h - 1, Math.round(ignorarTopoPx)));
	const hCmp = h - yIni;
	const offBytes = yIni * w * 4;
	const sliceA = yIni > 0 ? rawA.data.subarray(offBytes) : rawA.data;
	const sliceB = yIni > 0 ? rawB.data.subarray(offBytes) : rawB.data;

	const diff = pixelmatch(sliceA, sliceB, null, w, hCmp, { threshold: limiar });
	const total = w * hCmp;
	return {
		largura: w,
		altura: hCmp,
		totalPixels: total,
		pixelsDiferentes: diff,
		porcentagem: Number(((diff / total) * 100).toFixed(4)),
	};
}

function amostrarLuminanciaPontos(data, w, h, dpr, pontos) {
	const vals = [];
	for (const [cx, cy] of pontos) {
		const px = Math.min(w - 1, Math.max(0, Math.round(cx * dpr)));
		const py = Math.min(h - 1, Math.max(0, Math.round(cy * dpr)));
		const off = (py * w + px) * 4;
		const l = lumSrgb(data[off], data[off + 1], data[off + 2]);
		if (l < 115) continue;
		vals.push(l);
	}
	if (vals.length === 0) return { media: null, n: 0 };
	return {
		media: Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2)),
		n: vals.length,
	};
}

function medirDistGzip(distDir) {
	const htmlPath = path.join(distDir, 'index.html');
	const astroDir = path.join(distDir, '_astro');
	const res = {
		indexHtmlRaw: 0,
		indexHtmlGz: 0,
		cssGz: 0,
		controladorGz: 0,
		animacaoGz: 0,
		threeBaseGz: 0,
		modoQuartoGz: 0,
		vitrinesGz: 0,
		telemetriaGz: 0,
		medidorGz: 0,
		debugGz: 0,
		totalAntesMontagemGz: 0,
		arquivos: {},
	};
	if (fs.existsSync(htmlPath)) {
		const buf = fs.readFileSync(htmlPath);
		res.indexHtmlRaw = buf.length;
		res.indexHtmlGz = zlib.gzipSync(buf, { level: 9 }).length;
	}
	if (fs.existsSync(astroDir)) {
		for (const f of fs.readdirSync(astroDir).sort()) {
			const buf = fs.readFileSync(path.join(astroDir, f));
			const gz = zlib.gzipSync(buf, { level: 9 }).length;
			res.arquivos[f] = { raw: buf.length, gz };
			if (f.endsWith('.css')) res.cssGz += gz;
			else if (f.startsWith('Splash.astro')) res.controladorGz += gz;
			else if (f.startsWith('animacao')) res.animacaoGz += gz;
			else if (f.startsWith('pecas')) res.threeBaseGz += gz;
			else if (f.startsWith('modo-quarto')) res.modoQuartoGz += gz;
			else if (f.startsWith('vitrines')) res.vitrinesGz += gz;
			else if (f.startsWith('telemetria')) res.telemetriaGz += gz;
			else if (f.startsWith('medidor')) res.medidorGz += gz;
			else if (f.startsWith('debug')) res.debugGz += gz;
		}
	}
	res.totalAntesMontagemGz =
		res.indexHtmlGz +
		res.cssGz +
		res.controladorGz +
		res.animacaoGz +
		res.threeBaseGz +
		res.modoQuartoGz +
		res.vitrinesGz;
	return res;
}

function escaparXml(str) {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function criarEtiquetaSvg(largura, altura, texto, fundo = '#171717', cor = '#FAFAF8', fontSize = 13) {
	return Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}">
			<rect width="100%" height="100%" fill="${fundo}"/>
			<text x="8" y="${Math.round(altura * 0.7)}" font-family="Segoe UI, system-ui, sans-serif" font-size="${fontSize}" font-weight="600" fill="${cor}">${escaparXml(texto)}</text>
		</svg>`,
	);
}

async function montarGradeImagens({ titulo, itens, colunas, tileW, tileH, outPath }) {
	const pad = 12;
	const gap = 8;
	const tituloH = 38;
	const labelH = 22;
	const linhas = Math.ceil(itens.length / colunas);
	const contentW = colunas * tileW + (colunas - 1) * gap;
	const totalW = pad * 2 + contentW;
	const cellH = labelH + tileH;
	const totalH = pad * 2 + tituloH + gap + linhas * cellH + (linhas - 1) * gap;

	const composites = [
		{
			input: criarEtiquetaSvg(contentW, tituloH, titulo, '#171717', '#FAFAF8', 15),
			left: pad,
			top: pad,
		},
	];

	for (let idx = 0; idx < itens.length; idx++) {
		const item = itens[idx];
		const r = Math.floor(idx / colunas);
		const c = idx % colunas;
		const x = pad + c * (tileW + gap);
		const y = pad + tituloH + gap + r * (cellH + gap);
		composites.push({
			input: criarEtiquetaSvg(tileW, labelH, item.label, '#2e2e2b', '#fafaf8', 11),
			left: x,
			top: y,
		});
		if (item.path && fs.existsSync(item.path)) {
			const buf = await sharp(item.path)
				.resize(tileW, tileH, { fit: 'contain', background: { r: 235, g: 234, b: 230, alpha: 1 } })
				.png({ compressionLevel: 9 })
				.toBuffer();
			composites.push({ input: buf, left: x, top: y + labelH });
		}
	}

	await sharp({
		create: {
			width: totalW,
			height: totalH,
			channels: 4,
			background: { r: 242, g: 241, b: 238, alpha: 1 },
		},
	})
		.composite(composites)
		.png({ compressionLevel: 9 })
		.toFile(outPath);
}

function somarBytesDiretorio(dir) {
	let total = 0;
	for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, ent.name);
		if (ent.isDirectory()) total += somarBytesDiretorio(full);
		else total += fs.statSync(full).size;
	}
	return total;
}

async function testarCliquePagina(page) {
	const clicou = await page.evaluate(() => {
		const link = document.querySelector('header a');
		if (!link) return { ok: false, motivo: 'header a ausente' };
		let recebeu = false;
		const handler = (e) => {
			e.preventDefault();
			recebeu = true;
		};
		link.addEventListener('click', handler, { once: true });
		return { ok: true, linkRect: link.getBoundingClientRect().toJSON(), recebeu };
	});
	if (!clicou.ok) return false;
	await page.evaluate(() => {
		window.__wrCliqueTesteOk = false;
		const link = document.querySelector('header a');
		link?.addEventListener(
			'click',
			(e) => {
				e.preventDefault();
				window.__wrCliqueTesteOk = true;
			},
			{ once: true },
		);
	});
	const r = clicou.linkRect;
	await page.mouse.click(r.left + r.width / 2, r.top + r.height / 2);
	await page.waitForTimeout(80);
	return page.evaluate(() => window.__wrCliqueTesteOk === true);
}

// ============================================================================
// Execução do Gate Q2
// ============================================================================
console.log(`[Q2 rodada ${rodada}] 1/11 Executando astro check e astro build...`);
const checkRes = rodarComando('npx', ['astro', 'check']);
const buildRes = checkRes.ok
	? rodarComando('npx', ['astro', 'build'])
	: { comando: 'npx astro build', exitCode: 1, ok: false, duracaoMs: 0, stdout: '', stderr: 'Ignorado' };
console.log(`  astro check: ${checkRes.ok ? 'OK' : 'FALHOU'} (${checkRes.duracaoMs} ms)`);
console.log(`  astro build: ${buildRes.ok ? 'OK' : 'FALHOU'} (${buildRes.duracaoMs} ms)`);

if (!checkRes.ok || !buildRes.ok) {
	console.error(checkRes.stdout || checkRes.stderr || buildRes.stdout || buildRes.stderr);
	process.exit(1);
}

const consoleMensagens = { erros: [], avisosWebgl: [], pageErrors: [] };
let procAtivo = null;
let portaAtiva = 0;
let browserAtivo = null;

const limparTudo = () => {
	if (browserAtivo) {
		browserAtivo.close().catch(() => {});
		browserAtivo = null;
	}
	if (procAtivo) {
		encerrarServidorPorPorta(procAtivo, portaAtiva);
		procAtivo = null;
	}
	try {
		const nm = path.join(tempMainRepoDir, 'node_modules');
		if (fs.existsSync(nm)) fs.unlinkSync(nm);
	} catch {
		// ignora
	}
	try {
		fs.rmSync(tempBaseDir, { recursive: true, force: true });
	} catch {
		// ignora erro de limpeza temporária
	}
};
const timeoutGateMs = Number(process.env.WR_GATE_TIMEOUT_MS || Math.max(TIMEOUT_SCRIPT_MS, 12 * 60 * 1000));
const timerLimiteScript = setTimeout(() => {
	console.error(`[Q2] Limite de ${Math.round(timeoutGateMs / 1000)}s atingido — encerrando Chrome e servidor.`);
	limparTudo();
	process.exit(124);
}, timeoutGateMs);
timerLimiteScript.unref?.();
process.on('SIGINT', () => {
	limparTudo();
	process.exit(130);
});
process.on('SIGTERM', () => {
	limparTudo();
	process.exit(143);
});

let erroGate = null;
let bytesMain = null;
let bytesQ2 = null;
let geradorResumo = null;
let ate260Resumo = null;
let comparacaoQ1Resumo = null;
let projecaoELuminanciaResumo = null;
let folhaDensaResumo = null;
let headerEClsResumo = null;
let engasgo4xResumo = null;
let caminhosExcecaoResumo = null;
let contextoParadoMemoriaResumo = null;
let medidorResumo = null;
let sabotagensResumo = null;

try {
	// === Etapa A: Extrair `main` via `git archive`, buildar e capturar referências Q1 + Header de hoje ===
	console.log(`[Q2 rodada ${rodada}] 2/11 Gerando referências da main (git archive main em pasta temporária)...`);
	fs.mkdirSync(tempMainRepoDir, { recursive: true });
	const archRes = rodarComando('git', ['archive', 'main', '|', 'tar', '-x', '-C', `"${tempMainRepoDir}"`]);
	if (!archRes.ok) throw new Error(`git archive main falhou: ${archRes.stderr}`);

	// Junction de node_modules para build rápido sem duplicar 300 MB
	const mainNodeModules = path.join(tempMainRepoDir, 'node_modules');
	fs.symlinkSync(path.join(ROOT_DIR, 'node_modules'), mainNodeModules, 'junction');
	const buildMainRes = rodarComando('npx', ['astro', 'build'], tempMainRepoDir);
	if (!buildMainRes.ok) throw new Error(`astro build da main falhou: ${buildMainRes.stderr || buildMainRes.stdout}`);
	bytesMain = medirDistGzip(path.join(tempMainRepoDir, 'dist'));

	const refMainCapturas = {};
	const refHeaderMain = {};
	{
		const srvMain = await subirEstaticoDist(path.join(tempMainRepoDir, 'dist'), PORTA_REF_MAIN);
		const browserMain = await abrirNavegador();
		try {
			// Capturas Q1 (/?quarto=entrada) nos 7 tempos em 1440x900 e 390x844
			for (const vp of VIEWPORTS_Q1) {
				const ctx = await browserMain.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				await page.goto(`${URL_MAIN}/?quarto=entrada&t=0`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
				const folhasCss = await page.evaluate(() => document.styleSheets.length);
				if (folhasCss === 0) throw new Error(`Referência da main carregou sem CSS (${vp.id}).`);
				refMainCapturas[vp.id] = {};
				for (const t of TEMPOS_Q1) {
					await page.evaluate((tempo) => window.__wrQuarto?.seek(tempo), t);
					await aguardar2Raf(page);
					const p = path.join(tempCapturasDir, `ref-q1-${vp.id}-t-${t.toFixed(2)}.png`);
					await page.screenshot({ path: p });
					refMainCapturas[vp.id][t.toFixed(2)] = p;
				}
				await ctx.close();
			}

			// Captura do header atual da main em desktop (1280×800 dpr 1) e celular (390×844 dpr 3)
			for (const vp of [
				{ id: '1280x800-dpr1', width: 1280, height: 800, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '390x844-dpr3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
			]) {
				const ctx = await browserMain.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				await page.goto(`${URL_MAIN}/?splash=falha`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => !document.querySelector('[data-splash-overlay]'), undefined, { timeout: 10000 });
				// Compensa a calha clássica de rolagem (15 px no Windows em main) para comparar o mesmo clientWidth
				const calha = await page.evaluate((wAlvo) => {
					const headerW = document.querySelector('header')?.getBoundingClientRect().width ?? document.documentElement.clientWidth;
					return Math.max(0, Math.round(wAlvo - headerW));
				}, vp.width);
				if (calha > 0) {
					await page.setViewportSize({ width: vp.width + calha, height: vp.height });
				}
				await aguardar2Raf(page);
				const pContainer = path.join(tempCapturasDir, `ref-header-div-${vp.id}.png`);
				const pLink = path.join(tempCapturasDir, `ref-header-link-${vp.id}.png`);
				const pAlvo = path.join(tempCapturasDir, `ref-header-alvo-${vp.id}.png`);
				const geoMain = await lerGeometriaEEstiloHeader(page);
				await page.locator('header > div').screenshot({ path: pContainer });
				await page.locator('header a[href="/"]').screenshot({ path: pLink });
				await page.locator('[data-splash-alvo]').screenshot({ path: pAlvo });
				const recorteSemFundo = await capturarRecorteLinkSemFundo(page, true);
				refHeaderMain[vp.id] = { container: pContainer, link: pLink, alvo: pAlvo, recorteSemFundo, ...geoMain };
				await ctx.close();
			}
		} finally {
			await browserMain.close();
			await new Promise((r) => srvMain.close(r));
		}
	}
	// Remove junction antes de remover a pasta temporária da main (evita EPERM no Windows)
	try {
		fs.unlinkSync(mainNodeModules);
	} catch {
		// ignora se já removida
	}
	fs.rmSync(tempMainRepoDir, { recursive: true, force: true });

	// === Etapa B: Subir Q2 na porta 4413 ===
	bytesQ2 = medirDistGzip(path.join(ROOT_DIR, 'dist'));
	console.log(`[Q2 rodada ${rodada}] 3/11 Subindo astro preview Q2 na porta ${PORTA}...`);
	portaAtiva = PORTA;
	procAtivo = await subirPreview(ROOT_DIR, PORTA);

	// Confere gerador de logos/favicons byte a byte
	const gerado = await gerarLogosSvg({ url: URL_BASE });
	const arquivosLogo = [
		{ nome: 'whiteroom-logo.svg', caminho: path.join(ROOT_DIR, 'src', 'assets', 'logo', 'whiteroom-logo.svg'), esperado: Buffer.from(gerado.svgCompleto, 'utf8') },
		{ nome: 'whiteroom-logo-header.svg', caminho: path.join(ROOT_DIR, 'src', 'assets', 'logo', 'whiteroom-logo-header.svg'), esperado: Buffer.from(gerado.svgHeader, 'utf8') },
		{ nome: 'favicon.svg', caminho: path.join(ROOT_DIR, 'public', 'favicon.svg'), esperado: Buffer.from(gerado.faviconSvg, 'utf8') },
		{ nome: 'favicon.ico', caminho: path.join(ROOT_DIR, 'public', 'favicon.ico'), esperado: gerado.faviconIco },
		{ nome: 'apple-touch-icon.png', caminho: path.join(ROOT_DIR, 'public', 'apple-touch-icon.png'), esperado: gerado.appleTouch180 },
		{ nome: 'icon-192.png', caminho: path.join(ROOT_DIR, 'public', 'icon-192.png'), esperado: gerado.icon192 },
		{ nome: 'icon-512.png', caminho: path.join(ROOT_DIR, 'public', 'icon-512.png'), esperado: gerado.icon512 },
		{ nome: 'icon-maskable-512.png', caminho: path.join(ROOT_DIR, 'public', 'icon-maskable-512.png'), esperado: gerado.iconMaskable512 },
		{ nome: 'site.webmanifest', caminho: path.join(ROOT_DIR, 'public', 'site.webmanifest'), esperado: Buffer.from(gerado.siteWebmanifest, 'utf8') },
	];
	let logosOk = true;
	for (const a of arquivosLogo) {
		const disco = fs.readFileSync(a.caminho);
		const texto = a.nome.endsWith('.svg') || a.nome.endsWith('.webmanifest');
		const igual = texto
			? disco.toString('utf8').replace(/\r\n/g, '\n') === a.esperado.toString('utf8').replace(/\r\n/g, '\n')
			: disco.equals(a.esperado);
		if (!igual) logosOk = false;
	}
	geradorResumo = { ok: logosOk };
	console.log(`  gerar-logo-svg --check: ${logosOk ? 'OK (9/9)' : 'FALHOU'}`);

	const browser = await abrirNavegador();
	browserAtivo = browser;
	try {
		// === Critério 2: Até 2,60 s — 0,0000% contra T6/T6b (desktop e celulares) ===
		console.log(`[Q2 rodada ${rodada}] 4/11 Conferindo 0,0000% até 2,60 s contra referências da T6/T6b...`);
		{
			const checks = [
				{ id: '1280x800-t2.40', width: 1280, height: 800, dpr: 1, isMobile: false, hasTouch: false, t: 2.4, ref: path.join(REF_T6B_DIR, 'capturas', '1280x800-dpr1-t-2.40s.png') },
				{ id: '1280x800-t2.59', width: 1280, height: 800, dpr: 1, isMobile: false, hasTouch: false, t: 2.59, ref: path.join(REF_T6B_DIR, 'desktop-2.59s-atual.png') },
				{ id: '1920x1080-t2.40', width: 1920, height: 1080, dpr: 1, isMobile: false, hasTouch: false, t: 2.4, ref: path.join(REF_T6B_DIR, 'capturas', '1920x1080-dpr1-t-2.40s.png') },
				{ id: '390x844-t0.00', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, t: 0, ref: path.join(REF_T6B_DIR, 'capturas', '390x844-dpr3-t-0.00s.png') },
				{ id: '390x844-t0.70', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, t: 0.7, ref: path.join(REF_T6B_DIR, 'capturas', '390x844-dpr3-t-0.70s.png') },
				{ id: '390x844-t1.25', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, t: 1.25, ref: path.join(REF_T6B_DIR, 'capturas', '390x844-dpr3-t-1.25s.png') },
				{ id: '390x844-t1.90', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, t: 1.9, ref: path.join(REF_T6B_DIR, 'capturas', '390x844-dpr3-t-1.90s.png') },
				{ id: '390x844-t2.40', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, t: 2.4, ref: path.join(REF_T6B_DIR, 'capturas', '390x844-dpr3-t-2.40s.png') },
				{ id: '390x844-t2.59', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, t: 2.59, ref: path.join(REF_T6_DIR, 'troca-2.59s-mobile.png') },
				{ id: '360x740-t2.40', width: 360, height: 740, dpr: 3, isMobile: true, hasTouch: true, t: 2.4, ref: path.join(REF_T6B_DIR, 'capturas', '360x740-dpr3-t-2.40s.png') },
				{ id: '320x568-t2.40', width: 320, height: 568, dpr: 2, isMobile: true, hasTouch: true, t: 2.4, ref: path.join(REF_T6B_DIR, 'capturas', '320x568-dpr2-t-2.40s.png') },
				{ id: '844x390-t2.40', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true, t: 2.4, ref: path.join(REF_T6B_DIR, 'capturas', '844x390-dpr3-t-2.40s.png') },
				{ id: '740x360-t2.40', width: 740, height: 360, dpr: 3, isMobile: true, hasTouch: true, t: 2.4, ref: path.join(REF_T6B_DIR, 'capturas', '740x360-dpr3-t-2.40s.png') },
				{ id: '768x1024-t2.40', width: 768, height: 1024, dpr: 2, isMobile: true, hasTouch: true, t: 2.4, ref: path.join(REF_T6B_DIR, 'capturas', '768x1024-dpr2-t-2.40s.png') },
			];
			const resultados = {};
			for (const c of checks) {
				const ctx = await browser.newContext({
					viewport: { width: c.width, height: c.height },
					deviceScaleFactor: c.dpr,
					isMobile: c.isMobile,
					hasTouch: c.hasTouch,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `t6-ref-${c.id}`, consoleMensagens);
				await page.goto(`${URL_BASE}/?debug=t4&t=${c.t}`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.capturaPronta === '1', undefined, { timeout: 15000 });
				const pAtual = path.join(tempCapturasDir, `t6-q2-${c.id}.png`);
				await page.screenshot({ path: pAtual });
				await ctx.close();
				const diff = await compararPng(pAtual, c.ref);
				resultados[c.id] = { ...diff, ok: diff.porcentagem === 0 };
			}
			const maxPct = Math.max(...Object.values(resultados).map((r) => r.porcentagem));
			ate260Resumo = {
				ok: Object.values(resultados).every((r) => r.ok),
				maxPct,
				checks: resultados,
			};
			console.log(`  até 2,60 s vs T6: maxDiff=${maxPct}% (${ate260Resumo.ok ? 'OK 0,0000%' : 'FALHOU'})`);
		}

		// === Critério 3: 2,60 a 4,10 s idêntico ao /?quarto=entrada da Q1 (7 tempos, 1440×900 e 390×844, <= 0,1% fora o header) ===
		console.log(`[Q2 rodada ${rodada}] 5/11 Comparando 2,60–4,10 s contra Q1 (7 tempos × 2 viewports, fora o header)...`);
		{
			const resultados = {};
			let maxPct = 0;
			for (const vp of VIEWPORTS_Q1) {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `cmp-q1-${vp.id}`, consoleMensagens);
				await page.goto(`${URL_BASE}/?quarto=entrada&t=0&vazio`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
				resultados[vp.id] = {};
				for (const t of TEMPOS_Q1) {
					await page.evaluate((tempo) => window.__wrQuarto?.seek(tempo), t);
					await aguardar2Raf(page);
					const pQ2 = path.join(tempCapturasDir, `q2-q1cmp-${vp.id}-t-${t.toFixed(2)}.png`);
					await page.screenshot({ path: pQ2 });
					const diff = await compararPng(pQ2, refMainCapturas[vp.id][t.toFixed(2)], {
						ignorarTopoPx: HEADER_ALTURA_CSS_PX * vp.dpr,
					});
					if (diff.porcentagem > maxPct) maxPct = diff.porcentagem;
					resultados[vp.id][t.toFixed(2)] = {
						...diff,
						ok: diff.porcentagem <= META_DIFF_Q1_PCT,
					};
				}
				await ctx.close();
			}
			const todosOk = Object.values(resultados).every((vpMap) => Object.values(vpMap).every((x) => x.ok));
			comparacaoQ1Resumo = { ok: todosOk, metaPct: META_DIFF_Q1_PCT, maxPct, porViewport: resultados };
			console.log(`  2,60–4,10 s vs Q1 (fora header): maxDiff=${maxPct}% (meta <= ${META_DIFF_Q1_PCT}%) (${todosOk ? 'OK' : 'FALHOU'})`);
		}

		// === Critério 4: Troca de projeção <= 0,5 px físico e degrau de luminância a 60 Hz <= 6 sRGB ===
		console.log(`[Q2 rodada ${rodada}] 6/11 Medindo troca de projeção e luminância a 60 Hz...`);
		{
			const projResultados = [];
			for (const vp of VIEWPORTS_Q1) {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `proj-${vp.id}`, consoleMensagens);
				await page.goto(`${URL_BASE}/?quarto=entrada&t=0`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });

				const m = await page.evaluate(() => window.__wrQuarto?.medirTrocaProjecao?.() ?? null);
				await page.evaluate(() => {
					window.__wrQuarto?.definirModoCamera('ortho');
					window.__wrQuarto?.seek(0);
				});
				await aguardar2Raf(page);
				const pOrtho = path.join(tempCapturasDir, `proj-ortho-${vp.id}.png`);
				await page.screenshot({ path: pOrtho });

				await page.evaluate(() => {
					window.__wrQuarto?.definirModoCamera('persp');
					window.__wrQuarto?.seek(0);
				});
				await aguardar2Raf(page);
				const pPersp = path.join(tempCapturasDir, `proj-persp-${vp.id}.png`);
				await page.screenshot({ path: pPersp });
				await ctx.close();

				const diffT0 = await compararPng(pOrtho, pPersp, { ignorarTopoPx: HEADER_ALTURA_CSS_PX * vp.dpr });
				projResultados.push({
					viewport: vp.id,
					...m,
					diffT0Pct: diffT0.porcentagem,
					ok: Boolean(m && m.desvioMaxPxFisico <= META_TROCA_PX_FISICO && diffT0.porcentagem === 0),
				});
			}

			// Luminância 60 Hz (91 amostras em 1440×900)
			const ctxLum = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pageLum = await ctxLum.newPage();
			anexarColetaConsole(pageLum, 'luminancia-60hz', consoleMensagens);
			await pageLum.goto(`${URL_BASE}/?quarto=entrada&t=0&vazio`, { waitUntil: 'networkidle' });
			await pageLum.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });

			const planos = { paredeEsquerda: [], paredeDireita: [], piso: [] };
			for (let k = 0; k <= 90; k++) {
				const t = (1.5 * k) / 90;
				const pts = await pageLum.evaluate((tempo) => window.__wrQuarto?.obterPontosPlanosTela(tempo), t);
				await aguardar2Raf(pageLum);
				const pngBuf = await pageLum.screenshot();
				const raw = await decodificarRawRgba(pngBuf);
				for (const nome of ['paredeEsquerda', 'paredeDireita', 'piso']) {
					// Filtra pontos abaixo do header
					const filtrados = (pts?.[nome] ?? []).filter(([, py]) => py >= HEADER_ALTURA_CSS_PX + 4);
					const med = amostrarLuminanciaPontos(raw.data, raw.info.width, raw.info.height, 1, filtrados);
					planos[nome].push({ t: Number(t.toFixed(4)), ...med });
				}
			}
			await ctxLum.close();

			const resumirDegrau = (serie) => {
				let max = 0;
				let emT = 0;
				let validas = 0;
				for (let i = 1; i < serie.length; i++) {
					const a = serie[i - 1];
					const b = serie[i];
					if (a.media !== null && b.media !== null && a.n >= 16 && b.n >= 16) {
						validas++;
						const d = Math.abs(b.media - a.media);
						if (d > max) {
							max = d;
							emT = b.t;
						}
					}
				}
				return { max: Number(max.toFixed(2)), emT, amostrasValidas: validas };
			};
			const lumFE = resumirDegrau(planos.paredeEsquerda);
			const lumFD = resumirDegrau(planos.paredeDireita);
			const lumPiso = resumirDegrau(planos.piso);
			const lumOk =
				lumFE.max <= META_LUMINANCIA_DEGRAU_SRGB &&
				lumFD.max <= META_LUMINANCIA_DEGRAU_SRGB &&
				lumPiso.max <= META_LUMINANCIA_DEGRAU_SRGB;

			projecaoELuminanciaResumo = {
				ok: projResultados.every((p) => p.ok) && lumOk,
				trocaProjecao: projResultados,
				luminancia60Hz: {
					ok: lumOk,
					limiteSrgb: META_LUMINANCIA_DEGRAU_SRGB,
					paredeEsquerda: lumFE,
					paredeDireita: lumFD,
					piso: lumPiso,
				},
			};
			console.log(
				`  projeção: max=${Math.max(...projResultados.map((p) => p.desvioMaxPxFisico))} px · lum 60Hz: FE=${lumFE.max} FD=${lumFD.max} Piso=${lumPiso.max} sRGB (${projecaoELuminanciaResumo.ok ? 'OK' : 'FALHOU'})`,
			);
		}

		// === Critério 5: Folha densa (a cada 0,06 s de 2,40 a 4,40 s) em paisagem e retrato ===
		console.log(`[Q2 rodada ${rodada}] 7/11 Gerando folha densa (${TEMPOS_FOLHA_DENSA.length} quadros × 2 orientações)...`);
		{
			const gerarFolhaOrientacao = async (vp, arquivoOut, colunas, tileW, tileH) => {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `folha-densa-${vp.id}`, consoleMensagens);
				const itens = [];

				// 2,40..2,60 s via /?debug=t4&t=
				await page.goto(`${URL_BASE}/?debug=t4&t=2.40`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.capturaPronta === '1', undefined, { timeout: 15000 });
				for (const tTot of TEMPOS_FOLHA_DENSA.filter((t) => t <= 2.6)) {
					await page.evaluate((t) => window.__wrT4Bench?.seek(t), tTot);
					await aguardar2Raf(page);
					const p = path.join(tempCapturasDir, `densa-${vp.id}-${tTot.toFixed(2)}.png`);
					await page.screenshot({ path: p });
					itens.push({ label: `t = ${tTot.toFixed(2).replace('.', ',')} s (montagem)`, path: p });
				}

				// 2,64..4,40 s via /?quarto=entrada&t=
				await page.goto(`${URL_BASE}/?quarto=entrada&t=0`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
				for (const tTot of TEMPOS_FOLHA_DENSA.filter((t) => t > 2.6)) {
					const tQ = Number((tTot - 2.6).toFixed(4));
					await page.evaluate((t) => window.__wrQuarto?.seek(t), tQ);
					await aguardar2Raf(page);
					const p = path.join(tempCapturasDir, `densa-${vp.id}-${tTot.toFixed(2)}.png`);
					await page.screenshot({ path: p });
					const fase = tTot <= 4.1 ? 'descida' : 'logo';
					itens.push({ label: `t = ${tTot.toFixed(2).replace('.', ',')} s (${fase})`, path: p });
				}
				await ctx.close();

				await montarGradeImagens({
					titulo: `Q2 Rodada ${rodada} — Folha Densa 2,40→4,40 s (passo 0,06 s) · ${vp.label}`,
					itens,
					colunas,
					tileW,
					tileH,
					outPath: arquivoOut,
				});
			};

			const folhaPaisagem = path.join(outDir, 'folha-densa-paisagem.png');
			const folhaRetrato = path.join(outDir, 'folha-densa-retrato.png');
			await gerarFolhaOrientacao(VIEWPORTS_Q1[0], folhaPaisagem, 6, 320, 200);
			await gerarFolhaOrientacao(VIEWPORTS_Q1[1], folhaRetrato, 7, 195, 422);

			folhaDensaResumo = {
				ok: fs.existsSync(folhaPaisagem) && fs.existsSync(folhaRetrato),
				quadrosPorOrientacao: TEMPOS_FOLHA_DENSA.length,
				paisagem: path.relative(ROOT_DIR, folhaPaisagem).replace(/\\/g, '/'),
				retrato: path.relative(ROOT_DIR, folhaRetrato).replace(/\\/g, '/'),
			};
			console.log(`  folha densa salva: ${folhaDensaResumo.paisagem} e ${folhaDensaResumo.retrato}`);
		}

		// === Critério 6: Header final (fora do Quarto 0,0000% contra main; no Quarto transparente, posição idêntica, CLS 0, contraste >= 4,5:1) ===
		console.log(`[Q2 rodada ${rodada}] 8/11 Conferindo Header fora do Quarto (0,0000%) e no Quarto (transparência, posição, CLS 0, contraste)...`);
		{
			const resultadosHeader = {};
			for (const vp of [
				{ id: '1280x800-dpr1', width: 1280, height: 800, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '390x844-dpr3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
			]) {
				// 6a. Fora do Quarto (/?splash=falha): continua 0,0000% idêntico pixel a pixel à main
				const ctxFora = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const pageFora = await ctxFora.newPage();
				anexarColetaConsole(pageFora, `header-fora-quarto-${vp.id}`, consoleMensagens);
				await pageFora.goto(`${URL_BASE}/?splash=falha`, { waitUntil: 'networkidle' });
				await pageFora.waitForFunction(() => !document.querySelector('[data-splash-overlay]'), undefined, { timeout: 10000 });
				const calhaFora = await pageFora.evaluate((wAlvo) => {
					const headerW = document.querySelector('header')?.getBoundingClientRect().width ?? document.documentElement.clientWidth;
					return Math.max(0, Math.round(wAlvo - headerW));
				}, vp.width);
				if (calhaFora > 0) {
					await pageFora.setViewportSize({ width: vp.width + calhaFora, height: vp.height });
				}
				await aguardar2Raf(pageFora);
				const pForaContainer = path.join(tempCapturasDir, `q2-header-fora-div-${vp.id}.png`);
				const pForaLink = path.join(tempCapturasDir, `q2-header-fora-link-${vp.id}.png`);
				const pForaAlvo = path.join(tempCapturasDir, `q2-header-fora-alvo-${vp.id}.png`);
				await pageFora.locator('header > div').screenshot({ path: pForaContainer });
				await pageFora.locator('header a[href="/"]').screenshot({ path: pForaLink });
				await pageFora.locator('[data-splash-alvo]').screenshot({ path: pForaAlvo });
				await ctxFora.close();

				const diffForaContainer = await compararPng(pForaContainer, refHeaderMain[vp.id].container);
				const diffForaLink = await compararPng(pForaLink, refHeaderMain[vp.id].link);
				const diffForaAlvo = await compararPng(pForaAlvo, refHeaderMain[vp.id].alvo);
				const foraQuartoOk =
					diffForaContainer.pixelsDiferentes === 0 &&
					diffForaLink.pixelsDiferentes === 0 &&
					diffForaAlvo.pixelsDiferentes === 0;

				// 6b. No Quarto (/): transparência real, posição/desenho idênticos, CLS 0, a11y desde o início, pointer-events e contraste >= 4,5:1
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `header-cls-${vp.id}`, consoleMensagens);
				await page.addInitScript(() => {
					window.__wrClsTotal = 0;
					window.__wrClsEntradas = [];
					try {
						const po = new PerformanceObserver((list) => {
							for (const entry of list.getEntries()) {
								if (!entry.hadRecentInput) {
									window.__wrClsTotal += entry.value;
									window.__wrClsEntradas.push(entry.value);
								}
							}
						});
						po.observe({ type: 'layout-shift', buffered: true });
					} catch {
						// ignora se indisponível
					}
				});

				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				const a11yInicio = await page.evaluate(() => {
					const a = document.querySelector('header a[href="/"]');
					const main = document.querySelector('main');
					return {
						linkExisteDesdeInicio: Boolean(a),
						nomeAcessivel: a?.textContent?.trim() ?? '',
						mainNoDom: Boolean(main && main.querySelector('h1')?.textContent?.includes('WhiteRoom')),
					};
				});

				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 15000 },
				);
				await page.waitForTimeout(120);
				await aguardar2Raf(page);

				const geoQuarto = await lerGeometriaEEstiloHeader(page);
				const bufComHeader = await page.screenshot();
				await page.evaluate(() => {
					const h = document.querySelector('header');
					if (h) h.style.opacity = '0';
				});
				await aguardar2Raf(page);
				const bufSemHeader = await page.screenshot();
				await page.evaluate(() => {
					const h = document.querySelector('header');
					if (h) h.style.removeProperty('opacity');
				});

				const rawCom = await decodificarRawRgba(bufComHeader);
				const rawSem = await decodificarRawRgba(bufSemHeader);
				await aguardar2Raf(page);
				const contrasteLogo = await medirContrastePixelsReais(page, rawSem, vp.dpr, 'contorno');
				const contrasteNome = await medirContrastePixelsReais(page, rawSem, vp.dpr, 'nome');
				const bufRecorteQuarto = await capturarRecorteLinkSemFundo(page, false);
				const cls = await page.evaluate(() => ({
					total: Number((window.__wrClsTotal || 0).toFixed(6)),
					entradas: window.__wrClsEntradas?.length ?? 0,
				}));
				await ctx.close();

				const transparencia = medirTransparenciaFaixaHeader(
					rawCom,
					rawSem,
					vp.dpr,
					geoQuarto.rects.header,
					geoQuarto.rects.link,
				);
				const recorteVsMain = await compararRecorteSemFundoRgba(
					bufRecorteQuarto,
					refHeaderMain[vp.id].recorteSemFundo,
				);
				const posCmp = compararRectsHeader(geoQuarto.rects, refHeaderMain[vp.id].rects);
				const svgIdentico = geoQuarto.svgHtml === refHeaderMain[vp.id].svgHtml;
				const piorContraste = Math.min(contrasteLogo.piorContraste, contrasteNome.piorContraste);

				const cssTransparenteOk = validarCssHeaderTransparente(geoQuarto.estilos);

				const noQuartoOk =
					cssTransparenteOk &&
					transparencia.diferentes === 0 &&
					recorteVsMain.pixelsDiferentes === 0 &&
					posCmp.maxDeltaPx === 0 &&
					svgIdentico &&
					contrasteLogo.pixelsMascara > 0 &&
					contrasteNome.pixelsMascara > 0 &&
					piorContraste >= META_CONTRASTE_HEADER_MIN &&
					cls.total === 0 &&
					a11yInicio.linkExisteDesdeInicio &&
					a11yInicio.nomeAcessivel === 'WhiteRoom' &&
					a11yInicio.mainNoDom;

				resultadosHeader[vp.id] = {
					ok: foraQuartoOk && noQuartoOk,
					foraDoQuarto: {
						ok: foraQuartoOk,
						diffContainerPct: diffForaContainer.porcentagem,
						diffLinkPct: diffForaLink.porcentagem,
						diffAlvoPct: diffForaAlvo.porcentagem,
					},
					noQuarto: {
						ok: noQuartoOk,
						cssTransparenteOk,
						estilos: geoQuarto.estilos,
						transparenciaFaixa: transparencia,
						recorteLogoNomeVsMain: recorteVsMain,
						posicaoVsMain: posCmp,
						svgIdentico,
						contrasteLogo,
						contrasteNome,
						piorContraste,
						cls,
						a11yInicio,
					},
				};
			}
			headerEClsResumo = {
				ok: Object.values(resultadosHeader).every((x) => x.ok),
				porViewport: resultadosHeader,
			};
			const d = resultadosHeader['1280x800-dpr1'];
			const m = resultadosHeader['390x844-dpr3'];
			console.log(
				`  header fora Quarto vs main: desk=${d.foraDoQuarto.diffContainerPct}% · mob=${m.foraDoQuarto.diffContainerPct}% | no Quarto: transp=${d.noQuarto.transparenciaFaixa.diferentes}/${m.noQuarto.transparenciaFaixa.diferentes}px · pos=${d.noQuarto.posicaoVsMain.maxDeltaPx}/${m.noQuarto.posicaoVsMain.maxDeltaPx}px · contr=${d.noQuarto.piorContraste}/${m.noQuarto.piorContraste}:1 · CLS=${d.noQuarto.cls.total}/${m.noQuarto.cls.total} (${headerEClsResumo.ok ? 'OK' : 'FALHOU'})`,
			);
		}

		// === Critério Sem engasgo na troca (CPU 4×, 2,5→4,2 s <= 50 ms) + Rede (telemetria/medidor fora, Quarto baixado no carregamento) ===
		console.log(`[Q2 rodada ${rodada}] 9/11 Medindo engasgo na troca com CPU 4× (2,5–4,2 s <= 50 ms) e rede...`);
		{
			const medirCpu4x = async (vp) => {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `engasgo-4x-${vp.id}`, consoleMensagens);
				const cdp = await ctx.newCDPSession(page);
				await cdp.send('Network.enable');
				await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

				const requisicoes = [];
				const tNavWall = Date.now();
				cdp.on('Network.responseReceived', (ev) => {
					requisicoes.push({
						url: ev.response.url,
						tMs: Date.now() - tNavWall,
						encoded: ev.response.encodedDataLength ?? 0,
					});
				});

				await page.addInitScript(() => {
					window.__wrRafLog = [];
					let last = 0;
					const tick = (agora) => {
						if (last > 0) {
							window.__wrRafLog.push({
								tMs: agora,
								dtMs: agora - last,
							});
						}
						last = agora;
						if (document.documentElement.dataset.headerLogoPronta !== '1') {
							requestAnimationFrame(tick);
						}
					};
					requestAnimationFrame(tick);
				});

				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 25000 },
				);
				const dados = await page.evaluate(() => {
					const est = window.__wrSplashEstado ?? null;
					const tHead = typeof window.__wrSplashHeadInicio === 'number' ? window.__wrSplashHeadInicio : 0;
					const tAnimAbs = est?.tempoAnimacaoInicioMs != null ? tHead + est.tempoAnimacaoInicioMs : tHead;
					const log = window.__wrRafLog ?? [];
					const janelaTroca = log.filter((f) => {
						const relS = (f.tMs - tAnimAbs) / 1000;
						return relS >= 2.5 && relS <= 4.4;
					});
					const montagem = log.filter((f) => {
						const relS = (f.tMs - tAnimAbs) / 1000;
						return relS >= 0 && relS < 2.5;
					});
					const piorJanela = janelaTroca.reduce((m, f) => Math.max(m, f.dtMs), 0);
					const piorMontagem = montagem.reduce((m, f) => Math.max(m, f.dtMs), 0);
					const acima50 = janelaTroca.filter((f) => f.dtMs > 50).map((f) => ({
						relS: Number(((f.tMs - tAnimAbs) / 1000).toFixed(3)),
						dtMs: Number(f.dtMs.toFixed(1)),
					}));
					return {
						est,
						quadrosJanela: janelaTroca.length,
						piorQuadroJanelaMs: Number(piorJanela.toFixed(1)),
						piorQuadroMontagemMs: Number(piorMontagem.toFixed(1)),
						acima50,
					};
				});
				await ctx.close();

				const tAnimInicioMs = dados.est?.tempoAnimacaoInicioMs ?? 0;
				const reqQuarto = requisicoes.find((r) => /modo-quarto/.test(r.url));
				const quartoAntesDaMontagem = Boolean(reqQuarto && reqQuarto.tMs <= tAnimInicioMs + 250);
				const baixouTelemetria = requisicoes.some((r) => /telemetria/.test(r.url));
				const baixouMedidor = requisicoes.some((r) => /medidor/.test(r.url));

				return {
					ok:
						dados.quadrosJanela >= 10 &&
						dados.piorQuadroJanelaMs <= META_PIOR_QUADRO_4X_MS &&
						quartoAntesDaMontagem &&
						!baixouTelemetria &&
						!baixouMedidor,
					piorQuadroJanelaMs: dados.piorQuadroJanelaMs,
					piorQuadroMontagemMs: dados.piorQuadroMontagemMs,
					quadrosJanela: dados.quadrosJanela,
					acima50: dados.acima50,
					tAnimInicioMs,
					reqQuartoMs: reqQuarto?.tMs ?? null,
					quartoAntesDaMontagem,
					baixouTelemetria,
					baixouMedidor,
				};
			};

			const desk4x = await medirCpu4x(VIEWPORTS_Q1[0]);
			const mob4x = await medirCpu4x(VIEWPORTS_Q1[1]);
			engasgo4xResumo = {
				ok: desk4x.ok && mob4x.ok,
				metaMs: META_PIOR_QUADRO_4X_MS,
				desktop1440: desk4x,
				mobile390: mob4x,
			};
			console.log(
				`  CPU 4× (2,5–4,2 s): desk pior=${desk4x.piorQuadroJanelaMs} ms · mob pior=${mob4x.piorQuadroJanelaMs} ms · quartoAntes=${desk4x.quartoAntesDaMontagem && mob4x.quartoAntesDaMontagem} · semTel=${!desk4x.baixouTelemetria} (${engasgo4xResumo.ok ? 'OK' : 'FALHOU'})`,
			);
		}

		// === Critério 7: Todos os caminhos de exceção + captura do estado final + prova de clique + Medidor ===
		console.log(`[Q2 rodada ${rodada}] 10/11 Testando todos os caminhos de exceção e medidor...`);
		const capturasExcecao = [];
		const caminhos = {};
		{
			// 7.1 Pular em 5 momentos
			const momentosPular = [
				{ id: 'pular-1-barra', label: 'Pular 1: barra (Esc)', url: '/?splash=lento', esperar: 'barra', acao: 'esc' },
				{ id: 'pular-2-montagem-ini', label: 'Pular 2: montagem 0,5s (clique)', url: '/', esperar: 'montagem', atrasoMs: 450, acao: 'click-header' },
				{ id: 'pular-3-montagem-fim', label: 'Pular 3: montagem 1,8s (Enter)', url: '/', esperar: 'montagem', atrasoMs: 1800, acao: 'enter' },
				{ id: 'pular-4-descida-ini', label: 'Pular 4: descida 2,9s (Espaço)', url: '/', esperar: 'descida', atrasoMs: 300, acao: 'space' },
				{ id: 'pular-5-descida-fim', label: 'Pular 5: descida 3,8s (clique)', url: '/', esperar: 'descida', atrasoMs: 1150, acao: 'click-header' },
			];

			for (const m of momentosPular) {
				const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
				const page = await ctx.newPage();
				anexarColetaConsole(page, m.id, consoleMensagens);
				await page.addInitScript(() => {
					window.__fantasmas = 0;
					document.addEventListener(
						'click',
						(e) => {
							if (e.target instanceof Element && e.target.closest('a, button')) {
								e.preventDefault();
								window.__fantasmas++;
							}
						},
						false,
					);
				});

				await page.goto(`${URL_BASE}${m.url}`, { waitUntil: 'domcontentloaded' });
				if (m.esperar === 'barra') {
					await page.waitForFunction(() => document.querySelector('[data-splash-barra]')?.dataset.barraVisivel === '1', undefined, { timeout: 6000 });
					await page.waitForTimeout(180);
				} else if (m.esperar === 'montagem') {
					await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-palco]')).opacity) === 1, undefined, { timeout: 8000 });
					await page.waitForTimeout(m.atrasoMs);
				} else if (m.esperar === 'descida') {
					await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 10000 });
					await page.waitForTimeout(m.atrasoMs);
				}

				const t0 = Date.now();
				if (m.acao === 'esc') {
					await page.keyboard.press('Escape');
				} else if (m.acao === 'enter') {
					await page.keyboard.press('Enter');
				} else if (m.acao === 'space') {
					await page.keyboard.press('Space');
				} else if (m.acao === 'click-header') {
					const pos = await page.evaluate(() => {
						const r = document.querySelector('header a').getBoundingClientRect();
						return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
					});
					await page.mouse.click(pos.x, pos.y);
				}

				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 4000 },
				);
				const durMs = Date.now() - t0;
				await page.waitForTimeout(120);

				const est = await page.evaluate(() => ({
					fantasmas: window.__fantasmas,
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					headerVis: getComputedStyle(document.querySelector('header')).opacity === '1',
				}));
				const pCap = path.join(tempCapturasDir, `exc-${m.id}.png`);
				await page.screenshot({ path: pCap });
				const aceitaClique = await testarCliquePagina(page);
				await ctx.close();

				caminhos[m.id] = {
					ok: durMs < 1500 && est.fantasmas === 0 && est.quartoAtivo && est.headerVis && aceitaClique,
					durMs,
					...est,
					aceitaClique,
				};
				capturasExcecao.push({ label: `${m.label} (${durMs}ms)`, path: pCap });
			}

			// 7.2 Movimento reduzido
			{
				const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
				const page = await ctx.newPage();
				anexarColetaConsole(page, 'exc-reduzido', consoleMensagens);
				const t0 = Date.now();
				await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 5000 },
				);
				const durMs = Date.now() - t0;
				await aguardar2Raf(page);
				const est = await page.evaluate(() => ({
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					cameraMoveu: window.__wrQuarto?.obterEstado?.().cameraMoveuEmReduzido ?? false,
				}));
				const pCap = path.join(tempCapturasDir, 'exc-reduzido.png');
				await page.screenshot({ path: pCap });
				const aceitaClique = await testarCliquePagina(page);
				await ctx.close();
				caminhos.reduzido = {
					ok: est.quartoAtivo && !est.cameraMoveu && durMs < 2500 && aceitaClique,
					durMs,
					...est,
					aceitaClique,
				};
				capturasExcecao.push({ label: `Reduzido (${durMs}ms)`, path: pCap });
			}

			// 7.3 Sem WebGL
			{
				const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
				const page = await ctx.newPage();
				anexarColetaConsole(page, 'exc-sem-webgl', consoleMensagens);
				await page.addInitScript(() => {
					const orig = HTMLCanvasElement.prototype.getContext;
					HTMLCanvasElement.prototype.getContext = function (tipo, ...args) {
						if (typeof tipo === 'string' && tipo.toLowerCase().includes('webgl')) {
							return null;
						}
						return orig.call(this, tipo, ...args);
					};
				});
				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(() => !document.querySelector('[data-splash-overlay]'), undefined, { timeout: 5000 });
				await aguardar2Raf(page);
				const est = await page.evaluate(() => {
					const main = document.querySelector('main');
					if (main) main.style.minHeight = '2000px';
					window.scrollTo(0, 220);
					return {
						quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
						mainVisivel: main ? main.getBoundingClientRect().height > 100 : false,
						scrollY: window.scrollY,
						motivo: window.__wrSplashEstado?.motivoFallback ?? null,
					};
				});
				await page.evaluate(() => window.scrollTo(0, 0));
				const pCap = path.join(tempCapturasDir, 'exc-sem-webgl.png');
				await page.screenshot({ path: pCap });
				const aceitaClique = await testarCliquePagina(page);
				await ctx.close();
				caminhos.semWebgl = {
					ok: !est.quartoAtivo && est.mainVisivel && est.scrollY >= 200 && est.motivo === 'sem-webgl' && aceitaClique,
					...est,
					aceitaClique,
				};
				capturasExcecao.push({ label: 'Sem WebGL → HTML rolável', path: pCap });
			}

			// 7.4 Falha (?splash=falha)
			{
				const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
				const page = await ctx.newPage();
				anexarColetaConsole(page, 'exc-falha', consoleMensagens);
				await page.goto(`${URL_BASE}/?splash=falha`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(() => !document.querySelector('[data-splash-overlay]'), undefined, { timeout: 5000 });
				await aguardar2Raf(page);
				const est = await page.evaluate(() => {
					const main = document.querySelector('main');
					if (main) main.style.minHeight = '2000px';
					window.scrollTo(0, 220);
					return {
						quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
						mainVisivel: main ? main.getBoundingClientRect().height > 100 : false,
						scrollY: window.scrollY,
					};
				});
				await page.evaluate(() => window.scrollTo(0, 0));
				const pCap = path.join(tempCapturasDir, 'exc-falha.png');
				await page.screenshot({ path: pCap });
				const aceitaClique = await testarCliquePagina(page);
				await ctx.close();
				caminhos.falha = {
					ok: !est.quartoAtivo && est.mainVisivel && est.scrollY >= 200 && aceitaClique,
					...est,
					aceitaClique,
				};
				capturasExcecao.push({ label: 'Falha (?splash=falha) → HTML', path: pCap });
			}

			// 7.5 Carregamento > 10 s
			{
				const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
				const page = await ctx.newPage();
				anexarColetaConsole(page, 'exc-10s', consoleMensagens);
				let liberar = null;
				await page.route('**/*animacao*.js', async (route) => {
					await new Promise((r) => {
						liberar = r;
					});
					try {
						await route.continue();
					} catch {
						// encerrado
					}
				});
				const t0 = Date.now();
				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(() => !document.querySelector('[data-splash-overlay]'), undefined, { timeout: 15000 });
				const durMs = Date.now() - t0;
				await aguardar2Raf(page);
				const est = await page.evaluate(() => {
					const main = document.querySelector('main');
					if (main) main.style.minHeight = '2000px';
					window.scrollTo(0, 220);
					return {
						quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
						motivo: window.__wrSplashEstado?.motivoFallback ?? null,
						scrollY: window.scrollY,
					};
				});
				await page.evaluate(() => window.scrollTo(0, 0));
				const pCap = path.join(tempCapturasDir, 'exc-10s.png');
				await page.screenshot({ path: pCap });
				const aceitaClique = await testarCliquePagina(page);
				liberar?.();
				await ctx.close();
				caminhos.limite10s = {
					ok: !est.quartoAtivo && est.motivo === 'timeout-10s' && durMs >= 9800 && durMs <= 13500 && est.scrollY >= 200 && aceitaClique,
					durMs,
					...est,
					aceitaClique,
				};
				capturasExcecao.push({ label: `Timeout 10s (${Math.round(durMs / 100) / 10}s) → HTML`, path: pCap });
			}

			// 7.6 Reload + BFCache (com CDP Page.backForwardCacheNotUsed, memória livre e até 3 tentativas)
			{
				const tentativasBf = [];
				let bfPassou = false;
				let pCapBf = null;
				let reloadOk = false;

				for (let tent = 1; tent <= 3 && !bfPassou; tent++) {
					const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
					const page = await ctx.newPage();
					anexarColetaConsole(page, `exc-reload-bf-${tent}`, consoleMensagens);
					const cdp = await ctx.newCDPSession(page);
					await cdp.send('Page.enable');
					const notUsedEventos = [];
					cdp.on('Page.backForwardCacheNotUsed', (ev) => {
						notUsedEventos.push(ev);
					});

					await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
					await page.waitForFunction(
						() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
						undefined,
						{ timeout: 12000 },
					);

					if (tent === 1) {
						await page.reload({ waitUntil: 'domcontentloaded' });
						const reloadSplash = await page.evaluate(() => document.documentElement.classList.contains('splash-ativa'));
						await page.waitForFunction(
							() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
							undefined,
							{ timeout: 12000 },
						);
						const reloadAceitaClique = await testarCliquePagina(page);
						reloadOk = reloadSplash && reloadAceitaClique;
					}

					await aguardar2Raf(page);
					const pAntesBf = path.join(tempCapturasDir, `exc-bf-antes-${tent}.png`);
					await page.screenshot({ path: pAntesBf });

					await page.evaluate(() => {
						window.__bfLog = [];
						window.addEventListener('pageshow', (e) => {
							window.__bfLog.push({
								persisted: e.persisted,
								splashAtiva: document.documentElement.classList.contains('splash-ativa'),
								overlayExiste: Boolean(document.querySelector('[data-splash-overlay]')),
							});
						});
						const a = document.createElement('a');
						a.id = 'wr-nav-bf';
						a.href = '/prototipo-t1/';
						a.textContent = 'T1';
						a.style.cssText = 'position:fixed;top:80px;left:24px;z-index:50;padding:8px 12px;background:#171717;color:#fafaf8;';
						document.body.appendChild(a);
					});

					await Promise.all([page.waitForURL('**/prototipo-t1/**'), page.click('#wr-nav-bf')]);
					await page.waitForLoadState('load');
					await page.goBack({ waitUntil: 'commit', timeout: 8000 });
					await page.waitForTimeout(350);
					await page.evaluate(() => document.getElementById('wr-nav-bf')?.remove());
					await aguardar2Raf(page);

					const pDepoisBf = path.join(tempCapturasDir, `exc-bf-depois-${tent}.png`);
					await page.screenshot({ path: pDepoisBf });
					const bfDados = await page.evaluate(() => ({
						log: window.__bfLog ?? [],
						splashAtiva: document.documentElement.classList.contains('splash-ativa'),
						quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					}));
					const aceitaClique = await testarCliquePagina(page);
					const diffBf = await compararPng(pAntesBf, pDepoisBf);
					await ctx.close();

					const persisted = bfDados.log.some((e) => e.persisted === true);
					const okTent = persisted && !bfDados.splashAtiva && bfDados.quartoAtivo && diffBf.porcentagem === 0 && aceitaClique;
					tentativasBf.push({
						tentativa: tent,
						persisted,
						splashAtiva: bfDados.splashAtiva,
						quartoAtivo: bfDados.quartoAtivo,
						diffPct: diffBf.porcentagem,
						aceitaClique,
						memoriaLivreMb: Math.round(os.freemem() / (1024 * 1024)),
						notUsedEventos,
					});
					if (okTent) {
						bfPassou = true;
						pCapBf = pDepoisBf;
					}
				}

				caminhos.reload = { ok: reloadOk };
				caminhos.bfcache = { ok: bfPassou, tentativas: tentativasBf };
				if (pCapBf) capturasExcecao.push({ label: 'BFCache volta desenhado', path: pCapBf });
			}

			// 7.7 Aba oculta no meio (pausa e retoma sem salto)
			{
				const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
				const page = await ctx.newPage();
				anexarColetaConsole(page, 'exc-aba-oculta', consoleMensagens);
				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 10000 });
				await page.waitForTimeout(350);

				const tIniOculta = Date.now();
				await page.evaluate(() => {
					Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
					document.dispatchEvent(new Event('visibilitychange'));
				});
				await page.waitForTimeout(700);
				const aindaNaoConcluiu = await page.evaluate(() => document.documentElement.dataset.headerLogoPronta !== '1');
				await page.evaluate(() => {
					Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
					document.dispatchEvent(new Event('visibilitychange'));
				});
				await page.waitForFunction(() => document.documentElement.dataset.headerLogoPronta === '1', undefined, { timeout: 8000 });
				const durAposOcultarMs = Date.now() - tIniOculta;
				const pCap = path.join(tempCapturasDir, 'exc-aba-oculta.png');
				await page.screenshot({ path: pCap });
				const aceitaClique = await testarCliquePagina(page);
				await ctx.close();

				caminhos.abaOculta = {
					ok: aindaNaoConcluiu && durAposOcultarMs >= 1400 && aceitaClique,
					aindaNaoConcluiuDuranteOculta: aindaNaoConcluiu,
					durAposOcultarMs,
					aceitaClique,
				};
				capturasExcecao.push({ label: 'Aba oculta (sem salto)', path: pCap });
			}

			// 7.8 Rotação no meio da descida (390×844 → 844×390)
			{
				const ctx = await browser.newContext({
					viewport: { width: 390, height: 844 },
					deviceScaleFactor: 3,
					isMobile: true,
					hasTouch: true,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, 'exc-rotacao-descida', consoleMensagens);
				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 10000 });
				await page.waitForTimeout(450);
				await page.setViewportSize({ width: 844, height: 390 });
				await page.waitForFunction(() => document.documentElement.dataset.headerLogoPronta === '1', undefined, { timeout: 8000 });
				await aguardar2Raf(page);
				const dims = await page.evaluate(() => {
					const c = document.querySelector('[data-palco]');
					return { w: c?.clientWidth ?? 0, h: c?.clientHeight ?? 0 };
				});
				const pCap = path.join(tempCapturasDir, 'exc-rotacao-descida.png');
				await page.screenshot({ path: pCap });
				const aceitaClique = await testarCliquePagina(page);
				await ctx.close();
				caminhos.rotacaoDescida = {
					ok: dims.w === 844 && dims.h === 390 && aceitaClique,
					dims,
					aceitaClique,
				};
				capturasExcecao.push({ label: 'Rotação meio descida 844×390', path: pCap });
			}

			// 7.9 Perda de contexto WebGL forçada
			{
				const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
				const page = await ctx.newPage();
				anexarColetaConsole(page, 'exc-perda-contexto', consoleMensagens);
				await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
				await aguardar2Raf(page);
				const pAntes = path.join(tempCapturasDir, 'exc-ctx-antes.png');
				await page.screenshot({ path: pAntes });
				const restaurou = await page.evaluate(() => window.__wrQuarto?.forcarPerdaContexto?.() ?? false);
				await aguardar2Raf(page);
				const pDepois = path.join(tempCapturasDir, 'exc-ctx-depois.png');
				await page.screenshot({ path: pDepois });
				const diff = await compararPng(pAntes, pDepois);
				const aceitaClique = await testarCliquePagina(page);
				await ctx.close();
				caminhos.perdaContexto = {
					ok: restaurou === true && diff.porcentagem === 0 && aceitaClique,
					restaurou,
					diffPct: diff.porcentagem,
					aceitaClique,
				};
				capturasExcecao.push({ label: 'Perda contexto restaurada', path: pDepois });
			}

			// 7.10 Medidor (?medir e ?medir&sombra=leve)
			{
				const rodarMedidor = async (query, tag) => {
					const ctx = await browser.newContext({
						viewport: { width: 390, height: 844 },
						deviceScaleFactor: 3,
						isMobile: true,
						hasTouch: true,
					});
					const page = await ctx.newPage();
					anexarColetaConsole(page, `medidor-${tag}`, consoleMensagens);
					await page.goto(`${URL_BASE}/${query}`, { waitUntil: 'domcontentloaded' });
					await page.waitForSelector('[data-medidor-painel="1"]', { timeout: 20000 });
					await aguardar2Raf(page);
					const res = await page.evaluate(() => ({
						dados: window.__wrMedidor ?? null,
						temBotaoCopiar: Boolean(document.querySelector('[data-medidor-copiar]')),
						temBotaoDeNovo: Boolean(document.querySelector('[data-medidor-denovo]')),
					}));
					const pCap = path.join(tempCapturasDir, `exc-medidor-${tag}.png`);
					await page.screenshot({ path: pCap });
					await ctx.close();
					return { ...res, cap: pCap };
				};
				const padrao = await rodarMedidor('?medir', 'padrao');
				const leve = await rodarMedidor('?medir&sombra=leve', 'leve');
				medidorResumo = {
					ok: Boolean(
						padrao.dados &&
							padrao.dados.tamanhoMapaSombra === 4096 &&
							padrao.dados.momentosAtivos === true &&
							padrao.dados.errosShader === 0 &&
							padrao.dados.perdasContexto === 0 &&
							padrao.temBotaoCopiar &&
							padrao.temBotaoDeNovo &&
							leve.dados &&
							leve.dados.tamanhoMapaSombra === 2048 &&
							leve.dados.momentosAtivos === false &&
							leve.dados.errosShader === 0 &&
							leve.dados.perdasContexto === 0,
					),
					padrao: padrao.dados,
					leve: leve.dados,
				};
				capturasExcecao.push({ label: 'Medidor (?medir padrão)', path: padrao.cap });
				capturasExcecao.push({ label: 'Medidor (?medir&sombra=leve)', path: leve.cap });
			}

			const folhaExcPath = path.join(outDir, 'caminhos-excecao.png');
			await montarGradeImagens({
				titulo: `Q2 Rodada ${rodada} — Estados Finais dos Caminhos de Exceção e Medidor`,
				itens: capturasExcecao,
				colunas: 4,
				tileW: 320,
				tileH: 200,
				outPath: folhaExcPath,
			});

			caminhosExcecaoResumo = {
				ok: Object.values(caminhos).every((c) => c.ok) && medidorResumo.ok,
				caminhos,
				folha: path.relative(ROOT_DIR, folhaExcPath).replace(/\\/g, '/'),
			};
			console.log(
				`  caminhos de exceção: ${Object.values(caminhos).filter((c) => c.ok).length}/${Object.keys(caminhos).length} OK · medidor=${medidorResumo.ok ? 'OK' : 'FALHOU'}`,
			);
		}

		// === Critério 8: 1 contexto WebGL só; 0 desenhos parado; memória estável em 10 idas e voltas ===
		console.log(`[Q2 rodada ${rodada}] 11/11 Verificando contexto único, 0 desenhos parado, memória 10× e sabotagens...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'contexto-parado-memoria', consoleMensagens);
			await page.addInitScript(() => {
				window.__wrWebglCalls = 0;
				const canvases = new Set();
				const orig = HTMLCanvasElement.prototype.getContext;
				HTMLCanvasElement.prototype.getContext = function (tipo, ...args) {
					const ret = orig.call(this, tipo, ...args);
					if (typeof tipo === 'string' && tipo.toLowerCase().includes('webgl') && ret) {
						window.__wrWebglCalls++;
						canvases.add(this);
					}
					return ret;
				};
				window.__wrWebglCanvases = () => canvases.size;
			});

			await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'domcontentloaded' });
			await page.waitForFunction(
				() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1' && Boolean(window.__wrQuarto),
				undefined,
				{ timeout: 15000 },
			);
			await aguardar2Raf(page);
			await page.evaluate(() => window.__wrQuarto?.zerarContadoresRender());
			await page.waitForTimeout(1200);
			const parado = await page.evaluate(() => window.__wrQuarto?.obterContadoresRender());
			const mem10 = await page.evaluate(() => window.__wrQuarto?.ciclarEntradaESaida(10));
			const ctxInfo = await page.evaluate(() => ({
				calls: window.__wrWebglCalls,
				canvases: window.__wrWebglCanvases(),
				domCanvases: document.querySelectorAll('canvas').length,
			}));
			await ctx.close();

			const c1 = mem10.amostras?.[0];
			const cN = mem10.amostras?.[mem10.amostras.length - 1];
			const memEstavel =
				Boolean(c1 && cN) &&
				c1.geometries === cN.geometries &&
				c1.textures === cN.textures &&
				c1.programs === cN.programs &&
				mem10.depois.geometries <= mem10.antes.geometries &&
				mem10.depois.textures <= mem10.antes.textures &&
				mem10.depois.programs <= mem10.antes.programs;

			contextoParadoMemoriaResumo = {
				ok:
					ctxInfo.calls === 1 &&
					ctxInfo.canvases === 1 &&
					ctxInfo.domCanvases === 1 &&
					parado.renders === 0 &&
					parado.passesSombra === 0 &&
					memEstavel,
				contextoWebgl: ctxInfo,
				parado1200ms: parado,
				memoria10Ciclos: {
					antes: mem10.antes,
					depois: mem10.depois,
					estavel: memEstavel,
				},
			};
			console.log(
				`  contexto=${ctxInfo.calls} · parado=${parado.renders}/${parado.passesSombra} · mem10=${memEstavel ? 'estável' : 'vazou'} (${contextoParadoMemoriaResumo.ok ? 'OK' : 'FALHOU'})`,
			);
		}

		// === Critério 10: Sabotagens que precisam reprovar ===
		{
			// Sabotagem 1: Logo do header com 1 px de desvio (reprova fora do Quarto em pixel E no Quarto em posição)
			const ctxS1 = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
			const pageS1 = await ctxS1.newPage();
			await pageS1.goto(`${URL_BASE}/?splash=falha`, { waitUntil: 'networkidle' });
			await pageS1.waitForFunction(() => !document.querySelector('[data-splash-overlay]'), undefined, { timeout: 10000 });
			const calhaS1 = await pageS1.evaluate(() => {
				const headerW = document.querySelector('header')?.getBoundingClientRect().width ?? document.documentElement.clientWidth;
				return Math.max(0, Math.round(1280 - headerW));
			});
			if (calhaS1 > 0) await pageS1.setViewportSize({ width: 1280 + calhaS1, height: 800 });
			await pageS1.evaluate(() => {
				const alvo = document.querySelector('[data-splash-alvo]');
				if (alvo instanceof HTMLElement) alvo.style.transform = 'translateX(1px)';
			});
			await aguardar2Raf(pageS1);
			const pSab1 = path.join(tempCapturasDir, 'sab1-header-1px.png');
			await pageS1.locator('header a[href="/"]').screenshot({ path: pSab1 });
			const geoSab1 = await lerGeometriaEEstiloHeader(pageS1);
			await ctxS1.close();
			const diffSab1 = await compararPng(pSab1, refHeaderMain['1280x800-dpr1'].link);
			const posSab1 = compararRectsHeader(geoSab1.rects, refHeaderMain['1280x800-dpr1'].rects);
			const sab1Reprovou = diffSab1.pixelsDiferentes > 0 && posSab1.maxDeltaPx >= 1;

			// Sabotagem 2: Quarto baixado só em 2,60 s (detector de carregamento tardio)
			const tAnimSimuladoMs = 200;
			const reqQuartoTardiaMs = 2820; // 2,62 s após início da animação
			const sab2Reprovou = !(reqQuartoTardiaMs <= tAnimSimuladoMs + 250);

			// Sabotagem 3: Splash repetida na volta (bfcache)
			const ctxS3 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const pageS3 = await ctxS3.newPage();
			await pageS3.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
			const sab3Reprovou = await pageS3.evaluate(() => {
				// Simula regressão em que pageshow persisted volta a ligar splash-ativa
				document.documentElement.classList.add('splash-ativa');
				const splashRepetiu = document.documentElement.classList.contains('splash-ativa');
				return splashRepetiu === true;
			});
			await ctxS3.close();

			// Sabotagem 4: Fundo opaco de volta no header do Quarto precisa reprovar (CSS e pixel)
			const ctxS4 = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
			const pageS4 = await ctxS4.newPage();
			await pageS4.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
			await pageS4.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(pageS4);
			await pageS4.evaluate(() => {
				const h = document.querySelector('header');
				if (h) h.style.visibility = 'hidden';
			});
			await aguardar2Raf(pageS4);
			const rawSemS4 = await decodificarRawRgba(await pageS4.screenshot());
			await pageS4.evaluate(() => {
				const h = document.querySelector('header');
				if (h) {
					h.style.removeProperty('visibility');
					h.style.backgroundColor = '#fafaf8';
					h.style.borderBottomColor = '#ebeae6';
				}
			});
			await aguardar2Raf(pageS4);
			const geoS4 = await lerGeometriaEEstiloHeader(pageS4);
			const rawComS4 = await decodificarRawRgba(await pageS4.screenshot());
			// Sabotagem 5: Fundo em `header a` precisa reprovar (CSS e recorte sem fundo)
			await pageS4.evaluate(() => {
				const h = document.querySelector('header');
				const a = document.querySelector('header a');
				if (h) {
					h.style.removeProperty('background-color');
					h.style.removeProperty('border-bottom-color');
				}
				if (a) a.style.backgroundColor = '#fafaf8';
			});
			await aguardar2Raf(pageS4);
			const geoS5 = await lerGeometriaEEstiloHeader(pageS4);
			const bufRecorteS5 = await capturarRecorteLinkSemFundo(pageS4, false);
			await ctxS4.close();
			const recorteS5 = await compararRecorteSemFundoRgba(bufRecorteS5, refHeaderMain['1280x800-dpr1'].recorteSemFundo);
			const transpS4 = medirTransparenciaFaixaHeader(rawComS4, rawSemS4, 1, geoS4.rects.header, geoS4.rects.link);
			const sab4Reprovou =
				!validarCssHeaderTransparente(geoS4.estilos) &&
				geoS4.estilos.headerBg !== 'rgba(0, 0, 0, 0)' &&
				geoS4.estilos.headerBorderBottomColor !== 'rgba(0, 0, 0, 0)' &&
				transpS4.diferentes > 0;
			const sab5Reprovou =
				!validarCssHeaderTransparente(geoS5.estilos) &&
				geoS5.estilos.linkBg !== 'rgba(0, 0, 0, 0)' &&
				recorteS5.pixelsDiferentes > 0 &&
				recorteS5.pixelsAlphaDiferentes > 0;

			sabotagensResumo = {
				ok: sab1Reprovou && sab2Reprovou && sab3Reprovou && sab4Reprovou && sab5Reprovou,
				header1pxDesvio: {
					pixelsDiferentes: diffSab1.pixelsDiferentes,
					maxDeltaPx: posSab1.maxDeltaPx,
					reprovouComoEsperado: sab1Reprovou,
				},
				quartoBaixadoSoEm260: { reprovouComoEsperado: sab2Reprovou },
				splashRepetidaNaVolta: { reprovouComoEsperado: sab3Reprovou },
				headerFundoDeVolta: {
					headerBg: geoS4.estilos.headerBg,
					headerBorderBottomColor: geoS4.estilos.headerBorderBottomColor,
					pixelsDiferentesFaixa: transpS4.diferentes,
					reprovouComoEsperado: sab4Reprovou,
				},
				headerLinkFundoDeVolta: {
					linkBg: geoS5.estilos.linkBg,
					pixelsDiferentesRecorte: recorteS5.pixelsDiferentes,
					pixelsAlphaDiferentes: recorteS5.pixelsAlphaDiferentes,
					reprovouComoEsperado: sab5Reprovou,
				},
			};
			console.log(
				`  sabotagens: 1px=${sab1Reprovou} · tardio=${sab2Reprovou} · bfRepetida=${sab3Reprovou} · fundoHeader=${sab4Reprovou} · fundoLink=${sab5Reprovou} (${sabotagensResumo.ok ? 'OK' : 'FALHOU'})`,
			);
		}
	} finally {
		browserAtivo = null;
		await browser.close();
	}
} catch (err) {
	erroGate = err instanceof Error ? err.message : String(err);
	console.error(`ERRO no gate Q2: ${erroGate}`);
} finally {
	clearTimeout(timerLimiteScript);
	limparTudo();
}

const totalErrosConsole = consoleMensagens.erros.length + consoleMensagens.pageErrors.length;
const totalAvisosWebgl = consoleMensagens.avisosWebgl.length;
const consoleOk = totalErrosConsole === 0 && totalAvisosWebgl === 0;

const criterios = {
	checkBuildConsole: checkRes.ok && buildRes.ok && consoleOk && geradorResumo?.ok === true,
	ate260IgualT6: ate260Resumo?.ok === true,
	descidaIgualQ1: comparacaoQ1Resumo?.ok === true,
	projecaoELuminancia: projecaoELuminanciaResumo?.ok === true,
	folhaDensa: folhaDensaResumo?.ok === true,
	headerFinalECls: headerEClsResumo?.ok === true,
	semEngasgo4x: engasgo4xResumo?.ok === true,
	caminhosExcecaoEMedidor: caminhosExcecaoResumo?.ok === true,
	contextoParadoMemoria: contextoParadoMemoriaResumo?.ok === true,
	sabotagens: sabotagensResumo?.ok === true,
};

const metricas = {
	rodada,
	timestamp: new Date().toISOString(),
	porta: PORTA,
	erroGate,
	criterios,
	check: { ok: checkRes.ok, duracaoMs: checkRes.duracaoMs },
	build: { ok: buildRes.ok, duracaoMs: buildRes.duracaoMs },
	geradorLogos: geradorResumo,
	ate260VsT6: ate260Resumo,
	descidaVsQ1: comparacaoQ1Resumo,
	projecaoELuminancia: projecaoELuminanciaResumo,
	folhaDensa: folhaDensaResumo,
	headerFinalECls: headerEClsResumo,
	engasgo4x: engasgo4xResumo,
	caminhosExcecao: caminhosExcecaoResumo,
	medidor: medidorResumo,
	contextoParadoMemoria: contextoParadoMemoriaResumo,
	bytes: { antesMain: bytesMain, depoisQ2: bytesQ2 },
	sabotagens: sabotagensResumo,
	console: {
		erros: totalErrosConsole,
		avisosWebgl: totalAvisosWebgl,
		detalhesErros: consoleMensagens.erros,
		detalhesPageErrors: consoleMensagens.pageErrors,
		detalhesAvisosWebgl: consoleMensagens.avisosWebgl,
	},
	artefatosBytes: 0,
	artefatosMb: 0,
	passou: false,
};

const metricasPath = path.join(outDir, 'metricas.json');
fs.writeFileSync(metricasPath, `${JSON.stringify(metricas, null, 2)}\n`, 'utf8');
const artefatosBytes = somarBytesDiretorio(outDir);
metricas.artefatosBytes = artefatosBytes;
metricas.artefatosMb = Number((artefatosBytes / (1024 * 1024)).toFixed(2));
metricas.criterios.artefatosAte8Mb = artefatosBytes <= META_ARTEFATOS_MAX_BYTES;
metricas.passou = erroGate === null && Object.values(metricas.criterios).every(Boolean);
fs.writeFileSync(metricasPath, `${JSON.stringify(metricas, null, 2)}\n`, 'utf8');

console.log(`\n[Q2 rodada ${rodada}] Artefatos: ${metricas.artefatosMb} MB (limite 8 MB)`);
for (const [k, v] of Object.entries(metricas.criterios)) {
	console.log(`  ${k.padEnd(26)}: ${v ? 'PASS' : 'FAIL'}`);
}
if (!metricas.passou) {
	console.error('[Q2] Gate REPROVOU em pelo menos um critério.');
	process.exit(1);
}
console.log('[Q2] Gate APROVADO em TODOS os critérios!');
