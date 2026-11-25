import * as THREE from 'three';
import {
  PALETA_FASE4,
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
  fraseMinima: 'placa = dois postes chanfrados sobre sapatas de pedra + tábua verde chanfrada + letras "MEL" em relevo',
  decisaoManual:
    'Tábua horizontal chanfrada (0,34 × 0,13 H) sustentada por dois postes de madeira chanfrados com sapatas de pedra em y=0 e travessa traseira; letras geométricas "MEL" em relevo real de 0,65% H (cor mel-claro sobre verde-mata), ocupando ~20% da tábua.',
  excecoesMaterial: ['texto-vetorial'],
  malhaTipografica: 'placa-tabua',
};

export const paleta = PALETA_FASE4;

export function criarPeca(semente = ficha.id) {
  void semente;
  const grupo = new THREE.Group();
  grupo.name = 'boa-02-placa-com-texto';

  const ch = 0.0058;
  const partesEstrutura = [];

  // 1. Dois postes de madeira chanfrados + 2 sapatas de pedra apoiadas em y = 0 + travessa traseira
  for (const sx of [-0.115, 0.115]) {
    const sapata = criarPrismaChanfrado(0.056, 0.036, 0.056, 0.006);
    sapata.translate(sx, 0.018, 0);
    partesEstrutura.push({ geo: sapata, cor: paleta.familias[4].degraus[1] });

    const poste = criarPrismaChanfrado(0.030, 0.305, 0.030, ch, { inclinacaoTopoZ: -0.10 });
    poste.translate(sx, 0.036 + 0.1525, -0.008);
    partesEstrutura.push({ geo: poste, cor: paleta.familias[3].degraus[2] });
  }

  const travessa = criarPrismaChanfrado(0.280, 0.024, 0.022, 0.0056);
  travessa.translate(0, 0.245, -0.022);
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

  // 2. Malha tipográfica: tábua chanfrada + letras geométricas "MEL" em relevo real 0,65% H
  const partesTabua = [];
  const tabuaW = 0.34;
  const tabuaH = 0.132;
  const tabuaD = 0.024;
  const tabuaY = 0.252;
  const tabuaZ = 0.014;
  const gTabua = criarPrismaChanfrado(tabuaW, tabuaH, tabuaD, 0.006);
  gTabua.translate(0, tabuaY, tabuaZ);
  partesTabua.push({ geo: gTabua, cor: paleta.familias[1].degraus[1] });

  // Letras "MEL" em relevo 0,65% H sobre a face frontal (z = tabuaZ + tabuaD/2 = 0.026)
  const relevo = 0.0065;
  const zFrente = tabuaZ + tabuaD / 2;
  const zCentroLetra = zFrente + 0.0002 + relevo / 2;
  const corLetra = paleta.familias[2].degraus[0];
  const traco = 0.013; // 1,3% H de largura por haste
  const altLetra = 0.068;

  const addBarra = (w, h, cx, cy, rotZ = 0) => {
    const g = new THREE.BoxGeometry(w, h, relevo).toNonIndexed();
    if (rotZ !== 0) g.rotateZ(rotZ);
    g.translate(cx, tabuaY + cy, zCentroLetra);
    g.computeVertexNormals();
    partesTabua.push({ geo: g, cor: corLetra });
  };

  // Letra M (x em torno de -0.095)
  addBarra(traco, altLetra, -0.125, 0);
  addBarra(traco, altLetra, -0.065, 0);
  addBarra(traco, 0.044, -0.109, 0.011, 0.48);
  addBarra(traco, 0.044, -0.081, 0.011, -0.48);

  // Letra E (x em torno de 0.000)
  addBarra(traco, altLetra, -0.022, 0);
  addBarra(0.046, traco, 0.004, altLetra / 2 - traco / 2);
  addBarra(0.038, traco, 0.000, 0);
  addBarra(0.046, traco, 0.004, -altLetra / 2 + traco / 2);

  // Letra L (x em torno de +0.092)
  addBarra(traco, altLetra, 0.072, 0);
  addBarra(0.046, traco, 0.098, -altLetra / 2 + traco / 2);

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
