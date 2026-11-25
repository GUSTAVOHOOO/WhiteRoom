import type * as THREE from 'three';
import type { InstanciaQuarto, PrimitivasThreeNavegacao } from '../quarto';
import type { IdObra, InstanciaVitrine } from '../vitrines';
import type { AuxiliaresNavegacao } from './navegacao';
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

const FOLGA_GATE_METROS = 0.25;

function amostrarResumoCurva(
	T: PrimitivasThreeNavegacao,
	aux: AuxiliaresNavegacao,
	curva: CurvaViagemCamera,
	origemId: string,
	destinoId: string,
	ativas: readonly InstanciaVitrine[],
	numAmostras = 80,
): ResumoViagemCamera {
	const calcularFolgaCameraMetros = aux[1];
	let minFolgaM = Infinity;
	let minFolgaT = 0;
	let piorObs = 'nenhum';

	const V3 = T[1];
	const st: EstadoAvaliadoViagem = {
		p: new V3(),
		a: new V3(),
		vp: new V3(),
		va: new V3(),
		f: curva.o.f,
	};

	curva.av(0, st);
	const saltoVelInicio = st.vp.distanceTo(curva.vp);

	const pAnt2 = new V3();
	const pAnt1 = new V3();
	let maxSegDif = 0;

	for (let i = 0; i <= numAmostras; i++) {
		const t = (i / numAmostras) * curva.dur;
		curva.av(t, st);
		const [fM, instProx] = calcularFolgaCameraMetros(st.p, ativas);
		if (fM < minFolgaM) {
			minFolgaM = fM;
			minFolgaT = t;
			piorObs = instProx ? `vitrine:${instProx.spec.id}` : 'parede-ou-piso';
		}
		if (i >= 2) {
			const ddx = st.p.x - 2 * pAnt1.x + pAnt2.x;
			const ddy = st.p.y - 2 * pAnt1.y + pAnt2.y;
			const ddz = st.p.z - 2 * pAnt1.z + pAnt2.z;
			const mag = Math.hypot(ddx, ddy, ddz);
			if (mag > maxSegDif) maxSegDif = mag;
		}
		pAnt2.copy(pAnt1);
		pAnt1.copy(st.p);
	}

	return {
		origemId,
		destinoId,
		duracaoS: Number(curva.dur.toFixed(3)),
		amostras: numAmostras + 1,
		folgaMinimaMetros: Number(minFolgaM.toFixed(3)),
		folgaMinimaEmT: Number(minFolgaT.toFixed(3)),
		obstaculoMaisProximo: piorObs,
		passouFolga025m: minFolgaM >= FOLGA_GATE_METROS,
		saltoVelocidadeInicioU: Number(saltoVelInicio.toFixed(5)),
		maxSegundaDiferencaPosU: Number(maxSegDif.toFixed(5)),
	};
}

let _camMedida: THREE.PerspectiveCamera | null = null;
let _projMedida: THREE.Vector3 | null = null;

function medirEnquadramentoObra(
	T: PrimitivasThreeNavegacao,
	aux: AuxiliaresNavegacao,
	inst: InstanciaVitrine,
	pose: PoseCameraNavegacao,
	au: AreaUtilQuarto,
): MedidaEnquadramentoObra {
	const obterCantosTotalEmCache = aux[4];
	if (!_camMedida) _camMedida = new T[4](64, 1, 0.015, 40);
	if (!_projMedida) _projMedida = new T[1]();
	const [ae, at, aw, ah, w, h] = au;
	_camMedida.fov = pose.f;
	_camMedida.aspect = Math.max(0.25, w / Math.max(1, h));
	_camMedida.near = 0.015;
	_camMedida.far = 40;
	_camMedida.position.copy(pose.p);
	_camMedida.lookAt(pose.a);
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

	const margemEsqPct = ((minX - ae) / aw) * 100;
	const margemDirPct = ((ae + aw - maxX) / aw) * 100;
	const margemTopoPct = ((minY - at) / ah) * 100;
	const margemBasePct = ((at + ah - maxY) / ah) * 100;
	const margemMinPct = Math.min(margemEsqPct, margemDirPct, margemTopoPct, margemBasePct);

	const dx = pose.p.x - inst.obbMundo.cx;
	const dz = pose.p.z - inst.obbMundo.cz;
	const len = Math.hypot(dx, dz) || 1;
	const dot = T[6].clamp((dx * inst.normalFrente.x + dz * inst.normalFrente.z) / len, -1, 1);
	const anguloFrenteGraus = T[6].radToDeg(Math.acos(dot));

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

function medirAreaUtilAtual(
	calcularAreaUtil: AuxiliaresNavegacao[0],
	largura: number,
	altura: number,
): AreaUtilQuarto {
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
export function anexarTelemetriaNavegacao(
	obterQuarto: () => InstanciaQuarto | null,
	obterNavegacao: () => ControladorNavegacaoQuarto | null,
	obterModoQuarto?: () => {
		pausar: () => void;
		retomar: (listaObras?: HTMLElement | null) => void;
		destruir: () => void;
	} | null,
	remontarNavegacao?: () => boolean,
	obterAux?: () => AuxiliaresNavegacao | null,
): void {
	const eventosEntrar: IdObra[] = [];

	const api: ApiTelemetriaNavegacao = {
		obterEstado() {
			const s = obterNavegacao()?._t[0]();
			if (!s) return null;
			return {
				ativa: s[0],
				pausada: s[1],
				nivel: s[2],
				obraAtual: s[3],
				obraEnquadrada: s[4],
				obraHover: s[5],
				obraFocoTeclado: s[6],
				emMovimento: s[7],
				emViagem: s[8],
				movimentoReduzido: s[9],
				yawGraus: Number(s[10].toFixed(3)),
				pitchGraus: Number(s[11].toFixed(3)),
				ultimoEntrarObra: s[12],
				contagemEntrar: s[13],
			};
		},
		obterPoseAtual() {
			const s = obterNavegacao()?._t[0]();
			if (!s) return null;
			const p = s[14];
			const v = s[15];
			return {
				posicao: [p.p.x, p.p.y, p.p.z],
				alvo: [p.a.x, p.a.y, p.a.z],
				velPos: [v.x, v.y, v.z],
				fovGraus: p.f,
			};
		},
		async aproximarObra(obraId, imediato = false) {
			const nav = obterNavegacao();
			if (!nav) return null;
			await nav._t[1](obraId, imediato);
			return api.obterUltimaViagem();
		},
		async voltarAoQuarto(imediato = false) {
			const nav = obterNavegacao();
			if (!nav) return null;
			await nav._t[2](imediato);
			return api.obterUltimaViagem();
		},
		async trocarObraPorDirecao(direcao) {
			const nav = obterNavegacao();
			if (!nav) return null;
			await nav._t[3](direcao);
			return api.obterUltimaViagem();
		},
		atualizarVitrines: () => obterNavegacao()?._t[4](),
		definirSabotagem: (modo) => obterNavegacao()?._t[5](modo),
		obterSabotagem: () => obterNavegacao()?._t[0]()[16] ?? 'nenhuma',
		obterUltimaViagem() {
			const q = obterQuarto();
			const aux = obterAux?.();
			const ultima = obterNavegacao()?._t[0]()[17];
			if (!q?.vitrines || !aux || !ultima) return null;
			return amostrarResumoCurva(
				q.parametrosNavegacao[9],
				aux,
				ultima[0],
				ultima[1],
				ultima[2],
				q.vitrines.obterAtivas(),
				64,
			);
		},
		obterPontoVitrineTela(obraId) {
			const q = obterQuarto();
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
			const q = obterQuarto();
			const nav = obterNavegacao();
			const aux = obterAux?.();
			if (!q || !q.vitrines || !aux) {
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

			const [
				calcularAreaUtil,
				,
				calcularPoseAproximacaoObra,
				configurarParametrosNavegacao,
				,
				obterPoseChegada,
				planejarViagemCamera,
			] = aux;
			configurarParametrosNavegacao(q.parametrosNavegacao);
			const T = q.parametrosNavegacao[9];
			const V3 = T[1];
			const { largura, altura, dpr } = q.obterEstado();
			const ativas = q.vitrines.obterAtivas();
			const areaUtil = medirAreaUtilAtual(calcularAreaUtil, largura, altura);
			const poseChegada = obterPoseChegada(largura, altura, dpr);
			const sabotagem = nav?._t[0]()[16] ?? 'nenhuma';

			const posesPorId = new Map<IdObra, PoseCameraNavegacao>();
			const enquadramentos: RelatorioEnquadramentoObra[] = [];

			for (const inst of ativas) {
				const pose = calcularPoseAproximacaoObra(inst, areaUtil, ativas);
				posesPorId.set(inst.spec.id, pose);
				const med = medirEnquadramentoObra(T, aux, inst, pose, areaUtil);
				const curvaCheck = planejarViagemCamera(pose, pose, ativas, false, undefined, undefined, undefined, 'nenhuma');
				const folgaPose = amostrarResumoCurva(T, aux, curvaCheck, inst.spec.id, inst.spec.id, ativas, 4);
				enquadramentos.push({
					id: inst.spec.id,
					nome: inst.spec.nome,
					...med,
					folgaPoseMetros: folgaPose.folgaMinimaMetros,
				});
			}

			const viagens: ResumoViagemCamera[] = [];

			for (const inst of ativas) {
				const poseDest = posesPorId.get(inst.spec.id)!;
				const curvaIda = planejarViagemCamera(poseChegada, poseDest, ativas, false, undefined, undefined, undefined, sabotagem);
				viagens.push(amostrarResumoCurva(T, aux, curvaIda, 'quarto', inst.spec.id, ativas, 80));

				const curvaVolta = planejarViagemCamera(poseDest, poseChegada, ativas, false, undefined, undefined, undefined, sabotagem);
				viagens.push(amostrarResumoCurva(T, aux, curvaVolta, inst.spec.id, 'quarto', ativas, 80));
			}

			for (let i = 0; i < ativas.length; i++) {
				for (let j = 0; j < ativas.length; j++) {
					if (i === j) continue;
					const a = ativas[i];
					const b = ativas[j];
					const curvaPar = planejarViagemCamera(
						posesPorId.get(a.spec.id)!,
						posesPorId.get(b.spec.id)!,
						ativas,
						true,
						undefined,
						undefined,
						undefined,
						sabotagem,
					);
					viagens.push(amostrarResumoCurva(T, aux, curvaPar, a.spec.id, b.spec.id, ativas, 80));
				}
			}

			const interrupcoes: RelatorioInterrupcao[] = [];
			if (ativas.length >= 2) {
				const obraA = ativas[0];
				const obraB = ativas[1];
				const obraC = ativas[2] ?? ativas[0];
				const curvaBase = planejarViagemCamera(
					poseChegada,
					posesPorId.get(obraA.spec.id)!,
					ativas,
					false,
					undefined,
					undefined,
					undefined,
					sabotagem,
				);
				const stInt: EstadoAvaliadoViagem = { p: new V3(), a: new V3(), vp: new V3(), va: new V3(), f: poseChegada.f };
				const stNovo0: EstadoAvaliadoViagem = { p: new V3(), a: new V3(), vp: new V3(), va: new V3(), f: poseChegada.f };

				for (const frac of [0.15, 0.45, 0.8]) {
					curvaBase.av(curvaBase.dur * frac, stInt);
					const novoDest = frac === 0.8 ? obraC : obraB;
					const curvaNova = planejarViagemCamera(
						{ p: stInt.p.clone(), a: stInt.a.clone(), f: stInt.f },
						posesPorId.get(novoDest.spec.id)!,
						ativas,
						true,
						stInt.vp.clone(),
						stInt.va.clone(),
						undefined,
						sabotagem,
					);
					curvaNova.av(0, stNovo0);
					const saltoPosU = stNovo0.p.distanceTo(stInt.p);
					const saltoVelU = stNovo0.vp.distanceTo(stInt.vp);
					const resNova = amostrarResumoCurva(T, aux, curvaNova, `int@${frac}`, novoDest.spec.id, ativas, 80);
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
			obterNavegacao()?._t[6]((obra) => {
				eventosEntrar.push(obra);
			});
			return { limpar: () => obterNavegacao()?._t[6](undefined) };
		},
		obterEventosEntrar: () => [...eventosEntrar],
		pausar() {
			const modo = obterModoQuarto?.();
			if (modo) modo.pausar();
			else obterNavegacao()?.pausar();
		},
		retomar(listaObras?: HTMLElement | null) {
			const modo = obterModoQuarto?.();
			if (modo) modo.retomar(listaObras);
			else obterNavegacao()?.retomar(listaObras);
		},
		destruir: () => obterNavegacao()?.destruir(),
		remontar: () => remontarNavegacao?.() ?? false,
	};

	window.__wrNavegacao = api;
}
