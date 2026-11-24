import * as THREE from 'three';
import { ARVORE, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import {
	criarAntiprismaOrganico,
	criarTuboFechado,
	mesclarGeometrias,
	pintarConstante,
	pintarPorOrientacao,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesArvore {
	modoCor: ModoCor;
}

/**
 * Ipê-amarelo brasileiro (R02 — Embrapa Florestas):
 * Altura total exata = 58% H; largura da copa = 44% H.
 * "ipê = tronco inclinado que bifurca + 3 blocos largos de copa em guarda-chuva com toque amarelo"
 * Origem local: base do tronco em y = 0.
 */
export function criarArvore(opcoes: OpcoesArvore): THREE.Object3D {
	const partes: THREE.BufferGeometry[] = [];
	const [olivaClaro, olivaMedio, olivaEscuro] = PALETA_V0.folhagemOliva;
	const [, terraMedio, terraEscuro] = PALETA_V0.terraCorte;
	const [melClaro] = PALETA_V0.melMadeira;

	const corId = opcoes.modoCor === 'id';

	// 1) Tronco inclinado principal (y = 0 até 0,31 H, curvando suavemente para +X sobre o talude)
	const troncoMain = criarTuboFechado(
		[
			[0, 0, 0],
			[h(0.012), h(0.09), h(0.005)],
			[h(0.032), h(0.19), -h(0.004)],
			[h(0.058), h(0.295), -h(0.008)],
		],
		[h(0.033), h(0.026), h(0.021), h(0.016)],
		6,
	);
	partes.push(
		corId
			? pintarConstante(troncoMain, CORES_ID.miniMundo)
			: pintarPorOrientacao(troncoMain, [terraMedio, terraEscuro, terraEscuro]),
	);

	// Galho bifurcado esquerdo (sustenta o bloco esquerdo da copa)
	const galhoEsq = criarTuboFechado(
		[
			[h(0.028), h(0.195), h(0.0)],
			[-h(0.022), h(0.285), h(0.022)],
			[-h(0.072), h(0.365), h(0.036)],
		],
		[h(0.018), h(0.014), h(0.01)],
		6,
	);
	partes.push(
		corId
			? pintarConstante(galhoEsq, CORES_ID.miniMundo)
			: pintarPorOrientacao(galhoEsq, [terraMedio, terraEscuro, terraEscuro]),
	);

	// Galho bifurcado direito/alto (sustenta o bloco central-superior da copa)
	const galhoDir = criarTuboFechado(
		[
			[h(0.052), h(0.275), -h(0.006)],
			[h(0.095), h(0.355), -h(0.014)],
			[h(0.135), h(0.415), -h(0.012)],
		],
		[h(0.016), h(0.013), h(0.009)],
		6,
	);
	partes.push(
		corId
			? pintarConstante(galhoDir, CORES_ID.miniMundo)
			: pintarPorOrientacao(galhoDir, [terraMedio, terraEscuro, terraEscuro]),
	);

	// Galho secundário traseiro (sustenta o 3º bloco de copa atrás)
	const galhoFundo = criarTuboFechado(
		[
			[h(0.036), h(0.225), -h(0.008)],
			[h(0.018), h(0.31), -h(0.052)],
			[h(0.004), h(0.385), -h(0.09)],
		],
		[h(0.015), h(0.011), h(0.008)],
		5,
	);
	partes.push(
		corId
			? pintarConstante(galhoFundo, CORES_ID.miniMundo)
			: pintarPorOrientacao(galhoFundo, [terraMedio, terraEscuro, terraEscuro]),
	);

	// 2) 3 blocos largos de copa em guarda-chuva (umbeliforme, achatados por baixo, amplos no topo)
	// Bloco A (principal superior, direita-centro, chegando perto de 58% H)
	const copaA = criarAntiprismaOrganico({
		semente: 'tracefarm/ipe/copa-a',
		lados: 8,
		aneis: [
			{ y: 0, rx: h(0.088), rz: h(0.075), jitterRaio: 0.06 },
			{ y: h(0.048), rx: h(0.168), rz: h(0.138), jitterRaio: 0.08, jitterY: h(0.008), offsetAngulo: 0.25 },
			{ y: h(0.118), rx: h(0.142), rz: h(0.116), inclinacaoX: 0.08, jitterRaio: 0.07, jitterY: h(0.007) },
			{ y: h(0.158), rx: h(0.068), rz: h(0.056), inclinacaoX: 0.06, jitterRaio: 0.05, offsetAngulo: 0.35 },
		],
	});
	transformarGeometria(copaA, { pos: [h(0.092), h(0.415), -h(0.008)] });
	partes.push(
		corId
			? pintarConstante(copaA, CORES_ID.miniMundo)
			: pintarPorOrientacao(copaA, [olivaClaro, olivaMedio, olivaEscuro]),
	);

	// Bloco B (guarda-chuva esquerdo, um pouco mais baixo, criando silhueta assimétrica)
	const copaB = criarAntiprismaOrganico({
		semente: 'tracefarm/ipe/copa-b',
		lados: 7,
		aneis: [
			{ y: 0, rx: h(0.068), rz: h(0.06), jitterRaio: 0.06 },
			{ y: h(0.042), rx: h(0.128), rz: h(0.106), jitterRaio: 0.08, jitterY: h(0.006), offsetAngulo: 0.3 },
			{ y: h(0.098), rx: h(0.105), rz: h(0.088), inclinacaoX: -0.07, jitterRaio: 0.06, jitterY: h(0.005) },
			{ y: h(0.128), rx: h(0.048), rz: h(0.042), jitterRaio: 0.04, offsetAngulo: 0.15 },
		],
	});
	transformarGeometria(copaB, { pos: [-h(0.052), h(0.352), h(0.036)] });
	partes.push(
		corId
			? pintarConstante(copaB, CORES_ID.miniMundo)
			: pintarPorOrientacao(copaB, [olivaClaro, olivaMedio, olivaEscuro]),
	);

	// Bloco C (massa traseira, completando profundidade em 3/4 e topo)
	const copaC = criarAntiprismaOrganico({
		semente: 'tracefarm/ipe/copa-c',
		lados: 7,
		aneis: [
			{ y: 0, rx: h(0.062), rz: h(0.056), jitterRaio: 0.05 },
			{ y: h(0.038), rx: h(0.114), rz: h(0.098), jitterRaio: 0.07, jitterY: h(0.006), offsetAngulo: 0.4 },
			{ y: h(0.092), rx: h(0.09), rz: h(0.076), jitterRaio: 0.06 },
			{ y: h(0.12), rx: h(0.042), rz: h(0.036), jitterRaio: 0.04 },
		],
	});
	transformarGeometria(copaC, { pos: [h(0.005), h(0.376), -h(0.088)] });
	partes.push(
		corId
			? pintarConstante(copaC, CORES_ID.miniMundo)
			: pintarPorOrientacao(copaC, [olivaMedio, olivaEscuro, olivaEscuro]),
	);

	// 3) Cachos de floração amarela do ipê (#FFE100) distribuídos nas coroas iluminadas
	// das 3 massas em guarda-chuva: leitura imediata de Ipê-amarelo brasileiro mantendo oliva dominante
	// e calibrando o total de #FFE100 na faixa de 5–8% dos pixels do Mini-mundo.
	const cachos: {
		pos: [number, number, number];
		rx: number;
		ry: number;
		rz: number;
		acento: boolean;
		semente: string;
	}[] = [
		// Coroa frontal-superior da copa principal A
		{ pos: [h(0.14), h(0.472), h(0.085)], rx: h(0.095), ry: h(0.076), rz: h(0.072), acento: true, semente: 'f1' },
		{ pos: [h(0.048), h(0.514), h(0.068)], rx: h(0.092), ry: h(0.066), rz: h(0.068), acento: true, semente: 'f2' },
		{ pos: [h(0.208), h(0.448), h(0.032)], rx: h(0.074), ry: h(0.064), rz: h(0.06), acento: true, semente: 'f3' },
		// Coroa frontal-esquerda da copa B
		{ pos: [-h(0.098), h(0.402), h(0.095)], rx: h(0.088), ry: h(0.068), rz: h(0.068), acento: true, semente: 'f4' },
		{ pos: [-h(0.008), h(0.42), h(0.094)], rx: h(0.076), ry: h(0.058), rz: h(0.062), acento: true, semente: 'f5' },
		// Coroa traseira/topo da copa C (equilibra em 3/4 e topo)
		{ pos: [-h(0.012), h(0.456), -h(0.058)], rx: h(0.078), ry: h(0.056), rz: h(0.066), acento: true, semente: 'f6' },
		{ pos: [h(0.118), h(0.51), -h(0.048)], rx: h(0.072), ry: h(0.054), rz: h(0.06), acento: true, semente: 'f7' },
		{ pos: [h(0.115), h(0.432), h(0.105)], rx: h(0.062), ry: h(0.048), rz: h(0.052), acento: true, semente: 'f8' },
	];

	for (const fl of cachos) {
		const geoFl = criarAntiprismaOrganico({
			semente: `tracefarm/ipe/${fl.semente}`,
			lados: 6,
			aneis: [
				{ y: 0, rx: fl.rx * 0.62, rz: fl.rz * 0.62, jitterRaio: 0.08 },
				{ y: fl.ry * 0.52, rx: fl.rx, rz: fl.rz, jitterRaio: 0.1, offsetAngulo: 0.42 },
				{ y: fl.ry, rx: fl.rx * 0.48, rz: fl.rz * 0.48, jitterRaio: 0.08 },
			],
		});
		transformarGeometria(geoFl, { pos: fl.pos });
		const hex = corId
			? fl.acento
				? CORES_ID.acento
				: CORES_ID.miniMundo
			: fl.acento
				? PALETA_V0.acento
				: melClaro;
		partes.push(pintarConstante(geoFl, hex));
	}

	const geoUnida = mesclarGeometrias(partes);

	// Normalização exata para a tabela: base em y = 0 e altura total exata = 58% H, largura copa = 44% H
	geoUnida.computeBoundingBox();
	const box = geoUnida.boundingBox!;
	const altAtual = box.max.y - box.min.y;
	const largAtual = box.max.x - box.min.x;
	const escalaY = ARVORE.alturaTotal / altAtual;
	const escalaX = ARVORE.larguraCopa / largAtual;
	// Mantém base do tronco centrada no eixo Y (sem deslocar X do pé do tronco em 0)
	transformarGeometria(geoUnida, {
		pos: [0, -box.min.y * escalaY, 0],
		escala: [escalaX, escalaY, escalaX],
	});

	const mat = criarMaterialNatureza({
		modoCor: opcoes.modoCor,
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geoUnida, mat);
	mesh.name = 'arvore-ipe';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}
