import type { IdObra, InstanciaVitrine } from '../vitrines';
import { calcularAreaUtil, projetarAncoraEtiquetaTela } from './poses';
import type { AreaUtilQuarto, EstadoInternoNav } from './tipos';

export const emPassagem = (): boolean => document.documentElement.dataset.wrPassagem === '1';

export function ouvir(
	alvo: EventTarget | null | undefined,
	itens: readonly (readonly [string, EventListenerOrEventListenerObject, AddEventListenerOptions?])[],
	signal: AbortSignal,
): void {
	if (!alvo) return;
	for (const [ev, fn, opts] of itens) {
		alvo.addEventListener(ev, fn, opts ? { ...opts, signal } : { signal });
	}
}

export interface ControladorInterfaceQuarto {
	readonly sup: HTMLElement;
	ligar: (s: AbortSignal) => void;
	inv: () => void;
	movel: (w: number, h: number) => boolean;
	area: (w: number, h: number) => AreaUtilQuarto;
	upd: (instDe: (id: IdObra | null) => InstanciaVitrine | null) => void;
	anunciar: (msg: string) => void;
	fade: (canvas: HTMLCanvasElement, durS: number, aoTrocar: () => void) => Promise<void>;
	noFade: (canvas: HTMLCanvasElement) => void;
	pausar: (total?: boolean) => void;
}

export function criarControladorInterface(
	st: EstadoInternoNav,
	onVp: () => void,
): ControladorInterfaceQuarto | null {
	const raiz = document.querySelector<HTMLElement>('[data-quarto-nav]');
	const q = <T extends HTMLElement = HTMLElement>(s: string) => raiz?.querySelector<T>(s) ?? null;
	const sup = q('[data-nav-superficie]');
	if (!raiz || !sup) return null;
	const etqEl = q('[data-nav-etiqueta]');
	const live = q('[data-nav-live]');

	let raf = 0;
	let cancelFn: (() => void) | null = null;
	let ultMsg = '';
	let auC: AreaUtilQuarto | null = null;

	const inv = (): void => {
		auC = null;
	};
	const movel = (w: number, h: number): boolean =>
		h > w || w <= 768 || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);

	const syncVv = (): void => {
		const vv = visualViewport;
		raiz.style.setProperty('--t', `${vv ? Math.max(0, Math.round(vv.offsetTop)) : 0}px`);
		raiz.style.setProperty('--b', `${vv ? Math.max(0, Math.round(innerHeight - (vv.height + vv.offsetTop))) : 0}px`);
	};

	const onVv = (): void => {
		syncVv();
		auC = null;
		onVp();
	};

	const ocultarEtq = (): void => {
		if (etqEl) {
			etqEl.hidden = true;
			etqEl.dataset.foco = '0';
		}
	};

	const area = (w: number, h: number): AreaUtilQuarto => {
		if (auC && auC[4] === w && auC[5] === h) return auC;
		const hr = document.querySelector<HTMLElement>('header')?.getBoundingClientRect();
		const topo = hr && hr.height > 0 ? Math.max(64, Math.ceil(hr.bottom)) : 64;
		const retrato = h > w && w <= 639;
		const vv = visualViewport;
		const nav = vv ? Math.max(0, innerHeight - (vv.height + vv.offsetTop)) : 0;
		const br = retrato ? document.querySelector<HTMLElement>('[data-nav-barra-movel]') : null;
		const brRect = br && !br.hidden ? br.getBoundingClientRect() : null;
		const base = retrato ? (brRect && brRect.height > 0 ? Math.ceil(brRect.height) + 16 : 96) + nav : nav;
		return (auC = calcularAreaUtil(w, h, topo, base));
	};

	const noFade = (canvas: HTMLCanvasElement): void => {
		if (raf) {
			cancelAnimationFrame(raf);
			raf = 0;
		}
		const fn = cancelFn;
		cancelFn = null;
		fn?.();
		canvas.style.opacity = '1';
	};

	return {
		sup,
		ligar(s) {
			ouvir(visualViewport, [['resize', onVv], ['scroll', onVv]], s);
			auC = null;
			syncVv();
			raiz.hidden = false;
			raiz.dataset.navAtiva = '1';
			sup.style.cursor = 'grab';
		},
		inv,
		movel,
		area,
		upd(instDe) {
			const { n: nv, w, ht: h } = st;
			const m = movel(w, h);
			const etq = instDe(st.f ?? st.h);
			const foc = st.f !== null;
			raiz.dataset.navNivel = nv;
			raiz.dataset.navModo = m ? 'movel' : 'computador';
			if (etqEl) {
				if (nv === 'quarto' && etq && !st.v && (!m || foc)) {
					const [ax, ay, vis] = projetarAncoraEtiquetaTela(etq, st.c, area(w, h));
					if (vis) {
						etqEl.textContent = etq.spec.nome;
						etqEl.dataset.foco = foc ? '1' : '0';
						etqEl.style.transform = `translate3d(${Math.round(ax)}px,${Math.round(ay)}px,0) translate(-50%,-100%)`;
						etqEl.hidden = false;
						return;
					}
				}
				ocultarEtq();
			}
		},
		anunciar(msg) {
			if (!live || !msg) return;
			if (msg === ultMsg) {
				live.textContent = '';
				requestAnimationFrame(() => {
					live.textContent = msg;
				});
			} else live.textContent = msg;
			ultMsg = msg;
		},
		fade(canvas, durS, aoTrocar) {
			noFade(canvas);
			const ini = performance.now();
			const dur = Math.max(80, durS * 1000);
			const met = dur * 0.45;
			let ok = false;
			const swap = (): void => {
				if (!ok) {
					ok = true;
					aoTrocar();
				}
			};
			return new Promise<void>((res) => {
				cancelFn = () => {
					swap();
					res();
				};
				const passo = (agora: number): void => {
					const dt = agora - ini;
					if (dt >= dur) {
						swap();
						raf = 0;
						cancelFn = null;
						canvas.style.opacity = '1';
						res();
						return;
					}
					if (dt >= met) swap();
					canvas.style.opacity = (
						dt < met ? Math.max(0.08, 1 - (dt / met) * 0.92) : 0.08 + ((dt - met) / (dur - met)) * 0.92
					).toFixed(4);
					raf = requestAnimationFrame(passo);
				};
				raf = requestAnimationFrame(passo);
			});
		},
		noFade,
		pausar(total) {
			if (raf) {
				cancelAnimationFrame(raf);
				raf = 0;
			}
			cancelFn = null;
			sup.style.cursor = '';
			if (!total && emPassagem()) {
				delete raiz.dataset.navAtiva;
				return;
			}
			raiz.hidden = true;
			delete raiz.dataset.navAtiva;
			ocultarEtq();
			if (total) {
				delete raiz.dataset.navNivel;
				delete raiz.dataset.navModo;
				raiz.style.removeProperty('--t');
				raiz.style.removeProperty('--b');
				if (live) live.textContent = '';
				ultMsg = '';
			}
		},
	};
}
