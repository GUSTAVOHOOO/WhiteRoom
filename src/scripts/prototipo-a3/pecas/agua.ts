import * as THREE from 'three';
import { AGUA_BORDA_FRAC, AGUA_FUNDO_FRAC, H, PATAMARES, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import { criarPrismaEstratificado, mesclarGeometrias, pintarConstante } from '../geometria-utils';

export interface OpcoesAgua {
	modoCor: ModoCor;
}

/**
 * Água rasa de nascente no canto frente-esquerdo (~9,6% da planta),
 * em 2 degraus opacos à la Maya Lin (R08), sem teal e sem transparência artificial.
 */
export function criarAgua(opcoes: OpcoesAgua): THREE.Object3D {
	const [aguaClaro, aguaMedio, aguaEscuro] = PALETA_V0.aguaNascente;
	const [terraClaro] = PALETA_V0.terraCorte;

	// Leve folga na borda externa do terreno (+0,0006 H) para destacar a lâmina de água no corte frontal/esquerdo
	const eps = h(0.0008);
	const bordaXZ: [number, number][] = AGUA_BORDA_FRAC.map(([x, z]) => [
		x <= -0.529 ? x * H - eps : x * H,
		z >= 0.404 ? z * H + eps : z * H,
	]);
	const fundoXZ: [number, number][] = AGUA_FUNDO_FRAC.map(([x, z]) => [
		x <= -0.529 ? x * H - eps * 1.4 : x * H,
		z >= 0.404 ? z * H + eps * 1.4 : z * H,
	]);

	// Degrau 1 (borda rasa: lâmina plana em y = Patamar 1 + 0,4% H, encostada no corte frontal/esquerdo)
	const yTopo1 = PATAMARES.p1 + h(0.005);
	const geoDegrau1 = criarPrismaEstratificado({
		poligonoBaseXZ: bordaXZ,
		yBase: PATAMARES.p1 - h(0.018),
		camadas: [
			{ yTopo: PATAMARES.p1 - h(0.004), corLateral: terraClaro },
			{ yTopo: yTopo1, corLateral: aguaMedio },
		],
		corTopo: aguaClaro,
		corBase: aguaEscuro,
	});

	// Degrau 2 (miolo levemente mais profundo, 1 lâmina recuada para leitura batimétrica opaca)
	const geoDegrau2 = criarPrismaEstratificado({
		poligonoBaseXZ: fundoXZ,
		yBase: PATAMARES.p1 - h(0.032),
		camadas: [
			{ yTopo: PATAMARES.p1 - h(0.01), corLateral: aguaEscuro },
			{ yTopo: yTopo1 + h(0.0025), corLateral: aguaEscuro },
		],
		corTopo: aguaMedio,
		corBase: aguaEscuro,
	});

	let geoFinal = mesclarGeometrias([geoDegrau1, geoDegrau2]);
	if (opcoes.modoCor === 'id') {
		geoFinal = pintarConstante(geoFinal, CORES_ID.miniMundo);
	}

	const mat = criarMaterialNatureza({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geoFinal, mat);
	mesh.name = 'agua';
	mesh.castShadow = false;
	mesh.receiveShadow = true;
	return mesh;
}
