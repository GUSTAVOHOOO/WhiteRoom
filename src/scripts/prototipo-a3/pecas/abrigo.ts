import * as THREE from 'three';
import { ABRIGO, CHANFRO_FABRICADO, h } from '../medidas';
import {
	CORES_ID,
	CORES_PALCO,
	PALETA_V0,
	criarMaterialFabricado,
	criarMaterialLuzJanela,
	type ModoCor,
} from '../paleta';
import {
	criarCaixaChanfrada,
	mesclarGeometrias,
	pintarConstante,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesAbrigo {
	modoCor: ModoCor;
}

/**
 * Abrigo rural brasileiro — Casa do Mel (R03 — Estudio Flume, Canaã dos Carajás):
 * Altura total exata = 26,0% H; largura total (com beiral) = 32% H; profundidade = 24% H.
 * "abrigo = volume limpo sobre base elevada + fresta ventilada + telhado leve largo + janela acesa"
 * Sem cabana alpina e sem lanterna pendurada.
 * Origem local: base dos pilares em y = 0, centro da planta em (0, 0).
 */
export function criarAbrigo(opcoes: OpcoesAbrigo): THREE.Object3D {
	const grupo = new THREE.Group();
	grupo.name = 'abrigo-casa-do-mel';

	const [pedraClaro, pedraMedio, pedraEscuro] = PALETA_V0.pedraAbrigo;
	const [, terraMedio, terraEscuro] = PALETA_V0.terraCorte;
	const [, , melEscuro] = PALETA_V0.melMadeira;

	const idMode = opcoes.modoCor === 'id';
	const cor = (hex: string): string => (idMode ? CORES_ID.miniMundo : hex);
	const folga = h(0.0004);
	const c = CHANFRO_FABRICADO;

	const partes: THREE.BufferGeometry[] = [];

	const wCorpo = ABRIGO.larguraCorpo; // 25,8% H
	const dCorpo = ABRIGO.profundidadeCorpo; // 18,0% H
	const wLaje = wCorpo + h(0.026);
	const dLaje = dCorpo + h(0.026);

	// 1) Base elevada sobre 6 pilares de concreto (#939386)
	const hPilar = ABRIGO.pilaresAltura;
	const espPilar = h(0.02);
	const xPilares = [-wLaje * 0.41, 0, wLaje * 0.41];
	const zPilares = [-dLaje * 0.39, dLaje * 0.39];
	for (const px of xPilares) {
		for (const pz of zPilares) {
			const pilar = pintarConstante(
				criarCaixaChanfrada(espPilar, hPilar, espPilar, h(0.0025)),
				cor(pedraEscuro),
			);
			transformarGeometria(pilar, { pos: [px, hPilar * 0.5, pz] });
			partes.push(pilar);
		}
	}

	// 2) Laje / plataforma elevada (#b5b1a3)
	const yLajeBase = hPilar + folga;
	const hLaje = ABRIGO.lajeAltura - folga;
	const laje = pintarConstante(
		criarCaixaChanfrada(wLaje, hLaje, dLaje, h(0.003)),
		cor(pedraMedio),
	);
	transformarGeometria(laje, { pos: [0, yLajeBase + hLaje * 0.5, 0] });
	partes.push(laje);

	// 3) Volume limpo caiado (lado direito: beneficiamento) + pórtico/passagem de madeira (lado esquerdo)
	const yCorpoBase = hPilar + ABRIGO.lajeAltura + folga;
	const hCorpo = ABRIGO.corpoAltura - folga;

	// Bloco principal caiado quase branco (R03 Casa do Mel limpa, nunca cinza!) — ocupa os 72% direitos
	const wBranco = wCorpo * 0.72;
	const xBranco = wCorpo * 0.14;
	const corpoBranco = pintarConstante(
		criarCaixaChanfrada(wBranco, hCorpo, dCorpo, c),
		cor(CORES_PALCO.casaCaiada),
	);
	transformarGeometria(corpoBranco, { pos: [xBranco, yCorpoBase + hCorpo * 0.5, 0] });
	partes.push(corpoBranco);

	// Pórtico / recepção de madeira (#ab7649) — ocupa os 28% esquerdos, voltado para a chegada da trilha!
	const wMadeira = wCorpo * 0.28 - folga * 2;
	const xMadeira = -wCorpo * 0.5 + wMadeira * 0.5;
	const corpoMadeira = pintarConstante(
		criarCaixaChanfrada(wMadeira, hCorpo, dCorpo - h(0.012), c),
		cor(terraMedio),
	);
	transformarGeometria(corpoMadeira, { pos: [xMadeira, yCorpoBase + hCorpo * 0.5, -h(0.006)] });
	partes.push(corpoMadeira);

	// Porta de madeira escura na passagem esquerda (onde a trilha em S chega!)
	const wPorta = h(0.044);
	const hPorta = h(0.095);
	const porta = pintarConstante(
		criarCaixaChanfrada(wPorta, hPorta, h(0.01), h(0.002)),
		cor(terraEscuro),
	);
	transformarGeometria(porta, {
		pos: [xMadeira, yCorpoBase + hPorta * 0.5 + h(0.004), (dCorpo - h(0.012)) * 0.5 + h(0.004)],
	});
	partes.push(porta);

	// 4) Moldura da janela horizontal alta em faixa na fachada frontal (+Z) — estilo Estudio Flume (R03)
	// Sub-blocos com folga de junta (0,4 mm) para 0 arestas não-manifold + 2 montantes verticais!
	const wJanela = h(0.122);
	const hJanela = h(0.036);
	const yJanela = yCorpoBase + hCorpo * 0.66;
	const zFachada = dCorpo * 0.5;
	const moldEsp = h(0.0075);
	const moldProf = h(0.01);

	const moldTop = pintarConstante(
		criarCaixaChanfrada(wJanela + moldEsp * 2, moldEsp, moldProf, h(0.0018)),
		cor(terraEscuro),
	);
	transformarGeometria(moldTop, {
		pos: [xBranco, yJanela + hJanela * 0.5 + moldEsp * 0.5 + folga, zFachada + moldProf * 0.4],
	});
	partes.push(moldTop);

	const moldBot = pintarConstante(
		criarCaixaChanfrada(wJanela + moldEsp * 2, moldEsp, moldProf * 1.28, h(0.0018)),
		cor(melEscuro),
	);
	transformarGeometria(moldBot, {
		pos: [xBranco, yJanela - hJanela * 0.5 - moldEsp * 0.5 - folga, zFachada + moldProf * 0.52],
	});
	partes.push(moldBot);

	for (const sx of [-1, 1]) {
		const moldLat = pintarConstante(
			criarCaixaChanfrada(moldEsp, hJanela - folga * 2, moldProf - folga, h(0.0018)),
			cor(terraEscuro),
		);
		transformarGeometria(moldLat, {
			pos: [xBranco + sx * (wJanela * 0.5 + moldEsp * 0.5), yJanela, zFachada + moldProf * 0.36],
		});
		partes.push(moldLat);
	}

	// 2 montantes finos dividindo a janela em 3 folhas arquitetônicas (tira cara de tela de TV!)
	for (const fx of [-wJanela * 0.17, wJanela * 0.17]) {
		const div = pintarConstante(
			criarCaixaChanfrada(h(0.0055), hJanela - folga * 2, h(0.006), h(0.0012)),
			cor(terraEscuro),
		);
		transformarGeometria(div, {
			pos: [xBranco + fx, yJanela, zFachada + h(0.0068)],
		});
		partes.push(div);
	}

	// 5) Fresta aberta de ventilação sob o telhado (montantes verticais de madeira #8d5639)
	const yFrestaBase = yCorpoBase + hCorpo + folga;
	const hFresta = ABRIGO.frestaAltura - folga;
	const espMontante = h(0.012);
	const xMonts = [-wCorpo * 0.44, -wCorpo * 0.14, wCorpo * 0.16, wCorpo * 0.44];
	const zMonts = [-dCorpo * 0.42, dCorpo * 0.42];
	for (const mx of xMonts) {
		for (const mz of zMonts) {
			// Montantes traseiros acompanham a leve inclinação do telhado (mais alto atrás ou à direita)
			const extraH = mz < 0 ? h(0.012) : 0;
			const mont = pintarConstante(
				criarCaixaChanfrada(espMontante, hFresta + extraH, espMontante, h(0.002)),
				cor(terraEscuro),
			);
			transformarGeometria(mont, { pos: [mx, yFrestaBase + (hFresta + extraH) * 0.5, mz] });
			partes.push(mont);
		}
	}

	// 6) Cobertura leve de 1 água com beiral amplo (3% H além das paredes) separada em `abrigo-telhado`
	// (permite ao gate testar interpenetração diretamente contra o telhado sem alterar aparência nem altura!)
	const partesTelhado: THREE.BufferGeometry[] = [];
	const yTelhadoCentro = yFrestaBase + hFresta + h(0.013);
	const angTelhadoX = 0.085; // ~4,9° inclinação suave
	const forro = pintarConstante(
		criarCaixaChanfrada(ABRIGO.larguraTotal - h(0.008), h(0.008), ABRIGO.profundidadeTotal - h(0.008), h(0.002)),
		cor(terraMedio),
	);
	transformarGeometria(forro, {
		pos: [0, yTelhadoCentro - h(0.005), 0],
		rot: [angTelhadoX, 0, 0],
	});
	partesTelhado.push(forro);

	const cobertura = pintarConstante(
		criarCaixaChanfrada(ABRIGO.larguraTotal, ABRIGO.telhadoEspessura, ABRIGO.profundidadeTotal, h(0.0035)),
		cor(pedraMedio),
	);
	transformarGeometria(cobertura, {
		pos: [0, yTelhadoCentro + ABRIGO.telhadoEspessura * 0.5, 0],
		rot: [angTelhadoX, 0, 0],
	});
	partesTelhado.push(cobertura);

	const geoEstrutura = mesclarGeometrias(partes);
	const geoTelhado = mesclarGeometrias(partesTelhado);

	// Ajusta conjunto exatamente para min.y = 0 e altura total = 26,0% H (tabela oficial)
	geoEstrutura.computeBoundingBox();
	geoTelhado.computeBoundingBox();
	const boxEst = geoEstrutura.boundingBox!.clone().union(geoTelhado.boundingBox!);
	const escalaY = ABRIGO.alturaTotal / (boxEst.max.y - boxEst.min.y);
	transformarGeometria(geoEstrutura, {
		pos: [0, -boxEst.min.y * escalaY, 0],
		escala: [1, escalaY, 1],
	});
	transformarGeometria(geoTelhado, {
		pos: [0, -boxEst.min.y * escalaY, 0],
		escala: [1, escalaY, 1],
	});

	const matAbrigo = criarMaterialFabricado({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	const meshEstrutura = new THREE.Mesh(geoEstrutura, matAbrigo);
	meshEstrutura.name = 'abrigo-estrutura';
	meshEstrutura.castShadow = true;
	meshEstrutura.receiveShadow = true;
	grupo.add(meshEstrutura);

	const meshTelhado = new THREE.Mesh(geoTelhado, matAbrigo);
	meshTelhado.name = 'abrigo-telhado';
	meshTelhado.castShadow = true;
	meshTelhado.receiveShadow = true;
	grupo.add(meshTelhado);

	// 7) Plano luminoso da janela (#FFF4D2 — sem bloom, luz quente interna R12)
	const geoJanela = criarCaixaChanfrada(wJanela, hJanela, h(0.007), h(0.0015));
	transformarGeometria(geoJanela, {
		pos: [xBranco, (yJanela - boxEst.min.y) * escalaY, zFachada + h(0.0025)],
		escala: [1, escalaY, 1],
	});
	const meshJanela = new THREE.Mesh(geoJanela, criarMaterialLuzJanela(opcoes.modoCor));
	meshJanela.name = 'abrigo-janela-luz';
	meshJanela.castShadow = false;
	meshJanela.receiveShadow = false;
	grupo.add(meshJanela);

	// Salva posição relativa da janela em userData para o halo curto da PointLight (rente ao peitoril)
	grupo.userData.posJanelaLocal = new THREE.Vector3(
		xBranco,
		(yJanela - boxEst.min.y) * escalaY,
		zFachada + h(0.025),
	);

	return grupo;
}
