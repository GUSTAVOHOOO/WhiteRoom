import * as THREE from 'three';

/**
 * Paleta oficial TraceFarm (6 famílias × 3 degraus + acento + luz = 20 cores-base).
 * Espelha src/scripts/quarto/vitrines/mini-mundos/tracefarm/paleta.ts para uso nas peças plausíveis da Fase 4.
 */
export const PALETA_FASE4 = {
  escopo: 'mini-mundo',
  familias: [
    { nome: 'folhagem-oliva', degraus: ['#bcbe63', '#8fa255', '#658649'] },
    { nome: 'passaporte-mata', degraus: ['#466f49', '#27553b', '#0b3c2d'] },
    { nome: 'mel-madeira', degraus: ['#eecb4e', '#dca833', '#c1842b'] },
    { nome: 'terra-corte', degraus: ['#c39965', '#ab7649', '#8d5639'] },
    { nome: 'pedra-abrigo', degraus: ['#d8d0c1', '#b5b1a3', '#939386'] },
    { nome: 'agua-nascente', degraus: ['#9bc6d1', '#7aaabd', '#5d89a5'] },
  ],
  acento: '#FFE100',
  luz: '#FFF4D2',
};

/**
 * Cria um prisma retangular fechado, manifold, com 1 chanfro em todas as 12 arestas (44 tris).
 * Nunca pinça o chanfro abaixo do valor pedido: se alguma dimensão for fina demais para manter
 * face plana ≥ 0,50% H sem pinçar, lança erro explícito.
 * Opcionalmente inclina o topo em Y proporcional a X (`inclinacaoTopoX`) ou Z (`inclinacaoTopoZ`).
 */
export function criarPrismaChanfrado(lx, ly, lz, chanfro, opcoes = {}) {
  const hx = lx / 2;
  const hy = ly / 2;
  const hz = lz / 2;
  const minMeiaFacePlana = opcoes.minMeiaFacePlana ?? 0.0025; // face plana >= 0,50% H
  const maxSeguro = Math.min(hx, hy, hz) - minMeiaFacePlana;
  if (chanfro > maxSeguro + 1e-9) {
    throw new Error(
      `criarPrismaChanfrado: chanfro ${chanfro} seria pinçado (máximo sem pinçar=${Math.max(0, maxSeguro).toFixed(5)}) pela dimensão fina (${lx}×${ly}×${lz})`,
    );
  }
  const c = chanfro;
  const incX = opcoes.inclinacaoTopoX ?? 0;
  const incZ = opcoes.inclinacaoTopoZ ?? 0;

  const verts = [];
  const mapaVert = new Map();
  function v(eixo, sx, sy, sz) {
    const chave = `${eixo}:${sx}:${sy}:${sz}`;
    if (mapaVert.has(chave)) return mapaVert.get(chave);
    const idx = verts.length / 3;
    const x = eixo === 'x' ? sx * hx : sx * (hx - c);
    let y = eixo === 'y' ? sy * hy : sy * (hy - c);
    const z = eixo === 'z' ? sz * hz : sz * (hz - c);
    if (sy > 0) {
      y += incX * x + incZ * z;
    }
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

  for (const sx of [-1, 1]) {
    addQuad(v('x', sx, -1, -1), v('x', sx, 1, -1), v('x', sx, 1, 1), v('x', sx, -1, 1), sx, 0, 0);
  }
  for (const sy of [-1, 1]) {
    addQuad(v('y', -1, sy, -1), v('y', 1, sy, -1), v('y', 1, sy, 1), v('y', -1, sy, 1), 0, sy, 0);
  }
  for (const sz of [-1, 1]) {
    addQuad(v('z', -1, -1, sz), v('z', 1, -1, sz), v('z', 1, 1, sz), v('z', -1, 1, sz), 0, 0, sz);
  }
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
  const out = geo.toNonIndexed();
  out.computeVertexNormals();
  return out;
}

/**
 * Cria um tambor poligonal (eixo Y) fechado e manifold com chanfros de 45° nas bordas superior e inferior.
 * Com `lados` em 8..12, os ângulos laterais são 30°–45° (0% na faixa proibida 3°–12°).
 * Nunca pinça o chanfro abaixo do valor pedido.
 */
export function criarTamborChanfrado(raio, altura, lados, chanfro) {
  const hy = altura / 2;
  const maxSeguro = Math.min(raio * 0.40, hy - 0.0025);
  if (chanfro > maxSeguro + 1e-9) {
    throw new Error(
      `criarTamborChanfrado: chanfro ${chanfro} seria pinçado (máximo sem pinçar=${Math.max(0, maxSeguro).toFixed(5)}) por raio=${raio}, altura=${altura}`,
    );
  }
  const c = chanfro;
  const rIn = raio - c;
  const aneis = [
    { r: rIn, y: -hy },
    { r: raio, y: -hy + c },
    { r: raio, y: hy - c },
    { r: rIn, y: hy },
  ];

  const verts = [];
  for (const anel of aneis) {
    for (let i = 0; i < lados; i++) {
      const a = (i / lados) * Math.PI * 2 + Math.PI / lados;
      verts.push(Math.cos(a) * anel.r, anel.y, Math.sin(a) * anel.r);
    }
  }

  const indices = [];
  for (let i = 1; i < lados - 1; i++) {
    indices.push(0, i, i + 1);
  }
  for (let r = 0; r < 3; r++) {
    const b0 = r * lados;
    const b1 = (r + 1) * lados;
    for (let i = 0; i < lados; i++) {
      const prox = (i + 1) % lados;
      indices.push(b0 + i, b1 + i, b1 + prox);
      indices.push(b0 + i, b1 + prox, b0 + prox);
    }
  }
  const topBase = 3 * lados;
  for (let i = 1; i < lados - 1; i++) {
    indices.push(topBase, topBase + i + 1, topBase + i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  const out = geo.toNonIndexed();
  out.computeVertexNormals();
  return out;
}

/**
 * Cria cobertura cônica poligonal fechada com beiral saliente e chanfro de 45° na borda inferior do beiral.
 * Base em y = 0 e topo em y = alturaBeiral + alturaCone.
 */
export function criarConeComBeiralChanfrado(raioBase, raioTopo, alturaCone, alturaBeiral, lados, chanfro) {
  const maxSeguro = Math.min(raioBase * 0.35, alturaBeiral - 0.005);
  if (chanfro > maxSeguro + 1e-9) {
    throw new Error(
      `criarConeComBeiralChanfrado: chanfro ${chanfro} seria pinçado (máximo=${Math.max(0, maxSeguro).toFixed(5)})`,
    );
  }
  const c = chanfro;
  const aneis = [
    { r: raioBase - c, y: 0 },
    { r: raioBase, y: c },
    { r: raioBase, y: alturaBeiral },
    { r: raioTopo, y: alturaBeiral + alturaCone },
  ];

  const verts = [];
  for (const anel of aneis) {
    for (let i = 0; i < lados; i++) {
      const a = (i / lados) * Math.PI * 2 + Math.PI / lados;
      verts.push(Math.cos(a) * anel.r, anel.y, Math.sin(a) * anel.r);
    }
  }

  const indices = [];
  // Tampa inferior (normal -Y)
  for (let i = 1; i < lados - 1; i++) {
    indices.push(0, i, i + 1);
  }
  // 3 cintas: chanfro inferior do beiral, testeira vertical do beiral, água cônica
  for (let r = 0; r < 3; r++) {
    const b0 = r * lados;
    const b1 = (r + 1) * lados;
    for (let i = 0; i < lados; i++) {
      const prox = (i + 1) % lados;
      indices.push(b0 + i, b1 + i, b1 + prox);
      indices.push(b0 + i, b1 + prox, b0 + prox);
    }
  }
  // Tampa superior (normal +Y)
  const topBase = 3 * lados;
  for (let i = 1; i < lados - 1; i++) {
    indices.push(topBase, topBase + i + 1, topBase + i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  const out = geo.toNonIndexed();
  out.computeVertexNormals();
  return out;
}

/**
 * Cria um tronco de cone poligonal fechado e manifold (eixo Y) com base em -altura/2 e topo em +altura/2.
 */
export function criarTroncoCone(raioBase, raioTopo, altura, lados) {
  const hy = altura / 2;
  const verts = [];
  for (let i = 0; i < lados; i++) {
    const a = (i / lados) * Math.PI * 2 + Math.PI / lados;
    verts.push(Math.cos(a) * raioBase, -hy, Math.sin(a) * raioBase);
  }
  for (let i = 0; i < lados; i++) {
    const a = (i / lados) * Math.PI * 2 + Math.PI / lados;
    verts.push(Math.cos(a) * raioTopo, hy, Math.sin(a) * raioTopo);
  }
  const indices = [];
  for (let i = 1; i < lados - 1; i++) {
    indices.push(0, i, i + 1);
  }
  for (let i = 0; i < lados; i++) {
    const prox = (i + 1) % lados;
    indices.push(i, lados + i, lados + prox);
    indices.push(i, lados + prox, prox);
  }
  for (let i = 1; i < lados - 1; i++) {
    indices.push(lados, lados + i + 1, lados + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  const out = geo.toNonIndexed();
  out.computeVertexNormals();
  return out;
}

/**
 * Extruda um polígono 2D simples (CCW) em uma casca fechada e manifold de espessura `relevo` em +Z,
 * sem barras coplanares se cruzando.
 */
export function criarPoligonoExtrudado(pontosXY, relevo, zInicio) {
  const shape = new THREE.Shape();
  shape.moveTo(pontosXY[0][0], pontosXY[0][1]);
  for (let i = 1; i < pontosXY.length; i++) {
    shape.lineTo(pontosXY[i][0], pontosXY[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: relevo,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });
  geo.deleteAttribute('uv');
  const out = geo.index ? geo.toNonIndexed() : geo;
  out.translate(0, 0, zInicio);
  out.computeVertexNormals();
  return out;
}

/**
 * Prisma retangular seco, fechado e manifold (12 tris, 0 chanfro — estilo papel dobrado nas peças secundárias).
 */
export function criarCaixaSeca(lx, ly, lz, opcoes = {}) {
  const hx = lx / 2;
  const hy = ly / 2;
  const hz = lz / 2;
  const incX = opcoes.inclinacaoTopoX ?? 0;
  const incZ = opcoes.inclinacaoTopoZ ?? 0;

  const verts = [
    [-hx, -hy, hz],
    [hx, -hy, hz],
    [hx, -hy, -hz],
    [-hx, -hy, -hz],
    [-hx, hy + incX * -hx + incZ * hz, hz],
    [hx, hy + incX * hx + incZ * hz, hz],
    [hx, hy + incX * hx + incZ * -hz, -hz],
    [-hx, hy + incX * -hx + incZ * -hz, -hz],
  ];
  const quads = [
    { idx: [0, 3, 2, 1], n: [0, -1, 0] },
    { idx: [4, 5, 6, 7], n: [-incX, 1, -incZ] },
    { idx: [0, 1, 5, 4], n: [0, 0, 1] },
    { idx: [1, 2, 6, 5], n: [1, 0, 0] },
    { idx: [2, 3, 7, 6], n: [0, 0, -1] },
    { idx: [3, 0, 4, 7], n: [-1, 0, 0] },
  ];
  return montarQuadsOrientados(verts, quads);
}

function montarQuadsOrientados(verts, quads) {
  const posFlat = [];
  for (const v of verts) posFlat.push(v[0], v[1], v[2]);
  const indices = [];
  const aV = new THREE.Vector3();
  const bV = new THREE.Vector3();
  const cV = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const nCalc = new THREE.Vector3();
  const nEsp = new THREE.Vector3();
  const addTri = (i0, i1, i2, n) => {
    aV.set(verts[i0][0], verts[i0][1], verts[i0][2]);
    bV.set(verts[i1][0], verts[i1][1], verts[i1][2]);
    cV.set(verts[i2][0], verts[i2][1], verts[i2][2]);
    e1.subVectors(bV, aV);
    e2.subVectors(cV, aV);
    nCalc.crossVectors(e1, e2);
    nEsp.set(n[0], n[1], n[2]);
    if (nCalc.dot(nEsp) >= 0) indices.push(i0, i1, i2);
    else indices.push(i0, i2, i1);
  };
  for (const q of quads) {
    const [i0, i1, i2, i3] = q.idx;
    addTri(i0, i1, i2, q.n);
    addTri(i0, i2, i3, q.n);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posFlat, 3));
  geo.setIndex(indices);
  const out = geo.toNonIndexed();
  out.computeVertexNormals();
  return out;
}

/**
 * Prisma fechado com base plana a prumo, quinas verticais vivas (90°) e chanfro seletivo de 45°
 * apenas no perímetro superior que pega a luz (20 tris — mesma receita da Casa do Mel e Colmeia).
 */
export function criarPrismaChanfroTopo(lx, ly, lz, chanfro, opcoes = {}) {
  const hx = lx / 2;
  const hy = ly / 2;
  const hz = lz / 2;
  const minMeiaFace = opcoes.minMeiaFacePlana ?? 0.0025;
  const maxSeguro = Math.min(hx - minMeiaFace, hz - minMeiaFace, ly - 0.005);
  if (chanfro > maxSeguro + 1e-9) {
    throw new Error(
      `criarPrismaChanfroTopo: chanfro ${chanfro} seria pinçado (máximo=${Math.max(0, maxSeguro).toFixed(5)}) em (${lx}×${ly}×${lz})`,
    );
  }
  const c = chanfro;
  const incX = opcoes.inclinacaoTopoX ?? 0;
  const incZ = opcoes.inclinacaoTopoZ ?? 0;
  const tx = hx - c;
  const tz = hz - c;
  const yM = hy - c;
  const yInc = (y, x, z) => y + incX * x + incZ * z;

  const verts = [
    [-hx, -hy, hz],
    [hx, -hy, hz],
    [hx, -hy, -hz],
    [-hx, -hy, -hz],
    [-hx, yInc(yM, -hx, hz), hz],
    [hx, yInc(yM, hx, hz), hz],
    [hx, yInc(yM, hx, -hz), -hz],
    [-hx, yInc(yM, -hx, -hz), -hz],
    [-tx, yInc(hy, -tx, tz), tz],
    [tx, yInc(hy, tx, tz), tz],
    [tx, yInc(hy, tx, -tz), -tz],
    [-tx, yInc(hy, -tx, -tz), -tz],
  ];

  return montarQuadsOrientados(verts, [
    { idx: [0, 3, 2, 1], n: [0, -1, 0] },
    { idx: [8, 9, 10, 11], n: [-incX, 1, -incZ] },
    { idx: [0, 1, 5, 4], n: [0, 0, 1] },
    { idx: [1, 2, 6, 5], n: [1, 0, 0] },
    { idx: [2, 3, 7, 6], n: [0, 0, -1] },
    { idx: [3, 0, 4, 7], n: [-1, 0, 0] },
    { idx: [4, 5, 9, 8], n: [0, 1, 1] },
    { idx: [5, 6, 10, 9], n: [1, 1, 0] },
    { idx: [6, 7, 11, 10], n: [0, 1, -1] },
    { idx: [7, 4, 8, 11], n: [-1, 1, 0] },
  ]);
}

/**
 * Prisma fechado com verso plano (em -Z) e chanfro seletivo de 45° apenas no perímetro frontal (+Z) (20 tris).
 */
export function criarPrismaChanfroFrente(lx, ly, lz, chanfro, opcoes = {}) {
  const hx = lx / 2;
  const hy = ly / 2;
  const hz = lz / 2;
  const minMeiaFace = opcoes.minMeiaFacePlana ?? 0.0025;
  const maxSeguro = Math.min(hx - minMeiaFace, hy - minMeiaFace, lz - 0.005);
  if (chanfro > maxSeguro + 1e-9) {
    throw new Error(
      `criarPrismaChanfroFrente: chanfro ${chanfro} seria pinçado (máximo=${Math.max(0, maxSeguro).toFixed(5)}) em (${lx}×${ly}×${lz})`,
    );
  }
  const c = chanfro;
  const tx = hx - c;
  const ty = hy - c;
  const zM = hz - c;

  const verts = [
    [-hx, -hy, -hz],
    [hx, -hy, -hz],
    [hx, hy, -hz],
    [-hx, hy, -hz],
    [-hx, -hy, zM],
    [hx, -hy, zM],
    [hx, hy, zM],
    [-hx, hy, zM],
    [-tx, -ty, hz],
    [tx, -ty, hz],
    [tx, ty, hz],
    [-tx, ty, hz],
  ];

  return montarQuadsOrientados(verts, [
    { idx: [0, 3, 2, 1], n: [0, 0, -1] },
    { idx: [8, 9, 10, 11], n: [0, 0, 1] },
    { idx: [0, 1, 5, 4], n: [0, -1, 0] },
    { idx: [1, 2, 6, 5], n: [1, 0, 0] },
    { idx: [2, 3, 7, 6], n: [0, 1, 0] },
    { idx: [3, 0, 4, 7], n: [-1, 0, 0] },
    { idx: [4, 5, 9, 8], n: [0, -1, 1] },
    { idx: [5, 6, 10, 9], n: [1, 0, 1] },
    { idx: [6, 7, 11, 10], n: [0, 1, 1] },
    { idx: [7, 4, 8, 11], n: [-1, 0, 1] },
  ]);
}

/**
 * Tambor poligonal seco (eixo Y) fechado e manifold sem chanfros.
 */
export function criarTamborSeco(raio, altura, lados) {
  return criarTroncoCone(raio, raio, altura, lados);
}

/**
 * Tambor poligonal (eixo Y) com base plana viva e chanfro seletivo de 45° apenas na borda superior.
 */
export function criarTamborChanfroTopo(raio, altura, lados, chanfro) {
  const hy = altura / 2;
  const maxSeguro = Math.min(raio * 0.40, altura - 0.005);
  if (chanfro > maxSeguro + 1e-9) {
    throw new Error(
      `criarTamborChanfroTopo: chanfro ${chanfro} seria pinçado (máximo=${Math.max(0, maxSeguro).toFixed(5)}) por raio=${raio}, altura=${altura}`,
    );
  }
  const c = chanfro;
  const aneis = [
    { r: raio, y: -hy },
    { r: raio, y: hy - c },
    { r: raio - c, y: hy },
  ];
  const verts = [];
  for (const anel of aneis) {
    for (let i = 0; i < lados; i++) {
      const a = (i / lados) * Math.PI * 2 + Math.PI / lados;
      verts.push(Math.cos(a) * anel.r, anel.y, Math.sin(a) * anel.r);
    }
  }
  const indices = [];
  for (let i = 1; i < lados - 1; i++) indices.push(0, i, i + 1);
  for (let r = 0; r < 2; r++) {
    const b0 = r * lados;
    const b1 = (r + 1) * lados;
    for (let i = 0; i < lados; i++) {
      const prox = (i + 1) % lados;
      indices.push(b0 + i, b1 + i, b1 + prox);
      indices.push(b0 + i, b1 + prox, b0 + prox);
    }
  }
  const topBase = 2 * lados;
  for (let i = 1; i < lados - 1; i++) indices.push(topBase, topBase + i + 1, topBase + i);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  const out = geo.toNonIndexed();
  out.computeVertexNormals();
  return out;
}

/**
 * Escora diagonal fechada (12 tris) com corte horizontal na base (assenta plana no calço)
 * e corte vertical no topo (encosta plana no mourão), sem interpenetração nem folga.
 */
export function criarEscoraCortada(xBaseInt, xBaseExt, yBase, xPoste, yTopoInf, yTopoSup, espZ) {
  const hz = espZ / 2;
  const dirX = xPoste >= xBaseInt ? 1 : -1;
  // 4 cantos 2D no plano XY em ordem consistente
  const p = [
    [xBaseInt, yBase],
    [xBaseExt, yBase],
    [xPoste, yTopoInf],
    [xPoste, yTopoSup],
  ];
  const verts = [
    [p[0][0], p[0][1], hz],
    [p[1][0], p[1][1], hz],
    [p[2][0], p[2][1], hz],
    [p[3][0], p[3][1], hz],
    [p[0][0], p[0][1], -hz],
    [p[1][0], p[1][1], -hz],
    [p[2][0], p[2][1], -hz],
    [p[3][0], p[3][1], -hz],
  ];
  const dxInf = p[2][0] - p[1][0];
  const dyInf = p[2][1] - p[1][1];
  const dxSup = p[3][0] - p[0][0];
  const dySup = p[3][1] - p[0][1];
  // Normais externas no plano XY
  const nInf = [dirX > 0 ? dyInf : -dyInf, dirX > 0 ? -dxInf : dxInf, 0];
  const nSup = [dirX > 0 ? -dySup : dySup, dirX > 0 ? dxSup : -dxSup, 0];
  return montarQuadsOrientados(verts, [
    { idx: [0, 1, 2, 3], n: [0, 0, 1] },
    { idx: [4, 7, 6, 5], n: [0, 0, -1] },
    { idx: [0, 4, 5, 1], n: [0, -1, 0] },
    { idx: [1, 5, 6, 2], n: nInf },
    { idx: [2, 6, 7, 3], n: [dirX, 0, 0] },
    { idx: [3, 7, 4, 0], n: nSup },
  ]);
}

/**
 * Reúne geometrias não-indexadas aplicando 1 cor sólida por parte em `vertexColors`.
 */
export function juntarPartesColoridas(partes) {
  let totalVerts = 0;
  for (const p of partes) {
    totalVerts += p.geo.attributes.position.count;
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const col = new Float32Array(totalVerts * 3);
  const cor = new THREE.Color();

  let off = 0;
  for (const p of partes) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const pa = g.attributes.position.array;
    const na = g.attributes.normal.array;
    pos.set(pa, off);
    norm.set(na, off);
    cor.set(p.cor);
    const nVerts = pa.length / 3;
    for (let i = 0; i < nVerts; i++) {
      col[off + i * 3] = cor.r;
      col[off + i * 3 + 1] = cor.g;
      col[off + i * 3 + 2] = cor.b;
    }
    off += pa.length;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
