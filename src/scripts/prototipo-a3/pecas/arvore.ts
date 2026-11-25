import * as THREE from 'three';
import { ARVORE, H, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import { mesclarGeometrias, transformarGeometria } from '../geometria-utils';

export interface OpcoesArvore {
	modoCor: ModoCor;
}

export interface FichaPeca {
	readonly id: string;
	readonly nome: string;
	readonly tipo: string;
	readonly categoria: 'natureza' | 'fabricado';
	readonly fechada: boolean;
	readonly alturaH: number;
	readonly fraseMinima: string;
	readonly decisaoManual: string;
}

/**
 * Paleta v0 oficial da TraceFarm no formato do contrato do guia low-poly (seção 4).
 * 6 famílias × 3 degraus + 1 acento (#FFE100) + 1 luz (#FFF4D2) = 20 cores-base.
 */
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

export const semente = 'tracefarm/arvore-ipe';

/** Ficha da árvore inteira (registrada no estado.md; no gate rodam as partes com tipos oficiais). */
export const ficha: FichaPeca = {
	id: 'tracefarm/arvore-ipe',
	nome: 'Ipê-amarelo',
	tipo: 'arvore',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'ipê = tronco esguio torcido em V aberto com 5 raízes dobradas + 3 lascas assimétricas de copa em papel dobrado',
	decisaoManual:
		'Esculpir vértice a vértice a partir do estudo-b.png na câmera de três quartos (32°, 20°): copa principal como lasca inclinada (~2,4× mais larga que alta) com 3 polígonos não alinhados (crista, mel/oliva com língua de mel e barriga recortada de altura variável), copa esquerda recuada atrás dela com degrau frontal, terceira copa pequena atrás em oliva, e tronco esguio (~1/9 da copa) com 5 raízes em dois segmentos e bifurcação em V aberto com vão de céu.',
};

export const fichaTronco: FichaPeca = {
	id: 'tracefarm/arvore-ipe/tronco',
	nome: 'Ipê-amarelo — tronco e galhos',
	tipo: 'tronco',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'tronco = 5 raízes de 2 segmentos assentadas + fuste esguio torcido + V aberto de 3 galhos com vão de céu',
	decisaoManual:
		'Base plana em y=0 com 5 raízes que sobem, dobram no joelho e pousam; fuste pentagonal esguio (~1/9 da largura da copa) com planos longos claros e escuros lado a lado, cintura no meio e bifurcação em V aberto em 3 galhos afundados dentro das 3 copas.',
};

export const fichaCopaG: FichaPeca = {
	id: 'tracefarm/arvore-ipe/copa-g',
	nome: 'Ipê-amarelo — copa principal (A)',
	tipo: 'copa-g',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'copa principal = lasca larga (~2,4:1) inclinada subindo da esquerda baixa para o pico a 3/4 com bico à direita',
	decisaoManual:
		'Três polígonos não alinhados escritos à mão (crista de 4 vértices, linha mel/oliva de 8 com língua de mel na frente, borda oliva recortada com entalhe fundo à esquerda, saliência no meio e dente à direita, e barriga verde-mata de altura variável fechada por trás).',
};

export const fichaCopaPB: FichaPeca = {
	id: 'tracefarm/arvore-ipe/copa-p-b',
	nome: 'Ipê-amarelo — copa menor esquerda (B)',
	tipo: 'copa-p',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'copa esquerda = lasca menor e mais baixa recuada atrás da principal com degrau na frente',
	decisaoManual:
		'Polígonos não alinhados em papel dobrado com bico esquerdo, degrau frontal marcando o corte oliva/mata e recuo em profundidade para encaixar atrás da copa principal sem interpenetração.',
};

export const fichaCopaPC: FichaPeca = {
	id: 'tracefarm/arvore-ipe/copa-p-c',
	nome: 'Ipê-amarelo — copa menor traseira (C)',
	tipo: 'copa-p',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'copa traseira = massa pequena recuada entre os galhos quase só em oliva',
	decisaoManual:
		'Lasca pequena em planos largos de oliva e barriga escura recuada entre a copa esquerda e a principal, apoiada no galho fino do meio e fechando o volume em 360°.',
};

type Vec3 = [number, number, number];

type CorChave =
	| 'acento'
	| 'melC'
	| 'melM'
	| 'melE'
	| 'olivaC'
	| 'olivaM'
	| 'olivaE'
	| 'mataC'
	| 'mataM'
	| 'mataE'
	| 'terraC'
	| 'terraM'
	| 'terraE';

const MAPA_CORES_HEX: Record<CorChave, string> = {
	acento: PALETA_V0.acento,
	melC: PALETA_V0.melMadeira[0],
	melM: PALETA_V0.melMadeira[1],
	melE: PALETA_V0.melMadeira[2],
	olivaC: PALETA_V0.folhagemOliva[0],
	olivaM: PALETA_V0.folhagemOliva[1],
	olivaE: PALETA_V0.folhagemOliva[2],
	mataC: PALETA_V0.passaporteMata[0],
	mataM: PALETA_V0.passaporteMata[1],
	mataE: PALETA_V0.passaporteMata[2],
	terraC: PALETA_V0.terraCorte[0],
	terraM: PALETA_V0.terraCorte[1],
	terraE: PALETA_V0.terraCorte[2],
};

// Base ortonormal da câmera oficial do estudo (codex-peca: az = 32°, el = 20°, fov = 34°)
const DEG = Math.PI / 180;
const AZ_EST = 32 * DEG;
const EL_EST = 20 * DEG;
const DIR_CAM: Vec3 = [
	Math.sin(AZ_EST) * Math.cos(EL_EST),
	Math.sin(EL_EST),
	Math.cos(AZ_EST) * Math.cos(EL_EST),
];
const EIXO_R: Vec3 = [Math.cos(AZ_EST), 0, -Math.sin(AZ_EST)];
const EIXO_U: Vec3 = [
	-Math.sin(AZ_EST) * Math.sin(EL_EST),
	Math.cos(EL_EST),
	-Math.cos(AZ_EST) * Math.sin(EL_EST),
];

// Escala do espaço de escultura do estudo (razão W/H exata do estudo-b.png = 0,8414, ajustada p/ largura <= 48% H)
// Ancorado no CENTRO da árvore (u0=0,50, v0=0,50) — exatamente o alvo da câmera codex-peca!
const H_EST = h(0.565);
const W_EST = H_EST * 0.835;
const U0_EST = 0.50;
const V0_EST = 0.50;
const V_CHAO_ANCORA = 0.022;
const DIST_CAM_EST = h(1.48);
const TAN_EL_EST = Math.tan(EL_EST);
const SY_CHAO_ANCORA = (V_CHAO_ANCORA - V0_EST) * H_EST;
const DBASE_CHAO_ANCORA = (SY_CHAO_ANCORA * TAN_EL_EST) / (1 + (SY_CHAO_ANCORA * TAN_EL_EST) / DIST_CAM_EST);
const F_CHAO_ANCORA = (DIST_CAM_EST - DBASE_CHAO_ANCORA) / DIST_CAM_EST;
// Y_CENTRO_EST exato para que ptEstudo(u, V_CHAO_ANCORA, 0) === ptChao(u, V_CHAO_ANCORA) (zero desvio entre raízes e tronco!)
const Y_CENTRO_EST = -(SY_CHAO_ANCORA * F_CHAO_ANCORA * EIXO_U[1] + DBASE_CHAO_ANCORA * DIR_CAM[1]);

/**
 * Converte coordenadas lidas diretamente da imagem estudo-b.png (u em [0..1], v em [0..1])
 * mais profundidade relativa dRelFrac (em fração de H, relativa ao plano VERTICAL do tronco:
 * positivo = mais perto da câmera 32°/20°, negativo = atrás).
 *
 * Ancorado no centro vertical da peça (mesmo alvo de codex-peca), garantindo erro de paralaxe
 * < 1 px em qualquer profundidade e projeção exata em (u, v) na câmera oficial (32°, 20°, fov 34°).
 */
function ptEstudo(u: number, v: number, dRelFrac: number): Vec3 {
	const sx = (u - U0_EST) * W_EST;
	const sy = (v - V0_EST) * H_EST;
	const dBase = (sy * TAN_EL_EST) / (1 + (sy * TAN_EL_EST) / DIST_CAM_EST);
	const d = dBase + h(dRelFrac);
	const f = (DIST_CAM_EST - d) / DIST_CAM_EST;
	return [
		sx * f * EIXO_R[0] + sy * f * EIXO_U[0] + d * DIR_CAM[0],
		Y_CENTRO_EST + sx * f * EIXO_R[1] + sy * f * EIXO_U[1] + d * DIR_CAM[1],
		sx * f * EIXO_R[2] + sy * f * EIXO_U[2] + d * DIR_CAM[2],
	];
}

/**
 * Converte um ponto (u, v) da imagem estudo-b.png que pousa EXATAMENTE no plano y = 0
 * (interseção analítica do raio da câmera 32°/20° com y = 0).
 */
function ptChao(u: number, v: number): Vec3 {
	const sx = (u - U0_EST) * W_EST;
	const sy = (v - V0_EST) * H_EST;
	const d = -(Y_CENTRO_EST + sy * EIXO_U[1]) / (DIR_CAM[1] - (sy * EIXO_U[1]) / DIST_CAM_EST);
	const f = (DIST_CAM_EST - d) / DIST_CAM_EST;
	return [
		sx * f * EIXO_R[0] + sy * f * EIXO_U[0] + d * DIR_CAM[0],
		0,
		sx * f * EIXO_R[2] + sy * f * EIXO_U[2] + d * DIR_CAM[2],
	];
}

/** Ponto auxiliar no espaço do estudo com altura y explícita (útil para joelhos de raízes). */
function ptComAltura(u: number, v: number, yFrac: number): Vec3 {
	const sx = (u - U0_EST) * W_EST;
	const sy = (v - V0_EST) * H_EST;
	const yAlvo = h(yFrac);
	const d = (yAlvo - Y_CENTRO_EST - sy * EIXO_U[1]) / (DIR_CAM[1] - (sy * EIXO_U[1]) / DIST_CAM_EST);
	const f = (DIST_CAM_EST - d) / DIST_CAM_EST;
	return [
		sx * f * EIXO_R[0] + sy * f * EIXO_U[0] + d * DIR_CAM[0],
		yAlvo,
		sx * f * EIXO_R[2] + sy * f * EIXO_U[2] + d * DIR_CAM[2],
	];
}

interface FaceColorida {
	readonly tri: readonly [number, number, number];
	readonly cor: CorChave;
}

/**
 * Constrói uma BufferGeometry não-indexada fechada com cor chapada exata por plano.
 * Cada face recebe diretamente seu tom da paleta v0 (ou CORES_ID no modo 'id').
 */
function criarMalhaPorPlanos(
	verts: readonly Vec3[],
	faces: readonly FaceColorida[],
	corId: boolean,
	sabotagemAcento = false,
): THREE.BufferGeometry {
	const totalVerts = faces.length * 3;
	const posArr = new Float32Array(totalVerts * 3);
	const colArr = new Float32Array(totalVerts * 3);

	const cacheCor = new Map<string, THREE.Color>();
	const obterCor = (chave: CorChave): THREE.Color => {
		const chaveEfetiva: CorChave =
			sabotagemAcento && (chave === 'melC' || chave === 'melM' || chave === 'melE' || chave === 'olivaC')
				? 'acento'
				: chave;
		const hex = corId
			? chaveEfetiva === 'acento'
				? CORES_ID.acento
				: CORES_ID.miniMundo
			: MAPA_CORES_HEX[chaveEfetiva];
		let c = cacheCor.get(hex);
		if (!c) {
			c = new THREE.Color(hex);
			cacheCor.set(hex, c);
		}
		return c;
	};

	for (let f = 0; f < faces.length; f++) {
		const [i0, i1, i2] = faces[f].tri;
		const cor = obterCor(faces[f].cor);
		const triVerts = [verts[i0], verts[i1], verts[i2]];
		for (let k = 0; k < 3; k++) {
			const off = (f * 3 + k) * 3;
			posArr[off] = triVerts[k][0];
			posArr[off + 1] = triVerts[k][1];
			posArr[off + 2] = triVerts[k][2];
			colArr[off] = cor.r;
			colArr[off + 1] = cor.g;
			colArr[off + 2] = cor.b;
		}
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
	geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
	geo.computeVertexNormals();
	unificarCoresCoplanares(geo);
	return geo;
}

/**
 * Unifica a cor de triângulos vizinhos quase coplanares (< 3,2°), impedindo divisão de cor
 * dentro de uma mesma faceta (Regra 9 do guia low-poly).
 */
function unificarCoresCoplanares(geo: THREE.BufferGeometry): void {
	const pos = geo.attributes.position;
	const col = geo.attributes.color;
	if (!pos || !col) return;
	const total = Math.floor(pos.count / 3);
	const normais: Vec3[] = [];
	const centros: Vec3[] = [];
	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const nr = new THREE.Vector3();

	const mapaVerts = new Map<string, number>();
	let proxV = 0;
	const getV = (x: number, y: number, z: number) => {
		const k = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
		let id = mapaVerts.get(k);
		if (id === undefined) {
			id = proxV++;
			mapaVerts.set(k, id);
		}
		return id;
	};

	const arestas = new Map<string, number[]>();
	const addEdge = (a: number, b: number, tri: number) => {
		const k = a < b ? `${a}:${b}` : `${b}:${a}`;
		let l = arestas.get(k);
		if (!l) {
			l = [];
			arestas.set(k, l);
		}
		l.push(tri);
	};

	for (let t = 0; t < total; t++) {
		const i0 = t * 3;
		v0.fromBufferAttribute(pos, i0);
		v1.fromBufferAttribute(pos, i0 + 1);
		v2.fromBufferAttribute(pos, i0 + 2);
		e1.subVectors(v1, v0);
		e2.subVectors(v2, v0);
		nr.crossVectors(e1, e2).normalize();
		normais.push([nr.x, nr.y, nr.z]);
		centros.push([(v0.x + v1.x + v2.x) / 3, (v0.y + v1.y + v2.y) / 3, (v0.z + v1.z + v2.z) / 3]);
		const a = getV(v0.x, v0.y, v0.z);
		const b = getV(v1.x, v1.y, v1.z);
		const c = getV(v2.x, v2.y, v2.z);
		addEdge(a, b, t);
		addEdge(b, c, t);
		addEdge(c, a, t);
	}

	const viz: number[][] = Array.from({ length: total }, () => []);
	for (const lista of arestas.values()) {
		for (let i = 0; i < lista.length; i++) {
			for (let j = i + 1; j < lista.length; j++) {
				viz[lista[i]].push(lista[j]);
				viz[lista[j]].push(lista[i]);
			}
		}
	}

	const cosLim = Math.cos(3.8 * DEG);
	const tolDist = 2.5e-3 * H;
	const visitado = new Uint8Array(total);
	for (let s = 0; s < total; s++) {
		if (visitado[s]) continue;
		visitado[s] = 1;
		const fila = [s];
		const r = col.getX(s * 3);
		const g = col.getY(s * 3);
		const b = col.getZ(s * 3);
		const nS = normais[s];
		const cS = centros[s];
		while (fila.length > 0) {
			const cur = fila.shift()!;
			const nC = normais[cur];
			for (const j of viz[cur]) {
				if (visitado[j]) continue;
				const nJ = normais[j];
				const dotAdj = nC[0] * nJ[0] + nC[1] * nJ[1] + nC[2] * nJ[2];
				const dotSeed = nS[0] * nJ[0] + nS[1] * nJ[1] + nS[2] * nJ[2];
				if (dotAdj < cosLim || dotSeed < cosLim) continue;
				const cJ = centros[j];
				const dist = Math.abs((cJ[0] - cS[0]) * nS[0] + (cJ[1] - cS[1]) * nS[1] + (cJ[2] - cS[2]) * nS[2]);
				if (dist > tolDist) continue;
				visitado[j] = 1;
				fila.push(j);
				for (let k = 0; k < 3; k++) {
					col.setXYZ(j * 3 + k, r, g, b);
				}
			}
		}
	}
	col.needsUpdate = true;
}

/**
 * Constrói um galho fechado (4 ou 5 lados) com base cheia enterrada dentro do nó da bifurcação,
 * afinando em planos longos até ponta fechada dentro da copa.
 */
function criarGalhoEsculpido(
	secoes: readonly { centro: Vec3; raio: number; giroRad: number }[],
	ponta: Vec3,
	lados: number,
	corId: boolean,
): THREE.BufferGeometry {
	const k = secoes.length;
	const verts: Vec3[] = [];
	const vetores = secoes.map((s) => new THREE.Vector3(...s.centro));
	const pFim = new THREE.Vector3(...ponta);

	const tang0 = new THREE.Vector3().subVectors(k > 1 ? vetores[1] : pFim, vetores[0]).normalize();
	const refInit = Math.abs(tang0.x) < 0.85 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
	let eZ = new THREE.Vector3().crossVectors(refInit, tang0).normalize();
	let eX = new THREE.Vector3().crossVectors(tang0, eZ).normalize();
	eZ = new THREE.Vector3().crossVectors(eX, tang0).normalize();

	for (let s = 0; s < k; s++) {
		const prev = s === 0 ? vetores[0] : vetores[s - 1];
		const prox = s === k - 1 ? pFim : vetores[s + 1];
		const tang = new THREE.Vector3().subVectors(prox, prev).normalize();
		eX = eX.clone().addScaledVector(tang, -eX.dot(tang)).normalize();
		eZ = new THREE.Vector3().crossVectors(eX, tang).normalize();

		const r = secoes[s].raio;
		const giro = secoes[s].giroRad;
		for (let i = 0; i < lados; i++) {
			const ang = (i / lados) * Math.PI * 2 + giro;
			const cx = Math.cos(ang) * r;
			const cz = -Math.sin(ang) * r;
			verts.push([
				vetores[s].x + eX.x * cx + eZ.x * cz,
				vetores[s].y + eX.y * cx + eZ.y * cz,
				vetores[s].z + eX.z * cx + eZ.z * cz,
			]);
		}
	}

	const idxPonta = verts.length;
	verts.push(ponta);

	const faces: FaceColorida[] = [];
	const corPorNormal = (a: number, b: number, c: number): CorChave => {
		const va = verts[a], vb = verts[b], vc = verts[c];
		const e1x = vb[0] - va[0], e1y = vb[1] - va[1], e1z = vb[2] - va[2];
		const e2x = vc[0] - va[0], e2y = vc[1] - va[1], e2z = vc[2] - va[2];
		const nx = e1y * e2z - e1z * e2y;
		const ny = e1z * e2x - e1x * e2z;
		const nz = e1x * e2y - e1y * e2x;
		const len = Math.hypot(nx, ny, nz) || 1;
		// Lado esquerdo-frente (voltado para -R + D) fica médio/claro; lado direito (+R) escuro!
		const dotR = (nx * EIXO_R[0] + ny * EIXO_R[1] + nz * EIXO_R[2]) / len;
		const dotD = (nx * DIR_CAM[0] + ny * DIR_CAM[1] + nz * DIR_CAM[2]) / len;
		if (dotR < -0.18 && dotD > 0.05) return 'terraM';
		return 'terraE';
	};

	// Tampa da base enterrada no nó
	for (let i = 1; i < lados - 1; i++) {
		faces.push({ tri: [0, i + 1, i], cor: 'terraE' });
	}

	// Paredes em planos longos
	for (let s = 0; s < k - 1; s++) {
		const bA = s * lados;
		const bB = (s + 1) * lados;
		for (let i = 0; i < lados; i++) {
			const j = (i + 1) % lados;
			const cor = corPorNormal(bA + i, bA + j, bB + j);
			faces.push({ tri: [bA + i, bA + j, bB + j], cor });
			faces.push({ tri: [bA + i, bB + j, bB + i], cor });
		}
	}

	// Ponta fechada dentro da copa
	const bTop = (k - 1) * lados;
	for (let i = 0; i < lados; i++) {
		const j = (i + 1) % lados;
		faces.push({ tri: [bTop + i, bTop + j, idxPonta], cor: 'terraE' });
	}

	return criarMalhaPorPlanos(verts, faces, corId);
}

/**
 * 1) TRONCO ESGUIO + 5 RAÍZES DE DOIS SEGMENTOS + 3 GALHOS EM V ABERTO COM VÃO DE CÉU
 * Lido ponto a ponto de estudo-b.png:
 * - 5 raízes que sobem do chão, dobram no joelho (2 segmentos) e pousam planas em y = 0
 * - Fuste pentagonal esguio (~1/9 da largura da copa no meio) com planos longos claro × escuro lado a lado
 * - Cintura no meio (v ≈ 0,28) e bifurcação em V aberto nítido (v ≈ 0,38) com vão de céu
 * - Galho direito (continuação do fuste) entrando na Copa A, galho esquerdo reto e longo entrando na Copa B,
 *   e terceiro galho fino no meio entrando na Copa C.
 */
function construirTronco(corId: boolean): THREE.BufferGeometry {
	// === ANEL 0 (y = 0): 10 vértices alternando 5 pontas de raiz (T0..T4) e 5 vales (V0..V4) em CCW visto de cima ===
	// Raízes abertas em 2 segmentos como no estudo-b, encaixadas nos corredores livres da Vitrine (0 colisão!)
	const L0: Vec3[] = [
		ptChao(0.268, 0.030), // 0: T0 ponta raiz esquerda (no corredor livre entre arbusto-10 e mata-3!)
		ptChao(0.326, 0.028), // 1: V0 vale esq / frente-esq
		ptChao(0.366, 0.000), // 2: T1 ponta raiz frente-esquerda (toca a base!)
		ptChao(0.472, 0.024), // 3: V1 vale frente-esq / frente-dir
		ptChao(0.542, 0.012), // 4: T2 ponta raiz frente-direita (corredor livre entre pedra-3 e arbusto-8!)
		ptChao(0.474, 0.028), // 5: V2 vale frente-dir / trás-dir
		ptChao(0.456, 0.036), // 6: T3 ponta raiz trás-direita (compacta p/ 0 colisão com arbusto-8)
		ptChao(0.412, 0.036), // 7: V3 vale trás-dir / trás-esq
		ptChao(0.352, 0.038), // 8: T4 ponta raiz trás-esquerda (compacta p/ 0 colisão com mata)
		ptChao(0.328, 0.034), // 9: V4 vale trás-esq / esquerda
	];

	// === ANEL 1 (JOELHOS DAS 5 RAÍZES — 2º segmento!): cada raiz sobe, dobra nítido no joelho e entra no fuste ===
	const L1: Vec3[] = [
		ptComAltura(0.288, 0.052, 0.020), // 10: K0 joelho raiz esquerda (dobra marcada!)
		ptComAltura(0.346, 0.058, 0.032), // 11: W0 vale elevado
		ptComAltura(0.376, 0.044, 0.026), // 12: K1 joelho raiz frente-esquerda
		ptComAltura(0.464, 0.062, 0.036), // 13: W1 vale frente-centro
		ptComAltura(0.526, 0.046, 0.020), // 14: K2 joelho raiz frente-direita (dobra marcada!)
		ptComAltura(0.472, 0.064, 0.034), // 15: W2 vale direita-trás
		ptComAltura(0.458, 0.064, 0.024), // 16: K3 joelho raiz trás-direita
		ptComAltura(0.415, 0.064, 0.030), // 17: W3 vale trás
		ptComAltura(0.365, 0.062, 0.024), // 18: K4 joelho raiz trás-esquerda
		ptComAltura(0.342, 0.062, 0.032), // 19: W4 vale esquerda-trás
	];

	// === ANÉIS 2..6 (FUSTE PENTAGONAL ESGUIO TORCIDO + GALHO DIREITO PRINCIPAL ATÉ DENTRO DA COPA A) ===
	const L2: Vec3[] = [
		ptEstudo(0.340, 0.112, 0.004), // 20
		ptEstudo(0.416, 0.110, 0.032), // 21 (crista frontal contínua!)
		ptEstudo(0.486, 0.115, 0.008), // 22
		ptEstudo(0.454, 0.122, -0.032), // 23
		ptEstudo(0.366, 0.120, -0.028), // 24
	];
	const L3: Vec3[] = [
		ptEstudo(0.364, 0.208, 0.002), // 25
		ptEstudo(0.424, 0.198, 0.030), // 26 (crista torce!)
		ptEstudo(0.484, 0.212, 0.004), // 27
		ptEstudo(0.452, 0.220, -0.030), // 28
		ptEstudo(0.388, 0.218, -0.026), // 29
	];
	const L4: Vec3[] = [
		// CINTURA ESGUIA NO MEIO (v ≈ 0.305, largura ~0,104 = ~1/9 da copa!)
		ptEstudo(0.410, 0.308, 0.002), // 30
		ptEstudo(0.450, 0.300, 0.028), // 31 (crista torcida p/ direita!)
		ptEstudo(0.514, 0.308, 0.002), // 32
		ptEstudo(0.482, 0.314, -0.028), // 33
		ptEstudo(0.428, 0.314, -0.026), // 34
	];
	const L5: Vec3[] = [
		// NÓ DA BIFURCAÇÃO EM V ABERTO (v ≈ 0.395)
		ptEstudo(0.450, 0.395, 0.004), // 35
		ptEstudo(0.482, 0.385, 0.028), // 36
		ptEstudo(0.545, 0.400, 0.004), // 37
		ptEstudo(0.512, 0.406, -0.028), // 38
		ptEstudo(0.464, 0.406, -0.026), // 39
	];
	const L6: Vec3[] = [
		// Galho direito subindo reto e entrando fundo na Copa A
		ptEstudo(0.625, 0.662, 0.042), // 40
		ptEstudo(0.655, 0.658, 0.064), // 41
		ptEstudo(0.690, 0.662, 0.044), // 42
		ptEstudo(0.668, 0.670, 0.014), // 43
		ptEstudo(0.635, 0.670, 0.018), // 44
	];
	const P_TOPO: Vec3 = ptEstudo(0.665, 0.728, 0.036); // 45: ponta fechada bem dentro da Copa A!

	const verts: Vec3[] = [...L0, ...L1, ...L2, ...L3, ...L4, ...L5, ...L6, P_TOPO];
	const faces: FaceColorida[] = [];

	// 1) Tampa inferior plana em y = 0 (normal -Y): 5 orelhas das raízes + 3 triângulos centrais dos vales
	for (let r = 0; r < 5; r++) {
		const vPrev = (r * 2 + 9) % 10;
		const pontaR = r * 2;
		const vProx = r * 2 + 1;
		faces.push({ tri: [vPrev, vProx, pontaR], cor: 'terraE' });
	}
	faces.push({ tri: [1, 5, 3], cor: 'terraE' });
	faces.push({ tri: [1, 7, 5], cor: 'terraE' });
	faces.push({ tri: [1, 9, 7], cor: 'terraE' });

	// 2) Segmento 1 das 5 raízes (chão L0 -> joelhos L1): divisão limpa claro à esquerda × escuro à direita (sem retalhos!)
	const coresSeg1: readonly CorChave[] = [
		'terraM', 'terraM', // raiz 0 (esq)
		'terraC', 'terraC', // raiz 1 (frente-esq: clara contínua até a crista central!)
		'terraE', 'terraM', // raiz 2 (frente-dir: sombra no lado interno, médio no lombo externo!)
		'terraE', 'terraE', // raiz 3 (trás-dir)
		'terraE', 'terraM', // raiz 4 (trás-esq)
	];
	for (let i = 0; i < 10; i++) {
		const j = (i + 1) % 10;
		const cor = coresSeg1[i];
		faces.push({ tri: [i, j, 10 + j], cor });
		faces.push({ tri: [i, 10 + j, 10 + i], cor });
	}

	// 3) Segmento 2 das 5 raízes (10 vértices L1 -> 5 vértices L2): continuação limpa claro × escuro
	const coresRaizEsq: readonly CorChave[] = ['terraM', 'terraC', 'terraM', 'terraE', 'terraE'];
	const coresRaizDir: readonly CorChave[] = ['terraC', 'terraE', 'terraE', 'terraE', 'terraM'];
	const coresValeTopo: readonly CorChave[] = ['terraC', 'terraC', 'terraE', 'terraE', 'terraM'];
	for (let r = 0; r < 5; r++) {
		const kCur = 10 + r * 2;
		const wCur = 10 + r * 2 + 1;
		const kNext = 10 + ((r + 1) % 5) * 2;
		const sCur = 20 + r;
		const sNext = 20 + ((r + 1) % 5);
		faces.push({ tri: [kCur, wCur, sCur], cor: coresRaizEsq[r] });
		faces.push({ tri: [wCur, sNext, sCur], cor: coresValeTopo[r] });
		faces.push({ tri: [wCur, kNext, sNext], cor: coresRaizDir[r] });
	}

	// 4) Planos longos do fuste torcido (L2 -> L3 -> L4 -> L5 -> L6):
	// Face 0 (esq -> crista frontal): claro (#c39965) contínuo em todo o fuste!
	// Face 1 (crista frontal -> dir): escuro (#8d5639) lado a lado com o claro!
	const basesFuste = [20, 25, 30, 35, 40];
	const coresFustePorBanda: readonly (readonly CorChave[])[] = [
		['terraC', 'terraM', 'terraE', 'terraE', 'terraM'], // L2->L3 (base limpa: claro à esq, médio/escuro à dir)
		['terraC', 'terraE', 'terraE', 'terraE', 'terraM'], // L3->L4 (torção: plano claro esq × escuro dir lado a lado!)
		['terraC', 'terraE', 'terraE', 'terraE', 'terraM'], // L4->L5 (cintura até nó do V!)
		['terraM', 'terraE', 'terraE', 'terraE', 'terraE'], // L5->L6 (galho principal entrando na Copa A!)
	];
	for (let b = 0; b < basesFuste.length - 1; b++) {
		const bA = basesFuste[b];
		const bB = basesFuste[b + 1];
		for (let i = 0; i < 5; i++) {
			const j = (i + 1) % 5;
			const cor = coresFustePorBanda[b][i];
			faces.push({ tri: [bA + i, bA + j, bB + j], cor });
			faces.push({ tri: [bA + i, bB + j, bB + i], cor });
		}
	}

	// 5) Ponta fechada do galho principal dentro da Copa A
	for (let i = 0; i < 5; i++) {
		const j = (i + 1) % 5;
		faces.push({ tri: [40 + i, 40 + j, 45], cor: 'terraE' });
	}

	const geoPrincipal = criarMalhaPorPlanos(verts, faces, corId);

	// === GALHO ESQUERDO (base bem embutida no miolo da bifurcação, reto e longo, 4 lados = 14 tris) ===
	const geoGalhoEsq = criarGalhoEsculpido(
		[
			{ centro: ptEstudo(0.452, 0.346, -0.008), raio: h(0.018), giroRad: 0.42 },
			{ centro: ptEstudo(0.268, 0.585, -0.045), raio: h(0.015), giroRad: 0.42 },
		],
		ptEstudo(0.242, 0.648, -0.052),
		4,
		corId,
	);

	// === GALHO DO MEIO (fino, subindo no vão entre esq e dir até dentro da Copa C, 4 lados = 14 tris) ===
	const geoGalhoMeio = criarGalhoEsculpido(
		[
			{ centro: ptEstudo(0.484, 0.402, -0.018), raio: h(0.015), giroRad: 0.25 },
			{ centro: ptEstudo(0.518, 0.602, -0.095), raio: h(0.012), giroRad: 0.25 },
		],
		ptEstudo(0.525, 0.652, -0.118),
		4,
		corId,
	);

	return mesclarGeometrias([geoPrincipal, geoGalhoEsq, geoGalhoMeio]);
}

/**
 * 2) COPA PRINCIPAL (Copa A — direita, alta):
 * Lasca larga (~2,4× mais larga que alta) e inclinada subindo da esquerda baixa (u=0,264)
 * até o pico em 3/4 da largura (u=0,802, v=1,000) com bico pontudo à direita (u=1,000, v=0,735).
 * Construída em 3 polígonos não alinhados escritos à mão:
 * - Crista (4 vértices)
 * - Linha mel/oliva (8 vértices, com língua de mel descendo na frente em u=0,648)
 * - Borda oliva recortada (8 vértices: entalhe fundo à esquerda, saliência no meio, dente à direita)
 * - Barriga verde-mata (7 vértices: altura varia > 4×, afina até sumir nas pontas e afunda no entalhe)
 */
function construirCopaA(corId: boolean, sabotagemAcento = false): THREE.BufferGeometry {
	// Índices nomeados para leitura e manutenção exatas:
	// Crista (0..3)
	const C0 = 0, C1 = 1, C2 = 2, C3 = 3;
	// Linha mel/oliva (4..11) — CCW visto de cima
	const M0 = 4, M1 = 5, M2 = 6, M3 = 7, M4 = 8, M5 = 9, M6 = 10, M7 = 11;
	// Borda oliva/mata (12..18) + dobra lateral direita O5a (19) — compartilha M0 na proa esquerda!
	const O1 = 12, O2 = 13, O3 = 14, O4 = 15, O5 = 16, O6 = 17, O7 = 18, O5a = 19;
	// Barriga verde-mata (20..26) — compartilha M0 e O5 nas extremidades (espessura varia > 5×!)
	const B1 = 20, B2 = 21, B3 = 22, B4 = 23, B5 = 24, B6 = 25, B7 = 26;

	// Profundidades escolhidas para formar uma lasca plana larga (~2,25–2,35× mais larga que alta em 3D)
	// e volume limpo em perfil/costas (sem bico traseiro saliente: M6/M7/O6/O7 fecham atrás da crista C2!)
	const verts: Vec3[] = [
		// Crista (4 vértices)
		ptEstudo(0.338, 0.916, -0.075), // 0: C0 ombro alto esquerdo (encontro do ocre com amarelo)
		ptEstudo(0.548, 0.985, -0.115), // 1: C1 crista centro-esquerda
		ptEstudo(0.802, 1.000, -0.125), // 2: C2 PICO MAIS ALTO a 3/4 da largura!
		ptEstudo(0.625, 0.935, -0.145), // 3: C3 crista traseira (fecha a cobertura atrás sem ponta de faca!)

		// Linha mel/oliva (8 vértices, não alinhados com a crista nem com a barriga)
		ptEstudo(0.264, 0.787, 0.048), // 4: M0 proa esquerda (sobrepõe pela frente a Copa B!)
		ptEstudo(0.334, 0.838, 0.072), // 5: M1 joelho esquerdo da faixa oliva
		ptEstudo(0.512, 0.838, 0.095), // 6: M2 ombro centro-esquerdo (aresta longa horizontal)
		ptEstudo(0.648, 0.786, 0.112), // 7: M3 PONTA DE MEL descendo na frente e cortando o oliva!
		ptEstudo(0.855, 0.876, 0.005), // 8: M4 crista frontal direita (abaixo de C2 em y!)
		ptEstudo(0.980, 0.888, -0.032), // 9: M5 quina superior direita (abaixo de C2 em y!)
		ptEstudo(0.815, 0.848, -0.135), // 10: M6 ombro traseiro direito (sustenta o volume atrás de C2!)
		ptEstudo(0.475, 0.830, -0.132), // 11: M7 ombro traseiro esquerdo

		// Borda inferior do oliva (7 vértices + quina O5a na borda direita)
		ptEstudo(0.432, 0.778, 0.092), // 12: O1 patamar alto antes do entalhe esquerdo (barriga grossa abaixo!)
		ptEstudo(0.486, 0.708, 0.108), // 13: O2 ENTALHE FUNDO À ESQUERDA!
		ptEstudo(0.732, 0.684, 0.112), // 14: O3 SALIÊNCIA LARGA NO MEIO!
		ptEstudo(0.922, 0.750, 0.056), // 15: O4 DENTE / SUBIDA À DIREITA!
		ptEstudo(1.000, 0.735, 0.014), // 16: O5 BICO PONTUDO À DIREITA!
		ptEstudo(0.790, 0.792, -0.108), // 17: O6 borda oliva traseira direita
		ptEstudo(0.465, 0.788, -0.105), // 18: O7 borda oliva traseira esquerda
		ptEstudo(0.962, 0.822, 0.012), // 19: O5a recorte na silhueta direita acima do bico

		// Barriga verde-mata (7 vértices: altura varia > 3,5× no miolo! Grossa no entalhe B1–B2, afina sob O4–O5!)
		ptEstudo(0.362, 0.722, 0.068), // 20: B1 queda funda sob O1
		ptEstudo(0.495, 0.654, 0.088), // 21: B2 FUNDO DO ENTALHE (faixa escura grossa!)
		ptEstudo(0.640, 0.642, 0.092), // 22: B3 fundo central (onde entra o galho principal)
		ptEstudo(0.788, 0.654, 0.084), // 23: B4 quina inferior direita da barriga
		ptEstudo(0.846, 0.704, 0.068), // 24: B5 sobe rente ao dente O4 (faixa escura afina forte aqui!)
		ptEstudo(0.680, 0.768, -0.068), // 25: B6 barriga traseira direita (mantém lasca fina ~2,3:1!)
		ptEstudo(0.470, 0.772, -0.068), // 26: B7 barriga traseira esquerda
	];

	const faces: FaceColorida[] = [
		// --- TOPO (6 planos grandes em diagonal atravessando a massa inteira!) ---
		{ tri: [M0, M1, C0], cor: 'melE' }, // flanco esquerdo escuro em mel queimado (#c1842b)
		{ tri: [M1, C1, C0], cor: 'melM' }, // faixa alta esquerda em mel médio (#dca833)
		{ tri: [M1, C2, C1], cor: 'acento' }, // plano longo diagonal solar no alto esquerdo (#FFE100 — contrasta com o mel!)
		{ tri: [M1, M2, C2], cor: 'melC' }, // grande plano frontal em mel claro (#eecb4e)
		{ tri: [M2, M3, C2], cor: 'melC' }, // língua de mel descendo até M3 (#eecb4e)
		{ tri: [M3, M4, C2], cor: 'acento' }, // plano grande solar em #FFE100 (sobe da língua até o pico!)
		{ tri: [M4, M5, C2], cor: 'melC' }, // dobra lateral direita em mel claro (#eecb4e, mantém #FFE100 <= 14%)
		// Costas da cobertura (para giro ±25°, perfil, costas e topo)
		{ tri: [M5, M6, C2], cor: 'melC' },
		{ tri: [M6, C3, C2], cor: 'melM' },
		{ tri: [M6, M7, C3], cor: 'melM' },
		{ tri: [M7, C0, C3], cor: 'melE' },
		{ tri: [M7, M0, C0], cor: 'melE' },
		{ tri: [C0, C1, C3], cor: 'melC' },
		{ tri: [C1, C2, C3], cor: 'melC' },

		// --- PAREDE OLIVA (5 planos grandes de tons quentes como estudo-b, borda de baixo recortada!) ---
		{ tri: [M0, O1, M2], cor: 'olivaC' }, // plano superior esquerdo iluminado (#bcbe63)
		{ tri: [M0, M2, M1], cor: 'olivaC' },
		{ tri: [O1, O2, M2], cor: 'olivaM' }, // dobra caindo no entalhe esquerdo (#8fa255)
		{ tri: [M2, O2, M3], cor: 'olivaC' }, // cunha clara sob o ombro esquerdo (#bcbe63)
		{ tri: [O2, O3, M3], cor: 'olivaC' }, // plano largo central sob a língua de mel (#bcbe63)
		{ tri: [M3, O3, M4], cor: 'olivaC' },
		{ tri: [O3, O4, M4], cor: 'olivaM' }, // plano à direita em oliva médio (#8fa255)
		{ tri: [M4, O4, O5a], cor: 'olivaM' }, // face lateral direita até o recorte
		{ tri: [M4, O5a, M5], cor: 'olivaM' },
		{ tri: [O4, O5, O5a], cor: 'olivaC' }, // bico direito iluminado em oliva claro
		// Costas da parede oliva
		{ tri: [O5, O6, O5a], cor: 'olivaE' },
		{ tri: [O5a, O6, M5], cor: 'olivaE' },
		{ tri: [M5, O6, M6], cor: 'olivaM' },
		{ tri: [O6, O7, M6], cor: 'olivaM' },
		{ tri: [M6, O7, M7], cor: 'olivaM' },
		{ tri: [O7, M0, M7], cor: 'olivaE' },

		// --- BARRIGA VERDE-MATA (não é anel: altura variável > 4×, some nas pontas, afunda no entalhe!) ---
		{ tri: [M0, B1, O1], cor: 'mataM' }, // afina até zero na proa esquerda M0
		{ tri: [O1, B1, B2], cor: 'mataE' }, // afunda grosso no entalhe esquerdo
		{ tri: [O1, B2, O2], cor: 'mataE' },
		{ tri: [O2, B2, B3], cor: 'mataE' }, // barriga funda central
		{ tri: [O2, B3, O3], cor: 'mataE' },
		{ tri: [O3, B3, B4], cor: 'mataE' },
		{ tri: [O3, B4, B5], cor: 'mataM' }, // sobe sob o dente direito
		{ tri: [O3, B5, O4], cor: 'mataM' },
		{ tri: [O4, B5, O5], cor: 'mataE' }, // afina até zero no bico direito O5!
		// Costas da barriga
		{ tri: [O5, B5, B6], cor: 'mataE' },
		{ tri: [O5, B6, O6], cor: 'mataE' },
		{ tri: [O6, B6, B7], cor: 'mataE' },
		{ tri: [O6, B7, O7], cor: 'mataE' },
		{ tri: [O7, B7, B1], cor: 'mataE' },
		{ tri: [O7, B1, M0], cor: 'mataE' },
		// Tampa inferior fechada (normal -Y)
		{ tri: [B1, B7, B2], cor: 'mataE' },
		{ tri: [B2, B7, B3], cor: 'mataE' },
		{ tri: [B3, B7, B6], cor: 'mataE' },
		{ tri: [B3, B6, B4], cor: 'mataE' },
		{ tri: [B4, B6, B5], cor: 'mataE' },
	];

	return criarMalhaPorPlanos(verts, faces, corId, sabotagemAcento);
}

/**
 * 3) COPA DA ESQUERDA (Copa B):
 * Mesma linguagem da principal, menor, um pouco mais baixa, encostada POR TRÁS da Copa A
 * (d negativo na sobreposição direita para 0 interpenetração!) e com DEGRAU NA FRENTE.
 */
function construirCopaB(corId: boolean, deltaYFrac = 0, sabotagemAcento = false): THREE.BufferGeometry {
	const BC0 = 0, BC1 = 1, BC2 = 2; // Crista (3 vértices)
	const BM0 = 3, BM1 = 4, BM2 = 5, BM3 = 6, BM4 = 7, BM5 = 8; // Linha mel/oliva (6 vértices)
	const BO1 = 9, BO2 = 10, BO3 = 11, BO4 = 12, BO5 = 13; // Borda oliva com DEGRAU frontal (compartilha BM0 e BM4!)
	const BB1 = 14, BB2 = 15, BB3 = 16, BB4 = 17, BB5 = 18; // Barriga verde-mata

	const dv = deltaYFrac / (H_EST / H);
	const p = (u: number, v: number, d: number): Vec3 => ptEstudo(u, v + dv, d);

	const verts: Vec3[] = [
		// Crista (3 vértices não alinhados com o contorno)
		p(0.052, 0.768, -0.048), // 0: BC0 ombro alto esquerdo
		p(0.194, 0.831, -0.072), // 1: BC1 PICO da Copa B
		p(0.305, 0.818, -0.105), // 2: BC2 crista traseira-direita (recuada atrás de Copa A!)

		// Linha mel/oliva (6 vértices em CCW visto de cima)
		p(0.000, 0.656, -0.015), // 3: BM0 ponta esquerda extrema (u = 0!)
		p(0.132, 0.738, 0.024), // 4: BM1 ombro frontal esquerdo
		p(0.296, 0.675, 0.012), // 5: BM2 mergulho do mel no centro-frente
		p(0.440, 0.684, -0.045), // 6: BM3 ombro direito sob a Copa A (recuado em d!)
		p(0.486, 0.638, -0.068), // 7: BM4 bico direito da Copa B
		p(0.165, 0.708, -0.155), // 8: BM5 ombro traseiro

		// Borda inferior do oliva com DEGRAU na frente (compartilha BM0 à esquerda e BM4 à direita)
		p(0.112, 0.655, 0.022), // 9: BO1 patamar horizontal do degrau
		p(0.146, 0.608, 0.028), // 10: BO2 QUEDA DO DEGRAU NA FRENTE!
		p(0.222, 0.618, 0.022), // 11: BO3 quina frontal inferior do oliva
		p(0.370, 0.630, -0.032), // 12: BO4 transição para o bico direito
		p(0.180, 0.636, -0.145), // 13: BO5 borda oliva traseira

		// Barriga verde-mata (5 vértices, espessa no degrau, afina nas pontas BM0 e BM4)
		p(0.098, 0.616, -0.012), // 14: BB1 quina esquerda da barriga
		p(0.146, 0.573, -0.012), // 15: BB2 fundo do degrau!
		p(0.312, 0.560, -0.036), // 16: BB3 ponto mais baixo (onde entra o galho esquerdo)
		p(0.415, 0.598, -0.062), // 17: BB4 subida para o bico direito
		p(0.215, 0.592, -0.125), // 18: BB5 barriga traseira
	];

	const faces: FaceColorida[] = [
		// --- TOPO (mel + toque solar #FFE100 + ocre na quina esquerda) ---
		{ tri: [BM0, BM1, BC0], cor: 'melE' }, // flanco esquerdo em mel escuro (#c1842b)
		{ tri: [BM1, BC1, BC0], cor: 'melC' }, // plano alto esquerdo em mel claro (#eecb4e)
		{ tri: [BM1, BM2, BC1], cor: 'melC' }, // plano frontal em mel claro descendo ao centro
		{ tri: [BM2, BM3, BC1], cor: 'melC' },
		{ tri: [BC1, BM3, BC2], cor: 'acento' }, // crista solar em #FFE100!
		{ tri: [BM3, BM4, BC2], cor: 'melM' }, // lateral direita recuada sob Copa A
		// Costas do topo
		{ tri: [BM4, BM5, BC2], cor: 'melM' },
		{ tri: [BC2, BM5, BC1], cor: 'melC' },
		{ tri: [BC1, BM5, BC0], cor: 'melM' },
		{ tri: [BC0, BM5, BM0], cor: 'melE' },

		// --- PAREDE OLIVA COM DEGRAU NA FRENTE ---
		{ tri: [BM0, BO1, BM1], cor: 'olivaM' }, // lateral esquerda em oliva médio
		{ tri: [BM1, BO1, BO2], cor: 'olivaM' }, // degrau frontal esquerdo
		{ tri: [BM1, BO2, BO3], cor: 'olivaC' }, // plano central-esquerdo oliva claro (#bcbe63)
		{ tri: [BM1, BO3, BM2], cor: 'olivaC' }, // plano claro frontal (#bcbe63)
		{ tri: [BM2, BO3, BO4], cor: 'olivaC' }, // plano centro-direito iluminado
		{ tri: [BM2, BO4, BM3], cor: 'olivaM' },
		{ tri: [BM3, BO4, BM4], cor: 'olivaM' }, // bico direito em oliva médio
		// Costas do oliva
		{ tri: [BM4, BO5, BM5], cor: 'olivaE' },
		{ tri: [BM5, BO5, BM0], cor: 'olivaE' },

		// --- BARRIGA VERDE-MATA (afina em BM0 e BM4, grossa no degrau BB1-BB2-BB3) ---
		{ tri: [BM0, BB1, BO1], cor: 'mataM' },
		{ tri: [BO1, BB1, BB2], cor: 'mataE' },
		{ tri: [BO1, BB2, BO2], cor: 'mataE' },
		{ tri: [BO2, BB2, BB3], cor: 'mataE' },
		{ tri: [BO2, BB3, BO3], cor: 'mataE' },
		{ tri: [BO3, BB3, BO4], cor: 'mataM' },
		{ tri: [BO4, BB3, BB4], cor: 'mataE' },
		{ tri: [BO4, BB4, BM4], cor: 'mataE' },
		// Costas da barriga
		{ tri: [BM4, BB4, BB5], cor: 'mataE' },
		{ tri: [BM4, BB5, BO5], cor: 'mataE' },
		{ tri: [BO5, BB5, BB1], cor: 'mataE' },
		{ tri: [BO5, BB1, BM0], cor: 'mataE' },
		// Tampa inferior fechada (normal -Y)
		{ tri: [BB1, BB5, BB2], cor: 'mataE' },
		{ tri: [BB2, BB5, BB3], cor: 'mataE' },
		{ tri: [BB3, BB5, BB4], cor: 'mataE' },
	];

	return criarMalhaPorPlanos(verts, faces, corId, sabotagemAcento);
}

/**
 * 4) TERCEIRA COPA (Copa C — pequena, atrás e entre A e B, quase só oliva):
 * Recuada em profundidade (d ≈ -0,13..-0,23) para 0 colisão com Copa A e Copa B,
 * aparecendo em oliva + verde-mata no vão entre o galho esquerdo e o direito.
 */
function construirCopaC(corId: boolean): THREE.BufferGeometry {
	const verts: Vec3[] = [
		// Topo recuado (mais aninhado sob A e B para boa leitura em perfil/costas!)
		ptEstudo(0.410, 0.675, -0.115), // 0: TC0
		ptEstudo(0.545, 0.665, -0.105), // 1: TC1
		ptEstudo(0.480, 0.658, -0.165), // 2: TC2

		// Cintura oliva (6 vértices em CCW visto de cima — face frontal oliva mais baixa e limpa, como estudo-b!)
		ptEstudo(0.315, 0.566, -0.105), // 3: MC0 esq
		ptEstudo(0.425, 0.556, -0.078), // 4: MC1 frente-centro (estende oliva até perto da borda!)
		ptEstudo(0.584, 0.592, -0.095), // 5: MC2 bico direito (aparece à direita do galho fino!)
		ptEstudo(0.568, 0.648, -0.110), // 6: MC3 ombro alto direito
		ptEstudo(0.495, 0.618, -0.175), // 7: MC4 costas-dir
		ptEstudo(0.365, 0.612, -0.165), // 8: MC5 costas-esq

		// Barriga verde-mata (4 vértices)
		ptEstudo(0.335, 0.550, -0.110), // 9: BC0
		ptEstudo(0.435, 0.525, -0.098), // 10: BC1 fundo visível entre galhos!
		ptEstudo(0.545, 0.566, -0.110), // 11: BC2
		ptEstudo(0.450, 0.560, -0.160), // 12: BC3 costas-baixo
	];

	const faces: FaceColorida[] = [
		// Topo (quase só oliva claro/médio, como no estudo-b!)
		{ tri: [0, 1, 2], cor: 'olivaC' },
		{ tri: [3, 4, 0], cor: 'olivaC' },
		{ tri: [4, 5, 1], cor: 'olivaC' },
		{ tri: [4, 1, 0], cor: 'olivaC' },
		{ tri: [5, 6, 1], cor: 'olivaM' },
		{ tri: [6, 7, 1], cor: 'olivaM' },
		{ tri: [1, 7, 2], cor: 'olivaM' },
		{ tri: [7, 8, 2], cor: 'olivaE' },
		{ tri: [8, 0, 2], cor: 'olivaE' },
		{ tri: [8, 3, 0], cor: 'olivaE' },

		// Barriga verde-mata
		{ tri: [3, 9, 4], cor: 'mataM' },
		{ tri: [4, 9, 10], cor: 'mataE' },
		{ tri: [4, 10, 5], cor: 'mataE' },
		{ tri: [5, 10, 11], cor: 'mataE' },
		{ tri: [5, 11, 6], cor: 'mataM' },
		{ tri: [6, 11, 7], cor: 'mataE' },
		{ tri: [7, 11, 12], cor: 'mataE' },
		{ tri: [7, 12, 8], cor: 'mataE' },
		{ tri: [8, 12, 9], cor: 'mataE' },
		{ tri: [8, 9, 3], cor: 'mataE' },

		// Tampa inferior (normal -Y)
		{ tri: [9, 12, 10], cor: 'mataE' },
		{ tri: [10, 12, 11], cor: 'mataE' },
	];

	return criarMalhaPorPlanos(verts, faces, corId);
}

interface GeometriasIpeBrutas {
	tronco: THREE.BufferGeometry;
	copaA: THREE.BufferGeometry;
	copaB: THREE.BufferGeometry;
	copaC: THREE.BufferGeometry;
}

export interface OpcoesConstrucaoInterna {
	modoCor: ModoCor;
	sabotagemCopaFlutuando?: boolean;
	sabotagemAcentoMetade?: boolean;
}

function construirPartesNormalizadas(opcoes: OpcoesConstrucaoInterna): GeometriasIpeBrutas {
	const corId = opcoes.modoCor === 'id';
	const deltaSabB = opcoes.sabotagemCopaFlutuando ? 0.14 : 0;

	const geoTronco = construirTronco(corId);
	const geoCopaA = construirCopaA(corId, opcoes.sabotagemAcentoMetade);
	const geoCopaB = construirCopaB(corId, deltaSabB, opcoes.sabotagemAcentoMetade);
	const geoCopaC = construirCopaC(corId);

	// Normalização UNIFORME (preserva 100% a proporção e silhueta do estudo-b!):
	// Base em y = 0, altura exata = 58% H, deslocamento leve +X para manter folga >= 2% H do vidro esquerdo.
	const boxConj = new THREE.Box3();
	const vTmp = new THREE.Vector3();
	const incluirNaBox = (g: THREE.BufferGeometry) => {
		const p = g.attributes.position;
		for (let i = 0; i < p.count; i++) {
			vTmp.fromBufferAttribute(p, i);
			boxConj.expandByPoint(vTmp);
		}
	};
	incluirNaBox(geoTronco);
	incluirNaBox(geoCopaA);
	if (!opcoes.sabotagemCopaFlutuando) incluirNaBox(geoCopaB);
	incluirNaBox(geoCopaC);

	const altAtual = boxConj.max.y - boxConj.min.y;
	const escala = ARVORE.alturaTotal / altAtual;
	const deslocY = -boxConj.min.y * escala;

	// Mantém o tronco centrado no bolsão livre da Vitrine (x=-0,34 H, z=-0,13 H),
	// preservando folga >= 2% H do vidro esquerdo (-0,55 H) e fundo (-0,425 H) e 0 colisão com arbustos/pedras
	const minXEscalado = boxConj.min.x * escala;
	const minZEscalado = boxConj.min.z * escala;
	const deslocX = minXEscalado < -h(0.168) ? -h(0.168) - minXEscalado : 0;
	const deslocZ = minZEscalado < -h(0.258) ? -h(0.258) - minZEscalado : 0;

	const normalizar = (g: THREE.BufferGeometry) => {
		transformarGeometria(g, {
			pos: [deslocX, deslocY, deslocZ],
			escala: [escala, escala, escala],
		});
		unificarCoresCoplanares(g);
		return g;
	};

	return {
		tronco: normalizar(geoTronco),
		copaA: normalizar(geoCopaA),
		copaB: normalizar(geoCopaB),
		copaC: normalizar(geoCopaC),
	};
}

function criarMeshNatureza(geo: THREE.BufferGeometry, modoCor: ModoCor, nome: string): THREE.Mesh {
	const mat = criarMaterialNatureza({
		modoCor,
		vertexColors: true,
	});
	const mesh = new THREE.Mesh(geo, mat);
	mesh.name = nome;
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}

/**
 * Ipê-amarelo final (A4 rodada 2 — esculpido vértice a vértice a partir do estudo-b.png):
 * - 5 raízes de 2 segmentos assentadas em y = 0 + tronco esguio (~1/9 da copa) torcido com planos claro × escuro
 * - Bifurcação em V aberto com vão de céu e 3 galhos afundados nas 3 copas
 * - Copa principal em lasca inclinada (~2,4× mais larga que alta) com 3 polígonos não alinhados e barriga variável
 * - Copa esquerda menor recuada atrás da principal com degrau frontal + 3ª copa pequena em oliva atrás
 * Altura = 58% H; largura <= 48% H; 1 chamada de desenho; <= 420 triângulos.
 */
export function criarArvore(opcoes: OpcoesArvore): THREE.Object3D {
	const partes = construirPartesNormalizadas({ modoCor: opcoes.modoCor });
	const geoUnida = mesclarGeometrias([partes.tronco, partes.copaA, partes.copaB, partes.copaC]);
	return criarMeshNatureza(geoUnida, opcoes.modoCor, 'arvore-ipe');
}

/** Contrato da seção 4 do guia low-poly para a árvore inteira. */
export function criarPeca(_semente: string = semente): THREE.Object3D {
	return criarArvore({ modoCor: 'v0' });
}

/** Construtor de inspeção/sabotagem das 4 partes separadas (usado pelo gate A4). */
export function criarPartesIpe(opcoes: OpcoesConstrucaoInterna = { modoCor: 'v0' }): {
	tronco: THREE.Mesh;
	copaA: THREE.Mesh;
	copaB: THREE.Mesh;
	copaC: THREE.Mesh;
} {
	const partes = construirPartesNormalizadas(opcoes);
	return {
		tronco: criarMeshNatureza(partes.tronco, opcoes.modoCor, 'arvore-ipe-tronco'),
		copaA: criarMeshNatureza(partes.copaA, opcoes.modoCor, 'arvore-ipe-copa-a'),
		copaB: criarMeshNatureza(partes.copaB, opcoes.modoCor, 'arvore-ipe-copa-b'),
		copaC: criarMeshNatureza(partes.copaC, opcoes.modoCor, 'arvore-ipe-copa-c'),
	};
}

export function criarPecaTronco(_semente: string = fichaTronco.id): THREE.Object3D {
	return criarPartesIpe({ modoCor: 'v0' }).tronco;
}

export function criarPecaCopaG(_semente: string = fichaCopaG.id): THREE.Object3D {
	return criarPartesIpe({ modoCor: 'v0' }).copaA;
}

export function criarPecaCopaPB(_semente: string = fichaCopaPB.id): THREE.Object3D {
	return criarPartesIpe({ modoCor: 'v0' }).copaB;
}

export function criarPecaCopaPC(_semente: string = fichaCopaPC.id): THREE.Object3D {
	return criarPartesIpe({ modoCor: 'v0' }).copaC;
}

export const partesGate = [
	{ chave: 'tronco', ficha: fichaTronco, paleta, semente: fichaTronco.id, criarPeca: criarPecaTronco },
	{ chave: 'copa-g', ficha: fichaCopaG, paleta, semente: fichaCopaG.id, criarPeca: criarPecaCopaG },
	{ chave: 'copa-p-b', ficha: fichaCopaPB, paleta, semente: fichaCopaPB.id, criarPeca: criarPecaCopaPB },
	{ chave: 'copa-p-c', ficha: fichaCopaPC, paleta, semente: fichaCopaPC.id, criarPeca: criarPecaCopaPC },
] as const;
