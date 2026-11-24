import * as THREE from 'three';
import {
	CHANFRO_FABRICADO,
	H,
	MARCOS_POS_FRAC,
	PATAMARES,
	PEDRA,
	TRILHA_LARGURA,
	TRILHA_PONTOS_FRAC,
	alturaTerreno,
	h,
} from '../medidas';
import {
	CORES_ID,
	PALETA_V0,
	criarMaterialFabricado,
	criarMaterialNatureza,
	type ModoCor,
} from '../paleta';
import {
	criarCaixaChanfrada,
	criarPrismaEstratificado,
	mesclarGeometrias,
	pintarConstante,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesTrilha {
	modoCor: ModoCor;
}

/**
 * Gera uma amostra densa (em metros, no espaço local da Vitrine) ao longo da linha central da trilha em S.
 * Usada tanto para construir os trechos quanto para o gate medir a fração visível (>= 85%).
 */
export function amostrarCentroTrilha(passos = 80): THREE.Vector3[] {
	const ptsControle = TRILHA_PONTOS_FRAC.map(([x, z]) => new THREE.Vector3(x * H, 0, z * H));
	const curva = new THREE.CatmullRomCurve3(ptsControle, false, 'centripetal', 0.45);
	const amostras: THREE.Vector3[] = [];
	for (let i = 0; i <= passos; i++) {
		const t = i / passos;
		const p = curva.getPoint(t);
		const y = alturaTerreno(p.x, p.z) + h(0.008);
		amostras.push(new THREE.Vector3(p.x, y, p.z));
	}
	return amostras;
}

/**
 * Constrói uma placa fechada de trecho de trilha entre dois pontos no mesmo patamar.
 */
function criarTrechoFaixa(
	p0: [number, number],
	p1: [number, number],
	ySolo: number,
	largura: number,
	espessura: number,
	corTopo: string,
	corLateral: string,
): THREE.BufferGeometry {
	const dx = p1[0] - p0[0];
	const dz = p1[1] - p0[1];
	const len = Math.hypot(dx, dz) || 1;
	const nx = -dz / len;
	const nz = dx / len;
	const meia = largura * 0.5;
	// Leve extensão longitudinal para sobrepor juntas de curvas sem abrir fenda visual
	const ext = h(0.008);
	const ux = dx / len;
	const uz = dz / len;

	const a0x = p0[0] - ux * ext;
	const a0z = p0[1] - uz * ext;
	const b0x = p1[0] + ux * ext;
	const b0z = p1[1] + uz * ext;

	const poli: [number, number][] = [
		[a0x + nx * meia, a0z + nz * meia],
		[b0x + nx * meia, b0z + nz * meia],
		[b0x - nx * meia, b0z - nz * meia],
		[a0x - nx * meia, a0z - nz * meia],
	];

	return criarPrismaEstratificado({
		poligonoBaseXZ: poli,
		yBase: ySolo,
		camadas: [{ yTopo: ySolo + espessura, corLateral }],
		corTopo,
		corBase: corLateral,
	});
}

/**
 * Constrói um bloco de degrau de pedra (altura exata 3% H conforme tabela!).
 */
export function criarGeometriaDegrau(corHex: string): THREE.BufferGeometry {
	const geo = criarCaixaChanfrada(
		PEDRA.degrauLargura,
		PEDRA.degrauAltura,
		PEDRA.degrauProfundidade,
		h(0.004),
	);
	transformarGeometria(geo, { pos: [0, PEDRA.degrauAltura * 0.5, 0] });
	return pintarConstante(geo, corHex);
}

/**
 * Trilha em S de terra clara (#c39965) da borda frontal até a Casa do Mel,
 * com degraus de pedra (3% H) nos desníveis entre patamares e 3 marcos de lote (#FFE100).
 */
export function criarTrilha(opcoes: OpcoesTrilha): THREE.Object3D {
	const grupo = new THREE.Group();
	grupo.name = 'trilha-grupo';

	const [terraClaro, terraMedio] = PALETA_V0.terraCorte;
	const [pedraClaro, pedraMedio] = PALETA_V0.pedraAbrigo;
	const [, mataMedio, mataEscuro] = PALETA_V0.passaporteMata;

	const ptsControle = TRILHA_PONTOS_FRAC.map(([x, z]) => new THREE.Vector3(x * H, 0, z * H));
	const curva = new THREE.CatmullRomCurve3(ptsControle, false, 'centripetal', 0.45);

	const geosTrilha: THREE.BufferGeometry[] = [];
	const numSegs = 28;
	const espessuraFaixa = h(0.009);

	for (let i = 0; i < numSegs; i++) {
		const t0 = i / numSegs;
		const t1 = (i + 1) / numSegs;
		const p0 = curva.getPoint(t0);
		const p1 = curva.getPoint(t1);
		const pm = curva.getPoint((t0 + t1) * 0.5);
		const y0 = alturaTerreno(p0.x, p0.z);
		const y1 = alturaTerreno(p1.x, p1.z);
		const ym = alturaTerreno(pm.x, pm.z);
		// Se qualquer extremidade ou margem lateral cruza mudança de patamar, pula a faixa plana (ali ficam os degraus!)
		const dx = p1.x - p0.x;
		const dz = p1.z - p0.z;
		const len = Math.hypot(dx, dz) || 1;
		const nx = (-dz / len) * (TRILHA_LARGURA * 0.45);
		const nz = (dx / len) * (TRILHA_LARGURA * 0.45);
		const yL0 = alturaTerreno(p0.x + nx, p0.z + nz);
		const yR0 = alturaTerreno(p0.x - nx, p0.z - nz);
		const yL1 = alturaTerreno(p1.x + nx, p1.z + nz);
		const yR1 = alturaTerreno(p1.x - nx, p1.z - nz);
		if (
			Math.abs(y0 - y1) > h(0.005) ||
			Math.abs(y0 - ym) > h(0.005) ||
			Math.abs(yL0 - y0) > h(0.005) ||
			Math.abs(yR0 - y0) > h(0.005) ||
			Math.abs(yL1 - y1) > h(0.005) ||
			Math.abs(yR1 - y1) > h(0.005)
		) {
			continue;
		}
		const ySolo = ym + h(0.0005);
		const faixa = criarTrechoFaixa(
			[p0.x, p0.z],
			[p1.x, p1.z],
			ySolo,
			TRILHA_LARGURA,
			espessuraFaixa,
			opcoes.modoCor === 'id' ? CORES_ID.trilha : terraClaro,
			opcoes.modoCor === 'id' ? CORES_ID.trilha : terraMedio,
		);
		geosTrilha.push(faixa);
	}

	// Degraus de pedra (altura exata 3% H cada!) nos 2 desníveis:
	// Escada 1: Patamar 1 (16% H) -> Patamar 2 (26% H), 3 degraus subindo de z = +0.17 até +0.105
	const escada1Pts: { x: number; z: number; y: number; rotY: number }[] = [
		{ x: 0.005 * H, z: 0.168 * H, y: PATAMARES.p1, rotY: -0.34 },
		{ x: 0.02 * H, z: 0.138 * H, y: PATAMARES.p1 + h(0.034), rotY: -0.34 },
		{ x: 0.034 * H, z: 0.108 * H, y: PATAMARES.p1 + h(0.068), rotY: -0.34 },
	];

	// Escada 2: Patamar 2 (26% H) -> Patamar 3 (38% H), 4 degraus subindo de x = +0.06 até +0.15
	const escada2Pts: { x: number; z: number; y: number; rotY: number }[] = [
		{ x: 0.062 * H, z: -0.102 * H, y: PATAMARES.p2, rotY: Math.PI * 0.5 - 0.1 },
		{ x: 0.092 * H, z: -0.103 * H, y: PATAMARES.p2 + h(0.03), rotY: Math.PI * 0.5 - 0.08 },
		{ x: 0.122 * H, z: -0.104 * H, y: PATAMARES.p2 + h(0.06), rotY: Math.PI * 0.5 - 0.06 },
		{ x: 0.152 * H, z: -0.105 * H, y: PATAMARES.p2 + h(0.09), rotY: Math.PI * 0.5 - 0.04 },
	];

	for (const d of [...escada1Pts, ...escada2Pts]) {
		const corDeg = opcoes.modoCor === 'id' ? CORES_ID.trilha : pedraClaro;
		const geoD = criarGeometriaDegrau(corDeg);
		transformarGeometria(geoD, { pos: [d.x, d.y + h(0.0004), d.z], rot: [0, d.rotY, 0] });
		geosTrilha.push(geoD);
	}

	// Patamar de chegada assentado integralmente sobre o Patamar 3 até a porta da Casa do Mel
	const chegadaP3 = criarTrechoFaixa(
		[0.192 * H, -0.106 * H],
		[0.246 * H, -0.122 * H],
		PATAMARES.p3 + h(0.0005),
		TRILHA_LARGURA * 0.85,
		espessuraFaixa,
		opcoes.modoCor === 'id' ? CORES_ID.trilha : terraClaro,
		opcoes.modoCor === 'id' ? CORES_ID.trilha : terraMedio,
	);
	geosTrilha.push(chegadaP3);

	const meshTrilha = new THREE.Mesh(
		mesclarGeometrias(geosTrilha),
		criarMaterialNatureza({
			modoCor: opcoes.modoCor,
			categoriaId: 'trilha',
			vertexColors: true,
		}),
	);
	meshTrilha.name = 'trilha';
	meshTrilha.castShadow = true;
	meshTrilha.receiveShadow = true;
	grupo.add(meshTrilha);

	// 3 Marcos de lote ao longo da trilha (fabricado: base verde-mata + faixa/cabeça #FFE100)
	const geosMarcos: THREE.BufferGeometry[] = [];
	const hCorpo = h(0.044);
	const hFaixa = h(0.032);
	const wMarco = h(0.028);

	for (const m of MARCOS_POS_FRAC) {
		const mx = m.x * H;
		const mz = m.z * H;
		const ySolo = alturaTerreno(mx, mz);

		const geoBase = pintarConstante(
			criarCaixaChanfrada(wMarco * 1.18, h(0.01), wMarco * 1.18, h(0.0025)),
			opcoes.modoCor === 'id' ? CORES_ID.miniMundo : mataEscuro,
		);
		transformarGeometria(geoBase, { pos: [mx, ySolo + h(0.005), mz], rot: [0, m.rotY, 0] });
		geosMarcos.push(geoBase);

		const geoHaste = pintarConstante(
			criarCaixaChanfrada(wMarco, hCorpo, wMarco, CHANFRO_FABRICADO * 0.7),
			opcoes.modoCor === 'id' ? CORES_ID.miniMundo : mataMedio,
		);
		transformarGeometria(geoHaste, {
			pos: [mx, ySolo + h(0.0105) + hCorpo * 0.5, mz],
			rot: [0, m.rotY, 0],
		});
		geosMarcos.push(geoHaste);

		// Cabeça/faixa de lote em #FFE100 (identidade >= 2% H)
		const geoFaixa = pintarConstante(
			criarCaixaChanfrada(wMarco * 1.12, hFaixa, wMarco * 1.12, CHANFRO_FABRICADO * 0.7),
			opcoes.modoCor === 'id' ? CORES_ID.acento : PALETA_V0.acento,
		);
		transformarGeometria(geoFaixa, {
			pos: [mx, ySolo + h(0.011) + hCorpo + hFaixa * 0.5, mz],
			rot: [0, m.rotY, 0],
		});
		geosMarcos.push(geoFaixa);
	}

	const meshMarcos = new THREE.Mesh(
		mesclarGeometrias(geosMarcos),
		criarMaterialFabricado({
			modoCor: opcoes.modoCor,
			vertexColors: true,
		}),
	);
	meshMarcos.name = 'marcos-lote';
	meshMarcos.castShadow = true;
	meshMarcos.receiveShadow = true;
	grupo.add(meshMarcos);

	return grupo;
}
