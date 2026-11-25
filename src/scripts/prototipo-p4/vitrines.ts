import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { criarMiniMundoP4, type MiniMundoGerado } from './mini-mundo';
import {
	calcularRotYFrente,
	metrosParaMundo,
	OBRAS_COMPOSICAO_C,
	U_POR_METRO,
	type IdObraP4,
	type ModoSabotagemP4,
	type SpecObraP4,
} from './parametros';

export interface VitrineP4 {
	obra: SpecObraP4;
	grupo: THREE.Group;
	grupoMiniMundo: THREE.Group;
	meshBase: THREE.Mesh;
	meshVidro5Paineis: THREE.Mesh;
	miniMundo: MiniMundoGerado | null;
	trisBase: number;
	trisVidro: number;
	centroMundo: THREE.Vector3;
	normalFrente: THREE.Vector3;
}

export interface ConjuntoVitrinesP4 {
	grupoRaiz: THREE.Group;
	vitrines: readonly VitrineP4[];
	reconstruirMiniMundos: (opts: {
		comMundos: boolean;
		trisPorMundo: number;
		chamadasPorMundo: number;
		sabotagem: ModoSabotagemP4;
	}) => void;
	definirVidroVisivel: (visivel: boolean) => void;
	atualizarAnimacao: (tempoS: number, umAtivo: boolean) => void;
	obterContagemDeclarada: () => {
		trisVitrines: number;
		chamadasVitrines: number;
		trisMiniMundos: number;
		chamadasMiniMundos: number;
	};
	destruir: () => void;
}

function prepararParaMerge(geom: THREE.BufferGeometry): THREE.BufferGeometry {
	const g = geom.index ? geom.toNonIndexed() : geom.clone();
	if (!g.getAttribute('normal')) g.computeVertexNormals();
	if (g.getAttribute('uv')) g.deleteAttribute('uv');
	if (g.getAttribute('color')) g.deleteAttribute('color');
	return g;
}

function fundir(lista: THREE.BufferGeometry[]): THREE.BufferGeometry {
	const prep = lista.map(prepararParaMerge);
	const merged = mergeGeometries(prep, false);
	for (const g of prep) g.dispose();
	if (!merged) throw new Error('Falha ao fundir geometrias da Vitrine P4.');
	return merged;
}

/**
 * Vidro de museu com exatamente 5 painéis (frente, trás, esquerda, direita e topo; sem fundo).
 * Sem `transmission` (Fresnel + brilho especular do sol), fiel ao padrão aprovado.
 */
function criarGeometriaVidro5Paineis(w: number, h: number, d: number, yBase: number): THREE.BufferGeometry {
	const paineis: THREE.BufferGeometry[] = [];
	const ym = yBase + h * 0.5;

	// 1. Frente (+Z)
	const frente = new THREE.PlaneGeometry(w, h);
	frente.translate(0, ym, d * 0.5);
	paineis.push(frente);

	// 2. Trás (-Z)
	const tras = new THREE.PlaneGeometry(w, h);
	tras.rotateY(Math.PI);
	tras.translate(0, ym, -d * 0.5);
	paineis.push(tras);

	// 3. Direita (+X)
	const dir = new THREE.PlaneGeometry(d, h);
	dir.rotateY(Math.PI / 2);
	dir.translate(w * 0.5, ym, 0);
	paineis.push(dir);

	// 4. Esquerda (-X)
	const esq = new THREE.PlaneGeometry(d, h);
	esq.rotateY(-Math.PI / 2);
	esq.translate(-w * 0.5, ym, 0);
	paineis.push(esq);

	// 5. Topo (+Y)
	const topo = new THREE.PlaneGeometry(w, d);
	topo.rotateX(-Math.PI / 2);
	topo.translate(0, yBase + h, 0);
	paineis.push(topo);

	const out = fundir(paineis);
	for (const p of paineis) p.dispose();
	return out;
}

function criarMaterialVidroMuseu(direcaoSol: THREE.Vector3): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		side: THREE.DoubleSide,
		uniforms: {
			uDirLuz: { value: direcaoSol.clone().normalize() },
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
			varying vec3 vWorldPos;
			varying vec3 vWorldNormal;
			void main() {
				vec3 N = normalize( gl_FrontFacing ? vWorldNormal : -vWorldNormal );
				vec3 V = normalize( cameraPosition - vWorldPos );
				float ndotv = abs( dot( N, V ) );
				float fresnel = pow( clamp( 1.0 - ndotv, 0.0, 1.0 ), 2.2 );

				vec3 H = normalize( normalize( uDirLuz ) + V );
				float spec = pow( max( dot( N, H ), 0.0 ), 36.0 ) * 0.45;

				vec3 tint = vec3( 0.84, 0.90, 0.94 );
				vec3 cor = mix( tint, vec3( 0.99, 0.985, 0.96 ), spec + fresnel * 0.35 );
				float alpha = 0.09 + 0.25 * fresnel + spec * 0.34;
				if ( !gl_FrontFacing ) alpha *= 0.45;
				gl_FragColor = vec4( cor, clamp( alpha, 0.0, 0.58 ) );
			}
		`,
	});
}

function contarTrisGeom(g: THREE.BufferGeometry): number {
	return g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
}

export function criarConjuntoVitrinesP4(direcaoSol: THREE.Vector3): ConjuntoVitrinesP4 {
	const grupoRaiz = new THREE.Group();
	grupoRaiz.name = 'p4-vitrines-composicao-c';

	const descartaveisGeom: THREE.BufferGeometry[] = [];
	const descartaveisMat: THREE.Material[] = [];

	const matBase = new THREE.MeshLambertMaterial({ color: 0xf4f3ef });
	const matVidro = criarMaterialVidroMuseu(direcaoSol);
	descartaveisMat.push(matBase, matVidro);

	const vitrines: VitrineP4[] = [];
	let vidroVisivel = true;
	let comMundosAtual = true;
	let trisPorMundoDeclarado = 0;
	let chamadasPorMundoDeclarado = 0;

	for (const obra of OBRAS_COMPOSICAO_C) {
		const grupo = new THREE.Group();
		grupo.name = `p4-vitrine-${obra.id}`;
		const posMundo = metrosParaMundo(obra.uMetros, 0, obra.vMetros);
		const rotY = calcularRotYFrente(obra.uMetros, obra.vMetros, obra.alvoFrenteU, obra.alvoFrenteV);
		grupo.position.copy(posMundo);
		grupo.rotation.y = rotY;
		grupo.scale.setScalar(U_POR_METRO);

		// Suporte + base branca fundidos em 1 malha (1 chamada por Vitrine)
		const wP = obra.larguraVidroM + 0.03;
		const dP = obra.profundidadeVidroM + 0.03;
		const partesBase: THREE.BufferGeometry[] = [];

		if (obra.alturaSuporteM > 0.01) {
			const gSup = new THREE.BoxGeometry(wP - 0.018, obra.alturaSuporteM, dP - 0.018);
			gSup.translate(0, obra.alturaSuporteM * 0.5, 0);
			partesBase.push(gSup);
		}
		const gBase = new THREE.BoxGeometry(wP, obra.alturaBaseBrancaM, dP);
		gBase.translate(0, obra.alturaSuporteM + obra.alturaBaseBrancaM * 0.5, 0);
		partesBase.push(gBase);

		const geomBase = fundir(partesBase);
		for (const p of partesBase) p.dispose();
		descartaveisGeom.push(geomBase);

		const meshBase = new THREE.Mesh(geomBase, matBase);
		meshBase.name = `p4-base-${obra.id}`;
		meshBase.castShadow = true;
		meshBase.receiveShadow = true;
		meshBase.frustumCulled = false;
		grupo.add(meshBase);

		const yTopoBase = obra.alturaSuporteM + obra.alturaBaseBrancaM;

		// Contêiner do Mini-mundo apoiado sobre a base branca
		const grupoMiniMundo = new THREE.Group();
		grupoMiniMundo.name = `p4-slot-mini-mundo-${obra.id}`;
		grupoMiniMundo.position.set(0, yTopoBase, 0);
		grupo.add(grupoMiniMundo);

		// Vidro de 5 painéis (1 chamada por Vitrine; renderOrder > 0 para transparência limpa)
		const geomVidro = criarGeometriaVidro5Paineis(
			obra.larguraVidroM,
			obra.alturaVidroM,
			obra.profundidadeVidroM,
			yTopoBase,
		);
		descartaveisGeom.push(geomVidro);
		const meshVidro5Paineis = new THREE.Mesh(geomVidro, matVidro);
		meshVidro5Paineis.name = `p4-vidro-5p-${obra.id}`;
		meshVidro5Paineis.castShadow = false;
		meshVidro5Paineis.receiveShadow = false;
		meshVidro5Paineis.frustumCulled = false;
		meshVidro5Paineis.renderOrder = 10;
		grupo.add(meshVidro5Paineis);

		const centroMundo = metrosParaMundo(
			obra.uMetros,
			yTopoBase + obra.alturaVidroM * 0.45,
			obra.vMetros,
		);
		const normalFrente = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY)).normalize();

		grupoRaiz.add(grupo);
		vitrines.push({
			obra,
			grupo,
			grupoMiniMundo,
			meshBase,
			meshVidro5Paineis,
			miniMundo: null,
			trisBase: contarTrisGeom(geomBase),
			trisVidro: contarTrisGeom(geomVidro),
			centroMundo,
			normalFrente,
		});
	}

	const limparMiniMundos = (): void => {
		for (const v of vitrines) {
			if (v.miniMundo) {
				v.grupoMiniMundo.remove(v.miniMundo.grupo);
				v.miniMundo.destruir();
				v.miniMundo = null;
			}
		}
	};

	const reconstruirMiniMundos: ConjuntoVitrinesP4['reconstruirMiniMundos'] = ({
		comMundos,
		trisPorMundo,
		chamadasPorMundo,
		sabotagem,
	}) => {
		limparMiniMundos();
		comMundosAtual = comMundos;
		grupoRaiz.visible = comMundos;

		if (!comMundos) {
			trisPorMundoDeclarado = 0;
			chamadasPorMundoDeclarado = 0;
			return;
		}

		trisPorMundoDeclarado = Math.floor(trisPorMundo / 2) * 2;
		chamadasPorMundoDeclarado = Math.max(6, Math.round(chamadasPorMundo));

		for (let i = 0; i < vitrines.length; i++) {
			const v = vitrines[i];
			const mm = criarMiniMundoP4({
				obra: v.obra,
				trisAlvo: trisPorMundoDeclarado,
				chamadasAlvo: chamadasPorMundoDeclarado,
			});

			// Sabotagem intencional para o gate provar que pega triângulos declarados mas não desenhados
			if (sabotagem === 'triangulos-ocultos' && i >= 2) {
				mm.grupo.visible = false;
			}

			v.miniMundo = mm;
			v.grupoMiniMundo.add(mm.grupo);
		}
	};

	const definirVidroVisivel = (visivel: boolean): void => {
		vidroVisivel = visivel;
		for (const v of vitrines) {
			v.meshVidro5Paineis.visible = visivel;
		}
	};

	const atualizarAnimacao = (tempoS: number, umAtivo: boolean): void => {
		// Regra 16: apenas 1 Mini-mundo ativo (TraceFarm) e os outros 3 pausados; ciclo >= 4 s
		for (const v of vitrines) {
			const mm = v.miniMundo;
			if (!mm) continue;
			const ativo = umAtivo && v.obra.id === ('tracefarm' as IdObraP4);
			if (ativo) {
				const fase = (tempoS / 4.8) * Math.PI * 2;
				mm.objetoSimbolo.position.y = mm.yBaseSimbolo + Math.sin(fase) * 0.032;
				mm.objetoSimbolo.rotation.y = Math.sin(fase * 0.5) * 0.35;
				mm.instanciaAnimavel.rotation.y = Math.sin(fase * 0.5) * 0.04;
			} else {
				mm.objetoSimbolo.position.y = mm.yBaseSimbolo;
				mm.objetoSimbolo.rotation.y = 0;
				mm.instanciaAnimavel.rotation.y = 0;
			}
		}
	};

	const obterContagemDeclarada: ConjuntoVitrinesP4['obterContagemDeclarada'] = () => {
		if (!comMundosAtual) {
			return {
				trisVitrines: 0,
				chamadasVitrines: 0,
				trisMiniMundos: 0,
				chamadasMiniMundos: 0,
			};
		}
		let trisVitrines = 0;
		let chamadasVitrines = 0;
		let trisMiniMundos = 0;
		let chamadasMiniMundos = 0;
		for (const v of vitrines) {
			trisVitrines += v.trisBase;
			chamadasVitrines += 1;
			if (vidroVisivel) {
				trisVitrines += v.trisVidro;
				chamadasVitrines += 1;
			}
			// Mesmo em modo sabotado, a contagem declarada mantém o que foi declarado no cenário
			trisMiniMundos += v.miniMundo ? v.miniMundo.trisDeclarados : trisPorMundoDeclarado;
			chamadasMiniMundos += v.miniMundo
				? v.miniMundo.chamadasDeclaradas
				: chamadasPorMundoDeclarado;
		}
		return {
			trisVitrines,
			chamadasVitrines,
			trisMiniMundos,
			chamadasMiniMundos,
		};
	};

	const destruir = (): void => {
		limparMiniMundos();
		for (const g of descartaveisGeom) g.dispose();
		for (const m of descartaveisMat) m.dispose();
	};

	return {
		grupoRaiz,
		vitrines,
		reconstruirMiniMundos,
		definirVidroVisivel,
		atualizarAnimacao,
		obterContagemDeclarada,
		destruir,
	};
}
