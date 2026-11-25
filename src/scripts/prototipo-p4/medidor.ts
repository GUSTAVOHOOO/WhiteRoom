import type { CenaP4, InfoGpuP4, InfoMemoriaP4, InspecaoCenaP4 } from './cena';
import { CONFIG_BASE_P4, type ConfigCenaP4, type ModoSabotagemP4 } from './parametros';

export interface DegrauEscadaP4 {
	id: string;
	titulo: string;
	grupo: 'base' | 'quarto' | 'triangulos' | 'chamadas' | 'vidro' | 'sombra' | 'dpr' | 'movimento' | 'calor';
	fatorRotulo: string;
	config: ConfigCenaP4;
}

export interface ResultadoDegrauP4 {
	id: string;
	titulo: string;
	grupo: DegrauEscadaP4['grupo'];
	fatorRotulo: string;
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
	// Classificação para leigo (verde / vermelho)
	passou30fps: boolean;
	passou60fps: boolean;
	reiniciosSegundoPlano: number;
	duracaoRealMs: number;
}

export interface ImpactoFatorP4 {
	fator: string;
	descricao: string;
	deltaPct: number;
	msComparado: number;
	msBase: number;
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
	degraus: ResultadoDegrauP4[];
	// Resumo interpretado em português simples
	basePassou30: boolean;
	basePassou60: boolean;
	tetoTris30fps: number | null;
	tetoTris60fps: number | null;
	perdaCalorPct: number;
	calorDetectado: boolean;
	oQuePesouMais: ImpactoFatorP4[];
	textoCopiavel: string;
}

export interface ProgressoEscadaP4 {
	indice: number;
	total: number;
	degrau: DegrauEscadaP4;
	fase: 'aquecimento' | 'quadros' | 'folga' | 'pausado-segundo-plano';
	restanteEstimadoS: number;
	mensagem: string;
}

export interface OpcoesEscadaP4 {
	duracaoQuadrosMs?: number;
	duracaoAquecimentoMs?: number;
	sabotagem?: ModoSabotagemP4;
	aoProgredir?: (p: ProgressoEscadaP4) => void;
	sinalCancelamento?: AbortSignal;
}

interface ExtDisjointTimerQueryWebGL2 {
	TIME_ELAPSED_EXT: number;
	GPU_DISJOINT_EXT: number;
}

const base = (parcial: Partial<ConfigCenaP4>): ConfigCenaP4 => ({
	...CONFIG_BASE_P4,
	...parcial,
});

/**
 * Escada automática de 16 degraus (um fator por vez sobre a base de 20k tris · 25 chamadas · vidro · 4096 4-MSM · dpr 2).
 * Duração padrão calibrada para ~2 min 20 s a ~2 min 35 s em celular real.
 */
export const DEGRAUS_ESCADA_P4: readonly DegrauEscadaP4[] = [
	{
		id: 'base-inicio',
		titulo: 'Base: 4 Mini-mundos (20k tris · 25 ch · vidro · 4096 4-MSM · dpr 2)',
		grupo: 'base',
		fatorRotulo: 'Base (início frio)',
		config: base({}),
	},
	{
		id: 'so-quarto',
		titulo: 'Só o Quarto (sem Mini-mundos nem Vitrines)',
		grupo: 'quarto',
		fatorRotulo: 'Só o Quarto',
		config: base({ comMundos: false }),
	},
	{
		id: 'tris-5k',
		titulo: 'Triângulos: 5 mil por Mini-mundo (20 mil no total)',
		grupo: 'triangulos',
		fatorRotulo: '5k tris / mundo',
		config: base({ trisPorMundo: 5000 }),
	},
	{
		id: 'tris-10k',
		titulo: 'Triângulos: 10 mil por Mini-mundo (40 mil no total)',
		grupo: 'triangulos',
		fatorRotulo: '10k tris / mundo',
		config: base({ trisPorMundo: 10000 }),
	},
	{
		id: 'tris-40k',
		titulo: 'Triângulos: 40 mil por Mini-mundo (160 mil no total)',
		grupo: 'triangulos',
		fatorRotulo: '40k tris / mundo',
		config: base({ trisPorMundo: 40000 }),
	},
	{
		id: 'chamadas-10',
		titulo: 'Chamadas: 10 por Mini-mundo',
		grupo: 'chamadas',
		fatorRotulo: '10 chamadas / mundo',
		config: base({ chamadasPorMundo: 10 }),
	},
	{
		id: 'chamadas-50',
		titulo: 'Chamadas: 50 por Mini-mundo',
		grupo: 'chamadas',
		fatorRotulo: '50 chamadas / mundo',
		config: base({ chamadasPorMundo: 50 }),
	},
	{
		id: 'sem-vidro',
		titulo: 'Vidro: desligado (sem os 5 painéis transparentes)',
		grupo: 'vidro',
		fatorRotulo: 'Sem vidro',
		config: base({ vidro: false }),
	},
	{
		id: 'sombra-2048',
		titulo: 'Sombra: mapa 2048 sem momentos',
		grupo: 'sombra',
		fatorRotulo: 'Sombra 2048 sem 4-MSM',
		config: base({ sombra: '2048-sem-msm' }),
	},
	{
		id: 'sem-sombra',
		titulo: 'Sombra: desligada',
		grupo: 'sombra',
		fatorRotulo: 'Sem sombra',
		config: base({ sombra: 'sem-sombra' }),
	},
	{
		id: 'dpr-1',
		titulo: 'Resolução: dpr 1',
		grupo: 'dpr',
		fatorRotulo: 'dpr 1',
		config: base({ dpr: 1 }),
	},
	{
		id: 'dpr-15',
		titulo: 'Resolução: dpr 1,5',
		grupo: 'dpr',
		fatorRotulo: 'dpr 1,5',
		config: base({ dpr: 1.5 }),
	},
	{
		id: 'dpr-3',
		titulo: 'Resolução: dpr 3',
		grupo: 'dpr',
		fatorRotulo: 'dpr 3',
		config: base({ dpr: 3 }),
	},
	{
		id: 'camera-andando',
		titulo: 'Câmera andando (aproximação do visitante)',
		grupo: 'movimento',
		fatorRotulo: 'Câmera andando',
		config: base({ camera: 'aproximacao' }),
	},
	{
		id: 'um-animado',
		titulo: 'Movimento: 1 Mini-mundo animado e 3 pausados',
		grupo: 'movimento',
		fatorRotulo: '1 Mini-mundo ativo',
		config: base({ animacao: 'um-ativo' }),
	},
	{
		id: 'base-calor',
		titulo: 'Repetição do 1º degrau (conferir perda por calor)',
		grupo: 'calor',
		fatorRotulo: 'Base (fim / calor)',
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
	const pixelSync = new Uint8Array(4);

	let reiniciosSegundoPlano = 0;

	const reportar = (fase: ProgressoEscadaP4['fase'], mensagem: string): void => {
		const restanteEstimadoS = Math.max(1, Math.round((total - indice) * duracaoEstimadaPorDegrauS));
		aoProgredir?.({
			indice,
			total,
			degrau,
			fase,
			restanteEstimadoS,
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

	// Loop de tentativa: se a aba for para segundo plano no meio, descarta amostras e recomeça o degrau
	for (;;) {
		if (document.hidden) {
			reportar('pausado-segundo-plano', 'Aba em segundo plano — aguardando você voltar para recomeçar este degrau.');
			await aguardarAbaVisivel(sinal);
			reiniciosSegundoPlano++;
		}

		let interrompidoPorOcultacao = false;
		const onVis = (): void => {
			if (document.hidden) {
				interrompidoPorOcultacao = true;
			}
		};
		document.addEventListener('visibilitychange', onVis);

		const queriesPendentes: WebGLQuery[] = [];

		try {
			const inicioDegrauMs = performance.now();
			const configEfetiva: ConfigCenaP4 = {
				...degrau.config,
				sabotagem,
			};

			// 1. Aplicar cena + aquecimento
			reportar('aquecimento', 'Preparando cenário e compilando shaders...');
			let inspecao: InspecaoCenaP4 = cena.aplicarConfig(configEfetiva);
			const tAq0 = performance.now();
			let quadrosAq = 0;
			while (quadrosAq < 6 || performance.now() - tAq0 < duracaoAquecimentoMs) {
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

			inspecao = cena.obterInspecao();

			// 2. Fase A: tempo entre quadros (rAF) + EXT_disjoint_timer_query_webgl2 quando disponível
			reportar('quadros', 'Medindo fluidez e engasgos...');
			const deltasMs: number[] = [];
			const gpuSamplesMs: number[] = [];

			// Limpa flag de disjoint antes da coleta
			if (gl2 && timerExt) {
				gl2.getParameter(timerExt.GPU_DISJOINT_EXT);
			}

			let ultimoTs = await aguardarRaf(sinal);
			const inicioColetaMs = performance.now();
			let queryAtiva = false;
			let descartesIniciais = 3;

			while (performance.now() - inicioColetaMs < duracaoQuadrosMs || deltasMs.length < 18) {
				const ts = await aguardarRaf(sinal);
				if (interrompidoPorOcultacao || document.hidden) break;

				const dt = ts - ultimoTs;
				ultimoTs = ts;
				if (descartesIniciais > 0) {
					descartesIniciais--;
				} else if (dt > 0.1 && dt < 2000) {
					deltasMs.push(dt);
				}

				cena.atualizarAnimacao(ts * 0.001);

				// Coleta queries GPU prontas (sem bloquear)
				if (gl2 && timerExt && queriesPendentes.length > 0) {
					const disjoint = Boolean(gl2.getParameter(timerExt.GPU_DISJOINT_EXT));
					while (queriesPendentes.length > 0) {
						const q = queriesPendentes[0];
						const pronta = Boolean(gl2.getQueryParameter(q, gl2.QUERY_RESULT_AVAILABLE));
						if (!pronta) break;
						queriesPendentes.shift();
						if (!disjoint) {
							const ns = Number(gl2.getQueryParameter(q, gl2.QUERY_RESULT) ?? 0);
							if (ns > 0 && ns < 5e9) {
								gpuSamplesMs.push(ns / 1e6);
							}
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

				// Trava de segurança para CPU muito lenta não passar de 12 s na Fase A
				if (performance.now() - inicioColetaMs > Math.max(duracaoQuadrosMs * 2, 11000)) {
					break;
				}
			}

			if (interrompidoPorOcultacao || document.hidden) {
				limparQueries(queriesPendentes);
				reiniciosSegundoPlano++;
				continue;
			}

			// 3. Fase B: medida anti-vsync (desenhar N vezes no mesmo quadro até passar de 33,33 ms + sync GPU)
			reportar('folga', 'Medindo folga real sem trava de vsync...');

			// Sincronia síncrona universal: 1 px readPixels (+ fenceSync + flush em WebGL2)
			const sincronizarGpu = (): void => {
				if (gl2 && typeof gl2.fenceSync === 'function') {
					const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
					gl2.flush();
					gl2.readPixels(0, 0, 1, 1, gl2.RGBA, gl2.UNSIGNED_BYTE, pixelSync);
					if (sync) gl2.deleteSync(sync);
				} else {
					gl.flush();
					gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixelSync);
				}
			};

			// Aquecimento de sincronia
			await aguardarRaf(sinal);
			cena.desenharUmQuadro();
			sincronizarGpu();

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
				if (dtSync >= 33.33) break;
			}

			if (interrompidoPorOcultacao || document.hidden) {
				limparQueries(queriesPendentes);
				reiniciosSegundoPlano++;
				continue;
			}

			// Mais 2 repetições no N que cruzou 33,33 ms para tomar a mediana (evita pico isolado de GC)
			const amostrasSync: number[] = [tempoUltrapassouMs];
			for (let r = 0; r < 2; r++) {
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

			// Última colheita de GPU timer queries antes de descartar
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

			// Estatísticas finais do degrau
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

			const metodoSync = cena.gpu.temFenceSync ? 'fenceSync + readPixels 1px' : 'readPixels 1px';

			return {
				id: degrau.id,
				titulo: degrau.titulo,
				grupo: degrau.grupo,
				fatorRotulo: degrau.fatorRotulo,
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

function calcularImpactos(degraus: ResultadoDegrauP4[]): ImpactoFatorP4[] {
	const porId = new Map(degraus.map((d) => [d.id, d]));
	const base = porId.get('base-inicio');
	if (!base || base.msPorCenaSync <= 0.01) return [];

	const msBase = base.msPorCenaSync;
	const impactos: ImpactoFatorP4[] = [];

	const registrar = (fator: string, descricao: string, alvoId: string, invertido = false): void => {
		const alvo = porId.get(alvoId);
		if (!alvo) return;
		// invertido=true significa que desligar o fator REDUZ tempo; o peso do fator é quanto ele custa na base
		const deltaPct = invertido
			? ((msBase - alvo.msPorCenaSync) / Math.max(0.01, msBase)) * 100
			: ((alvo.msPorCenaSync - msBase) / Math.max(0.01, msBase)) * 100;
		impactos.push({
			fator,
			descricao,
			deltaPct: Number(deltaPct.toFixed(1)),
			msComparado: alvo.msPorCenaSync,
			msBase,
		});
	};

	registrar('4 Mini-mundos (vs só Quarto)', 'Custo de adicionar os 4 Mini-mundos + Vitrines sobre o Quarto vazio', 'so-quarto', true);
	registrar('Resolução dpr 3 (vs dpr 2)', 'Subir dpr de 2 para 3 (mais pixels desenhados)', 'dpr-3', false);
	registrar('Economia de dpr 1 (vs dpr 2)', 'Quanto alivia baixar de dpr 2 para dpr 1', 'dpr-1', true);
	registrar('Sombra 4096 + 4-MSM (vs sem sombra)', 'Custo total da sombra do Quarto na base', 'sem-sombra', true);
	registrar('Momentos 4-MSM + 4096 (vs 2048 sem MSM)', 'Diferença da sombra 4096 4-MSM para 2048 sem momentos', 'sombra-2048', true);
	registrar('Vidro de 5 painéis', 'Custo da transparência dos 4 vidros', 'sem-vidro', true);
	registrar('Dobrar triângulos (40k vs 20k)', 'Subir de 20 mil para 40 mil triângulos por Mini-mundo', 'tris-40k', false);
	registrar('Dobrar chamadas (50 vs 25)', 'Subir de 25 para 50 chamadas por Mini-mundo', 'chamadas-50', false);
	registrar('Câmera andando (aproximação)', 'Custo de aproximar da Vitrine (vidro ocupa mais tela)', 'camera-andando', false);
	registrar('1 Mini-mundo animado', 'Custo de animar 1 Mini-mundo mantendo 3 pausados', 'um-animado', false);

	impactos.sort((a, b) => b.deltaPct - a.deltaPct);
	return impactos;
}

export function formatarTextoRelatorio(rel: Omit<RelatorioEscadaP4, 'textoCopiavel'>): string {
	const linhas: string[] = [];
	const base = rel.degraus.find((d) => d.id === 'base-inicio');
	const fmt = (n: number): string => n.toFixed(1).replace('.', ',');

	linhas.push('=== WHITEROOM · TESTE DE CARGA P4 (4 MINI-MUNDOS) ===');
	linhas.push(`Data: ${rel.dataIso} · Duração: ${Math.round(rel.duracaoTotalS)} s`);
	linhas.push(`Tela: ${rel.telaCss} (dpr nativo ${rel.dprNativo}) · GPU: ${rel.gpu.renderer}`);
	linhas.push(
		`WebGL2: ${rel.gpu.isWebGL2 ? 'sim' : 'não'} · Timer GPU: ${rel.gpu.temTimerQueryWebGL2 ? 'sim' : 'não'} · Perdas de contexto: ${rel.perdasContexto}`,
	);
	if (rel.memoriaInicio.disponivel) {
		linhas.push(
			`Memória JS: início ${rel.memoriaInicio.usadaMb} MB → fim ${rel.memoriaFim.usadaMb} MB (geometrias: ${rel.memoriaFim.geometriasThree}, texturas: ${rel.memoriaFim.texturasThree})`,
		);
	} else {
		linhas.push(
			`Memória JS: indisponível neste navegador (geometrias Three: ${rel.memoriaFim.geometriasThree}, texturas: ${rel.memoriaFim.texturasThree})`,
		);
	}
	linhas.push('');
	linhas.push(
		`VEREDITO BASE (20k tris · 25 chamadas · vidro · 4096 4-MSM · dpr 2): ` +
			`${rel.basePassou60 ? 'VERDE 60+ FPS' : rel.basePassou30 ? 'VERDE 30+ FPS (não bate 60)' : 'VERMELHO (< 30 FPS)'}` +
			(base
				? ` · ${fmt(base.fpsMedio)} fps médio · p95 ${fmt(base.p95Ms)} ms · folga real ${fmt(base.msPorCenaSync)} ms/cena (${fmt(base.folga30fps)}× p/ 30 fps)`
				: ''),
	);
	linhas.push(
		`Teto de triângulos por Mini-mundo: 30 fps → ${rel.tetoTris30fps ? `${rel.tetoTris30fps / 1000}k` : 'nenhum'} · 60 fps → ${rel.tetoTris60fps ? `${rel.tetoTris60fps / 1000}k` : 'nenhum'}`,
	);
	linhas.push(
		`Perda por calor (1º degrau vs repetição no fim): ${rel.perdaCalorPct > 0 ? '+' : ''}${fmt(rel.perdaCalorPct)}% no tempo por cena${rel.calorDetectado ? ' (ALERTA: aquecimento perceptível)' : ' (estável)'}`,
	);
	linhas.push('');
	linhas.push('O QUE PESOU MAIS (sobre o tempo real sem vsync):');
	for (const imp of rel.oQuePesouMais.slice(0, 5)) {
		const sinal = imp.deltaPct >= 0 ? '+' : '';
		linhas.push(`- ${imp.fator}: ${sinal}${fmt(imp.deltaPct)}% (${fmt(imp.msBase)} ms → ${fmt(imp.msComparado)} ms)`);
	}
	linhas.push('');
	linhas.push('DEGRAUS (cor | degrau | FPS | p95 | pior | >50ms | ms/cena sync | folga 30fps | N×):');
	for (const d of rel.degraus) {
		const cor = d.passou60fps ? 'VERDE 60' : d.passou30fps ? 'VERDE 30' : 'VERMELHO';
		const gpuTxt = d.gpuTimerMediaMs !== null ? ` | GPU ${fmt(d.gpuTimerMediaMs)}ms` : '';
		linhas.push(
			`[${cor}] ${d.fatorRotulo} | ${fmt(d.fpsMedio)} fps | p95 ${fmt(d.p95Ms)} ms | pior ${fmt(d.piorMs)} ms | ${d.engasgos50ms} eng. | ${fmt(d.msPorCenaSync)} ms/cena | folga ${fmt(d.folga30fps)}× | N=${d.nAte33ms}${gpuTxt}`,
		);
	}
	return linhas.join('\n');
}

export async function executarEscadaP4(
	cena: CenaP4,
	opcoes: OpcoesEscadaP4 = {},
): Promise<RelatorioEscadaP4> {
	// Padrão calibrado para ~2 min 20 s a ~2 min 35 s nos 16 degraus (~7,5 s rAF + aquec + folga)
	const duracaoQuadrosMs = opcoes.duracaoQuadrosMs ?? 7500;
	const duracaoAquecimentoMs = opcoes.duracaoAquecimentoMs ?? 450;
	const sabotagem = opcoes.sabotagem ?? 'nenhuma';
	const duracaoEstimadaPorDegrauS = (duracaoQuadrosMs + duracaoAquecimentoMs + 1600) / 1000;

	const inicioGeralMs = performance.now();
	const memoriaInicio = cena.obterMemoria();
	const perdasAntes = cena.obterPerdasContexto();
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

	const memoriaFim = cena.obterMemoria();
	const perdasDepois = cena.obterPerdasContexto();
	const duracaoTotalS = Number(((performance.now() - inicioGeralMs) / 1000).toFixed(1));

	const baseIni = degraus.find((d) => d.id === 'base-inicio');
	const baseFim = degraus.find((d) => d.id === 'base-calor');
	const perdaCalorPct =
		baseIni && baseFim && baseIni.msPorCenaSync > 0.01
			? Number((((baseFim.msPorCenaSync - baseIni.msPorCenaSync) / baseIni.msPorCenaSync) * 100).toFixed(1))
			: 0;

	const degrausTris = [
		{ tris: 5000, res: degraus.find((d) => d.id === 'tris-5k') },
		{ tris: 10000, res: degraus.find((d) => d.id === 'tris-10k') },
		{ tris: 20000, res: baseIni },
		{ tris: 40000, res: degraus.find((d) => d.id === 'tris-40k') },
	];

	let tetoTris30fps: number | null = null;
	let tetoTris60fps: number | null = null;
	for (const item of degrausTris) {
		if (item.res?.passou30fps) tetoTris30fps = item.tris;
		if (item.res?.passou60fps) tetoTris60fps = item.tris;
	}

	const oQuePesouMais = calcularImpactos(degraus);
	const reiniciosSegundoPlanoTotal = degraus.reduce((s, d) => s + d.reiniciosSegundoPlano, 0);

	const dims = cena.palco.obterDimensoes();
	const baseSemTexto: Omit<RelatorioEscadaP4, 'textoCopiavel'> = {
		versao: 'p4-v1',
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
		degraus,
		basePassou30: Boolean(baseIni?.passou30fps),
		basePassou60: Boolean(baseIni?.passou60fps),
		tetoTris30fps,
		tetoTris60fps,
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
 * Desenha uma imagem simples de resumo (PNG pronto para print ou WhatsApp) em um <canvas> 2D.
 */
export function desenharCartaoPrintP4(canvas: HTMLCanvasElement, rel: RelatorioEscadaP4): void {
	const largura = 780;
	const alturaLinha = 34;
	const topoTabela = 278;
	const altura = topoTabela + rel.degraus.length * alturaLinha + 54;
	canvas.width = largura;
	canvas.height = altura;

	const ctx = canvas.getContext('2d');
	if (!ctx) return;

	const fmt = (n: number): string => n.toFixed(1).replace('.', ',');

	ctx.fillStyle = '#FAFAF8';
	ctx.fillRect(0, 0, largura, altura);

	// Cabeçalho
	ctx.fillStyle = '#171717';
	ctx.font = '700 24px system-ui, -apple-system, Segoe UI, sans-serif';
	ctx.fillText('WhiteRoom · Teste de carga P4 (4 Mini-mundos)', 28, 44);

	ctx.fillStyle = '#52524E';
	ctx.font = '14px system-ui, -apple-system, Segoe UI, sans-serif';
	const gpuCurta = rel.gpu.renderer.length > 68 ? `${rel.gpu.renderer.slice(0, 65)}...` : rel.gpu.renderer;
	ctx.fillText(`GPU: ${gpuCurta}`, 28, 70);
	ctx.fillText(
		`Tela: ${rel.telaCss} (dpr ${rel.dprNativo}) · Duração: ${Math.round(rel.duracaoTotalS)} s · Perdas WebGL: ${rel.perdasContexto}`,
		28,
		92,
	);

	// Cartão de veredito
	const corVeredito = rel.basePassou60 ? '#15803D' : rel.basePassou30 ? '#166534' : '#B91C1C';
	const fundoVeredito = rel.basePassou30 ? '#DCFCE7' : '#FEE2E2';
	ctx.fillStyle = fundoVeredito;
	ctx.fillRect(28, 108, largura - 56, 72);
	ctx.strokeStyle = corVeredito;
	ctx.lineWidth = 2;
	ctx.strokeRect(28, 108, largura - 56, 72);

	ctx.fillStyle = corVeredito;
	ctx.font = '700 20px system-ui, -apple-system, Segoe UI, sans-serif';
	const txtVeredito = rel.basePassou60
		? 'PASSOU EM 60 FPS (base 20k tris · 25 chamadas)'
		: rel.basePassou30
			? 'PASSOU EM 30 FPS (base 20k tris · não chega em 60)'
			: 'ABAIXO DE 30 FPS NA BASE (20k tris · 25 chamadas)';
	ctx.fillText(txtVeredito, 44, 138);

	ctx.fillStyle = '#1F2937';
	ctx.font = '14px system-ui, -apple-system, Segoe UI, sans-serif';
	const topPeso = rel.oQuePesouMais[0];
	const linhaPeso = topPeso
		? `Pesou mais: ${topPeso.fator} (${topPeso.deltaPct >= 0 ? '+' : ''}${fmt(topPeso.deltaPct)}%) · Calor: ${rel.perdaCalorPct >= 0 ? '+' : ''}${fmt(rel.perdaCalorPct)}%`
		: `Calor: ${rel.perdaCalorPct >= 0 ? '+' : ''}${fmt(rel.perdaCalorPct)}%`;
	ctx.fillText(linhaPeso, 44, 164);

	// Top 3 fatores (respeitando margem direita de 28 px)
	ctx.fillStyle = '#171717';
	ctx.font = '600 12px system-ui, -apple-system, Segoe UI, sans-serif';
	const resumoTop3 = rel.oQuePesouMais
		.slice(0, 3)
		.map((x, idx) => `${idx + 1}. ${x.fator} (${x.deltaPct >= 0 ? '+' : ''}${fmt(x.deltaPct)}%)`)
		.join('  ·  ');
	ctx.fillText(resumoTop3, 28, 206, largura - 56);

	// Cabeçalho da tabela
	ctx.fillStyle = '#E7E6E1';
	ctx.fillRect(28, 226, largura - 56, 36);
	ctx.fillStyle = '#272725';
	ctx.font = '700 13px system-ui, -apple-system, Segoe UI, sans-serif';
	ctx.fillText('Status', 38, 249);
	ctx.fillText('Degrau', 124, 249);
	ctx.fillText('FPS', 402, 249);
	ctx.fillText('p95', 466, 249);
	ctx.fillText('>50ms', 534, 249);
	ctx.fillText('ms/cena', 598, 249);
	ctx.fillText('Folga 30', 674, 249);

	for (let i = 0; i < rel.degraus.length; i++) {
		const d = rel.degraus[i];
		const y = topoTabela + i * alturaLinha;
		ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#F4F4F0';
		ctx.fillRect(28, y - 22, largura - 56, alturaLinha);

		const badgeCor = d.passou60fps ? '#15803D' : d.passou30fps ? '#16A34A' : '#DC2626';
		const badgeTxt = d.passou60fps ? '60+ OK' : d.passou30fps ? '30+ OK' : 'FALHOU';
		ctx.fillStyle = badgeCor;
		ctx.fillRect(36, y - 16, 74, 22);
		ctx.fillStyle = '#FFFFFF';
		ctx.font = '700 11px system-ui, -apple-system, Segoe UI, sans-serif';
		ctx.fillText(badgeTxt, 46, y - 1);

		ctx.fillStyle = '#171717';
		ctx.font = '500 13px system-ui, -apple-system, Segoe UI, sans-serif';
		ctx.fillText(d.fatorRotulo, 124, y);
		ctx.font = '600 13px ui-monospace, Consolas, monospace';
		ctx.fillText(fmt(d.fpsMedio), 402, y);
		ctx.fillText(`${fmt(d.p95Ms)}`, 466, y);
		ctx.fillText(String(d.engasgos50ms), 544, y);
		ctx.fillText(`${fmt(d.msPorCenaSync)}`, 598, y);
		ctx.fillStyle = d.folga30fps >= 1 ? '#15803D' : '#B91C1C';
		ctx.fillText(`${fmt(d.folga30fps)}×`, 674, y);
	}

	ctx.fillStyle = '#73736E';
	ctx.font = '12px system-ui, -apple-system, Segoe UI, sans-serif';
	ctx.fillText(
		`Folga real medida sem trava de vsync (${rel.degraus[0]?.metodoSync ?? 'readPixels 1px'}) · ${rel.dataIso}`,
		28,
		altura - 16,
	);
}
