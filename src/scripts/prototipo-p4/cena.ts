import * as THREE from 'three';
import { obterPalco, type Palco } from '../palco';
import {
	aplicarEstadoNaCameraPerspectiva,
	avaliarPoseFinal,
	criarQuarto,
	type InstanciaQuarto,
} from '../quarto';
import { assinarBuffersGrupo, criarMiniMundoP4 } from './mini-mundo';
import {
	CONFIG_BASE_P4,
	OBRAS_COMPOSICAO_C,
	type ConfigCenaP4,
	type ModoCameraP4,
} from './parametros';
import {
	criarControladorSombraP4,
	type ControladorSombraP4,
	type EstadoRealSombraP4,
} from './sombra';
import { criarConjuntoVitrinesP4, type ConjuntoVitrinesP4 } from './vitrines';

export interface InfoGpuP4 {
	renderer: string;
	vendor: string;
	isWebGL2: boolean;
	temTimerQueryWebGL2: boolean;
	temFenceSync: boolean;
	temFloatFbo: boolean;
	maxTextureSize: number;
}

export interface InfoMemoriaP4 {
	disponivel: boolean;
	usadaMb: number | null;
	totalMb: number | null;
	limiteMb: number | null;
	geometriasThree: number;
	texturasThree: number;
}

export interface InspecaoCenaP4 {
	config: ConfigCenaP4;
	dprReal: number;
	dprNativo: number;
	larguraCss: number;
	alturaCss: number;
	canvasLarguraPx: number;
	canvasAlturaPx: number;
	declarado: {
		trisQuarto: number;
		chamadasQuarto: number;
		trisVitrines: number;
		chamadasVitrines: number;
		trisMiniMundos: number;
		chamadasMiniMundos: number;
		trisTotal: number;
		chamadasTotal: number;
	};
	desenhado: {
		tris: number;
		chamadas: number;
	};
	erroTrisPct: number;
	erroChamadasPct: number;
	sombraReal: EstadoRealSombraP4;
	gpu: InfoGpuP4;
	memoria: InfoMemoriaP4;
	perdasContexto: number;
	restauracoesContexto: number;
}

export interface CenaP4 {
	readonly palco: Palco;
	readonly quarto: InstanciaQuarto;
	readonly vitrines: ConjuntoVitrinesP4;
	readonly sombra: ControladorSombraP4;
	readonly gpu: InfoGpuP4;
	obterConfig: () => ConfigCenaP4;
	aplicarConfig: (parcial: Partial<ConfigCenaP4>) => InspecaoCenaP4;
	atualizarAnimacao: (tempoS: number) => void;
	desenharUmQuadro: () => { calls: number; triangles: number };
	obterInspecao: () => InspecaoCenaP4;
	obterMemoria: () => InfoMemoriaP4;
	obterPerdasContexto: () => { perdas: number; restauracoes: number };
	testarDeterminismo: (
		trisPorMundo?: number,
		chamadasPorMundo?: number,
	) => { igual: boolean; hash1: string; hash2: string; bytes1: number; bytes2: number };
	destruir: () => void;
}

interface PerformanceComMemoria extends Performance {
	memory?: {
		usedJSHeapSize: number;
		totalJSHeapSize: number;
		jsHeapSizeLimit: number;
	};
}

function lerInfoGpu(renderer: THREE.WebGLRenderer): InfoGpuP4 {
	const gl = renderer.getContext();
	const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
	let rendererStr = String(gl.getParameter(gl.RENDERER) ?? 'desconhecida');
	let vendorStr = String(gl.getParameter(gl.VENDOR) ?? 'desconhecido');

	const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
	if (debugInfo) {
		const unmR = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
		const unmV = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL);
		if (typeof unmR === 'string' && unmR.trim()) rendererStr = unmR;
		if (typeof unmV === 'string' && unmV.trim()) vendorStr = unmV;
	}

	const temTimerQueryWebGL2 = Boolean(
		isWebGL2 && gl.getExtension('EXT_disjoint_timer_query_webgl2'),
	);
	const temFenceSync = Boolean(
		isWebGL2 && typeof (gl as WebGL2RenderingContext).fenceSync === 'function',
	);
	const temFloatFbo = Boolean(
		gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'),
	);
	const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) ?? 0);

	return {
		renderer: rendererStr,
		vendor: vendorStr,
		isWebGL2,
		temTimerQueryWebGL2,
		temFenceSync,
		temFloatFbo,
		maxTextureSize,
	};
}

export function criarCenaP4(canvas: HTMLCanvasElement, configInicial?: Partial<ConfigCenaP4>): CenaP4 {
	const palco = obterPalco(canvas);
	const { renderer } = palco;
	const quarto = criarQuarto({ palco, iniciarNaPoseFinal: true });
	const gpu = lerInfoGpu(renderer);

	// Hemisférica dedicada aos Mini-mundos (os shaders do Quarto ignoram luzes extras da cena)
	const luzHemi = new THREE.HemisphereLight(0xeef4ff, 0xded5c4, 0.78);
	luzHemi.name = 'p4-luz-hemisferica-mundos';
	quarto.scene.add(luzHemi);

	// Mede a linha de base exata do Quarto vazio (sem Mini-mundos nem Vitrines)
	quarto.aplicarPoseFinal(true);
	renderer.shadowMap.autoUpdate = false;
	renderer.shadowMap.needsUpdate = false;
	renderer.render(quarto.scene, quarto.camera);
	const trisQuartoBase = renderer.info.render.triangles;
	const chamadasQuartoBase = renderer.info.render.calls;

	const vitrines = criarConjuntoVitrinesP4(quarto.luz.direcaoNormalizada);
	quarto.scene.add(vitrines.grupoRaiz);

	const sombra = criarControladorSombraP4(quarto);

	let perdasContexto = 0;
	let restauracoesContexto = 0;
	const onLost = (): void => {
		perdasContexto++;
	};
	const onRestored = (): void => {
		restauracoesContexto++;
	};
	canvas.addEventListener('webglcontextlost', onLost, false);
	canvas.addEventListener('webglcontextrestored', onRestored, false);

	let configAtual: ConfigCenaP4 = { ...CONFIG_BASE_P4, ...configInicial };
	let ultimoRenderInfo = { calls: 0, triangles: 0 };
	let ultimoTempoAnimS = 0;

	// Vetores reutilizáveis para a câmera de aproximação (zero alocação por quadro)
	const posCamBase = new THREE.Vector3();
	const posCamAlvo = new THREE.Vector3();
	const olharBase = new THREE.Vector3();
	const olharAlvo = new THREE.Vector3();
	const olharAtual = new THREE.Vector3();
	const dirBase = new THREE.Vector3();

	const resolverDpr = (dprConfig: number): number => {
		if (dprConfig > 0) return Math.max(0.5, Math.min(4, dprConfig));
		return Math.min(Math.max(1, window.devicePixelRatio || 1), 3);
	};

	const aplicarPoseCamera = (modoCamera: ModoCameraP4, tempoS: number): void => {
		const dims = palco.obterDimensoes();
		const estadoBase = avaliarPoseFinal(dims.largura, dims.altura, dims.dpr);
		aplicarEstadoNaCameraPerspectiva(quarto.camera, estadoBase, dims.largura, dims.altura);

		if (modoCamera !== 'aproximacao') return;

		// Trajetória de aproximação do visitante: sai da pose de chegada e aproxima-se da Vitrine
		// principal (TraceFarm), varrendo levemente o olhar para as demais Vitrines e voltando.
		const tf = vitrines.vitrines[0];
		const ciclo = 0.5 - 0.5 * Math.cos((tempoS / 5.2) * Math.PI * 2);
		const suav = ciclo * ciclo * (3 - 2 * ciclo);

		posCamBase.copy(estadoBase.posicao);
		dirBase.set(0, 0, -1).applyQuaternion(estadoBase.quaternion);
		olharBase.copy(posCamBase).addScaledVector(dirBase, 0.85);

		// Ponto de aproximação à frente do vidro da TraceFarm (~1,35 m à frente em escala do Quarto)
		posCamAlvo
			.copy(tf.centroMundo)
			.addScaledVector(tf.normalFrente, 0.25)
			.add(new THREE.Vector3(0.03 * Math.sin(tempoS * 0.9), 0.035, 0));
		olharAlvo.copy(tf.centroMundo).add(new THREE.Vector3(0, 0.01, 0));

		quarto.camera.position.lerpVectors(posCamBase, posCamAlvo, suav);
		olharAtual.lerpVectors(olharBase, olharAlvo, suav);
		quarto.camera.lookAt(olharAtual);
		quarto.camera.updateMatrixWorld(true);
	};

	const desenharUmQuadro = (): { calls: number; triangles: number } => {
		if (palco.estaContextoPerdido()) {
			return { calls: 0, triangles: 0 };
		}
		renderer.shadowMap.autoUpdate = false;
		renderer.shadowMap.needsUpdate = false;
		renderer.render(quarto.scene, quarto.camera);
		ultimoRenderInfo = {
			calls: renderer.info.render.calls,
			triangles: renderer.info.render.triangles,
		};
		return ultimoRenderInfo;
	};

	const atualizarAnimacao = (tempoS: number): void => {
		ultimoTempoAnimS = tempoS;
		aplicarPoseCamera(configAtual.camera, tempoS);
		vitrines.atualizarAnimacao(tempoS, configAtual.animacao === 'um-ativo');
	};

	const obterMemoria = (): InfoMemoriaP4 => {
		const pm = (performance as PerformanceComMemoria).memory;
		return {
			disponivel: Boolean(pm),
			usadaMb: pm ? Number((pm.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
			totalMb: pm ? Number((pm.totalJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
			limiteMb: pm ? Number((pm.jsHeapSizeLimit / (1024 * 1024)).toFixed(2)) : null,
			geometriasThree: renderer.info.memory.geometries,
			texturasThree: renderer.info.memory.textures,
		};
	};

	const obterInspecao = (): InspecaoCenaP4 => {
		const dims = palco.obterDimensoes();
		const declV = vitrines.obterContagemDeclarada();
		const trisTotal = trisQuartoBase + declV.trisVitrines + declV.trisMiniMundos;
		const chamadasTotal = chamadasQuartoBase + declV.chamadasVitrines + declV.chamadasMiniMundos;

		const erroTrisPct = Number(
			((Math.abs(ultimoRenderInfo.triangles - trisTotal) / Math.max(1, trisTotal)) * 100).toFixed(3),
		);
		const erroChamadasPct = Number(
			((Math.abs(ultimoRenderInfo.calls - chamadasTotal) / Math.max(1, chamadasTotal)) * 100).toFixed(3),
		);

		return {
			config: { ...configAtual },
			dprReal: dims.dpr,
			dprNativo: Number((window.devicePixelRatio || 1).toFixed(2)),
			larguraCss: dims.largura,
			alturaCss: dims.altura,
			canvasLarguraPx: canvas.width,
			canvasAlturaPx: canvas.height,
			declarado: {
				trisQuarto: trisQuartoBase,
				chamadasQuarto: chamadasQuartoBase,
				trisVitrines: declV.trisVitrines,
				chamadasVitrines: declV.chamadasVitrines,
				trisMiniMundos: declV.trisMiniMundos,
				chamadasMiniMundos: declV.chamadasMiniMundos,
				trisTotal,
				chamadasTotal,
			},
			desenhado: {
				tris: ultimoRenderInfo.triangles,
				chamadas: ultimoRenderInfo.calls,
			},
			erroTrisPct,
			erroChamadasPct,
			sombraReal: sombra.inspecionar(),
			gpu,
			memoria: obterMemoria(),
			perdasContexto,
			restauracoesContexto,
		};
	};

	const aplicarConfig = (parcial: Partial<ConfigCenaP4>): InspecaoCenaP4 => {
		const anterior = configAtual;
		configAtual = { ...configAtual, ...parcial };

		const precisaReconstruirMundos =
			!vitrines.vitrines[0].miniMundo && configAtual.comMundos
				? true
				: anterior.comMundos !== configAtual.comMundos ||
					anterior.trisPorMundo !== configAtual.trisPorMundo ||
					anterior.chamadasPorMundo !== configAtual.chamadasPorMundo ||
					anterior.sabotagem !== configAtual.sabotagem;

		if (precisaReconstruirMundos) {
			vitrines.reconstruirMiniMundos({
				comMundos: configAtual.comMundos,
				trisPorMundo: configAtual.trisPorMundo,
				chamadasPorMundo: configAtual.chamadasPorMundo,
				sabotagem: configAtual.sabotagem,
			});
		}

		vitrines.definirVidroVisivel(configAtual.vidro);

		const dprAlvo = resolverDpr(configAtual.dpr);
		const w = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth || 1));
		const h = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight || 1));
		palco.fixarDimensoes(w, h, dprAlvo);
		quarto.redimensionar(w, h, dprAlvo);

		// Reaplica sombra (rebake quando geometria ou modo mudou)
		sombra.aplicar(configAtual.sombra, configAtual.sabotagem);

		// Aplica pose da câmera e animação, depois desenha 1 quadro limpo (sem shadow bake) para renderer.info
		atualizarAnimacao(ultimoTempoAnimS);
		desenharUmQuadro();

		return obterInspecao();
	};

	const testarDeterminismo: CenaP4['testarDeterminismo'] = (
		trisPorMundo = configAtual.trisPorMundo,
		chamadasPorMundo = configAtual.chamadasPorMundo,
	) => {
		const g1 = new THREE.Group();
		const g2 = new THREE.Group();
		const m1 = OBRAS_COMPOSICAO_C.map((obra) =>
			criarMiniMundoP4({ obra, trisAlvo: trisPorMundo, chamadasAlvo: chamadasPorMundo }),
		);
		const m2 = OBRAS_COMPOSICAO_C.map((obra) =>
			criarMiniMundoP4({ obra, trisAlvo: trisPorMundo, chamadasAlvo: chamadasPorMundo }),
		);
		for (const item of m1) g1.add(item.grupo);
		for (const item of m2) g2.add(item.grupo);

		const a1 = assinarBuffersGrupo(g1);
		const a2 = assinarBuffersGrupo(g2);

		for (const item of m1) item.destruir();
		for (const item of m2) item.destruir();

		return {
			igual: a1.hash === a2.hash && a1.bytes === a2.bytes && a1.bytes > 0,
			hash1: a1.hash,
			hash2: a2.hash,
			bytes1: a1.bytes,
			bytes2: a2.bytes,
		};
	};

	// Inicializa cena completa com a configuração inicial
	vitrines.reconstruirMiniMundos({
		comMundos: configAtual.comMundos,
		trisPorMundo: configAtual.trisPorMundo,
		chamadasPorMundo: configAtual.chamadasPorMundo,
		sabotagem: configAtual.sabotagem,
	});
	aplicarConfig(configAtual);

	const onWindowResize = (): void => {
		const dprAlvo = resolverDpr(configAtual.dpr);
		const w = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth || 1));
		const h = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight || 1));
		palco.fixarDimensoes(w, h, dprAlvo);
		quarto.redimensionar(w, h, dprAlvo);
		sombra.aplicar(configAtual.sombra, configAtual.sabotagem);
		atualizarAnimacao(ultimoTempoAnimS);
		desenharUmQuadro();
	};
	window.addEventListener('resize', onWindowResize);

	const destruir = (): void => {
		window.removeEventListener('resize', onWindowResize);
		canvas.removeEventListener('webglcontextlost', onLost);
		canvas.removeEventListener('webglcontextrestored', onRestored);
		palco.liberarDimensoes();
		quarto.scene.remove(vitrines.grupoRaiz);
		quarto.scene.remove(luzHemi);
		vitrines.destruir();
		quarto.destruir();
	};

	return {
		palco,
		quarto,
		vitrines,
		sombra,
		gpu,
		obterConfig: () => ({ ...configAtual }),
		aplicarConfig,
		atualizarAnimacao,
		desenharUmQuadro,
		obterInspecao,
		obterMemoria,
		obterPerdasContexto: () => ({
			perdas: perdasContexto,
			restauracoes: restauracoesContexto,
		}),
		testarDeterminismo,
		destruir,
	};
}
