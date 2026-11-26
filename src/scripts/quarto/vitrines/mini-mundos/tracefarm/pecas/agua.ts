import * as THREE from 'three';
import { AGUA_BOLSAO_FRAC, AGUA_FUNDO_FRAC, H, PATAMARES, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import { criarPrismaEstratificado, mesclarGeometrias, pintarConstante } from '../geometria-utils';

export interface OpcoesAgua {
	modoCor: ModoCor;
}

/**
 * Água rasa de nascente como LÂMINA REBAIXADA dentro do bolsão recortado no Patamar 1
 * (canto frente-esquerdo, ~9,5% da planta), em 2 degraus opacos à la Maya Lin (R08).
 * Alinhada rente ao corte do terreno (sem bloco azul saindo para fora): no corte do vidro
 * lê-se uma faixa fina de água (2,6% H) descansando sobre o fundo de terra dos estratos!
 */
export function criarAgua(opcoes: OpcoesAgua): THREE.Object3D {
	const [aguaClaro, aguaMedio, aguaEscuro] = PALETA_V0.aguaNascente;
	const folga = h(0.0008); // 0,08% H > 0,05% H (anti z-fighting com o terreno)

	// Recua 0,6 mm nas paredes internas encostadas no barranco do bolsão; rente ao corte externo (-0,53 / +0,405)
	const bordaXZ: [number, number][] = AGUA_BOLSAO_FRAC.map(([x, z]) => [
		x <= -0.529 ? x * H : x * H - folga,
		z >= 0.404 ? z * H : z * H + folga,
	]);
	const fundoXZ: [number, number][] = AGUA_FUNDO_FRAC.map(([x, z]) => [
		x <= -0.529 ? x * H + folga : x * H,
		z >= 0.404 ? z * H - folga : z * H,
	]);

	// Degrau 1 (lâmina rasa rebaixada: repousa sobre o fundo de terra em 10,4% H até 13,2% H,
	// ficando 2,8% H ABAIXO da grama do Patamar 1 em 16% H!)
	const geoDegrau1 = criarPrismaEstratificado({
		poligonoBaseXZ: bordaXZ,
		yBase: PATAMARES.fundoAgua + folga,
		camadas: [
			{ yTopo: PATAMARES.aguaDegrau1, corLateral: aguaEscuro },
			{ yTopo: PATAMARES.aguaSuperficie, corLateral: aguaMedio },
		],
		corTopo: aguaClaro,
		corBase: aguaEscuro,
	});

	// Degrau 2 (miolo batimétrico opaco levemente mais escuro no canto frente-esquerdo)
	const geoDegrau2 = criarPrismaEstratificado({
		poligonoBaseXZ: fundoXZ,
		yBase: PATAMARES.aguaSuperficie + folga,
		camadas: [{ yTopo: PATAMARES.aguaSuperficie + h(0.0022), corLateral: aguaMedio }],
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
