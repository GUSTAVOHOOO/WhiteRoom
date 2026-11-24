import * as THREE from 'three';
import rSvgRaw from '../../assets/logo/perfis/r.svg?raw';
import wSvgRaw from '../../assets/logo/perfis/w.svg?raw';
import { ESPESSURA_PAREDE } from '../splash/cena/constantes';
import { BORDA_INTERNA } from '../prototipo-p1/cinematica';
import { JANELA_ALTURA, JANELA_LARGURA, PORTA_ALTURA, PORTA_LARGURA } from '../prototipo-p1/geometria-sala';
import {
	BORDA_MAX_INTERNA_P2,
	BORDA_MIN_INTERNA_P2,
	type IdObra,
	PRESET_SALA_P2,
	U_POR_METRO,
} from './composicoes';
import { calcularFolgaCameraMetros, MARGEM_ALVO_MAX_PCT, MARGEM_ALVO_MIN_PCT } from './navegacao';
import {
	distanciaEntreObbMetros,
	distanciaPontoParaObb2D,
	type InstanciaVitrine,
} from './vitrines';

export interface MetricaObraChegada {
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
	fracaoCobertaPorOutras: number;
	fracaoSolDiretoGeo: number;
	pontosAmostraTela: Array<[number, number]>;
}

export interface MetricaChegadaP2 {
	largura: number;
	altura: number;
	retrato: boolean;
	obras: MetricaObraChegada[];
	passagemMinimaMetros: number;
	parMaisProximo: [string, string] | null;
	portaVisivelFrac: number;
	janelaVisivelFrac: number;
	manchasWRVisiveisFrac: number;
	manchasWRTotalVisiveisSemVitrines: number;
	manchasWRRestantesComVitrines: number;
	drawCalls: number;
	triangles: number;
}

export interface MetricaEnquadramentoObra {
	obraId: IdObra;
	nome: string;
	anguloFrenteGraus: number;
	inteiraNoQuadro: boolean;
	margemTopoPct: number;
	margemFundoPct: number;
	margemEsqPct: number;
	margemDirPct: number;
	margemDominantePct: number;
	margemDentro5a8Pct: boolean;
	folgaCameraMetros: number;
	obstaculoMaisProximo: string;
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

/**
 * Testa se um segmento de raio 3D (origem -> origem + dir * tMax) intersecta uma Vitrine.
 * Quando `somenteOpaco = true`, testa apenas os volumes opacos que de fato bloqueiam visão ou
 * projetam sombra (pedestal + base branca + miolo do Mini-mundo), respeitando que o vidro é transparente.
 */
function raioAcertaVitrine(
	origem: THREE.Vector3,
	dir: THREE.Vector3,
	tMax: number,
	inst: InstanciaVitrine,
	somenteOpaco = false,
): boolean {
	// Converte raio para espaço local XZ da OBB da Vitrine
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
	const yBase = -0.5 + inst.alturaBaseTotalM * U_POR_METRO;

	if (!somenteOpaco) {
		return testarCaixa(-hw, hw, -0.5, -0.5 + inst.alturaTotalM * U_POR_METRO, -hd, hd);
	}

	// 1. Pedestal + base branca opacos
	if (testarCaixa(-hw, hw, -0.5, yBase, -hd, hd)) return true;
	// 2. Miolo opaco do Mini-mundo dentro do vidro (vidro em si é transparente e não projeta sombra)
	const yMiniMax = yBase + inst.alturaVidroM * 0.45 * U_POR_METRO;
	return testarCaixa(-hw * 0.72, hw * 0.72, yBase, yMiniMax, -hd * 0.72, hd * 0.72);
}

/**
 * Calcula a envoltória convexa 2D (Graham/Monotone Chain) de pontos projetados em tela.
 */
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

/**
 * Mede TODAS as regras de chegada do gate P2:
 * - altura do vidro em px, visibilidade inteira/parcial, oclusão mútua ≤ 15%;
 * - passagem mínima entre Vitrines ≥ 1,2 m;
 * - porta e janela reconhecíveis;
 * - área das manchas de sol do W e do R no piso visível (≥ 60%);
 * - pontos de amostra em tela para leitura real de luminância de cada Vitrine;
 * - chamadas de desenho (draw calls ≤ 120).
 */
export function medirChegadaP2(opts: {
	camera: THREE.PerspectiveCamera;
	ativas: readonly InstanciaVitrine[];
	direcaoSol: THREE.Vector3;
	zPortaCentro: number;
	xJanelaCentro: number;
	largura: number;
	altura: number;
	renderer: THREE.WebGLRenderer;
}): MetricaChegadaP2 {
	const {
		camera,
		ativas,
		direcaoSol,
		zPortaCentro,
		xJanelaCentro,
		largura,
		altura,
		renderer,
	} = opts;
	camera.updateMatrixWorld(true);
	camera.updateProjectionMatrix();

	const { rasW, rasR } = obterRasterWR();
	const e = PRESET_SALA_P2.expansaoFinal;
	const sWR = 1 + e;
	const L = direcaoSol.clone().normalize();
	// Padrão aprovado da P1: projetor=espesso (ESPESSURA_PAREDE = 0,135)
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
		// Precisa atravessar um vão do W ou do R (não apenas o topo aberto)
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
		const v = pt.clone().project(camera);
		return [(v.x * 0.5 + 0.5) * largura, (0.5 - v.y * 0.5) * altura, v.z];
	};

	// 1. Passagem mínima exata entre todos os pares de Vitrines ativas
	let passagemMinimaMetros = Infinity;
	let parMaisProximo: [string, string] | null = null;
	for (let i = 0; i < ativas.length; i++) {
		for (let j = i + 1; j < ativas.length; j++) {
			const dM = distanciaEntreObbMetros(ativas[i].obbMundo, ativas[j].obbMundo);
			if (dM < passagemMinimaMetros) {
				passagemMinimaMetros = dM;
				parMaisProximo = [ativas[i].obra.id, ativas[j].obra.id];
			}
		}
	}
	if (!Number.isFinite(passagemMinimaMetros)) passagemMinimaMetros = 9.99;

	// 2. Projeções e envoltórias convexas 2D de cada Vitrine para medir altura do vidro e oclusão exata
	const infos = ativas.map((inst) => {
		const cantosVidro = inst.obterCantosVidroMundo();
		const cantosTotal = inst.obterCantosTotalMundo();
		const projVidro = cantosVidro.map(projetarPx);
		const projTotal = cantosTotal.map(projetarPx);

		// Altura real das 4 arestas verticais do vidro (ordem dos cantos: pares (0,2),(1,3),(4,6),(5,7))
		const paresVert: Array<[number, number]> = [
			[0, 2],
			[1, 3],
			[4, 6],
			[5, 7],
		];
		const alturasArestas = paresVert.map(([a, b]) => Math.abs(projVidro[b][1] - projVidro[a][1]));
		// Média das 4 arestas verticais do vidro (imune a inflação por inclinação de profundidade)
		const alturaVidroPx =
			alturasArestas.reduce((s, v) => s + v, 0) / Math.max(1, alturasArestas.length);

		const xsV = projVidro.map((p) => p[0]);
		const larguraVidroPx = Math.max(...xsV) - Math.min(...xsV);

		const xsT = projTotal.map((p) => p[0]);
		const ysT = projTotal.map((p) => p[1]);
		const minX = Math.min(...xsT);
		const maxX = Math.max(...xsT);
		const minY = Math.min(...ysT);
		const maxY = Math.max(...ysT);
		const alturaTotalPx = maxY - minY;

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
		const distCam = camera.position.distanceTo(inst.centroMundo);

		// Amostra fração de sol direto geométrico no volume do Mini-mundo + base
		let solAmostras = 0;
		let totAmostras = 0;
		for (const sy of [0.25, 0.55, 0.85]) {
			const y = -0.5 + (inst.alturaBaseTotalM + inst.alturaVidroM * sy) * U_POR_METRO;
			for (const sx of [-0.3, 0, 0.3]) {
				for (const sz of [-0.3, 0, 0.3]) {
					const lx = sx * inst.larguraVidroM * U_POR_METRO;
					const lz = sz * inst.profundidadeVidroM * U_POR_METRO;
					const wx = inst.obbMundo.cx + lx * inst.obbMundo.cosR + lz * inst.obbMundo.sinR;
					const wz = inst.obbMundo.cz - lx * inst.obbMundo.sinR + lz * inst.obbMundo.cosR;
					totAmostras++;
					if (!acertaSolidoWR(wx, y, wz)) solAmostras++;
				}
			}
		}

		return {
			inst,
			alturaVidroPx,
			larguraVidroPx,
			alturaTotalPx,
			minX,
			maxX,
			minY,
			maxY,
			visivel,
			inteiraNoQuadro,
			parcialmenteNoQuadro,
			hull,
			distCam,
			fracaoSolDiretoGeo: solAmostras / Math.max(1, totAmostras),
		};
	});

	// 3. Oclusão mútua exata em grade densa na tela (cada Obra vs todas as Obras mais próximas da câmera)
	const ordenadas = [...infos].sort((a, b) => a.distCam - b.distCam);
	const oclusaoPorId = new Map<IdObra, number>();
	const amostrasTelaPorId = new Map<IdObra, Array<[number, number]>>();

	for (let idx = 0; idx < ordenadas.length; idx++) {
		const alvo = ordenadas[idx];
		const maisProximas = ordenadas.slice(0, idx);
		const x0 = Math.max(0, Math.floor(alvo.minX));
		const x1 = Math.min(largura - 1, Math.ceil(alvo.maxX));
		const y0 = Math.max(0, Math.floor(alvo.minY));
		const y1 = Math.min(altura - 1, Math.ceil(alvo.maxY));

		if (x1 <= x0 || y1 <= y0) {
			oclusaoPorId.set(alvo.inst.obra.id, 0);
			amostrasTelaPorId.set(alvo.inst.obra.id, []);
			continue;
		}

		const nx = 24;
		const ny = 24;
		let dentroAlvo = 0;
		let cobertos = 0;
		const pontosLivres: Array<[number, number]> = [];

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
				} else if (ix >= 4 && ix <= nx - 5 && iy >= 3 && iy <= ny - 4) {
					pontosLivres.push([Math.round(px), Math.round(py)]);
				}
			}
		}

		oclusaoPorId.set(alvo.inst.obra.id, dentroAlvo > 0 ? cobertos / dentroAlvo : 0);
		// Seleciona até 36 pontos bem distribuídos na parte desobstruída da Vitrine para leitura de luminância no PNG
		const passo = Math.max(1, Math.floor(pontosLivres.length / 36));
		const selecionados: Array<[number, number]> = [];
		for (let k = 0; k < pontosLivres.length && selecionados.length < 36; k += passo) {
			selecionados.push(pontosLivres[k]);
		}
		amostrasTelaPorId.set(alvo.inst.obra.id, selecionados);
	}

	// 4. Porta e Janela reconhecíveis (visíveis no quadro e não obstruídas por Vitrines)
	const pontoVisivelDesobstruido = (pt: THREE.Vector3): boolean => {
		const [px, py, pz] = projetarPx(pt);
		if (pz < -1 || pz > 1 || px < 0 || px > largura || py < 0 || py > altura) return false;
		const dir = new THREE.Vector3().subVectors(pt, camera.position);
		const dist = dir.length();
		dir.divideScalar(Math.max(1e-6, dist));
		for (const inst of ativas) {
			if (raioAcertaVitrine(camera.position, dir, dist - 0.01, inst, true)) return false;
		}
		return true;
	};

	let portaVis = 0;
	let janelaVis = 0;
	const zP0 = zPortaCentro - PORTA_LARGURA * 0.5;
	const xJ0 = xJanelaCentro - JANELA_LARGURA * 0.5;
	const pt = new THREE.Vector3();
	for (let i = 0; i < 10; i++) {
		for (let j = 0; j < 10; j++) {
			pt.set(
				BORDA_MIN_INTERNA_P2,
				-0.5 + ((i + 0.5) / 10) * PORTA_ALTURA,
				zP0 + ((j + 0.5) / 10) * PORTA_LARGURA,
			);
			if (pontoVisivelDesobstruido(pt)) portaVis++;

			pt.set(
				xJ0 + ((j + 0.5) / 10) * JANELA_LARGURA,
				0.025 + ((i + 0.5) / 10) * JANELA_ALTURA,
				BORDA_MIN_INTERNA_P2,
			);
			if (pontoVisivelDesobstruido(pt)) janelaVis++;
		}
	}

	// 5. Manchas de sol do W e do R no piso: fração da área visível que continua à vista (nem coberta nem sombreada por Vitrines)
	const G = 76;
	const span = BORDA_MAX_INTERNA_P2 - BORDA_MIN_INTERNA_P2;
	let totalManchasWR = 0;
	let manchasWRRestantes = 0;

	for (let iz = 0; iz < G; iz++) {
		const z = BORDA_MIN_INTERNA_P2 + ((iz + 0.5) / G) * span;
		for (let ix = 0; ix < G; ix++) {
			const x = BORDA_MIN_INTERNA_P2 + ((ix + 0.5) / G) * span;
			pt.set(x, -0.5, z);
			const [px, py, pz] = projetarPx(pt);
			if (pz < -1 || pz > 1 || px < 0 || px > largura || py < 0 || py > altura) continue;
			if (!pertenceManchaWR(x, -0.5, z)) continue;

			totalManchasWR++;

			// Verifica se o ponto não está sob a base de uma Vitrine, nem oculto pela câmera, nem na sombra projetada por uma Vitrine
			let obstruido = false;
			for (const inst of ativas) {
				if (distanciaPontoParaObb2D(x, z, inst.obbMundo) <= 0.005) {
					obstruido = true;
					break;
				}
			}
			if (!obstruido) {
				const dirCam = new THREE.Vector3().subVectors(pt, camera.position);
				const distCam = dirCam.length();
				dirCam.divideScalar(Math.max(1e-6, distCam));
				for (const inst of ativas) {
					if (raioAcertaVitrine(camera.position, dirCam, distCam - 0.01, inst, true)) {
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

	const obras: MetricaObraChegada[] = infos.map((inf) => ({
		id: inf.inst.obra.id,
		nome: inf.inst.obra.nome,
		principal: inf.inst.obra.principal,
		futura: inf.inst.obra.futura,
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
		fracaoCobertaPorOutras: Number((oclusaoPorId.get(inf.inst.obra.id) ?? 0).toFixed(4)),
		fracaoSolDiretoGeo: Number(inf.fracaoSolDiretoGeo.toFixed(3)),
		pontosAmostraTela: amostrasTelaPorId.get(inf.inst.obra.id) ?? [],
	}));

	return {
		largura,
		altura,
		retrato: altura > largura,
		obras,
		passagemMinimaMetros: Number(passagemMinimaMetros.toFixed(2)),
		parMaisProximo,
		portaVisivelFrac: Number((portaVis / 100).toFixed(2)),
		janelaVisivelFrac: Number((janelaVis / 100).toFixed(2)),
		manchasWRVisiveisFrac:
			totalManchasWR > 0 ? Number((manchasWRRestantes / totalManchasWR).toFixed(3)) : 1,
		manchasWRTotalVisiveisSemVitrines: totalManchasWR,
		manchasWRRestantesComVitrines: manchasWRRestantes,
		drawCalls: renderer.info.render.calls,
		triangles: renderer.info.render.triangles,
	};
}

/**
 * Mede o enquadramento final após aproximação a uma Obra (de frente, inteira + passaporte, 5–8% margem).
 */
export function medirEnquadramentoObra(opts: {
	camera: THREE.PerspectiveCamera;
	inst: InstanciaVitrine;
	ativas: readonly InstanciaVitrine[];
	largura: number;
	altura: number;
}): MetricaEnquadramentoObra {
	const { camera, inst, ativas, largura, altura } = opts;
	camera.updateMatrixWorld(true);
	camera.updateProjectionMatrix();

	const camFrente = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
	camFrente.y = 0;
	camFrente.normalize();
	const esperado = inst.normalFrente.clone().negate();
	esperado.y = 0;
	esperado.normalize();
	const anguloFrenteGraus = THREE.MathUtils.radToDeg(
		Math.acos(THREE.MathUtils.clamp(camFrente.dot(esperado), -1, 1)),
	);

	const cantos = inst.obterCantosTotalMundo();
	let minX = Infinity;
	let maxX = -Infinity;
	let minY = Infinity;
	let maxY = -Infinity;
	let todosNaFrente = true;
	const v = new THREE.Vector3();
	for (const c of cantos) {
		v.copy(c).project(camera);
		if (v.z < -1 || v.z > 1) todosNaFrente = false;
		const px = (v.x * 0.5 + 0.5) * largura;
		const py = (0.5 - v.y * 0.5) * altura;
		minX = Math.min(minX, px);
		maxX = Math.max(maxX, px);
		minY = Math.min(minY, py);
		maxY = Math.max(maxY, py);
	}

	const margemEsqPct = (minX / largura) * 100;
	const margemDirPct = ((largura - maxX) / largura) * 100;
	const margemTopoPct = (minY / altura) * 100;
	const margemFundoPct = ((altura - maxY) / altura) * 100;
	const inteiraNoQuadro =
		todosNaFrente &&
		margemEsqPct >= 0 &&
		margemDirPct >= 0 &&
		margemTopoPct >= 0 &&
		margemFundoPct >= 0;
	const margemDominantePct = Math.min(
		Math.min(margemEsqPct, margemDirPct),
		Math.min(margemTopoPct, margemFundoPct),
	);
	const margemDentro5a8Pct =
		inteiraNoQuadro &&
		margemDominantePct >= MARGEM_ALVO_MIN_PCT - 0.5 &&
		margemDominantePct <= MARGEM_ALVO_MAX_PCT + 0.5;

	const folga = calcularFolgaCameraMetros(camera.position, ativas);

	return {
		obraId: inst.obra.id,
		nome: inst.obra.nome,
		anguloFrenteGraus: Number(anguloFrenteGraus.toFixed(2)),
		inteiraNoQuadro,
		margemTopoPct: Number(margemTopoPct.toFixed(2)),
		margemFundoPct: Number(margemFundoPct.toFixed(2)),
		margemEsqPct: Number(margemEsqPct.toFixed(2)),
		margemDirPct: Number(margemDirPct.toFixed(2)),
		margemDominantePct: Number(margemDominantePct.toFixed(2)),
		margemDentro5a8Pct,
		folgaCameraMetros: Number(folga.folgaMetros.toFixed(3)),
		obstaculoMaisProximo: folga.obstaculo,
	};
}
