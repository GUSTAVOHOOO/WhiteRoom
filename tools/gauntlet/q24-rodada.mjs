import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import {
	LIMIARES_R4,
	iniciarServidorEstaticoSwitchavel,
	executarSondaContorno0a1s,
	medirPrimeiraTelaAFrio5Perfis,
	testarFuturasRedeLentaSemTelemetria,
	testarFailLoudLineMaterial,
} from './q24-r4-sondas.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const require = createRequire(path.join(__dirname, 'package.json'));
const { chromium } = require('playwright');
const sharp = require('sharp');
const pmMod = require('pixelmatch');
const pixelmatch = pmMod.default ?? pmMod;

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4421);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const COMMIT_BASELINE = '49927cd';
const COMMIT_DONO = '0981091';
const COMMIT_INTERMEDIARIO = '60411c6';

const argRodada = process.argv.find((a) => /^\d+$/.test(a)) ?? '1';
const APENAS_HEAD = process.argv.includes('--apenas-head');
const PULAR_SABOTAGENS = process.argv.includes('--sem-sabotagens');
const PULAR_BUILD = process.argv.includes('--sem-build');
const SO_R4 = process.argv.includes('--so-r4');
const PULAR_FRIO_R4 = process.argv.includes('--sem-frio-r4');

const OUT_DIR = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q24', `rodada-${argRodada}`);
// Usa pasta temporária irmã (fora de AppData/Temp oculto no Windows) para que o scanner
// do Tailwind v4 (oxide) gere 100% do CSS nas worktrees dos commits de comparação.
const TMP_ROOT = path.join(path.dirname(ROOT_DIR), `wr-q24-r${argRodada}-${process.pid}`);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.rmSync(TMP_ROOT, { recursive: true, force: true });
fs.mkdirSync(TMP_ROOT, { recursive: true });

// Mesmo limiar pixelmatch padrão usado em q1-rodada.mjs e q2-rodada.mjs
const LIMIAR_PIXELMATCH = 0.1;

export const LIMIARES_Q24 = {
	emendaT0DiffPct: 0.0,
	deslocamentoEmendaSplashPx: 0.5,
	claroesBrancosTrocaRealQuadros: 0,
	maxSegundaDiffRegiaoSrgb: 8.0,
	arestaExtraTopoWR_Px: 0,
	pixelsCinzaEmTopoBranco: 0,
	pixelsOcreNoContornoWR: 0,
	saltoSelosTopo_018Px: 50,
	coberturaMinArestaPct: 98.0,
	contencaoArestasSplashMinPct: 98.0,
	novasLinhasTopoBrancoPx: 0,
	diffEspessuraEntre12ArestasMaxPx: 0.5,
	degrauEspessuraMaxPxPorQuadro: 0.3,
	variacaoEspessuraContornoTrocaPx: 1.0,
	hlrVsLine2_017_034_px: 0,
	hlrHomeContornoApos16msPx: 0,
	hlrConstrucaoAtiva51msMinPx: 1,
	hlrConstrucaoRestante120msMaxPx: 0,
	hlrConstrucaoSobreContornoMaxPx: 0,
	contencao1PxForaMaxPx: 50,
	maxCompsExcessoMeioPx: 0,
	maxCompsFaltaMeioPx: 0,
	maxQuebraCurvaRPx: 0,
	gapVerticeV390x666MaxPx: 3,
	maxTransicoesSombraPorOclusor: 1,
	quedaMaxCunhaPctPorQuadro: 12.0,
	degrauPisoSolVsPaginaMaxSrgb: 3.0,
	variacaoPisoSolEntreQuadrosMaxSrgb: 0,
	gradienteBordaCuboMaxSrgb: 4.0,
	saltoMascaraR_080_090Pct: 0.5,
	pixelsCaixaEscuraVidroAntesBase: 0,
	pixelsTampaVidroAntesPeca: 0,
	pixelsVidroPecasAtravesPiso: 0,
	pixelsPecaSemApoioSubida: 0,
	violacoesApoioPassaporte: 0,
	componentesSoltosSubida: 0,
	pixelsSombraPassaporteNoPisoVazio: 0,
	diffPoseFinalVsParadaPct: 0.0,
	diffPoseFinalVsBaselineForaMascaraPct: 0.0,
	poseFinalPortaDiffMaxPx: 0,
	compilacoesNaDescidaMax: 0,
	custoExtraFatorMax: 1.1,
	piorQuadroCpu4xMaxMs: 50.0,
	artefatosMaxBytes: 8 * 1024 * 1024,
	...LIMIARES_R4,
};

const VIEWPORTS = [
	{ id: '1440x900-dpr1', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080-dpr1.25', label: '1920×1080 dpr 1,25', width: 1920, height: 1080, dpr: 1.25, isMobile: false, hasTouch: false },
	{ id: '390x844-dpr3', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
];

const VIEWPORT_IPHONE13 = {
	id: '390x666-dpr3',
	label: '390×666 dpr 3 (iPhone 13)',
	width: 390,
	height: 666,
	dpr: 3,
	isMobile: true,
	hasTouch: true,
};

// Projeção determinística (idêntica a src/scripts/quarto/camera.ts)
const BORDA_INTERNA = 0.365;
const REFERENCIA_PX = 1024;
const DX_EIXO_PX = 239.31;
const DY_EIXO_PX = 131.635;
const ESCALA_PX_U = DX_EIXO_PX * Math.SQRT2;
const FRUSTUM_CUBO = REFERENCIA_PX / ESCALA_PX_U;
const AZIMUTE_RAD = Math.PI / 4;
const SENO_EL = DY_EIXO_PX / DX_EIXO_PX;
const EL_RAD = Math.asin(SENO_EL);
const COS_EL = Math.cos(EL_RAD);
const CENTRO_X_PX = 511.46;
const CENTRO_Y_PX = 237.22 + DY_EIXO_PX + (ESCALA_PX_U * COS_EL) / 2;

function smootherstep(x) {
	const t = Math.max(0, Math.min(1, x));
	return t * t * t * (t * (t * 6 - 15) + 10);
}
function deg2rad(d) {
	return (d * Math.PI) / 180;
}
function rad2deg(r) {
	return (r * 180) / Math.PI;
}

function avaliarCamera(tSeg, largura, altura, dpr = 1) {
	const t = Math.max(0, Math.min(1.5, tSeg));
	const u = t / 1.5;
	const w = Math.max(1, largura);
	const h = Math.max(1, altura);
	const esc = h > w ? 1.175 : 1;
	const lado = Math.round(Math.min(w, h) * esc);
	const meiaLargura = (FRUSTUM_CUBO / 2) * (w / lado);
	const meiaAltura = (FRUSTUM_CUBO / 2) * (h / lado);
	const alturaFrustum = 2 * meiaAltura;
	const larguraFrustum = 2 * meiaLargura;
	const deslocX = ((REFERENCIA_PX / 2 - CENTRO_X_PX) / REFERENCIA_PX) * FRUSTUM_CUBO;
	const deslocY = ((CENTRO_Y_PX - REFERENCIA_PX / 2) / REFERENCIA_PX) * FRUSTUM_CUBO;

	const pxPorU = (lado * Math.max(1, dpr)) / FRUSTUM_CUBO;
	const maxTan = (0.18 * alturaFrustum) / (2 * 0.42 * pxPorU);
	const fov0 = Math.max(0.08, Math.min(0.45, rad2deg(2 * Math.atan(maxTan))));
	const fov1 = h > w ? 78 : 64;
	const tan0 = Math.tan(deg2rad(fov0 / 2));
	const tan1 = Math.tan(deg2rad(fov1 / 2));

	const cF = BORDA_INTERNA - 0.105;
	const sF = cF * Math.SQRT2;
	const yF = -0.5 + 0.28;
	const pF = deg2rad(7.0);
	const dF = 0.65;
	const sTF = sF - dF * Math.cos(pF);
	const yTF = yF - dF * Math.sin(pF);
	const hFF = 2 * dF * tan1;

	const sFov = smootherstep(u / 0.9);
	const sTan = Math.pow(0.95 * sFov + 0.05 * smootherstep(u), 1.38);
	const tanM = tan0 + (tan1 - tan0) * sTan;
	const sZoom = smootherstep((u - 0.08) / 0.88);
	const hFoco = alturaFrustum * Math.pow(hFF / alturaFrustum, sZoom);
	const dist = hFoco / (2 * tanM);

	const pRad = EL_RAD + (pF - EL_RAD) * smootherstep((u - 0.7) / 0.3);
	const sT = sTF * smootherstep((u - 0.16) / 0.54);
	const arc = Math.sin(Math.PI * smootherstep((u - 0.3) / 0.66));
	const yT = yTF * smootherstep((u - 0.7) / 0.3) + 0.405 * arc * arc;
	const sC = sT + dist * Math.cos(pRad);
	const yC = yT + dist * Math.sin(pRad);
	const pos = [sC / Math.SQRT2, yC, sC / Math.SQRT2];

	const cy = Math.cos(AZIMUTE_RAD);
	const sy = Math.sin(AZIMUTE_RAD);
	const cx = Math.cos(-pRad);
	const sx = Math.sin(-pRad);
	const right = [cy, 0, -sy];
	const up = [sy * sx, cx, cy * sx];
	const back = [sy * cx, -sx, cy * cx];

	const offsetWeight = 1 - smootherstep(u / 0.55);
	const viewOffsetX = w * (deslocX / larguraFrustum) * offsetWeight;
	const viewOffsetY = -h * (deslocY / alturaFrustum) * offsetWeight;

	const progCresc = smootherstep((t - 0.74) / (1.4 - 0.74));
	const expansao = 0.96 * progCresc;
	const progSol = smootherstep((u - 0.08) / 0.87);
	const frustumSombra = 0.95 + (0.78 + 0.78 * expansao - 0.95) * progSol;

	const sIniLen = Math.hypot(-0.335, 1.0, 0.26);
	const sIni = [-0.335 / sIniLen, 1.0 / sIniLen, 0.26 / sIniLen];
	const azF = deg2rad(51);
	const elF = deg2rad(41);
	const sFim = [Math.cos(elF) * Math.cos(azF), Math.sin(elF), Math.cos(elF) * Math.sin(azF)];
	const dot = Math.max(-1, Math.min(1, sIni[0] * sFim[0] + sIni[1] * sFim[1] + sIni[2] * sFim[2]));
	const om = Math.acos(dot);
	const sinO = Math.sin(om);
	const ka = sinO > 1e-5 ? Math.sin((1 - progSol) * om) / sinO : 0;
	const kb = sinO > 1e-5 ? Math.sin(progSol * om) / sinO : 1;
	const solRaw = [sIni[0] * ka + sFim[0] * kb, sIni[1] * ka + sFim[1] * kb, sIni[2] * ka + sFim[2] * kb];
	const solLen = Math.hypot(solRaw[0], solRaw[1], solRaw[2]);
	const solDir = [solRaw[0] / solLen, solRaw[1] / solLen, solRaw[2] / solLen];

	return {
		t,
		w,
		h,
		dpr,
		pos,
		right,
		up,
		back,
		tanM,
		aspect: w / h,
		offsetWeight,
		viewOffsetX,
		viewOffsetY,
		expansao,
		frustumSombra,
		solDir,
	};
}

function projetarMundo(cam, pt) {
	const dx = pt[0] - cam.pos[0];
	const dy = pt[1] - cam.pos[1];
	const dz = pt[2] - cam.pos[2];
	const xc = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
	const yc = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
	const depth = -(dx * cam.back[0] + dy * cam.back[1] + dz * cam.back[2]);
	if (depth <= 0.05) return null;
	const nx = xc / (depth * cam.tanM * cam.aspect);
	const ny = yc / (depth * cam.tanM);
	const pxCss = (nx * 0.5 + 0.5) * cam.w - (cam.offsetWeight > 1e-6 ? cam.viewOffsetX : 0);
	const pyCss = (0.5 - ny * 0.5) * cam.h - (cam.offsetWeight > 1e-6 ? cam.viewOffsetY : 0);
	return [pxCss * cam.dpr, pyCss * cam.dpr];
}

function lumSrgb(r, g, b) {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function escXml(s) {
	return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function decodificarRaw(pngPathOrBuf) {
	return sharp(pngPathOrBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

async function aguardar2Raf(page) {
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

function rodarCmd(cmd, cwd = ROOT_DIR) {
	const res = spawnSync(cmd, { cwd, shell: true, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
	return { ok: res.status === 0, status: res.status ?? 1, stdout: (res.stdout ?? '').trim(), stderr: (res.stderr ?? '').trim() };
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

function encerrarServidorNaPorta(porta, proc) {
	if (proc && !proc.killed) {
		try {
			proc.kill('SIGTERM');
		} catch {}
	}
	const pids = obterPidsNaPorta(porta);
	for (const pid of pids) {
		spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
	}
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

async function iniciarServidorPreview(cwdDir, porta) {
	encerrarServidorNaPorta(porta, null);
	const proc = spawn(`npx astro preview --host ${HOST} --port ${porta}`, {
		cwd: cwdDir,
		shell: true,
		stdio: 'ignore',
	});
	const inicio = Date.now();
	while (Date.now() - inicio < 25000) {
		if (await servidorRespondendo(`http://${HOST}:${porta}/`)) return proc;
		await new Promise((r) => setTimeout(r, 200));
	}
	encerrarServidorNaPorta(porta, proc);
	throw new Error(`Servidor preview em ${cwdDir} não respondeu na porta ${porta}.`);
}

function amostraMedia3x3(raw, cx, cy) {
	const { data, info } = raw;
	const ix = Math.round(cx);
	const iy = Math.round(cy);
	if (ix < 1 || ix >= info.width - 1 || iy < 1 || iy >= info.height - 1) return null;
	let s = 0;
	for (let dy = -1; dy <= 1; dy++) {
		for (let dx = -1; dx <= 1; dx++) {
			const i = ((iy + dy) * info.width + (ix + dx)) * 4;
			s += lumSrgb(data[i], data[i + 1], data[i + 2]);
		}
	}
	return s / 9;
}

function mediaRegiao(raw, rect) {
	const { data, info } = raw;
	const x0 = Math.max(0, Math.min(info.width - 1, Math.round(rect.x)));
	const y0 = Math.max(0, Math.min(info.height - 1, Math.round(rect.y)));
	const x1 = Math.max(x0 + 1, Math.min(info.width, Math.round(rect.x + rect.w)));
	const y1 = Math.max(y0 + 1, Math.min(info.height, Math.round(rect.y + rect.h)));
	let soma = 0;
	let n = 0;
	for (let y = y0; y < y1; y++) {
		for (let x = x0; x < x1; x++) {
			const i = (y * info.width + x) * 4;
			soma += lumSrgb(data[i], data[i + 1], data[i + 2]);
			n++;
		}
	}
	return n > 0 ? soma / n : 0;
}

function bboxOcre(raw) {
	const { data, info } = raw;
	let x0 = Infinity;
	let y0 = Infinity;
	let x1 = -1;
	let y1 = -1;
	let count = 0;
	for (let y = 0; y < info.height; y++) {
		for (let x = 0; x < info.width; x++) {
			const i = (y * info.width + x) * 4;
			if (data[i] > 170 && data[i + 1] > 110 && data[i + 1] < 175 && data[i + 2] < 60) {
				count++;
				if (x < x0) x0 = x;
				if (x > x1) x1 = x;
				if (y < y0) y0 = y;
				if (y > y1) y1 = y;
			}
		}
	}
	return { x0, y0, x1, y1, count };
}

/**
 * Mede a largura efetiva perpendicular (integral de cobertura normalizada em px CSS) ao longo da
 * normal 2D exata da aresta projetada (p0 -> p1). Imune à quantização de grade de pixels em diagonais.
 */
function medirLarguraArestaPerpendicular(raw, p0, p1, dpr = 1, espEsperadaCss = 4.8) {
	const { data, info } = raw;
	const w = info.width;
	const h = info.height;
	const dx = p1[0] - p0[0];
	const dy = p1[1] - p0[1];
	const comp = Math.hypot(dx, dy);
	if (comp < 8) return null;
	const mx = (p0[0] + p1[0]) * 0.5;
	const my = (p0[1] + p1[1]) * 0.5;
	const nx = -dy / comp;
	const ny = dx / comp;
	const alcance = Math.max(4, Math.round((espEsperadaCss * 0.85 + 1.5) * dpr));
	const passo = 0.25;

	const amostraL = (fx, fy) => {
		const ix = Math.floor(fx);
		const iy = Math.floor(fy);
		if (ix < 0 || ix >= w - 1 || iy < 0 || iy >= h - 1) return null;
		const tx = fx - ix;
		const ty = fy - iy;
		const g = (x, y) => {
			const idx = (y * w + x) * 4;
			return lumSrgb(data[idx], data[idx + 1], data[idx + 2]);
		};
		const l00 = g(ix, iy);
		const l10 = g(ix + 1, iy);
		const l01 = g(ix, iy + 1);
		const l11 = g(ix + 1, iy + 1);
		return (l00 * (1 - tx) + l10 * tx) * (1 - ty) + (l01 * (1 - tx) + l11 * tx) * ty;
	};

	const lPos = amostraL(mx + nx * (alcance - 1), my + ny * (alcance - 1));
	const lNeg = amostraL(mx - nx * (alcance - 1), my - ny * (alcance - 1));
	if (lPos === null || lNeg === null || lPos < 140 || lNeg < 140) return null;

	let minL = 255;
	let sCenter = 0;
	const vals = [];
	for (let s = -alcance; s <= alcance; s += passo) {
		const l = amostraL(mx + nx * s, my + ny * s);
		if (l === null) return null;
		if (l < minL) {
			minL = l;
			sCenter = s;
		}
		vals.push({ s, l });
	}
	if (minL > 130) return null;
	const lLinha = Math.min(minL, 28);
	// Usa o fundo de cada lado em relação ao centro real do traço (sCenter) para evitar viés
	// quando a aresta separa duas superfícies de luminâncias distintas (ex.: quina com cunha).
	let integral = 0;
	for (const v of vals) {
		const lBgSide = v.s >= sCenter ? lPos : lNeg;
		const denom = Math.max(40, lBgSide - lLinha);
		const cob = Math.max(0, Math.min(1, (lBgSide - v.l) / denom));
		if (cob > 0.03) integral += cob * passo;
	}
	return Number((integral / dpr).toFixed(2));
}

/**
 * Mede cobertura ao longo de uma aresta 3D projetada (evita os 10% extremos de junção):
 * para cada passo ao longo da aresta, checa se existe pixel de contorno (L < 145) em ±3*dpr px normais.
 */
function medirCoberturaAresta(raw, p0, p1, dpr = 1) {
	const { data, info } = raw;
	const dx = p1[0] - p0[0];
	const dy = p1[1] - p0[1];
	const comp = Math.hypot(dx, dy);
	if (comp < 10) return 100;
	const nx = -dy / comp;
	const ny = dx / comp;
	const passos = Math.max(12, Math.round(comp * 0.8));
	const raio = Math.max(3, Math.round(3 * dpr));
	let cobertos = 0;
	let validos = 0;
	for (let i = 0; i <= passos; i++) {
		const f = 0.1 + (0.8 * i) / passos;
		const cx = p0[0] + dx * f;
		const cy = p0[1] + dy * f;
		if (cx < raio + 2 || cx >= info.width - raio - 2 || cy < raio + 2 || cy >= info.height - raio - 2) continue;
		validos++;
		let achou = false;
		for (let s = -raio; s <= raio; s++) {
			const px = Math.round(cx + nx * s);
			const py = Math.round(cy + ny * s);
			const idx = (py * info.width + px) * 4;
			if (lumSrgb(data[idx], data[idx + 1], data[idx + 2]) < 145) {
				achou = true;
				break;
			}
		}
		if (achou) cobertos++;
	}
	return validos > 0 ? Number(((cobertos / validos) * 100).toFixed(2)) : 100;
}

/**
 * Extrai mapa binário de arestas escuras (L < 120) excluindo miolo sólido da face preta do W:
 * um pixel pertence a uma aresta de contorno se for escuro (L < 120) e tiver pelo menos um
 * pixel claro/colorido (L > 125) em uma vizinhança de ±(6*dpr) px (mantém todas as linhas de ~5 px
 * e ignora o interior sólido do W preto).
 */
function extrairMapaArestasEscuras(raw, dpr = 1, roi) {
	const { data, info } = raw;
	const W = info.width;
	const H = info.height;
	const x0 = Math.max(0, Math.floor(roi.x));
	const y0 = Math.max(0, Math.floor(roi.y));
	const x1 = Math.min(W, Math.ceil(roi.x + roi.w));
	const y1 = Math.min(H, Math.ceil(roi.y + roi.h));
	const rw = Math.max(1, x1 - x0);
	const rh = Math.max(1, y1 - y0);
	const mapa = new Uint8Array(rw * rh);
	const r = Math.max(5, Math.round(5.5 * dpr));

	for (let y = y0; y < y1; y++) {
		for (let x = x0; x < x1; x++) {
			const i = (y * W + x) * 4;
			const l = lumSrgb(data[i], data[i + 1], data[i + 2]);
			if (l >= 120) continue;
			// Testa 8 direções a distância r para descartar miolo sólido preto do W
			let temClaro = false;
			const dirs = [
				[r, 0], [-r, 0], [0, r], [0, -r],
				[r, r], [-r, r], [r, -r], [-r, -r],
			];
			for (const [dx, dy] of dirs) {
				const nx = x + dx;
				const ny = y + dy;
				if (nx < 0 || nx >= W || ny < 0 || ny >= H) {
					temClaro = true;
					break;
				}
				const ni = (ny * W + nx) * 4;
				if (lumSrgb(data[ni], data[ni + 1], data[ni + 2]) > 125) {
					temClaro = true;
					break;
				}
			}
			if (temClaro) mapa[(y - y0) * rw + (x - x0)] = 1;
		}
	}
	return { mapa, x0, y0, rw, rh };
}

function dilatarMapa(mapa, rw, rh, raioPx) {
	const r = Math.max(1, Math.round(raioPx));
	const tmp = new Uint8Array(rw * rh);
	const out = new Uint8Array(rw * rh);
	for (let y = 0; y < rh; y++) {
		const row = y * rw;
		for (let x = 0; x < rw; x++) {
			if (!mapa[row + x]) continue;
			const xa = Math.max(0, x - r);
			const xb = Math.min(rw - 1, x + r);
			for (let xx = xa; xx <= xb; xx++) tmp[row + xx] = 1;
		}
	}
	for (let y = 0; y < rh; y++) {
		const row = y * rw;
		for (let x = 0; x < rw; x++) {
			if (!tmp[row + x]) continue;
			const ya = Math.max(0, y - r);
			const yb = Math.min(rh - 1, y + r);
			for (let yy = ya; yy <= yb; yy++) out[yy * rw + x] = 1;
		}
	}
	return out;
}

/**
 * Compara o mapa de arestas escuras do quadro k com o da splash (k=0), compensando o movimento/escala
 * do cubo via projeção determinística de dois pontos de referência do cubo, com dilatação de 2 px CSS.
 */
function medirContencaoArestas(mapaSplash, dilSplash, mapaK, dilK, cam0, camK, dpr) {
	const pA0 = projetarMundo(cam0, [-0.5, 0.5, -0.5]);
	const pB0 = projetarMundo(cam0, [0.5, -0.5, 0.5]);
	const pAK = projetarMundo(camK, [-0.5, 0.5, -0.5]);
	const pBK = projetarMundo(camK, [0.5, -0.5, 0.5]);
	if (!pA0 || !pB0 || !pAK || !pBK) return { kEmSplashPct: 100, splashEmKPct: 100 };
	const dist0 = Math.hypot(pB0[0] - pA0[0], pB0[1] - pA0[1]);
	const distK = Math.hypot(pBK[0] - pAK[0], pBK[1] - pAK[1]);
	const s = distK / Math.max(1, dist0);
	const c0x = 0.5 * (pA0[0] + pB0[0]);
	const c0y = 0.5 * (pA0[1] + pB0[1]);
	const cKx = 0.5 * (pAK[0] + pBK[0]);
	const cKy = 0.5 * (pAK[1] + pBK[1]);
	void dpr;

	// 1. Quadro k contido na splash dilatada em ±1 px CSS
	let totK = 0;
	let hitK = 0;
	for (let y = 0; y < mapaK.rh; y++) {
		for (let x = 0; x < mapaK.rw; x++) {
			if (!mapaK.mapa[y * mapaK.rw + x]) continue;
			totK++;
			const gx = mapaK.x0 + x;
			const gy = mapaK.y0 + y;
			const sx = Math.round(c0x + (gx - cKx) / s) - mapaSplash.x0;
			const sy = Math.round(c0y + (gy - cKy) / s) - mapaSplash.y0;
			if (sx >= 0 && sx < mapaSplash.rw && sy >= 0 && sy < mapaSplash.rh) {
				if (dilSplash[sy * mapaSplash.rw + sx]) hitK++;
			}
		}
	}

	// 2. Splash contida no quadro k dilatado em ±1 px CSS
	let totS = 0;
	let hitS = 0;
	for (let y = 0; y < mapaSplash.rh; y++) {
		for (let x = 0; x < mapaSplash.rw; x++) {
			if (!mapaSplash.mapa[y * mapaSplash.rw + x]) continue;
			totS++;
			const gx = mapaSplash.x0 + x;
			const gy = mapaSplash.y0 + y;
			const kx = Math.round(cKx + (gx - c0x) * s) - mapaK.x0;
			const ky = Math.round(cKy + (gy - c0y) * s) - mapaK.y0;
			if (kx >= 0 && kx < mapaK.rw && ky >= 0 && ky < mapaK.rh) {
				if (dilK[ky * mapaK.rw + kx]) hitS++;
			}
		}
	}

	return {
		kEmSplashPct: totK > 0 ? Number(((hitK / totK) * 100).toFixed(2)) : 100,
		splashEmKPct: totS > 0 ? Number(((hitS / totS) * 100).toFixed(2)) : 100,
		kForaSplashPx: totK - hitK,
		splashForaKPx: totS - hitS,
	};
}

/**
 * Mede o vão branco (em px físicos) no vértice interno em V do topo `(B, 0.5, B)` em 390×666 dpr 3:
 * caminha a partir do vértice projetado ao longo dos dois braços internos (`-X` em W e `-Z` em R)
 * até encontrar o primeiro pixel escuro do contorno (L < 195 em ±4 px perpendiculares).
 */
function medirGapVerticeVTopo(raw, cam, dpr = 3) {
	const { data, info } = raw;
	const W = info.width;
	const H = info.height;
	const pV = projetarMundo(cam, [BORDA_INTERNA, 0.5, BORDA_INTERNA]);
	const pW = projetarMundo(cam, [BORDA_INTERNA - 0.12, 0.5, BORDA_INTERNA]);
	const pR = projetarMundo(cam, [BORDA_INTERNA, 0.5, BORDA_INTERNA - 0.12]);
	if (!pV || !pW || !pR) return null;
	if (pV[0] < 10 || pV[0] >= W - 10 || pV[1] < 10 || pV[1] >= H - 10) return null;

	const medirBraco = (pFim) => {
		const dx = pFim[0] - pV[0];
		const dy = pFim[1] - pV[1];
		const comp = Math.hypot(dx, dy);
		if (comp < 15) return 0;
		const ux = dx / comp;
		const uy = dy / comp;
		const nx = -uy;
		const ny = ux;
		const maxBusca = Math.min(Math.round(comp * 0.6), Math.round(28 * dpr));
		const raioPerp = Math.max(2, Math.round(1.5 * dpr));
		for (let dist = 0; dist <= maxBusca; dist++) {
			const cx = pV[0] + ux * dist;
			const cy = pV[1] + uy * dist;
			for (let s = -raioPerp; s <= raioPerp; s++) {
				const px = Math.round(cx + nx * s);
				const py = Math.round(cy + ny * s);
				if (px < 0 || px >= W || py < 0 || py >= H) continue;
				const idx = (py * W + px) * 4;
				const l = lumSrgb(data[idx], data[idx + 1], data[idx + 2]);
				if (l < 195) return dist;
			}
		}
		return maxBusca;
	};

	const gapW = medirBraco(pW);
	const gapR = medirBraco(pR);
	return {
		verticePx: [Math.round(pV[0]), Math.round(pV[1])],
		gapBracoWPx: gapW,
		gapBracoRPx: gapR,
		gapTotalPx: gapW + gapR,
	};
}

function maxRgbAt(data, i) {
	return Math.max(data[i], data[i + 1], data[i + 2]);
}

function amostrarMaxRgbBilinear(raw, fx, fy) {
	const { data, info } = raw;
	const W = info.width;
	const H = info.height;
	const ix = Math.floor(fx);
	const iy = Math.floor(fy);
	if (ix < 0 || ix >= W - 1 || iy < 0 || iy >= H - 1) return 255;
	const tx = fx - ix;
	const ty = fy - iy;
	const g = (x, y) => maxRgbAt(data, (y * W + x) * 4);
	return (g(ix, iy) * (1 - tx) + g(ix + 1, iy) * tx) * (1 - ty) + (g(ix, iy + 1) * (1 - tx) + g(ix + 1, iy + 1) * tx) * ty;
}

function minMaxRgbNoDisco(raw, cx, cy, rPhys) {
	let m = amostrarMaxRgbBilinear(raw, cx, cy);
	const aneis = rPhys >= 1.5 ? [0.5 * rPhys, rPhys] : [rPhys];
	for (const r of aneis) {
		for (let a = 0; a < 8; a++) {
			const ang = (a * Math.PI) / 4;
			const v = amostrarMaxRgbBilinear(raw, cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
			if (v < m) m = v;
		}
	}
	return m;
}

function extrairMapaTracoPreto(raw, dpr, roi, limiarMaxRgb = 115) {
	const { data, info } = raw;
	const W = info.width;
	const H = info.height;
	const x0 = Math.max(0, Math.floor(roi.x));
	const y0 = Math.max(0, Math.floor(roi.y));
	const x1 = Math.min(W, Math.ceil(roi.x + roi.w));
	const y1 = Math.min(H, Math.ceil(roi.y + roi.h));
	const rw = Math.max(1, x1 - x0);
	const rh = Math.max(1, y1 - y0);
	const mapa = new Uint8Array(rw * rh);
	const r = Math.max(5, Math.round(5.5 * dpr));
	const dirs = [
		[r, 0], [-r, 0], [0, r], [0, -r],
		[r, r], [-r, r], [r, -r], [-r, -r],
	];
	for (let y = y0; y < y1; y++) {
		for (let x = x0; x < x1; x++) {
			const i = (y * W + x) * 4;
			if (maxRgbAt(data, i) >= limiarMaxRgb) continue;
			let temNaoPreto = false;
			for (const [dx, dy] of dirs) {
				const nx = x + dx;
				const ny = y + dy;
				if (nx < 0 || nx >= W || ny < 0 || ny >= H) {
					temNaoPreto = true;
					break;
				}
				if (maxRgbAt(data, (ny * W + nx) * 4) > 130) {
					temNaoPreto = true;
					break;
				}
			}
			if (temNaoPreto) mapa[(y - y0) * rw + (x - x0)] = 1;
		}
	}
	return { mapa, x0, y0, rw, rh };
}

function rotularComponentesConexas(mask, rw, rh, x0, y0) {
	const vis = new Uint8Array(rw * rh);
	const comps = [];
	const qx = new Int32Array(rw * rh);
	const qy = new Int32Array(rw * rh);
	for (let y = 0; y < rh; y++) {
		for (let x = 0; x < rw; x++) {
			const idx = y * rw + x;
			if (!mask[idx] || vis[idx]) continue;
			let head = 0;
			let tail = 0;
			qx[tail] = x;
			qy[tail] = y;
			tail++;
			vis[idx] = 1;
			let minX = x;
			let maxX = x;
			let minY = y;
			let maxY = y;
			while (head < tail) {
				const cx = qx[head];
				const cy = qy[head];
				head++;
				if (cx < minX) minX = cx;
				if (cx > maxX) maxX = cx;
				if (cy < minY) minY = cy;
				if (cy > maxY) maxY = cy;
				for (let dy = -1; dy <= 1; dy++) {
					for (let dx = -1; dx <= 1; dx++) {
						if (!dx && !dy) continue;
						const nx = cx + dx;
						const ny = cy + dy;
						if (nx < 0 || nx >= rw || ny < 0 || ny >= rh) continue;
						const ni = ny * rw + nx;
						if (mask[ni] && !vis[ni]) {
							vis[ni] = 1;
							qx[tail] = nx;
							qy[tail] = ny;
							tail++;
						}
					}
				}
			}
			comps.push({
				area: tail,
				x0: x0 + minX,
				y0: y0 + minY,
				x1: x0 + maxX,
				y1: y0 + maxY,
				cx: Math.round(x0 + (minX + maxX) / 2),
				cy: Math.round(y0 + (minY + maxY) / 2),
			});
		}
	}
	comps.sort((a, b) => b.area - a.area);
	return comps;
}

/**
 * Item 7 — Gate de vértices e curva do R com tolerância de 0,5 px CSS por componente conexa:
 * compara a linha preta da sala (`rawK`) com a da splash (`raw0`) em cada vértice e ao longo
 * de toda a curva do R, acusando pontinhas, tocos, sobras e rastros cinza/quebras na curva.
 */
function medirVerticesECurvaMeioPx(raw0, rawK, cam0, camK, dpr) {
	const W = raw0.info.width;
	const H = raw0.info.height;
	const pA0 = projetarMundo(cam0, [-0.5, 0.5, -0.5]);
	const pB0 = projetarMundo(cam0, [0.5, -0.5, 0.5]);
	const pAK = projetarMundo(camK, [-0.5, 0.5, -0.5]);
	const pBK = projetarMundo(camK, [0.5, -0.5, 0.5]);
	if (!pA0 || !pB0 || !pAK || !pBK) {
		return { compsExcesso: 0, compsFalta: 0, quebraCurvaRPx: 0, regioes: {} };
	}
	const dist0 = Math.hypot(pB0[0] - pA0[0], pB0[1] - pA0[1]);
	const distK = Math.hypot(pBK[0] - pAK[0], pBK[1] - pAK[1]);
	const s = distK / Math.max(1, dist0);
	const c0x = 0.5 * (pA0[0] + pB0[0]);
	const c0y = 0.5 * (pA0[1] + pB0[1]);
	const cKx = 0.5 * (pAK[0] + pBK[0]);
	const cKy = 0.5 * (pAK[1] + pBK[1]);

	const roi = {
		x: Math.round(W * 0.12),
		y: Math.round(H * 0.12),
		w: Math.round(W * 0.76),
		h: Math.round(H * 0.76),
	};
	const m0 = extrairMapaTracoPreto(raw0, dpr, roi, 95);
	const mK = extrairMapaTracoPreto(rawK, dpr, roi, 115);
	const rw = m0.rw;
	const rh = m0.rh;
	const rTol = 0.5 * dpr;

	const excesso = new Uint8Array(rw * rh);
	const falta = new Uint8Array(rw * rh);
	for (let y = 0; y < rh; y++) {
		for (let x = 0; x < rw; x++) {
			const idx = y * rw + x;
			const gx = m0.x0 + x;
			const gy = m0.y0 + y;
			if (mK.mapa[idx]) {
				const sx = c0x + (gx - cKx) / s;
				const sy = c0y + (gy - cKy) / s;
				if (minMaxRgbNoDisco(raw0, sx, sy, rTol) > 138) {
					excesso[idx] = 1;
				}
			}
			if (m0.mapa[idx]) {
				const kx = cKx + (gx - c0x) * s;
				const ky = cKy + (gy - c0y) * s;
				if (minMaxRgbNoDisco(rawK, kx, ky, rTol) > 130) {
					falta[idx] = 1;
				}
			}
		}
	}

	const areaMin = Math.max(2, Math.round(2 * dpr * dpr));
	const cExc = rotularComponentesConexas(excesso, rw, rh, m0.x0, m0.y0).filter((c) => c.area >= areaMin);
	const cFal = rotularComponentesConexas(falta, rw, rh, m0.x0, m0.y0).filter((c) => c.area >= areaMin);

	// Quebra ou rastro cinza ao longo da curva externa direita do R:
	// percorre a silhueta direita do bojo do R em x = 0,5 e detecta qualquer pixel onde a splash
	// é traço preto sólido (maxRGB < 55) mas a sala mostra cinza/quebra (maxRGB > 95) no mesmo ponto.
	let quebraCurvaRPx = 0;
	const pCurvaTop = projetarMundo(cam0, [0.5, 0.5, -0.16]);
	const pCurvaMid = projetarMundo(cam0, [0.5, 0.164, -0.5]);
	const pCurvaBot = projetarMundo(cam0, [0.5, -0.135, -0.235]);
	if (pCurvaTop && pCurvaMid && pCurvaBot) {
		const cx0 = Math.max(0, Math.floor(Math.min(pCurvaTop[0], pCurvaMid[0], pCurvaBot[0]) - 12 * dpr));
		const cx1 = Math.min(W - 1, Math.ceil(Math.max(pCurvaTop[0], pCurvaMid[0], pCurvaBot[0]) + 12 * dpr));
		const cy0 = Math.max(0, Math.floor(Math.min(pCurvaTop[1], pCurvaMid[1], pCurvaBot[1]) - 6 * dpr));
		const cy1 = Math.min(H - 1, Math.ceil(Math.max(pCurvaTop[1], pCurvaMid[1], pCurvaBot[1]) + 6 * dpr));
		for (let y = cy0; y <= cy1; y++) {
			for (let x = cx0; x <= cx1; x++) {
				const i0 = (y * W + x) * 4;
				if (maxRgbAt(raw0.data, i0) >= 55) continue;
				const kx = Math.round(cKx + (x - c0x) * s);
				const ky = Math.round(cKy + (y - c0y) * s);
				if (kx < 0 || kx >= W || ky < 0 || ky >= H) continue;
				const iK = (ky * W + kx) * 4;
				const vK = maxRgbAt(rawK.data, iK);
				// Detecta rastro cinza/quebra no interior sólido do traço da curva do R (splash < 55 em x-1, x, x+1)
				// ou falta no próprio centro do traço (> 95 com disco 0,45 px > 85)
				const interiorSplash =
					x > 0 && x < W - 1 &&
					maxRgbAt(raw0.data, (y * W + (x - 1)) * 4) < 55 &&
					maxRgbAt(raw0.data, (y * W + (x + 1)) * 4) < 55;
				if (vK > 95 && (interiorSplash || minMaxRgbNoDisco(rawK, cKx + (x - c0x) * s, cKy + (y - c0y) * s, 0.45 * dpr) > 85)) {
					quebraCurvaRPx++;
				}
			}
		}
	}

	// Classifica hits nos 6 pontos da imagem `pontinhas-r2-splash-vs-sala.png`
	const pontosRef = {
		pontinhaTopoTras: { pt: [-BORDA_INTERNA, 0.5, -0.5], rCss: 14 },
		tocoTopoDireita: { pts: [[0.5, 0.5, -0.5], [BORDA_INTERNA, 0.5, -BORDA_INTERNA]], rCss: 16 },
		sobraPeVerticalCentral: { pt: [BORDA_INTERNA, 0.5, BORDA_INTERNA], rCss: 14 },
		sobraOlhoR: { pts: [[0.5, 0.25, 0.28], [0.5, 0.08, 0.28], [0.388, 0.16, -0.10], [0.5, 0.18, -0.18]], rCss: 24 },
		pontaPernaR: { pts: [[0.5, -0.5, -0.5], [0.5, -0.5, -0.27], [0.5, -0.135, -0.235]], rCss: 26 },
	};
	const todos = [...cExc.map((c) => ({ ...c, tipo: 'exc' })), ...cFal.map((c) => ({ ...c, tipo: 'fal' }))];
	const regioes = {};
	for (const [nome, cfg] of Object.entries(pontosRef)) {
		const pts3d = cfg.pts ?? [cfg.pt];
		const proj = pts3d.map((p) => projetarMundo(camK, p)).filter(Boolean);
		const rPhys = cfg.rCss * dpr;
		const hits = todos.filter((c) =>
			proj.some((p) => Math.hypot(c.cx - p[0], c.cy - p[1]) <= rPhys),
		);
		regioes[nome] = {
			comps: hits.length,
			areaPx: hits.reduce((acc, c) => acc + c.area, 0),
		};
	}
	regioes.quebraCurvaR = { px: quebraCurvaRPx };

	return {
		compsExcesso: cExc.length,
		compsFalta: cFal.length,
		areaExcessoPx: cExc.reduce((acc, c) => acc + c.area, 0),
		areaFaltaPx: cFal.reduce((acc, c) => acc + c.area, 0),
		quebraCurvaRPx,
		topExcesso: cExc.slice(0, 6),
		topFalta: cFal.slice(0, 6),
		regioes,
	};
}

/**
 * Varre o interior recuado do topo branco único (em todas as 4 faixas + cantos, longe das bordas
 * pretas externas/internas) em busca de qualquer pixel escuro (< 150) ou cinza de selo (190..244).
 * Detecta instantaneamente linha extra W|R (#3), linha transversal z=0,16 (A) e riscos cinza (#5).
 */
function inspecionarMioloTopoBranco(raw, cam, dpr = 1) {
	const { data, info } = raw;
	const W = info.width;
	const H = info.height;
	const exp = cam.expansao;
	const sWR = 1 + exp;
	const xMin = -0.5 - exp;
	const xInMin = -BORDA_INTERNA - exp;
	const xInMax = BORDA_INTERNA;
	const xMax = 0.5;
	const zMin = -0.5 - exp;
	const zInMin = -BORDA_INTERNA - exp;
	const zInMax = BORDA_INTERNA;
	const zMax = 0.5;
	const xWEsq = 0.5 - 0.7775 * sWR;
	const xWDir = 0.5 - 0.2185 * sWR;

	// 4 faixas principais recuadas para ficar estritamente no branco (grade densa ~3 px)
	const m = 0.042;
	const faixas = [
		// Topo FE (x no meio de [-0,5-exp, -0,365-exp], z de -0,44-exp até +0,44)
		{ x0: xMin + m, x1: xInMin - m, z0: zMin + m, z1: zMax - m, nx: 5, nz: 80 },
		// Topo FD (z no meio de [-0,5-exp, -0,365-exp], x de -0,44-exp até +0,44)
		{ x0: xMin + m, x1: xMax - m, z0: zMin + m, z1: zInMin - m, nx: 80, nz: 5 },
		// Topo R + canto W|R (x no meio de [0,365, 0,5], z de -0,44-exp até +0,44) — cobre z=0,16 e z=0,365!
		{ x0: xInMax + m, x1: xMax - m, z0: zMin + m, z1: zMax - m, nx: 5, nz: 90 },
		// Topo W pilar direito (z no meio de [0,365, 0,5], x de xWDir+m até 0,46) — cobre x=0,365!
		{ x0: xWDir + m, x1: xMax - m, z0: zInMax + m, z1: zMax - m, nx: 30, nz: 5 },
		// Topo W pilar esquerdo (z no meio de [0,365, 0,5], x de xMin+m até xWEsq-m)
		{ x0: xMin + m, x1: xWEsq - m, z0: zInMax + m, z1: zMax - m, nx: 30, nz: 5 },
	];

	let escuros = 0;
	let cinzas = 0;
	let amostrados = 0;
	const margemPx = Math.round(4 * dpr);
	for (const f of faixas) {
		if (f.x1 <= f.x0 || f.z1 <= f.z0) continue;
		for (let ix = 0; ix < f.nx; ix++) {
			const fx = f.nx > 1 ? ix / (f.nx - 1) : 0.5;
			const x = f.x0 + (f.x1 - f.x0) * fx;
			for (let iz = 0; iz < f.nz; iz++) {
				const fz = f.nz > 1 ? iz / (f.nz - 1) : 0.5;
				const z = f.z0 + (f.z1 - f.z0) * fz;
				const p = projetarMundo(cam, [x, 0.5, z]);
				if (!p) continue;
				const px = Math.round(p[0]);
				const py = Math.round(p[1]);
				if (px < margemPx || px >= W - margemPx || py < margemPx || py >= H - margemPx) continue;
				amostrados++;
				const idx = (py * W + px) * 4;
				const l = lumSrgb(data[idx], data[idx + 1], data[idx + 2]);
				if (l < 150) escuros++;
				else if (l >= 185 && l < 242) cinzas++;
			}
		}
	}
	return { escuros, cinzas, amostrados };
}

/**
 * Conta transições de borda de sombra ao longo de 12 linhas horizontais sobre FD (longe de linhas pretas):
 * uma borda única por oclusor gera 1 transição monotônica; duas sombras cruzadas geram 2+ degraus distintos.
 */
function contarTransicoesSombraFD(raw, cam) {
	const { data, info } = raw;
	const zFD = -BORDA_INTERNA - cam.expansao;
	const xFE = -BORDA_INTERNA - cam.expansao;
	// 12 linhas horizontais sobre FD (8 superiores da cunha + 4 inferiores na faixa do vão diagonal da splash)
	// + 1 linha no vão da porta/piso interno (FE → piso) para capturar sombra dupla na transição splash→Quarto.
	const segmentos = [
		{ nome: 'FD_0.42', a: [-0.36, 0.42, zFD], b: [-0.195, 0.42, zFD], multiTrecho: false },
		{ nome: 'FD_0.37', a: [-0.36, 0.37, zFD], b: [-0.195, 0.37, zFD], multiTrecho: false },
		{ nome: 'FD_0.32', a: [-0.36, 0.32, zFD], b: [-0.195, 0.32, zFD], multiTrecho: false },
		{ nome: 'FD_0.26', a: [-0.36, 0.26, zFD], b: [-0.195, 0.26, zFD], multiTrecho: false },
		{ nome: 'FD_0.20', a: [-0.36, 0.20, zFD], b: [-0.195, 0.20, zFD], multiTrecho: false },
		{ nome: 'FD_0.14', a: [-0.36, 0.14, zFD], b: [-0.195, 0.14, zFD], multiTrecho: false },
		{ nome: 'FD_0.08', a: [-0.36, 0.08, zFD], b: [-0.195, 0.08, zFD], multiTrecho: false },
		{ nome: 'FD_0.00', a: [-0.36, 0.00, zFD], b: [-0.195, 0.00, zFD], multiTrecho: false },
		{ nome: 'FD_-0.22', a: [-0.30, -0.22, zFD], b: [0.06, -0.22, zFD], multiTrecho: false },
		{ nome: 'FD_-0.26', a: [-0.30, -0.26, zFD], b: [0.06, -0.26, zFD], multiTrecho: false },
		{ nome: 'FD_-0.30', a: [-0.30, -0.30, zFD], b: [0.06, -0.30, zFD], multiTrecho: false },
		{ nome: 'FD_-0.34', a: [-0.30, -0.34, zFD], b: [0.06, -0.34, zFD], multiTrecho: false },
		{ nome: 'FE_Piso_Porta', a: [xFE, -0.30, 0.22], b: [-0.16, -0.50, 0.42], multiTrecho: true },
	];
	const contarEmTrecho = (lums) => {
		const lumsLimpas = lums.slice(2, Math.max(2, lums.length - 3));
		if (lumsLimpas.length < 14) return 0;
		const sm = lumsLimpas.map((_, idx) => {
			const a = lumsLimpas[Math.max(0, idx - 1)];
			const b = lumsLimpas[idx];
			const c = lumsLimpas[Math.min(lumsLimpas.length - 1, idx + 1)];
			return (a + b + c) / 3;
		});
		// Detecta bordas distintas de sombra (degrau >= 4,0 sRGB com |inclinação| > 1,8 sRGB/px,
		// separado por platô >= 2 px onde |inclinação| <= 1,8 — ignora o gradiente ambiente suave da parede).
		let transicoes = 0;
		let emDegrau = false;
		let ganhoAtual = 0;
		let sinalAtual = 0;
		let plato = 0;
		for (let idx = 1; idx < sm.length; idx++) {
			const d = sm[idx] - sm[idx - 1];
			if (Math.abs(d) > 1.8) {
				const s = d > 0 ? 1 : -1;
				if (!emDegrau) {
					emDegrau = true;
					sinalAtual = s;
					ganhoAtual = Math.abs(d);
				} else if (s === sinalAtual) {
					ganhoAtual += Math.abs(d);
				} else {
					if (ganhoAtual >= 4.0) transicoes++;
					sinalAtual = s;
					ganhoAtual = Math.abs(d);
				}
				plato = 0;
			} else if (emDegrau) {
				plato++;
				if (plato >= 2) {
					if (ganhoAtual >= 4.0) transicoes++;
					emDegrau = false;
					ganhoAtual = 0;
					sinalAtual = 0;
				}
			}
		}
		if (emDegrau && ganhoAtual >= 4.0) transicoes++;
		return transicoes;
	};

	let maxTransicoes = 0;
	const detalhes = [];
	for (const seg of segmentos) {
		const p0 = projetarMundo(cam, seg.a);
		const p1 = projetarMundo(cam, seg.b);
		if (!p0 || !p1) continue;
		const distPx = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
		// Exatamente ~1 amostra por pixel ao longo da linha (evita pixels duplicados quebrando a derivada)
		const nPts = Math.max(20, Math.round(distPx));
		let transicoes = 0;
		if (seg.multiTrecho) {
			let trecho = [];
			for (let k = 0; k <= nPts; k++) {
				const f = k / nPts;
				const px = Math.round(p0[0] + (p1[0] - p0[0]) * f);
				const py = Math.round(p0[1] + (p1[1] - p0[1]) * f);
				if (px < 1 || px >= info.width - 1 || py < 1 || py >= info.height - 1) continue;
				const i = (py * info.width + px) * 4;
				const l = lumSrgb(data[i], data[i + 1], data[i + 2]);
				const ehOcreR = data[i] > 165 && data[i + 2] < 75 && data[i] - data[i + 2] > 100;
				if (l >= 80 && !ehOcreR) {
					trecho.push(l);
				} else {
					if (trecho.length >= 16) transicoes = Math.max(transicoes, contarEmTrecho(trecho));
					trecho = [];
				}
			}
			if (trecho.length >= 16) transicoes = Math.max(transicoes, contarEmTrecho(trecho));
		} else {
			const lums = [];
			let saiuDaQuina = false;
			for (let k = 0; k <= nPts; k++) {
				const f = k / nPts;
				const px = Math.round(p0[0] + (p1[0] - p0[0]) * f);
				const py = Math.round(p0[1] + (p1[1] - p0[1]) * f);
				if (px < 1 || px >= info.width - 1 || py < 1 || py >= info.height - 1) continue;
				const i = (py * info.width + px) * 4;
				const l = lumSrgb(data[i], data[i + 1], data[i + 2]);
				const ehOcreR = data[i] > 165 && data[i + 2] < 75 && data[i] - data[i + 2] > 100;
				if (!saiuDaQuina) {
					if (l >= 80 && !ehOcreR) {
						saiuDaQuina = true;
						lums.push(l);
					}
					continue;
				}
				if (l < 75 || ehOcreR) break;
				lums.push(l);
			}
			transicoes = contarEmTrecho(lums);
		}
		if (transicoes > maxTransicoes) maxTransicoes = transicoes;
		detalhes.push({ nome: seg.nome, transicoes });
	}
	return { maxTransicoes, linhasAmostradas: detalhes.length, detalhes };
}

/**
 * 12 arestas limpas entre superfícies claras para checagem de uniformidade de espessura
 * (diferença <= 0,5 px no mesmo quadro, <= 0,3 px entre quadros vizinhos) e cobertura >= 98%.
 */
const ARESTAS_12 = [
	{ nome: 'Topo_FE_Ext', a: [-0.5, 0.5, -0.45], b: [-0.5, 0.5, 0.45] },
	{ nome: 'Topo_FE_Int', a: [-0.365, 0.5, -0.32], b: [-0.365, 0.5, 0.32] },
	{ nome: 'Topo_FD_Ext', a: [-0.45, 0.5, -0.5], b: [0.45, 0.5, -0.5] },
	{ nome: 'Topo_FD_Int', a: [-0.32, 0.5, -0.365], b: [0.32, 0.5, -0.365] },
	{ nome: 'Topo_R_Ext', a: [0.5, 0.5, -0.18], b: [0.5, 0.5, -0.44] },
	{ nome: 'Topo_R_Int', a: [0.365, 0.5, 0.12], b: [0.365, 0.5, 0.34] },
	{ nome: 'Quina_Fundo_Vert', a: [-0.365, 0.08, -0.365], b: [-0.365, 0.46, -0.365] },
	{ nome: 'Janela_Topo', a: [-0.15, 0.325, -0.365], b: [0.06, 0.325, -0.365] },
	{ nome: 'Janela_Esq', a: [-0.19, 0.08, -0.365], b: [-0.19, 0.30, -0.365] },
	{ nome: 'Porta_Topo', a: [-0.365, 0.175, -0.08], b: [-0.365, 0.175, 0.13] },
	{ nome: 'Porta_Esq', a: [-0.365, -0.22, -0.105], b: [-0.365, 0.14, -0.105] },
	{ nome: 'W_Topo_Dir', a: [0.29, 0.5, 0.365], b: [0.36, 0.5, 0.365] },
];

/**
 * Pontos 3D que acompanham as 6 regiões pedidas no briefing para o teste de relógio travado na home (`Δ²L <= 8 sRGB`).
 */
const PONTOS_6_REGIOES = {
	topo: [0.365, 0.5, 0.432],
	peR: [0.5, -0.34, 0.36],
	quinaFrente: [0.46, 0.05, 0.46],
	quinaFundo: [-0.30, 0.22, -0.365],
	pisoDentro: [-0.20, -0.5, -0.20],
	pisoFora: [0.72, -0.5, -0.15],
};

function caixaRegiaoProjetada(cam, pt3d, raioCss, W, H) {
	const p = projetarMundo(cam, pt3d);
	if (!p) return null;
	const r = Math.round(raioCss * cam.dpr);
	if (p[0] < r + 4 || p[0] >= W - r - 4 || p[1] < r + 4 || p[1] >= H - r - 4) return null;
	return { x: p[0] - r, y: p[1] - r, w: 2 * r, h: 2 * r };
}

async function rodarSuiteNaUrl(browser, urlBase, tag, workDir, opts = {}) {
	const tagDir = path.join(workDir, tag);
	fs.mkdirSync(tagDir, { recursive: true });
	const coletarVisuais = Boolean(opts.coletarVisuais);
	const medirCpu4x = Boolean(opts.medirCpu4x);
	const capturarClock3Vps = Boolean(opts.capturarClock3Vps);
	const incluir390Detalhado = Boolean(opts.incluir390Detalhado);
	const modoRapido15 = Boolean(opts.modoRapido15);

	const res = {
		tag,
		urlBase,
		emendaT0: {},
		clockHome: {},
		metricas60Hz: {},
		metricas390: null,
		pontosCorte: {},
		performance: {},
		poseFinalParada: {},
		checks: {},
	};

	// --- A. Emenda t=0 nos 3 tamanhos + 91 quadros fixos em 1440x900 (+ 16 quadros em 390x844 dpr 3) ---
	const vpsT0 = capturarClock3Vps ? VIEWPORTS : incluir390Detalhado ? [VIEWPORTS[0], VIEWPORTS[2]] : [VIEWPORTS[0]];
	for (const vp of vpsT0) {
		const vpDir = path.join(tagDir, vp.id);
		fs.mkdirSync(vpDir, { recursive: true });
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();

		// Último quadro da splash (debug=t4 com splash-ativa + quarto-ativo = mesmo gutter da home real)
		await page.goto(`${urlBase}/?debug=t4`, { waitUntil: 'load' });
		await page.waitForFunction(() => Boolean(window.__wrT4Bench), undefined, { timeout: 20000 });
		await page.evaluate(() => {
			document.documentElement.classList.add('splash-ativa', 'quarto-ativo');
			document.querySelectorAll('aside').forEach((e) => (e.style.display = 'none'));
			window.dispatchEvent(new Event('resize'));
		});
		await aguardar2Raf(page);
		await aguardar2Raf(page);
		await page.evaluate(() => window.__wrT4Bench.seek(2.6));
		await aguardar2Raf(page);
		const spPath = path.join(vpDir, 'splash_260.png');
		const spBuf = await page.screenshot({ path: spPath });

		// Quarto t=0
		await page.goto(`${urlBase}/?quarto&t=0`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
		await aguardar2Raf(page);
		const dimsCanvas = await page.evaluate(() => {
			const c = document.querySelector('[data-palco]');
			return { w: c?.clientWidth ?? 0, h: c?.clientHeight ?? 0 };
		});
		if (dimsCanvas.w < vp.width * 0.9 || dimsCanvas.h < vp.height * 0.9) {
			throw new Error(`Canvas [data-palco] colapsado em ${tag} (${vp.id}): ${dimsCanvas.w}x${dimsCanvas.h} (esperado ${vp.width}x${vp.height})`);
		}
		const q0Path = path.join(vpDir, 'f_00.png');
		const q0Buf = await page.screenshot({ path: q0Path });

		const rSp = await decodificarRaw(spBuf);
		const rQ0 = await decodificarRaw(q0Buf);
		const bSp = bboxOcre(rSp);
		const bQ0 = bboxOcre(rQ0);
		const diffSpQ0 = pixelmatch(rSp.data, rQ0.data, null, rSp.info.width, rSp.info.height, { threshold: LIMIAR_PIXELMATCH });
		const diffSpQ0Strict = pixelmatch(rSp.data, rQ0.data, null, rSp.info.width, rSp.info.height, { threshold: 0.05 });
		const diffPct = Number(((diffSpQ0 / (rSp.info.width * rSp.info.height)) * 100).toFixed(4));
		res.emendaT0[vp.id] = {
			diffPx: diffSpQ0,
			diffPct,
			diffPxTh005: diffSpQ0Strict,
			deslocamentoXPx: Number(((bQ0.x0 - bSp.x0) / vp.dpr).toFixed(2)),
			passou: diffPct <= LIMIARES_Q24.emendaT0DiffPct && Math.abs((bQ0.x0 - bSp.x0) / vp.dpr) <= LIMIARES_Q24.deslocamentoEmendaSplashPx,
		};

		if (vp.id === '1440x900-dpr1') {
			const progsAntes = await page.evaluate(() => window.__wrQuarto.obterEstado().infoMemoria.programs);
			const maxK = modoRapido15 ? 25 : 90;
			for (let k = 1; k <= maxK; k++) {
				const t = k / 60;
				await page.evaluate((tSeg) => {
					window.__wrQuarto.seek(tSeg);
				}, t);
				await aguardar2Raf(page);
				await page.screenshot({ path: path.join(vpDir, `f_${String(k).padStart(2, '0')}.png`) });
			}
			if (!modoRapido15) {
				await page.evaluate(() => window.__wrQuarto.seek(1.75));
				await aguardar2Raf(page);
				await page.screenshot({ path: path.join(vpDir, 'f_final.png') });
			}
			const progsDepois = await page.evaluate(() => window.__wrQuarto.obterEstado().infoMemoria.programs);

			// Benchmark limpo de custo por quadro (sem screenshot intercalado): aquece 15 quadros,
			// depois mede 5 passadas × 90 quadros e toma a mediana (imune a jitter de clock da GPU)
			const perfBench = await page.evaluate((nQuadros) => {
				for (let w = 0; w < 15; w++) {
					window.__wrQuarto.seek((w / 15) * 1.5);
					window.__wrQuarto.finalizarGpu();
				}
				const passMedias = [];
				const todos = [];
				for (let pass = 0; pass < 5; pass++) {
					let soma = 0;
					for (let k = 1; k <= nQuadros; k++) {
						const t0 = performance.now();
						window.__wrQuarto.seek(k / 60);
						window.__wrQuarto.finalizarGpu();
						const dt = performance.now() - t0;
						soma += dt;
						todos.push(dt);
					}
					passMedias.push(soma / nQuadros);
				}
				passMedias.sort((a, b) => a - b);
				todos.sort((a, b) => a - b);
				return {
					mediaMs: passMedias[2],
					p95Ms: todos[Math.floor(todos.length * 0.95)],
				};
			}, maxK);

			res.performance.compilacoesNaDescida = Math.max(0, progsDepois - progsAntes);
			res.performance.quadroMedioMs = Number(perfBench.mediaMs.toFixed(2));
			res.performance.quadroP95Ms = Number(perfBench.p95Ms.toFixed(2));

			const medirPar = async (tA, tB, roi = null) => {
				await page.evaluate((t) => window.__wrQuarto.seek(t), tA);
				await aguardar2Raf(page);
				const bufA = await page.screenshot();
				await page.evaluate((t) => window.__wrQuarto.seek(t), tB);
				await aguardar2Raf(page);
				const bufB = await page.screenshot();
				if (roi) {
					const a = (await sharp(bufA).extract(roi).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
					const b = (await sharp(bufB).extract(roi).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
					return pixelmatch(a, b, null, roi.width, roi.height, { threshold: 0.05 });
				}
				const a = (await decodificarRaw(bufA)).data;
				const b = (await decodificarRaw(bufB)).data;
				return pixelmatch(a, b, null, 1440, 900, { threshold: 0.02 });
			};
			res.pontosCorte.selosAtivos_017_019_px = await medirPar(0.017, 0.019);

			if (!modoRapido15) {
				// 1) Máscara do R sondada em TODOS os quadros entre 0,80 e 1,00 s (passos de 0,005 s + 0,839/0,840)
				const temposMascara = [];
				for (let ms = 800; ms <= 1000; ms += 5) temposMascara.push(ms / 1000);
				if (!temposMascara.includes(0.839)) temposMascara.push(0.839);
				temposMascara.sort((a, b) => a - b);
				const rawsMasc = [];
				for (const tm of temposMascara) {
					await page.evaluate((t) => window.__wrQuarto.seek(t), tm);
					await aguardar2Raf(page);
					rawsMasc.push({ t: tm, raw: (await decodificarRaw(await page.screenshot())).data });
				}
				const diffsMasc = [];
				for (let i = 1; i < rawsMasc.length; i++) {
					const dt = rawsMasc[i].t - rawsMasc[i - 1].t;
					const px = pixelmatch(rawsMasc[i - 1].raw, rawsMasc[i].raw, null, 1440, 900, { threshold: 0.05 });
					diffsMasc.push({
						tA: rawsMasc[i - 1].t,
						tB: rawsMasc[i].t,
						dt: Number(dt.toFixed(4)),
						px,
						taxaPor5ms: px * (0.005 / Math.max(0.001, dt)),
					});
				}
				let maxExcedenteMascPx = 0;
				let piorSaltoMasc = null;
				for (let i = 0; i < diffsMasc.length; i++) {
					const cur = diffsMasc[i];
					const viz = [];
					if (i > 0) viz.push(diffsMasc[i - 1].taxaPor5ms);
					if (i + 1 < diffsMasc.length) viz.push(diffsMasc[i + 1].taxaPor5ms);
					const baseViz = viz.length > 0 ? Math.min(...viz) * (cur.dt / 0.005) : 0;
					const exc = Math.max(0, Math.round(cur.px - baseViz));
					if (exc > maxExcedenteMascPx) {
						maxExcedenteMascPx = exc;
						piorSaltoMasc = `${cur.tA.toFixed(3)}->${cur.tB.toFixed(3)}`;
					}
				}
				res.pontosCorte.mascaraR_080_090_px = maxExcedenteMascPx;
				res.pontosCorte.mascaraR_080_090_pct = Number(((maxExcedenteMascPx / (1440 * 900)) * 100).toFixed(4));
				res.pontosCorte.mascaraR_080_090_pior = piorSaltoMasc;

				// 2) Sonda do HLR em /?quarto&t=0 (0,006..0,016 s, 0,017..0,033 s, + construcao em 0,051 e 0,120 s):
				//    verifica saída limpa de contorno (<= 0,016 s), presença suave de construcao (+0,051 s, 0 px em 0,120 s)
				//    e ausência de construcao clareando/cortando o contorno preto do Line2.
				let maxHlrGhostPx = 0;
				const hlrDetalhes = {};
				const hlrJanela006a016 = {};
				for (const tHlr of [0.006, 0.009, 0.012, 0.015, 0.016, 0.017, 0.025, 0.033]) {
					await page.evaluate((t) => {
						const pCont = document.querySelector('[data-hlr-camada="contorno"]');
						if (pCont) pCont.style.visibility = '';
						const pConst = document.querySelector('[data-hlr-camada="construcao"]');
						if (pConst) pConst.style.visibility = '';
						const s = document.querySelector('[data-quarto-hlr], [data-splash-linhas]');
						if (s) s.style.visibility = '';
						window.__wrQuarto.seek(t);
					}, tHlr);
					await aguardar2Raf(page);
					const comHlr = (await decodificarRaw(await page.screenshot())).data;
					await page.evaluate(() => {
						const pCont = document.querySelector('[data-hlr-camada="contorno"]');
						if (pCont) pCont.style.visibility = 'hidden';
					});
					await aguardar2Raf(page);
					const semHlr = (await decodificarRaw(await page.screenshot())).data;
					await page.evaluate(() => {
						const pCont = document.querySelector('[data-hlr-camada="contorno"]');
						if (pCont) pCont.style.visibility = '';
					});
					const diffPx = pixelmatch(comHlr, semHlr, null, 1440, 900, { threshold: 0.05 });
					const chave = `t${Math.round(tHlr * 1000)}ms`;
					if (tHlr >= 0.017) {
						hlrDetalhes[chave] = diffPx;
						if (diffPx > maxHlrGhostPx) maxHlrGhostPx = diffPx;
					} else {
						hlrJanela006a016[chave] = diffPx;
					}
				}
				// Sonda construcao em 0,033 s (não pode cortar linha preta), 0,051 s (presente) e 0,120 s (encerrada)
				const sondarConstrucao = async (tSeg) => {
					await page.evaluate((t) => {
						const pConst = document.querySelector('[data-hlr-camada="construcao"]');
						if (pConst) pConst.style.visibility = '';
						window.__wrQuarto.seek(t);
					}, tSeg);
					await aguardar2Raf(page);
					const comC = await decodificarRaw(await page.screenshot());
					await page.evaluate(() => {
						const pConst = document.querySelector('[data-hlr-camada="construcao"]');
						if (pConst) pConst.style.visibility = 'hidden';
					});
					await aguardar2Raf(page);
					const semC = await decodificarRaw(await page.screenshot());
					await page.evaluate(() => {
						const pConst = document.querySelector('[data-hlr-camada="construcao"]');
						if (pConst) pConst.style.visibility = '';
					});
					let diffTotal = 0;
					let sobrePreto = 0;
					for (let i = 0; i < comC.data.length; i += 4) {
						const d = Math.max(
							Math.abs(comC.data[i] - semC.data[i]),
							Math.abs(comC.data[i + 1] - semC.data[i + 1]),
							Math.abs(comC.data[i + 2] - semC.data[i + 2]),
						);
						if (d > 6) {
							diffTotal++;
							if (maxRgbAt(semC.data, i) < 70 && maxRgbAt(comC.data, i) > maxRgbAt(semC.data, i) + 12) {
								sobrePreto++;
							}
						}
					}
					return { diffTotal, sobrePreto };
				};
				const c033 = await sondarConstrucao(0.033);
				const c051 = await sondarConstrucao(0.051);
				const c120 = await sondarConstrucao(0.12);
				res.pontosCorte.hlrVsLine2_017_034_px = maxHlrGhostPx;
				res.pontosCorte.hlrVsLine2_detalhes = hlrDetalhes;
				res.pontosCorte.hlrContorno006a016 = hlrJanela006a016;
				res.pontosCorte.hlrConstrucao = {
					t33ms: c033,
					t51ms: c051,
					t120ms: c120,
				};

				// Coleta estado de contato, passaporte e bboxes das vitrines em TODOS os quadros da subida (k=58..88 -> 0,967..1,467 s)
				const contatoSubida = {};
				for (let kv = 58; kv <= 88; kv++) {
					await page.evaluate((t) => window.__wrQuarto.seek(t), kv / 60);
					await aguardar2Raf(page);
					contatoSubida[kv] = await page.evaluate(() => {
						const c = window.__wrVitrines?.medirContatoAtual?.();
						const ch = window.__wrVitrines?.medirChegada?.();
						const pass = window.__wrVitrines?.medirPassaporteAtual?.() ?? null;
						return {
							obras: c?.obras ?? [],
							bboxes: Object.fromEntries((ch?.obras ?? []).map((o) => [o.id, o.bboxTela])),
							bboxesVidro: Object.fromEntries((ch?.obras ?? []).map((o) => [o.id, o.bboxVidroTela])),
							passaporte: pass,
						};
					});
				}
				fs.writeFileSync(path.join(vpDir, 'contato_subida.json'), JSON.stringify(contatoSubida));

				// Captura &vazio em TODOS os quadros da subida das Vitrines (k=58..88) para isolar 100% pixels de Vitrines
				const pageVazio = await ctx.newPage();
				await pageVazio.goto(`${urlBase}/?quarto&vazio&t=0`, { waitUntil: 'load' });
				await pageVazio.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
				for (let kv = 58; kv <= 88; kv++) {
					await pageVazio.evaluate((t) => window.__wrQuarto.seek(t), kv / 60);
					await aguardar2Raf(pageVazio);
					await pageVazio.screenshot({ path: path.join(vpDir, `vazio_${String(kv).padStart(2, '0')}.png`) });
				}
				await pageVazio.close();

				// Pose final parada vs t=1,75
				const pageStop = await ctx.newPage();
				await pageStop.goto(`${urlBase}/?quarto`, { waitUntil: 'load' });
				await pageStop.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
				await aguardar2Raf(pageStop);
				const bufStop = await pageStop.screenshot({ path: path.join(vpDir, 'parada.png') });
				const rStop = await decodificarRaw(bufStop);
				const rFin = await decodificarRaw(path.join(vpDir, 'f_final.png'));
				const diffStop = pixelmatch(rFin.data, rStop.data, null, rFin.info.width, rFin.info.height, { threshold: 0.05 });
				res.poseFinalParada[vp.id] = {
					diffPx: diffStop,
					diffPct: Number(((diffStop / (rFin.info.width * rFin.info.height)) * 100).toFixed(4)),
				};
				await pageStop.close();

				if (coletarVisuais) {
					const pageTopo = await ctx.newPage();
					await pageTopo.goto(`${urlBase}/?quarto&vazio&t=0`, { waitUntil: 'load' });
					await pageTopo.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
					await pageTopo.evaluate(() => window.__wrQuarto.definirModoCamera('topo'));
					await aguardar2Raf(pageTopo);
					for (const tk of ['0.60', '0.90', '1.30']) {
						await pageTopo.evaluate((t) => window.__wrQuarto.seek(t), Number(tk));
						await aguardar2Raf(pageTopo);
						await pageTopo.screenshot({ path: path.join(vpDir, `topo_${tk}.png`) });
					}
					await pageTopo.close();
				}
			}
		} else if (vp.id === '1920x1080-dpr1.25' && !modoRapido15) {
			// Primeiros quadros em 1920×1080 dpr 1,25 para o gate Item 7 (vértices e curva a 0,5 px)
			for (let k = 1; k <= 5; k++) {
				await page.evaluate((t) => window.__wrQuarto.seek(t), k / 60);
				await aguardar2Raf(page);
				await page.screenshot({ path: path.join(vpDir, `f_${String(k).padStart(2, '0')}.png`) });
			}
		} else if (vp.id === '390x844-dpr3' && incluir390Detalhado) {
			// 26 quadros (k=1..25, t=0..0,417 s) em 390x844 dpr 3 para checagens de arestas, topo, espessura e piso ao sol
			for (let k = 1; k <= 25; k++) {
				await page.evaluate((t) => window.__wrQuarto.seek(t), k / 60);
				await aguardar2Raf(page);
				await page.screenshot({ path: path.join(vpDir, `f_${String(k).padStart(2, '0')}.png`) });
			}
		}

		await ctx.close();
	}

	// --- A2. Sonda do vértice interno em V do topo em 390×666 dpr 3 (t = 0,88..0,92 s) + quadros iniciais Item 7 ---
	if (!modoRapido15) {
		const vpV = VIEWPORT_IPHONE13;
		const dirV = path.join(tagDir, vpV.id);
		fs.mkdirSync(dirV, { recursive: true });
		const ctxV = await browser.newContext({
			viewport: { width: vpV.width, height: vpV.height },
			deviceScaleFactor: vpV.dpr,
			isMobile: vpV.isMobile,
			hasTouch: vpV.hasTouch,
		});
		const pageV = await ctxV.newPage();
		await pageV.goto(`${urlBase}/?quarto&t=0`, { waitUntil: 'load' });
		await pageV.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
		await aguardar2Raf(pageV);
		await pageV.screenshot({ path: path.join(dirV, 'f_00.png') });
		for (let k = 1; k <= 5; k++) {
			await pageV.evaluate((t) => window.__wrQuarto.seek(t), k / 60);
			await aguardar2Raf(pageV);
			await pageV.screenshot({ path: path.join(dirV, `f_${String(k).padStart(2, '0')}.png`) });
		}
		let maxGapVPx = 0;
		const gapsV = {};
		for (const tV of [0.885, 0.901, 0.915]) {
			await pageV.evaluate((t) => window.__wrQuarto.seek(t), tV);
			await aguardar2Raf(pageV);
			const bufV = await pageV.screenshot();
			const rawV = await decodificarRaw(bufV);
			const camV = avaliarCamera(tV, vpV.width, vpV.height, vpV.dpr);
			const m = medirGapVerticeVTopo(rawV, camV, vpV.dpr);
			gapsV[`t${Math.round(tV * 1000)}ms`] = m;
			if (m && m.gapTotalPx > maxGapVPx) maxGapVPx = m.gapTotalPx;
		}
		res.pontosCorte.gapVerticeV390x666Px = maxGapVPx;
		res.pontosCorte.gapVerticeV390x666Detalhes = gapsV;
		await ctxV.close();
	}

	// --- A3. Item 0: Auditoria de peças sem apoio / Passaporte flutuando nas 4 Vitrines (1440×900, 390×844, 390×666) ---
	if (!modoRapido15) {
		const vpsSubida = capturarClock3Vps ? [VIEWPORTS[0], VIEWPORTS[2], VIEWPORT_IPHONE13] : [VIEWPORTS[0]];
		let maxPecaSemApoioPx = 0;
		let piorPecaSemApoio = null;
		let totalViolacoesPassaporte = 0;
		let piorViolacaoPassaporte = null;
		let maxCompsSoltos = 0;
		const subidaPorVp = {};

		for (const vpS of vpsSubida) {
			const dirS = path.join(tagDir, vpS.id);
			fs.mkdirSync(dirS, { recursive: true });
			let contatoS = null;
			let lerQuadros = null;
			if (vpS.id === '1440x900-dpr1' && fs.existsSync(path.join(dirS, 'contato_subida.json'))) {
				contatoS = JSON.parse(fs.readFileSync(path.join(dirS, 'contato_subida.json'), 'utf8'));
				lerQuadros = async (kv) => ({
					rc: await decodificarRaw(path.join(dirS, `f_${String(kv).padStart(2, '0')}.png`)),
					rv: await decodificarRaw(path.join(dirS, `vazio_${String(kv).padStart(2, '0')}.png`)),
				});
			} else {
				const ctxS = await browser.newContext({
					viewport: { width: vpS.width, height: vpS.height },
					deviceScaleFactor: vpS.dpr,
					isMobile: vpS.isMobile,
					hasTouch: vpS.hasTouch,
				});
				const pageC = await ctxS.newPage();
				const pageV = await ctxS.newPage();
				await pageC.goto(`${urlBase}/?quarto&t=0`, { waitUntil: 'load' });
				await pageC.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
				await pageV.goto(`${urlBase}/?quarto&vazio&t=0`, { waitUntil: 'load' });
				await pageV.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 20000 });
				contatoS = {};
				const cacheC = {};
				const cacheV = {};
				// Amostra todos os quadros da subida das 4 Vitrines (k=58..88)
				for (let kv = 58; kv <= 88; kv++) {
					await pageC.evaluate((t) => window.__wrQuarto.seek(t), kv / 60);
					await aguardar2Raf(pageC);
					contatoS[kv] = await pageC.evaluate(() => {
						const c = window.__wrVitrines?.medirContatoAtual?.();
						const ch = window.__wrVitrines?.medirChegada?.();
						const pass = window.__wrVitrines?.medirPassaporteAtual?.() ?? null;
						return {
							obras: c?.obras ?? [],
							bboxes: Object.fromEntries((ch?.obras ?? []).map((o) => [o.id, o.bboxTela])),
							bboxesVidro: Object.fromEntries((ch?.obras ?? []).map((o) => [o.id, o.bboxVidroTela])),
							passaporte: pass,
						};
					});
					cacheC[kv] = await pageC.screenshot();
					await pageV.evaluate((t) => window.__wrQuarto.seek(t), kv / 60);
					await aguardar2Raf(pageV);
					cacheV[kv] = await pageV.screenshot();
				}
				await ctxS.close();
				lerQuadros = async (kv) => ({
					rc: await decodificarRaw(cacheC[kv]),
					rv: await decodificarRaw(cacheV[kv]),
				});
			}

			let vpMaxPx = 0;
			let vpViolPass = 0;
			let vpMaxComps = 0;
			let vpPior = null;
			const bboxesFinal = contatoS[88]?.bboxes ?? contatoS[86]?.bboxes ?? {};
			const W = Math.round(vpS.width * vpS.dpr);
			const H = Math.round(vpS.height * vpS.dpr);
			const yHeaderMin = Math.round(74 * vpS.dpr);

			for (let kv = 58; kv <= 88; kv++) {
				const infoK = contatoS[kv];
				if (!infoK) continue;
				const { rc, rv } = await lerQuadros(kv);
				const tf = infoK.obras.find((o) => o.id === 'tracefarm');
				const pass = infoK.passaporte;

				// 1) Telemetria de apoio do Passaporte: nunca visível antes de a base da TraceFarm chegar,
				//    nunca flutuando acima de 0,45 m sobre o topo do vidro nem atravessando o vidro.
				if (pass && pass.visivel) {
					const baseAindaSubindo = tf ? tf.elevacaoBaseM < -0.01 : true;
					const folgaExcessiva = typeof pass.folgaSobreVidroMetros === 'number' && pass.folgaSobreVidroMetros > 0.45;
					const folgaNegativa = typeof pass.folgaSobreVidroMetros === 'number' && pass.folgaSobreVidroMetros < -0.005;
					if (baseAindaSubindo || folgaExcessiva || folgaNegativa) {
						vpViolPass++;
						totalViolacoesPassaporte++;
						if (!piorViolacaoPassaporte) {
							piorViolacaoPassaporte = `${vpS.id}@k${kv}(t=${(kv / 60).toFixed(3)}s,elevBase=${tf?.elevacaoBaseM?.toFixed(3)},folga=${pass.folgaSobreVidroMetros?.toFixed(3)}m)`;
						}
					}
				}

				// 2) Imagem real (com-Vitrines vs &vazio): para cada Vitrine cuja base ainda não chegou
				//    (elevacaoBaseM < -0,01) ou que ainda não começou a subir, nenhum pixel opaco pode aparecer
				//    acima do topo da base/vidro atual (ex.: Passaporte na emenda parede/chão ou flutuando solto).
				for (const obra of infoK.obras) {
					const bbFinal = bboxesFinal[obra.id];
					if (!bbFinal) continue;
					const jaSubidas = infoK.obras
						.filter((o2) => o2.id !== obra.id && o2.visivel && o2.alturaOpacaAcimaPisoM > 0.015)
						.map((o2) => infoK.bboxes?.[o2.id] ?? bboxesFinal[o2.id])
						.filter(Boolean);

					// Se a base ainda está subindo (elevacaoBaseM < -0,01), o topo atual do corpo opaco
					// está em bboxesVidro[id].minY (ou bbox atual se já visível). Nada pode aparecer acima!
					let yLimiteProibidoMax = null;
					if (obra.alturaOpacaAcimaPisoM <= 0.001) {
						// Base abaixo do piso: TODA a bbox final (incluindo Passaporte) deve ter 0 px!
						yLimiteProibidoMax = Math.min(H, Math.ceil((bbFinal.maxY + 8) * vpS.dpr));
					} else if (obra.elevacaoBaseM < -0.01) {
						// Base ainda subindo: nada opaco pode aparecer na faixa superior acima da base/vidro atual
						// (especialmente a região do Passaporte / emenda do fundo, que fica acima do topo atual da base).
						const bbVidroAtual = infoK.bboxesVidro?.[obra.id];
						const topoAtualCss = bbVidroAtual ? bbVidroAtual.minY : (infoK.bboxes?.[obra.id]?.minY ?? bbFinal.maxY);
						yLimiteProibidoMax = Math.max(yHeaderMin, Math.floor((topoAtualCss - 12) * vpS.dpr));
					}
					if (yLimiteProibidoMax === null) continue;

					const x0 = Math.max(0, Math.floor((bbFinal.minX - 10) * vpS.dpr));
					const x1 = Math.min(W, Math.ceil((bbFinal.maxX + 10) * vpS.dpr));
					const y0 = Math.max(yHeaderMin, Math.floor((bbFinal.minY - 12) * vpS.dpr));
					const y1 = Math.min(H, yLimiteProibidoMax);
					if (x1 <= x0 || y1 <= y0) continue;

					let cnt = 0;
					for (let y = y0; y < y1; y++) {
						for (let x = x0; x < x1; x++) {
							const xCss = x / vpS.dpr;
							const yCss = y / vpS.dpr;
							if (jaSubidas.some((b2) => xCss >= b2.minX - 22 && xCss <= b2.maxX + 22 && yCss >= b2.minY - 22 && yCss <= b2.maxY + 22)) {
								continue;
							}
							const i = (y * W + x) * 4;
							const d = Math.max(
								Math.abs(rc.data[i] - rv.data[i]),
								Math.abs(rc.data[i + 1] - rv.data[i + 1]),
								Math.abs(rc.data[i + 2] - rv.data[i + 2]),
							);
							if (d > 10) cnt++;
						}
					}
					if (cnt > vpMaxPx) {
						vpMaxPx = cnt;
						vpPior = `${obra.id}@k${kv}(t=${(kv / 60).toFixed(3)}s,elevBase=${obra.elevacaoBaseM.toFixed(3)})`;
					}
				}

				// 3) Componentes conexas de pixels opacos soltos fora dos corpos suportados das 4 Vitrines
				const diffMask = new Uint8Array(W * (H - yHeaderMin));
				const passOk = pass && pass.visivel && tf && tf.elevacaoBaseM >= -0.01 && (pass.folgaSobreVidroMetros ?? 9) <= 0.45;
				const caixasValidas = [];
				for (const obra of infoK.obras) {
					if (!obra.visivel || obra.alturaOpacaAcimaPisoM <= 0.001) continue;
					const bb = infoK.bboxes?.[obra.id];
					const bbV = infoK.bboxesVidro?.[obra.id];
					if (!bb) continue;
					// Se TraceFarm e Passaporte NÃO tem apoio válido, exclui a faixa do Passaporte da caixa válida!
					const minYValido =
						obra.id === 'tracefarm' && !passOk && bbV ? bbV.minY - 10 : bb.minY - 18;
					caixasValidas.push({
						x0: (bb.minX - 28) * vpS.dpr,
						x1: (bb.maxX + 28) * vpS.dpr,
						y0: minYValido * vpS.dpr,
						y1: (bb.maxY + 28) * vpS.dpr,
					});
				}
				const mh = H - yHeaderMin;
				for (let y = yHeaderMin; y < H; y++) {
					const row = (y - yHeaderMin) * W;
					for (let x = 0; x < W; x++) {
						if (caixasValidas.some((c) => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1)) continue;
						const i = (y * W + x) * 4;
						const d = Math.max(
							Math.abs(rc.data[i] - rv.data[i]),
							Math.abs(rc.data[i + 1] - rv.data[i + 1]),
							Math.abs(rc.data[i + 2] - rv.data[i + 2]),
						);
						// Ignora sombras suaves no piso (só acusa peças sólidas com contraste > 16 sRGB ou acima da linha do horizonte)
						if (d > 16) diffMask[row + x] = 1;
					}
				}
				const minAreaSolta = Math.max(6, Math.round(6 * vpS.dpr * vpS.dpr));
				const compsSoltas = rotularComponentesConexas(diffMask, W, mh, 0, yHeaderMin).filter((c) => {
					if (c.area < minAreaSolta) return false;
					// Ignora sombras projetadas de Vitrines já subidas no piso inferior (y > 60% H fora da emenda do fundo)
					// mantendo 100% da parede de fundo e da emenda parede/chão vigiadas!
					return c.y0 < Math.round(H * 0.72);
				});
				if (compsSoltas.length > vpMaxComps) {
					vpMaxComps = compsSoltas.length;
					if (!vpPior) vpPior = `solto@k${kv}(${compsSoltas[0].cx},${compsSoltas[0].cy},area=${compsSoltas[0].area})`;
				}
			}

			subidaPorVp[vpS.id] = {
				maxPecaSemApoioPx: vpMaxPx,
				violacoesPassaporte: vpViolPass,
				maxComponentesSoltos: vpMaxComps,
				pior: vpPior,
			};
			if (vpMaxPx > maxPecaSemApoioPx) {
				maxPecaSemApoioPx = vpMaxPx;
				piorPecaSemApoio = `${vpS.id}:${vpPior}`;
			}
			if (vpMaxComps > maxCompsSoltos) maxCompsSoltos = vpMaxComps;
		}

		res.pontosCorte.subidaVitrinesApoio = {
			maxPecaSemApoioPx,
			piorPecaSemApoio,
			violacoesPassaporte: totalViolacoesPassaporte,
			piorViolacaoPassaporte,
			maxComponentesSoltos: maxCompsSoltos,
			porViewport: subidaPorVp,
		};

		// --- A4. Item 0: Sonda do HLR também na home real `/` com relógio travado (0,006..0,016 s + construcao) ---
		const ctxHlrHome = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pageHlrHome = await ctxHlrHome.newPage();
		await pageHlrHome.clock.install();
		await pageHlrHome.goto(`${urlBase}/`, { waitUntil: 'load' });
		await pageHlrHome.waitForFunction(() => window.__wrSplashEstado?.fase === 'animando', undefined, {
			timeout: 25000,
			polling: 'raf',
		});
		const nowHlr = await pageHlrHome.evaluate(() => Date.now() + 120);
		await pageHlrHome.clock.pauseAt(nowHlr);
		let passosHlr = 0;
		while (passosHlr < 3000) {
			const f = await pageHlrHome.evaluate(() => window.__wrSplashEstado?.fase ?? 'desconhecida');
			if (f === 'finalizada') break;
			await pageHlrHome.clock.runFor(17);
			passosHlr += 17;
		}
		const hlrHomeDetalhes = {};
		let hlrHomeApos16Px = 0;
		let hlrHomeConst51Px = 0;
		let hlrHomeConst120Px = 0;
		let hlrHomeConstSobrePretoPx = 0;
		let tHomeMs = 0;
		const alvosHomeMs = [6, 9, 12, 15, 18, 24, 33, 51, 120];
		for (const alvoMs of alvosHomeMs) {
			if (alvoMs > tHomeMs) {
				await pageHlrHome.clock.runFor(alvoMs - tHomeMs);
				tHomeMs = alvoMs;
			}
			const com = await decodificarRaw(await pageHlrHome.screenshot());
			await pageHlrHome.evaluate(() => {
				const pCont = document.querySelector('[data-hlr-camada="contorno"]');
				if (pCont) pCont.style.visibility = 'hidden';
			});
			const semCont = await decodificarRaw(await pageHlrHome.screenshot());
			await pageHlrHome.evaluate(() => {
				const pCont = document.querySelector('[data-hlr-camada="contorno"]');
				if (pCont) pCont.style.visibility = '';
				const pConst = document.querySelector('[data-hlr-camada="construcao"]');
				if (pConst) pConst.style.visibility = 'hidden';
			});
			const semConst = await decodificarRaw(await pageHlrHome.screenshot());
			await pageHlrHome.evaluate(() => {
				const pConst = document.querySelector('[data-hlr-camada="construcao"]');
				if (pConst) pConst.style.visibility = '';
			});
			const diffCont = pixelmatch(com.data, semCont.data, null, 1440, 900, { threshold: 0.05 });
			let diffConst = 0;
			let sobrePreto = 0;
			for (let i = 0; i < com.data.length; i += 4) {
				const d = Math.max(
					Math.abs(com.data[i] - semConst.data[i]),
					Math.abs(com.data[i + 1] - semConst.data[i + 1]),
					Math.abs(com.data[i + 2] - semConst.data[i + 2]),
				);
				if (d > 6) {
					diffConst++;
					if (maxRgbAt(semConst.data, i) < 70 && maxRgbAt(com.data, i) > maxRgbAt(semConst.data, i) + 12) {
						sobrePreto++;
					}
				}
			}
			hlrHomeDetalhes[`t${alvoMs}ms`] = { contornoPx: diffCont, construcaoPx: diffConst, construcaoSobrePretoPx: sobrePreto };
			if (alvoMs >= 18 && diffCont > hlrHomeApos16Px) hlrHomeApos16Px = diffCont;
			if (alvoMs === 51) hlrHomeConst51Px = diffConst;
			if (alvoMs === 120) hlrHomeConst120Px = diffConst;
			if (alvoMs >= 18 && alvoMs <= 51 && sobrePreto > hlrHomeConstSobrePretoPx) hlrHomeConstSobrePretoPx = sobrePreto;
		}
		res.pontosCorte.hlrHome = {
			contornoApos16msPx: hlrHomeApos16Px,
			construcao51msPx: hlrHomeConst51Px,
			construcao120msPx: hlrHomeConst120Px,
			construcaoSobrePretoPx: hlrHomeConstSobrePretoPx,
			detalhes: hlrHomeDetalhes,
		};
		await ctxHlrHome.close();

		// --- A5. Item 7: Gate de vértices e curva do R a 0,5 px por componente conexa nos 4 viewports ---
		const vpsItem7 = capturarClock3Vps ? [...VIEWPORTS, VIEWPORT_IPHONE13] : [VIEWPORTS[0]];
		let maxCompsExc7 = 0;
		let maxCompsFal7 = 0;
		let maxQuebraCurva7 = 0;
		const item7PorVp = {};
		for (const vp7 of vpsItem7) {
			const dir7 = path.join(tagDir, vp7.id);
			const f0Path = path.join(dir7, 'f_00.png');
			if (!fs.existsSync(f0Path)) continue;
			const raw0 = await decodificarRaw(f0Path);
			const cam0 = avaliarCamera(0, vp7.width, vp7.height, vp7.dpr);
			let vpMaxExc = 0;
			let vpMaxFal = 0;
			let vpMaxQuebra = 0;
			let vpPiorDetalhes = null;
			for (let k = 1; k <= 5; k++) {
				const fkPath = path.join(dir7, `f_${String(k).padStart(2, '0')}.png`);
				if (!fs.existsSync(fkPath)) continue;
				const rawK = await decodificarRaw(fkPath);
				const camK = avaliarCamera(k / 60, vp7.width, vp7.height, vp7.dpr);
				const m7 = medirVerticesECurvaMeioPx(raw0, rawK, cam0, camK, vp7.dpr);
				if (
					m7.compsExcesso > vpMaxExc ||
					m7.compsFalta > vpMaxFal ||
					m7.quebraCurvaRPx > vpMaxQuebra ||
					!vpPiorDetalhes
				) {
					if (m7.compsExcesso > vpMaxExc) vpMaxExc = m7.compsExcesso;
					if (m7.compsFalta > vpMaxFal) vpMaxFal = m7.compsFalta;
					if (m7.quebraCurvaRPx > vpMaxQuebra) vpMaxQuebra = m7.quebraCurvaRPx;
					if (
						!vpPiorDetalhes ||
						m7.compsExcesso + m7.compsFalta + m7.quebraCurvaRPx >=
							vpPiorDetalhes.compsExcesso + vpPiorDetalhes.compsFalta + vpPiorDetalhes.quebraCurvaRPx
					) {
						vpPiorDetalhes = { k, t: Number((k / 60).toFixed(3)), ...m7 };
					}
				}
			}
			item7PorVp[vp7.id] = {
				maxCompsExcesso: vpMaxExc,
				maxCompsFalta: vpMaxFal,
				maxQuebraCurvaRPx: vpMaxQuebra,
				piorQuadro: vpPiorDetalhes,
			};
			if (vpMaxExc > maxCompsExc7) maxCompsExc7 = vpMaxExc;
			if (vpMaxFal > maxCompsFal7) maxCompsFal7 = vpMaxFal;
			if (vpMaxQuebra > maxQuebraCurva7) maxQuebraCurva7 = vpMaxQuebra;
		}
		res.pontosCorte.verticesECurvaMeioPx = {
			maxCompsExcesso: maxCompsExc7,
			maxCompsFalta: maxCompsFal7,
			maxQuebraCurvaRPx: maxQuebraCurva7,
			porViewport: item7PorVp,
		};
	}

	// --- B. Detectores numéricos sobre 1440x900 (e 390x844 dpr 3 quando solicitado) ---
	const analisarViewportDetalhado = async (vp, maxK) => {
		const dirVp = path.join(tagDir, vp.id);
		const raws = [];
		for (let k = 0; k <= maxK; k++) {
			raws.push(await decodificarRaw(path.join(dirVp, `f_${String(k).padStart(2, '0')}.png`)));
		}
		const W = raws[0].info.width;
		const H = raws[0].info.height;
		const cam0 = avaliarCamera(0, vp.width, vp.height, vp.dpr);
		const roiCubo = {
			x: Math.round(W * 0.15),
			y: Math.round(H * 0.15),
			w: Math.round(W * 0.70),
			h: Math.round(H * 0.70),
		};
		const mapaSplash = extrairMapaArestasEscuras(raws[0], vp.dpr, roiCubo);
		const dilSplash = dilatarMapa(mapaSplash.mapa, mapaSplash.rw, mapaSplash.rh, Math.max(1, Math.round(1 * vp.dpr)));

		let minContencaoKEmSplashPct = 100;
		let minContencaoSplashEmKPct = 100;
		let maxForaContencao1Px = 0;
		let maxNovasLinhasTopoPx = 0;
		let maxSeloCinzaTopoPx = 0;
		let maxDiff12ArestasMesmoQuadroPx = 0;
		let maxDegrauEspessuraPx = 0;
		let minCoberturaArestaPct = 100;
		let piorArestaCobertura = '';
		let maxVarPisoSolEntreQuadrosSrgb = 0;
		let maxArestaExtraWRPx = 0;
		let maxOcreContornoPx = 0;

		const mediasEspessura = [];
		// Pontos de piso fora do cubo ao sol (420,640) e (720,740) em 1440x900; equivalentes proporcionais em 390x844
		const ptsPisoForaSol =
			vp.id === '1440x900-dpr1'
				? [[420, 640], [720, 740]]
				: [[Math.round(W * 0.18), Math.round(H * 0.68)], [Math.round(W * 0.50), Math.round(H * 0.76)]];
		let prevPisoSol = null;

		for (let k = 0; k <= maxK; k++) {
			const t = k / 60;
			const cam = avaliarCamera(t, vp.width, vp.height, vp.dpr);
			const raw = raws[k];

			// 1. Primeiros 15 quadros: mapa de arestas contido na splash dilatada em ±1 px CSS e vice-versa (>= 98%)
			if (k >= 1 && k <= 15) {
				const mapaK = extrairMapaArestasEscuras(raw, vp.dpr, roiCubo);
				const dilK = dilatarMapa(mapaK.mapa, mapaK.rw, mapaK.rh, Math.max(1, Math.round(1 * vp.dpr)));
				const c = medirContencaoArestas(mapaSplash, dilSplash, mapaK, dilK, cam0, cam, vp.dpr);
				if (c.kEmSplashPct < minContencaoKEmSplashPct) minContencaoKEmSplashPct = c.kEmSplashPct;
				if (c.splashEmKPct < minContencaoSplashEmKPct) minContencaoSplashEmKPct = c.splashEmKPct;
				// Entre k=1..9 (enquanto sZoom ≈ 0 e distorção perspectiva < 0,4 px), qualquer excesso fora de ±1 px
				// acusa aresta extra, orelha de miter ou falta de aresta (reprova 0981091 e 49927cd).
				if (k <= 9) {
					const fora = Math.max(c.kForaSplashPx, c.splashForaKPx);
					if (fora > maxForaContencao1Px) maxForaContencao1Px = fora;
				}
			}

			// 2. Nenhuma linha nova ou selo cinza dentro do topo branco até o topo sair de vista (t = 0,017..0,85 s)
			if (t >= 0.017 && t <= 0.85) {
				const topo = inspecionarMioloTopoBranco(raw, cam, vp.dpr);
				if (topo.escuros > maxNovasLinhasTopoPx) maxNovasLinhasTopoPx = topo.escuros;
				if (topo.cinzas > maxSeloCinzaTopoPx) maxSeloCinzaTopoPx = topo.cinzas;
			}

			// 3. Linha extra específica W|R (0.365, 0.5, 0.432) e dente ocre na quina (0.5, 0.5, 0.365)
			if (t >= 0.017 && t <= 0.5) {
				const pMidWR = projetarMundo(cam, [0.365, 0.5, 0.432]);
				if (pMidWR) {
					const cx = Math.round(pMidWR[0]);
					const cy = Math.round(pMidWR[1]);
					const r = Math.round(8 * vp.dpr);
					let cnt = 0;
					for (let y = Math.max(0, cy - r); y <= Math.min(H - 1, cy + r); y++) {
						for (let x = Math.max(0, cx - r); x <= Math.min(W - 1, cx + r); x++) {
							const idx = (y * W + x) * 4;
							const l = lumSrgb(raw.data[idx], raw.data[idx + 1], raw.data[idx + 2]);
							const l0 = lumSrgb(raws[0].data[idx], raws[0].data[idx + 1], raws[0].data[idx + 2]);
							if (l < 110 && l0 > 180) cnt++;
						}
					}
					if (cnt > maxArestaExtraWRPx) maxArestaExtraWRPx = cnt;
				}
				const pQuina = projetarMundo(cam, [0.5, 0.5, 0.365]);
				if (pQuina) {
					const cx = Math.round(pQuina[0]);
					const cy = Math.round(pQuina[1]);
					const r = Math.round(3 * vp.dpr);
					let ocreCnt = 0;
					for (let y = Math.max(0, cy - r); y <= Math.min(H - 1, cy + r); y++) {
						for (let x = Math.max(0, cx - r); x <= Math.min(W - 1, cx + r); x++) {
							const idx = (y * W + x) * 4;
							const rC = raw.data[idx];
							const gC = raw.data[idx + 1];
							const bC = raw.data[idx + 2];
							const l0 = lumSrgb(raws[0].data[idx], raws[0].data[idx + 1], raws[0].data[idx + 2]);
							if (l0 < 90 && rC > 170 && gC > 110 && gC < 175 && bC < 60) ocreCnt++;
						}
					}
					if (ocreCnt > maxOcreContornoPx) maxOcreContornoPx = ocreCnt;
				}
			}

			// 4. Espessura medida em 12 arestas (diff <= 0,5 px no mesmo quadro, <= 0,3 px entre vizinhos) e cobertura >= 98%
			if (t <= 0.45) {
				const escVp = vp.height > vp.width ? 1.175 : 1;
				const espEsp = 5.5 * (Math.min(vp.width, vp.height) / REFERENCIA_PX) * escVp;
				const largs = [];
				for (const ar of ARESTAS_12) {
					const p0 = projetarMundo(cam, ar.a);
					const p1 = projetarMundo(cam, ar.b);
					if (!p0 || !p1) continue;
					const wCss = medirLarguraArestaPerpendicular(raw, p0, p1, vp.dpr, espEsp);
					if (wCss !== null) largs.push(wCss);
					if (t >= 0.05) {
						const cob = medirCoberturaAresta(raw, p0, p1, vp.dpr);
						if (cob < minCoberturaArestaPct) {
							minCoberturaArestaPct = cob;
							piorArestaCobertura = `${ar.nome}@t=${t.toFixed(2)}`;
						}
					}
				}
				if (largs.length >= 6) {
					const mn = Math.min(...largs);
					const mx = Math.max(...largs);
					const diffMesmo = Number((mx - mn).toFixed(2));
					if (k >= 1 && k <= 15 && diffMesmo > maxDiff12ArestasMesmoQuadroPx) {
						maxDiff12ArestasMesmoQuadroPx = diffMesmo;
					}
					const media = Number((largs.reduce((a, b) => a + b, 0) / largs.length).toFixed(2));
					mediasEspessura.push({ k, media });
				}
			}

			// 5. Piso ao sol fora do cubo: variação 0 sRGB entre quadros (t = 0,18 .. 0,40 s)
			if (t >= 0.18 && t <= 0.40) {
				const cur = ptsPisoForaSol.map(([px, py]) => {
					const idx = (py * W + px) * 4;
					return [raw.data[idx], raw.data[idx + 1], raw.data[idx + 2]];
				});
				for (const rgb of cur) {
					const dBg = Math.max(Math.abs(rgb[0] - 250), Math.abs(rgb[1] - 250), Math.abs(rgb[2] - 248));
					if (dBg > maxVarPisoSolEntreQuadrosSrgb) maxVarPisoSolEntreQuadrosSrgb = dBg;
				}
				if (prevPisoSol) {
					for (let j = 0; j < cur.length; j++) {
						const dF = Math.max(
							Math.abs(cur[j][0] - prevPisoSol[j][0]),
							Math.abs(cur[j][1] - prevPisoSol[j][1]),
							Math.abs(cur[j][2] - prevPisoSol[j][2]),
						);
						if (dF > maxVarPisoSolEntreQuadrosSrgb) maxVarPisoSolEntreQuadrosSrgb = dF;
					}
				}
				prevPisoSol = cur;
			}
		}

		for (let i = 1; i < mediasEspessura.length; i++) {
			if (mediasEspessura[i].k === mediasEspessura[i - 1].k + 1) {
				const dw = Math.abs(mediasEspessura[i].media - mediasEspessura[i - 1].media);
				if (dw > maxDegrauEspessuraPx) maxDegrauEspessuraPx = Number(dw.toFixed(2));
			}
		}

		const w0 = mediasEspessura.find((m) => m.k === 0)?.media ?? 0;
		const w7 = mediasEspessura.find((m) => m.k === 7)?.media ?? 0;

		return {
			raws,
			minContencaoKEmSplashPct,
			minContencaoSplashEmKPct,
			maxForaContencao1Px,
			maxNovasLinhasTopoPx,
			maxSeloCinzaTopoPx,
			maxArestaExtraWRPx,
			maxOcreContornoPx,
			maxDiff12ArestasMesmoQuadroPx,
			maxDegrauEspessuraPx,
			variacaoEspessuraTrocaPx: Number(Math.abs(w0 - w7).toFixed(2)),
			contornoLarguraT0Px: w0,
			contornoLarguraT0117Px: w7,
			minCoberturaArestaPct,
			piorArestaCobertura,
			maxVarPisoSolEntreQuadrosSrgb,
		};
	};

	const maxK1440 = modoRapido15 ? 25 : 90;
	const det1440 = await analisarViewportDetalhado(VIEWPORTS[0], maxK1440);
	if (incluir390Detalhado) {
		const det390 = await analisarViewportDetalhado(VIEWPORTS[2], 25);
		res.metricas390 = {
			minContencaoKEmSplashPct: det390.minContencaoKEmSplashPct,
			minContencaoSplashEmKPct: det390.minContencaoSplashEmKPct,
			maxForaContencao1Px: det390.maxForaContencao1Px,
			maxNovasLinhasTopoPx: det390.maxNovasLinhasTopoPx,
			maxSeloCinzaTopoPx: det390.maxSeloCinzaTopoPx,
			maxDiff12ArestasMesmoQuadroPx: det390.maxDiff12ArestasMesmoQuadroPx,
			maxDegrauEspessuraPx: det390.maxDegrauEspessuraPx,
			minCoberturaArestaPct: det390.minCoberturaArestaPct,
			maxVarPisoSolEntreQuadrosSrgb: det390.maxVarPisoSolEntreQuadrosSrgb,
		};
	}

	// Métricas exclusivas dos 91 quadros completos de 1440x900 (sombras, cunha, piso dentro x fora, vitrines)
	const raws1440 = det1440.raws;
	const dir1440 = path.join(tagDir, '1440x900-dpr1');
	let maxTransicoesSombraFD = 0;
	let maxQuedaCunhaPct = 0;
	let maxDegrauPisoSrgb = 0;
	let maxGradienteBordaCuboSrgb = 0;
	let maxCaixaEscuraPx = 0;
	let maxTampaAntesPecaPx = 0;
	let maxVidroPecasAtravesPisoPx = 0;
	let piorVidroAtravesPiso = null;
	let maxSombraPassaportePx = 0;
	let contrasteCunhaT0 = null;
	const serieCunha = [];

	if (!modoRapido15) {
		for (let k = 0; k <= 90; k++) {
			const t = k / 60;
			const cam = avaliarCamera(t, 1440, 900, 1);
			const raw = raws1440[k];

			// Uma sombra por objeto nas Paredes do fundo
			if (t >= 0.14 && t <= 0.65) {
				const tr = contarTransicoesSombraFD(raw, cam);
				if (tr.maxTransicoes > maxTransicoesSombraFD) maxTransicoesSombraFD = tr.maxTransicoes;
			}

			// Contraste da cunha na quina FD (amostra interior real da cunha longe da linha preta, enquanto largura >= 10 px)
			const zFD = -BORDA_INTERNA - cam.expansao;
			const razaoSol = Math.max(0, -cam.solDir[0] / Math.max(0.1, cam.solDir[1]));
			const larguraCunhaU = 0.25 * razaoSol;
			const pQuina = projetarMundo(cam, [-BORDA_INTERNA - cam.expansao, 0.25, zFD]);
			const pBordaCunha = projetarMundo(cam, [-BORDA_INTERNA - cam.expansao + larguraCunhaU, 0.25, zFD]);
			const larguraCunhaPx = pQuina && pBordaCunha ? Math.hypot(pBordaCunha[0] - pQuina[0], pBordaCunha[1] - pQuina[1]) : 0;
			const pForaCunha = projetarMundo(cam, [-0.21, 0.25, zFD]);
			let cunhaPct = null;
			if (t <= 0.65 && larguraCunhaPx >= 8 && pQuina && pBordaCunha && pForaCunha) {
				const fx = Math.round(pForaCunha[0]);
				const fy = Math.round(pForaCunha[1]);
				const fi = (fy * 1440 + fx) * 4;
				const lFora = lumSrgb(raw.data[fi], raw.data[fi + 1], raw.data[fi + 2]);
				let minDentro = 255;
				for (const frac of [0.42, 0.52, 0.62, 0.70]) {
					const sx = Math.round(pQuina[0] + (pBordaCunha[0] - pQuina[0]) * frac);
					const sy = Math.round(pQuina[1] + (pBordaCunha[1] - pQuina[1]) * frac);
					if (sx < 1 || sx >= 1439 || sy < 1 || sy >= 899) continue;
					const si = (sy * 1440 + sx) * 4;
					const l = lumSrgb(raw.data[si], raw.data[si + 1], raw.data[si + 2]);
					if (l > 80 && l < minDentro) minDentro = l;
				}
				const contraste = minDentro < 250 ? Math.max(0, lFora - minDentro) : null;
				if (k === 0 && contraste !== null && contraste > 1) contrasteCunhaT0 = contraste;
				if (contrasteCunhaT0 && contraste !== null) {
					cunhaPct = Number(Math.min(100, (contraste / contrasteCunhaT0) * 100).toFixed(1));
				}
			}
			serieCunha.push(cunhaPct);

			// Piso dentro x fora ao sol (<= 3 sRGB até t = 0,90 s) + ausência de gradiente reto na borda
			if (t >= 0.35 && t <= 0.85) {
				// Amostra pontos 3D estritamente ao sol no piso dentro (pelo vão do R e pela porta) vs #FAFAF8
				// (longe da penumbra do batente da porta e excluindo topo branco puro #FFFFFF).
				const pontosPisoSol = [
					[0.34, -0.5, -0.22],
					[-0.36, -0.5, 0.02],
					[-0.45, -0.5, 0.02],
					[0.62, -0.5, -0.10],
				];
				for (const pt of pontosPisoSol) {
					const pr = projetarMundo(cam, pt);
					if (!pr) continue;
					const ix = Math.round(pr[0]);
					const iy = Math.round(pr[1]);
					if (ix < 6 || ix >= 1434 || iy < 6 || iy >= 894) continue;
					const i = (iy * 1440 + ix) * 4;
					const r = raw.data[i];
					const g = raw.data[i + 1];
					const bl = raw.data[i + 2];
					if (r === 255 && g === 255 && bl === 255) continue;
					// Verifica plano amplamente uniforme (sem penumbra de sombra cruzando o ponto)
					if (r >= 242 && g >= 238 && bl >= 232) {
						const lC = lumSrgb(r, g, bl);
						const lM = amostraMedia3x3(raw, ix, iy);
						const lL = amostraMedia3x3(raw, ix - 4, iy);
						const lR = amostraMedia3x3(raw, ix + 4, iy);
						const lU = amostraMedia3x3(raw, ix, iy - 4);
						const lD = amostraMedia3x3(raw, ix, iy + 4);
						if (
							lM !== null && lL !== null && lR !== null && lU !== null && lD !== null &&
							Math.abs(lC - lM) < 0.4 &&
							Math.abs(lL - lR) < 0.5 &&
							Math.abs(lU - lD) < 0.5
						) {
							const d = Math.max(Math.abs(r - 250), Math.abs(g - 250), Math.abs(bl - 248));
							if (d > maxDegrauPisoSrgb) maxDegrauPisoSrgb = d;
						}
					}
				}
				const pPortaDentro = projetarMundo(cam, [-0.30, -0.5, 0.02]);
				const pPortaFora = projetarMundo(cam, [-0.52, -0.5, 0.02]);
				if (t >= 0.72 && pPortaDentro && pPortaFora) {
					const lIn = amostraMedia3x3(raw, pPortaDentro[0], pPortaDentro[1]);
					const lOut = amostraMedia3x3(raw, pPortaFora[0], pPortaFora[1]);
					if (lIn !== null && lOut !== null && lIn > 240 && lOut > 240) {
						maxGradienteBordaCuboSrgb = Math.max(maxGradienteBordaCuboSrgb, Number(Math.abs(lIn - lOut).toFixed(2)));
					}
				}
				const pDentroSol = projetarMundo(cam, [0.24, -0.5, 0.14]);
				const pForaSol = projetarMundo(cam, [0.58, -0.5, 0.14]);
				if (t >= 0.35 && t <= 0.75 && pDentroSol && pForaSol) {
					const lIn = amostraMedia3x3(raw, pDentroSol[0], pDentroSol[1]);
					const lOut = amostraMedia3x3(raw, pForaSol[0], pForaSol[1]);
					if (lIn !== null && lOut !== null && lIn > 240 && lOut > 240) {
						maxGradienteBordaCuboSrgb = Math.max(maxGradienteBordaCuboSrgb, Number(Math.abs(lIn - lOut).toFixed(2)));
					}
				}
			}
		}

		for (let k = 1; k < serieCunha.length; k++) {
			if (serieCunha[k - 1] !== null && serieCunha[k] !== null) {
				const q = Math.max(0, serieCunha[k - 1] - serieCunha[k]);
				if (q > maxQuedaCunhaPct) maxQuedaCunhaPct = Number(q.toFixed(1));
			}
		}

		// #6, #9, #10 comparando com-Vitrines vs &vazio no EXATO mesmo instante t (zero falso positivo de sombra do sol!)
		const lerVazio = async (kv) => {
			const p = path.join(dir1440, `vazio_${String(kv).padStart(2, '0')}.png`);
			return fs.existsSync(p) ? decodificarRaw(p) : null;
		};
		// #9: tampa do vidro antes da SETAC² cruzar o piso (k=59, 60 -> t=0,983 e 1,000 s)
		for (const kv of [59, 60]) {
			const rv = await lerVazio(kv);
			if (!rv) continue;
			const rc = raws1440[kv];
			let cnt = 0;
			for (let y = 715; y < 870; y++) {
				for (let x = 540; x < 740; x++) {
					const i = (y * 1440 + x) * 4;
					const lc = lumSrgb(rc.data[i], rc.data[i + 1], rc.data[i + 2]);
					const lv = lumSrgb(rv.data[i], rv.data[i + 1], rv.data[i + 2]);
					if (Math.abs(lv - lc) > 8) cnt++;
				}
			}
			if (cnt > maxTampaAntesPecaPx) maxTampaAntesPecaPx = cnt;
		}
		// #6: caixa escura sólida de sombra de contato antes da base TraceFarm subir (k=70..72 -> t=1,167..1,200 s).
		// Exige mancha sólida (centro + vizinhos ±3 px escuros), distinguindo a placa escura (#6) da barra fina do vidro.
		for (const kv of [70, 71, 72]) {
			const rv = await lerVazio(kv);
			if (!rv) continue;
			const rc = raws1440[kv];
			const ehEscuro = (x, y) => {
				const i = (y * 1440 + x) * 4;
				const lc = lumSrgb(rc.data[i], rc.data[i + 1], rc.data[i + 2]);
				const lv = lumSrgb(rv.data[i], rv.data[i + 1], rv.data[i + 2]);
				return lc < 170 && lv - lc > 22;
			};
			let cnt = 0;
			for (let y = 738; y < 862; y++) {
				for (let x = 713; x < 877; x++) {
					if (ehEscuro(x, y) && ehEscuro(x - 3, y) && ehEscuro(x + 3, y) && ehEscuro(x, y - 3) && ehEscuro(x, y + 3)) {
						cnt++;
					}
				}
			}
			if (cnt > maxCaixaEscuraPx) maxCaixaEscuraPx = cnt;
		}
		// #10: mancha sólida de sombra do passaporte no piso claro ao fundo (k=77..81 -> t=1,283..1,350 s).
		// Exige mancha sólida (±4 px), distinguindo sombra quadrada no piso da barra fina do topo da Vitrine.
		for (const kv of [77, 78, 79, 80, 81]) {
			const rv = await lerVazio(kv);
			if (!rv) continue;
			const rc = raws1440[kv];
			const ehSombra = (x, y) => {
				const i = (y * 1440 + x) * 4;
				const lc = lumSrgb(rc.data[i], rc.data[i + 1], rc.data[i + 2]);
				const lv = lumSrgb(rv.data[i], rv.data[i + 1], rv.data[i + 2]);
				return lv > 220 && lv - lc > 15;
			};
			let cnt = 0;
			for (let y = 479; y < 531; y++) {
				for (let x = 779; x < 841; x++) {
					if (ehSombra(x, y) && ehSombra(x - 4, y) && ehSombra(x + 4, y) && ehSombra(x, y - 4) && ehSombra(x, y + 4)) {
						cnt++;
					}
				}
			}
			if (cnt > maxSombraPassaportePx) maxSombraPassaportePx = cnt;
		}
		// Sonda do vidro e das peças através do piso em TODOS os quadros da subida (k=58..86 -> 0,967..1,433 s):
		// Enquanto a base branca opaca de uma Vitrine ainda não cruzou o piso (`alturaOpacaAcimaPisoM <= 0,015`),
		// NENHUM pixel (vidro, barra aramada ou peça do Mini-mundo) pode aparecer sobre o piso vazio na região da Vitrine.
		const contatoPath = path.join(dir1440, 'contato_subida.json');
		if (fs.existsSync(contatoPath)) {
			const contatoSubida = JSON.parse(fs.readFileSync(contatoPath, 'utf8'));
			for (let kv = 58; kv <= 86; kv++) {
				const rv = await lerVazio(kv);
				const infoK = contatoSubida[kv];
				if (!rv || !infoK) continue;
				const rc = raws1440[kv];
				const bboxesFinal = contatoSubida[86]?.bboxes ?? {};
				for (const obra of infoK.obras) {
					// Só testa enquanto a base branca/pedestal ainda está estritamente abaixo do piso (<= 1 mm)
					if (obra.alturaOpacaAcimaPisoM > 0.001) continue;
					const bb = infoK.bboxes?.[obra.id] ?? bboxesFinal[obra.id];
					if (!bb) continue;
					const x0 = Math.max(0, Math.floor(bb.minX) - 10);
					const x1 = Math.min(1440, Math.ceil(bb.maxX) + 10);
					const y0 = Math.max(0, Math.floor(bb.minY) - 10);
					const y1 = Math.min(900, Math.ceil(bb.maxY) + 10);
					if (x1 <= x0 || y1 <= y0) continue;
					// Desconta área sobreposta por outras vitrines que já subiram a base
					const jaSubidas = infoK.obras
						.filter((o2) => o2.id !== obra.id && o2.alturaOpacaAcimaPisoM > 0.015)
						.map((o2) => infoK.bboxes?.[o2.id] ?? bboxesFinal[o2.id])
						.filter(Boolean);
					let cnt = 0;
					for (let y = y0; y < y1; y++) {
						for (let x = x0; x < x1; x++) {
							if (jaSubidas.some((b2) => x >= b2.minX - 18 && x <= b2.maxX + 18 && y >= b2.minY - 18 && y <= b2.maxY + 18)) {
								continue;
							}
							const i = (y * 1440 + x) * 4;
							const dr = Math.abs(rc.data[i] - rv.data[i]);
							const dg = Math.abs(rc.data[i + 1] - rv.data[i + 1]);
							const db = Math.abs(rc.data[i + 2] - rv.data[i + 2]);
							if (Math.max(dr, dg, db) > 8) cnt++;
						}
					}
					if (cnt > maxVidroPecasAtravesPisoPx) {
						maxVidroPecasAtravesPisoPx = cnt;
						piorVidroAtravesPiso = `${obra.id}@k${kv}(t=${(kv / 60).toFixed(3)}s,hBase=${obra.alturaOpacaAcimaPisoM.toFixed(3)}m)`;
					}
				}
			}
		}
	}

	res.metricas60Hz = {
		minContencaoKEmSplashPct: det1440.minContencaoKEmSplashPct,
		minContencaoSplashEmKPct: det1440.minContencaoSplashEmKPct,
		maxForaContencao1Px: det1440.maxForaContencao1Px,
		maxNovasLinhasTopoPx: det1440.maxNovasLinhasTopoPx,
		maxArestaExtraWRPx: det1440.maxArestaExtraWRPx,
		maxSeloCinzaPx: det1440.maxSeloCinzaTopoPx,
		maxOcreContornoPx: det1440.maxOcreContornoPx,
		minCoberturaArestaPct: det1440.minCoberturaArestaPct,
		piorArestaCobertura: det1440.piorArestaCobertura,
		maxDiff12ArestasMesmoQuadroPx: det1440.maxDiff12ArestasMesmoQuadroPx,
		maxDegrauEspessuraPx: det1440.maxDegrauEspessuraPx,
		variacaoEspessuraTrocaPx: det1440.variacaoEspessuraTrocaPx,
		contornoLarguraT0Px: det1440.contornoLarguraT0Px,
		contornoLarguraT0117Px: det1440.contornoLarguraT0117Px,
		maxVarPisoSolEntreQuadrosSrgb: det1440.maxVarPisoSolEntreQuadrosSrgb,
		maxTransicoesSombraFD,
		maxQuedaCunhaPct,
		maxDegrauPisoSrgb,
		maxGradienteBordaCuboSrgb,
		maxCaixaEscuraPx,
		maxTampaAntesPecaPx,
		maxVidroPecasAtravesPisoPx,
		piorVidroAtravesPiso,
		maxSombraPassaportePx,
	};

	// --- C. Relógio travado na home real (`/`, 2,45..4,20 s com runFor(17)) ---
	if (!modoRapido15) {
		const vpsClock = capturarClock3Vps ? [...VIEWPORTS, VIEWPORT_IPHONE13] : [VIEWPORTS[0]];
		for (const vp of vpsClock) {
			const clockDir = path.join(tagDir, `clock-${vp.id}`);
			fs.mkdirSync(clockDir, { recursive: true });
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			await page.clock.install();
			await page.goto(`${urlBase}/`, { waitUntil: 'load' });
			await page.waitForFunction(() => window.__wrSplashEstado?.fase === 'animando', undefined, {
				timeout: 25000,
				polling: 'raf',
			});
			// Trava o relógio assim que `animando` começar (+120 ms evita corrida de IPC sem estourar a troca)
			const nowMs = await page.evaluate(() => Date.now() + 120);
			await page.clock.pauseAt(nowMs);
			const lerEstadoClock = () =>
				page.evaluate(() => {
					const est = window.__wrSplashEstado;
					const ini = est?.tempoAnimacaoInicioMs;
					const tReal = typeof ini === 'number' ? Math.max(0, performance.now() - ini) : 0;
					return { tReal, fase: est?.fase ?? 'desconhecida' };
				});

			let stPre = await lerEstadoClock();
			let preAvancado = 0;
			// Para sempre ~200 ms antes do fim da splash (2,60 s) garantindo idxTroca > 0
			while (preAvancado < 2000 && stPre.tReal < 2380 && stPre.fase === 'animando') {
				const passo = Math.min(17, 2000 - preAvancado);
				await page.clock.runFor(passo);
				preAvancado += passo;
				stPre = await lerEstadoClock();
			}
			let tAnimMs = Math.max(2450, stPre.tReal);

			const W = Math.round(vp.width * vp.dpr);
			const H = Math.round(vp.height * vp.dpr);
			const seriesReg = { topo: [], peR: [], quinaFrente: [], quinaFundo: [], pisoDentro: [], pisoDentroSala: [], pisoFora: [] };
			let claroesBrancos = 0;
			let idxTroca = -1;
			let tTrocaAnimMs = null;
			let trocaHomeDiffPx = null;
			let prevRawTroca = null;
			let frameIdx = 0;
			const framesMeta = [];

			while (tAnimMs <= 4200) {
				const fase = await page.evaluate(() => window.__wrSplashEstado?.fase ?? 'desconhecida');
				const buf = await page.screenshot();
				const raw = await decodificarRaw(buf);
				if (idxTroca < 0 && fase === 'finalizada') {
					idxTroca = frameIdx;
					tTrocaAnimMs = tAnimMs;
					if (prevRawTroca) {
						trocaHomeDiffPx = pixelmatch(prevRawTroca.data, raw.data, null, W, H, { threshold: LIMIAR_PIXELMATCH });
					}
				}
				prevRawTroca = raw;
				framesMeta.push({ idx: frameIdx, tAnimMs: Number(tAnimMs.toFixed(1)), fase });

				if ((vp.id === '1440x900-dpr1' || vp.id === '390x666-dpr3') && coletarVisuais) {
					fs.writeFileSync(path.join(clockDir, `c_${String(frameIdx).padStart(3, '0')}.png`), buf);
				}

				// Detecta clarão branco nos primeiros 15 quadros após a troca
				if (idxTroca >= 0 && frameIdx <= idxTroca + 15) {
					const cx = Math.round(W * 0.5);
					const cy = Math.round(H * 0.5);
					const rw = Math.round(Math.min(W, H) * 0.45);
					const sub = await sharp(buf)
						.extract({
							left: Math.max(0, cx - Math.round(rw / 2)),
							top: Math.max(0, cy - Math.round(rw / 2)),
							width: Math.min(W, rw),
							height: Math.min(H, rw),
						})
						.ensureAlpha()
						.raw()
						.toBuffer({ resolveWithObject: true });
					if (bboxOcre(sub).count < 40) claroesBrancos++;
				}

				// Projeta as 6 regiões 3D pedidas no briefing no instante real tQuarto enquanto estão visíveis
				const tQuarto = idxTroca >= 0 ? Math.max(0, Math.min(1.5, (tAnimMs - tTrocaAnimMs) / 1000)) : 0;
				const cam = avaliarCamera(tQuarto, vp.width, vp.height, vp.dpr);
				const raioReg = vp.width < 500 ? 28 : 44;
				for (const [nome, pt3d] of Object.entries(PONTOS_6_REGIOES)) {
					const limiteT =
						nome === 'topo' || nome === 'quinaFrente'
							? 0.78
							: nome === 'peR'
								? 0.48
								: nome === 'pisoFora'
									? 0.72
									: nome === 'pisoDentro'
										? 0.76
										: 1.45;
					const rReg = nome === 'topo' ? (vp.width < 500 ? 5 : 8) : raioReg;
					const rect = tQuarto <= limiteT ? caixaRegiaoProjetada(cam, pt3d, rReg, W, H) : null;
					seriesReg[nome].push(rect ? mediaRegiao(raw, rect) : null);
				}
				// Sonda o piso interno livre na transição do tom da sala (pisoTomSalaInicioS = 0,95..1,38 s)
				// logo dentro da porta (área sempre livre de Vitrines em paisagem e retrato).
				if (tQuarto >= 0.98 && tQuarto <= 1.42) {
					const bMin = -BORDA_INTERNA - cam.expansao;
					const zPorta = 0.025 - 0.56 * cam.expansao;
					const rectSala = caixaRegiaoProjetada(cam, [bMin + 0.1, -0.5, zPorta], vp.width < 500 ? 12 : 20, W, H);
					seriesReg.pisoDentroSala.push(rectSala ? mediaRegiao(raw, rectSala) : null);
				} else {
					seriesReg.pisoDentroSala.push(null);
				}

				await page.clock.runFor(17);
				tAnimMs += 17;
				frameIdx++;
			}

			if (vp.id === '390x666-dpr3' && coletarVisuais) {
				fs.writeFileSync(path.join(clockDir, 'meta.json'), JSON.stringify({ idxTroca, tTrocaAnimMs, framesMeta }, null, 2));
			}

			const maxD2PorRegiao = {};
			const piorD2Quadros = {};
			let piorD2 = 0;
			for (const [nome, arr] of Object.entries(seriesReg)) {
				let mx = 0;
				let mxIdx = -1;
				for (let i = 1; i < arr.length - 1; i++) {
					if (arr[i - 1] === null || arr[i] === null || arr[i + 1] === null) continue;
					const d2 = Math.abs(arr[i - 1] - 2 * arr[i] + arr[i + 1]);
					if (d2 > mx) {
						mx = d2;
						mxIdx = i;
					}
				}
				maxD2PorRegiao[nome] = Number(mx.toFixed(2));
				piorD2Quadros[nome] = mxIdx;
				if (mx > piorD2) piorD2 = mx;
			}

			res.clockHome[vp.id] = {
				quadros: frameIdx,
				idxTroca,
				tTrocaAnimMs: tTrocaAnimMs !== null ? Number(tTrocaAnimMs.toFixed(1)) : null,
				trocaHomeDiffPx,
				claroesBrancos,
				maxD2PorRegiao,
				piorD2Quadros,
				piorD2Srgb: Number(piorD2.toFixed(2)),
				passou: claroesBrancos <= LIMIARES_Q24.claroesBrancosTrocaRealQuadros && piorD2 <= LIMIARES_Q24.maxSegundaDiffRegiaoSrgb,
			};

			await ctx.close();
		}
	}

	// --- D. Pior quadro sob CPU 4x ---
	if (medirCpu4x) {
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		const cdp = await ctx.newCDPSession(page);
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
		await page.goto(`${urlBase}/?quarto&t=0`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 30000 });
		await aguardar2Raf(page);
		const dts = [];
		for (let k = 1; k <= 30; k++) {
			const t = (k / 30) * 1.62;
			const ms = await page.evaluate((tSeg) => {
				const t0 = performance.now();
				window.__wrQuarto.seek(tSeg);
				return performance.now() - t0;
			}, t);
			dts.push(ms);
		}
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
		res.performance.piorQuadroCpu4xMs = Number(Math.max(...dts).toFixed(2));
		res.performance.mediaQuadroCpu4xMs = Number((dts.reduce((a, b) => a + b, 0) / dts.length).toFixed(2));
		await ctx.close();
	}

	// Veredictos consolidados
	const c1ClockOk = Object.keys(res.clockHome).length > 0 ? Object.values(res.clockHome).every((v) => v.passou) : true;
	const c2_390Ok = res.metricas390
		? res.metricas390.minContencaoKEmSplashPct >= LIMIARES_Q24.contencaoArestasSplashMinPct &&
			res.metricas390.minContencaoSplashEmKPct >= LIMIARES_Q24.contencaoArestasSplashMinPct &&
			res.metricas390.maxNovasLinhasTopoPx <= LIMIARES_Q24.novasLinhasTopoBrancoPx &&
			res.metricas390.maxSeloCinzaTopoPx <= LIMIARES_Q24.pixelsCinzaEmTopoBranco &&
			res.metricas390.maxDiff12ArestasMesmoQuadroPx <= LIMIARES_Q24.diffEspessuraEntre12ArestasMaxPx &&
			res.metricas390.maxDegrauEspessuraPx <= LIMIARES_Q24.degrauEspessuraMaxPxPorQuadro &&
			res.metricas390.minCoberturaArestaPct >= LIMIARES_Q24.coberturaMinArestaPct &&
			res.metricas390.maxVarPisoSolEntreQuadrosSrgb <= LIMIARES_Q24.variacaoPisoSolEntreQuadrosMaxSrgb
		: true;
	const hlrConstrucaoOk = res.pontosCorte.hlrConstrucao
		? (res.pontosCorte.hlrConstrucao.t51ms?.diffTotal ?? 0) >= LIMIARES_Q24.hlrConstrucaoAtiva51msMinPx &&
			(res.pontosCorte.hlrConstrucao.t120ms?.diffTotal ?? 0) <= LIMIARES_Q24.hlrConstrucaoRestante120msMaxPx &&
			(res.pontosCorte.hlrConstrucao.t33ms?.sobrePreto ?? 0) <= LIMIARES_Q24.hlrConstrucaoSobreContornoMaxPx
		: true;
	const hlrHomeOk = res.pontosCorte.hlrHome
		? res.pontosCorte.hlrHome.contornoApos16msPx <= LIMIARES_Q24.hlrHomeContornoApos16msPx &&
			res.pontosCorte.hlrHome.construcao51msPx >= LIMIARES_Q24.hlrConstrucaoAtiva51msMinPx &&
			res.pontosCorte.hlrHome.construcao120msPx <= LIMIARES_Q24.hlrConstrucaoRestante120msMaxPx &&
			res.pontosCorte.hlrHome.construcaoSobrePretoPx <= LIMIARES_Q24.hlrConstrucaoSobreContornoMaxPx
		: true;
	const item7Ok = res.pontosCorte.verticesECurvaMeioPx
		? res.pontosCorte.verticesECurvaMeioPx.maxCompsExcesso <= LIMIARES_Q24.maxCompsExcessoMeioPx &&
			res.pontosCorte.verticesECurvaMeioPx.maxCompsFalta <= LIMIARES_Q24.maxCompsFaltaMeioPx &&
			res.pontosCorte.verticesECurvaMeioPx.maxQuebraCurvaRPx <= LIMIARES_Q24.maxQuebraCurvaRPx
		: true;
	const c2ContornoTopoOk =
		res.metricas60Hz.minContencaoKEmSplashPct >= LIMIARES_Q24.contencaoArestasSplashMinPct &&
		res.metricas60Hz.minContencaoSplashEmKPct >= LIMIARES_Q24.contencaoArestasSplashMinPct &&
		res.metricas60Hz.maxForaContencao1Px <= LIMIARES_Q24.contencao1PxForaMaxPx &&
		res.metricas60Hz.maxNovasLinhasTopoPx <= LIMIARES_Q24.novasLinhasTopoBrancoPx &&
		res.metricas60Hz.maxArestaExtraWRPx <= LIMIARES_Q24.arestaExtraTopoWR_Px &&
		res.metricas60Hz.maxSeloCinzaPx <= LIMIARES_Q24.pixelsCinzaEmTopoBranco &&
		res.metricas60Hz.maxOcreContornoPx <= LIMIARES_Q24.pixelsOcreNoContornoWR &&
		(res.pontosCorte.selosAtivos_017_019_px ?? 0) <= LIMIARES_Q24.saltoSelosTopo_018Px &&
		res.metricas60Hz.minCoberturaArestaPct >= LIMIARES_Q24.coberturaMinArestaPct &&
		res.metricas60Hz.maxDiff12ArestasMesmoQuadroPx <= LIMIARES_Q24.diffEspessuraEntre12ArestasMaxPx &&
		res.metricas60Hz.maxDegrauEspessuraPx <= LIMIARES_Q24.degrauEspessuraMaxPxPorQuadro &&
		(res.pontosCorte.hlrVsLine2_017_034_px ?? 0) <= LIMIARES_Q24.hlrVsLine2_017_034_px &&
		hlrConstrucaoOk &&
		hlrHomeOk &&
		item7Ok &&
		(res.pontosCorte.gapVerticeV390x666Px ?? 0) <= LIMIARES_Q24.gapVerticeV390x666MaxPx &&
		c2_390Ok;
	const c3SombraOk =
		res.metricas60Hz.maxTransicoesSombraFD <= LIMIARES_Q24.maxTransicoesSombraPorOclusor &&
		res.metricas60Hz.maxQuedaCunhaPct <= LIMIARES_Q24.quedaMaxCunhaPctPorQuadro;
	const c4PisoOk =
		res.metricas60Hz.maxDegrauPisoSrgb <= LIMIARES_Q24.degrauPisoSolVsPaginaMaxSrgb &&
		res.metricas60Hz.maxVarPisoSolEntreQuadrosSrgb <= LIMIARES_Q24.variacaoPisoSolEntreQuadrosMaxSrgb &&
		res.metricas60Hz.maxGradienteBordaCuboSrgb <= LIMIARES_Q24.gradienteBordaCuboMaxSrgb;
	const apoioSubidaOk = res.pontosCorte.subidaVitrinesApoio
		? res.pontosCorte.subidaVitrinesApoio.maxPecaSemApoioPx <= LIMIARES_Q24.pixelsPecaSemApoioSubida &&
			res.pontosCorte.subidaVitrinesApoio.violacoesPassaporte <= LIMIARES_Q24.violacoesApoioPassaporte &&
			res.pontosCorte.subidaVitrinesApoio.maxComponentesSoltos <= LIMIARES_Q24.componentesSoltosSubida
		: true;
	const c5MascaraVitrinesOk = modoRapido15
		? true
		: (res.pontosCorte.mascaraR_080_090_pct ?? 0) <= LIMIARES_Q24.saltoMascaraR_080_090Pct &&
			res.metricas60Hz.maxCaixaEscuraPx <= LIMIARES_Q24.pixelsCaixaEscuraVidroAntesBase &&
			res.metricas60Hz.maxTampaAntesPecaPx <= LIMIARES_Q24.pixelsTampaVidroAntesPeca &&
			res.metricas60Hz.maxVidroPecasAtravesPisoPx <= LIMIARES_Q24.pixelsVidroPecasAtravesPiso &&
			apoioSubidaOk &&
			res.metricas60Hz.maxSombraPassaportePx <= LIMIARES_Q24.pixelsSombraPassaporteNoPisoVazio &&
			(res.poseFinalParada['1440x900-dpr1']?.diffPct ?? 0) <= LIMIARES_Q24.diffPoseFinalVsParadaPct;

	res.checks = {
		emendaT0: Object.values(res.emendaT0).every((v) => v.passou),
		criterio1RelogioHome: c1ClockOk,
		criterio2ContornoETopo: c2ContornoTopoOk,
		criterio3UmaSombraECunha: c3SombraOk,
		criterio4PisoContinuo: c4PisoOk,
		criterio5MascaraEVitrines: c5MascaraVitrinesOk,
	};

	return { res, tagDir };
}

async function compararPoseFinalComMascara(pathHead, pathBase, saidaMascaraPng) {
	const rH = await decodificarRaw(pathHead);
	const rB = await decodificarRaw(pathBase);
	const W = rH.info.width;
	const H = rH.info.height;
	const diffBuf = Buffer.alloc(W * H * 4);
	const diffBrutoPx = pixelmatch(rH.data, rB.data, diffBuf, W, H, { threshold: 0.05 });

	// No conjunto integrado (Q6 + Q24 + TraceFarm Parte 6), a baseline 49927cd é pré-Q6 e pré-TraceFarm
	// (sem header transparente de 64 px, sem folha 3D da porta Contato e sem passaporte/mini-mundo colorido
	// da TraceFarm). Mascaramos estritamente essas 3 caixas exatas (mantendo 0% de tolerância em toda a sala,
	// demais 3 vitrines, janela, sombras e soleira fora da folha da porta).
	const caixasMascara = [
		{ nome: 'q6-header', x0: 0, y0: 0, x1: W - 1, y1: 63 },
		{ nome: 'q6-porta-folha', x0: 404, y0: 177, x1: 521, y1: 487 },
		{ nome: 'tf-vitrine-passaporte', x0: 688, y0: 265, x1: 958, y1: 635 },
	];
	const naMascara = (x, y) =>
		caixasMascara.some((c) => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1);

	let foraMascaraDiffPx = 0;
	let foraMascaraTotalPx = 0;
	let portaDiffPx = 0;
	const visBuf = Buffer.from(rH.data);
	for (let y = 0; y < H; y++) {
		for (let x = 0; x < W; x++) {
			const i = (y * W + x) * 4;
			const ehDiff = diffBuf[i] > 200 && diffBuf[i + 1] < 80 && diffBuf[i + 2] < 80;
			if (x >= 380 && x < 540 && y >= 420 && y < 520 && ehDiff && !naMascara(x, y)) {
				portaDiffPx++;
			}
			if (naMascara(x, y)) {
				visBuf[i] = Math.round(visBuf[i] * 0.85);
				visBuf[i + 1] = Math.round(visBuf[i + 1] * 0.9);
				visBuf[i + 2] = Math.min(255, Math.round(visBuf[i + 2] * 0.9 + 28));
			} else {
				foraMascaraTotalPx++;
				if (ehDiff) {
					foraMascaraDiffPx++;
					visBuf[i] = 255;
					visBuf[i + 1] = 0;
					visBuf[i + 2] = 0;
				}
			}
		}
	}

	await sharp(visBuf, { raw: { width: W, height: H, channels: 4 } })
		.png({ compressionLevel: 9 })
		.toFile(saidaMascaraPng);

	const foraPct = Number(((foraMascaraDiffPx / Math.max(1, foraMascaraTotalPx)) * 100).toFixed(4));
	return {
		diffBrutoPx,
		diffBrutoPct: Number(((diffBrutoPx / (W * H)) * 100).toFixed(4)),
		foraMascaraDiffPx,
		foraMascaraPct: foraPct,
		portaDiffPx,
		caixasMascara,
		passou:
			foraPct <= LIMIARES_Q24.diffPoseFinalVsBaselineForaMascaraPct &&
			portaDiffPx <= LIMIARES_Q24.poseFinalPortaDiffMaxPx,
	};
}

async function montarDefeitosDepoisPng(headDir1440, saidaPath) {
	const cellW = 240;
	const cellH = 195;
	const pad = 8;
	const gapGrupo = 20;
	const labelH = 20;
	const titleDefH = 24;
	const headerH = 44;

	async function cropZoom(fpath, rect) {
		const meta = await sharp(fpath).metadata();
		const left = Math.max(0, Math.min(meta.width - rect.w, rect.x));
		const top = Math.max(0, Math.min(meta.height - rect.h, rect.y));
		const w = Math.min(rect.w, meta.width - left);
		const h = Math.min(rect.h, meta.height - top);
		return sharp(fpath)
			.extract({ left, top, width: w, height: h })
			.resize(cellW, cellH, {
				fit: 'contain',
				kernel: 'nearest',
				background: { r: 245, g: 245, b: 240, alpha: 1 },
			})
			.png()
			.toBuffer();
	}

	const f = (k) => path.join(headDir1440, `f_${String(k).padStart(2, '0')}.png`);
	const sp = path.join(headDir1440, 'splash_260.png');
	const topo = (t) => path.join(headDir1440, `topo_${t}.png`);

	const defs = [
		{
			titulo: '#2 Emenda splash → t=0 (0,0000%)',
			itens: [
				{ file: sp, rect: { x: 640, y: 260, w: 220, h: 180 }, lbl: 'Splash 2,60s' },
				{ file: f(0), rect: { x: 640, y: 260, w: 220, h: 180 }, lbl: 'Quarto t=0,000s' },
				{ file: f(2), rect: { x: 640, y: 260, w: 220, h: 180 }, lbl: 'Quarto t=0,033s' },
			],
		},
		{
			titulo: '#3 R no W: topo limpo, aro R limpo e pé em bico',
			itens: [
				{ file: f(3), rect: { x: 650, y: 360, w: 130, h: 90 }, lbl: 't=0,050s (W|R)' },
				{ file: f(3), rect: { x: 780, y: 300, w: 180, h: 110 }, lbl: 't=0,050s (aro R)' },
				{ file: f(7), rect: { x: 755, y: 545, w: 180, h: 145 }, lbl: 't=0,117s (pé R bico)' },
			],
		},
		{
			titulo: '#4 Um sol, uma sombra + cunha contínua',
			itens: [
				{ file: f(7), rect: { x: 650, y: 255, w: 140, h: 120 }, lbl: 't=0,117s (dura)' },
				{ file: f(18), rect: { x: 650, y: 255, w: 140, h: 120 }, lbl: 't=0,300s (1 sombra)' },
				{ file: f(36), rect: { x: 650, y: 255, w: 140, h: 120 }, lbl: 't=0,600s (suave)' },
			],
		},
		{
			titulo: '#5 Topo branco único (sem riscos nem degrau)',
			itens: [
				{ file: f(1), rect: { x: 500, y: 220, w: 200, h: 120 }, lbl: 't=0,017s' },
				{ file: f(3), rect: { x: 500, y: 220, w: 200, h: 120 }, lbl: 't=0,050s' },
				{ file: f(18), rect: { x: 500, y: 220, w: 200, h: 120 }, lbl: 't=0,300s' },
			],
		},
		{
			titulo: '#6 Caixa escura (TraceFarm) e #9 Tampa vidro',
			itens: [
				{ file: f(60), rect: { x: 540, y: 715, w: 220, h: 180 }, lbl: 't=1,000s (sem tampa)' },
				{ file: f(72), rect: { x: 685, y: 715, w: 220, h: 180 }, lbl: 't=1,200s (limpo)' },
				{ file: f(75), rect: { x: 690, y: 695, w: 220, h: 180 }, lbl: 't=1,250s (sobe)' },
			],
		},
		{
			titulo: '#7 Um chão só (vão R, porta e soleira)',
			itens: [
				{ file: f(30), rect: { x: 705, y: 560, w: 210, h: 165 }, lbl: 't=0,500s (vão R)' },
				{ file: f(51), rect: { x: 515, y: 585, w: 240, h: 195 }, lbl: 't=0,850s (porta)' },
				{ file: f(57), rect: { x: 350, y: 710, w: 250, h: 190 }, lbl: 't=0,950s (soleira)' },
			],
		},
		{
			titulo: '#8 Máscara dinâmica do R (zero estouro 0,84s)',
			itens: [
				{ file: f(50), rect: { x: 640, y: 200, w: 520, h: 420 }, lbl: 't=0,833s' },
				{ file: f(51), rect: { x: 640, y: 200, w: 520, h: 420 }, lbl: 't=0,850s' },
				{ file: f(53), rect: { x: 640, y: 200, w: 520, h: 420 }, lbl: 't=0,883s' },
			],
		},
		{
			titulo: '#12 Curva R AA · #14 SETAC² · #16 Vidro dpr 1',
			itens: [
				{ file: f(7), rect: { x: 820, y: 360, w: 130, h: 100 }, lbl: '#12 Curva R t=0,117s' },
				{ file: f(90), rect: { x: 530, y: 455, w: 140, h: 115 }, lbl: '#14 SETAC² t=1,50s' },
				{ file: f(90), rect: { x: 760, y: 405, w: 175, h: 145 }, lbl: '#16 Vidro dpr 1' },
			],
		},
	];

	if (fs.existsSync(topo('0.60'))) {
		defs.push({
			titulo: '#15 Quina ocre W-R e #10 Passaporte',
			itens: [
				{ file: f(7), rect: { x: 705, y: 430, w: 85, h: 75 }, lbl: '#15 Quina W-R' },
				{ file: f(79), rect: { x: 700, y: 410, w: 220, h: 180 }, lbl: '#10 Piso t=1,317s' },
				{ file: topo('0.90'), rect: { x: 240, y: 60, w: 960, h: 780 }, lbl: 'Topo t=0,90s' },
			],
		});
	}

	const groupW = 3 * cellW + 2 * pad;
	const totalW = pad + 2 * groupW + gapGrupo + pad;
	const rowH = titleDefH + cellH + labelH + pad;
	const rows = Math.ceil(defs.length / 2);
	const totalH = headerH + pad + rows * rowH;

	const composites = [];
	const texts = [
		`<rect width="100%" height="100%" fill="#F5F5F0"/>`,
		`<text x="${pad}" y="28" font-family="Segoe UI, Arial" font-size="18" font-weight="700" fill="#171717">Q24 Depois — Passagem splash → Quarto (ampliação 3x–5x)</text>`,
	];

	for (let dIdx = 0; dIdx < defs.length; dIdx++) {
		const def = defs[dIdx];
		const colG = dIdx % 2;
		const rowG = Math.floor(dIdx / 2);
		const gx = pad + colG * (groupW + gapGrupo);
		const gy = headerH + pad + rowG * rowH;
		texts.push(`<text x="${gx}" y="${gy + 17}" font-family="Segoe UI, Arial" font-size="13" font-weight="700" fill="#171717">${escXml(def.titulo)}</text>`);
		for (let j = 0; j < 3; j++) {
			const it = def.itens[j];
			const cx = gx + j * (cellW + pad);
			const cy = gy + titleDefH;
			const buf = await cropZoom(it.file, it.rect);
			composites.push({ input: buf, left: cx, top: cy });
			texts.push(`<rect x="${cx}" y="${cy}" width="${cellW}" height="${cellH}" fill="none" stroke="#C8C8C0" stroke-width="1"/>`);
			texts.push(`<rect x="${cx}" y="${cy + cellH}" width="${cellW}" height="${labelH}" fill="#E6E6E0"/>`);
			texts.push(`<text x="${cx + 4}" y="${cy + cellH + 14}" font-family="Consolas, monospace" font-size="10.5" fill="#171717">${escXml(it.lbl)}</text>`);
		}
	}

	const svgBuf = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${texts.join('')}</svg>`);
	await sharp(svgBuf).composite(composites).png({ compressionLevel: 9 }).toFile(saidaPath);
}

async function montarFolhas6Regioes(baseDir1440, headDir1440, outDir) {
	const configs = [
		{
			arquivo: 'folha-regioes-topo-peR-quinaFrente.png',
			titulo: 'Quadros seguidos (2x) — Topo · Pé do R · Quina frente (Antes 49927cd vs Depois Q24)',
			blocos: [
				{ nome: 'topo', label: 'Topo W/R/FE', rect: { x: 620, y: 270, w: 170, h: 120 }, ks: [0, 1, 2, 3, 5, 7, 12] },
				{ nome: 'peR', label: 'Pé do R', rect: { x: 745, y: 540, w: 170, h: 120 }, ks: [0, 2, 4, 7, 12, 18, 24] },
				{ nome: 'quinaFrente', label: 'Quina frente W-R', rect: { x: 660, y: 380, w: 140, h: 120 }, ks: [0, 1, 2, 3, 5, 7, 12] },
			],
		},
		{
			arquivo: 'folha-regioes-quinaFundo-pisos.png',
			titulo: 'Quadros seguidos (2x) — Quina fundo · Piso dentro · Piso fora (Antes 49927cd vs Depois Q24)',
			blocos: [
				{ nome: 'quinaFundo', label: 'Quina fundo + cunha', rect: { x: 645, y: 245, w: 160, h: 130 }, ks: [6, 12, 18, 24, 30, 36, 42] },
				{ nome: 'pisoDentro', label: 'Piso dentro / porta', rect: { x: 520, y: 560, w: 200, h: 140 }, ks: [18, 24, 30, 36, 45, 50, 51] },
				{ nome: 'pisoFora', label: 'Piso fora / borda cubo', rect: { x: 680, y: 550, w: 200, h: 140 }, ks: [18, 24, 30, 36, 42, 48, 54] },
			],
		},
	];

	for (const cfg of configs) {
		const cellW = 240;
		const cellH = 180;
		const pad = 6;
		const headerH = 38;
		const blocoTitleH = 22;
		const labelH = 18;
		const cols = 7;
		const totalW = pad + cols * (cellW + pad);
		const linhaParH = blocoTitleH + 2 * (cellH + labelH + pad) + 10;
		const totalH = headerH + pad + cfg.blocos.length * linhaParH;

		const composites = [];
		const texts = [
			`<rect width="100%" height="100%" fill="#F5F5F0"/>`,
			`<text x="${pad}" y="25" font-family="Segoe UI, Arial" font-size="16" font-weight="700" fill="#171717">${escXml(cfg.titulo)}</text>`,
		];

		for (let bIdx = 0; bIdx < cfg.blocos.length; bIdx++) {
			const bl = cfg.blocos[bIdx];
			const by = headerH + pad + bIdx * linhaParH;
			texts.push(`<text x="${pad}" y="${by + 16}" font-family="Segoe UI, Arial" font-size="13" font-weight="700" fill="#171717">${escXml(bl.label)} (cima: ANTES 49927cd · baixo: DEPOIS Q24)</text>`);
			const linhas = [
				{ dir: baseDir1440, tag: 'ANTES', y: by + blocoTitleH },
				{ dir: headDir1440, tag: 'DEPOIS', y: by + blocoTitleH + cellH + labelH + pad },
			];
			for (const ln of linhas) {
				if (!ln.dir || !fs.existsSync(ln.dir)) continue;
				for (let j = 0; j < bl.ks.length; j++) {
					const k = bl.ks[j];
					const fpath = path.join(ln.dir, `f_${String(k).padStart(2, '0')}.png`);
					if (!fs.existsSync(fpath)) continue;
					const buf = await sharp(fpath)
						.extract({ left: bl.rect.x, top: bl.rect.y, width: bl.rect.w, height: bl.rect.h })
						.resize(cellW, cellH, { fit: 'contain', kernel: 'nearest', background: { r: 245, g: 245, b: 240, alpha: 1 } })
						.png()
						.toBuffer();
					const cx = pad + j * (cellW + pad);
					composites.push({ input: buf, left: cx, top: ln.y });
					texts.push(`<rect x="${cx}" y="${ln.y}" width="${cellW}" height="${cellH}" fill="none" stroke="${ln.tag === 'ANTES' ? '#DC2626' : '#059669'}" stroke-width="1"/>`);
					texts.push(`<rect x="${cx}" y="${ln.y + cellH}" width="${cellW}" height="${labelH}" fill="#E6E6E0"/>`);
					texts.push(`<text x="${cx + 4}" y="${ln.y + cellH + 13}" font-family="Consolas, monospace" font-size="10" fill="#171717">${ln.tag} q${k} (t=${(k / 60).toFixed(3)}s)</text>`);
				}
			}
		}

		const svgBuf = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${texts.join('')}</svg>`);
		await sharp(svgBuf).composite(composites).png({ compressionLevel: 9 }).toFile(path.join(outDir, cfg.arquivo));
	}
}

/**
 * Folha dedicada ao encontro W|R pedida pelo coordenador para o dono:
 * recortes 650,360 130x90 e 780,300 180x110 ampliados 4x, 12 quadros seguidos (k=0..11),
 * 3 linhas: 0981091, 60411c6 e agora (HEAD).
 */
async function montarFolhaEncontroWR4x(dir0981, dir6041, dirHead, saidaPath) {
	const ks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
	const blocos = [
		{ titulo: 'Recorte 1: Encontro W|R (650,360 130×90 · zoom 4x)', rect: { left: 650, top: 360, width: 130, height: 90 }, cellW: 520, cellH: 360 },
		{ titulo: 'Recorte 2: Aro superior do R e curva (780,300 180×110 · zoom 4x)', rect: { left: 780, top: 300, width: 180, height: 110 }, cellW: 720, cellH: 440 },
	];
	const linhas = [
		{ tag: '0981091', cor: '#DC2626', dir: dir0981 },
		{ tag: '60411c6', cor: '#D97706', dir: dir6041 },
		{ tag: 'agora', cor: '#059669', dir: dirHead },
	];

	// Gera uma folha por recorte OU uma folha combinada legível (3 linhas × 12 cols):
	// com zoom 4x fiel (520x360 e 720x440), 12 cols daria 8700 px de largura; para manter 4x real
	// sem estourar 8 MB nem limites de visualizador, organizamos cada bloco em 2 faixas de 6 quadros
	// (q0..q5 e q6..q11) mantendo 100% zoom 4x pixel-a-pixel (sem reduzir nada!).
	const pad = 8;
	const headerH = 44;
	const subTitleH = 26;
	const labelH = 22;
	const cols = 6;
	const maxCellW = Math.max(...blocos.map((b) => b.cellW));
	const totalW = pad + cols * (maxCellW + pad);

	let curY = headerH + pad;
	const composites = [];
	const texts = [
		`<rect width="100%" height="100%" fill="#F5F5F0"/>`,
		`<text x="${pad}" y="30" font-family="Segoe UI, Arial" font-size="22" font-weight="700" fill="#171717">Encontro W|R e Aro do R (zoom 4x fiel · 12 quadros seguidos · 0981091 vs 60411c6 vs agora)</text>`,
	];

	for (const bl of blocos) {
		for (const faixa of [
			{ lbl: 'q0–q5 (0,000–0,083 s)', subKs: ks.slice(0, 6) },
			{ lbl: 'q6–q11 (0,100–0,183 s)', subKs: ks.slice(6, 12) },
		]) {
			texts.push(`<text x="${pad}" y="${curY + 19}" font-family="Segoe UI, Arial" font-size="16" font-weight="700" fill="#171717">${escXml(bl.titulo)} — ${escXml(faixa.lbl)}</text>`);
			curY += subTitleH;
			for (const ln of linhas) {
				if (ln.dir && fs.existsSync(ln.dir)) {
					for (let j = 0; j < faixa.subKs.length; j++) {
						const k = faixa.subKs[j];
						const fpath = path.join(ln.dir, `f_${String(k).padStart(2, '0')}.png`);
						if (!fs.existsSync(fpath)) continue;
						const buf = await sharp(fpath)
							.extract(bl.rect)
							.resize(bl.cellW, bl.cellH, { kernel: 'nearest' })
							.png()
							.toBuffer();
						const cx = pad + j * (bl.cellW + pad);
						composites.push({ input: buf, left: cx, top: curY });
						texts.push(`<rect x="${cx}" y="${curY}" width="${bl.cellW}" height="${bl.cellH}" fill="none" stroke="${ln.cor}" stroke-width="2"/>`);
						texts.push(`<rect x="${cx}" y="${curY + bl.cellH}" width="${bl.cellW}" height="${labelH}" fill="#E6E6E0"/>`);
						texts.push(`<text x="${cx + 6}" y="${curY + bl.cellH + 15}" font-family="Consolas, monospace" font-size="13" fill="#171717">${ln.tag} · q${k} (t=${(k / 60).toFixed(3)}s)</text>`);
					}
				}
				curY += bl.cellH + labelH + pad;
			}
			curY += 10;
		}
	}

	const totalH = curY + pad;
	const svgBuf = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${texts.join('')}</svg>`);
	await sharp(svgBuf).composite(composites).png({ compressionLevel: 9, palette: false }).toFile(saidaPath);
}

/**
 * Monta folhas de quadros seguidos no iPhone 13 (390×666 dpr 3, home real `/` com relógio travado)
 * nos dois trechos pedidos pelo coordenador:
 * 1) Início: 2,55 .. 3,00 s de animação (troca e primeiros quadros do movimento)
 * 2) Entrada pelo topo: 3,30 .. 3,70 s (entrada t = 0,70 .. 1,10 s)
 */
async function montarFolhasIphone13(clockDirIphone, outDir) {
	const metaPath = path.join(clockDirIphone, 'meta.json');
	if (!fs.existsSync(metaPath)) return;
	const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

	const montarTrecho = async (arquivo, titulo, tIniMs, tFimMs) => {
		const sel = meta.framesMeta.filter((m) => m.tAnimMs >= tIniMs && m.tAnimMs <= tFimMs);
		if (sel.length === 0) return;
		// Reduz apenas para 260×444 px por célula (2/3 CSS) para caber ~24–28 quadros seguidos com nitidez total
		const cellW = 260;
		const cellH = 444;
		const cols = 7;
		const pad = 6;
		const headerH = 40;
		const labelH = 20;
		const rows = Math.ceil(sel.length / cols);
		const totalW = pad + cols * (cellW + pad);
		const totalH = headerH + pad + rows * (cellH + labelH + pad);

		const composites = [];
		const texts = [
			`<rect width="100%" height="100%" fill="#F5F5F0"/>`,
			`<text x="${pad}" y="26" font-family="Segoe UI, Arial" font-size="16" font-weight="700" fill="#171717">${escXml(titulo)} (troca em ${meta.tTrocaAnimMs ?? '?'} ms · ${sel.length} quadros seguidos)</text>`,
		];

		for (let i = 0; i < sel.length; i++) {
			const it = sel[i];
			const col = i % cols;
			const row = Math.floor(i / cols);
			const cx = pad + col * (cellW + pad);
			const cy = headerH + pad + row * (cellH + labelH + pad);
			const fpath = path.join(clockDirIphone, `c_${String(it.idx).padStart(3, '0')}.png`);
			const buf = await sharp(fpath).resize(cellW, cellH, { fit: 'fill' }).png().toBuffer();
			composites.push({ input: buf, left: cx, top: cy });
			const ehTroca = it.idx === meta.idxTroca;
			texts.push(`<rect x="${cx}" y="${cy}" width="${cellW}" height="${cellH}" fill="none" stroke="${ehTroca ? '#059669' : '#B8B8B0'}" stroke-width="${ehTroca ? 3 : 1}"/>`);
			texts.push(`<rect x="${cx}" y="${cy + cellH}" width="${cellW}" height="${labelH}" fill="${ehTroca ? '#D1FAE5' : '#E6E6E0'}"/>`);
			const tQ = meta.tTrocaAnimMs !== null && it.tAnimMs >= meta.tTrocaAnimMs ? `tQ=${((it.tAnimMs - meta.tTrocaAnimMs) / 1000).toFixed(3)}s` : it.fase;
			texts.push(`<text x="${cx + 4}" y="${cy + cellH + 14}" font-family="Consolas, monospace" font-size="10.5" fill="#171717">${(it.tAnimMs / 1000).toFixed(3)}s · ${tQ}</text>`);
		}

		const svgBuf = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${texts.join('')}</svg>`);
		await sharp(svgBuf).composite(composites).png({ compressionLevel: 9 }).toFile(path.join(outDir, arquivo));
	};

	await montarTrecho(
		'folha-iphone-inicio-255-300.png',
		'iPhone 13 (390×666 dpr 3) — Início da transição (2,55..3,00 s de animação)',
		2550,
		3000,
	);
	await montarTrecho(
		'folha-iphone-topo-330-370.png',
		'iPhone 13 (390×666 dpr 3) — Entrada pelo topo (3,30..3,70 s · tQ 0,70..1,10 s)',
		3300,
		3700,
	);
}

async function medirCustoIntercalado(browser, headDistDir, baseDistDir) {
	const MIME = {
		'.html': 'text/html; charset=utf-8',
		'.js': 'application/javascript; charset=utf-8',
		'.mjs': 'application/javascript; charset=utf-8',
		'.css': 'text/css; charset=utf-8',
		'.svg': 'image/svg+xml',
		'.png': 'image/png',
		'.ico': 'image/x-icon',
		'.json': 'application/json; charset=utf-8',
		'.webmanifest': 'application/manifest+json; charset=utf-8',
		'.woff2': 'font/woff2',
	};
	let dirAtual = headDistDir;
	const server = http.createServer((req, res) => {
		const urlPath = (req.url ?? '/').split('?')[0];
		let rel = decodeURIComponent(urlPath).replace(/^\/+/, '');
		if (!rel || rel.endsWith('/')) rel += 'index.html';
		const full = path.join(dirAtual, rel);
		if (!full.startsWith(dirAtual) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
			res.writeHead(404);
			res.end('Not found');
			return;
		}
		const ext = path.extname(full).toLowerCase();
		res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
		fs.createReadStream(full).pipe(res);
	});
	await new Promise((resolve) => server.listen(PORTA, HOST, resolve));

	// Reutiliza 1 único contexto/aba WebGL por vez (evita contenção D3D11 entre duas abas simultâneas),
	// aquecendo a GPU por >= 220 ms (>= 90 quadros) antes de cada medição para estabilizar o clock P0.
	const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
	const page = await ctx.newPage();

	const medirUma = async (distDir) => {
		dirAtual = distDir;
		await page.goto(`${URL_BASE}/?quarto&t=0`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 25000 });
		await aguardar2Raf(page);
		return page.evaluate(() => {
			const tW = performance.now();
			let wc = 0;
			while (wc < 90 || performance.now() - tW < 220) {
				window.__wrQuarto.seek(((wc % 90) + 1) / 60);
				window.__wrQuarto.finalizarGpu();
				wc++;
			}
			const LOTE = 20;
			const LOTES = 9;
			const dtsLote = [];
			for (let b = 0; b < LOTES; b++) {
				const t0 = performance.now();
				for (let j = 1; j <= LOTE; j++) {
					const k = ((b * LOTE + j - 1) % 90) + 1;
					window.__wrQuarto.seek(k / 60);
					window.__wrQuarto.finalizarGpu();
				}
				dtsLote.push((performance.now() - t0) / LOTE);
			}
			dtsLote.sort((a, b) => a - b);
			return {
				medianaMs: dtsLote[Math.floor(dtsLote.length * 0.5)],
				p95Ms: dtsLote[Math.min(dtsLote.length - 1, Math.floor(dtsLote.length * 0.95))],
			};
		});
	};

	const AQUECIMENTO_PARES = 2;
	const PARES_MEDIDOS = 16;
	const aquecimentoDescartado = [];
	const pares = [];
	try {
		// Descarte declarado exclusivamente de aquecimento (2 pares AB/BA) para estabilizar clock/pipeline GPU
		for (let w = 0; w < AQUECIMENTO_PARES; w++) {
			let h, b;
			if (w % 2 === 0) {
				h = await medirUma(headDistDir);
				b = await medirUma(baseDistDir);
			} else {
				b = await medirUma(baseDistDir);
				h = await medirUma(headDistDir);
			}
			aquecimentoDescartado.push({
				par: w + 1,
				ordem: w % 2 === 0 ? 'AB' : 'BA',
				headMs: Number(h.medianaMs.toFixed(3)),
				baseMs: Number(b.medianaMs.toFixed(3)),
				razao: Number((h.medianaMs / Math.max(0.01, b.medianaMs)).toFixed(3)),
			});
		}

		// 12 pares alternados AB / BA (6 AB + 6 BA) para cancelar deriva térmica/clock da GPU
		for (let i = 0; i < PARES_MEDIDOS; i++) {
			let h, b;
			if (i % 2 === 0) {
				h = await medirUma(headDistDir);
				b = await medirUma(baseDistDir);
			} else {
				b = await medirUma(baseDistDir);
				h = await medirUma(headDistDir);
			}
			pares.push({
				rodada: i + 1,
				ordem: i % 2 === 0 ? 'AB' : 'BA',
				headMs: Number(h.medianaMs.toFixed(3)),
				baseMs: Number(b.medianaMs.toFixed(3)),
				headP95Ms: Number(h.p95Ms.toFixed(3)),
				baseP95Ms: Number(b.p95Ms.toFixed(3)),
				razao: Number((h.medianaMs / Math.max(0.01, b.medianaMs)).toFixed(3)),
			});
		}
	} finally {
		await ctx.close().catch(() => {});
		await new Promise((resolve) => server.close(resolve));
	}
	const quantil = (arr, q) => {
		const s = [...arr].sort((a, b) => a - b);
		const idx = (s.length - 1) * q;
		const lo = Math.floor(idx);
		const hi = Math.ceil(idx);
		return lo === hi ? s[lo] : s[lo] + (s[hi] - s[lo]) * (idx - lo);
	};
	const razoes = pares.map((p) => p.razao);
	const medianaRazao = Number(quantil(razoes, 0.5).toFixed(3));
	const q1 = quantil(razoes, 0.25);
	const q3 = quantil(razoes, 0.75);
	const iqr = Number((q3 - q1).toFixed(3));
	// Intervalo de confiança 95% da mediana (McGill/Tukey: ±1,57 * IQR / sqrt(n))
	const ic95MeiaLargura = Number(((1.57 * iqr) / Math.sqrt(Math.max(1, razoes.length))).toFixed(3));
	const folgaLimite = Number((LIMIARES_Q24.custoExtraFatorMax - medianaRazao).toFixed(3));
	return {
		headMedianaMs: Number(quantil(pares.map((p) => p.headMs), 0.5).toFixed(3)),
		baseMedianaMs: Number(quantil(pares.map((p) => p.baseMs), 0.5).toFixed(3)),
		headP95Ms: Number(quantil(pares.map((p) => p.headP95Ms), 0.5).toFixed(3)),
		baseP95Ms: Number(quantil(pares.map((p) => p.baseP95Ms), 0.5).toFixed(3)),
		custoRelativoBaseline: medianaRazao,
		iqrRazao: iqr,
		ic95MeiaLargura,
		intervaloRazao: [Number((medianaRazao - ic95MeiaLargura).toFixed(3)), Number((medianaRazao + ic95MeiaLargura).toFixed(3))],
		folgaParaLimite: folgaLimite,
		estavelNoLimite: ic95MeiaLargura < Math.max(0.005, folgaLimite),
		aquecimentoDescartado,
		pares,
	};
}

async function rodarCommitEmWorktree(browser, commitHash, tag, opcoesSuite, aoFinalizarAntesRemover = null) {
	const wtDir = path.join(TMP_ROOT, `wt-${tag}`);
	let srv = null;
	try {
		const wtAdd = rodarCmd(`git worktree add --detach "${wtDir}" ${commitHash}`, ROOT_DIR);
		if (!wtAdd.ok) throw new Error(`git worktree add ${commitHash} falhou: ${wtAdd.stderr}`);
		fs.symlinkSync(path.join(ROOT_DIR, 'node_modules'), path.join(wtDir, 'node_modules'), 'junction');
		const b = rodarCmd('npm run build', wtDir);
		if (!b.ok) throw new Error(`Build de ${commitHash} falhou: ${b.stderr}`);
		srv = await iniciarServidorPreview(wtDir, PORTA);
		const run = await rodarSuiteNaUrl(browser, URL_BASE, tag, TMP_ROOT, opcoesSuite);
		encerrarServidorNaPorta(PORTA, srv);
		srv = null;
		let extra = null;
		if (typeof aoFinalizarAntesRemover === 'function') {
			extra = await aoFinalizarAntesRemover(wtDir);
		}
		return { ...run, extra };
	} finally {
		encerrarServidorNaPorta(PORTA, srv);
		if (fs.existsSync(wtDir)) {
			try {
				fs.unlinkSync(path.join(wtDir, 'node_modules'));
			} catch {}
			rodarCmd(`git worktree remove --force "${wtDir}"`, ROOT_DIR);
		}
	}
}

async function executarSabotagens(browser) {
	const resultados = {};
	const sabotagens = [
		{
			id: 'arestaExtra',
			arquivo: path.join(ROOT_DIR, 'src', 'scripts', 'quarto', 'linhas.ts'),
			alvo: `processarMalha(pecas.r.getObjectByName('malha-r-corpo') as THREE.Mesh | null, 'r-corpo');`,
			troca: `processarMalha(pecas.r.getObjectByName('malha-r-solido') as THREE.Mesh | null, 'r-corpo');`,
			esperaFalhar: 'criterio2ContornoETopo',
		},
		{
			id: 'seloDeVolta',
			arquivo: path.join(ROOT_DIR, 'src', 'scripts', 'quarto', 'geometria.ts'),
			alvo: `const atualizar: ControladorGeometriaQuarto['atualizar'] = ({ expansao, opacidadePiso, tomSalaPiso = 0 }) => {`,
			troca: `const atualizar: ControladorGeometriaQuarto['atualizar'] = ({ t, expansao, opacidadePiso, tomSalaPiso = 0 }) => {`,
			extraArquivo: null,
			esperaFalhar: 'criterio2ContornoETopo',
		},
		{
			id: 'mascaraDegrau',
			arquivo: path.join(ROOT_DIR, 'src', 'scripts', 'quarto', 'camera.ts'),
			alvo: `const mascaraDireitaRAtiva = posicao.x > 0.501;`,
			troca: `const mascaraDireitaRAtiva = t < 0.84;`,
			extraArquivo: path.join(ROOT_DIR, 'src', 'scripts', 'quarto', 'materiais.ts'),
			extraAlvo: `if ( uDiscardDireitaR > 0.001 && wrEstaADireitaDoRNaTela( vWrWorldPos, cameraPosition, uEscalaR, uRazaoProjYX ) ) {`,
			extraTroca: `if ( uDiscardDireitaR > 0.001 && wrEstaADireitaDoR( vWrLocalPos, uRazaoProjYX ) ) {`,
			esperaFalhar: 'criterio5MascaraEVitrines',
		},
	];

	for (const sab of sabotagens) {
		const origA = fs.readFileSync(sab.arquivo, 'utf8');
		const origB = sab.extraArquivo ? fs.readFileSync(sab.extraArquivo, 'utf8') : null;
		let srv = null;
		try {
			if (!origA.includes(sab.alvo)) throw new Error(`Alvo não encontrado na sabotagem ${sab.id}`);
			fs.writeFileSync(sab.arquivo, origA.replace(sab.alvo, sab.troca));
			if (sab.extraArquivo && origB !== null) {
				if (!origB.includes(sab.extraAlvo)) throw new Error(`Alvo extra não encontrado em ${sab.id}`);
				fs.writeFileSync(sab.extraArquivo, origB.replace(sab.extraAlvo, sab.extraTroca));
			}

			if (sab.id === 'seloDeVolta') {
				const geoTxt = fs.readFileSync(sab.arquivo, 'utf8');
				const patched = geoTxt.replace(
					/meshSeloR\.scale\.set\(1,\s*1,\s*sWR\);[\r\n]+\t+meshSeloR\.visible = true;[\r\n]+\t+meshTopoUnico\.visible = true;/,
					`meshSeloR.scale.set(1, 1, sWR);\n\t\tmeshSeloR.visible = true;\n\t\tmeshTopoUnico.visible = false;\n\t\tlet sSab = scene.getObjectByName('sab-selo-cinza') as THREE.Mesh | undefined;\n\t\tif (!sSab) { sSab = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.04), new THREE.MeshBasicMaterial({ color: 0xebeae6, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5 })); sSab.rotation.x = -Math.PI / 2; sSab.position.set(-0.43, 0.5, 0.365); sSab.name = 'sab-selo-cinza'; scene.add(sSab); }\n\t\tsSab.visible = t > 0.018;`,
				);
				if (patched === geoTxt) throw new Error('Alvo interno seloDeVolta não encontrado');
				fs.writeFileSync(sab.arquivo, patched);
			}

			const b = rodarCmd('npm run build', ROOT_DIR);
			if (!b.ok) throw new Error(`Build da sabotagem ${sab.id} falhou: ${b.stderr}`);
			srv = await iniciarServidorPreview(ROOT_DIR, PORTA);
			const { res } = await rodarSuiteNaUrl(browser, URL_BASE, `sab-${sab.id}`, TMP_ROOT, {
				coletarVisuais: false,
				medirCpu4x: false,
				capturarClock3Vps: false,
				incluir390Detalhado: false,
				modoRapido15: sab.id !== 'mascaraDegrau',
			});
			const falhouComoEsperado = !res.checks[sab.esperaFalhar];
			resultados[sab.id] = {
				esperavaFalhar: sab.esperaFalhar,
				reprovouComoEsperado: falhouComoEsperado,
				checks: res.checks,
				metricas: {
					maxArestaExtraWRPx: res.metricas60Hz.maxArestaExtraWRPx,
					maxNovasLinhasTopoPx: res.metricas60Hz.maxNovasLinhasTopoPx,
					maxSeloCinzaPx: res.metricas60Hz.maxSeloCinzaPx,
					mascaraR_080_090_pct: res.pontosCorte.mascaraR_080_090_pct ?? null,
				},
			};
		} finally {
			encerrarServidorNaPorta(PORTA, srv);
			fs.writeFileSync(sab.arquivo, origA);
			if (sab.extraArquivo && origB !== null) {
				fs.writeFileSync(sab.extraArquivo, origB);
			}
		}
	}

	rodarCmd('npm run build', ROOT_DIR);
	return resultados;
}

async function aguardarRamLivre(minGb = 1.5, maxEsperaMs = 20 * 60 * 1000) {
	const inicio = Date.now();
	while (true) {
		const livreGb = os.freemem() / (1024 ** 3);
		if (livreGb >= minGb) return livreGb;
		if (Date.now() - inicio >= maxEsperaMs) {
			throw new Error(`RAM livre insuficiente (${livreGb.toFixed(2)} GB < ${minGb} GB) após 20 min.`);
		}
		console.log(`[Q24] RAM livre ${livreGb.toFixed(2)} GB < ${minGb} GB; aguardando 60 s...`);
		await new Promise((r) => setTimeout(r, 60000));
	}
}

async function main() {
	console.log(`[Q24] Rodada ${argRodada} · porta ${PORTA} · saída ${OUT_DIR}`);
	const ramGb = await aguardarRamLivre(1.5);
	console.log(`[Q24] RAM livre: ${ramGb.toFixed(2)} GB`);

	const relatorio = {
		rodada: Number(argRodada),
		head: rodarCmd('git rev-parse --short HEAD').stdout,
		baseline: COMMIT_BASELINE,
		commitDono: COMMIT_DONO,
		commitIntermediario: COMMIT_INTERMEDIARIO,
		limiares: LIMIARES_Q24,
		headResultado: null,
		baselineResultado: null,
		dono0981Resultado: null,
		intermediario6041Resultado: null,
		poseFinalVsBaseline: null,
		sabotagens: null,
		baselineReprovou1a4: null,
		dono0981Reprovou: null,
		intermediario6041Reprovou: null,
		passouGeral: false,
	};

	const browser = await chromium.launch({
		channel: 'chrome',
		headless: true,
		args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
	});

	let srvHead = null;
	const watchdog = setTimeout(() => {
		console.error('[Q24] TIMEOUT 20 min atingido; encerrando servidor e Chrome...');
		encerrarServidorNaPorta(PORTA, srvHead);
		browser.close().catch(() => {}).finally(() => {
			fs.rmSync(TMP_ROOT, { recursive: true, force: true });
			process.exit(124);
		});
	}, 20 * 60 * 1000);
	watchdog.unref();

	try {
		relatorio.r4Sondas = null;
		// 2b. Sondas da Rodada 4: Contorno 0..1,0s em 5 viewports + tempo real, 1ª tela a frio (5 perfis alternados),
		//     /?futuras rede lenta sem telemetria e fail-loud dos replace do LineMaterial.
		const executarSondasR4 = async (browserAtivo) => {
			const wt0981 = path.join(TMP_ROOT, 'wt-r4-0981091');
			let srvR4 = null;
			try {
				const wtAdd = rodarCmd(`git worktree add --detach "${wt0981}" ${COMMIT_DONO}`, ROOT_DIR);
				if (!wtAdd.ok) throw new Error(`git worktree add ${COMMIT_DONO} falhou: ${wtAdd.stderr}`);
				fs.symlinkSync(path.join(ROOT_DIR, 'node_modules'), path.join(wt0981, 'node_modules'), 'junction');
				const b0981 = rodarCmd('npm run build', wt0981);
				if (!b0981.ok) throw new Error(`Build ${COMMIT_DONO} falhou: ${b0981.stderr}`);

				const headDist = path.join(ROOT_DIR, 'dist');
				const refDist = path.join(wt0981, 'dist');
				srvR4 = await iniciarServidorEstaticoSwitchavel(PORTA, HOST, headDist);

				console.log('[Q24-R4] Sonda 1: Contorno 0..1,0s quadro a quadro nos 5 viewports + velocidade real vs 0981091...');
				const contorno0a1s = await executarSondaContorno0a1s({
					browser: browserAtivo,
					urlBase: URL_BASE,
					definirDir: srvR4.definirDir,
					headDistDir: headDist,
					ref0981DistDir: refDist,
					avaliarCamera,
					projetarMundo,
				});

				console.log('[Q24-R4] Sonda 3: /?futuras sem telemetria em rede lenta (3.800 ms)...');
				srvR4.definirDir(headDist);
				const futurasRedeLenta = await testarFuturasRedeLentaSemTelemetria(browserAtivo, URL_BASE);

				let primeiraTelaAFrio = null;
				if (!PULAR_FRIO_R4) {
					// Fecha o browser compartilhado antes de abrir perfis limpos 1 por vez (regra: 1 navegador por vez)
					await browserAtivo.close().catch(() => {});
					console.log('[Q24-R4] Sonda 2: Primeira tela a frio em 5 perfis limpos alternados (HEAD vs 0981091)...');
					primeiraTelaAFrio = await medirPrimeiraTelaAFrio5Perfis({
						urlBase: URL_BASE,
						definirDir: srvR4.definirDir,
						headDistDir: headDist,
						ref0981DistDir: refDist,
						tmpRoot: TMP_ROOT,
						numPerfis: 5,
					});
				}

				await srvR4.fechar();
				srvR4 = null;

				console.log('[Q24-R4] Sonda 4: Fail-loud dos replace do LineMaterial (build + runtime)...');
				const lineMaterialFailLoud = testarFailLoudLineMaterial();

				return {
					contorno0a1s,
					primeiraTelaAFrio,
					futurasRedeLenta,
					lineMaterialFailLoud,
					passou:
						contorno0a1s.passou &&
						(primeiraTelaAFrio ? primeiraTelaAFrio.passou : true) &&
						futurasRedeLenta.passou &&
						lineMaterialFailLoud.passou,
				};
			} finally {
				if (srvR4) await srvR4.fechar().catch(() => {});
				if (fs.existsSync(wt0981)) {
					try {
						fs.unlinkSync(path.join(wt0981, 'node_modules'));
					} catch {}
					rodarCmd(`git worktree remove --force "${wt0981}"`, ROOT_DIR);
				}
			}
		};

		if (SO_R4) {
			if (!PULAR_BUILD) {
				console.log('[Q24-R4] Build de produção do HEAD...');
				const bHead = rodarCmd('npm run build', ROOT_DIR);
				if (!bHead.ok) throw new Error(`Build HEAD falhou:\n${bHead.stdout}\n${bHead.stderr}`);
			}
			relatorio.r4Sondas = await executarSondasR4(browser);
			relatorio.passouGeral = relatorio.r4Sondas.passou;
			fs.writeFileSync(path.join(OUT_DIR, 'r4-sondas.json'), JSON.stringify(relatorio, null, 2));
			console.log(JSON.stringify(relatorio, null, 2));
			if (!relatorio.passouGeral) process.exitCode = 1;
			return;
		}

		// 1. Build e medição do HEAD
		if (!PULAR_BUILD) {
			console.log('[Q24] Build de produção do HEAD...');
			const bHead = rodarCmd('npm run build', ROOT_DIR);
			if (!bHead.ok) throw new Error(`Build HEAD falhou:\n${bHead.stdout}\n${bHead.stderr}`);
		}

		srvHead = await iniciarServidorPreview(ROOT_DIR, PORTA);
		console.log('[Q24] Medindo HEAD (3 viewports + iPhone 13 relógio travado + 91 quadros + 390 dpr3 + CPU 4x)...');
		const headRun = await rodarSuiteNaUrl(browser, URL_BASE, 'head', TMP_ROOT, {
			coletarVisuais: true,
			medirCpu4x: true,
			capturarClock3Vps: true,
			incluir390Detalhado: true,
		});
		relatorio.headResultado = headRun.res;
		encerrarServidorNaPorta(PORTA, srvHead);
		srvHead = null;

		await montarDefeitosDepoisPng(
			path.join(headRun.tagDir, '1440x900-dpr1'),
			path.join(OUT_DIR, 'defeitos-depois.png'),
		);
		await montarFolhasIphone13(path.join(headRun.tagDir, 'clock-390x666-dpr3'), OUT_DIR);

		// 2. Baselines: 49927cd (completo), 0981091 (rápido + 12 quadros W|R), 60411c6 (rápido + 12 quadros W|R)
		if (!APENAS_HEAD) {
			console.log(`[Q24] Medindo baseline ${COMMIT_BASELINE} na porta ${PORTA}...`);
			const baseRun = await rodarCommitEmWorktree(
				browser,
				COMMIT_BASELINE,
				'baseline-49927cd',
				{
					coletarVisuais: false,
					medirCpu4x: false,
					capturarClock3Vps: false,
					incluir390Detalhado: false,
				},
				async (wtDir) => {
					console.log('[Q24] Medindo custo por quadro intercalado (2 aquecimento + 16 pares AB/BA HEAD vs baseline)...');
					return medirCustoIntercalado(browser, path.join(ROOT_DIR, 'dist'), path.join(wtDir, 'dist'));
				},
			);
			relatorio.baselineResultado = baseRun.res;
			const perfInt = baseRun.extra;
			if (perfInt) {
				relatorio.headResultado.performance.quadroMedioMs = perfInt.headMedianaMs;
				relatorio.headResultado.performance.quadroP95Ms = perfInt.headP95Ms;
				relatorio.headResultado.performance.iqrRazao = perfInt.iqrRazao;
				relatorio.headResultado.performance.ic95MeiaLargura = perfInt.ic95MeiaLargura;
				relatorio.headResultado.performance.intervaloRazao = perfInt.intervaloRazao;
				relatorio.headResultado.performance.folgaParaLimite = perfInt.folgaParaLimite;
				relatorio.headResultado.performance.estavelNoLimite = perfInt.estavelNoLimite;
				relatorio.headResultado.performance.aquecimentoDescartado = perfInt.aquecimentoDescartado;
				relatorio.headResultado.performance.intercaladoPares = perfInt.pares;
				relatorio.baselineResultado.performance.quadroMedioMs = perfInt.baseMedianaMs;
				relatorio.baselineResultado.performance.quadroP95Ms = perfInt.baseP95Ms;
			}

			relatorio.poseFinalVsBaseline = await compararPoseFinalComMascara(
				path.join(headRun.tagDir, '1440x900-dpr1', 'f_90.png'),
				path.join(baseRun.tagDir, '1440x900-dpr1', 'f_90.png'),
				path.join(OUT_DIR, 'mascara-pose-final.png'),
			);

			const custoRatio = perfInt
				? perfInt.custoRelativoBaseline
				: relatorio.headResultado.performance.quadroMedioMs /
					Math.max(0.01, relatorio.baselineResultado.performance.quadroMedioMs);
			relatorio.headResultado.performance.custoRelativoBaseline = Number(custoRatio.toFixed(3));
			relatorio.headResultado.performance.passou =
				relatorio.headResultado.performance.compilacoesNaDescida <= LIMIARES_Q24.compilacoesNaDescidaMax &&
				custoRatio <= LIMIARES_Q24.custoExtraFatorMax &&
				(perfInt ? perfInt.estavelNoLimite === true : true) &&
				(relatorio.headResultado.performance.piorQuadroCpu4xMs ?? 0) <= LIMIARES_Q24.piorQuadroCpu4xMaxMs;

			await montarFolhas6Regioes(
				path.join(baseRun.tagDir, '1440x900-dpr1'),
				path.join(headRun.tagDir, '1440x900-dpr1'),
				OUT_DIR,
			);

			const bChk = relatorio.baselineResultado.checks;
			relatorio.baselineReprovou1a4 =
				!bChk.criterio1RelogioHome &&
				!bChk.criterio2ContornoETopo &&
				!bChk.criterio3UmaSombraECunha &&
				!bChk.criterio4PisoContinuo;

			console.log(`[Q24] Medindo ${COMMIT_DONO} (o que o dono viu) na porta ${PORTA}...`);
			const run0981 = await rodarCommitEmWorktree(browser, COMMIT_DONO, 'dono-0981091', {
				coletarVisuais: false,
				medirCpu4x: false,
				capturarClock3Vps: false,
				incluir390Detalhado: true,
				modoRapido15: true,
			});
			relatorio.dono0981Resultado = run0981.res;
			relatorio.dono0981Reprovou = !run0981.res.checks.criterio2ContornoETopo;

			console.log(`[Q24] Medindo ${COMMIT_INTERMEDIARIO} (intermediario A-E) na porta ${PORTA}...`);
			const run6041 = await rodarCommitEmWorktree(browser, COMMIT_INTERMEDIARIO, 'interm-60411c6', {
				coletarVisuais: false,
				medirCpu4x: false,
				capturarClock3Vps: false,
				incluir390Detalhado: true,
				modoRapido15: true,
			});
			relatorio.intermediario6041Resultado = run6041.res;
			relatorio.intermediario6041Reprovou =
				!run6041.res.checks.criterio2ContornoETopo || !run6041.res.checks.criterio4PisoContinuo;

			// Folha 4x do encontro W|R: 0981091 vs 60411c6 vs agora
			await montarFolhaEncontroWR4x(
				path.join(run0981.tagDir, '1440x900-dpr1'),
				path.join(run6041.tagDir, '1440x900-dpr1'),
				path.join(headRun.tagDir, '1440x900-dpr1'),
				path.join(OUT_DIR, 'folha-encontro-wr-4x.png'),
			);
		}

		// 3. Sabotagens
		if (!PULAR_SABOTAGENS && !APENAS_HEAD) {
			console.log('[Q24] Rodando 3 sabotagens (arestaExtra, seloDeVolta, mascaraDegrau)...');
			relatorio.sabotagens = await executarSabotagens(browser);
		}

		// 4. Sondas da Rodada 4 (contorno 0..1s em 5 VPs + RT, /?futuras rede lenta, 1ª tela 5 perfis, LineMaterial fail-loud)
		if (!APENAS_HEAD) {
			relatorio.r4Sondas = await executarSondasR4(browser);
		}

		// Remove _diag se existir antes de medir tamanho total dos artefatos
		fs.rmSync(path.join(OUT_DIR, '_diag'), { recursive: true, force: true });

		let bytesArtefatos = 0;
		for (const f of fs.readdirSync(OUT_DIR)) {
			const st = fs.statSync(path.join(OUT_DIR, f));
			if (st.isFile()) bytesArtefatos += st.size;
		}
		relatorio.artefatosBytes = bytesArtefatos;

		const checksHead = Object.values(relatorio.headResultado.checks).every(Boolean);
		const perfOk = relatorio.headResultado.performance.passou !== false;
		const poseOk = relatorio.poseFinalVsBaseline ? relatorio.poseFinalVsBaseline.passou : true;
		const baseFailOk = APENAS_HEAD
			? true
			: Boolean(relatorio.baselineReprovou1a4) &&
				Boolean(relatorio.dono0981Reprovou) &&
				Boolean(relatorio.intermediario6041Reprovou);
		const sabOk = relatorio.sabotagens
			? Object.values(relatorio.sabotagens).every((s) => s.reprovouComoEsperado)
			: true;
		const r4Ok = relatorio.r4Sondas ? Boolean(relatorio.r4Sondas.passou) : true;
		relatorio.passouGeral =
			checksHead && perfOk && poseOk && baseFailOk && sabOk && r4Ok && bytesArtefatos <= LIMIARES_Q24.artefatosMaxBytes;

		fs.writeFileSync(path.join(OUT_DIR, 'resultado.json'), JSON.stringify(relatorio, null, 2));
		console.log(JSON.stringify(relatorio, null, 2));
		if (!relatorio.passouGeral) {
			process.exitCode = 1;
		}
	} finally {
		clearTimeout(watchdog);
		encerrarServidorNaPorta(PORTA, srvHead);
		await browser.close().catch(() => {});
		fs.rmSync(TMP_ROOT, { recursive: true, force: true });
	}
}

await main();
