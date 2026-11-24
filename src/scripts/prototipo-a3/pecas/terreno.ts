import * as THREE from 'three';
import {
	AGUA_BOLSAO_FRAC,
	CURVA_P1_P2_FRAC,
	CURVA_P2_P3_FRAC,
	H,
	PATAMARES,
	VITRINE,
	h,
} from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import {
	criarCaixaChanfrada,
	criarPrismaEstratificado,
	mesclarGeometrias,
	pintarConstante,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesTerreno {
	modoCor: ModoCor;
}

/**
 * Constrói uma laje de muro baixo de pedra em plano grande (não pedrinhas!) entre dois pontos (p0 -> p1)
 * da curva de nível, levemente chanfrada e assentada no patamar inferior.
 */
function criarBlocoMuroPedra(
	p0: [number, number],
	p1: [number, number],
	yBase: number,
	altura: number,
	espessura: number,
	corHex: string,
): THREE.BufferGeometry {
	const dx = p1[0] - p0[0];
	const dz = p1[1] - p0[1];
	const len = Math.hypot(dx, dz);
	const ang = Math.atan2(-dz, dx);
	const cx = (p0[0] + p1[0]) * 0.5;
	const cz = (p0[1] + p1[1]) * 0.5;
	// Desloca ligeiramente para fora da curva (+normal frontal) para encostar sem colidir vértices
	const nx = -dz / (len || 1);
	const nz = dx / (len || 1);
	const geo = pintarConstante(
		criarCaixaChanfrada(Math.max(h(0.03), len - h(0.004)), altura, espessura, h(0.0045)),
		corHex,
	);
	transformarGeometria(geo, {
		pos: [cx + nx * (espessura * 0.32), yBase + altura * 0.5, cz + nz * (espessura * 0.32)],
		rot: [0, ang, 0],
	});
	return geo;
}

/**
 * Terreno sólido em 3 patamares por curva de nível (16%, 26% e 38% H),
 * com bolsão rebaixado recortado no canto frente-esquerdo para a água,
 * bojos e reentrâncias orgânicas, taludes facetados inclinados na esquerda
 * e muros baixos de pedra em planos grandes sustentando os terraços direitos.
 * O corte frontal e lateral exibe 4 estratos horizontais alinhados aos patamares.
 */
export function criarTerreno(opcoes: OpcoesTerreno): THREE.Object3D {
	const [terraClaro, terraMedio, terraEscuro] = PALETA_V0.terraCorte;
	const [, olivaMedio, olivaEscuro] = PALETA_V0.folhagemOliva;
	const [pedraClaro, pedraMedio, pedraEscuro] = PALETA_V0.pedraAbrigo;

	const mx = VITRINE.meiaLarguraTerreno; // 0,53 H
	const mz = VITRINE.meiaProfundidadeTerreno; // 0,405 H
	const folgaJunta = h(0.0005);

	// 1) Base geológica contínua (planta inteira, de y = 0 até fundoAgua = 10,4% H)
	// Garante solo sólido sob o bolsão de água e 2 estratos inferiores horizontais no corte de vidro!
	const poliBaseInteira: [number, number][] = [
		[-mx, mz],
		[mx, mz],
		[mx, -mz],
		[-mx, -mz],
	];
	const geoBaseInferior = criarPrismaEstratificado({
		poligonoBaseXZ: poliBaseInteira,
		yBase: 0,
		camadas: [
			{ yTopo: h(0.055), corLateral: terraEscuro },
			{ yTopo: PATAMARES.fundoAgua, corLateral: terraMedio },
		],
		corTopo: terraMedio, // leito de terra visível sob a água
		corBase: terraEscuro,
	});

	// 2) Patamar 1 superior (10,45% H -> 16% H), RECORTADO ao redor do bolsão de água!
	// Assim a água fica verdadeiramente REBAIXADA num bolsão com margem de terra e pedra em volta.
	const bolsao = AGUA_BOLSAO_FRAC.map(([x, z]): [number, number] => [x * H, z * H]);
	// Percorre a margem interna do bolsão (índices 1..5: de (-0.21, 0.405) até (-0.53, 0.18))
	// e fecha pelas 3 bordas externas (+mx, -mz, -mx).
	const poliP1SuperiorBase: [number, number][] = [
		[bolsao[1][0], mz - folgaJunta], // (-0.21, +0.405)
		[mx - folgaJunta, mz - folgaJunta],
		[mx - folgaJunta, -mz + folgaJunta],
		[-mx + folgaJunta, -mz + folgaJunta],
		[-mx + folgaJunta, bolsao[5][1]], // (-0.53, +0.18)
		[bolsao[4][0], bolsao[4][1]],
		[bolsao[3][0], bolsao[3][1]],
		[bolsao[2][0], bolsao[2][1]],
	];
	// Leve recuo inclinado apenas na margem interna do bolsão de água (talude suave na borda d'água)
	const poliP1SuperiorTopo: [number, number][] = poliP1SuperiorBase.map(([x, z], idx) => {
		if (idx === 5) return [x + h(0.008), z - h(0.012)];
		if (idx === 6) return [x + h(0.012), z - h(0.012)];
		if (idx === 7) return [x + h(0.012), z - h(0.008)];
		return [x, z];
	});

	const geoP1Superior = criarPrismaEstratificado({
		poligonoBaseXZ: poliP1SuperiorBase,
		yBase: PATAMARES.fundoAgua + folgaJunta,
		camadas: [
			{ yTopo: h(0.142), corLateral: terraClaro, aneisXZ: poliP1SuperiorBase },
			{ yTopo: PATAMARES.p1, corLateral: olivaMedio, aneisXZ: poliP1SuperiorTopo },
		],
		corTopo: olivaMedio,
		corBase: terraMedio,
	});

	// 3) Patamar 2 (16% H -> 26% H): curva de nível orgânica com bojos e reentrâncias,
	// talude inclinado pronunciado na esquerda/centro e muro baixo de pedra na direita!
	const c12 = CURVA_P1_P2_FRAC.map(([x, z]): [number, number] => [x * H, z * H]);
	const poliP2Base: [number, number][] = [
		[-mx + folgaJunta * 2, c12[0][1]],
		...c12.slice(1, -1),
		[mx - folgaJunta * 2, c12[c12.length - 1][1]],
		[mx - folgaJunta * 2, -mz + folgaJunta * 2],
		[-mx + folgaJunta * 2, -mz + folgaJunta * 2],
	];
	// Talude inclinado mais generoso na esquerda/centro (índices 0..4), mais vertical atrás dos muros na direita (5..6)
	const poliP2Meio: [number, number][] = poliP2Base.map(([x, z], idx) => {
		if (idx >= 1 && idx <= 4) return [x, z - h(0.018)];
		if (idx === 0) return [x, z - h(0.014)];
		if (idx >= 5 && idx <= 6) return [x, z - h(0.008)];
		return [x, z];
	});
	const poliP2Topo: [number, number][] = poliP2Base.map(([x, z], idx) => {
		if (idx >= 1 && idx <= 4) return [x, z - h(0.036)];
		if (idx === 0) return [x, z - h(0.028)];
		if (idx >= 5 && idx <= 6) return [x, z - h(0.014)];
		if (idx === 7) return [x, z - h(0.01)];
		return [x, z];
	});

	const geoP2 = criarPrismaEstratificado({
		poligonoBaseXZ: poliP2Base,
		yBase: PATAMARES.p1 + folgaJunta,
		camadas: [
			{ yTopo: h(0.195), corLateral: terraMedio, aneisXZ: poliP2Meio },
			{ yTopo: h(0.242), corLateral: terraClaro, aneisXZ: poliP2Topo },
			{ yTopo: PATAMARES.p2, corLateral: olivaMedio, aneisXZ: poliP2Topo },
		],
		corTopo: olivaMedio,
		corBase: terraEscuro,
	});

	// 4) Patamar 3 (26% H -> 38% H): platô alto acolhendo par superior de colmeias + Casa do Mel + 2ª árvore
	const c23 = CURVA_P2_P3_FRAC.map(([x, z]): [number, number] => [x * H, z * H]);
	const poliP3Base: [number, number][] = [
		[c23[0][0], -mz + folgaJunta * 3],
		...c23.slice(1, -1),
		[mx - folgaJunta * 3, c23[c23.length - 1][1]],
		[mx - folgaJunta * 3, -mz + folgaJunta * 3],
	];
	const poliP3Meio: [number, number][] = poliP3Base.map(([x, z], idx) => {
		if (idx === 1) return [x + h(0.016), z - h(0.012)];
		if (idx === 2) return [x + h(0.012), z - h(0.012)];
		if (idx >= 3 && idx <= 5) return [x, z - h(0.008)];
		return [x, z];
	});
	const poliP3Topo: [number, number][] = poliP3Base.map(([x, z], idx) => {
		if (idx === 1) return [x + h(0.032), z - h(0.022)];
		if (idx === 2) return [x + h(0.022), z - h(0.02)];
		if (idx >= 3 && idx <= 5) return [x, z - h(0.015)];
		if (idx === 6) return [x, z - h(0.01)];
		return [x, z];
	});

	const geoP3 = criarPrismaEstratificado({
		poligonoBaseXZ: poliP3Base,
		yBase: PATAMARES.p2 + folgaJunta,
		camadas: [
			{ yTopo: h(0.296), corLateral: terraMedio, aneisXZ: poliP3Meio },
			{ yTopo: h(0.358), corLateral: terraClaro, aneisXZ: poliP3Topo },
			{ yTopo: PATAMARES.p3, corLateral: olivaEscuro, aneisXZ: poliP3Topo },
		],
		corTopo: olivaEscuro,
		corBase: terraEscuro,
	});

	// 5) Muros baixos de pedra arquitetônica em PLANOS GRANDES (sem pedrinhas redondas!)
	// Sustentam o terraço direito do Patamar 2 e o terraço da Casa do Mel no Patamar 3
	const muros: THREE.BufferGeometry[] = [
		// Muro Patamar 2 direita (2 blocos grandes chanfrados de contenção)
		criarBlocoMuroPedra(c12[5], c12[6], PATAMARES.p1 + folgaJunta * 2, h(0.088), h(0.024), pedraMedio),
		criarBlocoMuroPedra(c12[6], [mx - h(0.012), c12[7][1]], PATAMARES.p1 + folgaJunta * 2, h(0.084), h(0.022), pedraClaro),
		// Capeamento de pedra no topo do muro P2
		criarBlocoMuroPedra(c12[5], c12[6], PATAMARES.p1 + h(0.09), h(0.012), h(0.028), pedraClaro),

		// Muro Patamar 3 sob a Casa do Mel (3 painéis largos de pedra clara/média em degrau arquitetônico)
		criarBlocoMuroPedra(c23[3], c23[4], PATAMARES.p2 + folgaJunta * 2, h(0.105), h(0.024), pedraClaro),
		criarBlocoMuroPedra(c23[4], c23[5], PATAMARES.p2 + folgaJunta * 2, h(0.105), h(0.024), pedraMedio),
		criarBlocoMuroPedra(c23[5], [mx - h(0.012), c23[6][1]], PATAMARES.p2 + folgaJunta * 2, h(0.102), h(0.022), pedraEscuro),
		// Capeamento superior fino do muro P3
		criarBlocoMuroPedra(c23[3], c23[4], PATAMARES.p2 + h(0.108), h(0.012), h(0.028), pedraClaro),
		criarBlocoMuroPedra(c23[4], c23[5], PATAMARES.p2 + h(0.108), h(0.012), h(0.028), pedraClaro),
	];

	let geoFinal = mesclarGeometrias([geoBaseInferior, geoP1Superior, geoP2, geoP3, ...muros]);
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
