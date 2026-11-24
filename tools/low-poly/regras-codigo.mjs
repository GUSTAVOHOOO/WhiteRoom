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
export function verificarMaterialECodigo(objeto3d, geomInfo, ficha = {}, codigoFonte = '') {
  const lim = LIMITES.material;
  const excecoesMat = new Set(
    (Array.isArray(ficha.excecoesMaterial) ? ficha.excecoesMaterial : []).filter((e) =>
      lim.excecoesPermitidas.includes(e),
    ),
  );
  const permiteTransparencia = Boolean(ficha.excecoesTransparencia);

  const violacoes = [];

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
