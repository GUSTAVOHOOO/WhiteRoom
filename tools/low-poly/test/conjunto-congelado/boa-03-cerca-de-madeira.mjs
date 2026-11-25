import * as THREE from 'three';
import {
  PALETA_FASE4,
  criarCaixaSeca,
  criarEscoraCortada,
  criarPrismaChanfroTopo,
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
    'Trecho assimétrico de 2 vãos (0,56 H) com chanfro seletivo só nos topos cortados dos 3 mourões e nas bordas superiores das 2 travessas altas (onde a luz incide), mantendo travessas inferiores, calços de pedra em y=0 e escoras diagonais em corte de meia-esquadria com quinas vivas de papel dobrado e contato limpo de 0,1% H (zero interpenetração).',
  familiasCor: ['terra-corte', 'mel-madeira', 'pedra-abrigo'],
};

export const paleta = PALETA_FASE4;

export function criarPeca(semente = ficha.id) {
  void semente;
  const ch = 0.0058;
  const partes = [];

  // 1. Três mourões verticais apoiados planos em y = 0, com chanfro seletivo apenas no topo inclinado
  const mouroes = [
    { x: -0.24, alt: 0.218, incX: -0.18 },
    { x: 0.00, alt: 0.226, incX: 0.14 },
    { x: 0.24, alt: 0.212, incX: 0.18 },
  ];
  for (const m of mouroes) {
    const g = criarPrismaChanfroTopo(0.038, m.alt, 0.038, 0.006, { inclinacaoTopoX: m.incX });
    g.translate(m.x, m.alt / 2, 0);
    partes.push({ geo: g, cor: paleta.familias[3].degraus[2] });
  }

  // 2. Quatro travessas horizontais encostadas rente nas faces verticais dos mourões (contato 0,1% H)
  // Mourões ocupam [-0,259..-0,221], [-0,019..+0,019], [+0,221..+0,259]
  // Vão esquerdo: x = [-0,222, -0,018] (lx = 0,204); Vão direito: x = [+0,018, +0,222] (lx = 0,204)
  const travessas = [
    { x: -0.120, y: 0.160, h: 0.026, cor: paleta.familias[3].degraus[0], chanfroTopo: true },
    { x: -0.120, y: 0.092, h: 0.032, cor: paleta.familias[3].degraus[1], chanfroTopo: false },
    { x: 0.120, y: 0.156, h: 0.026, cor: paleta.familias[3].degraus[0], chanfroTopo: true },
    { x: 0.120, y: 0.088, h: 0.032, cor: paleta.familias[3].degraus[1], chanfroTopo: false },
  ];
  for (const t of travessas) {
    const g = t.chanfroTopo
      ? criarPrismaChanfroTopo(0.204, t.h, 0.024, ch)
      : criarCaixaSeca(0.204, t.h, 0.024);
    g.translate(t.x, t.y, 0);
    partes.push({ geo: g, cor: t.cor });
  }

  // 3. Duas mãos-francesas diagonais cortadas rente no calço (y = 0,025) e na face interna do mourão extremo (x = ±0,222)
  // Ficam estritamente abaixo da travessa inferior (yTopoSup = 0,070 < base travessa 0,072) -> zero cruzamento!
  for (const lado of [-1, 1]) {
    const calco = criarCaixaSeca(0.052, 0.026, 0.044);
    calco.translate(lado * 0.156, 0.013, 0);
    partes.push({ geo: calco, cor: paleta.familias[4].degraus[2] });

    const escora = criarEscoraCortada(
      lado * 0.144,
      lado * 0.172,
      0.025,
      lado * 0.222,
      0.048,
      0.070,
      0.022,
    );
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
