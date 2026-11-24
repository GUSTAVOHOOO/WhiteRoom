import * as THREE from 'three';
import { PALETA_TESTE, aplicarCorPorGrupos } from './_helpers.mjs';

export const ficha = {
  id: 'fixture/esfera-subdividida/01',
  nome: 'Esfera subdividida demais (fixture ruim — ângulos)',
  tipo: 'objeto-simbolo',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'fixture ruim: icosaedro detail 3 com ângulos ~10,4° na faixa proibida',
  decisaoManual: 'subdivisão detail=3 mantida de propósito para testar Regra 4',
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  // 320 triângulos (dentro de objeto-simbolo 150–1200), mas ~100% das arestas em 3°–12°
  const geo = new THREE.IcosahedronGeometry(0.20, 3);
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  aplicarCorPorGrupos(geo, paleta.familias[0].degraus[1], semente);

  const mat = new THREE.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.9,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'esfera-subdividida';
  return mesh;
}
