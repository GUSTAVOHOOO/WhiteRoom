import * as THREE from 'three';
import {
	H,
	MARCOS_POS_FRAC,
	PATAMARES,
	PEDRA,
	TRILHA_ARCO_RETA,
	TRILHA_GEOMETRIA_BASE,
	TRILHA_LARGURA_FIM,
	TRILHA_LARGURA_INICIO,
	TRILHA_MEDIDAS,
	alturaTerreno,
	h,
	type TrechoTrilha,
} from '../medidas';
import {
	CORES_ID,
	PALETA_V0,
	criarMaterialFabricado,
	criarMaterialNatureza,
	type ModoCor,
} from '../paleta';
import {
	criarCaixaChanfrada,
	mesclarGeometrias,
	pintarConstante,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesTrilha {
	modoCor: ModoCor;
}

export interface SecaoTrilha {
	readonly centro: THREE.Vector3;
	readonly esquerda: THREE.Vector3;
	readonly direita: THREE.Vector3;
	readonly largura: number;
	readonly t: number;
}

export interface AmostraCentroTrilha {
	readonly u: number;
	readonly s: number;
	readonly x: number;
	readonly z: number;
	readonly ySuperficie: number;
	readonly tx: number;
	readonly tz: number;
	readonly nx: number; // normal à direita em XZ: (-tz, tx)
	readonly nz: number;
	readonly largura: number;
	readonly trecho: TrechoTrilha;
}

const COMP_TOTAL_M = TRILHA_GEOMETRIA_BASE.comprimentoTotalFrac * H;
const S_ESC1_INI_M = TRILHA_GEOMETRIA_BASE.esc1.s0Frac * H;
const S_ESC1_FIM_M = TRILHA_GEOMETRIA_BASE.esc1.s1Frac * H;
const S_ESC2_INI_M = TRILHA_GEOMETRIA_BASE.esc2.s0Frac * H;
const S_ESC2_FIM_M = TRILHA_GEOMETRIA_BASE.esc2.s1Frac * H;

function avaliarSuperficieYEmS(s: number): number {
	const topoOff = TRILHA_MEDIDAS.espessuraFita;
	if (s < S_ESC1_INI_M) return PATAMARES.p1 + topoOff;
	if (s <= S_ESC1_FIM_M) {
		const n = TRILHA_ARCO_RETA.numDegrausEsc1;
		const f = Math.max(0, Math.min(0.999999, (s - S_ESC1_INI_M) / Math.max(1e-9, S_ESC1_FIM_M - S_ESC1_INI_M)));
		const deg = Math.min(n, Math.floor(f * n) + 1);
		return PATAMARES.p1 + topoOff + ((PATAMARES.p2 - PATAMARES.p1) * deg) / n;
	}
	if (s < S_ESC2_INI_M) return PATAMARES.p2 + topoOff;
	if (s <= S_ESC2_FIM_M) {
		const n = TRILHA_ARCO_RETA.numDegrausEsc2;
		const f = Math.max(0, Math.min(0.999999, (s - S_ESC2_INI_M) / Math.max(1e-9, S_ESC2_FIM_M - S_ESC2_INI_M)));
		const deg = Math.min(n, Math.floor(f * n) + 1);
		return PATAMARES.p2 + topoOff + ((PATAMARES.p3 - PATAMARES.p2) * deg) / n;
	}
	return PATAMARES.p3 + topoOff;
}

/**
 * Avalia analiticamente posição, tangente, normal direita, largura contínua e altura do piso
 * em qualquer distância de arco s ∈ [0, L] da linha central única em arco-e-reta.
 */
export function avaliarLinhaCentralEmS(sEntrada: number): AmostraCentroTrilha {
	const s = Math.max(0, Math.min(COMP_TOTAL_M, sEntrada));
	const sFrac = s / H;
	const segs = TRILHA_GEOMETRIA_BASE.segmentos;
	let seg = segs[segs.length - 1];
	for (let i = 0; i < segs.length; i++) {
		if (sFrac <= segs[i].s1Frac + 1e-12) {
			seg = segs[i];
			break;
		}
	}
	const f = Math.max(0, Math.min(1, (sFrac - seg.s0Frac) / Math.max(1e-9, seg.s1Frac - seg.s0Frac)));

	let xFrac: number;
	let zFrac: number;
	let th: number;
	if (seg.tipo === 'reta') {
		xFrac = seg.x0Frac + (seg.x1Frac - seg.x0Frac) * f;
		zFrac = seg.z0Frac + (seg.z1Frac - seg.z0Frac) * f;
		th = seg.th0;
	} else {
		th = seg.th0 + (seg.th1 - seg.th0) * f;
		const nx = Math.cos(th);
		const nz = Math.sin(th);
		xFrac = seg.cxFrac - seg.dir * seg.RFrac * nx;
		zFrac = seg.czFrac - seg.dir * seg.RFrac * nz;
	}

	const tx = Math.sin(th);
	const tz = -Math.cos(th);
	const nx = Math.cos(th);
	const nz = Math.sin(th);
	const u = s / COMP_TOTAL_M;
	const largura = TRILHA_LARGURA_INICIO + (TRILHA_LARGURA_FIM - TRILHA_LARGURA_INICIO) * u;

	return {
		u,
		s,
		x: xFrac * H,
		z: zFrac * H,
		ySuperficie: avaliarSuperficieYEmS(s),
		tx,
		tz,
		nx,
		nz,
		largura,
		trecho: seg.trecho,
	};
}

/**
 * Amostra a linha central em N passos iguais (padrão 100 => passo de 1%, 101 amostras u ∈ [0, 1])
 * para o gate de continuidade da trilha.
 */
export function amostrarLinhaCentralPassos(passos = 100): AmostraCentroTrilha[] {
	const out: AmostraCentroTrilha[] = [];
	for (let i = 0; i <= passos; i++) {
		out.push(avaliarLinhaCentralEmS((i / passos) * COMP_TOTAL_M));
	}
	return out;
}

/**
 * Amostra N seções transversais (esquerda, centro, direita) ao longo de TODA a fita contínua
 * da trilha em S para o gate de largura visível em 48 seções.
 */
export function amostrarSecoesTrilha(numSecoes = 48): SecaoTrilha[] {
	const secoes: SecaoTrilha[] = [];
	for (let i = 0; i < numSecoes; i++) {
		const t = 0.015 + (i / (numSecoes - 1)) * 0.97;
		const a = avaliarLinhaCentralEmS(t * COMP_TOTAL_M);
		const centro = new THREE.Vector3(a.x, a.ySuperficie + h(0.001), a.z);
		const dirDir = new THREE.Vector3(a.nx, 0, a.nz);
		secoes.push({
			centro,
			esquerda: centro.clone().addScaledVector(dirDir, -a.largura * 0.42),
			direita: centro.clone().addScaledVector(dirDir, a.largura * 0.42),
			largura: a.largura,
			t,
		});
	}
	return secoes;
}

export function amostrarCentroTrilha(passos = 80): THREE.Vector3[] {
	return amostrarSecoesTrilha(passos).map((s) => s.centro);
}

function criarConstrutorMalha() {
	const pos: number[] = [];
	const col: number[] = [];
	const cTmp = new THREE.Color();

	function tri(
		a: [number, number, number],
		b: [number, number, number],
		c: [number, number, number],
		hex: string,
	): void {
		cTmp.set(hex);
		pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
		col.push(cTmp.r, cTmp.g, cTmp.b, cTmp.r, cTmp.g, cTmp.b, cTmp.r, cTmp.g, cTmp.b);
	}

	function quad(
		a: [number, number, number],
		b: [number, number, number],
		c: [number, number, number],
		d: [number, number, number],
		hex: string,
	): void {
		tri(a, b, c, hex);
		tri(a, c, d, hex);
	}

	function finalizar(): THREE.BufferGeometry {
		const geo = new THREE.BufferGeometry();
		geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
		geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
		geo.computeVertexNormals();
		return geo;
	}

	return { tri, quad, finalizar };
}

/**
 * Gera estações s com passo mínimo seguro (>= 0,5 mm >> toleranciaSolda 0,1 mm),
 * compartilhadas entre `trilha-fita` e `trilha-guias` para paralelismo exato em curvas!
 */
function gerarEstacoesTrechoPlano(
	sInicio: number,
	sFim: number,
	rampaAntesFim: number,
	passosPrincipais: number,
): number[] {
	const minPasso = h(0.0005);
	const out: number[] = [];
	const push = (sA: number, sB: number, passos: number) => {
		for (let i = 0; i <= passos; i++) {
			const v = sA + ((sB - sA) * i) / passos;
			if (out.length === 0 || v - out[out.length - 1] >= minPasso) {
				out.push(v);
			}
		}
	};
	if (rampaAntesFim > minPasso * 2 && sFim - rampaAntesFim > sInicio + minPasso * 2) {
		push(sInicio, sFim - rampaAntesFim, passosPrincipais);
		push(sFim - rampaAntesFim, sFim, 2);
	} else {
		push(sInicio, sFim, passosPrincipais);
	}
	if (out[out.length - 1] !== sFim) {
		if (sFim - out[out.length - 1] < minPasso && out.length > 1) {
			out[out.length - 1] = sFim;
		} else {
			out.push(sFim);
		}
	}
	return out;
}

/**
 * Constrói um trecho plano da fita única (fechado, manifold, sem dobra interna, sem z-fighting).
 */
function criarTrechoFitaPlana(opcoes: {
	estacoesS: readonly number[];
	yPatamar: number;
	corTopo: string;
	corBorda: string;
}): THREE.BufferGeometry {
	const { quad, finalizar } = criarConstrutorMalha();
	const y0 = opcoes.yPatamar + TRILHA_MEDIDAS.folgaSolo;
	const y1 = opcoes.yPatamar + TRILHA_MEDIDAS.espessuraFita;

	const esq: [number, number][] = [];
	const dir: [number, number][] = [];

	for (const s of opcoes.estacoesS) {
		const a = avaliarLinhaCentralEmS(s);
		const meia = a.largura * 0.5;
		esq.push([a.x - a.nx * meia, a.z - a.nz * meia]);
		dir.push([a.x + a.nx * meia, a.z + a.nz * meia]);
	}

	const n = opcoes.estacoesS.length - 1;
	for (let i = 0; i < n; i++) {
		const L0 = esq[i];
		const L1 = esq[i + 1];
		const R0 = dir[i];
		const R1 = dir[i + 1];
		quad([L0[0], y1, L0[1]], [R0[0], y1, R0[1]], [R1[0], y1, R1[1]], [L1[0], y1, L1[1]], opcoes.corTopo);
		quad([L0[0], y0, L0[1]], [L1[0], y0, L1[1]], [R1[0], y0, R1[1]], [R0[0], y0, R0[1]], opcoes.corBorda);
		quad([L1[0], y0, L1[1]], [L0[0], y0, L0[1]], [L0[0], y1, L0[1]], [L1[0], y1, L1[1]], opcoes.corBorda);
		quad([R0[0], y0, R0[1]], [R1[0], y0, R1[1]], [R1[0], y1, R1[1]], [R0[0], y1, R0[1]], opcoes.corBorda);
	}
	quad(
		[esq[0][0], y0, esq[0][1]],
		[dir[0][0], y0, dir[0][1]],
		[dir[0][0], y1, dir[0][1]],
		[esq[0][0], y1, esq[0][1]],
		opcoes.corBorda,
	);
	quad(
		[dir[n][0], y0, dir[n][1]],
		[esq[n][0], y0, esq[n][1]],
		[esq[n][0], y1, esq[n][1]],
		[dir[n][0], y1, dir[n][1]],
		opcoes.corBorda,
	);

	return finalizar();
}

/**
 * Constrói UMA ESCADA MONOLÍTICA FECHADA E MANIFOLD como fatias perpendiculares da fita única!
 */
function criarEscadaMonolitica(opcoes: {
	sInicio: number;
	sFim: number;
	yBase: number;
	yTopo: number;
	numDegraus: number;
	corPiso: string;
	corEspelho: string;
}): THREE.BufferGeometry {
	const { quad, finalizar } = criarConstrutorMalha();
	const n = opcoes.numDegraus;
	const comp = opcoes.sFim - opcoes.sInicio;
	const passoS = comp / n;
	const yFundo = opcoes.yBase + TRILHA_MEDIDAS.folgaSolo;
	const yIniSup = opcoes.yBase + TRILHA_MEDIDAS.espessuraFita;
	const deltaY = opcoes.yTopo - opcoes.yBase;
	const espelho = deltaY / n;

	const estacoes: { L: [number, number]; R: [number, number] }[] = [];
	for (let k = 0; k <= n; k++) {
		const a = avaliarLinhaCentralEmS(opcoes.sInicio + k * passoS);
		const meia = a.largura * 0.5;
		estacoes.push({
			L: [a.x - a.nx * meia, a.z - a.nz * meia],
			R: [a.x + a.nx * meia, a.z + a.nz * meia],
		});
	}

	const yDeg = (k: number): number => yIniSup + k * espelho;

	for (let k = 0; k < n; k++) {
		const yLow = k === 0 ? yFundo : yDeg(k);
		const yHigh = yDeg(k + 1);
		const L0 = estacoes[k].L;
		const R0 = estacoes[k].R;
		const L1 = estacoes[k + 1].L;
		const R1 = estacoes[k + 1].R;

		quad([L0[0], yLow, L0[1]], [R0[0], yLow, R0[1]], [R0[0], yHigh, R0[1]], [L0[0], yHigh, L0[1]], opcoes.corEspelho);
		quad([L0[0], yHigh, L0[1]], [R0[0], yHigh, R0[1]], [R1[0], yHigh, R1[1]], [L1[0], yHigh, L1[1]], opcoes.corPiso);
		quad([L0[0], yFundo, L0[1]], [L1[0], yFundo, L1[1]], [R1[0], yFundo, R1[1]], [R0[0], yFundo, R0[1]], opcoes.corEspelho);

		for (let m = 0; m <= k; m++) {
			const ya = m === 0 ? yFundo : yDeg(m);
			const yb = yDeg(m + 1);
			quad([L1[0], ya, L1[1]], [L0[0], ya, L0[1]], [L0[0], yb, L0[1]], [L1[0], yb, L1[1]], opcoes.corEspelho);
			quad([R0[0], ya, R0[1]], [R1[0], ya, R1[1]], [R1[0], yb, R1[1]], [R0[0], yb, R0[1]], opcoes.corEspelho);
		}
	}

	const Ln = estacoes[n].L;
	const Rn = estacoes[n].R;
	for (let m = 0; m < n; m++) {
		const ya = m === 0 ? yFundo : yDeg(m);
		const yb = yDeg(m + 1);
		quad([Rn[0], ya, Rn[1]], [Ln[0], ya, Ln[1]], [Ln[0], yb, Ln[1]], [Rn[0], yb, Rn[1]], opcoes.corEspelho);
	}

	return finalizar();
}

/**
 * Constrói UM MEIO-FIO / MURETA CONTÍNUO E WATERTIGHT ao longo de TODA a trilha (lado = -1 esq ou +1 dir).
 * Compartilha exatamente as mesmas estações s de `trilha-fita` nos trechos planos -> 0 cruzamentos e 0 degenerados!
 */
function criarMeioFioMuretaContinuo(
	lado: -1 | 1,
	corHex: string,
	sAto1: readonly number[],
	sAto2: readonly number[],
	sAto3: readonly number[],
): THREE.BufferGeometry {
	const fSolo = TRILHA_MEDIDAS.folgaSolo;
	const eFita = TRILHA_MEDIDAS.espessuraFita;
	const hPlano = TRILHA_MEDIDAS.alturaMeioFioSobreFita;
	const hEsc = TRILHA_MEDIDAS.alturaMuretaSobreDegrau;
	const folgaM = TRILHA_MEDIDAS.folgaMeioFio;
	const largM = TRILHA_MEDIDAS.larguraMeioFio;

	const e1 = (PATAMARES.p2 - PATAMARES.p1) / TRILHA_ARCO_RETA.numDegrausEsc1;
	const e2 = (PATAMARES.p3 - PATAMARES.p2) / TRILHA_ARCO_RETA.numDegrausEsc2;
	const passoS1 = (S_ESC1_FIM_M - S_ESC1_INI_M) / TRILHA_ARCO_RETA.numDegrausEsc1;
	const passoS2 = (S_ESC2_FIM_M - S_ESC2_INI_M) / TRILHA_ARCO_RETA.numDegrausEsc2;
	const rampaTrans = h(0.014);
	const minPasso = h(0.0005);

	const estacoesS: number[] = [];
	const pushVal = (v: number) => {
		if (estacoesS.length === 0 || v - estacoesS[estacoesS.length - 1] >= minPasso) {
			estacoesS.push(v);
		}
	};
	const pushIntervalo = (sA: number, sB: number, passos: number) => {
		for (let i = 0; i <= passos; i++) {
			pushVal(sA + ((sB - sA) * i) / passos);
		}
	};

	for (const v of sAto1) pushVal(v);
	pushVal(S_ESC1_INI_M);
	pushIntervalo(S_ESC1_INI_M, S_ESC1_FIM_M - passoS1, TRILHA_ARCO_RETA.numDegrausEsc1 - 1);
	pushIntervalo(S_ESC1_FIM_M - passoS1, S_ESC1_FIM_M, 2);
	const idxDegrauBase1 = estacoesS.length - 1;
	for (const v of sAto2) pushVal(v);
	pushVal(S_ESC2_INI_M);
	pushIntervalo(S_ESC2_INI_M, S_ESC2_FIM_M - passoS2, TRILHA_ARCO_RETA.numDegrausEsc2 - 1);
	pushIntervalo(S_ESC2_FIM_M - passoS2, S_ESC2_FIM_M, 2);
	const idxDegrauBase2 = estacoesS.length - 1;
	for (const v of sAto3) pushVal(v);

	function topoMuretaEmS(s: number): number {
		const yP1 = PATAMARES.p1 + eFita + hPlano;
		const yP2 = PATAMARES.p2 + eFita + hPlano;
		const yP3 = PATAMARES.p3 + eFita + hPlano;

		const yEsc1Ini = PATAMARES.p1 + eFita + e1 + hEsc;
		const sEsc1TopoRampa = S_ESC1_FIM_M - passoS1;
		const yEsc2Ini = PATAMARES.p2 + eFita + e2 + hEsc;
		const sEsc2TopoRampa = S_ESC2_FIM_M - passoS2;

		if (s <= S_ESC1_INI_M - rampaTrans) return yP1;
		if (s <= S_ESC1_INI_M) {
			const f = (s - (S_ESC1_INI_M - rampaTrans)) / rampaTrans;
			return yP1 + (yEsc1Ini - yP1) * f;
		}
		if (s <= sEsc1TopoRampa) {
			const f = (s - S_ESC1_INI_M) / Math.max(1e-6, sEsc1TopoRampa - S_ESC1_INI_M);
			return yEsc1Ini + (yP2 - yEsc1Ini) * f;
		}
		if (s <= S_ESC2_INI_M - rampaTrans) return yP2;
		if (s <= S_ESC2_INI_M) {
			const f = (s - (S_ESC2_INI_M - rampaTrans)) / rampaTrans;
			return yP2 + (yEsc2Ini - yP2) * f;
		}
		if (s <= sEsc2TopoRampa) {
			const f = (s - S_ESC2_INI_M) / Math.max(1e-6, sEsc2TopoRampa - S_ESC2_INI_M);
			return yEsc2Ini + (yP3 - yEsc2Ini) * f;
		}
		return yP3;
	}

	const Lpt: [number, number][] = [];
	const Rpt: [number, number][] = [];
	const yTops: number[] = [];

	for (const s of estacoesS) {
		const a = avaliarLinhaCentralEmS(s);
		const dIn = a.largura * 0.5 + folgaM;
		const dOut = dIn + largM;
		if (lado === -1) {
			Lpt.push([a.x - a.nx * dOut, a.z - a.nz * dOut]);
			Rpt.push([a.x - a.nx * dIn, a.z - a.nz * dIn]);
		} else {
			Lpt.push([a.x + a.nx * dIn, a.z + a.nz * dIn]);
			Rpt.push([a.x + a.nx * dOut, a.z + a.nz * dOut]);
		}
		yTops.push(topoMuretaEmS(s));
	}

	const { tri, quad, finalizar } = criarConstrutorMalha();
	const nSeg = Lpt.length - 1;
	const yBaseSeg = (i: number): number => {
		if (i < idxDegrauBase1) return PATAMARES.p1 + fSolo;
		if (i < idxDegrauBase2) return PATAMARES.p2 + fSolo;
		return PATAMARES.p3 + fSolo;
	};

	for (let i = 0; i < nSeg; i++) {
		const L0 = Lpt[i];
		const L1 = Lpt[i + 1];
		const R0 = Rpt[i];
		const R1 = Rpt[i + 1];
		const yt0 = yTops[i];
		const yt1 = yTops[i + 1];
		const yb = yBaseSeg(i);

		quad([L0[0], yt0, L0[1]], [R0[0], yt0, R0[1]], [R1[0], yt1, R1[1]], [L1[0], yt1, L1[1]], corHex);
		quad([L0[0], yb, L0[1]], [L1[0], yb, L1[1]], [R1[0], yb, R1[1]], [R0[0], yb, R0[1]], corHex);

		const sobeNoFim = i + 1 === idxDegrauBase1 || i + 1 === idxDegrauBase2;
		if (sobeNoFim) {
			const ybProx = yBaseSeg(i + 1);
			quad([R1[0], yb, R1[1]], [L1[0], yb, L1[1]], [L1[0], ybProx, L1[1]], [R1[0], ybProx, R1[1]], corHex);

			tri([L1[0], yb, L1[1]], [L0[0], yb, L0[1]], [L1[0], ybProx, L1[1]], corHex);
			tri([L0[0], yb, L0[1]], [L0[0], yt0, L0[1]], [L1[0], ybProx, L1[1]], corHex);
			tri([L0[0], yt0, L0[1]], [L1[0], yt1, L1[1]], [L1[0], ybProx, L1[1]], corHex);

			tri([R0[0], yb, R0[1]], [R1[0], yb, R1[1]], [R1[0], ybProx, R1[1]], corHex);
			tri([R0[0], yb, R0[1]], [R1[0], ybProx, R1[1]], [R0[0], yt0, R0[1]], corHex);
			tri([R0[0], yt0, R0[1]], [R1[0], ybProx, R1[1]], [R1[0], yt1, R1[1]], corHex);
		} else {
			quad([L1[0], yb, L1[1]], [L0[0], yb, L0[1]], [L0[0], yt0, L0[1]], [L1[0], yt1, L1[1]], corHex);
			quad([R0[0], yb, R0[1]], [R1[0], yb, R1[1]], [R1[0], yt1, R1[1]], [R0[0], yt0, R0[1]], corHex);
		}
	}

	const yb0 = yBaseSeg(0);
	quad(
		[Lpt[0][0], yb0, Lpt[0][1]],
		[Rpt[0][0], yb0, Rpt[0][1]],
		[Rpt[0][0], yTops[0], Rpt[0][1]],
		[Lpt[0][0], yTops[0], Lpt[0][1]],
		corHex,
	);

	const ybn = yBaseSeg(nSeg - 1);
	quad(
		[Rpt[nSeg][0], ybn, Rpt[nSeg][1]],
		[Lpt[nSeg][0], ybn, Lpt[nSeg][1]],
		[Lpt[nSeg][0], yTops[nSeg], Lpt[nSeg][1]],
		[Rpt[nSeg][0], yTops[nSeg], Rpt[nSeg][1]],
		corHex,
	);

	return finalizar();
}

/**
 * Bloco canônico de degrau de pedra (altura exata 3% H conforme tabela!).
 */
export function criarGeometriaDegrau(corHex: string): THREE.BufferGeometry {
	const geo = criarCaixaChanfrada(
		PEDRA.degrauLargura,
		PEDRA.degrauAltura,
		PEDRA.degrauProfundidade,
		h(0.004),
	);
	transformarGeometria(geo, { pos: [0, PEDRA.degrauAltura * 0.5, 0] });
	return pintarConstante(geo, corHex);
}

/**
 * Trilha contínua em S construída como UMA FITA SÓ sobre linha central analítica arco-e-reta:
 * - `trilha-fita`: trechos planos nos 3 patamares
 * - `escada-1` e `escada-2`: escadas monolíticas como fatias perpendiculares da fita, largura contínua, espelhos <= 2,5% H
 * - `trilha-guias`: meio-fio contínuo nos planos virando mureta encaixada nos lances, sem pontas soltas
 * - `marcos-lote`: 3 marcos baixos de pedra clara com faixa #FFE100
 */
export function criarTrilha(opcoes: OpcoesTrilha): THREE.Object3D {
	const grupo = new THREE.Group();
	grupo.name = 'trilha-grupo';

	const [terraClaro, terraMedio] = PALETA_V0.terraCorte;
	const [pedraClaro, pedraMedio, pedraEscuro] = PALETA_V0.pedraAbrigo;

	const idMode = opcoes.modoCor === 'id';
	const corFitaTopo = idMode ? CORES_ID.trilha : terraClaro;
	const corFitaBorda = idMode ? CORES_ID.trilha : terraMedio;
	const corGuia = idMode ? CORES_ID.miniMundo : pedraMedio;
	const corEscadaPiso = idMode ? CORES_ID.trilha : pedraClaro;
	const corEscadaEspelho = idMode ? CORES_ID.trilha : pedraMedio;

	const emenda = TRILHA_MEDIDAS.folgaEmenda;
	const rampaTrans = h(0.014);

	const sAto1 = gerarEstacoesTrechoPlano(0, S_ESC1_INI_M - emenda, rampaTrans, 22);
	const sAto2 = gerarEstacoesTrechoPlano(S_ESC1_FIM_M + emenda, S_ESC2_INI_M - emenda, rampaTrans, 20);
	const sAto3 = gerarEstacoesTrechoPlano(S_ESC2_FIM_M + emenda, COMP_TOTAL_M, 0, 10);

	const matTrilha = criarMaterialNatureza({
		modoCor: opcoes.modoCor,
		vertexColors: true,
	});

	const grupoTrilha = new THREE.Group();
	grupoTrilha.name = 'trilha';

	const geoFita = mesclarGeometrias([
		criarTrechoFitaPlana({ estacoesS: sAto1, yPatamar: PATAMARES.p1, corTopo: corFitaTopo, corBorda: corFitaBorda }),
		criarTrechoFitaPlana({ estacoesS: sAto2, yPatamar: PATAMARES.p2, corTopo: corFitaTopo, corBorda: corFitaBorda }),
		criarTrechoFitaPlana({ estacoesS: sAto3, yPatamar: PATAMARES.p3, corTopo: corFitaTopo, corBorda: corFitaBorda }),
	]);
	const meshFita = new THREE.Mesh(geoFita, matTrilha);
	meshFita.name = 'trilha-fita';
	meshFita.castShadow = true;
	meshFita.receiveShadow = true;
	grupoTrilha.add(meshFita);

	const geoEsc1 = criarEscadaMonolitica({
		sInicio: S_ESC1_INI_M,
		sFim: S_ESC1_FIM_M,
		yBase: PATAMARES.p1,
		yTopo: PATAMARES.p2,
		numDegraus: TRILHA_ARCO_RETA.numDegrausEsc1,
		corPiso: corEscadaPiso,
		corEspelho: corEscadaEspelho,
	});
	const meshEsc1 = new THREE.Mesh(geoEsc1, matTrilha);
	meshEsc1.name = 'escada-1';
	meshEsc1.castShadow = true;
	meshEsc1.receiveShadow = true;
	grupoTrilha.add(meshEsc1);

	const geoEsc2 = criarEscadaMonolitica({
		sInicio: S_ESC2_INI_M,
		sFim: S_ESC2_FIM_M,
		yBase: PATAMARES.p2,
		yTopo: PATAMARES.p3,
		numDegraus: TRILHA_ARCO_RETA.numDegrausEsc2,
		corPiso: corEscadaPiso,
		corEspelho: corEscadaEspelho,
	});
	const meshEsc2 = new THREE.Mesh(geoEsc2, matTrilha);
	meshEsc2.name = 'escada-2';
	meshEsc2.castShadow = true;
	meshEsc2.receiveShadow = true;
	grupoTrilha.add(meshEsc2);

	const geoGuias = mesclarGeometrias([
		criarMeioFioMuretaContinuo(-1, corGuia, sAto1, sAto2, sAto3),
		criarMeioFioMuretaContinuo(1, corGuia, sAto1, sAto2, sAto3),
	]);
	const meshGuias = new THREE.Mesh(geoGuias, matTrilha);
	meshGuias.name = 'trilha-guias';
	meshGuias.castShadow = true;
	meshGuias.receiveShadow = true;
	grupoTrilha.add(meshGuias);

	grupo.add(grupoTrilha);

	// 3 Marcos de lote: placas baixas de pedra clara com faixa #FFE100 encostadas na trilha
	const geosMarcos: THREE.BufferGeometry[] = [];
	const wPlaca = h(0.036);
	const hPlaca = h(0.038);
	const tPlaca = h(0.015);
	const hFaixa = h(0.011);

	for (const m of MARCOS_POS_FRAC) {
		const mx = m.x * H;
		const mz = m.z * H;
		const ySolo = alturaTerreno(mx, mz);

		const sapata = pintarConstante(
			criarCaixaChanfrada(wPlaca * 1.14, h(0.008), tPlaca * 1.24, h(0.0018)),
			idMode ? CORES_ID.miniMundo : pedraEscuro,
		);
		transformarGeometria(sapata, { pos: [mx, ySolo + h(0.004), mz], rot: [0, m.rotY, 0] });
		geosMarcos.push(sapata);

		const placa = pintarConstante(
			criarCaixaChanfrada(wPlaca, hPlaca, tPlaca, h(0.003)),
			idMode ? CORES_ID.miniMundo : pedraClaro,
		);
		transformarGeometria(placa, {
			pos: [mx, ySolo + h(0.0088) + hPlaca * 0.5, mz],
			rot: [0, m.rotY, 0],
		});
		geosMarcos.push(placa);

		const faixa = pintarConstante(
			criarCaixaChanfrada(wPlaca + h(0.0024), hFaixa, tPlaca + h(0.0024), h(0.0016)),
			idMode ? CORES_ID.acento : PALETA_V0.acento,
		);
		transformarGeometria(faixa, {
			pos: [mx, ySolo + h(0.0088) + hPlaca * 0.72, mz],
			rot: [0, m.rotY, 0],
		});
		geosMarcos.push(faixa);
	}

	const meshMarcos = new THREE.Mesh(
		mesclarGeometrias(geosMarcos),
		criarMaterialFabricado({
			modoCor: opcoes.modoCor,
			vertexColors: true,
		}),
	);
	meshMarcos.name = 'marcos-lote';
	meshMarcos.castShadow = true;
	meshMarcos.receiveShadow = true;
	grupo.add(meshMarcos);

	return grupo;
}
