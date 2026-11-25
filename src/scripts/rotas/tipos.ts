import type { IdObra } from '../quarto/vitrines/medidas';

export type { IdObra };

export type ModoRoteador = 'navigation-api' | 'carga';
export type TipoNavegacao = 'push' | 'replace' | 'reload' | 'traverse';
export type TipoPagina = 'quarto' | 'exposicao' | '404';

/**
 * Interface pequena de pausa/retomada do Quarto.
 * Implementada sobre o palco e aberta para a navegação do Quarto (Q4) se pendurar depois.
 */
export interface ControlavelQuarto {
	pausar: () => void;
	retomar: () => void;
}

export interface ContextoPassagem {
	readonly origem: string;
	readonly destino: string;
	readonly obraOrigem: string | null;
	readonly obraDestino: string | null;
	readonly reduzido: boolean;
	readonly transicaoSistema: boolean;
	readonly aguardarTrocaDom: Promise<void>;
}

/**
 * Interface pequena de Passagem: a fase 4 substitui o provedor padrão por Obra.
 */
export interface ControlePassagem {
	readonly promessaTroca: Promise<void>;
	readonly promessaFim: Promise<void>;
	cancelar: () => void;
}

export interface ProvedorPassagem {
	iniciar: (contexto: ContextoPassagem) => ControlePassagem;
}

export interface EstadoSplashRotas {
	readonly execucoesNaPagina: number;
	readonly execucoesNaSessao: number;
	readonly puladaPorVolta: boolean;
	readonly puladaPorBfcache: boolean;
	readonly barraDiretaExibida: boolean;
}

export interface TelemetriaRotas {
	readonly modoAtivo: ModoRoteador;
	readonly navigationApiDisponivel: boolean;
	readonly navegacoesIniciadas: number;
	readonly navegacoesConcluidas: number;
	readonly navegacoesCanceladas: number;
	readonly fallbacksCargaNormal: number;
	readonly respostas404: number;
	readonly caminhoAtual: string;
	readonly obraAtual: string | null;
	readonly paginaMontada: boolean;
	readonly montagens: number;
	readonly limpezas: number;
	readonly recursosAtivos: number;
	readonly ultimoTitulo: string;
	readonly ultimoLang: string;
	readonly ultimoAnuncio: string;
	readonly ultimoFoco: string;
	readonly ultimoHasUAVisualTransition: boolean;
	readonly quartoPrecarregadoOcioso: boolean;
	readonly obrasPrebuscadas: readonly string[];
	readonly ultimoErro: string | null;
	readonly splash: EstadoSplashRotas;
}
