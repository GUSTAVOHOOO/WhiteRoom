import type { IdObra } from '../quarto/vitrines/medidas';

export type AlvoNavbarId = IdObra | 'porta';
/** [id, cx, cy, cz, topoY] */
export type AlvoSala3D = readonly [AlvoNavbarId, number, number, number, number];

/**
 * [0:ativa, 1:w, 2:h, 3:ehObra, 4:obraAtual, 5:obraEnquadrada, 6:portaAprox,
 *  7:emViagem, 8:yaw, 9:px, 10:pz, 11:ax, 12:az, 13:mvp, 14:sala, 15:alvos]
 */
export type SnapshotCameraQuarto = readonly [
	boolean,
	number,
	number,
	boolean,
	IdObra | null,
	IdObra | null,
	boolean,
	boolean,
	number,
	number,
	number,
	number,
	number,
	ArrayLike<number>,
	readonly [number, number, number, number, number],
	readonly AlvoSala3D[],
];

/**
 * [0:aproximarObra, 1:aproximarPorta, 2:voltarAoQuarto, 3:destacarAlvo,
 *  4:girarPorRegua, 5:enquadrarAlvoMovel, 6:obterSnapshot]
 */
export type AcoesQuartoNavbar = readonly [
	(id: IdObra) => Promise<void>,
	() => Promise<void>,
	(porTeclado?: boolean) => Promise<void>,
	(alvo: AlvoNavbarId | null) => void,
	(yawGraus: number, arrastando: boolean) => void,
	(alvo: AlvoNavbarId) => void,
	() => SnapshotCameraQuarto,
];

export interface PonteQuartoGlobal {
	a: AcoesQuartoNavbar | null;
	s: SnapshotCameraQuarto | null;
	o: Set<(snap: SnapshotCameraQuarto) => void>;
	p: AlvoNavbarId | null;
}

declare global {
	interface Window {
		__wrPonte?: PonteQuartoGlobal;
	}
}
