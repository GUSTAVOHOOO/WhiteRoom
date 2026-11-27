import gsap from 'gsap';
import * as THREE from 'three';
import { obterPalco, POLITICA_DPR_SPLASH, type CenaPalco } from '../palco';
import { atualizarEnquadramentoCamera, calcularEscalaEnquadramento } from './cena/camera';
import { COSSENO_ELEVACAO, FRUSTUM_CUBO } from './cena/constantes';
import { criarCena } from './cena/cubo';
import { POSICOES_FINAIS } from './cena/pecas';
import type { AnimacaoSplash, CriarAnimacao, OpcoesAnimacaoSplash } from './contrato';

export const DURACAO_SPLASH_S = 2.6;

// Parâmetros base da sombra da T2 (em repouso / escala 1 → idênticos à T2)
const LUZ_DIST_BASE = 4;
const SOMBRA_FRUSTUM_BASE = 0.95;
const SOMBRA_NEAR_BASE = 0.5;
const SOMBRA_FAR_BASE = 9;
const SOMBRA_NORMAL_BIAS_BASE = 0.002;

interface EstadoCoreografia {
	progressoConstrucao: number;
	pulsoLinhas: number;
	wPosT: number;
	rPosT: number;
	qPosT: number;
	sqX: number;
	sqY: number;
	sqZ: number;
	shakeX: number;
	shakeY: number;
	shakeCenaX: number;
	shakeCenaY: number;
}

interface MetricasLayout {
	largura: number;
	altura: number;
	escalaEnquadramento: number;
	pixelsPorUnidade: number;
	wInicio: THREE.Vector3;
	rInicio: THREE.Vector3;
	quartoInicioY: number;
}

export interface TelemetriaPecaPose {
	visivel: boolean;
	posLocal: { x: number; y: number; z: number };
	escala: { x: number; y: number; z: number };
	projComTremorPx: { x: number; y: number };
	projSemTremorPx: { x: number; y: number };
}

export interface TelemetriaPosePecas {
	tempo: number;
	tremorCenaPx: { x: number; y: number };
	tremorQuartoPx: { x: number; y: number };
	pulsoLinhas: number;
	linhasAcompanhamTremorCena: boolean;
	escalaRaiz3D: number;
	w: TelemetriaPecaPose;
	r: TelemetriaPecaPose & {
		malhaSolidoVisivel: boolean;
		malhaCorpoVisivel: boolean;
		malhaLaminaVisivel: boolean;
	};
	quarto: TelemetriaPecaPose;
}

export interface TelemetriaQuadroSplash {
	tempo: number;
	hlrMs: number;
	trabalhoMs: number;
	hlrExecutado: boolean;
}

export interface OpcoesAnimacaoControlavel extends OpcoesAnimacaoSplash {
	loop?: boolean;
	aquecerSincrono?: boolean;
	onQuadro?: (info: TelemetriaQuadroSplash) => void;
	onPassagemCompleta?: () => void;
}

export interface AnimacaoSplashControlavel extends AnimacaoSplash {
	seek(tempoSeg: number): void;
	prepararShadersAsync?: () => Promise<void>;
	_d: () => readonly [
		THREE.Group,
		THREE.OrthographicCamera,
		EstadoCoreografia,
		MetricasLayout,
		THREE.Vector3,
		THREE.Vector3,
		ReturnType<typeof criarCena>['pecas'],
		THREE.Object3D | undefined,
		THREE.Object3D | undefined,
		THREE.Object3D | undefined,
		gsap.core.Timeline,
		number,
		number,
	];
}

function estaTravadoPorTeste(): boolean {
	const params = new URLSearchParams(window.location.search);
	const bruto = params.get('splash') ?? '';
	return bruto
		.split(',')
		.map((item) => item.trim().toLowerCase())
		.includes('travado');
}

function criarEstadoInicial(): EstadoCoreografia {
	return {
		progressoConstrucao: 0,
		pulsoLinhas: 1,
		wPosT: 0,
		rPosT: 0,
		qPosT: 0,
		sqX: 1,
		sqY: 1,
		sqZ: 1,
		shakeX: 0,
		shakeY: 0,
		shakeCenaX: 0,
		shakeCenaY: 0,
	};
}

function resolverSvgLinhas(
	canvas: HTMLCanvasElement,
	opcoes?: OpcoesAnimacaoSplash,
): SVGSVGElement {
	if (opcoes?.svgLinhas) return opcoes.svgLinhas;
	const existente =
		canvas.parentElement?.querySelector<SVGSVGElement>('[data-splash-linhas]') ??
		document.querySelector<SVGSVGElement>('[data-splash-linhas]');
	if (existente) return existente;
	throw new Error('Camada SVG [data-splash-linhas] não encontrada para a splash 3D.');
}

export function criarAnimacaoControlavel(
	canvas: HTMLCanvasElement,
	opcoes?: OpcoesAnimacaoControlavel,
): AnimacaoSplashControlavel {
	const svgLinhas = resolverSvgLinhas(canvas, opcoes);
	const container =
		opcoes?.container ??
		document.querySelector<HTMLElement>('[data-splash-overlay]') ??
		canvas.parentElement ??
		document.documentElement;
	const dprFixo = opcoes?.dpr;

	const cena = criarCena(canvas, svgLinhas);
	const { palco, camera, scene, renderer, luz, pecas, linhas } = cena;

	// Malhas internas do R: `malha-r-solido` (bloco íntegro) durante voo;
	// `malha-r-corpo` + `malha-r-quina` (recorte anti-z-fighting) quando encaixado no W.
	const meshRSolido = pecas.r.getObjectByName('malha-r-solido');
	const meshRCorpo = pecas.r.getObjectByName('malha-r-corpo');
	const meshRLamina = pecas.r.getObjectByName('malha-r-quina');

	// Base ortonormal da câmera ortográfica fixa (nunca gira)
	const camRight = new THREE.Vector3();
	const camUp = new THREE.Vector3();
	const camBack = new THREE.Vector3();
	camera.updateMatrixWorld(true);
	camera.matrixWorld.extractBasis(camRight, camUp, camBack);

	// Hierarquia determinística mantendo as coordenadas locais das peças em [-0.5, +0.5]³:
	// raizCubo (permanece sempre em escala 1 e posição 0)
	//   -> pivoShake (tremor de 2-3 px em espaço de tela)
	//     -> pivoSquash (achatamento ancorado na base y = -0.5)
	//       -> suportePecas (compensa +0.5 → em repouso, matrizWorld é bit-a-bit igual à T2)
	const raizCubo = new THREE.Group();
	raizCubo.name = 'splash-raiz-cubo';

	const pivoShake = new THREE.Group();
	pivoShake.name = 'splash-pivo-shake';

	const pivoSquash = new THREE.Group();
	pivoSquash.name = 'splash-pivo-squash';
	pivoSquash.position.y = -0.5;

	const suportePecas = new THREE.Group();
	suportePecas.name = 'splash-suporte-pecas';
	suportePecas.position.y = 0.5;

	suportePecas.add(pecas.quarto);
	suportePecas.add(pecas.w);
	suportePecas.add(pecas.r);
	pivoSquash.add(suportePecas);
	pivoShake.add(pivoSquash);
	raizCubo.add(pivoShake);
	scene.add(raizCubo);

	const estado: EstadoCoreografia = criarEstadoInicial();
	const layout: MetricasLayout = {
		largura: 1,
		altura: 1,
		escalaEnquadramento: 1,
		pixelsPorUnidade: 1,
		wInicio: new THREE.Vector3(),
		rInicio: new THREE.Vector3(),
		quartoInicioY: 2.5,
	};

	let destruida = false;
	let pecasTransferidas = false;
	let resizeRaf = 0;
	let ultimoHlrMs = 0;
	let ultimoTrabalhoMs = 0;
	let promessaFim: Promise<void> | null = null;
	let resolverFim: (() => void) | null = null;

	let ultimoSombraFrustum = SOMBRA_FRUSTUM_BASE;
	let ultimoSombraFar = SOMBRA_FAR_BASE;

	const concluir = (): void => {
		if (resolverFim) { const resolve = resolverFim; resolverFim = null; resolve(); }
	};

	const garantirPromessa = (): Promise<void> => (promessaFim ??= new Promise<void>((r) => (resolverFim = r)));

	const atualizarSombra = (maxDeslocPeca: number, deslocQuartoY: number): void => {
		const { direcaoNormalizada: dir, direcional } = luz;
		const camSombra = direcional.shadow.camera;
		const parado = maxDeslocPeca <= 1e-4;
		const distLuz = parado ? LUZ_DIST_BASE : LUZ_DIST_BASE + Math.max(0, deslocQuartoY);
		const frustum = parado ? SOMBRA_FRUSTUM_BASE : Math.min(3.6, SOMBRA_FRUSTUM_BASE + maxDeslocPeca * 0.72);
		const far = parado ? SOMBRA_FAR_BASE : distLuz + 5;

		direcional.target.position.copy(raizCubo.position);
		direcional.position.copy(raizCubo.position).addScaledVector(dir, distLuz);
		direcional.target.updateMatrixWorld();
		direcional.shadow.normalBias = SOMBRA_NORMAL_BIAS_BASE;

		if (Math.abs(frustum - ultimoSombraFrustum) > 1e-6 || Math.abs(far - ultimoSombraFar) > 1e-6) {
			camSombra.left = camSombra.bottom = -frustum;
			camSombra.right = camSombra.top = frustum;
			camSombra.near = SOMBRA_NEAR_BASE;
			camSombra.far = far;
			camSombra.updateProjectionMatrix();
			ultimoSombraFrustum = frustum;
			ultimoSombraFar = far;
		}
	};

	const aplicarEstado3D = (): void => {
		const wVis = (pecas.w.visible = estado.wPosT > 1e-6);
		const rVis = (pecas.r.visible = estado.rPosT > 1e-6);
		const qVis = (pecas.quarto.visible = estado.qPosT > 1e-6);

		const wFalta = 1 - estado.wPosT, rFalta = 1 - estado.rPosT, qyOff = layout.quartoInicioY * (1 - estado.qPosT);
		pecas.w.position.copy(POSICOES_FINAIS.w).addScaledVector(layout.wInicio, wFalta);
		pecas.r.position.copy(POSICOES_FINAIS.r).addScaledVector(layout.rInicio, rFalta);
		pecas.quarto.position.set(POSICOES_FINAIS.quarto.x, POSICOES_FINAIS.quarto.y + qyOff, POSICOES_FINAIS.quarto.z);

		const usarRSolido = estado.rPosT < 1 - 1e-6;
		if (meshRSolido && meshRCorpo && meshRLamina) {
			meshRSolido.visible = usarRSolido;
			meshRCorpo.visible = meshRLamina.visible = !usarRSolido;
		}

		pivoSquash.scale.set(estado.sqX, estado.sqY, estado.sqZ);
		pivoShake.position
			.set(0, 0, 0)
			.addScaledVector(camRight, (estado.shakeX + estado.shakeCenaX) / layout.pixelsPorUnidade)
			.addScaledVector(camUp, (estado.shakeY + estado.shakeCenaY) / layout.pixelsPorUnidade);
		raizCubo.updateMatrixWorld(true);

		const maxDesloc = Math.max(
			wVis ? layout.wInicio.length() * wFalta : 0,
			rVis ? layout.rInicio.length() * rFalta : 0,
			qVis ? Math.abs(qyOff) : 0,
		);
		atualizarSombra(maxDesloc, qVis ? qyOff : 0);

		const tremorCenaAtivo = Math.abs(estado.shakeCenaX) > 1e-5 || Math.abs(estado.shakeCenaY) > 1e-5;
		linhas.definirEstadoAnimacao({
			progressoConstrucao: estado.progressoConstrucao,
			progressoPonteW: estado.wPosT,
			pulsoConstrucao: estado.pulsoLinhas,
			matrizConstrucao: tremorCenaAtivo ? pivoShake.matrixWorld : null,
			escalaCubo: layout.escalaEnquadramento,
		});
	};

	const desenhar3DAtual = (): void => {
		if (destruida || palco.estaContextoPerdido()) return;
		renderer.shadowMap.autoUpdate = true;
		renderer.render(scene, camera);
	};

	const renderizarQuadro = (notificar = true): void => {
		if (destruida) return;
		const tIni = performance.now();

		aplicarEstado3D();
		palco.desenharAgora();
		const tHlr = performance.now();
		linhas.atualizar();
		const tFim = performance.now();
		ultimoHlrMs = tFim - tHlr;
		ultimoTrabalhoMs = tFim - tIni;

		if (notificar && opcoes?.onQuadro) {
			opcoes.onQuadro({
				tempo: timeline.time(),
				hlrMs: ultimoHlrMs,
				trabalhoMs: ultimoTrabalhoMs,
				hlrExecutado: true,
			});
		}
	};

	const recalcularLayout = (renderizar = true): void => {
		if (destruida) return;

		const w = Math.max(1, container.clientWidth || window.innerWidth);
		const h = Math.max(1, container.clientHeight || window.innerHeight);
		const escalaEnquadramento = calcularEscalaEnquadramento(w, h);
		const lado = Math.round(Math.min(w, h) * escalaEnquadramento);
		const pixelsPorUnidade = lado / FRUSTUM_CUBO;
		const meiaLargura = (FRUSTUM_CUBO / 2) * (w / lado);
		const meiaAltura = (FRUSTUM_CUBO / 2) * (h / lado);

		layout.largura = w;
		layout.altura = h;
		layout.escalaEnquadramento = escalaEnquadramento;
		layout.pixelsPorUnidade = pixelsPorUnidade;

		const deslocHBase = meiaLargura * 0.85 + 1.15;
		const deslocVBase = meiaAltura + 1.15;
		const razaoVhMax = 0.84;
		const deslocVMin = meiaAltura * 0.78;
		const deslocV = Math.min(deslocVBase, Math.max(deslocVMin, Math.min(deslocVBase, deslocHBase * razaoVhMax)));
		const deslocH = Math.max(deslocHBase, deslocV / razaoVhMax);

		layout.wInicio
			.set(0, 0, 0)
			.addScaledVector(camRight, -deslocH)
			.addScaledVector(camUp, -deslocV);

		layout.rInicio
			.set(0, 0, 0)
			.addScaledVector(camRight, deslocH)
			.addScaledVector(camUp, -deslocV);

		if (layout.rInicio.z > -0.5) {
			const passoBack = (layout.rInicio.z + 0.5) / camBack.z;
			layout.rInicio.addScaledVector(camBack, -passoBack);
		}

		layout.quartoInicioY = (meiaAltura + 1.05) / COSSENO_ELEVACAO;

		const dprReal = dprFixo ?? (window.devicePixelRatio || 1);
		const tetoDpr = Math.min(w, h) <= 500 ? 2 : 3;
		const ratio = Math.min(dprReal, tetoDpr);

		if (dprFixo !== undefined) {
			palco.fixarDimensoes(w, h, ratio);
		} else {
			palco.aplicarTamanho(w, h, ratio);
		}
		atualizarEnquadramentoCamera(camera, w, h, escalaEnquadramento);
		linhas.definirDimensoes(w, h);
		if (renderizar) {
			renderizarQuadro(false);
		}
	};

	// --- Timeline GSAP determinística (0..2,60 s intactos) ---
	const timeline = gsap.timeline({
		paused: true,
		repeat: opcoes?.loop ? -1 : 0,
		repeatDelay: opcoes?.loop ? 0.35 : 0,
		onUpdate: () => {
			renderizarQuadro(true);
		},
		onRepeat: () => {
			opcoes?.onPassagemCompleta?.();
		},
		onComplete: () => {
			renderizarQuadro(true);
			opcoes?.onPassagemCompleta?.();
			concluir();
		},
	});

	timeline.to(estado, { progressoConstrucao: 1, duration: 0.3, ease: 'power2.out' }, 0);

	const addImpactoWR = (k: 'wPosT' | 'rPosT', t0: number, s: number): void => {
		timeline.to(estado, { [k]: 1, duration: 0.35, ease: 'power2.in' }, t0);
		const ti = t0 + 0.35;
		[
			[2.0, 1.4],
			[-1.45, -1.0],
			[0.85, 0.6],
			[-0.4, -0.28],
			[0, 0],
		].forEach(([x, y], i) => {
			timeline.to(estado, { shakeCenaX: x * s, shakeCenaY: y, duration: 0.025, ease: i === 4 ? 'power2.out' : 'none' }, ti + i * 0.025);
		});
		timeline.to(estado, { pulsoLinhas: 1.027, duration: 0.025, ease: 'power2.out' }, ti);
		timeline.to(estado, { pulsoLinhas: 1, duration: 0.11, ease: 'power2.out' }, ti + 0.025);
	};
	addImpactoWR('wPosT', 0.35, 1);
	addImpactoWR('rPosT', 0.9, -1);

	timeline.to(estado, { qPosT: 1, duration: 0.265, ease: 'power4.in' }, 1.6);
	timeline.to(estado, { sqX: 1.03, sqY: 0.93, sqZ: 1.03, duration: 0.035, ease: 'power2.out' }, 1.865);
	timeline.to(estado, { sqX: 1, sqY: 1, sqZ: 1, duration: 0.25, ease: 'elastic.out(1, 0.4)' }, 1.9);

	for (const [x, y, d, t, e] of [
		[2.5, -3.0, 0.035, 1.865, 'none'],
		[-2.2, 2.0, 0.03, 1.9, 'none'],
		[1.4, -1.3, 0.03, 1.93, 'none'],
		[-0.7, 0.6, 0.03, 1.96, 'none'],
		[0, 0, 0.035, 1.99, 'power2.out'],
	] as const) {
		timeline.to(estado, { shakeX: x, shakeY: y, duration: d, ease: e }, t);
	}
	timeline.to(estado, { pulsoLinhas: 1.032, duration: 0.035, ease: 'power2.out' }, 1.865);
	timeline.to(estado, { pulsoLinhas: 1, duration: 0.175, ease: 'power2.out' }, 1.9);
	timeline.set({}, {}, DURACAO_SPLASH_S);

	const cenaPalcoSplash: CenaPalco = {
		nome: 'splash-animacao',
		quadro: () => {
			desenhar3DAtual();
		},
		redimensionar: () => {
			recalcularLayout(true);
		},
		aoRestaurarContexto: () => {
			if (destruida) return;
			renderer.shadowMap.autoUpdate = true;
			renderer.shadowMap.needsUpdate = true;
			renderizarQuadro(false);
		},
		destruir: () => {
			animacao.destruir();
		},
	};
	palco.definirCena(cenaPalcoSplash, {
		redimensionar: false,
		politicaDpr: dprFixo !== undefined ? () => dprFixo : POLITICA_DPR_SPLASH,
	});

	const agendarResize = (): void => {
		if (destruida) return;
		window.cancelAnimationFrame(resizeRaf);
		resizeRaf = window.requestAnimationFrame(() => {
			recalcularLayout();
		});
	};

	const resizeObserver =
		typeof ResizeObserver !== 'undefined' ? new ResizeObserver(agendarResize) : null;
	resizeObserver?.observe(container);

	// Aba oculta no meio da montagem: pausa e retoma exatamente do ponto onde parou, sem salto
	let pausadaPorVisibilidade = false;
	const onVisibilityChange = (): void => {
		if (destruida) return;
		if (document.hidden) {
			if (timeline.isActive() && !timeline.paused()) {
				pausadaPorVisibilidade = true;
				timeline.pause();
			}
		} else if (pausadaPorVisibilidade) {
			pausadaPorVisibilidade = false;
			timeline.resume();
		}
	};
	document.addEventListener('visibilitychange', onVisibilityChange);

	// Aquece o pipeline WebGL (compila shader único das peças + shadow map) enquanto o canvas
	// ainda está oculto (`opacity: 0`), evitando travadas no 1º impacto.
	const prepararCenaAquecimento = (): void => {
		pecas.w.visible = true;
		pecas.r.visible = true;
		pecas.quarto.visible = true;
		if (meshRSolido) meshRSolido.visible = true;
		if (meshRCorpo) meshRCorpo.visible = true;
		if (meshRLamina) meshRLamina.visible = true;
		raizCubo.position.set(0, 0, 0);
		raizCubo.scale.set(1, 1, 1);
		raizCubo.updateMatrixWorld(true);
		atualizarSombra(0, 0);
		renderer.shadowMap.autoUpdate = true;
	};

	const aquecerShaders = (): void => {
		if (palco.estaContextoPerdido()) return;
		prepararCenaAquecimento();
		renderer.render(scene, camera);
	};

	const prepararShadersAsync = async (): Promise<void> => {
		if (destruida || palco.estaContextoPerdido()) return;
		prepararCenaAquecimento();
		await renderer.compileAsync(scene, camera);
		if (destruida || palco.estaContextoPerdido()) return;
		renderer.render(scene, camera);
		renderizarQuadro(false);
		await new Promise<void>((r) => window.requestAnimationFrame(() => r()));
	};

	timeline.pause(0);
	recalcularLayout(false);
	if (opcoes?.aquecerSincrono !== false) {
		aquecerShaders();
		renderizarQuadro(false);
	}

	const seek = (tempoSeg: number): void => {
		if (destruida) return;
		const t = Math.max(0, Math.min(DURACAO_SPLASH_S, tempoSeg));
		timeline.pause(t);
		renderizarQuadro(false);
	};

	const posicionarPoseFinal = (): void => {
		for (const k of ['w', 'r', 'quarto'] as const) {
			pecas[k].visible = true;
			pecas[k].position.copy(POSICOES_FINAIS[k]);
			pecas[k].scale.set(1, 1, 1);
		}
		if (meshRSolido) meshRSolido.visible = false;
		if (meshRCorpo) meshRCorpo.visible = true;
		if (meshRLamina) meshRLamina.visible = true;
		pivoShake.position.set(0, 0, 0);
		pivoSquash.scale.set(1, 1, 1);
		raizCubo.position.set(0, 0, 0);
		raizCubo.scale.set(1, 1, 1);
		raizCubo.updateMatrixWorld(true);
	};

	const animacao: AnimacaoSplashControlavel = {
		duracao: DURACAO_SPLASH_S,

		tocar(): Promise<void> {
			if (estaTravadoPorTeste()) {
				seek(2.4);
				return new Promise<void>(() => {});
			}
			const p = garantirPromessa();
			if (destruida) { concluir(); return p; }
			recalcularLayout();
			timeline.play(0);
			return p;
		},

		seek,
		_d: () => [raizCubo, camera, estado, layout, camRight, camUp, pecas, meshRSolido, meshRCorpo, meshRLamina, timeline, ultimoHlrMs, ultimoTrabalhoMs],

		obterPecasParaAquecimento() {
			posicionarPoseFinal();
			return cena.obterPecasEmprestadas();
		},

		restaurarAposAquecimento() {
			if (destruida) return;
			palco.definirCena(cenaPalcoSplash, {
				redimensionar: false,
				politicaDpr: dprFixo !== undefined ? () => dprFixo : POLITICA_DPR_SPLASH,
			});
			timeline.pause(0);
			recalcularLayout(false);
			renderizarQuadro(false);
		},

		transferirPecas() {
			pecasTransferidas = true;
			document.removeEventListener('visibilitychange', onVisibilityChange);
			window.cancelAnimationFrame(resizeRaf);
			resizeRaf = 0;
			resizeObserver?.disconnect();
			timeline.kill();
			posicionarPoseFinal();
			return cena.transferirPecas();
		},

		destruir(): void {
			if (destruida) return;
			destruida = true;
			document.removeEventListener('visibilitychange', onVisibilityChange);
			window.cancelAnimationFrame(resizeRaf);
			resizeObserver?.disconnect();
			timeline.kill();
			if (!pecasTransferidas && palco.obterCenaAtiva() === cenaPalcoSplash) {
				palco.definirCena(null, { destruirAnterior: false });
			}
			cena.destruir();
			concluir();
		},

		prepararShadersAsync,
	};

	return animacao;
}

export const criarAnimacao: CriarAnimacao = async (
	canvas: HTMLCanvasElement,
	opcoes?: OpcoesAnimacaoSplash,
): Promise<AnimacaoSplash> => {
	obterPalco(canvas);
	await new Promise<void>((r) => window.requestAnimationFrame(() => r()));
	const anim = criarAnimacaoControlavel(canvas, { ...opcoes, aquecerSincrono: false });
	await new Promise<void>((r) => window.requestAnimationFrame(() => r()));
	await anim.prepararShadersAsync?.();
	return anim;
};
