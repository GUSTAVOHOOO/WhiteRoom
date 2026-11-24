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
 * Vegetação de apoio: poucas massas baixas (arbustos e tufos grandes >= 2,6% H, bem acima de 0,8% H)
 * para assentar as 3 massas. Rica junto à trilha em S, calma nas bordas do vidro.
 * Tudo mesclado em 1 único Mesh (1 chamada de desenho).
 */
export function criarVegetacao(opcoes: OpcoesVegetacao): THREE.Object3D {
	const [olivaClaro, olivaMedio, olivaEscuro] = PALETA_V0.folhagemOliva;
	const [mataClaro, mataMedio] = PALETA_V0.passaporteMata;

	const paletasPorTom: readonly (readonly [string, string, string])[] = [
		[olivaClaro, olivaMedio, olivaEscuro],
		[olivaMedio, olivaEscuro, mataClaro],
		[olivaEscuro, mataClaro, mataMedio],
	];

	const partes: THREE.BufferGeometry[] = [];

	VEGETACAO_POS_FRAC.forEach((item, idx) => {
		const alt = item.alturaFrac * H;
		const rx = item.larguraFrac * 0.5 * H;
		const rz = rx * 0.88;

		const geo =
			item.tipo === 'arbusto'
				? criarAntiprismaOrganico({
						semente: `tracefarm/veg/arbusto-${idx}`,
						lados: 7,
						aneis: [
							{ y: 0, rx: rx * 0.85, rz: rz * 0.85, jitterRaio: 0.08 },
							{ y: alt * 0.48, rx: rx * 1.05, rz: rz * 1.02, jitterRaio: 0.1, jitterY: alt * 0.06, offsetAngulo: 0.42 },
							{ y: alt * 0.92, rx: rx * 0.56, rz: rz * 0.52, inclinacaoX: 0.08, jitterRaio: 0.08 },
							{ y: alt, rx: rx * 0.22, rz: rz * 0.2, jitterRaio: 0.06, offsetAngulo: 0.2 },
						],
					})
				: criarAntiprismaOrganico({
						semente: `tracefarm/veg/tufo-${idx}`,
						lados: 6,
						aneis: [
							{ y: 0, rx: rx * 0.78, rz: rz * 0.78, jitterRaio: 0.08 },
							{ y: alt * 0.55, rx: rx * 1.04, rz: rz * 0.98, jitterRaio: 0.12, offsetAngulo: 0.5 },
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
