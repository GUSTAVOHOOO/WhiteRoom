import type * as THREE from 'three';
import type { IdObra, InstanciaVitrine } from '../vitrines';

export type NivelQuarto = 'quarto' | 'obra';

/** Ponto único de alvo interativo no Quarto: vitrines das Obras e porta "Contato". */
export type AlvoQuarto = IdObra | 'porta';

export type ModoSabotagemNavegacao =
	| 'nenhuma'
	| 'vitrine-no-caminho'
	| 'roda-sem-trava'
	| 'voltar-pula-nivel'
	| 'laco-nao-para';

export interface PoseCameraNavegacao {
	p: THREE.Vector3;
	a: THREE.Vector3;
	f: number;
}

export interface EstadoAvaliadoViagem {
	p: THREE.Vector3;
	a: THREE.Vector3;
	vp: THREE.Vector3;
	va: THREE.Vector3;
	f: number;
}

/** [esquerdaPx, topoPx, larguraPx, alturaPx, larguraTotalPx, alturaTotalPx] */
export type AreaUtilQuarto = readonly [number, number, number, number, number, number];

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
	readonly o: PoseCameraNavegacao;
	readonly vp: THREE.Vector3;
	readonly dur: number;
	av: (tSeg: number, saida: EstadoAvaliadoViagem) => EstadoAvaliadoViagem;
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
	aoEntrar?: (obra: IdObra) => void;
	aoEnquadrar?: (obra: IdObra) => void;
	movimentoReduzido?: boolean;
}

export type GestoPendentePreCarga =
	| readonly [0, number, number]
	| readonly [1, 1 | -1, boolean]
	| readonly [2, IdObra];

export type PonteiroPreCarga = readonly [id: number, tipo: string, x: number, y: number];

/** Estado interno compartilhado entre os módulos de navegação (evita closures repetidas). */
export interface EstadoInternoNav {
	n: NivelQuarto;
	o: IdObra | null;
	p: boolean;
	e: IdObra | null;
	h: IdObra | null;
	f: IdObra | null;
	v: boolean;
	s: ModoSabotagemNavegacao;
	a: readonly InstanciaVitrine[];
	c: THREE.PerspectiveCamera;
	w: number;
	ht: number;
}

export type SnapshotTelemetriaNav = readonly [
	ativa: boolean,
	pausada: boolean,
	nivel: NivelQuarto,
	obraAtual: IdObra | null,
	obraEnquadrada: IdObra | null,
	obraHover: IdObra | null,
	obraFocoTeclado: IdObra | null,
	emMovimento: boolean,
	emViagem: boolean,
	movimentoReduzido: boolean,
	yaw: number,
	pitch: number,
	ultimoEntrar: IdObra | null,
	contagemEntrar: number,
	pose: PoseCameraNavegacao,
	velPos: THREE.Vector3,
	sab: ModoSabotagemNavegacao,
	ultCurva: readonly [CurvaViagemCamera, string, string] | null,
];

export type PreCargaNav = readonly [
	ponteiros: readonly PonteiroPreCarga[],
	emPinca: boolean,
	pendente: GestoPendentePreCarga | null,
];

export interface ControladorNavegacaoQuarto {
	pausar: () => void;
	retomar: (listaObras?: HTMLElement | null) => void;
	destruir: () => void;
	/** Ponte compacta consumida exclusivamente por `navegacao/telemetria.ts`. */
	_t: readonly [
		snap: () => SnapshotTelemetriaNav,
		aproximar: (obraId: IdObra, imediato?: boolean) => Promise<void>,
		voltar: (imediato?: boolean) => Promise<void>,
		trocar: (direcao: 1 | -1) => Promise<void>,
		updVitrines: () => void,
		setSab: (modo: ModoSabotagemNavegacao) => void,
		setEntrar: (cb: ((obra: IdObra) => void) | undefined) => void,
	];
}
