import * as THREE from 'three';
import {
  PALETA_TESTE,
  criarGeometriaPedraIndexada,
  aplicarCorPorGrupos,
} from './_helpers.mjs';

export const ficha = {
  id: 'fixture/casca-invertida/01',
  nome: 'Casca fechada invertida (fixture ruim — volume assinado negativo)',
  tipo: 'pedra-g',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'fixture ruim: todos os triângulos da pedra invertidos para dentro',
  decisaoManual: 'inversão total do winding da pedra boa para testar volume assinado negativo',
  familiasCor: ["pedra"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  const indexada = criarGeometriaPedraIndexada(semente);
  const naoIndexada = indexada.toNonIndexed();
  aplicarCorPorGrupos(naoIndexada, paleta.familias[1].degraus[1], semente);

  // Erro proposital: inverte o winding de TODOS os triângulos da casca fechada
  const pos = naoIndexada.attributes.position;
  for (let i = 0; i < pos.count; i += 3) {
    const x = pos.getX(i + 1), y = pos.getY(i + 1), z = pos.getZ(i + 1);
    pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    pos.setXYZ(i + 2, x, y, z);
  }

  const mat = new THREE.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.92,
  });
  const mesh = new THREE.Mesh(naoIndexada, mat);
  mesh.name = 'casca-invertida';
  return mesh;
}
