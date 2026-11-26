import * as THREE from 'three';
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from './_helpers.mjs';

export const ficha = {
  id: 'fixture/caixa-fabricada-boa/01',
  nome: 'Caixa fabricada com chanfro (fixture fabricado)',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'módulo fabricado = dois volumes lisos empilhados com chanfro fino de 0,6% H',
  decisaoManual: 'tampa superior recuada em degrau com chanfro uniforme de 0,006 H',
  familiasCor: ["madeira"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  void semente; // peça fabricada com medidas exatas e determinísticas
  const grupo = new THREE.Group();
  grupo.name = 'caixa-fabricada-boa';

  const chanfro = 0.006; // 0,6% H (dentro de 0,3–0,8% H e acima de 0,5% H)

  const geoCorpo = criarGeometriaCaixaChanfrada(0.42, 0.22, 0.26, chanfro);
  const matCorpo = new THREE.MeshStandardMaterial({
    color: paleta.familias[3].degraus[1],
    flatShading: true,
    roughness: 0.72,
    metalness: 0.05,
  });
  const corpo = new THREE.Mesh(geoCorpo, matCorpo);
  corpo.name = 'corpo-caixa';
  corpo.position.y = 0.11;

  const geoTampa = criarGeometriaCaixaChanfrada(0.36, 0.08, 0.20, chanfro);
  const matTampa = new THREE.MeshStandardMaterial({
    color: paleta.familias[3].degraus[0],
    flatShading: true,
    roughness: 0.68,
    metalness: 0.05,
  });
  const tampa = new THREE.Mesh(geoTampa, matTampa);
  tampa.name = 'tampa-caixa';
  tampa.position.y = 0.22 + 0.04;

  grupo.add(corpo, tampa);
  return grupo;
}
