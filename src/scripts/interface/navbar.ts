import type { IdObra } from '../quarto/vitrines/medidas';
import type { AlvoNavbarId, AlvoSala3D, PonteQuartoGlobal, SnapshotCameraQuarto } from './ponte-quarto';
import type { ReguaMovelApi } from './regua-movel';

type Pt = readonly [number, number];
type Sg = readonly [Pt, Pt];
type Bx = readonly [number, number, number, number];
type Sl = [HTMLElement[], string, 0 | 1 | 2, number, string, (() => void) | null, number];

const { abs, min, max, round: rd } = Math;
const Y_T = 0.5, Y_P = -0.5, DIA = '0,-4.5 4,0 0,4.5 -4,0', HYST_PX = 48;
const ORDEM_ALVOS: readonly AlvoNavbarId[] = ['pde', 'porta', 'setac2', 'tracefarm', 'clipes'];
let init = false;

const norm = (p: string) => (p || '/').replace(/\/(index\.html)?$/, '/');
const cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const f1 = (n: number) => n.toFixed(1);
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
const interA = (a: Bx, b: Bx) => max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]));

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

function projAlvoBox(m: ArrayLike<number>, a: AlvoSala3D, w: number, h: number): Bx | null {
	const [, cx, , cz, topoY] = a;
	const r = (topoY - Y_P) * 0.34;
	let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, n = 0;
	const add = (p: Pt) => { n++; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; };
	for (const dx of [-r, r]) for (const dz of [-r, r]) {
		const sg = clip3(m, cx + dx, Y_P, cz + dz, cx + dx, topoY, cz + dz, w, h);
		if (sg) { add(sg[0]); add(sg[1]); }
	}
	return n >= 2 ? [x0, y0, x1, y1] : null;
}

function uniaoLarg(ivs: readonly (readonly [number, number])[]): number {
	if (!ivs.length) return 0;
	const ord = [...ivs].sort((a, b) => a[0] - b[0]);
	let tot = 0, [l, r] = ord[0];
	for (let i = 1; i < ord.length; i++) {
		if (ord[i][0] <= r) r = max(r, ord[i][1]);
		else { tot += r - l; [l, r] = ord[i]; }
	}
	return tot + (r - l);
}

function rst(s: Sl) {
	clearTimeout(s[3]); s[3] = s[2] = s[6] = 0; s[1] = s[4] = ''; s[5] = null;
	for (const e of s[0]) { e.style.opacity = ''; e.dataset.wrDissolve = '0'; }
}

function go(s: Sl, k: string, fn: () => void, urg: boolean) {
	if (!s[1]) { s[1] = k; return fn(); }
	if (s[2] === 1) { s[4] = k; s[5] = fn; return; }
	if (k === s[1]) { s[6] = 0; return fn(); }
	if (!urg && (s[2] === 2 || ++s[6] < 4)) return;
	s[6] = 0; s[4] = k; s[5] = fn; clearTimeout(s[3]);
	s[2] = 1;
	for (const e of s[0]) { e.dataset.wrDissolve = '1'; e.style.opacity = '0'; }
	s[3] = setTimeout(() => {
		s[1] = s[4]; s[5]?.(); s[5] = null; s[2] = 2;
		for (const e of s[0]) e.style.opacity = '';
		s[3] = setTimeout(() => {
			s[3] = s[2] = 0;
			for (const e of s[0]) e.dataset.wrDissolve = '0';
		}, 115);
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

	const [det, lC, btnV, lS] = nav.children as unknown as [HTMLDetailsElement, HTMLAnchorElement, HTMLButtonElement, HTMLAnchorElement];
	const svgR = nav.lastElementChild as SVGSVGElement;
	const [sum, pnl] = det.children as unknown as [HTMLElement, HTMLElement];
	const [pR, pF, gK, ag, mG] = svgR.children as unknown as [SVGPathElement, SVGPathElement, SVGGElement, SVGPolygonElement, SVGGElement];
	const [pS, pT, pTa] = gK.children as unknown as [SVGPathElement, SVGPathElement, SVGPathElement];
	const [mL, mP] = mG.children as unknown as [SVGPathElement, SVGPolygonElement];
	const its = [...pnl.querySelectorAll<HTMLAnchorElement>('.wi')];
	const obrasIts = its.slice(0, 4);
	const idDe = (a: HTMLAnchorElement): AlvoNavbarId => (a.dataset.menuObra as IdObra | undefined) ?? 'porta';
	const byId = (id: AlvoNavbarId) => its.find((a) => idDe(a) === id)!;
	const pre = (id: AlvoNavbarId) => { if (id !== 'porta') window.__wrRotas?.prebuscarObra?.(id); };
	const stA = (a: HTMLAnchorElement, m: string, v: string, t: string) => { a.dataset.vis = v; a.dataset.modo = m; tr(a, t); };

	const sCol: Sl = [obrasIts, '', 0, 0, '', null, 0];
	const sSim: Sl = [[lS], '', 0, 0, '', null, 0];

	let bW = 0, bH = 0, hdrB = 64, wsT = 0, rowH = 44, ultFoco = '';
	const dimsP: Partial<Record<AlvoNavbarId, number>> = {};
	let ab = false, hov: AlvoNavbarId | null = null, sn: SnapshotCameraQuarto | null = null;
	let regM: ReguaMovelApi | null = null, carM = false, medIt = false;
	const isMob = (w = bW) => w < 600;
	const re = () => { if (sn) upd(sn); };

	const loadM = () => {
		if (!regM && !carM) {
			carM = true;
			void import('./regua-movel').then(({ criarReguaMovel }) => { regM = criarReguaMovel(nav, pg, ORDEM_ALVOS, byId, escolher); medir(); re(); });
		}
	};

	const medir = () => {
		bW = innerWidth; bH = innerHeight; medIt = false;
		rst(sCol); rst(sSim);
		hdrB = gr(hdr).bottom || 64;
		if (!isMob()) tr(lS, '');
		const rs = gr(lS);
		wsT = rs.height > 0 ? rs.top : bH - 60;
		if (isMob()) loadM();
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
				rowH = 44;
				for (const a of its) {
					const id = idDe(a); pre(id);
					stA(a, isMob() ? 'piso' : 'coluna', '1', 'none');
					if (a.offsetWidth > 20) dimsP[id] = a.offsetWidth;
					if (a.offsetHeight > rowH) rowH = a.offsetHeight;
				}
			}
			rst(sCol);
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
		const mob = isMob(w), vVis = noQ && ehOb, vv = vVis ? '1' : '0';
		if (btnV.dataset.visivel !== vv) { btnV.dataset.visivel = nav.dataset.obra = vv; btnV.tabIndex = vVis ? 0 : -1; sa(btnV, 'aria-hidden', !vVis); }
		const atId: AlvoNavbarId | null = vVis ? (pAp ? 'porta' : obAt) : null;
		if (mob) loadM();
		regM?.sync(noQ && mob && !ab && !ehOb, obEnq, yaw, noQ && mob && ab, vVis, noQ && mob && pAp && !emV && !ab, pAp, w, h, its, dimsP, (k, t) => go(sSim, k, () => tr(lS, t), true));

		if (!noQ) {
			svgR.dataset.vis = '0'; rst(sCol); rst(sSim); tr(lS, '');
			for (const a of its) stA(a, 'lista', '1', '');
			return setM(false);
		}
		if (ab) for (const a of its) a.dataset.ativa = a.getAttribute('aria-current') === 'page' || atId === idDe(a) ? '1' : '0';
		if (mob) { nav.dataset.modo = 'piso'; svgR.dataset.vis = '0'; return setM(false); }

		if (lS.style.transform) { rst(sSim); tr(lS, ''); }

		const [mn, mx] = sala;
		const p3 = (par: 0 | 1, sv: number, y = Y_T) => proj(mvp, par ? sv : mn, y, par ? mn : sv, w, h);
		const sE = clip3(mvp, mn, Y_T, mx, mn, Y_T, mn, w, h);
		const sD = clip3(mvp, mn, Y_T, mn, mx, Y_T, mn, w, h);
		const inB = (p: Pt | null) => Boolean(p && p[0] >= 8 && p[0] <= w - 8 && p[1] >= 2 && p[1] <= h - 8);
		const lS2 = (sg: Sg | null) => (sg ? abs(sg[1][0] - sg[0][0]) + abs(sg[1][1] - sg[0][1]) : 0);
		const paredeDe = (a: AlvoSala3D): readonly [0 | 1, number] => {
			const par: 0 | 1 = a[3] - mn < a[1] - mn ? 1 : 0;
			return [par, cl(par ? a[1] : a[3], mn, mx)];
		};

		if (lS2(sE) < 24 && lS2(sD) < 24) { svgR.dataset.vis = '0'; sd(pF, ''); sd(pR, ''); }
		else {
			svgR.dataset.vis = '1';
			const dAll = (sE ? fmt(sE) : '') + (sD ? fmt(sD) : '');
			sd(pF, dAll);
			let aP: 0 | 1 | -1 = -1, aS = mn;
			const alvoR = !emV && (hov ?? atId) ? alvos.find((x) => x[0] === (hov ?? atId)) : null;
			if (alvoR) { [aP, aS] = paredeDe(alvoR); }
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
				for (const al of alvos) { const [par, sv] = paredeDe(al); const d = tk(par, sv, 0.472); if (atId === al[0] || hov === al[0]) da += d; else dt += d; }
			}
			sd(pS, ds); sd(pT, dt); sd(pTa, da);
		}

		if (!ab) return setM(false);

		nav.dataset.modo = 'coluna';
		if (its[4]) stA(its[4], 'coluna', '0', '');

		const padX = cl(rd(w * 0.025), 24, 48);
		const colW = max(...obrasIts.map((a) => dimsP[idDe(a)] ?? 160));
		const colH = obrasIts.length * rowH;
		const rs = gr(lS);
		const yMin = hdrB + 12, yMax = (rs.height > 0 ? rs.top : wsT || h - 60) - 12;
		const colY = rd(cl((yMin + yMax - colH) * 0.5, yMin, max(yMin, yMax - colH)));
		const xL = padX, xR = rd(max(padX, w - padX - colW));
		const rectL: Bx = [xL, colY, xL + colW, colY + colH];
		const rectR: Bx = [xR, colY, xR + colW, colY + colH];

		let foco: AlvoSala3D | null = alvos.find((a) => a[0] === (atId ?? obEnq)) ?? null;
		if (!foco) {
			let bestD = 1e9;
			for (const a of alvos) {
				const p = proj(mvp, a[1], a[2], a[3], w, h);
				if (!p) continue;
				const d = abs(p[0] - w * 0.5);
				if (d < bestD) { bestD = d; foco = a; }
			}
		}
		const fb = foco ? projAlvoBox(mvp, foco, w, h) : null;
		const limL = fb ? cl(fb[0], padX, w - padX) : w * 0.5;
		const limR = fb ? cl(fb[2], padX, w - padX) : w * 0.5;

		let ovL = 0, ovR = 0;
		const obsL: [number, number][] = [], obsR: [number, number][] = [];
		for (const a of alvos) {
			const bx = projAlvoBox(mvp, a, w, h);
			if (!bx) continue;
			ovL += interA(rectL, bx);
			ovR += interA(rectR, bx);
			if (foco && a[0] === foco[0]) continue;
			if (bx[3] > colY && bx[1] < colY + colH) {
				const xl0 = max(padX, bx[0] - 12), xl1 = min(limL, bx[2] + 12);
				if (xl1 > xl0) obsL.push([xl0, xl1]);
				const xr0 = max(limR, bx[0] - 12), xr1 = min(w - padX, bx[2] + 12);
				if (xr1 > xr0) obsR.push([xr0, xr1]);
			}
		}
		const freeL = max(0, limL - padX - uniaoLarg(obsL));
		const freeR = max(0, w - padX - limR - uniaoLarg(obsR));

		const arestas: (Sg | null)[] = [
			sE, sD,
			clip3(mvp, mn, Y_P, mn, mn, Y_T, mn, w, h),
			clip3(mvp, mn, Y_P, mx, mn, Y_T, mx, w, h),
			clip3(mvp, mx, Y_P, mn, mx, Y_T, mn, w, h),
			clip3(mvp, mx, Y_P, mn, mx, Y_T, mx, w, h),
			clip3(mvp, mx, Y_T, mn, mx, Y_P, mx, w, h),
			clip3(mvp, mn, Y_P, mx, mx, Y_T, mx, w, h),
			clip3(mvp, mn, Y_T, mx, mx, Y_P, mx, w, h),
		];
		let crL = 0, crR = 0;
		for (const sg of arestas) {
			if (!sg) continue;
			if (clip2(sg[0], sg[1], rectL[0] - 4, rectL[1] - 2, rectL[2] + 4, rectL[3] + 2)) crL++;
			if (clip2(sg[0], sg[1], rectR[0] - 4, rectR[1] - 2, rectR[2] + 4, rectR[3] + 2)) crR++;
		}

		const scoreL = freeL - (ovL / max(1, colH)) * 4 - crL * 80;
		const scoreR = freeR - (ovR / max(1, colH)) * 4 - crR * 80;
		const focoK = `${ehOb ? 1 : 0}:${atId ?? ''}`, mudouFoco = focoK !== ultFoco;
		ultFoco = focoK;
		const curSide = sCol[1];
		let des: 'L' | 'R' = scoreR > scoreL ? 'R' : 'L';
		if (!mudouFoco) {
			if (curSide === 'L' && scoreR <= scoreL + HYST_PX) des = 'L';
			else if (curSide === 'R' && scoreL <= scoreR + HYST_PX) des = 'R';
		}

		const aplicarCol = (side: string) => {
			const cx = side === 'R' ? xR : xL;
			for (let i = 0; i < obrasIts.length; i++) stA(obrasIts[i], 'coluna', '1', t3(cx, colY + i * rowH));
		};
		const urg = mudouFoco || (curSide === 'L' ? ovL > 0 && ovR === 0 : curSide === 'R' ? ovR > 0 && ovL === 0 : false);
		go(sCol, des, () => aplicarCol(des), urg);

		let mVis = false;
		if (hov) {
			const hi = obrasIts.findIndex((a) => idDe(a) === hov);
			if (hi >= 0) {
				const v = alvos.find((a) => a[0] === hov), vp = v ? proj(mvp, v[1], v[2], v[3], w, h) : null;
				const bw = dimsP[hov] ?? 120, side = sCol[1] || des;
				const ox = side === 'R' ? xR - 4 : xL + bw + 4, oy = colY + hi * rowH + rowH * 0.5;
				if (vp && Math.hypot(vp[0] - ox, vp[1] - oy) > 16) {
					sd(mL, fmt([[ox, oy], [vp[0], vp[1]]])); mv(mP, vp[0], vp[1]); setM(true); mVis = true;
				}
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
