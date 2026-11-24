import * as THREE from 'three';
import {
	ABRIGO_POS_FRAC,
	ARVORE_POS_FRAC,
	ARVORE_SEC_POS_FRAC,
	CHANFRO_FABRICADO,
	COLMEIAS_POS_FRAC,
	H,
	PASSAPORTE,
	PEDRAS_POS_FRAC,
	VITRINE,
	alturaTerreno,
	h,
} from './medidas';
import {
	CORES_ID,
	CORES_PALCO,
	criarMaterialFabricado,
	type ModoCor,
} from './paleta';
import {
	criarCaixaChanfrada,
	mesclarGeometrias,
	pintarConstante,
	transformarGeometria,
} from './geometria-utils';
import { criarTerreno } from './pecas/terreno';
import { criarAgua } from './pecas/agua';
import { criarTrilha } from './pecas/trilha';
import { criarArvore, criarArvoreSecundaria } from './pecas/arvore';
import { criarColmeia } from './pecas/colmeia';
import { criarAbrigo } from './pecas/abrigo';
import { criarPedra } from './pecas/pedra';
import { criarVegetacao } from './pecas/vegetacao';
import { criarPassaporte } from './pecas/passaporte';

export type ModoBase = 'baixa' | 'alta';
export type NomePecaIsolada = 'arvore' | 'colmeia' | 'pedra' | 'abrigo' | 'passaporte';

export interface OpcoesVitrine {
	modoCor: ModoCor;
	modoBase: ModoBase;
	/** Se falso, oculta vidro/base (usado em silhueta do passaporte isolado) */
	mostrarVidro?: boolean;
	mostrarBase?: boolean;
	mostrarMiniMundo?: boolean;
}

export interface ReferenciasVitrine {
	raiz: THREE.Group;
	conjuntoVitrine: THREE.Group;
	miniMundo: THREE.Group;
	vidro: THREE.Group;
	base: THREE.Group;
	pedestal: THREE.Mesh | null;
	passaportePivo: THREE.Group;
	passaporteObjeto: THREE.Object3D;
	terreno: THREE.Object3D;
	agua: THREE.Object3D;
	trilha: THREE.Object3D;
	arvore: THREE.Object3D;
	arvoreSecundaria: THREE.Object3D;
	colmeias: THREE.Object3D[];
	abrigo: THREE.Object3D;
	pedras: THREE.Object3D[];
	vegetacao: THREE.Object3D;
	/** Y do topo da base branca compacta (onde assenta o terreno e começa o vidro) no espaço mundial */
	yTopoBase: number;
	/** Y do topo interno da tampa de vidro no espaço mundial */
	yTopoVidro: number;
	/** Y base de repouso do pivô do Passaporte no espaço local de conjuntoVitrine */
	yRepousoPassaporteLocal: number;
	/** Posição mundial da luz pontual na janela da Casa do Mel */
	posLuzJanelaMundo: THREE.Vector3;
}

/**
 * Cria a base branca compacta (12% H) com plaqueta simples na frente
 * e, quando modoBase === 'alta', o pedestal branco de 0,70 m abaixo dela.
 */
function criarBase(modoCor: ModoCor, modoBase: ModoBase): {
	grupoBase: THREE.Group;
	pedestal: THREE.Mesh | null;
	yTopoBase: number;
} {
	const grupoBase = new THREE.Group();
	grupoBase.name = 'base-vitrine';

	const offsetPedestal = modoBase === 'alta' ? VITRINE.pedestalAltura : 0;
	const idMode = modoCor === 'id';
	const corBase = idMode
		? CORES_ID.base
		: modoCor === 'cinza'
			? '#E4E4E0'
			: CORES_PALCO.baseBranca;
	const corPlaqueta = idMode
		? CORES_ID.base
		: modoCor === 'cinza'
			? '#C9C9C5'
			: CORES_PALCO.basePlaqueta;
	const corTraco = idMode
		? CORES_ID.base
		: modoCor === 'cinza'
			? '#9A9A95'
			: CORES_PALCO.basePlaquetaLetra;

	const partesBase: THREE.BufferGeometry[] = [];
	const hBase = VITRINE.baseAltura; // 12% H

	// Plinto compacto (12% H)
	const geoPlinto = pintarConstante(
		criarCaixaChanfrada(VITRINE.baseLargura, hBase, VITRINE.baseProfundidade, CHANFRO_FABRICADO),
		corBase,
	);
	transformarGeometria(geoPlinto, { pos: [0, offsetPedestal + hBase * 0.5, 0] });
	partesBase.push(geoPlinto);

	// Plaqueta simples centralizada na frente (+Z)
	const geoPlaqueta = pintarConstante(
		criarCaixaChanfrada(
			VITRINE.plaquetaLargura,
			VITRINE.plaquetaAltura,
			VITRINE.plaquetaProfundidade,
			h(0.002),
		),
		corPlaqueta,
	);
	transformarGeometria(geoPlaqueta, {
		pos: [0, offsetPedestal + hBase * 0.5, VITRINE.baseProfundidade * 0.5 + VITRINE.plaquetaProfundidade * 0.4],
	});
	partesBase.push(geoPlaqueta);

	// Filete horizontal mínimo representando inscrição na plaqueta (sem texto ainda)
	const geoTraco = pintarConstante(
		criarCaixaChanfrada(VITRINE.plaquetaLargura * 0.56, h(0.009), h(0.004), h(0.001)),
		corTraco,
	);
	transformarGeometria(geoTraco, {
		pos: [0, offsetPedestal + hBase * 0.5, VITRINE.baseProfundidade * 0.5 + VITRINE.plaquetaProfundidade + h(0.001)],
	});
	partesBase.push(geoTraco);

	const meshBase = new THREE.Mesh(
		mesclarGeometrias(partesBase),
		criarMaterialFabricado({
			modoCor,
			categoriaId: 'base',
			vertexColors: true,
		}),
	);
	meshBase.name = 'base-compacta';
	meshBase.castShadow = true;
	meshBase.receiveShadow = true;
	grupoBase.add(meshBase);

	let pedestal: THREE.Mesh | null = null;
	if (modoBase === 'alta') {
		const geoPed = pintarConstante(
			criarCaixaChanfrada(
				VITRINE.baseLargura * 0.96,
				VITRINE.pedestalAltura - h(0.001),
				VITRINE.baseProfundidade * 0.96,
				CHANFRO_FABRICADO,
			),
			corBase,
		);
		transformarGeometria(geoPed, { pos: [0, (VITRINE.pedestalAltura - h(0.001)) * 0.5, 0] });
		pedestal = new THREE.Mesh(
			geoPed,
			criarMaterialFabricado({
				modoCor,
				categoriaId: 'base',
				vertexColors: true,
			}),
		);
		pedestal.name = 'pedestal-alto';
		pedestal.castShadow = true;
		pedestal.receiveShadow = true;
		grupoBase.add(pedestal);
	}

	return {
		grupoBase,
		pedestal,
		yTopoBase: offsetPedestal + hBase,
	};
}

/**
 * Cria a redoma de vidro da Vitrine (1,10 × 1,00 × 0,85 H):
 * - SEM transmission e SEM envMap
 * - Painéis quase transparentes (opacity baixa, depthWrite: false, renderOrder fixo)
 * - 12 arestas como barras finas de geometria sólida (sem Line*) mescladas em 1 Mesh
 * - Plano ShadowMaterial no tampo superior para receber a sombra real projetada pelo Passaporte!
 */
function criarVidro(modoCor: ModoCor): THREE.Group {
	const grupo = new THREE.Group();
	grupo.name = 'vidro-vitrine';

	const W = VITRINE.larguraVidro;
	const A = VITRINE.alturaVidro;
	const D = VITRINE.profundidadeVidro;
	const mx = W * 0.5;
	const mz = D * 0.5;
	const esp = VITRINE.espessuraArestaVidro;

	// Em modo 'id', ocultamos o vidro para nunca interferir na medição de trilha / acento
	if (modoCor === 'id') {
		return grupo;
	}

	// Em silhueta preta, só as barras finas (ou nada dos painéis transparentes) marcam a caixa de vidro
	const corAresta =
		modoCor === 'silhueta'
			? CORES_PALCO.silhuetaPreta
			: modoCor === 'cinza'
				? CORES_PALCO.vidroArestaCinza
				: CORES_PALCO.vidroAresta;

	// 12 arestas geométricas sólidas (4 colunas verticais + 4 barras topo + 4 barras base)
	const barras: THREE.BufferGeometry[] = [];
	const folga = h(0.0002);

	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			const col = pintarConstante(criarCaixaChanfrada(esp, A, esp, esp * 0.2), corAresta);
			transformarGeometria(col, { pos: [sx * mx, A * 0.5, sz * mz] });
			barras.push(col);
		}
	}
	for (const y of [esp * 0.5, A - esp * 0.5]) {
		for (const sz of [-1, 1]) {
			const barX = pintarConstante(criarCaixaChanfrada(W - esp - folga, esp, esp, esp * 0.2), corAresta);
			transformarGeometria(barX, { pos: [0, y, sz * mz] });
			barras.push(barX);
		}
		for (const sx of [-1, 1]) {
			const barZ = pintarConstante(criarCaixaChanfrada(esp, esp, D - esp - folga, esp * 0.2), corAresta);
			transformarGeometria(barZ, { pos: [sx * mx, y, 0] });
			barras.push(barZ);
		}
	}

	const matArestas =
		modoCor === 'silhueta'
			? new THREE.MeshBasicMaterial({ color: CORES_PALCO.silhuetaPreta })
			: new THREE.MeshStandardMaterial({
					color: '#ffffff',
					vertexColors: true,
					roughness: 0.55,
					metalness: 0.08,
					flatShading: false,
				});

	const meshArestas = new THREE.Mesh(mesclarGeometrias(barras), matArestas);
	meshArestas.name = 'vidro-arestas';
	meshArestas.castShadow = false;
	meshArestas.receiveShadow = false;
	grupo.add(meshArestas);

	if (modoCor === 'silhueta') {
		return grupo;
	}

	// Painéis de vidro quase transparentes (sem transmission, sem envMap, sem lavar as cores internas)
	const matPainelLateral = new THREE.MeshBasicMaterial({
		color: CORES_PALCO.vidroPainel,
		transparent: true,
		opacity: 0.045,
		depthWrite: false,
		side: THREE.FrontSide,
	});
	const matPainelTopo = new THREE.MeshBasicMaterial({
		color: CORES_PALCO.vidroPainel,
		transparent: true,
		opacity: 0.095,
		depthWrite: false,
		side: THREE.DoubleSide,
	});

	// Ordem de desenho fixa: trás -> laterais -> frente -> topo
	const paineisDef: {
		nome: string;
		w: number;
		hP: number;
		pos: [number, number, number];
		rot: [number, number, number];
		mat: THREE.Material;
		order: number;
	}[] = [
		{ nome: 'vidro-tras', w: W, hP: A, pos: [0, A * 0.5, -mz], rot: [0, Math.PI, 0], mat: matPainelLateral, order: 10 },
		{ nome: 'vidro-esq', w: D, hP: A, pos: [-mx, A * 0.5, 0], rot: [0, -Math.PI * 0.5, 0], mat: matPainelLateral, order: 11 },
		{ nome: 'vidro-dir', w: D, hP: A, pos: [mx, A * 0.5, 0], rot: [0, Math.PI * 0.5, 0], mat: matPainelLateral, order: 11 },
		{ nome: 'vidro-frente', w: W, hP: A, pos: [0, A * 0.5, mz], rot: [0, 0, 0], mat: matPainelLateral, order: 12 },
		{ nome: 'vidro-topo', w: W, hP: D, pos: [0, A, 0], rot: [-Math.PI * 0.5, 0, 0], mat: matPainelTopo, order: 13 },
	];

	for (const p of paineisDef) {
		const geoP = new THREE.PlaneGeometry(p.w, p.hP);
		const meshP = new THREE.Mesh(geoP, p.mat);
		meshP.name = p.nome;
		meshP.position.set(...p.pos);
		meshP.rotation.set(...p.rot);
		meshP.renderOrder = p.order;
		meshP.castShadow = false;
		meshP.receiveShadow = false;
		grupo.add(meshP);
	}

	// Receptor real de sombra no tampo superior (o Passaporte projeta sombra de verdade sobre o tampo!)
	const matSombraTampo = new THREE.ShadowMaterial({
		color: modoCor === 'cinza' ? CORES_PALCO.sombraTampoCinza : CORES_PALCO.sombraTampo,
		opacity: 0.24,
		depthWrite: false,
	});
	const meshSombraTampo = new THREE.Mesh(new THREE.PlaneGeometry(W - esp, D - esp), matSombraTampo);
	meshSombraTampo.name = 'vidro-topo-sombra';
	meshSombraTampo.position.set(0, A + h(0.0012), 0);
	meshSombraTampo.rotation.x = -Math.PI * 0.5;
	meshSombraTampo.receiveShadow = true;
	meshSombraTampo.renderOrder = 14;
	grupo.add(meshSombraTampo);

	return grupo;
}

/**
 * Monta a Vitrine completa da TraceFarm: base, vidro, Mini-mundo e Passaporte fora do vidro.
 */
export function criarVitrine(opcoes: OpcoesVitrine): ReferenciasVitrine {
	const raiz = new THREE.Group();
	raiz.name = 'vitrine-tracefarm-raiz';

	const { grupoBase, pedestal, yTopoBase } = criarBase(opcoes.modoCor, opcoes.modoBase);
	if (opcoes.mostrarBase !== false) {
		raiz.add(grupoBase);
	}

	// Conjunto local cuja origem y = 0 coincide com o topo da base branca (piso interno da Vitrine)
	const conjuntoVitrine = new THREE.Group();
	conjuntoVitrine.name = 'vitrine-conjunto';
	conjuntoVitrine.position.y = yTopoBase;
	raiz.add(conjuntoVitrine);

	// 1) Mini-mundo (tudo dentro do vidro)
	const miniMundo = new THREE.Group();
	miniMundo.name = 'mini-mundo';

	const terreno = criarTerreno({ modoCor: opcoes.modoCor });
	miniMundo.add(terreno);

	const agua = criarAgua({ modoCor: opcoes.modoCor });
	miniMundo.add(agua);

	const trilha = criarTrilha({ modoCor: opcoes.modoCor });
	miniMundo.add(trilha);

	// Massa 1: Ipê-amarelo (58% H, assentado no terreno)
	const arvore = criarArvore({ modoCor: opcoes.modoCor });
	const xArv = ARVORE_POS_FRAC.x * H;
	const zArv = ARVORE_POS_FRAC.z * H;
	arvore.position.set(xArv, alturaTerreno(xArv, zArv), zArv);
	arvore.rotation.y = ARVORE_POS_FRAC.rotY;
	miniMundo.add(arvore);

	// Segunda árvore pequena (26,5% H <= 28% H) atrás da Casa do Mel fechando a direita
	const arvoreSecundaria = criarArvoreSecundaria({ modoCor: opcoes.modoCor });
	const xArvS = ARVORE_SEC_POS_FRAC.x * H;
	const zArvS = ARVORE_SEC_POS_FRAC.z * H;
	arvoreSecundaria.position.set(xArvS, alturaTerreno(xArvS, zArvS), zArvS);
	arvoreSecundaria.rotation.y = ARVORE_SEC_POS_FRAC.rotY;
	miniMundo.add(arvoreSecundaria);

	// Massa 2: 5 Colmeias Langstroth em arco com leves giros (13% H, peça-régua)
	const colmeias: THREE.Object3D[] = [];
	for (const cPos of COLMEIAS_POS_FRAC) {
		const col = criarColmeia({ modoCor: opcoes.modoCor, nome: cPos.id });
		const cx = cPos.x * H;
		const cz = cPos.z * H;
		col.position.set(cx, alturaTerreno(cx, cz), cz);
		col.rotation.y = cPos.rotY;
		miniMundo.add(col);
		colmeias.push(col);
	}

	// Massa 3: Casa do Mel rural brasileira (26% H, Patamar 3)
	const abrigo = criarAbrigo({ modoCor: opcoes.modoCor });
	const xAbr = ABRIGO_POS_FRAC.x * H;
	const zAbr = ABRIGO_POS_FRAC.z * H;
	abrigo.position.set(xAbr, alturaTerreno(xAbr, zAbr), zAbr);
	abrigo.rotation.y = ABRIGO_POS_FRAC.rotY;
	miniMundo.add(abrigo);

	// Pedras Noguchi assentadas no terreno (grandes 8% H e apoio)
	const pedras: THREE.Object3D[] = [];
	for (const pPos of PEDRAS_POS_FRAC) {
		const pedra = criarPedra({
			modoCor: opcoes.modoCor,
			escala: pPos.escala,
			semente: `tracefarm/${pPos.id}`,
			nome: pPos.id,
		});
		const px = pPos.x * H;
		const pz = pPos.z * H;
		pedra.position.set(px, alturaTerreno(px, pz), pz);
		pedra.rotation.y = pPos.rotY;
		miniMundo.add(pedra);
		pedras.push(pedra);
	}

	// Vegetação de apoio (arbustos e tufos >= 2,6% H)
	const vegetacao = criarVegetacao({ modoCor: opcoes.modoCor });
	miniMundo.add(vegetacao);

	if (opcoes.mostrarMiniMundo !== false) {
		conjuntoVitrine.add(miniMundo);
	}

	// 2) Vidro da Vitrine (1,10 × 1,00 × 0,85 H)
	const vidro = criarVidro(opcoes.modoCor);
	if (opcoes.mostrarVidro !== false) {
		conjuntoVitrine.add(vidro);
	}

	// 3) Objeto-símbolo: Passaporte de origem FORA do vidro, com vão livre EXATO de 8% H acima da tampa
	const passaportePivo = new THREE.Group();
	passaportePivo.name = 'passaporte-pivo';

	const passaporteObjeto = criarPassaporte({ modoCor: opcoes.modoCor });
	passaporteObjeto.rotation.set(PASSAPORTE.rotX, PASSAPORTE.rotY, PASSAPORTE.rotZ, 'YXZ');
	passaportePivo.add(passaporteObjeto);

	// Calcula o ponto mais baixo do Passaporte já inclinado para cravar o vão livre em 8,00% H!
	passaportePivo.updateMatrixWorld(true);
	const boxPassLocal = new THREE.Box3().setFromObject(passaporteObjeto);
	const yRepousoPassaporteLocal = VITRINE.alturaVidro + PASSAPORTE.vaoLivre - boxPassLocal.min.y;
	passaportePivo.position.set(PASSAPORTE.posX, yRepousoPassaporteLocal, PASSAPORTE.posZ);
	conjuntoVitrine.add(passaportePivo);

	// Calcula posição mundial da janela da Casa do Mel para a PointLight
	raiz.updateMatrixWorld(true);
	const posJanelaLocal = (abrigo.userData.posJanelaLocal as THREE.Vector3 | undefined) ?? new THREE.Vector3(0, h(0.12), h(0.12));
	const posLuzJanelaMundo = posJanelaLocal.clone().applyMatrix4(abrigo.matrixWorld);

	return {
		raiz,
		conjuntoVitrine,
		miniMundo,
		vidro,
		base: grupoBase,
		pedestal,
		passaportePivo,
		passaporteObjeto,
		terreno,
		agua,
		trilha,
		arvore,
		arvoreSecundaria,
		colmeias,
		abrigo,
		pedras,
		vegetacao,
		yTopoBase,
		yTopoVidro: yTopoBase + VITRINE.alturaVidro,
		yRepousoPassaporteLocal,
		posLuzJanelaMundo,
	};
}

/**
 * Cria uma das 5 peças da A4 isolada (para as capturas 1536×1536 em para-codex/ e validação isolada).
 */
export function criarPecaIsolada(nome: NomePecaIsolada, modoCor: ModoCor): THREE.Object3D {
	switch (nome) {
		case 'arvore':
			return criarArvore({ modoCor });
		case 'colmeia':
			return criarColmeia({ modoCor, nome: 'colmeia-isolada' });
		case 'pedra':
			return criarPedra({ modoCor, escala: 1.0, semente: 'tracefarm/pedra-grande-1', nome: 'pedra-isolada' });
		case 'abrigo':
			return criarAbrigo({ modoCor });
		case 'passaporte': {
			const g = new THREE.Group();
			g.name = 'passaporte-isolado';
			const p = criarPassaporte({ modoCor });
			// Em estudo isolado para Codex, ângulo que revela capa iluminada + abertura de 13° + miolo creme + folha fina #FFE100
			p.rotation.set(-0.08, 0.14, -0.05, 'YXZ');
			g.add(p);
			return g;
		}
	}
}
