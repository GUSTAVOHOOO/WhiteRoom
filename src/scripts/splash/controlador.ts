import gsap from 'gsap';
import { entrarNaObra, prebuscarObra, registrarControlavelQuarto } from '../rotas';
import { criarBarraCarregamento, type BarraCarregamento, type MetricasBarra } from './barra';
import type { AnimacaoSplash, CriarAnimacao } from './contrato';

export type FaseSplash = 'carregando' | 'animando' | 'fallback' | 'reduzida' | 'pulando' | 'finalizada';

export interface EstadoTelemetriaSplash {
	fase: FaseSplash;
	barraExibida: boolean;
	barraMetricas: MetricasBarra | null;
	tempoCarregamentoMs: number | null;
	tempo3dProntoMs: number | null;
	tempoAnimacaoInicioMs: number | null;
	tempoTotalMs: number | null;
	usouFallback: boolean;
	motivoFallback: 'erro' | 'sem-webgl' | 'timeout-10s' | 'rede-3s' | null;
}

declare global {
	interface Window {
		__wrSplashIniciada?: boolean;
		__wrSplashHeadInicio?: number;
		__wrSplashEstado?: EstadoTelemetriaSplash;
		__wrSplashExecucoes?: number;
		__wrSplashPuladaPorVolta?: boolean;
		__wrSplashPuladaPorBfcache?: boolean;
		__wrEncerrarSplashPorNavegacao?: () => void;
	}
}

const TIMEOUT_CARREGAMENTO_MS = 10000;
const ATRASO_LENTO_MS = 3000;
const REDE_SEGURANCA_ANIMACAO_MS = 3000;
const TETO_ABSOLUTO_MS = 8000;
const FADE_FALLBACK_HTML_S = 0.26;
const TIMEOUT_PULAR_CARREGAMENTO_MS = 2500;

const aguardarCancelavel = (ms: number): { promessa: Promise<void>; cancelar: () => void } => {
	let tm: number | null = null;
	let res: (() => void) | null = null;
	const fim = (): void => {
		if (tm !== null) {
			clearTimeout(tm);
			tm = null;
		}
		const r = res;
		res = null;
		r?.();
	};
	const promessa = new Promise<void>((r) => {
		res = r;
		tm = setTimeout(fim, ms);
	});
	return { promessa, cancelar: fim };
};

const aguardarProximoQuadro = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));

async function aguardarFontes(): Promise<void> {
	try {
		await document.fonts?.ready;
	} catch {}
}

async function aguardarImagensPrimeiraDobra(overlayEl: HTMLElement): Promise<void> {
	if (document.readyState === 'loading') {
		await new Promise<void>((r) => document.addEventListener('DOMContentLoaded', () => r(), { once: true }));
	}
	const vw = innerWidth || 0;
	const vh = innerHeight || 0;
	await Promise.all(
		Array.from(document.querySelectorAll('img')).map((img) => {
			if (overlayEl.contains(img)) return;
			const r = img.getBoundingClientRect();
			if (r.width <= 0 || r.height <= 0 || r.top >= vh || r.bottom < 0 || r.left >= vw || r.right < 0) return;
			if (img.complete) return img.naturalWidth > 0 ? img.decode?.().catch(() => {}) : undefined;
			return new Promise<void>((res) => {
				const fim = (): void => {
					img.removeEventListener('load', fim);
					img.removeEventListener('error', fim);
					res();
				};
				img.addEventListener('load', fim, { once: true });
				img.addEventListener('error', fim, { once: true });
			});
		}),
	);
}

const descartarSeguro = (alvo: { destruir: () => void } | null | undefined): void => {
	try {
		alvo?.destruir();
	} catch {}
};

let desregistrarControlavelQuarto: (() => void) | null = null;

function ligarControlavelQuarto(ctrl: import('../quarto/modo-quarto').ControladorModoQuarto): void {
	desregistrarControlavelQuarto?.();
	desregistrarControlavelQuarto = registrarControlavelQuarto({
		pausar: () => ctrl.pausar(),
		retomar: (lista) => ctrl.retomar(lista),
	});
}

const abrirQuartoParado = (aoFalhar?: () => void): void => {
	void import('../quarto/modo-quarto')
		.then(({ iniciarModoQuarto }) =>
			ligarControlavelQuarto(iniciarModoQuarto({ modo: 'parado', aoEntrar: entrarNaObra, aoEnquadrar: prebuscarObra })),
		)
		.catch(() => aoFalhar?.());
};

export function iniciarSplash(): void {
	window.__wrSplashIniciada = true;
	const root = document.documentElement;
	const overlayEl = document.querySelector<HTMLElement>('[data-splash-overlay]');

	if (root.dataset.wrModoSimples === '1') {
		overlayEl?.remove();
		root.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-ativo', 'quarto-entrada-header');
		return;
	}

	if (root.dataset.wrVoltaSemSplash === '1') {
		delete root.dataset.wrVoltaSemSplash;
		window.__wrSplashPuladaPorVolta = true;
		overlayEl?.remove();
		root.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-entrada-header');
		abrirQuartoParado(() => root.classList.remove('quarto-ativo'));
		return;
	}

	const paramsUrl = new URLSearchParams(location.search);
	const modoQuartoParam = paramsUrl.has('quarto') ? (paramsUrl.get('quarto') ?? '').trim().toLowerCase() : null;
	const quartoEntrada = modoQuartoParam === null || modoQuartoParam === 'entrada';
	const modoMedir = paramsUrl.has('medir');
	const sombraLeve = modoMedir && (paramsUrl.get('sombra') ?? '').trim().toLowerCase() === 'leve';
	const opcoesSombra = sombraLeve ? { tamanhoMapa: 2048, desativarMomentos: true } : undefined;

	if (modoQuartoParam !== null && !quartoEntrada) {
		overlayEl?.remove();
		abrirQuartoParado();
		return;
	}
	if (!root.classList.contains('splash-ativa')) {
		overlayEl?.remove();
		return;
	}

	const fundoEl = document.querySelector<HTMLElement>('[data-splash-fundo]');
	const canvasEl = document.querySelector<HTMLCanvasElement>('[data-palco]');
	const linhasEl = document.querySelector<SVGSVGElement>('[data-splash-linhas]');
	const alvoEl = document.querySelector<HTMLElement>('[data-splash-alvo]');
	if (!overlayEl || !fundoEl || !canvasEl || !alvoEl) {
		root.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-ativo', 'quarto-entrada-header');
		overlayEl?.remove();
		return;
	}

	if (paramsUrl.has('debug')) {
		if (!linhasEl) return;
		const modoDebug = paramsUrl.get('debug') ?? '';
		void import('./cena/debug').then(({ iniciarModoDebug }) =>
			iniciarModoDebug({ overlayEl, fundoEl, canvasEl, linhasEl }, modoDebug),
		);
		return;
	}

	window.__wrSplashExecucoes = (window.__wrSplashExecucoes ?? 0) + 1;
	try {
		sessionStorage.setItem('wr_splash_execucoes', String(Number(sessionStorage.getItem('wr_splash_execucoes') || '0') + 1));
	} catch {}

	const reduzida = root.classList.contains('splash-reduzida');
	const splashFlags = (paramsUrl.get('splash') ?? '').split(',').map((s) => s.trim().toLowerCase());
	const flagLento = splashFlags.includes('lento');
	const flagFalha = splashFlags.includes('falha');
	const tInicioReferenciaMs = typeof window.__wrSplashHeadInicio === 'number' ? window.__wrSplashHeadInicio : performance.now();
	const barra: BarraCarregamento = criarBarraCarregamento(overlayEl, { reduzida });

	let finalizada = false;
	let pulando = false;
	let emFallback = false;
	let desistiuCarregamento = false;
	let faseAtual: FaseSplash = 'carregando';
	let animacao3D: AnimacaoSplash | null = null;
	let timerTimeoutCarregamento: number | null = null;
	let timerRedeAnimacao: number | null = null;
	let timerTeto: number | null = null;
	let redeInicioMs = 0;
	let redeRestanteMs = 0;
	let tetoInicioMs = 0;
	let tetoRestanteMs = 0;
	let modoRedeAtivo: '3d' | 'fallback' | null = null;
	let tweenFallbackHtml: gsap.core.Tween | null = null;
	let cancelarEsperaLento: (() => void) | null = null;
	let suprimirProximoClickAte = 0;
	let timerLimparClick: number | null = null;
	let tempoCarregamentoMs: number | null = null;
	let tempo3dProntoMs: number | null = null;
	let tempoAnimacaoInicioMs: number | null = null;
	let usouFallback = false;
	let motivoFallback: 'erro' | 'sem-webgl' | 'timeout-10s' | 'rede-3s' | null = null;

	const msDesdeInicio = (): number => Number((performance.now() - tInicioReferenciaMs).toFixed(1));

	const publicarEstado = (fase?: FaseSplash): void => {
		if (fase) faseAtual = fase;
		const metricasBarra = barra.obterMetricas();
		window.__wrSplashEstado = {
			fase: faseAtual,
			barraExibida: metricasBarra.foiExibida,
			barraMetricas: metricasBarra,
			tempoCarregamentoMs,
			tempo3dProntoMs,
			tempoAnimacaoInicioMs,
			tempoTotalMs: faseAtual === 'finalizada' ? msDesdeInicio() : null,
			usouFallback,
			motivoFallback,
		};
	};

	const limparBloqueioClick = (): void => {
		suprimirProximoClickAte = 0;
		if (timerLimparClick !== null) {
			clearTimeout(timerLimparClick);
			timerLimparClick = null;
		}
		removeEventListener('click', bloquearClickFantasma, true);
		removeEventListener('pointerdown', limparBloqueioClick, true);
	};

	const bloquearClickFantasma = (event: MouseEvent): void => {
		if (performance.now() <= suprimirProximoClickAte) {
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
		}
		limparBloqueioClick();
	};

	const limparTimersCarregamento = (): void => {
		if (timerTimeoutCarregamento !== null) {
			clearTimeout(timerTimeoutCarregamento);
			timerTimeoutCarregamento = null;
		}
	};

	const limparTimersAnimacao = (): void => {
		if (timerRedeAnimacao !== null) {
			clearTimeout(timerRedeAnimacao);
			timerRedeAnimacao = null;
		}
		if (timerTeto !== null) {
			clearTimeout(timerTeto);
			timerTeto = null;
		}
		redeRestanteMs = tetoRestanteMs = 0;
		modoRedeAtivo = null;
	};

	type ModuloQuarto = typeof import('../quarto/modo-quarto');
	type InstanciaQuartoPreaquecida = ReturnType<ModuloQuarto['prepararQuartoAntecipado']>;
	type ControladorMedidor = import('../quarto/medidor').ControladorMedidor;
	let quartoPreaquecido: InstanciaQuartoPreaquecida | null = null;
	let pModuloQuarto: Promise<ModuloQuarto> | null = null;
	let medidor: ControladorMedidor | null = null;
	const pMedidor = modoMedir
		? import('../quarto/medidor').then(({ iniciarMedidorChegada }) =>
				(medidor = iniciarMedidorChegada({ modoSombra: sombraLeve ? 'leve' : 'padrao', canvas: canvasEl })),
			)
		: null;

	const descartarQuartoPreaquecido = (): void => {
		descartarSeguro(quartoPreaquecido);
		quartoPreaquecido = null;
	};

	const desconectarSplash = (): void => {
		cancelarEsperaLento?.();
		cancelarEsperaLento = null;
		limparTimersCarregamento();
		limparTimersAnimacao();
		barra.destruir();
		tweenFallbackHtml?.kill();
		tweenFallbackHtml = null;
		removeEventListener('pointerdown', onPointerDown);
		removeEventListener('keydown', onKeyDown);
		removeEventListener('pageshow', onPageShowSplash);
		document.removeEventListener('visibilitychange', onVisibilityChangeSplash);
		overlayEl.removeEventListener('touchmove', onTouchMove);
		if (suprimirProximoClickAte > performance.now()) addEventListener('pointerdown', limparBloqueioClick, true);
		else limparBloqueioClick();
	};

	const classificarMotivoErro = (err: unknown): 'sem-webgl' | 'erro' =>
		err instanceof Error && (err.name === 'ErroSemWebGL' || /webgl/i.test(err.message)) ? 'sem-webgl' : 'erro';

	const entregarParaQuarto = (opcoesQuarto: { reduzido?: boolean; pularImediato?: boolean }): void => {
		if (finalizada) return;
		if (flagFalha) return executarFallbackHtml('erro');
		finalizada = true;
		desconectarSplash();

		const transferencia = animacao3D?.transferirPecas?.() as
			| (Parameters<ModuloQuarto['iniciarModoQuarto']>[0]['pecasReaproveitadas'] & {
					linhasHlr?: Parameters<ModuloQuarto['iniciarModoQuarto']>[0]['linhasHlrReaproveitadas'];
			  })
			| undefined;
		const animParaDest = animacao3D;
		animacao3D = null;
		let splashLiberada = false;
		let tmLib: number | null = null;
		const liberarSplash = (): void => {
			if (splashLiberada || !animParaDest) return;
			splashLiberada = true;
			if (tmLib !== null) {
				clearTimeout(tmLib);
				tmLib = null;
			}
			descartarSeguro(animParaDest);
		};
		if (opcoesQuarto.pularImediato || opcoesQuarto.reduzido) liberarSplash();
		else if (animParaDest) tmLib = setTimeout(liberarSplash, 2000);

		const preaquecido = quartoPreaquecido;
		quartoPreaquecido = null;
		const promessa = pModuloQuarto ?? import('../quarto/modo-quarto');
		const promessaComLimite = opcoesQuarto.pularImediato
			? Promise.race([
					promessa,
					new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Timeout Quarto')), TIMEOUT_PULAR_CARREGAMENTO_MS)),
				])
			: promessa;

		const falharEntrega = (err: unknown): void => {
			descartarSeguro(preaquecido);
			medidor?.destruir();
			medidor = null;
			finalizada = false;
			executarFallbackHtml(classificarMotivoErro(err));
		};

		medidor?.marcarInicioDescida();
		void promessaComLimite
			.then(({ iniciarModoQuarto }) => {
				try {
					ligarControlavelQuarto(
						iniciarModoQuarto({
							modo: 'entrada',
							pecasReaproveitadas: transferencia,
							linhasHlrReaproveitadas: transferencia?.linhasHlr,
							quartoPreaquecido: transferencia ? preaquecido : null,
							opcoesSombra,
							svgLinhas: linhasEl,
							overlayEl,
							reduzido: opcoesQuarto.reduzido,
							pularImediato: opcoesQuarto.pularImediato,
							aoEntrar: entrarNaObra,
							aoEnquadrar: prebuscarObra,
							aoConcluir: (infoQuarto) => {
								liberarSplash();
								medidor?.finalizarEExibir(infoQuarto);
							},
						}),
					);
					if (!transferencia) descartarSeguro(preaquecido);
					publicarEstado('finalizada');
				} catch (err) {
					falharEntrega(err);
				}
			})
			.catch(falharEntrega);
	};

	const finalizar = (): void => {
		if (finalizada) return;
		finalizada = true;
		desconectarSplash();
		gsap.killTweensOf(linhasEl ? [overlayEl, fundoEl, canvasEl, linhasEl] : [overlayEl, fundoEl, canvasEl]);
		descartarQuartoPreaquecido();
		descartarSeguro(animacao3D);
		animacao3D = null;
		alvoEl.style.removeProperty('visibility');
		canvasEl.style.opacity = '0';
		canvasEl.style.visibility = 'hidden';
		root.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-ativo', 'quarto-entrada-header');
		overlayEl.remove();
		publicarEstado('finalizada');
	};

	const agendarTimersSeguranca = (): void => {
		if (finalizada || !modoRedeAtivo || document.hidden) return;
		const modo = modoRedeAtivo;
		if (tetoRestanteMs > 0 && timerTeto === null) {
			tetoInicioMs = performance.now();
			timerTeto = setTimeout(() => {
				timerTeto = null;
				tetoRestanteMs = 0;
				finalizar();
			}, tetoRestanteMs);
		}
		if (redeRestanteMs > 0 && timerRedeAnimacao === null) {
			redeInicioMs = performance.now();
			timerRedeAnimacao = setTimeout(() => {
				timerRedeAnimacao = null;
				redeRestanteMs = 0;
				if (finalizada) return;
				if (modo === '3d') {
					const d1 = linhasEl?.querySelector('[data-hlr-camada="construcao"]')?.getAttribute('d') ?? '';
					const d2 = linhasEl?.querySelector('[data-hlr-camada="contorno"]')?.getAttribute('d') ?? '';
					if (!d1 && !d2) executarFallbackHtml('rede-3s');
					return;
				}
				finalizar();
			}, redeRestanteMs);
		}
	};

	const armarRedesSegurancaAnimacao = (modo: '3d' | 'fallback'): void => {
		limparTimersAnimacao();
		modoRedeAtivo = modo;
		redeRestanteMs = REDE_SEGURANCA_ANIMACAO_MS;
		tetoRestanteMs = TETO_ABSOLUTO_MS;
		agendarTimersSeguranca();
	};

	const executarFallbackHtml = (motivo: 'erro' | 'sem-webgl' | 'timeout-10s' | 'rede-3s'): void => {
		if (finalizada || emFallback) return;
		emFallback = usouFallback = desistiuCarregamento = true;
		motivoFallback = motivo;
		cancelarEsperaLento?.();
		cancelarEsperaLento = null;
		limparTimersCarregamento();
		barra.ocultarImediatamente();
		descartarQuartoPreaquecido();
		descartarSeguro(animacao3D);
		animacao3D = null;
		tempoAnimacaoInicioMs = msDesdeInicio();
		armarRedesSegurancaAnimacao('fallback');
		publicarEstado('fallback');
		root.classList.remove('quarto-ativo', 'quarto-entrada', 'quarto-entrada-header');
		root.dataset.wrSemWebgl = '1';
		dispatchEvent(new Event('wr:sem-webgl'));
		canvasEl.style.opacity = '0';
		canvasEl.style.visibility = 'hidden';
		if (linhasEl) linhasEl.style.display = 'none';
		alvoEl.style.visibility = 'visible';
		if (reduzida) return finalizar();
		overlayEl.style.zIndex = '9999';
		tweenFallbackHtml?.kill();
		tweenFallbackHtml = gsap.to(overlayEl, {
			opacity: 0,
			duration: FADE_FALLBACK_HTML_S,
			ease: 'power2.out',
			onComplete: () => {
				tweenFallbackHtml = null;
				finalizar();
			},
		});
	};

	const pular = (): void => {
		if (finalizada || pulando) return;
		pulando = desistiuCarregamento = true;
		cancelarEsperaLento?.();
		cancelarEsperaLento = null;
		if (emFallback) return finalizar();
		publicarEstado('pulando');
		entregarParaQuarto({ pularImediato: true });
	};

	const onTouchMove = (e: TouchEvent): void => e.preventDefault();
	const onPointerDown = (e: PointerEvent): void => {
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		e.preventDefault();
		e.stopPropagation();
		suprimirProximoClickAte = performance.now() + 500;
		addEventListener('click', bloquearClickFantasma, true);
		if (timerLimparClick !== null) clearTimeout(timerLimparClick);
		timerLimparClick = setTimeout(limparBloqueioClick, 520);
		pular();
	};
	const onKeyDown = (e: KeyboardEvent): void => {
		if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
		if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
			e.preventDefault();
			pular();
		}
	};
	const onVisibilityChangeSplash = (): void => {
		if (finalizada || !modoRedeAtivo) return;
		if (document.hidden) {
			const agora = performance.now();
			if (timerRedeAnimacao !== null) {
				clearTimeout(timerRedeAnimacao);
				timerRedeAnimacao = null;
				redeRestanteMs = Math.max(0, redeRestanteMs - (agora - redeInicioMs));
			}
			if (timerTeto !== null) {
				clearTimeout(timerTeto);
				timerTeto = null;
				tetoRestanteMs = Math.max(0, tetoRestanteMs - (agora - tetoInicioMs));
			}
		} else agendarTimersSeguranca();
	};
	const onPageShowSplash = (e: PageTransitionEvent): void => {
		if (!e.persisted || finalizada) return;
		window.__wrSplashPuladaPorBfcache = true;
		finalizar();
	};

	window.__wrEncerrarSplashPorNavegacao = finalizar;
	addEventListener('pointerdown', onPointerDown);
	addEventListener('keydown', onKeyDown);
	addEventListener('pageshow', onPageShowSplash);
	document.addEventListener('visibilitychange', onVisibilityChangeSplash);
	overlayEl.addEventListener('touchmove', onTouchMove, { passive: false });

	publicarEstado('carregando');
	barra.iniciar(tInicioReferenciaMs);

	const abortado = (): boolean => finalizada || pulando || desistiuCarregamento;
	const esperarLento = (): Promise<void> | undefined => {
		if (!flagLento) return undefined;
		const e = aguardarCancelavel(ATRASO_LENTO_MS);
		cancelarEsperaLento = e.cancelar;
		return e.promessa;
	};

	timerTimeoutCarregamento = setTimeout(() => {
		timerTimeoutCarregamento = null;
		if (!finalizada && !pulando && !animacao3D && faseAtual === 'carregando') executarFallbackHtml('timeout-10s');
	}, TIMEOUT_CARREGAMENTO_MS);

	if (reduzida) {
		if (flagFalha) return executarFallbackHtml('erro');
		let marcoRed = 0;
		const av = (peso: number): void => {
			marcoRed = Math.min(100, marcoRed + peso);
			barra.atualizarProgresso(marcoRed, marcoRed);
		};
		pModuloQuarto = import('../quarto/modo-quarto').then((m) => (av(60), m));
		void Promise.all([
			aguardarFontes().then(() => av(20)),
			aguardarImagensPrimeiraDobra(overlayEl).then(esperarLento).then(() => av(20)),
			pModuloQuarto,
		])
			.then(async () => {
				if (abortado()) return;
				limparTimersCarregamento();
				tempoCarregamentoMs = msDesdeInicio();
				await barra.concluir();
				if (!abortado()) entregarParaQuarto({ reduzido: true });
			})
			.catch((err) => {
				if (!abortado()) executarFallbackHtml(classificarMotivoErro(err));
			});
		return;
	}

	let marcoReal = 0;
	let modulo3DImportado = false;
	const registrarMarco = (peso: number): void => {
		if (abortado()) return;
		marcoReal = Math.min(100, marcoReal + peso);
		barra.atualizarProgresso(
			marcoReal,
			modulo3DImportado ? Math.min(94, Math.max(marcoReal, 92)) : Math.min(86, marcoReal + 38),
		);
	};

	const pFontes = aguardarFontes().then(() => registrarMarco(10));
	const pImagens = aguardarImagensPrimeiraDobra(overlayEl).then(() => registrarMarco(10));
	const pImport3D: Promise<CriarAnimacao> = (async () => {
		if (flagFalha) throw new Error('Falha 3D');
		await esperarLento();
		const { criarAnimacao } = await import('./animacao');
		modulo3DImportado = true;
		registrarMarco(25);
		return criarAnimacao;
	})();
	pModuloQuarto = quartoEntrada ? import('../quarto/modo-quarto').then((m) => (registrarMarco(15), m)) : null;

	void Promise.all([pImport3D, pModuloQuarto ?? Promise.resolve(null), pMedidor ?? Promise.resolve(null)])
		.then(async ([criar, moduloQuarto]) => {
			if (abortado()) return;
			if (barra.estaVisivel()) await aguardarProximoQuadro();
			if (abortado()) return;
			const instancia = await criar(canvasEl, { svgLinhas: linhasEl ?? undefined, container: overlayEl });
			if (abortado()) return descartarSeguro(instancia);
			registrarMarco(20);
			if (quartoEntrada && moduloQuarto && instancia.obterPecasParaAquecimento) {
				if (barra.estaVisivel()) await aguardarProximoQuadro();
				if (abortado()) return descartarSeguro(instancia);
				const pecasEmprestadas = instancia.obterPecasParaAquecimento() as Parameters<
					ModuloQuarto['prepararQuartoAntecipado']
				>[0]['pecasEmprestadas'];
				quartoPreaquecido = moduloQuarto.prepararQuartoAntecipado({ pecasEmprestadas, opcoesSombra });
				instancia.restaurarAposAquecimento?.();
				registrarMarco(20);
			}
			await Promise.all([pFontes, pImagens]);
			if (abortado()) {
				descartarQuartoPreaquecido();
				return descartarSeguro(instancia);
			}
			limparTimersCarregamento();
			tempoCarregamentoMs = tempo3dProntoMs = msDesdeInicio();
			barra.atualizarProgresso(100, 100);
			await barra.concluir();
			if (abortado()) {
				descartarQuartoPreaquecido();
				return descartarSeguro(instancia);
			}
			animacao3D = instancia;
			tempoAnimacaoInicioMs = msDesdeInicio();
			publicarEstado('animando');
			armarRedesSegurancaAnimacao('3d');
			canvasEl.style.visibility = 'visible';
			canvasEl.style.opacity = '1';
			if (linhasEl) {
				linhasEl.classList.remove('hidden');
				linhasEl.style.display = 'block';
				linhasEl.style.opacity = '1';
			}
			medidor?.marcarInicioMontagem();
			await instancia.tocar();
			if (animacao3D && !finalizada && !pulando && !paramsUrl.has('t')) await aguardarProximoQuadro();
			if (animacao3D && !finalizada && !pulando) entregarParaQuarto({});
		})
		.catch((err) => {
			if (!abortado()) executarFallbackHtml(classificarMotivoErro(err));
		});
}
