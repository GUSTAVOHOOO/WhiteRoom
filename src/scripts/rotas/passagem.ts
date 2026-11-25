import { ehRotaQuarto } from './caminho';
import type { ContextoPassagem, ControlePassagem, ProvedorPassagem } from './tipos';

const obterMain = (): HTMLElement | null =>
	document.getElementById('wr-conteudo') ?? document.querySelector<HTMLElement>('main');

const limparOpacidade = (el: HTMLElement | null): void => {
	if (!el) return;
	el.style.removeProperty('opacity');
	if (el.getAttribute('style') === '') el.removeAttribute('style');
};

const obterControlesNavVisiveis = (): HTMLElement[] => {
	const raiz = document.querySelector<HTMLElement>('[data-quarto-nav]');
	if (!raiz || raiz.hidden) return [];
	const out: HTMLElement[] = [];
	const btnV = raiz.querySelector<HTMLElement>('[data-nav-voltar][data-visivel="1"]');
	if (btnV) out.push(btnV);
	const barra = raiz.querySelector<HTMLElement>('[data-nav-barra-movel]:not([hidden])');
	if (barra) out.push(barra);
	const etq = raiz.querySelector<HTMLElement>('[data-nav-etiqueta]:not([hidden])');
	if (etq) out.push(etq);
	return out;
};

const limparOpacidadeControlesNav = (): void => {
	for (const el of document.querySelectorAll<HTMLElement>(
		'[data-nav-voltar], [data-nav-barra-movel], [data-nav-etiqueta]',
	)) {
		limparOpacidade(el);
	}
};

/**
 * Passagem neutra (~0,8 s ida, ~0,6 s volta; ~0,10 s em movimento reduzido).
 * Esmaece diretamente o canvas do Quarto para o papel (#fafaf8) e revela a Exposição (e vice-versa).
 * Nas trocas que cruzam o Quarto, esmaece o <header> junto (só opacity) para trocar estado e posição
 * da logo no quadro em opacity 0, sem salto visível em 1440×900 nem em 844×390.
 * Atrás de `ProvedorPassagem`, substituível por Obra na fase 4.
 */
export const passagemNeutra: ProvedorPassagem = {
	iniciar(ctx: ContextoPassagem): ControlePassagem {
		const saindo = ehRotaQuarto(ctx.origem) && !ehRotaQuarto(ctx.destino);
		const voltando = !ehRotaQuarto(ctx.origem) && ehRotaQuarto(ctx.destino);
		const cruzaQuarto = saindo || voltando;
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

		const animar = (
			el: HTMLElement | null,
			extras: readonly HTMLElement[],
			de: number,
			para: number,
			dur: number,
		): Promise<void> => {
			if ((!el && extras.length === 0) || dur <= 0) {
				if (!cancelado) {
					if (el) el.style.opacity = String(para);
					for (const ex of extras) {
						if (para >= 1) limparOpacidade(ex);
						else ex.style.opacity = String(para);
					}
				}
				return Promise.resolve();
			}
			return new Promise<void>((resolve) => {
				const inicio = performance.now();
				resolverPasso = resolve;
				const inicial = String(de);
				if (el) el.style.opacity = inicial;
				for (const ex of extras) ex.style.opacity = inicial;
				const passo = (agora: number): void => {
					if (cancelado) {
						rafId = 0;
						resolverPasso = null;
						resolve();
						return;
					}
					const f = Math.min(1, Math.max(0, (agora - inicio) / dur));
					const e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
					const val = (de + (para - de) * e).toFixed(4);
					if (el) el.style.opacity = val;
					for (const ex of extras) ex.style.opacity = val;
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
		const header = cruzaQuarto && durSaida > 0 ? document.querySelector<HTMLElement>('header') : null;
		const controlesSaida = saindo && quartoAtivo && durSaida > 0 ? obterControlesNavVisiveis() : [];
		const extrasSaida = header ? [header, ...controlesSaida] : controlesSaida;

		void (async () => {
			await animar(saindo && quartoAtivo ? canvas : mainSaida, extrasSaida, 1, 0, durSaida);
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
			for (const c of controlesSaida) limparOpacidade(c);
			const voltandoQuarto = voltando && document.documentElement.classList.contains('quarto-ativo');
			const controlesEntrada = voltandoQuarto && durEntrada > 0 ? obterControlesNavVisiveis() : [];
			for (const c of controlesEntrada) c.style.opacity = '0';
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
			const extrasEntrada = header ? [header, ...controlesEntrada] : controlesEntrada;
			if (voltandoQuarto) {
				if (mainNovo) limparOpacidade(mainNovo);
				await animar(canvas, extrasEntrada, 0, 1, durEntrada);
			} else {
				if (durEntrada > 0) await animar(mainNovo, header ? [header] : [], 0, 1, durEntrada);
				if (!cancelado) limparOpacidade(mainNovo);
			}
			if (!cancelado) {
				limparOpacidade(header);
				for (const c of controlesEntrada) limparOpacidade(c);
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
				limparOpacidade(obterMain());
				limparOpacidade(header);
				limparOpacidadeControlesNav();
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
