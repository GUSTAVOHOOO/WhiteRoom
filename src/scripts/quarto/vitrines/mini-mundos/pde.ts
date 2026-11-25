import * as THREE from 'three';
import {
	caixaTransformada,
	CINZA_BLOCO,
	contarTriangulos,
	criarCaixaBasePlana,
	criarMaterialFallbackCinza,
	fundirPartes,
	prepararGeometria,
} from './geometria-comum';
import type { ContextoCriacaoMiniMundo, DefinicaoMiniMundo, InstanciaMiniMundo } from './tipos';

/**
 * Bloco cinza escultórico do PDE Solver Studio (escala H = 1,08 m):
 * - Mesa técnica chanfrada com eixos coordenados X/Y/Z discretos no canto traseiro.
 * - Superfície matemática 3D facetada (14×14 células) com pico gaussiano, sela e harmônica,
 *   espessura sólida fechada e 4 apoios calibrados nos cantos.
 * - Objeto-símbolo separado (dentro do vidro): sonda de gradiente + anel de nível sobre o pico da solução.
 */
export const MINI_MUNDO_PDE: DefinicaoMiniMundo = {
	id: 'pde',
	nome: 'PDE Solver Studio',
	criar(escalaH: number, contexto?: ContextoCriacaoMiniMundo): InstanciaMiniMundo {
		const H = escalaH;
		const h = (f: number): number => f * H;
		const ch = h(0.006);

		const sx = h(0.86);
		const sz = h(0.76);
		const partes: THREE.BufferGeometry[] = [];

		// 1. Base técnica chanfrada + degrau de referência de domínio
		const base = criarCaixaBasePlana(sx, h(0.05), sz, ch, CINZA_BLOCO.medio);
		base.translate(0, h(0.025), 0);
		partes.push(base);

		// 3 eixos cartesianos chanfrados no canto traseiro esquerdo (leitura técnica imediata)
		const xEixo = -sx * 0.45;
		const zEixo = -sz * 0.44;
		partes.push(
			caixaTransformada(h(0.018), h(0.68), h(0.018), CINZA_BLOCO.escuro, {
				x: xEixo,
				y: h(0.36),
				z: zEixo,
				chanfro: h(0.003),
			}),
			caixaTransformada(sx * 0.88, h(0.016), h(0.016), CINZA_BLOCO.escuro, {
				x: 0,
				y: h(0.062),
				z: zEixo,
				chanfro: h(0.003),
			}),
			caixaTransformada(h(0.016), h(0.016), sz * 0.86, CINZA_BLOCO.escuro, {
				x: xEixo,
				y: h(0.062),
				z: 0,
				chanfro: h(0.003),
			}),
		);
		// Marcas de escala discretas no eixo Y
		for (const fy of [0.22, 0.40, 0.58]) {
			partes.push(
				caixaTransformada(h(0.036), h(0.01), h(0.01), CINZA_BLOCO.medio, {
					x: xEixo + h(0.018),
					y: h(fy),
					z: zEixo,
				}),
			);
		}

		// 2. Superfície matemática 3D sólida (12×12 células facetadas com espessura fechada)
		const nx = 12;
		const nz = 12;
		const esp = h(0.044);
		const alturaOnda = (u: number, v: number): number => {
			const r2 = (u - 0.16) * (u - 0.16) + (v + 0.1) * (v + 0.1);
			const pico = 0.36 * Math.exp(-r2 * 2.9);
			const vale = -0.14 * Math.exp(-((u + 0.46) ** 2 + (v - 0.34) ** 2) * 3.6);
			const onda = 0.095 * Math.sin(u * Math.PI * 1.4) * Math.cos(v * Math.PI * 1.25);
			return h(0.33 + pico + vale + onda);
		};

		const posOnda: number[] = [];
		const corOnda: number[] = [];
		const cAlto = new THREE.Color(CINZA_BLOCO.destaque);
		const cMid = new THREE.Color(CINZA_BLOCO.claro);
		const cBaixo = new THREE.Color(CINZA_BLOCO.medio);
		const cBorda = new THREE.Color(CINZA_BLOCO.escuro);

		const pushTri = (
			a: [number, number, number],
			b: [number, number, number],
			c: [number, number, number],
			cor: THREE.Color,
		) => {
			posOnda.push(...a, ...b, ...c);
			for (let k = 0; k < 3; k++) corOnda.push(cor.r, cor.g, cor.b);
		};

		const pt = (ix: number, iz: number, offY = 0): [number, number, number] => {
			const u = (ix / nx) * 2 - 1;
			const v = (iz / nz) * 2 - 1;
			return [u * sx * 0.44, alturaOnda(u, v) + offY, v * sz * 0.44];
		};

		for (let iz = 0; iz < nz; iz++) {
			for (let ix = 0; ix < nx; ix++) {
				const t00 = pt(ix, iz, 0);
				const t10 = pt(ix + 1, iz, 0);
				const t01 = pt(ix, iz + 1, 0);
				const t11 = pt(ix + 1, iz + 1, 0);
				const yMed = (t00[1] + t10[1] + t01[1] + t11[1]) * 0.25;
				// Faixas discretas por nível de altura (evoca mapa de calor em estudo cinza)
				const corFace = yMed > h(0.50) ? cAlto : yMed > h(0.34) ? cMid : cBaixo;
				pushTri(t00, t01, t11, corFace);
				pushTri(t00, t11, t10, corFace);

				const b00 = pt(ix, iz, -esp);
				const b10 = pt(ix + 1, iz, -esp);
				const b01 = pt(ix, iz + 1, -esp);
				const b11 = pt(ix + 1, iz + 1, -esp);
				pushTri(b00, b11, b01, cBorda);
				pushTri(b00, b10, b11, cBorda);
			}
		}

		// Fechar as 4 bordas da placa matemática
		for (let i = 0; i < nx; i++) {
			for (const iz of [0, nz]) {
				const t0 = pt(i, iz, 0);
				const t1 = pt(i + 1, iz, 0);
				const b0 = pt(i, iz, -esp);
				const b1 = pt(i + 1, iz, -esp);
				if (iz === 0) {
					pushTri(t0, t1, b1, cBorda);
					pushTri(t0, b1, b0, cBorda);
				} else {
					pushTri(t0, b1, t1, cBorda);
					pushTri(t0, b0, b1, cBorda);
				}
			}
		}
		for (let j = 0; j < nz; j++) {
			for (const ix of [0, nx]) {
				const t0 = pt(ix, j, 0);
				const t1 = pt(ix, j + 1, 0);
				const b0 = pt(ix, j, -esp);
				const b1 = pt(ix, j + 1, -esp);
				if (ix === 0) {
					pushTri(t0, b1, t1, cBorda);
					pushTri(t0, b0, b1, cBorda);
				} else {
					pushTri(t0, t1, b1, cBorda);
					pushTri(t0, b1, b0, cBorda);
				}
			}
		}

		const geomOnda = new THREE.BufferGeometry();
		geomOnda.setAttribute('position', new THREE.Float32BufferAttribute(posOnda, 3));
		geomOnda.setAttribute('color', new THREE.Float32BufferAttribute(corOnda, 3));
		geomOnda.computeVertexNormals();
		partes.push(geomOnda);

		// 4 colunas discretas sustentando os cantos da malha
		for (const u of [-1, 1]) {
			for (const v of [-1, 1]) {
				const hCol = Math.max(h(0.08), alturaOnda(u, v) - esp - h(0.04));
				partes.push(
					caixaTransformada(h(0.022), hCol, h(0.022), CINZA_BLOCO.escuro, {
						x: u * sx * 0.42,
						y: h(0.045) + hCol * 0.5,
						z: v * sz * 0.42,
					}),
				);
			}
		}

		const geomPrincipal = fundirPartes(partes);
		const matFallbackPrinc = contexto ? null : criarMaterialFallbackCinza();
		const meshPrincipal = new THREE.Mesh(
			geomPrincipal,
			contexto?.materialPrincipal ?? matFallbackPrinc!,
		);
		meshPrincipal.name = 'mini-mundo-pde-corpo';
		meshPrincipal.castShadow = true;
		meshPrincipal.receiveShadow = true;

		// 3. Objeto-símbolo separado (dentro do vidro): sonda de gradiente + anel de nível sobre o pico
		const xPico = 0.16 * sx * 0.44;
		const zPico = -0.1 * sz * 0.44;
		const yPico = alturaOnda(0.16, -0.1);

		const partesSimb: THREE.BufferGeometry[] = [];
		const anel = new THREE.TorusGeometry(h(0.095), h(0.011), 6, 12);
		anel.rotateX(Math.PI / 2);
		partesSimb.push(prepararGeometria(anel, CINZA_BLOCO.destaque, true));
		anel.dispose();

		const octa = new THREE.OctahedronGeometry(h(0.048), 0);
		octa.scale(0.85, 1.45, 0.85);
		octa.translate(0, h(0.06), 0);
		partesSimb.push(prepararGeometria(octa, CINZA_BLOCO.escuro, true));
		octa.dispose();

		const geomSimbolo = fundirPartes(partesSimb);
		const matFallbackSimb = contexto ? null : criarMaterialFallbackCinza();
		const meshSimbolo = new THREE.Mesh(
			geomSimbolo,
			contexto?.materialSimbolo ?? matFallbackSimb!,
		);
		meshSimbolo.name = 'objeto-simbolo-pde-sonda';
		meshSimbolo.position.set(xPico, yPico + h(0.08), zPico);
		meshSimbolo.castShadow = true;
		meshSimbolo.receiveShadow = true;

		const ySimbBase = meshSimbolo.position.y;
		const triangulos = contarTriangulos(geomPrincipal) + contarTriangulos(geomSimbolo);

		return {
			objeto: meshPrincipal,
			objetoSimbolo: meshSimbolo,
			objetoSimboloForaDoVidro: false,
			ficha: {
				id: 'pde',
				nome: 'PDE Solver Studio',
				modo: 'bloco-cinza',
				triangulos,
				chamadas: 2,
				possuiObjetoSimboloForaDoVidro: false,
			},
			quadro(tempoSeg: number, emFoco: boolean) {
				const amp = emFoco ? h(0.014) : h(0.007);
				meshSimbolo.position.y = ySimbBase + Math.sin((tempoSeg * Math.PI * 2) / 5.2) * amp;
				meshSimbolo.rotation.y = tempoSeg * (emFoco ? 0.45 : 0.2);
			},
			descartar() {
				geomPrincipal.dispose();
				geomSimbolo.dispose();
				matFallbackPrinc?.dispose();
				matFallbackSimb?.dispose();
			},
		};
	},
};
