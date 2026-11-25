import * as THREE from 'three';
import {
  PALETA_TESTE,
  criarGeometriaPedraIndexada,
  aplicarCorPorGrupos,
} from './_helpers.mjs';

export const ficha = {
  id: 'fixture/natureza-lisa/01',
  nome: 'Natureza lisa sem flatShading (fixture ruim — Regra 3)',
  tipo: 'pedra-g',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'fixture ruim: pedra de natureza com normais suavizadas e flatShading=false',
  decisaoManual: 'computeVertexNormals na malha indexada + flatShading=false para testar Regra 3',
  familiasCor: ["pedra"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  const indexada = criarGeometriaPedraIndexada(semente);
  // Erro proposital: calcula normais suavizadas na malha indexada e desliga flatShading
  indexada.computeVertexNormals();
  const naoIndexada = indexada.toNonIndexed();
  aplicarCorPorGrupos(naoIndexada, paleta.familias[1].degraus[1], semente);

  const mat = new THREE.MeshStandardMaterial({
    flatShading: false,
    vertexColors: true,
    roughness: 0.92,
  });
  const mesh = new THREE.Mesh(naoIndexada, mat);
  mesh.name = 'natureza-lisa';
  return mesh;
}
