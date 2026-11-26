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
	mapaMomentos: THREE.Texture | null;
	usarMomentos: boolean;
}

export interface OpcoesSombraQuarto {
	tamanhoMapa?: number;
	desativarMomentos?: boolean;
}

export interface InfoSombraQuarto {
	tamanhoMapa: number;
	momentosAtivos: boolean;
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
	precisaAtualizarMomentos: () => boolean;
	compilarMomentosAsync: (renderer: THREE.WebGLRenderer) => Promise<void>;
	atualizarPiramideMomentos: (
		renderer: THREE.WebGLRenderer,
		scene: THREE.Scene,
		camera: THREE.Camera,
	) => void;
	marcarSombraSuja: () => void;
	aplicarOpcoesSombra: (opcoes: OpcoesSombraQuarto) => boolean;
	aoRestaurarContexto: () => void;
	obterContadorAtualizacoesSombra: () => number;
	obterInfoSombra: () => InfoSombraQuarto;
	destruir: () => void;
}

const TAMANHO_MAPA_MOMENTOS = 512;

const VERTEX_QUAD = 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';

// Passe único 4096 → 512: 9 amostras gaussianas 3×3 sobre o depth map geram
// os 4 momentos centrados z' = 2*d - 1 ∈ [-1, 1] e a cadeia de mipmaps em hardware.
const FRAG_EXTRAIR_MOMENTOS =
	'precision highp float;uniform sampler2D tProfundidade;uniform vec2 uPassoSombra;varying vec2 vUv;' +
	'vec4 m(vec2 u){float d=texture2D(tProfundidade,clamp(u,vec2(2e-4),vec2(.9998))).r,z=2.*d-1.,z2=z*z;return vec4(z,z2,z2*z,z2*z2);}' +
	'void main(){vec2 o=uPassoSombra;gl_FragColor=m(vUv)*.25+(m(vUv+vec2(o.x,0.))+m(vUv-vec2(o.x,0.))+m(vUv+vec2(0.,o.y))+m(vUv-vec2(0.,o.y)))*.125+(m(vUv+o)+m(vUv+vec2(-o.x,o.y))+m(vUv+vec2(o.x,-o.y))+m(vUv-o))*.0625;}';

interface MapaMomentosSombra {
	readonly suportado: boolean;
	readonly textura: THREE.Texture | null;
	compilarAsync: (renderer: THREE.WebGLRenderer) => Promise<void>;
	alvo: (renderer: THREE.WebGLRenderer) => THREE.WebGLRenderTarget | null;
	atualizar: (renderer: THREE.WebGLRenderer, depthTex: THREE.Texture) => void;
	tam: (tamanhoMapaSombra: number) => void;
	limpar: (descartar: boolean) => void;
	destruir: () => void;
}

function comAlvoOffscreen(
	renderer: THREE.WebGLRenderer,
	alvo: THREE.WebGLRenderTarget,
	shadow: boolean,
	fn: () => void,
): void {
	const alvoAnt = renderer.getRenderTarget();
	const autoClearAnt = renderer.autoClear;
	const shadowAnt = renderer.shadowMap.enabled;
	const autoUpdAnt = renderer.shadowMap.autoUpdate;
	renderer.autoClear = false;
	renderer.shadowMap.enabled = shadow;
	if (shadow) {
		renderer.shadowMap.autoUpdate = false;
		renderer.shadowMap.needsUpdate = true;
	}
	renderer.setRenderTarget(alvo);
	fn();
	if (shadow) renderer.shadowMap.needsUpdate = false;
	renderer.setRenderTarget(alvoAnt);
	renderer.autoClear = autoClearAnt;
	renderer.shadowMap.enabled = shadowAnt;
	renderer.shadowMap.autoUpdate = autoUpdAnt;
}

function criarMapaMomentosSombra(tamanhoMapaSombra = 4096): MapaMomentosSombra {
	let inicializado = false;
	let suportado = false;
	let rtMomentos: THREE.WebGLRenderTarget | null = null;

	const geomQuad = new THREE.PlaneGeometry(2, 2);
	const camQuad = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

	const passoUv = 2.5 / Math.max(512, tamanhoMapaSombra);
	const matExtrair = new THREE.ShaderMaterial({
		vertexShader: VERTEX_QUAD,
		fragmentShader: FRAG_EXTRAIR_MOMENTOS,
		uniforms: {
			tProfundidade: { value: null },
			// Passo de 2,5 texels do mapa de sombra (pré-filtro suave σ ≈ 2,1 texels antes do mipmap hardware)
			uPassoSombra: { value: new THREE.Vector2(passoUv, passoUv) },
		},
		depthTest: false,
		depthWrite: false,
		toneMapped: false,
	});

	const meshQuad = new THREE.Mesh(geomQuad, matExtrair);
	meshQuad.frustumCulled = false;
	const cenaQuad = new THREE.Scene();
	cenaQuad.add(meshQuad);

	const garantirAlvo = (renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget | null => {
		if (inicializado) return rtMomentos;
		inicializado = true;
		const gl = renderer.getContext();
		const temFloatFbo = Boolean(
			gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'),
		);
		if (!temFloatFbo) {
			suportado = false;
			return null;
		}
		rtMomentos = new THREE.WebGLRenderTarget(TAMANHO_MAPA_MOMENTOS, TAMANHO_MAPA_MOMENTOS, {
			format: THREE.RGBAFormat,
			type: THREE.HalfFloatType,
			minFilter: THREE.LinearMipmapLinearFilter,
			magFilter: THREE.LinearFilter,
			wrapS: THREE.ClampToEdgeWrapping,
			wrapT: THREE.ClampToEdgeWrapping,
			depthBuffer: false,
			stencilBuffer: false,
			generateMipmaps: true,
		});
		rtMomentos.texture.colorSpace = THREE.NoColorSpace;
		suportado = true;
		return rtMomentos;
	};

	const atualizarDeMapa = (renderer: THREE.WebGLRenderer, depthTex: THREE.Texture): void => {
		const alvo = garantirAlvo(renderer);
		if (!alvo) return;
		matExtrair.uniforms.tProfundidade.value = depthTex;
		comAlvoOffscreen(renderer, alvo, false, () => renderer.render(cenaQuad, camQuad));
	};

	const limpar = (descartar: boolean): void => {
		if (descartar) rtMomentos?.dispose();
		rtMomentos = null;
		inicializado = suportado = false;
	};

	const compilarAsync = async (renderer: THREE.WebGLRenderer): Promise<void> => {
		const alvo = garantirAlvo(renderer);
		if (!alvo) return;
		const alvoAnt = renderer.getRenderTarget();
		const shadowAnt = renderer.shadowMap.enabled;
		renderer.shadowMap.enabled = false;
		renderer.setRenderTarget(alvo);
		const p = renderer.compileAsync(cenaQuad, camQuad);
		renderer.setRenderTarget(alvoAnt);
		renderer.shadowMap.enabled = shadowAnt;
		await p;
	};

	return {
		get suportado() {
			return suportado;
		},
		get textura() {
			return rtMomentos?.texture ?? null;
		},
		compilarAsync,
		alvo: garantirAlvo,
		atualizar: atualizarDeMapa,
		tam: (n: number) => {
			const p = 2.5 / Math.max(512, n);
			matExtrair.uniforms.uPassoSombra.value.set(p, p);
		},
		limpar,
		destruir: () => {
			limpar(true);
			geomQuad.dispose();
			matExtrair.dispose();
		},
	};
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

export function clonarEstadoLuz(o: EstadoLuz): EstadoLuz {
	return {
		...o,
		direcaoSol: o.direcaoSol.clone().normalize(),
		corSol: o.corSol.clone(),
		corCeu: o.corCeu.clone(),
		corRebatimento: o.corRebatimento.clone(),
		corCavidade: o.corCavidade.clone(),
	};
}

export function criarControladorLuzQuarto(
	estadoInicial?: EstadoLuz,
	opcoesSombra?: OpcoesSombraQuarto,
): ControladorLuzQuarto {
	let tamanhoMapaSombra = opcoesSombra?.tamanhoMapa ?? 4096;
	let desativarMomentos = opcoesSombra?.desativarMomentos === true;
	const estado = estadoInicial ? clonarEstadoLuz(estadoInicial) : criarEstadoLuzAprovado();
	const direcaoNormalizada = estado.direcaoSol.clone().normalize();

	const direcional = new THREE.DirectionalLight(0xffffff, 1);
	direcional.position.copy(direcaoNormalizada).multiplyScalar(4);
	direcional.target.position.set(0, 0, 0);
	direcional.castShadow = true;
	// Layer 2 exclusiva para atualizar o shadow map antes do passe único de momentos (API pública Three.js)
	direcional.layers.enable(2);
	direcional.shadow.camera.layers.enable(0);
	direcional.shadow.camera.layers.enable(2);

	const camDisparoSombra = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
	camDisparoSombra.layers.set(2);

	const sh = direcional.shadow;
	const sc = sh.camera;
	sh.mapSize.set(tamanhoMapaSombra, tamanhoMapaSombra);
	sc.left = sc.bottom = -0.95;
	sc.right = sc.top = 0.95;
	sc.near = 0.5;
	sc.far = 9;
	sh.bias = -0.0005;
	sh.normalBias = 0.002;
	sc.updateProjectionMatrix();

	let mapaMomentos: MapaMomentosSombra | null = desativarMomentos
		? null
		: criarMapaMomentosSombra(tamanhoMapaSombra);

	let sombraSuja = true;
	let momentosPendentes = !desativarMomentos;
	let ultimaAssinatura = '';
	let atualizacoesSombra = 0;

	const aplicarEstadoLuz = (n: EstadoLuz): void => {
		Object.assign(estado, {
			...n,
			direcaoSol: estado.direcaoSol.copy(n.direcaoSol).normalize(),
			corSol: estado.corSol.copy(n.corSol),
			corCeu: estado.corCeu.copy(n.corCeu),
			corRebatimento: estado.corRebatimento.copy(n.corRebatimento),
			corCavidade: estado.corCavidade.copy(n.corCavidade),
		});
	};

	const marcarSombraSuja = (): void => {
		sombraSuja = true;
		momentosPendentes = !desativarMomentos;
		ultimaAssinatura = '';
	};

	const aplicarOpcoesSombra = (novasOpcoes: OpcoesSombraQuarto): boolean => {
		const novoTamanho = novasOpcoes.tamanhoMapa ?? tamanhoMapaSombra;
		const novoDesativar = novasOpcoes.desativarMomentos ?? desativarMomentos;
		if (novoTamanho === tamanhoMapaSombra && novoDesativar === desativarMomentos) return false;
		if (novoTamanho !== tamanhoMapaSombra) {
			tamanhoMapaSombra = novoTamanho;
			direcional.shadow.map?.dispose();
			direcional.shadow.map = null;
			direcional.shadow.mapSize.set(tamanhoMapaSombra, tamanhoMapaSombra);
			mapaMomentos?.tam(tamanhoMapaSombra);
		}
		if (novoDesativar !== desativarMomentos) {
			desativarMomentos = novoDesativar;
			if (desativarMomentos) mapaMomentos?.limpar(true);
			else if (mapaMomentos) mapaMomentos.tam(tamanhoMapaSombra);
			else mapaMomentos = criarMapaMomentosSombra(tamanhoMapaSombra);
		}
		marcarSombraSuja();
		return true;
	};

	const aoRestaurarContexto = (): void => {
		direcional.shadow.map = null;
		mapaMomentos?.limpar(false);
		marcarSombraSuja();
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

		const lerp = THREE.MathUtils.lerp;
		const frustum = lerp(0.95, 0.78 + 0.78 * e, progressoSol);
		const near = lerp(1.5, 1.9, progressoSol);
		const far = lerp(7.5, 6.1 + 0.6 * e, progressoSol);
		const bias = lerp(-0.0005, -0.00022, progressoSol);
		const normalBias = lerp(0.002, 0.0022, progressoSol);

		const assinatura = [dir.x, dir.y, dir.z, e, progressoSol].map((n) => n.toFixed(6)).join('|');

		// Sombra congelada: só refaz o shadow map (e o mapa de momentos) quando geometria/sol mudam
		renderer.shadowMap.autoUpdate = false;
		if (sombraSuja || assinatura !== ultimaAssinatura) {
			direcional.target.position.set(cx, 0, cz);
			direcional.position.set(cx, 0, cz).addScaledVector(dir, 4.0);
			direcional.target.updateMatrixWorld();

			sc.left = sc.bottom = -frustum;
			sc.right = sc.top = frustum;
			sc.near = near;
			sc.far = far;
			sc.updateProjectionMatrix();

			sh.bias = bias;
			sh.normalBias = normalBias;

			renderer.shadowMap.needsUpdate = true;
			sombraSuja = false;
			momentosPendentes = !desativarMomentos;
			ultimaAssinatura = assinatura;
			atualizacoesSombra++;
		}

		return {
			frustumLargura: frustum * 2,
			alcanceProfundidade: far - near,
			tanRaioSolar: estado.tanRaioSolar,
			mapaMomentos: mapaMomentos?.textura ?? null,
			usarMomentos: Boolean(mapaMomentos?.suportado),
		};
	};

	const atualizarPiramideMomentos: ControladorLuzQuarto['atualizarPiramideMomentos'] = (
		renderer,
		scene,
		_camera,
	) => {
		if (!momentosPendentes || !mapaMomentos) return;
		momentosPendentes = false;

		const alvo = mapaMomentos.alvo(renderer);
		if (!alvo) return;

		// Atualiza apenas o shadow map (camDisparoSombra só enxerga a luz na layer 2, 0 malhas)
		comAlvoOffscreen(renderer, alvo, true, () => renderer.render(scene, camDisparoSombra));

		const depthTex = direcional.shadow.map?.depthTexture ?? null;
		if (depthTex) {
			mapaMomentos.atualizar(renderer, depthTex);
		}
	};

	const destruir = (): void => {
		mapaMomentos?.destruir();
		direcional.shadow.map?.dispose();
		direcional.shadow.map = null;
		direcional.dispose();
	};

	return {
		direcional,
		direcaoNormalizada,
		estado,
		aplicarEstadoLuz,
		atualizar,
		precisaAtualizarMomentos: () => momentosPendentes,
		compilarMomentosAsync: (renderer) => mapaMomentos?.compilarAsync(renderer) ?? Promise.resolve(),
		atualizarPiramideMomentos,
		marcarSombraSuja,
		aplicarOpcoesSombra,
		aoRestaurarContexto,
		obterContadorAtualizacoesSombra: () => atualizacoesSombra,
		obterInfoSombra: () => ({
			tamanhoMapa: tamanhoMapaSombra,
			momentosAtivos: Boolean(mapaMomentos?.suportado),
		}),
		destruir,
	};
}
