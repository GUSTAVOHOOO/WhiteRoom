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
	const [
		qualAtiva,
		qualDprAlvo,
		qualDefinirMov,
		qualReiniciar,
		qualRegistrarQuadro,
		qualRegistrarTroca,
		qualEstado,
	] = criarControladorQualidade();

	const intPos = (n: number): number => Math.max(1, Math.round(n));
	const lerCss = (): readonly [number, number] => [
		intPos(canvas.clientWidth || innerWidth || 1),
		intPos(canvas.clientHeight || innerHeight || 1),
	];
	const dprDiferente = (a: number, b: number): boolean => Math.abs(a - b) > 1e-4;

	let [larguraAtual, alturaAtual] = lerCss();
	let dprAtual = politicaDpr(larguraAtual, alturaAtual, devicePixelRatio || 1);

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

	const podeDesenhar = (): boolean => !pausado && !contextoPerdido && !emPagehide && !document.hidden;

	const descarregarCallbacksParado = (): void => {
		while (callbacksParado.length) {
			try {
				callbacksParado.shift()?.();
			} catch {
				// protege palco contra exceção em assinante externo
			}
		}
	};

	const cancelarAssentarParado = (notificar = false): void => {
		if (timerAssentarParado !== null) {
			clearTimeout(timerAssentarParado);
			timerAssentarParado = null;
		}
		quadroParadoPendente = false;
		if (notificar) descarregarCallbacksParado();
	};

	const cancelarRafQuadro = (): void => {
		if (rafQuadro) {
			cancelAnimationFrame(rafQuadro);
			rafQuadro = 0;
		}
	};

	const cancelarPulso = (): void => {
		if (rafPulso) {
			cancelAnimationFrame(rafPulso);
			rafPulso = 0;
		}
		ultimoPulsoMs = ultimoDtPulsoMs = ultimoDesenhoRealMs = 0;
		desenhouDesdePulso = false;
	};

	const suspenderCiclo = (): void => {
		cancelarAssentarParado(true);
		cancelarPulso();
		qualReiniciar();
		cancelarRafQuadro();
	};

	const onPulso = (agora: number): void => {
		rafPulso = 0;
		if (!emMovimentoPalco || !podeDesenhar()) return cancelarPulso();
		if (ultimoPulsoMs > 0) ultimoDtPulsoMs = agora - ultimoPulsoMs;
		ultimoPulsoMs = agora;
		if (!desenhouDesdePulso) {
			qualReiniciar();
			ultimoDtPulsoMs = ultimoDesenhoRealMs = 0;
			return;
		}
		desenhouDesdePulso = false;
		rafPulso = requestAnimationFrame(onPulso);
	};

	const resolverDpr = (largura?: number, altura?: number): number => {
		if (dimensoesFixas && largura === undefined && altura === undefined) {
			return dimensoesFixas.dpr;
		}
		const w = intPos(largura ?? larguraAtual);
		const h = intPos(altura ?? alturaAtual);
		const dprDisp = devicePixelRatio || 1;
		if (qualidadeAdaptativaAtiva && !dimensoesFixas && qualAtiva(w, h)) {
			return qualDprAlvo(w, h, dprDisp);
		}
		return politicaDpr(w, h, dprDisp);
	};

	const obterQualidade = (): EstadoQualidade =>
		qualEstado(larguraAtual, alturaAtual, devicePixelRatio || 1);

	const notificarQualidade = (): void => {
		if (qualidadeAdaptativaAtiva && !dimensoesFixas) {
			cenaAtiva?.aoMudarQualidade?.(obterQualidade());
		}
	};

	const aplicarTamanhoRenderer = (w: number, h: number, dpr: number, forcar = false): void => {
		const novaW = intPos(w);
		const novaH = intPos(h);
		const novoDpr = Math.max(0.5, dpr);
		const fisicoW = Math.floor(novaW * novoDpr);
		const fisicoH = Math.floor(novaH * novoDpr);
		const mudou =
			forcar ||
			novaW !== larguraAtual ||
			novaH !== alturaAtual ||
			dprDiferente(novoDpr, dprAtual) ||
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

	const trocarDprCena = (dprAlvo: number): boolean => {
		if (!dprDiferente(dprAlvo, dprAtual)) return false;
		aplicarTamanhoRenderer(larguraAtual, alturaAtual, dprAlvo);
		qualRegistrarTroca();
		cenaAtiva?.redimensionar(larguraAtual, alturaAtual, dprAtual);
		return true;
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
		if (!quadroPendente) cancelarRafQuadro();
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
		pedirQuadro,
		desenharAgora,
		iniciarContinuo,
		pararContinuo,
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
			if (!tempoInjetado && emMovimentoPalco && qualAtiva(larguraAtual, alturaAtual)) {
				desenhouDesdePulso = true;
				if (!rafPulso && podeDesenhar()) {
					ultimoPulsoMs = tempoMs;
					rafPulso = requestAnimationFrame(onPulso);
				}
				const dtReal = ultimoDesenhoRealMs > 0 ? tempoMs - ultimoDesenhoRealMs : 0;
				ultimoDesenhoRealMs = tempoMs;
				if (ultimoDtPulsoMs > 0 && ultimoDtPulsoMs <= 19.5 && dtReal > ultimoDtPulsoMs + 2) {
					qualReiniciar();
					descartarPorLacuna = true;
				}
			}
			if (!descartarPorLacuna) {
				const [mudouDpr, mudouSombra, dprAlvo] = qualRegistrarQuadro(
					tempoMs,
					larguraAtual,
					alturaAtual,
					devicePixelRatio || 1,
				);
				if (mudouDpr) trocarDprCena(dprAlvo);
				if (mudouSombra) notificarQualidade();
			}
		}
		quadrosDesenhados += 1;
		cenaAtiva.quadro(tempoMs, contexto);
	};

	const agendarRaf = (): void => {
		if (rafQuadro || !cenaAtiva || !podeDesenhar()) return;
		rafQuadro = requestAnimationFrame(tick);
	};

	const tick = (tempoMs: number): void => {
		rafQuadro = 0;
		if (!cenaAtiva || !podeDesenhar()) return;

		if (quadroParadoPendente) {
			quadroParadoPendente = quadroPendente = false;
			if (qualidadeAdaptativaAtiva && !dimensoesFixas) {
				trocarDprCena(resolverDpr(larguraAtual, alturaAtual));
				notificarQualidade();
			}
			executarQuadro(tempoMs, true);
			descarregarCallbacksParado();
		} else {
			const deveDesenhar = quadroPendente || modoContinuo;
			quadroPendente = false;
			if (deveDesenhar) executarQuadro(tempoMs);
		}

		if ((modoContinuo || quadroPendente || quadroParadoPendente) && cenaAtiva && podeDesenhar()) {
			agendarRaf();
		}
	};

	const sinalizarMovimento = (ativo: boolean, opcoes?: OpcoesMovimentoPalco): void => {
		emMovimentoPalco = ativo;
		const ativaCelular =
			qualidadeAdaptativaAtiva && !dimensoesFixas && qualAtiva(larguraAtual, alturaAtual);
		if (!ativaCelular) {
			cancelarPulso();
			qualDefinirMov(ativo, Boolean(opcoes?.travarDegrau));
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
			qualDefinirMov(true, Boolean(opcoes?.travarDegrau), retomouJitter);
			if (cenaAtiva && !pausado && !contextoPerdido) {
				const mudouDpr = trocarDprCena(resolverDpr(larguraAtual, alturaAtual));
				const qual = obterQualidade();
				if (qual.sombraLeve) cenaAtiva.aoMudarQualidade?.(qual);
				if ((mudouDpr || qual.sombraLeve) && !opcoes?.semDesenhoInicial) {
					executarQuadro(performance.now(), true);
				}
			}
			return;
		}

		cancelarPulso();
		const estavaSombraLeve = obterQualidade().sombraLeve;
		qualDefinirMov(false);
		if (opcoes?.aoAssentarParado) callbacksParado.push(opcoes.aoAssentarParado);
		if (
			(!dprDiferente(resolverDpr(larguraAtual, alturaAtual), dprAtual) && !estavaSombraLeve) ||
			!cenaAtiva ||
			pausado ||
			contextoPerdido ||
			emPagehide
		) {
			cancelarAssentarParado(true);
			return;
		}

		if (timerAssentarParado !== null) clearTimeout(timerAssentarParado);
		timerAssentarParado = setTimeout(() => {
			timerAssentarParado = null;
			if (!cenaAtiva || !podeDesenhar() || dimensoesFixas) {
				descarregarCallbacksParado();
				return;
			}
			quadroParadoPendente = true;
			agendarRaf();
		}, 50);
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
			const [cw, ch] = lerCss();
			const w = intPos(largura ?? cw);
			const h = intPos(altura ?? ch);
			if (w !== larguraAtual || h !== alturaAtual) {
				cancelarPulso();
				qualReiniciar();
			}
			aplicarTamanhoRenderer(
				w,
				h,
				dprForcado !== undefined ? Math.max(0.5, dprForcado) : resolverDpr(w, h),
			);
			if (qualidadeAdaptativaAtiva && !dimensoesFixas && !emMovimentoPalco && timerAssentarParado !== null) {
				cancelarAssentarParado(true);
			}
		}

		if (cenaAtiva) {
			notificarQualidade();
			cenaAtiva.redimensionar(larguraAtual, alturaAtual, dprAtual);
		}
	};

	const agendarResize = (): void => {
		if (dimensoesFixas || !cenaAtiva || pausado) return;
		if (rafResize) cancelAnimationFrame(rafResize);
		rafResize = requestAnimationFrame(() => {
			rafResize = 0;
			if (dimensoesFixas || !cenaAtiva || pausado) return;
			redimensionarAgora();
			pedirQuadro();
		});
	};

	const restaurarCena = (): void => {
		configurarRendererPadrao(renderer);
		if (!dimensoesFixas) {
			const [cw, ch] = lerCss();
			aplicarTamanhoRenderer(cw, ch, resolverDpr(cw, ch), true);
		} else {
			aplicarTamanhoRenderer(dimensoesFixas.largura, dimensoesFixas.altura, dimensoesFixas.dpr, true);
		}
		if (cenaAtiva) {
			cenaAtiva.aoRestaurarContexto?.();
			notificarQualidade();
			cenaAtiva.redimensionar(larguraAtual, alturaAtual, dprAtual);
			desenharAgora();
		}
	};

	const pausar = (): void => {
		if (pausado) return;
		pausado = true;
		emMovimentoPalco = false;
		suspenderCiclo();
		qualDefinirMov(false);
		if (rafResize) {
			cancelAnimationFrame(rafResize);
			rafResize = 0;
		}
	};

	const retomar = (): void => {
		if (!pausado) return;
		pausado = false;
		qualReiniciar();
		if (!cenaAtiva || contextoPerdido || emPagehide) return;

		if (restauracaoPendente) {
			restauracaoPendente = false;
			restaurarCena();
		} else {
			const [cw, ch] = lerCss();
			if (
				!dimensoesFixas &&
				(cw !== larguraAtual || ch !== alturaAtual || dprDiferente(resolverDpr(cw, ch), dprAtual))
			) {
				redimensionarAgora();
			} else {
				notificarQualidade();
			}
			desenharAgora();
		}

		if (modoContinuo) agendarRaf();
	};

	const fixarDimensoes = (largura: number, altura: number, dpr: number): void => {
		dimensoesFixas = { largura: intPos(largura), altura: intPos(altura), dpr: Math.max(0.5, dpr) };
		aplicarTamanhoRenderer(dimensoesFixas.largura, dimensoesFixas.altura, dimensoesFixas.dpr);
	};

	const definirCena = (novaCena: CenaPalco | null, opcoes?: OpcoesDefinirCena): void => {
		const anterior = cenaAtiva;
		pararContinuo();
		suspenderCiclo();
		quadroPendente = false;
		cenaAtiva = null;

		if (anterior && anterior !== novaCena && (opcoes?.destruirAnterior ?? true)) {
			anterior.destruir();
		}

		if (!novaCena) {
			dimensoesFixas = null;
			politicaDpr = POLITICA_DPR_PADRAO;
			qualidadeAdaptativaAtiva = emMovimentoPalco = false;
			qualDefinirMov(false);
			renderer.shadowMap.autoUpdate = true;
			limparTela();
			return;
		}

		politicaDpr = opcoes?.politicaDpr ?? POLITICA_DPR_PADRAO;
		qualidadeAdaptativaAtiva = Boolean(opcoes?.qualidadeAdaptativa);
		if (!qualidadeAdaptativaAtiva) {
			emMovimentoPalco = false;
			qualDefinirMov(false);
		} else {
			qualReiniciar();
		}

		cenaAtiva = novaCena;
		if (opcoes?.redimensionar !== false) redimensionarAgora();
	};

	// --- Eventos de ciclo de vida do navegador e do contexto WebGL ---
	const onVisibilityChange = (): void => {
		if (document.hidden) {
			suspenderCiclo();
			return;
		}
		qualReiniciar();
		if (pausado) {
			restauracaoPendente = true;
			return;
		}
		if (cenaAtiva) {
			if (!dimensoesFixas && qualidadeAdaptativaAtiva && dprDiferente(resolverDpr(), dprAtual)) {
				redimensionarAgora();
			}
			if (modoContinuo || quadroPendente) agendarRaf();
			else if (!contextoPerdido && !emPagehide) pedirQuadro();
		}
	};

	const onPageHide = (): void => {
		emPagehide = true;
		suspenderCiclo();
	};

	const onPageShow = (event: PageTransitionEvent): void => {
		emPagehide = false;
		if (!cenaAtiva) return;
		if (pausado) {
			if (event.persisted) restauracaoPendente = true;
			return;
		}
		if (event.persisted) {
			if (!dimensoesFixas) redimensionarAgora();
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
		suspenderCiclo();
	};

	const onContextRestored = (): void => {
		contextoPerdido = false;
		restauracoesContexto += 1;
		if (pausado) {
			configurarRendererPadrao(renderer);
			aplicarTamanhoRenderer(larguraAtual, alturaAtual, dprAtual, true);
			restauracaoPendente = true;
			return;
		}
		restaurarCena();
	};

	document.addEventListener('visibilitychange', onVisibilityChange);
	addEventListener('pagehide', onPageHide);
	addEventListener('pageshow', onPageShow);
	addEventListener('resize', agendarResize);
	addEventListener('orientationchange', agendarResize);
	visualViewport?.addEventListener('resize', agendarResize);
	canvas.addEventListener('webglcontextlost', onContextLost, false);
	canvas.addEventListener('webglcontextrestored', onContextRestored, false);

	if (typeof ResizeObserver !== 'undefined') {
		new ResizeObserver(agendarResize).observe(canvas);
	}

	aplicarTamanhoRenderer(larguraAtual, alturaAtual, dprAtual, true);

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
		obterEstatisticas: (): EstatisticasPalco => ({
			contextoId,
			quadrosDesenhados,
			perdasContexto,
			restauracoesContexto,
			pausado,
		}),
		definirCena,
		definirPoliticaDpr: (politica) => {
			politicaDpr = politica;
		},
		redimensionarAgora,
		aplicarTamanho: aplicarTamanhoRenderer,
		fixarDimensoes,
		liberarDimensoes: () => {
			dimensoesFixas = null;
		},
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
