import * as THREE from 'three';
import type { EstadoLuz } from '../luz';
import type { UniformesLuzQuarto } from '../materiais';
import {
	clonarMaterialVitrineParaDissolve,
	criarMaterialSuperficieVitrine,
	type ConfigLuzPropriaVitrine,
	type UniformesMaterialVitrine,
} from './luz';
import {
	MEDIDAS_FAMILIA_VITRINE,
	U_POR_METRO,
	Y_PISO_MUNDO,
	type EspecificacaoObra,
} from './medidas';
import { REGISTRO_MINI_MUNDOS, type InstanciaMiniMundo } from './mini-mundos';
import {
	caixaTransformada,
	criarCaixaBasePlana,
	criarCaixaChanfrada,
	fundirPartes,
} from './mini-mundos/geometria-comum';

export interface CaixaObb2D {
	cx: number;
	cz: number;
	meiaLargura: number;
	meiaProfundidade: number;
	cosR: number;
	sinR: number;
}

export interface MateriaisCompartilhadosVitrines {
	readonly barras: THREE.ShaderMaterial;
	readonly vidro: THREE.ShaderMaterial;
}

export interface InstanciaVitrine {
	readonly spec: EspecificacaoObra;
	readonly grupo: THREE.Group;
	readonly grupoCorpo: THREE.Group;
	readonly malhasOpacas: readonly THREE.Mesh[];
	readonly materiaisSuperficie: readonly THREE.MeshLambertMaterial[];
	readonly texturaPlaqueta: THREE.CanvasTexture;
	readonly miniMundo: InstanciaMiniMundo;
	readonly uniformesLuz: readonly UniformesLuzQuarto[];
	readonly uniformesVitrine: readonly UniformesMaterialVitrine[];
	readonly alturaPedestalM: number;
	readonly alturaBaseTotalM: number;
	readonly alturaCorpoSemPassaporteM: number;
	readonly alturaTotalM: number;
	readonly larguraBaseM: number;
	readonly profundidadeBaseM: number;
	visivel: boolean;
	uMetros: number;
	vMetros: number;
	rotY: number;
	centroMundo: THREE.Vector3;
	normalFrente: THREE.Vector3;
	obbMundo: CaixaObb2D;
	atualizarPoseMundo: (opts: {
		xMundo: number;
		zMundo: number;
		rotY: number;
		elevacaoBaseM?: number;
		elevacaoTopoM?: number;
		topoVisivel?: boolean;
		deslocYPassaporteM?: number;
		escalaPassaporte?: number;
		passaporteVisivel?: boolean;
		passaporteProjSombra?: boolean;
	}) => void;
	aplicarFatorSombraContato: (fator: number) => void;
	aplicarLuzPropria: (cor: THREE.Color, intensidade: number) => void;
	definirSombraContato: (ativa: boolean) => void;
	obterEstadoContato: () => {
		elevacaoBaseM: number;
		elevacaoTopoM: number;
		topoVisivel: boolean;
		alturaPassaporteAcimaVidroM: number;
		passaporteVisivel: boolean;
		alturaOpacaAcimaPisoM: number;
		fatorSombraContato: number;
		sombraContatoVisivel: boolean;
	};
	obterEstadoPassaporte: () => {
		visivel: boolean;
		castShadow: boolean;
		escala: number;
		deslocYMetros: number;
		yPivoMetros: number;
		yMinMetros: number;
		yTopoVidroMetros: number;
		folgaSobreVidroMetros: number;
	} | null;
	obterCantosTotalMundo: () => THREE.Vector3[];
	iniciarTrocaMiniMundoDetalhado: (geomCorpo: THREE.BufferGeometry) => {
		aplicarProgresso: (p: number) => void;
		concluir: (evitarDisposeGl?: boolean) => void;
		cancelar: (evitarDisposeGl?: boolean) => void;
	} | null;
	destruir: () => void;
}

/**
 * Gera a textura da plaqueta em alta resolução (1024×256, mipmaps + anisotropia 8×),
 * preservando a grafia oficial da Obra ("TraceFarm", "SETAC² 2026", "PDE Solver Studio", "Clipes")
 * com tipografia ~20% maior e nítida em dpr 3, ao custo de 2 triângulos e 1 chamada por Vitrine.
 */
function criarTexturaPlaqueta(nomeObra: string): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 1024;
	canvas.height = 256;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		ctx.fillStyle = '#F7F6F1';
		ctx.fillRect(0, 0, canvas.width, canvas.height);

		ctx.strokeStyle = 'rgba(26, 26, 23, 0.34)';
		ctx.lineWidth = 8;
		ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

		const texto = nomeObra;
		let tamanhoFonte = 114;
		ctx.font = `700 ${tamanhoFonte}px "Segoe UI", "Inter", system-ui, -apple-system, sans-serif`;
		while (ctx.measureText(texto).width > canvas.width - 72 && tamanhoFonte > 60) {
			tamanhoFonte -= 4;
			ctx.font = `700 ${tamanhoFonte}px "Segoe UI", "Inter", system-ui, -apple-system, sans-serif`;
		}

		ctx.fillStyle = '#181816';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText(texto, canvas.width * 0.5, canvas.height * 0.52);
	}

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.minFilter = THREE.LinearMipmapLinearFilter;
	tex.magFilter = THREE.LinearFilter;
	tex.generateMipmaps = true;
	tex.anisotropy = 8;
	tex.needsUpdate = true;
	return tex;
}

/**
 * Cria as 12 arestas do vidro como barras finas geométricas sólidas (sem `Line*`),
 * fundidas em uma única malha (1 chamada de desenho).
 */
function criarGeometriaBarrasVidro(
	w: number,
	h: number,
	d: number,
	yBase: number,
): THREE.BufferGeometry {
	const e = MEDIDAS_FAMILIA_VITRINE.espessuraBarraVidroM;
	const corBarra = '#72757B';
	const partes: THREE.BufferGeometry[] = [];
	const hw = w * 0.5;
	const hd = d * 0.5;
	const y0 = yBase + e * 0.5;
	const y1 = yBase + h - e * 0.5;
	const ym = yBase + h * 0.5;

	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			partes.push(
				caixaTransformada(e, h, e, corBarra, {
					x: sx * (hw - e * 0.5),
					y: ym,
					z: sz * (hd - e * 0.5),
				}),
			);
		}
	}
	for (const y of [y0, y1]) {
		for (const sz of [-1, 1]) {
			partes.push(
				caixaTransformada(w - 2 * e, e, e, corBarra, {
					x: 0,
					y,
					z: sz * (hd - e * 0.5),
				}),
			);
		}
		for (const sx of [-1, 1]) {
			partes.push(
				caixaTransformada(e, e, d - 2 * e, corBarra, {
					x: sx * (hw - e * 0.5),
					y,
					z: 0,
				}),
			);
		}
	}

	return fundirPartes(partes);
}

/**
 * Cria a casca de vidro de 5 faces em 1 única chamada de desenho com ordem fixa garantida pela
 * especificação WebGL: primeiros 10 triângulos têm winding invertido (faces internas de fundo,
 * fatorAlpha = 0,34) e os 10 seguintes têm winding externo (faces frontais, fatorAlpha = 1,0),
 * ambos com `FrontSide` e `depthWrite: false`.
 */
function criarGeometriaRedomaVidro5Faces(
	w: number,
	h: number,
	d: number,
	yBase: number,
): THREE.BufferGeometry {
	const folga = 0.004;
	const hw = (w - folga) * 0.5;
	const hd = (d - folga) * 0.5;
	const y0 = yBase + 0.002;
	const y1 = yBase + h - 0.002;

	const positions: number[] = [];
	const normals: number[] = [];
	const lados: number[] = [];

	const faces: Array<{
		a: [number, number, number];
		b: [number, number, number];
		c: [number, number, number];
		d3: [number, number, number];
		n: [number, number, number];
	}> = [
		{ a: [-hw, y0, hd], b: [hw, y0, hd], c: [hw, y1, hd], d3: [-hw, y1, hd], n: [0, 0, 1] },
		{ a: [hw, y0, -hd], b: [-hw, y0, -hd], c: [-hw, y1, -hd], d3: [hw, y1, -hd], n: [0, 0, -1] },
		{ a: [hw, y0, hd], b: [hw, y0, -hd], c: [hw, y1, -hd], d3: [hw, y1, hd], n: [1, 0, 0] },
		{ a: [-hw, y0, -hd], b: [-hw, y0, hd], c: [-hw, y1, hd], d3: [-hw, y1, -hd], n: [-1, 0, 0] },
		{ a: [-hw, y1, hd], b: [hw, y1, hd], c: [hw, y1, -hd], d3: [-hw, y1, -hd], n: [0, 1, 0] },
	];

	for (const f of faces) {
		positions.push(...f.a, ...f.c, ...f.b, ...f.a, ...f.d3, ...f.c);
		for (let i = 0; i < 6; i++) {
			normals.push(-f.n[0], -f.n[1], -f.n[2]);
			lados.push(0.34);
		}
	}
	for (const f of faces) {
		positions.push(...f.a, ...f.b, ...f.c, ...f.a, ...f.c, ...f.d3);
		for (let i = 0; i < 6; i++) {
			normals.push(...f.n);
			lados.push(1.0);
		}
	}

	const geom = new THREE.BufferGeometry();
	geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
	geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
	geom.setAttribute('aLado', new THREE.Float32BufferAttribute(lados, 1));
	return geom;
}

export function criarMaterialVidroCompartilhado(opts: {
	direcaoSol: THREE.Vector3;
}): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		depthTest: true,
		side: THREE.FrontSide,
		uniforms: {
			uDirLuz: { value: opts.direcaoSol.clone().normalize() },
			uYPisoMundo: { value: Y_PISO_MUNDO },
		},
		vertexShader: /* glsl */ `
			attribute float aLado;
			varying vec3 vWorldPos;
			varying vec3 vWorldNormal;
			varying float vLado;
			void main() {
				vLado = aLado;
				vec4 wp = modelMatrix * vec4( position, 1.0 );
				vWorldPos = wp.xyz;
				vWorldNormal = normalize( mat3( modelMatrix ) * normal );
				gl_Position = projectionMatrix * viewMatrix * wp;
			}
		`,
		fragmentShader: /* glsl */ `
			uniform vec3 uDirLuz;
			uniform float uYPisoMundo;
			varying vec3 vWorldPos;
			varying vec3 vWorldNormal;
			varying float vLado;
			void main() {
				if ( vWorldPos.y < uYPisoMundo - 0.0004 ) discard;
				vec3 N = normalize( vWorldNormal );
				vec3 V = normalize( cameraPosition - vWorldPos );
				float ndotv = abs( dot( N, V ) );
				float fresnel = pow( clamp( 1.0 - ndotv, 0.0, 1.0 ), 2.3 );

				vec3 L = normalize( uDirLuz );
				vec3 H = normalize( L + V );
				float spec = pow( max( dot( N, H ), 0.0 ), 36.0 ) * 0.42;
				float ehTopo = smoothstep( 0.65, 0.95, abs( vWorldNormal.y ) );

				vec3 R = reflect( -V, N );
				float brilhoTopo = smoothstep( 0.35, 0.85, R.y ) * ( 0.045 + 0.075 * fresnel );

				vec3 corVidro = vec3( 0.86, 0.91, 0.935 );
				vec3 corBrilho = vec3( 0.99, 0.99, 0.975 );
				vec3 cor = mix( corVidro, corBrilho, clamp( spec + fresnel * 0.4 + brilhoTopo * 2.4 + ehTopo * 0.16, 0.0, 1.0 ) );

				float alphaBase = 0.032 + 0.165 * fresnel + 0.22 * spec + brilhoTopo + 0.032 * ehTopo;
				float alpha = clamp( alphaBase * vLado, 0.0, 0.40 );
				gl_FragColor = vec4( cor, alpha );
			}
		`,
	});
}

function criarMaterialSombraContato(wPed: number, dPed: number, margem: number): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		depthTest: true,
		polygonOffset: true,
		polygonOffsetFactor: -1.0,
		polygonOffsetUnits: -1.0,
		uniforms: {
			uMeiaCaixa: { value: new THREE.Vector2(wPed * 0.5, dPed * 0.5) },
			uPlano: { value: new THREE.Vector2((wPed + 2 * margem) * 0.5, (dPed + 2 * margem) * 0.5) },
			uMargem: { value: margem },
			uFatorContato: { value: 1.0 },
			uIntensidade: { value: 1.0 },
		},
		vertexShader: /* glsl */ `
			varying vec2 vUv;
			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}
		`,
		fragmentShader: /* glsl */ `
			uniform vec2 uMeiaCaixa;
			uniform vec2 uPlano;
			uniform float uMargem;
			uniform float uFatorContato;
			uniform float uIntensidade;
			varying vec2 vUv;
			void main() {
				vec2 p = ( vUv * 2.0 - 1.0 ) * uPlano;
				vec2 q = abs( p ) - uMeiaCaixa;
				float dist = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 );

				float fora = max( dist, 0.0 );
				float queda = exp( -fora * 34.0 ) * ( 1.0 - smoothstep( uMargem * 0.32, uMargem * 0.96, fora ) );
				float sobBase = 1.0 - smoothstep( -0.02, 0.008, dist );
				float alpha = clamp( max( queda * 0.34, sobBase * 0.30 ) * uFatorContato * uIntensidade, 0.0, 0.42 );
				if ( alpha < 0.002 ) discard;

				gl_FragColor = vec4( vec3( 0.22, 0.25, 0.30 ), alpha );
			}
		`,
	});
}

export function criarVitrine(opts: {
	spec: EspecificacaoObra;
	alturaPedestalM: number;
	estadoLuz: EstadoLuz;
	luzPropria: ConfigLuzPropriaVitrine;
	compartilhados: MateriaisCompartilhadosVitrines;
}): InstanciaVitrine {
	const { spec, alturaPedestalM, estadoLuz, luzPropria, compartilhados } = opts;
	const descartaveisGeom: THREE.BufferGeometry[] = [];
	const descartaveisMat: THREE.Material[] = [];
	const descartaveisTex: THREE.Texture[] = [];
	const materiaisSuperficie: THREE.MeshLambertMaterial[] = [];

	const wBase = spec.larguraVidroM + MEDIDAS_FAMILIA_VITRINE.folgaBaseSobreVidroM;
	const dBase = spec.profundidadeVidroM + MEDIDAS_FAMILIA_VITRINE.folgaBaseSobreVidroM;
	const wPed = wBase - MEDIDAS_FAMILIA_VITRINE.recuoPedestalM;
	const dPed = dBase - MEDIDAS_FAMILIA_VITRINE.recuoPedestalM;
	const hBaseBranca = spec.alturaBaseBrancaM;
	const alturaBaseTotalM = alturaPedestalM + hBaseBranca;
	const alturaCorpoSemPassaporteM = alturaBaseTotalM + spec.alturaVidroM;

	const dimensoesVitrineM = {
		larguraVidroM: spec.larguraVidroM,
		alturaVidroM: spec.alturaVidroM,
		profundidadeVidroM: spec.profundidadeVidroM,
	};

	const registrarMatSuperficie = (m: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial => {
		descartaveisMat.push(m);
		materiaisSuperficie.push(m);
		return m;
	};

	// Instância das barras criada antes de matCorpo para preservar a mesma ordem de desenho
	// opaco da 49927cd (barras antes da base na costura coplanar do topo da base branca).
	const matBarrasInst = compartilhados.barras.clone();
	matBarrasInst.uniforms.uCorBase = compartilhados.barras.uniforms.uCorBase;
	matBarrasInst.uniforms.uDirLuz = compartilhados.barras.uniforms.uDirLuz;
	matBarrasInst.uniforms.uCorSol = compartilhados.barras.uniforms.uCorSol;
	matBarrasInst.uniforms.uCorCeu = compartilhados.barras.uniforms.uCorCeu;
	matBarrasInst.uniforms.uYPisoMundo = { value: Y_PISO_MUNDO };
	descartaveisMat.push(matBarrasInst);

	const matCorpo = registrarMatSuperficie(
		criarMaterialSuperficieVitrine({
			estadoLuz,
			vertexColors: true,
			pesoLuzVitrine: 1.0,
			dimensoesVitrineM,
			luzPropria,
		}),
	);

	// Mesmo programa compilado que matCorpo (customProgramCacheKey idêntico), porém recorta
	// no topo da base branca durante a subida para nenhuma peça furar o piso antes da base.
	const matMiniMundo = registrarMatSuperficie(
		criarMaterialSuperficieVitrine({
			estadoLuz,
			vertexColors: true,
			pesoLuzVitrine: 1.0,
			recortarNoTopoBase: true,
			dimensoesVitrineM,
			luzPropria,
		}),
	);
	const uniformesMiniMundo = matMiniMundo.userData.uniformesVitrine as UniformesMaterialVitrine;

	const texPlaqueta = criarTexturaPlaqueta(spec.nome);
	descartaveisTex.push(texPlaqueta);
	const matPlaqueta = registrarMatSuperficie(
		criarMaterialSuperficieVitrine({
			estadoLuz,
			albedoHex: '#ffffff',
			texturaPlaqueta: texPlaqueta,
			pesoLuzVitrine: 0.78,
			dimensoesVitrineM,
			luzPropria,
		}),
	);

	const grupo = new THREE.Group();
	grupo.name = `vitrine-${spec.id}`;
	grupo.scale.setScalar(U_POR_METRO);

	// 1. Sombra de contato no piso (permanece em y = 0 do grupo = piso do Quarto)
	const margemSombra = MEDIDAS_FAMILIA_VITRINE.margemSombraContatoM;
	const geomSombra = new THREE.PlaneGeometry(wPed + 2 * margemSombra, dPed + 2 * margemSombra);
	geomSombra.rotateX(-Math.PI / 2);
	descartaveisGeom.push(geomSombra);
	const matSombraContato = criarMaterialSombraContato(wPed, dPed, margemSombra);
	descartaveisMat.push(matSombraContato);
	const meshSombraContato = new THREE.Mesh(geomSombra, matSombraContato);
	meshSombraContato.name = `vitrine-${spec.id}-sombra-contato`;
	meshSombraContato.position.set(0, 0.0025, 0);
	meshSombraContato.renderOrder = 1;
	meshSombraContato.castShadow = false;
	meshSombraContato.receiveShadow = false;
	grupo.add(meshSombraContato);

	// 2. Corpo da Vitrine (pedestal + base + plaqueta + Mini-mundo interno + vidro)
	const grupoCorpo = new THREE.Group();
	grupoCorpo.name = `vitrine-${spec.id}-corpo`;
	grupo.add(grupoCorpo);

	const malhasOpacas: THREE.Mesh[] = [];

	// 2a. Pedestal (pé 100% plano em y = 0) + friso + base branca 12% H + apoio da plaqueta
	const partesBase: THREE.BufferGeometry[] = [];
	const hFriso = MEDIDAS_FAMILIA_VITRINE.frisoPedestalM;
	const hColuna = Math.max(0.02, alturaPedestalM - hFriso);
	const chBase = 0.005;

	const geomPedestal = criarCaixaBasePlana(wPed, hColuna, dPed, chBase, '#F2F1EC');
	geomPedestal.translate(0, hColuna * 0.5, 0);
	partesBase.push(geomPedestal);

	partesBase.push(
		caixaTransformada(wPed - 0.016, hFriso + 0.004, dPed - 0.016, '#D0CFC9', {
			x: 0,
			y: hColuna + hFriso * 0.5,
			z: 0,
		}),
	);

	const geomBaseBranca = criarCaixaBasePlana(wBase, hBaseBranca, dBase, chBase, '#F9F8F4');
	geomBaseBranca.translate(0, alturaPedestalM + hBaseBranca * 0.5, 0);
	partesBase.push(geomBaseBranca);

	const wPlaq = Math.min(MEDIDAS_FAMILIA_VITRINE.plaquetaLarguraM, wBase * 0.58);
	const hPlaq = Math.min(MEDIDAS_FAMILIA_VITRINE.plaquetaAlturaM, hBaseBranca * 0.68);
	const pPlaq = MEDIDAS_FAMILIA_VITRINE.plaquetaProfundidadeM;
	const yPlaq = alturaPedestalM + hBaseBranca * 0.52;
	const zPlaqBase = dBase * 0.5 + pPlaq * 0.45;
	const geomApoioPlaq = criarCaixaChanfrada(
		wPlaq + 0.012,
		hPlaq + 0.008,
		pPlaq,
		0.002,
		'#E6E5DF',
	);
	geomApoioPlaq.translate(0, yPlaq, zPlaqBase);
	partesBase.push(geomApoioPlaq);

	const geomPedestalEBase = fundirPartes(partesBase);
	descartaveisGeom.push(geomPedestalEBase);
	const meshPedestalEBase = new THREE.Mesh(geomPedestalEBase, matCorpo);
	meshPedestalEBase.name = `vitrine-${spec.id}-base`;
	meshPedestalEBase.castShadow = true;
	meshPedestalEBase.receiveShadow = true;
	grupoCorpo.add(meshPedestalEBase);
	malhasOpacas.push(meshPedestalEBase);

	// 2b. Face impressa da plaqueta (textura 1024×256 nítida em dpr 3, sob a luz do Quarto)
	const geomPlaqueta = new THREE.PlaneGeometry(wPlaq, hPlaq);
	descartaveisGeom.push(geomPlaqueta);
	const meshPlaqueta = new THREE.Mesh(geomPlaqueta, matPlaqueta);
	meshPlaqueta.name = `vitrine-${spec.id}-plaqueta`;
	meshPlaqueta.position.set(0, yPlaq, zPlaqBase + pPlaq * 0.5 + 0.0014);
	meshPlaqueta.castShadow = false;
	meshPlaqueta.receiveShadow = true;
	grupoCorpo.add(meshPlaqueta);
	malhasOpacas.push(meshPlaqueta);

	// 2c. Mini-mundo pelo contrato `criar(escalaH)` + redoma/barras em grupo próprio que sobe
	//     exclusivamente a partir do topo da base branca (jamais furando o piso antes da base).
	const grupoTopoVitrine = new THREE.Group();
	grupoTopoVitrine.name = `vitrine-${spec.id}-topo`;
	grupoCorpo.add(grupoTopoVitrine);

	const definicaoMiniMundo = REGISTRO_MINI_MUNDOS[spec.id];
	if (!definicaoMiniMundo) {
		throw new Error(`Mini-mundo não carregado para "${spec.id}".`);
	}
	const miniMundo = definicaoMiniMundo.criar(spec.escalaH, {
		materialPrincipal: matMiniMundo,
		materialSimbolo: matMiniMundo,
	});
	const grupoMiniMundo = new THREE.Group();
	grupoMiniMundo.name = `vitrine-${spec.id}-mini-mundo`;
	grupoMiniMundo.position.set(0, alturaBaseTotalM, 0);
	grupoMiniMundo.add(miniMundo.objeto);

	miniMundo.objeto.traverse((obj) => {
		if (obj instanceof THREE.Mesh) {
			malhasOpacas.push(obj);
		}
	});

	let alturaPassaporteAcimaVidroM = 0;
	let grupoPassaporteExterno: THREE.Group | null = null;
	let yPassaporteRepousoM = 0;
	let yMinLocalPassaporteM = 0;
	if (miniMundo.objetoSimbolo) {
		if (miniMundo.objetoSimboloForaDoVidro && spec.passaporte) {
			miniMundo.objetoSimbolo.updateMatrixWorld(true);
			const boxLocal = new THREE.Box3().setFromObject(miniMundo.objetoSimbolo);
			const yMinLocal = Number.isFinite(boxLocal.min.y) ? boxLocal.min.y : -spec.passaporte.alturaM * 0.5;
			const yMaxLocal = Number.isFinite(boxLocal.max.y) ? boxLocal.max.y : spec.passaporte.alturaM * 0.5;
			yMinLocalPassaporteM = yMinLocal;
			const yPivo = spec.alturaVidroM + spec.passaporte.vaoAcimaVidroM - yMinLocal;
			alturaPassaporteAcimaVidroM = spec.passaporte.vaoAcimaVidroM + (yMaxLocal - yMinLocal);
			yPassaporteRepousoM = alturaBaseTotalM + yPivo;

			// Em grupo próprio na raiz da Vitrine para poder pousar por último independentemente da base
			grupoPassaporteExterno = new THREE.Group();
			grupoPassaporteExterno.name = `vitrine-${spec.id}-passaporte-externo`;
			grupoPassaporteExterno.position.set(0.02 * spec.escalaH, yPassaporteRepousoM, 0);
			grupoPassaporteExterno.add(miniMundo.objetoSimbolo);
			grupo.add(grupoPassaporteExterno);
		} else {
			grupoMiniMundo.add(miniMundo.objetoSimbolo);
		}
		miniMundo.objetoSimbolo.traverse((obj) => {
			if (obj instanceof THREE.Mesh) {
				malhasOpacas.push(obj);
			}
		});
	}
	grupoTopoVitrine.add(grupoMiniMundo);

	// 2d. 12 barras finas geométricas das arestas do vidro (mesmo programa compilado, uYPisoMundo por Vitrine)
	const geomBarras = criarGeometriaBarrasVidro(
		spec.larguraVidroM,
		spec.alturaVidroM,
		spec.profundidadeVidroM,
		alturaBaseTotalM,
	);
	descartaveisGeom.push(geomBarras);
	const meshBarras = new THREE.Mesh(geomBarras, matBarrasInst);
	meshBarras.name = `vitrine-${spec.id}-barras`;
	meshBarras.castShadow = false;
	meshBarras.receiveShadow = false;
	grupoTopoVitrine.add(meshBarras);

	// 2e. Redoma de vidro (1 chamada de desenho com ordem fixa traseira→frontal em 360°)
	const matVidroInst = compartilhados.vidro.clone();
	matVidroInst.uniforms.uDirLuz = compartilhados.vidro.uniforms.uDirLuz;
	matVidroInst.uniforms.uYPisoMundo = { value: Y_PISO_MUNDO };
	descartaveisMat.push(matVidroInst);

	const geomVidro = criarGeometriaRedomaVidro5Faces(
		spec.larguraVidroM,
		spec.alturaVidroM,
		spec.profundidadeVidroM,
		alturaBaseTotalM,
	);
	descartaveisGeom.push(geomVidro);

	const meshVidro = new THREE.Mesh(geomVidro, matVidroInst);
	meshVidro.name = `vitrine-${spec.id}-vidro`;
	meshVidro.renderOrder = 10;
	meshVidro.castShadow = false;
	meshVidro.receiveShadow = false;
	grupoTopoVitrine.add(meshVidro);

	const alturaTotalM = alturaCorpoSemPassaporteM + alturaPassaporteAcimaVidroM;
	const uniformesVitrine = materiaisSuperficie.map(
		(m) => m.userData.uniformesVitrine as UniformesMaterialVitrine,
	);

	let elevacaoAtualM = 0;
	let elevacaoTopoAtualM = 0;
	let topoVisivelAtual = true;
	let sombraContatoPermitida = true;
	let fatorSombraContatoAtual = 1.0;
	let passaporteProjSombraPermitida = true;
	let deslocYPassaporteAtualM = 0;
	let escalaPassaporteAtual = 1.0;

	const sincronizarSombraContato = (): void => {
		const ativa = sombraContatoPermitida && fatorSombraContatoAtual > 0.002;
		meshSombraContato.visible = ativa;
		matSombraContato.uniforms.uIntensidade.value = sombraContatoPermitida ? 1.0 : 0.0;
		matSombraContato.uniforms.uFatorContato.value = fatorSombraContatoAtual;
	};

	const malhasSombraMiniMundo: THREE.Mesh[] = [];
	miniMundo.objeto.traverse((obj) => {
		if (obj instanceof THREE.Mesh) malhasSombraMiniMundo.push(obj);
	});
	if (!miniMundo.objetoSimboloForaDoVidro) {
		miniMundo.objetoSimbolo?.traverse((obj) => {
			if (obj instanceof THREE.Mesh) malhasSombraMiniMundo.push(obj);
		});
	}
	const malhasSombraPassaporte: THREE.Mesh[] = [];
	if (miniMundo.objetoSimboloForaDoVidro) {
		miniMundo.objetoSimbolo?.traverse((obj) => {
			if (obj instanceof THREE.Mesh) malhasSombraPassaporte.push(obj);
		});
	}
	let sombraMiniMundoAtiva: boolean | null = null;
	let sombraPassaporteAtiva: boolean | null = null;

	const sincronizarSombraMiniMundo = (): void => {
		const ativo = sombraContatoPermitida && topoVisivelAtual;
		if (ativo === sombraMiniMundoAtiva) return;
		sombraMiniMundoAtiva = ativo;
		for (let i = 0; i < malhasSombraMiniMundo.length; i++) {
			malhasSombraMiniMundo[i].castShadow = ativo;
		}
	};

	const sincronizarSombraPassaporte = (): void => {
		if (malhasSombraPassaporte.length === 0) return;
		const ativo = sombraContatoPermitida && passaporteProjSombraPermitida;
		if (ativo === sombraPassaporteAtiva) return;
		sombraPassaporteAtiva = ativo;
		for (let i = 0; i < malhasSombraPassaporte.length; i++) {
			malhasSombraPassaporte[i].castShadow = ativo;
		}
	};

	const instancia: InstanciaVitrine = {
		spec,
		grupo,
		grupoCorpo,
		malhasOpacas,
		materiaisSuperficie,
		texturaPlaqueta: texPlaqueta,
		miniMundo,
		uniformesLuz: uniformesVitrine,
		uniformesVitrine,
		alturaPedestalM,
		alturaBaseTotalM,
		alturaCorpoSemPassaporteM,
		alturaTotalM,
		larguraBaseM: wBase,
		profundidadeBaseM: dBase,
		visivel: true,
		uMetros: 0,
		vMetros: 0,
		rotY: 0,
		centroMundo: new THREE.Vector3(),
		normalFrente: new THREE.Vector3(0, 0, 1),
		obbMundo: {
			cx: 0,
			cz: 0,
			meiaLargura: wBase * 0.5 * U_POR_METRO,
			meiaProfundidade: dBase * 0.5 * U_POR_METRO,
			cosR: 1,
			sinR: 0,
		},
		atualizarPoseMundo({
			xMundo,
			zMundo,
			rotY,
			elevacaoBaseM = 0,
			elevacaoTopoM = 0,
			topoVisivel = true,
			deslocYPassaporteM = 0,
			escalaPassaporte = 1,
			passaporteVisivel = true,
			passaporteProjSombra = true,
		}) {
			elevacaoAtualM = elevacaoBaseM;
			elevacaoTopoAtualM = elevacaoTopoM;
			grupo.position.set(xMundo, Y_PISO_MUNDO, zMundo);
			grupo.rotation.set(0, rotY, 0);
			grupoCorpo.position.set(0, elevacaoBaseM, 0);

			const baseAcimaPiso = elevacaoBaseM + alturaBaseTotalM > 0.015;
			const vidroAcimaDoTopo =
				topoVisivel &&
				baseAcimaPiso &&
				spec.alturaVidroM + elevacaoTopoM > 0.004 &&
				elevacaoBaseM + alturaCorpoSemPassaporteM + elevacaoTopoM > 0.004;
			topoVisivelAtual = vidroAcimaDoTopo;
			grupoTopoVitrine.position.set(0, elevacaoTopoM, 0);
			grupoTopoVitrine.visible = vidroAcimaDoTopo;
			meshBarras.visible = vidroAcimaDoTopo;
			meshVidro.visible = vidroAcimaDoTopo;
			sincronizarSombraMiniMundo();

			if (grupoPassaporteExterno) {
				const visPass = passaporteVisivel && vidroAcimaDoTopo;
				const escalaClamped = Math.max(0.0001, Math.min(1, escalaPassaporte));
				deslocYPassaporteAtualM = deslocYPassaporteM;
				escalaPassaporteAtual = visPass ? escalaClamped : 0;
				passaporteProjSombraPermitida = visPass && passaporteProjSombra;
				grupoPassaporteExterno.visible = visPass;
				const yOffPass =
					elevacaoBaseM +
					elevacaoTopoM +
					deslocYPassaporteM +
					(1 - escalaClamped) * yMinLocalPassaporteM;
				grupoPassaporteExterno.position.y = yPassaporteRepousoM + yOffPass;
				grupoPassaporteExterno.scale.setScalar(escalaClamped);
				sincronizarSombraPassaporte();
			}

			const cosR = Math.cos(rotY);
			const sinR = Math.sin(rotY);
			instancia.rotY = rotY;
			instancia.centroMundo.set(
				xMundo,
				Y_PISO_MUNDO + (elevacaoBaseM + alturaTotalM * 0.5) * U_POR_METRO,
				zMundo,
			);
			instancia.normalFrente.set(sinR, 0, cosR).normalize();
			instancia.obbMundo.cx = xMundo;
			instancia.obbMundo.cz = zMundo;
			instancia.obbMundo.meiaLargura = wBase * 0.5 * U_POR_METRO;
			instancia.obbMundo.meiaProfundidade = dBase * 0.5 * U_POR_METRO;
			instancia.obbMundo.cosR = cosR;
			instancia.obbMundo.sinR = sinR;

			const yTopoBaseMundo = Y_PISO_MUNDO + (elevacaoBaseM + alturaBaseTotalM) * U_POR_METRO;
			const emSubidaTopo = elevacaoTopoM < -0.0005;
			const yClipVidro = emSubidaTopo ? Math.max(Y_PISO_MUNDO, yTopoBaseMundo) : Y_PISO_MUNDO;
			uniformesMiniMundo.uRecortarNoTopoBase.value = emSubidaTopo ? 1.0 : 0.0;
			matBarrasInst.uniforms.uYPisoMundo.value = yClipVidro;
			matVidroInst.uniforms.uYPisoMundo.value = yClipVidro;
			for (const u of uniformesVitrine) {
				u.uVitrineOrigemMundo.value.set(xMundo, yTopoBaseMundo, zMundo, Y_PISO_MUNDO);
				u.uVitrineRot.value.set(sinR, cosR);
			}
		},
		aplicarFatorSombraContato(fator: number) {
			fatorSombraContatoAtual = Math.max(0, Math.min(1, fator));
			sincronizarSombraContato();
		},
		aplicarLuzPropria(cor: THREE.Color, intensidade: number) {
			for (const u of uniformesVitrine) {
				u.uLuzVitrineCor.value.copy(cor);
				u.uLuzVitrineIntensidade.value = Math.max(0, intensidade);
			}
		},
		definirSombraContato(ativa: boolean) {
			if (sombraContatoPermitida === ativa) return;
			sombraContatoPermitida = ativa;
			sincronizarSombraContato();
			meshPedestalEBase.castShadow = ativa;
			sincronizarSombraMiniMundo();
			sincronizarSombraPassaporte();
		},
		obterEstadoContato() {
			return {
				elevacaoBaseM: elevacaoAtualM,
				elevacaoTopoM: elevacaoTopoAtualM,
				topoVisivel: topoVisivelAtual,
				alturaPassaporteAcimaVidroM,
				passaporteVisivel: Boolean(grupoPassaporteExterno && grupoPassaporteExterno.visible),
				alturaOpacaAcimaPisoM: Math.max(0, elevacaoAtualM + alturaBaseTotalM),
				fatorSombraContato: fatorSombraContatoAtual,
				sombraContatoVisivel: meshSombraContato.visible,
			};
		},
		obterEstadoPassaporte() {
			if (!grupoPassaporteExterno) return null;
			const yPivoM = grupoPassaporteExterno.position.y;
			const escala = escalaPassaporteAtual;
			const yMinM = yPivoM + yMinLocalPassaporteM * Math.max(0.0001, escala);
			const yTopoVidroM = elevacaoAtualM + alturaCorpoSemPassaporteM + elevacaoTopoAtualM;
			return {
				visivel: grupoPassaporteExterno.visible,
				castShadow: sombraContatoPermitida && passaporteProjSombraPermitida,
				escala,
				deslocYMetros: deslocYPassaporteAtualM,
				yPivoMetros: yPivoM,
				yMinMetros: yMinM,
				yTopoVidroMetros: yTopoVidroM,
				folgaSobreVidroMetros: yMinM - yTopoVidroM,
			};
		},
		obterCantosTotalMundo() {
			const o = instancia.obbMundo;
			const y0 = Y_PISO_MUNDO + elevacaoAtualM * U_POR_METRO;
			const y1 = Y_PISO_MUNDO + (elevacaoAtualM + alturaTotalM) * U_POR_METRO;
			const pts: THREE.Vector3[] = [];
			for (const sx of [-1, 1]) {
				for (const sy of [y0, y1]) {
					for (const sz of [-1, 1]) {
						const lx = sx * o.meiaLargura;
						const lz = sz * o.meiaProfundidade;
						pts.push(new THREE.Vector3(o.cx + lx * o.cosR + lz * o.sinR, sy, o.cz - lx * o.sinR + lz * o.cosR));
					}
				}
			}
			return pts;
		},
		iniciarTrocaMiniMundoDetalhado(geomCorpo) {
			if (!(miniMundo.objeto instanceof THREE.Mesh)) return null;
			const meshCinza = miniMundo.objeto;
			const cinzaDiss = clonarMaterialVitrineParaDissolve(matMiniMundo);
			const detDiss = clonarMaterialVitrineParaDissolve(matMiniMundo);
			cinzaDiss.uDissolve.value.set(1, 1);
			detDiss.uDissolve.value.set(0, 0);

			meshCinza.material = cinzaDiss.material;

			const meshDetalhe = new THREE.Mesh(geomCorpo, detDiss.material);
			meshDetalhe.name = `mini-mundo-${spec.id}-detalhado`;
			meshDetalhe.castShadow = false;
			meshDetalhe.receiveShadow = true;
			grupoMiniMundo.add(meshDetalhe);

			let encerrado = false;
			return {
				aplicarProgresso(p: number) {
					if (encerrado) return;
					const c = p < 0 ? 0 : p > 1 ? 1 : p;
					const s = c * c * (3 - 2 * c);
					cinzaDiss.uDissolve.value.set(1 - s, 1);
					detDiss.uDissolve.value.set(s, 0);
				},
				concluir(evitarDisposeGl = false) {
					if (encerrado) return;
					encerrado = true;
					grupoMiniMundo.remove(meshCinza);
					if (!evitarDisposeGl) {
						meshCinza.geometry.dispose();
						cinzaDiss.material.dispose();
						detDiss.material.dispose();
					}
					meshDetalhe.material = matMiniMundo;
					meshDetalhe.receiveShadow = true;
					const iOp = malhasOpacas.indexOf(meshCinza);
					if (iOp >= 0) malhasOpacas[iOp] = meshDetalhe;
					else malhasOpacas.push(meshDetalhe);
					const iSm = malhasSombraMiniMundo.indexOf(meshCinza);
					if (iSm >= 0) malhasSombraMiniMundo[iSm] = meshDetalhe;
					else malhasSombraMiniMundo.push(meshDetalhe);
					descartaveisGeom.push(geomCorpo);
					sombraMiniMundoAtiva = null;
					sincronizarSombraMiniMundo();
				},
				cancelar(evitarDisposeGl = false) {
					if (encerrado) return;
					encerrado = true;
					meshCinza.material = matMiniMundo;
					grupoMiniMundo.remove(meshDetalhe);
					if (!evitarDisposeGl) {
						geomCorpo.dispose();
						cinzaDiss.material.dispose();
						detDiss.material.dispose();
					}
				},
			};
		},
		destruir() {
			miniMundo.descartar();
			for (const g of descartaveisGeom) g.dispose();
			for (const m of descartaveisMat) m.dispose();
			for (const t of descartaveisTex) t.dispose();
		},
	};

	return instancia;
}
