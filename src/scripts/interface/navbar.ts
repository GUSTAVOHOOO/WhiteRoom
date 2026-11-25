import { iniciarModoSimples } from '../modo-simples';
import type { IdObra } from '../quarto/vitrines/medidas';
import { normalizarCaminho } from '../rotas/caminho';

export const IDIOMAS_DISPONIVEIS = ['pt-BR'] as const;
export type GanchoMenuObras = (idObra: IdObra, url: string) => boolean | void;

let ganchoMenuObrasAtivo: GanchoMenuObras | null = null;
let navbarIniciada = false;

export function registrarGanchoMenuObras(gancho: GanchoMenuObras | null): () => void {
	ganchoMenuObrasAtivo = gancho;
	return () => {
		if (ganchoMenuObrasAtivo === gancho) ganchoMenuObrasAtivo = null;
	};
}

const focar = (el: HTMLElement | null | undefined): void => el?.focus({ preventScroll: true });
const parar = (ev: Event): void => {
	ev.preventDefault();
	ev.stopPropagation();
};

function atualizarEstadoRotaAtual(headerEl: HTMLElement, pathname: string): void {
	const atual = normalizarCaminho(pathname);
	for (const link of headerEl.querySelectorAll<HTMLAnchorElement>('a[href]')) {
		let destino = '/';
		try {
			destino = normalizarCaminho(new URL(link.href, location.origin).pathname);
		} catch {
			continue;
		}
		const ativa = destino === atual;
		if (ativa) link.setAttribute('aria-current', 'page');
		else link.removeAttribute('aria-current');
		const ind = link.querySelector<HTMLElement>('.wr-menu-ind');
		if (ind) ind.textContent = ativa ? '●' : '→';
	}
}

function obterFocaveisVisiveis(container: HTMLElement): HTMLElement[] {
	const out: HTMLElement[] = [];
	for (const el of container.querySelectorAll<HTMLElement>(
		'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
	)) {
		const cs = getComputedStyle(el);
		if (cs.display === 'none' || cs.visibility === 'hidden') continue;
		const r = el.getBoundingClientRect();
		if (r.width || r.height) out.push(el);
	}
	return out;
}

function iniciarFraseInicial(): void {
	const root = document.documentElement;
	let dispensada = root.dataset.fraseDispensada === '1';
	let obsNav: MutationObserver | null = null;
	let ac: AbortController | null = null;

	const dispensarPermanente = (): void => {
		if (dispensada) return;
		dispensada = true;
		root.dataset.fraseDispensada = '1';
		ac?.abort();
		ac = null;
		obsNav?.disconnect();
	};

	const dispensar = (): void => {
		const cl = root.classList;
		if (
			dispensada ||
			!cl.contains('quarto-ativo') ||
			cl.contains('splash-ativa') ||
			cl.contains('quarto-entrada-header') ||
			root.dataset.headerLogoPronta !== '1'
		) {
			return;
		}
		dispensarPermanente();
	};

	const navEl = document.querySelector<HTMLElement>('[data-quarto-nav]');
	if (
		normalizarCaminho(location.pathname) !== '/' ||
		window.__wrSplashPuladaPorVolta ||
		navEl?.dataset.navNivel === 'obra'
	) {
		return dispensarPermanente();
	}

	if (navEl) {
		obsNav = new MutationObserver(() => {
			if (navEl.dataset.navNivel === 'obra') dispensarPermanente();
		});
		obsNav.observe(navEl, { attributes: true, attributeFilter: ['data-nav-nivel'] });
	}

	ac = new AbortController();
	const s = ac.signal;
	for (const e of ['pointerdown', 'wheel']) addEventListener(e, dispensar, { capture: true, passive: true, signal: s });
	addEventListener(
		'keydown',
		(ev) => {
			if (ev.key !== 'Shift' && ev.key !== 'Control' && ev.key !== 'Alt' && ev.key !== 'Meta') dispensar();
		},
		{ capture: true, signal: s },
	);
	for (const e of ['wr:navegacao-menu-obras', 'wr:rota-dom', 'wr:navegacao-fim']) {
		addEventListener(e, dispensarPermanente, { signal: s });
	}
}

export function iniciarNavbar(): void {
	if (navbarIniciada) return;
	navbarIniciada = true;
	iniciarModoSimples();

	const headerEl = document.querySelector<HTMLElement>('header');
	if (!headerEl) return;

	atualizarEstadoRotaAtual(headerEl, location.pathname);
	iniciarFraseInicial();

	const detailsEl = headerEl.querySelector<HTMLDetailsElement>('[data-menu-obras]');
	const summaryEl = detailsEl?.querySelector<HTMLElement>('[data-menu-obras-gatilho]') ?? null;
	const painelEl = detailsEl?.querySelector<HTMLElement>('[data-menu-obras-painel]') ?? null;
	const fecharBtn = detailsEl?.querySelector<HTMLButtonElement>('[data-menu-obras-fechar]') ?? null;

	const syncExp = (): void => {
		if (detailsEl && summaryEl) summaryEl.setAttribute('aria-expanded', detailsEl.open ? 'true' : 'false');
	};

	const fecharMenu = (devolverFoco: boolean): void => {
		if (!detailsEl?.open) return;
		detailsEl.open = false;
		syncExp();
		if (devolverFoco) focar(summaryEl);
	};

	const abrirMenu = (focarPrimeiro: boolean): void => {
		if (!detailsEl) return;
		if (!detailsEl.open) {
			detailsEl.open = true;
			syncExp();
		}
		if (focarPrimeiro && painelEl) {
			const itens = obterFocaveisVisiveis(painelEl);
			focar(itens.find((el) => el.tagName === 'A') ?? itens[0]);
		}
	};

	if (detailsEl && summaryEl && painelEl) {
		const linksObra = painelEl.querySelectorAll<HTMLAnchorElement>('a[data-menu-obra]');
		syncExp();
		detailsEl.addEventListener('toggle', () => {
			syncExp();
			if (detailsEl.open) {
				for (const link of linksObra) {
					const id = link.dataset.menuObra as IdObra | undefined;
					if (id) window.__wrRotas?.prebuscarObra?.(id);
				}
			}
		});

		summaryEl.addEventListener('keydown', (ev) => {
			const k = ev.key;
			if (k === 'ArrowDown') (parar(ev), abrirMenu(true));
			else if (k === 'ArrowUp') {
				parar(ev);
				abrirMenu(false);
				const itens = obterFocaveisVisiveis(painelEl);
				focar(itens[itens.length - 1]);
			} else if (k === 'Enter' || k === ' ') {
				ev.stopPropagation();
				if (!detailsEl.open) (ev.preventDefault(), abrirMenu(true));
			} else if (detailsEl.open && (k === 'ArrowLeft' || k === 'ArrowRight')) {
				parar(ev);
			}
		});

		if (fecharBtn) {
			fecharBtn.hidden = false;
			fecharBtn.addEventListener('click', () => fecharMenu(true));
		}

		detailsEl.addEventListener('focusout', (ev) => {
			const destino = ev.relatedTarget as Node | null;
			if (detailsEl.open && destino && !detailsEl.contains(destino)) fecharMenu(false);
		});

		painelEl.addEventListener('keydown', (ev) => {
			if (!detailsEl.open) return;
			const k = ev.key;
			if (k === 'Enter' || k === ' ') return ev.stopPropagation();
			if (k === 'ArrowLeft' || k === 'ArrowRight') return parar(ev);
			const links = obterFocaveisVisiveis(painelEl).filter((el) => el.tagName === 'A');
			if (!links.length) return;
			const idx = links.indexOf(document.activeElement as HTMLElement);
			const alvo =
				k === 'ArrowDown'
					? idx < 0
						? 0
						: (idx + 1) % links.length
					: k === 'ArrowUp'
						? idx <= 0
							? links.length - 1
							: idx - 1
						: k === 'Home'
							? 0
							: k === 'End'
								? links.length - 1
								: -1;
			if (alvo >= 0) (parar(ev), focar(links[alvo]));
		});

		addEventListener(
			'keydown',
			(ev) => {
				if (ev.key !== 'Escape' || !detailsEl.open) return;
				parar(ev);
				ev.stopImmediatePropagation();
				fecharMenu(true);
			},
			true,
		);

		document.addEventListener('pointerdown', (ev) => {
			const alvo = ev.target as Node | null;
			if (detailsEl.open && (!alvo || !detailsEl.contains(alvo))) fecharMenu(false);
		});

		for (const link of linksObra) {
			const id = link.dataset.menuObra as IdObra | undefined;
			if (!id) continue;
			const prebuscar = (): void => window.__wrRotas?.prebuscarObra?.(id);
			link.addEventListener('pointerenter', prebuscar);
			link.addEventListener('focus', prebuscar);
			link.addEventListener('click', (ev) => {
				if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
				document.documentElement.dataset.wrOrigemNavegacao = 'menu-obras';
				dispatchEvent(
					new CustomEvent('wr:navegacao-menu-obras', {
						detail: { obraId: id, url: link.getAttribute('href') ?? '' },
					}),
				);
				fecharMenu(false);
				if (ganchoMenuObrasAtivo?.(id, link.href) === true) ev.preventDefault();
			});
		}

		painelEl.querySelector<HTMLAnchorElement>('a[data-menu-contato]')?.addEventListener('click', () => fecharMenu(false));
	}

	const sincronizarRota = (ev: Event): void => {
		fecharMenu(false);
		atualizarEstadoRotaAtual(headerEl, (ev as CustomEvent<{ destino?: string }>).detail?.destino ?? location.pathname);
	};
	addEventListener('wr:rota-dom', sincronizarRota);
	addEventListener('wr:navegacao-fim', sincronizarRota);
}
