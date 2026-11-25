import {
	assinaturaModoEspecial,
	ehCaminhoForaDoRoteador,
	ehEstadoInternoQuarto,
	ehRotaQuarto,
	extrairSlugObra,
	mesmaOrigem,
	normalizarCaminho,
	prefereMovimentoReduzido,
	urlParaObra,
} from './caminho';
import { criarCicloPagina } from './ciclo-pagina';
import {
	agendarPreloadQuartoOcioso,
	cancelarPreloadOciosoPendente,
	foiQuartoPrecarregadoOcioso,
	garantirERetomarQuarto,
	obterPalcoAtivo,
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
	readonly destination: { readonly url: string; getState?: () => unknown };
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
}

interface NavigationLike {
	readonly canGoBack?: boolean;
	readonly currentEntry?: NavigationEntryLike | null;
	entries?: () => NavigationEntryLike[];
	addEventListener(type: 'navigate', listener: (evento: NavigateEventLike) => void): void;
	navigate?: (url: string) => unknown;
	back?: () => unknown;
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
	readonly renderCalls: number;
	readonly renderFrame: number;
}

export interface Roteador {
	readonly modoAtivo: ModoRoteador;
	readonly navigationApiDisponivel: boolean;
	entrarNaObra: (id: IdObra) => void;
	navegarPara: (urlDestino: string) => void;
	voltarUmNivel: () => void;
	prebuscarObra: (id: IdObra) => void;
	obterTelemetria: () => TelemetriaRotas;
	obterEstatisticasPalco: () => EstatisticasPalcoRota | null;
}

function obterNavigationApi(): NavigationLike | null {
	const nav = (window as unknown as { navigation?: NavigationLike }).navigation;
	return nav && typeof nav.addEventListener === 'function' ? nav : null;
}

function redeEconomica(): boolean {
	const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
	return Boolean(conn && (conn.saveData || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g'));
}

interface PaginaExtraida {
	readonly status: number;
	readonly titulo: string;
	readonly lang: string | null;
	readonly descricao: string | null;
	readonly main: HTMLElement | null;
}

function extrairPaginaDeDoc(doc: Document, status: number): PaginaExtraida {
	const main = doc.querySelector<HTMLElement>('main');
	return {
		status,
		titulo: doc.title || 'WhiteRoom Software House',
		lang: doc.documentElement.getAttribute('lang'),
		descricao: doc.querySelector('meta[name="description"]')?.getAttribute('content') ?? null,
		main: main ? (main.cloneNode(true) as HTMLElement) : null,
	};
}

function criarMain404Seguro(pathname: string): HTMLElement {
	const main = document.createElement('main');
	main.id = 'wr-conteudo';
	main.dataset.wrPagina = '404';
	main.className = 'relative z-10 mx-auto max-w-3xl px-6 py-16';
	const h1 = document.createElement('h1');
	h1.tabIndex = -1;
	h1.className = 'text-4xl font-bold';
	h1.textContent = 'Página não encontrada';
	const p = document.createElement('p');
	p.className = 'mt-4';
	p.append('O endereço solicitado não existe neste espaço. (');
	const code = document.createElement('code');
	code.dataset.wrCaminho404 = '';
	code.textContent = pathname;
	p.append(code, ')');
	const a = document.createElement('a');
	a.href = '/';
	a.dataset.voltarQuarto = '1';
	a.className = 'mt-8 inline-flex items-center border border-carbono px-5 py-2.5 text-sm';
	a.textContent = 'Voltar ao Quarto';
	main.append(h1, p, a);
	return main;
}

export function criarRoteador(): Roteador {
	const navApi = obterNavigationApi();
	const navigationApiDisponivel = navApi !== null;
	const modoAtivo: ModoRoteador = navigationApiDisponivel ? 'navigation-api' : 'carga';

	// Estado próprio da página atual (evita o erro da P3 em que origem === destino na volta)
	let caminhoAtual = normalizarCaminho(window.location.pathname);
	let searchAtual = window.location.search;
	const modoEspecialInicial = ehRotaQuarto(caminhoAtual) ? assinaturaModoEspecial(searchAtual) : '';
	let obraAtual = extrairSlugObra(caminhoAtual);
	let ultimaObraVisitada = obraAtual;

	const anuncioEl = document.getElementById('wr-anuncio');
	const cachePrebusca = new Map<string, Promise<PaginaExtraida | null>>();
	const obrasPrebuscadas = new Set<string>();

	let navegacaoSeq = 0;
	let navegacaoEmCurso = false;
	let abortAtual: AbortController | null = null;
	let passagemAtual: ControlePassagem | null = null;
	let ignorarProximaInterceptacao = false;

	let navegacoesIniciadas = 0;
	let navegacoesConcluidas = 0;
	let navegacoesCanceladas = 0;
	let fallbacksCargaNormal = 0;
	let respostas404 = 0;
	let ultimoAnuncio = '';
	let ultimoFoco = '';
	let ultimoHasUAVisualTransition = false;
	let ultimoErro: string | null = null;

	const obterMainDom = (): HTMLElement | null =>
		document.getElementById('wr-conteudo') ?? document.querySelector<HTMLElement>('main');

	const prebuscarObra = (id: IdObra): void => {
		if (redeEconomica()) return;
		const url = urlParaObra(id);
		const chave = normalizarCaminho(url);
		if (cachePrebusca.has(chave)) return;

		obrasPrebuscadas.add(id);
		const promessa = fetch(url, { headers: { 'X-WR-Prebusca': '1' } })
			.then(async (res) => {
				if (!res.ok) {
					cachePrebusca.delete(chave);
					return null;
				}
				const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
				return extrairPaginaDeDoc(doc, 200);
			})
			.catch(() => (cachePrebusca.delete(chave), null));

		if (cachePrebusca.size >= 8) {
			const primeira = cachePrebusca.keys().next().value;
			if (primeira) cachePrebusca.delete(primeira);
		}
		cachePrebusca.set(chave, promessa);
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
				ultimoFoco = `a[data-obra-link="${link.dataset.obraLink ?? ''}"]`;
				return;
			}
		}

		const alvo = mainEl.querySelector<HTMLElement>('h1') ?? mainEl;
		if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1');
		alvo.focus({ preventScroll: true });
		ultimoFoco = alvo.tagName.toLowerCase();
	};

	const restaurarPaginaAtual = (forcarFoco: boolean): void => {
		const mainVivo = obterMainDom();
		if (mainVivo && mainVivo.isConnected) {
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
		restaurarVisualQuartoAposCancelamento(ehRotaQuarto(caminhoAtual));
	};

	const buscarDocumento = async (destino: URL, signal: AbortSignal): Promise<PaginaExtraida> => {
		const chave = normalizarCaminho(destino.pathname);
		const pre = cachePrebusca.get(chave);
		if (pre) {
			const pagCache = await pre;
			if (signal.aborted) throw new DOMException('Abort', 'AbortError');
			if (pagCache !== null) return pagCache;
		}
		const res = await fetch(destino.href, { signal, headers: { 'X-WR-Rota': '1' } });
		const html = await res.text();
		if (signal.aborted) throw new DOMException('Abort', 'AbortError');
		const doc = new DOMParser().parseFromString(html, 'text/html');
		const extraida = extrairPaginaDeDoc(doc, res.status);
		if (res.status === 200 && extraida.main) {
			if (cachePrebusca.size >= 8) {
				const primeira = cachePrebusca.keys().next().value;
				if (primeira) cachePrebusca.delete(primeira);
			}
			cachePrebusca.set(chave, Promise.resolve(extraida));
		}
		return extraida;
	};

	const carregarDocumento404 = async (pathname: string, signal: AbortSignal): Promise<PaginaExtraida> => {
		try {
			const res = await fetch('/404.html', { signal });
			if (res.ok) {
				const html = await res.text();
				if (signal.aborted) throw new DOMException('Abort', 'AbortError');
				const extraida = extrairPaginaDeDoc(
					new DOMParser().parseFromString(html, 'text/html'),
					404,
				);
				if (extraida.main) return extraida;
			}
		} catch (erro) {
			if (signal.aborted) throw erro;
		}
		return {
			status: 404,
			titulo: 'Página não encontrada — WhiteRoom',
			lang: 'pt-BR',
			descricao: 'O endereço solicitado não foi encontrado na WhiteRoom Software House.',
			main: criarMain404Seguro(pathname),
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

		if (abortAtual && !abortAtual.signal.aborted) {
			navegacoesCanceladas += 1;
			abortAtual.abort();
		}
		if (passagemAtual) {
			passagemAtual.cancelar();
			passagemAtual = null;
		}

		// Voltar no meio da Passagem retorna à mesma página já montada no DOM
		if (destinoCaminho === caminhoAtual && destino.search === searchAtual) {
			navegacaoSeq += 1;
			navegacaoEmCurso = false;
			abortAtual = null;
			restaurarPaginaAtual(true);
			return;
		}

		const seq = ++navegacaoSeq;
		navegacaoEmCurso = true;
		const controlador = new AbortController();
		abortAtual = controlador;
		navegacoesIniciadas += 1;
		ultimoErro = null;

		let contouCancel = false;
		const abortarLocal = (): void => {
			if (!controlador.signal.aborted) {
				if (!contouCancel) {
					contouCancel = true;
					navegacoesCanceladas += 1;
				}
				controlador.abort();
			}
			passagemAtual?.cancelar();
		};

		if (sinalExterno.aborted) {
			abortarLocal();
			if (seq === navegacaoSeq) navegacaoEmCurso = false;
			return;
		}
		sinalExterno.addEventListener('abort', abortarLocal, { once: true });
		encerrarSplashAtivaSeHouver();
		cancelarPreloadOciosoPendente();

		const mainAtual = obterMainDom();
		if (mainAtual) {
			mainAtual.inert = true;
			mainAtual.setAttribute('aria-busy', 'true');
		}

		let liberarRevelacao!: () => void;
		const aguardarTrocaDom = new Promise<void>((r) => {
			liberarRevelacao = r;
		});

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
				abortAtual = null;
				restaurarPaginaAtual(true);
			}
		};

		const cairParaCargaNormal = (motivo: string): void => {
			sinalExterno.removeEventListener('abort', abortarLocal);
			fallbacksCargaNormal += 1;
			ultimoErro = motivo;
			navegacaoEmCurso = false;
			passagem.cancelar();
			liberarRevelacao();
			if (mainAtual && mainAtual.isConnected) {
				mainAtual.inert = false;
				mainAtual.removeAttribute('aria-busy');
			}
			ignorarProximaInterceptacao = true;
			window.location.assign(destino.href);
		};

		const foiCancelada = (): boolean =>
			controlador.signal.aborted || sinalExterno.aborted || seq !== navegacaoSeq;

		let pagina: PaginaExtraida;

		try {
			const [carregado] = await Promise.all([
				buscarDocumento(destino, controlador.signal),
				passagem.promessaTroca,
			]);
			pagina = carregado;
		} catch (erro) {
			if (foiCancelada()) {
				encerrarAbortado();
				return;
			}
			cairParaCargaNormal(erro instanceof Error ? erro.message : 'erro-de-rede');
			return;
		}

		if (foiCancelada()) {
			encerrarAbortado();
			return;
		}

		const statusResposta = pagina.status;
		if (statusResposta === 404) {
			respostas404 += 1;
			if (!pagina.main) {
				try {
					pagina = await carregarDocumento404(destino.pathname, controlador.signal);
				} catch {
					encerrarAbortado();
					return;
				}
			}
		} else if (!pagina.main) {
			cairParaCargaNormal('destino-sem-main');
			return;
		}

		if (foiCancelada() || !pagina.main) {
			encerrarAbortado();
			return;
		}

		// Garante o Quarto pronto e desenhado em opacidade 0 antes de a fase 2 revelá-lo
		const indoParaQuarto = ehRotaQuarto(destinoCaminho);
		if (indoParaQuarto) {
			await garantirERetomarQuarto(!transicaoSistema, controlador.signal);
			if (foiCancelada()) {
				encerrarAbortado();
				return;
			}
		}

		// --- TROCA ATÔMICA GARANTIDA (desmonta a anterior somente agora) ---
		const obraQueSaiu = extrairSlugObra(origemCaminho);
		if (obraQueSaiu) ultimaObraVisitada = obraQueSaiu;

		cicloPagina.desmontarAtual();

		const mainDom = obterMainDom();
		const clonado = pagina.main.cloneNode(true) as HTMLElement;
		clonado.id = 'wr-conteudo';
		clonado.inert = false;
		clonado.removeAttribute('aria-busy');
		if (!indoParaQuarto && !transicaoSistema) {
			clonado.style.opacity = '0';
		}
		if (statusResposta === 404) clonado.dataset.wrPagina = '404';
		if (mainDom) mainDom.replaceWith(clonado);
		else document.body.append(clonado);

		if (!indoParaQuarto) {
			pausarQuarto();
		}

		const novoTitulo = pagina.titulo;
		document.title = novoTitulo;
		if (pagina.lang) document.documentElement.setAttribute('lang', pagina.lang);
		const metaDesc = document.querySelector('meta[name="description"]');
		if (pagina.descricao != null && metaDesc) metaDesc.setAttribute('content', pagina.descricao);

		// 4. Monta a nova página e libera a fase 2; foca no próximo quadro para evitar reflow síncrono na troca
		caminhoAtual = destinoCaminho;
		searchAtual = destino.search;
		obraAtual = extrairSlugObra(destinoCaminho);
		cicloPagina.montarPaginaAtual(clonado, destino.pathname);

		const msg = statusResposta === 404 ? `Página não encontrada: ${novoTitulo}` : `Página aberta: ${novoTitulo}`;
		ultimoAnuncio = msg;
		if (anuncioEl) anuncioEl.textContent = msg;

		liberarRevelacao();
		window.requestAnimationFrame(() => {
			if (seq === navegacaoSeq && clonado.isConnected) {
				garantirFoco(clonado, destinoCaminho, obraQueSaiu);
			}
		});
		await passagem.promessaFim;
		sinalExterno.removeEventListener('abort', abortarLocal);

		if (foiCancelada()) {
			encerrarAbortado();
			return;
		}

		navegacaoEmCurso = false;
		navegacoesConcluidas += 1;
		passagemAtual = null;
		abortAtual = null;
		if (!ehRotaQuarto(destinoCaminho) && modoAtivo === 'navigation-api') {
			agendarPreloadQuartoOcioso(() => !ehRotaQuarto(caminhoAtual));
		}
		window.dispatchEvent(
			new CustomEvent('wr:navegacao-fim', {
				detail: { origem: origemCaminho, destino: destinoCaminho, tipo, status: statusResposta },
			}),
		);
	};

	const navegarPara = (urlDestino: string): void => {
		const url = new URL(urlDestino, window.location.href);
		if (modoAtivo === 'carga') {
			if (ehRotaQuarto(url.pathname) && !ehRotaQuarto(caminhoAtual)) marcarProximaVoltaSemSplash();
			window.location.assign(url.href);
			return;
		}
		const nav = obterNavigationApi();
		if (nav?.navigate) nav.navigate(url.href);
		else window.location.assign(url.href);
	};

	const voltarUmNivel = (): void => {
		if (ehRotaQuarto(caminhoAtual)) return;
		if (modoAtivo === 'navigation-api') {
			const nav = obterNavigationApi();
			const anterior = nav?.canGoBack && nav.currentEntry ? nav.entries?.()[nav.currentEntry.index - 1] : null;
			if (anterior?.url) {
				try {
					const u = new URL(anterior.url);
					if (mesmaOrigem(u) && ehRotaQuarto(u.pathname)) {
						nav?.back?.();
						return;
					}
				} catch {
					// cai para navegarPara('/')
				}
			}
		}
		navegarPara('/');
	};

	document.documentElement.dataset.wrModoRota = modoAtivo;
	const mainInicial = obterMainDom();
	if (mainInicial) {
		if (mainInicial.dataset.wrPagina !== '404') {
			cachePrebusca.set(caminhoAtual, Promise.resolve(extrairPaginaDeDoc(document, 200)));
		}
		cicloPagina.montarPaginaAtual(mainInicial, window.location.pathname);
	}

	if (!ehRotaQuarto(caminhoAtual)) {
		limparMarcaVoltaSemSplash();
		iniciarBarraDireta();
		if (modoAtivo === 'navigation-api') {
			agendarPreloadQuartoOcioso(() => !ehRotaQuarto(caminhoAtual));
		}
	}

	if (modoAtivo === 'navigation-api' && navApi) {
		navApi.addEventListener('navigate', (evento) => {
			if (ignorarProximaInterceptacao) {
				ignorarProximaInterceptacao = false;
				return;
			}
			if (
				!evento.canIntercept ||
				evento.hashChange ||
				evento.downloadRequest ||
				evento.formData ||
				evento.navigationType === 'reload'
			) {
				return;
			}

			const destino = new URL(evento.destination.url);
			if (!mesmaOrigem(destino) || ehCaminhoForaDoRoteador(destino.pathname)) {
				return;
			}

			const modoDestino = assinaturaModoEspecial(destino.search);
			if (modoDestino !== '' && modoDestino !== modoEspecialInicial) {
				if (evento.navigationType === 'traverse') {
					evento.intercept({
						focusReset: 'manual',
						scroll: 'manual',
						handler: async () => {
							ignorarProximaInterceptacao = true;
							window.location.reload();
						},
					});
				}
				return;
			}

			const caminhoDestino = normalizarCaminho(destino.pathname);
			if (!navegacaoEmCurso && caminhoDestino === caminhoAtual && destino.search === searchAtual) {
				if (ehEstadoInternoQuarto(evento.destination.getState?.()) || ehEstadoInternoQuarto(window.history.state)) {
					return;
				}
				return;
			}

			const origemCaminho = caminhoAtual;
			const transicaoSistema = evento.hasUAVisualTransition === true;
			if (transicaoSistema) ultimoHasUAVisualTransition = true;

			evento.intercept({
				focusReset: 'manual',
				scroll: 'after-transition',
				handler: () =>
					executarTroca(origemCaminho, destino, evento.navigationType, evento.signal, transicaoSistema),
			});
		});
	} else {
		document.addEventListener('click', (evento) => {
			if (
				evento.defaultPrevented ||
				evento.button !== 0 ||
				evento.metaKey ||
				evento.ctrlKey ||
				evento.shiftKey ||
				evento.altKey
			) {
				return;
			}
			const link = (evento.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href]');
			if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
			const destino = new URL(link.href, window.location.href);
			if (mesmaOrigem(destino) && ehRotaQuarto(destino.pathname) && !ehRotaQuarto(caminhoAtual)) {
				marcarProximaVoltaSemSplash();
			}
		});
		window.addEventListener('pagehide', () => {
			if (!ehRotaQuarto(caminhoAtual)) marcarProximaVoltaSemSplash();
		});
	}

	window.addEventListener('pageshow', (evento) => {
		if (!evento.persisted) return;
		limparMarcaVoltaSemSplash();
		registrarBfcachePreservado();

		if (abortAtual && !abortAtual.signal.aborted) {
			navegacoesCanceladas += 1;
			abortAtual.abort();
		}
		abortAtual = null;
		if (passagemAtual) {
			passagemAtual.cancelar();
			passagemAtual = null;
		}
		navegacaoSeq += 1;
		navegacaoEmCurso = false;

		const urlAtual = new URL(window.location.href);
		const caminhoUrl = normalizarCaminho(urlAtual.pathname);
		if (modoAtivo === 'navigation-api' && caminhoUrl !== caminhoAtual) {
			const ac = new AbortController();
			void executarTroca(caminhoAtual, urlAtual, 'traverse', ac.signal, true);
			return;
		}

		restaurarPaginaAtual(true);
		if (ehRotaQuarto(caminhoAtual)) {
			encerrarSplashAtivaSeHouver();
			const ac = new AbortController();
			abortAtual = ac;
			void garantirERetomarQuarto(false, ac.signal);
		} else {
			pausarQuarto();
		}
	});

	window.addEventListener('popstate', (evento) => {
		if ((evento as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition === true) {
			ultimoHasUAVisualTransition = true;
		}
	});

	window.addEventListener('keydown', (evento) => {
		if (evento.key !== 'Escape' || evento.ctrlKey || evento.metaKey || evento.altKey || evento.shiftKey) return;
		if (evento.defaultPrevented || ehRotaQuarto(caminhoAtual)) return;
		const alvo = evento.target as HTMLElement | null;
		if (alvo && (/^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName) || alvo.isContentEditable)) return;
		evento.preventDefault();
		voltarUmNivel();
	});

	return {
		modoAtivo,
		navigationApiDisponivel,
		entrarNaObra: (id) => navegarPara(urlParaObra(id)),
		navegarPara,
		voltarUmNivel,
		prebuscarObra,
		obterTelemetria: () => {
			const ciclo = cicloPagina.obterTelemetria();
			return {
				modoAtivo,
				navigationApiDisponivel,
				navegacoesIniciadas,
				navegacoesConcluidas,
				navegacoesCanceladas,
				fallbacksCargaNormal,
				respostas404,
				caminhoAtual,
				obraAtual,
				paginaMontada: ciclo.paginaMontada,
				montagens: ciclo.montagens,
				limpezas: ciclo.limpezas,
				recursosAtivos: ciclo.recursosAtivos,
				ultimoTitulo: document.title,
				ultimoLang: document.documentElement.lang,
				ultimoAnuncio,
				ultimoFoco,
				ultimoHasUAVisualTransition,
				quartoPrecarregadoOcioso: foiQuartoPrecarregadoOcioso(),
				obrasPrebuscadas: Array.from(obrasPrebuscadas),
				ultimoErro,
				splash: obterEstadoSplashRotas(),
			};
		},
		obterEstatisticasPalco: () => {
			const palco = obterPalcoAtivo();
			if (!palco) return null;
			const stats = palco.obterEstatisticas();
			const info = palco.renderer.info;
			return {
				...stats,
				geometries: info.memory.geometries,
				textures: info.memory.textures,
				programs: info.programs?.length ?? 0,
				renderCalls: info.render.calls,
				renderFrame: info.render.frame,
			};
		},
	};
}
