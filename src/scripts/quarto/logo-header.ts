import { smootherstep } from './camera';

export const HEADER_FADE_INICIO_S = 1.06;
export const HEADER_FADE_FIM_S = 1.28;
export const LOGO_TRACO_INICIO_S = 1.14;
export const LOGO_TRACO_DURACAO_S = 0.42;
export const LOGO_FACES_INICIO_S = 1.5;
export const LOGO_FACES_DURACAO_S = 0.24;
export const DURACAO_TOTAL_CHEGADA_QUARTO_S = LOGO_FACES_INICIO_S + LOGO_FACES_DURACAO_S; // 1.74 s (4.34 s total)

export interface ControladorLogoHeader {
	prepararEntrada: () => void;
	aplicarTempo: (tQuartoSeg: number) => void;
	concluirImediatamente: () => void;
}

/**
 * Controla o surgimento do header e o desenho em traço da logo (`whiteroom-logo-header.svg`)
 * no fim da descida no Quarto: primeiro os contornos (~0,42 s) e depois os preenchimentos (~0,24 s).
 * Ao finalizar, remove qualquer estilo inline para garantir 0,0000% de diferença contra o header estático
 * e CLS estritamente igual a 0.
 */
export function criarControladorLogoHeader(): ControladorLogoHeader {
	const root = document.documentElement;
	const headerEl = document.querySelector<HTMLElement>('header');
	const linkEl = headerEl?.querySelector<HTMLAnchorElement>('a') ?? null;
	const alvoEl = document.querySelector<HTMLElement>('[data-splash-alvo]');
	const contornoEl = alvoEl?.querySelector<SVGPathElement>('[data-logo-camada="contorno"]') ?? null;
	const facesEl = alvoEl?.querySelector<SVGGElement>('[data-logo-camada="faces"]') ?? null;

	let comprimentoCache: number | null = null;
	let animouEntrada = false;
	const obterComprimento = (): number => {
		if (comprimentoCache !== null) return comprimentoCache;
		if (!contornoEl) return 0;
		try {
			const total = contornoEl.getTotalLength();
			comprimentoCache = Number.isFinite(total) && total > 0 ? total : 0;
		} catch {
			comprimentoCache = 0;
		}
		return comprimentoCache;
	};

	const limparAtributoStyleSeVazio = (el: Element | null): void => {
		if (el && el.getAttribute('style') === '') {
			el.removeAttribute('style');
		}
	};

	const concluirImediatamente = (): void => {
		const precisouLimparCamada = animouEntrada;
		animouEntrada = false;
		root.classList.remove('quarto-entrada-header');
		if (headerEl) {
			headerEl.style.removeProperty('opacity');
			headerEl.style.removeProperty('pointer-events');
			if (precisouLimparCamada) {
				// Força o Chromium a descartar a camada compositada da animação de opacidade
				// sobre fundo transparente, mantendo pintura idêntica ao estado parado e ao bfcache (0 CLS).
				headerEl.style.visibility = 'hidden';
				void headerEl.offsetHeight;
				headerEl.style.removeProperty('visibility');
			}
			limparAtributoStyleSeVazio(headerEl);
		}
		if (linkEl) {
			linkEl.style.removeProperty('pointer-events');
			limparAtributoStyleSeVazio(linkEl);
		}
		if (alvoEl) {
			alvoEl.style.removeProperty('visibility');
			limparAtributoStyleSeVazio(alvoEl);
		}
		if (contornoEl) {
			contornoEl.style.removeProperty('stroke-dasharray');
			contornoEl.style.removeProperty('stroke-dashoffset');
			contornoEl.style.removeProperty('opacity');
			limparAtributoStyleSeVazio(contornoEl);
		}
		if (facesEl) {
			facesEl.style.removeProperty('opacity');
			limparAtributoStyleSeVazio(facesEl);
		}
		root.dataset.headerLogoPronta = '1';
	};

	const prepararEntrada = (): void => {
		animouEntrada = true;
		delete root.dataset.headerLogoPronta;
		root.classList.add('quarto-entrada-header');
		if (headerEl) {
			headerEl.style.opacity = '0';
		}
		if (linkEl) {
			linkEl.style.removeProperty('pointer-events');
			limparAtributoStyleSeVazio(linkEl);
		}
		if (alvoEl) {
			alvoEl.style.visibility = 'visible';
		}
		if (contornoEl) {
			contornoEl.style.opacity = '0';
		}
		if (facesEl) {
			facesEl.style.opacity = '0';
		}
	};

	const aplicarTempo = (tQuartoSeg: number): void => {
		if (tQuartoSeg >= DURACAO_TOTAL_CHEGADA_QUARTO_S - 1e-4) {
			concluirImediatamente();
			return;
		}

		// Antes do início do fade do header (1,06 s), o header já está oculto por CSS: evita getTotalLength/layout
		if (tQuartoSeg < HEADER_FADE_INICIO_S) {
			if (root.dataset.headerLogoPronta === '1' || !root.classList.contains('quarto-entrada-header')) {
				prepararEntrada();
			}
			return;
		}

		delete root.dataset.headerLogoPronta;
		root.classList.add('quarto-entrada-header');

		const opHeader = smootherstep(
			(tQuartoSeg - HEADER_FADE_INICIO_S) / (HEADER_FADE_FIM_S - HEADER_FADE_INICIO_S),
		);
		if (headerEl) {
			headerEl.style.opacity = opHeader.toFixed(4);
		}
		if (linkEl) {
			if (opHeader > 0.5) {
				linkEl.style.pointerEvents = 'auto';
			} else {
				linkEl.style.removeProperty('pointer-events');
				limparAtributoStyleSeVazio(linkEl);
			}
		}
		if (alvoEl) {
			alvoEl.style.visibility = 'visible';
		}

		const pTraco = smootherstep((tQuartoSeg - LOGO_TRACO_INICIO_S) / LOGO_TRACO_DURACAO_S);
		const len = obterComprimento();
		if (contornoEl && len > 0) {
			if (pTraco <= 0.0005) {
				const lenStr = len.toFixed(2);
				contornoEl.style.strokeDasharray = `${lenStr} ${lenStr}`;
				contornoEl.style.strokeDashoffset = lenStr;
				contornoEl.style.opacity = '0';
			} else if (pTraco >= 0.9995) {
				contornoEl.style.removeProperty('stroke-dasharray');
				contornoEl.style.removeProperty('stroke-dashoffset');
				contornoEl.style.removeProperty('opacity');
			} else {
				const lenStr = len.toFixed(2);
				contornoEl.style.strokeDasharray = `${lenStr} ${lenStr}`;
				contornoEl.style.strokeDashoffset = ((1 - pTraco) * len).toFixed(2);
				contornoEl.style.opacity = '1';
			}
		}

		const pFaces = smootherstep((tQuartoSeg - LOGO_FACES_INICIO_S) / LOGO_FACES_DURACAO_S);
		if (facesEl) {
			if (pFaces <= 0.0005) {
				facesEl.style.opacity = '0';
			} else if (pFaces >= 0.9995) {
				facesEl.style.removeProperty('opacity');
			} else {
				facesEl.style.opacity = pFaces.toFixed(4);
			}
		}
	};

	return {
		prepararEntrada,
		aplicarTempo,
		concluirImediatamente,
	};
}
