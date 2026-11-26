import * as THREE from 'three';
import {
	obterPalco,
	POLITICA_DPR_PADRAO,
	type CenaPalco,
	type EstadoQualidade,
	type OpcoesMovimentoPalco,
	type Palco,
} from '../palco';
import { atualizarEnquadramentoCamera, calcularEscalaEnquadramento, criarCameraCubo } from '../splash/cena/camera';
import { AZIMUTE_RAD, CORES } from '../splash/cena/constantes';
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
import { BORDA_INTERNA, JANELA_LARGURA, PARAMETROS_QUARTO, PORTA_LARGURA } from './parametros';
import { criarPortaContato, type PortaInterativa } from './porta';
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
	iniciarEmMovimento?: boolean;
	preaquecer?: boolean;
	vitrines?: boolean;
	futuras?: boolean;
}

export interface OpcoesAtivarQuarto {
	iniciarNaPoseFinal?: boolean;
	iniciarEmMovimento?: boolean;
	svgLinhasHlr?: SVGSVGElement | null;
	linhasHlrReaproveitadas?: LinhasHlrReaproveitadas;
}

export type PrimitivasThreeNavegacao = readonly [
	typeof THREE.Vector2,
	typeof THREE.Vector3,
	typeof THREE.Quaternion,
	typeof THREE.Euler,
	typeof THREE.PerspectiveCamera,
	typeof THREE.Raycaster,
	typeof THREE.MathUtils,
];

export type ParametrosNavegacaoQuarto = readonly [
	bMin: number,
	bMax: number,
	uM: number,
	dFoco: number,
	pitch: number,
	fovP: number,
	fovR: number,
	folga: number,
	az: number,
	T: PrimitivasThreeNavegacao,
	avaliarPoseFinal: (largura: number, altura: number, dpr?: number) => EstadoCameraQuarto,
];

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
	readonly parametrosNavegacao: ParametrosNavegacaoQuarto;
	ativar: (pecasTransferidas: PecasReaproveitadas, opcoesAtivar?: OpcoesAtivarQuarto) => void;
	aplicarEntrada: (tSeg: number, renderizar?: boolean) => EstadoCameraQuarto;
	aplicarPoseFinal: (renderizar?: boolean) => EstadoCameraQuarto;
	sinalizarMovimento: (ativo: boolean, opcoes?: OpcoesMovimentoPalco) => void;
	obterQualidade: () => EstadoQualidade;
	definirLuz: (novoEstado: EstadoLuz, renderizar?: boolean) => void;
	obterLuz: () => EstadoLuz;
	obterPorta: () => PortaInterativa | null;
	obterEstado: () => {
		estado: EstadoCameraQuarto;
		tempoEntrada: number;
		largura: number;
		altura: number;
		dpr: number;
	};
	redimensionar: (largura: number, altura: number, dpr?: number) => void;
	renderizarComCamera: (cameraExterna: THREE.Camera, opacidadeHlrForcada?: number) => void;
	definirOuvintePosSincronizacao: (
		ouvinte: ((largura: number, altura: number, dpr: number) => void) | null,
	) => void;
	definirAoDestruir: (ouvinte: (() => void) | null) => void;
	destruir: () => void;
}

export function criarQuarto(opcoes?: OpcoesCriarQuarto): InstanciaQuarto {
	const palco = opcoes?.palco ?? obterPalco();
	const { renderer } = palco;

	const scene = new THREE.Scene();
	scene.name = 'quarto-cena';

	const P = PARAMETROS_QUARTO;
	const camera = new THREE.PerspectiveCamera(P.fovFinalPaisagemGraus, 1, 0.015, 2000);
	const sombraBaseTamanho = opcoes?.opcoesSombra?.tamanhoMapa ?? 4096;
	const sombraBaseSemMomentos = opcoes?.opcoesSombra?.desativarMomentos === true;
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

	const origMateriais = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
	let origParents: Array<THREE.Object3D | null> = [];
	let origVis: Array<readonly [THREE.Object3D, boolean]> = [];

	if (opcoes?.pecasReaproveitadas) {
		pecas = opcoes.pecasReaproveitadas.pecas;
		geometriasPecas = opcoes.pecasReaproveitadas.geometrias;
		materiaisSplashDescartar = opcoes.pecasReaproveitadas.materiaisSplash;
		if (modoPreaquecer) {
			origParents = [pecas.quarto.parent, pecas.w.parent, pecas.r.parent];
			for (const o of [
				pecas.w,
				pecas.r,
				pecas.quarto,
				...['malha-r-solido', 'malha-r-corpo', 'malha-r-quina'].map((n) => pecas.r.getObjectByName(n)),
			]) {
				if (o) origVis.push([o, o.visible]);
			}
		}
		for (const o of [pecas.quarto, pecas.w, pecas.r]) o.removeFromParent();
	} else {
		const construcao = criarPecasCubo(luz.direcaoNormalizada);
		pecas = construcao.pecas;
		geometriasPecas = construcao.descartaveis.geometrias;
		materiaisSplashDescartar = construcao.descartaveis.materiais;
	}

	const objsPecas = [pecas.quarto, pecas.w, pecas.r] as const;
	scene.add(...objsPecas);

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
	matTopoUnico.polygonOffsetFactor = matTopoUnico.polygonOffsetUnits = 0.5;
	matR.polygonOffsetFactor = matR.polygonOffsetUnits = 1;
	matFD.polygonOffsetFactor = matFD.polygonOffsetUnits = 2;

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
		for (const n of ['malha-r-corpo', 'malha-r-solido', 'malha-r-quina', 'malha-r-topo-continuo']) {
			aplicarMat(pecas.r, n, matR, salvarOriginal);
		}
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

	let porta: PortaInterativa | null = null;
	const garantirPorta = (): PortaInterativa => {
		if (!porta) {
			porta = criarPortaContato(luz.estado);
			scene.add(porta.grupo);
		}
		return porta;
	};
	if (!modoPreaquecer) garantirPorta();

	// HLR SVG opcional (criado sob demanda somente se houver svg e t < hlrFimS)
	let svgLinhasHlr = opcoes?.svgLinhasHlr ?? null;
	let cameraOrthoHlr: THREE.OrthographicCamera | null = opcoes?.linhasHlrReaproveitadas?.camera ?? null;
	let linhasHlr: LinhasHLR | null = opcoes?.linhasHlrReaproveitadas?.linhas ?? null;
	let hlrSujo = !opcoes?.linhasHlrReaproveitadas;

	const ajustarHlr = (w: number, h: number): void => {
		if (!cameraOrthoHlr || !linhasHlr) return;
		const escala = calcularEscalaEnquadramento(w, h);
		atualizarEnquadramentoCamera(cameraOrthoHlr, w, h, escala);
		linhasHlr.definirDimensoes(w, h);
		linhasHlr.definirEstadoAnimacao({ escalaCubo: escala });
	};

	const garantirHlr = (): LinhasHLR | null => {
		if (!svgLinhasHlr) return null;
		if (!linhasHlr) {
			cameraOrthoHlr = criarCameraCubo();
			linhasHlr = criarLinhasHLR(pecas, cameraOrthoHlr, svgLinhasHlr);
			ajustarHlr(larguraAtual, alturaAtual);
			hlrSujo = true;
		}
		return linhasHlr;
	};

	const dimsIniciais = palco.obterDimensoes();
	const duracaoEntradaS = vitrines ? Math.max(P.duracaoEntradaS, DURACAO_ENTRADA_VITRINES_S) : P.duracaoEntradaS;
	let larguraAtual = dimsIniciais.largura;
	let alturaAtual = dimsIniciais.altura;
	let dprAtual = dimsIniciais.dpr;
	let tempoAtual = opcoes?.iniciarNaPoseFinal === false ? 0 : duracaoEntradaS;
	let luzExternaSobrescrita = false;
	let destruida = false;
	let rafPreaquecimento = 0;
	let texturasAquecidas = false;
	let ultimoEstado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
	let ouvintePosSincronizacao: ((largura: number, altura: number, dpr: number) => void) | null =
		null;
	let ouvinteDestruir: (() => void) | null = null;

	const sincronizarLuz = (estado: EstadoCameraQuarto): void => {
		const sombra = luz.atualizar({
			renderer,
			expansaoQuarto: estado.expansaoQuarto,
			progressoSol: estado.progressoSol,
			direcaoSol: luzExternaSobrescrita ? undefined : estado.direcaoSol,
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
	};

	const cancelarPreaquecimentoPendente = (): void => {
		if (rafPreaquecimento !== 0) {
			window.cancelAnimationFrame(rafPreaquecimento);
			rafPreaquecimento = 0;
		}
	};

	const coletarTexturasPorta = (p: PortaInterativa | null): THREE.Texture[] => {
		const texs: THREE.Texture[] = [];
		p?.grupo.traverse((obj) => {
			if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial && obj.material.map) {
				texs.push(obj.material.map);
			}
		});
		return texs;
	};

	const obterTexturasAquecer = (): THREE.Texture[] => [
		...(vitrines ? vitrines.obterTexturasPlaquetas() : []),
		...coletarTexturasPorta(porta),
	];

	const garantirRecursosGpuAtivos = (): void => {
		if (destruida || palco.estaContextoPerdido()) return;
		if (!texturasAquecidas) {
			for (const tex of obterTexturasAquecer()) {
				renderer.initTexture(tex);
			}
			texturasAquecidas = true;
		}
	};

	const atualizarLinhas3dEstado = (estado: EstadoCameraQuarto, ocultarLinhas3D = false): void => {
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
	};

	const sincronizarCena = (
		estado: EstadoCameraQuarto,
		tEntrada: number,
		opacidadeHlrOverride?: number,
		ocultarLinhas3D = false,
		preservarCamera = false,
	): void => {
		ultimoEstado = estado;
		if (!preservarCamera) {
			aplicarEstadoNaCameraPerspectiva(camera, estado, larguraAtual, alturaAtual);
		}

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

		sincronizarLuz(estado);
		porta?.sincronizarEntrada({
			t: tEntrada,
			expansaoQuarto: estado.expansaoQuarto,
			bordaMinInterna: estado.bordaMinInterna,
			zPortaCentro: estado.zPortaCentro,
			estadoLuz: luz.estado,
		});

		const sWR = 1 + estado.expansaoQuarto;
		const invS2 = 1 / (sWR * sWR);
		for (const u of uniformesParedes) {
			u.uModoQuarto.value = estado.misturaMateriais;
			u.uEscalaR.value = sWR;
			u.uInvEscala2.value.set(1, 1, 1);
		}
		uniformesParedes[0].uInvEscala2.value.set(invS2, 1, 1);
		uniformesParedes[1].uInvEscala2.value.set(1, 1, invS2);
		uniformesParedes[3].uDiscardDireitaR.value = estado.pesoMascaraDireitaR;
		uniformesParedes[1].uDiscardOmbroR.value = 1.0;

		uniformesPiso.uOpacidade.value = estado.opacidadePiso;
		uniformesPiso.uTomSalaPiso.value = estado.tomSalaPiso;
		uniformesPiso.uMaciezSombra.value = estado.misturaMateriais;

		atualizarLinhas3dEstado(estado, ocultarLinhas3D);

		if (svgLinhasHlr) {
			const opContorno = opacidadeHlrOverride ?? estado.opacidadeHlr;
			const opConstrucao = opacidadeHlrOverride ?? estado.opacidadeConstrucao;
			const s = svgLinhasHlr.style;
			if (opContorno > 0.002 || opConstrucao > 0.002) {
				const hlr = garantirHlr();
				svgLinhasHlr.classList.remove('hidden');
				s.display = 'block';
				s.visibility = 'visible';
				s.opacity = '1';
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
				s.mixBlendMode = opContorno <= 0.002 ? 'darken' : '';
			} else {
				s.opacity = '0';
				s.display = 'none';
				s.mixBlendMode = '';
			}
		}
	};

	const prepararMomentosAntesDoRender = (camAtiva: THREE.Camera): void => {
		if (!luz.precisaAtualizarMomentos()) return;
		if (ultimoEstado.misturaMateriais <= 0.001 && ultimoEstado.opacidadePiso <= 0.001) return;
		luz.atualizarPiramideMomentos(renderer, scene, camAtiva);
		sincronizarLuz(ultimoEstado);
	};

	const desenharCenaAtual = (): void => {
		if (destruida || palco.estaContextoPerdido()) return;
		prepararMomentosAntesDoRender(camera);
		renderer.render(scene, camera);
	};

	const aplicarSombraQualidade = (estadoQualidade: EstadoQualidade): boolean =>
		luz.aplicarOpcoesSombra(
			estadoQualidade.sombraLeve
				? { tamanhoMapa: 2048, desativarMomentos: true }
				: { tamanhoMapa: sombraBaseTamanho, desativarMomentos: sombraBaseSemMomentos },
		);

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

			if (!mudouCss && (ouvintePosSincronizacao || tempoAtual >= P.duracaoEntradaS - 1e-4)) {
				atualizarLinhas3dEstado(ultimoEstado, false);
				return;
			}

			if (mudouCss && cameraOrthoHlr && linhasHlr) {
				ajustarHlr(larguraAtual, alturaAtual);
				hlrSujo = true;
			}

			const estado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
			sincronizarCena(estado, tempoAtual);
			ouvintePosSincronizacao?.(larguraAtual, alturaAtual, dprAtual);
		},
		aoRestaurarContexto: () => {
			if (destruida) return;
			luz.aoRestaurarContexto();
			if (ouvintePosSincronizacao) {
				sincronizarLuz(ultimoEstado);
				return;
			}
			const estado = avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual);
			sincronizarCena(estado, tempoAtual);
		},
		aoMudarQualidade: (estadoQualidade) => {
			if (!destruida && aplicarSombraQualidade(estadoQualidade)) {
				sincronizarLuz(ultimoEstado);
			}
		},
		destruir: () => {
			destruir();
		},
	};

	const lerDimCss = (): readonly [number, number] => [
		Math.max(1, Math.round(palco.canvas.clientWidth || innerWidth || larguraAtual)),
		Math.max(1, Math.round(palco.canvas.clientHeight || innerHeight || alturaAtual)),
	];

	const aplicarEntrada = (tSeg: number, renderizar = true): EstadoCameraQuarto => {
		const [cw, ch] = lerDimCss();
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

	let timerDescartarSplash: number | null = null;
	let matsSplashPendentes: THREE.Material[] = [];

	const descartarMateriaisSplashPendentes = (): void => {
		if (timerDescartarSplash !== null) {
			window.clearTimeout(timerDescartarSplash);
			timerDescartarSplash = null;
		}
		if (matsSplashPendentes.length === 0) return;
		const lista = matsSplashPendentes;
		matsSplashPendentes = [];
		for (const matAntigo of lista) {
			matAntigo.dispose();
		}
	};

	const vincularNoPalco = (iniciarEmMovimento?: boolean): void => {
		palco.definirCena(cenaPalco, {
			redimensionar: false,
			politicaDpr: POLITICA_DPR_PADRAO,
			qualidadeAdaptativa: true,
		});
		if (iniciarEmMovimento) {
			palco.sinalizarMovimento(true, { travarDegrau: true, semDesenhoInicial: true });
		}
		aplicarSombraQualidade(palco.obterQualidade());
	};

	const ativar = (
		pecasTransferidas: PecasReaproveitadas,
		opcoesAtivar?: OpcoesAtivarQuarto,
	): void => {
		if (destruida || ativada) return;
		ativada = true;
		cancelarPreaquecimentoPendente();
		garantirPorta();
		garantirRecursosGpuAtivos();
		luz.marcarSombraSuja();
		geometriasPecas = pecasTransferidas.geometrias;
		materiaisSplashDescartar = pecasTransferidas.materiaisSplash;

		for (const o of objsPecas) o.removeFromParent();
		scene.add(...objsPecas);

		aplicarMateriaisQuarto(false);
		matsSplashPendentes = materiaisSplashDescartar;
		materiaisSplashDescartar = [];
		if (matsSplashPendentes.length > 0) {
			// Descarta materiais antigos da splash somente após a descida encerrar (evita pico em 2,68 s)
			timerDescartarSplash = window.setTimeout(descartarMateriaisSplashPendentes, 2000);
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
		vincularNoPalco(opcoesAtivar?.iniciarEmMovimento);
		const [cw, ch] = lerDimCss();
		const novoDpr = palco.resolverDpr(cw, ch);
		if (cw !== larguraAtual || ch !== alturaAtual) {
			hlrSujo = true;
			ajustarHlr(cw, ch);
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
		const cbDest = ouvinteDestruir;
		ouvinteDestruir = null;
		cbDest?.();
		cancelarPreaquecimentoPendente();
		if (rafSubidaFuturas !== 0) {
			window.cancelAnimationFrame(rafSubidaFuturas);
			rafSubidaFuturas = 0;
		}
		descartarMateriaisSplashPendentes();

		if (palco.obterCenaAtiva() === cenaPalco) {
			palco.definirCena(null, { destruirAnterior: false });
		}

		linhasHlr?.destruir();
		linhasHlr = null;
		linhas3d.destruir();
		vitrines?.destruir();
		porta?.destruir();
		geomQuarto.destruir();
		luz.destruir();

		scene.remove(...objsPecas, linhas3d.grupo, luz.direcional, luz.direcional.target);
		if (porta) scene.remove(porta.grupo);
		if (vitrines) scene.remove(vitrines.grupo);

		if (ativada || !reutilizouPecas) {
			for (const g of geometriasPecas) g.dispose();
		}
		for (const m of [...materiaisParede, matPiso]) m.dispose();
	};

	const aquecerVitrines = (opacidadeHlr?: number): void => {
		if (!vitrines) return;
		sincronizarCena(avaliar(duracaoEntradaS, larguraAtual, alturaAtual, dprAtual), duracaoEntradaS, opacidadeHlr);
		vitrines.aquecerShaders(renderer, scene, camera, () => {
			luz.marcarSombraSuja();
			desenharCenaAtual();
		});
	};

	if (modoPreaquecer) {
		if (!palco.estaContextoPerdido()) {
			const autoUpdAntes = renderer.shadowMap.autoUpdate;
			sincronizarCena(avaliar(0, larguraAtual, alturaAtual, dprAtual), 0, 0);
			const temParalelo = Boolean(renderer.getContext().getExtension('KHR_parallel_shader_compile'));
			const compilarAlvo = (alvo: THREE.Object3D): Promise<unknown> | void =>
				temParalelo
					? renderer.compileAsync(alvo, camera, scene)
					: void renderer.compile(alvo, camera, scene);

			const cenaParedes = new THREE.Scene();
			for (const mat of materiaisParede) {
				const meshMini = new THREE.Mesh(geomQuarto.meshPiso.geometry, mat);
				meshMini.receiveShadow = true;
				cenaParedes.add(meshMini);
			}

			const etapas: Array<() => Promise<unknown> | void> = [
				() => Promise.all([compilarAlvo(cenaParedes), compilarAlvo(geomQuarto.meshPiso)]),
				() => Promise.all([compilarAlvo(linhas3d.grupo), luz.compilarMomentosAsync(renderer)]),
			];
			if (vitrines) {
				const filhos = vitrines.grupo.children;
				for (let i = 0; i < filhos.length; i += 2) {
					const lote = filhos.slice(i, i + 2);
					etapas.push(() => Promise.all(lote.map((f) => compilarAlvo(f))));
				}
			}

			const texsVitrines = vitrines ? vitrines.obterTexturasPlaquetas() : [];
			for (let i = 0; i < texsVitrines.length; i += 2) {
				const lote = texsVitrines.slice(i, i + 2);
				etapas.push(() => {
					for (const tex of lote) renderer.initTexture(tex);
				});
			}

			// Porta Contato criada, compilada e carregada em fatias fora da 1ª tela (sem peso antes da splash)
			etapas.push(() => {
				garantirPorta();
			});
			etapas.push(() => compilarAlvo(garantirPorta().grupo));
			etapas.push(() => {
				const texsPorta = coletarTexturasPorta(porta);
				for (let i = 0; i < Math.min(2, texsPorta.length); i++) renderer.initTexture(texsPorta[i]);
			});
			etapas.push(() => {
				const texsPorta = coletarTexturasPorta(porta);
				for (let i = 2; i < texsPorta.length; i++) renderer.initTexture(texsPorta[i]);
			});

			etapas.push(() => {
				texturasAquecidas = true;
				const autoAnt = renderer.shadowMap.autoUpdate;
				sincronizarCena(avaliar(duracaoEntradaS, larguraAtual, alturaAtual, dprAtual), duracaoEntradaS, 0);
				luz.marcarSombraSuja();
				luz.atualizarPiramideMomentos(renderer, scene, camera);
				renderer.shadowMap.autoUpdate = autoAnt;
				luz.marcarSombraSuja();
			});
			// Pré-upload de VBO/VAO/InputLayout de Line2, Vitrines e Porta no framebuffer padrão (1×1 com escrita desligada)
			etapas.push(() => {
				const gl = renderer.getContext();
				const autoClearAnt = renderer.autoClear;
				const autoUpdAnt = renderer.shadowMap.autoUpdate;
				renderer.autoClear = false;
				renderer.shadowMap.autoUpdate = false;
				gl.colorMask(false, false, false, false);
				gl.depthMask(false);
				renderer.setScissorTest(true);
				renderer.setScissor(0, 0, 1, 1);
				try {
					renderer.render(scene, camera);
				} finally {
					gl.colorMask(true, true, true, true);
					gl.depthMask(true);
					renderer.setScissor(0, 0, larguraAtual, alturaAtual);
					renderer.setScissorTest(false);
					renderer.autoClear = autoClearAnt;
					renderer.shadowMap.autoUpdate = autoUpdAnt;
				}
				sincronizarCena(avaliar(0, larguraAtual, alturaAtual, dprAtual), 0, 0);
			});

			let idxEtapa = 0;
			const passo = (): void => {
				rafPreaquecimento = 0;
				if (destruida || ativada || palco.estaContextoPerdido() || idxEtapa >= etapas.length) return;
				const res = etapas[idxEtapa++]();
				const continuar = (): void => {
					if (!destruida && !ativada && !palco.estaContextoPerdido() && idxEtapa < etapas.length) {
						rafPreaquecimento = window.requestAnimationFrame(passo);
					}
				};
				if (res && typeof res.then === 'function') {
					void res.then(continuar);
				} else {
					continuar();
				}
			};
			rafPreaquecimento = window.requestAnimationFrame(passo);
			renderer.shadowMap.autoUpdate = autoUpdAntes;
		}
		for (const [mesh, matOrig] of origMateriais.entries()) mesh.material = matOrig;
		origMateriais.clear();
		geomQuarto.desanexarTemporario();
		objsPecas.forEach((o, i) => {
			o.removeFromParent();
			origParents[i]?.add(o);
		});
		for (const [o, vis] of origVis) o.visible = vis;
	} else {
		vincularNoPalco(opcoes?.iniciarEmMovimento);
		// Inicializa dimensões, aquece shaders/texturas das Vitrines (0 compilações na descida) e desenha pose inicial
		palco.redimensionarAgora();
		if (vitrines && !palco.estaContextoPerdido()) {
			aquecerVitrines();
			garantirPorta().aquecer(renderer, scene, camera);
			sincronizarCena(avaliar(tempoAtual, larguraAtual, alturaAtual, dprAtual), tempoAtual);
			luz.marcarSombraSuja();
		} else if (!palco.estaContextoPerdido()) {
			garantirPorta().aquecer(renderer, scene, camera);
		}
		palco.desenharAgora();
	}

	const parametrosNavegacao: ParametrosNavegacaoQuarto = [
		-BORDA_INTERNA - P.expansaoFinal,
		BORDA_INTERNA,
		P.alturaOlhosFinal / P.alturaOlhosMetros,
		P.distanciaFocoFinal,
		P.pitchFinalGraus,
		P.fovFinalPaisagemGraus,
		P.fovFinalRetratoGraus,
		P.folgaFinal,
		AZIMUTE_RAD,
		[
			THREE.Vector2,
			THREE.Vector3,
			THREE.Quaternion,
			THREE.Euler,
			THREE.PerspectiveCamera,
			THREE.Raycaster,
			THREE.MathUtils,
		],
		(w, h, dpr = 1) => avaliar(P.duracaoEntradaS, w, h, dpr),
	];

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
		parametrosNavegacao,
		ativar,
		aplicarEntrada,
		aplicarPoseFinal,
		sinalizarMovimento: palco.sinalizarMovimento,
		obterQualidade: palco.obterQualidade,
		definirLuz,
		obterLuz: () => clonarEstadoLuz(luz.estado),
		obterPorta: () => garantirPorta(),
		obterEstado: () => ({
			estado: ultimoEstado,
			tempoEntrada: tempoAtual,
			largura: larguraAtual,
			altura: alturaAtual,
			dpr: dprAtual,
		}),
		redimensionar,
		renderizarComCamera,
		definirOuvintePosSincronizacao: (ouvinte) => {
			ouvintePosSincronizacao = ouvinte;
		},
		definirAoDestruir: (ouvinte) => {
			ouvinteDestruir = ouvinte;
		},
		destruir,
	};
}
