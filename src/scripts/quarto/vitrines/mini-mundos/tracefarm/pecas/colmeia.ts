import * as THREE from 'three';
import { COLMEIA, H, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialFabricado, type ModoCor } from '../paleta';
import {
	mesclarGeometrias,
	pintarConstante,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesColmeia {
	modoCor: ModoCor;
	nome?: string;
	/** Apenas para prova de sabotagem no gate A4 (nunca ativo em produção) */
	sabotagem?: 'tampa-inclinada' | 'caixas-iguais' | 'alvado-claro';
}

/** Cor da família terra-corte escurecida para a fenda do alvado (OKLCH L=0,327 >= 0,28, h=47°; sem exceção fresta) */
export const COR_FRESTA_ALVADO = '#4a2c1d';

export const ficha = {
	id: 'tracefarm/colmeia/01',
	nome: 'Colmeia Langstroth (TraceFarm)',
	tipo: 'colmeia' as const,
	categoria: 'fabricado' as const,
	fechada: true,
	alturaH: H,
	fraseMinima:
		'colmeia = cavalete fino + fundo com pista de alvado + ninho alto + melgueira baixa + tampa plana',
	decisaoManual:
		'dobra de papel inclinada (~48°) na face frontal do ninho alinhada nos cantos superiores ao chanfro lateral (zero entalhe a 90°/270°), puxador rebaixado real, alvado em 0,54% H em terra-corte escurecida (sem exceção de fresta), junta fina escura entre ninho e melgueira e cavalete seco em terra-escura separando nitidamente do chão',
	excecoesCor: [{ hex: COR_FRESTA_ALVADO, familia: 'terra-corte', motivo: 'fenda-escura' }],
	familiasCor: ['mel-madeira', 'terra-corte'],
};

export const paleta = {
	escopo: 'mini-mundo' as const,
	familias: [
		{ nome: 'folhagem-oliva', degraus: [...PALETA_V0.folhagemOliva] },
		{ nome: 'passaporte-mata', degraus: [...PALETA_V0.passaporteMata] },
		{ nome: 'mel-madeira', degraus: [...PALETA_V0.melMadeira] },
		{ nome: 'terra-corte', degraus: [...PALETA_V0.terraCorte] },
		{ nome: 'pedra-abrigo', degraus: [...PALETA_V0.pedraAbrigo] },
		{ nome: 'agua-nascente', degraus: [...PALETA_V0.aguaNascente] },
	],
	acento: PALETA_V0.acento,
	luz: PALETA_V0.luz,
};

export const semente = 'tracefarm/colmeia-langstroth';

type Vec3 = readonly [number, number, number];

interface TriSpec {
	a: number;
	b: number;
	c: number;
	cor: string;
}

/**
 * Constrói uma BufferGeometry não-indexada com normais planas por face e cor chapada por triângulo
 * (zero gradiente de vértice).
 */
function montarMalhaFechada(verts: readonly Vec3[], tris: readonly TriSpec[]): THREE.BufferGeometry {
	const totalVerts = tris.length * 3;
	const pos = new Float32Array(totalVerts * 3);
	const col = new Float32Array(totalVerts * 3);
	const cTmp = new THREE.Color();

	for (let t = 0; t < tris.length; t++) {
		const { a, b, c, cor } = tris[t];
		cTmp.set(cor);
		const pts = [verts[a], verts[b], verts[c]];
		for (let k = 0; k < 3; k++) {
			const off = (t * 3 + k) * 3;
			pos[off] = pts[k][0];
			pos[off + 1] = pts[k][1];
			pos[off + 2] = pts[k][2];
			col[off] = cTmp.r;
			col[off + 1] = cTmp.g;
			col[off + 2] = cTmp.b;
		}
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
	geo.computeVertexNormals();
	return geo;
}

function empurrarTri(
	verts: readonly Vec3[],
	tris: TriSpec[],
	i0: number,
	i1: number,
	i2: number,
	nx: number,
	ny: number,
	nz: number,
	cor: string,
): void {
	const a = verts[i0];
	const b = verts[i1];
	const c = verts[i2];
	const e1x = b[0] - a[0];
	const e1y = b[1] - a[1];
	const e1z = b[2] - a[2];
	const e2x = c[0] - a[0];
	const e2y = c[1] - a[1];
	const e2z = c[2] - a[2];
	const cx = e1y * e2z - e1z * e2y;
	const cy = e1z * e2x - e1x * e2z;
	const cz = e1x * e2y - e1y * e2x;
	const dot = cx * nx + cy * ny + cz * nz;
	if (dot >= 0) {
		tris.push({ a: i0, b: i1, c: i2, cor });
	} else {
		tris.push({ a: i0, b: i2, c: i1, cor });
	}
}

function empurrarQuad(
	verts: readonly Vec3[],
	tris: TriSpec[],
	i0: number,
	i1: number,
	i2: number,
	i3: number,
	nx: number,
	ny: number,
	nz: number,
	cor: string,
): void {
	empurrarTri(verts, tris, i0, i1, i2, nx, ny, nz, cor);
	empurrarTri(verts, tris, i0, i2, i3, nx, ny, nz, cor);
}

/**
 * Caixa seca fechada (12 tris, 0 chanfro): usada nas travessas do cavalete.
 */
function criarCaixaSeca(lx: number, ly: number, lz: number, corHex: string): THREE.BufferGeometry {
	const box = new THREE.BoxGeometry(lx, ly, lz);
	return pintarConstante(box, corHex);
}

/**
 * Portal lateral em U invertido (2 pernas secas + longarina superior fundidas em 1 sólido manifold de 28 tris).
 * Origem: sola dos pés em y = 0, centrado em X e Z.
 */
function criarPortalCavalete(
	espX: number,
	altura: number,
	profZ: number,
	espPernaZ: number,
	alturaLongarina: number,
	corHex: string,
): THREE.BufferGeometry {
	const hx = espX * 0.5;
	const hz = profZ * 0.5;
	const zi = hz - espPernaZ;
	const ySob = altura - alturaLongarina;

	const perfil: readonly [number, number][] = [
		[0, hz],
		[0, zi],
		[ySob, zi],
		[ySob, -zi],
		[0, -zi],
		[0, -hz],
		[altura, -hz],
		[altura, hz],
	];

	const verts: Vec3[] = [];
	for (const [y, z] of perfil) verts.push([hx, y, z]);
	for (const [y, z] of perfil) verts.push([-hx, y, z]);

	const tris: TriSpec[] = [];
	const faceTris: readonly [number, number, number][] = [
		[0, 1, 2],
		[0, 2, 7],
		[7, 2, 3],
		[7, 3, 6],
		[6, 3, 4],
		[6, 4, 5],
	];

	for (const [a, b, c] of faceTris) {
		empurrarTri(verts, tris, a, b, c, 1, 0, 0, corHex);
		empurrarTri(verts, tris, 8 + a, 8 + c, 8 + b, -1, 0, 0, corHex);
	}

	const normaisContorno: readonly [number, number, number][] = [
		[0, -1, 0],
		[0, 0, -1],
		[0, -1, 0],
		[0, 0, 1],
		[0, -1, 0],
		[0, 0, -1],
		[0, 1, 0],
		[0, 0, 1],
	];

	for (let i = 0; i < 8; i++) {
		const j = (i + 1) % 8;
		const [nx, ny, nz] = normaisContorno[i];
		empurrarQuad(verts, tris, i, 8 + i, 8 + j, j, nx, ny, nz, corHex);
	}

	return montarMalhaFechada(verts, tris);
}

/**
 * Laje retangular fechada com chanfro no topo e chanfro opcional na base (20 ou 28 tris).
 * Usada na tampa plana (nunca inclinada, salvo em sabotagem explícita).
 */
function criarLajeChanfrada(
	lx: number,
	ly: number,
	lz: number,
	chanfroTopo: number,
	chanfroBase: number,
	corHex: string,
	inclinacaoSabotagem = 0,
): THREE.BufferGeometry {
	const hx = lx * 0.5;
	const hz = lz * 0.5;
	const ct = Math.min(chanfroTopo, ly * 0.45, hx * 0.3, hz * 0.3);
	const cb = Math.min(chanfroBase, ly * 0.35, hx * 0.3, hz * 0.3);

	const cantos: readonly [number, number][] = [
		[-1, 1],
		[1, 1],
		[1, -1],
		[-1, -1],
	];

	const aneis: { y: number; dx: number; dz: number; inc?: boolean }[] = [];
	if (cb > 1e-5) {
		aneis.push({ y: 0, dx: hx - cb, dz: hz - cb });
		aneis.push({ y: cb, dx: hx, dz: hz });
	} else {
		aneis.push({ y: 0, dx: hx, dz: hz });
	}
	aneis.push({ y: ly - ct, dx: hx, dz: hz });
	aneis.push({ y: ly, dx: hx - ct, dz: hz - ct, inc: true });

	const verts: Vec3[] = [];
	for (const a of aneis) {
		for (const [sx, sz] of cantos) {
			const dyInc = a.inc && inclinacaoSabotagem > 0 ? (sz < 0 ? inclinacaoSabotagem : 0) : 0;
			verts.push([sx * a.dx, a.y + dyInc, sz * a.dz]);
		}
	}

	const tris: TriSpec[] = [];
	const numAneis = aneis.length;
	const normaisLado: readonly [number, number][] = [
		[0, 1],
		[1, 0],
		[0, -1],
		[-1, 0],
	];

	empurrarQuad(verts, tris, 0, 3, 2, 1, 0, -1, 0, corHex);

	for (let r = 0; r < numAneis - 1; r++) {
		const b = r * 4;
		const t = (r + 1) * 4;
		const dy = aneis[r + 1].y - aneis[r].y;
		const dSpan = aneis[r].dx - aneis[r + 1].dx;
		for (let i = 0; i < 4; i++) {
			const j = (i + 1) % 4;
			const [nx, nz] = normaisLado[i];
			const ny = Math.abs(dSpan) > 1e-6 ? Math.sign(dSpan) * (Math.abs(dSpan) / Math.max(dy, 1e-6)) : 0;
			empurrarQuad(verts, tris, b + i, b + j, t + j, t + i, nx, ny, nz, corHex);
		}
	}

	const top = (numAneis - 1) * 4;
	empurrarQuad(verts, tris, top, top + 1, top + 2, top + 3, 0, 1, 0, corHex);

	return montarMalhaFechada(verts, tris);
}

/**
 * Laje do fundo com pista de alvado (+Z): base plana, chanfro no topo e chanfro nos 2 cantos frontais
 * onde a luz pega em 3/4 (28 tris, sem micro-facetas < 0,5% H).
 */
function criarFundoComAlvado(
	lx: number,
	ly: number,
	lz: number,
	chanfroCantoFrente: number,
	chanfroTopo: number,
	corHex: string,
): THREE.BufferGeometry {
	const hx = lx * 0.5;
	const hz = lz * 0.5;
	const cF = chanfroCantoFrente;
	const cT = Math.min(chanfroTopo, ly * 0.45);

	const anel6: readonly [number, number][] = [
		[-(hx - cF), hz],
		[hx - cF, hz],
		[hx, hz - cF],
		[hx, -hz],
		[-hx, -hz],
		[-hx, hz - cF],
	];
	const topo4: readonly [number, number][] = [
		[-(hx - cF), hz - cT],
		[hx - cF, hz - cT],
		[hx - cT, -(hz - cT)],
		[-(hx - cT), -(hz - cT)],
	];

	const verts: Vec3[] = [];
	for (const [x, z] of anel6) verts.push([x, 0, z]);
	for (const [x, z] of anel6) verts.push([x, ly - cT, z]);
	for (const [x, z] of topo4) verts.push([x, ly, z]);

	const tris: TriSpec[] = [];

	for (let i = 1; i < 5; i++) {
		empurrarTri(verts, tris, 0, i + 1, i, 0, -1, 0, corHex);
	}

	const normaisP: readonly [number, number][] = [
		[0, 1],
		[1, 1],
		[1, 0],
		[0, -1],
		[-1, 0],
		[-1, 1],
	];
	for (let i = 0; i < 6; i++) {
		const j = (i + 1) % 6;
		const [nx, nz] = normaisP[i];
		empurrarQuad(verts, tris, i, j, 6 + j, 6 + i, nx, 0, nz, corHex);
	}

	empurrarQuad(verts, tris, 6, 7, 13, 12, 0, 1, 1, corHex);
	empurrarTri(verts, tris, 7, 8, 13, 1, 1, 1, corHex);
	empurrarQuad(verts, tris, 8, 9, 14, 13, 1, 1, 0, corHex);
	empurrarQuad(verts, tris, 9, 10, 15, 14, 0, 1, -1, corHex);
	empurrarQuad(verts, tris, 10, 11, 12, 15, -1, 1, 0, corHex);
	empurrarTri(verts, tris, 11, 6, 12, -1, 1, 1, corHex);
	empurrarQuad(verts, tris, 12, 13, 14, 15, 0, 1, 0, corHex);

	return montarMalhaFechada(verts, tris);
}

/**
 * Ninho escultórico (Estudo B — Rodada 2):
 * - 4 quinas verticais chanfradas e topo quase na largura da melgueira (chanfro lateral fino 0,18% H, sem "bandeja")
 * - Dobra de papel frontal inclinada a ~48,5° da vertical, com duas asas triangulares bem marcadas,
 *   terminando logo acima do puxador e com valor de luz próprio pelo ângulo (sem cor nova)
 * - Puxador rebaixado de verdade (inalterado da Rodada 1)
 * - Fenda escura do alvado baixa e comprida (0,68% H) com fundo recuado vertical em fresta declarada (#201510)
 * Base em y = 0, topo plano em y = ly. 100% fechado e manifold.
 */
function criarNinhoEsculpido(opcoes: {
	lx: number;
	ly: number;
	lz: number;
	chanfroVert: number;
	chanfroTopoLados: number;
	corCorpo: string;
	corPuxadorFundo: string;
	corAlvado: string;
}): THREE.BufferGeometry {
	const {
		lx,
		ly,
		lz,
		chanfroVert: cV,
		chanfroTopoLados: cT,
		corCorpo,
		corPuxadorFundo,
		corAlvado,
	} = opcoes;
	const hx = lx * 0.5;
	const hz = lz * 0.5;
	const xC = hx - cV;
	const zC = hz - cV;

	// Puxador rebaixado real (mantido exato da Rodada 1)
	const xG = lx * 0.178;
	const yGB = ly * 0.42;
	const yGT = ly * 0.61;
	const dG = h(0.0082);
	const tapG = h(0.0014);

	// Gesto autoral: dobra de papel frontal inclinada a ~47,7° da vertical (faixa 45–55°),
	// terminando logo acima do puxador e alinhada nos cantos ao chanfro lateral (zero entalhe a 90°/270°!)
	const yTopoFrente = ly - cT;
	const yVincoDobra = yGT + h(0.0038); // acima da diagonal FTL-GTL (0 winding inconsistente!) e rente ao puxador (Estudo B)
	const dyDobra = ly - yVincoDobra;
	const cDobraZ = dyDobra * 1.28; // atan2(1.28, 1.0) = 52,00° da vertical (dentro de 45–55°!)
	const xVinco = lx * 0.242; // estritamente à direita da diagonal FTL-GTL (0 winding!) e ΔL dobra×asa >= 0,04 sem reabrir entalhe a 90°/270°

	// Fenda do alvado: 0,54% H (dentro de 0,50–0,58% H, >= piso 0,5% H sem precisar de exceção fresta!),
	// comprida (63% da largura) com fundo recuado vertical em terra-corte escurecida (#4a2c1d, L=0,327).
	const xS = lx * 0.315;
	const yS = h(0.0054);
	const dS = h(0.0028);

	const verts: Vec3[] = [];
	const addV = (x: number, y: number, z: number): number => {
		const idx = verts.length;
		verts.push([x, y, z]);
		return idx;
	};

	// --- Anel inferior (y = 0) ---
	const FBL = addV(-xC, 0, hz); // 0
	const SBL = addV(-xS, 0, hz); // 1
	const SIL = addV(-xS, 0, hz - dS); // 2
	const SIR = addV(xS, 0, hz - dS); // 3
	const SBR = addV(xS, 0, hz); // 4
	const FBR = addV(xC, 0, hz); // 5
	const RBF = addV(hx, 0, zC); // 6
	const RBB = addV(hx, 0, -zC); // 7
	const BBR = addV(xC, 0, -hz); // 8
	const BBL = addV(-xC, 0, -hz); // 9
	const LBB = addV(-hx, 0, -zC); // 10
	const LBF = addV(-hx, 0, zC); // 11

	// --- Topo do alvado (y = yS) ---
	const STL = addV(-xS, yS, hz); // 12
	const STR = addV(xS, yS, hz); // 13
	const SITL = addV(-xS, yS, hz - dS); // 14
	const SITR = addV(xS, yS, hz - dS); // 15

	// --- Anel superior das paredes (y = ly - cT) ---
	const FTL = addV(-xC, yTopoFrente, hz); // 16
	const FTR = addV(xC, yTopoFrente, hz); // 17
	const RTF = addV(hx, ly - cT, zC); // 18
	const RTB = addV(hx, ly - cT, -zC); // 19
	const BTR = addV(xC, ly - cT, -hz); // 20
	const BTL = addV(-xC, ly - cT, -hz); // 21
	const LTB = addV(-hx, ly - cT, -zC); // 22
	const LTF = addV(-hx, ly - cT, zC); // 23

	// --- Vincos da dobra de papel na face frontal ---
	const KL = addV(-xVinco, yVincoDobra, hz); // 24
	const KR = addV(xVinco, yVincoDobra, hz); // 25

	// --- Topo plano do ninho (y = ly): cantos frontais TCFL/TCFR alinhados ao chanfro lateral (zC) -> 0 entalhe em 90°/270°! ---
	const xTopo = hx - cT;
	const zTopoTras = hz - cT;
	const TCFL = addV(-xTopo, ly, zC);
	const TCFR = addV(xTopo, ly, zC);
	const TFL = addV(-xVinco, ly, hz - cDobraZ);
	const TFR = addV(xVinco, ly, hz - cDobraZ);
	const TBR = addV(xTopo, ly, -zTopoTras);
	const TBL = addV(-xTopo, ly, -zTopoTras);

	// --- Puxador rebaixado ---
	const GTL = addV(-xG, yGT, hz); // 30
	const GTR = addV(xG, yGT, hz); // 31
	const GBR = addV(xG, yGB, hz); // 32
	const GBL = addV(-xG, yGB, hz); // 33
	const GITL = addV(-(xG - tapG), yGT - tapG, hz - dG); // 34
	const GITR = addV(xG - tapG, yGT - tapG, hz - dG); // 35
	const GIBR = addV(xG - tapG, yGB + tapG, hz - dG); // 36
	const GIBL = addV(-(xG - tapG), yGB + tapG, hz - dG); // 37

	const tris: TriSpec[] = [];

	// 1) Base plana em y = 0 (normal -Y)
	// Como dS = 0,24% H < cV = 0,58% H, SIL/SIR ficam à frente de LBF/RBF (polígono convexo atrás do alvado!)
	empurrarTri(verts, tris, FBL, SBL, SIL, 0, -1, 0, corCorpo);
	empurrarTri(verts, tris, FBL, SIL, LBF, 0, -1, 0, corCorpo);
	empurrarTri(verts, tris, SBR, FBR, RBF, 0, -1, 0, corCorpo);
	empurrarTri(verts, tris, SBR, RBF, SIR, 0, -1, 0, corCorpo);
	empurrarTri(verts, tris, LBF, SIL, LBB, 0, -1, 0, corCorpo);
	empurrarTri(verts, tris, RBF, RBB, SIR, 0, -1, 0, corCorpo);
	empurrarTri(verts, tris, BBL, LBB, SIL, 0, -1, 0, corCorpo);
	empurrarTri(verts, tris, BBL, SIL, SIR, 0, -1, 0, corCorpo);
	empurrarTri(verts, tris, BBL, SIR, RBB, 0, -1, 0, corCorpo);
	empurrarTri(verts, tris, BBL, RBB, BBR, 0, -1, 0, corCorpo);

	// 2) Paredes externas verticais + 4 chanfros de quina
	empurrarQuad(verts, tris, FBR, RBF, RTF, FTR, 1, 0, 1, corCorpo);
	empurrarQuad(verts, tris, RBF, RBB, RTB, RTF, 1, 0, 0, corCorpo);
	empurrarQuad(verts, tris, RBB, BBR, BTR, RTB, 1, 0, -1, corCorpo);
	empurrarQuad(verts, tris, BBR, BBL, BTL, BTR, 0, 0, -1, corCorpo);
	empurrarQuad(verts, tris, BBL, LBB, LTB, BTL, -1, 0, -1, corCorpo);
	empurrarQuad(verts, tris, LBB, LBF, LTF, LTB, -1, 0, 0, corCorpo);
	empurrarQuad(verts, tris, LBF, FBL, FTL, LTF, -1, 0, 1, corCorpo);

	// 3) Face frontal (z = hz, normal +Z) ao redor da dobra, do puxador e do alvado
	empurrarTri(verts, tris, GTL, GTR, KR, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, GTL, KR, KL, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, FTL, GTL, KL, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, FTL, GBL, GTL, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, FTL, STL, GBL, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, FTL, FBL, STL, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, FBL, SBL, STL, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, STL, STR, GBR, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, STL, GBR, GBL, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, FTR, KR, GTR, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, FTR, GTR, GBR, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, FTR, GBR, STR, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, FTR, STR, FBR, 0, 0, 1, corCorpo);
	empurrarTri(verts, tris, STR, SBR, FBR, 0, 0, 1, corCorpo);

	// 4) Interior da cavidade do puxador rebaixado (inalterado)
	empurrarQuad(verts, tris, GTL, GTR, GITR, GITL, 0, -1, 0.2, corPuxadorFundo);
	empurrarQuad(verts, tris, GBL, GBR, GIBR, GIBL, 0, 1, 0.2, corCorpo);
	empurrarQuad(verts, tris, GTL, GBL, GIBL, GITL, 1, 0, 0.2, corPuxadorFundo);
	empurrarQuad(verts, tris, GTR, GBR, GIBR, GITR, -1, 0, 0.2, corPuxadorFundo);
	empurrarQuad(verts, tris, GITL, GIBL, GIBR, GITR, 0, 0, 1, corPuxadorFundo);

	// 5) Interior escuro da fenda do alvado (fundo recuado vertical em cor `fresta`)
	empurrarQuad(verts, tris, SBL, SIL, SITL, STL, 1, 0, 0, corAlvado);
	empurrarQuad(verts, tris, SBR, SIR, SITR, STR, -1, 0, 0, corAlvado);
	empurrarQuad(verts, tris, SIL, SIR, SITR, SITL, 0, 0, 1, corAlvado);
	empurrarQuad(verts, tris, STL, STR, SITR, SITL, 0, -1, 0, corAlvado);

	// 6) Gesto autoral: DOBRA DE PAPEL inclinada a ~47,7° da vertical + 2 asas triangulares conectadas aos cantos alinhados
	empurrarQuad(verts, tris, KL, KR, TFR, TFL, 0, 0.75, 0.66, corCorpo);
	empurrarTri(verts, tris, FTL, KL, TFL, 0.45, 0.7, 0.55, corCorpo);
	empurrarTri(verts, tris, FTL, TFL, TCFL, 0.25, 0.85, 0.45, corCorpo);
	empurrarTri(verts, tris, FTR, TFR, KR, -0.45, 0.7, 0.55, corCorpo);
	empurrarTri(verts, tris, FTR, TCFR, TFR, -0.25, 0.85, 0.45, corCorpo);

	// 7) Chanfros superiores finos nas laterais/traseira e 4 cantos de topo (alinhados a zC -> perfil 90°/270° convexo sem entalhe!)
	empurrarQuad(verts, tris, RTF, RTB, TBR, TCFR, 1, 1, 0, corCorpo);
	empurrarQuad(verts, tris, BTR, BTL, TBL, TBR, 0, 1, -1, corCorpo);
	empurrarQuad(verts, tris, LTB, LTF, TCFL, TBL, -1, 1, 0, corCorpo);
	empurrarTri(verts, tris, FTR, RTF, TCFR, 1, 1, 1, corCorpo);
	empurrarTri(verts, tris, RTB, BTR, TBR, 1, 1, -1, corCorpo);
	empurrarTri(verts, tris, BTL, LTB, TBL, -1, 1, -1, corCorpo);
	empurrarTri(verts, tris, LTF, FTL, TCFL, -1, 1, 1, corCorpo);

	// 8) Topo plano do ninho (polígono de 6 vértices com recuo central da dobra)
	empurrarTri(verts, tris, TCFL, TFL, TBL, 0, 1, 0, corCorpo);
	empurrarTri(verts, tris, TFL, TFR, TBL, 0, 1, 0, corCorpo);
	empurrarTri(verts, tris, TFR, TBR, TBL, 0, 1, 0, corCorpo);
	empurrarTri(verts, tris, TFR, TCFR, TBR, 0, 1, 0, corCorpo);

	return montarMalhaFechada(verts, tris);
}

/**
 * Melgueira com chanfros verticais e de topo (onde a luz pega) e junta inferior escura fina em 45° (0,17% H)
 * em melEscuro (visível em frente, perfil e 3/4 a 20°, sempre em sombra contra o sol a 45°; 52 tris, fechado).
 */
function criarMelgueiraChanfrada(
	lx: number,
	ly: number,
	lz: number,
	cVert: number,
	cTopo: number,
	cBaseFino: number,
	corCorpo: string,
	corJunta: string,
): THREE.BufferGeometry {
	const hx = lx * 0.5;
	const hz = lz * 0.5;
	const xV = hx - cVert;
	const zV = hz - cVert;
	const recDiag = cBaseFino * (Math.SQRT2 - 1);

	// Anel octogonal inferior recuado uniformemente em cBaseFino (chanfro limpo de 45° nos 8 lados, sem pontas)
	const base8: readonly [number, number][] = [
		[-(xV - recDiag), hz - cBaseFino],
		[xV - recDiag, hz - cBaseFino],
		[hx - cBaseFino, zV - recDiag],
		[hx - cBaseFino, -(zV - recDiag)],
		[xV - recDiag, -(hz - cBaseFino)],
		[-(xV - recDiag), -(hz - cBaseFino)],
		[-(hx - cBaseFino), -(zV - recDiag)],
		[-(hx - cBaseFino), zV - recDiag],
	];
	const anel8: readonly [number, number][] = [
		[-xV, hz],
		[xV, hz],
		[hx, zV],
		[hx, -zV],
		[xV, -hz],
		[-xV, -hz],
		[-hx, -zV],
		[-hx, zV],
	];
	const topo4: readonly [number, number][] = [
		[-(hx - cTopo), hz - cTopo],
		[hx - cTopo, hz - cTopo],
		[hx - cTopo, -(hz - cTopo)],
		[-(hx - cTopo), -(hz - cTopo)],
	];

	const verts: Vec3[] = [];
	// 0..7: base plana octogonal (y = 0)
	for (const [x, z] of base8) verts.push([x, 0, z]);
	// 8..15: anel inferior das paredes (y = cBaseFino)
	for (const [x, z] of anel8) verts.push([x, cBaseFino, z]);
	// 16..23: anel superior das paredes (y = ly - cTopo)
	for (const [x, z] of anel8) verts.push([x, ly - cTopo, z]);
	// 24..27: topo plano (y = ly)
	for (const [x, z] of topo4) verts.push([x, ly, z]);

	const tris: TriSpec[] = [];

	// Base plana (normal -Y)
	for (let i = 1; i < 7; i++) {
		empurrarTri(verts, tris, 0, i + 1, i, 0, -1, 0, corJunta);
	}

	const norm8: readonly [number, number][] = [
		[0, 1],
		[1, 1],
		[1, 0],
		[1, -1],
		[0, -1],
		[-1, -1],
		[-1, 0],
		[-1, 1],
	];

	// 8 faixas finas escuras da junta inferior em 45° (linha de sombra visível de frente, perfil e 3/4)
	for (let i = 0; i < 8; i++) {
		const j = (i + 1) % 8;
		const [nx, nz] = norm8[i];
		const inv = Math.hypot(nx, nz);
		empurrarQuad(verts, tris, i, j, 8 + j, 8 + i, nx / inv, -1, nz / inv, corJunta);
	}

	// 8 paredes verticais (4 principais + 4 chanfros de quina)
	for (let i = 0; i < 8; i++) {
		const j = (i + 1) % 8;
		const [nx, nz] = norm8[i];
		empurrarQuad(verts, tris, 8 + i, 8 + j, 16 + j, 16 + i, nx, 0, nz, corCorpo);
	}

	// 4 chanfros superiores + 4 cantos superiores
	empurrarQuad(verts, tris, 16, 17, 25, 24, 0, 1, 1, corCorpo);
	empurrarQuad(verts, tris, 18, 19, 26, 25, 1, 1, 0, corCorpo);
	empurrarQuad(verts, tris, 20, 21, 27, 26, 0, 1, -1, corCorpo);
	empurrarQuad(verts, tris, 22, 23, 24, 27, -1, 1, 0, corCorpo);
	empurrarTri(verts, tris, 17, 18, 25, 1, 1, 1, corCorpo);
	empurrarTri(verts, tris, 19, 20, 26, 1, 1, -1, corCorpo);
	empurrarTri(verts, tris, 21, 22, 27, -1, 1, -1, corCorpo);
	empurrarTri(verts, tris, 23, 16, 24, -1, 1, 1, corCorpo);

	// Topo plano (normal +Y)
	empurrarQuad(verts, tris, 24, 25, 26, 27, 0, 1, 0, corCorpo);

	return montarMalhaFechada(verts, tris);
}

/**
 * Peça-régua: Colmeia Langstroth brasileira em cavalete (R01 — Embrapa Doc. 351 · Estudo B · Rodada 2).
 * Altura exata = 13,0% H; caixa declarada = 10,2% × 13,0% × 12,0% H:
 * - cavalete seco com pés que assentam: 4,5% H
 * - fundo com pista de alvado saliente (+Z): 0,8% H
 * - ninho alto com dobra de papel frontal (~48,5°), puxador rebaixado real e fenda escura do alvado: 4,0% H
 * - melgueira baixa (1,6:1 com o ninho) com junta fina escura e leve desencontro manual: 2,5% H
 * - tampa plana com abas chanfradas (nunca inclinada): 1,2% H
 * Origem local: sola dos pés do cavalete em y = 0, centro em (0, 0).
 */
export function criarColmeia(opcoes: OpcoesColmeia): THREE.Object3D {
	const [melClaro, melMedio, melEscuro] = PALETA_V0.melMadeira;
	const [, terraMedio, terraEscuro] = PALETA_V0.terraCorte;

	const idMode = opcoes.modoCor === 'id';
	const cor = (hex: string): string => (idMode ? CORES_ID.miniMundo : hex);

	const partes: THREE.BufferGeometry[] = [];
	const folga = h(0.0003); // > 1e-4 m (evita fusão não-manifold entre volumes independentes)

	const w = COLMEIA.larguraCaixa; // 9,4% H
	const d = COLMEIA.profundidadeCaixa; // 10,6% H

	const hCav = COLMEIA.cavaleteAltura; // 4,5% H
	const hFundoTotal = COLMEIA.fundoAltura; // 0,8% H
	const hNinhoTotal =
		opcoes.sabotagem === 'caixas-iguais'
			? (COLMEIA.ninhoAltura + COLMEIA.melgueiraAltura) * 0.5
			: COLMEIA.ninhoAltura; // 4,0% H
	const hMelgTotal =
		opcoes.sabotagem === 'caixas-iguais'
			? (COLMEIA.ninhoAltura + COLMEIA.melgueiraAltura) * 0.5
			: COLMEIA.melgueiraAltura; // 2,5% H
	const hTampaTotal = COLMEIA.tampaAltura; // 1,2% H

	const zCorpo = -h(0.002);

	// 1) Cavalete seco (inalterado da Rodada 1)
	const espPerna = h(0.0124);
	const hLongarina = h(0.0094);
	const profCavalete = d * 0.94;
	const offX = w * 0.425;
	const offZ = profCavalete * 0.5 - espPerna * 0.5;

	for (const sx of [-1, 1]) {
		const portal = criarPortalCavalete(
			espPerna,
			hCav,
			profCavalete,
			espPerna,
			hLongarina,
			cor(terraEscuro),
		);
		transformarGeometria(portal, { pos: [sx * offX, 0, zCorpo + h(0.002)] });
		partes.push(portal);
	}

	const largTravessa = offX * 2 - espPerna - folga * 2;
	const hTravessa = h(0.0086);
	const profTravessa = h(0.0078);
	for (const sz of [-1, 1]) {
		const travessa = criarCaixaSeca(largTravessa, hTravessa, profTravessa, cor(terraMedio));
		transformarGeometria(travessa, { pos: [0, hCav * 0.52, zCorpo + h(0.002) + sz * offZ] });
		partes.push(travessa);
	}

	// 2) Fundo com pista de alvado saliente (+Z): 0,8% H
	const yFundoBase = hCav + folga;
	const hFundo = hFundoTotal - folga;
	const wFundo = COLMEIA.larguraTampa;
	const profFundo = d + COLMEIA.avancoAlvado;
	const fundo = criarFundoComAlvado(wFundo, hFundo, profFundo, h(0.0056), h(0.0034), cor(terraMedio));
	transformarGeometria(fundo, { pos: [0, yFundoBase, 0] });
	partes.push(fundo);

	// 3) Ninho alto (4,0% H): dobra inclinada ~48,5° + puxador rebaixado + fenda escura do alvado
	const yNinhoBase = hCav + hFundoTotal + folga;
	const hNinho = hNinhoTotal - folga;
	const corFendaAlvado = opcoes.sabotagem === 'alvado-claro' ? terraMedio : COR_FRESTA_ALVADO;
	const ninho = criarNinhoEsculpido({
		lx: w,
		ly: hNinho,
		lz: d,
		chanfroVert: h(0.0058),
		chanfroTopoLados: h(0.0018),
		corCorpo: cor(melMedio),
		corPuxadorFundo: cor(melEscuro),
		corAlvado: cor(corFendaAlvado),
	});
	transformarGeometria(ninho, { pos: [h(0.0005), yNinhoBase, zCorpo - h(0.0004)] });
	partes.push(ninho);

	// 4) Melgueira baixa (2,5% H): alinhada quase à face do ninho (sem degrau nem "bandeja larga"),
	// com junta inferior fina escura (0,16% H) que desenha a linha de sombra entre as caixas!
	const yMelgBase = hCav + hFundoTotal + hNinhoTotal + folga;
	const hMelg = hMelgTotal - folga;
	const dMelg = d - h(0.0022);
	const melgueira = criarMelgueiraChanfrada(
		w - h(0.0012),
		hMelg,
		dMelg,
		h(0.0056),
		h(0.005),
		h(0.0017),
		cor(melClaro),
		cor(melEscuro),
	);
	transformarGeometria(melgueira, {
		pos: [-h(0.0004), yMelgBase, zCorpo - h(0.0012)],
		rot: [0, -0.006, 0],
	});
	partes.push(melgueira);

	// 5) Tampa plana com aba — 1 chanfro único de 0,50% H no topo (mesma família da Casa e do Passaporte; base plana limpa)
	const yTampaBase = hCav + hFundoTotal + hNinhoTotal + hMelgTotal + folga;
	const hTampa = hTampaTotal - folga;
	const inclinacaoSabotagem = opcoes.sabotagem === 'tampa-inclinada' ? h(0.016) : 0;
	const tampa = criarLajeChanfrada(
		COLMEIA.larguraTampa,
		hTampa,
		COLMEIA.profundidadeTampa,
		h(0.005),
		0,
		cor(melEscuro),
		inclinacaoSabotagem,
	);
	transformarGeometria(tampa, { pos: [0, yTampaBase, zCorpo] });
	partes.push(tampa);

	const geoUnida = mesclarGeometrias(partes);
	if (opcoes.sabotagem !== 'tampa-inclinada') {
		geoUnida.computeBoundingBox();
		const box = geoUnida.boundingBox!;
		const escalaY = COLMEIA.alturaTotal / (box.max.y - box.min.y);
		transformarGeometria(geoUnida, { pos: [0, -box.min.y * escalaY, 0], escala: [1, escalaY, 1] });
	}

	const mat = criarMaterialFabricado({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geoUnida, mat);
	mesh.name = opcoes.nome ?? 'colmeia';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}

/**
 * Contrato da seção 4 do guia low-poly (usado por tools/low-poly/gate.mjs).
 */
export function criarPeca(sementePeca: string = semente): THREE.Object3D {
	void sementePeca;
	return criarColmeia({ modoCor: 'v0', nome: 'colmeia' });
}
