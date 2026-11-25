import type { Palco } from '../palco/tipos';
import { encerrarSplashAtivaSeHouver } from './splash-estado';
import type { ControlavelQuarto, IdObra } from './tipos';

const SIMBOLO_PALCO = Symbol.for('wr.palco');

type ModuloModoQuarto = typeof import('../quarto/modo-quarto');

const controlaveisExtras = new Set<ControlavelQuarto>();
let ganchosQuartoOcioso: {
	aoEntrar?: (obra: IdObra) => void;
	aoEnquadrar?: (obra: IdObra) => void;
} = {};
let desregistrarOcioso: (() => void) | null = null;
let promessaModuloQuarto: Promise<ModuloModoQuarto> | null = null;
let promessaPreparoOcioso: Promise<boolean> | null = null;
let quartoPrecarregadoOcioso = false;
let semWebGL = false;
let timerOcioso: number | null = null;
let idleCallbackId: number | null = null;

export function configurarGanchosQuartoOcioso(ganchos: {
	aoEntrar: (obra: IdObra) => void;
	aoEnquadrar: (obra: IdObra) => void;
}): void {
	ganchosQuartoOcioso = ganchos;
}

function garantirControlavelOcioso(mod: ModuloModoQuarto): boolean {
	if (mod.obterModoQuartoAtivo()) return true;
	const ctrl = mod.prepararQuartoOcioso(ganchosQuartoOcioso);
	if (!ctrl) return false;
	desregistrarOcioso?.();
	desregistrarOcioso = registrarControlavelQuarto({
		pausar: () => ctrl.pausar(),
		retomar: (lista) => ctrl.retomar(lista),
	});
	return true;
}

function obterPalcoDoCanvas(): Palco | null {
	const canvas = document.querySelector<HTMLCanvasElement>('[data-palco]');
	if (!canvas) return null;
	return (canvas as HTMLCanvasElement & Record<symbol, Palco | undefined>)[SIMBOLO_PALCO] ?? null;
}

function carregarModuloQuarto(): Promise<ModuloModoQuarto> {
	if (!promessaModuloQuarto) {
		promessaModuloQuarto = import('../quarto/modo-quarto');
	}
	return promessaModuloQuarto;
}

export function registrarControlavelQuarto(controlavel: ControlavelQuarto): () => void {
	controlaveisExtras.add(controlavel);
	return () => {
		controlaveisExtras.delete(controlavel);
	};
}

export function obterPalcoAtivo(): Palco | null {
	return obterPalcoDoCanvas();
}

export function foiQuartoPrecarregadoOcioso(): boolean {
	return quartoPrecarregadoOcioso;
}

export function cancelarPreloadOciosoPendente(): void {
	if (timerOcioso !== null) {
		window.clearTimeout(timerOcioso);
		timerOcioso = null;
	}
	const w = window as Window & { cancelIdleCallback?: (id: number) => void };
	if (idleCallbackId !== null && typeof w.cancelIdleCallback === 'function') {
		w.cancelIdleCallback(idleCallbackId);
		idleCallbackId = null;
	}
}

export function agendarPreloadQuartoOcioso(estaNaObraAinda: () => boolean): void {
	if (semWebGL || promessaPreparoOcioso || obterPalcoDoCanvas()) return;

	const executar = (): void => {
		if (!estaNaObraAinda() || semWebGL || promessaPreparoOcioso) return;
		promessaPreparoOcioso = carregarModuloQuarto()
			.then((mod) => {
				if (garantirControlavelOcioso(mod)) {
					quartoPrecarregadoOcioso = true;
					return true;
				}
				semWebGL = true;
				return false;
			})
			.catch(() => ((semWebGL = true), false));
	};

	const agendar = (): void => {
		window.requestAnimationFrame(() =>
			window.requestAnimationFrame(() => {
				if (!estaNaObraAinda()) return;
				timerOcioso = window.setTimeout(() => {
					timerOcioso = null;
					if (!estaNaObraAinda()) return;
					const w = window as Window & {
						requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
					};
					if (typeof w.requestIdleCallback === 'function') {
						idleCallbackId = w.requestIdleCallback(() => ((idleCallbackId = null), executar()), { timeout: 600 });
					} else {
						executar();
					}
				}, 450);
			}),
		);
	};

	if (document.readyState === 'complete') agendar();
	else window.addEventListener('load', agendar, { once: true });
}

export function pausarInteracaoQuarto(): void {
	for (const ctrl of controlaveisExtras) {
		try {
			ctrl.pausar();
		} catch {
			// protege troca de rota contra falha em assinante externo
		}
	}
}

export function pausarQuarto(): void {
	pausarInteracaoQuarto();

	const palco = obterPalcoDoCanvas();
	if (palco) {
		palco.pausar();
		palco.canvas.style.opacity = '0';
	} else {
		const canvas = document.querySelector<HTMLCanvasElement>('[data-palco]');
		if (canvas) canvas.style.opacity = '0';
	}

	encerrarSplashAtivaSeHouver();
	document.documentElement.classList.remove('quarto-ativo');
}

/**
 * Garante o Quarto pronto em pose final (sem splash) e desenha o primeiro quadro
 * antes de o véu da Passagem abrir — 0 canvas branco, 0 clarão, 0 salto de câmera.
 */
export async function garantirERetomarQuarto(
	iniciarOculto = false,
	signal?: AbortSignal,
): Promise<boolean> {
	if (signal?.aborted) return false;
	cancelarPreloadOciosoPendente();

	if (semWebGL) {
		return false;
	}

	// Se a home caiu para fallback HTML por falta de WebGL na entrada inicial
	if (window.__wrSplashEstado?.usouFallback && window.__wrSplashEstado.motivoFallback === 'sem-webgl') {
		semWebGL = true;
		return false;
	}

	let palco = obterPalcoDoCanvas();
	if (!palco) {
		if (promessaPreparoOcioso) {
			const ok = await promessaPreparoOcioso;
			if (!ok || signal?.aborted) return false;
		} else {
			try {
				const mod = await carregarModuloQuarto();
				if (signal?.aborted) return false;
				if (!garantirControlavelOcioso(mod)) {
					semWebGL = true;
					return false;
				}
			} catch {
				if (!signal?.aborted) semWebGL = true;
				return false;
			}
		}
		if (signal?.aborted) return false;
		palco = obterPalcoDoCanvas();
	}

	if (signal?.aborted || !palco || !palco.obterCenaAtiva()) {
		return false;
	}

	encerrarSplashAtivaSeHouver();
	document.documentElement.classList.add('quarto-ativo');

	palco.canvas.style.visibility = 'visible';
	palco.canvas.style.opacity = iniciarOculto ? '0' : '1';

	if (palco.estaPausado()) {
		palco.retomar();
	} else {
		palco.redimensionarAgora();
		palco.desenharAgora();
	}

	return true;
}

/**
 * Contrato com a Q4: chamado SOMENTE após `replaceWith(<main>)` na remontagem do Quarto,
 * entregando a nova lista `[data-quarto-obras]` já conectada ao DOM (via `retomar(listaObras)`
 * e pelo evento `wr:quarto-remontado`).
 */
export function notificarRetomadaQuarto(mainEl?: HTMLElement | null): void {
	const raiz = mainEl ?? document.getElementById('wr-conteudo') ?? document.querySelector<HTMLElement>('main');
	const listaObras = raiz?.querySelector<HTMLElement>('[data-quarto-obras]') ?? null;
	for (const ctrl of controlaveisExtras) {
		try {
			ctrl.retomar(listaObras);
		} catch {
			// protege retomada contra falha em assinante externo
		}
	}
	window.dispatchEvent(
		new CustomEvent('wr:quarto-remontado', {
			detail: { main: raiz, listaObras },
		}),
	);
}

export function restaurarVisualQuartoAposCancelamento(noQuarto: boolean): void {
	const palco = obterPalcoDoCanvas();
	if (noQuarto) {
		if (semWebGL) return;
		if (palco && palco.obterCenaAtiva()) {
			document.documentElement.classList.add('quarto-ativo');
			palco.canvas.style.visibility = 'visible';
			palco.canvas.style.opacity = '1';
			if (palco.estaPausado()) palco.retomar();
			else palco.desenharAgora();
		}
	} else if (
		(palco && !palco.estaPausado()) ||
		document.documentElement.classList.contains('quarto-ativo')
	) {
		pausarQuarto();
	}
}
