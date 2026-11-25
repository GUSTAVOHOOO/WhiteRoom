import { criarCenaP4, type CenaP4, type InspecaoCenaP4 } from './cena';
import {
	lerConfigUrlP4,
	type ConfigCenaP4,
	type ModoAnimacaoP4,
	type ModoCameraP4,
	type ModoSombraP4,
} from './parametros';

declare global {
	interface Window {
		__wrP4Cena?: {
			aplicarConfig: (parcial: Partial<ConfigCenaP4>) => InspecaoCenaP4;
			obterInspecao: () => InspecaoCenaP4;
			testarDeterminismo: (tris?: number, chamadas?: number) => ReturnType<CenaP4['testarDeterminismo']>;
			avancarTempo: (tempoS: number) => InspecaoCenaP4;
		};
	}
}

export function iniciarCenaInterativaP4(): void {
	const canvas = document.querySelector<HTMLCanvasElement>('[data-p4-canvas]');
	if (!canvas) return;

	const cfgUrl = lerConfigUrlP4();
	const painel = document.querySelector<HTMLElement>('[data-p4-painel]');
	const btnToggle = document.querySelector<HTMLButtonElement>('[data-p4-toggle-painel]');
	const hudResumo = document.querySelector<HTMLElement>('[data-p4-hud]');

	if (cfgUrl.semUi) {
		painel?.classList.add('hidden');
		btnToggle?.classList.add('hidden');
		hudResumo?.classList.add('hidden');
	}

	const cena = criarCenaP4(canvas, cfgUrl);

	const elMundos = document.querySelector<HTMLSelectElement>('[data-ctl="mundos"]');
	const elTris = document.querySelector<HTMLSelectElement>('[data-ctl="tris"]');
	const elChamadas = document.querySelector<HTMLSelectElement>('[data-ctl="chamadas"]');
	const elVidro = document.querySelector<HTMLSelectElement>('[data-ctl="vidro"]');
	const elSombra = document.querySelector<HTMLSelectElement>('[data-ctl="sombra"]');
	const elDpr = document.querySelector<HTMLSelectElement>('[data-ctl="dpr"]');
	const elCamera = document.querySelector<HTMLSelectElement>('[data-ctl="camera"]');
	const elAnimacao = document.querySelector<HTMLSelectElement>('[data-ctl="animacao"]');
	const elTelemetria = document.querySelector<HTMLElement>('[data-p4-telemetria]');

	const atualizarUi = (ins: InspecaoCenaP4): void => {
		if (elMundos) elMundos.value = ins.config.comMundos ? '1' : '0';
		if (elTris) elTris.value = String(ins.config.trisPorMundo);
		if (elChamadas) elChamadas.value = String(ins.config.chamadasPorMundo);
		if (elVidro) elVidro.value = ins.config.vidro ? '1' : '0';
		if (elSombra) elSombra.value = ins.config.sombra;
		if (elDpr) elDpr.value = ins.config.dpr === 0 ? '0' : String(ins.config.dpr);
		if (elCamera) elCamera.value = ins.config.camera;
		if (elAnimacao) elAnimacao.value = ins.config.animacao;

		if (elTelemetria) {
			const fmtInt = (n: number): string => n.toLocaleString('pt-BR');
			const sombraDesc =
				ins.sombraReal.modoAplicado === 'sem-sombra'
					? 'desligada'
					: `${ins.sombraReal.mapWidth}px · ${ins.sombraReal.usarMomentosUniforme > 0.5 ? '4-MSM' : 'sem momentos'}`;
			elTelemetria.textContent = [
				`Triângulos: ${fmtInt(ins.desenhado.tris)} desenhados / ${fmtInt(ins.declarado.trisTotal)} declarados (erro ${ins.erroTrisPct}%)`,
				`Chamadas: ${ins.desenhado.chamadas} desenhadas / ${ins.declarado.chamadasTotal} declaradas (erro ${ins.erroChamadasPct}%)`,
				`Sombra: ${sombraDesc} · DPR ${ins.dprReal} (${ins.canvasLarguraPx}×${ins.canvasAlturaPx} px)`,
				`GPU: ${ins.gpu.renderer}`,
			].join('\n');
		}
	};

	const aplicarEAtualizar = (parcial: Partial<ConfigCenaP4>): InspecaoCenaP4 => {
		const ins = cena.aplicarConfig(parcial);
		atualizarUi(ins);
		return ins;
	};

	elMundos?.addEventListener('change', () => aplicarEAtualizar({ comMundos: elMundos.value === '1' }));
	elTris?.addEventListener('change', () => aplicarEAtualizar({ trisPorMundo: Number(elTris.value) }));
	elChamadas?.addEventListener('change', () =>
		aplicarEAtualizar({ chamadasPorMundo: Number(elChamadas.value) }),
	);
	elVidro?.addEventListener('change', () => aplicarEAtualizar({ vidro: elVidro.value === '1' }));
	elSombra?.addEventListener('change', () =>
		aplicarEAtualizar({ sombra: elSombra.value as ModoSombraP4 }),
	);
	elDpr?.addEventListener('change', () => aplicarEAtualizar({ dpr: Number(elDpr.value) }));
	elCamera?.addEventListener('change', () =>
		aplicarEAtualizar({ camera: elCamera.value as ModoCameraP4 }),
	);
	elAnimacao?.addEventListener('change', () =>
		aplicarEAtualizar({ animacao: elAnimacao.value as ModoAnimacaoP4 }),
	);

	btnToggle?.addEventListener('click', () => {
		if (!painel) return;
		const oculto = painel.classList.toggle('hidden');
		btnToggle.textContent = oculto ? 'Controles' : 'Ocultar controles';
	});

	// Loop rAF somente quando câmera ou Mini-mundo estão em movimento
	let rafId = 0;
	const tick = (agoraMs: number): void => {
		rafId = window.requestAnimationFrame(tick);
		const cfg = cena.obterConfig();
		if (cfg.camera === 'aproximacao' || cfg.animacao === 'um-ativo') {
			cena.atualizarAnimacao(agoraMs * 0.001);
			cena.desenharUmQuadro();
		}
	};
	rafId = window.requestAnimationFrame(tick);

	atualizarUi(cena.obterInspecao());

	window.__wrP4Cena = {
		aplicarConfig: aplicarEAtualizar,
		obterInspecao: () => cena.obterInspecao(),
		testarDeterminismo: (tris, chamadas) => cena.testarDeterminismo(tris, chamadas),
		avancarTempo: (tempoS: number) => {
			cena.atualizarAnimacao(tempoS);
			cena.desenharUmQuadro();
			return cena.obterInspecao();
		},
	};

	document.documentElement.dataset.p4CenaPronta = '1';

	window.addEventListener(
		'beforeunload',
		() => {
			if (rafId) window.cancelAnimationFrame(rafId);
			cena.destruir();
		},
		{ once: true },
	);
}
