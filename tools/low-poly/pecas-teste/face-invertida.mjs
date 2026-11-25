import * as THREE from 'three';
import {
  PALETA_TESTE,
  criarGeometriaPedraIndexada,
  aplicarCorPorGrupos,
} from './_helpers.mjs';

export const ficha = {
  id: 'fixture/face-invertida/01',
  nome: 'Face invertida (fixture ruim — orientação de aresta)',
  tipo: 'pedra-g',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'fixture ruim: 1 triângulo com winding invertido abrindo buraco em back-face culling',
  decisaoManual: 'troca de ordem de 2 vértices em um único triângulo da pedra boa para testar winding',
  familiasCor: ["pedra"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  const indexada = criarGeometriaPedraIndexada(semente);
  const naoIndexada = indexada.toNonIndexed();
  aplicarCorPorGrupos(naoIndexada, paleta.familias[1].degraus[1], semente);

  // Erro proposital: inverte o winding de 1 triângulo lateral (índice 6 -> vértices 18, 19, 20)
  const pos = naoIndexada.attributes.position;
  const col = naoIndexada.attributes.color;
  const v1 = 19;
  const v2 = 20;
  const tx = pos.getX(v1), ty = pos.getY(v1), tz = pos.getZ(v1);
  pos.setXYZ(v1, pos.getX(v2), pos.getY(v2), pos.getZ(v2));
  pos.setXYZ(v2, tx, ty, tz);
  const cr = col.getX(v1), cg = col.getY(v1), cb = col.getZ(v1);
  col.setXYZ(v1, col.getX(v2), col.getY(v2), col.getZ(v2));
  col.setXYZ(v2, cr, cg, cb);

  const mat = new THREE.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.92,
  });
  const mesh = new THREE.Mesh(naoIndexada, mat);
  mesh.name = 'face-invertida';
  return mesh;
}
