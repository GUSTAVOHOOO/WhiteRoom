import type { IdObra } from '../quarto/vitrines/medidas';
import {
	agendarAlvoAposVolta,
	assinarCameraQuarto,
	obterPonteQuarto,
	type AlvoNavbarId,
	type SnapshotCameraQuarto,
} from './ponte-quarto';

export type GanchoMenuObras = (idObra: IdObra, url: string) => boolean | void;

interface Pt2 {
	x: number;
	y: number;
}

interface SpecParede {
	readonly id: AlvoNavbarId;
	readonly parede: 'esq' | 'dir';
	readonly s: number;
	readonly yawMob: number;
}

// Todos os nomes ficam na MESMA cota Y (0,395) e MESMA altura física (0,068 u) na parede,
// acima da janela (0,325) e da porta (0,175) e abaixo da quina do teto (0,500), no azimute real de cada peça.
const Y_TETO = 0.5;
const Y_LETREIRO = 0.395;
const H_MUNDO = 0.068;

const SPECS_PAREDE: readonly SpecParede[] = [
	{ id: 'pde', parede: 'esq', s: -0.09, yawMob: 32 },
	{ id: 'porta', parede: 'esq', s: -0.5126, yawMob: 18 },
	{ id: 'setac2', parede: 'esq', s: -0.96, yawMob: 8 },
	{ id: 'tracefarm', parede: 'dir', s: -0.97, yawMob: -7 },
	{ id: 'clipes', parede: 'dir', s: -0.22, yawMob: -24 },
];
const MAPA_SPEC = new Map<AlvoNavbarId, SpecParede>(SPECS_PAREDE.map((s) => [s.id, s]));
const MOB_STEP = 54;
const NS = 'http://www.w3.org/2000/svg';

let navbarIniciada = false;

function normPath(p: string): string {
	if (!p || p === '/' || p === '/index.html') return '/';
	const s = p.replace(/\/+/g, '/');
	return s.endsWith('/') ? s : `${s}/`;
}

function clamp(v: number, lo: number, hi: number): number {
	return v < lo ? lo : v > hi ? hi : v;
}

function projMvp(m: ArrayLike<number>, x: number, y: number, z: number, w: number, h: number): { x: number; y: number; cw: number } | null {
	const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
	const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
	const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
	if (cw <= 0.025) return null;
	return { x: ((cx / cw) * 0.5 + 0.5) * w, y: (0.5 - (cy / cw) * 0.5) * h, cw };
}

function clipSeg3D(
	m: ArrayLike<number>,
	ax: number, ay: number, az: number,
	bx: number, by: number, bz: number,
	w: number, h: number,
): readonly [Pt2, Pt2] | null {
	const cwa = m[3] * ax + m[7] * ay + m[11] * az + m[15];
	const cwb = m[3] * bx + m[7] * by + m[11] * bz + m[15];
	const near = 0.03;
	if (cwa <= near && cwb <= near) return null;
	let x0 = ax, y0 = ay, z0 = az, x1 = bx, y1 = by, z1 = bz;
	if (cwa <= near) {
		const t = (near - cwa) / (cwb - cwa);
		x0 += (x1 - x0) * t; y0 += (y1 - y0) * t; z0 += (z1 - z0) * t;
	} else if (cwb <= near) {
		const t = (near - cwb) / (cwa - cwb);
		x1 += (x0 - x1) * t; y1 += (y0 - y1) * t; z1 += (z0 - z1) * t;
	}
	const p0 = projMvp(m, x0, y0, z0, w, h);
	const p1 = projMvp(m, x1, y1, z1, w, h);
	if (!p0 || !p1) return null;
	let t0 = 0, t1 = 1;
	const dx = p1.x - p0.x, dy = p1.y - p0.y;
	const c = (p: number, q: number): boolean => {
		if (Math.abs(p) < 1e-9) return q >= 0;
		const r = q / p;
		if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
		else { if (r < t0) return false; if (r < t1) t1 = r; }
		return true;
	};
	if (!c(-dx, p0.x) || !c(dx, w - p0.x) || !c(-dy, p0.y) || !c(dy, h - p0.y)) return null;
	return [{ x: p0.x + t0 * dx, y: p0.y + t0 * dy }, { x: p0.x + t1 * dx, y: p0.y + t1 * dy }];
}

function segCruzaCaixa(a: Pt2, b: Pt2, l: number, t: number, r: number, bt: number): boolean {
	let t0 = 0, t1 = 1;
	const dx = b.x - a.x, dy = b.y - a.y;
	const c = (p: number, q: number): boolean => {
		if (Math.abs(p) < 1e-9) return q >= 0;
		const u = q / p;
		if (p < 0) { if (u > t1) return false; if (u > t0) t0 = u; }
		else { if (u < t0) return false; if (u < t1) t1 = u; }
		return true;
	};
	return c(-dx, a.x - l) && c(dx, r - a.x) && c(-dy, a.y - t) && c(dy, bt - a.y);
}

function homografia(w: number, h: number, p0: Pt2, p1: Pt2, p2: Pt2, p3: Pt2): string | null {
	const dx1 = p1.x - p3.x, dx2 = p2.x - p3.x, sx = p0.x - p1.x + p3.x - p2.x;
	const dy1 = p1.y - p3.y, dy2 = p2.y - p3.y, sy = p0.y - p1.y + p3.y - p2.y;
	const det = dx1 * dy2 - dx2 * dy1;
	if (Math.abs(det) < 1e-5) return null;
	const g0 = (sx * dy2 - dx2 * sy) / det;
	const h0 = (dx1 * sy - sx * dy1) / det;
	const a = (p1.x - p0.x + g0 * p1.x) / w;
	const b = (p2.x - p0.x + h0 * p2.x) / h;
	const d = (p1.y - p0.y + g0 * p1.y) / w;
	const e = (p2.y - p0.y + h0 * p2.y) / h;
	return `matrix3d(${a.toFixed(6)},${d.toFixed(6)},0,${(g0 / w).toFixed(7)},${b.toFixed(6)},${e.toFixed(6)},0,${(h0 / h).toFixed(7)},0,0,1,0,${p0.x.toFixed(2)},${p0.y.toFixed(2)},0,1)`;
}

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
	const el = document.createElementNS(NS, tag);
	for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
	return el;
}

export function iniciarNavbar(): void {
	if (navbarIniciada) return;
	navbarIniciada = true;

	const root = document.documentElement;
	root.classList.add('wr-js');

	const header = document.querySelector<HTMLElement>('header');
	const nav = header?.querySelector<HTMLElement>('[data-wr-nav]');
	if (!header || !nav) return;

	const logoA = header.querySelector<HTMLAnchorElement>(':scope > div > a');
	const details = nav.querySelector<HTMLDetailsElement>('[data-menu-obras]');
	const summary = nav.querySelector<HTMLElement>('[data-wr-gatilho]');
	const painel = nav.querySelector<HTMLElement>('[data-wr-painel]');
	const linkContato = nav.querySelector<HTMLAnchorElement>('[data-wr-contato]');
	const btnVoltar = nav.querySelector<HTMLButtonElement>('[data-wr-voltar]');
	const reguaSvg = nav.querySelector<SVGSVGElement>('[data-wr-regua-svg]');
	const pathRep = nav.querySelector<SVGPathElement>('[data-wr-regua-repouso]');
	const pathFull = nav.querySelector<SVGPathElement>('[data-wr-regua-cheia]');
	const ticksG = nav.querySelector<SVGGElement>('[data-wr-ticks]');
	const agulha = nav.querySelector<SVGPolygonElement>('[data-wr-agulha]');
	const miraG = nav.querySelector<SVGGElement>('[data-wr-mira]');
	const miraLinha = nav.querySelector<SVGLineElement>('[data-wr-mira-linha]');
	const miraPonto = nav.querySelector<SVGPolygonElement>('[data-wr-mira-ponto]');
	const mobDock = nav.querySelector<HTMLElement>('[data-wr-mob-regua]');
	const mobNome = nav.querySelector<HTMLButtonElement>('[data-wr-mob-nome]');
	const mobLabel = mobNome?.querySelector<HTMLElement>('[data-mob-label]') ?? null;
	const mobAnt = nav.querySelector<HTMLButtonElement>('[data-wr-mob-ant]');
	const mobProx = nav.querySelector<HTMLButtonElement>('[data-wr-mob-prox]');
	const mobTrilho = nav.querySelector<HTMLElement>('[data-wr-mob-trilho]');
	const mobSvg = nav.querySelector<SVGSVGElement>('[data-wr-mob-svg]');

	const itensLinks = Array.from(nav.querySelectorAll<HTMLAnchorElement>('[data-wr-parede-item]'));
	const mapaLinks = new Map<AlvoNavbarId, HTMLAnchorElement>();
	for (const a of itensLinks) {
		const id = a.dataset.alvoId as AlvoNavbarId | undefined;
		if (id) mapaLinks.set(id, a);
	}

	// Prepara ticks reutilizáveis no SVG da quina (0 createElement por quadro!)
	const ticksAlvo = new Map<AlvoNavbarId, SVGLineElement>();
	const subTicks: SVGLineElement[] = [];
	if (ticksG) {
		for (let i = 0; i < 22; i++) {
			const ln = svgEl('line', { class: 'wr-tick-sub' }) as SVGLineElement;
			ln.style.display = 'none';
			ticksG.appendChild(ln);
			subTicks.push(ln);
		}
		for (const sp of SPECS_PAREDE) {
			const ln = svgEl('line', { class: 'wr-tick-alvo', 'data-tick': sp.id }) as SVGLineElement;
			ln.style.display = 'none';
			ticksG.appendChild(ln);
			ticksAlvo.set(sp.id, ln);
		}
	}

	// Desenha o trilho graduado da régua móvel 1 única vez
	if (mobSvg) {
		mobSvg.appendChild(svgEl('line', { x1: 12, y1: 14, x2: 308, y2: 14, stroke: '#171717', 'stroke-width': 1.25 }));
		for (let x = 20; x <= 300; x += 9) {
			mobSvg.appendChild(svgEl('line', { x1: x, y1: 14, x2: x, y2: 18, stroke: '#171717', 'stroke-width': 0.8, opacity: 0.4 }));
		}
		for (let i = 0; i < SPECS_PAREDE.length; i++) {
			const tx = 52 + i * MOB_STEP;
			mobSvg.appendChild(svgEl('line', { x1: tx, y1: 7, x2: tx, y2: 20, stroke: '#171717', 'stroke-width': 1.8 }));
		}
	}

	// Telemetria leve de performance para o gate CPU 4x (<= 1 ms/quadro)
	const perfAmostras: number[] = [];
	(window as Window & { __wrNavbarPerf?: { resetar: () => void; obter: () => { quadros: number; medMs: number; p95Ms: number; maxMs: number } } }).__wrNavbarPerf = {
		resetar: () => { perfAmostras.length = 0; },
		obter: () => {
			if (!perfAmostras.length) return { quadros: 0, medMs: 0, p95Ms: 0, maxMs: 0 };
			const s = [...perfAmostras].sort((a, b) => a - b);
			return {
				quadros: s.length,
				medMs: Number(s[Math.floor(s.length * 0.5)].toFixed(3)),
				p95Ms: Number(s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(3)),
				maxMs: Number(s[s.length - 1].toFixed(3)),
			};
		},
	};

	// ===== Cache de medidas de layout (lido SOMENTE no mount/resize/abertura — NUNCA por quadro!) =====
	let baseW = window.innerWidth;
	let baseH = window.innerHeight;
	let logoRight = 180;
	let obrasBase = { left: 900, top: 10, width: 64, height: 44 };
	let contatoBase = { left: 980, top: 10, width: 78, height: 44 };
	let voltarW = 84;
	let voltarX = 260;
	const itemDims = new Map<AlvoNavbarId, { w: number; h: number }>();

	let aberto = false;
	let hoverId: AlvoNavbarId | null = null;
	let modoAtual: 'parede' | 'piso' = 'parede';
	let ultimoSnap: SnapshotCameraQuarto | null = null;
	let mobIdx = 3; // TraceFarm na chegada
	let mobDrag = false;
	let mobStartX = 0;
	let mobStartYaw = 0;
	let mobOffset = 0;
	let tecVoltar = false;

	const ehRetrato = (w = baseW, h = baseH): boolean => w <= 639 && h > w;

	const medirBase = (): void => {
		baseW = window.innerWidth;
		baseH = window.innerHeight;
		const lr = logoA?.getBoundingClientRect();
		logoRight = lr ? lr.right : 180;
		const gapVoltar = baseW < 960 ? 28 : 36;
		voltarX = Math.round(logoRight + gapVoltar);
		if (btnVoltar) {
			nav.style.setProperty('--wr-voltar-x', `${voltarX}px`);
			const vr = btnVoltar.getBoundingClientRect();
			if (vr.width > 10) voltarW = vr.width;
		}
		// Remove temporariamente transforms para ler posição natural no max-w-5xl
		if (summary) {
			summary.style.transform = '';
			const r = summary.getBoundingClientRect();
			if (r.width > 0) obrasBase = { left: r.left, top: r.top, width: r.width, height: r.height };
		}
		if (linkContato) {
			linkContato.style.transform = '';
			const r = linkContato.getBoundingClientRect();
			if (r.width > 0) contatoBase = { left: r.left, top: r.top, width: r.width, height: r.height };
		}
		// Mede dimensões naturais dos itens 1 vez
		for (const [id, a] of mapaLinks) {
			const r = a.getBoundingClientRect();
			if (r.width > 20 && r.height > 10) {
				itemDims.set(id, { w: r.width, h: Math.max(44, r.height) });
			} else if (!itemDims.has(id)) {
				const len = (a.textContent || '').trim().length;
				itemDims.set(id, { w: Math.max(88, len * 12 + 30), h: 44 });
			}
		}
	};

	const atualizarMobVisual = (): void => {
		if (!mobDock || !mobLabel || !mobSvg || !mobNome) return;
		const sp = SPECS_PAREDE[mobIdx] ?? SPECS_PAREDE[3];
		const link = mapaLinks.get(sp.id);
		const nome = link?.querySelector('.wr-item-nome')?.textContent?.trim() || (sp.id === 'porta' ? 'Contato' : 'TraceFarm');
		mobLabel.textContent = nome;
		mobNome.setAttribute('aria-label', `${nome} — levar câmera à frente`);
		const tx = -(52 + mobIdx * MOB_STEP) + mobOffset;
		mobSvg.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0)`;
	};

	const sincronizarAriaRota = (pathname: string): void => {
		const atual = normPath(pathname);
		for (const a of header.querySelectorAll<HTMLAnchorElement>('a[href]')) {
			let dest = '/';
			try { dest = normPath(new URL(a.href, location.origin).pathname); } catch { continue; }
			if (dest === atual) a.setAttribute('aria-current', 'page');
			else a.removeAttribute('aria-current');
		}
	};

	const atualizarVoltar = (visivel: boolean): void => {
		if (!btnVoltar) return;
		const v = visivel ? '1' : '0';
		if (btnVoltar.dataset.visivel !== v) {
			btnVoltar.dataset.visivel = v;
			btnVoltar.dataset.ativo = v;
			btnVoltar.tabIndex = visivel ? 0 : -1;
			btnVoltar.setAttribute('aria-hidden', visivel ? 'false' : 'true');
		}
		nav.dataset.obra = v;
	};

	const esconderMira = (): void => {
		if (miraG) miraG.dataset.wrMiraAtiva = '0';
	};

	const definirAberto = (novoEstado: boolean, devolverFoco = false): void => {
		aberto = novoEstado;
		nav.dataset.aberto = novoEstado ? '1' : '0';
		if (details) details.open = novoEstado;
		summary?.setAttribute('aria-expanded', novoEstado ? 'true' : 'false');
		if (novoEstado) {
			// Pré-busca páginas das Obras ao abrir
			for (const a of itensLinks) {
				const id = a.dataset.menuObra as IdObra | undefined;
				if (id) window.__wrRotas?.prebuscarObra?.(id);
			}
			// Garante medidas reais dos itens recém-visíveis (1 leitura única fora do loop de câmera)
			for (const [id, a] of mapaLinks) {
				if (a.dataset.modo !== 'parede') {
					const w = a.offsetWidth;
					const h = a.offsetHeight;
					if (w > 20 && h > 10) itemDims.set(id, { w, h: Math.max(44, h) });
				}
			}
		} else {
			if (hoverId !== null) {
				hoverId = null;
				obterPonteQuarto()?.destacarAlvo(null);
			}
			esconderMira();
			if (devolverFoco) summary?.focus({ preventScroll: true });
		}
		if (ultimoSnap) atualizarQuadro(ultimoSnap);
	};

	// Calcula deslocamento horizontal mínimo para OBRAS/CONTATO sem cruzar arestas 3D da sala
	const posicionarTopoSemAresta = (
		segsArestas: readonly (readonly [Pt2, Pt2])[],
		w: number,
		voltarVisivel: boolean,
		retrato: boolean,
	): void => {
		if (retrato || !summary) {
			if (summary) summary.style.transform = '';
			if (linkContato) linkContato.style.transform = '';
			return;
		}
		const minX = (voltarVisivel ? voltarX + voltarW + 24 : logoRight + 28);
		const maxX = w - 14;
		const cruza = (l: number, r: number, t: number, b: number): boolean => {
			for (let i = 0; i < segsArestas.length; i++) {
				const [a, p] = segsArestas[i];
				if (segCruzaCaixa(a, p, l - 7, t + 6, r + 7, b - 6)) return true;
			}
			return false;
		};
		const acharDx = (base: typeof obrasBase, limEsq: number, limDir: number): number => {
			if (!cruza(base.left, base.left + base.width, base.top, base.top + base.height)) return 0;
			for (let step = 12; step <= 420; step += 12) {
				for (const dir of [-1, 1]) {
					const nl = base.left + dir * step;
					const nr = nl + base.width;
					if (nl < limEsq || nr > limDir) continue;
					if (!cruza(nl, nr, base.top, base.top + base.height)) return dir * step;
				}
			}
			return 0;
		};

		let dxC = 0;
		let cLeft = maxX;
		if (linkContato && contatoBase.width > 0) {
			dxC = acharDx(contatoBase, minX + obrasBase.width + 16, maxX);
			linkContato.style.transform = dxC ? `translate3d(${dxC}px,0,0)` : '';
			cLeft = contatoBase.left + dxC;
		}
		const dxO = acharDx(obrasBase, minX, cLeft - 14);
		summary.style.transform = dxO ? `translate3d(${dxO}px,0,0)` : '';
	};

	const atualizarQuadro = (snap: SnapshotCameraQuarto): void => {
		const t0 = performance.now();
		ultimoSnap = snap;
		const { largura: w, altura: h, mvp, sala, ativa } = snap;
		const noQuarto = ativa && root.classList.contains('quarto-ativo') && normPath(location.pathname) === '/';
		const retrato = ehRetrato(w, h);
		const voltarVis = noQuarto && snap.nivel === 'obra';
		atualizarVoltar(voltarVis);

		// Atualiza marcador de item ativo (obra aproximada ou porta aproximada)
		const alvoAtivo: AlvoNavbarId | null = noQuarto && snap.nivel === 'obra'
			? (snap.portaAproximada ? 'porta' : snap.obraAtual)
			: null;
		for (const [id, a] of mapaLinks) {
			const emPag = a.getAttribute('aria-current') === 'page';
			a.dataset.ativa = (emPag || alvoAtivo === id) ? '1' : '0';
		}

		// Régua deslizante do celular em retrato (substitui ‹ TraceFarm ›)
		if (mobDock) {
			const mostrarMob = noQuarto && retrato && !aberto && snap.nivel === 'quarto';
			mobDock.hidden = !mostrarMob;
			if (mostrarMob && !mobDrag) {
				const alvoEnq: AlvoNavbarId = snap.obraEnquadrada ?? 'tracefarm';
				const idx = SPECS_PAREDE.findIndex((s) => s.id === alvoEnq);
				if (idx >= 0) mobIdx = idx;
				atualizarMobVisual();
			}
		}

		if (!noQuarto) {
			if (reguaSvg) reguaSvg.dataset.vis = '0';
			if (summary) summary.style.transform = '';
			if (linkContato) linkContato.style.transform = '';
			for (const a of mapaLinks.values()) {
				a.dataset.modo = 'lista';
				a.style.transform = '';
				a.removeAttribute('data-altura-mundo');
				a.removeAttribute('data-y-mundo');
			}
			esconderMira();
			return;
		}

		const [bMin, bMax, , zPorta, xJan] = sala;

		// 1. Projeta a quina REAL parede-teto (Y = 0.500) com recorte analítico exato contra o frustum
		const segEsq = clipSeg3D(mvp, bMin, Y_TETO, bMax, bMin, Y_TETO, bMin, w, h);
		const segDir = clipSeg3D(mvp, bMin, Y_TETO, bMin, bMax, Y_TETO, bMin, w, h);

		// Arestas 3D da sala para desvio automático de OBRAS e CONTATO
		const segsArestas: (readonly [Pt2, Pt2])[] = [];
		const addSeg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): void => {
			const s = clipSeg3D(mvp, ax, ay, az, bx, by, bz, w, h);
			if (s) segsArestas.push(s);
		};
		if (segEsq) segsArestas.push(segEsq);
		if (segDir) segsArestas.push(segDir);
		addSeg(bMin, -0.5, bMin, bMin, Y_TETO, bMin); // quina vertical de fundo
		addSeg(bMin, Y_TETO, bMax, bMax, Y_TETO, bMax); // topo W
		addSeg(bMax, Y_TETO, bMin, bMax, Y_TETO, bMax); // topo R
		addSeg(bMin, -0.5, bMax, bMin, Y_TETO, bMax); // quina vertical esq-frente
		addSeg(bMax, -0.5, bMin, bMax, Y_TETO, bMin); // quina vertical dir-frente
		addSeg(xJan - 0.19, 0.325, bMin, xJan + 0.19, 0.325, bMin); // topo janela
		addSeg(bMin, 0.175, zPorta - 0.13, bMin, 0.175, zPorta + 0.13); // topo porta

		posicionarTopoSemAresta(segsArestas, w, voltarVis, retrato);

		// 2. Desenho da régua na quina real (desktop e celular paisagem)
		const lenSeg = (s: readonly [Pt2, Pt2] | null): number =>
			s ? Math.hypot(s[1].x - s[0].x, s[1].y - s[0].y) : 0;
		const quinaVisivel = !retrato && (lenSeg(segEsq) >= 24 || lenSeg(segDir) >= 24);

		if (reguaSvg && pathFull && pathRep && agulha) {
			if (!quinaVisivel) {
				reguaSvg.dataset.vis = '0';
				pathFull.setAttribute('d', '');
				pathRep.setAttribute('d', '');
			} else {
				reguaSvg.dataset.vis = '1';
				const dPartes: string[] = [];
				if (segEsq) dPartes.push(`M${segEsq[0].x.toFixed(1)},${segEsq[0].y.toFixed(1)}L${segEsq[1].x.toFixed(1)},${segEsq[1].y.toFixed(1)}`);
				if (segDir) dPartes.push(`M${segDir[0].x.toFixed(1)},${segDir[0].y.toFixed(1)}L${segDir[1].x.toFixed(1)},${segDir[1].y.toFixed(1)}`);
				pathFull.setAttribute('d', dPartes.join(' '));

				// Calcula ponto da agulha ocre sobre a quina real (acompanha olhar real e para na Obra/apontada)
				const [px, , pz] = snap.pos;
				const fx = snap.alvo[0] - px;
				const fz = snap.alvo[2] - pz;
				let agParede: 'esq' | 'dir' | null = null;
				let agS = bMin;
				const refId = hoverId ?? alvoAtivo;
				if (refId && !snap.emViagem) {
					const sp = MAPA_SPEC.get(refId);
					if (sp) { agParede = sp.parede; agS = sp.s; }
				}
				if (!agParede) {
					let bestT = Infinity;
					if (fx < -1e-4) {
						const t = (bMin - px) / fx;
						const z = pz + t * fz;
						if (t > 0 && z >= bMin - 0.02 && z <= bMax + 0.02) { bestT = t; agParede = 'esq'; agS = clamp(z, bMin, bMax); }
					}
					if (fz < -1e-4) {
						const t = (bMin - pz) / fz;
						const x = px + t * fx;
						if (t > 0 && x >= bMin - 0.02 && x <= bMax + 0.02 && t < bestT) { agParede = 'dir'; agS = clamp(x, bMin, bMax); }
					}
				}

				const ptSanca = (par: 'esq' | 'dir', s: number, y = Y_TETO): [number, number, number] =>
					par === 'esq' ? [bMin, y, s] : [s, y, bMin];

				let agVis = false;
				if (agParede) {
					const pa = projMvp(mvp, ...ptSanca(agParede, agS, Y_TETO), w, h);
					if (pa && pa.x >= 8 && pa.x <= w - 8 && pa.y >= 2 && pa.y <= h - 12) {
						agulha.setAttribute('transform', `translate(${pa.x.toFixed(1)},${pa.y.toFixed(1)})`);
						agulha.style.display = '';
						agVis = true;
						const s0 = clamp(agS - 0.16, bMin, bMax);
						const s1 = clamp(agS + 0.16, bMin, bMax);
						const rSeg = clipSeg3D(mvp, ...ptSanca(agParede, s0), ...ptSanca(agParede, s1), w, h);
						pathRep.setAttribute('d', rSeg ? `M${rSeg[0].x.toFixed(1)},${rSeg[0].y.toFixed(1)}L${rSeg[1].x.toFixed(1)},${rSeg[1].y.toFixed(1)}` : '');
					}
				}
				if (!agVis) {
					agulha.style.display = 'none';
					// Fallback em repouso: mostra a quina visível sutil se agulha saiu do quadro
					pathRep.setAttribute('d', dPartes.join(' '));
				}

				// Ticks dos alvos e sub-ticks somente quando aberto
				let subIdx = 0;
				if (aberto) {
					for (const par of ['esq', 'dir'] as const) {
						for (let k = 1; k < 12; k++) {
							const ln = subTicks[subIdx++];
							if (!ln) break;
							const s = bMin + (k / 12) * (bMax - bMin);
							const a = projMvp(mvp, ...ptSanca(par, s, Y_TETO), w, h);
							const b = projMvp(mvp, ...ptSanca(par, s, Y_TETO - 0.014), w, h);
							if (a && b && a.x >= 8 && a.x <= w - 8 && a.y >= 2 && a.y <= h - 8) {
								ln.setAttribute('x1', a.x.toFixed(1)); ln.setAttribute('y1', a.y.toFixed(1));
								ln.setAttribute('x2', b.x.toFixed(1)); ln.setAttribute('y2', b.y.toFixed(1));
								ln.style.display = '';
							} else {
								ln.style.display = 'none';
							}
						}
					}
				} else {
					for (let i = 0; i < subTicks.length; i++) subTicks[i].style.display = 'none';
				}

				for (const sp of SPECS_PAREDE) {
					const tk = ticksAlvo.get(sp.id);
					if (!tk) continue;
					if (!aberto) { tk.style.display = 'none'; continue; }
					const a = projMvp(mvp, ...ptSanca(sp.parede, sp.s, Y_TETO), w, h);
					const b = projMvp(mvp, ...ptSanca(sp.parede, sp.s, Y_TETO - 0.028), w, h);
					if (a && b && a.x >= 8 && a.x <= w - 8 && a.y >= 2 && a.y <= h - 8) {
						tk.setAttribute('x1', a.x.toFixed(1)); tk.setAttribute('y1', a.y.toFixed(1));
						tk.setAttribute('x2', b.x.toFixed(1)); tk.setAttribute('y2', b.y.toFixed(1));
						tk.dataset.ativa = (alvoAtivo === sp.id || hoverId === sp.id) ? '1' : '0';
						tk.style.display = '';
					} else {
						tk.style.display = 'none';
					}
				}
			}
		}

		// 3. Posicionamento dos nomes (somente quando o menu está aberto!)
		if (!aberto) {
			esconderMira();
			perfAmostras.push(performance.now() - t0);
			return;
		}

		// Testa se TODOS os 5 nomes cabem limpos na parede (mesma altura H_MUNDO e mesma linha Y_LETREIRO)
		// Com histerese de yaw (13° para sair, 10° para voltar) para nunca piscar durante o giro!
		const yawLim = modoAtual === 'parede' ? 13 : 10;
		let todosNaParede = !retrato && snap.nivel === 'quarto' && h >= 520 && Math.abs(snap.yawGraus) <= yawLim;
		const matrizes = new Map<AlvoNavbarId, { mat: string; cx: number; cy: number }>();

		if (todosNaParede) {
			const hh = H_MUNDO * 0.5;
			for (const sp of SPECS_PAREDE) {
				const dim = itemDims.get(sp.id) ?? { w: 130, h: 44 };
				const hw = H_MUNDO * (dim.w / Math.max(24, dim.h)) * 0.5;
				let cTL, cTR, cBL, cBR;
				if (sp.parede === 'esq') {
					cTL = projMvp(mvp, bMin, Y_LETREIRO + hh, sp.s + hw, w, h);
					cTR = projMvp(mvp, bMin, Y_LETREIRO + hh, sp.s - hw, w, h);
					cBL = projMvp(mvp, bMin, Y_LETREIRO - hh, sp.s + hw, w, h);
					cBR = projMvp(mvp, bMin, Y_LETREIRO - hh, sp.s - hw, w, h);
				} else {
					cTL = projMvp(mvp, sp.s - hw, Y_LETREIRO + hh, bMin, w, h);
					cTR = projMvp(mvp, sp.s + hw, Y_LETREIRO + hh, bMin, w, h);
					cBL = projMvp(mvp, sp.s - hw, Y_LETREIRO - hh, bMin, w, h);
					cBR = projMvp(mvp, sp.s + hw, Y_LETREIRO - hh, bMin, w, h);
				}
				if (!cTL || !cTR || !cBL || !cBR) { todosNaParede = false; break; }
				const minX = Math.min(cTL.x, cTR.x, cBL.x, cBR.x);
				const maxX = Math.max(cTL.x, cTR.x, cBL.x, cBR.x);
				const minY = Math.min(cTL.y, cTR.y, cBL.y, cBR.y);
				const maxY = Math.max(cTL.y, cTR.y, cBL.y, cBR.y);
				const quadW = maxX - minX;
				const quadH = maxY - minY;
				const inView = minX >= 16 && maxX <= w - 16 && minY >= 64 && maxY <= h - 48;
				const semLogo = !(minX < logoRight + 20 && minY < 70);
				// Verifica se nenhuma aresta da sala cruza o quad do letreiro
				let cruza = false;
				for (let i = 0; i < segsArestas.length; i++) {
					const [sa, sb] = segsArestas[i];
					if (segCruzaCaixa(sa, sb, minX + 4, minY + 4, maxX - 4, maxY - 4)) { cruza = true; break; }
				}
				const mat = inView && semLogo && !cruza && cTR.x > cTL.x + 24 && quadW >= 54 && quadH >= 14
					? homografia(dim.w, dim.h, cTL, cTR, cBL, cBR)
					: null;
				if (!mat) { todosNaParede = false; break; }
				matrizes.set(sp.id, { mat, cx: (cBL.x + cBR.x) * 0.5, cy: (cBL.y + cBR.y) * 0.5 });
			}
		}

		modoAtual = todosNaParede ? 'parede' : 'piso';
		let miraVis = false;

		if (todosNaParede) {
			for (const sp of SPECS_PAREDE) {
				const a = mapaLinks.get(sp.id);
				const info = matrizes.get(sp.id);
				if (!a || !info) continue;
				a.dataset.modo = 'parede';
				a.dataset.alturaMundo = H_MUNDO.toFixed(4);
				a.dataset.yMundo = Y_LETREIRO.toFixed(4);
				a.style.transform = info.mat;
				if (hoverId === sp.id && miraG && miraLinha && miraPonto) {
					const alvo3 = snap.alvos.find((v) => v.id === sp.id);
					if (alvo3) {
						const vp = projMvp(mvp, alvo3.cx, alvo3.topoY, alvo3.cz, w, h);
						if (vp && vp.y > info.cy + 16) {
							miraLinha.setAttribute('x1', info.cx.toFixed(1));
							miraLinha.setAttribute('y1', (info.cy + 2).toFixed(1));
							miraLinha.setAttribute('x2', vp.x.toFixed(1));
							miraLinha.setAttribute('y2', (vp.y - 6).toFixed(1));
							miraPonto.setAttribute('transform', `translate(${vp.x.toFixed(1)},${(vp.y - 6).toFixed(1)})`);
							miraG.dataset.wrMiraAtiva = '1';
							miraVis = true;
						}
					}
				}
			}
		} else {
			// Lista curta e alinhada no piso limpo (mesmo conjunto inteiro, sem misturar nem piscar)
			const visiveis = itensLinks.filter((a) => mapaLinks.has(a.dataset.alvoId as AlvoNavbarId));
			if (retrato) {
				const rows = Math.ceil(visiveis.length / 2);
				const baseTop = h - (voltarVis ? 66 : 24) - rows * 44;
				visiveis.forEach((a, k) => {
					const id = a.dataset.alvoId as AlvoNavbarId;
					const bw = Math.min(w * 0.45, itemDims.get(id)?.w ?? 120);
					const col = k % 2;
					const row = Math.floor(k / 2);
					const solo = k === visiveis.length - 1 && visiveis.length % 2 === 1;
					const cx = solo ? w * 0.5 : (col === 0 ? w * 0.27 : w * 0.73);
					const x = Math.round(clamp(cx - bw * 0.5, 10, w - bw - 10));
					const y = Math.round(baseTop + row * 44);
					a.dataset.modo = 'piso';
					a.removeAttribute('data-altura-mundo');
					a.removeAttribute('data-y-mundo');
					a.style.transform = `translate3d(${x}px,${y}px,0)`;
				});
			} else {
				const gap = h < 500 ? 10 : 18;
				const yBase = Math.round(h - 52);
				const largs = visiveis.map((a) => {
					const id = a.dataset.alvoId as AlvoNavbarId;
					return Math.min(180, (itemDims.get(id)?.w ?? 110) * 0.82);
				});
				const totalW = largs.reduce((s, v) => s + v + gap, -gap);
				let curX = Math.max(16, (w - totalW) * 0.5);
				visiveis.forEach((a, k) => {
					const id = a.dataset.alvoId as AlvoNavbarId;
					a.dataset.modo = 'piso';
					a.removeAttribute('data-altura-mundo');
					a.removeAttribute('data-y-mundo');
					a.style.transform = `translate3d(${Math.round(curX)}px,${yBase}px,0)`;
					if (hoverId === id && miraG && miraLinha && miraPonto) {
						const alvo3 = snap.alvos.find((v) => v.id === id);
						if (alvo3) {
							const vp = projMvp(mvp, alvo3.cx, alvo3.cy, alvo3.cz, w, h);
							const cx = curX + largs[k] * 0.5;
							if (vp && vp.y < yBase - 12) {
								miraLinha.setAttribute('x1', cx.toFixed(1));
								miraLinha.setAttribute('y1', String(yBase));
								miraLinha.setAttribute('x2', vp.x.toFixed(1));
								miraLinha.setAttribute('y2', vp.y.toFixed(1));
								miraPonto.setAttribute('transform', `translate(${vp.x.toFixed(1)},${vp.y.toFixed(1)})`);
								miraG.dataset.wrMiraAtiva = '1';
								miraVis = true;
							}
						}
					}
					curX += largs[k] + gap;
				});
			}
		}

		if (!miraVis) esconderMira();
		perfAmostras.push(performance.now() - t0);
	};

	// ===== Regra nova de escolha =====
	const escolherAlvo = (id: AlvoNavbarId, href: string, ev: Event): void => {
		definirAberto(false);
		const ponte = obterPonteQuarto();
		const emRotaQuarto = normPath(location.pathname) === '/';
		const temWebGL = root.classList.contains('quarto-ativo') || window.__wrSplashEstado?.motivoFallback !== 'sem-webgl';

		if (emRotaQuarto && ponte) {
			// No Quarto com WebGL: sempre leva a câmera à frente da Vitrine (ou porta) e PARA ALI!
			ev.preventDefault();
			if (id === 'porta') void ponte.aproximarPorta();
			else void ponte.aproximarObra(id);
			return;
		}
		if (!emRotaQuarto && id !== 'porta' && temWebGL && window.__wrRotas?.navegarPara) {
			// De dentro de uma Exposição: volta ao Quarto e para na frente da Vitrine escolhida!
			ev.preventDefault();
			agendarAlvoAposVolta(id);
			window.__wrRotas.navegarPara('/');
			return;
		}
		// Sem WebGL ou Contato a partir de subpágina: segue o link normal <a href>
		if (window.__wrRotas?.navegarPara && href) {
			ev.preventDefault();
			window.__wrRotas.navegarPara(href);
		}
	};

	// ===== Eventos de interação =====
	if (summary && details) {
		summary.addEventListener('click', (ev) => {
			ev.preventDefault();
			definirAberto(!aberto);
		});
		summary.addEventListener('keydown', (ev) => {
			if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') {
				ev.preventDefault(); ev.stopPropagation();
				definirAberto(true);
				itensLinks[0]?.focus({ preventScroll: true });
			} else if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') {
				ev.preventDefault(); ev.stopPropagation();
				definirAberto(true);
				itensLinks[itensLinks.length - 1]?.focus({ preventScroll: true });
			}
		});
	}

	if (painel) {
		painel.addEventListener('keydown', (ev) => {
			if (!aberto) return;
			const idx = itensLinks.indexOf(document.activeElement as HTMLAnchorElement);
			if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') {
				ev.preventDefault(); ev.stopPropagation();
				itensLinks[(idx + 1) % itensLinks.length]?.focus({ preventScroll: true });
			} else if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') {
				ev.preventDefault(); ev.stopPropagation();
				itensLinks[(idx <= 0 ? itensLinks.length : idx) - 1]?.focus({ preventScroll: true });
			} else if (ev.key === 'Home') {
				ev.preventDefault(); ev.stopPropagation();
				itensLinks[0]?.focus({ preventScroll: true });
			} else if (ev.key === 'End') {
				ev.preventDefault(); ev.stopPropagation();
				itensLinks[itensLinks.length - 1]?.focus({ preventScroll: true });
			}
		});
	}

	for (const a of itensLinks) {
		const id = a.dataset.alvoId as AlvoNavbarId | undefined;
		if (!id) continue;
		const onApontar = (): void => {
			hoverId = id;
			if (id !== 'porta') window.__wrRotas?.prebuscarObra?.(id);
			obterPonteQuarto()?.destacarAlvo(id);
			if (ultimoSnap) atualizarQuadro(ultimoSnap);
		};
		const onSair = (): void => {
			if (hoverId === id) {
				hoverId = null;
				obterPonteQuarto()?.destacarAlvo(null);
				if (ultimoSnap) atualizarQuadro(ultimoSnap);
			}
		};
		a.addEventListener('pointerenter', onApontar);
		a.addEventListener('pointerleave', onSair);
		a.addEventListener('focus', onApontar);
		a.addEventListener('blur', onSair);
		a.addEventListener('click', (ev) => {
			if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
			escolherAlvo(id, a.getAttribute('href') ?? '', ev);
		});
	}

	if (linkContato) {
		const onHoverCont = (): void => { obterPonteQuarto()?.destacarAlvo('porta'); };
		const onSairCont = (): void => { obterPonteQuarto()?.destacarAlvo(null); };
		linkContato.addEventListener('pointerenter', onHoverCont);
		linkContato.addEventListener('pointerleave', onSairCont);
		linkContato.addEventListener('focus', onHoverCont);
		linkContato.addEventListener('blur', onSairCont);
		linkContato.addEventListener('click', (ev) => {
			if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
			escolherAlvo('porta', '/contato/', ev);
		});
	}

	if (btnVoltar) {
		btnVoltar.addEventListener('keydown', (ev) => {
			if (ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') tecVoltar = true;
		});
		btnVoltar.addEventListener('click', (ev) => {
			if (root.dataset.wrPassagem === '1') return;
			const porTec = ev.detail === 0 || tecVoltar;
			tecVoltar = false;
			definirAberto(false);
			void obterPonteQuarto()?.voltarAoQuarto(porTec);
		});
	}

	// Régua deslizante do celular em retrato: arrastar gira a sala junto; soltar assenta na Obra mais próxima!
	if (mobTrilho) {
		mobTrilho.addEventListener('pointerdown', (ev) => {
			if (ev.pointerType === 'mouse' && ev.button !== 0) return;
			mobDrag = true;
			mobStartX = ev.clientX;
			mobStartYaw = ultimoSnap?.yawGraus ?? SPECS_PAREDE[mobIdx].yawMob;
			mobOffset = 0;
			try { mobTrilho.setPointerCapture(ev.pointerId); } catch {}
		});
		mobTrilho.addEventListener('pointermove', (ev) => {
			if (!mobDrag) return;
			const dx = ev.clientX - mobStartX;
			mobOffset = clamp(dx, -MOB_STEP * 2.5, MOB_STEP * 2.5);
			const novoYaw = clamp(mobStartYaw + dx * 0.34, -35, 35);
			obterPonteQuarto()?.girarPorRegua(novoYaw, true);
			atualizarMobVisual();
		});
		const encerrarMobDrag = (ev: PointerEvent): void => {
			if (!mobDrag) return;
			mobDrag = false;
			try { if (mobTrilho.hasPointerCapture(ev.pointerId)) mobTrilho.releasePointerCapture(ev.pointerId); } catch {}
			const yawAtual = ultimoSnap?.yawGraus ?? mobStartYaw;
			let melhor = mobIdx;
			let minD = Infinity;
			for (let i = 0; i < SPECS_PAREDE.length; i++) {
				const d = Math.abs(SPECS_PAREDE[i].yawMob - yawAtual);
				if (d < minD) { minD = d; melhor = i; }
			}
			mobIdx = melhor;
			mobOffset = 0;
			obterPonteQuarto()?.enquadrarAlvoMovel(SPECS_PAREDE[mobIdx].id);
			atualizarMobVisual();
		};
		mobTrilho.addEventListener('pointerup', encerrarMobDrag);
		mobTrilho.addEventListener('pointercancel', encerrarMobDrag);
	}

	const moverMob = (delta: 1 | -1): void => {
		mobIdx = (mobIdx + delta + SPECS_PAREDE.length) % SPECS_PAREDE.length;
		mobOffset = 0;
		obterPonteQuarto()?.enquadrarAlvoMovel(SPECS_PAREDE[mobIdx].id);
		atualizarMobVisual();
	};
	mobAnt?.addEventListener('click', () => moverMob(-1));
	mobProx?.addEventListener('click', () => moverMob(1));
	mobNome?.addEventListener('click', (ev) => {
		const sp = SPECS_PAREDE[mobIdx] ?? SPECS_PAREDE[3];
		const link = mapaLinks.get(sp.id);
		escolherAlvo(sp.id, link?.getAttribute('href') ?? '/', ev);
	});

	// Escape fecha o menu antes da Q4/roteador; clique fora fecha o menu
	window.addEventListener('keydown', (ev) => {
		if (ev.key !== 'Escape' || !aberto) return;
		ev.preventDefault();
		ev.stopPropagation();
		ev.stopImmediatePropagation();
		definirAberto(false, true);
	}, true);

	document.addEventListener('pointerdown', (ev) => {
		if (!aberto) return;
		const t = ev.target as Node | null;
		if (t && details?.contains(t)) return;
		definirAberto(false);
	});

	window.addEventListener('resize', () => {
		medirBase();
		if (ultimoSnap) atualizarQuadro(ultimoSnap);
	}, { passive: true });

	const onRota = (ev: Event): void => {
		definirAberto(false);
		const dest = (ev as CustomEvent<{ destino?: string }>).detail?.destino ?? location.pathname;
		sincronizarAriaRota(dest);
		medirBase();
		if (ultimoSnap) atualizarQuadro(ultimoSnap);
	};
	window.addEventListener('wr:rota-dom', onRota);
	window.addEventListener('wr:navegacao-fim', onRota);

	sincronizarAriaRota(location.pathname);
	medirBase();
	atualizarMobVisual();
	assinarCameraQuarto(atualizarQuadro);
}
