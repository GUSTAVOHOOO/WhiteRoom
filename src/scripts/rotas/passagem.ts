import { ehRotaQuarto, limparOpacidade, obterMain } from './caminho';
import type { ContextoPassagem, ControlePassagem, ProvedorPassagem } from './tipos';

const SEL_CONTROLES = '[data-nav-voltar][data-visivel="1"],[data-nav-barra-movel]:not([hidden]),[data-nav-etiqueta]:not([hidden])';

const obterControlesNavVisiveis = (): HTMLElement[] => {
	const raiz = document.querySelector<HTMLElement>('[data-quarto-nav]');
	return raiz && !raiz.hidden ? Array.from(raiz.querySelectorAll<HTMLElement>(SEL_CONTROLES)) : [];
};

const limparOpacidadeControlesNav = (): void => {
	for (const el of document.querySelectorAll<HTMLElement>('[data-nav-voltar],[data-nav-barra-movel],[data-nav-etiqueta]')) {
		limparOpacidade(el);
	}
};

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
		const promessaTroca = new Promise<void>((r) => (resolverTroca = r));
		const promessaFim = new Promise<void>((r) => (resolverFim = r));

		const animar = (
			el: HTMLElement | null,
			extras: readonly HTMLElement[],
			de: number,
			para: number,
			dur: number,
		): Promise<void> => {
			if ((!el && !extras.length) || dur <= 0) {
				if (!cancelado) {
					if (el) el.style.opacity = String(para);
					for (const ex of extras) para >= 1 ? limparOpacidade(ex) : (ex.style.opacity = String(para));
				}
				return Promise.resolve();
			}
			return new Promise<void>((resolve) => {
				const inicio = performance.now();
				resolverPasso = resolve;
				const init = String(de);
				if (el) el.style.opacity = init;
				for (const ex of extras) ex.style.opacity = init;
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
					if (f < 1) rafId = requestAnimationFrame(passo);
					else {
						rafId = 0;
						resolverPasso = null;
						resolve();
					}
				};
				rafId = requestAnimationFrame(passo);
			});
		};

		const canvas = document.querySelector<HTMLElement>('[data-palco]');
		const mainSaida = obterMain();
		const quartoAtivo = document.documentElement.classList.contains('quarto-ativo');
		const header = (saindo || voltando) && durSaida > 0 ? document.querySelector<HTMLElement>('header') : null;
		const controlesSaida = saindo && quartoAtivo && durSaida > 0 ? obterControlesNavVisiveis() : [];
		const extrasSaida = header ? [header, ...controlesSaida] : controlesSaida;

		void (async () => {
			await animar(saindo && quartoAtivo ? canvas : mainSaida, extrasSaida, 1, 0, durSaida);
			resolverTroca();
			if (cancelado) return resolverFim();
			await ctx.aguardarTrocaDom;
			if (cancelado) return resolverFim();
			for (const c of controlesSaida) limparOpacidade(c);
			const voltandoQuarto = voltando && document.documentElement.classList.contains('quarto-ativo');
			const controlesEntrada = voltandoQuarto && durEntrada > 0 ? obterControlesNavVisiveis() : [];
			for (const c of controlesEntrada) c.style.opacity = '0';
			if (durEntrada > 0) {
				await new Promise<void>((r) => {
					resolverPasso = r;
					rafId = requestAnimationFrame(() => {
						rafId = 0;
						resolverPasso = null;
						r();
					});
				});
			}
			if (cancelado) return resolverFim();
			const mainNovo = obterMain();
			if (voltandoQuarto) {
				limparOpacidade(mainNovo);
				await animar(canvas, header ? [header, ...controlesEntrada] : controlesEntrada, 0, 1, durEntrada);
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
				if (rafId) {
					cancelAnimationFrame(rafId);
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

const provedorComTraceFarm: ProvedorPassagem = {
	iniciar(ctx: ContextoPassagem): ControlePassagem {
		const ehTraceQuarto =
			(ehRotaQuarto(ctx.origem) && ctx.obraDestino === 'tracefarm') ||
			(ctx.obraOrigem === 'tracefarm' && ehRotaQuarto(ctx.destino));
		if (!ehTraceQuarto || ctx.reduzido || ctx.transicaoSistema) {
			return passagemNeutra.iniciar(ctx);
		}
		let cancelado = false;
		let subControle: ControlePassagem | null = null;
		let resolverTroca!: () => void;
		let resolverFim!: () => void;
		const promessaTroca = new Promise<void>((r) => (resolverTroca = r));
		const promessaFim = new Promise<void>((r) => (resolverFim = r));

		void import('../tracefarm-produto/passagem-tracefarm')
			.then(({ iniciarPassagemTraceFarm }) => {
				if (cancelado) {
					resolverTroca();
					resolverFim();
					return;
				}
				const ctrl = iniciarPassagemTraceFarm(ctx);
				subControle = ctrl;
				void ctrl.promessaTroca.then(resolverTroca);
				void ctrl.promessaFim.then(resolverFim);
			})
			.catch(() => {
				if (cancelado) {
					resolverTroca();
					resolverFim();
					return;
				}
				const fb = passagemNeutra.iniciar(ctx);
				subControle = fb;
				void fb.promessaTroca.then(resolverTroca);
				void fb.promessaFim.then(resolverFim);
			});

		return {
			promessaTroca,
			promessaFim,
			gerenciaPalco: true,
			cancelar: () => {
				cancelado = true;
				subControle?.cancelar();
				resolverTroca();
				resolverFim();
			},
		};
	},
};

let provedorAtivo: ProvedorPassagem = provedorComTraceFarm;
export const obterProvedorPassagem = (): ProvedorPassagem => provedorAtivo;
export const definirProvedorPassagem = (provedor: ProvedorPassagem): void => {
	provedorAtivo = provedor;
};
