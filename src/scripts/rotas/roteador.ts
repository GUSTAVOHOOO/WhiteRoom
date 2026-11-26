import {
	assinaturaModoEspecial,
	ehCaminhoForaDoRoteador,
	ehEstadoInternoQuarto,
	ehRotaQuarto,
	extrairSlugObra,
	limparOpacidade,
	mesmaOrigem,
	normalizarCaminho,
	obterMain,
	prefereMovimentoReduzido,
	urlParaObra,
} from './caminho';
import { criarCicloPagina } from './ciclo-pagina';
import {
	agendarPreloadQuartoOcioso,
	cancelarPreloadOciosoPendente,
	configurarGanchosQuartoOcioso,
	foiQuartoPrecarregadoOcioso,
	garantirERetomarQuarto,
	notificarRetomadaQuarto,
	obterPalcoAtivo,
	pausarInteracaoQuarto,
	pausarQuarto,
	restaurarVisualQuartoAposCancelamento,
} from './palco-ciclo';
import { obterProvedorPassagem } from './passagem';
import {
	encerrarSplashAtivaSeHouver,
	iniciarBarraDireta,
	limparMarcaVoltaSemSplash,
	marcarProximaVoltaSemSplash,
	obterEstadoSplashRotas,
	registrarBfcachePreservado,
} from './splash-estado';
import type {
	ControlePassagem,
	IdObra,
	ModoRoteador,
	TelemetriaRotas,
	TipoNavegacao,
} from './tipos';

interface NavigateEventLike extends Event {
	readonly canIntercept: boolean;
	readonly destination: {
		readonly url: string;
		readonly key?: string;
		readonly index?: number;
		getState?: () => unknown;
	};
	readonly downloadRequest: string | null;
	readonly formData: FormData | null;
	readonly hashChange: boolean;
	readonly hasUAVisualTransition?: boolean;
	readonly navigationType: TipoNavegacao;
	readonly signal: AbortSignal;
	intercept(opcoes: {
		handler: () => Promise<void>;
		focusReset?: 'after-transition' | 'manual';
		scroll?: 'after-transition' | 'manual';
	}): void;
}

interface NavigationEntryLike {
	readonly url: string | null;
	readonly index: number;
	readonly key?: string;
	getState?: () => unknown;
}

interface NavigationLike {
	readonly canGoBack?: boolean;
	readonly currentEntry?: NavigationEntryLike | null;
	entries?: () => NavigationEntryLike[];
	addEventListener(type: 'navigate', listener: (evento: NavigateEventLike) => void): void;
	navigate?: (url: string) => unknown;
	back?: () => unknown;
	traverseTo?: (key: string) => { committed?: Promise<unknown>; finished?: Promise<unknown> } | unknown;
}

export interface EstatisticasPalcoRota {
	readonly contextoId: number;
	readonly quadrosDesenhados: number;
	readonly perdasContexto: number;
	readonly restauracoesContexto: number;
	readonly pausado: boolean;
	readonly geometries: number;
	readonly textures: number;
	readonly programs: number;
}

export interface Roteador {
	readonly modoAtivo: ModoRoteador;
	entrarNaObra: (id: IdObra) => void;
	navegarPara: (urlDestino: string) => void;
	voltarUmNivel: () => void;
	prebuscarObra: (id: IdObra) => void;
	obterTelemetria: () => TelemetriaRotas;
	obterEstatisticasPalco: () => EstatisticasPalcoRota | null;
}

interface PaginaExtraida {
	readonly status: number;
	readonly titulo: string;
	readonly lang: string | null;
	readonly descricao: string | null;
	readonly main: HTMLElement | null;
}

const obterNavigationApi = (): NavigationLike | null => {
	const nav = (window as unknown as { navigation?: NavigationLike }).navigation;
	return nav && typeof nav.addEventListener === 'function' ? nav : null;
};

const redeEconomica = (): boolean => {
	const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
	return Boolean(c && (c.saveData || c.effectiveType === 'slow-2g' || c.effectiveType === '2g'));
};

const extrairDoc = (doc: Document, status: number): PaginaExtraida => {
	const m = doc.querySelector<HTMLElement>('main');
	return {
		status,
		titulo: doc.title || 'WhiteRoom Software House',
		lang: doc.documentElement.getAttribute('lang'),
		descricao: doc.querySelector('meta[name="description"]')?.getAttribute('content') ?? null,
		main: m ? (m.cloneNode(true) as HTMLElement) : null,
	};
};

const extrairHtml = (html: string, status: number): PaginaExtraida =>
	extrairDoc(new DOMParser().parseFromString(html, 'text/html'), status);

function criar404Fallback(pathname: string): HTMLElement {
	const m = document.createElement('main');
	m.id = 'wr-conteudo';
	m.dataset.wrPagina = '404';
	m.innerHTML = '<h1 tabindex="-1">Página não encontrada</h1><code data-wr-caminho-404></code><a href="/" data-voltar-quarto="1">Voltar ao Quarto</a>';
	m.querySelector('code')!.textContent = pathname;
	return m;
}

export function criarRoteador(): Roteador {
	const navApi = obterNavigationApi();
	const modoAtivo: ModoRoteador = navApi ? 'navigation-api' : 'carga';
	const root = document.documentElement;

	let caminhoAtual = normalizarCaminho(location.pathname);
	let searchAtual = location.search;
	const modoEspecialInicial = ehRotaQuarto(caminhoAtual) ? assinaturaModoEspecial(searchAtual) : '';
	let ultimaObraVisitada = extrairSlugObra(caminhoAtual);

	const anuncioEl = document.getElementById('wr-anuncio');
	const cachePrebusca = new Map<string, Promise<PaginaExtraida | null>>();
	const obrasPrebuscadas = new Set<string>();

	interface TravaPassagem {
		chave: string;
		readonly caminho: string;
		readonly url: string;
		direcao: 'ida' | 'volta';
	}

	let navegacaoSeq = 0;
	let navegacaoEmCurso = false;
	let abortAtual: AbortController | null = null;
	let passagemAtual: ControlePassagem | null = null;
	let ignorarProximaInterceptacao = false;
	let navegacoesIniciadas = 0;
	let travaPassagem: TravaPassagem | null = null;
	let rebatendoParaChave: string | null = null;
	let promessaRebote: Promise<void> | null = null;
	let resolverRebote: (() => void) | null = null;
	let promessaExecucaoAtual: Promise<void> | null = null;
	let timerAbortoExterno: number | null = null;

	const limparTimerAborto = (): void => {
		if (timerAbortoExterno !== null) {
			clearTimeout(timerAbortoExterno);
			timerAbortoExterno = null;
		}
	};

	const concluirRebote = (): void => {
		rebatendoParaChave = null;
		const r = resolverRebote;
		resolverRebote = null;
		promessaRebote = null;
		r?.();
	};

	const aguardarRebote = async (): Promise<void> => {
		if (promessaRebote) await promessaRebote;
	};

	const armarRebote = (chave: string): void => {
		rebatendoParaChave = chave;
		promessaRebote ??= new Promise<void>((r) => (resolverRebote = r));
	};

	const rebaterPara = (chave: string): void => {
		armarRebote(chave);
		queueMicrotask(() => {
			if (rebatendoParaChave !== chave) return;
			try {
				const res = navApi?.traverseTo?.(chave) as
					| { committed?: Promise<unknown>; finished?: Promise<unknown> }
					| undefined;
				res?.finished?.catch(() => {});
				res?.committed?.catch(() => concluirRebote());
			} catch {
				concluirRebote();
			}
		});
	};

	const guardarCache = (chave: string, valor: Promise<PaginaExtraida | null>): void => {
		if (cachePrebusca.size >= 8) {
			const primeira = cachePrebusca.keys().next().value;
			if (primeira) cachePrebusca.delete(primeira);
		}
		cachePrebusca.set(chave, valor);
	};

	const cancelarNavegacaoAtiva = (): void => {
		limparTimerAborto();
		if (abortAtual && !abortAtual.signal.aborted) abortAtual.abort();
		abortAtual = null;
		if (passagemAtual) {
			passagemAtual.cancelar();
			passagemAtual = null;
		}
	};

	const prebuscarObra = (id: IdObra): void => {
		if (redeEconomica()) return;
		const url = urlParaObra(id);
		const chave = normalizarCaminho(url);
		if (cachePrebusca.has(chave)) return;
		obrasPrebuscadas.add(id);
		guardarCache(
			chave,
			fetch(url, { headers: { 'X-WR-Prebusca': '1' } })
				.then(async (res) => (res.ok ? extrairHtml(await res.text(), 200) : (cachePrebusca.delete(chave), null)))
				.catch(() => (cachePrebusca.delete(chave), null)),
		);
	};

	const cicloPagina = criarCicloPagina(prebuscarObra);

	const garantirFoco = (mainEl: HTMLElement, destinoCaminho: string, obraOrigem: string | null): void => {
		if (ehRotaQuarto(destinoCaminho)) {
			const slug = obraOrigem ?? ultimaObraVisitada;
			const link = mainEl.querySelector<HTMLAnchorElement>(
				slug ? `[data-quarto-obras] a[data-obra-link="${slug}"]` : '[data-quarto-obras] a[data-obra-link]',
			);
			if (link) {
				link.focus({ preventScroll: true });
				return;
			}
		}
		const alvo = mainEl.querySelector<HTMLElement>('h1') ?? mainEl;
		if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1');
		alvo.focus({ preventScroll: true });
	};

	const restaurarPaginaAtual = (forcarFoco: boolean): void => {
		delete root.dataset.wrPassagem;
		const mainVivo = obterMain();
		if (mainVivo?.isConnected) {
			mainVivo.inert = false;
			mainVivo.removeAttribute('aria-busy');
			mainVivo.style.opacity = '';
			if (forcarFoco) {
				const ativo = document.activeElement;
				if (!ativo || ativo === document.body || !mainVivo.contains(ativo)) {
					garantirFoco(mainVivo, caminhoAtual, ultimaObraVisitada);
				}
			}
		}
		if (!root.classList.contains('quarto-entrada-header')) {
			limparOpacidade(document.querySelector<HTMLElement>('header'));
		}
		const noQuarto = ehRotaQuarto(caminhoAtual);
		restaurarVisualQuartoAposCancelamento(noQuarto);
		if (noQuarto) notificarRetomadaQuarto(mainVivo);
	};

	const abortErr = (): DOMException => new DOMException('Abort', 'AbortError');
	const interceptar = (
		ev: NavigateEventLike,
		handler: () => Promise<void>,
		scroll: 'manual' | 'after-transition' = 'manual',
	): void => ev.intercept({ focusReset: 'manual', scroll, handler });

	const buscarDocumento = async (destino: URL, signal: AbortSignal): Promise<PaginaExtraida> => {
		const chave = normalizarCaminho(destino.pathname);
		const pre = cachePrebusca.get(chave);
		if (pre) {
			const pagCache = await pre;
			if (signal.aborted) throw abortErr();
			if (pagCache !== null) return pagCache;
		}
		const res = await fetch(destino.href, { signal, headers: { 'X-WR-Rota': '1' } });
		const html = await res.text();
		if (signal.aborted) throw abortErr();
		const extraida = extrairHtml(html, res.status);
		if (res.status === 200 && extraida.main) guardarCache(chave, Promise.resolve(extraida));
		return extraida;
	};

	const carregarDocumento404 = async (pathname: string, signal: AbortSignal): Promise<PaginaExtraida> => {
		try {
			const res = await fetch('/404.html', { signal });
			if (res.ok) {
				const html = await res.text();
				if (signal.aborted) throw abortErr();
				const extraida = extrairHtml(html, 404);
				if (extraida.main) return extraida;
			}
		} catch (erro) {
			if (signal.aborted) throw erro;
		}
		return {
			status: 404,
			titulo: 'Página não encontrada — WhiteRoom',
			lang: 'pt-BR',
			descricao: 'O endereço solicitado não foi encontrado.',
			main: criar404Fallback(pathname),
		};
	};

	const executarTroca = async (
		origemCaminho: string,
		destino: URL,
		tipo: TipoNavegacao,
		sinalExterno: AbortSignal,
		transicaoSistema: boolean,
	): Promise<void> => {
		const destinoCaminho = normalizarCaminho(destino.pathname);
		cancelarNavegacaoAtiva();

		if (destinoCaminho === caminhoAtual && destino.search === searchAtual) {
			const seqRest = ++navegacaoSeq;
			const travaCancel = ehRotaQuarto(destinoCaminho) ? travaPassagem : null;
			abortAtual = null;
			if (travaCancel) {
				travaPassagem = { ...travaCancel, direcao: 'volta' };
				navegacaoEmCurso = true;
				root.dataset.wrPassagem = '1';
				restaurarVisualQuartoAposCancelamento(true);
				await new Promise<void>((r) => setTimeout(r, 120));
				await aguardarRebote();
				if (seqRest === navegacaoSeq) {
					navegacaoEmCurso = false;
					travaPassagem = null;
					restaurarPaginaAtual(true);
				}
				return;
			}
			navegacaoEmCurso = false;
			travaPassagem = null;
			await new Promise<void>((r) => requestAnimationFrame(() => r()));
			if (seqRest === navegacaoSeq) restaurarPaginaAtual(true);
			return;
		}

		const seq = ++navegacaoSeq;
		navegacaoEmCurso = true;
		const controlador = new AbortController();
		abortAtual = controlador;
		navegacoesIniciadas += 1;

		const abortarLocal = (): void => {
			if (rebatendoParaChave !== null) return;
			if (travaPassagem !== null) {
				if (timerAbortoExterno === null) {
					timerAbortoExterno = setTimeout(() => {
						timerAbortoExterno = null;
						if (seq !== navegacaoSeq || rebatendoParaChave !== null) return;
						if (!controlador.signal.aborted) controlador.abort();
						passagemAtual?.cancelar();
					}, 80);
				}
				return;
			}
			if (!controlador.signal.aborted) controlador.abort();
			passagemAtual?.cancelar();
		};

		if (sinalExterno.aborted && rebatendoParaChave === null) {
			abortarLocal();
			if (seq === navegacaoSeq) {
				navegacaoEmCurso = false;
				travaPassagem = null;
			}
			return;
		}
		sinalExterno.addEventListener('abort', abortarLocal, { once: true });
		encerrarSplashAtivaSeHouver();
		cancelarPreloadOciosoPendente();
		root.dataset.wrPassagem = '1';
		if (ehRotaQuarto(origemCaminho)) pausarInteracaoQuarto();

		const mainAtual = obterMain();
		if (mainAtual) {
			mainAtual.inert = true;
			mainAtual.setAttribute('aria-busy', 'true');
		}

		let liberarRevelacao!: () => void;
		const aguardarTrocaDom = new Promise<void>((r) => (liberarRevelacao = r));

		const passagem = obterProvedorPassagem().iniciar({
			origem: origemCaminho,
			destino: destinoCaminho,
			obraOrigem: extrairSlugObra(origemCaminho),
			obraDestino: extrairSlugObra(destinoCaminho),
			reduzido: prefereMovimentoReduzido(),
			transicaoSistema,
			aguardarTrocaDom,
		});
		passagemAtual = passagem;

		const encerrarAbortado = (): void => {
			sinalExterno.removeEventListener('abort', abortarLocal);
			passagem.cancelar();
			liberarRevelacao();
			if (passagemAtual === passagem) passagemAtual = null;
			if (seq === navegacaoSeq) {
				navegacaoEmCurso = false;
				travaPassagem = null;
				abortAtual = null;
				requestAnimationFrame(() => {
					if (seq === navegacaoSeq) restaurarPaginaAtual(true);
				});
			}
		};

		const cairParaCargaNormal = (): void => {
			delete root.dataset.wrPassagem;
			sinalExterno.removeEventListener('abort', abortarLocal);
			navegacaoEmCurso = false;
			travaPassagem = null;
			passagem.cancelar();
			liberarRevelacao();
			if (mainAtual?.isConnected) {
				mainAtual.inert = false;
				mainAtual.removeAttribute('aria-busy');
			}
			ignorarProximaInterceptacao = true;
			location.assign(destino.href);
		};

		const foiCancelada = (): boolean => controlador.signal.aborted || seq !== navegacaoSeq;

		let pagina: PaginaExtraida;
		try {
			[pagina] = await Promise.all([buscarDocumento(destino, controlador.signal), passagem.promessaTroca]);
		} catch {
			if (foiCancelada()) return encerrarAbortado();
			return cairParaCargaNormal();
		}

		if (foiCancelada()) return encerrarAbortado();

		const statusResposta = pagina.status;
		if (statusResposta === 404) {
			if (!pagina.main) {
				try {
					pagina = await carregarDocumento404(destino.pathname, controlador.signal);
				} catch {
					return encerrarAbortado();
				}
			}
		} else if (!pagina.main) {
			return cairParaCargaNormal();
		}

		if (foiCancelada() || !pagina.main) return encerrarAbortado();

		const indoParaQuarto = ehRotaQuarto(destinoCaminho);
		if (indoParaQuarto) {
			await garantirERetomarQuarto(!transicaoSistema, controlador.signal);
			if (foiCancelada()) return encerrarAbortado();
		}

		const obraQueSaiu = extrairSlugObra(origemCaminho);
		if (obraQueSaiu) ultimaObraVisitada = obraQueSaiu;

		cicloPagina.desmontarAtual();

		const mainDom = obterMain();
		const clonado = pagina.main.cloneNode(true) as HTMLElement;
		clonado.id = 'wr-conteudo';
		clonado.inert = false;
		clonado.removeAttribute('aria-busy');
		if (!indoParaQuarto && !transicaoSistema) clonado.style.opacity = '0';
		if (statusResposta === 404) clonado.dataset.wrPagina = '404';
		if (mainDom) mainDom.replaceWith(clonado);
		else document.body.append(clonado);
		window.dispatchEvent(new CustomEvent('wr:rota-dom', { detail: { destino: destinoCaminho } }));

		if (!indoParaQuarto && !passagem.gerenciaPalco) {
			delete root.dataset.wrPassagem;
			pausarQuarto();
			root.dataset.wrPassagem = '1';
		}

		const novoTitulo = pagina.titulo;
		document.title = novoTitulo;
		if (pagina.lang) root.setAttribute('lang', pagina.lang);
		const metaDesc = document.querySelector('meta[name="description"]');
		if (pagina.descricao != null && metaDesc) metaDesc.setAttribute('content', pagina.descricao);

		await aguardarRebote();
		if (foiCancelada()) return encerrarAbortado();

		caminhoAtual = destinoCaminho;
		searchAtual = destino.search;
		cicloPagina.montarPaginaAtual(clonado, destino.pathname);
		if (indoParaQuarto) notificarRetomadaQuarto(clonado);

		const msg = `${statusResposta === 404 ? 'Página não encontrada' : 'Página aberta'}: ${novoTitulo}`;
		const aplicarFoco = (): void => {
			if (seq !== navegacaoSeq || !clonado.isConnected) return;
			if (anuncioEl) anuncioEl.textContent = msg;
			garantirFoco(clonado, destinoCaminho, obraQueSaiu);
		};

		liberarRevelacao();
		if (transicaoSistema) aplicarFoco();
		else requestAnimationFrame(aplicarFoco);

		await passagem.promessaFim;
		await aguardarRebote();
		limparTimerAborto();
		sinalExterno.removeEventListener('abort', abortarLocal);
		if (foiCancelada()) return encerrarAbortado();

		delete root.dataset.wrPassagem;
		if (!ehRotaQuarto(destinoCaminho)) pausarInteracaoQuarto();
		navegacaoEmCurso = false;
		travaPassagem = null;
		passagemAtual = null;
		abortAtual = null;
		if (!ehRotaQuarto(destinoCaminho) && extrairSlugObra(destinoCaminho) !== 'tracefarm' && modoAtivo === 'navigation-api') {
			agendarPreloadQuartoOcioso(() => !ehRotaQuarto(caminhoAtual));
		}
		dispatchEvent(
			new CustomEvent('wr:navegacao-fim', {
				detail: { origem: origemCaminho, destino: destinoCaminho, tipo, status: statusResposta },
			}),
		);
	};

	const navegarPara = (urlDestino: string): void => {
		const url = new URL(urlDestino, location.href);
		if (modoAtivo === 'carga') {
			if (ehRotaQuarto(url.pathname) && !ehRotaQuarto(caminhoAtual)) marcarProximaVoltaSemSplash();
			location.assign(url.href);
			return;
		}
		const nav = obterNavigationApi();
		if (nav?.navigate) {
			const res = nav.navigate(url.href) as { committed?: Promise<unknown>; finished?: Promise<unknown> } | undefined;
			res?.committed?.catch(() => {});
			res?.finished?.catch(() => {});
		} else location.assign(url.href);
	};

	const voltarUmNivel = (): void => {
		if (navegacaoEmCurso || travaPassagem !== null || root.dataset.wrPassagem === '1') return;
		if (ehRotaQuarto(caminhoAtual)) return;
		if (modoAtivo === 'navigation-api') {
			const nav = obterNavigationApi();
			const anterior = nav?.canGoBack && nav.currentEntry ? nav.entries?.()[nav.currentEntry.index - 1] : null;
			if (anterior?.url) {
				try {
					const u = new URL(anterior.url);
					if (mesmaOrigem(u) && ehRotaQuarto(u.pathname)) {
						const res = nav?.back?.() as { committed?: Promise<unknown>; finished?: Promise<unknown> } | undefined;
						res?.committed?.catch(() => {});
						res?.finished?.catch(() => {});
						return;
					}
				} catch {}
			}
		}
		navegarPara('/');
	};

	const entrarNaObra = (id: IdObra): void => navegarPara(urlParaObra(id));
	configurarGanchosQuartoOcioso({ aoEntrar: entrarNaObra, aoEnquadrar: prebuscarObra });

	root.dataset.wrModoRota = modoAtivo;
	const mainInicial = obterMain();
	if (mainInicial) {
		if (mainInicial.dataset.wrPagina !== '404') {
			cachePrebusca.set(caminhoAtual, Promise.resolve(extrairDoc(document, 200)));
		}
		cicloPagina.montarPaginaAtual(mainInicial, location.pathname);
	}

	if (!ehRotaQuarto(caminhoAtual)) {
		limparMarcaVoltaSemSplash();
		iniciarBarraDireta();
		if (extrairSlugObra(caminhoAtual) !== 'tracefarm' && modoAtivo === 'navigation-api') {
			agendarPreloadQuartoOcioso(() => !ehRotaQuarto(caminhoAtual));
		}
	}

	if (modoAtivo === 'navigation-api' && navApi) {
		const indiceTrava = (chave: string): number => {
			const lista = chave ? navApi.entries?.() : null;
			if (!lista) return -1;
			for (let i = lista.length - 1; i >= 0; i--) if (lista[i].key === chave) return lista[i].index;
			return -1;
		};

		navApi.addEventListener('navigate', (evento) => {
			if (rebatendoParaChave !== null && evento.navigationType === 'traverse' && evento.destination.key === rebatendoParaChave) {
				concluirRebote();
				if (evento.canIntercept) interceptar(evento, () => promessaExecucaoAtual ?? Promise.resolve());
				return;
			}
			if (ignorarProximaInterceptacao) {
				ignorarProximaInterceptacao = false;
				return;
			}
			if (!evento.canIntercept || evento.hashChange || evento.downloadRequest || evento.formData || evento.navigationType === 'reload') {
				return;
			}

			const destino = new URL(evento.destination.url);
			if (!mesmaOrigem(destino) || ehCaminhoForaDoRoteador(destino.pathname)) return;

			const modoDestino = assinaturaModoEspecial(destino.search);
			if (modoDestino !== '' && modoDestino !== modoEspecialInicial) {
				if (evento.navigationType === 'traverse') {
					interceptar(evento, async () => {
						ignorarProximaInterceptacao = true;
						location.reload();
					});
				}
				return;
			}

			const caminhoDestino = normalizarCaminho(destino.pathname);
			const estadoDestino = evento.destination.getState?.();
			const destIdx = typeof evento.destination.index === 'number' ? evento.destination.index : -1;

			if (travaPassagem !== null) {
				const idxTrava = indiceTrava(travaPassagem.chave);
				const querDescerAlem =
					(evento.navigationType === 'traverse' && destIdx >= 0 && idxTrava >= 0 && destIdx < idxTrava) ||
					(evento.navigationType === 'push' && caminhoDestino === travaPassagem.caminho && ehRotaQuarto(caminhoDestino));
				if (querDescerAlem) {
					limparTimerAborto();
					const chaveAlvo = travaPassagem.chave;
					const eraIda = travaPassagem.direcao === 'ida';
					if (evento.cancelable) {
						evento.preventDefault();
						if (eraIda && chaveAlvo && navApi.traverseTo) {
							travaPassagem.direcao = 'volta';
							queueMicrotask(() => {
								try {
									(navApi.traverseTo?.(chaveAlvo) as { finished?: Promise<unknown> } | undefined)?.finished?.catch(() => {});
								} catch {}
							});
						}
						return;
					}
					if (chaveAlvo && navApi.traverseTo) {
						const alvoUrl = new URL(travaPassagem.url);
						travaPassagem.direcao = 'volta';
						armarRebote(chaveAlvo);
						interceptar(evento, () =>
							eraIda
								? (promessaExecucaoAtual = executarTroca(caminhoAtual, alvoUrl, 'traverse', evento.signal, false))
								: (promessaExecucaoAtual ?? Promise.resolve()),
						);
						rebaterPara(chaveAlvo);
						return;
					}
				}
			}

			if (!navegacaoEmCurso && caminhoDestino === caminhoAtual && destino.search === searchAtual) {
				if (ehEstadoInternoQuarto(estadoDestino) || ehEstadoInternoQuarto(history.state)) return;
				return;
			}

			const origEntry = navApi.currentEntry;
			const origCam = origEntry?.url ? normalizarCaminho(new URL(origEntry.url).pathname) : caminhoAtual;
			const origQuarto = ehRotaQuarto(origCam);
			const destQuarto = ehRotaQuarto(caminhoDestino);

			if (
				travaPassagem === null &&
				evento.navigationType === 'traverse' &&
				!origQuarto &&
				origEntry &&
				destIdx >= 0 &&
				destIdx < origEntry.index - 1 &&
				navApi.traverseTo
			) {
				const passoAnt = navApi.entries?.()?.[origEntry.index - 1];
				if (passoAnt?.url && passoAnt.key) {
					const uAnt = new URL(passoAnt.url);
					const camAnt = normalizarCaminho(uAnt.pathname);
					if (mesmaOrigem(uAnt) && ehRotaQuarto(camAnt)) {
						travaPassagem = { chave: passoAnt.key, caminho: camAnt, url: uAnt.href, direcao: 'volta' };
						armarRebote(passoAnt.key);
						const origemCaminho = caminhoAtual;
						const transicaoSistema = evento.hasUAVisualTransition === true;
						interceptar(
							evento,
							() => (promessaExecucaoAtual = executarTroca(origemCaminho, uAnt, 'traverse', evento.signal, transicaoSistema)),
							'after-transition',
						);
						rebaterPara(passoAnt.key);
						return;
					}
				}
			}

			if (!origQuarto && destQuarto) {
				const trava: TravaPassagem = {
					chave: evento.destination.key ?? '',
					caminho: caminhoDestino,
					url: destino.href,
					direcao: 'volta',
				};
				travaPassagem = trava;
				if (!trava.chave) {
					queueMicrotask(() => {
						if (travaPassagem === trava && navApi.currentEntry?.key) trava.chave = navApi.currentEntry.key;
					});
				}
			} else if (origQuarto && !destQuarto && origEntry?.key && origEntry.url) {
				travaPassagem = { chave: origEntry.key, caminho: origCam, url: origEntry.url, direcao: 'ida' };
			} else if (!navegacaoEmCurso) {
				travaPassagem = null;
			}

			const origemCaminho = caminhoAtual;
			const transicaoSistema = evento.hasUAVisualTransition === true;
			interceptar(
				evento,
				() => (promessaExecucaoAtual = executarTroca(origemCaminho, destino, evento.navigationType, evento.signal, transicaoSistema)),
				'after-transition',
			);
		});
	} else {
		document.addEventListener('click', (evento) => {
			if (evento.defaultPrevented || evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
			const link = (evento.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href]');
			if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
			const destino = new URL(link.href, location.href);
			if (mesmaOrigem(destino) && ehRotaQuarto(destino.pathname) && !ehRotaQuarto(caminhoAtual)) marcarProximaVoltaSemSplash();
		});
		addEventListener('pagehide', () => {
			if (!ehRotaQuarto(caminhoAtual)) marcarProximaVoltaSemSplash();
		});
	}

	addEventListener('pageshow', (evento) => {
		if (!evento.persisted) return;
		limparMarcaVoltaSemSplash();
		registrarBfcachePreservado();
		cancelarNavegacaoAtiva();
		concluirRebote();
		travaPassagem = null;
		navegacaoSeq += 1;
		navegacaoEmCurso = false;

		const urlAtual = new URL(location.href);
		const caminhoUrl = normalizarCaminho(urlAtual.pathname);
		if (modoAtivo === 'navigation-api' && caminhoUrl !== caminhoAtual) {
			void executarTroca(caminhoAtual, urlAtual, 'traverse', new AbortController().signal, true);
			return;
		}
		restaurarPaginaAtual(true);
		if (ehRotaQuarto(caminhoAtual)) {
			encerrarSplashAtivaSeHouver();
			const ac = new AbortController();
			abortAtual = ac;
			void garantirERetomarQuarto(false, ac.signal).then((ok) => {
				if (ok && !ac.signal.aborted) notificarRetomadaQuarto(obterMain());
			});
		} else {
			pausarQuarto();
		}
	});

	document.addEventListener(
		'click',
		(ev) => {
			if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
			const a = (ev.target as Element | null)?.closest<HTMLAnchorElement>('[data-menu-obras] a[href]');
			if (!a) return;
			if (a.dataset.origemNavegacao) root.dataset.wrOrigemNavegacao = a.dataset.origemNavegacao;
			const m = a.closest<HTMLDetailsElement>('[data-menu-obras]');
			if (m) m.open = false;
		},
		true,
	);

	addEventListener('keydown', (evento) => {
		if (evento.key !== 'Escape' || evento.ctrlKey || evento.metaKey || evento.altKey || evento.shiftKey || evento.defaultPrevented) return;
		const alvo = evento.target as HTMLElement | null;
		if (alvo && (/^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName) || alvo.isContentEditable)) return;
		const menu = document.querySelector<HTMLDetailsElement>('[data-menu-obras][open]');
		if (menu) {
			evento.preventDefault();
			evento.stopImmediatePropagation();
			menu.open = false;
			menu.querySelector<HTMLElement>('[data-menu-obras-gatilho]')?.focus({ preventScroll: true });
			return;
		}
		if (navegacaoEmCurso || travaPassagem !== null || root.dataset.wrPassagem === '1') {
			evento.preventDefault();
			return;
		}
		if (ehRotaQuarto(caminhoAtual)) return;
		evento.preventDefault();
		voltarUmNivel();
	});

	return {
		modoAtivo,
		entrarNaObra,
		navegarPara,
		voltarUmNivel,
		prebuscarObra,
		obterTelemetria: () => ({
			modoAtivo,
			navegacoesIniciadas,
			caminhoAtual,
			...cicloPagina.obterTelemetria(),
			quartoPrecarregadoOcioso: foiQuartoPrecarregadoOcioso(),
			obrasPrebuscadas: Array.from(obrasPrebuscadas),
			splash: obterEstadoSplashRotas(),
		}),
		obterEstatisticasPalco: () => {
			const palco = obterPalcoAtivo();
			if (!palco) return null;
			const { memory, programs } = palco.renderer.info;
			return {
				...palco.obterEstatisticas(),
				geometries: memory.geometries,
				textures: memory.textures,
				programs: programs?.length ?? 0,
			};
		},
	};
}
