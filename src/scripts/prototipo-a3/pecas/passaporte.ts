import * as THREE from 'three';
import { CHANFRO_FABRICADO, PASSAPORTE, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialFabricado, type ModoCor } from '../paleta';
import {
	criarCaixaChanfrada,
	mesclarGeometrias,
	pintarConstante,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesPassaporte {
	modoCor: ModoCor;
}

/**
 * Extruda um THREE.Shape (com ou sem furo) em sólido fechado manifold sem chanfro,
 * garantindo anéis contínuos (hexágono, selo botânico) e contornos orgânicos de folha.
 */
function criarExtrusaoPlana(
	shape: THREE.Shape,
	profundidade: number,
	corHex: string,
	curveSegments = 12,
): THREE.BufferGeometry {
	const geo = new THREE.ExtrudeGeometry(shape, {
		depth: profundidade,
		bevelEnabled: false,
		curveSegments,
		steps: 1,
	});
	return pintarConstante(geo, corHex);
}

/**
 * Constrói um hexágono vazado contínuo (um único Shape com furo).
 */
function criarShapeHexagonoVazado(rExt: number, rInt: number): THREE.Shape {
	const shape = new THREE.Shape();
	for (let i = 0; i < 6; i++) {
		const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
		const x = Math.cos(ang) * rExt;
		const y = Math.sin(ang) * rExt;
		if (i === 0) shape.moveTo(x, y);
		else shape.lineTo(x, y);
	}
	shape.closePath();

	// Furo em sentido horário (CW)
	const furo = new THREE.Path();
	for (let i = 5; i >= 0; i--) {
		const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
		const x = Math.cos(ang) * rInt;
		const y = Math.sin(ang) * rInt;
		if (i === 5) furo.moveTo(x, y);
		else furo.lineTo(x, y);
	}
	furo.closePath();
	shape.holes.push(furo);
	return shape;
}

/**
 * Constrói um anel circular perfeitamente contínuo (um único Shape com furo).
 */
function criarShapeAnelCircular(rExt: number, rInt: number): THREE.Shape {
	const shape = new THREE.Shape();
	shape.absarc(0, 0, rExt, 0, Math.PI * 2, false);
	const furo = new THREE.Path();
	furo.absarc(0, 0, rInt, 0, Math.PI * 2, true);
	shape.holes.push(furo);
	return shape;
}

/**
 * Constrói uma folha botânica simples com contorno real de folha (ponta dupla em amêndoa via curvas quadráticas).
 */
function criarShapeFolha(comprimento: number, largura: number): THREE.Shape {
	const s = new THREE.Shape();
	s.moveTo(0, 0);
	s.quadraticCurveTo(largura * 0.65, comprimento * 0.42, 0, comprimento);
	s.quadraticCurveTo(-largura * 0.65, comprimento * 0.42, 0, 0);
	s.closePath();
	return s;
}

/**
 * Passaporte de origem — Objeto-símbolo da TraceFarm (R05 Munari + R06 Neue + Item 6 da rodada 2):
 * - Dimensões canônicas do livro: altura 34% H × largura 24% H × espessura fechada 4,5% H
 * - Capa frontal aberta em 12° em torno da dobra da lombada, quebrando o retângulo e revelando o miolo creme!
 * - Folha interna #FFE100 como lâmina FINA (0,22% H) escapando delicadamente do miolo (nunca segunda capa amarela!)
 * - Assinatura vetorial da capa em planos chapados de até 0,2% H (0,18% H), com hexágono e anel do selo
 *   contínuos (Shape com furo) e folhas botânicas com contorno real de folha (sem abelha!).
 */
export function criarPassaporte(opcoes: OpcoesPassaporte): THREE.Object3D {
	const [mataClaro, mataMedio, mataEscuro] = PALETA_V0.passaporteMata;
	const [pedraClaro] = PALETA_V0.pedraAbrigo;

	const idMode = opcoes.modoCor === 'id';
	const corBase = (hex: string): string => (idMode ? CORES_ID.passaporte : hex);
	const corAcento = (): string => (idMode ? CORES_ID.acento : PALETA_V0.acento);

	const partesFixas: THREE.BufferGeometry[] = [];
	const folga = h(0.0004);

	const H_LIVRO = PASSAPORTE.altura; // 0,34 H
	const W_LIVRO = PASSAPORTE.largura; // 0,24 H
	const T_FECHADO = PASSAPORTE.espessura; // 0,045 H

	const espCapa = h(0.0068);
	const wLombada = h(0.022);
	const wPainel = W_LIVRO - wLombada - folga;
	const xDobradica = -W_LIVRO * 0.5 + wLombada; // eixo da dobra da capa frontal
	const xPainel = xDobradica + folga + wPainel * 0.5;
	const zTras = -(T_FECHADO - espCapa) * 0.5;
	const zFrenteFechada = (T_FECHADO - espCapa) * 0.5;
	const cCapa = CHANFRO_FABRICADO * 0.45;

	// 1) Lombada vincada à esquerda (-X)
	const lombada = pintarConstante(
		criarCaixaChanfrada(wLombada, H_LIVRO, T_FECHADO, h(0.0042)),
		corBase(mataEscuro),
	);
	transformarGeometria(lombada, { pos: [-W_LIVRO * 0.5 + wLombada * 0.5, 0, 0] });
	partesFixas.push(lombada);

	// 2) Contracapa fechada (#0b3c2d)
	const contraCapa = pintarConstante(
		criarCaixaChanfrada(wPainel, H_LIVRO, espCapa, cCapa),
		corBase(mataEscuro),
	);
	transformarGeometria(contraCapa, { pos: [xPainel, 0, zTras] });
	partesFixas.push(contraCapa);

	// 3) Miolo de páginas cor de creme visível dentro da abertura (2 blocos sutis de cadernos creme!)
	const tMioloTotal = T_FECHADO - espCapa * 2 - folga * 2;
	const wMiolo = wPainel - h(0.01);
	const hMiolo = H_LIVRO - h(0.014);

	const mioloBase = pintarConstante(
		criarCaixaChanfrada(wMiolo, hMiolo, tMioloTotal * 0.62, h(0.0014)),
		corBase(pedraClaro),
	);
	transformarGeometria(mioloBase, {
		pos: [xDobradica + folga + wMiolo * 0.5, 0, zTras + espCapa * 0.5 + folga + tMioloTotal * 0.31],
	});
	partesFixas.push(mioloBase);

	// Caderno superior creme acompanhando sutilmente a abertura (3,5°)
	const mioloSup = pintarConstante(
		criarCaixaChanfrada(wMiolo - h(0.002), hMiolo - h(0.002), tMioloTotal * 0.28, h(0.0012)),
		corBase(PALETA_V0.luz),
	);
	transformarGeometria(mioloSup, {
		pos: [wMiolo * 0.5, 0, 0],
	});
	transformarGeometria(mioloSup, {
		rot: [0, -(3.5 * Math.PI) / 180, 0],
		pos: [xDobradica + folga * 2, 0, zFrenteFechada - espCapa * 0.5 - tMioloTotal * 0.2],
	});
	partesFixas.push(mioloSup);

	// 4) Folha interna #FFE100 como LÂMINA FINA (0,22% H) que escapa levemente no meio da abertura!
	const espFolhaFina = h(0.0022);
	const folhaAmarela = pintarConstante(
		criarCaixaChanfrada(wMiolo + h(0.012), hMiolo + h(0.008), espFolhaFina, h(0.0005)),
		corAcento(),
	);
	// Pivota na dobradiça a ~6,5° (meio da abertura de 12° da capa!)
	transformarGeometria(folhaAmarela, {
		pos: [(wMiolo + h(0.012)) * 0.5, h(0.004), 0],
	});
	transformarGeometria(folhaAmarela, {
		rot: [0, -(6.8 * Math.PI) / 180, 0],
		pos: [xDobradica + folga * 2, 0, zFrenteFechada - espCapa * 0.5 - h(0.0015)],
	});
	partesFixas.push(folhaAmarela);

	// === CONJUNTO DA CAPA FRONTAL ABERTA EM 12° (no referencial local da dobradiça x = 0) ===
	const partesCapa: THREE.BufferGeometry[] = [];
	const espGrafico = h(0.0018); // <= 0,2% H (planos chapados finos, nunca barras grossas!)
	const zFaceCapa = espCapa * 0.5 + h(0.0003);

	// Capa frontal verde-mata (#27553b)
	const capaFrente = pintarConstante(
		criarCaixaChanfrada(wPainel, H_LIVRO, espCapa, cCapa),
		corBase(mataMedio),
	);
	transformarGeometria(capaFrente, { pos: [wPainel * 0.5, 0, 0] });
	partesCapa.push(capaFrente);

	const xEsq = h(0.022); // margem esquerda a partir da dobradiça

	// 5) Marca superior minimalista (planos chapados <= 0,2% H)
	const iconeDoc = pintarConstante(
		criarCaixaChanfrada(h(0.018), h(0.023), espGrafico, h(0.0003)),
		corBase(PALETA_V0.luz),
	);
	transformarGeometria(iconeDoc, { pos: [xEsq + h(0.009), H_LIVRO * 0.365, zFaceCapa + espGrafico * 0.5] });
	partesCapa.push(iconeDoc);

	const barraMarca = pintarConstante(
		criarCaixaChanfrada(h(0.056), h(0.009), espGrafico, h(0.0003)),
		corBase(PALETA_V0.luz),
	);
	transformarGeometria(barraMarca, { pos: [xEsq + h(0.052), H_LIVRO * 0.352, zFaceCapa + espGrafico * 0.5] });
	partesCapa.push(barraMarca);

	// 6) Linha horizontal amarela (#FFE100)
	const linhaAmarela = pintarConstante(
		criarCaixaChanfrada(h(0.036), h(0.0055), espGrafico, h(0.0003)),
		corAcento(),
	);
	transformarGeometria(linhaAmarela, { pos: [xEsq + h(0.018), H_LIVRO * 0.268, zFaceCapa + espGrafico * 0.5] });
	partesCapa.push(linhaAmarela);

	// 7) Título em DUAS faixas cor de creme chapadas (#FFF4D2 — sem texto ainda)
	const faixaTit1 = pintarConstante(
		criarCaixaChanfrada(h(0.132), h(0.02), espGrafico, h(0.0003)),
		corBase(PALETA_V0.luz),
	);
	transformarGeometria(faixaTit1, { pos: [xEsq + h(0.066), H_LIVRO * 0.165, zFaceCapa + espGrafico * 0.5] });
	partesCapa.push(faixaTit1);

	const faixaTit2 = pintarConstante(
		criarCaixaChanfrada(h(0.104), h(0.02), espGrafico, h(0.0003)),
		corBase(PALETA_V0.luz),
	);
	transformarGeometria(faixaTit2, { pos: [xEsq + h(0.052), H_LIVRO * 0.078, zFaceCapa + espGrafico * 0.5] });
	partesCapa.push(faixaTit2);

	// 8) Subtítulo em duas faixas finas amarelas (#FFE100)
	const sub1 = pintarConstante(
		criarCaixaChanfrada(h(0.088), h(0.0075), espGrafico, h(0.0003)),
		corAcento(),
	);
	transformarGeometria(sub1, { pos: [xEsq + h(0.044), -H_LIVRO * 0.02, zFaceCapa + espGrafico * 0.5] });
	partesCapa.push(sub1);

	const sub2 = pintarConstante(
		criarCaixaChanfrada(h(0.064), h(0.0075), espGrafico, h(0.0003)),
		corAcento(),
	);
	transformarGeometria(sub2, { pos: [xEsq + h(0.032), -H_LIVRO * 0.072, zFaceCapa + espGrafico * 0.5] });
	partesCapa.push(sub2);

	// 9) Hexágono vazado CONTÍNUO (#FFE100) via Shape com furo (zero emendas, sem abelha!)
	const hexShape = criarShapeHexagonoVazado(h(0.024), h(0.0185));
	const geoHex = criarExtrusaoPlana(hexShape, espGrafico, corAcento(), 1);
	transformarGeometria(geoHex, { pos: [xEsq + h(0.022), -H_LIVRO * 0.34, zFaceCapa] });
	partesCapa.push(geoHex);

	// 10) Selo botânico circular CONTÍNUO (#466f49) via Shape com furo + folhas com contorno de folha!
	const seloCx = wPainel - h(0.058);
	const seloCy = -H_LIVRO * 0.285;
	const anelShape = criarShapeAnelCircular(h(0.045), h(0.0405));
	const geoAnel = criarExtrusaoPlana(anelShape, espGrafico * 0.9, corBase(mataClaro), 24);
	transformarGeometria(geoAnel, { pos: [seloCx, seloCy, zFaceCapa] });
	partesCapa.push(geoAnel);

	// Haste central fina + 4 folhas orgânicas (contorno de folha via quadraticCurveTo!)
	const caule = pintarConstante(
		criarCaixaChanfrada(h(0.0038), h(0.042), espGrafico * 0.9, h(0.0003)),
		corBase(mataClaro),
	);
	transformarGeometria(caule, { pos: [seloCx, seloCy - h(0.011), zFaceCapa + espGrafico * 0.45] });
	partesCapa.push(caule);

	const folhasSpec: { dx: number; dy: number; rotZ: number; comp: number; larg: number; dz: number }[] = [
		{ dx: -h(0.003), dy: -h(0.018), rotZ: 0.78, comp: h(0.032), larg: h(0.016), dz: 0 },
		{ dx: h(0.003), dy: -h(0.018), rotZ: -0.78, comp: h(0.032), larg: h(0.016), dz: h(0.0002) },
		{ dx: -h(0.0025), dy: h(0.004), rotZ: 0.52, comp: h(0.028), larg: h(0.014), dz: h(0.0004) },
		{ dx: h(0.0025), dy: h(0.004), rotZ: -0.52, comp: h(0.028), larg: h(0.014), dz: h(0.0006) },
	];
	for (const f of folhasSpec) {
		const geoFolha = criarExtrusaoPlana(
			criarShapeFolha(f.comp, f.larg),
			espGrafico * 0.85,
			corBase(mataClaro),
			8,
		);
		transformarGeometria(geoFolha, {
			pos: [seloCx + f.dx, seloCy + f.dy, zFaceCapa + f.dz],
			rot: [0, 0, f.rotZ],
		});
		partesCapa.push(geoFolha);
	}

	// Mescla e gira o conjunto da capa frontal em -12° em torno do eixo da dobra (abre para +Z!)
	const geoCapaAberta = mesclarGeometrias(partesCapa);
	transformarGeometria(geoCapaAberta, {
		rot: [0, -PASSAPORTE.aberturaCapaRad, 0],
		pos: [xDobradica + folga, 0, zFrenteFechada],
	});

	const geoUnida = mesclarGeometrias([...partesFixas, geoCapaAberta]);

	// Mantém altura exata = 34% H e largura exata = 24% H sem achatar a abertura de 12° em Z!
	geoUnida.computeBoundingBox();
	const box = geoUnida.boundingBox!;
	const sx = PASSAPORTE.largura / (box.max.x - box.min.x);
	const sy = PASSAPORTE.altura / (box.max.y - box.min.y);
	const cx = (box.min.x + box.max.x) * 0.5;
	const cy = (box.min.y + box.max.y) * 0.5;
	const cz = (box.min.z + box.max.z) * 0.5;
	transformarGeometria(geoUnida, {
		pos: [-cx * sx, -cy * sy, -cz],
		escala: [sx, sy, 1],
	});

	const mat = criarMaterialFabricado({
		modoCor: opcoes.modoCor,
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geoUnida, mat);
	mesh.name = 'passaporte';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	// Guarda espessura fechada canônica da lombada/chassi (4,5% H) para consulta de tabela
	mesh.userData.espessuraFechada = T_FECHADO;
	return mesh;
}
