import { ehRotaQuarto } from './caminho';
import type { ContextoPassagem, ControlePassagem, ProvedorPassagem } from './tipos';

const DURACAO_IDA_SAIDA_MS = 420;
const DURACAO_IDA_ENTRADA_MS = 380;
const DURACAO_VOLTA_SAIDA_MS = 240;
const DURACAO_VOLTA_ENTRADA_MS = 360;
const DURACAO_REDUZIDA_MEIA_MS = 70;

function easeInOutCubic(t: number): number {
	const u = Math.max(0, Math.min(1, t));
	return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function obterVeu(): HTMLElement | null {
	return document.querySelector<HTMLElement>('[data-wr-passagem-veu]');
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
		if (el && !estaCancelado()) {
			el.style.opacity = String(para);
		}
		return Promise.resolve();
	}

	return new Promise<void>((resolve) => {
		const inicio = performance.now();
		let rafId = 0;
		let encerrada = false;

		const finalizar = (): void => {
			if (encerrada) return;
			encerrada = true;
			if (rafId !== 0) {
				window.cancelAnimationFrame(rafId);
				rafId = 0;
			}
			resolve();
		};

		registrarCancelavel(finalizar);
		el.style.opacity = String(de);

		const passo = (agora: number): void => {
			if (encerrada || estaCancelado()) {
				finalizar();
				return;
			}
			const f = Math.min(1, Math.max(0, (agora - inicio) / duracaoMs));
			const valor = de + (para - de) * easeInOutCubic(f);
			el.style.opacity = valor.toFixed(4);
			if (f < 1) {
				rafId = window.requestAnimationFrame(passo);
			} else {
				rafId = 0;
				finalizar();
			}
		};

		rafId = window.requestAnimationFrame(passo);
	});
}

/**
 * Passagem neutra (~0,8 s ida, ~0,6 s volta; ~0,14 s em movimento reduzido).
 * Atrás de `ProvedorPassagem`, substituível por Obra na fase 4.
 */
export const passagemNeutra: ProvedorPassagem = {
	iniciar(contexto: ContextoPassagem): ControlePassagem {
		const saindoDoQuarto = ehRotaQuarto(contexto.origem) && !ehRotaQuarto(contexto.destino);
		const voltandoAoQuarto = !ehRotaQuarto(contexto.origem) && ehRotaQuarto(contexto.destino);

		const durSaidaMs = contexto.transicaoSistema
			? 0
			: contexto.reduzido
				? DURACAO_REDUZIDA_MEIA_MS
				: saindoDoQuarto
					? DURACAO_IDA_SAIDA_MS
					: DURACAO_VOLTA_SAIDA_MS;

		const durEntradaMs = contexto.transicaoSistema
			? 0
			: contexto.reduzido
				? DURACAO_REDUZIDA_MEIA_MS
				: saindoDoQuarto
					? DURACAO_IDA_ENTRADA_MS
					: DURACAO_VOLTA_ENTRADA_MS;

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

		const veu = obterVeu();
		const mainSaida = obterMainAtual();

		const executar = async (): Promise<void> => {
			// Fase 1: saída (Quarto esmaece para o papel, ou Exposição esmaece antes da troca)
			if (saindoDoQuarto) {
				await animarOpacidade(veu, 0, 1, durSaidaMs, () => cancelado, registrarCancelavel);
			} else {
				await animarOpacidade(mainSaida, 1, 0, durSaidaMs, () => cancelado, registrarCancelavel);
				if (!cancelado && voltandoAoQuarto && veu) {
					veu.style.opacity = '1';
				}
			}

			resolverTroca();
			if (cancelado) {
				resolverFim();
				return;
			}

			// Aguarda o roteador executar a troca atômica do <main> e retomar/pausar o 3D
			await contexto.aguardarTrocaDom;
			if (cancelado) {
				resolverFim();
				return;
			}

			// Fase 2: revelação do destino
			const mainNovo = obterMainAtual();
			if (voltandoAoQuarto) {
				if (mainNovo) mainNovo.style.opacity = '';
				await animarOpacidade(veu, 1, 0, durEntradaMs, () => cancelado, registrarCancelavel);
			} else {
				if (veu) veu.style.opacity = '0';
				if (mainNovo && durEntradaMs > 0) {
					mainNovo.style.opacity = '0';
					await animarOpacidade(mainNovo, 0, 1, durEntradaMs, () => cancelado, registrarCancelavel);
				}
				if (mainNovo && !cancelado) {
					mainNovo.style.opacity = '';
				}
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
				for (const fn of canceladores) {
					fn();
				}
				canceladores.clear();
				const veuAtual = obterVeu();
				if (veuAtual) veuAtual.style.opacity = '0';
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
