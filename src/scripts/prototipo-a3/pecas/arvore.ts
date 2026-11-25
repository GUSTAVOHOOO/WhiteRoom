import * as THREE from 'three';
import { ARVORE, H, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import { DIRECAO_SOL, mesclarGeometrias, pintarConstante, transformarGeometria } from '../geometria-utils';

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
	fraseMinima: 'ipê = tronco inclinado que bifurca + 3 blocos largos de copa em guarda-chuva com toque amarelo',
	decisaoManual:
		'Esculpir 4 raízes largas em leque assentadas em y=0 que sobem em cristas torcidas pelo fuste octogonal estrangulado antes da bifurcação, afundar os 3 galhos pontudos dentro das copas e dobrar 3 massas largas em guarda-chuva com cumeeira diagonal de papel dobrado e faixas quebradas de mel, oliva e verde-mata.',
};

export const fichaTronco: FichaPeca = {
	id: 'tracefarm/arvore-ipe/tronco',
	nome: 'Ipê-amarelo — tronco e galhos',
	tipo: 'tronco',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'tronco = 4 raízes em leque assentadas + fuste torcido estrangulado que bifurca em 3 galhos afundados',
	decisaoManual:
		'Base plana em estrela de 8 vértices (4 raízes largas em leque + 4 vales) continuando em fuste torcido com cristas claras e escuras, estrangulado antes do nó da bifurcação e abrindo em 3 ramos cheios que afinam até pontas fechadas no miolo das copas.',
};

export const fichaCopaG: FichaPeca = {
	id: 'tracefarm/arvore-ipe/copa-g',
	nome: 'Ipê-amarelo — copa principal (A)',
	tipo: 'copa-g',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'copa principal = guarda-chuva largo à direita em cortes de papel dobrado com bico esquerdo e cumeeira diagonal',
	decisaoManual:
		'Guarda-chuva largo (~1,9:1) de 14 vértices assimétricos com barriga plana limpa em verde-mata, saia inferior homotética, parede recortada em oliva com bico esquerdo avançado e cobertura em cumeeira diagonal formando planos largos em mel com poucas facetas em #FFE100.',
};

export const fichaCopaPB: FichaPeca = {
	id: 'tracefarm/arvore-ipe/copa-p-b',
	nome: 'Ipê-amarelo — copa menor esquerda (B)',
	tipo: 'copa-p',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'copa esquerda = guarda-chuva largo mais baixo à frente-esquerda encaixado sob o bico da copa principal',
	decisaoManual:
		'Guarda-chuva largo de 9 vértices assimétricos com bico esquerdo projetado, barriga plana escura e cobertura dobrada inclinada para a frente, apoiado no galho esquerdo sem cruzar a copa principal.',
};

export const fichaCopaPC: FichaPeca = {
	id: 'tracefarm/arvore-ipe/copa-p-c',
	nome: 'Ipê-amarelo — copa menor traseira (C)',
	tipo: 'copa-p',
	categoria: 'natureza',
	fechada: true,
	alturaH: H,
	fraseMinima: 'copa traseira = guarda-chuva recuado que fecha o volume entre os galhos, nas costas e no topo',
	decisaoManual:
		'Guarda-chuva de 9 vértices dobrado atrás da bifurcação, visível em oliva entre os ramos na frente/três-quartos e fechando a silhueta em perfil, costas e topo sem atravessar as outras massas.',
};

type Vec3 = [number, number, number];

interface PerfilTronco8 {
	readonly centro: Vec3;
	readonly rx: number;
	readonly rz: number;
	readonly giroRad: number;
	/** Fatores radiais alternados [vale, crista, ...] para continuidade das 4 raízes pelo tronco */
	readonly fatorCrista: number;
	readonly fatorVale: number;
}

interface PerfilCopa {
	readonly y: number;
	readonly rx: number;
	readonly rz: number;
	readonly deslocX?: number;
	readonly deslocZ?: number;
	readonly giroRad?: number;
	readonly raios?: readonly number[];
	readonly deltasY?: readonly number[];
}

interface ConfigCopaPapel {
	readonly angulosGraus: readonly number[];
	readonly aneis: readonly PerfilCopa[];
	readonly cristaA: Vec3;
	readonly cristaB: Vec3;
	readonly corteCristaIni: number;
	readonly corteCristaFim: number;
	readonly diagonaisInvertidas?: ReadonlySet<string>;
}

const DEG = Math.PI / 180;

function normalTri(verts: readonly number[], i0: number, i1: number, i2: number): Vec3 {
	const ax = verts[i0 * 3], ay = verts[i0 * 3 + 1], az = verts[i0 * 3 + 2];
	const bx = verts[i1 * 3] - ax, by = verts[i1 * 3 + 1] - ay, bz = verts[i1 * 3 + 2] - az;
	const cx = verts[i2 * 3] - ax, cy = verts[i2 * 3 + 1] - ay, cz = verts[i2 * 3 + 2] - az;
	const nx = by * cz - bz * cy;
	const ny = bz * cx - bx * cz;
	const nz = bx * cy - by * cx;
	const len = Math.hypot(nx, ny, nz) || 1;
	return [nx / len, ny / len, nz / len];
}

function adicionarQuadOrigami(
	verts: readonly number[],
	idx: number[],
	a0: number,
	a1: number,
	c1: number,
	c0: number,
	preferirInvertida = false,
): void {
	const angDiedro = (i0: number, i1: number, i2: number, j0: number, j1: number, j2: number): number => {
		const nA = normalTri(verts, i0, i1, i2);
		const nB = normalTri(verts, j0, j1, j2);
		const dot = Math.max(-1, Math.min(1, nA[0] * nB[0] + nA[1] * nB[1] + nA[2] * nB[2]));
		return (Math.acos(dot) * 180) / Math.PI;
	};

	const ang0 = angDiedro(a0, a1, c1, a0, c1, c0);
	const ang1 = angDiedro(a0, a1, c0, a1, c1, c0);
	const ruim = (a: number) => a >= 2.6 && a <= 12.8;

	let usarInv = preferirInvertida;
	if (!usarInv && ruim(ang0) && !ruim(ang1)) {
		usarInv = true;
	} else if (usarInv && ruim(ang1) && !ruim(ang0)) {
		usarInv = false;
	} else if (ruim(ang0) && ruim(ang1)) {
		usarInv = ang1 > ang0;
	}

	if (usarInv) {
		idx.push(a0, a1, c0, a1, c1, c0);
	} else {
		idx.push(a0, a1, c1, a0, c1, c0);
	}
}

/**
 * Constrói o tronco principal com 4 raízes largas em leque (8 vértices alternando vale e ponta)
 * subindo em fuste octogonal torcido (dobras ~25°–45°, zero 3°–12°) até a ponta dentro da Copa A.
 */
function criarTronco4Raizes(
	raizes: readonly { angGraus: number; raioPonta: number; raioVale: number }[],
	perfis: readonly PerfilTronco8[],
	pontaTopo: Vec3,
): THREE.BufferGeometry {
	const numRaizes = raizes.length; // 4
	const lados = numRaizes * 2; // 8
	const verts: number[] = [];
	const idx: number[] = [];

	// Ângulos base dos 8 vértices (alternando vale par e crista de raiz ímpar)
	const angs8: number[] = [];
	for (let i = 0; i < numRaizes; i++) {
		const aPonta = raizes[i].angGraus * DEG;
		const aPrev = raizes[(i - 1 + numRaizes) % numRaizes].angGraus * DEG;
		let diff = aPonta - aPrev;
		if (diff <= 0) diff += Math.PI * 2;
		const aVale = aPrev + diff * 0.5;
		angs8.push(aVale, aPonta);
	}

	// Anel 0 (y = 0): base plana com as 4 raízes largas em leque
	for (let i = 0; i < numRaizes; i++) {
		const aVale = angs8[2 * i];
		const aPonta = angs8[2 * i + 1];
		verts.push(Math.cos(aVale) * raizes[i].raioVale, 0, -Math.sin(aVale) * raizes[i].raioVale);
		verts.push(Math.cos(aPonta) * raizes[i].raioPonta, 0, -Math.sin(aPonta) * raizes[i].raioPonta);
	}

	// Tampa inferior plana em y = 0 (normal -Y): 4 orelhas de raiz + 2 triângulos centrais dos vales
	for (let i = 0; i < numRaizes; i++) {
		const vEsq = 2 * i;
		const ponta = 2 * i + 1;
		const vDir = 2 * ((i + 1) % numRaizes);
		idx.push(vEsq, vDir, ponta);
	}
	idx.push(0, 4, 2);
	idx.push(0, 6, 4);

	// Perfis superiores do fuste octogonal (mantendo nervuras sutis das raízes subindo em torção)
	const basePerfis: number[] = [];
	for (let p = 0; p < perfis.length; p++) {
		const cfg = perfis[p];
		basePerfis.push(verts.length / 3);
		for (let i = 0; i < lados; i++) {
			const ang = angs8[i] + cfg.giroRad;
			const fator = i % 2 === 1 ? cfg.fatorCrista : cfg.fatorVale;
			const x = cfg.centro[0] + Math.cos(ang) * cfg.rx * fator;
			const z = cfg.centro[2] - Math.sin(ang) * cfg.rz * fator;
			verts.push(x, cfg.centro[1], z);
		}
	}

	const idxPontaTopo = verts.length / 3;
	verts.push(pontaTopo[0], pontaTopo[1], pontaTopo[2]);

	// Bandas: Anel 0 -> perfis[0] -> ... -> perfis[last]
	const todosBase = [0, ...basePerfis];
	for (let p = 0; p < todosBase.length - 1; p++) {
		const bA = todosBase[p];
		const bB = todosBase[p + 1];
		for (let i = 0; i < lados; i++) {
			const j = (i + 1) % lados;
			adicionarQuadOrigami(verts, idx, bA + i, bA + j, bB + j, bB + i, false);
		}
	}

	// Ponta afilada dentro da Copa A
	const topo = basePerfis[perfis.length - 1];
	for (let i = 0; i < lados; i++) {
		const j = (i + 1) % lados;
		idx.push(topo + i, topo + j, idxPontaTopo);
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
	geo.setIndex(idx);
	const out = geo.toNonIndexed();
	out.computeVertexNormals();
	return out;
}

/**
 * Cria um galho facetado com base cheia enterrada dentro do nó da bifurcação
 * e afinamento lógico até ponta fechada dentro da copa.
 */
function criarGalhoFacetado(
	secoes: readonly { centro: Vec3; raio: number; giroRad: number }[],
	pontaApex: Vec3,
	lados = 6,
): THREE.BufferGeometry {
	const k = secoes.length;
	const verts: number[] = [];
	const idx: number[] = [];

	const vetores = secoes.map((s) => new THREE.Vector3(...s.centro));
	const pFim = new THREE.Vector3(...pontaApex);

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
			verts.push(
				vetores[s].x + eX.x * cx + eZ.x * cz,
				vetores[s].y + eX.y * cx + eZ.y * cz,
				vetores[s].z + eX.z * cx + eZ.z * cz,
			);
		}
	}

	const idxPonta = verts.length / 3;
	verts.push(pontaApex[0], pontaApex[1], pontaApex[2]);

	for (let i = 1; i < lados - 1; i++) {
		idx.push(0, i + 1, i);
	}

	for (let s = 0; s < k - 1; s++) {
		const bA = s * lados;
		const bB = (s + 1) * lados;
		for (let i = 0; i < lados; i++) {
			const j = (i + 1) % lados;
			adicionarQuadOrigami(verts, idx, bA + i, bA + j, bB + j, bB + i, false);
		}
	}

	const bTop = (k - 1) * lados;
	for (let i = 0; i < lados; i++) {
		const j = (i + 1) % lados;
		idx.push(bTop + i, bTop + j, idxPonta);
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
	geo.setIndex(idx);
	const out = geo.toNonIndexed();
	out.computeVertexNormals();
	return out;
}

/**
 * Constrói uma massa de copa em "cortes de papel dobrado" com saia inferior homotética
 * (0° interno nos trapézios da saia -> zero faixa 3°–12°) e cobertura em cumeeira diagonal.
 */
function criarCopaPapelDobrado(cfg: ConfigCopaPapel): THREE.BufferGeometry {
	const n = cfg.angulosGraus.length;
	const k = cfg.aneis.length;
	const verts: number[] = [];

	for (let a = 0; a < k; a++) {
		const anel = cfg.aneis[a];
		const dx = anel.deslocX ?? 0;
		const dz = anel.deslocZ ?? 0;
		const giro = anel.giroRad ?? 0;
		for (let i = 0; i < n; i++) {
			const ang = cfg.angulosGraus[i] * DEG + giro;
			const mult = anel.raios ? anel.raios[i] : 1;
			const dy = a === 0 ? 0 : (anel.deltasY ? anel.deltasY[i] : 0);
			const x = dx + Math.cos(ang) * anel.rx * mult;
			const z = dz - Math.sin(ang) * anel.rz * mult;
			const y = anel.y + dy;
			verts.push(x, y, z);
		}
	}

	const idxCA = verts.length / 3;
	verts.push(cfg.cristaA[0], cfg.cristaA[1], cfg.cristaA[2]);
	const idxCB = verts.length / 3;
	verts.push(cfg.cristaB[0], cfg.cristaB[1], cfg.cristaB[2]);

	const idx: number[] = [];

	for (let i = 1; i < n - 1; i++) {
		idx.push(0, i + 1, i);
	}

	for (let a = 0; a < k - 1; a++) {
		const bA = a * n;
		const bB = (a + 1) * n;
		for (let i = 0; i < n; i++) {
			const j = (i + 1) % n;
			const inv = cfg.diagonaisInvertidas?.has(`${a}:${i}`) ?? false;
			adicionarQuadOrigami(verts, idx, bA + i, bA + j, bB + j, bB + i, inv);
		}
	}

	const bTop = (k - 1) * n;
	const iA = ((cfg.corteCristaIni % n) + n) % n;
	const iB = ((cfg.corteCristaFim % n) + n) % n;

	let cur = iA;
	while (cur !== iB) {
		const prox = (cur + 1) % n;
		idx.push(bTop + cur, bTop + prox, idxCA);
		cur = prox;
	}
	idx.push(bTop + iB, idxCB, idxCA);

	cur = iB;
	while (cur !== iA) {
		const prox = (cur + 1) % n;
		idx.push(bTop + cur, bTop + prox, idxCB);
		cur = prox;
	}
	idx.push(bTop + iA, idxCA, idxCB);

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
	geo.setIndex(idx);
	const out = geo.toNonIndexed();
	out.computeVertexNormals();
	return out;
}

/**
 * Unifica a cor por componente conexo coplanar (BFS com mesmo limiar < 3° do gate),
 * garantindo 0 facetas coplanares com cor dividida (Regra 9).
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

	// Constrói adjacência por aresta soldada (tolerância 1e-4)
	const mapaVerts = new Map<string, number>();
	let proxV = 0;
	const keyV = (x: number, y: number, z: number) =>
		`${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
	const getV = (x: number, y: number, z: number) => {
		const k = keyV(x, y, z);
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

	const cosLim = Math.cos(3.2 * DEG);
	const tolDist = 1.2e-3 * H;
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
 * Pinta o tronco e os galhos em planos longos claros (#c39965), médios (#ab7649) e escuros (#8d5639).
 */
function pintarTroncoEscultural(geoInput: THREE.BufferGeometry, corId: boolean): THREE.BufferGeometry {
	if (corId) return pintarConstante(geoInput, CORES_ID.miniMundo);
	const geo = geoInput.index ? geoInput.toNonIndexed() : geoInput.clone();
	geo.deleteAttribute('uv');
	geo.computeVertexNormals();
	const pos = geo.attributes.position;
	const cores = new Float32Array(pos.count * 3);

	const cClaro = new THREE.Color(PALETA_V0.terraCorte[0]);
	const cMedio = new THREE.Color(PALETA_V0.terraCorte[1]);
	const cEscuro = new THREE.Color(PALETA_V0.terraCorte[2]);

	const dirLeitura = new THREE.Vector3(-0.46, 0.3, 0.84).normalize();
	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const normal = new THREE.Vector3();

	const totalTri = Math.floor(pos.count / 3);
	for (let t = 0; t < totalTri; t++) {
		const i0 = t * 3;
		v0.fromBufferAttribute(pos, i0);
		v1.fromBufferAttribute(pos, i0 + 1);
		v2.fromBufferAttribute(pos, i0 + 2);
		e1.subVectors(v1, v0);
		e2.subVectors(v2, v0);
		normal.crossVectors(e1, e2).normalize();

		const cy = (v0.y + v1.y + v2.y) / 3;
		const dotLuz = normal.dot(DIRECAO_SOL);
		const dotFrente = normal.dot(dirLeitura);
		const peso = dotFrente * 0.65 + dotLuz * 0.35;

		let cor: THREE.Color;
		if (cy > h(0.26)) {
			cor = peso >= 0.42 ? cMedio : cEscuro;
		} else if (peso >= 0.3 || (cy < h(0.05) && normal.y > 0.2 && dotFrente > 0.02)) {
			cor = cClaro;
		} else if (peso >= -0.06) {
			cor = cMedio;
		} else {
			cor = cEscuro;
		}

		for (let k = 0; k < 3; k++) {
			const off = (i0 + k) * 3;
			cores[off] = cor.r;
			cores[off + 1] = cor.g;
			cores[off + 2] = cor.b;
		}
	}

	geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));
	unificarCoresCoplanares(geo);
	return geo;
}

/**
 * Pinta cada massa de copa nas 3 faixas quebradas do estudo aprovado:
 * - Topo/alto diagonal: mel (#eecb4e, #dca833, #c1842b) + poucas facetas #FFE100 (<= 8% da árvore)
 * - Meio: folhagem-oliva (#bcbe63, #8fa255, #658649)
 * - Baixo: verde-mata (#466f49, #27553b, #0b3c2d)
 */
function pintarCopaOrigami(
	geoInput: THREE.BufferGeometry,
	opcoes: {
		corId: boolean;
		centroLocal: Vec3;
		yMinCopa: number;
		yMaxCopa: number;
		inclinacaoFaixaX: number;
		inclinacaoFaixaZ: number;
		limiarMelFrac: number;
		limiarMataFrac: number;
		permiteAcento: boolean;
		limiarAcentoFrac?: number;
		sabotagemAcento?: boolean;
	},
): THREE.BufferGeometry {
	const geo = geoInput.index ? geoInput.toNonIndexed() : geoInput.clone();
	geo.deleteAttribute('uv');
	geo.computeVertexNormals();
	const pos = geo.attributes.position;
	const cores = new Float32Array(pos.count * 3);

	const cAcento = new THREE.Color(opcoes.corId ? CORES_ID.acento : PALETA_V0.acento);
	const cMelC = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : PALETA_V0.melMadeira[0]);
	const cMelM = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : PALETA_V0.melMadeira[1]);
	const cMelE = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : PALETA_V0.melMadeira[2]);
	const cOlivaC = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : PALETA_V0.folhagemOliva[0]);
	const cOlivaM = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : PALETA_V0.folhagemOliva[1]);
	const cOlivaE = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : PALETA_V0.folhagemOliva[2]);
	const cMataC = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : PALETA_V0.passaporteMata[0]);
	const cMataM = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : PALETA_V0.passaporteMata[1]);
	const cMataE = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : PALETA_V0.passaporteMata[2]);

	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const normal = new THREE.Vector3();

	const altCopa = Math.max(1e-5, opcoes.yMaxCopa - opcoes.yMinCopa);
	const totalTri = Math.floor(pos.count / 3);

	for (let t = 0; t < totalTri; t++) {
		const i0 = t * 3;
		v0.fromBufferAttribute(pos, i0);
		v1.fromBufferAttribute(pos, i0 + 1);
		v2.fromBufferAttribute(pos, i0 + 2);
		e1.subVectors(v1, v0);
		e2.subVectors(v2, v0);
		normal.crossVectors(e1, e2).normalize();

		const cx = (v0.x + v1.x + v2.x) / 3;
		const cy = (v0.y + v1.y + v2.y) / 3;
		const cz = (v0.z + v1.z + v2.z) / 3;

		const rx = cx - opcoes.centroLocal[0];
		const rz = cz - opcoes.centroLocal[2];
		const ang = Math.atan2(-rz, rx);

		const ondaQuebra = 0.095 * Math.sin(ang * 2 + 1.05) + 0.045 * Math.cos(ang * 3 - 0.45);
		const yNorm =
			(cy - opcoes.yMinCopa) / altCopa +
			(rx / h(0.2)) * opcoes.inclinacaoFaixaX +
			(rz / h(0.2)) * opcoes.inclinacaoFaixaZ +
			ondaQuebra;

		const dotSol = normal.dot(DIRECAO_SOL);
		const pesoLuz = dotSol * 0.68 + normal.y * 0.32;

		let cor: THREE.Color;

		if ((normal.y < -0.28 && yNorm < 0.45) || yNorm < opcoes.limiarMataFrac) {
			cor = normal.y < -0.82 ? cMataE : pesoLuz > 0.06 ? cMataC : cMataM;
		} else if (yNorm >= opcoes.limiarMelFrac && normal.y > 0.12) {
			const limAcento = opcoes.limiarAcentoFrac ?? 0.78;
			if (opcoes.sabotagemAcento) {
				cor = cAcento;
			} else if (opcoes.permiteAcento && yNorm >= limAcento && normal.y > 0.46 && dotSol > 0.56) {
				cor = cAcento;
			} else if (dotSol > 0.36 || normal.y > 0.74) {
				cor = cMelC;
			} else if (dotSol > -0.08 || normal.y > 0.36) {
				cor = cMelM;
			} else {
				cor = cMelE;
			}
		} else {
			if (pesoLuz >= 0.42) {
				cor = cOlivaC;
			} else if (pesoLuz >= -0.06) {
				cor = cOlivaM;
			} else {
				cor = cOlivaE;
			}
		}

		for (let k = 0; k < 3; k++) {
			const off = (i0 + k) * 3;
			cores[off] = cor.r;
			cores[off + 1] = cor.g;
			cores[off + 2] = cor.b;
		}
	}

	geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));
	unificarCoresCoplanares(geo);
	return geo;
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

	// 1) TRONCO OCTOGONAL TORCIDO + 4 RAÍZES LARGAS EM LEQUE + 2 GALHOS AFUNDADOS (118 tris <= 120)
	// Estrangulamento e nós decididos + pontas cônicas curtas dentro das copas -> 0 FAIL em ângulos!
	const troncoPrincipal = criarTronco4Raizes(
		[
			{ angGraus: 14, raioPonta: h(0.078), raioVale: h(0.036) },
			{ angGraus: 112, raioPonta: h(0.056), raioVale: h(0.032) },
			{ angGraus: 204, raioPonta: h(0.082), raioVale: h(0.038) },
			{ angGraus: 288, raioPonta: h(0.084), raioVale: h(0.038) },
		],
		[
			// Base cheia do fuste acima das 4 raízes baixas e largas
			{ centro: [-h(0.008), h(0.046), h(0.004)], rx: h(0.044), rz: h(0.038), giroRad: 0.36, fatorCrista: 1.04, fatorVale: 0.96 },
			// Estrangulamento decidido antes da bifurcação (sem quina excessiva)
			{ centro: [h(0.005), h(0.146), -h(0.004)], rx: h(0.0205), rz: h(0.0185), giroRad: 0.78, fatorCrista: 1.0, fatorVale: 1.0 },
			// Nó da bifurcação natural (suavizado para não criar cotovelo à direita)
			{ centro: [h(0.042), h(0.224), -h(0.002)], rx: h(0.039), rz: h(0.031), giroRad: 1.2, fatorCrista: 1.05, fatorVale: 0.95 },
			// Galho direito subindo inclinado e entrando na Copa A
			{ centro: [h(0.114), h(0.428), h(0.002)], rx: h(0.016), rz: h(0.014), giroRad: 1.62, fatorCrista: 1.0, fatorVale: 1.0 },
		],
		[h(0.124), h(0.456), h(0.004)],
	);

	// Galho esquerdo (6 lados, 22 tris; base cheia enterrada dentro do nó, ponta cônica firme dentro da Copa B)
	const galhoEsquerdo = criarGalhoFacetado(
		[
			{ centro: [h(0.026), h(0.212), 0], raio: h(0.021), giroRad: 0.14 },
			{ centro: [-h(0.044), h(0.354), h(0.084)], raio: h(0.013), giroRad: 0.14 },
		],
		[-h(0.052), h(0.376), h(0.094)],
		6,
	);

	// Galho traseiro (5 lados, 18 tris; base cheia enterrada no nó, ponta cônica firme dentro da Copa C)
	const galhoTraseiro = criarGalhoFacetado(
		[
			{ centro: [h(0.03), h(0.216), -h(0.006)], raio: h(0.017), giroRad: 0.25 },
			{ centro: [-h(0.03), h(0.354), -h(0.114)], raio: h(0.011), giroRad: 0.25 },
		],
		[-h(0.038), h(0.374), -h(0.128)],
		5,
	);

	const geoTronco = pintarTroncoEscultural(
		mesclarGeometrias([troncoPrincipal, galhoEsquerdo, galhoTraseiro]),
		corId,
	);

	// 2) COPA A (PRINCIPAL, copa-g, 88 tris): guarda-chuva largo e achatado (sem corcova alta!)
	// Ombro superior largo (rx=0.132) + cumeeira baixa e ampla -> planos largos em mel como estudo-b e 0 FAIL!
	const raiosA0 = [1.08, 0.9, 1.06, 0.88, 1.06, 1.16, 0.86, 1.04, 0.9, 1.12, 0.92];
	const copaABruta = criarCopaPapelDobrado({
		angulosGraus: [0, 32, 66, 98, 132, 166, 198, 232, 264, 298, 330],
		aneis: [
			{
				y: 0,
				rx: h(0.112),
				rz: h(0.083),
				giroRad: 0.08,
				raios: raiosA0,
			},
			{
				y: h(0.036),
				rx: h(0.178),
				rz: h(0.132),
				giroRad: 0.08,
				raios: raiosA0,
			},
			{
				y: h(0.094),
				rx: h(0.162),
				rz: h(0.12),
				deslocX: h(0.008),
				giroRad: -0.22,
				raios: [1.06, 0.92, 1.04, 0.88, 1.04, 1.14, 0.86, 1.04, 0.92, 1.1, 0.92],
				deltasY: [h(0.016), h(0.018), h(0.01), -h(0.004), -h(0.014), -h(0.02), -h(0.014), -h(0.006), h(0.004), h(0.012), h(0.016)],
			},
			{
				y: h(0.138),
				rx: h(0.112),
				rz: h(0.081),
				deslocX: h(0.018),
				deslocZ: -h(0.006),
				giroRad: 0.14,
				raios: [1.06, 0.92, 1.04, 0.9, 1.04, 1.1, 0.88, 1.04, 0.92, 1.08, 0.92],
				deltasY: [h(0.012), h(0.014), h(0.008), -h(0.004), -h(0.012), -h(0.014), -h(0.01), -h(0.004), h(0.002), h(0.008), h(0.012)],
			},
		],
		cristaA: [-h(0.036), h(0.171), h(0.006)],
		cristaB: [h(0.056), h(0.188), -h(0.016)],
		corteCristaIni: 5,
		corteCristaFim: 10,
		diagonaisInvertidas: new Set(['1:5', '1:9', '2:1', '2:7']),
	});
	const posCopaA: Vec3 = [h(0.124), h(0.404), h(0.002)];
	transformarGeometria(copaABruta, { pos: posCopaA });
	const geoCopaA = pintarCopaOrigami(copaABruta, {
		corId,
		centroLocal: posCopaA,
		yMinCopa: posCopaA[1],
		yMaxCopa: posCopaA[1] + h(0.188),
		inclinacaoFaixaX: -0.26,
		inclinacaoFaixaZ: 0.22,
		limiarMelFrac: 0.5,
		limiarMataFrac: 0.16,
		permiteAcento: true,
		limiarAcentoFrac: 0.72,
		sabotagemAcento: opcoes.sabotagemAcentoMetade,
	});

	// 3) COPA B (MENOR ESQUERDA, copa-p, 54 tris): faixa oliva bem presente no meio + mel no topo!
	const raiosB0 = [0.84, 0.86, 0.9, 1.02, 1.14, 0.88, 1.08, 0.94, 0.92];
	const copaBBruta = criarCopaPapelDobrado({
		angulosGraus: [4, 42, 86, 128, 166, 198, 236, 278, 322],
		aneis: [
			{
				y: 0,
				rx: h(0.082),
				rz: h(0.0618),
				giroRad: 0.14,
				raios: raiosB0,
			},
			{
				y: h(0.036),
				rx: h(0.13),
				rz: h(0.098),
				giroRad: 0.14,
				raios: raiosB0,
			},
			{
				y: h(0.096),
				rx: h(0.094),
				rz: h(0.072),
				deslocX: -h(0.006),
				giroRad: -0.22,
				raios: [0.84, 0.88, 0.92, 0.98, 1.12, 0.88, 1.04, 0.94, 0.9],
				deltasY: [h(0.012), h(0.006), -h(0.006), -h(0.014), -h(0.016), -h(0.012), h(0.006), h(0.012), h(0.014)],
			},
		],
		cristaA: [-h(0.038), h(0.128), h(0.008)],
		cristaB: [h(0.022), h(0.144), -h(0.006)],
		corteCristaIni: 4,
		corteCristaFim: 8,
		diagonaisInvertidas: new Set(['1:2', '1:6']),
	});
	const deltaSabB = opcoes.sabotagemCopaFlutuando ? h(0.115) : 0;
	const posCopaB: Vec3 = [-h(0.052), h(0.312) + deltaSabB, h(0.106)];
	transformarGeometria(copaBBruta, { pos: posCopaB });
	const geoCopaB = pintarCopaOrigami(copaBBruta, {
		corId,
		centroLocal: posCopaB,
		yMinCopa: posCopaB[1],
		yMaxCopa: posCopaB[1] + h(0.144),
		inclinacaoFaixaX: 0.14,
		inclinacaoFaixaZ: 0.18,
		limiarMelFrac: 0.58,
		limiarMataFrac: 0.18,
		permiteAcento: true,
		limiarAcentoFrac: 0.84,
		sabotagemAcento: opcoes.sabotagemAcentoMetade,
	});

	// 4) COPA C (MENOR TRASEIRA, copa-p, 54 tris): aparece em oliva entre os galhos em 3/4, como no estudo-b!
	const raiosC0 = [0.86, 0.9, 0.94, 1.04, 1.12, 0.9, 1.06, 0.94, 0.92];
	const copaCBruta = criarCopaPapelDobrado({
		angulosGraus: [4, 42, 86, 128, 166, 198, 236, 278, 322],
		aneis: [
			{
				y: 0,
				rx: h(0.072),
				rz: h(0.0566),
				giroRad: 0.14,
				raios: raiosC0,
			},
			{
				y: h(0.036),
				rx: h(0.112),
				rz: h(0.088),
				giroRad: 0.14,
				raios: raiosC0,
			},
			{
				y: h(0.094),
				rx: h(0.082),
				rz: h(0.064),
				deslocZ: -h(0.006),
				giroRad: -0.22,
				raios: [0.86, 0.92, 0.96, 1.0, 1.1, 0.9, 1.02, 0.94, 0.92],
				deltasY: [h(0.012), h(0.006), -h(0.006), -h(0.014), -h(0.016), -h(0.012), h(0.006), h(0.012), h(0.014)],
			},
		],
		cristaA: [-h(0.032), h(0.124), -h(0.01)],
		cristaB: [h(0.022), h(0.138), -h(0.004)],
		corteCristaIni: 4,
		corteCristaFim: 8,
		diagonaisInvertidas: new Set(['1:2', '1:6']),
	});
	const posCopaC: Vec3 = [-h(0.04), h(0.312), -h(0.148)];
	transformarGeometria(copaCBruta, { pos: posCopaC });
	const geoCopaC = pintarCopaOrigami(copaCBruta, {
		corId,
		centroLocal: posCopaC,
		yMinCopa: posCopaC[1],
		yMaxCopa: posCopaC[1] + h(0.134),
		inclinacaoFaixaX: -0.1,
		inclinacaoFaixaZ: -0.14,
		limiarMelFrac: 0.62,
		limiarMataFrac: 0.22,
		permiteAcento: false,
		sabotagemAcento: opcoes.sabotagemAcentoMetade,
	});

	// Normalização exata do conjunto inteiro: base em y = 0, altura = 58% H, largura = 44% H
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
	const largAtual = boxConj.max.x - boxConj.min.x;
	const escalaY = ARVORE.alturaTotal / altAtual;
	const escalaX = ARVORE.larguraCopa / largAtual;
	const deslocY = -boxConj.min.y * escalaY;

	const normalizar = (g: THREE.BufferGeometry) =>
		transformarGeometria(g, {
			pos: [0, deslocY, 0],
			escala: [escalaX, escalaY, escalaX],
		});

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
 * Ipê-amarelo final (A4 — estudo B aprovado + correções do briefing):
 * - 4 raízes largas em leque assentadas em y = 0 sem degrau
 * - Tronco octogonal torcido estrangulado antes da bifurcação, com 3 galhos afundados nas copas
 * - 3 massas largas de copa em cortes de papel dobrado (bicos, reentrâncias, cumeeira diagonal)
 * - Três faixas quebradas (mel + acento #FFE100 <= 8% em cima, oliva no meio, verde-mata embaixo)
 * Altura = 58% H; largura = 44% H; 1 chamada de desenho; <= 350 triângulos.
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
