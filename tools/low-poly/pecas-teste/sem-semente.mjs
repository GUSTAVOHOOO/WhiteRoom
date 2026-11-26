import * as THREE from 'three';
import {
  PALETA_TESTE,
  criarGeometriaPedraIndexada,
  aplicarCorPorGrupos,
} from './_helpers.mjs';

export const ficha = {
  id: 'fixture/sem-semente/01',
  nome: 'Aleatoriedade sem semente (fixture ruim — Regra 15)',
  tipo: 'pedra-g',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'fixture ruim: deslocamento usa Math.random() sem semente fixa',
  decisaoManual: 'deslocamento não determinístico inserido para testar Regra 15',
  familiasCor: ["pedra"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  const indexada = criarGeometriaPedraIndexada(semente);
  const pos = indexada.attributes.position;
  // Erro proposital: desloca levemente vértices da cintura usando Math.random()
  for (let i = 7; i < 14; i++) {
    const jitter = (Math.random() - 0.5) * 0.004;
    pos.setX(i, pos.getX(i) + jitter);
  }
  const naoIndexada = indexada.toNonIndexed();
  aplicarCorPorGrupos(naoIndexada, paleta.familias[1].degraus[1], semente);

  const mat = new THREE.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.92,
  });
  const mesh = new THREE.Mesh(naoIndexada, mat);
  mesh.name = 'sem-semente';
  return mesh;
}
