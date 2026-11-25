import { ehRotaQuarto } from './caminho';
import type { ContextoPassagem, ControlePassagem, ProvedorPassagem } from './tipos';

const obterMain = (): HTMLElement | null =>
	document.getElementById('wr-conteudo') ?? document.querySelector<HTMLElement>('main');

/**
 * Passagem neutra (~0,8 s ida, ~0,6 s volta; ~0,10 s em movimento reduzido).
 * Esmaece diretamente o canvas do Quarto para o papel (#fafaf8) e revela a Exposição (e vice-versa).
 * Atrás de `ProvedorPassagem`, substituível por Obra na fase 4.
 */
export const passagemNeutra: ProvedorPassagem = {
	iniciar(ctx: ContextoPassagem): ControlePassagem {
		const saindo = ehRotaQuarto(ctx.origem) && !ehRotaQuarto(ctx.destino);
		const voltando = !ehRotaQuarto(ctx.origem) && ehRotaQuarto(ctx.destino);
		const durSaida = ctx.transicaoSistema ? 0 : ctx.reduzido ? 50 : saindo ? 420 : 240;
		const durEntrada = ctx.transicaoSistema ? 0 : ctx.reduzido ? 50 : saindo ? 380 : 360;

		let cancelado = false;
		let rafId = 0;
		let resolverPasso: (() => void) | null = null;
		let resolverTroca!: () => void;
		let resolverFim!: () => void;
		const promessaTroca = new Promise<void>((r) => {
			resolverTroca = r;
		});
		const promessaFim = new Promise<void>((r) => {
			resolverFim = r;
		});

		const animar = (el: HTMLElement | null, de: number, para: number, dur: number): Promise<void> => {
			if (!el || dur <= 0) {
				if (el && !cancelado) el.style.opacity = String(para);
				return Promise.resolve();
			}
			return new Promise<void>((resolve) => {
				const inicio = performance.now();
				resolverPasso = resolve;
				el.style.opacity = String(de);
				const passo = (agora: number): void => {
					if (cancelado) {
						rafId = 0;
						resolverPasso = null;
						resolve();
						return;
					}
					const f = Math.min(1, Math.max(0, (agora - inicio) / dur));
					const e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
					el.style.opacity = (de + (para - de) * e).toFixed(4);
					if (f < 1) rafId = window.requestAnimationFrame(passo);
					else {
						rafId = 0;
						resolverPasso = null;
						resolve();
					}
				};
				rafId = window.requestAnimationFrame(passo);
			});
		};

		const canvas = document.querySelector<HTMLElement>('[data-palco]');
		const mainSaida = obterMain();
		const quartoAtivo = document.documentElement.classList.contains('quarto-ativo');

		void (async () => {
			await animar(saindo && quartoAtivo ? canvas : mainSaida, 1, 0, durSaida);
			resolverTroca();
			if (cancelado) {
				resolverFim();
				return;
			}
			await ctx.aguardarTrocaDom;
			if (cancelado) {
				resolverFim();
				return;
			}
			if (durEntrada > 0) {
				await new Promise<void>((r) => {
					resolverPasso = r;
					rafId = window.requestAnimationFrame(() => {
						rafId = 0;
						resolverPasso = null;
						r();
					});
				});
			}
			if (cancelado) {
				resolverFim();
				return;
			}
			const mainNovo = obterMain();
			if (voltando && document.documentElement.classList.contains('quarto-ativo')) {
				if (mainNovo) mainNovo.style.opacity = '';
				await animar(canvas, 0, 1, durEntrada);
			} else {
				if (mainNovo && durEntrada > 0) await animar(mainNovo, 0, 1, durEntrada);
				if (mainNovo && !cancelado) mainNovo.style.opacity = '';
			}
			resolverFim();
		})();

		return {
			promessaTroca,
			promessaFim,
			cancelar: () => {
				if (cancelado) return;
				cancelado = true;
				if (rafId !== 0) {
					window.cancelAnimationFrame(rafId);
					rafId = 0;
				}
				resolverPasso?.();
				resolverPasso = null;
				const mainAtual = obterMain();
				if (mainAtual) mainAtual.style.opacity = '';
				resolverTroca();
				resolverFim();
			},
		};
	},
};

let provedorAtivo: ProvedorPassagem = passagemNeutra;

export function obterProvedorPassagem(): ProvedorPassagem {
	return provedorAtivo;
}

export function definirProvedorPassagem(provedor: ProvedorPassagem): void {
	provedorAtivo = provedor;
}
