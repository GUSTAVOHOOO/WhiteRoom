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

function extrairDeHtml(html: string, status: number): PaginaExtraida {
	return extrairPaginaDeDoc(new DOMParser().parseFromString(html, 'text/html'), status);
}

function criarMain404Seguro(pathname: string): HTMLElement {
	const main = document.createElement('main');
	main.id = 'wr-conteudo';
	main.dataset.wrPagina = '404';
	const h1 = document.createElement('h1');
	h1.tabIndex = -1;
	h1.textContent = 'Página não encontrada';
	const code = document.createElement('code');
	code.dataset.wrCaminho404 = '';
	code.textContent = pathname;
	const a = document.createElement('a');
	a.href = '/';
	a.dataset.voltarQuarto = '1';
	a.textContent = 'Voltar ao Quarto';
	main.append(h1, code, a);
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
			window.clearTimeout(timerAbortoExterno);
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

	const rebaterPara = (chave: string): void => {
		rebatendoParaChave = chave;
		if (!promessaRebote) {
			promessaRebote = new Promise<void>((r) => {
				resolverRebote = r;
			});
		}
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

	const obterMainDom = (): HTMLElement | null =>
		document.getElementById('wr-conteudo') ?? document.querySelector<HTMLElement>('main');

	const guardarCache = (chave: string, valor: Promise<PaginaExtraida | null>): void => {
		if (cachePrebusca.size >= 8) {
			const primeira = cachePrebusca.keys().next().value;
			if (primeira) cachePrebusca.delete(primeira);
		}
		cachePrebusca.set(chave, valor);
	};

	let tipografiaAquecida = false;
	const agendarAquecimentoTipografia = (): void => {
		if (tipografiaAquecida || !ehRotaQuarto(caminhoAtual)) return;
		const tentar = (): void => {
			if (tipografiaAquecida || !ehRotaQuarto(caminhoAtual)) return;
			if (
				document.documentElement.dataset.quartoPronto !== '1' ||
				document.documentElement.dataset.headerLogoPronta !== '1' ||
				document.querySelector('[data-splash-overlay]')
			) {
				window.setTimeout(tentar, 400);
				return;
			}
			const executar = (): void => {
				if (tipografiaAquecida || !ehRotaQuarto(caminhoAtual)) return;
				const primeira = Array.from(obrasPrebuscadas)[0];
				const pre = primeira ? cachePrebusca.get(normalizarCaminho(urlParaObra(primeira as IdObra))) : undefined;
				const aquecer = (mainModelo: HTMLElement | null): void => {
					if (tipografiaAquecida || !ehRotaQuarto(caminhoAtual)) return;
					tipografiaAquecida = true;
					const box = document.createElement('div');
					box.setAttribute('aria-hidden', 'true');
					box.style.cssText = 'position:fixed;top:-9999px;width:768px;visibility:hidden;pointer-events:none';
					const titulosObras = Array.from(document.querySelectorAll('[data-quarto-obras] h2'))
						.map((el) => el.textContent ?? '')
						.join(' ');
					if (mainModelo) {
						for (const filho of Array.from(mainModelo.childNodes)) {
							box.append(filho.cloneNode(true));
						}
						const h1 = box.querySelector('h1');
						if (h1 && titulosObras) h1.textContent = `${h1.textContent ?? ''} ${titulosObras}`;
						const prox = box.querySelector('a[data-proxima-obra]');
						if (prox && titulosObras) prox.textContent = `${prox.textContent ?? ''} ${titulosObras}`;
					}
					const amostra = document.createElement('p');
					amostra.textContent = `Página aberta: ${titulosObras} — WhiteRoom`;
					box.append(amostra);
					document.body.append(box);
					void box.offsetHeight;
					box.remove();
				};
				if (pre) void pre.then((pag) => aquecer(pag?.main ?? null));
				else aquecer(null);
			};
			window.setTimeout(executar, 250);
		};
		window.setTimeout(tentar, 400);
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
		const promessa = fetch(url, { headers: { 'X-WR-Prebusca': '1' } })
			.then(async (res) => (res.ok ? extrairDeHtml(await res.text(), 200) : (cachePrebusca.delete(chave), null)))
			.catch(() => (cachePrebusca.delete(chave), null));

		guardarCache(chave, promessa);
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
		delete document.documentElement.dataset.wrPassagem;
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
		const header = document.querySelector<HTMLElement>('header');
		if (header && !document.documentElement.classList.contains('quarto-entrada-header')) {
			header.style.removeProperty('opacity');
			if (header.getAttribute('style') === '') header.removeAttribute('style');
		}
		const noQuarto = ehRotaQuarto(caminhoAtual);
		restaurarVisualQuartoAposCancelamento(noQuarto);
		if (noQuarto) notificarRetomadaQuarto(mainVivo);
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
		const extraida = extrairDeHtml(html, res.status);
		if (res.status === 200 && extraida.main) {
			guardarCache(chave, Promise.resolve(extraida));
		}
		return extraida;
	};

	const carregarDocumento404 = async (pathname: string, signal: AbortSignal): Promise<PaginaExtraida> => {
		try {
			const res = await fetch('/404.html', { signal });
			if (res.ok) {
				const html = await res.text();
				if (signal.aborted) throw new DOMException('Abort', 'AbortError');
				const extraida = extrairDeHtml(html, 404);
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
		cancelarNavegacaoAtiva();

		// Voltar no meio da Passagem retorna à mesma página já montada no DOM
		if (destinoCaminho === caminhoAtual && destino.search === searchAtual) {
			const seqRest = ++navegacaoSeq;
			const travaCancel = ehRotaQuarto(destinoCaminho) ? travaPassagem : null;
			abortAtual = null;
			if (travaCancel) {
				travaPassagem = { ...travaCancel, direcao: 'volta' };
				navegacaoEmCurso = true;
				document.documentElement.dataset.wrPassagem = '1';
				restaurarVisualQuartoAposCancelamento(true);
				await new Promise<void>((r) => window.setTimeout(r, 120));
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
			await new Promise<void>((r) => window.requestAnimationFrame(() => r()));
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
					timerAbortoExterno = window.setTimeout(() => {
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
		document.documentElement.dataset.wrPassagem = '1';
		if (ehRotaQuarto(origemCaminho)) {
			pausarInteracaoQuarto();
		}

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
				travaPassagem = null;
				abortAtual = null;
				window.requestAnimationFrame(() => {
					if (seq === navegacaoSeq) restaurarPaginaAtual(true);
				});
			}
		};

		const cairParaCargaNormal = (): void => {
			delete document.documentElement.dataset.wrPassagem;
			sinalExterno.removeEventListener('abort', abortarLocal);
			navegacaoEmCurso = false;
			travaPassagem = null;
			passagem.cancelar();
			liberarRevelacao();
			if (mainAtual && mainAtual.isConnected) {
				mainAtual.inert = false;
				mainAtual.removeAttribute('aria-busy');
			}
			ignorarProximaInterceptacao = true;
			window.location.assign(destino.href);
		};

		const foiCancelada = (): boolean => controlador.signal.aborted || seq !== navegacaoSeq;

		let pagina: PaginaExtraida;

		try {
			const [carregado] = await Promise.all([
				buscarDocumento(destino, controlador.signal),
				passagem.promessaTroca,
			]);
			pagina = carregado;
		} catch {
			if (foiCancelada()) {
				encerrarAbortado();
				return;
			}
			cairParaCargaNormal();
			return;
		}

		if (foiCancelada()) {
			encerrarAbortado();
			return;
		}

		const statusResposta = pagina.status;
		if (statusResposta === 404) {
			if (!pagina.main) {
				try {
					pagina = await carregarDocumento404(destino.pathname, controlador.signal);
				} catch {
					encerrarAbortado();
					return;
				}
			}
		} else if (!pagina.main) {
			cairParaCargaNormal();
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
			delete document.documentElement.dataset.wrPassagem;
			pausarQuarto();
			document.documentElement.dataset.wrPassagem = '1';
		}

		const novoTitulo = pagina.titulo;
		document.title = novoTitulo;
		if (pagina.lang) document.documentElement.setAttribute('lang', pagina.lang);
		const metaDesc = document.querySelector('meta[name="description"]');
		if (pagina.descricao != null && metaDesc) metaDesc.setAttribute('content', pagina.descricao);

		// 4. Monta a nova página, notifica remontagem do Quarto (Q4) e libera fase 2
		await aguardarRebote();
		if (foiCancelada()) {
			encerrarAbortado();
			return;
		}
		caminhoAtual = destinoCaminho;
		searchAtual = destino.search;
		cicloPagina.montarPaginaAtual(clonado, destino.pathname);
		if (indoParaQuarto) notificarRetomadaQuarto(clonado);

		const msg = statusResposta === 404 ? `Página não encontrada: ${novoTitulo}` : `Página aberta: ${novoTitulo}`;

		const aplicarFocoEAnuncio = (): void => {
			if (seq !== navegacaoSeq || !clonado.isConnected) return;
			if (anuncioEl) anuncioEl.textContent = msg;
			garantirFoco(clonado, destinoCaminho, obraQueSaiu);
		};

		liberarRevelacao();
		if (transicaoSistema) {
			aplicarFocoEAnuncio();
		} else {
			window.requestAnimationFrame(aplicarFocoEAnuncio);
		}
		await passagem.promessaFim;
		await aguardarRebote();
		limparTimerAborto();
		sinalExterno.removeEventListener('abort', abortarLocal);

		if (foiCancelada()) {
			encerrarAbortado();
			return;
		}

		delete document.documentElement.dataset.wrPassagem;
		navegacaoEmCurso = false;
		travaPassagem = null;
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
		if (navegacaoEmCurso || travaPassagem !== null || document.documentElement.dataset.wrPassagem === '1') return;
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

	const entrarNaObra = (id: IdObra): void => navegarPara(urlParaObra(id));
	configurarGanchosQuartoOcioso({ aoEntrar: entrarNaObra, aoEnquadrar: prebuscarObra });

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
	} else if (modoAtivo === 'navigation-api') {
		agendarAquecimentoTipografia();
	}

	if (modoAtivo === 'navigation-api' && navApi) {
		navApi.addEventListener('navigate', (evento) => {
			if (
				rebatendoParaChave !== null &&
				evento.navigationType === 'traverse' &&
				evento.destination.key === rebatendoParaChave
			) {
				concluirRebote();
				if (evento.canIntercept) {
					evento.intercept({
						focusReset: 'manual',
						scroll: 'manual',
						handler: () => promessaExecucaoAtual ?? Promise.resolve(),
					});
				}
				return;
			}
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
			const estadoDestino = evento.destination.getState?.();
			const destIdx = typeof evento.destination.index === 'number' ? evento.destination.index : -1;
			const indiceTrava = (chave: string): number => {
				if (!chave) return -1;
				const lista = navApi.entries?.();
				if (!lista) return -1;
				for (let i = lista.length - 1; i >= 0; i--) {
					if (lista[i].key === chave) return lista[i].index;
				}
				return -1;
			};

			// Ponto único de trava por Passagem: pedidos extras durante a Passagem não descem outro nível
			if (travaPassagem !== null) {
				const idxTrava = indiceTrava(travaPassagem.chave);
				const querDescerAlem =
					(evento.navigationType === 'traverse' && destIdx >= 0 && idxTrava >= 0 && destIdx < idxTrava) ||
					(evento.navigationType === 'push' &&
						caminhoDestino === travaPassagem.caminho &&
						ehRotaQuarto(caminhoDestino));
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
									const res = navApi.traverseTo?.(chaveAlvo) as
										| { finished?: Promise<unknown> }
										| undefined;
									res?.finished?.catch(() => {});
								} catch {
									// ignora
								}
							});
						}
						return;
					}
					if (chaveAlvo && navApi.traverseTo) {
						const alvoUrl = new URL(travaPassagem.url);
						travaPassagem.direcao = 'volta';
						rebatendoParaChave = chaveAlvo;
						if (!promessaRebote) {
							promessaRebote = new Promise<void>((r) => {
								resolverRebote = r;
							});
						}
						evento.intercept({
							focusReset: 'manual',
							scroll: 'manual',
							handler: () => {
								if (eraIda) {
									const p = executarTroca(caminhoAtual, alvoUrl, 'traverse', evento.signal, false);
									promessaExecucaoAtual = p;
									return p;
								}
								return promessaExecucaoAtual ?? Promise.resolve();
							},
						});
						rebaterPara(chaveAlvo);
						return;
					}
				}
			}

			if (!navegacaoEmCurso && caminhoDestino === caminhoAtual && destino.search === searchAtual) {
				if (ehEstadoInternoQuarto(estadoDestino) || ehEstadoInternoQuarto(window.history.state)) {
					return;
				}
				return;
			}

			const origEntry = navApi.currentEntry;
			const origCam = origEntry?.url ? normalizarCaminho(new URL(origEntry.url).pathname) : caminhoAtual;
			const origQuarto = ehRotaQuarto(origCam);
			const destQuarto = ehRotaQuarto(caminhoDestino);

			// Voltar coalescido pelo navegador (ex.: 2x/3x history.back() a 0 ms): não pula nível intermediário no Quarto
			if (
				travaPassagem === null &&
				evento.navigationType === 'traverse' &&
				!origQuarto &&
				origEntry &&
				destIdx >= 0 &&
				destIdx < origEntry.index - 1 &&
				navApi.traverseTo
			) {
				const entries = navApi.entries?.();
				const passoAnt = entries?.[origEntry.index - 1];
				if (passoAnt?.url && passoAnt.key) {
					const uAnt = new URL(passoAnt.url);
					const camAnt = normalizarCaminho(uAnt.pathname);
					if (mesmaOrigem(uAnt) && ehRotaQuarto(camAnt)) {
						travaPassagem = {
							chave: passoAnt.key,
							caminho: camAnt,
							url: uAnt.href,
							direcao: 'volta',
						};
						rebatendoParaChave = passoAnt.key;
						if (!promessaRebote) {
							promessaRebote = new Promise<void>((r) => {
								resolverRebote = r;
							});
						}
						const origemCaminho = caminhoAtual;
						const transicaoSistema = evento.hasUAVisualTransition === true;
						evento.intercept({
							focusReset: 'manual',
							scroll: 'after-transition',
							handler: () => {
								const p = executarTroca(origemCaminho, uAnt, 'traverse', evento.signal, transicaoSistema);
								promessaExecucaoAtual = p;
								return p;
							},
						});
						rebaterPara(passoAnt.key);
						return;
					}
				}
			}

			// Define a trava pela chave da entrada para Passagens que cruzam Quarto <-> Exposição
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
						if (travaPassagem === trava && navApi.currentEntry?.key) {
							trava.chave = navApi.currentEntry.key;
						}
					});
				}
			} else if (origQuarto && !destQuarto && origEntry?.key && origEntry.url) {
				travaPassagem = {
					chave: origEntry.key,
					caminho: origCam,
					url: origEntry.url,
					direcao: 'ida',
				};
			} else if (!navegacaoEmCurso) {
				travaPassagem = null;
			}

			const origemCaminho = caminhoAtual;
			const transicaoSistema = evento.hasUAVisualTransition === true;

			evento.intercept({
				focusReset: 'manual',
				scroll: 'after-transition',
				handler: () => {
					const p = executarTroca(origemCaminho, destino, evento.navigationType, evento.signal, transicaoSistema);
					promessaExecucaoAtual = p;
					return p;
				},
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
		cancelarNavegacaoAtiva();
		concluirRebote();
		travaPassagem = null;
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
			void garantirERetomarQuarto(false, ac.signal).then((ok) => {
				if (ok && !ac.signal.aborted) notificarRetomadaQuarto(obterMainDom());
			});
		} else {
			pausarQuarto();
		}
	});

	window.addEventListener('keydown', (evento) => {
		if (evento.key !== 'Escape' || evento.ctrlKey || evento.metaKey || evento.altKey || evento.shiftKey) return;
		if (evento.defaultPrevented) return;
		const alvo = evento.target as HTMLElement | null;
		if (alvo && (/^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName) || alvo.isContentEditable)) return;
		if (navegacaoEmCurso || travaPassagem !== null || document.documentElement.dataset.wrPassagem === '1') {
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
		obterTelemetria: () => {
			const ciclo = cicloPagina.obterTelemetria();
			return {
				modoAtivo,
				navegacoesIniciadas,
				caminhoAtual,
				paginaMontada: ciclo.paginaMontada,
				recursosAtivos: ciclo.recursosAtivos,
				quartoPrecarregadoOcioso: foiQuartoPrecarregadoOcioso(),
				obrasPrebuscadas: Array.from(obrasPrebuscadas),
				splash: obterEstadoSplashRotas(),
			};
		},
		obterEstatisticasPalco: () => {
			const palco = obterPalcoAtivo();
			if (!palco) return null;
			const info = palco.renderer.info;
			return {
				...palco.obterEstatisticas(),
				geometries: info.memory.geometries,
				textures: info.memory.textures,
				programs: info.programs?.length ?? 0,
			};
		},
	};
}
