import * as THREE from 'three';
import type { InstanciaQuarto } from '../quarto';
import type { ModoSabotagemP4, ModoSombraP4 } from './parametros';

interface UniformesLuzLike {
	uMapaMomentos: { value: THREE.Texture | null };
	uUsarMomentos: { value: number };
}

export interface EstadoRealSombraP4 {
	modoSolicitado: ModoSombraP4;
	modoAplicado: ModoSombraP4;
	shadowMapEnabled: boolean;
	castShadowDirecional: boolean;
	mapWidth: number;
	mapHeight: number;
	usarMomentosUniforme: number;
	temMapaMomentos: boolean;
	tempoBakeMs: number;
}

export interface ControladorSombraP4 {
	aplicar: (modo: ModoSombraP4, sabotagem: ModoSabotagemP4) => EstadoRealSombraP4;
	inspecionar: () => EstadoRealSombraP4;
}

function coletarUniformesQuarto(scene: THREE.Scene): UniformesLuzLike[] {
	const vistos = new Set<UniformesLuzLike>();
	scene.traverse((obj) => {
		if (!(obj instanceof THREE.Mesh)) return;
		const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
		for (const m of mats) {
			const ud = m?.userData as
				| { uniformesQuarto?: UniformesLuzLike; uniformesPisoQuarto?: UniformesLuzLike }
				| undefined;
			if (ud?.uniformesQuarto) vistos.add(ud.uniformesQuarto);
			if (ud?.uniformesPisoQuarto) vistos.add(ud.uniformesPisoQuarto);
		}
	});
	return [...vistos];
}

function marcarMateriaisParaRecompilar(scene: THREE.Scene): void {
	const vistos = new Set<THREE.Material>();
	scene.traverse((obj) => {
		if (!(obj instanceof THREE.Mesh)) return;
		const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
		for (const m of mats) {
			if (m && !vistos.has(m)) {
				vistos.add(m);
				m.needsUpdate = true;
			}
		}
	});
}

/**
 * Alterna a sombra do Quarto (Q1) sem alterar nenhum módulo de produção em src/scripts/quarto/:
 * - 4096-msm: mapa 4096×4096 + pirâmide 4-MSM (padrão Q1)
 * - 2048-sem-msm: mapa 2048×2048 sem momentos (uUsarMomentos = 0)
 * - sem-sombra: shadowMap desativado e shaders recompilados sem USE_SHADOWMAP
 */
export function criarControladorSombraP4(quarto: InstanciaQuarto): ControladorSombraP4 {
	const { palco, scene, camera, luz } = quarto;
	const { renderer } = palco;
	const uniformes = coletarUniformesQuarto(scene);

	let modoSolicitado: ModoSombraP4 = '4096-msm';
	let modoAplicado: ModoSombraP4 = '4096-msm';
	let tempoBakeMs = 0;

	const inspecionar = (): EstadoRealSombraP4 => {
		const sm = luz.direcional.shadow.map;
		const u0 = uniformes[0];
		return {
			modoSolicitado,
			modoAplicado,
			shadowMapEnabled: renderer.shadowMap.enabled,
			castShadowDirecional: luz.direcional.castShadow,
			mapWidth: sm?.width ?? 0,
			mapHeight: sm?.height ?? 0,
			usarMomentosUniforme: u0 ? u0.uUsarMomentos.value : 0,
			temMapaMomentos: Boolean(u0?.uMapaMomentos.value),
			tempoBakeMs,
		};
	};

	const aplicar: ControladorSombraP4['aplicar'] = (modo, sabotagem) => {
		modoSolicitado = modo;

		// Sabotagem intencional: finge que trocou a sombra mas mantém 4096-msm travado
		if (sabotagem === 'sombra-travada') {
			return inspecionar();
		}

		const estavaHabilitada = renderer.shadowMap.enabled;
		const t0 = performance.now();

		if (modo === 'sem-sombra') {
			renderer.shadowMap.enabled = false;
			renderer.shadowMap.autoUpdate = false;
			renderer.shadowMap.needsUpdate = false;
			luz.direcional.castShadow = false;
			if (luz.direcional.shadow.map) {
				luz.direcional.shadow.map.dispose();
				luz.direcional.shadow.map = null;
			}
			for (const u of uniformes) {
				u.uUsarMomentos.value = 0.0;
				u.uMapaMomentos.value = null;
			}
			if (estavaHabilitada) {
				marcarMateriaisParaRecompilar(scene);
			}
			renderer.render(scene, camera);
			modoAplicado = 'sem-sombra';
		} else if (modo === '2048-sem-msm') {
			renderer.shadowMap.enabled = true;
			luz.direcional.castShadow = true;
			if (
				!luz.direcional.shadow.map ||
				luz.direcional.shadow.mapSize.x !== 2048 ||
				luz.direcional.shadow.mapSize.y !== 2048
			) {
				luz.direcional.shadow.map?.dispose();
				luz.direcional.shadow.map = null;
				luz.direcional.shadow.mapSize.set(2048, 2048);
			}
			for (const u of uniformes) {
				u.uUsarMomentos.value = 0.0;
				u.uMapaMomentos.value = null;
			}
			if (!estavaHabilitada) {
				marcarMateriaisParaRecompilar(scene);
			}
			// Atualiza o mapa de profundidade 2048×2048 uma vez (congelado depois, como na produção)
			renderer.shadowMap.autoUpdate = false;
			renderer.shadowMap.needsUpdate = true;
			renderer.render(scene, camera);
			renderer.shadowMap.needsUpdate = false;
			modoAplicado = '2048-sem-msm';
		} else {
			renderer.shadowMap.enabled = true;
			luz.direcional.castShadow = true;
			if (
				!luz.direcional.shadow.map ||
				luz.direcional.shadow.mapSize.x !== 4096 ||
				luz.direcional.shadow.mapSize.y !== 4096
			) {
				luz.direcional.shadow.map?.dispose();
				luz.direcional.shadow.map = null;
				luz.direcional.shadow.mapSize.set(4096, 4096);
			}
			if (!estavaHabilitada) {
				marcarMateriaisParaRecompilar(scene);
			}
			luz.marcarSombraSuja();
			quarto.aplicarPoseFinal(true);
			renderer.shadowMap.autoUpdate = false;
			renderer.shadowMap.needsUpdate = false;
			modoAplicado = '4096-msm';
		}

		tempoBakeMs = Number((performance.now() - t0).toFixed(2));
		return inspecionar();
	};

	return {
		aplicar,
		inspecionar,
	};
}
