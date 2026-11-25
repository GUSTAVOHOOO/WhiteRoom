import type { IdObra } from '../vitrines';
import type { NivelQuarto } from './tipos';

export interface CallbacksTecladoQuarto {
	obterNivel: () => NivelQuarto;
	obterObraAtual: () => IdObra | null;
	obterObraEnquadrada: () => IdObra | null;
	obterObraHover: () => IdObra | null;
	estaEmMovimentoViagem: () => boolean;
	aoFocarObraLista: (obraId: IdObra | null) => void;
	aoAtivarObra: (obraId: IdObra) => void;
	aoVoltarUmNivel: () => void;
	aoTrocarObraSeta: (direcao: 1 | -1) => void;
}

export interface ControladorTecladoQuarto {
	restaurarFocoObra: (obraId: IdObra | null) => void;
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
		cb.aoFocarObraLista(id);
	};

	const onFocusOut = (ev: FocusEvent): void => {
		const proximo = ev.relatedTarget;
		if (listaObras && proximo instanceof Node && listaObras.contains(proximo)) {
			return;
		}
		if (obraFocada !== null) {
			obraFocada = null;
			cb.aoFocarObraLista(null);
		}
	};

	const onListaClick = (ev: MouseEvent): void => {
		const id = extrairObraIdDoElemento(ev.target);
		if (!id) return;
		ev.preventDefault();
		ev.stopPropagation();
		cb.aoAtivarObra(id);
	};

	const onKeyDown = (ev: KeyboardEvent): void => {
		if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
		const alvoEl = ev.target;
		if (
			alvoEl instanceof HTMLInputElement ||
			alvoEl instanceof HTMLTextAreaElement ||
			alvoEl instanceof HTMLSelectElement ||
			(alvoEl instanceof HTMLElement && alvoEl.isContentEditable)
		) {
			return;
		}

		if (ev.key === 'Escape') {
			if (cb.obterNivel() === 'obra') {
				ev.preventDefault();
				const obraAnterior = cb.obterObraAtual();
				cb.aoVoltarUmNivel();
				restaurarFocoObra(obraAnterior);
			}
			return;
		}

		if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
			ev.preventDefault();
			if (ev.repeat || cb.estaEmMovimentoViagem()) return;
			cb.aoTrocarObraSeta(1);
			return;
		}

		if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
			ev.preventDefault();
			if (ev.repeat || cb.estaEmMovimentoViagem()) return;
			cb.aoTrocarObraSeta(-1);
			return;
		}

		if (ev.key === 'Enter') {
			// Se o foco já está num botão/link (incluindo os itens da lista ou Voltar), o click nativo cuida
			if (alvoEl instanceof HTMLButtonElement || alvoEl instanceof HTMLAnchorElement) {
				return;
			}
			const nivel = cb.obterNivel();
			if (nivel === 'obra') {
				const atual = cb.obterObraAtual();
				if (atual) {
					ev.preventDefault();
					cb.aoAtivarObra(atual);
				}
			} else {
				const candidata = obraFocada ?? cb.obterObraHover() ?? cb.obterObraEnquadrada();
				if (candidata) {
					ev.preventDefault();
					cb.aoAtivarObra(candidata);
				}
			}
		}
	};

	const restaurarFocoObra = (obraId: IdObra | null): void => {
		if (!listaObras || !obraId) return;
		const btn = listaObras.querySelector<HTMLElement>(
			`[data-obra-botao="${obraId}"], li[data-obra-id="${obraId}"] a, li[data-obra-id="${obraId}"] button`,
		);
		if (btn) {
			btn.focus({ preventScroll: true });
		}
	};

	if (listaObras) {
		listaObras.addEventListener('focusin', onFocusIn);
		listaObras.addEventListener('focusout', onFocusOut);
		listaObras.addEventListener('click', onListaClick);
	}
	window.addEventListener('keydown', onKeyDown);

	return {
		restaurarFocoObra,
		destruir() {
			if (listaObras) {
				listaObras.removeEventListener('focusin', onFocusIn);
				listaObras.removeEventListener('focusout', onFocusOut);
				listaObras.removeEventListener('click', onListaClick);
			}
			window.removeEventListener('keydown', onKeyDown);
		},
	};
}
