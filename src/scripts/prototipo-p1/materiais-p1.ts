import * as THREE from 'three';
import rSvgRaw from '../../assets/logo/perfis/r.svg?raw';
import wSvgRaw from '../../assets/logo/perfis/w.svg?raw';
import { CORES, RAZAO_PROJECAO_Y_SOBRE_X } from '../splash/cena/constantes';
import { PARAMETROS_P1 } from './parametros';

export interface OpcoesMaterialParedeP1 {
	corExterna?: string;
	normalExterna?: THREE.Vector3;
	ignoraSombraInternaX?: boolean;
	mascaraDireitaR?: boolean;
	mascaraOmbroR?: boolean;
	direcaoLuz: THREE.Vector3;
}

export interface UniformesMaterialParedeP1 {
	uCorExterna: { value: THREE.Color };
	uNormalExterna: { value: THREE.Vector3 };
	uTemFaceExterna: { value: number };
	uCorTopo: { value: THREE.Color };
	uCorInterna: { value: THREE.Color };
	uCorSombra: { value: THREE.Color };
	uCorSombraPernaR: { value: THREE.Color };
	uCorBatentePorta: { value: THREE.Color };
	uDirLuz: { value: THREE.Vector3 };
	uIgnoraSombraInternaX: { value: number };
	uMascaraDireitaR: { value: number };
	uMascaraOmbroR: { value: number };
	uRazaoProjYX: { value: number };
	// 0 = exatamente idêntico à splash isométrica (2,60 s); 1 = material real do Quarto em perspectiva
	uModoQuarto: { value: number };
	// 1 = discard isométrico ativo; 0 = desligado quando a região externa do R já está fora do quadro
	uDiscardDireitaR: { value: number };
	uDiscardOmbroR: { value: number };
}

export interface UniformesMaterialPisoP1 {
	uCorPiso: { value: THREE.Color };
	uCorSombra: { value: THREE.Color };
	uCorFundo: { value: THREE.Color };
	uOpacidade: { value: number };
	uForcaSombra: { value: number };
	uUsarVarianteB: { value: number };
	uProgressoSol: { value: number };
	uTexLetras: { value: THREE.Texture };
}

const GLSL_MASCARA_DIREITA_R = /* glsl */ `
float wrBezierX(float t) {
	float u = 1.0 - t;
	return u*u*u*1000.0 + 3.0*u*u*t*1000.0 + 3.0*u*t*t*845.0 + t*t*t*735.0;
}

float wrBezierY(float t) {
	float u = 1.0 - t;
	return u*u*u*336.0 + 3.0*u*u*t*560.0 + 3.0*u*t*t*595.0 + t*t*t*635.0;
}

float wrBordaDireitaBojoR(float yAlvo) {
	float lo = 0.0;
	float hi = 1.0;
	for (int i = 0; i < 10; i++) {
		float mid = 0.5 * (lo + hi);
		if (wrBezierY(mid) < yAlvo) {
			lo = mid;
		} else {
			hi = mid;
		}
	}
	return wrBezierX(0.5 * (lo + hi));
}

bool wrEstaADireitaDoR(vec3 localPos, float razaoProjYX) {
	float X = (localPos.x + 0.5) * 1000.0;
	float Y = (localPos.y + 0.5) * 1000.0;
	float Z = (localPos.z + 0.5) * 1000.0;

	float xR = X - Z;
	float yR = 1000.0 - (Y + razaoProjYX * (1000.0 - X));

	if (yR <= 0.5) return false;
	if (yR <= 336.0) {
		if (xR <= 660.0) return false;
		float dx = (xR - 660.0) / 340.0;
		float dy = (yR - 336.0) / 336.0;
		return (dx * dx + dy * dy) > 1.0;
	}
	if (yR <= 635.0) {
		return xR > wrBordaDireitaBojoR(yR);
	}
	float xPerna = 735.0 + ((yR - 635.0) / 365.0) * 265.0;
	return xR > xPerna;
}
`;

const GLSL_AMOSTRA_SOMBRA_8X = /* glsl */ `
float wrAmostrarSombra8x() {
	float wrEmSombra = 0.0;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
		if ( receiveShadow ) {
			vec4 wrSc = vDirectionalShadowCoord[ 0 ];
			vec3 wrDdx = dFdx( wrSc.xyz );
			vec3 wrDdy = dFdy( wrSc.xyz );
			vec2 wrSmSize = directionalLightShadows[ 0 ].shadowMapSize;
			float wrSmInt = directionalLightShadows[ 0 ].shadowIntensity;
			float wrSmBias = directionalLightShadows[ 0 ].shadowBias;
			float wrSmRad = directionalLightShadows[ 0 ].shadowRadius;
			float wrSom = 0.0;
			wrSom += getShadow( directionalShadowMap[ 0 ], wrSmSize, wrSmInt, wrSmBias, wrSmRad, vec4( wrSc.xyz + wrDdx *  0.0625 + wrDdy * -0.1875, wrSc.w ) ) < 0.5 ? 1.0 : 0.0;
			wrSom += getShadow( directionalShadowMap[ 0 ], wrSmSize, wrSmInt, wrSmBias, wrSmRad, vec4( wrSc.xyz + wrDdx * -0.0625 + wrDdy *  0.1875, wrSc.w ) ) < 0.5 ? 1.0 : 0.0;
			wrSom += getShadow( directionalShadowMap[ 0 ], wrSmSize, wrSmInt, wrSmBias, wrSmRad, vec4( wrSc.xyz + wrDdx *  0.3125 + wrDdy *  0.0625, wrSc.w ) ) < 0.5 ? 1.0 : 0.0;
			wrSom += getShadow( directionalShadowMap[ 0 ], wrSmSize, wrSmInt, wrSmBias, wrSmRad, vec4( wrSc.xyz + wrDdx * -0.1875 + wrDdy * -0.3125, wrSc.w ) ) < 0.5 ? 1.0 : 0.0;
			wrSom += getShadow( directionalShadowMap[ 0 ], wrSmSize, wrSmInt, wrSmBias, wrSmRad, vec4( wrSc.xyz + wrDdx * -0.3125 + wrDdy *  0.3125, wrSc.w ) ) < 0.5 ? 1.0 : 0.0;
			wrSom += getShadow( directionalShadowMap[ 0 ], wrSmSize, wrSmInt, wrSmBias, wrSmRad, vec4( wrSc.xyz + wrDdx * -0.4375 + wrDdy * -0.0625, wrSc.w ) ) < 0.5 ? 1.0 : 0.0;
			wrSom += getShadow( directionalShadowMap[ 0 ], wrSmSize, wrSmInt, wrSmBias, wrSmRad, vec4( wrSc.xyz + wrDdx *  0.1875 + wrDdy *  0.4375, wrSc.w ) ) < 0.5 ? 1.0 : 0.0;
			wrSom += getShadow( directionalShadowMap[ 0 ], wrSmSize, wrSmInt, wrSmBias, wrSmRad, vec4( wrSc.xyz + wrDdx *  0.4375 + wrDdy * -0.4375, wrSc.w ) ) < 0.5 ? 1.0 : 0.0;
			wrEmSombra = wrSom * 0.125;
		}
	#endif
	return wrEmSombra;
}
`;

/**
 * Material próprio de P1 para as peças do cubo:
 * - Em `uModoQuarto = 0`, reproduz exatamente o material isométrico da splash (`materiais.ts`).
 * - Ao longo da descida (`uModoQuarto: 0 → 1`), dissolve todas as máscaras e sombras desenhadas
 *   à mão da vista isométrica para iluminação real de 2 tons no Quarto em perspectiva.
 */
export function criarMaterialParedeP1(opcoes: OpcoesMaterialParedeP1): THREE.MeshLambertMaterial {
	const uniformes: UniformesMaterialParedeP1 = {
		uCorExterna: { value: new THREE.Color(opcoes.corExterna ?? CORES.interna) },
		uNormalExterna: {
			value: (opcoes.normalExterna ?? new THREE.Vector3(0, 0, 1)).clone().normalize(),
		},
		uTemFaceExterna: { value: opcoes.corExterna ? 1.0 : 0.0 },
		uCorTopo: { value: new THREE.Color(CORES.topo) },
		uCorInterna: { value: new THREE.Color(CORES.interna) },
		uCorSombra: { value: new THREE.Color(CORES.sombra) },
		uCorSombraPernaR: { value: new THREE.Color(CORES.sombraPernaR) },
		uCorBatentePorta: { value: new THREE.Color(CORES.batentePorta) },
		uDirLuz: { value: opcoes.direcaoLuz.clone().normalize() },
		uIgnoraSombraInternaX: { value: opcoes.ignoraSombraInternaX ? 1.0 : 0.0 },
		uMascaraDireitaR: { value: opcoes.mascaraDireitaR ? 1.0 : 0.0 },
		uMascaraOmbroR: { value: opcoes.mascaraOmbroR ? 1.0 : 0.0 },
		uRazaoProjYX: { value: RAZAO_PROJECAO_Y_SOBRE_X },
		uModoQuarto: { value: 0.0 },
		uDiscardDireitaR: { value: opcoes.mascaraDireitaR ? 1.0 : 0.0 },
		uDiscardOmbroR: { value: opcoes.mascaraOmbroR ? 1.0 : 0.0 },
	};

	const material = new THREE.MeshLambertMaterial({
		color: 0xffffff,
		polygonOffset: true,
		polygonOffsetFactor: 1,
		polygonOffsetUnits: 1,
	});

	const chaveCache = `wr-p1-parede-${opcoes.corExterna ?? 'quarto'}-${opcoes.ignoraSombraInternaX ? 1 : 0}-${opcoes.mascaraDireitaR ? 1 : 0}-${opcoes.mascaraOmbroR ? 1 : 0}`;
	material.customProgramCacheKey = () => chaveCache;

	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniformes);

		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				/* glsl */ `
				#include <common>
				varying vec3 vWrLocalPos;
				varying vec3 vWrLocalNormal;
				varying vec3 vWrWorldNormal;
				`,
			)
			.replace(
				'#include <begin_vertex>',
				/* glsl */ `
				#include <begin_vertex>
				vWrLocalPos = position;
				vWrLocalNormal = normal;
				vWrWorldNormal = normalize( mat3( modelMatrix ) * normal );
				`,
			);

		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				/* glsl */ `
				#include <common>
				uniform vec3 uCorExterna;
				uniform vec3 uNormalExterna;
				uniform float uTemFaceExterna;
				uniform vec3 uCorTopo;
				uniform vec3 uCorInterna;
				uniform vec3 uCorSombra;
				uniform vec3 uCorSombraPernaR;
				uniform vec3 uCorBatentePorta;
				uniform vec3 uDirLuz;
				uniform float uIgnoraSombraInternaX;
				uniform float uMascaraDireitaR;
				uniform float uMascaraOmbroR;
				uniform float uRazaoProjYX;
				uniform float uModoQuarto;
				uniform float uDiscardDireitaR;
				uniform float uDiscardOmbroR;
				varying vec3 vWrLocalPos;
				varying vec3 vWrLocalNormal;
				varying vec3 vWrWorldNormal;
				${GLSL_MASCARA_DIREITA_R}
				`,
			)
			.replace(
				'#include <opaque_fragment>',
				/* glsl */ `
				if ( uDiscardDireitaR > 0.5 && wrEstaADireitaDoR( vWrLocalPos, uRazaoProjYX ) ) {
					discard;
				}

				vec3 wrNLocal = normalize( vWrLocalNormal );
				vec3 wrNWorld = normalize( vWrWorldNormal );

				if (
					uDiscardOmbroR > 0.5 &&
					vWrLocalPos.x < 0.499 &&
					vWrLocalPos.y < 0.499 &&
					vWrLocalPos.y > 0.16 &&
					vWrLocalPos.z < 0.16 &&
					wrNLocal.y > 0.01 &&
					wrNLocal.z < -0.01
				) {
					discard;
				}

				// 1. Cor real em perspectiva (Quarto): branco quente por dentro, preto/ocre só por fora
				float wrSombraReal = wrAmostrarSombra8x();
				if ( wrNWorld.y < -0.15 || dot( wrNWorld, uDirLuz ) < -0.05 ) {
					wrSombraReal = 1.0;
				}
				vec3 wrCorQuarto;
				if ( uTemFaceExterna > 0.5 && dot( wrNLocal, uNormalExterna ) > 0.85 ) {
					wrCorQuarto = uCorExterna;
				} else if ( wrNLocal.y > 0.85 && vWrLocalPos.y > 0.495 ) {
					wrCorQuarto = uCorTopo;
				} else {
					wrCorQuarto = mix( uCorInterna, uCorSombra, wrSombraReal );
				}

				// 2. Cor exata da splash isométrica (t = 0)
				vec3 wrCorSplash = wrCorQuarto;
				if ( uModoQuarto < 0.999 ) {
					if ( uTemFaceExterna > 0.5 && dot( wrNLocal, uNormalExterna ) > 0.85 ) {
						wrCorSplash = uCorExterna;
					} else if ( wrNLocal.y > 0.85 && vWrLocalPos.y > 0.495 ) {
						wrCorSplash = uCorTopo;
					} else if (
						uMascaraOmbroR > 0.5 &&
						vWrLocalPos.x < 0.499 &&
						vWrLocalPos.z > -0.295 &&
						vWrLocalPos.z < 0.295 &&
						vWrLocalPos.y > 0.042 &&
						vWrLocalPos.y < 0.320
					) {
						float wrXmm = ( vWrLocalPos.x + 0.5 ) * 1000.0;
						float wrYmm = ( vWrLocalPos.y + 0.5 ) * 1000.0;
						float wrYCorte = 610.0 - 0.15 * ( 1000.0 - wrXmm );
						float wrDistFuro = wrYmm - wrYCorte;
						float wrAaFuro = max( fwidth( wrDistFuro ), 0.001 );
						float wrSombraFuro = ( wrNLocal.y < 0.72 )
							? smoothstep( -0.5 * wrAaFuro, 0.5 * wrAaFuro, wrDistFuro )
							: 0.0;
						wrCorSplash = mix( uCorInterna, uCorSombra, wrSombraFuro );
					} else if (
						uMascaraOmbroR > 0.5 &&
						vWrLocalPos.y < -0.120 &&
						wrNLocal.y < -0.2 &&
						wrNLocal.z > 0.5
					) {
						wrCorSplash = uCorSombraPernaR;
					} else if (
						uIgnoraSombraInternaX > 0.5 &&
						wrNLocal.z > 0.85 &&
						vWrLocalPos.z < 0.0 &&
						vWrLocalPos.y < 0.180
					) {
						wrCorSplash = uCorBatentePorta;
					} else if (
						uIgnoraSombraInternaX > 0.5 &&
						wrNLocal.x > 0.85 &&
						vWrLocalPos.z < -0.105 &&
						vWrLocalPos.y < -0.310
					) {
						wrCorSplash = uCorTopo;
					} else if (
						uMascaraDireitaR > 0.5 &&
						vWrLocalPos.x > -0.165 &&
						vWrLocalPos.y < -0.200
					) {
						float wrXmm = ( vWrLocalPos.x + 0.5 ) * 1000.0;
						float wrYmm = ( vWrLocalPos.y + 0.5 ) * 1000.0;
						float wrYDiag = 196.0 - 0.212 * ( wrXmm - 363.0 );
						float wrDistVao = wrYDiag - wrYmm;
						float wrAaVao = max( fwidth( wrDistVao ), 0.001 );
						float wrSombraVao = smoothstep( -0.5 * wrAaVao, 0.5 * wrAaVao, wrDistVao );
						wrCorSplash = mix( uCorInterna, uCorSombra, wrSombraVao );
					} else {
						bool wrIgnorar = ( uIgnoraSombraInternaX > 0.5 && wrNLocal.x > 0.85 );
						wrCorSplash = wrIgnorar ? uCorInterna : wrCorQuarto;
					}
				}

				outgoingLight = mix( wrCorSplash, wrCorQuarto, uModoQuarto );

				#include <opaque_fragment>
				`,
			)
			.replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${GLSL_AMOSTRA_SOMBRA_8X}`);
	};

	material.userData.uniformesP1 = uniformes;
	return material;
}

function extrairPathD(svgRaw: string): string {
	const m = svgRaw.match(/d="([^"]+)"/);
	if (!m) throw new Error('Atributo d não encontrado no SVG de perfil.');
	return m[1];
}

/**
 * Gera textura 1024×1024 com as silhuetas exatas de `w.svg` (canal R) e `r.svg` (canal G)
 * para a alternativa `?variante=b` (sombra projetada desenhada no piso, sem serrilhado).
 */
export function criarTexturaLetrasVarianteB(): THREE.CanvasTexture {
	const size = 1024;
	const canvas = document.createElement('canvas');
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Contexto 2D indisponível para textura de letras.');

	ctx.clearRect(0, 0, size, size);
	ctx.fillStyle = '#000000';
	ctx.fillRect(0, 0, size, size);

	// Desenha W no canal vermelho e R no canal verde com adição limpa
	const desenharCanal = (d: string, cor: string): void => {
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		// Margem generosa de 64 px para eliminar qualquer sangria ou moldura nas bordas da textura
		const pad = 64;
		const escala = (size - pad * 2) / 1000;
		ctx.translate(pad, pad);
		ctx.scale(escala, escala);
		ctx.fillStyle = cor;
		const path2d = new Path2D(d);
		ctx.fill(path2d, 'evenodd');
		ctx.restore();
	};

	desenharCanal(extrairPathD(wSvgRaw), '#ff0000');
	desenharCanal(extrairPathD(rSvgRaw), '#00ff00');

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.NoColorSpace;
	tex.minFilter = THREE.LinearFilter;
	tex.magFilter = THREE.LinearFilter;
	tex.wrapS = THREE.ClampToEdgeWrapping;
	tex.wrapT = THREE.ClampToEdgeWrapping;
	tex.generateMipmaps = false;
	tex.needsUpdate = true;
	return tex;
}

/**
 * Retângulos das sombras desenhadas no piso em `?variante=b`, no referencial do visitante:
 * - `uRight = (x - z) / sqrt(2)` (esquerda → direita na tela)
 * - `sDiag  = (x + z) / sqrt(2)` (canto de trás -0,516 → canto da frente +0,516)
 * Posicionados inteiramente dentro do losango do piso (|uRight| + |sDiag| <= 0,516)
 * e dentro do quadro tanto em 1440×900 quanto em 390×844.
 */
export const LAYOUT_SOMBRA_VARIANTE_B = {
	w: { uMin: -0.2, uMax: -0.02, sMin: -0.295, sMax: 0.015 },
	r: { uMin: 0.02, uMax: 0.2, sMin: -0.295, sMax: 0.015 },
} as const;

export function criarMaterialPisoP1(texturaLetras: THREE.Texture): THREE.MeshLambertMaterial {
	const uniformes: UniformesMaterialPisoP1 = {
		uCorPiso: { value: new THREE.Color(PARAMETROS_P1.corPisoLit) },
		uCorSombra: { value: new THREE.Color(CORES.sombra) },
		uCorFundo: { value: new THREE.Color(CORES.fundo) },
		uOpacidade: { value: 0.0 },
		uForcaSombra: { value: 0.0 },
		uUsarVarianteB: { value: 0.0 },
		uProgressoSol: { value: 0.0 },
		uTexLetras: { value: texturaLetras },
	};

	const material = new THREE.MeshLambertMaterial({
		color: 0xffffff,
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetFactor: 1,
		polygonOffsetUnits: 1,
	});

	material.customProgramCacheKey = () => 'wr-p1-piso-v1';

	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniformes);

		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				/* glsl */ `
				#include <common>
				varying vec3 vWrWorldPos;
				`,
			)
			.replace(
				'#include <begin_vertex>',
				/* glsl */ `
				#include <begin_vertex>
				vWrWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
				`,
			);

		const wL = LAYOUT_SOMBRA_VARIANTE_B.w;
		const rL = LAYOUT_SOMBRA_VARIANTE_B.r;

		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				/* glsl */ `
				#include <common>
				uniform vec3 uCorPiso;
				uniform vec3 uCorSombra;
				uniform vec3 uCorFundo;
				uniform float uOpacidade;
				uniform float uForcaSombra;
				uniform float uUsarVarianteB;
				uniform float uProgressoSol;
				uniform sampler2D uTexLetras;
				varying vec3 vWrWorldPos;
				`,
			)
			.replace(
				'#include <shadowmap_pars_fragment>',
				`#include <shadowmap_pars_fragment>\n${GLSL_AMOSTRA_SOMBRA_8X}`,
			)
			.replace(
				'#include <opaque_fragment>',
				/* glsl */ `
				float wrSombra = 0.0;
				if ( uUsarVarianteB > 0.5 ) {
					// Variante B: sombra projetada desenhada no piso em coordenadas do visitante (sem espelhar).
					// Amostra fora de ramos condicionais (clamp sobre margem preta de 64 px) para zero artefato de borda.
					float uRight = ( vWrWorldPos.x - vWrWorldPos.z ) * 0.70710678;
					float sDiag  = ( vWrWorldPos.x + vWrWorldPos.z ) * 0.70710678;
					float restoSol = 1.0 - uProgressoSol;
					float padUv = 64.0 / 1024.0;
					float spanUv = 1.0 - 2.0 * padUv;

					// W à esquerda (uRight < 0)
					float vW = ( sDiag - (${wL.sMin.toFixed(4)}) ) / (${(wL.sMax - wL.sMin).toFixed(4)});
					float uW = ( ( uRight + restoSol * 0.08 * ( 1.0 - vW ) ) - (${wL.uMin.toFixed(4)}) ) / (${(wL.uMax - wL.uMin).toFixed(4)});
					vec2 uvW = clamp( vec2( padUv + uW * spanUv, padUv + ( 1.0 - vW ) * spanUv ), 0.0, 1.0 );
					float mW = texture2D( uTexLetras, uvW ).r;
					float aaW = max( fwidth( mW ), 0.03 );
					wrSombra = max( wrSombra, smoothstep( 0.5 - aaW, 0.5 + aaW, mW ) );

					// R à direita (uRight > 0)
					float vR = ( sDiag - (${rL.sMin.toFixed(4)}) ) / (${(rL.sMax - rL.sMin).toFixed(4)});
					float uR = ( ( uRight + restoSol * 0.08 * ( 1.0 - vR ) ) - (${rL.uMin.toFixed(4)}) ) / (${(rL.uMax - rL.uMin).toFixed(4)});
					vec2 uvR = clamp( vec2( padUv + uR * spanUv, padUv + ( 1.0 - vR ) * spanUv ), 0.0, 1.0 );
					float mR = texture2D( uTexLetras, uvR ).g;
					float aaR = max( fwidth( mR ), 0.03 );
					wrSombra = max( wrSombra, smoothstep( 0.5 - aaR, 0.5 + aaR, mR ) );
				} else {
					// Padrão (Variante A): sombra real de um único sol via shadow map 4096²
					wrSombra = wrAmostrarSombra8x();
				}

				vec3 wrCorFinal = mix( uCorPiso, uCorSombra, wrSombra * uForcaSombra );
				outgoingLight = mix( uCorFundo, wrCorFinal, uOpacidade );
				diffuseColor.a = uOpacidade;

				#include <opaque_fragment>
				`,
			);
	};

	material.userData.uniformesPisoP1 = uniformes;
	return material;
}
