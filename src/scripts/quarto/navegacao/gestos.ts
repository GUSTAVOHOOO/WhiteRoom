import type * as THREE from 'three';
import type { IdObra, InstanciaVitrine } from '../vitrines';
import { escolherVitrinePorRaio } from './poses';
import type { ModoSabotagemNavegacao, NivelQuarto } from './tipos';

export interface CallbacksGestosQuarto {
	obterCamera: () => THREE.PerspectiveCamera;
	obterAtivas: () => readonly InstanciaVitrine[];
	obterNivel: () => NivelQuarto;
	estaEmMovimentoViagem: () => boolean;
	obterSabotagem: () => ModoSabotagemNavegacao;
	aoArrastarOlhar: (dxPx: number, dyPx: number) => void;
	aoEncerrarArrastoOlhar: () => void;
	aoMudarHover: (obraId: IdObra | null) => void;
	aoClicarVitrine: (obraId: IdObra) => void;
	aoTrocarObraRoda: (direcao: 1 | -1) => void;
	aoDeslizarObraToque: (direcao: 1 | -1) => void;
}

export interface ControladorGestosQuarto {
	notificarViagemAssentou: () => void;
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
		if (arrastoId !== null && arrastoTipo !== 'touch' && cb.obterNivel() === 'quarto') {
			superficie.style.cursor = 'grabbing';
			return;
		}
		if (hoverId) {
			superficie.style.cursor = 'pointer';
		} else if (cb.obterNivel() === 'quarto') {
			superficie.style.cursor = 'grab';
		} else {
			superficie.style.cursor = 'default';
		}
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
				arrastoMoveu = false;
				cb.aoEncerrarArrastoOlhar();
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
		capturarPonteiro(ev.pointerId);

		if (arrastoTipo !== 'touch' && cb.obterNivel() === 'quarto') {
			superficie.style.cursor = 'grabbing';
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
			const limiarMove = ev.pointerType === 'touch' ? 10 : 6;
			if (Math.hypot(dxTot, dyTot) > limiarMove) {
				arrastoMoveu = true;
			}

			// Computador em visão geral: arrastar olha em volta
			if (ev.pointerType !== 'touch' && cb.obterNivel() === 'quarto' && !cb.estaEmMovimentoViagem()) {
				const dx = ev.clientX - arrastoUltimoX;
				const dy = ev.clientY - arrastoUltimoY;
				if (dx !== 0 || dy !== 0) {
					cb.aoArrastarOlhar(dx, dy);
				}
			}

			arrastoUltimoX = ev.clientX;
			arrastoUltimoY = ev.clientY;
			return;
		}

		// Hover com mouse/caneta quando não arrastando nem viajando
		if (ev.pointerType !== 'touch') {
			if (cb.estaEmMovimentoViagem()) {
				cb.aoMudarHover(null);
				atualizarCursor(null);
				return;
			}
			const rect = superficie.getBoundingClientRect();
			const hit = escolherVitrinePorRaio(
				ev.clientX,
				ev.clientY,
				rect,
				cb.obterCamera(),
				cb.obterAtivas(),
			);
			cb.aoMudarHover(hit);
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
			if (eraAtivo && ponteirosAtivos.size === 0) {
				atualizarCursor(null);
			}
			return;
		}
		arrastoId = null;
		cb.aoEncerrarArrastoOlhar();

		if (cancelado || eraPinca || ponteirosAtivos.size > 0) {
			arrastoMoveu = false;
			atualizarCursor(null);
			return;
		}

		const dxTot = ev.clientX - arrastoInicioX;
		const dyTot = ev.clientY - arrastoInicioY;

		// Celular: arrastar horizontalmente troca de Obra
		if (
			ev.pointerType === 'touch' &&
			Math.abs(dxTot) > 36 &&
			Math.abs(dxTot) > Math.abs(dyTot) * 1.2
		) {
			arrastoMoveu = false;
			const dir: 1 | -1 = dxTot < 0 ? 1 : -1;
			cb.aoDeslizarObraToque(dir);
			atualizarCursor(null);
			return;
		}

		// Clique ou toque simples
		const limiarClique = ev.pointerType === 'touch' ? 14 : 10;
		if (!arrastoMoveu && ev.target === superficie && Math.hypot(dxTot, dyTot) <= limiarClique) {
			const rect = superficie.getBoundingClientRect();
			const hit = escolherVitrinePorRaio(
				ev.clientX,
				ev.clientY,
				rect,
				cb.obterCamera(),
				cb.obterAtivas(),
			);
			if (hit) {
				cb.aoClicarVitrine(hit);
			}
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
		arrastoMoveu = false;
		pincaEmAndamento = false;
		ponteirosAtivos.clear();
		cb.aoEncerrarArrastoOlhar();
		cb.aoMudarHover(null);
		atualizarCursor(null);
	};
	const onPointerLeave = (ev: PointerEvent): void => {
		if (ev.pointerType !== 'touch' && arrastoId === null) {
			cb.aoMudarHover(null);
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
		if (cb.obterSabotagem() === 'roda-sem-trava') {
			if (absMag >= 4) {
				cb.aoTrocarObraRoda(mag > 0 ? 1 : -1);
			}
			return;
		}

		// Durante a viagem, absorve toda a sequência de eventos do mesmo gesto
		if (cb.estaEmMovimentoViagem()) {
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
		cb.aoTrocarObraRoda(mag > 0 ? 1 : -1);
	};

	superficie.addEventListener('pointerdown', onPointerDown);
	superficie.addEventListener('pointermove', onPointerMove);
	superficie.addEventListener('pointerup', onPointerUp);
	superficie.addEventListener('pointercancel', onPointerCancel);
	superficie.addEventListener('lostpointercapture', onLostPointerCapture);
	superficie.addEventListener('pointerleave', onPointerLeave);
	superficie.addEventListener('wheel', onWheel, { passive: false });
	window.addEventListener('pointerup', onPointerUp);
	window.addEventListener('pointercancel', onPointerCancel);
	window.addEventListener('blur', onWindowBlur);

	return {
		notificarViagemAssentou() {
			bloqueioRodaAteMs = Math.max(bloqueioRodaAteMs, performance.now() + 200);
			atualizarCursor(null);
		},
		destruir() {
			if (arrastoId !== null) {
				liberarCaptura(arrastoId);
				arrastoId = null;
			}
			superficie.removeEventListener('pointerdown', onPointerDown);
			superficie.removeEventListener('pointermove', onPointerMove);
			superficie.removeEventListener('pointerup', onPointerUp);
			superficie.removeEventListener('pointercancel', onPointerCancel);
			superficie.removeEventListener('lostpointercapture', onLostPointerCapture);
			superficie.removeEventListener('pointerleave', onPointerLeave);
			superficie.removeEventListener('wheel', onWheel);
			window.removeEventListener('pointerup', onPointerUp);
			window.removeEventListener('pointercancel', onPointerCancel);
			window.removeEventListener('blur', onWindowBlur);
			ponteirosAtivos.clear();
		},
	};
}
