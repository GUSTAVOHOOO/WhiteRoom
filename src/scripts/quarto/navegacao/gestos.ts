import type * as THREE from 'three';
import type { IdObra, InstanciaVitrine } from '../vitrines';
import { escolherVitrinePorRaio } from './poses';
import type { ModoSabotagemNavegacao, NivelQuarto, PonteiroPreCarga } from './tipos';

export interface CallbacksGestosQuarto {
	camera: () => THREE.PerspectiveCamera;
	ativas: () => readonly InstanciaVitrine[];
	nivel: () => NivelQuarto;
	emViagem: () => boolean;
	sabotagem: () => ModoSabotagemNavegacao;
	aoArrastar: (dxPx: number, dyPx: number) => void;
	aoSoltarArrasto: () => void;
	aoHover: (obraId: IdObra | null) => void;
	aoClicar: (obraId: IdObra) => void;
	aoRoda: (direcao: 1 | -1) => void;
	aoSwipe: (direcao: 1 | -1) => void;
}

export interface ControladorGestosQuarto {
	assentou: () => void;
	absorverPonteirosPreCarga: (ponteiros: readonly PonteiroPreCarga[], emPinca: boolean) => void;
	pausar: () => void;
	retomar: () => void;
	destruir: () => void;
}

/**
 * Gerencia ponteiro, mouse, roda/trackpad (com trava contra inércia longa),
 * toque, swipe horizontal, `pointercancel` e preservação de pinça de 2 dedos.
 */
export function criarControladorGestos(
	superficie: HTMLElement,
	cb: CallbacksGestosQuarto,
): ControladorGestosQuarto {
	const ponteirosAtivos = new Map<number, { x: number; y: number }>();
	let pincaEmAndamento = false;
	let arrastoId: number | null = null;
	let arrastoTipo = 'mouse';
	let arrastoInicioX = 0;
	let arrastoInicioY = 0;
	let arrastoUltimoX = 0;
	let arrastoUltimoY = 0;
	let arrastoMoveu = false;
	let arrastoDePreCarga = false;

	// Estado da trava de roda / inércia de trackpad
	let gestoRodaAtivo = false;
	let ultimoEventoRodaMs = 0;
	let ultimoDeltaAbs = 0;
	let bloqueioRodaAteMs = 0;

	const capturarPonteiro = (pointerId: number): void => {
		try {
			superficie.setPointerCapture?.(pointerId);
		} catch {
			// Ignora ponteiros sintéticos ou já inativos
		}
	};

	const liberarCaptura = (pointerId: number): void => {
		try {
			if (superficie.hasPointerCapture?.(pointerId)) {
				superficie.releasePointerCapture(pointerId);
			}
		} catch {
			// Ignora ponteiro já liberado
		}
	};

	const atualizarCursor = (hoverId: IdObra | null): void => {
		if (arrastoId !== null && arrastoTipo !== 'touch' && cb.nivel() === 'quarto') {
			superficie.style.cursor = 'grabbing';
			return;
		}
		superficie.style.cursor = hoverId ? 'pointer' : cb.nivel() === 'quarto' ? 'grab' : 'default';
	};

	const onPointerDown = (ev: PointerEvent): void => {
		if (ev.pointerType === 'mouse' && ev.button !== 0) return;

		ponteirosAtivos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

		// Dois ou mais dedos: libera captura e entrega para a pinça nativa de zoom
		if (ponteirosAtivos.size >= 2) {
			pincaEmAndamento = true;
			if (arrastoId !== null) {
				liberarCaptura(arrastoId);
				arrastoId = null;
				arrastoDePreCarga = false;
				arrastoMoveu = false;
				cb.aoSoltarArrasto();
				atualizarCursor(null);
			}
			return;
		}

		pincaEmAndamento = false;
		arrastoId = ev.pointerId;
		arrastoTipo = ev.pointerType || 'mouse';
		arrastoInicioX = ev.clientX;
		arrastoInicioY = ev.clientY;
		arrastoUltimoX = ev.clientX;
		arrastoUltimoY = ev.clientY;
		arrastoMoveu = false;
		arrastoDePreCarga = false;
		if (arrastoTipo !== 'touch') capturarPonteiro(ev.pointerId);

		if (arrastoTipo !== 'touch' && cb.nivel() === 'quarto') {
			superficie.style.cursor = 'grabbing';
		}
	};

	const onWindowPointerDown = (ev: PointerEvent): void => {
		if (ev.pointerType === 'mouse' && ev.button !== 0) return;
		if (ponteirosAtivos.size === 0 || ponteirosAtivos.has(ev.pointerId)) return;
		ponteirosAtivos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
		pincaEmAndamento = true;
		if (arrastoId !== null) {
			liberarCaptura(arrastoId);
			arrastoId = null;
			arrastoDePreCarga = false;
			arrastoMoveu = false;
			cb.aoSoltarArrasto();
			atualizarCursor(null);
		}
	};

	const onPointerMove = (ev: PointerEvent): void => {
		if (ponteirosAtivos.has(ev.pointerId)) {
			ponteirosAtivos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
		}
		if (pincaEmAndamento || ponteirosAtivos.size >= 2) return;

		if (arrastoId === ev.pointerId) {
			const dxTot = ev.clientX - arrastoInicioX;
			const dyTot = ev.clientY - arrastoInicioY;
			if (Math.hypot(dxTot, dyTot) > (ev.pointerType === 'touch' ? 10 : 6)) {
				arrastoMoveu = true;
			}

			// Computador em visão geral: arrastar olha em volta
			if (ev.pointerType !== 'touch' && cb.nivel() === 'quarto' && !cb.emViagem()) {
				const dx = ev.clientX - arrastoUltimoX;
				const dy = ev.clientY - arrastoUltimoY;
				if (dx !== 0 || dy !== 0) cb.aoArrastar(dx, dy);
			}

			arrastoUltimoX = ev.clientX;
			arrastoUltimoY = ev.clientY;
			return;
		}

		// Hover com mouse/caneta quando não arrastando nem viajando
		if (ev.pointerType !== 'touch') {
			if (cb.emViagem()) {
				cb.aoHover(null);
				atualizarCursor(null);
				return;
			}
			const hit = escolherVitrinePorRaio(
				ev.clientX,
				ev.clientY,
				superficie.getBoundingClientRect(),
				cb.camera(),
				cb.ativas(),
			);
			cb.aoHover(hit);
			atualizarCursor(hit);
		}
	};

	const encerrarPonteiro = (ev: PointerEvent, cancelado: boolean): void => {
		liberarCaptura(ev.pointerId);
		const eraAtivo = ponteirosAtivos.delete(ev.pointerId);
		const eraPinca = pincaEmAndamento;
		if (ponteirosAtivos.size === 0) {
			pincaEmAndamento = false;
		}

		// Ignora pointerup cujo pointerdown não começou com a navegação ativa (ex.: toque que pulou a chegada)
		if (arrastoId !== ev.pointerId) {
			if (eraAtivo && ponteirosAtivos.size === 0) atualizarCursor(null);
			return;
		}
		arrastoId = null;
		const eraPreCarga = arrastoDePreCarga;
		arrastoDePreCarga = false;
		cb.aoSoltarArrasto();

		if (cancelado || eraPinca || ponteirosAtivos.size > 0) {
			arrastoMoveu = false;
			atualizarCursor(null);
			return;
		}

		const dxTot = ev.clientX - arrastoInicioX;
		const dyTot = ev.clientY - arrastoInicioY;

		// Celular: arrastar horizontalmente troca de Obra
		if (ev.pointerType === 'touch' && Math.abs(dxTot) > 36 && Math.abs(dxTot) > Math.abs(dyTot) * 1.2) {
			arrastoMoveu = false;
			cb.aoSwipe(dxTot < 0 ? 1 : -1);
			atualizarCursor(null);
			return;
		}

		// Clique ou toque simples
		const limiarClique = ev.pointerType === 'touch' ? 14 : 10;
		const alvoValido =
			ev.target === superficie ||
			(eraPreCarga &&
				!(
					ev.target instanceof Element &&
					ev.target.closest('header, [data-nav-voltar], [data-nav-barra-movel]')
				));
		if (!arrastoMoveu && alvoValido && Math.hypot(dxTot, dyTot) <= limiarClique) {
			const hit = escolherVitrinePorRaio(
				ev.clientX,
				ev.clientY,
				superficie.getBoundingClientRect(),
				cb.camera(),
				cb.ativas(),
			);
			if (hit) cb.aoClicar(hit);
			atualizarCursor(hit);
			return;
		}

		arrastoMoveu = false;
		atualizarCursor(null);
	};

	const onPointerUp = (ev: PointerEvent): void => encerrarPonteiro(ev, false);
	const onPointerCancel = (ev: PointerEvent): void => encerrarPonteiro(ev, true);
	const onLostPointerCapture = (ev: PointerEvent): void => {
		if (arrastoId === ev.pointerId || ponteirosAtivos.has(ev.pointerId)) {
			encerrarPonteiro(ev, true);
		}
	};
	const onWindowBlur = (): void => {
		if (arrastoId !== null) {
			liberarCaptura(arrastoId);
			arrastoId = null;
		}
		arrastoDePreCarga = false;
		arrastoMoveu = false;
		pincaEmAndamento = false;
		ponteirosAtivos.clear();
		cb.aoSoltarArrasto();
		cb.aoHover(null);
		atualizarCursor(null);
	};
	const onPointerLeave = (ev: PointerEvent): void => {
		if (ev.pointerType !== 'touch' && arrastoId === null) {
			cb.aoHover(null);
			atualizarCursor(null);
		}
	};

	const onWheel = (ev: WheelEvent): void => {
		ev.preventDefault();
		const mag = Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) ? ev.deltaY : ev.deltaX;
		const absMag = Math.abs(mag);
		const agora = performance.now();
		const gapMs = agora - ultimoEventoRodaMs;
		ultimoEventoRodaMs = agora;

		if (absMag < 1) return;

		// Sabotagem do gate: roda sem trava dispara em cada evento
		if (cb.sabotagem() === 'roda-sem-trava') {
			if (absMag >= 4) cb.aoRoda(mag > 0 ? 1 : -1);
			return;
		}

		// Durante a viagem, absorve toda a sequência de eventos do mesmo gesto
		if (cb.emViagem()) {
			gestoRodaAtivo = true;
			ultimoDeltaAbs = absMag;
			return;
		}

		// Após assentar: continua absorvendo a cauda de inércia contínua de trackpad
		if (gestoRodaAtivo) {
			const ehCaudaContinua = gapMs < 150 && absMag <= ultimoDeltaAbs * 1.45 + 6;
			if (agora < bloqueioRodaAteMs || ehCaudaContinua) {
				ultimoDeltaAbs = absMag;
				return;
			}
			gestoRodaAtivo = false;
		}

		if (absMag < 10) return;

		gestoRodaAtivo = true;
		ultimoDeltaAbs = absMag;
		bloqueioRodaAteMs = agora + 220;
		cb.aoRoda(mag > 0 ? 1 : -1);
	};

	let ac: AbortController | null = null;
	let destruido = false;

	const anexar = (): void => {
		if (destruido || ac) return;
		ac = new AbortController();
		const opt = { signal: ac.signal };
		superficie.addEventListener('pointerdown', onPointerDown, opt);
		superficie.addEventListener('pointermove', onPointerMove, opt);
		superficie.addEventListener('pointerup', onPointerUp, opt);
		superficie.addEventListener('pointercancel', onPointerCancel, opt);
		superficie.addEventListener('lostpointercapture', onLostPointerCapture, opt);
		superficie.addEventListener('pointerleave', onPointerLeave, opt);
		superficie.addEventListener('wheel', onWheel, { passive: false, signal: ac.signal });
		window.addEventListener('pointerdown', onWindowPointerDown, opt);
		window.addEventListener('pointerup', onPointerUp, opt);
		window.addEventListener('pointercancel', onPointerCancel, opt);
		window.addEventListener('blur', onWindowBlur, opt);
	};

	const absorverPonteirosPreCarga = (
		ponteiros: readonly PonteiroPreCarga[],
		emPinca: boolean,
	): void => {
		if (destruido || ponteiros.length === 0) return;
		for (const p of ponteiros) {
			ponteirosAtivos.set(p.id, { x: p.x, y: p.y });
		}
		if (emPinca || ponteirosAtivos.size >= 2) {
			pincaEmAndamento = true;
			if (arrastoId !== null) {
				liberarCaptura(arrastoId);
				arrastoId = null;
				arrastoDePreCarga = false;
				arrastoMoveu = false;
				cb.aoSoltarArrasto();
				atualizarCursor(null);
			}
			return;
		}
		const p = ponteiros[0];
		pincaEmAndamento = false;
		arrastoId = p.id;
		arrastoTipo = p.tipo || 'mouse';
		arrastoInicioX = p.x;
		arrastoInicioY = p.y;
		arrastoUltimoX = p.x;
		arrastoUltimoY = p.y;
		arrastoMoveu = false;
		arrastoDePreCarga = true;
	};

	const pausar = (): void => {
		ac?.abort();
		ac = null;
		const estavaArrastando = arrastoId !== null;
		if (arrastoId !== null) {
			liberarCaptura(arrastoId);
			arrastoId = null;
		}
		arrastoDePreCarga = false;
		arrastoMoveu = false;
		pincaEmAndamento = false;
		gestoRodaAtivo = false;
		ponteirosAtivos.clear();
		if (estavaArrastando) cb.aoSoltarArrasto();
		superficie.style.cursor = '';
	};

	const retomar = (): void => {
		if (destruido) return;
		anexar();
		atualizarCursor(null);
	};

	anexar();

	return {
		assentou() {
			bloqueioRodaAteMs = Math.max(bloqueioRodaAteMs, performance.now() + 200);
			if (ac) atualizarCursor(null);
		},
		absorverPonteirosPreCarga,
		pausar,
		retomar,
		destruir() {
			destruido = true;
			pausar();
		},
	};
}
