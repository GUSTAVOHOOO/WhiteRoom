import gsap from 'gsap';
import { entrarNaObra, prebuscarObra, registrarControlavelQuarto } from '../rotas';
import { criarBarraCarregamento, type BarraCarregamento, type MetricasBarra } from './barra';
import type { AnimacaoSplash, CriarAnimacao } from './contrato';

export type FaseSplash =
	| 'carregando'
	| 'animando'
	| 'fallback'
	| 'reduzida'
	| 'pulando'
	| 'finalizada';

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

interface FlagsTeste {
	lento: boolean;
	falha: boolean;
	forcar: boolean;
}

function lerFlagsTeste(): FlagsTeste {
	const params = new URLSearchParams(window.location.search);
	const bruto = params.get('splash') ?? '';
	const flags = bruto
		.split(',')
		.map((item) => item.trim().toLowerCase())
		.filter(Boolean);

	return {
		lento: flags.includes('lento'),
		falha: flags.includes('falha'),
		// Aceito sem efeito (redundante agora que a splash toca em todo carregamento)
		forcar: flags.includes('forcar'),
	};
}

interface ControleEspera {
	promessa: Promise<void>;
	cancelar: () => void;
}

function aguardarCancelavel(ms: number): ControleEspera {
	let timer: number | null = null;
	let resolver: (() => void) | null = null;
	const promessa = new Promise<void>((resolve) => {
		resolver = resolve;
		timer = window.setTimeout(() => {
			timer = null;
			resolver = null;
			resolve();
		}, ms);
	});
	const cancelar = (): void => {
		if (timer !== null) {
			window.clearTimeout(timer);
			timer = null;
		}
		if (resolver) {
			const r = resolver;
			resolver = null;
			r();
		}
	};
	return { promessa, cancelar };
}

function aguardarProximoQuadro(): Promise<void> {
	return new Promise((resolve) => {
		window.requestAnimationFrame(() => resolve());
	});
}

async function aguardarFontes(): Promise<void> {
	const fonts = document.fonts;
	if (!fonts || !fonts.ready) return;
	try {
		await fonts.ready;
	} catch {
		// ignora erro de API de fontes
	}
}

async function aguardarImagensPrimeiraDobra(overlayEl: HTMLElement): Promise<void> {
	if (document.readyState === 'loading') {
		await new Promise<void>((resolve) => {
			document.addEventListener('DOMContentLoaded', () => resolve(), { once: true });
		});
	}

	const vw = window.innerWidth || document.documentElement.clientWidth || 0;
	const vh = window.innerHeight || document.documentElement.clientHeight || 0;

	const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('img')).filter((img) => {
		if (overlayEl.contains(img)) return false;
		const estilo = window.getComputedStyle(img);
		if (estilo.display === 'none' || estilo.visibility === 'hidden') return false;
		const rect = img.getBoundingClientRect();
		return rect.top < vh && rect.bottom >= 0 && rect.left < vw && rect.right >= 0;
	});

	if (imgs.length === 0) return;

	await Promise.all(
		imgs.map(
			(img) =>
				new Promise<void>((resolve) => {
					if (img.complete) {
						if (img.naturalWidth > 0 && typeof img.decode === 'function') {
							img
								.decode()
								.catch(() => {
									// imagem já carregada, ignora falha de decode
								})
								.finally(resolve);
						} else {
							resolve();
						}
						return;
					}

					const encerrar = (): void => {
						img.removeEventListener('load', encerrar);
						img.removeEventListener('error', encerrar);
						resolve();
					};
					img.addEventListener('load', encerrar, { once: true });
					img.addEventListener('error', encerrar, { once: true });
				}),
		),
	);
}

async function importarModulo3D(
	flags: FlagsTeste,
	registrarCancelavel: (cancelar: () => void) => void,
): Promise<CriarAnimacao> {
	if (flags.falha) {
		throw new Error('Falha simulada do 3D (?splash=falha)');
	}
	if (flags.lento) {
		const espera = aguardarCancelavel(ATRASO_LENTO_MS);
		registrarCancelavel(espera.cancelar);
		await espera.promessa;
	}

	const modulo = await import('./animacao');
	return modulo.criarAnimacao;
}

let desregistrarControlavelQuarto: (() => void) | null = null;

function ligarControlavelQuarto(
	ctrl: import('../quarto/modo-quarto').ControladorModoQuarto,
): void {
	desregistrarControlavelQuarto?.();
	desregistrarControlavelQuarto = registrarControlavelQuarto({
		pausar: () => ctrl.pausar(),
		retomar: (lista) => ctrl.retomar(lista),
	});
}

export function iniciarSplash(): void {
	window.__wrSplashIniciada = true;

	const root = document.documentElement;
	const overlayEl = document.querySelector<HTMLElement>('[data-splash-overlay]');

	if (root.dataset.wrVoltaSemSplash === '1') {
		delete root.dataset.wrVoltaSemSplash;
		window.__wrSplashPuladaPorVolta = true;
		overlayEl?.remove();
		root.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-entrada-header');
		void import('../quarto/modo-quarto')
			.then(({ iniciarModoQuarto }) => {
				const ctrl = iniciarModoQuarto({
					modo: 'parado',
					aoEntrar: (obra) => entrarNaObra(obra),
					aoEnquadrar: (obra) => prebuscarObra(obra),
				});
				ligarControlavelQuarto(ctrl);
			})
			.catch(() => {
				root.classList.remove('quarto-ativo');
			});
		return;
	}
	const paramsUrl = new URLSearchParams(window.location.search);
	const modoQuartoParam = paramsUrl.has('quarto')
		? (paramsUrl.get('quarto') ?? '').trim().toLowerCase()
		: null;
	const quartoEntrada = modoQuartoParam === null || modoQuartoParam === 'entrada';
	const modoMedir = paramsUrl.has('medir');
	const sombraLeve = modoMedir && (paramsUrl.get('sombra') ?? '').trim().toLowerCase() === 'leve';
	const opcoesSombra = sombraLeve ? { tamanhoMapa: 2048, desativarMomentos: true } : undefined;

	if (modoQuartoParam !== null && !quartoEntrada) {
		overlayEl?.remove();
		void import('../quarto/modo-quarto').then(({ iniciarModoQuarto }) => {
			const ctrl = iniciarModoQuarto({
				modo: 'parado',
				aoEntrar: (obra) => entrarNaObra(obra),
				aoEnquadrar: (obra) => prebuscarObra(obra),
			});
			ligarControlavelQuarto(ctrl);
		});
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

	const paramsDebug = new URLSearchParams(window.location.search);
	if (paramsDebug.has('debug')) {
		if (!linhasEl) return;
		const modoDebug = paramsDebug.get('debug') ?? '';
		void import('./cena/debug').then(({ iniciarModoDebug }) => {
			iniciarModoDebug(
				{
					overlayEl,
					fundoEl,
					canvasEl,
					linhasEl,
				},
				modoDebug,
			);
		});
		return;
	}

	window.__wrSplashExecucoes = (window.__wrSplashExecucoes ?? 0) + 1;
	try {
		const atual = Number(window.sessionStorage.getItem('wr_splash_execucoes') || '0');
		window.sessionStorage.setItem('wr_splash_execucoes', String(atual + 1));
	} catch {
		// ignora sessionStorage indisponível
	}

	const reduzida = root.classList.contains('splash-reduzida');
	const flags = lerFlagsTeste();
	const tInicioModuloMs = performance.now();
	const tInicioReferenciaMs =
		typeof window.__wrSplashHeadInicio === 'number'
			? window.__wrSplashHeadInicio
			: tInicioModuloMs;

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
			tempoTotalMs:
				faseAtual === 'finalizada'
					? Number((performance.now() - tInicioReferenciaMs).toFixed(1))
					: null,
			usouFallback,
			motivoFallback,
		};
	};

	const limparBloqueioClick = (): void => {
		suprimirProximoClickAte = 0;
		if (timerLimparClick !== null) {
			window.clearTimeout(timerLimparClick);
			timerLimparClick = null;
		}
		window.removeEventListener('click', bloquearClickFantasma, true);
		window.removeEventListener('pointerdown', liberarBloqueioNoProximoToque, true);
	};

	const bloquearClickFantasma = (event: MouseEvent): void => {
		if (performance.now() <= suprimirProximoClickAte) {
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
		}
		limparBloqueioClick();
	};

	const liberarBloqueioNoProximoToque = (): void => {
		limparBloqueioClick();
	};

	const armarBloqueioClickFantasma = (): void => {
		suprimirProximoClickAte = performance.now() + 500;
		window.addEventListener('click', bloquearClickFantasma, true);
		if (timerLimparClick !== null) {
			window.clearTimeout(timerLimparClick);
		}
		timerLimparClick = window.setTimeout(limparBloqueioClick, 520);
	};

	const limparTimersCarregamento = (): void => {
		if (timerTimeoutCarregamento !== null) {
			window.clearTimeout(timerTimeoutCarregamento);
			timerTimeoutCarregamento = null;
		}
	};

	const limparTimersAnimacao = (): void => {
		if (timerRedeAnimacao !== null) {
			window.clearTimeout(timerRedeAnimacao);
			timerRedeAnimacao = null;
		}
		if (timerTeto !== null) {
			window.clearTimeout(timerTeto);
			timerTeto = null;
		}
		redeRestanteMs = 0;
		tetoRestanteMs = 0;
		modoRedeAtivo = null;
	};

	type ModuloQuarto = typeof import('../quarto/modo-quarto');
	type InstanciaQuartoPreaquecida = ReturnType<ModuloQuarto['prepararQuartoAntecipado']>;
	type ControladorMedidor = import('../quarto/medidor').ControladorMedidor;
	let quartoPreaquecido: InstanciaQuartoPreaquecida | null = null;
	let pModuloQuarto: Promise<ModuloQuarto> | null = null;
	let medidor: ControladorMedidor | null = null;
	const pMedidor = modoMedir
		? import('../quarto/medidor').then(({ iniciarMedidorChegada }) => {
				medidor = iniciarMedidorChegada({
					modoSombra: sombraLeve ? 'leve' : 'padrao',
					canvas: canvasEl,
				});
				return medidor;
			})
		: null;

	const descartarQuartoPreaquecido = (): void => {
		if (quartoPreaquecido) {
			try {
				quartoPreaquecido.destruir();
			} catch {
				// ignora erro ao liberar Quarto pré-aquecido
			}
			quartoPreaquecido = null;
		}
	};

	const classificarMotivoErro = (err: unknown): 'sem-webgl' | 'erro' => {
		if (err instanceof Error && (err.name === 'ErroSemWebGL' || /webgl/i.test(err.message))) {
			return 'sem-webgl';
		}
		return 'erro';
	};

	const entregarParaQuarto = (opcoesQuarto: {
		reduzido?: boolean;
		pularImediato?: boolean;
	}): void => {
		if (finalizada) return;
		if (flags.falha) {
			executarFallbackHtml('erro');
			return;
		}
		finalizada = true;

		cancelarEsperaLento?.();
		cancelarEsperaLento = null;
		limparTimersCarregamento();
		limparTimersAnimacao();
		barra.destruir();
		tweenFallbackHtml?.kill();

		window.removeEventListener('pointerdown', onPointerDown);
		window.removeEventListener('keydown', onKeyDown);
		window.removeEventListener('pageshow', onPageShowSplash);
		document.removeEventListener('visibilitychange', onVisibilityChangeSplash);
		overlayEl.removeEventListener('touchmove', onTouchMove);

		if (suprimirProximoClickAte > performance.now()) {
			window.addEventListener('pointerdown', liberarBloqueioNoProximoToque, true);
		} else {
			limparBloqueioClick();
		}

		const transferencia = animacao3D?.transferirPecas?.() as
			| (Parameters<ModuloQuarto['iniciarModoQuarto']>[0]['pecasReaproveitadas'] & {
					linhasHlr?: Parameters<ModuloQuarto['iniciarModoQuarto']>[0]['linhasHlrReaproveitadas'];
			  })
			| undefined;
		const animacaoParaDestruir = animacao3D;
		animacao3D = null;
		let splashLiberada = false;
		let timerLiberarSplash: number | null = null;
		const liberarSplash = (): void => {
			if (splashLiberada || !animacaoParaDestruir) return;
			splashLiberada = true;
			if (timerLiberarSplash !== null) {
				window.clearTimeout(timerLiberarSplash);
				timerLiberarSplash = null;
			}
			try {
				animacaoParaDestruir.destruir();
			} catch {
				// ignora erros ao encerrar splash
			}
		};
		if (opcoesQuarto.pularImediato || opcoesQuarto.reduzido) {
			liberarSplash();
		} else if (animacaoParaDestruir) {
			// Adia a liberação de recursos WebGL da splash para depois do fim da descida (evita pico de GC/gl.delete em 2,68 s)
			timerLiberarSplash = window.setTimeout(liberarSplash, 2000);
		}

		const preaquecido = quartoPreaquecido;
		quartoPreaquecido = null;

		const promessa = pModuloQuarto ?? import('../quarto/modo-quarto');
		const promessaComLimite = opcoesQuarto.pularImediato
			? Promise.race([
					promessa,
					new Promise<never>((_res, rej) => {
						window.setTimeout(() => rej(new Error('Timeout ao pular carregamento do Quarto')), TIMEOUT_PULAR_CARREGAMENTO_MS);
					}),
				])
			: promessa;

		medidor?.marcarInicioDescida();
		void promessaComLimite
			.then(({ iniciarModoQuarto }) => {
				try {
					const ctrl = iniciarModoQuarto({
						modo: 'entrada',
						pecasReaproveitadas: transferencia,
						linhasHlrReaproveitadas: transferencia?.linhasHlr,
						quartoPreaquecido: transferencia ? preaquecido : null,
						opcoesSombra,
						svgLinhas: linhasEl,
						overlayEl,
						reduzido: opcoesQuarto.reduzido,
						pularImediato: opcoesQuarto.pularImediato,
						aoEntrar: (obra) => entrarNaObra(obra),
						aoEnquadrar: (obra) => prebuscarObra(obra),
						aoConcluir: (infoQuarto) => {
							liberarSplash();
							medidor?.finalizarEExibir(infoQuarto);
						},
					});
					ligarControlavelQuarto(ctrl);
					if (!transferencia && preaquecido) {
						preaquecido.destruir();
					}
					publicarEstado('finalizada');
				} catch (err) {
					preaquecido?.destruir();
					medidor?.destruir();
					medidor = null;
					finalizada = false;
					executarFallbackHtml(classificarMotivoErro(err));
				}
			})
			.catch((err) => {
				preaquecido?.destruir();
				medidor?.destruir();
				medidor = null;
				finalizada = false;
				executarFallbackHtml(classificarMotivoErro(err));
			});
	};

	const finalizar = (): void => {
		if (finalizada) return;
		finalizada = true;

		cancelarEsperaLento?.();
		cancelarEsperaLento = null;
		limparTimersCarregamento();
		limparTimersAnimacao();
		barra.destruir();

		tweenFallbackHtml?.kill();
		tweenFallbackHtml = null;

		const alvosKill: Element[] = [overlayEl, fundoEl, canvasEl];
		if (linhasEl) alvosKill.push(linhasEl);
		gsap.killTweensOf(alvosKill);

		window.removeEventListener('pointerdown', onPointerDown);
		window.removeEventListener('keydown', onKeyDown);
		window.removeEventListener('pageshow', onPageShowSplash);
		document.removeEventListener('visibilitychange', onVisibilityChangeSplash);
		overlayEl.removeEventListener('touchmove', onTouchMove);

		if (suprimirProximoClickAte > performance.now()) {
			window.addEventListener('pointerdown', liberarBloqueioNoProximoToque, true);
		} else {
			limparBloqueioClick();
		}

		descartarQuartoPreaquecido();
		if (animacao3D) {
			try {
				animacao3D.destruir();
			} catch {
				// ignora erros ao liberar recursos
			}
			animacao3D = null;
		}

		alvoEl.style.removeProperty('visibility');
		canvasEl.style.opacity = '0';
		canvasEl.style.visibility = 'hidden';
		root.classList.remove('splash-ativa', 'splash-reduzida', 'quarto-ativo', 'quarto-entrada-header');
		overlayEl.remove();
		publicarEstado('finalizada');
	};

	// Rede de segurança de 3 s + teto absoluto de 8 s: contam a partir do INÍCIO da animação
	// e pausam automaticamente enquanto a aba estiver oculta.
	const agendarTimersSeguranca = (): void => {
		if (finalizada || !modoRedeAtivo || document.hidden) return;
		const modo = modoRedeAtivo;

		if (tetoRestanteMs > 0 && timerTeto === null) {
			tetoInicioMs = performance.now();
			timerTeto = window.setTimeout(() => {
				timerTeto = null;
				tetoRestanteMs = 0;
				finalizar();
			}, tetoRestanteMs);
		}

		if (redeRestanteMs > 0 && timerRedeAnimacao === null) {
			redeInicioMs = performance.now();
			timerRedeAnimacao = window.setTimeout(() => {
				timerRedeAnimacao = null;
				redeRestanteMs = 0;
				if (finalizada) return;

				if (modo === '3d') {
					const dConst =
						linhasEl?.querySelector('[data-hlr-camada="construcao"]')?.getAttribute('d') ?? '';
					const dCont =
						linhasEl?.querySelector('[data-hlr-camada="contorno"]')?.getAttribute('d') ?? '';
					if (dConst.length === 0 && dCont.length === 0) {
						executarFallbackHtml('rede-3s');
					}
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

	const executarFallbackHtml = (
		motivo: 'erro' | 'sem-webgl' | 'timeout-10s' | 'rede-3s',
	): void => {
		if (finalizada || emFallback) return;
		emFallback = true;
		usouFallback = true;
		motivoFallback = motivo;
		desistiuCarregamento = true;
		cancelarEsperaLento?.();
		cancelarEsperaLento = null;
		limparTimersCarregamento();
		barra.ocultarImediatamente();

		descartarQuartoPreaquecido();
		if (animacao3D) {
			try {
				animacao3D.destruir();
			} catch {
				// ignora erro ao liberar cena 3D em fallback
			}
			animacao3D = null;
		}

		tempoAnimacaoInicioMs = Number((performance.now() - tInicioReferenciaMs).toFixed(1));
		armarRedesSegurancaAnimacao('fallback');
		publicarEstado('fallback');

		// Restaura a página HTML visível e rolável, com a logo pronta no header
		root.classList.remove('quarto-ativo', 'quarto-entrada', 'quarto-entrada-header');
		canvasEl.style.opacity = '0';
		canvasEl.style.visibility = 'hidden';
		if (linhasEl) {
			linhasEl.style.display = 'none';
		}
		alvoEl.style.visibility = 'visible';

		if (reduzida) {
			finalizar();
			return;
		}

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
		pulando = true;
		desistiuCarregamento = true;
		cancelarEsperaLento?.();
		cancelarEsperaLento = null;

		if (emFallback) {
			finalizar();
			return;
		}

		publicarEstado('pulando');
		entregarParaQuarto({ pularImediato: true });
	};

	const onTouchMove = (event: TouchEvent): void => {
		event.preventDefault();
	};

	const onPointerDown = (event: PointerEvent): void => {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		event.preventDefault();
		event.stopPropagation();
		armarBloqueioClickFantasma();
		pular();
	};

	const onKeyDown = (event: KeyboardEvent): void => {
		if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
		if (
			event.key === 'Escape' ||
			event.key === 'Enter' ||
			event.key === ' ' ||
			event.code === 'Space'
		) {
			event.preventDefault();
			pular();
		}
	};

	const onVisibilityChangeSplash = (): void => {
		if (finalizada || !modoRedeAtivo) return;
		if (document.hidden) {
			if (timerRedeAnimacao !== null) {
				window.clearTimeout(timerRedeAnimacao);
				timerRedeAnimacao = null;
				redeRestanteMs = Math.max(0, redeRestanteMs - (performance.now() - redeInicioMs));
			}
			if (timerTeto !== null) {
				window.clearTimeout(timerTeto);
				timerTeto = null;
				tetoRestanteMs = Math.max(0, tetoRestanteMs - (performance.now() - tetoInicioMs));
			}
		} else {
			agendarTimersSeguranca();
		}
	};

	const onPageShowSplash = (event: PageTransitionEvent): void => {
		if (!event.persisted || finalizada) return;
		window.__wrSplashPuladaPorBfcache = true;
		finalizar();
	};

	window.__wrEncerrarSplashPorNavegacao = () => {
		finalizar();
	};

	window.addEventListener('pointerdown', onPointerDown);
	window.addEventListener('keydown', onKeyDown);
	window.addEventListener('pageshow', onPageShowSplash);
	document.addEventListener('visibilitychange', onVisibilityChangeSplash);
	overlayEl.addEventListener('touchmove', onTouchMove, { passive: false });

	publicarEstado('carregando');
	barra.iniciar(tInicioReferenciaMs);

	// Modo movimento reduzido: sem viagem; carrega o Quarto e revela já montado em 0,26 s
	// (ou esmaece para o HTML se WebGL falhar ou passar de 10 s).
	if (reduzida) {
		timerTimeoutCarregamento = window.setTimeout(() => {
			timerTimeoutCarregamento = null;
			if (finalizada || pulando || faseAtual !== 'carregando') return;
			executarFallbackHtml('timeout-10s');
		}, TIMEOUT_CARREGAMENTO_MS);

		if (flags.falha) {
			executarFallbackHtml('erro');
			return;
		}

		let marcoReduzida = 0;
		const avancarReduzida = (peso: number): void => {
			marcoReduzida = Math.min(100, marcoReduzida + peso);
			barra.atualizarProgresso(marcoReduzida, marcoReduzida);
		};

		const pFontes = aguardarFontes().then(() => avancarReduzida(20));
		const pImagens = aguardarImagensPrimeiraDobra(overlayEl)
			.then(() => {
				if (!flags.lento) return undefined;
				const espera = aguardarCancelavel(ATRASO_LENTO_MS);
				cancelarEsperaLento = espera.cancelar;
				return espera.promessa;
			})
			.then(() => avancarReduzida(20));
		pModuloQuarto = import('../quarto/modo-quarto').then((mod) => {
			avancarReduzida(60);
			return mod;
		});

		void Promise.all([pFontes, pImagens, pModuloQuarto])
			.then(async () => {
				if (finalizada || pulando || desistiuCarregamento) return;
				limparTimersCarregamento();
				tempoCarregamentoMs = Number((performance.now() - tInicioReferenciaMs).toFixed(1));
				await barra.concluir();
				if (finalizada || pulando || desistiuCarregamento) return;
				entregarParaQuarto({ reduzido: true });
			})
			.catch((err) => {
				if (finalizada || pulando || desistiuCarregamento) return;
				executarFallbackHtml(classificarMotivoErro(err));
			});
		return;
	}

	// Modo normal: carrega etapas reais (fontes, imagens primeira dobra, módulo 3D, Quarto, cena + shaders + aquecimento)
	// com limite de carregamento de 10 s.
	timerTimeoutCarregamento = window.setTimeout(() => {
		timerTimeoutCarregamento = null;
		if (finalizada || pulando || animacao3D || faseAtual !== 'carregando') return;
		executarFallbackHtml('timeout-10s');
	}, TIMEOUT_CARREGAMENTO_MS);

	let marcoReal = 0;
	let modulo3DImportado = false;

	const registrarMarco = (peso: number): void => {
		if (finalizada || pulando || desistiuCarregamento) return;
		marcoReal = Math.min(100, marcoReal + peso);
		const tetoCreep = modulo3DImportado
			? Math.min(94, Math.max(marcoReal, 92))
			: Math.min(86, marcoReal + 38);
		barra.atualizarProgresso(marcoReal, tetoCreep);
	};

	const pFontes = aguardarFontes().then(() => registrarMarco(10));
	const pImagens = aguardarImagensPrimeiraDobra(overlayEl).then(() => registrarMarco(10));
	const pImport3D = importarModulo3D(flags, (cancelar) => {
		cancelarEsperaLento = cancelar;
	}).then((criar) => {
		modulo3DImportado = true;
		registrarMarco(25);
		return criar;
	});
	pModuloQuarto = quartoEntrada
		? import('../quarto/modo-quarto').then((mod) => {
				registrarMarco(15);
				return mod;
			})
		: null;

	void Promise.all([pImport3D, pModuloQuarto ?? Promise.resolve(null), pMedidor ?? Promise.resolve(null)])
		.then(async ([criar, moduloQuarto]) => {
			if (finalizada || desistiuCarregamento || pulando) return;

			// Se a barra já está visível, cede 1 quadro para pintar o salto do import antes da compilação WebGL
			if (barra.estaVisivel()) {
				await aguardarProximoQuadro();
			}
			if (finalizada || desistiuCarregamento || pulando) return;

			const instancia = await criar(canvasEl, {
				svgLinhas: linhasEl ?? undefined,
				container: overlayEl,
			});

			if (finalizada || desistiuCarregamento || pulando) {
				try {
					instancia.destruir();
				} catch {
					// ignora erro ao descartar instância tardia
				}
				return;
			}

			registrarMarco(20);

			// Pré-aquece o Quarto (shaders, mapa de sombra e momentos) durante o carregamento
			if (quartoEntrada && moduloQuarto && instancia.obterPecasParaAquecimento) {
				if (barra.estaVisivel()) {
					await aguardarProximoQuadro();
				}
				if (finalizada || desistiuCarregamento || pulando) {
					try {
						instancia.destruir();
					} catch {
						// ignora erro ao descartar instância tardia
					}
					return;
				}
				const pecasEmprestadas = instancia.obterPecasParaAquecimento() as Parameters<
					ModuloQuarto['prepararQuartoAntecipado']
				>[0]['pecasEmprestadas'];
				quartoPreaquecido = moduloQuarto.prepararQuartoAntecipado({
					pecasEmprestadas,
					opcoesSombra,
				});
				instancia.restaurarAposAquecimento?.();
				registrarMarco(20);
			}

			// Aguarda também fontes e imagens visíveis da primeira dobra antes de chegar a 100%
			await Promise.all([pFontes, pImagens]);

			if (finalizada || desistiuCarregamento || pulando) {
				descartarQuartoPreaquecido();
				try {
					instancia.destruir();
				} catch {
					// ignora erro ao descartar instância tardia
				}
				return;
			}

			limparTimersCarregamento();
			tempo3dProntoMs = Number((performance.now() - tInicioReferenciaMs).toFixed(1));
			tempoCarregamentoMs = tempo3dProntoMs;
			barra.atualizarProgresso(100, 100);

			// Se tudo carregou em < ~150 ms, `concluir()` resolve imediatamente sem mostrar a barra.
			// Se a barra apareceu, garante >= 500 ms visível, completa até 100% e faz fade curto (~200 ms).
			await barra.concluir();

			if (finalizada || desistiuCarregamento || pulando) {
				descartarQuartoPreaquecido();
				try {
					instancia.destruir();
				} catch {
					// ignora erro ao descartar instância tardia
				}
				return;
			}

			animacao3D = instancia;
			tempoAnimacaoInicioMs = Number((performance.now() - tInicioReferenciaMs).toFixed(1));
			publicarEstado('animando');
			armarRedesSegurancaAnimacao('3d');

			// 3D pronto: exibe canvas + camada SVG de linhas e toca a montagem (0 → 2,60 s).
			canvasEl.style.visibility = 'visible';
			canvasEl.style.opacity = '1';
			if (linhasEl) {
				linhasEl.classList.remove('hidden');
				linhasEl.style.display = 'block';
				linhasEl.style.opacity = '1';
			}

			medidor?.marcarInicioMontagem();
			await instancia.tocar();

			// Separa a ativação do Quarto (e ajuste de DPR no celular) do último quadro da montagem
			if (animacao3D && !finalizada && !pulando && !paramsUrl.has('t')) {
				await aguardarProximoQuadro();
			}

			if (animacao3D && !finalizada && !pulando) {
				entregarParaQuarto({});
			}
		})
		.catch((err) => {
			if (finalizada || desistiuCarregamento || pulando) return;
			executarFallbackHtml(classificarMotivoErro(err));
		});
}
