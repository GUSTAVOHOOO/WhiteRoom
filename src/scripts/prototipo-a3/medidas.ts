/**
 * Todas as medidas da Vitrine TraceFarm (protótipo A3) em fração de H.
 * H = altura interna do vidro da Vitrine = 1,05 m.
 *
 * Sistema de coordenadas local da Vitrine (origem no centro da planta, y = 0 no topo da base branca):
 * - X: esquerda (-0,55 H) até direita (+0,55 H)
 * - Y: topo da base branca (0,00 H) até tampa interna do vidro (1,00 H)
 * - Z: fundo (-0,425 H) até frente voltada ao visitante (+0,425 H)
 */

export const H = 1.05; // metros

export interface Ponto2D {
	readonly x: number; // em unidades de mundo (fração de H já multiplicada por H quando calculado)
	readonly z: number;
}

export const h = (fracao: number): number => fracao * H;

/** Dimensões estruturais da Vitrine */
export const VITRINE = {
	H,
	larguraVidro: h(1.1),
	alturaVidro: h(1.0),
	profundidadeVidro: h(0.85),
	meiaLarguraVidro: h(0.55),
	meiaProfundidadeVidro: h(0.425),
	folgaTerreno: h(0.02),
	larguraTerreno: h(1.06), // 1,10 - 2 * 0,02
	profundidadeTerreno: h(0.81), // 0,85 - 2 * 0,02
	meiaLarguraTerreno: h(0.53),
	meiaProfundidadeTerreno: h(0.405),
	espessuraArestaVidro: h(0.0055), // barra fina geométrica (sem Line*)
	baseAltura: h(0.12), // 12% H
	baseLargura: h(1.16), // leve aba além do vidro
	baseProfundidade: h(0.91),
	pedestalAltura: 0.7, // 0,70 m fixo para ?base=alta
	plaquetaLargura: h(0.32),
	plaquetaAltura: h(0.045),
	plaquetaProfundidade: h(0.012),
} as const;

/** Chanfro útil para peças fabricadas (0,5–0,8% H) */
export const CHANFRO_FABRICADO = h(0.0055);

/** Alturas dos 3 patamares em curva de nível */
export const PATAMARES = {
	p1: h(0.16),
	p2: h(0.26),
	p3: h(0.38),
} as const;

/** Alturas oficiais da tabela "Peça-régua e medidas relativas" (em metros) */
export const ALTURAS_TABELA = {
	colmeia: h(0.13),
	abrigo: h(0.26),
	arvore: h(0.58),
	pedraGrande: h(0.08),
	degrau: h(0.03),
	passaporte: h(0.34),
	vaoPassaporte: h(0.08),
	base: h(0.12),
	vidro: h(1.0),
	patamar1: PATAMARES.p1,
	patamar2: PATAMARES.p2,
	patamar3: PATAMARES.p3,
} as const;

/** Peça-régua: Colmeia Langstroth brasileira (Embrapa Doc. 351) */
export const COLMEIA = {
	alturaTotal: h(0.13), // 4,5 + 0,8 + 4,0 + 2,5 + 1,2 = 13,0% H
	cavaleteAltura: h(0.045),
	fundoAltura: h(0.008),
	ninhoAltura: h(0.04),
	melgueiraAltura: h(0.025),
	tampaAltura: h(0.012),
	larguraCaixa: h(0.094), // largura total ~10% H com abas da tampa
	profundidadeCaixa: h(0.106), // prof. ~12% H com alvado e tampa
	larguraTampa: h(0.102),
	profundidadeTampa: h(0.116),
	avancoAlvado: h(0.014),
} as const;

/** Casa do Mel rural brasileira (R03) */
export const ABRIGO = {
	alturaTotal: h(0.26),
	larguraTotal: h(0.32), // com beiral de 3% H de cada lado
	profundidadeTotal: h(0.24),
	beiral: h(0.03),
	pilaresAltura: h(0.032),
	lajeAltura: h(0.018),
	corpoAltura: h(0.138),
	frestaAltura: h(0.028),
	telhadoEspessura: h(0.018),
	telhadoInclinacaoDeltaY: h(0.026), // telhado leve inclinado: soma 0.032+0.018+0.138+0.028+0.018+0.026 = 0.260 H
	larguraCorpo: h(0.258),
	profundidadeCorpo: h(0.18),
} as const;

/** Ipê-amarelo (R02) */
export const ARVORE = {
	alturaTotal: h(0.58),
	alturaTronco: h(0.3),
	larguraCopa: h(0.44),
	profundidadeCopa: h(0.36),
} as const;

/** Pedras (R04 Noguchi) e degraus */
export const PEDRA = {
	grandeAltura: h(0.08),
	grandeLargura: h(0.125),
	grandeProfundidade: h(0.105),
	degrauAltura: h(0.03),
	degrauLargura: h(0.092),
	degrauProfundidade: h(0.044),
} as const;

/** Passaporte de origem (Objeto-símbolo, R05/R06) */
export const PASSAPORTE = {
	altura: h(0.34),
	largura: h(0.24),
	espessura: h(0.045),
	vaoLivre: h(0.08),
	/** Posição horizontal sobre o eixo do caminho */
	posX: h(0.015),
	posZ: h(0.0),
	/** Inclinação leve voltada para a luz do sol (+X, +Y, +Z), lida como livro em frente, 3/4 e perfil */
	rotX: -0.11, // ~-6,3° inclina topo levemente para trás: capa pega sol e projeta sombra mais cheia no tampo
	rotY: 0.14, // ~+8,0° voltado para o sol (+X) e revelando o miolo creme + folha #FFE100 na borda direita
	rotZ: -0.11, // ~-6,3° inclinação editorial inspirada na referência 04
	flutuacaoAmplitude: h(0.008), // 0,8% H (<= 1% H)
	flutuacaoCicloSeg: 6.4, // >= 6 s
} as const;

/**
 * Curvas de nível dos 3 patamares no plano XZ (em frações de H).
 * Harmoniza planta e elevação do esquema:
 * - Patamar 1 (16% H): frente-esquerda (água) + frente-centro (início da trilha e primeiras colmeias)
 * - Patamar 2 (26% H): faixa central/esquerda-fundo (Ipê, meio da trilha e arco de colmeias) + quina frente-direita
 * - Patamar 3 (38% H): fundo-direita elevado (Casa do Mel e pedra alta)
 */
export const CURVA_P1_P2_FRAC: readonly [number, number][] = [
	[-0.53, -0.04],
	[-0.32, -0.02],
	[-0.12, 0.05],
	[0.04, 0.14],
	[0.18, 0.27],
	[0.27, 0.405],
];

export const CURVA_P2_P3_FRAC: readonly [number, number][] = [
	[0.09, -0.405],
	[0.09, -0.24],
	[0.12, -0.11],
	[0.24, -0.02],
	[0.39, 0.01],
	[0.53, 0.02],
];

/**
 * Polígono da água rasa no canto frente-esquerdo (~9,6% da planta do terreno),
 * em 2 degraus opacos à la Maya Lin.
 */
export const AGUA_BORDA_FRAC: readonly [number, number][] = [
	[-0.53, 0.405],
	[-0.22, 0.405],
	[-0.23, 0.30],
	[-0.31, 0.22],
	[-0.43, 0.17],
	[-0.53, 0.16],
];

export const AGUA_FUNDO_FRAC: readonly [number, number][] = [
	[-0.53, 0.405],
	[-0.31, 0.405],
	[-0.32, 0.33],
	[-0.40, 0.26],
	[-0.53, 0.24],
];

/**
 * Pontos de controle da Trilha em S (em frações de H), da borda frontal até a porta da Casa do Mel.
 * Traçado desenhado para ficar > 95% desobstruído na câmera de aproximação (18° de cima).
 */
export const TRILHA_PONTOS_FRAC: readonly [number, number][] = [
	[-0.12, 0.398], // Saída do lote na borda frontal (Patamar 1)
	[-0.08, 0.32],
	[-0.03, 0.24],
	[0.01, 0.16], // Pé dos degraus 1 -> 2
	[0.04, 0.09], // Topo dos degraus 1 -> 2 (Patamar 2)
	[0.06, 0.02], // Barriga direita no Patamar 2
	[0.01, -0.05], // Curva central do S no Patamar 2
	[0.05, -0.10], // Pé dos degraus 2 -> 3
	[0.14, -0.10], // Topo dos degraus 2 -> 3 (Patamar 3)
	[0.23, -0.11], // Chegada frente à entrada/varanda da Casa do Mel
];

export const TRILHA_LARGURA = h(0.072);

/** Posições dos 3 marcos de lote (#FFE100) bem ritmados ao longo dos 3 atos da trilha em S */
export const MARCOS_POS_FRAC: readonly { x: number; z: number; rotY: number }[] = [
	{ x: -0.165, z: 0.33, rotY: 0.22 }, // Marco 1 (Patamar 1, saída do lote)
	{ x: -0.045, z: 0.015, rotY: 0.3 }, // Marco 2 (Patamar 2, centro do apiário)
	{ x: 0.245, z: -0.045, rotY: -0.18 }, // Marco 3 (Patamar 3, chegada à Casa do Mel)
];

/** Posições das 5 colmeias Langstroth em arco com leves giros (a primeira mais perto da frente) */
export const COLMEIAS_POS_FRAC: readonly { id: string; x: number; z: number; rotY: number }[] = [
	{ id: 'colmeia-1', x: 0.125, z: 0.30, rotY: -0.24 }, // Mais perto da frente, Patamar 1
	{ id: 'colmeia-2', x: -0.355, z: 0.06, rotY: 0.26 }, // Frente-esquerda após a água, Patamar 1
	{ id: 'colmeia-3', x: -0.15, z: -0.075, rotY: 0.14 }, // Centro-esquerda, Patamar 2
	{ id: 'colmeia-4', x: 0.31, z: 0.155, rotY: -0.32 }, // Direita-centro, Patamar 2
	{ id: 'colmeia-5', x: -0.04, z: -0.275, rotY: 0.10 }, // Fundo-centro, Patamar 2
];

/** Posição do Ipê-amarelo (M1, Patamar 2) — copa inteira dentro do vidro com folga */
export const ARVORE_POS_FRAC = {
	x: -0.34,
	z: -0.16,
	rotY: 0.12,
} as const;

/** Posição da Casa do Mel (M3, Patamar 3) */
export const ABRIGO_POS_FRAC = {
	x: 0.335,
	z: -0.245,
	rotY: 0,
} as const;

/** Pedras assentadas (Noguchi) — grandes (8% H) e apoio, livres de colisão com colmeias */
export const PEDRAS_POS_FRAC: readonly {
	id: string;
	x: number;
	z: number;
	rotY: number;
	escala: number;
	grande: boolean;
}[] = [
	{ id: 'pedra-grande-1', x: -0.23, z: 0.22, rotY: 0.35, escala: 1.0, grande: true }, // Margem da água, 8% H
	{ id: 'pedra-grande-2', x: 0.43, z: -0.055, rotY: -0.52, escala: 1.0, grande: true }, // Patamar 3 frente-dir, 8% H
	{ id: 'pedra-apoio-1', x: -0.475, z: 0.175, rotY: 1.1, escala: 0.62, grande: false }, // Borda esquerda da água
	{ id: 'pedra-apoio-2', x: -0.295, z: -0.21, rotY: -0.8, escala: 0.56, grande: false }, // Pé do Ipê
];

/** Vegetação de apoio: massas baixas (arbustos e tufos >= 0,8% H), rica junto à trilha, calma nas bordas */
export const VEGETACAO_POS_FRAC: readonly {
	tipo: 'arbusto' | 'tufo';
	x: number;
	z: number;
	rotY: number;
	alturaFrac: number;
	larguraFrac: number;
	tom: 0 | 1 | 2;
}[] = [
	// Assentando o Ipê (M1)
	{ tipo: 'arbusto', x: -0.44, z: -0.28, rotY: 0.4, alturaFrac: 0.085, larguraFrac: 0.12, tom: 2 },
	{ tipo: 'arbusto', x: -0.22, z: -0.29, rotY: 1.2, alturaFrac: 0.072, larguraFrac: 0.105, tom: 1 },
	{ tipo: 'tufo', x: -0.42, z: -0.07, rotY: 0.7, alturaFrac: 0.036, larguraFrac: 0.055, tom: 0 },
	// Acompanhando a trilha em S e as colmeias (sem obstruir a trilha nem cruzar colmeias)
	{ tipo: 'tufo', x: -0.19, z: 0.27, rotY: 0.3, alturaFrac: 0.028, larguraFrac: 0.044, tom: 0 },
	{ tipo: 'tufo', x: 0.025, z: 0.32, rotY: 1.4, alturaFrac: 0.026, larguraFrac: 0.042, tom: 1 },
	{ tipo: 'tufo', x: -0.07, z: 0.12, rotY: 2.1, alturaFrac: 0.03, larguraFrac: 0.046, tom: 0 },
	{ tipo: 'tufo', x: 0.17, z: 0.14, rotY: 0.9, alturaFrac: 0.032, larguraFrac: 0.048, tom: 1 },
	{ tipo: 'tufo', x: -0.06, z: -0.15, rotY: 2.6, alturaFrac: 0.03, larguraFrac: 0.046, tom: 0 },
	// Assentando a Casa do Mel (M3) e talude direito
	{ tipo: 'arbusto', x: 0.17, z: -0.34, rotY: 0.5, alturaFrac: 0.078, larguraFrac: 0.11, tom: 2 },
	{ tipo: 'arbusto', x: 0.43, z: 0.25, rotY: 1.7, alturaFrac: 0.065, larguraFrac: 0.095, tom: 1 },
	{ tipo: 'tufo', x: 0.38, z: 0.05, rotY: 0.2, alturaFrac: 0.032, larguraFrac: 0.048, tom: 0 },
	{ tipo: 'tufo', x: 0.28, z: -0.05, rotY: 1.9, alturaFrac: 0.026, larguraFrac: 0.042, tom: 1 },
];

/**
 * Avalia o Z da polilinha monotonicamente crescente em X (curva 1 -> 2).
 */
export function avaliarZCurvaP1P2(xH: number): number {
	const pts = CURVA_P1_P2_FRAC;
	if (xH <= pts[0][0]) return pts[0][1];
	if (xH >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
	for (let i = 0; i < pts.length - 1; i++) {
		const [x0, z0] = pts[i];
		const [x1, z1] = pts[i + 1];
		if (xH >= x0 && xH <= x1) {
			const t = (xH - x0) / (x1 - x0);
			return z0 + (z1 - z0) * t;
		}
	}
	return pts[pts.length - 1][1];
}

/**
 * Verifica se um ponto (xH, zH) está dentro do Patamar 3 (quadrante fundo-direita).
 * A curva P2->P3 desce em Z de -0,405 até +0,02 enquanto avança em X de +0,09 até +0,53.
 */
export function estaNoPatamar3Frac(xH: number, zH: number): boolean {
	if (xH < 0.09 || zH > 0.02) return false;
	const pts = CURVA_P2_P3_FRAC;
	// Para cada segmento onde zH está no intervalo [z0, z1], checa se xH >= x_curva(zH)
	for (let i = 0; i < pts.length - 1; i++) {
		const [x0, z0] = pts[i];
		const [x1, z1] = pts[i + 1];
		if (zH >= z0 && zH <= z1) {
			const t = z1 === z0 ? 0 : (zH - z0) / (z1 - z0);
			const xCurva = x0 + (x1 - x0) * t;
			return xH >= xCurva;
		}
	}
	return false;
}

/**
 * Retorna o número do patamar (1, 2 ou 3) em uma coordenada (x, z) em metros no espaço local da Vitrine.
 */
export function patamarNoPonto(x: number, z: number): 1 | 2 | 3 {
	const xH = x / H;
	const zH = z / H;
	if (estaNoPatamar3Frac(xH, zH)) return 3;
	const zDiv12 = avaliarZCurvaP1P2(xH);
	if (zH <= zDiv12) return 2;
	return 1;
}

/**
 * Retorna a altura exata da superfície do terreno (em metros, acima do topo da base branca)
 * para assentar qualquer peça sem flutuar nem enterrar.
 */
export function alturaTerreno(x: number, z: number): number {
	const p = patamarNoPonto(x, z);
	if (p === 3) return PATAMARES.p3;
	if (p === 2) return PATAMARES.p2;
	return PATAMARES.p1;
}
