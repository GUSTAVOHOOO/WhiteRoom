import * as THREE from 'three';
import {
	CURVA_P1_P2_FRAC,
	CURVA_P2_P3_FRAC,
	H,
	PATAMARES,
	VITRINE,
	h,
} from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import { criarPrismaEstratificado, mesclarGeometrias, pintarConstante } from '../geometria-utils';

export interface OpcoesTerreno {
	modoCor: ModoCor;
}

/**
 * Terreno sólido em 3 patamares por curva de nível (16%, 26% e 38% H),
 * preenchendo a planta com folga de 2% H até o vidro e assentando na base (y = 0).
 * O corte frontal e lateral exibe 4 estratos horizontais alinhados aos patamares
 * (terra profunda, terra média, saibro claro e faixa de relva), sem diagonais soltas.
 */
export function criarTerreno(opcoes: OpcoesTerreno): THREE.Object3D {
	const [terraClaro, terraMedio, terraEscuro] = PALETA_V0.terraCorte;
	const [, olivaMedio, olivaEscuro] = PALETA_V0.folhagemOliva;
	const [, pedraMedio] = PALETA_V0.pedraAbrigo;

	const mx = VITRINE.meiaLarguraTerreno; // 0,53 H
	const mz = VITRINE.meiaProfundidadeTerreno; // 0,405 H

	// Micro-folga (0,5 mm) entre blocos empilhados para impedir fusão não-manifold na análise geométrica
	const folgaJunta = h(0.0005);

	// 1) Bloco Patamar 1 (planta inteira, de y = 0 até 16% H, 4 estratos horizontais no corte)
	const poliP1: [number, number][] = [
		[-mx, mz],
		[mx, mz],
		[mx, -mz],
		[-mx, -mz],
	];

	const geoP1 = criarPrismaEstratificado({
		poligonoBaseXZ: poliP1,
		yBase: 0,
		camadas: [
			{ yTopo: h(0.055), corLateral: terraEscuro },
			{ yTopo: h(0.105), corLateral: terraMedio },
			{ yTopo: h(0.142), corLateral: terraClaro },
			{ yTopo: PATAMARES.p1, corLateral: olivaMedio },
		],
		corTopo: olivaMedio,
		corBase: terraEscuro,
	});

	// 2) Bloco Patamar 2 (acima da curva P1->P2, de 16% H até 26% H)
	// Contorna a curva P1->P2 e fecha pelas bordas direita (+mx), traseira (-mz) e esquerda (-mx).
	// Nos cortes externos (+mx, +mz, -mx, -mz) as paredes ficam perfeitamente verticais;
	// ao longo da curva interna há um leve talude facetado de 1,8% H para leitura de curva de nível.
	const curva12Base: [number, number][] = CURVA_P1_P2_FRAC.map(([x, z]) => [x * H, z * H]);
	const poliP2Base: [number, number][] = [
		...curva12Base,
		[mx - folgaJunta, mz - folgaJunta],
		[mx - folgaJunta, -mz + folgaJunta],
		[-mx + folgaJunta, -mz + folgaJunta],
	];
	// Recuo sutil apenas nos vértices internos da curva (índices 1..4) para criar chanfro topográfico
	const poliP2Topo: [number, number][] = poliP2Base.map(([x, z], idx) => {
		if (idx >= 1 && idx <= curva12Base.length - 2) {
			return [x + h(0.012), z - h(0.016)];
		}
		if (idx === 0) return [x + folgaJunta, z - h(0.014)];
		if (idx === curva12Base.length - 1) return [x + h(0.014), z - folgaJunta];
		return [x, z];
	});

	const geoP2 = criarPrismaEstratificado({
		poligonoBaseXZ: poliP2Base,
		yBase: PATAMARES.p1 + folgaJunta,
		camadas: [
			{ yTopo: h(0.195), corLateral: terraMedio, aneisXZ: poliP2Base },
			{ yTopo: h(0.24), corLateral: terraClaro, aneisXZ: poliP2Topo },
			{ yTopo: PATAMARES.p2, corLateral: olivaMedio, aneisXZ: poliP2Topo },
		],
		corTopo: olivaMedio,
		corBase: terraEscuro,
	});

	// 3) Bloco Patamar 3 (quadrante fundo-direita para a Casa do Mel, de 26% H até 38% H)
	const curva23Base: [number, number][] = CURVA_P2_P3_FRAC.map(([x, z]) => [x * H, z * H]);
	const poliP3Base: [number, number][] = [
		...curva23Base,
		[mx - folgaJunta * 2, -mz + folgaJunta * 2],
	];
	const poliP3Topo: [number, number][] = poliP3Base.map(([x, z], idx) => {
		if (idx >= 1 && idx <= curva23Base.length - 2) {
			return [x + h(0.016), z - h(0.014)];
		}
		if (idx === 0) return [x + h(0.014), z + folgaJunta * 2];
		if (idx === curva23Base.length - 1) return [x - folgaJunta * 2, z - h(0.014)];
		return [x, z];
	});

	const geoP3 = criarPrismaEstratificado({
		poligonoBaseXZ: poliP3Base,
		yBase: PATAMARES.p2 + folgaJunta,
		camadas: [
			{ yTopo: h(0.295), corLateral: terraMedio, aneisXZ: poliP3Base },
			{ yTopo: h(0.356), corLateral: pedraMedio, aneisXZ: poliP3Topo },
			{ yTopo: PATAMARES.p3, corLateral: olivaEscuro, aneisXZ: poliP3Topo },
		],
		corTopo: olivaEscuro,
		corBase: terraEscuro,
	});

	let geoFinal = mesclarGeometrias([geoP1, geoP2, geoP3]);
	if (opcoes.modoCor === 'id') {
		geoFinal = pintarConstante(geoFinal, CORES_ID.miniMundo);
	}

	const mat = criarMaterialNatureza({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geoFinal, mat);
	mesh.name = 'terreno';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}
