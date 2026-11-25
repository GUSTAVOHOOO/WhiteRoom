import type { IdObra } from '../vitrines';
import type { NivelQuarto } from './tipos';

export interface CallbacksTecladoQuarto {
	nivel: () => NivelQuarto;
	obraAtual: () => IdObra | null;
	obraEnquadrada: () => IdObra | null;
	obraHover: () => IdObra | null;
	emViagem: () => boolean;
	aoFocar: (obraId: IdObra | null) => void;
	aoAtivar: (obraId: IdObra) => void;
	aoVoltar: () => void;
	aoSeta: (direcao: 1 | -1) => void;
}

export interface ControladorTecladoQuarto {
	focarObra: (obraId: IdObra | null) => void;
	destruir: () => void;
}

function extrairObraIdDoElemento(el: EventTarget | null): IdObra | null {
	if (!(el instanceof HTMLElement)) return null;
	const gatilho = el.closest<HTMLElement>('[data-obra-botao], li[data-obra-id]');
	if (!gatilho) return null;
	const id = gatilho.dataset.obraBotao || gatilho.dataset.obraId;
	return id ? (id as IdObra) : null;
}

/**
 * Conecta a lista acessível única `main [data-quarto-obras]` e atalhos de teclado:
 * - Tab alcança cada Obra na lista única, com foco visível na tela (nome + destaque);
 * - Enter aproxima a Obra (ou aciona `aoEntrar` quando já aproximada);
 * - Setas navegam para a próxima/anterior (um gesto = uma Obra, travado até assentar);
 * - Esc volta um nível e devolve o foco ao item correspondente na lista.
 */
export function criarControladorTeclado(
	listaObras: HTMLElement | null,
	cb: CallbacksTecladoQuarto,
): ControladorTecladoQuarto {
	let obraFocada: IdObra | null = null;

	const onFocusIn = (ev: FocusEvent): void => {
		const id = extrairObraIdDoElemento(ev.target);
		obraFocada = id;
		cb.aoFocar(id);
	};

	const onFocusOut = (ev: FocusEvent): void => {
		const proximo = ev.relatedTarget;
		if (listaObras && proximo instanceof Node && listaObras.contains(proximo)) return;
		if (obraFocada !== null) {
			obraFocada = null;
			cb.aoFocar(null);
		}
	};

	const onListaClick = (ev: MouseEvent): void => {
		const id = extrairObraIdDoElemento(ev.target);
		if (!id) return;
		ev.preventDefault();
		ev.stopPropagation();
		cb.aoAtivar(id);
	};

	const onKeyDown = (ev: KeyboardEvent): void => {
		if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
		const alvoEl = ev.target;
		if (
			alvoEl instanceof HTMLElement &&
			(alvoEl.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvoEl.tagName))
		) {
			return;
		}

		if (ev.key === 'Escape') {
			if (cb.nivel() === 'obra') {
				ev.preventDefault();
				const obraAnterior = cb.obraAtual();
				cb.aoVoltar();
				focarObra(obraAnterior);
			}
			return;
		}

		const dirSeta =
			ev.key === 'ArrowRight' || ev.key === 'ArrowDown'
				? 1
				: ev.key === 'ArrowLeft' || ev.key === 'ArrowUp'
					? -1
					: 0;
		if (dirSeta !== 0) {
			ev.preventDefault();
			if (!ev.repeat && !cb.emViagem()) cb.aoSeta(dirSeta as 1 | -1);
			return;
		}

		if (ev.key === 'Enter') {
			if (alvoEl instanceof HTMLButtonElement || alvoEl instanceof HTMLAnchorElement) return;
			const alvo =
				cb.nivel() === 'obra'
					? cb.obraAtual()
					: (obraFocada ?? cb.obraHover() ?? cb.obraEnquadrada());
			if (alvo) {
				ev.preventDefault();
				cb.aoAtivar(alvo);
			}
		}
	};

	const focarObra = (obraId: IdObra | null): void => {
		if (!listaObras || !obraId) return;
		listaObras
			.querySelector<HTMLElement>(
				`[data-obra-botao="${obraId}"], li[data-obra-id="${obraId}"] a, li[data-obra-id="${obraId}"] button`,
			)
			?.focus({ preventScroll: true });
	};

	const ac = new AbortController();
	const opt = { signal: ac.signal };
	if (listaObras) {
		listaObras.addEventListener('focusin', onFocusIn, opt);
		listaObras.addEventListener('focusout', onFocusOut, opt);
		listaObras.addEventListener('click', onListaClick, opt);
	}
	window.addEventListener('keydown', onKeyDown, opt);

	return {
		focarObra,
		destruir() {
			ac.abort();
		},
	};
}
