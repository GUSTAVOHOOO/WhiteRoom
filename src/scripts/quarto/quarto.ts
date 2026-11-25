import * as THREE from 'three';
import { obterPalco, POLITICA_DPR_PADRAO, type CenaPalco, type Palco } from '../palco';
import { atualizarEnquadramentoCamera, calcularEscalaEnquadramento, criarCameraCubo } from '../splash/cena/camera';
import { CORES } from '../splash/cena/constantes';
import { criarLinhasHLR, type LinhasHLR } from '../splash/cena/linhas';
import { criarPecasCubo, type PecasCubo } from '../splash/cena/pecas';
import {
	aplicarEstadoNaCameraPerspectiva,
	avaliar,
	type EstadoCameraQuarto,
} from './camera';
import { criarControladorGeometriaQuarto, type ControladorGeometriaQuarto } from './geometria';
import { criarLinhas3DQuarto, type Linhas3DQuarto } from './linhas';
import {
	clonarEstadoLuz,
	criarControladorLuzQuarto,
	criarEstadoLuzAprovado,
	type ControladorLuzQuarto,
	type EstadoLuz,
	type OpcoesSombraQuarto,
} from './luz';
import {
	aplicarUniformesLuz,
	criarMaterialParedeQuarto,
	criarMaterialPisoQuarto,
	type UniformesLuzQuarto,
	type UniformesMaterialParedeQuarto,
	type UniformesMaterialPisoQuarto,
} from './materiais';
import { JANELA_LARGURA, PARAMETROS_QUARTO, PORTA_LARGURA } from './parametros';
import {
	criarConjuntoVitrinesQuarto,
	DURACAO_ENTRADA_VITRINES_S,
	type ConjuntoVitrinesQuarto,
	type EstadoLuzVitrines,
} from './vitrines';

export interface LinhasHlrReaproveitadas {
	linhas: LinhasHLR;
	camera: THREE.OrthographicCamera;
}

export interface PecasReaproveitadas {
	pecas: PecasCubo;
	geometrias: THREE.BufferGeometry[];
	materiaisSplash: THREE.Material[];
}

export interface OpcoesCriarQuarto {
	palco?: Palco;
	pecasReaproveitadas?: PecasReaproveitadas;
	svgLinhasHlr?: SVGSVGElement | null;
	linhasHlrReaproveitadas?: LinhasHlrReaproveitadas;
	estadoLuz?: EstadoLuz;
	estadoLuzVitrines?: EstadoLuzVitrines;
	opcoesSombra?: OpcoesSombraQuarto;
	iniciarNaPoseFinal?: boolean;
	preaquecer?: boolean;
	vitrines?: boolean;
	futuras?: boolean;
}

export interface OpcoesAtivarQuarto {
	iniciarNaPoseFinal?: boolean;
	svgLinhasHlr?: SVGSVGElement | null;
	linhasHlrReaproveitadas?: LinhasHlrReaproveitadas;
}

export interface InstanciaQuarto {
	readonly palco: Palco;
	readonly scene: THREE.Scene;
	readonly camera: THREE.PerspectiveCamera;
	readonly luz: ControladorLuzQuarto;
	readonly pecas: PecasCubo;
	readonly meshPiso: THREE.Mesh;
	readonly vitrines: ConjuntoVitrinesQuarto | null;
	readonly reutilizouPecas: boolean;
	readonly duracaoEntradaS: number;
	ativar: (pecasTransferidas: PecasReaproveitadas, opcoesAtivar?: OpcoesAtivarQuarto) => void;
	aplicarEntrada: (tSeg: number, renderizar?: boolean) => EstadoCameraQuarto;
	aplicarPoseFinal: (renderizar?: boolean) => EstadoCameraQuarto;
	definirLuz: (novoEstado: EstadoLuz, renderizar?: boolean) => void;
	obterLuz: () => EstadoLuz;
	obterEstado: () => {
		estado: EstadoCameraQuarto;
		tempoEntrada: number;
		largura: number;
		altura: number;
		dpr: number;
	};
	redimensionar: (largura: number, altura: number, dpr?: number) => void;
	renderizarComCamera: (cameraExterna: THREE.Camera, opacidadeHlrForcada?: number) => void;
	destruir: () => void;
}

export function criarQuarto(opcoes?: OpcoesCriarQuarto): InstanciaQuarto {
	const palco = opcoes?.palco ?? obterPalco();
	const { renderer } = palco;

	const scene = new THREE.Scene();
	scene.name = 'quarto-cena';

	const camera = new THREE.PerspectiveCamera(PARAMETROS_QUARTO.fovFinalPaisagemGraus, 1, 0.015, 2000);
	const luz = criarControladorLuzQuarto(
		opcoes?.estadoLuz ?? criarEstadoLuzAprovado(),
		opcoes?.opcoesSombra,
	);
	scene.add(luz.direcional);
	scene.add(luz.direcional.target);

	const modoPreaquecer = Boolean(opcoes?.preaquecer && opcoes?.pecasReaproveitadas);
	let ativada = !modoPreaquecer;
	const reutilizouPecas = Boolean(opcoes?.pecasReaproveitadas);
	let pecas: PecasCubo;
	let geometriasPecas: THREE.BufferGeometry[];
	let materiaisSplashDescartar: THREE.Material[];

	let origParentQuarto: THREE.Object3D | null = null;
	let origParentW: THREE.Object3D | null = null;
	let origParentR: THREE.Object3D | null = null;
	const origMateriais = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
	let origVisibilidade: {
		w: boolean;
		r: boolean;
		quarto: boolean;
		rSolido?: boolean;
		rCorpo?: boolean;
		rQuina?: boolean;
	} | null = null;

	if (opcoes?.pecasReaproveitadas) {
		pecas = opcoes.pecasReaproveitadas.pecas;
		geometriasPecas = opcoes.pecasReaproveitadas.geometrias;
		materiaisSplashDescartar = opcoes.pecasReaproveitadas.materiaisSplash;
		if (modoPreaquecer) {
			origParentQuarto = pecas.quarto.parent;
			origParentW = pecas.w.parent;
			origParentR = pecas.r.parent;
			origVisibilidade = {
				w: pecas.w.visible,
				r: pecas.r.visible,
				quarto: pecas.quarto.visible,
				rSolido: pecas.r.getObjectByName('malha-r-solido')?.visible,
				rCorpo: pecas.r.getObjectByName('malha-r-corpo')?.visible,
				rQuina: pecas.r.getObjectByName('malha-r-quina')?.visible,
			};
		}
		pecas.quarto.removeFromParent();
		pecas.w.removeFromParent();
		pecas.r.removeFromParent();
	} else {
		const construcao = criarPecasCubo(luz.direcaoNormalizada);
		pecas = construcao.pecas;
		geometriasPecas = construcao.descartaveis.geometrias;
		materiaisSplashDescartar = construcao.descartaveis.materiais;
	}

	scene.add(pecas.quarto);
	scene.add(pecas.w);
	scene.add(pecas.r);

	// Materiais do Quarto (substituem os da splash sobre a mesma geometria das peças)
	const matW = criarMaterialParedeQuarto({
		corExterna: CORES.wExterna,
		normalExterna: new THREE.Vector3(0, 0, 1),
		estadoLuz: luz.estado,
	});
	const matR = criarMaterialParedeQuarto({
		corExterna: CORES.rExterna,
		normalExterna: new THREE.Vector3(1, 0, 0),
		mascaraOmbroR: true,
		estadoLuz: luz.estado,
	});
	const matFE = criarMaterialParedeQuarto({
		ignoraSombraInternaX: true,
		estadoLuz: luz.estado,
	});
	const matFD = criarMaterialParedeQuarto({
		mascaraDireitaR: true,
		estadoLuz: luz.estado,
	});
	const matTopoUnico = criarMaterialParedeQuarto({
		estadoLuz: luz.estado,
	});
	// Ordenação estrita de polygonOffset positivo:
	// LineSegments2 (0 + uBiasProf) < topo único (+0,5) < selo ocre R (+0,75) < R (+1,0) < W/FE (+1,5) < FD (+2,0).
	// Impede qualquer sliver de FD ou de W de vazar por 1 subamostra MSAA na face ocre do R.
	matTopoUnico.polygonOffsetFactor = 0.5;
	matTopoUnico.polygonOffsetUnits = 0.5;
	matR.polygonOffsetFactor = 1.0;
	matR.polygonOffsetUnits = 1.0;
	matFD.polygonOffsetFactor = 2.0;
	matFD.polygonOffsetUnits = 2.0;

	const materiaisParede = [matW, matR, matFE, matFD, matTopoUnico];
	const uniformesParedes = materiaisParede.map(
		(m) => m.userData.uniformesQuarto as UniformesMaterialParedeQuarto,
	);

	const aplicarMat = (raiz: THREE.Object3D, nome: string, mat: THREE.Material, salvarOriginal = false): void => {
		const obj = raiz.getObjectByName(nome);
		if (obj instanceof THREE.Mesh) {
			if (salvarOriginal && !origMateriais.has(obj)) {
				origMateriais.set(obj, obj.material);
			}
			obj.material = mat;
		}
	};
	const aplicarMateriaisQuarto = (salvarOriginal = false): void => {
		aplicarMat(pecas.w, 'malha-w', matW, salvarOriginal);
		aplicarMat(pecas.r, 'malha-r-corpo', matR, salvarOriginal);
		aplicarMat(pecas.r, 'malha-r-solido', matR, salvarOriginal);
		aplicarMat(pecas.r, 'malha-r-quina', matR, salvarOriginal);
		aplicarMat(pecas.r, 'malha-r-topo-continuo', matR, salvarOriginal);
		aplicarMat(pecas.quarto, 'malha-fundo-esquerda', matFE, salvarOriginal);
		aplicarMat(pecas.quarto, 'malha-fundo-direita', matFD, salvarOriginal);
	};
	aplicarMateriaisQuarto(modoPreaquecer);

	if (!modoPreaquecer) {
		for (const matAntigo of materiaisSplashDescartar) {
			matAntigo.dispose();
		}
	}

	const matPiso = criarMaterialPisoQuarto(luz.estado);
	const uniformesPiso = matPiso.userData.uniformesPisoQuarto as UniformesMaterialPisoQuarto;
	const uniformesBaseLuz: UniformesLuzQuarto[] = [...uniformesParedes, uniformesPiso];

	const geomQuarto: ControladorGeometriaQuarto = criarControladorGeometriaQuarto({
		scene,
		pecas,
		matTopoUnico,
		matPiso,
	});

	const linhas3d: Linhas3DQuarto = criarLinhas3DQuarto(pecas);
	scene.add(linhas3d.grupo);

	const paramsUrl =
		typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
	const incluirVitrines = opcoes?.vitrines ?? !(paramsUrl?.has('vazio') ?? false);
	const incluirFuturas = opcoes?.futuras ?? (paramsUrl?.has('futuras') ?? false);
	let rafSubidaFuturas = 0;
	const vitrines: ConjuntoVitrinesQuarto | null = incluirVitrines
		? criarConjuntoVitrinesQuarto({
				estadoLuz: luz.estado,
				futuras: incluirFuturas,
				aoAtualizarFuturas: () => {
					if (destruida || !ativada || !vitrines) return;
					for (const tex of vitrines.obterTexturasPlaquetas()) renderer.initTexture(tex);
					window.cancelAnimationFrame(rafSubidaFuturas);
					const passo = (): void => {
						rafSubidaFuturas = 0;
						if (destruida || !ativada || !vitrines) return;
						aplicarEntrada(tempoAtual, true);
						if (vitrines.temSubidaTardiaAtiva()) rafSubidaFuturas = window.requestAnimationFrame(passo);
					};
					passo();
				},
			})
		: null;
	if (vitrines) {
		scene.add(vitrines.grupo);
	}

	// HLR SVG opcional (criado sob demanda somente se houver svg e t < hlrFimS)
	let svgLinhasHlr = opcoes?.svgLinhasHlr ?? null;
	let cameraOrthoHlr: THREE.OrthographicCamera | null = opcoes?.linhasHlrReaproveitadas?.camera ?? null;
	let linhasHlr: LinhasHLR | null = opcoes?.linhasHlrReaproveitadas?.linhas ?? null;
	let hlrSujo = !opcoes?.linhasHlrReaproveitadas;

	const garantirHlr = (): LinhasHLR | null => {
		if (!svgLinhasHlr) return null;
		if (!linhasHlr) {
			cameraOrthoHlr = criarCameraCubo();
			linhasHlr = criarLinhasHLR(pecas, cameraOrthoHlr, svgLinhasHlr);
			const escala = calcularEscalaEnquadramento(larguraAtual, alturaAtual);
			atualizarEnquadramentoCamera(cameraOrthoHlr, larguraAtual, alturaAtual, escala);
			linhasHlr.definirDimensoes(larguraAtual, alturaAtual);
			linhasHlr.definirEstadoAnimacao({ escalaCubo: escala });
			hlrSujo = true;
		}
		return linhasHlr;
	};

	const dimsIniciais = palco.obterDimensoes();
	const duracaoEntradaS = vitrines
		? Math.max(PARAMETROS_QUARTO.duracaoEntradaS, DURACAO_ENTRADA_VITRINES_S)
		: PARAMETROS_QUARTO.duracaoEntradaS;
	let larguraAtual = dimsIniciais.largura;
	let alturaAtual = dimsIniciais.altura;
	let dprAtual = dimsIniciais.dpr;
	let tempoAtual = opcoes?.iniciarNaPoseFinal === false ? 0 : duracaoEntradaS;
	let luzExternaSobrescrita = false;
	let destruida = false;
	let rafPreaquecimento = 0;
	let texturasAquecidas = false;
	let ultimoEstado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);

	const cancelarPreaquecimentoPendente = (): void => {
		if (rafPreaquecimento !== 0) {
			window.cancelAnimationFrame(rafPreaquecimento);
			rafPreaquecimento = 0;
		}
	};

	const garantirRecursosGpuAtivos = (): void => {
		if (destruida || palco.estaContextoPerdido()) return;
		if (!texturasAquecidas && vitrines) {
			for (const tex of vitrines.obterTexturasPlaquetas()) {
				renderer.initTexture(tex);
			}
			texturasAquecidas = true;
		}
	};

	const sincronizarCena = (
		estado: EstadoCameraQuarto,
		tEntrada: number,
		opacidadeHlrOverride?: number,
		ocultarLinhas3D = false,
	): void => {
		ultimoEstado = estado;
		aplicarEstadoNaCameraPerspectiva(camera, estado, larguraAtual, alturaAtual);

		geomQuarto.atualizar({
			t: estado.t,
			expansao: estado.expansaoQuarto,
			opacidadePiso: estado.opacidadePiso,
			tomSalaPiso: estado.tomSalaPiso,
		});

		const dirSolAtiva = luzExternaSobrescrita ? undefined : estado.direcaoSol;
		if (vitrines) {
			const mudouSombraVitrines = vitrines.atualizarEntrada({
				t: tEntrada,
				expansaoQuarto: estado.expansaoQuarto,
				bordaMinInterna: estado.bordaMinInterna,
				bordaMaxInterna: estado.bordaMaxInterna,
				largura: larguraAtual,
				altura: alturaAtual,
				dpr: dprAtual,
				direcaoSol: dirSolAtiva ?? luz.estado.direcaoSol,
			});
			if (mudouSombraVitrines) {
				luz.marcarSombraSuja();
			}
		}

		const sombra = luz.atualizar({
			renderer,
			expansaoQuarto: estado.expansaoQuarto,
			progressoSol: estado.progressoSol,
			direcaoSol: dirSolAtiva,
		});

		const payloadLuz = {
			estadoLuz: luz.estado,
			sombra,
			bordaMinInterna: estado.bordaMinInterna,
			bordaMaxInterna: estado.bordaMaxInterna,
			zPortaMin: estado.zPortaCentro - PORTA_LARGURA * 0.5,
			zPortaMax: estado.zPortaCentro + PORTA_LARGURA * 0.5,
			xJanelaMin: estado.xJanelaCentro - JANELA_LARGURA * 0.5,
			xJanelaMax: estado.xJanelaCentro + JANELA_LARGURA * 0.5,
		};
		aplicarUniformesLuz(uniformesBaseLuz, payloadLuz);
		if (vitrines) {
			aplicarUniformesLuz(vitrines.uniformesLuz, payloadLuz);
		}

		const sWR = 1 + estado.expansaoQuarto;
		const invS2 = 1 / (sWR * sWR);
		for (const u of uniformesParedes) {
			u.uModoQuarto.value = estado.misturaMateriais;
			u.uEscalaR.value = sWR;
			u.uInvEscala2.value.set(1, 1, 1);
		}
		(matW.userData.uniformesQuarto as UniformesMaterialParedeQuarto).uInvEscala2.value.set(
			invS2,
			1,
			1,
		);
		(matR.userData.uniformesQuarto as UniformesMaterialParedeQuarto).uInvEscala2.value.set(
			1,
			1,
			invS2,
		);

		const uFD = matFD.userData.uniformesQuarto as UniformesMaterialParedeQuarto;
		uFD.uDiscardDireitaR.value = estado.pesoMascaraDireitaR;
		const uR = matR.userData.uniformesQuarto as UniformesMaterialParedeQuarto;
		uR.uDiscardOmbroR.value = 1.0;

		uniformesPiso.uOpacidade.value = estado.opacidadePiso;
		uniformesPiso.uTomSalaPiso.value = estado.tomSalaPiso;
		uniformesPiso.uMaciezSombra.value = estado.misturaMateriais;

		const escalaCubo = calcularEscalaEnquadramento(larguraAtual, alturaAtual);
		const opRodape = ocultarLinhas3D
			? 0
			: Math.max(0, Math.min(1, (estado.t - 0.72) / 0.32)) * 0.38;

		linhas3d.atualizar({
			largura: larguraAtual,
			altura: alturaAtual,
			dpr: dprAtual,
			escalaCubo,
			opacidadeContorno: ocultarLinhas3D ? 0 : estado.opacidadeLine2,
			fatorEspessura: estado.fatorEspessuraLine2,
			suavizacaoCor: estado.suavizacaoCorLine2,
			opacidadeRodape: opRodape,
			pesoMascaraDireitaR: estado.pesoMascaraDireitaR,
			expansaoQuarto: estado.expansaoQuarto,
			modoQuarto: estado.misturaMateriais,
		});

		if (svgLinhasHlr) {
			const opContorno = opacidadeHlrOverride ?? estado.opacidadeHlr;
			const opConstrucao = opacidadeHlrOverride ?? estado.opacidadeConstrucao;
			if (opContorno > 0.002 || opConstrucao > 0.002) {
				const hlr = garantirHlr();
				svgLinhasHlr.classList.remove('hidden');
				svgLinhasHlr.style.display = 'block';
				svgLinhasHlr.style.visibility = 'visible';
				svgLinhasHlr.style.opacity = '1';
				if (hlr && (hlrSujo || estado.expansaoQuarto > 1e-6)) {
					hlr.atualizar();
					hlrSujo = false;
				}
				const pathContorno = svgLinhasHlr.querySelector<SVGPathElement>('[data-hlr-camada="contorno"]');
				const pathConstrucao = svgLinhasHlr.querySelector<SVGPathElement>('[data-hlr-camada="construcao"]');
				if (pathContorno) {
					pathContorno.style.opacity = opContorno.toFixed(4);
					pathContorno.style.display = opContorno > 0.002 ? '' : 'none';
				}
				if (pathConstrucao) {
					pathConstrucao.style.opacity = opConstrucao.toFixed(4);
					pathConstrucao.style.display = opConstrucao > 0.002 ? '' : 'none';
				}
				// Quando o contorno SVG já saiu e apenas as linhas de construção permanecem acima do WebGL,
				// `darken` preserva integralmente o traço claro sobre o fundo off-white sem jamais pintar
				// rastro cinza por cima do contorno preto 3D (ex.: borda direita da curva do R).
				svgLinhasHlr.style.mixBlendMode = opContorno <= 0.002 ? 'darken' : '';
			} else {
				svgLinhasHlr.style.opacity = '0';
				svgLinhasHlr.style.display = 'none';
				svgLinhasHlr.style.mixBlendMode = '';
			}
		}
	};

	const prepararMomentosAntesDoRender = (camAtiva: THREE.Camera): void => {
		if (!luz.precisaAtualizarMomentos()) return;
		if (ultimoEstado.misturaMateriais <= 0.001 && ultimoEstado.opacidadePiso <= 0.001) return;
		luz.atualizarPiramideMomentos(renderer, scene, camAtiva);
		const sombra = luz.atualizar({
			renderer,
			expansaoQuarto: ultimoEstado.expansaoQuarto,
			progressoSol: ultimoEstado.progressoSol,
		});
		for (const u of uniformesBaseLuz) {
			u.uMapaMomentos.value = sombra.mapaMomentos;
			u.uUsarMomentos.value = sombra.usarMomentos ? 1.0 : 0.0;
		}
		if (vitrines) {
			for (const u of vitrines.uniformesLuz) {
				u.uMapaMomentos.value = sombra.mapaMomentos;
				u.uUsarMomentos.value = sombra.usarMomentos ? 1.0 : 0.0;
			}
		}
	};

	const desenharCenaAtual = (): void => {
		if (destruida || palco.estaContextoPerdido()) return;
		prepararMomentosAntesDoRender(camera);
		renderer.render(scene, camera);
	};

	const cenaPalco: CenaPalco = {
		nome: 'quarto',
		quadro: () => {
			desenharCenaAtual();
		},
		redimensionar: (w, h, dpr) => {
			if (destruida) return;
			const novaW = Math.max(1, Math.round(w));
			const novaH = Math.max(1, Math.round(h));
			const mudouCss = novaW !== larguraAtual || novaH !== alturaAtual;
			larguraAtual = novaW;
			alturaAtual = novaH;
			dprAtual = Math.max(0.5, dpr);

			if (mudouCss && cameraOrthoHlr && linhasHlr) {
				const escala = calcularEscalaEnquadramento(larguraAtual, alturaAtual);
				atualizarEnquadramentoCamera(cameraOrthoHlr, larguraAtual, alturaAtual, escala);
				linhasHlr.definirDimensoes(larguraAtual, alturaAtual);
				linhasHlr.definirEstadoAnimacao({ escalaCubo: escala });
				hlrSujo = true;
			}

			const estado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
			sincronizarCena(estado, tempoAtual);
		},
		aoRestaurarContexto: () => {
			if (destruida) return;
			luz.aoRestaurarContexto();
			const estado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
			sincronizarCena(estado, tempoAtual);
		},
		destruir: () => {
			destruir();
		},
	};

	const aplicarEntrada = (tSeg: number, renderizar = true): EstadoCameraQuarto => {
		const cw = Math.max(1, Math.round(palco.canvas.clientWidth || window.innerWidth || larguraAtual));
		const ch = Math.max(1, Math.round(palco.canvas.clientHeight || window.innerHeight || alturaAtual));
		if (ativada && (cw !== larguraAtual || ch !== alturaAtual)) {
			palco.redimensionarAgora();
		}
		tempoAtual = Math.max(0, Math.min(duracaoEntradaS, tSeg));
		const estado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
		sincronizarCena(estado, tempoAtual);
		if (renderizar) {
			palco.desenharAgora();
		}
		return estado;
	};

	const ativar = (
		pecasTransferidas: PecasReaproveitadas,
		opcoesAtivar?: OpcoesAtivarQuarto,
	): void => {
		if (destruida || ativada) return;
		ativada = true;
		cancelarPreaquecimentoPendente();
		garantirRecursosGpuAtivos();
		luz.marcarSombraSuja();
		geometriasPecas = pecasTransferidas.geometrias;
		materiaisSplashDescartar = pecasTransferidas.materiaisSplash;

		pecas.quarto.removeFromParent();
		pecas.w.removeFromParent();
		pecas.r.removeFromParent();
		scene.add(pecas.quarto);
		scene.add(pecas.w);
		scene.add(pecas.r);

		aplicarMateriaisQuarto(false);
		const matsDescartar = materiaisSplashDescartar;
		materiaisSplashDescartar = [];
		if (matsDescartar.length > 0) {
			window.setTimeout(() => {
				for (const matAntigo of matsDescartar) {
					matAntigo.dispose();
				}
			}, 40);
		}
		geomQuarto.reanexar();

		if (opcoesAtivar?.svgLinhasHlr !== undefined) {
			svgLinhasHlr = opcoesAtivar.svgLinhasHlr;
		}
		if (opcoesAtivar?.linhasHlrReaproveitadas) {
			cameraOrthoHlr = opcoesAtivar.linhasHlrReaproveitadas.camera;
			linhasHlr = opcoesAtivar.linhasHlrReaproveitadas.linhas;
			hlrSujo = false;
		}

		tempoAtual = opcoesAtivar?.iniciarNaPoseFinal === false ? 0 : duracaoEntradaS;
		palco.definirCena(cenaPalco, {
			redimensionar: false,
			politicaDpr: POLITICA_DPR_PADRAO,
		});
		const cw = Math.max(1, Math.round(palco.canvas.clientWidth || window.innerWidth || larguraAtual));
		const ch = Math.max(1, Math.round(palco.canvas.clientHeight || window.innerHeight || alturaAtual));
		const novoDpr = POLITICA_DPR_PADRAO(cw, ch, window.devicePixelRatio || 1);
		if (cw !== larguraAtual || ch !== alturaAtual) {
			hlrSujo = true;
			if (cameraOrthoHlr && linhasHlr) {
				const escala = calcularEscalaEnquadramento(cw, ch);
				atualizarEnquadramentoCamera(cameraOrthoHlr, cw, ch, escala);
				linhasHlr.definirDimensoes(cw, ch);
				linhasHlr.definirEstadoAnimacao({ escalaCubo: escala });
			}
		}
		larguraAtual = cw;
		alturaAtual = ch;
		dprAtual = novoDpr;
		palco.aplicarTamanho(cw, ch, novoDpr);
	};

	const aplicarPoseFinal = (renderizar = true): EstadoCameraQuarto => {
		vitrines?.concluirSubidasTardias();
		return aplicarEntrada(duracaoEntradaS, renderizar);
	};

	const definirLuz = (novoEstado: EstadoLuz, renderizar = true): void => {
		luzExternaSobrescrita = true;
		luz.aplicarEstadoLuz(novoEstado);
		const estado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
		sincronizarCena(estado, tempoAtual);
		if (renderizar) {
			palco.desenharAgora();
		}
	};

	const redimensionar = (largura: number, altura: number, dpr?: number): void => {
		if (destruida) return;
		const w = Math.max(1, Math.round(largura));
		const h = Math.max(1, Math.round(altura));
		const ratio = Math.min(dpr ?? (window.devicePixelRatio || 1), 3);
		palco.aplicarTamanho(w, h, ratio);
		cenaPalco.redimensionar(w, h, ratio);
		palco.desenharAgora();
	};

	const renderizarComCamera = (
		cameraExterna: THREE.Camera,
		opacidadeHlrForcada?: number,
	): void => {
		if (destruida || palco.estaContextoPerdido()) return;
		const ocultarLinhas = opacidadeHlrForcada !== undefined && opacidadeHlrForcada >= 0.99;
		const estado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
		sincronizarCena(estado, tempoAtual, opacidadeHlrForcada, ocultarLinhas);
		prepararMomentosAntesDoRender(cameraExterna);
		renderer.render(scene, cameraExterna);
	};

	const destruir = (): void => {
		if (destruida) return;
		destruida = true;
		cancelarPreaquecimentoPendente();
		if (rafSubidaFuturas !== 0) {
			window.cancelAnimationFrame(rafSubidaFuturas);
			rafSubidaFuturas = 0;
		}

		if (palco.obterCenaAtiva() === cenaPalco) {
			palco.definirCena(null, { destruirAnterior: false });
		}

		linhasHlr?.destruir();
		linhasHlr = null;
		linhas3d.destruir();
		vitrines?.destruir();
		geomQuarto.destruir();
		luz.destruir();

		if (pecas.quarto.parent === scene) scene.remove(pecas.quarto);
		if (pecas.w.parent === scene) scene.remove(pecas.w);
		if (pecas.r.parent === scene) scene.remove(pecas.r);
		scene.remove(linhas3d.grupo);
		if (vitrines) scene.remove(vitrines.grupo);
		scene.remove(luz.direcional);
		scene.remove(luz.direcional.target);

		if (ativada || !reutilizouPecas) {
			for (const g of geometriasPecas) g.dispose();
		}
		for (const m of materiaisParede) m.dispose();
		matPiso.dispose();
	};

	if (modoPreaquecer) {
		if (!palco.estaContextoPerdido()) {
			const autoUpdAntes = renderer.shadowMap.autoUpdate;
			sincronizarCena(avaliar(0, larguraAtual, alturaAtual, dprAtual), 0, 0);
			const etapas: Array<() => void> = [];
			if (vitrines) {
				const texs = vitrines.obterTexturasPlaquetas();
				for (let i = 0; i < texs.length; i += 2) {
					const lote = texs.slice(i, i + 2);
					etapas.push(() => {
						for (const tex of lote) renderer.initTexture(tex);
					});
				}
			}
			etapas.push(
				() => {
					texturasAquecidas = true;
					luz.marcarSombraSuja();
					luz.atualizarPiramideMomentos(renderer, scene, camera);
					luz.marcarSombraSuja();
				},
				() => {
					const rt = new THREE.WebGLRenderTarget(4, 4);
					const rtAnt = renderer.getRenderTarget();
					const autoAnt = renderer.shadowMap.autoUpdate;
					const mTmp = new THREE.Mesh(geomQuarto.meshPiso.geometry, matW);
					mTmp.receiveShadow = true;
					mTmp.castShadow = true;
					scene.add(mTmp);
					sincronizarCena(avaliar(duracaoEntradaS, larguraAtual, alturaAtual, dprAtual), duracaoEntradaS, 0);
					renderer.shadowMap.autoUpdate = false;
					renderer.setRenderTarget(rt);
					renderer.render(scene, camera);
					renderer.setRenderTarget(rtAnt);
					scene.remove(mTmp);
					rt.dispose();
					sincronizarCena(avaliar(0, larguraAtual, alturaAtual, dprAtual), 0, 0);
					renderer.shadowMap.autoUpdate = autoAnt;
					luz.marcarSombraSuja();
				},
			);
			const rodarEtapas = (): void => {
				let i = 0;
				const passo = (): void => {
					rafPreaquecimento = 0;
					if (destruida || ativada || palco.estaContextoPerdido() || i >= etapas.length) return;
					etapas[i++]();
					if (i < etapas.length) rafPreaquecimento = window.requestAnimationFrame(passo);
				};
				rafPreaquecimento = window.requestAnimationFrame(passo);
			};
			if (renderer.getContext().getExtension('KHR_parallel_shader_compile')) {
				void Promise.all([renderer.compileAsync(scene, camera), luz.compilarMomentosAsync(renderer)]).then(() => {
					if (!destruida && !ativada) rodarEtapas();
				});
			} else {
				const cenaMini = new THREE.Scene();
				cenaMini.add(new THREE.Mesh(geomQuarto.meshPiso.geometry, matW));
				const alvos: THREE.Object3D[] = [cenaMini, geomQuarto.meshPiso, linhas3d.grupo];
				if (vitrines) alvos.push(vitrines.grupo);
				etapas.unshift(
					...alvos.map((a) => () => renderer.compile(a, camera, scene)),
					() => void luz.compilarMomentosAsync(renderer),
				);
				rodarEtapas();
			}
			renderer.shadowMap.autoUpdate = autoUpdAntes;
		}
		for (const [mesh, matOrig] of origMateriais.entries()) {
			mesh.material = matOrig;
		}
		origMateriais.clear();
		geomQuarto.desanexarTemporario();
		pecas.quarto.removeFromParent();
		pecas.w.removeFromParent();
		pecas.r.removeFromParent();
		origParentQuarto?.add(pecas.quarto);
		origParentW?.add(pecas.w);
		origParentR?.add(pecas.r);
		if (origVisibilidade) {
			pecas.w.visible = origVisibilidade.w;
			pecas.r.visible = origVisibilidade.r;
			pecas.quarto.visible = origVisibilidade.quarto;
			const ms = pecas.r.getObjectByName('malha-r-solido');
			const mc = pecas.r.getObjectByName('malha-r-corpo');
			const mq = pecas.r.getObjectByName('malha-r-quina');
			if (ms && origVisibilidade.rSolido !== undefined) ms.visible = origVisibilidade.rSolido;
			if (mc && origVisibilidade.rCorpo !== undefined) mc.visible = origVisibilidade.rCorpo;
			if (mq && origVisibilidade.rQuina !== undefined) mq.visible = origVisibilidade.rQuina;
		}
	} else {
		palco.definirCena(cenaPalco, {
			redimensionar: false,
			politicaDpr: POLITICA_DPR_PADRAO,
		});
		// Inicializa dimensões, aquece shaders/texturas das Vitrines (0 compilações na descida) e desenha pose inicial
		palco.redimensionarAgora();
		if (vitrines && !palco.estaContextoPerdido()) {
			const estadoAquecimento = avaliar(duracaoEntradaS, larguraAtual, alturaAtual, dprAtual);
			sincronizarCena(estadoAquecimento, duracaoEntradaS);
			vitrines.aquecerShaders(renderer, scene, camera, () => {
				luz.marcarSombraSuja();
				desenharCenaAtual();
			});
			const estadoReal = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
			sincronizarCena(estadoReal, tempoAtual);
			luz.marcarSombraSuja();
		}
		palco.desenharAgora();
	}

	return {
		palco,
		scene,
		camera,
		luz,
		pecas,
		meshPiso: geomQuarto.meshPiso,
		vitrines,
		reutilizouPecas,
		duracaoEntradaS,
		ativar,
		aplicarEntrada,
		aplicarPoseFinal,
		definirLuz,
		obterLuz: () => clonarEstadoLuz(luz.estado),
		obterEstado: () => ({
			estado: ultimoEstado,
			tempoEntrada: tempoAtual,
			largura: larguraAtual,
			altura: alturaAtual,
			dpr: dprAtual,
		}),
		redimensionar,
		renderizarComCamera,
		destruir,
	};
}
