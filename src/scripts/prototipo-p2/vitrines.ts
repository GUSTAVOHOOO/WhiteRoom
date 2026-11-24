import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PORTA_ALTURA, PORTA_LARGURA } from '../prototipo-p1/geometria-sala';
import {
	criarMaterialPedestalP1,
	type UniformesLuzQuartoComuns,
	type UniformesMaterialPedestalP1,
} from '../prototipo-p1/materiais-p1';
import {
	BORDA_MIN_INTERNA_P2,
	calcularRotYFrente,
	type IdComposicao,
	type IdObra,
	MAPA_OBRAS_P2,
	metrosParaMundo,
	type ModoBase,
	type ModoSabotagem,
	OBRAS_P2,
	obterPosicoesAtivas,
	type PosicaoObraNaComposicao,
	type SpecObra,
	U_POR_METRO,
} from './composicoes';

export interface CaixaObb2D {
	cx: number;
	cz: number;
	meiaLargura: number;
	meiaProfundidade: number;
	cosR: number;
	sinR: number;
}

export interface InstanciaVitrine {
	obra: SpecObra;
	grupo: THREE.Group;
	hitbox: THREE.Mesh;
	meshVidro: THREE.Mesh;
	meshArestas: THREE.Mesh;
	meshPassaporte: THREE.Mesh | null;
	// Estado atual em mundo (atualizado por composição e modo de base)
	visivel: boolean;
	posicaoConfig: PosicaoObraNaComposicao | null;
	rotY: number;
	escala: number;
	alturaPedestalM: number;
	alturaBaseTotalM: number;
	alturaVidroM: number;
	alturaTotalM: number;
	larguraVidroM: number;
	profundidadeVidroM: number;
	centroMundo: THREE.Vector3;
	normalFrente: THREE.Vector3;
	obbMundo: CaixaObb2D;
	// Cantos do volume completo (base+pedestal+vidro+passaporte) e apenas do vidro em espaço de mundo
	obterCantosVidroMundo: () => THREE.Vector3[];
	obterCantosTotalMundo: () => THREE.Vector3[];
}

export interface PortaInterativa {
	grupo: THREE.Group;
	hitbox: THREE.Mesh;
	definirHover: (ativo: boolean) => void;
	atualizar: (dtS: number, bMin: number, zPortaCentro: number, opacidade: number) => void;
	estaHover: () => boolean;
	destruir: () => void;
}

export interface ConjuntoVitrinesP2 {
	grupoRaiz: THREE.Group;
	instancias: Record<IdObra, InstanciaVitrine>;
	porta: PortaInterativa;
	uniformesLuzExtras: UniformesLuzQuartoComuns[];
	aplicarLayout: (comp: IdComposicao, futuras: boolean, base: ModoBase, sabotagem?: ModoSabotagem) => void;
	definirVisibilidadeEntrada: (opacidade: number) => void;
	definirDestaqueObra: (obraId: IdObra | null) => void;
	atualizarAnimacaoIdle: (tempoS: number, reduzido: boolean, focoObraId: IdObra | null) => void;
	obterAtivas: () => InstanciaVitrine[];
	destruir: () => void;
}

function prepararGeomParaMerge(geom: THREE.BufferGeometry): THREE.BufferGeometry {
	const g = geom.index ? geom.toNonIndexed() : geom.clone();
	if (!g.getAttribute('normal')) g.computeVertexNormals();
	if (g.getAttribute('uv')) g.deleteAttribute('uv');
	if (g.getAttribute('color')) g.deleteAttribute('color');
	return g;
}

function fundirLista(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
	const preparadas = geoms.map(prepararGeomParaMerge);
	const merged = mergeGeometries(preparadas, false);
	for (const g of preparadas) g.dispose();
	if (!merged) {
		throw new Error('Falha ao fundir geometrias da Vitrine P2.');
	}
	return merged;
}

function caixa(
	w: number,
	h: number,
	d: number,
	x = 0,
	y = 0,
	z = 0,
	rotX = 0,
	rotY = 0,
	rotZ = 0,
): THREE.BufferGeometry {
	const g = new THREE.BoxGeometry(w, h, d);
	if (rotX) g.rotateX(rotX);
	if (rotY) g.rotateY(rotY);
	if (rotZ) g.rotateZ(rotZ);
	g.translate(x, y, z);
	return g;
}

/**
 * Cria as 12 barras finas 3D que formam a moldura prismática do vidro
 * ("arestas em barras finas", sem pontilhado de LineSegments em dpr 3).
 */
function criarBarrasVidro(w: number, h: number, d: number, yBase: number): THREE.BufferGeometry {
	const e = 0.008; // 8 mm de aresta fina de galeria (delicada, sem cara de gaiola)
	const partes: THREE.BufferGeometry[] = [];
	const hw = w * 0.5;
	const hd = d * 0.5;
	const y0 = yBase + e * 0.5;
	const y1 = yBase + h - e * 0.5;
	const ym = yBase + h * 0.5;

	// 4 arestas verticais
	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			partes.push(caixa(e, h, e, sx * (hw - e * 0.5), ym, sz * (hd - e * 0.5)));
		}
	}
	// 4 arestas horizontais X (base e topo)
	for (const y of [y0, y1]) {
		for (const sz of [-1, 1]) {
			partes.push(caixa(w, e, e, 0, y, sz * (hd - e * 0.5)));
		}
	}
	// 4 arestas horizontais Z (base e topo)
	for (const y of [y0, y1]) {
		for (const sx of [-1, 1]) {
			partes.push(caixa(e, e, d, sx * (hw - e * 0.5), y, 0));
		}
	}
	const out = fundirLista(partes);
	for (const p of partes) p.dispose();
	return out;
}

/**
 * Constrói os volumes cinza de cada Mini-mundo (2 faixas de cinza neutro para leitura escultórica clara,
 * sem nenhuma cor). Tudo em coordenadas métricas locais com y = 0 na base interna do vidro.
 */
function criarSilhuetaMiniMundo(
	obra: SpecObra,
): { principal: THREE.BufferGeometry; detalhe: THREE.BufferGeometry } {
	const w = obra.larguraVidroM;
	const h = obra.alturaVidroM;
	const d = obra.profundidadeVidroM;
	const princ: THREE.BufferGeometry[] = [];
	const det: THREE.BufferGeometry[] = [];

	if (obra.id === 'tracefarm') {
		// Terreno em camadas facetadas + colina suave + Casa do Mel + colmeias Langstroth + ipês facetados
		const wt = w * 0.86;
		const dt = d * 0.82;
		// Camada inferior de solo (subsolo)
		princ.push(caixa(wt, 0.08, dt, 0, 0.04, 0));
		// Platô principal do terreno
		det.push(caixa(wt * 0.98, 0.07, dt * 0.98, 0, 0.115, 0));
		// Elevação suave do lado esquerdo (colina)
		const colina = new THREE.CylinderGeometry(0.16, 0.34, 0.14, 7);
		colina.scale(1.15, 1.0, 0.95);
		colina.translate(-wt * 0.24, 0.19, -dt * 0.08);
		princ.push(colina);

		// Árvore principal facetada (ipê esquerdo)
		const tronco1 = new THREE.CylinderGeometry(0.018, 0.028, 0.24, 6);
		tronco1.translate(-wt * 0.27, 0.32, -dt * 0.12);
		princ.push(tronco1);
		const copa1a = new THREE.IcosahedronGeometry(0.145, 0);
		copa1a.scale(1.18, 0.78, 1.05);
		copa1a.translate(-wt * 0.27, 0.48, -dt * 0.12);
		det.push(copa1a);
		const copa1b = new THREE.IcosahedronGeometry(0.095, 0);
		copa1b.translate(-wt * 0.17, 0.43, -dt * 0.03);
		det.push(copa1b);

		// Segunda árvore menor atrás à direita
		const tronco2 = new THREE.CylinderGeometry(0.013, 0.02, 0.17, 6);
		tronco2.translate(wt * 0.24, 0.23, -dt * 0.22);
		princ.push(tronco2);
		const copa2 = new THREE.IcosahedronGeometry(0.095, 0);
		copa2.scale(1.1, 0.85, 1.0);
		copa2.translate(wt * 0.24, 0.35, -dt * 0.22);
		det.push(copa2);

		// Casa do Mel limpa (abrigo com telhado duas águas na direita)
		const cx = wt * 0.27;
		const cz = dt * 0.04;
		det.push(caixa(0.24, 0.15, 0.18, cx, 0.225, cz, 0, -0.18, 0));
		const telhado = new THREE.CylinderGeometry(0.004, 0.175, 0.095, 4);
		telhado.rotateY(Math.PI / 4 - 0.18);
		telhado.scale(1.22, 1.0, 0.94);
		telhado.translate(cx, 0.34, cz);
		princ.push(telhado);

		// 4 colmeias Langstroth em cavalete ao longo do vale
		const colmeias: Array<[number, number, number]> = [
			[-0.08, 0.15, 0.14],
			[0.04, 0.15, 0.18],
			[-0.14, 0.18, -0.02],
			[0.09, 0.15, -0.06],
		];
		for (const [hx, hy, hz] of colmeias) {
			det.push(caixa(0.068, 0.075, 0.052, hx, hy + 0.055, hz));
			princ.push(caixa(0.076, 0.016, 0.058, hx, hy + 0.098, hz));
		}

		// Trilha em S em relevo suave (3 pedras/marcos de lote)
		det.push(caixa(0.09, 0.015, 0.16, -0.02, 0.156, 0.23, 0, 0.35, 0));
		det.push(caixa(0.09, 0.015, 0.18, 0.04, 0.156, 0.08, 0, -0.45, 0));
		det.push(caixa(0.09, 0.015, 0.16, 0.13, 0.156, -0.02, 0, 0.2, 0));
	} else if (obra.id === 'pde') {
		// Superfície ondulada em malha (solução 3D de EDP) sobre base técnica com eixos
		const sx = w * 0.78;
		const sz = d * 0.76;
		// Base técnica fina
		princ.push(caixa(sx, 0.045, sz, 0, 0.0225, 0));
		// 2 hastes verticais de eixo no canto traseiro esquerdo
		princ.push(caixa(0.016, h * 0.68, 0.016, -sx * 0.46, h * 0.34, -sz * 0.44));
		princ.push(caixa(sx * 0.9, 0.014, 0.014, 0, 0.052, -sz * 0.44));

		// Malha ondulada grossa (10 × 10 células trianguladas com espessura sólida)
		const nx = 10;
		const nz = 10;
		const esp = 0.045;
		const alturaOnda = (u: number, v: number): number => {
			// u, v ∈ [-1, 1]
			const r2 = (u - 0.18) * (u - 0.18) + (v + 0.12) * (v + 0.12);
			const pico = 0.38 * Math.exp(-r2 * 2.8);
			const vale = -0.15 * Math.exp(-((u + 0.45) ** 2 + (v - 0.35) ** 2) * 3.5);
			const onda = 0.11 * Math.sin(u * Math.PI * 1.45) * Math.cos(v * Math.PI * 1.25);
			return 0.32 + pico + vale + onda;
		};

		const pos: number[] = [];
		const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
			pos.push(...a, ...b, ...c);
		};
		const ptGrid = (ix: number, iz: number, offY = 0): [number, number, number] => {
			const u = (ix / nx) * 2 - 1;
			const v = (iz / nz) * 2 - 1;
			return [u * sx * 0.46, alturaOnda(u, v) + offY, v * sz * 0.46];
		};

		for (let iz = 0; iz < nz; iz++) {
			for (let ix = 0; ix < nx; ix++) {
				const t00 = ptGrid(ix, iz, 0);
				const t10 = ptGrid(ix + 1, iz, 0);
				const t01 = ptGrid(ix, iz + 1, 0);
				const t11 = ptGrid(ix + 1, iz + 1, 0);
				// Topo
				pushTri(t00, t01, t11);
				pushTri(t00, t11, t10);
				// Fundo
				const b00 = ptGrid(ix, iz, -esp);
				const b10 = ptGrid(ix + 1, iz, -esp);
				const b01 = ptGrid(ix, iz + 1, -esp);
				const b11 = ptGrid(ix + 1, iz + 1, -esp);
				pushTri(b00, b11, b01);
				pushTri(b00, b10, b11);
			}
		}
		// Fechar bordas da placa ondulada
		for (let i = 0; i < nx; i++) {
			for (const iz of [0, nz]) {
				const t0 = ptGrid(i, iz, 0);
				const t1 = ptGrid(i + 1, iz, 0);
				const b0 = ptGrid(i, iz, -esp);
				const b1 = ptGrid(i + 1, iz, -esp);
				if (iz === 0) {
					pushTri(t0, t1, b1);
					pushTri(t0, b1, b0);
				} else {
					pushTri(t0, b1, t1);
					pushTri(t0, b0, b1);
				}
			}
		}
		for (let j = 0; j < nz; j++) {
			for (const ix of [0, nx]) {
				const t0 = ptGrid(ix, j, 0);
				const t1 = ptGrid(ix, j + 1, 0);
				const b0 = ptGrid(ix, j, -esp);
				const b1 = ptGrid(ix, j + 1, -esp);
				if (ix === 0) {
					pushTri(t0, b1, t1);
					pushTri(t0, b0, b1);
				} else {
					pushTri(t0, t1, b1);
					pushTri(t0, b1, b0);
				}
			}
		}
		const geomOnda = new THREE.BufferGeometry();
		geomOnda.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
		geomOnda.computeVertexNormals();
		det.push(geomOnda);

		// Pilares de apoio discretos sob os 4 cantos da superfície
		for (const sxS of [-1, 1]) {
			for (const szS of [-1, 1]) {
				const u = sxS;
				const v = szS;
				const hCol = Math.max(0.08, alturaOnda(u, v) - esp);
				princ.push(caixa(0.022, hCol, 0.022, u * sx * 0.43, hCol * 0.5, v * sz * 0.43));
			}
		}
	} else if (obra.id === 'setac2') {
		// Monitor de tubo CRT retrô + teclado + 3 janelas flutuantes em camadas
		// Base/pedestal giratório do monitor
		princ.push(caixa(0.32, 0.045, 0.28, -0.04, 0.0225, -0.02));
		princ.push(caixa(0.16, 0.065, 0.16, -0.04, 0.075, -0.02));
		// Gabinete frontal largo do CRT
		det.push(caixa(0.54, 0.44, 0.22, -0.04, 0.33, 0.02));
		// Traseira afunilada do tubo CRT
		princ.push(caixa(0.38, 0.32, 0.26, -0.04, 0.33, -0.2));
		princ.push(caixa(0.24, 0.22, 0.12, -0.04, 0.32, -0.36));
		// Moldura da tela (4 barras para dar recuo real à tela)
		princ.push(caixa(0.46, 0.036, 0.03, -0.04, 0.51, 0.135));
		princ.push(caixa(0.46, 0.045, 0.03, -0.04, 0.16, 0.135));
		princ.push(caixa(0.036, 0.36, 0.03, -0.25, 0.34, 0.135));
		princ.push(caixa(0.036, 0.36, 0.03, 0.17, 0.34, 0.135));
		// Teclado inclinado na frente
		det.push(caixa(0.5, 0.038, 0.18, -0.02, 0.035, 0.25, 0.14, 0, 0));

		// 3 janelas retrô flutuando acima e à direita (silhueta vertical marcante!)
		// Janela 1 (alta direita)
		det.push(caixa(0.36, 0.26, 0.028, 0.18, 0.78, 0.08, 0, -0.18, 0));
		princ.push(caixa(0.36, 0.045, 0.034, 0.18, 0.89, 0.082, 0, -0.18, 0));
		// Janela 2 (acima esquerda)
		det.push(caixa(0.32, 0.22, 0.026, -0.15, 0.94, -0.06, 0, 0.14, 0));
		princ.push(caixa(0.32, 0.04, 0.032, -0.15, 1.03, -0.058, 0, 0.14, 0));
		// Janela 3 (compacta frontal direita)
		det.push(caixa(0.24, 0.18, 0.024, 0.24, 0.54, 0.16, 0, -0.24, 0));
		princ.push(caixa(0.24, 0.036, 0.03, 0.24, 0.615, 0.162, 0, -0.24, 0));
	} else if (obra.id === 'clipes') {
		// Tira panorâmica de timeline de edição com 3 faixas de clipes + agulha vertical do cursor
		const wt = w * 0.86;
		// Trilho/mesa horizontal de edição elevada sobre dois apoios limpos
		princ.push(caixa(wt, 0.055, 0.42, 0, 0.14, 0));
		princ.push(caixa(0.08, 0.12, 0.34, -wt * 0.36, 0.06, 0));
		princ.push(caixa(0.08, 0.12, 0.34, wt * 0.36, 0.06, 0));

		// Faixa 1 (traseira - vídeo principal, blocos largos)
		det.push(caixa(0.28, 0.14, 0.085, -0.38, 0.24, -0.12));
		det.push(caixa(0.36, 0.17, 0.085, -0.02, 0.255, -0.12));
		det.push(caixa(0.26, 0.13, 0.085, 0.35, 0.235, -0.12));

		// Faixa 2 (meio - cortes/legendas)
		princ.push(caixa(0.18, 0.1, 0.08, -0.42, 0.22, 0.0));
		det.push(caixa(0.24, 0.12, 0.08, -0.14, 0.23, 0.0));
		det.push(caixa(0.3, 0.11, 0.08, 0.19, 0.225, 0.0));
		princ.push(caixa(0.14, 0.09, 0.08, 0.45, 0.215, 0.0));

		// Faixa 3 (frente - áudio em blocos cadenciados)
		for (let i = 0; i < 9; i++) {
			const x = -0.46 + i * 0.115;
			const ha = 0.045 + ((i * 37) % 5) * 0.022;
			det.push(caixa(0.075, ha, 0.065, x, 0.168 + ha * 0.5, 0.12));
		}

		// Cursor / agulha vertical fina de playhead cortando limpo acima da timeline (sem parecer bloco largo de lado)
		const xCursor = 0.08;
		// Agulha vertical esbelta + barra transversal fina sobre as 3 faixas
		princ.push(caixa(0.022, h * 0.64, 0.024, xCursor, 0.17 + h * 0.32, 0));
		princ.push(caixa(0.016, 0.018, 0.44, xCursor, 0.34, 0));
		// Cabeça triangular invertida (ponteiro de playhead) no topo
		const bandeira = new THREE.CylinderGeometry(0.075, 0.005, 0.12, 4);
		bandeira.rotateY(Math.PI / 4);
		bandeira.scale(1.0, 1.0, 0.48);
		bandeira.translate(xCursor, 0.17 + h * 0.64 + 0.05, 0);
		princ.push(bandeira);
	} else if (obra.id === 'rastreabilidade') {
		// 5ª Obra: nós hexagonais conectados em cadeia (rastreabilidade)
		const nos: Array<[number, number, number, number]> = [
			[-0.24, 0.26, 0.14, 0.26],
			[0.0, 0.42, -0.02, 0.42],
			[0.24, 0.34, 0.1, 0.34],
			[-0.1, 0.18, -0.2, 0.18],
			[0.18, 0.22, -0.18, 0.22],
		];
		princ.push(caixa(w * 0.78, 0.04, d * 0.76, 0, 0.02, 0));
		for (const [nx, nh, nz] of nos) {
			const hex = new THREE.CylinderGeometry(0.11, 0.11, nh, 6);
			hex.translate(nx, 0.04 + nh * 0.5, nz);
			det.push(hex);
		}
		// Barras de conexão elevadas entre os nós
		princ.push(caixa(0.32, 0.024, 0.024, -0.12, 0.24, 0.06, 0, 0.55, 0.42));
		princ.push(caixa(0.3, 0.024, 0.024, 0.12, 0.34, 0.04, 0, -0.45, -0.25));
	} else if (obra.id === 'sobre') {
		// Vitrine da casa (Sobre): cubo vazado arquitetônico remetendo à marca WhiteRoom
		const s = 0.46;
		const e = 0.075;
		const y0 = 0.14;
		princ.push(caixa(0.56, 0.05, 0.56, 0, 0.025, 0));
		det.push(caixa(s, s, e, 0, y0 + s * 0.5, -s * 0.5 + e * 0.5));
		det.push(caixa(e, s, s, -s * 0.5 + e * 0.5, y0 + s * 0.5, 0));
		princ.push(caixa(s, e, s, 0, y0 + e * 0.5, 0));
		princ.push(caixa(0.16, 0.26, 0.16, 0.06, y0 + 0.18, 0.06));
	} else {
		// Vitrine da casa (Contato): arco/portal arquitetônico minimalista + placa
		princ.push(caixa(0.52, 0.05, 0.48, 0, 0.025, 0));
		det.push(caixa(0.08, 0.62, 0.12, -0.18, 0.36, -0.02));
		det.push(caixa(0.08, 0.62, 0.12, 0.18, 0.36, -0.02));
		det.push(caixa(0.44, 0.09, 0.12, 0, 0.64, -0.02));
		princ.push(caixa(0.22, 0.14, 0.035, 0, 0.34, 0.12, -0.14, 0, 0));
	}

	const principal = fundirLista(princ);
	const detalhe = fundirLista(det);
	for (const g of princ) g.dispose();
	for (const g of det) g.dispose();
	return { principal, detalhe };
}

/**
 * Vidro de museu sem `transmission`: Fresnel dependente do ângulo de visão + reflexo especular suave do sol.
 */
function criarMaterialVidroMuseu(direcaoLuz: THREE.Vector3): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		side: THREE.DoubleSide,
		uniforms: {
			uDirLuz: { value: direcaoLuz.clone().normalize() },
			uOpacidadeGeral: { value: 1.0 },
			uDestaque: { value: 0.0 },
		},
		vertexShader: /* glsl */ `
			varying vec3 vWorldPos;
			varying vec3 vWorldNormal;
			void main() {
				vec4 wp = modelMatrix * vec4( position, 1.0 );
				vWorldPos = wp.xyz;
				vWorldNormal = normalize( mat3( modelMatrix ) * normal );
				gl_Position = projectionMatrix * viewMatrix * wp;
			}
		`,
		fragmentShader: /* glsl */ `
			uniform vec3 uDirLuz;
			uniform float uOpacidadeGeral;
			uniform float uDestaque;
			varying vec3 vWorldPos;
			varying vec3 vWorldNormal;
			void main() {
				vec3 N = normalize( gl_FrontFacing ? vWorldNormal : -vWorldNormal );
				vec3 V = normalize( cameraPosition - vWorldPos );
				float ndotv = abs( dot( N, V ) );
				float fresnel = pow( clamp( 1.0 - ndotv, 0.0, 1.0 ), 2.4 );

				vec3 H = normalize( normalize( uDirLuz ) + V );
				float spec = pow( max( dot( N, H ), 0.0 ), 36.0 ) * 0.42;

				vec3 baseTint = vec3( 0.87, 0.91, 0.93 );
				vec3 cor = mix( baseTint, vec3( 0.99, 0.985, 0.96 ), spec + fresnel * 0.35 );
				float alpha = ( 0.065 + 0.19 * fresnel + spec * 0.28 + uDestaque * 0.055 ) * uOpacidadeGeral;
				if ( !gl_FrontFacing ) alpha *= 0.45;
				gl_FragColor = vec4( cor, clamp( alpha, 0.0, 0.55 ) );
			}
		`,
	});
}

function criarTexturaPlaqueta(
	texto: string,
	fundo = '#FAFAF8',
	corTexto = '#232320',
	corBorda = 'rgba(23,23,23,0.22)',
): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 512;
	canvas.height = 128;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		ctx.fillStyle = fundo;
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.strokeStyle = corBorda;
		ctx.lineWidth = 4;
		ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
		ctx.fillStyle = corTexto;
		ctx.font = '600 42px "Segoe UI", system-ui, sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText(texto, canvas.width / 2, canvas.height / 2 + 2);
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.anisotropy = 4;
	return tex;
}

function criarPortaInterativa(direcaoLuz: THREE.Vector3): {
	porta: PortaInterativa;
	uniformePorta: UniformesLuzQuartoComuns;
} {
	const grupo = new THREE.Group();
	grupo.name = 'p2-porta-contato';
	const descartaveisGeom: THREE.BufferGeometry[] = [];
	const descartaveisMat: THREE.Material[] = [];
	const descartaveisTex: THREE.Texture[] = [];

	// Fresta de luz atrás da porta (brilha quente ao passar o mouse/focar)
	const matFresta = new THREE.MeshBasicMaterial({
		color: 0xffe4a8,
		transparent: true,
		opacity: 0.14,
		depthWrite: false,
	});
	descartaveisMat.push(matFresta);

	const geomFresta = new THREE.PlaneGeometry(PORTA_LARGURA * 0.99, PORTA_ALTURA * 0.995);
	geomFresta.rotateY(Math.PI / 2);
	descartaveisGeom.push(geomFresta);
	const meshFresta = new THREE.Mesh(geomFresta, matFresta);
	meshFresta.position.set(-0.048, -0.5 + PORTA_ALTURA * 0.5, 0);
	grupo.add(meshFresta);

	// Filete vertical brilhante na borda de abertura (lado +Z da porta)
	const matFilete = new THREE.MeshBasicMaterial({
		color: 0xfff3cc,
		transparent: true,
		opacity: 0.25,
		depthWrite: false,
	});
	descartaveisMat.push(matFilete);
	const geomFilete = new THREE.PlaneGeometry(0.016, PORTA_ALTURA * 0.985);
	geomFilete.rotateY(Math.PI / 2);
	descartaveisGeom.push(geomFilete);
	const meshFilete = new THREE.Mesh(geomFilete, matFilete);
	meshFilete.position.set(-0.008, -0.5 + PORTA_ALTURA * 0.5, PORTA_LARGURA * 0.485);
	grupo.add(meshFilete);

	// Folha da porta articulada na dobradiça (-Z)
	const pivoFolha = new THREE.Group();
	pivoFolha.position.set(-0.022, -0.5, -PORTA_LARGURA * 0.49);
	const matFolha = criarMaterialPedestalP1(direcaoLuz, '#F3F2EE');
	descartaveisMat.push(matFolha);
	const geomFolha = new THREE.BoxGeometry(0.02, PORTA_ALTURA * 0.985, PORTA_LARGURA * 0.96);
	geomFolha.translate(0, PORTA_ALTURA * 0.4925, PORTA_LARGURA * 0.48);
	descartaveisGeom.push(geomFolha);
	const meshFolha = new THREE.Mesh(geomFolha, matFolha);
	meshFolha.castShadow = false;
	meshFolha.receiveShadow = true;
	pivoFolha.add(meshFolha);

	// Maçaneta vertical limpa
	const matMacaneta = new THREE.MeshBasicMaterial({ color: 0x3b3b37 });
	descartaveisMat.push(matMacaneta);
	const geomMacaneta = new THREE.BoxGeometry(0.012, 0.055, 0.008);
	descartaveisGeom.push(geomMacaneta);
	const meshMacaneta = new THREE.Mesh(geomMacaneta, matMacaneta);
	meshMacaneta.position.set(0.015, 0.19, PORTA_LARGURA * 0.86);
	pivoFolha.add(meshMacaneta);
	grupo.add(pivoFolha);

	// Plaqueta "Contato" centralizada na folha da porta à altura do olhar (nunca colide visualmente com Vitrines)
	const texPlaqueta = criarTexturaPlaqueta('CONTATO', '#FAFAF8', '#1C1C1A', 'rgba(23,23,23,0.34)');
	descartaveisTex.push(texPlaqueta);
	const matPlaqueta = new THREE.MeshBasicMaterial({
		map: texPlaqueta,
		transparent: true,
		opacity: 0.96,
	});
	descartaveisMat.push(matPlaqueta);
	const geomPlaqueta = new THREE.PlaneGeometry(0.115, 0.029);
	geomPlaqueta.rotateY(Math.PI / 2);
	descartaveisGeom.push(geomPlaqueta);
	const meshPlaqueta = new THREE.Mesh(geomPlaqueta, matPlaqueta);
	meshPlaqueta.position.set(0.013, 0.455, PORTA_LARGURA * 0.48);
	pivoFolha.add(meshPlaqueta);

	// Hitbox invisível para detecção de hover apenas na porta
	const geomHit = new THREE.BoxGeometry(0.08, PORTA_ALTURA, PORTA_LARGURA + 0.16);
	geomHit.translate(0.01, -0.5 + PORTA_ALTURA * 0.5, 0.03);
	descartaveisGeom.push(geomHit);
	const matHit = new THREE.MeshBasicMaterial({ visible: false });
	descartaveisMat.push(matHit);
	const hitbox = new THREE.Mesh(geomHit, matHit);
	hitbox.name = 'p2-hitbox-porta';
	hitbox.userData.tipoAlvo = 'porta';
	grupo.add(hitbox);

	let hoverAtivo = false;
	let progresso = 0;

	const porta: PortaInterativa = {
		grupo,
		hitbox,
		definirHover: (ativo: boolean) => {
			hoverAtivo = ativo;
		},
		estaHover: () => hoverAtivo,
		atualizar: (dtS: number, bMin: number, zPortaCentro: number, opacidade: number) => {
			grupo.position.set(bMin, 0, zPortaCentro);
			grupo.visible = opacidade > 0.02;
			const alvo = hoverAtivo ? 1 : 0;
			const k = 1 - Math.exp(-dtS * 10);
			progresso += (alvo - progresso) * k;

			// Fresta de luz intensifica suavemente e folha entreabre ~4,5° para fora
			matFresta.opacity = (0.12 + 0.78 * progresso) * opacidade;
			matFilete.opacity = (0.22 + 0.76 * progresso) * opacidade;
			matPlaqueta.opacity = 0.94 * opacidade;
			pivoFolha.rotation.y = -0.075 * progresso;
		},
		destruir: () => {
			for (const g of descartaveisGeom) g.dispose();
			for (const m of descartaveisMat) m.dispose();
			for (const t of descartaveisTex) t.dispose();
		},
	};

	return {
		porta,
		uniformePorta: matFolha.userData.uniformesPedestalP1 as UniformesMaterialPedestalP1,
	};
}

export function criarConjuntoVitrinesP2(direcaoLuz: THREE.Vector3): ConjuntoVitrinesP2 {
	const grupoRaiz = new THREE.Group();
	grupoRaiz.name = 'p2-vitrines-raiz';

	const descartaveisGeom: THREE.BufferGeometry[] = [];
	const descartaveisMat: THREE.Material[] = [];
	const descartaveisTex: THREE.Texture[] = [];

	// Materiais compartilhados sob a luz real do Quarto (programa WebGL único, branco de museu nítido)
	const matBaseBranca = criarMaterialPedestalP1(direcaoLuz, '#FBFBF8');
	const matPedestalBranco = criarMaterialPedestalP1(direcaoLuz, '#F5F4F0');
	const matCinzaMedio = criarMaterialPedestalP1(direcaoLuz, '#908F8A');
	const matCinzaClaro = criarMaterialPedestalP1(direcaoLuz, '#BCBBB5');
	const matPassaporte = criarMaterialPedestalP1(direcaoLuz, '#BCBBB5');
	const matBarrasVidro = criarMaterialPedestalP1(direcaoLuz, '#76797E');
	const matBarrasDestaque = criarMaterialPedestalP1(direcaoLuz, '#262729');
	const matRodapeRecuo = new THREE.MeshBasicMaterial({ color: 0x4b4b47 });
	const matHitbox = new THREE.MeshBasicMaterial({ visible: false });

	descartaveisMat.push(
		matBaseBranca,
		matPedestalBranco,
		matCinzaMedio,
		matCinzaClaro,
		matPassaporte,
		matBarrasVidro,
		matBarrasDestaque,
		matRodapeRecuo,
		matHitbox,
	);

	const uniformesLuzExtras: UniformesLuzQuartoComuns[] = [
		matBaseBranca.userData.uniformesPedestalP1 as UniformesMaterialPedestalP1,
		matPedestalBranco.userData.uniformesPedestalP1 as UniformesMaterialPedestalP1,
		matCinzaMedio.userData.uniformesPedestalP1 as UniformesMaterialPedestalP1,
		matCinzaClaro.userData.uniformesPedestalP1 as UniformesMaterialPedestalP1,
		matPassaporte.userData.uniformesPedestalP1 as UniformesMaterialPedestalP1,
		matBarrasVidro.userData.uniformesPedestalP1 as UniformesMaterialPedestalP1,
		matBarrasDestaque.userData.uniformesPedestalP1 as UniformesMaterialPedestalP1,
	];

	const materiaisVidroPorObra: Record<IdObra, THREE.ShaderMaterial> = {} as Record<
		IdObra,
		THREE.ShaderMaterial
	>;
	const instancias = {} as Record<IdObra, InstanciaVitrine>;

	// Sub-estruturas mutáveis por modo de base (pedestal vs baixa)
	const nosPedestal: Record<
		IdObra,
		{
			meshPedestal: THREE.Mesh;
			meshRecuo: THREE.Mesh;
			grupoSuperior: THREE.Group;
			meshHitbox: THREE.Mesh;
			yPassaporteBase: number;
		}
	> = {} as never;

	for (const obra of OBRAS_P2) {
		const grupo = new THREE.Group();
		grupo.name = `p2-vitrine-${obra.id}`;

		// 1. Pedestal (ligeiramente recuado 1,6 cm para destacar o ressalto da base branca 12% H da Vitrine)
		const wP = obra.larguraVidroM + 0.03;
		const dP = obra.profundidadeVidroM + 0.03;
		const geomPed = new THREE.BoxGeometry(wP - 0.018, 1.0, dP - 0.018);
		geomPed.translate(0, 0.5, 0);
		descartaveisGeom.push(geomPed);
		const meshPedestal = new THREE.Mesh(geomPed, matPedestalBranco);
		meshPedestal.castShadow = true;
		meshPedestal.receiveShadow = true;
		grupo.add(meshPedestal);

		// Fresta de sombra arquitetônica no encontro com o piso (1,8 cm recuado)
		const geomRecuo = new THREE.BoxGeometry(wP - 0.04, 0.018, dP - 0.04);
		geomRecuo.translate(0, 0.009, 0);
		descartaveisGeom.push(geomRecuo);
		const meshRecuo = new THREE.Mesh(geomRecuo, matRodapeRecuo);
		meshRecuo.castShadow = false;
		meshRecuo.receiveShadow = false;
		grupo.add(meshRecuo);

		// 2. Grupo superior (deslocado em Y por alturaPedestalM): base branca 12% H + plaqueta + Mini-mundo + vidro + barras + passaporte
		const grupoSuperior = new THREE.Group();
		grupo.add(grupoSuperior);

		// Base branca 12% H sob o vidro
		const geomBaseBranca = new THREE.BoxGeometry(wP, obra.alturaBaseBrancaM, dP);
		geomBaseBranca.translate(0, obra.alturaBaseBrancaM * 0.5, 0);
		descartaveisGeom.push(geomBaseBranca);
		const meshBaseBranca = new THREE.Mesh(geomBaseBranca, matBaseBranca);
		meshBaseBranca.castShadow = true;
		meshBaseBranca.receiveShadow = true;
		grupoSuperior.add(meshBaseBranca);

		// Plaqueta frontal de galeria na base branca (etiqueta clara com borda fina e texto escuro)
		const texPlaqueta = criarTexturaPlaqueta(
			obra.nome.toUpperCase(),
			'#FAFAF8',
			'#1F1F1C',
			'rgba(23,23,23,0.28)',
		);
		descartaveisTex.push(texPlaqueta);
		const matPlaqueta = new THREE.MeshBasicMaterial({ map: texPlaqueta });
		descartaveisMat.push(matPlaqueta);
		const geomPlaq = new THREE.PlaneGeometry(0.28, 0.068);
		descartaveisGeom.push(geomPlaq);
		const meshPlaq = new THREE.Mesh(geomPlaq, matPlaqueta);
		meshPlaq.position.set(0, obra.alturaBaseBrancaM * 0.52, dP * 0.5 + 0.004);
		grupoSuperior.add(meshPlaq);

		// Mini-mundo em blocos cinza (2 malhas fundidas para leitura clara de volume)
		const { principal, detalhe } = criarSilhuetaMiniMundo(obra);
		principal.translate(0, obra.alturaBaseBrancaM, 0);
		detalhe.translate(0, obra.alturaBaseBrancaM, 0);
		descartaveisGeom.push(principal, detalhe);

		const meshMiniPrinc = new THREE.Mesh(principal, matCinzaMedio);
		meshMiniPrinc.castShadow = true;
		meshMiniPrinc.receiveShadow = true;
		const meshMiniDet = new THREE.Mesh(detalhe, matCinzaClaro);
		meshMiniDet.castShadow = true;
		meshMiniDet.receiveShadow = true;
		grupoSuperior.add(meshMiniPrinc, meshMiniDet);

		// Barras finas 3D das arestas do vidro (1 única chamada de desenho por Vitrine)
		const geomBarras = criarBarrasVidro(
			obra.larguraVidroM,
			obra.alturaVidroM,
			obra.profundidadeVidroM,
			obra.alturaBaseBrancaM,
		);
		descartaveisGeom.push(geomBarras);
		const meshArestas = new THREE.Mesh(geomBarras, matBarrasVidro);
		meshArestas.castShadow = false;
		meshArestas.receiveShadow = false;
		grupoSuperior.add(meshArestas);

		// Vidro sem transmission (Fresnel + brilho solar discreto)
		const matVidro = criarMaterialVidroMuseu(direcaoLuz);
		descartaveisMat.push(matVidro);
		materiaisVidroPorObra[obra.id] = matVidro;
		const geomVidro = new THREE.BoxGeometry(
			obra.larguraVidroM - 0.008,
			obra.alturaVidroM - 0.008,
			obra.profundidadeVidroM - 0.008,
		);
		geomVidro.translate(0, obra.alturaBaseBrancaM + obra.alturaVidroM * 0.5, 0);
		descartaveisGeom.push(geomVidro);
		const meshVidro = new THREE.Mesh(geomVidro, matVidro);
		meshVidro.castShadow = false;
		meshVidro.receiveShadow = false;
		meshVidro.renderOrder = 5;
		grupoSuperior.add(meshVidro);

		// Passaporte flutuante da TraceFarm (8% H acima do vidro, altura 34% H, volume cinza escultórico)
		let meshPassaporte: THREE.Mesh | null = null;
		let yPassaporteBase = 0;
		if (obra.passaporte) {
			const p = obra.passaporte;
			yPassaporteBase = obra.alturaBaseBrancaM + obra.alturaVidroM + p.vaoAcimaVidroM + p.alturaM * 0.5;
			const partesPass: THREE.BufferGeometry[] = [
				// Capa principal
				caixa(p.larguraM, p.alturaM, p.espessuraM, 0, 0, 0),
				// Lombada esquerda sutil
				caixa(p.espessuraM * 0.65, p.alturaM * 0.99, p.espessuraM * 1.12, -p.larguraM * 0.48, 0, 0),
				// Selo em relevo central na capa
				caixa(p.larguraM * 0.58, p.alturaM * 0.14, 0.008, 0.01, p.alturaM * 0.12, p.espessuraM * 0.5 + 0.003),
				caixa(p.larguraM * 0.24, p.larguraM * 0.24, 0.008, 0.01, -p.alturaM * 0.16, p.espessuraM * 0.5 + 0.003, 0, 0, Math.PI / 4),
			];
			const geomPass = fundirLista(partesPass);
			for (const g of partesPass) g.dispose();
			descartaveisGeom.push(geomPass);
			meshPassaporte = new THREE.Mesh(geomPass, matPassaporte);
			meshPassaporte.position.set(0, yPassaporteBase, 0);
			meshPassaporte.rotation.set(-0.08, 0.22, -0.05);
			meshPassaporte.castShadow = true;
			meshPassaporte.receiveShadow = true;
			grupoSuperior.add(meshPassaporte);
		}

		// Hitbox generosa em 1 unidade (ajustada na hora do layout para cobrir pedestal+vidro+passaporte)
		const geomHit = new THREE.BoxGeometry(1, 1, 1);
		geomHit.translate(0, 0.5, 0);
		descartaveisGeom.push(geomHit);
		const meshHitbox = new THREE.Mesh(geomHit, matHitbox);
		meshHitbox.name = `p2-hitbox-${obra.id}`;
		meshHitbox.userData.tipoAlvo = 'vitrine';
		meshHitbox.userData.obraId = obra.id;
		grupo.add(meshHitbox);

		grupo.visible = false;
		grupoRaiz.add(grupo);

		nosPedestal[obra.id] = {
			meshPedestal,
			meshRecuo,
			grupoSuperior,
			meshHitbox,
			yPassaporteBase,
		};

		const instancia: InstanciaVitrine = {
			obra,
			grupo,
			hitbox: meshHitbox,
			meshVidro,
			meshArestas,
			meshPassaporte,
			visivel: false,
			posicaoConfig: null,
			rotY: 0,
			escala: 1,
			alturaPedestalM: 0.7,
			alturaBaseTotalM: 0.7 + obra.alturaBaseBrancaM,
			alturaVidroM: obra.alturaVidroM,
			alturaTotalM:
				0.7 +
				obra.alturaBaseBrancaM +
				obra.alturaVidroM +
				(obra.passaporte ? obra.passaporte.vaoAcimaVidroM + obra.passaporte.alturaM : 0),
			larguraVidroM: obra.larguraVidroM,
			profundidadeVidroM: obra.profundidadeVidroM,
			centroMundo: new THREE.Vector3(),
			normalFrente: new THREE.Vector3(0, 0, 1),
			obbMundo: { cx: 0, cz: 0, meiaLargura: 0.1, meiaProfundidade: 0.1, cosR: 1, sinR: 0 },
			obterCantosVidroMundo: () => [],
			obterCantosTotalMundo: () => [],
		};

		const projetarCaixaLocal = (
			wM: number,
			y0M: number,
			y1M: number,
			dM: number,
		): THREE.Vector3[] => {
			const hw = (wM * 0.5) * U_POR_METRO;
			const hd = (dM * 0.5) * U_POR_METRO;
			const y0 = -0.5 + y0M * U_POR_METRO;
			const y1 = -0.5 + y1M * U_POR_METRO;
			const cosR = instancia.obbMundo.cosR;
			const sinR = instancia.obbMundo.sinR;
			const cx = instancia.obbMundo.cx;
			const cz = instancia.obbMundo.cz;
			const pts: THREE.Vector3[] = [];
			for (const sx of [-1, 1]) {
				for (const sy of [y0, y1]) {
					for (const sz of [-1, 1]) {
						const lx = sx * hw;
						const lz = sz * hd;
						// Rotação em Y por rotY: x' = lx*cos + lz*sin, z' = -lx*sin + lz*cos
						const wx = cx + lx * cosR + lz * sinR;
						const wz = cz - lx * sinR + lz * cosR;
						pts.push(new THREE.Vector3(wx, sy, wz));
					}
				}
			}
			return pts;
		};

		instancia.obterCantosVidroMundo = () =>
			projetarCaixaLocal(
				instancia.larguraVidroM,
				instancia.alturaBaseTotalM,
				instancia.alturaBaseTotalM + instancia.alturaVidroM,
				instancia.profundidadeVidroM,
			);

		instancia.obterCantosTotalMundo = () =>
			projetarCaixaLocal(
				instancia.larguraVidroM + 0.03 * instancia.escala,
				0,
				instancia.alturaTotalM,
				instancia.profundidadeVidroM + 0.03 * instancia.escala,
			);

		instancias[obra.id] = instancia;
	}

	const { porta, uniformePorta } = criarPortaInterativa(direcaoLuz);
	uniformesLuzExtras.push(uniformePorta);
	grupoRaiz.add(porta.grupo);

	let opacidadeEntradaAtual = 1;
	let destaqueAtual: IdObra | null = null;

	const aplicarLayout: ConjuntoVitrinesP2['aplicarLayout'] = (
		comp,
		futuras,
		base,
		sabotagem = 'nenhuma',
	) => {
		const posicoes = obterPosicoesAtivas(comp, futuras, sabotagem);
		const mapaPos = new Map(posicoes.map((p) => [p.obraId, p]));

		for (const obra of OBRAS_P2) {
			const inst = instancias[obra.id];
			const no = nosPedestal[obra.id];
			const pos = mapaPos.get(obra.id) ?? null;

			if (!pos) {
				inst.visivel = false;
				inst.posicaoConfig = null;
				inst.grupo.visible = false;
				continue;
			}

			const escala = pos.escala ?? 1.0;
			const hPed = base === 'pedestal' ? pos.alturaPedestalM : pos.alturaBaseBaixaM;
			const hBaseBranca = obra.alturaBaseBrancaM * escala;
			const hVidro = obra.alturaVidroM * escala;
			const hPassaporte = obra.passaporte
				? (obra.passaporte.vaoAcimaVidroM + obra.passaporte.alturaM) * escala
				: 0;
			const hTotal = hPed + hBaseBranca + hVidro + hPassaporte;
			const wVidro = obra.larguraVidroM * escala;
			const dVidro = obra.profundidadeVidroM * escala;
			const rotY = calcularRotYFrente(pos.uMetros, pos.vMetros, pos.alvoFrenteU, pos.alvoFrenteV);

			const pMundo = metrosParaMundo(pos.uMetros, 0, pos.vMetros);
			inst.grupo.position.copy(pMundo);
			inst.grupo.rotation.set(0, rotY, 0);
			inst.grupo.scale.setScalar(U_POR_METRO);

			// Pedestal e base superior
			const hPedLocal = hPed / escala;
			no.grupoSuperior.scale.setScalar(escala);
			no.grupoSuperior.position.set(0, hPed, 0);

			if (hPed > 0.005) {
				no.meshPedestal.visible = true;
				no.meshPedestal.scale.set(escala, Math.max(0.001, hPed - 0.014), escala);
				no.meshPedestal.position.set(0, 0.014, 0);
				no.meshRecuo.visible = true;
				no.meshRecuo.scale.set(escala, 1, escala);
			} else {
				no.meshPedestal.visible = false;
				no.meshRecuo.visible = true;
				no.meshRecuo.scale.set(escala, 0.6, escala);
				no.grupoSuperior.position.set(0, 0.008, 0);
			}
			void hPedLocal;

			// Hitbox um pouco mais generosa para facilitar toque e clique
			no.meshHitbox.scale.set(wVidro + 0.14, hTotal + 0.12, dVidro + 0.14);

			inst.visivel = true;
			inst.posicaoConfig = pos;
			inst.rotY = rotY;
			inst.escala = escala;
			inst.alturaPedestalM = hPed;
			inst.alturaBaseTotalM = hPed + hBaseBranca;
			inst.alturaVidroM = hVidro;
			inst.alturaTotalM = hTotal;
			inst.larguraVidroM = wVidro;
			inst.profundidadeVidroM = dVidro;
			inst.centroMundo.set(pMundo.x, -0.5 + hTotal * 0.5 * U_POR_METRO, pMundo.z);
			inst.normalFrente.set(Math.sin(rotY), 0, Math.cos(rotY)).normalize();
			inst.obbMundo = {
				cx: pMundo.x,
				cz: pMundo.z,
				meiaLargura: ((wVidro + 0.03 * escala) * 0.5) * U_POR_METRO,
				meiaProfundidade: ((dVidro + 0.03 * escala) * 0.5) * U_POR_METRO,
				cosR: Math.cos(rotY),
				sinR: Math.sin(rotY),
			};
			inst.grupo.visible = opacidadeEntradaAtual > 0.02;
		}
	};

	const definirVisibilidadeEntrada = (opacidade: number): void => {
		opacidadeEntradaAtual = Math.max(0, Math.min(1, opacidade));
		for (const obra of OBRAS_P2) {
			const inst = instancias[obra.id];
			inst.grupo.visible = inst.visivel && opacidadeEntradaAtual > 0.02;
			materiaisVidroPorObra[obra.id].uniforms.uOpacidadeGeral.value = opacidadeEntradaAtual;
		}
	};

	const definirDestaqueObra = (obraId: IdObra | null): void => {
		destaqueAtual = obraId;
		for (const obra of OBRAS_P2) {
			const ativo = obra.id === destaqueAtual;
			instancias[obra.id].meshArestas.material = ativo ? matBarrasDestaque : matBarrasVidro;
			materiaisVidroPorObra[obra.id].uniforms.uDestaque.value = ativo ? 1.0 : 0.0;
		}
	};

	const atualizarAnimacaoIdle: ConjuntoVitrinesP2['atualizarAnimacaoIdle'] = (
		tempoS,
		reduzido,
		focoObraId,
	) => {
		// Atualiza direção solar nos vidros
		const dirAtual = uniformesLuzExtras[0].uDirLuz.value;
		for (const obra of OBRAS_P2) {
			materiaisVidroPorObra[obra.id].uniforms.uDirLuz.value.copy(dirAtual);
		}
		// Movimento mínimo sutil só no passaporte da TraceFarm (pausa com movimento reduzido ou foco em outra Obra)
		const tf = instancias.tracefarm;
		if (tf.meshPassaporte) {
			const yBase = nosPedestal.tracefarm.yPassaporteBase;
			const ativo = !reduzido && (focoObraId === null || focoObraId === 'tracefarm');
			if (ativo) {
				tf.meshPassaporte.position.y = yBase + Math.sin(tempoS * 1.45) * 0.012;
				tf.meshPassaporte.rotation.y = 0.16 + Math.sin(tempoS * 0.65) * 0.06;
			} else {
				tf.meshPassaporte.position.y = yBase;
				tf.meshPassaporte.rotation.y = 0.16;
			}
		}
	};

	const obterAtivas = (): InstanciaVitrine[] =>
		OBRAS_P2.map((o) => instancias[o.id]).filter((i) => i.visivel);

	const destruir = (): void => {
		porta.destruir();
		for (const g of descartaveisGeom) g.dispose();
		for (const m of descartaveisMat) m.dispose();
		for (const t of descartaveisTex) t.dispose();
	};

	return {
		grupoRaiz,
		instancias,
		porta,
		uniformesLuzExtras,
		aplicarLayout,
		definirVisibilidadeEntrada,
		definirDestaqueObra,
		atualizarAnimacaoIdle,
		obterAtivas,
		destruir,
	};
}

/**
 * Calcula a distância exata (em unidades de mundo) entre um ponto 2D (px, pz) e um retângulo orientado (OBB).
 * Negativo indica penetração interna.
 */
export function distanciaPontoParaObb2D(px: number, pz: number, obb: CaixaObb2D): number {
	const dx = px - obb.cx;
	const dz = pz - obb.cz;
	// Inversa da rotação Y (rotY): lx = dx*cos - dz*sin, lz = dx*sin + dz*cos
	const lx = dx * obb.cosR - dz * obb.sinR;
	const lz = dx * obb.sinR + dz * obb.cosR;

	const ex = Math.abs(lx) - obb.meiaLargura;
	const ez = Math.abs(lz) - obb.meiaProfundidade;
	if (ex <= 0 && ez <= 0) {
		return Math.max(ex, ez);
	}
	return Math.hypot(Math.max(ex, 0), Math.max(ez, 0));
}

/**
 * Distância mínima em 3D (unidades de mundo) de um ponto para uma Vitrine (base + vidro + passaporte).
 */
export function distanciaPontoParaVitrineMundo(pos: THREE.Vector3, inst: InstanciaVitrine): number {
	const dXZ = distanciaPontoParaObb2D(pos.x, pos.z, inst.obbMundo);
	const yMin = -0.5;
	const yMax = -0.5 + inst.alturaTotalM * U_POR_METRO;
	const dY = pos.y < yMin ? yMin - pos.y : pos.y > yMax ? pos.y - yMax : 0;

	if (dXZ <= 0 && dY <= 0) {
		const penY = Math.min(pos.y - yMin, yMax - pos.y);
		return Math.max(dXZ, -penY);
	}
	return Math.hypot(Math.max(dXZ, 0), Math.max(dY, 0));
}

/**
 * Distância mínima exata (em metros) entre as projeções 2D (OBBs) de duas Vitrines.
 */
export function distanciaEntreObbMetros(a: CaixaObb2D, b: CaixaObb2D): number {
	const cantos = (o: CaixaObb2D): Array<[number, number]> => {
		const res: Array<[number, number]> = [];
		for (const sx of [-1, 1]) {
			for (const sz of [-1, 1]) {
				const lx = sx * o.meiaLargura;
				const lz = sz * o.meiaProfundidade;
				res.push([o.cx + lx * o.cosR + lz * o.sinR, o.cz - lx * o.sinR + lz * o.cosR]);
			}
		}
		return res;
	};
	const ptsA = cantos(a);
	const ptsB = cantos(b);

	// Amostra os 4 cantos + 4 meios das arestas de cada OBB contra a outra OBB (exato para folga convexa ≥ 0)
	const expandir = (pts: Array<[number, number]>): Array<[number, number]> => {
		// ordem dos cantos: (-,-), (-,+), (+,-), (+,+) → arestas (0,1),(1,3),(3,2),(2,0)
		const pares: Array<[number, number]> = [
			[0, 1],
			[1, 3],
			[3, 2],
			[2, 0],
		];
		const out: Array<[number, number]> = [...pts];
		for (const [i, j] of pares) {
			for (let k = 1; k <= 3; k++) {
				const f = k / 4;
				out.push([pts[i][0] + (pts[j][0] - pts[i][0]) * f, pts[i][1] + (pts[j][1] - pts[i][1]) * f]);
			}
		}
		return out;
	};

	let menorU = Infinity;
	for (const [x, z] of expandir(ptsA)) {
		const d = distanciaPontoParaObb2D(x, z, b);
		if (d < menorU) menorU = d;
	}
	for (const [x, z] of expandir(ptsB)) {
		const d = distanciaPontoParaObb2D(x, z, a);
		if (d < menorU) menorU = d;
	}
	return menorU / U_POR_METRO;
}

// Re-export auxiliar para telemetria/câmera
export { BORDA_MIN_INTERNA_P2, MAPA_OBRAS_P2 };
