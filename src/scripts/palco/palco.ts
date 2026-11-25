import * as THREE from 'three';
import {
	criarControladorQualidade,
	type EstadoQualidade,
	type OpcoesMovimentoPalco,
} from './qualidade';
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
	let qualidadeAdaptativaAtiva = false;
	const qualidade = criarControladorQualidade();

	let larguraAtual = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth || 1));
	let alturaAtual = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight || 1));
	let dprAtual = politicaDpr(larguraAtual, alturaAtual, window.devicePixelRatio || 1);

	let rafQuadro = 0;
	let rafResize = 0;
	let rafPulso = 0;
	let ultimoPulsoMs = 0;
	let ultimoDtPulsoMs = 0;
	let ultimoDesenhoRealMs = 0;
	let desenhouDesdePulso = false;
	let emMovimentoPalco = false;
	let timerAssentarParado: number | null = null;
	let modoContinuo = false;
	let quadroPendente = false;
	let quadroParadoPendente = false;
	let contextoPerdido = false;
	let emPagehide = false;
	let pausado = false;
	let restauracaoPendente = false;
	const callbacksParado: Array<() => void> = [];
	const contextoId = ++contadorContextosPalco;
	let quadrosDesenhados = 0;
	let perdasContexto = 0;
	let restauracoesContexto = 0;

	const TEMPO_ASSENTAR_PARADO_MS = 50;

	const podeDesenhar = (): boolean => !pausado && !contextoPerdido && !emPagehide && !document.hidden;

	const descarregarCallbacksParado = (): void => {
		if (callbacksParado.length === 0) return;
		const lista = callbacksParado.splice(0, callbacksParado.length);
		for (const cb of lista) {
			try {
				cb();
			} catch {
				// protege palco contra exceção em assinante externo
			}
		}
	};

	const cancelarAssentarParado = (notificarCallbacks = false): void => {
		if (timerAssentarParado !== null) {
			window.clearTimeout(timerAssentarParado);
			timerAssentarParado = null;
		}
		quadroParadoPendente = false;
		if (notificarCallbacks) {
			descarregarCallbacksParado();
		}
	};

	const cancelarRafQuadro = (): void => {
		if (rafQuadro !== 0) {
			window.cancelAnimationFrame(rafQuadro);
			rafQuadro = 0;
		}
	};

	const cancelarPulso = (): void => {
		if (rafPulso !== 0) {
			window.cancelAnimationFrame(rafPulso);
			rafPulso = 0;
		}
		ultimoPulsoMs = 0;
		ultimoDtPulsoMs = 0;
		ultimoDesenhoRealMs = 0;
		desenhouDesdePulso = false;
	};

	const onPulso = (agora: number): void => {
		rafPulso = 0;
		if (!emMovimentoPalco || !podeDesenhar()) {
			cancelarPulso();
			return;
		}
		if (ultimoPulsoMs > 0) {
			ultimoDtPulsoMs = agora - ultimoPulsoMs;
		}
		ultimoPulsoMs = agora;
		if (!desenhouDesdePulso) {
			// Passou um rAF inteiro sem desenho do chamador: trata como lacuna ociosa, não lentidão da GPU
			qualidade.reiniciarJanela();
			ultimoDtPulsoMs = 0;
			ultimoDesenhoRealMs = 0;
			return;
		}
		desenhouDesdePulso = false;
		rafPulso = window.requestAnimationFrame(onPulso);
	};

	const agendarPulso = (agora: number): void => {
		if (rafPulso !== 0 || !podeDesenhar()) return;
		ultimoPulsoMs = agora;
		rafPulso = window.requestAnimationFrame(onPulso);
	};

	const resolverDpr = (largura?: number, altura?: number): number => {
		if (dimensoesFixas && largura === undefined && altura === undefined) {
			return dimensoesFixas.dpr;
		}
		const w = Math.max(1, Math.round(largura ?? larguraAtual));
		const h = Math.max(1, Math.round(altura ?? alturaAtual));
		const dprDisp = window.devicePixelRatio || 1;
		if (qualidadeAdaptativaAtiva && !dimensoesFixas && qualidade.estaAtiva(w, h)) {
			return qualidade.obterDprAlvo(w, h, dprDisp);
		}
		return politicaDpr(w, h, dprDisp);
	};

	const obterQualidade = (): EstadoQualidade =>
		qualidade.obterEstado(larguraAtual, alturaAtual, window.devicePixelRatio || 1);

	const aplicarTamanhoRenderer = (w: number, h: number, dpr: number, forcar = false): void => {
		const novaW = Math.max(1, Math.round(w));
		const novaH = Math.max(1, Math.round(h));
		const novoDpr = Math.max(0.5, dpr);
		const fisicoW = Math.floor(novaW * novoDpr);
		const fisicoH = Math.floor(novaH * novoDpr);
		const mudou =
			forcar ||
			novaW !== larguraAtual ||
			novaH !== alturaAtual ||
			Math.abs(novoDpr - dprAtual) > 1e-4 ||
			canvas.width !== fisicoW ||
			canvas.height !== fisicoH;
		larguraAtual = novaW;
		alturaAtual = novaH;
		dprAtual = novoDpr;
		if (!contextoPerdido && mudou) {
			renderer.setPixelRatio(dprAtual);
			renderer.setSize(larguraAtual, alturaAtual, false);
			const vw = (fisicoW + 1e-3) / dprAtual;
			const vh = (fisicoH + 1e-3) / dprAtual;
			renderer.setViewport(0, 0, vw, vh);
			renderer.setScissor(0, 0, vw, vh);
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
		sinalizarMovimento: (ativo: boolean, opcoes?: OpcoesMovimentoPalco) =>
			sinalizarMovimento(ativo, opcoes),
	};

	const executarQuadro = (
		tempoMs: number,
		ignorarAmostraQualidade = false,
		tempoInjetado = false,
	): void => {
		if (!cenaAtiva || pausado || contextoPerdido || emPagehide) return;
		if (qualidadeAdaptativaAtiva && !dimensoesFixas && !ignorarAmostraQualidade) {
			let descartarPorLacuna = false;
			if (!tempoInjetado && emMovimentoPalco && qualidade.estaAtiva(larguraAtual, alturaAtual)) {
				desenhouDesdePulso = true;
				agendarPulso(tempoMs);
				const dtReal = ultimoDesenhoRealMs > 0 ? tempoMs - ultimoDesenhoRealMs : 0;
				ultimoDesenhoRealMs = tempoMs;
				if (ultimoDtPulsoMs > 0 && ultimoDtPulsoMs <= 19.5 && dtReal > ultimoDtPulsoMs + 2) {
					qualidade.reiniciarJanela();
					descartarPorLacuna = true;
				}
			}
			if (!descartarPorLacuna) {
				const amostra = qualidade.registrarQuadro(
					tempoMs,
					larguraAtual,
					alturaAtual,
					window.devicePixelRatio || 1,
				);
				if (amostra.mudouDpr && Math.abs(amostra.dprAlvo - dprAtual) > 1e-4) {
					aplicarTamanhoRenderer(larguraAtual, alturaAtual, amostra.dprAlvo);
					qualidade.registrarTrocaDpr();
					cenaAtiva.redimensionar(larguraAtual, alturaAtual, dprAtual);
				}
				if (amostra.mudouSombra) {
					cenaAtiva.aoMudarQualidade?.(obterQualidade());
				}
			}
		}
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

		if (quadroParadoPendente) {
			quadroParadoPendente = false;
			quadroPendente = false;
			if (qualidadeAdaptativaAtiva && !dimensoesFixas) {
				const dprCheio = resolverDpr(larguraAtual, alturaAtual);
				if (Math.abs(dprCheio - dprAtual) > 1e-4) {
					aplicarTamanhoRenderer(larguraAtual, alturaAtual, dprCheio);
					qualidade.registrarTrocaDpr();
					cenaAtiva.redimensionar(larguraAtual, alturaAtual, dprAtual);
				}
				cenaAtiva.aoMudarQualidade?.(obterQualidade());
			}
			executarQuadro(tempoMs, true);
			descarregarCallbacksParado();
		} else {
			const deveDesenhar = quadroPendente || modoContinuo;
			quadroPendente = false;

			if (deveDesenhar) {
				executarQuadro(tempoMs);
			}
		}

		if ((modoContinuo || quadroPendente || quadroParadoPendente) && cenaAtiva && podeDesenhar()) {
			agendarRaf();
		}
	};

	const sinalizarMovimento = (ativo: boolean, opcoes?: OpcoesMovimentoPalco): void => {
		emMovimentoPalco = ativo;
		const ativaCelular =
			qualidadeAdaptativaAtiva && !dimensoesFixas && qualidade.estaAtiva(larguraAtual, alturaAtual);
		if (!ativaCelular) {
			cancelarPulso();
			qualidade.definirMovimento(ativo, opcoes);
			if (!ativo) {
				cancelarAssentarParado(true);
				opcoes?.aoAssentarParado?.();
			}
			return;
		}

		if (ativo) {
			const retomouJitter = timerAssentarParado !== null || quadroParadoPendente;
			cancelarAssentarParado(true);
			cancelarPulso();
			qualidade.definirMovimento(true, {
				travarDegrau: opcoes?.travarDegrau,
				manterSessao: retomouJitter,
			});
			const dprAlvo = resolverDpr(larguraAtual, alturaAtual);
			const estadoQual = obterQualidade();
			if (cenaAtiva && !pausado && !contextoPerdido) {
				const mudouDpr = Math.abs(dprAlvo - dprAtual) > 1e-4;
				if (mudouDpr) {
					aplicarTamanhoRenderer(larguraAtual, alturaAtual, dprAlvo);
					qualidade.registrarTrocaDpr();
					cenaAtiva.redimensionar(larguraAtual, alturaAtual, dprAtual);
				}
				if (estadoQual.sombraLeve) {
					cenaAtiva.aoMudarQualidade?.(estadoQual);
				}
				if ((mudouDpr || estadoQual.sombraLeve) && !opcoes?.semDesenhoInicial) {
					executarQuadro(performance.now(), true);
				}
			}
			return;
		}

		cancelarPulso();
		const estavaSombraLeve = obterQualidade().sombraLeve;
		qualidade.definirMovimento(false);
		if (opcoes?.aoAssentarParado) {
			callbacksParado.push(opcoes.aoAssentarParado);
		}
		const dprCheio = resolverDpr(larguraAtual, alturaAtual);
		if (
			(Math.abs(dprCheio - dprAtual) <= 1e-4 && !estavaSombraLeve) ||
			!cenaAtiva ||
			pausado ||
			contextoPerdido ||
			emPagehide
		) {
			cancelarAssentarParado(true);
			return;
		}

		if (timerAssentarParado !== null) {
			window.clearTimeout(timerAssentarParado);
		}
		timerAssentarParado = window.setTimeout(() => {
			timerAssentarParado = null;
			if (!cenaAtiva || pausado || contextoPerdido || emPagehide || document.hidden || dimensoesFixas) {
				descarregarCallbacksParado();
				return;
			}
			quadroParadoPendente = true;
			agendarRaf();
		}, TEMPO_ASSENTAR_PARADO_MS);
	};

	const pedirQuadro = (): void => {
		if (!cenaAtiva) return;
		quadroPendente = true;
		agendarRaf();
	};

	const desenharAgora = (tempoMs?: number): void => {
		if (!cenaAtiva || pausado || contextoPerdido || emPagehide) return;
		quadroPendente = false;
		const injetado = tempoMs !== undefined;
		executarQuadro(injetado ? tempoMs : performance.now(), false, injetado);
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
			const mudouCss = w !== larguraAtual || h !== alturaAtual;
			if (mudouCss) {
				cancelarPulso();
				qualidade.reiniciarJanela();
			}
			const dpr =
				dprForcado !== undefined
					? Math.max(0.5, dprForcado)
					: resolverDpr(w, h);
			aplicarTamanhoRenderer(w, h, dpr);
			if (qualidadeAdaptativaAtiva && !dimensoesFixas && !emMovimentoPalco && timerAssentarParado !== null) {
				cancelarAssentarParado(true);
			}
		}

		if (cenaAtiva) {
			if (qualidadeAdaptativaAtiva && !dimensoesFixas) {
				cenaAtiva.aoMudarQualidade?.(obterQualidade());
			}
			cenaAtiva.redimensionar(larguraAtual, alturaAtual, dprAtual);
		}
	};

	const agendarResize = (): void => {
		if (dimensoesFixas || !cenaAtiva || pausado) return;
		if (rafResize !== 0) window.cancelAnimationFrame(rafResize);
		rafResize = window.requestAnimationFrame(() => {
			rafResize = 0;
			if (dimensoesFixas || !cenaAtiva || pausado) return;
			redimensionarAgora();
			pedirQuadro();
		});
	};

	const pausar = (): void => {
		if (pausado) return;
		pausado = true;
		emMovimentoPalco = false;
		cancelarAssentarParado(true);
		cancelarPulso();
		qualidade.definirMovimento(false);
		cancelarRafQuadro();
		if (rafResize !== 0) {
			window.cancelAnimationFrame(rafResize);
			rafResize = 0;
		}
	};

	const retomar = (): void => {
		if (!pausado) return;
		pausado = false;
		qualidade.reiniciarJanela();
		if (!cenaAtiva || contextoPerdido || emPagehide) return;

		if (restauracaoPendente) {
			restauracaoPendente = false;
			configurarRendererPadrao(renderer);
			if (!dimensoesFixas) {
				redimensionarAgora();
			} else {
				aplicarTamanhoRenderer(larguraAtual, alturaAtual, dprAtual, true);
			}
			cenaAtiva.aoRestaurarContexto?.();
			if (qualidadeAdaptativaAtiva && !dimensoesFixas) {
				cenaAtiva.aoMudarQualidade?.(obterQualidade());
			}
			cenaAtiva.redimensionar(larguraAtual, alturaAtual, dprAtual);
			desenharAgora();
		} else {
			const cw = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth || 1));
			const ch = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight || 1));
			const dprAlvo = resolverDpr(cw, ch);
			if (
				!dimensoesFixas &&
				(cw !== larguraAtual || ch !== alturaAtual || Math.abs(dprAlvo - dprAtual) > 1e-4)
			) {
				redimensionarAgora();
			} else if (qualidadeAdaptativaAtiva && !dimensoesFixas) {
				cenaAtiva.aoMudarQualidade?.(obterQualidade());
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
		cancelarAssentarParado(true);
		cancelarPulso();
		quadroPendente = false;
		cancelarRafQuadro();
		cenaAtiva = null;

		if (anterior && anterior !== novaCena && destruirAnterior) {
			anterior.destruir();
		}

		if (!novaCena) {
			dimensoesFixas = null;
			politicaDpr = POLITICA_DPR_PADRAO;
			qualidadeAdaptativaAtiva = false;
			emMovimentoPalco = false;
			qualidade.definirMovimento(false);
			renderer.shadowMap.autoUpdate = true;
			limparTela();
			return;
		}

		if (opcoes?.politicaDpr) {
			politicaDpr = opcoes.politicaDpr;
		} else {
			politicaDpr = POLITICA_DPR_PADRAO;
		}
		qualidadeAdaptativaAtiva = Boolean(opcoes?.qualidadeAdaptativa);
		if (!qualidadeAdaptativaAtiva) {
			emMovimentoPalco = false;
			qualidade.definirMovimento(false);
		} else {
			qualidade.reiniciarJanela();
		}

		cenaAtiva = novaCena;
		if (opcoes?.redimensionar !== false) {
			redimensionarAgora();
		}
	};

	// --- Eventos de ciclo de vida do navegador e do contexto WebGL ---
	const onVisibilityChange = (): void => {
		if (document.hidden) {
			cancelarAssentarParado(true);
			cancelarPulso();
			qualidade.reiniciarJanela();
			cancelarRafQuadro();
			return;
		}
		qualidade.reiniciarJanela();
		if (pausado) {
			restauracaoPendente = true;
			return;
		}
		if (cenaAtiva) {
			if (!dimensoesFixas && qualidadeAdaptativaAtiva) {
				const dprAlvo = resolverDpr(larguraAtual, alturaAtual);
				if (Math.abs(dprAlvo - dprAtual) > 1e-4) {
					redimensionarAgora();
				}
			}
			if (modoContinuo || quadroPendente) {
				agendarRaf();
			} else if (!contextoPerdido && !emPagehide) {
				pedirQuadro();
			}
		}
	};

	const onPageHide = (): void => {
		emPagehide = true;
		cancelarAssentarParado(true);
		cancelarPulso();
		qualidade.reiniciarJanela();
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
		cancelarAssentarParado(true);
		cancelarPulso();
		qualidade.reiniciarJanela();
		cancelarRafQuadro();
	};

	const onContextRestored = (): void => {
		contextoPerdido = false;
		restauracoesContexto += 1;
		configurarRendererPadrao(renderer);
		if (pausado) {
			aplicarTamanhoRenderer(larguraAtual, alturaAtual, dprAtual, true);
			restauracaoPendente = true;
			return;
		}
		if (!dimensoesFixas) {
			const cw = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth || larguraAtual));
			const ch = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight || alturaAtual));
			aplicarTamanhoRenderer(cw, ch, resolverDpr(cw, ch), true);
		} else {
			aplicarTamanhoRenderer(dimensoesFixas.largura, dimensoesFixas.altura, dimensoesFixas.dpr, true);
		}
		if (cenaAtiva) {
			cenaAtiva.aoRestaurarContexto?.();
			if (qualidadeAdaptativaAtiva && !dimensoesFixas) {
				cenaAtiva.aoMudarQualidade?.(obterQualidade());
			}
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

	aplicarTamanhoRenderer(larguraAtual, alturaAtual, dprAtual, true);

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
		resolverDpr,
		obterQualidade,
		sinalizarMovimento,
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
