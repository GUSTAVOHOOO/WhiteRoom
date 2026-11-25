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

const VERTEX_QUAD = /* glsl */ `
varying vec2 vUv;
void main() {
	vUv = position.xy * 0.5 + 0.5;
	gl_Position = vec4( position.xy, 0.0, 1.0 );
}
`;

// Passe único 4096 → 512: 9 amostras gaussianas 3×3 sobre o depth map 4096 geram
// os 4 momentos centrados z' = 2*d - 1 ∈ [-1, 1] e a cadeia de mipmaps em hardware.
const FRAG_EXTRAIR_MOMENTOS = /* glsl */ `
precision highp float;
uniform sampler2D tProfundidade;
uniform vec2 uPassoSombra;
varying vec2 vUv;

vec4 momentosDe(vec2 uv) {
	float d = texture2D( tProfundidade, clamp( uv, vec2( 0.0002 ), vec2( 0.9998 ) ) ).r;
	float z = 2.0 * d - 1.0;
	float z2 = z * z;
	return vec4( z, z2, z2 * z, z2 * z2 );
}

void main() {
	vec2 o = uPassoSombra;
	vec4 soma = momentosDe( vUv ) * 0.25;
	soma += ( momentosDe( vUv + vec2(  o.x, 0.0 ) )
			+ momentosDe( vUv + vec2( -o.x, 0.0 ) )
			+ momentosDe( vUv + vec2( 0.0,  o.y ) )
			+ momentosDe( vUv + vec2( 0.0, -o.y ) ) ) * 0.125;
	soma += ( momentosDe( vUv + vec2(  o.x,  o.y ) )
			+ momentosDe( vUv + vec2( -o.x,  o.y ) )
			+ momentosDe( vUv + vec2(  o.x, -o.y ) )
			+ momentosDe( vUv + vec2( -o.x, -o.y ) ) ) * 0.0625;
	gl_FragColor = soma;
}
`;

interface MapaMomentosSombra {
	readonly suportado: boolean;
	readonly textura: THREE.Texture | null;
	garantirAlvo: (renderer: THREE.WebGLRenderer) => THREE.WebGLRenderTarget | null;
	atualizarDeMapa: (renderer: THREE.WebGLRenderer, depthTex: THREE.Texture) => void;
	atualizarTamanhoMapa: (tamanhoMapaSombra: number) => void;
	liberarAlvo: () => void;
	reiniciarAposPerdaContexto: () => void;
	destruir: () => void;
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

		const alvoAnterior = renderer.getRenderTarget();
		const autoClearAnt = renderer.autoClear;
		const shadowAnt = renderer.shadowMap.enabled;

		renderer.autoClear = false;
		renderer.shadowMap.enabled = false;
		matExtrair.uniforms.tProfundidade.value = depthTex;
		renderer.setRenderTarget(alvo);
		renderer.render(cenaQuad, camQuad);

		renderer.setRenderTarget(alvoAnterior);
		renderer.autoClear = autoClearAnt;
		renderer.shadowMap.enabled = shadowAnt;
	};

	const atualizarTamanhoMapa = (novoTamanho: number): void => {
		const p = 2.5 / Math.max(512, novoTamanho);
		matExtrair.uniforms.uPassoSombra.value.set(p, p);
	};

	const liberarAlvo = (): void => {
		rtMomentos?.dispose();
		rtMomentos = null;
		inicializado = false;
		suportado = false;
	};

	const reiniciarAposPerdaContexto = (): void => {
		// Após perda de contexto WebGL, os handles antigos já foram invalidados pelo navegador;
		// não chamar .dispose() evita avisos de INVALID_OPERATION: delete.
		rtMomentos = null;
		inicializado = false;
		suportado = false;
	};

	const destruir = (): void => {
		rtMomentos?.dispose();
		rtMomentos = null;
		geomQuad.dispose();
		matExtrair.dispose();
		inicializado = false;
		suportado = false;
	};

	return {
		get suportado() {
			return suportado;
		},
		get textura() {
			return rtMomentos?.texture ?? null;
		},
		garantirAlvo,
		atualizarDeMapa,
		atualizarTamanhoMapa,
		liberarAlvo,
		reiniciarAposPerdaContexto,
		destruir,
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

	direcional.shadow.mapSize.set(tamanhoMapaSombra, tamanhoMapaSombra);
	direcional.shadow.camera.left = -0.95;
	direcional.shadow.camera.right = 0.95;
	direcional.shadow.camera.top = 0.95;
	direcional.shadow.camera.bottom = -0.95;
	direcional.shadow.camera.near = 0.5;
	direcional.shadow.camera.far = 9;
	direcional.shadow.bias = -0.0005;
	direcional.shadow.normalBias = 0.002;
	direcional.shadow.camera.updateProjectionMatrix();

	let mapaMomentos: MapaMomentosSombra | null = desativarMomentos
		? null
		: criarMapaMomentosSombra(tamanhoMapaSombra);

	let sombraSuja = true;
	let momentosPendentes = !desativarMomentos;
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
		momentosPendentes = !desativarMomentos;
		ultimaAssinatura = '';
	};

	const aplicarOpcoesSombra = (novasOpcoes: OpcoesSombraQuarto): boolean => {
		const novoTamanho = novasOpcoes.tamanhoMapa ?? tamanhoMapaSombra;
		const novoDesativar =
			novasOpcoes.desativarMomentos !== undefined
				? novasOpcoes.desativarMomentos === true
				: desativarMomentos;
		if (novoTamanho === tamanhoMapaSombra && novoDesativar === desativarMomentos) {
			return false;
		}
		if (novoTamanho !== tamanhoMapaSombra) {
			tamanhoMapaSombra = novoTamanho;
			if (direcional.shadow.map) {
				direcional.shadow.map.dispose();
				direcional.shadow.map = null;
			}
			direcional.shadow.mapSize.set(tamanhoMapaSombra, tamanhoMapaSombra);
			mapaMomentos?.atualizarTamanhoMapa(tamanhoMapaSombra);
		}
		if (novoDesativar && !desativarMomentos) {
			desativarMomentos = true;
			mapaMomentos?.liberarAlvo();
			momentosPendentes = false;
		} else if (!novoDesativar && desativarMomentos) {
			desativarMomentos = false;
			if (!mapaMomentos) {
				mapaMomentos = criarMapaMomentosSombra(tamanhoMapaSombra);
			} else {
				mapaMomentos.atualizarTamanhoMapa(tamanhoMapaSombra);
			}
			momentosPendentes = true;
		}
		marcarSombraSuja();
		return true;
	};

	const aoRestaurarContexto = (): void => {
		// Solta a referência do shadow map perdido para que o Three.js aloque um novo no contexto
		// restaurado sem tentar deletar handles pertencentes ao contexto antigo.
		direcional.shadow.map = null;
		mapaMomentos?.reiniciarAposPerdaContexto();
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

		// Sombra congelada: só refaz o shadow map (e o mapa de momentos) quando geometria/sol mudam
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

		const alvo = mapaMomentos.garantirAlvo(renderer);
		if (!alvo) return;

		// Atualiza apenas o shadow map (camDisparoSombra só enxerga a luz na layer 2, 0 malhas)
		const alvoAnterior = renderer.getRenderTarget();
		const autoClearAnt = renderer.autoClear;
		const shadowAnt = renderer.shadowMap.enabled;
		const autoUpdAnt = renderer.shadowMap.autoUpdate;

		renderer.autoClear = false;
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.autoUpdate = false;
		renderer.shadowMap.needsUpdate = true;
		renderer.setRenderTarget(alvo);
		renderer.render(scene, camDisparoSombra);
		renderer.shadowMap.needsUpdate = false;

		renderer.setRenderTarget(alvoAnterior);
		renderer.autoClear = autoClearAnt;
		renderer.shadowMap.enabled = shadowAnt;
		renderer.shadowMap.autoUpdate = autoUpdAnt;

		const depthTex = direcional.shadow.map?.depthTexture ?? null;
		if (depthTex) {
			mapaMomentos.atualizarDeMapa(renderer, depthTex);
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
