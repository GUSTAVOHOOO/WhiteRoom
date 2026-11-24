import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { criarPrng } from '../prng.mjs';
import { analisarGeometria } from '../geometria.mjs';
import { verificarMaterialECodigo } from '../regras-codigo.mjs';
import { verificarDeterminismo } from '../determinismo.mjs';

test('PRNG local é determinístico e independente de MathUtils.seededRandom global', () => {
  const r1 = criarPrng('tracefarm/pedra/01');
  const seq1 = [r1(), r1(), r1(), r1()];
  THREE.MathUtils.seededRandom(999);
  THREE.MathUtils.seededRandom();
  const r2 = criarPrng('tracefarm/pedra/01');
  const seq2 = [r2(), r2(), r2(), r2()];
  assert.deepEqual(seq1, seq2);

  const r3 = criarPrng('tracefarm/pedra/02');
  assert.notDeepEqual(seq1, [r3(), r3(), r3(), r3()]);
});

test('regra 1 reprova Line*, material com map, transparência não declarada e gradiente no triângulo', () => {
  const matOk = new THREE.MeshStandardMaterial({ flatShading: true, color: '#6f6c61' });
  const meshOk = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), matOk);
  const rOk = verificarMaterialECodigo(meshOk, analisarGeometria(meshOk, { alturaH: 1 }), {}, '');
  assert.equal(rOk.status, 'PASS');

  // Material com map
  const tex = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255]), 1, 1);
  const meshMap = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 0.4),
    new THREE.MeshStandardMaterial({ flatShading: true, map: tex }),
  );
  const rMap = verificarMaterialECodigo(meshMap, analisarGeometria(meshMap, { alturaH: 1 }), {}, '');
  assert.equal(rMap.status, 'FAIL');

  // LineSegments na cena
  const grupoLinha = new THREE.Group();
  grupoLinha.add(meshOk.clone());
  grupoLinha.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.4, 0.4, 0.4))));
  const rLinha = verificarMaterialECodigo(grupoLinha, analisarGeometria(grupoLinha, { alturaH: 1 }), {}, '');
  assert.equal(rLinha.status, 'FAIL');

  // Transparência não declarada
  const meshTransp = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 0.4),
    new THREE.MeshStandardMaterial({ flatShading: true, transparent: true, opacity: 0.5 }),
  );
  const rTransp = verificarMaterialECodigo(meshTransp, analisarGeometria(meshTransp, { alturaH: 1 }), {}, '');
  assert.equal(rTransp.status, 'FAIL');

  // Gradiente de cor dentro de um único triângulo
  const geoGrad = new THREE.BufferGeometry();
  geoGrad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
  geoGrad.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), 3));
  const meshGrad = new THREE.Mesh(
    geoGrad,
    new THREE.MeshStandardMaterial({ flatShading: true, vertexColors: true }),
  );
  const rGrad = verificarMaterialECodigo(meshGrad, analisarGeometria(meshGrad, { alturaH: 1 }), {}, '');
  assert.equal(rGrad.status, 'FAIL');
});

test('determinismo passa para gerador puro e reprova para Math.random e MathUtils.seededRandom global', () => {
  const puro = (sem) => {
    const rnd = criarPrng(sem);
    const g = new THREE.BoxGeometry(0.2 + rnd() * 0.1, 0.2, 0.2);
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ flatShading: true }));
  };
  const rPuro = verificarDeterminismo(puro, 'teste/ok', 'const rnd = criarPrng(sem);');
  assert.equal(rPuro.status, 'PASS');

  const comRandom = () => {
    const g = new THREE.BoxGeometry(0.2 + Math.random() * 0.05, 0.2, 0.2);
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ flatShading: true }));
  };
  const rRand = verificarDeterminismo(comRandom, 'teste/rand', 'Math.random()');
  assert.equal(rRand.status, 'FAIL');

  // Estado global compartilhado (depende da ordem / seededRandom sem re-seed)
  let estadoGlobal = 1;
  const dependeOrdem = () => {
    estadoGlobal += 0.01;
    const g = new THREE.BoxGeometry(0.2 + estadoGlobal * 0.01, 0.2, 0.2);
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ flatShading: true }));
  };
  const rOrdem = verificarDeterminismo(dependeOrdem, 'teste/ordem', '');
  assert.equal(rOrdem.status, 'FAIL');
});

test('peça aberta com DoubleSide declarado não reprova por orientação de face', () => {
  // Dois triângulos compartilhando aresta no mesmo sentido (folha aberta DoubleSide)
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        0, 0, 0,  0.3, 0, 0,  0.15, 0.3, 0,
        0, 0, 0,  0.3, 0, 0,  0.15, -0.3, 0.05,
      ]),
      3,
    ),
  );
  const meshDouble = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ flatShading: true, side: THREE.DoubleSide }),
  );
  const rDouble = analisarGeometria(meshDouble, { alturaH: 1.0 });
  assert.equal(rDouble.todosMateriaisDoubleSide, true);
  assert.ok(rDouble.arestasWindingInconsistente > 0);
});
