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
	pausar: () => void;
	retomar: (novaLista?: HTMLElement | null) => void;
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
	let listaAtual: HTMLElement | null = null;
	let ac: AbortController | null = null;
	let destruido = false;

	const resolverLista = (cand?: HTMLElement | null): HTMLElement | null => {
		if (cand && cand.isConnected) {
			return cand.matches('[data-quarto-obras]')
				? cand
				: cand.querySelector<HTMLElement>('[data-quarto-obras]');
		}
		return document.querySelector<HTMLElement>('main [data-quarto-obras]');
	};

	const onFocusIn = (ev: FocusEvent): void => {
		const id = extrairObraIdDoElemento(ev.target);
		obraFocada = id;
		cb.aoFocar(id);
	};

	const onFocusOut = (ev: FocusEvent): void => {
		const proximo = ev.relatedTarget;
		if (listaAtual && proximo instanceof Node && listaAtual.contains(proximo)) return;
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
		if (!obraId) return;
		if (!listaAtual || !listaAtual.isConnected) listaAtual = resolverLista();
		if (!listaAtual) return;
		listaAtual
			.querySelector<HTMLElement>(
				`[data-obra-botao="${obraId}"], li[data-obra-id="${obraId}"] a, li[data-obra-id="${obraId}"] button`,
			)
			?.focus({ preventScroll: true });
	};

	const pausar = (): void => {
		ac?.abort();
		ac = null;
		listaAtual = null;
		obraFocada = null;
	};

	const retomar = (novaLista?: HTMLElement | null): void => {
		if (destruido) return;
		ac?.abort();
		listaAtual = resolverLista(novaLista);
		ac = new AbortController();
		const opt = { signal: ac.signal };
		if (listaAtual) {
			listaAtual.addEventListener('focusin', onFocusIn, opt);
			listaAtual.addEventListener('focusout', onFocusOut, opt);
			listaAtual.addEventListener('click', onListaClick, opt);
		}
		window.addEventListener('keydown', onKeyDown, opt);
	};

	retomar(listaObras);

	return {
		focarObra,
		pausar,
		retomar,
		destruir() {
			destruido = true;
			pausar();
		},
	};
}
