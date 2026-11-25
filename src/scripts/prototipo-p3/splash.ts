import { ehRotaQuarto, obterObraPorCaminho } from './obras';

export const CHAVE_VOLTAR_SEM_SPLASH = 'wr_p3_voltar_sem_splash';
export const CHAVE_CONTAGEM_SPLASH = 'wr_p3_splash_execucoes';

export interface EstadoSplash {
	execucoesNaPagina: number;
	execucoesNaSessao: number;
	visivelAgora: boolean;
	barraDiretaAtiva: boolean;
	puladaPorVolta: boolean;
	puladaPorBfcache: boolean;
	ultimoMotivo: string;
}

export class ControladorSplashP3 {
	private overlay: HTMLElement | null;
	private barraDireta: HTMLElement | null;
	private botaoPular: HTMLButtonElement | null;
	private progressoEl: HTMLElement | null;
	private timerSplash: number | null = null;
	private timerBarra: number | null = null;

	private execucoesNaPagina = 0;
	private visivelAgora = false;
	private barraDiretaAtiva = false;
	private puladaPorVolta = false;
	private puladaPorBfcache = false;
	private ultimoMotivo = 'inicial';

	constructor() {
		this.overlay = document.getElementById('p3-splash');
		this.barraDireta = document.getElementById('p3-barra-direta');
		this.botaoPular = document.getElementById('p3-splash-pular') as HTMLButtonElement | null;
		this.progressoEl = document.getElementById('p3-splash-progresso');

		this.botaoPular?.addEventListener('click', () => this.encerrarSplash('pular'));

		window.addEventListener('pageshow', (evento: PageTransitionEvent) => {
			if (evento.persisted) {
				this.puladaPorBfcache = true;
				this.ultimoMotivo = 'bfcache-preservado';
				this.encerrarSplash('bfcache');
			}
		});
	}

	iniciarNaCargaInicial(pathname: string): void {
		const veioDeVolta = this.consumirMarcaVoltaSemSplash();

		if (ehRotaQuarto(pathname)) {
			if (veioDeVolta) {
				this.puladaPorVolta = true;
				this.ultimoMotivo = 'volta-sem-splash';
				this.encerrarSplash('volta');
				return;
			}
			this.executarSplash();
			return;
		}

		// Link direto para Obra (ou outra página interna): sem splash, só barra de carregamento
		this.encerrarSplash('entrada-direta');
		if (obterObraPorCaminho(pathname)) {
			this.mostrarBarraDireta();
		}
	}

	marcarProximaVoltaSemSplash(): void {
		try {
			window.sessionStorage.setItem(CHAVE_VOLTAR_SEM_SPLASH, '1');
		} catch {
			// Ignora se sessionStorage estiver indisponível
		}
	}

	private consumirMarcaVoltaSemSplash(): boolean {
		const root = document.documentElement;
		const jaMarcadaNoHead = root.dataset.p3SplashPuladaPorVolta === '1';
		try {
			const valor = window.sessionStorage.getItem(CHAVE_VOLTAR_SEM_SPLASH);
			if (valor === '1') {
				window.sessionStorage.removeItem(CHAVE_VOLTAR_SEM_SPLASH);
				return true;
			}
		} catch {
			// Ignora
		}
		return jaMarcadaNoHead;
	}

	executarSplash(motivo = 'entrada-quarto'): void {
		if (!this.overlay) return;
		this.ultimoMotivo = motivo;
		this.execucoesNaPagina += 1;
		this.incrementarContagemSessao();
		this.visivelAgora = true;

		document.documentElement.classList.add('p3-splash-visivel');
		this.overlay.hidden = false;
		this.overlay.setAttribute('aria-hidden', 'false');

		const reduzido =
			typeof window.matchMedia === 'function' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const duracaoMs = reduzido ? 220 : 1000;

		if (this.progressoEl) {
			this.progressoEl.style.transition = 'none';
			this.progressoEl.style.transform = 'scaleX(0)';
			void this.progressoEl.offsetWidth;
			this.progressoEl.style.transition = `transform ${duracaoMs}ms linear`;
			this.progressoEl.style.transform = 'scaleX(1)';
		}

		if (this.timerSplash !== null) window.clearTimeout(this.timerSplash);
		this.timerSplash = window.setTimeout(() => {
			this.encerrarSplash('fim-1s');
		}, duracaoMs);
	}

	encerrarSplash(motivo = 'encerrada'): void {
		if (this.timerSplash !== null) {
			window.clearTimeout(this.timerSplash);
			this.timerSplash = null;
		}
		this.visivelAgora = false;
		document.documentElement.classList.remove('p3-splash-visivel');
		if (this.overlay) {
			this.overlay.hidden = true;
			this.overlay.setAttribute('aria-hidden', 'true');
		}
		if (motivo === 'pular') {
			this.ultimoMotivo = 'pulada-usuario';
		}
	}

	mostrarBarraDireta(): void {
		if (!this.barraDireta) return;
		this.barraDiretaAtiva = true;
		this.ultimoMotivo = 'barra-link-direto';
		this.barraDireta.hidden = false;
		const preenchimento = this.barraDireta.querySelector<HTMLElement>('[data-barra-fill]');
		if (preenchimento) {
			preenchimento.style.transition = 'none';
			preenchimento.style.transform = 'scaleX(0.15)';
			void preenchimento.offsetWidth;
			preenchimento.style.transition = 'transform 420ms ease-out';
			preenchimento.style.transform = 'scaleX(1)';
		}
		if (this.timerBarra !== null) window.clearTimeout(this.timerBarra);
		this.timerBarra = window.setTimeout(() => {
			this.barraDiretaAtiva = false;
			if (this.barraDireta) this.barraDireta.hidden = true;
		}, 500);
	}

	private incrementarContagemSessao(): void {
		try {
			const atual = Number(window.sessionStorage.getItem(CHAVE_CONTAGEM_SPLASH) || '0');
			window.sessionStorage.setItem(CHAVE_CONTAGEM_SPLASH, String(atual + 1));
		} catch {
			// Ignora
		}
	}

	obterContagemSessao(): number {
		try {
			return Number(window.sessionStorage.getItem(CHAVE_CONTAGEM_SPLASH) || '0');
		} catch {
			return this.execucoesNaPagina;
		}
	}

	zerarContagemSessao(): void {
		try {
			window.sessionStorage.setItem(CHAVE_CONTAGEM_SPLASH, String(this.execucoesNaPagina));
		} catch {
			// Ignora
		}
	}

	obterEstado(): EstadoSplash {
		return {
			execucoesNaPagina: this.execucoesNaPagina,
			execucoesNaSessao: this.obterContagemSessao(),
			visivelAgora: this.visivelAgora,
			barraDiretaAtiva: this.barraDiretaAtiva,
			puladaPorVolta: this.puladaPorVolta,
			puladaPorBfcache: this.puladaPorBfcache,
			ultimoMotivo: this.ultimoMotivo,
		};
	}
}
