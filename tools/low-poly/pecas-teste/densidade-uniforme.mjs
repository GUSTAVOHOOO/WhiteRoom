import * as THREE from 'three';
import { PALETA_TESTE, aplicarCorPorGrupos } from './_helpers.mjs';

export const ficha = {
  id: 'fixture/densidade-uniforme/01',
  nome: 'Densidade uniforme (fixture ruim — Regra 5 / Erro proibido nº 1)',
  tipo: 'copa-g',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'fixture ruim: icosaedro detail 1 com ângulos bons mas facetas quase iguais',
  decisaoManual: 'icosaedro detail=1 sem variação de escala de faceta para testar razão < 2,5x',
  familiasCor: ["oliva"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  // 80 triângulos (dentro de copa-g 80–160), ângulos 18°–22,5° (mediana ~20,9° -> PASS Regra 4),
  // mas razão maior/menor ≈ 1,25x (< 2,5x com 80 >= 24 facetas -> FAIL Regra 5)
  const geo = new THREE.IcosahedronGeometry(0.20, 1);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  aplicarCorPorGrupos(geo, paleta.familias[0].degraus[1], semente);

  const mat = new THREE.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.92,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'densidade-uniforme';
  return mesh;
}
