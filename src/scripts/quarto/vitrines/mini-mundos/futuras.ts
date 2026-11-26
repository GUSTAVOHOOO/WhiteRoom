import type * as THREE from 'three';
import type {
	caixaTransformada as CaixaTransformadaFn,
	CINZA_BLOCO as CinzaBlocoConst,
	contarTriangulos as ContarTriangulosFn,
	criarCaixaBasePlana as CriarCaixaBasePlanaFn,
	fundirPartes as FundirPartesFn,
	prepararGeometria as PrepararGeometriaFn,
} from './geometria-comum';
import type { ContextoCriacaoMiniMundo, DefinicaoMiniMundo, InstanciaMiniMundo } from './tipos';

export interface AuxiliaresFuturas {
	CylinderGeometry: typeof THREE.CylinderGeometry;
	Mesh: typeof THREE.Mesh;
	caixaTransformada: typeof CaixaTransformadaFn;
	CINZA_BLOCO: typeof CinzaBlocoConst;
	contarTriangulos: typeof ContarTriangulosFn;
	criarCaixaBasePlana: typeof CriarCaixaBasePlanaFn;
	fundirPartes: typeof FundirPartesFn;
	prepararGeometria: typeof PrepararGeometriaFn;
}

export function criarMiniMundosFuturos(aux: AuxiliaresFuturas): {
	MINI_MUNDO_RASTREABILIDADE: DefinicaoMiniMundo;
	MINI_MUNDO_SOBRE: DefinicaoMiniMundo;
	MINI_MUNDO_CONTATO: DefinicaoMiniMundo;
} {
	const {
		CylinderGeometry,
		Mesh,
		caixaTransformada,
		CINZA_BLOCO,
		contarTriangulos,
		criarCaixaBasePlana,
		fundirPartes,
		prepararGeometria,
	} = aux;
	const T = { CylinderGeometry, Mesh };

	/** 5ª Obra reservada (?futuras): nós hexagonais conectados em cadeia (rastreabilidade) */
	const MINI_MUNDO_RASTREABILIDADE: DefinicaoMiniMundo = {
		id: 'rastreabilidade',
		nome: '5ª Obra',
		criar(escalaH: number, contexto: ContextoCriacaoMiniMundo): InstanciaMiniMundo {
			const H = escalaH;
			const h = (f: number): number => f * H;
			const ch = h(0.006);
			const partes: THREE.BufferGeometry[] = [];

			const base = criarCaixaBasePlana(h(0.76), h(0.04), h(0.66), ch, CINZA_BLOCO.medio);
			base.translate(0, h(0.02), 0);
			partes.push(base);

			const nos: Array<[number, number, number, string]> = [
				[-h(0.22), h(0.26), h(0.12), CINZA_BLOCO.claro],
				[0, h(0.42), -h(0.02), CINZA_BLOCO.destaque],
				[h(0.22), h(0.34), h(0.09), CINZA_BLOCO.claro],
				[-h(0.1), h(0.19), -h(0.18), CINZA_BLOCO.medio],
				[h(0.17), h(0.23), -h(0.16), CINZA_BLOCO.medio],
			];
			for (const [nx, nh, nz, cor] of nos) {
				const hex = new T.CylinderGeometry(h(0.095), h(0.102), nh, 6);
				hex.translate(nx, h(0.04) + nh * 0.5, nz);
				partes.push(prepararGeometria(hex, cor, true));
				hex.dispose();
			}
			partes.push(
				caixaTransformada(h(0.28), h(0.022), h(0.022), CINZA_BLOCO.escuro, {
					x: -h(0.11),
					y: h(0.24),
					z: h(0.05),
					rotY: 0.55,
					rotZ: 0.42,
				}),
				caixaTransformada(h(0.26), h(0.022), h(0.022), CINZA_BLOCO.escuro, {
					x: h(0.11),
					y: h(0.33),
					z: h(0.04),
					rotY: -0.45,
					rotZ: -0.25,
				}),
			);

			const geom = fundirPartes(partes);
			const mesh = new T.Mesh(geom, contexto.materialPrincipal);
			mesh.name = 'mini-mundo-rastreabilidade-corpo';
			mesh.castShadow = true;
			mesh.receiveShadow = true;

			return {
				objeto: mesh,
				objetoSimbolo: null,
				objetoSimboloForaDoVidro: false,
				ficha: {
					id: 'rastreabilidade',
					nome: '5ª Obra',
					modo: 'bloco-cinza',
					triangulos: contarTriangulos(geom),
					chamadas: 1,
					possuiObjetoSimboloForaDoVidro: false,
				},
				descartar() {
					geom.dispose();
				},
			};
		},
	};

	/** Vitrine da casa — Sobre (?futuras): cubo vazado arquitetônico remetendo à marca WhiteRoom */
	const MINI_MUNDO_SOBRE: DefinicaoMiniMundo = {
		id: 'sobre',
		nome: 'Sobre',
		criar(escalaH: number, contexto: ContextoCriacaoMiniMundo): InstanciaMiniMundo {
			const H = escalaH;
			const h = (f: number): number => f * H;
			const ch = h(0.006);
			const s = h(0.48);
			const e = h(0.075);
			const y0 = h(0.13);
			const partes: THREE.BufferGeometry[] = [];

			const base = criarCaixaBasePlana(h(0.58), h(0.045), h(0.58), ch, CINZA_BLOCO.medio);
			base.translate(0, h(0.0225), 0);
			partes.push(base);

			partes.push(
				caixaTransformada(s, s, e, CINZA_BLOCO.destaque, {
					x: 0,
					y: y0 + s * 0.5,
					z: -s * 0.5 + e * 0.5,
					chanfro: ch,
				}),
				caixaTransformada(e, s, s, CINZA_BLOCO.claro, {
					x: -s * 0.5 + e * 0.5,
					y: y0 + s * 0.5,
					z: 0,
					chanfro: ch,
				}),
				caixaTransformada(s, e, s, CINZA_BLOCO.medio, {
					x: 0,
					y: y0 + e * 0.5,
					z: 0,
					chanfro: ch,
				}),
				caixaTransformada(h(0.16), h(0.26), h(0.16), CINZA_BLOCO.escuro, {
					x: h(0.06),
					y: y0 + h(0.18),
					z: h(0.06),
					chanfro: ch,
				}),
			);

			const geom = fundirPartes(partes);
			const mesh = new T.Mesh(geom, contexto.materialPrincipal);
			mesh.name = 'mini-mundo-sobre-corpo';
			mesh.castShadow = true;
			mesh.receiveShadow = true;

			return {
				objeto: mesh,
				objetoSimbolo: null,
				objetoSimboloForaDoVidro: false,
				ficha: {
					id: 'sobre',
					nome: 'Sobre',
					modo: 'bloco-cinza',
					triangulos: contarTriangulos(geom),
					chamadas: 1,
					possuiObjetoSimboloForaDoVidro: false,
				},
				descartar() {
					geom.dispose();
				},
			};
		},
	};

	/** Vitrine da casa — Contato (?futuras): portal arquitetônico minimalista + placa */
	const MINI_MUNDO_CONTATO: DefinicaoMiniMundo = {
		id: 'contato',
		nome: 'Contato',
		criar(escalaH: number, contexto: ContextoCriacaoMiniMundo): InstanciaMiniMundo {
			const H = escalaH;
			const h = (f: number): number => f * H;
			const ch = h(0.006);
			const partes: THREE.BufferGeometry[] = [];

			const base = criarCaixaBasePlana(h(0.54), h(0.045), h(0.48), ch, CINZA_BLOCO.medio);
			base.translate(0, h(0.0225), 0);
			partes.push(base);

			partes.push(
				caixaTransformada(h(0.082), h(0.62), h(0.115), CINZA_BLOCO.destaque, {
					x: -h(0.175),
					y: h(0.35),
					z: -h(0.02),
					chanfro: ch,
				}),
				caixaTransformada(h(0.082), h(0.62), h(0.115), CINZA_BLOCO.destaque, {
					x: h(0.175),
					y: h(0.35),
					z: -h(0.02),
					chanfro: ch,
				}),
				caixaTransformada(h(0.44), h(0.086), h(0.115), CINZA_BLOCO.claro, {
					x: 0,
					y: h(0.635),
					z: -h(0.02),
					chanfro: ch,
				}),
				caixaTransformada(h(0.22), h(0.135), h(0.032), CINZA_BLOCO.escuro, {
					x: 0,
					y: h(0.33),
					z: h(0.115),
					rotX: -0.14,
					chanfro: ch * 0.7,
				}),
			);

			const geom = fundirPartes(partes);
			const mesh = new T.Mesh(geom, contexto.materialPrincipal);
			mesh.name = 'mini-mundo-contato-corpo';
			mesh.castShadow = true;
			mesh.receiveShadow = true;

			return {
				objeto: mesh,
				objetoSimbolo: null,
				objetoSimboloForaDoVidro: false,
				ficha: {
					id: 'contato',
					nome: 'Contato',
					modo: 'bloco-cinza',
					triangulos: contarTriangulos(geom),
					chamadas: 1,
					possuiObjetoSimboloForaDoVidro: false,
				},
				descartar() {
					geom.dispose();
				},
			};
		},
	};

	return { MINI_MUNDO_RASTREABILIDADE, MINI_MUNDO_SOBRE, MINI_MUNDO_CONTATO };
}
