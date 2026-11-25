import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..', '..', '..');
const require = createRequire(path.join(ROOT_DIR, 'tools', 'gauntlet', 'package.json'));
const { chromium } = require('playwright');
const sharp = require('sharp');
const pmMod = require('pixelmatch');
const pixelmatch = pmMod.default ?? pmMod;

const URL_BASE = process.env.WR_URL ?? 'http://127.0.0.1:4414';
const GERAR_VISUAIS = process.argv.includes('--gerar-visuais');
const TEMP_DIR = path.join(os.tmpdir(), `wr-analise-medir-${process.pid}`);
fs.rmSync(TEMP_DIR, { recursive: true, force: true });
fs.mkdirSync(TEMP_DIR, { recursive: true });

const VIEWPORTS = [
	{ id: '1440x900-dpr1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080-dpr1.25', width: 1920, height: 1080, dpr: 1.25, isMobile: false, hasTouch: false },
	{ id: '390x844-dpr3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
];

// Limiares sugeridos para futuro gate de regressão da entrada splash -> Quarto
export const LIMIARES_SUGERIDOS = {
	claroesBrancosTrocaRealQuadros: 0, // quadros sem faces 3D (z-index) durante 0..0.15 s em ?quarto=entrada
	deslocamentoEmendaSplashPx: 0.5, // salto máximo de centro entre último quadro da splash e t=0
	arestaExtraTopoWR_Px: 0, // linha preta extra cortando o topo W/R em t=0.017..0.50 s (malha-r-solido vs HLR)
	degrauPisoSolVsPaginaMaxRgb: 8, // soma |ΔR|+|ΔG|+|ΔB| máxima entre piso ao sol visto de fora e página #FAFAF8
	saltoMascaraR_084Pct: 0.5, // diff % entre t=0.839 e t=0.840 s
	saltoSelosTopo_018Px: 50, // pixels diferentes entre t=0.017 e t=0.019 s (selosAtivos)
	maxSegundaDiffLuminanciaSrgb: 8.0, // pico de |L(t-dt)-2L(t)+L(t+dt)| em pontos fixos fora de bordas
	variacaoEspessuraContornoTrocaPx: 1.0, // variação de largura (px) na troca HLR -> Line2 (0.045..0.115 s)
	pixelsCinzaEmTopoBranco: 0, // pixels com L < 245 dentro das faixas dos selos no topo (t=0.02..0.72 s)
	pixelsOcreNoContornoWR: 0, // pixels ocre invadindo a quina superior W/R
	pixelsCaixaEscuraVidroAntesBase: 0, // sombra de contato visível antes da base na região TraceFarm
	pixelsSombraPassaporteNoPisoVazio: 0, // mancha de sombra isolada do passaporte no piso (t=1.28..1.38 s)
	diffPoseFinalVsParadaPct: 0.0, // t=1.50 s vs /?quarto sem t
	travadaTrocaMaxMs: 50, // meta pós-Q2 na troca splash -> Quarto
};

function lum(r, g, b) {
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

// Reproduz exatamente a projeção determinística de src/scripts/quarto/camera.ts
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

	return {
		t,
		w,
		h,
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
	};
}

function projetarMundo(cam, pt) {
	const dx = pt[0] - cam.pos[0];
	const dy = pt[1] - cam.pos[1];
	const dz = pt[2] - cam.pos[2];
	const xc = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
	const yc = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
	const depth = -(dx * cam.back[0] + dy * cam.back[1] + dz * cam.back[2]);
	if (depth <= 0.02) return null;
	const nx = xc / (depth * cam.tanM * cam.aspect);
	const ny = yc / (depth * cam.tanM);
	const px = (nx * 0.5 + 0.5) * cam.w - (cam.offsetWeight > 1e-6 ? cam.viewOffsetX : 0);
	const py = (0.5 - ny * 0.5) * cam.h - (cam.offsetWeight > 1e-6 ? cam.viewOffsetY : 0);
	return [px, py];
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
			s += lum(data[i], data[i + 1], data[i + 2]);
		}
	}
	return s / 9;
}

function medirPerfilAresta(raw, x0, y0, nx, ny) {
	const { data, info } = raw;
	const w = info.width;
	const h = info.height;
	let widthDark = 0;
	let minL = 255;
	let brightInside = 0;
	const vals = [];
	for (let s = -9; s <= 9; s += 0.5) {
		const px = Math.round(x0 + nx * s);
		const py = Math.round(y0 + ny * s);
		if (px < 0 || px >= w || py < 0 || py >= h) continue;
		const i = (py * w + px) * 4;
		const l = lum(data[i], data[i + 1], data[i + 2]);
		vals.push(l);
		if (l < minL) minL = l;
		if (l < 150) widthDark += 0.5;
	}
	// pixels claros entre dois escuros no perfil
	let viuEscuro1 = false;
	let viuClaroMeio = false;
	for (const v of vals) {
		if (v < 120 && !viuEscuro1) viuEscuro1 = true;
		else if (viuEscuro1 && v > 200) viuClaroMeio = true;
		else if (viuClaroMeio && v < 120) brightInside++;
	}
	return { widthDark: Number(widthDark.toFixed(1)), minL: Number(minL.toFixed(1)), brightInside };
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

async function montarCurvasPng(dados, saidaPath) {
	const W = 1760;
	const H = 1140;
	const mX = 64;
	const mY = 58;
	const pW = 790;
	const pH = 440;
	const gapX = 52;
	const gapY = 95;

	const panels = [
		{ x: mX, y: mY + 25, title: 'A. Detector (a): Luminância fixa & 2ª diferença (Δ²L) + Diff entre quadros' },
		{ x: mX + pW + gapX, y: mY + 25, title: 'B. Detector (b): Espessura e cor do contorno preto (média de 8 arestas)' },
		{ x: mX, y: mY + 25 + pH + gapY, title: 'C. Detector (c): Cunha da quina (FD) & Escala do shadow map no piso' },
		{ x: mX + pW + gapX, y: mY + 25 + pH + gapY, title: 'D. Detector (d): Pixels anômalos & Troca real (CDP screencast)' },
	];

	const toX = (p, t) => p.x + 52 + (t / 1.5) * (pW - 72);
	const toY = (p, val, minV, maxV) => p.y + pH - 42 - ((val - minV) / Math.max(1e-6, maxV - minV)) * (pH - 80);

	const pathFrom = (pts) => {
		const valid = pts.filter((pt) => pt !== null);
		if (valid.length === 0) return '';
		return valid.map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`).join('');
	};

	const els = [];
	els.push(`<rect width="100%" height="100%" fill="#F7F7F3"/>`);
	els.push(`<text x="${mX}" y="38" font-family="Segoe UI, Arial" font-size="22" font-weight="700" fill="#171717">Análise quadro a quadro (?vitrines=sobem) — Curvas dos detectores numéricos (t = 0 .. 1,50 s)</text>`);

	for (const p of panels) {
		els.push(`<rect x="${p.x}" y="${p.y}" width="${pW}" height="${pH}" fill="#FFFFFF" stroke="#D4D4CE" stroke-width="1"/>`);
		els.push(`<text x="${p.x + 12}" y="${p.y + 24}" font-family="Segoe UI, Arial" font-size="14" font-weight="700" fill="#171717">${escXml(p.title)}</text>`);
		// eixos e grade temporal
		for (const ts of [0, 0.3, 0.6, 0.9, 1.2, 1.5]) {
			const gx = toX(p, ts);
			els.push(`<line x1="${gx}" y1="${p.y + 38}" x2="${gx}" y2="${p.y + pH - 42}" stroke="#EEEEEC" stroke-width="1"/>`);
			els.push(`<text x="${gx}" y="${p.y + pH - 22}" text-anchor="middle" font-family="Consolas, monospace" font-size="11" fill="#555">${ts.toFixed(1)}s</text>`);
		}
		// marcas verticais dos marcos
		for (const [tm, col, lbl] of [
			[0.045, '#8A8A84', '0,045'],
			[0.115, '#8A8A84', '0,115'],
			[0.74, '#D97706', '0,74'],
			[0.84, '#DC2626', '0,84'],
			[1.28, '#2563EB', '1,28'],
		]) {
			const mx = toX(p, tm);
			els.push(`<line x1="${mx}" y1="${p.y + 38}" x2="${mx}" y2="${p.y + pH - 42}" stroke="${col}" stroke-dasharray="4 3" stroke-width="1" opacity="0.7"/>`);
		}
	}

	// Painel A: Luminância (0..260) + diff % (escala x18)
	const pA = panels[0];
	for (const lv of [0, 128, 255]) {
		const yy = toY(pA, lv, 0, 260);
		els.push(`<line x1="${pA.x + 52}" y1="${yy}" x2="${pA.x + pW - 20}" y2="${yy}" stroke="#F0F0EC" stroke-width="1"/>`);
		els.push(`<text x="${pA.x + 46}" y="${yy + 4}" text-anchor="end" font-family="Consolas, monospace" font-size="10" fill="#666">${lv}</text>`);
	}
	const ptsCunha = dados.serieTemporal.map((d) => (d.lumCunhaFD !== null ? [toX(pA, d.t), toY(pA, d.lumCunhaFD, 0, 260)] : null));
	const ptsPiso = dados.serieTemporal.map((d) => (d.lumPisoR !== null ? [toX(pA, d.t), toY(pA, d.lumPisoR, 0, 260)] : null));
	const ptsDiff = dados.serieTemporal.map((d) => [toX(pA, d.t), toY(pA, Math.min(260, d.frameDiffPct * 18), 0, 260)]);
	els.push(`<path d="${pathFrom(ptsCunha)}" fill="none" stroke="#1D4ED8" stroke-width="2.2"/>`);
	els.push(`<path d="${pathFrom(ptsPiso)}" fill="none" stroke="#059669" stroke-width="2"/>`);
	els.push(`<path d="${pathFrom(ptsDiff)}" fill="none" stroke="#DC2626" stroke-width="1.8"/>`);
	// Pico 0.84s
	const d084 = dados.serieTemporal[51];
	els.push(`<circle cx="${toX(pA, d084.t)}" cy="${toY(pA, Math.min(260, d084.frameDiffPct * 18), 0, 260)}" r="5" fill="#DC2626"/>`);
	els.push(`<text x="${toX(pA, 0.84) + 6}" y="${toY(pA, Math.min(260, d084.frameDiffPct * 18), 0, 260) - 4}" font-family="Consolas, monospace" font-size="11" fill="#B91C1C">salto máscara R (t=0,84s: ${d084.frameDiffPct.toFixed(1)}%)</text>`);
	els.push(`<text x="${toX(pA, 0.32)}" y="${toY(pA, 195, 0, 260) - 10}" font-family="Segoe UI, Arial" font-size="11" fill="#1D4ED8">cunha FD sobe com sol cruzando X=0</text>`);
	els.push(`<text x="${pA.x + 60}" y="${pA.y + 46}" font-family="Segoe UI, Arial" font-size="11" fill="#171717">Azul: L(FD cunha) · Verde: L(Piso centro) · Vermelho: diff entre quadros (×18)</text>`);

	// Painel B: Espessura contorno (0..12 px) e minL (0..255)
	const pB = panels[1];
	for (const lv of [0, 4, 8, 12]) {
		const yy = toY(pB, lv, 0, 12);
		els.push(`<line x1="${pB.x + 52}" y1="${yy}" x2="${pB.x + pW - 20}" y2="${yy}" stroke="#F0F0EC" stroke-width="1"/>`);
		els.push(`<text x="${pB.x + 46}" y="${yy + 4}" text-anchor="end" font-family="Consolas, monospace" font-size="10" fill="#666">${lv}px</text>`);
	}
	const ptsW = dados.serieTemporal.filter((d) => d.t <= 0.9).map((d) => [toX(pB, d.t), toY(pB, d.contornoLarguraMedia, 0, 12)]);
	const ptsMinL = dados.serieTemporal.filter((d) => d.t <= 0.9).map((d) => [toX(pB, d.t), toY(pB, (d.contornoMinLMedia / 255) * 12, 0, 12)]);
	els.push(`<path d="${pathFrom(ptsW)}" fill="none" stroke="#171717" stroke-width="2.4"/>`);
	els.push(`<path d="${pathFrom(ptsMinL)}" fill="none" stroke="#D97706" stroke-width="2"/>`);
	els.push(`<circle cx="${toX(pB, 0.1)}" cy="${toY(pB, dados.serieTemporal[6].contornoLarguraMedia, 0, 12)}" r="4.5" fill="#DC2626"/>`);
	els.push(`<text x="${toX(pB, 0.12)}" y="${toY(pB, dados.serieTemporal[6].contornoLarguraMedia, 0, 12) - 8}" font-family="Consolas, monospace" font-size="11" fill="#B91C1C">troca HLR→Line2 (0,045..0,115s): cai ${dados.serieTemporal[0].contornoLarguraMedia.toFixed(1)}→${dados.serieTemporal[7].contornoLarguraMedia.toFixed(1)}px</text>`);
	els.push(`<text x="${pB.x + 60}" y="${pB.y + 46}" font-family="Segoe UI, Arial" font-size="11" fill="#171717">Preto: largura média 8 arestas (0..12 px) · Ocre: minL normalizada</text>`);

	// Painel C: Cunha % (0..100%) e texel shadow map (0..1 mm -> x100)
	const pC = panels[2];
	for (const lv of [0, 25, 50, 75, 100]) {
		const yy = toY(pC, lv, 0, 100);
		els.push(`<line x1="${pC.x + 52}" y1="${yy}" x2="${pC.x + pW - 20}" y2="${yy}" stroke="#F0F0EC" stroke-width="1"/>`);
		els.push(`<text x="${pC.x + 46}" y="${yy + 4}" text-anchor="end" font-family="Consolas, monospace" font-size="10" fill="#666">${lv}%</text>`);
	}
	const ptsWedge = dados.serieTemporal.filter((d) => d.t <= 0.75).map((d) => [toX(pC, d.t), toY(pC, d.cunhaPct, 0, 100)]);
	const ptsTexel = dados.serieTemporal.map((d) => [toX(pC, d.t), toY(pC, d.texelSombraMm * 100, 0, 100)]);
	els.push(`<path d="${pathFrom(ptsWedge)}" fill="none" stroke="#7C3AED" stroke-width="2.4"/>`);
	els.push(`<path d="${pathFrom(ptsTexel)}" fill="none" stroke="#0284C7" stroke-width="2.2"/>`);
	const dMinW = dados.serieTemporal.filter((d) => d.t >= 0.25 && d.t <= 0.72).reduce((a, b) => (b.cunhaPct < a.cunhaPct ? b : a));
	els.push(`<text x="${toX(pC, dMinW.t - 0.08)}" y="${toY(pC, dMinW.cunhaPct, 0, 100) + 18}" font-family="Consolas, monospace" font-size="11" fill="#6D28D9">contraste cai 100→${Math.round(dMinW.cunhaPct)}% (t≈${dMinW.t.toFixed(2).replace('.', ',')}s)</text>`);
	els.push(`<text x="${toX(pC, 0.85)}" y="${toY(pC, 80, 0, 100)}" font-family="Consolas, monospace" font-size="11" fill="#0369A1">texel 0,46→0,75 mm (+61%)</text>`);
	els.push(`<text x="${pC.x + 60}" y="${pC.y + 42}" font-family="Segoe UI, Arial" font-size="11" fill="#171717">Roxo: contraste da cunha na quina FD (%) · Ciano: texel shadow map (×100 mm)</text>`);

	// Painel D: Pixels anômalos + Degrau do piso vs #FAFAF8 + Timeline CDP real
	const pD = panels[3];
	const maxAnom = Math.max(200, dados.maxSeloCinzaPx * 100, dados.maxVitrineAnomaliaPx, dados.maxDegrauPisoRgb * 400) * 1.15;
	for (const frac of [0, 0.5, 1]) {
		const lv = Math.round(maxAnom * frac);
		const yy = toY(pD, lv, 0, maxAnom);
		els.push(`<line x1="${pD.x + 52}" y1="${yy}" x2="${pD.x + pW - 20}" y2="${yy}" stroke="#F0F0EC" stroke-width="1"/>`);
		els.push(`<text x="${pD.x + 46}" y="${yy + 4}" text-anchor="end" font-family="Consolas, monospace" font-size="10" fill="#666">${lv}</text>`);
	}
	const ptsSeam = dados.serieTemporal.map((d) => [toX(pD, d.t), toY(pD, d.seloCinzaPx * 100, 0, maxAnom)]);
	const ptsPisoStep = dados.serieTemporal.map((d) => [toX(pD, d.t), toY(pD, d.degrauPisoRgb * 400, 0, maxAnom)]);
	const ptsVitCaixa = dados.serieTemporal.map((d) => [toX(pD, d.t), toY(pD, d.vitrineAnomaliaPx, 0, maxAnom)]);
	els.push(`<path d="${pathFrom(ptsSeam)}" fill="none" stroke="#DC2626" stroke-width="2.0"/>`);
	els.push(`<path d="${pathFrom(ptsPisoStep)}" fill="none" stroke="#D97706" stroke-width="2.2"/>`);
	els.push(`<path d="${pathFrom(ptsVitCaixa)}" fill="none" stroke="#0D9488" stroke-width="2.2"/>`);
	els.push(`<text x="${toX(pD, 0.14)}" y="${toY(pD, dados.maxSeloCinzaPx * 100, 0, maxAnom) - 8}" font-family="Consolas, monospace" font-size="10.5" fill="#B91C1C">selos/WR (pico ${dados.maxSeloCinzaPx}px)</text>`);
	els.push(`<text x="${toX(pD, 0.56)}" y="${toY(pD, dados.maxDegrauPisoRgb * 400, 0, maxAnom) - 8}" font-family="Consolas, monospace" font-size="10.5" fill="#B45309">piso sol×#FAFAF8 (pico ΔRGB ${dados.maxDegrauPisoRgb})</text>`);
	els.push(`<text x="${toX(pD, 0.96)}" y="${toY(pD, dados.maxVitrineAnomaliaPx, 0, maxAnom) + 14}" font-family="Consolas, monospace" font-size="10.5" fill="#0F766E">tampa/caixa/passaporte</text>`);
	// Barra real-time no topo do painel D
	const rtY = pD.y + 62;
	els.push(`<rect x="${toX(pD, 0)}" y="${rtY}" width="${toX(pD, 0.115) - toX(pD, 0)}" height="16" fill="#FEE2E2" stroke="#DC2626"/>`);
	els.push(`<text x="${toX(pD, 0.125)}" y="${rtY + 12}" font-family="Consolas, monospace" font-size="11" fill="#991B1B">Tempo real: travada ~${dados.rtResumo.travadaMediaMs}ms + clarão branco 0→0,115s (${dados.rtResumo.claroesMediaQuadros} quadros)</text>`);
	els.push(`<text x="${pD.x + 60}" y="${pD.y + 46}" font-family="Segoe UI, Arial" font-size="11" fill="#171717">Verm.: cinza selos (×100px) · Ocre: piso sol×#FAFAF8 (×400 ΔRGB) · Teal: vitrines (px)</text>`);

	const svgBuf = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${els.join('')}</svg>`);
	await sharp(svgBuf).png({ compressionLevel: 9 }).toFile(saidaPath);
}

async function montarDefeitosPng(capturas, saidaPath) {
	// 14 defeitos em 7 linhas × 2 defeitos por linha; cada defeito = 3 quadros (antes, durante, depois) de 250×205
	const cellW = 240;
	const cellH = 195;
	const pad = 8;
	const gapGrupo = 20;
	const labelH = 20;
	const titleDefH = 24;
	const headerH = 44;

	async function cropZoom(fpath, rect, zoomNearest = true) {
		const meta = await sharp(fpath).metadata();
		const left = Math.max(0, Math.min(meta.width - rect.w, rect.x));
		const top = Math.max(0, Math.min(meta.height - rect.h, rect.y));
		const w = Math.min(rect.w, meta.width - left);
		const h = Math.min(rect.h, meta.height - top);
		return sharp(fpath)
			.extract({ left, top, width: w, height: h })
			.resize(cellW, cellH, {
				fit: 'contain',
				kernel: zoomNearest ? 'nearest' : 'lanczos3',
				background: { r: 245, g: 245, b: 240, alpha: 1 },
			})
			.png()
			.toBuffer();
	}

	const f = (vp, k) => path.join(TEMP_DIR, vp, `f_${String(k).padStart(2, '0')}.png`);
	const rt = (idx) => path.join(TEMP_DIR, 'rt1', `cdp_${String(idx).padStart(3, '0')}.png`);
	const sp = path.join(TEMP_DIR, 'splash_260.png');
	const topo = (t) => path.join(TEMP_DIR, `topo_${t}.png`);

	const defs = [
		{
			titulo: '#1 Clarão branco real (z-index · t=0..0,115s)',
			itens: [
				{ file: rt(capturas.rtStall - 1), rect: { x: 520, y: 240, w: 400, h: 360 }, lbl: 'Antes: splash fim' },
				{ file: rt(capturas.rtStall + 1), rect: { x: 520, y: 240, w: 400, h: 360 }, lbl: 'Durante: só linhas/branco' },
				{ file: rt(capturas.rtPosClarão), rect: { x: 520, y: 240, w: 400, h: 360 }, lbl: 'Depois: estalo 0,115s' },
			],
		},
		{
			titulo: '#2 Salto +7px na emenda (gutter · t=0s)',
			itens: [
				{ file: sp, rect: { x: 640, y: 260, w: 220, h: 180 }, lbl: 'Splash 2,60s (x0=715)' },
				{ file: f('1440x900-dpr1', 0), rect: { x: 640, y: 260, w: 220, h: 180 }, lbl: 'Quarto t=0 (x0=722)' },
				{ file: f('1440x900-dpr1', 1), rect: { x: 640, y: 260, w: 220, h: 180 }, lbl: 'Após t=0,017s' },
			],
		},
		{
			titulo: '#3 R bugando no W: linha extra topo, pé e quina',
			itens: [
				{ file: f('1440x900-dpr1', 0), rect: { x: 650, y: 360, w: 140, h: 110 }, lbl: 't=0,000s (HLR topo liso)' },
				{ file: f('1440x900-dpr1', 2), rect: { x: 650, y: 360, w: 140, h: 110 }, lbl: 't=0,033s (linha corta W/R)' },
				{ file: f('1440x900-dpr1', 7), rect: { x: 755, y: 545, w: 180, h: 145 }, lbl: 't=0,117s (falha pé do R)' },
			],
		},
		{
			titulo: '#4 Duas sombras + cunha some (t=0,12..0,72s)',
			itens: [
				{ file: f('1440x900-dpr1', 7), rect: { x: 650, y: 255, w: 140, h: 120 }, lbl: 't=0,117s (só splash)' },
				{ file: f('1440x900-dpr1', 18), rect: { x: 650, y: 255, w: 140, h: 120 }, lbl: 't=0,300s (2 sombras)' },
				{ file: f('1440x900-dpr1', 36), rect: { x: 650, y: 255, w: 140, h: 120 }, lbl: 't=0,600s (cunha sumiu)' },
			],
		},
		{
			titulo: '#5 Riscos cinza topo + contorno roído (t=0,018..0,72s)',
			itens: [
				{ file: f('1440x900-dpr1', 1), rect: { x: 560, y: 280, w: 110, h: 90 }, lbl: 't=0,017s (limpo)' },
				{ file: f('1440x900-dpr1', 7), rect: { x: 560, y: 280, w: 110, h: 90 }, lbl: 't=0,117s (roído 4x)' },
				{ file: f('1440x900-dpr1', 18), rect: { x: 560, y: 280, w: 110, h: 90 }, lbl: 't=0,300s (selo cinza)' },
			],
		},
		{
			titulo: '#6 Caixa escura no vidro TraceFarm (t=1,14..1,30s)',
			itens: [
				{ file: f('1440x900-dpr1', 72), rect: { x: 685, y: 715, w: 220, h: 180 }, lbl: 't=1,200s (tampa no chão)' },
				{ file: f('1440x900-dpr1', 75), rect: { x: 690, y: 695, w: 220, h: 180 }, lbl: 't=1,250s (sombra dentro)' },
				{ file: f('1440x900-dpr1', 81), rect: { x: 695, y: 580, w: 230, h: 190 }, lbl: 't=1,350s (base cobriu)' },
			],
		},
		{
			titulo: '#7 Piso creme dentro vs #FAFAF8 fora e corte reto',
			itens: [
				{ file: f('1440x900-dpr1', 30), rect: { x: 705, y: 560, w: 210, h: 165 }, lbl: 't=0,500s (vao R: ΔRGB=16)' },
				{ file: f('1440x900-dpr1', 51), rect: { x: 515, y: 585, w: 240, h: 195 }, lbl: 't=0,850s (porta ΔRGB=32)' },
				{ file: f('1440x900-dpr1', 57), rect: { x: 350, y: 710, w: 250, h: 190 }, lbl: 't=0,950s (degrau soleira)' },
			],
		},
		{
			titulo: '#8 Estouro máscara do R (t=0,840s)',
			itens: [
				{ file: f('1440x900-dpr1', 50), rect: { x: 640, y: 200, w: 520, h: 420 }, lbl: 't=0,833s (mascarado)' },
				{ file: f('1440x900-dpr1', 51), rect: { x: 640, y: 200, w: 520, h: 420 }, lbl: 't=0,850s (parede estoura)' },
				{ file: f('1440x900-dpr1', 53), rect: { x: 640, y: 200, w: 520, h: 420 }, lbl: 't=0,883s (assentado)' },
			],
		},
		{
			titulo: '#9 Tampa vidro no piso antes da peça (t=0,98..1,24s)',
			itens: [
				{ file: f('1440x900-dpr1', 60), rect: { x: 540, y: 715, w: 220, h: 180 }, lbl: 't=1,000s (antes)' },
				{ file: f('1440x900-dpr1', 62), rect: { x: 540, y: 715, w: 220, h: 180 }, lbl: 't=1,033s (tampa SETAC²)' },
				{ file: f('1440x900-dpr1', 66), rect: { x: 530, y: 580, w: 220, h: 180 }, lbl: 't=1,100s (peça sobe)' },
			],
		},
		{
			titulo: '#10 Sombra do Objeto-símbolo no ar (t=1,28..1,40s)',
			itens: [
				{ file: f('1440x900-dpr1', 76), rect: { x: 700, y: 410, w: 220, h: 180 }, lbl: 't=1,267s (sem mancha)' },
				{ file: f('1440x900-dpr1', 79), rect: { x: 700, y: 410, w: 220, h: 180 }, lbl: 't=1,317s (mancha no piso)' },
				{ file: f('1440x900-dpr1', 86), rect: { x: 700, y: 410, w: 220, h: 180 }, lbl: 't=1,433s (pousado)' },
			],
		},
		{
			titulo: '#11 Fiapo ocre, topos e cantos cortados (0,85..1,02s)',
			itens: [
				{ file: f('1440x900-dpr1', 54), rect: { x: 960, y: 250, w: 480, h: 390 }, lbl: 't=0,900s (canto R)' },
				{ file: f('1440x900-dpr1', 56), rect: { x: 960, y: 250, w: 480, h: 390 }, lbl: 't=0,933s (fiapo R dir)' },
				{ file: f('1440x900-dpr1', 58), rect: { x: 0, y: 250, w: 480, h: 390 }, lbl: 't=0,967s (lateral clara)' },
			],
		},
		{
			titulo: '#12 Contorno duplo e serrilhado (0,045..0,72s)',
			itens: [
				{ file: f('1440x900-dpr1', 0), rect: { x: 645, y: 310, w: 100, h: 85 }, lbl: 't=0,000s (HLR liso)' },
				{ file: f('1440x900-dpr1', 4), rect: { x: 645, y: 310, w: 100, h: 85 }, lbl: 't=0,067s (duplo HLR+L2)' },
				{ file: f('1440x900-dpr1', 7), rect: { x: 645, y: 310, w: 100, h: 85 }, lbl: 't=0,117s (Line2 serrilha)' },
			],
		},
		{
			titulo: '#13 Sombra piso estica/muda texel (0,60..1,40s)',
			itens: [
				{ file: topo('0.60'), rect: { x: 240, y: 60, w: 960, h: 780 }, lbl: 'topo t=0,60s (0,46mm)' },
				{ file: topo('0.90'), rect: { x: 240, y: 60, w: 960, h: 780 }, lbl: 'topo t=0,90s (esticando)' },
				{ file: topo('1.30'), rect: { x: 240, y: 60, w: 960, h: 780 }, lbl: 'topo t=1,30s (0,75mm)' },
			],
		},
		{
			titulo: '#14 Degraus SETAC² · #15 Dente ocre · #16 Vidro/halo',
			itens: [
				{ file: f('1440x900-dpr1', 90), rect: { x: 530, y: 455, w: 140, h: 115 }, lbl: '#14 SETAC² t=1,50s' },
				{ file: f('1440x900-dpr1', 7), rect: { x: 705, y: 430, w: 85, h: 75 }, lbl: '#15 Dente ocre W-R' },
				{ file: f('1440x900-dpr1', 90), rect: { x: 760, y: 405, w: 175, h: 145 }, lbl: '#16 Borda vidro/halo' },
			],
		},
	];

	const groupW = 3 * cellW + 2 * pad;
	const totalW = pad + 2 * groupW + gapGrupo + pad;
	const rowH = titleDefH + cellH + labelH + pad;
	const rows = Math.ceil(defs.length / 2);
	const totalH = headerH + pad + rows * rowH;

	const composites = [];
	const texts = [
		`<rect width="100%" height="100%" fill="#F5F5F0"/>`,
		`<text x="${pad}" y="28" font-family="Segoe UI, Arial" font-size="18" font-weight="700" fill="#171717">Defeitos da entrada splash → Quarto (?vitrines=sobem) — ampliação 3x–5x (antes / durante / depois)</text>`,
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
			const buf = await cropZoom(it.file, it.rect, true);
			composites.push({ input: buf, left: cx, top: cy });
			texts.push(`<rect x="${cx}" y="${cy}" width="${cellW}" height="${cellH}" fill="none" stroke="#C8C8C0" stroke-width="1"/>`);
			texts.push(`<rect x="${cx}" y="${cy + cellH}" width="${cellW}" height="${labelH}" fill="#E6E6E0"/>`);
			texts.push(`<text x="${cx + 4}" y="${cy + cellH + 14}" font-family="Consolas, monospace" font-size="10.5" fill="#171717">${escXml(it.lbl)}</text>`);
		}
	}

	const svgBuf = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${texts.join('')}</svg>`);
	await sharp(svgBuf).composite(composites).png({ compressionLevel: 9 }).toFile(saidaPath);
}

async function executarMedicao() {
	const browser = await chromium.launch({
		channel: 'chrome',
		headless: true,
		args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
	});

	const relatorio = {
		url: URL_BASE,
		limiaresSugeridos: LIMIARES_SUGERIDOS,
		viewports: {},
		emendaSplash: {},
		pontosCorte: {},
		tempoReal: { execucoes: [] },
		serieTemporal: [],
	};

	try {
		// 1. Tempo fixo (91 quadros) nos 3 viewports + pose parada
		for (const vp of VIEWPORTS) {
			const vpDir = path.join(TEMP_DIR, vp.id);
			fs.mkdirSync(vpDir, { recursive: true });
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			await page.goto(`${URL_BASE}/?quarto&t=0&vitrines=sobem`, { waitUntil: 'load' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);

			for (let k = 0; k <= 90; k++) {
				const t = k / 60;
				await page.evaluate((tSeg) => window.__wrQuarto.seek(tSeg), t);
				await aguardar2Raf(page);
				await page.screenshot({ path: path.join(vpDir, `f_${String(k).padStart(2, '0')}.png`) });
			}

			// Pose parada (/?quarto&vitrines=sobem sem t)
			const pageStop = await ctx.newPage();
			await pageStop.goto(`${URL_BASE}/?quarto&vitrines=sobem`, { waitUntil: 'load' });
			await pageStop.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(pageStop);
			const bufStop = await pageStop.screenshot();
			const rStop = await decodificarRaw(bufStop);
			const r90 = await decodificarRaw(path.join(vpDir, 'f_90.png'));
			const diffStop = pixelmatch(r90.data, rStop.data, null, r90.info.width, r90.info.height, { threshold: 0.05 });

			relatorio.viewports[vp.id] = {
				quadros: 91,
				poseFinalVsParadaDiffPx: diffStop,
				poseFinalVsParadaPct: Number(((diffStop / (r90.info.width * r90.info.height)) * 100).toFixed(4)),
			};
			await ctx.close();
		}

		// 2. Emenda splash -> Quarto (1440x900 e 390x844) + pontos exatos de corte (0.018, 0.067, 0.84)
		for (const vp of [VIEWPORTS[0], VIEWPORTS[2]]) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			await page.goto(`${URL_BASE}/?debug=t4`, { waitUntil: 'load' });
			await page.waitForFunction(() => Boolean(window.__wrT4Bench), undefined, { timeout: 15000 });
			await page.evaluate(() => {
				window.__wrT4Bench.seek(2.6);
				document.querySelectorAll('aside').forEach((e) => (e.style.display = 'none'));
			});
			await aguardar2Raf(page);
			const splashBuf = await page.screenshot();
			if (vp.id === '1440x900-dpr1') {
				fs.writeFileSync(path.join(TEMP_DIR, 'splash_260.png'), splashBuf);
			}
			const rSp = await decodificarRaw(splashBuf);
			const rQ0 = await decodificarRaw(path.join(TEMP_DIR, vp.id, 'f_00.png'));
			const bSp = bboxOcre(rSp);
			const bQ0 = bboxOcre(rQ0);
			const diffSpQ0 = pixelmatch(rSp.data, rQ0.data, null, rSp.info.width, rSp.info.height, { threshold: 0.05 });
			relatorio.emendaSplash[vp.id] = {
				diffPx: diffSpQ0,
				diffPct: Number(((diffSpQ0 / (rSp.info.width * rSp.info.height)) * 100).toFixed(4)),
				deslocamentoX_Px: (bQ0.x0 - bSp.x0) / vp.dpr,
				bboxSplashX0: bSp.x0,
				bboxQuartoX0: bQ0.x0,
			};
			await ctx.close();
		}

		// Pontos exatos de transição + capturas de topo do piso em 1440x900
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			await page.goto(`${URL_BASE}/?quarto&t=0&vitrines=sobem`, { waitUntil: 'load' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });

			const medirPar = async (tA, tB) => {
				await page.evaluate((t) => window.__wrQuarto.seek(t), tA);
				await aguardar2Raf(page);
				const a = (await decodificarRaw(await page.screenshot())).data;
				await page.evaluate((t) => window.__wrQuarto.seek(t), tB);
				await aguardar2Raf(page);
				const b = (await decodificarRaw(await page.screenshot())).data;
				return pixelmatch(a, b, null, 1440, 900, { threshold: 0.02 });
			};
			relatorio.pontosCorte.selosAtivos_017_019_px = await medirPar(0.017, 0.019);
			relatorio.pontosCorte.mascaraR_839_840_px = await medirPar(0.839, 0.84);
			relatorio.pontosCorte.mascaraR_839_840_pct = Number(
				((relatorio.pontosCorte.mascaraR_839_840_px / (1440 * 900)) * 100).toFixed(4),
			);

			// HLR vs só Line2 em t = 0.067 s
			await page.evaluate(() => window.__wrQuarto.seek(0.067));
			await aguardar2Raf(page);
			const comHlr = (await decodificarRaw(await page.screenshot())).data;
			await page.evaluate(() => {
				const s = document.querySelector('[data-quarto-hlr]');
				if (s) s.style.display = 'none';
			});
			await aguardar2Raf(page);
			const semHlr = (await decodificarRaw(await page.screenshot())).data;
			relatorio.pontosCorte.hlrVsLine2_t0067_px = pixelmatch(comHlr, semHlr, null, 1440, 900, { threshold: 0.05 });

			if (GERAR_VISUAIS) {
				await page.goto(`${URL_BASE}/?quarto&vazio&t=0&vitrines=sobem`, { waitUntil: 'load' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
				await aguardar2Raf(page);
				await page.evaluate(() => window.__wrQuarto.definirModoCamera('topo'));
				await aguardar2Raf(page);
				for (const tk of ['0.60', '0.90', '1.30']) {
					await page.evaluate((t) => window.__wrQuarto.seek(t), Number(tk));
					await aguardar2Raf(page);
					await page.screenshot({ path: path.join(TEMP_DIR, `topo_${tk}.png`) });
				}
			}
			await ctx.close();
		}

		// 3. Reprodução em tempo real (/?quarto=entrada&vitrines=sobem), 3 vezes via CDP screencast
		let rt1StallIdx = 1;
		let rt1PosClarão = 12;
		for (let run = 1; run <= 3; run++) {
			const runDir = path.join(TEMP_DIR, `rt${run}`);
			fs.mkdirSync(runDir, { recursive: true });
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			const cdp = await ctx.newCDPSession(page);
			const quadrosCdp = [];
			cdp.on('Page.screencastFrame', async (ev) => {
				const idx = quadrosCdp.length;
				const fpath = path.join(runDir, `cdp_${String(idx).padStart(3, '0')}.png`);
				if (GERAR_VISUAIS && run === 1) {
					fs.writeFileSync(fpath, Buffer.from(ev.data, 'base64'));
				}
				quadrosCdp.push({ idx, ts: ev.metadata.timestamp, buf: Buffer.from(ev.data, 'base64') });
				await cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {});
			});
			await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
			await page.goto(`${URL_BASE}/?quarto=entrada&vitrines=sobem`, { waitUntil: 'load' });
			await page.waitForFunction(() => window.__wrQuarto?.obterEstado?.().concluida === true, undefined, { timeout: 25000 });
			await new Promise((r) => setTimeout(r, 150));
			await cdp.send('Page.stopScreencast');

			// Identifica a travada > 140 ms da troca splash -> Quarto e quadros brancos/sem ocre na janela [stall..stall+20]
			let stallIdx = -1;
			let maxStallMs = 0;
			let duplicados = 0;
			let prevRaw = null;
			for (let i = 0; i < quadrosCdp.length; i++) {
				if (i > 0) {
					const dtMs = (quadrosCdp[i].ts - quadrosCdp[i - 1].ts) * 1000;
					if (i > 40 && dtMs > 140 && dtMs > maxStallMs) {
						maxStallMs = dtMs;
						stallIdx = i;
					}
				}
				const curRaw = await decodificarRaw(quadrosCdp[i].buf);
				if (prevRaw) {
					const diff = pixelmatch(prevRaw.data, curRaw.data, null, 1440, 900, { threshold: 0.02 });
					if (diff === 0) duplicados++;
				}
				prevRaw = curRaw;
			}
			if (run === 1 && stallIdx > 0) rt1StallIdx = stallIdx;

			let claroes = 0;
			let primeiroDepois = stallIdx + 12;
			if (stallIdx > 0) {
				for (let i = stallIdx; i < Math.min(quadrosCdp.length, stallIdx + 35); i++) {
					const sub = await sharp(quadrosCdp[i].buf)
						.extract({ left: 520, top: 230, width: 400, height: 420 })
						.ensureAlpha()
						.raw()
						.toBuffer({ resolveWithObject: true });
					if (bboxOcre(sub).count < 50) {
						claroes++;
					} else if (i > stallIdx + 1 && primeiroDepois === stallIdx + 12) {
						primeiroDepois = i;
					}
				}
			}
			if (run === 1) rt1PosClarão = Math.min(quadrosCdp.length - 1, primeiroDepois + 1);

			relatorio.tempoReal.execucoes.push({
				run,
				quadrosCdp: quadrosCdp.length,
				travadaTrocaMs: Number(maxStallMs.toFixed(1)),
				quadrosClaroesBrancos: claroes,
				quadrosDuplicadosCdp: duplicados,
			});
			await ctx.close();
		}

		const claroesLista = relatorio.tempoReal.execucoes.map((r) => r.quadrosClaroesBrancos);
		const travadasLista = relatorio.tempoReal.execucoes.map((r) => r.travadaTrocaMs);
		relatorio.tempoReal.resumo = {
			claroesMediaQuadros: Number((claroesLista.reduce((a, b) => a + b, 0) / claroesLista.length).toFixed(1)),
			travadaMediaMs: Math.round(travadasLista.reduce((a, b) => a + b, 0) / travadasLista.length),
		};

		// 4. Detectores numéricos (a), (b), (c), (d) sobre os 91 quadros de 1440x900
		const dir1440 = path.join(TEMP_DIR, '1440x900-dpr1');
		const raws1440 = [];
		for (let k = 0; k <= 90; k++) {
			raws1440.push(await decodificarRaw(path.join(dir1440, `f_${String(k).padStart(2, '0')}.png`)));
		}

		const Arestas8 = [
			{ nome: 'Topo_Back_Esq', p: [-0.5, 0.5, -0.25], dir: [0, 1] },
			{ nome: 'Topo_Back_Dir', p: [-0.15, 0.5, -0.5], dir: [0, 1] },
			{ nome: 'Quina_Fundo_Vert', p: [-0.365, 0.15, -0.365], dir: [1, 0] },
			{ nome: 'Quina_Frente_Vert', p: [0.5, 0.0, 0.5], dir: [1, 0] },
			{ nome: 'Topo_W_Frente', p: [-0.35, 0.5, 0.5], dir: [0, 1] },
			{ nome: 'Topo_R_Frente', p: [0.5, 0.5, -0.1], dir: [0, 1] },
			{ nome: 'Janela_Topo', p: [0.0, 0.325, -0.365], dir: [0, 1] },
			{ nome: 'Porta_Topo', p: [-0.365, 0.175, 0.02], dir: [0, 1] },
		];

		let maxSeloCinzaPx = 0;
		let maxVitrineAnomaliaPx = 0;
		let maxDegrauPisoRgb = 0;
		let maxArestaExtraWRPx = 0;
		let maxD2Cunha = 0;
		let maxD2Piso = 0;
		let contrasteCunhaT0 = null;

		for (let k = 0; k <= 90; k++) {
			const t = k / 60;
			const cam = avaliarCamera(t, 1440, 900, 1);
			const raw = raws1440[k];

			// Diff entre quadros
			let frameDiffPct = 0;
			if (k > 0) {
				const dpx = pixelmatch(raws1440[k - 1].data, raw.data, null, 1440, 900, { threshold: 0.05 });
				frameDiffPct = Number(((dpx / (1440 * 900)) * 100).toFixed(4));
			}

			// (a) Pontos mundiais: FD cunha & Piso centro do Quarto (desde t=0,55s visível pelo topo)
			const pCunha = projetarMundo(cam, [-0.28, 0.25, -0.365 - cam.expansao]);
			const lumCunhaFD = pCunha ? amostraMedia3x3(raw, pCunha[0], pCunha[1]) : null;
			const pPiso = projetarMundo(cam, [-0.22, -0.5, -0.22]);
			const lumPisoR = t >= 0.55 && pPiso ? amostraMedia3x3(raw, pPiso[0], pPiso[1]) : null;

			// (b) 8 arestas (largura & minL)
			let somaW = 0;
			let somaMinL = 0;
			let nA = 0;
			for (const ar of Arestas8) {
				if (t > 0.9) break;
				const pr = projetarMundo(cam, ar.p);
				if (!pr) continue;
				const m = medirPerfilAresta(raw, pr[0], pr[1], ar.dir[0], ar.dir[1]);
				somaW += m.widthDark;
				somaMinL += m.minL;
				nA++;
			}

			// (c) Cunha na FD: contraste ΔL entre parede clara superior [-0.23, 0.39] e cunha [-0.34, 0.39] normalizado a t=0
			const pForaCunha = projetarMundo(cam, [-0.23, 0.39, -0.365 - cam.expansao]);
			const pDentroCunha = projetarMundo(cam, [-0.34, 0.39, -0.365 - cam.expansao]);
			const lFora = pForaCunha ? amostraMedia3x3(raw, pForaCunha[0], pForaCunha[1]) : null;
			const lDentro = pDentroCunha ? amostraMedia3x3(raw, pDentroCunha[0], pDentroCunha[1]) : null;
			const contrasteAtual = lFora !== null && lDentro !== null ? Math.max(0, lFora - lDentro) : 0;
			if (k === 0 && contrasteAtual > 1) contrasteCunhaT0 = contrasteAtual;
			const cunhaPct =
				t <= 0.75 && contrasteCunhaT0
					? Number(Math.min(100, (contrasteAtual / contrasteCunhaT0) * 100).toFixed(1))
					: 0;
			const texelSombraMm = Number(((cam.frustumSombra * 2 * 1000) / 4096).toFixed(3));

			// (d) Pixels cinza em W-FE + linha extra W/R (t=0.018..0.72) + degrau piso sol vs #FAFAF8 + anomalias Vitrines
			let seloCinzaPx = 0;
			if (t >= 0.018 && t <= 0.72) {
				const pSelo = projetarMundo(cam, [-0.43, 0.5, 0.365]);
				if (pSelo) {
					const x0 = Math.max(0, Math.round(pSelo[0]) - 22);
					const y0 = Math.max(0, Math.round(pSelo[1]) - 18);
					for (let y = y0; y < Math.min(900, y0 + 36); y++) {
						for (let x = x0; x < Math.min(1440, x0 + 44); x++) {
							const idx = (y * 1440 + x) * 4;
							const l = lum(raw.data[idx], raw.data[idx + 1], raw.data[idx + 2]);
							if (l > 190 && l < 245) seloCinzaPx++;
						}
					}
				}
			}
			if (seloCinzaPx > maxSeloCinzaPx) maxSeloCinzaPx = seloCinzaPx;

			// Linha extra no topo W/R (0.365, 0.5, 0.365..0.5) comparada a k=0
			let arestaExtraWRPx = 0;
			if (t >= 0.018 && t <= 0.25) {
				const pMidWR = projetarMundo(cam, [0.365, 0.5, 0.432]);
				if (pMidWR) {
					const cx = Math.round(pMidWR[0]);
					const cy = Math.round(pMidWR[1]);
					for (let y = Math.max(0, cy - 8); y < Math.min(900, cy + 9); y++) {
						for (let x = Math.max(0, cx - 8); x < Math.min(1440, cx + 9); x++) {
							const idx = (y * 1440 + x) * 4;
							const l = lum(raw.data[idx], raw.data[idx + 1], raw.data[idx + 2]);
							const l0 = lum(raws1440[0].data[idx], raws1440[0].data[idx + 1], raws1440[0].data[idx + 2]);
							if (l < 110 && l0 > 180) arestaExtraWRPx++;
						}
					}
				}
			}
			if (arestaExtraWRPx > maxArestaExtraWRPx) maxArestaExtraWRPx = arestaExtraWRPx;

			// Degrau de cor do piso ao sol dentro do cubo vs página #FAFAF8 [250, 250, 248]
			let degrauPisoRgb = 0;
			if (t >= 0.14 && t <= 1.45) {
				const roiPiso =
					t < 0.85 ? { x0: 670, x1: 790, y0: 590, y1: 670 } : { x0: 470, x1: 760, y0: 520, y1: 880 };
				for (let y = roiPiso.y0; y < roiPiso.y1; y++) {
					for (let x = roiPiso.x0; x < roiPiso.x1; x++) {
						const idx = (y * 1440 + x) * 4;
						const r = raw.data[idx];
						const g = raw.data[idx + 1];
						const bl = raw.data[idx + 2];
						if (r >= 240 && g >= 235 && r - bl >= 3 && r - bl <= 12) {
							const d = Math.abs(r - 250) + Math.abs(g - 250) + Math.abs(bl - 248);
							if (d > degrauPisoRgb) degrauPisoRgb = d;
						}
					}
				}
			}
			if (degrauPisoRgb > maxDegrauPisoRgb) maxDegrauPisoRgb = degrauPisoRgb;

			let vitrineAnomaliaPx = 0;
			if (t >= 1.14 && t <= 1.27) {
				// Sombra/tampa prematura dentro do vidro da TraceFarm antes da base subir
				for (let y = 710; y < 885; y++) {
					for (let x = 700; x < 900; x++) {
						const idx = (y * 1440 + x) * 4;
						const l = lum(raw.data[idx], raw.data[idx + 1], raw.data[idx + 2]);
						if (l < 185) vitrineAnomaliaPx++;
					}
				}
			} else if (t >= 1.28 && t <= 1.38) {
				// Mancha flutuante da sombra do passaporte no piso vazio acima da TraceFarm
				for (let y = 475; y < 535; y++) {
					for (let x = 775; x < 845; x++) {
						const idx = (y * 1440 + x) * 4;
						const l = lum(raw.data[idx], raw.data[idx + 1], raw.data[idx + 2]);
						if (l < 200) vitrineAnomaliaPx++;
					}
				}
			}
			if (vitrineAnomaliaPx > maxVitrineAnomaliaPx) maxVitrineAnomaliaPx = vitrineAnomaliaPx;

			relatorio.serieTemporal.push({
				k,
				t: Number(t.toFixed(4)),
				frameDiffPct,
				lumCunhaFD: lumCunhaFD !== null ? Number(lumCunhaFD.toFixed(2)) : null,
				lumPisoR: lumPisoR !== null ? Number(lumPisoR.toFixed(2)) : null,
				contornoLarguraMedia: nA > 0 ? Number((somaW / nA).toFixed(2)) : 0,
				contornoMinLMedia: nA > 0 ? Number((somaMinL / nA).toFixed(1)) : 0,
				cunhaPct,
				texelSombraMm,
				seloCinzaPx,
				arestaExtraWRPx,
				degrauPisoRgb,
				vitrineAnomaliaPx,
			});
		}

		for (let k = 1; k < 90; k++) {
			const s0 = relatorio.serieTemporal[k - 1];
			const s1 = relatorio.serieTemporal[k];
			const s2 = relatorio.serieTemporal[k + 1];
			if (s0.lumCunhaFD !== null && s1.lumCunhaFD !== null && s2.lumCunhaFD !== null) {
				const d2 = Math.abs(s0.lumCunhaFD - 2 * s1.lumCunhaFD + s2.lumCunhaFD);
				if (d2 > maxD2Cunha) maxD2Cunha = d2;
			}
			if (s0.lumPisoR !== null && s1.lumPisoR !== null && s2.lumPisoR !== null) {
				const d2 = Math.abs(s0.lumPisoR - 2 * s1.lumPisoR + s2.lumPisoR);
				if (d2 > maxD2Piso) maxD2Piso = d2;
			}
		}

		relatorio.metricasDetectores = {
			maxSegundaDiffCunhaFDsrgb: Number(maxD2Cunha.toFixed(2)),
			maxSegundaDiffPisoRsrgb: Number(maxD2Piso.toFixed(2)),
			contornoLarguraT0Px: relatorio.serieTemporal[0].contornoLarguraMedia,
			contornoLarguraT0117Px: relatorio.serieTemporal[7].contornoLarguraMedia,
			cunhaInicioPct: relatorio.serieTemporal[0].cunhaPct,
			cunhaT060Pct: relatorio.serieTemporal[36].cunhaPct,
			texelSombraInicioMm: relatorio.serieTemporal[0].texelSombraMm,
			texelSombraFimMm: relatorio.serieTemporal[90].texelSombraMm,
			maxSeloCinzaPx,
			maxArestaExtraWRPx,
			maxDegrauPisoRgb,
			maxVitrineAnomaliaPx,
		};

		if (GERAR_VISUAIS) {
			await montarCurvasPng(
				{
					serieTemporal: relatorio.serieTemporal,
					maxSeloCinzaPx,
					maxDegrauPisoRgb,
					maxVitrineAnomaliaPx,
					rtResumo: relatorio.tempoReal.resumo,
				},
				path.join(__dirname, 'curvas.png'),
			);
			await montarDefeitosPng({ rtStall: rt1StallIdx, rtPosClarão: rt1PosClarão }, path.join(__dirname, 'defeitos.png'));
		}

		// Resumo compacto no stdout (sem poluir com os 91 pontos inteiros)
		const saida = { ...relatorio, serieTemporalCount: relatorio.serieTemporal.length };
		delete saida.serieTemporal;
		console.log(JSON.stringify(saida, null, 2));
	} finally {
		await browser.close();
		fs.rmSync(TEMP_DIR, { recursive: true, force: true });
	}
}

await executarMedicao();
