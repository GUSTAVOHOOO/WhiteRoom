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
 * Bloco cinza escultórico da Obra Clipes (escala H = 1,05 m, formato panorâmico):
 * - Bancada arquitetônica de edição sobre dois cavaletes afunilados.
 * - 3 trilhas em camadas: vídeo principal (blocos largos chanfrados), cortes/legendas (meio)
 *   e forma de onda de áudio (11 barras cadenciadas na frente).
 * - Objeto-símbolo separado: agulha/cursor vertical de playhead cortando limpo as 3 trilhas.
 */
export const MINI_MUNDO_CLIPES: DefinicaoMiniMundo = {
	id: 'clipes',
	nome: 'Clipes',
	criar(escalaH: number, contexto?: ContextoCriacaoMiniMundo): InstanciaMiniMundo {
		const H = escalaH;
		const h = (f: number): number => f * H;
		const ch = h(0.006);

		const wt = h(1.16);
		const dt = h(0.44);
		const yMesa = h(0.145);
		const partes: THREE.BufferGeometry[] = [];

		// 1. Bancada panorâmica chanfrada + 2 cavaletes esculturais limpos
		const mesa = criarCaixaBasePlana(wt, h(0.052), dt, ch, CINZA_BLOCO.medio);
		mesa.translate(0, yMesa, 0);
		partes.push(mesa);

		for (const sx of [-0.36, 0.36]) {
			const pe = criarCaixaBasePlana(h(0.088), yMesa - h(0.022), dt * 0.78, ch * 0.8, CINZA_BLOCO.escuro);
			pe.translate(wt * sx, (yMesa - h(0.022)) * 0.5, 0);
			partes.push(pe);
		}
		// Trilho frontal sutil de régua de tempo
		partes.push(
			caixaTransformada(wt * 0.94, h(0.016), h(0.018), CINZA_BLOCO.escuro, {
				x: 0,
				y: yMesa + h(0.032),
				z: dt * 0.44,
			}),
		);

		const yTopoMesa = yMesa + h(0.026);

		// 2. Faixa traseira: clipes de vídeo principal (blocos largos chanfrados com respiro)
		const faixaVideo: Array<[number, number, number]> = [
			[-h(0.39), h(0.28), h(0.155)],
			[-h(0.03), h(0.37), h(0.195)],
			[h(0.36), h(0.31), h(0.145)],
		];
		for (const [cx, cw, chB] of faixaVideo) {
			partes.push(
				caixaTransformada(cw, chB, h(0.095), CINZA_BLOCO.destaque, {
					x: cx,
					y: yTopoMesa + chB * 0.5,
					z: -h(0.13),
					chanfro: ch,
				}),
			);
			// Aba superior marcando o corte de cena
			partes.push(
				caixaTransformada(cw * 0.88, h(0.014), h(0.068), CINZA_BLOCO.medio, {
					x: cx,
					y: yTopoMesa + chB + h(0.007),
					z: -h(0.13),
				}),
			);
		}

		// 3. Faixa central: cortes / legendas em ritmo alternado
		const faixaCortes: Array<[number, number, number, string]> = [
			[-h(0.43), h(0.18), h(0.095), CINZA_BLOCO.medio],
			[-h(0.15), h(0.25), h(0.125), CINZA_BLOCO.claro],
			[h(0.18), h(0.29), h(0.112), CINZA_BLOCO.claro],
			[h(0.45), h(0.15), h(0.088), CINZA_BLOCO.medio],
		];
		for (const [cx, cw, chB, cor] of faixaCortes) {
			partes.push(
				caixaTransformada(cw, chB, h(0.082), cor, {
					x: cx,
					y: yTopoMesa + chB * 0.5,
					z: 0,
					chanfro: ch * 0.85,
				}),
			);
		}

		// 4. Faixa frontal: envelope de áudio em 11 barras cadenciadas
		const alturasAudio = [0.045, 0.082, 0.115, 0.068, 0.138, 0.092, 0.055, 0.124, 0.105, 0.072, 0.048];
		for (let i = 0; i < alturasAudio.length; i++) {
			const x = -h(0.48) + i * h(0.096);
			const ha = h(alturasAudio[i]);
			partes.push(
				caixaTransformada(h(0.062), ha, h(0.062), CINZA_BLOCO.claro, {
					x,
					y: yTopoMesa + ha * 0.5,
					z: h(0.125),
					chanfro: ch * 0.65,
				}),
			);
		}

		const geomPrincipal = fundirPartes(partes);
		const matFallbackPrinc = contexto ? null : criarMaterialFallbackCinza();
		const meshPrincipal = new THREE.Mesh(
			geomPrincipal,
			contexto?.materialPrincipal ?? matFallbackPrinc!,
		);
		meshPrincipal.name = 'mini-mundo-clipes-corpo';
		meshPrincipal.castShadow = true;
		meshPrincipal.receiveShadow = true;

		// 5. Objeto-símbolo separado: cursor / playhead vertical esbelto sobre a timeline
		const partesCursor: THREE.BufferGeometry[] = [];
		const hHaste = h(0.60);
		partesCursor.push(
			// Haste vertical fina
			caixaTransformada(h(0.022), hHaste, h(0.024), CINZA_BLOCO.escuro, {
				x: 0,
				y: hHaste * 0.5,
				z: 0,
				chanfro: h(0.003),
			}),
			// Travessa horizontal varrendo as 3 faixas
			caixaTransformada(h(0.018), h(0.022), dt * 1.06, CINZA_BLOCO.escuro, {
				x: 0,
				y: h(0.22),
				z: 0,
				chanfro: h(0.003),
			}),
		);
		// Ponteira triangular invertida (cabeça de playhead) no topo
		const cabeca = new THREE.CylinderGeometry(h(0.072), h(0.008), h(0.115), 4);
		cabeca.rotateY(Math.PI / 4);
		cabeca.scale(1.0, 1.0, 0.46);
		cabeca.translate(0, hHaste + h(0.048), 0);
		partesCursor.push(prepararGeometria(cabeca, CINZA_BLOCO.destaque, true));
		cabeca.dispose();

		const geomSimbolo = fundirPartes(partesCursor);
		const matFallbackSimb = contexto ? null : criarMaterialFallbackCinza();
		const meshSimbolo = new THREE.Mesh(
			geomSimbolo,
			contexto?.materialSimbolo ?? matFallbackSimb!,
		);
		meshSimbolo.name = 'objeto-simbolo-clipes-cursor';
		const xCursorBase = h(0.08);
		meshSimbolo.position.set(xCursorBase, yTopoMesa, 0);
		meshSimbolo.castShadow = true;
		meshSimbolo.receiveShadow = true;

		const triangulos = contarTriangulos(geomPrincipal) + contarTriangulos(geomSimbolo);

		return {
			objeto: meshPrincipal,
			objetoSimbolo: meshSimbolo,
			objetoSimboloForaDoVidro: false,
			ficha: {
				id: 'clipes',
				nome: 'Clipes',
				modo: 'bloco-cinza',
				triangulos,
				chamadas: 2,
				possuiObjetoSimboloForaDoVidro: false,
			},
			quadro(tempoSeg: number, emFoco: boolean) {
				const curso = emFoco ? h(0.14) : h(0.05);
				meshSimbolo.position.x = xCursorBase + Math.sin((tempoSeg * Math.PI * 2) / 6.0) * curso;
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
