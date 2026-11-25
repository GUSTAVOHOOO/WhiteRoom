import * as THREE from 'three';
import { BORDA_INTERNA, PARAMETROS_QUARTO } from '../parametros';

export type IdObra =
	| 'tracefarm'
	| 'pde'
	| 'setac2'
	| 'clipes'
	| 'rastreabilidade'
	| 'sobre'
	| 'contato';

export type TipoVitrine = 'obra' | 'futura-obra' | 'vitrine-casa';

export interface EspecificacaoPassaporte {
	/** Vão livre entre o topo da tampa do vidro e o ponto mais baixo do passaporte (8% H) */
	readonly vaoAcimaVidroM: number;
	/** Altura do passaporte (34% H) */
	readonly alturaM: number;
	/** Largura da capa */
	readonly larguraM: number;
	/** Espessura do conjunto capa + miolo */
	readonly espessuraM: number;
}

export interface EspecificacaoObra {
	readonly id: IdObra;
	readonly nome: string;
	readonly subtitulo: string;
	readonly tipo: TipoVitrine;
	readonly principal: boolean;
	readonly futura: boolean;
	/** Escala de referência H do Mini-mundo (= altura interna do vidro em metros) */
	readonly escalaH: number;
	readonly larguraVidroM: number;
	readonly alturaVidroM: number;
	readonly profundidadeVidroM: number;
	readonly alturaBaseBrancaM: number;
	readonly passaporte?: EspecificacaoPassaporte;
}

// Conversão métrica aprovada da planta do Quarto (1 u = 5,7142857 m; olhos a 1,60 m = 0,28 u)
export const U_POR_METRO = PARAMETROS_QUARTO.alturaOlhosFinal / PARAMETROS_QUARTO.alturaOlhosMetros;
export const METROS_POR_U = 1 / U_POR_METRO;

export const BORDA_MIN_INTERNA_FINAL = -BORDA_INTERNA - PARAMETROS_QUARTO.expansaoFinal; // -1,325
export const BORDA_MAX_INTERNA_FINAL = BORDA_INTERNA; // +0,365
export const SPAN_INTERNO_FINAL_U = BORDA_MAX_INTERNA_FINAL - BORDA_MIN_INTERNA_FINAL; // 1,690 u
export const LARGURA_QUARTO_METROS = SPAN_INTERNO_FINAL_U * METROS_POR_U; // 9,657 m
export const ALTURA_QUARTO_METROS = 1.0 * METROS_POR_U; // 5,714 m
export const Y_PISO_MUNDO = -0.5;

/** Medidas construtivas comuns da família de Vitrines (em metros) */
export const MEDIDAS_FAMILIA_VITRINE = {
	/** Avanço lateral da base branca em relação ao vidro (1,5 cm de cada lado = 3 cm total) */
	folgaBaseSobreVidroM: 0.03,
	/** Recuo arquitetônico do pedestal em relação à base branca (1,0 cm de cada lado) */
	recuoPedestalM: 0.02,
	/** Friso de sombra de 6 mm entre o topo do pedestal e a base branca */
	frisoPedestalM: 0.006,
	/** Espessura da barra fina geométrica das 12 arestas do vidro (7 mm — nítida sem virar gaiola) */
	espessuraBarraVidroM: 0.007,
	/** Plaqueta frontal da base branca */
	plaquetaLarguraM: 0.34,
	plaquetaAlturaM: 0.074,
	plaquetaProfundidadeM: 0.009,
	/** Extensão da sombra de contato suave no piso ao redor do pedestal */
	margemSombraContatoM: 0.085,
} as const;

// H de referência da TraceFarm = 1,05 m (vidro 1,10 × 1,00 × 0,85 H; base 12% H; passaporte 34% H a 8% H acima)
const H_TRACEFARM = 1.05;

export const ESPECIFICACOES_OBRAS: readonly EspecificacaoObra[] = [
	{
		id: 'tracefarm',
		nome: 'TraceFarm',
		subtitulo: 'Terreno e passaporte de origem',
		tipo: 'obra',
		principal: true,
		futura: false,
		escalaH: H_TRACEFARM,
		larguraVidroM: 1.1 * H_TRACEFARM, // 1,155 m
		alturaVidroM: 1.0 * H_TRACEFARM, // 1,050 m
		profundidadeVidroM: 0.85 * H_TRACEFARM, // 0,8925 m
		alturaBaseBrancaM: 0.12 * H_TRACEFARM, // 0,126 m
		passaporte: {
			vaoAcimaVidroM: 0.08 * H_TRACEFARM, // 0,084 m
			alturaM: 0.34 * H_TRACEFARM, // 0,357 m
			larguraM: 0.245 * H_TRACEFARM, // 0,257 m
			espessuraM: 0.044 * H_TRACEFARM, // 0,046 m
		},
	},
	{
		id: 'clipes',
		nome: 'Clipes',
		subtitulo: 'Tira de timeline com cursor',
		tipo: 'obra',
		principal: false,
		futura: false,
		escalaH: 1.05,
		larguraVidroM: 1.38,
		alturaVidroM: 1.05,
		profundidadeVidroM: 0.78,
		alturaBaseBrancaM: 0.126,
	},
	{
		id: 'pde',
		nome: 'PDE Solver Studio',
		subtitulo: 'Superfície ondulada em malha',
		tipo: 'obra',
		principal: false,
		futura: false,
		escalaH: 1.08,
		larguraVidroM: 1.18,
		alturaVidroM: 1.08,
		profundidadeVidroM: 1.0,
		alturaBaseBrancaM: 0.13,
	},
	{
		id: 'setac2',
		nome: 'SETAC² 2026',
		subtitulo: 'Monitor de tubo com janelas',
		tipo: 'obra',
		principal: false,
		futura: false,
		escalaH: 1.24,
		larguraVidroM: 0.96,
		alturaVidroM: 1.24,
		profundidadeVidroM: 0.86,
		alturaBaseBrancaM: 0.14,
	},
	{
		id: 'rastreabilidade',
		nome: '5ª Obra',
		subtitulo: 'Espaço reservado · rastreabilidade',
		tipo: 'futura-obra',
		principal: false,
		futura: true,
		escalaH: 1.08,
		larguraVidroM: 1.06,
		alturaVidroM: 1.08,
		profundidadeVidroM: 0.86,
		alturaBaseBrancaM: 0.13,
	},
	{
		id: 'sobre',
		nome: 'Sobre',
		subtitulo: 'Vitrine da casa · WhiteRoom',
		tipo: 'vitrine-casa',
		principal: false,
		futura: true,
		escalaH: 0.94,
		larguraVidroM: 0.82,
		alturaVidroM: 0.94,
		profundidadeVidroM: 0.82,
		alturaBaseBrancaM: 0.115,
	},
	{
		id: 'contato',
		nome: 'Contato',
		subtitulo: 'Vitrine da casa · falar com a WhiteRoom',
		tipo: 'vitrine-casa',
		principal: false,
		futura: true,
		escalaH: 0.94,
		larguraVidroM: 0.84,
		alturaVidroM: 0.94,
		profundidadeVidroM: 0.8,
		alturaBaseBrancaM: 0.115,
	},
] as const;

export const MAPA_ESPECIFICACOES_OBRAS: Record<IdObra, EspecificacaoObra> = Object.fromEntries(
	ESPECIFICACOES_OBRAS.map((o) => [o.id, o]),
) as Record<IdObra, EspecificacaoObra>;

export const IDS_OBRAS_LANCAMENTO: readonly IdObra[] = ESPECIFICACOES_OBRAS.filter(
	(o) => !o.futura && o.tipo === 'obra',
).map((o) => o.id);

export function metrosParaMundo(uM: number, hM: number, vM: number): THREE.Vector3 {
	return new THREE.Vector3(
		BORDA_MIN_INTERNA_FINAL + uM * U_POR_METRO,
		Y_PISO_MUNDO + hM * U_POR_METRO,
		BORDA_MIN_INTERNA_FINAL + vM * U_POR_METRO,
	);
}

export function mundoParaMetros(pos: THREE.Vector3): { uM: number; hM: number; vM: number } {
	return {
		uM: (pos.x - BORDA_MIN_INTERNA_FINAL) * METROS_POR_U,
		hM: (pos.y - Y_PISO_MUNDO) * METROS_POR_U,
		vM: (pos.z - BORDA_MIN_INTERNA_FINAL) * METROS_POR_U,
	};
}

export function calcularRotYFrente(uM: number, vM: number, alvoU: number, alvoV: number): number {
	return Math.atan2(alvoU - uM, alvoV - vM);
}
