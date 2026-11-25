import { registrarControlavelQuarto } from './palco-ciclo';
import { definirProvedorPassagem, passagemNeutra } from './passagem';
import { criarRoteador, type EstatisticasPalcoRota, type Roteador } from './roteador';
import type {
	ContextoPassagem,
	ControlavelQuarto,
	ControlePassagem,
	EstadoSplashRotas,
	IdObra,
	ModoRoteador,
	ProvedorPassagem,
	TelemetriaRotas,
	TipoNavegacao,
	TipoPagina,
} from './tipos';

export type {
	ContextoPassagem,
	ControlavelQuarto,
	ControlePassagem,
	EstadoSplashRotas,
	EstatisticasPalcoRota,
	IdObra,
	ModoRoteador,
	ProvedorPassagem,
	Roteador,
	TelemetriaRotas,
	TipoNavegacao,
	TipoPagina,
};
export { definirProvedorPassagem, passagemNeutra, registrarControlavelQuarto };

export interface ApiGlobalRotas {
	obterTelemetria: () => TelemetriaRotas;
	obterEstatisticasPalco: () => EstatisticasPalcoRota | null;
	entrarNaObra: (id: IdObra) => void;
	navegarPara: (url: string) => void;
	prebuscarObra: (id: IdObra) => void;
}

declare global {
	interface Window {
		__wrRotas?: ApiGlobalRotas;
	}
}

let roteadorInstancia: Roteador | null = null;

export function iniciarRotas(): Roteador {
	if (roteadorInstancia) return roteadorInstancia;
	const inst = criarRoteador();
	roteadorInstancia = inst;
	window.__wrRotas = {
		obterTelemetria: inst.obterTelemetria,
		obterEstatisticasPalco: inst.obterEstatisticasPalco,
		entrarNaObra: inst.entrarNaObra,
		navegarPara: inst.navegarPara,
		prebuscarObra: inst.prebuscarObra,
	};
	return inst;
}

/**
 * Contrato com a Q4: entra na Exposição da Obra pelo id.
 */
export function entrarNaObra(id: IdObra): void {
	iniciarRotas().entrarNaObra(id);
}

/**
 * Contrato com a Q4: pré-busca a página da Obra enquadrada quando a rede não é econômica.
 */
export function prebuscarObra(id: IdObra): void {
	iniciarRotas().prebuscarObra(id);
}
