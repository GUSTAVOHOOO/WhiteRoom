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

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4419);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const REF_Q2_COMMIT = 'c6857de';
const REF_Q3_COMMIT = '551cbad';
const REF_HEADER_ANTES_COMMIT = '0981091';

const argRodada = process.argv[2] ?? '1';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/q23-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}
const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q23', `rodada-${rodada}`);
const tmpRealDir = fs.realpathSync.native(os.tmpdir());
const tempBaseDir = path.join(tmpRealDir, `wr-q23-r${rodada}-${Date.now()}`);
const tempQ2RepoDir = path.join(tempBaseDir, 'q2-repo');
const tempQ3RepoDir = path.join(tempBaseDir, 'q3-repo');
const tempAntesRepoDir = path.join(tempBaseDir, 'antes-repo');
const tempCapturasDir = path.join(tempBaseDir, 'capturas');

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(tempCapturasDir, { recursive: true });

// Limites estritos do briefing Q2+Q3 e item 8 (nunca afrouxados)
const META_PIOR_QUADRO_4X_MS = 50.0;
const META_ESCURO_CONTATO_MAX_SRGB = 12.0;
const META_PASSAPORTE_ALTURA_MAX_M = 0.45;
const META_PASSAPORTE_DURACAO_MIN_S = 0.34;
const META_PASSAPORTE_VEL_MAX_MS = 2.5;
const META_PASSAPORTE_SALTO_D2_MAX_M = 0.002;
const META_PASSAPORTE_PARADA_MAX_S = 1.62;
const META_CONTRASTE_HEADER_MIN = 7.0;
const LIMIAR_TINTA_MASCARA_SRGB = 16;
const RECUO_PAISAGEM_ESTREITA_PX = 26;
const TIMEOUT_SCRIPT_MS = 5 * 60 * 1000;
const LIMITE_ARTEFATOS_MB = rodada >= 2 ? 3 : 8;
const META_ARTEFATOS_MAX_BYTES = LIMITE_ARTEFATOS_MB * 1024 * 1024;
const VOLTAS_ENGASGO = 5;

const VIEWPORTS = [
	{ id: '1440x900-dpr1', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '390x844-dpr3', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
];

const VIEWPORTS_HEADER_4 = [
	{ id: '1440x900', label: '1440×900 dpr 1', arquivo: 'chegada-1440x900.png', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080-dpr125', label: '1920×1080 dpr 1,25', arquivo: 'chegada-1920x1080-dpr125.png', width: 1920, height: 1080, dpr: 1.25, isMobile: false, hasTouch: false },
	{ id: '390x844', label: '390×844 dpr 3', arquivo: 'chegada-390x844.png', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
	{ id: '844x390', label: '844×390 dpr 3', arquivo: 'chegada-844x390.png', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
];

const TEMPOS_DESCIDA_12 = [0.15, 0.45, 0.75, 1.06, 1.12, 1.18, 1.24, 1.3, 1.42, 1.54, 1.68];

// Folha densa: 2,40 a 4,40 s a cada 0,06 s
const TEMPOS_FOLHA_DENSA = [];
for (let i = 0; i <= 33; i++) {
	TEMPOS_FOLHA_DENSA.push(Number((2.4 + i * 0.06).toFixed(2)));
}
if (TEMPOS_FOLHA_DENSA[TEMPOS_FOLHA_DENSA.length - 1] < 4.4) {
	TEMPOS_FOLHA_DENSA.push(4.4);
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
		req.setTimeout(800, () => {
			req.destroy();
			resolve(false);
		});
	});
}

async function subirServidorChaveavel(distInicial, porta) {
	if (await servidorRespondendo(`http://${HOST}:${porta}`)) {
		throw new Error(`Porta ${porta} já está ocupada.`);
	}
	let distAtivo = distInicial;
	const server = http.createServer((req, res) => {
		const reqPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
		const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
		let full = path.join(distAtivo, rel);
		if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
			full = path.join(full, 'index.html');
		}
		if (!full.startsWith(distAtivo) || !fs.existsSync(full)) {
			res.writeHead(404);
			res.end('Not found');
			return;
		}
		const ext = path.extname(full).toLowerCase();
		res.writeHead(200, {
			'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
		});
		fs.createReadStream(full).pipe(res);
	});
	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(porta, HOST, resolve);
	});
	return {
		server,
		definirDist(novoDist) {
			distAtivo = novoDist;
		},
		fechar() {
			return new Promise((resolve) => server.close(resolve));
		},
	};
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
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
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
	return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

async function medirContrastePixelsReais(page, rawSem, dpr, tipo, opcoes = {}) {
	const { rgbFrente = [23, 23, 23], incluirMascara = false } = opcoes;
	const info = await page.evaluate((t) => {
		const header = document.querySelector('header');
		const link = document.querySelector('header > div > a') ?? document.querySelector('header a');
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

	if (!info.visivel) {
		await page.evaluate((prev) => {
			document.getElementById('__wr_mask_bg')?.remove();
			const header = document.querySelector('header');
			const link = document.querySelector('header > div > a') ?? document.querySelector('header a');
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
		return {
			visivel: false,
			pixelsMascara: 0,
			piorContraste: null,
			piorRgb: null,
			piorCoord: null,
			...(incluirMascara ? { mascaraCoords: [] } : {}),
		};
	}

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
		const link = document.querySelector('header > div > a') ?? document.querySelector('header a');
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
	const mascaraCoords = incluirMascara ? [] : null;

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
			if (mascaraCoords) mascaraCoords.push([sx, sy]);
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
		...(incluirMascara ? { mascaraCoords } : {}),
	};
}

async function gerarImagemMascaraAmpliada(entradas, outPath) {
	const pad = 12;
	const gap = 8;
	const tituloH = 38;
	const labelH = 24;
	const painelW = 420;
	const painelH = 128;
	const totalW = pad * 2 + painelW * 3 + gap * 2;
	const linhasH = entradas.length * (labelH + painelH + gap) - gap;
	const totalH = tituloH + pad * 2 + linhasH;

	const composites = [
		{
			input: criarEtiquetaSvg(
				totalW,
				tituloH,
				'Prova da máscara de contraste 7:1 (pixels reais: ciano=contorno, magenta=glifos, vermelho=pior pixel)',
				'#171717',
				'#FAFAF8',
				14,
			),
			top: 0,
			left: 0,
		},
	];

	const marcarPonto = (buf, w, h, px, py) => {
		for (let dy = -2; dy <= 2; dy++) {
			for (let dx = -2; dx <= 2; dx++) {
				if (Math.abs(dx) === 2 && Math.abs(dy) === 2) continue;
				const nx = px + dx;
				const ny = py + dy;
				if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
				const o = (ny * w + nx) * 4;
				buf[o] = 230;
				buf[o + 1] = 20;
				buf[o + 2] = 20;
				buf[o + 3] = 255;
			}
		}
	};

	let yCur = tituloH + pad;
	for (const ent of entradas) {
		const { label, rawCom, rawSem, dpr, linkRect, contorno, nome } = ent;
		const w = rawSem.info.width;
		const h = rawSem.info.height;
		const padCss = 8;
		const rx0 = Math.max(0, Math.floor((linkRect.x - padCss) * dpr));
		const ry0 = Math.max(0, Math.floor((linkRect.y - padCss) * dpr));
		const rx1 = Math.min(w, Math.ceil((linkRect.x + linkRect.width + padCss) * dpr));
		const ry1 = Math.min(h, Math.ceil((linkRect.y + linkRect.height + padCss) * dpr));
		const cw = Math.max(1, rx1 - rx0);
		const ch = Math.max(1, ry1 - ry0);

		const bufReal = Buffer.alloc(cw * ch * 4);
		const bufOverlay = Buffer.alloc(cw * ch * 4);
		const bufBin = Buffer.alloc(cw * ch * 4, 255);

		for (let y = 0; y < ch; y++) {
			for (let x = 0; x < cw; x++) {
				const so = ((ry0 + y) * w + (rx0 + x)) * 4;
				const doff = (y * cw + x) * 4;
				bufReal[doff] = rawCom.data[so];
				bufReal[doff + 1] = rawCom.data[so + 1];
				bufReal[doff + 2] = rawCom.data[so + 2];
				bufReal[doff + 3] = 255;

				bufOverlay[doff] = rawSem.data[so];
				bufOverlay[doff + 1] = rawSem.data[so + 1];
				bufOverlay[doff + 2] = rawSem.data[so + 2];
				bufOverlay[doff + 3] = 255;
			}
		}

		for (const [sx, sy] of contorno.mascaraCoords ?? []) {
			const lx = sx - rx0;
			const ly = sy - ry0;
			if (lx < 0 || lx >= cw || ly < 0 || ly >= ch) continue;
			const o = (ly * cw + lx) * 4;
			bufOverlay[o] = Math.round(bufOverlay[o] * 0.35 + 0 * 0.65);
			bufOverlay[o + 1] = Math.round(bufOverlay[o + 1] * 0.35 + 184 * 0.65);
			bufOverlay[o + 2] = Math.round(bufOverlay[o + 2] * 0.35 + 217 * 0.65);
			bufBin[o] = 0;
			bufBin[o + 1] = 119;
			bufBin[o + 2] = 153;
		}
		for (const [sx, sy] of nome.mascaraCoords ?? []) {
			const lx = sx - rx0;
			const ly = sy - ry0;
			if (lx < 0 || lx >= cw || ly < 0 || ly >= ch) continue;
			const o = (ly * cw + lx) * 4;
			bufOverlay[o] = Math.round(bufOverlay[o] * 0.35 + 230 * 0.65);
			bufOverlay[o + 1] = Math.round(bufOverlay[o + 1] * 0.35 + 0 * 0.65);
			bufOverlay[o + 2] = Math.round(bufOverlay[o + 2] * 0.35 + 122 * 0.65);
			bufBin[o] = 179;
			bufBin[o + 1] = 0;
			bufBin[o + 2] = 89;
		}

		if (contorno.piorCoord) {
			marcarPonto(bufOverlay, cw, ch, contorno.piorCoord[0] - rx0, contorno.piorCoord[1] - ry0);
			marcarPonto(bufBin, cw, ch, contorno.piorCoord[0] - rx0, contorno.piorCoord[1] - ry0);
		}
		if (nome.piorCoord) {
			marcarPonto(bufOverlay, cw, ch, nome.piorCoord[0] - rx0, nome.piorCoord[1] - ry0);
			marcarPonto(bufBin, cw, ch, nome.piorCoord[0] - rx0, nome.piorCoord[1] - ry0);
		}

		const renderPainel = (rawBuf) =>
			sharp(rawBuf, { raw: { width: cw, height: ch, channels: 4 } })
				.resize(painelW, painelH, {
					fit: 'contain',
					kernel: 'nearest',
					background: { r: 245, g: 244, b: 240, alpha: 1 },
				})
				.png()
				.toBuffer();

		const [pReal, pOver, pBin] = await Promise.all([
			renderPainel(bufReal),
			renderPainel(bufOverlay),
			renderPainel(bufBin),
		]);

		const textoLabel = `${label} · contorno ${contorno.piorContraste}:1 (${contorno.pixelsMascara}px, rgb=${contorno.piorRgb?.join(',')}) · nome ${nome.piorContraste}:1 (${nome.pixelsMascara}px, rgb=${nome.piorRgb?.join(',')})`;
		composites.push({
			input: criarEtiquetaSvg(totalW - pad * 2, labelH, textoLabel, '#ECEBE6', '#171717', 11),
			top: yCur,
			left: pad,
		});
		yCur += labelH;
		composites.push({ input: pReal, top: yCur, left: pad });
		composites.push({ input: pOver, top: yCur, left: pad + painelW + gap });
		composites.push({ input: pBin, top: yCur, left: pad + (painelW + gap) * 2 });
		yCur += painelH + gap;
	}

	await sharp({
		create: { width: totalW, height: totalH, channels: 4, background: { r: 245, g: 244, b: 240, alpha: 1 } },
	})
		.composite(composites)
		.png({ compressionLevel: 9, palette: true, quality: 92 })
		.toFile(outPath);
}

function medirTransparenciaFaixaHeader(rawCom, rawSem, dpr, headerRect, linkRect, navRect = null) {
	const w = rawCom.info.width;
	const h = rawCom.info.height;
	const yMax = Math.min(h, Math.ceil((headerRect.y + headerRect.height) * dpr));
	const lx0 = Math.floor(linkRect.x * dpr);
	const ly0 = Math.floor(linkRect.y * dpr);
	const lx1 = Math.ceil((linkRect.x + linkRect.width) * dpr);
	const ly1 = Math.ceil((linkRect.y + linkRect.height) * dpr);
	const nx0 = navRect ? Math.floor((navRect.x - 1) * dpr) : -1;
	const ny0 = navRect ? Math.floor((navRect.y - 1) * dpr) : -1;
	const nx1 = navRect ? Math.ceil((navRect.x + navRect.width + 1) * dpr) : -1;
	const ny1 = navRect ? Math.ceil((navRect.y + navRect.height + 1) * dpr) : -1;

	let analisados = 0;
	let diferentes = 0;
	let maxCanal = 0;
	for (let y = 0; y < yMax; y++) {
		for (let x = 0; x < w; x++) {
			if (x >= lx0 && x < lx1 && y >= ly0 && y < ly1) continue;
			if (navRect && x >= nx0 && x < nx1 && y >= ny0 && y < ny1) continue;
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
	// Q6 adicionou links no <nav> (Menu de Obras e Contato); seleciona explicitamente o link da logo sem afrouxar limite
	const buf = await page.locator('header > div > a').screenshot({ omitBackground: true });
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

function compararRectsHeader(a, b, deslocamentoXEsperado = 0) {
	let maxDelta = 0;
	const deltas = {};
	for (const chave of ['header', 'container', 'link', 'alvo', 'nome']) {
		const ra = a[chave];
		const rb = b[chave];
		const expDx = chave === 'link' || chave === 'alvo' || chave === 'nome' ? deslocamentoXEsperado : 0;
		const d = Math.max(
			Math.abs(ra.x - (rb.x + expDx)),
			Math.abs(ra.y - rb.y),
			Math.abs(ra.width - rb.width),
			Math.abs(ra.height - rb.height),
		);
		deltas[chave] = Number(d.toFixed(3));
		if (d > maxDelta) maxDelta = d;
	}
	return {
		deslocamentoXEsperado,
		deslocamentoXRealLink: Number((a.link.x - b.link.x).toFixed(3)),
		maxDeltaPx: Number(maxDelta.toFixed(3)),
		deltas,
	};
}

async function lerGeometriaEEstiloHeader(page) {
	return page.evaluate(() => {
		const pick = (el) => {
			const r = el.getBoundingClientRect();
			return { x: r.x, y: r.y, width: r.width, height: r.height };
		};
		const header = document.querySelector('header');
		const container = document.querySelector('header > div');
		const link = document.querySelector('header > div > a') ?? document.querySelector('header a');
		const nav = document.querySelector('header > div > nav');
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
				nav: nav ? pick(nav) : null,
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

function scriptMonitorClaroesHeader() {
	window.__wrHeaderFlashes = [];
	window.__wrHeaderAmostras = 0;
	const checar = (origem) => {
		if (window.location.pathname !== '/') return;
		const root = document.documentElement;
		const header = document.querySelector('header');
		if (!root || !header) return;
		const overlay = document.querySelector('[data-splash-overlay]');
		const overlayCobrindo = Boolean(overlay && Number(getComputedStyle(overlay).opacity) > 0.99);
		const cs = getComputedStyle(header);
		const bg = cs.backgroundColor;
		const border = cs.borderBottomColor;
		const headerVisivel = Number(cs.opacity) > 0.001 && cs.visibility !== 'hidden';
		window.__wrHeaderAmostras++;
		if (root.classList.contains('quarto-ativo') && (bg !== 'rgba(0, 0, 0, 0)' || border !== 'rgba(0, 0, 0, 0)')) {
			window.__wrHeaderFlashes.push({ origem, motivo: 'opaco-em-quarto-ativo', bg, border, tMs: Math.round(performance.now()) });
		}
		if (!overlayCobrindo && headerVisivel && !root.classList.contains('quarto-ativo')) {
			window.__wrHeaderFlashes.push({ origem, motivo: 'sem-quarto-ativo-visivel', bg, border, tMs: Math.round(performance.now()) });
		}
	};
	const mo = new MutationObserver(() => checar('mutation'));
	const anexarObservadores = () => {
		if (document.documentElement) {
			mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
		}
		const h = document.querySelector('header');
		if (h) mo.observe(h, { attributes: true, attributeFilter: ['class', 'style'] });
		checar('domcontentloaded');
	};
	if (document.readyState === 'loading') {
		window.addEventListener('DOMContentLoaded', anexarObservadores, { once: true });
	} else {
		anexarObservadores();
	}
	window.addEventListener('pageshow', (e) => checar(e.persisted ? 'pageshow-persisted' : 'pageshow'));
	const tick = () => {
		checar('raf');
		if (window.__wrPararMonitorHeader !== true) {
			requestAnimationFrame(tick);
		}
	};
	requestAnimationFrame(tick);
}

async function decodificarRawRgba(pngPathOrBuf) {
	return sharp(pngPathOrBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

async function compararPng(pathA, pathB, limiar = 0.1, ignorarRects = []) {
	const rawA = await decodificarRawRgba(pathA);
	const rawB = await decodificarRawRgba(pathB);
	const w = rawA.info.width;
	const h = rawA.info.height;
	if (w !== rawB.info.width || h !== rawB.info.height) {
		throw new Error(`Dimensões divergentes: ${w}×${h} vs ${rawB.info.width}×${rawB.info.height}`);
	}
	const bufA = ignorarRects.length > 0 ? Buffer.from(rawA.data) : rawA.data;
	const bufB = ignorarRects.length > 0 ? Buffer.from(rawB.data) : rawB.data;
	for (const r of ignorarRects) {
		if (!r) continue;
		const x0 = Math.max(0, Math.floor(r.x));
		const y0 = Math.max(0, Math.floor(r.y));
		const x1 = Math.min(w, Math.ceil(r.x + r.width));
		const y1 = Math.min(h, Math.ceil(r.y + r.height));
		for (let y = y0; y < y1; y++) {
			for (let x = x0; x < x1; x++) {
				const o = (y * w + x) * 4;
				bufA[o] = bufB[o];
				bufA[o + 1] = bufB[o + 1];
				bufA[o + 2] = bufB[o + 2];
				bufA[o + 3] = bufB[o + 3];
			}
		}
	}
	const diff = pixelmatch(bufA, bufB, null, w, h, { threshold: limiar });
	const total = w * h;
	return {
		largura: w,
		altura: h,
		pixelsDiferentes: diff,
		porcentagem: Number(((diff / total) * 100).toFixed(4)),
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
		totalHomeGz: 0,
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
	res.totalHomeGz =
		res.indexHtmlGz +
		res.cssGz +
		res.controladorGz +
		res.animacaoGz +
		res.threeBaseGz +
		res.modoQuartoGz +
		res.vitrinesGz;
	return res;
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

async function montarGradeImagens({ titulo, itens, colunas, tileW, tileH, outPath, qualidade = 86 }) {
	const pad = 12;
	const gap = 8;
	const tituloH = 38;
	const labelH = 22;
	const linhas = Math.ceil(itens.length / colunas);
	const totalW = pad * 2 + colunas * tileW + (colunas - 1) * gap;
	const totalH = tituloH + pad * 2 + linhas * (tileH + labelH) + (linhas - 1) * gap;

	const composites = [
		{ input: criarEtiquetaSvg(totalW, tituloH, titulo, '#171717', '#FAFAF8', 15), top: 0, left: 0 },
	];

	for (let i = 0; i < itens.length; i++) {
		const col = i % colunas;
		const lin = Math.floor(i / colunas);
		const left = pad + col * (tileW + gap);
		const top = tituloH + pad + lin * (tileH + labelH + gap);

		const redim = await sharp(itens[i].path)
			.resize(tileW, tileH, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } })
			.png()
			.toBuffer();

		composites.push({ input: redim, top, left });
		composites.push({
			input: criarEtiquetaSvg(tileW, labelH, itens[i].label, '#ECEBE6', '#171717', 11),
			top: top + tileH,
			left,
		});
	}

	await sharp({
		create: { width: totalW, height: totalH, channels: 4, background: { r: 245, g: 244, b: 240, alpha: 1 } },
	})
		.composite(composites)
		.png({ compressionLevel: 9, palette: true, quality: qualidade })
		.toFile(outPath);
}

async function testarCliquePagina(page) {
	return page.evaluate(async () => {
		const btn = document.createElement('button');
		btn.id = 'wr-gate-click-probe';
		btn.type = 'button';
		btn.textContent = 'probe';
		btn.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:20000;width:44px;height:44px;opacity:0.01;';
		let clicou = false;
		btn.addEventListener('click', () => {
			clicou = true;
		});
		document.body.appendChild(btn);
		const rect = btn.getBoundingClientRect();
		const el = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
		btn.click();
		btn.remove();
		return clicou && el === btn;
	});
}

function somarBytesDiretorio(dir) {
	if (!fs.existsSync(dir)) return 0;
	let total = 0;
	for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, ent.name);
		total += ent.isDirectory() ? somarBytesDiretorio(p) : fs.statSync(p).size;
	}
	return total;
}

function mediana(arr) {
	if (arr.length === 0) return 0;
	const s = [...arr].sort((a, b) => a - b);
	const m = Math.floor(s.length / 2);
	return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
}

function percentil(arr, p) {
	if (arr.length === 0) return 0;
	const s = [...arr].sort((a, b) => a - b);
	const idx = Math.min(s.length - 1, Math.max(0, Math.floor((s.length - 1) * p)));
	return s[idx];
}

// ============================================================================
// Execução do Gate Q2+Q3 (porta 4419, 1 servidor chaveável, 1 navegador)
// ============================================================================
console.log(`[Q23 rodada ${rodada}] 1/8 Rodando astro check e astro build...`);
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

const distAtual = path.join(ROOT_DIR, 'dist');
const bytesDepois = medirDistGzip(distAtual);

const consoleMensagens = { erros: [], avisosWebgl: [], pageErrors: [] };
let srv = null;
let browserAtivo = null;
let erroGate = null;

const limparTemp = () => {
	for (const dir of [tempQ2RepoDir, tempQ3RepoDir, tempAntesRepoDir]) {
		try {
			const nm = path.join(dir, 'node_modules');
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

const timeoutGateMs = Number(process.env.WR_GATE_TIMEOUT_MS || Math.max(TIMEOUT_SCRIPT_MS, 15 * 60 * 1000));
const timerLimiteScript = setTimeout(async () => {
	console.error(`[Q23] Limite de ${Math.round(timeoutGateMs / 1000)}s atingido — fechando Chrome e servidor.`);
	try {
		await browserAtivo?.close();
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
}, timeoutGateMs);
timerLimiteScript.unref?.();

process.on('SIGINT', async () => {
	await srv?.fechar();
	limparTemp();
	process.exit(130);
});
process.on('SIGTERM', async () => {
	await srv?.fechar();
	limparTemp();
	process.exit(143);
});

const metricas = {
	rodada,
	timestamp: new Date().toISOString(),
	porta: PORTA,
	commitsReferencia: { q2: REF_Q2_COMMIT, q3: REF_Q3_COMMIT, headerAntes: REF_HEADER_ANTES_COMMIT },
	criterios: {},
	engasgo: null,
	compilacoesETexturas: null,
	contatoSemCaixaEscura: null,
	passaporte: null,
	excecoesParadoMemoriaBytes: null,
	headerTransparente: null,
	artefatos: null,
	console: null,
	erroGate: null,
	passou: false,
};

try {
	console.log(
		`[Q23 rodada ${rodada}] 2/9 Extraindo e buildando Q2 (${REF_Q2_COMMIT}), Q3 (${REF_Q3_COMMIT}) e base do header (${REF_HEADER_ANTES_COMMIT}) em pasta temporária...`,
	);
	const distQ2 = extrairEBuildarCommit(REF_Q2_COMMIT, tempQ2RepoDir);
	const distQ3 = extrairEBuildarCommit(REF_Q3_COMMIT, tempQ3RepoDir);
	const distAntes = extrairEBuildarCommit(REF_HEADER_ANTES_COMMIT, tempAntesRepoDir);
	const bytesAntesQ2 = medirDistGzip(distQ2);

	srv = await subirServidorChaveavel(distAtual, PORTA);
	const browser = await abrirNavegador();
	browserAtivo = browser;

	try {
		// ====================================================================
		// GATE 1: Engasgo (2,5 a 4,4 s, 5 voltas, CPU 1x e 4x, desktop e celular,
		// intercaladas com a Q2 sozinha c6857de)
		// ====================================================================
		console.log(`[Q23 rodada ${rodada}] 3/8 Gate 1 — Engasgo intercalado (${VOLTAS_ENGASGO} voltas × CPU 1×/4× × desktop/celular)...`);
		const medirUmaVolta = async (alvo, vp, cpuRate, voltaIdx) => {
			srv.definirDist(alvo === 'q23' ? distAtual : distQ2);
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			if (alvo === 'q23') {
				anexarColetaConsole(page, `engasgo-${vp.id}-cpu${cpuRate}-v${voltaIdx}`, consoleMensagens);
			}
			const cdp = await ctx.newCDPSession(page);
			if (cpuRate > 1) {
				await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
			}

			await page.addInitScript(() => {
				window.__wrRafLog = [];
				let last = 0;
				const tick = (agora) => {
					if (last > 0) {
						window.__wrRafLog.push({ tMs: agora, dtMs: agora - last });
					}
					last = agora;
					const est = window.__wrSplashEstado;
					const tHead = typeof window.__wrSplashHeadInicio === 'number' ? window.__wrSplashHeadInicio : 0;
					const tAnimAbs = est?.tempoAnimacaoInicioMs != null ? tHead + est.tempoAnimacaoInicioMs : null;
					const relS = tAnimAbs != null ? (agora - tAnimAbs) / 1000 : 0;
					if (document.documentElement.dataset.headerLogoPronta !== '1' || relS < 4.45) {
						requestAnimationFrame(tick);
					}
				};
				requestAnimationFrame(tick);
			});

			await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
			await page.waitForFunction(
				() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
				undefined,
				{ timeout: 30000 },
			);
			await page.waitForTimeout(180);

			const res = await page.evaluate(() => {
				const est = window.__wrSplashEstado ?? null;
				const tHead = typeof window.__wrSplashHeadInicio === 'number' ? window.__wrSplashHeadInicio : 0;
				const tAnimAbs = est?.tempoAnimacaoInicioMs != null ? tHead + est.tempoAnimacaoInicioMs : tHead;
				const log = window.__wrRafLog ?? [];
				const janela = log.filter((f) => {
					const relS = (f.tMs - tAnimAbs) / 1000;
					return relS >= 2.5 && relS <= 4.4;
				});
				const dts = janela.map((f) => f.dtMs).sort((a, b) => a - b);
				const pior = dts.length > 0 ? dts[dts.length - 1] : 0;
				const p95 = dts.length > 0 ? dts[Math.floor((dts.length - 1) * 0.95)] : 0;
				const med = dts.length > 0 ? dts[Math.floor(dts.length / 2)] : 0;
				const acima50 = janela
					.filter((f) => f.dtMs > 50)
					.map((f) => ({ relS: Number(((f.tMs - tAnimAbs) / 1000).toFixed(3)), dtMs: Number(f.dtMs.toFixed(1)) }));
				return {
					quadros: janela.length,
					piorMs: Number(pior.toFixed(1)),
					p95Ms: Number(p95.toFixed(1)),
					medianaMs: Number(med.toFixed(1)),
					acima50,
				};
			});
			await ctx.close();
			return res;
		};

		const engasgoTabela = {};
		let engasgoOk = true;
		for (const vp of VIEWPORTS) {
			for (const cpuRate of [1, 4]) {
				const chave = `${vp.id}_cpu${cpuRate}x`;
				const voltasQ23 = [];
				const voltasQ2 = [];
				for (let v = 1; v <= VOLTAS_ENGASGO; v++) {
					const ordem = v % 2 === 1 ? ['q23', 'q2'] : ['q2', 'q23'];
					for (const alvo of ordem) {
						const r = await medirUmaVolta(alvo, vp, cpuRate, v);
						if (alvo === 'q23') voltasQ23.push({ volta: v, ...r });
						else voltasQ2.push({ volta: v, ...r });
					}
				}
				const piorMaxQ23 = Math.max(...voltasQ23.map((r) => r.piorMs));
				const piorMedQ23 = Number(mediana(voltasQ23.map((r) => r.piorMs)).toFixed(1));
				const piorMaxQ2 = Math.max(...voltasQ2.map((r) => r.piorMs));
				const piorMedQ2 = Number(mediana(voltasQ2.map((r) => r.piorMs)).toFixed(1));
				const acima50TotalQ23 = voltasQ23.reduce((s, r) => s + r.acima50.length, 0);
				const okCenario =
					voltasQ23.every((r) => r.quadros >= 10) &&
					(cpuRate === 4 ? piorMaxQ23 <= META_PIOR_QUADRO_4X_MS && acima50TotalQ23 === 0 : piorMaxQ23 <= META_PIOR_QUADRO_4X_MS);
				if (!okCenario) engasgoOk = false;

				engasgoTabela[chave] = {
					ok: okCenario,
					q23: {
						piorMaxMs: piorMaxQ23,
						piorMedianaMs: piorMedQ23,
						p95MedianaMs: Number(mediana(voltasQ23.map((r) => r.p95Ms)).toFixed(1)),
						acima50Total: acima50TotalQ23,
						voltas: voltasQ23,
					},
					q2Sozinha: {
						piorMaxMs: piorMaxQ2,
						piorMedianaMs: piorMedQ2,
						p95MedianaMs: Number(mediana(voltasQ2.map((r) => r.p95Ms)).toFixed(1)),
						voltas: voltasQ2,
					},
				};
				console.log(
					`  ${chave}: Q2+Q3 piorMax=${piorMaxQ23}ms (med ${piorMedQ23}ms, >50=${acima50TotalQ23}) vs Q2 piorMax=${piorMaxQ2}ms (med ${piorMedQ2}ms) -> ${okCenario ? 'PASS' : 'FAIL'}`,
				);
			}
		}
		metricas.engasgo = { ok: engasgoOk, metaMs: META_PIOR_QUADRO_4X_MS, voltas: VOLTAS_ENGASGO, cenarios: engasgoTabela };
		srv.definirDist(distAtual);

		// ====================================================================
		// GATE 2: Compilações e envios de textura entre 2,55 e 4,40 s: 0
		// ====================================================================
		console.log(`[Q23 rodada ${rodada}] 4/8 Gate 2 — Compilações e envios de textura (2,55–4,40 s) + t=0...`);
		const medirGlDescida = async (vp) => {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `gl-descida-${vp.id}`, consoleMensagens);
			await page.addInitScript(() => {
				window.__wrGlEvents = [];
				const patch = (proto) => {
					if (!proto) return;
					for (const op of [
						'compileShader',
						'linkProgram',
						'texImage2D',
						'texSubImage2D',
						'texStorage2D',
						'compressedTexImage2D',
					]) {
						const orig = proto[op];
						if (typeof orig === 'function') {
							proto[op] = function (...args) {
								window.__wrGlEvents.push({ op, tMs: performance.now() });
								return orig.apply(this, args);
							};
						}
					}
				};
				patch(window.WebGLRenderingContext?.prototype);
				patch(window.WebGL2RenderingContext?.prototype);
			});

			await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
			await page.waitForFunction(
				() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
				undefined,
				{ timeout: 25000 },
			);
			await page.waitForTimeout(180);

			const res = await page.evaluate(() => {
				const est = window.__wrSplashEstado ?? null;
				const tHead = typeof window.__wrSplashHeadInicio === 'number' ? window.__wrSplashHeadInicio : 0;
				const tAnimAbs = est?.tempoAnimacaoInicioMs != null ? tHead + est.tempoAnimacaoInicioMs : tHead;
				const evs = window.__wrGlEvents ?? [];
				const naJanela = evs
					.map((e) => ({ op: e.op, relS: Number(((e.tMs - tAnimAbs) / 1000).toFixed(3)) }))
					.filter((e) => e.relS >= 2.55 && e.relS <= 4.4);
				const contagem = {
					compileShader: 0,
					linkProgram: 0,
					texImage2D: 0,
					texSubImage2D: 0,
					texStorage2D: 0,
					compressedTexImage2D: 0,
				};
				for (const e of naJanela) contagem[e.op]++;
				const totalAntes = evs.filter((e) => (e.tMs - tAnimAbs) / 1000 < 2.55).length;
				return {
					totalAntes255: totalAntes,
					totalNaJanela: naJanela.length,
					contagem,
					amostrasJanela: naJanela.slice(0, 20),
				};
			});
			await ctx.close();
			return { ...res, ok: res.totalNaJanela === 0 && res.totalAntes255 > 0 };
		};

		const glDesktop = await medirGlDescida(VIEWPORTS[0]);
		const glMobile = await medirGlDescida(VIEWPORTS[1]);

		// Verifica t = 0 idêntico (0,0000%) entre com Vitrines e &vazio (paisagem e retrato)
		const diffT0 = {};
		for (const vp of VIEWPORTS) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `t0-${vp.id}`, consoleMensagens);
			await page.goto(`${URL_BASE}/?quarto=entrada&t=0&vazio`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);
			const pV = path.join(tempCapturasDir, `t0-vazio-${vp.id}.png`);
			await page.screenshot({ path: pV });

			await page.goto(`${URL_BASE}/?quarto=entrada&t=0`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);
			const pC = path.join(tempCapturasDir, `t0-com-${vp.id}.png`);
			await page.screenshot({ path: pC });
			await ctx.close();
			diffT0[vp.id] = await compararPng(pV, pC, 0.1);
		}
		const t0Ok = Object.values(diffT0).every((d) => d.porcentagem === 0);
		metricas.compilacoesETexturas = {
			ok: glDesktop.ok && glMobile.ok && t0Ok,
			desktop: glDesktop,
			mobile: glMobile,
			diffT0,
		};
		console.log(
			`  GL 2,55–4,40s: desk=${glDesktop.totalNaJanela} · mob=${glMobile.totalNaJanela} (pré-aquecidos=${glDesktop.totalAntes255}/${glMobile.totalAntes255}) · t=0=${diffT0['1440x900-dpr1'].porcentagem}%/${diffT0['390x844-dpr3'].porcentagem}%`,
		);

		// ====================================================================
		// GATE 3: Contato sem caixa escura (0,96 a 1,50 s a 1/60 s, 4 Vitrines)
		// + prova de que a 551cbad REPROVA + contato-antes-depois.png
		// ====================================================================
		console.log(`[Q23 rodada ${rodada}] 5/8 Gate 3 — Sombra de contato (0,96–1,50 s a 1/60 s) + regressão 551cbad...`);
		const temposContato = [];
		for (let k = 0; k <= 32; k++) {
			temposContato.push(Number((0.96 + k / 60).toFixed(4)));
		}
		const temposCompararContato = [1.2, 1.24, 1.26, 1.28, 1.32, 1.38];

		// 3a. Captura &vazio e HEAD a cada 1/60 s (1440x900)
		const rawVazioPorT = new Map();
		const ctxVazio = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pageVazio = await ctxVazio.newPage();
		anexarColetaConsole(pageVazio, 'contato-vazio', consoleMensagens);
		await pageVazio.goto(`${URL_BASE}/?quarto&vazio&t=0.96`, { waitUntil: 'networkidle' });
		await pageVazio.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
		for (const t of [...new Set([...temposContato, ...temposCompararContato])]) {
			await pageVazio.evaluate((tempo) => window.__wrQuarto.seek(tempo), t);
			await aguardar2Raf(pageVazio);
			const buf = await pageVazio.screenshot();
			rawVazioPorT.set(t.toFixed(4), await decodificarRawRgba(buf));
		}
		await ctxVazio.close();

		const medirEscurecimentoPiso = (rawVazio, rawVit, pontos) => {
			const w = rawVazio.info.width;
			const h = rawVazio.info.height;
			const quedas = [];
			for (const [x, y] of pontos) {
				if (x < 2 || x >= w - 2 || y < 2 || y >= h - 2) continue;
				const idx = (y * w + x) * 4;
				const lv = lumSrgb(rawVazio.data[idx], rawVazio.data[idx + 1], rawVazio.data[idx + 2]);
				const lt = lumSrgb(rawVit.data[idx], rawVit.data[idx + 1], rawVit.data[idx + 2]);
				quedas.push(lv - lt);
			}
			if (quedas.length === 0) return { p25Srgb: 0, medianaSrgb: 0, maxSrgb: 0, n: 0 };
			return {
				p25Srgb: Number(percentil(quedas, 0.25).toFixed(2)),
				medianaSrgb: Number(mediana(quedas).toFixed(2)),
				maxSrgb: Number(Math.max(...quedas).toFixed(2)),
				n: quedas.length,
			};
		};

		const violacoesTelemetria = [];
		const violacoesPixel = [];
		let maxQuedaSemCorpoSrgb = 0;
		const pontosTracefarmPorT = new Map();
		const capturasContatoDepois = new Map();

		const ctxHeadContato = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pageHeadContato = await ctxHeadContato.newPage();
		anexarColetaConsole(pageHeadContato, 'contato-head', consoleMensagens);
		await pageHeadContato.goto(`${URL_BASE}/?quarto&t=0.96`, { waitUntil: 'networkidle' });
		await pageHeadContato.waitForFunction(
			() => document.documentElement.dataset.quartoPronto === '1' && Boolean(window.__wrVitrines),
			undefined,
			{ timeout: 15000 },
		);

		for (const t of [...new Set([...temposContato, ...temposCompararContato])].sort((a, b) => a - b)) {
			await pageHeadContato.evaluate((tempo) => window.__wrQuarto.seek(tempo), t);
			await aguardar2Raf(pageHeadContato);
			const estado = await pageHeadContato.evaluate(() => window.__wrVitrines.medirContatoAtual());
			const buf = await pageHeadContato.screenshot();
			const raw = await decodificarRawRgba(buf);
			const rawV = rawVazioPorT.get(t.toFixed(4));

			const tf = estado.obras.find((o) => o.id === 'tracefarm');
			if (tf) pontosTracefarmPorT.set(t.toFixed(4), tf.pontosPisoInternoTela);
			if (temposCompararContato.some((tc) => Math.abs(tc - t) < 1e-4)) {
				const p = path.join(tempCapturasDir, `contato-depois-${t.toFixed(2)}.png`);
				fs.writeFileSync(p, buf);
				capturasContatoDepois.set(t.toFixed(2), p);
			}

			for (const obra of estado.obras) {
				const semCorpoOpaco = obra.alturaOpacaAcimaPisoM <= 0.008;
				if (semCorpoOpaco && (obra.sombraContatoVisivel || obra.fatorSombraContato > 0.002)) {
					violacoesTelemetria.push({ t, obra: obra.id, fator: obra.fatorSombraContato, visivel: obra.sombraContatoVisivel });
				}
				if (semCorpoOpaco && obra.visivel && obra.pontosPisoInternoTela.length >= 4) {
					const esc = medirEscurecimentoPiso(rawV, raw, obra.pontosPisoInternoTela);
					if (esc.p25Srgb > maxQuedaSemCorpoSrgb) maxQuedaSemCorpoSrgb = esc.p25Srgb;
					if (esc.p25Srgb > META_ESCURO_CONTATO_MAX_SRGB) {
						violacoesPixel.push({ t, obra: obra.id, ...esc });
					}
				}
			}
		}
		await ctxHeadContato.close();

		// 3b. Prova que a 551cbad REPROVA no mesmo detector de pixel (TraceFarm 1,20–1,28 s)
		srv.definirDist(distQ3);
		const ctxAntes = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pageAntes = await ctxAntes.newPage();
		await pageAntes.goto(`${URL_BASE}/?quarto&t=1.20&vitrines=sobem`, { waitUntil: 'networkidle' });
		await pageAntes.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
		const capturasContatoAntes = new Map();
		const medidas551cbad = [];
		for (const t of temposCompararContato) {
			await pageAntes.evaluate((tempo) => window.__wrQuarto.seek(tempo), t);
			await aguardar2Raf(pageAntes);
			const buf = await pageAntes.screenshot();
			const p = path.join(tempCapturasDir, `contato-antes-${t.toFixed(2)}.png`);
			fs.writeFileSync(p, buf);
			capturasContatoAntes.set(t.toFixed(2), p);
			if (t <= 1.281) {
				const rawA = await decodificarRawRgba(buf);
				const rawV = rawVazioPorT.get(t.toFixed(4));
				const pts = pontosTracefarmPorT.get(t.toFixed(4)) ?? [];
				const esc = medirEscurecimentoPiso(rawV, rawA, pts);
				medidas551cbad.push({ t, ...esc });
			}
		}
		await ctxAntes.close();
		srv.definirDist(distAtual);

		const pior551cbadSrgb = Math.max(...medidas551cbad.map((m) => m.p25Srgb), 0);
		const q3ReprovouComoEsperado = pior551cbadSrgb > META_ESCURO_CONTATO_MAX_SRGB;

		// Monta contato-antes-depois.png (recortes ampliados da TraceFarm + visão geral lado a lado)
		const itensContato = [];
		for (const t of temposCompararContato) {
			const k = t.toFixed(2);
			const pAntesCrop = path.join(tempCapturasDir, `contato-crop-antes-${k}.png`);
			const pDepoisCrop = path.join(tempCapturasDir, `contato-crop-depois-${k}.png`);
			// Recorte centrado na TraceFarm (1440×900: x=540..1080, y=420..880)
			await sharp(capturasContatoAntes.get(k))
				.extract({ left: 540, top: 420, width: 540, height: 460 })
				.toFile(pAntesCrop);
			await sharp(capturasContatoDepois.get(k))
				.extract({ left: 540, top: 420, width: 540, height: 460 })
				.toFile(pDepoisCrop);
			itensContato.push(
				{ path: pAntesCrop, label: `ANTES (551cbad) · t = ${k.replace('.', ',')} s` },
				{ path: pDepoisCrop, label: `DEPOIS (Q2+Q3) · t = ${k.replace('.', ',')} s` },
			);
		}
		const contatoImgPath = path.join(rodada >= 2 ? tempCapturasDir : outDir, 'contato-antes-depois.png');
		await montarGradeImagens({
			titulo: 'Q2+Q3 — Sombra de contato na subida da TraceFarm: ANTES (551cbad) vs DEPOIS (sem caixa escura no vidro)',
			itens: itensContato,
			colunas: 2,
			tileW: 460,
			tileH: 392,
			outPath: contatoImgPath,
		});

		metricas.contatoSemCaixaEscura = {
			ok: violacoesTelemetria.length === 0 && violacoesPixel.length === 0 && q3ReprovouComoEsperado,
			quadrosAmostrados60Hz: temposContato.length,
			maxEscurecimentoSemCorpoHeadSrgb: maxQuedaSemCorpoSrgb,
			limiteSrgb: META_ESCURO_CONTATO_MAX_SRGB,
			violacoesTelemetria,
			violacoesPixel,
			regressao551cbad: {
				reprovouComoEsperado: q3ReprovouComoEsperado,
				piorEscurecimentoSrgb: pior551cbadSrgb,
				amostras: medidas551cbad,
			},
		};
		console.log(
			`  contato 60Hz (33q × 4 obras): HEAD max=${maxQuedaSemCorpoSrgb}sRGB (0 viol) · 551cbad=${pior551cbadSrgb}sRGB (reprovou=${q3ReprovouComoEsperado})`,
		);

		// ====================================================================
		// GATE 4: Passaporte (vel máxima, sem salto na 2ª diferença, 0 interpenetração, última parada <= 1,62 s)
		// ====================================================================
		console.log(`[Q23 rodada ${rodada}] 6/8 Gate 4 — Passaporte (velocidade, 2ª diferença, interpenetração, parada <= 1,62 s)...`);
		const ctxPass = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pagePass = await ctxPass.newPage();
		anexarColetaConsole(pagePass, 'passaporte-60hz', consoleMensagens);
		await pagePass.goto(`${URL_BASE}/?quarto&t=1.10`, { waitUntil: 'networkidle' });
		await pagePass.waitForFunction(
			() => document.documentElement.dataset.quartoPronto === '1' && Boolean(window.__wrVitrines),
			undefined,
			{ timeout: 15000 },
		);

		const dtPass = 1 / 60;
		const seriePass = [];
		let ultimaParadaVitrinesS = 0;
		let elevacoesAnt = null;
		for (let k = 0; k <= 40; k++) {
			const t = Number((1.1 + k * dtPass).toFixed(4));
			await pagePass.evaluate((tempo) => window.__wrQuarto.seek(tempo), t);
			const dados = await pagePass.evaluate(() => ({
				pass: window.__wrVitrines.medirPassaporteAtual(),
				contato: window.__wrVitrines.medirContatoAtual(),
			}));
			seriePass.push({ t, ...dados.pass });
			const elevAtuais = dados.contato.obras.map((o) => o.elevacaoBaseM);
			if (elevacoesAnt && elevAtuais.some((e, i) => Math.abs(e - elevacoesAnt[i]) > 1e-5)) {
				ultimaParadaVitrinesS = t;
			}
			elevacoesAnt = elevAtuais;
		}
		await ctxPass.close();

		let alturaMaxDescidaM = 0;
		let tIniMov = null;
		let tFimMov = 0;
		let velMaxMs = 0;
		let folgaMinVidroM = Infinity;
		let sombraSoltaNoAr = false;
		const d2Vals = [];

		for (let i = 0; i < seriePass.length; i++) {
			const cur = seriePass[i];
			if (cur.visivel) {
				if (cur.deslocYMetros > alturaMaxDescidaM) alturaMaxDescidaM = cur.deslocYMetros;
				if (cur.folgaSobreVidroMetros < folgaMinVidroM) folgaMinVidroM = cur.folgaSobreVidroMetros;
				if (cur.deslocYMetros > 0.2 && cur.castShadow) sombraSoltaNoAr = true;
			}
			if (i > 0) {
				const prev = seriePass[i - 1];
				const dy = Math.abs(cur.deslocYMetros - prev.deslocYMetros);
				const des = Math.abs(cur.escala - prev.escala);
				const v = dy / dtPass;
				if (v > velMaxMs) velMaxMs = v;
				if (dy > 1e-5 || des > 1e-5) {
					if (tIniMov === null) tIniMov = prev.t;
					tFimMov = cur.t;
				}
			}
			if (i > 0 && i < seriePass.length - 1) {
				const d2 = seriePass[i + 1].deslocYMetros - 2 * cur.deslocYMetros + seriePass[i - 1].deslocYMetros;
				d2Vals.push({ t: cur.t, d2 });
			}
		}

		let saltoD2MaxM = 0;
		let d2MaxAbsM = 0;
		for (let i = 0; i < d2Vals.length; i++) {
			if (Math.abs(d2Vals[i].d2) > d2MaxAbsM) d2MaxAbsM = Math.abs(d2Vals[i].d2);
			if (i > 0) {
				const salto = Math.abs(d2Vals[i].d2 - d2Vals[i - 1].d2);
				if (salto > saltoD2MaxM) saltoD2MaxM = salto;
			}
		}

		const duracaoMovS = tIniMov !== null ? Number((tFimMov - tIniMov).toFixed(4)) : 0;
		const ultimoFrameApos162 = seriePass.filter((s) => s.t > 1.625);
		const paradoApos162 = ultimoFrameApos162.every(
			(s) => Math.abs(s.deslocYMetros) < 1e-5 && Math.abs(s.escala - 1) < 1e-5 && s.castShadow === true,
		);
		const passaporteOk =
			alturaMaxDescidaM > 0.05 &&
			alturaMaxDescidaM <= META_PASSAPORTE_ALTURA_MAX_M &&
			duracaoMovS >= META_PASSAPORTE_DURACAO_MIN_S &&
			velMaxMs <= META_PASSAPORTE_VEL_MAX_MS &&
			saltoD2MaxM <= META_PASSAPORTE_SALTO_D2_MAX_M &&
			folgaMinVidroM >= 0 &&
			!sombraSoltaNoAr &&
			tFimMov <= META_PASSAPORTE_PARADA_MAX_S + 0.01 &&
			tFimMov > Math.max(ultimaParadaVitrinesS, 1.5) &&
			paradoApos162;

		metricas.passaporte = {
			ok: passaporteOk,
			alturaMaxDescidaM: Number(alturaMaxDescidaM.toFixed(4)),
			duracaoMovimentoS: duracaoMovS,
			tInicioMovS: tIniMov,
			ultimaParadaPassaporteS: tFimMov,
			ultimaParadaVitrinesS,
			velMaxMs: Number(velMaxMs.toFixed(3)),
			d2MaxAbsM: Number(d2MaxAbsM.toFixed(5)),
			saltoD2MaxM: Number(saltoD2MaxM.toFixed(5)),
			folgaMinVidroM: Number(folgaMinVidroM.toFixed(4)),
			sombraSoltaNoAr,
			paradoApos162,
		};
		console.log(
			`  passaporte: alt=${metricas.passaporte.alturaMaxDescidaM}m · dur=${duracaoMovS}s · vmax=${metricas.passaporte.velMaxMs}m/s · saltoD2=${metricas.passaporte.saltoD2MaxM}m · folga=${metricas.passaporte.folgaMinVidroM}m · fim=${tFimMov}s -> ${passaporteOk ? 'PASS' : 'FAIL'}`,
		);

		// ====================================================================
		// GATE 5 + ARTEFATOS: Folhas densas 2,40–4,40 s, chegadas finais,
		// caminhos de exceção com Vitrines, parado 0 draws/s, 10 ciclos,
		// lista acessível única, ?futuras sob demanda, bytes antes e depois
		// ====================================================================
		console.log(`[Q23 rodada ${rodada}] 7/8 Gate 5 e artefatos — Folha densa, chegadas, exceções, parado, memória 10× e bytes...`);

		// 5a. Folha densa 2,40→4,40 s (paisagem e retrato) + chegadas finais
		const gerarFolhaEChegada = async (vp, folhaPath, chegadaPath, colunas, tileW, tileH) => {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `folha-q23-${vp.id}`, consoleMensagens);
			const itens = [];

			await page.goto(`${URL_BASE}/?debug=t4&t=2.40`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.capturaPronta === '1', undefined, { timeout: 15000 });
			for (const tTot of TEMPOS_FOLHA_DENSA.filter((t) => t <= 2.6)) {
				await page.evaluate((t) => window.__wrT4Bench?.seek(t), tTot);
				await aguardar2Raf(page);
				const p = path.join(tempCapturasDir, `q23-densa-${vp.id}-${tTot.toFixed(2)}.png`);
				await page.screenshot({ path: p });
				itens.push({ label: `t = ${tTot.toFixed(2).replace('.', ',')} s (montagem)`, path: p });
			}

			await page.goto(`${URL_BASE}/?quarto=entrada&t=0`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
			for (const tTot of TEMPOS_FOLHA_DENSA.filter((t) => t > 2.6)) {
				const tQ = Number((tTot - 2.6).toFixed(4));
				await page.evaluate((t) => window.__wrQuarto?.seek(t), tQ);
				await aguardar2Raf(page);
				const p = path.join(tempCapturasDir, `q23-densa-${vp.id}-${tTot.toFixed(2)}.png`);
				await page.screenshot({ path: p });
				const fase = tTot <= 4.1 ? 'descida' : tTot <= 4.22 ? 'passaporte' : 'logo';
				itens.push({ label: `t = ${tTot.toFixed(2).replace('.', ',')} s (${fase})`, path: p });
			}

			// Captura chegada final real após pose final + logo pronta
			await page.evaluate(() => window.__wrQuarto?.aplicarPoseFinal());
			await aguardar2Raf(page);
			await page.screenshot({ path: chegadaPath });
			await ctx.close();

			await montarGradeImagens({
				titulo: `Q2+Q3 Rodada ${rodada} — Folha Densa 2,40→4,40 s (passo 0,06 s) · ${vp.label}`,
				itens,
				colunas,
				tileW,
				tileH,
				outPath: folhaPath,
			});
		};

		const folhaPaisagemPath = path.join(rodada >= 2 ? tempCapturasDir : outDir, 'folha-densa-paisagem.png');
		const folhaRetratoPath = path.join(rodada >= 2 ? tempCapturasDir : outDir, 'folha-densa-retrato.png');
		const chegada1440Path = path.join(rodada >= 2 ? tempCapturasDir : outDir, 'chegada-1440x900.png');
		const chegada390Path = path.join(rodada >= 2 ? tempCapturasDir : outDir, 'chegada-390x844.png');
		await gerarFolhaEChegada(VIEWPORTS[0], folhaPaisagemPath, chegada1440Path, 6, 320, 200);
		await gerarFolhaEChegada(VIEWPORTS[1], folhaRetratoPath, chegada390Path, 7, 195, 422);

		if (rodada === 1) {
			// Compacta chegada-390x844 (dpr 3 gera 1170×2532) mantendo nitidez para ficar bem abaixo de 8 MB
			const tmpCheg390 = path.join(tempCapturasDir, 'chegada-390-opt.png');
			await sharp(chegada390Path).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(tmpCheg390);
			fs.copyFileSync(tmpCheg390, chegada390Path);
		}

		// 5b. Caminhos de exceção da Q2 com Vitrines no estado final
		const caminhos = {};
		const momentosPular = [
			{ id: 'pular-1-barra', url: '/?gate=1&splash=lento', esperar: 'barra', acao: 'esc' },
			{ id: 'pular-2-montagem-ini', url: '/?gate=1', esperar: 'montagem', atrasoMs: 450, acao: 'click-header' },
			{ id: 'pular-3-montagem-fim', url: '/?gate=1', esperar: 'montagem', atrasoMs: 1800, acao: 'enter' },
			{ id: 'pular-4-descida-ini', url: '/?gate=1', esperar: 'descida', atrasoMs: 300, acao: 'space' },
			{ id: 'pular-5-descida-fim', url: '/?gate=1', esperar: 'descida', atrasoMs: 1150, acao: 'click-header' },
		];
		for (const m of momentosPular) {
			const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, `exc-${m.id}`, consoleMensagens);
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
				await page.waitForTimeout(150);
			} else if (m.esperar === 'montagem') {
				await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-palco]')).opacity) === 1, undefined, { timeout: 8000 });
				await page.waitForTimeout(m.atrasoMs);
			} else {
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 10000 });
				await page.waitForTimeout(m.atrasoMs);
			}
			const t0 = Date.now();
			if (m.acao === 'esc') await page.keyboard.press('Escape');
			else if (m.acao === 'enter') await page.keyboard.press('Enter');
			else if (m.acao === 'space') await page.keyboard.press('Space');
			else {
				const pos = await page.evaluate(() => {
					const r = document.querySelector('header a').getBoundingClientRect();
					return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
				});
				await page.mouse.click(pos.x, pos.y);
			}
			await page.waitForFunction(
				() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1' && Boolean(window.__wrVitrines),
				undefined,
				{ timeout: 5000 },
			);
			const durMs = Date.now() - t0;
			await aguardar2Raf(page);
			const est = await page.evaluate(() => {
				const med = window.__wrVitrines?.medirChegada();
				const pass = window.__wrVitrines?.medirPassaporteAtual();
				return {
					fantasmas: window.__fantasmas,
					obrasVisiveis: med?.obras.filter((o) => o.visivel).length ?? 0,
					passaporteEmRepouso: Boolean(pass && pass.visivel && Math.abs(pass.deslocYMetros) < 1e-4 && pass.escala >= 0.999),
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				};
			});
			const aceitaClique = await testarCliquePagina(page);
			await ctx.close();
			caminhos[m.id] = {
				ok: durMs < 1800 && est.fantasmas === 0 && est.obrasVisiveis === 4 && est.passaporteEmRepouso && est.quartoAtivo && aceitaClique,
				durMs,
				...est,
				aceitaClique,
			};
		}

		// Movimento reduzido
		{
			const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'exc-reduzido', consoleMensagens);
			await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'domcontentloaded' });
			await page.waitForFunction(
				() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1' && Boolean(window.__wrVitrines),
				undefined,
				{ timeout: 6000 },
			);
			await aguardar2Raf(page);
			const est = await page.evaluate(() => ({
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				cameraMoveu: window.__wrQuarto?.obterEstado?.().cameraMoveuEmReduzido ?? false,
				obrasVisiveis: window.__wrVitrines?.medirChegada().obras.filter((o) => o.visivel).length ?? 0,
				passaporteEmRepouso: Math.abs(window.__wrVitrines?.medirPassaporteAtual()?.deslocYMetros ?? 9) < 1e-4,
			}));
			const aceitaClique = await testarCliquePagina(page);
			await ctx.close();
			caminhos.reduzido = {
				ok: est.quartoAtivo && !est.cameraMoveu && est.obrasVisiveis === 4 && est.passaporteEmRepouso && aceitaClique,
				...est,
				aceitaClique,
			};
		}

		// Sem WebGL / Falha / Timeout 10s
		for (const modoFb of ['sem-webgl', 'falha', 'timeout-10s']) {
			const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await ctx.newPage();
			anexarColetaConsole(page, `exc-${modoFb}`, consoleMensagens);
			let liberar = null;
			if (modoFb === 'sem-webgl') {
				await page.addInitScript(() => {
					const orig = HTMLCanvasElement.prototype.getContext;
					HTMLCanvasElement.prototype.getContext = function (tipo, ...args) {
						if (typeof tipo === 'string' && tipo.toLowerCase().includes('webgl')) return null;
						return orig.call(this, tipo, ...args);
					};
				});
			} else if (modoFb === 'timeout-10s') {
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
			}
			await page.goto(`${URL_BASE}/${modoFb === 'falha' ? '?splash=falha' : ''}`, { waitUntil: 'domcontentloaded' });
			await page.waitForFunction(() => !document.querySelector('[data-splash-overlay]'), undefined, {
				timeout: modoFb === 'timeout-10s' ? 15000 : 5000,
			});
			await aguardar2Raf(page);
			const est = await page.evaluate(() => {
				const main = document.querySelector('main');
				if (main) main.style.minHeight = '2000px';
				window.scrollTo(0, 220);
				return {
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					mainVisivel: main ? main.getBoundingClientRect().height > 100 : false,
					scrollY: window.scrollY,
					itensDinamicosRestantes: document.querySelectorAll('li[data-obra-dinamica="1"]').length,
				};
			});
			const aceitaClique = await testarCliquePagina(page);
			liberar?.();
			await ctx.close();
			caminhos[modoFb] = {
				ok: !est.quartoAtivo && est.mainVisivel && est.scrollY >= 200 && est.itensDinamicosRestantes === 0 && aceitaClique,
				...est,
				aceitaClique,
			};
		}

		// Reload + BFCache
		{
			let bfPassou = false;
			let reloadOk = false;
			const tentativas = [];
			for (let tent = 1; tent <= 3 && !bfPassou; tent++) {
				const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
				const page = await ctx.newPage();
				anexarColetaConsole(page, `exc-bf-${tent}`, consoleMensagens);
				const cdp = await ctx.newCDPSession(page);
				await cdp.send('Page.enable');
				const notUsed = [];
				cdp.on('Page.backForwardCacheNotUsed', (ev) => notUsed.push(ev));

				await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1' && Boolean(window.__wrVitrines),
					undefined,
					{ timeout: 15000 },
				);
				if (tent === 1) {
					await page.reload({ waitUntil: 'domcontentloaded' });
					const splashReload = await page.evaluate(() => document.documentElement.classList.contains('splash-ativa'));
					await page.waitForFunction(
						() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1' && Boolean(window.__wrVitrines),
						undefined,
						{ timeout: 15000 },
					);
					const obrasReload = await page.evaluate(() => window.__wrVitrines?.medirChegada().obras.filter((o) => o.visivel).length ?? 0);
					reloadOk = splashReload && obrasReload === 4;
				}
				await aguardar2Raf(page);
				const pAntes = path.join(tempCapturasDir, `bf-antes-${tent}.png`);
				await page.screenshot({ path: pAntes });
				await page.evaluate(() => {
					window.__bfLog = [];
					window.addEventListener('pageshow', (e) => window.__bfLog.push({ persisted: e.persisted }));
					const a = document.createElement('a');
					a.id = 'wr-nav-bf';
					a.href = '/prototipo-t1/';
					a.textContent = 'T1';
					a.style.cssText = 'position:fixed;top:80px;left:24px;z-index:50;padding:8px 12px;';
					document.body.appendChild(a);
				});
				// Q6: page.click() dispara pointerdown real e dispensa a frase inicial antes de sair (gerando 0,043% de diff na volta);
				// acionar o <a> via .click() preserva o teste de bfcache com limite estrito diff.porcentagem === 0.
				await Promise.all([
					page.waitForURL('**/prototipo-t1/**'),
					page.evaluate(() => document.getElementById('wr-nav-bf')?.click()),
				]);
				await page.waitForLoadState('load');
				await page.goBack({ waitUntil: 'commit', timeout: 8000 });
				await page.waitForTimeout(350);
				await page.evaluate(() => document.getElementById('wr-nav-bf')?.remove());
				await aguardar2Raf(page);
				const pDepois = path.join(tempCapturasDir, `bf-depois-${tent}.png`);
				await page.screenshot({ path: pDepois });
				const diff = await compararPng(pAntes, pDepois);
				const bf = await page.evaluate(() => ({
					persisted: (window.__bfLog ?? []).some((e) => e.persisted === true),
					splashAtiva: document.documentElement.classList.contains('splash-ativa'),
					obras: window.__wrVitrines?.medirChegada().obras.filter((o) => o.visivel).length ?? 0,
				}));
				const aceitaClique = await testarCliquePagina(page);
				await ctx.close();
				const okTent = bf.persisted && !bf.splashAtiva && bf.obras === 4 && diff.porcentagem === 0 && aceitaClique;
				tentativas.push({ tent, ...bf, diffPct: diff.porcentagem, aceitaClique, notUsed });
				if (okTent) bfPassou = true;
			}
			caminhos.reload = { ok: reloadOk };
			caminhos.bfcache = { ok: bfPassou, tentativas };
		}

		// Aba oculta + Rotação no meio da descida + Perda de contexto WebGL
		{
			const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'exc-aba-oculta', consoleMensagens);
			await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'domcontentloaded' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 10000 });
			await page.waitForTimeout(350);
			const tIni = Date.now();
			await page.evaluate(() => {
				Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
				document.dispatchEvent(new Event('visibilitychange'));
			});
			await page.waitForTimeout(700);
			const pausou = await page.evaluate(() => document.documentElement.dataset.headerLogoPronta !== '1');
			await page.evaluate(() => {
				Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
				document.dispatchEvent(new Event('visibilitychange'));
			});
			await page.waitForFunction(() => document.documentElement.dataset.headerLogoPronta === '1', undefined, { timeout: 8000 });
			const durMs = Date.now() - tIni;
			const obras = await page.evaluate(() => window.__wrVitrines?.medirChegada().obras.filter((o) => o.visivel).length ?? 0);
			const aceitaClique = await testarCliquePagina(page);
			await ctx.close();
			caminhos.abaOculta = { ok: pausou && durMs >= 1400 && obras === 4 && aceitaClique, pausou, durMs, obras, aceitaClique };
		}

		{
			const ctx = await browser.newContext({
				viewport: { width: 390, height: 844 },
				deviceScaleFactor: 3,
				isMobile: true,
				hasTouch: true,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'exc-rotacao', consoleMensagens);
			await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'domcontentloaded' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 10000 });
			await page.waitForTimeout(450);
			await page.setViewportSize({ width: 844, height: 390 });
			await page.waitForFunction(() => document.documentElement.dataset.headerLogoPronta === '1', undefined, { timeout: 8000 });
			await aguardar2Raf(page);
			const est = await page.evaluate(() => ({
				w: document.querySelector('[data-palco]')?.clientWidth ?? 0,
				h: document.querySelector('[data-palco]')?.clientHeight ?? 0,
				obras: window.__wrVitrines?.medirChegada().obras.filter((o) => o.visivel).length ?? 0,
			}));
			const aceitaClique = await testarCliquePagina(page);
			await ctx.close();
			caminhos.rotacaoDescida = { ok: est.w === 844 && est.h === 390 && est.obras === 4 && aceitaClique, ...est, aceitaClique };
		}

		{
			const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'exc-perda-ctx', consoleMensagens);
			await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);
			const pAntes = path.join(tempCapturasDir, 'ctx-antes.png');
			await page.screenshot({ path: pAntes });
			const restaurou = await page.evaluate(() => window.__wrQuarto?.forcarPerdaContexto?.() ?? false);
			await aguardar2Raf(page);
			const pDepois = path.join(tempCapturasDir, 'ctx-depois.png');
			await page.screenshot({ path: pDepois });
			const diff = await compararPng(pAntes, pDepois);
			const aceitaClique = await testarCliquePagina(page);
			await ctx.close();
			caminhos.perdaContexto = { ok: restaurou === true && diff.porcentagem === 0 && aceitaClique, restaurou, diffPct: diff.porcentagem, aceitaClique };
		}

		// 5c. Parado (0 draws/s), 10 ciclos estáveis, lista acessível única, ?futuras sob demanda
		let paradoInfo = null;
		let mem10Info = null;
		let a11yUnicaInfo = null;
		let futurasInfo = null;
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'parado-mem-a11y', consoleMensagens);
			await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'domcontentloaded' });
			await page.waitForFunction(
				() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1' && Boolean(window.__wrQuarto) && Boolean(window.__wrVitrines),
				undefined,
				{ timeout: 15000 },
			);
			await aguardar2Raf(page);

			a11yUnicaInfo = await page.evaluate(() => {
				const listas = document.querySelectorAll('[data-quarto-obras]');
				const dentroMain = document.querySelectorAll('main [data-quarto-obras]');
				const navDuplicada = document.querySelectorAll('nav[data-quarto-obras]');
				const obrasHtml = window.__wrVitrines?.obterHtmlObras() ?? [];
				return {
					totalListas: listas.length,
					dentroMain: dentroMain.length,
					navDuplicada: navDuplicada.length,
					qtdObras: obrasHtml.length,
					nomes: obrasHtml.map((o) => o.nome),
					ok: listas.length === 1 && dentroMain.length === 1 && navDuplicada.length === 0 && obrasHtml.length === 4,
				};
			});

			const mem4 = await page.evaluate(() => ({
				obras: window.__wrVitrines.medirChegada().obras.length,
				mem: window.__wrQuarto.obterEstado().infoMemoria,
			}));

			await page.evaluate(() => window.__wrQuarto.zerarContadoresRender());
			await page.waitForTimeout(1200);
			paradoInfo = await page.evaluate(() => window.__wrQuarto.obterContadoresRender());

			const mem10 = await page.evaluate(() => window.__wrQuarto.ciclarEntradaESaida(10));
			const c1 = mem10.amostras?.[0];
			const cN = mem10.amostras?.[mem10.amostras.length - 1];
			const estavel =
				Boolean(c1 && cN) &&
				c1.geometries === cN.geometries &&
				c1.textures === cN.textures &&
				c1.programs === cN.programs &&
				mem10.depois.geometries <= mem10.antes.geometries &&
				mem10.depois.textures <= mem10.antes.textures &&
				mem10.depois.programs <= mem10.antes.programs;
			mem10Info = { antes: mem10.antes, depois: mem10.depois, estavel };

			await page.goto(`${URL_BASE}/?quarto&futuras`, { waitUntil: 'networkidle' });
			await page.waitForFunction(
				() => document.documentElement.dataset.quartoPronto === '1' && Boolean(window.__wrVitrines),
				undefined,
				{ timeout: 15000 },
			);
			const mem7 = await page.evaluate(() => ({
				obras: window.__wrVitrines.medirChegada().obras.length,
				mem: window.__wrQuarto.obterEstado().infoMemoria,
			}));
			futurasInfo = {
				padrao4: mem4,
				comFuturas7: mem7,
				// Sem ?futuras tem estritamente menos texturas (3 plaquetas a menos) e geometrias
				ok:
					mem4.obras === 4 &&
					mem7.obras === 7 &&
					mem4.mem.textures < mem7.mem.textures &&
					mem4.mem.geometries < mem7.mem.geometries,
			};
			await ctx.close();
		}

		const excecoesTodasOk = Object.values(caminhos).every((c) => c.ok);
		metricas.excecoesParadoMemoriaBytes = {
			ok:
				excecoesTodasOk &&
				paradoInfo.renders === 0 &&
				paradoInfo.passesSombra === 0 &&
				mem10Info.estavel &&
				a11yUnicaInfo.ok &&
				futurasInfo.ok,
			caminhosExcecao: caminhos,
			parado1200ms: paradoInfo,
			memoria10Ciclos: mem10Info,
			listaAcessivelUnica: a11yUnicaInfo,
			vitrinesFuturasSobDemanda: futurasInfo,
			bytesHome: {
				antesQ2: bytesAntesQ2,
				depoisQ23: bytesDepois,
				deltaTotalHomeGz: bytesDepois.totalHomeGz - bytesAntesQ2.totalHomeGz,
			},
		};
		console.log(
			`  exceções=${Object.values(caminhos).filter((c) => c.ok).length}/${Object.keys(caminhos).length} · parado=${paradoInfo.renders}/${paradoInfo.passesSombra} · mem10=${mem10Info.estavel} · a11yUnica=${a11yUnicaInfo.ok} · futuras=${futurasInfo.ok} · bytes=${bytesAntesQ2.totalHomeGz}→${bytesDepois.totalHomeGz} B gz`,
		);

		// ====================================================================
		// GATE 6: Header transparente no Quarto (itens 1 a 5 + sabotagem + artefatos rodada 2)
		// ====================================================================
		console.log(`[Q23 rodada ${rodada}] 8/9 Gate 6 — Header transparente (4 tamanhos, 12q descida, zero clarão, HTML/outras págs, ponteiro/foco, sabotagem)...`);
		{
			// 6a. Captura referências ANTES (0981091) nos 4 tamanhos + splash <= 2,60 s + HTML fallbacks + /prototipo-t1/
			srv.definirDist(distAntes);
			const refAntesQuarto = {};
			for (const vp of VIEWPORTS_HEADER_4) {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
				await aguardar2Raf(page);
				const geo = await lerGeometriaEEstiloHeader(page);
				const pAntes = path.join(tempCapturasDir, `header-antes-${vp.id}.png`);
				await page.screenshot({ path: pAntes });
				const recorteSemFundo = await capturarRecorteLinkSemFundo(page, true);
				refAntesQuarto[vp.id] = { geo, path: pAntes, recorteSemFundo };
				await ctx.close();
			}

			// Referência splash até 2,60 s (0981091)
			const temposSplashRef = [0, 1.25, 2.4, 2.59];
			const refSplashAntes = {};
			for (const vp of VIEWPORTS) {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				await page.goto(`${URL_BASE}/?debug=t4&t=0`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.capturaPronta === '1', undefined, { timeout: 15000 });
				refSplashAntes[vp.id] = {};
				for (const t of temposSplashRef) {
					await page.evaluate((tempo) => window.__wrT4Bench?.seek(tempo), t);
					await aguardar2Raf(page);
					const p = path.join(tempCapturasDir, `splash-antes-${vp.id}-${t.toFixed(2)}.png`);
					await page.screenshot({ path: p });
					refSplashAntes[vp.id][t.toFixed(2)] = p;
				}
				await ctx.close();
			}

			// Referência HTML simples (falha, sem-webgl, timeout-10s, sem-js) e /prototipo-t1/ na 0981091
			const capturarHeaderHtml = async (modo, prefixo) => {
				const ctx = await browser.newContext({
					viewport: { width: 1280, height: 800 },
					deviceScaleFactor: 1,
					javaScriptEnabled: modo !== 'sem-js',
				});
				const page = await ctx.newPage();
				let liberar = null;
				if (prefixo === 'depois') anexarColetaConsole(page, `header-html-${modo}`, consoleMensagens);
				if (modo === 'sem-webgl') {
					await page.addInitScript(() => {
						const orig = HTMLCanvasElement.prototype.getContext;
						HTMLCanvasElement.prototype.getContext = function (tipo, ...args) {
							if (typeof tipo === 'string' && tipo.toLowerCase().includes('webgl')) return null;
							return orig.call(this, tipo, ...args);
						};
					});
				} else if (modo === 'timeout-10s') {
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
				}
				const url =
					modo === 'falha'
						? `${URL_BASE}/?splash=falha`
						: modo === 'prototipo-t1'
							? `${URL_BASE}/prototipo-t1/`
							: `${URL_BASE}/`;
				await page.goto(url, { waitUntil: modo === 'timeout-10s' ? 'domcontentloaded' : 'networkidle' });
				if (modo === 'falha' || modo === 'sem-webgl' || modo === 'timeout-10s') {
					await page.waitForFunction(() => !document.querySelector('[data-splash-overlay]'), undefined, {
						timeout: modo === 'timeout-10s' ? 15000 : 8000,
					});
				}
				if (modo !== 'sem-js') await aguardar2Raf(page);
				const outP = path.join(tempCapturasDir, `html-hdr-${prefixo}-${modo}.png`);
				let navRectRel = null;
				if (modo === 'prototipo-t1') {
					await page.screenshot({ path: outP });
				} else {
					if (prefixo === 'depois') {
						navRectRel = await page.evaluate(() => {
							const h = document.querySelector('header')?.getBoundingClientRect();
							const n = document.querySelector('header > div > nav')?.getBoundingClientRect();
							if (!h || !n) return null;
							return { x: n.x - h.x - 2, y: n.y - h.y - 2, width: n.width + 4, height: n.height + 4 };
						});
					}
					await page.locator('header').screenshot({ path: outP });
				}
				liberar?.();
				await ctx.close();
				return { path: outP, navRectRel };
			};

			const modosHtmlRef = ['falha', 'sem-webgl', 'timeout-10s', 'sem-js', 'prototipo-t1'];
			const refHtmlAntes = {};
			for (const modo of modosHtmlRef) {
				refHtmlAntes[modo] = await capturarHeaderHtml(modo, 'antes');
			}

			// Volta para o build atual (HEAD)
			srv.definirDist(distAtual);

			// 6b. Item 1 + Item 5 (pose final nos 4 tamanhos, contraste 7:1 nos pixels reais de contorno e glifos)
			const poseFinal4 = {};
			const capturasDepoisQuarto = {};
			const entradasMascaraProva = [];
			for (const vp of VIEWPORTS_HEADER_4) {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `header-pose-${vp.id}`, consoleMensagens);
				await page.addInitScript(() => {
					window.__wrClsTotal = 0;
					try {
						const po = new PerformanceObserver((list) => {
							for (const e of list.getEntries()) {
								if (!e.hadRecentInput) window.__wrClsTotal += e.value;
							}
						});
						po.observe({ type: 'layout-shift', buffered: true });
					} catch {
						// ignora
					}
				});

				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 20000 },
				);
				await page.waitForTimeout(120);
				await aguardar2Raf(page);

				const geo = await lerGeometriaEEstiloHeader(page);
				const clsTotal = await page.evaluate(() => Number((window.__wrClsTotal || 0).toFixed(6)));
				const bufCom = await page.screenshot();

				// Salva chegada final no outDir (rodada >= 2) ou temp (rodada 1)
				const destChegada = path.join(rodada >= 2 ? outDir : tempCapturasDir, vp.arquivo);
				await sharp(bufCom).png({ compressionLevel: 9, palette: true, quality: 95, effort: 10 }).toFile(destChegada);
				capturasDepoisQuarto[vp.id] = destChegada;

				await page.evaluate(() => {
					const h = document.querySelector('header');
					if (h) h.style.opacity = '0';
				});
				await aguardar2Raf(page);
				const bufSem = await page.screenshot();
				await page.evaluate(() => {
					const h = document.querySelector('header');
					if (h) h.style.removeProperty('opacity');
				});
				await aguardar2Raf(page);

				const rawCom = await decodificarRawRgba(bufCom);
				const rawSem = await decodificarRawRgba(bufSem);
				const contrasteLogo = await medirContrastePixelsReais(page, rawSem, vp.dpr, 'contorno', {
					incluirMascara: rodada >= 2,
				});
				const contrasteNome = await medirContrastePixelsReais(page, rawSem, vp.dpr, 'nome', {
					incluirMascara: rodada >= 2,
				});
				const bufRecorteSemFundo = await capturarRecorteLinkSemFundo(page, false);
				await ctx.close();

				if (rodada >= 2) {
					entradasMascaraProva.push({
						label: vp.label,
						rawCom,
						rawSem,
						dpr: vp.dpr,
						linkRect: geo.rects.link,
						contorno: contrasteLogo,
						nome: contrasteNome,
					});
				}

				const { mascaraCoords: _mcLogo, ...contrasteLogoMetric } = contrasteLogo;
				const { mascaraCoords: _mcNome, ...contrasteNomeMetric } = contrasteNome;
				const transparencia = medirTransparenciaFaixaHeader(rawCom, rawSem, vp.dpr, geo.rects.header, geo.rects.link, geo.rects.nav);
				const recorteVsMain = await compararRecorteSemFundoRgba(
					bufRecorteSemFundo,
					refAntesQuarto[vp.id].recorteSemFundo,
				);
				const ehPaisagemEstreita = vp.width > vp.height && vp.height <= 500;
				const recuoEsperado = ehPaisagemEstreita ? RECUO_PAISAGEM_ESTREITA_PX : 0;
				const posCmp = compararRectsHeader(geo.rects, refAntesQuarto[vp.id].geo.rects, recuoEsperado);
				const svgIdentico = geo.svgHtml === refAntesQuarto[vp.id].geo.svgHtml;
				const piorContraste = Math.min(contrasteLogoMetric.piorContraste, contrasteNomeMetric.piorContraste);

				const cssOk = validarCssHeaderTransparente(geo.estilos);

				poseFinal4[vp.id] = {
					label: vp.label,
					ok:
						cssOk &&
						transparencia.diferentes === 0 &&
						recorteVsMain.pixelsDiferentes === 0 &&
						posCmp.maxDeltaPx === 0 &&
						svgIdentico &&
						clsTotal === 0 &&
						contrasteLogoMetric.pixelsMascara > 0 &&
						contrasteNomeMetric.pixelsMascara > 0 &&
						piorContraste >= META_CONTRASTE_HEADER_MIN,
					cssOk,
					estilos: geo.estilos,
					transparenciaFaixa: transparencia,
					recorteLogoNomeSemFundo: recorteVsMain,
					posicaoVs0981091: posCmp,
					svgIdentico,
					clsTotal,
					contrasteLogo: contrasteLogoMetric,
					contrasteNome: contrasteNomeMetric,
					piorContraste,
				};
			}

			let imagemMascaraProva = null;
			if (rodada >= 2 && entradasMascaraProva.length > 0) {
				const outMascara = path.join(outDir, 'mascara-contraste-ampliada.png');
				await gerarImagemMascaraAmpliada(entradasMascaraProva, outMascara);
				imagemMascaraProva = path.relative(ROOT_DIR, outMascara).replace(/\\/g, '/');
			}

			// 6c. Quadros da descida em que o header aparece nos 4 tamanhos (contraste 7:1 em contorno e glifos)
			const descida12 = {};
			for (const vp of VIEWPORTS_HEADER_4) {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `header-descida12-${vp.id}`, consoleMensagens);
				await page.goto(`${URL_BASE}/?quarto=entrada&t=0`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
				const quadros = [];
				let piorVp = Infinity;
				for (const tQ of TEMPOS_DESCIDA_12) {
					await page.evaluate((tempo) => window.__wrQuarto?.seek(tempo), tQ);
					await aguardar2Raf(page);
					const geo = await lerGeometriaEEstiloHeader(page);
					const cssTransp =
						geo.estilos.headerBg === 'rgba(0, 0, 0, 0)' &&
						geo.estilos.headerBorderBottomColor === 'rgba(0, 0, 0, 0)';
					if (tQ <= 1.06) {
						quadros.push({
							tQuartoS: tQ,
							headerVisivel: false,
							ok: cssTransp,
						});
						continue;
					}
					const opPrev = await page.evaluate(() => {
						const h = document.querySelector('header');
						const prev = h?.style.opacity ?? '';
						if (h) h.style.opacity = '0';
						return prev;
					});
					await aguardar2Raf(page);
					const rawSem = await decodificarRawRgba(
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
					const cLogo = await medirContrastePixelsReais(page, rawSem, vp.dpr, 'contorno');
					const cNome = await medirContrastePixelsReais(page, rawSem, vp.dpr, 'nome');
					const valoresVisiveis = [];
					if (cLogo.visivel && cLogo.piorContraste !== null) valoresVisiveis.push(cLogo.piorContraste);
					if (cNome.visivel && cNome.piorContraste !== null) valoresVisiveis.push(cNome.piorContraste);
					const piorQ = valoresVisiveis.length > 0 ? Math.min(...valoresVisiveis) : 0;
					if (piorQ < piorVp) piorVp = piorQ;
					const logoOk = !cLogo.visivel || (cLogo.pixelsMascara > 0 && cLogo.piorContraste >= META_CONTRASTE_HEADER_MIN);
					const nomeOk = cNome.visivel && cNome.pixelsMascara > 0 && cNome.piorContraste >= META_CONTRASTE_HEADER_MIN;
					quadros.push({
						tQuartoS: tQ,
						headerVisivel: true,
						contornoVisivel: cLogo.visivel,
						logoPixels: cLogo.pixelsMascara,
						nomePixels: cNome.pixelsMascara,
						logoMin: cLogo.piorContraste,
						nomeMin: cNome.piorContraste,
						piorContraste: piorQ,
						piorRgbLogo: cLogo.piorRgb,
						piorRgbNome: cNome.piorRgb,
						ok: cssTransp && logoOk && nomeOk,
					});
				}
				await ctx.close();
				descida12[vp.id] = {
					ok: quadros.every((q) => q.ok),
					piorContraste: Number.isFinite(piorVp) ? Number(piorVp.toFixed(2)) : 0,
					quadros,
				};
			}

			// 6d. Item 2 — Nenhum clarão da faixa branca em todos os fluxos + splash 0,0000% até 2,60 s
			const claroes = {};
			const rodarFluxoMonitorado = async (id, fn, opcoesCtx = {}) => {
				const ctx = await browser.newContext({
					viewport: { width: 1440, height: 900 },
					deviceScaleFactor: 1,
					...opcoesCtx,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `header-clarao-${id}`, consoleMensagens);
				await page.addInitScript(scriptMonitorClaroesHeader);
				const extra = await fn(page);
				await aguardar2Raf(page);
				const res = await page.evaluate(() => {
					window.__wrPararMonitorHeader = true;
					const h = document.querySelector('header');
					const cs = h ? getComputedStyle(h) : null;
					return {
						amostras: window.__wrHeaderAmostras ?? 0,
						flashes: window.__wrHeaderFlashes ?? [],
						bgFinal: cs?.backgroundColor ?? '',
						borderFinal: cs?.borderBottomColor ?? '',
					};
				});
				await ctx.close();
				claroes[id] = {
					ok:
						res.amostras > 0 &&
						res.flashes.length === 0 &&
						res.bgFinal === 'rgba(0, 0, 0, 0)' &&
						res.borderFinal === 'rgba(0, 0, 0, 0)' &&
						(extra?.ok ?? true),
					...res,
					...(extra ?? {}),
				};
			};

			await rodarFluxoMonitorado('trocaSplashSala', async (page) => {
				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 20000 },
				);
			});

			await rodarFluxoMonitorado('pularMontagem', async (page) => {
				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-palco]')).opacity) === 1, undefined, { timeout: 10000 });
				await page.waitForTimeout(450);
				await page.keyboard.press('Escape');
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 8000 },
				);
			});

			await rodarFluxoMonitorado('pularDescida', async (page) => {
				await page.goto(`${URL_BASE}/?gate=1`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 12000 });
				await page.waitForTimeout(350);
				await page.keyboard.press('Space');
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 8000 },
				);
			});

			await rodarFluxoMonitorado(
				'reduzido',
				async (page) => {
					await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
					await page.waitForFunction(
						() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
						undefined,
						{ timeout: 10000 },
					);
				},
				{ reducedMotion: 'reduce' },
			);

			await rodarFluxoMonitorado('reload', async (page) => {
				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 20000 },
				);
				await page.reload({ waitUntil: 'domcontentloaded' });
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 20000 },
				);
			});

			await rodarFluxoMonitorado('bfcachePersisted', async (page) => {
				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 20000 },
				);
				await page.evaluate(() => {
					window.__bfPersisted = false;
					window.addEventListener('pageshow', (e) => {
						if (e.persisted) window.__bfPersisted = true;
					});
					const a = document.createElement('a');
					a.id = 'wr-bf-hdr';
					a.href = '/prototipo-t1/';
					a.textContent = 'T1';
					a.style.cssText = 'position:fixed;top:80px;left:24px;z-index:50;padding:8px 12px;';
					document.body.appendChild(a);
				});
				await Promise.all([page.waitForURL('**/prototipo-t1/**'), page.click('#wr-bf-hdr')]);
				await page.waitForLoadState('load');
				await page.goBack({ waitUntil: 'commit', timeout: 8000 });
				await page.waitForTimeout(350);
				await page.evaluate(() => document.getElementById('wr-bf-hdr')?.remove());
				const persisted = await page.evaluate(() => Boolean(window.__bfPersisted));
				return { persisted, ok: persisted };
			});

			await rodarFluxoMonitorado('quartoParado', async (page) => {
				await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
			});

			await rodarFluxoMonitorado('quartoEntrada', async (page) => {
				await page.goto(`${URL_BASE}/?quarto=entrada`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 20000 },
				);
			});

			// Splash até 2,60 s idêntica 0,0000% à 0981091
			const splashAte260 = {};
			for (const vp of VIEWPORTS) {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `header-splash-${vp.id}`, consoleMensagens);
				await page.goto(`${URL_BASE}/?debug=t4&t=0`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.capturaPronta === '1', undefined, { timeout: 15000 });
				splashAte260[vp.id] = {};
				for (const t of temposSplashRef) {
					await page.evaluate((tempo) => window.__wrT4Bench?.seek(tempo), t);
					await aguardar2Raf(page);
					const pAtual = path.join(tempCapturasDir, `splash-depois-${vp.id}-${t.toFixed(2)}.png`);
					await page.screenshot({ path: pAtual });
					const diff = await compararPng(pAtual, refSplashAntes[vp.id][t.toFixed(2)]);
					splashAte260[vp.id][t.toFixed(2)] = { ...diff, ok: diff.pixelsDiferentes === 0 };
				}
				await ctx.close();
			}
			const splashAte260Ok = Object.values(splashAte260).every((m) => Object.values(m).every((x) => x.ok));

			// 6e. Item 3 — Versão simples em HTML (sem WebGL, falha, 10 s, sem JS) e /prototipo-t1/: 0,0000% pixel a pixel (ignorando apenas <nav> novo da Q6)
			const htmlEOutrasPaginas = {};
			for (const modo of modosHtmlRef) {
				const capDepois = await capturarHeaderHtml(modo, 'depois');
				const ignorar = capDepois.navRectRel ? [capDepois.navRectRel] : [];
				const diff = await compararPng(capDepois.path, refHtmlAntes[modo].path, 0.1, ignorar);
				htmlEOutrasPaginas[modo] = { ...diff, ok: diff.pixelsDiferentes === 0 };
			}
			const htmlEOutrasOk = Object.values(htmlEOutrasPaginas).every((x) => x.ok);

			// 6f. Item 4 — Área vazia do header não captura ponteiro; link captura; foco de teclado visível sobre a sala
			let ponteiroEFoco = null;
			{
				const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
				const page = await ctx.newPage();
				anexarColetaConsole(page, 'header-ponteiro-foco', consoleMensagens);
				await page.goto(`${URL_BASE}/`, { waitUntil: 'domcontentloaded' });
				await page.waitForFunction(
					() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
					undefined,
					{ timeout: 20000 },
				);
				await aguardar2Raf(page);

				const ponteiro = await page.evaluate(() => {
					const header = document.querySelector('header');
					const link = document.querySelector('header > div > a') ?? document.querySelector('header a');
					const nav = document.querySelector('header > div > nav');
					const alvo = document.querySelector('[data-splash-alvo]');
					const nome = link?.querySelector('span:last-child');
					const canvas = document.querySelector('[data-palco]');
					const hr = header.getBoundingClientRect();
					const lr = link.getBoundingClientRect();
					const nrNav = nav?.getBoundingClientRect() ?? null;
					const ar = alvo.getBoundingClientRect();
					const nr = nome.getBoundingClientRect();
					const vazioMaxX = nrNav ? Math.max(Math.round(lr.right + 80), Math.floor(nrNav.left - 24)) : Math.round(hr.width * 0.85);
					const vazioMeioX = Math.round((lr.right + vazioMaxX) * 0.5);

					const pontosVazios = [
						[vazioMeioX, Math.round(hr.top + hr.height * 0.5)],
						[vazioMaxX, Math.round(hr.top + hr.height * 0.5)],
						[Math.round(lr.right + 40), Math.round(hr.bottom - 1)],
					];
					const acertosVazios = pontosVazios.map(([x, y]) => {
						const el = document.elementFromPoint(x, y);
						return {
							x,
							y,
							tag: el?.tagName ?? null,
							capturadoPeloHeader: Boolean(el && header.contains(el)),
						};
					});
					const elLogo = document.elementFromPoint(ar.left + ar.width / 2, ar.top + ar.height / 2);
					const elNome = document.elementFromPoint(nr.left + nr.width / 2, nr.top + nr.height / 2);
					return {
						headerPointerEvents: getComputedStyle(header).pointerEvents,
						linkPointerEvents: getComputedStyle(link).pointerEvents,
						canvasPointerEventsBaseAstro: canvas ? getComputedStyle(canvas).pointerEvents : '',
						acertosVazios,
						logoCapturaLink: Boolean(elLogo && link.contains(elLogo)),
						nomeCapturaLink: Boolean(elNome && link.contains(elNome)),
						coords: {
							vazioClique: { x: vazioMeioX, y: Math.round(hr.top + hr.height * 0.5) },
							arrastoIni: { x: Math.round(lr.right + 60), y: Math.round(hr.top + hr.height * 0.5) },
							arrastoFim: { x: vazioMaxX, y: Math.round(hr.top + hr.height * 0.5) },
							logoCentro: { x: Math.round(ar.left + ar.width / 2), y: Math.round(ar.top + ar.height / 2) },
						},
					};
				});

				// Foco de teclado (Tab até o link do header, antes de clicar em qualquer elemento)
				await page.keyboard.press('Tab');
				await aguardar2Raf(page);
				const foco = await page.evaluate(() => {
					const link = document.querySelector('header > div > a') ?? document.querySelector('header a');
					const ativo = document.activeElement === link;
					const focusVisible = link?.matches(':focus-visible') ?? false;
					const cs = link ? getComputedStyle(link) : null;
					const res = {
						ativo,
						focusVisible,
						outlineStyle: cs?.outlineStyle ?? '',
						outlineWidth: cs?.outlineWidth ?? '',
						outlineColor: cs?.outlineColor ?? '',
						outlineOffset: cs?.outlineOffset ?? '',
					};
					if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
					return res;
				});

				// 6f-1. Clique real e arrasto real na área vazia do header (DOM real, Base.astro intacto com canvas pointer-events: none)
				await page.evaluate(() => {
					const header = document.querySelector('header');
					window.__wrGestosReal = {
						cliques: [],
						arrasto: [],
						eventosNoHeader: 0,
					};
					const regHeader = () => {
						window.__wrGestosReal.eventosNoHeader++;
					};
					const regClick = (e) => {
						window.__wrGestosReal.cliques.push({
							tag: e.target instanceof Element ? e.target.tagName : null,
							capturadoPeloHeader: Boolean(header && e.target instanceof Node && header.contains(e.target)),
							x: Math.round(e.clientX),
							y: Math.round(e.clientY),
						});
					};
					const regPtr = (e) => {
						window.__wrGestosReal.arrasto.push({
							tipo: e.type,
							tag: e.target instanceof Element ? e.target.tagName : null,
							capturadoPeloHeader: Boolean(header && e.target instanceof Node && header.contains(e.target)),
							x: Math.round(e.clientX),
							y: Math.round(e.clientY),
						});
					};
					header?.addEventListener('pointerdown', regHeader);
					header?.addEventListener('pointermove', regHeader);
					header?.addEventListener('pointerup', regHeader);
					header?.addEventListener('click', regHeader);
					document.addEventListener('click', regClick);
					document.addEventListener('pointerdown', regPtr);
					document.addEventListener('pointermove', regPtr);
					document.addEventListener('pointerup', regPtr);
					window.__wrLimparGestosReal = () => {
						header?.removeEventListener('pointerdown', regHeader);
						header?.removeEventListener('pointermove', regHeader);
						header?.removeEventListener('pointerup', regHeader);
						header?.removeEventListener('click', regHeader);
						document.removeEventListener('click', regClick);
						document.removeEventListener('pointerdown', regPtr);
						document.removeEventListener('pointermove', regPtr);
						document.removeEventListener('pointerup', regPtr);
					};
				});
				await page.mouse.click(ponteiro.coords.vazioClique.x, ponteiro.coords.vazioClique.y);
				await page.mouse.move(ponteiro.coords.arrastoIni.x, ponteiro.coords.arrastoIni.y);
				await page.mouse.down();
				await page.mouse.move(ponteiro.coords.arrastoFim.x, ponteiro.coords.arrastoFim.y, { steps: 6 });
				await page.mouse.up();
				const gestosDomReal = await page.evaluate(() => {
					const g = window.__wrGestosReal;
					window.__wrLimparGestosReal?.();
					const downs = g.arrasto.filter((e) => e.tipo === 'pointerdown');
					const moves = g.arrasto.filter((e) => e.tipo === 'pointermove');
					const ups = g.arrasto.filter((e) => e.tipo === 'pointerup');
					return {
						receptorClique: g.cliques[0]?.tag ?? null,
						cliquesTotal: g.cliques.length,
						downs: downs.length,
						moves: moves.length,
						ups: ups.length,
						receptoresArrasto: [...new Set(g.arrasto.map((e) => e.tag))],
						eventosNoHeader: g.eventosNoHeader,
						algumCapturadoPeloHeader:
							g.cliques.some((e) => e.capturadoPeloHeader) || g.arrasto.some((e) => e.capturadoPeloHeader),
					};
				});

				// 6f-2. Confirma que, com camada subjacente interativa (canvas em z-index 0, apenas no teste sem mudar Base.astro),
				// clique e arrasto na área vazia chegam ao <canvas>, enquanto clique na logo continua chegando em `header a`
				await page.evaluate(() => {
					const canvas = document.querySelector('[data-palco]');
					const header = document.querySelector('header');
					const link = document.querySelector('header a');
					if (canvas instanceof HTMLElement) canvas.style.pointerEvents = 'auto';
					window.__wrGestosCanvas = {
						canvasCliques: 0,
						canvasDowns: 0,
						canvasMoves: 0,
						canvasUps: 0,
						headerVazioEventos: 0,
						linkClicado: false,
					};
					const onCClick = () => { window.__wrGestosCanvas.canvasCliques++; };
					const onCDown = () => { window.__wrGestosCanvas.canvasDowns++; };
					const onCMove = () => { window.__wrGestosCanvas.canvasMoves++; };
					const onCUp = () => { window.__wrGestosCanvas.canvasUps++; };
					const onHeaderVazio = (e) => {
						if (link && e.target instanceof Node && link.contains(e.target)) return;
						window.__wrGestosCanvas.headerVazioEventos++;
					};
					const onLinkClick = (e) => {
						e.preventDefault();
						window.__wrGestosCanvas.linkClicado = true;
					};
					canvas?.addEventListener('click', onCClick);
					canvas?.addEventListener('pointerdown', onCDown);
					canvas?.addEventListener('pointermove', onCMove);
					canvas?.addEventListener('pointerup', onCUp);
					header?.addEventListener('pointerdown', onHeaderVazio);
					header?.addEventListener('click', onHeaderVazio);
					link?.addEventListener('click', onLinkClick);
					window.__wrLimparGestosCanvas = () => {
						canvas?.removeEventListener('click', onCClick);
						canvas?.removeEventListener('pointerdown', onCDown);
						canvas?.removeEventListener('pointermove', onCMove);
						canvas?.removeEventListener('pointerup', onCUp);
						header?.removeEventListener('pointerdown', onHeaderVazio);
						header?.removeEventListener('click', onHeaderVazio);
						link?.removeEventListener('click', onLinkClick);
						if (canvas instanceof HTMLElement) canvas.style.removeProperty('pointer-events');
						if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
					};
				});
				await page.mouse.click(ponteiro.coords.vazioClique.x, ponteiro.coords.vazioClique.y);
				await page.mouse.move(ponteiro.coords.arrastoIni.x, ponteiro.coords.arrastoIni.y);
				await page.mouse.down();
				await page.mouse.move(ponteiro.coords.arrastoFim.x, ponteiro.coords.arrastoFim.y, { steps: 6 });
				await page.mouse.up();
				await page.mouse.click(ponteiro.coords.logoCentro.x, ponteiro.coords.logoCentro.y);
				const gestosCanvasSubjacente = await page.evaluate(() => {
					const g = window.__wrGestosCanvas;
					window.__wrLimparGestosCanvas?.();
					return g;
				});
				await ctx.close();

				const vaziosLivres = ponteiro.acertosVazios.every((p) => !p.capturadoPeloHeader);
				const gestosDomRealOk =
					ponteiro.canvasPointerEventsBaseAstro === 'none' &&
					gestosDomReal.receptorClique === 'BODY' &&
					gestosDomReal.cliquesTotal >= 1 &&
					gestosDomReal.downs >= 2 &&
					gestosDomReal.moves >= 4 &&
					gestosDomReal.ups >= 2 &&
					gestosDomReal.receptoresArrasto.length === 1 &&
					gestosDomReal.receptoresArrasto[0] === 'BODY' &&
					gestosDomReal.eventosNoHeader === 0 &&
					!gestosDomReal.algumCapturadoPeloHeader;
				const gestosCanvasOk =
					gestosCanvasSubjacente.canvasCliques >= 1 &&
					gestosCanvasSubjacente.canvasDowns >= 2 &&
					gestosCanvasSubjacente.canvasMoves >= 4 &&
					gestosCanvasSubjacente.canvasUps >= 2 &&
					gestosCanvasSubjacente.headerVazioEventos === 0 &&
					gestosCanvasSubjacente.linkClicado === true;
				const focoVisivelOk =
					foco.ativo &&
					foco.focusVisible &&
					foco.outlineStyle !== 'none' &&
					parseFloat(foco.outlineWidth) >= 2 &&
					foco.outlineColor === 'rgb(23, 23, 23)';

				ponteiroEFoco = {
					ok:
						ponteiro.headerPointerEvents === 'none' &&
						ponteiro.linkPointerEvents === 'auto' &&
						vaziosLivres &&
						ponteiro.logoCapturaLink &&
						ponteiro.nomeCapturaLink &&
						gestosDomRealOk &&
						gestosCanvasOk &&
						focoVisivelOk,
					ponteiro,
					gestosDomReal,
					gestosCanvasSubjacente,
					foco,
				};
			}

			// 6g. Sabotagem: fundo de volta (e linha de volta) no header do Quarto precisa reprovar
			let sabotagemFundo = null;
			{
				const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
				const page = await ctx.newPage();
				await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
				await aguardar2Raf(page);
				await page.evaluate(() => {
					const h = document.querySelector('header');
					if (h) h.style.visibility = 'hidden';
				});
				await aguardar2Raf(page);
				const rawSem = await decodificarRawRgba(await page.screenshot());

				// Sabotagem A: fundo bg-papel de volta
				await page.evaluate(() => {
					const h = document.querySelector('header');
					if (h) {
						h.style.removeProperty('visibility');
						h.style.backgroundColor = '#fafaf8';
					}
				});
				await aguardar2Raf(page);
				const geoBg = await lerGeometriaEEstiloHeader(page);
				const transpBg = medirTransparenciaFaixaHeader(await decodificarRawRgba(await page.screenshot()), rawSem, 1, geoBg.rects.header, geoBg.rects.link, geoBg.rects.nav);

				// Sabotagem B: só a linha inferior border-parede de volta
				await page.evaluate(() => {
					const h = document.querySelector('header');
					if (h) {
						h.style.removeProperty('background-color');
						h.style.borderBottomColor = '#ebeae6';
					}
				});
				await aguardar2Raf(page);
				const geoBorder = await lerGeometriaEEstiloHeader(page);
				const transpBorder = medirTransparenciaFaixaHeader(await decodificarRawRgba(await page.screenshot()), rawSem, 1, geoBorder.rects.header, geoBorder.rects.link, geoBorder.rects.nav);

				// Sabotagem C: fundo em `header > div > a` precisa reprovar (CSS e recorte sem fundo)
				await page.evaluate(() => {
					const h = document.querySelector('header');
					const a = document.querySelector('header > div > a') ?? document.querySelector('header a');
					if (h) h.style.removeProperty('border-bottom-color');
					if (a) a.style.backgroundColor = '#fafaf8';
				});
				await aguardar2Raf(page);
				const geoLinkBg = await lerGeometriaEEstiloHeader(page);
				const bufRecorteLinkBg = await capturarRecorteLinkSemFundo(page, false);
				await ctx.close();

				const recorteLinkBg = await compararRecorteSemFundoRgba(
					bufRecorteLinkBg,
					refAntesQuarto['1440x900'].recorteSemFundo,
				);
				const bgReprovou =
					!validarCssHeaderTransparente(geoBg.estilos) &&
					geoBg.estilos.headerBg !== 'rgba(0, 0, 0, 0)' &&
					transpBg.diferentes > 0;
				const borderReprovou =
					!validarCssHeaderTransparente(geoBorder.estilos) &&
					geoBorder.estilos.headerBorderBottomColor !== 'rgba(0, 0, 0, 0)' &&
					transpBorder.diferentes > 0;
				const linkBgReprovou =
					!validarCssHeaderTransparente(geoLinkBg.estilos) &&
					geoLinkBg.estilos.linkBg !== 'rgba(0, 0, 0, 0)' &&
					recorteLinkBg.pixelsDiferentes > 0 &&
					recorteLinkBg.pixelsAlphaDiferentes > 0;
				sabotagemFundo = {
					ok: bgReprovou && borderReprovou && linkBgReprovou,
					fundoDeVolta: { bg: geoBg.estilos.headerBg, pixelsDiferentes: transpBg.diferentes, reprovouComoEsperado: bgReprovou },
					linhaDeVolta: { border: geoBorder.estilos.headerBorderBottomColor, pixelsDiferentes: transpBorder.diferentes, reprovouComoEsperado: borderReprovou },
					fundoNoLinkDeVolta: {
						linkBg: geoLinkBg.estilos.linkBg,
						pixelsDiferentesRecorte: recorteLinkBg.pixelsDiferentes,
						pixelsAlphaDiferentes: recorteLinkBg.pixelsAlphaDiferentes,
						reprovouComoEsperado: linkBgReprovou,
					},
				};
			}

			// 6g-extra. Paisagem estreita (max-height: 500px): 667x375, 740x360, 932x430 + continuidade sem salto em 844x390
			const paisagemEstreitaExtras = { ok: false, viewports: {}, continuidade844x390: null };
			{
				const extrasVp = [
					{ id: '667x375', width: 667, height: 375, dpr: 2, isMobile: true, hasTouch: true },
					{ id: '740x360', width: 740, height: 360, dpr: 3, isMobile: true, hasTouch: true },
					{ id: '932x430', width: 932, height: 430, dpr: 3, isMobile: true, hasTouch: true },
				];
				for (const vp of extrasVp) {
					const ctx = await browser.newContext({
						viewport: { width: vp.width, height: vp.height },
						deviceScaleFactor: vp.dpr,
						isMobile: vp.isMobile,
						hasTouch: vp.hasTouch,
					});
					const page = await ctx.newPage();
					anexarColetaConsole(page, `header-paisagem-${vp.id}`, consoleMensagens);
					await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
					await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
					await aguardar2Raf(page);
					const geo = await lerGeometriaEEstiloHeader(page);
					const bufCom = await page.screenshot();
					await page.evaluate(() => {
						const h = document.querySelector('header');
						if (h) h.style.opacity = '0';
					});
					await aguardar2Raf(page);
					const bufSem = await page.screenshot();
					await page.evaluate(() => {
						const h = document.querySelector('header');
						if (h) h.style.removeProperty('opacity');
					});
					await aguardar2Raf(page);
					const rawCom = await decodificarRawRgba(bufCom);
					const rawSem = await decodificarRawRgba(bufSem);
					const cLogo = await medirContrastePixelsReais(page, rawSem, vp.dpr, 'contorno');
					const cNome = await medirContrastePixelsReais(page, rawSem, vp.dpr, 'nome');
					await ctx.close();
					const transp = medirTransparenciaFaixaHeader(rawCom, rawSem, vp.dpr, geo.rects.header, geo.rects.link, geo.rects.nav);
					const cssOk = validarCssHeaderTransparente(geo.estilos);
					const pior = Math.min(cLogo.piorContraste, cNome.piorContraste);
					const xEsperado = 24 + RECUO_PAISAGEM_ESTREITA_PX;
					const deltaX = Number(Math.abs(geo.rects.link.x - xEsperado).toFixed(3));
					paisagemEstreitaExtras.viewports[vp.id] = {
						ok:
							cssOk &&
							transp.diferentes === 0 &&
							deltaX === 0 &&
							cLogo.pixelsMascara > 0 &&
							cNome.pixelsMascara > 0 &&
							pior >= META_CONTRASTE_HEADER_MIN,
						linkX: geo.rects.link.x,
						xEsperado,
						deltaX,
						transparenciaDiferentes: transp.diferentes,
						contrasteLogo: cLogo,
						contrasteNome: cNome,
						piorContraste: pior,
					};
				}

				// Continuidade em 844x390: fim da splash (t=0 da entrada), desenho em traço (1,18..1,68 s) e pose final sem salto
				const ctxC = await browser.newContext({
					viewport: { width: 844, height: 390 },
					deviceScaleFactor: 3,
					isMobile: true,
					hasTouch: true,
				});
				const pageC = await ctxC.newPage();
				anexarColetaConsole(pageC, 'header-continuidade-844x390', consoleMensagens);
				await pageC.goto(`${URL_BASE}/?quarto=entrada&t=0`, { waitUntil: 'networkidle' });
				await pageC.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
				const pontosTempo = [0, 1.06, 1.18, 1.3, 1.42, 1.54, 1.68, 1.74];
				const posicoes = [];
				for (const tQ of pontosTempo) {
					await pageC.evaluate((t) => window.__wrQuarto?.seek(t), tQ);
					await aguardar2Raf(pageC);
					const geo = await lerGeometriaEEstiloHeader(pageC);
					posicoes.push({
						tQuartoS: tQ,
						linkX: geo.rects.link.x,
						linkY: geo.rects.link.y,
						alvoX: geo.rects.alvo.x,
						alvoY: geo.rects.alvo.y,
					});
				}
				await ctxC.close();

				const refX = poseFinal4['844x390'].posicaoVs0981091.deslocamentoXRealLink + refAntesQuarto['844x390'].geo.rects.link.x;
				const refAlvoY = refAntesQuarto['844x390'].geo.rects.alvo.y;
				let maxSaltoPx = 0;
				for (const p of posicoes) {
					maxSaltoPx = Math.max(
						maxSaltoPx,
						Math.abs(p.linkX - refX),
						Math.abs(p.alvoX - refX),
						Math.abs(p.alvoY - refAlvoY),
					);
				}
				maxSaltoPx = Number(maxSaltoPx.toFixed(3));
				paisagemEstreitaExtras.continuidade844x390 = {
					ok: maxSaltoPx === 0,
					xEsperado: refX,
					maxSaltoPx,
					amostras: posicoes,
				};
				paisagemEstreitaExtras.ok =
					Object.values(paisagemEstreitaExtras.viewports).every((v) => v.ok) &&
					paisagemEstreitaExtras.continuidade844x390.ok;
			}

			// 6h. Artefato rodada 2: recorte 2× do topo (antes 0981091 vs depois HEAD em 1440×900 e 390×844)
			if (rodada >= 2) {
				const wPainel = 1120;
				const hDesk = 224; // 560×112 em 2×
				const hMob = 322; // 1170×336 (390×112 CSS a dpr 3) ajustado para largura 1120
				const pad = 14;
				const gap = 10;
				const tituloH = 38;
				const labelH = 24;

				const deskAntesBuf = await sharp(refAntesQuarto['1440x900'].path)
					.extract({ left: 0, top: 0, width: 560, height: 112 })
					.resize(wPainel, hDesk, { kernel: 'nearest' })
					.png()
					.toBuffer();
				const deskDepoisBuf = await sharp(capturasDepoisQuarto['1440x900'])
					.extract({ left: 0, top: 0, width: 560, height: 112 })
					.resize(wPainel, hDesk, { kernel: 'nearest' })
					.png()
					.toBuffer();
				const mobAntesBuf = await sharp(refAntesQuarto['390x844'].path)
					.extract({ left: 0, top: 0, width: 1170, height: 336 })
					.resize(wPainel, hMob, { kernel: 'lanczos3' })
					.png()
					.toBuffer();
				const mobDepoisBuf = await sharp(capturasDepoisQuarto['390x844'])
					.extract({ left: 0, top: 0, width: 1170, height: 336 })
					.resize(wPainel, hMob, { kernel: 'lanczos3' })
					.png()
					.toBuffer();

				const paineis = [
					{ buf: deskAntesBuf, h: hDesk, label: '1440×900 dpr 1 · ANTES (0981091 — faixa bg-papel + linha border-parede) · recorte 2×' },
					{ buf: deskDepoisBuf, h: hDesk, label: '1440×900 dpr 1 · DEPOIS (header transparente sobre o Quarto) · recorte 2×' },
					{ buf: mobAntesBuf, h: hMob, label: '390×844 dpr 3 · ANTES (0981091 — faixa bg-papel + linha border-parede) · topo ampliado' },
					{ buf: mobDepoisBuf, h: hMob, label: '390×844 dpr 3 · DEPOIS (header transparente sobre o Quarto) · topo ampliado' },
				];
				const totalW = wPainel + pad * 2;
				const totalH =
					tituloH + pad * 2 + paineis.reduce((s, p) => s + labelH + p.h, 0) + gap * (paineis.length - 1);
				const composites = [
					{
						input: criarEtiquetaSvg(
							totalW,
							tituloH,
							'Item 8 — Topo do Quarto ANTES (0981091) vs DEPOIS (header transparente, recorte 2×)',
							'#171717',
							'#FAFAF8',
							15,
						),
						top: 0,
						left: 0,
					},
				];
				let yCur = tituloH + pad;
				for (const p of paineis) {
					composites.push({ input: criarEtiquetaSvg(wPainel, labelH, p.label, '#ECEBE6', '#171717', 12), top: yCur, left: pad });
					yCur += labelH;
					composites.push({ input: p.buf, top: yCur, left: pad });
					yCur += p.h + gap;
				}
				await sharp({
					create: { width: totalW, height: totalH, channels: 4, background: { r: 245, g: 244, b: 240, alpha: 1 } },
				})
					.composite(composites)
					.png({ compressionLevel: 9, palette: true, quality: 95, effort: 10 })
					.toFile(path.join(outDir, 'topo-antes-depois-2x.png'));

				// Item 5 (rodada >= 3): imagem antes/depois em tamanho cheio do 844×390 (sem recuo vs com recuo)
				const ref844AntesPath = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q23', 'rodada-2', 'chegada-844x390.png');
				if (rodada >= 3 && fs.existsSync(ref844AntesPath) && capturasDepoisQuarto['844x390']) {
					const metaAntes = await sharp(ref844AntesPath).metadata();
					const wFull = metaAntes.width;
					const hFull = metaAntes.height;
					const titH = 52;
					const lblH = 38;
					const sepH = 16;
					const totH = titH + lblH + hFull + sepH + lblH + hFull;
					const bufAntesFull = await sharp(ref844AntesPath).png().toBuffer();
					const bufDepoisFull = await sharp(capturasDepoisQuarto['844x390']).png().toBuffer();
					await sharp({
						create: { width: wFull, height: totH, channels: 4, background: { r: 23, g: 23, b: 23, alpha: 1 } },
					})
						.composite([
							{
								input: criarEtiquetaSvg(
									wFull,
									titH,
									`844×390 dpr 3 (${wFull}×${hFull} px) — ANTES (sem recuo, x=24px, 4,11:1) vs DEPOIS (recuo +${RECUO_PAISAGEM_ESTREITA_PX}px, x=${24 + RECUO_PAISAGEM_ESTREITA_PX}px, ${poseFinal4['844x390'].piorContraste}:1)`,
									'#171717',
									'#FAFAF8',
									22,
								),
								top: 0,
								left: 0,
							},
							{
								input: criarEtiquetaSvg(
									wFull,
									lblH,
									'ANTES — rodada 2 (827eb14 · x=24px · contorno 4,11:1 sobre aresta da abertura esquerda)',
									'#ECEBE6',
									'#171717',
									18,
								),
								top: titH,
								left: 0,
							},
							{ input: bufAntesFull, top: titH + lblH, left: 0 },
							{
								input: criarEtiquetaSvg(
									wFull,
									lblH,
									`DEPOIS — rodada 3 (item 4 · recuo +${RECUO_PAISAGEM_ESTREITA_PX}px em paisagem estreita max-height 500px · x=${24 + RECUO_PAISAGEM_ESTREITA_PX}px · contorno ${poseFinal4['844x390'].contrasteLogo.piorContraste}:1 · nome ${poseFinal4['844x390'].contrasteNome.piorContraste}:1)`,
									'#ECEBE6',
									'#171717',
									18,
								),
								top: titH + lblH + hFull + sepH,
								left: 0,
							},
							{ input: bufDepoisFull, top: titH + lblH + hFull + sepH + lblH, left: 0 },
						])
						.png({ compressionLevel: 9, palette: true, quality: 95, effort: 10 })
						.toFile(path.join(outDir, '844x390-antes-depois.png'));
				}
			}

			const poseFinal4Ok = Object.values(poseFinal4).every((x) => x.ok);
			const descida12Ok = Object.values(descida12).every((x) => x.ok);
			const claroesOk = Object.values(claroes).every((x) => x.ok);

			metricas.headerTransparente = {
				ok:
					poseFinal4Ok &&
					descida12Ok &&
					claroesOk &&
					splashAte260Ok &&
					htmlEOutrasOk &&
					ponteiroEFoco.ok &&
					sabotagemFundo.ok &&
					paisagemEstreitaExtras.ok,
				metaContrasteMin: META_CONTRASTE_HEADER_MIN,
				recuoPaisagemEstreitaPx: RECUO_PAISAGEM_ESTREITA_PX,
				imagemMascaraProva,
				poseFinal4,
				descida12Quadros: descida12,
				paisagemEstreitaExtras,
				semClarao: { ok: claroesOk, fluxos: claroes },
				splashAte260Vs0981091: { ok: splashAte260Ok, resultados: splashAte260 },
				htmlEOutrasPaginas: { ok: htmlEOutrasOk, resultados: htmlEOutrasPaginas },
				ponteiroEFoco,
				sabotagemFundo,
			};

			console.log(
				`  header transparente: 4tamanhos=${poseFinal4Ok} (${Object.entries(poseFinal4).map(([k, v]) => `${k}:${v.piorContraste}:1`).join(', ')}) · descida=${descida12Ok} (${Object.entries(descida12).map(([k, v]) => `${k}:${v.piorContraste}:1`).join(', ')}) · paisagemExtras=${paisagemEstreitaExtras.ok} · claroes=${claroesOk} · splash260=${splashAte260Ok} · html/outras=${htmlEOutrasOk} · ponteiro/foco=${ponteiroEFoco.ok} · sabotagem=${sabotagemFundo.ok}`,
			);
		}
	} finally {
		browserAtivo = null;
		await browser.close();
	}
} catch (err) {
	erroGate = err instanceof Error ? err.stack || err.message : String(err);
	console.error('[Q23] Erro fatal no gate:', erroGate);
} finally {
	clearTimeout(timerLimiteScript);
	await srv?.fechar();
	limparTemp();
}

const totalErros = consoleMensagens.erros.length + consoleMensagens.pageErrors.length;
const totalAvisosWebgl = consoleMensagens.avisosWebgl.length;
metricas.console = {
	erros: totalErros,
	avisosWebgl: totalAvisosWebgl,
	detalhesErros: consoleMensagens.erros,
	detalhesPageErrors: consoleMensagens.pageErrors,
	detalhesAvisosWebgl: consoleMensagens.avisosWebgl,
	ok: totalErros === 0 && totalAvisosWebgl === 0,
};

metricas.criterios = {
	checkBuildConsole: checkRes.ok && buildRes.ok && metricas.console.ok,
	engasgoIntercalado4x: Boolean(metricas.engasgo?.ok),
	zeroCompilacoesETexturas: Boolean(metricas.compilacoesETexturas?.ok),
	contatoSemCaixaEscura: Boolean(metricas.contatoSemCaixaEscura?.ok),
	passaporteCalmo: Boolean(metricas.passaporte?.ok),
	excecoesParadoMemoriaA11yFuturas: Boolean(metricas.excecoesParadoMemoriaBytes?.ok),
	headerTransparente: Boolean(metricas.headerTransparente?.ok),
};
metricas.erroGate = erroGate;

const metricasPath = path.join(outDir, 'metricas.json');
fs.writeFileSync(metricasPath, `${JSON.stringify(metricas, null, 2)}\n`, 'utf8');
const totalBytes = somarBytesDiretorio(outDir);
metricas.artefatos = {
	bytes: totalBytes,
	mb: Number((totalBytes / (1024 * 1024)).toFixed(2)),
	limiteMb: LIMITE_ARTEFATOS_MB,
	ok: totalBytes <= META_ARTEFATOS_MAX_BYTES,
};
metricas.criterios.artefatosNoLimite = metricas.artefatos.ok;
metricas.passou = erroGate === null && Object.values(metricas.criterios).every(Boolean);
fs.writeFileSync(metricasPath, `${JSON.stringify(metricas, null, 2)}\n`, 'utf8');

console.log(
	`\n[Q23 rodada ${rodada}] 9/9 Artefatos: ${metricas.artefatos.mb} MB (limite ${LIMITE_ARTEFATOS_MB} MB) | Resultado: ${metricas.passou ? 'PASS' : 'FAIL'}`,
);
for (const [k, v] of Object.entries(metricas.criterios)) {
	console.log(`  ${k.padEnd(34)}: ${v ? 'PASS' : 'FAIL'}`);
}
if (!metricas.passou) {
	process.exit(1);
}
