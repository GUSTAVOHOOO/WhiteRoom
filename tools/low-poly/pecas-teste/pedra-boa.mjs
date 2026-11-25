import * as THREE from 'three';
import {
  PALETA_TESTE,
  criarGeometriaPedraIndexada,
  aplicarCorPorGrupos,
} from './_helpers.mjs';

export const ficha = {
  id: 'fixture/pedra-boa/01',
  nome: 'Pedra boa (fixture natureza)',
  tipo: 'pedra-g',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'pedra de campo = base deitada + topo inclinado em bloco único',
  decisaoManual: 'base achatada em y=0 e topo cortado em plano inclinado explícito',
  familiasCor: ["pedra"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  // Ordem segura (seção 3.1): geometria indexada/soldada -> deslocamento -> toNonIndexed -> cor por grupo
  const indexada = criarGeometriaPedraIndexada(semente);
  const naoIndexada = indexada.toNonIndexed();
  aplicarCorPorGrupos(naoIndexada, paleta.familias[1].degraus[1], semente);

  const mat = new THREE.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });

  const mesh = new THREE.Mesh(naoIndexada, mat);
  mesh.name = 'pedra-boa';
  return mesh;
}
