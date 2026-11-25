import * as THREE from 'three';
import {
  PALETA_FASE4,
  criarPrismaChanfrado,
  criarTamborChanfrado,
  criarTroncoCone,
  juntarPartesColoridas,
} from './_base.mjs';

export const ficha = {
  id: 'fase4/boa-04-silo-graos',
  nome: 'Silo rural decagonal com casa de descarga (Fase 4)',
  tipo: 'silo',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'silo = tambor decagonal chanfrado com 2 cintas + cobertura cônica com respiro + casa de descarga lateral',
  decisaoManual:
    'Corpo cilíndrico em prisma decagonal (10 lados = 36° entre faces, 0% em 3–12°) sobre embasamento de pedra chanfrado em y=0, 2 cintas estruturais em azul-aço chanfradas, telhado cônico facetado com respiro de topo e casa de descarga em madeira-mel com fresta escura (#141518, exceção fresta).',
  excecoesLuminosidade: [{ hex: '#141518', motivo: 'fresta' }],
};

export const paleta = PALETA_FASE4;

export function criarPeca(semente = ficha.id) {
  void semente;
  const lados = 10;
  const partes = [];

  // 1. Base de pedra decagonal chanfrada (y = 0..0.048)
  const gBase = criarTamborChanfrado(0.116, 0.048, lados, 0.006);
  gBase.translate(0, 0.024, 0);
  partes.push({ geo: gBase, cor: paleta.familias[4].degraus[2] });

  // 2. Corpo principal do silo (y = 0.048..0.308)
  const gCorpo = criarTamborChanfrado(0.102, 0.260, lados, 0.006);
  gCorpo.translate(0, 0.048 + 0.130, 0);
  partes.push({ geo: gCorpo, cor: paleta.familias[4].degraus[0] });

  // 3. Duas cintas estruturais de reforço (azul-aço)
  for (const cy of [0.132, 0.236]) {
    const gCinta = criarTamborChanfrado(0.110, 0.022, lados, 0.0056);
    gCinta.translate(0, cy, 0);
    partes.push({ geo: gCinta, cor: paleta.familias[5].degraus[2] });
  }

  // 4. Cobertura cônica facetada (y = 0.308..0.390) + respiro chanfrado no topo (y = 0.388..0.416)
  const gCone = criarTroncoCone(0.114, 0.028, 0.082, lados);
  gCone.translate(0, 0.308 + 0.041, 0);
  partes.push({ geo: gCone, cor: paleta.familias[5].degraus[1] });

  const gRespiro = criarTamborChanfrado(0.030, 0.028, lados, 0.0056);
  gRespiro.translate(0, 0.388 + 0.014, 0);
  partes.push({ geo: gRespiro, cor: paleta.familias[5].degraus[2] });

  // 5. Casa de descarga lateral chanfrada (madeira-mel) + telhadinho inclinado + fresta de descarga
  const gCasa = criarPrismaChanfrado(0.084, 0.116, 0.088, 0.006);
  gCasa.translate(0.110, 0.058, 0);
  partes.push({ geo: gCasa, cor: paleta.familias[2].degraus[1] });

  const gTelhadoCasa = criarPrismaChanfrado(0.098, 0.022, 0.102, 0.0056, { inclinacaoTopoX: -0.16 });
  gTelhadoCasa.translate(0.112, 0.116 + 0.011, 0);
  partes.push({ geo: gTelhadoCasa, cor: paleta.familias[2].degraus[2] });

  // Fresta escura de descarga (<= 3% área, L < 0,28, exceção 'fresta')
  const gFresta = criarPrismaChanfrado(0.020, 0.028, 0.044, 0.0052);
  gFresta.translate(0.150, 0.048, 0);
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
