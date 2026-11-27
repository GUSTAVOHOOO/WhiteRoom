import type { IdObra } from './tipos';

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
	let ac: AbortController | null = null;
	let recursosAtivos = 0;
	let limparObra: (() => void) | null = null;

	const desmontarAtual = (): void => {
		if (limparObra) {
			limparObra();
			limparObra = null;
		}
		document.documentElement.classList.remove('tf-exposicao-ativa', 'tf-scroll-ativo');
		if (!ac) return;
		ac.abort();
		ac = null;
		recursosAtivos = 0;
	};

	const montarPaginaAtual = (mainEl: HTMLElement, pathnameAtual: string): void => {
		desmontarAtual();
		ac = new AbortController();
		const { signal } = ac;
		const vincular = (el: HTMLAnchorElement, id: IdObra): void => {
			const fn = (): void => prebuscarObra(id);
			el.addEventListener('focus', fn, { signal });
			el.addEventListener('pointerenter', fn, { signal });
			recursosAtivos++;
		};
		const tipo = mainEl.dataset.wrPagina;
		if (tipo === 'quarto') {
			const links = mainEl.querySelectorAll<HTMLAnchorElement>('[data-quarto-obras] a[data-obra-link]');
			const p = links[0]?.dataset.obraLink as IdObra | undefined;
			if (p) prebuscarObra(p);
			for (const l of links) if (l.dataset.obraLink) vincular(l, l.dataset.obraLink as IdObra);
		} else if (tipo === 'exposicao') {
			const prox = mainEl.querySelector<HTMLAnchorElement>('a[data-proxima-obra]');
			if (prox?.dataset.proximaObra) vincular(prox, prox.dataset.proximaObra as IdObra);

			if (mainEl.dataset.obraId === 'tracefarm') {
				document.documentElement.classList.add('tf-exposicao-ativa');
				void import('../tracefarm-produto/exposicao-scroll').then(({ montarExposicaoTraceFarm }) => {
					if (signal.aborted || !mainEl.isConnected) return;
					limparObra = montarExposicaoTraceFarm(mainEl);
				});
			}
		} else if (tipo === '404') {
			const slot = mainEl.querySelector<HTMLElement>('[data-wr-caminho-404]');
			const wrap = mainEl.querySelector<HTMLElement>('[data-wr-caminho-404-wrap]');
			if (slot) { slot.textContent = pathnameAtual; if (wrap) wrap.hidden = false; }
		}
	};

	return {
		montarPaginaAtual,
		desmontarAtual,
		obterTelemetria: () => ({ paginaMontada: ac !== null, recursosAtivos }),
	};
}
