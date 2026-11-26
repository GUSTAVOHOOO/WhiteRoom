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
import { criarPrismaEstratificado, mesclarGeometrias, pintarConstante } from '../geometria-utils';

export interface OpcoesTerreno {
	modoCor: ModoCor;
}

/**
 * Constrói UM MURO CONTÍNUO MITRADO (1 sólido fechado manifold sem fendas verticais entre painéis!)
 * seguindo uma polilinha aberta `pontosXZ` da curva de nível, posicionado estritamente à frente
 * do talude com folga `folgaFrente` (> 0,05% H para zero z-fighting e zero interpenetração).
 */
function criarMuroContinuo(opcoes: {
	pontosXZ: readonly [number, number][];
	yBase: number;
	yTopo: number;
	folgaFrente: number;
	espessura: number;
	coresSegmento: readonly string[];
	corTopo: string;
}): THREE.BufferGeometry {
	const pts = opcoes.pontosXZ;
	const k = pts.length;

	// Normais unitárias de cada segmento apontando para fora/frente (+Z quando pts avança para +X)
	const segNorm: [number, number][] = [];
	for (let i = 0; i < k - 1; i++) {
		const dx = pts[i + 1][0] - pts[i][0];
		const dz = pts[i + 1][1] - pts[i][1];
		const len = Math.hypot(dx, dz) || 1;
		// Para curva avançando em +X, (-dz, +dx) aponta para +Z (frente)!
		segNorm.push([-dz / len, dx / len]);
	}

	// Calcula deslocamento mitrado exato em cada vértice para linha traseira (dTras) e linha frontal (dFrente)
	const dTras = opcoes.folgaFrente;
	const dFrente = opcoes.folgaFrente + opcoes.espessura;

	const tras: [number, number][] = [];
	const frente: [number, number][] = [];

	for (let i = 0; i < k; i++) {
		let mx: number;
		let mz: number;
		let fator = 1;
		if (i === 0) {
			[mx, mz] = segNorm[0];
		} else if (i === k - 1) {
			[mx, mz] = segNorm[k - 2];
		} else {
			const [n0x, n0z] = segNorm[i - 1];
			const [n1x, n1z] = segNorm[i];
			const bx = n0x + n1x;
			const bz = n0z + n1z;
			const bl = Math.hypot(bx, bz) || 1;
			mx = bx / bl;
			mz = bz / bl;
			const cosMeio = Math.max(0.45, mx * n0x + mz * n0z);
			fator = 1 / cosMeio;
		}
		tras.push([pts[i][0] + mx * dTras * fator, pts[i][1] + mz * dTras * fator]);
		frente.push([pts[i][0] + mx * dFrente * fator, pts[i][1] + mz * dFrente * fator]);
	}

	const pos: number[] = [];
	const col: number[] = [];
	const cTmp = new THREE.Color();

	function tri(
		a: [number, number, number],
		b: [number, number, number],
		c: [number, number, number],
		hex: string,
	): void {
		cTmp.set(hex);
		pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
		col.push(cTmp.r, cTmp.g, cTmp.b, cTmp.r, cTmp.g, cTmp.b, cTmp.r, cTmp.g, cTmp.b);
	}

	function quad(
		a: [number, number, number],
		b: [number, number, number],
		c: [number, number, number],
		d: [number, number, number],
		hex: string,
	): void {
		tri(a, b, c, hex);
		tri(a, c, d, hex);
	}

	const y0 = opcoes.yBase;
	const y1 = opcoes.yTopo;

	for (let i = 0; i < k - 1; i++) {
		const B0 = tras[i];
		const B1 = tras[i + 1];
		const F0 = frente[i];
		const F1 = frente[i + 1];
		const hex = opcoes.coresSegmento[Math.min(i, opcoes.coresSegmento.length - 1)];

		// Topo (+Y): F0 -> F1 -> B1 -> B0 tem (F1-F0) x (B1-F0) = (+X) x (-Z) = +Y!
		quad([F0[0], y1, F0[1]], [F1[0], y1, F1[1]], [B1[0], y1, B1[1]], [B0[0], y1, B0[1]], opcoes.corTopo);
		// Base (-Y)
		quad([F0[0], y0, F0[1]], [B0[0], y0, B0[1]], [B1[0], y0, B1[1]], [F1[0], y0, F1[1]], hex);
		// Face frontal (+normal, voltada para +Z): F0 -> F1 -> F1_top -> F0_top tem (+X) x (+Y) = +Z!
		quad([F0[0], y0, F0[1]], [F1[0], y0, F1[1]], [F1[0], y1, F1[1]], [F0[0], y1, F0[1]], hex);
		// Face traseira (-normal, encostada no talude): B1 -> B0 -> B0_top -> B1_top
		quad([B1[0], y0, B1[1]], [B0[0], y0, B0[1]], [B0[0], y1, B0[1]], [B1[0], y1, B1[1]], hex);
	}

	// Tampa inicial (i = 0, normal -X)
	quad(
		[tras[0][0], y0, tras[0][1]],
		[frente[0][0], y0, frente[0][1]],
		[frente[0][0], y1, frente[0][1]],
		[tras[0][0], y1, tras[0][1]],
		opcoes.coresSegmento[0],
	);

	// Tampa final (i = k - 1, normal +X)
	const corFim = opcoes.coresSegmento[Math.min(k - 2, opcoes.coresSegmento.length - 1)];
	quad(
		[frente[k - 1][0], y0, frente[k - 1][1]],
		[tras[k - 1][0], y0, tras[k - 1][1]],
		[tras[k - 1][0], y1, tras[k - 1][1]],
		[frente[k - 1][0], y1, frente[k - 1][1]],
		corFim,
	);

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
	geo.computeVertexNormals();
	return geo;
}

/**
 * Terreno sólido em 3 patamares por curva de nível (16%, 26% e 38% H),
 * com bolsão rebaixado recortado no canto frente-esquerdo para a água,
 * recortes exatos em U ao redor das 2 escadas (nada de grama atravessando escada nem escada flutuando),
 * taludes inclinados na esquerda e muros contínuos de pedra (sem fendas verticais!) nos terraços direitos.
 */
export function criarTerreno(opcoes: OpcoesTerreno): THREE.Object3D {
	const [terraClaro, terraMedio, terraEscuro] = PALETA_V0.terraCorte;
	const [, olivaMedio, olivaEscuro] = PALETA_V0.folhagemOliva;
	const [pedraClaro, pedraMedio, pedraEscuro] = PALETA_V0.pedraAbrigo;

	const mx = VITRINE.meiaLarguraTerreno; // 0,53 H
	const mz = VITRINE.meiaProfundidadeTerreno; // 0,405 H
	const folgaJunta = h(0.0008); // 0,08% H > 0,05% H (zero z-fighting!)

	// 1) Base geológica contínua (planta inteira, de y = 0 até fundoAgua = 10,4% H)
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
		corTopo: terraMedio,
		corBase: terraEscuro,
	});

	// 2) Patamar 1 superior (10,48% H -> 16% H), recortado ao redor do bolsão de água
	const bolsao = AGUA_BOLSAO_FRAC.map(([x, z]): [number, number] => [x * H, z * H]);
	const poliP1SuperiorBase: [number, number][] = [
		[bolsao[1][0], mz - folgaJunta],
		[mx - folgaJunta, mz - folgaJunta],
		[mx - folgaJunta, -mz + folgaJunta],
		[-mx + folgaJunta, -mz + folgaJunta],
		[-mx + folgaJunta, bolsao[5][1]],
		[bolsao[4][0], bolsao[4][1]],
		[bolsao[3][0], bolsao[3][1]],
		[bolsao[2][0], bolsao[2][1]],
	];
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

	// 3) Patamar 2 (16,08% H -> 26% H) com RECORTE EXATO em U ao redor da Escada 1 (índices 4..7)!
	// Os vértices do recorte (4..7) e a frente do muro (8..9) sobem verticais (sem invadir mureta nem muro!).
	const c12 = CURVA_P1_P2_FRAC.map(([x, z]): [number, number] => [x * H, z * H]);
	const poliP2Base: [number, number][] = [
		[-mx + folgaJunta * 2, c12[0][1]],
		...c12.slice(1, -1),
		[mx - folgaJunta * 2, c12[c12.length - 1][1]],
		[mx - folgaJunta * 2, -mz + folgaJunta * 2],
		[-mx + folgaJunta * 2, -mz + folgaJunta * 2],
	];
	const poliP2Meio: [number, number][] = poliP2Base.map(([x, z], idx) => {
		if (idx === 0) return [x, z - h(0.014)];
		if (idx >= 1 && idx <= 3) return [x, z - h(0.018)];
		// Índices 4..7 são o recorte exato da Escada 1; 8..10 ficam atrás do muro P2 -> verticais!
		return [x, z];
	});
	const poliP2Topo: [number, number][] = poliP2Base.map(([x, z], idx) => {
		if (idx === 0) return [x, z - h(0.028)];
		if (idx >= 1 && idx <= 3) return [x, z - h(0.036)];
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

	// 4) Patamar 3 (26,08% H -> 38% H) com RECORTE EXATO em U ao redor da Escada 2 (índices 3..6)!
	const c23 = CURVA_P2_P3_FRAC.map(([x, z]): [number, number] => [x * H, z * H]);
	const poliP3Base: [number, number][] = [
		[c23[0][0], -mz + folgaJunta * 3],
		...c23.slice(1, -1),
		[mx - folgaJunta * 3, c23[c23.length - 1][1]],
		[mx - folgaJunta * 3, -mz + folgaJunta * 3],
	];
	const poliP3Meio: [number, number][] = poliP3Base.map(([x, z], idx) => {
		if (idx === 1) return [x + h(0.014), z - h(0.01)];
		if (idx === 2) return [x + h(0.008), z - h(0.008)];
		// Índices 3..6 = recorte da Escada 2; 7..9 = atrás do muro P3 -> verticais!
		return [x, z];
	});
	const poliP3Topo: [number, number][] = poliP3Base.map(([x, z], idx) => {
		if (idx === 1) return [x + h(0.028), z - h(0.02)];
		if (idx === 2) return [x + h(0.014), z - h(0.014)];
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

	let geoSolo = mesclarGeometrias([geoBaseInferior, geoP1Superior, geoP2, geoP3]);
	if (opcoes.modoCor === 'id') {
		geoSolo = pintarConstante(geoSolo, CORES_ID.miniMundo);
	}

	const mat = criarMaterialNatureza({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	const meshSolo = new THREE.Mesh(geoSolo, mat);
	meshSolo.name = 'terreno-solo';
	meshSolo.castShadow = true;
	meshSolo.receiveShadow = true;

	// 5) Muros baixos contínuos mitrados de pedra (ZERO fendas verticais, ZERO interpenetração com terreno/escada!)
	const recuarInicio = (a: [number, number], b: [number, number], distM: number): [number, number] => {
		const dx = b[0] - a[0];
		const dz = b[1] - a[1];
		const l = Math.hypot(dx, dz) || 1;
		return [a[0] + (dx / l) * distM, a[1] + (dz / l) * distM];
	};
	const recuarFim = (a: [number, number], b: [number, number], distM: number): [number, number] => {
		const dx = b[0] - a[0];
		const dz = b[1] - a[1];
		const l = Math.hypot(dx, dz) || 1;
		return [b[0] - (dx / l) * distM, b[1] - (dz / l) * distM];
	};

	// Polilinha do muro P2: nasce recuada do recorte da Escada 1 (zero encosto no meio-fio/mureta!)
	const muroP2Pts: [number, number][] = [
		recuarInicio(c12[7], c12[8], h(0.016)),
		c12[8],
		c12[9],
		recuarFim(c12[9], [mx - folgaJunta * 2, c12[10][1]], h(0.012)),
	];
	// Polilinha do muro P3: nasce recuada do recorte da Escada 2 (zero encosto no meio-fio/mureta!)
	const muroP3Pts: [number, number][] = [
		recuarInicio(c23[6], c23[7], h(0.024)),
		c23[7],
		c23[8],
		recuarFim(c23[8], [mx - folgaJunta * 3, c23[9][1]], h(0.012)),
	];

	const folgaMuro = h(0.0009); // 0,09% H à frente do talude vertical (> 0,05% H anti z-fighting, sem interpenetração!)
	const espMuro = h(0.02);
	const espCap = h(0.024);

	const muros: THREE.BufferGeometry[] = [
		// Corpo contínuo do muro P2 (3 facetas contínuas sem fenda!)
		criarMuroContinuo({
			pontosXZ: muroP2Pts,
			yBase: PATAMARES.p1 + folgaJunta,
			yTopo: PATAMARES.p1 + h(0.088),
			folgaFrente: folgaMuro,
			espessura: espMuro,
			coresSegmento: [pedraMedio, pedraClaro, pedraMedio],
			corTopo: pedraClaro,
		}),
		// Capeamento contínuo do muro P2
		criarMuroContinuo({
			pontosXZ: muroP2Pts,
			yBase: PATAMARES.p1 + h(0.088) + folgaJunta,
			yTopo: PATAMARES.p2,
			folgaFrente: folgaMuro,
			espessura: espCap,
			coresSegmento: [pedraClaro, pedraClaro, pedraClaro],
			corTopo: pedraClaro,
		}),
		// Corpo contínuo do muro P3 sob a Casa do Mel (3 facetas contínuas sem fenda!)
		criarMuroContinuo({
			pontosXZ: muroP3Pts,
			yBase: PATAMARES.p2 + folgaJunta,
			yTopo: PATAMARES.p2 + h(0.106),
			folgaFrente: folgaMuro,
			espessura: espMuro,
			coresSegmento: [pedraClaro, pedraMedio, pedraEscuro],
			corTopo: pedraClaro,
		}),
		// Capeamento contínuo do muro P3
		criarMuroContinuo({
			pontosXZ: muroP3Pts,
			yBase: PATAMARES.p2 + h(0.106) + folgaJunta,
			yTopo: PATAMARES.p3,
			folgaFrente: folgaMuro,
			espessura: espCap,
			coresSegmento: [pedraClaro, pedraClaro, pedraClaro],
			corTopo: pedraClaro,
		}),
	];

	let geoMuros = mesclarGeometrias(muros);
	if (opcoes.modoCor === 'id') {
		geoMuros = pintarConstante(geoMuros, CORES_ID.miniMundo);
	}

	const meshMuros = new THREE.Mesh(geoMuros, mat);
	meshMuros.name = 'terreno-muros';
	meshMuros.castShadow = true;
	meshMuros.receiveShadow = true;

	const grupo = new THREE.Group();
	grupo.name = 'terreno';
	grupo.add(meshSolo);
	grupo.add(meshMuros);
	return grupo;
}
