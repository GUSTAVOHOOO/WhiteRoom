import { obterPalco } from '../palco';
import {
	criarQuarto,
	PARAMETROS_QUARTO,
	type InstanciaQuarto,
	type LinhasHlrReaproveitadas,
	type OpcoesSombraQuarto,
	type PecasReaproveitadas,
} from './index';
import {
	criarControladorLogoHeader,
	DURACAO_TOTAL_CHEGADA_QUARTO_S,
} from './logo-header';
import type {
	ControladorNavegacaoQuarto,
	GestoPendentePreCarga,
} from './navegacao/tipos';
import type { IdObra } from './vitrines';

export interface InfoConclusaoQuarto {
	renderer: import('three').WebGLRenderer;
	canvas: HTMLCanvasElement;
	tamanhoMapaSombra: number;
	momentosAtivos: boolean;
	dprWebgl: number;
}

export interface OpcoesIniciarModoQuarto {
	modo: 'parado' | 'entrada';
	pecasReaproveitadas?: PecasReaproveitadas;
	linhasHlrReaproveitadas?: LinhasHlrReaproveitadas;
	quartoPreaquecido?: InstanciaQuarto | null;
	opcoesSombra?: OpcoesSombraQuarto;
	svgLinhas?: SVGSVGElement | null;
	overlayEl?: HTMLElement | null;
	reduzido?: boolean;
	pularImediato?: boolean;
	aoEntrar?: (obra: IdObra) => void;
	aoEnquadrar?: (obra: IdObra) => void;
	aoConcluir?: (info: InfoConclusaoQuarto) => void;
}

export interface ControladorModoQuarto {
	readonly quarto: InstanciaQuarto;
	pausar: () => void;
	retomar: (listaObras?: HTMLElement | null) => void;
	destruir: () => void;
	obterNavegacao: () => ControladorNavegacaoQuarto | null;
}

let modoQuartoAtivo: ControladorModoQuarto | null = null;

export function obterModoQuartoAtivo(): ControladorModoQuarto | null {
	return modoQuartoAtivo;
}

function deveCarregarTelemetria(): boolean {
	const params = new URLSearchParams(window.location.search);
	return params.has('quarto') || params.has('gate');
}

export function prepararQuartoAntecipado(opcoes: {
	pecasEmprestadas: PecasReaproveitadas;
	opcoesSombra?: OpcoesSombraQuarto;
}): InstanciaQuarto {
	const palco = obterPalco();
	return criarQuarto({
		palco,
		pecasReaproveitadas: opcoes.pecasEmprestadas,
		opcoesSombra: opcoes.opcoesSombra,
		iniciarNaPoseFinal: false,
		preaquecer: true,
	});
}

function lerTempoInicialUrl(): number | null {
	const params = new URLSearchParams(window.location.search);
	const raw = params.get('t');
	if (raw === null || raw.trim() === '') return null;
	const n = Number(raw.replace(',', '.'));
	if (!Number.isFinite(n)) return null;
	return Math.max(0, Math.min(DURACAO_TOTAL_CHEGADA_QUARTO_S + 0.1, n));
}

function criarSvgHlrTemporario(): SVGSVGElement {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('data-quarto-hlr', '1');
	svg.style.position = 'fixed';
	svg.style.inset = '0';
	svg.style.width = '100%';
	svg.style.height = '100%';
	svg.style.zIndex = '5';
	svg.style.pointerEvents = 'none';
	svg.style.display = 'none';
	document.body.appendChild(svg);
	return svg;
}

function animarOpacidade(
	el: HTMLElement,
	de: number,
	para: number,
	duracaoMs: number,
	aoFinal: () => void,
): () => void {
	const inicio = performance.now();
	let cancelado = false;
	let raf = 0;

	const passo = (agora: number): void => {
		if (cancelado) return;
		const f = Math.min(1, Math.max(0, (agora - inicio) / Math.max(1, duracaoMs)));
		const suave = f * f * (3 - 2 * f);
		el.style.opacity = (de + (para - de) * suave).toFixed(4);
		if (f < 1) {
			raf = window.requestAnimationFrame(passo);
		} else {
			raf = 0;
			aoFinal();
		}
	};

	el.style.opacity = String(de);
	raf = window.requestAnimationFrame(passo);

	return () => {
		cancelado = true;
		if (raf !== 0) {
			window.cancelAnimationFrame(raf);
			raf = 0;
		}
	};
}

/**
 * Monta o Quarto em `/?quarto` (pose final parada) ou `/?quarto=entrada` (após a montagem da splash, sem voo),
 * carregado exclusivamente sob demanda via `import()` quando a URL pede `?quarto`.
 */
export function iniciarModoQuarto(opcoes: OpcoesIniciarModoQuarto): ControladorModoQuarto {
	if (modoQuartoAtivo) {
		modoQuartoAtivo.destruir();
	}
	const root = document.documentElement;
	const palco = obterPalco();
	const canvas = palco.canvas;

	const movimentoReduzido =
		Boolean(opcoes.reduzido) ||
		(typeof window.matchMedia === 'function' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches);

	root.classList.add('quarto-ativo');
	canvas.style.visibility = 'visible';
	canvas.style.opacity = '1';

	const svgHlr = opcoes.svgLinhas ?? criarSvgHlrTemporario();
	let overlayEl = opcoes.overlayEl ?? null;
	const limparOverlaySplash = (): void => {
		if (overlayEl) {
			if (overlayEl.contains(svgHlr)) {
				svgHlr.style.display = 'none';
				svgHlr.style.opacity = '0';
				document.body.appendChild(svgHlr);
			}
			root.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-entrada');
			overlayEl.remove();
			overlayEl = null;
		}
	};

	const tempoUrl = lerTempoInicialUrl();

	const pularDireto = Boolean(opcoes.pularImediato);
	const iniciarNaPoseFinal =
		(opcoes.modo === 'parado' && tempoUrl === null) ||
		(opcoes.modo === 'entrada' && (movimentoReduzido || pularDireto));

	let quartoAtual: InstanciaQuarto | null;
	if (opcoes.quartoPreaquecido && opcoes.pecasReaproveitadas) {
		quartoAtual = opcoes.quartoPreaquecido;
		quartoAtual.ativar(opcoes.pecasReaproveitadas, {
			iniciarNaPoseFinal,
			svgLinhasHlr: svgHlr,
			linhasHlrReaproveitadas: opcoes.linhasHlrReaproveitadas,
		});
	} else {
		quartoAtual = criarQuarto({
			palco,
			pecasReaproveitadas: opcoes.pecasReaproveitadas,
			svgLinhasHlr: svgHlr,
			linhasHlrReaproveitadas: opcoes.linhasHlrReaproveitadas,
			opcoesSombra: opcoes.opcoesSombra,
			iniciarNaPoseFinal,
		});
	}

	const logoHeader = criarControladorLogoHeader();
	type ModuloNavegacao = typeof import('./navegacao/navegacao');
	let navegacaoAtual: ControladorNavegacaoQuarto | null = null;
	let moduloNavegacao: ModuloNavegacao | null = null;
	let promessaModuloNavegacao: Promise<ModuloNavegacao | null> | null = null;
	let falhaNavegacao = false;
	let navegacaoSolicitada = false;
	let pausado = false;
	let destruido = false;
	let gestoPendente: GestoPendentePreCarga | null = null;
	const ponteirosPre = new Set<number>();
	let pincaPre = false;
	let prePtr: { id: number; touch: boolean; x: number; y: number } | null = null;
	let acPreIni: AbortController | null = null;
	let acPreFim: AbortController | null = null;

	const registrarGestoPre = (g: GestoPendentePreCarga): void => {
		if (navegacaoAtual) navegacaoAtual.reproduzirGestoPendente(g);
		else if (!falhaNavegacao) gestoPendente = g;
	};

	const desarmarBufferPreCarga = (forcar = false): void => {
		acPreIni?.abort();
		acPreIni = null;
		if (!forcar && prePtr !== null) return;
		acPreFim?.abort();
		acPreFim = null;
		ponteirosPre.clear();
		pincaPre = false;
		prePtr = null;
	};

	const armarBufferPreCarga = (): void => {
		if (acPreIni || acPreFim || navegacaoAtual || falhaNavegacao) return;
		acPreIni = new AbortController();
		acPreFim = new AbortController();
		const sIni = { signal: acPreIni.signal };
		const sFim = { signal: acPreFim.signal };
		const obraDoAlvo = (t: EventTarget | null): IdObra | null => {
			const g = t instanceof HTMLElement ? t.closest<HTMLElement>('[data-obra-botao], li[data-obra-id]') : null;
			return (g?.dataset.obraBotao || g?.dataset.obraId || null) as IdObra | null;
		};
		window.addEventListener(
			'pointerdown',
			(ev: PointerEvent) => {
				if (ev.pointerType === 'mouse' && ev.button !== 0) return;
				if (ev.target instanceof Element && ev.target.closest('header, [data-nav-voltar], [data-nav-barra-movel]')) return;
				ponteirosPre.add(ev.pointerId);
				if (ponteirosPre.size >= 2) {
					pincaPre = true;
					prePtr = null;
					return;
				}
				pincaPre = false;
				prePtr = { id: ev.pointerId, touch: ev.pointerType === 'touch', x: ev.clientX, y: ev.clientY };
			},
			sIni,
		);
		window.addEventListener(
			'wheel',
			(ev: WheelEvent) => {
				const mag = Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) ? ev.deltaY : ev.deltaX;
				if (Math.abs(mag) >= 10) gestoPendente = { tipo: 'trocar', direcao: mag > 0 ? 1 : -1, movel: false };
			},
			{ passive: true, signal: acPreIni.signal },
		);
		window.addEventListener(
			'keydown',
			(ev: KeyboardEvent) => {
				if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
				const dir =
					ev.key === 'ArrowRight' || ev.key === 'ArrowDown'
						? 1
						: ev.key === 'ArrowLeft' || ev.key === 'ArrowUp'
							? -1
							: 0;
				if (dir !== 0) {
					ev.preventDefault();
					gestoPendente = { tipo: 'trocar', direcao: dir as 1 | -1, movel: false };
				} else if (ev.key === 'Enter') {
					const obraId = obraDoAlvo(ev.target);
					if (obraId) {
						ev.preventDefault();
						gestoPendente = { tipo: 'obra', obraId };
					}
				}
			},
			sIni,
		);
		const onPreEnd = (ev: PointerEvent): void => {
			ponteirosPre.delete(ev.pointerId);
			const eraPinca = pincaPre;
			if (ponteirosPre.size === 0) pincaPre = false;
			if (!prePtr || prePtr.id !== ev.pointerId) return;
			const p = prePtr;
			prePtr = null;
			if (ev.type !== 'pointercancel' && !eraPinca && ponteirosPre.size === 0) {
				const dx = ev.clientX - p.x;
				const dy = ev.clientY - p.y;
				if (p.touch && Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
					registrarGestoPre({ tipo: 'trocar', direcao: dx < 0 ? 1 : -1, movel: true });
				} else if (Math.hypot(dx, dy) <= (p.touch ? 14 : 10)) {
					const obraId = obraDoAlvo(ev.target);
					registrarGestoPre(obraId ? { tipo: 'obra', obraId } : { tipo: 'toque', clientX: ev.clientX, clientY: ev.clientY });
				}
			}
			if (navegacaoAtual) desarmarBufferPreCarga(true);
		};
		window.addEventListener('pointerup', onPreEnd, sFim);
		window.addEventListener('pointercancel', onPreEnd, sFim);
		window.addEventListener(
			'blur',
			() => {
				ponteirosPre.clear();
				pincaPre = false;
				prePtr = null;
				if (navegacaoAtual) desarmarBufferPreCarga(true);
			},
			sFim,
		);
	};

	const ativarNavegacaoComModulo = (): void => {
		if (destruido || pausado || navegacaoAtual || !quartoAtual || tempoUrl !== null || !moduloNavegacao) return;
		navegacaoAtual = moduloNavegacao.criarNavegacaoQuarto(quartoAtual, {
			movimentoReduzido,
			aoEntrar: opcoes.aoEntrar,
			aoEnquadrar: opcoes.aoEnquadrar,
		});
		root.dataset.navEstado = navegacaoAtual ? 'pronta' : 'indisponivel';
		const pendente = gestoPendente;
		gestoPendente = null;
		desarmarBufferPreCarga(false);
		if (navegacaoAtual && pendente) navegacaoAtual.reproduzirGestoPendente(pendente);
	};

	const garantirCarregamentoNavegacao = (): void => {
		if (destruido || tempoUrl !== null || moduloNavegacao || falhaNavegacao || promessaModuloNavegacao) return;
		root.dataset.navEstado = 'carregando';
		promessaModuloNavegacao = import('./navegacao/navegacao')
			.then((mod) => {
				if (destruido) return null;
				moduloNavegacao = mod;
				if (navegacaoSolicitada && !pausado) ativarNavegacaoComModulo();
				return mod;
			})
			.catch(() => {
				if (destruido) return null;
				falhaNavegacao = true;
				gestoPendente = null;
				desarmarBufferPreCarga(true);
				root.dataset.navEstado = 'indisponivel';
				return null;
			});
	};

	const iniciarNavegacaoSePronta = (): void => {
		if (destruido || pausado || navegacaoAtual || !quartoAtual || tempoUrl !== null || falhaNavegacao) return;
		navegacaoSolicitada = true;
		if (moduloNavegacao) {
			ativarNavegacaoComModulo();
			return;
		}
		armarBufferPreCarga();
		garantirCarregamentoNavegacao();
	};

	if (tempoUrl === null) garantirCarregamentoNavegacao();
	let concluida = iniciarNaPoseFinal && opcoes.modo === 'parado';
	let conclusaoNotificada = false;
	const notificarConclusao = (): void => {
		iniciarNavegacaoSePronta();
		if (conclusaoNotificada || !opcoes.aoConcluir || !quartoAtual) return;
		conclusaoNotificada = true;
		const infoSombra = quartoAtual.luz.obterInfoSombra();
		const dims = palco.obterDimensoes();
		opcoes.aoConcluir({
			renderer: palco.renderer,
			canvas,
			tamanhoMapaSombra: infoSombra.tamanhoMapa,
			momentosAtivos: infoSombra.momentosAtivos,
			dprWebgl: dims.dpr,
		});
	};
	let cameraPousou = iniciarNaPoseFinal;
	let cameraMoveuEmReduzido = false;
	let rafEntrada = 0;
	let cancelarFade: (() => void) | null = null;
	let pulando = false;
	let resolverPularAtual: ((ms: number) => void) | null = null;

	const cancelarAnimacao = (): void => {
		if (rafEntrada !== 0) {
			window.cancelAnimationFrame(rafEntrada);
			rafEntrada = 0;
		}
		if (cancelarFade) {
			cancelarFade();
			cancelarFade = null;
		}
		canvas.style.opacity = '1';
		limparOverlaySplash();
		if (resolverPularAtual) {
			const r = resolverPularAtual;
			resolverPularAtual = null;
			r(0);
		}
	};

	const pularAnimacao = (): Promise<number> => {
		if (concluida) return Promise.resolve(0);
		if (pulando) {
			return new Promise<number>((resolve) => {
				const prev = resolverPularAtual;
				resolverPularAtual = (ms) => {
					prev?.(ms);
					resolve(ms);
				};
			});
		}

		pulando = true;
		if (rafEntrada !== 0) {
			window.cancelAnimationFrame(rafEntrada);
			rafEntrada = 0;
		}
		if (cancelarFade) {
			cancelarFade();
			cancelarFade = null;
		}

		if (cameraPousou) {
			limparOverlaySplash();
			logoHeader.concluirImediatamente();
			pulando = false;
			concluida = true;
			removerListenersEntrada();
			notificarConclusao();
			return Promise.resolve(0);
		}

		const inicioMs = performance.now();
		const durTotalMs = PARAMETROS_QUARTO.duracaoPularS * 1000;
		const metadeMs = durTotalMs * 0.5;

		return new Promise<number>((resolve) => {
			resolverPularAtual = resolve;
			cancelarFade = animarOpacidade(canvas, 1, 0.08, metadeMs, () => {
				limparOverlaySplash();
				quartoAtual?.aplicarPoseFinal(true);
				cameraPousou = true;
				logoHeader.concluirImediatamente();
				cancelarFade = animarOpacidade(canvas, 0.08, 1, metadeMs, () => {
					cancelarFade = null;
					pulando = false;
					concluida = true;
					removerListenersEntrada();
					notificarConclusao();
					const decorrido = Math.round(performance.now() - inicioMs);
					const r = resolverPularAtual;
					resolverPularAtual = null;
					r?.(decorrido);
				});
			});
		});
	};

	let suprimirProximoClickAte = 0;
	let timerLimparClick: number | null = null;

	const limparBloqueioClick = (): void => {
		suprimirProximoClickAte = 0;
		if (timerLimparClick !== null) {
			window.clearTimeout(timerLimparClick);
			timerLimparClick = null;
		}
		window.removeEventListener('click', bloquearClickFantasma, true);
		window.removeEventListener('pointerdown', liberarBloqueioNoProximoToque, true);
	};

	const bloquearClickFantasma = (ev: MouseEvent): void => {
		if (performance.now() <= suprimirProximoClickAte) {
			ev.preventDefault();
			ev.stopPropagation();
			ev.stopImmediatePropagation();
		}
		limparBloqueioClick();
	};

	const liberarBloqueioNoProximoToque = (): void => {
		limparBloqueioClick();
	};

	const armarBloqueioClickFantasma = (): void => {
		suprimirProximoClickAte = performance.now() + 500;
		window.addEventListener('click', bloquearClickFantasma, true);
		if (timerLimparClick !== null) {
			window.clearTimeout(timerLimparClick);
		}
		timerLimparClick = window.setTimeout(limparBloqueioClick, 520);
	};

	const onPointerDown = (ev: PointerEvent): void => {
		if (concluida || pulando) return;
		if (ev.pointerType === 'mouse' && ev.button !== 0) return;
		ev.preventDefault();
		ev.stopPropagation();
		armarBloqueioClickFantasma();
		void pularAnimacao();
	};
	const onKeyDown = (ev: KeyboardEvent): void => {
		if (concluida || pulando) return;
		if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
		if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') {
			ev.preventDefault();
			void pularAnimacao();
		}
	};

	let onVisibilityChangeEntrada: (() => void) | null = null;
	const onPageShowEntrada = (ev: PageTransitionEvent): void => {
		if (!ev.persisted || concluida) return;
		cancelarAnimacao();
		quartoAtual?.aplicarPoseFinal(true);
		cameraPousou = true;
		logoHeader.concluirImediatamente();
		concluida = true;
		removerListenersEntrada();
		notificarConclusao();
	};

	const removerListenersEntrada = (): void => {
		window.removeEventListener('pointerdown', onPointerDown, true);
		window.removeEventListener('keydown', onKeyDown);
		window.removeEventListener('pageshow', onPageShowEntrada);
		if (onVisibilityChangeEntrada) {
			document.removeEventListener('visibilitychange', onVisibilityChangeEntrada);
			onVisibilityChangeEntrada = null;
		}
		if (suprimirProximoClickAte > performance.now()) {
			window.addEventListener('pointerdown', liberarBloqueioNoProximoToque, true);
		} else {
			limparBloqueioClick();
		}
	};

	const duracaoCenaQuartoS = quartoAtual.duracaoEntradaS;

	if (tempoUrl !== null) {
		limparOverlaySplash();
		quartoAtual.aplicarEntrada(Math.min(tempoUrl, duracaoCenaQuartoS), true);
		logoHeader.aplicarTempo(tempoUrl);
		cameraPousou = tempoUrl >= duracaoCenaQuartoS - 1e-4;
		concluida = tempoUrl >= DURACAO_TOTAL_CHEGADA_QUARTO_S - 1e-4;
	} else if (opcoes.modo === 'parado') {
		limparOverlaySplash();
		quartoAtual.aplicarPoseFinal(true);
		logoHeader.concluirImediatamente();
		cameraPousou = true;
		concluida = true;
		notificarConclusao();
	} else if (movimentoReduzido || pularDireto) {
		// Esmaecimento curto sobre o Quarto já pousado, sem movimentar a câmera
		quartoAtual.aplicarPoseFinal(true);
		cameraPousou = true;
		logoHeader.concluirImediatamente();
		const durMs =
			(movimentoReduzido ? PARAMETROS_QUARTO.duracaoReduzidoS : PARAMETROS_QUARTO.duracaoPularS) *
			1000;
		if (overlayEl) {
			overlayEl.style.zIndex = '9999';
			cancelarFade = animarOpacidade(overlayEl, 1, 0, durMs, () => {
				cancelarFade = null;
				limparOverlaySplash();
				concluida = true;
				notificarConclusao();
			});
		} else {
			cancelarFade = animarOpacidade(canvas, 0, 1, durMs, () => {
				cancelarFade = null;
				concluida = true;
				notificarConclusao();
			});
		}
	} else {
		// Entrada completa do Quarto (câmera 0 → 1,5 s, passaporte até 1,62 s) + logo do header (1,14 → 1,74 s)
		logoHeader.prepararEntrada();
		quartoAtual.aplicarEntrada(0, true);
		window.addEventListener('pointerdown', onPointerDown, true);
		window.addEventListener('keydown', onKeyDown);
		window.addEventListener('pageshow', onPageShowEntrada);

		let tempoAcumuladoS = 0;
		let ultimoTickMs = performance.now();

		const tickEntrada = (agora: number): void => {
			if (pulando || concluida || !quartoAtual || document.hidden) {
				rafEntrada = 0;
				return;
			}
			const dtS = Math.min(0.05, Math.max(0, (agora - ultimoTickMs) / 1000));
			ultimoTickMs = agora;
			tempoAcumuladoS = Math.min(DURACAO_TOTAL_CHEGADA_QUARTO_S, tempoAcumuladoS + dtS);

			if (movimentoReduzido && tempoAcumuladoS > 0 && tempoAcumuladoS < PARAMETROS_QUARTO.duracaoEntradaS) {
				cameraMoveuEmReduzido = true;
			}

			if (!cameraPousou) {
				const tQuarto = Math.min(duracaoCenaQuartoS, tempoAcumuladoS);
				quartoAtual.aplicarEntrada(tQuarto, true);
				if (tQuarto >= duracaoCenaQuartoS - 1e-4) {
					cameraPousou = true;
				}
			}

			logoHeader.aplicarTempo(tempoAcumuladoS);

			if (overlayEl && tempoAcumuladoS >= PARAMETROS_QUARTO.hlrFimS) {
				limparOverlaySplash();
			}

			if (tempoAcumuladoS < DURACAO_TOTAL_CHEGADA_QUARTO_S) {
				rafEntrada = window.requestAnimationFrame(tickEntrada);
			} else {
				rafEntrada = 0;
				limparOverlaySplash();
				logoHeader.concluirImediatamente();
				concluida = true;
				removerListenersEntrada();
				notificarConclusao();
			}
		};

		onVisibilityChangeEntrada = (): void => {
			if (pulando || concluida || !quartoAtual) return;
			if (document.hidden) {
				if (rafEntrada !== 0) {
					window.cancelAnimationFrame(rafEntrada);
					rafEntrada = 0;
				}
			} else if (rafEntrada === 0) {
				ultimoTickMs = performance.now();
				rafEntrada = window.requestAnimationFrame(tickEntrada);
			}
		};
		document.addEventListener('visibilitychange', onVisibilityChangeEntrada);

		if (!document.hidden) {
			rafEntrada = window.requestAnimationFrame(tickEntrada);
		}
	}

	let desregistrarDestruirQuarto: (() => void) | null = null;
	const limparModo = (destruirQuarto: boolean): void => {
		if (destruido) return;
		destruido = true;
		pausado = false;
		desregistrarDestruirQuarto?.();
		desregistrarDestruirQuarto = null;
		removerListenersEntrada();
		limparBloqueioClick();
		cancelarAnimacao();
		gestoPendente = null;
		desarmarBufferPreCarga(true);
		navegacaoAtual?.destruir();
		navegacaoAtual = null;
		delete root.dataset.navEstado;
		if (modoQuartoAtivo === controladorModo) {
			modoQuartoAtivo = null;
		}
		if (destruirQuarto && quartoAtual) {
			const q = quartoAtual;
			quartoAtual = null;
			q.destruir();
		} else {
			quartoAtual = null;
		}
	};

	const vincularDestruicaoQuarto = (q: InstanciaQuarto | null): void => {
		desregistrarDestruirQuarto?.();
		desregistrarDestruirQuarto = q ? q.registrarAoDestruir(() => limparModo(false)) : null;
	};
	vincularDestruicaoQuarto(quartoAtual);

	const controladorModo: ControladorModoQuarto = {
		get quarto() {
			return quartoAtual!;
		},
		pausar() {
			if (destruido || pausado) return;
			pausado = true;
			desarmarBufferPreCarga(true);
			gestoPendente = null;
			navegacaoAtual?.pausar();
			if (navegacaoAtual) root.dataset.navEstado = 'pausada';
		},
		retomar(listaObras?: HTMLElement | null) {
			if (destruido) return;
			pausado = false;
			quartoAtual?.vitrines?.reconectarListaObras(listaObras);
			if (navegacaoAtual) {
				navegacaoAtual.retomar(listaObras);
				root.dataset.navEstado = 'pronta';
			} else if (concluida && tempoUrl === null) {
				iniciarNavegacaoSePronta();
			}
		},
		destruir() {
			limparModo(true);
		},
		obterNavegacao() {
			return navegacaoAtual;
		},
	};
	modoQuartoAtivo = controladorModo;

	if (deveCarregarTelemetria()) {
		void Promise.all([import('./telemetria'), import('./vitrines/telemetria')]).then(
			([{ anexarTelemetriaQuarto }, { anexarTelemetriaVitrines }]) => {
				anexarTelemetriaQuarto({
					obterQuarto: () => quartoAtual,
					definirQuarto: (novo) => {
						navegacaoAtual?.destruir();
						navegacaoAtual = null;
						gestoPendente = null;
						desarmarBufferPreCarga(true);
						quartoAtual = novo;
						vincularDestruicaoQuarto(novo);
						if (concluida && tempoUrl === null && !pausado && !destruido) {
							iniciarNavegacaoSePronta();
						}
					},
					obterSvgHlr: () => svgHlr,
					obterFlagsAnimacao: () => ({
						concluida,
						movimentoReduzido,
						cameraMoveuEmReduzido,
					}),
					cancelarAnimacao: () => {
						removerListenersEntrada();
						cancelarAnimacao();
					},
					aoSeek: (tSeg) => {
						logoHeader.aplicarTempo(tSeg);
					},
					pularAnimacao,
				});
				anexarTelemetriaVitrines(() => quartoAtual);
				document.documentElement.dataset.quartoPronto = '1';
			},
		);
		if (tempoUrl === null) {
			void import('./navegacao/telemetria')
				.then(({ anexarTelemetriaNavegacao }) => {
					anexarTelemetriaNavegacao({
						obterQuarto: () => quartoAtual,
						obterNavegacao: () => navegacaoAtual,
						obterModoQuarto: () => controladorModo,
						remontarNavegacao: () => {
							if (destruido || !quartoAtual) return false;
							navegacaoAtual?.destruir();
							navegacaoAtual = null;
							pausado = false;
							if (moduloNavegacao) {
								ativarNavegacaoComModulo();
								return Boolean(navegacaoAtual);
							}
							iniciarNavegacaoSePronta();
							return true;
						},
					});
				})
				.catch(() => {
					// Ignora falha de telemetria se navegacao estiver indisponivel
				});
		}
	} else {
		document.documentElement.dataset.quartoPronto = '1';
	}

	return controladorModo;
}
