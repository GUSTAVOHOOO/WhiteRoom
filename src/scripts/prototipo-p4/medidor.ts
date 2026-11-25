import type { CenaP4, InfoGpuP4, InfoMemoriaP4, InspecaoCenaP4 } from './cena';
import { CONFIG_BASE_P4, type ConfigCenaP4, type ModoSabotagemP4 } from './parametros';

export type VereditoP4 = 'verde-60' | 'verde-30' | 'vermelho' | 'instavel';

export interface DegrauEscadaP4 {
	id: string;
	titulo: string;
	grupo: 'base' | 'quarto' | 'triangulos' | 'chamadas' | 'vidro' | 'sombra' | 'dpr' | 'movimento';
	fatorRotulo: string;
	ehBase: boolean;
	config: ConfigCenaP4;
}

export interface ResultadoDegrauP4 {
	id: string;
	titulo: string;
	grupo: DegrauEscadaP4['grupo'];
	fatorRotulo: string;
	ehBase: boolean;
	indice: number;
	config: ConfigCenaP4;
	// Métricas rAF (tempo entre quadros)
	mediaMs: number;
	fpsMedio: number;
	p95Ms: number;
	piorMs: number;
	engasgos50ms: number;
	totalQuadros: number;
	// Medida anti-vsync (N desenhos no mesmo quadro até > 33,33 ms com sincronia de GPU)
	nAte33ms: number;
	tempoSyncNMs: number;
	msPorCenaSync: number;
	folga30fps: number;
	folga60fps: number;
	metodoSync: string;
	// Referência interpolada das duas bases vizinhas (para degraus de fator)
	msBaseVizinha: number | null;
	// EXT_disjoint_timer_query_webgl2 (quando disponível)
	gpuTimerDisponivel: boolean;
	gpuTimerMediaMs: number | null;
	gpuTimerP95Ms: number | null;
	gpuTimerAmostras: number;
	// Verificação de integridade da cena
	trisDeclarados: number;
	trisDesenhados: number;
	erroTrisPct: number;
	chamadasDeclaradas: number;
	chamadasDesenhadas: number;
	erroChamadasPct: number;
	sombraMapPx: number;
	usarMomentos: boolean;
	tempoBakeSombraMs: number;
	dprReal: number;
	canvasPx: string;
	memoriaUsadaMb: number | null;
	geometriasThree: number;
	texturasThree: number;
	// Classificação individual do degrau
	passou30fps: boolean;
	passou60fps: boolean;
	reiniciosSegundoPlano: number;
	duracaoRealMs: number;
}

export interface ImpactoFatorP4 {
	fator: string;
	fatorCurto: string;
	descricao: string;
	deltaPct: number;
	msComparado: number;
	msBaseVizinha: number;
}

export interface ResumoAquecimentoP4 {
	executado: boolean;
	estabilizou: boolean;
	duracaoS: number;
	variacaoFinalPct: number | null;
	janelasColetadas: number;
}

export interface ResumoBasesP4 {
	quantidade: number;
	msPorCenaMediana: number;
	msPorCenaMin: number;
	msPorCenaMax: number;
	fpsMedioMediana: number;
	p95MsMediana: number;
	folga30Mediana: number;
	folga60Mediana: number;
	dispersaoBasesPct: number;
	desvioPrimeiraBasePct: number;
	desvioPrimeiraBaseFpsPct: number;
	desvioPrimeiraBaseP95Pct: number;
	medidaInstavel: boolean;
}

export interface RelatorioEscadaP4 {
	versao: string;
	dataIso: string;
	duracaoTotalS: number;
	url: string;
	userAgent: string;
	telaCss: string;
	dprNativo: number;
	gpu: InfoGpuP4;
	memoriaInicio: InfoMemoriaP4;
	memoriaFim: InfoMemoriaP4;
	perdasContexto: number;
	restauracoesContexto: number;
	reiniciosSegundoPlanoTotal: number;
	aquecimento: ResumoAquecimentoP4;
	bases: ResumoBasesP4;
	degraus: ResultadoDegrauP4[];
	// Resumo interpretado em português simples
	veredito: VereditoP4;
	basePassou30: boolean;
	basePassou60: boolean;
	tetoTris30fps: number | null;
	tetoTris60fps: number | null;
	naoMonotonico30: boolean;
	naoMonotonico60: boolean;
	textoTetoResumo: string;
	perdaCalorPct: number;
	calorDetectado: boolean;
	oQuePesouMais: ImpactoFatorP4[];
	textoCopiavel: string;
}

export interface ProgressoEscadaP4 {
	indice: number;
	total: number;
	degrau: DegrauEscadaP4 | null;
	fase: 'aquecendo-global' | 'aquecimento' | 'quadros' | 'folga' | 'pausado-segundo-plano';
	restanteEstimadoS: number;
	tituloExibicao: string;
	mensagem: string;
}

export interface OpcoesEscadaP4 {
	duracaoQuadrosMs?: number;
	duracaoAquecimentoMs?: number;
	tetoAquecimentoGlobalMs?: number;
	sabotagem?: ModoSabotagemP4;
	aoProgredir?: (p: ProgressoEscadaP4) => void;
	sinalCancelamento?: AbortSignal;
}

interface ExtDisjointTimerQueryWebGL2 {
	TIME_ELAPSED_EXT: number;
	GPU_DISJOINT_EXT: number;
}

export const LIMITE_DISPERSAO_BASES_PCT = 15.0;

const base = (parcial: Partial<ConfigCenaP4>): ConfigCenaP4 => ({
	...CONFIG_BASE_P4,
	...parcial,
});

/**
 * Escada automática de 19 degraus (5 bases intercaladas + 14 fatores):
 * - Base medida no início (já quente), a cada 4 degraus e no fim.
 * - Cada fator fica entre duas bases vizinhas para interpolação linear da linha de base.
 * - Duração total calibrada para ~2 min a ~2 min 45 s (até cerca de 3 min).
 */
export const DEGRAUS_ESCADA_P4: readonly DegrauEscadaP4[] = [
	{
		id: 'base-1',
		titulo: 'Base 1 (início quente): 20k tris · 25 ch · vidro · 4096 4-MSM · dpr 2',
		grupo: 'base',
		fatorRotulo: 'Base 1 (início)',
		ehBase: true,
		config: base({}),
	},
	{
		id: 'so-quarto',
		titulo: 'Só o Quarto (sem Mini-mundos nem Vitrines)',
		grupo: 'quarto',
		fatorRotulo: 'Só o Quarto',
		ehBase: false,
		config: base({ comMundos: false }),
	},
	{
		id: 'tris-5k',
		titulo: 'Triângulos: 5 mil por Mini-mundo (20 mil no total)',
		grupo: 'triangulos',
		fatorRotulo: '5k tris / mundo',
		ehBase: false,
		config: base({ trisPorMundo: 5000 }),
	},
	{
		id: 'tris-10k',
		titulo: 'Triângulos: 10 mil por Mini-mundo (40 mil no total)',
		grupo: 'triangulos',
		fatorRotulo: '10k tris / mundo',
		ehBase: false,
		config: base({ trisPorMundo: 10000 }),
	},
	{
		id: 'tris-40k',
		titulo: 'Triângulos: 40 mil por Mini-mundo (160 mil no total)',
		grupo: 'triangulos',
		fatorRotulo: '40k tris / mundo',
		ehBase: false,
		config: base({ trisPorMundo: 40000 }),
	},
	{
		id: 'base-2',
		titulo: 'Base 2 (referência após 4 degraus)',
		grupo: 'base',
		fatorRotulo: 'Base 2',
		ehBase: true,
		config: base({}),
	},
	{
		id: 'chamadas-10',
		titulo: 'Chamadas: 10 por Mini-mundo',
		grupo: 'chamadas',
		fatorRotulo: '10 chamadas',
		ehBase: false,
		config: base({ chamadasPorMundo: 10 }),
	},
	{
		id: 'chamadas-50',
		titulo: 'Chamadas: 50 por Mini-mundo',
		grupo: 'chamadas',
		fatorRotulo: '50 chamadas',
		ehBase: false,
		config: base({ chamadasPorMundo: 50 }),
	},
	{
		id: 'sem-vidro',
		titulo: 'Vidro: desligado (sem os 5 painéis transparentes)',
		grupo: 'vidro',
		fatorRotulo: 'Sem vidro',
		ehBase: false,
		config: base({ vidro: false }),
	},
	{
		id: 'sombra-2048',
		titulo: 'Sombra: mapa 2048 sem momentos',
		grupo: 'sombra',
		fatorRotulo: 'Sombra 2048',
		ehBase: false,
		config: base({ sombra: '2048-sem-msm' }),
	},
	{
		id: 'base-3',
		titulo: 'Base 3 (referência após 8 degraus)',
		grupo: 'base',
		fatorRotulo: 'Base 3',
		ehBase: true,
		config: base({}),
	},
	{
		id: 'sem-sombra',
		titulo: 'Sombra: desligada',
		grupo: 'sombra',
		fatorRotulo: 'Sem sombra',
		ehBase: false,
		config: base({ sombra: 'sem-sombra' }),
	},
	{
		id: 'dpr-1',
		titulo: 'Resolução: dpr 1',
		grupo: 'dpr',
		fatorRotulo: 'dpr 1',
		ehBase: false,
		config: base({ dpr: 1 }),
	},
	{
		id: 'dpr-15',
		titulo: 'Resolução: dpr 1,5',
		grupo: 'dpr',
		fatorRotulo: 'dpr 1,5',
		ehBase: false,
		config: base({ dpr: 1.5 }),
	},
	{
		id: 'dpr-3',
		titulo: 'Resolução: dpr 3',
		grupo: 'dpr',
		fatorRotulo: 'dpr 3',
		ehBase: false,
		config: base({ dpr: 3 }),
	},
	{
		id: 'base-4',
		titulo: 'Base 4 (referência após 12 degraus)',
		grupo: 'base',
		fatorRotulo: 'Base 4',
		ehBase: true,
		config: base({}),
	},
	{
		id: 'camera-andando',
		titulo: 'Câmera andando (aproximação do visitante)',
		grupo: 'movimento',
		fatorRotulo: 'Câmera andando',
		ehBase: false,
		config: base({ camera: 'aproximacao' }),
	},
	{
		id: 'um-animado',
		titulo: 'Movimento: 1 Mini-mundo ativo e 3 pausados',
		grupo: 'movimento',
		fatorRotulo: '1 mundo ativo',
		ehBase: false,
		config: base({ animacao: 'um-ativo' }),
	},
	{
		id: 'base-5',
		titulo: 'Base 5 (fim / teste de calor)',
		grupo: 'base',
		fatorRotulo: 'Base 5 (fim)',
		ehBase: true,
		config: base({}),
	},
] as const;

function percentil(valores: number[], p: number): number {
	if (valores.length === 0) return 0;
	const ord = [...valores].sort((a, b) => a - b);
	const idx = Math.min(ord.length - 1, Math.max(0, Math.ceil((p / 100) * ord.length) - 1));
	return ord[idx];
}

function mediana(valores: number[]): number {
	if (valores.length === 0) return 0;
	const ord = [...valores].sort((a, b) => a - b);
	const meio = Math.floor(ord.length / 2);
	return ord.length % 2 === 1 ? ord[meio] : (ord[meio - 1] + ord[meio]) * 0.5;
}

function aguardarRaf(sinal?: AbortSignal): Promise<number> {
	return new Promise((resolve, reject) => {
		if (sinal?.aborted) {
			reject(new DOMException('Cancelado', 'AbortError'));
			return;
		}
		const id = window.requestAnimationFrame((ts) => {
			sinal?.removeEventListener('abort', onAbort);
			resolve(ts);
		});
		const onAbort = (): void => {
			window.cancelAnimationFrame(id);
			reject(new DOMException('Cancelado', 'AbortError'));
		};
		sinal?.addEventListener('abort', onAbort, { once: true });
	});
}

function aguardarAbaVisivel(sinal?: AbortSignal): Promise<void> {
	if (!document.hidden) return Promise.resolve();
	return new Promise((resolve, reject) => {
		if (sinal?.aborted) {
			reject(new DOMException('Cancelado', 'AbortError'));
			return;
		}
		const onVis = (): void => {
			if (!document.hidden) {
				document.removeEventListener('visibilitychange', onVis);
				sinal?.removeEventListener('abort', onAbort);
				resolve();
			}
		};
		const onAbort = (): void => {
			document.removeEventListener('visibilitychange', onVis);
			reject(new DOMException('Cancelado', 'AbortError'));
		};
		document.addEventListener('visibilitychange', onVis);
		sinal?.addEventListener('abort', onAbort, { once: true });
	});
}

function criarSincronizadorGpu(gl: WebGLRenderingContext | WebGL2RenderingContext): {
	sincronizar: () => void;
	metodo: string;
} {
	const isWebGL2 =
		typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
	const gl2 = isWebGL2 ? (gl as WebGL2RenderingContext) : null;
	const pixelSync = new Uint8Array(4);
	const temFence = Boolean(gl2 && typeof gl2.fenceSync === 'function');

	return {
		metodo: temFence ? 'fenceSync + readPixels 1px' : 'readPixels 1px',
		sincronizar: () => {
			if (gl2 && temFence) {
				const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
				gl2.flush();
				gl2.readPixels(0, 0, 1, 1, gl2.RGBA, gl2.UNSIGNED_BYTE, pixelSync);
				if (sync) gl2.deleteSync(sync);
			} else {
				gl.flush();
				gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixelSync);
			}
		},
	};
}

/**
 * Aquecimento global sem nota ("Aquecendo"):
 * 1) Desenha todas as variantes (sem sombra, 2048, 4096, com e sem vidro, só Quarto, mundos, dpr 1/2/3)
 *    para pré-compilar shaders e alocar buffers/shadow maps antes de qualquer nota.
 * 2) Espera o ritmo estabilizar na base (3 janelas seguidas de 0,5 s com variação <= 10%, teto de 12 s).
 */
async function aquecerSistemaGlobal(opts: {
	cena: CenaP4;
	tetoEstabilizacaoMs: number;
	duracaoRestanteEstimadaS: number;
	sabotagem: ModoSabotagemP4;
	aoProgredir?: (p: ProgressoEscadaP4) => void;
	sinal?: AbortSignal;
}): Promise<ResumoAquecimentoP4> {
	const { cena, tetoEstabilizacaoMs, duracaoRestanteEstimadaS, sabotagem, aoProgredir, sinal } = opts;

	if (sabotagem === 'sem-aquecimento') {
		return {
			executado: false,
			estabilizou: false,
			duracaoS: 0,
			variacaoFinalPct: null,
			janelasColetadas: 0,
		};
	}

	const inicioMs = performance.now();
	const { sincronizar } = criarSincronizadorGpu(cena.palco.renderer.getContext());

	const reportar = (mensagem: string): void => {
		aoProgredir?.({
			indice: 0,
			total: DEGRAUS_ESCADA_P4.length,
			degrau: null,
			fase: 'aquecendo-global',
			restanteEstimadoS: Math.round(duracaoRestanteEstimadaS + 6),
			tituloExibicao: 'Aquecendo',
			mensagem,
		});
	};

	reportar('Aquecendo shaders e variantes (sombra, vidro, mundos e dpr)...');

	// Passo 1: exercita todas as combinações de programas/FBOs
	const variantes: Partial<ConfigCenaP4>[] = [
		{ comMundos: true, trisPorMundo: 5000, chamadasPorMundo: 10, vidro: false, sombra: 'sem-sombra', dpr: 1 },
		{ comMundos: true, trisPorMundo: 5000, chamadasPorMundo: 10, vidro: true, sombra: 'sem-sombra', dpr: 1 },
		{ comMundos: true, trisPorMundo: 5000, chamadasPorMundo: 10, vidro: true, sombra: '2048-sem-msm', dpr: 1 },
		{ comMundos: false, vidro: true, sombra: '4096-msm', dpr: 2 },
		{ comMundos: true, trisPorMundo: 20000, chamadasPorMundo: 25, vidro: false, sombra: '4096-msm', dpr: 3 },
		{ comMundos: true, trisPorMundo: 20000, chamadasPorMundo: 25, vidro: true, sombra: '4096-msm', dpr: 2 },
	];

	for (const v of variantes) {
		if (document.hidden) await aguardarAbaVisivel(sinal);
		cena.aplicarConfig({ ...CONFIG_BASE_P4, ...v, sabotagem });
		for (let f = 0; f < 2; f++) {
			const ts = await aguardarRaf(sinal);
			cena.atualizarAnimacao(ts * 0.001);
			cena.desenharUmQuadro();
		}
		sincronizar();
	}

	// Passo 2: estabilização do ritmo na base (3 janelas seguidas de 0,5 s com variação <= 10%, teto 12 s)
	reportar('Aquecendo e estabilizando o ritmo antes de começar a medir...');
	const inicioEstabMs = performance.now();
	const mediasJanelas: number[] = [];
	let estabilizou = false;
	let variacaoFinalPct: number | null = null;

	while (performance.now() - inicioEstabMs < tetoEstabilizacaoMs) {
		if (document.hidden) {
			mediasJanelas.length = 0;
			await aguardarAbaVisivel(sinal);
		}

		const tJanelaIni = performance.now();
		let ultimoTs = await aguardarRaf(sinal);
		const dts: number[] = [];

		while (performance.now() - tJanelaIni < 500 || dts.length < 4) {
			const ts = await aguardarRaf(sinal);
			if (document.hidden) break;
			const dt = ts - ultimoTs;
			ultimoTs = ts;
			if (dt > 0.1 && dt < 2000) dts.push(dt);
			cena.atualizarAnimacao(ts * 0.001);
			cena.desenharUmQuadro();
			if (performance.now() - inicioEstabMs >= tetoEstabilizacaoMs) break;
		}

		if (document.hidden) {
			mediasJanelas.length = 0;
			continue;
		}

		if (dts.length >= 4) {
			const mediaJanela = dts.reduce((a, b) => a + b, 0) / dts.length;
			mediasJanelas.push(mediaJanela);
			if (mediasJanelas.length >= 3) {
				const ult3 = mediasJanelas.slice(-3);
				const min3 = Math.min(...ult3);
				const max3 = Math.max(...ult3);
				const med3 = (ult3[0] + ult3[1] + ult3[2]) / 3;
				const varPct = med3 > 0.01 ? ((max3 - min3) / med3) * 100 : 0;
				variacaoFinalPct = Number(varPct.toFixed(1));
				if (varPct <= 10.0) {
					estabilizou = true;
					break;
				}
			}
		}
	}

	return {
		executado: true,
		estabilizou,
		duracaoS: Number(((performance.now() - inicioMs) / 1000).toFixed(1)),
		variacaoFinalPct,
		janelasColetadas: mediasJanelas.length,
	};
}

const PASSOS_N_FOLGA = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64] as const;

async function medirDegrauUnico(opts: {
	cena: CenaP4;
	degrau: DegrauEscadaP4;
	indice: number;
	total: number;
	duracaoQuadrosMs: number;
	duracaoAquecimentoMs: number;
	sabotagem: ModoSabotagemP4;
	duracaoEstimadaPorDegrauS: number;
	aoProgredir?: (p: ProgressoEscadaP4) => void;
	sinal?: AbortSignal;
}): Promise<ResultadoDegrauP4> {
	const {
		cena,
		degrau,
		indice,
		total,
		duracaoQuadrosMs,
		duracaoAquecimentoMs,
		sabotagem,
		duracaoEstimadaPorDegrauS,
		aoProgredir,
		sinal,
	} = opts;

	const renderer = cena.palco.renderer;
	const gl = renderer.getContext();
	const isWebGL2 =
		typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
	const gl2 = isWebGL2 ? (gl as WebGL2RenderingContext) : null;
	const timerExt = gl2
		? (gl2.getExtension('EXT_disjoint_timer_query_webgl2') as ExtDisjointTimerQueryWebGL2 | null)
		: null;
	const { sincronizar: sincronizarGpu, metodo: metodoSync } = criarSincronizadorGpu(gl);

	const pularAquecimentoFrio = sabotagem === 'sem-aquecimento' && indice === 0;
	let reiniciosSegundoPlano = 0;

	const reportar = (fase: ProgressoEscadaP4['fase'], mensagem: string): void => {
		const restanteEstimadoS = Math.max(1, Math.round((total - indice) * duracaoEstimadaPorDegrauS));
		aoProgredir?.({
			indice,
			total,
			degrau,
			fase,
			restanteEstimadoS,
			tituloExibicao: degrau.titulo,
			mensagem,
		});
	};

	const limparQueries = (pendentes: WebGLQuery[]): void => {
		if (!gl2) return;
		for (const q of pendentes) {
			try {
				gl2.deleteQuery(q);
			} catch {
				// ignora se contexto perdido
			}
		}
		pendentes.length = 0;
	};

	for (;;) {
		if (document.hidden) {
			reportar(
				'pausado-segundo-plano',
				'Aba em segundo plano — aguardando você voltar para recomeçar este degrau.',
			);
			await aguardarAbaVisivel(sinal);
			reiniciosSegundoPlano++;
		}

		let interrompidoPorOcultacao = false;
		const onVis = (): void => {
			if (document.hidden) interrompidoPorOcultacao = true;
		};
		document.addEventListener('visibilitychange', onVis);

		const queriesPendentes: WebGLQuery[] = [];

		try {
			const inicioDegrauMs = performance.now();
			const configEfetiva: ConfigCenaP4 = {
				...degrau.config,
				sabotagem,
			};

			// 1. Aplicar cena + breve aquecimento do degrau (salvo na sabotagem fria do 1º degrau)
			reportar('aquecimento', 'Preparando cenário...');
			const tAplicar0 = performance.now();
			let inspecao: InspecaoCenaP4 = cena.aplicarConfig(configEfetiva);
			const tempoAplicarFrioMs = performance.now() - tAplicar0;

			if (!pularAquecimentoFrio) {
				const tAq0 = performance.now();
				let quadrosAq = 0;
				while (quadrosAq < 4 || performance.now() - tAq0 < duracaoAquecimentoMs) {
					const ts = await aguardarRaf(sinal);
					if (interrompidoPorOcultacao || document.hidden) break;
					cena.atualizarAnimacao(ts * 0.001);
					cena.desenharUmQuadro();
					quadrosAq++;
				}
				if (interrompidoPorOcultacao || document.hidden) {
					limparQueries(queriesPendentes);
					reiniciosSegundoPlano++;
					continue;
				}
			}

			inspecao = cena.obterInspecao();

			// 2. Fase A: tempo entre quadros (rAF) + EXT_disjoint_timer_query_webgl2
			reportar('quadros', 'Medindo fluidez e engasgos...');
			const deltasMs: number[] = [];
			const gpuSamplesMs: number[] = [];

			if (gl2 && timerExt) {
				gl2.getParameter(timerExt.GPU_DISJOINT_EXT);
			}

			// Na sabotagem fria (sem aquecimento), o 1º quadro carrega o custo real de partida a frio
			if (pularAquecimentoFrio && tempoAplicarFrioMs > 1) {
				deltasMs.push(tempoAplicarFrioMs);
			}

			let ultimoTs = await aguardarRaf(sinal);
			const inicioColetaMs = performance.now();
			let queryAtiva = false;
			let descartesIniciais = pularAquecimentoFrio ? 0 : 3;

			while (performance.now() - inicioColetaMs < duracaoQuadrosMs || deltasMs.length < 18) {
				const ts = await aguardarRaf(sinal);
				if (interrompidoPorOcultacao || document.hidden) break;

				const dt = ts - ultimoTs;
				ultimoTs = ts;
				if (descartesIniciais > 0) {
					descartesIniciais--;
				} else if (dt > 0.1 && dt < 3000) {
					deltasMs.push(dt);
				}

				cena.atualizarAnimacao(ts * 0.001);

				if (gl2 && timerExt && queriesPendentes.length > 0) {
					const disjoint = Boolean(gl2.getParameter(timerExt.GPU_DISJOINT_EXT));
					while (queriesPendentes.length > 0) {
						const q = queriesPendentes[0];
						const pronta = Boolean(gl2.getQueryParameter(q, gl2.QUERY_RESULT_AVAILABLE));
						if (!pronta) break;
						queriesPendentes.shift();
						if (!disjoint) {
							const ns = Number(gl2.getQueryParameter(q, gl2.QUERY_RESULT) ?? 0);
							if (ns > 0 && ns < 5e9) gpuSamplesMs.push(ns / 1e6);
						}
						gl2.deleteQuery(q);
					}
				}

				if (gl2 && timerExt && !queryAtiva && queriesPendentes.length < 6) {
					const q = gl2.createQuery();
					if (q) {
						queryAtiva = true;
						gl2.beginQuery(timerExt.TIME_ELAPSED_EXT, q);
						cena.desenharUmQuadro();
						gl2.endQuery(timerExt.TIME_ELAPSED_EXT);
						queryAtiva = false;
						queriesPendentes.push(q);
					} else {
						cena.desenharUmQuadro();
					}
				} else {
					cena.desenharUmQuadro();
				}

				if (performance.now() - inicioColetaMs > Math.max(duracaoQuadrosMs * 2, 10000)) {
					break;
				}
			}

			if (interrompidoPorOcultacao || document.hidden) {
				limparQueries(queriesPendentes);
				reiniciosSegundoPlano++;
				continue;
			}

			// 3. Fase B: medida anti-vsync (desenha N vezes até passar de 33,33 ms + sync GPU, mediana de 5)
			reportar('folga', 'Medindo folga real sem trava de vsync...');

			if (!pularAquecimentoFrio) {
				await aguardarRaf(sinal);
				cena.desenharUmQuadro();
				sincronizarGpu();
			}

			let nEscolhido = 1;
			let tempoUltrapassouMs = 0;

			for (const nTeste of PASSOS_N_FOLGA) {
				const ts = await aguardarRaf(sinal);
				if (interrompidoPorOcultacao || document.hidden) break;
				cena.atualizarAnimacao(ts * 0.001);

				const t0 = performance.now();
				for (let k = 0; k < nTeste; k++) {
					cena.desenharUmQuadro();
				}
				sincronizarGpu();
				const dtSync = performance.now() - t0;

				nEscolhido = nTeste;
				tempoUltrapassouMs = dtSync;
				if (dtSync >= 33.33 && (nTeste >= 2 || dtSync >= 45)) {
					if (pularAquecimentoFrio) break;
					// Confirma em um 2º quadro para evitar que um pico isolado de SO/GC trave N baixo demais
					const ts2 = await aguardarRaf(sinal);
					if (interrompidoPorOcultacao || document.hidden) break;
					cena.atualizarAnimacao(ts2 * 0.001);
					const tConf0 = performance.now();
					for (let k = 0; k < nTeste; k++) {
						cena.desenharUmQuadro();
					}
					sincronizarGpu();
					const dtConf = performance.now() - tConf0;
					tempoUltrapassouMs = Math.min(dtSync, dtConf);
					if (tempoUltrapassouMs >= 33.33) break;
				}
			}

			if (interrompidoPorOcultacao || document.hidden) {
				limparQueries(queriesPendentes);
				reiniciosSegundoPlano++;
				continue;
			}

			// Na sabotagem sem aquecimento, o 1º degrau inclui o custo frio sem amortecer por 5 repetições
			const numRepsExtras = pularAquecimentoFrio ? 0 : 4;
			const amostrasSync: number[] = [
				pularAquecimentoFrio ? tempoUltrapassouMs + tempoAplicarFrioMs : tempoUltrapassouMs,
			];
			for (let r = 0; r < numRepsExtras; r++) {
				const ts = await aguardarRaf(sinal);
				if (interrompidoPorOcultacao || document.hidden) break;
				cena.atualizarAnimacao(ts * 0.001);
				const t0 = performance.now();
				for (let k = 0; k < nEscolhido; k++) {
					cena.desenharUmQuadro();
				}
				sincronizarGpu();
				amostrasSync.push(performance.now() - t0);
			}

			if (interrompidoPorOcultacao || document.hidden) {
				limparQueries(queriesPendentes);
				reiniciosSegundoPlano++;
				continue;
			}

			if (gl2 && timerExt && queriesPendentes.length > 0) {
				const disjoint = Boolean(gl2.getParameter(timerExt.GPU_DISJOINT_EXT));
				for (const q of queriesPendentes) {
					const pronta = Boolean(gl2.getQueryParameter(q, gl2.QUERY_RESULT_AVAILABLE));
					if (pronta && !disjoint) {
						const ns = Number(gl2.getQueryParameter(q, gl2.QUERY_RESULT) ?? 0);
						if (ns > 0 && ns < 5e9) gpuSamplesMs.push(ns / 1e6);
					}
					gl2.deleteQuery(q);
				}
				queriesPendentes.length = 0;
			}

			inspecao = cena.obterInspecao();

			const mediaMs =
				deltasMs.length > 0
					? deltasMs.reduce((acc, v) => acc + v, 0) / deltasMs.length
					: 0;
			const fpsMedio = mediaMs > 0 ? 1000 / mediaMs : 0;
			const p95Ms = percentil(deltasMs, 95);
			const piorMs = deltasMs.length > 0 ? Math.max(...deltasMs) : 0;
			const engasgos50ms = deltasMs.filter((v) => v > 50).length;

			const tempoSyncMedianaMs = mediana(amostrasSync);
			const msPorCenaSync = tempoSyncMedianaMs / Math.max(1, nEscolhido);
			const folga30fps = msPorCenaSync > 0.01 ? 33.333 / msPorCenaSync : 99;
			const folga60fps = msPorCenaSync > 0.01 ? 16.667 / msPorCenaSync : 99;

			const gpuTimerMediaMs =
				gpuSamplesMs.length > 0
					? Number((gpuSamplesMs.reduce((a, b) => a + b, 0) / gpuSamplesMs.length).toFixed(2))
					: null;
			const gpuTimerP95Ms =
				gpuSamplesMs.length > 0 ? Number(percentil(gpuSamplesMs, 95).toFixed(2)) : null;

			const passou30fps = fpsMedio >= 28.5 && folga30fps >= 1.0 && p95Ms <= 42;
			const passou60fps = fpsMedio >= 55 && folga60fps >= 1.0 && p95Ms <= 22;

			return {
				id: degrau.id,
				titulo: degrau.titulo,
				grupo: degrau.grupo,
				fatorRotulo: degrau.fatorRotulo,
				ehBase: degrau.ehBase,
				indice,
				config: configEfetiva,
				mediaMs: Number(mediaMs.toFixed(2)),
				fpsMedio: Number(fpsMedio.toFixed(1)),
				p95Ms: Number(p95Ms.toFixed(2)),
				piorMs: Number(piorMs.toFixed(2)),
				engasgos50ms,
				totalQuadros: deltasMs.length,
				nAte33ms: nEscolhido,
				tempoSyncNMs: Number(tempoSyncMedianaMs.toFixed(2)),
				msPorCenaSync: Number(msPorCenaSync.toFixed(2)),
				folga30fps: Number(folga30fps.toFixed(2)),
				folga60fps: Number(folga60fps.toFixed(2)),
				metodoSync,
				msBaseVizinha: null,
				gpuTimerDisponivel: Boolean(timerExt),
				gpuTimerMediaMs,
				gpuTimerP95Ms,
				gpuTimerAmostras: gpuSamplesMs.length,
				trisDeclarados: inspecao.declarado.trisTotal,
				trisDesenhados: inspecao.desenhado.tris,
				erroTrisPct: inspecao.erroTrisPct,
				chamadasDeclaradas: inspecao.declarado.chamadasTotal,
				chamadasDesenhadas: inspecao.desenhado.chamadas,
				erroChamadasPct: inspecao.erroChamadasPct,
				sombraMapPx: inspecao.sombraReal.mapWidth,
				usarMomentos: inspecao.sombraReal.usarMomentosUniforme > 0.5,
				tempoBakeSombraMs: inspecao.sombraReal.tempoBakeMs,
				dprReal: inspecao.dprReal,
				canvasPx: `${inspecao.canvasLarguraPx}×${inspecao.canvasAlturaPx}`,
				memoriaUsadaMb: inspecao.memoria.usadaMb,
				geometriasThree: inspecao.memoria.geometriasThree,
				texturasThree: inspecao.memoria.texturasThree,
				passou30fps,
				passou60fps,
				reiniciosSegundoPlano,
				duracaoRealMs: Math.round(performance.now() - inicioDegrauMs),
			};
		} finally {
			document.removeEventListener('visibilitychange', onVis);
			limparQueries(queriesPendentes);
		}
	}
}

/**
 * Preenche `msBaseVizinha` em cada degrau de fator usando interpolação linear das duas bases vizinhas.
 */
function interpolarBasesVizinhas(degraus: ResultadoDegrauP4[]): void {
	const indicesBase = degraus.filter((d) => d.ehBase).map((d) => d.indice);
	for (const d of degraus) {
		if (d.ehBase) {
			d.msBaseVizinha = d.msPorCenaSync;
			continue;
		}
		let antIdx = indicesBase[0];
		let proxIdx = indicesBase[indicesBase.length - 1];
		for (const bi of indicesBase) {
			if (bi < d.indice) antIdx = bi;
			if (bi > d.indice) {
				proxIdx = bi;
				break;
			}
		}
		const bAnt = degraus[antIdx];
		const bProx = degraus[proxIdx];
		const span = Math.max(1, proxIdx - antIdx);
		const f = (d.indice - antIdx) / span;
		d.msBaseVizinha = Number((bAnt.msPorCenaSync * (1 - f) + bProx.msPorCenaSync * f).toFixed(2));
	}
}

function calcularResumoBases(degraus: ResultadoDegrauP4[]): ResumoBasesP4 {
	const bases = degraus.filter((d) => d.ehBase);
	const msVals = bases.map((b) => b.msPorCenaSync);
	const fpsVals = bases.map((b) => b.fpsMedio);
	const p95Vals = bases.map((b) => b.p95Ms);
	const folga30Vals = bases.map((b) => b.folga30fps);
	const folga60Vals = bases.map((b) => b.folga60fps);

	const msMed = mediana(msVals);
	const msMin = Math.min(...msVals);
	const msMax = Math.max(...msVals);
	const fpsMed = mediana(fpsVals);
	const p95Med = mediana(p95Vals);

	const dispersaoBasesPct = msMed > 0.01 ? ((msMax - msMin) / msMed) * 100 : 0;
	const b1 = bases[0];
	const desvioPrimeiraBasePct =
		b1 && msMed > 0.01 ? ((b1.msPorCenaSync - msMed) / msMed) * 100 : 0;
	const desvioPrimeiraBaseFpsPct =
		b1 && fpsMed > 0.01 ? ((b1.fpsMedio - fpsMed) / fpsMed) * 100 : 0;
	const desvioPrimeiraBaseP95Pct =
		b1 && p95Med > 0.01 ? ((b1.p95Ms - p95Med) / p95Med) * 100 : 0;

	return {
		quantidade: bases.length,
		msPorCenaMediana: Number(msMed.toFixed(2)),
		msPorCenaMin: Number(msMin.toFixed(2)),
		msPorCenaMax: Number(msMax.toFixed(2)),
		fpsMedioMediana: Number(fpsMed.toFixed(1)),
		p95MsMediana: Number(p95Med.toFixed(2)),
		folga30Mediana: Number(mediana(folga30Vals).toFixed(2)),
		folga60Mediana: Number(mediana(folga60Vals).toFixed(2)),
		dispersaoBasesPct: Number(dispersaoBasesPct.toFixed(1)),
		desvioPrimeiraBasePct: Number(desvioPrimeiraBasePct.toFixed(1)),
		desvioPrimeiraBaseFpsPct: Number(desvioPrimeiraBaseFpsPct.toFixed(1)),
		desvioPrimeiraBaseP95Pct: Number(desvioPrimeiraBaseP95Pct.toFixed(1)),
		medidaInstavel: dispersaoBasesPct > LIMITE_DISPERSAO_BASES_PCT,
	};
}

function calcularImpactos(degraus: ResultadoDegrauP4[]): ImpactoFatorP4[] {
	const porId = new Map(degraus.map((d) => [d.id, d]));
	const impactos: ImpactoFatorP4[] = [];

	const registrar = (
		fator: string,
		fatorCurto: string,
		descricao: string,
		alvoId: string,
		invertido = false,
	): void => {
		const alvo = porId.get(alvoId);
		if (!alvo || !alvo.msBaseVizinha || alvo.msBaseVizinha <= 0.01) return;
		const msBase = alvo.msBaseVizinha;
		const deltaPct = invertido
			? ((msBase - alvo.msPorCenaSync) / msBase) * 100
			: ((alvo.msPorCenaSync - msBase) / msBase) * 100;
		impactos.push({
			fator,
			fatorCurto,
			descricao,
			deltaPct: Number(deltaPct.toFixed(1)),
			msComparado: alvo.msPorCenaSync,
			msBaseVizinha: msBase,
		});
	};

	registrar('Resolução dpr (1 → 3)', 'dpr (1 → 3)', 'Impacto total de subir dpr de 1 até 3', 'dpr-3', false);
	// Ajusta dpr (1 -> 3) para comparar dpr 3 contra dpr 1 (medindo a alavanca inteira de dpr)
	const dpr1 = porId.get('dpr-1');
	const dpr3 = porId.get('dpr-3');
	if (dpr1 && dpr3 && dpr1.msPorCenaSync > 0.01 && impactos.length > 0) {
		impactos[0].msBaseVizinha = dpr1.msPorCenaSync;
		impactos[0].msComparado = dpr3.msPorCenaSync;
		impactos[0].deltaPct = Number(
			(((dpr3.msPorCenaSync - dpr1.msPorCenaSync) / dpr1.msPorCenaSync) * 100).toFixed(1),
		);
	}
	registrar('Dobrar chamadas (50 vs 25)', '50 chamadas', 'Subir de 25 para 50 chamadas por Mini-mundo', 'chamadas-50', false);
	registrar('Sombra 4096 + 4-MSM (vs sem sombra)', 'Sombra 4096+MSM', 'Custo total da sombra do Quarto', 'sem-sombra', true);
	registrar('Momentos 4-MSM + 4096 (vs 2048)', '4096+MSM vs 2048', 'Diferença da sombra 4096 4-MSM para 2048 sem momentos', 'sombra-2048', true);
	registrar('Vidro de 5 painéis', 'Vidro 5 painéis', 'Custo da transparência dos 4 vidros', 'sem-vidro', true);
	registrar('Dobrar triângulos (40k vs 20k)', '40k tris (vs 20k)', 'Subir de 20 mil para 40 mil triângulos por Mini-mundo', 'tris-40k', false);
	registrar('Câmera andando (aproximação)', 'Câmera andando', 'Aproximação do visitante até a Vitrine', 'camera-andando', false);
	registrar('1 Mini-mundo ativo', '1 mundo ativo', 'Animar 1 Mini-mundo mantendo 3 pausados', 'um-animado', false);
	registrar('4 Mini-mundos (vs só Quarto)', '4 Mini-mundos', 'Custo dos 4 Mini-mundos + Vitrines sobre o Quarto vazio', 'so-quarto', true);

	impactos.sort((a, b) => b.deltaPct - a.deltaPct);
	return impactos;
}

function calcularTetoMonotonico(
	niveis: Array<{ tris: number; passou: boolean }>,
): { teto: number | null; naoMonotonico: boolean } {
	let teto: number | null = null;
	let falhouAntes = false;
	let naoMonotonico = false;

	for (const n of niveis) {
		if (!falhouAntes) {
			if (n.passou) {
				teto = n.tris;
			} else {
				falhouAntes = true;
			}
		} else if (n.passou) {
			naoMonotonico = true;
		}
	}
	return { teto, naoMonotonico };
}

function formatarFraseTeto(metaFps: 30 | 60, teto: number | null, naoMonotonico: boolean): string {
	const baseTxt =
		teto === null
			? `nem com 5 mil chegou a ${metaFps} fps`
			: `${metaFps} fps até ${teto / 1000} mil triângulos`;
	return naoMonotonico ? `${baseTxt} (dados não monotônicos)` : baseTxt;
}

/**
 * Texto compacto com linhas curtas (cabe bem no WhatsApp) e números crus de todas as bases e degraus.
 */
export function formatarTextoRelatorio(rel: Omit<RelatorioEscadaP4, 'textoCopiavel'>): string {
	const fmt = (n: number): string => n.toFixed(1).replace('.', ',');
	const linhas: string[] = [];

	linhas.push('WHITEROOM P4 · CARGA (4 MINI-MUNDOS)');
	linhas.push(`${rel.dataIso} | ${Math.round(rel.duracaoTotalS)}s | ${rel.telaCss} dpr${rel.dprNativo}`);
	const gpuCurta = rel.gpu.renderer.length > 52 ? `${rel.gpu.renderer.slice(0, 49)}...` : rel.gpu.renderer;
	linhas.push(`GPU: ${gpuCurta}`);
	linhas.push(
		`WebGL2:${rel.gpu.isWebGL2 ? 'sim' : 'nao'} TimerGPU:${rel.gpu.temTimerQueryWebGL2 ? 'sim' : 'nao'} Perdas:${rel.perdasContexto}`,
	);
	if (rel.memoriaInicio.disponivel) {
		linhas.push(
			`Mem: ${rel.memoriaInicio.usadaMb}->${rel.memoriaFim.usadaMb}MB | Geom:${rel.memoriaFim.geometriasThree} Tex:${rel.memoriaFim.texturasThree}`,
		);
	} else {
		linhas.push(
			`Mem: indisponivel | Geom:${rel.memoriaFim.geometriasThree} Tex:${rel.memoriaFim.texturasThree}`,
		);
	}

	linhas.push('');
	const tagVeredito =
		rel.veredito === 'instavel'
			? 'AMARELO: MEDIDA INSTAVEL'
			: rel.veredito === 'verde-60'
				? 'VERDE 60+ FPS'
				: rel.veredito === 'verde-30'
					? 'VERDE 30+ FPS (nao bate 60)'
					: 'VERMELHO (< 30 FPS)';
	linhas.push(`VEREDITO BASE (mediana 5 bases): ${tagVeredito}`);
	linhas.push(
		`Mediana: ${fmt(rel.bases.fpsMedioMediana)}fps | p95 ${fmt(rel.bases.p95MsMediana)}ms | ${fmt(rel.bases.msPorCenaMediana)}ms/cena (${fmt(rel.bases.folga30Mediana)}x)`,
	);
	linhas.push(
		`Dispersao bases: ${fmt(rel.bases.dispersaoBasesPct)}% (${rel.bases.medidaInstavel ? 'INSTAVEL >15%' : 'estavel <=15%'})`,
	);
	linhas.push(
		`Calor (B5 vs B1 quente): ${rel.perdaCalorPct >= 0 ? '+' : ''}${fmt(rel.perdaCalorPct)}%${rel.calorDetectado ? ' (ALERTA)' : ' (estavel)'}`,
	);
	linhas.push(`Tetos: ${rel.textoTetoResumo}`);
	linhas.push(
		`Aquecimento: ${rel.aquecimento.executado ? `${fmt(rel.aquecimento.duracaoS)}s (${rel.aquecimento.estabilizou ? 'estabilizou' : 'teto'})` : 'PULADO'}`,
	);

	linhas.push('');
	linhas.push('O QUE PESOU MAIS (vs bases vizinhas):');
	for (let i = 0; i < Math.min(5, rel.oQuePesouMais.length); i++) {
		const imp = rel.oQuePesouMais[i];
		const s = imp.deltaPct >= 0 ? '+' : '';
		linhas.push(
			`${i + 1}. ${imp.fatorCurto}: ${s}${fmt(imp.deltaPct)}% (${fmt(imp.msBaseVizinha)}->${fmt(imp.msComparado)}ms)`,
		);
	}

	linhas.push('');
	linhas.push('BASES (5):');
	for (const d of rel.degraus.filter((x) => x.ehBase)) {
		const cor = d.passou60fps ? '60+' : d.passou30fps ? '30+' : 'FAL';
		linhas.push(
			`[${cor}] ${d.fatorRotulo}: ${fmt(d.msPorCenaSync)}ms | ${fmt(d.fpsMedio)}fps | p95 ${fmt(d.p95Ms)} | ${d.engasgos50ms}e | ${fmt(d.folga30fps)}x`,
		);
	}

	linhas.push('');
	linhas.push('DEGRAUS (14):');
	for (const d of rel.degraus.filter((x) => !x.ehBase)) {
		const cor = d.passou60fps ? '60+' : d.passou30fps ? '30+' : 'FAL';
		linhas.push(
			`[${cor}] ${d.fatorRotulo}: ${fmt(d.msPorCenaSync)}ms | ${fmt(d.fpsMedio)}fps | p95 ${fmt(d.p95Ms)} | ${d.engasgos50ms}e | ${fmt(d.folga30fps)}x`,
		);
	}

	return linhas.join('\n');
}

export async function executarEscadaP4(
	cena: CenaP4,
	opcoes: OpcoesEscadaP4 = {},
): Promise<RelatorioEscadaP4> {
	// 19 degraus × ~6 s + aquecimento (~6-10 s) = ~2 min a ~2 min 45 s (até ~3 min no celular)
	const duracaoQuadrosMs = opcoes.duracaoQuadrosMs ?? 4500;
	const duracaoAquecimentoMs = opcoes.duracaoAquecimentoMs ?? 260;
	const tetoAquecimentoGlobalMs = opcoes.tetoAquecimentoGlobalMs ?? 12000;
	const sabotagem = opcoes.sabotagem ?? 'nenhuma';
	const duracaoEstimadaPorDegrauS = (duracaoQuadrosMs + duracaoAquecimentoMs + 1400) / 1000;

	const inicioGeralMs = performance.now();
	const memoriaInicio = cena.obterMemoria();
	const perdasAntes = cena.obterPerdasContexto();

	// 1. Aquecimento global sem nota (compila variantes + estabiliza ritmo)
	const aquecimento = await aquecerSistemaGlobal({
		cena,
		tetoEstabilizacaoMs: tetoAquecimentoGlobalMs,
		duracaoRestanteEstimadaS: DEGRAUS_ESCADA_P4.length * duracaoEstimadaPorDegrauS,
		sabotagem,
		aoProgredir: opcoes.aoProgredir,
		sinal: opcoes.sinalCancelamento,
	});

	// 2. Medição dos 19 degraus (5 bases + 14 fatores)
	const degraus: ResultadoDegrauP4[] = [];
	for (let i = 0; i < DEGRAUS_ESCADA_P4.length; i++) {
		const degrau = DEGRAUS_ESCADA_P4[i];
		const res = await medirDegrauUnico({
			cena,
			degrau,
			indice: i,
			total: DEGRAUS_ESCADA_P4.length,
			duracaoQuadrosMs,
			duracaoAquecimentoMs,
			sabotagem,
			duracaoEstimadaPorDegrauS,
			aoProgredir: opcoes.aoProgredir,
			sinal: opcoes.sinalCancelamento,
		});
		degraus.push(res);
	}

	interpolarBasesVizinhas(degraus);
	const bases = calcularResumoBases(degraus);

	const memoriaFim = cena.obterMemoria();
	const perdasDepois = cena.obterPerdasContexto();
	const duracaoTotalS = Number(((performance.now() - inicioGeralMs) / 1000).toFixed(1));

	// Calor: última base (base-5) contra primeira base quente (base-1)
	const base1 = degraus.find((d) => d.id === 'base-1');
	const base5 = degraus.find((d) => d.id === 'base-5');
	const perdaCalorPct =
		base1 && base5 && base1.msPorCenaSync > 0.01
			? Number((((base5.msPorCenaSync - base1.msPorCenaSync) / base1.msPorCenaSync) * 100).toFixed(1))
			: 0;

	// Veredito sempre pela mediana das 5 bases (e amarelo "instável" se dispersão > 15%)
	const basePassou30 =
		bases.fpsMedioMediana >= 28.5 && bases.folga30Mediana >= 1.0 && bases.p95MsMediana <= 42;
	const basePassou60 =
		bases.fpsMedioMediana >= 55 && bases.folga60Mediana >= 1.0 && bases.p95MsMediana <= 22;
	const veredito: VereditoP4 = bases.medidaInstavel
		? 'instavel'
		: basePassou60
			? 'verde-60'
			: basePassou30
				? 'verde-30'
				: 'vermelho';

	// Tetos monotônicos coerentes (20k usa a mediana das bases)
	const d5k = degraus.find((d) => d.id === 'tris-5k');
	const d10k = degraus.find((d) => d.id === 'tris-10k');
	const d40k = degraus.find((d) => d.id === 'tris-40k');

	const mono30 = calcularTetoMonotonico([
		{ tris: 5000, passou: Boolean(d5k?.passou30fps) },
		{ tris: 10000, passou: Boolean(d10k?.passou30fps) },
		{ tris: 20000, passou: basePassou30 },
		{ tris: 40000, passou: Boolean(d40k?.passou30fps) },
	]);
	const mono60 = calcularTetoMonotonico([
		{ tris: 5000, passou: Boolean(d5k?.passou60fps) },
		{ tris: 10000, passou: Boolean(d10k?.passou60fps) },
		{ tris: 20000, passou: basePassou60 },
		{ tris: 40000, passou: Boolean(d40k?.passou60fps) },
	]);

	const textoTetoResumo = `${formatarFraseTeto(30, mono30.teto, mono30.naoMonotonico)} · ${formatarFraseTeto(60, mono60.teto, mono60.naoMonotonico)}`;

	const oQuePesouMais = calcularImpactos(degraus);
	const reiniciosSegundoPlanoTotal = degraus.reduce((s, d) => s + d.reiniciosSegundoPlano, 0);

	const dims = cena.palco.obterDimensoes();
	const baseSemTexto: Omit<RelatorioEscadaP4, 'textoCopiavel'> = {
		versao: 'p4-r2',
		dataIso: new Date().toISOString().slice(0, 19).replace('T', ' '),
		duracaoTotalS,
		url: window.location.href,
		userAgent: navigator.userAgent,
		telaCss: `${dims.largura}×${dims.altura}`,
		dprNativo: Number((window.devicePixelRatio || 1).toFixed(2)),
		gpu: cena.gpu,
		memoriaInicio,
		memoriaFim,
		perdasContexto: perdasDepois.perdas - perdasAntes.perdas,
		restauracoesContexto: perdasDepois.restauracoes - perdasAntes.restauracoes,
		reiniciosSegundoPlanoTotal,
		aquecimento,
		bases,
		degraus,
		veredito,
		basePassou30,
		basePassou60,
		tetoTris30fps: mono30.teto,
		tetoTris60fps: mono60.teto,
		naoMonotonico30: mono30.naoMonotonico,
		naoMonotonico60: mono60.naoMonotonico,
		textoTetoResumo,
		perdaCalorPct,
		calorDetectado: perdaCalorPct >= 12,
		oQuePesouMais,
	};

	return {
		...baseSemTexto,
		textoCopiavel: formatarTextoRelatorio(baseSemTexto),
	};
}

/**
 * Desenha o cartão-resumo PNG pronto para print ou WhatsApp.
 * Se a dispersão das bases > 15%, o cartão fica AMARELO ("MEDIDA INSTÁVEL") em vez de verde ou vermelho.
 */
export function desenharCartaoPrintP4(canvas: HTMLCanvasElement, rel: RelatorioEscadaP4): void {
	const largura = 780;
	const alturaLinha = 30;
	const topoTabela = 290;
	const altura = topoTabela + rel.degraus.length * alturaLinha + 52;
	canvas.width = largura;
	canvas.height = altura;

	const ctx = canvas.getContext('2d');
	if (!ctx) return;

	const fmt = (n: number): string => n.toFixed(1).replace('.', ',');

	ctx.fillStyle = '#FAFAF8';
	ctx.fillRect(0, 0, largura, altura);

	// Cabeçalho
	ctx.fillStyle = '#171717';
	ctx.font = '700 23px system-ui, -apple-system, Segoe UI, sans-serif';
	ctx.fillText('WhiteRoom · Teste de carga P4 (4 Mini-mundos)', 28, 42);

	ctx.fillStyle = '#52524E';
	ctx.font = '13px system-ui, -apple-system, Segoe UI, sans-serif';
	const gpuCurta = rel.gpu.renderer.length > 72 ? `${rel.gpu.renderer.slice(0, 69)}...` : rel.gpu.renderer;
	ctx.fillText(`GPU: ${gpuCurta}`, 28, 66);
	ctx.fillText(
		`Tela: ${rel.telaCss} (dpr ${rel.dprNativo}) · Duração: ${Math.round(rel.duracaoTotalS)} s · Dispersão bases: ${fmt(rel.bases.dispersaoBasesPct)}% · Perdas: ${rel.perdasContexto}`,
		28,
		86,
		largura - 56,
	);

	// Cartão de veredito (AMARELO se instável, senão VERDE ou VERMELHO pela mediana das 5 bases)
	let corBorda = '#B91C1C';
	let fundoBox = '#FEE2E2';
	let txtVeredito = 'VERMELHO: ABAIXO DE 30 FPS NA BASE (mediana 5 bases)';

	if (rel.veredito === 'instavel') {
		corBorda = '#B45309';
		fundoBox = '#FEF3C7';
		txtVeredito = `MEDIDA INSTÁVEL (dispersão das bases ${fmt(rel.bases.dispersaoBasesPct)}% > 15%)`;
	} else if (rel.veredito === 'verde-60') {
		corBorda = '#15803D';
		fundoBox = '#DCFCE7';
		txtVeredito = 'VERDE: PASSOU EM 60 FPS NA BASE (mediana 5 bases)';
	} else if (rel.veredito === 'verde-30') {
		corBorda = '#166534';
		fundoBox = '#DCFCE7';
		txtVeredito = 'VERDE: PASSOU EM 30 FPS NA BASE (não bate 60)';
	}

	ctx.fillStyle = fundoBox;
	ctx.fillRect(28, 102, largura - 56, 82);
	ctx.strokeStyle = corBorda;
	ctx.lineWidth = 2;
	ctx.strokeRect(28, 102, largura - 56, 82);

	ctx.fillStyle = corBorda;
	ctx.font = '700 18px system-ui, -apple-system, Segoe UI, sans-serif';
	ctx.fillText(txtVeredito, 42, 130, largura - 84);

	ctx.fillStyle = '#1F2937';
	ctx.font = '13px system-ui, -apple-system, Segoe UI, sans-serif';
	ctx.fillText(
		`Mediana bases: ${fmt(rel.bases.fpsMedioMediana)} fps · p95 ${fmt(rel.bases.p95MsMediana)} ms · ${fmt(rel.bases.msPorCenaMediana)} ms/cena (${fmt(rel.bases.folga30Mediana)}×) · Calor: ${rel.perdaCalorPct >= 0 ? '+' : ''}${fmt(rel.perdaCalorPct)}%`,
		42,
		154,
		largura - 84,
	);
	ctx.fillText(`Tetos: ${rel.textoTetoResumo}`, 42, 174, largura - 84);

	// Top 3 fatores (respeitando margens laterais)
	ctx.fillStyle = '#171717';
	ctx.font = '600 12px system-ui, -apple-system, Segoe UI, sans-serif';
	const resumoTop3 = rel.oQuePesouMais
		.slice(0, 3)
		.map((x, idx) => `${idx + 1}. ${x.fatorCurto} (${x.deltaPct >= 0 ? '+' : ''}${fmt(x.deltaPct)}%)`)
		.join('   ·   ');
	ctx.fillText(`Pesou mais: ${resumoTop3}`, 28, 212, largura - 56);

	// Cabeçalho da tabela
	ctx.fillStyle = '#E7E6E1';
	ctx.fillRect(28, 232, largura - 56, 34);
	ctx.fillStyle = '#272725';
	ctx.font = '700 12px system-ui, -apple-system, Segoe UI, sans-serif';
	ctx.fillText('Status', 38, 253);
	ctx.fillText('Degrau', 118, 253);
	ctx.fillText('FPS', 368, 253);
	ctx.fillText('p95', 432, 253);
	ctx.fillText('>50ms', 494, 253);
	ctx.fillText('ms/cena', 554, 253);
	ctx.fillText('Base viz.', 624, 253);
	ctx.fillText('Folga 30', 694, 253);

	for (let i = 0; i < rel.degraus.length; i++) {
		const d = rel.degraus[i];
		const y = topoTabela + i * alturaLinha;
		ctx.fillStyle = d.ehBase ? '#F3F2EC' : i % 2 === 0 ? '#FFFFFF' : '#F8F8F5';
		ctx.fillRect(28, y - 20, largura - 56, alturaLinha);

		const badgeCor = d.passou60fps ? '#15803D' : d.passou30fps ? '#16A34A' : '#DC2626';
		const badgeTxt = d.passou60fps ? '60+ OK' : d.passou30fps ? '30+ OK' : 'FALHOU';
		ctx.fillStyle = badgeCor;
		ctx.fillRect(36, y - 15, 68, 20);
		ctx.fillStyle = '#FFFFFF';
		ctx.font = '700 10.5px system-ui, -apple-system, Segoe UI, sans-serif';
		ctx.fillText(badgeTxt, 44, y - 1);

		ctx.fillStyle = '#171717';
		ctx.font = d.ehBase
			? '700 12.5px system-ui, -apple-system, Segoe UI, sans-serif'
			: '500 12.5px system-ui, -apple-system, Segoe UI, sans-serif';
		ctx.fillText(d.fatorRotulo, 118, y);
		ctx.font = '600 12px ui-monospace, Consolas, monospace';
		ctx.fillText(fmt(d.fpsMedio), 368, y);
		ctx.fillText(fmt(d.p95Ms), 432, y);
		ctx.fillText(String(d.engasgos50ms), 504, y);
		ctx.fillText(fmt(d.msPorCenaSync), 554, y);
		ctx.fillStyle = '#52524E';
		ctx.fillText(d.msBaseVizinha !== null ? fmt(d.msBaseVizinha) : '-', 628, y);
		ctx.fillStyle = d.folga30fps >= 1 ? '#15803D' : '#B91C1C';
		ctx.fillText(`${fmt(d.folga30fps)}×`, 694, y);
	}

	ctx.fillStyle = '#73736E';
	ctx.font = '11.5px system-ui, -apple-system, Segoe UI, sans-serif';
	ctx.fillText(
		`Folga real sem vsync (${rel.degraus[0]?.metodoSync ?? 'readPixels 1px'}) · Aquecimento ${fmt(rel.aquecimento.duracaoS)}s · ${rel.dataIso}`,
		28,
		altura - 14,
	);
}
