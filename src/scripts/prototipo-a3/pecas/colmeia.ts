import * as THREE from 'three';
import { CHANFRO_FABRICADO, COLMEIA, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialFabricado, type ModoCor } from '../paleta';
import {
	criarCaixaChanfrada,
	mesclarGeometrias,
	pintarConstante,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesColmeia {
	modoCor: ModoCor;
	nome?: string;
}

/**
 * Peça-régua: Colmeia Langstroth brasileira em cavalete (R01 — Embrapa Doc. 351).
 * Altura exata = 13,0% H:
 * - cavalete: 4,5% H
 * - fundo com pista de alvado saliente (+Z): 0,8% H
 * - ninho (alto): 4,0% H
 * - melgueira (mais baixa, 1,6:1 com o ninho): 2,5% H
 * - tampa plana com abas (nunca pontuda): 1,2% H
 * Origem local: base dos pés do cavalete em y = 0, centro em (0, 0).
 */
export function criarColmeia(opcoes: OpcoesColmeia): THREE.Object3D {
	const [melClaro, melMedio, melEscuro] = PALETA_V0.melMadeira;
	const [, terraMedio, terraEscuro] = PALETA_V0.terraCorte;
	const [, , pedraEscuro] = PALETA_V0.pedraAbrigo;

	const idMode = opcoes.modoCor === 'id';
	const cor = (hex: string): string => (idMode ? CORES_ID.miniMundo : hex);

	const partes: THREE.BufferGeometry[] = [];
	const folga = h(0.0003); // evita fusão não-manifold de vértices entre blocos sobrepostos

	const w = COLMEIA.larguraCaixa;
	const d = COLMEIA.profundidadeCaixa;
	const c = CHANFRO_FABRICADO;

	// 1) Cavalete (y = 0 até 4,5% H): 4 pernas + 2 longarinas + 2 travessas
	const hCav = COLMEIA.cavaleteAltura;
	const espPerna = h(0.011);
	const hLongarina = h(0.01);
	const hPerna = hCav - hLongarina - folga;
	const offX = w * 0.39;
	const offZ = d * 0.38;

	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			const perna = pintarConstante(
				criarCaixaChanfrada(espPerna, hPerna, espPerna, h(0.002)),
				cor(pedraEscuro),
			);
			transformarGeometria(perna, { pos: [sx * offX, hPerna * 0.5, sz * offZ] });
			partes.push(perna);
		}
		// Longarina superior apoiando o fundo
		const longarina = pintarConstante(
			criarCaixaChanfrada(espPerna * 1.15, hLongarina, d * 0.94, h(0.002)),
			cor(pedraEscuro),
		);
		transformarGeometria(longarina, { pos: [sx * offX, hCav - hLongarina * 0.5, 0] });
		partes.push(longarina);
	}

	// Travessa horizontal frontal/traseira unindo as pernas (rigidez visual de cavalete)
	for (const sz of [-1, 1]) {
		const travessa = pintarConstante(
			criarCaixaChanfrada(offX * 2 - espPerna - folga * 2, h(0.008), h(0.008), h(0.0018)),
			cor(pedraEscuro),
		);
		transformarGeometria(travessa, { pos: [0, hCav * 0.45, sz * offZ] });
		partes.push(travessa);
	}

	// 2) Fundo com pista de alvado saliente para a frente (+Z): 0,8% H
	const yFundoBase = hCav + folga;
	const hFundo = COLMEIA.fundoAltura - folga;
	const profFundo = d + COLMEIA.avancoAlvado;
	const fundo = pintarConstante(
		criarCaixaChanfrada(w + h(0.006), hFundo, profFundo, h(0.0022)),
		cor(terraMedio),
	);
	transformarGeometria(fundo, {
		pos: [0, yFundoBase + hFundo * 0.5, COLMEIA.avancoAlvado * 0.5],
	});
	partes.push(fundo);

	// 3) Ninho (alto: 4,0% H)
	const yNinhoBase = hCav + COLMEIA.fundoAltura + folga;
	const hNinho = COLMEIA.ninhoAltura - folga;
	const ninho = pintarConstante(criarCaixaChanfrada(w, hNinho, d, c), cor(melMedio));
	transformarGeometria(ninho, { pos: [0, yNinhoBase + hNinho * 0.5, 0] });
	partes.push(ninho);

	// Barra sutil do alvado (fenda escura na base frontal do ninho, acima da pista)
	const alvado = pintarConstante(
		criarCaixaChanfrada(w * 0.52, h(0.006), h(0.006), h(0.0014)),
		cor(terraEscuro),
	);
	transformarGeometria(alvado, {
		pos: [0, yNinhoBase + h(0.0055), d * 0.5 + h(0.002)],
	});
	partes.push(alvado);

	// 4) Melgueira (mais baixa: 2,5% H, levemente recuada 0,2% H para marcar a junta horizontal)
	const yMelgBase = hCav + COLMEIA.fundoAltura + COLMEIA.ninhoAltura + folga;
	const hMelg = COLMEIA.melgueiraAltura - folga;
	const melgueira = pintarConstante(
		criarCaixaChanfrada(w - h(0.002), hMelg, d - h(0.002), c),
		cor(melClaro),
	);
	transformarGeometria(melgueira, { pos: [0, yMelgBase + hMelg * 0.5, 0] });
	partes.push(melgueira);

	// Pegador frontal fino na melgueira e no ninho (identidade Langstroth!)
	const pegador = pintarConstante(
		criarCaixaChanfrada(w * 0.34, h(0.0055), h(0.0055), h(0.0014)),
		cor(melEscuro),
	);
	transformarGeometria(pegador, {
		pos: [0, yNinhoBase + hNinho * 0.68, d * 0.5 + h(0.0022)],
	});
	partes.push(pegador);

	// 5) Tampa plana com abas (1,2% H — nunca telhado pontudo!)
	const yTampaBase = hCav + COLMEIA.fundoAltura + COLMEIA.ninhoAltura + COLMEIA.melgueiraAltura + folga;
	const hTampa = COLMEIA.tampaAltura - folga;
	const tampa = pintarConstante(
		criarCaixaChanfrada(COLMEIA.larguraTampa, hTampa, COLMEIA.profundidadeTampa, h(0.003)),
		cor(melEscuro),
	);
	transformarGeometria(tampa, { pos: [0, yTampaBase + hTampa * 0.5, 0] });
	partes.push(tampa);

	const geoUnida = mesclarGeometrias(partes);
	// Confirma base em y = 0 e altura exata 13,0% H
	geoUnida.computeBoundingBox();
	const box = geoUnida.boundingBox!;
	const escalaY = COLMEIA.alturaTotal / (box.max.y - box.min.y);
	transformarGeometria(geoUnida, { pos: [0, -box.min.y * escalaY, 0], escala: [1, escalaY, 1] });

	const mat = criarMaterialFabricado({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geoUnida, mat);
	mesh.name = opcoes.nome ?? 'colmeia';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}
