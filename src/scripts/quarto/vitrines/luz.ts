import * as THREE from 'three';
import type { EstadoLuz } from '../luz';
import {
	criarUniformesLuzBase,
	GLSL_LUZ_BASE_QUARTO,
	GLSL_UNIFORMES_LUZ,
	type UniformesLuzQuarto,
} from '../materiais';
import { U_POR_METRO, Y_PISO_MUNDO, type IdObra } from './medidas';

/**
 * Contrato de luz própria discreta de cada Vitrine, pronto para a Q7 (acender à noite).
 * Cor e intensidade por Vitrine entram por um objeto único (`EstadoLuzVitrines`).
 */
export interface ConfigLuzPropriaVitrine {
	cor: THREE.Color;
	intensidade: number;
}

export interface EstadoLuzVitrines {
	ativo: boolean;
	escalaGlobal: number;
	porObra: Record<IdObra, ConfigLuzPropriaVitrine>;
}

export interface UniformesMaterialVitrine extends UniformesLuzQuarto {
	uAlbedo: { value: THREE.Color };
	uUsarCorVertice: { value: number };
	uUsarTextura: { value: number };
	uTexturaPlaqueta: { value: THREE.Texture | null };
	// Luz própria discreta de museu (contida na Vitrine; zero vazamento para piso/paredes)
	uLuzVitrineCor: { value: THREE.Color };
	uLuzVitrineIntensidade: { value: number };
	// vec4(cxMundo, yTopoBaseMundo, czMundo, yPisoMundo)
	uVitrineOrigemMundo: { value: THREE.Vector4 };
	// vec4(larguraVidroM, alturaVidroM, profundidadeVidroM, uPorMetro)
	uVitrineDimensoes: { value: THREE.Vector4 };
	// vec2(sinRotY, cosRotY) da orientação frontal da Vitrine
	uVitrineRot: { value: THREE.Vector2 };
	uPesoLuzVitrine: { value: number };
	uRecortarNoTopoBase: { value: number };
	/** vec2(limiar 0..1, inverter 0|1) para dissolve complementar 0-compile sem transparent:true */
	uDissolve: { value: THREE.Vector2 };
}

/**
 * Luz própria discreta de museu calibrada para a composição C sob o sol aprovado:
 * - TraceFarm (0% sol direto): lidera suavemente em luminância sem estourar o branco.
 * - PDE Solver Studio (7% sol direto, sombra funda à esquerda): compensa a sombra mantendo volume.
 * - Clipes (4% sol direto): toque discreto para equilibrar com a SETAC².
 * - SETAC² (100% sol direto): 0 de dia (Q7 acende à noite).
 */
export function criarEstadoLuzVitrinesPadrao(): EstadoLuzVitrines {
	return {
		ativo: true,
		escalaGlobal: 1.0,
		porObra: {
			tracefarm: {
				cor: new THREE.Color().setRGB(1.03, 0.995, 0.94),
				intensidade: 1.18,
			},
			pde: {
				cor: new THREE.Color().setRGB(0.97, 0.99, 1.03),
				intensidade: 0.94,
			},
			clipes: {
				cor: new THREE.Color().setRGB(1.02, 0.995, 0.95),
				intensidade: 0.34,
			},
			setac2: {
				cor: new THREE.Color().setRGB(0.98, 1.0, 1.02),
				intensidade: 0.0,
			},
			rastreabilidade: {
				cor: new THREE.Color().setRGB(1.02, 0.995, 0.95),
				intensidade: 0.16,
			},
			sobre: {
				cor: new THREE.Color().setRGB(1.0, 0.99, 0.96),
				intensidade: 0.28,
			},
			contato: {
				cor: new THREE.Color().setRGB(1.03, 0.99, 0.93),
				intensidade: 0.50,
			},
		},
	};
}

export function clonarEstadoLuzVitrines(origem: EstadoLuzVitrines): EstadoLuzVitrines {
	const porObra = {} as Record<IdObra, ConfigLuzPropriaVitrine>;
	for (const [id, cfg] of Object.entries(origem.porObra) as Array<
		[IdObra, ConfigLuzPropriaVitrine]
	>) {
		porObra[id] = {
			cor: cfg.cor.clone(),
			intensidade: cfg.intensidade,
		};
	}
	return {
		ativo: origem.ativo,
		escalaGlobal: origem.escalaGlobal,
		porObra,
	};
}

export interface OpcoesMaterialVitrine {
	estadoLuz: EstadoLuz;
	albedoHex?: string;
	vertexColors?: boolean;
	texturaPlaqueta?: THREE.Texture | null;
	pesoLuzVitrine?: number;
	recortarNoTopoBase?: boolean;
	dimensoesVitrineM: {
		larguraVidroM: number;
		alturaVidroM: number;
		profundidadeVidroM: number;
	};
	luzPropria: ConfigLuzPropriaVitrine;
}

/**
 * Material de produção para bases, pedestais, plaquetas e blocos dos Mini-mundos:
 * - Usa exatamente a mesma iluminação do Quarto (sol, céu, rebatimento, 4-MSM).
 * - Soma a luz própria discreta de museu calculada no referencial real da Vitrine (via mundo),
 *   funcionando de forma idêntica para base, pedestal, Mini-mundo e Objeto-símbolo rotacionado.
 * - Sempre opaco com recorte limpo no plano do piso (`y = -0,5`).
 */
export function criarMaterialSuperficieVitrine(
	opcoes: OpcoesMaterialVitrine,
): THREE.MeshLambertMaterial {
	const { dimensoesVitrineM } = opcoes;
	const usarTex = Boolean(opcoes.texturaPlaqueta);
	const uniformes: UniformesMaterialVitrine = {
		...criarUniformesLuzBase(opcoes.estadoLuz),
		uAlbedo: { value: new THREE.Color(opcoes.albedoHex ?? '#ffffff') },
		uUsarCorVertice: { value: opcoes.vertexColors ? 1.0 : 0.0 },
		uUsarTextura: { value: usarTex ? 1.0 : 0.0 },
		uTexturaPlaqueta: { value: opcoes.texturaPlaqueta ?? null },
		uLuzVitrineCor: { value: opcoes.luzPropria.cor.clone() },
		uLuzVitrineIntensidade: { value: opcoes.luzPropria.intensidade },
		uVitrineOrigemMundo: { value: new THREE.Vector4(0, Y_PISO_MUNDO, 0, Y_PISO_MUNDO) },
		uVitrineDimensoes: {
			value: new THREE.Vector4(
				dimensoesVitrineM.larguraVidroM,
				dimensoesVitrineM.alturaVidroM,
				dimensoesVitrineM.profundidadeVidroM,
				U_POR_METRO,
			),
		},
		uVitrineRot: { value: new THREE.Vector2(0, 1) },
		uPesoLuzVitrine: { value: opcoes.pesoLuzVitrine ?? 1.0 },
		uRecortarNoTopoBase: { value: opcoes.recortarNoTopoBase ? 1.0 : 0.0 },
		uDissolve: { value: new THREE.Vector2(1.0, 0.0) },
	};

	const material = new THREE.MeshLambertMaterial({
		color: 0xffffff,
		vertexColors: Boolean(opcoes.vertexColors),
		transparent: false,
		depthWrite: true,
	});

	const chave = `wr-quarto-vitrine-sup-v5-vc${opcoes.vertexColors ? 1 : 0}-tx${usarTex ? 1 : 0}`;
	material.customProgramCacheKey = () => chave;

	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniformes);

		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				/* glsl */ `
				#include <common>
				varying vec3 vWrWorldPos;
				varying vec3 vWrWorldNormal;
				${usarTex ? 'varying vec2 vWrUv;' : ''}
				`,
			)
			.replace(
				'#include <begin_vertex>',
				/* glsl */ `
				#include <begin_vertex>
				${usarTex ? 'vWrUv = uv;' : ''}
				vWrWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
				vWrWorldNormal = normalize( mat3( modelMatrix ) * normal );
				`,
			);

		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				/* glsl */ `
				#include <common>
				${GLSL_UNIFORMES_LUZ}
				uniform vec3 uAlbedo;
				uniform float uUsarCorVertice;
				uniform float uUsarTextura;
				uniform sampler2D uTexturaPlaqueta;
				uniform vec3 uLuzVitrineCor;
				uniform float uLuzVitrineIntensidade;
				uniform vec4 uVitrineOrigemMundo;
				uniform vec4 uVitrineDimensoes;
				uniform vec2 uVitrineRot;
				uniform float uPesoLuzVitrine;
				uniform float uRecortarNoTopoBase;
				uniform vec2 uDissolve;
				varying vec3 vWrWorldPos;
				varying vec3 vWrWorldNormal;
				${usarTex ? 'varying vec2 vWrUv;' : ''}
				`,
			)
			.replace(
				'#include <shadowmap_pars_fragment>',
				/* glsl */ `#include <shadowmap_pars_fragment>
${GLSL_LUZ_BASE_QUARTO}
// Amostragem 4-MSM + PCF 2×2 direta para Vitrines (usa o mesmo mapa 4-MSM e shadow map 4096
// do Quarto sem o laço de 12 buscas de bloqueador em objetos compactos, mantendo < +30% ms).
float wrAmostrarSombraVitrineMsm(vec3 N, vec3 L) {
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
		if ( !receiveShadow ) return 0.0;
		vec4 sc = vDirectionalShadowCoord[ 0 ];
		vec3 proj = sc.xyz / sc.w;
		if ( proj.x <= 0.001 || proj.x >= 0.999 || proj.y <= 0.001 || proj.y >= 0.999 || proj.z > 1.0 ) {
			return 0.0;
		}
		float ndotl = max( dot( N, L ), 0.0 );
		if ( ndotl < 0.002 ) return 1.0;

		float bias = 0.00024 + 0.00052 * ( 1.0 - ndotl );
		float zRef = proj.z - bias;
		vec2 smSize = directionalLightShadows[ 0 ].shadowMapSize;

		if ( uUsarMomentos > 0.5 ) {
			vec4 m = wrLerMomentosLod( uMapaMomentos, proj.xy, 0.8 );
			if ( m.x >= 0.998 ) return 0.0;
			float varM = max( 0.0, m.y - m.x * m.x );
			float zRefNorm = 2.0 * zRef - 1.0;
			if ( varM < 2.0e-4 && m.x < zRefNorm - 0.035 ) return 1.0;
			float sPcf = wrPcfBilinear2x2( directionalShadowMap[ 0 ], proj.xy, zRef, smSize );
			float zEval = 2.0 * ( zRef - 0.0035 ) - 1.0;
			float sMsm = wrResolverMsm4( m, zEval );
			return mix( sPcf, sMsm, 0.35 );
		}
		return wrPcfBilinear2x2( directionalShadowMap[ 0 ], proj.xy, zRef, smSize );
	#else
		return 0.0;
	#endif
}`,
			)
			.replace(
				'#include <opaque_fragment>',
				/* glsl */ `
				// Recorte limpo no plano do piso (y = -0,5) ou no topo da base branca durante a subida do Mini-mundo:
				// nada aparece abaixo do chão e nenhuma peça fura o piso antes da base subir.
				float wrYRecorte = ( uRecortarNoTopoBase > 0.5 )
					? max( uVitrineOrigemMundo.w, uVitrineOrigemMundo.y )
					: uVitrineOrigemMundo.w;
				if ( vWrWorldPos.y < wrYRecorte - 0.0004 ) {
					discard;
				}
				if ( uDissolve.x < 0.999 || uDissolve.y > 0.5 ) {
					vec2 bp = mod( floor( gl_FragCoord.xy ), 4.0 );
					float bIdx = bp.y * 4.0 + bp.x;
					float bayer = ( mod( bIdx * 5.0 + floor( bp.y * 0.5 ) * 2.0, 16.0 ) + 0.5 ) / 16.0;
					bool manter = ( uDissolve.y > 0.5 ) ? ( bayer >= 1.0 - uDissolve.x ) : ( bayer < uDissolve.x );
					if ( !manter ) discard;
				}
				vec3 wrN = normalize( vWrWorldNormal );
				float wrSombra = wrAmostrarSombraVitrineMsm( wrN, uDirLuz );

				vec3 wrAlbedo = uAlbedo;
				#if defined( USE_COLOR )
					if ( uUsarCorVertice > 0.5 ) {
						wrAlbedo *= vColor.rgb;
					}
				#endif
				${usarTex ? 'if ( uUsarTextura > 0.5 ) { wrAlbedo *= texture2D( uTexturaPlaqueta, vWrUv ).rgb; }' : ''}

				vec3 wrCorBase = wrCalcularLuzQuarto(
					vWrWorldPos,
					wrN,
					uDirLuz,
					wrSombra,
					uQuartoLimites,
					uPortaZ,
					uJanelaX,
					wrAlbedo
				);

				// Luz própria discreta de museu (difusor linear no topo da tampa de vidro).
				// Convertida para o espaço métrico da Vitrine (y = 0 no topo da base branca).
				if ( uLuzVitrineIntensidade > 0.001 ) {
					float invU = 1.0 / max( uVitrineDimensoes.w, 1e-4 );
					float wV = max( uVitrineDimensoes.x, 0.2 );
					float hV = max( uVitrineDimensoes.y, 0.2 );
					float dV = max( uVitrineDimensoes.z, 0.2 );
					float sR = uVitrineRot.x;
					float cR = uVitrineRot.y;

					float dxM = ( vWrWorldPos.x - uVitrineOrigemMundo.x ) * invU;
					float dzM = ( vWrWorldPos.z - uVitrineOrigemMundo.z ) * invU;
					float lx = dxM * cR - dzM * sR;
					float lz = dxM * sR + dzM * cR;
					float ly = ( vWrWorldPos.y - uVitrineOrigemMundo.y ) * invU;
					float hDesdePisoM = ( vWrWorldPos.y - uVitrineOrigemMundo.w ) * invU;

					vec3 nVit = vec3(
						wrN.x * cR - wrN.z * sR,
						wrN.y,
						wrN.x * sR + wrN.z * cR
					);

					// Difusor linear no topo-frente interno da redoma (esculpe facetas sem parecer emissivo)
					vec3 focoTopo = vec3( wV * 0.06, hV * 1.06, dV * 0.28 );
					vec3 posVit = vec3( lx, ly, lz );
					vec3 paraLuz = focoTopo - posVit;
					float dist = length( paraLuz );
					vec3 dirVit = paraLuz / max( dist, 0.01 );

					float ndotlTopo = max( dot( nVit, dirVit ), 0.0 );
					float ndotlFrente = max( dot( nVit, normalize( vec3( 0.10, 0.50, 0.86 ) ) ), 0.0 );
					float dirDifusor = 0.40 + 0.34 * ndotlTopo + 0.26 * ndotlFrente;

					// Envelope vertical: pleno no Mini-mundo e base superior, suave no pedestal
					float relY = ly / hV;
					float envelopeAltura = mix( 0.52, 1.0, smoothstep( -0.85, 0.05, relY ) );
					float atenuacao = 1.0 / ( 1.0 + 0.15 * dist * dist );

					// Mantém o pé do pedestal firmemente assentado no piso (sem clarear a linha de contato)
					float pePedestal = smoothstep( 0.0, 0.10, hDesdePisoM );
					float fatorVit = dirDifusor * envelopeAltura * atenuacao * mix( 0.38, 1.0, pePedestal ) * uPesoLuzVitrine;

					// Concentra a luz de vitrine nas massas do Mini-mundo sem estourar o branco puro da base
					float picoAlbedo = max( wrAlbedo.r, max( wrAlbedo.g, wrAlbedo.b ) );
					float fatorBranco = mix( 1.0, 0.35, smoothstep( 0.48, 0.90, picoAlbedo ) );
					vec3 acrescimo = wrAlbedo * uLuzVitrineCor * ( uLuzVitrineIntensidade * fatorVit * fatorBranco );
					wrCorBase = clamp( wrCorBase + acrescimo, 0.0, 1.0 );
				}

				outgoingLight = wrCorBase;

				#include <opaque_fragment>
				`,
			);
	};

	material.userData.uniformesVitrine = uniformes;
	return material;
}

/**
 * Clona um material de Vitrine preservando a mesma chave de shader compilado (`0` recompilações)
 * e compartilhando todos os uniformes de luz/recorte, variando apenas `uDissolve`.
 */
export function clonarMaterialVitrineParaDissolve(
	base: THREE.MeshLambertMaterial,
): { material: THREE.MeshLambertMaterial; uDissolve: { value: THREE.Vector2 } } {
	const uDissolve = { value: new THREE.Vector2(1.0, 0.0) };
	const origCompile = base.onBeforeCompile;
	const clone = new THREE.MeshLambertMaterial({
		color: 0xffffff,
		vertexColors: base.vertexColors,
		transparent: false,
		depthWrite: true,
	});
	clone.customProgramCacheKey = base.customProgramCacheKey;
	clone.onBeforeCompile = (shader, renderer) => {
		origCompile(shader, renderer);
		shader.uniforms.uDissolve = uDissolve;
	};
	return { material: clone, uDissolve };
}

/**
 * Material leve e compartilhado para as 12 barras finas das arestas do vidro (sem shadow map 4-MSM),
 * acompanhando o sol e o céu do Quarto com custo mínimo de fragmento e 1 único estado de material.
 */
export function criarMaterialBarrasVidro(estadoLuz: EstadoLuz): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		transparent: false,
		depthWrite: true,
		depthTest: true,
		uniforms: {
			uCorBase: { value: new THREE.Color('#8A8D93') },
			uDirLuz: { value: estadoLuz.direcaoSol.clone().normalize() },
			uCorSol: { value: estadoLuz.corSol.clone() },
			uCorCeu: { value: estadoLuz.corCeu.clone() },
			uYPisoMundo: { value: Y_PISO_MUNDO },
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
			uniform vec3 uCorBase;
			uniform vec3 uDirLuz;
			uniform vec3 uCorSol;
			uniform vec3 uCorCeu;
			uniform float uYPisoMundo;
			varying vec3 vWorldPos;
			varying vec3 vWorldNormal;
			void main() {
				if ( vWorldPos.y < uYPisoMundo - 0.0004 ) discard;
				vec3 N = normalize( vWorldNormal );
				float ndotl = max( dot( N, normalize( uDirLuz ) ), 0.0 );
				float ceu = 0.55 + 0.45 * max( N.y, 0.0 );
				vec3 cor = uCorBase * ( vec3( 0.46 ) + uCorCeu * ( 0.34 * ceu ) + uCorSol * ( 0.22 * ndotl ) );
				gl_FragColor = vec4( clamp( cor, 0.0, 0.96 ), 1.0 );
				#include <colorspace_fragment>
			}
		`,
	});
}
