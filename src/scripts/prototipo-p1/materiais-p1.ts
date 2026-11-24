import * as THREE from 'three';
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

export interface UniformesLuzQuartoComuns {
	uDirLuz: { value: THREE.Vector3 };
	// vec4(xMin, xMax, zMin, zMax) — limites internos do piso e da abertura do topo em y = +0,5
	uSalaBounds: { value: THREE.Vector4 };
	// vec2(zPortaMin, zPortaMax) — abertura da porta em fundo-esquerda
	uPortaZ: { value: THREE.Vector2 };
	// vec2(xJanelaMin, xJanelaMax) — abertura da janela em fundo-direita
	uJanelaX: { value: THREE.Vector2 };
	// vec4(frustumWidth, depthRange, tanSunRadius, bordaDura)
	uShadowParams: { value: THREE.Vector4 };
}

export interface UniformesMaterialParedeP1 extends UniformesLuzQuartoComuns {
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
	// Correção de normal sob escala não-uniforme: (1/sx^2, 1/sy^2, 1/sz^2)
	uInvEscala2: { value: THREE.Vector3 };
}

export interface UniformesMaterialPisoP1 extends UniformesLuzQuartoComuns {
	uCorFundo: { value: THREE.Color };
	uOpacidade: { value: number };
}

export interface UniformesMaterialPedestalP1 extends UniformesLuzQuartoComuns {
	uCorBase: { value: THREE.Color };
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

// Amostragem exata da splash (usada somente quando uModoQuarto < 0,999 para preservar 0% pixelmatch em t=0)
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

/**
 * Modelo unificado de sombra PCSS (sem granulado, com abertura proporcional à distância do projetor)
 * + ?borda=dura (PCF bilinear 2×2 anti-serrilhado)
 * + Modelo analítico coerente de iluminação arquitetônica do Quarto:
 *   - sol direcional quente com N·L;
 *   - luz do céu fria pelo topo aberto via integral de contorno exata do retângulo (Lambert/Arvo);
 *   - rebatimento quente do piso iluminado via fator de forma do retângulo do piso;
 *   - oclusão de contato curta e suave nos encontros de planos (respeitando o vão da porta);
 *   - preenchimento suave de luz externa nos batentes da porta e da janela;
 *   - micro-dither triangular invisível para eliminar banding de 8 bits.
 */
const GLSL_LUZ_E_PCSS_QUARTO = /* glsl */ `
float wrLerProfundidadeSombra(sampler2D smap, vec2 uv) {
	#if __VERSION__ >= 300
		return textureLod( smap, uv, 0.0 ).r;
	#else
		return texture2D( smap, uv ).r;
	#endif
}

vec2 wrVogel(int i, int total) {
	float r = sqrt( ( float( i ) + 0.5 ) / float( total ) );
	float theta = float( i ) * 2.399963229728653 + 0.41;
	return vec2( cos( theta ), sin( theta ) ) * r;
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

float wrAmostrarSombraQuarto(vec3 N, vec3 L, vec4 shadowParams) {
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
		float tanSun = shadowParams.z;
		float bordaDura = shadowParams.w;

		// Bias pequeno dependente da inclinação: evita acne sem causar peter panning
		float bias = 0.00020 + 0.00048 * ( 1.0 - ndotl );
		float zRef = proj.z - bias;

		// Modo ?borda=dura: sombra nítida de 2 tons com anti-aliasing bilinear 2×2
		if ( bordaDura > 0.5 ) {
			return wrPcfBilinear2x2( directionalShadowMap[ 0 ], proj.xy, zRef, smSize );
		}

		// 1. Busca de oclusores (12 amostras em disco de Vogel fixo — zero ruído granulado e zero aviso de derivada)
		float maxPenumbraUv = clamp( ( 1.35 * tanSun ) / frustumW, 2.0 * texel.x, 0.0088 );
		float searchR = maxPenumbraUv * 0.90;

		float blockerSum = 0.0;
		int numBlockers = 0;

		float dCentro = wrLerProfundidadeSombra( directionalShadowMap[ 0 ], proj.xy );
		if ( dCentro < zRef ) {
			blockerSum += dCentro;
			numBlockers++;
		}
		for ( int i = 0; i < 11; i++ ) {
			vec2 off = wrVogel( i, 11 ) * searchR;
			vec2 uv = clamp( proj.xy + off, vec2( 0.001 ), vec2( 0.999 ) );
			float d = wrLerProfundidadeSombra( directionalShadowMap[ 0 ], uv );
			if ( d < zRef ) {
				blockerSum += d;
				numBlockers++;
			}
		}

		// Early-out rápido para zonas totalmente ao sol
		if ( numBlockers == 0 ) return 0.0;

		// 2. Largura física da penumbra cresce linearmente com a distância ao oclusor
		float avgBlocker = blockerSum / float( numBlockers );
		float distWorld = max( 0.0, ( proj.z - avgBlocker ) * depthRange );
		float penumbraWorld = distWorld * tanSun;
		float penumbraUv = clamp( penumbraWorld / frustumW, 0.75 * texel.x, maxPenumbraUv );

		// Early-out rápido para o miolo profundo da sombra
		if ( numBlockers == 12 && penumbraUv <= searchR * 0.68 ) return 1.0;

		// 3. Filtro suave sem ruído nem degrau: bilinear perto do contato → 24-tap Vogel ponderado longe
		float sPerto = wrPcfBilinear2x2( directionalShadowMap[ 0 ], proj.xy, zRef, smSize );
		if ( penumbraUv <= 1.35 * texel.x ) return sPerto;

		float soma = 0.0;
		float pesoTot = 0.0;
		for ( int i = 0; i < 24; i++ ) {
			vec2 v = wrVogel( i, 24 );
			float w = 1.0 - 0.48 * length( v );
			vec2 uv = clamp( proj.xy + v * penumbraUv, vec2( 0.001 ), vec2( 0.999 ) );
			float d = wrLerProfundidadeSombra( directionalShadowMap[ 0 ], uv );
			soma += step( d, zRef ) * w;
			pesoTot += w;
		}
		float sLonge = soma / max( pesoTot, 1e-4 );
		float blend = smoothstep( 1.35 * texel.x, 2.5 * texel.x, penumbraUv );
		return mix( sPerto, sLonge, blend );
	#else
		return 0.0;
	#endif
}

float wrBordaIntegral(vec3 a, vec3 b, vec3 N) {
	vec3 c = cross( a, b );
	float lenC = length( c );
	if ( lenC < 1e-5 ) return 0.0;
	float ang = acos( clamp( dot( a, b ), -1.0, 1.0 ) );
	return ang * dot( c / lenC, N );
}

// Fator de forma analítico exato (Lambert/Arvo) de um retângulo horizontal luminoso em y = yPlano
// para um ponto P com normal unitária N. orientacao = +1 para teto (y > P.y), -1 para piso (y < P.y).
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
	return clamp( s * 0.15915494, 0.0, 1.0 ); // 1 / (2 * PI)
}

// Oclusão de contato curta e analítica nos encontros de planos do Quarto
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

	// Suaviza a oclusão onde existe o vão aberto da porta (z ∈ [portaZ.x, portaZ.y], y < 0,175)
	float naPortaZ = smoothstep( portaZ.x - 0.015, portaZ.x + 0.02, P.z )
		* ( 1.0 - smoothstep( portaZ.y - 0.02, portaZ.y + 0.015, P.z ) );
	float naPorta = naPortaZ * ( 1.0 - smoothstep( 0.15, 0.19, P.y ) );

	// Suaviza nos limites da janela (x ∈ [janelaX.x, janelaX.y], y ∈ [0,025; 0,325])
	float naJanela = smoothstep( janelaX.x - 0.015, janelaX.x + 0.02, P.x )
		* ( 1.0 - smoothstep( janelaX.y - 0.02, janelaX.y + 0.015, P.x ) )
		* smoothstep( 0.01, 0.04, P.y ) * ( 1.0 - smoothstep( 0.30, 0.34, P.y ) );

	float occ = 0.0;
	if ( N.y > 0.75 ) {
		// Piso: oclusão curta junto às 4 paredes, sem escurecer a soleira aberta da porta
		occ += ( 1.0 - naPortaZ ) * exp( -dxMin / r );
		occ += exp( -dxMax / r );
		occ += exp( -dzMin / r );
		occ += exp( -dzMax / r );
		occ = min( occ, 1.35 );
	} else if ( abs( N.x ) > 0.75 ) {
		// Paredes X (fundo-esquerda e R): rodapé + cantos verticais Z
		occ += 0.95 * exp( -dyPiso / r );
		occ += 0.85 * exp( -dzMin / ( r * 1.1 ) );
		occ += 0.75 * exp( -dzMax / ( r * 1.1 ) );
		occ *= ( 1.0 - 0.45 * naPorta );
		occ = min( occ, 1.35 );
	} else if ( abs( N.z ) > 0.75 ) {
		// Paredes Z (fundo-direita e W): rodapé + cantos verticais X
		occ += 0.95 * exp( -dyPiso / r );
		occ += 0.85 * exp( -dxMin / ( r * 1.1 ) );
		occ += 0.75 * exp( -dxMax / ( r * 1.1 ) );
		occ *= ( 1.0 - 0.45 * naJanela );
		occ = min( occ, 1.35 );
	} else {
		// Faces inferiores (lintéis / topo de janela) ou chanfros inclinados
		occ += 0.45 * exp( -min( dxMin, dzMin ) / r );
	}

	// Leve oclusão de recesso dentro dos batentes da porta (P.x < xMin) e janela (P.z < zMin)
	float recPorta = clamp( ( xMin - P.x ) / 0.07, 0.0, 1.0 );
	float recJanela = clamp( ( zMin - P.z ) / 0.135, 0.0, 1.0 );
	float rec = max( recPorta, recJanela );
	// Nos recessos, o meio do batente tem suave escurecimento de contato; a borda externa abre para o céu branco
	occ += 0.35 * sin( rec * 3.14159265 );

	return clamp( 1.0 - 0.145 * occ, 0.76, 1.0 );
}

// Modelo de luz unificado para todas as superfícies brancas do Quarto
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
	// 1. Sol direcional quente com N·L contínuo (sem degrau quando L cruza o plano da parede)
	float ndotl = max( dot( N, L ), 0.0 );
	vec3 corSol = vec3( 1.18, 1.07, 0.88 );
	vec3 luzSol = corSol * ( 0.48 * ndotl * ( 1.0 - sombra ) );

	// 2. Luz do céu fria pelo topo aberto (analítica exata)
	float fCeu;
	if ( P.y >= 0.494 ) {
		fCeu = 0.58 + 0.42 * max( N.y, 0.0 );
	} else {
		// Clampa suavemente P.xz para o interior da sala caso seja um batente recuado na espessura
		vec3 Pclamped = vec3(
			clamp( P.x, bounds.x + 0.002, bounds.y - 0.002 ),
			min( P.y, 0.492 ),
			clamp( P.z, bounds.z + 0.002, bounds.w - 0.002 )
		);
		fCeu = wrFatorFormaRetangulo( Pclamped, N, bounds, 0.5, 1.0 );

		// Batentes da porta/janela voltados para o exterior aberto recebem luz difusa branca do exterior
		float foraPorta = smoothstep( 0.0, 0.065, bounds.x - P.x );
		float foraJanela = smoothstep( 0.0, 0.125, bounds.z - P.z );
		float foraExt = max( foraPorta, foraJanela );
		fCeu = mix( fCeu, max( fCeu, 0.46 + 0.25 * max( N.y, 0.0 ) ), foraExt * 0.78 );
	}

	// 3. Rebatimento quente do piso iluminado (analítico via fator de forma do piso)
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
	// O rebatimento cai suavemente com a altura e aquece a base das paredes e faces inferiores (lintéis)
	float hNorm = clamp( P.y + 0.5, 0.0, 1.0 );
	float perfilBounce = mix( 1.0, 0.30, smoothstep( 0.0, 0.78, hNorm ) );
	float extraInferior = clamp( -N.y, 0.0, 1.0 ) * 0.70;
	vec3 corBounce = vec3( 1.10, 1.00, 0.85 );
	vec3 luzBounce = corBounce * ( 0.27 * forcaSolPiso * ( fPiso * perfilBounce + fPiso * extraInferior ) );

	// 4. Oclusão de contato curta + inter-reflexão global luminosa do quarto branco
	float ao = wrOclusaoContato( P, N, bounds, portaZ, janelaX );
	vec3 corCeu = vec3( 0.81, 0.89, 1.03 );
	vec3 luzCeu = corCeu * ( 0.44 * fCeu );
	// Preenchimento difuso da cavidade branca: área em sombra permanece clara, fria e legível
	vec3 cavidade = vec3( 0.44, 0.47, 0.515 );

	vec3 indireta = ( cavidade + luzCeu + luzBounce ) * ao;

	// Diferença direcional sutil de céu/cavidade nas faces verticais (ajuda a ler a quina mesmo na sombra)
	float variacaoPlano = 1.0 + 0.024 * N.z - 0.020 * N.x + 0.025 * N.y;
	vec3 total = albedo * ( indireta * variacaoPlano + luzSol );

	// Compressão suave apenas perto do teto (0,93+): preserva luz solar quente radiante (#FAF6EC) sem estourar
	float pico = max( total.r, max( total.g, total.b ) );
	if ( pico > 0.93 ) {
		float excesso = pico - 0.93;
		float novoPico = 0.93 + excesso / ( 1.0 + excesso * 2.4 );
		total *= ( novoPico / pico );
	}

	// Micro-dither determinístico sub-LSB (~0,5/255) para eliminar banding de 8 bits sem ruído visível
	float ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
	total += vec3( ( ign - 0.5 ) * 0.0020 );

	return clamp( total, 0.0, 0.996 );
}
`;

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
		uInvEscala2: { value: new THREE.Vector3(1, 1, 1) },
		uSalaBounds: { value: new THREE.Vector4(-0.365, 0.365, -0.365, 0.365) },
		uPortaZ: { value: new THREE.Vector2(-0.105, 0.155) },
		uJanelaX: { value: new THREE.Vector2(-0.19, 0.19) },
		uShadowParams: { value: new THREE.Vector4(1.9, 6.0, PARAMETROS_P1.tanRaioSolarPcss, 0.0) },
	};

	const material = new THREE.MeshLambertMaterial({
		color: 0xffffff,
		polygonOffset: true,
		polygonOffsetFactor: 1.5,
		polygonOffsetUnits: 1.5,
	});

	const chaveCache = `wr-p1r3-parede-${opcoes.corExterna ?? 'quarto'}-${opcoes.ignoraSombraInternaX ? 1 : 0}-${opcoes.mascaraDireitaR ? 1 : 0}-${opcoes.mascaraOmbroR ? 1 : 0}`;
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
				uniform vec4 uSalaBounds;
				uniform vec2 uPortaZ;
				uniform vec2 uJanelaX;
				uniform vec4 uShadowParams;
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

				// 1. Cor unificada do Quarto em perspectiva (luz do sol real + céu + bounce + AO + PCSS)
				vec3 wrCorQuarto = uCorInterna;
				if ( uModoQuarto > 0.001 ) {
					if ( uTemFaceExterna > 0.5 && dot( wrNLocal, uNormalExterna ) > 0.85 ) {
						wrCorQuarto = uCorExterna;
					} else {
						float wrSombraQ = wrAmostrarSombraQuarto( wrNWorld, uDirLuz, uShadowParams );
						vec3 wrAlbedo = ( wrNLocal.y > 0.85 && vWrWorldPos.y > 0.494 )
							? vec3( 0.99, 0.985, 0.975 )
							: vec3( 0.955, 0.948, 0.930 );
						wrCorQuarto = wrCalcularLuzQuarto(
							vWrWorldPos,
							wrNWorld,
							uDirLuz,
							wrSombraQ,
							uSalaBounds,
							uPortaZ,
							uJanelaX,
							wrAlbedo
						);
					}
				}

				// 2. Cor exata da splash isométrica em t = 0 (garante 0% pixelmatch com a splash)
				vec3 wrCorSplash = wrCorQuarto;
				if ( uModoQuarto < 0.999 ) {
					float wrSombraMap = wrAmostrarSombraSplash8x();
					float wrContraLuz = max(
						smoothstep( -0.08, -0.18, wrNWorld.y ),
						smoothstep( 0.02, -0.08, dot( wrNWorld, uDirLuz ) )
					);
					float wrSombraSplash = max( wrSombraMap, wrContraLuz );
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
						wrCorSplash = wrIgnorar ? uCorInterna : mix( uCorInterna, uCorSombra, wrSombraSplash );
					}
				}

				outgoingLight = mix( wrCorSplash, wrCorQuarto, uModoQuarto );

				#include <opaque_fragment>
				`,
			);
	};

	material.userData.uniformesP1 = uniformes;
	return material;
}

export function criarMaterialPisoP1(direcaoLuz: THREE.Vector3): THREE.MeshLambertMaterial {
	const uniformes: UniformesMaterialPisoP1 = {
		uCorFundo: { value: new THREE.Color(CORES.fundo) },
		uOpacidade: { value: 0.0 },
		uDirLuz: { value: direcaoLuz.clone().normalize() },
		uSalaBounds: { value: new THREE.Vector4(-0.365, 0.365, -0.365, 0.365) },
		uPortaZ: { value: new THREE.Vector2(-0.105, 0.155) },
		uJanelaX: { value: new THREE.Vector2(-0.19, 0.19) },
		uShadowParams: { value: new THREE.Vector4(1.9, 6.0, PARAMETROS_P1.tanRaioSolarPcss, 0.0) },
	};

	const material = new THREE.MeshLambertMaterial({
		color: 0xffffff,
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetFactor: 1.5,
		polygonOffsetUnits: 1.5,
	});

	material.customProgramCacheKey = () => 'wr-p1r3-piso-v1';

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
				uniform vec3 uCorFundo;
				uniform float uOpacidade;
				uniform vec3 uDirLuz;
				uniform vec4 uSalaBounds;
				uniform vec2 uPortaZ;
				uniform vec2 uJanelaX;
				uniform vec4 uShadowParams;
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
				vec3 wrN = vec3( 0.0, 1.0, 0.0 );
				float wrSombra = wrAmostrarSombraQuarto( wrN, uDirLuz, uShadowParams );
				vec3 wrCorPiso = wrCalcularLuzQuarto(
					vWrWorldPos,
					wrN,
					uDirLuz,
					wrSombra,
					uSalaBounds,
					uPortaZ,
					uJanelaX,
					vec3( 0.975, 0.968, 0.948 )
				);

				outgoingLight = wrCorPiso;
				diffuseColor.a = uOpacidade;

				#include <opaque_fragment>
				`,
			);
	};

	material.userData.uniformesPisoP1 = uniformes;
	return material;
}

/**
 * Material simples para os pedestais cinza da régua de Vitrines (?vitrines),
 * usando o mesmo modelo unificado de luz + PCSS para pousarem no piso com sombra coerente.
 */
export function criarMaterialPedestalP1(
	direcaoLuz: THREE.Vector3,
	corHex = '#B4B3AD',
): THREE.MeshLambertMaterial {
	const uniformes: UniformesMaterialPedestalP1 = {
		uCorBase: { value: new THREE.Color(corHex) },
		uDirLuz: { value: direcaoLuz.clone().normalize() },
		uSalaBounds: { value: new THREE.Vector4(-0.365, 0.365, -0.365, 0.365) },
		uPortaZ: { value: new THREE.Vector2(-0.105, 0.155) },
		uJanelaX: { value: new THREE.Vector2(-0.19, 0.19) },
		uShadowParams: { value: new THREE.Vector4(1.9, 6.0, PARAMETROS_P1.tanRaioSolarPcss, 0.0) },
	};

	const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
	material.customProgramCacheKey = () => 'wr-p1r3-pedestal-v1';

	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniformes);

		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				/* glsl */ `
				#include <common>
				varying vec3 vWrWorldPos;
				varying vec3 vWrWorldNormal;
				`,
			)
			.replace(
				'#include <begin_vertex>',
				/* glsl */ `
				#include <begin_vertex>
				vWrWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
				vWrWorldNormal = normalize( mat3( modelMatrix ) * normal );
				`,
			);

		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				/* glsl */ `
				#include <common>
				uniform vec3 uCorBase;
				uniform vec3 uDirLuz;
				uniform vec4 uSalaBounds;
				uniform vec2 uPortaZ;
				uniform vec2 uJanelaX;
				uniform vec4 uShadowParams;
				varying vec3 vWrWorldPos;
				varying vec3 vWrWorldNormal;
				`,
			)
			.replace(
				'#include <shadowmap_pars_fragment>',
				`#include <shadowmap_pars_fragment>\n${GLSL_LUZ_E_PCSS_QUARTO}`,
			)
			.replace(
				'#include <opaque_fragment>',
				/* glsl */ `
				vec3 wrN = normalize( vWrWorldNormal );
				float wrSombra = wrAmostrarSombraQuarto( wrN, uDirLuz, uShadowParams );
				outgoingLight = wrCalcularLuzQuarto(
					vWrWorldPos,
					wrN,
					uDirLuz,
					wrSombra,
					uSalaBounds,
					uPortaZ,
					uJanelaX,
					uCorBase
				);
				#include <opaque_fragment>
				`,
			);
	};

	material.userData.uniformesPedestalP1 = uniformes;
	return material;
}
