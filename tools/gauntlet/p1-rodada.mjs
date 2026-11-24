import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const PORTA = 4406;
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const ROTA_P1 = '/prototipo-p1';

const TEMPOS_CAPTURA = [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5];
const LIMIAR_PIXELMATCH = 0.1;

// Metas objetivas da Rodada 3 / 3b (sem afrouxar limites)
const META_DESVIO_TROCA_PX_FISICO = 0.5;
const META_PIXELMATCH_TROCA_PCT = 0.5;
const META_PULAR_MS = 300;
const META_PIXELMATCH_PULAR_PCT = 0.25;
const META_PIXELMATCH_REDUZIDO_PCT = 0.25;
const META_CONTORNO_DEGRAU_MAX_PCT = 12.0;
// Luminância por plano a 60 Hz (0..1,5 s): variação máxima entre quadros consecutivos ≤ 6,0 níveis sRGB (2,35%)
const META_LUMINANCIA_DEGRAU_MAX_SRGB = 6.0;
// Sol direto no piso visível ≥ 35% em paisagem e retrato; todas as 4 manchas nomeadas reconhecíveis
const META_FRACAO_PISO_SOL_MIN = 0.35;
const META_MANCHAS_NOMEADAS_MIN = 4;
const META_CONTRASTE_PISO_SRGB_MIN = 18.0;
const META_DIFERENCA_PAREDES_SRGB_MIN = 5.0;
// Sala ampla ≥ 9 × 9 m, erro de proporção de porta/janela ≤ 1%, FOV ≤ 68° / 80°
const META_PISO_METROS_MIN = 9.0;
const META_ERRO_PROPORCAO_PCT_MAX = 1.0;

const VIEWPORTS_TROCA = [
	{ id: '1440x900-dpr1', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080-dpr2', label: '1920×1080 dpr 2', width: 1920, height: 1080, dpr: 2, isMobile: false, hasTouch: false },
	{ id: '390x844-dpr3', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
];

const VIEWPORTS_FINAIS = [
	{ id: '1440x900', label: 'Paisagem 1440×900 (dpr 1)', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false, folha: true },
	{ id: '1920x1080', label: 'Paisagem 1920×1080 (dpr 1)', width: 1920, height: 1080, dpr: 1, isMobile: false, hasTouch: false, folha: false },
	{ id: '390x844', label: 'Retrato 390×844 (dpr 3)', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, folha: true },
];

const MODOS_SALA = [
	{ id: 'cubo', nome: 'Cubo (4,2×4,2 m · R2)' },
	{ id: 'menor', nome: 'Menor (9,3×9,3 m · H 12,8 m)' },
	{ id: 'planta', nome: 'Planta (9,7×9,7 m · H 5,7 m)' },
	{ id: 'mista', nome: 'Mista (padrão · 10,3×10,3 m · H 7,4 m)' },
];

const VERSOES_LUZ = [
	{ id: 'padrao', nome: 'Padrão (mista · macia · fino)', query: 'sala=mista&borda=macia&projetor=fino' },
	{ id: 'borda-dura', nome: 'borda=dura (mesma luz, borda dura)', query: 'sala=mista&borda=dura&projetor=fino' },
	{ id: 'projetor-espesso', nome: 'projetor=espesso (parede 0,135)', query: 'sala=mista&borda=macia&projetor=espesso' },
	{ id: 'sala-cubo', nome: 'sala=cubo (luz nova no cubo R2)', query: 'sala=cubo&borda=macia&projetor=fino' },
];

const argRodada = process.argv[2];
if (!argRodada || !/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/p1-rodada.mjs <numero-da-rodada>');
	process.exit(1);
}

const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'p1', `rodada-${rodada}`);
const capturasDir = path.join(outDir, 'capturas');
const comparacoesDir = path.join(outDir, 'comparacoes');
fs.mkdirSync(capturasDir, { recursive: true });
fs.mkdirSync(comparacoesDir, { recursive: true });

function rodarComandoRaiz(comando, args) {
	const inicio = Date.now();
	const linha = `${comando} ${args.join(' ')}`;
	const res = spawnSync(linha, {
		cwd: ROOT_DIR,
		encoding: 'utf8',
		shell: true,
		maxBuffer: 10 * 1024 * 1024,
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
			resolve((res.statusCode ?? 500) < 500);
		});
		req.on('error', () => resolve(false));
		req.setTimeout(1000, () => {
			req.destroy();
			resolve(false);
		});
	});
}

async function aguardarServidor(url, timeoutMs = 25000) {
	const limite = Date.now() + timeoutMs;
	while (Date.now() < limite) {
		if (await servidorRespondendo(url)) return true;
		await new Promise((r) => setTimeout(r, 250));
	}
	return false;
}

function encerrarProcesso(proc) {
	if (!proc || proc.killed) return;
	if (process.platform === 'win32' && proc.pid) {
		spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
	} else {
		proc.kill('SIGTERM');
	}
}

function encontrarChromiumCache() {
	const localAppData = process.env.LOCALAPPDATA;
	if (!localAppData) return null;
	const base = path.join(localAppData, 'ms-playwright');
	if (!fs.existsSync(base)) return null;
	const dirs = fs
		.readdirSync(base, { withFileTypes: true })
		.filter((d) => d.isDirectory())
		.map((d) => d.name)
		.sort()
		.reverse();

	for (const nome of dirs) {
		if (!nome.startsWith('chromium-')) continue;
		const candidatos = [
			path.join(base, nome, 'chrome-win64', 'chrome.exe'),
			path.join(base, nome, 'chrome-win', 'chrome.exe'),
		];
		for (const c of candidatos) {
			if (fs.existsSync(c)) return c;
		}
	}
	for (const nome of dirs) {
		if (!nome.startsWith('chromium_headless_shell-')) continue;
		const candidatos = [
			path.join(base, nome, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
			path.join(base, nome, 'chrome-win', 'headless_shell.exe'),
		];
		for (const c of candidatos) {
			if (fs.existsSync(c)) return c;
		}
	}
	return null;
}

async function abrirNavegador() {
	const argsGpu = ['--enable-webgl', '--ignore-gpu-blocklist'];
	const argsSw = [
		'--enable-webgl',
		'--ignore-gpu-blocklist',
		'--use-gl=angle',
		'--use-angle=swiftshader-webgl',
		'--enable-unsafe-swiftshader',
	];

	const defaultExec = chromium.executablePath();
	const cacheExec = encontrarChromiumCache();
	const candidatosExec = [];
	if (defaultExec && fs.existsSync(defaultExec)) candidatosExec.push(defaultExec);
	if (cacheExec && cacheExec !== defaultExec) candidatosExec.push(cacheExec);

	for (const execPath of candidatosExec) {
		for (const args of [argsGpu, argsSw]) {
			try {
				return await chromium.launch({ headless: true, executablePath: execPath, args });
			} catch {
				// tenta próximo perfil
			}
		}
	}
	return await chromium.launch({ channel: 'chrome', headless: true, args: argsSw });
}

function anexarColetaConsole(page, contextoNome, bucket) {
	page.on('console', (msg) => {
		const tipo = msg.type();
		const texto = msg.text();
		if (tipo === 'error') {
			bucket.erros.push({ contexto: contextoNome, texto });
		} else if (tipo === 'warning') {
			bucket.avisos.push({ contexto: contextoNome, texto });
		}
	});
	page.on('pageerror', (err) => {
		bucket.pageErrors.push({ contexto: contextoNome, texto: err.message || String(err) });
	});
}

function escaparXml(str) {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function criarEtiquetaSvg(largura, altura, texto, fundo = '#171717', cor = '#FAFAF8', fontSize = 14) {
	return Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}">
			<rect width="100%" height="100%" fill="${fundo}"/>
			<text x="10" y="${Math.round(altura * 0.68)}" font-family="Segoe UI, system-ui, sans-serif" font-size="${fontSize}" font-weight="600" fill="${cor}">${escaparXml(texto)}</text>
		</svg>`,
	);
}

async function compararImagensPng(pathA, pathB, diffOutPath) {
	const metaA = await sharp(pathA).metadata();
	const w = metaA.width;
	const h = metaA.height;

	const rgbaA = await sharp(pathA).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
	const rgbaB = await sharp(pathB).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer();

	const diffPng = new PNG({ width: w, height: h });
	const pixelsDiferentes = pixelmatch(rgbaA, rgbaB, diffPng.data, w, h, {
		threshold: LIMIAR_PIXELMATCH,
	});
	const totalPixels = w * h;
	const porcentagem = Number(((pixelsDiferentes / totalPixels) * 100).toFixed(4));

	if (diffOutPath) {
		fs.writeFileSync(diffOutPath, PNG.sync.write(diffPng));
	}

	return {
		largura: w,
		altura: h,
		totalPixels,
		pixelsDiferentes,
		porcentagem,
		diffImagem: diffOutPath ? path.relative(ROOT_DIR, diffOutPath).replace(/\\/g, '/') : null,
	};
}

function lumSrgb(r, g, b) {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function decodificarRawRgba(pngBufOuPath) {
	return await sharp(pngBufOuPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

function contarPixelsContornoRaw(data, w, h) {
	const lum = new Uint8Array(w * h);
	let escurosTotais = 0;
	for (let i = 0, p = 0; i < w * h; i++, p += 4) {
		const y = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
		lum[i] = y;
		if (y < 95) escurosTotais++;
	}

	const r = 6;
	let pixelsContorno = 0;
	for (let y = r; y < h - r; y++) {
		const rowOff = y * w;
		for (let x = r; x < w - r; x++) {
			const idx = rowOff + x;
			if (lum[idx] >= 95) continue;
			const ehMioloSolido =
				lum[idx - r] < 45 &&
				lum[idx + r] < 45 &&
				lum[idx - r * w] < 45 &&
				lum[idx + r * w] < 45;
			if (!ehMioloSolido) pixelsContorno++;
		}
	}

	return {
		pixelsContorno,
		escurosTotais,
		coberturaContornoPct: Number(((pixelsContorno / (w * h)) * 100).toFixed(4)),
	};
}

function amostrarLuminanciaPontos(data, w, h, dpr, pontos) {
	const vals = [];
	const corSoma = [0, 0, 0];
	for (const [cx, cy] of pontos) {
		const px = Math.min(w - 1, Math.max(0, Math.round(cx * dpr)));
		const py = Math.min(h - 1, Math.max(0, Math.round(cy * dpr)));
		const off = (py * w + px) * 4;
		const r = data[off];
		const g = data[off + 1];
		const b = data[off + 2];
		const l = lumSrgb(r, g, b);
		// Ignora pixels escuros das linhas finas de contorno (LineSegments2), medindo só o plano branco
		if (l < 115) continue;
		vals.push(l);
		corSoma[0] += r;
		corSoma[1] += g;
		corSoma[2] += b;
	}
	if (vals.length === 0) return { media: null, p10: null, p90: null, n: 0, rgbMedio: null };
	const sorted = [...vals].sort((a, b) => a - b);
	const media = vals.reduce((s, v) => s + v, 0) / vals.length;
	const p10 = sorted[Math.floor((sorted.length - 1) * 0.1)];
	const p90 = sorted[Math.floor((sorted.length - 1) * 0.9)];
	return {
		media: Number(media.toFixed(2)),
		p10: Number(p10.toFixed(2)),
		p90: Number(p90.toFixed(2)),
		n: vals.length,
		rgbMedio: [
			Math.round(corSoma[0] / vals.length),
			Math.round(corSoma[1] / vals.length),
			Math.round(corSoma[2] / vals.length),
		],
	};
}

/**
 * Mede a largura da penumbra (transição 10%→90% de luminância, em pixels)
 * ao longo de um segmento de varredura [x0,y0]→[x1,y1] na imagem PNG renderizada.
 */
function medirPenumbraNoSegmento(data, w, h, dpr, seg) {
	const x0 = seg.x0 * dpr;
	const y0 = seg.y0 * dpr;
	const x1 = seg.x1 * dpr;
	const y1 = seg.y1 * dpr;
	const compPx = Math.hypot(x1 - x0, y1 - y0);
	const passos = Math.max(40, Math.round(compPx * 2));
	const perfil = [];

	for (let i = 0; i <= passos; i++) {
		const f = i / passos;
		const x = Math.min(w - 1, Math.max(0, x0 + (x1 - x0) * f));
		const y = Math.min(h - 1, Math.max(0, y0 + (y1 - y0) * f));
		// Amostragem bilinear para precisão sub-pixel
		const ix = Math.floor(x);
		const iy = Math.floor(y);
		const ix1 = Math.min(w - 1, ix + 1);
		const iy1 = Math.min(h - 1, iy + 1);
		const fx = x - ix;
		const fy = y - iy;
		const lumAt = (px, py) => {
			const off = (py * w + px) * 4;
			return lumSrgb(data[off], data[off + 1], data[off + 2]);
		};
		const l =
			(1 - fx) * (1 - fy) * lumAt(ix, iy) +
			fx * (1 - fy) * lumAt(ix1, iy) +
			(1 - fx) * fy * lumAt(ix, iy1) +
			fx * fy * lumAt(ix1, iy1);
		perfil.push({ posPx: f * compPx, lum: l });
	}

	// Encontra a borda de maior gradiente suavizado (3 passos) para localizar o centro da penumbra
	let bestIdx = Math.floor(passos / 2);
	let bestGrad = -1;
	const win = 3;
	for (let i = win; i <= passos - win; i++) {
		const g = Math.abs(perfil[i + win].lum - perfil[i - win].lum);
		if (g > bestGrad) {
			bestGrad = g;
			bestIdx = i;
		}
	}

	// Níveis de sombra e sol nas duas extremidades ao redor da borda
	const esqVals = perfil.slice(Math.max(0, bestIdx - Math.round(passos * 0.35)), Math.max(1, bestIdx - 3)).map((p) => p.lum);
	const dirVals = perfil.slice(Math.min(passos - 1, bestIdx + 3), Math.min(passos + 1, bestIdx + Math.round(passos * 0.35))).map((p) => p.lum);
	const lumEsq = esqVals.length > 0 ? esqVals.sort((a, b) => a - b)[Math.floor(esqVals.length / 2)] : perfil[0].lum;
	const lumDir = dirVals.length > 0 ? dirVals.sort((a, b) => a - b)[Math.floor(dirVals.length / 2)] : perfil[passos].lum;

	const lumMin = Math.min(lumEsq, lumDir);
	const lumMax = Math.max(lumEsq, lumDir);
	const delta = lumMax - lumMin;
	if (delta < 8) {
		return { larguraPx: 0, deltaLumSrgb: Number(delta.toFixed(2)), valido: false };
	}

	const l10 = lumMin + 0.1 * delta;
	const l90 = lumMin + 0.9 * delta;
	const sobe = lumDir > lumEsq;

	// Caminha para esquerda e direita a partir de bestIdx até cruzar l10 e l90
	let posA = perfil[bestIdx].posPx;
	let posB = perfil[bestIdx].posPx;
	for (let i = bestIdx; i >= 0; i--) {
		const ok = sobe ? perfil[i].lum <= l10 : perfil[i].lum >= l90;
		if (ok) {
			posA = perfil[i].posPx;
			break;
		}
	}
	for (let i = bestIdx; i <= passos; i++) {
		const ok = sobe ? perfil[i].lum >= l90 : perfil[i].lum <= l10;
		if (ok) {
			posB = perfil[i].posPx;
			break;
		}
	}

	return {
		larguraPx: Number(Math.abs(posB - posA).toFixed(2)),
		deltaLumSrgb: Number(delta.toFixed(2)),
		lumMin: Number(lumMin.toFixed(1)),
		lumMax: Number(lumMax.toFixed(1)),
		valido: true,
	};
}

async function gerarFolhaContatoFormato(vp, capturasTempo, arquivoSaida, tituloExtra = ' — Padrão (Mista · Sol Real PCSS)') {
	const ehRetrato = vp.height > vp.width;
	const cols = 4;
	const rows = Math.ceil(TEMPOS_CAPTURA.length / cols);
	const cellW = ehRetrato ? 220 : 360;
	const cellH = ehRetrato ? 476 : 225;
	const labelH = 26;
	const tituloH = 42;
	const pad = 16;
	const gap = 12;

	const contentW = cols * cellW + (cols - 1) * gap;
	const totalW = pad * 2 + contentW;
	const blockH = labelH + cellH;
	const totalH = pad * 2 + tituloH + gap + rows * blockH + (rows - 1) * gap;

	const overlays = [
		{
			input: criarEtiquetaSvg(
				contentW,
				tituloH,
				`P1 Rodada ${rodada} — ${vp.label}${tituloExtra}`,
				'#171717',
				'#FAFAF8',
				15,
			),
			left: pad,
			top: pad,
		},
	];

	for (let i = 0; i < TEMPOS_CAPTURA.length; i++) {
		const t = TEMPOS_CAPTURA[i];
		const r = Math.floor(i / cols);
		const c = i % cols;
		const x = pad + c * (cellW + gap);
		const y = pad + tituloH + gap + r * (blockH + gap);

		overlays.push({
			input: criarEtiquetaSvg(
				cellW,
				labelH,
				`t = ${t.toFixed(2).replace('.', ',')} s`,
				'#3A3A36',
				'#FAFAF8',
				13,
			),
			left: x,
			top: y,
		});

		const imgPath = capturasTempo[String(t)];
		if (imgPath && fs.existsSync(imgPath)) {
			const thumb = await sharp(imgPath)
				.resize(cellW, cellH, { fit: 'contain', background: { r: 235, g: 234, b: 230, alpha: 1 } })
				.png()
				.toBuffer();
			overlays.push({ input: thumb, left: x, top: y + labelH });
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
		.composite(overlays)
		.png()
		.toFile(arquivoSaida);

	return path.relative(ROOT_DIR, arquivoSaida).replace(/\\/g, '/');
}

/**
 * Prancha comparacao-sala.png:
 * 4 linhas (cubo, menor, planta, mista) × 2 blocos (Sem vitrines [1440+390] | Com ?vitrines [1440+390]).
 */
async function gerarPranchaSalas(linhasSala, arquivoSaida) {
	const cellL = 360;
	const cellH = 225;
	const cellP = 104;
	const gapMini = 6;
	const blocoW = cellL + gapMini + cellP;
	const gapBloco = 18;
	const labelH = 26;
	const subLabelH = 22;
	const tituloH = 42;
	const pad = 16;
	const gapLinha = 14;

	const contentW = blocoW * 2 + gapBloco;
	const totalW = pad * 2 + contentW;
	const rowH = labelH + subLabelH + cellH;
	const totalH = pad * 2 + tituloH + gapLinha + linhasSala.length * rowH + (linhasSala.length - 1) * gapLinha;

	const overlays = [
		{
			input: criarEtiquetaSvg(
				contentW,
				tituloH,
				`P1 Rodada ${rodada} — Comparação de Sala (cubo, menor, planta, mista) — sem e com ?vitrines (t = 1,50 s)`,
				'#171717',
				'#FAFAF8',
				14,
			),
			left: pad,
			top: pad,
		},
	];

	for (let r = 0; r < linhasSala.length; r++) {
		const item = linhasSala[r];
		const y = pad + tituloH + gapLinha + r * (rowH + gapLinha);
		overlays.push({
			input: criarEtiquetaSvg(
				contentW,
				labelH,
				`${item.nome} — Piso: ${item.pisoM}×${item.pisoM} m · Pé-direito: ${item.alturaM} m`,
				item.id === 'mista' ? '#171717' : '#4A4A45',
				'#FAFAF8',
				13,
			),
			left: pad,
			top: y,
		});

		const grupos = [
			{ titulo: 'Sem vitrines (1440×900 | 390×844)', imgL: item.semVitL, imgP: item.semVitP, x: pad },
			{ titulo: 'Com ?vitrines (1440×900 | 390×844)', imgL: item.comVitL, imgP: item.comVitP, x: pad + blocoW + gapBloco },
		];

		for (const g of grupos) {
			overlays.push({
				input: criarEtiquetaSvg(blocoW, subLabelH, g.titulo, '#E3E2DD', '#171717', 11),
				left: g.x,
				top: y + labelH,
			});
			const tL = await sharp(g.imgL)
				.resize(cellL, cellH, { fit: 'contain', background: { r: 235, g: 234, b: 230, alpha: 1 } })
				.png()
				.toBuffer();
			const tP = await sharp(g.imgP)
				.resize(cellP, cellH, { fit: 'contain', background: { r: 235, g: 234, b: 230, alpha: 1 } })
				.png()
				.toBuffer();
			overlays.push({ input: tL, left: g.x, top: y + labelH + subLabelH });
			overlays.push({ input: tP, left: g.x + cellL + gapMini, top: y + labelH + subLabelH });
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
		.composite(overlays)
		.png()
		.toFile(arquivoSaida);

	return path.relative(ROOT_DIR, arquivoSaida).replace(/\\/g, '/');
}

/**
 * Prancha comparacao-luz.png:
 * Grade 2×2 com as 4 versões de luz (padrão, borda=dura, projetor=espesso, sala=cubo),
 * cada célula mostrando 1440×900 e 390×844 lado a lado.
 */
async function gerarPranchaLuz(itensLuz, arquivoSaida) {
	const cellL = 480;
	const cellH = 300;
	const cellP = 139;
	const gapMini = 8;
	const blocoW = cellL + gapMini + cellP;
	const gap = 16;
	const labelH = 28;
	const tituloH = 44;
	const pad = 16;

	const cols = 2;
	const rows = Math.ceil(itensLuz.length / cols);
	const contentW = cols * blocoW + (cols - 1) * gap;
	const totalW = pad * 2 + contentW;
	const blockH = labelH + cellH;
	const totalH = pad * 2 + tituloH + gap + rows * blockH + (rows - 1) * gap;

	const overlays = [
		{
			input: criarEtiquetaSvg(
				contentW,
				tituloH,
				`P1 Rodada ${rodada} — Comparação de Luz (padrão, borda=dura, projetor=espesso, sala=cubo · 1440×900 + 390×844)`,
				'#171717',
				'#FAFAF8',
				15,
			),
			left: pad,
			top: pad,
		},
	];

	for (let i = 0; i < itensLuz.length; i++) {
		const it = itensLuz[i];
		const r = Math.floor(i / cols);
		const c = i % cols;
		const x = pad + c * (blocoW + gap);
		const y = pad + tituloH + gap + r * (blockH + gap);

		overlays.push({
			input: criarEtiquetaSvg(
				blocoW,
				labelH,
				`${it.nome} — Sol piso: ${it.solPctL}% / ${it.solPctP}%`,
				it.id === 'padrao' ? '#171717' : '#4A4A45',
				'#FAFAF8',
				13,
			),
			left: x,
			top: y,
		});
		const tL = await sharp(it.imgL)
			.resize(cellL, cellH, { fit: 'contain', background: { r: 235, g: 234, b: 230, alpha: 1 } })
			.png()
			.toBuffer();
		const tP = await sharp(it.imgP)
			.resize(cellP, cellH, { fit: 'contain', background: { r: 235, g: 234, b: 230, alpha: 1 } })
			.png()
			.toBuffer();
		overlays.push({ input: tL, left: x, top: y + labelH });
		overlays.push({ input: tP, left: x + cellL + gapMini, top: y + labelH });
	}

	await sharp({
		create: {
			width: totalW,
			height: totalH,
			channels: 4,
			background: { r: 242, g: 241, b: 238, alpha: 1 },
		},
	})
		.composite(overlays)
		.png()
		.toFile(arquivoSaida);

	return path.relative(ROOT_DIR, arquivoSaida).replace(/\\/g, '/');
}

async function aguardar2Raf(page) {
	await page.evaluate(
		() =>
			new Promise((resolve) => {
				requestAnimationFrame(() => requestAnimationFrame(resolve));
			}),
	);
}

// === 1. astro check & astro build ===
console.log(`[P1 rodada ${rodada}] 1/10 Rodando astro check e astro build...`);
const checkRes = rodarComandoRaiz('npx', ['astro', 'check']);
const buildRes = checkRes.ok
	? rodarComandoRaiz('npx', ['astro', 'build'])
	: { comando: 'npx astro build', exitCode: 1, ok: false, duracaoMs: 0, stdout: '', stderr: 'Ignorado pois astro check falhou.' };
console.log(`  astro check: ${checkRes.ok ? 'OK' : 'FALHOU'} (${checkRes.duracaoMs} ms)`);
console.log(`  astro build: ${buildRes.ok ? 'OK' : 'FALHOU'} (${buildRes.duracaoMs} ms)`);

if (!checkRes.ok || !buildRes.ok) {
	fs.writeFileSync(
		path.join(outDir, 'metricas.json'),
		`${JSON.stringify({ rodada, checkRes, buildRes }, null, 2)}\n`,
		'utf8',
	);
	process.exit(1);
}

// === 2. Subir astro preview isolado na porta 4406 ===
if (await servidorRespondendo(URL_BASE)) {
	console.error(`Porta ${PORTA} já está ocupada! Encerre o processo anterior antes de rodar o gate.`);
	process.exit(1);
}

console.log(`[P1 rodada ${rodada}] 2/10 Subindo astro preview isolado na porta ${PORTA}...`);
const previewProc = spawn(
	process.platform === 'win32' ? 'npx.cmd' : 'npx',
	['astro', 'preview', '--host', HOST, '--port', String(PORTA)],
	{ cwd: ROOT_DIR, stdio: 'pipe', shell: process.platform === 'win32' },
);
let servidorAtivo = true;
const encerrarSeAtivo = () => {
	if (!servidorAtivo) return;
	servidorAtivo = false;
	encerrarProcesso(previewProc);
};
process.on('exit', encerrarSeAtivo);
process.on('SIGINT', () => {
	encerrarSeAtivo();
	process.exit(130);
});

const consoleMensagens = { erros: [], avisos: [], pageErrors: [] };
const trocaProjecao = [];
const telemetriaPorVp = {};
const telemetriaPorSala = {};
const metricasSalaLuzPorVp = {};
const contrasteRenderPorVp = {};
const folhasContato = {};
const capturasFinais = {};
const capturasTopo = {};
let contornoResumo = null;
let luminanciaResumo = null;
let penumbraResumo = null;
let pranchaSalasRel = null;
let pranchaLuzRel = null;
const comparacaoSalasResumo = [];
const comparacaoLuzResumo = [];
let custoQuadroResumo = null;
let pularResumo = null;
let reduzidoResumo = null;
let erroGate = null;

try {
	const srvOk = await aguardarServidor(`${URL_BASE}${ROTA_P1}`);
	if (!srvOk) throw new Error(`astro preview não respondeu em ${URL_BASE}${ROTA_P1}`);

	const browser = await abrirNavegador();
	try {
		// === 3. Troca ortográfica → perspectiva em t = 0 (3 viewports) ===
		console.log(`[P1 rodada ${rodada}] 3/10 Medindo troca ortográfica → perspectiva em t = 0...`);
		for (const vp of VIEWPORTS_TROCA) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `troca-${vp.id}`, consoleMensagens);

			await page.goto(`${URL_BASE}${ROTA_P1}?t=0&congelar&sem-ui`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);

			const metricaVert = await page.evaluate(() => window.__wrP1.getOrthoVsPerspError());
			const imgPersp = path.join(capturasDir, `troca-${vp.id}-persp.png`);
			await page.screenshot({ path: imgPersp });

			await page.evaluate(() => window.__wrP1.setCameraMode('ortho'));
			await aguardar2Raf(page);
			const imgOrtho = path.join(capturasDir, `troca-${vp.id}-ortho.png`);
			await page.screenshot({ path: imgOrtho });

			const diff = await compararImagensPng(
				imgOrtho,
				imgPersp,
				path.join(capturasDir, `troca-${vp.id}-diff.png`),
			);

			const ok =
				metricaVert.desvioMaxPxFisico <= META_DESVIO_TROCA_PX_FISICO &&
				diff.porcentagem <= META_PIXELMATCH_TROCA_PCT;
			trocaProjecao.push({
				id: vp.id,
				label: vp.label,
				...metricaVert,
				pixelmatchPct: diff.porcentagem,
				pixelsDiferentes: diff.pixelsDiferentes,
				diffImagem: diff.diffImagem,
				ok,
			});
			console.log(
				`  ${vp.id.padEnd(15)} | fov0=${metricaVert.fovInicialGraus.toFixed(3)}° | desvio=${metricaVert.desvioMaxPxFisico.toFixed(3)} px_fis | diff=${diff.porcentagem}% | ${ok ? 'PASS' : 'FAIL'}`,
			);
			await ctx.close();
		}

		// === 4. Continuidade 60 Hz: contorno (0..0,6 s) + luminância média por plano (0..1,5 s) ===
		console.log(`[P1 rodada ${rodada}] 4/10 Medindo contorno (0..0,6 s) e luminância por plano (0..1,5 s) a 60 Hz...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'continuidade-60hz', consoleMensagens);
			await page.goto(`${URL_BASE}${ROTA_P1}?t=0&congelar&sem-ui`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });

			const serieContorno = [];
			let degrauContornoMaxPct = 0;
			let degrauContornoMaxT = 0;

			const serieLum = [];
			const degrausLum = {
				paredeEsquerda: { max: 0, emT: 0, amostrasValidas: 0 },
				paredeDireita: { max: 0, emT: 0, amostrasValidas: 0 },
				piso: { max: 0, emT: 0, amostrasValidas: 0 },
			};

			for (let k = 0; k <= 90; k++) {
				const t = Number((k / 60).toFixed(4));
				const pts = await page.evaluate((tempo) => window.__wrP1.getPlaneSamplePoints(tempo), t);
				await aguardar2Raf(page);
				const buf = await page.screenshot();
				const { data, info } = await decodificarRawRgba(buf);

				if (k <= 36) {
					const c = contarPixelsContornoRaw(data, info.width, info.height);
					let deltaRelPct = 0;
					if (k > 0) {
						const ant = serieContorno[k - 1].pixelsContorno;
						deltaRelPct = Number(((Math.abs(c.pixelsContorno - ant) / Math.max(ant, 1)) * 100).toFixed(2));
						if (deltaRelPct > degrauContornoMaxPct) {
							degrauContornoMaxPct = deltaRelPct;
							degrauContornoMaxT = t;
						}
					}
					serieContorno.push({ k, t, ...c, deltaRelPct });
				}

				const lEsq = amostrarLuminanciaPontos(data, info.width, info.height, 1, pts.paredeEsquerda);
				const lDir = amostrarLuminanciaPontos(data, info.width, info.height, 1, pts.paredeDireita);
				const lPiso = amostrarLuminanciaPontos(data, info.width, info.height, 1, pts.piso);

				const reg = {
					k,
					t,
					paredeEsquerda: lEsq.media,
					nEsq: lEsq.n,
					paredeDireita: lDir.media,
					nDir: lDir.n,
					piso: lPiso.media,
					nPiso: lPiso.n,
				};
				if (k > 0) {
					const ant = serieLum[k - 1];
					// Exige >= 16 pontos visíveis (~10% da grade de 160 amostras) para evitar ruído
					// estatístico quando o piso desaparece atrás da parede W (n=1..7) durante a passagem da quina
					for (const [chave, nKey] of [
						['paredeEsquerda', 'nEsq'],
						['paredeDireita', 'nDir'],
						['piso', 'nPiso'],
					]) {
						if (reg[chave] !== null && ant[chave] !== null && reg[nKey] >= 16 && ant[nKey] >= 16) {
							degrausLum[chave].amostrasValidas++;
							const d = Number(Math.abs(reg[chave] - ant[chave]).toFixed(2));
							if (d > degrausLum[chave].max) {
								degrausLum[chave].max = d;
								degrausLum[chave].emT = t;
							}
						}
					}
				}
				serieLum.push(reg);
			}
			await ctx.close();

			contornoResumo = {
				amostras: serieContorno.length,
				intervaloS: '0..0,60 s (1/60 s)',
				limiteDegrauMaxPct: META_CONTORNO_DEGRAU_MAX_PCT,
				degrauMaxPct: degrauContornoMaxPct,
				degrauMaxEmT: degrauContornoMaxT,
				pixelsInicio: serieContorno[0].pixelsContorno,
				pixelsEm012s: serieContorno[7].pixelsContorno,
				pixelsEm025s: serieContorno[15].pixelsContorno,
				pixelsFim060s: serieContorno[36].pixelsContorno,
				ok: degrauContornoMaxPct <= META_CONTORNO_DEGRAU_MAX_PCT,
			};

			const maxGeralLum = Math.max(
				degrausLum.paredeEsquerda.max,
				degrausLum.paredeDireita.max,
				degrausLum.piso.max,
			);
			luminanciaResumo = {
				amostras: serieLum.length,
				intervaloS: '0..1,50 s (1/60 s)',
				limiteDegrauMaxSrgb: META_LUMINANCIA_DEGRAU_MAX_SRGB,
				paredeEsquerda: degrausLum.paredeEsquerda,
				paredeDireita: degrausLum.paredeDireita,
				piso: degrausLum.piso,
				degrauMaxGeralSrgb: maxGeralLum,
				ok:
					degrausLum.paredeEsquerda.max <= META_LUMINANCIA_DEGRAU_MAX_SRGB &&
					degrausLum.paredeDireita.max <= META_LUMINANCIA_DEGRAU_MAX_SRGB &&
					degrausLum.piso.max <= META_LUMINANCIA_DEGRAU_MAX_SRGB &&
					degrausLum.paredeEsquerda.amostrasValidas >= 30 &&
					degrausLum.paredeDireita.amostrasValidas >= 30 &&
					degrausLum.piso.amostrasValidas >= 30,
				serieResumida: serieLum.filter((_, i) => i % 3 === 0),
			};
			console.log(
				`  contorno 60Hz: degrauMax=${degrauContornoMaxPct}% (t=${degrauContornoMaxT}s) | ${contornoResumo.ok ? 'PASS' : 'FAIL'}`,
			);
			console.log(
				`  luminância 60Hz: esq=${degrausLum.paredeEsquerda.max} (t=${degrausLum.paredeEsquerda.emT}s) | dir=${degrausLum.paredeDireita.max} (t=${degrausLum.paredeDireita.emT}s) | piso=${degrausLum.piso.max} (t=${degrausLum.piso.emT}s) | lim=${META_LUMINANCIA_DEGRAU_MAX_SRGB} | ${luminanciaResumo.ok ? 'PASS' : 'FAIL'}`,
			);
		}

		// === 5. Telemetria, capturas nos 7 tempos (padrão), folhas de contato e métricas de sala/luz ===
		console.log(`[P1 rodada ${rodada}] 5/10 Coletando telemetria, capturas padrão e métricas de sala/luz nos 3 formatos...`);
		const finaisPadraoPorVp = {};

		for (const vp of VIEWPORTS_FINAIS) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `capturas-${vp.id}`, consoleMensagens);

			await page.goto(`${URL_BASE}${ROTA_P1}?t=0&congelar&sem-ui`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);

			const tel = await page.evaluate(() => window.__wrP1.sampleTelemetry(200));
			telemetriaPorVp[vp.id] = tel;

			// Em 1440×900 também verifica folga e telemetria nos 4 modos de sala
			if (vp.id === '1440x900') {
				for (const m of MODOS_SALA) {
					await page.evaluate((s) => window.__wrP1.setRoomMode(s), m.id);
					telemetriaPorSala[m.id] = await page.evaluate(() => window.__wrP1.sampleTelemetry(200));
				}
				await page.evaluate(() => window.__wrP1.setRoomMode('mista'));
			}

			const capturasTempo = {};
			const temposParaEste = vp.folha ? TEMPOS_CAPTURA : [1.5];
			for (const t of temposParaEste) {
				await page.evaluate((tempo) => window.__wrP1.seek(tempo), t);
				await aguardar2Raf(page);
				const arq = path.join(capturasDir, `${vp.id}-t-${t.toFixed(2)}s.png`);
				await page.screenshot({ path: arq });
				capturasTempo[String(t)] = arq;
			}
			finaisPadraoPorVp[vp.id] = capturasTempo['1.5'];
			capturasFinais[vp.id] = path.relative(ROOT_DIR, capturasTempo['1.5']).replace(/\\/g, '/');

			// Métricas analíticas + contraste real nos pixels do quadro final
			const metrica = await page.evaluate(() => window.__wrP1.measureRoomAndLight());
			metricasSalaLuzPorVp[vp.id] = metrica;

			const ptsFim = await page.evaluate(() => window.__wrP1.getPlaneSamplePoints(1.5));
			const { data: dFim, info: iFim } = await decodificarRawRgba(capturasTempo['1.5']);
			const cEsq = amostrarLuminanciaPontos(dFim, iFim.width, iFim.height, vp.dpr, ptsFim.paredeEsquerda);
			const cDir = amostrarLuminanciaPontos(dFim, iFim.width, iFim.height, vp.dpr, ptsFim.paredeDireita);
			const cPiso = amostrarLuminanciaPontos(dFim, iFim.width, iFim.height, vp.dpr, ptsFim.piso);
			const contrastePisoSrgb =
				cPiso.p90 !== null && cPiso.p10 !== null ? Number((cPiso.p90 - cPiso.p10).toFixed(2)) : 0;
			const difParedesSrgb =
				cDir.media !== null && cEsq.media !== null ? Number(Math.abs(cDir.media - cEsq.media).toFixed(2)) : 0;
			contrasteRenderPorVp[vp.id] = {
				pisoSolP90: cPiso.p90,
				pisoSombraP10: cPiso.p10,
				contrastePisoSrgb,
				paredeEsqMedia: cEsq.media,
				paredeDirMedia: cDir.media,
				difParedesSrgb,
				pisoRgbMedio: cPiso.rgbMedio,
				paredeEsqRgb: cEsq.rgbMedio,
				paredeDirRgb: cDir.rgbMedio,
			};

			if (vp.folha) {
				const folhaPath = path.join(outDir, `folha-contato-${vp.id}.png`);
				folhasContato[vp.id] = await gerarFolhaContatoFormato(vp, capturasTempo, folhaPath);
			}

			console.log(
				`  ${vp.id.padEnd(9)} | piso=${metrica.escala.pisoUtilLarguraMetros}m | sol=${(metrica.luz.fracaoPisoSolDireto * 100).toFixed(1)}% | manchas=${metrica.luz.manchasNomeadas.contagem}/4 | Δpiso=${contrastePisoSrgb} | Δparedes=${difParedesSrgb} | vit=${metrica.vitrines.primeiras4Visiveis}/4`,
			);
			await ctx.close();
		}

		// === 6. Câmera de topo + medição de largura de penumbra perto vs longe (macia vs dura) ===
		console.log(`[P1 rodada ${rodada}] 6/10 Medindo penumbra perto vs longe (PCSS vs borda=dura) e câmera de topo...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'camera-topo-penumbra', consoleMensagens);
			await page.goto(`${URL_BASE}${ROTA_P1}?t=1.5&congelar&sem-ui&camera=topo`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);

			const sondasTopo = await page.evaluate(() => window.__wrP1.getPenumbraProbes());

			const topoPadrao = path.join(outDir, 'topo-luz-padrao.png');
			await page.screenshot({ path: topoPadrao });
			capturasTopo.padrao = path.relative(ROOT_DIR, topoPadrao).replace(/\\/g, '/');
			const rawMacia = await decodificarRawRgba(topoPadrao);
			const penMaciaPerto = medirPenumbraNoSegmento(rawMacia.data, rawMacia.info.width, rawMacia.info.height, 1, sondasTopo.perto);
			const penMaciaLonge = medirPenumbraNoSegmento(rawMacia.data, rawMacia.info.width, rawMacia.info.height, 1, sondasTopo.longe);

			await page.evaluate(() => window.__wrP1.setShadowEdge('dura'));
			await aguardar2Raf(page);
			const topoDura = path.join(outDir, 'topo-luz-borda-dura.png');
			await page.screenshot({ path: topoDura });
			capturasTopo.bordaDura = path.relative(ROOT_DIR, topoDura).replace(/\\/g, '/');
			const rawDura = await decodificarRawRgba(topoDura);
			const penDuraPerto = medirPenumbraNoSegmento(rawDura.data, rawDura.info.width, rawDura.info.height, 1, sondasTopo.perto);
			const penDuraLonge = medirPenumbraNoSegmento(rawDura.data, rawDura.info.width, rawDura.info.height, 1, sondasTopo.longe);

			await page.evaluate(() => {
				window.__wrP1.setShadowEdge('macia');
				window.__wrP1.setProjector('espesso');
			});
			await aguardar2Raf(page);
			const topoEspesso = path.join(outDir, 'topo-luz-espesso.png');
			await page.screenshot({ path: topoEspesso });
			capturasTopo.espesso = path.relative(ROOT_DIR, topoEspesso).replace(/\\/g, '/');

			const razaoMacia =
				penMaciaPerto.larguraPx > 0.1
					? Number((penMaciaLonge.larguraPx / penMaciaPerto.larguraPx).toFixed(2))
					: 0;
			penumbraResumo = {
				sondas: sondasTopo,
				macia: { perto: penMaciaPerto, longe: penMaciaLonge, razaoLongeSobrePerto: razaoMacia },
				dura: { perto: penDuraPerto, longe: penDuraLonge },
				ok:
					penMaciaPerto.valido &&
					penMaciaLonge.valido &&
					penMaciaLonge.larguraPx > penMaciaPerto.larguraPx * 1.4 &&
					penMaciaPerto.larguraPx <= 6.5 &&
					penDuraLonge.larguraPx <= 4.5,
			};
			console.log(
				`  penumbra (topo 1024²): macia perto=${penMaciaPerto.larguraPx}px → longe=${penMaciaLonge.larguraPx}px (${razaoMacia}×) | dura perto=${penDuraPerto.larguraPx}px → longe=${penDuraLonge.larguraPx}px | ${penumbraResumo.ok ? 'PASS' : 'FAIL'}`,
			);
			await ctx.close();
		}

		// === 7. Prancha comparacao-sala.png (cubo, menor, planta, mista × com e sem ?vitrines × 1440 e 390) ===
		console.log(`[P1 rodada ${rodada}] 7/10 Gerando prancha comparacao-sala.png (4 salas × vitrines × 2 formatos)...`);
		{
			const linhasPrancha = [];
			for (const modo of MODOS_SALA) {
				const reg = { id: modo.id, nome: modo.nome, metricas: {} };
				for (const vit of [false, true]) {
					for (const vp of [VIEWPORTS_FINAIS[0], VIEWPORTS_FINAIS[2]]) {
						const ctx = await browser.newContext({
							viewport: { width: vp.width, height: vp.height },
							deviceScaleFactor: vp.dpr,
							isMobile: vp.isMobile,
							hasTouch: vp.hasTouch,
						});
						const page = await ctx.newPage();
						anexarColetaConsole(page, `sala-${modo.id}-${vit ? 'vit' : 'sem'}-${vp.id}`, consoleMensagens);
						const qVit = vit ? '&vitrines' : '';
						await page.goto(`${URL_BASE}${ROTA_P1}?t=1.5&congelar&sem-ui&sala=${modo.id}${qVit}`, {
							waitUntil: 'networkidle',
						});
						await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
						await aguardar2Raf(page);

						if (!vit) {
							reg.metricas[vp.id] = await page.evaluate(() => window.__wrP1.measureRoomAndLight());
						}
						const arq = path.join(comparacoesDir, `sala-${modo.id}-${vit ? 'vitrines' : 'limpa'}-${vp.id}.png`);
						await page.screenshot({ path: arq });
						if (!vit && vp.id === '1440x900') reg.semVitL = arq;
						if (!vit && vp.id === '390x844') reg.semVitP = arq;
						if (vit && vp.id === '1440x900') reg.comVitL = arq;
						if (vit && vp.id === '390x844') reg.comVitP = arq;
						await ctx.close();
					}
				}
				const mL = reg.metricas['1440x900'];
				reg.pisoM = mL.escala.pisoUtilLarguraMetros;
				reg.alturaM = mL.escala.alturaParedeMetros;
				linhasPrancha.push(reg);
				comparacaoSalasResumo.push({
					id: modo.id,
					nome: modo.nome,
					pisoUtilLarguraMetros: mL.escala.pisoUtilLarguraMetros,
					alturaParedeMetros: mL.escala.alturaParedeMetros,
					passa9x9m: mL.escala.passa9x9m,
					porta1440: mL.aberturas.fracaoPortaVisivel,
					janela1440: mL.aberturas.fracaoJanelaVisivel,
					topo1440: mL.aberturas.topoAbertoVisivel,
					vitrines4Em1440: mL.vitrines.primeiras4Visiveis,
					vitrinesEm390: reg.metricas['390x844'].vitrines.totalVisiveis,
					solPiso1440: mL.luz.fracaoPisoSolDireto,
					solPiso390: reg.metricas['390x844'].luz.fracaoPisoSolDireto,
				});
			}
			pranchaSalasRel = await gerarPranchaSalas(linhasPrancha, path.join(outDir, 'comparacao-sala.png'));
		}

		// === 8. Prancha comparacao-luz.png (padrão, borda=dura, projetor=espesso, sala=cubo × 1440 e 390) ===
		console.log(`[P1 rodada ${rodada}] 8/10 Gerando prancha comparacao-luz.png (4 versões de luz × 2 formatos)...`);
		{
			const itensPrancha = [];
			for (const ver of VERSOES_LUZ) {
				const it = { id: ver.id, nome: ver.nome, metricas: {} };
				for (const vp of [VIEWPORTS_FINAIS[0], VIEWPORTS_FINAIS[2]]) {
					const ctx = await browser.newContext({
						viewport: { width: vp.width, height: vp.height },
						deviceScaleFactor: vp.dpr,
						isMobile: vp.isMobile,
						hasTouch: vp.hasTouch,
					});
					const page = await ctx.newPage();
					anexarColetaConsole(page, `luz-${ver.id}-${vp.id}`, consoleMensagens);
					await page.goto(`${URL_BASE}${ROTA_P1}?t=1.5&congelar&sem-ui&${ver.query}`, {
						waitUntil: 'networkidle',
					});
					await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
					await aguardar2Raf(page);

					const m = await page.evaluate(() => window.__wrP1.measureRoomAndLight());
					it.metricas[vp.id] = m;
					const arq = path.join(comparacoesDir, `luz-${ver.id}-${vp.id}.png`);
					await page.screenshot({ path: arq });
					if (vp.id === '1440x900') {
						it.imgL = arq;
						it.solPctL = (m.luz.fracaoPisoSolDireto * 100).toFixed(1);
					} else {
						it.imgP = arq;
						it.solPctP = (m.luz.fracaoPisoSolDireto * 100).toFixed(1);
					}
					await ctx.close();
				}
				itensPrancha.push(it);
				comparacaoLuzResumo.push({
					id: ver.id,
					nome: ver.nome,
					solPiso1440Pct: Number(it.solPctL),
					solPiso390Pct: Number(it.solPctP),
					manchas1440: it.metricas['1440x900'].luz.manchasNomeadas,
				});
			}
			pranchaLuzRel = await gerarPranchaLuz(itensPrancha, path.join(outDir, 'comparacao-luz.png'));
		}

		// === 9. Custo por quadro (1440×900 normal + 390×844 dpr3 com CPU 4× mais lenta) ===
		console.log(`[P1 rodada ${rodada}] 9/10 Medindo custo por quadro (1440×900 e 390×844 dpr3 com CPU 4×)...`);
		{
			const medirPerf = async (vp, cpuRate, queryExtra = '') => {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `perf-${vp.id}-${cpuRate}x`, consoleMensagens);
				if (cpuRate > 1) {
					const cdp = await ctx.newCDPSession(page);
					await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
				}
				await page.goto(`${URL_BASE}${ROTA_P1}?t=0.5&congelar&sem-ui${queryExtra}`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
				await aguardar2Raf(page);

				// Aquece shader + mede 30 quadros reais ao longo de t ∈ [0.6, 1.5]
				const tempos = await page.evaluate(async () => {
					const amostras = [];
					const canvas = document.querySelector('[data-p1-canvas]');
					const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
					for (let i = 0; i < 6; i++) {
						window.__wrP1.seek(0.8 + i * 0.1);
					}
					if (gl) gl.finish();
					for (let i = 0; i < 30; i++) {
						const t = 0.65 + (i / 29) * 0.85;
						const t0 = performance.now();
						window.__wrP1.seek(t);
						if (gl) gl.finish();
						const t1 = performance.now();
						amostras.push(t1 - t0);
						await new Promise((r) => requestAnimationFrame(r));
					}
					return amostras;
				});
				await ctx.close();
				const ord = [...tempos].sort((a, b) => a - b);
				const media = tempos.reduce((s, v) => s + v, 0) / tempos.length;
				return {
					medianaMs: Number(ord[Math.floor(ord.length * 0.5)].toFixed(2)),
					p95Ms: Number(ord[Math.floor(ord.length * 0.95)].toFixed(2)),
					mediaMs: Number(media.toFixed(2)),
				};
			};

			const perfDeskMacia = await medirPerf(VIEWPORTS_FINAIS[0], 1, '');
			const perfDeskDura = await medirPerf(VIEWPORTS_FINAIS[0], 1, '&borda=dura');
			const perfMob4xMacia = await medirPerf(VIEWPORTS_FINAIS[2], 4, '');
			const perfMob4xDura = await medirPerf(VIEWPORTS_FINAIS[2], 4, '&borda=dura');

			custoQuadroResumo = {
				desktop1440Macia: perfDeskMacia,
				desktop1440Dura: perfDeskDura,
				mobile390Dpr3Cpu4xMacia: perfMob4xMacia,
				mobile390Dpr3Cpu4xDura: perfMob4xDura,
				// Em GPU/headless moderno, garante que o custo não disparou para patamares inviáveis
				ok: perfDeskMacia.medianaMs <= 50 && perfMob4xMacia.medianaMs <= 120,
			};
			console.log(
				`  custo/quadro: 1440 macia=${perfDeskMacia.medianaMs}ms (dura=${perfDeskDura.medianaMs}ms) | 390 dpr3 CPU4× macia=${perfMob4xMacia.medianaMs}ms (dura=${perfMob4xDura.medianaMs}ms)`,
			);
		}

		// === 10. Pular (desktop Esc + celular toque) + prefers-reduced-motion ===
		console.log(`[P1 rodada ${rodada}] 10/10 Testando pular (≤ 300 ms) e prefers-reduced-motion...`);
		{
			const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pageDesk = await ctxDesk.newPage();
			anexarColetaConsole(pageDesk, 'pular-desktop', consoleMensagens);
			await pageDesk.goto(`${URL_BASE}${ROTA_P1}?sem-ui`, { waitUntil: 'networkidle' });
			await pageDesk.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await pageDesk.waitForTimeout(550);

			const t0Desk = Date.now();
			await pageDesk.keyboard.press('Escape');
			await pageDesk.waitForFunction(() => window.__wrP1.getState().concluida === true, undefined, { timeout: 2000 });
			const durWallDesk = Date.now() - t0Desk;
			await aguardar2Raf(pageDesk);
			const stDesk = await pageDesk.evaluate(() => window.__wrP1.getState());
			const imgPularDesk = path.join(capturasDir, 'pular-1440x900.png');
			await pageDesk.screenshot({ path: imgPularDesk });
			const diffDesk = await compararImagensPng(
				finaisPadraoPorVp['1440x900'],
				imgPularDesk,
				path.join(capturasDir, 'pular-1440x900-diff.png'),
			);
			await ctxDesk.close();

			const ctxMob = await browser.newContext({
				viewport: { width: 390, height: 844 },
				deviceScaleFactor: 3,
				isMobile: true,
				hasTouch: true,
			});
			const pageMob = await ctxMob.newPage();
			anexarColetaConsole(pageMob, 'pular-mobile', consoleMensagens);
			await pageMob.goto(`${URL_BASE}${ROTA_P1}?sem-ui`, { waitUntil: 'networkidle' });
			await pageMob.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await pageMob.waitForTimeout(550);

			const t0Mob = Date.now();
			await pageMob.touchscreen.tap(195, 420);
			await pageMob.waitForFunction(() => window.__wrP1.getState().concluida === true, undefined, { timeout: 2000 });
			const durWallMob = Date.now() - t0Mob;
			await aguardar2Raf(pageMob);
			const stMob = await pageMob.evaluate(() => window.__wrP1.getState());
			const imgPularMob = path.join(capturasDir, 'pular-390x844.png');
			await pageMob.screenshot({ path: imgPularMob });
			const diffMob = await compararImagensPng(
				finaisPadraoPorVp['390x844'],
				imgPularMob,
				path.join(capturasDir, 'pular-390x844-diff.png'),
			);
			await ctxMob.close();

			const deskMs = stDesk.ultimoPularMs ?? durWallDesk;
			const mobMs = stMob.ultimoPularMs ?? durWallMob;
			pularResumo = {
				desktopEscape: {
					duracaoInternaMs: deskMs,
					duracaoWallMs: durWallDesk,
					pixelmatchPct: diffDesk.porcentagem,
					ok: deskMs <= META_PULAR_MS && diffDesk.porcentagem <= META_PIXELMATCH_PULAR_PCT,
				},
				mobileToque: {
					duracaoInternaMs: mobMs,
					duracaoWallMs: durWallMob,
					pixelmatchPct: diffMob.porcentagem,
					ok: mobMs <= META_PULAR_MS && diffMob.porcentagem <= META_PIXELMATCH_PULAR_PCT,
				},
				ok:
					deskMs <= META_PULAR_MS &&
					diffDesk.porcentagem <= META_PIXELMATCH_PULAR_PCT &&
					mobMs <= META_PULAR_MS &&
					diffMob.porcentagem <= META_PIXELMATCH_PULAR_PCT,
			};

			const ctxRed = await browser.newContext({
				viewport: { width: 1440, height: 900 },
				deviceScaleFactor: 1,
				reducedMotion: 'reduce',
			});
			const pageRed = await ctxRed.newPage();
			anexarColetaConsole(pageRed, 'movimento-reduzido', consoleMensagens);
			await pageRed.goto(`${URL_BASE}${ROTA_P1}?sem-ui`, { waitUntil: 'networkidle' });
			await pageRed.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await pageRed.waitForFunction(() => window.__wrP1.getState().concluida === true, undefined, { timeout: 3000 });
			await aguardar2Raf(pageRed);

			const stRed = await pageRed.evaluate(() => window.__wrP1.getState());
			const imgRed = path.join(capturasDir, 'reduzido-1440x900.png');
			await pageRed.screenshot({ path: imgRed });
			const diffRed = await compararImagensPng(
				finaisPadraoPorVp['1440x900'],
				imgRed,
				path.join(capturasDir, 'reduzido-1440x900-diff.png'),
			);
			await ctxRed.close();

			reduzidoResumo = {
				movimentoReduzidoDetectado: stRed.movimentoReduzido,
				cameraMoveuEmReduzido: stRed.cameraMoveuEmReduzido,
				duracaoEsmaecimentoMs: stRed.ultimoPularMs,
				pixelmatchVsFinalPct: diffRed.porcentagem,
				ok:
					stRed.movimentoReduzido === true &&
					stRed.cameraMoveuEmReduzido === false &&
					diffRed.porcentagem <= META_PIXELMATCH_REDUZIDO_PCT,
			};
			console.log(
				`  pular: desk=${deskMs}ms (${diffDesk.porcentagem}%) mob=${mobMs}ms (${diffMob.porcentagem}%) | reduzido: diff=${diffRed.porcentagem}%`,
			);
		}
	} finally {
		await browser.close();
	}
} catch (err) {
	erroGate = err instanceof Error ? err.stack || err.message : String(err);
	console.error('[P1] Erro fatal no gate:', erroGate);
} finally {
	encerrarSeAtivo();
}

// === Consolidação PASS/FAIL ===
const avisosWebgl = consoleMensagens.avisos.filter((a) => /webgl|three|shader|gl_/i.test(a.texto));
const consoleOk =
	consoleMensagens.erros.length === 0 &&
	consoleMensagens.pageErrors.length === 0 &&
	avisosWebgl.length === 0;

const trocaOk = trocaProjecao.length === VIEWPORTS_TROCA.length && trocaProjecao.every((x) => x.ok);
const telemetriaOk =
	Object.keys(telemetriaPorVp).length === VIEWPORTS_FINAIS.length &&
	Object.values(telemetriaPorVp).every(
		(t) =>
			t.amostras >= 180 &&
			t.yawConstanteOk &&
			t.rollConstanteOk &&
			t.pitchMonotonoOk &&
			t.fovMonotonoOk &&
			t.hlrSumiuAntesPerspectivaOk &&
			t.folgaSolidosOk &&
			t.semSaltoOk &&
			t.cantos60HzOk &&
			t.proporcaoAberturasOk,
	) &&
	Object.values(telemetriaPorSala).every((t) => t.folgaSolidosOk && t.proporcaoAberturasOk);

const m1440 = metricasSalaLuzPorVp['1440x900'];
const m390 = metricasSalaLuzPorVp['390x844'];
const c1440 = contrasteRenderPorVp['1440x900'];
const c390 = contrasteRenderPorVp['390x844'];

const salaAmplaOk = Boolean(
	m1440 &&
		m390 &&
		m1440.escala.pisoUtilLarguraMetros >= META_PISO_METROS_MIN &&
		m1440.aberturas.portaErroRazaoPct <= META_ERRO_PROPORCAO_PCT_MAX &&
		m1440.aberturas.janelaErroRazaoPct <= META_ERRO_PROPORCAO_PCT_MAX &&
		m1440.vitrines.primeiras4Visiveis >= 4 &&
		m390.vitrines.totalVisiveis >= 2 &&
		m1440.vitrines.passagemMinimaMetros >= 1.5 &&
		telemetriaPorVp['1440x900']?.fovFimGraus <= 68 &&
		telemetriaPorVp['390x844']?.fovFimGraus <= 80,
);

const luzRealOk = Boolean(
	m1440 &&
		m390 &&
		c1440 &&
		c390 &&
		m1440.luz.fracaoPisoSolDireto >= META_FRACAO_PISO_SOL_MIN &&
		m390.luz.fracaoPisoSolDireto >= META_FRACAO_PISO_SOL_MIN &&
		m1440.luz.manchasNomeadas.contagem >= META_MANCHAS_NOMEADAS_MIN &&
		c1440.contrastePisoSrgb >= META_CONTRASTE_PISO_SRGB_MIN &&
		c1440.difParedesSrgb >= META_DIFERENCA_PAREDES_SRGB_MIN,
);

const gates = [
	{ id: 'build', nome: 'astro check e astro build sem erros', ok: checkRes.ok && buildRes.ok },
	{ id: 'troca', nome: 'Troca ortográfica → perspectiva em t=0 (≤ 0,5 px físico + 0% pixelmatch)', ok: trocaOk },
	{ id: 'contorno', nome: `Continuidade do contorno 0..0,6 s @ 60 Hz (degrau ≤ ${META_CONTORNO_DEGRAU_MAX_PCT}%)`, ok: Boolean(contornoResumo?.ok) },
	{ id: 'luminancia', nome: `Luminância contínua por plano 0..1,5 s @ 60 Hz (degrau ≤ ${META_LUMINANCIA_DEGRAU_MAX_SRGB} sRGB)`, ok: Boolean(luminanciaResumo?.ok) },
	{ id: 'telemetria', nome: 'Telemetria + cantos 60 Hz + proporção porta/janela (erro ≤ 1%) + folga sólidos', ok: telemetriaOk },
	{ id: 'sala-ampla', nome: 'Sala ampla padrão (≥ 9×9 m, FOV ≤ 68°/80°, vitrines 4/4 paisagem e ≥ 2 retrato)', ok: salaAmplaOk },
	{ id: 'luz-real', nome: 'Luz do sol real (≥ 35% piso sol em 2 formatos, 4 manchas nomeadas, contraste e paredes distintas)', ok: luzRealOk },
	{ id: 'penumbra', nome: 'Penumbra PCSS abre com a distância (longe > 1,4× perto; borda=dura nítida)', ok: Boolean(penumbraResumo?.ok) },
	{ id: 'pular', nome: 'Pular em ≤ 300 ms com quadro final idêntico (desktop + celular)', ok: Boolean(pularResumo?.ok) },
	{ id: 'reduzido', nome: 'prefers-reduced-motion sem movimento de câmera e quadro final idêntico', ok: Boolean(reduzidoResumo?.ok) },
	{ id: 'console', nome: 'Console sem erro nem aviso de WebGL', ok: consoleOk },
];

const todosPassaram = !erroGate && gates.every((g) => g.ok);

const metricas = {
	rodada,
	geradoEm: new Date().toISOString(),
	porta: PORTA,
	erroGate,
	todosPassaram,
	gates,
	checkRes: { ok: checkRes.ok, duracaoMs: checkRes.duracaoMs },
	buildRes: { ok: buildRes.ok, duracaoMs: buildRes.duracaoMs },
	trocaProjecao,
	contornoResumo,
	luminanciaResumo,
	telemetriaPorVp,
	telemetriaPorSala,
	metricasSalaLuzPorVp,
	contrasteRenderPorVp,
	penumbraResumo,
	comparacaoSalasResumo,
	comparacaoLuzResumo,
	custoQuadroResumo,
	pularResumo,
	reduzidoResumo,
	folhasContato,
	capturasFinais,
	capturasTopo,
	pranchaSalas: pranchaSalasRel,
	pranchaLuz: pranchaLuzRel,
	consoleMensagens: {
		erros: consoleMensagens.erros,
		pageErrors: consoleMensagens.pageErrors,
		avisosWebgl,
		totalAvisosOutros: consoleMensagens.avisos.length - avisosWebgl.length,
	},
};

fs.writeFileSync(path.join(outDir, 'metricas.json'), `${JSON.stringify(metricas, null, 2)}\n`, 'utf8');

const linhasMd = [
	`# P1 Rodada ${rodada} — Resumo do Gate (Sala Ampla + Sol Real)`,
	'',
	`Gerado em: ${metricas.geradoEm}`,
	'',
	'## Tabela PASS / FAIL',
	'',
	'| Gate | Status |',
	'|---|---|',
	...gates.map((g) => `| ${g.nome} | **${g.ok ? 'PASS' : 'FAIL'}** |`),
	'',
	'## Troca ortográfica → perspectiva (t = 0)',
	'',
	'| Viewport | FOV inicial | Desvio máx. (px físico) | Pixelmatch (%) | Status |',
	'|---|---:|---:|---:|---|',
	...trocaProjecao.map(
		(t) =>
			`| ${t.label} | ${t.fovInicialGraus.toFixed(3)}° | ${t.desvioMaxPxFisico.toFixed(3)} px | ${t.pixelmatchPct}% | ${t.ok ? 'PASS' : 'FAIL'} |`,
	),
	'',
	'## Continuidade 60 Hz (contorno e luminância por plano)',
	'',
	`- Contorno (0..0,60 s): degrau máx. **${contornoResumo?.degrauMaxPct}%** (t=${contornoResumo?.degrauMaxEmT} s, limite ≤ ${META_CONTORNO_DEGRAU_MAX_PCT}%) → **${contornoResumo?.ok ? 'PASS' : 'FAIL'}**`,
	`- Luminância por plano (0..1,50 s, limite ≤ ${META_LUMINANCIA_DEGRAU_MAX_SRGB} sRGB/quadro):`,
	`  - Parede esquerda: máx. **${luminanciaResumo?.paredeEsquerda?.max}** sRGB (t=${luminanciaResumo?.paredeEsquerda?.emT} s)`,
	`  - Parede direita: máx. **${luminanciaResumo?.paredeDireita?.max}** sRGB (t=${luminanciaResumo?.paredeDireita?.emT} s)`,
	`  - Piso: máx. **${luminanciaResumo?.piso?.max}** sRGB (t=${luminanciaResumo?.piso?.emT} s)`,
	'',
	'## Telemetria da trajetória e crescimento da sala (201 amostras + cantos 60 Hz)',
	'',
	'| Viewport | Pitch | FOV | Folga mín. | Cantos 60 Hz (salto máx.) | Erro prop. porta/janela |',
	'|---|---|---|---|---:|---|',
	...Object.entries(telemetriaPorVp).map(
		([id, t]) =>
			`| ${id} | ${t.pitchInicioGraus}° → ${t.pitchFimGraus}° | ${t.fovInicioGraus}° → ${t.fovFimGraus}° | ${t.folgaMinimaSolidos} u (t=${t.folgaMinimaEmT}s) | ${t.cantos60HzSaltoMaxPx} px | ${t.portaErroRazaoMaxPct}% / ${t.janelaErroRazaoMaxPct}% |`,
	),
	'',
	'## Comparação dos 4 modos de sala (t = 1,5 s)',
	'',
	'| Sala | Piso útil (m) | Pé-direito (m) | Porta / Janela (1440) | Topo aberto | Vitrines (1440 · 390) | Sol piso (1440 · 390) |',
	'|---|---:|---:|---|---|---|---:|',
	...comparacaoSalasResumo.map(
		(s) =>
			`| ${s.nome} | ${s.pisoUtilLarguraMetros}×${s.pisoUtilLarguraMetros} m | ${s.alturaParedeMetros} m | ${Math.round(s.porta1440 * 100)}% / ${Math.round(s.janela1440 * 100)}% | ${s.topo1440 ? 'sim' : 'não'} | ${s.vitrines4Em1440}/4 · ${s.vitrinesEm390}/6 | ${(s.solPiso1440 * 100).toFixed(1)}% · ${(s.solPiso390 * 100).toFixed(1)}% |`,
	),
	'',
	'## Luz do sol real, manchas nomeadas, contraste e penumbra (padrão)',
	'',
	'| Viewport | Sol direto piso | Manchas nomeadas (W1/W2/FuroR/SobR) | Contraste piso (p90−p10) | Paredes Esq vs Dir (sRGB) |',
	'|---|---:|---|---:|---|',
	...Object.entries(metricasSalaLuzPorVp).map(([vpId, m]) => {
		const cr = contrasteRenderPorVp[vpId];
		const mn = m.luz.manchasNomeadas;
		return `| ${vpId} | **${(m.luz.fracaoPisoSolDireto * 100).toFixed(1)}%** | **${mn.contagem}/4** (${mn.valeWEsq.amostras}/${mn.valeWDir.amostras}/${mn.furoR.amostras}/${mn.vaoSobR.amostras}) | ${cr?.contrastePisoSrgb} sRGB (${cr?.pisoSombraP10}→${cr?.pisoSolP90}) | ${cr?.paredeEsqMedia} vs ${cr?.paredeDirMedia} (Δ=${cr?.difParedesSrgb}) |`;
	}),
	'',
	`- Penumbra (câmera de topo 1024²):`,
	`  - Padrão (PCSS): perto = **${penumbraResumo?.macia?.perto?.larguraPx} px** → longe = **${penumbraResumo?.macia?.longe?.larguraPx} px** (**${penumbraResumo?.macia?.razaoLongeSobrePerto}×**)`,
	`  - \`?borda=dura\`: perto = **${penumbraResumo?.dura?.perto?.larguraPx} px** → longe = **${penumbraResumo?.dura?.longe?.larguraPx} px**`,
	'',
	'### Comparação das 4 versões de luz',
	'',
	'| Versão | Sol piso 1440×900 | Sol piso 390×844 | Manchas nomeadas (1440) |',
	'|---|---:|---:|---|',
	...comparacaoLuzResumo.map(
		(v) =>
			`| ${v.nome} | ${v.solPiso1440Pct}% | ${v.solPiso390Pct}% | ${v.manchas1440.contagem}/4 (W1:${v.manchas1440.valeWEsq.amostras}, W2:${v.manchas1440.valeWDir.amostras}, FuroR:${v.manchas1440.furoR.amostras}, SobR:${v.manchas1440.vaoSobR.amostras}) |`,
	),
	'',
	'## Custo por quadro (GPU + CPU)',
	'',
	`- 1440×900 dpr1 (normal): PCSS **${custoQuadroResumo?.desktop1440Macia?.medianaMs} ms** mediana (p95 ${custoQuadroResumo?.desktop1440Macia?.p95Ms} ms) vs borda=dura **${custoQuadroResumo?.desktop1440Dura?.medianaMs} ms**`,
	`- 390×844 dpr3 (CPU 4× mais lenta): PCSS **${custoQuadroResumo?.mobile390Dpr3Cpu4xMacia?.medianaMs} ms** mediana (p95 ${custoQuadroResumo?.mobile390Dpr3Cpu4xMacia?.p95Ms} ms) vs borda=dura **${custoQuadroResumo?.mobile390Dpr3Cpu4xDura?.medianaMs} ms**`,
	'',
	'## Pular e movimento reduzido',
	'',
	`- Pular desktop (Esc): ${pularResumo?.desktopEscape?.duracaoInternaMs} ms (diff ${pularResumo?.desktopEscape?.pixelmatchPct}%) → **${pularResumo?.desktopEscape?.ok ? 'PASS' : 'FAIL'}**`,
	`- Pular celular (toque): ${pularResumo?.mobileToque?.duracaoInternaMs} ms (diff ${pularResumo?.mobileToque?.pixelmatchPct}%) → **${pularResumo?.mobileToque?.ok ? 'PASS' : 'FAIL'}**`,
	`- Movimento reduzido: detectado=${reduzidoResumo?.movimentoReduzidoDetectado}, moveu=${reduzidoResumo?.cameraMoveuEmReduzido}, diff=${reduzidoResumo?.pixelmatchVsFinalPct}% → **${reduzidoResumo?.ok ? 'PASS' : 'FAIL'}**`,
	'',
	'## Artefatos visuais',
	'',
	`- Folha de contato 1440×900: \`${folhasContato['1440x900'] ?? '-'}\``,
	`- Folha de contato 390×844: \`${folhasContato['390x844'] ?? '-'}\``,
	`- Prancha salas (cubo/menor/planta/mista × vitrines): \`${pranchaSalasRel}\``,
	`- Prancha luz (padrão/dura/espesso/cubo): \`${pranchaLuzRel}\``,
	`- Câmera de topo: \`${capturasTopo.padrao}\`, \`${capturasTopo.bordaDura}\`, \`${capturasTopo.espesso}\``,
	`- Console: ${consoleMensagens.erros.length} erro(s), ${consoleMensagens.pageErrors.length} pageerror(s), ${avisosWebgl.length} aviso(s) WebGL`,
];

fs.writeFileSync(path.join(outDir, 'resumo.md'), `${linhasMd.join('\n')}\n`, 'utf8');

console.log(`\n[P1 rodada ${rodada}] Concluído. Resumo em docs/gauntlet/p1/rodada-${rodada}/resumo.md`);
for (const g of gates) {
	console.log(`  [${g.ok ? 'PASS' : 'FAIL'}] ${g.nome}`);
}

process.exit(todosPassaram ? 0 : 1);
