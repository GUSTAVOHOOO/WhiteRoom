export interface OpcoesAnimacaoSplash {
	svgLinhas?: SVGSVGElement;
	container?: HTMLElement;
	dpr?: number;
}

export interface AnimacaoSplash {
	duracao: number;
	tocar(): Promise<void>;
	obterPecasParaAquecimento?: () => unknown;
	restaurarAposAquecimento?: () => void;
	transferirPecas?: () => unknown;
	destruir(): void;
}

export type CriarAnimacao = (
	canvas: HTMLCanvasElement,
	opcoes?: OpcoesAnimacaoSplash,
) => Promise<AnimacaoSplash>;
