import type { IdObra } from '../quarto/vitrines/medidas';
import type { AlvoNavbarId, PonteQuartoGlobal, SnapshotCameraQuarto } from './ponte-quarto';

type Pt = readonly [number, number];
type Sg = readonly [Pt, Pt];

const Y_T = 0.5, Y_L = 0.255, H_M = 0.06, STEP = 54, DIA = '0,-4.5 4,0 0,4.5 -4,0';
const SP: readonly (readonly [AlvoNavbarId, 0 | 1, number, number])[] = [
	['pde', 0, -0.17, 32], ['porta', 0, -0.5126, 18], ['setac2', 0, -0.96, 8],
	['tracefarm', 1, -0.98, -7], ['clipes', 1, -0.15, -24],
];
let init = false;

const norm = (p: string) => (p || '/').replace(/\/index\.html$/, '/').replace(/\/?$/, '/');
const cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const f1 = (n: number) => n.toFixed(1), f5 = (n: number) => n.toFixed(5);
const fmt = (s: Sg) => `M${f1(s[0][0])},${f1(s[0][1])}L${f1(s[1][0])},${f1(s[1][1])}`;
const sa = (e: Element, k: string, v: string | number) => e.setAttribute(k, String(v));
const on = (e: EventTarget | null | undefined, ev: string, fn: EventListener, o?: boolean | AddEventListenerOptions) => e?.addEventListener(ev, fn, o);
const tr = (e: HTMLElement | SVGElement, v: string) => (e.style.transform = v);
const t3 = (x: number | string, y: number | string = 0) => `translate3d(${x}px,${y}px,0)`;
const cw = (m: ArrayLike<number>, x: number, y: number, z: number) => m[3] * x + m[7] * y + m[11] * z + m[15];

function proj(m: ArrayLike<number>, x: number, y: number, z: number, w: number, h: number): Pt | null {
	const c = cw(m, x, y, z);
	return c <= 0.025 ? null : [(((m[0] * x + m[4] * y + m[8] * z + m[12]) / c) * 0.5 + 0.5) * w, (0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / c) * 0.5) * h];
}

function clip2(a: Pt, b: Pt, l: number, t: number, r: number, bt: number): Sg | null {
	let t0 = 0, t1 = 1;
	const dx = b[0] - a[0], dy = b[1] - a[1];
	const k = (p: number, q: number) => {
		if (Math.abs(p) < 1e-9) return q >= 0;
		const u = q / p;
		if (p < 0) { if (u > t1) return false; if (u > t0) t0 = u; } else { if (u < t0) return false; if (u < t1) t1 = u; }
		return true;
	};
	return k(-dx, a[0] - l) && k(dx, r - a[0]) && k(-dy, a[1] - t) && k(dy, bt - a[1])
		? [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]] : null;
}

function clip3(m: ArrayLike<number>, ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, h: number): Sg | null {
	const ca = cw(m, ax, ay, az), cb = cw(m, bx, by, bz);
	if (ca <= 0.03 && cb <= 0.03) return null;
	if (ca <= 0.03 || cb <= 0.03) {
		const f = (0.03 - ca) / (cb - ca), nx = ax + (bx - ax) * f, ny = ay + (by - ay) * f, nz = az + (bz - az) * f;
		if (ca <= 0.03) { ax = nx; ay = ny; az = nz; } else { bx = nx; by = ny; bz = nz; }
	}
	const p0 = proj(m, ax, ay, az, w, h), p1 = proj(m, bx, by, bz, w, h);
	return p0 && p1 ? clip2(p0, p1, 0, 0, w, h) : null;
}

function hom(w: number, h: number, p0: Pt, p1: Pt, p2: Pt, p3: Pt): string | null {
	const d1 = p1[0] - p3[0], d2 = p2[0] - p3[0], sx = p0[0] - p1[0] + p3[0] - p2[0];
	const e1 = p1[1] - p3[1], e2 = p2[1] - p3[1], sy = p0[1] - p1[1] + p3[1] - p2[1], det = d1 * e2 - d2 * e1;
	if (Math.abs(det) < 1e-5) return null;
	const g = (sx * e2 - d2 * sy) / det, hh = (d1 * sy - sx * e1) / det;
	return `matrix3d(${f5((p1[0] - p0[0] + g * p1[0]) / w)},${f5((p1[1] - p0[1] + g * p1[1]) / w)},0,${f5(g / w)},${f5((p2[0] - p0[0] + hh * p2[0]) / h)},${f5((p2[1] - p0[1] + hh * p2[1]) / h)},0,${f5(hh / h)},0,0,1,0,${f1(p0[0])},${f1(p0[1])},0,1)`;
}

export function iniciarNavbar(): void {
	if (init) return;
	init = true;
	const root = document.documentElement;
	root.classList.add('wr-js');
	const hdr = document.querySelector<HTMLElement>('header'), nav = hdr?.querySelector<HTMLElement>('[data-wr-nav]');
	if (!hdr || !nav) return;

	const pg: PonteQuartoGlobal = (window.__wrPonte ??= { a: null, s: null, o: new Set(), p: null });
	const mD = SP.map((_, i) => `M${52 + i * STEP},7V20`).join('');
	nav.insertAdjacentHTML(
		'beforeend',
		`<svg class="wr" data-vis="1" aria-hidden="true"><path data-wr-regua-repouso class="wsr"/><path data-wr-regua-cheia class="wsf"/><g class="wk"><path class="wsu"/><path class="wta"/><path class="wta" data-ativa="1"/></g><polygon class="wag" points="${DIA}"/><g class="wm"><path class="wml"/><polygon class="wmp" points="${DIA}"/></g></svg>` +
			`<div data-nav-barra-movel hidden class="wmb"><button type="button" data-nav-nome-movel class="wmn">TraceFarm</button><div class="wmr"><button type="button" data-nav-ant aria-label="Anterior" class="wms">‹</button><div data-wr-mob-trilho class="wmj" aria-hidden="true"><svg class="wmv" width="320" height="22" viewBox="0 0 320 22"><path d="M12,14H308${mD}" stroke-width="1.4"/><line x1="20" y1="16" x2="304" y2="16" stroke-width="4" stroke-dasharray="1 8" opacity=".4"/></svg><svg class="wma" viewBox="-5 -5 10 10"><polygon points="${DIA}"/></svg></div><button type="button" data-nav-prox aria-label="Próxima" class="wms">›</button></div></div>`,
	);

	const logoA = hdr.querySelector<HTMLAnchorElement>(':scope > div > a');
	const [btnV, det, lC, , svgR, mDk] = nav.children as unknown as [HTMLButtonElement, HTMLDetailsElement, HTMLAnchorElement, HTMLElement, SVGSVGElement, HTMLElement];
	const [sum, pnl] = det.children as unknown as [HTMLElement, HTMLElement];
	const [pR, pF, gK, ag, mG] = svgR.children as unknown as [SVGPathElement, SVGPathElement, SVGGElement, SVGPolygonElement, SVGGElement];
	const [pS, pT, pTa] = gK.children as unknown as [SVGPathElement, SVGPathElement, SVGPathElement];
	const [mL, mP] = mG.children as unknown as [SVGPathElement, SVGPolygonElement];
	const [mNm, mRow] = mDk.children as unknown as [HTMLButtonElement, HTMLElement];
	const [mAnt, mTr, mProx] = mRow.children as unknown as [HTMLButtonElement, HTMLElement, HTMLButtonElement];
	const mSv = mTr.firstElementChild as SVGSVGElement;
	const its = Array.from(pnl.querySelectorAll<HTMLAnchorElement>('.wi'));
	const idDe = (a: HTMLAnchorElement): AlvoNavbarId => (a.dataset.menuObra as IdObra | undefined) ?? 'porta';
	const byId = (id: AlvoNavbarId) => its.find((a) => idDe(a) === id)!;

	const pf: number[] = ((window as unknown as Record<string, number[]>).__wrNavbarPerf = []);
	const pre = (id: AlvoNavbarId) => { if (id !== 'porta') window.__wrRotas?.prebuscarObra?.(id); };

	let bW = innerWidth, bH = innerHeight, lR = 180, vW = 84, vX = 260, obB = [900, 10, 64, 44], ctB = [980, 10, 78, 44];
	const dims: Partial<Record<AlvoNavbarId, Pt>> = {};
	let ab = false, hov: AlvoNavbarId | null = null, modo: 'parede' | 'piso' = 'parede', sn: SnapshotCameraQuarto | null = null;
	let mI = 3, mD2 = false, mX0 = 0, mY0 = 0, mOff = 0, tV = false;
	const isRet = (w = bW, h = bH) => w <= 639 && h > w;

	const medir = () => {
		bW = innerWidth; bH = innerHeight;
		lR = logoA?.getBoundingClientRect().right ?? 180;
		vX = Math.round(lR + (bW >= 1500 ? 116 : bW < 960 ? 28 : 36));
		nav.style.setProperty('--vx', `${vX}px`);
		const rv = btnV.getBoundingClientRect(); if (rv.width > 10) vW = rv.width;
		tr(sum, ''); const ro = sum.getBoundingClientRect(); if (ro.width > 0) obB = [ro.left, ro.top, ro.width, ro.height];
		tr(lC, ''); const rc = lC.getBoundingClientRect(); if (rc.width > 0) ctB = [rc.left, rc.top, rc.width, rc.height];
		for (const a of its) dims[idDe(a)] ??= [Math.max(88, (a.textContent || '').trim().length * 11.5 + 34), 44];
	};

	const updMob = () => {
		mNm.textContent = byId((SP[mI] ?? SP[3])[0]).lastElementChild?.textContent?.trim() || 'TraceFarm';
		tr(mSv, t3(f1(-(52 + mI * STEP) + mOff)));
	};

	const syncAria = (p: string) => {
		const at = norm(p);
		for (const a of hdr.querySelectorAll<HTMLAnchorElement>('a[href]')) {
			if (norm(a.getAttribute('href') || '') === at) sa(a, 'aria-current', 'page'); else a.removeAttribute('aria-current');
		}
	};

	const setAb = (v: boolean, fc = false) => {
		ab = v; nav.dataset.aberto = v ? '1' : '0'; det.open = v; sa(sum, 'aria-expanded', String(v));
		if (v) {
			for (const a of its) {
				const id = idDe(a), pr = a.style.transform, pm = a.dataset.modo;
				pre(id); a.dataset.modo = 'parede'; tr(a, 'none');
				if (a.offsetWidth > 20) dims[id] = [a.offsetWidth, Math.max(44, a.offsetHeight)];
				tr(a, pr); if (pm) a.dataset.modo = pm;
			}
		} else {
			if (hov) { hov = null; pg.a?.[3](null); }
			mG.dataset.wrMiraAtiva = '0';
			if (fc) sum.focus({ preventScroll: true });
		}
		if (sn) upd(sn);
	};

	const upd = (s: SnapshotCameraQuarto) => {
		const t0 = performance.now();
		sn = s;
		const [ativa, w, h, ehOb, obAt, obEnq, pAp, emV, yaw, px, pz, ax, az, mvp, sala, alvos] = s;
		const noQ = ativa && root.classList.contains('quarto-ativo') && norm(location.pathname) === '/';
		const ret = isRet(w, h), vVis = noQ && ehOb;
		const vv = vVis ? '1' : '0';
		if (btnV.dataset.visivel !== vv) { btnV.dataset.visivel = vv; btnV.tabIndex = vVis ? 0 : -1; sa(btnV, 'aria-hidden', String(!vVis)); }
		const atId: AlvoNavbarId | null = vVis ? (pAp ? 'porta' : obAt) : null;
		const shM = noQ && ret && !ab && !ehOb;
		if (mDk.hidden === shM) mDk.hidden = !shM;
		if (shM && !mD2) { const i = SP.findIndex((x) => x[0] === (obEnq ?? 'tracefarm')); if (i >= 0 && i !== mI) { mI = i; updMob(); } }

		if (!noQ) {
			svgR.dataset.vis = '0'; tr(sum, ''); tr(lC, '');
			for (const a of its) { a.dataset.modo = 'lista'; tr(a, ''); }
			mG.dataset.wrMiraAtiva = '0'; return;
		}
		if (ab) for (const a of its) a.dataset.ativa = a.getAttribute('aria-current') === 'page' || atId === idDe(a) ? '1' : '0';
		if (ret) {
			svgR.dataset.vis = '0'; tr(sum, ''); tr(lC, '');
			if (ab) {
				const y0 = h - (vVis ? 66 : 24) - Math.ceil(its.length / 2) * 44;
				its.forEach((a, k) => {
					const bw = Math.min(w * 0.45, (dims[idDe(a)]?.[0] ?? 115) * 0.85);
					const cx = k === its.length - 1 && its.length % 2 ? w * 0.5 : k % 2 ? w * 0.73 : w * 0.27;
					a.dataset.modo = 'piso'; tr(a, t3(Math.round(cl(cx - bw * 0.5, 10, w - bw - 10)), Math.round(y0 + ((k / 2) | 0) * 44)));
				});
			}
			mG.dataset.wrMiraAtiva = '0'; pf.push(performance.now() - t0); return;
		}

		const [mn, mx, , , xJ] = sala;
		const segs: Sg[] = [];
		const add3 = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => { const g = clip3(mvp, x0, y0, z0, x1, y1, z1, w, h); if (g) segs.push(g); return g; };
		const sE = add3(mn, Y_T, mx, mn, Y_T, mn), sD = add3(mn, Y_T, mn, mx, Y_T, mn);
		add3(mn, -0.5, mn, mn, Y_T, mn); add3(mn, Y_T, mx, mx, Y_T, mx); add3(mx, Y_T, mn, mx, Y_T, mx);
		add3(mn, -0.5, mx, mn, Y_T, mx); add3(mx, -0.5, mn, mx, Y_T, mn); add3(xJ - 0.19, 0.325, mn, xJ + 0.19, 0.325, mn);
		if (atId === 'clipes' || yaw < -16) segs.push([[w * 0.54, 0], [w * 0.80, 64]]);
		else if (atId === 'pde') segs.push([[w * 0.68, 0], [w * 0.78, 64]]);

		const minX = vVis && h > 440 ? vX + vW + 24 : lR + 28, maxX = h < 440 ? Math.round(w * 0.80) : w - 14;
		const okX = (l: number, b: number[], lo: number, hi: number) => l >= lo && l + b[2] <= hi && !segs.some(([a, p]) => clip2(a, p, l - 10, b[1] + 4, l + b[2] + 10, b[1] + b[3] - 4));
		const dxDe = (b: number[], lo: number, hi: number) => {
			if (okX(b[0], b, lo, hi)) return 0;
			for (let st = 12; st <= 640; st += 12) for (const d of [-1, 1]) if (okX(b[0] + d * st, b, lo, hi)) return d * st;
			return cl(hi - b[2], lo, hi) - b[0];
		};
		let cL = maxX;
		if (ctB[2] > 0) { const dxC = dxDe(ctB, minX + obB[2] + 18, maxX); tr(lC, dxC ? t3(dxC) : ''); cL = ctB[0] + dxC; }
		const dxO = dxDe(obB, minX, cL - 16);
		tr(sum, dxO ? t3(dxO) : '');

		const lS = (sg: Sg | null) => (sg ? Math.hypot(sg[1][0] - sg[0][0], sg[1][1] - sg[0][1]) : 0);
		const p3 = (par: 0 | 1, sv: number, y = Y_T) => proj(mvp, par ? sv : mn, y, par ? mn : sv, w, h);
		const inB = (p: Pt | null) => Boolean(p && p[0] >= 8 && p[0] <= w - 8 && p[1] >= 2 && p[1] <= h - 8);
		if (lS(sE) < 24 && lS(sD) < 24) { svgR.dataset.vis = '0'; sa(pF, 'd', ''); sa(pR, 'd', ''); }
		else {
			svgR.dataset.vis = '1';
			const dAll = `${sE ? fmt(sE) : ''} ${sD ? fmt(sD) : ''}`.trim();
			sa(pF, 'd', dAll);
			let aP: 0 | 1 | -1 = -1, aS = mn;
			const ref = hov ?? atId;
			if (ref && !emV) { const sp = SP.find((x) => x[0] === ref); if (sp) { aP = sp[1]; aS = sp[2]; } }
			if (aP < 0) {
				let bt = Infinity;
				for (const [p, f, g, o, q] of [[0, ax - px, az - pz, px, pz], [1, az - pz, ax - px, pz, px]] as const) {
					if (f < -1e-4) {
						const t = (mn - o) / f, v = q + t * g;
						if (t > 0 && t < bt && v >= mn - 0.02 && v <= mx + 0.02) { bt = t; aP = p; aS = cl(v, mn, mx); }
					}
				}
			}
			const pa = aP >= 0 ? p3(aP as 0 | 1, aS) : null;
			if (inB(pa)) {
				sa(ag, 'transform', `translate(${f1(pa![0])},${f1(pa![1])})`); ag.style.display = '';
				const sa0 = cl(aS - 0.16, mn, mx), sa1 = cl(aS + 0.16, mn, mx);
				const rs = clip3(mvp, aP ? sa0 : mn, Y_T, aP ? mn : sa0, aP ? sa1 : mn, Y_T, aP ? mn : sa1, w, h);
				sa(pR, 'd', rs ? fmt(rs) : '');
			} else { ag.style.display = 'none'; sa(pR, 'd', dAll); }

			let ds = '', dt = '', da = '';
			if (ab) {
				for (let p = 0; p < 2; p++) for (let k = 1; k < 12; k++) {
					const sv = mn + (k / 12) * (mx - mn), a = p3(p as 0 | 1, sv), b = p3(p as 0 | 1, sv, Y_T - 0.014);
					if (inB(a) && inB(b)) ds += fmt([a!, b!]);
				}
				for (const [id, par, sv] of SP) {
					const a = p3(par, sv), b = p3(par, sv, Y_T - 0.028);
					if (inB(a) && inB(b)) { const d = fmt([a!, b!]); if (atId === id || hov === id) da += d; else dt += d; }
				}
			}
			sa(pS, 'd', ds); sa(pT, 'd', dt); sa(pTa, 'd', da);
		}

		if (!ab) { mG.dataset.wrMiraAtiva = '0'; pf.push(performance.now() - t0); return; }

		let naP = !ehOb && h >= 520 && Math.abs(yaw) <= (modo === 'parede' ? 13 : 10);
		const ms: [AlvoNavbarId, string, number, number][] = [];
		if (naP) {
			const hh = H_M * 0.5;
			for (const [id, par, sv] of SP) {
				const [bw, bh] = dims[id] ?? [130, 44], hw = H_M * (bw / Math.max(24, bh)) * 0.5;
				const s0 = par ? sv - hw : sv + hw, s1 = par ? sv + hw : sv - hw;
				const c0 = p3(par, s0, Y_L + hh), c1 = p3(par, s1, Y_L + hh), c2 = p3(par, s0, Y_L - hh), c3 = p3(par, s1, Y_L - hh);
				if (!c0 || !c1 || !c2 || !c3) { naP = false; break; }
				const x0 = Math.min(c0[0], c2[0]), x1 = Math.max(c1[0], c3[0]), y0 = Math.min(c0[1], c1[1]), y1 = Math.max(c2[1], c3[1]);
				const m3 = x0 >= 14 && x1 <= w - 14 && y0 >= 56 && y1 <= h - 48 && !(x0 < lR + 14 && y0 < 62) && !segs.some(([a, b]) => clip2(a, b, x0 + 3, y0 + 3, x1 - 3, y1 - 3)) && c1[0] > c0[0] + 24 && x1 - x0 >= 48 && y1 - y0 >= 13
					? hom(bw, bh, c0, c1, c2, c3) : null;
				if (!m3) { naP = false; break; }
				ms.push([id, m3, (c2[0] + c3[0]) * 0.5, (c2[1] + c3[1]) * 0.5]);
			}
		}

		modo = naP ? 'parede' : 'piso';
		let mVis = false;
		const mira = (id: AlvoNavbarId, ox: number, oy: number, tp: boolean) => {
			if (hov !== id) return;
			const v = alvos.find((a) => a[0] === id), vp = v ? proj(mvp, v[1], tp ? v[4] : v[2], v[3], w, h) : null;
			if (vp && Math.abs(vp[1] - oy) > 16) {
				const py = tp ? vp[1] - 6 : vp[1];
				sa(mL, 'd', fmt([[ox, oy], [vp[0], py]]));
				sa(mP, 'transform', `translate(${f1(vp[0])},${f1(py)})`); mG.dataset.wrMiraAtiva = '1'; mVis = true;
			}
		};

		if (naP) {
			for (const [id, m3, cx, cy] of ms) {
				const a = byId(id);
				a.dataset.modo = 'parede'; a.dataset.alturaMundo = '0.06'; a.dataset.yMundo = '0.255';
				tr(a, m3); mira(id, cx, cy + 2, true);
			}
		} else {
			const gap = h < 500 ? 10 : 18, y0 = Math.round(h - 52);
			const ls = its.map((a) => Math.min(180, (dims[idDe(a)]?.[0] ?? 115) * 0.82));
			let x = Math.max(16, (w - ls.reduce((ac, v) => ac + v + gap, -gap)) * 0.5);
			its.forEach((a, k) => { a.dataset.modo = 'piso'; tr(a, t3(Math.round(x), y0)); mira(idDe(a), x + ls[k] * 0.5, y0, false); x += ls[k] + gap; });
		}
		if (!mVis) mG.dataset.wrMiraAtiva = '0';
		pf.push(performance.now() - t0);
	};

	const escolher = (id: AlvoNavbarId, href: string, ev: Event) => {
		setAb(false);
		const p = pg.a, emQ = norm(location.pathname) === '/';
		const gl = root.classList.contains('quarto-ativo') || window.__wrSplashEstado?.motivoFallback !== 'sem-webgl';
		if (emQ && p) { ev.preventDefault(); void (id === 'porta' ? p[1]() : p[0](id)); return; }
		if (!emQ && id !== 'porta' && gl && window.__wrRotas?.navegarPara) { ev.preventDefault(); pg.p = id; window.__wrRotas.navegarPara('/'); return; }
		if (window.__wrRotas?.navegarPara && href) { ev.preventDefault(); window.__wrRotas.navegarPara(href); }
	};

	const navT = (ev: Event, ds: boolean) => {
		const e = ev as KeyboardEvent, k = e.key, n = its.length;
		if (!ds && !ab) return;
		const i = ds ? -1 : its.indexOf(document.activeElement as HTMLAnchorElement);
		const d = k === 'ArrowDown' || k === 'ArrowRight' ? (ds ? 0 : (i + 1) % n)
			: k === 'ArrowUp' || k === 'ArrowLeft' ? (ds ? n - 1 : (i + n - 1) % n)
			: !ds && k === 'Home' ? 0 : !ds && k === 'End' ? n - 1 : -1;
		if (d < 0) return;
		e.preventDefault(); e.stopPropagation(); if (ds) setAb(true); its[d]?.focus({ preventScroll: true });
	};
	on(sum, 'click', (e) => { e.preventDefault(); const n = !ab; setAb(n); if (n && (e as MouseEvent).detail === 0) its[0]?.focus({ preventScroll: true }); });
	on(sum, 'keydown', (e) => navT(e, true));
	on(pnl, 'keydown', (e) => navT(e, false));
	on(det, 'focusout', (e) => { const rt = (e as FocusEvent).relatedTarget as Node | null; if (ab && rt && !det.contains(rt)) setAb(false); });

	const alvoDe = (t: EventTarget | null) => (t as Element | null)?.closest<HTMLAnchorElement>('.wi, [data-navbar-contato]') ?? null;
	const setHov = (a: HTMLAnchorElement | null, ativo: boolean) => {
		if (!a) return;
		const ehC = a === lC, id: AlvoNavbarId = ehC ? 'porta' : idDe(a);
		if (ativo) { if (!ehC) hov = id; pre(id); pg.a?.[3](id); if (!ehC && sn) upd(sn); }
		else if (ehC) pg.a?.[3](null);
		else if (hov === id) { hov = null; pg.a?.[3](null); if (sn) upd(sn); }
	};
	for (const [ev, v] of [['pointerover', 1], ['pointerout', 0], ['focusin', 1], ['focusout', 0]] as const) {
		on(nav, ev, (e) => {
			const a = alvoDe(e.target);
			if (a && (ev[0] === 'f' || !a.contains((e as PointerEvent).relatedTarget as Node | null))) setHov(a, Boolean(v));
		});
	}
	on(nav, 'click', (ev) => {
		const e = ev as MouseEvent, a = alvoDe(e.target);
		if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		escolher(a === lC ? 'porta' : idDe(a), a.getAttribute('href') ?? '', e);
	});

	on(btnV, 'keydown', (ev) => { const k = (ev as KeyboardEvent).key; if (k === 'Enter' || k === ' ') tV = true; });
	on(btnV, 'click', (ev) => { if (root.dataset.wrPassagem === '1') return; const pt = (ev as MouseEvent).detail === 0 || tV; tV = false; setAb(false); void pg.a?.[2](pt); });

	const snapM = (i: number) => { mI = i; mOff = 0; pg.a?.[5](SP[mI][0]); updMob(); };
	on(mTr, 'pointerdown', (ev) => { const e = ev as PointerEvent; if (e.button) return; mD2 = true; mX0 = e.clientX; mY0 = sn?.[8] ?? SP[mI][3]; mOff = 0; try { mTr.setPointerCapture(e.pointerId); } catch {} });
	on(mTr, 'pointermove', (ev) => { if (!mD2) return; const dx = (ev as PointerEvent).clientX - mX0; mOff = cl(dx, -STEP * 2.5, STEP * 2.5); pg.a?.[4](cl(mY0 + dx * 0.34, -35, 35), true); updMob(); });
	const fimM = (ev: Event) => {
		if (!mD2) return;
		mD2 = false; try { mTr.releasePointerCapture((ev as PointerEvent).pointerId); } catch {}
		const y = sn?.[8] ?? mY0; let m = mI, md = Infinity;
		SP.forEach((s, i) => { const d = Math.abs(s[3] - y); if (d < md) { md = d; m = i; } });
		snapM(m);
	};
	on(mTr, 'pointerup', fimM); on(mTr, 'pointercancel', fimM);
	on(mAnt, 'click', () => snapM((mI + SP.length - 1) % SP.length));
	on(mProx, 'click', () => snapM((mI + 1) % SP.length));
	on(mNm, 'click', (e) => { const sp = SP[mI] ?? SP[3]; escolher(sp[0], byId(sp[0]).getAttribute('href') ?? '/', e); });

	on(window, 'keydown', (ev) => { const e = ev as KeyboardEvent; if (e.key === 'Escape' && ab) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); setAb(false, true); } }, true);
	on(document, 'pointerdown', (e) => { if (ab && !det.contains(e.target as Node | null)) setAb(false); });
	on(window, 'resize', () => { medir(); if (sn) upd(sn); }, { passive: true });
	const onR = (e: Event) => { syncAria((e as CustomEvent<{ destino?: string }>).detail?.destino ?? location.pathname); medir(); };
	on(window, 'wr:rota-dom', (e) => { setAb(false); onR(e); if (sn) upd(sn); });
	on(window, 'wr:navegacao-fim', onR);

	syncAria(location.pathname); medir(); updMob();
	pg.o.add(upd); if (pg.s) upd(pg.s);
}
