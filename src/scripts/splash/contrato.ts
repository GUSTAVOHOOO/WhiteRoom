export interface AlvoHeader {
	rect: DOMRect;
}

export interface OpcoesAnimacaoSplash {
	svgLinhas?: SVGSVGElement;
	svgFinal?: HTMLElement;
	fundo?: HTMLElement;
	container?: HTMLElement;
	dpr?: number;
	pararNaMontagem?: boolean;
}

export interface AnimacaoSplash {
	duracao: number;
	tocar(): Promise<void>;
	pular(): Promise<void>;
	obterPecasParaAquecimento?: () => unknown;
	restaurarAposAquecimento?: () => void;
	transferirPecas?: () => unknown;
	destruir(): void;
}

export type CriarAnimacao = (
	canvas: HTMLCanvasElement,
	alvo: () => AlvoHeader,
	opcoes?: OpcoesAnimacaoSplash,
) => Promise<AnimacaoSplash>;
