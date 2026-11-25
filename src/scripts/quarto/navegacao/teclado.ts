import type { IdObra } from '../vitrines';
import { emPassagem, ouvir } from './interface';
import type { EstadoInternoNav } from './tipos';

export interface ControladorTecladoQuarto {
	focar: (obraId: IdObra | null) => void;
	ligar: (s: AbortSignal, lista?: HTMLElement | null) => void;
	limpar: () => void;
}

const obraDe = (el: EventTarget | null): IdObra | null => {
	const g = el instanceof HTMLElement ? el.closest<HTMLElement>('[data-obra-botao], li[data-obra-id]') : null;
	return (g?.dataset.obraBotao || g?.dataset.obraId || null) as IdObra | null;
};

const ehLinkPorta = (el: EventTarget | null): boolean =>
	el instanceof Element && Boolean(el.closest('[data-porta-contato-link]'));

const resolver = (c?: HTMLElement | null): HTMLElement | null =>
	c?.isConnected
		? c.matches('[data-quarto-obras]')
			? c
			: c.querySelector<HTMLElement>('[data-quarto-obras]')
		: document.querySelector<HTMLElement>('main [data-quarto-obras]');

export function criarControladorTeclado(
	st: EstadoInternoNav,
	foc: (id: IdObra | null) => void,
	act: (id: IdObra) => void,
	vol: () => void,
	set: (d: 1 | -1) => void,
	onFocoPorta?: (ativo: boolean) => void,
	onAtivarPorta?: () => void,
): ControladorTecladoQuarto {
	let focada: IdObra | null = null;
	let focoPorta = false;
	let lista: HTMLElement | null = null;

	const focar = (id: IdObra | null): void => {
		if (!id) return;
		if (!lista?.isConnected) lista = resolver();
		lista
			?.querySelector<HTMLElement>(`[data-obra-botao="${id}"], li[data-obra-id="${id}"] a, li[data-obra-id="${id}"] button`)
			?.focus({ preventScroll: true });
	};

	const menuAberto = (): boolean =>
		Boolean(document.querySelector('[data-menu-obras][open], [data-wr-nav][data-aberto="1"]'));
	const onKey = (ev: Event): void => {
		if (emPassagem() || menuAberto()) return;
		const e = ev as KeyboardEvent;
		if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
		const t = e.target;
		if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
		if (e.key === 'Escape') {
			if (st.n === 'obra') {
				e.preventDefault();
				const ant = st.o;
				vol();
				if (ant) focar(ant);
			}
			return;
		}
		const dir = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as const)[e.key] ?? 0;
		if (dir) {
			e.preventDefault();
			if (!e.repeat && !st.v) set(dir as 1 | -1);
			return;
		}
		if (e.key === 'Enter' && !(t instanceof HTMLButtonElement || t instanceof HTMLAnchorElement)) {
			if (st.p && onAtivarPorta) {
				e.preventDefault();
				onAtivarPorta();
				return;
			}
			const alvo = st.n === 'obra' ? st.o : (focada ?? st.h ?? st.e);
			if (alvo) {
				e.preventDefault();
				act(alvo);
			}
		}
	};

	return {
		focar,
		ligar(s, novaLista) {
			lista = resolver(novaLista);
			const linkPorta =
				lista?.closest('main')?.querySelector<HTMLElement>('[data-porta-contato-link]') ??
				document.querySelector<HTMLElement>('main [data-porta-contato-link]');
			ouvir(
				lista,
				[
					['focusin', (ev) => { focada = obraDe(ev.target); foc(focada); }],
					['focusout', (ev) => {
						const rt = (ev as FocusEvent).relatedTarget;
						if (lista && rt instanceof Node && lista.contains(rt)) return;
						if (focada !== null) { focada = null; foc(null); }
					}],
					['click', (ev) => {
						if (emPassagem()) return;
						const id = obraDe(ev.target);
						if (!id) return;
						ev.preventDefault();
						ev.stopPropagation();
						act(id);
					}],
				],
				s,
			);
			// Foco e acionamento por teclado da porta "Contato" pelo mesmo controlador da Q4
			ouvir(
				linkPorta,
				[
					['focusin', (ev) => {
						if (!ehLinkPorta(ev.target)) return;
						focoPorta = true;
						onFocoPorta?.(true);
					}],
					['focusout', () => {
						if (!focoPorta) return;
						focoPorta = false;
						onFocoPorta?.(false);
					}],
					['click', (ev) => {
						if (emPassagem() || !onAtivarPorta) return;
						ev.preventDefault();
						ev.stopPropagation();
						focoPorta = false;
						onFocoPorta?.(false);
						onAtivarPorta();
					}],
				],
				s,
			);
			ouvir(window, [['keydown', onKey]], s);
		},
		limpar() {
			lista = null;
			focada = null;
			if (focoPorta) {
				focoPorta = false;
				onFocoPorta?.(false);
			}
		},
	};
}
