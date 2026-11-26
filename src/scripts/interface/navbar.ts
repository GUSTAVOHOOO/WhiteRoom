import type { IdObra } from '../quarto/vitrines/medidas';
import type { AlvoNavbarId, PonteQuartoGlobal, SnapshotCameraQuarto } from './ponte-quarto';
import type { ReguaMovelApi } from './regua-movel';

type Pt = readonly [number, number];
type Sg = readonly [Pt, Pt];
type Iv = [number, number];

const { abs, min, max, round: rd } = Math;
const Y_T = 0.5, Y_L = 0.255, H_M = 0.06, DIA = '0,-4.5 4,0 0,4.5 -4,0';
const SP: readonly (readonly [AlvoNavbarId, 0 | 1, number, number])[] = [
	['pde', 0, -0.17, 32], ['porta', 0, -0.5126, 18], ['setac2', 0, -0.96, 8],
	['tracefarm', 1, -0.98, -7], ['clipes', 1, -0.15, -24],
];
let init = false;

const norm = (p: string) => (p || '/').replace(/\/(?:index\.html)?$/, '/');
const cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const f1 = (n: number) => n.toFixed(1), f4 = (n: number) => n.toFixed(4);
const fmt = (s: Sg) => `M${f1(s[0][0])},${f1(s[0][1])}L${f1(s[1][0])},${f1(s[1][1])}`;
const sa = (e: Element, k: string, v: string | number) => e.setAttribute(k, String(v));
const sd = (e: Element, v: string) => sa(e, 'd', v);
const mv = (e: Element, x: number, y: number) => sa(e, 'transform', `translate(${f1(x)},${f1(y)})`);
const on = (e: EventTarget | null | undefined, ev: string, fn: EventListener, o?: boolean | AddEventListenerOptions) => e?.addEventListener(ev, fn, o);
const tr = (e: HTMLElement | SVGElement, v: string) => (e.style.transform = v);
const t3 = (x: number | string, y: number | string = 0) => `translate3d(${x}px,${y}px,0)`;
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
	for (const [p, q] of [[-dx, a[0] - l], [dx, r - a[0]], [-dy, a[1] - t], [dy, bt - a[1]]]) {
		if (abs(p) < 1e-9) { if (q < 0) return null; }
		else { const u = q / p; if (p < 0) { if (u > t1) return null; if (u > t0) t0 = u; } else { if (u < t0) return null; if (u < t1) t1 = u; } }
	}
	return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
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

function hom(w: number, h: number, p0: Pt, p1: Pt, p2: Pt, p3: Pt): string | null {
	const d1 = p1[0] - p3[0], d2 = p2[0] - p3[0], sx = p0[0] - p1[0] + p3[0] - p2[0];
	const e1 = p1[1] - p3[1], e2 = p2[1] - p3[1], sy = p0[1] - p1[1] + p3[1] - p2[1], det = d1 * e2 - d2 * e1;
	if (abs(det) < 1e-5) return null;
	const g = (sx * e2 - d2 * sy) / det, hh = (d1 * sy - sx * e1) / det;
	return `matrix3d(${f4((p1[0] - p0[0] + g * p1[0]) / w)},${f4((p1[1] - p0[1] + g * p1[1]) / w)},0,${f4(g / w)},${f4((p2[0] - p0[0] + hh * p2[0]) / h)},${f4((p2[1] - p0[1] + hh * p2[1]) / h)},0,${f4(hh / h)},0,0,1,0,${f1(p0[0])},${f1(p0[1])},0,1)`;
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

	const logoA = hdr.querySelector<HTMLAnchorElement>(':scope>div>a');
	const [btnV, det, lC, , svgR] = nav.children as unknown as [HTMLButtonElement, HTMLDetailsElement, HTMLAnchorElement, HTMLElement, SVGSVGElement];
	const [sum, pnl] = det.children as unknown as [HTMLElement, HTMLElement];
	const [pR, pF, gK, ag, mG] = svgR.children as unknown as [SVGPathElement, SVGPathElement, SVGGElement, SVGPolygonElement, SVGGElement];
	const [pS, pT, pTa] = gK.children as unknown as [SVGPathElement, SVGPathElement, SVGPathElement];
	const [mL, mP] = mG.children as unknown as [SVGPathElement, SVGPolygonElement];
	const its = [...pnl.querySelectorAll<HTMLAnchorElement>('.wi')];
	const idDe = (a: HTMLAnchorElement): AlvoNavbarId => (a.dataset.menuObra as IdObra | undefined) ?? 'porta';
	const byId = (id: AlvoNavbarId) => its.find((a) => idDe(a) === id)!;
	const inQ = () => root.classList.contains('quarto-ativo');
	const pre = (id: AlvoNavbarId) => { if (id !== 'porta') window.__wrRotas?.prebuscarObra?.(id); };

	let bW = innerWidth, bH = innerHeight, lR = 180, vW = 84, vX = 260, obB = [900, 10, 64, 44], ctB = [980, 10, 78, 44];
	const dims: Partial<Record<AlvoNavbarId, Pt>> = {};
	let ab = false, hov: AlvoNavbarId | null = null, modo: 'parede' | 'piso' = 'parede', sn: SnapshotCameraQuarto | null = null;
	let salaKey = '', arFix: number[] = [], regM: ReguaMovelApi | null = null, carM = false, medIt = false;
	const isRet = (w = bW, h = bH) => w <= 639 && h > w;

	const carregarMovel = () => {
		if (regM || carM) return;
		carM = true;
		void import('./regua-movel').then(({ criarReguaMovel }) => {
			regM = criarReguaMovel(nav, pg, SP, (id) => byId(id).lastElementChild?.textContent?.trim() || 'TraceFarm', (id, e) => escolher(id, byId(id).getAttribute('href') ?? '/', e));
			if (sn) upd(sn);
		});
	};

	const medir = () => {
		bW = innerWidth; bH = innerHeight; medIt = false;
		lR = logoA ? gr(logoA).right : 180;
		vX = rd(lR + (bW >= 1500 ? 96 : 28));
		nav.style.setProperty('--vx', `${vX}px`);
		const rv = gr(btnV); if (rv.width > 10) vW = rv.width;
		tr(sum, ''); const ro = gr(sum); if (ro.width > 0) obB = [ro.left, ro.top, ro.width, ro.height];
		tr(lC, ''); const rc = gr(lC); if (rc.width > 0) ctB = [rc.left, rc.top, rc.width, rc.height];
		for (const a of its) { a.dataset.alturaMundo = String(H_M); a.dataset.yMundo = String(Y_L); }
		if (isRet()) carregarMovel();
	};

	const syncAria = (p: string) => {
		const at = norm(p);
		for (const a of hdr.querySelectorAll<HTMLAnchorElement>('a[href]')) {
			if (norm(a.getAttribute('href') || '') === at) sa(a, 'aria-current', 'page'); else a.removeAttribute('aria-current');
		}
	};

	const setM = (v: boolean) => (mG.dataset.wrMiraAtiva = v ? '1' : '0');
	const setAb = (v: boolean, f = false) => {
		ab = v; nav.dataset.aberto = v ? '1' : '0'; det.open = v; sa(sum, 'aria-expanded', String(v));
		if (v && !medIt) {
			medIt = true;
			for (const a of its) {
				const id = idDe(a); pre(id); a.dataset.modo = 'parede'; tr(a, 'none');
				if (a.offsetWidth > 20) dims[id] = [a.offsetWidth, max(44, a.offsetHeight)];
			}
		} else if (!v) {
			if (hov) { hov = null; pg.a?.[3](null); }
			setM(false); if (f) fc(sum);
		}
		if (sn) upd(sn);
	};

	const upd = (s: SnapshotCameraQuarto) => {
		sn = s;
		const [ativa, w, h, ehOb, obAt, obEnq, pAp, emV, yaw, px, pz, ax, az, mvp, sala, alvos] = s;
		const noQ = ativa && inQ() && norm(location.pathname) === '/';
		const ret = isRet(w, h), vVis = noQ && ehOb, vv = vVis ? '1' : '0';
		if (btnV.dataset.visivel !== vv) { btnV.dataset.visivel = vv; btnV.tabIndex = vVis ? 0 : -1; sa(btnV, 'aria-hidden', String(!vVis)); }
		const atId: AlvoNavbarId | null = vVis ? (pAp ? 'porta' : obAt) : null;
		if (ret) carregarMovel();
		regM?.sync(noQ && ret && !ab && !ehOb, obEnq, yaw, noQ && ret && ab, vVis, w, h, its, dims);

		if (!noQ) {
			svgR.dataset.vis = '0'; tr(sum, ''); tr(lC, '');
			for (const a of its) { a.dataset.modo = 'lista'; tr(a, ''); }
			setM(false); return;
		}
		if (ab) for (const a of its) a.dataset.ativa = a.getAttribute('aria-current') === 'page' || atId === idDe(a) ? '1' : '0';

		const [mn, mx, xJ] = sala, sk = `${mn}|${mx}|${xJ}`;
		if (sk !== salaKey) {
			salaKey = sk;
			const j0 = xJ - 0.19, j1 = xJ + 0.19, y0 = -0.5, sW = 1 - mn - mx, we = Y_T - 0.7775 * sW, wd = Y_T - 0.2185 * sW;
			arFix = [
				mn, Y_T, mx, mn, Y_T, mn, mn, Y_T, mn, mx, Y_T, mn,
				mn, y0, mn, mn, Y_T, mn, mn, y0, mx, mn, Y_T, mx,
				mn, 0.175, -0.643, mn, 0.175, -0.383, mn, y0, -0.383, mn, 0.175, -0.383, mn, y0, -0.643, mn, 0.175, -0.643,
				mx, Y_T, mn, mx, Y_T, mx, mx, y0, mn, mx, Y_T, mn,
				j0, 0.025, mn, j0, 0.325, mn, j1, 0.025, mn, j1, 0.325, mn,
				we, y0, mx, we, Y_T, mx, we, y0, Y_T, we, Y_T, Y_T, wd, y0, mx, wd, Y_T, mx,
			];
		}

		const segs: Sg[] = [], proibH: Iv[] = [];
		const yH0 = obB[1] + 13, yH1 = obB[1] + obB[3] - 13, wide = w / max(1, h) >= 1.9;
		let sE: Sg | null = null, sD: Sg | null = null, rx0 = 1e9, jx0 = 1e9, jx1 = -1e9, wx0 = 1e9, wx1 = -1e9;
		for (let i = 0; i < arFix.length; i += 6) {
			const g = clip3(mvp, arFix[i], arFix[i + 1], arFix[i + 2], arFix[i + 3], arFix[i + 4], arFix[i + 5], w, h);
			if (i === 0) sE = g; else if (i === 6) sD = g;
			if (!g) continue;
			segs.push(g);
			const gh = clip2(g[0], g[1], 0, yH0, w, yH1);
			if (!gh) continue;
			const lo = min(gh[0][0], gh[1][0]), hi = max(gh[0][0], gh[1][0]);
			if (i < 42) proibH.push([lo - 5, hi + 5]);
			else if (i < 54) rx0 = min(rx0, lo);
			else if (i < 66) { jx0 = min(jx0, lo); jx1 = max(jx1, hi); }
			else { wx0 = min(wx0, lo); wx1 = max(wx1, hi); }
		}
		const prR = proj(mvp, mx, Y_T, mn, w, h);
		if (prR && prR[0] > 0 && prR[1] < yH1 + 120) rx0 = min(rx0, prR[0]);
		if (rx0 < 1e9) proibH.push([rx0 - (atId === 'clipes' ? 94 : wide ? rd(w * 0.105) : 34), w]);
		if (jx1 >= jx0) proibH.push([jx0 - 18, jx1 + (wide ? 44 : 24)]);
		if (wx1 >= wx0) proibH.push([wx0 - 12, wx1 + (wide ? 48 : 12)]);
		if (pAp || (atId === 'pde' && wide)) {
			const g1 = pAp ? clip3(mvp, mn - 0.11, -0.5, -0.62, mn - 0.11, 0.175, -0.62, w, h) : clip3(mvp, mn, -0.5, 0.05, mn, Y_T, 0.05, w, h);
			if (g1) { segs.push(g1); const gh = clip2(g1[0], g1[1], 0, yH0, w, yH1); if (gh) proibH.push([min(gh[0][0], gh[1][0]) - (pAp ? 8 : 90), max(gh[0][0], gh[1][0]) + (pAp ? 8 : 90)]); }
		}

		const minX = vVis && !ret && h > 440 ? vX + vW + 8 : lR + 14;
		const maxX = w - (ret ? 6 : 12), hasC = ctB[2] > 0 && w >= 351;
		const wO = obB[2], wC = hasC ? ctB[2] : 0, gapOC = ret ? 4 : 10;
		proibH.sort((a, b) => a[0] - b[0]);
		const liv: Iv[] = [];
		let cur = minX;
		for (const [a, b] of proibH) { if (b <= cur) continue; if (a >= maxX) break; if (a > cur) liv.push([cur, a]); if (b > cur) cur = b; }
		if (cur < maxX) liv.push([cur, maxX]);

		const pick = (pref: number, bw: number, lo: number, hi: number): number | null => {
			let b: number | null = null, bd = 1e9;
			for (const [l, r] of liv) {
				const a = max(l, lo), z = min(r, hi);
				if (z - a >= bw) { const x = cl(pref, a, z - bw), d = abs(x - pref); if (d < bd) { bd = d; b = x; } }
			}
			return b;
		};
		let xo = pick(obB[0], wO, minX, hasC ? maxX - wC - gapOC : maxX);
		let xc = hasC ? pick(ctB[0], wC, (xo ?? minX) + wO + gapOC, maxX) : ctB[0];
		let dyH = 0;
		if (hasC) {
			const c1 = pick(ctB[0], wC, minX + wO + gapOC, maxX), o1 = c1 !== null ? pick(obB[0], wO, minX, c1 - gapOC) : null;
			if (o1 !== null && (xo === null || xc === null || abs(o1 - obB[0]) + abs(c1! - ctB[0]) < abs(xo - obB[0]) + abs(xc - ctB[0]))) { xo = o1; xc = c1; }
		}

		if (ret && ehOb && (xo === null || xc === null)) { xo = obB[0]; xc = ctB[0]; dyH = rd(h - 56 - obB[1]); }
		if (xc === null) xc = cl(ctB[0], minX + wO + gapOC, maxX - wC);
		if (xo === null) xo = cl(obB[0], minX, xc - gapOC - wO);
		const dxO = rd((xo - obB[0]) * 2) / 2, dxC = rd((xc - ctB[0]) * 2) / 2;
		tr(sum, abs(dxO) > 0.25 || dyH ? t3(dxO, dyH) : '');
		if (hasC) tr(lC, abs(dxC) > 0.25 || dyH ? t3(dxC, dyH) : '');

		if (ret) { svgR.dataset.vis = '0'; setM(false); return; }

		const p3 = (par: 0 | 1, sv: number, y = Y_T) => proj(mvp, par ? sv : mn, y, par ? mn : sv, w, h);
		const inB = (p: Pt | null) => Boolean(p && p[0] >= 8 && p[0] <= w - 8 && p[1] >= 2 && p[1] <= h - 8);
		const lS = (sg: Sg | null) => (sg ? Math.hypot(sg[1][0] - sg[0][0], sg[1][1] - sg[0][1]) : 0);
		if (lS(sE) < 24 && lS(sD) < 24) { svgR.dataset.vis = '0'; sd(pF, ''); sd(pR, ''); }
		else {
			svgR.dataset.vis = '1';
			const dAll = (sE ? fmt(sE) : '') + (sD ? fmt(sD) : '');
			sd(pF, dAll);
			let aP: 0 | 1 | -1 = -1, aS = mn;
			const spR = !emV && (hov ?? atId) ? SP.find((x) => x[0] === (hov ?? atId)) : null;
			if (spR) { aP = spR[1]; aS = spR[2]; }
			else {
				let bt = 1e9;
				for (const [p, f, g, o, q] of [[0, ax - px, az - pz, px, pz], [1, az - pz, ax - px, pz, px]] as const) {
					if (f < -1e-4) {
						const t = (mn - o) / f, v = q + t * g;
						if (t > 0 && t < bt && v >= mn - 0.02 && v <= mx + 0.02) { bt = t; aP = p; aS = cl(v, mn, mx); }
					}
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
				for (let p = 0; p < 2; p++) for (let k = 1; k < 12; k++) {
					const sv = mn + (k / 12) * (mx - mn), a = p3(p as 0 | 1, sv), b = p3(p as 0 | 1, sv, Y_T - 0.014);
					if (inB(a) && inB(b)) ds += fmt([a!, b!]);
				}
				for (const [id, par, sv] of SP) {
					const a = p3(par, sv), b = p3(par, sv, Y_T - 0.028);
					if (inB(a) && inB(b)) { const d = fmt([a!, b!]); if (atId === id || hov === id) da += d; else dt += d; }
				}
			}
			sd(pS, ds); sd(pT, dt); sd(pTa, da);
		}

		if (!ab) { setM(false); return; }

		let naP = !ehOb && h >= 520 && abs(yaw) <= (modo === 'parede' ? 13 : 10);
		const ms: [AlvoNavbarId, string, number, number][] = [];
		if (naP) {
			const hh = H_M * 0.5;
			for (const [id, par, sv] of SP) {
				const [bw, bh] = dims[id] ?? [130, 44], hw = H_M * (bw / max(24, bh)) * 0.5;
				const s0 = par ? sv - hw : sv + hw, s1 = par ? sv + hw : sv - hw;
				const c0 = p3(par, s0, Y_L + hh), c1 = p3(par, s1, Y_L + hh), c2 = p3(par, s0, Y_L - hh), c3 = p3(par, s1, Y_L - hh);
				if (!c0 || !c1 || !c2 || !c3) { naP = false; break; }
				const x0 = min(c0[0], c2[0]), x1 = max(c1[0], c3[0]), y0 = min(c0[1], c1[1]), y1 = max(c2[1], c3[1]);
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
			if (vp && abs(vp[1] - oy) > 16) {
				const py = tp ? vp[1] - 6 : vp[1];
				sd(mL, fmt([[ox, oy], [vp[0], py]]));
				mv(mP, vp[0], py); setM(true); mVis = true;
			}
		};

		if (naP) {
			for (const [id, m3, cx, cy] of ms) { const a = byId(id); a.dataset.modo = 'parede'; tr(a, m3); mira(id, cx, cy + 2, true); }
		} else {
			const sh = h < 440, n = its.length, ls = its.map((a) => min(180, (dims[idDe(a)]?.[0] ?? 115) * (sh ? 0.68 : 0.74)));
			const maxW = max(...ls), gap = sh ? 2 : h < 500 ? 8 : 16, totW = ls.reduce((ac, v) => ac + v + gap, -gap), half = Math.ceil(n / 2), pad = sh ? 16 : 36;
			const limE = sh ? (yaw >= 15 ? rd(w * 0.28) : 10) : 24, limD = yaw <= -10 ? min(w - 16, rd(w * 0.5)) : sh && yaw >= 15 ? rd(w * 0.72) : w - 16;
			let rx = rd(cl((limE + limD - totW) * 0.5, limE, max(limE, limD - totW)));
			const colX = rd(atId === 'pde' || atId === 'setac2' ? w - maxW - pad : pad);
			const colY = rd(atId === 'clipes' && h > 500 ? 112 : cl((h - n * 44) * 0.5, 68, max(68, h - n * 44 - 16)));
			its.forEach((a, k) => {
				let x = rx, y = rd(h - (sh ? 44 : 50));
				if (ehOb && atId !== 'tracefarm') { x = colX; y = colY + k * 44; }
				else if (ehOb) { const l = k < half; x = rd(l ? 20 : w - ls[k] - 20); y = rd(h - 14 - ((l ? half - k : n - k)) * 44); }
				else rx += rd(ls[k] + gap);
				a.dataset.modo = 'piso'; tr(a, t3(x, y)); mira(idDe(a), x + ls[k] * 0.5, y + (ehOb ? 22 : 0), false);
			});
		}
		if (!mVis) setM(false);
	};

	const escolher = (id: AlvoNavbarId, href: string, ev: Event) => {
		setAb(false);
		const p = pg.a, r = window.__wrRotas, emQ = norm(location.pathname) === '/';
		if (emQ && p) {
			ev.preventDefault();
			void (id === 'porta' ? p[1]() : p[0](id));
			if (id === 'porta') { if (!(ev as MouseEvent).detail) fc(document.querySelector<HTMLElement>('main [data-porta-contato-link]')); else lC.blur(); }
			return;
		}
		if (!emQ && id !== 'porta' && (inQ() || window.__wrSplashEstado?.motivoFallback !== 'sem-webgl') && r?.navegarPara) { ev.preventDefault(); pg.p = id; r.navegarPara('/'); return; }
		if (r?.navegarPara && href) { ev.preventDefault(); r.navegarPara(href); }
	};

	const navT = (ev: Event, ds: boolean) => {
		if (!ds && !ab) return;
		const e = ev as KeyboardEvent, n = its.length, i = ds ? -1 : its.indexOf(document.activeElement as HTMLAnchorElement);
		const ki = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'].indexOf(e.key);
		if (ki < 0 || (ds && ki > 3)) return;
		e.preventDefault(); e.stopPropagation(); if (ds) setAb(true);
		fc(its[ki < 2 ? (ds ? 0 : (i + 1) % n) : ki < 4 ? (ds ? n - 1 : (i + n - 1) % n) : ki === 4 ? 0 : n - 1]);
	};
	on(sum, 'click', (e) => { e.preventDefault(); setAb(!ab); if (ab && !(e as MouseEvent).detail) fc(its[0]); });
	on(sum, 'keydown', (e) => navT(e, true));
	on(pnl, 'keydown', (e) => navT(e, false));
	on(det, 'focusout', (e) => { const rt = (e as FocusEvent).relatedTarget as Node | null; if (ab && rt && !det.contains(rt)) setAb(false); });

	const alvoDe = (t: EventTarget | null) => (t as Element | null)?.closest<HTMLAnchorElement>('.wi,[data-navbar-contato]') ?? null;
	for (const [ev, v] of [['pointerover', 1], ['pointerout', 0], ['focusin', 1], ['focusout', 0]] as const) {
		on(nav, ev, (e) => {
			const a = alvoDe(e.target);
			if (!a || (ev[0] !== 'f' && a.contains((e as PointerEvent).relatedTarget as Node | null))) return;
			const ehC = a === lC, id: AlvoNavbarId = ehC ? 'porta' : idDe(a);
			if (v) { if (!ehC) hov = id; pre(id); pg.a?.[3](id); if (!ehC && sn) upd(sn); }
			else if (ehC) pg.a?.[3](null);
			else if (hov === id) { hov = null; pg.a?.[3](null); if (sn) upd(sn); }
		});
	}
	on(nav, 'click', (ev) => {
		const e = ev as MouseEvent, a = alvoDe(e.target);
		if (a && !e.defaultPrevented && !(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) escolher(a === lC ? 'porta' : idDe(a), a.getAttribute('href') ?? '', e);
	});
	on(btnV, 'click', (ev) => { if (root.dataset.wrPassagem !== '1') { setAb(false); void pg.a?.[2](!(ev as MouseEvent).detail); } });
	on(window, 'keydown', (ev) => { const e = ev as KeyboardEvent; if (e.key === 'Escape' && ab) { e.preventDefault(); e.stopImmediatePropagation(); setAb(false, true); } }, true);
	on(document, 'pointerdown', (e) => { if (ab && !det.contains(e.target as Node | null)) setAb(false); });
	on(window, 'resize', () => { medir(); if (sn) upd(sn); }, { passive: true });
	const onR = (e: Event) => { syncAria((e as CustomEvent<{ destino?: string }>).detail?.destino ?? location.pathname); medir(); };
	on(window, 'wr:rota-dom', (e) => { setAb(false); onR(e); if (sn) upd(sn); });
	on(window, 'wr:navegacao-fim', onR);

	syncAria(location.pathname); medir();
	pg.o.add(upd); if (pg.s) upd(pg.s);
}
