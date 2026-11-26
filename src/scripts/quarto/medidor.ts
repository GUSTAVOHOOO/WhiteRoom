import type * as THREE from 'three';

export interface ResumoFaseMedidor {
	fpsMedio: number;
	piorQuadroMs: number;
	quadros: number;
}

export interface ResultadoMedidor {
	modoSombra: 'padrao' | 'leve';
	montagem: ResumoFaseMedidor;
	descida: ResumoFaseMedidor;
	dprDispositivo: number;
	dprWebgl: number;
	dprMovimento?: number;
	degrauQualidade?: string;
	canvasCss: { largura: number; altura: number };
	canvasFisico: { largura: number; altura: number };
	gpuInformada: string;
	tamanhoMapaSombra: number;
	momentosAtivos: boolean;
	perdasContexto: number;
	errosShader: number;
	detalhesErrosShader: string[];
	userAgent: string;
}

export interface InfoFinalQuartoMedidor {
	renderer: THREE.WebGLRenderer;
	canvas: HTMLCanvasElement;
	tamanhoMapaSombra: number;
	momentosAtivos: boolean;
	dprWebgl: number;
	dprMovimento?: number;
	degrauQualidade?: string;
}

export interface ControladorMedidor {
	marcarInicioMontagem: () => void;
	marcarInicioDescida: () => void;
	finalizarEExibir: (info: InfoFinalQuartoMedidor) => void;
	destruir: () => void;
}

declare global {
	interface Window {
		__wrMedidor?: ResultadoMedidor;
	}
}

function resumirDeltas(deltas: readonly number[]): ResumoFaseMedidor {
	if (deltas.length === 0) {
		return { fpsMedio: 0, piorQuadroMs: 0, quadros: 0 };
	}
	let soma = 0;
	let pior = 0;
	for (let i = 0; i < deltas.length; i++) {
		const d = deltas[i];
		soma += d;
		if (d > pior) pior = d;
	}
	const media = soma / deltas.length;
	const fps = media > 0 ? 1000 / media : 0;
	return {
		fpsMedio: Number(fps.toFixed(1)),
		piorQuadroMs: Number(pior.toFixed(1)),
		quadros: deltas.length,
	};
}

function lerGpuInformada(renderer: THREE.WebGLRenderer): string {
	try {
		const gl = renderer.getContext();
		const dbg = gl.getExtension('WEBGL_debug_renderer_info');
		if (dbg) {
			const unmasked = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
			if (typeof unmasked === 'string' && unmasked.trim()) {
				return unmasked.trim();
			}
		}
		const basico = gl.getParameter(gl.RENDERER);
		if (typeof basico === 'string' && basico.trim()) {
			return basico.trim();
		}
	} catch {
		// ignora erro ao consultar GPU
	}
	return 'Indisponível';
}

function formatarTextoCopia(r: ResultadoMedidor): string {
	const dprInfo =
		r.dprMovimento !== undefined && r.dprMovimento !== r.dprWebgl
			? `DPR: dispositivo ${r.dprDispositivo} · WebGL ${r.dprWebgl} (movimento ${r.dprMovimento})`
			: `DPR: dispositivo ${r.dprDispositivo} · WebGL ${r.dprWebgl}`;
	const linhas = [
		`WhiteRoom — Medidor Q2 (${r.modoSombra === 'leve' ? 'sombra leve: 2048 sem momentos' : 'padrão'})`,
		`Montagem: ${r.montagem.fpsMedio} fps · pior quadro ${r.montagem.piorQuadroMs} ms (${r.montagem.quadros} quadros)`,
		`Descida:  ${r.descida.fpsMedio} fps · pior quadro ${r.descida.piorQuadroMs} ms (${r.descida.quadros} quadros)`,
		dprInfo,
		...(r.degrauQualidade ? [`Qualidade: degrau ${r.degrauQualidade}`] : []),
		`Canvas: ${r.canvasCss.largura}×${r.canvasCss.altura} CSS px · ${r.canvasFisico.largura}×${r.canvasFisico.altura} px físicos`,
		`GPU: ${r.gpuInformada}`,
		`Mapa de sombra: ${r.tamanhoMapaSombra}×${r.tamanhoMapaSombra}`,
		`Momentos ativos: ${r.momentosAtivos ? 'Sim' : 'Não'}`,
		`Perdas de contexto: ${r.perdasContexto}`,
		`Erros de shader: ${r.errosShader}`,
		`UA: ${r.userAgent}`,
	];
	return linhas.join('\n');
}

async function copiarTexto(texto: string): Promise<boolean> {
	if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
		try {
			await navigator.clipboard.writeText(texto);
			return true;
		} catch {
			// fallback abaixo (ex.: túnel HTTP ou restrição Safari)
		}
	}
	try {
		const area = document.createElement('textarea');
		area.value = texto;
		area.setAttribute('readonly', '');
		area.style.position = 'fixed';
		area.style.top = '-9999px';
		area.style.left = '-9999px';
		document.body.appendChild(area);
		area.select();
		area.setSelectionRange(0, texto.length);
		const ok = document.execCommand('copy');
		area.remove();
		return ok;
	} catch {
		return false;
	}
}

function escaparHtml(str: string): string {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/**
 * Módulo de medição em celular carregado exclusivamente sob `?medir` (e `?medir&sombra=leve`).
 * Nunca entra no bundle da home normal.
 */
export function iniciarMedidorChegada(opcoes: {
	modoSombra: 'padrao' | 'leve';
	canvas: HTMLCanvasElement;
}): ControladorMedidor {
	const { modoSombra, canvas } = opcoes;
	const deltasMontagem: number[] = [];
	const deltasDescida: number[] = [];

	let fase: 'ocioso' | 'montagem' | 'descida' | 'encerrado' = 'ocioso';
	let rafId = 0;
	let ultimoFrameMs = 0;
	let perdasContexto = 0;
	const detalhesErrosShader: string[] = [];
	let painelEl: HTMLElement | null = null;
	let destruido = false;

	const onContextLost = (): void => {
		perdasContexto++;
	};
	canvas.addEventListener('webglcontextlost', onContextLost, false);

	// Intercepta erros de shader reportados pelo Three.js durante a medição
	const consoleErrorOriginal = console.error;
	let consoleRestaurado = false;
	console.error = (...args: unknown[]) => {
		const msg = args.map((a) => String(a)).join(' ');
		if (/THREE\.WebGLProgram|shader|GLSL|INVALID_OPERATION|INVALID_FRAMEBUFFER/i.test(msg)) {
			detalhesErrosShader.push(msg.slice(0, 240));
		}
		consoleErrorOriginal.apply(console, args);
	};

	const restaurarConsole = (): void => {
		if (consoleRestaurado) return;
		consoleRestaurado = true;
		console.error = consoleErrorOriginal;
	};

	const pararLoop = (): void => {
		if (rafId !== 0) {
			window.cancelAnimationFrame(rafId);
			rafId = 0;
		}
	};

	const tick = (agora: number): void => {
		rafId = 0;
		if (destruido || fase === 'encerrado' || fase === 'ocioso') return;

		if (!document.hidden && ultimoFrameMs > 0) {
			const dt = agora - ultimoFrameMs;
			if (dt > 0 && dt < 1000) {
				if (fase === 'montagem') {
					deltasMontagem.push(dt);
				} else if (fase === 'descida') {
					deltasDescida.push(dt);
				}
			}
		}
		ultimoFrameMs = document.hidden ? 0 : agora;
		rafId = window.requestAnimationFrame(tick);
	};

	const iniciarLoopSeNecessario = (): void => {
		if (rafId === 0) {
			rafId = window.requestAnimationFrame(tick);
		}
	};

	const marcarInicioMontagem = (): void => {
		if (destruido || fase === 'encerrado') return;
		fase = 'montagem';
		ultimoFrameMs = 0;
		iniciarLoopSeNecessario();
	};

	const marcarInicioDescida = (): void => {
		if (destruido || fase === 'encerrado') return;
		const agora = performance.now();
		// Registra o quadro da transição (2,60 s) dentro da descida para detectar qualquer engasgo na troca
		if (ultimoFrameMs > 0 && !document.hidden) {
			const dt = agora - ultimoFrameMs;
			if (dt > 0 && dt < 1000) {
				deltasDescida.push(dt);
			}
		}
		fase = 'descida';
		ultimoFrameMs = agora;
		iniciarLoopSeNecessario();
	};

	const renderizarPainel = (resultado: ResultadoMedidor): void => {
		painelEl?.remove();
		const painel = document.createElement('aside');
		painel.dataset.medidorPainel = '1';
		painel.setAttribute('aria-label', 'Resultado da medição');
		painel.style.cssText = [
			'position:fixed',
			'inset:auto 12px 12px 12px',
			'max-height:calc(100dvh - 84px)',
			'overflow:auto',
			'z-index:9998',
			'padding:18px 18px 16px',
			'border-radius:14px',
			'border:1px solid #d4d4d0',
			'background:rgba(250,250,248,0.96)',
			'color:#171717',
			'font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
			'box-shadow:0 10px 30px rgba(0,0,0,0.14)',
			'backdrop-filter:blur(6px)',
			'-webkit-backdrop-filter:blur(6px)',
		].join(';');

		const rotuloModo =
			resultado.modoSombra === 'leve'
				? 'Sombra leve (2048 · sem momentos)'
				: 'Padrão (4096 · momentos)';

		painel.innerHTML = `
			<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:12px;">
				<strong style="font-size:18px;letter-spacing:-0.01em;">Medidor da Chegada</strong>
				<span style="font-size:13px;font-weight:600;color:#6e6e6a;">${escaparHtml(rotuloModo)}</span>
			</div>
			<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:14px;">
				<div style="padding:10px 12px;border-radius:10px;background:#f2f1ed;">
					<div style="font-size:12px;color:#575752;">Montagem</div>
					<div data-medidor-montagem-fps style="font-size:22px;font-weight:700;line-height:1.2;font-variant-numeric:tabular-nums;">${resultado.montagem.fpsMedio} fps</div>
					<div data-medidor-montagem-pior style="font-size:14px;color:#444440;font-variant-numeric:tabular-nums;">pior ${resultado.montagem.piorQuadroMs} ms</div>
				</div>
				<div style="padding:10px 12px;border-radius:10px;background:#f2f1ed;">
					<div style="font-size:12px;color:#575752;">Descida</div>
					<div data-medidor-descida-fps style="font-size:22px;font-weight:700;line-height:1.2;font-variant-numeric:tabular-nums;">${resultado.descida.fpsMedio} fps</div>
					<div data-medidor-descida-pior style="font-size:14px;color:#444440;font-variant-numeric:tabular-nums;">pior ${resultado.descida.piorQuadroMs} ms</div>
				</div>
			</div>
			<dl style="display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0 0 16px;font-size:15px;line-height:1.35;">
				<dt style="color:#575752;">DPR</dt>
				<dd data-medidor-dpr style="margin:0;font-weight:600;font-variant-numeric:tabular-nums;">tela ${resultado.dprDispositivo} · WebGL ${resultado.dprWebgl}${resultado.dprMovimento !== undefined && resultado.dprMovimento !== resultado.dprWebgl ? ` (mov. ${resultado.dprMovimento})` : ''}</dd>
				${resultado.degrauQualidade ? `<dt style="color:#575752;">Qualidade</dt><dd data-medidor-degrau style="margin:0;font-weight:600;">${escaparHtml(resultado.degrauQualidade)}</dd>` : ''}
				<dt style="color:#575752;">Canvas</dt>
				<dd style="margin:0;font-weight:600;font-variant-numeric:tabular-nums;">${resultado.canvasCss.largura}×${resultado.canvasCss.altura} CSS · ${resultado.canvasFisico.largura}×${resultado.canvasFisico.altura} px</dd>
				<dt style="color:#575752;">GPU</dt>
				<dd style="margin:0;font-weight:600;word-break:break-word;">${escaparHtml(resultado.gpuInformada)}</dd>
				<dt style="color:#575752;">Sombra</dt>
				<dd style="margin:0;font-weight:600;font-variant-numeric:tabular-nums;">${resultado.tamanhoMapaSombra}×${resultado.tamanhoMapaSombra} · momentos: ${resultado.momentosAtivos ? 'ativos' : 'desativados'}</dd>
				<dt style="color:#575752;">Contexto / Shader</dt>
				<dd style="margin:0;font-weight:600;font-variant-numeric:tabular-nums;">${resultado.perdasContexto} perdas · ${resultado.errosShader} erros de shader</dd>
			</dl>
			<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
				<button data-medidor-copiar type="button" style="min-height:48px;padding:10px 14px;border-radius:10px;border:1px solid #171717;background:#171717;color:#fafaf8;font-size:16px;font-weight:600;cursor:pointer;">Copiar resultado</button>
				<button data-medidor-denovo type="button" style="min-height:48px;padding:10px 14px;border-radius:10px;border:1px solid #171717;background:#fafaf8;color:#171717;font-size:16px;font-weight:600;cursor:pointer;">De novo</button>
			</div>
		`;

		const btnCopiar = painel.querySelector<HTMLButtonElement>('[data-medidor-copiar]');
		const btnDeNovo = painel.querySelector<HTMLButtonElement>('[data-medidor-denovo]');
		const textoCopia = formatarTextoCopia(resultado);

		btnCopiar?.addEventListener('click', () => {
			void copiarTexto(textoCopia).then((ok) => {
				if (!btnCopiar) return;
				btnCopiar.textContent = ok ? 'Copiado!' : 'Falha ao copiar';
				window.setTimeout(() => {
					if (btnCopiar.isConnected) btnCopiar.textContent = 'Copiar resultado';
				}, 1800);
			});
		});

		btnDeNovo?.addEventListener('click', () => {
			window.location.reload();
		});

		document.body.appendChild(painel);
		painelEl = painel;
	};

	const finalizarEExibir = (info: InfoFinalQuartoMedidor): void => {
		if (destruido || fase === 'encerrado') return;
		fase = 'encerrado';
		pararLoop();

		let glErro = 0;
		try {
			const gl = info.renderer.getContext();
			glErro = gl.getError();
			if (glErro !== 0) {
				detalhesErrosShader.push(`gl.getError() = 0x${glErro.toString(16)}`);
			}
		} catch {
			// ignora erro ao ler estado WebGL
		}

		restaurarConsole();

		const resultado: ResultadoMedidor = {
			modoSombra,
			montagem: resumirDeltas(deltasMontagem),
			descida: resumirDeltas(deltasDescida),
			dprDispositivo: Number((window.devicePixelRatio || 1).toFixed(2)),
			dprWebgl: Number(info.dprWebgl.toFixed(2)),
			...(info.dprMovimento !== undefined
				? { dprMovimento: Number(info.dprMovimento.toFixed(2)) }
				: {}),
			...(info.degrauQualidade ? { degrauQualidade: info.degrauQualidade } : {}),
			canvasCss: {
				largura: Math.round(info.canvas.clientWidth || window.innerWidth),
				altura: Math.round(info.canvas.clientHeight || window.innerHeight),
			},
			canvasFisico: {
				largura: info.canvas.width,
				altura: info.canvas.height,
			},
			gpuInformada: lerGpuInformada(info.renderer),
			tamanhoMapaSombra: info.tamanhoMapaSombra,
			momentosAtivos: info.momentosAtivos,
			perdasContexto,
			errosShader: detalhesErrosShader.length,
			detalhesErrosShader: [...detalhesErrosShader],
			userAgent: navigator.userAgent,
		};

		window.__wrMedidor = resultado;
		renderizarPainel(resultado);
	};

	const destruir = (): void => {
		if (destruido) return;
		destruido = true;
		fase = 'encerrado';
		pararLoop();
		restaurarConsole();
		canvas.removeEventListener('webglcontextlost', onContextLost, false);
		painelEl?.remove();
		painelEl = null;
	};

	return {
		marcarInicioMontagem,
		marcarInicioDescida,
		finalizarEExibir,
		destruir,
	};
}
