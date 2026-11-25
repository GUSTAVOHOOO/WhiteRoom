import * as THREE from 'three';
import type { InstanciaQuarto } from '../quarto';
import type { IdObra } from '../vitrines';
import {
	calcularAreaUtil,
	calcularPoseAproximacaoObra,
	medirEnquadramentoObra,
	obterPoseChegada,
} from './poses';
import type {
	ControladorNavegacaoQuarto,
	EstadoAvaliadoViagem,
	EstadoNavegacaoQuarto,
	MedidaEnquadramentoObra,
	ModoSabotagemNavegacao,
	ResumoViagemCamera,
} from './tipos';
import { amostrarResumoCurva, planejarViagemCamera } from './viagem';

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
	if (movel) {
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
			return nav.aproximarObra(obraId, { imediato });
		},

		voltarAoQuarto(imediato = false) {
			const nav = opts.obterNavegacao();
			if (!nav) return Promise.resolve(null);
			return nav.voltarAoQuarto({ imediato });
		},

		trocarObraPorDirecao(direcao) {
			const nav = opts.obterNavegacao();
			if (!nav) return Promise.resolve(null);
			return nav.trocarObraPorDirecao(direcao);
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
			return opts.obterNavegacao()?.obterUltimaViagem() ?? null;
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
	};

	window.__wrNavegacao = api;
}
