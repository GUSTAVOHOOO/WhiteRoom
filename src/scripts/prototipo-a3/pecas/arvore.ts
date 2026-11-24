import * as THREE from 'three';
import { ARVORE, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import {
	DIRECAO_SOL,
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
 * Pinta a copa do ipê-amarelo diretamente NAS FACES da própria copa (sem objetos/almofadas colados!):
 * - Faces do topo/alto iluminadas recebem floração em degraus de mel (#eecb4e / #dca833)
 *   com poucas faces de pico solar em #FFE100 (mantendo oliva dominante e #FFE100 no orçamento)
 * - Faces intermediárias e inferiores ficam em folhagem-oliva (#bcbe63 / #8fa255 / #658649).
 * Totalmente determinístico (baseado na altura local e normal da face).
 */
function pintarCopaIpePorFaces(
	geoInput: THREE.BufferGeometry,
	opcoes: {
		corId: boolean;
		limiarFlorY: number;
		limiarAcentoY: number;
		direcaoLuz?: THREE.Vector3;
	},
): THREE.BufferGeometry {
	const geo = geoInput.index ? geoInput.toNonIndexed() : geoInput.clone();
	geo.deleteAttribute('uv');
	geo.computeVertexNormals();
	const pos = geo.attributes.position;
	const cores = new Float32Array(pos.count * 3);

	const [olivaClaro, olivaMedio, olivaEscuro] = PALETA_V0.folhagemOliva;
	const [melClaro, melMedio] = PALETA_V0.melMadeira;
	const dirLuz = opcoes.direcaoLuz ?? DIRECAO_SOL;

	const cAcento = new THREE.Color(opcoes.corId ? CORES_ID.acento : PALETA_V0.acento);
	const cMelClaro = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : melClaro);
	const cMelMedio = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : melMedio);
	const cOlivaC = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : olivaClaro);
	const cOlivaM = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : olivaMedio);
	const cOlivaE = new THREE.Color(opcoes.corId ? CORES_ID.miniMundo : olivaEscuro);

	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const normal = new THREE.Vector3();

	const totalTri = Math.floor(pos.count / 3);
	for (let t = 0; t < totalTri; t++) {
		const i0 = t * 3;
		v0.fromBufferAttribute(pos, i0);
		v1.fromBufferAttribute(pos, i0 + 1);
		v2.fromBufferAttribute(pos, i0 + 2);
		e1.subVectors(v1, v0);
		e2.subVectors(v2, v0);
		normal.crossVectors(e1, e2).normalize();

		const cy = (v0.y + v1.y + v2.y) / 3;
		const dotSol = normal.dot(dirLuz);
		const pesoLuz = dotSol * 0.68 + normal.y * 0.32;

		let cor: THREE.Color;
		// Faces do topo da copa voltadas para cima e para a luz recebem o amarelo do ipê
		if (cy >= opcoes.limiarAcentoY && normal.y > 0.32 && dotSol > 0.36) {
			cor = cAcento;
		} else if (cy >= opcoes.limiarFlorY && normal.y > 0.18 && pesoLuz > 0.38) {
			cor = dotSol > 0.52 ? cMelClaro : cMelMedio;
		} else if (pesoLuz >= 0.42) {
			cor = cOlivaC;
		} else if (pesoLuz >= -0.04) {
			cor = cOlivaM;
		} else {
			cor = cOlivaE;
		}

		for (let k = 0; k < 3; k++) {
			const off = (i0 + k) * 3;
			cores[off] = cor.r;
			cores[off + 1] = cor.g;
			cores[off + 2] = cor.b;
		}
	}

	geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));
	return geo;
}

/**
 * Ipê-amarelo brasileiro (R02 — Embrapa Florestas, Item 4 da rodada 2):
 * - Tronco grosso na base (raízes firmes), curvo e inclinado para dentro (+X)
 * - Bifurcação baixa e orgânica em 3 ramos curvos grossos (nunca poste com galhos retos!)
 * - 3 massas grandes facetadas em guarda-chuva (umbeliforme)
 * - Floração amarela pintada NAS FACES do alto da copa (#eecb4e / #dca833 + poucas faces #FFE100),
 *   sem objetos/almofadas colados!
 * Altura exata = 58% H; largura copa = 44% H; base do tronco em y = 0.
 */
export function criarArvore(opcoes: OpcoesArvore): THREE.Object3D {
	const partes: THREE.BufferGeometry[] = [];
	const [, terraMedio, terraEscuro] = PALETA_V0.terraCorte;
	const corId = opcoes.modoCor === 'id';

	// 1) Tronco curvo grosso na base inclinando-se organicamente para dentro (+X)
	const troncoMain = criarTuboFechado(
		[
			[-h(0.015), 0, h(0.008)],
			[-h(0.002), h(0.075), h(0.006)],
			[h(0.025), h(0.16), 0],
			[h(0.068), h(0.245), -h(0.008)],
			[h(0.108), h(0.335), -h(0.012)],
			[h(0.132), h(0.405), -h(0.006)],
		],
		[h(0.048), h(0.036), h(0.029), h(0.023), h(0.018), h(0.013)],
		6,
	);
	partes.push(
		corId
			? pintarConstante(troncoMain, CORES_ID.miniMundo)
			: pintarPorOrientacao(troncoMain, [terraMedio, terraEscuro, terraEscuro]),
	);

	// Bifurcação baixa esquerda (nasce em y = 14,5% H, curva-se para a massa guarda-chuva esquerda!)
	const galhoEsq = criarTuboFechado(
		[
			[h(0.02), h(0.145), h(0.002)],
			[-h(0.016), h(0.22), h(0.024)],
			[-h(0.058), h(0.295), h(0.044)],
			[-h(0.088), h(0.355), h(0.05)],
		],
		[h(0.025), h(0.02), h(0.015), h(0.011)],
		6,
	);
	partes.push(
		corId
			? pintarConstante(galhoEsq, CORES_ID.miniMundo)
			: pintarPorOrientacao(galhoEsq, [terraMedio, terraEscuro, terraEscuro]),
	);

	// Bifurcação média para o fundo-centro (sustenta a 3ª massa de copa dando volume em 3/4 e topo)
	const galhoFundo = criarTuboFechado(
		[
			[h(0.046), h(0.205), -h(0.004)],
			[h(0.032), h(0.285), -h(0.044)],
			[h(0.012), h(0.365), -h(0.085)],
		],
		[h(0.02), h(0.015), h(0.01)],
		5,
	);
	partes.push(
		corId
			? pintarConstante(galhoFundo, CORES_ID.miniMundo)
			: pintarPorOrientacao(galhoFundo, [terraMedio, terraEscuro, terraEscuro]),
	);

	// Ramo secundário curto saindo do tronco alto para a borda direita da copa principal
	const ramoDir = criarTuboFechado(
		[
			[h(0.086), h(0.285), -h(0.008)],
			[h(0.14), h(0.355), h(0.012)],
			[h(0.185), h(0.41), h(0.02)],
		],
		[h(0.016), h(0.013), h(0.009)],
		5,
	);
	partes.push(
		corId
			? pintarConstante(ramoDir, CORES_ID.miniMundo)
			: pintarPorOrientacao(ramoDir, [terraMedio, terraEscuro, terraEscuro]),
	);

	// 2) 3 MASSAS GRANDES FACETADAS EM GUARDA-CHUVA (sem objetos colados — amarelo nas próprias faces!)
	// Massa A: grande guarda-chuva superior principal (dominante, direita-centro)
	const copaA = criarAntiprismaOrganico({
		semente: 'tracefarm/ipe-r2/copa-a',
		lados: 8,
		aneis: [
			{ y: 0, rx: h(0.095), rz: h(0.084), jitterRaio: 0.06 },
			{ y: h(0.044), rx: h(0.188), rz: h(0.156), jitterRaio: 0.09, jitterY: h(0.008), offsetAngulo: 0.35 },
			{ y: h(0.118), rx: h(0.162), rz: h(0.132), inclinacaoX: 0.07, jitterRaio: 0.08, jitterY: h(0.008) },
			{ y: h(0.168), rx: h(0.078), rz: h(0.064), inclinacaoX: 0.05, jitterRaio: 0.06, offsetAngulo: 0.28 },
		],
	});
	transformarGeometria(copaA, { pos: [h(0.105), h(0.398), h(0.005)] });
	partes.push(
		pintarCopaIpePorFaces(copaA, {
			corId,
			limiarFlorY: h(0.505),
			limiarAcentoY: h(0.538),
		}),
	);

	// Massa B: grande guarda-chuva esquerdo mais baixo (forma a silhueta dupla escultural!)
	const copaB = criarAntiprismaOrganico({
		semente: 'tracefarm/ipe-r2/copa-b',
		lados: 7,
		aneis: [
			{ y: 0, rx: h(0.076), rz: h(0.068), jitterRaio: 0.06 },
			{ y: h(0.042), rx: h(0.148), rz: h(0.124), jitterRaio: 0.09, jitterY: h(0.007), offsetAngulo: 0.4 },
			{ y: h(0.102), rx: h(0.122), rz: h(0.102), inclinacaoX: -0.07, jitterRaio: 0.07, jitterY: h(0.006) },
			{ y: h(0.14), rx: h(0.058), rz: h(0.048), jitterRaio: 0.05, offsetAngulo: 0.2 },
		],
	});
	transformarGeometria(copaB, { pos: [-h(0.072), h(0.335), h(0.048)] });
	partes.push(
		pintarCopaIpePorFaces(copaB, {
			corId,
			limiarFlorY: h(0.422),
			limiarAcentoY: h(0.45),
		}),
	);

	// Massa C: massa traseira-alta fechando a profundidade da copa
	const copaC = criarAntiprismaOrganico({
		semente: 'tracefarm/ipe-r2/copa-c',
		lados: 7,
		aneis: [
			{ y: 0, rx: h(0.068), rz: h(0.062), jitterRaio: 0.06 },
			{ y: h(0.04), rx: h(0.132), rz: h(0.112), jitterRaio: 0.08, jitterY: h(0.007), offsetAngulo: 0.32 },
			{ y: h(0.096), rx: h(0.106), rz: h(0.09), jitterRaio: 0.07 },
			{ y: h(0.132), rx: h(0.048), rz: h(0.042), jitterRaio: 0.05 },
		],
	});
	transformarGeometria(copaC, { pos: [h(0.012), h(0.365), -h(0.088)] });
	partes.push(
		pintarCopaIpePorFaces(copaC, {
			corId,
			limiarFlorY: h(0.458),
			limiarAcentoY: h(0.485),
		}),
	);

	const geoUnida = mesclarGeometrias(partes);

	// Normalização exata para a tabela: base em y = 0, altura = 58% H, largura copa = 44% H
	geoUnida.computeBoundingBox();
	const box = geoUnida.boundingBox!;
	const altAtual = box.max.y - box.min.y;
	const largAtual = box.max.x - box.min.x;
	const escalaY = ARVORE.alturaTotal / altAtual;
	const escalaX = ARVORE.larguraCopa / largAtual;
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

/**
 * Segunda árvore pequena (altura = 26,5% H <= 28% H) atrás da Casa do Mel,
 * fechando a composição à direita com copa quente em degraus de mel/oliva (sem pinheiro!).
 */
export function criarArvoreSecundaria(opcoes: OpcoesArvore): THREE.Object3D {
	const partes: THREE.BufferGeometry[] = [];
	const [olivaClaro, olivaMedio, olivaEscuro] = PALETA_V0.folhagemOliva;
	const [melClaro, melMedio, melEscuro] = PALETA_V0.melMadeira;
	const [, terraMedio, terraEscuro] = PALETA_V0.terraCorte;
	const corId = opcoes.modoCor === 'id';

	// Tronco curvo fino bifurcado
	const tronco = criarTuboFechado(
		[
			[0, 0, 0],
			[-h(0.008), h(0.065), 0],
			[-h(0.018), h(0.135), h(0.004)],
			[-h(0.025), h(0.185), h(0.005)],
		],
		[h(0.02), h(0.016), h(0.012), h(0.009)],
		5,
	);
	partes.push(
		corId
			? pintarConstante(tronco, CORES_ID.miniMundo)
			: pintarPorOrientacao(tronco, [terraMedio, terraEscuro, terraEscuro]),
	);

	const galho = criarTuboFechado(
		[
			[-h(0.012), h(0.115), 0],
			[h(0.018), h(0.165), -h(0.008)],
			[h(0.042), h(0.195), -h(0.012)],
		],
		[h(0.012), h(0.009), h(0.007)],
		5,
	);
	partes.push(
		corId
			? pintarConstante(galho, CORES_ID.miniMundo)
			: pintarPorOrientacao(galho, [terraMedio, terraEscuro, terraEscuro]),
	);

	// 2 massas de copa arredondadas-facetadas em tom mel/oliva quente (fecha a direita como na ref 04!)
	const copa1 = criarAntiprismaOrganico({
		semente: 'tracefarm/arvore-sec/copa-1',
		lados: 7,
		aneis: [
			{ y: 0, rx: h(0.048), rz: h(0.042), jitterRaio: 0.06 },
			{ y: h(0.032), rx: h(0.088), rz: h(0.072), jitterRaio: 0.08, offsetAngulo: 0.35 },
			{ y: h(0.075), rx: h(0.07), rz: h(0.058), jitterRaio: 0.07 },
			{ y: h(0.098), rx: h(0.032), rz: h(0.028), jitterRaio: 0.05 },
		],
	});
	transformarGeometria(copa1, { pos: [-h(0.026), h(0.168), h(0.006)] });
	partes.push(
		corId
			? pintarConstante(copa1, CORES_ID.miniMundo)
			: pintarPorOrientacao(copa1, [melClaro, melMedio, melEscuro]),
	);

	const copa2 = criarAntiprismaOrganico({
		semente: 'tracefarm/arvore-sec/copa-2',
		lados: 6,
		aneis: [
			{ y: 0, rx: h(0.036), rz: h(0.032), jitterRaio: 0.06 },
			{ y: h(0.026), rx: h(0.064), rz: h(0.054), jitterRaio: 0.08, offsetAngulo: 0.45 },
			{ y: h(0.058), rx: h(0.048), rz: h(0.042), jitterRaio: 0.07 },
			{ y: h(0.076), rx: h(0.022), rz: h(0.02), jitterRaio: 0.05 },
		],
	});
	transformarGeometria(copa2, { pos: [h(0.046), h(0.162), -h(0.012)] });
	partes.push(
		corId
			? pintarConstante(copa2, CORES_ID.miniMundo)
			: pintarPorOrientacao(copa2, [olivaClaro, olivaMedio, olivaEscuro]),
	);

	const geoUnida = mesclarGeometrias(partes);
	geoUnida.computeBoundingBox();
	const box = geoUnida.boundingBox!;
	const escalaY = ARVORE.secundariaAltura / (box.max.y - box.min.y);
	const escalaX = ARVORE.secundariaLarguraCopa / (box.max.x - box.min.x);
	transformarGeometria(geoUnida, {
		pos: [0, -box.min.y * escalaY, 0],
		escala: [escalaX, escalaY, escalaX],
	});

	const mat = criarMaterialNatureza({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geoUnida, mat);
	mesh.name = 'arvore-secundaria';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}
