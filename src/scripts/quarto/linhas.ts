import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import {
	CORES,
	ESPESSURA_CONTORNO_1024_PX,
	LIMIAR_ARESTAS_GRAUS,
	REFERENCIA_PX,
} from '../splash/cena/constantes';
import type { MetadadosMalhaHlr } from '../splash/cena/linhas';
import { faceNoOmbroDescartadoR, pontoEstaADireitaDoR } from '../splash/cena/linhas/mascaras';
import type { PecasCubo } from '../splash/cena/pecas';
import { mapearPontoFundoDireita, mapearPontoFundoEsquerda } from './geometria';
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

/**
 * Extrai arestas de vinco e borda aberta diretamente da malha com os mesmos recortes do HLR
 * (descarta triângulos de `faceNoOmbroDescartadoR` antes de montar arestas, preservando
 * a curva externa do ombro do R sem gerar arestas internas fantasma).
 */
function extrairArestasComRecorteHlr(
	malha: THREE.Mesh,
	filtrarOmbroR: boolean,
): number[] {
	malha.updateWorldMatrix(true, false);
	const meta = (malha.userData.hlr ?? {}) as MetadadosMalhaHlr;
	const geom = meta.geometria ?? malha.geometry;
	const posAttr = geom.getAttribute('position');
	if (!posAttr || posAttr.count < 3) return [];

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

	const saida: number[] = [];
	const vA = new THREE.Vector3();
	const vB = new THREE.Vector3();

	for (const reg of mapaArestas.values()) {
		let manter = false;
		if (reg.faces.length === 1) {
			manter = true;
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
		saida.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z);
	}

	return saida;
}

function extrairSegmentosPorPeca(pecas: PecasCubo): {
	segW: number[];
	segR: number[];
	segFE: number[];
	segFD: number[];
	posMascaraFD: number[];
	segPortaSplash: number[];
} {
	const segW: number[] = [];
	const segR: number[] = [];
	const segFE: number[] = [];
	const segFD: number[] = [];
	const posMascaraFD: number[] = [];
	const segPortaSplash: number[] = [];

	const vistosW = new Set<string>();
	const vistosR = new Set<string>();
	const vistosFE = new Set<string>();
	const vistosFD = new Set<string>();
	const vistosPos = new Set<string>();
	const vistosPortaSplash = new Set<string>();

	const emitir = (
		destino: number[],
		vistos: Set<string>,
		ax: number,
		ay: number,
		az: number,
		bx: number,
		by: number,
		bz: number,
	): void => {
		if (Math.hypot(bx - ax, by - ay, bz - az) < 1e-4) return;
		const k = chaveSegmento(ax, ay, az, bx, by, bz);
		if (vistos.has(k)) return;
		vistos.add(k);
		destino.push(ax, ay, az, bx, by, bz);
	};

	const processarMalha = (
		malha: THREE.Mesh | null,
		papel: 'w' | 'r-corpo' | 'r-quina' | 'fe' | 'fd',
	): void => {
		if (!malha) return;
		const brutos = extrairArestasComRecorteHlr(malha, papel === 'r-corpo');

		for (let i = 0; i < brutos.length; i += 6) {
			const ax = brutos[i];
			const ay = brutos[i + 1];
			const az = brutos[i + 2];
			const bx = brutos[i + 3];
			const by = brutos[i + 4];
			const bz = brutos[i + 5];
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
				emitir(segW, vistosW, ax, ay, az, bx, by, bz);
			} else if (papel === 'r-corpo') {
				// Emenda vertical coplanar na face ocre entre malha-r-corpo e malha-r-quina (x = 0,5, z = B)
				if (perto(ax, 0.5) && perto(bx, 0.5) && perto(az, B) && perto(bz, B)) continue;
				// Emenda inferior coplanar com a base do W (y = -0,5, z = B)
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(az, B) && perto(bz, B)) continue;
				// Aresta traseira oculta no pé frontal do R (x = B, y = -0,5, z em [0,288..B])
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(ax, B) && perto(bx, B) && mz > 0.25) {
					continue;
				}
				// Emenda traseira coplanar com FD em z = -0,5 (exceto borda externa x = 0,5)
				if (perto(az, -0.5) && perto(bz, -0.5) && mx < 0.495 && my > -0.495 && my < 0.495) continue;
				emitir(segR, vistosR, ax, ay, az, bx, by, bz);
			} else if (papel === 'r-quina') {
				// Emenda vertical coplanar com malha-r-corpo em x = 0,5, z = B
				if (perto(ax, 0.5) && perto(bx, 0.5) && perto(az, B) && perto(bz, B)) continue;
				emitir(segR, vistosR, ax, ay, az, bx, by, bz);
			} else if (papel === 'fe') {
				if (perto(az, B) && perto(bz, B) && !(perto(ax, -B) && perto(bx, -B))) continue;
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(az, -B) && perto(bz, -B)) continue;
				emitir(segFE, vistosFE, ax, ay, az, bx, by, bz);
			} else if (papel === 'fd') {
				if (perto(ax, -B) && perto(bx, -B) && !(perto(az, -B) && perto(bz, -B))) continue;
				if (ax >= 0.494 && bx >= 0.494) continue;
				if (ax > B + EPS && bx > B + EPS && my < 0.495) continue;

				// Funde trechos contíguos da mesma classificação (sem fatiar arestas retas em 12 emendas)
				const passos = 12;
				let modoAtual: 'nenhum' | 'fd' | 'pos' = 'nenhum';
				let inicioT = 0;

				const descarregarTrecho = (fimT: number): void => {
					if (modoAtual === 'nenhum' || fimT <= inicioT) return;
					const p0x = ax + (bx - ax) * inicioT;
					const p0y = ay + (by - ay) * inicioT;
					const p0z = az + (bz - az) * inicioT;
					const p1x = ax + (bx - ax) * fimT;
					const p1y = ay + (by - ay) * fimT;
					const p1z = az + (bz - az) * fimT;
					if (modoAtual === 'fd') {
						emitir(segFD, vistosFD, p0x, p0y, p0z, p1x, p1y, p1z);
					} else {
						emitir(posMascaraFD, vistosPos, p0x, p0y, p0z, p1x, p1y, p1z);
					}
				};

				for (let s = 0; s < passos; s++) {
					const t0 = s / passos;
					const t1 = (s + 1) / passos;
					const tm = (t0 + t1) * 0.5;
					const pmx = ax + (bx - ax) * tm;
					const pmy = ay + (by - ay) * tm;
					const pmz = az + (bz - az) * tm;

					const mascarado = pontoEstaADireitaDoR(pmx, pmy, pmz);
					const proximoModo: 'nenhum' | 'fd' | 'pos' = !mascarado
						? 'fd'
						: pmx <= B + EPS && pmz >= -B - EPS && pmy < 0.495
							? 'pos'
							: 'nenhum';

					if (proximoModo !== modoAtual) {
						descarregarTrecho(t0);
						modoAtual = proximoModo;
						inicioT = t0;
					}
				}
				descarregarTrecho(1);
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

	// Bordas do aro superior contínuo acima do ombro curvo do R
	emitir(segR, vistosR, 0.5, 0.5, 0.16, 0.5, 0.5, -0.5);
	emitir(segR, vistosR, B, 0.5, 0.16, B, 0.5, -B);
	emitir(posMascaraFD, vistosPos, B, -0.5, -B, B, 0.5, -B);

	return { segW, segR, segFE, segFD, posMascaraFD, segPortaSplash };
}

interface UniformesLinhaAA {
	uAaPadPx: { value: number };
	uDpr: { value: number };
}

interface CamadaLine2 {
	obj: LineSegments2;
	geom: LineSegmentsGeometry;
	mat: LineMaterial;
	uniformesAA: UniformesLinhaAA;
}

function criarCamadaLine2(
	nome: string,
	posicoes: number[],
	cor: string,
	renderOrder: number,
): CamadaLine2 {
	const geom = new LineSegmentsGeometry();
	geom.setPositions(posicoes.length >= 6 ? posicoes : [0, 0, 0, 0, 0, 0]);
	const uniformesAA: UniformesLinhaAA = {
		uAaPadPx: { value: 0 },
		uDpr: { value: 1 },
	};
	const mat = new LineMaterial({
		color: new THREE.Color(cor).getHex(),
		linewidth: PARAMETROS_QUARTO.espessuraLinhaQuartoPx,
		transparent: true,
		opacity: 0,
		depthTest: true,
		depthWrite: false,
		worldUnits: false,
		// Guarda de stencil por sub-amostra MSAA para o estágio translúcido (zero pontinhos em dpr 3);
		// desligada enquanto o traço está opaco (t <= 0,55) para não criar entalhes nas quinas com AA.
		stencilWrite: true,
		stencilRef: 1,
		stencilFunc: THREE.NotEqualStencilFunc,
		stencilFail: THREE.KeepStencilOp,
		stencilZFail: THREE.KeepStencilOp,
		stencilZPass: THREE.ReplaceStencilOp,
	});
	mat.resolution.set(1440, 900);
	mat.customProgramCacheKey = () => 'wr-line2-aa-v1';
	mat.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniformesAA);
		shader.vertexShader = shader.vertexShader
			.replace(
				'uniform float linewidth;',
				'uniform float linewidth;\nuniform float uAaPadPx;',
			)
			.replace(
				'offset *= linewidth;',
				'offset *= ( linewidth + 2.0 * uAaPadPx );',
			);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'uniform float linewidth;',
				'uniform float linewidth;\nuniform float uAaPadPx;\nuniform float uDpr;',
			)
			.replace(
				/* glsl */ `				#ifdef USE_ALPHA_TO_COVERAGE

					// artifacts appear on some hardware if a derivative is taken within a conditional
					float a = vUv.x;
					float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
					float len2 = a * a + b * b;
					float dlen = fwidth( len2 );

					if ( abs( vUv.y ) > 1.0 ) {

						alpha = 1.0 - smoothstep( 1.0 - dlen, 1.0 + dlen, len2 );

					}

				#else

					if ( abs( vUv.y ) > 1.0 ) {

						float a = vUv.x;
						float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
						float len2 = a * a + b * b;

						if ( len2 > 1.0 ) discard;

					}

				#endif`,
				/* glsl */ `				if ( uAaPadPx > 0.001 ) {
					float wrHalfW = linewidth * 0.5;
					float wrRaioQuad = wrHalfW + uAaPadPx;
					float wrAx = abs( vUv.x ) * wrRaioQuad;
					float wrAy = max( 0.0, abs( vUv.y ) - 1.0 ) * wrRaioQuad;
					float wrDistPx = length( vec2( wrAx, wrAy ) );
					float wrFw = max( fwidth( wrDistPx ), 0.85 / max( uDpr, 1.0 ) );
					float wrCob = 1.0 - smoothstep( wrHalfW - 0.5 * wrFw, wrHalfW + 0.5 * wrFw, wrDistPx );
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
	for (const { v, viz } of adj.values()) {
		if (viz.length !== 2) continue;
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
		},
		vertexShader: /* glsl */ `
			attribute vec3 aVizA;
			attribute vec3 aVizB;
			attribute float aTipo;
			uniform float uLarguraPx;
			uniform vec2 uResolucao;
			uniform float uDpr;
			varying vec2 vOffPx;
			varying vec2 vN1;
			varying vec2 vN2;
			varying float vHalfW;
			varying float vValido;

			void main() {
				vec4 clipV = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
				vec4 clipA = projectionMatrix * modelViewMatrix * vec4( aVizA, 1.0 );
				vec4 clipB = projectionMatrix * modelViewMatrix * vec4( aVizB, 1.0 );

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

				if ( clipV.w > 0.0 && l1 > 0.5 && l2 > 0.5 ) {
					vec2 d1 = d1Raw / l1;
					vec2 d2 = d2Raw / l2;
					vec2 soma = -( d1 + d2 );
					float lSoma = length( soma );
					if ( lSoma > 0.05 ) {
						vec2 bis = soma / lSoma;
						float sinHalf = abs( d1.x * bis.y - d1.y * bis.x );
						// stroke-miterlimit = 4 (idêntico ao SVG HLR)
						if ( sinHalf > 0.25 && sinHalf < 0.995 ) {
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
			varying float vHalfW;
			varying float vValido;

			void main() {
				if ( vValido < 0.5 ) discard;
				float fw = 0.85 / max( uDpr, 1.0 );
				float d1 = dot( vOffPx, vN1 ) - vHalfW;
				float d2 = dot( vOffPx, vN2 ) - vHalfW;
				float distFora = max( d1, d2 );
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
	const { segW, segR, segFE, segFD, posMascaraFD, segPortaSplash } = extrairSegmentosPorPeca(pecas);
	const origFE = new Float32Array(segFE);
	const origFD = new Float32Array(segFD);
	const origPosFD = new Float32Array(posMascaraFD);
	const origPortaSplash = new Float32Array(segPortaSplash);
	const bufFE = new Float32Array(origFE.length);
	const bufFD = new Float32Array(origFD.length);
	const bufPosFD = new Float32Array(origPosFD.length);
	const bufPortaSplash = new Float32Array(origPortaSplash.length);

	const grupo = new THREE.Group();
	grupo.name = 'quarto-linhas-3d';

	const camW = criarCamadaLine2('quarto-linhas-w', segW, CORES.contorno, 2);
	const camR = criarCamadaLine2('quarto-linhas-r', segR, CORES.contorno, 2);
	const camFE = criarCamadaLine2('quarto-linhas-fe', segFE, CORES.contorno, 2);
	const camFD = criarCamadaLine2('quarto-linhas-fd', segFD, CORES.contorno, 2);
	const camPortaSplash = criarCamadaLine2(
		'quarto-linhas-porta-splash',
		segPortaSplash,
		CORES.contorno,
		2,
	);
	const camPos = criarCamadaLine2(
		'quarto-linhas-pos-mascara',
		posMascaraFD,
		PARAMETROS_QUARTO.corLinhaInterna,
		2,
	);
	const camRodape = criarCamadaLine2(
		'quarto-linhas-rodape',
		calcularRodape(0),
		PARAMETROS_QUARTO.corLinhaInterna,
		2,
	);

	// Encontros em bico (miter) para face frontal de W (z = +0,5), face ocre de R (x = +0,5)
	// e aro superior do topo (y = +0,5, fechado antes de crescimentoInicioS = 0,74 s).
	const quinasW = coletarQuinasMiterNoPlano(
		segW,
		(_ax, _ay, az, _bx, _by, bz) => perto(az, 0.5) && perto(bz, 0.5),
	);
	const quinasR = coletarQuinasMiterNoPlano(
		segR,
		(ax, _ay, _az, bx) => perto(ax, 0.5) && perto(bx, 0.5),
	);
	const quinasTopo = coletarQuinasMiterNoPlano(
		[...segW, ...segR, ...segFE, ...segFD],
		(_ax, ay, _az, _bx, by) => perto(ay, 0.5) && perto(by, 0.5),
	);
	const mitersW = criarCamadaMiters('quarto-miters-w', quinasW, CORES.contorno, 2);
	const mitersR = criarCamadaMiters('quarto-miters-r', quinasR, CORES.contorno, 2);
	const mitersTopo = criarCamadaMiters('quarto-miters-topo', quinasTopo, CORES.contorno, 2);

	const todasPrincipais = [camW, camR, camFE, camFD];
	const todasCamadas = [...todasPrincipais, camPortaSplash, camPos, camRodape];
	for (const c of todasCamadas) grupo.add(c.obj);
	grupo.add(mitersW.mesh);
	grupo.add(mitersR.mesh);
	grupo.add(mitersTopo.mesh);

	const corInicio = new THREE.Color(CORES.contorno);
	const corQuarto = new THREE.Color(PARAMETROS_QUARTO.corLinhaInterna);
	const corTemp = new THREE.Color();

	let ultimaExpansao = 0;

	const atualizarGeometriasExpandidas = (expansao: number): void => {
		if (Math.abs(expansao - ultimaExpansao) < 1e-7) return;
		ultimaExpansao = expansao;

		const sWR = 1 + expansao;
		camW.obj.scale.set(sWR, 1, 1);
		camW.obj.position.set(-0.5 * expansao, 0, 0);
		mitersW.mesh.scale.set(sWR, 1, 1);
		mitersW.mesh.position.set(-0.5 * expansao, 0, 0);

		camR.obj.scale.set(1, 1, sWR);
		camR.obj.position.set(0, 0, -0.5 * expansao);
		mitersR.mesh.scale.set(1, 1, sWR);
		mitersR.mesh.position.set(0, 0, -0.5 * expansao);

		for (let i = 0; i < origFE.length; i += 3) {
			const [nx, ny, nz] = mapearPontoFundoEsquerda(
				origFE[i],
				origFE[i + 1],
				origFE[i + 2],
				expansao,
			);
			bufFE[i] = nx;
			bufFE[i + 1] = ny;
			bufFE[i + 2] = nz;
		}
		camFE.geom.setPositions(bufFE);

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
			camPortaSplash.geom.setPositions(bufPortaSplash);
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
		camFD.geom.setPositions(bufFD);

		for (let i = 0; i < origPosFD.length; i += 3) {
			const [nx, ny, nz] = mapearPontoFundoDireita(
				origPosFD[i],
				origPosFD[i + 1],
				origPosFD[i + 2],
				expansao,
			);
			bufPosFD[i] = nx;
			bufPosFD[i + 1] = ny;
			bufPosFD[i + 2] = nz;
		}
		camPos.geom.setPositions(bufPosFD);

		camRodape.geom.setPositions(calcularRodape(expansao));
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

		// Antisserrilhado analítico (SDF por pixel físico) ativo no traço grosso da passagem;
		// ao chegar no traço fino translúcido da sala (suavizacaoCor -> 1), devolve o controle
		// ao stencil MSAA para manter 0,00% contra a pose final e zero pontinhos em dpr 3.
		const usarStencil = suavizacaoCor > 0.02;
		const pesoAaAnalitico = Math.max(0, 1 - suavizacaoCor * 1.4);
		const aaPadPx = pesoAaAnalitico > 0.01 ? (1.25 / dprSeguro) * pesoAaAnalitico : 0;

		for (const c of todasPrincipais) {
			c.mat.linewidth = espAtual;
			c.mat.color.copy(corTemp);
			c.mat.opacity = opacidadeContorno;
			c.mat.stencilWrite = usarStencil;
			c.mat.stencilFunc = usarStencil ? THREE.NotEqualStencilFunc : THREE.AlwaysStencilFunc;
			c.uniformesAA.uAaPadPx.value = aaPadPx;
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
		camPortaSplash.obj.visible = opPortaSplash > 0.004 && origPortaSplash.length >= 6;

		// Miters visíveis enquanto o traço é opaco/grosso (t <= 0,72), dissolvendo antes da expansão e do stencil
		const opMiter =
			opacidadeContorno * Math.max(0, 1 - suavizacaoCor * 6.0) * (expansaoQuarto < 1e-5 ? 1 : 0);
		const mostrarMiter = opMiter > 0.004 && espAtual > 1.8;
		for (const m of [mitersW, mitersR, mitersTopo]) {
			m.mat.uniforms.uCor.value.copy(corTemp);
			m.mat.uniforms.uOpacidade.value = opMiter;
			m.mat.uniforms.uLarguraPx.value = espAtual;
			m.mat.uniforms.uResolucao.value.set(w, h);
			m.mat.uniforms.uDpr.value = dprSeguro;
			m.mesh.visible = mostrarMiter;
		}

		const opPos = mostrarPosMascara ? opacidadeContorno : 0;
		camPos.mat.linewidth = espQuarto;
		camPos.mat.color.copy(corQuarto);
		camPos.mat.opacity = opPos;
		camPos.mat.stencilWrite = true;
		camPos.mat.stencilFunc = THREE.NotEqualStencilFunc;
		camPos.uniformesAA.uAaPadPx.value = 0;
		camPos.obj.visible = opPos > 0.004;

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
		mitersW.geom.dispose();
		mitersW.mat.dispose();
		mitersR.geom.dispose();
		mitersR.mat.dispose();
		mitersTopo.geom.dispose();
		mitersTopo.mat.dispose();
	};

	return { grupo, atualizar, destruir };
}
