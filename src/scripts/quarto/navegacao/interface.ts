import type * as THREE from 'three';
import type { IdObra, InstanciaVitrine } from '../vitrines';
import { calcularAreaUtil, projetarAncoraEtiquetaTela } from './poses';
import type { AreaUtilQuarto, NivelQuarto } from './tipos';

export interface CallbacksInterfaceQuarto {
	aoClicarVoltar: (porTeclado: boolean) => void;
	aoClicarAnteriorMovel: () => void;
	aoClicarProximaMovel: () => void;
	aoClicarNomeMovel: () => void;
	aoMudarViewportVisual: () => void;
}

export interface ControladorInterfaceQuarto {
	readonly raiz: HTMLElement;
	readonly superficie: HTMLElement;
	ativar: () => void;
	invalidarMedidas: () => void;
	ehModoMovel: (largura: number, altura: number) => boolean;
	obterAreaUtil: (largura: number, altura: number) => AreaUtilQuarto;
	atualizarEstadoUi: (opts: {
		nivel: NivelQuarto;
		obraAtual: InstanciaVitrine | null;
		obraEnquadrada: InstanciaVitrine | null;
		obraEtiqueta: InstanciaVitrine | null;
		etiquetaPorFoco: boolean;
		emViagem: boolean;
		camera: THREE.PerspectiveCamera;
		largura: number;
		altura: number;
	}) => void;
	anunciar: (mensagem: string) => void;
	executarEsmaecimentoCanvas: (
		canvas: HTMLCanvasElement,
		duracaoS: number,
		aoTrocar: () => void,
	) => Promise<void>;
	cancelarEsmaecimento: (canvas: HTMLCanvasElement) => void;
	destruir: () => void;
}

const ALTURA_HEADER_FALLBACK_PX = 64;
const ALTURA_BARRA_MOVEL_FALLBACK_PX = 60;

/**
 * Controla a camada HTML da navegação guiada (`NavegacaoQuarto.astro`):
 * - Computador: rótulo calmo junto da Obra ao passar/focar + botão Voltar sempre no mesmo lugar;
 * - Celular: nome da Obra enquadrada sempre visível + setas (≥ 44 px), respeitando `safe-area` e `visualViewport`;
 * - Região `aria-live` para anunciar mudanças de foco e aproximação.
 */
export function criarControladorInterface(
	cb: CallbacksInterfaceQuarto,
): ControladorInterfaceQuarto | null {
	const raiz = document.querySelector<HTMLElement>('[data-quarto-nav]');
	const superficie = raiz?.querySelector<HTMLElement>('[data-nav-superficie]') ?? null;
	const btnVoltar = raiz?.querySelector<HTMLButtonElement>('[data-nav-voltar]') ?? null;
	const etiquetaEl = raiz?.querySelector<HTMLElement>('[data-nav-etiqueta]') ?? null;
	const etiquetaTextoEl = raiz?.querySelector<HTMLElement>('[data-nav-etiqueta-texto]') ?? null;
	const barraMovel = raiz?.querySelector<HTMLElement>('[data-nav-barra-movel]') ?? null;
	const btnAnt = raiz?.querySelector<HTMLButtonElement>('[data-nav-ant]') ?? null;
	const btnProx = raiz?.querySelector<HTMLButtonElement>('[data-nav-prox]') ?? null;
	const btnNomeMovel = raiz?.querySelector<HTMLButtonElement>('[data-nav-nome-movel]') ?? null;
	const liveEl = raiz?.querySelector<HTMLElement>('[data-nav-live]') ?? null;

	if (!raiz || !superficie) return null;

	let rafFade = 0;
	let cancelarFadeAtual: (() => void) | null = null;
	let ultimoAnuncio = '';
	let cacheTopoReservadoPx: number | null = null;
	let cacheBaseReservadaPx: number | null = null;
	let cacheModoMovelBase: boolean | null = null;
	let cacheAreaUtil: AreaUtilQuarto | null = null;
	let cacheAreaLargura = 0;
	let cacheAreaAltura = 0;

	const invalidarMedidas = (): void => {
		cacheTopoReservadoPx = null;
		cacheBaseReservadaPx = null;
		cacheModoMovelBase = null;
		cacheAreaUtil = null;
	};

	const ehPonteiroGrosso = (): boolean =>
		typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

	const ehModoMovel = (largura: number, altura: number): boolean =>
		altura > largura || largura <= 768 || ehPonteiroGrosso();

	const sincronizarVisualViewport = (): void => {
		const vv = window.visualViewport;
		if (!vv) {
			raiz.style.setProperty('--wr-nav-vv-topo', '0px');
			raiz.style.setProperty('--wr-nav-vv-base', '0px');
			return;
		}
		const topo = Math.max(0, Math.round(vv.offsetTop));
		const base = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
		raiz.style.setProperty('--wr-nav-vv-topo', `${topo}px`);
		raiz.style.setProperty('--wr-nav-vv-base', `${base}px`);
	};

	const onVisualViewport = (): void => {
		sincronizarVisualViewport();
		invalidarMedidas();
		cb.aoMudarViewportVisual();
	};

	window.visualViewport?.addEventListener('resize', onVisualViewport);
	window.visualViewport?.addEventListener('scroll', onVisualViewport);

	const medirTopoReservadoPx = (): number => {
		if (cacheTopoReservadoPx !== null) return cacheTopoReservadoPx;
		const header = document.querySelector<HTMLElement>('header');
		if (header) {
			const rect = header.getBoundingClientRect();
			if (rect.height > 0) {
				cacheTopoReservadoPx = Math.max(ALTURA_HEADER_FALLBACK_PX, Math.ceil(rect.bottom));
				return cacheTopoReservadoPx;
			}
		}
		cacheTopoReservadoPx = ALTURA_HEADER_FALLBACK_PX;
		return cacheTopoReservadoPx;
	};

	const medirBaseReservadaPx = (largura: number, altura: number): number => {
		const movel = ehModoMovel(largura, altura);
		if (cacheBaseReservadaPx !== null && cacheModoMovelBase === movel) {
			return cacheBaseReservadaPx;
		}
		const vv = window.visualViewport;
		const barraNavegador = vv ? Math.max(0, window.innerHeight - (vv.height + vv.offsetTop)) : 0;
		if (!movel) {
			cacheModoMovelBase = false;
			cacheBaseReservadaPx = barraNavegador;
			return cacheBaseReservadaPx;
		}
		let alturaBarra = ALTURA_BARRA_MOVEL_FALLBACK_PX;
		if (barraMovel && !barraMovel.hidden) {
			const r = barraMovel.getBoundingClientRect();
			if (r.height > 0) alturaBarra = Math.ceil(r.height) + 12;
		} else {
			alturaBarra = ALTURA_BARRA_MOVEL_FALLBACK_PX + 12;
		}
		cacheModoMovelBase = true;
		cacheBaseReservadaPx = alturaBarra + barraNavegador;
		return cacheBaseReservadaPx;
	};

	const obterAreaUtil = (largura: number, altura: number): AreaUtilQuarto => {
		if (cacheAreaUtil && cacheAreaLargura === largura && cacheAreaAltura === altura) {
			return cacheAreaUtil;
		}
		const topo = medirTopoReservadoPx();
		const base = medirBaseReservadaPx(largura, altura);
		cacheAreaLargura = largura;
		cacheAreaAltura = altura;
		cacheAreaUtil = calcularAreaUtil(largura, altura, topo, base);
		return cacheAreaUtil;
	};

	let voltarAtivadoPorTeclado = false;
	const onVoltarKeyDown = (ev: KeyboardEvent): void => {
		if (ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') {
			voltarAtivadoPorTeclado = true;
		}
	};
	const onVoltar = (ev: MouseEvent): void => {
		const porTeclado = ev.detail === 0 || voltarAtivadoPorTeclado;
		voltarAtivadoPorTeclado = false;
		cb.aoClicarVoltar(porTeclado);
	};
	const onAnt = (): void => cb.aoClicarAnteriorMovel();
	const onProx = (): void => cb.aoClicarProximaMovel();
	const onNomeMovel = (): void => cb.aoClicarNomeMovel();

	btnVoltar?.addEventListener('keydown', onVoltarKeyDown);
	btnVoltar?.addEventListener('click', onVoltar);
	btnAnt?.addEventListener('click', onAnt);
	btnProx?.addEventListener('click', onProx);
	btnNomeMovel?.addEventListener('click', onNomeMovel);

	const ativar = (): void => {
		sincronizarVisualViewport();
		raiz.hidden = false;
		raiz.dataset.navAtiva = '1';
		superficie.style.cursor = 'grab';
	};

	const atualizarEstadoUi: ControladorInterfaceQuarto['atualizarEstadoUi'] = ({
		nivel,
		obraAtual,
		obraEnquadrada,
		obraEtiqueta,
		etiquetaPorFoco,
		emViagem,
		camera,
		largura,
		altura,
	}) => {
		const movel = ehModoMovel(largura, altura);
		raiz.dataset.navNivel = nivel;
		raiz.dataset.navModo = movel ? 'movel' : 'computador';

		// Botão Voltar: sempre no mesmo lugar, visível somente quando aproximado numa Obra
		if (btnVoltar) {
			const mostrarVoltar = nivel === 'obra';
			const alvoVis = mostrarVoltar ? '1' : '0';
			if (btnVoltar.dataset.visivel !== alvoVis) {
				btnVoltar.dataset.visivel = alvoVis;
				btnVoltar.tabIndex = mostrarVoltar ? 0 : -1;
				btnVoltar.setAttribute('aria-hidden', mostrarVoltar ? 'false' : 'true');
			}
		}

		// Barra móvel: sempre visível no celular com o nome da Obra enquadrada + setas ≥ 44 px
		if (barraMovel) {
			const mostrarBarra = movel && Boolean(obraAtual ?? obraEnquadrada);
			barraMovel.hidden = !mostrarBarra;
			const obraBarra = nivel === 'obra' ? obraAtual : obraEnquadrada;
			if (btnNomeMovel && obraBarra) {
				btnNomeMovel.textContent = obraBarra.spec.nome;
				btnNomeMovel.setAttribute(
					'aria-label',
					nivel === 'obra'
						? `${obraBarra.spec.nome} — Obra aproximada`
						: `Aproximar ${obraBarra.spec.nome}`,
				);
			}
		}

		// Etiqueta discreta junto da Obra somente no nível 'quarto' (nunca duplica plaqueta/barra na Obra aproximada)
		if (etiquetaEl && etiquetaTextoEl) {
			const deveMostrar =
				nivel === 'quarto' && Boolean(obraEtiqueta) && !emViagem && (!movel || etiquetaPorFoco);
			if (deveMostrar && obraEtiqueta) {
				const areaUtil = obterAreaUtil(largura, altura);
				const ancora = projetarAncoraEtiquetaTela(obraEtiqueta, camera, areaUtil);
				if (ancora.visivel) {
					etiquetaTextoEl.textContent = obraEtiqueta.spec.nome;
					etiquetaEl.dataset.foco = etiquetaPorFoco ? '1' : '0';
					etiquetaEl.style.transform = `translate3d(${Math.round(ancora.x)}px, ${Math.round(ancora.y)}px, 0) translate(-50%, -100%)`;
					etiquetaEl.hidden = false;
				} else {
					etiquetaEl.hidden = true;
				}
			} else {
				etiquetaEl.hidden = true;
				etiquetaEl.dataset.foco = '0';
			}
		}
	};

	const anunciar = (mensagem: string): void => {
		if (!liveEl || !mensagem) return;
		if (mensagem === ultimoAnuncio) {
			liveEl.textContent = '';
			window.requestAnimationFrame(() => {
				if (liveEl) liveEl.textContent = mensagem;
			});
		} else {
			liveEl.textContent = mensagem;
		}
		ultimoAnuncio = mensagem;
	};

	const cancelarEsmaecimento = (canvas: HTMLCanvasElement): void => {
		if (rafFade !== 0) {
			window.cancelAnimationFrame(rafFade);
			rafFade = 0;
		}
		if (cancelarFadeAtual) {
			const cbCancel = cancelarFadeAtual;
			cancelarFadeAtual = null;
			cbCancel();
		}
		canvas.style.opacity = '1';
	};

	const executarEsmaecimentoCanvas = (
		canvas: HTMLCanvasElement,
		duracaoS: number,
		aoTrocar: () => void,
	): Promise<void> => {
		cancelarEsmaecimento(canvas);
		const inicio = performance.now();
		const durMs = Math.max(80, duracaoS * 1000);
		const metade = durMs * 0.45;
		let trocou = false;

		return new Promise<void>((resolve) => {
			cancelarFadeAtual = () => {
				if (!trocou) {
					trocou = true;
					aoTrocar();
				}
				resolve();
			};
			const passo = (agora: number): void => {
				const dt = agora - inicio;
				if (dt < metade) {
					canvas.style.opacity = Math.max(0.08, 1 - (dt / metade) * 0.92).toFixed(4);
					rafFade = window.requestAnimationFrame(passo);
					return;
				}
				if (!trocou) {
					trocou = true;
					aoTrocar();
				}
				const resto = Math.min(1, (dt - metade) / Math.max(1, durMs - metade));
				canvas.style.opacity = (0.08 + resto * 0.92).toFixed(4);
				if (resto < 1) {
					rafFade = window.requestAnimationFrame(passo);
					return;
				}
				rafFade = 0;
				cancelarFadeAtual = null;
				canvas.style.opacity = '1';
				resolve();
			};
			rafFade = window.requestAnimationFrame(passo);
		});
	};

	const destruir = (): void => {
		window.visualViewport?.removeEventListener('resize', onVisualViewport);
		window.visualViewport?.removeEventListener('scroll', onVisualViewport);
		btnVoltar?.removeEventListener('keydown', onVoltarKeyDown);
		btnVoltar?.removeEventListener('click', onVoltar);
		btnAnt?.removeEventListener('click', onAnt);
		btnProx?.removeEventListener('click', onProx);
		btnNomeMovel?.removeEventListener('click', onNomeMovel);
		if (rafFade !== 0) {
			window.cancelAnimationFrame(rafFade);
			rafFade = 0;
		}
		raiz.hidden = true;
		delete raiz.dataset.navAtiva;
	};

	return {
		raiz,
		superficie,
		ativar,
		invalidarMedidas,
		ehModoMovel,
		obterAreaUtil,
		atualizarEstadoUi,
		anunciar,
		executarEsmaecimentoCanvas,
		cancelarEsmaecimento,
		destruir,
	};
}

export type { IdObra };
