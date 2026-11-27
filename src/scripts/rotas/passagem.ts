import { ehRotaQuarto, limparOpacidade, obterMain } from './caminho';
import type { ContextoPassagem, ControlePassagem, ProvedorPassagem } from './tipos';

const obterControlesNavVisiveis = (): HTMLElement[] => {
	const raiz = document.querySelector<HTMLElement>('[data-quarto-nav]');
	return raiz && !raiz.hidden ? Array.from(raiz.querySelectorAll<HTMLElement>('[data-nav-etiqueta]:not([hidden])')) : [];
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
		const setOp = (els: readonly (HTMLElement | null)[], v: string) => { for (const e of els) if (e) e.style.opacity = v; };

		const animar = (els: readonly (HTMLElement | null)[], de: number, para: number, dur: number): Promise<void> => {
			if (!els.some(Boolean) || dur <= 0) {
				if (!cancelado) {
					if (els[0]) els[0].style.opacity = String(para);
					for (let i = 1; i < els.length; i++) para >= 1 ? limparOpacidade(els[i]) : (els[i]!.style.opacity = String(para));
				}
				return Promise.resolve();
			}
			return new Promise<void>((resolve) => {
				const inicio = performance.now();
				resolverPasso = resolve;
				setOp(els, String(de));
				const passo = (agora: number): void => {
					const f = Math.min(1, Math.max(0, (agora - inicio) / dur));
					if (!cancelado) {
						const e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
						setOp(els, (de + (para - de) * e).toFixed(4));
					}
					if (!cancelado && f < 1) rafId = requestAnimationFrame(passo);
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

		void (async () => {
			await animar([saindo && quartoAtivo ? canvas : mainSaida, ...(header ? [header] : []), ...controlesSaida], 1, 0, durSaida);
			resolverTroca();
			if (cancelado) return resolverFim();
			await ctx.aguardarTrocaDom;
			if (cancelado) return resolverFim();
			for (const c of controlesSaida) limparOpacidade(c);
			const voltandoQuarto = voltando && document.documentElement.classList.contains('quarto-ativo');
			const controlesEntrada = voltandoQuarto && durEntrada > 0 ? obterControlesNavVisiveis() : [];
			setOp(controlesEntrada, '0');
			if (durEntrada > 0) {
				await new Promise<void>((r) => {
					resolverPasso = r;
					rafId = requestAnimationFrame(() => { rafId = 0; resolverPasso = null; r(); });
				});
			}
			if (cancelado) return resolverFim();
			const mainNovo = obterMain();
			if (voltandoQuarto) {
				limparOpacidade(mainNovo);
				await animar([canvas, ...(header ? [header] : []), ...controlesEntrada], 0, 1, durEntrada);
			} else {
				if (durEntrada > 0) await animar([mainNovo, ...(header ? [header] : [])], 0, 1, durEntrada);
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
				if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
				resolverPasso?.();
				resolverPasso = null;
				limparOpacidade(obterMain());
				limparOpacidade(header);
				for (const el of document.querySelectorAll<HTMLElement>('[data-nav-etiqueta]')) limparOpacidade(el);
				resolverTroca();
				resolverFim();
			},
		};
	},
};

const provedorComTraceFarm: ProvedorPassagem = {
	iniciar(ctx: ContextoPassagem): ControlePassagem {
		const ehTf =
			(ehRotaQuarto(ctx.origem) && ctx.obraDestino === 'tracefarm') ||
			(ctx.obraOrigem === 'tracefarm' && ehRotaQuarto(ctx.destino));
		if (!ehTf || ctx.reduzido || ctx.transicaoSistema) return passagemNeutra.iniciar(ctx);
		let canc = false;
		let sub: ControlePassagem | null = null;
		let resT!: () => void;
		let resF!: () => void;
		const promessaTroca = new Promise<void>((r) => (resT = r));
		const promessaFim = new Promise<void>((r) => (resF = r));
		const ligar = (c: ControlePassagem): void => {
			sub = c;
			void c.promessaTroca.then(resT);
			void c.promessaFim.then(resF);
		};
		void import('../tracefarm-produto/passagem-tracefarm')
			.then((m) => (canc ? (resT(), resF()) : ligar(m.iniciarPassagemTraceFarm(ctx))))
			.catch(() => (canc ? (resT(), resF()) : ligar(passagemNeutra.iniciar(ctx))));
		return {
			promessaTroca,
			promessaFim,
			gerenciaPalco: true,
			cancelar: () => {
				canc = true;
				sub?.cancelar();
				resT();
				resF();
			},
		};
	},
};

let provedorAtivo: ProvedorPassagem = provedorComTraceFarm;
export const obterProvedorPassagem = (): ProvedorPassagem => provedorAtivo;
export const definirProvedorPassagem = (provedor: ProvedorPassagem): void => {
	provedorAtivo = provedor;
};
