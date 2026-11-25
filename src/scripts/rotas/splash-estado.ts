import type { EstadoSplashRotas } from './tipos';

export const CHAVE_VOLTAR_SEM_SPLASH = 'wr_voltar_sem_splash';
export const CHAVE_CONTAGEM_SPLASH = 'wr_splash_execucoes';

let barraDiretaExibida = false;
let puladaPorBfcacheLocal = false;

function escreverSessao(chave: string, valor: string | null): void {
	try {
		if (valor === null) window.sessionStorage.removeItem(chave);
		else window.sessionStorage.setItem(chave, valor);
	} catch {
		// ignora sessionStorage indisponível
	}
}

export function marcarProximaVoltaSemSplash(): void {
	escreverSessao(CHAVE_VOLTAR_SEM_SPLASH, '1');
}

export function limparMarcaVoltaSemSplash(): void {
	escreverSessao(CHAVE_VOLTAR_SEM_SPLASH, null);
}

export function registrarBfcachePreservado(): void {
	puladaPorBfcacheLocal = true;
}

export function encerrarSplashAtivaSeHouver(): void {
	const w = window as Window & { __wrEncerrarEntradaQuarto?: () => void };
	w.__wrEncerrarEntradaQuarto?.();
	window.__wrEncerrarSplashPorNavegacao?.();
	const root = document.documentElement;
	root.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-entrada-header');
	document.querySelector('[data-splash-overlay]')?.remove();
}

export function iniciarBarraDireta(): void {
	const barra = document.querySelector<HTMLElement>('[data-wr-barra-direta]');
	if (!barra) return;
	barraDiretaExibida = true;
	const fill = barra.querySelector<HTMLElement>('[data-wr-barra-direta-fill]');
	const definir = (f: number): void => {
		barra.setAttribute('aria-valuenow', String(Math.round(f * 100)));
		if (fill) {
			fill.style.transition = 'transform 180ms ease-out';
			fill.style.transform = `scaleX(${f})`;
		}
	};
	window.requestAnimationFrame(() => definir(0.62));
	const concluir = (): void => {
		definir(1);
		barra.dataset.barraEstado = 'concluida';
		window.setTimeout(() => {
			barra.style.opacity = '0';
			window.setTimeout(() => barra.remove(), 220);
		}, 120);
	};
	const fim = (): void => {
		void (document.fonts?.ready.catch(() => undefined) ?? Promise.resolve()).then(concluir);
	};
	if (document.readyState === 'complete') fim();
	else window.addEventListener('load', fim, { once: true });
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
