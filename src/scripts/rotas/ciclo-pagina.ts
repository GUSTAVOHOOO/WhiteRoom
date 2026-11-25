import type { IdObra, TipoPagina } from './tipos';

export interface TelemetriaCicloPagina {
	readonly paginaMontada: boolean;
	readonly recursosAtivos: number;
}

export interface GerenciadorCicloPagina {
	montarPaginaAtual: (mainEl: HTMLElement, pathnameAtual: string) => void;
	desmontarAtual: () => void;
	obterTelemetria: () => TelemetriaCicloPagina;
}

export function criarCicloPagina(prebuscarObra: (id: IdObra) => void): GerenciadorCicloPagina {
	let desmontarAtualFn: (() => void) | null = null;
	let recursosAtivos = 0;

	const desmontarAtual = (): void => {
		if (!desmontarAtualFn) return;
		const fn = desmontarAtualFn;
		desmontarAtualFn = null;
		fn();
	};

	const montarPaginaAtual = (mainEl: HTMLElement, pathnameAtual: string): void => {
		desmontarAtual();

		const tipo = (mainEl.dataset.wrPagina ?? 'desconhecida') as TipoPagina | 'desconhecida';
		const limpezasLocais: Array<() => void> = [];
		const vincularPrebusca = (el: HTMLAnchorElement, id: IdObra): void => {
			const aoInteresse = (): void => prebuscarObra(id);
			el.addEventListener('focus', aoInteresse);
			el.addEventListener('pointerenter', aoInteresse);
			recursosAtivos += 1;
			limpezasLocais.push(() => {
				el.removeEventListener('focus', aoInteresse);
				el.removeEventListener('pointerenter', aoInteresse);
				recursosAtivos = Math.max(0, recursosAtivos - 1);
			});
		};

		if (tipo === 'quarto') {
			const links = mainEl.querySelectorAll<HTMLAnchorElement>('[data-quarto-obras] a[data-obra-link]');
			const primeiraObra = links[0]?.dataset.obraLink as IdObra | undefined;
			if (primeiraObra) prebuscarObra(primeiraObra);
			for (const link of links) {
				const id = link.dataset.obraLink as IdObra | undefined;
				if (id) vincularPrebusca(link, id);
			}
		} else if (tipo === 'exposicao') {
			const linkProxima = mainEl.querySelector<HTMLAnchorElement>('a[data-proxima-obra]');
			const proxId = linkProxima?.dataset.proximaObra as IdObra | undefined;
			if (linkProxima && proxId) vincularPrebusca(linkProxima, proxId);
		} else if (tipo === '404') {
			const slot = mainEl.querySelector<HTMLElement>('[data-wr-caminho-404]');
			const wrap = mainEl.querySelector<HTMLElement>('[data-wr-caminho-404-wrap]');
			if (slot) {
				// Sempre textContent — nunca innerHTML (impede injeção via URL)
				slot.textContent = pathnameAtual;
				if (wrap) wrap.hidden = false;
			}
		}

		desmontarAtualFn = () => {
			for (const fn of limpezasLocais) fn();
		};
	};

	return {
		montarPaginaAtual,
		desmontarAtual,
		obterTelemetria: () => ({
			paginaMontada: desmontarAtualFn !== null,
			recursosAtivos,
		}),
	};
}
