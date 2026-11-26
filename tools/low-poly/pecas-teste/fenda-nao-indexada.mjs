import * as THREE from 'three';
import {
  PALETA_TESTE,
  criarGeometriaPedraIndexada,
  aplicarCorPorGrupos,
} from './_helpers.mjs';

export const ficha = {
  id: 'fixture/fenda-nao-indexada/01',
  nome: 'Fenda por deslocar não indexada (fixture ruim — fechamento)',
  tipo: 'pedra-g',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'fixture ruim: desloca vértice depois de toNonIndexed(), abrindo fenda',
  decisaoManual: 'ordem invertida (deslocar após toNonIndexed) para testar detecção de fenda',
  familiasCor: ["pedra"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  const indexada = criarGeometriaPedraIndexada(semente);
  const naoIndexada = indexada.toNonIndexed();
  aplicarCorPorGrupos(naoIndexada, paleta.familias[1].degraus[1], semente);

  // Erro proposital (seção 3.1): desloca cópias de vértices DEPOIS de toNonIndexed()
  const pos = naoIndexada.attributes.position;
  for (let i = 15; i < 24; i += 3) {
    pos.setXYZ(i, pos.getX(i) * 1.045, pos.getY(i) + 0.004, pos.getZ(i) * 1.045);
  }

  const mat = new THREE.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.92,
  });
  const mesh = new THREE.Mesh(naoIndexada, mat);
  mesh.name = 'fenda-nao-indexada';
  return mesh;
}
