import * as THREE from 'three';
import {
  PALETA_FASE4,
  criarPrismaChanfrado,
  criarTamborChanfrado,
  juntarPartesColoridas,
} from './_base.mjs';

export const ficha = {
  id: 'fase4/boa-01-caminhao-simples',
  nome: 'Caminhão rural simples (Fase 4)',
  tipo: 'veiculo',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'caminhão = chassi longo sobre 4 rodas octogonais + cabine chanfrada com para-brisa + carroceria aberta com carga',
  decisaoManual:
    'Proporção de caminhão rural curto (comprimento 0,38 H, altura 0,185 H) com cabine em oliva-médio e teto oliva-claro em beiral, capô baixo em oliva-escuro, para-brisa recuado em vidro escuro (#18222a, exceção tela), carroceria de madeira com 2 caixotes chanfrados de mel, para-choque pedra, 2 faróis quentes (#FFF4D2) e 4 rodas octogonais chanfradas apoiadas em y=0.',
  excecoesLuminosidade: [
    { hex: '#18222a', motivo: 'tela' },
    { hex: PALETA_FASE4.luz, motivo: 'nucleo-luz' },
  ],
};

export const paleta = PALETA_FASE4;

export function criarPeca(semente = ficha.id) {
  void semente;
  const grupo = new THREE.Group();
  grupo.name = 'boa-01-caminhao-simples';

  const partesCorpo = [];
  const ch = 0.0058; // 0,58% H (centro limpo da faixa 0,50–0,80% H)

  // Helper para adicionar prisma posicionado (yBase = face inferior)
  const addCaixa = (lx, ly, lz, x, yBase, z, cor, chanfro = ch, opts = {}) => {
    const g = criarPrismaChanfrado(lx, ly, lz, chanfro, opts);
    g.translate(x, yBase + ly / 2, z);
    partesCorpo.push({ geo: g, cor });
  };

  // 1. Chassi longitudinal (verde-mata escuro)
  addCaixa(0.34, 0.024, 0.126, 0.01, 0.034, 0, paleta.familias[1].degraus[2], 0.0056);

  // 2. Cabine (oliva médio) + beiral de teto (oliva claro) + capô baixo (oliva escuro)
  addCaixa(0.104, 0.098, 0.142, 0.092, 0.058, 0, paleta.familias[0].degraus[1], 0.006);
  addCaixa(0.114, 0.018, 0.148, 0.090, 0.156, 0, paleta.familias[0].degraus[0], 0.0056);
  addCaixa(0.068, 0.054, 0.130, 0.174, 0.058, 0, paleta.familias[0].degraus[2], 0.006, {
    inclinacaoTopoX: -0.08,
  });

  // 3. Para-brisa escuro (exceção 'tela' em veículo)
  addCaixa(0.022, 0.036, 0.114, 0.140, 0.114, 0, '#18222a', 0.0055);

  // 4. Para-choque dianteiro (pedra)
  addCaixa(0.024, 0.022, 0.152, 0.208, 0.042, 0, paleta.familias[4].degraus[1], 0.0055);

  // 5. Carroceria aberta de madeira (assoalho + 2 laterais + tampa traseira)
  addCaixa(0.194, 0.022, 0.152, -0.064, 0.058, 0, paleta.familias[3].degraus[2], 0.0056);
  addCaixa(0.190, 0.052, 0.020, -0.064, 0.080, 0.066, paleta.familias[2].degraus[1], 0.0055);
  addCaixa(0.190, 0.052, 0.020, -0.064, 0.080, -0.066, paleta.familias[2].degraus[1], 0.0055);
  addCaixa(0.020, 0.052, 0.112, -0.151, 0.080, 0, paleta.familias[2].degraus[2], 0.0055);

  // 6. Dois caixotes de carga chanfrados na carroceria (quebra silhueta traseira)
  addCaixa(0.066, 0.062, 0.088, -0.024, 0.080, -0.008, paleta.familias[2].degraus[0], 0.0056);
  addCaixa(0.058, 0.044, 0.074, -0.098, 0.080, 0.012, paleta.familias[3].degraus[0], 0.0056);

  // 7. Quatro rodas octogonais chanfradas apoiadas exatamente em y = 0 (face plana inferior em y = 0)
  const yRoda = 0.038 * Math.cos(Math.PI / 8);
  const posRodas = [
    [-0.095, yRoda, 0.068],
    [-0.095, yRoda, -0.068],
    [0.148, yRoda, 0.068],
    [0.148, yRoda, -0.068],
  ];
  for (const [rx, ry, rz] of posRodas) {
    const gRoda = criarTamborChanfrado(0.038, 0.026, 8, 0.0056);
    gRoda.rotateX(Math.PI / 2);
    gRoda.translate(rx, ry, rz);
    partesCorpo.push({ geo: gRoda, cor: paleta.familias[1].degraus[2] });
  }

  const meshCorpo = new THREE.Mesh(
    juntarPartesColoridas(partesCorpo),
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      flatShading: false,
      roughness: 0.74,
      metalness: 0.03,
    }),
  );
  meshCorpo.name = 'caminhao-corpo';
  grupo.add(meshCorpo);

  // 8. Dois faróis chanfrados com núcleo de luz suave (#FFF4D2, <= 5% da área, emissive suave)
  const partesFarois = [];
  for (const fz of [-0.042, 0.042]) {
    const gFarol = criarPrismaChanfrado(0.020, 0.022, 0.024, 0.0054);
    gFarol.translate(0.208, 0.082, fz);
    partesFarois.push({ geo: gFarol, cor: paleta.luz });
  }
  const meshFarois = new THREE.Mesh(
    juntarPartesColoridas(partesFarois),
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      emissive: new THREE.Color('#FFEBB3'),
      emissiveIntensity: 0.24,
      flatShading: false,
      roughness: 0.62,
      metalness: 0.0,
    }),
  );
  meshFarois.name = 'caminhao-farois';
  grupo.add(meshFarois);

  return grupo;
}
