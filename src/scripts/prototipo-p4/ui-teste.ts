import { criarCenaP4, type CenaP4 } from './cena';
import {
	DEGRAUS_ESCADA_P4,
	desenharCartaoPrintP4,
	executarEscadaP4,
	LIMITE_DISPERSAO_BASES_PCT,
	type OpcoesEscadaP4,
	type RelatorioEscadaP4,
} from './medidor';
import { lerConfigUrlP4 } from './parametros';

declare global {
	interface Window {
		__wrP4Teste?: {
			iniciar: (opcoes?: Partial<OpcoesEscadaP4>) => Promise<RelatorioEscadaP4 | null>;
			cancelar: () => void;
			obterUltimoRelatorio: () => RelatorioEscadaP4 | null;
			obterEstado: () => 'inicio' | 'rodando' | 'resultado';
			obterCena: () => CenaP4;
		};
	}
}

interface WakeLockSentinelLike {
	release: () => Promise<void>;
}

function formatarSegundos(seg: number): string {
	const s = Math.max(0, Math.round(seg));
	const min = Math.floor(s / 60);
	const resto = s % 60;
	if (min === 0) return `${resto} s`;
	return `${min} min ${String(resto).padStart(2, '0')} s`;
}

async function copiarTextoSeguro(texto: string): Promise<boolean> {
	try {
		if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
			await navigator.clipboard.writeText(texto);
			return true;
		}
	} catch {
		// tenta fallback abaixo
	}

	try {
		const ta = document.createElement('textarea');
		ta.value = texto;
		ta.setAttribute('readonly', '');
		ta.style.position = 'fixed';
		ta.style.left = '-9999px';
		document.body.appendChild(ta);
		ta.select();
		const ok = document.execCommand('copy');
		ta.remove();
		return ok;
	} catch {
		return false;
	}
}

export function iniciarPaginaTesteP4(): void {
	const canvasCena = document.querySelector<HTMLCanvasElement>('[data-p4-teste-canvas]');
	if (!canvasCena) return;

	const cfgUrl = lerConfigUrlP4();
	const params = new URLSearchParams(window.location.search);

	const telaInicio = document.querySelector<HTMLElement>('[data-p4-tela="inicio"]');
	const telaRodando = document.querySelector<HTMLElement>('[data-p4-tela="rodando"]');
	const telaResultado = document.querySelector<HTMLElement>('[data-p4-tela="resultado"]');

	const btnComecar = document.querySelector<HTMLButtonElement>('[data-p4-btn-comecar]');
	const btnCancelar = document.querySelector<HTMLButtonElement>('[data-p4-btn-cancelar]');
	const btnCopiar = document.querySelector<HTMLButtonElement>('[data-p4-btn-copiar]');
	const btnBaixarImg = document.querySelector<HTMLAnchorElement>('[data-p4-btn-baixar-img]');
	const btnRepetir = document.querySelector<HTMLButtonElement>('[data-p4-btn-repetir]');
	const feedbackCopiar = document.querySelector<HTMLElement>('[data-p4-feedback-copiar]');

	const elProgressoContagem = document.querySelector<HTMLElement>('[data-p4-progresso-contagem]');
	const elProgressoTitulo = document.querySelector<HTMLElement>('[data-p4-progresso-titulo]');
	const elProgressoFase = document.querySelector<HTMLElement>('[data-p4-progresso-fase]');
	const elProgressoTempo = document.querySelector<HTMLElement>('[data-p4-progresso-tempo]');
	const elBarra = document.querySelector<HTMLElement>('[data-p4-barra]');

	const elVereditoBox = document.querySelector<HTMLElement>('[data-p4-veredito-box]');
	const elVereditoTitulo = document.querySelector<HTMLElement>('[data-p4-veredito-titulo]');
	const elVereditoSub = document.querySelector<HTMLElement>('[data-p4-veredito-sub]');
	const elDispersaoTexto = document.querySelector<HTMLElement>('[data-p4-dispersao-texto]');
	const elPesouLista = document.querySelector<HTMLElement>('[data-p4-pesou-lista]');
	const elCalorTexto = document.querySelector<HTMLElement>('[data-p4-calor-texto]');
	const elTabelaCorpo = document.querySelector<HTMLElement>('[data-p4-tabela-corpo]');
	const elAparelhoInfo = document.querySelector<HTMLElement>('[data-p4-aparelho-info]');
	const elTextoCopiavel = document.querySelector<HTMLPreElement>('[data-p4-texto-copiavel]');
	const canvasPrint = document.querySelector<HTMLCanvasElement>('[data-p4-canvas-print]');

	const cena = criarCenaP4(canvasCena, {
		...cfgUrl,
		dpr: 2,
	});

	let estado: 'inicio' | 'rodando' | 'resultado' = 'inicio';
	let ultimoRelatorio: RelatorioEscadaP4 | null = null;
	let controladorAbort: AbortController | null = null;
	let wakeLock: WakeLockSentinelLike | null = null;

	const alternarTela = (nova: 'inicio' | 'rodando' | 'resultado'): void => {
		estado = nova;
		telaInicio?.classList.toggle('hidden', nova !== 'inicio');
		telaRodando?.classList.toggle('hidden', nova !== 'rodando');
		telaResultado?.classList.toggle('hidden', nova !== 'resultado');
		document.documentElement.dataset.p4TesteEstado = nova;
	};

	const renderizarResultado = (rel: RelatorioEscadaP4): void => {
		const fmt = (n: number): string => n.toFixed(1).replace('.', ',');

		if (elVereditoBox && elVereditoTitulo && elVereditoSub) {
			elVereditoBox.classList.remove(
				'border-emerald-700',
				'bg-emerald-50',
				'text-emerald-950',
				'border-red-700',
				'bg-red-50',
				'text-red-950',
				'border-amber-600',
				'bg-amber-50',
				'text-amber-950',
			);

			if (rel.veredito === 'instavel') {
				elVereditoBox.classList.add('border-amber-600', 'bg-amber-50', 'text-amber-950');
				elVereditoTitulo.textContent = 'Amarelo: medida instável (bases variaram acima de 15%)';
				elVereditoSub.textContent =
					`Dispersão entre as 5 bases: ${fmt(rel.bases.dispersaoBasesPct)}% (limite ${LIMITE_DISPERSAO_BASES_PCT}%). Feche outros aplicativos e rode novamente. Tetos observados: ${rel.textoTetoResumo}.`;
			} else if (rel.veredito === 'verde-60') {
				elVereditoBox.classList.add('border-emerald-700', 'bg-emerald-50', 'text-emerald-950');
				elVereditoTitulo.textContent = 'Verde: aguenta 60 fps na base (mediana de 5 bases)';
				elVereditoSub.textContent = `Tetos neste aparelho: ${rel.textoTetoResumo}.`;
			} else if (rel.veredito === 'verde-30') {
				elVereditoBox.classList.add('border-emerald-700', 'bg-emerald-50', 'text-emerald-950');
				elVereditoTitulo.textContent = 'Verde para 30 fps na base (não bate 60 fps)';
				elVereditoSub.textContent = `Tetos neste aparelho: ${rel.textoTetoResumo}.`;
			} else {
				elVereditoBox.classList.add('border-red-700', 'bg-red-50', 'text-red-950');
				elVereditoTitulo.textContent = 'Vermelho: não chegou em 30 fps na base (mediana de 5 bases)';
				elVereditoSub.textContent = `Tetos neste aparelho: ${rel.textoTetoResumo}.`;
			}
		}

		if (elDispersaoTexto) {
			elDispersaoTexto.textContent =
				`Mediana das 5 bases: ${fmt(rel.bases.fpsMedioMediana)} fps · p95 ${fmt(rel.bases.p95MsMediana)} ms · ${fmt(rel.bases.msPorCenaMediana)} ms/cena (${fmt(rel.bases.folga30Mediana)}× p/ 30 fps) · ` +
				`Dispersão das bases: ${fmt(rel.bases.dispersaoBasesPct)}% (${fmt(rel.bases.msPorCenaMin)} a ${fmt(rel.bases.msPorCenaMax)} ms) — ${rel.bases.medidaInstavel ? 'INSTÁVEL (> 15%)' : 'estável (≤ 15%)'}.`;
		}

		if (elPesouLista) {
			elPesouLista.replaceChildren();
			for (const imp of rel.oQuePesouMais.slice(0, 5)) {
				const li = document.createElement('li');
				li.className = 'flex items-baseline justify-between gap-3 border-b border-stone-200 py-2 text-base';
				const spanNome = document.createElement('span');
				spanNome.className = 'font-medium text-stone-900';
				spanNome.textContent = imp.fator;
				const spanVal = document.createElement('span');
				spanVal.className =
					imp.deltaPct >= 15
						? 'font-mono font-bold text-red-700'
						: 'font-mono font-semibold text-stone-700';
				const sinal = imp.deltaPct >= 0 ? '+' : '';
				spanVal.textContent = `${sinal}${fmt(imp.deltaPct)}% (${fmt(imp.msBaseVizinha)} → ${fmt(imp.msComparado)} ms)`;
				li.append(spanNome, spanVal);
				elPesouLista.appendChild(li);
			}
		}

		if (elCalorTexto) {
			const sinal = rel.perdaCalorPct >= 0 ? '+' : '';
			elCalorTexto.textContent = rel.calorDetectado
				? `Perda por calor detectada (Base 5 vs Base 1 quente): ${sinal}${fmt(rel.perdaCalorPct)}% mais lento no fim.`
				: `Calor (Base 5 vs Base 1 quente): variação de ${sinal}${fmt(rel.perdaCalorPct)}% (estável).`;
		}

		if (elTabelaCorpo) {
			elTabelaCorpo.replaceChildren();
			for (const d of rel.degraus) {
				const tr = document.createElement('tr');
				tr.className = d.ehBase
					? 'border-b border-stone-300 bg-stone-100/90 font-semibold'
					: d.passou30fps
						? 'border-b border-stone-200 bg-emerald-50/45'
						: 'border-b border-stone-200 bg-red-50/55';

				const tdStatus = document.createElement('td');
				tdStatus.className = 'px-3 py-2.5 whitespace-nowrap';
				const badge = document.createElement('span');
				badge.className = d.passou60fps
					? 'inline-block rounded bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white'
					: d.passou30fps
						? 'inline-block rounded bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white'
						: 'inline-block rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white';
				badge.textContent = d.passou60fps ? 'VERDE 60+' : d.passou30fps ? 'VERDE 30+' : 'VERMELHO';
				tdStatus.appendChild(badge);

				const tdNome = document.createElement('td');
				tdNome.className = 'px-3 py-2.5 text-sm font-medium text-stone-900';
				tdNome.textContent = d.fatorRotulo;

				const tdFps = document.createElement('td');
				tdFps.className = 'px-3 py-2.5 font-mono text-sm text-stone-900 whitespace-nowrap';
				tdFps.textContent = `${fmt(d.fpsMedio)} fps (${fmt(d.mediaMs)} ms)`;

				const tdP95 = document.createElement('td');
				tdP95.className = 'px-3 py-2.5 font-mono text-sm text-stone-700 whitespace-nowrap';
				tdP95.textContent = `${fmt(d.p95Ms)} / ${fmt(d.piorMs)} ms · ${d.engasgos50ms}`;

				const tdFolga = document.createElement('td');
				tdFolga.className = 'px-3 py-2.5 font-mono text-sm font-semibold whitespace-nowrap';
				tdFolga.classList.add(d.folga30fps >= 1 ? 'text-emerald-800' : 'text-red-700');
				const refViz = !d.ehBase && d.msBaseVizinha !== null ? ` (base ${fmt(d.msBaseVizinha)})` : '';
				const gpuExtra = d.gpuTimerMediaMs !== null ? ` · GPU ${fmt(d.gpuTimerMediaMs)} ms` : '';
				tdFolga.textContent = `${fmt(d.msPorCenaSync)} ms/cena${refViz} · ${fmt(d.folga30fps)}× (N=${d.nAte33ms})${gpuExtra}`;

				tr.append(tdStatus, tdNome, tdFps, tdP95, tdFolga);
				elTabelaCorpo.appendChild(tr);
			}
		}

		if (elAparelhoInfo) {
			const memTxt = rel.memoriaInicio.disponivel
				? `${rel.memoriaInicio.usadaMb} MB → ${rel.memoriaFim.usadaMb} MB`
				: 'indisponível neste navegador';
			elAparelhoInfo.textContent = [
				`GPU: ${rel.gpu.renderer} (${rel.gpu.vendor})`,
				`Tela: ${rel.telaCss} · DPR nativo: ${rel.dprNativo} · WebGL2: ${rel.gpu.isWebGL2 ? 'sim' : 'não'}`,
				`Aquecimento: ${rel.aquecimento.executado ? `${fmt(rel.aquecimento.duracaoS)} s (${rel.aquecimento.estabilizou ? 'estabilizou ≤10%' : 'teto 12 s'}, var=${rel.aquecimento.variacaoFinalPct ?? '-'}%)` : 'pulado'}`,
				`Dispersão das 5 bases: ${fmt(rel.bases.dispersaoBasesPct)}% · Desvio Base 1 vs mediana: ${fmt(rel.bases.desvioPrimeiraBasePct)}%`,
				`Memória JS: ${memTxt} · Geometrias Three: ${rel.memoriaFim.geometriasThree} · Texturas: ${rel.memoriaFim.texturasThree}`,
				`Perdas de contexto WebGL: ${rel.perdasContexto} · Reinícios por 2º plano: ${rel.reiniciosSegundoPlanoTotal}`,
				`Sincronia anti-vsync: ${rel.degraus[0]?.metodoSync ?? 'readPixels 1px'} · EXT_disjoint_timer_query_webgl2: ${rel.gpu.temTimerQueryWebGL2 ? 'ativo' : 'indisponível'}`,
				`Duração real: ${formatarSegundos(rel.duracaoTotalS)} (${rel.degraus.length} degraus)`,
			].join('\n');
		}

		if (elTextoCopiavel) {
			elTextoCopiavel.textContent = rel.textoCopiavel;
		}

		if (canvasPrint) {
			desenharCartaoPrintP4(canvasPrint, rel);
			if (btnBaixarImg) {
				btnBaixarImg.href = canvasPrint.toDataURL('image/png');
				btnBaixarImg.download = `whiteroom-p4-${rel.dataIso.replace(/[: ]/g, '-')}.png`;
			}
		}
	};

	const iniciar = async (opcoesExtras?: Partial<OpcoesEscadaP4>): Promise<RelatorioEscadaP4 | null> => {
		if (estado === 'rodando') return null;

		controladorAbort = new AbortController();
		alternarTela('rodando');

		try {
			if ('wakeLock' in navigator && navigator.wakeLock) {
				wakeLock = await navigator.wakeLock.request('screen');
			}
		} catch {
			wakeLock = null;
		}

		const durMsParam = Number(params.get('degrau-ms') ?? '');
		const duracaoQuadrosMs =
			opcoesExtras?.duracaoQuadrosMs ??
			(Number.isFinite(durMsParam) && durMsParam >= 400 ? durMsParam : 4500);

		try {
			const rel = await executarEscadaP4(cena, {
				duracaoQuadrosMs,
				duracaoAquecimentoMs: opcoesExtras?.duracaoAquecimentoMs ?? 260,
				tetoAquecimentoGlobalMs: opcoesExtras?.tetoAquecimentoGlobalMs ?? 12000,
				sabotagem: opcoesExtras?.sabotagem ?? cfgUrl.sabotagem,
				sinalCancelamento: controladorAbort.signal,
				aoProgredir: (p) => {
					if (p.fase === 'aquecendo-global') {
						if (elProgressoContagem) elProgressoContagem.textContent = 'Aquecendo';
						if (elProgressoTitulo) elProgressoTitulo.textContent = 'Aquecendo shaders e estabilizando o ritmo';
						if (elProgressoFase) elProgressoFase.textContent = p.mensagem;
						if (elProgressoTempo) elProgressoTempo.textContent = `Cerca de ${formatarSegundos(p.restanteEstimadoS)}`;
						if (elBarra) elBarra.style.width = '4%';
						return;
					}

					const sub = p.fase === 'folga' ? 0.75 : p.fase === 'quadros' ? 0.35 : 0.1;
					const pct = Math.round(((p.indice + sub) / p.total) * 100);
					if (elProgressoContagem) {
						elProgressoContagem.textContent = `Degrau ${p.indice + 1} de ${p.total}`;
					}
					if (elProgressoTitulo) {
						elProgressoTitulo.textContent = p.tituloExibicao;
					}
					if (elProgressoFase) {
						elProgressoFase.textContent = p.mensagem;
					}
					if (elProgressoTempo) {
						elProgressoTempo.textContent = `Falta cerca de ${formatarSegundos(p.restanteEstimadoS)}`;
					}
					if (elBarra) {
						elBarra.style.width = `${Math.min(100, Math.max(4, pct))}%`;
					}
				},
			});

			ultimoRelatorio = rel;
			renderizarResultado(rel);
			alternarTela('resultado');
			return rel;
		} catch (err) {
			if ((err as Error)?.name === 'AbortError') {
				alternarTela('inicio');
				return null;
			}
			throw err;
		} finally {
			controladorAbort = null;
			if (wakeLock) {
				try {
					await wakeLock.release();
				} catch {
					// ignora
				}
				wakeLock = null;
			}
		}
	};

	const cancelar = (): void => {
		controladorAbort?.abort();
	};

	btnComecar?.addEventListener('click', () => {
		void iniciar();
	});
	btnCancelar?.addEventListener('click', cancelar);
	btnRepetir?.addEventListener('click', () => {
		void iniciar();
	});

	btnCopiar?.addEventListener('click', async () => {
		if (!ultimoRelatorio) return;
		const ok = await copiarTextoSeguro(ultimoRelatorio.textoCopiavel);
		if (feedbackCopiar) {
			feedbackCopiar.textContent = ok
				? 'Resultado copiado! Agora pode colar direto no WhatsApp.'
				: 'Não foi possível copiar sozinho — selecione o texto abaixo.';
		}
	});

	const elTotalDegraus = document.querySelector<HTMLElement>('[data-p4-total-degraus]');
	if (elTotalDegraus) {
		elTotalDegraus.textContent = String(DEGRAUS_ESCADA_P4.length);
	}

	window.__wrP4Teste = {
		iniciar,
		cancelar,
		obterUltimoRelatorio: () => ultimoRelatorio,
		obterEstado: () => estado,
		obterCena: () => cena,
	};

	alternarTela('inicio');
	document.documentElement.dataset.p4TestePronto = '1';

	if (params.get('auto') === '1') {
		void iniciar();
	}
}
