import type { PortaInterativa } from '../porta';
import { ouvir } from './interface';
import { escolherAlvoQuartoPorRaio } from './poses';
import type { AlvoQuarto, EstadoInternoNav, PonteiroPreCarga } from './tipos';

export interface ControladorGestosQuarto {
	ok: () => void;
	pre: (ponteiros: readonly PonteiroPreCarga[], emPinca: boolean) => void;
	ligar: (s: AbortSignal) => void;
	limpar: () => void;
}

export function criarControladorGestos(
	sup: HTMLElement,
	st: EstadoInternoNav,
	arr: (dx: number, dy: number) => void,
	sol: () => void,
	hov: (alvo: AlvoQuarto | null) => void,
	clk: (alvo: AlvoQuarto) => void,
	trocar: (d: 1 | -1, pan: boolean) => void,
	porta?: PortaInterativa | null,
): ControladorGestosQuarto {
	const ativos = new Set<number>();
	let pinca = false;
	let arrId: number | null = null;
	let arrTouch = false;
	let ix = 0;
	let iy = 0;
	let ux = 0;
	let uy = 0;
	let moveu = false;
	let dePre = false;
	let rodaAtiva = false;
	let ultRoda = 0;
	let ultDelta = 0;
	let bloqAte = 0;
	let ligado = false;

	const cap = (id: number, on: boolean): void => {
		try {
			if (on) sup.setPointerCapture?.(id);
			else if (sup.hasPointerCapture?.(id)) sup.releasePointerCapture(id);
		} catch {
			// ignora
		}
	};

	const cursor = (hover: AlvoQuarto | null = null): void => {
		sup.style.cursor =
			arrId !== null && !arrTouch && st.n === 'quarto'
				? 'grabbing'
				: hover
					? 'pointer'
					: st.n === 'quarto'
						? 'grab'
						: 'default';
	};

	const cancelar = (upd = true): void => {
		if (arrId === null) return;
		cap(arrId, false);
		arrId = null;
		dePre = moveu = false;
		sol();
		if (upd) cursor();
	};

	const iniciarPinca = (): void => {
		pinca = true;
		cancelar();
	};

	// Ponto único de raycast do Quarto: inclui a porta "Contato" somente no nível geral ('quarto')
	const hitDe = (e: PointerEvent): AlvoQuarto | null =>
		escolherAlvoQuartoPorRaio(
			e.clientX,
			e.clientY,
			sup.getBoundingClientRect(),
			st.c,
			st.a,
			st.n === 'quarto' ? porta : null,
		);

	const emPassagem = (): boolean => document.documentElement.dataset.wrPassagem === '1';
	const bloqueado = (): boolean => emPassagem() || Boolean(document.querySelector('[data-menu-obras][open]'));

	const onDown = (ev: Event): void => {
		if (bloqueado()) return;
		const e = ev as PointerEvent;
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		ativos.add(e.pointerId);
		if (ativos.size >= 2) return iniciarPinca();
		pinca = moveu = dePre = false;
		arrId = e.pointerId;
		arrTouch = e.pointerType === 'touch';
		ix = ux = e.clientX;
		iy = uy = e.clientY;
		if (!arrTouch) {
			cap(e.pointerId, true);
			if (st.n === 'quarto') sup.style.cursor = 'grabbing';
		} else if (st.n === 'quarto' && !st.v && hitDe(e) === 'porta') {
			hov('porta');
		}
	};

	const onMove = (ev: Event): void => {
		if (bloqueado()) return;
		const e = ev as PointerEvent;
		if (pinca || ativos.size >= 2) return;
		const tc = e.pointerType === 'touch';
		if (arrId === e.pointerId) {
			if (!moveu && Math.hypot(e.clientX - ix, e.clientY - iy) > (tc ? 10 : 6)) {
				moveu = true;
				hov(null);
			}
			if (!tc && st.n === 'quarto' && !st.v) {
				const dx = e.clientX - ux;
				const dy = e.clientY - uy;
				if (dx || dy) arr(dx, dy);
			}
			ux = e.clientX;
			uy = e.clientY;
			return;
		}
		if (!tc) {
			const h = st.v ? null : hitDe(e);
			hov(h);
			cursor(h);
		}
	};

	const encerrar = (e: PointerEvent, cancelado: boolean): void => {
		cap(e.pointerId, false);
		const era = ativos.delete(e.pointerId);
		const eraPinca = pinca;
		if (!ativos.size) pinca = false;
		if (arrId !== e.pointerId) {
			if (era && !ativos.size) cursor();
			return;
		}
		arrId = null;
		const eraPre = dePre;
		dePre = false;
		sol();
		if (cancelado || eraPinca || ativos.size) {
			moveu = false;
			if (e.pointerType === 'touch') hov(null);
			return cursor();
		}
		const dx = e.clientX - ix;
		const dy = e.clientY - iy;
		const tc = e.pointerType === 'touch';
		if (tc && Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
			moveu = false;
			trocar(dx < 0 ? 1 : -1, true);
			return cursor();
		}
		const alvoOk =
			e.target === sup ||
			(eraPre && !(e.target instanceof Element && e.target.closest('header, [data-nav-voltar], [data-nav-barra-movel]')));
		if (!moveu && alvoOk && Math.hypot(dx, dy) <= (tc ? 14 : 10)) {
			const h = hitDe(e);
			if (h) clk(h);
			return cursor(h);
		}
		moveu = false;
		cursor();
	};

	const onWheel = (ev: Event): void => {
		if (bloqueado()) return;
		const e = ev as WheelEvent;
		e.preventDefault();
		const mag = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
		const abs = Math.abs(mag);
		const agora = performance.now();
		const gap = agora - ultRoda;
		ultRoda = agora;
		if (abs < 1) return;
		if (st.s === 'roda-sem-trava') {
			if (abs >= 4) trocar(mag > 0 ? 1 : -1, false);
			return;
		}
		if (st.v || (rodaAtiva && (agora < bloqAte || (gap < 150 && abs <= ultDelta * 1.45 + 6)))) {
			rodaAtiva = true;
			ultDelta = abs;
			return;
		}
		rodaAtiva = false;
		if (abs < 10) return;
		rodaAtiva = true;
		ultDelta = abs;
		bloqAte = agora + 220;
		trocar(mag > 0 ? 1 : -1, false);
	};

	return {
		ok() {
			bloqAte = Math.max(bloqAte, performance.now() + 200);
			if (ligado) cursor();
		},
		pre(pts, emPinca) {
			if (!pts.length) return;
			for (const p of pts) ativos.add(p[0]);
			if (emPinca || ativos.size >= 2) return iniciarPinca();
			const [id, tipo, x, y] = pts[0];
			pinca = moveu = false;
			arrId = id;
			arrTouch = tipo === 'touch';
			ix = ux = x;
			iy = uy = y;
			dePre = true;
		},
		ligar(s) {
			ligado = true;
			ouvir(
				sup,
				[
					['pointerdown', onDown],
					['pointermove', onMove],
					['lostpointercapture', (ev) => { const e = ev as PointerEvent; if (arrId === e.pointerId || ativos.has(e.pointerId)) encerrar(e, true); }],
					['pointerleave', (ev) => { if ((ev as PointerEvent).pointerType !== 'touch' && arrId === null) { hov(null); cursor(); } }],
					['wheel', onWheel, { passive: false }],
				],
				s,
			);
			ouvir(
				window,
				[
					['pointerdown', (ev) => { const e = ev as PointerEvent; if ((e.pointerType !== 'mouse' || e.button === 0) && ativos.size && !ativos.has(e.pointerId)) { ativos.add(e.pointerId); iniciarPinca(); } }],
					['pointerup', (ev) => encerrar(ev as PointerEvent, false)],
					['pointercancel', (ev) => encerrar(ev as PointerEvent, true)],
					['blur', () => { pinca = false; ativos.clear(); cancelar(false); hov(null); cursor(); }],
				],
				s,
			);
			cursor();
		},
		limpar() {
			ligado = pinca = rodaAtiva = false;
			ativos.clear();
			cancelar(false);
			sup.style.cursor = '';
		},
	};
}
