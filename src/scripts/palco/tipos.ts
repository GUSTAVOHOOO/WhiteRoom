import type * as THREE from 'three';

export type PoliticaDpr = (largura: number, altura: number, dprDispositivo: number) => number;

export interface ContextoPalco {
	readonly renderer: THREE.WebGLRenderer;
	readonly canvas: HTMLCanvasElement;
	readonly largura: number;
	readonly altura: number;
	readonly dpr: number;
	pedirQuadro: () => void;
	desenharAgora: (tempoMs?: number) => void;
	iniciarContinuo: () => void;
	pararContinuo: () => void;
}

export interface CenaPalco {
	readonly nome?: string;
	quadro: (tempoMs: number, contexto: ContextoPalco) => void;
	redimensionar: (largura: number, altura: number, dpr: number) => void;
	destruir: () => void;
	aoRestaurarContexto?: () => void;
}

export interface OpcoesDefinirCena {
	destruirAnterior?: boolean;
	redimensionar?: boolean;
	politicaDpr?: PoliticaDpr;
}

export interface Palco {
	readonly renderer: THREE.WebGLRenderer;
	readonly canvas: HTMLCanvasElement;
	obterCenaAtiva: () => CenaPalco | null;
	obterDimensoes: () => { largura: number; altura: number; dpr: number };
	estaContextoPerdido: () => boolean;
	definirCena: (cena: CenaPalco | null, opcoes?: OpcoesDefinirCena) => void;
	definirPoliticaDpr: (politica: PoliticaDpr) => void;
	redimensionarAgora: (largura?: number, altura?: number, dprForcado?: number) => void;
	aplicarTamanho: (largura: number, altura: number, dpr: number) => void;
	fixarDimensoes: (largura: number, altura: number, dpr: number) => void;
	liberarDimensoes: () => void;
	pedirQuadro: () => void;
	desenharAgora: (tempoMs?: number) => void;
	iniciarContinuo: () => void;
	pararContinuo: () => void;
	limparTela: () => void;
}
