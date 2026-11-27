import type { AlvoNavbarId } from './ponte-quarto';

export interface FolhaMovelApi {
	sync(ativo: boolean, aberto: boolean): void;
}

const SVG_SETA =
	'<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13 8H3.5M7.5 3.5L3 8l4.5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>';
const SVG_CHEV =
	'<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>';
const SVG_FECHAR =
	'<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>';

const CSS_FOLHA = `
@media (min-width: 600px) and (min-height: 441px) {
	.wmf-scrim, .wmf-grab, .wmf-head, .wmf-foot, .wmf-meta, .wmf-dia, .wmf-chev, .wmf-seta { display: none !important; }
}
@media (max-width: 599px), (max-height: 440px) {
	body > header { height: 3.75rem; }
	body > header > div { padding-inline: 1rem; gap: .5rem; }
	body > header > div > a { min-height: 2.75rem; gap: .5625rem; padding-right: .25rem; }
	body > header > div > a > [data-splash-alvo] { width: 2.125rem; height: 2.125rem; }
	body > header > div > a > span:last-child { font-size: 1.0625rem; letter-spacing: -.02em; color: #000; }
	.wn { gap: .25rem; }
	.wt, .wtc, .wv { gap: .375rem; padding: 0 .625rem; font-size: .71875rem; font-weight: 700; letter-spacing: .13em; color: #000; }
	.wt::after { left: .625rem; right: .625rem; bottom: 9px; height: 2px; background: #000; }
	.wmf-dia { display: none; width: 7px; height: 7px; border: 1.5px solid #000; background: #ffe100; transform: rotate(45deg); flex-shrink: 0; }
	.wmf-chev { display: inline-flex; transition: transform .16s ease; }
	[data-menu-obras][open] .wmf-chev { transform: rotate(180deg); }
	.wv .wo { display: none; }
	.wv .wmf-seta { display: inline-flex; }
	body > header[data-obra='1'] .wv { padding: 0 .625rem 0 .25rem; position: relative; inset: auto; }
	body > header[data-obra='1'] [data-menu-obras] { order: 2; }
	body > header[data-obra='1'] .wt[data-menu-obras-gatilho] { padding: 0 .75rem; border-radius: 3px; background: rgba(250,250,248,.78); border: 1px solid rgba(23,23,23,.18); backdrop-filter: blur(8px); }
	body > header[data-obra='1'] .wt[data-menu-obras-gatilho]::after { display: none; }
	body > header[data-obra='1'] [data-menu-obras][open] > .wt[data-menu-obras-gatilho] { background: var(--color-papel); border-color: #000; }
	body > header[data-obra='1'] .wmf-dia { display: inline-block; }
	[data-menu-obras]:not([open]) .wmf-scrim { display: none !important; }
	.wmf-scrim { position: fixed; inset: 0; z-index: 38; background: rgba(23,23,23,.18); backdrop-filter: blur(2px); animation: wmfFade .14s ease-out; }
	html:not(.quarto-entrada-header) [data-menu-obras][open] :is(.wmf-scrim, .wp) { pointer-events: auto !important; }
	.wp, .quarto-ativo.wr-js .wp {
		position: fixed !important; left: 0; right: 0; bottom: 0; top: auto !important; z-index: 40;
		background: rgba(250,250,248,.97); backdrop-filter: blur(14px);
		border: 0; border-top: 1px solid rgba(23,23,23,.28); border-radius: 14px 14px 0 0;
		padding: 10px 16px max(20px, env(safe-area-inset-bottom, 0px));
		box-shadow: 0 -10px 30px rgba(23,23,23,.12);
		max-height: calc(100dvh - 64px); overflow-y: auto; overscroll-behavior: contain;
		animation: wmfUp .15s cubic-bezier(.22,1,.36,1);
	}
	.wmf-grab { width: 36px; height: 3px; border-radius: 2px; background: rgba(23,23,23,.28); margin: 0 auto 8px; touch-action: none; }
	.wmf-head { display: flex; align-items: center; justify-content: space-between; padding-left: 4px; margin-bottom: 4px; touch-action: none; }
	.wmf-kicker { font-size: 10.5px; font-weight: 700; letter-spacing: .15em; text-transform: uppercase; color: #262626; }
	.wmf-x { min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 3px; background: transparent; color: #000; cursor: pointer; -webkit-tap-highlight-color: transparent; }
	.wmf-x:hover { background: rgba(23,23,23,.06); }
	.wmf-x:focus-visible, .wmf-foot a:focus-visible { outline: 2px solid #000; outline-offset: 2px; }
	.wl, .quarto-ativo.wr-js .wl { display: block !important; list-style: none; margin: 0; padding: 0; max-width: none; border-top: 1px solid var(--color-parede); }
	.wl > li, .quarto-ativo.wr-js .wl > li { display: block !important; border-bottom: 1px solid var(--color-parede); }
	.wl > li.wc, .quarto-ativo.wr-js .wl > li.wc { display: none !important; }
	.wi, .quarto-ativo.wr-js .wi {
		position: relative !important; inset: auto; transform: none !important; clip-path: none !important; opacity: 1 !important;
		display: flex !important; align-items: center; justify-content: flex-start; width: 100%; min-height: 52px; padding: 0 12px; gap: 12px;
		font-size: 12.5px; font-weight: 600; letter-spacing: .11em; color: #000; text-align: left; white-space: nowrap;
	}
	.wi::after { display: none; }
	.wi:is([data-ativa='1'], [aria-current='page']) {
		background: linear-gradient(90deg, rgba(255,225,0,.26), rgba(255,225,0,.06));
		box-shadow: inset 4px 0 0 #ffe100; font-weight: 800;
	}
	.wi .wd { width: 7px; height: 7px; border: 1.5px solid #000; background: transparent; }
	.wi:is([data-ativa='1'], [aria-current='page']) .wd { background: #ffe100 !important; }
	.wmf-meta { margin-left: auto; display: inline-flex; align-items: center; flex-shrink: 0; }
	.wmf-num { font-size: 11px; font-weight: 600; letter-spacing: .08em; color: #262626; }
	.wmf-atual { display: none; align-items: center; padding: 3px 7px; background: #ffe100; border: 1px solid #000; border-radius: 2px; font-size: 9.5px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: #000; line-height: 1; }
	.wi:is([data-ativa='1'], [aria-current='page']) .wmf-num { display: none; }
	.wi:is([data-ativa='1'], [aria-current='page']) .wmf-atual { display: inline-flex; }
	.wmf-foot { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
	html:not(.quarto-ativo) .wmf-foot { grid-template-columns: 1fr; }
	html:not(.quarto-ativo) [data-folha-simples] { display: none; }
	.wmf-foot a {
		width: 100%; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 0 10px;
		border: 1px solid rgba(23,23,23,.16); border-radius: 3px; background: var(--color-papel);
		font-size: 11px; font-weight: 700; letter-spacing: .11em; text-transform: uppercase; color: #000; text-decoration: none; white-space: nowrap;
		-webkit-tap-highlight-color: transparent;
	}
	.wmf-foot a:hover { border-color: #000; }
	@keyframes wmfFade { from { opacity: 0; } to { opacity: 1; } }
	@keyframes wmfUp { from { opacity: 0; transform: translate3d(0,18px,0); } to { opacity: 1; transform: none; } }
	@keyframes wmfSide { from { opacity: 0; transform: translate3d(18px,0,0); } to { opacity: 1; transform: none; } }
}
@media (max-width: 359px) {
	body > header > div { padding-inline: .75rem; }
	body > header > div > a > [data-splash-alvo] { width: 1.875rem; height: 1.875rem; }
	body > header > div > a > span:last-child { font-size: 1rem; }
	.wt, .wtc { padding: 0 .375rem; font-size: .6875rem; letter-spacing: .1em; }
	.wmf-foot a { padding: 0 6px; font-size: 10.5px; letter-spacing: .07em; }
}
@media (min-width: 600px) and (max-height: 440px) {
	body > header[data-obra='1'] .wtc { order: 1; display: inline-flex; }
	.wp, .quarto-ativo.wr-js .wp {
		top: 0 !important; right: 0; bottom: 0; left: auto !important; width: min(304px, 86vw); max-height: none;
		border-top: 0; border-left: 1px solid rgba(23,23,23,.28); border-radius: 0;
		padding: 10px max(16px, env(safe-area-inset-right, 0px)) max(14px, env(safe-area-inset-bottom, 0px)) 16px;
		display: flex; flex-direction: column; box-shadow: -10px 0 28px rgba(23,23,23,.10);
		animation: wmfSide .15s cubic-bezier(.22,1,.36,1);
	}
	.wmf-grab { display: none; }
	.wi, .quarto-ativo.wr-js .wi { min-height: 46px; }
	.wmf-foot { margin-top: auto; padding-top: 10px; }
}
@media (prefers-reduced-motion: reduce) {
	.wmf-scrim, .wp, .wmf-chev { animation: none !important; transition: none !important; }
}
`;

export function criarFolhaMovel(
	det: HTMLDetailsElement,
	sum: HTMLElement,
	pnl: HTMLElement,
	btnV: HTMLButtonElement,
	lS: HTMLAnchorElement,
	obrasIts: HTMLAnchorElement[],
	fechar: (focarGatilho: boolean) => void,
	escolher: (id: AlvoNavbarId, href: string, ev: Event, dir?: boolean) => void,
): FolhaMovelApi {
	if (!document.querySelector('style[data-wr-folha-css]')) {
		const st = document.createElement('style');
		st.dataset.wrFolhaCss = '1';
		st.textContent = CSS_FOLHA;
		document.head.appendChild(st);
	}

	btnV.insertAdjacentHTML('afterbegin', `<span class="wmf-seta" aria-hidden="true">${SVG_SETA}</span>`);
	sum.insertAdjacentHTML('afterbegin', '<span class="wmf-dia" aria-hidden="true"></span>');
	sum.insertAdjacentHTML('beforeend', `<span class="wmf-chev" aria-hidden="true">${SVG_CHEV}</span>`);

	const scrim = document.createElement('div');
	scrim.className = 'wmf-scrim';
	scrim.dataset.folhaScrim = '1';
	scrim.setAttribute('aria-hidden', 'true');
	det.insertBefore(scrim, pnl);

	pnl.setAttribute('aria-label', 'Menu de obras');
	const totalStr = String(obrasIts.length).padStart(2, '0');
	pnl.insertAdjacentHTML(
		'afterbegin',
		`<div class="wmf-grab" aria-hidden="true"></div><div class="wmf-head"><span class="wmf-kicker">Catálogo · ${totalStr} obras</span><button type="button" class="wmf-x" data-folha-fechar aria-label="Fechar menu">${SVG_FECHAR}</button></div>`,
	);

	obrasIts.forEach((a, i) => {
		const num = String(i + 1).padStart(2, '0');
		a.insertAdjacentHTML(
			'beforeend',
			`<span class="wmf-meta"><span class="wmf-num" aria-hidden="true">${num}</span><span class="wmf-atual">Atual</span></span>`,
		);
	});

	const hrefSimples = lS.getAttribute('href') || '/?simples=1';
	pnl.insertAdjacentHTML(
		'beforeend',
		`<div class="wmf-foot"><a href="/contato/" data-folha-contato>Contato</a><a href="${hrefSimples}" data-folha-simples>Versão simples</a></div>`,
	);

	const btnX = pnl.querySelector<HTMLButtonElement>('[data-folha-fechar]')!;
	const aContato = pnl.querySelector<HTMLAnchorElement>('[data-folha-contato]')!;
	const aSimples = pnl.querySelector<HTMLAnchorElement>('[data-folha-simples]')!;

	let ativoAtual = false;
	let abertoAtual = false;
	let pid: number | null = null;
	let sx = 0, sy = 0, st0 = 0, curD = 0, movendo = false, cancelarClique = false, modoPais = false;

	const limparArrasto = () => {
		pid = null; movendo = false; curD = 0;
		pnl.style.transition = '';
		pnl.style.transform = '';
		scrim.style.opacity = '';
	};

	scrim.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fechar(false); });
	btnX.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fechar(true); });
	aContato.addEventListener('click', (e) => {
		if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		escolher('porta', aContato.getAttribute('href') || '/contato/', e, true);
	});
	aSimples.addEventListener('click', () => { fechar(false); });

	// Arrastar para baixo (retrato) ou para a direita (paisagem) para fechar
	pnl.addEventListener('pointerdown', (e) => {
		if (!ativoAtual || !abertoAtual || (e.pointerType === 'mouse' && e.button !== 0)) return;
		const land = innerWidth >= 600 && innerHeight <= 440;
		const t = e.target as Element | null;
		const naAlca = Boolean(t?.closest('.wmf-grab, .wmf-head'));
		if (!land && !naAlca && pnl.scrollTop > 0) return;
		pid = e.pointerId;
		sx = e.clientX; sy = e.clientY; st0 = performance.now();
		curD = 0; movendo = false; modoPais = land;
	});

	pnl.addEventListener('pointermove', (e) => {
		if (pid !== e.pointerId || !ativoAtual || !abertoAtual) return;
		const dx = e.clientX - sx, dy = e.clientY - sy;
		const pri = modoPais ? dx : dy, sec = modoPais ? dy : dx;
		if (!movendo) {
			if (pri > 8 && pri > Math.abs(sec) * 1.2) {
				movendo = true;
				pnl.style.transition = 'none';
				try { pnl.setPointerCapture(e.pointerId); } catch {}
			} else if (Math.abs(sec) > 10 || pri < -10) {
				pid = null;
				return;
			} else return;
		}
		curD = Math.max(0, pri);
		const ref = Math.max(180, modoPais ? pnl.offsetWidth : pnl.offsetHeight);
		pnl.style.transform = modoPais ? `translate3d(${curD.toFixed(1)}px,0,0)` : `translate3d(0,${curD.toFixed(1)}px,0)`;
		scrim.style.opacity = String(Math.max(0, 1 - curD / ref).toFixed(3));
	});

	const fimArrasto = (e: PointerEvent, cancelado: boolean) => {
		if (pid !== e.pointerId) return;
		try { if (pnl.hasPointerCapture(e.pointerId)) pnl.releasePointerCapture(e.pointerId); } catch {}
		const eraMov = movendo;
		const dist = curD;
		const dt = Math.max(1, performance.now() - st0);
		const vel = dist / dt;
		const lim = modoPais ? Math.min(84, (pnl.offsetWidth || 304) * 0.28) : Math.min(88, (pnl.offsetHeight || 320) * 0.25);
		limparArrasto();
		if (eraMov) {
			cancelarClique = true;
			setTimeout(() => { cancelarClique = false; }, 0);
			if (!cancelado && (dist >= lim || (vel > 0.45 && dist > 28))) fechar(false);
		}
	};

	pnl.addEventListener('pointerup', (e) => fimArrasto(e, false));
	pnl.addEventListener('pointercancel', (e) => fimArrasto(e, true));
	pnl.addEventListener('click', (e) => { if (cancelarClique) { e.preventDefault(); e.stopPropagation(); } }, true);

	// Trava de foco por teclado dentro da folha aberta no celular
	det.addEventListener('keydown', (e) => {
		if (!ativoAtual || !abertoAtual || e.key !== 'Tab') return;
		const focaveis: HTMLElement[] = [btnX, ...obrasIts, aContato, aSimples].filter((el) => el.offsetParent !== null);
		const i = focaveis.indexOf(document.activeElement as HTMLElement);
		e.preventDefault();
		const prox = e.shiftKey
			? focaveis[i <= 0 ? focaveis.length - 1 : i - 1]
			: focaveis[i < 0 || i >= focaveis.length - 1 ? 0 : i + 1];
		prox?.focus({ preventScroll: true });
	});

	return {
		sync(ativo, aberto) {
			ativoAtual = ativo;
			abertoAtual = aberto;
			const h = lS.getAttribute('href');
			if (h && aSimples.getAttribute('href') !== h) aSimples.setAttribute('href', h);
			if (ativo && aberto) {
				pnl.setAttribute('role', 'dialog');
				pnl.setAttribute('aria-modal', 'true');
			} else {
				pnl.removeAttribute('role');
				pnl.removeAttribute('aria-modal');
				limparArrasto();
			}
		},
	};
}
