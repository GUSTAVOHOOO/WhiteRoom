import * as THREE from 'three';
import {
	caixaTransformada,
	CINZA_BLOCO,
	contarTriangulos,
	criarCaixaBasePlana,
	criarMaterialFallbackCinza,
	fundirPartes,
} from './geometria-comum';
import type { ContextoCriacaoMiniMundo, DefinicaoMiniMundo, InstanciaMiniMundo } from './tipos';

/**
 * Bloco cinza escultórico da SETAC² 2026 (escala H = 1,24 m, silhueta vertical):
 * - Monitor CRT retrô chanfrado sobre base giratória, moldura recuada de tela,
 *   traseira afunilada de tubo de raios catódicos e teclado inclinado com fileiras de teclas.
 * - Objeto-símbolo separado: 3 janelas retrô flutuantes em camadas ascendentes acima do monitor.
 */
export const MINI_MUNDO_SETAC2: DefinicaoMiniMundo = {
	id: 'setac2',
	nome: 'SETAC² 2026',
	criar(escalaH: number, contexto?: ContextoCriacaoMiniMundo): InstanciaMiniMundo {
		const H = escalaH;
		const h = (f: number): number => f * H;
		const ch = h(0.006);

		const partes: THREE.BufferGeometry[] = [];
		const xMon = -h(0.032);

		// 1. Pedestal giratório do monitor CRT
		const peBase = criarCaixaBasePlana(h(0.29), h(0.04), h(0.25), ch, CINZA_BLOCO.medio);
		peBase.translate(xMon, h(0.02), -h(0.02));
		partes.push(peBase);

		partes.push(
			caixaTransformada(h(0.145), h(0.056), h(0.145), CINZA_BLOCO.escuro, {
				x: xMon,
				y: h(0.068),
				z: -h(0.02),
				chanfro: ch * 0.7,
			}),
		);

		// 2. Gabinete frontal chanfrado do CRT + recuo real da tela
		partes.push(
			caixaTransformada(h(0.45), h(0.365), h(0.185), CINZA_BLOCO.destaque, {
				x: xMon,
				y: h(0.278),
				z: h(0.016),
				chanfro: ch,
			}),
			// Tela interna recuada em tom mais escuro para leitura imediata de monitor
			caixaTransformada(h(0.34), h(0.255), h(0.02), CINZA_BLOCO.escuro, {
				x: xMon,
				y: h(0.285),
				z: h(0.104),
			}),
		);

		// 4 barras da moldura frontal da tela (dão profundidade real ao bezel)
		partes.push(
			caixaTransformada(h(0.39), h(0.032), h(0.028), CINZA_BLOCO.claro, {
				x: xMon,
				y: h(0.43),
				z: h(0.114),
				chanfro: ch * 0.6,
			}),
			caixaTransformada(h(0.39), h(0.044), h(0.028), CINZA_BLOCO.claro, {
				x: xMon,
				y: h(0.138),
				z: h(0.114),
				chanfro: ch * 0.6,
			}),
			caixaTransformada(h(0.032), h(0.305), h(0.028), CINZA_BLOCO.claro, {
				x: xMon - h(0.18),
				y: h(0.288),
				z: h(0.114),
				chanfro: ch * 0.6,
			}),
			caixaTransformada(h(0.032), h(0.305), h(0.028), CINZA_BLOCO.claro, {
				x: xMon + h(0.18),
				y: h(0.288),
				z: h(0.114),
				chanfro: ch * 0.6,
			}),
		);

		// Traseira afunilada do tubo CRT (2 degraus limpos)
		partes.push(
			caixaTransformada(h(0.33), h(0.275), h(0.205), CINZA_BLOCO.medio, {
				x: xMon,
				y: h(0.275),
				z: -h(0.165),
				chanfro: ch,
			}),
			caixaTransformada(h(0.21), h(0.19), h(0.105), CINZA_BLOCO.escuro, {
				x: xMon,
				y: h(0.268),
				z: -h(0.30),
				chanfro: ch * 0.8,
			}),
		);

		// 3. Teclado retrô inclinado com blocos de teclas na frente
		partes.push(
			caixaTransformada(h(0.42), h(0.032), h(0.155), CINZA_BLOCO.claro, {
				x: -h(0.015),
				y: h(0.028),
				z: h(0.215),
				rotX: 0.14,
				chanfro: ch * 0.7,
			}),
			caixaTransformada(h(0.27), h(0.016), h(0.095), CINZA_BLOCO.medio, {
				x: -h(0.055),
				y: h(0.044),
				z: h(0.215),
				rotX: 0.14,
			}),
			caixaTransformada(h(0.082), h(0.016), h(0.095), CINZA_BLOCO.medio, {
				x: h(0.135),
				y: h(0.044),
				z: h(0.215),
				rotX: 0.14,
			}),
		);

		const geomPrincipal = fundirPartes(partes);
		const matFallbackPrinc = contexto ? null : criarMaterialFallbackCinza();
		const meshPrincipal = new THREE.Mesh(
			geomPrincipal,
			contexto?.materialPrincipal ?? matFallbackPrinc!,
		);
		meshPrincipal.name = 'mini-mundo-setac2-corpo';
		meshPrincipal.castShadow = true;
		meshPrincipal.receiveShadow = true;

		// 4. Objeto-símbolo separado: 3 janelas retrô flutuantes com barra de título e botões
		const partesJanelas: THREE.BufferGeometry[] = [];
		const janelas: Array<{
			w: number;
			hJ: number;
			x: number;
			y: number;
			z: number;
			rotY: number;
		}> = [
			{ w: h(0.31), hJ: h(0.22), x: h(0.145), y: h(0.64), z: h(0.065), rotY: -0.18 },
			{ w: h(0.275), hJ: h(0.195), x: -h(0.125), y: h(0.78), z: -h(0.05), rotY: 0.14 },
			{ w: h(0.215), hJ: h(0.155), x: h(0.195), y: h(0.445), z: h(0.135), rotY: -0.24 },
		];
		for (const j of janelas) {
			const cosR = Math.cos(j.rotY);
			const sinR = Math.sin(j.rotY);
			// Corpo da janela
			partesJanelas.push(
				caixaTransformada(j.w, j.hJ, h(0.024), CINZA_BLOCO.destaque, {
					x: j.x,
					y: j.y,
					z: j.z,
					rotY: j.rotY,
					chanfro: ch * 0.6,
				}),
			);
			// Barra de título escura no topo
			const hBarra = j.hJ * 0.2;
			partesJanelas.push(
				caixaTransformada(j.w * 0.98, hBarra, h(0.028), CINZA_BLOCO.escuro, {
					x: j.x,
					y: j.y + j.hJ * 0.5 - hBarra * 0.45,
					z: j.z,
					rotY: j.rotY,
				}),
			);
			// Painel interno recuado
			const offZ = h(0.006);
			partesJanelas.push(
				caixaTransformada(j.w * 0.84, j.hJ * 0.56, h(0.016), CINZA_BLOCO.medio, {
					x: j.x + offZ * sinR,
					y: j.y - j.hJ * 0.08,
					z: j.z + offZ * cosR,
					rotY: j.rotY,
				}),
			);
		}

		const geomSimbolo = fundirPartes(partesJanelas);
		const matFallbackSimb = contexto ? null : criarMaterialFallbackCinza();
		const meshSimbolo = new THREE.Mesh(
			geomSimbolo,
			contexto?.materialSimbolo ?? matFallbackSimb!,
		);
		meshSimbolo.name = 'objeto-simbolo-setac2-janelas';
		meshSimbolo.castShadow = true;
		meshSimbolo.receiveShadow = true;

		const triangulos = contarTriangulos(geomPrincipal) + contarTriangulos(geomSimbolo);

		return {
			objeto: meshPrincipal,
			objetoSimbolo: meshSimbolo,
			objetoSimboloForaDoVidro: false,
			ficha: {
				id: 'setac2',
				nome: 'SETAC² 2026',
				modo: 'bloco-cinza',
				triangulos,
				chamadas: 2,
				possuiObjetoSimboloForaDoVidro: false,
			},
			quadro(tempoSeg: number, emFoco: boolean) {
				const amp = emFoco ? h(0.012) : h(0.006);
				meshSimbolo.position.y = Math.sin((tempoSeg * Math.PI * 2) / 5.8) * amp;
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
