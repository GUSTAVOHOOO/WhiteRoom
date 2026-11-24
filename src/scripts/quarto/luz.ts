import * as THREE from 'three';
import { calcularDirecaoSolFinal, PARAMETROS_QUARTO } from './parametros';

/**
 * Contrato único de iluminação do Quarto, pronto para a hora do dia (Q7):
 * cor, intensidade e direção do sol, céu, rebatimento do piso e cavidade podem mudar a cada quadro.
 */
export interface EstadoLuz {
	direcaoSol: THREE.Vector3;
	corSol: THREE.Color;
	intensidadeSol: number;
	corCeu: THREE.Color;
	intensidadeCeu: number;
	corRebatimento: THREE.Color;
	intensidadeRebatimento: number;
	corCavidade: THREE.Color;
	tanRaioSolar: number;
}

export interface ParametrosSombraQuarto {
	frustumLargura: number;
	alcanceProfundidade: number;
	tanRaioSolar: number;
}

export interface ControladorLuzQuarto {
	readonly direcional: THREE.DirectionalLight;
	readonly direcaoNormalizada: THREE.Vector3;
	readonly estado: EstadoLuz;
	aplicarEstadoLuz: (novoEstado: EstadoLuz) => void;
	atualizar: (opts: {
		renderer: THREE.WebGLRenderer;
		expansaoQuarto: number;
		progressoSol: number;
		direcaoSol?: THREE.Vector3;
	}) => ParametrosSombraQuarto;
	marcarSombraSuja: () => void;
	obterContadorAtualizacoesSombra: () => number;
	destruir: () => void;
}

export function criarEstadoLuzAprovado(direcaoSol?: THREE.Vector3): EstadoLuz {
	const dir = (direcaoSol ? direcaoSol.clone() : calcularDirecaoSolFinal()).normalize();
	return {
		direcaoSol: dir,
		corSol: new THREE.Color().setRGB(1.18, 1.07, 0.88),
		intensidadeSol: 0.48,
		corCeu: new THREE.Color().setRGB(0.81, 0.89, 1.03),
		intensidadeCeu: 0.44,
		corRebatimento: new THREE.Color().setRGB(1.1, 1.0, 0.85),
		intensidadeRebatimento: 0.27,
		corCavidade: new THREE.Color().setRGB(0.44, 0.47, 0.515),
		tanRaioSolar: PARAMETROS_QUARTO.tanRaioSolarPcss,
	};
}

export function clonarEstadoLuz(origem: EstadoLuz): EstadoLuz {
	return {
		direcaoSol: origem.direcaoSol.clone().normalize(),
		corSol: origem.corSol.clone(),
		intensidadeSol: origem.intensidadeSol,
		corCeu: origem.corCeu.clone(),
		intensidadeCeu: origem.intensidadeCeu,
		corRebatimento: origem.corRebatimento.clone(),
		intensidadeRebatimento: origem.intensidadeRebatimento,
		corCavidade: origem.corCavidade.clone(),
		tanRaioSolar: origem.tanRaioSolar,
	};
}

export function criarControladorLuzQuarto(estadoInicial?: EstadoLuz): ControladorLuzQuarto {
	const estado = estadoInicial ? clonarEstadoLuz(estadoInicial) : criarEstadoLuzAprovado();
	const direcaoNormalizada = estado.direcaoSol.clone().normalize();

	const direcional = new THREE.DirectionalLight(0xffffff, 1);
	direcional.position.copy(direcaoNormalizada).multiplyScalar(4);
	direcional.target.position.set(0, 0, 0);
	direcional.castShadow = true;

	direcional.shadow.mapSize.set(4096, 4096);
	direcional.shadow.camera.left = -0.95;
	direcional.shadow.camera.right = 0.95;
	direcional.shadow.camera.top = 0.95;
	direcional.shadow.camera.bottom = -0.95;
	direcional.shadow.camera.near = 0.5;
	direcional.shadow.camera.far = 9;
	direcional.shadow.bias = -0.0005;
	direcional.shadow.normalBias = 0.002;
	direcional.shadow.camera.updateProjectionMatrix();

	let sombraSuja = true;
	let ultimaAssinatura = '';
	let atualizacoesSombra = 0;

	const aplicarEstadoLuz = (novoEstado: EstadoLuz): void => {
		estado.direcaoSol.copy(novoEstado.direcaoSol).normalize();
		estado.corSol.copy(novoEstado.corSol);
		estado.intensidadeSol = novoEstado.intensidadeSol;
		estado.corCeu.copy(novoEstado.corCeu);
		estado.intensidadeCeu = novoEstado.intensidadeCeu;
		estado.corRebatimento.copy(novoEstado.corRebatimento);
		estado.intensidadeRebatimento = novoEstado.intensidadeRebatimento;
		estado.corCavidade.copy(novoEstado.corCavidade);
		estado.tanRaioSolar = novoEstado.tanRaioSolar;
	};

	const marcarSombraSuja = (): void => {
		sombraSuja = true;
		ultimaAssinatura = '';
	};

	const atualizar: ControladorLuzQuarto['atualizar'] = ({
		renderer,
		expansaoQuarto,
		progressoSol,
		direcaoSol,
	}) => {
		if (direcaoSol) {
			estado.direcaoSol.copy(direcaoSol).normalize();
		}
		const dir = estado.direcaoSol;
		direcaoNormalizada.copy(dir);

		const e = Math.max(0, expansaoQuarto);
		const cx = -e * 0.5;
		const cz = -e * 0.5;

		const frustumFim = 0.78 + 0.78 * e;
		const frustum = THREE.MathUtils.lerp(0.95, frustumFim, progressoSol);
		const near = THREE.MathUtils.lerp(1.5, 1.9, progressoSol);
		const far = THREE.MathUtils.lerp(7.5, 6.1 + 0.6 * e, progressoSol);
		const bias = THREE.MathUtils.lerp(-0.0005, -0.00022, progressoSol);
		const normalBias = THREE.MathUtils.lerp(0.002, 0.0022, progressoSol);

		const assinatura = [
			dir.x.toFixed(6),
			dir.y.toFixed(6),
			dir.z.toFixed(6),
			e.toFixed(6),
			progressoSol.toFixed(6),
		].join('|');

		// Sombra congelada: só refaz o shadow map quando geometria/sol mudam ou contexto é restaurado
		renderer.shadowMap.autoUpdate = false;
		if (sombraSuja || assinatura !== ultimaAssinatura) {
			direcional.target.position.set(cx, 0, cz);
			direcional.position.set(cx, 0, cz).addScaledVector(dir, 4.0);
			direcional.target.updateMatrixWorld();

			const sc = direcional.shadow.camera;
			sc.left = -frustum;
			sc.right = frustum;
			sc.top = frustum;
			sc.bottom = -frustum;
			sc.near = near;
			sc.far = far;
			sc.updateProjectionMatrix();

			direcional.shadow.bias = bias;
			direcional.shadow.normalBias = normalBias;

			renderer.shadowMap.needsUpdate = true;
			sombraSuja = false;
			ultimaAssinatura = assinatura;
			atualizacoesSombra++;
		}

		return {
			frustumLargura: frustum * 2,
			alcanceProfundidade: far - near,
			tanRaioSolar: estado.tanRaioSolar,
		};
	};

	const destruir = (): void => {
		direcional.shadow.map?.dispose();
		direcional.dispose();
	};

	return {
		direcional,
		direcaoNormalizada,
		estado,
		aplicarEstadoLuz,
		atualizar,
		marcarSombraSuja,
		obterContadorAtualizacoesSombra: () => atualizacoesSombra,
		destruir,
	};
}
