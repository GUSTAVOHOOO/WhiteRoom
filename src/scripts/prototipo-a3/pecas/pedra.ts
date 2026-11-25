import * as THREE from 'three';
import { H, PEDRA, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import { criarPrngLocal, pintarConstante } from '../geometria-utils';

export interface OpcoesPedra {
	modoCor: ModoCor;
	escala?: number;
	semente?: string;
	nome?: string;
	/** Apenas para sabotagem controlada do gate A4: remove a coplanaridade/inclinação do corte único */
	sabotagemSemCorte?: boolean;
}

/** Dimensões declaradas da pedra grande principal (estudo B: 8% H de altura, proporção ~1,56:1 em 3/4, largura <= 14% H) */
export const PEDRA_CAIXA_FRAC_H = {
	x: 0.128,
	y: Number((PEDRA.grandeAltura / H).toFixed(4)), // 0.0800
	z: 0.106,
} as const;

/**
 * Contrato da peça (docs/guia-low-poly.md, seção 4).
 */
export const ficha = {
	id: 'tracefarm/pedra-grande-1',
	nome: 'Pedra Noguchi (TraceFarm)',
	tipo: 'pedra-g',
	categoria: 'natureza' as const,
	fechada: true,
	alturaH: H,
	fraseMinima: 'pedra = bloco baixo assentado no chão + 1 corte plano inclinado que limpa a face',
	decisaoManual:
		'malha modelada à mão (16 vértices no conjunto B/A; 11 na pequena) lida diretamente do estudo B em três quartos: massa deitada com apoio largo, 1 corte plano longo em diagonal da ponta esquerda ao alto direito, cintura a ~40% H com facetas alternadas viradas para baixo (leve concavidade real que gera a sombra) e base enterrada 0,3% H sem fresta',
	caixaDeclaradaFracH: PEDRA_CAIXA_FRAC_H,
} as const;

/**
 * Paleta v0 completa do Mini-mundo TraceFarm (20 cores-base, docs/pranchas/tracefarm.md).
 */
export const paleta = {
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

export const semente = ficha.id;

// ==================== VETORES E CONVERSÃO OKLCH LOCAL ====================

interface Vet3 {
	x: number;
	y: number;
	z: number;
}

/**
 * Coordenadas no quadro da câmera de 3/4 (az = 32°):
 * - u: eixo horizontal da tela (0 = ponta esquerda, 1 = ponta direita)
 * - y: altura vertical real no mundo (0 = base no chão, 1 = topo da pedra)
 * - w: avanço horizontal em direção à câmera (positivo = mais perto da câmera, negativo = costas)
 */
type PontoEstudo = readonly [u: number, y: number, w: number];

const AZ_ESTUDO_RAD = (32 * Math.PI) / 180;
const COS_AZ = Math.cos(AZ_ESTUDO_RAD);
const SIN_AZ = Math.sin(AZ_ESTUDO_RAD);

function estudoParaMundo(p: PontoEstudo, larguraTela: number, alturaY: number, profTela: number): Vet3 {
	const u = (p[0] - 0.5) * larguraTela;
	const y = p[1] * alturaY;
	const w = p[2] * profTela;
	// camRight = (+cos(az), 0, -sin(az)), camFwdHoriz = (+sin(az), 0, +cos(az))
	return {
		x: u * COS_AZ + w * SIN_AZ,
		y,
		z: -u * SIN_AZ + w * COS_AZ,
	};
}

function vSub(a: Vet3, b: Vet3): Vet3 {
	return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function vCross(a: Vet3, b: Vet3): Vet3 {
	return {
		x: a.y * b.z - a.z * b.y,
		y: a.z * b.x - a.x * b.z,
		z: a.x * b.y - a.y * b.x,
	};
}

function vDot(a: Vet3, b: Vet3): number {
	return a.x * b.x + a.y * b.y + a.z * b.z;
}

function vNorm(v: Vet3): Vet3 {
	const len = Math.hypot(v.x, v.y, v.z) || 1;
	return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function srgbCompParaLinear(c: number): number {
	return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearParaSrgbComp(c: number): number {
	const v = Math.max(0, Math.min(1, c));
	return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

function hexParaOklchLocal(hex: string): { L: number; C: number; h: number } {
	const limpo = hex.replace('#', '');
	const r = srgbCompParaLinear(parseInt(limpo.slice(0, 2), 16) / 255);
	const g = srgbCompParaLinear(parseInt(limpo.slice(2, 4), 16) / 255);
	const b = srgbCompParaLinear(parseInt(limpo.slice(4, 6), 16) / 255);

	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

	const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
	const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
	const bLab = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

	const C = Math.hypot(a, bLab);
	const hAng = ((Math.atan2(bLab, a) * 180) / Math.PI + 360) % 360;
	return { L, C, h: hAng };
}

function oklchParaCorThree(L: number, C: number, hGraus: number): THREE.Color {
	const hRad = (hGraus * Math.PI) / 180;
	const a = C * Math.cos(hRad);
	const bLab = C * Math.sin(hRad);

	const l_ = L + 0.3963377774 * a + 0.2158037573 * bLab;
	const m_ = L - 0.1055613458 * a - 0.0638541728 * bLab;
	const s_ = L - 0.0894841775 * a - 1.291485548 * bLab;

	const l = l_ * l_ * l_;
	const m = m_ * m_ * m_;
	const s = s_ * s_ * s_;

	const rLin = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
	const gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
	const bLin = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

	const cor = new THREE.Color();
	cor.setRGB(linearParaSrgbComp(rLin), linearParaSrgbComp(gLin), linearParaSrgbComp(bLin), THREE.SRGBColorSpace);
	return cor;
}

// ==================== MALHA MODELADA À MÃO — ESTUDO B (PRINCIPAL) E ESTUDO A (VARIAÇÃO) ====================
//
// 16 vértices nomeados (14 lidos diretamente do estudo B em 3/4 + 2 de fechamento traseiro W4/W5 -> 28 triângulos):
//   0: B0 (pé frente-esq)   1: B1 (pé frente-centro)  2: B2 (pé dir)          3: B3 (base trás)
//   4: L0 (joelho inf-esq)  5: W0 (proa esq)          6: W1 (cintura esq)     7: W2 (junção cintura dir)
//   8: W3 (proa dir)        9: W4 (cintura trás-dir) 10: W5 (cintura trás-esq)
//  11: S0 (ombro esq)      12: M0 (dobra sup-esq)    13: T1 (crista esq)     14: T2 (pico topo)
//  15: T3 (canto sup-dir do corte)
//
// O corte principal é o quadrilátero (W1, W2, W3, T3) — W2 é projetado exatamente no plano (W1, W3, T3)
// para garantir coplanaridade perfeita (0,000°) e fundir em 1 única faceta longa diagonal!

const VERTICES_GRANDE_B: readonly PontoEstudo[] = [
	// Base larga assentada no chão (y = 0); B1 avançado projeta o ponto mais baixo do estudo B; B2 à frente de W3 ilumina o pé direito!
	[0.112, 0.0, 0.05], // 0: B0 pé frente-esq largo (recuado sob W1 -> gera face escura virada para baixo)
	[0.575, 0.0, 0.22], // 1: B1 pé frente-centro (ponto mais baixo em 3/4 -> casa silhueta do estudo B!)
	[0.920, 0.0, 0.11], // 2: B2 pé direito avançado sob W3 -> face B1-B2-W3 inclinada ao sol (claro/médio!)
	[0.380, 0.0, -0.40], // 3: B3 base traseira fechando apoio largo

	// Joelho inferior esquerdo (projetado coplanar com W0-B0-W1!) + Cintura a ~35-56% H
	[0.022, 0.19, 0.05], // 4: L0 dobra inferior esquerda (acompanha o canto esquerdo do estudo B)
	[0.000, 0.41, 0.14], // 5: W0 proa esquerda (ponta esquerda baixa do estudo B)
	[0.135, 0.34, 0.48], // 6: W1 canto frontal-esquerdo do corte (avança sobre B0 -> sombra da cintura!)
	[0.700, 0.41, 0.70], // 7: W2 junção central-direita (coplanar no corte + avança sobre B1 -> cunha escura!)
	[1.000, 0.56, 0.06], // 8: W3 proa direita recuada sobre B2 -> contraste nítido entre cunha B1-W3-W2 e pé B1-B2-W3!
	[0.820, 0.46, -0.42], // 9: W4 cintura traseira direita (0% arestas 3–12°, dentro da silhueta 3/4)
	[0.340, 0.42, -0.48], // 10: W5 cintura traseira esquerda (0% arestas 3–12°, dentro da silhueta 3/4)

	// Ombros superiores e crista deslocada para a direita (dobras decididas >= 15° acima do corte!)
	[0.098, 0.59, -0.06], // 11: S0 dobra do ombro esquerdo (projetado coplanar em W0-M0-T1!)
	[0.275, 0.77, 0.04], // 12: M0 crista interna com dobra decidida (>15°) acima do corte e do topo!
	[0.320, 0.88, -0.20], // 13: T1 dobra da crista superior esquerda (projetado coplanar em M0-T3-T2!)
	[0.625, 1.00, -0.22], // 14: T2 topo mais alto deslocado para a direita
	[0.842, 0.97, -0.02], // 15: T3 canto superior direito onde nasce o corte longo diagonal!
];

/** Segundo conjunto para o estudo A (mais cheio, cintura um pouco mais alta, ombros mais erguidos) */
const VERTICES_GRANDE_A: readonly PontoEstudo[] = [
	[0.120, 0.0, 0.05], // 0: B0
	[0.560, 0.0, 0.22], // 1: B1
	[0.895, 0.0, 0.11], // 2: B2
	[0.380, 0.0, -0.40], // 3: B3

	[0.030, 0.25, 0.06], // 4: L0
	[0.000, 0.49, 0.16], // 5: W0 (cintura mais alta no estudo A)
	[0.165, 0.37, 0.48], // 6: W1 (mantém corte longo dominante também no estudo A)
	[0.715, 0.43, 0.68], // 7: W2
	[1.000, 0.55, 0.06], // 8: W3
	[0.820, 0.48, -0.42], // 9: W4
	[0.340, 0.45, -0.48], // 10: W5

	[0.085, 0.67, -0.05], // 11: S0
	[0.300, 0.81, 0.05], // 12: M0
	[0.315, 0.91, -0.19], // 13: T1
	[0.665, 1.00, -0.21], // 14: T2
	[0.815, 0.96, -0.02], // 15: T3
];

/**
 * 28 triângulos fechados e manifold (CCW para fora), organizados em grupos semânticos de 2–4 faces (Regra 9):
 * grupo 0 = corte principal (W1,W2,W3,T3) + rampa frontal adjacente (pedra clara quente)
 * grupo 1 = ombros superiores + crista
 * grupo 2 = cintura frontal e pés (cor uniforme de pedra média — contraste vem 100% da luz + inclinação!)
 * grupo 3..4 = costas e base enterrada
 */
const FACES_GRANDE: readonly { tri: readonly [number, number, number]; grupo: number }[] = [
	// Base enterrada (normal -Y, 2 tris coplanares = 1 faceta)
	{ tri: [0, 3, 2], grupo: 4 },
	{ tri: [0, 2, 1], grupo: 4 },

	// CORTE PRINCIPAL LONGO DIAGONAL (W1=6, W2=7, W3=8, T3=15 -> estritamente coplanares = 1 faceta enorme!)
	{ tri: [6, 7, 15], grupo: 0 },
	{ tri: [7, 8, 15], grupo: 0 },

	// Rampa frontal-esquerda acima da crista do corte (W0=5, W1=6, T3=15, M0=12)
	{ tri: [5, 6, 12], grupo: 0 },
	{ tri: [6, 15, 12], grupo: 0 },

	// Ombro superior-esquerdo (W0=5, M0=12, T1=13, S0=11)
	{ tri: [5, 12, 11], grupo: 1 },
	{ tri: [11, 12, 13], grupo: 1 },

	// Bisel da crista no topo (M0=12, T3=15, T2=14, T1=13)
	{ tri: [12, 15, 13], grupo: 1 },
	{ tri: [13, 15, 14], grupo: 1 },

	// Cintura esquerda escura (W0=5, L0=4, B0=0, W1=6 -> virada para esquerda-baixo = sombra real!)
	{ tri: [5, 4, 6], grupo: 2 },
	{ tri: [4, 0, 6], grupo: 2 },

	// Faixa longa escura da cintura sob o corte (W1=6, B0=0, W2=7 -> virada para baixo = sombra real!)
	{ tri: [6, 0, 7], grupo: 2 },

	// Triângulo frontal-central grande assentado no chão (B0=0, B1=1, W2=7 -> aprumado = luz média!)
	{ tri: [0, 1, 7], grupo: 2 },

	// Cunha diagonal escura à direita sob a cintura (B1=1, W3=8, W2=7 -> reentrante para baixo = sombra diagonal!)
	{ tri: [1, 8, 7], grupo: 3 },

	// Pé direito largo assentado no chão (B1=1, B2=2, W3=8 -> aprumado para direita-sol = claro/médio!)
	{ tri: [1, 2, 8], grupo: 3 },

	// Fechamento traseiro orgânico ao redor de W5=10 (trás-esq) e W4=9 (trás-dir)
	{ tri: [3, 0, 10], grupo: 4 },
	{ tri: [0, 4, 10], grupo: 4 },
	{ tri: [4, 5, 10], grupo: 4 },
	{ tri: [5, 11, 10], grupo: 1 },
	{ tri: [11, 13, 10], grupo: 1 },
	{ tri: [13, 14, 9], grupo: 3 },
	{ tri: [13, 9, 10], grupo: 3 },
	{ tri: [10, 9, 3], grupo: 4 },
	{ tri: [14, 15, 9], grupo: 3 },
	{ tri: [15, 8, 9], grupo: 3 },
	{ tri: [8, 2, 9], grupo: 3 },
	{ tri: [2, 3, 9], grupo: 4 },
];

// ==================== MALHA MODELADA À MÃO — PEDRA PEQUENA (11 VÉRTICES -> 18 TRIÂNGULOS) ====================
// Mesma linguagem deitada do estudo B/A com menos vértices (sempre largura >= 1,35 × altura):
//   0: B0  1: B1  2: B2  3: B3  4: W0  5: W1  6: W2  7: W3  8: W4 (trás)  9: T1  10: T3

const VERTICES_PEQUENA_B: readonly PontoEstudo[] = [
	[0.14, 0.0, 0.06], // 0: B0
	[0.58, 0.0, 0.28], // 1: B1
	[0.89, 0.0, 0.06], // 2: B2
	[0.42, 0.0, -0.44], // 3: B3
	[0.00, 0.38, 0.12], // 4: W0 proa esquerda baixa
	[0.16, 0.34, 0.44], // 5: W1 canto esq do corte
	[0.72, 0.44, 0.54], // 6: W2 junção cintura dir (projetada no plano do corte!)
	[1.00, 0.54, 0.18], // 7: W3 proa direita
	[0.50, 0.48, -0.48], // 8: W4 costas
	[0.32, 0.88, -0.10], // 9: T1 crista esquerda
	[0.78, 1.00, -0.04], // 10: T3 pico direito do corte
];

const VERTICES_PEQUENA_A: readonly PontoEstudo[] = [
	[0.15, 0.0, 0.06],
	[0.56, 0.0, 0.28],
	[0.87, 0.0, 0.06],
	[0.44, 0.0, -0.44],
	[0.00, 0.45, 0.14],
	[0.20, 0.42, 0.44],
	[0.73, 0.48, 0.53],
	[1.00, 0.52, 0.18],
	[0.50, 0.52, -0.48],
	[0.32, 0.91, -0.10],
	[0.76, 1.00, -0.04],
];

const FACES_PEQUENA: readonly { tri: readonly [number, number, number]; grupo: number }[] = [
	// Base enterrada (2 tris coplanares)
	{ tri: [0, 3, 2], grupo: 3 },
	{ tri: [0, 2, 1], grupo: 3 },
	// Corte longo diagonal coplanar (W1=5, W2=6, W3=7, T3=10)
	{ tri: [5, 6, 10], grupo: 0 },
	{ tri: [6, 7, 10], grupo: 0 },
	// Ombros superiores à esquerda do corte
	{ tri: [4, 5, 10], grupo: 0 },
	{ tri: [4, 10, 9], grupo: 1 },
	// Cintura frontal alternada (escuro, médio, escuro diagonal, claro)
	{ tri: [4, 0, 5], grupo: 2 },
	{ tri: [5, 0, 6], grupo: 2 },
	{ tri: [0, 1, 6], grupo: 2 },
	{ tri: [1, 7, 6], grupo: 1 },
	{ tri: [1, 2, 7], grupo: 1 },
	// Fechamento traseiro ao redor de W4=8 (7 tris)
	{ tri: [3, 0, 8], grupo: 3 },
	{ tri: [0, 4, 8], grupo: 3 },
	{ tri: [4, 9, 8], grupo: 1 },
	{ tri: [9, 10, 8], grupo: 1 },
	{ tri: [10, 7, 8], grupo: 3 },
	{ tri: [7, 2, 8], grupo: 3 },
	{ tri: [2, 3, 8], grupo: 3 },
];

/**
 * Projeta um vértice alvo sobre o plano definido por (a, b, c) deslocando apenas sua profundidade w
 * (na direção da câmera 3/4), preservando a silhueta exata enquanto garante 0,000° entre os dois triângulos do corte.
 */
function projetarCoplanarNaProfundidade(
	p: Vet3,
	a: Vet3,
	b: Vet3,
	c: Vet3,
	dirProf: Vet3,
): Vet3 {
	const n = vNorm(vCross(vSub(b, a), vSub(c, a)));
	const denom = vDot(n, dirProf);
	if (Math.abs(denom) < 1e-4) return p;
	const t = vDot(n, vSub(a, p)) / denom;
	return {
		x: p.x + dirProf.x * t,
		y: p.y + dirProf.y * t,
		z: p.z + dirProf.z * t,
	};
}

/**
 * Monta a malha da pedra (grande ou pequena) interpolando entre os conjuntos manuais B e A,
 * aplicando espelho, giro e estiramento de até 12% por semente, garantindo coplanaridade do corte único,
 * base enterrada 0,3% H sem fresta e variação de cor por grupos de 2–4 faces (Regra 9).
 */
function construirGeometriaPedra(
	sementeStr: string,
	escala: number,
	modoCor: ModoCor,
	sabotagemSemCorte: boolean,
): { geo: THREE.BufferGeometry; perfilA: number } {
	const rnd = criarPrngLocal(sementeStr);
	const grande = escala >= 0.8;
	const ehPrincipal = sementeStr === ficha.id || sementeStr === 'tracefarm/pedra/01';

	// Mistura entre estudo B (0) e estudo A (1)
	const perfilA = ehPrincipal ? 0.0 : sementeStr === 'tracefarm/pedra-grande-2' ? 0.90 : rnd();
	// Espelho e giro controlado (espelhamento no eixo u do estudo mantém o bloco SEMPRE deitado e largo na vista 3/4!)
	const espelho = ehPrincipal ? 1 : rnd() < 0.5 ? 1 : -1;
	const giroRad = ehPrincipal ? 0 : (rnd() - 0.5) * 0.42;
	// Estiramento suave limitado a ±10% (<= 12% do briefing), preservando proporção deitada
	const esticaU = ehPrincipal ? 1.0 : 0.94 + rnd() * 0.14;
	const esticaW = ehPrincipal ? 1.0 : 0.92 + rnd() * 0.14;

	const vertsB = grande ? VERTICES_GRANDE_B : VERTICES_PEQUENA_B;
	const vertsA = grande ? VERTICES_GRANDE_A : VERTICES_PEQUENA_A;
	const facesDef = grande ? FACES_GRANDE : FACES_PEQUENA;

	// Largura de referência no quadro 3/4: B ~1,54:1 -> A ~1,32:1 (pequenas sempre >= 1,42:1)
	const altBase = PEDRA.grandeAltura * escala;
	const altAlvo = grande ? altBase : altBase * (0.64 + perfilA * 0.04);
	const largTelaBase = grande
		? altAlvo * (1.72 - perfilA * 0.24) * esticaU
		: altAlvo * (1.94 - perfilA * 0.14) * esticaU;
	const profTelaBase = grande
		? altAlvo * (1.28 - perfilA * 0.05) * esticaW
		: altAlvo * (1.26 - perfilA * 0.05) * esticaW;

	// 1. Interpola vértice a vértice B -> A, espelha no eixo u do estudo (se espelho === -1) e converte para 3D
	let pts: Vet3[] = vertsB.map((pb, idx) => {
		const pa = vertsA[idx];
		const uBase = pb[0] + (pa[0] - pb[0]) * perfilA;
		const u = espelho < 0 ? 1.0 - uBase : uBase;
		const y = pb[1] + (pa[1] - pb[1]) * perfilA;
		const w = pb[2] + (pa[2] - pb[2]) * perfilA;
		return estudoParaMundo([u, y, w], largTelaBase, altAlvo, profTelaBase);
	});

	// 2. Funde quadriláteros planos explícitos (0,000° -> 0 arestas em 3°–12° e ritmo limpo de facetas do estudo B!)
	const idxW1 = grande ? 6 : 5;
	const idxW2 = grande ? 7 : 6;
	const idxW3 = grande ? 8 : 7;
	const idxT3 = grande ? 15 : 10;
	const dirCamHoriz: Vet3 = { x: SIN_AZ, y: 0, z: COS_AZ };
	if (grande) {
		// Cintura esquerda plana (W0=5, L0=4, B0=0, W1=6)
		pts[4] = projetarCoplanarNaProfundidade(pts[4], pts[5], pts[0], pts[6], dirCamHoriz);
		// Bisel do topo plano (M0=12, T3=15, T2=14, T1=13)
		pts[13] = projetarCoplanarNaProfundidade(pts[13], pts[12], pts[15], pts[14], dirCamHoriz);
		// Ombro esquerdo plano (W0=5, M0=12, T1=13, S0=11)
		pts[11] = projetarCoplanarNaProfundidade(pts[11], pts[5], pts[12], pts[13], dirCamHoriz);
	}
	if (!sabotagemSemCorte) {
		pts[idxW2] = projetarCoplanarNaProfundidade(pts[idxW2], pts[idxW1], pts[idxW3], pts[idxT3], dirCamHoriz);
	} else {
		// Sabotagem controlada: empurra o meio do corte para fora, quebrando o plano único em dois triângulos dobrados
		pts[idxW2] = {
			x: pts[idxW2].x + dirCamHoriz.x * altAlvo * 0.36,
			y: pts[idxW2].y + altAlvo * 0.24,
			z: pts[idxW2].z + dirCamHoriz.z * altAlvo * 0.36,
		};
	}

	// 3. Aplica giro suave em Y por semente (espelho já aplicado em u antes de estudoParaMundo!)
	const cG = Math.cos(giroRad);
	const sG = Math.sin(giroRad);
	pts = pts.map((p) => ({
		x: p.x * cG + p.z * sG,
		y: p.y,
		z: -p.x * sG + p.z * cG,
	}));

	// 4. Normaliza caixa: altura exata = altAlvo (8,00% H na grande), base entra 0,3% H no chão,
	// largura limitada a 14% H na grande (e folga limpa para os tufos vizinhos da Vitrine)
	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
	for (const p of pts) {
		if (p.x < minX) minX = p.x;
		if (p.x > maxX) maxX = p.x;
		if (p.y < minY) minY = p.y;
		if (p.y > maxY) maxY = p.y;
		if (p.z < minZ) minZ = p.z;
		if (p.z > maxZ) maxZ = p.z;
	}

	const spanX = Math.max(1e-5, maxX - minX);
	const spanY = Math.max(1e-5, maxY - minY);
	const spanZ = Math.max(1e-5, maxZ - minZ);
	const cenX = (minX + maxX) * 0.5;
	const cenZ = (minZ + maxZ) * 0.5;

	let escX = 1.0;
	let escZ = 1.0;
	const escY = altAlvo / spanY;

	if (ehPrincipal) {
		// Crava exatamente a caixa declarada em PEDRA_CAIXA_FRAC_H (13,2 × 8,0 × 10,8% H)
		escX = (PEDRA_CAIXA_FRAC_H.x * H) / spanX;
		escZ = (PEDRA_CAIXA_FRAC_H.z * H) / spanZ;
	} else {
		// Mantém toda pedra grande dentro de <= 14% H em X e <= 10,8% H em Z; pequenas com folga limpa e W/H >= 1,35
		const limX = (grande ? 0.138 : 0.090) * H * (grande ? escala : escala / 0.66);
		const limZ = (grande ? 0.108 : 0.074) * H * (grande ? escala : escala / 0.66);
		if (spanX > limX) escX = limX / spanX;
		if (spanZ > limZ) escZ = limZ / spanZ;
	}

	const enterro = h(0.003) * Math.min(1.0, escala);

	pts = pts.map((p) => ({
		x: (p.x - cenX) * escX,
		y: (p.y - minY) * escY - enterro,
		z: (p.z - cenZ) * escZ,
	}));

	// Reprojeta os vértices dos quadriláteros planos após escala não-uniforme (garante 0,000° exatos!)
	if (grande) {
		const nEsq = vNorm(vCross(vSub(pts[0], pts[5]), vSub(pts[6], pts[5])));
		pts[4] = projetarCoplanarNaProfundidade(pts[4], pts[5], pts[0], pts[6], nEsq);
		const nTopo = vNorm(vCross(vSub(pts[15], pts[12]), vSub(pts[14], pts[12])));
		pts[13] = projetarCoplanarNaProfundidade(pts[13], pts[12], pts[15], pts[14], nTopo);
		const nOmbro = vNorm(vCross(vSub(pts[12], pts[5]), vSub(pts[13], pts[5])));
		pts[11] = projetarCoplanarNaProfundidade(pts[11], pts[5], pts[12], pts[13], nOmbro);
	}
	if (!sabotagemSemCorte) {
		const nCorte = vNorm(vCross(vSub(pts[idxW3], pts[idxW1]), vSub(pts[idxT3], pts[idxW1])));
		pts[idxW2] = projetarCoplanarNaProfundidade(pts[idxW2], pts[idxW1], pts[idxW3], pts[idxT3], nCorte);
	}

	// 5. Cores por ilhas conexas de 2–4 facetas fundidas (Regra 9: 0% ilhas unitárias, sem cor dividida!)
	// Agrupa triângulos coplanares (< 3°) em facetas primeiro, depois forma grupos conexos de 2–4 facetas.
	const trisIdx: [number, number, number][] = facesDef.map((f) =>
		espelho < 0 ? [f.tri[0], f.tri[2], f.tri[1]] : [f.tri[0], f.tri[1], f.tri[2]],
	);
	const normaisTri = trisIdx.map(([a, b, c]) => vNorm(vCross(vSub(pts[b], pts[a]), vSub(pts[c], pts[a]))));
	const mapaAresta = new Map<string, number[]>();
	for (let t = 0; t < trisIdx.length; t++) {
		const [a, b, c] = trisIdx[t];
		for (const [u, v] of [[a, b], [b, c], [c, a]]) {
			const k = u < v ? `${u}:${v}` : `${v}:${u}`;
			const arr = mapaAresta.get(k);
			if (arr) arr.push(t);
			else mapaAresta.set(k, [t]);
		}
	}
	const vizTri: number[][] = Array.from({ length: trisIdx.length }, () => []);
	for (const arr of mapaAresta.values()) {
		if (arr.length === 2) {
			vizTri[arr[0]].push(arr[1]);
			vizTri[arr[1]].push(arr[0]);
		}
	}
	const cos3 = Math.cos((3 * Math.PI) / 180);
	const facDoTri = new Int32Array(trisIdx.length).fill(-1);
	const facetasTris: number[][] = [];
	const facetasNorm: Vet3[] = [];
	for (let t = 0; t < trisIdx.length; t++) {
		if (facDoTri[t] !== -1) continue;
		const fid = facetasTris.length;
		const membros = [t];
		facDoTri[t] = fid;
		const fila = [t];
		while (fila.length > 0) {
			const cur = fila.shift()!;
			for (const vz of vizTri[cur]) {
				if (facDoTri[vz] === -1 && vDot(normaisTri[t], normaisTri[vz]) >= cos3) {
					facDoTri[vz] = fid;
					membros.push(vz);
					fila.push(vz);
				}
			}
		}
		facetasTris.push(membros);
		facetasNorm.push(normaisTri[t]);
	}
	const vizFac: number[][] = Array.from({ length: facetasTris.length }, () => []);
	for (let t = 0; t < trisIdx.length; t++) {
		const fa = facDoTri[t];
		for (const vz of vizTri[t]) {
			const fb = facDoTri[vz];
			if (fb !== fa && !vizFac[fa].includes(fb)) vizFac[fa].push(fb);
		}
	}
	const grupoFac = new Int32Array(facetasTris.length).fill(-1);
	const grupos: number[][] = [];
	const facCorte = facDoTri[2]; // triângulo 2 pertence ao corte principal!
	const ordemFac = Array.from({ length: facetasTris.length }, (_, i) => i).sort((a, b) =>
		a === facCorte ? -1 : b === facCorte ? 1 : a - b,
	);
	for (const fi of ordemFac) {
		if (grupoFac[fi] !== -1) continue;
		const alvoTam = fi === facCorte ? 2 : 3;
		const gid = grupos.length;
		const mem = [fi];
		grupoFac[fi] = gid;
		const fila = [fi];
		while (fila.length > 0 && mem.length < alvoTam) {
			const cur = fila.shift()!;
			const cands = [...vizFac[cur]]
				.filter((v) => grupoFac[v] === -1)
				.sort((a, b) => vDot(facetasNorm[cur], facetasNorm[b]) - vDot(facetasNorm[cur], facetasNorm[a]));
			for (const v of cands) {
				if (mem.length >= alvoTam) break;
				grupoFac[v] = gid;
				mem.push(v);
				fila.push(v);
			}
		}
		if (mem.length === 1 && vizFac[fi].length > 0) {
			let melhorG = -1;
			let menorTam = Infinity;
			for (const v of vizFac[fi]) {
				const gv = grupoFac[v];
				if (gv !== -1 && grupos[gv].length < menorTam) {
					menorTam = grupos[gv].length;
					melhorG = gv;
				}
			}
			if (melhorG !== -1) {
				grupoFac[fi] = melhorG;
				grupos[melhorG].push(fi);
				continue;
			}
		}
		grupos.push(mem);
	}

	// Grupo 0 (corte principal + rampa frontal) em pedraAbrigo[0] (#d8d0c1); demais em pedraAbrigo[1] (#b5b1a3)
	const claroLch = hexParaOklchLocal(PALETA_V0.pedraAbrigo[0]);
	const medioLch = hexParaOklchLocal(PALETA_V0.pedraAbrigo[1]);
	const tabelaGrupos = [
		{ base: claroLch, dL: -0.020, dH: +4.2, dC: +0.002 },
		{ base: medioLch, dL: +0.024, dH: -4.4, dC: +0.002 },
		{ base: medioLch, dL: +0.014, dH: +4.5, dC: -0.002 },
		{ base: medioLch, dL: -0.018, dH: -4.2, dC: +0.002 },
		{ base: claroLch, dL: -0.028, dH: -4.6, dC: -0.002 },
	];
	const coresGrupo = grupos.map((_, gid) => {
		const g = tabelaGrupos[gid % tabelaGrupos.length];
		return oklchParaCorThree(
			Math.max(0.30, Math.min(0.92, g.base.L + g.dL)),
			Math.max(0.012, g.base.C + g.dC),
			(g.base.h + g.dH + 360) % 360,
		);
	});

	// 6. Emite triângulos não-indexados
	const pos: number[] = [];
	const col: number[] = [];
	for (let t = 0; t < trisIdx.length; t++) {
		const [i0, i1, i2] = trisIdx[t];
		const p0 = pts[i0];
		const p1 = pts[i1];
		const p2 = pts[i2];
		const c = coresGrupo[grupoFac[facDoTri[t]]];
		pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
		col.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b);
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
	geo.computeVertexNormals();

	return {
		geo: modoCor === 'id' ? pintarConstante(geo, CORES_ID.miniMundo) : geo,
		perfilA,
	};
}

/**
 * Pedra facetada à la Isamu Noguchi (R04 · A4 rodada 2):
 * "pedra = bloco baixo assentado no chão + 1 corte plano inclinado que limpa a face"
 * Altura exata = 8,0% H quando escala = 1 (tabela oficial).
 * Base entra 0,3% H no terreno (sem fresta e sem base plana aparente).
 */
export function criarPedra(opcoes: OpcoesPedra): THREE.Object3D {
	const esc = opcoes.escala ?? 1.0;
	const sementeStr = opcoes.semente ?? ficha.id;

	const { geo, perfilA } = construirGeometriaPedra(
		sementeStr,
		esc,
		opcoes.modoCor,
		Boolean(opcoes.sabotagemSemCorte),
	);

	const mat = criarMaterialNatureza({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geo, mat);
	mesh.name = opcoes.nome ?? 'pedra';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	mesh.userData.perfilA = Number(perfilA.toFixed(3));
	mesh.userData.temCorte = !opcoes.sabotagemSemCorte;
	return mesh;
}

/**
 * Entrada oficial do contrato de peça (seção 4 do guia-low-poly.md) para o gate automático.
 */
export function criarPeca(sementePeca: string = ficha.id): THREE.Object3D {
	return criarPedra({
		modoCor: 'v0',
		escala: 1.0,
		semente: sementePeca,
		nome: 'pedra',
	});
}
