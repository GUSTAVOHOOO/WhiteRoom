import * as THREE from 'three';
import { DIRECAO_LUZ_RAW } from '../splash/cena/constantes';

export type VarianteSombraP1 = 'a' | 'b' | 'c';
export type ModoCameraP1 = 'persp' | 'ortho' | 'topo';
export type IdEnquadramentoP1 = 1 | 2 | 3;

export interface PresetEnquadramentoP1 {
	id: IdEnquadramentoP1;
	rotulo: string;
	cFinal: number;
	yOlhosFinal: number;
	pitchFinalGraus: number;
	fovFinalPaisagemGraus: number;
	fovFinalRetratoGraus: number;
}

export interface ConfigUrlP1 {
	tempoInicial: number | null;
	congelar: boolean;
	semUi: boolean;
	variante: VarianteSombraP1;
	modoCamera: ModoCameraP1;
	enquadramento: IdEnquadramentoP1;
	reduzidoForcado: boolean;
}

/**
 * 3 candidatos de enquadramento final para o Quarto (olhos em h ∈ [0,20; 0,30] da altura da parede
 * e FOV contido para evitar deformação em retrato e deixar o espaço amplo para 4 a 6 Vitrines).
 * O candidato 2 é o escolhido como padrão.
 */
export const ENQUADRAMENTOS_P1: Record<IdEnquadramentoP1, PresetEnquadramentoP1> = {
	1: {
		id: 1,
		rotulo: 'C1 — Olho baixo (0,22), FOV fechado (62°/76°)',
		cFinal: 0.31,
		yOlhosFinal: -0.28, // h = 0,22
		pitchFinalGraus: 8.0,
		fovFinalPaisagemGraus: 62,
		fovFinalRetratoGraus: 76,
	},
	2: {
		id: 2,
		rotulo: 'C2 — Equilibrado (olho 0,28, FOV 68°/80°, pitch -7°)',
		cFinal: 0.305,
		yOlhosFinal: -0.22, // h = 0,28
		pitchFinalGraus: 7.0,
		fovFinalPaisagemGraus: 68,
		fovFinalRetratoGraus: 80,
	},
	3: {
		id: 3,
		rotulo: 'C3 — Olho 0,30 + FOV aberto (74°/84°, pitch -5,5°)',
		cFinal: 0.315,
		yOlhosFinal: -0.2, // h = 0,30
		pitchFinalGraus: 5.5,
		fovFinalPaisagemGraus: 74,
		fovFinalRetratoGraus: 84,
	},
};

export const ENQUADRAMENTO_PADRAO_P1: IdEnquadramentoP1 = 2;

/**
 * Parâmetros calibrados na rodada 2 de P1 (docs/gauntlet/p1/estado.md).
 * A Variante C (sombra coreografada oblíqua) é o novo padrão; ?variante=a (1 sol real)
 * e ?variante=b (sombra desenhada alinhada à tela) permanecem disponíveis para comparação.
 */
export const PARAMETROS_P1 = {
	esperaInicialS: 0.4,
	duracaoEntradaS: 1.5,
	duracaoPularS: 0.24,
	duracaoReduzidoS: 0.26,

	// Distância ao ponto de foco interno na pose final (determina h_foco final)
	distanciaFocoFinal: 0.65,

	// Sol: sai da posição da splash (-0,335, 1, 0,26) e vai para trás do visitante (+X, +Y, +Z).
	// Azimute 47° e elevação 52° criam leve diferença tonal natural entre as duas paredes do fundo
	// e orientam as sombras oblíquas da Variante C apontando para o canto do fundo.
	solSplashRaw: new THREE.Vector3(DIRECAO_LUZ_RAW.x, DIRECAO_LUZ_RAW.y, DIRECAO_LUZ_RAW.z).normalize(),
	solFinalAzimuteGraus: 47,
	solFinalElevacaoGraus: 52,

	// Geometria da sombra coreografada oblíqua (Variante C):
	// Pés do W paralelos à parede W (Z = zW0, +X) à esquerda da diagonal;
	// pés do R paralelos à parede R (X = xR0, -Z) à direita da diagonal, simétricos sem se tocar.
	sombraC: {
		zW0: 0.09,
		xW1: 0.056, // folga até a diagonal X=Z → vão total de luz ≈ 0,048 u entre W e R
		span: 0.195,
		baseSlope: 0.075,
		escalaSlopeSol: 0.28,
		slopeMin: 0.055,
	},

	// Janelas temporais de transição de camadas
	// LineSegments2 assume a mesma espessura do contorno da logo sob o HLR (0..0,045 s),
	// HLR some em 0,045..0,115 s (enquanto fov <= 0,41°), e LineSegments2 afina continuamente em 0,08..0,85 s.
	line2FadeInFimS: 0.045,
	hlrFadeOutInicioS: 0.045,
	hlrFimS: 0.115,
	line2AfinaInicioS: 0.08,
	line2AfinaFimS: 0.85,
	line2SuavizaInicioS: 0.55,
	line2SuavizaFimS: 1.15,
	espessuraLinhaQuartoPx: 1.15,

	pisoInicioS: 0.18,
	pisoFimS: 0.56,
	sombraPisoInicioS: 0.22,
	sombraPisoFimS: 0.56,
	materiaisInicioS: 0.22,
	materiaisFimS: 0.68,
	// Desliga o discard isométrico de fundo-direita quando a silhueta externa do R já saiu do quadro
	desmascaraDireitaRS: 0.86,

	// Cores do Quarto (linguagem da marca: branco quente, plano chapado, 2 tons duros, linha fina)
	corPisoLit: '#F6F5F1',
	corParedeFundoDirLit: '#ECEBE7',
	corParedeFundoEsqMedia: '#E3E2DD',
	corLinhaInterna: '#2A2A27',

	// Limites de continuidade de telemetria (justificados em docs/gauntlet/p1/estado.md)
	limiteVelocidadePxPorS: 3200,
	limiteAceleracaoPxPorS2: 24000,
	folgaMinimaSolidos: 0.04,
} as const;

export function calcularDirecaoSolFinal(): THREE.Vector3 {
	const az = THREE.MathUtils.degToRad(PARAMETROS_P1.solFinalAzimuteGraus);
	const el = THREE.MathUtils.degToRad(PARAMETROS_P1.solFinalElevacaoGraus);
	return new THREE.Vector3(
		Math.cos(el) * Math.cos(az),
		Math.sin(el),
		Math.cos(el) * Math.sin(az),
	).normalize();
}

export function obterPresetEnquadramento(id: IdEnquadramentoP1 = ENQUADRAMENTO_PADRAO_P1): PresetEnquadramentoP1 {
	return ENQUADRAMENTOS_P1[id] ?? ENQUADRAMENTOS_P1[ENQUADRAMENTO_PADRAO_P1];
}

export function lerConfigUrlP1(search: string = window.location.search): ConfigUrlP1 {
	const params = new URLSearchParams(search);
	const tRaw = params.get('t');
	let tempoInicial: number | null = null;
	if (tRaw !== null && tRaw.trim() !== '') {
		const n = Number(tRaw.replace(',', '.'));
		if (Number.isFinite(n)) {
			tempoInicial = Math.max(0, Math.min(PARAMETROS_P1.duracaoEntradaS, n));
		}
	}

	const congelarParam = params.get('congelar');
	const congelarExplicito =
		params.has('congelar') && congelarParam !== '0' && congelarParam !== 'false';
	const congelarDesligado = congelarParam === '0' || congelarParam === 'false';
	const congelar = congelarExplicito || (tempoInicial !== null && !congelarDesligado);

	const semUiParam = params.get('sem-ui');
	const semUi = params.has('sem-ui') && semUiParam !== '0' && semUiParam !== 'false';

	// Variante C (sombra coreografada) é o padrão da rodada 2
	const varRaw = (params.get('variante') ?? 'c').trim().toLowerCase();
	const variante: VarianteSombraP1 = varRaw === 'a' ? 'a' : varRaw === 'b' ? 'b' : 'c';

	const camRaw = (params.get('camera') ?? (params.has('topo') ? 'topo' : 'persp'))
		.trim()
		.toLowerCase();
	const modoCamera: ModoCameraP1 =
		camRaw === 'ortho' ? 'ortho' : camRaw === 'topo' ? 'topo' : 'persp';

	const enqRaw = Number(params.get('enquadramento') ?? ENQUADRAMENTO_PADRAO_P1);
	const enquadramento: IdEnquadramentoP1 =
		enqRaw === 1 ? 1 : enqRaw === 3 ? 3 : ENQUADRAMENTO_PADRAO_P1;

	const redParam = params.get('reduzido');
	const reduzidoForcado = params.has('reduzido') && redParam !== '0' && redParam !== 'false';

	return {
		tempoInicial,
		congelar,
		semUi,
		variante,
		modoCamera,
		enquadramento,
		reduzidoForcado,
	};
}
