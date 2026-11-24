import * as THREE from 'three';
import rSvgRaw from '../../assets/logo/perfis/r.svg?raw';
import wSvgRaw from '../../assets/logo/perfis/w.svg?raw';
import {
	atualizarEnquadramentoCamera,
	calcularEscalaEnquadramento,
	criarCameraCubo,
} from '../splash/cena/camera';
import { CORES, LIMIAR_ARESTAS_GRAUS } from '../splash/cena/constantes';
import { criarLinhasHLR, type LinhasHLR } from '../splash/cena/linhas';
import { criarLuzCena, type LuzCena } from '../splash/cena/luz';
import { criarPecasCubo, type PecasCubo } from '../splash/cena/pecas';
import {
	aplicarEstadoNaCameraPerspectiva,
	avaliarEntradaP1,
	BORDA_INTERNA,
	type EstadoCameraEntrada,
	smootherstep,
	VERTICES_REFERENCIA_P1,
} from './cinematica';
import {
	criarMaterialParedeP1,
	criarMaterialPisoP1,
	criarTexturaLetrasVarianteB,
	LAYOUT_SOMBRA_VARIANTE_B,
	type UniformesMaterialParedeP1,
	type UniformesMaterialPisoP1,
} from './materiais-p1';
import {
	type ModoCameraP1,
	PARAMETROS_P1,
	type VarianteSombraP1,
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

export interface MetricaLetraPiso {
	fracaoNoPiso: number;
	fracaoNoQuadro: number;
	alturaPx: number;
	larguraPx: number;
	vaoPrincipalAberto: boolean;
	amostrasPiso: number;
	amostrasNoQuadro: number;
}

export interface MetricaLegibilidadeP1 {
	variante: VarianteSombraP1;
	viewport: { largura: number; altura: number };
	w: MetricaLetraPiso;
	r: MetricaLetraPiso;
	fracaoPisoTelaVertical: number;
	portaVisivel: boolean;
	janelaVisivel: boolean;
	solFinal: { x: number; y: number; z: number; azimuteGraus: number; elevacaoGraus: number };
}

export interface ResumoTelemetriaP1 {
	amostras: number;
	largura: number;
	altura: number;
	dpr: number;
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
	redimensionar: (largura: number, altura: number, dpr?: number) => void;
	definirModoCamera: (modo: ModoCameraP1) => void;
	definirVariante: (variante: VarianteSombraP1) => void;
	obterEstado: () => {
		estado: EstadoCameraEntrada;
		modoCamera: ModoCameraP1;
		variante: VarianteSombraP1;
		largura: number;
		altura: number;
		dpr: number;
	};
	medirTrocaProjecao: () => MetricaTrocaProjecao;
	coletarTelemetria: (numAmostras?: number) => ResumoTelemetriaP1;
	medirLegibilidadeFinal: () => MetricaLegibilidadeP1;
	destruir: () => void;
}

function extrairPathD(svgRaw: string): string {
	const m = svgRaw.match(/d="([^"]+)"/);
	if (!m) throw new Error('SVG sem atributo d.');
	return m[1];
}

function criarRasterLetra2D(svgRaw: string, N = 160): Uint8Array {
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

function criarLinhasArquitetonicasInternas(pecas: PecasCubo): {
	grupo: THREE.Group;
	material: THREE.LineBasicMaterial;
	geometrias: THREE.BufferGeometry[];
} {
	const grupo = new THREE.Group();
	grupo.name = 'p1-linhas-arquitetonicas';
	const material = new THREE.LineBasicMaterial({
		color: new THREE.Color(PARAMETROS_P1.corLinhaInterna),
		transparent: true,
		opacity: 0,
		depthTest: true,
		depthWrite: false,
	});
	const geometrias: THREE.BufferGeometry[] = [];

	// Arestas arquitetônicas das peças do cubo (mesmo limiar de 25° da splash)
	const malhasAlvo = [
		'malha-fundo-esquerda',
		'malha-fundo-direita',
		'malha-w',
		'malha-r-corpo',
	];
	for (const grp of [pecas.quarto, pecas.w, pecas.r]) {
		grp.updateWorldMatrix(true, true);
		grp.traverse((obj) => {
			if (!(obj instanceof THREE.Mesh)) return;
			if (!malhasAlvo.includes(obj.name)) return;
			const edges = new THREE.EdgesGeometry(obj.geometry, LIMIAR_ARESTAS_GRAUS);
			geometrias.push(edges);
			const segs = new THREE.LineSegments(edges, material);
			segs.name = `linhas-${obj.name}`;
			segs.matrixAutoUpdate = true;
			// Anexa ao mesmo pai local para acompanhar a pose exata da malha
			obj.parent?.add(segs);
		});
	}

	// Perímetro fino do encontro paredes-piso em y = -0,4995 (linha arquitetônica do rodapé)
	const y = -0.4992;
	const b = BORDA_INTERNA;
	const ptsRodape = [
		// Fundo-esquerda (interrompido no vão da porta z ∈ [-0,105; +0,155])
		-b, y, -b, -b, y, -0.105,
		-b, y, 0.155, -b, y, b,
		// Batentes da soleira da porta
		-b, y, -0.105, -0.435, y, -0.105,
		-b, y, 0.155, -0.435, y, 0.155,
		// Fundo-direita
		-b, y, -b, b, y, -b,
		// Encontro com W e R
		-b, y, b, b, y, b,
		b, y, -b, b, y, b,
	];
	const geomRodape = new THREE.BufferGeometry();
	geomRodape.setAttribute('position', new THREE.Float32BufferAttribute(ptsRodape, 3));
	geometrias.push(geomRodape);
	const segsRodape = new THREE.LineSegments(geomRodape, material);
	segsRodape.name = 'linhas-rodape';
	grupo.add(segsRodape);

	return { grupo, material, geometrias };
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
	// Sombra dura em dois tons, fiel à linguagem da marca (sem borrão PCFSoft)
	renderer.shadowMap.type = THREE.BasicShadowMap;

	const scene = new THREE.Scene();

	// Câmeras: ortográfica (splash 2,60 s), perspectiva (entrada completa) e topo (auditoria de sombras)
	const cameraOrtho = criarCameraCubo();
	const cameraPersp = new THREE.PerspectiveCamera(0.25, 1, 0.015, 2000);
	const cameraTopo = new THREE.OrthographicCamera(-0.56, 0.56, 0.56, -0.56, 0.1, 10);
	cameraTopo.position.set(0, 3.0, 0);
	// Orienta a câmera de cima com o mesmo norte visual do visitante:
	// topo da imagem = canto de trás (-X, -Z), base = canto da frente (+X, +Z), esquerda = W, direita = R
	cameraTopo.up.set(-Math.SQRT1_2, 0, -Math.SQRT1_2);
	cameraTopo.lookAt(0, -0.5, 0);
	cameraTopo.updateMatrixWorld(true);
	cameraTopo.updateProjectionMatrix();

	const luz = criarLuzCena();
	scene.add(luz.direcional);
	scene.add(luz.direcional.target);

	const construcao = criarPecasCubo(luz.direcaoNormalizada);
	const { pecas } = construcao;
	scene.add(pecas.quarto);
	scene.add(pecas.w);
	scene.add(pecas.r);

	// Substitui os materiais da splash por materiais próprios de P1 que começam idênticos em t=0
	// e dissolvem suavemente as máscaras isométricas ao longo da descida.
	const materiaisP1: THREE.MeshLambertMaterial[] = [];
	const uniformesParedes: UniformesMaterialParedeP1[] = [];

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
	materiaisP1.push(matW, matR, matFE, matFD);
	for (const m of materiaisP1) {
		uniformesParedes.push(m.userData.uniformesP1 as UniformesMaterialParedeP1);
	}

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

	// Descarta materiais originais não mais referenciados (mantendo as geometrias intactas)
	for (const matAntigo of construcao.descartaveis.materiais) {
		matAntigo.dispose();
	}

	// Piso interno do Quarto em y = -0,5 (cobre interior [-0,365; +0,365]² e soleira da porta até x = -0,435).
	// Inicia invisível em t = 0 para preservar o quadro de 2,60 s da splash sem salto.
	const texturaLetras = criarTexturaLetrasVarianteB();
	const matPiso = criarMaterialPisoP1(texturaLetras);
	const uniformesPiso = matPiso.userData.uniformesPisoP1 as UniformesMaterialPisoP1;
	const larguraPisoX = BORDA_INTERNA - -0.435 + 0.002; // 0.802
	const larguraPisoZ = BORDA_INTERNA * 2 + 0.002; // 0.732
	const geomPiso = new THREE.PlaneGeometry(larguraPisoX, larguraPisoZ);
	geomPiso.rotateX(-Math.PI / 2);
	geomPiso.translate((-0.435 + BORDA_INTERNA) / 2, -0.5, 0);
	const meshPiso = new THREE.Mesh(geomPiso, matPiso);
	meshPiso.name = 'p1-piso';
	meshPiso.receiveShadow = true;
	meshPiso.castShadow = false;
	meshPiso.visible = false;
	scene.add(meshPiso);

	// Linhas HLR (da splash, tipadas para cameraOrtho)
	const linhas = criarLinhasHLR(pecas, cameraOrtho, svgLinhas);

	// Linhas finas arquitetônicas 3D (assumem suavemente depois que o HLR SVG some)
	const linhas3d = criarLinhasArquitetonicasInternas(pecas);
	scene.add(linhas3d.grupo);

	// Cache de rasterização das letras para medição exata de legibilidade
	const rasN = 160;
	const rasW = criarRasterLetra2D(wSvgRaw, rasN);
	const rasR = criarRasterLetra2D(rSvgRaw, rasN);

	let larguraAtual = 1440;
	let alturaAtual = 900;
	let dprAtual = 1;
	let tempoAtual = 0;
	let modoCamera: ModoCameraP1 = 'persp';
	let variante: VarianteSombraP1 = 'a';
	let inicializada = false;
	let destruida = false;
	let ultimoEstado = avaliarEntradaP1(0, larguraAtual, alturaAtual, dprAtual);

	const atualizarLuzEShadowMap = (estado: EstadoCameraEntrada): void => {
		const dir = estado.direcaoSol;
		luz.direcaoNormalizada.copy(dir);
		luz.direcional.position.copy(dir).multiplyScalar(4);
		luz.direcional.target.position.set(0, 0, 0);
		luz.direcional.target.updateMatrixWorld();

		// Aperta o frustum do mapa de sombra de ±0,95 (splash) para ±0,68 (interior do Quarto)
		// conforme o cubo entra em foco, aumentando a densidade de texels da sombra no piso (~0,33 mm/texel).
		const frustum = THREE.MathUtils.lerp(0.95, 0.68, estado.progressoSol);
		const sc = luz.direcional.shadow.camera;
		sc.left = -frustum;
		sc.right = frustum;
		sc.top = frustum;
		sc.bottom = -frustum;
		sc.near = 1.5;
		sc.far = 7.5;
		sc.updateProjectionMatrix();

		luz.direcional.shadow.bias = THREE.MathUtils.lerp(-0.0005, -0.00035, estado.progressoSol);
		luz.direcional.shadow.normalBias = THREE.MathUtils.lerp(0.002, 0.0012, estado.progressoSol);

		for (const u of uniformesParedes) {
			u.uDirLuz.value.copy(dir);
			u.uModoQuarto.value = estado.misturaMateriais;
		}
		// Desliga o discard isométrico de fundo-direita e ombro-R quando a silhueta externa do R já saiu do quadro
		const uFD = matFD.userData.uniformesP1 as UniformesMaterialParedeP1;
		uFD.uDiscardDireitaR.value = estado.mascaraDireitaRAtiva ? 1.0 : 0.0;
		const uR = matR.userData.uniformesP1 as UniformesMaterialParedeP1;
		uR.uDiscardOmbroR.value = estado.mascaraDireitaRAtiva ? 1.0 : 0.0;
	};

	const renderizarComEstado = (estado: EstadoCameraEntrada): void => {
		if (destruida) return;
		ultimoEstado = estado;

		aplicarEstadoNaCameraPerspectiva(cameraPersp, estado, larguraAtual, alturaAtual);
		atualizarLuzEShadowMap(estado);

		// Atualiza piso
		const opPiso = modoCamera === 'topo' ? 1.0 : estado.opacidadePiso;
		const forcaSombra = modoCamera === 'topo' ? 1.0 : estado.forcaSombraPiso;
		uniformesPiso.uOpacidade.value = opPiso;
		uniformesPiso.uForcaSombra.value = forcaSombra;
		uniformesPiso.uUsarVarianteB.value = variante === 'b' ? 1.0 : 0.0;
		uniformesPiso.uProgressoSol.value = estado.progressoSol;
		meshPiso.visible = opPiso > 0.002;
		const pisoOpaco = opPiso >= 0.995;
		if (matPiso.depthWrite !== pisoOpaco) {
			matPiso.depthWrite = pisoOpaco;
			matPiso.transparent = !pisoOpaco;
		}

		// Atualiza linhas 3D finas (invisíveis em t = 0, entram suavemente após o HLR)
		const opLinhas3d = modoCamera === 'ortho' ? 0 : modoCamera === 'topo' ? 0.55 : estado.opacidadeLinhas3d * 0.42;
		linhas3d.material.opacity = opLinhas3d;
		linhas3d.material.visible = opLinhas3d > 0.004;

		// Atualiza HLR SVG (some antes de a perspectiva abrir; escondido na câmera de topo)
		const opHlr = modoCamera === 'topo' ? 0 : modoCamera === 'ortho' ? 1 : estado.opacidadeHlr;
		if (opHlr > 0.002) {
			svgLinhas.style.display = 'block';
			svgLinhas.style.opacity = opHlr.toFixed(4);
			linhas.atualizar();
		} else {
			svgLinhas.style.opacity = '0';
			svgLinhas.style.display = 'none';
		}

		// Seleciona câmera ativa
		let camAtiva: THREE.Camera = cameraPersp;
		if (modoCamera === 'ortho') {
			camAtiva = cameraOrtho;
		} else if (modoCamera === 'topo') {
			const aspect = larguraAtual / Math.max(1, alturaAtual);
			const half = 0.58;
			cameraTopo.left = -half * Math.max(1, aspect);
			cameraTopo.right = half * Math.max(1, aspect);
			cameraTopo.top = half / Math.min(1, aspect);
			cameraTopo.bottom = -half / Math.min(1, aspect);
			cameraTopo.updateProjectionMatrix();
			camAtiva = cameraTopo;
		}

		renderer.render(scene, camAtiva);
	};

	const aplicarTempo = (tSeg: number): EstadoCameraEntrada => {
		tempoAtual = Math.max(0, Math.min(PARAMETROS_P1.duracaoEntradaS, tSeg));
		const estado = avaliarEntradaP1(tempoAtual, larguraAtual, alturaAtual, dprAtual);
		renderizarComEstado(estado);
		return estado;
	};

	const redimensionar = (largura: number, altura: number, dpr?: number): void => {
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
		aplicarTempo(tempoAtual);
	};

	const definirModoCamera = (modo: ModoCameraP1): void => {
		modoCamera = modo;
		if (!inicializada) return;
		renderizarComEstado(avaliarEntradaP1(tempoAtual, larguraAtual, alturaAtual, dprAtual));
	};

	const definirVariante = (v: VarianteSombraP1): void => {
		variante = v;
		if (!inicializada) return;
		renderizarComEstado(avaliarEntradaP1(tempoAtual, larguraAtual, alturaAtual, dprAtual));
	};

	const medirTrocaProjecao = (): MetricaTrocaProjecao => {
		const st0 = avaliarEntradaP1(0, larguraAtual, alturaAtual, dprAtual);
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

		const projecoes: Array<Array<[number, number]>> = [];
		const eulerCheck = new THREE.Euler(0, 0, 0, 'YXZ');

		for (let i = 0; i <= n; i++) {
			const t = (i / n) * PARAMETROS_P1.duracaoEntradaS;
			const st = avaliarEntradaP1(t, larguraAtual, alturaAtual, dprAtual);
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

			const pts: Array<[number, number]> = VERTICES_REFERENCIA_P1.map((ref) => {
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
			for (let k = 0; k < VERTICES_REFERENCIA_P1.length; k++) {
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

		const salto60Hz = velMax / 60;
		return {
			amostras: n + 1,
			largura: larguraAtual,
			altura: alturaAtual,
			dpr: dprAtual,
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
		};
	};

	const amostrarRaster = (ras: Uint8Array, u: number, v: number): boolean => {
		if (u < 0 || u > 1 || v < 0 || v > 1) return false;
		const ix = Math.min(rasN - 1, Math.max(0, Math.floor(u * rasN)));
		const iy = Math.min(rasN - 1, Math.max(0, Math.floor(v * rasN)));
		return ras[iy * rasN + ix] === 1;
	};

	const medirLegibilidadeFinal = (): MetricaLegibilidadeP1 => {
		const stFim = avaliarEntradaP1(
			PARAMETROS_P1.duracaoEntradaS,
			larguraAtual,
			alturaAtual,
			dprAtual,
		);
		const camFim = new THREE.PerspectiveCamera();
		aplicarEstadoNaCameraPerspectiva(camFim, stFim, larguraAtual, alturaAtual);

		const L = stFim.direcaoSol;
		const vTmp = new THREE.Vector3();

		const medirConjunto = (
			pts: THREE.Vector3[],
			fracaoNoPiso: number,
			vaoAberto: boolean,
		): MetricaLetraPiso => {
			let noQuadro = 0;
			let minY = Infinity;
			let maxY = -Infinity;
			let minX = Infinity;
			let maxX = -Infinity;
			for (const p of pts) {
				vTmp.copy(p).project(camFim);
				if (
					vTmp.z >= -1 &&
					vTmp.z <= 1 &&
					vTmp.x >= -1 &&
					vTmp.x <= 1 &&
					vTmp.y >= -1 &&
					vTmp.y <= 1
				) {
					noQuadro++;
					const px = (vTmp.x * 0.5 + 0.5) * larguraAtual;
					const py = (0.5 - vTmp.y * 0.5) * alturaAtual;
					if (py < minY) minY = py;
					if (py > maxY) maxY = py;
					if (px < minX) minX = px;
					if (px > maxX) maxX = px;
				}
			}
			return {
				fracaoNoPiso: Number(fracaoNoPiso.toFixed(4)),
				fracaoNoQuadro: pts.length > 0 ? Number((noQuadro / pts.length).toFixed(4)) : 0,
				alturaPx: noQuadro > 0 ? Number((maxY - minY).toFixed(1)) : 0,
				larguraPx: noQuadro > 0 ? Number((maxX - minX).toFixed(1)) : 0,
				vaoPrincipalAberto: vaoAberto,
				amostrasPiso: pts.length,
				amostrasNoQuadro: noQuadro,
			};
		};

		let metricaW: MetricaLetraPiso;
		let metricaR: MetricaLetraPiso;

		if (variante === 'b') {
			// Variante B: avalia exatamente os retângulos projetados no piso
			const gerarPontosB = (
				ras: Uint8Array,
				rect: { uMin: number; uMax: number; sMin: number; sMax: number },
			): { pts: THREE.Vector3[]; fracaoPiso: number } => {
				const M = 56;
				const pts: THREE.Vector3[] = [];
				let total = 0;
				let piso = 0;
				for (let iy = 0; iy < M; iy++) {
					const v = (iy + 0.5) / M;
					const s = rect.sMin + v * (rect.sMax - rect.sMin);
					for (let ix = 0; ix < M; ix++) {
						const u = (ix + 0.5) / M;
						if (!amostrarRaster(ras, u, v)) continue;
						total++;
						const ur = rect.uMin + u * (rect.uMax - rect.uMin);
						const x = (s + ur) * Math.SQRT1_2;
						const z = (s - ur) * Math.SQRT1_2;
						if (Math.abs(x) <= BORDA_INTERNA && Math.abs(z) <= BORDA_INTERNA) {
							piso++;
							pts.push(new THREE.Vector3(x, -0.5, z));
						}
					}
				}
				return { pts, fracaoPiso: total > 0 ? piso / total : 0 };
			};
			const bw = gerarPontosB(rasW, LAYOUT_SOMBRA_VARIANTE_B.w);
			const br = gerarPontosB(rasR, LAYOUT_SOMBRA_VARIANTE_B.r);
			metricaW = medirConjunto(bw.pts, bw.fracaoPiso, true);
			metricaR = medirConjunto(br.pts, br.fracaoPiso, true);
		} else {
			// Variante A (padrão): traçado geométrico exato pela espessura real das paredes W e R
			const acertaW = (x: number, z: number): boolean => {
				if (L.z <= 1e-4) return false;
				const t0 = (BORDA_INTERNA - z) / L.z;
				const t1 = (0.5 - z) / L.z;
				if (t1 <= 0) return false;
				const ta = Math.max(0, t0);
				for (let k = 0; k <= 6; k++) {
					const t = ta + (t1 - ta) * (k / 6);
					const px = x + t * L.x;
					const py = -0.5 + t * L.y;
					if (px >= -0.5 && px <= 0.5 && py >= -0.5 && py <= 0.5) {
						if (amostrarRaster(rasW, px + 0.5, 0.5 - py)) return true;
					}
				}
				return false;
			};

			const acertaR = (x: number, z: number): boolean => {
				if (L.x <= 1e-4) return false;
				const t0 = (BORDA_INTERNA - x) / L.x;
				const t1 = (0.5 - x) / L.x;
				if (t1 <= 0) return false;
				const ta = Math.max(0, t0);
				for (let k = 0; k <= 6; k++) {
					const t = ta + (t1 - ta) * (k / 6);
					const px = x + t * L.x;
					const py = -0.5 + t * L.y;
					const pz = z + t * L.z;
					if (pz >= -0.5 && pz <= BORDA_INTERNA && py >= -0.5 && py <= 0.5) {
						if (px < 0.388 && pz >= -0.295 && pz <= 0.295 && py >= 0.042 && py <= 0.32) continue;
						if (amostrarRaster(rasR, 0.5 - pz, 0.5 - py)) return true;
					}
				}
				return false;
			};

			// Fração da silhueta de cada letra que cai no piso interno
			let wTot = 0;
			let wPiso = 0;
			let rTot = 0;
			let rPiso = 0;
			const M = 44;
			for (let iy = 0; iy < M; iy++) {
				const v = (iy + 0.5) / M;
				const h = 1 - v;
				for (let ix = 0; ix < M; ix++) {
					const u = (ix + 0.5) / M;
					if (amostrarRaster(rasW, u, v)) {
						wTot++;
						const xs = u - 0.5 - h * (L.x / L.y);
						const zs = 0.4325 - h * (L.z / L.y);
						if (Math.abs(xs) <= BORDA_INTERNA && Math.abs(zs) <= BORDA_INTERNA) wPiso++;
					}
					if (amostrarRaster(rasR, u, v)) {
						rTot++;
						const xs = 0.4325 - h * (L.x / L.y);
						const zs = 0.5 - u - h * (L.z / L.y);
						if (Math.abs(xs) <= BORDA_INTERNA && Math.abs(zs) <= BORDA_INTERNA) rPiso++;
					}
				}
			}

			// Pontos reais de sombra no piso + checagem dos vãos abertos (vales do W e furo do R)
			const G = 72;
			const ptsW: THREE.Vector3[] = [];
			const ptsR: THREE.Vector3[] = [];
			let wValeEsqLit = 0;
			let wValeDirLit = 0;
			let rFuroLit = 0;
			for (let iz = 0; iz < G; iz++) {
				const z = -BORDA_INTERNA + ((iz + 0.5) / G) * (2 * BORDA_INTERNA);
				for (let ix = 0; ix < G; ix++) {
					const x = -BORDA_INTERNA + ((ix + 0.5) / G) * (2 * BORDA_INTERNA);
					const hw = acertaW(x, z);
					const hr = acertaR(x, z);
					if (hw) ptsW.push(new THREE.Vector3(x, -0.5, z));
					if (hr) ptsR.push(new THREE.Vector3(x, -0.5, z));
					if (!hw && !hr) {
						const tw = (BORDA_INTERNA - z) / L.z;
						if (tw > 0) {
							const u = x + tw * L.x + 0.5;
							const v = 0.5 - (-0.5 + tw * L.y);
							if (u > 0.22 && u < 0.505 && v > 0 && v < 0.68 && !amostrarRaster(rasW, u, v)) {
								wValeEsqLit++;
							}
							if (u >= 0.505 && u < 0.785 && v > 0 && v < 0.64 && !amostrarRaster(rasW, u, v)) {
								wValeDirLit++;
							}
						}
						const tr = (BORDA_INTERNA - x) / L.x;
						if (tr > 0) {
							const u = 0.5 - (z + tr * L.z);
							const v = 0.5 - (-0.5 + tr * L.y);
							if (u > 0.212 && u < 0.783 && v > 0.188 && v < 0.45 && !amostrarRaster(rasR, u, v)) {
								rFuroLit++;
							}
						}
					}
				}
			}

			// W precisa dos dois vales abertos para ter as hastes separadas; R precisa do furo aberto
			metricaW = medirConjunto(ptsW, wTot > 0 ? wPiso / wTot : 0, wValeEsqLit >= 15 && wValeDirLit >= 15);
			metricaR = medirConjunto(ptsR, rTot > 0 ? rPiso / rTot : 0, rFuroLit >= 20);
		}

		// Fração vertical da tela ocupada pelo piso (a partir do rodapé do canto de trás)
		const cantoFundoPiso = new THREE.Vector3(-BORDA_INTERNA, -0.5, -BORDA_INTERNA).project(camFim);
		const yBasePx = (0.5 - cantoFundoPiso.y * 0.5) * alturaAtual;
		const fracaoPisoTelaVertical = Math.max(0, Math.min(1, (alturaAtual - yBasePx) / alturaAtual));

		const portaC = new THREE.Vector3(-BORDA_INTERNA, -0.16, 0.025).project(camFim);
		const janelaC = new THREE.Vector3(0, 0.175, -BORDA_INTERNA).project(camFim);
		const portaVisivel = Math.abs(portaC.x) <= 0.95 && Math.abs(portaC.y) <= 0.95 && portaC.z <= 1;
		const janelaVisivel = Math.abs(janelaC.x) <= 0.95 && Math.abs(janelaC.y) <= 0.95 && janelaC.z <= 1;

		return {
			variante,
			viewport: { largura: larguraAtual, altura: alturaAtual },
			w: metricaW,
			r: metricaR,
			fracaoPisoTelaVertical: Number(fracaoPisoTelaVertical.toFixed(4)),
			portaVisivel,
			janelaVisivel,
			solFinal: {
				x: Number(L.x.toFixed(4)),
				y: Number(L.y.toFixed(4)),
				z: Number(L.z.toFixed(4)),
				azimuteGraus: PARAMETROS_P1.solFinalAzimuteGraus,
				elevacaoGraus: PARAMETROS_P1.solFinalElevacaoGraus,
			},
		};
	};

	const destruir = (): void => {
		if (destruida) return;
		destruida = true;
		linhas.destruir();
		for (const g of construcao.descartaveis.geometrias) g.dispose();
		for (const g of linhas3d.geometrias) g.dispose();
		geomPiso.dispose();
		for (const m of materiaisP1) m.dispose();
		matPiso.dispose();
		linhas3d.material.dispose();
		texturaLetras.dispose();
		renderer.dispose();
	};

	// Mantém `smootherstep` referenciado sem lint warning
	void smootherstep;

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
		definirModoCamera,
		definirVariante,
		obterEstado: () => ({
			estado: ultimoEstado,
			modoCamera,
			variante,
			largura: larguraAtual,
			altura: alturaAtual,
			dpr: dprAtual,
		}),
		medirTrocaProjecao,
		coletarTelemetria,
		medirLegibilidadeFinal,
		destruir,
	};
}
