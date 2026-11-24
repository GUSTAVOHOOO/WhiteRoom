import {
	type AmostrasPlanosTela,
	criarCenaP1,
	type CenaP1,
	type MetricaSalaELuzP1,
	type MetricaTrocaProjecao,
	type ResumoTelemetriaP1,
	type SondasPenumbraTela,
} from './cena-p1';
import {
	lerConfigUrlP1,
	type ModoBordaSombraP1,
	type ModoCameraP1,
	type ModoProjetorP1,
	type ModoSalaP1,
	PARAMETROS_P1,
} from './parametros';

export interface ApiDebugP1 {
	seek: (tSeg: number) => void;
	setCameraMode: (modo: ModoCameraP1) => void;
	setRoomMode: (sala: ModoSalaP1) => void;
	setShadowEdge: (borda: ModoBordaSombraP1) => void;
	setProjector: (projetor: ModoProjetorP1) => void;
	setVitrines: (visiveis: boolean) => void;
	skip: () => Promise<number>;
	replay: () => void;
	getState: () => {
		t: number;
		fovGraus: number;
		pitchGraus: number;
		yawGraus: number;
		rollGraus: number;
		pos: { x: number; y: number; z: number };
		near: number;
		far: number;
		folgaSolidos: number;
		opacidadeHlr: number;
		opacidadeLine2: number;
		fatorEspessuraLine2: number;
		opacidadePiso: number;
		expansaoSala: number;
		modoCamera: ModoCameraP1;
		sala: ModoSalaP1;
		borda: ModoBordaSombraP1;
		projetor: ModoProjetorP1;
		vitrines: boolean;
		movimentoReduzido: boolean;
		cameraMoveuEmReduzido: boolean;
		concluida: boolean;
		pulando: boolean;
		ultimoPularMs: number | null;
	};
	getOrthoVsPerspError: () => MetricaTrocaProjecao;
	sampleTelemetry: (numAmostras?: number) => ResumoTelemetriaP1;
	measureRoomAndLight: () => MetricaSalaELuzP1;
	getPlaneSamplePoints: (tSeg: number) => AmostrasPlanosTela;
	getPenumbraProbes: () => SondasPenumbraTela;
}

declare global {
	interface Window {
		__wrP1?: ApiDebugP1;
	}
}

const ROTULO_SALA: Record<ModoSalaP1, string> = {
	mista: 'Sala: Mista',
	planta: 'Sala: Planta',
	menor: 'Sala: Menor',
	cubo: 'Sala: Cubo',
};

const PROXIMA_SALA: Record<ModoSalaP1, ModoSalaP1> = {
	mista: 'planta',
	planta: 'menor',
	menor: 'cubo',
	cubo: 'mista',
};

export function iniciarPrototipoP1(): void {
	const palco = document.querySelector<HTMLElement>('[data-p1-palco]');
	const camadaCena = document.querySelector<HTMLElement>('[data-p1-camada]');
	const canvas = document.querySelector<HTMLCanvasElement>('[data-p1-canvas]');
	const svgLinhas = document.querySelector<SVGSVGElement>('[data-p1-linhas]');
	const barraControles = document.querySelector<HTMLElement>('[data-p1-controles]');
	const btnRepetir = document.querySelector<HTMLButtonElement>('[data-p1-repetir]');
	const btnPular = document.querySelector<HTMLButtonElement>('[data-p1-pular]');
	const btnSala = document.querySelector<HTMLButtonElement>('[data-p1-sala]');
	const btnBorda = document.querySelector<HTMLButtonElement>('[data-p1-borda]');
	const btnProjetor = document.querySelector<HTMLButtonElement>('[data-p1-projetor]');
	const btnVitrines = document.querySelector<HTMLButtonElement>('[data-p1-vitrines]');
	const sliderTempo = document.querySelector<HTMLInputElement>('[data-p1-slider]');
	const labelTempo = document.querySelector<HTMLElement>('[data-p1-tempo]');

	if (!palco || !camadaCena || !canvas || !svgLinhas) {
		throw new Error('Elementos base do protótipo P1 não encontrados no DOM.');
	}

	const config = lerConfigUrlP1();
	const mediaReduzido = window.matchMedia('(prefers-reduced-motion: reduce)');
	const movimentoReduzidoAtivo = (): boolean => config.reduzidoForcado || mediaReduzido.matches;

	if (config.semUi && barraControles) {
		barraControles.style.display = 'none';
	}

	const cena: CenaP1 = criarCenaP1(canvas, svgLinhas);
	cena.definirSala(config.sala);
	cena.definirBordaSombra(config.borda);
	cena.definirProjetor(config.projetor);
	cena.definirVitrines(config.vitrines);
	cena.definirModoCamera(config.modoCamera);

	let rafId = 0;
	let timerEsperaId = 0;
	let reproduzindo = false;
	let concluida = false;
	let pulando = false;
	let inicioAnimMs = 0;
	let tInicioReproducao = 0;
	let tempoAtual = config.tempoInicial ?? 0;
	let ultimoPularMs: number | null = null;
	let cameraMoveuEmReduzido = false;
	let resolverPularAtual: ((ms: number) => void) | null = null;

	const atualizarUi = (tSeg: number): void => {
		if (sliderTempo) {
			sliderTempo.value = tSeg.toFixed(3);
		}
		if (labelTempo) {
			labelTempo.textContent = `${tSeg.toFixed(2).replace('.', ',')} s / ${PARAMETROS_P1.duracaoEntradaS.toFixed(1).replace('.', ',')} s`;
		}
		const st = cena.obterEstado();
		if (btnSala) {
			btnSala.textContent = ROTULO_SALA[st.sala];
			btnSala.setAttribute('aria-pressed', String(st.sala !== 'mista'));
		}
		if (btnBorda) {
			btnBorda.textContent = st.borda === 'dura' ? 'Borda: Dura' : 'Borda: Macia';
			btnBorda.setAttribute('aria-pressed', String(st.borda === 'dura'));
		}
		if (btnProjetor) {
			btnProjetor.textContent = st.projetor === 'espesso' ? 'Proj.: Espesso' : 'Proj.: Fino';
			btnProjetor.setAttribute('aria-pressed', String(st.projetor === 'espesso'));
		}
		if (btnVitrines) {
			btnVitrines.setAttribute('aria-pressed', String(st.vitrines));
		}
		if (btnPular) {
			btnPular.disabled = concluida && tempoAtual >= PARAMETROS_P1.duracaoEntradaS - 1e-4;
		}
	};

	const cancelarAgendamentos = (): void => {
		if (rafId) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
		if (timerEsperaId) {
			window.clearTimeout(timerEsperaId);
			timerEsperaId = 0;
		}
		reproduzindo = false;
		pulando = false;
		camadaCena.style.opacity = '1';
	};

	const irParaTempo = (tSeg: number): void => {
		const clamped = Math.max(0, Math.min(PARAMETROS_P1.duracaoEntradaS, tSeg));
		tempoAtual = clamped;
		cena.aplicarTempo(clamped);
		if (!pulando) {
			concluida = clamped >= PARAMETROS_P1.duracaoEntradaS - 1e-5;
		}
		atualizarUi(clamped);
	};

	const executarEsmaecimentoParaFim = (duracaoS: number): Promise<number> => {
		cancelarAgendamentos();
		if (tempoAtual >= PARAMETROS_P1.duracaoEntradaS - 1e-4) {
			irParaTempo(PARAMETROS_P1.duracaoEntradaS);
			ultimoPularMs = 0;
			return Promise.resolve(0);
		}

		pulando = true;
		const t0 = performance.now();
		const durMs = Math.max(60, duracaoS * 1000);
		const metadeMs = durMs * 0.45;
		let trocou = false;

		return new Promise<number>((resolve) => {
			resolverPularAtual = resolve;
			const passo = (agora: number): void => {
				const dt = agora - t0;
				if (dt < metadeMs) {
					const op = Math.max(0, 1 - dt / metadeMs);
					camadaCena.style.opacity = op.toFixed(4);
					rafId = requestAnimationFrame(passo);
					return;
				}
				if (!trocou) {
					trocou = true;
					irParaTempo(PARAMETROS_P1.duracaoEntradaS);
				}
				const resto = Math.min(1, (dt - metadeMs) / (durMs - metadeMs));
				camadaCena.style.opacity = resto.toFixed(4);
				if (resto < 1) {
					rafId = requestAnimationFrame(passo);
					return;
				}
				camadaCena.style.opacity = '1';
				pulando = false;
				concluida = true;
				rafId = 0;
				const gastoMs = Number((performance.now() - t0).toFixed(2));
				ultimoPularMs = gastoMs;
				const cb = resolverPularAtual;
				resolverPularAtual = null;
				cb?.(gastoMs);
			};
			rafId = requestAnimationFrame(passo);
		});
	};

	const pular = (): Promise<number> => {
		if (pulando && resolverPularAtual) {
			return Promise.resolve(ultimoPularMs ?? 0);
		}
		if (concluida && tempoAtual >= PARAMETROS_P1.duracaoEntradaS - 1e-4) {
			ultimoPularMs = 0;
			return Promise.resolve(0);
		}
		return executarEsmaecimentoParaFim(PARAMETROS_P1.duracaoPularS);
	};

	const iniciarReproducao = (comEsperaInicial: boolean): void => {
		cancelarAgendamentos();
		concluida = false;
		cameraMoveuEmReduzido = false;
		irParaTempo(0);

		const disparar = (): void => {
			timerEsperaId = 0;
			if (movimentoReduzidoAtivo()) {
				void executarEsmaecimentoParaFim(PARAMETROS_P1.duracaoReduzidoS);
				return;
			}
			reproduzindo = true;
			inicioAnimMs = performance.now();
			tInicioReproducao = tempoAtual;

			const tick = (agora: number): void => {
				if (!reproduzindo) return;
				const decorridoS = (agora - inicioAnimMs) / 1000;
				const novoT = Math.min(PARAMETROS_P1.duracaoEntradaS, tInicioReproducao + decorridoS);
				if (movimentoReduzidoAtivo() && novoT > 0 && novoT < PARAMETROS_P1.duracaoEntradaS) {
					cameraMoveuEmReduzido = true;
				}
				irParaTempo(novoT);
				if (novoT < PARAMETROS_P1.duracaoEntradaS) {
					rafId = requestAnimationFrame(tick);
				} else {
					reproduzindo = false;
					concluida = true;
					rafId = 0;
				}
			};
			rafId = requestAnimationFrame(tick);
		};

		if (comEsperaInicial) {
			timerEsperaId = window.setTimeout(disparar, PARAMETROS_P1.esperaInicialS * 1000);
		} else {
			disparar();
		}
	};

	const redimensionar = (): void => {
		const w = Math.max(1, palco.clientWidth || window.innerWidth);
		const h = Math.max(1, palco.clientHeight || window.innerHeight);
		cena.redimensionar(w, h, window.devicePixelRatio || 1);
	};

	let toqueInicioX = 0;
	let toqueInicioY = 0;
	palco.addEventListener(
		'pointerdown',
		(ev) => {
			if (barraControles && barraControles.contains(ev.target as Node)) return;
			toqueInicioX = ev.clientX;
			toqueInicioY = ev.clientY;
		},
		{ passive: true },
	);
	palco.addEventListener('pointerup', (ev) => {
		if (barraControles && barraControles.contains(ev.target as Node)) return;
		if (Math.hypot(ev.clientX - toqueInicioX, ev.clientY - toqueInicioY) > 18) return;
		if (!concluida && !config.congelar) {
			void pular();
		}
	});

	window.addEventListener('keydown', (ev) => {
		if (ev.target instanceof HTMLInputElement) return;
		if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') {
			if (!concluida) {
				ev.preventDefault();
				void pular();
			}
		}
	});

	btnRepetir?.addEventListener('click', () => {
		iniciarReproducao(true);
	});
	btnPular?.addEventListener('click', () => {
		void pular();
	});
	btnSala?.addEventListener('click', () => {
		const atual = cena.obterEstado().sala;
		cena.definirSala(PROXIMA_SALA[atual]);
		atualizarUi(tempoAtual);
	});
	btnBorda?.addEventListener('click', () => {
		const atual = cena.obterEstado().borda;
		cena.definirBordaSombra(atual === 'macia' ? 'dura' : 'macia');
		atualizarUi(tempoAtual);
	});
	btnProjetor?.addEventListener('click', () => {
		const atual = cena.obterEstado().projetor;
		cena.definirProjetor(atual === 'fino' ? 'espesso' : 'fino');
		atualizarUi(tempoAtual);
	});
	btnVitrines?.addEventListener('click', () => {
		cena.definirVitrines(!cena.obterEstado().vitrines);
		atualizarUi(tempoAtual);
	});
	sliderTempo?.addEventListener('input', () => {
		cancelarAgendamentos();
		irParaTempo(Number(sliderTempo.value));
	});

	const observer = new ResizeObserver(() => redimensionar());
	observer.observe(palco);
	window.addEventListener('resize', redimensionar);

	redimensionar();
	if (config.congelar) {
		irParaTempo(config.tempoInicial ?? 0);
	} else {
		iniciarReproducao(true);
	}

	window.__wrP1 = {
		seek: (tSeg: number) => {
			cancelarAgendamentos();
			irParaTempo(tSeg);
		},
		setCameraMode: (modo: ModoCameraP1) => {
			cena.definirModoCamera(modo);
		},
		setRoomMode: (sala: ModoSalaP1) => {
			cena.definirSala(sala);
			atualizarUi(tempoAtual);
		},
		setShadowEdge: (borda: ModoBordaSombraP1) => {
			cena.definirBordaSombra(borda);
			atualizarUi(tempoAtual);
		},
		setProjector: (projetor: ModoProjetorP1) => {
			cena.definirProjetor(projetor);
			atualizarUi(tempoAtual);
		},
		setVitrines: (visiveis: boolean) => {
			cena.definirVitrines(visiveis);
			atualizarUi(tempoAtual);
		},
		skip: () => pular(),
		replay: () => iniciarReproducao(true),
		getState: () => {
			const s = cena.obterEstado();
			return {
				t: s.estado.t,
				fovGraus: s.estado.fovGraus,
				pitchGraus: s.estado.pitchGraus,
				yawGraus: s.estado.yawGraus,
				rollGraus: s.estado.rollGraus,
				pos: {
					x: s.estado.posicao.x,
					y: s.estado.posicao.y,
					z: s.estado.posicao.z,
				},
				near: s.estado.near,
				far: s.estado.far,
				folgaSolidos: s.estado.folgaSolidos,
				opacidadeHlr: s.estado.opacidadeHlr,
				opacidadeLine2: s.estado.opacidadeLine2,
				fatorEspessuraLine2: s.estado.fatorEspessuraLine2,
				opacidadePiso: s.estado.opacidadePiso,
				expansaoSala: s.estado.expansaoSala,
				modoCamera: s.modoCamera,
				sala: s.sala,
				borda: s.borda,
				projetor: s.projetor,
				vitrines: s.vitrines,
				movimentoReduzido: movimentoReduzidoAtivo(),
				cameraMoveuEmReduzido,
				concluida,
				pulando,
				ultimoPularMs,
			};
		},
		getOrthoVsPerspError: () => cena.medirTrocaProjecao(),
		sampleTelemetry: (n = 200) => cena.coletarTelemetria(n),
		measureRoomAndLight: () => cena.medirSalaELuzFinal(),
		getPlaneSamplePoints: (tSeg: number) => cena.obterPontosPlanosTela(tSeg),
		getPenumbraProbes: () => cena.obterSondasPenumbra(),
	};

	document.documentElement.dataset.p1Pronto = '1';

	window.addEventListener('beforeunload', () => {
		cancelarAgendamentos();
		observer.disconnect();
		cena.destruir();
	});
}
