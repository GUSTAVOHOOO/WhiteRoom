import * as THREE from 'three';
import { DIRECAO_LUZ_RAW, ESPESSURA_PAREDE } from '../splash/cena/constantes';

export const BORDA_INTERNA = 0.5 - ESPESSURA_PAREDE; // 0.365

export const PORTA_LARGURA = 0.26; // z base: -0.105 .. +0.155
export const PORTA_ALTURA = 0.675; // y: -0.500 .. +0.175
export const PORTA_Z_BASE_MIN = -0.105;
export const PORTA_Z_BASE_MAX = 0.155;
export const PORTA_RAZAO_HW = PORTA_ALTURA / PORTA_LARGURA;

export const JANELA_LARGURA = 0.38; // x base: -0.190 .. +0.190
export const JANELA_ALTURA = 0.3; // y: +0.025 .. +0.325
export const JANELA_X_BASE_MIN = -0.19;
export const JANELA_X_BASE_MAX = 0.19;
export const JANELA_RAZAO_WH = JANELA_LARGURA / JANELA_ALTURA;

/**
 * Parâmetros de produção do Quarto — configuração única aprovada pelo dono na P1:
 * planta ampla (9,66 × 9,66 m · pé-direito 5,71 m · olhos a 1,60 m),
 * borda macia (PCSS) e sombra projetada pela espessura real de W e R.
 */
export const PARAMETROS_QUARTO = {
	duracaoEntradaS: 1.5,
	duracaoPularS: 0.24,
	duracaoReduzidoS: 0.26,

	// Geometria e enquadramento aprovados (planta: 1 u = 5,714 m)
	expansaoFinal: 0.96,
	alturaOlhosFinal: 0.28,
	alturaOlhosMetros: 1.6,
	folgaFinal: 0.105,
	pitchFinalGraus: 7.0,
	fovFinalPaisagemGraus: 64,
	fovFinalRetratoGraus: 78,
	distanciaFocoFinal: 0.65,
	kPorta: 0.56,
	kJanela: 0.54,

	// Sol real único: sai da direção da splash até azimute 51°, elevação 41°
	solSplash: new THREE.Vector3(DIRECAO_LUZ_RAW.x, DIRECAO_LUZ_RAW.y, DIRECAO_LUZ_RAW.z).normalize(),
	solFinalAzimuteGraus: 51,
	solFinalElevacaoGraus: 41,
	tanRaioSolarPcss: 0.0155,

	// Janelas temporais da transição (suaves por smootherstep):
	// contorno HLR encerra em até 0,016 s (<= 0,024 s) sem fantasma sobre Line2,
	// enquanto as linhas de construção da splash saem suavemente até 0,115 s.
	line2FadeInFimS: 0.012,
	hlrFadeOutInicioS: 0.006,
	hlrFimS: 0.016,
	construcaoFadeOutInicioS: 0.024,
	construcaoFimS: 0.115,
	line2AfinaInicioS: 0.1,
	line2AfinaFimS: 0.85,
	line2SuavizaInicioS: 0.55,
	line2SuavizaFimS: 1.15,
	espessuraLinhaQuartoPx: 1.15,

	pisoInicioS: 0.14,
	pisoFimS: 0.64,
	pisoTomSalaInicioS: 0.95,
	pisoTomSalaFimS: 1.38,
	materiaisInicioS: 0.16,
	materiaisFimS: 0.72,
	desmascaraDireitaRS: 0.84,

	crescimentoInicioS: 0.74,
	crescimentoFimS: 1.4,

	corLinhaInterna: '#2A2A27',
} as const;

export function calcularDirecaoSolFinal(): THREE.Vector3 {
	const az = THREE.MathUtils.degToRad(PARAMETROS_QUARTO.solFinalAzimuteGraus);
	const el = THREE.MathUtils.degToRad(PARAMETROS_QUARTO.solFinalElevacaoGraus);
	return new THREE.Vector3(
		Math.cos(el) * Math.cos(az),
		Math.sin(el),
		Math.cos(el) * Math.sin(az),
	).normalize();
}
