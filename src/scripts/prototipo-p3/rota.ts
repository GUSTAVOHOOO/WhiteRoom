import type { GerenciadorExposicaoP3 } from './exposicao';
import { ehRotaQuarto, normalizarCaminho, obterObraPorCaminho } from './obras';
import type { ControlePassagem, PalcoP3 } from './palco';
import type { ControladorSplashP3 } from './splash';

export type ModoRotaP3 = 'navigation-api' | 'carga' | 'push';

const CHAVE_MODO_FORCADO = 'wr_p3_modo_rota';

interface NavigateEventP3 extends Event {
	canIntercept: boolean;
	destination: { url: string; index?: number };
	downloadRequest: string | null;
	formData: FormData | null;
	hashChange: boolean;
	hasUAVisualTransition?: boolean;
	navigationType: 'push' | 'replace' | 'reload' | 'traverse';
	signal: AbortSignal;
	intercept(opcoes: {
		handler: () => Promise<void>;
		focusReset?: 'after-transition' | 'manual';
		scroll?: 'after-transition' | 'manual';
	}): void;
}

interface NavigationP3 {
	addEventListener(type: 'navigate', listener: (evento: NavigateEventP3) => void): void;
	removeEventListener(type: 'navigate', listener: (evento: NavigateEventP3) => void): void;
	navigate?(url: string): unknown;
}

interface EstadoHistoricoPush {
	p3Idx: number;
	caminho: string;
}

export interface TelemetriaRoteador {
	modoAtivo: ModoRotaP3;
	navigationApiDisponivel: boolean;
	navegacoesIniciadas: number;
	navegacoesConcluidas: number;
	navegacoesCanceladas: number;
	fallbacksCargaNormal: number;
	respostas404: number;
	ultimaUrl: string;
	ultimoTitulo: string;
	ultimoLang: string;
	ultimoAnuncio: string;
	ultimoFocoTag: string;
	ultimoHasUAVisualTransition: boolean;
	ultimoErro: string | null;
}

function obterNavigationApi(): NavigationP3 | null {
	const w = window as unknown as { navigation?: NavigationP3 };
	if (w.navigation && typeof w.navigation.addEventListener === 'function') {
		return w.navigation;
	}
	return null;
}

export function resolverModoRota(): { modo: ModoRotaP3; navigationApiDisponivel: boolean } {
	const navApi = obterNavigationApi();
	const navigationApiDisponivel = navApi !== null;
	const params = new URLSearchParams(window.location.search);
	const paramRota = params.get('rota');

	if (paramRota === 'carga' || paramRota === 'push') {
		try {
			window.sessionStorage.setItem(CHAVE_MODO_FORCADO, paramRota);
		} catch {
			// Ignora
		}
		return { modo: paramRota, navigationApiDisponivel };
	}

	if (paramRota === 'auto' || paramRota === 'nav') {
		try {
			window.sessionStorage.removeItem(CHAVE_MODO_FORCADO);
		} catch {
			// Ignora
		}
		return {
			modo: navigationApiDisponivel ? 'navigation-api' : 'carga',
			navigationApiDisponivel,
		};
	}

	let modoSalvo: string | null = null;
	try {
		modoSalvo = window.sessionStorage.getItem(CHAVE_MODO_FORCADO);
	} catch {
		modoSalvo = null;
	}

	if (modoSalvo === 'carga' || modoSalvo === 'push') {
		return { modo: modoSalvo, navigationApiDisponivel };
	}

	// Padrão sem Navigation API: 'carga' (link normal com marca em sessionStorage para não repetir splash)
	return {
		modo: navigationApiDisponivel ? 'navigation-api' : 'carga',
		navigationApiDisponivel,
	};
}

export class RoteadorP3 {
	readonly modoAtivo: ModoRotaP3;
	readonly navigationApiDisponivel: boolean;

	private palco: PalcoP3;
	private splash: ControladorSplashP3;
	private exposicao: GerenciadorExposicaoP3;
	private anuncioEl: HTMLElement | null;

	private navegacaoSeq = 0;
	private abortAtual: AbortController | null = null;
	private passagemAtual: ControlePassagem | null = null;
	private ignorarProximaInterceptacao = false;
	private origemObraAnterior: string | null = null;

	private indicePushAtual = 0;
	private contadorPush = 0;
	private posicoesRolagemPush = new Map<number, number>();

	private navegacoesIniciadas = 0;
	private navegacoesConcluidas = 0;
	private navegacoesCanceladas = 0;
	private fallbacksCargaNormal = 0;
	private respostas404 = 0;
	private ultimoAnuncio = '';
	private ultimoFocoTag = '';
	private ultimoHasUAVisualTransition = false;
	private ultimoErro: string | null = null;

	constructor(palco: PalcoP3, splash: ControladorSplashP3, exposicao: GerenciadorExposicaoP3) {
		this.palco = palco;
		this.splash = splash;
		this.exposicao = exposicao;
		this.anuncioEl = document.getElementById('p3-anuncio');

		const resolvido = resolverModoRota();
		this.modoAtivo = resolvido.modo;
		this.navigationApiDisponivel = resolvido.navigationApiDisponivel;

		document.documentElement.dataset.p3ModoRota = this.modoAtivo;
		this.atualizarLinksHeader(window.location.pathname);

		const mainInicial = document.getElementById('p3-conteudo');
		if (mainInicial) {
			this.exposicao.montarPaginaAtual(mainInicial);
		}

		if (this.modoAtivo === 'navigation-api') {
			this.instalarNavigationApi();
		} else if (this.modoAtivo === 'push') {
			this.instalarFallbackPush();
		} else {
			this.instalarFallbackCarga();
		}

		// Ouvinte passivo para registrar hasUAVisualTransition em popstate quando disparado pelo sistema
		window.addEventListener('popstate', (evento: PopStateEvent) => {
			if (evento.hasUAVisualTransition === true) {
				this.ultimoHasUAVisualTransition = true;
			}
		});

		// Tecla Escape volta um nível (da Exposição para o Quarto)
		window.addEventListener('keydown', this.aoPressionarTecla);
	}

	private aoPressionarTecla = (evento: KeyboardEvent): void => {
		if (evento.key !== 'Escape') return;
		const alvo = evento.target as HTMLElement | null;
		if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT')) {
			return;
		}
		if (obterObraPorCaminho(window.location.pathname)) {
			const linkQuarto = document.querySelector<HTMLAnchorElement>('a[data-p3-voltar-quarto]');
			if (linkQuarto) {
				linkQuarto.click();
			} else {
				this.navegarPara('/prototipo-p3/');
			}
		}
	};

	navegarPara(urlDestino: string): void {
		const urlResolvida = new URL(urlDestino, window.location.href);
		if (this.modoAtivo === 'carga') {
			if (ehRotaQuarto(urlResolvida.pathname) && !ehRotaQuarto(window.location.pathname)) {
				this.splash.marcarProximaVoltaSemSplash();
			}
			window.location.assign(urlResolvida.href);
			return;
		}

		const linkExistente = document.querySelector<HTMLAnchorElement>(
			`a[href="${urlResolvida.pathname}"]`
		);
		if (linkExistente) {
			linkExistente.click();
			return;
		}

		if (this.modoAtivo === 'navigation-api') {
			const nav = obterNavigationApi();
			if (nav?.navigate) {
				nav.navigate(urlResolvida.href);
				return;
			}
		}

		if (this.modoAtivo === 'push') {
			this.navegarPushClick(urlResolvida);
			return;
		}

		window.location.assign(urlResolvida.href);
	}

	private pertenceAoPrototipo(url: URL): boolean {
		return url.origin === window.location.origin && url.pathname.startsWith('/prototipo-p3/');
	}

	private instalarNavigationApi(): void {
		const nav = obterNavigationApi();
		if (!nav) return;

		nav.addEventListener('navigate', (evento: NavigateEventP3) => {
			if (this.ignorarProximaInterceptacao) {
				this.ignorarProximaInterceptacao = false;
				return;
			}

			if (!evento.canIntercept || evento.hashChange || evento.downloadRequest || evento.formData) {
				return;
			}

			const destino = new URL(evento.destination.url);
			if (!this.pertenceAoPrototipo(destino)) {
				return;
			}

			// Troca explícita de ?rota= exige carga real para inicializar o modo pedido
			if (destino.searchParams.has('rota') && destino.search !== window.location.search) {
				return;
			}

			// Mesmo caminho + mesma query (só reload ou clique redundante): deixa seguir se for reload
			if (evento.navigationType === 'reload') {
				return;
			}

			const origem = new URL(window.location.href);
			const temTransicaoSistema = evento.hasUAVisualTransition === true;
			if (temTransicaoSistema) {
				this.ultimoHasUAVisualTransition = true;
			}

			evento.intercept({
				focusReset: 'manual',
				scroll: 'after-transition',
				handler: () =>
					this.executarTroca({
						origem,
						destino,
						tipo: evento.navigationType,
						sinalExterno: evento.signal,
						transicaoSistema: temTransicaoSistema,
					}),
			});
		});
	}

	private instalarFallbackCarga(): void {
		// No modo ?rota=carga o navegador faz carga normal, mas marcamos sessionStorage
		// para que voltar ao Quarto nunca repita a splash.
		document.addEventListener('click', (evento: MouseEvent) => {
			const link = this.encontrarLinkElegivel(evento);
			if (!link) return;
			const destino = new URL(link.href);
			if (ehRotaQuarto(destino.pathname) && !ehRotaQuarto(window.location.pathname)) {
				this.splash.marcarProximaVoltaSemSplash();
			}
		});

		window.addEventListener('pagehide', () => {
			if (!ehRotaQuarto(window.location.pathname)) {
				this.splash.marcarProximaVoltaSemSplash();
			}
		});
	}

	private instalarFallbackPush(): void {
		const estadoAtual = window.history.state as EstadoHistoricoPush | null;
		if (estadoAtual && typeof estadoAtual.p3Idx === 'number') {
			this.indicePushAtual = estadoAtual.p3Idx;
			this.contadorPush = Math.max(this.contadorPush, estadoAtual.p3Idx);
		} else {
			this.indicePushAtual = 0;
			this.contadorPush = 0;
			window.history.replaceState(
				{ p3Idx: 0, caminho: window.location.pathname } satisfies EstadoHistoricoPush,
				'',
				window.location.href
			);
		}

		document.addEventListener('click', (evento: MouseEvent) => {
			const link = this.encontrarLinkElegivel(evento);
			if (!link) return;

			const destino = new URL(link.href);
			// Troca explícita de ?rota= exige carga real para inicializar o modo pedido
			if (destino.searchParams.has('rota') && destino.search !== window.location.search) {
				return;
			}
			// Hash na mesma página: deixa o navegador rolar até a âncora
			if (
				destino.pathname === window.location.pathname &&
				destino.search === window.location.search &&
				destino.hash
			) {
				return;
			}

			evento.preventDefault();
			this.navegarPushClick(destino);
		});

		window.addEventListener('popstate', (evento: PopStateEvent) => {
			const destino = new URL(window.location.href);
			if (!this.pertenceAoPrototipo(destino)) return;

			this.posicoesRolagemPush.set(this.indicePushAtual, window.scrollY);
			const estado = evento.state as EstadoHistoricoPush | null;
			const proximoIdx = estado && typeof estado.p3Idx === 'number' ? estado.p3Idx : 0;
			const rolagemSalva = this.posicoesRolagemPush.get(proximoIdx) ?? 0;
			this.indicePushAtual = proximoIdx;

			const origem = new URL(destino.href);
			const transicaoSistema = evento.hasUAVisualTransition === true;
			if (transicaoSistema) {
				this.ultimoHasUAVisualTransition = true;
			}

			void this.executarTroca({
				origem,
				destino,
				tipo: 'traverse',
				transicaoSistema,
				aoConcluirTrocaDom: () => {
					window.scrollTo({ top: rolagemSalva, left: 0, behavior: 'auto' });
				},
			});
		});
	}

	private navegarPushClick(destino: URL): void {
		const origem = new URL(window.location.href);
		this.posicoesRolagemPush.set(this.indicePushAtual, window.scrollY);

		this.contadorPush += 1;
		this.indicePushAtual = this.contadorPush;

		// pushState SÍNCRONO no clique, antes do fetch (evita o bug de Voltar no iOS)
		window.history.pushState(
			{ p3Idx: this.indicePushAtual, caminho: destino.pathname } satisfies EstadoHistoricoPush,
			'',
			destino.href
		);

		void this.executarTroca({
			origem,
			destino,
			tipo: 'push',
			transicaoSistema: false,
			aoConcluirTrocaDom: () => {
				if (destino.hash) {
					const alvoHash = document.getElementById(destino.hash.slice(1));
					if (alvoHash) {
						alvoHash.scrollIntoView({ behavior: 'auto' });
						return;
					}
				}
				window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
			},
		});
	}

	private encontrarLinkElegivel(evento: MouseEvent): HTMLAnchorElement | null {
		if (
			evento.defaultPrevented ||
			evento.button !== 0 ||
			evento.metaKey ||
			evento.ctrlKey ||
			evento.shiftKey ||
			evento.altKey
		) {
			return null;
		}
		const alvo = evento.target as HTMLElement | null;
		const link = alvo?.closest<HTMLAnchorElement>('a[href]');
		if (!link) return null;
		if (link.target && link.target !== '_self') return null;
		if (link.hasAttribute('download')) return null;

		const url = new URL(link.href, window.location.href);
		if (!this.pertenceAoPrototipo(url)) return null;
		return link;
	}

	private async executarTroca(opcoes: {
		origem: URL;
		destino: URL;
		tipo: 'push' | 'replace' | 'reload' | 'traverse';
		sinalExterno?: AbortSignal;
		transicaoSistema: boolean;
		aoConcluirTrocaDom?: () => void;
	}): Promise<void> {
		const { origem, destino, tipo, sinalExterno, transicaoSistema, aoConcluirTrocaDom } = opcoes;

		// Cancela navegação anterior em andamento (cliques rápidos ou Voltar no meio da Passagem)
		if (this.abortAtual) {
			this.navegacoesCanceladas += 1;
			this.abortAtual.abort();
		}
		if (this.passagemAtual) {
			this.passagemAtual.cancelar();
			this.passagemAtual = null;
		}

		const seq = ++this.navegacaoSeq;
		const controlador = new AbortController();
		this.abortAtual = controlador;
		this.navegacoesIniciadas += 1;
		this.ultimoErro = null;

		const aoAbortarExterno = (): void => {
			if (!controlador.signal.aborted) {
				this.navegacoesCanceladas += 1;
				controlador.abort();
				this.passagemAtual?.cancelar();
			}
		};
		if (sinalExterno) {
			if (sinalExterno.aborted) {
				aoAbortarExterno();
				return;
			}
			sinalExterno.addEventListener('abort', aoAbortarExterno, { once: true });
		}

		const obraOrigem = obterObraPorCaminho(origem.pathname);
		if (obraOrigem) {
			this.origemObraAnterior = obraOrigem.slug;
		}

		// Garante que a splash não cubra a troca de rota
		this.splash.encerrarSplash('navegacao');

		const mainAtual = document.getElementById('p3-conteudo');
		if (mainAtual) {
			mainAtual.inert = true;
			mainAtual.setAttribute('aria-busy', 'true');
		}

		window.dispatchEvent(
			new CustomEvent('p3:navegacao-inicio', {
				detail: {
					origem: origem.pathname,
					destino: destino.pathname,
					tipo,
				},
			})
		);

		this.palco.marcarNavegacao(true);

		// Passagem 3D e fetch+parse correm em PARALELO, evitando agrupar parse e reflow no mesmo quadro
		const passagem = this.palco.iniciarPassagem(destino.pathname, {
			transicaoSistema,
		});
		this.passagemAtual = passagem;

		// Limpa a página que está saindo já no início da Passagem (fora do quadro de troca do DOM)
		this.exposicao.limparPaginaAnterior();

		let statusResposta = 200;
		let novoDoc: Document;

		try {
			const promessaDocumento = fetch(destino.href, {
				signal: controlador.signal,
				headers: { 'X-P3-Rota': '1' },
			}).then(async (res) => {
				const status = res.status;
				const texto = await res.text();
				const parser = new DOMParser();
				const doc = parser.parseFromString(texto, 'text/html');
				return { status, doc };
			});

			const [carregado] = await Promise.all([promessaDocumento, passagem.promessaTroca]);
			statusResposta = carregado.status;
			novoDoc = carregado.doc;
		} catch (erro) {
			if (controlador.signal.aborted || seq !== this.navegacaoSeq) {
				if (mainAtual && mainAtual.isConnected) {
					mainAtual.inert = false;
					mainAtual.removeAttribute('aria-busy');
				}
				return;
			}

			// Erro de rede: cai para carga normal do navegador
			this.fallbacksCargaNormal += 1;
			this.ultimoErro = erro instanceof Error ? erro.message : 'erro-de-rede';
			this.palco.marcarNavegacao(false);
			this.ignorarProximaInterceptacao = true;
			window.location.assign(destino.href);
			return;
		} finally {
			sinalExterno?.removeEventListener('abort', aoAbortarExterno);
		}

		if (controlador.signal.aborted || seq !== this.navegacaoSeq) {
			if (mainAtual && mainAtual.isConnected) {
				mainAtual.inert = false;
				mainAtual.removeAttribute('aria-busy');
			}
			return;
		}

		let novoMain = novoDoc.querySelector('main');

		if (statusResposta === 404) {
			this.respostas404 += 1;
			if (!novoMain) {
				novoDoc = await this.carregarDocumento404(destino.pathname, controlador.signal);
				novoMain = novoDoc.querySelector('main');
			}
		} else if (!novoMain) {
			// Destino sem <main>: cai para carga normal
			this.fallbacksCargaNormal += 1;
			this.ultimoErro = 'destino-sem-main';
			this.palco.marcarNavegacao(false);
			this.ignorarProximaInterceptacao = true;
			window.location.assign(destino.href);
			return;
		}

		if (controlador.signal.aborted || seq !== this.navegacaoSeq) {
			return;
		}

		// 1. Garante limpeza antes da troca caso alguma montagem intermediária tenha ocorrido
		this.exposicao.limparPaginaAnterior();

		// 2. Troca somente <main>, <title>, lang e metadados — o <canvas> NUNCA sai do DOM
		const mainDom = document.getElementById('p3-conteudo') ?? document.querySelector('main');
		if (mainDom && novoMain) {
			const clonado = document.importNode(novoMain, true) as HTMLElement;
			clonado.id = 'p3-conteudo';
			clonado.inert = false;
			clonado.removeAttribute('aria-busy');
			mainDom.replaceWith(clonado);
		}

		const novoTitulo = novoDoc.title || 'WhiteRoom — Protótipo P3';
		document.title = novoTitulo;

		const novoLang = novoDoc.documentElement.getAttribute('lang');
		if (novoLang) {
			document.documentElement.setAttribute('lang', novoLang);
		}

		const novaDesc = novoDoc.querySelector('meta[name="description"]')?.getAttribute('content');
		const metaDesc = document.querySelector('meta[name="description"]');
		if (novaDesc && metaDesc) {
			metaDesc.setAttribute('content', novaDesc);
		}

		this.atualizarLinksHeader(destino.pathname);

		const mainNovoNoDom = document.getElementById('p3-conteudo');
		if (mainNovoNoDom) {
			this.exposicao.montarPaginaAtual(mainNovoNoDom);
		}

		aoConcluirTrocaDom?.();

		// 3. Foco acessível (h1 na Exposição/404; link da Obra ao voltar ao Quarto)
		this.gerenciarFoco(destino.pathname, tipo);

		// 4. Anúncio aria-live
		this.anunciarRota(novoTitulo, statusResposta === 404);

		// Aguarda fim suave da Passagem (sem travar se cancelada)
		await passagem.promessaFim;

		if (seq === this.navegacaoSeq) {
			this.palco.marcarNavegacao(false);
			this.navegacoesConcluidas += 1;
			this.passagemAtual = null;

			window.dispatchEvent(
				new CustomEvent('p3:navegacao-fim', {
					detail: {
						origem: origem.pathname,
						destino: destino.pathname,
						tipo,
						status: statusResposta,
						hasUAVisualTransition: transicaoSistema,
					},
				})
			);
		}
	}

	private async carregarDocumento404(caminhoPedido: string, signal: AbortSignal): Promise<Document> {
		const parser = new DOMParser();
		try {
			const res = await fetch('/prototipo-p3/404/', { signal });
			if (res.ok) {
				const texto = await res.text();
				const doc = parser.parseFromString(texto, 'text/html');
				const slotCaminho = doc.querySelector('[data-p3-caminho-404]');
				if (slotCaminho) {
					slotCaminho.textContent = caminhoPedido;
				}
				return doc;
			}
		} catch {
			// Fallback sintético caso /prototipo-p3/404/ não responda
		}

		return parser.parseFromString(
			`<!doctype html><html lang="pt-BR"><head><title>Página não encontrada (404) — WhiteRoom</title><meta name="description" content="Rota inexistente no protótipo P3." /></head><body><main id="p3-conteudo" data-p3-pagina="404" class="mx-auto max-w-3xl px-5 pt-28 pb-24"><section class="rounded-2xl border border-carbono/15 bg-papel/95 p-8 shadow-sm"><p class="text-xs font-semibold tracking-widest uppercase text-ocre">Erro 404</p><h1 tabindex="-1" class="mt-2 text-3xl font-bold text-carbono">Página não encontrada</h1><p class="mt-4 text-carbono/80">O endereço <code>${caminhoPedido}</code> não existe neste protótipo.</p><p class="mt-6"><a href="/prototipo-p3/" class="inline-flex items-center rounded-lg bg-carbono px-4 py-2 text-sm font-medium text-papel">Voltar ao Quarto</a></p></section></main></body></html>`,
			'text/html'
		);
	}

	private atualizarLinksHeader(pathname: string): void {
		const atual = normalizarCaminho(pathname);
		const links = document.querySelectorAll<HTMLAnchorElement>('#p3-header a[href]');
		for (const link of links) {
			const url = new URL(link.href, window.location.origin);
			const igual = normalizarCaminho(url.pathname) === atual;
			if (igual) {
				link.setAttribute('aria-current', 'page');
				link.dataset.ativo = 'true';
			} else {
				link.removeAttribute('aria-current');
				delete link.dataset.ativo;
			}
		}
		const botaoVoltar = document.querySelector<HTMLElement>('[data-p3-voltar-quarto]');
		if (botaoVoltar) {
			botaoVoltar.hidden = ehRotaQuarto(atual);
		}
	}

	private gerenciarFoco(pathname: string, tipo: 'push' | 'replace' | 'reload' | 'traverse'): void {
		const mainEl = document.getElementById('p3-conteudo');
		if (!mainEl) return;

		// Ao voltar ao Quarto vindo de uma Obra, foca o link da Obra de origem
		if (ehRotaQuarto(pathname) && tipo === 'traverse' && this.origemObraAnterior) {
			const linkOrigem = mainEl.querySelector<HTMLAnchorElement>(
				`a[data-p3-obra="${this.origemObraAnterior}"]`
			);
			if (linkOrigem) {
				linkOrigem.focus({ preventScroll: true });
				this.ultimoFocoTag = `${linkOrigem.tagName.toLowerCase()}[data-p3-obra="${this.origemObraAnterior}"]`;
				return;
			}
		}

		const h1 = mainEl.querySelector<HTMLElement>('h1');
		if (h1) {
			if (!h1.hasAttribute('tabindex')) {
				h1.setAttribute('tabindex', '-1');
			}
			h1.focus({ preventScroll: true });
			this.ultimoFocoTag = 'h1';
			return;
		}

		mainEl.setAttribute('tabindex', '-1');
		mainEl.focus({ preventScroll: true });
		this.ultimoFocoTag = 'main';
	}

	private anunciarRota(titulo: string, eh404: boolean): void {
		const mensagem = eh404 ? `Erro 404: ${titulo}` : `Página aberta: ${titulo}`;
		this.ultimoAnuncio = mensagem;
		if (!this.anuncioEl) return;
		this.anuncioEl.textContent = '';
		window.requestAnimationFrame(() => {
			if (this.anuncioEl) {
				this.anuncioEl.textContent = mensagem;
			}
		});
	}

	obterTelemetria(): TelemetriaRoteador {
		return {
			modoAtivo: this.modoAtivo,
			navigationApiDisponivel: this.navigationApiDisponivel,
			navegacoesIniciadas: this.navegacoesIniciadas,
			navegacoesConcluidas: this.navegacoesConcluidas,
			navegacoesCanceladas: this.navegacoesCanceladas,
			fallbacksCargaNormal: this.fallbacksCargaNormal,
			respostas404: this.respostas404,
			ultimaUrl: window.location.pathname,
			ultimoTitulo: document.title,
			ultimoLang: document.documentElement.lang,
			ultimoAnuncio: this.ultimoAnuncio,
			ultimoFocoTag: this.ultimoFocoTag,
			ultimoHasUAVisualTransition: this.ultimoHasUAVisualTransition,
			ultimoErro: this.ultimoErro,
		};
	}
}
