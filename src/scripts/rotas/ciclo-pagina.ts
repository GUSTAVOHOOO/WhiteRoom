import type { IdObra, TipoPagina } from './tipos';

export interface TelemetriaCicloPagina {
	readonly paginaMontada: boolean;
	readonly montagens: number;
	readonly limpezas: number;
	readonly recursosAtivos: number;
}

export interface GerenciadorCicloPagina {
	montarPaginaAtual: (mainEl: HTMLElement, pathnameAtual: string) => void;
	desmontarAtual: () => void;
	obterTelemetria: () => TelemetriaCicloPagina;
}

export function criarCicloPagina(prebuscarObra: (id: IdObra) => void): GerenciadorCicloPagina {
	let desmontarAtualFn: (() => void) | null = null;
	let montagens = 0;
	let limpezas = 0;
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
		montagens += 1;

		const limpezasLocais: Array<() => void> = [];

		if (tipo === 'quarto') {
			const links = mainEl.querySelectorAll<HTMLAnchorElement>('[data-quarto-obras] a[data-obra-link]');
			const primeiraObra = links[0]?.dataset.obraLink as IdObra | undefined;
			if (primeiraObra) prebuscarObra(primeiraObra);

			for (const link of links) {
				const id = link.dataset.obraLink as IdObra | undefined;
				if (!id) continue;
				const aoInteresse = (): void => prebuscarObra(id);
				link.addEventListener('focus', aoInteresse);
				link.addEventListener('pointerenter', aoInteresse);
				recursosAtivos += 1;
				limpezasLocais.push(() => {
					link.removeEventListener('focus', aoInteresse);
					link.removeEventListener('pointerenter', aoInteresse);
					recursosAtivos = Math.max(0, recursosAtivos - 1);
				});
			}
		} else if (tipo === 'exposicao') {
			const linkProxima = mainEl.querySelector<HTMLAnchorElement>('a[data-proxima-obra]');
			const proxId = linkProxima?.dataset.proximaObra as IdObra | undefined;
			if (linkProxima && proxId) {
				const aoInteresse = (): void => prebuscarObra(proxId);
				linkProxima.addEventListener('focus', aoInteresse);
				linkProxima.addEventListener('pointerenter', aoInteresse);
				recursosAtivos += 1;
				limpezasLocais.push(() => {
					linkProxima.removeEventListener('focus', aoInteresse);
					linkProxima.removeEventListener('pointerenter', aoInteresse);
					recursosAtivos = Math.max(0, recursosAtivos - 1);
				});
			}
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
			limpezas += 1;
		};
	};

	return {
		montarPaginaAtual,
		desmontarAtual,
		obterTelemetria: () => ({
			paginaMontada: desmontarAtualFn !== null,
			montagens,
			limpezas,
			recursosAtivos,
		}),
	};
}
