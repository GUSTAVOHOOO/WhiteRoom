import type { IdObra } from '../quarto/vitrines/medidas';
import type { AlvoNavbarId, AlvoSala3D, PonteQuartoGlobal, SnapshotCameraQuarto } from './ponte-quarto';
import type { FolhaMovelApi } from './folha-movel';

type Pt = readonly [number, number];
type Sg = readonly [Pt, Pt];
type Bx = readonly [number, number, number, number];
type Sl = [HTMLElement[], string, 0 | 1 | 2, number, string, (() => void) | null, number];
type AncP = readonly [AlvoNavbarId, 0 | 1, number, number, number, number];

const { abs, min, max, round: rd } = Math;
const Y_T = 0.5, Y_P = -0.5, DIA = '0,-4.5 4,0 0,4.5 -4,0', HYST_PX = 48;
const MARG_Q = 0.04, JAN_MEIA = 0.22, PEN_SOL = 0.07;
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
const fc = (e?: HTMLElement | null) => e?.focus({ preventScroll: true });
const cw = (m: ArrayLike<number>, x: number, y: number, z: number) => m[3] * x + m[7] * y + m[11] * z + m[15];
const gr = (e: Element) => e.getBoundingClientRect();
const trc = (e: Element) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
const interA = (a: Bx, b: Bx) => max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]));
const hitB = (a: Bx, b: Bx) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const mkSl = (e: HTMLElement[]): Sl => [e, '', 0, 0, '', null, 0];

function hitWall(ox: number, oz: number, dx: number, dz: number, mn: number, mx: number): readonly [0 | 1 | -1, number] {
	let bt = 1e9, aP: 0 | 1 | -1 = -1, aS = mn;
	for (let p = 0; p < 2; p++) {
		const f = p ? dz : dx, g = p ? dx : dz, o = p ? oz : ox, q = p ? ox : oz;
		if (f < -1e-4) {
			const t = (mn - o) / f, v = q + t * g;
			if (t > 0 && t < bt && v >= mn - 0.02 && v <= mx + 0.02) { bt = t; aP = p as 0 | 1; aS = cl(v, mn, mx); }
		}
	}
	return [aP, aS];
}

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

function projAlvoBox(m: ArrayLike<number>, a: AlvoSala3D, w: number, h: number): Bx | null {
	const [, cx, cy, cz, topoY] = a, r = (topoY - Y_P) * 0.34;
	if (cw(m, cx, cy, cz) <= 0.12) return null;
	let b: [number, number, number, number] | null = null;
	for (const dx of [-r, r]) for (const dz of [-r, r]) {
		const sg = clip3(m, cx + dx, Y_P, cz + dz, cx + dx, topoY, cz + dz, w, h);
		if (sg) for (const [x, y] of sg) b = b ? [min(b[0], x), min(b[1], y), max(b[2], x), max(b[3], y)] : [x, y, x, y];
	}
	return b;
}

function rst(s: Sl) {
	cancelAnimationFrame(s[3]); s[3] = s[2] = s[6] = 0; s[1] = s[4] = ''; s[5] = null;
	for (const e of s[0]) { e.style.opacity = ''; e.dataset.wrDissolve = '0'; }
}

function go(s: Sl, k: string, fn: () => void, urg: boolean) {
	if (!s[1]) { s[1] = k; return fn(); }
	if (s[2] === 1) { s[4] = k; s[5] = fn; return; }
	if (k === s[1]) { s[6] = 0; return fn(); }
	if (!urg && (s[2] === 2 || ++s[6] < 4)) return;
	s[6] = 0; s[4] = k; s[5] = fn; cancelAnimationFrame(s[3]);
	s[2] = 1;
	const els = s[0];
	for (const e of els) { e.dataset.wrDissolve = '1'; e.style.opacity = '0'; }
	const opDe = (e: HTMLElement) => {
		const cs = getComputedStyle(e);
		return cs.display === 'none' ? -1 : parseFloat(cs.opacity);
	};
	let stg = 0, t0 = 0, fr = 0;
	const step = (now: number) => {
		fr++;
		if (stg === 0) {
			if (fr === 1) t0 = now;
			else if (now - t0 >= 250 || els.every((e) => opDe(e) <= 0.05)) {
				s[1] = s[4]; s[5]?.(); s[5] = null;
				stg = 1; fr = 0;
			}
			s[3] = requestAnimationFrame(step);
			return;
		}
		if (stg === 1) {
			s[2] = 2; stg = 2; fr = 0;
			for (const e of els) e.style.opacity = '';
			s[3] = requestAnimationFrame(step);
			return;
		}
		if (stg === 2) {
			if (fr === 1) t0 = now;
			else if (now - t0 >= 250 || els.every((e) => { const o = opDe(e); return o < 0 || o >= 0.98; })) {
				stg = 3;
			}
			s[3] = requestAnimationFrame(step);
			return;
		}
		s[3] = s[2] = 0;
		for (const e of els) e.dataset.wrDissolve = '0';
	};
	s[3] = requestAnimationFrame(step);
}

function segs3(m: ArrayLike<number>, w: number, h: number, pts: readonly (readonly [number, number, number, number, number, number])[]): Sg[] {
	const out: Sg[] = [];
	for (const p of pts) { const sg = clip3(m, p[0], p[1], p[2], p[3], p[4], p[5], w, h); if (sg) out.push(sg); }
	return out;
}

function archPts(sala: readonly [number, number, number], alvos: readonly AlvoSala3D[], floor = false): [number, number, number, number, number, number][] {
	const [mn, mx, xJ] = sala, j0 = xJ - 0.19, j1 = xJ + 0.19;
	const pts: [number, number, number, number, number, number][] = [
		[mn, Y_T, mx, mn, Y_T, mn], [mn, Y_T, mn, mx, Y_T, mn], [mn, Y_P, mn, mn, Y_T, mn],
		[j0, 0.325, mn, j1, 0.325, mn], [j0, 0.025, mn, j0, 0.325, mn], [j1, 0.025, mn, j1, 0.325, mn],
	];
	const porta = alvos.find((a) => a[0] === 'porta');
	if (porta) {
		const p0 = porta[3] - 0.132, p1 = porta[3] + 0.132, yp = porta[4];
		pts.push([mn, yp, p0, mn, yp, p1], [mn, Y_P, p0, mn, yp, p0], [mn, Y_P, p1, mn, yp, p1]);
		if (floor) pts.push([mn, Y_P, p0, mn, Y_P, p1]);
	}
	if (floor) {
		pts.push(
			[mn, Y_P, mx, mn, Y_T, mx], [mx, Y_P, mn, mx, Y_T, mn], [mx, Y_P, mx, mx, Y_T, mx],
			[mn, Y_P, mx, mn, Y_P, mn], [mn, Y_P, mn, mx, Y_P, mn], [mx, Y_P, mn, mx, Y_P, mx], [mn, Y_P, mx, mx, Y_P, mx],
		);
	}
	return pts;
}

function quadParede(
	m: ArrayLike<number>,
	mn: number,
	par: 0 | 1,
	s: number,
	hw: number,
	yMid: number,
	hM: number,
	w: number,
	h: number,
	tf = 0.6,
): readonly [Pt, Pt, Pt, Pt, Bx] | null {
	const s0 = par ? s - hw : s + hw, s1 = par ? s + hw : s - hw, yT = yMid + hM * 0.5, yB = yMid - hM * 0.5;
	const p3 = (sv: number, y: number) => proj(m, par ? sv : mn, y, par ? mn : sv, w, h);
	const c0 = p3(s0, yT), c1 = p3(s1, yT), c2 = p3(s0, yB), c3 = p3(s1, yB);
	if (!c0 || !c1 || !c2 || !c3) return null;
	const f = (1 - tf) * 0.5;
	return [c0, c1, c2, c3, [min(c0[0], c2[0]), min(c0[1] + (c2[1] - c0[1]) * f, c1[1] + (c3[1] - c1[1]) * f), max(c1[0], c3[0]), max(c2[1] + (c0[1] - c2[1]) * f, c3[1] + (c1[1] - c3[1]) * f)]];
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
	const [det, lC, btnV, lS] = nav.children as unknown as [HTMLDetailsElement, HTMLAnchorElement, HTMLButtonElement, HTMLAnchorElement];
	const svgR = nav.lastElementChild as SVGSVGElement;
	const [sum, pnl] = det.children as unknown as [HTMLElement, HTMLElement];
	const [pR, pF, gK, ag, mG] = svgR.children as unknown as [SVGPathElement, SVGPathElement, SVGGElement, SVGPolygonElement, SVGGElement];
	const [pS, pT, pTa] = gK.children as unknown as [SVGPathElement, SVGPathElement, SVGPathElement];
	const [mL, mP] = mG.children as unknown as [SVGPathElement, SVGPolygonElement];
	const its = [...pnl.querySelectorAll<HTMLAnchorElement>('.wi')];
	const obrasIts = its.slice(0, 4);
	const idDe = (a: HTMLAnchorElement): AlvoNavbarId => (a.dataset.menuObra as IdObra | undefined) ?? 'porta';
	const pre = (id: AlvoNavbarId) => { if (id !== 'porta') window.__wrRotas?.prebuscarObra?.(id); };
	const stA = (a: HTMLAnchorElement, m: string, v: string, t: string) => { a.dataset.vis = v; a.dataset.modo = m; tr(a, t); };

	const sCol = mkSl(obrasIts), sW = obrasIts.map((a) => mkSl([a]));

	let bW = 0, bH = 0, wsT = 0, wsR = 150, ultFoco = '';
	let hdrObs: Bx[] = [];
	let homeMvp: Float32Array | null = null;
	let wallAnc: AncP[] | null = null;
	let prevModo: '' | 'parede' | 'coluna' | 'folha' = '';
	let colLock: '' | 'L' | 'R' = '';
	const dimsW: Partial<Record<AlvoNavbarId, readonly [number, number, number]>> = {};
	const dimsP: Partial<Record<AlvoNavbarId, number>> = {};
	let ab = false, hov: AlvoNavbarId | null = null, sn: SnapshotCameraQuarto | null = null;
	let folM: FolhaMovelApi | null = null, carM = false, medIt = false;
	const isMob = (w = bW, h = bH) => w < 600 || h <= 440;
	const re = () => { if (sn) upd(sn); };
	const rstAll = () => { rst(sCol); sW.forEach(rst); prevModo = ''; colLock = ''; };

	const loadM = () => {
		if (!folM && !carM) {
			carM = true;
			void import('./folha-movel').then(({ criarFolhaMovel }) => {
				folM = criarFolhaMovel(det, sum, pnl, btnV, lS, obrasIts, (f) => setAb(false, f), escolher);
				folM.sync(isMob(), ab);
				re();
			});
		}
	};

	const medirHdrObs = (): Bx[] =>
		[logoA, sum.firstElementChild ?? sum, lC].reduce<Bx[]>((out, el, i) => {
			const r = i ? trc(el) : gr(el), dx = i ? 4 : 6, dy = i ? 3 : 6;
			if (r.width > 1 && r.height > 1) out.push([r.left - dx, r.top - (i ? 3 : 4), r.right + dx, r.bottom + dy]);
			return out;
		}, []);

	const medir = () => {
		bW = innerWidth; bH = innerHeight; medIt = false; homeMvp = null; wallAnc = null;
		rstAll();
		const rs = gr(lS), rt = trc(lS);
		wsT = rs.height > 0 ? rs.top : bH - 60;
		wsR = rt.width > 1 ? rt.right : 150;
		if (isMob()) loadM();
		folM?.sync(isMob(), ab);
	};

	const syncAria = (p: string) => {
		const at = norm(p);
		for (const a of hdr.querySelectorAll<HTMLAnchorElement>('a[href]'))
			norm(a.getAttribute('href') || '') === at ? sa(a, 'aria-current', 'page') : a.removeAttribute('aria-current');
	};

	const visIts = () => (isMob() ? obrasIts : its.filter((a) => a.dataset.vis !== '0'));
	const setM = (v: boolean) => (mG.dataset.wrMiraAtiva = v ? '1' : '0');

	const medirItens = () => {
		if (medIt || isMob()) return;
		medIt = true;
		for (const a of its) {
			const id = idDe(a); pre(id);
			stA(a, 'parede', '1', 'none');
			if (a.offsetWidth > 20) {
				const bh = max(44, a.offsetHeight), lbl = a.children[1], th = lbl ? trc(lbl).height : 24;
				dimsW[id] = [a.offsetWidth, bh, cl(th / bh, 0.55, 1)];
			}
			stA(a, 'coluna', '1', 'none');
			if (a.offsetWidth > 20) dimsP[id] = a.offsetWidth;
		}
		wallAnc = null;
	};

	const setAb = (v: boolean, f = false) => {
		ab = v; nav.dataset.aberto = v ? '1' : '0'; det.open = v; sa(sum, 'aria-expanded', v);
		rstAll();
		const mob = isMob();
		if (v) {
			if (mob) {
				loadM();
				if (!sn) for (const a of obrasIts) a.dataset.ativa = a.getAttribute('aria-current') === 'page' ? '1' : '0';
			} else {
				medirItens(); hdrObs = medirHdrObs();
			}
		} else {
			if (hov) { hov = null; pg.a?.[3](null); } setM(false); if (f) fc(sum);
		}
		folM?.sync(mob, v);
		re();
	};

	const resolverParede = (
		m: ArrayLike<number>,
		w: number,
		h: number,
		px: number,
		pz: number,
		sala: readonly [number, number, number],
		alvos: readonly AlvoSala3D[],
		yBotLim: number,
	): AncP[] => {
		const [mn, mx, xJ] = sala, pad = cl(rd(w * 0.015), 8, 24);
		const archSegs = segs3(m, w, h, archPts(sala, alvos));
		const sh = [0, 1].map((p) => {
			const s0 = mx - PEN_SOL, d = p ? 0.724 : 0.894;
			return [proj(m, p ? s0 : mn, Y_T, p ? mn : s0, w, h), proj(m, p ? s0 - d : mn, Y_P, p ? mn : s0 - d, w, h)] as const;
		});
		const inSun = (par: 0 | 1, x: number, y: number) => {
			const [a, b] = sh[par];
			if (!a || !b || abs(b[1] - a[1]) < 1) return true;
			const xe = a[0] + (b[0] - a[0]) * ((y - a[1]) / (b[1] - a[1]));
			return par ? x <= xe : x >= xe;
		};
		const vitBxs: Bx[] = [];
		for (const a of alvos) {
			if (a[0] === 'porta') continue;
			const bx = projAlvoBox(m, a, w, h);
			if (bx) vitBxs.push([bx[0] - 6, bx[1] - 6, bx[2] + 6, bx[3] + 6]);
		}
		const base = obrasIts.map((a, i) => {
			const id = idDe(a), al = alvos.find((x) => x[0] === id);
			const [hp, hs] = al ? hitWall(px, pz, al[1] - px, al[3] - pz, mn, mx) : ([-1, (mn + mx) * 0.5] as const);
			const par: 0 | 1 = hp === 1 ? 1 : 0, sRaw = hp < 0 ? (mn + mx) * 0.5 : hs;
			return [i, id, par, sRaw, par && sRaw >= xJ ? xJ + JAN_MEIA : mn + MARG_Q, par && sRaw < xJ ? xJ - JAN_MEIA : mx - MARG_Q, dimsW[id] ?? ([150, 44, 0.6] as const)] as const;
		});

		type Cand = readonly [number, AlvoNavbarId, number, number, Bx, number];
		for (const fl of [3, 2, 0]) {
			for (let si = 0; si < 5; si++) {
				const hM = 0.1 - si * 0.005;
				for (let yMid = 0.3; yMid >= 0.189; yMid -= 0.022) {
					const res: AncP[] = [];
					let okAll = true;
					for (const par of [0, 1] as const) {
						const grp = base.filter((b) => b[2] === par);
						const cands = grp.map(([idx, id, , sRaw, sLo, sHi, dim]) => {
							const hw = hM * 0.5 * (dim[0] / max(24, dim[1])), lo = sLo + hw, hi = sHi - hw, arr: Cand[] = [];
							for (let s = lo; s <= hi + 1e-4; s += 0.02) {
								const sv = cl(s, lo, hi), q = quadParede(m, mn, par, sv, hw, yMid, hM, w, h, dim[2]);
								if (!q) continue;
								const bx = q[4], [x0, y0, x1, y1] = bx;
								if (x1 - x0 < 41 || y1 - y0 < 17 || x0 < pad || x1 > w - pad || y0 < 6 || y1 > yBotLim) continue;
								if (hdrObs.some((o) => hitB(bx, o)) || vitBxs.some((o) => hitB(bx, o))) continue;
								if (archSegs.some((sg) => clip2(sg[0], sg[1], x0 - 3, y0 - 3, x1 + 3, y1 + 3))) continue;
								const sx = par ? x1 + 3 : x0 - 3;
								if ((fl & 2) && (!inSun(par, sx, y1 + 3) || !inSun(par, sx, y0))) continue;
								arr.push([idx, id, sv, hw, bx, abs(sv - sRaw)]);
							}
							return arr;
						});
						if (cands.some((a) => !a.length)) { okAll = false; break; }
						let best: Cand[] | null = null, bestC = 1e9;
						if (grp.length < 2) {
							for (const a of cands[0]) if (a[5] < bestC) { bestC = a[5]; best = [a]; }
						} else {
							const ord = grp[0][3] > grp[1][3];
							for (const a of cands[0]) for (const b of cands[1]) {
								if ((fl & 1) && (a[2] > b[2]) !== ord) continue;
								if (hitB([a[4][0] - 8, a[4][1] - 6, a[4][2] + 8, a[4][3] + 6], b[4])) continue;
								if (a[5] + b[5] < bestC) { bestC = a[5] + b[5]; best = [a, b]; }
							}
						}
						if (!best) { okAll = false; break; }
						for (const c of best) res[c[0]] = [c[1], par, c[2], c[3], yMid, hM];
					}
					if (okAll) return res;
				}
			}
		}
		return base.map(([, id, par, sRaw, sLo, sHi]) => [id, par, cl(sRaw, sLo + 0.08, sHi - 0.08), 0.08, 0.25, 0.08] as AncP);
	};

	const upd = (s: SnapshotCameraQuarto) => {
		sn = s;
		const [ativa, w, h, ehOb, obAt, obEnq, pAp, emV, yaw, px, pz, ax, az, mvp, sala, alvos] = s;
		const noQ = ativa && root.classList.contains('quarto-ativo') && norm(location.pathname) === '/';
		const mob = isMob(w, h), vVis = noQ && ehOb, vv = vVis ? '1' : '0';
		if (btnV.dataset.visivel !== vv && (vVis || root.dataset.wrPassagem !== '1')) { btnV.dataset.visivel = nav.dataset.obra = hdr.dataset.obra = vv; btnV.tabIndex = vVis ? 0 : -1; sa(btnV, 'aria-hidden', !vVis); }
		const atId: AlvoNavbarId | null = vVis ? (pAp ? 'porta' : obAt) : null;
		if (mob) loadM();
		folM?.sync(mob, ab);

		if (!noQ) {
			svgR.dataset.vis = '0'; rstAll();
			for (const a of its) { a.dataset.ativa = a.getAttribute('aria-current') === 'page' ? '1' : '0'; stA(a, 'lista', '1', ''); }
			return setM(false);
		}
		if (ab) for (const a of its) a.dataset.ativa = a.getAttribute('aria-current') === 'page' || atId === idDe(a) ? '1' : '0';
		if (mob) {
			nav.dataset.modo = prevModo = 'folha';
			svgR.dataset.vis = '0';
			for (const a of obrasIts) stA(a, 'folha', '1', '');
			return setM(false);
		}

		if (!ehOb && !emV && abs(yaw) < 0.5 && !homeMvp) homeMvp = Float32Array.from(mvp);

		const [mn, mx] = sala;
		const p3 = (par: 0 | 1, sv: number, y = Y_T) => proj(mvp, par ? sv : mn, y, par ? mn : sv, w, h);
		const sE = clip3(mvp, mn, Y_T, mx, mn, Y_T, mn, w, h);
		const sD = clip3(mvp, mn, Y_T, mn, mx, Y_T, mn, w, h);
		const inB = (p: Pt | null) => Boolean(p && p[0] >= 8 && p[0] <= w - 8 && p[1] >= 2 && p[1] <= h - 8);
		const lS2 = (sg: Sg | null) => (sg ? Math.hypot(sg[1][0] - sg[0][0], sg[1][1] - sg[0][1]) : 0);
		const paredeDe = (a: AlvoSala3D): readonly [0 | 1, number] => {
			const par: 0 | 1 = a[3] - mn < a[1] - mn ? 1 : 0;
			return [par, cl(par ? a[1] : a[3], mn, mx)];
		};

		if (lS2(sE) < 24 && lS2(sD) < 24) { svgR.dataset.vis = '0'; sd(pF, ''); sd(pR, ''); }
		else {
			svgR.dataset.vis = '1';
			const dAll = (sE ? fmt(sE) : '') + (sD ? fmt(sD) : '');
			sd(pF, dAll);
			const alvoR = !emV && (hov ?? atId) ? alvos.find((x) => x[0] === (hov ?? atId)) : null;
			const [aP, aS] = alvoR ? paredeDe(alvoR) : hitWall(px, pz, ax - px, az - pz, mn, mx);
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
				for (const al of alvos) { const [par, sv] = paredeDe(al); const d = tk(par, sv, 0.472); if (atId === al[0] || hov === al[0]) da += d; else dt += d; }
			}
			sd(pS, ds); sd(pT, dt); sd(pTa, da);
		}

		if (!ab) return setM(false);
		if (its[4]) stA(its[4], ehOb ? 'coluna' : 'parede', '0', '');

		const rs = gr(lS), yBotLim = (rs.height > 0 ? rs.top : wsT || h - 60) - 12;
		const drawM = (ox: number, oy: number, vx: number, vy: number) => { sd(mL, fmt([[ox, oy], [vx, vy]])); mv(mP, vx, vy); setM(true); };

		// ================================================================
		// MODO 1: VISÃO GERAL (HOME) -> NOMES DAS OBRAS NA PAREDE 3D
		// ================================================================
		if (!ehOb) {
			if (prevModo === 'coluna') { rst(sCol); colLock = ''; sW.forEach(rst); }
			nav.dataset.modo = prevModo = 'parede';
			if (emV) {
				for (let i = 0; i < obrasIts.length; i++) go(sW[i], 'h', () => stA(obrasIts[i], 'parede', '0', ''), true);
				return setM(false);
			}
			if (!wallAnc) {
				hdrObs = medirHdrObs();
				wallAnc = resolverParede(homeMvp ?? mvp, w, h, px, pz, sala, alvos, yBotLim);
			}

			let mVis = false;
			for (let i = 0; i < obrasIts.length; i++) {
				const a = obrasIts[i], anc = wallAnc[i];
				if (!anc) continue;
				const [id, par, sv, hw, yMid, hM] = anc;
				const [bw, bh, tf] = dimsW[id] ?? [150, 44, 0.6];
				const q = quadParede(mvp, mn, par, sv, hw, yMid, hM, w, h, tf);
				let m3: string | null = null;
				if (q) {
					const [c0, c1, c2, c3, bx] = q, [x0, y0, x1, y1] = bx;
					if (x1 - x0 >= 36 && y1 - y0 >= 16 && x0 >= 6 && x1 <= w - 6 && y0 >= 4 && y1 <= yBotLim && !hdrObs.some((o) => hitB(bx, o))) {
						m3 = hom(bw, bh, c0, c1, c2, c3);
					}
				}
				if (m3 && q) {
					const mat = m3;
					go(sW[i], 'w', () => {
						a.dataset.alturaMundo = hM.toFixed(3);
						a.dataset.yMundo = yMid.toFixed(3);
						stA(a, 'parede', '1', mat);
					}, sW[i][1] === 'h');
					if (hov === id) {
						const v = alvos.find((x) => x[0] === id), vp = v ? proj(mvp, v[1], v[4], v[3], w, h) : null;
						const ox = (q[2][0] + q[3][0]) * 0.5, oy = (q[2][1] + q[3][1]) * 0.5 + 2;
						if (vp && abs(vp[1] - oy) > 16) { drawM(ox, oy, vp[0], vp[1] - 6); mVis = true; }
					}
				} else {
					go(sW[i], 'h', () => stA(a, 'parede', '0', ''), true);
				}
			}
			if (!mVis) setM(false);
			return;
		}

		// ================================================================
		// MODO 2: DENTRO DE UMA OBRA -> LISTA EM 2 COLUNAS FIXAS NO PISO
		// ================================================================
		if (prevModo === 'parede') { sW.forEach(rst); rst(sCol); colLock = ''; }
		nav.dataset.modo = prevModo = 'coluna';

		const stepY = 20, colW = max(...obrasIts.map((a) => dimsP[idDe(a)] ?? 156)), colH = 3 * stepY + 44;
		const colY = rd(h - 3 * stepY - 38);
		const rtS = trc(lS), xL = Math.ceil(rtS.width > 1 ? rtS.right : wsR) + 3;
		const padR = cl(rd(w * 0.014), 10, 32), xR = rd(max(xL + 40, w - padR - colW));
		const aplicarCol = (side: string) => {
			const cx = side === 'R' ? xR : xL;
			for (let i = 0; i < obrasIts.length; i++) stA(obrasIts[i], 'coluna', '1', `translate3d(${cx}px,${colY + i * stepY}px,0)`);
		};

		// Durante o voo (emViagem): congela o lado da partida e decide uma única vez na chegada
		if (emV) {
			if (colLock) aplicarCol(colLock);
			else for (const a of obrasIts) stA(a, 'coluna', '0', '');
			return setM(false);
		}

		const xs = [xL, xR] as const;
		const rects: readonly [Bx, Bx] = [[xL, colY, xL + colW, colY + colH], [xR, colY, xR + colW, colY + colH]];
		const pen = [0, 0];
		const arestas = segs3(mvp, w, h, archPts(sala, alvos, true));
		for (const a of alvos) {
			if (a[0] === 'porta') continue;
			const bx = projAlvoBox(mvp, a, w, h), ehF = a[0] === (atId ?? obEnq);
			if (bx) for (let k = 0; k < 2; k++) pen[k] += interA(rects[k], bx) * (ehF ? 1e4 : 20);
		}
		for (let k = 0; k < 2; k++) {
			const rc = rects[k];
			for (const sg of arestas) if (clip2(sg[0], sg[1], rc[0], rc[1], rc[2], rc[3])) pen[k] += 50;
			for (let i = 0; i < obrasIts.length; i++) {
				const bw = dimsP[idDe(obrasIts[i])] ?? colW, x0 = xs[k] + 2, y0 = colY + i * stepY + 13;
				for (const sg of arestas) if (clip2(sg[0], sg[1], x0, y0, x0 + bw - 4, y0 + 18)) { pen[k] += 500; break; }
			}
		}
		const focoK = `1:${atId ?? ''}`, mudouFoco = focoK !== ultFoco;
		ultFoco = focoK;
		const curSide = sCol[1];
		let des: 'L' | 'R' = pen[1] <= pen[0] ? 'R' : 'L';
		if (!mudouFoco && ((curSide === 'L' && pen[0] <= pen[1] + HYST_PX) || (curSide === 'R' && pen[1] <= pen[0] + HYST_PX))) des = curSide;
		colLock = des;
		const urg = mudouFoco || (curSide === 'L' ? pen[0] > 0 && !pen[1] : curSide === 'R' && pen[1] > 0 && !pen[0]);
		go(sCol, des, () => aplicarCol(des), urg);

		let mVis = false;
		if (hov) {
			const hi = obrasIts.findIndex((a) => idDe(a) === hov);
			if (hi >= 0) {
				const v = alvos.find((a) => a[0] === hov), vp = v ? proj(mvp, v[1], v[2], v[3], w, h) : null;
				const ox = (sCol[1] || des) === 'R' ? xR - 4 : xL + (dimsP[hov] ?? 120) + 4, oy = colY + hi * stepY + 22;
				if (vp && Math.hypot(vp[0] - ox, vp[1] - oy) > 16) { drawM(ox, oy, vp[0], vp[1]); mVis = true; }
			}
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

	on(sum, 'click', (e) => { e.preventDefault(); setAb(!ab); if (ab && !(e as MouseEvent).detail) fc(visIts().find((a) => a.dataset.ativa === '1') ?? visIts()[0]); });
	on(det, 'keydown', (ev) => {
		const ds = ev.target === sum;
		if (!ds && !ab) return;
		const e = ev as KeyboardEvent, ki = ['Down', 'Right', 'Up', 'Left', 'Home', 'End'].indexOf(e.key.replace('Arrow', ''));
		if (ki < 0 || (ds && ki > 3)) return;
		e.preventDefault(); e.stopPropagation(); if (ds) setAb(true);
		const vIts = visIts(), n = vIts.length, i = ds ? -1 : vIts.indexOf(document.activeElement as HTMLAnchorElement);
		if (n) fc(vIts[ki < 2 ? (ds ? 0 : (i + 1) % n) : ki < 4 ? (ds ? n - 1 : (i + n - 1) % n) : ki === 4 ? 0 : n - 1]);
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
		escolher(id, a.getAttribute('href') ?? '', e, id === 'porta' && (bW < 600 || bH <= 440));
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
