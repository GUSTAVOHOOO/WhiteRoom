import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import {
	CORES,
	ESPESSURA_CONTORNO_1024_PX,
	LIMIAR_ARESTAS_GRAUS,
	RAZAO_PROJECAO_Y_SOBRE_X,
	REFERENCIA_PX,
} from '../splash/cena/constantes';
import type { MetadadosMalhaHlr } from '../splash/cena/linhas';
import { faceNoOmbroDescartadoR } from '../splash/cena/linhas/mascaras';
import type { PecasCubo } from '../splash/cena/pecas';
import { mapearPontoFundoDireita, mapearPontoFundoEsquerda } from './geometria';
import { GLSL_MASCARA_DIREITA_R } from './materiais';
import {
	BORDA_INTERNA,
	PARAMETROS_QUARTO,
	PORTA_Z_BASE_MAX,
	PORTA_Z_BASE_MIN,
} from './parametros';

export interface Linhas3DQuarto {
	grupo: THREE.Group;
	atualizar: (opts: {
		largura: number;
		altura: number;
		dpr: number;
		escalaCubo: number;
		opacidadeContorno: number;
		fatorEspessura: number;
		suavizacaoCor: number;
		opacidadeRodape: number;
		mostrarPosMascara: boolean;
		expansaoQuarto: number;
		modoQuarto: number;
	}) => void;
	destruir: () => void;
}

const EPS = 0.0045;
const B = BORDA_INTERNA;
const PREC_SOLDA = 1e4;
const LIMIAR_COS_VINCO = Math.cos((LIMIAR_ARESTAS_GRAUS * Math.PI) / 180);

function perto(a: number, b: number, tol = EPS): boolean {
	return Math.abs(a - b) <= tol;
}

function chavePonto(x: number, y: number, z: number): string {
	const q = (v: number): number => Math.round(v * 2000);
	return `${q(x)},${q(y)},${q(z)}`;
}

function chaveSegmento(
	ax: number,
	ay: number,
	az: number,
	bx: number,
	by: number,
	bz: number,
): string {
	const ka = chavePonto(ax, ay, az);
	const kb = chavePonto(bx, by, bz);
	return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

function ehEmendaCoplanarTopo(
	ax: number,
	ay: number,
	az: number,
	bx: number,
	by: number,
	bz: number,
): boolean {
	if (!perto(ay, 0.5) || !perto(by, 0.5)) return false;
	const mx = (ax + bx) * 0.5;
	const mz = (az + bz) * 0.5;
	if (perto(az, B) && perto(bz, B) && (mx < -B + EPS || mx > B - EPS)) return true;
	if (perto(az, -B) && perto(bz, -B) && (mx < -B + EPS || mx > B - EPS)) return true;
	if (perto(ax, -B) && perto(bx, -B) && (mz > B - EPS || mz < -B + EPS)) return true;
	if (perto(ax, B) && perto(bx, B) && (mz > B - EPS || mz < -B + EPS)) return true;
	return false;
}

interface ArestasExtraidas {
	posicoes: number[];
	norm1: number[];
	norm2: number[];
}

/**
 * Extrai arestas de vinco e borda aberta diretamente da malha com os mesmos recortes do HLR
 * (descarta triângulos de `faceNoOmbroDescartadoR` antes de montar arestas, preservando
 * a curva externa do ombro do R sem gerar arestas internas fantasma) e preserva as normais
 * das duas faces adjacentes para descarte exato de arestas voltadas de costas no vertex shader.
 */
function extrairArestasComRecorteHlr(
	malha: THREE.Mesh,
	filtrarOmbroR: boolean,
	usarGeometriaVisual = false,
): ArestasExtraidas {
	malha.updateWorldMatrix(true, false);
	const meta = (malha.userData.hlr ?? {}) as MetadadosMalhaHlr;
	const geom = usarGeometriaVisual ? malha.geometry : (meta.geometria ?? malha.geometry);
	const posAttr = geom.getAttribute('position');
	if (!posAttr || posAttr.count < 3) return { posicoes: [], norm1: [], norm2: [] };

	const indexAttr = geom.getIndex();
	const numTris = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);

	const mapaVerts = new Map<string, number>();
	const verts: number[] = [];
	const obterVert = (x: number, y: number, z: number): number => {
		const k = `${Math.round(x * PREC_SOLDA)},${Math.round(y * PREC_SOLDA)},${Math.round(z * PREC_SOLDA)}`;
		const ex = mapaVerts.get(k);
		if (ex !== undefined) return ex;
		const id = verts.length / 3;
		mapaVerts.set(k, id);
		verts.push(x, y, z);
		return id;
	};

	interface FaceN {
		nx: number;
		ny: number;
		nz: number;
	}
	const mapaArestas = new Map<string, { a: number; b: number; faces: FaceN[] }>();
	const regAresta = (a: number, b: number, f: FaceN): void => {
		if (a === b) return;
		const lo = a < b ? a : b;
		const hi = a < b ? b : a;
		const k = `${lo}_${hi}`;
		let reg = mapaArestas.get(k);
		if (!reg) {
			reg = { a: lo, b: hi, faces: [] };
			mapaArestas.set(k, reg);
		}
		reg.faces.push(f);
	};

	for (let t = 0; t < numTris; t++) {
		const r0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
		const r1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
		const r2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

		const x0 = posAttr.getX(r0);
		const y0 = posAttr.getY(r0);
		const z0 = posAttr.getZ(r0);
		const x1 = posAttr.getX(r1);
		const y1 = posAttr.getY(r1);
		const z1 = posAttr.getZ(r1);
		const x2 = posAttr.getX(r2);
		const y2 = posAttr.getY(r2);
		const z2 = posAttr.getZ(r2);

		const e1x = x1 - x0;
		const e1y = y1 - y0;
		const e1z = z1 - z0;
		const e2x = x2 - x0;
		const e2y = y2 - y0;
		const e2z = z2 - z0;
		const crx = e1y * e2z - e1z * e2y;
		const cry = e1z * e2x - e1x * e2z;
		const crz = e1x * e2y - e1y * e2x;
		const len = Math.hypot(crx, cry, crz);
		if (len < 1e-10) continue;

		const nx = crx / len;
		const ny = cry / len;
		const nz = crz / len;

		if (filtrarOmbroR) {
			const cx = (x0 + x1 + x2) / 3;
			const cy = (y0 + y1 + y2) / 3;
			const cz = (z0 + z1 + z2) / 3;
			if (faceNoOmbroDescartadoR(cx, cy, cz, ny, nz)) continue;
		}

		const i0 = obterVert(x0, y0, z0);
		const i1 = obterVert(x1, y1, z1);
		const i2 = obterVert(x2, y2, z2);
		if (i0 === i1 || i1 === i2 || i2 === i0) continue;

		const face: FaceN = { nx, ny, nz };
		regAresta(i0, i1, face);
		regAresta(i1, i2, face);
		regAresta(i2, i0, face);
	}

	const posicoes: number[] = [];
	const norm1: number[] = [];
	const norm2: number[] = [];
	const vA = new THREE.Vector3();
	const vB = new THREE.Vector3();
	const nMat = new THREE.Matrix3().getNormalMatrix(malha.matrixWorld);
	const vN1 = new THREE.Vector3();
	const vN2 = new THREE.Vector3();

	for (const reg of mapaArestas.values()) {
		let manter = false;
		if (reg.faces.length === 1) {
			if (filtrarOmbroR && reg.faces[0].nx < -0.5) {
				manter = false;
			} else {
				manter = true;
			}
		} else {
			const f1 = reg.faces[0];
			const f2 = reg.faces[1];
			const dot = f1.nx * f2.nx + f1.ny * f2.ny + f1.nz * f2.nz;
			if (dot <= LIMIAR_COS_VINCO) manter = true;
		}
		if (!manter) continue;

		vA.set(verts[reg.a * 3], verts[reg.a * 3 + 1], verts[reg.a * 3 + 2]).applyMatrix4(
			malha.matrixWorld,
		);
		vB.set(verts[reg.b * 3], verts[reg.b * 3 + 1], verts[reg.b * 3 + 2]).applyMatrix4(
			malha.matrixWorld,
		);
		const f1 = reg.faces[0];
		const f2 = reg.faces.length >= 2 ? reg.faces[1] : f1;
		vN1.set(f1.nx, f1.ny, f1.nz).applyMatrix3(nMat).normalize();
		vN2.set(f2.nx, f2.ny, f2.nz).applyMatrix3(nMat).normalize();
		posicoes.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z);
		norm1.push(vN1.x, vN1.y, vN1.z);
		norm2.push(vN2.x, vN2.y, vN2.z);
	}

	return { posicoes, norm1, norm2 };
}

interface ConjuntoSegmentos {
	posicoes: number[];
	norm1: number[];
	norm2: number[];
}

function criarConjuntoSegmentos(): ConjuntoSegmentos {
	return { posicoes: [], norm1: [], norm2: [] };
}

function extrairSegmentosPorPeca(pecas: PecasCubo): {
	segW: ConjuntoSegmentos;
	segR: ConjuntoSegmentos;
	segFE: ConjuntoSegmentos;
	segFD: ConjuntoSegmentos;
	segPortaSplash: ConjuntoSegmentos;
} {
	const segW = criarConjuntoSegmentos();
	const segR = criarConjuntoSegmentos();
	const segFE = criarConjuntoSegmentos();
	const segFD = criarConjuntoSegmentos();
	const segPortaSplash = criarConjuntoSegmentos();

	const vistosW = new Set<string>();
	const vistosR = new Set<string>();
	const vistosFE = new Set<string>();
	const vistosFD = new Set<string>();
	const vistosPortaSplash = new Set<string>();

	const emitir = (
		destino: ConjuntoSegmentos,
		vistos: Set<string>,
		ax: number,
		ay: number,
		az: number,
		bx: number,
		by: number,
		bz: number,
		n1x = 0,
		n1y = 0,
		n1z = 0,
		n2x = 0,
		n2y = 0,
		n2z = 0,
	): void => {
		if (Math.hypot(bx - ax, by - ay, bz - az) < 1e-4) return;
		const k = chaveSegmento(ax, ay, az, bx, by, bz);
		if (vistos.has(k)) return;
		vistos.add(k);
		destino.posicoes.push(ax, ay, az, bx, by, bz);
		destino.norm1.push(n1x, n1y, n1z);
		destino.norm2.push(n2x, n2y, n2z);
	};

	const processarMalha = (
		malha: THREE.Mesh | null,
		papel: 'w' | 'r-corpo' | 'r-quina' | 'fe' | 'fd',
	): void => {
		if (!malha) return;
		const brutos = extrairArestasComRecorteHlr(malha, papel === 'r-corpo', papel === 'r-corpo');

		for (let i = 0, s = 0; i < brutos.posicoes.length; i += 6, s += 3) {
			let ax = brutos.posicoes[i];
			const ay = brutos.posicoes[i + 1];
			const az = brutos.posicoes[i + 2];
			let bx = brutos.posicoes[i + 3];
			const by = brutos.posicoes[i + 4];
			const bz = brutos.posicoes[i + 5];
			const n1x = brutos.norm1[s];
			const n1y = brutos.norm1[s + 1];
			const n1z = brutos.norm1[s + 2];
			const n2x = brutos.norm2[s];
			const n2y = brutos.norm2[s + 1];
			const n2z = brutos.norm2[s + 2];
			const mx = (ax + bx) * 0.5;
			const my = (ay + by) * 0.5;
			const mz = (az + bz) * 0.5;

			if (ehEmendaCoplanarTopo(ax, ay, az, bx, by, bz)) continue;

			if (papel === 'w') {
				// Tampa direita de W em x = 0,4992 é coberta pela lâmina exata de R em x = 0,5
				if (ax >= 0.494 && bx >= 0.494) continue;
				// Emenda vertical coplanar W–FE na face esquerda (x = -0,5, z = B)
				if (perto(ax, -0.5) && perto(bx, -0.5) && perto(az, B) && perto(bz, B)) continue;
				// Arestas coplanares/traseiras na base inferior do W (z = B, y = -0,5) que o HLR oculta:
				// pé esquerdo (mx < -B) e pé direito sob a coluna frontal (mx > 0,25)
				if (
					perto(ay, -0.5) &&
					perto(by, -0.5) &&
					perto(az, B) &&
					perto(bz, B) &&
					(mx < -B + EPS || mx > 0.25)
				) {
					continue;
				}
				// Alinha recuo de 0,0008 u da quina W|R a x = 0,5 exato para fechar miters no topo e base
				if (ax >= 0.498) ax = 0.5;
				if (bx >= 0.498) bx = 0.5;
				emitir(segW, vistosW, ax, ay, az, bx, by, bz, n1x, n1y, n1z, n2x, n2y, n2z);
			} else if (papel === 'r-corpo') {
				// Emenda vertical coplanar na face ocre entre malha-r-corpo e malha-r-quina (x = 0,5, z = B)
				if (perto(ax, 0.5) && perto(bx, 0.5) && perto(az, B) && perto(bz, B)) continue;
				// Emenda vertical interna oculta do corte de malha-r-corpo contra W (x = B, z = B)
				if (perto(ax, B) && perto(bx, B) && perto(az, B) && perto(bz, B)) continue;
				// Emenda inferior coplanar com a base do W (y = -0,5, z = B)
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(az, B) && perto(bz, B)) continue;
				// Aresta traseira oculta no pé frontal do R (x = B, y = -0,5, z em [0,288..B])
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(ax, B) && perto(bx, B) && mz > 0.25) {
					continue;
				}
				// Emenda transversal no topo branco criada pelo recorte do ombro do R (y = +0,5, z ≈ +0,16):
				// o aro superior é contínuo sobre o ombro até z = -0,5, sem corte transversal no branco.
				if (
					perto(ay, 0.5) &&
					perto(by, 0.5) &&
					perto(az, bz) &&
					Math.abs(ax - bx) > 0.02 &&
					az > -B + EPS &&
					az < B - EPS
				) {
					continue;
				}
				// Emenda traseira coplanar com FD em z = -0,5 (exceto borda externa x = 0,5)
				if (perto(az, -0.5) && perto(bz, -0.5) && mx < 0.495 && my > -0.495 && my < 0.495) continue;
				// Aresta de profundidade oculta atrás da ponta direita da perna do R (y = -0,5, z = -0,5)
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(az, -0.5) && perto(bz, -0.5)) continue;
				emitir(segR, vistosR, ax, ay, az, bx, by, bz, n1x, n1y, n1z, n2x, n2y, n2z);
			} else if (papel === 'r-quina') {
				// Emenda vertical coplanar com malha-r-corpo em x = 0,5, z = B
				if (perto(ax, 0.5) && perto(bx, 0.5) && perto(az, B) && perto(bz, B)) continue;
				// A lâmina fina em x = 0,5 só existe para o contorno frontal; sem descarte por normal
				emitir(segR, vistosR, ax, ay, az, bx, by, bz, 0, 0, 0, 0, 0, 0);
			} else if (papel === 'fe') {
				if (perto(az, B) && perto(bz, B) && !(perto(ax, -B) && perto(bx, -B))) continue;
				// Emenda vertical coplanar traseira FE–FD em (x = -B, z = -0,5) que gerava pontinha no topo
				if (perto(ax, -B) && perto(bx, -B) && perto(az, -0.5) && perto(bz, -0.5)) continue;
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(az, -B) && perto(bz, -B)) continue;
				emitir(segFE, vistosFE, ax, ay, az, bx, by, bz, n1x, n1y, n1z, n2x, n2y, n2z);
			} else if (papel === 'fd') {
				if (perto(ax, -B) && perto(bx, -B) && !(perto(az, -B) && perto(bz, -B))) continue;
				if (ax >= 0.494 && bx >= 0.494) continue;
				if (ax > B + EPS && bx > B + EPS && my < 0.495) continue;
				// Arestas internas de FD (y < 0,5) não avançam além de x = B para dentro da parede sólida de R
				if (!perto(ay, 0.5) && !perto(by, 0.5) && perto(az, -B) && perto(bz, -B)) {
					if (ax > B) ax = B;
					if (bx > B) bx = B;
				}
				// Alinha recuo de 0,0008 u no topo direito (x = 0,4992 -> 0,5) para fechar miter em (0,5, 0,5, -0,5)
				if (perto(ay, 0.5) && perto(by, 0.5)) {
					if (ax >= 0.498) ax = 0.5;
					if (bx >= 0.498) bx = 0.5;
				}
				emitir(segFD, vistosFD, ax, ay, az, bx, by, bz, n1x, n1y, n1z, n2x, n2y, n2z);
			}
		}

		// Arestas extras arquitetônicas da porta (visíveis só no estágio splash, dissolvem com uModoQuarto)
		if (papel === 'fe') {
			const meta = (malha.userData.hlr ?? {}) as MetadadosMalhaHlr;
			if (meta.arestasExtras) {
				const vA = new THREE.Vector3();
				const vB = new THREE.Vector3();
				for (const [pa, pb] of meta.arestasExtras) {
					vA.copy(pa).applyMatrix4(malha.matrixWorld);
					vB.copy(pb).applyMatrix4(malha.matrixWorld);
					emitir(segPortaSplash, vistosPortaSplash, vA.x, vA.y, vA.z, vB.x, vB.y, vB.z);
				}
			}
		}
	};

	pecas.w.updateWorldMatrix(true, true);
	pecas.r.updateWorldMatrix(true, true);
	pecas.quarto.updateWorldMatrix(true, true);

	processarMalha(pecas.w.getObjectByName('malha-w') as THREE.Mesh | null, 'w');
	processarMalha(pecas.r.getObjectByName('malha-r-corpo') as THREE.Mesh | null, 'r-corpo');
	processarMalha(pecas.r.getObjectByName('malha-r-quina') as THREE.Mesh | null, 'r-quina');
	processarMalha(pecas.quarto.getObjectByName('malha-fundo-esquerda') as THREE.Mesh | null, 'fe');
	processarMalha(pecas.quarto.getObjectByName('malha-fundo-direita') as THREE.Mesh | null, 'fd');

	// Bordas do aro superior contínuo acima do ombro curvo do R e quina interna direita de FD
	emitir(segR, vistosR, 0.5, 0.5, 0.16, 0.5, 0.5, -0.5);
	emitir(segR, vistosR, B, 0.5, 0.16, B, 0.5, -B);
	emitir(segFD, vistosFD, B, -0.5, -B, B, 0.5, -B);

	return { segW, segR, segFE, segFD, segPortaSplash };
}

interface UniformesLinhaAA {
	uAaPadPx: { value: number };
	uDpr: { value: number };
	uBiasMundo: { value: number };
	uMascaraDireitaR: { value: number };
	uEscalaR: { value: number };
	uRazaoProjYX: { value: number };
	uInvEscala2: { value: THREE.Vector3 };
}

interface CamadaLine2 {
	obj: LineSegments2;
	geom: LineSegmentsGeometry;
	mat: LineMaterial;
	uniformesAA: UniformesLinhaAA;
}

function calcularAtributosSegmentos(
	posicoes: readonly number[],
	papel: 'w' | 'r' | 'fe' | 'fd' | 'outro',
): Float32Array {
	const numSegs = Math.max(1, Math.floor(posicoes.length / 6));
	const segInfo = new Float32Array(numSegs * 2);
	if (posicoes.length < 6) {
		segInfo[0] = 1;
		segInfo[1] = 0;
		return segInfo;
	}
	for (let s = 0; s < numSegs; s++) {
		const i = s * 6;
		const ax = posicoes[i];
		const ay = posicoes[i + 1];
		const az = posicoes[i + 2];
		const bx = posicoes[i + 3];
		const by = posicoes[i + 4];
		const bz = posicoes[i + 5];
		const dx = Math.abs(bx - ax);
		const dy = Math.abs(by - ay);
		const dz = Math.abs(bz - az);
		const noTopo = perto(ay, 0.5) && perto(by, 0.5);

		// Calibração por papel de aresta:
		// - Quinas verticais internas sob o aro do topo ((-B,y,B) em FE e (B,y,-B) em FD): bias mínimo (0,12×)
		//   para jamais furar a superfície branca do topo em t = 0 mantendo nitidez dentro da sala.
		// - Arestas de profundidade da espessura (-Z em W/FD, -X em R/FE fora do topo): 0,45×
		//   para preservar 100% da espessura no pé da perna do R e do W sem vazar pela face frontal.
		let fatorBias = 1.0;
		const ehQuinaInternaSobTopo =
			!noTopo &&
			dy > 0.2 &&
			dx < 0.01 &&
			dz < 0.01 &&
			((papel === 'fe' && perto(ax, -B) && perto(az, B)) ||
				(papel === 'fd' && perto(ax, B) && perto(az, -B)));
		const ehTraseiraOlhoR =
			papel === 'r' && !noTopo && ax < 0.45 && bx < 0.45 && (ay > 0.12 || by > 0.12);
		const ehFundoOcultoFD =
			papel === 'fd' &&
			!noTopo &&
			(az < -B - EPS || bz < -B - EPS || (perto(ay, -0.5) && perto(by, -0.5)));
		const naBaseInferior = perto(ay, -0.5) && perto(by, -0.5);
		if (ehQuinaInternaSobTopo) {
			fatorBias = 0.08;
		} else if (ehTraseiraOlhoR || ehFundoOcultoFD) {
			fatorBias = 0.14;
		} else if (!noTopo && !naBaseInferior) {
			if ((papel === 'r' || papel === 'fe') && dx > 0.05 && dy < 0.01 && dz < 0.01) {
				fatorBias = 0.22;
			} else if ((papel === 'w' || papel === 'fd') && dz > 0.05 && dx < 0.01 && dy < 0.01) {
				fatorBias = 0.22;
			}
		}

		// Todas as cordas curtas das curvas externa e interna (olho) do R mantêm junta redonda contínua,
		// inclusive nos pontos de tangente vertical (dz ≈ 0) ou horizontal (dy ≈ 0).
		const comp = Math.hypot(dx, dy, dz);
		const ehCurvaR = papel === 'r' && dx < 0.01 && comp < 0.075;

		segInfo[s * 2] = fatorBias;
		segInfo[s * 2 + 1] = ehCurvaR ? 1.0 : 0.0;
	}
	return segInfo;
}

function criarCamadaLine2(
	nome: string,
	seg: ConjuntoSegmentos,
	cor: string,
	renderOrder: number,
	comMascaraDireitaR = false,
	papel: 'w' | 'r' | 'fe' | 'fd' | 'outro' = 'outro',
): CamadaLine2 {
	const posicoes = seg.posicoes;
	const numSegs = Math.max(1, Math.floor(posicoes.length / 6));
	const geom = new LineSegmentsGeometry();
	geom.setPositions(posicoes.length >= 6 ? posicoes : [0, 0, 0, 0, 0, 0]);
	geom.setAttribute(
		'aSegInfo',
		new THREE.InstancedBufferAttribute(calcularAtributosSegmentos(posicoes, papel), 2),
	);
	const n1Arr = new Float32Array(numSegs * 3);
	const n2Arr = new Float32Array(numSegs * 3);
	if (seg.norm1.length === numSegs * 3 && seg.norm2.length === numSegs * 3) {
		n1Arr.set(seg.norm1);
		n2Arr.set(seg.norm2);
	}
	geom.setAttribute('aNorm1', new THREE.InstancedBufferAttribute(n1Arr, 3));
	geom.setAttribute('aNorm2', new THREE.InstancedBufferAttribute(n2Arr, 3));

	const uniformesAA: UniformesLinhaAA = {
		uAaPadPx: { value: 0 },
		uDpr: { value: 1 },
		uBiasMundo: { value: 0 },
		uMascaraDireitaR: { value: comMascaraDireitaR ? 1 : 0 },
		uEscalaR: { value: 1 },
		uRazaoProjYX: { value: RAZAO_PROJECAO_Y_SOBRE_X },
		uInvEscala2: { value: new THREE.Vector3(1, 1, 1) },
	};
	const mat = new LineMaterial({
		color: new THREE.Color(cor).getHex(),
		linewidth: PARAMETROS_QUARTO.espessuraLinhaQuartoPx,
		transparent: true,
		opacity: 0,
		depthTest: true,
		depthWrite: false,
		worldUnits: false,
		stencilWrite: true,
		stencilRef: 1,
		stencilFunc: THREE.NotEqualStencilFunc,
		stencilFail: THREE.KeepStencilOp,
		stencilZFail: THREE.KeepStencilOp,
		stencilZPass: THREE.ReplaceStencilOp,
	});
	mat.resolution.set(1440, 900);
	mat.customProgramCacheKey = () => (comMascaraDireitaR ? 'wr-line2-aa-fd-v3' : 'wr-line2-aa-v3');
	mat.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniformesAA);
		shader.vertexShader = shader.vertexShader
			.replace(
				'uniform float linewidth;',
				comMascaraDireitaR
					? 'uniform float linewidth;\nuniform float uAaPadPx;\nuniform float uBiasMundo;\nuniform vec3 uInvEscala2;\nattribute vec2 aSegInfo;\nattribute vec3 aNorm1;\nattribute vec3 aNorm2;\nvarying float vWrCapRedondo;\nvarying vec3 vWrWorldPos;'
					: 'uniform float linewidth;\nuniform float uAaPadPx;\nuniform float uBiasMundo;\nuniform vec3 uInvEscala2;\nattribute vec2 aSegInfo;\nattribute vec3 aNorm1;\nattribute vec3 aNorm2;\nvarying float vWrCapRedondo;',
			)
			.replace(
				/vec4 clipStart\s*=\s*projectionMatrix\s*\*\s*start;/,
				/* glsl */ `vWrCapRedondo = aSegInfo.y;
			bool wrCularCostas = false;
			vec3 wrN1Loc = aNorm1 * uInvEscala2;
			if ( dot( wrN1Loc, wrN1Loc ) > 0.01 ) {
				vec3 wrViewMV = isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( -0.5 * ( start.xyz + end.xyz ) );
				vec3 wrN1MV = normalize( mat3( modelViewMatrix ) * wrN1Loc );
				vec3 wrN2MV = normalize( mat3( modelViewMatrix ) * ( aNorm2 * uInvEscala2 ) );
				if ( dot( wrN1MV, wrViewMV ) < -0.005 && dot( wrN2MV, wrViewMV ) < -0.005 ) {
					wrCularCostas = true;
				}
			}
			float wrBiasEfetivo = uBiasMundo * aSegInfo.x;
			if ( wrBiasEfetivo > 0.0 ) {
				float wrLenS = length( start.xyz );
				float wrLenE = length( end.xyz );
				if ( wrLenS > 0.05 ) start.xyz += ( -start.xyz / wrLenS ) * min( wrBiasEfetivo, wrLenS * 0.15 );
				if ( wrLenE > 0.05 ) end.xyz += ( -end.xyz / wrLenE ) * min( wrBiasEfetivo, wrLenE * 0.15 );
			}
			vec4 clipStart = projectionMatrix * start;`,
			)
			.replace(
				/offset\s*\*=\s*linewidth;/,
				'offset *= ( linewidth + 2.0 * uAaPadPx );',
			)
			.replace(
				/gl_Position\s*=\s*clip;/,
				comMascaraDireitaR
					? /* glsl */ `vec3 wrWStart = ( modelMatrix * vec4( instanceStart, 1.0 ) ).xyz;
				vec3 wrWEnd = ( modelMatrix * vec4( instanceEnd, 1.0 ) ).xyz;
				vWrWorldPos = ( position.y < 0.5 ) ? wrWStart : wrWEnd;
				gl_Position = wrCularCostas ? vec4( 2.0, 2.0, 2.0, 1.0 ) : clip;`
					: 'gl_Position = wrCularCostas ? vec4( 2.0, 2.0, 2.0, 1.0 ) : clip;',
			);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'uniform float linewidth;',
				comMascaraDireitaR
					? `uniform float linewidth;\nuniform float uAaPadPx;\nuniform float uDpr;\nuniform float uMascaraDireitaR;\nuniform float uEscalaR;\nuniform float uRazaoProjYX;\nvarying float vWrCapRedondo;\nvarying vec3 vWrWorldPos;\n${GLSL_MASCARA_DIREITA_R}`
					: 'uniform float linewidth;\nuniform float uAaPadPx;\nuniform float uDpr;\nvarying float vWrCapRedondo;',
			)
			.replace(
				/#ifdef USE_ALPHA_TO_COVERAGE\s*(?:\/\/[^\n]*\n\s*)?float a\s*=\s*vUv\.x;[\s\S]*?#endif/,
				/* glsl */ `				${comMascaraDireitaR ? 'if ( uMascaraDireitaR > 0.5 && wrEstaADireitaDoRNaTela( vWrWorldPos, cameraPosition, uEscalaR, uRazaoProjYX ) ) discard;\n\t\t\t\t' : ''}if ( uAaPadPx > 0.001 ) {
					float wrHalfW = linewidth * 0.5;
					float wrRaioQuad = wrHalfW + uAaPadPx;
					float wrAx = abs( vUv.x ) * wrRaioQuad;
					float wrAy = max( 0.0, abs( vUv.y ) - 1.0 ) * wrRaioQuad;
					// Largura de filtro isotrópica simétrica ao redor de wrHalfW: acompanha o encolhimento de uAaPadPx
					// na entrega ao MSAA (tQ ∈ 0,48..0,55 s) mantendo a espessura integrada exata sem degrau.
					float wrDpr = max( uDpr, 1.0 );
					float wrFw = min( 1.0 / wrDpr, 1.6 * uAaPadPx );
					float wrDistPx = length( vec2( wrAx, wrAy ) );
					float wrCobRedondo = 1.0 - smoothstep( wrHalfW - 0.5 * wrFw, wrHalfW + 0.5 * wrFw, wrDistPx );
					float wrCob;
					if ( vWrCapRedondo > 0.5 ) {
						wrCob = wrCobRedondo;
					} else {
						// Topo seco (butt cap, idêntico ao SVG HLR da splash) nos segmentos retos até t ≈ 0,51 s,
						// arredondando de forma contínua até 0,55 s antes de entregar ao MSAA + stencil.
						float wrCobX = 1.0 - smoothstep( wrHalfW - 0.5 * wrFw, wrHalfW + 0.5 * wrFw, wrAx );
						float wrCobY = ( wrAy <= 0.0 ) ? 1.0 : ( 1.0 - smoothstep( 0.0, 0.35 * wrFw, wrAy ) );
						float wrMisturaCap = clamp( 1.0 - ( uAaPadPx * wrDpr ) / 0.75, 0.0, 1.0 );
						wrCob = mix( wrCobX * wrCobY, wrCobRedondo, wrMisturaCap );
					}
					if ( wrCob < 0.004 ) discard;
					alpha *= wrCob;
				} else if ( abs( vUv.y ) > 1.0 ) {
					float a = vUv.x;
					float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
					float len2 = a * a + b * b;
					if ( len2 > 1.0 ) discard;
				}`,
			);
	};

	const obj = new LineSegments2(geom, mat);
	obj.name = nome;
	obj.renderOrder = renderOrder;
	obj.frustumCulled = false;
	return { obj, geom, mat, uniformesAA };
}

interface QuinaMiter {
	vx: number;
	vy: number;
	vz: number;
	ax: number;
	ay: number;
	az: number;
	bx: number;
	by: number;
	bz: number;
}

/**
 * Coleta vértices de grau 2 em planos principais (face frontal de W, face ocre de R,
 * aro superior do topo) para desenhar encontros em bico (miter-limit = 4, igual ao SVG HLR).
 */
function coletarQuinasMiterNoPlano(
	segmentos: readonly number[],
	noPlano: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => boolean,
	excluirVertices?: ReadonlySet<string>,
): QuinaMiter[] {
	const adj = new Map<string, { v: [number, number, number]; viz: Array<[number, number, number]> }>();
	const registrar = (
		vx: number,
		vy: number,
		vz: number,
		ox: number,
		oy: number,
		oz: number,
	): void => {
		const k = chavePonto(vx, vy, vz);
		let entry = adj.get(k);
		if (!entry) {
			entry = { v: [vx, vy, vz], viz: [] };
			adj.set(k, entry);
		}
		const ko = chavePonto(ox, oy, oz);
		if (!entry.viz.some((p) => chavePonto(p[0], p[1], p[2]) === ko)) {
			entry.viz.push([ox, oy, oz]);
		}
	};

	for (let i = 0; i < segmentos.length; i += 6) {
		const ax = segmentos[i];
		const ay = segmentos[i + 1];
		const az = segmentos[i + 2];
		const bx = segmentos[i + 3];
		const by = segmentos[i + 4];
		const bz = segmentos[i + 5];
		if (!noPlano(ax, ay, az, bx, by, bz)) continue;
		registrar(ax, ay, az, bx, by, bz);
		registrar(bx, by, bz, ax, ay, az);
	}

	const quinas: QuinaMiter[] = [];
	for (const [kVert, { v, viz }] of adj.entries()) {
		if (viz.length !== 2) continue;
		if (excluirVertices?.has(kVert)) continue;
		const [a, b] = viz;
		const d1x = a[0] - v[0];
		const d1y = a[1] - v[1];
		const d1z = a[2] - v[2];
		const d2x = b[0] - v[0];
		const d2y = b[1] - v[1];
		const d2z = b[2] - v[2];
		const l1 = Math.hypot(d1x, d1y, d1z);
		const l2 = Math.hypot(d2x, d2y, d2z);
		if (l1 < 1e-4 || l2 < 1e-4) continue;
		const cosAng = (d1x * d2x + d1y * d2y + d1z * d2z) / (l1 * l2);
		// Ignora junções quase colineares (curva suave do bojo do R)
		if (cosAng < -0.94) continue;
		quinas.push({
			vx: v[0],
			vy: v[1],
			vz: v[2],
			ax: a[0],
			ay: a[1],
			az: a[2],
			bx: b[0],
			by: b[1],
			bz: b[2],
		});
	}
	return quinas;
}

interface CamadaMiters {
	mesh: THREE.Mesh;
	geom: THREE.BufferGeometry;
	mat: THREE.ShaderMaterial;
}

function criarCamadaMiters(
	nome: string,
	quinas: readonly QuinaMiter[],
	cor: string,
	renderOrder: number,
): CamadaMiters {
	// Cada quina gera 2 triângulos: (V, V + halfW*n1, V + miter) e (V, V + miter, V + halfW*n2)
	const n = Math.max(1, quinas.length);
	const posV = new Float32Array(n * 6 * 3);
	const posA = new Float32Array(n * 6 * 3);
	const posB = new Float32Array(n * 6 * 3);
	const tipo = new Float32Array(n * 6); // 0 = V, 1 = n1, 2 = miter, 3 = n2

	const ordem = [0, 1, 2, 0, 2, 3];
	for (let q = 0; q < quinas.length; q++) {
		const it = quinas[q];
		for (let k = 0; k < 6; k++) {
			const idx = (q * 6 + k) * 3;
			posV[idx] = it.vx;
			posV[idx + 1] = it.vy;
			posV[idx + 2] = it.vz;
			posA[idx] = it.ax;
			posA[idx + 1] = it.ay;
			posA[idx + 2] = it.az;
			posB[idx] = it.bx;
			posB[idx + 1] = it.by;
			posB[idx + 2] = it.bz;
			tipo[q * 6 + k] = ordem[k];
		}
	}

	const geom = new THREE.BufferGeometry();
	geom.setAttribute('position', new THREE.BufferAttribute(posV, 3));
	geom.setAttribute('aVizA', new THREE.BufferAttribute(posA, 3));
	geom.setAttribute('aVizB', new THREE.BufferAttribute(posB, 3));
	geom.setAttribute('aTipo', new THREE.BufferAttribute(tipo, 1));

	const mat = new THREE.ShaderMaterial({
		transparent: true,
		depthTest: true,
		depthWrite: false,
		side: THREE.DoubleSide,
		uniforms: {
			uCor: { value: new THREE.Color(cor) },
			uOpacidade: { value: 0 },
			uLarguraPx: { value: 1 },
			uResolucao: { value: new THREE.Vector2(1440, 900) },
			uDpr: { value: 1 },
			uBiasMundo: { value: 0 },
		},
		vertexShader: /* glsl */ `
			attribute vec3 aVizA;
			attribute vec3 aVizB;
			attribute float aTipo;
			uniform float uLarguraPx;
			uniform vec2 uResolucao;
			uniform float uDpr;
			uniform float uBiasMundo;
			varying vec2 vOffPx;
			varying vec2 vN1;
			varying vec2 vN2;
			varying vec2 vBis;
			varying float vMaxBis;
			varying float vHalfW;
			varying float vValido;

			vec4 wrAplicarBiasCam(vec3 pLocal) {
				vec4 mv = modelViewMatrix * vec4( pLocal, 1.0 );
				if ( uBiasMundo > 0.0 ) {
					float wrLen = length( mv.xyz );
					if ( wrLen > 0.05 ) mv.xyz += ( -mv.xyz / wrLen ) * min( uBiasMundo, wrLen * 0.15 );
				}
				return projectionMatrix * mv;
			}

			void main() {
				vec4 clipV = wrAplicarBiasCam( position );
				vec4 clipA = wrAplicarBiasCam( aVizA );
				vec4 clipB = wrAplicarBiasCam( aVizB );

				vec2 ndcV = clipV.xy / clipV.w;
				vec2 ndcA = clipA.xy / clipA.w;
				vec2 ndcB = clipB.xy / clipB.w;

				vec2 pxScale = uResolucao * 0.5;
				vec2 d1Raw = ( ndcA - ndcV ) * pxScale;
				vec2 d2Raw = ( ndcB - ndcV ) * pxScale;
				float l1 = length( d1Raw );
				float l2 = length( d2Raw );

				vHalfW = uLarguraPx * 0.5;
				vValido = 0.0;
				vOffPx = vec2( 0.0 );
				vN1 = vec2( 0.0, 1.0 );
				vN2 = vec2( 0.0, 1.0 );
				vBis = vec2( 0.0, 1.0 );
				vMaxBis = 1e6;

				if ( clipV.w > 0.0 && l1 > 0.5 && l2 > 0.5 ) {
					vec2 d1 = d1Raw / l1;
					vec2 d2 = d2Raw / l2;
					vec2 soma = -( d1 + d2 );
					float lSoma = length( soma );
					if ( lSoma > 0.05 ) {
						vec2 bis = soma / lSoma;
						float sinHalf = abs( d1.x * bis.y - d1.y * bis.x );
						// stroke-miterlimit limitado para evitar picos agudos em projeção isométrica
						if ( sinHalf > 0.34 && sinHalf < 0.995 ) {
							vec2 n1 = vec2( -d1.y, d1.x );
							if ( dot( n1, bis ) < 0.0 ) n1 = -n1;
							vec2 n2 = vec2( -d2.y, d2.x );
							if ( dot( n2, bis ) < 0.0 ) n2 = -n2;

							float pad = 1.25 / max( uDpr, 1.0 );
							float rExt = vHalfW + pad;
							float mLen = rExt / sinHalf;

							vec2 offPx = vec2( 0.0 );
							if ( aTipo > 0.5 && aTipo < 1.5 ) {
								offPx = n1 * rExt;
							} else if ( aTipo >= 1.5 && aTipo < 2.5 ) {
								offPx = bis * mLen;
							} else if ( aTipo >= 2.5 ) {
								offPx = n2 * rExt;
							}

							vOffPx = offPx;
							vN1 = n1;
							vN2 = n2;
							vBis = bis;
							bool ehPicoTrasW = abs( position.z - 0.365 ) < 0.02 && position.y > 0.1 && position.y < 0.45 && abs( position.x ) < 0.1;
							vMaxBis = ehPicoTrasW ? ( vHalfW * 1.15 ) : 1e6;
							vValido = 1.0;

							clipV.xy += ( offPx / pxScale ) * clipV.w;
						}
					}
				}
				gl_Position = clipV;
			}
		`,
		fragmentShader: /* glsl */ `
			uniform vec3 uCor;
			uniform float uOpacidade;
			uniform float uDpr;
			varying vec2 vOffPx;
			varying vec2 vN1;
			varying vec2 vN2;
			varying vec2 vBis;
			varying float vMaxBis;
			varying float vHalfW;
			varying float vValido;

			void main() {
				if ( vValido < 0.5 ) discard;
				float fw = 0.85 / max( uDpr, 1.0 );
				float d1 = dot( vOffPx, vN1 ) - vHalfW;
				float d2 = dot( vOffPx, vN2 ) - vHalfW;
				float dBis = dot( vOffPx, vBis ) - vMaxBis;
				float distFora = max( max( d1, d2 ), dBis );
				float cob = 1.0 - smoothstep( -0.5 * fw, 0.5 * fw, distFora );
				if ( cob < 0.004 ) discard;
				gl_FragColor = vec4( uCor, uOpacidade * cob );
				#include <colorspace_fragment>
			}
		`,
	});

	const mesh = new THREE.Mesh(geom, mat);
	mesh.name = nome;
	mesh.renderOrder = renderOrder;
	mesh.frustumCulled = false;
	mesh.visible = false;
	return { mesh, geom, mat };
}

function calcularRodape(expansao: number): number[] {
	const kPorta = PARAMETROS_QUARTO.kPorta;
	const bMin = -B - expansao;
	const zP0 = PORTA_Z_BASE_MIN - kPorta * expansao;
	const zP1 = PORTA_Z_BASE_MAX - kPorta * expansao;
	const xPortaTras = bMin - 0.07;
	const y = -0.499;
	return [
		bMin, y, bMin, bMin, y, zP0,
		bMin, y, zP1, bMin, y, B,
		bMin, y, zP0, xPortaTras, y, zP0,
		bMin, y, zP1, xPortaTras, y, zP1,
		bMin, y, bMin, B, y, bMin,
	];
}

export function criarLinhas3DQuarto(pecas: PecasCubo): Linhas3DQuarto {
	const { segW: segWBruto, segR: segRBruto, segFE, segFD, segPortaSplash } = extrairSegmentosPorPeca(pecas);
	// Separa apenas as poucas arestas internas do topo de W (z=B) e R (x=B) para ancorar
	// o vértice interno em V (B, 0,5, B) em bufFE sem reenviar os buffers grandes de camW/camR.
	const segW = criarConjuntoSegmentos();
	const segR = criarConjuntoSegmentos();
	const segTopoWInt = criarConjuntoSegmentos();
	const segTopoRInt = criarConjuntoSegmentos();
	const copiarSeg = (src: ConjuntoSegmentos, i: number, s: number, dst: ConjuntoSegmentos): void => {
		dst.posicoes.push(
			src.posicoes[i], src.posicoes[i + 1], src.posicoes[i + 2],
			src.posicoes[i + 3], src.posicoes[i + 4], src.posicoes[i + 5],
		);
		dst.norm1.push(src.norm1[s], src.norm1[s + 1], src.norm1[s + 2]);
		dst.norm2.push(src.norm2[s], src.norm2[s + 1], src.norm2[s + 2]);
	};
	for (let i = 0, s = 0; i < segWBruto.posicoes.length; i += 6, s += 3) {
		if (
			perto(segWBruto.posicoes[i + 1], 0.5) &&
			perto(segWBruto.posicoes[i + 4], 0.5) &&
			perto(segWBruto.posicoes[i + 2], B) &&
			perto(segWBruto.posicoes[i + 5], B)
		) {
			copiarSeg(segWBruto, i, s, segTopoWInt);
		} else {
			copiarSeg(segWBruto, i, s, segW);
		}
	}
	for (let i = 0, s = 0; i < segRBruto.posicoes.length; i += 6, s += 3) {
		if (
			perto(segRBruto.posicoes[i + 1], 0.5) &&
			perto(segRBruto.posicoes[i + 4], 0.5) &&
			perto(segRBruto.posicoes[i], B) &&
			perto(segRBruto.posicoes[i + 3], B)
		) {
			copiarSeg(segRBruto, i, s, segTopoRInt);
		} else {
			copiarSeg(segRBruto, i, s, segR);
		}
	}
	const segFEComTopoWR: ConjuntoSegmentos = {
		posicoes: [...segFE.posicoes, ...segTopoWInt.posicoes, ...segTopoRInt.posicoes],
		norm1: [...segFE.norm1, ...segTopoWInt.norm1, ...segTopoRInt.norm1],
		norm2: [...segFE.norm2, ...segTopoWInt.norm2, ...segTopoRInt.norm2],
	};
	const origFE = new Float32Array(segFE.posicoes);
	const origTopoWInt = new Float32Array(segTopoWInt.posicoes);
	const origTopoRInt = new Float32Array(segTopoRInt.posicoes);
	const origFD = new Float32Array(segFD.posicoes);
	const origPortaSplash = new Float32Array(segPortaSplash.posicoes);
	const bufFE = new Float32Array(segFEComTopoWR.posicoes.length);
	const bufFD = new Float32Array(origFD.length);
	const bufPortaSplash = new Float32Array(origPortaSplash.length);

	const grupo = new THREE.Group();
	grupo.name = 'quarto-linhas-3d';

	const camW = criarCamadaLine2('quarto-linhas-w', segW, CORES.contorno, 2, false, 'w');
	const camR = criarCamadaLine2('quarto-linhas-r', segR, CORES.contorno, 2, false, 'r');
	const camFE = criarCamadaLine2('quarto-linhas-fe', segFEComTopoWR, CORES.contorno, 2, false, 'fe');
	const camFD = criarCamadaLine2('quarto-linhas-fd', segFD, CORES.contorno, 2, true, 'fd');
	const camPortaSplash = criarCamadaLine2(
		'quarto-linhas-porta-splash',
		segPortaSplash,
		CORES.contorno,
		2,
		false,
		'fe',
	);
	const camRodape = criarCamadaLine2(
		'quarto-linhas-rodape',
		{ posicoes: calcularRodape(0), norm1: [], norm2: [] },
		PARAMETROS_QUARTO.corLinhaInterna,
		2,
		false,
		'outro',
	);

	// Encontros em bico (miter) fundidos em 1 única malha (1 draw call):
	// face frontal e traseira visível de W, face ocre de R, aberturas da porta/janela,
	// aro completo do topo (incluindo quinas internas esquerda/direita) e quinas frontais.
	const todosSegsPrincipais = [
		...segWBruto.posicoes,
		...segRBruto.posicoes,
		...segFE.posicoes,
		...segFD.posicoes,
	];
	const verticesComArestaVertical = new Set<string>();
	for (let i = 0; i < todosSegsPrincipais.length; i += 6) {
		const ay = todosSegsPrincipais[i + 1];
		const by = todosSegsPrincipais[i + 4];
		if (Math.abs(by - ay) > 0.05) {
			verticesComArestaVertical.add(
				chavePonto(todosSegsPrincipais[i], ay, todosSegsPrincipais[i + 2]),
			);
			verticesComArestaVertical.add(
				chavePonto(todosSegsPrincipais[i + 3], by, todosSegsPrincipais[i + 5]),
			);
		}
	}
	verticesComArestaVertical.delete(chavePonto(-0.5, 0.5, -0.5));
	verticesComArestaVertical.delete(chavePonto(-B, 0.5, -B));
	verticesComArestaVertical.delete(chavePonto(B, 0.5, B));
	verticesComArestaVertical.delete(chavePonto(B, 0.5, -B));
	verticesComArestaVertical.delete(chavePonto(-B, 0.5, B));

	// Exclui quinas 3D já atendidas por `quinasTopo` (topo y = +0,5 e bico inferior frontal (0,5, -0,5, 0,5))
	// para que miters de planos verticais nunca criem pontinhas laterais em junções de 3 arestas.
	const excluirQuinas3D = new Set<string>([chavePonto(0.5, -0.5, 0.5)]);
	for (let i = 0; i < todosSegsPrincipais.length; i += 6) {
		if (perto(todosSegsPrincipais[i + 1], 0.5)) {
			excluirQuinas3D.add(
				chavePonto(todosSegsPrincipais[i], todosSegsPrincipais[i + 1], todosSegsPrincipais[i + 2]),
			);
		}
		if (perto(todosSegsPrincipais[i + 4], 0.5)) {
			excluirQuinas3D.add(
				chavePonto(
					todosSegsPrincipais[i + 3],
					todosSegsPrincipais[i + 4],
					todosSegsPrincipais[i + 5],
				),
			);
		}
	}

	// Vértices em W (z = 0,5) e R (x = 0,5) onde uma aresta de profundidade visível na vista isométrica
	// encontra a face frontal têm grau 3 em 2D (no SVG HLR não recebem miter; evitar bicos laterais).
	const coletarGrau3Profundidade = (seg: ConjuntoSegmentos, eixo: 'x' | 'z'): Set<string> => {
		const out = new Set<string>(excluirQuinas3D);
		const vx = 0.57735027;
		const vy = 0.57735027;
		const vz = 0.57735027;
		for (let i = 0, s = 0; i < seg.posicoes.length; i += 6, s += 3) {
			const ax = seg.posicoes[i];
			const ay = seg.posicoes[i + 1];
			const az = seg.posicoes[i + 2];
			const bx = seg.posicoes[i + 3];
			const by = seg.posicoes[i + 4];
			const bz = seg.posicoes[i + 5];
			const ehProf =
				eixo === 'z'
					? Math.abs(bz - az) > 0.05 && Math.abs(bx - ax) < 0.01 && Math.abs(by - ay) < 0.01
					: Math.abs(bx - ax) > 0.05 && Math.abs(by - ay) < 0.01 && Math.abs(bz - az) < 0.01;
			if (!ehProf) continue;
			const d1 = seg.norm1[s] * vx + seg.norm1[s + 1] * vy + seg.norm1[s + 2] * vz;
			const d2 = seg.norm2[s] * vx + seg.norm2[s + 1] * vy + seg.norm2[s + 2] * vz;
			if (d1 >= -0.005 || d2 >= -0.005) {
				out.add(chavePonto(ax, ay, az));
				out.add(chavePonto(bx, by, bz));
			}
		}
		return out;
	};
	const excluirW = coletarGrau3Profundidade(segWBruto, 'z');

	const quinasW = coletarQuinasMiterNoPlano(
		segWBruto.posicoes,
		(_ax, _ay, az, _bx, _by, bz) => perto(az, 0.5) && perto(bz, 0.5),
		excluirW,
	);
	// Quina superior esquerda do pilar direito do W (0,2815; 0,5; 0,5): as 3 arestas incidentes ficam
	// todas no semiplano direito (+30°, -30°, -90°), deixando um micro-entalhe de 1 px à esquerda sem miter.
	quinasW.push({
		vx: 0.2815,
		vy: 0.5,
		vz: 0.5,
		ax: 0.2815,
		ay: 0.5,
		az: B,
		bx: 0.2815,
		by: -0.135,
		bz: 0.5,
	});
	// Pico traseiro central visível do W em z = B (0,0055, 0,2585, B)
	const quinasWTras = coletarQuinasMiterNoPlano(
		segWBruto.posicoes,
		(_ax, ay, az, _bx, by, bz) => perto(az, B) && perto(bz, B) && ay < 0.45 && by < 0.45 && ay > -0.45 && by > -0.45,
		excluirQuinas3D,
	);
	const quinasR = coletarQuinasMiterNoPlano(
		segRBruto.posicoes,
		(ax, _ay, _az, bx) => perto(ax, 0.5) && perto(bx, 0.5),
		excluirQuinas3D,
	);
	const quinasFE = coletarQuinasMiterNoPlano(
		segFE.posicoes,
		(ax, _ay, _az, bx) => perto(ax, -B) && perto(bx, -B),
		excluirQuinas3D,
	);
	const excluirFD = new Set<string>(excluirQuinas3D);
	for (const k of coletarGrau3Profundidade(segFD, 'z')) {
		const [, yStr] = k.split(',');
		if (Number(yStr) < 400) excluirFD.add(k);
	}
	const quinasFD = coletarQuinasMiterNoPlano(
		segFD.posicoes,
		(_ax, _ay, az, _bx, _by, bz) => perto(az, -B) && perto(bz, -B),
		excluirFD,
	);
	const quinasTopo = coletarQuinasMiterNoPlano(
		todosSegsPrincipais,
		(_ax, ay, _az, _bx, by) => perto(ay, 0.5) && perto(by, 0.5),
		verticesComArestaVertical,
	);
	quinasTopo.push(
		{
			vx: -0.5,
			vy: 0.5,
			vz: 0.5,
			ax: -0.5,
			ay: 0.5,
			az: -0.5,
			bx: -0.5,
			by: -0.5,
			bz: 0.5,
		},
		{
			vx: 0.5,
			vy: -0.5,
			vz: 0.5,
			ax: 0.27,
			ay: -0.5,
			az: 0.5,
			bx: 0.5,
			by: -0.5,
			bz: 0.288,
		},
	);

	interface QuinaComDono {
		q: QuinaMiter;
		dono: 'w' | 'r' | 'fe' | 'fd' | 'topo';
	}
	const quinasComDono: QuinaComDono[] = [
		...quinasW.map((q): QuinaComDono => ({ q, dono: 'w' })),
		...quinasWTras.map((q): QuinaComDono => ({ q, dono: 'w' })),
		...quinasR.map((q): QuinaComDono => ({ q, dono: 'r' })),
		...quinasFE.map((q): QuinaComDono => ({ q, dono: 'fe' })),
		...quinasFD.map((q): QuinaComDono => ({ q, dono: 'fd' })),
		...quinasTopo.map((q): QuinaComDono => ({ q, dono: 'topo' })),
	];
	const mitersUnificados = criarCamadaMiters(
		'quarto-miters-unificados',
		quinasComDono.map((it) => it.q),
		CORES.contorno,
		2,
	);
	const todasMiters = [mitersUnificados];

	const todasPrincipais = [camW, camR, camFE, camFD];
	const todasCamadas = [...todasPrincipais, camPortaSplash, camRodape];
	for (const c of todasCamadas) grupo.add(c.obj);
	for (const m of todasMiters) grupo.add(m.mesh);

	const corInicio = new THREE.Color(CORES.contorno);
	const corQuarto = new THREE.Color(PARAMETROS_QUARTO.corLinhaInterna);
	const corTemp = new THREE.Color();

	let ultimaExpansao = 0;

	const atualizarPosicoesInPlace = (
		geom: LineSegmentsGeometry,
		buf: Float32Array | number[],
	): void => {
		const attr = geom.getAttribute('instanceStart') as THREE.InterleavedBufferAttribute | undefined;
		if (attr && attr.data && attr.data.array.length === buf.length) {
			(attr.data.array as Float32Array).set(buf);
			attr.data.needsUpdate = true;
			return;
		}
		geom.setPositions(buf);
	};

	const mapearPontoMiter = (
		x: number,
		y: number,
		z: number,
		dono: QuinaComDono['dono'],
		expansao: number,
	): [number, number, number] => {
		if (expansao <= 1e-7) return [x, y, z];
		const sWR = 1 + expansao;
		if (dono === 'w') return [0.5 - (0.5 - x) * sWR, y, z];
		if (dono === 'r') return [x, y, 0.5 - (0.5 - z) * sWR];
		if (dono === 'fe') return mapearPontoFundoEsquerda(x, y, z, expansao);
		if (dono === 'fd') return mapearPontoFundoDireita(x, y, z, expansao);
		// Topo / quinas: mapeia coordenadas de borda externa/interna de forma exata
		let nx = x;
		let nz = z;
		if (perto(x, -0.5)) nx = -0.5 - expansao;
		else if (perto(x, -B)) nx = -B - expansao;
		else if (perto(x, B)) nx = B;
		else if (perto(x, 0.5)) nx = 0.5;
		else if (perto(z, B) || perto(z, 0.5)) nx = 0.5 - (0.5 - x) * sWR;
		if (perto(z, -0.5)) nz = -0.5 - expansao;
		else if (perto(z, -B)) nz = -B - expansao;
		else if (perto(z, B)) nz = B;
		else if (perto(z, 0.5)) nz = 0.5;
		else if (perto(x, B) || perto(x, 0.5)) nz = 0.5 - (0.5 - z) * sWR;
		return [nx, y, nz];
	};

	const atualizarGeometriasExpandidas = (expansao: number): void => {
		if (Math.abs(expansao - ultimaExpansao) < 1e-7) return;
		ultimaExpansao = expansao;

		const sWR = 1 + expansao;
		const invS2 = 1 / (sWR * sWR);
		camW.obj.scale.set(sWR, 1, 1);
		camW.obj.position.set(-0.5 * expansao, 0, 0);
		camW.uniformesAA.uInvEscala2.value.set(invS2, 1, 1);

		camR.obj.scale.set(1, 1, sWR);
		camR.obj.position.set(0, 0, -0.5 * expansao);
		camR.uniformesAA.uInvEscala2.value.set(1, 1, invS2);

		let off = 0;
		for (let i = 0; i < origFE.length; i += 3) {
			const [nx, ny, nz] = mapearPontoFundoEsquerda(
				origFE[i],
				origFE[i + 1],
				origFE[i + 2],
				expansao,
			);
			bufFE[off++] = nx;
			bufFE[off++] = ny;
			bufFE[off++] = nz;
		}
		for (let i = 0; i < origTopoWInt.length; i += 3) {
			const x0 = origTopoWInt[i];
			let nx = 0.5 - (0.5 - x0) * sWR;
			if (perto(x0, B)) nx = B;
			else if (perto(x0, -B)) nx = -B - expansao;
			bufFE[off++] = nx;
			bufFE[off++] = origTopoWInt[i + 1];
			bufFE[off++] = origTopoWInt[i + 2];
		}
		for (let i = 0; i < origTopoRInt.length; i += 3) {
			const z0 = origTopoRInt[i + 2];
			let nz = 0.5 - (0.5 - z0) * sWR;
			if (perto(z0, B)) nz = B;
			else if (perto(z0, -B)) nz = -B - expansao;
			bufFE[off++] = origTopoRInt[i];
			bufFE[off++] = origTopoRInt[i + 1];
			bufFE[off++] = nz;
		}
		atualizarPosicoesInPlace(camFE.geom, bufFE);

		if (origPortaSplash.length >= 6) {
			for (let i = 0; i < origPortaSplash.length; i += 3) {
				const [nx, ny, nz] = mapearPontoFundoEsquerda(
					origPortaSplash[i],
					origPortaSplash[i + 1],
					origPortaSplash[i + 2],
					expansao,
				);
				bufPortaSplash[i] = nx;
				bufPortaSplash[i + 1] = ny;
				bufPortaSplash[i + 2] = nz;
			}
			atualizarPosicoesInPlace(camPortaSplash.geom, bufPortaSplash);
		}

		for (let i = 0; i < origFD.length; i += 3) {
			const [nx, ny, nz] = mapearPontoFundoDireita(
				origFD[i],
				origFD[i + 1],
				origFD[i + 2],
				expansao,
			);
			bufFD[i] = nx;
			bufFD[i + 1] = ny;
			bufFD[i + 2] = nz;
		}
		atualizarPosicoesInPlace(camFD.geom, bufFD);

		// Atualiza miters in-place para acompanhar a expansão do Quarto sem desligar nos cantos
		const posVAttr = mitersUnificados.geom.getAttribute('position') as THREE.BufferAttribute;
		const posAAttr = mitersUnificados.geom.getAttribute('aVizA') as THREE.BufferAttribute;
		const posBAttr = mitersUnificados.geom.getAttribute('aVizB') as THREE.BufferAttribute;
		const posVArr = posVAttr.array as Float32Array;
		const posAArr = posAAttr.array as Float32Array;
		const posBArr = posBAttr.array as Float32Array;
		for (let q = 0; q < quinasComDono.length; q++) {
			const { q: it, dono } = quinasComDono[q];
			const [vx, vy, vz] = mapearPontoMiter(it.vx, it.vy, it.vz, dono, expansao);
			const [ax, ay, az] = mapearPontoMiter(it.ax, it.ay, it.az, dono, expansao);
			const [bx, by, bz] = mapearPontoMiter(it.bx, it.by, it.bz, dono, expansao);
			for (let k = 0; k < 6; k++) {
				const idx = (q * 6 + k) * 3;
				posVArr[idx] = vx; posVArr[idx + 1] = vy; posVArr[idx + 2] = vz;
				posAArr[idx] = ax; posAArr[idx + 1] = ay; posAArr[idx + 2] = az;
				posBArr[idx] = bx; posBArr[idx + 1] = by; posBArr[idx + 2] = bz;
			}
		}
		posVAttr.needsUpdate = true;
		posAAttr.needsUpdate = true;
		posBAttr.needsUpdate = true;

		atualizarPosicoesInPlace(camRodape.geom, calcularRodape(expansao));
	};

	const atualizar: Linhas3DQuarto['atualizar'] = ({
		largura,
		altura,
		dpr,
		escalaCubo,
		opacidadeContorno,
		fatorEspessura,
		suavizacaoCor,
		opacidadeRodape,
		mostrarPosMascara,
		expansaoQuarto,
		modoQuarto,
	}) => {
		const w = Math.max(1, largura);
		const h = Math.max(1, altura);
		const dprSeguro = Math.max(1, dpr);
		for (const c of todasCamadas) {
			c.mat.resolution.set(w, h);
			c.uniformesAA.uDpr.value = dprSeguro;
		}

		atualizarGeometriasExpandidas(expansaoQuarto);

		const escala = Math.min(w, h) / REFERENCIA_PX;
		const fator = Math.max(0.01, escalaCubo);
		const espLogo =
			fator > 1
				? Math.max(1, ESPESSURA_CONTORNO_1024_PX * escala * fator)
				: Math.max(1, ESPESSURA_CONTORNO_1024_PX * escala) * fator;
		const espQuarto = PARAMETROS_QUARTO.espessuraLinhaQuartoPx;
		const espAtual = espQuarto + (espLogo - espQuarto) * fatorEspessura;

		corTemp.copy(corInicio).lerp(corQuarto, suavizacaoCor);

		// Antisserrilhado analítico (SDF por pixel físico) ativo no traço grosso da passagem (t <= 0,48 s);
		// recolhe simetricamente até 0 em t ∈ [0,48; 0,55] s (ainda com opacidade 1,0) e só então ativa
		// o stencil MSAA (mutuamente exclusivos por construção: nenhum pixel da franja AA grava stencil
		// nem fura o segmento vizinho na curva/olho do R ou nas demais linhas da sala).
		const uAa = Math.max(0, Math.min(1, (fatorEspessura - 0.32) / 0.46));
		const pesoAaAnalitico = uAa * uAa * (3 - 2 * uAa);
		const aaPadPx = pesoAaAnalitico > 0.01 ? (1.25 / dprSeguro) * pesoAaAnalitico : 0;
		const usarStencil = aaPadPx === 0;
		const biasMundo = 0.022 * fatorEspessura;

		for (const c of todasPrincipais) {
			c.mat.linewidth = espAtual;
			c.mat.color.copy(corTemp);
			c.mat.opacity = opacidadeContorno;
			c.mat.stencilWrite = usarStencil;
			c.mat.stencilFunc = usarStencil ? THREE.NotEqualStencilFunc : THREE.AlwaysStencilFunc;
			c.uniformesAA.uAaPadPx.value = aaPadPx;
			c.uniformesAA.uBiasMundo.value = biasMundo;
			c.obj.visible = opacidadeContorno > 0.004;
		}

		const opPortaSplash = opacidadeContorno * Math.max(0, 1 - modoQuarto * 1.35);
		camPortaSplash.mat.linewidth = espAtual;
		camPortaSplash.mat.color.copy(corTemp);
		camPortaSplash.mat.opacity = opPortaSplash;
		camPortaSplash.mat.stencilWrite = usarStencil;
		camPortaSplash.mat.stencilFunc = usarStencil
			? THREE.NotEqualStencilFunc
			: THREE.AlwaysStencilFunc;
		camPortaSplash.uniformesAA.uAaPadPx.value = aaPadPx;
		camPortaSplash.uniformesAA.uBiasMundo.value = biasMundo;
		camPortaSplash.obj.visible = opPortaSplash > 0.004 && origPortaSplash.length >= 6;

		// Miters acompanham a expansão até o traço afinar/suavizar (zero tocos em vértices durante a entrada)
		const opMiter = opacidadeContorno * Math.max(0, 1 - suavizacaoCor * 4.0);
		const mostrarMiter = opMiter > 0.004 && espAtual > 1.8;
		for (const m of todasMiters) {
			m.mat.uniforms.uCor.value.copy(corTemp);
			m.mat.uniforms.uOpacidade.value = opMiter;
			m.mat.uniforms.uLarguraPx.value = espAtual;
			m.mat.uniforms.uResolucao.value.set(w, h);
			m.mat.uniforms.uDpr.value = dprSeguro;
			m.mat.uniforms.uBiasMundo.value = 0.006 * fatorEspessura;
			m.mesh.visible = mostrarMiter;
		}

		camFD.uniformesAA.uMascaraDireitaR.value = mostrarPosMascara ? 0 : 1;
		camFD.uniformesAA.uEscalaR.value = 1 + expansaoQuarto;

		camRodape.mat.linewidth = espQuarto;
		camRodape.mat.color.copy(corQuarto);
		camRodape.mat.opacity = opacidadeRodape;
		camRodape.mat.stencilWrite = true;
		camRodape.mat.stencilFunc = THREE.NotEqualStencilFunc;
		camRodape.uniformesAA.uAaPadPx.value = 0;
		camRodape.obj.visible = opacidadeRodape > 0.004;
	};

	const destruir = (): void => {
		for (const c of todasCamadas) {
			c.geom.dispose();
			c.mat.dispose();
		}
		for (const m of todasMiters) {
			m.geom.dispose();
			m.mat.dispose();
		}
	};

	return { grupo, atualizar, destruir };
}
