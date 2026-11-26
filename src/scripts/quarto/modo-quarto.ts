import { ErroSemWebGL, obterPalco } from '../palco';
import {
	criarQuarto,
	JANELA_ALTURA,
	JANELA_LARGURA,
	PARAMETROS_QUARTO,
	PORTA_ALTURA,
	PORTA_LARGURA,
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
	PonteiroPreCarga,
} from './navegacao/tipos';
import type { IdObra } from './vitrines';

export function prepararQuartoOcioso(opcoes?: {
	aoEntrar?: (obra: IdObra) => void;
	aoEnquadrar?: (obra: IdObra) => void;
}): ControladorModoQuarto | null {
	if (modoQuartoAtivo) return modoQuartoAtivo;
	try {
		return iniciarModoQuarto({
			modo: 'parado',
			iniciarPausado: true,
			aoEntrar: opcoes?.aoEntrar,
			aoEnquadrar: opcoes?.aoEnquadrar,
		});
	} catch (err) {
		if (err instanceof ErroSemWebGL) {
			return null;
		}
		throw err;
	}
}

export interface InfoConclusaoQuarto {
	renderer: import('three').WebGLRenderer;
	canvas: HTMLCanvasElement;
	tamanhoMapaSombra: number;
	momentosAtivos: boolean;
	dprWebgl: number;
	dprMovimento: number;
	degrauQualidade: string;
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
	iniciarPausado?: boolean;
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

export const obterModoQuartoAtivo = (): ControladorModoQuarto | null => modoQuartoAtivo;

export function prepararQuartoAntecipado(opcoes: {
	pecasEmprestadas: PecasReaproveitadas;
	opcoesSombra?: OpcoesSombraQuarto;
}): InstanciaQuarto {
	return criarQuarto({
		palco: obterPalco(),
		pecasReaproveitadas: opcoes.pecasEmprestadas,
		opcoesSombra: opcoes.opcoesSombra,
		iniciarNaPoseFinal: false,
		preaquecer: true,
	});
}

function criarSvgHlrTemporario(): SVGSVGElement {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('data-quarto-hlr', '1');
	svg.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:5;pointer-events:none;display:none';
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
		el.style.opacity = (de + (para - de) * f * f * (3 - 2 * f)).toFixed(4);
		if (f < 1) raf = requestAnimationFrame(passo);
		else {
			raf = 0;
			aoFinal();
		}
	};
	el.style.opacity = String(de);
	raf = requestAnimationFrame(passo);
	return () => {
		cancelado = true;
		if (raf) {
			cancelAnimationFrame(raf);
			raf = 0;
		}
	};
}

export function iniciarModoQuarto(opcoes: OpcoesIniciarModoQuarto): ControladorModoQuarto {
	modoQuartoAtivo?.destruir();
	const root = document.documentElement;
	const palco = obterPalco();
	const canvas = palco.canvas;
	const params = new URLSearchParams(location.search);
	const rawT = params.get('t')?.trim() ?? '';
	const numT = rawT ? Number(rawT.replace(',', '.')) : NaN;
	const tempoUrl = Number.isFinite(numT) ? Math.max(0, Math.min(DURACAO_TOTAL_CHEGADA_QUARTO_S + 0.1, numT)) : null;

	const movimentoReduzido =
		Boolean(opcoes.reduzido) ||
		(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

	const iniciarPausado = Boolean(opcoes.iniciarPausado);
	if (iniciarPausado) {
		canvas.style.opacity = '0';
		canvas.style.visibility = 'hidden';
	} else {
		root.classList.add('quarto-ativo');
		canvas.style.visibility = 'visible';
		canvas.style.opacity = '1';
	}

	const svgHlr = opcoes.svgLinhas ?? criarSvgHlrTemporario();
	let overlayEl = opcoes.overlayEl ?? null;
	const limparOverlaySplash = (): void => {
		if (!overlayEl) return;
		if (overlayEl.contains(svgHlr)) {
			svgHlr.style.display = 'none';
			svgHlr.style.opacity = '0';
			document.body.appendChild(svgHlr);
		}
		root.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-entrada');
		overlayEl.remove();
		overlayEl = null;
	};

	const pularDireto = Boolean(opcoes.pularImediato);
	const iniciarNaPoseFinal =
		(opcoes.modo === 'parado' && tempoUrl === null) ||
		(opcoes.modo === 'entrada' && (movimentoReduzido || pularDireto));
	const entradaAnimada = tempoUrl === null && opcoes.modo === 'entrada' && !iniciarNaPoseFinal;

	let quartoAtual: InstanciaQuarto | null;
	if (opcoes.quartoPreaquecido && opcoes.pecasReaproveitadas) {
		quartoAtual = opcoes.quartoPreaquecido;
		quartoAtual.ativar(opcoes.pecasReaproveitadas, {
			iniciarNaPoseFinal,
			iniciarEmMovimento: entradaAnimada,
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
			iniciarEmMovimento: entradaAnimada,
		});
	}
	const logoHeader = criarControladorLogoHeader();
	type ModNav = typeof import('./navegacao/navegacao');
	let nav: ControladorNavegacaoQuarto | null = null;
	let modNav: ModNav | null = null;
	let promNav: Promise<ModNav | null> | null = null;
	let falhou = false;
	let tent = 0;
	let urlNav = '';
	let pedida = false;
	let pausado = iniciarPausado;
	let destruido = false;
	let pendente: GestoPendentePreCarga | null = null;
	const ptsPre = new Map<number, PonteiroPreCarga>();
	let pincaPre = false;
	let acPre: AbortController | null = null;
	let timerCarregarNav: number | null = null;
	let timerDetalheTf: number | null = null;
	let rafIniciarNav = 0;

	const limparTimerDetalheTf = (): void => {
		if (timerDetalheTf !== null) {
			clearTimeout(timerDetalheTf);
			timerDetalheTf = null;
		}
	};

	const restauracoesIni = palco.obterEstatisticas().restauracoesContexto;
	let detalheTfIniciadoEntrada = false;
	const dispararDetalheTraceFarm = (
		instantaneo = false,
		podeDissolver?: () => boolean,
	): void => {
		limparTimerDetalheTf();
		if (destruido || !quartoAtual?.vitrines || params.has('bloco')) return;
		void quartoAtual.vitrines.carregarDetalheTraceFarm({
			aoQuadro: () => {
				if (!destruido && !pausado && (concluida || !rafEntrada)) palco.desenharAgora();
			},
			aoConcluir: () => {
				if (!destruido && !pausado && quartoAtual) {
					quartoAtual.luz.marcarSombraSuja();
					if (concluida || !rafEntrada) palco.desenharAgora();
				}
			},
			estaAtivo: () => !destruido && !pausado && !document.hidden,
			evitarDisposeGl: () =>
				palco.estaContextoPerdido() || palco.obterEstatisticas().restauracoesContexto !== restauracoesIni,
			podeDissolver,
			instantaneo: instantaneo || movimentoReduzido,
		});
	};

	const agendarDetalheTraceFarmOcioso = (): void => {
		if (destruido || pausado || !quartoAtual?.vitrines || params.has('bloco')) return;
		if (quartoAtual.vitrines.estadoDetalheTraceFarm() !== 'bloco') return;
		if (tempoUrl !== null && !params.has('detalhe')) return;
		dispararDetalheTraceFarm(tempoUrl !== null || movimentoReduzido);
	};

	const limparTimerNav = (): void => {
		if (timerCarregarNav !== null) {
			clearTimeout(timerCarregarNav);
			timerCarregarNav = null;
		}
		if (rafIniciarNav) {
			cancelAnimationFrame(rafIniciarNav);
			rafIniciarNav = 0;
		}
	};

	const desarmarPre = (): void => {
		acPre?.abort();
		acPre = null;
		ptsPre.clear();
		pincaPre = false;
	};

	const tentarRecarregar = (): void => {
		if (falhou && !promNav && !destruido && !pausado) carregarNav();
	};

	const armarPre = (): void => {
		if (acPre || nav || destruido || pausado) return;
		acPre = new AbortController();
		const s = acPre.signal;
		const on = (e: string, fn: EventListener, opt?: AddEventListenerOptions) => addEventListener(e, fn, opt ? { ...opt, signal: s } : { signal: s });
		const obraDe = (t: EventTarget | null): IdObra | null => {
			const g = t instanceof HTMLElement ? t.closest<HTMLElement>('[data-obra-botao], li[data-obra-id]') : null;
			return (g?.dataset.obraBotao || g?.dataset.obraId || null) as IdObra | null;
		};
		const onEnd = (ev: Event): void => {
			const e = ev as PointerEvent;
			const p = ptsPre.get(e.pointerId);
			ptsPre.delete(e.pointerId);
			const eraP = pincaPre;
			if (!ptsPre.size) pincaPre = false;
			if (!p || e.type === 'pointercancel' || eraP || ptsPre.size) return;
			const dx = e.clientX - p[2];
			const dy = e.clientY - p[3];
			if (p[1] === 'touch' && Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
				pendente = [1, dx < 0 ? 1 : -1, true];
			} else if (Math.hypot(dx, dy) <= (p[1] === 'touch' ? 14 : 10)) {
				const oid = obraDe(e.target);
				pendente = oid ? [2, oid] : [0, e.clientX, e.clientY];
			}
		};
		on('pointerdown', (ev) => {
			const e = ev as PointerEvent;
			if ((e.pointerType === 'mouse' && e.button !== 0) || (e.target instanceof Element && e.target.closest('header'))) return;
			tentarRecarregar();
			ptsPre.set(e.pointerId, [e.pointerId, e.pointerType || 'mouse', e.clientX, e.clientY]);
			if (ptsPre.size >= 2) {
				pincaPre = true;
				pendente = null;
			}
		});
		on('pointerup', onEnd);
		on('pointercancel', onEnd);
		on(
			'wheel',
			(ev) => {
				const e = ev as WheelEvent;
				const m = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
				if (Math.abs(m) >= 10) {
					tentarRecarregar();
					pendente = [1, m > 0 ? 1 : -1, false];
				}
			},
			{ passive: true },
		);
		on('keydown', (ev) => {
			const e = ev as KeyboardEvent;
			if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[data-menu-obras][open]')) return;
			const d = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as const)[e.key] ?? 0;
			const oid = !d && e.key === 'Enter' ? obraDe(e.target) : null;
			if (d || oid) {
				e.preventDefault();
				tentarRecarregar();
				pendente = d ? [1, d as 1 | -1, false] : [2, oid!];
			}
		});
		on('blur', () => {
			ptsPre.clear();
			pincaPre = false;
		});
	};

	const ativarNav = (): void => {
		limparTimerNav();
		if (destruido || pausado || nav || !quartoAtual || tempoUrl !== null || !modNav) return;
		const pts = [...ptsPre.values()];
		const eraP = pincaPre;
		const pend = pendente;
		pendente = null;
		desarmarPre();
		nav = modNav.criarNavegacaoQuarto(
			quartoAtual,
			{ movimentoReduzido, aoEntrar: opcoes.aoEntrar, aoEnquadrar: opcoes.aoEnquadrar },
			[pts, eraP, pend],
		);
		root.dataset.navEstado = nav ? 'pronta' : 'indisponivel';
	};

	const carregarNav = (): void => {
		limparTimerNav();
		if (destruido || tempoUrl !== null || modNav || promNav) return;
		falhou = false;
		const n = tent++;
		root.dataset.navEstado = 'carregando';
		const u = n ? urlNav : '';
		const imp = u
			? (import(/* @vite-ignore */ `${u.split('#')[0]}#r${n}`) as Promise<ModNav>)
			: import('./navegacao/navegacao');
		promNav = imp
			.then((mod) => {
				promNav = null;
				if (destruido) return null;
				modNav = mod;
				falhou = false;
				if (pedida && !pausado) ativarNav();
				return mod;
			})
			.catch((err) => {
				promNav = null;
				if (destruido) return null;
				if (!urlNav) urlNav = String((err as Error)?.message || err).match(/https?:\/\/[^\s'"]+\.js/)?.[0] || '';
				falhou = true;
				pendente = null;
				root.dataset.navEstado = 'indisponivel';
				if (pedida && !pausado) armarPre();
				return null;
			});
	};

	const iniciarNav = (): void => {
		if (destruido || pausado || nav || !quartoAtual || tempoUrl !== null) return;
		pedida = true;
		if (modNav) ativarNav();
		else {
			armarPre();
			if (!falhou) carregarNav();
		}
	};

	if (tempoUrl === null && !iniciarPausado) {
		if (opcoes.modo === 'entrada' && !movimentoReduzido && !pularDireto) {
			// Evita concorrer com o quadro de troca splash->Quarto (t=2,60 s); ainda conclui >1 s antes do fim da chegada
			timerCarregarNav = setTimeout(() => {
				timerCarregarNav = null;
				if (!destruido && !pausado) carregarNav();
			}, 350);
		} else {
			carregarNav();
		}
	}
	let concluida = iniciarNaPoseFinal && opcoes.modo === 'parado';
	let encerrarEntradaLocal: (() => void) | null = null;
	const desregistrarPausa = (): void => {
		const w = window as Window & { __wrEncerrarEntradaQuarto?: () => void };
		if (encerrarEntradaLocal && w.__wrEncerrarEntradaQuarto === encerrarEntradaLocal) {
			delete w.__wrEncerrarEntradaQuarto;
		}
		encerrarEntradaLocal = null;
	};
	let conclusaoNotificada = false;
	const agendarIniciarNav = (): void => {
		if (destruido || pausado || nav) return;
		if (!entradaAnimada) return iniciarNav();
		armarPre();
		if (!rafIniciarNav) {
			rafIniciarNav = requestAnimationFrame(() => {
				rafIniciarNav = 0;
				if (!destruido && !pausado) iniciarNav();
			});
		}
	};

	const notificarConclusao = (): void => {
		desregistrarPausa();
		agendarIniciarNav();
		agendarDetalheTraceFarmOcioso();
		if (conclusaoNotificada || !opcoes.aoConcluir || !quartoAtual) return;
		conclusaoNotificada = true;
		const { tamanhoMapa: tamanhoMapaSombra, momentosAtivos } = quartoAtual.luz.obterInfoSombra();
		const { dprMovimento, degrau: degrauQualidade } = palco.obterQualidade();
		opcoes.aoConcluir({
			renderer: palco.renderer,
			canvas,
			tamanhoMapaSombra,
			momentosAtivos,
			dprWebgl: palco.obterDimensoes().dpr,
			dprMovimento,
			degrauQualidade,
		});
	};
	let cameraPousou = iniciarNaPoseFinal;
	let rafEntrada = 0;
	let cancelarFade: (() => void) | null = null;
	let pulando = false;
	let resolverPularAtual: ((ms: number) => void) | null = null;

	const pararAnimEntrada = (): void => {
		if (rafEntrada) {
			cancelAnimationFrame(rafEntrada);
			rafEntrada = 0;
		}
		if (cancelarFade) {
			cancelarFade();
			cancelarFade = null;
		}
	};

	const cancelarAnimacao = (): void => {
		pararAnimEntrada();
		canvas.style.opacity = '1';
		limparOverlaySplash();
		quartoAtual?.sinalizarMovimento(false);
		const r = resolverPularAtual;
		resolverPularAtual = null;
		r?.(0);
	};

	const finalizarEntrada = (): void => {
		limparOverlaySplash();
		logoHeader.concluirImediatamente();
		pulando = false;
		concluida = true;
		removerListenersEntrada();
		desregistrarPausa();
		agendarIniciarNav();
		if (quartoAtual) quartoAtual.sinalizarMovimento(false, { aoAssentarParado: notificarConclusao });
		else notificarConclusao();
	};

	const pularAnimacao = (): Promise<number> => {
		if (!pausado) carregarNav();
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
		pararAnimEntrada();
		if (cameraPousou) {
			finalizarEntrada();
			return Promise.resolve(0);
		}
		const inicioMs = performance.now();
		const metadeMs = PARAMETROS_QUARTO.duracaoPularS * 500;
		return new Promise<number>((resolve) => {
			resolverPularAtual = resolve;
			cancelarFade = animarOpacidade(canvas, 1, 0.08, metadeMs, () => {
				limparOverlaySplash();
				quartoAtual?.aplicarPoseFinal(true);
				cameraPousou = true;
				logoHeader.concluirImediatamente();
				cancelarFade = animarOpacidade(canvas, 0.08, 1, metadeMs, () => {
					cancelarFade = null;
					finalizarEntrada();
					const r = resolverPularAtual;
					resolverPularAtual = null;
					r?.(Math.round(performance.now() - inicioMs));
				});
			});
		});
	};

	let suprimirClickAte = 0;
	let timerClick: number | null = null;

	const limparBloqueioClick = (): void => {
		suprimirClickAte = 0;
		if (timerClick !== null) {
			clearTimeout(timerClick);
			timerClick = null;
		}
		removeEventListener('click', bloquearClickFantasma, true);
		removeEventListener('pointerdown', limparBloqueioClick, true);
	};

	const bloquearClickFantasma = (ev: MouseEvent): void => {
		if (performance.now() <= suprimirClickAte) {
			ev.preventDefault();
			ev.stopPropagation();
			ev.stopImmediatePropagation();
		}
		limparBloqueioClick();
	};

	const onPointerDown = (ev: PointerEvent): void => {
		if (concluida || pulando || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
		ev.preventDefault();
		ev.stopPropagation();
		suprimirClickAte = performance.now() + 500;
		addEventListener('click', bloquearClickFantasma, true);
		if (timerClick !== null) clearTimeout(timerClick);
		timerClick = setTimeout(limparBloqueioClick, 520);
		void pularAnimacao();
	};
	const onKeyDown = (ev: KeyboardEvent): void => {
		if (concluida || pulando || ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
		if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') {
			ev.preventDefault();
			void pularAnimacao();
		}
	};

	let acEnt: AbortController | null = null;
	const removerListenersEntrada = (): void => {
		acEnt?.abort();
		acEnt = null;
		if (suprimirClickAte > performance.now()) addEventListener('pointerdown', limparBloqueioClick, true);
		else limparBloqueioClick();
	};

	const durCenaS = quartoAtual.duracaoEntradaS;

	const concluirEntradaAgora = (): void => {
		cancelarAnimacao();
		quartoAtual?.aplicarPoseFinal(true);
		cameraPousou = true;
		finalizarEntrada();
	};

	if (!concluida && tempoUrl === null && opcoes.modo !== 'parado') {
		const w = window as Window & { __wrEncerrarEntradaQuarto?: () => void };
		encerrarEntradaLocal = () => {
			if (!concluida) concluirEntradaAgora();
		};
		w.__wrEncerrarEntradaQuarto = encerrarEntradaLocal;
	}

	if (iniciarPausado) {
		palco.pausar();
		cameraPousou = concluida = true;
		root.dataset.headerLogoPronta = '1';
	} else if (tempoUrl !== null) {
		limparOverlaySplash();
		quartoAtual.aplicarEntrada(Math.min(tempoUrl, durCenaS), true);
		logoHeader.aplicarTempo(tempoUrl);
		cameraPousou = tempoUrl >= durCenaS - 1e-4;
		concluida = tempoUrl >= DURACAO_TOTAL_CHEGADA_QUARTO_S - 1e-4;
		if (params.has('detalhe')) agendarDetalheTraceFarmOcioso();
	} else if (opcoes.modo === 'parado') {
		limparOverlaySplash();
		quartoAtual.aplicarPoseFinal(true);
		logoHeader.concluirImediatamente();
		cameraPousou = concluida = true;
		if (!params.has('bloco')) dispararDetalheTraceFarm(true);
		notificarConclusao();
	} else if (movimentoReduzido || pularDireto) {
		quartoAtual.aplicarPoseFinal(true);
		cameraPousou = true;
		logoHeader.concluirImediatamente();
		const durMs = (movimentoReduzido ? PARAMETROS_QUARTO.duracaoReduzidoS : PARAMETROS_QUARTO.duracaoPularS) * 1000;
		const fim = (): void => {
			cancelarFade = null;
			limparOverlaySplash();
			concluida = true;
			notificarConclusao();
		};
		if (overlayEl) {
			overlayEl.style.zIndex = '9999';
			cancelarFade = animarOpacidade(overlayEl, 1, 0, durMs, fim);
		} else {
			cancelarFade = animarOpacidade(canvas, 0, 1, durMs, fim);
		}
	} else {
		logoHeader.prepararEntrada();
		quartoAtual.aplicarEntrada(0, true);
		acEnt = new AbortController();
		const sEnt = acEnt.signal;
		addEventListener('pointerdown', onPointerDown, { capture: true, signal: sEnt });
		addEventListener('keydown', onKeyDown, { signal: sEnt });
		addEventListener(
			'pageshow',
			(ev) => {
				if (ev.persisted && !concluida) concluirEntradaAgora();
			},
			{ signal: sEnt },
		);

		let tempoAcumS = 0;
		let ultimoTickMs = performance.now();

		const tickEntrada = (agora: number): void => {
			if (pulando || concluida || !quartoAtual || document.hidden) {
				rafEntrada = 0;
				return;
			}
			const dtS = Math.min(0.05, Math.max(0, (agora - ultimoTickMs) / 1000));
			ultimoTickMs = agora;
			tempoAcumS = Math.min(DURACAO_TOTAL_CHEGADA_QUARTO_S, tempoAcumS + dtS);
			if (!cameraPousou) {
				const tQ = Math.min(durCenaS, tempoAcumS);
				quartoAtual.aplicarEntrada(tQ, true);
				if (tQ >= durCenaS - 1e-4) {
					cameraPousou = true;
					quartoAtual.sinalizarMovimento(false, { imediato: true });
				}
			}
			if (
				!detalheTfIniciadoEntrada &&
				tempoAcumS >= 0.55 &&
				!params.has('bloco') &&
				quartoAtual.vitrines?.estadoDetalheTraceFarm() === 'bloco'
			) {
				detalheTfIniciadoEntrada = true;
				dispararDetalheTraceFarm(false, () => tempoAcumS >= 1.24 || concluida || pulando);
			}
			logoHeader.aplicarTempo(tempoAcumS);
			if (
				overlayEl &&
				tempoAcumS >= Math.max(PARAMETROS_QUARTO.hlrFimS, PARAMETROS_QUARTO.construcaoFimS)
			) {
				limparOverlaySplash();
			}
			if (tempoAcumS < DURACAO_TOTAL_CHEGADA_QUARTO_S) {
				rafEntrada = requestAnimationFrame(tickEntrada);
			} else {
				rafEntrada = 0;
				finalizarEntrada();
			}
		};

		document.addEventListener(
			'visibilitychange',
			() => {
				if (pulando || concluida || !quartoAtual) return;
				if (document.hidden) {
					if (rafEntrada) {
						cancelAnimationFrame(rafEntrada);
						rafEntrada = 0;
					}
				} else if (!rafEntrada) {
					ultimoTickMs = performance.now();
					rafEntrada = requestAnimationFrame(tickEntrada);
				}
			},
			{ signal: sEnt },
		);
		if (!document.hidden) rafEntrada = requestAnimationFrame(tickEntrada);
	}

	const limparModo = (destQuarto: boolean): void => {
		if (destruido) return;
		destruido = true;
		pausado = false;
		quartoAtual?.definirAoDestruir(null);
		desregistrarPausa();
		removerListenersEntrada();
		limparBloqueioClick();
		cancelarAnimacao();
		pendente = null;
		limparTimerNav();
		limparTimerDetalheTf();
		desarmarPre();
		nav?.destruir();
		nav = null;
		delete root.dataset.navEstado;
		if (modoQuartoAtivo === ctrl) modoQuartoAtivo = null;
		const q = quartoAtual;
		quartoAtual = null;
		if (destQuarto) q?.destruir();
	};

	const vincularDest = (q: InstanciaQuarto | null): void => {
		q?.definirAoDestruir(() => limparModo(false));
	};
	vincularDest(quartoAtual);

	const ctrl: ControladorModoQuarto = {
		get quarto() {
			return quartoAtual!;
		},
		pausar() {
			if (destruido) return;
			if (pausado) {
				nav?.pausar();
				return;
			}
			pausado = true;
			limparTimerNav();
			limparTimerDetalheTf();
			quartoAtual?.vitrines?.concluirDetalheTraceFarmSeAtivo(
				palco.estaContextoPerdido() || palco.obterEstatisticas().restauracoesContexto !== restauracoesIni,
			);
			desarmarPre();
			pendente = null;
			nav?.pausar();
			if (nav) root.dataset.navEstado = 'pausada';
		},
		retomar(listaObras?: HTMLElement | null) {
			if (destruido) return;
			pausado = false;
			quartoAtual?.vitrines?.reconectarListaObras(listaObras);
			quartoAtual?.vitrines?.retomarDetalheTraceFarm();
			if (concluida) agendarDetalheTraceFarmOcioso();
			if (nav) {
				nav.retomar(listaObras);
				root.dataset.navEstado = 'pronta';
			} else if (concluida && tempoUrl === null) {
				iniciarNav();
			}
		},
		destruir: () => limparModo(true),
		obterNavegacao: () => nav,
	};
	modoQuartoAtivo = ctrl;

	if (params.has('quarto') || params.has('gate')) {
		void Promise.all([
			import('./telemetria'),
			import('./porta-telemetria'),
			quartoAtual?.vitrines?.aguardarFuturas() ?? Promise.resolve(),
			!params.has('bloco') && (params.has('detalhe') || (opcoes.modo === 'parado' && tempoUrl === null))
				? (quartoAtual?.vitrines?.aguardarDetalheTraceFarm() ?? Promise.resolve(false))
				: Promise.resolve(false),
		]).then(([{ anexarTelemetriaQuarto }, { anexarTelemetriaPorta }]) => {
			anexarTelemetriaQuarto(
				() => quartoAtual,
				(novo) => {
					nav?.destruir();
					nav = null;
					pendente = null;
					desarmarPre();
					quartoAtual?.definirAoDestruir(null);
					quartoAtual = novo;
						vincularDest(novo);
						if (concluida && tempoUrl === null && !pausado && !destruido) iniciarNav();
					},
					() => svgHlr,
					() => [concluida, movimentoReduzido, false],
					() => {
						removerListenersEntrada();
						cancelarAnimacao();
					},
					(tSeg) => logoHeader.aplicarTempo(tSeg),
					pularAnimacao,
				);
				anexarTelemetriaPorta(() => quartoAtual, {
					portaLargura: PORTA_LARGURA,
					portaAltura: PORTA_ALTURA,
					janelaLargura: JANELA_LARGURA,
					janelaAltura: JANELA_ALTURA,
				});
				root.dataset.quartoPronto = '1';
			},
		);
		if (tempoUrl === null) {
			void import('./navegacao/telemetria')
				.then(({ anexarTelemetriaNavegacao }) => {
					anexarTelemetriaNavegacao(
						() => quartoAtual,
						() => nav,
						() => ctrl,
						() => {
							if (destruido || !quartoAtual) return false;
							nav?.destruir();
							nav = null;
							pausado = false;
							if (modNav) {
								ativarNav();
								return Boolean(nav);
							}
							iniciarNav();
							return true;
						},
						() => modNav?._m ?? null,
					);
				})
				.catch(() => {});
		}
	} else {
		root.dataset.quartoPronto = '1';
	}

	return ctrl;
}
