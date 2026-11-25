import * as THREE from 'three';
import { AZIMUTE_RAD } from '../../splash/cena/constantes';
import type { InstanciaQuarto } from '../quarto';
import type { IdObra, InstanciaVitrine } from '../vitrines';
import { criarControladorGestos } from './gestos';
import { criarControladorHistorico } from './historico';
import { criarControladorInterface } from './interface';
import {
	aplicarLimiteMacio,
	aplicarOlharNaChegadaEm,
	calcularObraMaisCentralNoQuadro,
	calcularPoseAproximacaoObra,
	escolherVitrinePorRaio,
	LIMITE_PITCH_GRAUS,
	LIMITE_YAW_GRAUS,
	obterPoseChegada,
} from './poses';
import { criarControladorTeclado } from './teclado';
import type {
	ControladorNavegacaoQuarto,
	CurvaViagemCamera,
	EstadoAvaliadoViagem,
	EstadoNavegacaoQuarto,
	GestoPendentePreCarga,
	ModoSabotagemNavegacao,
	NivelQuarto,
	OpcoesNavegacaoQuarto,
	PonteiroPreCarga,
	PoseCameraNavegacao,
} from './tipos';
import { planejarViagemCamera } from './viagem';

export type {
	AreaUtilQuarto,
	ControladorNavegacaoQuarto,
	CurvaViagemCamera,
	EstadoNavegacaoQuarto,
	GestoPendentePreCarga,
	MedidaEnquadramentoObra,
	ModoSabotagemNavegacao,
	NivelQuarto,
	OpcoesNavegacaoQuarto,
	PoseCameraNavegacao,
	ResumoViagemCamera,
} from './tipos';

const LIMIAR_ASSENTO_GRAUS = 1e-3;
const DURACAO_ESMAECIMENTO_S = 0.22;

/**
 * Cria o controlador completo da navegação guiada no Quarto:
 * - Zero desenhos quando a câmera está assentada (RAF sob demanda);
 * - Zero alocações por quadro durante o movimento (vetores reaproveitados);
 * - Histórico limpo, teclado/leitor de tela na lista única, gestos de computador e celular.
 */
export function criarNavegacaoQuarto(
	quarto: InstanciaQuarto,
	opcoes?: OpcoesNavegacaoQuarto,
): ControladorNavegacaoQuarto | null {
	const vitrines = quarto.vitrines;
	if (!vitrines) return null;

	const ui = criarControladorInterface({
		aoVoltar: (porTeclado) => {
			const obraAnterior = obraAtual ?? obraEnquadrada;
			void voltarAoQuarto();
			if (porTeclado) teclado.focarObra(obraAnterior);
		},
		aoTrocar: (dir) => {
			void trocarObra(dir, true);
		},
		aoNome: () => {
			if (nivelAtual === 'obra' && obraAtual) acionarEntrar(obraAtual);
			else if (obraEnquadrada) void aproximarObraInterna(obraEnquadrada, false, true);
		},
		aoViewport: () => {
			reaplicarLayoutAtual();
		},
	});
	if (!ui) return null;

	let aoEntrarCb = opcoes?.aoEntrar;
	const aoEnquadrarCb = opcoes?.aoEnquadrar;
	const movimentoReduzido =
		Boolean(opcoes?.movimentoReduzido) ||
		(typeof window.matchMedia === 'function' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches);

	let destruida = false;
	let pausada = false;
	let ultimaObraPrebuscada: IdObra | null = null;
	const notificarEnquadrada = (id: IdObra | null): void => {
		if (!id || id === ultimaObraPrebuscada) return;
		ultimaObraPrebuscada = id;
		aoEnquadrarCb?.(id);
	};
	let nivelAtual: NivelQuarto = 'quarto';
	let obraAtual: IdObra | null = null;
	let obraEnquadrada: IdObra | null = null;
	let obraHover: IdObra | null = null;
	let obraFocoTeclado: IdObra | null = null;
	let ultimoEntrarObra: IdObra | null = null;
	let contagemEntrar = 0;

	let sabotagemAtual: ModoSabotagemNavegacao = 'nenhuma';
	let ultimaCurvaPlanejada: CurvaViagemCamera | null = null;
	let ultimoParViagem: { origemId: string; destinoId: string } = { origemId: 'quarto', destinoId: 'quarto' };
	const cachePosesObra = new Map<string, PoseCameraNavegacao>();

	// Cache de dimensões e lista ativa (sem alocações no laço de quadro)
	let stQuarto = quarto.obterEstado();
	let larguraAtual = stQuarto.largura;
	let alturaAtual = stQuarto.altura;
	let dprAtual = stQuarto.dpr;
	let ativasCache: InstanciaVitrine[] = vitrines.obterAtivas();

	// Vetores reaproveitados pelo laço de quadro (0 alocações por quadro)
	const poseBaseChegada: PoseCameraNavegacao = obterPoseChegada(larguraAtual, alturaAtual, dprAtual);
	const poseAtual: PoseCameraNavegacao = {
		posicao: poseBaseChegada.posicao.clone(),
		alvo: poseBaseChegada.alvo.clone(),
		fovGraus: poseBaseChegada.fovGraus,
	};
	const velPosAtual = new THREE.Vector3();
	const velAlvoAtual = new THREE.Vector3();
	const estadoAvalScratch: EstadoAvaliadoViagem = {
		posicao: new THREE.Vector3(),
		alvo: new THREE.Vector3(),
		velPos: new THREE.Vector3(),
		velAlvo: new THREE.Vector3(),
		fovGraus: poseAtual.fovGraus,
	};
	const dirEnquadrarTmp = new THREE.Vector3();

	// Olhar no Quarto (arrastar no computador / enquadrar no celular)
	let yawAlvoRaw = 0;
	let pitchAlvoRaw = 0;
	let yawAtualGraus = 0;
	let pitchAtualGraus = 0;
	let arrastandoOlhar = false;

	// Estado de viagem e laço sob demanda
	let curvaAtiva: CurvaViagemCamera | null = null;
	let inicioViagemMs = 0;
	let destinoViagemNivel: NivelQuarto = 'quarto';
	let destinoViagemObra: IdObra | null = null;
	let emEsmaecimento = false;
	let rafId = 0;
	let ultimoTickMs = 0;
	let pausadoEmMs = 0;
	let resolverViagemAtual: (() => void) | null = null;
	let pendenteVoltarPopstate: (() => void) | null = null;

	const copiarPose = (destino: PoseCameraNavegacao, origem: PoseCameraNavegacao): void => {
		destino.posicao.copy(origem.posicao);
		destino.alvo.copy(origem.alvo);
		destino.fovGraus = origem.fovGraus;
	};

	const avaliarCurvaNaPoseAtual = (tSeg: number, copiarVel: boolean): void => {
		if (!curvaAtiva) return;
		curvaAtiva.avaliarEm(tSeg, estadoAvalScratch);
		copiarPose(poseAtual, estadoAvalScratch);
		if (copiarVel) {
			velPosAtual.copy(estadoAvalScratch.velPos);
			velAlvoAtual.copy(estadoAvalScratch.velAlvo);
		} else {
			velPosAtual.set(0, 0, 0);
			velAlvoAtual.set(0, 0, 0);
		}
	};

	const aplicarPoseNaCamera = (pose: PoseCameraNavegacao): void => {
		const cam = quarto.camera;
		cam.fov = pose.fovGraus;
		cam.aspect = Math.max(0.25, larguraAtual / Math.max(1, alturaAtual));
		cam.near = 0.015;
		cam.far = 12;
		cam.position.copy(pose.posicao);
		cam.lookAt(pose.alvo);
		cam.clearViewOffset();
		cam.updateMatrixWorld(true);
		cam.updateProjectionMatrix();
	};

	const desenharUmQuadro = (): void => {
		if (destruida || pausada || document.hidden) return;
		quarto.palco.desenharAgora();
	};

	const obterPoseAproximacaoEmCache = (inst: InstanciaVitrine): PoseCameraNavegacao => {
		const areaUtil = ui.areaUtil(larguraAtual, alturaAtual);
		const chave = `${inst.spec.id}|${larguraAtual}x${alturaAtual}|${areaUtil.topoPx}:${areaUtil.alturaPx}|${ativasCache.length}`;
		const emCache = cachePosesObra.get(chave);
		if (emCache) return emCache;
		const calculada = calcularPoseAproximacaoObra(inst, areaUtil, ativasCache);
		cachePosesObra.set(chave, calculada);
		return calculada;
	};

	const obterInstanciaObra = (id: IdObra | null): InstanciaVitrine | null => {
		const inst = id ? vitrines.instancias[id] : null;
		return inst?.visivel ? inst : null;
	};

	const estadoUiScratch: Parameters<typeof ui.atualizar>[0] = {
		nivel: nivelAtual,
		atual: null,
		enq: null,
		etiqueta: null,
		foco: false,
		viagem: false,
		cam: quarto.camera,
		w: larguraAtual,
		h: alturaAtual,
	};

	const sincronizarUi = (): void => {
		estadoUiScratch.nivel = nivelAtual;
		estadoUiScratch.atual = obterInstanciaObra(obraAtual);
		estadoUiScratch.enq = obterInstanciaObra(obraEnquadrada);
		estadoUiScratch.etiqueta = obterInstanciaObra(obraFocoTeclado ?? obraHover);
		estadoUiScratch.foco = obraFocoTeclado !== null;
		estadoUiScratch.viagem = curvaAtiva !== null || emEsmaecimento;
		estadoUiScratch.cam = quarto.camera;
		estadoUiScratch.w = larguraAtual;
		estadoUiScratch.h = alturaAtual;
		ui.atualizar(estadoUiScratch);
	};

	const sincronizarDestaque3d = (): void => {
		const alvoDestaque =
			nivelAtual === 'quarto' && curvaAtiva === null && !emEsmaecimento
				? (obraFocoTeclado ?? obraHover)
				: null;
		if (vitrines.definirDestaque(alvoDestaque)) {
			desenharUmQuadro();
		}
	};

	const pararLaco = (): void => {
		if (rafId !== 0) {
			window.cancelAnimationFrame(rafId);
			rafId = 0;
		}
	};

	const precisaContinuarLaco = (): boolean => {
		if (sabotagemAtual === 'laco-nao-para') return true;
		if (curvaAtiva !== null) return true;
		if (nivelAtual === 'quarto') {
			const alvoYaw = aplicarLimiteMacio(yawAlvoRaw, LIMITE_YAW_GRAUS);
			const alvoPitch = aplicarLimiteMacio(pitchAlvoRaw, LIMITE_PITCH_GRAUS);
			if (
				arrastandoOlhar ||
				Math.abs(alvoYaw - yawAtualGraus) > LIMIAR_ASSENTO_GRAUS ||
				Math.abs(alvoPitch - pitchAtualGraus) > LIMIAR_ASSENTO_GRAUS
			) {
				return true;
			}
		}
		return false;
	};

	const agendarQuadro = (): void => {
		if (destruida || pausada || document.hidden || rafId !== 0) return;
		ultimoTickMs = performance.now();
		rafId = window.requestAnimationFrame(tick);
	};

	const aplicarEstadoDestino = (novoNivel: NivelQuarto, novaObra: IdObra | null): void => {
		nivelAtual = novoNivel;
		obraAtual = novaObra;
		obraEnquadrada = novaObra ?? ativasCache[0]?.spec.id ?? null;
	};

	const concluirEstadoAssentado = (): void => {
		aplicarPoseNaCamera(poseAtual);
		desenharUmQuadro();
		gestos.assentou();
		sincronizarDestaque3d();
		sincronizarUi();
	};

	const concluirViagem = (): void => {
		if (!curvaAtiva) return;
		avaliarCurvaNaPoseAtual(curvaAtiva.duracaoS, false);
		curvaAtiva = null;
		aplicarEstadoDestino(destinoViagemNivel, destinoViagemObra);
		concluirEstadoAssentado();

		const cb = resolverViagemAtual;
		resolverViagemAtual = null;
		cb?.();

		if (pendenteVoltarPopstate) {
			const cbPop = pendenteVoltarPopstate;
			pendenteVoltarPopstate = null;
			cbPop();
		}
	};

	const tick = (agora: number): void => {
		rafId = 0;
		if (destruida || pausada || document.hidden) return;

		const dtS = Math.min(0.05, Math.max(0.001, (agora - ultimoTickMs) / 1000));
		ultimoTickMs = agora;

		if (curvaAtiva) {
			const tViagemS = Math.max(0, (agora - inicioViagemMs) / 1000);
			if (tViagemS >= curvaAtiva.duracaoS) {
				concluirViagem();
				if (precisaContinuarLaco()) agendarQuadro();
				return;
			}
			avaliarCurvaNaPoseAtual(tViagemS, true);
			aplicarPoseNaCamera(poseAtual);
			desenharUmQuadro();
			rafId = window.requestAnimationFrame(tick);
			return;
		}

		if (nivelAtual === 'quarto') {
			const alvoYaw = aplicarLimiteMacio(yawAlvoRaw, LIMITE_YAW_GRAUS);
			const alvoPitch = aplicarLimiteMacio(pitchAlvoRaw, LIMITE_PITCH_GRAUS);
			const dYaw = alvoYaw - yawAtualGraus;
			const dPitch = alvoPitch - pitchAtualGraus;

			if (Math.abs(dYaw) > LIMIAR_ASSENTO_GRAUS || Math.abs(dPitch) > LIMIAR_ASSENTO_GRAUS) {
				const k = 1 - Math.exp(-dtS * 9.5);
				yawAtualGraus += dYaw * k;
				pitchAtualGraus += dPitch * k;
				aplicarOlharNaChegadaEm(poseBaseChegada, yawAtualGraus, pitchAtualGraus, poseAtual);
				aplicarPoseNaCamera(poseAtual);
				desenharUmQuadro();

				const central = calcularObraMaisCentralNoQuadro(quarto.camera, ativasCache);
				const mudouCentral = Boolean(central && central !== obraEnquadrada);
				if (mudouCentral && central) {
					obraEnquadrada = central;
				}
				if (mudouCentral || obraFocoTeclado !== null || obraHover !== null) {
					sincronizarUi();
				}
				rafId = window.requestAnimationFrame(tick);
				return;
			}

			// Assentou no alvo exato
			if (yawAtualGraus !== alvoYaw || pitchAtualGraus !== alvoPitch) {
				yawAtualGraus = alvoYaw;
				pitchAtualGraus = alvoPitch;
				aplicarOlharNaChegadaEm(poseBaseChegada, yawAtualGraus, pitchAtualGraus, poseAtual);
				aplicarPoseNaCamera(poseAtual);
				desenharUmQuadro();
				sincronizarUi();
			}

			if (arrastandoOlhar) {
				rafId = window.requestAnimationFrame(tick);
				return;
			}
		}

		// Sabotagem do gate: laço infinito mesmo com câmera assentada
		if (sabotagemAtual === 'laco-nao-para') {
			desenharUmQuadro();
			rafId = window.requestAnimationFrame(tick);
		}
	};

	const cancelarViagemEmCurso = (): void => {
		if (resolverViagemAtual) {
			const cb = resolverViagemAtual;
			resolverViagemAtual = null;
			cb();
		}
		curvaAtiva = null;
	};

	const iniciarViagemPara = (
		destino: PoseCameraNavegacao,
		novoNivel: NivelQuarto,
		novaObra: IdObra | null,
		entreObras: boolean,
		imediato: boolean,
		duracaoForcadaS?: number,
	): Promise<void> => {
		// Atualiza pose e velocidade atuais se estiver interrompendo no meio da curva
		if (curvaAtiva) {
			const tAtual = Math.max(0, Math.min(curvaAtiva.duracaoS, (performance.now() - inicioViagemMs) / 1000));
			avaliarCurvaNaPoseAtual(tAtual, true);
		}

		const origemId = nivelAtual === 'obra' && obraAtual ? obraAtual : 'quarto';
		const destinoId = novoNivel === 'obra' && novaObra ? novaObra : 'quarto';

		const curva = planejarViagemCamera({
			origem: poseAtual,
			destino,
			velInicioPos: velPosAtual,
			velInicioAlvo: velAlvoAtual,
			ativas: ativasCache,
			entreObras,
			duracaoForcadaS,
			sabotagem: sabotagemAtual,
		});
		ultimaCurvaPlanejada = curva;
		ultimoParViagem = { origemId, destinoId };

		cancelarViagemEmCurso();
		ui.cancelarFade(quarto.palco.canvas);
		emEsmaecimento = false;
		yawAlvoRaw = 0;
		pitchAlvoRaw = 0;
		yawAtualGraus = 0;
		pitchAtualGraus = 0;
		arrastandoOlhar = false;
		obraHover = null;

		if (imediato) {
			pararLaco();
			copiarPose(poseAtual, destino);
			velPosAtual.set(0, 0, 0);
			velAlvoAtual.set(0, 0, 0);
			aplicarEstadoDestino(novoNivel, novaObra);
			concluirEstadoAssentado();
			if (sabotagemAtual === 'laco-nao-para') agendarQuadro();
			return Promise.resolve();
		}

		// Movimento reduzido: sem viagem de câmera, troca por esmaecimento calmo
		if (movimentoReduzido) {
			pararLaco();
			emEsmaecimento = true;
			aplicarEstadoDestino(novoNivel, novaObra);
			sincronizarDestaque3d();
			sincronizarUi();

			return ui
				.esmaecer(quarto.palco.canvas, DURACAO_ESMAECIMENTO_S, () => {
					copiarPose(poseAtual, destino);
					velPosAtual.set(0, 0, 0);
					velAlvoAtual.set(0, 0, 0);
					aplicarPoseNaCamera(poseAtual);
					desenharUmQuadro();
				})
				.then(() => {
					emEsmaecimento = false;
					gestos.assentou();
					sincronizarDestaque3d();
					sincronizarUi();
					if (sabotagemAtual === 'laco-nao-para') agendarQuadro();
				});
		}

		curvaAtiva = curva;
		inicioViagemMs = performance.now();
		destinoViagemNivel = novoNivel;
		destinoViagemObra = novaObra;
		aplicarEstadoDestino(novoNivel, novaObra);
		sincronizarDestaque3d();
		sincronizarUi();
		agendarQuadro();

		return new Promise<void>((resolve) => {
			resolverViagemAtual = resolve;
		});
	};

	const acionarEntrar = (obraId: IdObra): void => {
		ultimoEntrarObra = obraId;
		contagemEntrar++;
		aoEntrarCb?.(obraId);
	};

	const aproximarObraInterna = (
		obraId: IdObra,
		imediato: boolean,
		atualizarHistorico: boolean,
	): Promise<void> => {
		if (destruida || pausada) return Promise.resolve();
		const inst = obterInstanciaObra(obraId);
		if (!inst) return Promise.resolve();
		notificarEnquadrada(obraId);

		const jaEstavaEmObra = nivelAtual === 'obra' && obraAtual !== null;
		const entreObras = jaEstavaEmObra && obraAtual !== obraId;

		if (atualizarHistorico) historico.marcarObra(obraId);

		const poseDestino = obterPoseAproximacaoEmCache(inst);
		ui.anunciar(`Obra ${inst.spec.nome} aproximada. Pressione Escape para voltar ao Quarto.`);
		return iniciarViagemPara(poseDestino, 'obra', obraId, entreObras, imediato);
	};

	const executarVoltaAoQuarto = (imediato: boolean): Promise<void> => {
		if (nivelAtual === 'quarto' && !curvaAtiva && !emEsmaecimento) {
			return Promise.resolve();
		}
		obterPoseChegada(larguraAtual, alturaAtual, dprAtual, poseBaseChegada);
		ui.anunciar('Visão geral do Quarto.');
		return iniciarViagemPara(poseBaseChegada, 'quarto', null, false, imediato);
	};

	const voltarAoQuarto = (opcoesVoltar?: {
		imediato?: boolean;
	}): Promise<void> => {
		if (destruida || pausada) return Promise.resolve();
		if (nivelAtual === 'quarto' && !curvaAtiva && !emEsmaecimento) {
			return Promise.resolve();
		}

		if (sabotagemAtual === 'voltar-pula-nivel' && historico.temEntrada()) {
			historico.voltar(true);
			return Promise.resolve();
		}

		if (!opcoesVoltar?.imediato && historico.temEntrada()) {
			return new Promise<void>((resolve) => {
				pendenteVoltarPopstate = resolve;
				if (!historico.voltar(false)) {
					pendenteVoltarPopstate = null;
					void executarVoltaAoQuarto(false).then(resolve);
				}
			});
		}

		return executarVoltaAoQuarto(Boolean(opcoesVoltar?.imediato));
	};

	/**
	 * No celular em visão geral, deslizar para o lado ou tocar nas setas gira suavemente
	 * o olhar do Quarto para enquadrar outra Obra (tocar aproxima).
	 */
	const enquadrarObraNoQuartoMovel = (obraId: IdObra): void => {
		const inst = obterInstanciaObra(obraId);
		if (!inst) return;
		obraEnquadrada = obraId;
		dirEnquadrarTmp.subVectors(inst.centroMundo, poseBaseChegada.posicao);
		const yawObra = Math.atan2(-dirEnquadrarTmp.x, -dirEnquadrarTmp.z);
		let deltaYawGraus = THREE.MathUtils.radToDeg(yawObra - AZIMUTE_RAD);
		while (deltaYawGraus > 180) deltaYawGraus -= 360;
		while (deltaYawGraus < -180) deltaYawGraus += 360;
		yawAlvoRaw = THREE.MathUtils.clamp(deltaYawGraus, -LIMITE_YAW_GRAUS, LIMITE_YAW_GRAUS);
		pitchAlvoRaw = 0;

		ui.anunciar(`Obra enquadrada: ${inst.spec.nome}.`);
		if (movimentoReduzido) {
			const alvoYaw = aplicarLimiteMacio(yawAlvoRaw, LIMITE_YAW_GRAUS);
			emEsmaecimento = true;
			sincronizarUi();
			void ui
				.esmaecer(quarto.palco.canvas, DURACAO_ESMAECIMENTO_S, () => {
					yawAtualGraus = alvoYaw;
					pitchAtualGraus = 0;
					aplicarOlharNaChegadaEm(poseBaseChegada, yawAtualGraus, pitchAtualGraus, poseAtual);
					aplicarPoseNaCamera(poseAtual);
					desenharUmQuadro();
				})
				.then(() => {
					emEsmaecimento = false;
					sincronizarUi();
				});
			return;
		}
		sincronizarUi();
		agendarQuadro();
	};

	const trocarObra = (
		direcao: 1 | -1,
		permitirPanMovel: boolean,
	): Promise<void> => {
		if (destruida || pausada || ativasCache.length === 0) return Promise.resolve();
		if (
			sabotagemAtual !== 'roda-sem-trava' &&
			(curvaAtiva !== null || emEsmaecimento)
		) {
			return Promise.resolve();
		}

		if (nivelAtual === 'quarto') {
			if (permitirPanMovel && ui.ehMovel(larguraAtual, alturaAtual)) {
				const idxAtual = Math.max(
					0,
					ativasCache.findIndex((a) => a.spec.id === obraEnquadrada),
				);
				const proxIdx = (idxAtual + direcao + ativasCache.length) % ativasCache.length;
				enquadrarObraNoQuartoMovel(ativasCache[proxIdx].spec.id);
				return Promise.resolve();
			}
			const alvo =
				direcao > 0
					? ativasCache[0].spec.id
					: ativasCache[ativasCache.length - 1].spec.id;
			return aproximarObraInterna(alvo, false, true);
		}

		const idx = ativasCache.findIndex((a) => a.spec.id === obraAtual);
		const proxIdx = ((idx >= 0 ? idx : 0) + direcao + ativasCache.length) % ativasCache.length;
		return aproximarObraInterna(ativasCache[proxIdx].spec.id, false, true);
	};

	const aoAtivarObra = (obraId: IdObra): void => {
		// Gancho da Q5: com a Obra já aproximada e assentada, clicar/Enter de novo chama aoEntrar
		if (nivelAtual === 'obra' && obraAtual === obraId && curvaAtiva === null && !emEsmaecimento) {
			acionarEntrar(obraId);
			return;
		}
		void aproximarObraInterna(obraId, false, true);
	};

	const historico = criarControladorHistorico({
		aoPopState: (st) => {
			if (st.nivel === 'obra' && st.obra && obterInstanciaObra(st.obra)) {
				void aproximarObraInterna(st.obra, false, false);
			} else {
				void executarVoltaAoQuarto(false);
			}
		},
	});

	const gestos = criarControladorGestos(ui.superficie, {
		camera: () => quarto.camera,
		ativas: () => ativasCache,
		nivel: () => nivelAtual,
		emViagem: () => curvaAtiva !== null || emEsmaecimento,
		sabotagem: () => sabotagemAtual,
		aoArrastar: (dx, dy) => {
			arrastandoOlhar = true;
			const resistX = 1 - 0.65 * Math.min(1, Math.abs(yawAlvoRaw) / (LIMITE_YAW_GRAUS * 1.15));
			const resistY = 1 - 0.65 * Math.min(1, Math.abs(pitchAlvoRaw) / (LIMITE_PITCH_GRAUS * 1.15));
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
			agendarQuadro();
		},
		aoSoltarArrasto: () => {
			arrastandoOlhar = false;
		},
		aoHover: (id) => {
			if (obraHover === id) return;
			obraHover = id;
			if (id) notificarEnquadrada(id);
			sincronizarDestaque3d();
			sincronizarUi();
		},
		aoClicar: aoAtivarObra,
		aoRoda: (dir) => {
			void trocarObra(dir, false);
		},
		aoSwipe: (dir) => {
			void trocarObra(dir, true);
		},
	});

	const teclado = criarControladorTeclado(vitrines.elementoHtmlObras, {
		nivel: () => nivelAtual,
		obraAtual: () => obraAtual,
		obraEnquadrada: () => obraEnquadrada,
		obraHover: () => obraHover,
		emViagem: () => curvaAtiva !== null || emEsmaecimento,
		aoFocar: (id) => {
			if (obraFocoTeclado === id) return;
			obraFocoTeclado = id;
			if (id) {
				notificarEnquadrada(id);
				const inst = obterInstanciaObra(id);
				if (inst) ui.anunciar(`Obra ${inst.spec.nome}. Pressione Enter para aproximar.`);
			}
			sincronizarDestaque3d();
			sincronizarUi();
		},
		aoAtivar: aoAtivarObra,
		aoVoltar: () => {
			void voltarAoQuarto();
		},
		aoSeta: (dir) => {
			void trocarObra(dir, false);
		},
	});

	const reaplicarLayoutAtual = (): void => {
		if (destruida || pausada) return;
		cachePosesObra.clear();
		ui.invalidar();
		stQuarto = quarto.obterEstado();
		larguraAtual = stQuarto.largura;
		alturaAtual = stQuarto.altura;
		dprAtual = stQuarto.dpr;
		ativasCache = vitrines.obterAtivas();
		obterPoseChegada(larguraAtual, alturaAtual, dprAtual, poseBaseChegada);

		if (obraAtual && !obterInstanciaObra(obraAtual)) {
			nivelAtual = 'quarto';
			obraAtual = null;
		}
		if (!obraEnquadrada || !obterInstanciaObra(obraEnquadrada)) {
			obraEnquadrada = ativasCache[0]?.spec.id ?? null;
		}

		// Se girou ou redimensionou no meio da viagem, replaneja suavemente mantendo posição e velocidade
		if (curvaAtiva) {
			const decorridoS = Math.max(0, (performance.now() - inicioViagemMs) / 1000);
			const restanteS = Math.max(0.4, curvaAtiva.duracaoS - decorridoS);
			avaliarCurvaNaPoseAtual(Math.min(curvaAtiva.duracaoS, decorridoS), true);

			const instDest = destinoViagemNivel === 'obra' ? obterInstanciaObra(destinoViagemObra) : null;
			const novoDestino = instDest ? obterPoseAproximacaoEmCache(instDest) : poseBaseChegada;

			curvaAtiva = planejarViagemCamera({
				origem: poseAtual,
				destino: novoDestino,
				velInicioPos: velPosAtual,
				velInicioAlvo: velAlvoAtual,
				ativas: ativasCache,
				entreObras: destinoViagemNivel === 'obra',
				duracaoForcadaS: restanteS,
				sabotagem: sabotagemAtual,
			});
			inicioViagemMs = performance.now();
			aplicarPoseNaCamera(poseAtual);
			desenharUmQuadro();
			sincronizarUi();
			agendarQuadro();
			return;
		}

		if (nivelAtual === 'obra' && obraAtual) {
			const inst = obterInstanciaObra(obraAtual);
			if (inst) {
				copiarPose(poseAtual, obterPoseAproximacaoEmCache(inst));
				aplicarPoseNaCamera(poseAtual);
				desenharUmQuadro();
			}
		} else if (Math.abs(yawAtualGraus) > 1e-4 || Math.abs(pitchAtualGraus) > 1e-4) {
			aplicarOlharNaChegadaEm(poseBaseChegada, yawAtualGraus, pitchAtualGraus, poseAtual);
			aplicarPoseNaCamera(poseAtual);
			desenharUmQuadro();
		} else {
			copiarPose(poseAtual, poseBaseChegada);
		}

		sincronizarUi();
	};

	const onVisibilityChange = (): void => {
		if (destruida || pausada) return;
		if (document.hidden) {
			pausadoEmMs = performance.now();
			pararLaco();
		} else {
			if (pausadoEmMs > 0 && curvaAtiva) {
				inicioViagemMs += performance.now() - pausadoEmMs;
			}
			pausadoEmMs = 0;
			if (precisaContinuarLaco()) {
				agendarQuadro();
			}
		}
	};

	document.addEventListener('visibilitychange', onVisibilityChange);
	quarto.definirOuvintePosSincronizacao(() => {
		reaplicarLayoutAtual();
	});

	// Inicialização limpa sem redesenhar o quadro já pousado da chegada (0 desenhos extras)
	obraEnquadrada = ativasCache[0]?.spec.id ?? null;
	historico.iniciar();
	ui.ativar();
	sincronizarUi();
	// Pré-calcula poses de aproximação em cache (pura matemática, 0 renders) para o 1º clique responder sem engasgo
	for (let i = 0; i < ativasCache.length; i++) {
		obterPoseAproximacaoEmCache(ativasCache[i]);
	}

	const pausar = (): void => {
		if (destruida || pausada) return;
		pausada = true;
		pausadoEmMs = performance.now();
		pararLaco();
		ui.cancelarFade(quarto.palco.canvas);
		emEsmaecimento = false;
		arrastandoOlhar = false;
		obraHover = null;
		obraFocoTeclado = null;
		quarto.definirOuvintePosSincronizacao(null);
		document.removeEventListener('visibilitychange', onVisibilityChange);
		vitrines.definirDestaque(null);
		gestos.pausar();
		teclado.pausar();
		historico.pausar();
		ui.pausar();
	};

	const retomar = (listaObras?: HTMLElement | null): void => {
		if (destruida) return;
		const listaConectada = vitrines.reconectarListaObras(listaObras);
		if (!pausada) {
			teclado.retomar(listaConectada);
			return;
		}
		pausada = false;
		if (pausadoEmMs > 0 && curvaAtiva) {
			inicioViagemMs += performance.now() - pausadoEmMs;
		}
		pausadoEmMs = 0;
		document.addEventListener('visibilitychange', onVisibilityChange);
		quarto.definirOuvintePosSincronizacao(() => {
			reaplicarLayoutAtual();
		});
		ui.retomar();
		gestos.retomar();
		teclado.retomar(listaConectada);
		historico.retomar();
		reaplicarLayoutAtual();
		sincronizarDestaque3d();
		if (precisaContinuarLaco()) agendarQuadro();
	};

	return {
		obterEstado(): EstadoNavegacaoQuarto {
			return {
				ativa: !destruida && !pausada,
				pausada,
				nivel: nivelAtual,
				obraAtual,
				obraEnquadrada,
				obraHover,
				obraFocoTeclado,
				emMovimento: !pausada && (curvaAtiva !== null || emEsmaecimento || rafId !== 0),
				emViagem: !pausada && (curvaAtiva !== null || emEsmaecimento),
				movimentoReduzido,
				yawGraus: Number(yawAtualGraus.toFixed(3)),
				pitchGraus: Number(pitchAtualGraus.toFixed(3)),
				ultimoEntrarObra,
				contagemEntrar,
			};
		},
		aproximarObra(obraId, optsAprox) {
			return aproximarObraInterna(obraId, Boolean(optsAprox?.imediato), true);
		},
		voltarAoQuarto,
		trocarObraPorDirecao(direcao) {
			return trocarObra(direcao, false);
		},
		reproduzirGestoPendente(gesto: GestoPendentePreCarga) {
			if (destruida || pausada) return;
			if (gesto.tipo === 'obra') {
				aoAtivarObra(gesto.obraId);
			} else if (gesto.tipo === 'trocar') {
				void trocarObra(gesto.direcao, gesto.movel);
			} else {
				const hit = escolherVitrinePorRaio(
					gesto.clientX,
					gesto.clientY,
					ui.superficie.getBoundingClientRect(),
					quarto.camera,
					ativasCache,
				);
				if (hit) aoAtivarObra(hit);
			}
		},
		absorverPonteirosPreCarga(ponteiros: readonly PonteiroPreCarga[], emPinca: boolean) {
			if (destruida || pausada) return;
			gestos.absorverPonteirosPreCarga(ponteiros, emPinca);
		},
		atualizarVitrines() {
			reaplicarLayoutAtual();
		},
		definirSabotagem(modo) {
			sabotagemAtual = modo;
			if (modo === 'laco-nao-para') {
				agendarQuadro();
			} else if (!precisaContinuarLaco()) {
				pararLaco();
			}
		},
		obterSabotagem() {
			return sabotagemAtual;
		},
		obterUltimaCurva() {
			return ultimaCurvaPlanejada
				? {
						curva: ultimaCurvaPlanejada,
						origemId: ultimoParViagem.origemId,
						destinoId: ultimoParViagem.destinoId,
					}
				: null;
		},
		obterPoseAtual() {
			return {
				posicao: [poseAtual.posicao.x, poseAtual.posicao.y, poseAtual.posicao.z],
				alvo: [poseAtual.alvo.x, poseAtual.alvo.y, poseAtual.alvo.z],
				velPos: [velPosAtual.x, velPosAtual.y, velPosAtual.z],
				fovGraus: poseAtual.fovGraus,
			};
		},
		definirAoEntrar(cb) {
			aoEntrarCb = cb;
		},
		pausar,
		retomar,
		destruir() {
			if (destruida) return;
			destruida = true;
			pausada = false;
			pararLaco();
			cancelarViagemEmCurso();
			ui.cancelarFade(quarto.palco.canvas);
			quarto.definirOuvintePosSincronizacao(null);
			document.removeEventListener('visibilitychange', onVisibilityChange);
			vitrines.definirDestaque(null);
			gestos.destruir();
			teclado.destruir();
			historico.destruir();
			ui.destruir();
			delete document.documentElement.dataset.navEstado;
		},
	};
}
