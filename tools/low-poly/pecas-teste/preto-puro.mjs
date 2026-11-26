import * as THREE from 'three';
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from './_helpers.mjs';

export const ficha = {
  id: 'fixture/preto-puro/01',
  nome: 'Preto quase puro sem exceção (fixture ruim — Regra 11)',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'fixture ruim: usa #0f1012 (L < 0,28) sem exceção declarada',
  decisaoManual: 'geometria da caixa chanfrada com tampa pintada em #0f1012 para testar Regra 11',
  familiasCor: ['terra'],
};

// Mantém todas as famílias válidas (Regras 7 e 8) e coloca #0f1012 sem exceção declarada
export const paleta = {
  ...PALETA_TESTE,
  acento: '#0f1012',
};

export function criarPeca(semente = ficha.id) {
  void semente;
  const grupo = new THREE.Group();
  grupo.name = 'preto-puro';

  const chanfro = 0.006;
  const matCorpo = new THREE.MeshStandardMaterial({
    color: paleta.familias[2].degraus[1],
    flatShading: true,
    roughness: 0.72,
  });
  const matEscuro = new THREE.MeshStandardMaterial({
    color: '#0f1012', // L ≈ 0,172 (< 0,28) sem exceção declarada
    flatShading: true,
    roughness: 0.72,
  });

  const corpo = new THREE.Mesh(criarGeometriaCaixaChanfrada(0.42, 0.22, 0.26, chanfro), matCorpo);
  corpo.position.y = 0.11;
  const tampa = new THREE.Mesh(criarGeometriaCaixaChanfrada(0.36, 0.08, 0.20, chanfro), matEscuro);
  tampa.position.y = 0.26;

  grupo.add(corpo, tampa);
  return grupo;
}
