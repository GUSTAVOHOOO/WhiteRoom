import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { PalcoP3 } from './palco';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({
	ignoreMobileResize: true,
	autoRefreshEvents: 'visibilitychange,DOMContentLoaded,load',
});

export interface TelemetriaCicloPagina {
	montagens: number;
	limpezas: number;
	recursosAtivos: number;
	scrollTriggersAtivos: number;
	ultimaPaginaLimpa: string | null;
}

export class GerenciadorExposicaoP3 {
	private palco: PalcoP3;
	private desmontarAtual: (() => void) | null = null;
	private montagens = 0;
	private limpezas = 0;
	private recursosAtivos = 0;
	private ultimaPaginaLimpa: string | null = null;

	constructor(palco: PalcoP3) {
		this.palco = palco;
	}

	montarPaginaAtual(mainEl: HTMLElement): void {
		this.limparPaginaAnterior();

		const tipo = mainEl.dataset.p3Pagina ?? 'desconhecida';
		this.montagens += 1;

		const limpezasLocais: Array<() => void> = [];

		// No Quarto, focar os links das Obras aproxima o olhar para a Vitrine
		if (tipo === 'quarto') {
			const linksObra = mainEl.querySelectorAll<HTMLAnchorElement>('a[data-p3-obra]');
			for (const link of linksObra) {
				const slug = link.dataset.p3Obra;
				if (!slug) continue;
				const aoFocar = (): void => {
					this.palco.focarVitrineNoQuarto(slug);
				};
				link.addEventListener('focus', aoFocar);
				link.addEventListener('pointerenter', aoFocar);
				this.recursosAtivos += 1;
				limpezasLocais.push(() => {
					link.removeEventListener('focus', aoFocar);
					link.removeEventListener('pointerenter', aoFocar);
					this.recursosAtivos = Math.max(0, this.recursosAtivos - 1);
				});
			}
		}

		// Em Exposições, monta ScrollTrigger no próximo quadro (evita reflow síncrono na troca do <main>)
		if (tipo === 'exposicao') {
			const barraProgresso = mainEl.querySelector<HTMLElement>('[data-p3-progresso-leitura]');
			let cancelado = false;
			let contextoGsap: gsap.Context | null = null;
			const rafMontagem = window.requestAnimationFrame(() => {
				if (cancelado || !mainEl.isConnected) return;
				contextoGsap = gsap.context(() => {
					ScrollTrigger.create({
						trigger: mainEl,
						start: 'top top',
						end: 'bottom bottom',
						scrub: 0.4,
						onUpdate: (self) => {
							this.palco.definirRolagemExposicao(self.progress);
							if (barraProgresso) {
								barraProgresso.style.transform = `scaleX(${self.progress.toFixed(4)})`;
							}
						},
					});
				}, mainEl);
			});

			this.recursosAtivos += 1;
			limpezasLocais.push(() => {
				cancelado = true;
				window.cancelAnimationFrame(rafMontagem);
				contextoGsap?.revert();
				contextoGsap = null;
				this.palco.definirRolagemExposicao(0);
				this.recursosAtivos = Math.max(0, this.recursosAtivos - 1);
			});

			const controle = mainEl.querySelector<HTMLInputElement>('[data-p3-demo-controle]');
			const saida = mainEl.querySelector<HTMLElement>('[data-p3-demo-valor]');
			if (controle) {
				const aplicar = (): void => {
					const valor = Number(controle.value) / 100;
					this.palco.definirIntensidadeDemo(valor);
					if (saida) {
						saida.textContent = `${controle.value}%`;
					}
				};
				aplicar();
				controle.addEventListener('input', aplicar);
				this.recursosAtivos += 1;
				limpezasLocais.push(() => {
					controle.removeEventListener('input', aplicar);
					this.palco.definirIntensidadeDemo(0.5);
					this.recursosAtivos = Math.max(0, this.recursosAtivos - 1);
				});
			}

			// Temporizador discreto simulando recurso ativo de Demonstração que precisa ser limpo ao sair
			const indicadorVivo = mainEl.querySelector<HTMLElement>('[data-p3-demo-pulso]');
			let contador = 0;
			const idIntervalo = window.setInterval(() => {
				contador += 1;
				if (indicadorVivo) {
					indicadorVivo.textContent = `Ativa (${contador}s)`;
				}
			}, 1000);
			this.recursosAtivos += 1;
			limpezasLocais.push(() => {
				window.clearInterval(idIntervalo);
				this.recursosAtivos = Math.max(0, this.recursosAtivos - 1);
			});
		}

		this.desmontarAtual = () => {
			for (const fn of limpezasLocais) {
				fn();
			}
			this.limpezas += 1;
			this.ultimaPaginaLimpa = tipo;
		};
	}

	limparPaginaAnterior(): void {
		if (!this.desmontarAtual) return;
		const fn = this.desmontarAtual;
		this.desmontarAtual = null;
		fn();
	}

	obterTelemetria(): TelemetriaCicloPagina {
		return {
			montagens: this.montagens,
			limpezas: this.limpezas,
			recursosAtivos: this.recursosAtivos,
			scrollTriggersAtivos: ScrollTrigger.getAll().length,
			ultimaPaginaLimpa: this.ultimaPaginaLimpa,
		};
	}
}
