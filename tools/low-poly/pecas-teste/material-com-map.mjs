import * as THREE from 'three';
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from './_helpers.mjs';

export const ficha = {
  id: 'fixture/material-com-map/01',
  nome: 'Material com textura map (fixture ruim — Regra 1)',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'fixture ruim: caixa fabricada com DataTexture ligada em material.map',
  decisaoManual: 'geometria da caixa boa com .map proibido sem exceção declarada',
  familiasCor: ["madeira"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  void semente;
  const grupo = new THREE.Group();
  grupo.name = 'material-com-map';

  const texturaProibida = new THREE.DataTexture(
    new Uint8Array([255, 255, 255, 255]),
    1,
    1,
  );
  texturaProibida.needsUpdate = true;

  const chanfro = 0.006;
  const corpo = new THREE.Mesh(
    criarGeometriaCaixaChanfrada(0.42, 0.22, 0.26, chanfro),
    new THREE.MeshStandardMaterial({
      color: paleta.familias[3].degraus[1],
      map: texturaProibida, // proibido pela Regra 1 sem exceção declarada
      flatShading: true,
      roughness: 0.72,
    }),
  );
  corpo.position.y = 0.11;

  const tampa = new THREE.Mesh(
    criarGeometriaCaixaChanfrada(0.36, 0.08, 0.20, chanfro),
    new THREE.MeshStandardMaterial({
      color: paleta.familias[3].degraus[0],
      flatShading: true,
      roughness: 0.68,
    }),
  );
  tampa.position.y = 0.26;

  grupo.add(corpo, tampa);
  return grupo;
}
