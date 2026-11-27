import * as THREE from 'three';
import {
	atualizarEnquadramentoCamera,
	calcularEscalaEnquadramento,
	criarCameraCubo,
} from '../splash/cena/camera';
import {
	aplicarEstadoNaCameraPerspectiva,
	avaliar,
	BORDA_INTERNA,
	criarQuarto,
	JANELA_ALTURA,
	JANELA_LARGURA,
	PORTA_ALTURA,
	PORTA_LARGURA,
	type EstadoLuz,
	type InstanciaQuarto,
} from './index';
import type { ControladorModoQuarto } from './modo-quarto';
import type { ControladorNavegacaoQuarto } from './navegacao/tipos';

import { anexarTelemetriaVitrines } from './vitrines/telemetria';

export interface MetricaTrocaProjecaoQuarto {
	largura: number;
	altura: number;
	dpr: number;
	fovInicialGraus: number;
	desvioMaxPxFisico: number;
	desvioMaxPxCss: number;
	passou: boolean;
}

export interface AmostrasPlanosTelaQuarto {
	t: number;
	paredeEsquerda: Array<[number, number]>;
	paredeDireita: Array<[number, number]>;
	piso: Array<[number, number]>;
}

export interface SondasPenumbraQuarto {
	largura: number;
	altura: number;
	perto: {
		descricao: string;
		distanciaProjetorU: number;
		x0: number;
		y0: number;
		x1: number;
		y1: number;
	};
	longe: {
		descricao: string;
		distanciaProjetorU: number;
		x0: number;
		y0: number;
		x1: number;
		y1: number;
	};
}

export interface ApiTelemetriaQuarto {
	seek: (tSeg: number) => void;
	aplicarPoseFinal: () => void;
	definirModoCamera: (modo: 'persp' | 'ortho' | 'topo') => void;
	definirSolGraus: (azimuteGraus: number, elevacaoGraus: number) => void;
	restaurarSolAprovado: () => void;
	medirTrocaProjecao: () => MetricaTrocaProjecaoQuarto;
	obterPontosPlanosTela: (tSeg: number) => AmostrasPlanosTelaQuarto;
	obterSondasPenumbra: () => SondasPenumbraQuarto;
	obterEstado: () => {
		t: number;
		largura: number;
		altura: number;
		dpr: number;
		reutilizouPecas: boolean;
		concluida: boolean;
		movimentoReduzido: boolean;
		cameraMoveuEmReduzido: boolean;
		atualizacoesSombra: number;
		shadowAutoUpdate: boolean;
		shadowNeedsUpdate: boolean;
		infoMemoria: { geometries: number; textures: number; programs: number };
		infoRender: { calls: number; triangles: number; frame: number };
	};
	ciclarEntradaESaida: (vezes: number) => {
		antes: { geometries: number; textures: number; programs: number };
		depois: { geometries: number; textures: number; programs: number };
		amostras: Array<{ ciclo: number; geometries: number; textures: number; programs: number }>;
	};
	obterContadoresRender: () => { renders: number; passesSombra: number };
	zerarContadoresRender: () => void;
	finalizarGpu: () => void;
	renderizarQuadroParado: () => void;
	definirAutoUpdateSombra: (ativo: boolean) => void;
	simularCenaNaoDestruida: () => {
		antes: { geometries: number; textures: number; programs: number };
		depois: { geometries: number; textures: number; programs: number };
	};
	forcarPerdaContexto: () => Promise<boolean>;
	pular: () => Promise<number>;
	sinalizarMovimento: (
		ativo: boolean,
		opcoes?: { travarDegrau?: boolean; semDesenhoInicial?: boolean },
	) => void;
	obterQualidade: () => ReturnType<InstanciaQuarto['obterQualidade']>;
	obterInfoSombra: () => { tamanhoMapa: number; momentosAtivos: boolean };
	desenharComTempo: (tempoMs: number) => void;
	obterCamera: () => {
		posicao: [number, number, number];
		quaternion: [number, number, number, number];
		fov: number;
		aspect: number;
		near: number;
		far: number;
		matrixWorld: number[];
		projectionMatrix: number[];
	};
	obterHistoricoMovimento: () => Array<{ ativo: boolean; tMs: number }>;
	zerarHistoricoMovimento: () => void;
	obterEstatisticasPalco: () => ReturnType<InstanciaQuarto['palco']['obterEstatisticas']>;
	fixarDimensoes: (largura: number, altura: number, dpr: number) => void;
	liberarDimensoes: () => void;
}

declare global {
	interface Window {
		__wrQuarto?: ApiTelemetriaQuarto;
	}
}

export interface ContextoTelemetriaQuarto {
	obterQuarto: () => InstanciaQuarto | null;
	definirQuarto: (novo: InstanciaQuarto | null) => void;
	obterSvgHlr: () => SVGSVGElement | null;
	obterFlagsAnimacao: () => {
		concluida: boolean;
		movimentoReduzido: boolean;
		cameraMoveuEmReduzido: boolean;
	};
	cancelarAnimacao: () => void;
	aoSeek?: (tSeg: number) => void;
	pularAnimacao: () => Promise<number>;
}

/**
 * Módulo de telemetria carregado exclusivamente em `/?quarto*` para o gate Q1.
 * Não é importado pelo produto na home normal.
 */
export function anexarTelemetriaQuarto(
	obterQuarto: () => InstanciaQuarto | null,
	definirQuarto: (novo: InstanciaQuarto | null) => void,
	obterSvgHlr: () => SVGSVGElement | null,
	obterFlags: () => readonly [boolean, boolean, boolean],
	cancelarAnimacao: () => void,
	aoSeek: (tSeg: number) => void,
	pularAnimacao: () => Promise<number>,
): void {
	const ctx: ContextoTelemetriaQuarto = {
		obterQuarto,
		definirQuarto,
		obterSvgHlr,
		obterFlagsAnimacao: () => {
			const [concluida, movimentoReduzido, cameraMoveuEmReduzido] = obterFlags();
			return { concluida, movimentoReduzido, cameraMoveuEmReduzido };
		},
		cancelarAnimacao,
		aoSeek,
		pularAnimacao,
	};
	anexarTelemetriaVitrines(obterQuarto);
	const quartoInicial = ctx.obterQuarto();
	if (!quartoInicial) return;

	const historicoMovimento: Array<{ ativo: boolean; tMs: number }> = [];
	const movInstrumentados = new WeakSet<InstanciaQuarto>();
	const instrumentarMovimento = (q: InstanciaQuarto | null): void => {
		if (!q || movInstrumentados.has(q)) return;
		movInstrumentados.add(q);
		const orig = q.sinalizarMovimento;
		q.sinalizarMovimento = (ativo, opcoes) => {
			historicoMovimento.push({ ativo, tMs: performance.now() });
			orig(ativo, opcoes);
		};
	};
	instrumentarMovimento(quartoInicial);

	const { palco } = quartoInicial;
	const { renderer } = palco;

	// Instrumenta renderer.render sem alterar o comportamento do produto (ignora passes internos de pirâmide MSM)
	let rendersContados = 0;
	let passesSombraContados = 0;
	const renderOrig = renderer.render.bind(renderer);
	renderer.render = ((scene: THREE.Object3D, camera: THREE.Camera) => {
		const ehTelaPrincipal = renderer.getRenderTarget() === null;
		if (ehTelaPrincipal) {
			const vaiAtualizarSombra =
				renderer.shadowMap.enabled &&
				(renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate);
			if (vaiAtualizarSombra) {
				passesSombraContados++;
			}
			rendersContados++;
		}
		return renderOrig(scene, camera);
	}) as typeof renderer.render;

	const cameraOrthoAux = criarCameraCubo();
	const cameraTopoAux = new THREE.OrthographicCamera(-0.6, 0.6, 0.6, -0.6, 0.1, 12);
	let modoCamera: 'persp' | 'ortho' | 'topo' = 'persp';
	let luzBaseAprovada: EstadoLuz = quartoInicial.obterLuz();

	const lerInfoMemoria = () => ({
		geometries: renderer.info.memory.geometries,
		textures: renderer.info.memory.textures,
		programs: renderer.info.programs?.length ?? 0,
	});

	const renderizarNoModoAtual = (quarto: InstanciaQuarto): void => {
		const { estado, tempoEntrada, largura, altura } = quarto.obterEstado();
		if (modoCamera === 'ortho') {
			const escala = calcularEscalaEnquadramento(largura, altura);
			atualizarEnquadramentoCamera(cameraOrthoAux, largura, altura, escala);
			quarto.renderizarComCamera(cameraOrthoAux, 1);
		} else if (modoCamera === 'topo') {
			const e = estado.expansaoQuarto;
			const aspect = largura / Math.max(1, altura);
			const cx = -e * 0.5;
			const cz = -e * 0.5;
			const half = (1 + e) * 0.55;
			cameraTopoAux.position.set(cx, 3.8, cz);
			cameraTopoAux.up.set(-Math.SQRT1_2, 0, -Math.SQRT1_2);
			cameraTopoAux.lookAt(cx, -0.5, cz);
			cameraTopoAux.left = -half * Math.max(1, aspect);
			cameraTopoAux.right = half * Math.max(1, aspect);
			cameraTopoAux.top = half / Math.min(1, aspect);
			cameraTopoAux.bottom = -half / Math.min(1, aspect);
			cameraTopoAux.updateMatrixWorld(true);
			cameraTopoAux.updateProjectionMatrix();
			quarto.renderizarComCamera(cameraTopoAux, 0);
		} else {
			quarto.aplicarEntrada(tempoEntrada, true);
		}
	};

	const api: ApiTelemetriaQuarto = {
		seek(tSeg: number) {
			ctx.cancelarAnimacao();
			const q = ctx.obterQuarto();
			if (!q) return;
			q.aplicarEntrada(tSeg, false);
			renderizarNoModoAtual(q);
			ctx.aoSeek?.(tSeg);
		},

		aplicarPoseFinal() {
			ctx.cancelarAnimacao();
			const q = ctx.obterQuarto();
			if (!q) return;
			q.aplicarPoseFinal(false);
			renderizarNoModoAtual(q);
			ctx.aoSeek?.(99);
		},

		definirModoCamera(modo: 'persp' | 'ortho' | 'topo') {
			modoCamera = modo;
			const q = ctx.obterQuarto();
			if (!q) return;
			renderizarNoModoAtual(q);
		},

		definirSolGraus(azimuteGraus: number, elevacaoGraus: number) {
			const q = ctx.obterQuarto();
			if (!q) return;
			const az = THREE.MathUtils.degToRad(azimuteGraus);
			const el = THREE.MathUtils.degToRad(elevacaoGraus);
			const novaLuz = q.obterLuz();
			novaLuz.direcaoSol
				.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az))
				.normalize();
			q.definirLuz(novaLuz, true);
		},

		restaurarSolAprovado() {
			const q = ctx.obterQuarto();
			if (!q) return;
			q.definirLuz(luzBaseAprovada, true);
		},

		medirTrocaProjecao(): MetricaTrocaProjecaoQuarto {
			const q = ctx.obterQuarto();
			if (!q) {
				return {
					largura: 0,
					altura: 0,
					dpr: 1,
					fovInicialGraus: 0,
					desvioMaxPxFisico: 999,
					desvioMaxPxCss: 999,
					passou: false,
				};
			}
			const { largura, altura, dpr } = q.obterEstado();
			const escala = calcularEscalaEnquadramento(largura, altura);
			atualizarEnquadramentoCamera(cameraOrthoAux, largura, altura, escala);
			cameraOrthoAux.updateMatrixWorld(true);
			cameraOrthoAux.updateProjectionMatrix();

			const st0 = avaliar(0, largura, altura, dpr);
			const camP = new THREE.PerspectiveCamera();
			aplicarEstadoNaCameraPerspectiva(camP, st0, largura, altura);

			const pontos: THREE.Vector3[] = [];
			for (const x of [-0.5, 0.5]) {
				for (const y of [-0.5, 0.5]) {
					for (const z of [-0.5, 0.5]) {
						pontos.push(new THREE.Vector3(x, y, z));
					}
				}
			}
			pontos.push(
				new THREE.Vector3(-BORDA_INTERNA, -0.5, -BORDA_INTERNA),
				new THREE.Vector3(-BORDA_INTERNA, 0.5, -BORDA_INTERNA),
				new THREE.Vector3(-BORDA_INTERNA, 0.175, 0.025),
				new THREE.Vector3(0, 0.175, -BORDA_INTERNA),
				new THREE.Vector3(0, -0.5, 0),
			);

			let maxPxFisico = 0;
			for (const pt of pontos) {
				const vo = pt.clone().project(cameraOrthoAux);
				const vp = pt.clone().project(camP);
				const dxCss = (vo.x - vp.x) * 0.5 * largura;
				const dyCss = (vo.y - vp.y) * 0.5 * altura;
				const errFisico = Math.hypot(dxCss, dyCss) * dpr;
				if (errFisico > maxPxFisico) maxPxFisico = errFisico;
			}

			return {
				largura,
				altura,
				dpr,
				fovInicialGraus: Number(st0.fovInicialGraus.toFixed(4)),
				desvioMaxPxFisico: Number(maxPxFisico.toFixed(4)),
				desvioMaxPxCss: Number((maxPxFisico / dpr).toFixed(4)),
				passou: maxPxFisico <= 0.5,
			};
		},

		obterPontosPlanosTela(tSeg: number): AmostrasPlanosTelaQuarto {
			const q = ctx.obterQuarto();
			if (!q) return { t: tSeg, paredeEsquerda: [], paredeDireita: [], piso: [] };

			const estado = q.aplicarEntrada(tSeg, true);
			const { largura, altura } = q.obterEstado();
			q.scene.updateMatrixWorld(true);

			const meshW = q.pecas.w.getObjectByName('malha-w') as THREE.Mesh;
			const meshRCorpo = q.pecas.r.getObjectByName('malha-r-corpo') as THREE.Mesh;
			const meshRLamina = q.pecas.r.getObjectByName('malha-r-quina') as THREE.Mesh;
			const meshFE = q.pecas.quarto.getObjectByName('malha-fundo-esquerda') as THREE.Mesh;
			const meshFD = q.pecas.quarto.getObjectByName('malha-fundo-direita') as THREE.Mesh;
			const alvos: THREE.Object3D[] = [meshW, meshRCorpo, meshRLamina, meshFE, meshFD];
			if (q.meshPiso.visible) alvos.push(q.meshPiso);

			const ray = new THREE.Raycaster();
			const ndc = new THREE.Vector2();
			const vTmp = new THREE.Vector3();

			const paredeEsquerda: Array<[number, number]> = [];
			const paredeDireita: Array<[number, number]> = [];
			const piso: Array<[number, number]> = [];

			const bMin = estado.bordaMinInterna;
			const bMax = estado.bordaMaxInterna;
			const span = bMax - bMin;

			const testarPonto = (
				pt: THREE.Vector3,
				alvoEsperado: THREE.Object3D,
				destino: Array<[number, number]>,
			): void => {
				vTmp.copy(pt).project(q.camera);
				if (vTmp.z < -1 || vTmp.z > 1 || Math.abs(vTmp.x) > 0.94 || Math.abs(vTmp.y) > 0.94)
					return;
				ndc.set(vTmp.x, vTmp.y);
				ray.setFromCamera(ndc, q.camera);
				const hits = ray.intersectObjects(alvos, false);
				if (hits.length === 0) return;
				const h = hits[0];
				if (h.object !== alvoEsperado) return;
				if (h.point.distanceTo(pt) > 0.04) return;
				const px = Math.round((vTmp.x * 0.5 + 0.5) * largura);
				const py = Math.round((0.5 - vTmp.y * 0.5) * altura);
				if (px < 4 || px >= largura - 4 || py < 4 || py >= altura - 4) return;

				// Garante folga de 3 px da silhueta de paredes frontais para não amostrar a espessura do LineSegments2
				const dxNdc = (3 / largura) * 2;
				const dyNdc = (3 / altura) * 2;
				for (const [ox, oy] of [
					[dxNdc, 0],
					[-dxNdc, 0],
					[0, dyNdc],
					[0, -dyNdc],
				]) {
					ndc.set(vTmp.x + ox, vTmp.y + oy);
					ray.setFromCamera(ndc, q.camera);
					const viz = ray.intersectObjects(alvos, false);
					if (viz.length === 0 || viz[0].object !== alvoEsperado) return;
				}

				destino.push([px, py]);
			};

			const phi1 = 0.7548776662466927;
			const phi2 = 0.5698402909980532;
			const N = 160;

			for (let i = 1; i <= N; i++) {
				const u = (i * phi1) % 1;
				const v = (i * phi2) % 1;
				const y = -0.38 + v * 0.82;
				const z = bMin + 0.05 + u * (span - 0.1);
				if (y < 0.21 && Math.abs(z - estado.zPortaCentro) < PORTA_LARGURA * 0.5 + 0.03) continue;
				testarPonto(new THREE.Vector3(bMin, y, z), meshFE, paredeEsquerda);
			}

			for (let i = 1; i <= N; i++) {
				const u = (i * phi1) % 1;
				const v = (i * phi2) % 1;
				const y = -0.38 + v * 0.82;
				const x = bMin + 0.05 + u * (span - 0.1);
				if (
					y > -0.01 &&
					y < 0.36 &&
					Math.abs(x - estado.xJanelaCentro) < JANELA_LARGURA * 0.5 + 0.03
				) {
					continue;
				}
				testarPonto(new THREE.Vector3(x, y, bMin), meshFD, paredeDireita);
			}

			if (q.meshPiso.visible && estado.opacidadePiso > 0.05) {
				for (let i = 1; i <= N; i++) {
					const u = (i * phi1) % 1;
					const v = (i * phi2) % 1;
					const x = bMin + 0.06 + u * (span - 0.12);
					const z = bMin + 0.06 + v * (span - 0.12);
					testarPonto(new THREE.Vector3(x, -0.5, z), q.meshPiso, piso);
				}
			}

			return { t: Number(tSeg.toFixed(4)), paredeEsquerda, paredeDireita, piso };
		},

		obterSondasPenumbra(): SondasPenumbraQuarto {
			const q = ctx.obterQuarto();
			if (!q) {
				return {
					largura: 0,
					altura: 0,
					perto: { descricao: '', distanciaProjetorU: 0, x0: 0, y0: 0, x1: 0, y1: 0 },
					longe: { descricao: '', distanciaProjetorU: 0, x0: 0, y0: 0, x1: 0, y1: 0 },
				};
			}
			const estado = q.aplicarPoseFinal(false);
			renderizarNoModoAtual(q);
			const { largura, altura } = q.obterEstado();
			const L = estado.direcaoSol;
			const sWR = 1 + estado.expansaoQuarto;
			const camAtiva: THREE.OrthographicCamera | THREE.PerspectiveCamera =
				modoCamera === 'topo' ? cameraTopoAux : q.camera;
			camAtiva.updateMatrixWorld(true);
			camAtiva.updateProjectionMatrix();

			const projPx = (v: THREE.Vector3): [number, number] => {
				const p = v.clone().project(camAtiva);
				return [
					Number(((p.x * 0.5 + 0.5) * largura).toFixed(2)),
					Number(((0.5 - p.y * 0.5) * altura).toFixed(2)),
				];
			};

			const hPerto = 0.1;
			const tPerto = hPerto / L.y;
			const zPertoWall = 0.5 - 0.212 * sWR;
			const xEdgePerto = BORDA_INTERNA - tPerto * L.x;
			const zEdgePerto = zPertoWall - tPerto * L.z;
			const pPerto0 = projPx(new THREE.Vector3(xEdgePerto, -0.5, zEdgePerto + 0.11));
			const pPerto1 = projPx(new THREE.Vector3(xEdgePerto, -0.5, zEdgePerto - 0.11));

			const hLonge = 1.0;
			const tLonge = hLonge / L.y;
			const xWallLonge = 0.5 - 0.11 * sWR;
			const xEdgeLonge = xWallLonge - tLonge * L.x;
			const zEdgeLonge = BORDA_INTERNA - tLonge * L.z;
			const pLonge0 = projPx(new THREE.Vector3(xEdgeLonge, -0.5, zEdgeLonge + 0.16));
			const pLonge1 = projPx(new THREE.Vector3(xEdgeLonge, -0.5, zEdgeLonge - 0.16));

			return {
				largura,
				altura,
				perto: {
					descricao: 'Borda do vão sob o R perto da parede R (h = 0,10 u)',
					distanciaProjetorU: Number(tPerto.toFixed(3)),
					x0: pPerto0[0],
					y0: pPerto0[1],
					x1: pPerto1[0],
					y1: pPerto1[1],
				},
				longe: {
					descricao: 'Borda superior do topo do W projetada no piso (h = 1,00 u)',
					distanciaProjetorU: Number(tLonge.toFixed(3)),
					x0: pLonge0[0],
					y0: pLonge0[1],
					x1: pLonge1[0],
					y1: pLonge1[1],
				},
			};
		},

		obterEstado() {
			const q = ctx.obterQuarto();
			const flags = ctx.obterFlagsAnimacao();
			if (!q) {
				return {
					t: 0,
					largura: 0,
					altura: 0,
					dpr: 1,
					reutilizouPecas: false,
					concluida: flags.concluida,
					movimentoReduzido: flags.movimentoReduzido,
					cameraMoveuEmReduzido: flags.cameraMoveuEmReduzido,
					atualizacoesSombra: 0,
					shadowAutoUpdate: renderer.shadowMap.autoUpdate,
					shadowNeedsUpdate: renderer.shadowMap.needsUpdate,
					infoMemoria: lerInfoMemoria(),
					infoRender: {
						calls: renderer.info.render.calls,
						triangles: renderer.info.render.triangles,
						frame: renderer.info.render.frame,
					},
				};
			}
			const st = q.obterEstado();
			return {
				t: st.tempoEntrada,
				largura: st.largura,
				altura: st.altura,
				dpr: st.dpr,
				reutilizouPecas: q.reutilizouPecas,
				concluida: flags.concluida,
				movimentoReduzido: flags.movimentoReduzido,
				cameraMoveuEmReduzido: flags.cameraMoveuEmReduzido,
				atualizacoesSombra: q.luz.obterContadorAtualizacoesSombra(),
				shadowAutoUpdate: renderer.shadowMap.autoUpdate,
				shadowNeedsUpdate: renderer.shadowMap.needsUpdate,
				infoMemoria: lerInfoMemoria(),
				infoRender: {
					calls: renderer.info.render.calls,
					triangles: renderer.info.render.triangles,
					frame: renderer.info.render.frame,
				},
			};
		},

		ciclarEntradaESaida(vezes: number) {
			ctx.cancelarAnimacao();
			const n = Math.max(1, Math.round(vezes));
			const antes = lerInfoMemoria();
			const amostras: Array<{
				ciclo: number;
				geometries: number;
				textures: number;
				programs: number;
			}> = [];

			for (let i = 1; i <= n; i++) {
				const atual = ctx.obterQuarto();
				atual?.destruir();
				ctx.definirQuarto(null);

				const novo = criarQuarto({
					palco,
					svgLinhasHlr: ctx.obterSvgHlr(),
					iniciarNaPoseFinal: true,
				});
				ctx.definirQuarto(novo);
				instrumentarMovimento(novo);
				luzBaseAprovada = novo.obterLuz();

				const m = lerInfoMemoria();
				amostras.push({ ciclo: i, ...m });
			}

			const depois = lerInfoMemoria();
			return { antes, depois, amostras };
		},

		obterContadoresRender() {
			return {
				renders: rendersContados,
				passesSombra: passesSombraContados,
			};
		},

		zerarContadoresRender() {
			rendersContados = 0;
			passesSombraContados = 0;
		},

		finalizarGpu() {
			renderer.getContext().finish();
		},

		renderizarQuadroParado() {
			const q = ctx.obterQuarto();
			if (!q) return;
			q.palco.desenharAgora();
		},

		definirAutoUpdateSombra(ativo: boolean) {
			renderer.shadowMap.autoUpdate = ativo;
		},

		simularCenaNaoDestruida() {
			const antes = lerInfoMemoria();
			// Desanexa do palco SEM chamar destruir() na cena anterior para simular vazamento de GPU
			palco.definirCena(null, { destruirAnterior: false });
			const vazada = criarQuarto({
				palco,
				svgLinhasHlr: ctx.obterSvgHlr(),
				iniciarNaPoseFinal: true,
			});
			ctx.definirQuarto(vazada);
			const depois = lerInfoMemoria();
			return { antes, depois };
		},

		async forcarPerdaContexto(): Promise<boolean> {
			const gl = renderer.getContext();
			const ext = gl.getExtension('WEBGL_lose_context');
			if (!ext) return false;
			const restaurado = new Promise<boolean>((resolve) => {
				const timer = window.setTimeout(() => resolve(false), 4000);
				palco.canvas.addEventListener(
					'webglcontextrestored',
					() => {
						window.clearTimeout(timer);
						window.requestAnimationFrame(() => {
							window.requestAnimationFrame(() => resolve(true));
						});
					},
					{ once: true },
				);
			});
			ext.loseContext();
			window.setTimeout(() => ext.restoreContext(), 80);
			return restaurado;
		},

		pular() {
			return ctx.pularAnimacao();
		},

		sinalizarMovimento(ativo, opcoes) {
			const q = ctx.obterQuarto();
			q?.sinalizarMovimento(ativo, opcoes);
		},

		obterQualidade() {
			const q = ctx.obterQuarto();
			return q ? q.obterQualidade() : palco.obterQualidade();
		},

		obterInfoSombra() {
			const q = ctx.obterQuarto();
			return q ? q.luz.obterInfoSombra() : { tamanhoMapa: 0, momentosAtivos: false };
		},

		desenharComTempo(tempoMs: number) {
			palco.desenharAgora(tempoMs);
		},

		obterCamera() {
			const q = ctx.obterQuarto();
			if (!q) {
				return {
					posicao: [0, 0, 0],
					quaternion: [0, 0, 0, 1],
					fov: 0,
					aspect: 1,
					near: 0,
					far: 0,
					matrixWorld: [],
					projectionMatrix: [],
				};
			}
			const c = q.camera;
			return {
				posicao: [c.position.x, c.position.y, c.position.z],
				quaternion: [c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w],
				fov: c.fov,
				aspect: c.aspect,
				near: c.near,
				far: c.far,
				matrixWorld: Array.from(c.matrixWorld.elements),
				projectionMatrix: Array.from(c.projectionMatrix.elements),
			};
		},

		obterHistoricoMovimento() {
			return historicoMovimento.slice();
		},

		zerarHistoricoMovimento() {
			historicoMovimento.length = 0;
		},

		obterEstatisticasPalco() {
			return palco.obterEstatisticas();
		},

		fixarDimensoes(largura: number, altura: number, dpr: number) {
			palco.fixarDimensoes(largura, altura, dpr);
		},

		liberarDimensoes() {
			palco.liberarDimensoes();
		},
	};

	window.__wrQuarto = api;
}

export function ligarTelemetriaModo(
	tempoUrl: number | null,
	root: HTMLElement,
	obterRefs: () => readonly [
		InstanciaQuarto | null,
		SVGSVGElement,
		boolean,
		boolean,
		ControladorNavegacaoQuarto | null,
		ControladorModoQuarto,
		typeof import('./navegacao/navegacao')._m | null,
	],
	trocarQuarto: (novo: InstanciaQuarto | null) => void,
	pararEntrada: () => void,
	aplicarLogo: (tSeg: number) => void,
	pularAnimacao: () => Promise<number>,
	reiniciarNav: () => boolean,
	aguardarDetalheTf = false,
): void {
	const obterQuarto = () => obterRefs()[0];
	const q0 = obterQuarto();
	void Promise.all([
		import('./porta-telemetria'),
		q0?.vitrines?.aguardarFuturas() ?? Promise.resolve(),
		aguardarDetalheTf ? (q0?.vitrines?.aguardarDetalheTraceFarm() ?? Promise.resolve(false)) : Promise.resolve(false),
	]).then(([{ anexarTelemetriaPorta }]) => {
		anexarTelemetriaQuarto(
			obterQuarto,
			trocarQuarto,
			() => obterRefs()[1],
			() => {
				const r = obterRefs();
				return [r[2], r[3], false];
			},
			pararEntrada,
			aplicarLogo,
			pularAnimacao,
		);
		anexarTelemetriaPorta(obterQuarto, {
			portaLargura: PORTA_LARGURA,
			portaAltura: PORTA_ALTURA,
			janelaLargura: JANELA_LARGURA,
			janelaAltura: JANELA_ALTURA,
		});
		root.dataset.quartoPronto = '1';
	});
	if (tempoUrl === null) {
		void import('./navegacao/telemetria')
			.then(({ anexarTelemetriaNavegacao }) =>
				anexarTelemetriaNavegacao(
					obterQuarto,
					() => obterRefs()[4],
					() => obterRefs()[5],
					reiniciarNav,
					() => obterRefs()[6],
				),
			)
			.catch(() => {});
	}
}
