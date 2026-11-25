import type { EstadoSplashRotas } from './tipos';

export const CHAVE_VOLTAR_SEM_SPLASH = 'wr_voltar_sem_splash';
export const CHAVE_CONTAGEM_SPLASH = 'wr_splash_execucoes';

let barraDiretaExibida = false;
let puladaPorBfcacheLocal = false;

export function marcarProximaVoltaSemSplash(): void {
	try {
		window.sessionStorage.setItem(CHAVE_VOLTAR_SEM_SPLASH, '1');
	} catch {
		// ignora sessionStorage indisponível
	}
}

export function limparMarcaVoltaSemSplash(): void {
	try {
		window.sessionStorage.removeItem(CHAVE_VOLTAR_SEM_SPLASH);
	} catch {
		// ignora sessionStorage indisponível
	}
}

export function registrarBfcachePreservado(): void {
	puladaPorBfcacheLocal = true;
}

export function encerrarSplashAtivaSeHouver(): void {
	window.__wrEncerrarSplashPorNavegacao?.();
	const root = document.documentElement;
	root.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-entrada-header');
	document.querySelector('[data-splash-overlay]')?.remove();
}

/**
 * Conduz a barra discreta no carregamento direto de uma Obra.
 * Nunca bloqueia nem cobre o <h1>.
 */
export function iniciarBarraDireta(): void {
	const barra = document.querySelector<HTMLElement>('[data-wr-barra-direta]');
	if (!barra) return;

	barraDiretaExibida = true;
	const fill = barra.querySelector<HTMLElement>('[data-wr-barra-direta-fill]');

	const definirProgresso = (frac: number): void => {
		const pct = Math.round(Math.max(0, Math.min(1, frac)) * 100);
		barra.setAttribute('aria-valuenow', String(pct));
		if (fill) {
			fill.style.transition = 'transform 180ms ease-out';
			fill.style.transform = `scaleX(${frac.toFixed(3)})`;
		}
	};

	window.requestAnimationFrame(() => definirProgresso(0.62));

	const concluir = (): void => {
		definirProgresso(1);
		barra.dataset.barraEstado = 'concluida';
		window.setTimeout(() => {
			barra.style.opacity = '0';
			window.setTimeout(() => {
				barra.remove();
			}, 220);
		}, 120);
	};

	const aguardarFontes =
		document.fonts && document.fonts.ready ? document.fonts.ready.catch(() => undefined) : Promise.resolve();

	if (document.readyState === 'complete') {
		void aguardarFontes.then(concluir);
	} else {
		window.addEventListener(
			'load',
			() => {
				void aguardarFontes.then(concluir);
			},
			{ once: true },
		);
	}
}

export function obterEstadoSplashRotas(): EstadoSplashRotas {
	let execucoesNaSessao = window.__wrSplashExecucoes ?? 0;
	try {
		const bruto = window.sessionStorage.getItem(CHAVE_CONTAGEM_SPLASH);
		if (bruto !== null) {
			const n = Number(bruto);
			if (Number.isFinite(n)) execucoesNaSessao = n;
		}
	} catch {
		// ignora
	}

	return {
		execucoesNaPagina: window.__wrSplashExecucoes ?? 0,
		execucoesNaSessao,
		puladaPorVolta: Boolean(window.__wrSplashPuladaPorVolta),
		puladaPorBfcache: puladaPorBfcacheLocal || Boolean(window.__wrSplashPuladaPorBfcache),
		barraDiretaExibida,
	};
}
