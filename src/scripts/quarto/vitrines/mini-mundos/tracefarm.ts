import * as THREE from 'three';
import {
	caixaTransformada,
	CINZA_BLOCO,
	contarTriangulos,
	criarCaixaBasePlana,
	criarMassaFacetada,
	criarMaterialFallbackCinza,
	fundirPartes,
	prepararGeometria,
} from './geometria-comum';
import type { ContextoCriacaoMiniMundo, DefinicaoMiniMundo, InstanciaMiniMundo } from './tipos';

/**
 * Bloco cinza escultórico da Obra TraceFarm (escala H = 1,05 m):
 * - Terreno em 3 patamares topográficos (16%, 26%, 38% H) + bolsão rebaixado de água à frente-esquerda.
 * - Ipê-amarelo facetado (58% H) com tronco torcido e copa dobrada em 3 massas.
 * - Casa do Mel limpa no patamar alto (26% H) com pilares, laje, fresta superior e telhado em beiral.
 * - 4 colmeias Langstroth em cavalete (13% H) em arco + 3 pedras facetadas (8% H) + trilha em S com 3 marcos.
 * - Objeto-símbolo separado FORA DO VIDRO: Passaporte de origem (34% H, 8% H acima da tampa),
 *   com capa entreaberta, canto chanfrado e selo hexagonal em relevo.
 */
export const MINI_MUNDO_TRACEFARM: DefinicaoMiniMundo = {
	id: 'tracefarm',
	nome: 'TraceFarm',
	criar(escalaH: number, contexto?: ContextoCriacaoMiniMundo): InstanciaMiniMundo {
		const H = escalaH;
		const h = (f: number): number => f * H;
		const ch = h(0.006); // chanfro útil 0,6% H

		const partes: THREE.BufferGeometry[] = [];

		// 1. Terreno em 3 patamares topográficos (1,04 × 0,79 H com respiro interno do vidro)
		const wTer = h(1.04);
		const dTer = h(0.79);
		const p1 = h(0.155);
		const p2 = h(0.255);
		const p3 = h(0.365);

		// Subsolo contínuo + patamar 1 (frente)
		const baseP1 = criarCaixaBasePlana(wTer, p1, dTer, ch, CINZA_BLOCO.medio);
		baseP1.translate(0, p1 * 0.5, 0);
		partes.push(baseP1);

		// Rebaixo escultórico do bolsão de água (frente-esquerda)
		partes.push(
			caixaTransformada(h(0.30), h(0.022), h(0.22), CINZA_BLOCO.escuro, {
				x: -h(0.29),
				y: p1 + h(0.004),
				z: h(0.20),
				rotY: 0.12,
			}),
		);

		// Patamar 2 (meio-esquerda e vale das colmeias)
		const baseP2 = criarCaixaBasePlana(h(0.84), p2 - p1 + h(0.01), h(0.52), ch, CINZA_BLOCO.claro);
		baseP2.translate(-h(0.06), p1 + (p2 - p1) * 0.5, -h(0.11));
		partes.push(baseP2);

		// Patamar 3 (platô alto fundo-direita da Casa do Mel)
		const baseP3 = criarCaixaBasePlana(h(0.50), p3 - p2 + h(0.01), h(0.38), ch, CINZA_BLOCO.medio);
		baseP3.translate(h(0.24), p2 + (p3 - p2) * 0.5, -h(0.18));
		partes.push(baseP3);

		// 2. Trilha em S com degraus e 3 marcos de lote
		const trechosTrilha: Array<[number, number, number, number, number, number]> = [
			[-h(0.03), p1 + h(0.008), h(0.28), h(0.092), h(0.18), 0.24],
			[h(0.03), p1 + h(0.045), h(0.14), h(0.082), h(0.12), -0.32],
			[h(0.06), p2 + h(0.008), h(0.02), h(0.076), h(0.16), -0.38],
			[h(0.14), p2 + h(0.055), -h(0.06), h(0.068), h(0.11), 0.22],
			[h(0.20), p3 + h(0.008), -h(0.11), h(0.064), h(0.10), 0.14],
		];
		for (const [tx, ty, tz, tw, td, rotY] of trechosTrilha) {
			partes.push(
				caixaTransformada(tw, h(0.016), td, CINZA_BLOCO.destaque, {
					x: tx,
					y: ty,
					z: tz,
					rotY,
				}),
			);
		}
		// 3 marcos de lote ao longo da trilha
		const marcos: Array<[number, number, number]> = [
			[h(0.04), p1, h(0.26)],
			[-h(0.02), p2, h(0.05)],
			[h(0.11), p3, -h(0.07)],
		];
		for (const [mx, my, mz] of marcos) {
			partes.push(
				caixaTransformada(h(0.024), h(0.048), h(0.024), CINZA_BLOCO.escuro, {
					x: mx,
					y: my + h(0.024),
					z: mz,
					chanfro: h(0.003),
				}),
			);
		}

		// 3. Massa 1: Ipê-amarelo principal (58% H, natureza facetada com copa em papel dobrado)
		const xIpe = -h(0.29);
		const zIpe = -h(0.07);
		const yIpe = p2;
		const troncoBase = new THREE.CylinderGeometry(h(0.026), h(0.048), h(0.15), 6);
		troncoBase.translate(xIpe, yIpe + h(0.075), zIpe);
		partes.push(prepararGeometria(troncoBase, CINZA_BLOCO.escuro, true));
		troncoBase.dispose();

		const troncoMeio = new THREE.CylinderGeometry(h(0.018), h(0.028), h(0.16), 6);
		troncoMeio.rotateZ(-0.14);
		troncoMeio.rotateX(0.08);
		troncoMeio.translate(xIpe + h(0.018), yIpe + h(0.21), zIpe + h(0.01));
		partes.push(prepararGeometria(troncoMeio, CINZA_BLOCO.escuro, true));
		troncoMeio.dispose();

		// 3 volumes dobrados de copa (silhueta assimétrica de ipê, não bola)
		partes.push(
			criarMassaFacetada({
				raioX: h(0.205),
				raioY: h(0.128),
				raioZ: h(0.175),
				semente: 'tf/copa-principal',
				corHex: CINZA_BLOCO.destaque,
				achatarBase: -0.45,
				x: xIpe + h(0.02),
				y: yIpe + h(0.39),
				z: zIpe,
				rotY: 0.4,
			}),
			criarMassaFacetada({
				raioX: h(0.135),
				raioY: h(0.095),
				raioZ: h(0.125),
				semente: 'tf/copa-dir',
				corHex: CINZA_BLOCO.claro,
				achatarBase: -0.5,
				x: xIpe + h(0.145),
				y: yIpe + h(0.335),
				z: zIpe + h(0.065),
				rotY: 1.5,
			}),
			criarMassaFacetada({
				raioX: h(0.125),
				raioY: h(0.092),
				raioZ: h(0.115),
				semente: 'tf/copa-esq',
				corHex: CINZA_BLOCO.claro,
				achatarBase: -0.5,
				x: xIpe - h(0.105),
				y: yIpe + h(0.33),
				z: zIpe - h(0.045),
				rotY: 2.4,
			}),
		);

		// Mata baixa de fundo-esquerda fechando a composição
		partes.push(
			criarMassaFacetada({
				raioX: h(0.14),
				raioY: h(0.095),
				raioZ: h(0.115),
				semente: 'tf/mata-1',
				corHex: CINZA_BLOCO.escuro,
				achatarBase: -0.4,
				x: -h(0.38),
				y: p2 + h(0.06),
				z: -h(0.28),
			}),
			criarMassaFacetada({
				raioX: h(0.12),
				raioY: h(0.08),
				raioZ: h(0.105),
				semente: 'tf/mata-2',
				corHex: CINZA_BLOCO.escuro,
				achatarBase: -0.4,
				x: -h(0.19),
				y: p2 + h(0.05),
				z: -h(0.30),
			}),
		);

		// 4. Massa 2: Casa do Mel brasileira limpa no Patamar 3 (26% H, fabricado com chanfro)
		const xCasa = h(0.25);
		const zCasa = -h(0.17);
		const rotCasa = -0.22;
		const cosC = Math.cos(rotCasa);
		const sinC = Math.sin(rotCasa);
		const naCasa = (lx: number, ly: number, lz: number): [number, number, number] => [
			xCasa + lx * cosC + lz * sinC,
			p3 + ly,
			zCasa - lx * sinC + lz * cosC,
		];

		// Pilares e laje elevada
		for (const sx of [-0.11, 0.11]) {
			for (const sz of [-0.075, 0.075]) {
				const [px, py, pz] = naCasa(h(sx), h(0.016), h(sz));
				partes.push(
					caixaTransformada(h(0.022), h(0.032), h(0.022), CINZA_BLOCO.escuro, {
						x: px,
						y: py,
						z: pz,
						rotY: rotCasa,
					}),
				);
			}
		}
		{
			const [px, py, pz] = naCasa(0, h(0.04), 0);
			partes.push(
				caixaTransformada(h(0.28), h(0.018), h(0.21), CINZA_BLOCO.medio, {
					x: px,
					y: py,
					z: pz,
					rotY: rotCasa,
					chanfro: ch * 0.7,
				}),
			);
		}
		// Corpo principal + janela recortada em relevo + fresta de ventilação + telhado inclinado em beiral
		{
			const [px, py, pz] = naCasa(0, h(0.118), 0);
			partes.push(
				caixaTransformada(h(0.245), h(0.138), h(0.175), CINZA_BLOCO.destaque, {
					x: px,
					y: py,
					z: pz,
					rotY: rotCasa,
					chanfro: ch,
				}),
			);
		}
		{
			const [px, py, pz] = naCasa(0, h(0.198), 0);
			partes.push(
				caixaTransformada(h(0.228), h(0.022), h(0.158), CINZA_BLOCO.escuro, {
					x: px,
					y: py,
					z: pz,
					rotY: rotCasa,
				}),
			);
		}
		{
			const [px, py, pz] = naCasa(0, h(0.222), 0);
			partes.push(
				caixaTransformada(h(0.32), h(0.022), h(0.245), CINZA_BLOCO.medio, {
					x: px,
					y: py,
					z: pz,
					rotX: 0.11,
					rotY: rotCasa,
					chanfro: ch * 0.8,
				}),
			);
		}

		// 5. Massa 3: 4 Colmeias Langstroth em cavalete (13% H) em arco
		const colmeias: Array<[number, number, number, number]> = [
			[-h(0.11), p2, h(0.06), 0.18],
			[-h(0.02), p2, -h(0.06), -0.1],
			[h(0.09), p2, h(0.13), -0.25],
			[h(0.33), p1, h(0.19), -0.35],
		];
		for (const [cx, cy, cz, cr] of colmeias) {
			// Cavalete
			partes.push(
				caixaTransformada(h(0.082), h(0.042), h(0.092), CINZA_BLOCO.escuro, {
					x: cx,
					y: cy + h(0.021),
					z: cz,
					rotY: cr,
				}),
			);
			// Ninho + melgueira
			partes.push(
				caixaTransformada(h(0.094), h(0.072), h(0.106), CINZA_BLOCO.destaque, {
					x: cx,
					y: cy + h(0.078),
					z: cz,
					rotY: cr,
					chanfro: ch * 0.65,
				}),
			);
			// Tampa plana com aba
			partes.push(
				caixaTransformada(h(0.106), h(0.016), h(0.118), CINZA_BLOCO.medio, {
					x: cx,
					y: cy + h(0.122),
					z: cz,
					rotY: cr,
					chanfro: ch * 0.5,
				}),
			);
		}

		// 6. Pedras facetadas Noguchi (8% H) assentando margens
		const pedras: Array<[number, number, number, number, string]> = [
			[-h(0.14), p1 + h(0.022), h(0.24), 1.0, 'tf/pedra-1'],
			[h(0.19), p1 + h(0.022), h(0.27), 0.85, 'tf/pedra-2'],
			[-h(0.22), p2 + h(0.02), h(0.15), 0.78, 'tf/pedra-3'],
		];
		for (const [px, py, pz, esc, sem] of pedras) {
			partes.push(
				criarMassaFacetada({
					raioX: h(0.068) * esc,
					raioY: h(0.044) * esc,
					raioZ: h(0.056) * esc,
					semente: sem,
					corHex: CINZA_BLOCO.medio,
					achatarBase: -0.42,
					x: px,
					y: py,
					z: pz,
				}),
			);
		}

		const geomPrincipal = fundirPartes(partes);
		const matFallbackPrinc = contexto ? null : criarMaterialFallbackCinza();
		const matPrinc = contexto?.materialPrincipal ?? matFallbackPrinc!;

		const meshPrincipal = new THREE.Mesh(geomPrincipal, matPrinc);
		meshPrincipal.name = 'mini-mundo-tracefarm-corpo';
		meshPrincipal.castShadow = true;
		meshPrincipal.receiveShadow = true;

		// 7. Objeto-símbolo separado FORA DO VIDRO: Passaporte de origem aprovado (34% H, canto reto + folha #FFE100 + dobradiça)
		const pAlt = h(0.34);
		const pLarg = h(0.242);
		const pEsp = h(0.044);
		const hwP = pLarg * 0.5;
		const wLomb = pLarg * 0.095;
		const xDob = -hwP + wLomb;
		const wPainel = pLarg - wLomb;
		const espCapa = pEsp * 0.26;
		const chP = h(0.004);

		const partesCorpoPass: THREE.BufferGeometry[] = [];
		// Lombada esquerda verde-mata escuro (#1b3e2b)
		partesCorpoPass.push(
			caixaTransformada(wLomb, pAlt, pEsp, '#1b3e2b', {
				x: -hwP + wLomb * 0.5,
				y: 0,
				z: 0,
				chanfro: chP * 0.8,
			}),
		);
		// Contracapa reta verde-mata (#27553b)
		partesCorpoPass.push(
			caixaTransformada(wPainel, pAlt, espCapa, '#27553b', {
				x: xDob + wPainel * 0.5,
				y: 0,
				z: -pEsp * 0.5 + espCapa * 0.5,
				chanfro: chP,
			}),
		);
		// Miolo de páginas creme recuado (#f3efe2)
		partesCorpoPass.push(
			caixaTransformada(wPainel * 0.94, pAlt * 0.95, pEsp * 0.42, '#f3efe2', {
				x: xDob + wPainel * 0.48,
				y: 0,
				z: -pEsp * 0.04,
				chanfro: chP * 0.4,
			}),
		);
		// Folha interna amarela (#FFE100) entreaberta visível pela fresta lateral
		partesCorpoPass.push(
			caixaTransformada(wPainel * 0.97, pAlt * 0.96, pEsp * 0.11, '#ffe100', {
				x: xDob + wPainel * 0.495,
				y: 0,
				z: pEsp * 0.20,
				rotY: -0.09,
				chanfro: chP * 0.25,
			}),
		);

		const geomCorpoPass = fundirPartes(partesCorpoPass);
		const matFallbackSimb = contexto ? null : criarMaterialFallbackCinza();
		const matSimb = contexto?.materialSimbolo ?? matFallbackSimb!;
		const meshCorpoPass = new THREE.Mesh(geomCorpoPass, matSimb);
		meshCorpoPass.name = 'passaporte-corpo';
		meshCorpoPass.castShadow = true;
		meshCorpoPass.receiveShadow = true;

		// Capa frontal articulada na dobradiça (canto reto, verde-mata #27553b)
		const geomCapaFrente = caixaTransformada(wPainel, pAlt, espCapa, '#27553b', {
			x: wPainel * 0.5,
			y: 0,
			z: 0,
			chanfro: chP,
		});
		const meshCapaFrente = new THREE.Mesh(geomCapaFrente, matSimb);
		meshCapaFrente.name = 'passaporte-capa-frontal';
		meshCapaFrente.castShadow = true;
		meshCapaFrente.receiveShadow = true;

		// Textura vetorial fiel da capa (logo traceFarm, linha #FFE100, título, hexágono topo plano, selo botânico)
		const texCapa = criarTexturaCapaPassaporte();
		const matArteCapa = new THREE.MeshBasicMaterial({
			map: texCapa,
			polygonOffset: true,
			polygonOffsetFactor: -1,
			polygonOffsetUnits: -1,
		});
		const geomArteCapa = new THREE.PlaneGeometry(wPainel * 0.96, pAlt * 0.96);
		const meshArteCapa = new THREE.Mesh(geomArteCapa, matArteCapa);
		meshArteCapa.name = 'passaporte-capa-arte';
		meshArteCapa.position.set(wPainel * 0.5, 0, espCapa * 0.5 + h(0.0012));
		meshArteCapa.castShadow = false;
		meshArteCapa.receiveShadow = false;

		const dobradicaCapa = new THREE.Group();
		dobradicaCapa.name = 'dobradica-capa';
		dobradicaCapa.position.set(xDob, 0, pEsp * 0.5 - espCapa * 0.5);
		dobradicaCapa.rotation.set(0, -0.18, 0);
		dobradicaCapa.add(meshCapaFrente);
		dobradicaCapa.add(meshArteCapa);

		const meshSimbolo = new THREE.Group();
		meshSimbolo.name = 'objeto-simbolo-passaporte';
		meshSimbolo.add(meshCorpoPass);
		meshSimbolo.add(dobradicaCapa);
		// Inclinação escultórica igual à A3
		meshSimbolo.rotation.set(-0.09, 0.12, -0.09, 'YXZ');

		const pivoSimbolo = new THREE.Group();
		pivoSimbolo.name = 'pivo-passaporte';
		pivoSimbolo.add(meshSimbolo);
		pivoSimbolo.userData.meshSimbolo = meshSimbolo;
		pivoSimbolo.userData.dobradicaCapa = dobradicaCapa;
		pivoSimbolo.userData.dimensoesPassaporteM = { largura: pLarg, altura: pAlt, espessura: pEsp };

		const triangulos =
			contarTriangulos(geomPrincipal) +
			contarTriangulos(geomCorpoPass) +
			contarTriangulos(geomCapaFrente) +
			2;

		return {
			objeto: meshPrincipal,
			objetoSimbolo: pivoSimbolo,
			objetoSimboloForaDoVidro: true,
			ficha: {
				id: 'tracefarm',
				nome: 'TraceFarm',
				modo: 'bloco-cinza',
				triangulos,
				chamadas: 4,
				possuiObjetoSimboloForaDoVidro: true,
			},
			quadro(tempoSeg: number, emFoco: boolean) {
				const amp = emFoco ? h(0.01) : h(0.006);
				const fase = (tempoSeg * Math.PI * 2) / 6.4;
				meshSimbolo.position.y = Math.sin(fase) * amp;
				meshSimbolo.rotation.y = 0.12 + Math.sin(fase * 0.5) * 0.045;
			},
			descartar() {
				geomPrincipal.dispose();
				geomCorpoPass.dispose();
				geomCapaFrente.dispose();
				geomArteCapa.dispose();
				matArteCapa.dispose();
				texCapa.dispose();
				matFallbackPrinc?.dispose();
				matFallbackSimb?.dispose();
			},
		};
	},
};

function criarTexturaCapaPassaporte(): THREE.CanvasTexture {
	const w = 512;
	const hPx = 720;
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = hPx;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		ctx.fillStyle = '#27553b';
		ctx.fillRect(0, 0, w, hPx);

		// Vinco vertical da lombada
		ctx.fillStyle = '#1b3e2b';
		ctx.fillRect(0, 0, 18, hPx);

		// Selo botânico circular ao fundo-direita (traço sutil fiel, sem CERTIFIED)
		ctx.save();
		ctx.translate(w * 0.72, hPx * 0.76);
		ctx.strokeStyle = 'rgba(219, 227, 225, 0.32)';
		ctx.lineWidth = 4;
		ctx.setLineDash([10, 10]);
		ctx.beginPath();
		ctx.arc(0, 0, 118, 0, Math.PI * 2);
		ctx.stroke();
		ctx.setLineDash([]);
		ctx.lineWidth = 3;
		ctx.beginPath();
		ctx.arc(0, 0, 92, 0, Math.PI * 2);
		ctx.stroke();
		// Folha botânica mínima no eixo
		ctx.strokeStyle = 'rgba(219, 227, 225, 0.55)';
		ctx.lineWidth = 5;
		ctx.beginPath();
		ctx.moveTo(0, 42);
		ctx.lineTo(0, -44);
		ctx.moveTo(0, 10);
		ctx.quadraticCurveTo(-36, -6, -24, -34);
		ctx.quadraticCurveTo(-4, -22, 0, 10);
		ctx.moveTo(0, -6);
		ctx.quadraticCurveTo(36, -22, 24, -48);
		ctx.quadraticCurveTo(4, -36, 0, -6);
		ctx.stroke();
		ctx.restore();

		// Marca superior traceFarm + rótulo discreto Exemplo
		ctx.fillStyle = '#f4f4f4';
		ctx.font = '600 32px Arial, sans-serif';
		ctx.fillText('traceFarm', 52, 92);
		ctx.strokeStyle = 'rgba(219, 227, 225, 0.45)';
		ctx.lineWidth = 2;
		ctx.strokeRect(366, 66, 102, 32);
		ctx.fillStyle = '#dbe3e1';
		ctx.font = '700 15px Arial, sans-serif';
		ctx.fillText('EXEMPLO', 380, 88);

		// Regra amarela #FFE100
		ctx.fillStyle = '#ffe100';
		ctx.fillRect(52, 116, 112, 8);

		// Título serifado Passaporte de origem
		ctx.fillStyle = '#fff4d2';
		ctx.font = '500 62px Georgia, serif';
		ctx.fillText('Passaporte', 52, 220);
		ctx.fillText('de origem', 52, 286);

		// Subtítulo amarelo
		ctx.fillStyle = '#ffe100';
		ctx.font = '700 20px Arial, sans-serif';
		ctx.fillText('RASTREABILIDADE', 52, 342);
		ctx.fillText('COMPROVADA', 52, 368);

		// Selo QUADRADO de verificação (#FFE100, sem hexágono) — idêntico na Vitrine e na página
		ctx.save();
		ctx.translate(54, 594);
		ctx.strokeStyle = '#ffe100';
		ctx.lineWidth = 5;
		ctx.strokeRect(0, 0, 52, 52);
		ctx.lineCap = 'square';
		ctx.lineJoin = 'miter';
		ctx.beginPath();
		ctx.moveTo(12, 27);
		ctx.lineTo(22, 37);
		ctx.lineTo(41, 16);
		ctx.stroke();
		ctx.restore();

		// Rodapé discreto lote fictício
		ctx.fillStyle = 'rgba(219, 227, 225, 0.84)';
		ctx.font = '600 18px Arial, sans-serif';
		ctx.fillText('LOTE TF-0426 · EXEMPLO', 124, 627);
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.minFilter = THREE.LinearMipmapLinearFilter;
	tex.magFilter = THREE.LinearFilter;
	tex.anisotropy = 4;
	tex.needsUpdate = true;
	return tex;
}
