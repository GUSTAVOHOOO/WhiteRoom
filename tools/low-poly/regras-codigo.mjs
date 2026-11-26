import { LIMITES } from './limites.mjs';

function removerComentariosJs(codigo) {
  return String(codigo ?? '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

const PROPRIEDADES_TEXTURA = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'gradientMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
];

/**
 * Verifica Regra 1 no material da cena 3D e no código-fonte da peça:
 * - sem Line* (Line, LineSegments, LineLoop, LineBasicMaterial, LineDashedMaterial)
 * - sem map / texturas / gradientMap (salvo exceção declarada: texto-vetorial ou tela-pixel)
 * - sem gradiente interpolado em vértices do mesmo triângulo
 * - sem transparência / transmission não declarada
 */
export function verificarMaterialECodigo(objeto3d, geomInfo, ficha = {}, codigoFonte = '', limites = LIMITES) {
  const lim = (limites ?? LIMITES).material;
  const limPal = (limites ?? LIMITES).paleta;
  const excecoesMat = new Set(
    (Array.isArray(ficha.excecoesMaterial) ? ficha.excecoesMaterial : []).filter((e) =>
      lim.excecoesPermitidas.includes(e),
    ),
  );
  const permiteTransparencia = Boolean(ficha.excecoesTransparencia);
  const motivosEmissive = lim.emissiveMotivosPermitidos ?? ['nucleo-luz', 'tela'];
  const excecoesLum = Array.isArray(ficha.excecoesLuminosidade) ? ficha.excecoesLuminosidade : [];
  const temNucleoLuz = excecoesLum.some((e) => e?.motivo === 'nucleo-luz');
  const temTela = excecoesLum.some((e) => e?.motivo === 'tela');
  const permiteEmissiveNaFicha = excecoesLum.some((e) => motivosEmissive.includes(e?.motivo));

  const violacoes = [];
  let encontrouEmissive = false;

  // 1. Inspeção em tempo de execução no grafo Three.js
  objeto3d.traverse((no) => {
    if (no.isLine || no.isLineSegments || no.isLineLoop) {
      violacoes.push(`Objeto proibido de contorno na cena: ${no.type} (${no.name || 'sem-nome'})`);
    }
    if (!no.material) return;
    const mats = Array.isArray(no.material) ? no.material : [no.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.isLineBasicMaterial || mat.isLineDashedMaterial) {
        violacoes.push(`Material de contorno proibido: ${mat.type}`);
      }
      if (mat.isMeshBasicMaterial || mat.isMeshMatcapMaterial || mat.isShaderMaterial || mat.isRawShaderMaterial) {
        violacoes.push(`Material sem iluminação física proibido na peça: ${mat.type} (${no.name || 'sem-nome'})`);
      }

      if (typeof mat.roughness === 'number' && mat.roughness < (lim.roughnessMin ?? 0.45) - 1e-4) {
        violacoes.push(
          `Material "${mat.name || mat.type}" brilhante demais: roughness=${mat.roughness.toFixed(2)} < ${lim.roughnessMin ?? 0.45}`,
        );
      }
      if (typeof mat.metalness === 'number' && mat.metalness > (lim.metalnessMax ?? 0.20) + 1e-4) {
        violacoes.push(
          `Material "${mat.name || mat.type}" metálico demais: metalness=${mat.metalness.toFixed(2)} > ${lim.metalnessMax ?? 0.20}`,
        );
      }
      if (mat.isMeshPhongMaterial && (mat.shininess ?? 30) > 35) {
        violacoes.push(`Material "${mat.name || mat.type}" especular demais: shininess=${mat.shininess}`);
      }

      if (mat.emissive?.isColor) {
        const emEfetivo =
          Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b) *
          (typeof mat.emissiveIntensity === 'number' ? mat.emissiveIntensity : 1);
        if (emEfetivo > 1e-3) {
          encontrouEmissive = true;
          if (!permiteEmissiveNaFicha) {
            violacoes.push(
              `Material "${mat.name || mat.type}" usa emissive (${emEfetivo.toFixed(2)}) sem exceção ${motivosEmissive.join('/')} declarada na ficha`,
            );
          } else if (emEfetivo > (lim.emissiveIntensidadeMax ?? 0.35) + 1e-4) {
            violacoes.push(
              `Material "${mat.name || mat.type}" excede teto de emissive: ${emEfetivo.toFixed(2)} > ${lim.emissiveIntensidadeMax ?? 0.35}`,
            );
          }
        }
      }

      const excMat = mat.userData?.excecaoRegra1;
      const texturaPermitida = Boolean(excMat && excecoesMat.has(excMat));

      for (const prop of PROPRIEDADES_TEXTURA) {
        if (mat[prop]) {
          if (prop === 'map' && texturaPermitida) continue;
          violacoes.push(`Material "${mat.name || mat.type}" usa textura/mapa proibido: .${prop}`);
        }
      }

      if ((mat.transparent || (typeof mat.opacity === 'number' && mat.opacity < 1)) && !permiteTransparencia) {
        violacoes.push(
          `Material "${mat.name || mat.type}" usa transparência não declarada (transparent=${mat.transparent}, opacity=${mat.opacity})`,
        );
      }
      if (typeof mat.transmission === 'number' && mat.transmission > 0) {
        violacoes.push(`Material "${mat.name || mat.type}" usa transmission (${mat.transmission}), proibido na stack`);
      }
    }
  });

  if (encontrouEmissive && permiteEmissiveNaFicha && typeof geomInfo?.fracaoAreaEmissiva === 'number') {
    const tetoAreaEm = temTela
      ? (limPal?.telaMaxFracaoArea ?? 0.20)
      : temNucleoLuz
        ? (limPal?.nucleoLuzMaxFracaoArea ?? 0.05)
        : 0;
    if (geomInfo.fracaoAreaEmissiva > tetoAreaEm + 1e-6) {
      violacoes.push(
        `Área com material emissive (${(geomInfo.fracaoAreaEmissiva * 100).toFixed(1)}%) excede limite ≤ ${(tetoAreaEm * 100).toFixed(0)}% da peça`,
      );
    }
  }

  if (geomInfo.triangulosComGradiente > 0) {
    violacoes.push(
      `${geomInfo.triangulosComGradiente} triângulo(s) possuem cores diferentes nos 3 vértices (gradiente interpolado proibido)`,
    );
  }

  // 2. Inspeção estática no código-fonte da peça
  const limpo = removerComentariosJs(codigoFonte);
  if (limpo.length > 0) {
    const padroesContorno = [
      /\bLineBasicMaterial\b/,
      /\bLineDashedMaterial\b/,
      /\bLineSegments\b/,
      /\bLineLoop\b/,
      /\bnew\s+(?:THREE\.)?Line\b/,
    ];
    for (const rx of padroesContorno) {
      if (rx.test(limpo)) {
        violacoes.push(`Código-fonte referencia contorno proibido (${rx.source})`);
      }
    }
    if (excecoesMat.size === 0) {
      if (/\bTextureLoader\b/.test(limpo)) {
        violacoes.push('Código-fonte referencia TextureLoader sem exceção declarada');
      }
      if (/\bCanvasTexture\b/.test(limpo)) {
        violacoes.push('Código-fonte referencia CanvasTexture sem exceção declarada');
      }
    }
  }

  return {
    status: violacoes.length > 0 ? 'FAIL' : 'PASS',
    violacoes,
  };
}
