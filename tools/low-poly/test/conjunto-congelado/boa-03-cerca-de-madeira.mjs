import * as THREE from 'three';
import {
  PALETA_FASE4,
  criarPrismaChanfrado,
  juntarPartesColoridas,
} from './_base.mjs';

export const ficha = {
  id: 'fase4/boa-03-cerca-de-madeira',
  nome: 'Cerca rural de madeira em 2 vãos (Fase 4)',
  tipo: 'cerca',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'cerca = 3 mourões chanfrados de topo cortado + 4 travessas horizontais chanfradas + 2 escoras',
  decisaoManual:
    'Trecho assimétrico de 2 vãos (0,56 H) com 3 mourões em terra-escuro de alturas levemente distintas (0,218 / 0,224 / 0,210 H) e topo chanfrado em 18°, 4 travessas em madeira clara/média (espessura 2,0% H com chanfro 0,56% H) e 2 mãos-francesas nos extremos.',
};

export const paleta = PALETA_FASE4;

export function criarPeca(semente = ficha.id) {
  void semente;
  const ch = 0.0056;
  const partes = [];

  // 1. Três mourões verticais apoiados em y = 0, com leve variação manual de altura e topo inclinado
  const mouroes = [
    { x: -0.24, alt: 0.218, incX: -0.18 },
    { x: 0.00, alt: 0.226, incX: 0.14 },
    { x: 0.24, alt: 0.212, incX: 0.18 },
  ];
  for (const m of mouroes) {
    const g = criarPrismaChanfrado(0.036, m.alt, 0.036, 0.0058, { inclinacaoTopoX: m.incX });
    g.translate(m.x, m.alt / 2, 0);
    partes.push({ geo: g, cor: paleta.familias[3].degraus[2] });
  }

  // 2. Quatro travessas horizontais chanfradas (2 por vão)
  const travessas = [
    { x: -0.12, y: 0.158, cor: paleta.familias[3].degraus[0] },
    { x: -0.12, y: 0.082, cor: paleta.familias[3].degraus[1] },
    { x: 0.12, y: 0.154, cor: paleta.familias[3].degraus[0] },
    { x: 0.12, y: 0.078, cor: paleta.familias[3].degraus[1] },
  ];
  for (const t of travessas) {
    const g = criarPrismaChanfrado(0.244, 0.026, 0.020, ch);
    g.translate(t.x, t.y, 0.016);
    partes.push({ geo: g, cor: t.cor });
  }

  // 3. Duas mãos-francesas diagonais nos extremos (ancoragem visual no chão)
  for (const lado of [-1, 1]) {
    const g = criarPrismaChanfrado(0.082, 0.022, 0.022, 0.0055);
    g.rotateZ(lado * -0.68);
    g.translate(lado * 0.205, 0.042, 0);
    partes.push({ geo: g, cor: paleta.familias[2].degraus[2] });
  }

  const mesh = new THREE.Mesh(
    juntarPartesColoridas(partes),
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      flatShading: false,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  mesh.name = 'cerca-madeira';
  return mesh;
}
