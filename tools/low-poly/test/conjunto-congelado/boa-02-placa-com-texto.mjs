import * as THREE from 'three';
import {
  PALETA_FASE4,
  criarPoligonoExtrudado,
  criarPrismaChanfrado,
  juntarPartesColoridas,
} from './_base.mjs';

export const ficha = {
  id: 'fase4/boa-02-placa-com-texto',
  nome: 'Placa de trilha com texto "MEL" (Fase 4)',
  tipo: 'placa',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima:
    'placa = dois postes encaixados em sapatas de pedra + tábua verde chanfrada + letras "MEL" extrudadas limpas',
  decisaoManual:
    'Tábua horizontal chanfrada (0,344 × 0,136 × 0,026 H) apoiada em dois postes de madeira encaixados 0,8% H dentro de sapatas largas de pedra em y=0 (zero estrangulamento na junta) com travessa traseira; letras "MEL" extrudadas cada uma em polígono único fechado sem barras coplanares cruzadas, encostadas na tábua e com relevo firme de 0,95% H para leitura nítida em cor e argila cinza.',
  excecoesMaterial: ['texto-vetorial'],
  malhaTipografica: 'placa-tabua',
  familiasCor: ['passaporte-mata', 'terra-corte', 'pedra-abrigo', 'mel-madeira'],
};

export const paleta = PALETA_FASE4;

export function criarPeca(semente = ficha.id) {
  void semente;
  const grupo = new THREE.Group();
  grupo.name = 'boa-02-placa-com-texto';

  const ch = 0.0058;
  const partesEstrutura = [];

  // 1. Duas sapatas de pedra apoiadas em y = 0 + dois postes encaixados dentro das sapatas (sem pinçar)
  for (const sx of [-0.114, 0.114]) {
    const sapata = criarPrismaChanfrado(0.062, 0.042, 0.062, 0.006);
    sapata.translate(sx, 0.021, 0);
    partesEstrutura.push({ geo: sapata, cor: paleta.familias[4].degraus[1] });

    // Base do poste entra 0,008 H dentro do topo da sapata (y=0,042), escondendo o chanfro inferior -> junta firme
    const altPoste = 0.308;
    const poste = criarPrismaChanfrado(0.032, altPoste, 0.032, ch, { inclinacaoTopoZ: -0.10 });
    poste.translate(sx, 0.034 + altPoste / 2, 0);
    partesEstrutura.push({ geo: poste, cor: paleta.familias[3].degraus[2] });
  }

  // Travessa traseira chanfrada sem pinçar (espessura 2,4% H)
  const travessa = criarPrismaChanfrado(0.278, 0.026, 0.024, 0.0056);
  travessa.translate(0, 0.252, -0.018);
  partesEstrutura.push({ geo: travessa, cor: paleta.familias[3].degraus[1] });

  const meshPostes = new THREE.Mesh(
    juntarPartesColoridas(partesEstrutura),
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      flatShading: false,
      roughness: 0.76,
      metalness: 0.02,
    }),
  );
  meshPostes.name = 'placa-postes';
  grupo.add(meshPostes);

  // 2. Malha tipográfica: tábua chanfrada + letras "M", "E", "L" em polígonos únicos extrudados (0,95% H)
  const partesTabua = [];
  const tabuaW = 0.344;
  const tabuaH = 0.136;
  const tabuaD = 0.026;
  const tabuaY = 0.252;
  const tabuaZ = 0.022; // encostada na face frontal dos postes (z = +0,016)
  const gTabua = criarPrismaChanfrado(tabuaW, tabuaH, tabuaD, 0.006);
  gTabua.translate(0, tabuaY, tabuaZ);
  partesTabua.push({ geo: gTabua, cor: paleta.familias[1].degraus[1] });

  // Letras embutidas 0,005% H na face frontal (zero folga visível, cascas separadas, relevo 0,95% H legível em cinza)
  const relevo = 0.0095;
  const zFrente = tabuaZ + tabuaD / 2;
  const zInicioLetra = zFrente - 0.00005;
  const corLetra = paleta.familias[2].degraus[0];
  const y0 = tabuaY - 0.036;
  const y1 = tabuaY + 0.036;
  const t = 0.013; // espessura de traço 1,3% H

  // Letra M: polígono único de 12 vértices (zero barras cruzadas, zero Z-fighting)
  const ptsM = [
    [-0.132, y0],
    [-0.119, y0],
    [-0.119, y1 - 0.022],
    [-0.095, tabuaY - 0.008],
    [-0.071, y1 - 0.022],
    [-0.071, y0],
    [-0.058, y0],
    [-0.058, y1],
    [-0.073, y1],
    [-0.095, tabuaY + 0.010],
    [-0.117, y1],
    [-0.132, y1],
  ];
  partesTabua.push({ geo: criarPoligonoExtrudado(ptsM, relevo, zInicioLetra), cor: corLetra });

  // Letra E: polígono único de 12 vértices
  const ex0 = -0.028;
  const ex1 = ex0 + t;
  const ex2 = 0.026;
  const exMid = 0.019;
  const ym0 = tabuaY - t / 2;
  const ym1 = tabuaY + t / 2;
  const ptsE = [
    [ex0, y0],
    [ex2, y0],
    [ex2, y0 + t],
    [ex1, y0 + t],
    [ex1, ym0],
    [exMid, ym0],
    [exMid, ym1],
    [ex1, ym1],
    [ex1, y1 - t],
    [ex2, y1 - t],
    [ex2, y1],
    [ex0, y1],
  ];
  partesTabua.push({ geo: criarPoligonoExtrudado(ptsE, relevo, zInicioLetra), cor: corLetra });

  // Letra L: polígono único de 6 vértices
  const lx0 = 0.064;
  const lx1 = lx0 + t;
  const lx2 = 0.118;
  const ptsL = [
    [lx0, y0],
    [lx2, y0],
    [lx2, y0 + t],
    [lx1, y0 + t],
    [lx1, y1],
    [lx0, y1],
  ];
  partesTabua.push({ geo: criarPoligonoExtrudado(ptsL, relevo, zInicioLetra), cor: corLetra });

  const matTabua = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    flatShading: false,
    roughness: 0.72,
    metalness: 0.02,
  });
  matTabua.userData.excecaoRegra1 = 'texto-vetorial';
  const meshTabua = new THREE.Mesh(juntarPartesColoridas(partesTabua), matTabua);
  meshTabua.name = 'placa-tabua';
  grupo.add(meshTabua);

  return grupo;
}
