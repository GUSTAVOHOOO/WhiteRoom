import * as THREE from 'three';
import { CORES_PALCO, PALETA_V0, type ModoCor } from './paleta';
import { H, h } from './medidas';

export interface ConfigLuzPalco {
	modoCor: ModoCor;
	posLuzJanelaMundo: THREE.Vector3;
	yCentroVitrineMundo: number;
	/** Se verdadeiro, oculta piso (para capturas de peça isolada para-codex ou silhueta pura) */
	ocultarPiso?: boolean;
}

export interface ReferenciasLuzPalco {
	grupo: THREE.Group;
	direcional: THREE.DirectionalLight;
	hemisferica: THREE.HemisphereLight;
	pontualJanela: THREE.PointLight;
	piso: THREE.Mesh;
}

/**
 * Iluminação e palco oficiais da A3:
 * - Igual em ?cor=cinza e ?cor=v0
 * - 1 DirectionalLight com sombra, vindo de trás e da direita do visitante (0,55; 0,78; 0,30 com visitante em +Z)
 * - 1 HemisphereLight com matiz (céu quente / sombra fria com matiz azulado, L >= 0,18)
 * - 1 PointLight sem sombra na janela da Casa do Mel (#FFF4D2)
 * - Fundo branco quente liso (#FAFAF8) e piso apenas o bastante para receber a sombra.
 */
export function criarLuzEPalco(cena: THREE.Scene, config: ConfigLuzPalco): ReferenciasLuzPalco {
	const grupo = new THREE.Group();
	grupo.name = 'luz-e-palco';

	// Cor de fundo por modo
	if (config.modoCor === 'id') {
		cena.background = new THREE.Color('#000000');
	} else {
		cena.background = new THREE.Color(CORES_PALCO.fundo);
	}

	// 1) Sol direcional oficial (0,55; 0,78; 0,30) vindo de trás e da direita do visitante (+Z)
	// Calibrado em iluminação física Three.js r187 (BRDF difuso / PI):
	// irradiância máx (2,05 + 1,25) / PI ≈ 1,05 => cores 100% fiéis à paleta sem estourar o branco!
	const direcional = new THREE.DirectionalLight('#fff8ec', 2.05);
	direcional.name = 'sol-direcional';
	const distSol = 4.6 * H;
	direcional.position.set(
		0.55 * distSol,
		config.yCentroVitrineMundo + 0.78 * distSol,
		0.3 * distSol,
	);
	direcional.target.position.set(0, config.yCentroVitrineMundo, 0);
	direcional.castShadow = config.modoCor !== 'id' && config.modoCor !== 'silhueta';
	direcional.shadow.mapSize.set(2048, 2048);
	direcional.shadow.camera.near = 0.5;
	direcional.shadow.camera.far = 12.0;
	const frustum = 1.95 * H;
	direcional.shadow.camera.left = -frustum;
	direcional.shadow.camera.right = frustum;
	direcional.shadow.camera.top = frustum;
	direcional.shadow.camera.bottom = -frustum;
	direcional.shadow.bias = -0.0004;
	direcional.shadow.normalBias = 0.012;
	grupo.add(direcional);
	grupo.add(direcional.target);

	// 2) Hemisférica com matiz (sombra com matiz azulado suave, sem cinza morto, L >= 0,18)
	const hemisferica = new THREE.HemisphereLight('#fff6e8', '#6883a3', 1.22);
	hemisferica.name = 'luz-hemisferica';
	grupo.add(hemisferica);

	// 3) Luz pontual curta sem sombra na janela da Casa do Mel (#FFF4D2 — desligada em peças isoladas!)
	const pontualJanela = new THREE.PointLight(PALETA_V0.luz, 0.11, h(0.45), 2.0);
	pontualJanela.name = 'luz-janela-casa-do-mel';
	pontualJanela.position.copy(config.posLuzJanelaMundo);
	pontualJanela.castShadow = false;
	if (config.ocultarPiso || config.modoCor === 'id' || config.modoCor === 'silhueta') {
		pontualJanela.intensity = 0;
	}
	grupo.add(pontualJanela);

	// Palco: piso plano limpo só para receber a sombra suave no chão (sem recriar o Quarto)
	const geoPiso = new THREE.PlaneGeometry(14, 14);
	const matPiso = new THREE.ShadowMaterial({
		color: CORES_PALCO.sombraChao,
		opacity: config.modoCor === 'cinza' ? 0.16 : 0.14,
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
