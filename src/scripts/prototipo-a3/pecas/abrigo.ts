import * as THREE from 'three';
import { ABRIGO, H, h } from '../medidas';
import {
	CORES_ID,
	CORES_PALCO,
	PALETA_V0,
	criarMaterialFabricado,
	criarMaterialLuzJanela,
	type ModoCor,
} from '../paleta';
import {
	mesclarGeometrias,
	pintarConstante,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesAbrigo {
	modoCor: ModoCor;
	/** Apenas para prova de sabotagem no gate A4 juntas (nunca ativo em produção) */
	sabotagem?: 'parede-escura';
}

/**
 * Contrato da seção 4 (docs/guia-low-poly.md) para validação direta no gate low-poly.
 */
export const ficha = {
	id: 'tracefarm/abrigo-casa-do-mel',
	nome: 'Casa do Mel (Abrigo)',
	tipo: 'construcao-pequena',
	categoria: 'fabricado',
	fechada: true,
	alturaH: H,
	fraseMinima: 'abrigo = volume limpo sobre base elevada + fresta ventilada + telhado leve largo + janela acesa',
	decisaoManual:
		'Dois volumes limpos (beneficiamento caiado claro #F2EEE4 e recepção em madeira terra recuada 1,2% H com porta) sobre laje elevada em 6 pilaretes com vazio inferior, fresta sob os caibros com 8 apoios à vista fechada internamente por miolo opaco recuado em madeira escura nas laterais/costas e quina direita sem degrau (zero fundo vazando e 0% brilho a 90°/180°), com filete quente #FFF4D2 restrito apenas à frente sob os caibros (Estudo A), telhado único quase plano (3,9°) em folha chanfrada de beiral constante (3% H) e janela alta em faixa de 3 folhas com peitoril mel-escuro e plano de luz #FFF4D2.',
	excecoesLuminosidade: [{ hex: PALETA_V0.luz, motivo: 'nucleo-luz' }],
} as const;

export const paleta = {
	familias: [
		{ nome: 'folhagem-oliva', degraus: [...PALETA_V0.folhagemOliva] },
		{ nome: 'passaporte-mata', degraus: [...PALETA_V0.passaporteMata] },
		{ nome: 'mel-madeira', degraus: [...PALETA_V0.melMadeira] },
		{ nome: 'terra-corte', degraus: [...PALETA_V0.terraCorte] },
		{ nome: 'pedra-abrigo', degraus: [...PALETA_V0.pedraAbrigo] },
		{ nome: 'agua-nascente', degraus: [...PALETA_V0.aguaNascente] },
	],
	acento: PALETA_V0.acento,
	luz: PALETA_V0.luz,
};

export const semente = ficha.id;

/**
 * Reboco caiado branco da Casa do Mel (A3 aprovada e Estudo A: CORES_PALCO.casaCaiada = #F2EEE4).
 * Regras v0 (Regra 9/11) que reprovam #F2EEE4 ficam registradas no gate como proposta para a A5.
 */
const COR_PAREDE_CAIADA = CORES_PALCO.casaCaiada;
const COR_PAREDE_SABOTAGEM_ESCURA = '#e6dfd1';

/**
 * Auxiliar interno: monta BufferGeometry não-indexada a partir de vértices e quads com orientação
 * conferida contra normal esperada (garante 0 faces invertidas e 0 arestas inconsistentes).
 */
function montarGeometriaOrientada(
	verts: readonly [number, number, number][],
	quads: readonly { idx: readonly [number, number, number, number]; normal: readonly [number, number, number] }[],
): THREE.BufferGeometry {
	const posFlat: number[] = [];
	for (const v of verts) posFlat.push(v[0], v[1], v[2]);

	const indices: number[] = [];
	const aV = new THREE.Vector3();
	const bV = new THREE.Vector3();
	const cV = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const nCalc = new THREE.Vector3();
	const nEsp = new THREE.Vector3();

	const addTri = (i0: number, i1: number, i2: number, n: readonly [number, number, number]): void => {
		aV.set(verts[i0][0], verts[i0][1], verts[i0][2]);
		bV.set(verts[i1][0], verts[i1][1], verts[i1][2]);
		cV.set(verts[i2][0], verts[i2][1], verts[i2][2]);
		e1.subVectors(bV, aV);
		e2.subVectors(cV, aV);
		nCalc.crossVectors(e1, e2);
		nEsp.set(n[0], n[1], n[2]);
		if (nCalc.dot(nEsp) >= 0) {
			indices.push(i0, i1, i2);
		} else {
			indices.push(i0, i2, i1);
		}
	};

	for (const q of quads) {
		const [i0, i1, i2, i3] = q.idx;
		addTri(i0, i1, i2, q.normal);
		addTri(i0, i2, i3, q.normal);
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(posFlat, 3));
	geo.setIndex(indices);
	const out = geo.toNonIndexed();
	out.computeVertexNormals();
	return out;
}

/**
 * Prisma retangular fechado e manifold (12 triângulos, sem micro-chanfros em peças estreitas).
 * Centrado em (0, 0, 0).
 */
function criarCaixaLimpa(lx: number, ly: number, lz: number): THREE.BufferGeometry {
	const hx = lx * 0.5;
	const hy = ly * 0.5;
	const hz = lz * 0.5;
	const verts: [number, number, number][] = [
		[-hx, -hy, hz],
		[hx, -hy, hz],
		[hx, -hy, -hz],
		[-hx, -hy, -hz],
		[-hx, hy, hz],
		[hx, hy, hz],
		[hx, hy, -hz],
		[-hx, hy, -hz],
	];
	return montarGeometriaOrientada(verts, [
		{ idx: [0, 3, 2, 1], normal: [0, -1, 0] },
		{ idx: [4, 5, 6, 7], normal: [0, 1, 0] },
		{ idx: [0, 1, 5, 4], normal: [0, 0, 1] },
		{ idx: [2, 3, 7, 6], normal: [0, 0, -1] },
		{ idx: [1, 2, 6, 5], normal: [1, 0, 0] },
		{ idx: [3, 0, 4, 7], normal: [-1, 0, 0] },
	]);
}

/**
 * Prisma arquitetônico fechado com base plana a prumo, quinas verticais limpas em 90°,
 * borda vertical de espessura constante em toda a volta e chanfro único em meia-esquadria (45°)
 * no perímetro superior (20 triângulos, 0 micro-facetas de canto).
 */
function criarPlacaBordaChanfrada(
	lx: number,
	ly: number,
	lz: number,
	cHoriz: number,
	cVert: number,
): THREE.BufferGeometry {
	const hx = lx * 0.5;
	const hy = ly * 0.5;
	const hz = lz * 0.5;
	const yMeio = hy - cVert;
	const tx = hx - cHoriz;
	const tz = hz - cHoriz;

	const verts: [number, number, number][] = [
		[-hx, -hy, hz],
		[hx, -hy, hz],
		[hx, -hy, -hz],
		[-hx, -hy, -hz],
		[-hx, yMeio, hz],
		[hx, yMeio, hz],
		[hx, yMeio, -hz],
		[-hx, yMeio, -hz],
		[-tx, hy, tz],
		[tx, hy, tz],
		[tx, hy, -tz],
		[-tx, hy, -tz],
	];

	const invS = 1 / Math.hypot(cHoriz, cVert);
	const nH = cVert * invS;
	const nV = cHoriz * invS;

	return montarGeometriaOrientada(verts, [
		{ idx: [0, 3, 2, 1], normal: [0, -1, 0] },
		{ idx: [8, 9, 10, 11], normal: [0, 1, 0] },
		{ idx: [0, 1, 5, 4], normal: [0, 0, 1] },
		{ idx: [1, 2, 6, 5], normal: [1, 0, 0] },
		{ idx: [2, 3, 7, 6], normal: [0, 0, -1] },
		{ idx: [3, 0, 4, 7], normal: [-1, 0, 0] },
		{ idx: [4, 5, 9, 8], normal: [0, nV, nH] },
		{ idx: [5, 6, 10, 9], normal: [nH, nV, 0] },
		{ idx: [6, 7, 11, 10], normal: [0, nV, -nH] },
		{ idx: [7, 4, 8, 11], normal: [-nH, nV, 0] },
	]);
}

/**
 * Apoio vertical da fresta ventilada com base plana em y = 0 e topo cortado paralelo
 * à inclinação do telhado (angX > 0: mais baixo em +Z, mais alto em -Z), fechando o encontro sem fenda.
 */
function criarApoioFresta(
	largura: number,
	profundidade: number,
	alturaCentro: number,
	inclinacaoXRad: number,
): THREE.BufferGeometry {
	const hx = largura * 0.5;
	const hz = profundidade * 0.5;
	const tanA = Math.tan(inclinacaoXRad);
	const yTopoFrente = alturaCentro - hz * tanA;
	const yTopoFundo = alturaCentro + hz * tanA;
	const nyTopo = Math.cos(inclinacaoXRad);
	const nzTopo = Math.sin(inclinacaoXRad);

	const verts: [number, number, number][] = [
		[-hx, 0, hz],
		[hx, 0, hz],
		[hx, 0, -hz],
		[-hx, 0, -hz],
		[-hx, yTopoFrente, hz],
		[hx, yTopoFrente, hz],
		[hx, yTopoFundo, -hz],
		[-hx, yTopoFundo, -hz],
	];

	return montarGeometriaOrientada(verts, [
		{ idx: [0, 3, 2, 1], normal: [0, -1, 0] },
		{ idx: [4, 5, 6, 7], normal: [0, nyTopo, nzTopo] },
		{ idx: [0, 1, 5, 4], normal: [0, 0, 1] },
		{ idx: [2, 3, 7, 6], normal: [0, 0, -1] },
		{ idx: [1, 2, 6, 5], normal: [1, 0, 0] },
		{ idx: [3, 0, 4, 7], normal: [-1, 0, 0] },
	]);
}

/**
 * Abrigo rural brasileiro — Casa do Mel (R03 — Estudio Flume, Canaã dos Carajás · Estudo A):
 * Altura total exata = 26,0% H; largura total (com beiral de 3% H) = 32,0% H; profundidade = 24,0% H.
 * "abrigo = volume limpo sobre base elevada + fresta ventilada + telhado leve largo + janela acesa"
 * Origem local: base dos pilaretes em y = 0, centro da planta em (0, 0).
 */
export function criarAbrigo(opcoes: OpcoesAbrigo): THREE.Object3D {
	const grupo = new THREE.Group();
	grupo.name = 'abrigo-casa-do-mel';

	const [, pedraMedio, pedraEscuro] = PALETA_V0.pedraAbrigo;
	const [, terraMedio, terraEscuro] = PALETA_V0.terraCorte;
	const [, , melEscuro] = PALETA_V0.melMadeira;

	const idMode = opcoes.modoCor === 'id';
	const cor = (hex: string): string => (idMode ? CORES_ID.miniMundo : hex);

	// Folga > 1e-4 m (tolerância de solda) e >= 0,05% H (anti z-fighting), invisível na leitura
	const folga = h(0.0006);

	const partes: THREE.BufferGeometry[] = [];

	// Dimensões principais alinhadas à tabela e ao Estudo A
	const wCorpo = h(0.26); // + 2 * 3% H beiral = 32,0% H
	const dCorpo = h(0.18); // + 2 * 3% H beiral = 24,0% H
	const wLaje = wCorpo + h(0.028); // 28,8% H (varanda perimetral limpa como no Estudo A)
	const dLaje = dCorpo + h(0.024); // 20,4% H (mantém folga limpa contra pedra-grande-2 R3 no Patamar 3)

	// 1) Base elevada sobre 6 pilaretes de concreto (#939386) — vazio e sombra claros por baixo
	const hPilar = h(0.034);
	const espPilar = h(0.019);
	const xPilares = [-wLaje * 0.415, 0, wLaje * 0.415];
	const zPilares = [-dLaje * 0.385, dLaje * 0.385];
	for (const px of xPilares) {
		for (const pz of zPilares) {
			const pilar = pintarConstante(criarCaixaLimpa(espPilar, hPilar, espPilar), cor(pedraEscuro));
			transformarGeometria(pilar, { pos: [px, hPilar * 0.5, pz] });
			partes.push(pilar);
		}
	}

	// 2) Laje / plataforma elevada (#b5b1a3) com base plana e chanfro limpo em meia-esquadria no topo
	const yLajeBase = hPilar + folga;
	const hLaje = h(0.0175);
	const laje = pintarConstante(
		criarPlacaBordaChanfrada(wLaje, hLaje, dLaje, h(0.0054), h(0.0054)),
		cor(pedraMedio),
	);
	transformarGeometria(laje, { pos: [0, yLajeBase + hLaje * 0.5, 0] });
	partes.push(laje);

	// 3) Dois volumes limpos pousados a prumo na laje (quinas verticais limpas em 90° + chanfro fino no topo)
	const yCorpoBase = yLajeBase + hLaje + folga;
	const hCorpo = h(0.138);
	const chanfroTopoCorpo = h(0.0052); // 0,52% H (dentro de 0,5–0,8% H)

	// 3a) Volume principal caiado branco (CORES_PALCO.casaCaiada = #F2EEE4) — 72% direitos
	const wBranco = wCorpo * 0.72;
	const xBranco = wCorpo * 0.5 - wBranco * 0.5;
	const corParede = opcoes.sabotagem === 'parede-escura' ? COR_PAREDE_SABOTAGEM_ESCURA : COR_PAREDE_CAIADA;
	const corpoBranco = pintarConstante(
		criarPlacaBordaChanfrada(wBranco, hCorpo, dCorpo, chanfroTopoCorpo, chanfroTopoCorpo),
		cor(corParede),
	);
	transformarGeometria(corpoBranco, { pos: [xBranco, yCorpoBase + hCorpo * 0.5, 0] });
	partes.push(corpoBranco);

	// 3b) Volume de madeira terra (#ab7649) com a recepção/porta — 28% esquerdos, recuado 1,2% H na frente
	const recuoMadeiraFrente = h(0.012);
	const wMadeira = wCorpo * 0.28 - folga;
	const dMadeira = dCorpo - recuoMadeiraFrente;
	const xMadeira = -wCorpo * 0.5 + wMadeira * 0.5;
	const zMadeira = -recuoMadeiraFrente * 0.5;
	const corpoMadeira = pintarConstante(
		criarPlacaBordaChanfrada(wMadeira, hCorpo, dMadeira, chanfroTopoCorpo, chanfroTopoCorpo),
		cor(terraMedio),
	);
	transformarGeometria(corpoMadeira, { pos: [xMadeira, yCorpoBase + hCorpo * 0.5, zMadeira] });
	partes.push(corpoMadeira);

	// 3c) Porta em madeira escura (#8d5639) encontrando a chegada do último degrau da trilha em S
	const wPorta = h(0.042);
	const hPorta = h(0.094);
	const dPorta = h(0.0095);
	const xPorta = xMadeira - h(0.0055);
	const zPorta = zMadeira + dMadeira * 0.5 + dPorta * 0.5 + folga;
	const porta = pintarConstante(criarCaixaLimpa(wPorta, hPorta, dPorta), cor(terraEscuro));
	transformarGeometria(porta, { pos: [xPorta, yCorpoBase + hPorta * 0.5, zPorta] });
	partes.push(porta);

	// 4) Janela alta em faixa na fachada frontal (+Z): moldura limpa, 2 montantes, peitoril e plano de luz #FFF4D2
	const wJanela = h(0.13);
	const hJanela = h(0.039);
	const yJanela = yCorpoBase + hCorpo * 0.65;
	const zFachada = dCorpo * 0.5;
	const dLuz = h(0.006);
	const moldEsp = h(0.0068);
	const moldProf = h(0.0105);

	// Verga superior (#8d5639)
	const moldTop = pintarConstante(
		criarCaixaLimpa(wJanela + moldEsp * 2 + folga * 2, moldEsp, moldProf),
		cor(terraEscuro),
	);
	transformarGeometria(moldTop, {
		pos: [xBranco, yJanela + hJanela * 0.5 + moldEsp * 0.5 + folga, zFachada + moldProf * 0.5 + folga],
	});
	partes.push(moldTop);

	// Peitoril saliente em mel escuro (#c1842b) — linha quente contínua do Estudo A
	const peitorilProf = h(0.0135);
	const moldBot = pintarConstante(
		criarCaixaLimpa(wJanela + moldEsp * 2 + h(0.003), moldEsp, peitorilProf),
		cor(melEscuro),
	);
	transformarGeometria(moldBot, {
		pos: [xBranco, yJanela - hJanela * 0.5 - moldEsp * 0.5 - folga, zFachada + peitorilProf * 0.5 + folga],
	});
	partes.push(moldBot);

	// 2 ombreiras laterais (#8d5639)
	for (const sx of [-1, 1]) {
		const moldLat = pintarConstante(criarCaixaLimpa(moldEsp, hJanela, moldProf), cor(terraEscuro));
		transformarGeometria(moldLat, {
			pos: [xBranco + sx * (wJanela * 0.5 + moldEsp * 0.5 + folga), yJanela, zFachada + moldProf * 0.5 + folga],
		});
		partes.push(moldLat);
	}

	// 2 montantes verticais dividindo a faixa luminosa em 3 folhas arquitetônicas iguais
	const dMontJanela = h(0.0056);
	for (const fx of [-wJanela / 6, wJanela / 6]) {
		const div = pintarConstante(criarCaixaLimpa(h(0.0058), hJanela, dMontJanela), cor(terraEscuro));
		transformarGeometria(div, {
			pos: [xBranco + fx, yJanela, zFachada + dLuz + folga * 2 + dMontJanela * 0.5],
		});
		partes.push(div);
	}

	// 5) Telhado leve único como folha pousada: quase plano (~3,9°), beiral de 3% H e espessura constante nos 4 cantos
	const angTelhadoX = 0.068; // ~3,9° (inclinação suave fiel ao Estudo A; mantém fresta bem aberta na frente)
	const cosA = Math.cos(angTelhadoX);
	const sinA = Math.sin(angTelhadoX);
	const tanA = Math.tan(angTelhadoX);

	const hForro = h(0.0064);
	const hCobertura = h(0.0132); // 0,74% H borda vertical constante + 0,58% H chanfro 45° unificado (0,5–0,8% H)
	const wTelhado = ABRIGO.larguraTotal; // 32,0% H exato
	// Profundidade compensada pela inclinação para caixa Z exata em 24,00% H
	const dTelhado = (ABRIGO.profundidadeTotal - hCobertura * sinA) / cosA;

	// Posição vertical do telhado garantindo fresta ventilada aberta (~2,45% H na frente, escalaY ~1,00)
	const yTopoCorpo = yCorpoBase + hCorpo;
	const hFrestaFrente = h(0.0245);
	const zApoioFrente = dCorpo * 0.43;
	const yForroBaseCentro = yTopoCorpo + folga + hFrestaFrente + zApoioFrente * tanA;

	// 5a) 8 apoios à vista na fresta ventilada (4 frontais + 4 traseiros)
	// Distribuição do Estudo A: 1 sobre o volume de madeira + 3 ao longo do volume caiado
	const espApoio = h(0.0112);
	const apoiosXZ: readonly [number, number][] = [
		// Linha frontal (+Z)
		[xMadeira - h(0.013), zMadeira + dMadeira * 0.41],
		[xBranco - wBranco * 0.42, zApoioFrente],
		[xBranco, zApoioFrente],
		[xBranco + wBranco * 0.42, zApoioFrente],
		// Linha traseira (-Z)
		[xMadeira - h(0.013), -zApoioFrente],
		[xBranco - wBranco * 0.42, -zApoioFrente],
		[xBranco, -zApoioFrente],
		[xBranco + wBranco * 0.42, -zApoioFrente],
	];

	for (const [ax, az] of apoiosXZ) {
		const yBaseApoio = yTopoCorpo + folga;
		const yTetoLocal = yForroBaseCentro - az * tanA - folga;
		const alturaApoio = yTetoLocal - yBaseApoio;
		const apoio = pintarConstante(
			criarApoioFresta(espApoio, espApoio, alturaApoio, angTelhadoX),
			cor(terraEscuro),
		);
		transformarGeometria(apoio, { pos: [ax, yBaseApoio, az] });
		partes.push(apoio);
	}

	// 5a-ii) Fechamento interno opaco recuado sob os caibros (madeira escura nas laterais, costas e quina direita sem degrau -> 0 vazamento e 0 bloco aceso a 90°/180°!)
	const yBaseFresta = yTopoCorpo + folga;
	const zFrestaTrasLim = -(zApoioFrente - espApoio * 0.5 - folga);
	const zFrestaFrenteMadLim = zMadeira + dMadeira * 0.41 - espApoio * 0.5 - folga;
	const zFrestaFrenteBrancoLim = zApoioFrente - espApoio * 0.5 - folga;
	const xMadMioloIni = xMadeira - wMadeira * 0.44;
	const xMadMioloFim = xBranco - wBranco * 0.5 - folga;
	const wMadMiolo = xMadMioloFim - xMadMioloIni;
	const dMadMiolo = zFrestaFrenteMadLim - zFrestaTrasLim;
	const zMadMioloCentro = (zFrestaTrasLim + zFrestaFrenteMadLim) * 0.5;
	const hMadMiolo = yForroBaseCentro - zMadMioloCentro * tanA - folga - yBaseFresta;
	const mioloFrestaMadeira = pintarConstante(
		criarApoioFresta(wMadMiolo, dMadMiolo, hMadMiolo, angTelhadoX),
		cor(terraEscuro),
	);
	transformarGeometria(mioloFrestaMadeira, {
		pos: [(xMadMioloIni + xMadMioloFim) * 0.5, yBaseFresta, zMadMioloCentro],
	});
	partes.push(mioloFrestaMadeira);

	// Quina lateral direita opaca recuada (alinhada ao topo plano do corpo branco sem degrau de 0,004 H a 45°; oculta o filete frontal a 90°)
	const xBrancoTopoDir = xBranco + wBranco * 0.5 - chanfroTopoCorpo;
	const xQuinaDirIni = xBranco + wBranco * 0.42 - espApoio * 0.1;
	const wQuinaDir = xBrancoTopoDir - xQuinaDirIni;
	const dQuinaDir = zFrestaFrenteBrancoLim - zFrestaTrasLim;
	const zQuinaDirCentro = (zFrestaTrasLim + zFrestaFrenteBrancoLim) * 0.5;
	const hQuinaDir = yForroBaseCentro - zQuinaDirCentro * tanA - folga - yBaseFresta;
	const quinaFrestaDir = pintarConstante(
		criarApoioFresta(wQuinaDir, dQuinaDir, hQuinaDir, angTelhadoX),
		cor(terraEscuro),
	);
	transformarGeometria(quinaFrestaDir, {
		pos: [(xQuinaDirIni + xBrancoTopoDir) * 0.5, yBaseFresta, zQuinaDirCentro],
	});
	partes.push(quinaFrestaDir);

	// Miolo traseiro/central opaco sobre o volume branco (fecha 180° sem bloco aceso, deixando só a ranhura frontal para o filete discreto #FFF4D2)
	const dFileteFrente = h(0.0056);
	const xBrancoMioloIni = xBranco - wBranco * 0.5 + folga;
	const xBrancoMioloFim = xQuinaDirIni - folga;
	const zBrancoMioloFrente = zFrestaFrenteBrancoLim - dFileteFrente - folga;
	const wBrancoMiolo = xBrancoMioloFim - xBrancoMioloIni;
	const dBrancoMiolo = zBrancoMioloFrente - zFrestaTrasLim;
	const zBrancoMioloCentro = (zFrestaTrasLim + zBrancoMioloFrente) * 0.5;
	const hBrancoMiolo = yForroBaseCentro - zBrancoMioloCentro * tanA - folga - yBaseFresta;
	const mioloFrestaBranco = pintarConstante(
		criarApoioFresta(wBrancoMiolo, dBrancoMiolo, hBrancoMiolo, angTelhadoX),
		cor(terraEscuro),
	);
	transformarGeometria(mioloFrestaBranco, {
		pos: [(xBrancoMioloIni + xBrancoMioloFim) * 0.5, yBaseFresta, zBrancoMioloCentro],
	});
	partes.push(mioloFrestaBranco);

	// 5b) Forro fino em madeira terra (#ab7649) recuado levemente sob a folha do telhado
	const yForroCentro = yForroBaseCentro + (hForro * 0.5) / cosA;
	const forro = pintarConstante(
		criarCaixaLimpa(wTelhado - h(0.01), hForro, dTelhado - h(0.01)),
		cor(terraMedio),
	);
	transformarGeometria(forro, {
		pos: [0, yForroCentro, 0],
		rot: [angTelhadoX, 0, 0],
	});
	partes.push(forro);

	// 5c) Folha de cobertura (#b5b1a3) com chanfro contínuo 45° (0,58% H, mesma família de laje, colmeia e Passaporte)
	const yCoberturaCentro = yForroBaseCentro + (hForro + folga + hCobertura * 0.5) / cosA;
	const cobertura = pintarConstante(
		criarPlacaBordaChanfrada(wTelhado, hCobertura, dTelhado, h(0.0058), h(0.0058)),
		cor(pedraMedio),
	);
	transformarGeometria(cobertura, {
		pos: [0, yCoberturaCentro, 0],
		rot: [angTelhadoX, 0, 0],
	});
	partes.push(cobertura);

	const geoEstrutura = mesclarGeometrias(partes);

	// Normaliza exatamente para min.y = 0 e altura total = 26,00% H (tabela oficial)
	geoEstrutura.computeBoundingBox();
	const boxEst = geoEstrutura.boundingBox!;
	const escalaY = ABRIGO.alturaTotal / (boxEst.max.y - boxEst.min.y);
	transformarGeometria(geoEstrutura, {
		pos: [0, -boxEst.min.y * escalaY, 0],
		escala: [1, escalaY, 1],
	});

	const matAbrigo = criarMaterialFabricado({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	// Chamada de desenho 1: toda a arquitetura da Casa do Mel mesclada em 1 único Mesh
	const meshEstrutura = new THREE.Mesh(geoEstrutura, matAbrigo);
	meshEstrutura.name = 'abrigo-estrutura';
	meshEstrutura.castShadow = true;
	meshEstrutura.receiveShadow = true;
	grupo.add(meshEstrutura);

	// Chamada de desenho 2: planos luminosos (#FFF4D2 — janela frontal + filete quente recuado sob os caibros, Estudo A)
	const geoJanelaFrente = criarCaixaLimpa(wJanela, hJanela, dLuz);
	transformarGeometria(geoJanelaFrente, {
		pos: [xBranco, (yJanela - boxEst.min.y) * escalaY, zFachada + dLuz * 0.5 + folga],
		escala: [1, escalaY, 1],
	});

	// Filete quente discreto (#FFF4D2) APENAS na frente (+Z) atrás dos caibros, protegido lateralmente por quinaFrestaDir e atrás por mioloFrestaBranco
	const xLuzFrestaIni = xBrancoMioloIni;
	const xLuzFrestaFim = xBrancoMioloFim;
	const wLuzFresta = xLuzFrestaFim - xLuzFrestaIni;
	const dLuzFresta = dFileteFrente;
	const zLuzFrestaCentro = zFrestaFrenteBrancoLim - dFileteFrente * 0.5;
	const hLuzFresta = yForroBaseCentro - zLuzFrestaCentro * tanA - folga - yBaseFresta;
	const geoFileteFresta = criarApoioFresta(wLuzFresta, dLuzFresta, hLuzFresta, angTelhadoX);
	transformarGeometria(geoFileteFresta, {
		pos: [(xLuzFrestaIni + xLuzFrestaFim) * 0.5, (yBaseFresta - boxEst.min.y) * escalaY, zLuzFrestaCentro],
		escala: [1, escalaY, 1],
	});

	const geoJanela = mesclarGeometrias([geoJanelaFrente, geoFileteFresta]);
	const meshJanela = new THREE.Mesh(geoJanela, criarMaterialLuzJanela(opcoes.modoCor));
	meshJanela.name = 'abrigo-janela-luz';
	meshJanela.castShadow = false;
	meshJanela.receiveShadow = false;
	grupo.add(meshJanela);

	// Posição relativa da janela para a PointLight curta da Vitrine (rente ao peitoril)
	grupo.userData.posJanelaLocal = new THREE.Vector3(
		xBranco,
		(yJanela - boxEst.min.y) * escalaY,
		zFachada + h(0.025),
	);

	return grupo;
}

/**
 * Entrada padrão do contrato de peça (seção 4 do guia low-poly).
 * Função pura e determinística (peça fabricada sem aleatoriedade).
 */
export function criarPeca(sementePeca: string = semente): THREE.Object3D {
	void sementePeca;
	return criarAbrigo({ modoCor: 'v0' });
}
