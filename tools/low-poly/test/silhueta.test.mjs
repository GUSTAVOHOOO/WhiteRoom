import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { codificarPngGrayscale } from '../png.mjs';
import { analisarGeometria } from '../geometria.mjs';
import { analisarSilhueta } from '../silhueta.mjs';

test('codificador PNG gera assinatura válida e dimensões corretas no IHDR', () => {
  const w = 16, h = 12;
  const px = new Uint8Array(w * h).fill(255);
  px[0] = 0;
  const buf = codificarPngGrayscale(w, h, px);
  // Assinatura PNG: 89 50 4E 47 0D 0A 1A 0A
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(buf.toString('ascii', 12, 16), 'IHDR');
  assert.equal(buf.readUInt32BE(16), w);
  assert.equal(buf.readUInt32BE(20), h);
});

test('silhueta de cubo conhecido tem fração preenchida esperada e 1 componente conexo', () => {
  // Cubo de lado 0.5 em alturaH = 1.0 -> na aproximação (H ocupa a altura do quadro),
  // visto de frente, ocupa cerca de (0.5/1.1)*(0.5/1.0) ≈ 0.227 (um pouco maior pela inclinação 18° e perspectiva)
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.5, 0.5),
    new THREE.MeshStandardMaterial({ flatShading: true }),
  );
  const geomInfo = analisarGeometria(mesh, { alturaH: 1.0 });
  const r = analisarSilhueta(mesh, geomInfo, { alturaH: 1.0, gerarPngs: true });

  assert.equal(r.status, 'PASS');
  const frenteDesk = r.vistas.find(
    (v) => v.camera === 'aproximacao' && v.tela === 'desktop' && v.angulo === 'frente',
  );
  assert.ok(frenteDesk, 'deve gerar vista aproximacao/desktop/frente');
  assert.equal(frenteDesk.componentesConexos, 1);
  assert.ok(
    frenteDesk.fracaoPreenchida > 0.18 && frenteDesk.fracaoPreenchida < 0.45,
    `fração inesperada: ${frenteDesk.fracaoPreenchida}`,
  );
  assert.ok(Buffer.isBuffer(frenteDesk.pngBuffer) && frenteDesk.pngBuffer.length > 50);
  // Deve gerar 3 ângulos x 2 câmeras x 2 telas = 12 vistas
  assert.equal(r.vistas.length, 12);
});

test('duas caixas separadas produzem 2 componentes conexos na silhueta frontal', () => {
  const grupo = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ flatShading: true });
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mat);
  b1.position.set(-0.3, 0, 0);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mat);
  b2.position.set(0.3, 0, 0);
  grupo.add(b1, b2);

  const geomInfo = analisarGeometria(grupo, { alturaH: 1.0 });
  const r = analisarSilhueta(grupo, geomInfo, { alturaH: 1.0, gerarPngs: false });
  const frente = r.vistas.find(
    (v) => v.camera === 'aproximacao' && v.tela === 'desktop' && v.angulo === 'frente',
  );
  assert.equal(frente.componentesConexos, 2);
});

test('detalhe menor que 0,5% H é detectado pela caixa projetada', () => {
  const grupo = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ flatShading: true });
  const corpo = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), mat);
  const microDetalhe = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.002, 0.002), mat);
  microDetalhe.position.set(0, 0.22, 0);
  grupo.add(corpo, microDetalhe);

  const geomInfo = analisarGeometria(grupo, { alturaH: 1.0 });
  const r = analisarSilhueta(grupo, geomInfo, { alturaH: 1.0, gerarPngs: false });
  assert.equal(r.detalheMinimo.status, 'FAIL');
  assert.ok(r.detalheMinimo.violacoes.length > 0);
});
