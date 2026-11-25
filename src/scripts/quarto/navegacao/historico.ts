import type { IdObra } from '../vitrines/medidas';
import type { NivelQuarto } from './tipos';

export interface EstadoHistoricoWr {
	readonly nivel: NivelQuarto;
	readonly obra: IdObra | null;
}

export interface ControladorHistoricoQuarto {
	sincronizarInicial: () => void;
	registrarEntradaObra: (obra: IdObra) => void;
	registrarTrocaObra: (obra: IdObra) => void;
	voltarUmNivel: (pularNivelSabotagem?: boolean) => boolean;
	possuiEntradaEmpilhada: () => boolean;
	destruir: () => void;
}

interface EnvelopeEstadoHistorico {
	wr?: Partial<EstadoHistoricoWr>;
	[chave: string]: unknown;
}

function lerEstadoWr(state: unknown): EstadoHistoricoWr | null {
	if (!state || typeof state !== 'object') return null;
	const wr = (state as EnvelopeEstadoHistorico).wr;
	if (!wr || typeof wr !== 'object') return null;
	if (wr.nivel === 'obra' && typeof wr.obra === 'string') {
		return { nivel: 'obra', obra: wr.obra as IdObra };
	}
	if (wr.nivel === 'quarto') {
		return { nivel: 'quarto', obra: null };
	}
	return null;
}

function montarEnvelope(wr: EstadoHistoricoWr): EnvelopeEstadoHistorico {
	const atual = window.history.state;
	const base = atual && typeof atual === 'object' ? { ...(atual as Record<string, unknown>) } : {};
	base.wr = wr;
	return base;
}

/**
 * Gerencia o histórico do navegador para a navegação guiada do Quarto:
 * - Quarto → Obra empilha 1 entrada na mesma URL (`{ wr: { nivel: 'obra', obra } }`);
 * - Obra → Obra substitui a entrada para o voltar sempre levar ao Quarto;
 * - Voltar no Quarto sai do site naturalmente;
 * - Recarregar com entrada empilhada abre na visão geral, sem erro.
 */
export function criarControladorHistorico(opts: {
	aoPopState: (estado: EstadoHistoricoWr) => void;
}): ControladorHistoricoQuarto {
	let entradaEmpilhada = false;
	let voltarEmCurso = false;
	let timerFallbackVoltar: number | null = null;

	const limparFallback = (): void => {
		if (timerFallbackVoltar !== null) {
			window.clearTimeout(timerFallbackVoltar);
			timerFallbackVoltar = null;
		}
	};

	const onPopState = (ev: PopStateEvent): void => {
		voltarEmCurso = false;
		limparFallback();
		const wr = lerEstadoWr(ev.state);
		if (wr && wr.nivel === 'obra' && wr.obra) {
			entradaEmpilhada = true;
			opts.aoPopState(wr);
		} else {
			entradaEmpilhada = false;
			opts.aoPopState({ nivel: 'quarto', obra: null });
		}
	};

	window.addEventListener('popstate', onPopState);

	const sincronizarInicial = (): void => {
		try {
			const wrAtual = lerEstadoWr(window.history.state);
			// Se recarregou com uma entrada de Obra empilhada, volta 1 entrada na mesma URL
			// para descartar o estado empilhado e manter o Voltar do navegador saindo do site.
			if (wrAtual?.nivel === 'obra') {
				window.history.replaceState(
					montarEnvelope({ nivel: 'quarto', obra: null }),
					'',
					window.location.href,
				);
				if (window.history.length > 1) {
					window.history.back();
				}
			} else if (!wrAtual) {
				window.history.replaceState(
					montarEnvelope({ nivel: 'quarto', obra: null }),
					'',
					window.location.href,
				);
			}
			entradaEmpilhada = false;
		} catch {
			entradaEmpilhada = false;
		}
	};

	const registrarEntradaObra = (obra: IdObra): void => {
		try {
			if (entradaEmpilhada) {
				window.history.replaceState(
					montarEnvelope({ nivel: 'obra', obra }),
					'',
					window.location.href,
				);
			} else {
				window.history.pushState(
					montarEnvelope({ nivel: 'obra', obra }),
					'',
					window.location.href,
				);
				entradaEmpilhada = true;
			}
		} catch {
			// Ignora ambientes sem history API disponível
		}
	};

	const registrarTrocaObra = (obra: IdObra): void => {
		try {
			if (entradaEmpilhada) {
				window.history.replaceState(
					montarEnvelope({ nivel: 'obra', obra }),
					'',
					window.location.href,
				);
			} else {
				window.history.pushState(
					montarEnvelope({ nivel: 'obra', obra }),
					'',
					window.location.href,
				);
				entradaEmpilhada = true;
			}
		} catch {
			// Ignora
		}
	};

	const voltarUmNivel = (pularNivelSabotagem = false): boolean => {
		if (!entradaEmpilhada) return false;
		if (voltarEmCurso) return true;
		voltarEmCurso = true;
		entradaEmpilhada = false;
		limparFallback();
		try {
			if (pularNivelSabotagem) {
				window.history.go(-2);
			} else {
				window.history.back();
			}
		} catch {
			voltarEmCurso = false;
			return false;
		}
		// Rede de segurança caso popstate não dispare em ambiente isolado
		timerFallbackVoltar = window.setTimeout(() => {
			if (!voltarEmCurso) return;
			voltarEmCurso = false;
			timerFallbackVoltar = null;
			opts.aoPopState({ nivel: 'quarto', obra: null });
		}, 120);
		return true;
	};

	const destruir = (): void => {
		limparFallback();
		window.removeEventListener('popstate', onPopState);
	};

	return {
		sincronizarInicial,
		registrarEntradaObra,
		registrarTrocaObra,
		voltarUmNivel,
		possuiEntradaEmpilhada: () => entradaEmpilhada,
		destruir,
	};
}
