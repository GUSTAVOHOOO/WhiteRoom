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
 * Passaporte de origem — Objeto-símbolo da TraceFarm (R05 Munari + R06 Neue + capa original).
 * Dimensões canônicas locais exatas: altura 34,0% H × largura 24,0% H × espessura 4,5% H.
 * Construído como livro físico real (lombada vincada + capa frontal + contracapa + miolo creme recuado
 * + folha interna #FFE100 aparecendo nas bordas + assinatura vetorial em relevo chapado sem abelha).
 * Origem local: centro geométrico do livro em (0, 0, 0), capa frontal voltada para +Z.
 */
export function criarPassaporte(opcoes: OpcoesPassaporte): THREE.Object3D {
	const [mataClaro, mataMedio, mataEscuro] = PALETA_V0.passaporteMata;
	const [pedraClaro, pedraMedio] = PALETA_V0.pedraAbrigo;

	const idMode = opcoes.modoCor === 'id';
	const corBase = (hex: string): string => (idMode ? CORES_ID.passaporte : hex);
	const corAcento = (): string => (idMode ? CORES_ID.acento : PALETA_V0.acento);

	const partes: THREE.BufferGeometry[] = [];
	const folga = h(0.0004);

	const H_LIVRO = PASSAPORTE.altura; // 0,34 H
	const W_LIVRO = PASSAPORTE.largura; // 0,24 H
	const T_LIVRO = PASSAPORTE.espessura; // 0,045 H

	const espCapa = h(0.0075);
	const wLombada = h(0.022);
	const wPainel = W_LIVRO - wLombada - folga;
	const xPainel = wLombada * 0.5;
	const zFrente = (T_LIVRO - espCapa) * 0.5;
	const zTras = -(T_LIVRO - espCapa) * 0.5;
	const cCapa = CHANFRO_FABRICADO * 0.55;

	// 1) Lombada vincada à esquerda (-X), ligeiramente mais escura e espessa para leitura em perfil e 3/4
	const lombada = pintarConstante(
		criarCaixaChanfrada(wLombada, H_LIVRO, T_LIVRO, h(0.0045)),
		corBase(mataEscuro),
	);
	transformarGeometria(lombada, { pos: [-W_LIVRO * 0.5 + wLombada * 0.5, 0, 0] });
	partes.push(lombada);

	// 2) Capa frontal (#27553b) e contracapa (#0b3c2d) — leitura inequívoca de livro/caderno
	const capaFrente = pintarConstante(
		criarCaixaChanfrada(wPainel, H_LIVRO, espCapa, cCapa),
		corBase(mataMedio),
	);
	transformarGeometria(capaFrente, { pos: [xPainel, 0, zFrente] });
	partes.push(capaFrente);

	const contraCapa = pintarConstante(
		criarCaixaChanfrada(wPainel, H_LIVRO, espCapa, cCapa),
		corBase(mataEscuro),
	);
	transformarGeometria(contraCapa, { pos: [xPainel, 0, zTras] });
	partes.push(contraCapa);

	// 3) Miolo de páginas cor de creme recuado das bordas (visível no topo, base e lateral direita!)
	const tMiolo = T_LIVRO - espCapa * 2 - folga * 2;
	const wMiolo = wPainel - h(0.01);
	const hMiolo = H_LIVRO - h(0.014);
	// Bloco traseiro do miolo
	const mioloA = pintarConstante(
		criarCaixaChanfrada(wMiolo, hMiolo, tMiolo * 0.34, h(0.0018)),
		corBase(pedraClaro),
	);
	transformarGeometria(mioloA, { pos: [xPainel - h(0.0045), 0, -tMiolo * 0.31] });
	partes.push(mioloA);

	// Bloco frontal do miolo (separado pela folha interna amarela!)
	const mioloB = pintarConstante(
		criarCaixaChanfrada(wMiolo, hMiolo, tMiolo * 0.32, h(0.0018)),
		corBase(pedraMedio),
	);
	transformarGeometria(mioloB, { pos: [xPainel - h(0.0045), 0, tMiolo * 0.31] });
	partes.push(mioloB);

	// 4) Folha interna #FFE100 aparecendo entre os blocos creme do miolo (R05 Munari!)
	// Mostra tanto as páginas creme quanto a folha amarela deslocada de frente, 3/4 e perfil!
	const espFolhaAmarela = h(0.0062);
	const folhaAmarela = pintarConstante(
		criarCaixaChanfrada(wMiolo + h(0.016), hMiolo + h(0.011), espFolhaAmarela, h(0.0014)),
		corAcento(),
	);
	transformarGeometria(folhaAmarela, {
		pos: [xPainel + h(0.005), h(0.0055), 0],
	});
	partes.push(folhaAmarela);

	// === ASSINATURA VETORIAL DA CAPA ORIGINAL EM RELEVO CHAPADO (sem texto ainda, sem abelha!) ===
	const zRelevo = T_LIVRO * 0.5 + h(0.0022);
	const espRelevo = h(0.004);
	const xEsq = -W_LIVRO * 0.5 + wLombada + h(0.022);

	// 5) Marca superior (retângulo folha + barra curta da marca TraceFarm em creme #FFF4D2)
	const iconeDoc = pintarConstante(
		criarCaixaChanfrada(h(0.018), h(0.024), espRelevo, h(0.001)),
		corBase(PALETA_V0.luz),
	);
	transformarGeometria(iconeDoc, { pos: [xEsq + h(0.009), H_LIVRO * 0.365, zRelevo] });
	partes.push(iconeDoc);

	const barraMarca = pintarConstante(
		criarCaixaChanfrada(h(0.058), h(0.01), espRelevo, h(0.001)),
		corBase(PALETA_V0.luz),
	);
	transformarGeometria(barraMarca, { pos: [xEsq + h(0.053), H_LIVRO * 0.352, zRelevo] });
	partes.push(barraMarca);

	// 6) Linha horizontal amarela (#FFE100)
	const linhaAmarela = pintarConstante(
		criarCaixaChanfrada(h(0.036), h(0.0065), espRelevo * 1.15, h(0.001)),
		corAcento(),
	);
	transformarGeometria(linhaAmarela, { pos: [xEsq + h(0.018), H_LIVRO * 0.265, zRelevo] });
	partes.push(linhaAmarela);

	// 7) Título em DUAS faixas cor de creme (#FFF4D2 — sem letras ainda: "Passaporte" / "de origem")
	const faixaTit1 = pintarConstante(
		criarCaixaChanfrada(h(0.132), h(0.021), espRelevo, h(0.0012)),
		corBase(PALETA_V0.luz),
	);
	transformarGeometria(faixaTit1, { pos: [xEsq + h(0.066), H_LIVRO * 0.165, zRelevo] });
	partes.push(faixaTit1);

	const faixaTit2 = pintarConstante(
		criarCaixaChanfrada(h(0.104), h(0.021), espRelevo, h(0.0012)),
		corBase(PALETA_V0.luz),
	);
	transformarGeometria(faixaTit2, { pos: [xEsq + h(0.052), H_LIVRO * 0.075, zRelevo] });
	partes.push(faixaTit2);

	// 8) Subtítulo discreto em duas faixinhas amarelas (#FFE100 — "RASTREABILIDADE COMPROVADA")
	const sub1 = pintarConstante(
		criarCaixaChanfrada(h(0.088), h(0.0085), espRelevo, h(0.001)),
		corAcento(),
	);
	transformarGeometria(sub1, { pos: [xEsq + h(0.044), -H_LIVRO * 0.022, zRelevo] });
	partes.push(sub1);

	const sub2 = pintarConstante(
		criarCaixaChanfrada(h(0.064), h(0.0085), espRelevo, h(0.001)),
		corAcento(),
	);
	transformarGeometria(sub2, { pos: [xEsq + h(0.032), -H_LIVRO * 0.075, zRelevo] });
	partes.push(sub2);

	// 9) Hexágono vazado amarelo (#FFE100) no canto inferior esquerdo (6 barras fechadas, sem abelha!)
	const hexCx = xEsq + h(0.022);
	const hexCy = -H_LIVRO * 0.34;
	const hexR = h(0.024);
	const hexEsp = h(0.0054);
	for (let i = 0; i < 6; i++) {
		const a0 = (i / 6) * Math.PI * 2 + Math.PI / 6;
		const a1 = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
		const x0 = hexCx + Math.cos(a0) * hexR;
		const y0 = hexCy + Math.sin(a0) * hexR;
		const x1 = hexCx + Math.cos(a1) * hexR;
		const y1 = hexCy + Math.sin(a1) * hexR;
		const len = Math.hypot(x1 - x0, y1 - y0) * 0.9;
		const ang = Math.atan2(y1 - y0, x1 - x0);
		const seg = pintarConstante(
			criarCaixaChanfrada(len, hexEsp, espRelevo * 1.1, h(0.0009)),
			corAcento(),
		);
		transformarGeometria(seg, {
			pos: [(x0 + x1) * 0.5, (y0 + y1) * 0.5, zRelevo + (i % 2 === 0 ? h(0.0003) : h(0.00065))],
			rot: [0, 0, ang],
		});
		partes.push(seg);
	}

	// 10) Selo botânico circular contínuo em relevo chapado (#466f49) no canto inferior direito
	const seloCx = W_LIVRO * 0.5 - h(0.056);
	const seloCy = -H_LIVRO * 0.295;
	const seloR = h(0.043);
	const seloEsp = h(0.0046);
	const segsAnel = 18;
	for (let i = 0; i < segsAnel; i++) {
		const a0 = (i / segsAnel) * Math.PI * 2;
		const a1 = ((i + 1) / segsAnel) * Math.PI * 2;
		const x0 = seloCx + Math.cos(a0) * seloR;
		const y0 = seloCy + Math.sin(a0) * seloR;
		const x1 = seloCx + Math.cos(a1) * seloR;
		const y1 = seloCy + Math.sin(a1) * seloR;
		// Leve sobreposição tangencial e alternância de Z (0,2 mm) para anel visualmente contínuo e 0 não-manifold
		const len = Math.hypot(x1 - x0, y1 - y0) * 1.12;
		const ang = Math.atan2(y1 - y0, x1 - x0);
		const seg = pintarConstante(
			criarCaixaChanfrada(len, seloEsp, espRelevo * 0.85, h(0.0008)),
			corBase(mataClaro),
		);
		transformarGeometria(seg, {
			pos: [(x0 + x1) * 0.5, (y0 + y1) * 0.5, zRelevo + (i % 2 === 0 ? 0 : h(0.00025))],
			rot: [0, 0, ang],
		});
		partes.push(seg);
	}

	// Folhas botânicas estilizadas dentro do selo circular (relevo baixo chapado, igual capa original)
	const caule = pintarConstante(
		criarCaixaChanfrada(h(0.0052), h(0.044), espRelevo * 0.85, h(0.001)),
		corBase(mataClaro),
	);
	transformarGeometria(caule, { pos: [seloCx, seloCy - h(0.007), zRelevo] });
	partes.push(caule);

	const folhasSelo: { dx: number; dy: number; rotZ: number; w: number; hF: number; dz: number }[] = [
		// Brotos voltados para cima (fiel ao selo botânico da capa original)
		{ dx: -h(0.015), dy: -h(0.006), rotZ: -0.68, w: h(0.025), hF: h(0.012), dz: h(0.0003) },
		{ dx: h(0.015), dy: -h(0.006), rotZ: 0.68, w: h(0.025), hF: h(0.012), dz: h(0.0003) },
		{ dx: -h(0.012), dy: h(0.015), rotZ: -0.52, w: h(0.021), hF: h(0.011), dz: h(0.0006) },
		{ dx: h(0.012), dy: h(0.015), rotZ: 0.52, w: h(0.021), hF: h(0.011), dz: h(0.0006) },
	];
	for (const fl of folhasSelo) {
		const geoF = pintarConstante(
			criarCaixaChanfrada(fl.w, fl.hF, espRelevo * 0.85, h(0.002)),
			corBase(mataClaro),
		);
		transformarGeometria(geoF, {
			pos: [seloCx + fl.dx, seloCy + fl.dy, zRelevo + fl.dz],
			rot: [0, 0, fl.rotZ],
		});
		partes.push(geoF);
	}

	const geoUnida = mesclarGeometrias(partes);
	// Normaliza dimensões canônicas exatas (34% H × 24% H × 4,5% H) preservando espessura real e relevo
	geoUnida.computeBoundingBox();
	const box = geoUnida.boundingBox!;
	const sx = PASSAPORTE.largura / (box.max.x - box.min.x);
	const sy = PASSAPORTE.altura / (box.max.y - box.min.y);
	const sz = PASSAPORTE.espessura / (box.max.z - box.min.z);
	const cx = (box.min.x + box.max.x) * 0.5;
	const cy = (box.min.y + box.max.y) * 0.5;
	const cz = (box.min.z + box.max.z) * 0.5;
	transformarGeometria(geoUnida, {
		pos: [-cx * sx, -cy * sy, -cz * sz],
		escala: [sx, sy, sz],
	});

	const mat = criarMaterialFabricado({
		modoCor: opcoes.modoCor,
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geoUnida, mat);
	mesh.name = 'passaporte';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}
