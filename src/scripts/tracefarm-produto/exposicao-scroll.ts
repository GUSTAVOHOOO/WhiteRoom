/**
 * Controlador de rolagem da Obra TraceFarm (Atos 3, 4 e 5).
 * - ZERO bytes de Three.js (roda limpo no link direto!).
 * - 0 quadros/s e 0 rAFs quando a página está parada.
 * - Movimento reduzido: cenas paradas limpas sem sticky.
 */

const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
const sub = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const smooth = (x: number): number => {
	const t = clamp(x);
	return t * t * (3 - 2 * t);
};
const easeOut = (x: number): number => 1 - Math.pow(1 - clamp(x), 3);

export const URL_CSS_TRACEFARM = '/assets/tracefarm/tracefarm-produto.css';

export function garantirCssTraceFarm(): Promise<void> {
	const existente = document.querySelector<HTMLLinkElement>('link[data-tf-css="1"]');
	if (existente) {
		if (existente.sheet) return Promise.resolve();
		return new Promise<void>((resolve) => {
			existente.addEventListener('load', () => resolve(), { once: true });
			existente.addEventListener('error', () => resolve(), { once: true });
			setTimeout(resolve, 600);
		});
	}
	return new Promise<void>((resolve) => {
		const link = document.createElement('link');
		link.rel = 'stylesheet';
		link.href = URL_CSS_TRACEFARM;
		link.dataset.tfCss = '1';
		link.addEventListener('load', () => resolve(), { once: true });
		link.addEventListener('error', () => resolve(), { once: true });
		document.head.appendChild(link);
		setTimeout(resolve, 800);
	});
}

export interface ApiDebugTraceFarm {
	scrollToFraction: (frac: number) => void;
	getState: () => {
		scrollY: number;
		maxScroll: number;
		globalP: number;
		heroP: number;
		journeyP: number;
		seoP: number;
		panelP: number;
		footerP: number;
		passportDeg: number;
		rafPending: boolean;
		morphProgress: number | null;
	};
	setMorphProgress?: (t: number) => void;
}

declare global {
	interface Window {
		__tfProduto?: ApiDebugTraceFarm;
	}
}

export function montarExposicaoTraceFarm(mainEl: HTMLElement): () => void {
	const root = document.documentElement;
	const reduzido = Boolean(matchMedia?.('(prefers-reduced-motion: reduce)').matches);

	void garantirCssTraceFarm();
	root.classList.add('tf-exposicao-ativa');
	if (!reduzido) {
		root.classList.add('tf-scroll-ativo');
	}

	const heroSec = mainEl.querySelector<HTMLElement>('[data-tf-chapter="hero"]');
	const journeySec = mainEl.querySelector<HTMLElement>('[data-tf-chapter="journey"]');
	const seoSec = mainEl.querySelector<HTMLElement>('[data-tf-chapter="seo"]');
	const panelSec = mainEl.querySelector<HTMLElement>('[data-tf-chapter="panel"]');
	const footerSec = mainEl.querySelector<HTMLElement>('[data-tf-chapter="footer"]');

	const progressBar = mainEl.querySelector<HTMLElement>('#tf-scroll-progress-bar');
	const passportBook = mainEl.querySelector<HTMLElement>('#tf-hero-passport');
	const passportCaption = mainEl.querySelector<HTMLElement>('#tf-passport-caption');
	const navLinks = Array.from(mainEl.querySelectorAll<HTMLAnchorElement>('.tf-header-nav a'));

	const stageCards = Array.from(mainEl.querySelectorAll<HTMLElement>('.tf-stage-card'));
	const faqItems = Array.from(mainEl.querySelectorAll<HTMLDetailsElement>('.tf-faq-item'));
	const topicItems = Array.from(mainEl.querySelectorAll<HTMLElement>('.tf-topic-list li'));
	const normItems = Array.from(mainEl.querySelectorAll<HTMLElement>('.tf-norms li'));
	const discRails = {
		design: mainEl.querySelector<HTMLElement>('[data-tf-discipline="design"]'),
		marketing: mainEl.querySelector<HTMLElement>('[data-tf-discipline="marketing"]'),
		seo: mainEl.querySelector<HTMLElement>('[data-tf-discipline="seo"]'),
		dev: mainEl.querySelector<HTMLElement>('[data-tf-discipline="dev"]'),
	};

	const userToggledFaq = new Set<number>();
	const ac = new AbortController();
	const { signal } = ac;

	faqItems.forEach((det, idx) => {
		det.querySelector('summary')?.addEventListener(
			'click',
			() => {
				userToggledFaq.add(idx);
			},
			{ signal },
		);
	});

	interface FlipSlotDelta {
		dx: number;
		dy: number;
	}
	let flipDeltas: FlipSlotDelta[] = stageCards.map(() => ({ dx: 0, dy: 0 }));

	const medirFlipEtapas = (): void => {
		if (!stageCards.length) return;
		for (const c of stageCards) {
			c.style.setProperty('--flip-x', '0px');
			c.style.setProperty('--flip-y', '0px');
		}
		const rects = stageCards.map((c) => c.getBoundingClientRect());
		flipDeltas = stageCards.map((c, idx) => {
			const egoSlot = Number(c.dataset.egoSlot ?? idx);
			const targetRect = rects[egoSlot] ?? rects[idx];
			const curRect = rects[idx];
			return {
				dx: targetRect.left - curRect.left,
				dy: targetRect.top - curRect.top,
			};
		});
	};

	interface MetricaSecao {
		top: number;
		height: number;
	}
	const metricas = {
		hero: { top: 0, height: 1 },
		journey: { top: 0, height: 1 },
		seo: { top: 0, height: 1 },
		panel: { top: 0, height: 1 },
		footer: { top: 0, height: 1 },
		vh: window.innerHeight || 900,
		maxScroll: 1,
	};

	const medirSecoes = (): void => {
		const sy = window.scrollY;
		metricas.vh = window.innerHeight || 900;
		metricas.maxScroll = Math.max(1, document.documentElement.scrollHeight - metricas.vh);
		const ler = (el: HTMLElement | null): MetricaSecao => {
			if (!el) return { top: 0, height: 1 };
			const r = el.getBoundingClientRect();
			return { top: r.top + sy, height: Math.max(1, r.height) };
		};
		metricas.hero = ler(heroSec);
		metricas.journey = ler(journeySec);
		metricas.seo = ler(seoSec);
		metricas.panel = ler(panelSec);
		metricas.footer = ler(footerSec);
	};

	const progressoSecao = (m: MetricaSecao, y: number): number => {
		const span = Math.max(1, m.height - metricas.vh);
		return clamp((y - m.top) / span, 0, 1);
	};

	const progressoEntrada = (m: MetricaSecao, y: number): number => {
		const span = Math.max(metricas.vh * 1.15, m.height);
		return clamp((y + metricas.vh - m.top) / Math.max(1, span), 0, 1);
	};

	let ultimoEstado = {
		globalP: 0,
		heroP: 0,
		journeyP: 0,
		seoP: 0,
		panelP: 0,
		footerP: 0,
		passportDeg: 0,
	};
	let lastHeroP = -1;
	let lastJourneyP = -1;
	let lastSeoP = -1;
	let lastPanelP = -1;
	let lastFooterP = -1;
	let lastActiveId = '';
	let lastCaption = '';
	let lastPassportOpen = '';
	let lastDesignP = 0;

	// Controlador 3D do passaporte carregado sob demanda (0 B de Three.js aqui; 1 contexto WebGL da sala!)
	let modPp3d: typeof import('./passaporte-3d') | null = null;
	let pp3d: { atualizar: (heroP: number, designP: number, openDeg: number) => void; desmontar: () => void } | null = null;
	let pp3dCarregando = false;

	const ativarSePronto = (): void => {
		if (reduzido || signal.aborted || pp3d || !modPp3d) return;
		if (root.classList.contains('tf-em-passagem') || !mainEl.isConnected) return;
		pp3d = modPp3d.montarPassaporte3DNaPagina(mainEl);
		if (pp3d) {
			pp3d.atualizar(ultimoEstado.heroP, lastDesignP, ultimoEstado.passportDeg);
		}
	};

	const tentarAtivarPassaporte3D = (): void => {
		if (reduzido || signal.aborted || pp3d) return;
		// Só importa quando o palco WebGL único da sala já existe (vindo da sala ou após preload ocioso no link direto)
		if (!window.__wrRotas?.obterEstatisticasPalco()) return;
		if (modPp3d) {
			ativarSePronto();
			return;
		}
		if (pp3dCarregando) return;
		pp3dCarregando = true;
		void import('./passaporte-3d')
			.then((mod) => {
				pp3dCarregando = false;
				modPp3d = mod;
				ativarSePronto();
			})
			.catch(() => {
				pp3dCarregando = false;
			});
	};

	const aplicarCenaParadaReduzida = (): void => {
		heroSec?.style.setProperty('--pp-deg', '148deg');
		heroSec?.style.setProperty('--pp-shift', '1');
		heroSec?.style.setProperty('--hero-design', '0');
		journeySec?.style.setProperty('--rail-p', '1');
		journeySec?.style.setProperty('--mkt-p', '0');
		journeySec?.style.setProperty('--s07-o', '1');
		for (const c of stageCards) {
			c.dataset.reached = '1';
			c.style.setProperty('--st-o', '1');
		}
		seoSec?.style.setProperty('--seo-p', '1');
		seoSec?.style.setProperty('--seo-serp', '1');
		panelSec?.style.setProperty('--dev-p', '0');
		panelSec?.style.setProperty('--dev-site-o', '1');
		panelSec?.style.setProperty('--dev-layer-o', '1');
		panelSec?.style.setProperty('--sig-x', '1');
		footerSec?.style.setProperty('--horizon-p', '1');
	};

	const atualizarQuadrosRolagem = (yVisual = window.scrollY): void => {
		if (reduzido) {
			aplicarCenaParadaReduzida();
			return;
		}

		const globalP = clamp(yVisual / metricas.maxScroll, 0, 1);
		if (progressBar) {
			progressBar.style.transform = `scaleX(${globalP.toFixed(4)})`;
		}

		// --- CAPÍTULO 1: ABERTURA + PASSAPORTE + DESIGN (só muta DOM se heroP mudou!) ---
		const heroP = progressoSecao(metricas.hero, yVisual);
		let degDesign = ultimoEstado.passportDeg;
		if (heroP !== lastHeroP) {
			lastHeroP = heroP;
			const openIn = easeOut(sub(heroP, 0.02, 0.40));
			const designIn = smooth(sub(heroP, 0.44, 0.58));
			const designOut = smooth(sub(heroP, 0.86, 0.97));
			const designP = clamp(designIn * (1 - designOut), 0, 1);

			const degBase = openIn * 156;
			degDesign = degBase * (1 - designP) + 138 * designP;
			lastDesignP = designP;
			const ppShift = clamp(Math.sin((degDesign * Math.PI) / 180) * 0.5 + (degDesign / 156) * 0.65, 0, 1);

			if (heroSec) {
				heroSec.style.setProperty('--pp-deg', `${degDesign.toFixed(1)}deg`);
				heroSec.style.setProperty('--pp-shift', ppShift.toFixed(3));
				heroSec.style.setProperty('--hero-design', designP.toFixed(4));
			}
			const isOpen = degDesign >= 65 ? 'true' : 'false';
			if (passportBook && isOpen !== lastPassportOpen) {
				lastPassportOpen = isOpen;
				passportBook.dataset.open = isOpen;
			}
			const nextCaption =
				designP > 0.35
					? 'Construção em camadas · 0 px · 5 cores fixas'
					: degDesign >= 65
						? 'Passaporte aberto · Lote fictício TF-0426'
						: 'Passaporte de demonstração · Lote TF-0426';
			if (passportCaption && nextCaption !== lastCaption) {
				lastCaption = nextCaption;
				passportCaption.textContent = nextCaption;
			}
			if (discRails.design) {
				discRails.design.style.setProperty('--disc-o', designP.toFixed(3));
			}
		}
		pp3d?.atualizar(heroP, lastDesignP, degDesign);

		// --- CAPÍTULO 2: CAMINHO + MARKETING (FLIP REORDER REAL!) ---
		const journeyP = progressoSecao(metricas.journey, yVisual);
		if (journeyP !== lastJourneyP) {
			lastJourneyP = journeyP;
			const railP = easeOut(sub(journeyP, 0.0, 0.38));
			const s07O = smooth(sub(journeyP, 0.28, 0.42));

			const mktEnter = smooth(sub(journeyP, 0.39, 0.44));
			const mktExit = smooth(sub(journeyP, 0.94, 1.0));
			const mktP = clamp(mktEnter * (1 - mktExit), 0, 1);

			const egoPhase = smooth(sub(journeyP, 0.44, 0.49)) * (1 - smooth(sub(journeyP, 0.65, 0.70)));
			const clientPhase = smooth(sub(journeyP, 0.70, 0.75)) * (1 - mktExit);

			if (journeySec) {
				journeySec.style.setProperty('--rail-p', Math.max(0.06, railP).toFixed(4));
				journeySec.style.setProperty('--s07-o', s07O.toFixed(3));
				journeySec.style.setProperty('--mkt-p', mktP.toFixed(4));
				journeySec.style.setProperty('--mkt-ego', egoPhase.toFixed(4));
				journeySec.style.setProperty('--mkt-client', clientPhase.toFixed(4));
				journeySec.dataset.mktActive = mktP > 0.15 ? '1' : '0';
			}
			const inEgo = egoPhase >= 0.5;
			const slotPos = inEgo ? 1 : 0;
			let transitFade = 1;
			let nudgeY = 0;
			if (egoPhase > 0 && egoPhase < 1) {
				if (egoPhase <= 0.45) {
					const outP = smooth(sub(egoPhase, 0.0, 0.45));
					transitFade = 1 - outP;
					nudgeY = -10 * outP;
				} else if (egoPhase < 0.55) {
					transitFade = 0;
				} else {
					const inP = smooth(sub(egoPhase, 0.55, 1.0));
					transitFade = inP;
					nudgeY = 10 * (1 - inP);
				}
			}
			stageCards.forEach((card, idx) => {
				const threshold = idx / 6;
				const stO = smooth(sub(railP, Math.max(0, threshold - 0.08), Math.min(1, threshold + 0.12)));
				card.style.setProperty('--st-o', (Math.max(0.3, stO) * transitFade).toFixed(3));
				card.dataset.reached = railP >= threshold - 0.02 ? '1' : '0';
				card.dataset.inTransit = '0';

				const d = flipDeltas[idx] ?? { dx: 0, dy: 0 };
				card.style.setProperty('--flip-x', `${(d.dx * slotPos).toFixed(1)}px`);
				card.style.setProperty('--flip-y', `${(d.dy * slotPos + nudgeY).toFixed(1)}px`);
			});
			if (discRails.marketing) {
				discRails.marketing.style.setProperty('--disc-o', mktP.toFixed(3));
			}
		}

		// --- CAPÍTULO 3: PÁGINAS & PERGUNTAS + SEO ---
		const seoP = progressoSecao(metricas.seo, yVisual);
		if (seoP !== lastSeoP) {
			lastSeoP = seoP;
			if (!userToggledFaq.has(1) && faqItems[1]) {
				const shouldOpen = seoP >= 0.16 && seoP < 0.88;
				if (faqItems[1].open !== shouldOpen) faqItems[1].open = shouldOpen;
			}
			const seoBranch = easeOut(sub(seoP, 0.26, 0.56));
			const seoSerp = smooth(sub(seoP, 0.50, 0.72));
			if (seoSec) {
				seoSec.style.setProperty('--seo-p', seoBranch.toFixed(4));
				seoSec.style.setProperty('--seo-serp', seoSerp.toFixed(4));
			}
			topicItems.forEach((item, idx) => {
				const tp = smooth(sub(seoP, 0.28 + idx * 0.06, 0.42 + idx * 0.06));
				item.style.setProperty('--tp-o', tp.toFixed(3));
			});
			if (discRails.seo) {
				discRails.seo.style.setProperty('--disc-o', smooth(sub(seoP, 0.38, 0.54)).toFixed(3));
			}
		}

		// --- CAPÍTULO 4: PAINEL CLARO/ESCURO + DEV ---
		const panelP = progressoSecao(metricas.panel, yVisual);
		if (panelP !== lastPanelP) {
			lastPanelP = panelP;
			const sigX = easeOut(sub(panelP, 0.0, 0.26));
			const devIn = smooth(sub(panelP, 0.40, 0.56));
			const devOut = smooth(sub(panelP, 0.90, 0.99));
			const devP = clamp(devIn * (1 - devOut), 0, 1);
			const devSiteO = clamp(1 - smooth(sub(devP, 0.0, 0.44)), 0, 1);
			const devLayerO = clamp(smooth(sub(devP, 0.56, 1.0)), 0, 1);

			if (panelSec) {
				panelSec.style.setProperty('--sig-x', sigX.toFixed(4));
				panelSec.style.setProperty('--dev-p', devP.toFixed(4));
				panelSec.style.setProperty('--dev-site-o', devSiteO.toFixed(4));
				panelSec.style.setProperty('--dev-layer-o', devLayerO.toFixed(4));
				panelSec.dataset.devActive = devLayerO > 0.35 ? '1' : '0';
			}
			normItems.forEach((li, idx) => {
				const nm = smooth(sub(panelP, 0.01 + idx * 0.07, 0.14 + idx * 0.07));
				li.style.setProperty('--nm-o', Math.max(0.28, nm).toFixed(3));
			});
			if (discRails.dev) {
				discRails.dev.style.setProperty('--disc-o', devP.toFixed(3));
			}
		}

		// --- ATO 5: PAISAGEM DO FIM ---
		const footerP = progressoEntrada(metricas.footer, yVisual);
		if (footerP !== lastFooterP) {
			lastFooterP = footerP;
			footerSec?.style.setProperty('--horizon-p', easeOut(footerP).toFixed(4));
		}

		const activeId =
			panelP > 0.05
				? '#tf-painel'
				: seoP > 0.05
					? '#tf-paginas'
					: journeyP > 0.05
						? '#tf-caminho'
						: '#tf-abertura';
		if (activeId !== lastActiveId) {
			lastActiveId = activeId;
			for (const a of navLinks) {
				a.dataset.active = a.getAttribute('href') === activeId ? '1' : '0';
			}
		}

		ultimoEstado = {
			globalP,
			heroP,
			journeyP,
			seoP,
			panelP,
			footerP,
			passportDeg: degDesign,
		};
	};

	// Amortecimento visual leve (tau = 38 ms) em ponteiro fino (mouse/trackpad) sem sequestrar window.scrollY;
	// em toque (pointer: coarse), o dedo já tem inércia nativa do SO -> 1:1 direto + 1 rAF por evento de scroll (0 rAF parado!).
	const usaAmortecimento = !reduzido && !matchMedia?.('(pointer: coarse)').matches;
	let rafId = 0;
	let visualY = window.scrollY;
	let alvoY = window.scrollY;
	let lastTs = 0;
	const TAU_MS = 38;

	const passoAmortecido = (ts: number): void => {
		rafId = 0;
		const dt = lastTs > 0 ? Math.min(48, Math.max(4, ts - lastTs)) : 16.7;
		lastTs = ts;
		alvoY = window.scrollY;
		if (!usaAmortecimento) {
			visualY = alvoY;
			lastTs = 0;
			atualizarQuadrosRolagem(visualY);
			return;
		}
		const diff = alvoY - visualY;
		if (Math.abs(diff) <= 0.8 || Math.abs(diff) > metricas.vh * 0.65) {
			visualY = alvoY;
			lastTs = 0;
			atualizarQuadrosRolagem(visualY);
			return;
		}
		const alpha = 1 - Math.exp(-dt / TAU_MS);
		visualY += diff * alpha;
		atualizarQuadrosRolagem(visualY);
		rafId = requestAnimationFrame(passoAmortecido);
	};

	const agendarAtualizacao = (): void => {
		alvoY = window.scrollY;
		if (reduzido) {
			visualY = alvoY;
			atualizarQuadrosRolagem(visualY);
			return;
		}
		if (rafId) return;
		lastTs = 0;
		rafId = requestAnimationFrame(passoAmortecido);
	};

	const onResize = (): void => {
		medirSecoes();
		medirFlipEtapas();
		visualY = alvoY = window.scrollY;
		atualizarQuadrosRolagem(visualY);
	};

	window.addEventListener('scroll', agendarAtualizacao, { passive: true, signal });
	window.addEventListener('resize', onResize, { passive: true, signal });
	window.addEventListener(
		'wr:tf-passagem-fim',
		() => {
			medirSecoes();
			medirFlipEtapas();
			visualY = alvoY = window.scrollY;
			lastHeroP = -1;
			atualizarQuadrosRolagem(visualY);
			tentarAtivarPassaporte3D();
		},
		{ signal },
	);
	window.addEventListener('wr:quarto-ocioso-pronto', tentarAtivarPassaporte3D, { signal });

	if (!root.classList.contains('tf-em-passagem')) {
		medirSecoes();
		medirFlipEtapas();
		visualY = alvoY = window.scrollY;
		atualizarQuadrosRolagem(visualY);
	}
	tentarAtivarPassaporte3D();

	const prevMorph = window.__tfProduto?.setMorphProgress;
	window.__tfProduto = {
		scrollToFraction(frac: number) {
			medirSecoes();
			const y = Math.round(clamp(frac, 0, 1) * metricas.maxScroll);
			if (rafId) {
				cancelAnimationFrame(rafId);
				rafId = 0;
			}
			window.scrollTo({ top: y, behavior: 'auto' });
			visualY = alvoY = window.scrollY;
			lastTs = 0;
			atualizarQuadrosRolagem(visualY);
		},
		getState() {
			return {
				scrollY: window.scrollY,
				maxScroll: metricas.maxScroll,
				...ultimoEstado,
				rafPending: rafId !== 0,
				morphProgress: null,
			};
		},
		setMorphProgress: prevMorph,
	};

	return () => {
		ac.abort();
		if (rafId) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
		pp3d?.desmontar();
		pp3d = null;
		root.classList.remove('tf-exposicao-ativa', 'tf-scroll-ativo');
		if (window.__tfProduto) {
			delete window.__tfProduto;
		}
	};
}
