import type { EstadoSplashRotas } from './tipos';

export const CHAVE_VOLTAR_SEM_SPLASH = 'wr_voltar_sem_splash';
export const CHAVE_CONTAGEM_SPLASH = 'wr_splash_execucoes';
export const CHAVE_MODO_SIMPLES = 'wr_modo_simples';

let barraDiretaExibida = false;
let puladaPorBfcacheLocal = false;

const escreverSessao = (chave: string, valor: string | null): void => {
	try {
		if (valor === null) sessionStorage.removeItem(chave);
		else sessionStorage.setItem(chave, valor);
	} catch {}
};

export const marcarProximaVoltaSemSplash = (): void => escreverSessao(CHAVE_VOLTAR_SEM_SPLASH, '1');
export const limparMarcaVoltaSemSplash = (): void => escreverSessao(CHAVE_VOLTAR_SEM_SPLASH, null);
export function estaModoSimplesAtivo(): boolean {
	const root = document.documentElement;
	if (root.dataset.wrModoSimples === '1') return true;
	if (root.classList.contains('quarto-ativo')) return false;
	try {
		if (sessionStorage.getItem(CHAVE_MODO_SIMPLES) === '1') {
			root.dataset.wrModoSimples = '1';
			return true;
		}
	} catch {}
	return false;
}
export function definirModoSimplesSessao(ativo: boolean): void {
	escreverSessao(CHAVE_MODO_SIMPLES, ativo ? '1' : null);
	if (ativo) document.documentElement.dataset.wrModoSimples = '1';
	else delete document.documentElement.dataset.wrModoSimples;
}
export const registrarBfcachePreservado = (): void => {
	puladaPorBfcacheLocal = true;
};

export function encerrarSplashAtivaSeHouver(): void {
	(window as Window & { __wrEncerrarEntradaQuarto?: () => void }).__wrEncerrarEntradaQuarto?.();
	window.__wrEncerrarSplashPorNavegacao?.();
	document.documentElement.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-entrada-header');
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
	requestAnimationFrame(() => definir(0.62));
	const fim = (): void => {
		void (document.fonts?.ready.catch(() => {}) ?? Promise.resolve()).then(() => {
			definir(1);
			barra.dataset.barraEstado = 'concluida';
			setTimeout(() => {
				barra.style.opacity = '0';
				setTimeout(() => barra.remove(), 220);
			}, 120);
		});
	};
	if (document.readyState === 'complete') fim();
	else addEventListener('load', fim, { once: true });
}

export function obterEstadoSplashRotas(): EstadoSplashRotas {
	let execucoesNaSessao = window.__wrSplashExecucoes ?? 0;
	try {
		const n = Number(sessionStorage.getItem(CHAVE_CONTAGEM_SPLASH) ?? NaN);
		if (Number.isFinite(n)) execucoesNaSessao = n;
	} catch {}
	return {
		execucoesNaPagina: window.__wrSplashExecucoes ?? 0,
		execucoesNaSessao,
		puladaPorVolta: Boolean(window.__wrSplashPuladaPorVolta),
		puladaPorBfcache: puladaPorBfcacheLocal || Boolean(window.__wrSplashPuladaPorBfcache),
		barraDiretaExibida,
	};
}
