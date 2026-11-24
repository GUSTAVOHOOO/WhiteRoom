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
}

export interface ApiJanelaA3 {
	readonly estado: EstadoA3;
	irParaCamera(cam: NomeCamera, imediato?: boolean): void;
	definirCor(cor: ModoCor): void;
	definirBase(base: ModoBase): void;
	definirGiro(giro: number): void;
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
	};
}

function contarGeometria(objeto: THREE.Object3D): { triangulos: number; chamadasDesenho: number } {
	let triangulos = 0;
	let chamadasDesenho = 0;
	objeto.traverse((no) => {
		if (!no.visible || !(no instanceof THREE.Mesh)) return;
		chamadasDesenho += 1;
		const geo = no.geometry as THREE.BufferGeometry;
		const idx = geo.getIndex();
		const pos = geo.attributes.position;
		if (idx) {
			triangulos += Math.floor(idx.count / 3);
		} else if (pos) {
			triangulos += Math.floor(pos.count / 3);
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
	// VSMShadowMap suaviza a penumbra do Passaporte no tampo de vidro (sem dentes/serrilhado na ponta!)
	renderer.shadowMap.type = THREE.VSMShadowMap;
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

	function renderizarFrame(): void {
		if (vitrineRef && !estado.estatico && !estado.reduzido && !estado.soPassaporte) {
			const fase = (tempoSeg / PASSAPORTE.flutuacaoCicloSeg) * Math.PI * 2;
			vitrineRef.passaportePivo.position.y =
				vitrineRef.yRepousoPassaporteLocal + Math.sin(fase) * PASSAPORTE.flutuacaoAmplitude;
		} else if (vitrineRef) {
			vitrineRef.passaportePivo.position.y = vitrineRef.yRepousoPassaporteLocal;
		}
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
				encaixes,
			};
		},
	};
}
