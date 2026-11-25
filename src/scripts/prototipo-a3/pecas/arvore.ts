import * as THREE from 'three';
import { ARVORE, ARVORE_POS_FRAC, H, VITRINE, h } from '../medidas';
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
	readonly excecoesGeometria?: readonly string[];
	readonly familiasCor?: readonly string[];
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

/**
 * Azimute local de frente do estudo (graus): girado dentro da peça para que a câmera
 * de aproximação (az local ~11,5°) e perto (~13,6°) da Vitrine vejam exatamente o estudo-b.png.
 */
export const AZIMUTE_ESTUDO_GRAUS = 12.2;

/** Ficha da árvore inteira (registrada no estado.md; no gate rodam as partes com tipos oficiais). */
export const ficha: FichaPeca = {
	id: 'tracefarm/arvore-ipe',
	nome: 'Ipê-amarelo',
	tipo: 'arvore',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'ipê = tronco torcido em V modelado com 5 raízes baixas separadas + 3 lascas assimétricas voltadas ao visitante',
	decisaoManual:
		'Girar a escultura dentro da peça para o azimute da aproximação/perto da Vitrine (~12,2°), modelar tronco + 5 raízes baixas separadas + forquilha em V numa única malha fechada com 3 planos torcidos claro/médio/escuro e 3º galho entrando por baixo da copa C sem ponta visível, ajustar a barriga para verde-mata legível (#466f49), trazer a crista para fora da sombra do Passaporte e quebrar as costas da copa principal em 4 planos desencontrados.',
	excecoesGeometria: ['organico-esculpido'],
	familiasCor: ['terra-corte', 'passaporte-mata', 'mel-madeira', 'folhagem-oliva'],
};

export const fichaTronco: FichaPeca = {
	id: 'tracefarm/arvore-ipe/tronco',
	nome: 'Ipê-amarelo — tronco e galhos',
	tipo: 'tronco',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'tronco = 5 raízes baixas dobradas separadas + fuste hexagonal torcido em 3 planos + forquilha em V modelada em malha única',
	decisaoManual:
		'Malha única fechada para fuste hexagonal torcido, 5 braços separados de raiz com dobra baixa e chão visível entre eles, e forquilha em V modelada sem degrau (plano claro sobe contínuo do pé ao galho direito); 3º galho fino embutido atrás da forquilha entrando estritamente por baixo da copa C.',
};

export const fichaCopaG: FichaPeca = {
	id: 'tracefarm/arvore-ipe/copa-g',
	nome: 'Ipê-amarelo — copa principal (A)',
	tipo: 'copa-g',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'copa principal = lasca larga (~2,3:1) voltada ao visitante com crista avançada fora da sombra e costas quebradas em 4 planos',
	decisaoManual:
		'Três polígonos não alinhados escritos à mão voltados à aproximação da Vitrine: crista avançada para sair da sombra do Passaporte, língua frontal de mel, parede oliva recortada, barriga em verde-mata legível (#466f49) de altura variável e face traseira quebrada em 4 planos desencontrados para perfil e giro ±25°.',
};

export const fichaCopaPB: FichaPeca = {
	id: 'tracefarm/arvore-ipe/copa-p-b',
	nome: 'Ipê-amarelo — copa menor esquerda (B)',
	tipo: 'copa-p',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'copa esquerda = lasca menor recuada atrás da principal com degrau frontal e encosto firme na Vitrine',
	decisaoManual:
		'Polígonos não alinhados em papel dobrado com bico esquerdo, degrau frontal marcando o corte oliva/mata em verde-mata legível (#466f49) e recuo compacto atrás da copa principal para encostar sem fresta na aproximação e no perto.',
};

export const fichaCopaPC: FichaPeca = {
	id: 'tracefarm/arvore-ipe/copa-p-c',
	nome: 'Ipê-amarelo — copa menor traseira (C)',
	tipo: 'copa-p',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'copa traseira = massa pequena em oliva recuada entre os galhos envolvendo o 3º galho por baixo',
	decisaoManual:
		'Lasca pequena em planos largos de oliva e barriga em verde-mata legível posicionada entre as copas A e B com volume fechado envolvendo a ponta do 3º galho por baixo sem deixá-lo aparecer em nenhum azimute de -30° a 50°.',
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

// Base ortonormal voltada para a aproximação/perto da Vitrine (az local 12,2°, el 18,2°)
const DEG = Math.PI / 180;
const AZ_EST = AZIMUTE_ESTUDO_GRAUS * DEG;
const EL_EST = 18.2 * DEG;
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

// Escala do espaço de escultura do estudo (razão W/H fiel ao estudo-b.png = 0,8414)
const H_EST = h(0.565);
const W_EST = H_EST * 0.84;
const U0_EST = 0.50;
const V0_EST = 0.50;
const V_CHAO_ANCORA = 0.022;
const DIST_CAM_EST = h(1.65);
const TAN_EL_EST = Math.tan(EL_EST);
const SY_CHAO_ANCORA = (V_CHAO_ANCORA - V0_EST) * H_EST;
const DBASE_CHAO_ANCORA = (SY_CHAO_ANCORA * TAN_EL_EST) / (1 + (SY_CHAO_ANCORA * TAN_EL_EST) / DIST_CAM_EST);
const F_CHAO_ANCORA = (DIST_CAM_EST - DBASE_CHAO_ANCORA) / DIST_CAM_EST;
const Y_CENTRO_EST = -(SY_CHAO_ANCORA * F_CHAO_ANCORA * EIXO_U[1] + DBASE_CHAO_ANCORA * DIR_CAM[1]);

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

interface FaceColorida {
	readonly tri: readonly [number, number, number];
	readonly cor: CorChave;
}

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
 * Unifica a cor de triângulos vizinhos quase coplanares (< 3,8°), impedindo divisão de cor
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

/** Constrói anel hexagonal (6 vértices em CCW visto de +Y) em torno de um centro no espaço do estudo, com giro de torção. */
function anelHexagonalEstudo(
	uCentro: number,
	vCentro: number,
	dCentro: number,
	rxU: number,
	rzD: number,
	giroGraus: number,
	inclinacaoV = 0,
): Vec3[] {
	// 6 ângulos em CCW visto de +Y (0=esq, 1=frente-esq, 2=frente-dir, 3=dir, 4=trás-dir, 5=trás-esq)
	const baseAngs = [185, 240, 298, 5, 62, 122];
	const out: Vec3[] = [];
	for (let i = 0; i < 6; i++) {
		const a = (baseAngs[i] + giroGraus) * DEG;
		const du = Math.cos(a) * rxU;
		const dd = -Math.sin(a) * rzD;
		const dv = du * inclinacaoV;
		out.push(ptEstudo(uCentro + du, vCentro + dv, dCentro + dd));
	}
	return out;
}

/** Constrói anel de 4 vértices em CCW visto de +Y para galho contínuo da forquilha em V. */
function anelGalho4(
	uCentro: number,
	vCentro: number,
	dCentro: number,
	rxU: number,
	rzD: number,
	giroGraus: number,
	inclinacaoV = 0,
): Vec3[] {
	// 0=esq-frente, 1=dir-frente, 2=dir-trás, 3=esq-trás (CCW visto de +Y)
	const baseAngs = [225, 315, 45, 135];
	const out: Vec3[] = [];
	for (let i = 0; i < 4; i++) {
		const a = (baseAngs[i] + giroGraus) * DEG;
		const du = Math.cos(a) * rxU;
		const dd = -Math.sin(a) * rzD;
		out.push(ptEstudo(uCentro + du, vCentro + du * inclinacaoV, dCentro + dd));
	}
	return out;
}

/**
 * Constrói o 3º galho fino (4 lados, fechado) saindo de dentro das costas do galho direito
 * e entrando estritamente por baixo da Copa C (sem ponta visível em nenhum azimute de -30° a 50°).
 */
function criarGalhoMeio(corId: boolean): THREE.BufferGeometry {
	const secoes: readonly { u: number; v: number; d: number; rx: number; rz: number; giro: number }[] = [
		// Base enterrada dentro do dorso do galho direito logo acima da forquilha
		{ u: 0.506, v: 0.452, d: -0.022, rx: 0.024, rz: 0.011, giro: 12 },
		// Trecho visível subindo fino no vão entre galho esquerdo e direito
		{ u: 0.514, v: 0.548, d: -0.056, rx: 0.022, rz: 0.010, giro: 18 },
		// Entrada estritamente por baixo da barriga da Copa C (bem atrás da face frontal de C!)
		{ u: 0.522, v: 0.602, d: -0.082, rx: 0.018, rz: 0.009, giro: 22 },
	];
	// Ponta fechada no miolo geométrico interno da Copa C
	const ponta: Vec3 = ptEstudo(0.518, 0.638, -0.094);

	const verts: Vec3[] = [];
	for (const s of secoes) {
		verts.push(...anelGalho4(s.u, s.v, s.d, s.rx, s.rz, s.giro));
	}
	const idxPonta = verts.length;
	verts.push(ponta);

	const faces: FaceColorida[] = [];
	// Tampa inferior enterrada no nó (normal para baixo)
	faces.push({ tri: [0, 2, 1], cor: 'terraE' });
	faces.push({ tri: [0, 3, 2], cor: 'terraE' });

	// Laterais em planos longos (frente-esq médio/claro, direita e costas escuros)
	const coresLado: readonly CorChave[] = ['terraM', 'terraE', 'terraE', 'terraM'];
	for (let s = 0; s < secoes.length - 1; s++) {
		const bA = s * 4;
		const bB = (s + 1) * 4;
		for (let i = 0; i < 4; i++) {
			const j = (i + 1) % 4;
			const cor = coresLado[i];
			faces.push({ tri: [bA + i, bA + j, bB + j], cor });
			faces.push({ tri: [bA + i, bB + j, bB + i], cor });
		}
	}

	// Ponta fechada dentro da Copa C
	const bTop = (secoes.length - 1) * 4;
	for (let i = 0; i < 4; i++) {
		const j = (i + 1) % 4;
		faces.push({ tri: [bTop + i, bTop + j, idxPonta], cor: 'terraE' });
	}

	return criarMalhaPorPlanos(verts, faces, corId);
}

/**
 * 1) TRONCO ESGUIO TORCIDO + 5 RAÍZES BAIXAS SEPARADAS + FORQUILHA EM V MODELADA NUMA MALHA SÓ
 * - Base com 5 braços separados de raiz (2 segmentos com dobra baixa e terra visível entre eles — zero saia!)
 * - Fuste hexagonal torcido (~1/9 da largura da copa na cintura) com 3 planos longos alternados
 *   médio / claro / escuro girando do pé à forquilha; o plano claro sobe contínuo até o galho direito
 * - Forquilha em V modelada em topologia manifold única (sem ripa espetada e sem degrau!)
 * - 3º galho fino embutido nas costas da forquilha entrando por baixo da Copa C
 */
function construirTronco(corId: boolean): THREE.BufferGeometry {
	const verts: Vec3[] = [];
	const faces: FaceColorida[] = [];

	// --- BASE DO TRONCO (anel de 10 vértices no chão y=0 e anel de 10 vértices no colar y=0,058 H) ---
	// Os 5 pares pares (0-1, 2-3, 4-5, 6-7, 8-9) são as 5 bocas das raízes;
	// os 5 intervalos ímpares (1-2, 3-4, 5-6, 7-8, 9-0) são vales estreitos encostados no fuste,
	// deixando o chão aberto entre cada par de raízes!
	const centroBase = ptChao(0.412, 0.044);
	const baseXZ = (angDeg: number, rX: number, rZ: number): [number, number] => {
		const a = angDeg * DEG;
		const dxR = Math.cos(a) * rX;
		const dzD = -Math.sin(a) * rZ;
		return [
			centroBase[0] + dxR * EIXO_R[0] + dzD * DIR_CAM[0],
			centroBase[2] + dxR * EIXO_R[2] + dzD * DIR_CAM[2],
		];
	};

	// 5 raízes em CCW visto de +Y:
	// R0: esquerda longa (u≈0,225), R1: frente-esquerda baixa (u≈0,358), R2: direita longa (u≈0,602),
	// R3: trás-direita curta, R4: trás-esquerda curta
	const angsBocas: readonly [number, number][] = [
		[156, 198], // R0 esquerda
		[224, 272], // R1 frente-esquerda
		[314, 356], // R2 direita
		[22, 60], // R3 trás-direita
		[92, 128], // R4 trás-esquerda
	];

	const idxB: number[] = []; // 0..9: base no chão y=0
	const idxT: number[] = []; // 10..19: topo das bocas das raízes (y = 0,044..0,054 H)
	const rCoreBotX = h(0.045);
	const rCoreBotZ = h(0.039);
	const rCoreTopX = h(0.043);
	const rCoreTopZ = h(0.037);

	for (let r = 0; r < 5; r++) {
		const [a0, a1] = angsBocas[r];
		const [x0b, z0b] = baseXZ(a0, rCoreBotX, rCoreBotZ);
		const [x1b, z1b] = baseXZ(a1, rCoreBotX, rCoreBotZ);
		idxB.push(verts.length);
		verts.push([x0b, 0, z0b]);
		idxB.push(verts.length);
		verts.push([x1b, 0, z1b]);
	}
	for (let r = 0; r < 5; r++) {
		const [a0, a1] = angsBocas[r];
		const [x0t, z0t] = baseXZ(a0, rCoreTopX, rCoreTopZ);
		const [x1t, z1t] = baseXZ(a1, rCoreTopX, rCoreTopZ);
		const yTop = r === 1 ? h(0.052) : h(0.044);
		idxT.push(verts.length);
		verts.push([x0t, yTop, z0t]);
		idxT.push(verts.length);
		verts.push([x1t, yTop, z1t]);
	}

	// Tampa inferior do núcleo central do tronco (y = 0, normal -Y)
	for (let i = 1; i < 9; i++) {
		faces.push({ tri: [idxB[0], idxB[i + 1], idxB[i]], cor: 'terraE' });
	}

	// 5 paredes estreitas de vale entre raízes (vão direto do colar até o chão y=0, abrindo vão limpo!)
	const coresVale: readonly CorChave[] = ['terraM', 'terraE', 'terraE', 'terraE', 'terraM'];
	for (let r = 0; r < 5; r++) {
		const i0 = r * 2 + 1;
		const i1 = (r * 2 + 2) % 10;
		const cor = coresVale[r];
		faces.push({ tri: [idxB[i0], idxB[i1], idxT[i1]], cor });
		faces.push({ tri: [idxB[i0], idxT[i1], idxT[i0]], cor });
	}

	// --- EXTRUSÃO DOS 5 BRAÇOS SEPARADOS DE RAIZ (2 segmentos com dobra baixa e sola plana em y=0!) ---
	interface DefRaiz {
		joelhoEsq: Vec3;
		joelhoDir: Vec3;
		joelhoTopoEsq: Vec3;
		joelhoTopoDir: Vec3;
		pontaEsq: Vec3;
		pontaDir: Vec3;
		pontaTopoEsq: Vec3;
		pontaTopoDir: Vec3;
		corTopo: CorChave;
		corEsq: CorChave;
		corDir: CorChave;
		corPonta: CorChave;
	}

	const fazerRaiz = (
		uJ: number,
		vJ: number,
		yJFrac: number,
		largJFrac: number,
		uP: number,
		vP: number,
		yPFrac: number,
		largPFrac: number,
		dirPerpAngDeg: number,
		cores: { topo: CorChave; esq: CorChave; dir: CorChave; ponta: CorChave },
		yBasePontaFrac = 0,
	): DefRaiz => {
		const cJ = ptChao(uJ, vJ);
		const cP = ptChao(uP, vP);
		const ang = dirPerpAngDeg * DEG;
		const px = Math.cos(ang) * EIXO_R[0] - Math.sin(ang) * DIR_CAM[0];
		const pz = Math.cos(ang) * EIXO_R[2] - Math.sin(ang) * DIR_CAM[2];
		const hlJ = h(largJFrac * 0.5);
		const hlP = h(largPFrac * 0.5);
		const yJ = h(yJFrac);
		const yP = h(yPFrac);
		const yB = h(yBasePontaFrac);
		return {
			joelhoEsq: [cJ[0] - px * hlJ, yB * 0.5, cJ[2] - pz * hlJ],
			joelhoDir: [cJ[0] + px * hlJ, yB * 0.5, cJ[2] + pz * hlJ],
			joelhoTopoEsq: [cJ[0] - px * hlJ * 0.72, yJ, cJ[2] - pz * hlJ * 0.72],
			joelhoTopoDir: [cJ[0] + px * hlJ * 0.72, yJ, cJ[2] + pz * hlJ * 0.72],
			pontaEsq: [cP[0] - px * hlP, yB, cP[2] - pz * hlP],
			pontaDir: [cP[0] + px * hlP, yB, cP[2] + pz * hlP],
			pontaTopoEsq: [cP[0] - px * hlP * 0.65, yP, cP[2] - pz * hlP * 0.65],
			pontaTopoDir: [cP[0] + px * hlP * 0.65, yP, cP[2] + pz * hlP * 0.65],
			corTopo: cores.topo,
			corEsq: cores.esq,
			corDir: cores.dir,
			corPonta: cores.ponta,
		};
	};

	// Ângulos perpendiculares orientados de modo que (esq -> dir) acompanhe o sentido CCW (a0 -> a1) da boca!
	// Joelhos estritamente fora do colar central (0 sola invertida!) e folga mínima 0,0008 H sob arbustos (0 z-fighting!).
	const raizes: DefRaiz[] = [
		// R0: braço esquerdo longo e baixo (u=0,225 como no estudo-b; entra livre sob arbusto-10!)
		fazerRaiz(0.285, 0.036, 0.019, 0.024, 0.224, 0.026, 0.008, 0.015, 267, {
			topo: 'terraM',
			esq: 'terraE',
			dir: 'terraM',
			ponta: 'terraE',
		}, 0.0008),
		// R1: braço frontal-esquerdo marcante com plano claro subindo do pé até o fuste (toca y=0 e v=0,000!)
		fazerRaiz(0.386, 0.014, 0.028, 0.036, 0.362, 0.002, 0.009, 0.026, 338, {
			topo: 'terraC',
			esq: 'terraM',
			dir: 'terraE',
			ponta: 'terraM',
		}, 0),
		// R2: braço direito longo e baixo (u=0,606 como no estudo-b; passa atrás da pedra-apoio-3 sem tocar!)
		fazerRaiz(0.518, 0.030, 0.020, 0.025, 0.606, 0.016, 0.008, 0.017, 65, {
			topo: 'terraM',
			esq: 'terraE',
			dir: 'terraE',
			ponta: 'terraE',
		}, 0.0008),
		// R3: apoio traseiro-direito (estritamente fora do núcleo central, dobra limpa vista em perfil e costas)
		fazerRaiz(0.492, 0.072, 0.020, 0.024, 0.528, 0.084, 0.008, 0.015, 131, {
			topo: 'terraE',
			esq: 'terraE',
			dir: 'terraE',
			ponta: 'terraE',
		}, 0.0008),
		// R4: apoio traseiro-esquerdo (estritamente fora do núcleo central)
		fazerRaiz(0.332, 0.072, 0.020, 0.024, 0.298, 0.084, 0.008, 0.015, 200, {
			topo: 'terraM',
			esq: 'terraE',
			dir: 'terraM',
			ponta: 'terraE',
		}, 0.0008),
	];

	for (let r = 0; r < 5; r++) {
		const rz = raizes[r];
		const b0 = idxB[r * 2];
		const b1 = idxB[r * 2 + 1];
		const t0 = idxT[r * 2];
		const t1 = idxT[r * 2 + 1];

		const jb0 = verts.length;
		verts.push(rz.joelhoEsq, rz.joelhoDir, rz.joelhoTopoDir, rz.joelhoTopoEsq);
		const jb1 = jb0 + 1;
		const jt1 = jb0 + 2;
		const jt0 = jb0 + 3;

		const pb0 = verts.length;
		verts.push(rz.pontaEsq, rz.pontaDir, rz.pontaTopoDir, rz.pontaTopoEsq);
		const pb1 = pb0 + 1;
		const pt1 = pb0 + 2;
		const pt0 = pb0 + 3;

		// Segmento 1 (boca do fuste -> joelho): 4 faces (topo, esq, dir, sola y=0) com winding estritamente para fora!
		faces.push({ tri: [t0, jt1, t1], cor: rz.corTopo }, { tri: [t0, jt0, jt1], cor: rz.corTopo });
		faces.push({ tri: [b0, jt0, t0], cor: rz.corEsq }, { tri: [b0, jb0, jt0], cor: rz.corEsq });
		faces.push({ tri: [t1, jb1, b1], cor: rz.corDir }, { tri: [t1, jt1, jb1], cor: rz.corDir });
		faces.push({ tri: [b0, jb1, jb0], cor: 'terraE' }, { tri: [b0, b1, jb1], cor: 'terraE' });

		// Segmento 2 (joelho -> ponta no chão): dobra decidida!
		faces.push({ tri: [jt0, pt1, jt1], cor: rz.corTopo }, { tri: [jt0, pt0, pt1], cor: rz.corTopo });
		faces.push({ tri: [jb0, pt0, jt0], cor: rz.corEsq }, { tri: [jb0, pb0, pt0], cor: rz.corEsq });
		faces.push({ tri: [jt1, pb1, jb1], cor: rz.corDir }, { tri: [jt1, pt1, pb1], cor: rz.corDir });
		faces.push({ tri: [jb0, pb1, pb0], cor: 'terraE' }, { tri: [jb0, jb1, pb1], cor: 'terraE' });

		// Tampa da ponta (fechada, normal para fora)
		faces.push({ tri: [pb0, pt1, pt0], cor: rz.corPonta }, { tri: [pb0, pb1, pt1], cor: rz.corPonta });
	}

	// --- FUSTE HEXAGONAL TORCIDO (L2 -> L3 -> L4 -> L5) ---
	// 3 planos longos frontais visíveis (0->1 médio, 1->2 claro contínuo até o galho direito, 2->3 escuro)
	// com torção progressiva de -14° na base até +22° na forquilha, afinando sem degrau acima das raízes!
	const iL2 = verts.length;
	verts.push(...anelHexagonalEstudo(0.412, 0.130, -0.004, 0.074, 0.028, -14, 0.04));
	const iL3 = verts.length;
	verts.push(...anelHexagonalEstudo(0.428, 0.218, -0.002, 0.066, 0.030, 0, 0.05));
	const iL4 = verts.length;
	// Cintura esguia (~1/9 da largura da copa) logo antes da abertura em V!
	verts.push(...anelHexagonalEstudo(0.456, 0.308, -0.002, 0.059, 0.028, 12, 0.06));
	const iL5 = verts.length;
	// Alargamento suave da forquilha em V (v=0,395: [0,358..0,562], batendo o scan do estudo-b!)
	verts.push(
		ptEstudo(0.358, 0.398, -0.008), // 0: ombro esquerdo (nasce o galho esquerdo sem degrau!)
		ptEstudo(0.414, 0.392, 0.024), // 1: frente-esq (continua a aresta do plano médio!)
		ptEstudo(0.486, 0.388, 0.026), // 2: frente-dir (aresta do plano claro subindo ao galho direito!)
		ptEstudo(0.558, 0.400, 0.000), // 3: ombro direito (face escura!)
		ptEstudo(0.520, 0.408, -0.032), // 4: trás-dir
		ptEstudo(0.402, 0.408, -0.030), // 5: trás-esq
	);

	// Transição manifold do colar de 10 vértices (idxT[0..9]) para o hexágono L2 (6 vértices: iL2 + 0..5):
	// Mapeamento CCW sem inversão:
	// T0->L2[0], T1->L2[0], T2->L2[1], T3->L2[1], T4->L2[2], T5->L2[3], T6->L2[3], T7->L2[4], T8->L2[5], T9->L2[5]
	const mapaColarHex = [0, 0, 1, 1, 2, 3, 3, 4, 5, 5];
	const coresColar: readonly CorChave[] = [
		'terraM', 'terraM', 'terraC', 'terraC', 'terraE',
		'terraE', 'terraE', 'terraE', 'terraM', 'terraM',
	];
	for (let i = 0; i < 10; i++) {
		const j = (i + 1) % 10;
		const h0 = iL2 + mapaColarHex[i];
		const h1 = iL2 + mapaColarHex[j];
		const cor = coresColar[i];
		if (h0 === h1) {
			faces.push({ tri: [idxT[i], idxT[j], h0], cor });
		} else {
			faces.push({ tri: [idxT[i], idxT[j], h1], cor });
			faces.push({ tri: [idxT[i], h1, h0], cor });
		}
	}

	// Bandas do fuste hexagonal torcido: 3 planos frontais alternados (médio | claro | escuro)!
	const basesFuste = [iL2, iL3, iL4, iL5];
	const coresFuste: readonly (readonly CorChave[])[] = [
		['terraM', 'terraC', 'terraE', 'terraE', 'terraE', 'terraM'], // L2->L3: pé (médio | claro | escuro)
		['terraM', 'terraC', 'terraE', 'terraE', 'terraE', 'terraM'], // L3->L4: torção na cintura
		['terraM', 'terraC', 'terraE', 'terraE', 'terraE', 'terraM'], // L4->L5: abertura em V (plano claro sobe direto!)
	];
	for (let b = 0; b < basesFuste.length - 1; b++) {
		const bA = basesFuste[b];
		const bB = basesFuste[b + 1];
		for (let i = 0; i < 6; i++) {
			const j = (i + 1) % 6;
			const cor = coresFuste[b][i];
			faces.push({ tri: [bA + i, bA + j, bB + j], cor });
			faces.push({ tri: [bA + i, bB + j, bB + i], cor });
		}
	}

	// --- FORQUILHA EM V MODELADA NUMA ÚNICA MALHA MANIFOLD (L5 -> sela SF/SB -> Galho Esq + Galho Dir) ---
	const iSF = verts.length;
	verts.push(ptEstudo(0.454, 0.418, 0.014)); // SF: vértice frontal da sela do V
	const iSB = verts.length;
	verts.push(ptEstudo(0.456, 0.422, -0.020)); // SB: vértice traseiro da sela do V

	// Galho esquerdo (4 lados, reto e longo, sobe até entrar fundo na Copa B!)
	const iBL0 = verts.length;
	verts.push(
		ptEstudo(0.320, 0.460, 0.002), // bL0: esq-frente
		ptEstudo(0.396, 0.470, 0.008), // bL1: dir-frente (interno do V)
		ptEstudo(0.398, 0.474, -0.022), // bL2: dir-trás
		ptEstudo(0.324, 0.464, -0.026), // bL3: esq-trás
	);
	const iBL1 = verts.length;
	verts.push(
		ptEstudo(0.244, 0.588, -0.012), // esq-frente
		ptEstudo(0.304, 0.594, -0.008), // dir-frente
		ptEstudo(0.304, 0.598, -0.036), // dir-trás
		ptEstudo(0.246, 0.592, -0.038), // esq-trás
	);
	const iTipL = verts.length;
	verts.push(ptEstudo(0.252, 0.654, -0.028)); // ponta fechada dentro da Copa B!

	// Galho direito (4 lados, continuação natural do fuste, plano claro sobe até a Copa A!)
	const iBR0 = verts.length;
	verts.push(
		ptEstudo(0.506, 0.494, 0.022), // bR0: esq-frente (interno do V — recebe o plano claro!)
		ptEstudo(0.606, 0.490, 0.014), // bR1: dir-frente
		ptEstudo(0.598, 0.496, -0.024), // bR2: dir-trás
		ptEstudo(0.510, 0.498, -0.024), // bR3: esq-trás
	);
	const iBR1 = verts.length;
	verts.push(
		ptEstudo(0.624, 0.660, 0.048), // esq-frente
		ptEstudo(0.690, 0.656, 0.044), // dir-frente
		ptEstudo(0.684, 0.662, 0.012), // dir-trás
		ptEstudo(0.626, 0.664, 0.014), // esq-trás
	);
	const iTipR = verts.length;
	verts.push(ptEstudo(0.662, 0.742, 0.032)); // ponta fechada bem dentro da Copa A!

	// Conexão manifold 100% fechada de L5 (0..5) para sela (SF, SB), BL0 (0..3) e BR0 (0..3):
	// Lado externo esquerdo e frente do galho esquerdo (cor média/escura contínua com o fuste!)
	faces.push({ tri: [iL5 + 5, iL5 + 0, iBL0 + 3], cor: 'terraM' });
	faces.push({ tri: [iL5 + 0, iBL0 + 0, iBL0 + 3], cor: 'terraM' });
	faces.push({ tri: [iL5 + 0, iL5 + 1, iBL0 + 0], cor: 'terraM' });
	faces.push({ tri: [iL5 + 1, iBL0 + 1, iBL0 + 0], cor: 'terraM' });
	// Front-crotch (forquilha frontal: plano claro sobe contínuo do fuste [1,2] -> SF -> BR0!)
	faces.push({ tri: [iL5 + 1, iSF, iBL0 + 1], cor: 'terraM' });
	faces.push({ tri: [iL5 + 1, iL5 + 2, iSF], cor: 'terraC' });
	faces.push({ tri: [iL5 + 2, iBR0 + 0, iSF], cor: 'terraC' });
	// Frente-direita e externo direito do galho direito (plano claro à esq, escuro à dir!)
	faces.push({ tri: [iL5 + 2, iL5 + 3, iBR0 + 1], cor: 'terraE' });
	faces.push({ tri: [iL5 + 2, iBR0 + 1, iBR0 + 0], cor: 'terraC' });
	faces.push({ tri: [iL5 + 3, iL5 + 4, iBR0 + 2], cor: 'terraE' });
	faces.push({ tri: [iL5 + 3, iBR0 + 2, iBR0 + 1], cor: 'terraE' });
	// Costas da forquilha (SB)
	faces.push({ tri: [iL5 + 4, iBR0 + 3, iBR0 + 2], cor: 'terraE' });
	faces.push({ tri: [iL5 + 4, iSB, iBR0 + 3], cor: 'terraE' });
	faces.push({ tri: [iL5 + 4, iL5 + 5, iSB], cor: 'terraE' });
	faces.push({ tri: [iL5 + 5, iBL0 + 2, iSB], cor: 'terraM' });
	faces.push({ tri: [iL5 + 5, iBL0 + 3, iBL0 + 2], cor: 'terraM' });
	// Sela interna do V (aresta SF <-> SB compartilhada por exatos 2 triângulos com winding oposto!)
	faces.push({ tri: [iSF, iSB, iBL0 + 2], cor: 'terraE' });
	faces.push({ tri: [iSF, iBL0 + 2, iBL0 + 1], cor: 'terraE' });
	faces.push({ tri: [iSB, iSF, iBR0 + 0], cor: 'terraC' });
	faces.push({ tri: [iSB, iBR0 + 0, iBR0 + 3], cor: 'terraM' });

	// Continuação do galho esquerdo (BL0 -> BL1 -> tipL)
	const coresBL: readonly CorChave[] = ['terraM', 'terraE', 'terraE', 'terraM'];
	for (let i = 0; i < 4; i++) {
		const j = (i + 1) % 4;
		const cor = coresBL[i];
		faces.push({ tri: [iBL0 + i, iBL0 + j, iBL1 + j], cor });
		faces.push({ tri: [iBL0 + i, iBL1 + j, iBL1 + i], cor });
		faces.push({ tri: [iBL1 + i, iBL1 + j, iTipL], cor: 'terraE' });
	}

	// Continuação do galho direito (BR0 -> BR1 -> tipR): plano claro continua subindo pela face frontal!
	const coresBR: readonly CorChave[] = ['terraC', 'terraE', 'terraE', 'terraM'];
	for (let i = 0; i < 4; i++) {
		const j = (i + 1) % 4;
		const cor = coresBR[i];
		faces.push({ tri: [iBR0 + i, iBR0 + j, iBR1 + j], cor });
		faces.push({ tri: [iBR0 + i, iBR1 + j, iBR1 + i], cor });
		faces.push({ tri: [iBR1 + i, iBR1 + j, iTipR], cor: 'terraE' });
	}

	const geoPrincipal = criarMalhaPorPlanos(verts, faces, corId);
	const geoGalhoMeio = criarGalhoMeio(corId);

	return mesclarGeometrias([geoPrincipal, geoGalhoMeio]);
}

/**
 * 2) COPA PRINCIPAL (Copa A — direita, alta):
 * - Voltada à aproximação/perto da Vitrine (az local 12,2°)
 * - Crista avançada (dRel ≈ -0,028..-0,040) para sair da sombra do Passaporte e pegar sol pleno!
 * - Barriga em verde-mata legível (#466f49 na frente, #27553b no fundo) com variação >= 3×
 * - Costas quebradas em 4 planos desencontrados (sem tampa reta atrás!)
 */
function construirCopaA(corId: boolean, sabotagemAcento = false): THREE.BufferGeometry {
	// Crista (0..4): C3a e C3b quebram a linha traseira do topo em 2 planos desencontrados!
	const C0 = 0, C1 = 1, C2 = 2, C3a = 3, C3b = 4;
	// Linha mel/oliva (5..13) — 9 vértices em CCW visto de cima (costas quebradas com M6a, M6b, M7!)
	const M0 = 5, M1 = 6, M2 = 7, M3 = 8, M4 = 9, M5 = 10, M6a = 11, M6b = 12, M7 = 13;
	// Borda oliva/mata (14..22) — compartilha M0 na proa esquerda; costas quebradas com O6a, O6b, O7!
	const O1 = 14, O2 = 15, O3 = 16, O4 = 17, O5 = 18, O5a = 19, O6a = 20, O6b = 21, O7 = 22;
	// Barriga verde-mata (23..30) — compartilha M0 e O5 nas extremidades
	const B1 = 23, B2 = 24, B3 = 25, B4 = 26, B5 = 27, B6a = 28, B6b = 29, B7 = 30;

	const verts: Vec3[] = [
		// Crista (equilíbrio ótimo: sai da sombra do Passaporte <=10% E mantém lasca larga W/H ~2,18!)
		ptEstudo(0.338, 0.916, -0.018), // 0: C0 ombro alto esquerdo
		ptEstudo(0.548, 0.978, -0.028), // 1: C1 crista centro-esquerda
		ptEstudo(0.802, 0.986, -0.032), // 2: C2 PICO MAIS ALTO a 3/4 da largura!
		ptEstudo(0.750, 0.934, -0.094), // 3: C3a quina traseira direita (quebra a tampa!)
		ptEstudo(0.520, 0.912, -0.104), // 4: C3b ombro traseiro central rebaixado (degrau atrás!)

		// Linha mel/oliva (9 vértices — dobra nítida na aresta M3->C2 para destacar a cunha #FFE100 à direita!)
		ptEstudo(0.264, 0.787, 0.062), // 5: M0 proa esquerda (encosta na frente da Copa B!)
		ptEstudo(0.334, 0.838, 0.076), // 6: M1 joelho esquerdo da faixa oliva
		ptEstudo(0.512, 0.838, 0.096), // 7: M2 ombro centro-esquerdo
		ptEstudo(0.648, 0.786, 0.126), // 8: M3 PONTA DE MEL descendo na frente (dobra >12° p/ M4->C2!)
		ptEstudo(0.855, 0.876, 0.012), // 9: M4 crista frontal direita (recuo cria vinco seco de papel dobrado!)
		ptEstudo(0.980, 0.888, -0.012), // 10: M5 quina superior direita
		ptEstudo(0.880, 0.840, -0.090), // 11: M6a dobra traseira-direita saliente
		ptEstudo(0.660, 0.866, -0.126), // 12: M6b pico traseiro central recuado (quebra o corte reto!)
		ptEstudo(0.430, 0.822, -0.084), // 13: M7 ombro traseiro-esquerdo mais baixo e avançado

		// Borda inferior do oliva (8 vértices + quina O5a)
		ptEstudo(0.432, 0.778, 0.108), // 14: O1 patamar alto antes do entalhe esquerdo
		ptEstudo(0.486, 0.708, 0.126), // 15: O2 ENTALHE FUNDO À ESQUERDA!
		ptEstudo(0.732, 0.684, 0.132), // 16: O3 SALIÊNCIA LARGA NO MEIO!
		ptEstudo(0.922, 0.750, 0.074), // 17: O4 DENTE / SUBIDA À DIREITA!
		ptEstudo(1.000, 0.735, 0.028), // 18: O5 BICO PONTUDO À DIREITA!
		ptEstudo(0.962, 0.822, 0.022), // 19: O5a recorte na silhueta direita acima do bico
		ptEstudo(0.840, 0.790, -0.078), // 20: O6a dobra oliva traseira direita (baixa)
		ptEstudo(0.640, 0.820, -0.110), // 21: O6b dobra oliva traseira central (alta e funda!)
		ptEstudo(0.438, 0.790, -0.072), // 22: O7 dobra oliva traseira esquerda

		// Barriga verde-mata (8 vértices: variação >= 3,5× no miolo, sem anel uniforme!)
		ptEstudo(0.362, 0.722, 0.092), // 23: B1 queda funda sob O1
		ptEstudo(0.495, 0.654, 0.124), // 24: B2 FUNDO DO ENTALHE (faixa grossa!)
		ptEstudo(0.640, 0.642, 0.132), // 25: B3 fundo central (onde entra o galho direito)
		ptEstudo(0.788, 0.654, 0.120), // 26: B4 quina inferior direita
		ptEstudo(0.846, 0.704, 0.096), // 27: B5 sobe rente ao dente O4 (faixa afina forte!)
		ptEstudo(0.770, 0.784, -0.042), // 28: B6a barriga traseira direita
		ptEstudo(0.610, 0.798, -0.070), // 29: B6b barriga traseira central
		ptEstudo(0.455, 0.788, -0.044), // 30: B7 barriga traseira esquerda
	];

	const faces: FaceColorida[] = [
		// --- TOPO FRONTAL (planos grandes diagonais, luz da Vitrine valoriza o claro do estudo!) ---
		{ tri: [M0, M1, C0], cor: 'melE' },
		{ tri: [M1, C1, C0], cor: 'melM' },
		{ tri: [M1, C2, C1], cor: 'acento' },
		{ tri: [M1, M2, C2], cor: 'melC' },
		{ tri: [M2, M3, C2], cor: 'melC' },
		{ tri: [M3, M4, C2], cor: 'acento' },
		{ tri: [M4, M5, C2], cor: 'melC' },
		// --- COSTAS DO TOPO (4 planos desencontrados: C2-M5-M6a-C3a, C2-C3a-M6b-C3b, C3b-M6b-M7, C0-C3b-M7-M0) ---
		{ tri: [M5, M6a, C2], cor: 'melC' },
		{ tri: [M6a, C3a, C2], cor: 'melM' },
		{ tri: [M6a, M6b, C3a], cor: 'melM' },
		{ tri: [C3a, M6b, C3b], cor: 'melM' },
		{ tri: [C3a, C3b, C2], cor: 'melC' },
		{ tri: [C2, C3b, C1], cor: 'melC' },
		{ tri: [C1, C3b, C0], cor: 'melM' },
		{ tri: [M6b, M7, C3b], cor: 'melE' },
		{ tri: [M7, C0, C3b], cor: 'melE' },
		{ tri: [M7, M0, C0], cor: 'melE' },

		// --- PAREDE OLIVA FRONTAL (5 planos grandes recortados) ---
		{ tri: [M0, O1, M2], cor: 'olivaC' },
		{ tri: [M0, M2, M1], cor: 'olivaC' },
		{ tri: [O1, O2, M2], cor: 'olivaM' },
		{ tri: [M2, O2, M3], cor: 'olivaC' },
		{ tri: [O2, O3, M3], cor: 'olivaC' },
		{ tri: [M3, O3, M4], cor: 'olivaC' },
		{ tri: [O3, O4, M4], cor: 'olivaM' },
		{ tri: [M4, O4, O5a], cor: 'olivaM' },
		{ tri: [M4, O5a, M5], cor: 'olivaM' },
		{ tri: [O4, O5, O5a], cor: 'olivaC' },
		// --- COSTAS DA PAREDE OLIVA (4 planos quebrados acompanhando M6a/M6b/M7!) ---
		{ tri: [O5, O6a, O5a], cor: 'olivaE' },
		{ tri: [O5a, O6a, M5], cor: 'olivaE' },
		{ tri: [M5, O6a, M6a], cor: 'olivaM' },
		{ tri: [O6a, O6b, M6a], cor: 'olivaM' },
		{ tri: [M6a, O6b, M6b], cor: 'olivaC' },
		{ tri: [O6b, O7, M6b], cor: 'olivaM' },
		{ tri: [M6b, O7, M7], cor: 'olivaE' },
		{ tri: [O7, M0, M7], cor: 'olivaE' },

		// --- BARRIGA VERDE-MATA LEGÍVEL (mataC #466f49 no flanco em sombra + mataM #27553b no miolo ao sol => ~#2c4f34) ---
		{ tri: [M0, B1, O1], cor: 'mataC' },
		{ tri: [O1, B1, B2], cor: 'mataC' },
		{ tri: [O1, B2, O2], cor: 'mataC' },
		{ tri: [O2, B2, B3], cor: 'mataM' },
		{ tri: [O2, B3, O3], cor: 'mataM' },
		{ tri: [O3, B3, B4], cor: 'mataM' },
		{ tri: [O3, B4, B5], cor: 'mataM' },
		{ tri: [O3, B5, O4], cor: 'mataM' },
		{ tri: [O4, B5, O5], cor: 'mataM' },
		// Costas da barriga
		{ tri: [O5, B5, B6a], cor: 'mataC' },
		{ tri: [O5, B6a, O6a], cor: 'mataC' },
		{ tri: [O6a, B6a, B6b], cor: 'mataM' },
		{ tri: [O6a, B6b, O6b], cor: 'mataM' },
		{ tri: [O6b, B6b, B7], cor: 'mataM' },
		{ tri: [O6b, B7, O7], cor: 'mataM' },
		{ tri: [O7, B7, B1], cor: 'mataM' },
		{ tri: [O7, B1, M0], cor: 'mataC' },
		// Tampa inferior fechada (normal -Y)
		{ tri: [B1, B7, B2], cor: 'mataM' },
		{ tri: [B2, B7, B3], cor: 'mataM' },
		{ tri: [B3, B7, B6b], cor: 'mataM' },
		{ tri: [B3, B6b, B6a], cor: 'mataM' },
		{ tri: [B3, B6a, B4], cor: 'mataM' },
		{ tri: [B4, B6a, B5], cor: 'mataM' },
	];

	return criarMalhaPorPlanos(verts, faces, corId, sabotagemAcento);
}

/**
 * 3) COPA DA ESQUERDA (Copa B):
 * Recuada atrás da Copa A sem colisão e com encosto firme na aproximação e no perto;
 * barriga em verde-mata legível (#466f49) e crista iluminada pelo sol da Vitrine.
 */
function construirCopaB(corId: boolean, deltaYFrac = 0, sabotagemAcento = false): THREE.BufferGeometry {
	const BC0 = 0, BC1 = 1, BC2 = 2;
	const BM0 = 3, BM1 = 4, BM2 = 5, BM3 = 6, BM4 = 7, BM5 = 8;
	const BO1 = 9, BO2 = 10, BO3 = 11, BO4 = 12, BO5 = 13;
	const BB1 = 14, BB2 = 15, BB3 = 16, BB4 = 17, BB5 = 18;

	const dv = deltaYFrac / (H_EST / H);
	const p = (u: number, v: number, d: number): Vec3 => ptEstudo(u, v + dv, d);

	const verts: Vec3[] = [
		// Crista (mais próxima do plano central p/ não abrir fenda entre A e B na Vitrine!)
		p(0.052, 0.770, -0.024), // 0: BC0
		p(0.194, 0.834, -0.044), // 1: BC1 PICO da Copa B
		p(0.316, 0.822, -0.070), // 2: BC2 crista direita recuada atrás da Copa A

		// Linha mel/oliva (6 vértices)
		p(0.000, 0.656, -0.005), // 3: BM0 ponta esquerda extrema
		p(0.132, 0.738, 0.026), // 4: BM1 ombro frontal esquerdo
		p(0.296, 0.675, 0.018), // 5: BM2 mergulho do mel no centro-frente
		p(0.448, 0.688, -0.036), // 6: BM3 ombro direito sob a Copa A (recuado p/ 0 colisão!)
		p(0.486, 0.638, -0.052), // 7: BM4 bico direito da Copa B
		p(0.165, 0.708, -0.118), // 8: BM5 ombro traseiro

		// Borda oliva com DEGRAU frontal
		p(0.112, 0.655, 0.022), // 9: BO1
		p(0.146, 0.608, 0.026), // 10: BO2 queda do degrau
		p(0.222, 0.618, 0.020), // 11: BO3
		p(0.370, 0.630, -0.022), // 12: BO4
		p(0.180, 0.636, -0.108), // 13: BO5

		// Barriga verde-mata
		p(0.098, 0.616, -0.006), // 14: BB1
		p(0.146, 0.573, -0.008), // 15: BB2 fundo do degrau
		p(0.312, 0.560, -0.026), // 16: BB3 fundo onde entra o galho esquerdo
		p(0.415, 0.598, -0.044), // 17: BB4
		p(0.215, 0.592, -0.094), // 18: BB5
	];

	const faces: FaceColorida[] = [
		// --- TOPO ---
		{ tri: [BM0, BM1, BC0], cor: 'melE' },
		{ tri: [BM1, BC1, BC0], cor: 'melC' },
		{ tri: [BM1, BM2, BC1], cor: 'melC' },
		{ tri: [BM2, BM3, BC1], cor: 'melC' },
		{ tri: [BC1, BM3, BC2], cor: 'acento' },
		{ tri: [BM3, BM4, BC2], cor: 'melM' },
		// Costas do topo
		{ tri: [BM4, BM5, BC2], cor: 'melM' },
		{ tri: [BC2, BM5, BC1], cor: 'melC' },
		{ tri: [BC1, BM5, BC0], cor: 'melM' },
		{ tri: [BC0, BM5, BM0], cor: 'melE' },

		// --- PAREDE OLIVA COM DEGRAU ---
		{ tri: [BM0, BO1, BM1], cor: 'olivaM' },
		{ tri: [BM1, BO1, BO2], cor: 'olivaM' },
		{ tri: [BM1, BO2, BO3], cor: 'olivaC' },
		{ tri: [BM1, BO3, BM2], cor: 'olivaC' },
		{ tri: [BM2, BO3, BO4], cor: 'olivaC' },
		{ tri: [BM2, BO4, BM3], cor: 'olivaM' },
		{ tri: [BM3, BO4, BM4], cor: 'olivaM' },
		// Costas do oliva
		{ tri: [BM4, BO5, BM5], cor: 'olivaE' },
		{ tri: [BM5, BO5, BM0], cor: 'olivaE' },

		// --- BARRIGA VERDE-MATA LEGÍVEL (mataC à esquerda na sombra + mataM no miolo ao sol) ---
		{ tri: [BM0, BB1, BO1], cor: 'mataC' },
		{ tri: [BO1, BB1, BB2], cor: 'mataC' },
		{ tri: [BO1, BB2, BO2], cor: 'mataC' },
		{ tri: [BO2, BB2, BB3], cor: 'mataM' },
		{ tri: [BO2, BB3, BO3], cor: 'mataM' },
		{ tri: [BO3, BB3, BO4], cor: 'mataM' },
		{ tri: [BO4, BB3, BB4], cor: 'mataM' },
		{ tri: [BO4, BB4, BM4], cor: 'mataM' },
		// Costas da barriga
		{ tri: [BM4, BB4, BB5], cor: 'mataM' },
		{ tri: [BM4, BB5, BO5], cor: 'mataM' },
		{ tri: [BO5, BB5, BB1], cor: 'mataM' },
		{ tri: [BO5, BB1, BM0], cor: 'mataC' },
		// Tampa inferior
		{ tri: [BB1, BB5, BB2], cor: 'mataM' },
		{ tri: [BB2, BB5, BB3], cor: 'mataM' },
		{ tri: [BB3, BB5, BB4], cor: 'mataM' },
	];

	return criarMalhaPorPlanos(verts, faces, corId, sabotagemAcento);
}

/**
 * 4) TERCEIRA COPA (Copa C — pequena, atrás e entre A e B, quase só oliva):
 * Envolve completamente a ponta do 3º galho (u=0,516, v=0,638, d=-0,094) por baixo,
 * mantendo folga limpa atrás da Copa A e Copa B (0 colisão) e sem galho visível na frente de -30° a 50°!
 */
function construirCopaC(corId: boolean): THREE.BufferGeometry {
	const verts: Vec3[] = [
		// Topo (envolve bem acima da ponta do 3º galho em v=0,638!)
		ptEstudo(0.415, 0.676, -0.095), // 0: TC0
		ptEstudo(0.556, 0.672, -0.088), // 1: TC1
		ptEstudo(0.490, 0.664, -0.148), // 2: TC2

		// Cintura oliva (face frontal bem à frente de d=-0,082 do 3º galho para escondê-lo em -30°..50°!)
		ptEstudo(0.340, 0.580, -0.072), // 3: MC0 esq
		ptEstudo(0.448, 0.568, -0.056), // 4: MC1 frente-centro
		ptEstudo(0.586, 0.594, -0.068), // 5: MC2 bico direito (envolve a frente-dir do 3º galho!)
		ptEstudo(0.576, 0.648, -0.090), // 6: MC3 ombro alto direito
		ptEstudo(0.506, 0.622, -0.156), // 7: MC4 costas-dir
		ptEstudo(0.382, 0.616, -0.146), // 8: MC5 costas-esq

		// Barriga verde-mata legível (entrada limpa do 3º galho por baixo em v≈0,57..0,59!)
		ptEstudo(0.365, 0.556, -0.084), // 9: BC0
		ptEstudo(0.460, 0.532, -0.076), // 10: BC1 fundo visível entre galhos
		ptEstudo(0.552, 0.568, -0.088), // 11: BC2
		ptEstudo(0.468, 0.564, -0.140), // 12: BC3 costas-baixo
	];

	const faces: FaceColorida[] = [
		// Topo (quase só oliva claro/médio)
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

		// Barriga verde-mata legível
		{ tri: [3, 9, 4], cor: 'mataC' },
		{ tri: [4, 9, 10], cor: 'mataC' },
		{ tri: [4, 10, 5], cor: 'mataC' },
		{ tri: [5, 10, 11], cor: 'mataC' },
		{ tri: [5, 11, 6], cor: 'mataC' },
		{ tri: [6, 11, 7], cor: 'mataM' },
		{ tri: [7, 11, 12], cor: 'mataM' },
		{ tri: [7, 12, 8], cor: 'mataM' },
		{ tri: [8, 12, 9], cor: 'mataM' },
		{ tri: [8, 9, 3], cor: 'mataM' },

		// Tampa inferior
		{ tri: [9, 12, 10], cor: 'mataM' },
		{ tri: [10, 12, 11], cor: 'mataM' },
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
	// Base em y = 0, altura exata = 58% H, deslocamento horizontal mínimo se o vidro esquerdo/fundo apertar.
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

	// Calcula extensão mundial da AABB rotacionada (idêntico a Box3.setFromObject!) para garantir folga >= 2,5% H do vidro!
	const cRot = Math.cos(ARVORE_POS_FRAC.rotY);
	const sRot = Math.sin(ARVORE_POS_FRAC.rotY);
	let minWorldX = Infinity;
	let minWorldZ = Infinity;
	for (const lx of [boxConj.min.x * escala, boxConj.max.x * escala]) {
		for (const lz of [boxConj.min.z * escala, boxConj.max.z * escala]) {
			const wx = ARVORE_POS_FRAC.x * H + lx * cRot + lz * sRot;
			const wz = ARVORE_POS_FRAC.z * H - lx * sRot + lz * cRot;
			if (wx < minWorldX) minWorldX = wx;
			if (wz < minWorldZ) minWorldZ = wz;
		}
	}

	const limiteEsq = -VITRINE.meiaLarguraVidro + h(0.025);
	const limiteFundo = -VITRINE.meiaProfundidadeVidro + h(0.025);
	const empX = minWorldX < limiteEsq ? limiteEsq - minWorldX : 0;
	const empZ = minWorldZ < limiteFundo ? limiteFundo - minWorldZ : 0;
	const deslocX = empX * cRot - empZ * sRot;
	const deslocZ = empX * sRot + empZ * cRot;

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
 * Ipê-amarelo final (A4 rodada 3):
 * - Girado dentro da peça para o visitante (aproximação ~11,5° e perto ~13,6° na Vitrine)
 * - 5 raízes baixas separadas em 2 segmentos + fuste hexagonal torcido em 3 planos + forquilha em V modelada em malha única
 * - 3º galho fino entrando por baixo da Copa C sem ponta visível de -30° a 50°
 * - Crista avançada para sair da sombra do Passaporte; barriga em verde-mata legível (#466f49); costas quebradas em 4 planos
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
