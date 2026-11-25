import type * as THREE from 'three';
import type { IdObra } from '../vitrines';

export type NivelQuarto = 'quarto' | 'obra';

export type ModoSabotagemNavegacao =
	| 'nenhuma'
	| 'vitrine-no-caminho'
	| 'roda-sem-trava'
	| 'voltar-pula-nivel'
	| 'laco-nao-para';

export interface PoseCameraNavegacao {
	posicao: THREE.Vector3;
	alvo: THREE.Vector3;
	fovGraus: number;
}

export interface EstadoAvaliadoViagem {
	posicao: THREE.Vector3;
	alvo: THREE.Vector3;
	velPos: THREE.Vector3;
	velAlvo: THREE.Vector3;
	fovGraus: number;
}

export interface AreaUtilQuarto {
	esquerdaPx: number;
	topoPx: number;
	larguraPx: number;
	alturaPx: number;
	larguraTotalPx: number;
	alturaTotalPx: number;
}

export interface MedidaEnquadramentoObra {
	margemEsqPct: number;
	margemDirPct: number;
	margemTopoPct: number;
	margemBasePct: number;
	margemMinPct: number;
	anguloFrenteGraus: number;
	inteiraNaAreaUtil: boolean;
}

export interface CurvaViagemCamera {
	readonly origem: PoseCameraNavegacao;
	readonly destino: PoseCameraNavegacao;
	readonly velInicioPos: THREE.Vector3;
	readonly velInicioAlvo: THREE.Vector3;
	readonly pontoMeio: THREE.Vector3 | null;
	readonly duracaoS: number;
	avaliarEm: (tSeg: number, saida: EstadoAvaliadoViagem) => EstadoAvaliadoViagem;
}

export interface ResumoViagemCamera {
	origemId: string;
	destinoId: string;
	duracaoS: number;
	amostras: number;
	folgaMinimaMetros: number;
	folgaMinimaEmT: number;
	obstaculoMaisProximo: string;
	passouFolga025m: boolean;
	saltoVelocidadeInicioU: number;
	maxSegundaDiferencaPosU: number;
}

export interface EstadoNavegacaoQuarto {
	ativa: boolean;
	pausada: boolean;
	nivel: NivelQuarto;
	obraAtual: IdObra | null;
	obraEnquadrada: IdObra | null;
	obraHover: IdObra | null;
	obraFocoTeclado: IdObra | null;
	emMovimento: boolean;
	emViagem: boolean;
	movimentoReduzido: boolean;
	yawGraus: number;
	pitchGraus: number;
	ultimoEntrarObra: IdObra | null;
	contagemEntrar: number;
}

export interface OpcoesNavegacaoQuarto {
	/** Gancho da Q5: chamado ao clicar de novo ou pressionar Enter com a Obra já aproximada. */
	aoEntrar?: (obra: IdObra) => void;
	/** Gancho opcional da Q5: chamado ao enquadrar/destacar uma Obra (ex.: prebuscarObra). */
	aoEnquadrar?: (obra: IdObra) => void;
	movimentoReduzido?: boolean;
}

export type GestoPendentePreCarga =
	| { tipo: 'toque'; clientX: number; clientY: number }
	| { tipo: 'trocar'; direcao: 1 | -1; movel: boolean }
	| { tipo: 'obra'; obraId: IdObra };

export interface PonteiroPreCarga {
	readonly id: number;
	readonly tipo: string;
	readonly x: number;
	readonly y: number;
}

export interface ControladorNavegacaoQuarto {
	obterEstado: () => EstadoNavegacaoQuarto;
	aproximarObra: (obraId: IdObra, opcoes?: { imediato?: boolean }) => Promise<void>;
	voltarAoQuarto: (opcoes?: { imediato?: boolean }) => Promise<void>;
	trocarObraPorDirecao: (direcao: 1 | -1) => Promise<void>;
	reproduzirGestoPendente: (gesto: GestoPendentePreCarga) => void;
	absorverPonteirosPreCarga: (ponteiros: readonly PonteiroPreCarga[], emPinca: boolean) => void;
	atualizarVitrines: () => void;
	definirSabotagem: (modo: ModoSabotagemNavegacao) => void;
	obterSabotagem: () => ModoSabotagemNavegacao;
	obterUltimaCurva: () => {
		curva: CurvaViagemCamera;
		origemId: string;
		destinoId: string;
	} | null;
	obterPoseAtual: () => {
		posicao: [number, number, number];
		alvo: [number, number, number];
		velPos: [number, number, number];
		fovGraus: number;
	};
	definirAoEntrar: (cb: ((obra: IdObra) => void) | undefined) => void;
	pausar: () => void;
	retomar: (listaObras?: HTMLElement | null) => void;
	destruir: () => void;
}
