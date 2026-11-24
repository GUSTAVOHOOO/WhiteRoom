import * as THREE from 'three';
import { DIRECAO_LUZ_RAW } from '../splash/cena/constantes';

export type ModoSalaP1 = 'mista' | 'planta' | 'menor' | 'cubo';
export type ModoBordaSombraP1 = 'macia' | 'dura';
export type ModoProjetorP1 = 'fino' | 'espesso';
export type ModoCameraP1 = 'persp' | 'ortho' | 'topo';

export interface PresetSalaP1 {
	id: ModoSalaP1;
	rotulo: string;
	expansaoFinal: number;
	hOlhosFinal: number;
	folgaFinal: number;
	pitchFinalGraus: number;
	fovFinalPaisagemGraus: number;
	fovFinalRetratoGraus: number;
	kPorta: number;
	kJanela: number;
}

export interface ConfigUrlP1 {
	tempoInicial: number | null;
	congelar: boolean;
	semUi: boolean;
	sala: ModoSalaP1;
	borda: ModoBordaSombraP1;
	projetor: ModoProjetorP1;
	vitrines: boolean;
	modoCamera: ModoCameraP1;
	reduzidoForcado: boolean;
}

/**
 * Quatro modos de sala da rodada 3b (briefing-r3b.md):
 * - `mista` (padrão): visitante moderadamente menor (h = 0,215 u → 1 u = 7,44 m) +
 *   planta cresce 0,65 u → piso útil 10,27 × 10,27 m, pé-direito 7,44 m, porta e janela
 *   íntegras e topo aberto visível em paisagem e retrato.
 * - `planta`: só a planta cresce (h = 0,28 u → 1 u = 5,71 m, expansão 0,96 u → 9,66 × 9,66 m).
 * - `menor`: só o visitante encolhe (h = 0,125 u → 1 u = 12,80 m, sem expandir planta → 9,34 × 9,34 m).
 * - `cubo`: proporções originais da rodada 2 (4,17 × 4,17 m), apenas para comparação.
 */
export const PRESETS_SALA_P1: Record<ModoSalaP1, PresetSalaP1> = {
	mista: {
		id: 'mista',
		rotulo: 'Mista (padrão · 10,3×10,3 m)',
		expansaoFinal: 0.65,
		hOlhosFinal: 0.215,
		folgaFinal: 0.095,
		pitchFinalGraus: 6.0,
		fovFinalPaisagemGraus: 65,
		fovFinalRetratoGraus: 78,
		kPorta: 0.54,
		kJanela: 0.52,
	},
	planta: {
		id: 'planta',
		rotulo: 'Planta (9,7×9,7 m · H 5,7 m)',
		expansaoFinal: 0.96,
		hOlhosFinal: 0.28,
		folgaFinal: 0.105,
		pitchFinalGraus: 7.0,
		fovFinalPaisagemGraus: 64,
		fovFinalRetratoGraus: 78,
		kPorta: 0.56,
		kJanela: 0.54,
	},
	menor: {
		id: 'menor',
		rotulo: 'Menor (9,3×9,3 m · H 12,8 m)',
		expansaoFinal: 0.0,
		hOlhosFinal: 0.125,
		folgaFinal: 0.055,
		pitchFinalGraus: 5.0,
		fovFinalPaisagemGraus: 68,
		fovFinalRetratoGraus: 80,
		kPorta: 0.0,
		kJanela: 0.0,
	},
	cubo: {
		id: 'cubo',
		rotulo: 'Cubo (4,2×4,2 m · R2)',
		expansaoFinal: 0.0,
		hOlhosFinal: 0.28,
		folgaFinal: 0.06,
		pitchFinalGraus: 7.0,
		fovFinalPaisagemGraus: 68,
		fovFinalRetratoGraus: 80,
		kPorta: 0.0,
		kJanela: 0.0,
	},
};

export const SALA_PADRAO_P1: ModoSalaP1 = 'mista';

export const PARAMETROS_P1 = {
	esperaInicialS: 0.4,
	duracaoEntradaS: 1.5,
	duracaoPularS: 0.24,
	duracaoReduzidoS: 0.26,

	// Altura humana de referência para a régua de escala das Vitrines (briefing-r3b.md)
	alturaOlhosMetros: 1.6,
	distanciaFocoFinal: 0.65,

	// Sol real único (rodada 3): sai da posição da splash (-0,335, 1, 0,26) até az=51°, el=41°.
	// Produz ~50% do piso visível ao sol direto, 4 manchas nomeadas (2 vales do W, furo do R,
	// vão sob o R) visíveis em paisagem (e traz o furo do R para o retrato) e contraste natural
	// entre fundo-direita e fundo-esquerda.
	solSplashRaw: new THREE.Vector3(DIRECAO_LUZ_RAW.x, DIRECAO_LUZ_RAW.y, DIRECAO_LUZ_RAW.z).normalize(),
	solFinalAzimuteGraus: 51,
	solFinalElevacaoGraus: 41,

	// Projetor fino invisível de W e R (meio-termo no plano interno das paredes para abrir os vãos
	// sem contradição nos encontros de piso/parede)
	espessuraProjetorFino: 0.02,
	// Raio angular efetivo do sol para PCSS (tan θ = 0,0155 → borda nítida ~4 px perto e penumbra macia ~20 px longe sem ghosting)
	tanRaioSolarPcss: 0.0155,

	// Janelas temporais de transição (todas contínuas via smootherstep)
	line2FadeInFimS: 0.045,
	hlrFadeOutInicioS: 0.045,
	hlrFimS: 0.115,
	line2AfinaInicioS: 0.08,
	line2AfinaFimS: 0.85,
	line2SuavizaInicioS: 0.55,
	line2SuavizaFimS: 1.15,
	espessuraLinhaQuartoPx: 1.15,

	pisoInicioS: 0.14,
	pisoFimS: 0.64,
	materiaisInicioS: 0.16,
	materiaisFimS: 0.72,
	desmascaraDireitaRS: 0.84,

	// Crescimento da sala: começa quando W e R já passaram do meio da tela (0,74 s)
	// e termina antes da cabeça terminar de subir (1,40 s < 1,50 s).
	crescimentoInicioS: 0.74,
	crescimentoFimS: 1.4,

	// Projetor fino troca ainda com o piso quase invisível (0,24 s, mesma espessura 0,135) e afina suavemente
	projetorTrocaS: 0.24,
	projetorAfinaInicioS: 0.48,
	projetorAfinaFimS: 1.12,

	corLinhaInterna: '#2A2A27',

	// Limites de continuidade de telemetria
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

export function obterPresetSala(id: ModoSalaP1 = SALA_PADRAO_P1): PresetSalaP1 {
	return PRESETS_SALA_P1[id] ?? PRESETS_SALA_P1[SALA_PADRAO_P1];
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

	const salaRaw = (params.get('sala') ?? SALA_PADRAO_P1).trim().toLowerCase();
	const sala: ModoSalaP1 =
		salaRaw === 'cubo'
			? 'cubo'
			: salaRaw === 'menor'
				? 'menor'
				: salaRaw === 'planta'
					? 'planta'
					: 'mista';

	const bordaRaw = (params.get('borda') ?? 'macia').trim().toLowerCase();
	const borda: ModoBordaSombraP1 = bordaRaw === 'dura' ? 'dura' : 'macia';

	const projRaw = (params.get('projetor') ?? 'fino').trim().toLowerCase();
	const projetor: ModoProjetorP1 = projRaw === 'espesso' ? 'espesso' : 'fino';

	const vitParam = params.get('vitrines');
	const vitrines = params.has('vitrines') && vitParam !== '0' && vitParam !== 'false';

	const camRaw = (params.get('camera') ?? (params.has('topo') ? 'topo' : 'persp'))
		.trim()
		.toLowerCase();
	const modoCamera: ModoCameraP1 =
		camRaw === 'ortho' ? 'ortho' : camRaw === 'topo' ? 'topo' : 'persp';

	const redParam = params.get('reduzido');
	const reduzidoForcado = params.has('reduzido') && redParam !== '0' && redParam !== 'false';

	return {
		tempoInicial,
		congelar,
		semUi,
		sala,
		borda,
		projetor,
		vitrines,
		modoCamera,
		reduzidoForcado,
	};
}
