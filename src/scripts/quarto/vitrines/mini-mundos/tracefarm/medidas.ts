/**
 * Todas as medidas da Vitrine TraceFarm (protótipo A3 — rodada 3) em fração de H.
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
	pedraGrande: h(0.0785), // pedra-grande-1 = 7,85% H; pedra-grande-2 = 7,58% H (fator 0,965 na A4 R3)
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

/** Ipê-amarelo principal (R02) */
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
	posX: h(0.02),
	posZ: h(0.0),
	rotX: -0.09,
	rotY: 0.07,
	rotZ: -0.1,
	aberturaCapaRad: (13 * Math.PI) / 180,
	flutuacaoAmplitude: h(0.008),
	flutuacaoCicloSeg: 6.4,
} as const;

// ==================== LINHA CENTRAL ÚNICA EM ARCO-E-RETA DA TRILHA EM S ====================

export const TRILHA_LARGURA_INICIO = h(0.094); // 9,4% H na frente (meta 8–10% H)
export const TRILHA_LARGURA_FIM = h(0.062); // 6,2% H em cima (meta ~6% H)

/** Medidas estruturais da fita única, degraus, meio-fio/mureta e juntas sem z-fighting (> 0,05% H e < 0,3% H) */
export const TRILHA_MEDIDAS = {
	folgaSolo: h(0.0008), // 0,08% H acima do patamar (> 0,05% H anti z-fighting, < 0,3% H sem fresta)
	espessuraFita: h(0.0046), // topo da fita fica a yPatamar + 0,46% H
	folgaEmenda: h(0.0012), // 0,12% H entre fita plana e primeiro/último degrau (> 0,05% H e 2,5x abaixo de 0,3% H)
	folgaMeioFio: h(0.0012), // 0,12% H entre borda da fita/degrau e face interna do meio-fio/mureta
	larguraMeioFio: h(0.011), // 1,1% H de espessura do meio-fio / mureta contínua
	alturaMeioFioSobreFita: h(0.0065), // 0,65% H acima da terra nos trechos planos
	alturaMuretaSobreDegrau: h(0.0055), // 0,55% H acima da quina dos degraus (acompanha subida sem tapar vista)
	folgaRecorteTerreno: h(0.0014), // 0,14% H entre face externa da mureta e parede do recorte do terreno
} as const;

export type TrechoTrilha = 'ato1' | 'escada1' | 'ato2' | 'escada2' | 'ato3';

export interface SegArcoReta {
	readonly trecho: TrechoTrilha;
	readonly tipo: 'reta' | 'arco';
	/** Para reta: comprimento em fração de H; para arco: raio em fração de H */
	readonly valorFrac: number;
	/** Para arco: variação de rumo em graus (+CW para direita, -CCW para esquerda) */
	readonly deltaGraus?: number;
}

/**
 * Linha central analítica C¹ em arcos circulares + retas (engenharia viária/paisagística):
 * - Raio mínimo R >= 7,2% H (> meia largura + mureta = 5,9% H => ZERO dobra interna!)
 * - Giro máximo ~5,4° por passo de 1% (mais de 2× abaixo do limite de 12°!)
 * - Entrada 100% perpendicular em z = +0,403 H (alinhada à plaqueta)
 * - Escada 1: 4 degraus × 2,50% H (piso 3,45% H, razão 1,38)
 * - Escada 2: 5 degraus × 2,40% H (piso 3,31% H, razão 1,38 idêntica)
 * - Chegada limpa na frente da porta da Casa do Mel sem colidir com nenhum pilar!
 */
export const TRILHA_ARCO_RETA = {
	p0Frac: [-0.025, 0.403] as readonly [number, number],
	rumoInicialGraus: 0, // 0° = (0, -1), perpendicular à borda frontal
	numDegrausEsc1: 4,
	numDegrausEsc2: 5,
	segmentos: [
		{ trecho: 'ato1', tipo: 'arco', valorFrac: 0.072, deltaGraus: 58 },
		{ trecho: 'ato1', tipo: 'reta', valorFrac: 0.02 },
		{ trecho: 'ato1', tipo: 'arco', valorFrac: 0.074, deltaGraus: -74 }, // sai a -16° para Escada 1
		{ trecho: 'escada1', tipo: 'reta', valorFrac: 4 * 0.0345 }, // 0,138 H
		{ trecho: 'ato2', tipo: 'arco', valorFrac: 0.088, deltaGraus: 74 }, // -16° -> +58° para Escada 2
		{ trecho: 'escada2', tipo: 'reta', valorFrac: 5 * 0.0331 }, // 0,1655 H
		{ trecho: 'ato3', tipo: 'arco', valorFrac: 0.22, deltaGraus: 18 }, // +58° -> +76° até a porta da Casa
	] as readonly SegArcoReta[],
} as const;

export interface SegmentoCentroConstruido {
	readonly trecho: TrechoTrilha;
	readonly tipo: 'reta' | 'arco';
	readonly s0Frac: number;
	readonly s1Frac: number;
	readonly x0Frac: number;
	readonly z0Frac: number;
	readonly x1Frac: number;
	readonly z1Frac: number;
	readonly th0: number;
	readonly th1: number;
	readonly RFrac: number;
	readonly cxFrac: number;
	readonly czFrac: number;
	readonly dir: number;
}

const DEG2RAD = Math.PI / 180;

function construirSegmentosArcoReta(): {
	segmentos: SegmentoCentroConstruido[];
	comprimentoTotalFrac: number;
	esc1: SegmentoCentroConstruido;
	esc2: SegmentoCentroConstruido;
} {
	let x = TRILHA_ARCO_RETA.p0Frac[0];
	let z = TRILHA_ARCO_RETA.p0Frac[1];
	let th = TRILHA_ARCO_RETA.rumoInicialGraus * DEG2RAD;
	let sAcum = 0;
	const segmentos: SegmentoCentroConstruido[] = [];

	for (const seg of TRILHA_ARCO_RETA.segmentos) {
		const s0 = sAcum;
		if (seg.tipo === 'reta') {
			const tx = Math.sin(th);
			const tz = -Math.cos(th);
			const x1 = x + seg.valorFrac * tx;
			const z1 = z + seg.valorFrac * tz;
			segmentos.push({
				trecho: seg.trecho,
				tipo: 'reta',
				s0Frac: s0,
				s1Frac: s0 + seg.valorFrac,
				x0Frac: x,
				z0Frac: z,
				x1Frac: x1,
				z1Frac: z1,
				th0: th,
				th1: th,
				RFrac: Infinity,
				cxFrac: 0,
				czFrac: 0,
				dir: 0,
			});
			x = x1;
			z = z1;
			sAcum += seg.valorFrac;
		} else {
			const dTh = (seg.deltaGraus ?? 0) * DEG2RAD;
			const dir = Math.sign(dTh);
			const R = seg.valorFrac;
			const len = R * Math.abs(dTh);
			const nx0 = Math.cos(th);
			const nz0 = Math.sin(th);
			const cx = x + dir * R * nx0;
			const cz = z + dir * R * nz0;
			const th1 = th + dTh;
			const nx1 = Math.cos(th1);
			const nz1 = Math.sin(th1);
			const x1 = cx - dir * R * nx1;
			const z1 = cz - dir * R * nz1;
			segmentos.push({
				trecho: seg.trecho,
				tipo: 'arco',
				s0Frac: s0,
				s1Frac: s0 + len,
				x0Frac: x,
				z0Frac: z,
				x1Frac: x1,
				z1Frac: z1,
				th0: th,
				th1,
				RFrac: R,
				cxFrac: cx,
				czFrac: cz,
				dir,
			});
			x = x1;
			z = z1;
			th = th1;
			sAcum += len;
		}
	}

	const esc1 = segmentos.find((s) => s.trecho === 'escada1')!;
	const esc2 = segmentos.find((s) => s.trecho === 'escada2')!;
	return { segmentos, comprimentoTotalFrac: sAcum, esc1, esc2 };
}

export const TRILHA_GEOMETRIA_BASE = construirSegmentosArcoReta();

export function larguraTrilhaFrac(u: number): number {
	const uc = Math.max(0, Math.min(1, u));
	return (TRILHA_LARGURA_INICIO + (TRILHA_LARGURA_FIM - TRILHA_LARGURA_INICIO) * uc) / H;
}

/** Meia largura externa total (fita + folga + mureta + folga do recorte do terreno) em fração de H */
const MEIA_EXTRA_RECORTE_FRAC =
	(TRILHA_MEDIDAS.folgaMeioFio + TRILHA_MEDIDAS.larguraMeioFio + TRILHA_MEDIDAS.folgaRecorteTerreno) / H;

function calcularRecorteEscadaFrac(
	esc: SegmentoCentroConstruido,
	recuoLateralEsqFrac: number,
	recuoLateralDirFrac: number,
) {
	const tx = Math.sin(esc.th0);
	const tz = -Math.cos(esc.th0);
	const nx = Math.cos(esc.th0);
	const nz = Math.sin(esc.th0);
	const folgaTrasFrac = TRILHA_MEDIDAS.folgaEmenda / H;
	const fimComFolga: [number, number] = [esc.x1Frac + tx * folgaTrasFrac, esc.z1Frac + tz * folgaTrasFrac];

	const uIni = esc.s0Frac / TRILHA_GEOMETRIA_BASE.comprimentoTotalFrac;
	const uFim = esc.s1Frac / TRILHA_GEOMETRIA_BASE.comprimentoTotalFrac;
	const hIni = larguraTrilhaFrac(uIni) * 0.5 + MEIA_EXTRA_RECORTE_FRAC;
	const hFim = larguraTrilhaFrac(uFim) * 0.5 + MEIA_EXTRA_RECORTE_FRAC;

	const lerpPt = (a: readonly [number, number], b: readonly [number, number], f: number): [number, number] => [
		a[0] + (b[0] - a[0]) * f,
		a[1] + (b[1] - a[1]) * f,
	];

	const esqBase: [number, number] = [esc.x0Frac - nx * hIni, esc.z0Frac - nz * hIni];
	const esqTopo: [number, number] = [fimComFolga[0] - nx * hFim, fimComFolga[1] - nz * hFim];
	const dirTopo: [number, number] = [fimComFolga[0] + nx * hFim, fimComFolga[1] + nz * hFim];
	const dirBase: [number, number] = [esc.x0Frac + nx * hIni, esc.z0Frac + nz * hIni];

	return {
		esqBorda: lerpPt(esqTopo, esqBase, recuoLateralEsqFrac),
		esqTopo,
		dirTopo,
		dirBorda: lerpPt(dirTopo, dirBase, recuoLateralDirFrac),
	};
}

/** Recortes exatos do terreno P2 (Escada 1) e P3 (Escada 2) travados à geometria analítica da fita+muretas */
export const RECORTE_ESCADA1_FRAC = calcularRecorteEscadaFrac(TRILHA_GEOMETRIA_BASE.esc1, 0.46, 0.62);
export const RECORTE_ESCADA2_FRAC = calcularRecorteEscadaFrac(TRILHA_GEOMETRIA_BASE.esc2, 0.42, 0.14);

/**
 * Curvas de nível orgânicas com recortes exatos em U ao redor das 2 escadas.
 * Índices marcados como recorte ficam verticais no talude para nunca invadir as muretas!
 */
export const CURVA_P1_P2_FRAC: readonly [number, number][] = [
	[-0.53, 0.0], // 0: borda esquerda
	[-0.38, 0.02], // 1: talude esquerdo
	[-0.22, -0.01], // 2: talude sob o Ipê
	[-0.08, 0.05], // 3: chegada ao recorte esquerdo da Escada 1 (exato da R2)
	RECORTE_ESCADA1_FRAC.esqBorda, // 4: bochecha esquerda da Escada 1
	RECORTE_ESCADA1_FRAC.esqTopo, // 5: canto fundo-esquerdo da Escada 1
	RECORTE_ESCADA1_FRAC.dirTopo, // 6: canto fundo-direito da Escada 1
	RECORTE_ESCADA1_FRAC.dirBorda, // 7: bochecha direita da Escada 1 (onde nasce o muro P2!)
	[0.23, 0.215], // 8: bojo do platô direito (muro P2)
	[0.39, 0.21], // 9: muro P2
	[0.53, 0.16], // 10: borda direita
];

export const CURVA_P2_P3_FRAC: readonly [number, number][] = [
	[-0.1, -0.405], // 0: borda traseira
	[-0.1, -0.2], // 1: abraça par superior de colmeias (exato da R2)
	[0.02, -0.15], // 2: talude à esquerda da Escada 2 (exato da R2)
	RECORTE_ESCADA2_FRAC.esqBorda, // 3: bochecha esquerda da Escada 2
	RECORTE_ESCADA2_FRAC.esqTopo, // 4: canto fundo-esquerdo da Escada 2
	RECORTE_ESCADA2_FRAC.dirTopo, // 5: canto fundo-direito da Escada 2
	RECORTE_ESCADA2_FRAC.dirBorda, // 6: bochecha direita da Escada 2
	[0.32, -0.032], // 7: frente do terraço da Casa do Mel (muro P3)
	[0.44, 0.002], // 8: bojo direito sob pedra-grande-2 (muro P3)
	[0.53, -0.018], // 9: borda direita
];

/** Polígonos exatos em fração de H dos patamares P2 e P3 (compartilhados por terreno.ts e alturaTerreno) */
export const POLI_P2_FRAC: readonly [number, number][] = [
	...CURVA_P1_P2_FRAC,
	[0.53, -0.405],
	[-0.53, -0.405],
];

export const POLI_P3_FRAC: readonly [number, number][] = [
	...CURVA_P2_P3_FRAC,
	[0.53, -0.405],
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

/** 3 Marcos de lote (placas baixas de pedra clara com faixa #FFE100, encostadas na trilha sem obstruí-la nem colidir) */
export const MARCOS_POS_FRAC: readonly { x: number; z: number; rotY: number }[] = [
	{ x: -0.115, z: 0.365, rotY: 0.28 }, // Marco 1 (Patamar 1, margem esquerda da entrada)
	{ x: -0.095, z: 0.035, rotY: 0.22 }, // Marco 2 (Patamar 2, margem esquerda da curva central)
	{ x: 0.322, z: -0.068, rotY: -0.24 }, // Marco 3 (Patamar 3, margem direita na chegada à Casa, livre do meio-fio e do muro)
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

/** Posição da Casa do Mel (M3, Patamar 3) — mantida exatamente onde o dono aprovou */
export const ABRIGO_POS_FRAC = {
	x: 0.325,
	z: -0.23,
	rotY: 0,
} as const;

/** Pedras Noguchi assentadas — 2 grandes (7,85% H e 7,58% H) e pedras de apoio livres de colisão com muros, colmeias e abrigo */
export const PEDRAS_POS_FRAC: readonly {
	id: string;
	x: number;
	z: number;
	rotY: number;
	escala: number;
	grande: boolean;
}[] = [
	{ id: 'pedra-grande-1', x: -0.215, z: 0.285, rotY: 0.38, escala: 1.0, grande: true }, // Margem da água, 7,85% H
	{ id: 'pedra-grande-2', x: 0.442, z: -0.068, rotY: -0.45, escala: 1.0, grande: true }, // Quina direita P3 (7,58% H), livre da laje e do muro
	{ id: 'pedra-apoio-1', x: -0.455, z: 0.175, rotY: 1.1, escala: 0.64, grande: false }, // Borda esquerda da água (R2 exato)
	{ id: 'pedra-apoio-2', x: 0.37, z: 0.305, rotY: -0.65, escala: 0.66, grande: false }, // Frente-direita junto ao muro P2
	{ id: 'pedra-apoio-3', x: -0.285, z: -0.055, rotY: 0.85, escala: 0.55, grande: false }, // Talude sob o Ipê
];

/**
 * Massas de vegetação agrupadas em domos largos (100% dentro do vidro, 0 interpenetração com Casa do Mel,
 * colmeias, pedras, muros ou trilha):
 * - Mata escura de fundo em 3 alturas fechando fundo-esquerda, centro-fundo e FLANCO DIREITO atrás da Casa
 *   (substituindo a 2ª árvore que furava o telhado — Rodada 3, Item 2!)
 * - Arbustos médios assentando o Ipê, o terraço direito e os muros de pedra
 * - Tufos agrupados junto às margens da água e dos muros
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
	// === MATA ESCURA DE FUNDO-ESQUERDA (índices 0..4 exatos da Rodada 2 — mesma semente e silhueta!) ===
	{ tipo: 'mata', x: -0.405, z: -0.295, rotY: 0.3, alturaFrac: 0.205, larguraFrac: 0.195, tom: 3 },
	{ tipo: 'mata', x: -0.27, z: -0.305, rotY: 1.1, alturaFrac: 0.165, larguraFrac: 0.185, tom: 3 },
	{ tipo: 'mata', x: -0.155, z: -0.315, rotY: 2.0, alturaFrac: 0.115, larguraFrac: 0.16, tom: 2 },
	{ tipo: 'mata', x: -0.435, z: -0.185, rotY: 0.8, alturaFrac: 0.145, larguraFrac: 0.16, tom: 3 },
	{ tipo: 'mata', x: -0.445, z: -0.075, rotY: 1.6, alturaFrac: 0.095, larguraFrac: 0.135, tom: 2 },

	// === MATA ESCURA DE CENTRO-FUNDO (índices 5..7 preservando sementes da R2, recuados para 0 colisão com colmeias/abrigo) ===
	{ tipo: 'mata', x: -0.045, z: -0.366, rotY: 0.5, alturaFrac: 0.155, larguraFrac: 0.104, tom: 3 },
	{ tipo: 'mata', x: 0.095, z: -0.386, rotY: 1.4, alturaFrac: 0.125, larguraFrac: 0.068, tom: 3 },
	{ tipo: 'mata', x: 0.215, z: -0.386, rotY: 2.2, alturaFrac: 0.135, larguraFrac: 0.074, tom: 3 },

	// === ARBUSTOS MÉDIOS ASSENTANDO O IPÊ E O TALUDE ESQUERDO (índices 8..10 EXATOS da Rodada 2!) ===
	{ tipo: 'arbusto', x: -0.23, z: -0.21, rotY: 0.6, alturaFrac: 0.088, larguraFrac: 0.135, tom: 1 },
	{ tipo: 'arbusto', x: -0.16, z: -0.14, rotY: 1.5, alturaFrac: 0.062, larguraFrac: 0.105, tom: 0 },
	{ tipo: 'arbusto', x: -0.39, z: -0.025, rotY: 2.3, alturaFrac: 0.068, larguraFrac: 0.115, tom: 1 },

	// === ARBUSTOS MÉDIOS ASSENTANDO O PLATÔ DIREITO + FLANCO DIREITO (índices 11..13 preservando ordem da R2) ===
	{ tipo: 'arbusto', x: 0.45, z: 0.095, rotY: 0.4, alturaFrac: 0.082, larguraFrac: 0.12, tom: 1 },
	{ tipo: 'arbusto', x: 0.455, z: 0.285, rotY: 1.8, alturaFrac: 0.068, larguraFrac: 0.105, tom: 0 },
	{ tipo: 'mata', x: 0.506, z: -0.195, rotY: 2.1, alturaFrac: 0.088, larguraFrac: 0.064, tom: 2 },

	// === TUFOS AGRUPADOS NAS MARGENS (índices 14..18 EXATOS da Rodada 2!) ===
	{ tipo: 'tufo', x: -0.185, z: 0.355, rotY: 0.3, alturaFrac: 0.036, larguraFrac: 0.058, tom: 0 },
	{ tipo: 'tufo', x: -0.272, z: 0.23, rotY: 1.2, alturaFrac: 0.034, larguraFrac: 0.044, tom: 1 },
	{ tipo: 'tufo', x: 0.265, z: 0.295, rotY: 0.7, alturaFrac: 0.04, larguraFrac: 0.06, tom: 0 },
	{ tipo: 'tufo', x: 0.325, z: 0.34, rotY: 2.1, alturaFrac: 0.034, larguraFrac: 0.052, tom: 1 },
	{ tipo: 'tufo', x: 0.215, z: 0.085, rotY: 1.7, alturaFrac: 0.038, larguraFrac: 0.056, tom: 0 },

	// === FECHAMENTO DA DIREITA E FUNDO-DIREITA COM MATA ESCURA (índices 19..21 ao final, substituindo a 2ª árvore) ===
	{ tipo: 'mata', x: 0.34, z: -0.386, rotY: 0.9, alturaFrac: 0.125, larguraFrac: 0.076, tom: 3 },
	{ tipo: 'mata', x: 0.506, z: -0.376, rotY: 0.7, alturaFrac: 0.13, larguraFrac: 0.066, tom: 3 },
	{ tipo: 'mata', x: 0.508, z: -0.285, rotY: 1.3, alturaFrac: 0.105, larguraFrac: 0.064, tom: 3 },
];

/**
 * Teste exato ponto-em-polígono 2D (ray-casting em XZ) compartilhado entre terreno e posicionamento.
 */
export function pontoNoPoligonoXZ(x: number, z: number, poli: readonly [number, number][]): boolean {
	let dentro = false;
	for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
		const xi = poli[i][0];
		const zi = poli[i][1];
		const xj = poli[j][0];
		const zj = poli[j][1];
		const cruza = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-18) + xi;
		if (cruza) dentro = !dentro;
	}
	return dentro;
}

/**
 * Verifica se (xH, zH) está dentro do Patamar 3 (platô alto fundo-direita + par de colmeias superior).
 */
export function estaNoPatamar3Frac(xH: number, zH: number): boolean {
	return pontoNoPoligonoXZ(xH, zH, POLI_P3_FRAC);
}

/**
 * Retorna o patamar (1, 2 ou 3) em uma coordenada (x, z) em metros no espaço local da Vitrine.
 */
export function patamarNoPonto(x: number, z: number): 1 | 2 | 3 {
	const xH = x / H;
	const zH = z / H;
	if (pontoNoPoligonoXZ(xH, zH, POLI_P3_FRAC)) return 3;
	if (pontoNoPoligonoXZ(xH, zH, POLI_P2_FRAC)) return 2;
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
