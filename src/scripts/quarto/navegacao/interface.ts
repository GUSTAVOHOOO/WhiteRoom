import type * as THREE from 'three';
import type { IdObra, InstanciaVitrine } from '../vitrines';
import { calcularAreaUtil, projetarAncoraEtiquetaTela } from './poses';
import type { AreaUtilQuarto, NivelQuarto } from './tipos';

export interface CallbacksInterfaceQuarto {
	aoVoltar: (porTeclado: boolean) => void;
	aoTrocar: (direcao: 1 | -1) => void;
	aoNome: () => void;
	aoViewport: () => void;
}

export interface ControladorInterfaceQuarto {
	readonly raiz: HTMLElement;
	readonly superficie: HTMLElement;
	ativar: () => void;
	invalidar: () => void;
	ehMovel: (largura: number, altura: number) => boolean;
	areaUtil: (largura: number, altura: number) => AreaUtilQuarto;
	atualizar: (opts: {
		nivel: NivelQuarto;
		atual: InstanciaVitrine | null;
		enq: InstanciaVitrine | null;
		etiqueta: InstanciaVitrine | null;
		foco: boolean;
		viagem: boolean;
		cam: THREE.PerspectiveCamera;
		w: number;
		h: number;
	}) => void;
	anunciar: (mensagem: string) => void;
	esmaecer: (canvas: HTMLCanvasElement, duracaoS: number, aoTrocar: () => void) => Promise<void>;
	cancelarFade: (canvas: HTMLCanvasElement) => void;
	pausar: () => void;
	retomar: () => void;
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
	if (!raiz) return null;
	const q = <T extends HTMLElement = HTMLElement>(s: string) => raiz.querySelector<T>(s);
	const superficie = q('[data-nav-superficie]');
	if (!superficie) return null;
	const btnVoltar = q<HTMLButtonElement>('[data-nav-voltar]');
	const etiquetaEl = q('[data-nav-etiqueta]');
	const etiquetaTextoEl = q('[data-nav-etiqueta-texto]');
	const barraMovel = q('[data-nav-barra-movel]');
	const btnAnt = q<HTMLButtonElement>('[data-nav-ant]');
	const btnProx = q<HTMLButtonElement>('[data-nav-prox]');
	const btnNomeMovel = q<HTMLButtonElement>('[data-nav-nome-movel]');
	const liveEl = q('[data-nav-live]');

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

	const ehBarraCentralMovel = (largura: number, altura: number): boolean =>
		ehModoMovel(largura, altura) && !(altura <= 440 && largura / Math.max(1, altura) >= 1.75);

	const sincronizarVisualViewport = (): void => {
		const vv = window.visualViewport;
		const topo = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
		const base = vv ? Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop))) : 0;
		raiz.style.setProperty('--vv-t', `${topo}px`);
		raiz.style.setProperty('--vv-b', `${base}px`);
	};

	const onVisualViewport = (): void => {
		sincronizarVisualViewport();
		invalidarMedidas();
		cb.aoViewport();
	};

	let ac: AbortController | null = null;
	let destruido = false;
	let voltarPorTeclado = false;

	const anexarOuvintes = (): void => {
		if (destruido || ac) return;
		ac = new AbortController();
		const opt = { signal: ac.signal };
		window.visualViewport?.addEventListener('resize', onVisualViewport, opt);
		window.visualViewport?.addEventListener('scroll', onVisualViewport, opt);
		btnVoltar?.addEventListener(
			'keydown',
			(ev) => {
				if (ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') voltarPorTeclado = true;
			},
			opt,
		);
		btnVoltar?.addEventListener(
			'click',
			(ev) => {
				const porTeclado = ev.detail === 0 || voltarPorTeclado;
				voltarPorTeclado = false;
				cb.aoVoltar(porTeclado);
			},
			opt,
		);
		btnAnt?.addEventListener('click', () => cb.aoTrocar(-1), opt);
		btnProx?.addEventListener('click', () => cb.aoTrocar(1), opt);
		btnNomeMovel?.addEventListener('click', () => cb.aoNome(), opt);
	};

	anexarOuvintes();

	const medirTopoReservadoPx = (): number => {
		if (cacheTopoReservadoPx !== null) return cacheTopoReservadoPx;
		const rect = document.querySelector<HTMLElement>('header')?.getBoundingClientRect();
		cacheTopoReservadoPx =
			rect && rect.height > 0 ? Math.max(ALTURA_HEADER_FALLBACK_PX, Math.ceil(rect.bottom)) : ALTURA_HEADER_FALLBACK_PX;
		return cacheTopoReservadoPx;
	};

	const medirBaseReservadaPx = (largura: number, altura: number): number => {
		const reservaBarra = ehBarraCentralMovel(largura, altura);
		if (cacheBaseReservadaPx !== null && cacheModoMovelBase === reservaBarra) return cacheBaseReservadaPx;
		const vv = window.visualViewport;
		const barraNav = vv ? Math.max(0, window.innerHeight - (vv.height + vv.offsetTop)) : 0;
		cacheModoMovelBase = reservaBarra;
		if (!reservaBarra) {
			cacheBaseReservadaPx = barraNav;
			return barraNav;
		}
		const r = barraMovel && !barraMovel.hidden ? barraMovel.getBoundingClientRect() : null;
		const alturaBarra = r && r.height > 0 ? Math.ceil(r.height) + 12 : ALTURA_BARRA_MOVEL_FALLBACK_PX + 12;
		cacheBaseReservadaPx = alturaBarra + barraNav;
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

	const ativar = (): void => {
		sincronizarVisualViewport();
		raiz.hidden = false;
		raiz.dataset.navAtiva = '1';
		superficie.style.cursor = 'grab';
	};

	const atualizar: ControladorInterfaceQuarto['atualizar'] = ({
		nivel,
		atual,
		enq,
		etiqueta,
		foco,
		viagem,
		cam,
		w,
		h,
	}) => {
		const movel = ehModoMovel(w, h);
		raiz.dataset.navNivel = nivel;
		raiz.dataset.navModo = movel ? 'movel' : 'computador';

		if (btnVoltar) {
			const mostrar = nivel === 'obra';
			const alvoVis = mostrar ? '1' : '0';
			if (btnVoltar.dataset.visivel !== alvoVis) {
				btnVoltar.dataset.visivel = alvoVis;
				btnVoltar.tabIndex = mostrar ? 0 : -1;
				btnVoltar.setAttribute('aria-hidden', mostrar ? 'false' : 'true');
			}
		}

		if (barraMovel) {
			const obraBarra = nivel === 'obra' ? atual : enq;
			barraMovel.hidden = !(movel && Boolean(atual ?? enq));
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

		if (etiquetaEl && etiquetaTextoEl) {
			const deveMostrar = nivel === 'quarto' && Boolean(etiqueta) && !viagem && (!movel || foco);
			if (deveMostrar && etiqueta) {
				const ancora = projetarAncoraEtiquetaTela(etiqueta, cam, obterAreaUtil(w, h));
				if (ancora.visivel) {
					etiquetaTextoEl.textContent = etiqueta.spec.nome;
					etiquetaEl.dataset.foco = foco ? '1' : '0';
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

	const cancelarFade = (canvas: HTMLCanvasElement): void => {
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

	const esmaecer = (canvas: HTMLCanvasElement, duracaoS: number, aoTrocar: () => void): Promise<void> => {
		cancelarFade(canvas);
		const inicio = performance.now();
		const durMs = Math.max(80, duracaoS * 1000);
		const metade = durMs * 0.45;
		let trocou = false;
		const trocar = (): void => {
			if (trocou) return;
			trocou = true;
			aoTrocar();
		};

		return new Promise<void>((resolve) => {
			cancelarFadeAtual = () => {
				trocar();
				resolve();
			};
			const passo = (agora: number): void => {
				const dt = agora - inicio;
				if (dt >= durMs) {
					trocar();
					rafFade = 0;
					cancelarFadeAtual = null;
					canvas.style.opacity = '1';
					resolve();
					return;
				}
				if (dt >= metade) trocar();
				const op =
					dt < metade
						? Math.max(0.08, 1 - (dt / metade) * 0.92)
						: 0.08 + ((dt - metade) / Math.max(1, durMs - metade)) * 0.92;
				canvas.style.opacity = op.toFixed(4);
				rafFade = window.requestAnimationFrame(passo);
			};
			rafFade = window.requestAnimationFrame(passo);
		});
	};

	const pausar = (): void => {
		ac?.abort();
		ac = null;
		voltarPorTeclado = false;
		if (rafFade !== 0) {
			window.cancelAnimationFrame(rafFade);
			rafFade = 0;
		}
		cancelarFadeAtual = null;
		raiz.hidden = true;
		delete raiz.dataset.navAtiva;
		superficie.style.cursor = '';
		if (btnVoltar) {
			btnVoltar.dataset.visivel = '0';
			btnVoltar.tabIndex = -1;
			btnVoltar.setAttribute('aria-hidden', 'true');
		}
		if (etiquetaEl) {
			etiquetaEl.hidden = true;
			etiquetaEl.dataset.foco = '0';
		}
		if (barraMovel) {
			barraMovel.hidden = true;
		}
	};

	const retomar = (): void => {
		if (destruido) return;
		anexarOuvintes();
		invalidarMedidas();
		ativar();
	};

	const destruir = (): void => {
		destruido = true;
		pausar();
		delete raiz.dataset.navNivel;
		delete raiz.dataset.navModo;
		raiz.style.removeProperty('--vv-t');
		raiz.style.removeProperty('--vv-b');
		if (liveEl) liveEl.textContent = '';
		ultimoAnuncio = '';
	};

	return {
		raiz,
		superficie,
		ativar,
		invalidar: invalidarMedidas,
		ehMovel: ehModoMovel,
		areaUtil: obterAreaUtil,
		atualizar,
		anunciar,
		esmaecer,
		cancelarFade,
		pausar,
		retomar,
		destruir,
	};
}

export type { IdObra };
