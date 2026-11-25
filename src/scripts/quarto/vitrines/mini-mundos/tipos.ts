import type * as THREE from 'three';
import type { IdObra } from '../medidas';

/**
 * Ficha técnica do Mini-mundo, usada para orçamento no Quarto e verificação no gate.
 */
export interface FichaMiniMundo {
	readonly id: IdObra;
	readonly nome: string;
	readonly modo: 'bloco-cinza' | 'final';
	readonly triangulos: number;
	readonly chamadas: number;
	readonly possuiObjetoSimboloForaDoVidro: boolean;
}

export interface ContextoCriacaoMiniMundo {
	/** Material principal com vertexColors (usa a luz real do Quarto + luz própria da Vitrine) */
	readonly materialPrincipal: THREE.Material;
	/** Material dedicado ao Objeto-símbolo (mesma luz; separado para destaque ou Passagem) */
	readonly materialSimbolo: THREE.Material;
}

/**
 * Contrato estável de Mini-mundo no Quarto:
 * `criar(escalaH)` devolve `objeto` (em metros, y = 0 no topo da base branca),
 * `objetoSimbolo` separado (aceitando posicionamento fora do vidro na TraceFarm),
 * `ficha`, `quadro?(tempoSeg, emFoco)` e `descartar()`.
 * Trocar um bloco cinza pelo Mini-mundo final é trocar 1 linha no registro de `mini-mundos/index.ts`.
 */
export interface InstanciaMiniMundo {
	readonly objeto: THREE.Object3D;
	readonly objetoSimbolo: THREE.Object3D | null;
	readonly objetoSimboloForaDoVidro: boolean;
	readonly ficha: FichaMiniMundo;
	quadro?: (tempoSeg: number, emFoco: boolean) => void;
	descartar: () => void;
}

export interface DefinicaoMiniMundo {
	readonly id: IdObra;
	readonly nome: string;
	criar: (escalaH: number, contexto?: ContextoCriacaoMiniMundo) => InstanciaMiniMundo;
}
