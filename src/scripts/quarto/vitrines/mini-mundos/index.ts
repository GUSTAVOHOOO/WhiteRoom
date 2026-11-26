import { CylinderGeometry, Mesh } from 'three';
import type { IdObra } from '../medidas';
import { MINI_MUNDO_CLIPES } from './clipes';
import {
	caixaTransformada,
	CINZA_BLOCO,
	contarTriangulos,
	criarCaixaBasePlana,
	fundirPartes,
	prepararGeometria,
} from './geometria-comum';
import { MINI_MUNDO_PDE } from './pde';
import { MINI_MUNDO_SETAC2 } from './setac2';
import type { DefinicaoMiniMundo } from './tipos';
import { MINI_MUNDO_TRACEFARM } from './tracefarm';

/**
 * Registro único de Mini-mundos do Quarto.
 * As 3 Vitrines futuras (?futuras) são carregadas sob demanda apenas quando solicitadas.
 */
export const REGISTRO_MINI_MUNDOS: Partial<Record<IdObra, DefinicaoMiniMundo>> = {
	tracefarm: MINI_MUNDO_TRACEFARM,
	pde: MINI_MUNDO_PDE,
	setac2: MINI_MUNDO_SETAC2,
	clipes: MINI_MUNDO_CLIPES,
};

let promessaFuturas: Promise<void> | null = null;
let promessaDetalheTraceFarm: Promise<typeof import('./tracefarm/detalhado')> | null = null;

export function carregarDetalheTraceFarm(): Promise<typeof import('./tracefarm/detalhado')> {
	if (!promessaDetalheTraceFarm) {
		promessaDetalheTraceFarm = import('./tracefarm/detalhado');
	}
	return promessaDetalheTraceFarm;
}

export function miniMundosFuturosProntos(): boolean {
	return Boolean(
		REGISTRO_MINI_MUNDOS.rastreabilidade &&
			REGISTRO_MINI_MUNDOS.sobre &&
			REGISTRO_MINI_MUNDOS.contato,
	);
}

export function carregarMiniMundosFuturos(): Promise<void> {
	if (miniMundosFuturosProntos()) return Promise.resolve();
	if (!promessaFuturas) {
		promessaFuturas = import('./futuras').then((mod) => {
			const futuras = mod.criarMiniMundosFuturos({
				CylinderGeometry,
				Mesh,
				caixaTransformada,
				CINZA_BLOCO,
				contarTriangulos,
				criarCaixaBasePlana,
				fundirPartes,
				prepararGeometria,
			});
			REGISTRO_MINI_MUNDOS.rastreabilidade = futuras.MINI_MUNDO_RASTREABILIDADE;
			REGISTRO_MINI_MUNDOS.sobre = futuras.MINI_MUNDO_SOBRE;
			REGISTRO_MINI_MUNDOS.contato = futuras.MINI_MUNDO_CONTATO;
		});
	}
	return promessaFuturas;
}

export type {
	ContextoCriacaoMiniMundo,
	DefinicaoMiniMundo,
	FichaMiniMundo,
	InstanciaMiniMundo,
} from './tipos';
