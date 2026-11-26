import type { IdObra } from '../quarto/vitrines/medidas';
import type { AlvoNavbarId, PonteQuartoGlobal, SnapshotCameraQuarto } from './ponte-quarto';
import type { ReguaMovelApi } from './regua-movel';

type Pt = readonly [number, number];
type Sg = readonly [Pt, Pt];
type Iv = [number, number];
type Bx = readonly [number, number, number, number];
type Sl = [HTMLElement, string, 0 | 1 | 2, number, string, (() => void) | null, number];

const { abs, min, max, round: rd } = Math;
const Y_T = 0.5, DIA = '0,-4.5 4,0 0,4.5 -4,0';
const SP: readonly (readonly [AlvoNavbarId, 0 | 1, number, number])[] = [
	['pde', 0, -0.22, -0.3], ['porta', 0, -0.55, -0.66], ['setac2', 0, -0.98, -1.09],
	['tracefarm', 1, -1.01, -0.89], ['clipes', 1, -0.155, -0.215],
];
let init = false;

const norm = (p: string) => (p || '/').replace(/\/(index\.html)?$/, '/');
const cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const f1 = (n: number) => n.toFixed(1), f6 = (n: number) => n.toFixed(6);
const fmt = (s: Sg) => `M${f1(s[0][0])},${f1(s[0][1])}L${f1(s[1][0])},${f1(s[1][1])}`;
const sa = (e: Element, k: string, v: string | number | boolean) => e.setAttribute(k, String(v));
const sd = (e: Element, v: string) => sa(e, 'd', v);
const mv = (e: Element, x: number, y: number) => sa(e, 'transform', `translate(${f1(x)},${f1(y)})`);
const on = (e: EventTarget | null | undefined, ev: string, fn: EventListener, o?: boolean | AddEventListenerOptions) => e?.addEventListener(ev, fn, o);
const tr = (e: HTMLElement, v: string) => (e.style.transform = v);
const t3 = (x: number, y: number) => `translate3d(${x}px,${y}px,0)`;
const fc = (e?: HTMLElement | null) => e?.focus({ preventScroll: true });
const cw = (m: ArrayLike<number>, x: number, y: number, z: number) => m[3] * x + m[7] * y + m[11] * z + m[15];
const gr = (e: Element) => e.getBoundingClientRect();

function proj(m: ArrayLike<number>, x: number, y: number, z: number, w: number, h: number): Pt | null {
	const c = cw(m, x, y, z);
	return c <= 0.025 ? null : [(((m[0] * x + m[4] * y + m[8] * z + m[12]) / c) * 0.5 + 0.5) * w, (0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / c) * 0.5) * h];
}

function clip2(a: Pt, b: Pt, l: number, t: number, r: number, bt: number): Sg | null {
	let t0 = 0, t1 = 1;
	const dx = b[0] - a[0], dy = b[1] - a[1];
	const c = (p: number, q: number) => {
		if (abs(p) < 1e-9) return q >= 0;
		const u = q / p;
		if (p < 0) { if (u > t1) return false; if (u > t0) t0 = u; } else { if (u < t0) return false; if (u < t1) t1 = u; }
		return true;
	};
	return c(-dx, a[0] - l) && c(dx, r - a[0]) && c(-dy, a[1] - t) && c(dy, bt - a[1])
		? [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]]
		: null;
}

function clip3(m: ArrayLike<number>, ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, h: number): Sg | null {
	const ca = cw(m, ax, ay, az), cb = cw(m, bx, by, bz), a0 = ca <= 0.03, b0 = cb <= 0.03;
	if (a0 && b0) return null;
	if (a0 || b0) {
		const f = (0.03 - ca) / (cb - ca), nx = ax + (bx - ax) * f, ny = ay + (by - ay) * f, nz = az + (bz - az) * f;
		if (a0) { ax = nx; ay = ny; az = nz; } else { bx = nx; by = ny; bz = nz; }
	}
	const p0 = proj(m, ax, ay, az, w, h), p1 = proj(m, bx, by, bz, w, h);
	return p0 && p1 ? clip2(p0, p1, 0, 0, w, h) : null;
}

function hom(w: number, h: number, [x0, y0]: Pt, [x1, y1]: Pt, [x2, y2]: Pt, [x3, y3]: Pt): string | null {
	const d1 = x1 - x3, d2 = x2 - x3, sx = x0 - x1 + x3 - x2, e1 = y1 - y3, e2 = y2 - y3, sy = y0 - y1 + y3 - y2, det = d1 * e2 - d2 * e1;
	if (abs(det) < 1e-5) return null;
	const g = (sx * e2 - d2 * sy) / det, hh = (d1 * sy - sx * e1) / det;
	return `matrix3d(${f6((x1 - x0 + g * x1) / w)},${f6((y1 - y0 + g * y1) / w)},0,${f6(g / w)},${f6((x2 - x0 + hh * x2) / h)},${f6((y2 - y0 + hh * y2) / h)},0,${f6(hh / h)},0,0,1,0,${f1(x0)},${f1(y0)},0,1)`;
}

function rst(s: Sl) {
	clearTimeout(s[3]); s[3] = s[2] = s[6] = 0; s[1] = s[4] = ''; s[5] = null;
	s[0].style.opacity = ''; s[0].dataset.wrDissolve = '0';
}
function go(s: Sl, k: string, fn: () => void, urg: boolean) {
	if (!s[1]) { s[1] = k; return fn(); }
	if (s[2] === 1) { s[4] = k; s[5] = fn; return; }
	if (k === s[1]) { s[6] = 0; return fn(); }
	if (!urg && (s[2] === 2 || ++s[6] < 4)) return;
	s[6] = 0; s[4] = k; s[5] = fn; clearTimeout(s[3]);
	s[2] = 1; s[0].dataset.wrDissolve = '1'; s[0].style.opacity = '0';
	s[3] = setTimeout(() => {
		s[1] = s[4]; s[5]?.(); s[5] = null; s[2] = 2; s[0].style.opacity = '';
		s[3] = setTimeout(() => { s[3] = s[2] = 0; s[0].dataset.wrDissolve = '0'; }, 115);
	}, 100);
}

export function iniciarNavbar(): void {
	if (init) return;
	init = true;
	const root = document.documentElement;
	root.classList.add('wr-js');
	const hdr = document.querySelector<HTMLElement>('header'), nav = hdr?.querySelector<HTMLElement>('[data-wr-nav]');
	if (!hdr || !nav) return;

	const pg: PonteQuartoGlobal = (window.__wrPonte ??= { a: null, s: null, o: new Set(), p: null });
	nav.insertAdjacentHTML(
		'beforeend',
		`<svg class="wr" aria-hidden="true"><path class="wsr" data-wr-regua-repouso/><path class="wsf" data-wr-regua-cheia/><g class="wk"><path/><path/><path data-ativa="1"/></g><polygon points="${DIA}"/><g class="wm"><path class="wml"/><polygon points="${DIA}"/></g></svg>`,
	);

	const logoA = hdr.querySelector<HTMLAnchorElement>(':scope>div>a')!;
	const [btnV, det, lC, lS] = nav.children as unknown as [HTMLButtonElement, HTMLDetailsElement, HTMLAnchorElement, HTMLAnchorElement];
	const svgR = nav.lastElementChild as SVGSVGElement;
	const [sum, pnl] = det.children as unknown as [HTMLElement, HTMLElement];
	const [pR, pF, gK, ag, mG] = svgR.children as unknown as [SVGPathElement, SVGPathElement, SVGGElement, SVGPolygonElement, SVGGElement];
	const [pS, pT, pTa] = gK.children as unknown as [SVGPathElement, SVGPathElement, SVGPathElement];
	const [mL, mP] = mG.children as unknown as [SVGPathElement, SVGPolygonElement];
	const its = [...pnl.querySelectorAll<HTMLAnchorElement>('.wi')];
	const idDe = (a: HTMLAnchorElement): AlvoNavbarId => (a.dataset.menuObra as IdObra | undefined) ?? 'porta';
	const byId = (id: AlvoNavbarId) => its.find((a) => idDe(a) === id)!;
	const pre = (id: AlvoNavbarId) => { if (id !== 'porta') window.__wrRotas?.prebuscarObra?.(id); };
	const stA = (a: HTMLAnchorElement, m: string, v: string, t: string) => { a.dataset.vis = v; a.dataset.modo = m; tr(a, t); };

	const allS: Sl[] = [sum, lC, lS, ...its].map((e) => [e, '', 0, 0, '', null, 0]);
	const [sO, sC, sS, ...sIt] = allS;

	let bW = 0, bH = 0, lR = 180, vW = 84, vX = 260, obX = 0, obY = 10, obW = 64, obH = 44, ctX = 0, ctW = 0, wsW = 128, wsL = 260;
	let curO = 0, curC = 0, curDy = 0, curSim = 'C';
	const dims: Partial<Record<AlvoNavbarId, Pt>> = {}, dimsP: Partial<Record<AlvoNavbarId, number>> = {};
	let ab = false, hov: AlvoNavbarId | null = null, sn: SnapshotCameraQuarto | null = null;
	let arFix: number[] = [], regM: ReguaMovelApi | null = null, carM = false, medIt = false;
	const isRet = (w = bW, h = bH) => w <= 639 && h > w;
	const re = () => { if (sn) upd(sn); };

	const loadM = () => {
		if (!regM && !carM) {
			carM = true;
			void import('./regua-movel').then(({ criarReguaMovel }) => { regM = criarReguaMovel(nav, pg, SP, byId, escolher); medir(); re(); });
		}
	};

	const medir = () => {
		bW = innerWidth; bH = innerHeight; medIt = false; allS.forEach(rst);
		lR = gr(logoA).right;
		vX = rd(lR + (bW >= 1800 ? 150 : bW / max(1, bH) >= 1.9 ? 110 : bW >= 1200 && bW < 1360 ? 84 : 40));
		nav.style.setProperty('--vx', `${vX}px`); vW = gr(btnV).width || vW;
		for (const e of [sum, lC, lS]) tr(e, '');
		const ro = gr(sum), rc = gr(lC), rs = gr(lS);
		if (ro.width > 0) { obX = curO = ro.left; obY = ro.top; obW = ro.width; obH = ro.height; }
		ctX = curC = rc.left; ctW = rc.width;
		if (rs.width > 0) { wsW = rs.width; wsL = rs.left; }
		if (isRet()) loadM();
	};

	const syncAria = (p: string) => {
		const at = norm(p);
		for (const a of hdr.querySelectorAll<HTMLAnchorElement>('a[href]'))
			norm(a.getAttribute('href') || '') === at ? sa(a, 'aria-current', 'page') : a.removeAttribute('aria-current');
	};

	const visIts = () => its.filter((a) => a.dataset.vis !== '0');
	const setM = (v: boolean) => (mG.dataset.wrMiraAtiva = v ? '1' : '0');
	const setAb = (v: boolean, f = false) => {
		ab = v; nav.dataset.aberto = v ? '1' : '0'; det.open = v; sa(sum, 'aria-expanded', v);
		if (v) {
			if (!medIt) {
				medIt = true;
				for (const a of its) {
					const id = idDe(a); pre(id); stA(a, 'parede', '1', 'none');
					if (a.offsetWidth > 20) dims[id] = [a.offsetWidth, max(44, a.offsetHeight)];
					a.dataset.modo = 'piso'; if (a.offsetWidth > 20) dimsP[id] = a.offsetWidth;
				}
			}
			sIt.forEach(rst);
		} else {
			if (hov) { hov = null; pg.a?.[3](null); }
			setM(false); if (f) fc(sum);
		}
		re();
	};

	const upd = (s: SnapshotCameraQuarto) => {
		sn = s;
		const [ativa, w, h, ehOb, obAt, obEnq, pAp, emV, yaw, px, pz, ax, az, mvp, sala, alvos] = s;
		const noQ = ativa && root.classList.contains('quarto-ativo') && norm(location.pathname) === '/';
		const ret = isRet(w, h), vVis = noQ && ehOb, vv = vVis ? '1' : '0';
		if (btnV.dataset.visivel !== vv) { btnV.dataset.visivel = nav.dataset.obra = vv; btnV.tabIndex = vVis ? 0 : -1; sa(btnV, 'aria-hidden', !vVis); }
		const atId: AlvoNavbarId | null = vVis ? (pAp ? 'porta' : obAt) : null;
		if (ret) loadM();
		regM?.sync(noQ && ret && !ab && !ehOb, obEnq, yaw, noQ && ret && ab, vVis, noQ && ret && pAp && !emV && !ab, pAp, w, h, its, dimsP, (k, t) => go(sS, k, () => tr(lS, t), true));

		if (!noQ) {
			svgR.dataset.vis = '0'; allS.forEach(rst);
			for (const e of [sum, lC, lS]) tr(e, '');
			for (const a of its) stA(a, 'lista', '1', '');
			return setM(false);
		}
		if (ab) for (const a of its) a.dataset.ativa = a.getAttribute('aria-current') === 'page' || atId === idDe(a) ? '1' : '0';

		const [mn, mx, xJ] = sala;
		if (arFix[0] !== mn || arFix[2] !== mx) {
			const sW = 1 - mn - mx, we = Y_T - 0.7775 * sW, wd = Y_T - 0.2185 * sW, j0 = xJ - 0.19, j1 = xJ + 0.19;
			arFix = [
				mn, Y_T, mx, mn, Y_T, mn, 0,
				mn, Y_T, mn, mx, Y_T, mn, 0,
				mx, Y_T, mn, mx, Y_T, mx, 1,
				j0, 0.325, mn, j1, 0.325, mn, 2,
			];
			for (const [x, z, b = Y_T, a = -0.5, k = 0] of [
				[mn, mn], [mn, mx], [mn, -0.383, 0.175], [mn, -0.643, 0.175], [mx, mn, Y_T, -0.5, 1],
				[j0, mn, 0.365, 0.025, 2], [j1, mn, 0.365, 0.025, 2],
				[we, mx, Y_T, -0.5, 3], [we, Y_T, Y_T, -0.5, 3], [wd, mx, Y_T, -0.5, 3],
				[mn - 0.11, -0.62, 0.175, -0.5, 4], [mn, 0.05, Y_T, -0.5, 5],
			]) arFix.push(x, a, z, x, b, z, k);
		}

		const proibH: Iv[] = [], segs2: Sg[] = [], yH0 = obY + 8, yH1 = obY + obH - 8, wide = w / max(1, h) >= 1.9, sh = h < 440;
		let sE: Sg | null = null, sD: Sg | null = null, rx0 = 1e9, jx0 = 1e9, jx1 = -1e9;
		for (let i = 0; i < arFix.length; i += 7) {
			const k = arFix[i + 6];
			if ((k === 4 && !pAp) || (k === 5 && (atId !== 'pde' || ret)) || (k === 2 && sh && yaw <= -12)) continue;
			const g = clip3(mvp, arFix[i], arFix[i + 1], arFix[i + 2], arFix[i + 3], arFix[i + 4], arFix[i + 5], w, h);
			if (!i) sE = g; else if (i === 7) sD = g;
			if (!g) continue;
			segs2.push(g);
			const gh = clip2(g[0], g[1], 0, yH0, w, yH1);
			if (!gh) continue;
			const lo = min(gh[0][0], gh[1][0]), hi = max(gh[0][0], gh[1][0]);
			if (k === 1) rx0 = min(rx0, lo);
			else if (k === 2) { jx0 = min(jx0, lo); jx1 = max(jx1, hi); }
			else {
				const m = k === 5 ? (sh ? 20 : wide ? 90 : 120) : k === 3 ? (ret ? 14 : sh ? 56 : 52) : sh ? 10 : 14;
				proibH.push([lo - m, hi + m]);
			}
		}
		if (jx1 >= jx0) proibH.push([jx0 - (sh ? 28 : 44), jx1 + (sh ? 36 : 44)]);
		const p3 = (par: 0 | 1, sv: number, y = Y_T) => proj(mvp, par ? sv : mn, y, par ? mn : sv, w, h);
		const prR = p3(1, mx);
		if (prR && prR[0] > 0 && prR[1] < yH1 + 120) rx0 = min(rx0, prR[0]);
		if (vVis && !ret && h > 500) proibH.push([vX - 10, vX + vW + 10]);
		if (atId === 'clipes' && w >= 360) rx0 = min(rx0, w * (w < 1200 ? 0.445 : wide && !sh ? 0.464 : 0.454));
		if (w < 360 && atId === 'setac2') proibH.push([162, 260]);
		if (rx0 < 1e9) proibH.push([rx0 - (atId === 'clipes' ? 0 : !sh && (wide || atId === 'tracefarm') ? 96 : sh ? (yaw < -10 ? 18 : yaw < -2 ? 32 : yaw <= 8 ? 144 : 0) : 62), w]);
		if (sh && yaw > 8 && yaw <= 10.5) proibH.push([766, w]);

		const minX = sh && atId === 'pde' ? 372 : lR + 14, maxX = w < 360 ? (vVis ? w - 2 : min(w - 6, wsL - (yaw <= -26 ? 28 : 4))) : w - (ret || sh ? 6 : 12);
		const hasC = ctW > 0, gap = ret || sh || atId === 'clipes' ? 4 : 12;
		proibH.sort((a, b) => a[0] - b[0]);
		const liv: Iv[] = [];
		let cur = minX;
		for (const [a, b] of proibH) { if (b <= cur) continue; if (a >= maxX) break; if (a > cur) liv.push([cur, a]); if (b > cur) cur = b; }
		if (cur < maxX) liv.push([cur, maxX]);

		const inL = (x: number, bw: number, m: number) => liv.some(([l, r]) => x >= l + m && x + bw <= r - m);
		const pick = (pref: number, bw: number, lo: number, hi: number): number | null => {
			let b: number | null = null, sc = -1e9;
			for (const [l, r] of liv) {
				const a = max(l, lo), z = min(r, hi), sp = z - a - bw;
				if (sp < 0) continue;
				const mg = min(sp * 0.5, 40), x = pref >= a + 12 && pref + bw <= z - 12 ? pref : cl(pref, a + mg, z - bw - mg);
				const s2 = (x === pref ? 999 : min(x - a, z - x - bw) * 3) - abs(x - pref) * 0.15;
				if (s2 > sc) { sc = s2; b = x; }
			}
			return b;
		};

		const sep = !hasC || curO + obW + gap <= curC;
		const okO = !curDy && sep && inL(curO, obW, 4), okC = !hasC || (!curDy && sep && inL(curC, ctW, 4));
		let xo = curO, xc = curC, dyH = curDy, uO = false, uC = false;
		if (!sO[1] || !okO || !okC || ((curO !== obX || curC !== ctX || curDy) && inL(obX, obW, 18) && (!hasC || inL(ctX, ctW, 18)))) {
			let nO = pick(obX, obW, minX, hasC ? maxX - ctW - gap : maxX), nC = hasC ? pick(ctX, ctW, (nO ?? minX) + obW + gap, maxX) : ctX;
			if (hasC && (nO === null || nC === null)) {
				const c1 = pick(ctX, ctW, minX + obW + gap, maxX), o1 = c1 !== null ? pick(obX, obW, minX, c1 - gap) : null;
				if (o1 !== null) { nO = o1; nC = c1; }
				else { const pr = pick(obX, obW + gap + ctW, minX, maxX); if (pr !== null) { nO = pr; nC = pr + obW + gap; } }
			}
			let nDy = 0;
			if (ret && w >= 360 && ehOb && (nO === null || (hasC && nC === null))) { nO = obX; nC = ctX; nDy = rd(h - 56 - obY); }
			else if (nO === null || (hasC && nC === null)) { const b = liv[0] ?? [minX, maxX]; nO = b[0]; nC = b[0] + obW + gap; }
			xo = rd(nO); xc = rd(nC ?? ctX); dyH = nDy;
			const col = hasC && (xo + obW + gap > curC || curO + obW + gap > xc);
			uO = !okO || nDy !== curDy || col; uC = !okC || nDy !== curDy || col;
		}
		const mvH = (sl: Sl, x: number, bx: number, u: boolean, fn: () => void) => go(sl, `${x},${dyH}`, () => { fn(); tr(sl[0], x !== bx || dyH ? t3(x - bx, dyH) : ''); }, u);
		mvH(sO, xo, obX, uO, () => { curO = xo; curDy = dyH; });
		if (hasC) mvH(sC, xc, ctX, uC, () => { curC = xc; curDy = dyH; });

		if (ret) { nav.dataset.modo = 'piso'; svgR.dataset.vis = '0'; return setM(false); }

		const simK = sh ? (ehOb ? (atId === 'clipes' ? 'V' : 'R') : yaw <= -22 ? 'W' : yaw < 18 ? 'R' : 'L') : ehOb && wide ? (h > 500 ? 'L' : 'R') : 'C';
		const dxS = simK === 'C' ? 0 : (simK === 'L' ? 24 : simK === 'V' ? 118 : simK === 'W' ? rd(w * 0.69) : rd(w - wsW - 24)) - rd((w - wsW) * 0.5);
		go(sS, simK, () => { curSim = simK; tr(lS, dxS ? `translate3d(calc(-50% + ${dxS}px),0,0)` : ''); }, true);

		const inB = (p: Pt | null) => Boolean(p && p[0] >= 8 && p[0] <= w - 8 && p[1] >= 2 && p[1] <= h - 8);
		const lS2 = (sg: Sg | null) => (sg ? abs(sg[1][0] - sg[0][0]) + abs(sg[1][1] - sg[0][1]) : 0);
		if (lS2(sE) < 24 && lS2(sD) < 24) { svgR.dataset.vis = '0'; sd(pF, ''); sd(pR, ''); }
		else {
			svgR.dataset.vis = '1';
			const dAll = (sE ? fmt(sE) : '') + (sD ? fmt(sD) : '');
			sd(pF, dAll);
			let aP: 0 | 1 | -1 = -1, aS = mn;
			const spR = !emV && (hov ?? atId) ? SP.find((x) => x[0] === (hov ?? atId)) : null;
			if (spR) { aP = spR[1]; aS = spR[2]; }
			else {
				let bt = 1e9;
				for (let p = 0; p < 2; p++) {
					const f = p ? az - pz : ax - px, g = p ? ax - px : az - pz, o = p ? pz : px, q = p ? px : pz;
					if (f < -1e-4) { const t = (mn - o) / f, v = q + t * g; if (t > 0 && t < bt && v >= mn - 0.02 && v <= mx + 0.02) { bt = t; aP = p as 0 | 1; aS = cl(v, mn, mx); } }
				}
			}
			const pa = aP >= 0 ? p3(aP as 0 | 1, aS) : null;
			if (inB(pa)) {
				mv(ag, pa![0], pa![1]); ag.style.display = '';
				const sa0 = cl(aS - 0.16, mn, mx), sa1 = cl(aS + 0.16, mn, mx);
				const rs = clip3(mvp, aP ? sa0 : mn, Y_T, aP ? mn : sa0, aP ? sa1 : mn, Y_T, aP ? mn : sa1, w, h);
				sd(pR, rs ? fmt(rs) : '');
			} else { ag.style.display = 'none'; sd(pR, dAll); }
			let ds = '', dt = '', da = '';
			if (ab) {
				const tk = (p: 0 | 1, sv: number, y: number) => { const a = p3(p, sv), b = p3(p, sv, y); return inB(a) && inB(b) ? fmt([a!, b!]) : ''; };
				for (let p = 0; p < 2; p++) for (let k = 1; k < 12; k++) ds += tk(p as 0 | 1, mn + (k / 12) * (mx - mn), 0.486);
				for (const [id, par, sv] of SP) { const d = tk(par, sv, 0.472); if (atId === id || hov === id) da += d; else dt += d; }
			}
			sd(pS, ds); sd(pT, dt); sd(pTa, da);
		}

		if (!ab) return setM(false);

		const obsBx: Bx[] = [[0, 0, lR + 14, 62], [curO - 12, obY - 4, curO + obW + 12, obY + obH + 4]];
		if (hasC) obsBx.push([curC - 12, obY - 4, curC + ctW + 12, obY + obH + 4]);
		if (vVis && h > 500) obsBx.push([vX - 12, 4, vX + vW + 12, 60]);
		const addB = (b: Bx) => obsBx.push([b[0] - 8, b[1] - 8, b[2] + 8, b[3] + 8]);

		let onW = 0, nW = 0, mVis = false;
		const mira = (id: AlvoNavbarId, ox: number, oy: number, tp: boolean) => {
			if (hov !== id) return;
			const v = alvos.find((a) => a[0] === id), vp = v ? proj(mvp, v[1], tp ? v[4] : v[2], v[3], w, h) : null;
			if (vp && abs(vp[1] - oy) > 16) {
				const py = tp ? vp[1] - 6 : vp[1];
				sd(mL, fmt([[ox, oy], [vp[0], py]])); mv(mP, vp[0], py); setM(true); mVis = true;
			}
		};

		const testA = (id: AlvoNavbarId, par: 0 | 1, sv: number, mg: number): [string, Bx, number, number] | null => {
			if (id === 'porta' && yaw <= -16) return null;
			const [bw, bh] = dims[id] ?? [130, 44], hw = min(id === 'clipes' ? 0.088 : 0.155, 0.048 * (bw / max(24, bh)));
			const sLo = sv - hw, sHi = sv + hw;
			if (sLo < mn + 0.04 || sHi > (par ? 0.16 : 0.12) || (par && sLo < xJ + 0.215 && sHi > xJ - 0.215)) return null;
			const s0 = par ? sLo : sHi, s1 = par ? sHi : sLo;
			const c0 = p3(par, s0, 0.325), c1 = p3(par, s1, 0.325), c2 = p3(par, s0, 0.225), c3 = p3(par, s1, 0.225);
			if (!c0 || !c1 || !c2 || !c3) return null;
			const x0 = min(c0[0], c2[0]), x1 = max(c1[0], c3[0]), y0 = min(c0[1], c1[1]), y1 = max(c2[1], c3[1]);
			if (c1[0] - c0[0] < 40 || y1 - y0 < 18 || x0 < max(mg, 20) || x1 > w - mg || y0 < 8 || y1 > h - 64) return null;
			const dy = (y1 - y0) * 0.22, bx: Bx = [x0, y0 + dy, x1, y1 - dy];
			if (obsBx.some((b) => bx[0] < b[2] && bx[2] > b[0] && bx[1] < b[3] && bx[3] > b[1]) || segs2.some((sg) => clip2(sg[0], sg[1], x0 - 4, bx[1] - 2, x1 + 4, bx[3] + 2))) return null;
			const m3 = hom(bw, bh, c0, c1, c2, c3);
			return m3 ? [m3, bx, (c2[0] + c3[0]) * 0.5, (c2[1] + c3[1]) * 0.5] : null;
		};

		for (const [id, par, a0, a1] of SP) {
			const idx = its.findIndex((a) => idDe(a) === id), sl = sIt[idx], ci = sl[1][0] === 'w' ? +sl[1][2] : -1;
			let k = '', r = !ehOb && h >= 500 && ci >= 0 ? testA(id, par, ci ? a1 : a0, 6) : null, urg = false;
			if (r) {
				const p0 = ci ? testA(id, par, a0, 16) : null;
				if (p0) { k = 'w:0'; if (sl[6] < 3) addB(r[1]); r = p0; } else k = `w:${ci}`;
			} else if (!ehOb && h >= 500) {
				for (let i = 0; i < 2 && !r; i++) if ((r = testA(id, par, i ? a1 : a0, sl[1] ? 14 : 8))) { k = `w:${i}`; urg = sl[1][0] === 'w'; }
			}
			const a = its[idx];
			if (r) {
				onW |= 1 << idx; nW++; addB(r[1]);
				const m3 = r[0]; go(sl, k, () => stA(a, 'parede', '1', m3), urg);
				mira(id, r[2], r[3] + 2, true);
			} else if (id === 'porta') go(sl, 'h', () => stA(a, 'piso', '0', ''), true);
		}

		nav.dataset.modo = nW >= 3 ? 'parede' : 'piso';
		const g4 = sh ? 10 : 18, pad = sh ? 18 : 36;
		const f4 = its.slice(0, 4).map((a) => dimsP[idDe(a)] ?? 100);
		const tot4 = f4.reduce((a, b) => a + b, g4 * 3);
		const limE = sh ? (curSim === 'L' ? wsW + 34 : vVis ? 116 : yaw > 8 ? 245 : 12) : 72;
		const limD = sh ? (curSim === 'W' ? w * 0.58 : curSim === 'R' ? w - wsW - 34 : w - 16) : w - 72;
		let rx = cl((limE + limD - tot4) * 0.5, limE, max(limE, limD - tot4)), fk = 0;
		const colD = atId === 'pde' || atId === 'setac2', colY = atId === 'clipes' && h > 500 ? 112 : cl((h - 176) * 0.5, 68, h - 196);
		for (let i = 0; i < 4; i++) {
			const a = its[i], id = idDe(a), bw = f4[i], sx = rx;
			rx += bw + g4;
			if (onW & (1 << i)) continue;
			const sl = sIt[i], k = fk++;
			const g2 = sh && !ehOb && yaw >= 21.5;
			let x = g2 ? 300 + (k & 1 ? f4[k - 1] + 8 : 0) : !ehOb && !sh && w < 1200 && yaw <= -28 && id === 'setac2' ? 856 : sx;
			let y = g2 ? h - (k < 2 ? 88 : 44) : sh ? h - 44 : h - 82;
			if (ehOb && atId !== 'tracefarm') {
				const s2 = sh && atId === 'setac2' && k === 2;
				x = colD ? w - bw - (s2 ? 168 : pad) : pad; y = s2 ? h - 44 : colY + k * 44;
			} else if (ehOb) {
				const l = k < 2;
				x = l ? (h < 500 ? (k ? 264 : 20) : wide ? 220 : 48) : w - bw - (k === 3 ? 168 : 24);
				y = h - (l ? 42 : 14) - (l ? 2 - k : 4 - k) * 44;
			}
			const xf = rd(cl(x, 8, w - 8 - bw)), yf = rd(y), fg = ehOb ? atId![0] : g2 ? 'g' : 'r';
			go(sl, `${fg}:${xf},${yf}`, () => stA(a, 'piso', '1', t3(xf, yf)), !sl[1] || sl[1][0] !== fg);
			mira(id, xf + bw * 0.5, yf + (ehOb ? 22 : 0), false);
		}
		if (!mVis) setM(false);
	};

	const escolher = (id: AlvoNavbarId, href: string, ev: Event, dir = false) => {
		setAb(false);
		const p = pg.a, r = window.__wrRotas, emQ = norm(location.pathname) === '/';
		if (emQ && p && !dir) {
			ev.preventDefault(); void (id === 'porta' ? p[1]() : p[0](id));
			if (id === 'porta') { if (!(ev as MouseEvent).detail) fc(document.querySelector<HTMLElement>('main [data-porta-contato-link]')); else lC.blur(); }
		} else if (r?.navegarPara && href) {
			ev.preventDefault();
			if (!emQ && id !== 'porta' && window.__wrSplashEstado?.motivoFallback !== 'sem-webgl') { pg.p = id; r.navegarPara('/'); }
			else r.navegarPara(href);
		}
	};

	on(sum, 'click', (e) => { e.preventDefault(); setAb(!ab); if (ab && !(e as MouseEvent).detail) fc(visIts()[0]); });
	on(det, 'keydown', (ev) => {
		const ds = ev.target === sum;
		if (!ds && !ab) return;
		const e = ev as KeyboardEvent, vIts = visIts(), n = vIts.length, i = ds ? -1 : vIts.indexOf(document.activeElement as HTMLAnchorElement);
		const ki = ['Down', 'Right', 'Up', 'Left', 'Home', 'End'].indexOf(e.key.replace('Arrow', ''));
		if (ki < 0 || (ds && ki > 3)) return;
		e.preventDefault(); e.stopPropagation(); if (ds) setAb(true);
		fc(vIts[ki < 2 ? (ds ? 0 : (i + 1) % n) : ki < 4 ? (ds ? n - 1 : (i + n - 1) % n) : ki === 4 ? 0 : n - 1]);
	});
	on(det, 'focusout', (e) => { const rt = (e as FocusEvent).relatedTarget as Node | null; if (ab && rt && !det.contains(rt)) setAb(false); });

	const alvoDe = (t: EventTarget | null) => (t as Element | null)?.closest<HTMLAnchorElement>('.wi,[data-navbar-contato]') ?? null;
	for (const [ev, v] of [['pointerover', 1], ['pointerout', 0], ['focusin', 1], ['focusout', 0]] as const) {
		on(nav, ev, (e) => {
			const a = alvoDe(e.target);
			if (!a || (ev[0] !== 'f' && a.contains((e as PointerEvent).relatedTarget as Node | null))) return;
			const ehC = a === lC, id: AlvoNavbarId = ehC ? 'porta' : idDe(a);
			if (v) { if (!ehC) hov = id; pre(id); pg.a?.[3](id); }
			else if (ehC || hov === id) { if (!ehC) hov = null; pg.a?.[3](null); }
			if (!ehC) re();
		});
	}
	on(nav, 'click', (ev) => {
		const e = ev as MouseEvent, a = alvoDe(e.target);
		if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		const id: AlvoNavbarId = a === lC ? 'porta' : idDe(a);
		escolher(id, a.getAttribute('href') ?? '', e, id === 'porta' && (bW <= 639 || bH <= 440));
	});
	on(btnV, 'click', (ev) => { if (root.dataset.wrPassagem !== '1') { setAb(false); void pg.a?.[2](!(ev as MouseEvent).detail); } });
	on(window, 'keydown', (ev) => { const e = ev as KeyboardEvent; if (e.key === 'Escape' && ab) { e.preventDefault(); e.stopImmediatePropagation(); setAb(false, true); } }, true);
	on(document, 'pointerdown', (e) => { if (ab && !det.contains(e.target as Node | null)) setAb(false); });
	on(window, 'resize', () => { medir(); re(); }, { passive: true });
	const onR = (e: Event) => { syncAria((e as CustomEvent<{ destino?: string }>).detail?.destino ?? location.pathname); medir(); };
	on(window, 'wr:rota-dom', (e) => { onR(e); setAb(false); });
	on(window, 'wr:navegacao-fim', onR);

	syncAria(location.pathname); medir();
	pg.o.add(upd); if (pg.s) upd(pg.s);
}
