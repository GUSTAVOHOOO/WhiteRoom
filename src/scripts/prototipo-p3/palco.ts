import gsap from 'gsap';
import * as THREE from 'three';
import {
	COR_LINHA_NEUTRA,
	COR_PAREDE_QUARTO,
	COR_PISO_QUARTO,
	OBRAS,
	type ObraInfo,
	obterObraPorCaminho,
} from './obras';

export interface QuadroAmostra {
	emMs: number;
	deltaMs: number;
	emNavegacao: boolean;
}

export interface TelemetriaPalco {
	contextoId: string;
	webglAtivo: boolean;
	canvasConectado: boolean;
	perdasContexto: number;
	restauracoesContexto: number;
	ultimoTempoRestauracaoMs: number | null;
	quadrosRenderizados: number;
	piorQuadroMs: number;
	piorQuadroNavegacaoMs: number;
	quadrosAcima100ms: number;
	quadrosNavegacaoAcima100ms: number;
	eventosPagehide: number;
	eventosPageshow: number;
	ultimoPageshowPersisted: boolean;
	eventosVisibilidadeOculta: number;
	eventosVisibilidadeVisivel: number;
	eventosRotacao: number;
	larguraCanvas: number;
	alturaCanvas: number;
	dprAtual: number;
	obraAtual: string | null;
	passagemAtiva: boolean;
	passagemProgresso: number;
	movimentoReduzido: boolean;
	rendererInfo: {
		chamadas: number;
		triangulos: number;
		geometrias: number;
		texturas: number;
		programas: number;
	};
}

export interface ControlePassagem {
	promessaTroca: Promise<void>;
	promessaFim: Promise<void>;
	cancelar: () => void;
}

export interface OpcoesPassagem {
	rapida?: boolean;
	transicaoSistema?: boolean;
	duracaoForcada?: number;
}

interface VitrineCena {
	obra: ObraInfo;
	grupo: THREE.Group;
	simbolo: THREE.Mesh;
	arestaOrigem: THREE.Vector3;
	focoCamera: THREE.Vector3;
	alvoCamera: THREE.Vector3;
	vidroMesh: THREE.Mesh;
}

function gerarIdUnico(): string {
	return `ctx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export class PalcoP3 {
	readonly canvas: HTMLCanvasElement;
	readonly contextoId: string;

	private renderer: THREE.WebGLRenderer | null = null;
	private cena: THREE.Scene;
	private camera: THREE.PerspectiveCamera;
	private pisoMaterial: THREE.MeshLambertMaterial;
	private linhaPassagem: THREE.Mesh;
	private linhaMaterial: THREE.MeshBasicMaterial;
	private vitrines: Map<string, VitrineCena> = new Map();
	private luzDirecional: THREE.DirectionalLight;

	private raycaster = new THREE.Raycaster();
	private ponteiro = new THREE.Vector2();
	private pointerDownPos = { x: 0, y: 0 };
	private tmpOrigem = new THREE.Vector3();
	private tmpDestino = new THREE.Vector3();
	private tmpPonta = new THREE.Vector3();
	private tmpMeio = new THREE.Vector3();

	private rafId: number | null = null;
	private pausado = false;
	private destruido = false;
	private ultimoTimestampRaf: number | null = null;
	private emNavegacao = false;

	private webglAtivo = false;
	private perdasContexto = 0;
	private restauracoesContexto = 0;
	private momentoPerdaMs: number | null = null;
	private ultimoTempoRestauracaoMs: number | null = null;
	private quadrosRenderizados = 0;
	private piorQuadroMs = 0;
	private piorQuadroNavegacaoMs = 0;
	private quadrosAcima100ms = 0;
	private quadrosNavegacaoAcima100ms = 0;
	private historicoQuadros: QuadroAmostra[] = [];

	private eventosPagehide = 0;
	private eventosPageshow = 0;
	private ultimoPageshowPersisted = false;
	private eventosVisibilidadeOculta = 0;
	private eventosVisibilidadeVisivel = 0;
	private eventosRotacao = 0;
	private orientacaoAnterior: 'paisagem' | 'retrato';

	private obraAtual: string | null = null;
	private obrasVisitadas = new Set<string>();
	private passagemAtiva = false;
	private passagemProgresso = 0;
	private timelineAtual: gsap.core.Timeline | null = null;
	private cancelarPassagemAtual: (() => void) | null = null;
	private tweenFocoVitrine: gsap.core.Tween | null = null;

	private deslocamentoRolagem = 0;
	private intensidadeDemo = 0.5;
	private movimentoReduzido = false;
	private mediaReduzido: MediaQueryList | null = null;

	private estadoCamera = {
		px: 0,
		py: 1.75,
		pz: 5.4,
		tx: 0,
		ty: 1.05,
		tz: -0.8,
	};

	private readonly cameraQuarto = {
		px: 0,
		py: 1.75,
		pz: 5.4,
		tx: 0,
		ty: 1.05,
		tz: -0.8,
	};

	private corPisoAtual = new THREE.Color(COR_PISO_QUARTO);
	private corLinhaAtual = new THREE.Color(COR_LINHA_NEUTRA);
	private linhaEstado = {
		progresso: 0,
		opacidade: 0,
		origemX: 2.2,
		origemY: 0.9,
		origemZ: 1.4,
		destinoX: 0,
		destinoY: 0.03,
		destinoZ: 3.9,
	};

	private aoClicarVitrine?: (obra: ObraInfo) => void;

	constructor(canvas: HTMLCanvasElement, aoClicarVitrine?: (obra: ObraInfo) => void) {
		this.canvas = canvas;
		this.aoClicarVitrine = aoClicarVitrine;
		this.contextoId = gerarIdUnico();
		this.canvas.dataset.p3ContextoId = this.contextoId;

		this.orientacaoAnterior = window.innerWidth >= window.innerHeight ? 'paisagem' : 'retrato';
		if (typeof window.matchMedia === 'function') {
			this.mediaReduzido = window.matchMedia('(prefers-reduced-motion: reduce)');
			this.movimentoReduzido = this.mediaReduzido.matches;
			this.mediaReduzido.addEventListener('change', this.aoMudarMovimentoReduzido);
		}

		this.cena = new THREE.Scene();
		this.cena.background = new THREE.Color(COR_PAREDE_QUARTO);

		const aspecto = Math.max(window.innerWidth, 1) / Math.max(window.innerHeight, 1);
		const fovInicial = aspecto < 1 ? 74 : 60;
		this.camera = new THREE.PerspectiveCamera(fovInicial, aspecto, 0.1, 60);
		this.aplicarCamera();

		// Luzes simples (econômicas para celular)
		const luzCeu = new THREE.HemisphereLight('#f5f7fc', '#e2d8c8', 1.15);
		this.cena.add(luzCeu);

		this.luzDirecional = new THREE.DirectionalLight('#fff6e5', 1.15);
		this.luzDirecional.position.set(5.5, 8.2, 4.8);
		this.luzDirecional.castShadow = true;
		this.luzDirecional.shadow.mapSize.set(512, 512);
		this.luzDirecional.shadow.camera.near = 1;
		this.luzDirecional.shadow.camera.far = 22;
		this.luzDirecional.shadow.camera.left = -6.5;
		this.luzDirecional.shadow.camera.right = 6.5;
		this.luzDirecional.shadow.camera.top = 6.5;
		this.luzDirecional.shadow.camera.bottom = -6.5;
		this.luzDirecional.shadow.bias = -0.001;
		this.cena.add(this.luzDirecional);

		// Quarto: piso + Paredes do fundo (com porta e janela estilizadas)
		this.pisoMaterial = new THREE.MeshLambertMaterial({ color: this.corPisoAtual });
		const pisoGeo = new THREE.PlaneGeometry(11, 11);
		const piso = new THREE.Mesh(pisoGeo, this.pisoMaterial);
		piso.rotation.x = -Math.PI / 2;
		piso.receiveShadow = true;
		this.cena.add(piso);

		this.construirParedesDoFundo();
		this.construirVitrines();

		// Linha da Passagem: fita fina que nasce da aresta do vidro e corre pelo piso
		const linhaGeo = new THREE.BoxGeometry(0.08, 0.025, 1);
		this.linhaMaterial = new THREE.MeshBasicMaterial({
			color: this.corLinhaAtual,
			transparent: true,
			opacity: 0,
		});
		this.linhaPassagem = new THREE.Mesh(linhaGeo, this.linhaMaterial);
		this.linhaPassagem.visible = false;
		this.cena.add(this.linhaPassagem);

		this.inicializarRenderer();
		this.aplicarRotaInicial(window.location.pathname);
		this.registrarOuvintes();
		this.iniciarLoop();
	}

	private construirParedesDoFundo(): void {
		const paredeMat = new THREE.MeshLambertMaterial({ color: '#f3f2ee' });
		const paredeDirMat = new THREE.MeshLambertMaterial({ color: '#e6e4de' });
		const recorteMat = new THREE.MeshBasicMaterial({ color: '#d7d5ce' });
		const frestaMat = new THREE.MeshBasicMaterial({ color: '#cd9016' });

		const paredeFundo = new THREE.Mesh(new THREE.BoxGeometry(11, 5.6, 0.25), paredeMat);
		paredeFundo.position.set(0, 2.8, -5.2);
		paredeFundo.receiveShadow = true;
		this.cena.add(paredeFundo);

		const paredeEsquerda = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5.6, 11), paredeDirMat);
		paredeEsquerda.position.set(-5.2, 2.8, 0);
		paredeEsquerda.receiveShadow = true;
		this.cena.add(paredeEsquerda);

		const paredeDireita = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5.6, 11), paredeMat);
		paredeDireita.position.set(5.2, 2.8, 0);
		paredeDireita.receiveShadow = true;
		this.cena.add(paredeDireita);

		// Porta nas Paredes do fundo
		const porta = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.35, 0.08), recorteMat);
		porta.position.set(-3.1, 1.175, -5.04);
		this.cena.add(porta);

		const fresta = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.35, 0.09), frestaMat);
		fresta.position.set(-2.51, 1.175, -5.03);
		this.cena.add(fresta);

		// Janela nas Paredes do fundo
		const janela = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 0.08), recorteMat);
		janela.position.set(2.1, 2.6, -5.04);
		this.cena.add(janela);
	}

	private construirVitrines(): void {
		const vidroMat = new THREE.MeshBasicMaterial({
			color: '#ffffff',
			transparent: true,
			opacity: 0.16,
			depthWrite: false,
		});
		const arestaMat = new THREE.LineBasicMaterial({
			color: '#76756f',
			transparent: true,
			opacity: 0.72,
		});

		const vidroGeo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
		const arestaGeo = new THREE.EdgesGeometry(vidroGeo);

		const geometriasSimbolo: Record<string, THREE.BufferGeometry> = {
			tracefarm: new THREE.CylinderGeometry(0.22, 0.22, 0.34, 6),
			pde: new THREE.OctahedronGeometry(0.26, 0),
			setac2: new THREE.BoxGeometry(0.36, 0.28, 0.24),
			clipes: new THREE.ConeGeometry(0.24, 0.42, 5),
		};

		for (const obra of OBRAS) {
			const grupo = new THREE.Group();
			grupo.position.set(obra.posicao[0], 0, obra.posicao[2]);

			// Base da Vitrine
			const baseGeo = new THREE.BoxGeometry(0.96, obra.alturaBase, 0.96);
			const baseMat = new THREE.MeshLambertMaterial({ color: obra.corBase });
			const baseMesh = new THREE.Mesh(baseGeo, baseMat);
			baseMesh.position.y = obra.alturaBase / 2;
			baseMesh.castShadow = true;
			baseMesh.receiveShadow = true;
			grupo.add(baseMesh);

			// Vidro sem transmission (leve no celular)
			const vidroMesh = new THREE.Mesh(vidroGeo, vidroMat);
			vidroMesh.position.y = obra.alturaBase + 0.46;
			vidroMesh.userData.obraSlug = obra.slug;
			grupo.add(vidroMesh);

			const arestas = new THREE.LineSegments(arestaGeo, arestaMat);
			arestas.position.copy(vidroMesh.position);
			grupo.add(arestas);

			// Objeto-símbolo simples low-poly
			const simbGeo = geometriasSimbolo[obra.slug] ?? new THREE.IcosahedronGeometry(0.24, 0);
			const simbMat = new THREE.MeshLambertMaterial({
				color: obra.corAcento,
				flatShading: true,
			});
			const simbolo = new THREE.Mesh(simbGeo, simbMat);
			simbolo.position.y = obra.alturaBase + 0.48;
			simbolo.castShadow = true;
			simbolo.userData.obraSlug = obra.slug;
			grupo.add(simbolo);

			this.cena.add(grupo);

			const arestaOrigem = new THREE.Vector3(
				obra.posicao[0],
				obra.alturaBase + 0.04,
				obra.posicao[2] + 0.46
			);
			const focoCamera = new THREE.Vector3(
				obra.posicao[0] * 0.72,
				Math.max(1.42, obra.alturaBase + 0.85),
				obra.posicao[2] + 2.35
			);
			const alvoCamera = new THREE.Vector3(
				obra.posicao[0],
				obra.alturaBase + 0.48,
				obra.posicao[2]
			);

			this.vitrines.set(obra.slug, {
				obra,
				grupo,
				simbolo,
				arestaOrigem,
				focoCamera,
				alvoCamera,
				vidroMesh,
			});
		}
	}

	private inicializarRenderer(): void {
		try {
			const renderer = new THREE.WebGLRenderer({
				canvas: this.canvas,
				antialias: true,
				alpha: false,
				powerPreference: 'high-performance',
			});
			renderer.shadowMap.enabled = true;
			renderer.shadowMap.type = THREE.BasicShadowMap;
			renderer.shadowMap.autoUpdate = false;
			renderer.shadowMap.needsUpdate = true;
			renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
			renderer.setSize(window.innerWidth, window.innerHeight, false);
			this.renderer = renderer;
			this.webglAtivo = true;

			// Pré-compila todos os shaders (inclusive linhaPassagem) atrás da splash
			// para evitar engasgo de compilação D3D11/WebGL na primeira Passagem
			this.linhaPassagem.visible = true;
			this.linhaMaterial.opacity = 0.01;
			renderer.compile(this.cena, this.camera);
			this.renderizarQuadro();
			this.linhaPassagem.visible = false;
			this.linhaMaterial.opacity = 0;
			this.renderizarQuadro();
		} catch {
			this.renderer = null;
			this.webglAtivo = false;
			this.canvas.dataset.p3SemWebgl = '1';
		}
	}

	private registrarOuvintes(): void {
		this.canvas.addEventListener('webglcontextlost', this.aoPerderContexto, false);
		this.canvas.addEventListener('webglcontextrestored', this.aoRestaurarContexto, false);
		this.canvas.addEventListener('pointerdown', this.aoPressionarPonteiro, { passive: true });
		this.canvas.addEventListener('pointerup', this.aoSoltarPonteiro, { passive: true });
		window.addEventListener('resize', this.aoRedimensionar, { passive: true });
		window.addEventListener('orientationchange', this.aoMudarOrientacao, { passive: true });
		window.addEventListener('pagehide', this.aoPagehide);
		window.addEventListener('pageshow', this.aoPageshow);
		document.addEventListener('visibilitychange', this.aoMudarVisibilidade);
	}

	private aoMudarMovimentoReduzido = (evento: MediaQueryListEvent): void => {
		this.movimentoReduzido = evento.matches;
	};

	private aoPerderContexto = (evento: Event): void => {
		evento.preventDefault();
		this.perdasContexto += 1;
		this.momentoPerdaMs = performance.now();
		this.pausarLoop();
	};

	private aoRestaurarContexto = (): void => {
		this.restauracoesContexto += 1;
		if (this.momentoPerdaMs !== null) {
			this.ultimoTempoRestauracaoMs = Math.round(performance.now() - this.momentoPerdaMs);
			this.momentoPerdaMs = null;
		}
		if (this.renderer) {
			this.renderer.shadowMap.needsUpdate = true;
		}
		this.retomarLoop();
		this.renderizarQuadro();
	};

	private aoRedimensionar = (): void => {
		if (!this.renderer) return;
		const largura = Math.max(window.innerWidth, 1);
		const altura = Math.max(window.innerHeight, 1);
		const novaOrientacao = largura >= altura ? 'paisagem' : 'retrato';
		if (novaOrientacao !== this.orientacaoAnterior) {
			this.orientacaoAnterior = novaOrientacao;
			this.eventosRotacao += 1;
		}
		const aspecto = largura / altura;
		this.camera.fov = aspecto < 1 ? 74 : 60;
		this.camera.aspect = aspecto;
		this.camera.updateProjectionMatrix();
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		this.renderer.setSize(largura, altura, false);
		this.renderizarQuadro();
	};

	private aoMudarOrientacao = (): void => {
		this.eventosRotacao += 1;
		this.aoRedimensionar();
	};

	private aoPagehide = (): void => {
		this.eventosPagehide += 1;
		this.pausarLoop();
	};

	private aoPageshow = (evento: PageTransitionEvent): void => {
		this.eventosPageshow += 1;
		this.ultimoPageshowPersisted = evento.persisted;
		this.ultimoTimestampRaf = null;
		this.retomarLoop();
		this.renderizarQuadro();
	};

	private aoMudarVisibilidade = (): void => {
		if (document.hidden) {
			this.eventosVisibilidadeOculta += 1;
			this.pausarLoop();
		} else {
			this.eventosVisibilidadeVisivel += 1;
			this.ultimoTimestampRaf = null;
			this.retomarLoop();
			this.renderizarQuadro();
		}
	};

	private aoPressionarPonteiro = (evento: PointerEvent): void => {
		this.pointerDownPos = { x: evento.clientX, y: evento.clientY };
	};

	private aoSoltarPonteiro = (evento: PointerEvent): void => {
		if (this.obraAtual !== null || this.passagemAtiva || !this.aoClicarVitrine) return;
		const dx = Math.abs(evento.clientX - this.pointerDownPos.x);
		const dy = Math.abs(evento.clientY - this.pointerDownPos.y);
		if (dx > 12 || dy > 12) return;

		const alvo = evento.target as HTMLElement | null;
		if (alvo && alvo !== this.canvas) return;

		const ret = this.canvas.getBoundingClientRect();
		this.ponteiro.x = ((evento.clientX - ret.left) / ret.width) * 2 - 1;
		this.ponteiro.y = -((evento.clientY - ret.top) / ret.height) * 2 + 1;
		this.raycaster.setFromCamera(this.ponteiro, this.camera);

		const alvos: THREE.Object3D[] = [];
		for (const v of this.vitrines.values()) {
			alvos.push(v.vidroMesh, v.simbolo);
		}
		const acertos = this.raycaster.intersectObjects(alvos, false);
		const slug = acertos[0]?.object?.userData?.obraSlug as string | undefined;
		if (!slug) return;
		const vitrine = this.vitrines.get(slug);
		if (vitrine) {
			this.aoClicarVitrine(vitrine.obra);
		}
	};

	private iniciarLoop(): void {
		if (this.rafId !== null || this.pausado || this.destruido) return;
		this.ultimoTimestampRaf = null;
		this.rafId = window.requestAnimationFrame(this.passoLoop);
	}

	private pausarLoop(): void {
		this.pausado = true;
		if (this.rafId !== null) {
			window.cancelAnimationFrame(this.rafId);
			this.rafId = null;
		}
		this.ultimoTimestampRaf = null;
	}

	private retomarLoop(): void {
		if (this.destruido) return;
		this.pausado = false;
		this.iniciarLoop();
	}

	private passoLoop = (agora: number): void => {
		if (this.pausado || this.destruido) return;

		if (this.ultimoTimestampRaf !== null) {
			const delta = agora - this.ultimoTimestampRaf;
			if (delta > this.piorQuadroMs) this.piorQuadroMs = delta;
			if (delta > 100) this.quadrosAcima100ms += 1;
			if (this.emNavegacao) {
				if (delta > this.piorQuadroNavegacaoMs) this.piorQuadroNavegacaoMs = delta;
				if (delta > 100) this.quadrosNavegacaoAcima100ms += 1;
			}
			this.historicoQuadros.push({
				emMs: Math.round(agora),
				deltaMs: Number(delta.toFixed(2)),
				emNavegacao: this.emNavegacao,
			});
			if (this.historicoQuadros.length > 160) {
				this.historicoQuadros.shift();
			}
		}
		this.ultimoTimestampRaf = agora;

		// Movimento discreto dos Objetos-símbolo (parado com movimento reduzido)
		if (!this.movimentoReduzido) {
			const tempo = agora * 0.001;
			for (const [slug, vitrine] of this.vitrines) {
				const fator = this.obraAtual === slug ? 0.9 + this.intensidadeDemo * 1.4 : 0.35;
				vitrine.simbolo.rotation.y = tempo * fator;
				vitrine.simbolo.position.y =
					vitrine.obra.alturaBase + 0.48 + Math.sin(tempo * 1.6 + vitrine.obra.posicao[0]) * 0.04;
			}
		}

		this.aplicarCamera();
		this.atualizarLinha();
		this.renderizarQuadro();
		this.rafId = window.requestAnimationFrame(this.passoLoop);
	};

	private aplicarCamera(): void {
		const yRolagem = this.obraAtual ? -this.deslocamentoRolagem * 0.35 : 0;
		this.camera.position.set(this.estadoCamera.px, this.estadoCamera.py + yRolagem, this.estadoCamera.pz);
		this.camera.lookAt(this.estadoCamera.tx, this.estadoCamera.ty + yRolagem * 0.5, this.estadoCamera.tz);
	}

	private atualizarLinha(): void {
		const p = Math.max(0, Math.min(1, this.linhaEstado.progresso));
		if (p <= 0.005 || this.linhaEstado.opacidade <= 0.01) {
			this.linhaPassagem.visible = false;
			return;
		}
		this.linhaPassagem.visible = true;
		this.linhaMaterial.color.copy(this.corLinhaAtual);
		this.linhaMaterial.opacity = this.linhaEstado.opacidade;

		this.tmpOrigem.set(this.linhaEstado.origemX, 0.03, this.linhaEstado.origemZ);
		this.tmpDestino.set(this.linhaEstado.destinoX, 0.03, this.linhaEstado.destinoZ);
		this.tmpPonta.copy(this.tmpOrigem).lerp(this.tmpDestino, p);
		this.tmpMeio.copy(this.tmpOrigem).lerp(this.tmpPonta, 0.5);
		const comprimento = Math.max(0.05, this.tmpOrigem.distanceTo(this.tmpPonta));

		this.linhaPassagem.position.copy(this.tmpMeio);
		this.linhaPassagem.scale.set(1, 1, comprimento);
		this.linhaPassagem.lookAt(this.tmpPonta);
	}

	private renderizarQuadro(): void {
		if (!this.renderer || !this.webglAtivo) return;
		this.renderer.render(this.cena, this.camera);
		this.quadrosRenderizados += 1;
	}

	aplicarRotaInicial(pathname: string): void {
		const obra = obterObraPorCaminho(pathname);
		if (obra) {
			const vitrine = this.vitrines.get(obra.slug);
			this.obraAtual = obra.slug;
			this.obrasVisitadas.add(obra.slug);
			this.corPisoAtual.set(obra.corPiso);
			this.pisoMaterial.color.copy(this.corPisoAtual);
			if (vitrine) {
				this.estadoCamera.px = vitrine.focoCamera.x;
				this.estadoCamera.py = vitrine.focoCamera.y;
				this.estadoCamera.pz = vitrine.focoCamera.z;
				this.estadoCamera.tx = vitrine.alvoCamera.x;
				this.estadoCamera.ty = vitrine.alvoCamera.y;
				this.estadoCamera.tz = vitrine.alvoCamera.z;
			}
			this.linhaEstado.progresso = 0;
			this.linhaEstado.opacidade = 0;
		} else {
			this.obraAtual = null;
			this.corPisoAtual.set(COR_PISO_QUARTO);
			this.pisoMaterial.color.copy(this.corPisoAtual);
			Object.assign(this.estadoCamera, this.cameraQuarto);
			this.linhaEstado.progresso = 0;
			this.linhaEstado.opacidade = 0;
		}
		this.aplicarCamera();
		this.atualizarLinha();
		this.renderizarQuadro();
	}

	marcarNavegacao(ativa: boolean): void {
		this.emNavegacao = ativa;
	}

	focarVitrineNoQuarto(slug: string): void {
		if (this.obraAtual !== null || this.passagemAtiva) return;
		const vitrine = this.vitrines.get(slug);
		if (!vitrine) return;
		this.tweenFocoVitrine?.kill();
		const duracao = this.movimentoReduzido ? 0.01 : 0.45;
		this.tweenFocoVitrine = gsap.to(this.estadoCamera, {
			tx: vitrine.alvoCamera.x * 0.65,
			ty: vitrine.alvoCamera.y,
			tz: vitrine.alvoCamera.z * 0.65,
			duration: duracao,
			ease: 'power2.out',
		});
	}

	definirRolagemExposicao(progresso: number): void {
		this.deslocamentoRolagem = Math.max(0, Math.min(1, progresso));
	}

	definirIntensidadeDemo(valor: number): void {
		this.intensidadeDemo = Math.max(0, Math.min(1, valor));
	}

	iniciarPassagem(destinoPathname: string, opcoes: OpcoesPassagem = {}): ControlePassagem {
		if (this.cancelarPassagemAtual) {
			this.cancelarPassagemAtual();
		}
		this.tweenFocoVitrine?.kill();

		const obraDestino = obterObraPorCaminho(destinoPathname);
		const obraOrigem = this.obraAtual ? this.vitrines.get(this.obraAtual) : undefined;
		const vitrineDestino = obraDestino ? this.vitrines.get(obraDestino.slug) : undefined;

		let duracao = 0.65;
		if (opcoes.duracaoForcada !== undefined) {
			duracao = opcoes.duracaoForcada;
		} else if (this.movimentoReduzido || opcoes.transicaoSistema) {
			duracao = 0.16;
		} else if (obraDestino) {
			const repetida = this.obrasVisitadas.has(obraDestino.slug) || opcoes.rapida === true;
			duracao = repetida ? 1.0 : 1.8;
		} else {
			duracao = 0.65;
		}

		if (obraDestino) {
			this.obrasVisitadas.add(obraDestino.slug);
		}
		this.obraAtual = obraDestino ? obraDestino.slug : null;
		this.deslocamentoRolagem = 0;
		this.passagemAtiva = true;
		this.passagemProgresso = 0;

		const corAlvoPiso = new THREE.Color(obraDestino ? obraDestino.corPiso : COR_PISO_QUARTO);
		const corOrigemPiso = this.corPisoAtual.clone();

		const camAlvo = vitrineDestino
			? {
					px: vitrineDestino.focoCamera.x,
					py: vitrineDestino.focoCamera.y,
					pz: vitrineDestino.focoCamera.z,
					tx: vitrineDestino.alvoCamera.x,
					ty: vitrineDestino.alvoCamera.y,
					tz: vitrineDestino.alvoCamera.z,
				}
			: { ...this.cameraQuarto };

		const vitrineLinha = vitrineDestino ?? obraOrigem;
		if (vitrineLinha) {
			this.linhaEstado.origemX = vitrineLinha.arestaOrigem.x;
			this.linhaEstado.origemY = vitrineLinha.arestaOrigem.y;
			this.linhaEstado.origemZ = vitrineLinha.arestaOrigem.z;
			this.linhaEstado.destinoX = vitrineLinha.arestaOrigem.x * 0.25;
			this.linhaEstado.destinoZ = vitrineLinha.arestaOrigem.z + 2.4;
			this.corLinhaAtual.set(vitrineLinha.obra.corLinha);
		}

		let resolverTroca!: () => void;
		let resolverFim!: () => void;
		let trocaResolvida = false;
		let fimResolvido = false;

		const promessaTroca = new Promise<void>((res) => {
			resolverTroca = res;
		});
		const promessaFim = new Promise<void>((res) => {
			resolverFim = res;
		});

		const concluirTroca = (): void => {
			if (trocaResolvida) return;
			trocaResolvida = true;
			resolverTroca();
		};
		const concluirFim = (): void => {
			if (fimResolvido) return;
			fimResolvido = true;
			this.passagemAtiva = false;
			this.passagemProgresso = 1;
			resolverFim();
		};

		const misturaCor = { t: 0 };
		const tl = gsap.timeline({
			onUpdate: () => {
				this.passagemProgresso = tl.progress();
				this.corPisoAtual.copy(corOrigemPiso).lerp(corAlvoPiso, misturaCor.t);
				this.pisoMaterial.color.copy(this.corPisoAtual);
			},
			onComplete: () => {
				this.corPisoAtual.copy(corAlvoPiso);
				this.pisoMaterial.color.copy(this.corPisoAtual);
				this.linhaEstado.opacidade = 0;
				this.linhaEstado.progresso = 0;
				this.timelineAtual = null;
				this.cancelarPassagemAtual = null;
				concluirTroca();
				concluirFim();
			},
		});

		if (this.movimentoReduzido || opcoes.transicaoSistema) {
			// Sem trajeto longo: esmaecimento rápido de cor e câmera direta
			this.linhaEstado.progresso = 0;
			this.linhaEstado.opacidade = 0;
			tl.to(misturaCor, { t: 1, duration: duracao, ease: 'power1.out' }, 0);
			tl.to(this.estadoCamera, { ...camAlvo, duration: duracao, ease: 'power1.out' }, 0);
			tl.call(concluirTroca, undefined, duracao * 0.45);
		} else if (obraDestino && vitrineDestino) {
			// Passagem de entrada: 3 tempos (reação do símbolo -> linha da aresta -> piso muda)
			this.linhaEstado.progresso = 0;
			this.linhaEstado.opacidade = 0.95;
			tl.to(
				vitrineDestino.simbolo.scale,
				{ x: 1.24, y: 1.24, z: 1.24, duration: duracao * 0.22, yoyo: true, repeat: 1, ease: 'power2.out' },
				0
			);
			tl.to(
				this.linhaEstado,
				{ progresso: 1, duration: duracao * 0.55, ease: 'power2.inOut' },
				duracao * 0.12
			);
			tl.to(misturaCor, { t: 1, duration: duracao * 0.62, ease: 'power2.inOut' }, duracao * 0.28);
			tl.to(this.estadoCamera, { ...camAlvo, duration: duracao * 0.88, ease: 'power3.inOut' }, 0.05);
			tl.to(this.linhaEstado, { opacidade: 0, duration: duracao * 0.22, ease: 'power1.out' }, duracao * 0.78);
			tl.call(concluirTroca, undefined, duracao * 0.48);
		} else {
			// Passagem inversa curta na volta ao Quarto
			this.linhaEstado.progresso = obraOrigem ? 0.85 : 0;
			this.linhaEstado.opacidade = obraOrigem ? 0.85 : 0;
			tl.to(
				this.linhaEstado,
				{ progresso: 0, opacidade: 0, duration: duracao * 0.65, ease: 'power2.in' },
				0
			);
			tl.to(misturaCor, { t: 1, duration: duracao * 0.8, ease: 'power2.out' }, duracao * 0.1);
			tl.to(this.estadoCamera, { ...camAlvo, duration: duracao * 0.92, ease: 'power2.inOut' }, 0);
			tl.call(concluirTroca, undefined, duracao * 0.42);
		}

		this.timelineAtual = tl;

		const cancelar = (): void => {
			if (this.timelineAtual === tl) {
				this.timelineAtual = null;
			}
			tl.kill();
			this.passagemAtiva = false;
			concluirTroca();
			concluirFim();
		};
		this.cancelarPassagemAtual = cancelar;

		return { promessaTroca, promessaFim, cancelar };
	}

	/**
	 * Captura determinística da Passagem em progresso normalizado t ∈ [0, 1]
	 * para a folha de contato do gate.
	 */
	posicionarPassagemDeterministica(slug: string, t: number): boolean {
		const vitrine = this.vitrines.get(slug);
		if (!vitrine) return false;
		const clamped = Math.max(0, Math.min(1, t));
		this.timelineAtual?.kill();
		this.timelineAtual = null;
		this.passagemAtiva = clamped > 0 && clamped < 1;
		this.passagemProgresso = clamped;

		const corOrigem = new THREE.Color(COR_PISO_QUARTO);
		const corDestino = new THREE.Color(vitrine.obra.corPiso);
		const corT = Math.max(0, Math.min(1, (clamped - 0.22) / 0.68));
		this.corPisoAtual.copy(corOrigem).lerp(corDestino, corT);
		this.pisoMaterial.color.copy(this.corPisoAtual);

		const camT = Math.max(0, Math.min(1, clamped));
		const suave = camT * camT * (3 - 2 * camT);
		this.estadoCamera.px = THREE.MathUtils.lerp(this.cameraQuarto.px, vitrine.focoCamera.x, suave);
		this.estadoCamera.py = THREE.MathUtils.lerp(this.cameraQuarto.py, vitrine.focoCamera.y, suave);
		this.estadoCamera.pz = THREE.MathUtils.lerp(this.cameraQuarto.pz, vitrine.focoCamera.z, suave);
		this.estadoCamera.tx = THREE.MathUtils.lerp(this.cameraQuarto.tx, vitrine.alvoCamera.x, suave);
		this.estadoCamera.ty = THREE.MathUtils.lerp(this.cameraQuarto.ty, vitrine.alvoCamera.y, suave);
		this.estadoCamera.tz = THREE.MathUtils.lerp(this.cameraQuarto.tz, vitrine.alvoCamera.z, suave);

		this.linhaEstado.origemX = vitrine.arestaOrigem.x;
		this.linhaEstado.origemY = vitrine.arestaOrigem.y;
		this.linhaEstado.origemZ = vitrine.arestaOrigem.z;
		this.linhaEstado.destinoX = vitrine.arestaOrigem.x * 0.25;
		this.linhaEstado.destinoZ = vitrine.arestaOrigem.z + 2.4;
		this.corLinhaAtual.set(vitrine.obra.corLinha);
		this.linhaEstado.progresso = Math.max(0, Math.min(1, (clamped - 0.08) / 0.58));
		this.linhaEstado.opacidade = clamped > 0.04 && clamped < 0.94 ? 0.96 : 0;

		const pulso = clamped < 0.35 ? 1 + Math.sin((clamped / 0.35) * Math.PI) * 0.24 : 1;
		vitrine.simbolo.scale.setScalar(pulso);

		this.aplicarCamera();
		this.atualizarLinha();
		this.renderizarQuadro();
		return true;
	}

	/**
	 * Força perda e restauração de contexto WebGL (via extensão WEBGL_lose_context)
	 * para validar recuperação automática no gate.
	 */
	forcarPerdaContexto(tempoRestauracaoMs = 250): boolean {
		if (!this.renderer) return false;
		const gl = this.renderer.getContext();
		const ext = gl.getExtension('WEBGL_lose_context');
		if (!ext) return false;
		ext.loseContext();
		window.setTimeout(() => {
			ext.restoreContext();
		}, tempoRestauracaoMs);
		return true;
	}

	zerarMetricasQuadros(): void {
		this.piorQuadroMs = 0;
		this.piorQuadroNavegacaoMs = 0;
		this.quadrosAcima100ms = 0;
		this.quadrosNavegacaoAcima100ms = 0;
		this.historicoQuadros = [];
	}

	obterTelemetria(): TelemetriaPalco {
		const info = this.renderer?.info;
		return {
			contextoId: this.contextoId,
			webglAtivo: this.webglAtivo,
			canvasConectado: this.canvas.isConnected,
			perdasContexto: this.perdasContexto,
			restauracoesContexto: this.restauracoesContexto,
			ultimoTempoRestauracaoMs: this.ultimoTempoRestauracaoMs,
			quadrosRenderizados: this.quadrosRenderizados,
			piorQuadroMs: Number(this.piorQuadroMs.toFixed(2)),
			piorQuadroNavegacaoMs: Number(this.piorQuadroNavegacaoMs.toFixed(2)),
			quadrosAcima100ms: this.quadrosAcima100ms,
			quadrosNavegacaoAcima100ms: this.quadrosNavegacaoAcima100ms,
			eventosPagehide: this.eventosPagehide,
			eventosPageshow: this.eventosPageshow,
			ultimoPageshowPersisted: this.ultimoPageshowPersisted,
			eventosVisibilidadeOculta: this.eventosVisibilidadeOculta,
			eventosVisibilidadeVisivel: this.eventosVisibilidadeVisivel,
			eventosRotacao: this.eventosRotacao,
			larguraCanvas: this.canvas.width,
			alturaCanvas: this.canvas.height,
			dprAtual: this.renderer ? this.renderer.getPixelRatio() : 1,
			obraAtual: this.obraAtual,
			passagemAtiva: this.passagemAtiva,
			passagemProgresso: Number(this.passagemProgresso.toFixed(3)),
			movimentoReduzido: this.movimentoReduzido,
			rendererInfo: {
				chamadas: info?.render.calls ?? 0,
				triangulos: info?.render.triangles ?? 0,
				geometrias: info?.memory.geometries ?? 0,
				texturas: info?.memory.textures ?? 0,
				programas: info?.programs?.length ?? 0,
			},
		};
	}

	obterHistoricoQuadros(): QuadroAmostra[] {
		return [...this.historicoQuadros];
	}
}
