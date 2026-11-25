import * as THREE from 'three';
import type { InstanciaQuarto } from '../quarto';
import type { IdObra, InstanciaVitrine } from '../vitrines';
import {
	calcularAreaUtil,
	calcularFolgaCameraMetros,
	calcularPoseAproximacaoObra,
	FOLGA_GATE_METROS,
	obterCantosTotalEmCache,
	obterPoseChegada,
	planejarViagemCamera,
} from './navegacao';
import type {
	AreaUtilQuarto,
	ControladorNavegacaoQuarto,
	CurvaViagemCamera,
	EstadoAvaliadoViagem,
	EstadoNavegacaoQuarto,
	MedidaEnquadramentoObra,
	ModoSabotagemNavegacao,
	PoseCameraNavegacao,
	ResumoViagemCamera,
} from './tipos';

function amostrarResumoCurva(
	curva: CurvaViagemCamera,
	origemId: string,
	destinoId: string,
	ativas: readonly InstanciaVitrine[],
	numAmostras = 80,
): ResumoViagemCamera {
	let minFolgaM = Infinity;
	let minFolgaT = 0;
	let piorObs = 'nenhum';

	const st: EstadoAvaliadoViagem = {
		posicao: new THREE.Vector3(),
		alvo: new THREE.Vector3(),
		velPos: new THREE.Vector3(),
		velAlvo: new THREE.Vector3(),
		fovGraus: curva.origem.fovGraus,
	};

	curva.avaliarEm(0, st);
	const saltoVelInicio = st.velPos.distanceTo(curva.velInicioPos);

	const pAnt2 = new THREE.Vector3();
	const pAnt1 = new THREE.Vector3();
	let maxSegDif = 0;

	for (let i = 0; i <= numAmostras; i++) {
		const t = (i / numAmostras) * curva.duracaoS;
		curva.avaliarEm(t, st);
		const f = calcularFolgaCameraMetros(st.posicao, ativas);
		if (f.folgaMetros < minFolgaM) {
			minFolgaM = f.folgaMetros;
			minFolgaT = t;
			piorObs = f.obstaculo;
		}
		if (i >= 2) {
			const ddx = st.posicao.x - 2 * pAnt1.x + pAnt2.x;
			const ddy = st.posicao.y - 2 * pAnt1.y + pAnt2.y;
			const ddz = st.posicao.z - 2 * pAnt1.z + pAnt2.z;
			const mag = Math.hypot(ddx, ddy, ddz);
			if (mag > maxSegDif) maxSegDif = mag;
		}
		pAnt2.copy(pAnt1);
		pAnt1.copy(st.posicao);
	}

	return {
		origemId,
		destinoId,
		duracaoS: Number(curva.duracaoS.toFixed(3)),
		amostras: numAmostras + 1,
		folgaMinimaMetros: Number(minFolgaM.toFixed(3)),
		folgaMinimaEmT: Number(minFolgaT.toFixed(3)),
		obstaculoMaisProximo: piorObs,
		passouFolga025m: minFolgaM >= FOLGA_GATE_METROS,
		saltoVelocidadeInicioU: Number(saltoVelInicio.toFixed(5)),
		maxSegundaDiferencaPosU: Number(maxSegDif.toFixed(5)),
	};
}

const _camMedida = new THREE.PerspectiveCamera(64, 1, 0.015, 40);
const _projMedida = new THREE.Vector3();

function medirEnquadramentoObra(
	inst: InstanciaVitrine,
	pose: PoseCameraNavegacao,
	areaUtil: AreaUtilQuarto,
): MedidaEnquadramentoObra {
	const w = areaUtil.larguraTotalPx;
	const h = areaUtil.alturaTotalPx;
	_camMedida.fov = pose.fovGraus;
	_camMedida.aspect = Math.max(0.25, w / Math.max(1, h));
	_camMedida.near = 0.015;
	_camMedida.far = 40;
	_camMedida.position.copy(pose.posicao);
	_camMedida.lookAt(pose.alvo);
	_camMedida.updateMatrixWorld(true);
	_camMedida.updateProjectionMatrix();

	const cantos = obterCantosTotalEmCache(inst);
	let minX = Infinity;
	let maxX = -Infinity;
	let minY = Infinity;
	let maxY = -Infinity;
	let tudoNaFrente = true;

	for (let i = 0; i < cantos.length; i++) {
		_projMedida.copy(cantos[i]).project(_camMedida);
		if (_projMedida.z < -1 || _projMedida.z > 1) tudoNaFrente = false;
		const sx = (_projMedida.x * 0.5 + 0.5) * w;
		const sy = (0.5 - _projMedida.y * 0.5) * h;
		if (sx < minX) minX = sx;
		if (sx > maxX) maxX = sx;
		if (sy < minY) minY = sy;
		if (sy > maxY) maxY = sy;
	}

	const margemEsqPct = ((minX - areaUtil.esquerdaPx) / areaUtil.larguraPx) * 100;
	const margemDirPct = ((areaUtil.esquerdaPx + areaUtil.larguraPx - maxX) / areaUtil.larguraPx) * 100;
	const margemTopoPct = ((minY - areaUtil.topoPx) / areaUtil.alturaPx) * 100;
	const margemBasePct = ((areaUtil.topoPx + areaUtil.alturaPx - maxY) / areaUtil.alturaPx) * 100;
	const margemMinPct = Math.min(margemEsqPct, margemDirPct, margemTopoPct, margemBasePct);

	const dx = pose.posicao.x - inst.obbMundo.cx;
	const dz = pose.posicao.z - inst.obbMundo.cz;
	const len = Math.hypot(dx, dz) || 1;
	const dot = THREE.MathUtils.clamp(
		(dx * inst.normalFrente.x + dz * inst.normalFrente.z) / len,
		-1,
		1,
	);
	const anguloFrenteGraus = THREE.MathUtils.radToDeg(Math.acos(dot));

	return {
		margemEsqPct: Number(margemEsqPct.toFixed(2)),
		margemDirPct: Number(margemDirPct.toFixed(2)),
		margemTopoPct: Number(margemTopoPct.toFixed(2)),
		margemBasePct: Number(margemBasePct.toFixed(2)),
		margemMinPct: Number(margemMinPct.toFixed(2)),
		anguloFrenteGraus: Number(anguloFrenteGraus.toFixed(3)),
		inteiraNaAreaUtil: tudoNaFrente && margemMinPct >= 0,
	};
}

export interface RelatorioInterrupcao {
	fracao: number;
	origemId: string;
	destinoInterrompidoId: string;
	novoDestinoId: string;
	saltoPosU: number;
	saltoVelU: number;
	folgaMinimaMetros: number;
	passou: boolean;
}

export interface RelatorioEnquadramentoObra extends MedidaEnquadramentoObra {
	id: IdObra;
	nome: string;
	folgaPoseMetros: number;
}

export interface ApiTelemetriaNavegacao {
	obterEstado: () => EstadoNavegacaoQuarto | null;
	obterPoseAtual: () => {
		posicao: [number, number, number];
		alvo: [number, number, number];
		velPos: [number, number, number];
		fovGraus: number;
	} | null;
	aproximarObra: (obraId: IdObra, imediato?: boolean) => Promise<ResumoViagemCamera | null>;
	voltarAoQuarto: (imediato?: boolean) => Promise<ResumoViagemCamera | null>;
	trocarObraPorDirecao: (direcao: 1 | -1) => Promise<ResumoViagemCamera | null>;
	atualizarVitrines: () => void;
	definirSabotagem: (modo: ModoSabotagemNavegacao) => void;
	obterSabotagem: () => ModoSabotagemNavegacao;
	obterUltimaViagem: () => ResumoViagemCamera | null;
	obterPontoVitrineTela: (obraId: IdObra) => { x: number; y: number; visivel: boolean } | null;
	medirTodasAsViagens: () => {
		viagens: ResumoViagemCamera[];
		enquadramentos: RelatorioEnquadramentoObra[];
		interrupcoes: RelatorioInterrupcao[];
		folgaMinimaGlobalMetros: number;
		maxSegundaDiferencaGlobalU: number;
		todasFolgaOk: boolean;
		todosEnquadramentosOk: boolean;
		todasInterrupcoesOk: boolean;
	};
	registrarEscutaEntrar: () => { limpar: () => void };
	obterEventosEntrar: () => IdObra[];
	pausar: () => void;
	retomar: (listaObras?: HTMLElement | null) => void;
	destruir: () => void;
	remontar: () => boolean;
}

declare global {
	interface Window {
		__wrNavegacao?: ApiTelemetriaNavegacao;
	}
}

function medirAreaUtilAtual(largura: number, altura: number) {
	const header = document.querySelector<HTMLElement>('header');
	const topo = header ? Math.max(64, Math.ceil(header.getBoundingClientRect().bottom)) : 64;
	const movel =
		altura > largura ||
		largura <= 768 ||
		(typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
	const barra = document.querySelector<HTMLElement>('[data-nav-barra-movel]');
	const vv = window.visualViewport;
	const barraNav = vv ? Math.max(0, window.innerHeight - (vv.height + vv.offsetTop)) : 0;
	let base = barraNav;
	const barraLateral = movel && altura <= 440 && largura / Math.max(1, altura) >= 1.75;
	if (movel && !barraLateral) {
		const hBarra = barra && !barra.hidden ? Math.ceil(barra.getBoundingClientRect().height) + 12 : 72;
		base += hBarra;
	}
	return calcularAreaUtil(largura, altura, topo, base);
}

/**
 * Telemetria da navegação guiada (Q4), carregada EXCLUSIVAMENTE via `import()` em URLs `?quarto` ou `?gate`.
 * Nunca entra no bundle da home normal.
 */
export function anexarTelemetriaNavegacao(opts: {
	obterQuarto: () => InstanciaQuarto | null;
	obterNavegacao: () => ControladorNavegacaoQuarto | null;
	obterModoQuarto?: () => {
		pausar: () => void;
		retomar: (listaObras?: HTMLElement | null) => void;
		destruir: () => void;
	} | null;
	remontarNavegacao?: () => boolean;
}): void {
	const eventosEntrar: IdObra[] = [];

	const api: ApiTelemetriaNavegacao = {
		obterEstado() {
			return opts.obterNavegacao()?.obterEstado() ?? null;
		},

		obterPoseAtual() {
			return opts.obterNavegacao()?.obterPoseAtual() ?? null;
		},

		aproximarObra(obraId, imediato = false) {
			const nav = opts.obterNavegacao();
			if (!nav) return Promise.resolve(null);
			return nav.aproximarObra(obraId, { imediato }).then(() => api.obterUltimaViagem());
		},

		voltarAoQuarto(imediato = false) {
			const nav = opts.obterNavegacao();
			if (!nav) return Promise.resolve(null);
			return nav.voltarAoQuarto({ imediato }).then(() => api.obterUltimaViagem());
		},

		trocarObraPorDirecao(direcao) {
			const nav = opts.obterNavegacao();
			if (!nav) return Promise.resolve(null);
			return nav.trocarObraPorDirecao(direcao).then(() => api.obterUltimaViagem());
		},

		atualizarVitrines() {
			opts.obterNavegacao()?.atualizarVitrines();
		},

		definirSabotagem(modo) {
			opts.obterNavegacao()?.definirSabotagem(modo);
		},

		obterSabotagem() {
			return opts.obterNavegacao()?.obterSabotagem() ?? 'nenhuma';
		},

		obterUltimaViagem() {
			const q = opts.obterQuarto();
			const ultima = opts.obterNavegacao()?.obterUltimaCurva();
			if (!q?.vitrines || !ultima) return null;
			return amostrarResumoCurva(
				ultima.curva,
				ultima.origemId,
				ultima.destinoId,
				q.vitrines.obterAtivas(),
				64,
			);
		},

		obterPontoVitrineTela(obraId) {
			const q = opts.obterQuarto();
			const inst = q?.vitrines?.instancias[obraId];
			if (!q || !inst || !inst.visivel) return null;
			const { largura, altura } = q.obterEstado();
			q.camera.updateMatrixWorld(true);
			q.camera.updateProjectionMatrix();
			const v = inst.centroMundo.clone().project(q.camera);
			const x = (v.x * 0.5 + 0.5) * largura;
			const y = (0.5 - v.y * 0.5) * altura;
			const visivel = v.z >= -1 && v.z <= 1 && x >= 0 && x <= largura && y >= 0 && y <= altura;
			return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), visivel };
		},

		medirTodasAsViagens() {
			const q = opts.obterQuarto();
			const nav = opts.obterNavegacao();
			if (!q || !q.vitrines) {
				return {
					viagens: [],
					enquadramentos: [],
					interrupcoes: [],
					folgaMinimaGlobalMetros: 0,
					maxSegundaDiferencaGlobalU: 0,
					todasFolgaOk: false,
					todosEnquadramentosOk: false,
					todasInterrupcoesOk: false,
				};
			}

			const { largura, altura, dpr } = q.obterEstado();
			const ativas = q.vitrines.obterAtivas();
			const areaUtil = medirAreaUtilAtual(largura, altura);
			const poseChegada = obterPoseChegada(largura, altura, dpr);
			const sabotagem = nav?.obterSabotagem() ?? 'nenhuma';

			const posesPorId = new Map<IdObra, ReturnType<typeof calcularPoseAproximacaoObra>>();
			const enquadramentos: RelatorioEnquadramentoObra[] = [];

			for (const inst of ativas) {
				const pose = calcularPoseAproximacaoObra(inst, areaUtil, ativas);
				posesPorId.set(inst.spec.id, pose);
				const med = medirEnquadramentoObra(inst, pose, areaUtil);
				const curvaCheck = planejarViagemCamera({
					origem: pose,
					destino: pose,
					ativas,
					entreObras: false,
					sabotagem: 'nenhuma',
				});
				const folgaPose = amostrarResumoCurva(curvaCheck, inst.spec.id, inst.spec.id, ativas, 4);
				enquadramentos.push({
					id: inst.spec.id,
					nome: inst.spec.nome,
					...med,
					folgaPoseMetros: folgaPose.folgaMinimaMetros,
				});
			}

			const viagens: ResumoViagemCamera[] = [];

			// 1. Quarto -> cada Obra e cada Obra -> Quarto
			for (const inst of ativas) {
				const poseDest = posesPorId.get(inst.spec.id)!;
				const curvaIda = planejarViagemCamera({
					origem: poseChegada,
					destino: poseDest,
					ativas,
					entreObras: false,
					sabotagem,
				});
				viagens.push(amostrarResumoCurva(curvaIda, 'quarto', inst.spec.id, ativas, 80));

				const curvaVolta = planejarViagemCamera({
					origem: poseDest,
					destino: poseChegada,
					ativas,
					entreObras: false,
					sabotagem,
				});
				viagens.push(amostrarResumoCurva(curvaVolta, inst.spec.id, 'quarto', ativas, 80));
			}

			// 2. Cada par Obra A -> Obra B
			for (let i = 0; i < ativas.length; i++) {
				for (let j = 0; j < ativas.length; j++) {
					if (i === j) continue;
					const a = ativas[i];
					const b = ativas[j];
					const curvaPar = planejarViagemCamera({
						origem: posesPorId.get(a.spec.id)!,
						destino: posesPorId.get(b.spec.id)!,
						ativas,
						entreObras: true,
						sabotagem,
					});
					viagens.push(amostrarResumoCurva(curvaPar, a.spec.id, b.spec.id, ativas, 80));
				}
			}

			// 3. Interrupções em 15%, 45% e 80% sem salto de posição nem velocidade
			const interrupcoes: RelatorioInterrupcao[] = [];
			if (ativas.length >= 2) {
				const obraA = ativas[0];
				const obraB = ativas[1];
				const obraC = ativas[2] ?? ativas[0];
				const curvaBase = planejarViagemCamera({
					origem: poseChegada,
					destino: posesPorId.get(obraA.spec.id)!,
					ativas,
					entreObras: false,
					sabotagem,
				});
				const stInt: EstadoAvaliadoViagem = {
					posicao: new THREE.Vector3(),
					alvo: new THREE.Vector3(),
					velPos: new THREE.Vector3(),
					velAlvo: new THREE.Vector3(),
					fovGraus: poseChegada.fovGraus,
				};
				const stNovo0: EstadoAvaliadoViagem = {
					posicao: new THREE.Vector3(),
					alvo: new THREE.Vector3(),
					velPos: new THREE.Vector3(),
					velAlvo: new THREE.Vector3(),
					fovGraus: poseChegada.fovGraus,
				};

				for (const frac of [0.15, 0.45, 0.8]) {
					curvaBase.avaliarEm(curvaBase.duracaoS * frac, stInt);
					const novoDest = frac === 0.8 ? obraC : obraB;
					const curvaNova = planejarViagemCamera({
						origem: {
							posicao: stInt.posicao.clone(),
							alvo: stInt.alvo.clone(),
							fovGraus: stInt.fovGraus,
						},
						destino: posesPorId.get(novoDest.spec.id)!,
						velInicioPos: stInt.velPos.clone(),
						velInicioAlvo: stInt.velAlvo.clone(),
						ativas,
						entreObras: true,
						sabotagem,
					});
					curvaNova.avaliarEm(0, stNovo0);
					const saltoPosU = stNovo0.posicao.distanceTo(stInt.posicao);
					const saltoVelU = stNovo0.velPos.distanceTo(stInt.velPos);
					const resNova = amostrarResumoCurva(curvaNova, `int@${frac}`, novoDest.spec.id, ativas, 80);
					interrupcoes.push({
						fracao: frac,
						origemId: 'quarto',
						destinoInterrompidoId: obraA.spec.id,
						novoDestinoId: novoDest.spec.id,
						saltoPosU: Number(saltoPosU.toFixed(6)),
						saltoVelU: Number(saltoVelU.toFixed(6)),
						folgaMinimaMetros: resNova.folgaMinimaMetros,
						passou: saltoPosU < 1e-4 && saltoVelU < 0.01 && resNova.passouFolga025m,
					});
				}
			}

			let folgaMinGlobal = Infinity;
			let maxSegDifGlobal = 0;
			for (const v of viagens) {
				if (v.folgaMinimaMetros < folgaMinGlobal) folgaMinGlobal = v.folgaMinimaMetros;
				if (v.maxSegundaDiferencaPosU > maxSegDifGlobal) maxSegDifGlobal = v.maxSegundaDiferencaPosU;
			}
			for (const intr of interrupcoes) {
				if (intr.folgaMinimaMetros < folgaMinGlobal) folgaMinGlobal = intr.folgaMinimaMetros;
			}

			const todosEnquadramentosOk = enquadramentos.every(
				(e) =>
					e.inteiraNaAreaUtil &&
					e.margemMinPct >= 5.0 &&
					e.margemMinPct <= 8.0 &&
					e.anguloFrenteGraus <= 0.1,
			);

			return {
				viagens,
				enquadramentos,
				interrupcoes,
				folgaMinimaGlobalMetros: Number((Number.isFinite(folgaMinGlobal) ? folgaMinGlobal : 0).toFixed(3)),
				maxSegundaDiferencaGlobalU: Number(maxSegDifGlobal.toFixed(5)),
				todasFolgaOk: viagens.every((v) => v.passouFolga025m),
				todosEnquadramentosOk,
				todasInterrupcoesOk: interrupcoes.every((i) => i.passou),
			};
		},

		registrarEscutaEntrar() {
			eventosEntrar.length = 0;
			const nav = opts.obterNavegacao();
			nav?.definirAoEntrar((obra) => {
				eventosEntrar.push(obra);
			});
			return {
				limpar: () => {
					opts.obterNavegacao()?.definirAoEntrar(undefined);
				},
			};
		},

		obterEventosEntrar() {
			return [...eventosEntrar];
		},

		pausar() {
			const modo = opts.obterModoQuarto?.();
			if (modo) modo.pausar();
			else opts.obterNavegacao()?.pausar();
		},

		retomar(listaObras?: HTMLElement | null) {
			const modo = opts.obterModoQuarto?.();
			if (modo) modo.retomar(listaObras);
			else opts.obterNavegacao()?.retomar(listaObras);
		},

		destruir() {
			opts.obterNavegacao()?.destruir();
		},

		remontar() {
			return opts.remontarNavegacao?.() ?? false;
		},
	};

	window.__wrNavegacao = api;
}
