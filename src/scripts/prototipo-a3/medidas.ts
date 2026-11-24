/**
 * Todas as medidas da Vitrine TraceFarm (protótipo A3 — rodada 2) em fração de H.
 * H = altura interna do vidro da Vitrine = 1,05 m.
 *
 * Sistema de coordenadas local da Vitrine (origem no centro da planta, y = 0 no topo da base branca):
 * - X: esquerda (-0,55 H) até direita (+0,55 H)
 * - Y: topo da base branca (0,00 H) até tampa interna do vidro (1,00 H)
 * - Z: fundo (-0,425 H) até frente voltada ao visitante (+0,425 H)
 */

export const H = 1.05; // metros

export interface Ponto2D {
	readonly x: number;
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
	baseLargura: h(1.16),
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
	fundoAgua: h(0.104), // fundo de terra sob o bolsão rebaixado de água
	aguaDegrau1: h(0.118), // degrau fundo da lâmina de água
	aguaSuperficie: h(0.132), // lâmina rasa rebaixada 2,8% H abaixo da margem P1
} as const;

/** Alturas oficiais da tabela "Peça-régua e medidas relativas" (em metros) */
export const ALTURAS_TABELA = {
	colmeia: h(0.13),
	abrigo: h(0.26),
	arvore: h(0.58),
	arvoreSecundariaMax: h(0.28),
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
	larguraCaixa: h(0.094),
	profundidadeCaixa: h(0.106),
	larguraTampa: h(0.102),
	profundidadeTampa: h(0.116),
	avancoAlvado: h(0.014),
} as const;

/** Casa do Mel rural brasileira (R03) */
export const ABRIGO = {
	alturaTotal: h(0.26),
	larguraTotal: h(0.32), // com beiral de 3% H
	profundidadeTotal: h(0.24),
	beiral: h(0.03),
	pilaresAltura: h(0.032),
	lajeAltura: h(0.018),
	corpoAltura: h(0.138),
	frestaAltura: h(0.028),
	telhadoEspessura: h(0.018),
	telhadoInclinacaoDeltaY: h(0.026),
	larguraCorpo: h(0.258),
	profundidadeCorpo: h(0.18),
} as const;

/** Ipê-amarelo principal (R02) e segunda árvore pequena atrás da Casa do Mel */
export const ARVORE = {
	alturaTotal: h(0.58),
	alturaTronco: h(0.3),
	larguraCopa: h(0.44),
	profundidadeCopa: h(0.36),
	secundariaAltura: h(0.275), // <= 28% H, fechando a direita acima e ao lado do telhado da Casa
	secundariaLarguraCopa: h(0.19),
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
	posX: h(0.02),
	posZ: h(0.0),
	/**
	 * Orientação de exposição: com a capa aberta 13° em torno da lombada esquerda,
	 * rotY = +4° deixa a câmera de aproximação (12°) enxergar DIRETAMENTE a abertura do livro
	 * (miolo creme + folha fina #FFE100 escapando) enquanto a capa frontal segue iluminada
	 * pelo sol frontal (ΔE OKLab <= 0,05 de #27553b).
	 */
	rotX: -0.09,
	rotY: 0.07,
	rotZ: -0.1,
	aberturaCapaRad: (13 * Math.PI) / 180, // capa frontal entreaberta 13°
	flutuacaoAmplitude: h(0.008), // 0,8% H (<= 1% H)
	flutuacaoCicloSeg: 6.4, // >= 6 s
} as const;

/**
 * Curvas de nível orgânicas com bojos e reentrâncias (sem bloco angular avançado na frente-direita).
 * - Patamar 1 (16% H): toda a faixa frontal, com bolsão rebaixado de água na esquerda e início da trilha no centro-frente
 * - Patamar 2 (26% H): faixa intermediária larga com talude na esquerda, recorte para Escada 1 no centro-direita e muro baixo na direita
 * - Patamar 3 (38% H): platô superior acolhendo o par de colmeias do alto, a Casa do Mel e a segunda árvore pequena ao fundo-direita
 */
export const CURVA_P1_P2_FRAC: readonly [number, number][] = [
	[-0.53, 0.0],
	[-0.38, 0.02],
	[-0.22, -0.01],
	[-0.08, 0.05],
	[0.05, 0.14], // recorte da Escada 1
	[0.21, 0.19], // bojo natural do platô direito
	[0.39, 0.21],
	[0.53, 0.16], // encontra o corte lateral direito naturalmente
];

export const CURVA_P2_P3_FRAC: readonly [number, number][] = [
	[-0.1, -0.405],
	[-0.1, -0.2], // abraça o par superior de colmeias
	[0.02, -0.15], // recorte da Escada 2
	[0.16, -0.09], // frente do terraço da Casa do Mel
	[0.31, -0.04],
	[0.44, -0.01],
	[0.53, -0.02],
];

/**
 * Bolsão rebaixado de água no canto frente-esquerdo (~9,5% da planta do terreno),
 * recortado do Patamar 1, com margem de terra/pedra e lâmina fina no corte do vidro.
 */
export const AGUA_BOLSAO_FRAC: readonly [number, number][] = [
	[-0.53, 0.405],
	[-0.21, 0.405],
	[-0.23, 0.31],
	[-0.3, 0.23],
	[-0.41, 0.19],
	[-0.53, 0.18],
];

export const AGUA_FUNDO_FRAC: readonly [number, number][] = [
	[-0.53, 0.405],
	[-0.31, 0.405],
	[-0.32, 0.33],
	[-0.4, 0.27],
	[-0.53, 0.25],
];

/**
 * Traçado contínuo da Trilha em S (em frações de H), largo na frente (9,6% H) afinando até 6,2% H na Casa do Mel.
 * S amplo que usa a largura da Vitrine, da borda frontal (alinhada à plaqueta) até a porta da Casa do Mel,
 * 100% desobstruído na câmera de aproximação.
 */
export const TRILHA_ATO1_FRAC: readonly [number, number][] = [
	[-0.04, 0.404], // Chega perpendicularmente na borda frontal (alinhada à plaqueta!)
	[-0.005, 0.35],
	[0.105, 0.295], // S amplo para a direita na frente
	[0.155, 0.245], // Pé da Escada 1
];

export const TRILHA_ESCADA1 = {
	inicio: [0.155, 0.245] as readonly [number, number],
	fim: [0.095, 0.105] as readonly [number, number],
	yBase: PATAMARES.p1,
	yTopo: PATAMARES.p2,
	numDegraus: 3, // 3 degraus de 3% H + soleira no patamar
	larguraInicioFrac: 0.086,
	larguraFimFrac: 0.08,
} as const;

export const TRILHA_ATO2_FRAC: readonly [number, number][] = [
	[0.095, 0.105], // Saída da Escada 1 no Patamar 2
	[0.04, 0.025], // Recuado com folga dentro do Patamar 2
	[-0.028, -0.025], // Barriga esquerda do S no centro da Vitrine
	[0.01, -0.068], // Alinha frontalmente ao pé da Escada 2
];

export const TRILHA_ESCADA2 = {
	inicio: [0.01, -0.068] as readonly [number, number],
	fim: [0.125, -0.155] as readonly [number, number], // Sobe em diagonal para trás-direita: degraus 100% visíveis de frente!
	yBase: PATAMARES.p2,
	yTopo: PATAMARES.p3,
	numDegraus: 4, // 4 × 3% H = 12% H (26% -> 38% H exatos)
	larguraInicioFrac: 0.072,
	larguraFimFrac: 0.066,
} as const;

export const TRILHA_ATO3_FRAC: readonly [number, number][] = [
	[0.125, -0.155], // Saída da Escada 2 no Patamar 3
	[0.185, -0.165],
	[0.24, -0.165], // Porta / varanda da Casa do Mel
];

export const TRILHA_LARGURA_INICIO = h(0.096); // 9,6% H na frente (meta 8–10% H)
export const TRILHA_LARGURA_FIM = h(0.062); // 6,2% H em cima (meta ~6% H)

/** 3 Marcos de lote (placas baixas de pedra clara com faixa #FFE100, encostadas na trilha sem obstruí-la) */
export const MARCOS_POS_FRAC: readonly { x: number; z: number; rotY: number }[] = [
	{ x: -0.135, z: 0.36, rotY: 0.28 }, // Marco 1 (Patamar 1, margem esquerda da entrada)
	{ x: -0.105, z: -0.025, rotY: 0.22 }, // Marco 2 (Patamar 2, margem esquerda da curva central)
	{ x: 0.215, z: -0.07, rotY: -0.22 }, // Marco 3 (Patamar 3, margem direita da chegada à Casa)
];

/**
 * 5 Colmeias Langstroth agrupadas com intenção (2 juntas embaixo, 1 no meio, 2 juntas perto da Casa).
 * Nenhuma colmeia bloqueia a trilha em S na câmera de aproximação!
 */
export const COLMEIAS_POS_FRAC: readonly { id: string; x: number; z: number; rotY: number }[] = [
	// Grupo 1: 2 colmeias juntas embaixo (Patamar 1, frente-esquerda atrás da água)
	{ id: 'colmeia-1', x: -0.34, z: 0.115, rotY: 0.24 },
	{ id: 'colmeia-2', x: -0.2, z: 0.135, rotY: 0.1 },
	// Grupo 2: 1 colmeia no meio do caminho (Patamar 2, platô direito do S)
	{ id: 'colmeia-3', x: 0.335, z: 0.09, rotY: -0.26 },
	// Grupo 3: 2 colmeias juntas perto da Casa do Mel (Patamar 3, à esquerda da Casa)
	{ id: 'colmeia-4', x: -0.025, z: -0.265, rotY: 0.14 },
	{ id: 'colmeia-5', x: 0.105, z: -0.285, rotY: -0.08 },
];

/** Posição do Ipê-amarelo (M1, Patamar 2) — copa inteira dentro do vidro */
export const ARVORE_POS_FRAC = {
	x: -0.34,
	z: -0.13,
	rotY: 0.08,
} as const;

/** Posição da segunda árvore pequena (27,5% H <= 28% H) atrás-direita da Casa do Mel, dentro do vidro */
export const ARVORE_SEC_POS_FRAC = {
	x: 0.415,
	z: -0.31,
	rotY: -0.35,
} as const;

/** Posição da Casa do Mel (M3, Patamar 3) — levemente recuada para abrir a 2ª árvore na direita */
export const ABRIGO_POS_FRAC = {
	x: 0.325,
	z: -0.23,
	rotY: 0,
} as const;

/** Pedras Noguchi assentadas — 2 grandes (8% H) e pedras de apoio livres de colisão com colmeias */
export const PEDRAS_POS_FRAC: readonly {
	id: string;
	x: number;
	z: number;
	rotY: number;
	escala: number;
	grande: boolean;
}[] = [
	{ id: 'pedra-grande-1', x: -0.215, z: 0.285, rotY: 0.38, escala: 1.0, grande: true }, // Margem da água, 8% H
	{ id: 'pedra-grande-2', x: 0.445, z: -0.06, rotY: -0.52, escala: 1.0, grande: true }, // Quina direita do terraço P3, 8% H
	{ id: 'pedra-apoio-1', x: -0.455, z: 0.175, rotY: 1.1, escala: 0.64, grande: false }, // Borda esquerda da água
	{ id: 'pedra-apoio-2', x: 0.37, z: 0.295, rotY: -0.65, escala: 0.66, grande: false }, // Frente-direita junto ao muro
	{ id: 'pedra-apoio-3', x: -0.285, z: -0.055, rotY: 0.85, escala: 0.55, grande: false }, // Talude sob o Ipê
];

/**
 * Massas de vegetação agrupadas em domos largos (largura > altura, 100% dentro do vidro):
 * - Mata escura de fundo em 3 alturas (fundo-esquerda e fundo-direita) fechando o fundo
 * - Arbustos médios assentando o Ipê, a Casa do Mel e os muros de pedra
 * - Tufos agrupados junto às margens da água e dos muros (nunca espalhados em tabuleiro)
 */
export const VEGETACAO_POS_FRAC: readonly {
	tipo: 'mata' | 'arbusto' | 'tufo';
	x: number;
	z: number;
	rotY: number;
	alturaFrac: number;
	larguraFrac: number;
	tom: 0 | 1 | 2 | 3;
}[] = [
	// === MATA ESCURA DE FUNDO-ESQUERDA (3 alturas escalonadas: 10%, 16%, 21% H, domos largos!) ===
	{ tipo: 'mata', x: -0.405, z: -0.295, rotY: 0.3, alturaFrac: 0.205, larguraFrac: 0.195, tom: 3 },
	{ tipo: 'mata', x: -0.27, z: -0.305, rotY: 1.1, alturaFrac: 0.165, larguraFrac: 0.185, tom: 3 },
	{ tipo: 'mata', x: -0.155, z: -0.315, rotY: 2.0, alturaFrac: 0.115, larguraFrac: 0.16, tom: 2 },
	{ tipo: 'mata', x: -0.435, z: -0.185, rotY: 0.8, alturaFrac: 0.145, larguraFrac: 0.16, tom: 3 },
	{ tipo: 'mata', x: -0.445, z: -0.075, rotY: 1.6, alturaFrac: 0.095, larguraFrac: 0.135, tom: 2 },

	// === MATA ESCURA DE FUNDO-DIREITA / CENTRO-FUNDO (3 alturas atrás das colmeias altas e Casa) ===
	{ tipo: 'mata', x: -0.045, z: -0.325, rotY: 0.5, alturaFrac: 0.155, larguraFrac: 0.145, tom: 3 },
	{ tipo: 'mata', x: 0.095, z: -0.33, rotY: 1.4, alturaFrac: 0.13, larguraFrac: 0.145, tom: 3 },
	{ tipo: 'mata', x: 0.235, z: -0.33, rotY: 2.2, alturaFrac: 0.14, larguraFrac: 0.145, tom: 3 },

	// === ARBUSTOS MÉDIOS ASSENTANDO O IPÊ E O TALUDE ESQUERDO ===
	{ tipo: 'arbusto', x: -0.23, z: -0.21, rotY: 0.6, alturaFrac: 0.088, larguraFrac: 0.135, tom: 1 },
	{ tipo: 'arbusto', x: -0.16, z: -0.14, rotY: 1.5, alturaFrac: 0.062, larguraFrac: 0.105, tom: 0 },
	{ tipo: 'arbusto', x: -0.39, z: -0.025, rotY: 2.3, alturaFrac: 0.068, larguraFrac: 0.115, tom: 1 },

	// === ARBUSTOS MÉDIOS ASSENTANDO A CASA DO MEL E O PLATÔ DIREITO ===
	{ tipo: 'arbusto', x: 0.45, z: 0.095, rotY: 0.4, alturaFrac: 0.082, larguraFrac: 0.12, tom: 1 },
	{ tipo: 'arbusto', x: 0.445, z: 0.265, rotY: 1.8, alturaFrac: 0.068, larguraFrac: 0.11, tom: 0 },
	{ tipo: 'arbusto', x: 0.46, z: -0.18, rotY: 0.9, alturaFrac: 0.086, larguraFrac: 0.11, tom: 2 },

	// === TUFOS AGRUPADOS NAS MARGENS (grupos de 2, nunca salpicados uniformemente) ===
	{ tipo: 'tufo', x: -0.185, z: 0.355, rotY: 0.3, alturaFrac: 0.036, larguraFrac: 0.058, tom: 0 },
	{ tipo: 'tufo', x: -0.255, z: 0.25, rotY: 1.2, alturaFrac: 0.034, larguraFrac: 0.052, tom: 1 },
	{ tipo: 'tufo', x: 0.275, z: 0.28, rotY: 0.7, alturaFrac: 0.04, larguraFrac: 0.064, tom: 0 },
	{ tipo: 'tufo', x: 0.33, z: 0.325, rotY: 2.1, alturaFrac: 0.034, larguraFrac: 0.054, tom: 1 },
	{ tipo: 'tufo', x: 0.225, z: 0.075, rotY: 1.7, alturaFrac: 0.038, larguraFrac: 0.058, tom: 0 },
];

/**
 * Avalia o Z da curva P1 -> P2 (monotonicamente crescente em X).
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
 * Verifica se (xH, zH) está dentro do Patamar 3 (platô alto fundo-direita + par de colmeias superior).
 */
export function estaNoPatamar3Frac(xH: number, zH: number): boolean {
	if (xH < -0.1 || zH > -0.01) return false;
	const pts = CURVA_P2_P3_FRAC;
	for (let i = 0; i < pts.length - 1; i++) {
		const [x0, z0] = pts[i];
		const [x1, z1] = pts[i + 1];
		const zMin = Math.min(z0, z1);
		const zMax = Math.max(z0, z1);
		if (zH >= zMin && zH <= zMax) {
			const t = z1 === z0 ? 0 : (zH - z0) / (z1 - z0);
			const xCurva = x0 + (x1 - x0) * t;
			return xH >= xCurva;
		}
	}
	// Acima do ponto mais alto em Z da curva (zH > -0.02 no canto direito)
	return false;
}

/**
 * Retorna o patamar (1, 2 ou 3) em uma coordenada (x, z) em metros no espaço local da Vitrine.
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
 * Altura da superfície do terreno (em metros, acima do topo da base branca).
 */
export function alturaTerreno(x: number, z: number): number {
	const p = patamarNoPonto(x, z);
	if (p === 3) return PATAMARES.p3;
	if (p === 2) return PATAMARES.p2;
	return PATAMARES.p1;
}
