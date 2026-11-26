import { smootherstep } from './camera';

export const HEADER_FADE_INICIO_S = 1.06;
export const HEADER_FADE_FIM_S = 1.28;
export const LOGO_TRACO_INICIO_S = 1.14;
export const LOGO_TRACO_DURACAO_S = 0.42;
export const LOGO_FACES_INICIO_S = 1.5;
export const LOGO_FACES_DURACAO_S = 0.24;
export const DURACAO_TOTAL_CHEGADA_QUARTO_S = LOGO_FACES_INICIO_S + LOGO_FACES_DURACAO_S;

export interface ControladorLogoHeader {
	prepararEntrada: () => void;
	aplicarTempo: (tQuartoSeg: number) => void;
	concluirImediatamente: () => void;
}

const limpar = (el: HTMLElement | SVGElement | null, ...props: string[]): void => {
	if (!el) return;
	for (const p of props) el.style.removeProperty(p);
	if (!el.getAttribute('style')) el.removeAttribute('style');
};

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

	const concluirImediatamente = (): void => {
		const precisou = animouEntrada;
		animouEntrada = false;
		root.classList.remove('quarto-entrada-header');
		if (headerEl) {
			limpar(headerEl, 'opacity', 'pointer-events');
			if (precisou) {
				headerEl.style.visibility = 'hidden';
				void headerEl.offsetHeight;
				limpar(headerEl, 'visibility');
			}
		}
		limpar(linkEl, 'pointer-events');
		limpar(alvoEl, 'visibility');
		limpar(contornoEl, 'stroke-dasharray', 'stroke-dashoffset', 'opacity');
		limpar(facesEl, 'opacity');
		root.dataset.headerLogoPronta = '1';
	};

	const prepararEntrada = (): void => {
		animouEntrada = true;
		delete root.dataset.headerLogoPronta;
		root.classList.add('quarto-entrada-header');
		if (headerEl) headerEl.style.opacity = '0';
		limpar(linkEl, 'pointer-events');
		if (alvoEl) alvoEl.style.visibility = 'visible';
		if (contornoEl) contornoEl.style.opacity = '0';
		if (facesEl) facesEl.style.opacity = '0';
	};

	const aplicarTempo = (t: number): void => {
		if (t >= DURACAO_TOTAL_CHEGADA_QUARTO_S - 1e-4) return concluirImediatamente();
		if (t < HEADER_FADE_INICIO_S) {
			if (root.dataset.headerLogoPronta === '1' || !root.classList.contains('quarto-entrada-header')) prepararEntrada();
			return;
		}
		delete root.dataset.headerLogoPronta;
		root.classList.add('quarto-entrada-header');

		const opH = smootherstep((t - HEADER_FADE_INICIO_S) / (HEADER_FADE_FIM_S - HEADER_FADE_INICIO_S));
		if (headerEl) headerEl.style.opacity = opH.toFixed(4);
		if (linkEl) opH > 0.5 ? (linkEl.style.pointerEvents = 'auto') : limpar(linkEl, 'pointer-events');
		if (alvoEl) alvoEl.style.visibility = 'visible';

		const pTraco = smootherstep((t - LOGO_TRACO_INICIO_S) / LOGO_TRACO_DURACAO_S);
		const len = obterComprimento();
		if (contornoEl && len > 0) {
			if (pTraco >= 0.9995) {
				limpar(contornoEl, 'stroke-dasharray', 'stroke-dashoffset', 'opacity');
			} else {
				const s = len.toFixed(2);
				contornoEl.style.strokeDasharray = `${s} ${s}`;
				contornoEl.style.strokeDashoffset = pTraco <= 0.0005 ? s : ((1 - pTraco) * len).toFixed(2);
				contornoEl.style.opacity = pTraco <= 0.0005 ? '0' : '1';
			}
		}

		const pFaces = smootherstep((t - LOGO_FACES_INICIO_S) / LOGO_FACES_DURACAO_S);
		if (facesEl) {
			if (pFaces >= 0.9995) limpar(facesEl, 'opacity');
			else facesEl.style.opacity = pFaces <= 0.0005 ? '0' : pFaces.toFixed(4);
		}
	};

	return { prepararEntrada, aplicarTempo, concluirImediatamente };
}
