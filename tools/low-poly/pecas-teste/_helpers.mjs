import * as THREE from 'three';
import { criarPrng } from '../prng.mjs';
import { hexParaOklch, oklchParaHex } from '../cor.mjs';
import { analisarGeometria } from '../geometria.mjs';

/**
 * Paleta de teste (fixture) seguindo Regras 7, 8 e 11:
 * 5 famílias × 3 degraus + 1 acento + 1 luz = 17 cores-base (<= 24).
 * ΔL = 0,09 por degrau, Δmatiz = 12° (claro -> quente, escuro -> frio), L em 0,39..0,84.
 */
function familia3(nome, L, C, h) {
  return {
    nome,
    degraus: [
      oklchParaHex(L + 0.09, C, h - 12),
      oklchParaHex(L, C, h),
      oklchParaHex(L - 0.09, C, h + 12),
    ],
  };
}

export const PALETA_TESTE = {
  familias: [
    familia3('oliva', 0.56, 0.085, 122),
    familia3('pedra', 0.58, 0.032, 96),
    familia3('terra', 0.48, 0.068, 56),
    familia3('madeira', 0.54, 0.072, 68),
    familia3('agua', 0.60, 0.075, 214),
  ],
  acento: oklchParaHex(0.82, 0.135, 88),
  luz: '#fff4dc',
};

/**
 * Constrói geometria indexada (fechada e manifold) de uma pedra facetada de 38 triângulos (30 facetas):
 * - base plana de apoio em y=0 (5 tris coplanares = 1 faceta G)
 * - topo inclinado achatado manualmente (5 tris coplanares = 1 faceta G)
 * - 2 cintas em antiprisma de 7 lados (28 facetas G/M/P) garantindo 0% em 3°–12° e mediana ~37–41°
 */
export function criarGeometriaPedraIndexada(semente) {
  const rnd = criarPrng(semente);
  const lados = 7;
  const pos = [];

  // Seção convexa assimétrica (7 lados sem reentrâncias => 0% em 0°–12° em todas as sementes)
  const pesosAng = [1.18, 0.88, 1.15, 0.85, 1.12, 0.90, 0.92];
  const somaPesos = pesosAng.reduce((a, b) => a + b, 0);
  const angs = [];
  let acum = 0;
  for (let i = 0; i < lados; i++) {
    angs.push((acum / somaPesos) * Math.PI * 2 + (rnd() - 0.5) * 0.02);
    acum += pesosAng[i];
  }

  function raioElipse(theta, rx, rz) {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return (rx * rz) / Math.hypot(rz * c, rx * s);
  }

  // Anel 0: base plana y = 0 (decisão manual: lado "deitado")
  for (let i = 0; i < lados; i++) {
    const r = raioElipse(angs[i], 0.190, 0.168) * (0.985 + rnd() * 0.03);
    pos.push(r * Math.cos(angs[i]), 0, r * Math.sin(angs[i]));
  }
  // Anel 1: cintura convexa em antiprisma (meio passo angular entre vizinhos)
  for (let i = 0; i < lados; i++) {
    const prox = (i + 1) % lados;
    const a0 = angs[i];
    const a1 = prox === 0 ? angs[0] + Math.PI * 2 : angs[prox];
    const aMeio = (a0 + a1) * 0.5;
    const r = raioElipse(aMeio, 0.222, 0.196) * (0.985 + rnd() * 0.03);
    const y = 0.095 + 0.008 * Math.cos(aMeio) + (rnd() - 0.5) * 0.004;
    pos.push(r * Math.cos(aMeio), y, r * Math.sin(aMeio));
  }
  // Anel 2: topo plano inclinado (todos no mesmo plano y = 0.218 + 0.10 * x)
  for (let i = 0; i < lados; i++) {
    const r = raioElipse(angs[i], 0.122, 0.106) * (0.985 + rnd() * 0.03);
    const x = r * Math.cos(angs[i]);
    const z = r * Math.sin(angs[i]);
    const y = 0.218 + 0.10 * x;
    pos.push(x, y, z);
  }

  const idx = [];
  // Tampa inferior (normal -Y)
  for (let i = 1; i < lados - 1; i++) {
    idx.push(0, i, i + 1);
  }
  // Cinta 0 (base -> cintura em antiprisma)
  for (let i = 0; i < lados; i++) {
    const prox = (i + 1) % lados;
    const b0 = i;
    const b1 = prox;
    const m0 = lados + i;
    const mAnt = lados + ((i - 1 + lados) % lados);
    idx.push(b0, m0, b1);
    idx.push(b0, mAnt, m0);
  }
  // Cinta 1 (cintura -> topo em antiprisma)
  for (let i = 0; i < lados; i++) {
    const prox = (i + 1) % lados;
    const m0 = lados + i;
    const m1 = lados + prox;
    const t1 = 2 * lados + prox;
    const t0 = 2 * lados + i;
    idx.push(m0, t0, t1);
    idx.push(m0, t1, m1);
  }
  // Tampa superior (normal +Y inclinado)
  const topoBase = 2 * lados;
  for (let i = 1; i < lados - 1; i++) {
    idx.push(topoBase, topoBase + i + 1, topoBase + i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo;
}

/**
 * Aplica variação de cor por grupos conexos de 2 a 4 facetas (Regra 9),
 * usando PRNG local e respeitando ΔL ±0,02..0,035, Δmatiz ±4..8° e Δcroma ±0,01.
 */
export function aplicarCorPorGrupos(geoNonIndexed, corBaseHex, semente) {
  const rnd = criarPrng(`${semente}/cor-grupos`);
  const baseLch = hexParaOklch(corBaseHex);

  const meshTmp = new THREE.Mesh(geoNonIndexed, new THREE.MeshStandardMaterial({ flatShading: true }));
  const geomInfo = analisarGeometria(meshTmp, { alturaH: 1.0 });
  const facetas = geomInfo.facetas;

  const grupoDe = new Int32Array(facetas.length).fill(-1);
  const membrosGrupo = [];

  for (let i = 0; i < facetas.length; i++) {
    if (grupoDe[i] !== -1) continue;
    const alvoTam = 2 + Math.floor(rnd() * 3); // 2, 3 ou 4 facetas
    const gid = membrosGrupo.length;
    const membros = [i];
    grupoDe[i] = gid;
    const fila = [i];

    while (fila.length > 0 && membros.length < alvoTam) {
      const atual = fila.shift();
      for (const viz of facetas[atual].vizinhos) {
        if (grupoDe[viz] === -1 && membros.length < alvoTam) {
          grupoDe[viz] = gid;
          membros.push(viz);
          fila.push(viz);
        }
      }
    }

    if (membros.length === 1 && facetas[i].vizinhos.length > 0) {
      // Evita ilha unitária fundindo no menor grupo vizinho
      let melhorVizGrupo = -1;
      let menorTam = Infinity;
      for (const viz of facetas[i].vizinhos) {
        const gViz = grupoDe[viz];
        if (gViz !== -1 && membrosGrupo[gViz].length < menorTam) {
          menorTam = membrosGrupo[gViz].length;
          melhorVizGrupo = gViz;
        }
      }
      if (melhorVizGrupo !== -1) {
        grupoDe[i] = melhorVizGrupo;
        membrosGrupo[melhorVizGrupo].push(i);
        continue;
      }
    }
    membrosGrupo.push(membros);
  }

  // Ciclo de 5 deslocamentos bem distintos (ΔL ±0,022..0,029 e ΔH ±4,2..5,4°)
  // para impedir fusão acidental de grupos vizinhos em ilhas > 4 faces
  const deslocamentos = [
    { dL: +0.028, dH: -5.0, dC: +0.003 },
    { dL: -0.028, dH: +5.0, dC: -0.003 },
    { dL: +0.021, dH: +4.8, dC: -0.002 },
    { dL: -0.021, dH: -4.8, dC: +0.002 },
    { dL: +0.000, dH: +0.0, dC: +0.000 },
  ];
  const paletaGrupo = membrosGrupo.map((_, idx) => {
    const off = deslocamentos[idx % deslocamentos.length];
    const hex = oklchParaHex(
      Math.max(0.30, Math.min(0.92, baseLch.L + off.dL)),
      Math.max(0.015, baseLch.C + off.dC),
      (baseLch.h + off.dH + 360) % 360,
    );
    return new THREE.Color(hex);
  });

  const posCount = geoNonIndexed.attributes.position.count;
  const cores = new Float32Array(posCount * 3);

  for (let f = 0; f < facetas.length; f++) {
    const cor = paletaGrupo[grupoDe[f]];
    for (const triIdx of facetas[f].triangulos) {
      for (let k = 0; k < 3; k++) {
        const off = (triIdx * 3 + k) * 3;
        cores[off] = cor.r;
        cores[off + 1] = cor.g;
        cores[off + 2] = cor.b;
      }
    }
  }

  geoNonIndexed.setAttribute('color', new THREE.BufferAttribute(cores, 3));
  return geoNonIndexed;
}

/**
 * Prisma retangular fechado e manifold com 1 chanfro fino (44 triângulos, 26 facetas).
 */
export function criarGeometriaCaixaChanfrada(lx, ly, lz, chanfro) {
  const hx = lx / 2;
  const hy = ly / 2;
  const hz = lz / 2;
  const c = chanfro;

  const verts = [];
  const mapaVert = new Map();
  function v(eixo, sx, sy, sz) {
    const chave = `${eixo}:${sx}:${sy}:${sz}`;
    if (mapaVert.has(chave)) return mapaVert.get(chave);
    const idx = verts.length / 3;
    const x = eixo === 'x' ? sx * hx : sx * (hx - c);
    const y = eixo === 'y' ? sy * hy : sy * (hy - c);
    const z = eixo === 'z' ? sz * hz : sz * (hz - c);
    verts.push(x, y, z);
    mapaVert.set(chave, idx);
    return idx;
  }

  const indices = [];
  const aV = new THREE.Vector3();
  const bV = new THREE.Vector3();
  const cV = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const nCalc = new THREE.Vector3();
  const nEsp = new THREE.Vector3();

  function addTri(i0, i1, i2, nx, ny, nz) {
    aV.set(verts[i0 * 3], verts[i0 * 3 + 1], verts[i0 * 3 + 2]);
    bV.set(verts[i1 * 3], verts[i1 * 3 + 1], verts[i1 * 3 + 2]);
    cV.set(verts[i2 * 3], verts[i2 * 3 + 1], verts[i2 * 3 + 2]);
    e1.subVectors(bV, aV);
    e2.subVectors(cV, aV);
    nCalc.crossVectors(e1, e2);
    nEsp.set(nx, ny, nz);
    if (nCalc.dot(nEsp) >= 0) {
      indices.push(i0, i1, i2);
    } else {
      indices.push(i0, i2, i1);
    }
  }

  function addQuad(i0, i1, i2, i3, nx, ny, nz) {
    addTri(i0, i1, i2, nx, ny, nz);
    addTri(i0, i2, i3, nx, ny, nz);
  }

  // 6 faces principais
  for (const sx of [-1, 1]) {
    addQuad(v('x', sx, -1, -1), v('x', sx, 1, -1), v('x', sx, 1, 1), v('x', sx, -1, 1), sx, 0, 0);
  }
  for (const sy of [-1, 1]) {
    addQuad(v('y', -1, sy, -1), v('y', 1, sy, -1), v('y', 1, sy, 1), v('y', -1, sy, 1), 0, sy, 0);
  }
  for (const sz of [-1, 1]) {
    addQuad(v('z', -1, -1, sz), v('z', 1, -1, sz), v('z', 1, 1, sz), v('z', -1, 1, sz), 0, 0, sz);
  }

  // 12 chanfros de aresta (45°)
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      addQuad(v('x', sx, sy, -1), v('y', sx, sy, -1), v('y', sx, sy, 1), v('x', sx, sy, 1), sx, sy, 0);
    }
    for (const sz of [-1, 1]) {
      addQuad(v('x', sx, -1, sz), v('z', sx, -1, sz), v('z', sx, 1, sz), v('x', sx, 1, sz), sx, 0, sz);
    }
  }
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addQuad(v('y', -1, sy, sz), v('z', -1, sy, sz), v('z', 1, sy, sz), v('y', 1, sy, sz), 0, sy, sz);
    }
  }

  // 8 cantos triangulares
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addTri(v('x', sx, sy, sz), v('y', sx, sy, sz), v('z', sx, sy, sz), sx, sy, sz);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  return geo.toNonIndexed();
}
