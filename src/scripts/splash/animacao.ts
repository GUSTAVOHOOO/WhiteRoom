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
	pausar(): void;
	retomar(): void;
	reiniciar(): void;
	estaPausada(): boolean;
	obterTempo(): number;
	redimensionar(): void;
	obterUltimoHlrMs(): number;
	obterUltimoTrabalhoMs(): number;
	obterDimensoes(): { largura: number; altura: number };
	obterPosePecas(): TelemetriaPosePecas;
	prepararShadersAsync?: () => Promise<void>;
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

	const cena = criarCena(canvas, svgLinhas, { registrarNoPalco: false });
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

	// Cache de parâmetros do frustum de sombra para evitar updateProjectionMatrix redundante
	let ultimoSombraFrustum = SOMBRA_FRUSTUM_BASE;
	let ultimoSombraNear = SOMBRA_NEAR_BASE;
	let ultimoSombraFar = SOMBRA_FAR_BASE;

	const concluir = (): void => {
		if (resolverFim) {
			const resolve = resolverFim;
			resolverFim = null;
			resolve();
		}
	};

	const garantirPromessa = (): Promise<void> => {
		if (!promessaFim) {
			promessaFim = new Promise<void>((resolve) => {
				resolverFim = resolve;
			});
		}
		return promessaFim;
	};

	const atualizarSombra = (maxDeslocPeca: number, deslocQuartoY: number): void => {
		const dir = luz.direcaoNormalizada;
		const direcional = luz.direcional;
		const camSombra = direcional.shadow.camera;

		let distLuz: number;
		let frustum: number;
		let near: number;
		let far: number;

		if (maxDeslocPeca <= 1e-4) {
			distLuz = LUZ_DIST_BASE;
			frustum = SOMBRA_FRUSTUM_BASE;
			near = SOMBRA_NEAR_BASE;
			far = SOMBRA_FAR_BASE;
		} else {
			distLuz = LUZ_DIST_BASE + Math.max(0, deslocQuartoY);
			frustum = Math.min(3.6, SOMBRA_FRUSTUM_BASE + maxDeslocPeca * 0.72);
			near = SOMBRA_NEAR_BASE;
			far = distLuz + 5;
		}

		direcional.target.position.copy(raizCubo.position);
		direcional.position.copy(raizCubo.position).addScaledVector(dir, distLuz);
		direcional.target.updateMatrixWorld();
		direcional.shadow.normalBias = SOMBRA_NORMAL_BIAS_BASE;

		if (
			Math.abs(frustum - ultimoSombraFrustum) > 1e-6 ||
			Math.abs(near - ultimoSombraNear) > 1e-6 ||
			Math.abs(far - ultimoSombraFar) > 1e-6
		) {
			camSombra.left = -frustum;
			camSombra.right = frustum;
			camSombra.top = frustum;
			camSombra.bottom = -frustum;
			camSombra.near = near;
			camSombra.far = far;
			camSombra.updateProjectionMatrix();
			ultimoSombraFrustum = frustum;
			ultimoSombraNear = near;
			ultimoSombraFar = far;
		}
	};

	const aplicarEstado3D = (): void => {
		const wVis = estado.wPosT > 1e-6;
		const rVis = estado.rPosT > 1e-6;
		const qVis = estado.qPosT > 1e-6;

		pecas.w.visible = wVis;
		pecas.r.visible = rVis;
		pecas.quarto.visible = qVis;

		// Deslocamento do W: entrada diagonal monotônica do canto inferior esquerdo parando seco na pose final
		const wFalta = 1 - estado.wPosT;
		const wxOff = layout.wInicio.x * wFalta;
		const wyOff = layout.wInicio.y * wFalta;
		const wzOff = layout.wInicio.z * wFalta;
		pecas.w.position.set(
			POSICOES_FINAIS.w.x + wxOff,
			POSICOES_FINAIS.w.y + wyOff,
			POSICOES_FINAIS.w.z + wzOff,
		);
		pecas.w.scale.set(1, 1, 1);

		// Deslocamento do R: entrada diagonal monotônica do canto inferior direito parando seco na pose final
		const rFalta = 1 - estado.rPosT;
		const rxOff = layout.rInicio.x * rFalta;
		const ryOff = layout.rInicio.y * rFalta;
		const rzOff = layout.rInicio.z * rFalta;
		pecas.r.position.set(
			POSICOES_FINAIS.r.x + rxOff,
			POSICOES_FINAIS.r.y + ryOff,
			POSICOES_FINAIS.r.z + rzOff,
		);
		pecas.r.scale.set(1, 1, 1);

		// Alterna entre a malha sólida íntegra (voo) e a malha com encaixe de quina (pose encaixada no W)
		const usarRSolido = estado.rPosT < 1 - 1e-6;
		if (meshRSolido && meshRCorpo && meshRLamina) {
			meshRSolido.visible = usarRSolido;
			meshRCorpo.visible = !usarRSolido;
			meshRLamina.visible = !usarRSolido;
		}

		// Queda reta das Paredes do fundo de cima como peso
		const qyOff = layout.quartoInicioY * (1 - estado.qPosT);
		pecas.quarto.position.set(
			POSICOES_FINAIS.quarto.x,
			POSICOES_FINAIS.quarto.y + qyOff,
			POSICOES_FINAIS.quarto.z,
		);
		pecas.quarto.scale.set(1, 1, 1);

		// Achatamento no impacto das Paredes do fundo ancorado na base (y = -0.5)
		pivoSquash.scale.set(estado.sqX, estado.sqY, estado.sqZ);

		// Tremor em espaço de tela (câmera permanece fixa)
		const totalShakeX = estado.shakeX + estado.shakeCenaX;
		const totalShakeY = estado.shakeY + estado.shakeCenaY;
		const shakeMundoX = totalShakeX / layout.pixelsPorUnidade;
		const shakeMundoY = totalShakeY / layout.pixelsPorUnidade;
		pivoShake.position
			.set(0, 0, 0)
			.addScaledVector(camRight, shakeMundoX)
			.addScaledVector(camUp, shakeMundoY);

		raizCubo.position.set(0, 0, 0);
		raizCubo.scale.set(1, 1, 1);
		raizCubo.updateMatrixWorld(true);

		let maxDesloc = 0;
		if (wVis) maxDesloc = Math.max(maxDesloc, Math.hypot(wxOff, wyOff, wzOff));
		if (rVis) maxDesloc = Math.max(maxDesloc, Math.hypot(rxOff, ryOff, rzOff));
		if (qVis) maxDesloc = Math.max(maxDesloc, Math.abs(qyOff));

		atualizarSombra(maxDesloc, qVis ? qyOff : 0);

		const tremorCenaAtivo =
			Math.abs(estado.shakeCenaX) > 1e-5 || Math.abs(estado.shakeCenaY) > 1e-5;
		const matrizConstrucao = tremorCenaAtivo ? pivoShake.matrixWorld : null;
		linhas.definirEstadoAnimacao({
			progressoConstrucao: estado.progressoConstrucao,
			progressoPonteW: estado.wPosT,
			pulsoConstrucao: estado.pulsoLinhas,
			matrizConstrucao,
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

	// 0,00 - 0,30 s: linhas de construção crescem a partir dos asteriscos dos vértices
	timeline.to(
		estado,
		{
			progressoConstrucao: 1,
			duration: 0.3,
			ease: 'power2.out',
		},
		0,
	);

	// 0,35 - 0,70 s: W acelera do canto inferior esquerdo (`power2.in` = t³) e trava seco na pose final em 0,70 s
	timeline.to(
		estado,
		{
			wPosT: 1,
			duration: 0.35,
			ease: 'power2.in',
		},
		0.35,
	);
	timeline.to(estado, { shakeCenaX: 2.0, shakeCenaY: 1.4, duration: 0.025, ease: 'none' }, 0.7);
	timeline.to(estado, { shakeCenaX: -1.45, shakeCenaY: -1.0, duration: 0.025, ease: 'none' }, 0.725);
	timeline.to(estado, { shakeCenaX: 0.85, shakeCenaY: 0.6, duration: 0.025, ease: 'none' }, 0.75);
	timeline.to(estado, { shakeCenaX: -0.4, shakeCenaY: -0.28, duration: 0.025, ease: 'none' }, 0.775);
	timeline.to(estado, { shakeCenaX: 0, shakeCenaY: 0, duration: 0.025, ease: 'power2.out' }, 0.8);
	timeline.to(estado, { pulsoLinhas: 1.027, duration: 0.025, ease: 'power2.out' }, 0.7);
	timeline.to(estado, { pulsoLinhas: 1, duration: 0.11, ease: 'power2.out' }, 0.725);

	// 0,90 - 1,25 s: R acelera do canto inferior direito (`power2.in` = t³) e trava seco encaixado no W em 1,25 s
	timeline.to(
		estado,
		{
			rPosT: 1,
			duration: 0.35,
			ease: 'power2.in',
		},
		0.9,
	);
	timeline.to(estado, { shakeCenaX: -2.0, shakeCenaY: 1.4, duration: 0.025, ease: 'none' }, 1.25);
	timeline.to(estado, { shakeCenaX: 1.45, shakeCenaY: -1.0, duration: 0.025, ease: 'none' }, 1.275);
	timeline.to(estado, { shakeCenaX: -0.85, shakeCenaY: 0.6, duration: 0.025, ease: 'none' }, 1.3);
	timeline.to(estado, { shakeCenaX: 0.4, shakeCenaY: -0.28, duration: 0.025, ease: 'none' }, 1.325);
	timeline.to(estado, { shakeCenaX: 0, shakeCenaY: 0, duration: 0.025, ease: 'power2.out' }, 1.35);
	timeline.to(estado, { pulsoLinhas: 1.027, duration: 0.025, ease: 'power2.out' }, 1.25);
	timeline.to(estado, { pulsoLinhas: 1, duration: 0.11, ease: 'power2.out' }, 1.275);

	// 1,60 - 1,90 s: Paredes do fundo caem reto de cima como peso e geram impacto com achatamento ~7%
	timeline.to(
		estado,
		{
			qPosT: 1,
			duration: 0.265,
			ease: 'power4.in',
		},
		1.6,
	);
	timeline.to(
		estado,
		{
			sqX: 1.03,
			sqY: 0.93,
			sqZ: 1.03,
			duration: 0.035,
			ease: 'power2.out',
		},
		1.865,
	);
	timeline.to(
		estado,
		{
			sqX: 1,
			sqY: 1,
			sqZ: 1,
			duration: 0.25,
			ease: 'elastic.out(1, 0.4)',
		},
		1.9,
	);

	// Tremor curto amortecido (2-3 px, câmera fixa)
	timeline.to(estado, { shakeX: 2.5, shakeY: -3.0, duration: 0.035, ease: 'none' }, 1.865);
	timeline.to(estado, { shakeX: -2.2, shakeY: 2.0, duration: 0.03, ease: 'none' }, 1.9);
	timeline.to(estado, { shakeX: 1.4, shakeY: -1.3, duration: 0.03, ease: 'none' }, 1.93);
	timeline.to(estado, { shakeX: -0.7, shakeY: 0.6, duration: 0.03, ease: 'none' }, 1.96);
	timeline.to(estado, { shakeX: 0, shakeY: 0, duration: 0.035, ease: 'power2.out' }, 1.99);

	// Pulso radial sutil das linhas de construção no impacto
	timeline.to(estado, { pulsoLinhas: 1.032, duration: 0.035, ease: 'power2.out' }, 1.865);
	timeline.to(estado, { pulsoLinhas: 1, duration: 0.175, ease: 'power2.out' }, 1.9);

	// 2,15 - 2,60 s: pausa com a logo completa e parada (idêntica à pose estática da T2)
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

	const animacao: AnimacaoSplashControlavel = {
		duracao: DURACAO_SPLASH_S,

		tocar(): Promise<void> {
			if (estaTravadoPorTeste()) {
				seek(2.4);
				return new Promise<void>(() => {
					// Simula 3D travado (?splash=travado): nunca resolve; o teto de 8 s encerra.
				});
			}

			const p = garantirPromessa();
			if (destruida) {
				concluir();
				return p;
			}

			recalcularLayout();
			timeline.play(0);
			return p;
		},

		seek,

		pausar(): void {
			if (destruida) return;
			timeline.pause();
		},

		retomar(): void {
			if (destruida) return;
			if (timeline.time() >= DURACAO_SPLASH_S - 1e-4) {
				timeline.restart();
			} else {
				timeline.play();
			}
		},

		reiniciar(): void {
			if (destruida) return;
			timeline.restart();
		},

		estaPausada(): boolean {
			return timeline.paused();
		},

		obterTempo(): number {
			return timeline.time();
		},

		redimensionar(): void {
			recalcularLayout();
		},

		obterUltimoHlrMs(): number {
			return ultimoHlrMs;
		},

		obterUltimoTrabalhoMs(): number {
			return ultimoTrabalhoMs;
		},

		obterDimensoes(): { largura: number; altura: number } {
			return { largura: layout.largura, altura: layout.altura };
		},

		obterPosePecas(): TelemetriaPosePecas {
			raizCubo.updateMatrixWorld(true);
			camera.updateMatrixWorld(true);

			const totalShakeX = estado.shakeX + estado.shakeCenaX;
			const totalShakeY = estado.shakeY + estado.shakeCenaY;
			const shakeMundo = new THREE.Vector3()
				.addScaledVector(camRight, totalShakeX / layout.pixelsPorUnidade)
				.addScaledVector(camUp, totalShakeY / layout.pixelsPorUnidade);

			const projetar = (pontoMundo: THREE.Vector3): { x: number; y: number } => {
				const v = pontoMundo.clone().project(camera);
				return {
					x: Number((((v.x + 1) * 0.5) * layout.largura).toFixed(4)),
					y: Number((((1 - v.y) * 0.5) * layout.altura).toFixed(4)),
				};
			};

			const lerPeca = (grupo: THREE.Object3D): TelemetriaPecaPose => {
				const mundoComTremor = new THREE.Vector3(0, 0, 0).applyMatrix4(grupo.matrixWorld);
				const mundoSemTremor = mundoComTremor.clone().sub(shakeMundo);
				return {
					visivel: grupo.visible,
					posLocal: {
						x: Number(grupo.position.x.toFixed(6)),
						y: Number(grupo.position.y.toFixed(6)),
						z: Number(grupo.position.z.toFixed(6)),
					},
					escala: {
						x: Number(grupo.scale.x.toFixed(6)),
						y: Number(grupo.scale.y.toFixed(6)),
						z: Number(grupo.scale.z.toFixed(6)),
					},
					projComTremorPx: projetar(mundoComTremor),
					projSemTremorPx: projetar(mundoSemTremor),
				};
			};

			const tremorCenaAtivo =
				Math.abs(estado.shakeCenaX) > 1e-5 || Math.abs(estado.shakeCenaY) > 1e-5;

			return {
				tempo: Number(timeline.time().toFixed(4)),
				tremorCenaPx: {
					x: Number(estado.shakeCenaX.toFixed(4)),
					y: Number(estado.shakeCenaY.toFixed(4)),
				},
				tremorQuartoPx: {
					x: Number(estado.shakeX.toFixed(4)),
					y: Number(estado.shakeY.toFixed(4)),
				},
				pulsoLinhas: Number(estado.pulsoLinhas.toFixed(5)),
				linhasAcompanhamTremorCena: tremorCenaAtivo,
				escalaRaiz3D: Number(raizCubo.scale.x.toFixed(6)),
				w: lerPeca(pecas.w),
				r: {
					...lerPeca(pecas.r),
					malhaSolidoVisivel: Boolean(meshRSolido?.visible),
					malhaCorpoVisivel: Boolean(meshRCorpo?.visible),
					malhaLaminaVisivel: Boolean(meshRLamina?.visible),
				},
				quarto: lerPeca(pecas.quarto),
			};
		},

		obterPecasParaAquecimento() {
			pecas.w.visible = true;
			pecas.r.visible = true;
			pecas.quarto.visible = true;
			pecas.w.position.copy(POSICOES_FINAIS.w);
			pecas.r.position.copy(POSICOES_FINAIS.r);
			pecas.quarto.position.copy(POSICOES_FINAIS.quarto);
			pecas.w.scale.set(1, 1, 1);
			pecas.r.scale.set(1, 1, 1);
			pecas.quarto.scale.set(1, 1, 1);
			if (meshRSolido) meshRSolido.visible = false;
			if (meshRCorpo) meshRCorpo.visible = true;
			if (meshRLamina) meshRLamina.visible = true;
			pivoShake.position.set(0, 0, 0);
			pivoSquash.scale.set(1, 1, 1);
			raizCubo.position.set(0, 0, 0);
			raizCubo.scale.set(1, 1, 1);
			raizCubo.updateMatrixWorld(true);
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
			pecas.w.visible = true;
			pecas.r.visible = true;
			pecas.quarto.visible = true;
			pecas.w.position.copy(POSICOES_FINAIS.w);
			pecas.r.position.copy(POSICOES_FINAIS.r);
			pecas.quarto.position.copy(POSICOES_FINAIS.quarto);
			pecas.w.scale.set(1, 1, 1);
			pecas.r.scale.set(1, 1, 1);
			pecas.quarto.scale.set(1, 1, 1);
			if (meshRSolido) meshRSolido.visible = false;
			if (meshRCorpo) meshRCorpo.visible = true;
			if (meshRLamina) meshRLamina.visible = true;
			pivoShake.position.set(0, 0, 0);
			pivoSquash.scale.set(1, 1, 1);
			raizCubo.position.set(0, 0, 0);
			raizCubo.scale.set(1, 1, 1);
			raizCubo.updateMatrixWorld(true);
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
