import * as THREE from 'three';
import rSvgRaw from '../../../assets/logo/perfis/r.svg?raw';
import wSvgRaw from '../../../assets/logo/perfis/w.svg?raw';
import { ESPESSURA_PAREDE } from '../../splash/cena/constantes';
import { BORDA_INTERNA, JANELA_ALTURA, JANELA_LARGURA, PARAMETROS_QUARTO, PORTA_ALTURA, PORTA_LARGURA } from '../parametros';
import type { InstanciaQuarto } from '../quarto';
import {
	U_POR_METRO,
	type CaixaObb2D,
	type IdObra,
	type InstanciaVitrine,
} from './index';
import { metrosParaMundo, Y_PISO_MUNDO } from './medidas';

function distanciaPontoParaObb2D(px: number, pz: number, obb: CaixaObb2D): number {
	const dx = px - obb.cx;
	const dz = pz - obb.cz;
	const lx = dx * obb.cosR - dz * obb.sinR;
	const lz = dx * obb.sinR + dz * obb.cosR;
	const ex = Math.abs(lx) - obb.meiaLargura;
	const ez = Math.abs(lz) - obb.meiaProfundidade;
	if (ex <= 0 && ez <= 0) return Math.max(ex, ez);
	return Math.hypot(Math.max(ex, 0), Math.max(ez, 0));
}

function distanciaEntreObbMetros(a: CaixaObb2D, b: CaixaObb2D): number {
	const cantos = (o: CaixaObb2D): Array<[number, number]> => {
		const res: Array<[number, number]> = [];
		for (const sx of [-1, 1]) {
			for (const sz of [-1, 1]) {
				const lx = sx * o.meiaLargura;
				const lz = sz * o.meiaProfundidade;
				res.push([o.cx + lx * o.cosR + lz * o.sinR, o.cz - lx * o.sinR + lz * o.cosR]);
			}
		}
		return res;
	};
	const expandir = (pts: Array<[number, number]>): Array<[number, number]> => {
		const pares: Array<[number, number]> = [
			[0, 1],
			[1, 3],
			[3, 2],
			[2, 0],
		];
		const out: Array<[number, number]> = [...pts];
		for (const [i, j] of pares) {
			for (let k = 1; k <= 3; k++) {
				const f = k / 4;
				out.push([
					pts[i][0] + (pts[j][0] - pts[i][0]) * f,
					pts[i][1] + (pts[j][1] - pts[i][1]) * f,
				]);
			}
		}
		return out;
	};

	let menorU = Infinity;
	for (const [x, z] of expandir(cantos(a))) {
		const d = distanciaPontoParaObb2D(x, z, b);
		if (d < menorU) menorU = d;
	}
	for (const [x, z] of expandir(cantos(b))) {
		const d = distanciaPontoParaObb2D(x, z, a);
		if (d < menorU) menorU = d;
	}
	return menorU / U_POR_METRO;
}

function projetarCaixaMundo(
	obb: CaixaObb2D,
	wM: number,
	y0M: number,
	y1M: number,
	dM: number,
): THREE.Vector3[] {
	const hw = wM * 0.5 * U_POR_METRO;
	const hd = dM * 0.5 * U_POR_METRO;
	const y0 = Y_PISO_MUNDO + y0M * U_POR_METRO;
	const y1 = Y_PISO_MUNDO + y1M * U_POR_METRO;
	const pts: THREE.Vector3[] = [];
	for (const sx of [-1, 1]) {
		for (const sy of [y0, y1]) {
			for (const sz of [-1, 1]) {
				const lx = sx * hw;
				const lz = sz * hd;
				pts.push(
					new THREE.Vector3(
						obb.cx + lx * obb.cosR + lz * obb.sinR,
						sy,
						obb.cz - lx * obb.sinR + lz * obb.cosR,
					),
				);
			}
		}
	}
	return pts;
}

function obterCantosVidroMundo(inst: InstanciaVitrine): THREE.Vector3[] {
	const st = inst.obterEstadoContato();
	const hVidroVisivel = st.topoVisivel ? Math.max(0, inst.spec.alturaVidroM + st.elevacaoTopoM) : 0;
	return projetarCaixaMundo(
		inst.obbMundo,
		inst.spec.larguraVidroM,
		st.elevacaoBaseM + inst.alturaBaseTotalM,
		st.elevacaoBaseM + inst.alturaBaseTotalM + hVidroVisivel,
		inst.spec.profundidadeVidroM,
	);
}

function obterCantosTotalMundo(inst: InstanciaVitrine): THREE.Vector3[] {
	const st = inst.obterEstadoContato();
	const hVidroVisivel = st.topoVisivel ? Math.max(0, inst.spec.alturaVidroM + st.elevacaoTopoM) : 0;
	const hPassVisivel = st.passaporteVisivel ? st.alturaPassaporteAcimaVidroM : 0;
	const hTotalAtual = inst.alturaBaseTotalM + hVidroVisivel + hPassVisivel;
	return projetarCaixaMundo(
		inst.obbMundo,
		inst.larguraBaseM,
		st.elevacaoBaseM,
		st.elevacaoBaseM + hTotalAtual,
		inst.profundidadeBaseM,
	);
}

export type ModoSabotagemVitrines =
	| 'nenhuma'
	| 'sem-sombra-contato'
	| 'base-flutuando-3cm'
	| 'luz-propria-3x'
	| 'obra-atras-da-outra';

export interface MetricaObraQ3 {
	id: IdObra;
	nome: string;
	principal: boolean;
	futura: boolean;
	visivel: boolean;
	inteiraNoQuadro: boolean;
	parcialmenteNoQuadro: boolean;
	alturaVidroPx: number;
	larguraVidroPx: number;
	alturaTotalPx: number;
	bboxTela: { minX: number; maxX: number; minY: number; maxY: number };
	bboxVidroTela: { minX: number; maxX: number; minY: number; maxY: number };
	faixaPeTela: Array<[number, number]>;
	fracaoCobertaPorOutras: number;
	pontosAmostraTela: Array<[number, number]>;
	fichaMiniMundo: {
		triangulos: number;
		chamadas: number;
		modo: string;
		objetoSimboloForaDoVidro: boolean;
	};
}

export interface MetricaChegadaQ3 {
	largura: number;
	altura: number;
	retrato: boolean;
	obras: MetricaObraQ3[];
	passagemMinimaMetros: number;
	parMaisProximo: [string, string] | null;
	portaVisivelFrac: number;
	janelaVisivelFrac: number;
	manchasWRVisiveisFrac: number;
	manchasWRTotalSemVitrines: number;
	manchasWRRestantes: number;
	interpenetracaoParedesMaxM: number;
	poligonosExclusaoTela: Array<Array<[number, number]>>;
	drawCalls: number;
	triangles: number;
}

export interface ApiTelemetriaVitrinesQ3 {
	medirChegada: () => MetricaChegadaQ3;
	medirInterpenetracaoAtual: () => {
		t: number;
		penetracaoMaxMetros: number;
		detalhes: Array<{ id: IdObra; penetracaoM: number }>;
	};
	medirContatoAtual: () => {
		t: number;
		obras: Array<{
			id: IdObra;
			visivel: boolean;
			elevacaoBaseM: number;
			alturaOpacaAcimaPisoM: number;
			fatorSombraContato: number;
			sombraContatoVisivel: boolean;
			pontosPisoInternoTela: Array<[number, number]>;
		}>;
	};
	medirPassaporteAtual: () => {
		t: number;
		visivel: boolean;
		castShadow: boolean;
		escala: number;
		deslocYMetros: number;
		yPivoMetros: number;
		yMinMetros: number;
		yTopoVidroMetros: number;
		folgaSobreVidroMetros: number;
	} | null;
	definirFuturas: (futuras: boolean) => Promise<void>;
	definirLuzPropriaAtiva: (ativo: boolean, escalaGlobal?: number) => void;
	definirSabotagem: (modo: ModoSabotagemVitrines) => void;
	forcarRecompilacaoEm14s: () => void;
	renderizarVitrineAngulo: (obraId: IdObra, angulo: 'frente' | 'tres-quartos' | 'pe') => boolean;
	restaurarCameraChegada: () => void;
	obterHtmlObras: () => Array<{ id: string; nome: string; tipo: string }>;
}

declare global {
	interface Window {
		__wrVitrines?: ApiTelemetriaVitrinesQ3;
	}
}

function extrairPathD(svgRaw: string): string {
	const m = svgRaw.match(/d="([^"]+)"/);
	if (!m) throw new Error('SVG sem atributo d.');
	return m[1];
}

let cacheRasW: Uint8Array | null = null;
let cacheRasR: Uint8Array | null = null;
const RAS_N = 180;

function obterRasterWR(): { rasW: Uint8Array; rasR: Uint8Array } {
	if (cacheRasW && cacheRasR) return { rasW: cacheRasW, rasR: cacheRasR };
	const rasterizar = (svgRaw: string): Uint8Array => {
		const canvas = document.createElement('canvas');
		canvas.width = RAS_N;
		canvas.height = RAS_N;
		const ctx = canvas.getContext('2d');
		if (!ctx) return new Uint8Array(RAS_N * RAS_N);
		ctx.fillStyle = '#000000';
		ctx.fillRect(0, 0, RAS_N, RAS_N);
		ctx.scale(RAS_N / 1000, RAS_N / 1000);
		ctx.fillStyle = '#ffffff';
		ctx.fill(new Path2D(extrairPathD(svgRaw)), 'evenodd');
		const data = ctx.getImageData(0, 0, RAS_N, RAS_N).data;
		const out = new Uint8Array(RAS_N * RAS_N);
		for (let i = 0; i < RAS_N * RAS_N; i++) out[i] = data[i * 4] > 127 ? 1 : 0;
		return out;
	};
	cacheRasW = rasterizar(wSvgRaw);
	cacheRasR = rasterizar(rSvgRaw);
	return { rasW: cacheRasW, rasR: cacheRasR };
}

function amostrarRaster(ras: Uint8Array, u: number, v: number): boolean {
	if (u < 0 || u > 1 || v < 0 || v > 1) return false;
	const ix = Math.min(RAS_N - 1, Math.max(0, Math.floor(u * RAS_N)));
	const iy = Math.min(RAS_N - 1, Math.max(0, Math.floor(v * RAS_N)));
	return ras[iy * RAS_N + ix] === 1;
}

function convexHull2D(pts: Array<[number, number]>): Array<[number, number]> {
	if (pts.length <= 3) return pts;
	const ord = [...pts].sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]));
	const cross = (o: [number, number], a: [number, number], b: [number, number]): number =>
		(a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

	const lower: Array<[number, number]> = [];
	for (const p of ord) {
		while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
			lower.pop();
		}
		lower.push(p);
	}
	const upper: Array<[number, number]> = [];
	for (let i = ord.length - 1; i >= 0; i--) {
		const p = ord[i];
		while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
			upper.pop();
		}
		upper.push(p);
	}
	lower.pop();
	upper.pop();
	return lower.concat(upper);
}

function pontoEmPoligonoConvexo(px: number, py: number, poly: Array<[number, number]>): boolean {
	if (poly.length < 3) return false;
	for (let i = 0; i < poly.length; i++) {
		const a = poly[i];
		const b = poly[(i + 1) % poly.length];
		const c = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
		if (c < -1e-4) return false;
	}
	return true;
}

function raioAcertaVitrine(
	origem: THREE.Vector3,
	dir: THREE.Vector3,
	tMax: number,
	inst: InstanciaVitrine,
	somenteOpaco = false,
): boolean {
	const dx = origem.x - inst.obbMundo.cx;
	const dz = origem.z - inst.obbMundo.cz;
	const cosR = inst.obbMundo.cosR;
	const sinR = inst.obbMundo.sinR;
	const ox = dx * cosR - dz * sinR;
	const oz = dx * sinR + dz * cosR;
	const oy = origem.y;
	const rdx = dir.x * cosR - dir.z * sinR;
	const rdz = dir.x * sinR + dir.z * cosR;
	const rdy = dir.y;

	const testarCaixa = (
		minX: number,
		maxX: number,
		minY: number,
		maxY: number,
		minZ: number,
		maxZ: number,
	): boolean => {
		let tNear = 0.0001;
		let tFar = tMax;
		const slab = (o: number, d: number, mn: number, mx: number): boolean => {
			if (Math.abs(d) < 1e-8) return o >= mn && o <= mx;
			let t0 = (mn - o) / d;
			let t1 = (mx - o) / d;
			if (t0 > t1) [t0, t1] = [t1, t0];
			tNear = Math.max(tNear, t0);
			tFar = Math.min(tFar, t1);
			return tNear <= tFar;
		};
		return slab(ox, rdx, minX, maxX) && slab(oy, rdy, minY, maxY) && slab(oz, rdz, minZ, maxZ);
	};

	const hw = inst.obbMundo.meiaLargura;
	const hd = inst.obbMundo.meiaProfundidade;
	const yBase = Y_PISO_MUNDO + inst.alturaBaseTotalM * U_POR_METRO;

	if (!somenteOpaco) {
		return testarCaixa(-hw, hw, Y_PISO_MUNDO, Y_PISO_MUNDO + inst.alturaTotalM * U_POR_METRO, -hd, hd);
	}
	if (testarCaixa(-hw, hw, Y_PISO_MUNDO, yBase, -hd, hd)) return true;
	const yMiniMax = yBase + inst.spec.alturaVidroM * 0.45 * U_POR_METRO;
	return testarCaixa(-hw * 0.72, hw * 0.72, yBase, yMiniMax, -hd * 0.72, hd * 0.72);
}

function medirInterpenetracaoParedes(
	ativas: readonly InstanciaVitrine[],
	bMin: number,
	bMax: number,
): { penetracaoMaxMetros: number; detalhes: Array<{ id: IdObra; penetracaoM: number }> } {
	let maxM = 0;
	const detalhes: Array<{ id: IdObra; penetracaoM: number }> = [];
	for (const inst of ativas) {
		if (!inst.grupo.visible) {
			detalhes.push({ id: inst.spec.id, penetracaoM: 0 });
			continue;
		}
		let penU = 0;
		for (const c of obterCantosTotalMundo(inst)) {
			penU = Math.max(penU, bMin - c.x, c.x - bMax, bMin - c.z, c.z - bMax);
		}
		const penM = Math.max(0, penU / U_POR_METRO);
		if (penM > maxM) maxM = penM;
		detalhes.push({ id: inst.spec.id, penetracaoM: Number(penM.toFixed(4)) });
	}
	return { penetracaoMaxMetros: Number(maxM.toFixed(4)), detalhes };
}

/**
 * Anexa a telemetria do gate Q3 (`window.__wrVitrines`), carregada sob demanda via `import()`
 * somente quando a URL tem `?quarto`. Todas as sabotagens vivem exclusivamente aqui (nunca no produto).
 */
export function anexarTelemetriaVitrines(obterQuarto: () => InstanciaQuarto | null): void {
	const camDetalhe = new THREE.PerspectiveCamera(42, 1, 0.01, 50);
	let sabotagemAtual: ModoSabotagemVitrines = 'nenhuma';

	const aplicarSabotagemAtiva = (q: InstanciaQuarto): void => {
		if (!q.vitrines) return;
		const cfgLuz = q.vitrines.obterLuzVitrines();
		cfgLuz.escalaGlobal = sabotagemAtual === 'luz-propria-3x' ? 3.0 : 1.0;
		q.vitrines.definirLuzVitrines(cfgLuz);

		const ativas = q.vitrines.obterAtivas();
		if (sabotagemAtual === 'sem-sombra-contato') {
			for (const inst of ativas) {
				inst.definirSombraContato(false);
			}
			q.luz.marcarSombraSuja();
		} else if (sabotagemAtual === 'base-flutuando-3cm') {
			for (const inst of ativas) {
				inst.atualizarPoseMundo({
					xMundo: inst.obbMundo.cx,
					zMundo: inst.obbMundo.cz,
					rotY: inst.rotY,
					elevacaoBaseM: 0.03,
				});
			}
			q.luz.marcarSombraSuja();
		} else if (sabotagemAtual === 'obra-atras-da-outra') {
			const tf = q.vitrines.instancias.tracefarm;
			const pde = q.vitrines.instancias.pde;
			if (tf?.visivel && pde?.visivel) {
				const p = metrosParaMundo(tf.uMetros - 1.35, 0, tf.vMetros - 1.35);
				pde.atualizarPoseMundo({
					xMundo: p.x,
					zMundo: p.z,
					rotY: pde.rotY,
					elevacaoBaseM: 0,
				});
				q.luz.marcarSombraSuja();
			}
		}
	};

	const api: ApiTelemetriaVitrinesQ3 = {
		medirChegada(): MetricaChegadaQ3 {
			const q = obterQuarto();
			if (!q || !q.vitrines) {
				return {
					largura: 0,
					altura: 0,
					retrato: false,
					obras: [],
					passagemMinimaMetros: 9.99,
					parMaisProximo: null,
					portaVisivelFrac: 1,
					janelaVisivelFrac: 1,
					manchasWRVisiveisFrac: 1,
					manchasWRTotalSemVitrines: 0,
					manchasWRRestantes: 0,
					interpenetracaoParedesMaxM: 0,
					poligonosExclusaoTela: [],
					drawCalls: 0,
					triangles: 0,
				};
			}

			const { estado, largura, altura } = q.obterEstado();
			const ativas = q.vitrines.obterAtivas();
			q.camera.updateMatrixWorld(true);
			q.camera.updateProjectionMatrix();

			const { rasW, rasR } = obterRasterWR();
			const e = estado.expansaoQuarto;
			const sWR = 1 + e;
			const L = q.luz.direcaoNormalizada.clone().normalize();
			const thick = ESPESSURA_PAREDE;

			const acertaSolidoWR = (x: number, y: number, z: number): boolean => {
				if (L.z > 1e-4) {
					const t0 = (BORDA_INTERNA - z) / L.z;
					const t1 = (BORDA_INTERNA + thick - z) / L.z;
					if (t1 > 0) {
						const ta = Math.max(0, t0);
						for (let k = 0; k <= 6; k++) {
							const t = ta + (t1 - ta) * (k / 6);
							const u = (x + t * L.x - (-0.5 - e)) / sWR;
							const v = 0.5 - (y + t * L.y);
							if (amostrarRaster(rasW, u, v)) return true;
						}
					}
				}
				if (L.x > 1e-4) {
					const t0 = (BORDA_INTERNA - x) / L.x;
					const t1 = (BORDA_INTERNA + thick - x) / L.x;
					if (t1 > 0) {
						const ta = Math.max(0, t0);
						for (let k = 0; k <= 6; k++) {
							const t = ta + (t1 - ta) * (k / 6);
							const u = (0.5 - (z + t * L.z)) / sWR;
							const v = 0.5 - (y + t * L.y);
							if (amostrarRaster(rasR, u, v)) return true;
						}
					}
				}
				return false;
			};

			const pertenceManchaWR = (x: number, y: number, z: number): boolean => {
				if (acertaSolidoWR(x, y, z)) return false;
				const tW = L.z > 1e-4 ? (BORDA_INTERNA - z) / L.z : Infinity;
				const tR = L.x > 1e-4 ? (BORDA_INTERNA - x) / L.x : Infinity;
				const tTop = L.y > 1e-4 ? (0.5 - y) / L.y : Infinity;
				if (tTop < tW && tTop < tR) return false;
				if (tW < tR) {
					const u = (x + tW * L.x - (-0.5 - e)) / sWR;
					const v = 0.5 - (y + tW * L.y);
					return u > 0.22 && u < 0.785 && v >= 0 && v < 0.68 && !amostrarRaster(rasW, u, v);
				}
				const u = (0.5 - (z + tR * L.z)) / sWR;
				const v = 0.5 - (y + tR * L.y);
				return (
					((u > 0.212 && u < 0.785 && v > 0.185 && v < 0.455) ||
						(u > 0.21 && u < 0.99 && v > 0.62 && v <= 1.0)) &&
					!amostrarRaster(rasR, u, v)
				);
			};

			const projetarPx = (pt: THREE.Vector3): [number, number, number] => {
				const v = pt.clone().project(q.camera);
				return [(v.x * 0.5 + 0.5) * largura, (0.5 - v.y * 0.5) * altura, v.z];
			};

			let passagemMinimaMetros = Infinity;
			let parMaisProximo: [string, string] | null = null;
			for (let i = 0; i < ativas.length; i++) {
				for (let j = i + 1; j < ativas.length; j++) {
					const dM = distanciaEntreObbMetros(ativas[i].obbMundo, ativas[j].obbMundo);
					if (dM < passagemMinimaMetros) {
						passagemMinimaMetros = dM;
						parMaisProximo = [ativas[i].spec.id, ativas[j].spec.id];
					}
				}
			}
			if (!Number.isFinite(passagemMinimaMetros)) passagemMinimaMetros = 9.99;

			const infos = ativas.map((inst) => {
				const cantosVidro = obterCantosVidroMundo(inst);
				const cantosTotal = obterCantosTotalMundo(inst);
				const projVidro = cantosVidro.map(projetarPx);
				const projTotal = cantosTotal.map(projetarPx);

				const paresVert: Array<[number, number]> = [
					[0, 2],
					[1, 3],
					[4, 6],
					[5, 7],
				];
				const alturasArestas = paresVert.map(([a, b]) => Math.abs(projVidro[b][1] - projVidro[a][1]));
				const alturaVidroPx =
					alturasArestas.reduce((s, v) => s + v, 0) / Math.max(1, alturasArestas.length);

				const xsV = projVidro.map((p) => p[0]);
				const ysV = projVidro.map((p) => p[1]);
				const larguraVidroPx = Math.max(...xsV) - Math.min(...xsV);

				const xsT = projTotal.map((p) => p[0]);
				const ysT = projTotal.map((p) => p[1]);
				const minX = Math.min(...xsT);
				const maxX = Math.max(...xsT);
				const minY = Math.min(...ysT);
				const maxY = Math.max(...ysT);

				const naFrente = projTotal.every((p) => p[2] >= -1 && p[2] <= 1);
				const inteiraNoQuadro =
					naFrente && minX >= 0 && maxX <= largura && minY >= 0 && maxY <= altura;
				const interX = Math.max(0, Math.min(largura, maxX) - Math.max(0, minX));
				const interY = Math.max(0, Math.min(altura, maxY) - Math.max(0, minY));
				const areaVisivel = interX * interY;
				const areaTotal = Math.max(1, (maxX - minX) * (maxY - minY));
				const parcialmenteNoQuadro = naFrente && areaVisivel / areaTotal >= 0.08;
				const visivel = naFrente && areaVisivel / areaTotal >= 0.35;

				const hull = convexHull2D(projTotal.map(([x, y]) => [x, y]));
				const distCam = q.camera.position.distanceTo(inst.centroMundo);

				// Pontos no piso imediatamente à frente da aresta inferior do pedestal (para checar sombra de contato e levitação 3 cm)
				const faixaPeTela: Array<[number, number]> = [];
				const hwP = inst.obbMundo.meiaLargura * 0.9;
				const hdP = inst.obbMundo.meiaProfundidade + 0.03 * U_POR_METRO;
				for (const frac of [-0.7, -0.35, 0, 0.35, 0.7]) {
					const lx = frac * hwP;
					const lz = hdP;
					const wx = inst.obbMundo.cx + lx * inst.obbMundo.cosR + lz * inst.obbMundo.sinR;
					const wz = inst.obbMundo.cz - lx * inst.obbMundo.sinR + lz * inst.obbMundo.cosR;
					const [px, py, pz] = projetarPx(new THREE.Vector3(wx, Y_PISO_MUNDO + 0.001, wz));
					if (pz >= -1 && pz <= 1 && px >= 2 && px < largura - 2 && py >= 2 && py < altura - 2) {
						faixaPeTela.push([Math.round(px), Math.round(py)]);
					}
				}

				return {
					inst,
					alturaVidroPx,
					larguraVidroPx,
					alturaTotalPx: maxY - minY,
					minX,
					maxX,
					minY,
					maxY,
					bboxVidroTela: {
						minX: Math.round(Math.min(...xsV)),
						maxX: Math.round(Math.max(...xsV)),
						minY: Math.round(Math.min(...ysV)),
						maxY: Math.round(Math.max(...ysV)),
					},
					faixaPeTela,
					visivel,
					inteiraNoQuadro,
					parcialmenteNoQuadro,
					hull,
					distCam,
				};
			});

			// Oclusão mútua + amostras REAIS sobre as malhas opacas de cada Vitrine (raycast garante
			// que nunca amostramos parede branca vazia através do ar ao lado do passaporte flutuante)
			q.scene.updateMatrixWorld(true);
			const rayLum = new THREE.Raycaster();
			const ndcLum = new THREE.Vector2();
			const ordenadas = [...infos].sort((a, b) => a.distCam - b.distCam);
			const oclusaoPorId = new Map<IdObra, number>();
			const amostrasPorId = new Map<IdObra, Array<[number, number]>>();

			for (let idx = 0; idx < ordenadas.length; idx++) {
				const alvo = ordenadas[idx];
				const maisProximas = ordenadas.slice(0, idx);
				const x0 = Math.max(0, Math.floor(alvo.minX));
				const x1 = Math.min(largura - 1, Math.ceil(alvo.maxX));
				const y0 = Math.max(0, Math.floor(alvo.minY));
				const y1 = Math.min(altura - 1, Math.ceil(alvo.maxY));

				if (x1 <= x0 || y1 <= y0) {
					oclusaoPorId.set(alvo.inst.spec.id, 0);
					amostrasPorId.set(alvo.inst.spec.id, []);
					continue;
				}

				const nx = 24;
				const ny = 24;
				let dentroAlvo = 0;
				let cobertos = 0;
				const livres: Array<[number, number]> = [];
				const malhasAlvo: THREE.Object3D[] = [...alvo.inst.malhasOpacas];

				for (let iy = 0; iy < ny; iy++) {
					const py = y0 + ((iy + 0.5) / ny) * (y1 - y0);
					for (let ix = 0; ix < nx; ix++) {
						const px = x0 + ((ix + 0.5) / nx) * (x1 - x0);
						if (!pontoEmPoligonoConvexo(px, py, alvo.hull)) continue;
						dentroAlvo++;
						let bloqueado = false;
						for (const frente of maisProximas) {
							if (
								px >= frente.minX &&
								px <= frente.maxX &&
								py >= frente.minY &&
								py <= frente.maxY &&
								pontoEmPoligonoConvexo(px, py, frente.hull)
							) {
								bloqueado = true;
								break;
							}
						}
						if (bloqueado) {
							cobertos++;
						} else if (ix >= 2 && ix <= nx - 3 && iy >= 2 && iy <= ny - 3) {
							ndcLum.set((px / largura) * 2 - 1, 1 - (py / altura) * 2);
							rayLum.setFromCamera(ndcLum, q.camera);
							if (rayLum.intersectObjects(malhasAlvo, false).length > 0) {
								livres.push([Math.round(px), Math.round(py)]);
							}
						}
					}
				}
				oclusaoPorId.set(alvo.inst.spec.id, dentroAlvo > 0 ? cobertos / dentroAlvo : 0);
				amostrasPorId.set(alvo.inst.spec.id, livres);
			}

			// Polígonos 2D de exclusão (volume da Vitrine + projeção de sua sombra no piso e paredes + margem de penumbra)
			const poligonosExclusaoTela: Array<Array<[number, number]>> = [];
			const bMin = estado.bordaMinInterna;
			const bMax = estado.bordaMaxInterna;
			const projSombra = (pt: THREE.Vector3): THREE.Vector3[] => {
				const out: THREE.Vector3[] = [pt];
				// Projeção ao longo de -L até piso (y = -0.5), parede esquerda (x = bMin) e parede fundo (z = bMin)
				if (L.y > 0.05) {
					const tPiso = (pt.y - Y_PISO_MUNDO) / L.y;
					if (tPiso > 0) {
						out.push(
							new THREE.Vector3(
								Math.max(bMin, Math.min(bMax, pt.x - tPiso * L.x)),
								Y_PISO_MUNDO,
								Math.max(bMin, Math.min(bMax, pt.z - tPiso * L.z)),
							),
						);
					}
				}
				if (L.x > 0.05) {
					const tEsq = (pt.x - bMin) / L.x;
					if (tEsq > 0) {
						const py = pt.y - tEsq * L.y;
						const pz = pt.z - tEsq * L.z;
						if (py >= Y_PISO_MUNDO - 0.02 && py <= 0.5 && pz >= bMin && pz <= bMax) {
							out.push(new THREE.Vector3(bMin, Math.max(Y_PISO_MUNDO, py), pz));
						}
					}
				}
				if (L.z > 0.05) {
					const tFundo = (pt.z - bMin) / L.z;
					if (tFundo > 0) {
						const py = pt.y - tFundo * L.y;
						const px = pt.x - tFundo * L.x;
						if (py >= Y_PISO_MUNDO - 0.02 && py <= 0.5 && px >= bMin && px <= bMax) {
							out.push(new THREE.Vector3(px, Math.max(Y_PISO_MUNDO, py), bMin));
						}
					}
				}
				return out;
			};

			for (const inst of ativas) {
				const ptsMundo: THREE.Vector3[] = [];
				// Inclui folga da sombra de contato ao redor da base (12 cm) + projeção solar de todos os cantos
				const hwEx = (inst.larguraBaseM * 0.5 + 0.14) * U_POR_METRO;
				const hdEx = (inst.profundidadeBaseM * 0.5 + 0.14) * U_POR_METRO;
				for (const sx of [-1, 1]) {
					for (const sz of [-1, 1]) {
						const lx = sx * hwEx;
						const lz = sz * hdEx;
						ptsMundo.push(
							new THREE.Vector3(
								inst.obbMundo.cx + lx * inst.obbMundo.cosR + lz * inst.obbMundo.sinR,
								Y_PISO_MUNDO,
								inst.obbMundo.cz - lx * inst.obbMundo.sinR + lz * inst.obbMundo.cosR,
							),
						);
					}
				}
				for (const c of obterCantosTotalMundo(inst)) {
					ptsMundo.push(...projSombra(c));
				}
				const ptsTela: Array<[number, number]> = [];
				for (const p of ptsMundo) {
					const [px, py, pz] = projetarPx(p);
					if (pz >= -1 && pz <= 1) ptsTela.push([px, py]);
				}
				if (ptsTela.length >= 3) {
					const hull = convexHull2D(ptsTela);
					// Expande o polígono convexo em 16 px para cobrir penumbra macia (4-MSM) e antialiasing
					let cx = 0;
					let cy = 0;
					for (const [x, y] of hull) {
						cx += x;
						cy += y;
					}
					cx /= hull.length;
					cy /= hull.length;
					const expandido: Array<[number, number]> = hull.map(([x, y]) => {
						const dx = x - cx;
						const dy = y - cy;
						const len = Math.max(1, Math.hypot(dx, dy));
						return [Math.round(x + (dx / len) * 18), Math.round(y + (dy / len) * 18)];
					});
					poligonosExclusaoTela.push(expandido);
				}
			}

			// Visibilidade de porta e janela
			const testarGrade = (
				gerarPt: (u: number, v: number) => THREE.Vector3,
			): number => {
				let vis = 0;
				const total = 100;
				for (let iy = 0; iy < 10; iy++) {
					for (let ix = 0; ix < 10; ix++) {
						const pt = gerarPt((ix + 0.5) / 10, (iy + 0.5) / 10);
						const [px, py, pz] = projetarPx(pt);
						if (pz < -1 || pz > 1 || px < 0 || px > largura || py < 0 || py > altura) continue;
						const dir = new THREE.Vector3().subVectors(pt, q.camera.position);
						const dist = dir.length();
						dir.divideScalar(Math.max(1e-6, dist));
						let bloq = false;
						for (const inst of ativas) {
							if (raioAcertaVitrine(q.camera.position, dir, dist - 0.01, inst, true)) {
								bloq = true;
								break;
							}
						}
						if (!bloq) vis++;
					}
				}
				return Number((vis / total).toFixed(2));
			};

			const portaVisivelFrac = testarGrade(
				(u, v) =>
					new THREE.Vector3(
						bMin + 0.002,
						Y_PISO_MUNDO + 0.02 + v * (PORTA_ALTURA - 0.04),
						estado.zPortaCentro - PORTA_LARGURA * 0.45 + u * PORTA_LARGURA * 0.9,
					),
			);
			const janelaVisivelFrac = testarGrade(
				(u, v) =>
					new THREE.Vector3(
						estado.xJanelaCentro - JANELA_LARGURA * 0.45 + u * JANELA_LARGURA * 0.9,
						0.04 + v * (JANELA_ALTURA - 0.04),
						bMin + 0.002,
					),
			);

			// Manchas de sol do W e do R no piso visíveis
			let totalManchasWR = 0;
			let manchasWRRestantes = 0;
			const N = 46;
			const span = bMax - bMin;
			for (let ix = 0; ix < N; ix++) {
				for (let iz = 0; iz < N; iz++) {
					const x = bMin + ((ix + 0.5) / N) * span;
					const z = bMin + ((iz + 0.5) / N) * span;
					const pt = new THREE.Vector3(x, Y_PISO_MUNDO, z);
					const [px, py, pz] = projetarPx(pt);
					if (pz < -1 || pz > 1 || px < 0 || px > largura || py < 0 || py > altura) continue;
					if (!pertenceManchaWR(x, Y_PISO_MUNDO, z)) continue;
					totalManchasWR++;

					let obstruido = false;
					for (const inst of ativas) {
						if (distanciaPontoParaObb2D(x, z, inst.obbMundo) <= 0.005) {
							obstruido = true;
							break;
						}
					}
					if (!obstruido) {
						const dirCam = new THREE.Vector3().subVectors(pt, q.camera.position);
						const distCam = dirCam.length();
						dirCam.divideScalar(Math.max(1e-6, distCam));
						for (const inst of ativas) {
							if (raioAcertaVitrine(q.camera.position, dirCam, distCam - 0.01, inst, true)) {
								obstruido = true;
								break;
							}
						}
					}
					if (!obstruido) {
						for (const inst of ativas) {
							if (raioAcertaVitrine(pt, L, 3.0, inst, true)) {
								obstruido = true;
								break;
							}
						}
					}
					if (!obstruido) manchasWRRestantes++;
				}
			}

			const inter = medirInterpenetracaoParedes(ativas, bMin, bMax);

			const obras: MetricaObraQ3[] = infos.map((inf) => ({
				id: inf.inst.spec.id,
				nome: inf.inst.spec.nome,
				principal: inf.inst.spec.principal,
				futura: inf.inst.spec.futura,
				visivel: inf.visivel,
				inteiraNoQuadro: inf.inteiraNoQuadro,
				parcialmenteNoQuadro: inf.parcialmenteNoQuadro,
				alturaVidroPx: Number(inf.alturaVidroPx.toFixed(1)),
				larguraVidroPx: Number(inf.larguraVidroPx.toFixed(1)),
				alturaTotalPx: Number(inf.alturaTotalPx.toFixed(1)),
				bboxTela: {
					minX: Math.round(inf.minX),
					maxX: Math.round(inf.maxX),
					minY: Math.round(inf.minY),
					maxY: Math.round(inf.maxY),
				},
				bboxVidroTela: inf.bboxVidroTela,
				faixaPeTela: inf.faixaPeTela,
				fracaoCobertaPorOutras: Number((oclusaoPorId.get(inf.inst.spec.id) ?? 0).toFixed(4)),
				pontosAmostraTela: amostrasPorId.get(inf.inst.spec.id) ?? [],
				fichaMiniMundo: {
					triangulos: inf.inst.miniMundo.ficha.triangulos,
					chamadas: inf.inst.miniMundo.ficha.chamadas,
					modo: inf.inst.miniMundo.ficha.modo,
					objetoSimboloForaDoVidro: inf.inst.miniMundo.ficha.possuiObjetoSimboloForaDoVidro,
				},
			}));

			return {
				largura,
				altura,
				retrato: altura > largura,
				obras,
				passagemMinimaMetros: Number(passagemMinimaMetros.toFixed(2)),
				parMaisProximo,
				portaVisivelFrac,
				janelaVisivelFrac,
				manchasWRVisiveisFrac:
					totalManchasWR > 0 ? Number((manchasWRRestantes / totalManchasWR).toFixed(3)) : 1,
				manchasWRTotalSemVitrines: totalManchasWR,
				manchasWRRestantes,
				interpenetracaoParedesMaxM: inter.penetracaoMaxMetros,
				poligonosExclusaoTela,
				drawCalls: q.palco.renderer.info.render.calls,
				triangles: q.palco.renderer.info.render.triangles,
			};
		},

		medirInterpenetracaoAtual() {
			const q = obterQuarto();
			if (!q || !q.vitrines) {
				return { t: 0, penetracaoMaxMetros: 0, detalhes: [] };
			}
			const { estado, tempoEntrada } = q.obterEstado();
			const inter = medirInterpenetracaoParedes(
				q.vitrines.obterAtivas(),
				estado.bordaMinInterna,
				estado.bordaMaxInterna,
			);
			return {
				t: Number(tempoEntrada.toFixed(3)),
				...inter,
			};
		},

		medirContatoAtual() {
			const q = obterQuarto();
			if (!q || !q.vitrines) return { t: 0, obras: [] };
			const { tempoEntrada, largura, altura } = q.obterEstado();
			q.camera.updateMatrixWorld(true);
			q.camera.updateProjectionMatrix();
			const projetar = (pt: THREE.Vector3): [number, number, number] => {
				const v = pt.clone().project(q.camera);
				return [(v.x * 0.5 + 0.5) * largura, (0.5 - v.y * 0.5) * altura, v.z];
			};
			const obras = q.vitrines.obterAtivas().map((inst) => {
				const st = inst.obterEstadoContato();
				// Grade 3×3 no piso exatamente dentro do retângulo do pedestal (onde a caixa escura aparecia)
				const pontosPisoInternoTela: Array<[number, number]> = [];
				const hw = inst.obbMundo.meiaLargura * 0.6;
				const hd = inst.obbMundo.meiaProfundidade * 0.6;
				for (const fx of [-1, 0, 1]) {
					for (const fz of [-1, 0, 1]) {
						const lx = fx * hw;
						const lz = fz * hd;
						const wx = inst.obbMundo.cx + lx * inst.obbMundo.cosR + lz * inst.obbMundo.sinR;
						const wz = inst.obbMundo.cz - lx * inst.obbMundo.sinR + lz * inst.obbMundo.cosR;
						const [px, py, pz] = projetar(new THREE.Vector3(wx, Y_PISO_MUNDO + 0.002, wz));
						if (pz >= -1 && pz <= 1 && px >= 4 && px < largura - 4 && py >= 4 && py < altura - 4) {
							pontosPisoInternoTela.push([Math.round(px), Math.round(py)]);
						}
					}
				}
				return {
					id: inst.spec.id,
					visivel: inst.grupo.visible,
					...st,
					pontosPisoInternoTela,
				};
			});
			return { t: Number(tempoEntrada.toFixed(4)), obras };
		},

		medirPassaporteAtual() {
			const q = obterQuarto();
			const tf = q?.vitrines?.instancias.tracefarm;
			if (!q || !tf) return null;
			const st = tf.obterEstadoPassaporte();
			if (!st) return null;
			return {
				t: Number(q.obterEstado().tempoEntrada.toFixed(4)),
				...st,
			};
		},

		async definirFuturas(futuras: boolean) {
			const q = obterQuarto();
			if (!q || !q.vitrines) return;
			q.vitrines.definirFuturas(futuras);
			if (futuras) {
				await q.vitrines.aguardarFuturas();
			}
			const { tempoEntrada } = q.obterEstado();
			q.aplicarEntrada(tempoEntrada, true);
		},

		definirLuzPropriaAtiva(ativo: boolean, escalaGlobal = 1.0) {
			const q = obterQuarto();
			if (!q || !q.vitrines) return;
			const cfg = q.vitrines.obterLuzVitrines();
			cfg.ativo = ativo;
			cfg.escalaGlobal = escalaGlobal;
			q.vitrines.definirLuzVitrines(cfg);
			q.palco.desenharAgora();
		},

		definirSabotagem(modo: ModoSabotagemVitrines) {
			const q = obterQuarto();
			if (!q || !q.vitrines) return;
			sabotagemAtual = modo;
			const { tempoEntrada } = q.obterEstado();
			q.aplicarEntrada(tempoEntrada, false);
			aplicarSabotagemAtiva(q);
			q.palco.desenharAgora();
		},

		forcarRecompilacaoEm14s() {
			const q = obterQuarto();
			if (!q || !q.vitrines) return;
			q.aplicarEntrada(1.4, false);
			const tf = q.vitrines.instancias.tracefarm;
			const mat = tf?.materiaisSuperficie[0];
			if (mat) {
				// Sabotagem: força troca de chave/transparent com needsUpdate no meio da entrada (t = 1,4 s)
				mat.transparent = !mat.transparent;
				mat.customProgramCacheKey = () => `wr-sabotagem-needsupdate-${Date.now()}`;
				mat.needsUpdate = true;
			}
			q.palco.desenharAgora();
		},

		renderizarVitrineAngulo(obraId: IdObra, angulo: 'frente' | 'tres-quartos' | 'pe'): boolean {
			const q = obterQuarto();
			if (!q || !q.vitrines) return false;
			const inst = q.vitrines.instancias[obraId];
			if (!inst || !inst.visivel) return false;

			const { largura, altura, estado } = q.obterEstado();
			const aspect = largura / Math.max(1, altura);
			camDetalhe.aspect = aspect;
			camDetalhe.fov = angulo === 'pe' ? 32 : 40;
			camDetalhe.near = 0.01;
			camDetalhe.far = 20;

			const frente = inst.normalFrente.clone().normalize();
			const direita = new THREE.Vector3(frente.z, 0, -frente.x).normalize();

			const hFocoM =
				angulo === 'pe'
					? Math.min(0.28, inst.alturaPedestalM * 0.55)
					: inst.alturaTotalM * 0.52;
			const alvo = new THREE.Vector3(
				inst.obbMundo.cx,
				Y_PISO_MUNDO + hFocoM * U_POR_METRO,
				inst.obbMundo.cz,
			);

			const raioSpanM = Math.max(inst.alturaTotalM, inst.larguraBaseM * 1.15);
			const distM = angulo === 'pe' ? 1.55 : Math.max(2.35, raioSpanM * 1.48);

			const yCamM =
				angulo === 'pe'
					? 0.34
					: angulo === 'tres-quartos'
						? inst.alturaBaseTotalM + inst.spec.alturaVidroM * 0.62
						: inst.alturaBaseTotalM + inst.spec.alturaVidroM * 0.44;

			const folga = 0.04;
			const outrasAtivas = q.vitrines.obterAtivas().filter((o) => o !== inst);

			const avaliarCandidato = (dir: THREE.Vector3): { pos: THREE.Vector3; score: number } => {
				const rawX = alvo.x + dir.x * distM * U_POR_METRO;
				const rawZ = alvo.z + dir.z * distM * U_POR_METRO;
				const cx = THREE.MathUtils.clamp(rawX, estado.bordaMinInterna + folga, estado.bordaMaxInterna - folga);
				const cz = THREE.MathUtils.clamp(rawZ, estado.bordaMinInterna + folga, estado.bordaMaxInterna - folga);
				const pos = new THREE.Vector3(cx, Y_PISO_MUNDO + yCamM * U_POR_METRO, cz);
				const clampPen = Math.hypot(rawX - cx, rawZ - cz);
				const dirAlvo = new THREE.Vector3().subVectors(alvo, pos);
				const distAlvo = dirAlvo.length();
				dirAlvo.divideScalar(Math.max(1e-6, distAlvo));
				let obstruida = 0;
				for (const outra of outrasAtivas) {
					if (raioAcertaVitrine(pos, dirAlvo, distAlvo - 0.02, outra, false)) {
						obstruida += 1;
					}
				}
				const folgaParede = Math.min(
					cx - estado.bordaMinInterna,
					estado.bordaMaxInterna - cx,
					cz - estado.bordaMinInterna,
					estado.bordaMaxInterna - cz,
				);
				return { pos, score: folgaParede - clampPen * 4 - obstruida * 2 };
			};

			let posCam: THREE.Vector3;
			if (angulo === 'tres-quartos') {
				const candA = avaliarCandidato(
					frente.clone().multiplyScalar(0.82).addScaledVector(direita, 0.56).normalize(),
				);
				const candB = avaliarCandidato(
					frente.clone().multiplyScalar(0.82).addScaledVector(direita, -0.56).normalize(),
				);
				posCam = candA.score >= candB.score ? candA.pos : candB.pos;
			} else {
				posCam = avaliarCandidato(frente.clone()).pos;
			}

			camDetalhe.position.copy(posCam);
			camDetalhe.lookAt(alvo);
			camDetalhe.updateMatrixWorld(true);
			camDetalhe.updateProjectionMatrix();

			if (sabotagemAtual === 'nenhuma') {
				q.renderizarComCamera(camDetalhe, 0);
			} else {
				q.aplicarPoseFinal(false);
				aplicarSabotagemAtiva(q);
				const st = q.obterEstado().estado;
				q.luz.atualizar({
					renderer: q.palco.renderer,
					expansaoQuarto: st.expansaoQuarto,
					progressoSol: st.progressoSol,
				});
				if (q.luz.precisaAtualizarMomentos()) {
					q.luz.atualizarPiramideMomentos(q.palco.renderer, q.scene, camDetalhe);
				}
				q.palco.renderer.render(q.scene, camDetalhe);
			}
			return true;
		},

		restaurarCameraChegada() {
			const q = obterQuarto();
			if (!q) return;
			q.aplicarPoseFinal(false);
			aplicarSabotagemAtiva(q);
			q.palco.desenharAgora();
		},

		obterHtmlObras() {
			const q = obterQuarto();
			const lista = q?.vitrines?.elementoHtmlObras;
			if (!lista) return [];
			return Array.from(lista.querySelectorAll('li')).map((li) => ({
				id: li.dataset.obraId ?? '',
				nome: (li.querySelector('h2')?.textContent ?? li.textContent ?? '').trim(),
				tipo: li.dataset.tipo ?? 'obra',
			}));
		},
	};

	window.__wrVitrines = api;
	void PARAMETROS_QUARTO;
}
