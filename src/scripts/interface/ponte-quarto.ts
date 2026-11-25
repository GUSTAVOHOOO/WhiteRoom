import type { IdObra } from '../quarto/vitrines/medidas';

export type AlvoNavbarId = IdObra | 'porta';

export interface AlvoSala3D {
	readonly id: AlvoNavbarId;
	readonly nome: string;
	readonly tipo: 'obra' | 'porta';
	readonly cx: number;
	readonly cy: number;
	readonly cz: number;
	readonly topoY: number;
}

export interface SnapshotCameraQuarto {
	readonly ativa: boolean;
	readonly largura: number;
	readonly altura: number;
	readonly nivel: 'quarto' | 'obra';
	readonly obraAtual: IdObra | null;
	readonly obraEnquadrada: IdObra | null;
	readonly portaAproximada: boolean;
	readonly emViagem: boolean;
	readonly yawGraus: number;
	readonly pitchGraus: number;
	readonly fovGraus: number;
	readonly pos: readonly [number, number, number];
	readonly alvo: readonly [number, number, number];
	/** Matriz projection * view (16 floats column-major da câmera Three.js real) */
	readonly mvp: ArrayLike<number>;
	/** [bMin, bMax, uM, zPortaCentro, xJanelaCentro] */
	readonly sala: readonly [number, number, number, number, number];
	readonly alvos: readonly AlvoSala3D[];
}

export interface AcoesQuartoNavbar {
	aproximarObra: (id: IdObra) => Promise<void>;
	aproximarPorta: () => Promise<void>;
	voltarAoQuarto: (porTeclado?: boolean) => Promise<void>;
	destacarAlvo: (alvo: AlvoNavbarId | null) => void;
	girarPorRegua: (yawGraus: number, arrastando: boolean) => void;
	enquadrarAlvoMovel: (alvo: AlvoNavbarId) => void;
	obterSnapshot: () => SnapshotCameraQuarto;
}

type OuvinteCamera = (snap: SnapshotCameraQuarto) => void;

const CHAVE_PENDENTE = 'wr_alvo_pos_volta';

let acoesAtivas: AcoesQuartoNavbar | null = null;
let ultimoSnap: SnapshotCameraQuarto | null = null;
let alvoPendenteMemoria: AlvoNavbarId | null = null;
const ouvintes = new Set<OuvinteCamera>();

export function registrarPonteQuarto(acoes: AcoesQuartoNavbar | null): void {
	acoesAtivas = acoes;
	if (!acoes) {
		if (ultimoSnap?.ativa) {
			ultimoSnap = { ...ultimoSnap, ativa: false };
			for (const fn of ouvintes) fn(ultimoSnap);
		}
		return;
	}
	ultimoSnap = acoes.obterSnapshot();
	for (const fn of ouvintes) fn(ultimoSnap);
}

export function obterPonteQuarto(): AcoesQuartoNavbar | null {
	return acoesAtivas;
}

export function emitirCameraQuarto(snap: SnapshotCameraQuarto): void {
	ultimoSnap = snap;
	for (const fn of ouvintes) fn(snap);
}

export function assinarCameraQuarto(fn: OuvinteCamera): () => void {
	ouvintes.add(fn);
	if (ultimoSnap) fn(ultimoSnap);
	return () => ouvintes.delete(fn);
}

export function obterUltimoSnapshotCamera(): SnapshotCameraQuarto | null {
	return ultimoSnap;
}

export function agendarAlvoAposVolta(alvo: AlvoNavbarId | null): void {
	alvoPendenteMemoria = alvo;
	try {
		if (alvo) sessionStorage.setItem(CHAVE_PENDENTE, alvo);
		else sessionStorage.removeItem(CHAVE_PENDENTE);
	} catch {
		// ignora em modo privado
	}
}

export function consumirAlvoAposVolta(): AlvoNavbarId | null {
	let alvo = alvoPendenteMemoria;
	alvoPendenteMemoria = null;
	try {
		const salvo = sessionStorage.getItem(CHAVE_PENDENTE) as AlvoNavbarId | null;
		if (salvo) sessionStorage.removeItem(CHAVE_PENDENTE);
		if (!alvo && salvo) alvo = salvo;
	} catch {
		// ignora
	}
	return alvo;
}
