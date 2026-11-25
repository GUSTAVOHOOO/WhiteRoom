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
	type ConjuntoVitrinesQuarto,
	type EstadoLuzVitrines,
	type ModoEntradaVitrines,
} from './vitrines';

export interface PecasReaproveitadas {
	pecas: PecasCubo;
	geometrias: THREE.BufferGeometry[];
	materiaisSplash: THREE.Material[];
}

export interface OpcoesCriarQuarto {
	palco?: Palco;
	pecasReaproveitadas?: PecasReaproveitadas;
	svgLinhasHlr?: SVGSVGElement | null;
	estadoLuz?: EstadoLuz;
	estadoLuzVitrines?: EstadoLuzVitrines;
	iniciarNaPoseFinal?: boolean;
	vitrines?: boolean;
	futuras?: boolean;
	modoEntradaVitrines?: ModoEntradaVitrines;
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
	aplicarEntrada: (tSeg: number, renderizar?: boolean) => EstadoCameraQuarto;
	aplicarPoseFinal: (renderizar?: boolean) => EstadoCameraQuarto;
	definirLuz: (novoEstado: EstadoLuz, renderizar?: boolean) => void;
	obterLuz: () => EstadoLuz;
	obterEstado: () => {
		estado: EstadoCameraQuarto;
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
	const luz = criarControladorLuzQuarto(opcoes?.estadoLuz ?? criarEstadoLuzAprovado());
	scene.add(luz.direcional);
	scene.add(luz.direcional.target);

	const reutilizouPecas = Boolean(opcoes?.pecasReaproveitadas);
	let pecas: PecasCubo;
	let geometriasPecas: THREE.BufferGeometry[];
	let materiaisSplashDescartar: THREE.Material[];

	if (opcoes?.pecasReaproveitadas) {
		pecas = opcoes.pecasReaproveitadas.pecas;
		geometriasPecas = opcoes.pecasReaproveitadas.geometrias;
		materiaisSplashDescartar = opcoes.pecasReaproveitadas.materiaisSplash;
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
	const matTopoSelo = criarMaterialParedeQuarto({
		estadoLuz: luz.estado,
	});
	matTopoSelo.polygonOffsetFactor = -1.5;
	matTopoSelo.polygonOffsetUnits = -1.5;

	const materiaisParede = [matW, matR, matFE, matFD, matTopoSelo];
	const uniformesParedes = materiaisParede.map(
		(m) => m.userData.uniformesQuarto as UniformesMaterialParedeQuarto,
	);

	const aplicarMat = (raiz: THREE.Object3D, nome: string, mat: THREE.Material): void => {
		const obj = raiz.getObjectByName(nome);
		if (obj instanceof THREE.Mesh) {
			obj.material = mat;
		}
	};
	aplicarMat(pecas.w, 'malha-w', matW);
	aplicarMat(pecas.r, 'malha-r-corpo', matR);
	aplicarMat(pecas.r, 'malha-r-solido', matR);
	aplicarMat(pecas.r, 'malha-r-quina', matR);
	aplicarMat(pecas.r, 'malha-r-topo-continuo', matR);
	aplicarMat(pecas.quarto, 'malha-fundo-esquerda', matFE);
	aplicarMat(pecas.quarto, 'malha-fundo-direita', matFD);

	for (const matAntigo of materiaisSplashDescartar) {
		matAntigo.dispose();
	}

	const matPiso = criarMaterialPisoQuarto(luz.estado);
	const uniformesPiso = matPiso.userData.uniformesPisoQuarto as UniformesMaterialPisoQuarto;
	const todosUniformesLuz: UniformesLuzQuarto[] = [...uniformesParedes, uniformesPiso];

	const geomQuarto: ControladorGeometriaQuarto = criarControladorGeometriaQuarto({
		scene,
		pecas,
		matTopoSelo,
		matPiso,
	});

	const linhas3d: Linhas3DQuarto = criarLinhas3DQuarto(pecas);
	scene.add(linhas3d.grupo);

	const paramsUrl =
		typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
	const incluirVitrines = opcoes?.vitrines ?? !(paramsUrl?.has('vazio') ?? false);
	const incluirFuturas = opcoes?.futuras ?? (paramsUrl?.has('futuras') ?? false);
	const modoVitrinesUrl = (paramsUrl?.get('vitrines') ?? '').trim().toLowerCase();
	const modoEntradaVitrines: ModoEntradaVitrines =
		opcoes?.modoEntradaVitrines ??
		(modoVitrinesUrl === 'esmaecem' ? 'esmaecem' : 'sobem');
	const vitrines: ConjuntoVitrinesQuarto | null = incluirVitrines
		? criarConjuntoVitrinesQuarto({
				estadoLuz: luz.estado,
				futuras: incluirFuturas,
				modoEntrada: modoEntradaVitrines,
				luzVitrines: opcoes?.estadoLuzVitrines,
			})
		: null;
	if (vitrines) {
		scene.add(vitrines.grupo);
		todosUniformesLuz.push(...vitrines.uniformesLuz);
	}

	// HLR SVG opcional (criado sob demanda somente se houver svg e t < hlrFimS)
	const svgLinhasHlr = opcoes?.svgLinhasHlr ?? null;
	let cameraOrthoHlr: THREE.OrthographicCamera | null = null;
	let linhasHlr: LinhasHLR | null = null;

	const garantirHlr = (): LinhasHLR | null => {
		if (!svgLinhasHlr) return null;
		if (!linhasHlr) {
			cameraOrthoHlr = criarCameraCubo();
			linhasHlr = criarLinhasHLR(pecas, cameraOrthoHlr, svgLinhasHlr);
			const escala = calcularEscalaEnquadramento(larguraAtual, alturaAtual);
			atualizarEnquadramentoCamera(cameraOrthoHlr, larguraAtual, alturaAtual, escala);
			linhasHlr.definirDimensoes(larguraAtual, alturaAtual);
			linhasHlr.definirEstadoAnimacao({ escalaCubo: escala });
		}
		return linhasHlr;
	};

	const dimsIniciais = palco.obterDimensoes();
	let larguraAtual = dimsIniciais.largura;
	let alturaAtual = dimsIniciais.altura;
	let dprAtual = dimsIniciais.dpr;
	let tempoAtual = opcoes?.iniciarNaPoseFinal === false ? 0 : PARAMETROS_QUARTO.duracaoEntradaS;
	let luzExternaSobrescrita = false;
	let destruida = false;
	let ultimoEstado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);

	const sincronizarCena = (
		estado: EstadoCameraQuarto,
		opacidadeHlrOverride?: number,
		ocultarLinhas3D = false,
	): void => {
		ultimoEstado = estado;
		aplicarEstadoNaCameraPerspectiva(camera, estado, larguraAtual, alturaAtual);

		geomQuarto.atualizar({
			t: estado.t,
			expansao: estado.expansaoQuarto,
			opacidadePiso: estado.opacidadePiso,
		});

		const dirSolAtiva = luzExternaSobrescrita ? undefined : estado.direcaoSol;
		if (vitrines) {
			const mudouSombraVitrines = vitrines.atualizarEntrada({
				t: estado.t,
				expansaoQuarto: estado.expansaoQuarto,
				bordaMinInterna: estado.bordaMinInterna,
				bordaMaxInterna: estado.bordaMaxInterna,
				largura: larguraAtual,
				altura: alturaAtual,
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

		aplicarUniformesLuz(todosUniformesLuz, {
			estadoLuz: luz.estado,
			sombra,
			bordaMinInterna: estado.bordaMinInterna,
			bordaMaxInterna: estado.bordaMaxInterna,
			zPortaMin: estado.zPortaCentro - PORTA_LARGURA * 0.5,
			zPortaMax: estado.zPortaCentro + PORTA_LARGURA * 0.5,
			xJanelaMin: estado.xJanelaCentro - JANELA_LARGURA * 0.5,
			xJanelaMax: estado.xJanelaCentro + JANELA_LARGURA * 0.5,
		});

		const sWR = 1 + estado.expansaoQuarto;
		const invS2 = 1 / (sWR * sWR);
		for (const u of uniformesParedes) {
			u.uModoQuarto.value = estado.misturaMateriais;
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
		uFD.uDiscardDireitaR.value = estado.mascaraDireitaRAtiva ? 1.0 : 0.0;
		const uR = matR.userData.uniformesQuarto as UniformesMaterialParedeQuarto;
		uR.uDiscardOmbroR.value = estado.mascaraDireitaRAtiva ? 1.0 : 0.0;

		uniformesPiso.uOpacidade.value = estado.opacidadePiso;

		const escalaCubo = calcularEscalaEnquadramento(larguraAtual, alturaAtual);
		const opRodape = ocultarLinhas3D
			? 0
			: Math.max(0, Math.min(1, (estado.t - 0.72) / 0.32)) * 0.38;

		linhas3d.atualizar({
			largura: larguraAtual,
			altura: alturaAtual,
			escalaCubo,
			opacidadeContorno: ocultarLinhas3D ? 0 : estado.opacidadeLine2,
			fatorEspessura: estado.fatorEspessuraLine2,
			suavizacaoCor: estado.suavizacaoCorLine2,
			opacidadeRodape: opRodape,
			mostrarPosMascara: !estado.mascaraDireitaRAtiva,
			expansaoQuarto: estado.expansaoQuarto,
		});

		if (svgLinhasHlr) {
			const opHlr = opacidadeHlrOverride ?? estado.opacidadeHlr;
			if (opHlr > 0.002) {
				const hlr = garantirHlr();
				svgLinhasHlr.classList.remove('hidden');
				svgLinhasHlr.style.display = 'block';
				svgLinhasHlr.style.visibility = 'visible';
				svgLinhasHlr.style.opacity = opHlr.toFixed(4);
				hlr?.atualizar();
			} else {
				svgLinhasHlr.style.opacity = '0';
				svgLinhasHlr.style.display = 'none';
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
		for (const u of todosUniformesLuz) {
			u.uMapaMomentos.value = sombra.mapaMomentos;
			u.uUsarMomentos.value = sombra.usarMomentos ? 1.0 : 0.0;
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
			larguraAtual = Math.max(1, Math.round(w));
			alturaAtual = Math.max(1, Math.round(h));
			dprAtual = Math.max(0.5, dpr);

			if (cameraOrthoHlr && linhasHlr) {
				const escala = calcularEscalaEnquadramento(larguraAtual, alturaAtual);
				atualizarEnquadramentoCamera(cameraOrthoHlr, larguraAtual, alturaAtual, escala);
				linhasHlr.definirDimensoes(larguraAtual, alturaAtual);
				linhasHlr.definirEstadoAnimacao({ escalaCubo: escala });
			}

			const estado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
			sincronizarCena(estado);
		},
		aoRestaurarContexto: () => {
			if (destruida) return;
			luz.aoRestaurarContexto();
			const estado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
			sincronizarCena(estado);
		},
		destruir: () => {
			destruir();
		},
	};

	palco.definirCena(cenaPalco, {
		redimensionar: false,
		politicaDpr: POLITICA_DPR_PADRAO,
	});

	const aplicarEntrada = (tSeg: number, renderizar = true): EstadoCameraQuarto => {
		tempoAtual = Math.max(0, Math.min(PARAMETROS_QUARTO.duracaoEntradaS, tSeg));
		const estado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
		sincronizarCena(estado);
		if (renderizar) {
			palco.desenharAgora();
		}
		return estado;
	};

	const aplicarPoseFinal = (renderizar = true): EstadoCameraQuarto =>
		aplicarEntrada(PARAMETROS_QUARTO.duracaoEntradaS, renderizar);

	const definirLuz = (novoEstado: EstadoLuz, renderizar = true): void => {
		luzExternaSobrescrita = true;
		luz.aplicarEstadoLuz(novoEstado);
		const estado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
		sincronizarCena(estado);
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
		sincronizarCena(estado, opacidadeHlrForcada, ocultarLinhas);
		prepararMomentosAntesDoRender(cameraExterna);
		renderer.render(scene, cameraExterna);
	};

	const destruir = (): void => {
		if (destruida) return;
		destruida = true;

		if (palco.obterCenaAtiva() === cenaPalco) {
			palco.definirCena(null, { destruirAnterior: false });
		}

		linhasHlr?.destruir();
		linhasHlr = null;
		linhas3d.destruir();
		vitrines?.destruir();
		geomQuarto.destruir();
		luz.destruir();

		scene.remove(pecas.quarto);
		scene.remove(pecas.w);
		scene.remove(pecas.r);
		scene.remove(linhas3d.grupo);
		if (vitrines) scene.remove(vitrines.grupo);
		scene.remove(luz.direcional);
		scene.remove(luz.direcional.target);

		for (const g of geometriasPecas) g.dispose();
		for (const m of materiaisParede) m.dispose();
		matPiso.dispose();
	};

	// Inicializa dimensões, aquece variantes de shader das Vitrines (0 recompilações na descida) e desenha pose inicial
	palco.redimensionarAgora();
	if (vitrines && !palco.estaContextoPerdido()) {
		const estadoAquecimento = avaliar(PARAMETROS_QUARTO.duracaoEntradaS, larguraAtual, alturaAtual, dprAtual);
		sincronizarCena(estadoAquecimento);
		vitrines.aquecerShaders(renderer, scene, camera);
		luz.marcarSombraSuja();
		prepararMomentosAntesDoRender(camera);
		const estadoReal = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
		sincronizarCena(estadoReal);
		luz.marcarSombraSuja();
	}
	palco.desenharAgora();

	return {
		palco,
		scene,
		camera,
		luz,
		pecas,
		meshPiso: geomQuarto.meshPiso,
		vitrines,
		reutilizouPecas,
		aplicarEntrada,
		aplicarPoseFinal,
		definirLuz,
		obterLuz: () => clonarEstadoLuz(luz.estado),
		obterEstado: () => ({
			estado: ultimoEstado,
			largura: larguraAtual,
			altura: alturaAtual,
			dpr: dprAtual,
		}),
		redimensionar,
		renderizarComCamera,
		destruir,
	};
}
