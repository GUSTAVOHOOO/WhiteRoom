import * as THREE from 'three';
import gsap from 'gsap';
import {
	H,
	PASSAPORTE,
	VITRINE,
	alturaTerreno,
} from './medidas';
import { type ModoCor } from './paleta';
import {
	criarPecaIsolada,
	criarVitrine,
	type ModoBase,
	type NomePecaIsolada,
	type ReferenciasVitrine,
} from './vitrine';
import { criarLuzEPalco } from './luz';
import { calcularPoseCamera, type ContextoCamera, type NomeCamera } from './camera';
import { amostrarCentroTrilha, amostrarSecoesTrilha } from './pecas/trilha';
import {
	PASSAPORTE_LOD_LIMIARES,
	definirDetalhePassaporte,
	type QualidadeAssinatura,
} from './pecas/passaporte';

export interface EstadoA3 {
	cam: NomeCamera;
	cor: ModoCor;
	base: ModoBase;
	giro: number;
	limpo: boolean;
	estatico: boolean;
	reduzido: boolean;
	pecaIsolada: NomePecaIsolada | null;
	soPassaporte: boolean;
	sabotagemVsm: boolean;
	sabotagemColmeiasSemInstancia: boolean;
	sabotagemAbrigoParedeEscura: boolean;
	forcarDetalhePassaporte: QualidadeAssinatura | null;
}

export interface ApiJanelaA3 {
	readonly estado: EstadoA3;
	irParaCamera(cam: NomeCamera, imediato?: boolean): void;
	definirCor(cor: ModoCor): void;
	definirBase(base: ModoBase): void;
	definirGiro(giro: number): void;
	definirDetalhePassaporteForcado(modo: QualidadeAssinatura | 'auto'): void;
	posicionarCameraParaAlturaPassaporte(alturaAlvoPx: number): number;
	renderizarFrame(): void;
	obterCameraEstado(): {
		posicao: [number, number, number];
		alvo: [number, number, number];
		fov: number;
		animando: boolean;
	};
	obterEstatisticas(): Record<string, unknown>;
	obterPontosTrilhaProjetados(): { x: number; y: number; dentroTela: boolean }[];
	obterSecoesTrilhaProjetadas(numSecoes?: number): {
		t: number;
		esquerda: { x: number; y: number; dentroTela: boolean };
		centro: { x: number; y: number; dentroTela: boolean };
		direita: { x: number; y: number; dentroTela: boolean };
	}[];
	obterPontosAmostraCor(): {
		capaPassaporte: { x: number; y: number }[];
		baseFrente: { x: number; y: number }[];
		baseTopo: { x: number; y: number }[];
	};
	obterCaixaVitrineProjetada(): {
		alturaHPx: number;
		vitrinePx: { minX: number; maxX: number; minY: number; maxY: number; largura: number; altura: number };
		passaportePx: { minX: number; maxX: number; minY: number; maxY: number; largura: number; altura: number };
		tudoPx: { minX: number; maxX: number; minY: number; maxY: number; largura: number; altura: number };
		larguraTela: number;
		alturaTela: number;
	};
	obterTriangulosMascaraRegressao(): {
		categoria: string;
		dilatePx: number;
		tris: [number, number, number, number, number, number][];
	}[];
}

declare global {
	interface Window {
		__A3?: ApiJanelaA3;
	}
}

function lerParametrosUrl(): EstadoA3 {
	const params = new URLSearchParams(window.location.search);

	const corParam = params.get('cor');
	const cor: ModoCor =
		corParam === 'cinza' || corParam === 'v0' || corParam === 'silhueta' || corParam === 'id'
			? corParam
			: 'v0';

	const baseParam = params.get('base');
	const base: ModoBase = baseParam === 'alta' ? 'alta' : 'baixa';

	const pecaParam = params.get('peca');
	const pecasValidas: NomePecaIsolada[] = ['arvore', 'colmeia', 'pedra', 'abrigo', 'passaporte'];
	const pecaIsolada = pecasValidas.includes(pecaParam as NomePecaIsolada)
		? (pecaParam as NomePecaIsolada)
		: null;

	const camParam = params.get('cam');
	const camsValidas: NomeCamera[] = [
		'quarto37',
		'quarto66',
		'aproximacao',
		'perto',
		'esq34',
		'dir34',
		'topo',
		'passaporte-frente',
		'passaporte-34',
		'passaporte-perfil',
		'codex-composicao',
		'codex-peca',
	];
	let cam: NomeCamera = camsValidas.includes(camParam as NomeCamera)
		? (camParam as NomeCamera)
		: pecaIsolada
			? 'codex-peca'
			: 'aproximacao';

	const giroNum = Number(params.get('giro'));
	const giro = Number.isFinite(giroNum) && params.has('giro') ? giroNum : 12;

	const limpo = params.has('limpo') && params.get('limpo') !== '0';
	const estatico = params.has('estatico') && params.get('estatico') !== '0';
	const soPassaporte =
		cam === 'passaporte-frente' || cam === 'passaporte-34' || cam === 'passaporte-perfil';
	const sabotagemVsm = params.get('sombra') === 'vsm';
	const sabotagemColmeiasSemInstancia = params.get('colmeias') === 'sem-instancia';
	const sabotagemAbrigoParedeEscura = params.get('casa') === 'parede-escura';
	const lodParam = params.get('passaporte');
	const forcarDetalhePassaporte: QualidadeAssinatura | null =
		lodParam === 'simplificada' || lodParam === 'completa' ? lodParam : null;

	const mqReduzido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
	const reduzido = mqReduzido || (params.has('reduzido') && params.get('reduzido') !== '0');

	if (pecaIsolada && cam !== 'codex-peca') {
		cam = 'codex-peca';
	}

	return {
		cam,
		cor,
		base,
		giro,
		limpo,
		estatico,
		reduzido,
		pecaIsolada,
		soPassaporte,
		sabotagemVsm,
		sabotagemColmeiasSemInstancia,
		sabotagemAbrigoParedeEscura,
		forcarDetalhePassaporte,
	};
}

function contarGeometria(objeto: THREE.Object3D): { triangulos: number; chamadasDesenho: number } {
	let triangulos = 0;
	let chamadasDesenho = 0;
	objeto.traverse((no) => {
		if (!no.visible || !(no instanceof THREE.Mesh)) return;
		const geo = no.geometry as THREE.BufferGeometry;
		const grupos = geo.groups?.length ?? 0;
		chamadasDesenho += Array.isArray(no.material) && grupos > 0 ? grupos : 1;
		const idx = geo.getIndex();
		const pos = geo.attributes.position;
		const mult = no instanceof THREE.InstancedMesh ? no.count : 1;
		if (idx) {
			triangulos += Math.floor(idx.count / 3) * mult;
		} else if (pos) {
			triangulos += Math.floor(pos.count / 3) * mult;
		}
	});
	return { triangulos, chamadasDesenho };
}

export function iniciarControladorA3(elementos: {
	canvas: HTMLCanvasElement;
	fadeEl: HTMLElement;
	painelEl: HTMLElement;
	btnVoltar: HTMLButtonElement;
	btnFocoVitrine: HTMLButtonElement;
}): void {
	const estado = lerParametrosUrl();

	if (estado.limpo) {
		document.documentElement.dataset.limpo = '1';
		elementos.painelEl.hidden = true;
		elementos.btnVoltar.hidden = true;
		elementos.btnFocoVitrine.hidden = true;
	}

	// Renderer calibrado para fidelidade de cor (sem curva de tom que dessature, sem pós-processamento)
	const renderer = new THREE.WebGLRenderer({
		canvas: elementos.canvas,
		antialias: true,
		alpha: false,
		preserveDrawingBuffer: true,
		powerPreference: 'high-performance',
	});
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.NoToneMapping;
	renderer.shadowMap.enabled = true;
	// PCFShadowMap exato da Rodada 2 (VSM faz objetos receiveShadow=true como o tampo projetarem sombra no mapa!)
	renderer.shadowMap.type = estado.sabotagemVsm ? THREE.VSMShadowMap : THREE.PCFShadowMap;
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
	renderer.setSize(window.innerWidth, window.innerHeight, false);

	let cena = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(35, window.innerWidth / Math.max(1, window.innerHeight), 0.05, 45);
	const alvoAtual = new THREE.Vector3();

	let vitrineRef: ReferenciasVitrine | null = null;
	let pecaIsoladaObj: THREE.Object3D | null = null;
	let caixaVitrineComPassaporte = new THREE.Box3();
	let caixaPassaporte = new THREE.Box3();
	let caixaPecaIsolada = new THREE.Box3();

	let arrasteAz = 0;
	let arrasteEl = 0;
	let tweenCam: gsap.core.Tween | null = null;
	let tweenRetornoArraste: gsap.core.Tween | null = null;
	let animandoCam = false;
	let tempoSeg = 0;
	let ultimoTs = performance.now();

	function construirCena(): void {
		cena = new THREE.Scene();
		vitrineRef = null;
		pecaIsoladaObj = null;

		if (estado.pecaIsolada) {
			pecaIsoladaObj = criarPecaIsolada(estado.pecaIsolada, estado.cor);
			cena.add(pecaIsoladaObj);
			pecaIsoladaObj.updateMatrixWorld(true);
			caixaPecaIsolada = new THREE.Box3().setFromObject(pecaIsoladaObj);
			const centro = new THREE.Vector3();
			caixaPecaIsolada.getCenter(centro);
			criarLuzEPalco(cena, {
				modoCor: estado.cor,
				posLuzJanelaMundo: new THREE.Vector3(0, centro.y, 0.2),
				yCentroVitrineMundo: centro.y,
				ocultarPiso: true,
			});
			caixaVitrineComPassaporte = caixaPecaIsolada.clone();
			caixaPassaporte = caixaPecaIsolada.clone();
		} else {
			vitrineRef = criarVitrine({
				modoCor: estado.cor,
				modoBase: estado.base,
				mostrarVidro: !estado.soPassaporte,
				mostrarBase: !estado.soPassaporte,
				mostrarMiniMundo: !estado.soPassaporte,
				sabotagemVsm: estado.sabotagemVsm,
				sabotagemColmeiasSemInstancia: estado.sabotagemColmeiasSemInstancia,
				sabotagemAbrigoParedeEscura: estado.sabotagemAbrigoParedeEscura,
				sabotagemPassaporteSimplificado: estado.forcarDetalhePassaporte === 'simplificada',
			});
			cena.add(vitrineRef.raiz);
			vitrineRef.raiz.updateMatrixWorld(true);

			caixaPassaporte = new THREE.Box3().setFromObject(vitrineRef.passaportePivo);
			// Caixa de enquadramento Vitrine + base + Passaporte
			caixaVitrineComPassaporte = new THREE.Box3().setFromObject(vitrineRef.raiz);
			// Garante inclusão do vidro mesmo em ?cor=id (onde o vidro fica oculto)
			caixaVitrineComPassaporte.expandByPoint(
				new THREE.Vector3(-VITRINE.baseLargura * 0.5, 0, -VITRINE.baseProfundidade * 0.5),
			);
			caixaVitrineComPassaporte.expandByPoint(
				new THREE.Vector3(VITRINE.baseLargura * 0.5, vitrineRef.yTopoVidro, VITRINE.baseProfundidade * 0.5),
			);
			caixaVitrineComPassaporte.union(caixaPassaporte);

			criarLuzEPalco(cena, {
				modoCor: estado.cor,
				posLuzJanelaMundo: vitrineRef.posLuzJanelaMundo,
				yCentroVitrineMundo: vitrineRef.yTopoBase + H * 0.55,
				ocultarPiso: estado.soPassaporte,
				sabotagemVsm: estado.sabotagemVsm,
			});
		}
	}

	function montarContextoCamera(): ContextoCamera {
		return {
			larguraPx: window.innerWidth,
			alturaPx: window.innerHeight,
			yTopoBase: vitrineRef?.yTopoBase ?? 0,
			yTopoVidro: vitrineRef?.yTopoVidro ?? H,
			caixaVitrineComPassaporte,
			caixaPassaporte,
			caixaPecaIsolada: estado.pecaIsolada ? caixaPecaIsolada : undefined,
			giroGraus: estado.giro,
			arrasteAzimuteGraus: arrasteAz,
			arrasteElevacaoGraus: arrasteEl,
		};
	}

	function aplicarPoseImediata(camNome: NomeCamera): void {
		const pose = calcularPoseCamera(camNome, montarContextoCamera());
		camera.position.copy(pose.posicao);
		alvoAtual.copy(pose.alvo);
		camera.fov = pose.fov;
		camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
		camera.updateProjectionMatrix();
		camera.lookAt(alvoAtual);
	}

	function atualizarUi(): void {
		if (estado.limpo) return;
		const naAproximacao = estado.cam === 'aproximacao' || estado.cam === 'perto';
		elementos.btnVoltar.hidden = !naAproximacao;
		elementos.btnFocoVitrine.hidden = naAproximacao || Boolean(estado.pecaIsolada);

		const botoes = elementos.painelEl.querySelectorAll<HTMLButtonElement>('[data-acao]');
		botoes.forEach((btn) => {
			const acao = btn.dataset.acao;
			const val = btn.dataset.valor;
			let ativo = false;
			if (acao === 'cam') ativo = estado.cam === val;
			if (acao === 'cor') ativo = estado.cor === val;
			if (acao === 'base') ativo = estado.base === val;
			if (acao === 'giro') ativo = String(estado.giro) === val;
			btn.setAttribute('aria-pressed', ativo ? 'true' : 'false');
		});
	}

	function irParaCamera(camNova: NomeCamera, imediato = false): void {
		estado.cam = camNova;
		if (tweenRetornoArraste) {
			tweenRetornoArraste.kill();
			tweenRetornoArraste = null;
		}
		arrasteAz = 0;
		arrasteEl = 0;

		const destino = calcularPoseCamera(camNova, montarContextoCamera());

		if (tweenCam) {
			tweenCam.kill();
			tweenCam = null;
		}

		if (imediato) {
			animandoCam = false;
			aplicarPoseImediata(camNova);
			atualizarUi();
			renderizarFrame();
			return;
		}

		if (estado.reduzido) {
			// Com movimento reduzido: troca por esmaecimento (sem voo de câmera)
			animandoCam = true;
			atualizarUi();
			elementos.fadeEl.style.opacity = '1';
			window.setTimeout(() => {
				aplicarPoseImediata(camNova);
				renderizarFrame();
				elementos.fadeEl.style.opacity = '0';
				animandoCam = false;
			}, 160);
			return;
		}

		// Interrupção sem salto: parte EXATAMENTE da posição, alvo e FOV atuais!
		const estadoAnim = {
			px: camera.position.x,
			py: camera.position.y,
			pz: camera.position.z,
			tx: alvoAtual.x,
			ty: alvoAtual.y,
			tz: alvoAtual.z,
			fov: camera.fov,
		};
		animandoCam = true;
		atualizarUi();

		tweenCam = gsap.to(estadoAnim, {
			px: destino.posicao.x,
			py: destino.posicao.y,
			pz: destino.posicao.z,
			tx: destino.alvo.x,
			ty: destino.alvo.y,
			tz: destino.alvo.z,
			fov: destino.fov,
			duration: 0.9,
			ease: 'power2.inOut',
			onUpdate: () => {
				camera.position.set(estadoAnim.px, estadoAnim.py, estadoAnim.pz);
				alvoAtual.set(estadoAnim.tx, estadoAnim.ty, estadoAnim.tz);
				camera.fov = estadoAnim.fov;
				camera.updateProjectionMatrix();
				camera.lookAt(alvoAtual);
			},
			onComplete: () => {
				animandoCam = false;
				tweenCam = null;
			},
		});
	}

	function reconstruirMantendoCamera(): void {
		construirCena();
		aplicarPoseImediata(estado.cam);
		atualizarUi();
		renderizarFrame();
	}

	let lodInicializado = false;
	let ultimaAlturaPassaportePx = 0;

	function atualizarLodPassaporte(): void {
		if (!vitrineRef) return;
		if (estado.forcarDetalhePassaporte) {
			definirDetalhePassaporte(vitrineRef.passaporteObjeto, estado.forcarDetalhePassaporte);
			lodInicializado = true;
			return;
		}
		camera.updateMatrixWorld(true);
		const boxProj = projetarBox(caixaPassaporte);
		ultimaAlturaPassaportePx = boxProj.altura;
		const atual = (vitrineRef.passaporteObjeto.userData.detalheAssinatura as QualidadeAssinatura) ?? 'completa';
		if (!lodInicializado) {
			const meio = (PASSAPORTE_LOD_LIMIARES.subirParaCompletaPx + PASSAPORTE_LOD_LIMIARES.descerParaSimplificadaPx) * 0.5;
			definirDetalhePassaporte(vitrineRef.passaporteObjeto, boxProj.altura >= meio ? 'completa' : 'simplificada');
			lodInicializado = true;
			return;
		}
		if (atual === 'simplificada' && boxProj.altura >= PASSAPORTE_LOD_LIMIARES.subirParaCompletaPx) {
			definirDetalhePassaporte(vitrineRef.passaporteObjeto, 'completa');
		} else if (atual === 'completa' && boxProj.altura <= PASSAPORTE_LOD_LIMIARES.descerParaSimplificadaPx) {
			definirDetalhePassaporte(vitrineRef.passaporteObjeto, 'simplificada');
		}
	}

	function renderizarFrame(): void {
		if (vitrineRef && !estado.estatico && !estado.reduzido && !estado.soPassaporte) {
			const fase = (tempoSeg / PASSAPORTE.flutuacaoCicloSeg) * Math.PI * 2;
			vitrineRef.passaportePivo.position.y =
				vitrineRef.yRepousoPassaporteLocal + Math.sin(fase) * PASSAPORTE.flutuacaoAmplitude;
		} else if (vitrineRef) {
			vitrineRef.passaportePivo.position.y = vitrineRef.yRepousoPassaporteLocal;
		}
		atualizarLodPassaporte();
		renderer.render(cena, camera);
	}

	// Inicialização
	construirCena();
	aplicarPoseImediata(estado.cam);
	atualizarUi();
	renderizarFrame();
	document.documentElement.dataset.a3Pronto = '1';

	// === INTERAÇÕES: clique/toque, Enter, Esc, Voltar, arraste (±25°) com volta suave ===
	const raycaster = new THREE.Raycaster();
	const ponteiroNdc = new THREE.Vector2();

	let arrastando = false;
	let arrastouLonge = false;
	let inicioX = 0;
	let inicioY = 0;
	let azNoInicio = 0;
	let elNoInicio = 0;

	function acertouVitrine(clientX: number, clientY: number): boolean {
		if (!vitrineRef) return false;
		const rect = elementos.canvas.getBoundingClientRect();
		ponteiroNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
		ponteiroNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
		raycaster.setFromCamera(ponteiroNdc, camera);
		const hits = raycaster.intersectObject(vitrineRef.raiz, true);
		return hits.length > 0;
	}

	elementos.canvas.addEventListener('pointerdown', (ev) => {
		if (estado.pecaIsolada) return;
		arrastando = true;
		arrastouLonge = false;
		inicioX = ev.clientX;
		inicioY = ev.clientY;
		azNoInicio = arrasteAz;
		elNoInicio = arrasteEl;
		if (tweenRetornoArraste) {
			tweenRetornoArraste.kill();
			tweenRetornoArraste = null;
		}
		elementos.canvas.setPointerCapture(ev.pointerId);
	});

	elementos.canvas.addEventListener('pointermove', (ev) => {
		if (!arrastando) return;
		const dx = ev.clientX - inicioX;
		const dy = ev.clientY - inicioY;
		if (Math.hypot(dx, dy) > 6) arrastouLonge = true;

		if ((estado.cam === 'aproximacao' || estado.cam === 'perto') && !animandoCam) {
			// Máximo ±25° para cada lado na aproximação
			arrasteAz = Math.max(-25, Math.min(25, azNoInicio - dx * 0.14));
			// Em 'perto', arrastar para baixo/cima permite olhar para o passaporte no alto
			if (estado.cam === 'perto') {
				arrasteEl = Math.max(-14, Math.min(12, elNoInicio + dy * 0.08));
			}
			aplicarPoseImediata(estado.cam);
		}
	});

	function finalizarPonteiro(ev: PointerEvent): void {
		if (!arrastando) return;
		arrastando = false;

		if (!arrastouLonge) {
			// Clique ou toque simples
			const acertou = acertouVitrine(ev.clientX, ev.clientY);
			if (acertou && (estado.cam === 'quarto37' || estado.cam === 'quarto66')) {
				irParaCamera('aproximacao');
			} else if (!acertou && (estado.cam === 'aproximacao' || estado.cam === 'perto')) {
				irParaCamera('quarto37');
			}
			return;
		}

		// Soltou após arrastar na aproximação/perto: volta suave para o giro padrão!
		if ((estado.cam === 'aproximacao' || estado.cam === 'perto') && (Math.abs(arrasteAz) > 0.1 || Math.abs(arrasteEl) > 0.1)) {
			if (estado.reduzido) {
				arrasteAz = 0;
				arrasteEl = 0;
				aplicarPoseImediata(estado.cam);
			} else {
				const st = { az: arrasteAz, el: arrasteEl };
				tweenRetornoArraste = gsap.to(st, {
					az: 0,
					el: 0,
					duration: 0.65,
					ease: 'power2.out',
					onUpdate: () => {
						arrasteAz = st.az;
						arrasteEl = st.el;
						aplicarPoseImediata(estado.cam);
					},
					onComplete: () => {
						tweenRetornoArraste = null;
					},
				});
			}
		}
	}

	elementos.canvas.addEventListener('pointerup', finalizarPonteiro);
	elementos.canvas.addEventListener('pointercancel', finalizarPonteiro);

	// Teclado: Enter (com foco visível no gatilho da Vitrine) aproxima; Esc volta
	elementos.btnFocoVitrine.addEventListener('click', () => {
		if (estado.cam === 'quarto37' || estado.cam === 'quarto66') {
			irParaCamera('aproximacao');
		}
	});

	elementos.btnVoltar.addEventListener('click', () => {
		irParaCamera('quarto37');
	});

	window.addEventListener('keydown', (ev) => {
		if (ev.key === 'Escape' && (estado.cam === 'aproximacao' || estado.cam === 'perto')) {
			ev.preventDefault();
			irParaCamera('quarto37');
		}
	});

	// Painel mínimo em HTML
	elementos.painelEl.addEventListener('click', (ev) => {
		const alvo = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-acao]');
		if (!alvo) return;
		const acao = alvo.dataset.acao;
		const val = alvo.dataset.valor ?? '';
		if (acao === 'cam') {
			irParaCamera(val as NomeCamera);
		} else if (acao === 'cor') {
			estado.cor = val as ModoCor;
			reconstruirMantendoCamera();
		} else if (acao === 'base') {
			estado.base = val as ModoBase;
			reconstruirMantendoCamera();
		} else if (acao === 'giro') {
			estado.giro = Number(val);
			if (estado.cam === 'aproximacao' || estado.cam === 'perto') {
				irParaCamera(estado.cam);
			} else {
				atualizarUi();
			}
		}
	});

	window.addEventListener('resize', () => {
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		renderer.setSize(window.innerWidth, window.innerHeight, false);
		if (!animandoCam) {
			aplicarPoseImediata(estado.cam);
		} else {
			camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
			camera.updateProjectionMatrix();
		}
		renderizarFrame();
	});

	// Loop contínuo
	function loop(ts: number): void {
		const dt = Math.min(0.05, (ts - ultimoTs) / 1000);
		ultimoTs = ts;
		tempoSeg += dt;
		renderizarFrame();
		requestAnimationFrame(loop);
	}
	requestAnimationFrame(loop);

	// Helper de projeção 3D -> 2D (CSS pixels)
	function projetarPonto(p: THREE.Vector3): { x: number; y: number; dentroTela: boolean } {
		const v = p.clone().project(camera);
		const x = (v.x * 0.5 + 0.5) * window.innerWidth;
		const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
		const dentroTela = v.z >= -1 && v.z <= 1 && x >= 0 && x <= window.innerWidth && y >= 0 && y <= window.innerHeight;
		return { x, y, dentroTela };
	}

	function projetarBox(box: THREE.Box3): {
		minX: number;
		maxX: number;
		minY: number;
		maxY: number;
		largura: number;
		altura: number;
	} {
		const { min, max } = box;
		const pts = [
			new THREE.Vector3(min.x, min.y, min.z),
			new THREE.Vector3(min.x, min.y, max.z),
			new THREE.Vector3(min.x, max.y, min.z),
			new THREE.Vector3(min.x, max.y, max.z),
			new THREE.Vector3(max.x, min.y, min.z),
			new THREE.Vector3(max.x, min.y, max.z),
			new THREE.Vector3(max.x, max.y, min.z),
			new THREE.Vector3(max.x, max.y, max.z),
		];
		let minX = Infinity;
		let maxX = -Infinity;
		let minY = Infinity;
		let maxY = -Infinity;
		for (const p of pts) {
			const pr = projetarPonto(p);
			if (pr.x < minX) minX = pr.x;
			if (pr.x > maxX) maxX = pr.x;
			if (pr.y < minY) minY = pr.y;
			if (pr.y > maxY) maxY = pr.y;
		}
		return { minX, maxX, minY, maxY, largura: maxX - minX, altura: maxY - minY };
	}

	// API de inspeção para o gate automático
	window.__A3 = {
		get estado() {
			return { ...estado };
		},
		irParaCamera,
		definirCor(cor: ModoCor) {
			estado.cor = cor;
			reconstruirMantendoCamera();
		},
		definirBase(base: ModoBase) {
			estado.base = base;
			reconstruirMantendoCamera();
		},
		definirGiro(giro: number) {
			estado.giro = giro;
			aplicarPoseImediata(estado.cam);
			atualizarUi();
			renderizarFrame();
		},
		definirDetalhePassaporteForcado(modo: QualidadeAssinatura | 'auto') {
			estado.forcarDetalhePassaporte = modo === 'auto' ? null : modo;
			if (modo === 'auto') lodInicializado = false;
			renderizarFrame();
		},
		posicionarCameraParaAlturaPassaporte(alturaAlvoPx: number): number {
			const centro = new THREE.Vector3();
			caixaPassaporte.getCenter(centro);
			const dir = camera.position.clone().sub(centro).normalize();
			let lo = 0.6;
			let hi = 36.0;
			for (let it = 0; it < 24; it++) {
				const mid = (lo + hi) * 0.5;
				camera.position.copy(centro).addScaledVector(dir, mid);
				alvoAtual.copy(centro);
				camera.lookAt(alvoAtual);
				camera.updateMatrixWorld(true);
				const hAtual = projetarBox(caixaPassaporte).altura;
				if (hAtual > alturaAlvoPx) lo = mid;
				else hi = mid;
			}
			renderizarFrame();
			return projetarBox(caixaPassaporte).altura;
		},
		renderizarFrame,
		obterCameraEstado() {
			return {
				posicao: [camera.position.x, camera.position.y, camera.position.z],
				alvo: [alvoAtual.x, alvoAtual.y, alvoAtual.z],
				fov: camera.fov,
				animando: animandoCam,
			};
		},
		obterPontosTrilhaProjetados() {
			if (!vitrineRef) return [];
			const ptsLocais = amostrarCentroTrilha(96);
			vitrineRef.conjuntoVitrine.updateMatrixWorld(true);
			return ptsLocais.map((p) => {
				const mundo = p.clone().applyMatrix4(vitrineRef!.conjuntoVitrine.matrixWorld);
				return projetarPonto(mundo);
			});
		},
		obterSecoesTrilhaProjetadas(numSecoes = 48) {
			if (!vitrineRef) return [];
			const secoes = amostrarSecoesTrilha(numSecoes);
			vitrineRef.conjuntoVitrine.updateMatrixWorld(true);
			const m = vitrineRef.conjuntoVitrine.matrixWorld;
			return secoes.map((s) => ({
				t: s.t,
				esquerda: projetarPonto(s.esquerda.clone().applyMatrix4(m)),
				centro: projetarPonto(s.centro.clone().applyMatrix4(m)),
				direita: projetarPonto(s.direita.clone().applyMatrix4(m)),
			}));
		},
		obterPontosAmostraCor() {
			if (!vitrineRef) return { capaPassaporte: [], baseFrente: [], baseTopo: [] };
			vitrineRef.raiz.updateMatrixWorld(true);
			const mPass = vitrineRef.passaporteObjeto.matrixWorld;
			// Pontos em área limpa verde-mata #27553b da capa frontal (abaixo dos subtítulos, centro-direita acima do selo)
			const ptsCapaLocais = [
				new THREE.Vector3(0.055 * H, -0.022 * H, 0.036 * H),
				new THREE.Vector3(0.068 * H, 0.015 * H, 0.037 * H),
				new THREE.Vector3(0.052 * H, 0.055 * H, 0.035 * H),
				new THREE.Vector3(0.048 * H, -0.055 * H, 0.034 * H),
				new THREE.Vector3(-0.042 * H, -0.058 * H, 0.025 * H),
			];
			const capaPassaporte = ptsCapaLocais.map((p) => {
				const pr = projetarPonto(p.clone().applyMatrix4(mPass));
				return { x: pr.x, y: pr.y };
			});

			// Pontos na face frontal (+Z) da base branca (longe da plaqueta central)
			const zBaseFrente = VITRINE.baseProfundidade * 0.5;
			const yBaseMeio = vitrineRef.yTopoBase - VITRINE.baseAltura * 0.5;
			const baseFrente = [-0.42, -0.32, 0.32, 0.42].map((xf) => {
				const pr = projetarPonto(new THREE.Vector3(xf * H, yBaseMeio, zBaseFrente));
				return { x: pr.x, y: pr.y };
			});

			// Pontos no topo exposto da aba frontal da base branca (entre o vidro e a borda frontal)
			const zAbaFrente = VITRINE.meiaProfundidadeVidro + (VITRINE.baseProfundidade * 0.5 - VITRINE.meiaProfundidadeVidro) * 0.55;
			const baseTopo = [-0.42, -0.25, 0.25, 0.42].map((xf) => {
				const pr = projetarPonto(new THREE.Vector3(xf * H, vitrineRef!.yTopoBase, zAbaFrente));
				return { x: pr.x, y: pr.y };
			});

			return { capaPassaporte, baseFrente, baseTopo };
		},
		obterCaixaVitrineProjetada() {
			camera.updateMatrixWorld(true);
			const y0 = vitrineRef?.yTopoBase ?? 0;
			const y1 = vitrineRef?.yTopoVidro ?? H;
			const pBot = projetarPonto(new THREE.Vector3(0, y0, 0));
			const pTop = projetarPonto(new THREE.Vector3(0, y1, 0));
			const alturaHPx = Math.abs(pBot.y - pTop.y);

			const boxVidro = new THREE.Box3(
				new THREE.Vector3(-VITRINE.meiaLarguraVidro, y0, -VITRINE.meiaProfundidadeVidro),
				new THREE.Vector3(VITRINE.meiaLarguraVidro, y1, VITRINE.meiaProfundidadeVidro),
			);
			return {
				alturaHPx,
				vitrinePx: projetarBox(boxVidro),
				passaportePx: projetarBox(caixaPassaporte),
				tudoPx: projetarBox(caixaVitrineComPassaporte),
				larguraTela: window.innerWidth,
				alturaTela: window.innerHeight,
			};
		},
		obterTriangulosMascaraRegressao() {
			if (!vitrineRef) return [];
			vitrineRef.raiz.updateMatrixWorld(true);
			camera.updateMatrixWorld(true);

			const mConj = vitrineRef.conjuntoVitrine.matrixWorld;
			const v0 = new THREE.Vector3();
			const v1 = new THREE.Vector3();
			const v2 = new THREE.Vector3();

			const projetarMalha = (obj: THREE.Object3D | null | undefined, filtroCentro?: (cLocal: THREE.Vector3) => boolean) => {
				const tris: [number, number, number, number, number, number][] = [];
				if (!obj) return tris;
				obj.traverse((no) => {
					if (!no.visible || !(no instanceof THREE.Mesh)) return;
					const pos = no.geometry?.attributes?.position;
					if (!pos) return;
					const idx = no.geometry.getIndex();
					const total = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
					const m = no.matrixWorld;
					const invConj = mConj.clone().invert();
					for (let t = 0; t < total; t++) {
						const i0 = idx ? idx.getX(t * 3) : t * 3;
						const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
						const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
						v0.fromBufferAttribute(pos, i0).applyMatrix4(m);
						v1.fromBufferAttribute(pos, i1).applyMatrix4(m);
						v2.fromBufferAttribute(pos, i2).applyMatrix4(m);
						if (filtroCentro) {
							const cen = v0.clone().add(v1).add(v2).multiplyScalar(1 / 3).applyMatrix4(invConj);
							if (!filtroCentro(cen)) continue;
						}
						const p0 = projetarPonto(v0);
						const p1 = projetarPonto(v1);
						const p2 = projetarPonto(v2);
						tris.push([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y]);
					}
				});
				return tris;
			};

			const projetarCaixaFrac = (
				x0: number,
				x1: number,
				y0: number,
				y1: number,
				z0: number,
				z1: number,
			): [number, number, number, number, number, number][] => {
				const cantos = [
					[x0, y0, z0],
					[x1, y0, z0],
					[x1, y1, z0],
					[x0, y1, z0],
					[x0, y0, z1],
					[x1, y0, z1],
					[x1, y1, z1],
					[x0, y1, z1],
				].map(([x, y, z]) => projetarPonto(new THREE.Vector3(x * H, y * H, z * H).applyMatrix4(mConj)));
				const faces: [number, number, number][] = [
					[0, 1, 2], [0, 2, 3],
					[4, 6, 5], [4, 7, 6],
					[0, 4, 5], [0, 5, 1],
					[2, 6, 7], [2, 7, 3],
					[0, 3, 7], [0, 7, 4],
					[1, 5, 6], [1, 6, 2],
				];
				return faces.map(([a, b, c]) => [
					cantos[a].x, cantos[a].y,
					cantos[b].x, cantos[b].y,
					cantos[c].x, cantos[c].y,
				]);
			};

			// 1) Trilha, escadas, recortes de barranco da R2/R3 e marcos colados na emenda
			const trisTrilha = [
				...projetarMalha(vitrineRef.trilha),
				...projetarCaixaFrac(-0.15, 0.14, 0.14, 0.28, 0.05, 0.42), // R2 Ato 1 + Escada 1 + recorte
				...projetarCaixaFrac(-0.07, 0.29, 0.24, 0.40, -0.14, 0.13), // R2 Ato 2 + Escada 2 + recorte
				...projetarCaixaFrac(-0.13, -0.04, 0.25, 0.31, -0.05, 0.08), // marco-2 R2->R3
				...projetarCaixaFrac(0.20, 0.35, 0.37, 0.43, -0.11, -0.04), // marco-3 R2->R3
				...projetarCaixaFrac(0.35, 0.49, 0.37, 0.47, -0.11, 0.04), // pedra-grande-2 ajuste folga muro P3
			];

			// 2) Muros de arrimo contínuos P2 e P3 (e painéis segmentados da R2)
			const meshMuros = vitrineRef.terreno.getObjectByName('terreno-muros');
			const trisMuros = [
				...projetarMalha(meshMuros),
				...projetarCaixaFrac(0.06, 0.54, 0.15, 0.28, 0.16, 0.30),
				...projetarCaixaFrac(0.16, 0.54, 0.25, 0.40, -0.09, 0.09),
			];

			// 3) Segunda árvore removida (R2) e mata escura da direita (R3) — nunca cobre o ipê nem a metade esquerda do telhado!
			const trisMataDir = [
				...projetarMalha(
					vitrineRef.vegetacao,
					(c) => c.x >= 0.43 * H || (c.z <= -0.34 * H && c.x >= 0.04 * H),
				),
				...projetarCaixaFrac(0.34, 0.55, 0.37, 0.67, -0.36, -0.14), // projeção da 2ª árvore removida da R2
				...projetarCaixaFrac(0.46, 0.55, 0.37, 0.58, -0.42, -0.02), // nova mata escura da direita
				...projetarCaixaFrac(0.06, 0.18, 0.37, 0.49, -0.42, -0.33), // arbusto recuado atrás da colmeia-5
			];

			// 4) Sombra do Passaporte no tampo de vidro (apenas a faixa do tampo superior y ≈ H)
			const trisSombraTampo = projetarCaixaFrac(-0.34, 0.22, 0.99, 1.02, -0.43, 0.00);

			return [
				{ categoria: 'trilha-escadas', dilatePx: 10, tris: trisTrilha },
				{ categoria: 'muros', dilatePx: 10, tris: trisMuros },
				{ categoria: 'segunda-arvore-mata-dir', dilatePx: 8, tris: trisMataDir },
				{ categoria: 'sombra-tampo', dilatePx: 6, tris: trisSombraTampo },
			];
		},
		obterEstatisticas() {
			if (!vitrineRef) {
				const stat = pecaIsoladaObj ? contarGeometria(pecaIsoladaObj) : { triangulos: 0, chamadasDesenho: 0 };
				return { modo: 'peca-isolada', ...stat };
			}
			vitrineRef.raiz.updateMatrixWorld(true);
			const miniMundo = contarGeometria(vitrineRef.miniMundo);
			const passaporte = contarGeometria(vitrineRef.passaportePivo);
			const tudo = contarGeometria(vitrineRef.raiz);

			const boxPass = new THREE.Box3().setFromObject(vitrineRef.passaportePivo);
			const vaoReal = boxPass.min.y - vitrineRef.yTopoVidro;

			const encaixes = [
				{ nome: 'arvore', obj: vitrineRef.arvore },
				{ nome: 'abrigo', obj: vitrineRef.abrigo },
				...vitrineRef.colmeias.map((c) => ({ nome: c.name, obj: c })),
				...vitrineRef.pedras.map((p) => ({ nome: p.name, obj: p })),
			].map(({ nome, obj }) => {
				const b = new THREE.Box3().setFromObject(obj);
				const yEsperado = vitrineRef!.yTopoBase + alturaTerreno(obj.position.x, obj.position.z);
				return {
					nome,
					minY: b.min.y,
					esperadoY: yEsperado,
					erroM: b.min.y - yEsperado,
					alturaM: b.max.y - b.min.y,
				};
			});

			return {
				H,
				miniMundoMaisPassaporte: {
					triangulos: miniMundo.triangulos + passaporte.triangulos,
					chamadasDesenho: miniMundo.chamadasDesenho + passaporte.chamadasDesenho,
				},
				miniMundo,
				passaporte,
				cenaCompleta: tudo,
				rendererInfo: {
					calls: renderer.info.render.calls,
					triangles: renderer.info.render.triangles,
				},
				vaoPassaporteM: vaoReal,
				vaoPassaporteFracH: vaoReal / H,
				colmeiasInstanciadas: Boolean(vitrineRef.colmeiasInstanced),
				colmeiasInstancedCount: vitrineRef.colmeiasInstanced?.count ?? 0,
				passaporteDetalhe: (vitrineRef.passaporteObjeto.userData.detalheAssinatura as string) ?? 'completa',
				passaporteAlturaPx: Number(ultimaAlturaPassaportePx.toFixed(2)),
				passaporteLodLimiares: PASSAPORTE_LOD_LIMIARES,
				encaixes,
			};
		},
	};
}
