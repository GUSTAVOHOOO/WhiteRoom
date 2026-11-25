import type { IdObra } from '../medidas';
import { MINI_MUNDO_CLIPES } from './clipes';
import {
	MINI_MUNDO_CONTATO,
	MINI_MUNDO_RASTREABILIDADE,
	MINI_MUNDO_SOBRE,
} from './futuras';
import { MINI_MUNDO_PDE } from './pde';
import { MINI_MUNDO_SETAC2 } from './setac2';
import type { DefinicaoMiniMundo } from './tipos';
import { MINI_MUNDO_TRACEFARM } from './tracefarm';

/**
 * Registro único de Mini-mundos do Quarto.
 * Trocar qualquer bloco cinza pelo Mini-mundo final é substituir 1 linha abaixo.
 */
export const REGISTRO_MINI_MUNDOS: Record<IdObra, DefinicaoMiniMundo> = {
	tracefarm: MINI_MUNDO_TRACEFARM,
	pde: MINI_MUNDO_PDE,
	setac2: MINI_MUNDO_SETAC2,
	clipes: MINI_MUNDO_CLIPES,
	rastreabilidade: MINI_MUNDO_RASTREABILIDADE,
	sobre: MINI_MUNDO_SOBRE,
	contato: MINI_MUNDO_CONTATO,
};

export type {
	ContextoCriacaoMiniMundo,
	DefinicaoMiniMundo,
	FichaMiniMundo,
	InstanciaMiniMundo,
} from './tipos';
