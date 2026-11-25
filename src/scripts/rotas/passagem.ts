import { ehRotaQuarto } from './caminho';
import type { ContextoPassagem, ControlePassagem, ProvedorPassagem } from './tipos';

const DUR_IDA_SAIDA_MS = 420;
const DUR_IDA_ENTRADA_MS = 380;
const DUR_VOLTA_SAIDA_MS = 240;
const DUR_VOLTA_ENTRADA_MS = 360;
const DUR_REDUZIDA_MEIA_MS = 50;

function easeInOutCubic(t: number): number {
	const u = t < 0 ? 0 : t > 1 ? 1 : t;
	return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function obterCanvas(): HTMLElement | null {
	return document.querySelector<HTMLElement>('[data-palco]');
}

function obterMainAtual(): HTMLElement | null {
	return document.getElementById('wr-conteudo') ?? document.querySelector<HTMLElement>('main');
}

function animarOpacidade(
	el: HTMLElement | null,
	de: number,
	para: number,
	duracaoMs: number,
	estaCancelado: () => boolean,
	registrarCancelavel: (fn: () => void) => void,
): Promise<void> {
	if (!el || duracaoMs <= 0) {
		if (el && !estaCancelado()) el.style.opacity = String(para);
		return Promise.resolve();
	}

	return new Promise<void>((resolve) => {
		const inicio = performance.now();
		let rafId = 0;
		let fim = false;

		const encerrar = (): void => {
			if (fim) return;
			fim = true;
			if (rafId !== 0) {
				window.cancelAnimationFrame(rafId);
				rafId = 0;
			}
			resolve();
		};

		registrarCancelavel(encerrar);
		el.style.opacity = String(de);

		const passo = (agora: number): void => {
			if (fim || estaCancelado()) {
				encerrar();
				return;
			}
			const f = Math.min(1, Math.max(0, (agora - inicio) / duracaoMs));
			el.style.opacity = (de + (para - de) * easeInOutCubic(f)).toFixed(4);
			if (f < 1) rafId = window.requestAnimationFrame(passo);
			else {
				rafId = 0;
				encerrar();
			}
		};

		rafId = window.requestAnimationFrame(passo);
	});
}

/**
 * Passagem neutra (~0,8 s ida, ~0,6 s volta; ~0,10 s em movimento reduzido).
 * Esmaece diretamente o canvas do Quarto para o papel (#fafaf8) e revela a Exposição (e vice-versa).
 * Atrás de `ProvedorPassagem`, substituível por Obra na fase 4.
 */
export const passagemNeutra: ProvedorPassagem = {
	iniciar(contexto: ContextoPassagem): ControlePassagem {
		const saindoDoQuarto = ehRotaQuarto(contexto.origem) && !ehRotaQuarto(contexto.destino);
		const voltandoAoQuarto = !ehRotaQuarto(contexto.origem) && ehRotaQuarto(contexto.destino);

		const durSaidaMs = contexto.transicaoSistema
			? 0
			: contexto.reduzido
				? DUR_REDUZIDA_MEIA_MS
				: saindoDoQuarto
					? DUR_IDA_SAIDA_MS
					: DUR_VOLTA_SAIDA_MS;

		const durEntradaMs = contexto.transicaoSistema
			? 0
			: contexto.reduzido
				? DUR_REDUZIDA_MEIA_MS
				: saindoDoQuarto
					? DUR_IDA_ENTRADA_MS
					: DUR_VOLTA_ENTRADA_MS;

		let cancelado = false;
		const canceladores = new Set<() => void>();
		const registrarCancelavel = (fn: () => void): void => {
			canceladores.add(fn);
		};

		let resolverTroca!: () => void;
		let resolverFim!: () => void;
		const promessaTroca = new Promise<void>((r) => {
			resolverTroca = r;
		});
		const promessaFim = new Promise<void>((r) => {
			resolverFim = r;
		});

		const canvas = obterCanvas();
		const mainSaida = obterMainAtual();
		const quartoEstavaAtivo = document.documentElement.classList.contains('quarto-ativo');

		const executar = async (): Promise<void> => {
			if (saindoDoQuarto && quartoEstavaAtivo) {
				await animarOpacidade(canvas, 1, 0, durSaidaMs, () => cancelado, registrarCancelavel);
			} else {
				await animarOpacidade(mainSaida, 1, 0, durSaidaMs, () => cancelado, registrarCancelavel);
			}

			resolverTroca();
			if (cancelado) {
				resolverFim();
				return;
			}

			await contexto.aguardarTrocaDom;
			if (cancelado) {
				resolverFim();
				return;
			}

			if (durEntradaMs > 0) {
				await new Promise<void>((r) => {
					const id = window.requestAnimationFrame(() => r());
					registrarCancelavel(() => {
						window.cancelAnimationFrame(id);
						r();
					});
				});
			}
			if (cancelado) {
				resolverFim();
				return;
			}

			const mainNovo = obterMainAtual();
			if (voltandoAoQuarto && document.documentElement.classList.contains('quarto-ativo')) {
				if (mainNovo) mainNovo.style.opacity = '';
				await animarOpacidade(canvas, 0, 1, durEntradaMs, () => cancelado, registrarCancelavel);
			} else {
				if (mainNovo && durEntradaMs > 0) {
					await animarOpacidade(mainNovo, 0, 1, durEntradaMs, () => cancelado, registrarCancelavel);
				}
				if (mainNovo && !cancelado) mainNovo.style.opacity = '';
			}

			resolverFim();
		};

		void executar();

		return {
			promessaTroca,
			promessaFim,
			cancelar: () => {
				if (cancelado) return;
				cancelado = true;
				for (const fn of canceladores) fn();
				canceladores.clear();
				const mainAtual = obterMainAtual();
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
