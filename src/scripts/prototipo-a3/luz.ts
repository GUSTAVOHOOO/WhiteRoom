import * as THREE from 'three';
import { CORES_PALCO, PALETA_V0, type ModoCor } from './paleta';
import { H, h } from './medidas';
import { DIRECAO_SOL } from './geometria-utils';

export interface ConfigLuzPalco {
	modoCor: ModoCor;
	posLuzJanelaMundo: THREE.Vector3;
	yCentroVitrineMundo: number;
	/** Se verdadeiro, oculta piso (para capturas de peça isolada para-codex ou silhueta pura) */
	ocultarPiso?: boolean;
	/** Apenas para a prova de sabotagem do gate: reproduz a regressão VSM da rodada 3a */
	sabotagemVsm?: boolean;
}

export interface ReferenciasLuzPalco {
	grupo: THREE.Group;
	direcional: THREE.DirectionalLight;
	hemisferica: THREE.HemisphereLight;
	pontualJanela: THREE.PointLight;
	piso: THREE.Mesh;
}

/**
 * Iluminação e palco oficiais da A3 (rodada 2 — Item 5):
 * - Igual em ?cor=cinza e ?cor=v0
 * - Sol trazido para a frente: azimute 38° à direita do visitante (+Z), elevação 45° (0,435; 0,707; 0,557)
 * - Preenchimento hemisférico com matiz azulado na sombra (#b0c5dc) calibrado em unidades físicas r187:
 *   -> capa do Passaporte fica a ΔE OKLab <= 0,05 de #27553b
 *   -> frente da base lê como branco (OKLab L >= 0,90) com o topo mais claro que a frente
 *   -> luz da janela reduzida a um halo curto e suave (sem estourar nem lavar a parede caiada)
 */
export function criarLuzEPalco(cena: THREE.Scene, config: ConfigLuzPalco): ReferenciasLuzPalco {
	const grupo = new THREE.Group();
	grupo.name = 'luz-e-palco';

	if (config.modoCor === 'id') {
		cena.background = new THREE.Color('#000000');
	} else {
		cena.background = new THREE.Color(CORES_PALCO.fundo);
	}

	// 1) Sol direcional a 38° à direita, 45° de elevação
	const direcional = new THREE.DirectionalLight('#fffaf2', 2.15);
	direcional.name = 'sol-direcional';
	const distSol = 4.6 * H;
	direcional.position.set(
		DIRECAO_SOL.x * distSol,
		config.yCentroVitrineMundo + DIRECAO_SOL.y * distSol,
		DIRECAO_SOL.z * distSol,
	);
	direcional.target.position.set(0, config.yCentroVitrineMundo, 0);
	direcional.castShadow = config.modoCor !== 'id' && config.modoCor !== 'silhueta';
	// Parâmetros exatos de luz/sombra aprovados na Rodada 2 (PCFShadowMap 2048×2048, frustum 1,95 H, normalBias 0,012)
	direcional.shadow.mapSize.set(2048, 2048);
	direcional.shadow.camera.near = 0.5;
	direcional.shadow.camera.far = 12.0;
	const frustum = config.sabotagemVsm
		? config.yCentroVitrineMundo > 1.0
			? 1.95 * H
			: 1.55 * H
		: 1.95 * H;
	direcional.shadow.camera.left = -frustum;
	direcional.shadow.camera.right = frustum;
	direcional.shadow.camera.top = frustum;
	direcional.shadow.camera.bottom = -frustum;
	direcional.shadow.bias = -0.0004;
	direcional.shadow.normalBias = config.sabotagemVsm ? 0.003 : 0.012;
	if (config.sabotagemVsm) {
		direcional.shadow.radius = 6.2;
		direcional.shadow.blurSamples = 16;
	}
	grupo.add(direcional);
	grupo.add(direcional.target);

	// 2) Hemisférica com preenchimento claro de galeria e sombra com matiz azulado suave
	const hemisferica = new THREE.HemisphereLight('#ffffff', '#afc4dc', 1.85);
	hemisferica.name = 'luz-hemisferica';
	grupo.add(hemisferica);

	// 3) Halo curto e discreto na janela da Casa do Mel (nunca lava a parede caiada!)
	const pontualJanela = new THREE.PointLight(PALETA_V0.luz, 0.026, h(0.18), 2.0);
	pontualJanela.name = 'luz-janela-casa-do-mel';
	pontualJanela.position.copy(config.posLuzJanelaMundo);
	pontualJanela.castShadow = false;
	if (config.ocultarPiso || config.modoCor === 'id' || config.modoCor === 'silhueta') {
		pontualJanela.intensity = 0;
	}
	grupo.add(pontualJanela);

	// Palco: piso plano só para receber a sombra suave da Vitrine
	const geoPiso = new THREE.PlaneGeometry(14, 14);
	const matPiso = new THREE.ShadowMaterial({
		color: CORES_PALCO.sombraChao,
		opacity: config.modoCor === 'cinza' ? 0.15 : 0.13,
	});
	const piso = new THREE.Mesh(geoPiso, matPiso);
	piso.name = 'piso-sombra';
	piso.rotation.x = -Math.PI * 0.5;
	piso.position.y = 0;
	piso.receiveShadow = true;
	piso.visible = !config.ocultarPiso && config.modoCor !== 'id' && config.modoCor !== 'silhueta';
	grupo.add(piso);

	cena.add(grupo);
	return { grupo, direcional, hemisferica, pontualJanela, piso };
}
