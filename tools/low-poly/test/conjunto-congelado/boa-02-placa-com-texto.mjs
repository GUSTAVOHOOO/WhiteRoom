import * as THREE from 'three';
import {
  PALETA_FASE4,
  criarCaixaSeca,
  criarPoligonoExtrudado,
  criarPrismaChanfroFrente,
  criarPrismaChanfroTopo,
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
    'Tábua horizontal com chanfro seletivo só na borda frontal que pega a luz (0,344 × 0,136 × 0,026 H), apoiada rente em dois postes de madeira com topo cortado e chanfro superior assentados sobre sapatas secas de pedra em y=0 (contato limpo de 0,1% H sem interpenetração) e travessa traseira seca; letras "MEL" extrudadas cada uma em polígono único fechado com relevo firme de 0,95% H.',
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

  // 1. Duas sapatas de pedra secas apoiadas em y = 0 + postes com chanfro seletivo no topo assentados rente nas sapatas
  for (const sx of [-0.114, 0.114]) {
    const sapata = criarCaixaSeca(0.068, 0.048, 0.068);
    sapata.translate(sx, 0.024, 0);
    partesEstrutura.push({ geo: sapata, cor: paleta.familias[4].degraus[1] });

    // Base plana viva do poste assenta rente no topo da sapata (y = 0,047 -> contato 0,1% H, zero pinçamento)
    const altPoste = 0.296;
    const poste = criarPrismaChanfroTopo(0.032, altPoste, 0.032, ch, { inclinacaoTopoZ: -0.10 });
    poste.translate(sx, 0.047 + altPoste / 2, 0);
    partesEstrutura.push({ geo: poste, cor: paleta.familias[3].degraus[2] });
  }

  // Travessa traseira seca encostada rente atrás dos postes (postes z = [-0,016, +0,016]; travessa z = [-0,037, -0,015])
  const travessa = criarCaixaSeca(0.288, 0.034, 0.022);
  travessa.translate(0, 0.252, -0.026);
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

  // 2. Malha tipográfica: tábua com chanfro seletivo na borda frontal (+Z) + letras "M", "E", "L" extrudadas
  const partesTabua = [];
  const tabuaW = 0.344;
  const tabuaH = 0.136;
  const tabuaD = 0.026;
  const tabuaY = 0.252;
  // Verso plano da tábua encosta rente na frente dos postes (z = +0,016 -> verso em +0,015, contato 0,1% H)
  const tabuaZ = 0.015 + tabuaD / 2;
  const gTabua = criarPrismaChanfroFrente(tabuaW, tabuaH, tabuaD, 0.006);
  gTabua.translate(0, tabuaY, tabuaZ);
  partesTabua.push({ geo: gTabua, cor: paleta.familias[1].degraus[1] });

  // Letras embutidas 0,005% H na face frontal (zero folga visível, relevo 0,95% H legível em cinza)
  const relevo = 0.0095;
  const zFrente = tabuaZ + tabuaD / 2;
  const zInicioLetra = zFrente - 0.00005;
  const corLetra = paleta.familias[2].degraus[0];
  const y0 = tabuaY - 0.036;
  const y1 = tabuaY + 0.036;
  const t = 0.013;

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
