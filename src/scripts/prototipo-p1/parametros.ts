import * as THREE from 'three';
import { DIRECAO_LUZ_RAW } from '../splash/cena/constantes';

export type VarianteSombraP1 = 'a' | 'b';
export type ModoCameraP1 = 'persp' | 'ortho' | 'topo';

export interface ConfigUrlP1 {
	tempoInicial: number | null;
	congelar: boolean;
	semUi: boolean;
	variante: VarianteSombraP1;
	modoCamera: ModoCameraP1;
	reduzidoForcado: boolean;
}

/**
 * Parâmetros calibrados na varredura numérica de P1 (docs/gauntlet/p1/estado.md).
 * O Quarto é o cubo ampliado [-0,5, +0,5]³ com paredes de 0,135 (interior [-0,365, +0,365]²).
 */
export const PARAMETROS_P1 = {
	esperaInicialS: 0.4,
	duracaoEntradaS: 1.5,
	duracaoPularS: 0.24,
	duracaoReduzidoS: 0.26,

	// Pose final da câmera (no plano diagonal X = Z, azimute 45° fixo, roll 0° fixo)
	// cFinal = 0,305 → distância às paredes W e R = 0,365 - 0,305 = 0,060 u (folga segura ≥ 4× near)
	cFinal: 0.305,
	// yOlhos = -0,14 → altura relativa h = 0,36 da altura da parede (porta inteira, janela inteira e piso equilibrado)
	yOlhosFinal: -0.14,
	// Cabeça levanta de 33,37° para 8,0° para baixo, concentrada no fim da descida
	pitchFinalGraus: 8.0,
	// Distância ao ponto de foco interno na pose final (determina h_foco final)
	distanciaFocoFinal: 0.65,
	// FOV vertical final (mais aberto em retrato para preservar largura horizontal de W e R)
	fovFinalPaisagemGraus: 72,
	fovFinalRetratoGraus: 94,

	// Sol: sai da posição da splash (-0,335, 1, 0,26) e vai para trás do visitante (+X, +Y, +Z).
	// Varredura 1-sol real: azimute 45° e elevação 52° maximizam o compromisso entre fração no piso
	// (~53% W / ~52% R), abertura do furo do R e área iluminada clara no fundo do Quarto.
	solSplashRaw: new THREE.Vector3(DIRECAO_LUZ_RAW.x, DIRECAO_LUZ_RAW.y, DIRECAO_LUZ_RAW.z).normalize(),
	solFinalAzimuteGraus: 45,
	solFinalElevacaoGraus: 52,

	// Janelas temporais de transição de camadas (em fração u = t / duracaoEntradaS)
	hlrFimS: 0.12, // HLR SVG some completamente antes de o FOV passar de 0,5°
	linhas3dInicioS: 0.08,
	linhas3dFimS: 0.28,
	pisoInicioS: 0.2,
	pisoFimS: 0.62,
	sombraPisoInicioS: 0.3,
	sombraPisoFimS: 0.78,
	materiaisInicioS: 0.22,
	materiaisFimS: 0.68,
	// Desliga o discard isométrico de fundo-direita quando a silhueta externa do R já saiu do quadro
	desmascaraDireitaRS: 0.86,

	// Cores adicionais do Quarto (linguagem da marca: branco quente, plano chapado, sombra 2 tons)
	corPisoLit: '#F5F4F0',
	corLinhaInterna: '#2A2A27',

	// Limites de continuidade de telemetria (justificados em docs/gauntlet/p1/estado.md):
	// Velocidade de pico de um vértice cruzando 60% da tela em ~0,4 s de entrada suave ≈ 2400 px/s;
	// limite conservador de 3200 px/s (em 1440×900) e salto máximo entre quadros a 60 Hz de 55 px.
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

	const varRaw = (params.get('variante') ?? 'a').trim().toLowerCase();
	const variante: VarianteSombraP1 = varRaw === 'b' ? 'b' : 'a';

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
		variante,
		modoCamera,
		reduzidoForcado,
	};
}
