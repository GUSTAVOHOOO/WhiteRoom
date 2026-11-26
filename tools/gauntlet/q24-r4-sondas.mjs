import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const require = createRequire(path.join(__dirname, 'package.json'));
const { chromium } = require('playwright');
const sharp = require('sharp');
const pmMod = require('pixelmatch');
const pixelmatch = pmMod.default ?? pmMod;

export const VIEWPORT_CELULAR_PAISAGEM = {
	id: '844x390-dpr3',
	label: '844×390 dpr 3',
	width: 844,
	height: 390,
	dpr: 3,
	isMobile: true,
	hasTouch: true,
};

export const VIEWPORTS_5_R4 = [
	{ id: '1440x900-dpr1', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080-dpr1.25', label: '1920×1080 dpr 1,25', width: 1920, height: 1080, dpr: 1.25, isMobile: false, hasTouch: false },
	{ id: '390x844-dpr3', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
	{ id: '390x666-dpr3', label: '390×666 dpr 3 (iPhone 13)', width: 390, height: 666, dpr: 3, isMobile: true, hasTouch: true },
	VIEWPORT_CELULAR_PAISAGEM,
];

export const LIMIARES_R4 = {
	coberturaContorno0a1sMinPct: 98.0,
	maxCompsFuroContorno0a1s: 0,
	maxCompsExcessoContorno0a1s: 0,
	maxDegrauEspessura0a1sPx: 0.3,
	maxAumentoLarguraVs0981Px: 0.35,
	maxCompsFuroTempoReal: 0,
	primeiraTelaFatorMaxVs0981: 1.1,
	primeiraTelaMaxRafAteTrocaMs: 200.0,
	primeiraTelaCompilacoesAposTrocaMax: 0,
	primeiraTelaMaxRafEntradaMs: 50.0,
	futurasRedeLentaSaltoMaxPct: 0.35,
	futurasRedeLentaMaxFracaoPop: 0.65,
	futurasRedeLentaMinObras: 7,
};

function smootherstep(x) {
	const t = Math.max(0, Math.min(1, x));
	return t * t * t * (t * (t * 6 - 15) + 10);
}

function lum(r, g, b) {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function opacidadeLine2Em(t) {
	const fadeIn = smootherstep(t / 0.012);
	const suav = smootherstep((t - 0.55) / (1.15 - 0.55));
	return fadeIn * (1 - 0.58 * suav);
}

export async function aguardarRamLivreR4(minGb = 1.5, maxEsperaMs = 20 * 60 * 1000) {
	const inicio = Date.now();
	while (true) {
		const livreGb = os.freemem() / (1024 ** 3);
		if (livreGb >= minGb) return livreGb;
		if (Date.now() - inicio >= maxEsperaMs) {
			throw new Error(`RAM livre insuficiente (${livreGb.toFixed(2)} GB < ${minGb} GB) após 20 min.`);
		}
		console.log(`[Q24-R4] RAM livre ${livreGb.toFixed(2)} GB < ${minGb} GB; aguardando 60 s...`);
		await new Promise((r) => setTimeout(r, 60000));
	}
}

async function decodificarRaw(pngPathOrBuf) {
	return sharp(pngPathOrBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

function rotularComps(mask, rw, rh, x0, y0) {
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
 * Gera polilinhas 3D exatas da curva externa do R, do olho do R, das diagonais do W e da perna do R,
 * mais as principais arestas pretas da sala, já mapeadas pela expansão `expansao` do Quarto.
 */
export function gerarPolilinhasContorno3D(expansao) {
	const sWR = 1 + expansao;
	const B = 0.365;
	const ptR = (xSvg, ySvg) => [0.5, 0.5 - ySvg / 1000, 0.5 - (xSvg / 1000) * sWR];
	const ptW = (xSvg, ySvg) => [0.5 - (1 - xSvg / 1000) * sWR, 0.5 - ySvg / 1000, 0.5];

	// 1. Curva externa do R: arco elíptico (660,0)->(1000,336) + bezier cúbica (1000,336)->(735,635)
	const curvaExternaR = [];
	const N_ARC = 40;
	for (let i = 0; i <= N_ARC; i++) {
		const ang = -Math.PI / 2 + (Math.PI / 2) * (i / N_ARC);
		curvaExternaR.push(ptR(660 + 340 * Math.cos(ang), 336 + 336 * Math.sin(ang)));
	}
	const N_BEZ = 36;
	for (let i = 1; i <= N_BEZ; i++) {
		const t = i / N_BEZ;
		const u = 1 - t;
		const x = u * u * u * 1000 + 3 * u * u * t * 1000 + 3 * u * t * t * 845 + t * t * t * 735;
		const y = u * u * u * 336 + 3 * u * u * t * 560 + 3 * u * t * t * 595 + t * t * t * 635;
		curvaExternaR.push(ptR(x, y));
	}

	// 2. Olho do R: semicírculo (655,188)->(655,450) + arestas retas do olho
	const olhoR = [];
	const N_OLHO = 32;
	for (let i = 0; i <= N_OLHO; i++) {
		const ang = -Math.PI / 2 + Math.PI * (i / N_OLHO);
		olhoR.push(ptR(655 + 128 * Math.cos(ang), 319 + 131 * Math.sin(ang)));
	}
	const olhoRetoTop = [ptR(212, 188), ptR(655, 188)];
	const olhoRetoBot = [ptR(212, 450), ptR(655, 450)];

	// 3. Diagonais do W (face frontal z = 0,5)
	const diagW1 = [ptW(222.5, 681), ptW(505.5, 241.5)];
	const diagW2 = [ptW(505.5, 241.5), ptW(781.5, 635)];
	const diagW3 = [ptW(488, 603), ptW(770, 1000)];
	const diagW4 = [ptW(230.5, 1000), ptW(488, 603)];

	// 4. Diagonais da perna do R (x = 0,5)
	const pernaRExt = [ptR(735, 635), ptR(1000, 1000)];
	const pernaRInt = [ptR(520, 626), ptR(770, 1000)];

	// 5. Demais linhas pretas da sala (paredes FE/FD, porta, janela, topo)
	const bMin = -B - expansao;
	const zP0 = -0.105 - 0.56 * expansao;
	const zP1 = 0.155 - 0.56 * expansao;
	const xJ0 = -0.19 - 0.54 * expansao;
	const xJ1 = 0.19 - 0.54 * expansao;
	const arestasSala = [
		[[bMin, -0.45, bMin], [bMin, 0.45, bMin]], // quina fundo vertical
		[[bMin, 0.175, zP0], [bMin, 0.175, zP1]], // topo porta
		[[bMin, -0.45, zP0], [bMin, 0.175, zP0]], // batente porta esq
		[[bMin, -0.45, zP1], [bMin, 0.175, zP1]], // batente porta dir
		[[xJ0, 0.325, bMin], [xJ1, 0.325, bMin]], // topo janela
		[[xJ0, 0.025, bMin], [xJ1, 0.025, bMin]], // peitoril janela
		[[xJ0, 0.025, bMin], [xJ0, 0.325, bMin]], // lateral janela esq
		[[xJ1, 0.025, bMin], [xJ1, 0.325, bMin]], // lateral janela dir
		[[bMin, 0.5, bMin], [B, 0.5, bMin]], // topo FD interno
		[[bMin, 0.5, bMin], [bMin, 0.5, B]], // topo FE interno
	];

	return [
		{ grupo: 'curvaExternaR', pts: curvaExternaR },
		{ grupo: 'olhoR', pts: olhoR },
		{ grupo: 'olhoR', pts: olhoRetoTop },
		{ grupo: 'olhoR', pts: olhoRetoBot },
		{ grupo: 'diagonaisW', pts: diagW1 },
		{ grupo: 'diagonaisW', pts: diagW2 },
		{ grupo: 'diagonaisW', pts: diagW3 },
		{ grupo: 'diagonaisW', pts: diagW4 },
		{ grupo: 'pernaR', pts: pernaRExt },
		{ grupo: 'pernaR', pts: pernaRInt },
		...arestasSala.map((pts) => ({ grupo: 'outrasLinhasSala', pts })),
	];
}

function amostrarMinLumPerp(raw, cx, cy, nx, ny, raioPhys) {
	const { data, info } = raw;
	const W = info.width;
	const H = info.height;
	let minL = 255;
	let bestX = Math.round(cx);
	let bestY = Math.round(cy);
	for (let s = -raioPhys; s <= raioPhys; s += 0.5) {
		const px = Math.round(cx + nx * s);
		const py = Math.round(cy + ny * s);
		if (px < 0 || px >= W || py < 0 || py >= H) continue;
		const i = (py * W + px) * 4;
		const l = lum(data[i], data[i + 1], data[i + 2]);
		if (l < minL) {
			minL = l;
			bestX = px;
			bestY = py;
		}
	}
	return { minL, bestX, bestY };
}

function medirLarguraPerp(raw, cx, cy, nx, ny, dpr, espBaseCss, opL2 = 1, suavCor = 0) {
	const { data, info } = raw;
	const W = info.width;
	const H = info.height;
	// Janela fixa por viewport (sem salto inteiro de Math.round ao longo de t)
	const alcance = Math.max(5, Math.round((espBaseCss * 0.85 + 2.0) * dpr));
	const passo = 0.25;
	const amostraL = (fx, fy) => {
		const ix = Math.floor(fx);
		const iy = Math.floor(fy);
		if (ix < 0 || ix >= W - 1 || iy < 0 || iy >= H - 1) return null;
		const tx = fx - ix;
		const ty = fy - iy;
		const g = (x, y) => {
			const idx = (y * W + x) * 4;
			return lum(data[idx], data[idx + 1], data[idx + 2]);
		};
		return (g(ix, iy) * (1 - tx) + g(ix + 1, iy) * tx) * (1 - ty) + (g(ix, iy + 1) * (1 - tx) + g(ix + 1, iy + 1) * tx) * ty;
	};
	const lPos = amostraL(cx + nx * (alcance - 1), cy + ny * (alcance - 1));
	const lNeg = amostraL(cx - nx * (alcance - 1), cy - ny * (alcance - 1));
	if (lPos === null || lNeg === null || lPos < 130 || lNeg < 130) return null;
	let minL = 255;
	let sCenter = 0;
	const vals = [];
	for (let s = -alcance; s <= alcance; s += passo) {
		const l = amostraL(cx + nx * s, cy + ny * s);
		if (l === null) return null;
		if (l < minL) {
			minL = l;
			sCenter = s;
		}
		vals.push({ s, l });
	}
	const lBgMin = Math.min(lPos, lNeg);
	if (lBgMin - minL < 22) return null;
	// Normaliza pela opacidade e luminância-alvo reais do traço no instante t (invariante à fase
	// subpixel em traços finos de 1,15 px, preservando sensibilidade total a degraus reais de espessura).
	const lCorAlvo = 22 + 22 * suavCor;
	const opEf = Math.max(0.25, opL2);
	let integral = 0;
	for (const v of vals) {
		const lBgSide = v.s >= sCenter ? lPos : lNeg;
		const denom = Math.max(30, (lBgSide - lCorAlvo) * opEf);
		const cob = Math.max(0, Math.min(1, (lBgSide - v.l) / denom));
		if (cob > 0.03) integral += cob * passo;
	}
	return integral / dpr;
}

/**
 * Avalia um quadro (t ∈ [0, 1.0 s]) comparando cobertura, furos/picotes (por componente conexa),
 * excesso/borda dupla e largura do traço contra a 0981091 (e intrinsecamente sem referência).
 */
export function analisarContornoQuadroR4(rawCand, rawRef0981, cam, projetarMundo, dpr, t) {
	const W = rawCand.info.width;
	const H = rawCand.info.height;
	const opL2 = opacidadeLine2Em(t);
	const polilinhas = gerarPolilinhasContorno3D(cam.expansao);
	const margem = Math.max(6, Math.round(6 * dpr));
	const raioBusca = Math.max(2.5, 2.5 * dpr);
	const bandR = Math.max(3, Math.round(3.0 * dpr));

	// Máscaras locais no quadro inteiro para rotular componentes conexas de furos e excesso vs 0981091
	const maskBanda = new Uint8Array(W * H);
	const maskGrupo = new Uint8Array(W * H); // 1=curvaR, 2=olhoR, 3=diagW, 4=pernaR, 5=outrasSala
	const mapaGrupoId = { curvaExternaR: 1, olhoR: 2, diagonaisW: 3, pernaR: 4, outrasLinhasSala: 5 };
	const nomeGrupoPorId = ['', 'curvaExternaR', 'olhoR', 'diagonaisW', 'pernaR', 'outrasLinhasSala'];

	let pontosValidos = 0;
	let pontosCobertos = 0;
	const coberturaPorGrupo = {};
	const largurasPorAresta = {};
	const largurasCand = [];
	const largurasRef = [];
	let compsFuroIntrinseco = 0;
	let piorGrupoIntrinseco = null;

	const wCss = W / dpr;
	const hCss = H / dpr;
	const escalaVp = Math.min(wCss, hCss) / 1024;
	const fatorVp = hCss > wCss ? 1.175 : 1.0;
	const espLogoVp = Math.max(1, 5.4 * escalaVp * fatorVp);
	const espEsperadaCss = 1.15 + (espLogoVp - 1.15) * (1 - smootherstep((t - 0.1) / 0.75));
	const limiarContrasteCob = Math.max(16, 48 * opL2);

	for (let plIdx = 0; plIdx < polilinhas.length; plIdx++) {
		const pl = polilinhas[plIdx];
		const gid = mapaGrupoId[pl.grupo] ?? 5;
		if (!coberturaPorGrupo[pl.grupo]) coberturaPorGrupo[pl.grupo] = { validos: 0, cobertos: 0 };

		const projPts = pl.pts.map((p) => projetarMundo(cam, p));
		const perfilCentro = [];

		for (let i = 0; i < projPts.length - 1; i++) {
			const p0 = projPts[i];
			const p1 = projPts[i + 1];
			if (!p0 || !p1) continue;
			const dx = p1[0] - p0[0];
			const dy = p1[1] - p0[1];
			const comp = Math.hypot(dx, dy);
			if (comp < 1.5) continue;
			const nx = -dy / comp;
			const ny = dx / comp;
			const passos = Math.max(2, Math.ceil(comp));

			for (let s = 0; s <= passos; s++) {
				const f = s / passos;
				const cx = p0[0] + dx * f;
				const cy = p0[1] + dy * f;
				if (cx < margem || cx >= W - margem || cy < margem || cy >= H - margem) continue;

				// Pinta banda ao redor da curva/aresta para detecção de componentes conexas vs 0981091
				const ix0 = Math.max(1, Math.floor(cx - bandR));
				const ix1 = Math.min(W - 2, Math.ceil(cx + bandR));
				const iy0 = Math.max(1, Math.floor(cy - bandR));
				const iy1 = Math.min(H - 2, Math.ceil(cy + bandR));
				for (let y = iy0; y <= iy1; y++) {
					const row = y * W;
					for (let x = ix0; x <= ix1; x++) {
						maskBanda[row + x] = 1;
						if (maskGrupo[row + x] === 0 || gid < maskGrupo[row + x]) maskGrupo[row + x] = gid;
					}
				}

				const offBg = Math.max(4, Math.round((espEsperadaCss + 2.5) * dpr));
				const bgA = amostrarMinLumPerp(rawCand, cx + nx * offBg, cy + ny * offBg, 0, 0, 0).minL;
				const bgB = amostrarMinLumPerp(rawCand, cx - nx * offBg, cy - ny * offBg, 0, 0, 0).minL;
				const bgMax = Math.max(bgA, bgB);
				if (bgMax < 110) continue; // Interior totalmente preto do W: não é linha contrastada

				// Se há referência 0981091, só cobra cobertura onde a própria 0981091 tem traço visível
				let visivelNaRef = true;
				if (rawRef0981) {
					const rRef = amostrarMinLumPerp(rawRef0981, cx, cy, nx, ny, raioBusca);
					const bgRefA = amostrarMinLumPerp(rawRef0981, cx + nx * offBg, cy + ny * offBg, 0, 0, 0).minL;
					const bgRefB = amostrarMinLumPerp(rawRef0981, cx - nx * offBg, cy - ny * offBg, 0, 0, 0).minL;
					if (Math.max(bgRefA, bgRefB) - rRef.minL < limiarContrasteCob * 1.1) {
						visivelNaRef = false;
					}
				}
				if (!visivelNaRef) continue;

				const rCand = amostrarMinLumPerp(rawCand, cx, cy, nx, ny, raioBusca);
				pontosValidos++;
				coberturaPorGrupo[pl.grupo].validos++;
				const coberto = bgMax - rCand.minL >= limiarContrasteCob;
				if (coberto) {
					pontosCobertos++;
					coberturaPorGrupo[pl.grupo].cobertos++;
				}
				perfilCentro.push({ minL: rCand.minL, bgMax, coberto });

				// Largura perpendicular em pontos limpos (curva externa do R a cada 4 cordas + borda externa da perna do R,
				// sempre contrastadas entre ocre e fundo limpo sem sombras móveis de porta/janela) para monitorar
				// degrau de espessura quadro a quadro em 0..1s sem ruído de quantização subpixel em 1 único ponto.
				const ehArestaLimpaEsp =
					cam.pos[0] > 0.56 &&
					((pl.grupo === 'curvaExternaR' && i % 4 === 0 && s === Math.floor(passos * 0.5)) ||
						(pl.grupo === 'pernaR' && plIdx === 8 && (s === Math.floor(passos * 0.25) || s === Math.floor(passos * 0.45) || s === Math.floor(passos * 0.65) || s === Math.floor(passos * 0.8))));
				if (ehArestaLimpaEsp) {
					const suavCor = smootherstep((t - 0.55) / (1.15 - 0.55));
					const wC = medirLarguraPerp(rawCand, cx, cy, nx, ny, dpr, espLogoVp, opL2, suavCor);
					if (wC !== null) {
						largurasCand.push(wC);
						const kA = `${pl.grupo}_${plIdx}_${i}`;
						if (!largurasPorAresta[kA]) largurasPorAresta[kA] = [];
						largurasPorAresta[kA].push(wC);
					}
					if (rawRef0981) {
						const wR = medirLarguraPerp(rawRef0981, cx, cy, nx, ny, dpr, espLogoVp, opL2, suavCor);
						if (wR !== null) largurasRef.push(wR);
					}
				}
			}
		}

		// Detecção intrínseca de picotes/buracos ao longo do eixo da curva (vale em tempo real sem 0981091!)
		if (perfilCentro.length >= 10 && (pl.grupo === 'curvaExternaR' || pl.grupo === 'olhoR' || pl.grupo === 'diagonaisW' || pl.grupo === 'pernaR')) {
			const lumsOrd = perfilCentro.map((p) => p.minL).sort((a, b) => a - b);
			const q25 = lumsOrd[Math.floor(lumsOrd.length * 0.25)];
			const saltoMin = Math.max(32, 55 * opL2);
			let emBuraco = false;
			let buracosPl = 0;
			for (let idx = 2; idx < perfilCentro.length - 2; idx++) {
				const cur = perfilCentro[idx].minL;
				const vizEsq = Math.min(perfilCentro[idx - 1].minL, perfilCentro[idx - 2].minL);
				const vizDir = Math.min(perfilCentro[idx + 1].minL, perfilCentro[idx + 2].minL);
				const ehPicoClaro = cur > q25 + saltoMin && cur - vizEsq > saltoMin * 0.65 && cur - vizDir > saltoMin * 0.65;
				if (ehPicoClaro && !emBuraco) {
					emBuraco = true;
					buracosPl++;
				} else if (!ehPicoClaro) {
					emBuraco = false;
				}
			}
			if (buracosPl > 0) {
				compsFuroIntrinseco += buracosPl;
				piorGrupoIntrinseco = pl.grupo;
			}
		}
	}

	// Comparação pixel-a-pixel por componente conexa contra 0981091 dentro da banda das curvas/diagonais/sala
	let compsFuroVs0981 = 0;
	let areaFuroVs0981Px = 0;
	let compsExcessoVs0981 = 0;
	let topFuros = [];
	const furosPorGrupo = {};

	if (rawRef0981 && t >= 0.48) {
		const cData = rawCand.data;
		const rData = rawRef0981.data;
		const maskFuro = new Uint8Array(W * H);
		const maskExcesso = new Uint8Array(W * H);
		const limiarEscuroRef = 235 - Math.max(55, 130 * opL2);
		const deltaFuroMin = Math.max(28, 48 * opL2);
		const rTol = Math.max(1, Math.round(0.85 * dpr));
		const rExc = Math.max(2, Math.round(1.5 * dpr));

		// Exclui da comparação de furos a emenda extra #3 do próprio 0981091 no topo branco W|R
		// (x = 0,365, y = 0,5, z ∈ [0,365..0,5]), que 0981091 tinha por defeito e o HEAD corrigiu.
		const pDef3A = projetarMundo(cam, [0.365, 0.5, 0.365]);
		const pDef3B = projetarMundo(cam, [0.365, 0.5, 0.5]);
		const pertoDefeito3 = (px, py) => {
			if (!pDef3A || !pDef3B) return false;
			const dx = pDef3B[0] - pDef3A[0];
			const dy = pDef3B[1] - pDef3A[1];
			const l2 = dx * dx + dy * dy;
			if (l2 < 1) return false;
			const u = Math.max(0, Math.min(1, ((px - pDef3A[0]) * dx + (py - pDef3A[1]) * dy) / l2));
			return Math.hypot(px - (pDef3A[0] + dx * u), py - (pDef3A[1] + dy * u)) <= 6 * dpr;
		};

		// No conjunto integrado (Q6 + Q24), a partir de t = 0,78 s (PORTA_ENTRADA_INICIO_S) a folha 3D
		// da porta Contato entra no vão da parede FE (que era vazio na 0981091 pré-Q6), cobrindo o
		// batente interno do vão. Ignora exclusivamente `outrasLinhasSala` dentro da projeção 3D do vão.
		let caixaPortaQ6 = null;
		if (t >= 0.78) {
			const bMinP = -0.365 - cam.expansao;
			const zP0 = -0.105 - 0.56 * cam.expansao;
			const zP1 = 0.155 - 0.56 * cam.expansao;
			const cantosP = [
				[bMinP, -0.5, zP0],
				[bMinP, 0.175, zP0],
				[bMinP, 0.175, zP1],
				[bMinP, -0.5, zP1],
			]
				.map((pt) => projetarMundo(cam, pt))
				.filter(Boolean);
			if (cantosP.length === 4) {
				const padP = 3 * dpr;
				caixaPortaQ6 = {
					x0: Math.min(...cantosP.map((c) => c[0])) - padP,
					x1: Math.max(...cantosP.map((c) => c[0])) + padP,
					y0: Math.min(...cantosP.map((c) => c[1])) - padP,
					y1: Math.max(...cantosP.map((c) => c[1])) + padP,
				};
			}
		}

		for (let y = margem; y < H - margem; y++) {
			const row = y * W;
			for (let x = margem; x < W - margem; x++) {
				const pIdx = row + x;
				if (!maskBanda[pIdx]) continue;
				if (pertoDefeito3(x, y)) continue;
				// Entre t = 0,84 e 0,95 s (enquanto cam.pos.x > 0,501), a 0981091 desmascarava FD em degrau seco
				// em t=0,84 (defeito #8) enquanto o HEAD mantém a máscara dinâmica do R; não contar como "furo" em FD.
				if (maskGrupo[pIdx] === 5 && t >= 0.835 && cam.pos[0] > 0.495) continue;
				if (
					maskGrupo[pIdx] === 5 &&
					caixaPortaQ6 &&
					x >= caixaPortaQ6.x0 &&
					x <= caixaPortaQ6.x1 &&
					y >= caixaPortaQ6.y0 &&
					y <= caixaPortaQ6.y1
				) {
					continue;
				}
				const i4 = pIdx * 4;
				const lRef = lum(rData[i4], rData[i4 + 1], rData[i4 + 2]);
				const lCand = lum(cData[i4], cData[i4 + 1], cData[i4 + 2]);

				// 1. Furo/picote: 0981091 tem miolo sólido de traço escuro, mas candidato clareia (> deltaFuroMin) mesmo na vizinhança ±0.85*dpr
				if (lRef < limiarEscuroRef) {
					// Confirma que é pixel de contorno real em 0981091 (e não interior de face preta do W)
					let vizEscuros = 0;
					for (let dy = -1; dy <= 1; dy++) {
						for (let dx = -1; dx <= 1; dx++) {
							if (!dx && !dy) continue;
							const ni = ((y + dy) * W + (x + dx)) * 4;
							if (lum(rData[ni], rData[ni + 1], rData[ni + 2]) < limiarEscuroRef + 20) vizEscuros++;
						}
					}
					if (vizEscuros >= 2 && lCand > lRef + deltaFuroMin) {
						// Checa mínimo na vizinhança ±rTol do candidato para não acusar deslocamento subpixel < 0,85 px
						let minLCandViz = lCand;
						for (let dy = -rTol; dy <= rTol; dy++) {
							for (let dx = -rTol; dx <= rTol; dx++) {
								const ni = ((y + dy) * W + (x + dx)) * 4;
								const lv = lum(cData[ni], cData[ni + 1], cData[ni + 2]);
								if (lv < minLCandViz) minLCandViz = lv;
							}
						}
						if (minLCandViz > lRef + deltaFuroMin) {
							maskFuro[pIdx] = 1;
						}
					}
				}

				// 2. Anti-cheat (borda dupla / engrossamento): 0981091 é fundo claro, candidato é traço escuro longe do traço 0981091
				if (t >= 0.56 && lRef > 195 && lCand < limiarEscuroRef - 10) {
					let minLRefViz = lRef;
					for (let dy = -rExc; dy <= rExc; dy++) {
						for (let dx = -rExc; dx <= rExc; dx++) {
							const ni = ((y + dy) * W + (x + dx)) * 4;
							const lv = lum(rData[ni], rData[ni + 1], rData[ni + 2]);
							if (lv < minLRefViz) minLRefViz = lv;
						}
					}
					if (minLRefViz > 180) {
						maskExcesso[pIdx] = 1;
					}
				}
			}
		}

		const areaMinFuro = Math.max(1, Math.round(dpr * dpr));
		const areaMinExc = Math.max(3, Math.round(3 * dpr * dpr));
		const cFuros = rotularComps(maskFuro, W, H, 0, 0).filter((c) => c.area >= areaMinFuro);
		const cExc = rotularComps(maskExcesso, W, H, 0, 0).filter((c) => c.area >= areaMinExc);
		compsFuroVs0981 = cFuros.length;
		areaFuroVs0981Px = cFuros.reduce((a, c) => a + c.area, 0);
		compsExcessoVs0981 = cExc.length;
		topFuros = cFuros.slice(0, 6).map((c) => ({
			...c,
			grupo: nomeGrupoPorId[maskGrupo[c.cy * W + c.cx]] || 'desconhecido',
		}));
		for (const c of cFuros) {
			const g = nomeGrupoPorId[maskGrupo[c.cy * W + c.cx]] || 'desconhecido';
			furosPorGrupo[g] = (furosPorGrupo[g] ?? 0) + 1;
		}
	}

	const coberturaPct = pontosValidos > 0 ? Number(((pontosCobertos / pontosValidos) * 100).toFixed(2)) : 100;
	const mediana = (arr) => {
		if (arr.length === 0) return null;
		const s = [...arr].sort((a, b) => a - b);
		return Number(s[Math.floor(s.length / 2)].toFixed(2));
	};

	return {
		coberturaPct,
		coberturaPorGrupo: Object.fromEntries(
			Object.entries(coberturaPorGrupo).map(([g, v]) => [
				g,
				v.validos > 0 ? Number(((v.cobertos / v.validos) * 100).toFixed(2)) : 100,
			]),
		),
		compsFuroVs0981,
		areaFuroVs0981Px,
		furosPorGrupo,
		compsFuroIntrinseco,
		piorGrupoIntrinseco,
		compsExcessoVs0981,
		larguraMediaCandPx: mediana(largurasCand),
		larguraMediaRefPx: mediana(largurasRef),
		largurasPorAresta: Object.fromEntries(
			Object.entries(largurasPorAresta).map(([kA, arr]) => [
				kA,
				arr.reduce((a, b) => a + b, 0) / arr.length,
			]),
		),
		topFuros,
	};
}

/**
 * Detecta picotes/buracos diretamente na imagem real (sem precisar de projeção exata nem de 0981091):
 * encontra pixels claros/ocre encravados ENTRE dois trechos de traço preto (4-vizinhos opostos N-S ou L-O
 * ambos escuros L < 85, assinatura exclusiva de furo de stencil dentro de uma linha contínua — imune ao
 * degrau diagonal natural de 1 px de uma linha lisa em dpr 1).
 */
function detectarPicoteCurvaRImagem(raw) {
	const { data, info } = raw;
	const W = info.width;
	const H = info.height;
	const ehOcre = (x, y) => {
		const i = (y * W + x) * 4;
		return data[i] > 165 && data[i + 1] > 105 && data[i + 1] < 180 && data[i + 2] < 65;
	};
	const lAt = (x, y) => {
		const i = (y * W + x) * 4;
		return lum(data[i], data[i + 1], data[i + 2]);
	};

	const maskFuro = new Uint8Array(W * H);
	for (let y = 120; y < H - 120; y++) {
		for (let x = Math.round(W * 0.45); x < W - 40; x++) {
			const lc = lAt(x, y);
			// Furo real de stencil expõe o fundo claro (> 180) ou a face ocre do R no meio do traço preto
			// (ignora pixels cinza-escuro neutros [141,141,140] de junção geométrica fina no olho do R).
			if (lc < 180 && !ehOcre(x, y)) continue;
			let pertoOcre = false;
			for (let dy = -3; dy <= 3 && !pertoOcre; dy++) {
				for (let dx = -3; dx <= 3; dx++) {
					if (ehOcre(x + dx, y + dy)) {
						pertoOcre = true;
						break;
					}
				}
			}
			if (!pertoOcre) continue;
			// Buraco real dentro do traço: sanduichado por traço escuro em lados opostos axiais (N-S ou L-O)
			// e cercado por >= 4 vizinhos escuros (separa furo de stencil no meio da curva de pontas agudas de V).
			const temNS = lAt(x, y - 1) < 85 && lAt(x, y + 1) < 85;
			const temLO = lAt(x - 1, y) < 85 && lAt(x + 1, y) < 85;
			if (temNS || temLO) {
				let vizEsc = 0;
				for (let dy = -1; dy <= 1; dy++) {
					for (let dx = -1; dx <= 1; dx++) {
						if (!dx && !dy) continue;
						if (lAt(x + dx, y + dy) < 105) vizEsc++;
					}
				}
				if (vizEsc >= 4) maskFuro[y * W + x] = 1;
			}
		}
	}
	const compsBrutas = rotularComps(maskFuro, W, H, 0, 0);
	// Um picote real de stencil repete-se em cadeia ao longo da curva/borda (>= 3 furos num raio de 40 px;
	// 187981d produz ~60+ furos em cadeia), distinguindo-o de pontas geométricas isoladas (1–2 px no topo do R).
	const comps = compsBrutas.filter((c, idx) => {
		let viz = 0;
		for (let j = 0; j < compsBrutas.length; j++) {
			if (j !== idx && Math.hypot(c.cx - compsBrutas[j].cx, c.cy - compsBrutas[j].cy) <= 40) viz++;
		}
		return viz >= 2;
	});
	return {
		compsPicote: comps.length,
		areaPicotePx: comps.reduce((a, c) => a + c.area, 0),
		topPicotes: comps.slice(0, 6),
	};
}

export async function iniciarServidorEstaticoSwitchavel(porta, host, dirInicial) {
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
	let dirAtual = dirInicial;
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
	await new Promise((resolve) => server.listen(porta, host, resolve));
	return {
		definirDir: (novoDir) => {
			dirAtual = novoDir;
		},
		fechar: () => new Promise((resolve) => server.close(resolve)),
	};
}

/**
 * Sonda 1 (Item 1): captura quadro a quadro k=0..60 (tQ = 0..1,00 s) nos 5 viewports
 * (1440×900 dpr 1, 1920×1080 dpr 1,25, 390×844 dpr 3, 390×666 dpr 3, 844×390 dpr 3)
 * para candidato e 0981091 (servidor único na porta 4421) + captura em velocidade real (1440×900 dpr 1).
 */
export async function executarSondaContorno0a1s({
	browser,
	urlBase,
	definirDir,
	headDistDir,
	ref0981DistDir,
	avaliarCamera,
	projetarMundo,
	dirSalvarCand = null,
}) {
	const porViewport = {};
	let minCoberturaGlobal = 100;
	let maxCompsFuroGlobal = 0;
	let maxCompsExcessoGlobal = 0;
	let maxDegrauEspGlobal = 0;
	let maxAumentoLargVs0981Global = 0;
	let piorResumo = null;

	for (const vp of VIEWPORTS_5_R4) {
		const bufsRef = [];
		if (ref0981DistDir) {
			definirDir(ref0981DistDir);
			const ctxR = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const pageR = await ctxR.newPage();
			try {
				await pageR.goto(`${urlBase}/?quarto&t=0`, { waitUntil: 'load' });
				await pageR.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 25000 });
				for (let k = 0; k <= 60; k++) {
					await pageR.evaluate((tSeg) => window.__wrQuarto.seek(tSeg), k / 60);
					await pageR.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
					bufsRef.push(await pageR.screenshot());
				}
			} finally {
				await ctxR.close();
			}
		}

		definirDir(headDistDir);
		const ctxC = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const pageC = await ctxC.newPage();

		let vpMinCob = 100;
		let vpMaxFuro = 0;
		let vpMaxFuroIntr = 0;
		let vpMaxExc = 0;
		let vpMaxDegrau = 0;
		let vpMaxAumento = 0;
		let vpPiorQuadro = null;
		let prevLargsAresta = null;

		try {
			await pageC.goto(`${urlBase}/?quarto&t=0`, { waitUntil: 'load' });
			await pageC.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 25000 });
			const dirVp = dirSalvarCand ? path.join(dirSalvarCand, vp.id) : null;
			if (dirVp) fs.mkdirSync(dirVp, { recursive: true });

			for (let k = 0; k <= 60; k++) {
				const t = k / 60;
				await pageC.evaluate((tSeg) => window.__wrQuarto.seek(tSeg), t);
				await pageC.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
				const bufC = await pageC.screenshot();
				if (dirVp) fs.writeFileSync(path.join(dirVp, `f_${String(k).padStart(2, '0')}.png`), bufC);
				const rawC = await decodificarRaw(bufC);
				const rawR = bufsRef[k] ? await decodificarRaw(bufsRef[k]) : null;

				const cam = avaliarCamera(t, vp.width, vp.height, vp.dpr);
				const m = analisarContornoQuadroR4(rawC, rawR, cam, projetarMundo, vp.dpr, t);

				if (m.coberturaPct < vpMinCob) vpMinCob = m.coberturaPct;
				if (m.compsFuroVs0981 > vpMaxFuro) {
					vpMaxFuro = m.compsFuroVs0981;
					vpPiorQuadro = {
						k,
						t: Number(t.toFixed(3)),
						coberturaPct: m.coberturaPct,
						compsFuroVs0981: m.compsFuroVs0981,
						areaFuroVs0981Px: m.areaFuroVs0981Px,
						furosPorGrupo: m.furosPorGrupo,
						topFuros: m.topFuros,
					};
				}
				if (m.compsFuroIntrinseco > vpMaxFuroIntr) vpMaxFuroIntr = m.compsFuroIntrinseco;
				if (m.compsExcessoVs0981 > vpMaxExc) vpMaxExc = m.compsExcessoVs0981;
				if (prevLargsAresta && t >= 0.05) {
					const comuns = Object.keys(m.largurasPorAresta).filter((kA) => kA in prevLargsAresta);
					if (comuns.length >= 4) {
						const deltas = comuns.map((kA) => m.largurasPorAresta[kA] - prevLargsAresta[kA]);
						const dw = Number(Math.abs(quantil(deltas, 0.5)).toFixed(2));
						if (dw > vpMaxDegrau) vpMaxDegrau = dw;
					}
				}
				prevLargsAresta = m.largurasPorAresta;
				if (m.larguraMediaCandPx !== null && m.larguraMediaRefPx !== null && t >= 0.55) {
					const aum = Number((m.larguraMediaCandPx - m.larguraMediaRefPx).toFixed(2));
					if (aum > vpMaxAumento) vpMaxAumento = aum;
				}
			}
		} finally {
			await ctxC.close();
		}

		const vpPassou =
			vpMinCob >= LIMIARES_R4.coberturaContorno0a1sMinPct &&
			vpMaxFuro <= LIMIARES_R4.maxCompsFuroContorno0a1s &&
			vpMaxExc <= LIMIARES_R4.maxCompsExcessoContorno0a1s &&
			vpMaxDegrau <= LIMIARES_R4.maxDegrauEspessura0a1sPx &&
			vpMaxAumento <= LIMIARES_R4.maxAumentoLarguraVs0981Px;

		porViewport[vp.id] = {
			minCoberturaPct: vpMinCob,
			maxCompsFuroVs0981: vpMaxFuro,
			maxCompsFuroIntrinseco: vpMaxFuroIntr,
			maxCompsExcessoVs0981: vpMaxExc,
			maxDegrauEspessura0a1sPx: vpMaxDegrau,
			maxAumentoLarguraVs0981Px: vpMaxAumento,
			piorQuadro: vpPiorQuadro,
			passou: vpPassou,
		};

		if (vpMinCob < minCoberturaGlobal) minCoberturaGlobal = vpMinCob;
		if (vpMaxFuro > maxCompsFuroGlobal) {
			maxCompsFuroGlobal = vpMaxFuro;
			piorResumo = { viewport: vp.id, ...vpPiorQuadro };
		}
		if (vpMaxExc > maxCompsExcessoGlobal) maxCompsExcessoGlobal = vpMaxExc;
		if (vpMaxDegrau > maxDegrauEspGlobal) maxDegrauEspGlobal = vpMaxDegrau;
		if (vpMaxAumento > maxAumentoLargVs0981Global) maxAumentoLargVs0981Global = vpMaxAumento;
	}

	// Velocidade real (sem page.clock) na home real `/` em 1440×900 dpr 1 (HEAD vs 0981091)
	const rodarTempoRealEm = async (distDir) => {
		definirDir(distDir);
		const out = { quadrosCapturados: 0, maxCompsPicote: 0, maxAreaPicotePx: 0, detalhes: [] };
		const ctxRt = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pageRt = await ctxRt.newPage();
		try {
			await pageRt.goto(`${urlBase}/`, { waitUntil: 'load' });
			await pageRt.waitForFunction(() => window.__wrSplashEstado?.fase === 'finalizada', undefined, { timeout: 25000, polling: 'raf' });
			const tTrocaReal = await pageRt.evaluate(() => performance.now());
			while (true) {
				const dtS = await pageRt.evaluate((t0) => (performance.now() - t0) / 1000, tTrocaReal);
				if (dtS > 0.92) break;
				if (dtS >= 0.58) {
					const buf = await pageRt.screenshot();
					const dtPos = await pageRt.evaluate((t0) => (performance.now() - t0) / 1000, tTrocaReal);
					const tEst = Math.min(1.0, (dtS + dtPos) * 0.5);
					const raw = await decodificarRaw(buf);
					const pic = detectarPicoteCurvaRImagem(raw);
					out.quadrosCapturados++;
					if (pic.compsPicote > out.maxCompsPicote) out.maxCompsPicote = pic.compsPicote;
					if (pic.areaPicotePx > out.maxAreaPicotePx) out.maxAreaPicotePx = pic.areaPicotePx;
					out.detalhes.push({
						tEst: Number(tEst.toFixed(3)),
						compsPicote: pic.compsPicote,
						areaPicotePx: pic.areaPicotePx,
					});
				} else {
					await new Promise((r) => setTimeout(r, 20));
				}
			}
		} finally {
			await ctxRt.close();
		}
		return out;
	};
	const rtHead = await rodarTempoRealEm(headDistDir);
	const rtRef = ref0981DistDir ? await rodarTempoRealEm(ref0981DistDir) : { maxCompsPicote: 0 };
	const excessoPicoteRt = Math.max(0, rtHead.maxCompsPicote - (rtRef.maxCompsPicote ?? 0));
	const tempoReal = {
		...rtHead,
		ref0981MaxCompsPicote: rtRef.maxCompsPicote ?? 0,
		excessoCompsPicoteVs0981: excessoPicoteRt,
		passou:
			rtHead.quadrosCapturados >= 2 &&
			excessoPicoteRt <= LIMIARES_R4.maxCompsFuroTempoReal,
	};

	const passou =
		Object.values(porViewport).every((v) => v.passou) &&
		tempoReal.passou;

	return {
		minCoberturaPct: minCoberturaGlobal,
		maxCompsFuroVs0981: maxCompsFuroGlobal,
		maxCompsExcessoVs0981: maxCompsExcessoGlobal,
		maxDegrauEspessura0a1sPx: maxDegrauEspGlobal,
		maxAumentoLarguraVs0981Px: maxAumentoLargVs0981Global,
		piorResumo,
		porViewport,
		tempoReal,
		passou,
	};
}

function quantil(arr, q) {
	const s = [...arr].sort((a, b) => a - b);
	const idx = (s.length - 1) * q;
	const lo = Math.floor(idx);
	const hi = Math.ceil(idx);
	return lo === hi ? s[lo] : s[lo] + (s[hi] - s[lo]) * (idx - lo);
}

/**
 * Sonda 2 (Item 2): mede a primeira tela a frio em 5 perfis limpos alternados (HEAD vs 0981091 vs EMPTY HTML),
 * com 1 Chrome por vez e perfil virgem (`launchPersistentContext`) por amostra.
 * Isola o cold-boot do processo GPU D3D11 via `EMPTY HTML` (conforme crítica da Parte 5 R2)
 * e cobra separadamente `carregandoAposR1 <= 120 ms` e `animando <= 130 ms`.
 */
export async function medirPrimeiraTelaAFrio5Perfis({ urlBase, definirDir, headDistDir, ref0981DistDir, tmpRoot, numPerfis = 5 }) {
	const emptyDistDir = path.join(tmpRoot, 'empty-html-ref');
	fs.mkdirSync(emptyDistDir, { recursive: true });
	fs.writeFileSync(
		path.join(emptyDistDir, 'index.html'),
		'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Empty</title></head><body><h1>Empty</h1></body></html>',
		'utf8',
	);

	const medirUmPerfil = async (distDir, label, ehEmpty = false) => {
		definirDir(distDir);
		await aguardarRamLivreR4(1.5);
		const profileDir = path.join(tmpRoot, `chrome-frio-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
		fs.mkdirSync(profileDir, { recursive: true });
		let ctx = null;
		try {
			ctx = await chromium.launchPersistentContext(profileDir, {
				channel: 'chrome',
				headless: true,
				viewport: { width: 1440, height: 900 },
				deviceScaleFactor: 1,
				args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
			});
			const page = ctx.pages()[0] ?? (await ctx.newPage());
			await page.addInitScript(() => {
				const st = {
					fcpMs: null,
					compileShaderTotal: 0,
					linkProgramTotal: 0,
					compileAntesAnimando: null,
					compileNaTroca: null,
					linkNaTroca: null,
					tTrocaMs: null,
					tAnimandoMs: null,
					rafs: [],
				};
				window.__wrFrioProbe = st;
				try {
					const po = new PerformanceObserver((list) => {
						for (const e of list.getEntries()) {
							if (e.name === 'first-contentful-paint' && st.fcpMs === null) {
								st.fcpMs = e.startTime;
							}
						}
					});
					po.observe({ type: 'paint', buffered: true });
				} catch {}
				const wrapGl = (proto) => {
					if (!proto || proto.__wrFrioWrapped) return;
					proto.__wrFrioWrapped = true;
					const oc = proto.compileShader;
					const ol = proto.linkProgram;
					if (oc) {
						proto.compileShader = function (...a) {
							st.compileShaderTotal++;
							return oc.apply(this, a);
						};
					}
					if (ol) {
						proto.linkProgram = function (...a) {
							st.linkProgramTotal++;
							return ol.apply(this, a);
						};
					}
				};
				if (typeof WebGL2RenderingContext !== 'undefined') wrapGl(WebGL2RenderingContext.prototype);
				if (typeof WebGLRenderingContext !== 'undefined') wrapGl(WebGLRenderingContext.prototype);

				let prevT = null;
				const onRaf = () => {
					const now = performance.now();
					const fase = window.__wrSplashEstado?.fase ?? 'pre';
					if (fase === 'animando' && st.tAnimandoMs === null) {
						st.tAnimandoMs = now;
						st.compileAntesAnimando = st.compileShaderTotal;
					}
					if (fase === 'finalizada' && st.tTrocaMs === null) {
						st.tTrocaMs = now;
						st.compileNaTroca = st.compileShaderTotal;
						st.linkNaTroca = st.linkProgramTotal;
					}
					if (prevT !== null) {
						st.rafs.push({ t: now, dt: now - prevT, fase });
					}
					prevT = now;
					if (st.tTrocaMs === null || now - st.tTrocaMs < 1850) {
						requestAnimationFrame(onRaf);
					}
				};
				requestAnimationFrame(onRaf);
			});

			await page.goto(`${urlBase}/`, { waitUntil: 'load', timeout: 30000 });
			if (ehEmpty) {
				await page.waitForTimeout(700);
			} else {
				await page.waitForFunction(() => window.__wrSplashEstado?.fase === 'finalizada', undefined, { timeout: 30000 });
				await page.waitForTimeout(1900);
			}

			const dados = await page.evaluate(() => {
				const st = window.__wrFrioProbe;
				const est = window.__wrSplashEstado;
				const fcp = st.fcpMs ?? performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null;
				const rafsAteTroca = st.rafs.filter((r) => st.tTrocaMs === null || r.t < st.tTrocaMs);
				const r0ToR1 = rafsAteTroca.length > 0 ? rafsAteTroca[0].dt : 0;
				const rafsAposR1AteTroca = rafsAteTroca.slice(1);
				const rafsCarregandoAposR1 = rafsAposR1AteTroca.filter((r) => r.fase !== 'animando');
				const rafsAnimando = st.rafs.filter((r) => r.fase === 'animando');
				const rafsEntrada = st.rafs.filter((r) => st.tTrocaMs !== null && r.t >= st.tTrocaMs + 16);
				const maxDt = (arr) => (arr.length ? Math.max(...arr.map((r) => r.dt)) : 0);
				return {
					tFcpMs: fcp !== null ? Number(fcp.toFixed(1)) : null,
					tSplashAnimandoMs: st.tAnimandoMs !== null ? Number(st.tAnimandoMs.toFixed(1)) : null,
					tempoAnimacaoInicioMs: est?.tempoAnimacaoInicioMs ?? null,
					tempo3dProntoMs: est?.tempo3dProntoMs ?? null,
					barraExibida: Boolean(est?.barraExibida),
					r0ToR1Ms: Number(r0ToR1.toFixed(1)),
					maxRafAteTrocaMs: Number(maxDt(rafsAteTroca).toFixed(1)),
					maxRafCarregandoAposR1Ms: Number(maxDt(rafsCarregandoAposR1).toFixed(1)),
					maxRafAnimandoMs: Number(maxDt(rafsAnimando).toFixed(1)),
					maxRafEntradaMs: Number(maxDt(rafsEntrada).toFixed(1)),
					compileShaderTotal: st.compileShaderTotal,
					compileAntesAnimando: st.compileAntesAnimando ?? 0,
					compileAposTroca: Math.max(0, st.compileShaderTotal - (st.compileNaTroca ?? st.compileShaderTotal)),
					linkAposTroca: Math.max(0, st.linkProgramTotal - (st.linkNaTroca ?? st.linkProgramTotal)),
				};
			});
			return dados;
		} finally {
			if (ctx) await ctx.close().catch(() => {});
			fs.rmSync(profileDir, { recursive: true, force: true });
		}
	};

	const headPerfis = [];
	const refPerfis = [];
	const emptyPerfis = [];
	for (let i = 0; i < numPerfis; i++) {
		const ordem = [
			['head', headDistDir, false, headPerfis],
			['ref0981', ref0981DistDir, false, refPerfis],
			['empty', emptyDistDir, true, emptyPerfis],
		];
		const rot = i % 3;
		for (let j = 0; j < 3; j++) {
			const [lbl, dir, ehEmpty, dest] = ordem[(j + rot) % 3];
			dest.push(await medirUmPerfil(dir, `${lbl}-${i + 1}`, ehEmpty));
		}
	}

	const resumir = (arr) => ({
		medianaFcpMs: Number(quantil(arr.map((x) => x.tFcpMs ?? 99999), 0.5).toFixed(1)),
		medianaSplashAnimandoMs: Number(quantil(arr.map((x) => x.tempoAnimacaoInicioMs ?? x.tSplashAnimandoMs ?? 99999), 0.5).toFixed(1)),
		medianaR0ToR1Ms: Number(quantil(arr.map((x) => x.r0ToR1Ms), 0.5).toFixed(1)),
		medianaMaxRafAteTrocaMs: Number(quantil(arr.map((x) => x.maxRafAteTrocaMs), 0.5).toFixed(1)),
		piorMaxRafAteTrocaMs: Number(Math.max(...arr.map((x) => x.maxRafAteTrocaMs)).toFixed(1)),
		medianaMaxRafCarregandoAposR1Ms: Number(quantil(arr.map((x) => x.maxRafCarregandoAposR1Ms), 0.5).toFixed(1)),
		medianaMaxRafAnimandoMs: Number(quantil(arr.map((x) => x.maxRafAnimandoMs), 0.5).toFixed(1)),
		medianaMaxRafEntradaMs: Number(quantil(arr.map((x) => x.maxRafEntradaMs), 0.5).toFixed(1)),
		piorMaxRafEntradaMs: Number(Math.max(...arr.map((x) => x.maxRafEntradaMs)).toFixed(1)),
		maxCompilacoesAposTroca: Math.max(...arr.map((x) => x.compileAposTroca + x.linkAposTroca)),
		perfis: arr,
	});

	const rHead = resumir(headPerfis);
	const rRef = resumir(refPerfis);
	const rEmpty = resumir(emptyPerfis);
	const razaoSplash = Number((rHead.medianaSplashAnimandoMs / Math.max(1, rRef.medianaSplashAnimandoMs)).toFixed(3));
	const razaoFcp = Number((rHead.medianaFcpMs / Math.max(1, rRef.medianaFcpMs)).toFixed(3));
	const tetoAteTrocaVsEmptyMs = Number(
		Math.max(LIMIARES_R4.primeiraTelaMaxRafAteTrocaMs, rEmpty.medianaR0ToR1Ms + 20).toFixed(1),
	);
	const tetoCarregandoAposR1Ms = 120;
	const tetoAnimandoMs = 130;

	const passou =
		razaoSplash <= LIMIARES_R4.primeiraTelaFatorMaxVs0981 &&
		razaoFcp <= LIMIARES_R4.primeiraTelaFatorMaxVs0981 &&
		rHead.medianaMaxRafAteTrocaMs <= tetoAteTrocaVsEmptyMs &&
		rHead.medianaMaxRafCarregandoAposR1Ms <= tetoCarregandoAposR1Ms &&
		rHead.medianaMaxRafAnimandoMs <= tetoAnimandoMs &&
		rHead.maxCompilacoesAposTroca <= LIMIARES_R4.primeiraTelaCompilacoesAposTrocaMax &&
		rHead.medianaMaxRafEntradaMs <= LIMIARES_R4.primeiraTelaMaxRafEntradaMs;

	return {
		head: rHead,
		ref0981: rRef,
		emptyHtml: rEmpty,
		tetoAteTrocaVsEmptyMs,
		tetoCarregandoAposR1Ms,
		tetoAnimandoMs,
		razaoSplashVs0981: razaoSplash,
		razaoFcpVs0981: razaoFcp,
		passou,
	};
}

/**
 * Sonda 3 (Item 4): `/?futuras` sem telemetria sob rede lenta (3.500 ms no chunk `futuras*.js`)
 * não pode fazer Vitrine surgir de repente em 1 quadro nem gerar erro.
 */
export async function testarFuturasRedeLentaSemTelemetria(browser, urlBase) {
	const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
	const page = await ctx.newPage();
	const erros = [];
	page.on('pageerror', (e) => erros.push(e.message));

	let atrasouChunk = false;
	let liberarChunk = null;
	const pLiberarChunk = new Promise((r) => {
		liberarChunk = r;
	});
	await page.route('**/*futuras*.js*', async (route) => {
		atrasouChunk = true;
		await pLiberarChunk;
		await route.continue();
	});

	try {
		await page.goto(`${urlBase}/?futuras`, { waitUntil: 'load', timeout: 30000 });
		await page.waitForFunction(() => window.__wrSplashEstado?.fase === 'finalizada', undefined, { timeout: 25000 });
		// Aguarda a sala pousar com as 4 Vitrines de lançamento (tQ ≈ 1,75 s) antes de entregar o chunk futuras.js
		// simulando rede lenta: se surgir de repente em 1 quadro sem subir do piso, o salto consecutivo reprova!
		await page.waitForTimeout(1750);
		const bufAntes = await page.screenshot();
		const rawAntes = (await decodificarRaw(bufAntes)).data;
		liberarChunk();

		const quadros = [{ t: Date.now(), nObras: 4, raw: rawAntes }];
		const tIni = Date.now();
		let viu7Obras = false;
		let tApos7 = null;
		while (Date.now() - tIni < 3500) {
			const nObras = await page.evaluate(() => document.querySelectorAll('main [data-quarto-obras] li').length);
			if (nObras >= LIMIARES_R4.futurasRedeLentaMinObras && !viu7Obras) {
				viu7Obras = true;
				tApos7 = Date.now();
			}
			const buf = await page.screenshot();
			quadros.push({ t: Date.now(), nObras, raw: (await decodificarRaw(buf)).data });
			if (tApos7 !== null && Date.now() - tApos7 > 950) break;
		}

		// Verifica se o maior salto consecutivo durante a aparição das Vitrines futuras é suave
		// (um pop instantâneo de 3 Vitrines inteiras de uma só vez concentra ~100% do diff em 1 quadro e > 0,35% da tela!)
		let maxSaltoPx = 0;
		for (let i = 1; i < quadros.length; i++) {
			const diffPx = pixelmatch(quadros[i - 1].raw, quadros[i].raw, null, 1440, 900, { threshold: 0.08 });
			if (diffPx > maxSaltoPx) maxSaltoPx = diffPx;
		}
		const diffTotalAntesVsFinalPx =
			quadros.length >= 2
				? pixelmatch(quadros[0].raw, quadros[quadros.length - 1].raw, null, 1440, 900, { threshold: 0.08 })
				: 0;
		const maxSaltoPct = Number(((maxSaltoPx / (1440 * 900)) * 100).toFixed(4));
		const maxFracaoPop =
			diffTotalAntesVsFinalPx > 50 ? Number((maxSaltoPx / diffTotalAntesVsFinalPx).toFixed(3)) : 0;
		const nObrasFinal = await page.evaluate(() => document.querySelectorAll('main [data-quarto-obras] li').length);
		const passou =
			erros.length === 0 &&
			atrasouChunk &&
			nObrasFinal >= LIMIARES_R4.futurasRedeLentaMinObras &&
			maxSaltoPct <= LIMIARES_R4.futurasRedeLentaSaltoMaxPct &&
			maxFracaoPop <= LIMIARES_R4.futurasRedeLentaMaxFracaoPop;

		return {
			erros,
			atrasouChunk,
			nObrasFinal,
			quadrosCapturados: quadros.length,
			diffTotalAntesVsFinalPx,
			maxSaltoConsecutivoPx: maxSaltoPx,
			maxSaltoConsecutivoPct: maxSaltoPct,
			maxFracaoPopEmUmQuadro: maxFracaoPop,
			passou,
		};
	} finally {
		liberarChunk?.();
		await ctx.close();
	}
}

/**
 * Sonda 4 (Item 4): confirma que os `.replace()` sobre o `LineMaterial` do Three falham alto
 * tanto no build (`astro.config.mjs`) quanto no runtime (`linhas.ts`) se o texto-âncora mudar.
 */
export function testarFailLoudLineMaterial() {
	const linhasPath = path.join(ROOT_DIR, 'src', 'scripts', 'quarto', 'linhas.ts');
	const astroCfgPath = path.join(ROOT_DIR, 'astro.config.mjs');
	const linhasSrc = fs.readFileSync(linhasPath, 'utf8');
	const astroSrc = fs.readFileSync(astroCfgPath, 'utf8');

	// 1. Verifica presença de guarda fail-loud em astro.config.mjs (build) e linhas.ts (runtime)
	const temGuardaBuild = /LineMaterial/.test(astroSrc) && /throw new Error/.test(astroSrc);
	const temGuardaRuntime = /throw new Error/.test(linhasSrc) && !/shader\.vertexShader\s*=\s*shader\.vertexShader\s*\.replace\(/.test(linhasSrc);

	// 2. Testa de verdade (sabotagem controlada no build) se alterar uma âncora do LineMaterial.js falha o build
	let buildFalhouComAncoraQuebrada = false;
	if (temGuardaBuild) {
		const lmPath = path.join(ROOT_DIR, 'node_modules', 'three', 'examples', 'jsm', 'lines', 'LineMaterial.js');
		const lmOrig = fs.readFileSync(lmPath, 'utf8');
		try {
			const lmQuebrado = lmOrig.replace('vec4 clipStart = projectionMatrix * start;', 'vec4 clipStartBroken = projectionMatrix * start;');
			fs.writeFileSync(lmPath, lmQuebrado);
			const res = spawnSync('npx astro build', { cwd: ROOT_DIR, shell: true, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
			buildFalhouComAncoraQuebrada = res.status !== 0 && /LineMaterial|âncora|ancora/i.test(`${res.stdout}\n${res.stderr}`);
		} finally {
			fs.writeFileSync(lmPath, lmOrig);
		}
		// Restaura dist limpo após sabotagem de build
		spawnSync('npm run build', { cwd: ROOT_DIR, shell: true, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
	}

	return {
		temGuardaBuild,
		temGuardaRuntime,
		buildFalhouComAncoraQuebrada,
		passou: temGuardaBuild && temGuardaRuntime && buildFalhouComAncoraQuebrada,
	};
}
