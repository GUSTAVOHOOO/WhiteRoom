import { obterPalco } from '../palco';
import { criarQuarto, PARAMETROS_QUARTO, type InstanciaQuarto, type PecasReaproveitadas } from './index';
import { anexarTelemetriaQuarto } from './telemetria';

export interface OpcoesIniciarModoQuarto {
	modo: 'parado' | 'entrada';
	pecasReaproveitadas?: PecasReaproveitadas;
	svgLinhas?: SVGSVGElement | null;
	overlayEl?: HTMLElement | null;
}

function lerTempoInicialUrl(): number | null {
	const params = new URLSearchParams(window.location.search);
	const raw = params.get('t');
	if (raw === null || raw.trim() === '') return null;
	const n = Number(raw.replace(',', '.'));
	if (!Number.isFinite(n)) return null;
	return Math.max(0, Math.min(PARAMETROS_QUARTO.duracaoEntradaS, n));
}

function criarSvgHlrTemporario(): SVGSVGElement {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('data-quarto-hlr', '1');
	svg.style.position = 'fixed';
	svg.style.inset = '0';
	svg.style.width = '100%';
	svg.style.height = '100%';
	svg.style.zIndex = '5';
	svg.style.pointerEvents = 'none';
	svg.style.display = 'none';
	document.body.appendChild(svg);
	return svg;
}

/**
 * Monta o Quarto em `/?quarto` (pose final parada) ou `/?quarto=entrada` (etapa c),
 * carregado exclusivamente sob demanda via `import()` quando a URL pede `?quarto`.
 */
export function iniciarModoQuarto(opcoes: OpcoesIniciarModoQuarto): void {
	const root = document.documentElement;
	const palco = obterPalco();
	const canvas = palco.canvas;

	root.classList.add('quarto-ativo');
	canvas.style.visibility = 'visible';
	canvas.style.opacity = '1';

	const svgHlr = opcoes.svgLinhas ?? criarSvgHlrTemporario();
	const tempoUrl = lerTempoInicialUrl();
	const iniciarNaPoseFinal = opcoes.modo === 'parado' && tempoUrl === null;

	let quartoAtual: InstanciaQuarto | null = criarQuarto({
		palco,
		pecasReaproveitadas: opcoes.pecasReaproveitadas,
		svgLinhasHlr: svgHlr,
		iniciarNaPoseFinal,
	});

	if (tempoUrl !== null) {
		quartoAtual.aplicarEntrada(tempoUrl, true);
	} else if (opcoes.modo === 'parado') {
		quartoAtual.aplicarPoseFinal(true);
	}

	if (opcoes.overlayEl) {
		root.classList.remove('splash-ativa', 'splash-reduzida', 'splash-reduzida-pronta');
		opcoes.overlayEl.remove();
	}

	anexarTelemetriaQuarto({
		obterQuarto: () => quartoAtual,
		definirQuarto: (novo) => {
			quartoAtual = novo;
		},
		obterSvgHlr: () => svgHlr,
		obterFlagsAnimacao: () => ({
			concluida: true,
			movimentoReduzido:
				typeof window.matchMedia === 'function' &&
				window.matchMedia('(prefers-reduced-motion: reduce)').matches,
			cameraMoveuEmReduzido: false,
		}),
		cancelarAnimacao: () => {
			// Sem animação ativa no modo parado
		},
		pularAnimacao: async () => 0,
	});

	document.documentElement.dataset.quartoPronto = '1';
}
