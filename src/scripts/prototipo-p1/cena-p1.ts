import * as THREE from 'three';
import rSvgRaw from '../../assets/logo/perfis/r.svg?raw';
import wSvgRaw from '../../assets/logo/perfis/w.svg?raw';
import {
	atualizarEnquadramentoCamera,
	calcularEscalaEnquadramento,
	criarCameraCubo,
} from '../splash/cena/camera';
import { CORES, ESPESSURA_PAREDE } from '../splash/cena/constantes';
import { criarLinhasHLR, type LinhasHLR } from '../splash/cena/linhas';
import { criarLuzCena, type LuzCena } from '../splash/cena/luz';
import { criarPecasCubo, type PecasCubo } from '../splash/cena/pecas';
import {
	aplicarEstadoNaCameraPerspectiva,
	avaliarEntradaP1,
	BORDA_INTERNA,
	clamp01,
	type EstadoCameraEntrada,
	obterVerticesReferenciaSala,
	VERTICES_REFERENCIA_P1,
} from './cinematica';
import {
	criarControladorGeometriaSala,
	DIMENSOES_VITRINE_M,
	JANELA_ALTURA,
	JANELA_LARGURA,
	PORTA_ALTURA,
	PORTA_LARGURA,
} from './geometria-sala';
import { criarLinhas3DP1, type Linhas3DP1 } from './linhas-p1';
import {
	criarMaterialParedeP1,
	criarMaterialPedestalP1,
	criarMaterialPisoP1,
	type UniformesLuzQuartoComuns,
	type UniformesMaterialParedeP1,
	type UniformesMaterialPedestalP1,
	type UniformesMaterialPisoP1,
} from './materiais-p1';
import {
	type ModoBordaSombraP1,
	type ModoCameraP1,
	type ModoProjetorP1,
	type ModoSalaP1,
	obterPresetSala,
	PARAMETROS_P1,
	SALA_PADRAO_P1,
} from './parametros';

export interface MetricaTrocaProjecao {
	largura: number;
	altura: number;
	dpr: number;
	fovInicialGraus: number;
	desvioMaxPxFisico: number;
	desvioMaxPxCss: number;
	passou: boolean;
}

export interface MetricaSalaELuzP1 {
	sala: ModoSalaP1;
	borda: ModoBordaSombraP1;
	projetor: ModoProjetorP1;
	viewport: { largura: number; altura: number };
	escala: {
		olhoAlturaUnidades: number;
		metrosPorUnidade: number;
		pisoUtilLarguraMetros: number;
		alturaParedeMetros: number;
		passa9x9m: boolean;
	};
	aberturas: {
		fracaoPortaVisivel: number;
		fracaoJanelaVisivel: number;
		topoAbertoVisivel: boolean;
		portaErroRazaoPct: number;
		janelaErroRazaoPct: number;
	};
	vitrines: {
		total: number;
		primeiras4Visiveis: number;
		totalVisiveis: number;
		passagemMinimaMetros: number;
		larguraMetros: number;
		alturaTotalMetros: number;
	};
	luz: {
		fracaoPisoSolDireto: number;
		amostrasPisoVisiveis: number;
		amostrasPisoSol: number;
		manchasNomeadas: {
			valeWEsq: { ok: boolean; amostras: number };
			valeWDir: { ok: boolean; amostras: number };
			furoR: { ok: boolean; amostras: number };
			vaoSobR: { ok: boolean; amostras: number };
			contagem: number;
		};
		paredeEsqNdotL: number;
		paredeDirNdotL: number;
		razaoParedesNdotL: number;
		fracaoPisoTelaVertical: number;
		solFinal: { x: number; y: number; z: number; azimuteGraus: number; elevacaoGraus: number };
	};
}

export interface AmostrasPlanosTela {
	t: number;
	paredeEsquerda: Array<[number, number]>;
	paredeDireita: Array<[number, number]>;
	piso: Array<[number, number]>;
}

export interface SondasPenumbraTela {
	modoCamera: ModoCameraP1;
	largura: number;
	altura: number;
	// Linhas de varredura [x0, y0, x1, y1] em px CSS que cruzam borda perto e borda longe do projetor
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

export interface ResumoTelemetriaP1 {
	amostras: number;
	largura: number;
	altura: number;
	dpr: number;
	sala: ModoSalaP1;
	yawConstanteOk: boolean;
	yawDesvioMaxGraus: number;
	rollConstanteOk: boolean;
	rollDesvioMaxGraus: number;
	pitchMonotonoOk: boolean;
	pitchInicioGraus: number;
	pitchFimGraus: number;
	fovMonotonoOk: boolean;
	fovInicioGraus: number;
	fovFimGraus: number;
	fovEmHlrFimGraus: number;
	hlrSumiuAntesPerspectivaOk: boolean;
	folgaMinimaSolidos: number;
	folgaMinimaEmT: number;
	folgaSolidosOk: boolean;
	velocidadeMaxPxPorS: number;
	velocidadeMaxEmT: number;
	aceleracaoMaxPxPorS2: number;
	aceleracaoMaxEmT: number;
	saltoMaxEntreQuadros60HzPx: number;
	semSaltoOk: boolean;
	// Gate da rodada 3b: cantos do Quarto a 60 Hz e proporção de porta/janela
	cantos60HzSaltoMaxPx: number;
	cantos60HzAcelMaxPxPorS2: number;
	cantos60HzOk: boolean;
	portaErroRazaoMaxPct: number;
	janelaErroRazaoMaxPct: number;
	proporcaoAberturasOk: boolean;
}

export interface CenaP1 {
	renderer: THREE.WebGLRenderer;
	scene: THREE.Scene;
	cameraOrtho: THREE.OrthographicCamera;
	cameraPersp: THREE.PerspectiveCamera;
	cameraTopo: THREE.OrthographicCamera;
	luz: LuzCena;
	pecas: PecasCubo;
	linhas: LinhasHLR;
	aplicarTempo: (tSeg: number) => EstadoCameraEntrada;
	redimensionar: (largura: number, altura: number, dpr?: number, aplicarCameraEntrada?: boolean) => void;
	registrarUniformesLuz: (uniformes: UniformesLuzQuartoComuns) => void;
	renderizarComCamera: (camera?: THREE.Camera) => void;
	obterLimitesPortaJanela: () => {
		bMin: number;
		bMax: number;
		zPortaCentro: number;
		xJanelaCentro: number;
	};
	definirModoCamera: (modo: ModoCameraP1) => void;
	definirSala: (sala: ModoSalaP1) => void;
	definirBordaSombra: (borda: ModoBordaSombraP1) => void;
	definirProjetor: (projetor: ModoProjetorP1) => void;
	definirVitrines: (visiveis: boolean) => void;
	obterEstado: () => {
		estado: EstadoCameraEntrada;
		modoCamera: ModoCameraP1;
		sala: ModoSalaP1;
		borda: ModoBordaSombraP1;
		projetor: ModoProjetorP1;
		vitrines: boolean;
		largura: number;
		altura: number;
		dpr: number;
	};
	medirTrocaProjecao: () => MetricaTrocaProjecao;
	coletarTelemetria: (numAmostras?: number) => ResumoTelemetriaP1;
	medirSalaELuzFinal: () => MetricaSalaELuzP1;
	obterPontosPlanosTela: (tSeg: number) => AmostrasPlanosTela;
	obterSondasPenumbra: () => SondasPenumbraTela;
	destruir: () => void;
}

function extrairPathD(svgRaw: string): string {
	const m = svgRaw.match(/d="([^"]+)"/);
	if (!m) throw new Error('SVG sem atributo d.');
	return m[1];
}

function criarRasterLetra2D(svgRaw: string, N = 180): Uint8Array {
	const canvas = document.createElement('canvas');
	canvas.width = N;
	canvas.height = N;
	const ctx = canvas.getContext('2d');
	if (!ctx) return new Uint8Array(N * N);
	ctx.fillStyle = '#000000';
	ctx.fillRect(0, 0, N, N);
	ctx.scale(N / 1000, N / 1000);
	ctx.fillStyle = '#ffffff';
	ctx.fill(new Path2D(extrairPathD(svgRaw)), 'evenodd');
	const data = ctx.getImageData(0, 0, N, N).data;
	const out = new Uint8Array(N * N);
	for (let i = 0; i < N * N; i++) {
		out[i] = data[i * 4] > 127 ? 1 : 0;
	}
	return out;
}

export function criarCenaP1(canvas: HTMLCanvasElement, svgLinhas: SVGSVGElement): CenaP1 {
	const renderer = new THREE.WebGLRenderer({
		canvas,
		antialias: true,
		alpha: true,
		powerPreference: 'high-performance',
	});
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.NoToneMapping;
	renderer.setClearColor(0x000000, 0);
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.BasicShadowMap;

	const scene = new THREE.Scene();

	const cameraOrtho = criarCameraCubo();
	const cameraPersp = new THREE.PerspectiveCamera(0.25, 1, 0.015, 2000);
	const cameraTopo = new THREE.OrthographicCamera(-0.6, 0.6, 0.6, -0.6, 0.1, 12);
	cameraTopo.position.set(0, 3.5, 0);
	cameraTopo.up.set(-Math.SQRT1_2, 0, -Math.SQRT1_2);
	cameraTopo.lookAt(0, -0.5, 0);
	cameraTopo.updateMatrixWorld(true);
	cameraTopo.updateProjectionMatrix();

	const luz = criarLuzCena();
	// Habilita layer 1 na shadow camera para renderizar os projetores finos invisíveis de W e R
	// mantendo layer 0 ativa para o restante da geometria (câmeras principais só veem layer 0).
	luz.direcional.shadow.camera.layers.enable(1);
	scene.add(luz.direcional);
	scene.add(luz.direcional.target);

	const construcao = criarPecasCubo(luz.direcaoNormalizada);
	const { pecas } = construcao;
	scene.add(pecas.quarto);
	scene.add(pecas.w);
	scene.add(pecas.r);

	const matW = criarMaterialParedeP1({
		corExterna: CORES.wExterna,
		normalExterna: new THREE.Vector3(0, 0, 1),
		direcaoLuz: luz.direcaoNormalizada,
	});
	const matR = criarMaterialParedeP1({
		corExterna: CORES.rExterna,
		normalExterna: new THREE.Vector3(1, 0, 0),
		mascaraOmbroR: true,
		direcaoLuz: luz.direcaoNormalizada,
	});
	const matFE = criarMaterialParedeP1({
		ignoraSombraInternaX: true,
		direcaoLuz: luz.direcaoNormalizada,
	});
	const matFD = criarMaterialParedeP1({
		mascaraDireitaR: true,
		direcaoLuz: luz.direcaoNormalizada,
	});
	const matTopoSelo = criarMaterialParedeP1({
		direcaoLuz: luz.direcaoNormalizada,
	});
	matTopoSelo.polygonOffsetFactor = -1.5;
	matTopoSelo.polygonOffsetUnits = -1.5;
	const materiaisParede = [matW, matR, matFE, matFD, matTopoSelo];
	const uniformesParedes = materiaisParede.map(
		(m) => m.userData.uniformesP1 as UniformesMaterialParedeP1,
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

	for (const matAntigo of construcao.descartaveis.materiais) {
		matAntigo.dispose();
	}

	// Piso interno dinâmico do Quarto em y = -0,5 (cresce continuamente com a planta)
	const matPiso = criarMaterialPisoP1(luz.direcaoNormalizada);
	const uniformesPiso = matPiso.userData.uniformesPisoP1 as UniformesMaterialPisoP1;
	const geomPiso = new THREE.PlaneGeometry(1, 1);
	geomPiso.rotateX(-Math.PI / 2);
	const meshPiso = new THREE.Mesh(geomPiso, matPiso);
	meshPiso.name = 'p1-piso';
	meshPiso.receiveShadow = true;
	meshPiso.castShadow = false;
	meshPiso.visible = false;
	scene.add(meshPiso);

	const matPedestal = criarMaterialPedestalP1(luz.direcaoNormalizada);
	const uniformesPedestal = matPedestal.userData.uniformesPedestalP1 as UniformesMaterialPedestalP1;

	const todosUniformesLuz: UniformesLuzQuartoComuns[] = [
		...uniformesParedes,
		uniformesPiso,
		uniformesPedestal,
	];

	// Controlador de expansão contínua da sala, selos anti-fresta, projetores finos e régua de vitrines
	const geomSala = criarControladorGeometriaSala({
		scene,
		pecas,
		matR,
		matTopoSelo,
		matPedestalVitrine: matPedestal,
	});

	// Linhas HLR (splash) e linhas 3D espessas/finas limpas (LineSegments2)
	const linhas = criarLinhasHLR(pecas, cameraOrtho, svgLinhas);
	const linhas3d: Linhas3DP1 = criarLinhas3DP1(pecas);
	scene.add(linhas3d.grupo);

	const rasN = 180;
	const rasW = criarRasterLetra2D(wSvgRaw, rasN);
	const rasR = criarRasterLetra2D(rSvgRaw, rasN);

	let larguraAtual = 1440;
	let alturaAtual = 900;
	let dprAtual = 1;
	let tempoAtual = 0;
	let modoCamera: ModoCameraP1 = 'persp';
	let sala: ModoSalaP1 = SALA_PADRAO_P1;
	let borda: ModoBordaSombraP1 = 'macia';
	let projetor: ModoProjetorP1 = 'fino';
	let vitrinesVisiveis = false;
	let inicializada = false;
	let destruida = false;
	let ultimoEstado = avaliarEntradaP1(0, larguraAtual, alturaAtual, dprAtual, sala);

	const atualizarLuzEShadowMap = (estado: EstadoCameraEntrada): void => {
		const dir = estado.direcaoSol;
		const e = estado.expansaoSala;
		const cx = -e * 0.5;
		const cz = -e * 0.5;

		luz.direcaoNormalizada.copy(dir);
		luz.direcional.target.position.set(cx, 0, cz);
		luz.direcional.position.set(cx, 0, cz).addScaledVector(dir, 4.0);
		luz.direcional.target.updateMatrixWorld();

		// Em t = 0 mantém exatamente o frustum da splash (±0,95, near 1,5, far 7,5 → 0% pixelmatch).
		// Durante a descida e expansão ajusta o frustum ao tamanho real da sala com profundidade justa.
		const frustumFim = 0.78 + 0.78 * e;
		const frustum = THREE.MathUtils.lerp(0.95, frustumFim, estado.progressoSol);
		const sc = luz.direcional.shadow.camera;
		sc.left = -frustum;
		sc.right = frustum;
		sc.top = frustum;
		sc.bottom = -frustum;
		sc.near = THREE.MathUtils.lerp(1.5, 1.9, estado.progressoSol);
		sc.far = THREE.MathUtils.lerp(7.5, 6.1 + 0.6 * e, estado.progressoSol);
		sc.updateProjectionMatrix();

		luz.direcional.shadow.bias = THREE.MathUtils.lerp(-0.0005, -0.00022, estado.progressoSol);
		luz.direcional.shadow.normalBias = THREE.MathUtils.lerp(0.002, 0.0022, estado.progressoSol);

		const xMin = estado.bordaMinInterna;
		const xMax = estado.bordaMaxInterna;
		const zMin = estado.bordaMinInterna;
		const zMax = estado.bordaMaxInterna;
		const zPortaMin = estado.zPortaCentro - PORTA_LARGURA * 0.5;
		const zPortaMax = estado.zPortaCentro + PORTA_LARGURA * 0.5;
		const xJanMin = estado.xJanelaCentro - JANELA_LARGURA * 0.5;
		const xJanMax = estado.xJanelaCentro + JANELA_LARGURA * 0.5;
		const frustumWidth = sc.right - sc.left;
		const depthRange = sc.far - sc.near;
		const bordaDura = borda === 'dura' ? 1.0 : 0.0;

		for (const u of todosUniformesLuz) {
			u.uDirLuz.value.copy(dir);
			u.uSalaBounds.value.set(xMin, xMax, zMin, zMax);
			u.uPortaZ.value.set(zPortaMin, zPortaMax);
			u.uJanelaX.value.set(xJanMin, xJanMax);
			u.uShadowParams.value.set(
				frustumWidth,
				depthRange,
				PARAMETROS_P1.tanRaioSolarPcss,
				bordaDura,
			);
		}

		const sWR = 1 + e;
		const invS2 = 1 / (sWR * sWR);
		for (const u of uniformesParedes) {
			u.uModoQuarto.value = estado.misturaMateriais;
			u.uInvEscala2.value.set(1, 1, 1);
		}
		(matW.userData.uniformesP1 as UniformesMaterialParedeP1).uInvEscala2.value.set(invS2, 1, 1);
		(matR.userData.uniformesP1 as UniformesMaterialParedeP1).uInvEscala2.value.set(1, 1, invS2);

		const uFD = matFD.userData.uniformesP1 as UniformesMaterialParedeP1;
		uFD.uDiscardDireitaR.value = estado.mascaraDireitaRAtiva ? 1.0 : 0.0;
		const uR = matR.userData.uniformesP1 as UniformesMaterialParedeP1;
		uR.uDiscardOmbroR.value = estado.mascaraDireitaRAtiva ? 1.0 : 0.0;
	};

	const renderizarComEstado = (estado: EstadoCameraEntrada): void => {
		if (destruida) return;
		ultimoEstado = estado;
		const preset = obterPresetSala(estado.sala);

		aplicarEstadoNaCameraPerspectiva(cameraPersp, estado, larguraAtual, alturaAtual);

		// Atualiza geometria da sala (paredes do fundo, W/R, selos, projetores finos, vitrines)
		const opVitrines =
			modoCamera === 'topo'
				? 1
				: clamp01((estado.t - 0.9) / 0.35);
		geomSala.atualizar({
			t: estado.t,
			expansao: estado.expansaoSala,
			preset,
			projetorFinoAtivo: projetor === 'fino',
			fatorProjetorFino: estado.fatorProjetorFino,
			vitrinesVisiveis,
			opacidadeVitrines: opVitrines,
		});

		atualizarLuzEShadowMap(estado);

		// Atualiza piso dinâmico (estende 0,012 sob as paredes internas para zerar vazamento de luz)
		const e = estado.expansaoSala;
		const xPisoMin = -BORDA_INTERNA - e - 0.07; // inclui a soleira da porta
		const xPisoMax = BORDA_INTERNA + 0.012;
		const zPisoMin = -BORDA_INTERNA - e - 0.012;
		const zPisoMax = BORDA_INTERNA + 0.012;
		meshPiso.scale.set(xPisoMax - xPisoMin, 1, zPisoMax - zPisoMin);
		meshPiso.position.set((xPisoMin + xPisoMax) * 0.5, -0.5, (zPisoMin + zPisoMax) * 0.5);

		const opPiso = modoCamera === 'topo' ? 1.0 : estado.opacidadePiso;
		uniformesPiso.uOpacidade.value = opPiso;
		meshPiso.visible = opPiso > 0.002;
		const pisoOpaco = opPiso >= 0.995;
		if (matPiso.depthWrite !== pisoOpaco) {
			matPiso.depthWrite = pisoOpaco;
			matPiso.transparent = !pisoOpaco;
		}

		// Atualiza LineSegments2
		const escalaCubo = calcularEscalaEnquadramento(larguraAtual, alturaAtual);
		const opRodape =
			modoCamera === 'ortho'
				? 0
				: Math.max(0, Math.min(1, (estado.t - 0.72) / 0.32)) * 0.38;
		linhas3d.atualizar({
			largura: larguraAtual,
			altura: alturaAtual,
			escalaCubo,
			opacidadeContorno: modoCamera === 'ortho' ? 0 : estado.opacidadeLine2,
			fatorEspessura: estado.fatorEspessuraLine2,
			suavizacaoCor: estado.suavizacaoCorLine2,
			opacidadeRodape: opRodape,
			mostrarPosMascara: !estado.mascaraDireitaRAtiva,
			modoTopo: modoCamera === 'topo',
			expansaoSala: e,
			kPorta: preset.kPorta,
			kJanela: preset.kJanela,
		});

		// Atualiza HLR SVG
		const opHlr = modoCamera === 'topo' ? 0 : modoCamera === 'ortho' ? 1 : estado.opacidadeHlr;
		if (opHlr > 0.002) {
			svgLinhas.style.display = 'block';
			svgLinhas.style.opacity = opHlr.toFixed(4);
			linhas.atualizar();
		} else {
			svgLinhas.style.opacity = '0';
			svgLinhas.style.display = 'none';
		}

		let camAtiva: THREE.Camera = cameraPersp;
		if (modoCamera === 'ortho') {
			camAtiva = cameraOrtho;
		} else if (modoCamera === 'topo') {
			const aspect = larguraAtual / Math.max(1, alturaAtual);
			const cx = -e * 0.5;
			const cz = -e * 0.5;
			const half = (1 + e) * 0.55;
			cameraTopo.position.set(cx, 3.8, cz);
			cameraTopo.up.set(-Math.SQRT1_2, 0, -Math.SQRT1_2);
			cameraTopo.lookAt(cx, -0.5, cz);
			cameraTopo.left = -half * Math.max(1, aspect);
			cameraTopo.right = half * Math.max(1, aspect);
			cameraTopo.top = half / Math.min(1, aspect);
			cameraTopo.bottom = -half / Math.min(1, aspect);
			cameraTopo.updateMatrixWorld(true);
			cameraTopo.updateProjectionMatrix();
			camAtiva = cameraTopo;
		}

		renderer.render(scene, camAtiva);
	};

	const aplicarTempo = (tSeg: number): EstadoCameraEntrada => {
		tempoAtual = Math.max(0, Math.min(PARAMETROS_P1.duracaoEntradaS, tSeg));
		const estado = avaliarEntradaP1(tempoAtual, larguraAtual, alturaAtual, dprAtual, sala);
		renderizarComEstado(estado);
		return estado;
	};

	const redimensionar = (
		largura: number,
		altura: number,
		dpr?: number,
		aplicarCameraEntrada = true,
	): void => {
		if (destruida) return;
		larguraAtual = Math.max(1, Math.round(largura));
		alturaAtual = Math.max(1, Math.round(altura));
		dprAtual = Math.min(dpr ?? (window.devicePixelRatio || 1), 3);

		renderer.setPixelRatio(dprAtual);
		renderer.setSize(larguraAtual, alturaAtual, false);

		const escala = calcularEscalaEnquadramento(larguraAtual, alturaAtual);
		atualizarEnquadramentoCamera(cameraOrtho, larguraAtual, alturaAtual, escala);
		linhas.definirDimensoes(larguraAtual, alturaAtual);
		linhas.definirEstadoAnimacao({ escalaCubo: escala });

		inicializada = true;
		if (aplicarCameraEntrada) {
			aplicarTempo(tempoAtual);
		} else {
			const preset = obterPresetSala(sala);
			linhas3d.atualizar({
				largura: larguraAtual,
				altura: alturaAtual,
				escalaCubo: escala,
				opacidadeContorno: modoCamera === 'ortho' ? 0 : ultimoEstado.opacidadeLine2,
				fatorEspessura: ultimoEstado.fatorEspessuraLine2,
				suavizacaoCor: ultimoEstado.suavizacaoCorLine2,
				opacidadeRodape: modoCamera === 'ortho' ? 0 : 0.38,
				mostrarPosMascara: !ultimoEstado.mascaraDireitaRAtiva,
				modoTopo: modoCamera === 'topo',
				expansaoSala: ultimoEstado.expansaoSala,
				kPorta: preset.kPorta,
				kJanela: preset.kJanela,
			});
		}
	};

	const registrarUniformesLuz = (u: UniformesLuzQuartoComuns): void => {
		todosUniformesLuz.push(u);
		u.uDirLuz.value.copy(uniformesPiso.uDirLuz.value);
		u.uSalaBounds.value.copy(uniformesPiso.uSalaBounds.value);
		u.uPortaZ.value.copy(uniformesPiso.uPortaZ.value);
		u.uJanelaX.value.copy(uniformesPiso.uJanelaX.value);
		u.uShadowParams.value.copy(uniformesPiso.uShadowParams.value);
	};

	const renderizarComCamera = (camera?: THREE.Camera): void => {
		if (destruida) return;
		renderer.render(scene, camera ?? cameraPersp);
	};

	const obterLimitesPortaJanela = () => ({
		bMin: ultimoEstado.bordaMinInterna,
		bMax: ultimoEstado.bordaMaxInterna,
		zPortaCentro: ultimoEstado.zPortaCentro,
		xJanelaCentro: ultimoEstado.xJanelaCentro,
	});

	const reRenderAtual = (): void => {
		if (!inicializada) return;
		renderizarComEstado(avaliarEntradaP1(tempoAtual, larguraAtual, alturaAtual, dprAtual, sala));
	};

	const definirModoCamera = (modo: ModoCameraP1): void => {
		modoCamera = modo;
		reRenderAtual();
	};

	const definirSala = (s: ModoSalaP1): void => {
		sala = s;
		reRenderAtual();
	};

	const definirBordaSombra = (b: ModoBordaSombraP1): void => {
		borda = b;
		reRenderAtual();
	};

	const definirProjetor = (p: ModoProjetorP1): void => {
		projetor = p;
		reRenderAtual();
	};

	const definirVitrines = (v: boolean): void => {
		vitrinesVisiveis = v;
		reRenderAtual();
	};

	const medirTrocaProjecao = (): MetricaTrocaProjecao => {
		const st0 = avaliarEntradaP1(0, larguraAtual, alturaAtual, dprAtual, sala);
		const camP = new THREE.PerspectiveCamera();
		aplicarEstadoNaCameraPerspectiva(camP, st0, larguraAtual, alturaAtual);
		cameraOrtho.updateMatrixWorld(true);
		cameraOrtho.updateProjectionMatrix();

		const pontos: THREE.Vector3[] = [];
		for (const x of [-0.5, 0.5]) {
			for (const y of [-0.5, 0.5]) {
				for (const z of [-0.5, 0.5]) {
					pontos.push(new THREE.Vector3(x, y, z));
				}
			}
		}
		for (const ref of VERTICES_REFERENCIA_P1) {
			pontos.push(ref.pos.clone());
		}

		let maxPxFisico = 0;
		for (const pt of pontos) {
			const vo = pt.clone().project(cameraOrtho);
			const vp = pt.clone().project(camP);
			const dxCss = (vo.x - vp.x) * 0.5 * larguraAtual;
			const dyCss = (vo.y - vp.y) * 0.5 * alturaAtual;
			const errFisico = Math.hypot(dxCss, dyCss) * dprAtual;
			if (errFisico > maxPxFisico) maxPxFisico = errFisico;
		}

		return {
			largura: larguraAtual,
			altura: alturaAtual,
			dpr: dprAtual,
			fovInicialGraus: Number(st0.fovInicialGraus.toFixed(4)),
			desvioMaxPxFisico: Number(maxPxFisico.toFixed(4)),
			desvioMaxPxCss: Number((maxPxFisico / dprAtual).toFixed(4)),
			passou: maxPxFisico <= 0.5,
		};
	};

	const coletarTelemetria = (numAmostras = 200): ResumoTelemetriaP1 => {
		const n = Math.max(180, Math.round(numAmostras));
		const dt = PARAMETROS_P1.duracaoEntradaS / n;
		const camTemp = new THREE.PerspectiveCamera();
		const preset = obterPresetSala(sala);

		let yawDesvioMax = 0;
		let rollDesvioMax = 0;
		let pitchMonotonoOk = true;
		let fovMonotonoOk = true;
		let pitchAnt = Infinity;
		let fovAnt = -Infinity;
		let pitchInicio = 0;
		let pitchFim = 0;
		let fovInicio = 0;
		let fovFim = 0;
		let fovEmHlrFim = 0;
		let folgaMin = Infinity;
		let folgaMinT = 0;
		let portaErroMax = 0;
		let janelaErroMax = 0;

		const projecoes: Array<Array<[number, number]>> = [];
		const eulerCheck = new THREE.Euler(0, 0, 0, 'YXZ');

		for (let i = 0; i <= n; i++) {
			const t = (i / n) * PARAMETROS_P1.duracaoEntradaS;
			const st = avaliarEntradaP1(t, larguraAtual, alturaAtual, dprAtual, sala);
			aplicarEstadoNaCameraPerspectiva(camTemp, st, larguraAtual, alturaAtual);

			eulerCheck.setFromQuaternion(camTemp.quaternion, 'YXZ');
			const yawDeg = THREE.MathUtils.radToDeg(eulerCheck.y);
			const rollDeg = THREE.MathUtils.radToDeg(eulerCheck.z);
			yawDesvioMax = Math.max(yawDesvioMax, Math.abs(yawDeg - 45));
			rollDesvioMax = Math.max(rollDesvioMax, Math.abs(rollDeg));

			if (i === 0) {
				pitchInicio = st.pitchGraus;
				fovInicio = st.fovGraus;
			}
			if (i === n) {
				pitchFim = st.pitchGraus;
				fovFim = st.fovGraus;
			}
			if (Math.abs(t - PARAMETROS_P1.hlrFimS) <= dt * 0.6) {
				fovEmHlrFim = st.fovGraus;
			}

			if (st.pitchGraus > pitchAnt + 1e-6) pitchMonotonoOk = false;
			if (st.fovGraus < fovAnt - 1e-6) fovMonotonoOk = false;
			pitchAnt = st.pitchGraus;
			fovAnt = st.fovGraus;

			if (st.folgaSolidos < folgaMin) {
				folgaMin = st.folgaSolidos;
				folgaMinT = t;
			}

			const ab = geomSala.medirAberturas(st.expansaoSala, preset);
			if (ab.portaErroRazaoPct > portaErroMax) portaErroMax = ab.portaErroRazaoPct;
			if (ab.janelaErroRazaoPct > janelaErroMax) janelaErroMax = ab.janelaErroRazaoPct;

			const refs = obterVerticesReferenciaSala(
				st.expansaoSala,
				st.zPortaCentro,
				st.xJanelaCentro,
			);
			const pts: Array<[number, number]> = refs.map((ref) => {
				const q = ref.pos.clone().project(camTemp);
				return [(q.x * 0.5 + 0.5) * larguraAtual, (0.5 - q.y * 0.5) * alturaAtual];
			});
			projecoes.push(pts);
		}

		let velMax = 0;
		let velMaxT = 0;
		let accMax = 0;
		let accMaxT = 0;
		for (let i = 1; i <= n; i++) {
			for (let k = 0; k < projecoes[i].length; k++) {
				const vx = (projecoes[i][k][0] - projecoes[i - 1][k][0]) / dt;
				const vy = (projecoes[i][k][1] - projecoes[i - 1][k][1]) / dt;
				const spd = Math.hypot(vx, vy);
				if (spd > velMax) {
					velMax = spd;
					velMaxT = i * dt;
				}
				if (i >= 2) {
					const vx0 = (projecoes[i - 1][k][0] - projecoes[i - 2][k][0]) / dt;
					const vy0 = (projecoes[i - 1][k][1] - projecoes[i - 2][k][1]) / dt;
					const acc = Math.hypot(vx - vx0, vy - vy0) / dt;
					if (acc > accMax) {
						accMax = acc;
						accMaxT = i * dt;
					}
				}
			}
		}

		// Verificação específica a 60 Hz (91 quadros, 0..1,5 s) dos 4 cantos do Quarto em crescimento
		const n60 = 90;
		const dt60 = PARAMETROS_P1.duracaoEntradaS / n60;
		const cantos60: Array<Array<[number, number]>> = [];
		for (let i = 0; i <= n60; i++) {
			const t = i * dt60;
			const st = avaliarEntradaP1(t, larguraAtual, alturaAtual, dprAtual, sala);
			aplicarEstadoNaCameraPerspectiva(camTemp, st, larguraAtual, alturaAtual);
			const bMin = st.bordaMinInterna;
			const ptsCantos = [
				new THREE.Vector3(bMin, -0.5, bMin),
				new THREE.Vector3(bMin, 0.5, bMin),
				new THREE.Vector3(bMin, 0.175, st.zPortaCentro),
				new THREE.Vector3(st.xJanelaCentro, 0.175, bMin),
			].map((v): [number, number] => {
				const q = v.project(camTemp);
				return [(q.x * 0.5 + 0.5) * larguraAtual, (0.5 - q.y * 0.5) * alturaAtual];
			});
			cantos60.push(ptsCantos);
		}
		let cantosSaltoMax = 0;
		let cantosAcelMax = 0;
		for (let i = 1; i <= n60; i++) {
			for (let k = 0; k < 4; k++) {
				const dx = cantos60[i][k][0] - cantos60[i - 1][k][0];
				const dy = cantos60[i][k][1] - cantos60[i - 1][k][1];
				const passo = Math.hypot(dx, dy);
				if (passo > cantosSaltoMax) cantosSaltoMax = passo;
				if (i >= 2) {
					const dx0 = cantos60[i - 1][k][0] - cantos60[i - 2][k][0];
					const dy0 = cantos60[i - 1][k][1] - cantos60[i - 2][k][1];
					const acc = Math.hypot(dx - dx0, dy - dy0) / (dt60 * dt60);
					if (acc > cantosAcelMax) cantosAcelMax = acc;
				}
			}
		}

		const salto60Hz = velMax / 60;
		return {
			amostras: n + 1,
			largura: larguraAtual,
			altura: alturaAtual,
			dpr: dprAtual,
			sala,
			yawConstanteOk: yawDesvioMax < 1e-4,
			yawDesvioMaxGraus: Number(yawDesvioMax.toFixed(6)),
			rollConstanteOk: rollDesvioMax < 1e-4,
			rollDesvioMaxGraus: Number(rollDesvioMax.toFixed(6)),
			pitchMonotonoOk,
			pitchInicioGraus: Number(pitchInicio.toFixed(3)),
			pitchFimGraus: Number(pitchFim.toFixed(3)),
			fovMonotonoOk,
			fovInicioGraus: Number(fovInicio.toFixed(4)),
			fovFimGraus: Number(fovFim.toFixed(3)),
			fovEmHlrFimGraus: Number(fovEmHlrFim.toFixed(4)),
			hlrSumiuAntesPerspectivaOk: fovEmHlrFim <= 0.5,
			folgaMinimaSolidos: Number(folgaMin.toFixed(4)),
			folgaMinimaEmT: Number(folgaMinT.toFixed(3)),
			folgaSolidosOk: folgaMin >= PARAMETROS_P1.folgaMinimaSolidos,
			velocidadeMaxPxPorS: Number(velMax.toFixed(1)),
			velocidadeMaxEmT: Number(velMaxT.toFixed(3)),
			aceleracaoMaxPxPorS2: Number(accMax.toFixed(1)),
			aceleracaoMaxEmT: Number(accMaxT.toFixed(3)),
			saltoMaxEntreQuadros60HzPx: Number(salto60Hz.toFixed(2)),
			semSaltoOk:
				velMax <= PARAMETROS_P1.limiteVelocidadePxPorS &&
				accMax <= PARAMETROS_P1.limiteAceleracaoPxPorS2,
			cantos60HzSaltoMaxPx: Number(cantosSaltoMax.toFixed(2)),
			cantos60HzAcelMaxPxPorS2: Number(cantosAcelMax.toFixed(1)),
			cantos60HzOk:
				cantosSaltoMax <= PARAMETROS_P1.limiteVelocidadePxPorS / 60 &&
				cantosAcelMax <= PARAMETROS_P1.limiteAceleracaoPxPorS2,
			portaErroRazaoMaxPct: Number(portaErroMax.toFixed(4)),
			janelaErroRazaoMaxPct: Number(janelaErroMax.toFixed(4)),
			proporcaoAberturasOk: portaErroMax <= 1.0 && janelaErroMax <= 1.0,
		};
	};

	const amostrarRaster = (ras: Uint8Array, u: number, v: number): boolean => {
		if (u < 0 || u > 1 || v < 0 || v > 1) return false;
		const ix = Math.min(rasN - 1, Math.max(0, Math.floor(u * rasN)));
		const iy = Math.min(rasN - 1, Math.max(0, Math.floor(v * rasN)));
		return ras[iy * rasN + ix] === 1;
	};

	const medirSalaELuzFinal = (): MetricaSalaELuzP1 => {
		const preset = obterPresetSala(sala);
		const stFim = avaliarEntradaP1(
			PARAMETROS_P1.duracaoEntradaS,
			larguraAtual,
			alturaAtual,
			dprAtual,
			sala,
		);
		const camFim = new THREE.PerspectiveCamera();
		aplicarEstadoNaCameraPerspectiva(camFim, stFim, larguraAtual, alturaAtual);

		const e = stFim.expansaoSala;
		const bMin = stFim.bordaMinInterna;
		const bMax = stFim.bordaMaxInterna;
		const larguraInner = bMax - bMin;
		const mPorU = PARAMETROS_P1.alturaOlhosMetros / preset.hOlhosFinal;
		const pisoUtilLarguraMetros = larguraInner * mPorU;
		const alturaParedeMetros = 1.0 * mPorU;

		const L = stFim.direcaoSol;
		const sWR = 1 + e;
		const thick =
			projetor === 'fino' ? PARAMETROS_P1.espessuraProjetorFino : ESPESSURA_PAREDE;

		const acertaSolidoWR = (x: number, y: number, z: number): boolean => {
			if (L.z > 1e-4) {
				const t0 = (BORDA_INTERNA - z) / L.z;
				const t1 = (BORDA_INTERNA + thick - z) / L.z;
				if (t1 > 0) {
					const ta = Math.max(0, t0);
					const passos = thick > 0.04 ? 6 : 2;
					for (let k = 0; k <= passos; k++) {
						const t = ta + (t1 - ta) * (k / passos);
						const px = x + t * L.x;
						const py = y + t * L.y;
						const u = (px - (-0.5 - e)) / sWR;
						const v = 0.5 - py;
						if (amostrarRaster(rasW, u, v)) return true;
					}
				}
			}
			if (L.x > 1e-4) {
				const t0 = (BORDA_INTERNA - x) / L.x;
				const t1 = (BORDA_INTERNA + thick - x) / L.x;
				if (t1 > 0) {
					const ta = Math.max(0, t0);
					const passos = thick > 0.04 ? 6 : 2;
					for (let k = 0; k <= passos; k++) {
						const t = ta + (t1 - ta) * (k / passos);
						const pz = z + t * L.z;
						const py = y + t * L.y;
						const u = (0.5 - pz) / sWR;
						const v = 0.5 - py;
						if (amostrarRaster(rasR, u, v)) return true;
					}
				}
			}
			return false;
		};

		const vTmp = new THREE.Vector3();
		const noQuadro = (pt: THREE.Vector3, margem = 1.0): boolean => {
			vTmp.copy(pt).project(camFim);
			return (
				vTmp.z >= -1 &&
				vTmp.z <= 1 &&
				Math.abs(vTmp.x) <= margem &&
				Math.abs(vTmp.y) <= margem
			);
		};

		// 1. Fração do piso visível com sol direto + contagem das 4 manchas nomeadas (piso + paredes visíveis)
		const G = 88;
		let visPiso = 0;
		let solPiso = 0;
		let cValeWEsq = 0;
		let cValeWDir = 0;
		let cFuroR = 0;
		let cVaoSobR = 0;

		const classificarRaioSol = (x: number, y: number, z: number): void => {
			const tW = L.z > 1e-4 ? (BORDA_INTERNA - z) / L.z : Infinity;
			const tR = L.x > 1e-4 ? (BORDA_INTERNA - x) / L.x : Infinity;
			const tTop = L.y > 1e-4 ? (0.5 - y) / L.y : Infinity;
			if (tTop < tW && tTop < tR) return;
			if (tW < tR) {
				const u = (x + tW * L.x - (-0.5 - e)) / sWR;
				const v = 0.5 - (y + tW * L.y);
				if (u > 0.22 && u < 0.505 && v >= 0 && v < 0.68 && !amostrarRaster(rasW, u, v)) {
					cValeWEsq++;
				} else if (u >= 0.505 && u < 0.785 && v >= 0 && v < 0.64 && !amostrarRaster(rasW, u, v)) {
					cValeWDir++;
				}
			} else {
				const u = (0.5 - (z + tR * L.z)) / sWR;
				const v = 0.5 - (y + tR * L.y);
				if (u > 0.212 && u < 0.785 && v > 0.185 && v < 0.455 && !amostrarRaster(rasR, u, v)) {
					cFuroR++;
				} else if (u > 0.21 && u < 0.99 && v > 0.62 && v <= 1.0 && !amostrarRaster(rasR, u, v)) {
					cVaoSobR++;
				}
			}
		};

		const pt = new THREE.Vector3();
		for (let iz = 0; iz < G; iz++) {
			const z = bMin + ((iz + 0.5) / G) * larguraInner;
			for (let ix = 0; ix < G; ix++) {
				const x = bMin + ((ix + 0.5) / G) * larguraInner;
				pt.set(x, -0.5, z);
				if (!noQuadro(pt)) continue;
				visPiso++;
				if (!acertaSolidoWR(x, -0.5, z)) {
					solPiso++;
					classificarRaioSol(x, -0.5, z);
				}
			}
		}

		// Também conta manchas que sobem pelas paredes visíveis do fundo (briefing-r3 item 3)
		const Wg = 40;
		for (let iy = 0; iy < Wg; iy++) {
			const y = -0.5 + ((iy + 0.5) / Wg) * 1.0;
			for (let is = 0; is < Wg; is++) {
				const s = bMin + ((is + 0.5) / Wg) * larguraInner;
				// fundo-esquerda
				const naPorta =
					y < 0.175 && Math.abs(s - stFim.zPortaCentro) < PORTA_LARGURA * 0.5;
				if (!naPorta) {
					pt.set(bMin, y, s);
					if (noQuadro(pt) && !acertaSolidoWR(bMin, y, s)) {
						classificarRaioSol(bMin, y, s);
					}
				}
				// fundo-direita
				const naJanela =
					y > 0.025 &&
					y < 0.325 &&
					Math.abs(s - stFim.xJanelaCentro) < JANELA_LARGURA * 0.5;
				if (!naJanela) {
					pt.set(s, y, bMin);
					if (noQuadro(pt) && !acertaSolidoWR(s, y, bMin)) {
						classificarRaioSol(s, y, bMin);
					}
				}
			}
		}

		const limiarMancha = 20;
		const valeWEsqOk = cValeWEsq >= limiarMancha;
		const valeWDirOk = cValeWDir >= limiarMancha;
		const furoROk = cFuroR >= limiarMancha;
		const vaoSobROk = cVaoSobR >= limiarMancha;
		const contagemManchas =
			(valeWEsqOk ? 1 : 0) + (valeWDirOk ? 1 : 0) + (furoROk ? 1 : 0) + (vaoSobROk ? 1 : 0);

		// 2. Porta, janela, topo aberto e fração vertical de piso
		const cantoFundoPiso = new THREE.Vector3(bMin, -0.5, bMin).project(camFim);
		const cantoFundoTopo = new THREE.Vector3(bMin, 0.5, bMin).project(camFim);
		const yBasePx = (0.5 - cantoFundoPiso.y * 0.5) * alturaAtual;
		const fracaoPisoTelaVertical = clamp01((alturaAtual - yBasePx) / alturaAtual);

		let portaIn = 0;
		let janelaIn = 0;
		const zP0 = stFim.zPortaCentro - PORTA_LARGURA * 0.5;
		const xJ0 = stFim.xJanelaCentro - JANELA_LARGURA * 0.5;
		for (let i = 0; i < 10; i++) {
			for (let j = 0; j < 10; j++) {
				pt.set(bMin, -0.5 + ((i + 0.5) / 10) * PORTA_ALTURA, zP0 + ((j + 0.5) / 10) * PORTA_LARGURA);
				if (noQuadro(pt)) portaIn++;
				pt.set(xJ0 + ((j + 0.5) / 10) * JANELA_LARGURA, 0.025 + ((i + 0.5) / 10) * JANELA_ALTURA, bMin);
				if (noQuadro(pt)) janelaIn++;
			}
		}
		const ab = geomSala.medirAberturas(e, preset);

		// 3. Visibilidade das 6 Vitrines
		const vitrines = geomSala.obterCentrosVitrinesMundo(e, preset);
		let primeiras4Visiveis = 0;
		let totalVisiveis = 0;
		let passagemMin = Infinity;
		vitrines.forEach((v, idx) => {
			if (v.passagemMinMetros < passagemMin) passagemMin = v.passagemMinMetros;
			const vis = noQuadro(v.centro, 0.96);
			if (vis) {
				totalVisiveis++;
				if (idx < 4) primeiras4Visiveis++;
			}
		});

		const paredeEsqNdotL = Math.max(0, L.x);
		const paredeDirNdotL = Math.max(0, L.z);
		const razaoParedes =
			Math.max(paredeEsqNdotL, paredeDirNdotL) /
			Math.max(1e-4, Math.min(paredeEsqNdotL, paredeDirNdotL));

		return {
			sala,
			borda,
			projetor,
			viewport: { largura: larguraAtual, altura: alturaAtual },
			escala: {
				olhoAlturaUnidades: preset.hOlhosFinal,
				metrosPorUnidade: Number(mPorU.toFixed(3)),
				pisoUtilLarguraMetros: Number(pisoUtilLarguraMetros.toFixed(2)),
				alturaParedeMetros: Number(alturaParedeMetros.toFixed(2)),
				passa9x9m: pisoUtilLarguraMetros >= 9.0,
			},
			aberturas: {
				fracaoPortaVisivel: Number((portaIn / 100).toFixed(2)),
				fracaoJanelaVisivel: Number((janelaIn / 100).toFixed(2)),
				topoAbertoVisivel: cantoFundoTopo.y <= 1.0 && cantoFundoTopo.z <= 1.0,
				portaErroRazaoPct: ab.portaErroRazaoPct,
				janelaErroRazaoPct: ab.janelaErroRazaoPct,
			},
			vitrines: {
				total: vitrines.length,
				primeiras4Visiveis,
				totalVisiveis,
				passagemMinimaMetros: Number(passagemMin.toFixed(2)),
				larguraMetros: DIMENSOES_VITRINE_M.largura,
				alturaTotalMetros: DIMENSOES_VITRINE_M.alturaTotal,
			},
			luz: {
				fracaoPisoSolDireto: visPiso > 0 ? Number((solPiso / visPiso).toFixed(4)) : 0,
				amostrasPisoVisiveis: visPiso,
				amostrasPisoSol: solPiso,
				manchasNomeadas: {
					valeWEsq: { ok: valeWEsqOk, amostras: cValeWEsq },
					valeWDir: { ok: valeWDirOk, amostras: cValeWDir },
					furoR: { ok: furoROk, amostras: cFuroR },
					vaoSobR: { ok: vaoSobROk, amostras: cVaoSobR },
					contagem: contagemManchas,
				},
				paredeEsqNdotL: Number(paredeEsqNdotL.toFixed(4)),
				paredeDirNdotL: Number(paredeDirNdotL.toFixed(4)),
				razaoParedesNdotL: Number(razaoParedes.toFixed(3)),
				fracaoPisoTelaVertical: Number(fracaoPisoTelaVertical.toFixed(4)),
				solFinal: {
					x: Number(L.x.toFixed(4)),
					y: Number(L.y.toFixed(4)),
					z: Number(L.z.toFixed(4)),
					azimuteGraus: PARAMETROS_P1.solFinalAzimuteGraus,
					elevacaoGraus: PARAMETROS_P1.solFinalElevacaoGraus,
				},
			},
		};
	};

	/**
	 * Retorna pontos em px CSS garantidamente visíveis (testados por raycaster contra o cubo)
	 * na parede esquerda, parede direita e piso em um instante tSeg, para o gate de luminância 60 Hz.
	 */
	const obterPontosPlanosTela = (tSeg: number): AmostrasPlanosTela => {
		const estado = aplicarTempo(tSeg);
		scene.updateMatrixWorld(true);
		const meshW = pecas.w.getObjectByName('malha-w') as THREE.Mesh;
		const meshRCorpo = pecas.r.getObjectByName('malha-r-corpo') as THREE.Mesh;
		const meshRLamina = pecas.r.getObjectByName('malha-r-quina') as THREE.Mesh;
		const meshFE = pecas.quarto.getObjectByName('malha-fundo-esquerda') as THREE.Mesh;
		const meshFD = pecas.quarto.getObjectByName('malha-fundo-direita') as THREE.Mesh;
		const alvos: THREE.Object3D[] = [meshW, meshRCorpo, meshRLamina, meshFE, meshFD];
		if (meshPiso.visible) alvos.push(meshPiso);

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
			vTmp.copy(pt).project(cameraPersp);
			if (vTmp.z < -1 || vTmp.z > 1 || Math.abs(vTmp.x) > 0.94 || Math.abs(vTmp.y) > 0.94) return;
			ndc.set(vTmp.x, vTmp.y);
			ray.setFromCamera(ndc, cameraPersp);
			const hits = ray.intersectObjects(alvos, false);
			if (hits.length === 0) return;
			const h = hits[0];
			if (h.object !== alvoEsperado) return;
			// Confirma que bateu perto do ponto esperado (evita bater no topo/face externa)
			if (h.point.distanceTo(pt) > 0.04) return;
			const px = Math.round((vTmp.x * 0.5 + 0.5) * larguraAtual);
			const py = Math.round((0.5 - vTmp.y * 0.5) * alturaAtual);
			if (px >= 4 && px < larguraAtual - 4 && py >= 4 && py < alturaAtual - 4) {
				destino.push([px, py]);
			}
		};

		// Amostragem quasi-aleatória densa (sequência R2) em cada plano: evita aliasing de grade
		// quando uma borda de sombra cruza toda uma coluna de pontos em um único quadro.
		const phi1 = 0.7548776662466927;
		const phi2 = 0.5698402909980532;
		const N = 160;

		// Parede esquerda (fundo-esquerda, face interna x = bMin, longe da porta e do topo)
		for (let i = 1; i <= N; i++) {
			const u = (i * phi1) % 1;
			const v = (i * phi2) % 1;
			const y = -0.38 + v * 0.82;
			const z = bMin + 0.05 + u * (span - 0.1);
			if (y < 0.21 && Math.abs(z - estado.zPortaCentro) < PORTA_LARGURA * 0.5 + 0.03) continue;
			testarPonto(new THREE.Vector3(bMin, y, z), meshFE, paredeEsquerda);
		}

		// Parede direita (fundo-direita, face interna z = bMin, longe da janela e do topo)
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

		// Piso (y = -0,5)
		if (meshPiso.visible && estado.opacidadePiso > 0.05) {
			for (let i = 1; i <= N; i++) {
				const u = (i * phi1) % 1;
				const v = (i * phi2) % 1;
				const x = bMin + 0.06 + u * (span - 0.12);
				const z = bMin + 0.06 + v * (span - 0.12);
				testarPonto(new THREE.Vector3(x, -0.5, z), meshPiso, piso);
			}
		}

		return { t: Number(tSeg.toFixed(4)), paredeEsquerda, paredeDireita, piso };
	};

	/**
	 * Retorna dois segmentos de varredura na câmera ativa (topo ou perspectiva em t=1,5 s)
	 * que cruzam uma borda de sombra próxima ao projetor (~0,15 u) e uma borda distante (~1,25 u),
	 * para medição direta da largura da penumbra nos pixels renderizados.
	 */
	const obterSondasPenumbra = (): SondasPenumbraTela => {
		const estado = aplicarTempo(PARAMETROS_P1.duracaoEntradaS);
		const L = estado.direcaoSol;
		const e = estado.expansaoSala;
		const sWR = 1 + e;
		const camAtiva: THREE.OrthographicCamera | THREE.PerspectiveCamera =
			modoCamera === 'topo' ? cameraTopo : cameraPersp;
		camAtiva.updateMatrixWorld(true);
		camAtiva.updateProjectionMatrix();

		const projPx = (v: THREE.Vector3): [number, number] => {
			const q = v.clone().project(camAtiva);
			return [
				Number(((q.x * 0.5 + 0.5) * larguraAtual).toFixed(2)),
				Number(((0.5 - q.y * 0.5) * alturaAtual).toFixed(2)),
			];
		};

		// Borda PERTO: borda vertical esquerda do vão sob o R (u = 0,212, y = -0,40 → h = 0,10 acima do piso)
		// Distância ao projetor ao longo do raio solar: h / L.y ≈ 0,155 u (~1,15 m)
		const hPerto = 0.1;
		const tPerto = hPerto / L.y;
		const zPertoWall = 0.5 - 0.212 * sWR;
		const xEdgePerto = BORDA_INTERNA - tPerto * L.x;
		const zEdgePerto = zPertoWall - tPerto * L.z;
		const pPerto0 = projPx(new THREE.Vector3(xEdgePerto, -0.5, zEdgePerto + 0.11));
		const pPerto1 = projPx(new THREE.Vector3(xEdgePerto, -0.5, zEdgePerto - 0.11));

		// Borda LONGE: aresta superior da coluna direita do W (y = +0,5 → h = 1,00 acima do piso)
		// Distância ao projetor ao longo do raio solar: 1,0 / L.y ≈ 1,556 u (~11,5 m)
		const hLonge = 1.0;
		const tLonge = hLonge / L.y;
		// Centro da borda superior do vale direito do W em x_wall = 0,5 - 0,11 * sWR
		const xWallLonge = 0.5 - 0.11 * sWR;
		const xEdgeLonge = xWallLonge - tLonge * L.x;
		const zEdgeLonge = BORDA_INTERNA - tLonge * L.z;
		const pLonge0 = projPx(new THREE.Vector3(xEdgeLonge, -0.5, zEdgeLonge + 0.16));
		const pLonge1 = projPx(new THREE.Vector3(xEdgeLonge, -0.5, zEdgeLonge - 0.16));

		return {
			modoCamera,
			largura: larguraAtual,
			altura: alturaAtual,
			perto: {
				descricao: 'Borda do vão sob o R perto da parede R (h = 0,10 u)',
				distanciaProjetorU: Number(tPerto.toFixed(3)),
				x0: pPerto0[0],
				y0: pPerto0[1],
				x1: pPerto1[0],
				y1: pPerto1[1],
			},
			longe: {
				descricao: 'Borda superior do topo do W projetada no fundo do piso (h = 1,00 u)',
				distanciaProjetorU: Number(tLonge.toFixed(3)),
				x0: pLonge0[0],
				y0: pLonge0[1],
				x1: pLonge1[0],
				y1: pLonge1[1],
			},
		};
	};

	const destruir = (): void => {
		if (destruida) return;
		destruida = true;
		linhas.destruir();
		linhas3d.destruir();
		geomSala.destruir();
		for (const g of construcao.descartaveis.geometrias) g.dispose();
		geomPiso.dispose();
		for (const m of materiaisParede) m.dispose();
		matPiso.dispose();
		matPedestal.dispose();
		renderer.dispose();
	};

	return {
		renderer,
		scene,
		cameraOrtho,
		cameraPersp,
		cameraTopo,
		luz,
		pecas,
		linhas,
		aplicarTempo,
		redimensionar,
		registrarUniformesLuz,
		renderizarComCamera,
		obterLimitesPortaJanela,
		definirModoCamera,
		definirSala,
		definirBordaSombra,
		definirProjetor,
		definirVitrines,
		obterEstado: () => ({
			estado: ultimoEstado,
			modoCamera,
			sala,
			borda,
			projetor,
			vitrines: vitrinesVisiveis,
			largura: larguraAtual,
			altura: alturaAtual,
			dpr: dprAtual,
		}),
		medirTrocaProjecao,
		coletarTelemetria,
		medirSalaELuzFinal,
		obterPontosPlanosTela,
		obterSondasPenumbra,
		destruir,
	};
}
