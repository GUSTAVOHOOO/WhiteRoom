import {
	consumirAlvoAposVolta,
	emitirCameraQuarto,
	registrarPonteQuarto,
	type AlvoNavbarId,
	type AlvoSala3D,
	type SnapshotCameraQuarto,
} from '../../interface/ponte-quarto';
import type { InstanciaQuarto } from '../quarto';
import type { IdObra, InstanciaVitrine } from '../vitrines';
import { criarControladorGestos } from './gestos';
import { criarControladorHistorico } from './historico';
import { criarControladorInterface, emPassagem, ouvir } from './interface';
import {
	aplicarLimiteMacio,
	aplicarOlharNaChegadaEm,
	calcularObraMaisCentralNoQuadro,
	calcularPoseAproximacaoObra,
	calcularPoseAproximacaoPorta,
	cfg,
	configurarParametrosNavegacao,
	escolherAlvoQuartoPorRaio,
	LIM_PITCH,
	LIM_YAW,
	MU,
	obterPoseChegada,
	V3,
	Y_PISO,
} from './poses';
import { criarControladorTeclado } from './teclado';
import type {
	AlvoQuarto,
	ControladorNavegacaoQuarto,
	CurvaViagemCamera,
	EstadoAvaliadoViagem,
	EstadoInternoNav,
	ModoSabotagemNavegacao,
	NivelQuarto,
	OpcoesNavegacaoQuarto,
	PoseCameraNavegacao,
	PreCargaNav,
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

export function criarNavegacaoQuarto(
	quarto: InstanciaQuarto,
	opcoes?: OpcoesNavegacaoQuarto,
	pre?: PreCargaNav,
): ControladorNavegacaoQuarto | null {
	const vitrines = quarto.vitrines;
	if (!vitrines) return null;
	configurarParametrosNavegacao(quarto.parametrosNavegacao);

	let stQ = quarto.obterEstado();
	let dpr = stQ.dpr;
	const st: EstadoInternoNav = {
		n: 'quarto',
		o: null,
		p: false,
		e: null,
		h: null,
		f: null,
		v: false,
		s: 'nenhuma',
		a: vitrines.obterAtivas(),
		c: quarto.camera,
		w: stQ.largura,
		ht: stQ.altura,
	};

	const ui = criarControladorInterface(st, () => reaplicar());
	if (!ui) return null;

	let aoEntrarCb = opcoes?.aoEntrar;
	const aoEnqCb = opcoes?.aoEnquadrar;
	const reduzido =
		Boolean(opcoes?.movimentoReduzido) ||
		(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

	let dest = false;
	let pausada = false;
	let ac: AbortController | null = null;
	let ultPre: IdObra | null = null;
	let ultEntrar: IdObra | null = null;
	let contEntrar = 0;
	const porta = quarto.obterPorta();
	let portaAnimando = false;
	let navHoverExterno: IdObra | null = null;
	const mvpMat = st.c.projectionMatrix.clone();
	let alvosCache: AlvoSala3D[] = [];
	const atualizarAlvosCache = (): void => {
		const uM = cfg[2];
		const out: AlvoSala3D[] = st.a.map((inst) => ({
			id: inst.spec.id,
			nome: inst.spec.nome,
			tipo: 'obra',
			cx: inst.centroMundo.x,
			cy: inst.centroMundo.y,
			cz: inst.centroMundo.z,
			topoY: Y_PISO + inst.alturaTotalM * uM,
		}));
		if (porta) {
			out.push({
				id: 'porta',
				nome: 'Contato',
				tipo: 'porta',
				cx: porta.grupo.position.x,
				cy: Y_PISO + 0.34,
				cz: porta.grupo.position.z,
				topoY: Y_PISO + 0.675,
			});
		}
		alvosCache = out;
	};
	const obterSnap = (ativa = !dest && !pausada): SnapshotCameraQuarto => {
		const c = st.c;
		c.updateMatrixWorld(true);
		mvpMat.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
		const estQ = quarto.obterEstado().estado;
		return {
			ativa,
			largura: st.w,
			altura: st.ht,
			nivel: st.n,
			obraAtual: st.o,
			obraEnquadrada: st.e,
			portaAproximada: st.p,
			emViagem: st.v,
			yawGraus: yaw,
			pitchGraus: pit,
			fovGraus: poseAtual.f,
			pos: [poseAtual.p.x, poseAtual.p.y, poseAtual.p.z],
			alvo: [poseAtual.a.x, poseAtual.a.y, poseAtual.a.z],
			mvp: mvpMat.elements,
			sala: [cfg[0], cfg[1], cfg[2], estQ.zPortaCentro, estQ.xJanelaCentro],
			alvos: alvosCache,
		};
	};
	const emitirCam = (): void => {
		if (!dest && !pausada) emitirCameraQuarto(obterSnap(true));
	};

	let ultC: readonly [CurvaViagemCamera, string, string] | null = null;
	const cachePoses = new Map<string, PoseCameraNavegacao>();

	const poseBase = obterPoseChegada(st.w, st.ht, dpr);
	const poseAtual: PoseCameraNavegacao = { p: poseBase.p.clone(), a: poseBase.a.clone(), f: poseBase.f };
	const poseAnt: PoseCameraNavegacao = { p: new V3(), a: new V3(), f: poseAtual.f };
	const velP = new V3();
	const velA = new V3();
	const avalSc: EstadoAvaliadoViagem = { p: new V3(), a: new V3(), vp: new V3(), va: new V3(), f: poseAtual.f };
	const dirTmp = new V3();

	let yawR = 0;
	let pitR = 0;
	let yaw = 0;
	let pit = 0;
	let arrast = false;
	let curva: CurvaViagemCamera | null = null;
	let iniV = 0;
	let emFade = false;
	let raf = 0;
	let ultTick = 0;
	let pausadoEm = 0;
	let resV: (() => void) | null = null;
	let pendPop: (() => void) | null = null;
	let movSinal = false;
	let parados = 0;

	const setMov = (ativo: boolean): void => {
		if (movSinal === ativo) return;
		movSinal = ativo;
		try {
			quarto.sinalizarMovimento(ativo, ativo ? undefined : { imediato: true });
		} catch (err) {
			movSinal = false;
			throw err;
		}
	};

	const syncVg = (): void => {
		st.v = curva !== null || emFade;
	};
	const zerarVel = (): void => {
		velP.set(0, 0, 0);
		velA.set(0, 0, 0);
	};
	const copiar = (d: PoseCameraNavegacao, o: PoseCameraNavegacao): void => {
		d.p.copy(o.p);
		d.a.copy(o.a);
		d.f = o.f;
	};
	const notPre = (id: IdObra | null): void => {
		if (id && id !== ultPre) {
			ultPre = id;
			aoEnqCb?.(id);
		}
	};
	const instDe = (id: IdObra | null): InstanciaVitrine | null => {
		const i = id ? vitrines.instancias[id] : null;
		return i?.visivel ? i : null;
	};
	const evalCurva = (t: number, comV: boolean): void => {
		if (!curva) return;
		curva.av(t, avalSc);
		copiar(poseAtual, avalSc);
		if (comV) {
			velP.copy(avalSc.vp);
			velA.copy(avalSc.va);
		} else zerarVel();
	};
	const desenhar = (): void => {
		if (!dest && !pausada && !document.hidden) quarto.palco.desenharAgora();
	};
	const checarParada = (ativo: boolean, forcar = false): void => {
		if (ativo) {
			const { p, a, f } = poseAtual;
			const px =
				(((p.distanceTo(poseAnt.p) + a.distanceTo(poseAnt.a)) / Math.max(0.1, p.distanceTo(a))) *
					(0.5 / Math.tan(MU.degToRad(f * 0.5))) +
					Math.abs(f - poseAnt.f) / f) *
				st.ht;
			if ((parados = px < 0.5 ? parados + 1 : 0) >= 3 || forcar) setMov(false);
		}
		copiar(poseAnt, poseAtual);
	};
	const aplicarEDesenhar = (): void => {
		const c = st.c;
		c.fov = poseAtual.f;
		c.aspect = Math.max(0.25, st.w / Math.max(1, st.ht));
		c.position.copy(poseAtual.p);
		c.lookAt(poseAtual.a);
		c.updateMatrixWorld(true);
		c.updateProjectionMatrix();
		desenhar();
		emitirCam();
	};
	const poseCache = (inst: InstanciaVitrine): PoseCameraNavegacao => {
		const au = ui.area(st.w, st.ht);
		const k = `${inst.spec.id}|${st.w}x${st.ht}|${au[1]}:${au[3]}|${st.a.length}`;
		let p = cachePoses.get(k);
		if (!p) cachePoses.set(k, (p = calcularPoseAproximacaoObra(inst, au, st.a)));
		return p;
	};
	const syncUi = (): void => ui.upd(instDe);
	const syncDest = (): void => {
		const alvoDest = st.n === 'quarto' && !st.v ? (navHoverExterno ?? st.f ?? st.h) : navHoverExterno;
		if (vitrines.definirDestaque(alvoDest)) desenhar();
	};
	const parar = (): void => {
		if (raf) {
			cancelAnimationFrame(raf);
			raf = 0;
		}
		parados = 0;
		setMov(false);
	};
	const precisaCam = (): boolean =>
		st.s === 'laco-nao-para' ||
		curva !== null ||
		(st.n === 'quarto' &&
			(arrast ||
				Math.abs(aplicarLimiteMacio(yawR, LIM_YAW) - yaw) > 1e-3 ||
				Math.abs(aplicarLimiteMacio(pitR, LIM_PITCH) - pit) > 1e-3));
	const precisa = (): boolean => precisaCam() || portaAnimando;
	const agendar = (): void => {
		if (dest || pausada || document.hidden) return;
		parados = 0;
		copiar(poseAnt, poseAtual);
		try {
			if (precisaCam()) setMov(true);
		} catch (err) {
			abortarMov();
			throw err;
		}
		if (raf) return;
		ultTick = performance.now();
		raf = requestAnimationFrame(tick);
	};
	const atualizarPorta = (hover?: boolean, foco?: boolean): void => {
		if (!porta) return;
		let mudou = false;
		if (hover !== undefined && porta.definirHover(hover)) mudou = true;
		if (foco !== undefined && porta.definirFoco(foco)) mudou = true;
		if (!mudou) return;
		if (reduzido) {
			portaAnimando = false;
			if (porta.atualizarAnimacao(0, true)) desenhar();
			return;
		}
		portaAnimando = true;
		agendar();
	};
	const limparPorta = (): void => {
		portaAnimando = false;
		if (!porta) return;
		porta.definirHover(false);
		porta.definirFoco(false);
		porta.atualizarAnimacao(0, true);
	};
	const setDest = (n: NivelQuarto, o: IdObra | null, ehPorta = false): void => {
		st.n = n;
		st.o = o;
		st.p = ehPorta;
		if (o) st.e = o;
		else if (!ehPorta) st.e = st.a[0]?.spec.id ?? null;
	};
	const assentar = (): void => {
		aplicarEDesenhar();
		gestos.ok();
		syncDest();
		syncUi();
	};

	const abortarMov = (): void => {
		arrast = false;
		portaAnimando = false;
		parar();
		const p = pendPop;
		pendPop = null;
		try {
			cancelarV();
		} finally {
			p?.();
		}
	};

	const tick = (agora: number): void => {
		raf = 0;
		if (dest || pausada || document.hidden) return;
		let erro = true;
		try {
			const dt = Math.min(0.05, Math.max(0.001, (agora - ultTick) / 1000));
			ultTick = agora;
			let desenhouPorta = false;
			if (portaAnimando && porta) {
				portaAnimando = porta.atualizarAnimacao(dt, false);
				desenhouPorta = true;
			}
			if (curva) {
				const t = Math.max(0, (agora - iniV) / 1000);
				if (t >= curva.dur) {
					evalCurva(curva.dur, false);
					curva = null;
					syncVg();
					if (!precisaCam()) setMov(false);
					assentar();
					const r = resV;
					resV = null;
					r?.();
					const p = pendPop;
					pendPop = null;
					p?.();
					if (precisa()) agendar();
					else setMov(false);
				} else {
					evalCurva(t, true);
					checarParada(movSinal && t >= curva.dur * 0.5);
					aplicarEDesenhar();
					raf = requestAnimationFrame(tick);
				}
			} else {
				let segCam = false;
				if (st.n === 'quarto') {
					const ay = aplicarLimiteMacio(yawR, LIM_YAW);
					const ap = aplicarLimiteMacio(pitR, LIM_PITCH);
					const dy = ay - yaw;
					const dp = ap - pit;
					const mov = Math.abs(dy) > 1e-3 || Math.abs(dp) > 1e-3;
					if (mov || yaw !== ay || pit !== ap) {
						const k = mov ? 1 - Math.exp(-dt * 9.5) : 1;
						yaw += dy * k;
						pit += dp * k;
						aplicarOlharNaChegadaEm(poseBase, yaw, pit, poseAtual);
						checarParada(movSinal && !arrast, !mov);
						aplicarEDesenhar();
						desenhouPorta = false;
						const c = mov ? calcularObraMaisCentralNoQuadro(st.c, st.a) : null;
						if (c && c !== st.e) st.e = c;
						if (!mov || c || st.f !== null || st.h !== null) syncUi();
						segCam = mov;
					}
					if (!segCam && arrast) {
						parados = 0;
						segCam = true;
					}
				}
				if (desenhouPorta) desenhar();
				if (!segCam && st.s === 'laco-nao-para') {
					desenhar();
					segCam = true;
				}
				if (!segCam) setMov(false);
				if (segCam || portaAnimando) raf = requestAnimationFrame(tick);
			}
			erro = false;
		} finally {
			if (erro) abortarMov();
		}
	};

	const cancelarV = (): void => {
		const r = resV;
		resV = null;
		curva = null;
		syncVg();
		r?.();
	};

	const rodarFade = async (aoMeio: () => void, aoFim?: () => void): Promise<void> => {
		emFade = true;
		syncVg();
		syncDest();
		syncUi();
		await ui.fade(quarto.palco.canvas, 0.22, aoMeio);
		emFade = false;
		syncVg();
		aoFim?.();
		syncDest();
		syncUi();
		if (st.s === 'laco-nao-para') agendar();
	};

	const viajar = (
		destino: PoseCameraNavegacao,
		nNiv: NivelQuarto,
		nOb: IdObra | null,
		entre: boolean,
		imed: boolean,
		ehPorta = false,
	): Promise<void> => {
		if (curva) evalCurva(Math.max(0, Math.min(curva.dur, (performance.now() - iniV) / 1000)), true);
		const ori = st.n === 'obra' && st.o ? st.o : st.p ? 'porta' : 'quarto';
		const dst = nNiv === 'obra' && nOb ? nOb : ehPorta ? 'porta' : 'quarto';
		const novaC = planejarViagemCamera(poseAtual, destino, st.a, entre, velP, velA, undefined, st.s);
		ultC = [novaC, ori, dst];
		cancelarV();
		ui.noFade(quarto.palco.canvas);
		emFade = arrast = false;
		syncVg();
		yawR = pitR = yaw = pit = 0;
		st.h = null;
		navHoverExterno = null;
		atualizarPorta(ehPorta, undefined);
		setDest(nNiv, nOb, ehPorta);

		if (imed) {
			parar();
			copiar(poseAtual, destino);
			zerarVel();
			assentar();
			if (st.s === 'laco-nao-para') agendar();
			return Promise.resolve();
		}
		if (reduzido) {
			parar();
			return rodarFade(
				() => {
					copiar(poseAtual, destino);
					zerarVel();
					aplicarEDesenhar();
				},
				() => gestos.ok(),
			);
		}
		curva = novaC;
		syncVg();
		iniV = performance.now();
		syncDest();
		syncUi();
		agendar();
		return new Promise<void>((r) => {
			resV = r;
		});
	};

	const entrar = (id: IdObra): void => {
		ultEntrar = id;
		contEntrar++;
		aoEntrarCb?.(id);
	};

	const aproximar = (id: IdObra, imed: boolean, hist: boolean): Promise<void> => {
		if (dest || pausada) return Promise.resolve();
		const inst = instDe(id);
		if (!inst) return Promise.resolve();
		notPre(id);
		const entre = st.n === 'obra' && (st.p || (st.o !== null && st.o !== id));
		if (hist) historico.marcar(id);
		ui.anunciar(`Obra ${inst.spec.nome} aproximada.`);
		return viajar(poseCache(inst), 'obra', id, entre, imed, false);
	};

	const aproximarPorta = (imed: boolean, hist: boolean): Promise<void> => {
		if (dest || pausada || !porta) return Promise.resolve();
		const entre = st.n === 'obra' && !st.p;
		const posePorta = calcularPoseAproximacaoPorta(porta, ui.area(st.w, st.ht), st.a);
		if (hist && st.a[0]) historico.marcar(st.a[0].spec.id);
		ui.anunciar('Porta Contato aproximada. Ative a porta para abrir contato.');
		return viajar(posePorta, 'obra', null, entre, imed, true);
	};

	const destacarNavbar = (alvo: AlvoNavbarId | null): void => {
		if (dest || pausada) return;
		if (alvo === 'porta') {
			navHoverExterno = null;
			syncDest();
			atualizarPorta(true, undefined);
			return;
		}
		if (!st.p) atualizarPorta(false, undefined);
		navHoverExterno = alvo;
		if (alvo) notPre(alvo);
		syncDest();
	};

	const girarPorRegua = (yawAlvo: number, arrastando: boolean): void => {
		if (dest || pausada || st.n !== 'quarto' || st.v) return;
		yawR = MU.clamp(yawAlvo, -LIM_YAW, LIM_YAW);
		pitR = 0;
		arrast = arrastando;
		agendar();
		if (!arrastando && !raf && !precisaCam()) setMov(false);
	};

	const enquadrarAlvoMovel = (alvo: AlvoNavbarId): void => {
		if (dest || pausada) return;
		if (alvo === 'porta') {
			if (!porta || st.n !== 'quarto') return;
			dirTmp.set(porta.grupo.position.x - poseBase.p.x, 0, porta.grupo.position.z - poseBase.p.z);
			const dy = ((MU.radToDeg(Math.atan2(-dirTmp.x, -dirTmp.z) - cfg[8]) + 540) % 360) - 180;
			yawR = MU.clamp(dy, -LIM_YAW, LIM_YAW);
			pitR = 0;
			atualizarPorta(true, undefined);
			ui.anunciar('Porta Contato.');
			agendar();
			return;
		}
		if (!st.p) atualizarPorta(false, undefined);
		enquadrarMovel(alvo);
	};

	const voltarDir = (imed: boolean): Promise<void> => {
		if (st.n === 'quarto' && !st.v) return Promise.resolve();
		obterPoseChegada(st.w, st.ht, dpr, poseBase);
		ui.anunciar('Visão geral do Quarto.');
		return viajar(poseBase, 'quarto', null, false, imed);
	};

	const voltarAoQuarto = (opts?: { imediato?: boolean }): Promise<void> => {
		if (dest || pausada || (st.n === 'quarto' && !st.v)) return Promise.resolve();
		if (st.s === 'voltar-pula-nivel' && historico.tem()) {
			historico.voltar(true);
			return Promise.resolve();
		}
		if (!opts?.imediato && historico.tem()) {
			return new Promise<void>((r) => {
				pendPop = r;
				if (!historico.voltar(false)) {
					pendPop = null;
					void voltarDir(false).then(r);
				}
			});
		}
		return voltarDir(Boolean(opts?.imediato));
	};

	const enquadrarMovel = (id: IdObra): void => {
		const inst = instDe(id);
		if (!inst) return;
		st.e = id;
		notPre(id);
		dirTmp.subVectors(inst.centroMundo, poseBase.p);
		const dy = ((MU.radToDeg(Math.atan2(-dirTmp.x, -dirTmp.z) - cfg[8]) + 540) % 360) - 180;
		yawR = MU.clamp(dy, -LIM_YAW, LIM_YAW);
		pitR = 0;
		ui.anunciar(`Obra ${inst.spec.nome}.`);
		if (reduzido) {
			const ay = aplicarLimiteMacio(yawR, LIM_YAW);
			void rodarFade(() => {
				yaw = ay;
				pit = 0;
				aplicarOlharNaChegadaEm(poseBase, yaw, 0, poseAtual);
				aplicarEDesenhar();
			});
			return;
		}
		syncUi();
		agendar();
	};

	const trocar = (dir: 1 | -1, pan: boolean): Promise<void> => {
		const at = st.a;
		if (dest || pausada || !at.length || (st.s !== 'roda-sem-trava' && st.v)) return Promise.resolve();
		const i = at.findIndex((a) => a.spec.id === (st.n === 'obra' ? st.o : st.e));
		const prox = at[((i >= 0 ? i : 0) + dir + at.length) % at.length].spec.id;
		if (st.n === 'quarto') {
			if (pan && ui.movel(st.w, st.ht)) {
				enquadrarMovel(prox);
				return Promise.resolve();
			}
			return aproximar(at[dir > 0 ? 0 : at.length - 1].spec.id, false, true);
		}
		return aproximar(prox, false, true);
	};

	const ativarObra = (id: IdObra): void => {
		if (st.n === 'obra' && st.o === id && !st.v) entrar(id);
		else void aproximar(id, false, true);
	};

	const acionarPorta = (): void => {
		limparPorta();
		porta?.acionar();
	};

	const ativarAlvo = (alvo: AlvoQuarto): void => {
		if (alvo === 'porta') acionarPorta();
		else ativarObra(alvo);
	};

	const historico = criarControladorHistorico((n, o) => {
		if (n === 'obra' && o && instDe(o)) {
			if (st.n === 'obra' && st.o === o && !st.v) return;
			void aproximar(o, false, false);
		} else void voltarDir(false);
	});

	const gestos = criarControladorGestos(
		ui.sup,
		st,
		(dx, dy) => {
			arrast = true;
			const rx = 1 - 0.65 * Math.min(1, Math.abs(yawR) / (LIM_YAW * 1.15));
			const ry = 1 - 0.65 * Math.min(1, Math.abs(pitR) / (LIM_PITCH * 1.15));
			yawR = MU.clamp(yawR + dx * 0.14 * rx, -LIM_YAW * 1.35, LIM_YAW * 1.35);
			pitR = MU.clamp(pitR + dy * 0.09 * ry, -LIM_PITCH * 1.35, LIM_PITCH * 1.35);
			agendar();
		},
		() => {
			arrast = false;
			if (!raf && !precisaCam()) setMov(false);
		},
		(alvo) => {
			const hoverPorta = alvo === 'porta';
			const idObra = hoverPorta ? null : alvo;
			atualizarPorta(hoverPorta, undefined);
			if (st.h === idObra) return;
			st.h = idObra;
			if (idObra) notPre(idObra);
			syncDest();
			syncUi();
		},
		ativarAlvo,
		(d, pan) => void trocar(d, pan),
		porta,
	);

	const teclado = criarControladorTeclado(
		st,
		(id) => {
			if (st.f === id) return;
			st.f = id;
			if (id) {
				notPre(id);
				const inst = instDe(id);
				if (inst) ui.anunciar(`Obra ${inst.spec.nome}.`);
			}
			syncDest();
			syncUi();
		},
		ativarObra,
		() => void voltarAoQuarto(),
		(d) => void trocar(d, false),
		(ativo) => {
			atualizarPorta(undefined, ativo);
			if (ativo) ui.anunciar('Porta Contato.');
		},
		acionarPorta,
	);

	const reaplicar = (): void => {
		if (dest || pausada) return;
		cachePoses.clear();
		ui.inv();
		({ largura: st.w, altura: st.ht, dpr } = quarto.obterEstado());
		st.a = vitrines.obterAtivas();
		atualizarAlvosCache();
		obterPoseChegada(st.w, st.ht, dpr, poseBase);
		if (st.o && !instDe(st.o)) {
			st.n = 'quarto';
			st.o = null;
			st.p = false;
		}
		if (!st.e || !instDe(st.e)) st.e = st.a[0]?.spec.id ?? null;
		syncUi();
		ui.inv();

		if (curva) {
			try {
				const dec = Math.max(0, (performance.now() - iniV) / 1000);
				evalCurva(Math.min(curva.dur, dec), true);
				const instD = st.n === 'obra' && !st.p ? instDe(st.o) : null;
				const destPose = st.p && porta
					? calcularPoseAproximacaoPorta(porta, ui.area(st.w, st.ht), st.a)
					: instD
						? poseCache(instD)
						: poseBase;
				curva = planejarViagemCamera(
					poseAtual,
					destPose,
					st.a,
					st.n === 'obra',
					velP,
					velA,
					Math.max(0.4, curva.dur - dec),
					st.s,
				);
				syncVg();
				iniV = performance.now();
				aplicarEDesenhar();
				syncUi();
				agendar();
			} catch (err) {
				abortarMov();
				throw err;
			}
			return;
		}

		if (st.n === 'obra' && st.p && porta) {
			copiar(poseAtual, calcularPoseAproximacaoPorta(porta, ui.area(st.w, st.ht), st.a));
			aplicarEDesenhar();
		} else if (st.n === 'obra' && st.o) {
			const inst = instDe(st.o);
			if (inst) {
				copiar(poseAtual, poseCache(inst));
				aplicarEDesenhar();
			}
		} else if (Math.abs(yaw) > 1e-4 || Math.abs(pit) > 1e-4) {
			aplicarOlharNaChegadaEm(poseBase, yaw, pit, poseAtual);
			aplicarEDesenhar();
		} else {
			copiar(poseAtual, poseBase);
			emitirCam();
		}
		syncUi();
	};

	const onVis = (): void => {
		if (dest || pausada) return;
		if (document.hidden) {
			pausadoEm = performance.now();
			parar();
		} else {
			if (pausadoEm > 0 && curva) iniV += performance.now() - pausadoEm;
			pausadoEm = 0;
			if (precisa()) agendar();
		}
	};

	const acoesPonte = {
		aproximarObra: (id: IdObra) => aproximar(id, false, true),
		aproximarPorta: () => aproximarPorta(false, true),
		voltarAoQuarto: (porTeclado?: boolean) => {
			const ant = st.o ?? st.e;
			const prom = voltarAoQuarto();
			if (porTeclado && ant) teclado.focar(ant);
			return prom;
		},
		destacarAlvo: destacarNavbar,
		girarPorRegua,
		enquadrarAlvoMovel,
		obterSnapshot: () => obterSnap(!dest && !pausada),
	};

	const aplicarAlvoPendenteSeHouver = (): void => {
		const pend = consumirAlvoAposVolta();
		if (!pend) return;
		if (pend === 'porta') void aproximarPorta(false, true);
		else if (instDe(pend)) void aproximar(pend, false, true);
	};

	const ligarTodos = (lista: HTMLElement | null, retomando: boolean): void => {
		ac?.abort();
		ac = new AbortController();
		const s = ac.signal;
		ouvir(document, [['visibilitychange', onVis]], s);
		quarto.definirOuvintePosSincronizacao(reaplicar);
		ui.ligar(s);
		gestos.ligar(s);
		teclado.ligar(s, lista);
		if (retomando) {
			const w = historico.retomar(s);
			if (w?.[0] === 'obra' && w[1] && instDe(w[1])) {
				setDest('obra', w[1], false);
			} else if (w !== null || st.n === 'obra') {
				setDest('quarto', null, false);
			}
		} else historico.iniciar(s);
		atualizarAlvosCache();
		registrarPonteQuarto(acoesPonte);
	};

	const desligarTodos = (total: boolean): void => {
		parar();
		ac?.abort();
		ac = null;
		ui.noFade(quarto.palco.canvas);
		emFade = arrast = false;
		syncVg();
		st.h = st.f = navHoverExterno = null;
		limparPorta();
		quarto.definirOuvintePosSincronizacao(null);
		vitrines.definirDestaque(null);
		gestos.limpar();
		teclado.limpar();
		historico.pausar();
		ui.pausar(total);
		registrarPonteQuarto(null);
	};

	st.e = st.a[0]?.spec.id ?? null;
	ligarTodos(vitrines.elementoHtmlObras, false);
	syncUi();
	emitirCam();
	aplicarAlvoPendenteSeHouver();
	if (pre) {
		const [pts, eraP, g] = pre;
		if (pts.length) gestos.pre(pts, eraP);
		else if (g) {
			if (g[0] === 2) ativarObra(g[1]);
			else if (g[0] === 1) void trocar(g[1], g[2]);
			else {
				const hit = escolherAlvoQuartoPorRaio(g[1], g[2], ui.sup.getBoundingClientRect(), st.c, st.a, porta);
				if (hit) ativarAlvo(hit);
			}
		}
	}

	return {
		pausar() {
			if (dest) return;
			if (pausada) {
				if (!emPassagem()) ui.pausar(false);
				return;
			}
			pausada = true;
			pausadoEm = performance.now();
			desligarTodos(false);
		},
		retomar(listaObras?: HTMLElement | null) {
			if (dest) return;
			const lista = vitrines.reconectarListaObras(listaObras);
			if (pausada) {
				pausada = false;
				if (pausadoEm > 0 && curva) iniV += performance.now() - pausadoEm;
				pausadoEm = 0;
			}
			ligarTodos(lista, true);
			reaplicar();
			syncDest();
			aplicarAlvoPendenteSeHouver();
			if (precisa()) agendar();
		},
		destruir() {
			if (dest) return;
			dest = true;
			pausada = false;
			try {
				cancelarV();
			} finally {
				desligarTodos(true);
				delete document.documentElement.dataset.navEstado;
			}
		},
		_t: [
			() => [
				!dest && !pausada && !emPassagem(),
				pausada,
				st.n,
				st.o,
				st.e,
				navHoverExterno ?? st.h,
				st.f,
				!pausada && (st.v || raf !== 0),
				!pausada && st.v,
				reduzido,
				yaw,
				pit,
				ultEntrar,
				contEntrar,
				poseAtual,
				velP,
				st.s,
				ultC,
			],
			(id, imed) => aproximar(id, Boolean(imed), true),
			(imed) => voltarAoQuarto(imed ? { imediato: true } : undefined),
			(d) => trocar(d, false),
			reaplicar,
			(m: ModoSabotagemNavegacao) => {
				st.s = m;
				if (m === 'laco-nao-para') agendar();
				else if (!precisa()) parar();
			},
			(cb) => {
				aoEntrarCb = cb;
			},
		],
	};
}
