import { OBRAS, ehRotaQuarto, normalizarCaminho } from './obras';
import type { PalcoP3 } from './palco';
import type { RoteadorP3 } from './rota';
import type { ControladorSplashP3 } from './splash';

const CHAVE_ESTADO_ROTEIRO = 'wr_p3_roteiro_estado_v1';

export type StatusPasso = 'pendente' | 'passou' | 'falhou' | 'pulado';

export interface ResultadoPasso {
	id: string;
	titulo: string;
	status: StatusPasso;
	detalhe: string;
}

interface EstadoRoteiroPersistido {
	ativo: boolean;
	modo: 'guiado' | 'automatico';
	passoAtual: number;
	contextoIdInicial: string;
	splashInicialSessao: number;
	scrollQuartoAntes: number;
	cliqueRapidoEtapa: 0 | 1 | 2;
	visibilidadeViuOculta: boolean;
	orientacaoInicial: string;
	passos: ResultadoPasso[];
	automaticoCiclosFeitos: number;
	automaticoTotalCiclos: number;
	concluido: boolean;
	iniciadoEm: string;
}

const PASSOS_BASE: Array<{ id: string; titulo: string }> = [
	{ id: 'quarto', titulo: '1. Abrir o Quarto e conferir o 3D' },
	{ id: 'entrar-obra', titulo: '2. Rolar o Quarto e entrar na TraceFarm' },
	{ id: 'voltar-gesto', titulo: '3. Deslizar da borda esquerda para voltar' },
	{ id: 'cliques-rapidos', titulo: '4. Cliques rápidos em duas Obras' },
	{ id: 'bloquear-tela', titulo: '5. Bloquear a tela e voltar' },
	{ id: 'virar-celular', titulo: '6. Virar o celular e desvirar' },
];

export class ControladorTesteP3 {
	private palco: PalcoP3;
	private roteador: RoteadorP3;
	private splash: ControladorSplashP3;
	private estado: EstadoRoteiroPersistido | null = null;
	private rodandoAutomatico = false;
	private ultimoTextoRelatorio = '';

	private overlayEl: HTMLElement | null;

	constructor(palco: PalcoP3, roteador: RoteadorP3, splash: ControladorSplashP3) {
		this.palco = palco;
		this.roteador = roteador;
		this.splash = splash;
		this.overlayEl = document.getElementById('p3-guia-overlay');

		this.carregarEstado();
		this.registrarOuvintes();
		this.vincularPaginaTeste();
		this.renderizarOverlay();
	}

	private carregarEstado(): void {
		try {
			const bruto = window.sessionStorage.getItem(CHAVE_ESTADO_ROTEIRO);
			if (!bruto) return;
			this.estado = JSON.parse(bruto) as EstadoRoteiroPersistido;
		} catch {
			this.estado = null;
		}
	}

	private salvarEstado(): void {
		try {
			if (!this.estado) {
				window.sessionStorage.removeItem(CHAVE_ESTADO_ROTEIRO);
			} else {
				window.sessionStorage.setItem(CHAVE_ESTADO_ROTEIRO, JSON.stringify(this.estado));
			}
		} catch {
			// Ignora
		}
	}

	private registrarOuvintes(): void {
		window.addEventListener('p3:navegacao-fim', () => {
			this.vincularPaginaTeste();
			this.avaliarProgressoAposNavegacao();
		});

		window.addEventListener('scroll', () => {
			if (!this.estado?.ativo || this.estado.modo !== 'guiado') return;
			if (this.estado.passoAtual === 1 && ehRotaQuarto(window.location.pathname)) {
				if (window.scrollY > this.estado.scrollQuartoAntes) {
					this.estado.scrollQuartoAntes = Math.round(window.scrollY);
					this.salvarEstado();
					this.renderizarOverlay();
				}
			}
		}, { passive: true });

		document.addEventListener('visibilitychange', () => {
			if (!this.estado?.ativo || this.estado.modo !== 'guiado') return;
			if (this.estado.passoAtual !== 4) return;
			if (document.hidden) {
				this.estado.visibilidadeViuOculta = true;
				this.salvarEstado();
			} else if (this.estado.visibilidadeViuOculta) {
				window.setTimeout(() => {
					this.concluirPassoBloqueio();
				}, 250);
			}
		});

		const aoMudarTela = (): void => {
			if (this.estado?.concluido) {
				const raiz = document.querySelector<HTMLElement>('[data-p3-pagina="teste"]');
				if (raiz) this.renderizarResultadoNaPagina(raiz);
			}
			if (!this.estado?.ativo || this.estado.modo !== 'guiado') return;
			if (this.estado.passoAtual !== 5) return;
			const orientacaoAtual = window.innerWidth >= window.innerHeight ? 'paisagem' : 'retrato';
			if (orientacaoAtual !== this.estado.orientacaoInicial) {
				this.concluirPassoRotacao();
			}
		};
		window.addEventListener('resize', aoMudarTela, { passive: true });
		window.addEventListener('orientationchange', aoMudarTela, { passive: true });

		// Caso tenha recarregado a página inteira (ex.: ?rota=carga), avalia no carregamento
		if (this.estado?.ativo) {
			window.setTimeout(() => this.avaliarProgressoAposNavegacao(), 300);
		}
	}

	vincularPaginaTeste(): void {
		const raizTeste = document.querySelector<HTMLElement>('[data-p3-pagina="teste"]');
		if (!raizTeste) return;

		this.preencherResumoAparelho(raizTeste);

		const btnComecar = raizTeste.querySelector<HTMLButtonElement>('[data-p3-iniciar-guiado]');
		const btnAuto = raizTeste.querySelector<HTMLButtonElement>('[data-p3-iniciar-auto]');
		const btnReiniciar = raizTeste.querySelector<HTMLButtonElement>('[data-p3-reiniciar]');

		if (btnComecar && !btnComecar.dataset.vinculado) {
			btnComecar.dataset.vinculado = '1';
			btnComecar.addEventListener('click', () => this.iniciarRoteiroGuiado());
		}

		if (btnAuto && !btnAuto.dataset.vinculado) {
			btnAuto.dataset.vinculado = '1';
			btnAuto.addEventListener('click', () => void this.iniciarModoAutomatico(20));
		}

		if (btnReiniciar && !btnReiniciar.dataset.vinculado) {
			btnReiniciar.dataset.vinculado = '1';
			btnReiniciar.addEventListener('click', () => this.encerrarRoteiro());
		}

		if (this.estado?.concluido) {
			this.renderizarResultadoNaPagina(raizTeste);
		}
	}

	private preencherResumoAparelho(raiz: HTMLElement): void {
		const telPalco = this.palco.obterTelemetria();
		const telRota = this.roteador.obterTelemetria();
		const destino = raiz.querySelector<HTMLElement>('[data-p3-info-aparelho]');
		if (!destino) return;

		const modoTexto =
			telRota.modoAtivo === 'navigation-api'
				? 'Navigation API (nativo)'
				: telRota.modoAtivo === 'push'
					? 'Alternativa pushState'
					: 'Alternativa carga completa';

		destino.textContent = `Motor de rota: ${modoTexto} · Tela: ${window.innerWidth}×${window.innerHeight} (DPR ${telPalco.dprAtual}) · Contexto WebGL: ${telPalco.webglAtivo ? telPalco.contextoId : 'sem WebGL'}`;
	}

	iniciarRoteiroGuiado(): void {
		this.palco.zerarMetricasQuadros();
		this.splash.zerarContagemSessao();
		const telPalco = this.palco.obterTelemetria();
		const estadoSplash = this.splash.obterEstado();

		this.estado = {
			ativo: true,
			modo: 'guiado',
			passoAtual: 0,
			contextoIdInicial: telPalco.contextoId,
			splashInicialSessao: estadoSplash.execucoesNaSessao,
			scrollQuartoAntes: 0,
			cliqueRapidoEtapa: 0,
			visibilidadeViuOculta: false,
			orientacaoInicial: window.innerWidth >= window.innerHeight ? 'paisagem' : 'retrato',
			passos: PASSOS_BASE.map((p) => ({
				id: p.id,
				titulo: p.titulo,
				status: 'pendente',
				detalhe: 'Aguardando...',
			})),
			automaticoCiclosFeitos: 0,
			automaticoTotalCiclos: 0,
			concluido: false,
			iniciadoEm: new Date().toLocaleString('pt-BR'),
		};
		this.salvarEstado();
		this.renderizarOverlay();
	}

	async iniciarModoAutomatico(totalCiclos = 20): Promise<void> {
		if (this.rodandoAutomatico) return;
		this.rodandoAutomatico = true;
		this.palco.zerarMetricasQuadros();
		this.splash.zerarContagemSessao();

		const telInicial = this.palco.obterTelemetria();
		const splashInicial = this.splash.obterEstado().execucoesNaSessao;
		const canvasInicial = this.palco.canvas;

		this.estado = {
			ativo: true,
			modo: 'automatico',
			passoAtual: 0,
			contextoIdInicial: telInicial.contextoId,
			splashInicialSessao: splashInicial,
			scrollQuartoAntes: 0,
			cliqueRapidoEtapa: 0,
			visibilidadeViuOculta: false,
			orientacaoInicial: window.innerWidth >= window.innerHeight ? 'paisagem' : 'retrato',
			passos: [
				{
					id: 'auto-20',
					titulo: `Modo automático (${totalCiclos} idas e voltas)`,
					status: 'pendente',
					detalhe: `0 / ${totalCiclos}`,
				},
			],
			automaticoCiclosFeitos: 0,
			automaticoTotalCiclos: totalCiclos,
			concluido: false,
			iniciadoEm: new Date().toLocaleString('pt-BR'),
		};
		this.salvarEstado();
		this.renderizarOverlay();

		if (this.roteador.modoAtivo === 'carga') {
			this.estado.passos[0] = {
				id: 'auto-20',
				titulo: `Modo automático (${totalCiclos} idas e voltas)`,
				status: 'falhou',
				detalhe: 'Modo ?rota=carga recarrega a página inteira; use o roteiro guiado ou modo padrão/push para 20 ciclos contínuos.',
			};
			this.estado.concluido = true;
			this.rodandoAutomatico = false;
			this.salvarEstado();
			this.renderizarOverlay();
			this.vincularPaginaTeste();
			return;
		}

		// Garante entrada no Quarto
		if (!ehRotaQuarto(window.location.pathname)) {
			await this.navegarEAguardar('/prototipo-p3/');
		}

		let falhou = false;
		let motivoFalha = '';

		for (let i = 0; i < totalCiclos; i += 1) {
			const obra = OBRAS[i % OBRAS.length];
			await this.navegarEAguardar(obra.url);
			const caminhoIda = normalizarCaminho(window.location.pathname);
			if (caminhoIda !== normalizarCaminho(obra.url)) {
				falhou = true;
				motivoFalha = `Ciclo ${i + 1}: URL esperada ${obra.url}, obtida ${caminhoIda}`;
				break;
			}

			await this.voltarEAguardar('/prototipo-p3/');
			const caminhoVolta = normalizarCaminho(window.location.pathname);
			if (caminhoVolta !== '/prototipo-p3/') {
				falhou = true;
				motivoFalha = `Ciclo ${i + 1}: Voltar não retornou ao Quarto (${caminhoVolta})`;
				break;
			}

			this.estado.automaticoCiclosFeitos = i + 1;
			this.estado.passos[0].detalhe = `${i + 1} / ${totalCiclos} concluídos · pior quadro ${this.palco.obterTelemetria().piorQuadroNavegacaoMs} ms`;
			this.salvarEstado();
			this.renderizarOverlay();
		}

		const telFinal = this.palco.obterTelemetria();
		const splashFinal = this.splash.obterEstado().execucoesNaSessao;
		const mesmoContexto =
			telFinal.contextoId === telInicial.contextoId &&
			telFinal.perdasContexto === 0 &&
			this.palco.canvas === canvasInicial &&
			telFinal.canvasConectado;
		const splashRepetiu = splashFinal > splashInicial;
		const quadrosOk = telFinal.quadrosNavegacaoAcima100ms === 0;

		const aprovado = !falhou && mesmoContexto && !splashRepetiu && quadrosOk;
		const detalhes: string[] = [
			`${this.estado.automaticoCiclosFeitos}/${totalCiclos} ciclos`,
			mesmoContexto ? `contexto vivo (${telFinal.contextoId})` : 'contexto perdido ou recriado',
			`pior quadro na navegação: ${telFinal.piorQuadroNavegacaoMs} ms (>100 ms: ${telFinal.quadrosNavegacaoAcima100ms})`,
			splashRepetiu ? 'splash repetiu na volta' : 'splash não repetiu',
		];
		if (motivoFalha) detalhes.unshift(motivoFalha);

		this.estado.passos = [
			{
				id: 'auto-20',
				titulo: `${totalCiclos} idas e voltas automáticas`,
				status: aprovado ? 'passou' : 'falhou',
				detalhe: detalhes.join(' · '),
			},
		];
		this.estado.concluido = true;
		this.rodandoAutomatico = false;
		this.salvarEstado();

		await this.navegarEAguardar('/prototipo-p3/teste/');
		this.renderizarOverlay();
		this.vincularPaginaTeste();
	}

	private navegarEAguardar(url: string): Promise<void> {
		return new Promise((resolve) => {
			let resolvido = false;
			const finalizar = (): void => {
				if (resolvido) return;
				resolvido = true;
				window.removeEventListener('p3:navegacao-fim', aoFim);
				window.setTimeout(resolve, 60);
			};
			const aoFim = (): void => finalizar();
			window.addEventListener('p3:navegacao-fim', aoFim);
			this.roteador.navegarPara(url);
			window.setTimeout(finalizar, 3500);
		});
	}

	private voltarEAguardar(caminhoEsperado: string): Promise<void> {
		return new Promise((resolve) => {
			let resolvido = false;
			const finalizar = (): void => {
				if (resolvido) return;
				resolvido = true;
				window.removeEventListener('p3:navegacao-fim', aoFim);
				window.setTimeout(resolve, 60);
			};
			const aoFim = (): void => {
				if (normalizarCaminho(window.location.pathname) === normalizarCaminho(caminhoEsperado)) {
					finalizar();
				}
			};
			window.addEventListener('p3:navegacao-fim', aoFim);
			window.history.back();
			window.setTimeout(finalizar, 3500);
		});
	}

	private avaliarProgressoAposNavegacao(): void {
		if (!this.estado?.ativo || this.estado.modo !== 'guiado' || this.estado.concluido) return;

		const caminho = normalizarCaminho(window.location.pathname);
		const telPalco = this.palco.obterTelemetria();
		const telRota = this.roteador.obterTelemetria();
		const splashEst = this.splash.obterEstado();
		const mesmoContexto =
			telPalco.contextoId === this.estado.contextoIdInicial && telPalco.perdasContexto === 0;

		if (this.estado.passoAtual === 0 && caminho === '/prototipo-p3/') {
			const ok = telPalco.webglAtivo && telPalco.canvasConectado;
			this.estado.passos[0] = {
				id: 'quarto',
				titulo: PASSOS_BASE[0].titulo,
				status: ok ? 'passou' : 'falhou',
				detalhe: ok
					? `Quarto aberto com 3D vivo (${telPalco.contextoId}).`
					: 'Canvas WebGL indisponível no Quarto.',
			};
			this.estado.contextoIdInicial = telPalco.contextoId;
			this.estado.splashInicialSessao = splashEst.execucoesNaSessao;
			this.estado.passoAtual = 1;
			this.salvarEstado();
			this.renderizarOverlay();
			return;
		}

		if (this.estado.passoAtual === 1 && caminho === '/prototipo-p3/obras/tracefarm/') {
			const focoOk = document.activeElement?.tagName.toLowerCase() === 'h1' || telRota.ultimoFocoTag === 'h1';
			const quadrosOk = telPalco.quadrosNavegacaoAcima100ms === 0;
			const ok = mesmoContexto && focoOk && quadrosOk;
			this.estado.passos[1] = {
				id: 'entrar-obra',
				titulo: PASSOS_BASE[1].titulo,
				status: ok ? 'passou' : 'falhou',
				detalhe: [
					mesmoContexto ? 'mesmo contexto 3D' : `contexto mudou (${this.estado.contextoIdInicial} → ${telPalco.contextoId})`,
					focoOk ? 'foco no título (h1)' : `foco em ${telRota.ultimoFocoTag || 'outro'}`,
					`pior quadro ${telPalco.piorQuadroNavegacaoMs} ms`,
					`rolagem anterior ${this.estado.scrollQuartoAntes} px`,
				].join(' · '),
			};
			this.estado.passoAtual = 2;
			this.salvarEstado();
			this.renderizarOverlay();
			return;
		}

		if (this.estado.passoAtual === 2 && caminho === '/prototipo-p3/') {
			const splashRepetiu = splashEst.execucoesNaSessao > this.estado.splashInicialSessao;
			const rolagemRestaurada =
				this.estado.scrollQuartoAntes < 40 || Math.abs(window.scrollY - this.estado.scrollQuartoAntes) <= 120;
			const ok =
				(this.roteador.modoAtivo === 'carga' || mesmoContexto) &&
				!splashRepetiu &&
				telPalco.quadrosNavegacaoAcima100ms === 0;
			this.estado.passos[2] = {
				id: 'voltar-gesto',
				titulo: PASSOS_BASE[2].titulo,
				status: ok ? 'passou' : 'falhou',
				detalhe: [
					'ficou no site',
					mesmoContexto ? 'contexto mantido' : 'contexto recarregado',
					splashRepetiu ? 'FALHA: splash repetiu' : 'sem repetir splash',
					rolagemRestaurada
						? `rolagem restaurada (${Math.round(window.scrollY)} px)`
						: `rolagem diferente (${Math.round(window.scrollY)} vs ${this.estado.scrollQuartoAntes} px)`,
					telRota.ultimoHasUAVisualTransition ? 'gesto nativo detectado' : 'voltar comum',
				].join(' · '),
			};
			this.estado.passoAtual = 3;
			this.salvarEstado();
			this.renderizarOverlay();
			return;
		}

		if (this.estado.passoAtual === 3 && caminho === '/prototipo-p3/obras/setac2/') {
			const ok = this.roteador.modoAtivo === 'carga' || mesmoContexto;
			this.estado.passos[3] = {
				id: 'cliques-rapidos',
				titulo: PASSOS_BASE[3].titulo,
				status: ok ? 'passou' : 'falhou',
				detalhe: ok
					? `Terminou em SETAC² com contexto vivo (${telPalco.contextoId}).`
					: 'Contexto mudou após cliques rápidos.',
			};
			this.estado.passoAtual = 4;
			this.estado.visibilidadeViuOculta = false;
			this.salvarEstado();
			this.renderizarOverlay();
		}
	}

	private concluirPassoBloqueio(): void {
		if (!this.estado || this.estado.passoAtual !== 4) return;
		const telPalco = this.palco.obterTelemetria();
		const ok = telPalco.webglAtivo && telPalco.canvasConectado;
		this.estado.passos[4] = {
			id: 'bloquear-tela',
			titulo: PASSOS_BASE[4].titulo,
			status: ok ? 'passou' : 'falhou',
			detalhe: ok
				? `Voltou da tela bloqueada com 3D ativo (perdas: ${telPalco.perdasContexto}, restaurações: ${telPalco.restauracoesContexto}).`
				: 'Canvas 3D não respondeu ao desbloquear a tela.',
		};
		this.estado.passoAtual = 5;
		this.estado.orientacaoInicial = window.innerWidth >= window.innerHeight ? 'paisagem' : 'retrato';
		this.salvarEstado();
		this.renderizarOverlay();
	}

	private concluirPassoRotacao(): void {
		if (!this.estado || this.estado.passoAtual !== 5) return;
		const telPalco = this.palco.obterTelemetria();
		const ok = telPalco.webglAtivo && telPalco.canvasConectado && telPalco.perdasContexto === 0;
		this.estado.passos[5] = {
			id: 'virar-celular',
			titulo: PASSOS_BASE[5].titulo,
			status: ok ? 'passou' : 'falhou',
			detalhe: ok
				? `Tela ajustada (${window.innerWidth}×${window.innerHeight}) sem perder contexto.`
				: 'Contexto perdeu estado ao girar a tela.',
		};
		this.finalizarRoteiro();
	}

	private pularPassoAtual(motivo: string): void {
		if (!this.estado || this.estado.concluido) return;
		const idx = this.estado.passoAtual;
		const base = PASSOS_BASE[idx];
		if (!base) return;
		this.estado.passos[idx] = {
			id: base.id,
			titulo: base.titulo,
			status: 'pulado',
			detalhe: motivo,
		};
		if (idx + 1 >= PASSOS_BASE.length) {
			this.finalizarRoteiro();
		} else {
			this.estado.passoAtual = idx + 1;
			this.estado.orientacaoInicial = window.innerWidth >= window.innerHeight ? 'paisagem' : 'retrato';
			this.salvarEstado();
			this.renderizarOverlay();
		}
	}

	private finalizarRoteiro(): void {
		if (!this.estado) return;
		this.estado.concluido = true;
		this.salvarEstado();
		this.renderizarOverlay();
		if (normalizarCaminho(window.location.pathname) !== '/prototipo-p3/teste/') {
			this.roteador.navegarPara('/prototipo-p3/teste/');
		} else {
			this.vincularPaginaTeste();
		}
	}

	private encerrarRoteiro(): void {
		this.estado = null;
		this.salvarEstado();
		this.renderizarOverlay();
		const painel = document.querySelector<HTMLElement>('[data-p3-resultado-box]');
		if (painel) painel.hidden = true;
	}

	private instrucaoPassoAtual(): { titulo: string; texto: string; acoesHtml: string } {
		if (!this.estado) return { titulo: '', texto: '', acoesHtml: '' };

		if (this.estado.modo === 'automatico') {
			return {
				titulo: `Modo automático: ${this.estado.automaticoCiclosFeitos} / ${this.estado.automaticoTotalCiclos}`,
				texto: 'Aguarde enquanto o teste vai e volta entre o Quarto e as Obras sozinho.',
				acoesHtml: '',
			};
		}

		switch (this.estado.passoAtual) {
			case 0:
				return {
					titulo: 'Passo 1 de 6 — Ir para o Quarto',
					texto: 'Toque no botão abaixo para abrir o Quarto e iniciar a medição do 3D.',
					acoesHtml: `<a href="/prototipo-p3/" class="inline-flex w-full items-center justify-center rounded-xl bg-carbono px-5 py-3.5 text-base font-semibold text-papel">Ir para o Quarto</a>`,
				};
			case 1:
				return {
					titulo: 'Passo 2 de 6 — Rolar e entrar na TraceFarm',
					texto:
						this.estado.scrollQuartoAntes >= 80
							? `Ótimo (rolou ${this.estado.scrollQuartoAntes} px)! Agora toque na Obra TraceFarm.`
							: 'Role a página um pouco para baixo e depois toque na Obra TraceFarm.',
					acoesHtml: `<a href="/prototipo-p3/obras/tracefarm/" class="inline-flex w-full items-center justify-center rounded-xl bg-ocre px-5 py-3.5 text-base font-semibold text-carbono">Abrir Obra TraceFarm</a>`,
				};
			case 2:
				return {
					titulo: 'Passo 3 de 6 — Voltar pelo gesto',
					texto: 'Agora deslize da borda esquerda para voltar (ou toque no botão Voltar do celular).',
					acoesHtml: `<button type="button" data-p3-acao="voltar-js" class="inline-flex w-full items-center justify-center rounded-xl border border-carbono/20 bg-papel px-4 py-2.5 text-sm font-medium text-carbono">Ou usar Voltar do navegador</button>`,
				};
			case 3:
				return {
					titulo: 'Passo 4 de 6 — Cliques rápidos',
					texto: 'Toque em PDE e, logo em seguida (sem esperar), toque em SETAC².',
					acoesHtml: `<div class="grid grid-cols-2 gap-2.5"><a href="/prototipo-p3/obras/pde/" class="inline-flex items-center justify-center rounded-xl bg-carbono px-3 py-3 text-base font-semibold text-papel">1º PDE</a><a href="/prototipo-p3/obras/setac2/" class="inline-flex items-center justify-center rounded-xl bg-ocre px-3 py-3 text-base font-semibold text-carbono">2º SETAC²</a></div>`,
				};
			case 4:
				return {
					titulo: 'Passo 5 de 6 — Bloquear a tela e voltar',
					texto: 'Bloqueie a tela do celular, conte até 3 e desbloqueie para voltar a esta página.',
					acoesHtml: `<button type="button" data-p3-acao="pular" class="inline-flex w-full items-center justify-center rounded-xl border border-carbono/20 bg-papel px-4 py-2.5 text-sm font-medium text-carbono/80">Pular este passo (ex.: computador)</button>`,
				};
			case 5:
			default:
				return {
					titulo: 'Passo 6 de 6 — Virar o celular',
					texto: 'Vire o celular de lado (paisagem) para testar o redimensionamento do 3D.',
					acoesHtml: `<button type="button" data-p3-acao="pular" class="inline-flex w-full items-center justify-center rounded-xl border border-carbono/20 bg-papel px-4 py-2.5 text-sm font-medium text-carbono/80">Pular (rotação travada / computador)</button>`,
				};
		}
	}

	private renderizarOverlay(): void {
		if (!this.overlayEl) return;

		if (!this.estado?.ativo || this.estado.concluido) {
			this.overlayEl.hidden = true;
			this.overlayEl.innerHTML = '';
			return;
		}

		const info = this.instrucaoPassoAtual();
		const telPalco = this.palco.obterTelemetria();
		this.overlayEl.hidden = false;
		this.overlayEl.innerHTML = `
			<div class="mx-auto max-w-lg rounded-2xl border-2 border-carbono bg-papel p-4 shadow-xl">
				<div class="flex items-start justify-between gap-3">
					<p class="text-xs font-bold tracking-wider uppercase text-ocre">${info.titulo}</p>
					<button type="button" data-p3-acao="cancelar" class="rounded-md px-2 py-0.5 text-xs font-medium text-carbono/70 hover:bg-parede">Fechar</button>
				</div>
				<p class="mt-1.5 text-lg font-bold leading-snug text-carbono">${info.texto}</p>
				<p class="mt-2 text-xs text-carbono/70">3D: ${telPalco.contextoId} · Pior quadro: ${telPalco.piorQuadroNavegacaoMs} ms · >100 ms: ${telPalco.quadrosNavegacaoAcima100ms}</p>
				${info.acoesHtml ? `<div class="mt-3">${info.acoesHtml}</div>` : ''}
			</div>
		`;

		this.overlayEl.querySelector('[data-p3-acao="cancelar"]')?.addEventListener('click', () => {
			this.encerrarRoteiro();
		});
		this.overlayEl.querySelector('[data-p3-acao="voltar-js"]')?.addEventListener('click', () => {
			window.history.back();
		});
		this.overlayEl.querySelector('[data-p3-acao="pular"]')?.addEventListener('click', () => {
			this.pularPassoAtual('Pulado pelo avaliador');
		});
	}

	private renderizarResultadoNaPagina(raiz: HTMLElement): void {
		if (!this.estado?.concluido) return;
		const box = raiz.querySelector<HTMLElement>('[data-p3-resultado-box]');
		if (!box) return;
		box.hidden = false;

		const aprovados = this.estado.passos.filter((p) => p.status === 'passou').length;
		const falhos = this.estado.passos.filter((p) => p.status === 'falhou').length;
		const pulados = this.estado.passos.filter((p) => p.status === 'pulado').length;
		const geralAprovado = falhos === 0 && aprovados > 0;

		const telPalco = this.palco.obterTelemetria();
		const telRota = this.roteador.obterTelemetria();
		const splashEst = this.splash.obterEstado();

		const listaEl = box.querySelector<HTMLElement>('[data-p3-lista-passos]');
		if (listaEl) {
			listaEl.innerHTML = this.estado.passos
				.map((p) => {
					const badge =
						p.status === 'passou'
							? '<span class="rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-bold text-white">PASSOU</span>'
							: p.status === 'falhou'
								? '<span class="rounded-full bg-red-700 px-2.5 py-0.5 text-xs font-bold text-white">FALHOU</span>'
								: '<span class="rounded-full bg-neutral-500 px-2.5 py-0.5 text-xs font-bold text-white">PULADO</span>';
					return `<li class="rounded-xl border border-carbono/15 bg-white p-3.5">
						<div class="flex items-center justify-between gap-2">
							<strong class="text-sm font-semibold text-carbono">${p.titulo}</strong>
							${badge}
						</div>
						<p class="mt-1 text-xs text-carbono/75">${p.detalhe}</p>
					</li>`;
				})
				.join('');
		}

		// Desenha a imagem simples verde/vermelho no canvas 2D para o dono mandar print
		const cartaoCanvas = box.querySelector<HTMLCanvasElement>('#p3-cartao-resultado');
		if (cartaoCanvas) {
			this.desenharCartaoResultado(cartaoCanvas, {
				aprovado: geralAprovado,
				aprovados,
				falhos,
				pulados,
				modo: telRota.modoAtivo,
				contextoId: telPalco.contextoId,
				piorQuadroMs: telPalco.piorQuadroNavegacaoMs,
				quadrosAcima100: telPalco.quadrosNavegacaoAcima100ms,
				splashRepetiu: splashEst.execucoesNaSessao > this.estado.splashInicialSessao,
				perdas: telPalco.perdasContexto,
			});
		}

		const textoRelatorio = this.gerarTextoRelatorio(geralAprovado);
		this.ultimoTextoRelatorio = textoRelatorio;
		const preEl = box.querySelector<HTMLElement>('[data-p3-texto-relatorio]');
		if (preEl) preEl.textContent = textoRelatorio;

		const btnCopiar = box.querySelector<HTMLButtonElement>('[data-p3-copiar]');
		const avisoCopiar = box.querySelector<HTMLElement>('[data-p3-aviso-copiar]');
		if (btnCopiar && !btnCopiar.dataset.vinculado) {
			btnCopiar.dataset.vinculado = '1';
			btnCopiar.addEventListener('click', async () => {
				const ok = await this.copiarTexto(this.ultimoTextoRelatorio);
				if (avisoCopiar) {
					avisoCopiar.textContent = ok
						? 'Resultado copiado! Pode colar na mensagem.'
						: 'Não foi possível copiar automaticamente — selecione o texto acima.';
				}
			});
		}
	}

	private desenharCartaoResultado(
		canvas: HTMLCanvasElement,
		dados: {
			aprovado: boolean;
			aprovados: number;
			falhos: number;
			pulados: number;
			modo: string;
			contextoId: string;
			piorQuadroMs: number;
			quadrosAcima100: number;
			splashRepetiu: boolean;
			perdas: number;
		}
	): void {
		const largura = 720;
		const altura = 420;
		canvas.width = largura;
		canvas.height = altura;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		ctx.fillStyle = dados.aprovado ? '#0f5132' : '#842029';
		ctx.fillRect(0, 0, largura, altura);

		ctx.fillStyle = 'rgba(255,255,255,0.12)';
		ctx.fillRect(28, 28, largura - 56, altura - 56);

		ctx.fillStyle = '#ffffff';
		ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
		ctx.fillText(dados.aprovado ? 'APROVADO' : 'FALHOU', 52, 102);

		ctx.font = '600 22px system-ui, -apple-system, sans-serif';
		ctx.fillStyle = 'rgba(255,255,255,0.92)';
		ctx.fillText('WhiteRoom · Protótipo P3 (3D vivo entre rotas)', 52, 142);

		ctx.font = '500 20px system-ui, -apple-system, sans-serif';
		const linhas = [
			`Passos: ${dados.aprovados} OK · ${dados.falhos} falha(s) · ${dados.pulados} pulado(s)`,
			`Motor de rota: ${dados.modo}`,
			`Contexto WebGL: ${dados.contextoId} (perdas: ${dados.perdas})`,
			`Pior quadro na troca: ${dados.piorQuadroMs} ms (>100 ms: ${dados.quadrosAcima100})`,
			`Splash repetiu na volta: ${dados.splashRepetiu ? 'SIM (erro)' : 'NÃO (ok)'}`,
			`Tela: ${window.innerWidth}×${window.innerHeight} · ${new Date().toLocaleString('pt-BR')}`,
		];

		let y = 196;
		for (const linha of linhas) {
			ctx.fillText(linha, 52, y);
			y += 32;
		}
	}

	private gerarTextoRelatorio(aprovado: boolean): string {
		if (!this.estado) return '';
		const telPalco = this.palco.obterTelemetria();
		const telRota = this.roteador.obterTelemetria();
		const splashEst = this.splash.obterEstado();

		const linhas = [
			`WhiteRoom — Resultado do Teste P3 (${aprovado ? 'APROVADO' : 'FALHOU'})`,
			`Data: ${new Date().toLocaleString('pt-BR')}`,
			`Navegador: ${navigator.userAgent}`,
			`Tela: ${window.innerWidth}x${window.innerHeight} (DPR ${telPalco.dprAtual})`,
			`Motor de rota: ${telRota.modoAtivo} (Navigation API: ${telRota.navigationApiDisponivel ? 'sim' : 'não'})`,
			`Contexto WebGL inicial: ${this.estado.contextoIdInicial} | atual: ${telPalco.contextoId}`,
			`Perdas de contexto: ${telPalco.perdasContexto} | Restaurações: ${telPalco.restauracoesContexto}`,
			`Pior quadro na navegação: ${telPalco.piorQuadroNavegacaoMs} ms | Quadros >100 ms: ${telPalco.quadrosNavegacaoAcima100ms}`,
			`Splash executada na sessão: ${splashEst.execucoesNaSessao} (início: ${this.estado.splashInicialSessao})`,
			`Eventos: pagehide=${telPalco.eventosPagehide}, pageshow=${telPalco.eventosPageshow} (persisted=${telPalco.ultimoPageshowPersisted}), oculta=${telPalco.eventosVisibilidadeOculta}, rotação=${telPalco.eventosRotacao}, hasUAVisualTransition=${telRota.ultimoHasUAVisualTransition}`,
			'',
			'Passos:',
			...this.estado.passos.map((p) => `- [${p.status.toUpperCase()}] ${p.titulo}: ${p.detalhe}`),
		];
		return linhas.join('\n');
	}

	private async copiarTexto(texto: string): Promise<boolean> {
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(texto);
				return true;
			}
		} catch {
			// Tenta fallback textarea
		}
		try {
			const area = document.createElement('textarea');
			area.value = texto;
			area.style.position = 'fixed';
			area.style.opacity = '0';
			document.body.appendChild(area);
			area.select();
			const ok = document.execCommand('copy');
			area.remove();
			return ok;
		} catch {
			return false;
		}
	}
}
