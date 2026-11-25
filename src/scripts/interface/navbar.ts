import type { IdObra } from '../quarto/vitrines/medidas';

/**
 * Idiomas publicados na barra. Na Fase 6, ao publicar `/en/`, basta incluir `'en'`
 * e renderizar o alternador no encaixe `[data-navbar-idioma]`.
 */
export const IDIOMAS_DISPONIVEIS = ['pt-BR'] as const;

/**
 * Gancho pequeno de integração para a Q4 (navegação no Quarto):
 * se registrado e retornar `true`, a Q4 assume o clique de uma Obra no Menu de Obras
 * (por exemplo, aproximar ou disparar Passagem curta); caso contrário, segue a rota Q5.
 */
export type GanchoMenuObras = (idObra: IdObra, url: string) => boolean | void;

let ganchoMenuObrasAtivo: GanchoMenuObras | null = null;
let navbarIniciada = false;

export function registrarGanchoMenuObras(gancho: GanchoMenuObras | null): () => void {
	ganchoMenuObrasAtivo = gancho;
	return () => {
		if (ganchoMenuObrasAtivo === gancho) {
			ganchoMenuObrasAtivo = null;
		}
	};
}

function normalizarCaminho(pathname: string): string {
	if (!pathname || pathname === '/' || pathname === '/index.html') return '/';
	const limpo = pathname.replace(/\/+/g, '/');
	return limpo.endsWith('/') ? limpo : `${limpo}/`;
}

function atualizarEstadoRotaAtual(headerEl: HTMLElement, pathname: string): void {
	const atual = normalizarCaminho(pathname);
	for (const link of headerEl.querySelectorAll<HTMLAnchorElement>('a[href]')) {
		let destino = '/';
		try {
			destino = normalizarCaminho(new URL(link.href, window.location.origin).pathname);
		} catch {
			continue;
		}
		const ativa = destino === atual;
		if (ativa) {
			link.setAttribute('aria-current', 'page');
		} else {
			link.removeAttribute('aria-current');
		}
		const ind = link.querySelector<HTMLElement>('.wr-menu-ind');
		if (ind) {
			ind.textContent = ativa ? '●' : '→';
		}
	}
}

function obterFocaveisVisiveis(container: HTMLElement): HTMLElement[] {
	const candidatos = container.querySelectorAll<HTMLElement>(
		'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
	);
	const out: HTMLElement[] = [];
	for (const el of candidatos) {
		const cs = window.getComputedStyle(el);
		if (cs.display === 'none' || cs.visibility === 'hidden') continue;
		const r = el.getBoundingClientRect();
		if (r.width === 0 && r.height === 0) continue;
		out.push(el);
	}
	return out;
}

function iniciarFraseInicial(): void {
	const root = document.documentElement;
	let dispensada = root.dataset.fraseDispensada === '1';
	let prontaDesdeMs = 0;
	let obsNav: MutationObserver | null = null;
	let obsRoot: MutationObserver | null = null;

	const dispensarPermanente = (): void => {
		if (dispensada) return;
		dispensada = true;
		root.dataset.fraseDispensada = '1';
		window.removeEventListener('pointerdown', aoGesto, true);
		window.removeEventListener('wheel', aoGesto, true);
		window.removeEventListener('keydown', aoTecla, true);
		window.removeEventListener('wr:navegacao-menu-obras', dispensarPermanente);
		window.removeEventListener('wr:navegacao-fim', aoNavFim);
		obsNav?.disconnect();
		obsRoot?.disconnect();
	};

	const dispensar = (): void => {
		if (dispensada) return;
		if (!root.classList.contains('quarto-ativo')) return;
		if (root.classList.contains('splash-ativa') || root.classList.contains('quarto-entrada-header')) {
			return;
		}
		if (root.dataset.headerLogoPronta !== '1') return;
		if (performance.now() - prontaDesdeMs < 180) return;

		dispensarPermanente();
	};

	const aoGesto = (): void => {
		dispensar();
	};

	const aoTecla = (ev: KeyboardEvent): void => {
		if (ev.key === 'Shift' || ev.key === 'Control' || ev.key === 'Alt' || ev.key === 'Meta') return;
		dispensar();
	};

	const aoNavFim = (): void => {
		dispensarPermanente();
	};

	// Link direto fora do Quarto ou volta de uma Obra (inclui modo carga sem splash): nunca reexibe na visita
	const navEl = document.querySelector<HTMLElement>('[data-quarto-nav]');
	if (
		normalizarCaminho(window.location.pathname) !== '/' ||
		Boolean((window as Window & { __wrSplashPuladaPorVolta?: boolean }).__wrSplashPuladaPorVolta) ||
		navEl?.dataset.navNivel === 'obra'
	) {
		dispensarPermanente();
		return;
	}

	const verificarPronta = (): void => {
		if (
			prontaDesdeMs === 0 &&
			root.dataset.headerLogoPronta === '1' &&
			root.classList.contains('quarto-ativo') &&
			!root.classList.contains('splash-ativa') &&
			!root.classList.contains('quarto-entrada-header')
		) {
			prontaDesdeMs = performance.now();
		}
	};

	verificarPronta();
	if (prontaDesdeMs === 0) {
		obsRoot = new MutationObserver(() => {
			verificarPronta();
			if (prontaDesdeMs > 0) obsRoot?.disconnect();
		});
		obsRoot.observe(root, {
			attributes: true,
			attributeFilter: ['class', 'data-header-logo-pronta'],
		});
	}

	if (navEl) {
		obsNav = new MutationObserver(() => {
			if (navEl.dataset.navNivel === 'obra') {
				dispensarPermanente();
			}
		});
		obsNav.observe(navEl, { attributes: true, attributeFilter: ['data-nav-nivel'] });
	}

	window.addEventListener('pointerdown', aoGesto, { capture: true, passive: true });
	window.addEventListener('wheel', aoGesto, { capture: true, passive: true });
	window.addEventListener('keydown', aoTecla, { capture: true });
	window.addEventListener('wr:navegacao-menu-obras', dispensarPermanente);
	window.addEventListener('wr:navegacao-fim', aoNavFim);
}

export function iniciarNavbar(): void {
	if (navbarIniciada) return;
	navbarIniciada = true;

	const headerEl = document.querySelector<HTMLElement>('header');
	if (!headerEl) return;

	atualizarEstadoRotaAtual(headerEl, window.location.pathname);
	iniciarFraseInicial();

	const detailsEl = headerEl.querySelector<HTMLDetailsElement>('[data-menu-obras]');
	const summaryEl = detailsEl?.querySelector<HTMLElement>('[data-menu-obras-gatilho]') ?? null;
	const painelEl = detailsEl?.querySelector<HTMLElement>('[data-menu-obras-painel]') ?? null;
	const fecharBtn = detailsEl?.querySelector<HTMLButtonElement>('[data-menu-obras-fechar]') ?? null;

	const sincronizarExpanded = (): void => {
		if (!detailsEl || !summaryEl) return;
		summaryEl.setAttribute('aria-expanded', detailsEl.open ? 'true' : 'false');
	};

	const fecharMenu = (devolverFoco: boolean): void => {
		if (!detailsEl || !detailsEl.open) return;
		detailsEl.open = false;
		sincronizarExpanded();
		if (devolverFoco) {
			summaryEl?.focus({ preventScroll: true });
		}
	};

	const abrirMenu = (focarPrimeiro: boolean): void => {
		if (!detailsEl) return;
		if (!detailsEl.open) {
			detailsEl.open = true;
			sincronizarExpanded();
		}
		if (focarPrimeiro && painelEl) {
			const itens = obterFocaveisVisiveis(painelEl);
			const primeiroLink = itens.find((el) => el.tagName === 'A') ?? itens[0];
			primeiroLink?.focus({ preventScroll: true });
		}
	};

	if (detailsEl && summaryEl && painelEl) {
		sincronizarExpanded();

		detailsEl.addEventListener('toggle', () => {
			sincronizarExpanded();
			if (detailsEl.open) {
				// Pré-busca as Obras assim que o visitante abre o Menu de Obras
				for (const link of painelEl.querySelectorAll<HTMLAnchorElement>('a[data-menu-obra]')) {
					const id = link.dataset.menuObra as IdObra | undefined;
					if (id) window.__wrRotas?.prebuscarObra?.(id);
				}
			}
		});

		summaryEl.addEventListener('keydown', (ev) => {
			if (ev.key === 'ArrowDown') {
				ev.preventDefault();
				ev.stopPropagation();
				abrirMenu(true);
			} else if (ev.key === 'ArrowUp') {
				ev.preventDefault();
				ev.stopPropagation();
				abrirMenu(false);
				const itens = obterFocaveisVisiveis(painelEl);
				itens[itens.length - 1]?.focus({ preventScroll: true });
			} else if (ev.key === 'Enter' || ev.key === ' ') {
				ev.stopPropagation();
				if (!detailsEl.open) {
					ev.preventDefault();
					abrirMenu(true);
				}
			} else if (detailsEl.open && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
				ev.preventDefault();
				ev.stopPropagation();
			}
		});

		fecharBtn?.addEventListener('click', () => {
			fecharMenu(true);
		});

		// Disclosure simples (sem foco preso): Tab sai naturalmente e fecha o painel ao perder o foco
		detailsEl.addEventListener('focusout', (ev) => {
			if (!detailsEl.open) return;
			const destino = ev.relatedTarget as Node | null;
			if (destino && !detailsEl.contains(destino)) {
				fecharMenu(false);
			}
		});

		// Navegação por setas entre links mantendo eventos isolados da Q4
		painelEl.addEventListener('keydown', (ev) => {
			if (!detailsEl.open) return;
			if (ev.key === 'Enter' || ev.key === ' ') {
				ev.stopPropagation();
				return;
			}
			if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
				ev.preventDefault();
				ev.stopPropagation();
				return;
			}

			const links = obterFocaveisVisiveis(painelEl).filter((el) => el.tagName === 'A');
			if (links.length === 0) return;
			const idx = links.indexOf(document.activeElement as HTMLElement);

			if (ev.key === 'ArrowDown') {
				ev.preventDefault();
				ev.stopPropagation();
				const proximo = idx < 0 ? 0 : (idx + 1) % links.length;
				links[proximo]?.focus({ preventScroll: true });
			} else if (ev.key === 'ArrowUp') {
				ev.preventDefault();
				ev.stopPropagation();
				const anterior = idx <= 0 ? links.length - 1 : idx - 1;
				links[anterior]?.focus({ preventScroll: true });
			} else if (ev.key === 'Home') {
				ev.preventDefault();
				ev.stopPropagation();
				links[0]?.focus({ preventScroll: true });
			} else if (ev.key === 'End') {
				ev.preventDefault();
				ev.stopPropagation();
				links[links.length - 1]?.focus({ preventScroll: true });
			}
		});

		// Captura Esc antes da Q4 e do roteador (Q5) para fechar o menu antes de subir um nível
		window.addEventListener(
			'keydown',
			(ev) => {
				if (ev.key !== 'Escape' || !detailsEl.open) return;
				ev.preventDefault();
				ev.stopPropagation();
				ev.stopImmediatePropagation();
				fecharMenu(true);
			},
			true,
		);

		// Fecha ao clicar fora do Menu de Obras
		document.addEventListener('pointerdown', (ev) => {
			if (!detailsEl.open) return;
			const alvo = ev.target as Node | null;
			if (alvo && detailsEl.contains(alvo)) return;
			fecharMenu(false);
		});

		// Pré-busca no hover/foco e sinalização de origem Menu de Obras para Passagem curta (Fase 4)
		for (const link of painelEl.querySelectorAll<HTMLAnchorElement>('a[data-menu-obra]')) {
			const id = link.dataset.menuObra as IdObra | undefined;
			if (!id) continue;
			const prebuscar = (): void => {
				window.__wrRotas?.prebuscarObra?.(id);
			};
			link.addEventListener('pointerenter', prebuscar);
			link.addEventListener('focus', prebuscar);
			link.addEventListener('click', (ev) => {
				if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) {
					return;
				}
				document.documentElement.dataset.wrOrigemNavegacao = 'menu-obras';
				window.dispatchEvent(
					new CustomEvent('wr:navegacao-menu-obras', {
						detail: { obraId: id, url: link.getAttribute('href') ?? '' },
					}),
				);
				fecharMenu(false);
				if (ganchoMenuObrasAtivo?.(id, link.href) === true) {
					ev.preventDefault();
				}
			});
		}

		const linkContatoMenu = painelEl.querySelector<HTMLAnchorElement>('a[data-menu-contato]');
		linkContatoMenu?.addEventListener('click', () => {
			fecharMenu(false);
		});
	}

	window.addEventListener('wr:navegacao-fim', (ev) => {
		fecharMenu(false);
		const destino = (ev as CustomEvent<{ destino?: string }>).detail?.destino ?? window.location.pathname;
		atualizarEstadoRotaAtual(headerEl, destino);
	});
}
