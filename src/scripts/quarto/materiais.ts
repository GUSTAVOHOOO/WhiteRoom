import * as THREE from 'three';
import { CORES, RAZAO_PROJECAO_Y_SOBRE_X } from '../splash/cena/constantes';
import type { EstadoLuz, ParametrosSombraQuarto } from './luz';
import {
	BORDA_INTERNA,
	JANELA_X_BASE_MAX,
	JANELA_X_BASE_MIN,
	PARAMETROS_QUARTO,
	PORTA_Z_BASE_MAX,
	PORTA_Z_BASE_MIN,
} from './parametros';

export interface OpcoesMaterialParedeQuarto {
	corExterna?: string;
	normalExterna?: THREE.Vector3;
	ignoraSombraInternaX?: boolean;
	mascaraDireitaR?: boolean;
	mascaraOmbroR?: boolean;
	estadoLuz: EstadoLuz;
}

export interface UniformesLuzQuarto {
	uDirLuz: { value: THREE.Vector3 };
	uCorSol: { value: THREE.Color };
	uIntensidadeSol: { value: number };
	uCorCeu: { value: THREE.Color };
	uIntensidadeCeu: { value: number };
	uCorRebatimento: { value: THREE.Color };
	uIntensidadeRebatimento: { value: number };
	uCorCavidade: { value: THREE.Color };
	// vec4(xMin, xMax, zMin, zMax) — limites internos do piso e da abertura do topo em y = +0,5
	uQuartoLimites: { value: THREE.Vector4 };
	// vec2(zPortaMin, zPortaMax) — abertura da porta em fundo-esquerda
	uPortaZ: { value: THREE.Vector2 };
	// vec2(xJanelaMin, xJanelaMax) — abertura da janela em fundo-direita
	uJanelaX: { value: THREE.Vector2 };
	// vec3(frustumWidth, depthRange, tanSunRadius)
	uShadowParams: { value: THREE.Vector3 };
	// Mapa mipmap 512×512 de 4 momentos (Hamburger MSM + B-spline cúbica C²)
	uMapaMomentos: { value: THREE.Texture | null };
	uUsarMomentos: { value: number };
}

export interface UniformesMaterialParedeQuarto extends UniformesLuzQuarto {
	uCorExterna: { value: THREE.Color };
	uNormalExterna: { value: THREE.Vector3 };
	uTemFaceExterna: { value: number };
	uCorTopo: { value: THREE.Color };
	uCorInterna: { value: THREE.Color };
	uCorSombra: { value: THREE.Color };
	uCorSombraPernaR: { value: THREE.Color };
	uCorBatentePorta: { value: THREE.Color };
	uIgnoraSombraInternaX: { value: number };
	uMascaraDireitaR: { value: number };
	uMascaraOmbroR: { value: number };
	uRazaoProjYX: { value: number };
	uModoQuarto: { value: number };
	uDiscardDireitaR: { value: number };
	uDiscardOmbroR: { value: number };
	uEscalaR: { value: number };
	// Correção de normal sob escala não-uniforme: (1/sx^2, 1/sy^2, 1/sz^2)
	uInvEscala2: { value: THREE.Vector3 };
}

export interface UniformesMaterialPisoQuarto extends UniformesLuzQuarto {
	uCorFundo: { value: THREE.Color };
	uOpacidade: { value: number };
	uTomSalaPiso: { value: number };
	uMaciezSombra: { value: number };
}

export function criarUniformesLuzBase(estadoLuz: EstadoLuz): UniformesLuzQuarto {
	return {
		uDirLuz: { value: estadoLuz.direcaoSol.clone().normalize() },
		uCorSol: { value: estadoLuz.corSol.clone() },
		uIntensidadeSol: { value: estadoLuz.intensidadeSol },
		uCorCeu: { value: estadoLuz.corCeu.clone() },
		uIntensidadeCeu: { value: estadoLuz.intensidadeCeu },
		uCorRebatimento: { value: estadoLuz.corRebatimento.clone() },
		uIntensidadeRebatimento: { value: estadoLuz.intensidadeRebatimento },
		uCorCavidade: { value: estadoLuz.corCavidade.clone() },
		uQuartoLimites: {
			value: new THREE.Vector4(-BORDA_INTERNA, BORDA_INTERNA, -BORDA_INTERNA, BORDA_INTERNA),
		},
		uPortaZ: { value: new THREE.Vector2(PORTA_Z_BASE_MIN, PORTA_Z_BASE_MAX) },
		uJanelaX: { value: new THREE.Vector2(JANELA_X_BASE_MIN, JANELA_X_BASE_MAX) },
		uShadowParams: { value: new THREE.Vector3(1.9, 6.0, PARAMETROS_QUARTO.tanRaioSolarPcss) },
		uMapaMomentos: { value: null },
		uUsarMomentos: { value: 0.0 },
	};
}

export function aplicarUniformesLuz(
	lista: readonly UniformesLuzQuarto[],
	opts: {
		estadoLuz: EstadoLuz;
		sombra: ParametrosSombraQuarto;
		bordaMinInterna: number;
		bordaMaxInterna: number;
		zPortaMin: number;
		zPortaMax: number;
		xJanelaMin: number;
		xJanelaMax: number;
	},
): void {
	const { estadoLuz, sombra } = opts;
	for (const u of lista) {
		u.uDirLuz.value.copy(estadoLuz.direcaoSol);
		u.uCorSol.value.copy(estadoLuz.corSol);
		u.uIntensidadeSol.value = estadoLuz.intensidadeSol;
		u.uCorCeu.value.copy(estadoLuz.corCeu);
		u.uIntensidadeCeu.value = estadoLuz.intensidadeCeu;
		u.uCorRebatimento.value.copy(estadoLuz.corRebatimento);
		u.uIntensidadeRebatimento.value = estadoLuz.intensidadeRebatimento;
		u.uCorCavidade.value.copy(estadoLuz.corCavidade);
		u.uQuartoLimites.value.set(
			opts.bordaMinInterna,
			opts.bordaMaxInterna,
			opts.bordaMinInterna,
			opts.bordaMaxInterna,
		);
		u.uPortaZ.value.set(opts.zPortaMin, opts.zPortaMax);
		u.uJanelaX.value.set(opts.xJanelaMin, opts.xJanelaMax);
		u.uShadowParams.value.set(
			sombra.frustumLargura,
			sombra.alcanceProfundidade,
			sombra.tanRaioSolar,
		);
		u.uMapaMomentos.value = sombra.mapaMomentos;
		u.uUsarMomentos.value = sombra.usarMomentos ? 1.0 : 0.0;
	}
}

export const GLSL_MASCARA_DIREITA_R = /* glsl */ `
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

bool wrTestarSilhuetaR(float xR, float yR) {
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

bool wrEstaADireitaDoR(vec3 localPos, float razaoProjYX) {
	float X = (localPos.x + 0.5) * 1000.0;
	float Y = (localPos.y + 0.5) * 1000.0;
	float Z = (localPos.z + 0.5) * 1000.0;
	float xR = X - Z;
	float yR = 1000.0 - (Y + razaoProjYX * (1000.0 - X));
	return wrTestarSilhuetaR(xR, yR);
}

// Interseção dinâmica do raio da câmera com o plano X = +0,5 (face externa do R):
// coincide exatamente com a projeção ortográfica em t = 0 e mascara apenas o que
// de fato se projeta fora à direita do R na tela, revelando a parede interna atrás do R
// de forma 100% contínua (zero buraco no quarto e zero estouro em t = 0,84 s).
bool wrEstaADireitaDoRNaTela(vec3 worldPos, vec3 camPos, float escalaR, float razaoProjYX) {
	bool resultado = false;
	if ( isOrthographic ) {
		resultado = wrEstaADireitaDoR( worldPos, razaoProjYX );
	} else if ( camPos.x > 0.501 ) {
		vec3 ray = camPos - worldPos;
		if ( ray.x > 1.0e-5 ) {
			float frac = ( 0.5 - worldPos.x ) / ray.x;
			vec3 pR = worldPos + ray * frac;
			float xR = ( ( 0.5 - pR.z ) / max( escalaR, 1.0 ) ) * 1000.0;
			float yR = ( 0.5 - pR.y ) * 1000.0;
			resultado = wrTestarSilhuetaR( xR, yR );
		}
	}
	return resultado;
}
`;

const GLSL_AMOSTRA_SOMBRA_SPLASH = /* glsl */ `
float wrAmostrarSombraSplash8x() {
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

export const GLSL_UNIFORMES_LUZ = /* glsl */ `
uniform vec3 uDirLuz;
uniform vec3 uCorSol;
uniform float uIntensidadeSol;
uniform vec3 uCorCeu;
uniform float uIntensidadeCeu;
uniform vec3 uCorRebatimento;
uniform float uIntensidadeRebatimento;
uniform vec3 uCorCavidade;
uniform vec4 uQuartoLimites;
uniform vec2 uPortaZ;
uniform vec2 uJanelaX;
uniform vec3 uShadowParams;
uniform sampler2D uMapaMomentos;
uniform float uUsarMomentos;
`;

export const GLSL_LUZ_E_PCSS_QUARTO = /* glsl */ `
float wrLerProfundidadeSombra(sampler2D smap, vec2 uv) {
	#if __VERSION__ >= 300
		return textureLod( smap, uv, 0.0 ).r;
	#else
		return texture2D( smap, uv ).r;
	#endif
}

vec4 wrLerMomentosLod(sampler2D mmap, vec2 uv, float lod) {
	#if __VERSION__ >= 300
		return textureLod( mmap, clamp( uv, vec2( 0.001 ), vec2( 0.999 ) ), lod );
	#else
		return texture2D( mmap, clamp( uv, vec2( 0.001 ), vec2( 0.999 ) ) );
	#endif
}

// Reconstrução B-spline cúbica C² em 4 fetches bilineares (Sigg & Hadwiger 2005):
// elimina facetas bilineares nos mipmaps sem custo de blur multipasse.
vec4 wrMomentosBSpline(sampler2D mmap, vec2 uv, float lodInt) {
	float sz = 512.0 * exp2( -lodInt );
	float invSz = 1.0 / sz;
	vec2 tc = uv * sz - 0.5;
	vec2 f = fract( tc );
	vec2 i = floor( tc ) + 0.5;
	vec2 f2 = f * f;
	vec2 f3 = f2 * f;
	vec2 omf = 1.0 - f;

	vec2 w0 = ( omf * omf * omf ) * 0.16666667;
	vec2 w1 = ( 3.0 * f3 - 6.0 * f2 + 4.0 ) * 0.16666667;
	vec2 w2 = ( -3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0 ) * 0.16666667;
	vec2 w3 = f3 * 0.16666667;

	vec2 g0 = w0 + w1;
	vec2 g1 = w2 + w3;
	vec2 h0 = ( ( w1 / g0 ) - 1.0 + i ) * invSz;
	vec2 h1 = ( ( w3 / g1 ) + 1.0 + i ) * invSz;

	vec4 c00 = wrLerMomentosLod( mmap, vec2( h0.x, h0.y ), lodInt );
	vec4 c10 = wrLerMomentosLod( mmap, vec2( h1.x, h0.y ), lodInt );
	vec4 c01 = wrLerMomentosLod( mmap, vec2( h0.x, h1.y ), lodInt );
	vec4 c11 = wrLerMomentosLod( mmap, vec2( h1.x, h1.y ), lodInt );
	return mix( mix( c00, c10, g1.x ), mix( c01, c11, g1.x ), g1.y );
}

float wrPcfBilinear2x2(sampler2D smap, vec2 uv, float zRef, vec2 smSize) {
	vec2 texel = vec2( 1.0 ) / smSize;
	vec2 p = uv * smSize - 0.5;
	vec2 f = fract( p );
	vec2 base = ( floor( p ) + 0.5 ) * texel;

	float s00 = step( wrLerProfundidadeSombra( smap, base ), zRef );
	float s10 = step( wrLerProfundidadeSombra( smap, base + vec2( texel.x, 0.0 ) ), zRef );
	float s01 = step( wrLerProfundidadeSombra( smap, base + vec2( 0.0, texel.y ) ), zRef );
	float s11 = step( wrLerProfundidadeSombra( smap, base + texel ), zRef );
	return mix( mix( s00, s10, f.x ), mix( s01, s11, f.x ), f.y );
}

// Reconstrução Hamburger de 4 momentos centrados em [-1, 1] (Peters & Klein 2015):
// penumbra analiticamente contínua (C²), sem degraus, sem serrilhado diagonal e sem ruído.
float wrResolverMsm4(vec4 b, float zEval) {
	const float alpha = 2.0e-4;
	float b1 = ( 1.0 - alpha ) * b.x;
	float b2 = ( 1.0 - alpha ) * b.y + alpha * 0.33333333;
	float b3 = ( 1.0 - alpha ) * b.z;
	float b4 = ( 1.0 - alpha ) * b.w + alpha * 0.2;

	float l10 = b1;
	float l20 = b2;
	float d11 = max( 1.0e-6, b2 - l10 * l10 );
	float l21 = ( b3 - l20 * l10 ) / d11;
	float d22 = max( 1.0e-6, b4 - l20 * l20 - l21 * l21 * d11 );

	float y1 = zEval - l10;
	float y2 = zEval * zEval - l20 - l21 * y1;

	float c2 = y2 / d22;
	float c1 = ( y1 / d11 ) - l21 * c2;
	float c0 = 1.0 - l10 * c1 - l20 * c2;

	float disc = max( 0.0, c1 * c1 - 4.0 * c2 * c0 );
	float s = sqrt( disc );
	float inv2c2 = 0.5 / ( abs( c2 ) > 1.0e-7 ? c2 : 1.0e-7 );
	float ra = ( -c1 - s ) * inv2c2;
	float rb = ( -c1 + s ) * inv2c2;
	float r1 = min( ra, rb );
	float r2 = max( ra, rb );

	if ( zEval <= r1 ) return 0.0;
	if ( zEval <= r2 ) {
		float num = zEval * r2 - b1 * ( zEval + r2 ) + b2;
		float den = max( 1.0e-6, ( r2 - r1 ) * ( zEval - r1 ) );
		return clamp( num / den, 0.0, 1.0 );
	}
	float num = r1 * r2 - b1 * ( r1 + r2 ) + b2;
	float den = max( 1.0e-6, ( zEval - r1 ) * ( zEval - r2 ) );
	return clamp( 1.0 - num / den, 0.0, 1.0 );
}

float wrAmostrarSombraQuartoComMaciez(vec3 N, vec3 L, vec3 shadowParams, float maciez) {
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
		if ( !receiveShadow ) return 0.0;
		vec4 sc = vDirectionalShadowCoord[ 0 ];
		vec3 proj = sc.xyz / sc.w;
		if ( proj.x <= 0.001 || proj.x >= 0.999 || proj.y <= 0.001 || proj.y >= 0.999 || proj.z > 1.0 ) {
			return 0.0;
		}

		float ndotl = max( dot( N, L ), 0.0 );
		if ( ndotl < 0.002 ) return 1.0;

		vec2 smSize = directionalLightShadows[ 0 ].shadowMapSize;
		vec2 texel = vec2( 1.0 ) / smSize;
		float frustumW = max( shadowParams.x, 0.5 );
		float depthRange = max( shadowParams.y, 0.5 );
		float tanSun = shadowParams.z * clamp( maciez, 0.0, 1.0 );

		float biasQuarto = 0.00020 + 0.00048 * ( 1.0 - ndotl );
		float biasSplash = max( -directionalLightShadows[ 0 ].shadowBias, 0.0001 );
		float bias = mix( biasSplash, biasQuarto, clamp( maciez, 0.0, 1.0 ) );
		float zRef = proj.z - bias;

		if ( tanSun < 1.0e-5 ) {
			return wrPcfBilinear2x2( directionalShadowMap[ 0 ], proj.xy, zRef, smSize );
		}

		// Early-out instantâneo (1 fetch) para ~80% da tela (sol pleno ou sombra profunda)
		if ( uUsarMomentos > 0.5 && maciez > 0.95 ) {
			vec4 mFar = wrLerMomentosLod( uMapaMomentos, proj.xy, 2.5 );
			if ( mFar.x >= 0.9985 ) return 0.0;
			float varFar = max( 0.0, mFar.y - mFar.x * mFar.x );
			float zRefNorm = 2.0 * zRef - 1.0;
			if ( varFar < 1.5e-4 && mFar.x < zRefNorm - 0.035 ) return 1.0;
		}

		// Gradiente de profundidade do plano receptor para eliminar auto-oclusão em paredes inclinadas
		vec3 dpdx = dFdx( proj );
		vec3 dpdy = dFdy( proj );
		float det = dpdx.x * dpdy.y - dpdx.y * dpdy.x;
		vec2 dzduv = abs( det ) > 1.0e-10
			? vec2( dpdy.y * dpdx.z - dpdx.y * dpdy.z, dpdx.x * dpdy.z - dpdy.x * dpdx.z ) / det
			: vec2( 0.0 );

		// 1. Busca de oclusores em 12 amostras de Vogel (determinística, sem ruído e rápida)
		float maxPenumbraUv = clamp( ( 1.35 * tanSun ) / frustumW, 1.0 * texel.x, 0.0088 );
		float searchR = maxPenumbraUv * 1.45;
		float blockerSum = 0.0;
		float blockerCount = 0.0;
		for ( int i = 0; i < 12; i++ ) {
			float fi = float( i );
			float r = sqrt( ( fi + 0.5 ) / 12.0 );
			float ang = fi * 2.39996323;
			vec2 off = vec2( cos( ang ), sin( ang ) ) * ( r * searchR );
			vec2 suv = clamp( proj.xy + off, vec2( 0.001 ), vec2( 0.999 ) );
			float d = wrLerProfundidadeSombra( directionalShadowMap[ 0 ], suv );
			float zPlano = proj.z + clamp( dot( dzduv, off ), -0.025, 0.025 ) - bias;
			if ( d < zPlano ) {
				blockerSum += d;
				blockerCount += 1.0;
			}
		}

		if ( blockerCount < 0.5 ) return 0.0;

		// 2. Largura física da penumbra cresce linearmente com a distância ao oclusor (PCSS)
		float avgBlocker = blockerSum / blockerCount;
		float distWorld = max( 0.0, ( proj.z - avgBlocker ) * depthRange );
		float penumbraWorld = distWorld * tanSun;
		float penumbraUv = clamp( penumbraWorld / frustumW, 0.75 * texel.x, maxPenumbraUv );

		if ( blockerCount >= 11.5 && penumbraUv <= searchR * 0.65 ) return 1.0;

		// 3. Contato nítido (bilinear 2×2 no mapa 4096) → momentos 4-MSM com B-spline cúbica C²
		float sigmaTex = ( 0.4877 * penumbraUv ) / texel.x;
		if ( uUsarMomentos < 0.5 || sigmaTex <= 1.5 ) {
			float sPerto = wrPcfBilinear2x2( directionalShadowMap[ 0 ], proj.xy, zRef, smSize );
			if ( uUsarMomentos > 0.5 || penumbraUv <= 1.45 * texel.x ) return sPerto;

			float sLonge = 0.0;
			float pesoTot = 0.0;
			for ( int i = 0; i < 24; i++ ) {
				float fi = float( i );
				float r = sqrt( ( fi + 0.5 ) / 24.0 );
				float ang = fi * 2.39996323;
				float w = 1.0 - 0.48 * r;
				vec2 suv = clamp( proj.xy + vec2( cos( ang ), sin( ang ) ) * ( r * penumbraUv ), vec2( 0.001 ), vec2( 0.999 ) );
				float d = wrLerProfundidadeSombra( directionalShadowMap[ 0 ], suv );
				sLonge += step( d, zRef ) * w;
				pesoTot += w;
			}
			return mix( sPerto, sLonge / pesoTot, smoothstep( 1.45 * texel.x, 3.0 * texel.x, penumbraUv ) );
		}

		float zEval = 2.0 * ( zRef - clamp( 0.35 * max( 0.0, zRef - avgBlocker ), 0.002, 0.035 ) ) - 1.0;

		if ( sigmaTex <= 5.57 ) {
			float sPerto = wrPcfBilinear2x2( directionalShadowMap[ 0 ], proj.xy, zRef, smSize );
			vec4 m0 = wrMomentosBSpline( uMapaMomentos, proj.xy, 0.0 );
			float sM0 = wrResolverMsm4( m0, zEval );
			return mix( sPerto, sM0, smoothstep( 1.5, 5.57, sigmaTex ) );
		}

		float lod = clamp( log2( sigmaTex / 5.35 ), 0.0, 2.0 );
		float lod0 = floor( lod );
		float fracLod = lod - lod0;
		vec4 mA = wrMomentosBSpline( uMapaMomentos, proj.xy, lod0 );
		vec4 mFinal = mA;
		if ( fracLod > 0.02 ) {
			vec4 mB = wrMomentosBSpline( uMapaMomentos, proj.xy, min( lod0 + 1.0, 2.0 ) );
			mFinal = mix( mA, mB, fracLod );
		}
		return wrResolverMsm4( mFinal, zEval );
	#else
		return 0.0;
	#endif
}

float wrAmostrarSombraQuarto(vec3 N, vec3 L, vec3 shadowParams) {
	return wrAmostrarSombraQuartoComMaciez( N, L, shadowParams, 1.0 );
}

float wrBordaIntegral(vec3 a, vec3 b, vec3 N) {
	vec3 c = cross( a, b );
	float lenC = length( c );
	if ( lenC < 1e-5 ) return 0.0;
	float ang = acos( clamp( dot( a, b ), -1.0, 1.0 ) );
	return ang * dot( c / lenC, N );
}

float wrFatorFormaRetangulo(vec3 P, vec3 N, vec4 bounds, float yPlano, float orientacao) {
	vec3 v0 = vec3( bounds.x, yPlano, bounds.z );
	vec3 v1 = vec3( bounds.x, yPlano, bounds.w );
	vec3 v2 = vec3( bounds.y, yPlano, bounds.w );
	vec3 v3 = vec3( bounds.y, yPlano, bounds.z );

	vec3 d0 = normalize( v0 - P );
	vec3 d1 = normalize( v1 - P );
	vec3 d2 = normalize( v2 - P );
	vec3 d3 = normalize( v3 - P );

	float s = 0.0;
	if ( orientacao > 0.0 ) {
		s += wrBordaIntegral( d0, d1, N );
		s += wrBordaIntegral( d1, d2, N );
		s += wrBordaIntegral( d2, d3, N );
		s += wrBordaIntegral( d3, d0, N );
	} else {
		s += wrBordaIntegral( d0, d3, N );
		s += wrBordaIntegral( d3, d2, N );
		s += wrBordaIntegral( d2, d1, N );
		s += wrBordaIntegral( d1, d0, N );
	}
	return clamp( s * 0.15915494, 0.0, 1.0 );
}

float wrOclusaoContato(vec3 P, vec3 N, vec4 bounds, vec2 portaZ, vec2 janelaX) {
	float xMin = bounds.x;
	float xMax = bounds.y;
	float zMin = bounds.z;
	float zMax = bounds.w;
	float r = 0.115;

	float dxMin = max( P.x - xMin, 0.0 );
	float dxMax = max( xMax - P.x, 0.0 );
	float dzMin = max( P.z - zMin, 0.0 );
	float dzMax = max( zMax - P.z, 0.0 );
	float dyPiso = max( P.y + 0.5, 0.0 );

	float naPortaZ = smoothstep( portaZ.x - 0.015, portaZ.x + 0.02, P.z )
		* ( 1.0 - smoothstep( portaZ.y - 0.02, portaZ.y + 0.015, P.z ) );
	float naPorta = naPortaZ * ( 1.0 - smoothstep( 0.15, 0.19, P.y ) );

	float naJanela = smoothstep( janelaX.x - 0.015, janelaX.x + 0.02, P.x )
		* ( 1.0 - smoothstep( janelaX.y - 0.02, janelaX.y + 0.015, P.x ) )
		* smoothstep( 0.01, 0.04, P.y ) * ( 1.0 - smoothstep( 0.30, 0.34, P.y ) );

	float occ = 0.0;
	if ( N.y > 0.75 ) {
		occ += ( 1.0 - naPortaZ ) * exp( -dxMin / r );
		occ += exp( -dxMax / r );
		occ += exp( -dzMin / r );
		occ += exp( -dzMax / r );
		occ = min( occ, 1.35 );
	} else if ( abs( N.x ) > 0.75 ) {
		occ += 0.95 * exp( -dyPiso / r );
		occ += 0.85 * exp( -dzMin / ( r * 1.1 ) );
		occ += 0.75 * exp( -dzMax / ( r * 1.1 ) );
		occ *= ( 1.0 - 0.45 * naPorta );
		occ = min( occ, 1.35 );
	} else if ( abs( N.z ) > 0.75 ) {
		occ += 0.95 * exp( -dyPiso / r );
		occ += 0.85 * exp( -dxMin / ( r * 1.1 ) );
		occ += 0.75 * exp( -dxMax / ( r * 1.1 ) );
		occ *= ( 1.0 - 0.45 * naJanela );
		occ = min( occ, 1.35 );
	} else {
		occ += 0.45 * exp( -min( dxMin, dzMin ) / r );
	}

	if ( N.y <= 0.75 ) {
		float recPorta = clamp( ( xMin - P.x ) / 0.07, 0.0, 1.0 );
		float recJanela = clamp( ( zMin - P.z ) / 0.135, 0.0, 1.0 );
		float rec = max( recPorta, recJanela );
		occ += 0.35 * sin( rec * 3.14159265 );
	}

	return clamp( 1.0 - 0.145 * occ, 0.76, 1.0 );
}

vec3 wrCalcularLuzQuarto(
	vec3 P,
	vec3 N,
	vec3 L,
	float sombra,
	vec4 bounds,
	vec2 portaZ,
	vec2 janelaX,
	vec3 albedo
) {
	float ndotl = max( dot( N, L ), 0.0 );
	vec3 luzSol = uCorSol * ( uIntensidadeSol * ndotl * ( 1.0 - sombra ) );

	float fCeu;
	// Apenas a face horizontal superior (topo das paredes, N.y > 0,5) usa a fórmula de topo aberto;
	// paredes verticais mantêm a integral analítica contínua até y = 0,5 sem halo claro na borda.
	if ( N.y > 0.5 && P.y >= 0.494 ) {
		fCeu = 0.58 + 0.42 * max( N.y, 0.0 );
	} else {
		vec3 Pclamped = vec3(
			clamp( P.x, bounds.x + 0.002, bounds.y - 0.002 ),
			min( P.y, 0.498 ),
			clamp( P.z, bounds.z + 0.002, bounds.w - 0.002 )
		);
		fCeu = wrFatorFormaRetangulo( Pclamped, N, bounds, 0.5, 1.0 );

		float foraPorta = smoothstep( 0.0, 0.065, bounds.x - P.x );
		float foraJanela = smoothstep( 0.0, 0.125, bounds.z - P.z );
		float foraExt = max( foraPorta, foraJanela );
		fCeu = mix( fCeu, max( fCeu, 0.46 + 0.25 * max( N.y, 0.0 ) ), foraExt * 0.78 );
	}

	float fPiso = 0.0;
	if ( P.y > -0.496 && N.y < 0.85 ) {
		vec3 Pclamped = vec3(
			clamp( P.x, bounds.x + 0.002, bounds.y - 0.002 ),
			max( P.y, -0.494 ),
			clamp( P.z, bounds.z + 0.002, bounds.w - 0.002 )
		);
		fPiso = wrFatorFormaRetangulo( Pclamped, N, bounds, -0.5, -1.0 );
	}
	float forcaSolPiso = clamp( L.y * 1.15, 0.25, 1.0 );
	float hNorm = clamp( P.y + 0.5, 0.0, 1.0 );
	float perfilBounce = mix( 1.0, 0.30, smoothstep( 0.0, 0.78, hNorm ) );
	float extraInferior = clamp( -N.y, 0.0, 1.0 ) * 0.70;
	vec3 luzBounce = uCorRebatimento * ( uIntensidadeRebatimento * forcaSolPiso * ( fPiso * perfilBounce + fPiso * extraInferior ) );

	float ao = wrOclusaoContato( P, N, bounds, portaZ, janelaX );
	vec3 luzCeu = uCorCeu * ( uIntensidadeCeu * fCeu );
	vec3 indireta = ( uCorCavidade + luzCeu + luzBounce ) * ao;

	float variacaoPlano = 1.0 + 0.024 * N.z - 0.020 * N.x + 0.025 * N.y;
	vec3 total = albedo * ( indireta * variacaoPlano + luzSol );

	float pico = max( total.r, max( total.g, total.b ) );
	if ( pico > 0.93 ) {
		float excesso = pico - 0.93;
		float novoPico = 0.93 + excesso / ( 1.0 + excesso * 2.4 );
		total *= ( novoPico / pico );
	}

	float ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
	total += vec3( ( ign - 0.5 ) * 0.0020 );

	return clamp( total, 0.0, 0.996 );
}
`;

export function criarMaterialParedeQuarto(
	opcoes: OpcoesMaterialParedeQuarto,
): THREE.MeshLambertMaterial {
	const uniformes: UniformesMaterialParedeQuarto = {
		...criarUniformesLuzBase(opcoes.estadoLuz),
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
		uIgnoraSombraInternaX: { value: opcoes.ignoraSombraInternaX ? 1.0 : 0.0 },
		uMascaraDireitaR: { value: opcoes.mascaraDireitaR ? 1.0 : 0.0 },
		uMascaraOmbroR: { value: opcoes.mascaraOmbroR ? 1.0 : 0.0 },
		uRazaoProjYX: { value: RAZAO_PROJECAO_Y_SOBRE_X },
		uModoQuarto: { value: 0.0 },
		uDiscardDireitaR: { value: opcoes.mascaraDireitaR ? 1.0 : 0.0 },
		uDiscardOmbroR: { value: opcoes.mascaraOmbroR ? 1.0 : 0.0 },
		uEscalaR: { value: 1.0 },
		uInvEscala2: { value: new THREE.Vector3(1, 1, 1) },
	};

	const material = new THREE.MeshLambertMaterial({
		color: 0xffffff,
		polygonOffset: true,
		polygonOffsetFactor: 1.5,
		polygonOffsetUnits: 1.5,
	});

	const chaveCache = `wr-quarto-parede-${opcoes.corExterna ?? 'fundo'}-${opcoes.ignoraSombraInternaX ? 1 : 0}-${opcoes.mascaraDireitaR ? 1 : 0}-${opcoes.mascaraOmbroR ? 1 : 0}`;
	material.customProgramCacheKey = () => chaveCache;

	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniformes);

		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				/* glsl */ `
				#include <common>
				uniform vec3 uInvEscala2;
				varying vec3 vWrLocalPos;
				varying vec3 vWrLocalNormal;
				varying vec3 vWrWorldPos;
				varying vec3 vWrWorldNormal;
				`,
			)
			.replace(
				'#include <begin_vertex>',
				/* glsl */ `
				#include <begin_vertex>
				vWrLocalPos = position;
				vWrLocalNormal = normal;
				vWrWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
				vWrWorldNormal = normalize( mat3( modelMatrix ) * ( normal * uInvEscala2 ) );
				`,
			);

		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				/* glsl */ `
				#include <common>
				${GLSL_UNIFORMES_LUZ}
				uniform vec3 uCorExterna;
				uniform vec3 uNormalExterna;
				uniform float uTemFaceExterna;
				uniform vec3 uCorTopo;
				uniform vec3 uCorInterna;
				uniform vec3 uCorSombra;
				uniform vec3 uCorSombraPernaR;
				uniform vec3 uCorBatentePorta;
				uniform float uIgnoraSombraInternaX;
				uniform float uMascaraDireitaR;
				uniform float uMascaraOmbroR;
				uniform float uRazaoProjYX;
				uniform float uModoQuarto;
				uniform float uDiscardDireitaR;
				uniform float uDiscardOmbroR;
				uniform float uEscalaR;
				varying vec3 vWrLocalPos;
				varying vec3 vWrLocalNormal;
				varying vec3 vWrWorldPos;
				varying vec3 vWrWorldNormal;
				${GLSL_MASCARA_DIREITA_R}
				`,
			)
			.replace(
				'#include <shadowmap_pars_fragment>',
				`#include <shadowmap_pars_fragment>\n${GLSL_AMOSTRA_SOMBRA_SPLASH}\n${GLSL_LUZ_E_PCSS_QUARTO}`,
			)
			.replace(
				'#include <opaque_fragment>',
				/* glsl */ `
				if ( uDiscardDireitaR > 0.5 && wrEstaADireitaDoRNaTela( vWrWorldPos, cameraPosition, uEscalaR, uRazaoProjYX ) ) {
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

				if ( uTemFaceExterna > 0.5 && dot( wrNLocal, uNormalExterna ) > 0.85 ) {
					outgoingLight = uCorExterna;
				} else if ( wrNLocal.y > 0.85 && vWrLocalPos.y > 0.495 ) {
					vec3 wrCorTopoQuarto = uCorTopo;
					if ( uModoQuarto > 0.001 ) {
						float wrSombraTopo = wrAmostrarSombraQuartoComMaciez( wrNWorld, uDirLuz, uShadowParams, uModoQuarto );
						wrCorTopoQuarto = wrCalcularLuzQuarto(
							vWrWorldPos,
							wrNWorld,
							uDirLuz,
							wrSombraTopo,
							uQuartoLimites,
							uPortaZ,
							uJanelaX,
							vec3( 0.99, 0.985, 0.975 )
						);
					}
					outgoingLight = mix( uCorTopo, wrCorTopoQuarto, uModoQuarto );
				} else {
					// Um sol, uma sombra: calcula um único fator de sombra com maciez contínua
					// (dura 8x em t = 0 → PCSS/4-MSM do Quarto em uModoQuarto = 1), garantindo
					// que nenhum oclusor projete duas bordas cruzadas sobre a mesma parede.
					float wrSombraUnica = 0.0;
					if ( uModoQuarto <= 0.001 ) {
						float wrSombraMap = wrAmostrarSombraSplash8x();
						float wrContraLuz = max(
							smoothstep( -0.08, -0.18, wrNWorld.y ),
							smoothstep( 0.02, -0.08, dot( wrNWorld, uDirLuz ) )
						);
						wrSombraUnica = max( wrSombraMap, wrContraLuz );
					} else if ( uModoQuarto >= 0.999 ) {
						wrSombraUnica = wrAmostrarSombraQuartoComMaciez( wrNWorld, uDirLuz, uShadowParams, 1.0 );
					} else {
						float wrSombraMacia = wrAmostrarSombraQuartoComMaciez( wrNWorld, uDirLuz, uShadowParams, uModoQuarto );
						if ( uModoQuarto < 0.25 ) {
							float wrSombraMap = wrAmostrarSombraSplash8x();
							float wrContraLuz = max(
								smoothstep( -0.08, -0.18, wrNWorld.y ),
								smoothstep( 0.02, -0.08, dot( wrNWorld, uDirLuz ) )
							);
							float wrSombraDura = max( wrSombraMap, wrContraLuz );
							wrSombraUnica = mix( wrSombraDura, wrSombraMacia, smoothstep( 0.0, 0.25, uModoQuarto ) );
						} else {
							wrSombraUnica = wrSombraMacia;
						}
					}

					// Dissolução suave dos ajustes pintados da splash no mesmo escalar de sombra
					float wrSombraFinal = wrSombraUnica;
					vec3 wrCorSplash = mix( uCorInterna, uCorSombra, wrSombraFinal );
					float wrPesoSplashCor = 1.0 - uModoQuarto;

					if ( uModoQuarto < 0.999 ) {
						if (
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
							wrSombraFinal = mix( wrSombraFuro, wrSombraUnica, uModoQuarto );
							wrCorSplash = mix( uCorInterna, uCorSombra, wrSombraFinal );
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
							wrPesoSplashCor = 1.0 - smoothstep( 0.0, 0.45, uModoQuarto );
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
							wrSombraFinal = mix( wrSombraVao, wrSombraUnica, smoothstep( 0.0, 0.55, uModoQuarto ) );
							wrCorSplash = mix( uCorInterna, uCorSombra, wrSombraFinal );
						} else if ( uIgnoraSombraInternaX > 0.5 && wrNLocal.x > 0.85 ) {
							wrSombraFinal = mix( 0.0, wrSombraUnica, uModoQuarto );
							wrCorSplash = uCorInterna;
						}
					}

					vec3 wrCorQuarto = wrCorSplash;
					if ( uModoQuarto > 0.001 ) {
						wrCorQuarto = wrCalcularLuzQuarto(
							vWrWorldPos,
							wrNWorld,
							uDirLuz,
							wrSombraFinal,
							uQuartoLimites,
							uPortaZ,
							uJanelaX,
							vec3( 0.955, 0.948, 0.930 )
						);
					}

					outgoingLight = mix( wrCorQuarto, wrCorSplash, wrPesoSplashCor );
				}

				#include <opaque_fragment>
				`,
			);
	};

	material.userData.uniformesQuarto = uniformes;
	return material;
}

export function criarMaterialPisoQuarto(estadoLuz: EstadoLuz): THREE.MeshLambertMaterial {
	const uniformes: UniformesMaterialPisoQuarto = {
		...criarUniformesLuzBase(estadoLuz),
		uCorFundo: { value: new THREE.Color(CORES.fundo) },
		uOpacidade: { value: 0.0 },
		uTomSalaPiso: { value: 0.0 },
		uMaciezSombra: { value: 0.0 },
	};

	const material = new THREE.MeshLambertMaterial({
		color: 0xffffff,
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetFactor: 1.5,
		polygonOffsetUnits: 1.5,
	});

	material.customProgramCacheKey = () => 'wr-quarto-piso-v2';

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

		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				/* glsl */ `
				#include <common>
				${GLSL_UNIFORMES_LUZ}
				uniform vec3 uCorFundo;
				uniform float uOpacidade;
				uniform float uTomSalaPiso;
				uniform float uMaciezSombra;
				varying vec3 vWrWorldPos;
				`,
			)
			.replace(
				'#include <shadowmap_pars_fragment>',
				`#include <shadowmap_pars_fragment>\n${GLSL_LUZ_E_PCSS_QUARTO}`,
			)
			.replace(
				'#include <opaque_fragment>',
				/* glsl */ `
				vec2 wrExtMin = vec2( uQuartoLimites.x - 0.135, uQuartoLimites.z - 0.135 );
				vec2 wrExtMax = vec2( uQuartoLimites.y + 0.135, uQuartoLimites.w + 0.135 );
				vec2 wrForaExt = max( max( wrExtMin - vWrWorldPos.xz, vWrWorldPos.xz - wrExtMax ), vec2( 0.0 ) );
				float wrDistExt = length( wrForaExt );
				if ( wrDistExt > 0.68 ) discard;

				// Limite exato do piso interno aprovado (49927cd / 0981091: 0,07 na soleira da porta e 0,012 sob as paredes):
				// quando uTomSalaPiso >= 0,999, o próprio meshPiso assume esses limites exatos (MSAA de hardware).
				bool wrDentroSala =
					uTomSalaPiso >= 0.999 || (
						vWrWorldPos.x >= uQuartoLimites.x - 0.07 &&
						vWrWorldPos.x <= uQuartoLimites.y + 0.012 &&
						vWrWorldPos.z >= uQuartoLimites.z - 0.012 &&
						vWrWorldPos.z <= uQuartoLimites.w + 0.012
					);
				float wrFatorExt = wrDentroSala ? 1.0 : ( 1.0 - uTomSalaPiso );
				float wrPesoSala = wrDentroSala ? uTomSalaPiso : 0.0;
				float wrAtenSombraExt = exp( -wrDistExt * 3.2 ) * ( 1.0 - smoothstep( 0.22, 0.62, wrDistExt ) ) * wrFatorExt;
				// Evita amostragem de sombra PCSS/4-MSM fora do raio útil de sombra e fora do tom da sala
				if ( wrPesoSala <= 0.001 && wrAtenSombraExt <= 0.001 ) discard;

				vec3 wrN = vec3( 0.0, 1.0, 0.0 );
				float wrSombraBruta = wrAmostrarSombraQuartoComMaciez( wrN, uDirLuz, uShadowParams, uMaciezSombra );
				// Elimina ruído residual < 1% de 4-MSM em pleno sol apenas no chão contínuo externo
				// (jamais pulsar 249/250/251 sRGB), mantendo o piso interno na pose final idêntico à 0981091.
				float wrSombraCont = clamp( ( wrSombraBruta - 0.008 ) / 0.992, 0.0, 1.0 );

				// Enquanto visto de fora (e além das paredes do cubo): piso ao sol casa exatamente com o
				// fundo #FAFAF8 e a sombra de W e R atravessa a borda dissolvendo com a distância.
				vec3 wrIndiretaBase = uCorCavidade + uCorCeu * ( uIntensidadeCeu * 0.48 );
				vec3 wrCorSombraChao = clamp( vec3( 0.975, 0.968, 0.948 ) * wrIndiretaBase * 1.025, 0.0, 0.996 );
				float wrForcaSombraFora = wrSombraCont * wrAtenSombraExt;
				vec3 wrCorChaoContinuo = mix( uCorFundo, wrCorSombraChao, wrForcaSombraFora );

				vec3 wrCorPiso = wrCorChaoContinuo;
				if ( wrPesoSala > 0.001 ) {
					vec3 wrCorPisoSala = wrCalcularLuzQuarto(
						vWrWorldPos,
						wrN,
						uDirLuz,
						wrSombraBruta,
						uQuartoLimites,
						uPortaZ,
						uJanelaX,
						vec3( 0.975, 0.968, 0.948 )
					);
					wrCorPiso = mix( wrCorChaoContinuo, wrCorPisoSala, wrPesoSala );
				}

				// Ao sol fora do tom da sala (wrPesoSala == 0 e wrForcaSombraFora == 0), descarta
				// para que apareça o #FAFAF8 exato da página (250,250,248) sem arredondamento
				// premultiplicado que faz o piso pulsar entre quadros.
				float wrAlphaEfetivo = clamp( max( wrPesoSala, wrForcaSombraFora ), 0.0, 1.0 );
				if ( wrAlphaEfetivo <= 0.001 ) discard;
				vec3 wrCorSaida = ( wrAlphaEfetivo >= 0.999 )
					? wrCorPiso
					: clamp( uCorFundo + ( wrCorPiso - uCorFundo ) / wrAlphaEfetivo, 0.0, 1.0 );

				outgoingLight = wrCorSaida;
				float wrFadeBorda = 1.0 - smoothstep( 0.48, 0.68, wrDistExt );
				diffuseColor.a = uOpacidade * wrFadeBorda * wrAlphaEfetivo;

				#include <opaque_fragment>
				`,
			);
	};

	material.userData.uniformesPisoQuarto = uniformes;
	return material;
}
