import * as THREE from 'three';
import { BORDA_INTERNA, PARAMETROS_QUARTO } from '../quarto';

export type IdObraP4 = 'tracefarm' | 'pde' | 'clipes' | 'setac2';
export type ModoSombraP4 = '4096-msm' | '2048-sem-msm' | 'sem-sombra';
export type ModoCameraP4 = 'parada' | 'aproximacao';
export type ModoAnimacaoP4 = 'parado' | 'um-ativo';
export type ModoSabotagemP4 =
	| 'nenhuma'
	| 'triangulos-ocultos'
	| 'sombra-travada'
	| 'sem-aquecimento';

export interface PaletaObraP4 {
	terreno: readonly [string, string, string];
	massas: readonly [string, string, string];
	repetidas: readonly [string, string];
	acento: string;
}

export interface SpecObraP4 {
	id: IdObraP4;
	nome: string;
	uMetros: number;
	vMetros: number;
	alvoFrenteU: number;
	alvoFrenteV: number;
	alturaSuporteM: number;
	larguraVidroM: number;
	alturaVidroM: number;
	profundidadeVidroM: number;
	alturaBaseBrancaM: number;
	objetoForaVidro?: boolean;
	paleta: PaletaObraP4;
}

export interface ConfigCenaP4 {
	comMundos: boolean;
	trisPorMundo: number;
	chamadasPorMundo: number;
	vidro: boolean;
	sombra: ModoSombraP4;
	/** 0 = automático do aparelho (limitado a 3); > 0 = força o dpr escolhido */
	dpr: number;
	camera: ModoCameraP4;
	animacao: ModoAnimacaoP4;
	sabotagem: ModoSabotagemP4;
}

// Conversão métrica idêntica à planta aprovada na P1/P2/Q1 (9,66 × 9,66 m; pé-direito 5,71 m)
export const U_POR_METRO =
	PARAMETROS_QUARTO.alturaOlhosFinal / PARAMETROS_QUARTO.alturaOlhosMetros; // 0,175 u/m
export const METROS_POR_U = 1 / U_POR_METRO;
export const BORDA_MIN_INTERNA_P4 = -BORDA_INTERNA - PARAMETROS_QUARTO.expansaoFinal; // -1,325
export const BORDA_MAX_INTERNA_P4 = BORDA_INTERNA; // +0,365

export function metrosParaMundo(uM: number, hM: number, vM: number): THREE.Vector3 {
	return new THREE.Vector3(
		BORDA_MIN_INTERNA_P4 + uM * U_POR_METRO,
		-0.5 + hM * U_POR_METRO,
		BORDA_MIN_INTERNA_P4 + vM * U_POR_METRO,
	);
}

export function calcularRotYFrente(uM: number, vM: number, alvoU: number, alvoV: number): number {
	return Math.atan2(alvoU - uM, alvoV - vM);
}

// Posições exatas da Composição C (aprovada na P2: caminho em curva até a porta)
const H_TF = 1.05;

export const OBRAS_COMPOSICAO_C: readonly SpecObraP4[] = [
	{
		id: 'tracefarm',
		nome: 'TraceFarm',
		uMetros: 7.01,
		vMetros: 6.33,
		alvoFrenteU: 8.9,
		alvoFrenteV: 8.8,
		alturaSuporteM: 0.36,
		larguraVidroM: 1.1 * H_TF,
		alturaVidroM: 1.0 * H_TF,
		profundidadeVidroM: 0.85 * H_TF,
		alturaBaseBrancaM: 0.12 * H_TF,
		objetoForaVidro: true,
		paleta: {
			terreno: ['#5c7048', '#4d603c', '#738556'],
			massas: ['#3b6346', '#69824e', '#d6a43c'],
			repetidas: ['#c9922c', '#456a46'],
			acento: '#ffe100',
		},
	},
	{
		id: 'pde',
		nome: 'PDE Solver Studio',
		uMetros: 3.65,
		vMetros: 7.96,
		alvoFrenteU: 5.6,
		alvoFrenteV: 5.2,
		alturaSuporteM: 0.8,
		larguraVidroM: 1.18,
		alturaVidroM: 1.08,
		profundidadeVidroM: 1.0,
		alturaBaseBrancaM: 0.13,
		paleta: {
			terreno: ['#3d4a84', '#4e5d9e', '#323d70'],
			massas: ['#5a6db5', '#d96b38', '#48599a'],
			repetidas: ['#6b7ec7', '#e3873b'],
			acento: '#f5b038',
		},
	},
	{
		id: 'clipes',
		nome: 'Clipes',
		uMetros: 7.08,
		vMetros: 3.47,
		alvoFrenteU: 5.2,
		alvoFrenteV: 6.4,
		alturaSuporteM: 0.6,
		larguraVidroM: 1.38,
		alturaVidroM: 1.05,
		profundidadeVidroM: 0.78,
		alturaBaseBrancaM: 0.126,
		paleta: {
			terreno: ['#4a4e57', '#5a5f6b', '#3e424a'],
			massas: ['#636875', '#d96f32', '#525763'],
			repetidas: ['#747a88', '#e67e3c'],
			acento: '#ff8a3d',
		},
	},
	{
		id: 'setac2',
		nome: 'SETAC² 2026',
		uMetros: 3.72,
		vMetros: 5.2,
		alvoFrenteU: 5.8,
		alvoFrenteV: 4.8,
		alturaSuporteM: 1.02,
		larguraVidroM: 0.96,
		alturaVidroM: 1.24,
		profundidadeVidroM: 0.86,
		alturaBaseBrancaM: 0.14,
		paleta: {
			terreno: ['#2c7a7a', '#3a8c8c', '#246666'],
			massas: ['#b4b9bc', '#959c9f', '#318484'],
			repetidas: ['#c4c9cc', '#3b9696'],
			acento: '#f5c802',
		},
	},
] as const;

export const CONFIG_BASE_P4: ConfigCenaP4 = {
	comMundos: true,
	trisPorMundo: 20000,
	chamadasPorMundo: 25,
	vidro: true,
	sombra: '4096-msm',
	dpr: 2,
	camera: 'parada',
	animacao: 'parado',
	sabotagem: 'nenhuma',
};

export interface ConfigUrlP4 extends ConfigCenaP4 {
	semUi: boolean;
}

export function lerConfigUrlP4(search: string = window.location.search): ConfigUrlP4 {
	const p = new URLSearchParams(search);

	const lerBool = (chave: string, padrao: boolean): boolean => {
		if (!p.has(chave)) return padrao;
		const v = (p.get(chave) ?? '').trim().toLowerCase();
		return v !== '0' && v !== 'false' && v !== 'nao';
	};

	const lerNumero = (chave: string, padrao: number, min: number, max: number): number => {
		const raw = p.get(chave);
		if (raw === null || raw.trim() === '') return padrao;
		const n = Number(raw.replace(',', '.'));
		if (!Number.isFinite(n)) return padrao;
		return Math.max(min, Math.min(max, n));
	};

	const sombraRaw = (p.get('sombra') ?? CONFIG_BASE_P4.sombra).trim().toLowerCase();
	const sombra: ModoSombraP4 =
		sombraRaw === '2048-sem-msm' || sombraRaw === '2048'
			? '2048-sem-msm'
			: sombraRaw === 'sem-sombra' || sombraRaw === 'nao' || sombraRaw === '0'
				? 'sem-sombra'
				: '4096-msm';

	const cameraRaw = (p.get('camera') ?? CONFIG_BASE_P4.camera).trim().toLowerCase();
	const camera: ModoCameraP4 =
		cameraRaw === 'aproximacao' || cameraRaw === 'andando' ? 'aproximacao' : 'parada';

	const animRaw = (p.get('animacao') ?? CONFIG_BASE_P4.animacao).trim().toLowerCase();
	const animacao: ModoAnimacaoP4 =
		animRaw === 'um-ativo' || animRaw === 'ativo' || animRaw === '1' ? 'um-ativo' : 'parado';

	const sabRaw = (p.get('sabotar') ?? 'nenhuma').trim().toLowerCase();
	const sabotagem: ModoSabotagemP4 =
		sabRaw === 'triangulos-ocultos' || sabRaw === 'triangulos'
			? 'triangulos-ocultos'
			: sabRaw === 'sombra-travada' || sabRaw === 'sombra'
				? 'sombra-travada'
				: sabRaw === 'sem-aquecimento' || sabRaw === 'frio'
					? 'sem-aquecimento'
					: 'nenhuma';

	const dprRaw = p.get('dpr');
	let dpr = 0; // em /prototipo-p4/ padrão é automático do dispositivo salvo se passado na URL
	if (dprRaw !== null && dprRaw.trim() !== '' && dprRaw.trim().toLowerCase() !== 'auto') {
		dpr = lerNumero('dpr', 2, 0.5, 4);
	}

	return {
		comMundos: lerBool('mundos', CONFIG_BASE_P4.comMundos),
		trisPorMundo: Math.round(lerNumero('tris', CONFIG_BASE_P4.trisPorMundo, 1000, 80000)),
		chamadasPorMundo: Math.round(lerNumero('chamadas', CONFIG_BASE_P4.chamadasPorMundo, 6, 100)),
		vidro: lerBool('vidro', CONFIG_BASE_P4.vidro),
		sombra,
		dpr,
		camera,
		animacao,
		sabotagem,
		semUi: lerBool('sem-ui', false),
	};
}
