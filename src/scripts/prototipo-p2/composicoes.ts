import * as THREE from 'three';
import { BORDA_INTERNA } from '../prototipo-p1/cinematica';
import { PARAMETROS_P1, PRESETS_SALA_P1 } from '../prototipo-p1/parametros';

export type IdComposicao = 'a' | 'b' | 'c';
export type ModoBase = 'pedestal' | 'baixa';
export type ModoSabotagem = 'nenhuma' | 'colisao' | 'oclusao';

export type IdObra =
	| 'tracefarm'
	| 'pde'
	| 'setac2'
	| 'clipes'
	| 'rastreabilidade'
	| 'sobre'
	| 'contato';

export interface SpecObra {
	id: IdObra;
	nome: string;
	subtitulo: string;
	tipo: 'obra' | 'futura-obra' | 'vitrine-casa';
	principal: boolean;
	futura: boolean;
	larguraVidroM: number;
	alturaVidroM: number;
	profundidadeVidroM: number;
	alturaBaseBrancaM: number;
	passaporte?: {
		vaoAcimaVidroM: number;
		alturaM: number;
		larguraM: number;
		espessuraM: number;
	};
}

export interface PosicaoObraNaComposicao {
	obraId: IdObra;
	uMetros: number;
	vMetros: number;
	alvoFrenteU: number;
	alvoFrenteV: number;
	alturaPedestalM: number;
	alturaBaseBaixaM: number;
	escala?: number;
}

export interface ComposicaoQuarto {
	id: IdComposicao;
	nomeCurto: string;
	titulo: string;
	descricao: string;
	posicoes: readonly PosicaoObraNaComposicao[];
}

export interface ConfigUrlP2 {
	comp: IdComposicao;
	futuras: boolean;
	base: ModoBase;
	semEntrada: boolean;
	limpo: boolean;
	semUi: boolean;
	cameraTopo: boolean;
	reduzidoForcado: boolean;
	obraInicial: IdObra | null;
	sabotagem: ModoSabotagem;
}

// Padrão aprovado pelo dono na P1: sala=planta, borda=macia, projetor=espesso
export const PRESET_SALA_P2 = PRESETS_SALA_P1.planta;
export const U_POR_METRO = PRESET_SALA_P2.hOlhosFinal / PARAMETROS_P1.alturaOlhosMetros; // 0,175 u/m
export const METROS_POR_U = 1 / U_POR_METRO; // 5,7142857 m/u
export const BORDA_MIN_INTERNA_P2 = -BORDA_INTERNA - PRESET_SALA_P2.expansaoFinal; // -1,325
export const BORDA_MAX_INTERNA_P2 = BORDA_INTERNA; // +0,365
export const LARGURA_SALA_METROS_P2 = (BORDA_MAX_INTERNA_P2 - BORDA_MIN_INTERNA_P2) * METROS_POR_U; // 9,657 m
export const ALTURA_SALA_METROS_P2 = 1.0 * METROS_POR_U; // 5,714 m

export const VISITANTE_U_M =
	(BORDA_MAX_INTERNA_P2 - PRESET_SALA_P2.folgaFinal - BORDA_MIN_INTERNA_P2) * METROS_POR_U; // ~9,057 m
export const VISITANTE_V_M = VISITANTE_U_M;

export function metrosParaMundo(uM: number, hM: number, vM: number): THREE.Vector3 {
	return new THREE.Vector3(
		BORDA_MIN_INTERNA_P2 + uM * U_POR_METRO,
		-0.5 + hM * U_POR_METRO,
		BORDA_MIN_INTERNA_P2 + vM * U_POR_METRO,
	);
}

export function mundoParaMetros(pos: THREE.Vector3): { uM: number; hM: number; vM: number } {
	return {
		uM: (pos.x - BORDA_MIN_INTERNA_P2) * METROS_POR_U,
		hM: (pos.y + 0.5) * METROS_POR_U,
		vM: (pos.z - BORDA_MIN_INTERNA_P2) * METROS_POR_U,
	};
}

export function calcularRotYFrente(uM: number, vM: number, alvoU: number, alvoV: number): number {
	return Math.atan2(alvoU - uM, alvoV - vM);
}

// H de referência da TraceFarm: 1,05 m (vidro 1,10 × 1,00 × 0,85 H; base branca 12% H; passaporte 34% H a 8% H acima = 1,54 H)
const H_TF = 1.05;

export const OBRAS_P2: readonly SpecObra[] = [
	{
		id: 'tracefarm',
		nome: 'TraceFarm',
		subtitulo: 'Terreno e passaporte de origem',
		tipo: 'obra',
		principal: true,
		futura: false,
		larguraVidroM: 1.1 * H_TF, // 1,155 m
		alturaVidroM: 1.0 * H_TF, // 1,050 m
		profundidadeVidroM: 0.85 * H_TF, // 0,8925 m
		alturaBaseBrancaM: 0.12 * H_TF, // 0,126 m
		passaporte: {
			vaoAcimaVidroM: 0.08 * H_TF, // 0,084 m
			alturaM: 0.34 * H_TF, // 0,357 m
			larguraM: 0.25 * H_TF, // 0,2625 m
			espessuraM: 0.044 * H_TF, // 0,046 m
		},
	},
	{
		id: 'pde',
		nome: 'PDE Solver Studio',
		subtitulo: 'Superfície ondulada em malha',
		tipo: 'obra',
		principal: false,
		futura: false,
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
		larguraVidroM: 0.96,
		alturaVidroM: 1.24,
		profundidadeVidroM: 0.86,
		alturaBaseBrancaM: 0.14,
	},
	{
		id: 'clipes',
		nome: 'Clipes',
		subtitulo: 'Tira de timeline com cursor',
		tipo: 'obra',
		principal: false,
		futura: false,
		larguraVidroM: 1.38,
		alturaVidroM: 1.05,
		profundidadeVidroM: 0.78,
		alturaBaseBrancaM: 0.126,
	},
	{
		id: 'rastreabilidade',
		nome: '5ª Obra',
		subtitulo: 'Espaço reservado · rastreabilidade',
		tipo: 'futura-obra',
		principal: false,
		futura: true,
		larguraVidroM: 1.08,
		alturaVidroM: 1.08,
		profundidadeVidroM: 0.88,
		alturaBaseBrancaM: 0.13,
	},
	{
		id: 'sobre',
		nome: 'Sobre',
		subtitulo: 'Vitrine da casa · WhiteRoom',
		tipo: 'vitrine-casa',
		principal: false,
		futura: true,
		larguraVidroM: 0.86,
		alturaVidroM: 0.98,
		profundidadeVidroM: 0.86,
		alturaBaseBrancaM: 0.12,
	},
	{
		id: 'contato',
		nome: 'Contato',
		subtitulo: 'Vitrine da casa · fale com o time',
		tipo: 'vitrine-casa',
		principal: false,
		futura: true,
		larguraVidroM: 0.8,
		alturaVidroM: 1.06,
		profundidadeVidroM: 0.8,
		alturaBaseBrancaM: 0.126,
	},
];

export const MAPA_OBRAS_P2: Record<IdObra, SpecObra> = Object.fromEntries(
	OBRAS_P2.map((o) => [o.id, o]),
) as Record<IdObra, SpecObra>;

export const COMPOSICOES_P2: Record<IdComposicao, ComposicaoQuarto> = {
	a: {
		id: 'a',
		nomeCurto: 'A · Arco',
		titulo: 'A — Arco',
		descricao:
			'Semicírculo clássico em pedestal uniforme (0,70 m): evolui a régua da P1 com leitura equilibrada das 4 Obras, porta livre à esquerda e manchas de sol abertas no pátio.',
		posicoes: [
			{
				obraId: 'tracefarm',
				uMetros: 6.37,
				vMetros: 6.62,
				alvoFrenteU: 8.6,
				alvoFrenteV: 9.0,
				alturaPedestalM: 0.7,
				alturaBaseBaixaM: 0.0,
			},
			{
				obraId: 'pde',
				uMetros: 3.19,
				vMetros: 7.93,
				alvoFrenteU: 5.5,
				alvoFrenteV: 4.8,
				alturaPedestalM: 0.7,
				alturaBaseBaixaM: 0.0,
			},
			{
				obraId: 'setac2',
				uMetros: 5.56,
				vMetros: 3.6,
				alvoFrenteU: 4.5,
				alvoFrenteV: 7.2,
				alturaPedestalM: 0.7,
				alturaBaseBaixaM: 0.0,
			},
			{
				obraId: 'clipes',
				uMetros: 8.38,
				vMetros: 3.62,
				alvoFrenteU: 6.0,
				alvoFrenteV: 6.8,
				alturaPedestalM: 0.7,
				alturaBaseBaixaM: 0.0,
			},
			// ?futuras fechando o arco externo sem invadir a porta nem o centro
			{
				obraId: 'rastreabilidade',
				uMetros: 2.73,
				vMetros: 4.78,
				alvoFrenteU: 6.2,
				alvoFrenteV: 6.2,
				alturaPedestalM: 0.7,
				alturaBaseBaixaM: 0.0,
			},
			{
				obraId: 'sobre',
				uMetros: 3.47,
				vMetros: 2.41,
				alvoFrenteU: 6.4,
				alvoFrenteV: 6.0,
				alturaPedestalM: 0.7,
				alturaBaseBaixaM: 0.0,
			},
			{
				obraId: 'contato',
				uMetros: 1.07,
				vMetros: 6.65,
				alvoFrenteU: 4.8,
				alvoFrenteV: 6.6,
				alturaPedestalM: 0.7,
				alturaBaseBaixaM: 0.0,
			},
		],
	},
	b: {
		id: 'b',
		nomeCurto: 'B · Primeiro plano',
		titulo: 'B — Obra em primeiro plano',
		descricao:
			'Hierarquia de museu: TraceFarm maior e próxima em plinto baixo (0,44 m) dominando o primeiro plano, grande vazio luminoso no meio e as demais recuadas em pedestais altos no horizonte.',
		posicoes: [
			{
				obraId: 'tracefarm',
				uMetros: 6.7,
				vMetros: 6.76,
				alvoFrenteU: 8.6,
				alvoFrenteV: 9.1,
				alturaPedestalM: 0.44,
				alturaBaseBaixaM: 0.0,
				escala: 1.15,
			},
			{
				obraId: 'pde',
				uMetros: 2.85,
				vMetros: 8.15,
				alvoFrenteU: 5.6,
				alvoFrenteV: 4.8,
				alturaPedestalM: 0.84,
				alturaBaseBaixaM: 0.0,
			},
			{
				obraId: 'setac2',
				uMetros: 5.72,
				vMetros: 2.66,
				alvoFrenteU: 7.4,
				alvoFrenteV: 6.4,
				alturaPedestalM: 0.88,
				alturaBaseBaixaM: 0.0,
			},
			{
				obraId: 'clipes',
				uMetros: 8.42,
				vMetros: 2.86,
				alvoFrenteU: 5.8,
				alvoFrenteV: 6.2,
				alturaPedestalM: 0.82,
				alturaBaseBaixaM: 0.0,
			},
			// ?futuras no perímetro fundo mantendo intacto o grande vazio central
			{
				obraId: 'rastreabilidade',
				uMetros: 2.72,
				vMetros: 3.65,
				alvoFrenteU: 6.6,
				alvoFrenteV: 6.4,
				alturaPedestalM: 0.84,
				alturaBaseBaixaM: 0.0,
			},
			{
				obraId: 'sobre',
				uMetros: 3.85,
				vMetros: 1.25,
				alvoFrenteU: 6.4,
				alvoFrenteV: 5.6,
				alturaPedestalM: 0.84,
				alturaBaseBaixaM: 0.0,
			},
			{
				obraId: 'contato',
				uMetros: 1.05,
				vMetros: 5.5,
				alvoFrenteU: 5.2,
				alvoFrenteV: 6.0,
				alturaPedestalM: 0.84,
				alturaBaseBaixaM: 0.0,
			},
		],
	},
	c: {
		id: 'c',
		nomeCurto: 'C · Caminho à porta',
		titulo: 'C — Caminho até a porta',
		descricao:
			'Percurso em curva assimétrica que nasce à direita na TraceFarm (base baixa 0,36 m) e sobe em escada de alturas (0,60 → 0,80 → 1,02 m) conduzindo o olhar direto à porta de Contato.',
		posicoes: [
			{
				obraId: 'tracefarm',
				uMetros: 7.01,
				vMetros: 6.33,
				alvoFrenteU: 8.9,
				alvoFrenteV: 8.8,
				alturaPedestalM: 0.36,
				alturaBaseBaixaM: 0.0,
			},
			{
				obraId: 'pde',
				uMetros: 3.65,
				vMetros: 7.96,
				alvoFrenteU: 5.6,
				alvoFrenteV: 5.2,
				alturaPedestalM: 0.8,
				alturaBaseBaixaM: 0.22,
			},
			{
				obraId: 'clipes',
				uMetros: 7.08,
				vMetros: 3.47,
				alvoFrenteU: 5.2,
				alvoFrenteV: 6.4,
				alturaPedestalM: 0.6,
				alturaBaseBaixaM: 0.14,
			},
			{
				obraId: 'setac2',
				uMetros: 3.72,
				vMetros: 5.2,
				alvoFrenteU: 5.8,
				alvoFrenteV: 4.8,
				alturaPedestalM: 1.02,
				alturaBaseBaixaM: 0.34,
			},
			// ?futuras prolongando a curva guiada até a porta
			{
				obraId: 'rastreabilidade',
				uMetros: 4.82,
				vMetros: 1.62,
				alvoFrenteU: 6.0,
				alvoFrenteV: 5.6,
				alturaPedestalM: 0.72,
				alturaBaseBaixaM: 0.18,
			},
			{
				obraId: 'sobre',
				uMetros: 2.73,
				vMetros: 2.87,
				alvoFrenteU: 5.8,
				alvoFrenteV: 5.6,
				alturaPedestalM: 0.54,
				alturaBaseBaixaM: 0.1,
			},
			{
				obraId: 'contato',
				uMetros: 1.21,
				vMetros: 6.09,
				alvoFrenteU: 4.8,
				alvoFrenteV: 6.1,
				alturaPedestalM: 0.9,
				alturaBaseBaixaM: 0.28,
			},
		],
	},
};

export function obterPosicoesAtivas(
	comp: IdComposicao,
	futuras: boolean,
	sabotagem: ModoSabotagem = 'nenhuma',
): PosicaoObraNaComposicao[] {
	const lista = COMPOSICOES_P2[comp].posicoes
		.filter((p) => futuras || !MAPA_OBRAS_P2[p.obraId].futura)
		.map((p) => ({ ...p }));

	if (sabotagem === 'oclusao') {
		const tf = lista.find((p) => p.obraId === 'tracefarm');
		const pde = lista.find((p) => p.obraId === 'pde');
		if (tf && pde) {
			pde.uMetros = tf.uMetros - 1.25;
			pde.vMetros = tf.vMetros - 1.25;
		}
	} else if (sabotagem === 'colisao') {
		const tf = lista.find((p) => p.obraId === 'tracefarm');
		const clipes = lista.find((p) => p.obraId === 'clipes');
		if (tf && clipes) {
			clipes.uMetros = tf.uMetros + 0.95;
			clipes.vMetros = tf.vMetros + 0.95;
		}
	}

	return lista;
}

export function lerConfigUrlP2(search: string = window.location.search): ConfigUrlP2 {
	const params = new URLSearchParams(search);
	const compRaw = (params.get('comp') ?? 'a').trim().toLowerCase();
	const comp: IdComposicao = compRaw === 'b' ? 'b' : compRaw === 'c' ? 'c' : 'a';

	const flagBool = (chave: string): boolean => {
		if (!params.has(chave)) return false;
		const v = params.get(chave);
		return v !== '0' && v !== 'false';
	};

	const baseRaw = (params.get('base') ?? 'pedestal').trim().toLowerCase();
	const base: ModoBase = baseRaw === 'baixa' ? 'baixa' : 'pedestal';

	const obraRaw = (params.get('obra') ?? '').trim().toLowerCase() as IdObra;
	const obraInicial = obraRaw && obraRaw in MAPA_OBRAS_P2 ? obraRaw : null;

	const sabRaw = (params.get('sabotar') ?? '').trim().toLowerCase();
	const sabotagem: ModoSabotagem =
		sabRaw === 'colisao' ? 'colisao' : sabRaw === 'oclusao' ? 'oclusao' : 'nenhuma';

	return {
		comp,
		futuras: flagBool('futuras'),
		base,
		semEntrada: flagBool('sem-entrada'),
		limpo: flagBool('limpo'),
		semUi: flagBool('sem-ui'),
		cameraTopo: params.get('camera')?.toLowerCase() === 'topo' || flagBool('topo'),
		reduzidoForcado: flagBool('reduzido'),
		obraInicial,
		sabotagem,
	};
}
