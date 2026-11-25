import type { Palco } from '../palco/tipos';
import { obterMain } from './caminho';
import { encerrarSplashAtivaSeHouver, estaModoSimplesAtivo } from './splash-estado';
import type { ControlavelQuarto, IdObra } from './tipos';

const SIMBOLO_PALCO = Symbol.for('wr.palco');
type ModuloModoQuarto = typeof import('../quarto/modo-quarto');

const controlaveis = new Set<ControlavelQuarto>();
let ganchosOcioso: { aoEntrar?: (obra: IdObra) => void; aoEnquadrar?: (obra: IdObra) => void } = {};
let desregOcioso: (() => void) | null = null;
let promMod: Promise<ModuloModoQuarto> | null = null;
let promOcioso: Promise<boolean> | null = null;
let precarregado = false;
let semWebGL = false;
let tmOcioso: number | null = null;
let idleId: number | null = null;

export function configurarGanchosQuartoOcioso(ganchos: {
	aoEntrar: (obra: IdObra) => void;
	aoEnquadrar: (obra: IdObra) => void;
}): void {
	ganchosOcioso = ganchos;
}

export function registrarControlavelQuarto(controlavel: ControlavelQuarto): () => void {
	controlaveis.add(controlavel);
	return () => controlaveis.delete(controlavel);
}

export function obterPalcoAtivo(): Palco | null {
	const c = document.querySelector<HTMLCanvasElement>('[data-palco]');
	return c ? ((c as HTMLCanvasElement & Record<symbol, Palco | undefined>)[SIMBOLO_PALCO] ?? null) : null;
}

export const foiQuartoPrecarregadoOcioso = (): boolean => precarregado;

const carregarMod = (): Promise<ModuloModoQuarto> => (promMod ??= import('../quarto/modo-quarto'));

function garantirControlavelOcioso(mod: ModuloModoQuarto): boolean {
	if (mod.obterModoQuartoAtivo()) return true;
	const ctrl = mod.prepararQuartoOcioso(ganchosOcioso);
	if (!ctrl) return false;
	desregOcioso?.();
	desregOcioso = registrarControlavelQuarto({ pausar: () => ctrl.pausar(), retomar: (l) => ctrl.retomar(l) });
	return true;
}

export function cancelarPreloadOciosoPendente(): void {
	if (tmOcioso !== null) {
		clearTimeout(tmOcioso);
		tmOcioso = null;
	}
	const w = window as Window & { cancelIdleCallback?: (id: number) => void };
	if (idleId !== null) {
		w.cancelIdleCallback?.(idleId);
		idleId = null;
	}
}

export function agendarPreloadQuartoOcioso(estaNaObraAinda: () => boolean): void {
	if (semWebGL || promOcioso || obterPalcoAtivo() || estaModoSimplesAtivo()) return;
	const executar = (): void => {
		if (!estaNaObraAinda() || semWebGL || promOcioso) return;
		promOcioso = carregarMod()
			.then((mod) => (garantirControlavelOcioso(mod) ? ((precarregado = true), true) : ((semWebGL = true), false)))
			.catch(() => ((semWebGL = true), false));
	};
	const agendar = (): void => {
		requestAnimationFrame(() =>
			requestAnimationFrame(() => {
				if (!estaNaObraAinda()) return;
				tmOcioso = setTimeout(() => {
					tmOcioso = null;
					if (!estaNaObraAinda()) return;
					const w = window as Window & {
						requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
					};
					if (w.requestIdleCallback) idleId = w.requestIdleCallback(() => ((idleId = null), executar()), { timeout: 600 });
					else executar();
				}, 450);
			}),
		);
	};
	if (document.readyState === 'complete') agendar();
	else addEventListener('load', agendar, { once: true });
}

export function pausarInteracaoQuarto(): void {
	for (const ctrl of controlaveis) {
		try {
			ctrl.pausar();
		} catch {}
	}
}

export function pausarQuarto(): void {
	pausarInteracaoQuarto();
	const palco = obterPalcoAtivo();
	if (palco) {
		palco.pausar();
		palco.canvas.style.opacity = '0';
	} else {
		const c = document.querySelector<HTMLCanvasElement>('[data-palco]');
		if (c) c.style.opacity = '0';
	}
	encerrarSplashAtivaSeHouver();
	document.documentElement.classList.remove('quarto-ativo');
}

function mostrarERetomarPalco(palco: Palco, opacidade: string, redim: boolean): void {
	document.documentElement.classList.add('quarto-ativo');
	palco.canvas.style.visibility = 'visible';
	palco.canvas.style.opacity = opacidade;
	if (palco.estaPausado()) palco.retomar();
	else {
		if (redim) palco.redimensionarAgora();
		palco.desenharAgora();
	}
}

export async function garantirERetomarQuarto(
	iniciarOculto = false,
	signal?: AbortSignal,
	ignorarSimples = false,
): Promise<boolean> {
	if (signal?.aborted || (!ignorarSimples && estaModoSimplesAtivo())) return false;
	cancelarPreloadOciosoPendente();
	if (semWebGL || window.__wrSplashEstado?.motivoFallback === 'sem-webgl') {
		semWebGL = true;
		return false;
	}
	let palco = obterPalcoAtivo();
	if (!palco) {
		if (promOcioso) {
			if (!(await promOcioso) || signal?.aborted) return false;
		} else {
			try {
				const mod = await carregarMod();
				if (signal?.aborted || !garantirControlavelOcioso(mod)) {
					if (!signal?.aborted) semWebGL = true;
					return false;
				}
			} catch {
				if (!signal?.aborted) semWebGL = true;
				return false;
			}
		}
		if (signal?.aborted) return false;
		palco = obterPalcoAtivo();
	}
	if (signal?.aborted || !palco?.obterCenaAtiva()) return false;
	encerrarSplashAtivaSeHouver();
	mostrarERetomarPalco(palco, iniciarOculto ? '0' : '1', true);
	return true;
}

export function notificarRetomadaQuarto(mainEl?: HTMLElement | null): void {
	const raiz = mainEl ?? obterMain();
	const listaObras = raiz?.querySelector<HTMLElement>('[data-quarto-obras]') ?? null;
	for (const ctrl of controlaveis) {
		try {
			ctrl.retomar(listaObras);
		} catch {}
	}
	dispatchEvent(new CustomEvent('wr:quarto-remontado', { detail: { main: raiz, listaObras } }));
}

export function restaurarVisualQuartoAposCancelamento(noQuarto: boolean): void {
	const palco = obterPalcoAtivo();
	if (noQuarto && !estaModoSimplesAtivo()) {
		if (!semWebGL && palco?.obterCenaAtiva()) mostrarERetomarPalco(palco, '1', false);
	} else if ((palco && !palco.estaPausado()) || document.documentElement.classList.contains('quarto-ativo')) {
		pausarQuarto();
	}
}
