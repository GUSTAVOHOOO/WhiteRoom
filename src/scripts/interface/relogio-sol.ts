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

const ROTULOS_CLIMA: Record<NomeClimaHora, string> = {
	manha: 'Manhã',
	'meio-dia': 'Meio-dia',
	'fim-de-tarde': 'Fim de tarde',
	noite: 'Noite',
};

const PASSO_TECLADO_H = 0.25; // 15 min
const PASSO_TECLADO_GRANDE_H = 1.0; // 1 h (Shift)
const PASSO_PAGINA_H = 2.0; // PageUp / PageDown

function limitarSlider(hora: number): number {
	if (!Number.isFinite(hora)) return 12.5;
	return Math.max(0, Math.min(24, hora));
}

function quantizarMinuto(hora: number): number {
	return Math.round(limitarSlider(hora) * 60) / 60;
}

/**
 * Inicializa o componente isolado `RelogioSol.astro`:
 * - Revela o controle (invisível sem JS via atributo `hidden`).
 * - Opera por ponteiro (arraste contínuo 0..24) e teclado (`role="slider"`).
 * - Emite `wr:relogio-hora` e `wr:relogio-arraste`; recebe `wr:relogio-definir-hora`.
 * - Não conhece palco, Three.js ou cena do Quarto.
 */
export function iniciarRelogioSol(
	opcoes: OpcoesIniciarRelogioSol = {},
): ControladorRelogioSol | null {
	const raiz =
		opcoes.raiz ?? document.querySelector<HTMLDetailsElement>('[data-relogio-sol]');
	if (!raiz) return null;

	const detailsEl = raiz instanceof HTMLDetailsElement ? raiz : raiz.querySelector('details');
	const gatilhoEl = raiz.querySelector<HTMLElement>('[data-relogio-gatilho]');
	const painelEl = raiz.querySelector<HTMLElement>('[data-relogio-sol-painel]');
	const sliderEl = raiz.querySelector<HTMLElement>('[data-relogio-slider]');
	const indicadorEl = raiz.querySelector<HTMLElement>('[data-relogio-indicador]');
	const textoGatilhoEl = raiz.querySelector<HTMLElement>('[data-relogio-hora-curta]');
	const leituraHoraEl = raiz.querySelector<HTMLElement>('[data-relogio-hora-leitura]');
	const leituraClimaEl = raiz.querySelector<HTMLElement>('[data-relogio-clima-leitura]');
	const agoraBtn = raiz.querySelector<HTMLButtonElement>('[data-relogio-agora]');
	const fecharBtn = raiz.querySelector<HTMLButtonElement>('[data-relogio-fechar]');
	const pontoIconeEl = raiz.querySelector<SVGCircleElement>('[data-relogio-icone-ponto]');

	if (!detailsEl || !gatilhoEl || !painelEl || !sliderEl) return null;

	// Torna visível somente com JS ativo ("sem JS invisível")
	raiz.hidden = false;
	raiz.dataset.relogioPronto = '1';

	let horaSlider = quantizarMinuto(
		opcoes.horaInicial !== undefined ? opcoes.horaInicial : obterHoraDoRelogio(),
	);
	let modo: ModoHoraRelogio = opcoes.modoInicial ?? (opcoes.horaInicial !== undefined ? 'manual' : 'real');
	let arrastando = false;
	let pointerIdAtivo: number | null = null;
	let destruido = false;

	const ac = new AbortController();
	const { signal } = ac;

	const sincronizarExpanded = (): void => {
		gatilhoEl.setAttribute('aria-expanded', detailsEl.open ? 'true' : 'false');
	};

	const atualizarVisual = (): void => {
		const hNorm = normalizarHora(horaSlider);
		const horaTexto = formatarHora(hNorm);
		const clima = classificarClimaHora(hNorm);
		const rotuloClima = ROTULOS_CLIMA[clima];
		const fracao = limitarSlider(horaSlider) / 24;
		const ehNoite = clima === 'noite';

		raiz.dataset.relogioModo = modo;
		raiz.dataset.relogioClima = clima;

		if (textoGatilhoEl) textoGatilhoEl.textContent = horaTexto;
		if (leituraHoraEl) leituraHoraEl.textContent = horaTexto;
		if (leituraClimaEl) leituraClimaEl.textContent = rotuloClima;

		if (indicadorEl) {
			indicadorEl.style.left = `${(fracao * 100).toFixed(3)}%`;
			indicadorEl.dataset.noite = ehNoite ? '1' : '0';
		}

		// Move o ponto solar/lunar no ícone de linha fina (semicírculo sobre horizonte)
		if (pontoIconeEl) {
			const ang = Math.PI - fracao * Math.PI;
			const cx = 9 + Math.cos(ang) * 5.2;
			const cy = 11.2 - Math.sin(ang) * 5.2;
			pontoIconeEl.setAttribute('cx', cx.toFixed(2));
			pontoIconeEl.setAttribute('cy', cy.toFixed(2));
			pontoIconeEl.setAttribute('fill', ehNoite ? 'currentColor' : 'var(--color-papel, #fafaf8)');
		}

		sliderEl.setAttribute('aria-valuenow', Number(limitarSlider(horaSlider).toFixed(2)).toString());
		sliderEl.setAttribute('aria-valuetext', `${horaTexto}, ${rotuloClima}`);
		gatilhoEl.setAttribute(
			'aria-label',
			`Relógio de sol: ${horaTexto}, ${rotuloClima}${modo === 'real' ? ' (hora real)' : ''}`,
		);

		if (agoraBtn) {
			agoraBtn.setAttribute('aria-pressed', modo === 'real' ? 'true' : 'false');
			agoraBtn.dataset.ativo = modo === 'real' ? '1' : '0';
		}
	};

	const emitirHora = (origem: OrigemHoraRelogio): void => {
		const hNorm = normalizarHora(horaSlider);
		const detalhe: DetalheEventoHoraRelogio = {
			hora: hNorm,
			horaTexto: formatarHora(hNorm),
			clima: classificarClimaHora(hNorm),
			modo,
			origem,
			arrastando,
		};
		raiz.dispatchEvent(new CustomEvent<DetalheEventoHoraRelogio>(EVENTO_HORA_RELOGIO, { detail: detalhe, bubbles: true }));
	};

	const emitirArraste = (ativo: boolean): void => {
		const detalhe: DetalheEventoArrasteRelogio = {
			ativo,
			hora: normalizarHora(horaSlider),
		};
		raiz.dispatchEvent(
			new CustomEvent<DetalheEventoArrasteRelogio>(EVENTO_ARRASTE_RELOGIO, { detail: detalhe, bubbles: true }),
		);
	};

	const aplicarNovaHora = (
		novaHora: number,
		novoModo: ModoHoraRelogio,
		origem: OrigemHoraRelogio,
		silencioso = false,
	): void => {
		const quantizada = quantizarMinuto(novaHora);
		const mudou = Math.abs(quantizada - horaSlider) > 1e-5 || novoModo !== modo;
		horaSlider = quantizada;
		modo = novoModo;
		atualizarVisual();
		if (!silencioso && (mudou || origem === 'agora' || !arrastando)) {
			emitirHora(origem);
		}
	};

	const horaDoPonteiro = (clientX: number): number => {
		const rect = sliderEl.getBoundingClientRect();
		if (rect.width <= 1) return horaSlider;
		const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
		return quantizarMinuto(frac * 24);
	};

	const fechar = (devolverFoco = false): void => {
		if (!detailsEl.open) return;
		detailsEl.open = false;
		sincronizarExpanded();
		if (devolverFoco) {
			gatilhoEl.focus({ preventScroll: true });
		}
	};

	const abrir = (): void => {
		if (!detailsEl.open) {
			detailsEl.open = true;
			sincronizarExpanded();
		}
	};

	const voltarAgora = (): void => {
		const hReal = obterHoraDoRelogio();
		aplicarNovaHora(hReal, 'real', 'agora', false);
	};

	const encerrarArraste = (ev?: PointerEvent): void => {
		if (!arrastando) return;
		if (ev && pointerIdAtivo !== null && ev.pointerId !== pointerIdAtivo) return;
		const pid = pointerIdAtivo;
		arrastando = false;
		pointerIdAtivo = null;
		sliderEl.dataset.arrastando = '0';
		if (pid !== null && sliderEl.hasPointerCapture?.(pid)) {
			try {
				sliderEl.releasePointerCapture(pid);
			} catch {
				// ignora se já solto
			}
		}
		emitirHora('arraste');
		emitirArraste(false);
	};

	detailsEl.addEventListener(
		'toggle',
		() => {
			sincronizarExpanded();
			if (detailsEl.open) {
				// Fecha Menu de Obras se estiver aberto para não sobrepor popovers no celular
				const menu = document.querySelector<HTMLDetailsElement>('[data-menu-obras][open]');
				if (menu) menu.open = false;
			}
		},
		{ signal },
	);

	gatilhoEl.addEventListener(
		'keydown',
		(ev) => {
			if (ev.key === 'ArrowDown' || ev.key === 'Enter' || ev.key === ' ') {
				if (!detailsEl.open) {
					ev.preventDefault();
					ev.stopPropagation();
					abrir();
					sliderEl.focus({ preventScroll: true });
				}
			}
		},
		{ signal },
	);

	sliderEl.addEventListener(
		'pointerdown',
		(ev) => {
			if (ev.pointerType === 'mouse' && ev.button !== 0) return;
			ev.preventDefault();
			ev.stopPropagation();
			sliderEl.focus({ preventScroll: true });
			arrastando = true;
			pointerIdAtivo = ev.pointerId;
			sliderEl.dataset.arrastando = '1';
			try {
				sliderEl.setPointerCapture(ev.pointerId);
			} catch {
				// ignora em ponteiros sintéticos sem captura
			}
			emitirArraste(true);
			aplicarNovaHora(horaDoPonteiro(ev.clientX), 'manual', 'arraste', false);
		},
		{ signal },
	);

	sliderEl.addEventListener(
		'pointermove',
		(ev) => {
			if (!arrastando || (pointerIdAtivo !== null && ev.pointerId !== pointerIdAtivo)) return;
			ev.preventDefault();
			ev.stopPropagation();
			aplicarNovaHora(horaDoPonteiro(ev.clientX), 'manual', 'arraste', false);
		},
		{ signal },
	);

	sliderEl.addEventListener('pointerup', encerrarArraste, { signal });
	sliderEl.addEventListener('pointercancel', encerrarArraste, { signal });
	sliderEl.addEventListener('lostpointercapture', () => encerrarArraste(), { signal });

	sliderEl.addEventListener(
		'keydown',
		(ev) => {
			const passo = ev.shiftKey ? PASSO_TECLADO_GRANDE_H : PASSO_TECLADO_H;
			let proximo: number | null = null;
			if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') {
				proximo = limitarSlider(horaSlider + passo);
			} else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') {
				proximo = limitarSlider(horaSlider - passo);
			} else if (ev.key === 'PageUp') {
				proximo = limitarSlider(horaSlider + PASSO_PAGINA_H);
			} else if (ev.key === 'PageDown') {
				proximo = limitarSlider(horaSlider - PASSO_PAGINA_H);
			} else if (ev.key === 'Home') {
				proximo = 0;
			} else if (ev.key === 'End') {
				proximo = 24;
			}
			if (proximo === null) return;
			ev.preventDefault();
			ev.stopPropagation();
			aplicarNovaHora(proximo, 'manual', 'teclado', false);
		},
		{ signal },
	);

	agoraBtn?.addEventListener(
		'click',
		(ev) => {
			ev.stopPropagation();
			voltarAgora();
		},
		{ signal },
	);

	fecharBtn?.addEventListener(
		'click',
		(ev) => {
			ev.stopPropagation();
			fechar(true);
		},
		{ signal },
	);

	// Fecha com Esc (captura para não acionar o voltar da Q4/Q5)
	window.addEventListener(
		'keydown',
		(ev) => {
			if (ev.key !== 'Escape' || !detailsEl.open) return;
			ev.preventDefault();
			ev.stopPropagation();
			ev.stopImmediatePropagation();
			fechar(true);
		},
		{ capture: true, signal },
	);

	// Fecha ao clicar fora
	document.addEventListener(
		'pointerdown',
		(ev) => {
			if (!detailsEl.open) return;
			const alvo = ev.target as Node | null;
			if (alvo && raiz.contains(alvo)) return;
			fechar(false);
		},
		{ signal },
	);

	// Fecha ao perder foco para fora do componente
	detailsEl.addEventListener(
		'focusout',
		(ev) => {
			if (!detailsEl.open) return;
			const destino = ev.relatedTarget as Node | null;
			if (destino && !detailsEl.contains(destino)) {
				fechar(false);
			}
		},
		{ signal },
	);

	// Recebe hora externa por evento (acoplamento desacoplado do palco)
	const aoDefinirExterno = (ev: Event): void => {
		const det = (ev as CustomEvent<DetalheDefinirHoraExterna>).detail;
		if (!det || typeof det.hora !== 'number' || !Number.isFinite(det.hora)) return;
		aplicarNovaHora(det.hora, det.modo ?? 'manual', 'externo', Boolean(det.silencioso));
	};
	raiz.addEventListener(EVENTO_DEFINIR_HORA_RELOGIO, aoDefinirExterno, { signal });
	window.addEventListener(EVENTO_DEFINIR_HORA_RELOGIO, aoDefinirExterno, { signal });

	sincronizarExpanded();
	atualizarVisual();
	if (opcoes.emitirInicial) {
		emitirHora('inicial');
	}

	return {
		raiz,
		definirHora(hora, opts) {
			if (destruido) return;
			aplicarNovaHora(hora, opts?.modo ?? 'manual', 'externo', Boolean(opts?.silencioso));
		},
		voltarAgora() {
			if (destruido) return;
			voltarAgora();
		},
		obterHora: () => normalizarHora(horaSlider),
		obterModo: () => modo,
		abrir,
		fechar,
		destruir() {
			if (destruido) return;
			destruido = true;
			encerrarArraste();
			ac.abort();
		},
	};
}
