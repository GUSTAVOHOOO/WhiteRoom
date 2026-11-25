export { criarNavegacaoQuarto } from './index';
import {
	calcularAreaUtil,
	calcularFolgaCameraMetros,
	calcularPoseAproximacaoObra,
	configurarParametrosNavegacao,
	obterCantosTotalEmCache,
	obterPoseChegada,
} from './poses';
import { planejarViagemCamera } from './viagem';

export const _m = [
	calcularAreaUtil,
	calcularFolgaCameraMetros,
	calcularPoseAproximacaoObra,
	configurarParametrosNavegacao,
	obterCantosTotalEmCache,
	obterPoseChegada,
	planejarViagemCamera,
] as const;

export type AuxiliaresNavegacao = typeof _m;
