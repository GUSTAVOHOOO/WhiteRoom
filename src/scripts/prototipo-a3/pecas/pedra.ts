import * as THREE from 'three';
import { PEDRA } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import {
	criarAntiprismaOrganico,
	pintarConstante,
	pintarPorOrientacao,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesPedra {
	modoCor: ModoCor;
	escala?: number;
	semente?: string;
	nome?: string;
}

/**
 * Pedra facetada à la Isamu Noguchi (R04):
 * "pedra = bloco baixo assentado no chão + 1 corte plano inclinado que limpa a face"
 * Altura exata = 8,0% H quando escala = 1 (tabela oficial).
 * Base perfeitamente plana em y = 0 para assentar no terreno sem flutuar nem enterrar.
 */
export function criarPedra(opcoes: OpcoesPedra): THREE.Object3D {
	const esc = opcoes.escala ?? 1.0;
	const semente = opcoes.semente ?? 'tracefarm/pedra/01';

	const rx = PEDRA.grandeLargura * 0.5 * esc;
	const rz = PEDRA.grandeProfundidade * 0.5 * esc;
	const altAlvo = PEDRA.grandeAltura * esc;

	// 3 anéis em antiprisma: base deitada em y=0, cintura facetada, topo com corte plano inclinado decidido
	const geoBruta = criarAntiprismaOrganico({
		semente,
		lados: 7,
		aneis: [
			{ y: 0, rx: rx * 0.94, rz: rz * 0.92, jitterRaio: 0.06 },
			{ y: altAlvo * 0.44, rx: rx * 1.06, rz: rz * 1.04, jitterRaio: 0.09, jitterY: altAlvo * 0.04, offsetAngulo: 0.42 },
			{
				y: altAlvo * 0.88,
				rx: rx * 0.58,
				rz: rz * 0.54,
				inclinacaoX: 0.24, // corte plano inclinado à la Noguchi que pega a luz do sol (+X, +Y)!
				inclinacaoZ: -0.08,
				jitterRaio: 0.06,
				offsetAngulo: 0.12,
			},
		],
	});

	// Normaliza exatamente para min.y = 0 e altura = altAlvo (garante base assentada e 8,0% H exatos)
	geoBruta.computeBoundingBox();
	const box = geoBruta.boundingBox!;
	const escalaY = altAlvo / (box.max.y - box.min.y);
	transformarGeometria(geoBruta, { pos: [0, -box.min.y * escalaY, 0], escala: [1, escalaY, 1] });

	const geoPintada =
		opcoes.modoCor === 'id'
			? pintarConstante(geoBruta, CORES_ID.miniMundo)
			: pintarPorOrientacao(geoBruta, PALETA_V0.pedraAbrigo);

	const mat = criarMaterialNatureza({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geoPintada, mat);
	mesh.name = opcoes.nome ?? 'pedra';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}
