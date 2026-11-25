import * as THREE from 'three';
import {
  PALETA_FASE4,
  criarConeComBeiralChanfrado,
  criarPrismaChanfrado,
  criarTamborChanfrado,
  juntarPartesColoridas,
} from './_base.mjs';

export const ficha = {
  id: 'fase4/boa-04-silo-graos',
  nome: 'Silo rural decagonal com casa de descarga (Fase 4)',
  tipo: 'silo',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima:
    'silo = tambor decagonal chanfrado com 2 cintas + cobertura cônica com beiral chanfrado + casa de descarga com fresta embutida',
  decisaoManual:
    'Corpo cilíndrico em prisma decagonal (10 lados = 36° entre faces, 0% em 3–12°) sobre embasamento de pedra chanfrado em y=0, 2 cintas estruturais em azul-aço chanfradas sem pinçar, cobertura cônica com beiral saliente e chanfro de 0,58% H mais respiro de topo, e casa de descarga em madeira-mel encostada na face plana +X do decágono com moldura de bica emoldurando a fresta escura recuada (#141518, exceção fresta).',
  excecoesLuminosidade: [{ hex: '#141518', motivo: 'fresta' }],
  familiasCor: ['pedra-abrigo', 'agua-nascente', 'mel-madeira', 'terra-corte'],
};

export const paleta = PALETA_FASE4;

export function criarPeca(semente = ficha.id) {
  void semente;
  const lados = 10;
  const partes = [];

  // 1. Base de pedra decagonal chanfrada (y = 0..0,048)
  const gBase = criarTamborChanfrado(0.118, 0.048, lados, 0.006);
  gBase.translate(0, 0.024, 0);
  partes.push({ geo: gBase, cor: paleta.familias[4].degraus[2] });

  // 2. Corpo principal do silo (y = 0,046..0,310; face plana +X em x = 0,104 * cos(pi/10) = 0,0989)
  const gCorpo = criarTamborChanfrado(0.104, 0.264, lados, 0.006);
  gCorpo.translate(0, 0.046 + 0.132, 0);
  partes.push({ geo: gCorpo, cor: paleta.familias[4].degraus[0] });

  // 3. Duas cintas estruturais de reforço (azul-aço, altura 2,4% H -> chanfro 0,58% H sem pinçar)
  for (const cy of [0.134, 0.238]) {
    const gCinta = criarTamborChanfrado(0.112, 0.024, lados, 0.0058);
    gCinta.translate(0, cy, 0);
    partes.push({ geo: gCinta, cor: paleta.familias[5].degraus[2] });
  }

  // 4. Cobertura cônica com beiral saliente e chanfro (y = 0,304..0,408) + respiro chanfrado (y = 0,404..0,432)
  const gCone = criarConeComBeiralChanfrado(0.122, 0.032, 0.082, 0.022, lados, 0.0058);
  gCone.translate(0, 0.304, 0);
  partes.push({ geo: gCone, cor: paleta.familias[5].degraus[1] });

  const gRespiro = criarTamborChanfrado(0.034, 0.028, lados, 0.0056);
  gRespiro.translate(0, 0.404 + 0.014, 0);
  partes.push({ geo: gRespiro, cor: paleta.familias[5].degraus[2] });

  // 5. Casa de descarga lateral alinhada à face plana +X do decágono (x = 0,092..0,158)
  const gCasa = criarPrismaChanfrado(0.066, 0.118, 0.090, 0.006);
  gCasa.translate(0.125, 0.059, 0);
  partes.push({ geo: gCasa, cor: paleta.familias[2].degraus[1] });

  const gTelhadoCasa = criarPrismaChanfrado(0.086, 0.028, 0.108, 0.0058, { inclinacaoTopoX: -0.12 });
  gTelhadoCasa.translate(0.128, 0.116 + 0.014, 0);
  partes.push({ geo: gTelhadoCasa, cor: paleta.familias[2].degraus[2] });

  // 6. Moldura de bica + fresta escura RECUADA dentro da parede (não saltada para fora!)
  // Verga superior, peitoril/bica inferior e duas ombreiras laterais criando cavidade real até x = 0,174
  const gVerga = criarPrismaChanfrado(0.022, 0.022, 0.076, 0.0054);
  gVerga.translate(0.158, 0.076, 0);
  partes.push({ geo: gVerga, cor: paleta.familias[3].degraus[2] });

  const gBica = criarPrismaChanfrado(0.028, 0.022, 0.076, 0.0054);
  gBica.translate(0.161, 0.022, 0);
  partes.push({ geo: gBica, cor: paleta.familias[3].degraus[1] });

  for (const oz of [-0.028, 0.028]) {
    const gOmbreira = criarPrismaChanfrado(0.022, 0.040, 0.020, 0.0054);
    gOmbreira.translate(0.158, 0.049, oz);
    partes.push({ geo: gOmbreira, cor: paleta.familias[3].degraus[2] });
  }

  // Fresta escura embutida dentro da moldura (face externa em x = 0,159 < frente da verga 0,169 e bica 0,175)
  const gFresta = criarPrismaChanfrado(0.020, 0.036, 0.038, 0.0052);
  gFresta.translate(0.149, 0.049, 0);
  partes.push({ geo: gFresta, cor: '#141518' });

  const mesh = new THREE.Mesh(
    juntarPartesColoridas(partes),
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      flatShading: false,
      roughness: 0.74,
      metalness: 0.04,
    }),
  );
  mesh.name = 'silo-graos';
  return mesh;
}
