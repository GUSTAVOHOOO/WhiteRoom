import * as THREE from 'three';
import rSvgRaw from '../../assets/logo/perfis/r.svg?raw';
import wSvgRaw from '../../assets/logo/perfis/w.svg?raw';
import {
	atualizarEnquadramentoCamera,
	calcularEscalaEnquadramento,
	criarCameraCubo,
} from '../splash/cena/camera';
import { CORES } from '../splash/cena/constantes';
import { criarLinhasHLR, type LinhasHLR } from '../splash/cena/linhas';
import { criarLuzCena, type LuzCena } from '../splash/cena/luz';
import { criarPecasCubo, type PecasCubo } from '../splash/cena/pecas';
import {
	aplicarEstadoNaCameraPerspectiva,
	avaliarEntradaP1,
	BORDA_INTERNA,
	calcularVetorSombraCoreografada,
	type EstadoCameraEntrada,
	VERTICES_REFERENCIA_P1,
} from './cinematica';
import { criarLinhas3DP1, type Linhas3DP1 } from './linhas-p1';
import {
	criarMaterialParedeP1,
	criarMaterialPisoP1,
	criarTexturaLetrasP1,
	LAYOUT_SOMBRA_VARIANTE_B,
	type UniformesMaterialParedeP1,
	type UniformesMaterialPisoP1,
} from './materiais-p1';
import {
	ENQUADRAMENTO_PADRAO_P1,
	type IdEnquadramentoP1,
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
	enquadramento: IdEnquadramentoP1;
	viewport: { largura: number; altura: number };
	w: MetricaLetraPiso;
	r: MetricaLetraPiso;
	letrasSemSobreposicao: boolean;
	amostrasSobreposicaoWR: number;
	fracaoPisoTelaVertical: number;
	fracaoPortaVisivel: number;
	fracaoJanelaVisivel: number;
	topoAbertoVisivel: boolean;
	solFinal: { x: number; y: number; z: number; azimuteGraus: number; elevacaoGraus: number };
}

export interface ResumoTelemetriaP1 {
	amostras: number;
	largura: number;
	altura: number;
	dpr: number;
	enquadramento: IdEnquadramentoP1;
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
	definirEnquadramento: (enquadramento: IdEnquadramentoP1) => void;
	obterEstado: () => {
		estado: EstadoCameraEntrada;
		modoCamera: ModoCameraP1;
		variante: VarianteSombraP1;
		enquadramento: IdEnquadramentoP1;
		largura: number;
		altura: number;
		dpr: number;
	};
	medirTrocaProjecao: () => MetricaTrocaProjecao;
	coletarTelemetria: (numAmostras?: number) => ResumoTelemetriaP1;
	medirLegibilidadeFinal: (varianteAlvo?: VarianteSombraP1) => MetricaLegibilidadeP1;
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
	const cameraTopo = new THREE.OrthographicCamera(-0.56, 0.56, 0.56, -0.56, 0.1, 10);
	cameraTopo.position.set(0, 3.0, 0);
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

	for (const matAntigo of construcao.descartaveis.materiais) {
		matAntigo.dispose();
	}

	// Piso interno do Quarto em y = -0,5
	const texturaLetras = criarTexturaLetrasP1();
	const matPiso = criarMaterialPisoP1(texturaLetras);
	const uniformesPiso = matPiso.userData.uniformesPisoP1 as UniformesMaterialPisoP1;
	const larguraPisoX = BORDA_INTERNA - -0.435 + 0.002;
	const larguraPisoZ = BORDA_INTERNA * 2 + 0.002;
	const geomPiso = new THREE.PlaneGeometry(larguraPisoX, larguraPisoZ);
	geomPiso.rotateX(-Math.PI / 2);
	geomPiso.translate((-0.435 + BORDA_INTERNA) / 2, -0.5, 0);
	const meshPiso = new THREE.Mesh(geomPiso, matPiso);
	meshPiso.name = 'p1-piso';
	meshPiso.receiveShadow = true;
	meshPiso.castShadow = false;
	meshPiso.visible = false;
	scene.add(meshPiso);

	// Linhas HLR (splash) e linhas 3D espessas/finas limpas (LineSegments2)
	const linhas = criarLinhasHLR(pecas, cameraOrtho, svgLinhas);
	const linhas3d: Linhas3DP1 = criarLinhas3DP1(pecas);
	scene.add(linhas3d.grupo);

	const rasN = 160;
	const rasW = criarRasterLetra2D(wSvgRaw, rasN);
	const rasR = criarRasterLetra2D(rSvgRaw, rasN);

	let larguraAtual = 1440;
	let alturaAtual = 900;
	let dprAtual = 1;
	let tempoAtual = 0;
	let modoCamera: ModoCameraP1 = 'persp';
	let variante: VarianteSombraP1 = 'c';
	let enquadramento: IdEnquadramentoP1 = ENQUADRAMENTO_PADRAO_P1;
	let inicializada = false;
	let destruida = false;
	let ultimoEstado = avaliarEntradaP1(0, larguraAtual, alturaAtual, dprAtual, enquadramento);

	const atualizarLuzEShadowMap = (estado: EstadoCameraEntrada): void => {
		const dir = estado.direcaoSol;
		luz.direcaoNormalizada.copy(dir);
		luz.direcional.position.copy(dir).multiplyScalar(4);
		luz.direcional.target.position.set(0, 0, 0);
		luz.direcional.target.updateMatrixWorld();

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

		const modoCoreo = variante === 'c' ? 1.0 : 0.0;
		for (const u of uniformesParedes) {
			u.uDirLuz.value.copy(dir);
			u.uModoQuarto.value = estado.misturaMateriais;
			u.uModoCoreografado.value = modoCoreo;
		}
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
		uniformesPiso.uModoVariante.value = variante === 'c' ? 2.0 : variante === 'b' ? 1.0 : 0.0;
		uniformesPiso.uProgressoSol.value = estado.progressoSol;
		uniformesPiso.uDirLuz.value.copy(estado.direcaoSol);
		meshPiso.visible = opPiso > 0.002;
		const pisoOpaco = opPiso >= 0.995;
		if (matPiso.depthWrite !== pisoOpaco) {
			matPiso.depthWrite = pisoOpaco;
			matPiso.transparent = !pisoOpaco;
		}

		// Atualiza LineSegments2 (sem degrau: assume 5,5 px sob HLR e afina continuamente até 1,15 px)
		const escalaCubo = calcularEscalaEnquadramento(larguraAtual, alturaAtual);
		const opRodape =
			modoCamera === 'ortho'
				? 0
				: Math.max(0, Math.min(1, (estado.t - 0.72) / 0.32)) * 0.44;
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
		const estado = avaliarEntradaP1(tempoAtual, larguraAtual, alturaAtual, dprAtual, enquadramento);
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
		renderizarComEstado(
			avaliarEntradaP1(tempoAtual, larguraAtual, alturaAtual, dprAtual, enquadramento),
		);
	};

	const definirVariante = (v: VarianteSombraP1): void => {
		variante = v;
		if (!inicializada) return;
		renderizarComEstado(
			avaliarEntradaP1(tempoAtual, larguraAtual, alturaAtual, dprAtual, enquadramento),
		);
	};

	const definirEnquadramento = (enq: IdEnquadramentoP1): void => {
		enquadramento = enq;
		if (!inicializada) return;
		renderizarComEstado(
			avaliarEntradaP1(tempoAtual, larguraAtual, alturaAtual, dprAtual, enquadramento),
		);
	};

	const medirTrocaProjecao = (): MetricaTrocaProjecao => {
		const st0 = avaliarEntradaP1(0, larguraAtual, alturaAtual, dprAtual, enquadramento);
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
			const st = avaliarEntradaP1(t, larguraAtual, alturaAtual, dprAtual, enquadramento);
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
			enquadramento,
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

	const medirLegibilidadeFinal = (varianteAlvo: VarianteSombraP1 = variante): MetricaLegibilidadeP1 => {
		const stFim = avaliarEntradaP1(
			PARAMETROS_P1.duracaoEntradaS,
			larguraAtual,
			alturaAtual,
			dprAtual,
			enquadramento,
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
		let amostrasSobreposicaoWR = 0;

		if (varianteAlvo === 'c') {
			// Variante C: projeção oblíqua coreografada (mesma fórmula do shader GLSL)
			const sc = PARAMETROS_P1.sombraC;
			const { sx, sz } = calcularVetorSombraCoreografada(L);
			const xW0 = sc.xW1 - sc.span;
			const xR0 = sc.zW0;
			const zR0 = sc.xW1;

			const ptsW: THREE.Vector3[] = [];
			const ptsR: THREE.Vector3[] = [];
			let wTot = 0;
			let wPiso = 0;
			let rTot = 0;
			let rPiso = 0;
			const M = 56;
			for (let iy = 0; iy < M; iy++) {
				const v = (iy + 0.5) / M;
				const h = 1 - v;
				for (let ix = 0; ix < M; ix++) {
					const u = (ix + 0.5) / M;
					if (amostrarRaster(rasW, u, v)) {
						wTot++;
						const x = xW0 + u * sc.span - h * sx;
						const z = sc.zW0 - h * sz;
						if (Math.abs(x) <= BORDA_INTERNA && Math.abs(z) <= BORDA_INTERNA) {
							wPiso++;
							ptsW.push(new THREE.Vector3(x, -0.5, z));
						}
					}
					if (amostrarRaster(rasR, u, v)) {
						rTot++;
						const x = xR0 - h * sx;
						const z = zR0 - u * sc.span - h * sz;
						if (Math.abs(x) <= BORDA_INTERNA && Math.abs(z) <= BORDA_INTERNA) {
							rPiso++;
							ptsR.push(new THREE.Vector3(x, -0.5, z));
						}
					}
				}
			}

			// Checa sobreposição W ∩ R diretamente na grade do piso
			const G = 80;
			for (let iz = 0; iz < G; iz++) {
				const z = -BORDA_INTERNA + ((iz + 0.5) / G) * (2 * BORDA_INTERNA);
				for (let ix = 0; ix < G; ix++) {
					const x = -BORDA_INTERNA + ((ix + 0.5) / G) * (2 * BORDA_INTERNA);
					const hW = (sc.zW0 - z) / sz;
					const uW = (x + hW * sx - xW0) / sc.span;
					const hitW = hW >= 0 && hW <= 1 && uW >= 0 && uW <= 1 && amostrarRaster(rasW, uW, 1 - hW);
					const hR = (xR0 - x) / sx;
					const uR = (zR0 - z - hR * sz) / sc.span;
					const hitR = hR >= 0 && hR <= 1 && uR >= 0 && uR <= 1 && amostrarRaster(rasR, uR, 1 - hR);
					if (hitW && hitR) amostrasSobreposicaoWR++;
				}
			}

			metricaW = medirConjunto(ptsW, wTot > 0 ? wPiso / wTot : 0, true);
			metricaR = medirConjunto(ptsR, rTot > 0 ? rPiso / rTot : 0, true);
		} else if (varianteAlvo === 'b') {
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
			// Variante A: traçado geométrico pela espessura real das paredes W e R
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
					if (hw && hr) amostrasSobreposicaoWR++;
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

			metricaW = medirConjunto(ptsW, wTot > 0 ? wPiso / wTot : 0, wValeEsqLit >= 15 && wValeDirLit >= 15);
			metricaR = medirConjunto(ptsR, rTot > 0 ? rPiso / rTot : 0, rFuroLit >= 20);
		}

		// Fração vertical do piso + frações visíveis da porta, da janela e do topo aberto
		const cantoFundoPiso = new THREE.Vector3(-BORDA_INTERNA, -0.5, -BORDA_INTERNA).project(camFim);
		const cantoFundoTopo = new THREE.Vector3(-BORDA_INTERNA, 0.5, -BORDA_INTERNA).project(camFim);
		const yBasePx = (0.5 - cantoFundoPiso.y * 0.5) * alturaAtual;
		const fracaoPisoTelaVertical = Math.max(0, Math.min(1, (alturaAtual - yBasePx) / alturaAtual));

		let portaIn = 0;
		let janelaIn = 0;
		for (let i = 0; i < 10; i++) {
			for (let j = 0; j < 10; j++) {
				vTmp.set(-BORDA_INTERNA, -0.5 + ((i + 0.5) / 10) * 0.675, -0.105 + ((j + 0.5) / 10) * 0.26).project(camFim);
				if (Math.abs(vTmp.x) <= 1 && Math.abs(vTmp.y) <= 1 && vTmp.z >= -1 && vTmp.z <= 1) portaIn++;
				vTmp.set(-0.19 + ((j + 0.5) / 10) * 0.38, 0.025 + ((i + 0.5) / 10) * 0.3, -BORDA_INTERNA).project(camFim);
				if (Math.abs(vTmp.x) <= 1 && Math.abs(vTmp.y) <= 1 && vTmp.z >= -1 && vTmp.z <= 1) janelaIn++;
			}
		}

		return {
			variante: varianteAlvo,
			enquadramento,
			viewport: { largura: larguraAtual, altura: alturaAtual },
			w: metricaW,
			r: metricaR,
			letrasSemSobreposicao: amostrasSobreposicaoWR === 0,
			amostrasSobreposicaoWR,
			fracaoPisoTelaVertical: Number(fracaoPisoTelaVertical.toFixed(4)),
			fracaoPortaVisivel: Number((portaIn / 100).toFixed(2)),
			fracaoJanelaVisivel: Number((janelaIn / 100).toFixed(2)),
			topoAbertoVisivel: cantoFundoTopo.y <= 1.0 && cantoFundoTopo.z <= 1.0,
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
		linhas3d.destruir();
		for (const g of construcao.descartaveis.geometrias) g.dispose();
		geomPiso.dispose();
		for (const m of materiaisP1) m.dispose();
		matPiso.dispose();
		texturaLetras.dispose();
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
		definirModoCamera,
		definirVariante,
		definirEnquadramento,
		obterEstado: () => ({
			estado: ultimoEstado,
			modoCamera,
			variante,
			enquadramento,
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
