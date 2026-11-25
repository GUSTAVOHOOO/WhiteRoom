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
  fraseMinima:
    'caminhão = chassi sobre 4 rodas octogonais com calotas + cabine com janelas recuadas + carroceria chanfrada com carga',
  decisaoManual:
    'Proporção de caminhão rural curto (0,39 H × 0,18 H) com cabine em oliva-médio dotada de núcleo de vidro recuado (#18222a, exceção tela) visível no para-brisa e nas duas janelas laterais emolduradas por 4 colunas chanfradas, beiral de teto oliva-claro, capô baixo inclinado com grade frontal, carroceria de madeira com guardas chanfradas sem pinçar (2,2% H) e 2 caixotes de mel, para-choque pedra, 2 faróis chanfrados quentes (#FFF4D2) e 4 rodas octogonais com calotas apoiadas exatamente em y=0.',
  excecoesLuminosidade: [
    { hex: '#18222a', motivo: 'tela' },
    { hex: PALETA_FASE4.luz, motivo: 'nucleo-luz' },
  ],
  familiasCor: ['folhagem-oliva', 'passaporte-mata', 'terra-corte', 'mel-madeira', 'pedra-abrigo'],
};

export const paleta = PALETA_FASE4;

export function criarPeca(semente = ficha.id) {
  void semente;
  const grupo = new THREE.Group();
  grupo.name = 'boa-01-caminhao-simples';

  const partesCorpo = [];
  const ch = 0.0058; // 0,58% H (faixa 0,50–0,80% H, nunca pinçado)

  const addCaixa = (lx, ly, lz, x, yBase, z, cor, chanfro = ch, opts = {}) => {
    const g = criarPrismaChanfrado(lx, ly, lz, chanfro, opts);
    g.translate(x, yBase + ly / 2, z);
    partesCorpo.push({ geo: g, cor });
  };

  // 1. Chassi longitudinal (verde-mata escuro) + estribos laterais sob as portas
  addCaixa(0.348, 0.024, 0.124, 0.012, 0.034, 0, paleta.familias[1].degraus[2], 0.0056);
  addCaixa(0.088, 0.020, 0.156, 0.092, 0.040, 0, paleta.familias[3].degraus[2], 0.0054);

  // 2. Cabine inferior + janelas recuadas (frente e laterais) + colunas A + parede traseira + teto com beiral
  // Corpo inferior da cabine (portas)
  addCaixa(0.110, 0.054, 0.146, 0.092, 0.058, 0, paleta.familias[0].degraus[1], 0.0058);
  // Núcleo de vidro escuro recuado 0,8% H nas laterais e na frente (exceção 'tela')
  addCaixa(0.092, 0.048, 0.130, 0.096, 0.108, 0, '#18222a', 0.0056);
  // 2 colunas A dianteiras + parede traseira inteira emoldurando para-brisa e janelas laterais
  for (const pz of [-0.062, 0.062]) {
    addCaixa(0.022, 0.050, 0.022, 0.136, 0.106, pz, paleta.familias[0].degraus[1], 0.0054);
  }
  addCaixa(0.024, 0.050, 0.146, 0.049, 0.106, 0, paleta.familias[0].degraus[1], 0.0056);
  // Teto com beiral suave (oliva claro)
  addCaixa(0.122, 0.022, 0.154, 0.092, 0.154, 0, paleta.familias[0].degraus[0], 0.0056);

  // 3. Capô baixo inclinado + grade dianteira + para-choque pedra
  addCaixa(0.072, 0.056, 0.132, 0.174, 0.058, 0, paleta.familias[0].degraus[2], 0.0058, {
    inclinacaoTopoX: -0.09,
  });
  addCaixa(0.020, 0.028, 0.058, 0.206, 0.068, 0, paleta.familias[4].degraus[2], 0.0054);
  addCaixa(0.024, 0.022, 0.152, 0.210, 0.040, 0, paleta.familias[4].degraus[1], 0.0056);

  // 4. Carroceria aberta de madeira (assoalho + 2 guardas laterais 2,2% H + tampa traseira entre guardas)
  addCaixa(0.194, 0.024, 0.154, -0.064, 0.058, 0, paleta.familias[3].degraus[2], 0.0056);
  addCaixa(0.190, 0.052, 0.022, -0.064, 0.080, 0.066, paleta.familias[2].degraus[1], 0.0056);
  addCaixa(0.190, 0.052, 0.022, -0.064, 0.080, -0.066, paleta.familias[2].degraus[1], 0.0056);
  addCaixa(0.022, 0.052, 0.112, -0.148, 0.080, 0, paleta.familias[2].degraus[2], 0.0056);

  // 5. Dois caixotes de carga chanfrados na carroceria (quebra silhueta traseira)
  addCaixa(0.066, 0.062, 0.088, -0.024, 0.080, -0.008, paleta.familias[2].degraus[0], 0.0058);
  addCaixa(0.058, 0.044, 0.074, -0.098, 0.080, 0.012, paleta.familias[3].degraus[0], 0.0058);

  // 6. Quatro rodas octogonais chanfradas apoiadas exatamente em y = 0 + 2 eixos passthrough com cubo saliente
  const raioRoda = 0.040;
  const yRoda = raioRoda * Math.cos(Math.PI / 8);
  const posRodas = [
    [-0.096, yRoda, 0.068],
    [-0.096, yRoda, -0.068],
    [0.150, yRoda, 0.068],
    [0.150, yRoda, -0.068],
  ];
  for (const [rx, ry, rz] of posRodas) {
    const gRoda = criarTamborChanfrado(raioRoda, 0.028, 8, 0.0058);
    gRoda.rotateX(Math.PI / 2);
    gRoda.translate(rx, ry, rz);
    partesCorpo.push({ geo: gRoda, cor: paleta.familias[1].degraus[2] });
  }
  // Dois eixos inteiriços de roda-a-roda com cubos aparentes nas 4 rodas (88 tris em vez de 176)
  for (const ax of [-0.096, 0.150]) {
    const gEixo = criarPrismaChanfrado(0.022, 0.022, 0.172, 0.0054);
    gEixo.translate(ax, yRoda, 0);
    partesCorpo.push({ geo: gEixo, cor: paleta.familias[4].degraus[1] });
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

  // 7. Dois faróis chanfrados sem pinçar (2,2 × 2,2 × 2,4% H, chanfro 0,55% H, núcleo de luz suave)
  const partesFarois = [];
  for (const fz of [-0.046, 0.046]) {
    const gFarol = criarPrismaChanfrado(0.022, 0.022, 0.024, 0.0055);
    gFarol.translate(0.204, 0.082, fz);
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
