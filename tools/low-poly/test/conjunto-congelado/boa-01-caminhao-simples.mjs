import * as THREE from 'three';
import {
  PALETA_FASE4,
  criarCaixaSeca,
  criarPrismaChanfroTopo,
  criarTamborSeco,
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
    'Proporção de caminhão rural curto (0,39 H × 0,19 H) com chanfro seletivo apenas nas bordas superiores que pegam a luz (cabine, teto, capô, guardas e caixotes) e quinas vivas de papel dobrado nas peças secundárias (chassi, estribos laterais entre-eixos livres das rodas, colunas, para-choque, eixos e pneus octogonais em y=0), sem interpenetração entre partes.',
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
  const ch = 0.0058; // 0,58% H (faixa 0,50–0,80% H, seletivo nas quinas que a luz pega)

  const addChanfroTopo = (lx, ly, lz, x, yBase, z, cor, chanfro = ch, opts = {}) => {
    const g = criarPrismaChanfroTopo(lx, ly, lz, chanfro, opts);
    g.translate(x, yBase + ly / 2, z);
    partesCorpo.push({ geo: g, cor });
  };

  const addSeca = (lx, ly, lz, x, yBase, z, cor, opts = {}) => {
    const g = criarCaixaSeca(lx, ly, lz, opts);
    g.translate(x, yBase + ly / 2, z);
    partesCorpo.push({ geo: g, cor });
  };

  // 1. Quatro rodas octogonais secas apoiadas exatamente em y = 0 + eixos internos + calotas externas
  // Roda traseira: x = [-0,145, -0,065]; Roda dianteira: x = [+0,115, +0,195]; topo y = 0,07391
  const raioRoda = 0.040;
  const yRoda = raioRoda * Math.cos(Math.PI / 8); // 0,036955
  const xTras = -0.105;
  const xFrente = 0.155;
  const zRoda = 0.064; // espessura 0,026 -> z em [±0,051, ±0,077]

  for (const [rx, rz] of [
    [xTras, zRoda],
    [xTras, -zRoda],
    [xFrente, zRoda],
    [xFrente, -zRoda],
  ]) {
    const gRoda = criarTamborSeco(raioRoda, 0.026, 8);
    gRoda.rotateX(Math.PI / 2);
    gRoda.translate(rx, yRoda, rz);
    partesCorpo.push({ geo: gRoda, cor: paleta.familias[1].degraus[2] });

    // Calota externa encostada na face externa da roda (contato 0,1% H, zero atravessamento)
    const sinal = Math.sign(rz);
    const gCalota = criarTamborSeco(0.015, 0.009, 8);
    gCalota.rotateX(Math.PI / 2);
    gCalota.translate(rx, yRoda, sinal * (0.077 + 0.0045 - 0.001));
    partesCorpo.push({ geo: gCalota, cor: paleta.familias[4].degraus[1] });
  }

  // Dois eixos internos entre as faces internas das rodas (z = [-0,052, +0,052], contato 0,1% H)
  for (const ax of [xTras, xFrente]) {
    const gEixo = criarCaixaSeca(0.018, 0.018, 0.104);
    gEixo.translate(ax, yRoda, 0);
    partesCorpo.push({ geo: gEixo, cor: paleta.familias[4].degraus[2] });
  }

  // 2. Chassi estreito entre rodas (z = [-0,046, +0,046], folga 0,5% H das rodas) apoiado sobre os eixos (y = 0,045..0,075)
  addSeca(0.360, 0.030, 0.092, 0.025, 0.045, 0, paleta.familias[1].degraus[2]);

  // Estribos laterais (2 peças separadas entre as rodas: x = [0,024, 0,102], folga 1,3% H da roda dianteira em 0,115!)
  for (const sinal of [-1, 1]) {
    addSeca(0.078, 0.018, 0.032, 0.063, 0.047, sinal * 0.061, paleta.familias[3].degraus[2]);
  }

  // Para-choque dianteiro seco encostado na frente do chassi (x = 0,204..0,222, livre da roda em 0,195 e abaixo do capô)
  addSeca(0.018, 0.020, 0.150, 0.213, 0.052, 0, paleta.familias[4].degraus[1]);

  // 3. Cabine sobre o chassi (yBase = 0,0745 > topo roda 0,07391 -> zero toque com rodas!)
  // Corpo inferior da cabine (portas) — chanfro seletivo no topo (cintura)
  addChanfroTopo(0.110, 0.052, 0.146, 0.087, 0.0745, 0, paleta.familias[0].degraus[1], 0.0058);
  // Parede traseira da cabine (x = [0,032, 0,056]), seca
  addSeca(0.024, 0.047, 0.146, 0.044, 0.1255, 0, paleta.familias[0].degraus[1]);
  // Núcleo de vidro escuro recuado (#18222a, exceção tela), encostado na parede traseira e colunas A (x = [0,055, 0,124], z = ±0,064)
  addSeca(0.069, 0.047, 0.128, 0.0895, 0.1255, 0, '#18222a');
  // 2 colunas A dianteiras secas emoldurando para-brisa e janelas laterais (x = [0,123, 0,142], z = [±0,053, ±0,073])
  for (const sinal of [-1, 1]) {
    addSeca(0.019, 0.047, 0.020, 0.1325, 0.1255, sinal * 0.063, paleta.familias[0].degraus[1]);
  }
  // Teto com beiral suave — chanfro seletivo no topo (pega a luz do sol)
  addChanfroTopo(0.122, 0.022, 0.154, 0.087, 0.1715, 0, paleta.familias[0].degraus[0], 0.0058);

  // 4. Capô inclinado (chanfro seletivo no topo) + grade dianteira seca encostada na face frontal (x = 0,213)
  addChanfroTopo(0.072, 0.052, 0.132, 0.177, 0.0745, 0, paleta.familias[0].degraus[2], 0.0062, {
    inclinacaoTopoX: -0.08,
  });
  addSeca(0.009, 0.024, 0.054, 0.2165, 0.082, 0, paleta.familias[4].degraus[2]);

  // 5. Carroceria aberta de madeira (yBase = 0,0745, separada da cabine 0,6% H em x = 0,026..0,032)
  // Assoalho com chanfro seletivo no topo (x = [-0,162, +0,026])
  addChanfroTopo(0.188, 0.022, 0.152, -0.068, 0.0745, 0, paleta.familias[3].degraus[2], 0.0058);
  // Guardas laterais com chanfro seletivo no topo (pegam a luz)
  for (const sinal of [-1, 1]) {
    addChanfroTopo(0.188, 0.050, 0.018, -0.068, 0.0955, sinal * 0.067, paleta.familias[2].degraus[1], 0.0056);
  }
  // Tampa traseira entre as guardas (z = [-0,057, +0,057], folga 0,1% H) — chanfro seletivo no topo
  addChanfroTopo(0.018, 0.050, 0.114, -0.153, 0.0955, 0, paleta.familias[2].degraus[2], 0.0056);

  // 6. Dois caixotes de carga na carroceria (chanfro seletivo no topo)
  addChanfroTopo(0.074, 0.058, 0.082, -0.024, 0.0955, -0.008, paleta.familias[2].degraus[0], 0.0058);
  addChanfroTopo(0.058, 0.044, 0.074, -0.104, 0.0955, 0.010, paleta.familias[3].degraus[0], 0.0058);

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

  // 7. Dois faróis secos (núcleo de luz suave #FFF4D2) encostados na frente do capô (x = 0,212..0,222)
  const partesFarois = [];
  for (const fz of [-0.046, 0.046]) {
    const gFarol = criarCaixaSeca(0.010, 0.018, 0.020);
    gFarol.translate(0.217, 0.094, fz);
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
