import * as THREE from 'three';
import {
  PALETA_FASE4,
  criarCaixaSeca,
  criarConeComBeiralChanfrado,
  criarPrismaChanfroTopo,
  criarTamborChanfroTopo,
  criarTamborSeco,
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
    'silo = tambor decagonal empilhado com 2 cintas + cobertura cônica com beiral chanfrado + casa de descarga apoiada e encostada',
  decisaoManual:
    'Corpo decagonal em 3 anéis empilhados com chanfro seletivo nas bordas superiores que pegam a luz, alternados por 2 cintas estruturais secas sem invasão de malha, cobertura cônica com beiral chanfrado (0,58% H) e respiro seco; casa de descarga sobre plinto de pedra em y=0 encostada rente na face plana +X do decágono (largura 6,0% H < face 6,43% H) sem invadir cilindro nem base, com bica e moldura finas secas emoldurando a fresta escura recuada (#141518).',
  excecoesLuminosidade: [{ hex: '#141518', motivo: 'fresta' }],
  familiasCor: ['pedra-abrigo', 'agua-nascente', 'mel-madeira', 'terra-corte'],
};

export const paleta = PALETA_FASE4;

export function criarPeca(semente = ficha.id) {
  void semente;
  const lados = 10;
  const partes = [];

  // 1. Base de pedra decagonal com chanfro seletivo no topo (y = 0..0,048; face plana +X em x = 0,118 * cos(pi/10) = 0,11222)
  const gBase = criarTamborChanfroTopo(0.118, 0.048, lados, 0.0058);
  gBase.translate(0, 0.024, 0);
  partes.push({ geo: gBase, cor: paleta.familias[4].degraus[2] });

  // 2. Três anéis do corpo do silo (R = 0,104 -> face plana +X em x = 0,09891, largura 0,06428)
  // Empilhados sem interpenetração com 2 cintas estruturais secas (contato limpo de 0,1% H entre camadas)
  const gCorpo1 = criarTamborChanfroTopo(0.104, 0.084, lados, 0.0058);
  gCorpo1.translate(0, 0.047 + 0.042, 0); // y = 0,047..0,131
  partes.push({ geo: gCorpo1, cor: paleta.familias[4].degraus[0] });

  const gCinta1 = criarTamborSeco(0.111, 0.022, lados);
  gCinta1.translate(0, 0.130 + 0.011, 0); // y = 0,130..0,152
  partes.push({ geo: gCinta1, cor: paleta.familias[5].degraus[2] });

  const gCorpo2 = criarTamborChanfroTopo(0.104, 0.084, lados, 0.0058);
  gCorpo2.translate(0, 0.151 + 0.042, 0); // y = 0,151..0,235
  partes.push({ geo: gCorpo2, cor: paleta.familias[4].degraus[0] });

  const gCinta2 = criarTamborSeco(0.111, 0.022, lados);
  gCinta2.translate(0, 0.234 + 0.011, 0); // y = 0,234..0,256
  partes.push({ geo: gCinta2, cor: paleta.familias[5].degraus[2] });

  const gCorpo3 = criarTamborSeco(0.104, 0.056, lados);
  gCorpo3.translate(0, 0.255 + 0.028, 0); // y = 0,255..0,311 (sob o beiral da cobertura cônica)
  partes.push({ geo: gCorpo3, cor: paleta.familias[4].degraus[0] });

  // 3. Cobertura cônica com beiral saliente chanfrado (y = 0,310..0,414) + respiro seco no topo (y = 0,413..0,439)
  const gCone = criarConeComBeiralChanfrado(0.122, 0.032, 0.082, 0.022, lados, 0.0058);
  gCone.translate(0, 0.310, 0);
  partes.push({ geo: gCone, cor: paleta.familias[5].degraus[1] });

  const gRespiro = criarTamborSeco(0.034, 0.026, lados);
  gRespiro.translate(0, 0.413 + 0.013, 0);
  partes.push({ geo: gRespiro, cor: paleta.familias[5].degraus[2] });

  // 4. Casa de descarga lateral apoiada em y = 0 e encostada rente na face plana +X (SEM invadir cilindro nem base!)
  // Plinto de pedra (y = 0..0,048, x = [0,1112, 0,172], lz = 0,062 < face da base 0,0729) — contato 0,10% H na base
  const gPlinto = criarCaixaSeca(0.0608, 0.048, 0.062);
  gPlinto.translate(0.1112 + 0.0304, 0.024, 0);
  partes.push({ geo: gPlinto, cor: paleta.familias[4].degraus[2] });

  // Corpo da casinha (y = 0,047..0,108, x = [0,0980, 0,170], lz = 0,060 < face do corpo 0,0643) — assenta na base e encosta no cilindro (0,09% H)
  const gCasa = criarCaixaSeca(0.072, 0.061, 0.060);
  gCasa.translate(0.0980 + 0.036, 0.047 + 0.0305, 0);
  partes.push({ geo: gCasa, cor: paleta.familias[2].degraus[1] });

  // Telhado inclinado da casinha com chanfro seletivo no topo (y = 0,107..0,126 < cinta1 em 0,130; x = [0,0982, 0,180])
  const gTelhadoCasa = criarPrismaChanfroTopo(0.0818, 0.018, 0.070, 0.0054, { inclinacaoTopoX: -0.14 });
  gTelhadoCasa.translate(0.0982 + 0.0409, 0.107 + 0.009, 0);
  partes.push({ geo: gTelhadoCasa, cor: paleta.familias[2].degraus[2] });

  // 5. Moldura seca fina de papel dobrado + fresta escura recuada na frente da casinha (x = 0,170) — zero tijolinhos estufados
  // Verga superior (x = [0,169, 0,180], y = [0,089, 0,098], lz = 0,050)
  const gVerga = criarCaixaSeca(0.011, 0.009, 0.050);
  gVerga.translate(0.1745, 0.0935, 0);
  partes.push({ geo: gVerga, cor: paleta.familias[3].degraus[2] });

  // Bica / peitoril inferior inclinado (x = [0,169, 0,185], y = [0,047, 0,057], lz = 0,050)
  const gBica = criarCaixaSeca(0.016, 0.010, 0.050, { inclinacaoTopoX: -0.18 });
  gBica.translate(0.177, 0.052, 0);
  partes.push({ geo: gBica, cor: paleta.familias[3].degraus[1] });

  // Duas ombreiras finas secas entre bica e verga (y = [0,056, 0,090], x = [0,169, 0,178], z = [±0,017, ±0,025])
  for (const oz of [-0.021, 0.021]) {
    const gOmbreira = criarCaixaSeca(0.009, 0.034, 0.008);
    gOmbreira.translate(0.1735, 0.073, oz);
    partes.push({ geo: gOmbreira, cor: paleta.familias[3].degraus[2] });
  }

  // Fresta escura recuada dentro da moldura (x = [0,169, 0,174], y = [0,057, 0,089], lz = 0,032)
  const gFresta = criarCaixaSeca(0.006, 0.032, 0.032);
  gFresta.translate(0.1715, 0.073, 0);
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
