import { COMPOSICAO_C } from '../scripts/quarto/vitrines/composicao';
import { MAPA_ESPECIFICACOES_OBRAS, type IdObra, type TipoVitrine } from '../scripts/quarto/vitrines/medidas';

export interface ObraPublicada {
	readonly id: IdObra;
	readonly slug: string;
	readonly nome: string;
	readonly subtitulo: string;
	readonly tipo: TipoVitrine;
	readonly url: string;
	readonly tituloPagina: string;
	readonly descricaoPagina: string;
	readonly proximaId: IdObra;
	readonly proximaNome: string;
	readonly proximaUrl: string;
}

const baseLancamento = COMPOSICAO_C.map((pos) => MAPA_ESPECIFICACOES_OBRAS[pos.obraId]).filter(
	(obra) => !obra.futura && obra.tipo === 'obra',
);

export const OBRAS_LANCAMENTO: readonly ObraPublicada[] = baseLancamento.map((obra, indice) => {
	const proxima = baseLancamento[(indice + 1) % baseLancamento.length];
	return {
		id: obra.id,
		slug: obra.id,
		nome: obra.nome,
		subtitulo: obra.subtitulo,
		tipo: obra.tipo,
		url: `/obras/${obra.id}/`,
		tituloPagina: `${obra.nome} — WhiteRoom`,
		descricaoPagina: `Exposição da Obra ${obra.nome} na WhiteRoom Software House.`,
		proximaId: proxima.id,
		proximaNome: proxima.nome,
		proximaUrl: `/obras/${proxima.id}/`,
	};
});

export function obterObraPublicada(slug: string): ObraPublicada | undefined {
	return OBRAS_LANCAMENTO.find((obra) => obra.slug === slug);
}
