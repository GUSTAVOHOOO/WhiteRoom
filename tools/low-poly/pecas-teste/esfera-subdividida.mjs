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
  familiasCor: ["oliva"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  // 320 triângulos (dentro de objeto-simbolo 150–1200) com achatamento elipsoidal
  // para manter razão maior/menor >= 2,5 (isolando a falha exclusivamente na Regra 4: ângulos 3°–12°)
  const geo = new THREE.IcosahedronGeometry(0.20, 3);
  geo.scale(1.45, 0.62, 1.0);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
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
