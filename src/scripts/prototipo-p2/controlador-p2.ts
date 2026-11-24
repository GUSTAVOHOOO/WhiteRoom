import * as THREE from 'three';
import { criarCenaP1, type CenaP1 } from '../prototipo-p1/cena-p1';
import { PARAMETROS_P1 } from '../prototipo-p1/parametros';
import {
	COMPOSICOES_P2,
	type IdComposicao,
	type IdObra,
	lerConfigUrlP2,
	MAPA_OBRAS_P2,
	type ModoBase,
	type ModoSabotagem,
} from './composicoes';
import {
	medirChegadaP2,
	medirEnquadramentoObra,
	type MetricaChegadaP2,
	type MetricaEnquadramentoObra,
} from './metricas';
import {
	amostrarTelemetriaCurva,
	aplicarLimiteMacio,
	aplicarOlharNaChegada,
	calcularPoseAproximacaoObra,
	type CurvaViagemP2,
	LIMITE_PITCH_GRAUS,
	LIMITE_YAW_GRAUS,
	obterPoseChegadaP2,
	planejarViagemCamera,
	type PoseCameraP2,
	type ResultadoTelemetriaViagem,
} from './navegacao';
import { criarConjuntoVitrinesP2 } from './vitrines';

export interface ApiDebugP2 {
	setComp: (comp: IdComposicao) => void;
	setFuturas: (futuras: boolean) => void;
	setBase: (base: ModoBase) => void;
	setCameraTopo: (ativo: boolean) => void;
	setSabotagem: (modo: ModoSabotagem) => void;
	setDoorHover: (ativo: boolean) => void;
	irParaObra: (obraId: IdObra, imediato?: boolean) => Promise<ResultadoTelemetriaViagem | null>;
	voltarAoQuarto: (imediato?: boolean) => Promise<ResultadoTelemetriaViagem | null>;
	proximaObra: () => Promise<ResultadoTelemetriaViagem | null>;
	obraAnterior: () => Promise<ResultadoTelemetriaViagem | null>;
	testarInterrupcao: (obraA: IdObra, obraB: IdObra) => Promise<{
		viagemA: ResultadoTelemetriaViagem;
		viagemInterrompidaB: ResultadoTelemetriaViagem;
		saltoPosicaoU: number;
		saltoVelocidadeU: number;
		semTrancoOk: boolean;
	}>;
	amostrarTodasViagens: () => {
		viagens: ResultadoTelemetriaViagem[];
		folgaMinimaGlobalMetros: number;
		todasPassaram: boolean;
	};
	medirChegada: () => MetricaChegadaP2;
	medirEnquadramentoAtual: () => MetricaEnquadramentoObra | null;
	medirQuadroUnico: () => void;
	pularEntrada: () => Promise<void>;
	getState: () => {
		comp: IdComposicao;
		futuras: boolean;
		base: ModoBase;
		sabotagem: ModoSabotagem;
		cameraTopo: boolean;
		entradaConcluida: boolean;
		nivel: 'quarto' | 'obra';
		obraAtual: IdObra | null;
		obraEnquadrada: IdObra | null;
		emViagem: boolean;
		movimentoReduzido: boolean;
		cameraMoveuEmReduzido: boolean;
		portaHover: boolean;
		yawOffsetGraus: number;
		pitchOffsetGraus: number;
		drawCalls: number;
		obrasAtivas: IdObra[];
	};
}

declare global {
	interface Window {
		__wrP2?: ApiDebugP2;
	}
}

export function iniciarPrototipoP2(): void {
	const palco = document.querySelector<HTMLElement>('[data-p2-palco]');
	const camadaCena = document.querySelector<HTMLElement>('[data-p2-camada]');
	const canvas = document.querySelector<HTMLCanvasElement>('[data-p2-canvas]');
	const svgLinhas = document.querySelector<SVGSVGElement>('[data-p2-linhas]');
	const btnVoltar = document.querySelector<HTMLButtonElement>('[data-p2-voltar]');
	const navMenu = document.querySelector<HTMLElement>('[data-p2-menu]');
	const btnMenuToggle = document.querySelector<HTMLButtonElement>('[data-p2-menu-toggle]');
	const listaMenu = document.querySelector<HTMLElement>('[data-p2-menu-lista]');
	const tooltip = document.querySelector<HTMLElement>('[data-p2-tooltip]');
	const barraMovel = document.querySelector<HTMLElement>('[data-p2-movel]');
	const btnAnt = document.querySelector<HTMLButtonElement>('[data-p2-ant]');
	const btnProx = document.querySelector<HTMLButtonElement>('[data-p2-prox]');
	const btnNomeEnquadrada = document.querySelector<HTMLButtonElement>('[data-p2-nome-enquadrada]');
	const spanContador = document.querySelector<HTMLElement>('[data-p2-contador]');
	const painelComp = document.querySelector<HTMLElement>('[data-p2-painel]');
	const btnsComp = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-p2-comp]'));
	const btnFuturas = document.querySelector<HTMLButtonElement>('[data-p2-futuras]');
	const btnBase = document.querySelector<HTMLButtonElement>('[data-p2-base]');
	const avisoEntrada = document.querySelector<HTMLElement>('[data-p2-aviso-entrada]');
	const statusSr = document.querySelector<HTMLElement>('[data-p2-status]');

	if (!palco || !camadaCena || !canvas || !svgLinhas) {
		throw new Error('Elementos base do protótipo P2 não encontrados no DOM.');
	}

	const config = lerConfigUrlP2();
	const mediaReduzido = window.matchMedia('(prefers-reduced-motion: reduce)');
	const movimentoReduzidoAtivo = (): boolean => config.reduzidoForcado || mediaReduzido.matches;

	if ((config.limpo || config.semUi) && painelComp) {
		painelComp.hidden = true;
	}
	if (config.semUi) {
		if (navMenu) navMenu.hidden = true;
		if (barraMovel) barraMovel.hidden = true;
		if (btnVoltar) btnVoltar.hidden = true;
		if (avisoEntrada) avisoEntrada.hidden = true;
	}

	// === 1. Cena P1 aprovada (sala=planta, borda=macia, projetor=espesso, sem vitrines da P1) ===
	const cenaP1: CenaP1 = criarCenaP1(canvas, svgLinhas);
	cenaP1.definirSala('planta');
	cenaP1.definirBordaSombra('macia');
	cenaP1.definirProjetor('espesso');
	cenaP1.definirVitrines(false);

	// === 2. Vitrines P2 + Porta "Contato" compartilhando exatamente a luz da P1 ===
	const vitrines = criarConjuntoVitrinesP2(cenaP1.luz.direcaoNormalizada);
	cenaP1.scene.add(vitrines.grupoRaiz);
	for (const u of vitrines.uniformesLuzExtras) {
		cenaP1.registrarUniformesLuz(u);
	}

	// === 3. Estado principal ===
	let compAtual: IdComposicao = config.comp;
	let futurasAtivas = config.futuras;
	let baseAtual: ModoBase = config.base;
	let sabotagemAtual: ModoSabotagem = config.sabotagem;
	let cameraTopoAtiva = config.cameraTopo;

	let largura = Math.max(1, palco.clientWidth || window.innerWidth);
	let altura = Math.max(1, palco.clientHeight || window.innerHeight);
	let dpr = Math.min(window.devicePixelRatio || 1, 3);

	let entradaConcluida = false;
	let entradaPulando = false;
	let inicioEntradaMs = 0;
	let esperaEntradaTimer = 0;

	let nivelAtual: 'quarto' | 'obra' = 'quarto';
	let obraAtual: IdObra | null = null;
	let obraEnquadrada: IdObra | null = 'tracefarm';
	let obraHover: IdObra | null = null;
	let obraFocoTeclado: IdObra | null = null;
	let menuAbertoMovel = false;

	// Câmera livre do Quarto após o pouso
	let poseAtual: PoseCameraP2 = obterPoseChegadaP2(largura, altura, dpr);
	const velPosAtual = new THREE.Vector3();
	const velAlvoAtual = new THREE.Vector3();

	// Arrastar para olhar em volta (computador) — com desaceleração macia no limite
	let yawAlvoRaw = 0;
	let pitchAlvoRaw = 0;
	let yawAtualGraus = 0;
	let pitchAtualGraus = 0;

	// Viagem de câmera em andamento (usa relógio real para respeitar ~1 s em qualquer taxa de quadros)
	let curvaAtiva: CurvaViagemP2 | null = null;
	let inicioViagemMs = 0;
	let destinoViagemObra: IdObra | null = null;
	let destinoViagemNivel: 'quarto' | 'obra' = 'quarto';
	let ultimaTelemetriaViagem: ResultadoTelemetriaViagem | null = null;
	let resolverViagemAtual: ((res: ResultadoTelemetriaViagem | null) => void) | null = null;
	let resolverPularEntrada: (() => void) | null = null;

	// Esmaecimento (pular entrada + movimento reduzido)
	let esmaecimentoAtivo = false;
	let cameraMoveuEmReduzido = false;
	let bloqueioRodaAteMs = 0;

	// Ponteiros ativos (preserva pinça de zoom de 2 dedos e trata pointercancel)
	const ponteirosAtivos = new Map<number, { x: number; y: number }>();
	let arrastoId: number | null = null;
	let arrastoInicioX = 0;
	let arrastoInicioY = 0;
	let arrastoUltimoX = 0;
	let arrastoUltimoY = 0;
	let arrastoMoveu = false;
	let pincaEmAndamento = false;

	const raycaster = new THREE.Raycaster();
	const ndcPtr = new THREE.Vector2();

	const ehRetrato = (): boolean => altura > largura || largura <= 720;

	const anunciar = (texto: string): void => {
		if (statusSr) statusSr.textContent = texto;
	};

	const aplicarCameraPose = (pose: PoseCameraP2): void => {
		const cam = cenaP1.cameraPersp;
		cam.fov = pose.fovGraus;
		cam.aspect = largura / Math.max(1, altura);
		cam.near = 0.015;
		cam.far = 25;
		cam.position.copy(pose.posicao);
		cam.clearViewOffset();
		cam.lookAt(pose.alvo);
		cam.updateMatrixWorld(true);
		cam.updateProjectionMatrix();
	};

	const atualizarUrlSemHistorico = (
		nivelAlvo: 'quarto' | 'obra' = nivelAtual,
		obraAlvo: IdObra | null = obraAtual,
	): void => {
		const url = new URL(window.location.href);
		url.searchParams.set('comp', compAtual);
		if (futurasAtivas) url.searchParams.set('futuras', '');
		else url.searchParams.delete('futuras');
		if (baseAtual === 'baixa') url.searchParams.set('base', 'baixa');
		else url.searchParams.delete('base');
		if (nivelAlvo === 'obra' && obraAlvo) url.searchParams.set('obra', obraAlvo);
		else url.searchParams.delete('obra');
		window.history.replaceState({ nivel: nivelAlvo, obra: obraAlvo }, '', url.toString());
	};

	const registrarHistoricoObra = (obraId: IdObra): void => {
		const url = new URL(window.location.href);
		url.searchParams.set('comp', compAtual);
		if (futurasAtivas) url.searchParams.set('futuras', '');
		else url.searchParams.delete('futuras');
		if (baseAtual === 'baixa') url.searchParams.set('base', 'baixa');
		else url.searchParams.delete('base');
		url.searchParams.set('obra', obraId);
		const estadoAtual = window.history.state as { nivel?: string; obra?: string } | null;
		if (estadoAtual?.nivel === 'obra' && estadoAtual?.obra === obraId) return;
		window.history.pushState({ nivel: 'obra', obra: obraId }, '', url.toString());
	};

	const sincronizarMenuHtml = (): void => {
		if (!listaMenu) return;
		const ativas = vitrines.obterAtivas();
		listaMenu.innerHTML = '';
		for (const inst of ativas) {
			const li = document.createElement('li');
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.className = 'p2-menu-item';
			btn.dataset.obraId = inst.obra.id;
			btn.textContent = inst.obra.nome;
			if (nivelAtual === 'obra' && obraAtual === inst.obra.id) {
				btn.setAttribute('aria-current', 'true');
			}
			btn.addEventListener('click', () => {
				menuAbertoMovel = false;
				atualizarUi();
				void navegarParaObra(inst.obra.id, false, true);
			});
			btn.addEventListener('focus', () => {
				obraFocoTeclado = inst.obra.id;
				vitrines.definirDestaqueObra(inst.obra.id);
				atualizarTooltip();
			});
			btn.addEventListener('blur', () => {
				if (obraFocoTeclado === inst.obra.id) {
					obraFocoTeclado = null;
					vitrines.definirDestaqueObra(obraHover);
					atualizarTooltip();
				}
			});
			li.appendChild(btn);
			listaMenu.appendChild(li);
		}
	};

	const atualizarTooltip = (): void => {
		if (!tooltip) return;
		if (config.semUi || !entradaConcluida || cameraTopoAtiva || ehRetrato()) {
			tooltip.hidden = true;
			return;
		}
		const alvoId = obraHover ?? obraFocoTeclado;
		if (alvoId && vitrines.instancias[alvoId]?.visivel && nivelAtual === 'quarto') {
			const inst = vitrines.instancias[alvoId];
			const topo = new THREE.Vector3(
				inst.centroMundo.x,
				-0.5 + (inst.alturaTotalM + 0.14) * (0.28 / 1.6),
				inst.centroMundo.z,
			);
			topo.project(cenaP1.cameraPersp);
			if (topo.z >= -1 && topo.z <= 1) {
				const px = THREE.MathUtils.clamp((topo.x * 0.5 + 0.5) * largura, 96, largura - 96);
				const py = THREE.MathUtils.clamp((0.5 - topo.y * 0.5) * altura, 64, altura - 88);
				tooltip.textContent = inst.obra.nome;
				tooltip.style.left = `${px.toFixed(1)}px`;
				tooltip.style.top = `${py.toFixed(1)}px`;
				tooltip.hidden = false;
				return;
			}
		}
		if (vitrines.porta.estaHover() && nivelAtual === 'quarto') {
			const lim = cenaP1.obterLimitesPortaJanela();
			const ptPorta = new THREE.Vector3(lim.bMin + 0.04, 0.18, lim.zPortaCentro);
			ptPorta.project(cenaP1.cameraPersp);
			if (ptPorta.z >= -1 && ptPorta.z <= 1) {
				const px = THREE.MathUtils.clamp((ptPorta.x * 0.5 + 0.5) * largura, 88, largura - 88);
				const py = THREE.MathUtils.clamp((0.5 - ptPorta.y * 0.5) * altura, 64, altura - 88);
				tooltip.textContent = 'Contato (porta)';
				tooltip.style.left = `${px.toFixed(1)}px`;
				tooltip.style.top = `${py.toFixed(1)}px`;
				tooltip.hidden = false;
				return;
			}
		}
		tooltip.hidden = true;
	};

	const atualizarUi = (): void => {
		if (avisoEntrada) {
			avisoEntrada.hidden = config.semUi || entradaConcluida || cameraTopoAtiva;
		}
		if (btnVoltar) {
			const mostrarVoltar = !config.semUi && entradaConcluida && nivelAtual === 'obra' && !cameraTopoAtiva;
			btnVoltar.hidden = !mostrarVoltar;
		}
		if (navMenu) {
			navMenu.hidden = config.semUi || !entradaConcluida || cameraTopoAtiva;
			navMenu.dataset.aberto = menuAbertoMovel ? '1' : '0';
		}
		if (btnMenuToggle) {
			btnMenuToggle.setAttribute('aria-expanded', String(menuAbertoMovel));
		}
		if (listaMenu) {
			const botoes = listaMenu.querySelectorAll<HTMLButtonElement>('[data-obra-id]');
			for (const b of botoes) {
				if (nivelAtual === 'obra' && b.dataset.obraId === obraAtual) {
					b.setAttribute('aria-current', 'true');
				} else {
					b.removeAttribute('aria-current');
				}
			}
		}

		// Barra móvel / nome sempre visível da Obra enquadrada + setas (acessível em retrato e no foco)
		const ativas = vitrines.obterAtivas();
		const idVisivel = nivelAtual === 'obra' ? obraAtual : obraEnquadrada ?? ativas[0]?.obra.id ?? null;
		const idxVisivel = ativas.findIndex((a) => a.obra.id === idVisivel);
		if (barraMovel) {
			const mostrarBarra =
				!config.semUi &&
				entradaConcluida &&
				!cameraTopoAtiva &&
				(ehRetrato() || nivelAtual === 'obra');
			barraMovel.hidden = !mostrarBarra;
		}
		if (btnNomeEnquadrada && idVisivel) {
			const spec = MAPA_OBRAS_P2[idVisivel];
			btnNomeEnquadrada.textContent = spec.nome;
			btnNomeEnquadrada.setAttribute(
				'aria-label',
				nivelAtual === 'obra'
					? `Obra em foco: ${spec.nome}`
					: `Aproximar da Obra ${spec.nome}`,
			);
		}
		if (spanContador && ativas.length > 0) {
			const pos = idxVisivel >= 0 ? idxVisivel + 1 : 1;
			spanContador.textContent = `${pos}/${ativas.length}`;
		}

		// Painel de alternância A/B/C, 4/7, base baixa/pedestal
		if (painelComp) {
			painelComp.hidden = config.limpo || config.semUi || !entradaConcluida;
		}
		for (const btn of btnsComp) {
			const id = btn.dataset.p2Comp as IdComposicao;
			btn.setAttribute('aria-pressed', String(id === compAtual));
		}
		if (btnFuturas) {
			btnFuturas.textContent = futurasAtivas ? '7 Vitrines' : '4 Obras';
			btnFuturas.setAttribute('aria-pressed', String(futurasAtivas));
		}
		if (btnBase) {
			btnBase.textContent = baseAtual === 'pedestal' ? 'Pedestal' : 'Base baixa';
			btnBase.setAttribute('aria-pressed', String(baseAtual === 'baixa'));
		}

		atualizarTooltip();
	};

	const calcularObraMaisCentralNoQuadro = (): IdObra | null => {
		const ativas = vitrines.obterAtivas();
		if (ativas.length === 0) return null;
		if (nivelAtual === 'obra' && obraAtual) return obraAtual;
		let melhorId: IdObra = ativas[0].obra.id;
		let melhorScore = Infinity;
		const v = new THREE.Vector3();
		for (const inst of ativas) {
			v.copy(inst.centroMundo).project(cenaP1.cameraPersp);
			if (v.z < -1 || v.z > 1) continue;
			const distCentro = Math.hypot(v.x, v.y * 0.45);
			const distCam = cenaP1.cameraPersp.position.distanceTo(inst.centroMundo);
			// Prioriza quem está no centro da tela e perto (na chegada, TraceFarm ganha sempre)
			const score = distCentro + distCam * 0.14;
			if (score < melhorScore) {
				melhorScore = score;
				melhorId = inst.obra.id;
			}
		}
		return melhorId;
	};

	const executarEsmaecimento = (duracaoS: number, aoTrocar: () => void): Promise<void> => {
		esmaecimentoAtivo = true;
		const t0 = performance.now();
		const durMs = Math.max(80, duracaoS * 1000);
		const metade = durMs * 0.45;
		let trocou = false;

		return new Promise<void>((resolve) => {
			const passo = (agora: number): void => {
				const dt = agora - t0;
				if (dt < metade) {
					camadaCena.style.opacity = Math.max(0, 1 - dt / metade).toFixed(4);
					requestAnimationFrame(passo);
					return;
				}
				if (!trocou) {
					trocou = true;
					aoTrocar();
				}
				const resto = Math.min(1, (dt - metade) / Math.max(1, durMs - metade));
				camadaCena.style.opacity = resto.toFixed(4);
				if (resto < 1) {
					requestAnimationFrame(passo);
					return;
				}
				camadaCena.style.opacity = '1';
				esmaecimentoAtivo = false;
				resolve();
			};
			requestAnimationFrame(passo);
		});
	};

	const concluirViagem = (): void => {
		if (!curvaAtiva) return;
		const fim = curvaAtiva.avaliar(curvaAtiva.duracaoS);
		poseAtual = {
			posicao: fim.posicao.clone(),
			alvo: fim.alvo.clone(),
			fovGraus: fim.fovGraus,
		};
		velPosAtual.set(0, 0, 0);
		velAlvoAtual.set(0, 0, 0);
		curvaAtiva = null;
		nivelAtual = destinoViagemNivel;
		obraAtual = destinoViagemObra;
		obraEnquadrada = obraAtual ?? 'tracefarm';
		bloqueioRodaAteMs = performance.now() + 180;
		aplicarCameraPose(poseAtual);
		atualizarUi();
		const cb = resolverViagemAtual;
		resolverViagemAtual = null;
		cb?.(ultimaTelemetriaViagem);
	};

	const cancelarViagemEmAndamento = (): void => {
		if (resolverViagemAtual) {
			const cb = resolverViagemAtual;
			resolverViagemAtual = null;
			cb(ultimaTelemetriaViagem);
		}
		curvaAtiva = null;
	};

	const iniciarViagemParaPose = (
		destino: PoseCameraP2,
		novoNivel: 'quarto' | 'obra',
		novaObra: IdObra | null,
		entreObras: boolean,
		imediato = false,
	): Promise<ResultadoTelemetriaViagem | null> => {
		const ativas = vitrines.obterAtivas();
		const origemId = nivelAtual === 'obra' && obraAtual ? obraAtual : 'quarto';
		const destinoId = novoNivel === 'obra' && novaObra ? novaObra : 'quarto';

		// Planeja a curva mesmo no modo reduzido para telemetria consistente, mas NÃO anima câmera em reduzido
		const curva = planejarViagemCamera({
			origem: {
				posicao: poseAtual.posicao.clone(),
				alvo: poseAtual.alvo.clone(),
				fovGraus: poseAtual.fovGraus,
			},
			destino,
			velInicioPos: velPosAtual.clone(),
			velInicioAlvo: velAlvoAtual.clone(),
			ativas,
			entreObras,
			sabotagem: sabotagemAtual,
		});
		const telemetria = amostrarTelemetriaCurva(curva, origemId, destinoId, ativas, 80);
		ultimaTelemetriaViagem = telemetria;

		cancelarViagemEmAndamento();
		yawAlvoRaw = 0;
		pitchAlvoRaw = 0;
		yawAtualGraus = 0;
		pitchAtualGraus = 0;

		if (imediato) {
			poseAtual = {
				posicao: destino.posicao.clone(),
				alvo: destino.alvo.clone(),
				fovGraus: destino.fovGraus,
			};
			velPosAtual.set(0, 0, 0);
			velAlvoAtual.set(0, 0, 0);
			nivelAtual = novoNivel;
			obraAtual = novaObra;
			obraEnquadrada = novaObra ?? 'tracefarm';
			aplicarCameraPose(poseAtual);
			renderizarCenaP2();
			atualizarUi();
			return Promise.resolve(telemetria);
		}

		// Movimento reduzido: sem viagem de câmera, troca limpa por esmaecimento
		if (movimentoReduzidoAtivo()) {
			return executarEsmaecimento(0.22, () => {
				poseAtual = {
					posicao: destino.posicao.clone(),
					alvo: destino.alvo.clone(),
					fovGraus: destino.fovGraus,
				};
				velPosAtual.set(0, 0, 0);
				velAlvoAtual.set(0, 0, 0);
				nivelAtual = novoNivel;
				obraAtual = novaObra;
				obraEnquadrada = novaObra ?? 'tracefarm';
				aplicarCameraPose(poseAtual);
				renderizarCenaP2();
				atualizarUi();
			}).then(() => telemetria);
		}

		curvaAtiva = curva;
		inicioViagemMs = performance.now();
		destinoViagemNivel = novoNivel;
		destinoViagemObra = novaObra;
		nivelAtual = novoNivel;
		obraAtual = novaObra;
		obraEnquadrada = novaObra ?? 'tracefarm';
		atualizarUi();

		return new Promise<ResultadoTelemetriaViagem | null>((resolve) => {
			resolverViagemAtual = resolve;
		});
	};

	const navegarParaObra = (
		obraId: IdObra,
		imediato = false,
		empurrarHistorico = true,
	): Promise<ResultadoTelemetriaViagem | null> => {
		const inst = vitrines.instancias[obraId];
		if (!inst || !inst.visivel) return Promise.resolve(null);
		const entreObras = nivelAtual === 'obra' && obraAtual !== null && obraAtual !== obraId;
		const poseDestino = calcularPoseAproximacaoObra(inst, largura, altura, vitrines.obterAtivas());
		if (empurrarHistorico) registrarHistoricoObra(obraId);
		anunciar(`Aproximando da Obra ${inst.obra.nome}`);
		return iniciarViagemParaPose(poseDestino, 'obra', obraId, entreObras, imediato);
	};

	const voltarAoQuarto = (
		imediato = false,
		viaPopstate = false,
	): Promise<ResultadoTelemetriaViagem | null> => {
		if (nivelAtual === 'quarto' && !curvaAtiva) return Promise.resolve(null);
		const poseChegada = obterPoseChegadaP2(largura, altura, dpr);
		if (!viaPopstate) {
			atualizarUrlSemHistorico('quarto', null);
		}
		anunciar('Voltando ao Quarto');
		return iniciarViagemParaPose(poseChegada, 'quarto', null, false, imediato);
	};

	/**
	 * No modo retrato/visão geral, girar suavemente o olhar do Quarto para enquadrar outra Obra
	 * sem precisar ainda aproximar (tocar aproxima).
	 */
	const enquadrarObraNoQuarto = (obraId: IdObra): void => {
		const inst = vitrines.instancias[obraId];
		if (!inst || !inst.visivel) return;
		obraEnquadrada = obraId;
		const poseBase = obterPoseChegadaP2(largura, altura, dpr);
		const dir = new THREE.Vector3().subVectors(inst.centroMundo, poseBase.posicao);
		const yawObra = Math.atan2(-dir.x, -dir.z);
		let deltaYawGraus = THREE.MathUtils.radToDeg(yawObra - Math.PI / 4);
		while (deltaYawGraus > 180) deltaYawGraus -= 360;
		while (deltaYawGraus < -180) deltaYawGraus += 360;
		yawAlvoRaw = THREE.MathUtils.clamp(deltaYawGraus, -LIMITE_YAW_GRAUS, LIMITE_YAW_GRAUS);
		pitchAlvoRaw = 0;
		if (movimentoReduzidoAtivo()) {
			yawAtualGraus = aplicarLimiteMacio(yawAlvoRaw, LIMITE_YAW_GRAUS);
			pitchAtualGraus = 0;
			poseAtual = aplicarOlharNaChegada(poseBase, yawAtualGraus, pitchAtualGraus);
			aplicarCameraPose(poseAtual);
			renderizarCenaP2();
		}
		atualizarUi();
		anunciar(`Obra enquadrada: ${inst.obra.nome}`);
	};

	const trocarObraPorDirecao = (
		delta: 1 | -1,
		modoRetratoPan = false,
	): Promise<ResultadoTelemetriaViagem | null> => {
		if (!entradaConcluida || esmaecimentoAtivo) return Promise.resolve(null);
		const ativas = vitrines.obterAtivas();
		if (ativas.length === 0) return Promise.resolve(null);

		if (curvaAtiva) return Promise.resolve(null); // trava até assentar (1 gesto = 1 Obra)

		if (nivelAtual === 'quarto') {
			if (modoRetratoPan && ehRetrato()) {
				const idxAtual = Math.max(
					0,
					ativas.findIndex((a) => a.obra.id === obraEnquadrada),
				);
				const proxIdx = (idxAtual + delta + ativas.length) % ativas.length;
				enquadrarObraNoQuarto(ativas[proxIdx].obra.id);
				return Promise.resolve(null);
			}
			const alvo = delta > 0 ? ativas[0].obra.id : ativas[ativas.length - 1].obra.id;
			return navegarParaObra(alvo, false, true);
		}

		const idx = ativas.findIndex((a) => a.obra.id === obraAtual);
		const proxIdx = ((idx >= 0 ? idx : 0) + delta + ativas.length) % ativas.length;
		return navegarParaObra(ativas[proxIdx].obra.id, false, true);
	};

	const aplicarLayoutEAtualizar = (manterFocoAtual = true): void => {
		vitrines.aplicarLayout(compAtual, futurasAtivas, baseAtual, sabotagemAtual);
		const ativas = vitrines.obterAtivas();
		if (obraAtual && !ativas.some((a) => a.obra.id === obraAtual)) {
			nivelAtual = 'quarto';
			obraAtual = null;
		}
		if (!obraEnquadrada || !ativas.some((a) => a.obra.id === obraEnquadrada)) {
			obraEnquadrada = ativas[0]?.obra.id ?? null;
		}
		sincronizarMenuHtml();

		if (entradaConcluida) {
			if (manterFocoAtual && nivelAtual === 'obra' && obraAtual) {
				const inst = vitrines.instancias[obraAtual];
				poseAtual = calcularPoseAproximacaoObra(inst, largura, altura, ativas);
				aplicarCameraPose(poseAtual);
			} else if (nivelAtual === 'quarto') {
				const poseBase = obterPoseChegadaP2(largura, altura, dpr);
				poseAtual = aplicarOlharNaChegada(poseBase, yawAtualGraus, pitchAtualGraus);
				aplicarCameraPose(poseAtual);
			}
			renderizarCenaP2();
		}
		atualizarUi();
	};

	const renderizarCenaP2 = (): void => {
		if (cameraTopoAtiva) {
			cenaP1.definirModoCamera('topo');
			return;
		}
		cenaP1.renderizarComCamera(cenaP1.cameraPersp);
	};

	const finalizarEntrada = (pularImediato: boolean): void => {
		if (esperaEntradaTimer) {
			window.clearTimeout(esperaEntradaTimer);
			esperaEntradaTimer = 0;
		}
		cenaP1.aplicarTempo(PARAMETROS_P1.duracaoEntradaS);
		vitrines.definirVisibilidadeEntrada(1);
		const lim = cenaP1.obterLimitesPortaJanela();
		vitrines.porta.atualizar(0.5, lim.bMin, lim.zPortaCentro, 1);

		entradaConcluida = true;
		entradaPulando = false;

		if (config.obraInicial && vitrines.instancias[config.obraInicial]?.visivel) {
			const inst = vitrines.instancias[config.obraInicial];
			nivelAtual = 'obra';
			obraAtual = config.obraInicial;
			obraEnquadrada = config.obraInicial;
			poseAtual = calcularPoseAproximacaoObra(inst, largura, altura, vitrines.obterAtivas());
		} else {
			nivelAtual = 'quarto';
			obraAtual = null;
			obraEnquadrada = 'tracefarm';
			poseAtual = obterPoseChegadaP2(largura, altura, dpr);
		}
		aplicarCameraPose(poseAtual);
		if (cameraTopoAtiva) {
			cenaP1.definirModoCamera('topo');
		} else {
			renderizarCenaP2();
		}
		atualizarUi();
		if (!pularImediato) {
			anunciar('Quarto carregado. Arraste para olhar ou escolha uma Obra.');
		}
		const cb = resolverPularEntrada;
		resolverPularEntrada = null;
		cb?.();
	};

	const pularEntrada = (): Promise<void> => {
		if (entradaConcluida) return Promise.resolve();
		if (entradaPulando) {
			return new Promise<void>((resolve) => {
				const prev = resolverPularEntrada;
				resolverPularEntrada = () => {
					prev?.();
					resolve();
				};
			});
		}
		entradaPulando = true;
		if (esperaEntradaTimer) {
			window.clearTimeout(esperaEntradaTimer);
			esperaEntradaTimer = 0;
		}
		return executarEsmaecimento(PARAMETROS_P1.duracaoPularS, () => {
			finalizarEntrada(false);
		});
	};

	// === 4. Loop principal de animação (entrada P1 + câmera P2 + porta + passaporte) ===
	let ultimoTickMs = performance.now();
	let rafId = 0;

	const tick = (agora: number): void => {
		rafId = requestAnimationFrame(tick);
		const dtS = Math.min(0.05, Math.max(0.001, (agora - ultimoTickMs) / 1000));
		ultimoTickMs = agora;

		const lim = cenaP1.obterLimitesPortaJanela();

		if (!entradaConcluida) {
			if (!entradaPulando && inicioEntradaMs > 0) {
				const t = Math.min(
					PARAMETROS_P1.duracaoEntradaS,
					(agora - inicioEntradaMs) / 1000,
				);
				if (movimentoReduzidoAtivo() && t > 0 && t < PARAMETROS_P1.duracaoEntradaS) {
					cameraMoveuEmReduzido = true;
				}
				const opVit = THREE.MathUtils.clamp((t - 0.9) / 0.35, 0, 1);
				vitrines.definirVisibilidadeEntrada(opVit);
				vitrines.porta.atualizar(dtS, lim.bMin, lim.zPortaCentro, opVit);
				cenaP1.aplicarTempo(t);
				if (t >= PARAMETROS_P1.duracaoEntradaS) {
					finalizarEntrada(false);
				}
			}
			return;
		}

		// Quarto interativo após o pouso
		vitrines.atualizarAnimacaoIdle(agora / 1000, movimentoReduzidoAtivo(), obraAtual);
		vitrines.porta.atualizar(dtS, lim.bMin, lim.zPortaCentro, 1);

		if (cameraTopoAtiva) {
			cenaP1.definirModoCamera('topo');
			return;
		}

		if (curvaAtiva) {
			const tempoViagemS = Math.max(0, (agora - inicioViagemMs) / 1000);
			if (tempoViagemS >= curvaAtiva.duracaoS) {
				concluirViagem();
			} else {
				const st = curvaAtiva.avaliar(tempoViagemS);
				poseAtual.posicao.copy(st.posicao);
				poseAtual.alvo.copy(st.alvo);
				poseAtual.fovGraus = st.fovGraus;
				velPosAtual.copy(st.velPos);
				velAlvoAtual.copy(st.velAlvo);
				aplicarCameraPose(poseAtual);
			}
			renderizarCenaP2();
			atualizarTooltip();
			return;
		}

		// Amortecimento independente da taxa de quadros do olhar no Quarto
		if (nivelAtual === 'quarto') {
			const alvoYaw = aplicarLimiteMacio(yawAlvoRaw, LIMITE_YAW_GRAUS);
			const alvoPitch = aplicarLimiteMacio(pitchAlvoRaw, LIMITE_PITCH_GRAUS);
			const k = 1 - Math.exp(-dtS * 9.5);
			const dYaw = alvoYaw - yawAtualGraus;
			const dPitch = alvoPitch - pitchAtualGraus;
			if (Math.abs(dYaw) > 1e-4 || Math.abs(dPitch) > 1e-4) {
				yawAtualGraus += dYaw * k;
				pitchAtualGraus += dPitch * k;
				const poseBase = obterPoseChegadaP2(largura, altura, dpr);
				poseAtual = aplicarOlharNaChegada(poseBase, yawAtualGraus, pitchAtualGraus);
				aplicarCameraPose(poseAtual);
				const central = calcularObraMaisCentralNoQuadro();
				if (central && central !== obraEnquadrada) {
					obraEnquadrada = central;
					atualizarUi();
				}
			}
		}

		renderizarCenaP2();
		atualizarTooltip();
	};

	// === 5. Raycast (Vitrines + Porta "Contato"; Janela e recortes NUNCA reagem) ===
	const testarAlvoNaTela = (
		clientX: number,
		clientY: number,
	): { tipo: 'vitrine'; obraId: IdObra } | { tipo: 'porta' } | null => {
		const rect = canvas.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return null;
		ndcPtr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
		ndcPtr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
		raycaster.setFromCamera(ndcPtr, cenaP1.cameraPersp);

		const alvos: THREE.Object3D[] = [
			...vitrines.obterAtivas().map((a) => a.hitbox),
			vitrines.porta.hitbox,
		];
		const hits = raycaster.intersectObjects(alvos, false);
		if (hits.length === 0) return null;
		const ud = hits[0].object.userData;
		if (ud.tipoAlvo === 'vitrine' && ud.obraId) {
			return { tipo: 'vitrine', obraId: ud.obraId as IdObra };
		}
		if (ud.tipoAlvo === 'porta') {
			return { tipo: 'porta' };
		}
		return null;
	};

	// === 6. Eventos de ponteiro, toque, roda, teclado e histórico ===
	const estaNaUi = (target: EventTarget | null): boolean => {
		if (!(target instanceof Node)) return false;
		return Boolean(
			navMenu?.contains(target) ||
				painelComp?.contains(target) ||
				barraMovel?.contains(target) ||
				btnVoltar?.contains(target),
		);
	};

	palco.addEventListener('pointerdown', (ev) => {
		if (estaNaUi(ev.target)) return;
		ponteirosAtivos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

		// Preserva pinça de zoom nativa com 2 dedos
		if (ponteirosAtivos.size >= 2) {
			pincaEmAndamento = true;
			arrastoId = null;
			arrastoMoveu = false;
			return;
		}

		if (!entradaConcluida) {
			arrastoId = ev.pointerId;
			arrastoInicioX = ev.clientX;
			arrastoInicioY = ev.clientY;
			arrastoMoveu = false;
			return;
		}

		pincaEmAndamento = false;
		arrastoId = ev.pointerId;
		arrastoInicioX = ev.clientX;
		arrastoInicioY = ev.clientY;
		arrastoUltimoX = ev.clientX;
		arrastoUltimoY = ev.clientY;
		arrastoMoveu = false;
	});

	palco.addEventListener('pointermove', (ev) => {
		if (ponteirosAtivos.has(ev.pointerId)) {
			ponteirosAtivos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
		}
		if (pincaEmAndamento || ponteirosAtivos.size >= 2) return;

		if (arrastoId === ev.pointerId && entradaConcluida && !cameraTopoAtiva) {
			const dxTot = ev.clientX - arrastoInicioX;
			const dyTot = ev.clientY - arrastoInicioY;
			if (Math.hypot(dxTot, dyTot) > 8) arrastoMoveu = true;

			// No computador em visão geral: arrastar olha em volta com limites macios
			if (ev.pointerType !== 'touch' && nivelAtual === 'quarto' && !curvaAtiva) {
				const dx = ev.clientX - arrastoUltimoX;
				const dy = ev.clientY - arrastoUltimoY;
				// Amortecimento adicional quando já perto da borda
				const resistX = 1 - 0.65 * Math.min(1, Math.abs(yawAlvoRaw) / (LIMITE_YAW_GRAUS * 1.15));
				const resistY =
					1 - 0.65 * Math.min(1, Math.abs(pitchAlvoRaw) / (LIMITE_PITCH_GRAUS * 1.15));
				yawAlvoRaw = THREE.MathUtils.clamp(
					yawAlvoRaw + dx * 0.14 * resistX,
					-LIMITE_YAW_GRAUS * 1.35,
					LIMITE_YAW_GRAUS * 1.35,
				);
				pitchAlvoRaw = THREE.MathUtils.clamp(
					pitchAlvoRaw + dy * 0.09 * resistY,
					-LIMITE_PITCH_GRAUS * 1.35,
					LIMITE_PITCH_GRAUS * 1.35,
				);
			}
			arrastoUltimoX = ev.clientX;
			arrastoUltimoY = ev.clientY;
			return;
		}

		// Hover com mouse (apenas quando não está arrastando)
		if (ev.pointerType !== 'touch' && entradaConcluida && !cameraTopoAtiva && !estaNaUi(ev.target)) {
			const hit = testarAlvoNaTela(ev.clientX, ev.clientY);
			const novoHover = hit?.tipo === 'vitrine' ? hit.obraId : null;
			const novaPorta = hit?.tipo === 'porta';
			if (novoHover !== obraHover) {
				obraHover = novoHover;
				vitrines.definirDestaqueObra(obraHover ?? obraFocoTeclado);
			}
			vitrines.porta.definirHover(novaPorta);
			palco.style.cursor = novoHover || novaPorta ? 'pointer' : nivelAtual === 'quarto' ? 'grab' : 'default';
			atualizarTooltip();
		}
	});

	const encerrarPonteiro = (ev: PointerEvent, cancelado: boolean): void => {
		ponteirosAtivos.delete(ev.pointerId);
		if (ponteirosAtivos.size === 0) {
			pincaEmAndamento = false;
		}
		if (arrastoId !== ev.pointerId) return;
		arrastoId = null;

		if (cancelado || pincaEmAndamento) {
			arrastoMoveu = false;
			return;
		}

		const dxTot = ev.clientX - arrastoInicioX;
		const dyTot = ev.clientY - arrastoInicioY;

		// Clique/toque durante a entrada pula imediatamente
		if (!entradaConcluida) {
			if (Math.hypot(dxTot, dyTot) <= 18) {
				void pularEntrada();
			}
			return;
		}

		if (cameraTopoAtiva) return;

		// Toque: arrastar para o lado troca de Obra
		if (ev.pointerType === 'touch' && Math.abs(dxTot) > 36 && Math.abs(dxTot) > Math.abs(dyTot) * 1.2) {
			const dir: 1 | -1 = dxTot < 0 ? 1 : -1;
			void trocarObraPorDirecao(dir, true);
			return;
		}

		// Clique ou toque simples (sem arrasto)
		if (!arrastoMoveu && Math.hypot(dxTot, dyTot) <= 14) {
			const hit = testarAlvoNaTela(ev.clientX, ev.clientY);
			if (hit?.tipo === 'vitrine') {
				void navegarParaObra(hit.obraId, false, true);
			}
			// Porta "Contato" reage ao passar, mas não leva a lugar nenhum; janela e recortes não reagem.
		}
	};

	palco.addEventListener('pointerup', (ev) => encerrarPonteiro(ev, false));
	palco.addEventListener('pointercancel', (ev) => encerrarPonteiro(ev, true));

	// Roda do mouse: um gesto = uma Obra, trava até a câmera assentar
	palco.addEventListener(
		'wheel',
		(ev) => {
			if (!entradaConcluida || cameraTopoAtiva || estaNaUi(ev.target)) return;
			ev.preventDefault();
			const agora = performance.now();
			if (curvaAtiva || esmaecimentoAtivo || agora < bloqueioRodaAteMs) return;
			const mag = Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) ? ev.deltaY : ev.deltaX;
			if (Math.abs(mag) < 12) return;
			bloqueioRodaAteMs = agora + 1200;
			const dir: 1 | -1 = mag > 0 ? 1 : -1;
			void trocarObraPorDirecao(dir, false);
		},
		{ passive: false },
	);

	// Teclado: setas trocam Obra, Enter aproxima, Esc volta um nível (ou pula entrada)
	window.addEventListener('keydown', (ev) => {
		if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
		if (!entradaConcluida) {
			if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') {
				ev.preventDefault();
				void pularEntrada();
			}
			return;
		}
		if (cameraTopoAtiva) return;

		if (ev.key === 'Escape') {
			if (menuAbertoMovel) {
				menuAbertoMovel = false;
				atualizarUi();
				return;
			}
			if (nivelAtual === 'obra') {
				ev.preventDefault();
				void voltarAoQuarto(false, false);
			}
		} else if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
			ev.preventDefault();
			void trocarObraPorDirecao(1, false);
		} else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
			ev.preventDefault();
			void trocarObraPorDirecao(-1, false);
		} else if (ev.key === 'Enter' && !(ev.target instanceof HTMLButtonElement)) {
			const alvo = obraFocoTeclado ?? obraHover ?? obraEnquadrada;
			if (nivelAtual === 'quarto' && alvo) {
				ev.preventDefault();
				void navegarParaObra(alvo, false, true);
			}
		}
	});

	// Voltar do navegador (um nível por vez)
	window.addEventListener('popstate', (ev) => {
		if (!entradaConcluida) return;
		const st = ev.state as { nivel?: 'quarto' | 'obra'; obra?: IdObra } | null;
		if (st?.nivel === 'obra' && st.obra && vitrines.instancias[st.obra]?.visivel) {
			void navegarParaObra(st.obra, false, false);
		} else {
			void voltarAoQuarto(false, true);
		}
	});

	// Botões de UI
	btnVoltar?.addEventListener('click', () => {
		void voltarAoQuarto(false, false);
	});
	btnMenuToggle?.addEventListener('click', () => {
		menuAbertoMovel = !menuAbertoMovel;
		atualizarUi();
	});
	btnAnt?.addEventListener('click', () => {
		void trocarObraPorDirecao(-1, nivelAtual === 'quarto' && ehRetrato());
	});
	btnProx?.addEventListener('click', () => {
		void trocarObraPorDirecao(1, nivelAtual === 'quarto' && ehRetrato());
	});
	btnNomeEnquadrada?.addEventListener('click', () => {
		if (nivelAtual === 'quarto' && obraEnquadrada) {
			void navegarParaObra(obraEnquadrada, false, true);
		}
	});
	for (const btn of btnsComp) {
		btn.addEventListener('click', () => {
			const id = btn.dataset.p2Comp as IdComposicao;
			if (id in COMPOSICOES_P2) {
				compAtual = id;
				aplicarLayoutEAtualizar(true);
				atualizarUrlSemHistorico();
				anunciar(`Composição ${COMPOSICOES_P2[id].titulo}`);
			}
		});
	}
	btnFuturas?.addEventListener('click', () => {
		futurasAtivas = !futurasAtivas;
		aplicarLayoutEAtualizar(true);
		atualizarUrlSemHistorico();
		anunciar(futurasAtivas ? 'Mostrando 7 Vitrines' : 'Mostrando 4 Obras de lançamento');
	});
	btnBase?.addEventListener('click', () => {
		baseAtual = baseAtual === 'pedestal' ? 'baixa' : 'pedestal';
		aplicarLayoutEAtualizar(true);
		atualizarUrlSemHistorico();
		anunciar(baseAtual === 'pedestal' ? 'Base com pedestal' : 'Base baixa no piso');
	});

	// === 7. Redimensionamento ===
	const redimensionar = (): void => {
		largura = Math.max(1, palco.clientWidth || window.innerWidth);
		altura = Math.max(1, palco.clientHeight || window.innerHeight);
		dpr = Math.min(window.devicePixelRatio || 1, 3);

		if (!entradaConcluida) {
			cenaP1.redimensionar(largura, altura, dpr, true);
			return;
		}
		cenaP1.redimensionar(largura, altura, dpr, false);
		if (nivelAtual === 'obra' && obraAtual && vitrines.instancias[obraAtual]?.visivel) {
			poseAtual = calcularPoseAproximacaoObra(
				vitrines.instancias[obraAtual],
				largura,
				altura,
				vitrines.obterAtivas(),
			);
		} else {
			const poseBase = obterPoseChegadaP2(largura, altura, dpr);
			poseAtual = aplicarOlharNaChegada(poseBase, yawAtualGraus, pitchAtualGraus);
		}
		aplicarCameraPose(poseAtual);
		renderizarCenaP2();
		atualizarUi();
	};

	const observer = new ResizeObserver(() => redimensionar());
	observer.observe(palco);
	window.addEventListener('resize', redimensionar);

	// === 8. Inicialização ===
	window.history.replaceState({ nivel: 'quarto', obra: null }, '', window.location.href);
	vitrines.aplicarLayout(compAtual, futurasAtivas, baseAtual, sabotagemAtual);
	sincronizarMenuHtml();

	cenaP1.redimensionar(largura, altura, dpr, true);

	if (config.semEntrada || config.cameraTopo || config.obraInicial) {
		finalizarEntrada(true);
	} else if (movimentoReduzidoAtivo()) {
		vitrines.definirVisibilidadeEntrada(0);
		cenaP1.aplicarTempo(0);
		esperaEntradaTimer = window.setTimeout(() => {
			esperaEntradaTimer = 0;
			void executarEsmaecimento(PARAMETROS_P1.duracaoReduzidoS, () => {
				finalizarEntrada(false);
			});
		}, PARAMETROS_P1.esperaInicialS * 1000);
	} else {
		vitrines.definirVisibilidadeEntrada(0);
		cenaP1.aplicarTempo(0);
		atualizarUi();
		esperaEntradaTimer = window.setTimeout(() => {
			esperaEntradaTimer = 0;
			inicioEntradaMs = performance.now();
		}, PARAMETROS_P1.esperaInicialS * 1000);
	}

	rafId = requestAnimationFrame(tick);

	// === 9. API de telemetria e gate (window.__wrP2) ===
	window.__wrP2 = {
		setComp: (comp) => {
			compAtual = comp;
			if (nivelAtual === 'quarto') obraEnquadrada = 'tracefarm';
			aplicarLayoutEAtualizar(true);
		},
		setFuturas: (futuras) => {
			futurasAtivas = futuras;
			aplicarLayoutEAtualizar(true);
		},
		setBase: (base) => {
			baseAtual = base;
			aplicarLayoutEAtualizar(true);
		},
		setCameraTopo: (ativo) => {
			cameraTopoAtiva = ativo;
			if (!ativo) {
				cenaP1.definirModoCamera('persp');
				aplicarCameraPose(poseAtual);
			}
			renderizarCenaP2();
			atualizarUi();
		},
		setSabotagem: (modo) => {
			sabotagemAtual = modo;
			aplicarLayoutEAtualizar(false);
		},
		setDoorHover: (ativo) => {
			vitrines.porta.definirHover(ativo);
			const lim = cenaP1.obterLimitesPortaJanela();
			vitrines.porta.atualizar(1.0, lim.bMin, lim.zPortaCentro, 1);
			renderizarCenaP2();
			atualizarTooltip();
		},
		irParaObra: (obraId, imediato = false) => navegarParaObra(obraId, imediato, true),
		voltarAoQuarto: (imediato = false) => voltarAoQuarto(imediato, false),
		proximaObra: () => trocarObraPorDirecao(1, false),
		obraAnterior: () => trocarObraPorDirecao(-1, false),
		testarInterrupcao: async (obraA, obraB) => {
			await voltarAoQuarto(true, false);
			const ativas = vitrines.obterAtivas();
			const poseA = calcularPoseAproximacaoObra(vitrines.instancias[obraA], largura, altura, ativas);
			const poseB = calcularPoseAproximacaoObra(vitrines.instancias[obraB], largura, altura, ativas);
			const curvaA = planejarViagemCamera({
				origem: obterPoseChegadaP2(largura, altura, dpr),
				destino: poseA,
				ativas,
				entreObras: false,
				sabotagem: sabotagemAtual,
			});
			const viagemA = amostrarTelemetriaCurva(curvaA, 'quarto', obraA, ativas, 80);

			// Interrompe exatamente no meio (45% da viagem) herdando posição e velocidade
			const meio = curvaA.avaliar(curvaA.duracaoS * 0.45);
			const curvaB = planejarViagemCamera({
				origem: {
					posicao: meio.posicao.clone(),
					alvo: meio.alvo.clone(),
					fovGraus: meio.fovGraus,
				},
				destino: poseB,
				velInicioPos: meio.velPos.clone(),
				velInicioAlvo: meio.velAlvo.clone(),
				ativas,
				entreObras: true,
				sabotagem: sabotagemAtual,
			});
			const inicioB = curvaB.avaliar(0);
			const saltoPos = inicioB.posicao.distanceTo(meio.posicao);
			const saltoVel = inicioB.velPos.distanceTo(meio.velPos);
			const viagemInterrompidaB = amostrarTelemetriaCurva(
				curvaB,
				`${obraA}@45%`,
				obraB,
				ativas,
				80,
			);
			return {
				viagemA,
				viagemInterrompidaB,
				saltoPosicaoU: Number(saltoPos.toFixed(6)),
				saltoVelocidadeU: Number(saltoVel.toFixed(6)),
				semTrancoOk: saltoPos < 1e-4 && saltoVel < 0.02 && viagemInterrompidaB.passouFolga025m,
			};
		},
		amostrarTodasViagens: () => {
			const ativas = vitrines.obterAtivas();
			const poseChegada = obterPoseChegadaP2(largura, altura, dpr);
			const posesObra = new Map<IdObra, PoseCameraP2>();
			for (const inst of ativas) {
				posesObra.set(
					inst.obra.id,
					calcularPoseAproximacaoObra(inst, largura, altura, ativas),
				);
			}

			const viagens: ResultadoTelemetriaViagem[] = [];
			// 1. Chegada → cada Obra e cada Obra → volta ao Quarto
			for (const inst of ativas) {
				const pObra = posesObra.get(inst.obra.id)!;
				const cIda = planejarViagemCamera({
					origem: poseChegada,
					destino: pObra,
					ativas,
					entreObras: false,
					sabotagem: sabotagemAtual,
				});
				viagens.push(amostrarTelemetriaCurva(cIda, 'quarto', inst.obra.id, ativas, 80));

				const cVolta = planejarViagemCamera({
					origem: pObra,
					destino: poseChegada,
					ativas,
					entreObras: false,
					sabotagem: sabotagemAtual,
				});
				viagens.push(amostrarTelemetriaCurva(cVolta, inst.obra.id, 'quarto', ativas, 80));
			}

			// 2. Cada Obra → seguinte (ciclo completo, nos dois sentidos)
			for (let i = 0; i < ativas.length; i++) {
				const a = ativas[i];
				const b = ativas[(i + 1) % ativas.length];
				const cAB = planejarViagemCamera({
					origem: posesObra.get(a.obra.id)!,
					destino: posesObra.get(b.obra.id)!,
					ativas,
					entreObras: true,
					sabotagem: sabotagemAtual,
				});
				viagens.push(amostrarTelemetriaCurva(cAB, a.obra.id, b.obra.id, ativas, 80));
			}

			let folgaMinGlobal = Infinity;
			for (const v of viagens) {
				if (v.folgaMinimaMetros < folgaMinGlobal) folgaMinGlobal = v.folgaMinimaMetros;
			}
			return {
				viagens,
				folgaMinimaGlobalMetros: Number(folgaMinGlobal.toFixed(3)),
				todasPassaram: viagens.every((v) => v.passouFolga025m),
			};
		},
		medirChegada: () => {
			renderizarCenaP2();
			const lim = cenaP1.obterLimitesPortaJanela();
			return medirChegadaP2({
				camera: cenaP1.cameraPersp,
				ativas: vitrines.obterAtivas(),
				direcaoSol: cenaP1.luz.direcaoNormalizada,
				zPortaCentro: lim.zPortaCentro,
				xJanelaCentro: lim.xJanelaCentro,
				largura,
				altura,
				renderer: cenaP1.renderer,
			});
		},
		medirEnquadramentoAtual: () => {
			if (!obraAtual || !vitrines.instancias[obraAtual]?.visivel) return null;
			return medirEnquadramentoObra({
				camera: cenaP1.cameraPersp,
				inst: vitrines.instancias[obraAtual],
				ativas: vitrines.obterAtivas(),
				largura,
				altura,
			});
		},
		medirQuadroUnico: () => {
			renderizarCenaP2();
		},
		pularEntrada,
		getState: () => ({
			comp: compAtual,
			futuras: futurasAtivas,
			base: baseAtual,
			sabotagem: sabotagemAtual,
			cameraTopo: cameraTopoAtiva,
			entradaConcluida,
			nivel: nivelAtual,
			obraAtual,
			obraEnquadrada,
			emViagem: curvaAtiva !== null,
			movimentoReduzido: movimentoReduzidoAtivo(),
			cameraMoveuEmReduzido,
			portaHover: vitrines.porta.estaHover(),
			yawOffsetGraus: Number(yawAtualGraus.toFixed(2)),
			pitchOffsetGraus: Number(pitchAtualGraus.toFixed(2)),
			drawCalls: cenaP1.renderer.info.render.calls,
			obrasAtivas: vitrines.obterAtivas().map((a) => a.obra.id),
		}),
	};

	document.documentElement.dataset.p2Pronto = '1';

	window.addEventListener('beforeunload', () => {
		if (rafId) cancelAnimationFrame(rafId);
		if (esperaEntradaTimer) window.clearTimeout(esperaEntradaTimer);
		observer.disconnect();
		vitrines.destruir();
		cenaP1.destruir();
	});
}
