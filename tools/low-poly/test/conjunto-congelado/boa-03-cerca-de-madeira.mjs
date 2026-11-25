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
  fraseMinima:
    'cerca = 3 mourões chanfrados de topo cortado + 4 travessas encaixadas entre mourões + 2 escoras apoiadas no chão',
  decisaoManual:
    'Trecho assimétrico de 2 vãos (0,56 H) com 3 mourões em terra-escuro de alturas levemente distintas (0,218 / 0,226 / 0,212 H) e topo cortado em 18°, 4 travessas em madeira clara/média (espessura 2,4% H com chanfro 0,58% H sem pinçar) terminando limpas dentro dos mourões sem se cruzar no mourão central, e 2 mãos-francesas diagonais ancoradas em sapatas chanfradas assentadas em y=0.',
  familiasCor: ['terra-corte', 'mel-madeira', 'pedra-abrigo'],
};

export const paleta = PALETA_FASE4;

export function criarPeca(semente = ficha.id) {
  void semente;
  const ch = 0.0058;
  const partes = [];

  // 1. Três mourões verticais apoiados em y = 0, com leve variação manual de altura e topo inclinado
  const mouroes = [
    { x: -0.24, alt: 0.218, incX: -0.18 },
    { x: 0.00, alt: 0.226, incX: 0.14 },
    { x: 0.24, alt: 0.212, incX: 0.18 },
  ];
  for (const m of mouroes) {
    const g = criarPrismaChanfrado(0.038, m.alt, 0.038, 0.006, { inclinacaoTopoX: m.incX });
    g.translate(m.x, m.alt / 2, 0);
    partes.push({ geo: g, cor: paleta.familias[3].degraus[2] });
  }

  // 2. Quatro travessas horizontais encaixadas entre os mourões (vão esq: -0,229..-0,011; vão dir: +0,011..+0,229)
  // Folga de 2,2% H entre travessa esquerda e direita dentro do mourão central -> zero interpenetração
  const travessas = [
    { x: -0.120, y: 0.158, cor: paleta.familias[3].degraus[0] },
    { x: -0.120, y: 0.084, cor: paleta.familias[3].degraus[1] },
    { x: 0.120, y: 0.154, cor: paleta.familias[3].degraus[0] },
    { x: 0.120, y: 0.080, cor: paleta.familias[3].degraus[1] },
  ];
  for (const t of travessas) {
    const g = criarPrismaChanfrado(0.218, 0.028, 0.024, ch);
    g.translate(t.x, t.y, 0);
    partes.push({ geo: g, cor: t.cor });
  }

  // 3. Duas mãos-francesas diagonais nos extremos apoiadas em sapatas chanfradas firmemente assentadas em y = 0
  for (const lado of [-1, 1]) {
    // Sapata/calço de apoio no chão em y = 0..0,024
    const calco = criarPrismaChanfrado(0.038, 0.024, 0.034, 0.0056);
    calco.translate(lado * 0.156, 0.012, 0);
    partes.push({ geo: calco, cor: paleta.familias[4].degraus[2] });

    // Escora diagonal saindo de dentro do calço (y >= 0,004) até o mourão extremo (x = ±0,226, y = 0,084)
    const escora = criarPrismaChanfrado(0.098, 0.024, 0.024, 0.0056);
    escora.rotateZ(lado * 0.72);
    escora.translate(lado * 0.194, 0.048, 0);
    partes.push({ geo: escora, cor: paleta.familias[2].degraus[2] });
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
