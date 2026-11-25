import {
	classificarClimaHora,
	formatarHora,
	normalizarHora,
	obterHoraDoRelogio,
	type NomeClimaHora,
} from '../quarto/hora-dia';

export type OrigemHoraRelogio = 'inicial' | 'arraste' | 'teclado' | 'agora' | 'externo';
export type ModoHoraRelogio = 'real' | 'manual';

export interface DetalheEventoHoraRelogio {
	hora: number;
	horaTexto: string;
	clima: NomeClimaHora;
	modo: ModoHoraRelogio;
	origem: OrigemHoraRelogio;
	arrastando: boolean;
}

export interface DetalheEventoArrasteRelogio {
	ativo: boolean;
	hora: number;
}

export interface DetalheDefinirHoraExterna {
	hora: number;
	modo?: ModoHoraRelogio;
	silencioso?: boolean;
}

export interface OpcoesIniciarRelogioSol {
	raiz?: HTMLElement | null;
	horaInicial?: number;
	modoInicial?: ModoHoraRelogio;
	emitirInicial?: boolean;
}

export interface ControladorRelogioSol {
	readonly raiz: HTMLElement;
	definirHora: (hora: number, opcoes?: { modo?: ModoHoraRelogio; silencioso?: boolean }) => void;
	voltarAgora: () => void;
	obterHora: () => number;
	obterModo: () => ModoHoraRelogio;
	abrir: () => void;
	fechar: (devolverFoco?: boolean) => void;
	destruir: () => void;
}

export const EVENTO_HORA_RELOGIO = 'wr:relogio-hora';
export const EVENTO_ARRASTE_RELOGIO = 'wr:relogio-arraste';
export const EVENTO_DEFINIR_HORA_RELOGIO = 'wr:relogio-definir-hora';

const ROTULOS: Record<NomeClimaHora, string> = {
	manha: 'Manhã',
	'meio-dia': 'Meio-dia',
	'fim-de-tarde': 'Fim de tarde',
	noite: 'Noite',
};

const qMin = (h: number): number => Math.round(Math.max(0, Math.min(24, Number.isFinite(h) ? h : 12.5)) * 60) / 60;

/**
 * Inicializa `RelogioSol.astro` (desacoplado do palco 3D):
 * invisível sem JS, arraste 0..24 por ponteiro e teclado, botão "Agora" e eventos customizados.
 */
export function iniciarRelogioSol(opcoes: OpcoesIniciarRelogioSol = {}): ControladorRelogioSol | null {
	const raiz = opcoes.raiz ?? document.querySelector<HTMLDetailsElement>('[data-relogio-sol]');
	if (!raiz) return null;

	const qs = <T extends Element>(sel: string) => raiz.querySelector<T>(sel);
	const det = raiz instanceof HTMLDetailsElement ? raiz : qs<HTMLDetailsElement>('details');
	const gat = qs<HTMLElement>('[data-relogio-gatilho]');
	const sld = qs<HTMLElement>('[data-relogio-slider]');
	const ind = qs<HTMLElement>('.wr-rs-ind');
	const hCurta = qs<HTMLElement>('.wr-rs-curta');
	const hLer = qs<HTMLElement>('.wr-rs-h');
	const cLer = qs<HTMLElement>('.wr-rs-cl');
	const bAgora = qs<HTMLButtonElement>('[data-relogio-agora]');
	const bFechar = qs<HTMLButtonElement>('[data-relogio-fechar]');
	const ptIco = qs<SVGCircleElement>('.wr-rs-ico circle');
	if (!det || !gat || !sld) return null;

	raiz.hidden = false;
	raiz.dataset.relogioPronto = '1';

	let hora = qMin(opcoes.horaInicial ?? obterHoraDoRelogio());
	let modo: ModoHoraRelogio = opcoes.modoInicial ?? (opcoes.horaInicial !== undefined ? 'manual' : 'real');
	let arr = false;
	let pid: number | null = null;
	let off = false;
	const ac = new AbortController();
	const opt = { signal: ac.signal };

	const syncExp = () => gat.setAttribute('aria-expanded', det.open ? 'true' : 'false');

	const pintar = () => {
		const hn = normalizarHora(hora);
		const txt = formatarHora(hn);
		const cl = classificarClimaHora(hn);
		const rot = ROTULOS[cl];
		const f = Math.max(0, Math.min(1, hora / 24));
		const noite = cl === 'noite';

		raiz.dataset.relogioModo = modo;
		raiz.dataset.relogioClima = cl;
		if (hCurta) hCurta.textContent = txt;
		if (hLer) hLer.textContent = txt;
		if (cLer) cLer.textContent = rot;
		if (ind) {
			ind.style.left = `${(f * 100).toFixed(3)}%`;
			ind.dataset.noite = noite ? '1' : '0';
		}
		if (ptIco) {
			const ang = Math.PI * (1 - f);
			ptIco.setAttribute('cx', (9 + Math.cos(ang) * 5.2).toFixed(2));
			ptIco.setAttribute('cy', (11.2 - Math.sin(ang) * 5.2).toFixed(2));
			ptIco.setAttribute('fill', noite ? 'currentColor' : 'var(--color-papel)');
		}
		sld.setAttribute('aria-valuenow', String(Number(hora.toFixed(2))));
		sld.setAttribute('aria-valuetext', `${txt}, ${rot}`);
		gat.setAttribute('aria-label', `Relógio de sol: ${txt}, ${rot}${modo === 'real' ? ' (hora real)' : ''}`);
		if (bAgora) {
			bAgora.setAttribute('aria-pressed', modo === 'real' ? 'true' : 'false');
			bAgora.dataset.ativo = modo === 'real' ? '1' : '0';
		}
	};

	const emitir = (origem: OrigemHoraRelogio) => {
		const hn = normalizarHora(hora);
		raiz.dispatchEvent(
			new CustomEvent<DetalheEventoHoraRelogio>(EVENTO_HORA_RELOGIO, {
				bubbles: true,
				detail: { hora: hn, horaTexto: formatarHora(hn), clima: classificarClimaHora(hn), modo, origem, arrastando: arr },
			}),
		);
	};

	const emitirArr = (ativo: boolean) =>
		raiz.dispatchEvent(
			new CustomEvent<DetalheEventoArrasteRelogio>(EVENTO_ARRASTE_RELOGIO, {
				bubbles: true,
				detail: { ativo, hora: normalizarHora(hora) },
			}),
		);

	const aplicar = (nh: number, nm: ModoHoraRelogio, orig: OrigemHoraRelogio, sil = false) => {
		const q = qMin(nh);
		const mudou = Math.abs(q - hora) > 1e-5 || nm !== modo;
		hora = q;
		modo = nm;
		pintar();
		if (!sil && (mudou || orig === 'agora' || !arr)) emitir(orig);
	};

	const abrir = () => {
		if (!det.open) {
			det.open = true;
			syncExp();
		}
	};
	const fechar = (focar = false) => {
		if (!det.open) return;
		det.open = false;
		syncExp();
		if (focar) gat.focus({ preventScroll: true });
	};
	const voltarAgora = () => aplicar(obterHoraDoRelogio(), 'real', 'agora');

	const horaDeX = (x: number): number => {
		const r = sld.getBoundingClientRect();
		return r.width > 1 ? qMin(Math.max(0, Math.min(1, (x - r.left) / r.width)) * 24) : hora;
	};

	const fimArr = (ev?: PointerEvent) => {
		if (!arr || (ev && pid !== null && ev.pointerId !== pid)) return;
		const id = pid;
		arr = false;
		pid = null;
		if (id !== null && sld.hasPointerCapture?.(id)) {
			try {
				sld.releasePointerCapture(id);
			} catch {
				// ok
			}
		}
		emitir('arraste');
		emitirArr(false);
	};

	det.addEventListener(
		'toggle',
		() => {
			syncExp();
			if (det.open) {
				const m = document.querySelector<HTMLDetailsElement>('[data-menu-obras][open]');
				if (m) m.open = false;
			}
		},
		opt,
	);
	gat.addEventListener(
		'keydown',
		(ev) => {
			if (!det.open && (ev.key === 'ArrowDown' || ev.key === 'Enter' || ev.key === ' ')) {
				ev.preventDefault();
				ev.stopPropagation();
				abrir();
				sld.focus({ preventScroll: true });
			}
		},
		opt,
	);
	sld.addEventListener(
		'pointerdown',
		(ev) => {
			if (ev.pointerType === 'mouse' && ev.button !== 0) return;
			ev.preventDefault();
			ev.stopPropagation();
			sld.focus({ preventScroll: true });
			arr = true;
			pid = ev.pointerId;
			try {
				sld.setPointerCapture(ev.pointerId);
			} catch {
				// ok
			}
			emitirArr(true);
			aplicar(horaDeX(ev.clientX), 'manual', 'arraste');
		},
		opt,
	);
	sld.addEventListener(
		'pointermove',
		(ev) => {
			if (!arr || (pid !== null && ev.pointerId !== pid)) return;
			ev.preventDefault();
			ev.stopPropagation();
			aplicar(horaDeX(ev.clientX), 'manual', 'arraste');
		},
		opt,
	);
	sld.addEventListener('pointerup', fimArr, opt);
	sld.addEventListener('pointercancel', fimArr, opt);
	sld.addEventListener('lostpointercapture', () => fimArr(), opt);
	sld.addEventListener(
		'keydown',
		(ev) => {
			const p = ev.shiftKey ? 1 : 0.25;
			const mapa: Record<string, number> = {
				ArrowRight: hora + p,
				ArrowUp: hora + p,
				ArrowLeft: hora - p,
				ArrowDown: hora - p,
				PageUp: hora + 2,
				PageDown: hora - 2,
				Home: 0,
				End: 24,
			};
			if (!(ev.key in mapa)) return;
			ev.preventDefault();
			ev.stopPropagation();
			aplicar(mapa[ev.key], 'manual', 'teclado');
		},
		opt,
	);
	bAgora?.addEventListener('click', (ev) => {
		ev.stopPropagation();
		voltarAgora();
	}, opt);
	bFechar?.addEventListener('click', (ev) => {
		ev.stopPropagation();
		fechar(true);
	}, opt);
	window.addEventListener(
		'keydown',
		(ev) => {
			if (ev.key !== 'Escape' || !det.open) return;
			ev.preventDefault();
			ev.stopPropagation();
			ev.stopImmediatePropagation();
			fechar(true);
		},
		{ capture: true, signal: ac.signal },
	);
	document.addEventListener(
		'pointerdown',
		(ev) => {
			if (det.open && !(ev.target instanceof Node && raiz.contains(ev.target))) fechar(false);
		},
		opt,
	);
	det.addEventListener(
		'focusout',
		(ev) => {
			if (det.open && ev.relatedTarget instanceof Node && !det.contains(ev.relatedTarget)) fechar(false);
		},
		opt,
	);
	const aoExt = (ev: Event) => {
		const d = (ev as CustomEvent<DetalheDefinirHoraExterna>).detail;
		if (d && typeof d.hora === 'number' && Number.isFinite(d.hora)) {
			aplicar(d.hora, d.modo ?? 'manual', 'externo', Boolean(d.silencioso));
		}
	};
	raiz.addEventListener(EVENTO_DEFINIR_HORA_RELOGIO, aoExt, opt);
	window.addEventListener(EVENTO_DEFINIR_HORA_RELOGIO, aoExt, opt);

	syncExp();
	pintar();
	if (opcoes.emitirInicial) emitir('inicial');

	return {
		raiz,
		definirHora: (h, o) => {
			if (!off) aplicar(h, o?.modo ?? 'manual', 'externo', Boolean(o?.silencioso));
		},
		voltarAgora: () => {
			if (!off) voltarAgora();
		},
		obterHora: () => normalizarHora(hora),
		obterModo: () => modo,
		abrir,
		fechar,
		destruir() {
			if (off) return;
			off = true;
			fimArr();
			ac.abort();
		},
	};
}
