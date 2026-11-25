import type { Palco } from '../palco/tipos';
import type { ControlavelQuarto } from './tipos';

const SIMBOLO_PALCO = Symbol.for('wr.palco');

type ModuloModoQuarto = typeof import('../quarto/modo-quarto');

const controlaveisExtras = new Set<ControlavelQuarto>();
let promessaModuloQuarto: Promise<ModuloModoQuarto> | null = null;
let promessaPreparoOcioso: Promise<boolean> | null = null;
let quartoPrecarregadoOcioso = false;
let semWebGL = false;
let pausadoPorRota = false;
let timerOcioso: number | null = null;
let idleCallbackId: number | null = null;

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

/**
 * Em link direto para Obra, baixa Three + Quarto + Vitrines somente depois que o texto
 * (<h1>) já foi pintado na tela e o navegador fica ocioso. Mantém tudo pausado (0 draws/s)
 * até a volta ao Quarto.
 */
export function agendarPreloadQuartoOcioso(estaNaObraAinda: () => boolean): void {
	if (semWebGL || promessaPreparoOcioso || obterPalcoDoCanvas()) return;

	const executarPreload = (): void => {
		if (!estaNaObraAinda() || semWebGL || promessaPreparoOcioso) return;
		promessaPreparoOcioso = carregarModuloQuarto()
			.then((mod) => {
				if (mod.obterQuartoAtivo()) {
					quartoPrecarregadoOcioso = true;
					return true;
				}
				const inst = mod.prepararQuartoOcioso();
				if (!inst) {
					semWebGL = true;
					return false;
				}
				quartoPrecarregadoOcioso = true;
				return true;
			})
			.catch(() => {
				semWebGL = true;
				return false;
			});
	};

	const agendarNoOcioso = (): void => {
		// Aguarda 2 quadros + janela curta após o load para que <h1> pinte e cliques imediatos
		// (como Próxima Obra) não disputem a thread principal com a compilação WebGL ociosa.
		window.requestAnimationFrame(() => {
			window.requestAnimationFrame(() => {
				if (!estaNaObraAinda()) return;
				timerOcioso = window.setTimeout(() => {
					timerOcioso = null;
					if (!estaNaObraAinda()) return;
					const w = window as Window & {
						requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
					};
					if (typeof w.requestIdleCallback === 'function') {
						idleCallbackId = w.requestIdleCallback(
							() => {
								idleCallbackId = null;
								executarPreload();
							},
							{ timeout: 600 },
						);
					} else {
						executarPreload();
					}
				}, 450);
			});
		});
	};

	if (document.readyState === 'complete') {
		agendarNoOcioso();
	} else {
		window.addEventListener('load', agendarNoOcioso, { once: true });
	}
}

export function pausarQuarto(): void {
	pausadoPorRota = true;
	for (const ctrl of controlaveisExtras) {
		try {
			ctrl.pausar();
		} catch {
			// protege troca de rota contra falha em assinante externo
		}
	}

	const palco = obterPalcoDoCanvas();
	if (palco) {
		palco.pausar();
		palco.canvas.style.opacity = '0';
	} else {
		const canvas = document.querySelector<HTMLCanvasElement>('[data-palco]');
		if (canvas) {
			canvas.style.opacity = '0';
		}
	}

	document.documentElement.classList.remove(
		'quarto-ativo',
		'splash-ativa',
		'splash-reduzida',
		'quarto-entrada-header',
	);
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
				if (!mod.obterQuartoAtivo()) {
					const inst = mod.prepararQuartoOcioso();
					if (!inst) {
						semWebGL = true;
						return false;
					}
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

	pausadoPorRota = false;
	const root = document.documentElement;
	root.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-entrada-header');
	document.querySelector('[data-splash-overlay]')?.remove();
	root.classList.add('quarto-ativo');

	palco.canvas.style.visibility = 'visible';
	palco.canvas.style.opacity = iniciarOculto ? '0' : '1';

	if (palco.estaPausado()) {
		palco.retomar();
	} else {
		palco.redimensionarAgora();
		palco.desenharAgora();
	}

	for (const ctrl of controlaveisExtras) {
		try {
			ctrl.retomar();
		} catch {
			// protege retomada contra falha em assinante externo
		}
	}

	return true;
}

export function restaurarVisualQuartoAposCancelamento(noQuarto: boolean): void {
	const palco = obterPalcoDoCanvas();
	if (noQuarto) {
		if (semWebGL) return;
		if (palco && palco.obterCenaAtiva()) {
			pausadoPorRota = false;
			document.documentElement.classList.add('quarto-ativo');
			palco.canvas.style.visibility = 'visible';
			palco.canvas.style.opacity = '1';
			if (palco.estaPausado()) {
				palco.retomar();
			} else {
				palco.desenharAgora();
			}
		}
	} else {
		if (palco && !palco.estaPausado()) {
			pausarQuarto();
		}
	}
}

export function estaPausadoPorRota(): boolean {
	return pausadoPorRota;
}
