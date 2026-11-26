import * as THREE from 'three';
import { LIMITES } from './limites.mjs';
import { linearSrgbParaOklab, deltaEOklab } from './cor.mjs';

/**
 * Solda vértices por posição com tolerância euclidiana usando grade espacial 27-vizinhos,
 * evitando separação artificial em fronteiras de célula.
 */
export function soldarVertices(pontos, tolerancia = LIMITES.geometria.toleranciaSolda) {
  const invTol = 1 / tolerancia;
  const tol2 = tolerancia * tolerancia;
  const celulas = new Map();
  const unicos = [];
  const indicesSoldados = new Int32Array(pontos.length);

  for (let i = 0; i < pontos.length; i++) {
    const p = pontos[i];
    const cx = Math.floor(p[0] * invTol);
    const cy = Math.floor(p[1] * invTol);
    const cz = Math.floor(p[2] * invTol);

    let encontrado = -1;
    busca: for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const chave = `${cx + dx},${cy + dy},${cz + dz}`;
          const lista = celulas.get(chave);
          if (!lista) continue;
          for (let j = 0; j < lista.length; j++) {
            const idx = lista[j];
            const u = unicos[idx];
            const ex = p[0] - u[0];
            const ey = p[1] - u[1];
            const ez = p[2] - u[2];
            if (ex * ex + ey * ey + ez * ez <= tol2) {
              encontrado = idx;
              break busca;
            }
          }
        }
      }
    }

    if (encontrado !== -1) {
      indicesSoldados[i] = encontrado;
    } else {
      const novoIdx = unicos.length;
      unicos.push([p[0], p[1], p[2]]);
      indicesSoldados[i] = novoIdx;
      const chave = `${cx},${cy},${cz}`;
      let lista = celulas.get(chave);
      if (!lista) {
        lista = [];
        celulas.set(chave, lista);
      }
      lista.push(novoIdx);
    }
  }

  return { indicesSoldados, unicos, totalUnicos: unicos.length };
}

function mediana(valores) {
  if (valores.length === 0) return 0;
  const ord = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ord.length / 2);
  return ord.length % 2 === 1 ? ord[meio] : (ord[meio - 1] + ord[meio]) / 2;
}

function percentil(valores, p) {
  if (valores.length === 0) return 0;
  const ord = [...valores].sort((a, b) => a - b);
  const pos = (ord.length - 1) * p;
  const base = Math.floor(pos);
  const resto = pos - base;
  if (base + 1 < ord.length) {
    return ord[base] + resto * (ord[base + 1] - ord[base]);
  }
  return ord[base];
}

/** Envoltória convexa 2D (CCW, algoritmo Monotone Chain). */
export function envoltoriaConvexa2D(pontos) {
  if (pontos.length <= 2) return pontos.slice();
  const ord = [...pontos].sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const inf = [];
  for (const p of ord) {
    while (inf.length >= 2 && cross(inf[inf.length - 2], inf[inf.length - 1], p) <= 0) inf.pop();
    inf.push(p);
  }
  const sup = [];
  for (let i = ord.length - 1; i >= 0; i--) {
    const p = ord[i];
    while (sup.length >= 2 && cross(sup[sup.length - 2], sup[sup.length - 1], p) <= 0) sup.pop();
    sup.push(p);
  }
  inf.pop();
  sup.pop();
  return inf.concat(sup);
}

/**
 * Menor altura (largura mínima 3D) e maior extensão da faceta no seu próprio plano.
 */
function medirPlanoFaceta(vertices, normal) {
  if (!vertices || vertices.length < 3) return { larguraMin3D: 0, comprimentoMax3D: 0 };
  const up = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let ux = up[1] * normal[2] - up[2] * normal[1];
  let uy = up[2] * normal[0] - up[0] * normal[2];
  let uz = up[0] * normal[1] - up[1] * normal[0];
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  const vx = normal[1] * uz - normal[2] * uy;
  const vy = normal[2] * ux - normal[0] * uz;
  const vz = normal[0] * uy - normal[1] * ux;

  const pts2 = vertices.map((p) => [
    p[0] * ux + p[1] * uy + p[2] * uz,
    p[0] * vx + p[1] * vy + p[2] * vz,
  ]);
  const hull = envoltoriaConvexa2D(pts2);
  if (hull.length < 3) return { larguraMin3D: 0, comprimentoMax3D: 0 };

  let minW = Infinity;
  let maxL = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue;
    const nx = -dy / len;
    const ny = dx / len;
    let lo = Infinity;
    let hi = -Infinity;
    let loT = Infinity;
    let hiT = -Infinity;
    const tx = dx / len;
    const ty = dy / len;
    for (const q of hull) {
      const pn = q[0] * nx + q[1] * ny;
      if (pn < lo) lo = pn;
      if (pn > hi) hi = pn;
      const pt = q[0] * tx + q[1] * ty;
      if (pt < loT) loT = pt;
      if (pt > hiT) hiT = pt;
    }
    const w = hi - lo;
    const l = hiT - loT;
    if (w < minW) minW = w;
    if (l > maxL) maxL = l;
  }
  return {
    larguraMin3D: Number.isFinite(minW) ? minW : 0,
    comprimentoMax3D: maxL,
  };
}

function corMaterialLinear(material) {
  if (material && material.color && material.color.isColor) {
    return [material.color.r, material.color.g, material.color.b];
  }
  return [1, 1, 1];
}

function materialDoTriangulo(mesh, triIdx) {
  const mat = mesh.material;
  if (!Array.isArray(mat)) return mat;
  const groups = mesh.geometry?.groups;
  if (groups && groups.length > 0) {
    const vertStart = triIdx * 3;
    for (const g of groups) {
      if (vertStart >= g.start && vertStart < g.start + g.count) {
        return mat[g.materialIndex] ?? mat[0];
      }
    }
  }
  return mat[0];
}

function extrairMalhaUnica(mesh, matrizMundo, corInstancia, malhaId, opcoes) {
  const geom = mesh.geometry;
  const posAttr = geom?.attributes?.position;
  if (!posAttr) return null;

  const indexAttr = geom.getIndex();
  const colorAttr = geom.attributes.color;
  const normalAttr = geom.attributes.normal;
  const totalTri = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
  const det = matrizMundo.determinant();
  const inverterWinding = det < 0;
  const matrizNormal = new THREE.Matrix3().getNormalMatrix(matrizMundo);

  const pontosBrutos = [];
  const triangulos = [];
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const n0 = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  const n2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const cross = new THREE.Vector3();

  let triangulosDegenerados = 0;
  let triangulosComGradiente = 0;
  let triangulosComNormalSuave = 0;
  let areaEmissiva = 0;
  const cosTolNormalPlana = Math.cos((opcoes.limites.angulos.coplanarMaxGraus * Math.PI) / 180);

  const limArea = opcoes.limites.geometria.areaDegeneradaMin;
  const limAresta = opcoes.limites.geometria.arestaDegeneradaMin;
  const limGrad = opcoes.limites.material.toleranciaGradienteVerticeDeltaE;

  const verticesSubMalha = [];

  for (let t = 0; t < totalTri; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + (inverterWinding ? 2 : 1)) : t * 3 + (inverterWinding ? 2 : 1);
    const i2 = indexAttr ? indexAttr.getX(t * 3 + (inverterWinding ? 1 : 2)) : t * 3 + (inverterWinding ? 1 : 2);

    v0.fromBufferAttribute(posAttr, i0).applyMatrix4(matrizMundo);
    v1.fromBufferAttribute(posAttr, i1).applyMatrix4(matrizMundo);
    v2.fromBufferAttribute(posAttr, i2).applyMatrix4(matrizMundo);

    const validoNum =
      Number.isFinite(v0.x) && Number.isFinite(v0.y) && Number.isFinite(v0.z) &&
      Number.isFinite(v1.x) && Number.isFinite(v1.y) && Number.isFinite(v1.z) &&
      Number.isFinite(v2.x) && Number.isFinite(v2.y) && Number.isFinite(v2.z);

    e1.subVectors(v1, v0);
    e2.subVectors(v2, v0);
    cross.crossVectors(e1, e2);
    const lenCross = cross.length();
    const area = 0.5 * lenCross;
    const l0 = v0.distanceTo(v1);
    const l1 = v1.distanceTo(v2);
    const l2Real = v2.distanceTo(v0);

    const degenerado = !validoNum || area <= limArea || l0 <= limAresta || l1 <= limAresta || l2Real <= limAresta;
    if (degenerado) {
      triangulosDegenerados++;
    }

    const normal = degenerado
      ? [0, 1, 0]
      : [cross.x / lenCross, cross.y / lenCross, cross.z / lenCross];

    const centro = [
      (v0.x + v1.x + v2.x) / 3,
      (v0.y + v1.y + v2.y) / 3,
      (v0.z + v1.z + v2.z) / 3,
    ];

    const mat = materialDoTriangulo(mesh, t);
    if (!degenerado && mat?.emissive?.isColor) {
      const emEfetivo =
        Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b) *
        (typeof mat.emissiveIntensity === 'number' ? mat.emissiveIntensity : 1);
      if (emEfetivo > 1e-3) {
        areaEmissiva += area;
      }
    }
    const baseCor = corMaterialLinear(mat);
    const instCor = corInstancia ?? [1, 1, 1];
    const usaVertCor = Boolean(mat?.vertexColors && colorAttr);

    // Verifica sombreamento facetado (flatShading ou normais de vértice alinhadas à normal da face)
    if (!degenerado && mat && !mat.isMeshBasicMaterial && !mat.flatShading) {
      if (!normalAttr) {
        triangulosComNormalSuave++;
      } else {
        n0.fromBufferAttribute(normalAttr, i0).applyMatrix3(matrizNormal).normalize();
        n1.fromBufferAttribute(normalAttr, i1).applyMatrix3(matrizNormal).normalize();
        n2.fromBufferAttribute(normalAttr, i2).applyMatrix3(matrizNormal).normalize();
        const d0 = n0.x * normal[0] + n0.y * normal[1] + n0.z * normal[2];
        const d1 = n1.x * normal[0] + n1.y * normal[1] + n1.z * normal[2];
        const d2 = n2.x * normal[0] + n2.y * normal[1] + n2.z * normal[2];
        if (d0 < cosTolNormalPlana || d1 < cosTolNormalPlana || d2 < cosTolNormalPlana) {
          triangulosComNormalSuave++;
        }
      }
    }

    const corVert = (idxVert) => {
      const vr = usaVertCor ? colorAttr.getX(idxVert) : 1;
      const vg = usaVertCor ? colorAttr.getY(idxVert) : 1;
      const vb = usaVertCor ? colorAttr.getZ(idxVert) : 1;
      return [
        baseCor[0] * instCor[0] * vr,
        baseCor[1] * instCor[1] * vg,
        baseCor[2] * instCor[2] * vb,
      ];
    };

    const c0 = corVert(i0);
    const c1 = corVert(i1);
    const c2 = corVert(i2);

    if (usaVertCor) {
      const lab0 = linearSrgbParaOklab(c0[0], c0[1], c0[2]);
      const lab1 = linearSrgbParaOklab(c1[0], c1[1], c1[2]);
      const lab2 = linearSrgbParaOklab(c2[0], c2[1], c2[2]);
      if (
        deltaEOklab(lab0, lab1) > limGrad ||
        deltaEOklab(lab1, lab2) > limGrad ||
        deltaEOklab(lab2, lab0) > limGrad
      ) {
        triangulosComGradiente++;
      }
    }

    const corMedia = [
      (c0[0] + c1[0] + c2[0]) / 3,
      (c0[1] + c1[1] + c2[1]) / 3,
      (c0[2] + c1[2] + c2[2]) / 3,
    ];

    const pIdxBase = pontosBrutos.length;
    const p0 = [v0.x, v0.y, v0.z];
    const p1 = [v1.x, v1.y, v1.z];
    const p2 = [v2.x, v2.y, v2.z];
    pontosBrutos.push(p0, p1, p2);
    verticesSubMalha.push(p0, p1, p2);

    triangulos.push({
      malhaId,
      indiceLocal: t,
      pontos: [p0, p1, p2],
      pIdxBase,
      area,
      normal,
      centro,
      corLinear: corMedia,
      degenerado,
    });
  }

  // Solda vértices desta malha/instância para topologia e ângulos
  const { indicesSoldados } = soldarVertices(pontosBrutos, opcoes.limites.geometria.toleranciaSolda);

  const arestas = new Map();
  const addAresta = (a, b, triIdx) => {
    const min = a < b ? a : b;
    const max = a < b ? b : a;
    const dir = a < b ? 1 : -1;
    const chave = `${min}:${max}`;
    let lista = arestas.get(chave);
    if (!lista) {
      lista = [];
      arestas.set(chave, lista);
    }
    lista.push({ tri: triIdx, dir });
  };

  for (let t = 0; t < triangulos.length; t++) {
    const tri = triangulos[t];
    if (tri.degenerado) continue;
    const a = indicesSoldados[tri.pIdxBase];
    const b = indicesSoldados[tri.pIdxBase + 1];
    const c = indicesSoldados[tri.pIdxBase + 2];
    if (a === b || b === c || c === a) {
      tri.degenerado = true;
      triangulosDegenerados++;
      continue;
    }
    tri.vertsSoldados = [a, b, c];
    addAresta(a, b, t);
    addAresta(b, c, t);
    addAresta(c, a, t);
  }

  let arestasBorda = 0;
  let arestasNaoManifold = 0;
  let arestasWindingInconsistente = 0;
  const vizinhosTri = Array.from({ length: triangulos.length }, () => []);

  for (const lista of arestas.values()) {
    if (lista.length === 1) {
      arestasBorda++;
    } else if (lista.length === 2) {
      const tA = lista[0].tri;
      const tB = lista[1].tri;
      // Numa malha orientada consistentemente, a aresta compartilhada é percorrida em sentidos opostos
      if (lista[0].dir === lista[1].dir) {
        arestasWindingInconsistente++;
      }
      const nA = triangulos[tA].normal;
      const nB = triangulos[tB].normal;
      const dot = Math.max(-1, Math.min(1, nA[0] * nB[0] + nA[1] * nB[1] + nA[2] * nB[2]));
      const ang = (Math.acos(dot) * 180) / Math.PI;
      vizinhosTri[tA].push({ tri: tB, anguloGraus: ang });
      vizinhosTri[tB].push({ tri: tA, anguloGraus: ang });
    } else {
      arestasNaoManifold++;
      for (let i = 0; i < lista.length; i++) {
        for (let j = i + 1; j < lista.length; j++) {
          const tA = lista[i].tri;
          const tB = lista[j].tri;
          const nA = triangulos[tA].normal;
          const nB = triangulos[tB].normal;
          const dot = Math.max(-1, Math.min(1, nA[0] * nB[0] + nA[1] * nB[1] + nA[2] * nB[2]));
          const ang = (Math.acos(dot) * 180) / Math.PI;
          vizinhosTri[tA].push({ tri: tB, anguloGraus: ang });
          vizinhosTri[tB].push({ tri: tA, anguloGraus: ang });
        }
      }
    }
  }

  // Volume assinado por componente conexo fechado (detecta cascas invertidas para dentro)
  const visitadoComp = new Uint8Array(triangulos.length);
  let cascasInvertidas = 0;
  for (let t = 0; t < triangulos.length; t++) {
    if (triangulos[t].degenerado || visitadoComp[t]) continue;
    visitadoComp[t] = 1;
    const fila = [t];
    const comp = [t];
    while (fila.length > 0) {
      const atual = fila.shift();
      for (const viz of vizinhosTri[atual]) {
        if (!visitadoComp[viz.tri] && !triangulos[viz.tri].degenerado) {
          visitadoComp[viz.tri] = 1;
          comp.push(viz.tri);
          fila.push(viz.tri);
        }
      }
    }
    // Verifica se o componente é fechado (0 arestas de borda incidentes)
    let fechadaComp = true;
    for (const ti of comp) {
      const [a, b, c] = triangulos[ti].vertsSoldados;
      const chaves = [
        a < b ? `${a}:${b}` : `${b}:${a}`,
        b < c ? `${b}:${c}` : `${c}:${b}`,
        c < a ? `${c}:${a}` : `${a}:${c}`,
      ];
      for (const ch of chaves) {
        if ((arestas.get(ch)?.length ?? 0) === 1) {
          fechadaComp = false;
          break;
        }
      }
      if (!fechadaComp) break;
    }
    if (fechadaComp && comp.length >= 4) {
      const ref = triangulos[comp[0]].pontos[0];
      let vol6 = 0;
      for (const ti of comp) {
        const [p0, p1, p2] = triangulos[ti].pontos;
        const ax = p0[0] - ref[0], ay = p0[1] - ref[1], az = p0[2] - ref[2];
        const bx = p1[0] - ref[0], by = p1[1] - ref[1], bz = p1[2] - ref[2];
        const cx = p2[0] - ref[0], cy = p2[1] - ref[1], cz = p2[2] - ref[2];
        vol6 +=
          ax * (by * cz - bz * cy) +
          ay * (bz * cx - bx * cz) +
          az * (bx * cy - by * cx);
      }
      if (vol6 / 6 < -1e-12) {
        cascasInvertidas++;
      }
    }
  }

  // Agrupamento de triângulos coplanares do mesmo plano em 1 faceta só
  const limCoplanar = opcoes.limites.angulos.coplanarMaxGraus;
  const tolPlano = opcoes.limites.geometria.toleranciaPlanoFracaoH * opcoes.alturaH;
  const facetaDoTri = new Int32Array(triangulos.length).fill(-1);
  const facetasLocais = [];
  let facetasComCorDividida = 0;

  for (let t = 0; t < triangulos.length; t++) {
    if (triangulos[t].degenerado || facetaDoTri[t] !== -1) continue;
    const fIdx = facetasLocais.length;
    const seed = triangulos[t];
    const fila = [t];
    facetaDoTri[t] = fIdx;
    const membros = [t];

    while (fila.length > 0) {
      const atual = fila.shift();
      for (const viz of vizinhosTri[atual]) {
        const j = viz.tri;
        if (facetaDoTri[j] !== -1 || triangulos[j].degenerado) continue;
        if (viz.anguloGraus >= limCoplanar) continue;
        // Verifica ângulo e distância ao plano da semente para não fundir superfícies curvas suaves
        const nJ = triangulos[j].normal;
        const dotSeed = Math.max(
          -1,
          Math.min(1, seed.normal[0] * nJ[0] + seed.normal[1] * nJ[1] + seed.normal[2] * nJ[2]),
        );
        const angSeed = (Math.acos(dotSeed) * 180) / Math.PI;
        if (angSeed >= limCoplanar) continue;

        const cJ = triangulos[j].centro;
        const distPlano = Math.abs(
          (cJ[0] - seed.centro[0]) * seed.normal[0] +
          (cJ[1] - seed.centro[1]) * seed.normal[1] +
          (cJ[2] - seed.centro[2]) * seed.normal[2],
        );
        if (distPlano > tolPlano) continue;

        facetaDoTri[j] = fIdx;
        membros.push(j);
        fila.push(j);
      }
    }

    let areaTotal = 0;
    let nx = 0, ny = 0, nz = 0;
    let cx = 0, cy = 0, cz = 0;
    let cr = 0, cg = 0, cb = 0;
    const vertsUnicosMap = new Map();
    const labSeed = linearSrgbParaOklab(seed.corLinear[0], seed.corLinear[1], seed.corLinear[2]);
    let corDividida = false;

    for (const m of membros) {
      const tri = triangulos[m];
      const w = tri.area;
      areaTotal += w;
      nx += tri.normal[0] * w;
      ny += tri.normal[1] * w;
      nz += tri.normal[2] * w;
      cx += tri.centro[0] * w;
      cy += tri.centro[1] * w;
      cz += tri.centro[2] * w;
      cr += tri.corLinear[0] * w;
      cg += tri.corLinear[1] * w;
      cb += tri.corLinear[2] * w;

      for (let k = 0; k < 3; k++) {
        const vs = tri.vertsSoldados[k];
        if (!vertsUnicosMap.has(vs)) {
          vertsUnicosMap.set(vs, tri.pontos[k]);
        }
      }

      const labM = linearSrgbParaOklab(tri.corLinear[0], tri.corLinear[1], tri.corLinear[2]);
      if (deltaEOklab(labSeed, labM) > opcoes.limites.paleta.toleranciaCorIgualDeltaE) {
        corDividida = true;
      }
    }

    if (corDividida) facetasComCorDividida++;

    const nLen = Math.hypot(nx, ny, nz) || 1;
    const normalFac = [nx / nLen, ny / nLen, nz / nLen];
    const vertsFac = [...vertsUnicosMap.values()];
    const { larguraMin3D, comprimentoMax3D } = medirPlanoFaceta(vertsFac, normalFac);
    facetasLocais.push({
      malhaId,
      area: areaTotal,
      raizArea3D: Math.sqrt(Math.max(0, areaTotal)),
      larguraMin3D,
      comprimentoMax3D,
      normal: normalFac,
      centro: areaTotal > 0 ? [cx / areaTotal, cy / areaTotal, cz / areaTotal] : seed.centro,
      corLinear: areaTotal > 0 ? [cr / areaTotal, cg / areaTotal, cb / areaTotal] : seed.corLinear,
      triangulos: membros,
      vertices: vertsFac,
      vizinhos: new Set(),
      corDividida,
    });
  }

  // Adjacência e ângulos entre facetas distintas
  const arestasFacetas = new Map();
  for (let t = 0; t < triangulos.length; t++) {
    const fA = facetaDoTri[t];
    if (fA === -1) continue;
    for (const viz of vizinhosTri[t]) {
      const fB = facetaDoTri[viz.tri];
      if (fB === -1 || fB === fA) continue;
      const min = fA < fB ? fA : fB;
      const max = fA < fB ? fB : fA;
      const chave = `${min}:${max}`;
      if (!arestasFacetas.has(chave)) {
        const nA = facetasLocais[min].normal;
        const nB = facetasLocais[max].normal;
        const dot = Math.max(-1, Math.min(1, nA[0] * nB[0] + nA[1] * nB[1] + nA[2] * nB[2]));
        const anguloGraus = (Math.acos(dot) * 180) / Math.PI;
        arestasFacetas.set(chave, { a: min, b: max, anguloGraus });
        facetasLocais[min].vizinhos.add(max);
        facetasLocais[max].vizinhos.add(min);
      }
    }
  }

  const matsMalha = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const malhaDoubleSide = matsMalha.length > 0 && matsMalha.every((m) => m && m.side === THREE.DoubleSide);

  return {
    malhaId,
    nome: mesh.name || `malha-${malhaId}`,
    triangulos,
    triangulosDegenerados,
    triangulosComGradiente,
    triangulosComNormalSuave,
    areaEmissiva,
    arestasBorda,
    arestasNaoManifold,
    arestasWindingInconsistente,
    cascasInvertidas,
    malhaDoubleSide,
    facetasLocais,
    arestasFacetas: [...arestasFacetas.values()],
    facetasComCorDividida,
    verticesSubMalha,
  };
}

export function analisarGeometria(objeto3d, opcoes = {}) {
  const limites = opcoes.limites ?? LIMITES;
  const alturaH = opcoes.alturaH ?? limites.unidade.alturaHPadrao;
  objeto3d.updateMatrixWorld(true);

  let chamadasDesenho = 0;
  let totalTriangulos = 0;
  let triangulosDegenerados = 0;
  let triangulosComGradiente = 0;
  let triangulosComNormalSuave = 0;
  let malhasSemSombreamentoFacetado = 0;
  let areaEmissivaTotal = 0;
  let arestasBorda = 0;
  let arestasNaoManifold = 0;
  let arestasWindingInconsistente = 0;
  let cascasInvertidas = 0;
  let totalMalhasProcessadas = 0;
  let todasMalhasDoubleSide = true;
  let facetasComCorDividida = 0;
  const arestasBordaPorMalha = new Map();

  const facetas = [];
  const arestasEntreFacetas = [];
  const subMalhas = [];
  const todosTriangulosMundo = [];

  const matInst = new THREE.Matrix4();
  const matFinal = new THREE.Matrix4();
  const corInstTmp = new THREE.Color();

  let malhaSeq = 0;

  objeto3d.traverse((no) => {
    if (!no.visible) return;
    if (!no.isMesh) return;

    const mats = Array.isArray(no.material) ? no.material : [no.material];
    const grupos = no.geometry?.groups?.length ? no.geometry.groups.length : mats.length;
    chamadasDesenho += Math.max(1, Array.isArray(no.material) ? grupos : 1);

    if (no.isInstancedMesh) {
      const count = no.count;
      for (let idx = 0; idx < count; idx++) {
        no.getMatrixAt(idx, matInst);
        matFinal.multiplyMatrices(no.matrixWorld, matInst);
        let corInst = null;
        if (no.instanceColor) {
          no.getColorAt(idx, corInstTmp);
          corInst = [corInstTmp.r, corInstTmp.g, corInstTmp.b];
        }
        const res = extrairMalhaUnica(no, matFinal, corInst, malhaSeq++, { limites, alturaH });
        if (!res) continue;
        incorporarResultado(res);
      }
    } else {
      const res = extrairMalhaUnica(no, no.matrixWorld, null, malhaSeq++, { limites, alturaH });
      if (!res) return;
      incorporarResultado(res);
    }
  });

  function incorporarResultado(res) {
    const offsetFaceta = facetas.length;
    const offsetTri = todosTriangulosMundo.length;

    totalTriangulos += res.triangulos.length;
    triangulosDegenerados += res.triangulosDegenerados;
    triangulosComGradiente += res.triangulosComGradiente;
    triangulosComNormalSuave += res.triangulosComNormalSuave;
    if (res.triangulosComNormalSuave > 0) malhasSemSombreamentoFacetado++;
    areaEmissivaTotal += res.areaEmissiva ?? 0;
    arestasBorda += res.arestasBorda;
    arestasBordaPorMalha.set(res.nome, (arestasBordaPorMalha.get(res.nome) ?? 0) + res.arestasBorda);
    arestasNaoManifold += res.arestasNaoManifold;
    arestasWindingInconsistente += res.arestasWindingInconsistente;
    cascasInvertidas += res.cascasInvertidas;
    totalMalhasProcessadas++;
    if (!res.malhaDoubleSide) todasMalhasDoubleSide = false;
    facetasComCorDividida += res.facetasComCorDividida;

    for (const tri of res.triangulos) {
      todosTriangulosMundo.push(tri);
    }

    for (const f of res.facetasLocais) {
      facetas.push({
        indice: facetas.length,
        malhaId: f.malhaId,
        area: f.area,
        raizArea3D: f.raizArea3D,
        larguraMin3D: f.larguraMin3D,
        comprimentoMax3D: f.comprimentoMax3D,
        normal: f.normal,
        centro: f.centro,
        corLinear: f.corLinear,
        triangulos: f.triangulos.map((t) => t + offsetTri),
        vertices: f.vertices,
        vizinhos: [...f.vizinhos].map((v) => v + offsetFaceta),
        corDividida: f.corDividida,
      });
    }

    for (const ar of res.arestasFacetas) {
      arestasEntreFacetas.push({
        a: ar.a + offsetFaceta,
        b: ar.b + offsetFaceta,
        anguloGraus: ar.anguloGraus,
      });
    }

    subMalhas.push({
      malhaId: res.malhaId,
      nome: res.nome,
      vertices: res.verticesSubMalha,
    });
  }

  // Estatísticas de ângulos entre facetas vizinhas
  const valoresAng = arestasEntreFacetas.map((e) => e.anguloGraus);
  const binsLim = limites.angulos.binsHistogramaGraus;
  const histograma = [];
  for (let i = 0; i < binsLim.length - 1; i++) {
    const de = binsLim[i];
    const ate = binsLim[i + 1];
    const contagem = valoresAng.filter((a) =>
      i === binsLim.length - 2 ? a >= de && a <= ate : a >= de && a < ate,
    ).length;
    histograma.push({ faixa: `${de}°–${ate}°`, de, ate, contagem });
  }

  const naFaixaProibida = valoresAng.filter(
    (a) => a >= limites.angulos.coplanarMaxGraus && a <= limites.angulos.visivelMinGraus,
  ).length;
  const pctProibida = valoresAng.length > 0 ? (naFaixaProibida / valoresAng.length) * 100 : 0;

  const angulos = {
    arestasEntreFacetas: valoresAng.length,
    medianaGraus: mediana(valoresAng),
    minGraus: valoresAng.length ? Math.min(...valoresAng) : 0,
    maxGraus: valoresAng.length ? Math.max(...valoresAng) : 0,
    contagemFaixaProibida: naFaixaProibida,
    porcentagemFaixaProibida: pctProibida,
    histograma,
  };

  // Estatísticas de tamanhos de facetas (Regra 5: 60/30/10 + razão maior/menor)
  const areas = facetas.map((f) => f.area).filter((a) => a > 0);
  const areaTotal = areas.reduce((acc, a) => acc + a, 0);
  const areaMin = areas.length ? Math.min(...areas) : 0;
  const areaMax = areas.length ? Math.max(...areas) : 0;
  const areaRef =
    areas.length >= 5
      ? percentil(areas, limites.tamanhos.percentilReferencia)
      : areaMax;

  let areaG = 0, areaM = 0, areaP = 0;
  let qtdG = 0, qtdM = 0, qtdP = 0;
  for (const a of areas) {
    const frac = areaRef > 0 ? a / areaRef : 1;
    if (frac >= limites.tamanhos.limiarGFracaoRef) {
      areaG += a;
      qtdG++;
    } else if (frac >= limites.tamanhos.limiarMFracaoRef) {
      areaM += a;
      qtdM++;
    } else {
      areaP += a;
      qtdP++;
    }
  }

  const p05 = percentil(areas, 0.05);
  const p95 = percentil(areas, 0.95);
  const tamanhos = {
    totalFacetas: facetas.length,
    areaTotal,
    areaMin,
    areaMax,
    areaRefP95: areaRef,
    razaoMaiorMenor: areaMin > 0 ? areaMax / areaMin : 0,
    razaoP95P05: p05 > 0 ? p95 / p05 : 0,
    porcentagemArea: {
      G: areaTotal > 0 ? (areaG / areaTotal) * 100 : 0,
      M: areaTotal > 0 ? (areaM / areaTotal) * 100 : 0,
      P: areaTotal > 0 ? (areaP / areaTotal) * 100 : 0,
    },
    contagemFacetas: { G: qtdG, M: qtdM, P: qtdP },
  };

  // Bounding box mundial
  const box = new THREE.Box3().setFromObject(objeto3d);
  const dim = new THREE.Vector3();
  const centroMundo = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(dim);
    box.getCenter(centroMundo);
  }

  // Cascas conexas de facetas (por malha) com estatísticas de ângulos — usadas no grupo tipográfico (R6) e em organico-esculpido (R4)
  const resumoAngulosLista = (vals) => {
    const naProib = vals.filter(
      (a) => a >= limites.angulos.coplanarMaxGraus && a <= limites.angulos.visivelMinGraus,
    ).length;
    return {
      arestasEntreFacetas: vals.length,
      medianaGraus: mediana(vals),
      contagemFaixaProibida: naProib,
      porcentagemFaixaProibida: vals.length > 0 ? (naProib / vals.length) * 100 : 0,
    };
  };

  const cascas = [];
  const visCasca = new Uint8Array(facetas.length);
  const cascaDaFaceta = new Int32Array(facetas.length).fill(-1);
  for (let i = 0; i < facetas.length; i++) {
    if (visCasca[i]) continue;
    visCasca[i] = 1;
    const cid = cascas.length;
    const fila = [i];
    const indicesFacetas = [i];
    cascaDaFaceta[i] = cid;
    const mId = facetas[i].malhaId;
    while (fila.length > 0) {
      const atual = fila.shift();
      for (const viz of facetas[atual].vizinhos) {
        if (!visCasca[viz] && facetas[viz].malhaId === mId) {
          visCasca[viz] = 1;
          cascaDaFaceta[viz] = cid;
          indicesFacetas.push(viz);
          fila.push(viz);
        }
      }
    }
    const areaCasca = indicesFacetas.reduce((acc, fi) => acc + facetas[fi].area, 0);
    cascas.push({
      cascaId: cid,
      malhaId: mId,
      nomeMalha: subMalhas[mId]?.nome ?? `malha-${mId}`,
      facetas: indicesFacetas,
      totalFacetas: indicesFacetas.length,
      area: areaCasca,
      fracaoAreaPeca: areaTotal > 0 ? areaCasca / areaTotal : 0,
      _angs: [],
    });
  }

  const angsPorSub = Array.from({ length: subMalhas.length }, () => []);
  const areaPorSub = new Float64Array(subMalhas.length);
  const facetasPorSub = new Int32Array(subMalhas.length);
  for (const f of facetas) {
    if (f.malhaId < subMalhas.length) {
      areaPorSub[f.malhaId] += f.area;
      facetasPorSub[f.malhaId]++;
    }
  }
  for (const ar of arestasEntreFacetas) {
    const cA = cascaDaFaceta[ar.a];
    if (cA !== -1 && cA === cascaDaFaceta[ar.b]) {
      cascas[cA]._angs.push(ar.anguloGraus);
    }
    const mA = facetas[ar.a].malhaId;
    if (mA === facetas[ar.b].malhaId && mA < angsPorSub.length) {
      angsPorSub[mA].push(ar.anguloGraus);
    }
  }
  for (const c of cascas) {
    Object.assign(c, resumoAngulosLista(c._angs));
    delete c._angs;
  }
  const angulosPorSubMalha = subMalhas.map((sub, idx) => ({
    malhaId: sub.malhaId,
    nome: sub.nome,
    totalFacetas: facetasPorSub[idx],
    area: areaPorSub[idx],
    fracaoAreaPeca: areaTotal > 0 ? areaPorSub[idx] / areaTotal : 0,
    ...resumoAngulosLista(angsPorSub[idx]),
  }));

  // Medição automática de chanfros distribuídos por quina externa 70–115° (Regra 3 — fabricados: 0,50–0,80% H)
  const limCh = limites.chanfro ?? {};
  const chAngMin = limCh.anguloMinGraus ?? 30;
  const chAngMax = limCh.anguloMaxGraus ?? 60;
  const chVizMin = limCh.anguloVizinhosMinGraus ?? 70;
  const chVizMax = limCh.anguloVizinhosMaxGraus ?? 115;
  const chAspMin = limCh.minAspectoFaixa ?? 1.5;
  const chMaxCand = limCh.maxInsetCandidatoFracaoH ?? 0.03;
  const chMinH = (limCh.minFracaoH ?? 0.005) - (limCh.toleranciaFracaoH ?? 0.00015);
  const chMaxH = (limCh.maxFracaoH ?? 0.008) + (limCh.toleranciaFracaoH ?? 0.00015);
  const minFracAreaPrim = limCh.minFracaoAreaCascaPrincipal ?? 0.04;

  const insetsCandidatos = [];
  const insetsNaFaixa = [];
  const facetasChanfroNaFaixa = new Set();
  const facetasChanfroFora = new Set();

  for (const f of facetas) {
    if (f.vizinhos.length < 2) continue;
    let ehPonteChanfro = false;
    for (let i = 0; i < f.vizinhos.length && !ehPonteChanfro; i++) {
      const n1 = facetas[f.vizinhos[i]].normal;
      const a1 =
        (Math.acos(Math.max(-1, Math.min(1, f.normal[0] * n1[0] + f.normal[1] * n1[1] + f.normal[2] * n1[2]))) *
          180) /
        Math.PI;
      if (a1 < chAngMin || a1 > chAngMax) continue;
      for (let j = i + 1; j < f.vizinhos.length; j++) {
        const n2 = facetas[f.vizinhos[j]].normal;
        const a2 =
          (Math.acos(Math.max(-1, Math.min(1, f.normal[0] * n2[0] + f.normal[1] * n2[1] + f.normal[2] * n2[2]))) *
            180) /
          Math.PI;
        if (a2 < chAngMin || a2 > chAngMax) continue;
        const a12 =
          (Math.acos(Math.max(-1, Math.min(1, n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2]))) * 180) / Math.PI;
        if (a12 >= chVizMin && a12 <= chVizMax) {
          ehPonteChanfro = true;
          break;
        }
      }
    }
    if (!ehPonteChanfro) continue;
    const minW = f.larguraMin3D ?? 0;
    const maxL = f.comprimentoMax3D ?? 0;
    if (minW <= 1e-8) continue;
    const aspecto = maxL / minW;
    const insetFracH = minW / Math.SQRT2 / alturaH;
    if (aspecto < chAspMin || insetFracH > chMaxCand) continue;
    insetsCandidatos.push(insetFracH);
    if (insetFracH >= chMinH && insetFracH <= chMaxH) {
      insetsNaFaixa.push(insetFracH);
      facetasChanfroNaFaixa.add(f.indice);
    } else {
      facetasChanfroFora.add(f.indice);
    }
  }

  // Distribuição nas cascas principais (>= 4% da área da peça; se nenhuma atingir, usa todas)
  let cascasPrincipais = cascas.filter((c) => c.fracaoAreaPeca >= minFracAreaPrim);
  if (cascasPrincipais.length === 0) cascasPrincipais = cascas;
  const idsCascasPrincipais = new Set(cascasPrincipais.map((c) => c.cascaId));

  let faixasNaFaixaPrincipais = 0;
  let comprimentoChanfroNaFaixa = 0;
  let comprimentoChanfroFora = 0;
  let areaCascasPrincipais = 0;
  let areaCascasPrincipaisComChanfro = 0;

  for (const c of cascasPrincipais) {
    areaCascasPrincipais += c.area;
    let temNaFaixa = false;
    for (const fi of c.facetas) {
      if (facetasChanfroNaFaixa.has(fi)) {
        faixasNaFaixaPrincipais++;
        comprimentoChanfroNaFaixa += facetas[fi].comprimentoMax3D ?? 0;
        temNaFaixa = true;
      } else if (facetasChanfroFora.has(fi)) {
        comprimentoChanfroFora += facetas[fi].comprimentoMax3D ?? 0;
      }
    }
    if (temNaFaixa) {
      areaCascasPrincipaisComChanfro += c.area;
    }
  }

  // Conta quinas externas vivas (arestas convexas de 70–115° sem chanfro) nas cascas principais
  let quinasExternasVivas = 0;
  let comprimentoQuinasVivas = 0;
  const chaveVertQuina = (p) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)},${Math.round(p[2] * 1e4)}`;
  for (const ar of arestasEntreFacetas) {
    if (ar.anguloGraus < chVizMin || ar.anguloGraus > chVizMax) continue;
    const cA = cascaDaFaceta[ar.a];
    if (cA === -1 || cA !== cascaDaFaceta[ar.b] || !idsCascasPrincipais.has(cA)) continue;
    const fA = facetas[ar.a];
    const fB = facetas[ar.b];
    const dx = fB.centro[0] - fA.centro[0];
    const dy = fB.centro[1] - fA.centro[1];
    const dz = fB.centro[2] - fA.centro[2];
    const dA = dx * fA.normal[0] + dy * fA.normal[1] + dz * fA.normal[2];
    const dB = -dx * fB.normal[0] - dy * fB.normal[1] - dz * fB.normal[2];
    if (!(dA < -1e-6 && dB < -1e-6)) continue; // apenas quinas externas (convexas)
    quinasExternasVivas++;
    const mapaA = new Map();
    for (const vp of fA.vertices) mapaA.set(chaveVertQuina(vp), vp);
    const comuns = [];
    for (const vp of fB.vertices) {
      if (mapaA.has(chaveVertQuina(vp))) comuns.push(vp);
    }
    let compAresta = 0;
    for (let i = 0; i < comuns.length; i++) {
      for (let j = i + 1; j < comuns.length; j++) {
        const d = Math.hypot(
          comuns[j][0] - comuns[i][0],
          comuns[j][1] - comuns[i][1],
          comuns[j][2] - comuns[i][2],
        );
        if (d > compAresta) compAresta = d;
      }
    }
    comprimentoQuinasVivas += compAresta;
  }

  const comprimentoTotalQuinas = comprimentoChanfroNaFaixa + comprimentoChanfroFora + comprimentoQuinasVivas;
  const fracaoComprimentoQuinasNaFaixa =
    comprimentoTotalQuinas > 1e-9 ? comprimentoChanfroNaFaixa / comprimentoTotalQuinas : 0;
  const fracaoAreaCascasComChanfro =
    areaCascasPrincipais > 1e-9 ? areaCascasPrincipaisComChanfro / areaCascasPrincipais : 0;

  const chanfros = {
    faixasCandidatas: insetsCandidatos.length,
    faixasNaFaixa: insetsNaFaixa.length,
    faixasNaFaixaPrincipais,
    facetasChanfroCandidatas: [...facetasChanfroNaFaixa, ...facetasChanfroFora],
    cascasPrincipais: cascasPrincipais.length,
    quinasExternasVivas,
    fracaoComprimentoQuinasNaFaixa: Number(fracaoComprimentoQuinasNaFaixa.toFixed(4)),
    fracaoAreaCascasComChanfro: Number(fracaoAreaCascasComChanfro.toFixed(4)),
    minInsetFracaoH: insetsCandidatos.length ? Number(Math.min(...insetsCandidatos).toFixed(5)) : 0,
    maxInsetFracaoH: insetsCandidatos.length ? Number(Math.max(...insetsCandidatos).toFixed(5)) : 0,
    medianaInsetNaFaixaFracaoH: insetsNaFaixa.length ? Number(mediana(insetsNaFaixa).toFixed(5)) : 0,
  };

  return {
    triangulos: totalTriangulos,
    triangulosDegenerados,
    triangulosComGradiente,
    triangulosComNormalSuave,
    malhasSemSombreamentoFacetado,
    fracaoAreaEmissiva: areaTotal > 0 ? Number((areaEmissivaTotal / areaTotal).toFixed(4)) : 0,
    chamadasDesenho,
    arestasBorda,
    arestasBordaPorMalha: Object.fromEntries(arestasBordaPorMalha.entries()),
    arestasNaoManifold,
    arestasWindingInconsistente,
    cascasInvertidas,
    todosMateriaisDoubleSide: totalMalhasProcessadas > 0 && todasMalhasDoubleSide,
    facetasComCorDividida,
    facetas,
    arestasEntreFacetas,
    triangulosMundo: todosTriangulosMundo,
    subMalhas,
    cascas,
    angulos,
    angulosPorSubMalha,
    chanfros,
    tamanhos,
    caixaMundo: {
      min: [box.min.x, box.min.y, box.min.z],
      max: [box.max.x, box.max.y, box.max.z],
      tamanho: [dim.x, dim.y, dim.z],
      centro: [centroMundo.x, centroMundo.y, centroMundo.z],
    },
  };
}
