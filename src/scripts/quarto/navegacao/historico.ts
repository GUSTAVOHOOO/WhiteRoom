import type { IdObra } from '../vitrines/medidas';
import type { NivelQuarto } from './tipos';

export interface EstadoHistoricoWr {
	readonly nivel: NivelQuarto;
	readonly obra: IdObra | null;
}

export interface ControladorHistoricoQuarto {
	iniciar: () => void;
	marcarObra: (obra: IdObra) => void;
	voltar: (pularNivelSabotagem?: boolean) => boolean;
	temEntrada: () => boolean;
	pausar: () => void;
	retomar: () => void;
	destruir: () => void;
}

let sessaoHistoricoIniciada = false;

interface EnvelopeEstadoHistorico {
	wr?: Partial<EstadoHistoricoWr>;
	[chave: string]: unknown;
}

function lerEstadoWr(state: unknown): EstadoHistoricoWr | null {
	const wr = state && typeof state === 'object' ? (state as EnvelopeEstadoHistorico).wr : null;
	if (!wr || typeof wr !== 'object') return null;
	if (wr.nivel === 'obra' && typeof wr.obra === 'string') return { nivel: 'obra', obra: wr.obra as IdObra };
	return wr.nivel === 'quarto' ? { nivel: 'quarto', obra: null } : null;
}

function montarEnvelope(wr: EstadoHistoricoWr): EnvelopeEstadoHistorico {
	const atual = window.history.state;
	return { ...(atual && typeof atual === 'object' ? (atual as Record<string, unknown>) : {}), wr };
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
	let pausado = false;
	let destruido = false;
	let ouvinteAtivo = false;
	let timerFallbackVoltar: number | null = null;

	const limparFallback = (): void => {
		if (timerFallbackVoltar !== null) {
			window.clearTimeout(timerFallbackVoltar);
			timerFallbackVoltar = null;
		}
	};

	const onPopState = (ev: PopStateEvent): void => {
		if (pausado || destruido) return;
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

	const anexarOuvinte = (): void => {
		if (destruido || ouvinteAtivo) return;
		ouvinteAtivo = true;
		window.addEventListener('popstate', onPopState);
	};

	const removerOuvinte = (): void => {
		if (!ouvinteAtivo) return;
		ouvinteAtivo = false;
		window.removeEventListener('popstate', onPopState);
	};

	const sincronizarInicial = (): void => {
		anexarOuvinte();
		try {
			const wrAtual = lerEstadoWr(window.history.state);
			if (!sessaoHistoricoIniciada) {
				sessaoHistoricoIniciada = true;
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
			} else {
				// Remontagem intra-sessão: não dispara history.back() surpresa
				if (!wrAtual) {
					window.history.replaceState(
						montarEnvelope({ nivel: 'quarto', obra: null }),
						'',
						window.location.href,
					);
				}
				entradaEmpilhada = wrAtual?.nivel === 'obra';
			}
		} catch {
			entradaEmpilhada = false;
		}
	};

	const marcarObra = (obra: IdObra): void => {
		if (pausado || destruido) return;
		try {
			const env = montarEnvelope({ nivel: 'obra', obra });
			if (entradaEmpilhada) {
				window.history.replaceState(env, '', window.location.href);
			} else {
				window.history.pushState(env, '', window.location.href);
				entradaEmpilhada = true;
			}
		} catch {
			// Ignora ambientes sem history API disponível
		}
	};

	const voltar = (pularNivelSabotagem = false): boolean => {
		if (pausado || destruido || !entradaEmpilhada) return false;
		if (voltarEmCurso) return true;
		voltarEmCurso = true;
		entradaEmpilhada = false;
		limparFallback();
		try {
			if (pularNivelSabotagem) window.history.go(-2);
			else window.history.back();
		} catch {
			voltarEmCurso = false;
			return false;
		}
		timerFallbackVoltar = window.setTimeout(() => {
			if (!voltarEmCurso || pausado || destruido) return;
			voltarEmCurso = false;
			timerFallbackVoltar = null;
			opts.aoPopState({ nivel: 'quarto', obra: null });
		}, 120);
		return true;
	};

	const pausar = (): void => {
		pausado = true;
		voltarEmCurso = false;
		limparFallback();
		removerOuvinte();
	};

	const retomar = (): void => {
		if (destruido) return;
		pausado = false;
		anexarOuvinte();
		try {
			entradaEmpilhada = lerEstadoWr(window.history.state)?.nivel === 'obra';
		} catch {
			// mantém estado atual
		}
	};

	const destruir = (): void => {
		destruido = true;
		pausar();
	};

	return {
		iniciar: sincronizarInicial,
		marcarObra,
		voltar,
		temEntrada: () => entradaEmpilhada,
		pausar,
		retomar,
		destruir,
	};
}
