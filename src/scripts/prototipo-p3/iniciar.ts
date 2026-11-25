import { GerenciadorExposicaoP3 } from './exposicao';
import { PalcoP3 } from './palco';
import { RoteadorP3 } from './rota';
import { ControladorSplashP3 } from './splash';
import { ControladorTesteP3 } from './teste';

export interface ApiGlobalP3 {
	palco: PalcoP3;
	roteador: RoteadorP3;
	splash: ControladorSplashP3;
	exposicao: GerenciadorExposicaoP3;
	teste: ControladorTesteP3;
	estadoCompleto: () => {
		palco: ReturnType<PalcoP3['obterTelemetria']>;
		roteador: ReturnType<RoteadorP3['obterTelemetria']>;
		splash: ReturnType<ControladorSplashP3['obterEstado']>;
		exposicao: ReturnType<GerenciadorExposicaoP3['obterTelemetria']>;
	};
}

declare global {
	interface Window {
		__p3?: ApiGlobalP3;
	}
}

export function inicializarPrototipoP3(): void {
	if (window.__p3) return;

	const canvas = document.getElementById('p3-canvas') as HTMLCanvasElement | null;
	if (!canvas) return;

	const splash = new ControladorSplashP3();
	let roteadorRef: RoteadorP3 | null = null;

	const palco = new PalcoP3(canvas, (obra) => {
		roteadorRef?.navegarPara(obra.url);
	});

	const exposicao = new GerenciadorExposicaoP3(palco);
	const roteador = new RoteadorP3(palco, splash, exposicao);
	roteadorRef = roteador;

	splash.iniciarNaCargaInicial(window.location.pathname);

	const teste = new ControladorTesteP3(palco, roteador, splash);

	window.__p3 = {
		palco,
		roteador,
		splash,
		exposicao,
		teste,
		estadoCompleto: () => ({
			palco: palco.obterTelemetria(),
			roteador: roteador.obterTelemetria(),
			splash: splash.obterEstado(),
			exposicao: exposicao.obterTelemetria(),
		}),
	};
}

if (document.readyState === 'loading') {
	document.addEventListener('DOMContentLoaded', () => inicializarPrototipoP3(), { once: true });
} else {
	inicializarPrototipoP3();
}
