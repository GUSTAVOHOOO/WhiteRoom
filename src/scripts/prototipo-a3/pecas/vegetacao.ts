import * as THREE from 'three';
import { H, VEGETACAO_POS_FRAC, alturaTerreno } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import {
	criarAntiprismaOrganico,
	mesclarGeometrias,
	pintarConstante,
	pintarPorOrientacao,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesVegetacao {
	modoCor: ModoCor;
}

/**
 * Vegetação de apoio agrupada com intenção:
 * - Massa escura de mata baixa atrás (fundo-esquerda e fundo-direita em 3 alturas) para fechar o fundo do Mini-mundo
 * - Arbustos médios assentando o Ipê, a Casa do Mel e os muros de pedra
 * - Tufos agrupados junto às margens da trilha e da água (todos acima de 2,6% H)
 * Tudo mesclado em 1 único Mesh (1 chamada de desenho).
 */
export function criarVegetacao(opcoes: OpcoesVegetacao): THREE.Object3D {
	const [olivaClaro, olivaMedio, olivaEscuro] = PALETA_V0.folhagemOliva;
	const [mataClaro, mataMedio, mataEscuro] = PALETA_V0.passaporteMata;

	const paletasPorTom: readonly (readonly [string, string, string])[] = [
		[olivaClaro, olivaMedio, olivaEscuro], // 0: tufos/arbustos iluminados
		[olivaMedio, olivaEscuro, mataClaro], // 1: arbustos médios de assentamento
		[olivaEscuro, mataClaro, mataMedio], // 2: transição para o fundo
		[mataClaro, mataMedio, mataEscuro], // 3: massa escura de mata baixa atrás
	];

	const partes: THREE.BufferGeometry[] = [];

	VEGETACAO_POS_FRAC.forEach((item, idx) => {
		const alt = item.alturaFrac * H;
		const rx = item.larguraFrac * 0.5 * H;
		const rz = rx * (item.tipo === 'mata' ? 0.78 : 0.88);

		const geo =
			item.tipo === 'mata'
				? criarAntiprismaOrganico({
						semente: `tracefarm/veg/mata-${idx}`,
						lados: 7,
						aneis: [
							{ y: 0, rx: rx * 0.92, rz: rz * 0.9, jitterRaio: 0.08 },
							{ y: alt * 0.42, rx: rx * 1.08, rz: rz * 1.04, jitterRaio: 0.1, jitterY: alt * 0.05, offsetAngulo: 0.42 },
							{ y: alt * 0.82, rx: rx * 0.72, rz: rz * 0.68, inclinacaoX: 0.09, jitterRaio: 0.09, jitterY: alt * 0.04 },
							{ y: alt, rx: rx * 0.28, rz: rz * 0.26, jitterRaio: 0.08, offsetAngulo: 0.2 },
						],
					})
				: item.tipo === 'arbusto'
					? criarAntiprismaOrganico({
							semente: `tracefarm/veg/arbusto-${idx}`,
							lados: 7,
							aneis: [
								{ y: 0, rx: rx * 0.86, rz: rz * 0.85, jitterRaio: 0.08 },
								{ y: alt * 0.48, rx: rx * 1.06, rz: rz * 1.02, jitterRaio: 0.1, jitterY: alt * 0.06, offsetAngulo: 0.42 },
								{ y: alt * 0.9, rx: rx * 0.58, rz: rz * 0.54, inclinacaoX: 0.08, jitterRaio: 0.08 },
								{ y: alt, rx: rx * 0.24, rz: rz * 0.22, jitterRaio: 0.06, offsetAngulo: 0.2 },
							],
						})
					: criarAntiprismaOrganico({
							semente: `tracefarm/veg/tufo-${idx}`,
							lados: 6,
							aneis: [
								{ y: 0, rx: rx * 0.8, rz: rz * 0.8, jitterRaio: 0.08 },
								{ y: alt * 0.54, rx: rx * 1.05, rz: rz * 0.98, jitterRaio: 0.12, offsetAngulo: 0.5 },
								{ y: alt, rx: rx * 0.34, rz: rz * 0.3, jitterRaio: 0.1 },
							],
						});

		const mx = item.x * H;
		const mz = item.z * H;
		const ySolo = alturaTerreno(mx, mz);

		geo.computeBoundingBox();
		const minY = geo.boundingBox!.min.y;
		transformarGeometria(geo, {
			pos: [mx, ySolo - minY, mz],
			rot: [0, item.rotY, 0],
		});

		const pintada =
			opcoes.modoCor === 'id'
				? pintarConstante(geo, CORES_ID.miniMundo)
				: pintarPorOrientacao(geo, paletasPorTom[item.tom]);
		partes.push(pintada);
	});

	const geoFinal = mesclarGeometrias(partes);
	const mat = criarMaterialNatureza({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geoFinal, mat);
	mesh.name = 'vegetacao-apoio';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}
