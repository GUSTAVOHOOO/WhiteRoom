import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  soldarVertices,
  analisarGeometria,
} from '../geometria.mjs';

function perto(atual, esperado, tol = 0.05, msg = '') {
  assert.ok(
    Math.abs(atual - esperado) <= tol,
    `${msg} esperado ${esperado} ± ${tol}, obtido ${atual}`,
  );
}

test('soldagem por posição une vértices dentro da tolerância mesmo cruzando fronteira de grade', () => {
  // Dois pontos separados por 5e-5 cruzando x=0.0000 (devem soldar com tol=1e-4)
  // Terceiro ponto separado por 5e-4 (não deve soldar)
  const pontos = [
    [-0.00002, 0, 0],
    [0.00003, 0, 0],
    [0.0005, 0, 0],
    [1.0, 0, 0],
    [1.0 + 5e-5, 0, 0],
  ];
  const { indicesSoldados, totalUnicos } = soldarVertices(pontos, 1e-4);
  assert.equal(indicesSoldados[0], indicesSoldados[1], 'pontos cruzando x=0 devem soldar');
  assert.notEqual(indicesSoldados[0], indicesSoldados[2], 'ponto a 5e-4 não deve soldar');
  assert.equal(indicesSoldados[3], indicesSoldados[4], 'pontos próximos devem soldar');
  assert.equal(totalUnicos, 3);
});

test('cubo não indexado: 6 facetas coplanares, 12 arestas a 90°, 0 bordas, 0 faixa 3–12°', () => {
  const geo = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ flatShading: true }));
  const r = analisarGeometria(mesh, { alturaH: 1.0 });

  assert.equal(r.triangulos, 12);
  assert.equal(r.triangulosDegenerados, 0);
  assert.equal(r.chamadasDesenho, 1);
  assert.equal(r.arestasBorda, 0);
  assert.equal(r.arestasNaoManifold, 0);
  assert.equal(r.facetas.length, 6, 'faces coplanares do cubo contam como 6 facetas');
  assert.equal(r.angulos.arestasEntreFacetas, 12);
  perto(r.angulos.medianaGraus, 90.0, 0.05, 'mediana cubo');
  assert.equal(r.angulos.porcentagemFaixaProibida, 0);
});

test('icosaedro detail 0: 20 triângulos, 20 facetas, ângulos = 41,81°', () => {
  const geo = new THREE.IcosahedronGeometry(0.5, 0); // já é não indexado no Three.js
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ flatShading: true }));
  const r = analisarGeometria(mesh, { alturaH: 1.0 });

  assert.equal(r.triangulos, 20);
  assert.equal(r.arestasBorda, 0);
  assert.equal(r.arestasNaoManifold, 0);
  assert.equal(r.facetas.length, 20);
  perto(r.angulos.medianaGraus, 41.81, 0.1, 'mediana ico0');
  perto(r.angulos.minGraus, 41.81, 0.1);
  perto(r.angulos.maxGraus, 41.81, 0.1);
  assert.equal(r.angulos.porcentagemFaixaProibida, 0);
});

test('icosaedro detail 1: 80 triângulos, ângulos entre 18° e 22,5°', () => {
  const geo = new THREE.IcosahedronGeometry(0.5, 1);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ flatShading: true }));
  const r = analisarGeometria(mesh, { alturaH: 1.0 });

  assert.equal(r.triangulos, 80);
  assert.equal(r.arestasBorda, 0);
  assert.equal(r.facetas.length, 80);
  assert.ok(r.angulos.minGraus >= 17.5 && r.angulos.minGraus <= 19.0, `min=${r.angulos.minGraus}`);
  assert.ok(r.angulos.maxGraus >= 22.0 && r.angulos.maxGraus <= 23.0, `max=${r.angulos.maxGraus}`);
  assert.equal(r.angulos.porcentagemFaixaProibida, 0);
});

test('icosaedro detail 3: reprova na faixa proibida 3°–12° (~10,4°)', () => {
  const geo = new THREE.IcosahedronGeometry(0.5, 3);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ flatShading: true }));
  const r = analisarGeometria(mesh, { alturaH: 1.0 });

  assert.equal(r.triangulos, 320);
  assert.ok(r.angulos.porcentagemFaixaProibida > 90, `pct=${r.angulos.porcentagemFaixaProibida}`);
  perto(r.angulos.medianaGraus, 10.4, 1.0);
});

test('triângulo degenerado e fenda aberta são detectados', () => {
  const geo = new THREE.BufferGeometry();
  // 1 triângulo válido + 1 degenerado (colinear)
  const pos = new Float32Array([
    0, 0, 0,  1, 0, 0,  0, 1, 0,
    0, 0, 0,  0.5, 0, 0,  1, 0, 0,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ flatShading: true }));
  const r = analisarGeometria(mesh, { alturaH: 1.0 });

  assert.equal(r.triangulos, 2);
  assert.equal(r.triangulosDegenerados, 1);
  assert.ok(r.arestasBorda > 0, 'triângulo solto deve ter arestas de borda');
});

test('InstancedMesh conta como 1 chamada de desenho e soma triângulos de todas as instâncias', () => {
  const geo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
  const mat = new THREE.MeshStandardMaterial({ flatShading: true });
  const inst = new THREE.InstancedMesh(geo, mat, 5);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 5; i++) {
    m.makeTranslation(i * 0.5, 0, 0);
    inst.setMatrixAt(i, m);
  }
  inst.instanceMatrix.needsUpdate = true;

  const r = analisarGeometria(inst, { alturaH: 1.0 });
  assert.equal(r.chamadasDesenho, 1);
  assert.equal(r.triangulos, 60); // 12 * 5
  assert.equal(r.arestasBorda, 0);
});

test('face invertida acusa winding inconsistente e casca fechada invertida acusa volume negativo', () => {
  // 1) Cubo normal: 0 winding inconsistente, 0 cascas invertidas
  const meshOk = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 0.4).toNonIndexed(),
    new THREE.MeshStandardMaterial({ flatShading: true }),
  );
  const rOk = analisarGeometria(meshOk, { alturaH: 1.0 });
  assert.equal(rOk.arestasWindingInconsistente, 0);
  assert.equal(rOk.cascasInvertidas, 0);

  // 2) 1 triângulo invertido -> arestas compartilhadas no mesmo sentido
  const geo1Inv = new THREE.BoxGeometry(0.4, 0.4, 0.4).toNonIndexed();
  const p1 = geo1Inv.attributes.position;
  const x1 = p1.getX(1), y1 = p1.getY(1), z1 = p1.getZ(1);
  p1.setXYZ(1, p1.getX(2), p1.getY(2), p1.getZ(2));
  p1.setXYZ(2, x1, y1, z1);
  const r1Inv = analisarGeometria(
    new THREE.Mesh(geo1Inv, new THREE.MeshStandardMaterial({ flatShading: true })),
    { alturaH: 1.0 },
  );
  assert.ok(r1Inv.arestasWindingInconsistente > 0, '1 face invertida deve acusar winding inconsistente');

  // 3) Casca fechada inteira invertida -> volume assinado negativo
  const geoAllInv = new THREE.BoxGeometry(0.4, 0.4, 0.4).toNonIndexed();
  const pa = geoAllInv.attributes.position;
  for (let i = 0; i < pa.count; i += 3) {
    const ax = pa.getX(i + 1), ay = pa.getY(i + 1), az = pa.getZ(i + 1);
    pa.setXYZ(i + 1, pa.getX(i + 2), pa.getY(i + 2), pa.getZ(i + 2));
    pa.setXYZ(i + 2, ax, ay, az);
  }
  const rAllInv = analisarGeometria(
    new THREE.Mesh(geoAllInv, new THREE.MeshStandardMaterial({ flatShading: true })),
    { alturaH: 1.0 },
  );
  assert.equal(rAllInv.arestasWindingInconsistente, 0);
  assert.equal(rAllInv.cascasInvertidas, 1, 'casca fechada invertida deve acusar volume negativo');

  // 4) Escala negativa (-1, 1, 1) numa malha boa continua com volume positivo e winding consistente
  const meshNeg = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 0.4).toNonIndexed(),
    new THREE.MeshStandardMaterial({ flatShading: true }),
  );
  meshNeg.scale.set(-1, 1, 1);
  const rNeg = analisarGeometria(meshNeg, { alturaH: 1.0 });
  assert.equal(rNeg.arestasWindingInconsistente, 0);
  assert.equal(rNeg.cascasInvertidas, 0);

  // 5) Malha com 2 componentes conexos fechados (1 normal + 1 invertido) acusa 1 casca invertida
  const gA = new THREE.BoxGeometry(0.2, 0.2, 0.2).toNonIndexed();
  const gB = new THREE.BoxGeometry(0.2, 0.2, 0.2).toNonIndexed();
  gB.translate(1.0, 0, 0);
  const pB = gB.attributes.position;
  for (let i = 0; i < pB.count; i += 3) {
    const bx = pB.getX(i + 1), by = pB.getY(i + 1), bz = pB.getZ(i + 1);
    pB.setXYZ(i + 1, pB.getX(i + 2), pB.getY(i + 2), pB.getZ(i + 2));
    pB.setXYZ(i + 2, bx, by, bz);
  }
  const combinado = new Float32Array(gA.attributes.position.array.length + pB.array.length);
  combinado.set(gA.attributes.position.array, 0);
  combinado.set(pB.array, gA.attributes.position.array.length);
  const geo2Comp = new THREE.BufferGeometry();
  geo2Comp.setAttribute('position', new THREE.BufferAttribute(combinado, 3));
  const r2Comp = analisarGeometria(
    new THREE.Mesh(geo2Comp, new THREE.MeshStandardMaterial({ flatShading: true })),
    { alturaH: 1.0 },
  );
  assert.equal(r2Comp.arestasWindingInconsistente, 0);
  assert.equal(r2Comp.cascasInvertidas, 1, 'componente conexo invertido isolado deve ser detectado');
});

test('detecção de normais planas vs suaves (para natureza com flatShading=false)', () => {
  // Icosaedro com normais suaves (calculadas na malha indexada / esférica)
  const geoSuave = new THREE.IcosahedronGeometry(0.25, 1);
  // IcosahedronGeometry já vem com normais suaves radiais (não alinhadas à normal da face)
  const rSuave = analisarGeometria(
    new THREE.Mesh(geoSuave, new THREE.MeshStandardMaterial({ flatShading: false })),
    { alturaH: 1.0 },
  );
  assert.ok(rSuave.malhasSemSombreamentoFacetado > 0, 'malha com normais suaves e flatShading=false deve acusar');

  // Mesma geometria com flatShading=true -> ok
  const rFlat = analisarGeometria(
    new THREE.Mesh(geoSuave, new THREE.MeshStandardMaterial({ flatShading: true })),
    { alturaH: 1.0 },
  );
  assert.equal(rFlat.malhasSemSombreamentoFacetado, 0);

  // Geometria com flatShading=false mas normais explicitamente iguais à normal da face -> ok
  const geoPlanas = new THREE.IcosahedronGeometry(0.25, 1);
  geoPlanas.computeVertexNormals(); // como é non-indexed, computeVertexNormals grava normal exata da face nos 3 vértices
  const rPlanas = analisarGeometria(
    new THREE.Mesh(geoPlanas, new THREE.MeshStandardMaterial({ flatShading: false })),
    { alturaH: 1.0 },
  );
  assert.equal(rPlanas.malhasSemSombreamentoFacetado, 0);
});
