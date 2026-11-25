import {
	BORDA_MAX_INTERNA_FINAL,
	BORDA_MIN_INTERNA_FINAL,
	LARGURA_QUARTO_METROS,
	MAPA_ESPECIFICACOES_OBRAS,
	U_POR_METRO,
	type IdObra,
} from './medidas';

export interface AjusteRetrato {
	readonly uMetros: number;
	readonly vMetros: number;
	readonly alvoFrenteU: number;
	readonly alvoFrenteV: number;
}

export interface PosicaoObraC {
	readonly obraId: IdObra;
	readonly uMetros: number;
	readonly vMetros: number;
	readonly alvoFrenteU: number;
	readonly alvoFrenteV: number;
	/** Altura do pedestal sob a base branca (0,36 · 0,60 · 0,80 · 1,02 m na composição C) */
	readonly alturaPedestalM: number;
	/** Posição opcional dedicada ao enquadramento retrato (390×844) */
	readonly retrato?: AjusteRetrato;
}

/**
 * Composição C aprovada pelo dono na P2: "Caminho até a porta, com pedestal".
 * - TraceFarm baixa à direita (0,36 m); Clipes (0,60 m), PDE (0,80 m) e SETAC² (1,02 m)
 *   sobem em curva até a porta de Contato.
 * - Retrato (390×844): ajuste leve em TraceFarm e Clipes para a TraceFarm ficar inteira
 *   no centro-direita e SETAC²/Clipes convidarem ao gesto sem sobreposição (> 15%).
 * - Com `?futuras`, entram a 5ª Obra e as 2 Vitrines da casa com o fundo aliviado
 *   (passagem ≥ 1,42 m, janela e porta 100% livres e centro-fundo aberto).
 */
export const COMPOSICAO_C: readonly PosicaoObraC[] = [
	{
		obraId: 'tracefarm',
		uMetros: 7.01,
		vMetros: 6.33,
		alvoFrenteU: 8.9,
		alvoFrenteV: 8.8,
		alturaPedestalM: 0.36,
	},
	{
		obraId: 'clipes',
		uMetros: 7.08,
		vMetros: 3.47,
		alvoFrenteU: 5.2,
		alvoFrenteV: 6.4,
		alturaPedestalM: 0.6,
		retrato: {
			uMetros: 7.82,
			vMetros: 2.55,
			alvoFrenteU: 5.4,
			alvoFrenteV: 6.4,
		},
	},
	{
		obraId: 'pde',
		uMetros: 3.65,
		vMetros: 7.96,
		alvoFrenteU: 5.6,
		alvoFrenteV: 5.2,
		alturaPedestalM: 0.8,
	},
	{
		obraId: 'setac2',
		uMetros: 3.72,
		vMetros: 5.2,
		alvoFrenteU: 5.8,
		alvoFrenteV: 4.8,
		alturaPedestalM: 1.02,
	},
	// ?futuras: fundo aliviado (passagem ≥ 1,42 m, janela central livre e canto-fundo arejado)
	{
		obraId: 'rastreabilidade',
		uMetros: 5.15,
		vMetros: 1.35,
		alvoFrenteU: 6.3,
		alvoFrenteV: 5.8,
		alturaPedestalM: 0.64,
	},
	{
		obraId: 'sobre',
		uMetros: 1.35,
		vMetros: 2.05,
		alvoFrenteU: 5.8,
		alvoFrenteV: 5.6,
		alturaPedestalM: 0.48,
	},
	{
		obraId: 'contato',
		uMetros: 1.15,
		vMetros: 6.55,
		alvoFrenteU: 5.0,
		alvoFrenteV: 6.5,
		alturaPedestalM: 0.76,
	},
] as const;

export interface PosicaoResolvidaObra {
	readonly obraId: IdObra;
	readonly uMetros: number;
	readonly vMetros: number;
	readonly alvoFrenteU: number;
	readonly alvoFrenteV: number;
	readonly alturaPedestalM: number;
}

export function obterPosicoesComposicaoC(opts: {
	futuras: boolean;
	retrato: boolean;
}): PosicaoResolvidaObra[] {
	const { futuras, retrato } = opts;
	const resultado: PosicaoResolvidaObra[] = [];

	for (const pos of COMPOSICAO_C) {
		const spec = MAPA_ESPECIFICACOES_OBRAS[pos.obraId];
		if (!futuras && spec.futura) continue;
		const r = retrato && pos.retrato ? pos.retrato : null;
		resultado.push({
			obraId: pos.obraId,
			uMetros: r ? r.uMetros : pos.uMetros,
			vMetros: r ? r.vMetros : pos.vMetros,
			alvoFrenteU: r ? r.alvoFrenteU : pos.alvoFrenteU,
			alvoFrenteV: r ? r.alvoFrenteV : pos.alvoFrenteV,
			alturaPedestalM: pos.alturaPedestalM,
		});
	}

	return resultado;
}

/**
 * Mapeia a posição final (uM, vM) da Vitrine para a geometria atual da sala durante a expansão
 * de entrada, garantindo 0 interpenetração com as 4 paredes em qualquer t ∈ [0, 1,5].
 */
export function calcularPosicaoEntradaSemColisao(opts: {
	uFinalM: number;
	vFinalM: number;
	meiaExtensaoXU: number;
	meiaExtensaoZU: number;
	bordaMinInterna: number;
	bordaMaxInterna: number;
}): { xMundo: number; zMundo: number } {
	const {
		uFinalM,
		vFinalM,
		meiaExtensaoXU,
		meiaExtensaoZU,
		bordaMinInterna,
		bordaMaxInterna,
	} = opts;

	if (Math.abs(bordaMinInterna - BORDA_MIN_INTERNA_FINAL) < 1e-5) {
		return {
			xMundo: BORDA_MIN_INTERNA_FINAL + uFinalM * U_POR_METRO,
			zMundo: BORDA_MIN_INTERNA_FINAL + vFinalM * U_POR_METRO,
		};
	}

	const spanAtual = Math.max(0.1, bordaMaxInterna - bordaMinInterna);
	const fx = uFinalM / LARGURA_QUARTO_METROS;
	const fz = vFinalM / LARGURA_QUARTO_METROS;

	const folgaParedeU = 0.03 * U_POR_METRO;
	const minX = bordaMinInterna + meiaExtensaoXU + folgaParedeU;
	const maxX = Math.max(minX, bordaMaxInterna - meiaExtensaoXU - folgaParedeU);
	const minZ = bordaMinInterna + meiaExtensaoZU + folgaParedeU;
	const maxZ = Math.max(minZ, bordaMaxInterna - meiaExtensaoZU - folgaParedeU);

	const xProp = bordaMinInterna + fx * spanAtual;
	const zProp = bordaMinInterna + fz * spanAtual;

	return {
		xMundo: Math.min(maxX, Math.max(minX, xProp)),
		zMundo: Math.min(maxZ, Math.max(minZ, zProp)),
	};
}

export const LIMITE_BORDA_MAX_U = BORDA_MAX_INTERNA_FINAL;
