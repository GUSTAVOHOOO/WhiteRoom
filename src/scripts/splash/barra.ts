import gsap from 'gsap';

export const LIMIAR_EXIBIR_BARRA_MS = 150;
export const TEMPO_MINIMO_BARRA_MS = 500;
export const PAUSA_100_BARRA_MS = 80;
export const DURACAO_FADE_ENTRADA_BARRA_S = 0.12;
export const DURACAO_FADE_SAIDA_BARRA_S = 0.2;

export type FaseBarra = 'oculta' | 'visivel' | 'saindo' | 'encerrada';

export interface MetricasBarra {
	foiExibida: boolean;
	tExibiuMs: number | null;
	tFimMs: number | null;
	duracaoVisivelMs: number | null;
	progressoAtual: number;
	porcentagemAtual: number;
	fase: FaseBarra;
}

export interface BarraCarregamento {
	iniciar(inicioReferenciaMs?: number): void;
	atualizarProgresso(marcoReal: number, tetoCreep?: number): void;
	concluir(): Promise<void>;
	pausar(): void;
	ocultarImediatamente(): void;
	estaVisivel(): boolean;
	obterMetricas(): MetricasBarra;
	destruir(): void;
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export function aplicarVisualBarraNoDom(
	barraEl: HTMLElement,
	progresso: number,
	porcentagem: number,
	fase: FaseBarra,
	visivel: boolean,
	preenchimentoEl?: HTMLElement | null,
	pctEl?: HTMLElement | null,
): void {
	const p = clamp(progresso, 0, 100);
	const pct = clamp(Math.round(porcentagem), 0, 100);
	const fill = preenchimentoEl !== undefined ? preenchimentoEl : barraEl.querySelector<HTMLElement>('[data-barra-preenchimento]');
	const pctNode = pctEl !== undefined ? pctEl : barraEl.querySelector<HTMLElement>('[data-barra-porcentagem]');
	if (fill) fill.style.transform = `scaleX(${(p / 100).toFixed(5)})`;
	if (pctNode) pctNode.textContent = `${pct}%`;
	barraEl.setAttribute('aria-valuenow', String(pct));
	const d = barraEl.dataset;
	d.barraProgresso = p.toFixed(2);
	d.barraPct = String(pct);
	d.barraVisivel = visivel ? '1' : '0';
	d.barraFase = fase;
}

export function criarBarraCarregamento(overlayEl: HTMLElement, opcoes?: { reduzida?: boolean }): BarraCarregamento {
	const barraEl = overlayEl.querySelector<HTMLElement>('[data-splash-barra]');
	const fillEl = barraEl?.querySelector<HTMLElement>('[data-barra-preenchimento]') ?? null;
	const pctEl = barraEl?.querySelector<HTMLElement>('[data-barra-porcentagem]') ?? null;
	const reduzida = opcoes?.reduzida === true;

	let destruida = false;
	let pausada = false;
	let foiExibida = false;
	let visivel = false;
	let fase: FaseBarra = 'oculta';
	let marcoReal = 0;
	let tetoCreep = 0;
	let tudoPronto = false;
	let progressoExibido = 0;
	let porcentagemExibida = 0;
	let tExibiuMs: number | null = null;
	let tFimMs: number | null = null;
	let timerExibir: number | null = null;
	let timerPausa100: number | null = null;
	let rafId = 0;
	let ultimoTickMs = 0;
	let sweepInicioMs = 0;
	let sweepDuracaoMs = 220;
	let sweepProgressoBase = 0;
	let tweenBarra: gsap.core.Tween | null = null;
	let promessaConclusao: Promise<void> | null = null;
	let resolverConclusao: (() => void) | null = null;

	const resolverSePendente = (): void => {
		const r = resolverConclusao;
		resolverConclusao = null;
		r?.();
	};

	const limparTimersERaf = (): void => {
		if (timerExibir !== null) {
			clearTimeout(timerExibir);
			timerExibir = null;
		}
		if (timerPausa100 !== null) {
			clearTimeout(timerPausa100);
			timerPausa100 = null;
		}
		if (rafId) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
	};

	const sincronizarDom = (): void => {
		if (barraEl) aplicarVisualBarraNoDom(barraEl, progressoExibido, porcentagemExibida, fase, visivel, fillEl, pctEl);
	};

	const avancarValor = (novoProgresso: number): void => {
		const c = Math.max(progressoExibido, Math.min(tudoPronto ? 100 : 95, novoProgresso));
		progressoExibido = c;
		porcentagemExibida = Math.max(
			porcentagemExibida,
			tudoPronto && c >= 99.5 ? 100 : Math.min(99, Math.floor(c + 1e-6)),
		);
		sincronizarDom();
	};

	const esconderDom = (): void => {
		visivel = false;
		fase = 'encerrada';
		if (barraEl) {
			barraEl.style.opacity = '0';
			barraEl.style.visibility = 'hidden';
		}
		sincronizarDom();
		resolverSePendente();
	};

	const encerrarVisibilidadeBarra = (): void => {
		if (destruida) return;
		tFimMs = performance.now();
		esconderDom();
	};

	const iniciarSaida = (): void => {
		if (destruida || pausada) return;
		limparTimersERaf();
		progressoExibido = porcentagemExibida = 100;
		sincronizarDom();
		const dec = tExibiuMs !== null ? performance.now() - tExibiuMs : TEMPO_MINIMO_BARRA_MS;
		const espera = Math.max(reduzida ? 0 : PAUSA_100_BARRA_MS, TEMPO_MINIMO_BARRA_MS - dec);
		timerPausa100 = setTimeout(() => {
			timerPausa100 = null;
			if (destruida || pausada) return;
			if (!barraEl || reduzida) return encerrarVisibilidadeBarra();
			fase = 'saindo';
			sincronizarDom();
			tweenBarra?.kill();
			tweenBarra = gsap.to(barraEl, {
				opacity: 0,
				duration: DURACAO_FADE_SAIDA_BARRA_S,
				ease: 'power2.out',
				onComplete: () => {
					tweenBarra = null;
					encerrarVisibilidadeBarra();
				},
			});
		}, espera);
	};

	const tick = (agora: number): void => {
		rafId = 0;
		if (destruida || pausada || !visivel) return;
		const dt = ultimoTickMs > 0 ? clamp((agora - ultimoTickMs) / 1000, 0.001, 0.05) : 0.016;
		ultimoTickMs = agora;

		if (tudoPronto) {
			const t = sweepDuracaoMs > 0 ? clamp((agora - sweepInicioMs) / sweepDuracaoMs, 0, 1) : 1;
			avancarValor(sweepProgressoBase + (100 - sweepProgressoBase) * (1 - (1 - t) * (1 - t)));
			if (t >= 1 || progressoExibido >= 99.95) return iniciarSaida();
		} else if (progressoExibido < marcoReal) {
			const falta = marcoReal - progressoExibido;
			avancarValor(progressoExibido + Math.min(falta, clamp(falta * (1 - Math.exp(-3.4 * dt)), 16 * dt, 55 * dt)));
		} else if (progressoExibido < tetoCreep) {
			avancarValor(progressoExibido + (tetoCreep - progressoExibido) * (1 - Math.exp(-0.55 * dt)));
		}
		rafId = requestAnimationFrame(tick);
	};

	const exibir = (): void => {
		if (destruida || pausada || foiExibida || tudoPronto || !barraEl) return;
		foiExibida = visivel = true;
		fase = 'visivel';
		tExibiuMs = performance.now();
		barraEl.style.visibility = 'visible';
		if (reduzida) {
			barraEl.style.opacity = '1';
			return avancarValor(marcoReal);
		}
		barraEl.style.opacity = '0';
		sincronizarDom();
		tweenBarra?.kill();
		tweenBarra = gsap.to(barraEl, {
			opacity: 1,
			duration: DURACAO_FADE_ENTRADA_BARRA_S,
			ease: 'power1.out',
			onComplete: () => {
				tweenBarra = null;
			},
		});
		ultimoTickMs = tExibiuMs;
		rafId = requestAnimationFrame(tick);
	};

	const pausar = (): void => {
		pausada = true;
		limparTimersERaf();
		tweenBarra?.kill();
		tweenBarra = null;
		resolverSePendente();
	};

	const ocultarImediatamente = (): void => {
		pausar();
		if (tExibiuMs !== null && tFimMs === null) tFimMs = performance.now();
		esconderDom();
	};

	return {
		iniciar(inicioReferenciaMs) {
			if (destruida || !barraEl || foiExibida || tudoPronto) return;
			sincronizarDom();
			const dec = inicioReferenciaMs !== undefined ? Math.max(0, performance.now() - inicioReferenciaMs) : 0;
			const atraso = Math.max(0, LIMIAR_EXIBIR_BARRA_MS - dec);
			if (!atraso) return exibir();
			timerExibir = setTimeout(() => {
				timerExibir = null;
				exibir();
			}, atraso);
		},
		atualizarProgresso(novoMarco, novoTetoCreep) {
			if (destruida) return;
			marcoReal = Math.max(marcoReal, clamp(novoMarco, 0, 100));
			const pad = marcoReal >= 100 ? 100 : Math.min(94, marcoReal + 36);
			tetoCreep = Math.max(tetoCreep, novoTetoCreep !== undefined ? clamp(novoTetoCreep, marcoReal, 95) : pad);
			if (reduzida && visivel && !pausada && !tudoPronto) avancarValor(marcoReal);
		},
		concluir() {
			if (promessaConclusao) return promessaConclusao;
			tudoPronto = true;
			marcoReal = tetoCreep = 100;
			if (timerExibir !== null) {
				clearTimeout(timerExibir);
				timerExibir = null;
			}
			if (!foiExibida || !barraEl || destruida || pausada) {
				fase = 'encerrada';
				visivel = false;
				sincronizarDom();
				return (promessaConclusao = Promise.resolve());
			}
			promessaConclusao = new Promise<void>((r) => (resolverConclusao = r));
			if (reduzida) {
				avancarValor(100);
				iniciarSaida();
				return promessaConclusao;
			}
			const agora = performance.now();
			const faltaMin = Math.max(0, TEMPO_MINIMO_BARRA_MS - (tExibiuMs !== null ? agora - tExibiuMs : 0));
			sweepInicioMs = agora;
			sweepProgressoBase = progressoExibido;
			sweepDuracaoMs = clamp(faltaMin > 100 ? faltaMin - PAUSA_100_BARRA_MS : 240, 200, 340);
			if (!rafId) {
				ultimoTickMs = agora;
				rafId = requestAnimationFrame(tick);
			}
			return promessaConclusao;
		},
		pausar,
		ocultarImediatamente,
		estaVisivel: () => visivel,
		obterMetricas: () => ({
			foiExibida,
			tExibiuMs,
			tFimMs,
			duracaoVisivelMs: tExibiuMs !== null ? Number(((tFimMs ?? performance.now()) - tExibiuMs).toFixed(1)) : null,
			progressoAtual: Number(progressoExibido.toFixed(2)),
			porcentagemAtual: porcentagemExibida,
			fase,
		}),
		destruir() {
			if (destruida) return;
			destruida = true;
			ocultarImediatamente();
		},
	};
}
