import * as THREE from 'three';
import { criarPrng } from '../prng.mjs';
import { hexParaOklch, oklchParaHex } from '../cor.mjs';
import { PALETA_TESTE, criarGeometriaPedraIndexada } from './_helpers.mjs';

export const ficha = {
  id: 'fixture/ruido-por-triangulo/01',
  nome: 'Ruído de cor por triângulo (fixture ruim — Regra 9)',
  tipo: 'pedra-g',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'fixture ruim: sorteia cor independente em cada triângulo isolado',
  decisaoManual: 'base geométrica da pedra boa com sorteio por triângulo para testar Regra 9',
  familiasCor: ["pedra"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  const rnd = criarPrng(`${semente}/ruido`);
  const naoIndexada = criarGeometriaPedraIndexada(semente).toNonIndexed();
  const baseLch = hexParaOklch(paleta.familias[1].degraus[1]);

  const totalVerts = naoIndexada.attributes.position.count;
  const totalTris = totalVerts / 3;
  const cores = new Float32Array(totalVerts * 3);
  const c = new THREE.Color();

  // Erro proposital: sorteia uma cor nova para CADA triângulo isolado
  for (let t = 0; t < totalTris; t++) {
    const dL = (rnd() * 2 - 1) * 0.032;
    const dH = (rnd() * 2 - 1) * 7.5;
    c.set(oklchParaHex(baseLch.L + dL, baseLch.C, (baseLch.h + dH + 360) % 360));
    for (let k = 0; k < 3; k++) {
      const off = (t * 3 + k) * 3;
      cores[off] = c.r;
      cores[off + 1] = c.g;
      cores[off + 2] = c.b;
    }
  }
  naoIndexada.setAttribute('color', new THREE.BufferAttribute(cores, 3));

  const mat = new THREE.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.92,
  });
  const mesh = new THREE.Mesh(naoIndexada, mat);
  mesh.name = 'ruido-por-triangulo';
  return mesh;
}
