import type { AlvoNavbarId, PonteQuartoGlobal } from './ponte-quarto';

const STEP = 54, YAWS = [32, 18, 8, -7, -24];
const cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const on = (e: EventTarget, ev: string, fn: EventListener) => e.addEventListener(ev, fn);

export interface ReguaMovelApi {
	sync(vis: boolean, obEnq: AlvoNavbarId | null, yaw: number, ab: boolean, vVis: boolean, convVis: boolean, w: number, h: number, its: HTMLAnchorElement[], dims: Partial<Record<AlvoNavbarId, readonly [number, number]>>): void;
}

export function criarReguaMovel(
	nav: HTMLElement,
	pg: PonteQuartoGlobal,
	sp: readonly (readonly [AlvoNavbarId, 0 | 1, number])[],
	byId: (id: AlvoNavbarId) => HTMLAnchorElement,
	escolher: (id: AlvoNavbarId, href: string, ev: Event) => void,
): ReguaMovelApi {
	nav.insertAdjacentHTML(
		'beforeend',
		`<style>.wmb{position:fixed;left:50%;bottom:max(12px,env(safe-area-inset-bottom,0));transform:translateX(-50%);z-index:35;display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none}.wmb[hidden],.wcp[hidden]{display:none}.wmb>button,.wcp{gap:.4rem;min-width:120px;padding:0 .75rem;font-size:.8125rem;font-weight:700;letter-spacing:.12em}.wmb>button::before,.wcp::before{content:'';width:6px;height:6px;border:1.4px solid var(--color-carbono);background:var(--color-ocre);transform:rotate(45deg);flex-shrink:0}.wcp{position:fixed;left:50%;top:44%;transform:translate(-50%,-50%);z-index:35}.wmb>div{display:inline-flex;align-items:center;gap:2px}.wmb>div>button{font-size:1.25rem}.wmt{position:relative;width:196px;height:44px;overflow:hidden;display:flex;align-items:center;touch-action:none;cursor:grab}.wmt svg{position:absolute;left:50%;top:11px;width:320px;height:22px;stroke:var(--color-carbono);fill:none;pointer-events:none}.wmt path{stroke-width:1.4}.wmt line{stroke-width:4;stroke-dasharray:1 8;opacity:.4}.wmt i{position:absolute;left:50%;top:12px;width:7px;height:7px;background:var(--color-ocre);border:1px solid var(--color-carbono);transform:translateX(-50%) rotate(45deg);pointer-events:none}</style>` +
			`<div data-nav-barra-movel hidden class="wmb"><button type="button" data-nav-nome-movel>TraceFarm</button><div><button type="button" data-nav-ant aria-label="Anterior">‹</button><div data-wr-mob-trilho class="wmt" aria-hidden="true"><svg viewBox="0 0 320 22"><path d="M12,14H308${sp.map((_, i) => `M${52 + i * STEP},7V20`).join('')}"/><line x1="20" y1="16" x2="304" y2="16"/></svg><i></i></div><button type="button" data-nav-prox aria-label="Próxima">›</button></div></div>` +
			`<button type="button" data-wr-convite-porta hidden class="wcp">Entrar</button>`,
	);
	const mCv = nav.lastElementChild as HTMLButtonElement;
	const mDk = mCv.previousElementSibling as HTMLElement;
	const [mNm, mRow] = mDk.children as unknown as [HTMLButtonElement, HTMLElement];
	const [mAnt, mTr, mProx] = mRow.children as unknown as [HTMLButtonElement, HTMLElement, HTMLButtonElement];
	const mSv = mTr.firstElementChild as SVGSVGElement;

	let mI = 3, drag = false, x0 = 0, y0 = 0, off = 0, ultYaw = 0;
	const upd = () => {
		const id = (sp[mI] ?? sp[3])[0];
		mNm.textContent = byId(id).lastElementChild?.textContent?.trim() || 'TraceFarm';
		mSv.style.transform = `translate3d(${(-(52 + mI * STEP) + off).toFixed(1)}px,0,0)`;
	};
	const snap = (i: number) => { mI = i; off = 0; pg.a?.[5](sp[mI][0]); upd(); };

	on(mTr, 'pointerdown', (ev) => {
		const e = ev as PointerEvent;
		if (e.button) return;
		drag = true; x0 = e.clientX; y0 = ultYaw; off = 0;
		try { mTr.setPointerCapture(e.pointerId); } catch {}
	});
	on(mTr, 'pointermove', (ev) => {
		if (!drag) return;
		const dx = (ev as PointerEvent).clientX - x0;
		off = cl(dx, -STEP * 2.5, STEP * 2.5);
		pg.a?.[4](cl(y0 + dx * 0.34, -35, 35), true);
		upd();
	});
	const fim = (ev: Event) => {
		if (!drag) return;
		drag = false;
		try { mTr.releasePointerCapture((ev as PointerEvent).pointerId); } catch {}
		let m = mI, md = Infinity;
		YAWS.forEach((y, i) => { const d = Math.abs(y - ultYaw); if (d < md) { md = d; m = i; } });
		snap(m);
	};
	on(mTr, 'pointerup', fim);
	on(mTr, 'pointercancel', fim);
	on(mAnt, 'click', () => snap((mI + 4) % 5));
	on(mProx, 'click', () => snap((mI + 1) % 5));
	on(mNm, 'click', (e) => { const id = (sp[mI] ?? sp[3])[0]; escolher(id, byId(id).getAttribute('href') ?? '/', e); });
	on(mCv, 'click', () => document.querySelector<HTMLElement>('main [data-porta-contato-link]')?.click());
	upd();

	return {
		sync(vis, obEnq, yaw, ab, vVis, convVis, w, h, its, dims) {
			ultYaw = yaw;
			if (mDk.hidden === vis) mDk.hidden = !vis;
			if (mCv.hidden === convVis) mCv.hidden = !convVis;
			if (vis && !drag) {
				const i = sp.findIndex((x) => x[0] === (obEnq ?? 'tracefarm'));
				if (i >= 0 && i !== mI) { mI = i; upd(); }
			}
			if (ab) {
				const visIts = w < 360 ? its : its.slice(0, 4);
				const rows = Math.ceil(visIts.length / 2), stp = vVis ? 26 : 44, y0r = Math.round(h - (vVis ? 54 : 22) - rows * stp), mg = vVis ? 58 : 12;
				visIts.forEach((a, k) => {
					const id = (a.dataset.menuObra as AlvoNavbarId | undefined) ?? 'porta';
					const bw = Math.min(w * 0.46, (dims[id]?.[0] ?? 115) * 0.56), row = (k / 2) | 0;
					const x = k === visIts.length - 1 && visIts.length % 2 ? (w - bw) * 0.5 : k % 2 ? w - mg - bw : mg;
					a.dataset.modo = 'piso';
					a.style.transform = `translate3d(${Math.round(cl(x, 8, w - 8 - bw))}px,${y0r + row * stp}px,0)`;
				});
			}
		},
	};
}
