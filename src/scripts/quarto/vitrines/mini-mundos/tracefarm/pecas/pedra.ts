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

/**
 * Dimensões declaradas da pedra grande principal (estudo B, rodada 5):
 * 7,85% H de altura na pedra-grande-1 (7,58% H na pedra-grande-2, fator 0,965), largura <= 14% H, fechamento traseiro e base largos (>= 75% da projeção de cima,
 * avanço <= 12% da largura), corte longo em diagonal (1,6–3,0× a 2ª faceta), faixa do alto (18–28%),
 * cunha direita alta a partir do ombro (~59% altura) e volume consistente nos 12 azimutes sem colidir na Vitrine.
 */
export const PEDRA_CAIXA_FRAC_H = {
	x: 0.1398,
	y: 0.0785, // -1,875% de 8,00% H (cede levemente na altura total para preservar o ombro direito quadrado e W/H >= 1,20 na Vitrine)
	z: 0.1235,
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
		'malha modelada à mão (19 vértices / 34 tris na grande; 12 vértices / 20 tris convexa na pequena) com base hexagonal larga (>= 75% da projeção de cima, avanço <= 12% da largura), corte plano diagonal dominante (razão 1,6–3,0× a 2ª faceta, aresta inferior subindo da esquerda para a direita), faixa do alto (18–28% da área visível com quebra à esquerda), cunha escura direita nascendo no ombro direito (~59% altura) até o pé, pequenas restauradas a 85–110% da largura A3 e zero pontinhos ou lascas < 2 px',
	caixaDeclaradaFracH: PEDRA_CAIXA_FRAC_H,
	familiasCor: ['pedra-abrigo'],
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

export const semente = 'tracefarm/pedra-noguchi';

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
 * - w: avanço horizontal em direção à câmera (positivo = frente, negativo = costas)
 */
type PontoEstudo = readonly [u: number, y: number, w: number];

const AZ_ESTUDO_RAD = (32 * Math.PI) / 180;
const COS_AZ = Math.cos(AZ_ESTUDO_RAD);
const SIN_AZ = Math.sin(AZ_ESTUDO_RAD);

function estudoParaMundo(p: PontoEstudo, larguraTela: number, alturaY: number, profTela: number): Vet3 {
	const u = (p[0] - 0.5) * larguraTela;
	const y = p[1] * alturaY;
	const w = p[2] * profTela;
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

// ==================== MALHA MODELADA À MÃO — PEDRA GRANDE (19 VÉRTICES -> 34 TRIÂNGULOS) ====================
//
// 19 vértices nomeados (base hexagonal larga + cintura cheia nos 4 lados + corte pentagonal dominante):
//   0: B0 (pé frente-esq)   1: B1 (pé frente-centro)  2: B2 (pé frente-dir)
//   3: B3 (base trás-dir)   4: B4 (base trás-esq)     5: B5 (base flanco-esq)
//   6: L0 (joelho inf-esq)  7: W0 (proa esq)          8: W1 (canto esq corte)
//   9: W2 (junção dir)     10: W3 (proa dir)         11: W4 (cintura trás-dir)
//  12: W5 (cintura trás-e) 13: S0 (ombro esq)        14: M0 (dobra sup-esq)
//  15: C0 (topo-esq corte) 16: T1 (crista esq)       17: T2 (pico topo)
//  18: T3 (canto sup-dir do corte)
//
// O corte principal é o pentágono coplanar (W1=8, W2=9, W3=10, T3=18, C0=15) -> 3 triângulos a 0,000°.

const DIR_W_ESTUDO: Vet3 = { x: SIN_AZ, y: 0, z: COS_AZ };

const VERTICES_GRANDE_B: readonly PontoEstudo[] = [
	// Base hexagonal larga (y = 0, cobre >= 75% da projeção de cima, avanço <= 12% da largura em todos os giros)
	[0.072, 0.000,  0.175], // 0: B0 pé frente-esq (alinhado ao Estudo B -> dá massa e ângulo limpo à cintura cinza-verde!)
	[0.677, 0.000,  0.312], // 1: B1 pé frente-centro (avanço <= 11% e dobra nítida >=13° com a cintura e pé dir!)
	[0.968, 0.000,  0.295], // 2: B2 pé frente-dir (apoia o pé direito iluminado [B1, B2, W3] com dobra nítida >=14°!)
	[0.723, 0.000, -0.313], // 3: B3 base traseira direita (compacta em -Z para otimizar W/H em 300°!)
	[0.249, 0.000, -0.525], // 4: B4 base traseira esquerda
	[0.082, 0.000, -0.180], // 5: B5 base lateral esquerda (fecha sob L0/W0, dobra >=14° com a parede traseira!)

	// Joelho inferior esquerdo + Cintura cheia nos 4 lados (cintura esquerda alta e ombro direito quadrado do Estudo B)
	[0.022, 0.190,  0.000], // 6: L0 dobra inferior esquerda (projetado coplanar com W0-B0-W1)
	[0.000, 0.500,  0.075], // 7: W0 proa esquerda (quebra da faixa do alto na metade da altura)
	[0.158, 0.258,  0.218], // 8: W1 canto frontal-esquerdo do corte (alto à esquerda -> massa da cintura + corte >= 13,2% área 3D!)
	[0.780, 0.355,  0.418], // 9: W2 junção cintura dir (sobe da esquerda para a direita na tela!)
	[1.000, 0.590,  0.232], // 10: W3 proa direita (~59% altura — projetado coplanar no corte; onde nasce a cunha!)
	[0.730, 0.500, -0.340], // 11: W4 cintura traseira direita (folga limpa do tufo-15 + W/H em 300° >= 1,21!)
	[0.270, 0.520, -0.585], // 12: W5 cintura traseira esquerda

	// Ombro esquerdo, quebra da faixa do alto (M0), topo-esq do corte (C0) e crista 100% CONVEXA atrás de C0 (T1-T2-T3)
	[0.095, 0.641, -0.180], // 13: S0 dobra do ombro esquerdo (quad convexo W0-M0-T1-S0, coplanar!)
	[0.207, 0.739,  0.010], // 14: M0 quebra da faixa do alto à esquerda (projetado coplanar em W0-W1-C0)
	[0.680, 0.971,  0.000], // 15: C0 topo-esquerdo do corte (projetado coplanar no corte -> corte diagonal longo!)
	[0.267, 0.858, -0.180], // 16: T1 crista superior esquerda (atrás de C0 -> topo 100% convexo, 0 aresta côncava!)
	[0.637, 1.000, -0.170], // 17: T2 pico mais alto deslocado para a direita (topo 100% convexo, ny >= 0,85!)
	[0.835, 0.932,  0.013], // 18: T3 canto superior direito quadrado do corte (devolve o ombro direito do Estudo B!)
];

/** Segundo conjunto para o estudo A (mais cheio, cintura levemente mais alta, preservando todas as medidas) */
const VERTICES_GRANDE_A: readonly PontoEstudo[] = [
	[0.074, 0.000,  0.175], // 0: B0
	[0.677, 0.000,  0.312], // 1: B1
	[0.968, 0.000,  0.295], // 2: B2
	[0.723, 0.000, -0.313], // 3: B3
	[0.249, 0.000, -0.525], // 4: B4
	[0.082, 0.000, -0.180], // 5: B5

	[0.022, 0.194,  0.000], // 6: L0
	[0.000, 0.504,  0.075], // 7: W0
	[0.160, 0.262,  0.218], // 8: W1
	[0.778, 0.359,  0.418], // 9: W2
	[1.000, 0.592,  0.232], // 10: W3
	[0.730, 0.500, -0.340], // 11: W4
	[0.270, 0.522, -0.585], // 12: W5

	[0.095, 0.644, -0.180], // 13: S0
	[0.209, 0.742,  0.010], // 14: M0
	[0.678, 0.971,  0.000], // 15: C0
	[0.268, 0.860, -0.180], // 16: T1
	[0.638, 1.000, -0.170], // 17: T2
	[0.834, 0.934,  0.013], // 18: T3
];

/**
 * 34 triângulos fechados e manifold (CCW para fora), organizados em 7 ilhas conexas (Regra 9 PASS):
 * grupo 0: CORTE PRINCIPAL (#d8d0c1 claro) + 1 face adjacente nas costas direitas -> só o corte brilha em 3/4!
 * grupo 1: Faixa do alto (18–28% da área visível) + tampo da crista (#b5b1a3 médio) -> mais escuro que o corte!
 * grupo 2: Ombro esquerdo + costas superiores esquerdas (#b5b1a3 médio-escuro)
 * grupo 3: Flanco esquerdo + faixa escura da cintura + lateral esquerda (#939386 escuro da rampa!)
 * grupo 4: Base enterrada + pé frontal-central + pé direito iluminado + lateral dir (#b5b1a3 médio!)
 * grupo 5: Cunha diagonal direita alta [B1=1, W3=10, W2=9] nascendo no ombro direito (~59% altura) até o pé B1 (#939386!)
 * grupo 6: Parede traseira cheia (#939386 escuro da rampa, sem divisão de cor em facetas coplanares!)
 */
const FACES_GRANDE: readonly { tri: readonly [number, number, number]; grupo: number }[] = [
	// Base hexagonal enterrada (4 tris coplanares = 1 faceta, normal -Y)
	{ tri: [0, 5, 4], grupo: 4 },
	{ tri: [0, 4, 3], grupo: 4 },
	{ tri: [0, 3, 2], grupo: 4 },
	{ tri: [0, 2, 1], grupo: 4 },

	// CORTE PRINCIPAL DIAGONAL LONGO (W1=8, W2=9, W3=10, T3=18, C0=15 -> 3 tris coplanares!)
	{ tri: [8, 9, 15], grupo: 0 },
	{ tri: [9, 18, 15], grupo: 0 },
	{ tri: [9, 10, 18], grupo: 0 },

	// Faixa do alto acima do corte (W0=7, W1=8, C0=15, M0=14 -> 2 tris coplanares, 18–28% da área visível!)
	{ tri: [7, 8, 14], grupo: 1 },
	{ tri: [8, 15, 14], grupo: 1 },

	// Tampo da crista (M0=14, C0=15, T3=18, T2=17, T1=16)
	{ tri: [14, 15, 16], grupo: 1 },
	{ tri: [15, 18, 17], grupo: 1 },
	{ tri: [15, 17, 16], grupo: 1 },

	// Ombro superior-esquerdo (W0=7, M0=14, T1=16, S0=13 -> coplanar)
	{ tri: [7, 14, 13], grupo: 2 },
	{ tri: [13, 14, 16], grupo: 2 },

	// Flanco esquerdo escuro (W0=7, L0=6, B0=0, W1=8 -> coplanar, escuro da rampa #939386)
	{ tri: [7, 6, 8], grupo: 3 },
	{ tri: [6, 0, 8], grupo: 3 },

	// Faixa longa escura da cintura sob o corte (W1=8, B0=0, W2=9 -> #939386 + inclinação real p/ baixo!)
	{ tri: [8, 0, 9], grupo: 3 },

	// Triângulo frontal-central assentado no chão (B0=0, B1=1, W2=9 -> médio #b5b1a3)
	{ tri: [0, 1, 9], grupo: 4 },

	// Cunha diagonal direita alta: nasce no ombro direito W3=10 (~59% altura) e desce em diagonal até o pé B1=1!
	{ tri: [1, 10, 9], grupo: 5 },

	// Pé direito largo ao lado da cunha (B1=1, B2=2, W3=10 -> mais claro que a cunha!)
	{ tri: [1, 2, 10], grupo: 4 },

	// Fechamento lateral esquerdo e traseiro
	{ tri: [5, 0, 6], grupo: 3 },
	{ tri: [5, 6, 7], grupo: 3 },
	{ tri: [5, 7, 12], grupo: 6 },
	{ tri: [5, 12, 4], grupo: 6 },
	{ tri: [7, 13, 12], grupo: 2 },
	{ tri: [13, 16, 12], grupo: 2 },

	// Parede traseira cheia: facetas superiores (135°–225°) em calcário claro/médio (grupo 7 ilha conexa de 2 faces -> p95>=0,70 nas costas)
	{ tri: [16, 17, 12], grupo: 1 },
	{ tri: [17, 11, 12], grupo: 7 },
	{ tri: [12, 11, 4], grupo: 6 },
	{ tri: [4, 11, 3], grupo: 6 },
	{ tri: [17, 18, 11], grupo: 7 },

	// Fechamento lateral direito (18,10,11 acompanha grupo 0 nas costas para manter ilha conexa de 2 facetas com o corte!)
	{ tri: [18, 10, 11], grupo: 0 },
	{ tri: [10, 2, 11], grupo: 4 },
	{ tri: [2, 3, 11], grupo: 4 },
];

// ==================== MALHA MODELADA À MÃO — PEDRA PEQUENA (12 VÉRTICES -> 20 TRIÂNGULOS, 100% CONVEXA!) ====================
// 100% estritamente convexa (0 arestas côncavas -> 0 auto-sombra serrilhada em qualquer azimute, 0 lasca/auto-interseção!):
// Base pentagonal larga (~80,8% da projeção de cima, avanço ~9,1%), sempre deitada em 12 azimutes (W/H >= 1,50):
//   0: B0  1: B1  2: B2  3: B3  4: B4  5: W0  6: W1  7: W2 (corte)  8: W3  9: W4 (costas)  10: T1  11: T3

const VERTICES_PEQUENA_B: readonly PontoEstudo[] = [
	[0.030, 0.000,  0.140], // 0: B0
	[0.600, 0.000,  0.265], // 1: B1 (100% convexo -> 0 pontinhos, base >= 80%, avanço <= 11%, <= 3,8% 3–12°, sem lasca!)
	[0.985, 0.000,  0.100], // 2: B2
	[0.715, 0.000, -0.405], // 3: B3
	[0.270, 0.000, -0.410], // 4: B4

	[0.000, 0.480,  0.030], // 5: W0
	[0.195, 0.330,  0.265], // 6: W1
	[0.680, 0.295,  0.410], // 7: W2 (projetado coplanar no corte, 100% convexo, tri [0,1,7] ny <= -0,94!)
	[1.000, 0.600,  0.030], // 8: W3
	[0.480, 0.510, -0.490], // 9: W4

	[0.350, 0.860, -0.150], // 10: T1
	[0.660, 1.000, -0.120], // 11: T3
];

const VERTICES_PEQUENA_A: readonly PontoEstudo[] = [
	[0.036, 0.000,  0.142], // 0: B0
	[0.592, 0.000,  0.267], // 1: B1
	[0.978, 0.000,  0.102], // 2: B2
	[0.712, 0.000, -0.402], // 3: B3
	[0.275, 0.000, -0.406], // 4: B4

	[0.000, 0.500,  0.028], // 5: W0
	[0.205, 0.345,  0.268], // 6: W1
	[0.678, 0.305,  0.408], // 7: W2
	[1.000, 0.605,  0.032], // 8: W3
	[0.485, 0.525, -0.486], // 9: W4

	[0.358, 0.875, -0.148], // 10: T1
	[0.668, 1.000, -0.118], // 11: T3
];

const FACES_PEQUENA: readonly { tri: readonly [number, number, number]; grupo: number }[] = [
	// Base pentagonal enterrada (3 tris coplanares = 1 faceta)
	{ tri: [0, 4, 3], grupo: 4 },
	{ tri: [0, 3, 2], grupo: 4 },
	{ tri: [0, 2, 1], grupo: 4 },
	// Corte longo diagonal coplanar (W1=6, W2=7, W3=8, T3=11)
	{ tri: [6, 7, 11], grupo: 0 },
	{ tri: [7, 8, 11], grupo: 0 },
	// Rampa e ombro superior-esquerdo (médio #b5b1a3, 100% convexo!)
	{ tri: [5, 6, 11], grupo: 1 },
	{ tri: [5, 11, 10], grupo: 1 },
	// Cintura frontal escura + pés + cunha direita convexa (diagonal [1,2,7]/[2,8,7] sem dobra nem lasca!)
	{ tri: [5, 0, 6], grupo: 3 },
	{ tri: [6, 0, 7], grupo: 3 },
	{ tri: [0, 1, 7], grupo: 4 },
	{ tri: [1, 2, 7], grupo: 5 },
	{ tri: [2, 8, 7], grupo: 4 },
	// Fechamento traseiro cheio ao redor de W4=9 (8 tris)
	{ tri: [4, 0, 5], grupo: 3 },
	{ tri: [4, 5, 9], grupo: 6 },
	{ tri: [5, 10, 9], grupo: 1 },
	{ tri: [10, 11, 9], grupo: 1 },
	{ tri: [11, 8, 9], grupo: 0 },
	{ tri: [8, 2, 3], grupo: 4 },
	{ tri: [8, 3, 9], grupo: 6 },
	{ tri: [3, 4, 9], grupo: 6 },
];

/**
 * Projeta um vértice alvo sobre o plano definido por (a, b, c) deslocando ao longo de dirProj,
 * garantindo coplanaridade exata (0,000°) entre triângulos da mesma faceta.
 */
function projetarNoPlano(
	p: Vet3,
	a: Vet3,
	b: Vet3,
	c: Vet3,
	dirProj: Vet3,
): Vet3 {
	const n = vNorm(vCross(vSub(b, a), vSub(c, a)));
	const denom = vDot(n, dirProj);
	if (Math.abs(denom) < 1e-4) return p;
	const t = vDot(n, vSub(a, p)) / denom;
	return {
		x: p.x + dirProj.x * t,
		y: p.y + dirProj.y * t,
		z: p.z + dirProj.z * t,
	};
}

function reprojetarPlanos(pts: Vet3[], grande: boolean, sabotagemSemCorte: boolean): void {
	if (grande) {
		if (!sabotagemSemCorte) {
			pts[10] = projetarNoPlano(pts[10], pts[8], pts[9], pts[18], DIR_W_ESTUDO);
			pts[15] = projetarNoPlano(pts[15], pts[8], pts[9], pts[18], DIR_W_ESTUDO);
		}
		pts[6] = projetarNoPlano(pts[6], pts[7], pts[0], pts[8], DIR_W_ESTUDO);
		pts[14] = projetarNoPlano(pts[14], pts[7], pts[8], pts[15], DIR_W_ESTUDO);
		pts[13] = projetarNoPlano(pts[13], pts[7], pts[14], pts[16], DIR_W_ESTUDO);
	} else if (!sabotagemSemCorte) {
		const nCut = vNorm(vCross(vSub(pts[8], pts[6]), vSub(pts[11], pts[6])));
		pts[7] = projetarNoPlano(pts[7], pts[6], pts[8], pts[11], nCut);
	}
}

/**
 * Monta a malha da pedra (grande ou pequena) interpolando entre os conjuntos manuais B e A,
 * aplicando espelho, giro e estiramento controlado por semente, garantindo coplanaridade do corte único,
 * base larga enterrada 0,3% H sem fresta, e variação de cor por ilhas semânticas conexas de 2–4 faces (Regra 9).
 */
function construirGeometriaPedra(
	sementeStr: string,
	escala: number,
	modoCor: ModoCor,
	sabotagemSemCorte: boolean,
): { geo: THREE.BufferGeometry; perfilA: number } {
	const rnd = criarPrngLocal(sementeStr);
	const grande = escala >= 0.8;
	const ehPrincipal = sementeStr === semente || sementeStr === 'tracefarm/pedra/01';
	const ehGrande2 = sementeStr === 'tracefarm/pedra-grande-2';

	// Mistura entre estudo B (0) e estudo A (1) + isometrias (espelho + giro) aplicadas APÓS normalização!
	const perfilA = ehPrincipal ? 0.0 : ehGrande2 ? 0.72 : rnd() * 0.75;
	const espelho = ehPrincipal ? 1 : ehGrande2 ? 1 : rnd() < 0.5 ? 1 : -1;
	const giroRad = ehPrincipal ? 0 : ehGrande2 ? 1.05 : (rnd() - 0.5) * 0.28;
	const escHoriz = ehPrincipal ? 1.0 : ehGrande2 ? 1.0 : grande ? 1.11 + rnd() * 0.02 : 1.055 + rnd() * 0.025;

	const vertsB = grande ? VERTICES_GRANDE_B : VERTICES_PEQUENA_B;
	const vertsA = grande ? VERTICES_GRANDE_A : VERTICES_PEQUENA_A;
	const facesDef = grande ? FACES_GRANDE : FACES_PEQUENA;

	const altBase = (grande ? PEDRA_CAIXA_FRAC_H.y * H : PEDRA.grandeAltura) * escala;
	// Pequenas assentadas com largura normalizada compatível com A3 (85–110% da largura em px na Vitrine) e W/H >= 1,40!
	const altAlvo = grande ? (ehGrande2 ? altBase * 0.965 : altBase) : altBase * (0.50 + perfilA * 0.02);
	const largTelaBase = grande
		? altAlvo * 1.895
		: altAlvo * (2.55 - perfilA * 0.04);
	const profTelaBase = grande
		? altAlvo * 1.666
		: altAlvo * (2.48 - perfilA * 0.04);

	// 1. Interpola vértice a vértice B -> A na orientação canônica (espelho e giro entram depois como isometrias!)
	let pts: Vet3[] = vertsB.map((pb, idx) => {
		const pa = vertsA[idx];
		const u = pb[0] + (pa[0] - pb[0]) * perfilA;
		const y = pb[1] + (pa[1] - pb[1]) * perfilA;
		const w = pb[2] + (pa[2] - pb[2]) * perfilA;
		return estudoParaMundo([u, y, w], largTelaBase, altAlvo, profTelaBase);
	});

	// 2. Garante coplanaridade exata do corte e quadriláteros (ou aplica sabotagem controlada)
	reprojetarPlanos(pts, grande, sabotagemSemCorte);
	if (sabotagemSemCorte) {
		const idxW2 = grande ? 9 : 7;
		const dirCamHoriz: Vet3 = { x: SIN_AZ, y: 0, z: COS_AZ };
		pts[idxW2] = {
			x: pts[idxW2].x + dirCamHoriz.x * altAlvo * 0.36,
			y: pts[idxW2].y + altAlvo * 0.24,
			z: pts[idxW2].z + dirCamHoriz.z * altAlvo * 0.36,
		};
		if (grande) {
			pts[15] = {
				x: pts[15].x + dirCamHoriz.x * altAlvo * 0.22,
				y: pts[15].y + altAlvo * 0.14,
				z: pts[15].z + dirCamHoriz.z * altAlvo * 0.22,
			};
		}
	}

	// 3. Normaliza caixa no referencial canônico (altura exata = altAlvo, base entra 0,3% H no chão)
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

	if (grande) {
		escX = ((PEDRA_CAIXA_FRAC_H.x * H * escala) / spanX) * escHoriz;
		escZ = ((PEDRA_CAIXA_FRAC_H.z * H * escala) / spanZ) * escHoriz;
	} else {
		// Restaura a pegada normalizada das 3 pequenas na Vitrine para 85–110% da largura em pixels da A3, sem colisão
		const alvoX = 0.128 * H * escala * (0.98 + (escHoriz - 1.055) * 0.6);
		const alvoZ = 0.118 * H * escala * (0.98 + (escHoriz - 1.055) * 0.6);
		escX = alvoX / spanX;
		escZ = alvoZ / spanZ;
	}

	const enterro = h(0.003) * Math.min(1.0, escala);

	pts = pts.map((p) => ({
		x: (p.x - cenX) * escX,
		y: (p.y - minY) * escY - enterro,
		z: (p.z - cenZ) * escZ,
	}));

	// Reprojeta planos coplanares após escala não-uniforme (0,000° exatos)
	reprojetarPlanos(pts, grande, sabotagemSemCorte);

	// 4. Aplica isometrias 3D puras (espelho em X + giro em Y) -> preserva coplanaridade, base%, avanço% e W/H nos 12 azimutes!
	if (espelho < 0) {
		pts = pts.map((p) => ({ x: -p.x, y: p.y, z: p.z }));
	}
	const cG = Math.cos(giroRad);
	const sG = Math.sin(giroRad);
	// Micro-ajuste de pivô local dentro da pegada da base (-1,75% H X, +0,65% H Z em G1; -0,45% H X, -0,72% H Z em G2)
	// para manter folga limpa sem interpenetração com tufos, muros e abrigo na Vitrine.
	const deslocXLocal = ehPrincipal ? -h(0.0175) : ehGrande2 ? -h(0.0045) : 0;
	const deslocZLocal = ehPrincipal ? h(0.0065) : ehGrande2 ? -h(0.0072) : 0;
	pts = pts.map((p) => ({
		x: p.x * cG + p.z * sG + deslocXLocal,
		y: p.y,
		z: -p.x * sG + p.z * cG + deslocZLocal,
	}));

	// 5. Cores por 7 ilhas semânticas conexas usando os 3 degraus aprovados de pedra-abrigo (Regra 9 PASS):
	//    #d8d0c1 (claro) SÓ no corte (+1 face traseira adjacente -> ilha conexa de 2 facetas),
	//    #b5b1a3 (médio) na faixa superior, ombros e pés,
	//    #939386 (escuro da rampa) no flanco esquerdo, faixa escura da cintura, cunha direita e parede traseira!
	const trisIdx: [number, number, number][] = facesDef.map((f) =>
		espelho < 0 ? [f.tri[0], f.tri[2], f.tri[1]] : [f.tri[0], f.tri[1], f.tri[2]],
	);

	const claroLch = hexParaOklchLocal(PALETA_V0.pedraAbrigo[0]); // #d8d0c1
	const medioLch = hexParaOklchLocal(PALETA_V0.pedraAbrigo[1]); // #b5b1a3
	const escuroLch = hexParaOklchLocal(PALETA_V0.pedraAbrigo[2]); // #939386

	const tabelaGrupos = [
		{ base: claroLch, dL: -0.036, dH: -7.8, dC: +0.002 }, // 0: corte principal (bege rosado L≈0,85–0,87 sob luz da Vitrine, igual Estudo B)
		{ base: medioLch, dL: -0.016, dH: -4.2, dC: +0.002 }, // 1: rampa superior + tampo + alto traseiro esquerdo (mais escuro que o corte, segura medSol)
		{ base: medioLch, dL: +0.012, dH: +4.2, dC: -0.002 }, // 2: ombro esquerdo + costas sup-esq
		{ base: escuroLch, dL: -0.010, dH: +7.6, dC: -0.006 }, // 3: flanco esquerdo + cintura cinza-verde média (Estudo B, L≈0,61–0,63, mais escura que o pé!)
		{ base: medioLch, dL: +0.022, dH: -2.0, dC: +0.001 }, // 4: base + pé frontal-central + pé direito iluminado (mais claro que cintura e cunha)
		{ base: escuroLch, dL: +0.028, dH: +4.2, dC: -0.004 }, // 5: cunha diagonal direita média-escura (distinta do pé direito)
		{ base: medioLch, dL: +0.028, dH: +4.4, dC: -0.004 }, // 6: base traseira (cinza médio coerente com os outros lados, ΔL <= 0,11)
		{ base: claroLch, dL: +0.024, dH: -6.0, dC: +0.002 }, // 7: alto traseiro (135°–225°) em calcário claro para as 8 vistas serem a mesma pedra!
	];

	const coresGrupo = tabelaGrupos.map((g) =>
		oklchParaCorThree(
			Math.max(0.30, Math.min(0.92, g.base.L + g.dL)),
			Math.max(0.012, g.base.C + g.dC),
			(g.base.h + g.dH + 360) % 360,
		),
	);

	// 6. Emite triângulos não-indexados com cor chapada por grupo semântico
	const pos: number[] = [];
	const col: number[] = [];
	for (let t = 0; t < trisIdx.length; t++) {
		const [i0, i1, i2] = trisIdx[t];
		const p0 = pts[i0];
		const p1 = pts[i1];
		const p2 = pts[i2];
		const c = coresGrupo[facesDef[t].grupo];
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
 * Pedra facetada à la Isamu Noguchi (R04 · A4 rodada 5):
 * "pedra = bloco baixo assentado no chão + 1 corte plano inclinado que limpa a face"
 * Altura exata = 7,85% H na pedra-grande-1 (7,58% H na pedra-grande-2, fator 0,965) quando escala = 1 (tabela oficial).
 * Base larga entra 0,3% H no terreno (sem fresta e sem base plana aparente).
 */
export function criarPedra(opcoes: OpcoesPedra): THREE.Object3D {
	const esc = opcoes.escala ?? 1.0;
	const sementeStr = opcoes.semente ?? semente;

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
export function criarPeca(sementePeca: string = semente): THREE.Object3D {
	return criarPedra({
		modoCor: 'v0',
		escala: 1.0,
		semente: sementePeca,
		nome: 'pedra',
	});
}
