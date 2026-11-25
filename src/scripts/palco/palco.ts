import * as THREE from 'three';
import type {
	CenaPalco,
	ContextoPalco,
	EstatisticasPalco,
	OpcoesDefinirCena,
	Palco,
	PoliticaDpr,
} from './tipos';

export const POLITICA_DPR_PADRAO: PoliticaDpr = (_largura, _altura, dprDispositivo) =>
	Math.min(Math.max(1, dprDispositivo || 1), 3);

export const POLITICA_DPR_SPLASH: PoliticaDpr = (largura, altura, dprDispositivo) => {
	const teto = Math.min(largura, altura) <= 500 ? 2 : 3;
	return Math.min(Math.max(1, dprDispositivo || 1), teto);
};

export class ErroSemWebGL extends Error {
	constructor(mensagem = 'Contexto WebGL2 indisponível neste dispositivo.') {
		super(mensagem);
		this.name = 'ErroSemWebGL';
	}
}

const instanciasPorCanvas = new WeakMap<HTMLCanvasElement, Palco>();
const SIMBOLO_PALCO = Symbol.for('wr.palco');
let contadorContextosPalco = 0;

function configurarRendererPadrao(renderer: THREE.WebGLRenderer): void {
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.NoToneMapping;
	renderer.setClearColor(0x000000, 0);
	renderer.autoClear = true;
	renderer.autoClearStencil = true;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.BasicShadowMap;
}

function criarInstanciaPalco(canvas: HTMLCanvasElement): Palco {
	const attrs: WebGLContextAttributes = {
		alpha: true,
		depth: true,
		stencil: true,
		antialias: true,
		premultipliedAlpha: true,
		preserveDrawingBuffer: false,
		powerPreference: 'high-performance',
		failIfMajorPerformanceCaveat: false,
	};
	const gl = canvas.getContext('webgl2', attrs);
	if (!gl) {
		throw new ErroSemWebGL();
	}

	const renderer = new THREE.WebGLRenderer({
		canvas,
		context: gl,
		antialias: true,
		alpha: true,
		stencil: true,
		powerPreference: 'high-performance',
	});
	configurarRendererPadrao(renderer);

	let cenaAtiva: CenaPalco | null = null;
	let politicaDpr: PoliticaDpr = POLITICA_DPR_PADRAO;
	let dimensoesFixas: { largura: number; altura: number; dpr: number } | null = null;

	let larguraAtual = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth || 1));
	let alturaAtual = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight || 1));
	let dprAtual = politicaDpr(larguraAtual, alturaAtual, window.devicePixelRatio || 1);

	let rafQuadro = 0;
	let rafResize = 0;
	let modoContinuo = false;
	let quadroPendente = false;
	let contextoPerdido = false;
	let emPagehide = false;
	let pausado = false;
	let redimensionamentoPendente = false;
	let restauracaoPendente = false;
	const contextoId = ++contadorContextosPalco;
	let quadrosDesenhados = 0;
	let perdasContexto = 0;
	let restauracoesContexto = 0;

	const podeDesenhar = (): boolean => !pausado && !contextoPerdido && !emPagehide && !document.hidden;

	const cancelarRafQuadro = (): void => {
		if (rafQuadro !== 0) {
			window.cancelAnimationFrame(rafQuadro);
			rafQuadro = 0;
		}
	};

	const aplicarTamanhoRenderer = (w: number, h: number, dpr: number): void => {
		larguraAtual = Math.max(1, Math.round(w));
		alturaAtual = Math.max(1, Math.round(h));
		dprAtual = Math.max(0.5, dpr);
		if (!contextoPerdido) {
			renderer.setPixelRatio(dprAtual);
			renderer.setSize(larguraAtual, alturaAtual, false);
		}
	};

	const contexto: ContextoPalco = {
		get renderer() {
			return renderer;
		},
		get canvas() {
			return canvas;
		},
		get largura() {
			return larguraAtual;
		},
		get altura() {
			return alturaAtual;
		},
		get dpr() {
			return dprAtual;
		},
		pedirQuadro: () => pedirQuadro(),
		desenharAgora: (tempoMs?: number) => desenharAgora(tempoMs),
		iniciarContinuo: () => iniciarContinuo(),
		pararContinuo: () => pararContinuo(),
	};

	const executarQuadro = (tempoMs: number): void => {
		if (!cenaAtiva || pausado || contextoPerdido || emPagehide) return;
		quadrosDesenhados += 1;
		cenaAtiva.quadro(tempoMs, contexto);
	};

	const agendarRaf = (): void => {
		if (rafQuadro !== 0 || !cenaAtiva || !podeDesenhar()) return;
		rafQuadro = window.requestAnimationFrame(tick);
	};

	const tick = (tempoMs: number): void => {
		rafQuadro = 0;
		if (!cenaAtiva || !podeDesenhar()) return;

		const deveDesenhar = quadroPendente || modoContinuo;
		quadroPendente = false;

		if (deveDesenhar) {
			executarQuadro(tempoMs);
		}

		if ((modoContinuo || quadroPendente) && cenaAtiva && podeDesenhar()) {
			agendarRaf();
		}
	};

	const pedirQuadro = (): void => {
		if (!cenaAtiva) return;
		quadroPendente = true;
		agendarRaf();
	};

	const desenharAgora = (tempoMs = performance.now()): void => {
		if (!cenaAtiva || pausado || contextoPerdido || emPagehide) return;
		quadroPendente = false;
		executarQuadro(tempoMs);
	};

	const iniciarContinuo = (): void => {
		modoContinuo = true;
		agendarRaf();
	};

	const pararContinuo = (): void => {
		modoContinuo = false;
		if (!quadroPendente) {
			cancelarRafQuadro();
		}
	};

	const limparTela = (): void => {
		if (contextoPerdido) return;
		renderer.setClearColor(0x000000, 0);
		renderer.clear(true, true, true);
	};

	const redimensionarAgora = (
		largura?: number,
		altura?: number,
		dprForcado?: number,
	): void => {
		if (dimensoesFixas && largura === undefined && altura === undefined && dprForcado === undefined) {
			aplicarTamanhoRenderer(dimensoesFixas.largura, dimensoesFixas.altura, dimensoesFixas.dpr);
		} else {
			const w = Math.max(
				1,
				Math.round(largura ?? (canvas.clientWidth || window.innerWidth || 1)),
			);
			const h = Math.max(
				1,
				Math.round(altura ?? (canvas.clientHeight || window.innerHeight || 1)),
			);
			const dpr =
				dprForcado !== undefined
					? Math.max(0.5, dprForcado)
					: politicaDpr(w, h, window.devicePixelRatio || 1);
			aplicarTamanhoRenderer(w, h, dpr);
		}

		if (cenaAtiva) {
			cenaAtiva.redimensionar(larguraAtual, alturaAtual, dprAtual);
		}
	};

	const agendarResize = (): void => {
		if (dimensoesFixas || !cenaAtiva) return;
		if (pausado) {
			redimensionamentoPendente = true;
			return;
		}
		if (rafResize !== 0) window.cancelAnimationFrame(rafResize);
		rafResize = window.requestAnimationFrame(() => {
			rafResize = 0;
			if (dimensoesFixas || !cenaAtiva) return;
			if (pausado) {
				redimensionamentoPendente = true;
				return;
			}
			redimensionarAgora();
			pedirQuadro();
		});
	};

	const pausar = (): void => {
		if (pausado) return;
		pausado = true;
		cancelarRafQuadro();
		if (rafResize !== 0) {
			window.cancelAnimationFrame(rafResize);
			rafResize = 0;
		}
	};

	const retomar = (): void => {
		if (!pausado) return;
		pausado = false;
		if (!cenaAtiva || contextoPerdido || emPagehide) return;

		if (restauracaoPendente) {
			restauracaoPendente = false;
			redimensionamentoPendente = false;
			configurarRendererPadrao(renderer);
			if (!dimensoesFixas) {
				redimensionarAgora();
			} else {
				renderer.setPixelRatio(dprAtual);
				renderer.setSize(larguraAtual, alturaAtual, false);
			}
			cenaAtiva.aoRestaurarContexto?.();
			cenaAtiva.redimensionar(larguraAtual, alturaAtual, dprAtual);
			desenharAgora();
		} else {
			const cw = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth || 1));
			const ch = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight || 1));
			const dprAlvo = politicaDpr(cw, ch, window.devicePixelRatio || 1);
			if (
				redimensionamentoPendente ||
				(!dimensoesFixas &&
					(cw !== larguraAtual || ch !== alturaAtual || Math.abs(dprAlvo - dprAtual) > 1e-4))
			) {
				redimensionamentoPendente = false;
				redimensionarAgora();
			}
			desenharAgora();
		}

		if (modoContinuo) {
			agendarRaf();
		}
	};

	const fixarDimensoes = (largura: number, altura: number, dpr: number): void => {
		dimensoesFixas = {
			largura: Math.max(1, Math.round(largura)),
			altura: Math.max(1, Math.round(altura)),
			dpr: Math.max(0.5, dpr),
		};
		aplicarTamanhoRenderer(dimensoesFixas.largura, dimensoesFixas.altura, dimensoesFixas.dpr);
	};

	const liberarDimensoes = (): void => {
		dimensoesFixas = null;
	};

	const definirPoliticaDpr = (politica: PoliticaDpr): void => {
		politicaDpr = politica;
	};

	const definirCena = (novaCena: CenaPalco | null, opcoes?: OpcoesDefinirCena): void => {
		const anterior = cenaAtiva;
		const destruirAnterior = opcoes?.destruirAnterior ?? true;

		pararContinuo();
		quadroPendente = false;
		cancelarRafQuadro();
		cenaAtiva = null;

		if (anterior && anterior !== novaCena && destruirAnterior) {
			anterior.destruir();
		}

		if (!novaCena) {
			dimensoesFixas = null;
			politicaDpr = POLITICA_DPR_PADRAO;
			renderer.shadowMap.autoUpdate = true;
			limparTela();
			return;
		}

		if (opcoes?.politicaDpr) {
			politicaDpr = opcoes.politicaDpr;
		} else {
			politicaDpr = POLITICA_DPR_PADRAO;
		}

		cenaAtiva = novaCena;
		if (opcoes?.redimensionar !== false) {
			redimensionarAgora();
		}
	};

	// --- Eventos de ciclo de vida do navegador e do contexto WebGL ---
	const onVisibilityChange = (): void => {
		if (document.hidden) {
			cancelarRafQuadro();
			return;
		}
		if (pausado) {
			restauracaoPendente = true;
			return;
		}
		if (cenaAtiva) {
			if (modoContinuo || quadroPendente) {
				agendarRaf();
			} else if (!contextoPerdido && !emPagehide) {
				pedirQuadro();
			}
		}
	};

	const onPageHide = (): void => {
		emPagehide = true;
		cancelarRafQuadro();
	};

	const onPageShow = (event: PageTransitionEvent): void => {
		emPagehide = false;
		if (!cenaAtiva) return;
		if (pausado) {
			if (event.persisted) {
				restauracaoPendente = true;
			}
			return;
		}
		if (event.persisted) {
			if (!dimensoesFixas) {
				redimensionarAgora();
			}
			cenaAtiva.aoRestaurarContexto?.();
			pedirQuadro();
		} else if (modoContinuo || quadroPendente) {
			agendarRaf();
		}
	};

	const onContextLost = (event: Event): void => {
		event.preventDefault();
		contextoPerdido = true;
		perdasContexto += 1;
		cancelarRafQuadro();
	};

	const onContextRestored = (): void => {
		contextoPerdido = false;
		restauracoesContexto += 1;
		configurarRendererPadrao(renderer);
		renderer.setPixelRatio(dprAtual);
		renderer.setSize(larguraAtual, alturaAtual, false);
		if (pausado) {
			restauracaoPendente = true;
			return;
		}
		if (cenaAtiva) {
			cenaAtiva.aoRestaurarContexto?.();
			cenaAtiva.redimensionar(larguraAtual, alturaAtual, dprAtual);
			desenharAgora();
		}
	};

	document.addEventListener('visibilitychange', onVisibilityChange);
	window.addEventListener('pagehide', onPageHide);
	window.addEventListener('pageshow', onPageShow);
	window.addEventListener('resize', agendarResize);
	window.addEventListener('orientationchange', agendarResize);
	window.visualViewport?.addEventListener('resize', agendarResize);
	canvas.addEventListener('webglcontextlost', onContextLost, false);
	canvas.addEventListener('webglcontextrestored', onContextRestored, false);

	if (typeof ResizeObserver !== 'undefined') {
		const observer = new ResizeObserver(agendarResize);
		observer.observe(canvas);
	}

	aplicarTamanhoRenderer(larguraAtual, alturaAtual, dprAtual);

	const obterEstatisticas = (): EstatisticasPalco => ({
		contextoId,
		quadrosDesenhados,
		perdasContexto,
		restauracoesContexto,
		pausado,
	});

	return {
		renderer,
		canvas,
		obterCenaAtiva: () => cenaAtiva,
		obterDimensoes: () => ({ largura: larguraAtual, altura: alturaAtual, dpr: dprAtual }),
		estaContextoPerdido: () => contextoPerdido,
		estaPausado: () => pausado,
		pausar,
		retomar,
		obterEstatisticas,
		definirCena,
		definirPoliticaDpr,
		redimensionarAgora,
		aplicarTamanho: aplicarTamanhoRenderer,
		fixarDimensoes,
		liberarDimensoes,
		pedirQuadro,
		desenharAgora,
		iniciarContinuo,
		pararContinuo,
		limparTela,
	};
}

export function obterPalcoExistente(canvas?: HTMLCanvasElement): Palco | null {
	const alvo = canvas ?? document.querySelector<HTMLCanvasElement>('[data-palco]');
	if (!alvo) return null;
	return instanciasPorCanvas.get(alvo) ?? null;
}

export function obterCanvasPalco(): HTMLCanvasElement {
	const canvas = document.querySelector<HTMLCanvasElement>('[data-palco]');
	if (!canvas) {
		throw new Error('Canvas do palco ([data-palco]) não encontrado no DOM.');
	}
	return canvas;
}

export function obterPalco(canvas?: HTMLCanvasElement): Palco {
	const alvo = canvas ?? obterCanvasPalco();
	const existente = instanciasPorCanvas.get(alvo);
	if (existente) return existente;
	const novo = criarInstanciaPalco(alvo);
	instanciasPorCanvas.set(alvo, novo);
	(alvo as HTMLCanvasElement & Record<symbol, Palco | undefined>)[SIMBOLO_PALCO] = novo;
	return novo;
}
