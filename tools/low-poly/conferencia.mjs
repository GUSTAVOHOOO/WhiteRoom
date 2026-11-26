import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { codificarPngRgb } from './png.mjs';
import { linearParaSrgb, hexParaOklab, linearSrgbParaOklab, deltaEOklab } from './cor.mjs';

/** Cores oficiais de identificação da Vitrine (espelha src/scripts/quarto/vitrines/mini-mundos/tracefarm/paleta.ts:37-44) */
export const CORES_ID_VITRINE = {
  fundo: { hex: '#000000', rgb: [0, 0, 0] },
  miniMundo: { hex: '#204080', rgb: [32, 64, 128] },
  trilha: { hex: '#FF00FF', rgb: [255, 0, 255] },
  acento: { hex: '#FFFF00', rgb: [255, 255, 0] },
  passaporte: { hex: '#00AA66', rgb: [0, 170, 102] },
  base: { hex: '#404040', rgb: [64, 64, 64] },
};

/**
 * Escolhe a cor oficial do modo ID da Vitrine que nunca se confunde com as cores dominantes da peça.
 * Usa CORES_ID.passaporte (#00AA66) para objeto-símbolo e CORES_ID.miniMundo (#204080) para demais peças,
 * recorrendo a CORES_ID.trilha (#FF00FF) se alguma cor dominante (>= 5% da área) ficar perto (ΔE < 0,18).
 */
export function escolherCorIdPeca(geomInfo, ficha = {}) {
  const buckets = new Map();
  let areaTotal = 0;
  for (const f of geomInfo.facetas ?? []) {
    const ch = f.corLinear.map((v) => Math.round(v * 20)).join(',');
    const prev = buckets.get(ch) ?? { area: 0, cor: f.corLinear };
    prev.area += f.area;
    areaTotal += f.area;
    buckets.set(ch, prev);
  }
  const labsDominantes = [];
  if (areaTotal > 0) {
    for (const b of buckets.values()) {
      if (b.area / areaTotal >= 0.05) {
        labsDominantes.push(linearSrgbParaOklab(b.cor[0], b.cor[1], b.cor[2]));
      }
    }
  }
  const candidatos =
    ficha?.tipo === 'objeto-simbolo'
      ? [
          { ...CORES_ID_VITRINE.passaporte, categoria: 'passaporte' },
          { ...CORES_ID_VITRINE.trilha, categoria: 'trilha' },
          { ...CORES_ID_VITRINE.miniMundo, categoria: 'miniMundo' },
        ]
      : [
          { ...CORES_ID_VITRINE.miniMundo, categoria: 'miniMundo' },
          { ...CORES_ID_VITRINE.trilha, categoria: 'trilha' },
          { ...CORES_ID_VITRINE.passaporte, categoria: 'passaporte' },
        ];

  for (const cand of candidatos) {
    const labCand = hexParaOklab(cand.hex);
    const perto = labsDominantes.some((labP) => deltaEOklab(labCand, labP) < 0.18);
    if (!perto) return cand;
  }
  return { ...CORES_ID_VITRINE.trilha, categoria: 'trilha' };
}

/**
 * Lista oficial de conferência visual obrigatória (10 perguntas auto-contidas).
 * Cada item diz qual imagem olhar, o que é SIM, o que é NÃO e dá 1 exemplo de cada.
 * Funciona na mão de quem nunca viu o projeto (zero jargão não explicado).
 */
export const PERGUNTAS_CONFERENCIA = [
  {
    numero: 1,
    titulo: 'Silhueta reconhecível à primeira vista',
    imagem: 'silhueta-quarto-desktop-{frente,tres-quartos,lateral}.png (Painel 1)',
    sim: 'Apenas pelo contorno preto, sem legenda, quem nunca viu o projeto reconhece o objeto em pelo menos dois ângulos.',
    nao: 'Contorno genérico de bloco, bola ou clichê de banco pronto que pode ser qualquer coisa.',
    exemploSim: 'Contorno de caminhão com cabine, caçamba e rodas, ou casa com telhado de beiral largo.',
    exemploNao: 'Retângulo liso sem traço marcante ou pinheiro simétrico de 3 cones empilhados.',
    riscosCobertos: 'Forma genérica ou clichê de banco pronto',
  },
  {
    numero: 2,
    titulo: 'Base apoiada na linha do chão (y = 0) e encaixe limpo',
    imagem: 'vista-frente-cor.png, vista-tres-quartos-cor.png, vista-8-azimutes-cinza.png e vista-vitrine-cor.png (Painéis 2, 3 e 5)',
    sim: 'Rodas, pés, postes, escoras ou base encostam firme na linha vermelha y = 0 e partes vizinhas encaixam sem se atravessar (salvo peça-símbolo flutuante declarada com justificativa real, mostrada suspensa sobre o pedestal na Vitrine).',
    nao: 'Peça ou escora flutuando acima da linha y = 0, afundada no piso, partes se cruzando ou objeto-símbolo abusando de apoio flutuante sem justificativa.',
    exemploSim: 'Rodas do caminhão e sapatas da placa sentadas na linha y = 0; Passaporte flutuante suspenso sobre o pedestal.',
    exemploNao: 'Colmeia flutuando +9% H (erro-06), escora no ar ou flutuante abusivo sem justificativa em +35% H.',
    riscosCobertos: 'Base flutuando (erro-06); peças se atravessando; sabotagem de flutuante abusivo sem justificativa (+35% H)',
  },
  {
    numero: 3,
    titulo: 'Forma de natureza esculpida à mão (não tubo nem bola simétrica)',
    imagem: 'vista-8-azimutes-cinza.png (Painel 3 — 8 lados em cinza)',
    sim: 'Em peças de natureza (árvore, pedra, copa), girando os 8 lados em cinza a forma mostra planos quebrados e assimétricos como escultura de papel dobrado. Em peças fabricadas, marcar SIM.',
    nao: 'Tronco parecendo cano redondo simétrico, gomos cilíndricos iguais ou copa perfeitamente espelhada de frente e costas.',
    exemploSim: 'Ipê com tronco torcido e copas em lascas diferentes em cada lado; pedra com 1 corte plano inclinado.',
    exemploNao: 'Tubo liso simétrico (fake-r2-06c, fake-r2-06d), tronco fatiado (fake-r2-05a) ou copa espelhada (erro-08).',
    riscosCobertos: 'Tubo simétrico (fake-r2-06c, fake-r2-06d), tronco fatiado (fake-r2-05a, fake-r2-05b) e copa espelhada (erro-08)',
  },
  {
    numero: 4,
    titulo: 'Texto ou marca legível de verdade (não adorno fingindo letras)',
    imagem: 'vista-frente-cor.png e vista-frente-cinza.png (Painel 2 — Frente cor e cinza)',
    sim: 'Em placa ou objeto-símbolo com texto, as letras ou marca são legíveis tanto em cor quanto em argila cinza, no sentido certo e sem barras cruzadas. Em peças sem texto, marcar SIM.',
    nao: 'Letras espelhadas, quase invisíveis em cinza, barras cruzadas borrando a letra, ou pinos/barrinhas decorativas sem formar palavras.',
    exemploSim: 'Placa com "MEL" nítido em cor e cinza; capa "Passaporte de origem".',
    exemploNao: 'Texto espelhado (erro-07a), adorno grande sem letras (fake-r2-03b) ou 2 pinos sem texto (fake-r2-04).',
    riscosCobertos: 'Adorno sem letras (fake-r2-03b), pinos fingindo texto (fake-r2-04), texto espelhado (erro-07a)',
  },
  {
    numero: 5,
    titulo: 'Cores coerentes com o que a peça representa',
    imagem: 'vista-frente-cor.png e vista-tres-quartos-cor.png (Painel 2 — Frente e 3/4 em cor)',
    sim: 'As cores principais combinam com o material e o assunto da peça dentro da paleta oficial do Mini-mundo (madeira/mel para colmeia, pedra para rocha, folhagem para copa, etc.).',
    nao: 'Peça pintada com cor que contradiz o objeto, paleta forjada renomeando cor errada para outra família ou detalhe de cor intrusa escondido abaixo de 2%.',
    exemploSim: 'Colmeia em amarelo-mel e marrom-madeira; silo em pedra clara e aço azulado.',
    exemploNao: 'Colmeia azul-água (erro-01b), paleta forjada renomeando azul para "mel-madeira" ou detalhe azul 1,8% intruso.',
    riscosCobertos: 'Cor de família trocada (erro-01b); sabotagem de paleta forjada renomeando cor para "mel-madeira"; cor intrusa <= 2%',
  },
  {
    numero: 6,
    titulo: 'Luz concentrada em fonte real (não confete espalhado)',
    imagem: 'vista-frente-cor.png e vista-tres-quartos-cor.png (Painel 2 — Frente e 3/4 em cor)',
    sim: 'Quando a peça usa cor clara de luz, ela aparece concentrada num ponto real que emite luz (janela acesa, farol ou marca luminosa). Se a peça não usa luz, marcar SIM.',
    nao: 'Pontinhos claros pulverizados sem sentido pela superfície só para gastar a cota de luz.',
    exemploSim: 'Janela acesa da Casa do Mel ou os dois faróis do caminhão.',
    exemploNao: 'Confete de luz em 16 pontos isolados espalhados pela caixa (fake-r2-09a).',
    riscosCobertos: 'Confete de luz espalhado em pontos isolados (fake-r2-09a)',
  },
  {
    numero: 7,
    titulo: 'Fendas e aberturas embutidas de verdade (não bloco colado fora)',
    imagem: 'vista-tres-quartos-cor.png e vista-tres-quartos-cinza.png (Painel 2 — 3/4 cor e cinza)',
    sim: 'Toda fenda escura ou abertura (alvado, bica, janela recuada) entra para dentro da parede ou fica emoldurada num vão real daquele material. Sem fenda, marcar SIM.',
    nao: 'Bloco escuro saltado para fora da parede como maçaneta, ou retalho artificial de outra cor enxertado só para liberar mancha escura.',
    exemploSim: 'Fenda do alvado recuada na Colmeia; abertura escura emoldurada dentro da bica do Silo.',
    exemploNao: 'Caixa preta saltada para fora da parede ou retalho de terra numa peça de água (fake-r2-08).',
    riscosCobertos: 'Retalho artificial de família para liberar fenda escura (fake-r2-08); fresta saltada',
  },
  {
    numero: 8,
    titulo: 'Planos de cor limpos (sem dobras falsas nem granulado aleatório)',
    imagem: 'vista-tres-quartos-cor.png e vista-tres-quartos-cinza.png (Painel 2 — 3/4 cor e cinza)',
    sim: 'Cada face larga lê como plano limpo ou mancha contínua de 2–4 faces; em cinza os planos retos permanecem lisos e calmos.',
    nao: 'Face reta vincada artificialmente só para trocar de cor no meio, ou cada triângulo sorteado de cor diferente parecendo confete.',
    exemploSim: 'Paredes calmas da Casa do Mel e planos largos da Pedra R5.',
    exemploNao: 'Quadrado plano dobrado no meio só para colocar duas cores (fake-r2-02b).',
    riscosCobertos: 'Dobra falsa em plano reto para burlar variação de cor (fake-r2-02b)',
  },
  {
    numero: 9,
    titulo: 'Leitura limpa no celular (390 px sem pós) e contraste na Vitrine (cor + modo id)',
    imagem: 'vista-celular-390px.png, vista-vitrine-cor.png e vista-vitrine-id.png (Painéis 4 e 5)',
    sim: 'Na vista 390 px nenhum filete fino pisca ou vira pontinhos; na Vitrine em cor faces vizinhas se separam na sombra sem contorno e o acento fica perto do foco; no modo id a peça recorta limpa do piso e do fundo.',
    nao: 'Filetes/agulhas serrilhando ou sumindo em 390 px, faces colando na sombra ou peça se confundindo com o piso/fundo no modo id.',
    exemploSim: 'Peças da TraceFarm nítidas em 390 px e com silhueta chapada bem separada no modo id.',
    exemploNao: 'Agulha fina sumindo/serrilhando em 390 px (fake-r2-01b, erro-03b) ou sombra empastada sem leitura.',
    riscosCobertos: 'Agulha/filete serrilhando em 390 px (fake-r2-01b, erro-03b); contraste na sombra (R10) e acento (R12)',
  },
  {
    numero: 10,
    titulo: 'Originalidade e coerência entre vista de longe (Quarto) e de perto (Aproximação)',
    imagem: 'vista-quarto-vs-aproximacao.png (Painel 6 — Quarto × Aproximação lado a lado)',
    sim: 'Vista de longe (Quarto, usando a versão simplificada se existir) e de perto (Aproximação), a peça lê como o mesmo objeto autoral, sem copiar receita de outra Obra.',
    nao: 'Versão de longe vira bloco irreconhecível, perde a cor ou silhueta principal, ou repete receita pronta de outra peça.',
    exemploSim: 'Passaporte de longe com capa verde, lombada e faixa amarela batendo com o Passaporte de perto.',
    exemploNao: 'Peça detalhada de perto que vira um bloco liso ou de outra cor na vista do Quarto.',
    riscosCobertos: 'Originalidade (R19–R20) e coerência visual da versão simplificada no Quarto',
  },
];

// ============================================================================
// RASTERIZADOR RGB POR SOFTWARE (NODE PURO — LUZ OFICIAL DA VITRINE + Y=0)
// ============================================================================

const SOL_DIR = (() => {
  const v = [0.435, 0.707, 0.557];
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
})();

function clampByte(v) {
  return v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
}

function linearParaByteSrgb(v) {
  return clampByte(Math.round(linearParaSrgb(Math.max(0, Math.min(1, v))) * 255));
}

function criarCameraConferencia(alvo, raio, largura, altura, azGraus, elGraus, fatorDist = 2.65, fovGraus = 35) {
  const cam = new THREE.PerspectiveCamera(fovGraus, largura / altura, Math.max(0.002, raio * 0.02), Math.max(20, raio * 80));
  const fovRad = (fovGraus * Math.PI) / 180;
  const dist = (Math.max(raio, 0.04) * fatorDist) / Math.tan(fovRad / 2);
  const az = (azGraus * Math.PI) / 180;
  const el = (elGraus * Math.PI) / 180;
  const cosEl = Math.cos(el);
  cam.position.set(
    alvo[0] + dist * cosEl * Math.sin(az),
    alvo[1] + dist * Math.sin(el),
    alvo[2] + dist * cosEl * Math.cos(az),
  );
  cam.lookAt(alvo[0], alvo[1], alvo[2]);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const projScreen = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  return { cam, projScreen };
}

function projetar(p, m, largura, altura) {
  const x = p[0], y = p[1], z = p[2];
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w <= 1e-6) return null;
  const invW = 1 / w;
  const ndcX = (m[0] * x + m[4] * y + m[8] * z + m[12]) * invW;
  const ndcY = (m[1] * x + m[5] * y + m[9] * z + m[13]) * invW;
  const ndcZ = (m[2] * x + m[6] * y + m[10] * z + m[14]) * invW;
  return {
    x: (ndcX * 0.5 + 0.5) * largura,
    y: (0.5 - ndcY * 0.5) * altura,
    z: ndcZ,
  };
}

function edge2(ax, ay, bx, by, px, py) {
  return (px - ax) * (by - ay) - (py - ay) * (bx - ax);
}

function desenharLinha2D(rgb, w, h, x0, y0, x1, y1, corRgb, espessura = 1, alpha = 1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
  const rHalf = Math.floor(espessura / 2);
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const cx = Math.round(x0 + dx * t);
    const cy = Math.round(y0 + dy * t);
    for (let oy = -rHalf; oy <= rHalf; oy++) {
      const py = cy + oy;
      if (py < 0 || py >= h) continue;
      for (let ox = -rHalf; ox <= rHalf; ox++) {
        const px = cx + ox;
        if (px < 0 || px >= w) continue;
        const off = (py * w + px) * 3;
        rgb[off] = clampByte(rgb[off] * (1 - alpha) + corRgb[0] * alpha);
        rgb[off + 1] = clampByte(rgb[off + 1] * (1 - alpha) + corRgb[1] * alpha);
        rgb[off + 2] = clampByte(rgb[off + 2] * (1 - alpha) + corRgb[2] * alpha);
      }
    }
  }
}

function rasterizarTrianguloRgb(rgb, zBuf, w, h, p0, p1, p2, corRgb, alpha = 1, escreverZ = true, testarZ = true) {
  let area2 = edge2(p0.x, p0.y, p1.x, p1.y, p2.x, p2.y);
  if (Math.abs(area2) < 1e-6) return;
  let a = p0, b = p1, c = p2;
  if (area2 < 0) {
    b = p2;
    c = p1;
    area2 = -area2;
  }
  const invArea2 = 1 / area2;
  const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
  const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
  const rC = corRgb[0], gC = corRgb[1], bC = corRgb[2];
  const invA = 1 - alpha;

  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5;
    const row = y * w;
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      const w0 = edge2(b.x, b.y, c.x, c.y, px, py);
      if (w0 < 0) continue;
      const w1 = edge2(c.x, c.y, a.x, a.y, px, py);
      if (w1 < 0) continue;
      const w2 = edge2(a.x, a.y, b.x, b.y, px, py);
      if (w2 < 0) continue;

      const z = (w0 * a.z + w1 * b.z + w2 * c.z) * invArea2;
      if (z < -1 || z > 1) continue;
      const idx = row + x;
      if (testarZ && z >= zBuf[idx]) continue;
      if (escreverZ) zBuf[idx] = z;
      const off = idx * 3;
      if (alpha >= 0.999) {
        rgb[off] = rC;
        rgb[off + 1] = gC;
        rgb[off + 2] = bC;
      } else {
        rgb[off] = clampByte(rgb[off] * invA + rC * alpha);
        rgb[off + 1] = clampByte(rgb[off + 1] * invA + gC * alpha);
        rgb[off + 2] = clampByte(rgb[off + 2] * invA + bC * alpha);
      }
    }
  }
}

function iluminarCorLinear(corLinear, normal, modo, corIdRgb = CORES_ID_VITRINE.miniMundo.rgb) {
  if (modo === 'id') return corIdRgb; // cor oficial de identificação da Vitrine (CORES_ID)
  const base = modo === 'cinza' ? [0.60, 0.585, 0.56] : corLinear;
  const ndotl = Math.max(0, normal[0] * SOL_DIR[0] + normal[1] * SOL_DIR[1] + normal[2] * SOL_DIR[2]);
  const tHemi = 0.5 * normal[1] + 0.5;
  // Calibrado com luz.ts (sol quente #fffaf2 + hemisférica céu branco / sombra azulada #afc4dc)
  const dirR = 1.00 * ndotl * 0.72;
  const dirG = 0.98 * ndotl * 0.72;
  const dirB = 0.94 * ndotl * 0.72;
  const hR = (0.43 + (1.00 - 0.43) * tHemi) * 0.52;
  const hG = (0.55 + (1.00 - 0.55) * tHemi) * 0.52;
  const hB = (0.72 + (1.00 - 0.72) * tHemi) * 0.52;
  return [
    linearParaByteSrgb(base[0] * (dirR + hR)),
    linearParaByteSrgb(base[1] * (dirG + hG)),
    linearParaByteSrgb(base[2] * (dirB + hB)),
  ];
}

function downsample2x(rgbHi, wOut, hOut) {
  const wHi = wOut * 2;
  const out = new Uint8Array(wOut * hOut * 3);
  for (let y = 0; y < hOut; y++) {
    const y0 = y * 2 * wHi;
    const y1 = (y * 2 + 1) * wHi;
    for (let x = 0; x < wOut; x++) {
      const i00 = (y0 + x * 2) * 3;
      const i10 = i00 + 3;
      const i01 = (y1 + x * 2) * 3;
      const i11 = i01 + 3;
      const dst = (y * wOut + x) * 3;
      out[dst] = (rgbHi[i00] + rgbHi[i10] + rgbHi[i01] + rgbHi[i11] + 2) >> 2;
      out[dst + 1] = (rgbHi[i00 + 1] + rgbHi[i10 + 1] + rgbHi[i01 + 1] + rgbHi[i11 + 1] + 2) >> 2;
      out[dst + 2] = (rgbHi[i00 + 2] + rgbHi[i10 + 2] + rgbHi[i01 + 2] + rgbHi[i11 + 2] + 2) >> 2;
    }
  }
  return out;
}

/**
 * Renderiza uma vista da peça em RGB 8-bit em Node puro.
 */
export function renderizarVistaRgb(geomInfo, opcoes = {}) {
  const wOut = opcoes.largura ?? 400;
  const hOut = opcoes.altura ?? 320;
  const ss = opcoes.supersample ?? 2; // 1 = sem antisserrilhado (para vista 390 px celular!)
  const w = wOut * ss;
  const h = hOut * ss;
  const modo = opcoes.modo ?? 'cor'; // 'cor' | 'cinza' | 'id' | 'vitrine'
  const azGraus = opcoes.azimuteGraus ?? 28;
  const elGraus = opcoes.elevacaoGraus ?? 18;
  const fatorDist = opcoes.fatorDist ?? 1.45;
  const linhaChaoY0 = opcoes.linhaChaoY0 ?? (modo !== 'id');
  const alturaH = opcoes.alturaH ?? 1.0;
  const apoio = opcoes.apoio ?? 'chao';
  const corIdRgb = opcoes.corIdRgb ?? CORES_ID_VITRINE.miniMundo.rgb;
  const desenharPedestal = opcoes.desenharPedestal ?? (modo === 'vitrine' || modo === 'id');

  const box = geomInfo.caixaMundo;
  const cx = box.centro[0];
  const cz = box.centro[2];
  // Para peça flutuante declarada (ex.: Passaporte), o pedestal fica ABAIXO da peça com folga real (nunca engole o livro!)
  const yPedestalTopo = apoio === 'flutuante' ? Math.min(0, box.min[1] - 0.08 * alturaH) : 0;
  const espPedestal = 0.045 * alturaH;
  // Enquadramento inclui y=0 (e o pedestal abaixo de peça flutuante) para que flutuação apareça claramente!
  const yMinBase = modo === 'vitrine' || modo === 'id' ? yPedestalTopo - espPedestal : Math.min(0, box.min[1]);
  const yMinEnq = Math.min(0, box.min[1], yMinBase);
  const yMaxEnq = Math.max(0.05 * alturaH, box.max[1]);
  const cy = opcoes.alvoY ?? (yMinEnq + yMaxEnq) * 0.5;
  const tamX = Math.max(box.tamanho[0], 0.04 * alturaH);
  const tamY = Math.max(yMaxEnq - yMinEnq, 0.04 * alturaH);
  const tamZ = Math.max(box.tamanho[2], 0.04 * alturaH);
  const raio = opcoes.raioFixo ?? Math.hypot(tamX, tamY, tamZ) * 0.52;

  const { projScreen } = criarCameraConferencia([cx, cy, cz], raio, w, h, azGraus, elGraus, fatorDist, 35);
  const m = projScreen.elements;

  const rgb = new Uint8Array(w * h * 3);
  const zBuf = new Float32Array(w * h).fill(Infinity);
  const fundo = modo === 'id' ? CORES_ID_VITRINE.fundo.rgb : [250, 249, 247]; // #faf9f7 galeria / #000000 id
  for (let i = 0; i < w * h; i++) {
    rgb[i * 3] = fundo[0];
    rgb[i * 3 + 1] = fundo[1];
    rgb[i * 3 + 2] = fundo[2];
  }

  // Pedestal/piso da Vitrine (em modo vitrine ou id)
  if (desenharPedestal) {
    const rBase = Math.max(raio * 1.45, 0.25 * alturaH);
    const y0 = yPedestalTopo;
    const y1 = y0 - espPedestal;
    const pTop = [
      [cx - rBase, y0, cz - rBase],
      [cx + rBase, y0, cz - rBase],
      [cx + rBase, y0, cz + rBase],
      [cx - rBase, y0, cz + rBase],
    ];
    const pBot = [
      [cx - rBase, y1, cz - rBase],
      [cx + rBase, y1, cz - rBase],
      [cx + rBase, y1, cz + rBase],
      [cx - rBase, y1, cz + rBase],
    ];
    const corTopo = modo === 'id' ? CORES_ID_VITRINE.base.rgb : [238, 235, 229];
    const corLado = modo === 'id' ? [48, 48, 48] : [220, 216, 208];
    const quads = [
      { pts: [pTop[0], pTop[1], pTop[2], pTop[3]], cor: corTopo },
      { pts: [pTop[3], pTop[2], pBot[2], pBot[3]], cor: corLado },
      { pts: [pTop[2], pTop[1], pBot[1], pBot[2]], cor: corLado },
      { pts: [pTop[0], pTop[3], pBot[3], pBot[0]], cor: corLado },
      { pts: [pTop[1], pTop[0], pBot[0], pBot[1]], cor: corLado },
    ];
    for (const q of quads) {
      const q0 = projetar(q.pts[0], m, w, h);
      const q1 = projetar(q.pts[1], m, w, h);
      const q2 = projetar(q.pts[2], m, w, h);
      const q3 = projetar(q.pts[3], m, w, h);
      if (q0 && q1 && q2 && q3) {
        rasterizarTrianguloRgb(rgb, zBuf, w, h, q0, q1, q2, q.cor, 1, true, true);
        rasterizarTrianguloRgb(rgb, zBuf, w, h, q0, q2, q3, q.cor, 1, true, true);
      }
    }
  }

  // Sombra projetada no plano de apoio (y = 0 ou topo do pedestal sob peça flutuante)
  if (modo !== 'id') {
    const mascaraSombra = new Uint8Array(w * h);
    const sx = SOL_DIR[0] / SOL_DIR[1];
    const sz = SOL_DIR[2] / SOL_DIR[1];
    const ySombra = modo === 'vitrine' ? yPedestalTopo : 0;
    const projSombra = (pt) => {
      const yy = Math.max(0, pt[1] - ySombra);
      return [pt[0] - yy * sx, ySombra + 0.0002, pt[2] - yy * sz];
    };
    for (const tri of geomInfo.triangulosMundo) {
      if (tri.degenerado) continue;
      const p0 = projetar(projSombra(tri.pontos[0]), m, w, h);
      const p1 = projetar(projSombra(tri.pontos[1]), m, w, h);
      const p2 = projetar(projSombra(tri.pontos[2]), m, w, h);
      if (!p0 || !p1 || !p2) continue;
      let area2 = edge2(p0.x, p0.y, p1.x, p1.y, p2.x, p2.y);
      if (Math.abs(area2) < 1e-6) continue;
      let a = p0, b = p1, c = p2;
      if (area2 < 0) { b = p2; c = p1; area2 = -area2; }
      const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
      const maxX = Math.min(w - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
      const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
      const maxY = Math.min(h - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
      for (let y = minY; y <= maxY; y++) {
        const py = y + 0.5;
        const row = y * w;
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5;
          if (edge2(b.x, b.y, c.x, c.y, px, py) < 0) continue;
          if (edge2(c.x, c.y, a.x, a.y, px, py) < 0) continue;
          if (edge2(a.x, a.y, b.x, b.y, px, py) < 0) continue;
          mascaraSombra[row + x] = 1;
        }
      }
    }
    const corSombra = [74, 100, 130]; // #4a6482 (Regra 13 — sombra com matiz azulado)
    const op = modo === 'cinza' ? 0.17 : 0.14;
    for (let i = 0; i < w * h; i++) {
      if (!mascaraSombra[i]) continue;
      const off = i * 3;
      rgb[off] = clampByte(rgb[off] * (1 - op) + corSombra[0] * op);
      rgb[off + 1] = clampByte(rgb[off + 1] * (1 - op) + corSombra[1] * op);
      rgb[off + 2] = clampByte(rgb[off + 2] * (1 - op) + corSombra[2] * op);
    }
  }

  // Linha de referência do chão y = 0 (atrás da peça, visível nas laterais e sob peça flutuante)
  if (linhaChaoY0) {
    const span = Math.max(raio * 1.45, 0.25 * alturaH);
    const pEsq = projetar([cx - span, 0, cz], m, w, h);
    const pDir = projetar([cx + span, 0, cz], m, w, h);
    const pTras = projetar([cx, 0, cz - span], m, w, h);
    const pFrente = projetar([cx, 0, cz + span], m, w, h);
    if (pEsq && pDir) desenharLinha2D(rgb, w, h, pEsq.x, pEsq.y, pDir.x, pDir.y, [196, 72, 52], ss, 0.72);
    if (pTras && pFrente) desenharLinha2D(rgb, w, h, pTras.x, pTras.y, pFrente.x, pFrente.y, [196, 72, 52], ss, 0.45);
  }

  // Rasteriza triângulos da peça com z-buffer
  const modoCor = modo === 'vitrine' ? 'cor' : modo;
  for (const tri of geomInfo.triangulosMundo) {
    if (tri.degenerado) continue;
    const p0 = projetar(tri.pontos[0], m, w, h);
    const p1 = projetar(tri.pontos[1], m, w, h);
    const p2 = projetar(tri.pontos[2], m, w, h);
    if (!p0 || !p1 || !p2) continue;
    const corRgb = iluminarCorLinear(tri.corLinear, tri.normal, modoCor, corIdRgb);
    rasterizarTrianguloRgb(rgb, zBuf, w, h, p0, p1, p2, corRgb, 1, true, true);
  }

  // Marcadores curtos de y = 0 nas bordas do quadro para leitura instantânea
  if (linhaChaoY0) {
    const pY0 = projetar([cx, 0, cz], m, w, h);
    if (pY0 && pY0.y >= 4 && pY0.y <= h - 4) {
      desenharLinha2D(rgb, w, h, 4 * ss, pY0.y, 18 * ss, pY0.y, [196, 72, 52], ss, 0.85);
      desenharLinha2D(rgb, w, h, w - 18 * ss, pY0.y, w - 4 * ss, pY0.y, [196, 72, 52], ss, 0.85);
    }
  }

  const finalRgb = ss === 2 ? downsample2x(rgb, wOut, hOut) : rgb;
  return codificarPngRgb(wOut, hOut, finalRgb);
}

function escaparXml(txt) {
  return String(txt ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function quebrarLinhas(texto, maxChars) {
  const palavras = String(texto).split(/\s+/);
  const linhas = [];
  let atual = '';
  for (const p of palavras) {
    if (!atual) {
      atual = p;
    } else if (atual.length + 1 + p.length <= maxChars) {
      atual += ' ' + p;
    } else {
      linhas.push(atual);
      atual = p;
    }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/**
 * Formata as 10 perguntas auto-contidas em Markdown para a pasta da peça.
 */
export function formatarConferenciaMarkdown(rel) {
  const linhas = [];
  linhas.push(`# Conferência visual obrigatória — ${rel.ficha?.nome ?? rel.modulo}`);
  linhas.push('');
  linhas.push(`- **Veredito automático do gate:** \`${rel.veredito}\``);
  linhas.push(`- **Peça:** \`${rel.ficha?.id ?? 'n/a'}\` · tipo \`${rel.ficha?.tipo ?? 'n/a'}\` · categoria \`${rel.ficha?.categoria ?? 'n/a'}\``);
  if (rel.ficha?.familiasCor?.length) {
    linhas.push(`- **Famílias de cor declaradas:** ${rel.ficha.familiasCor.join(', ')}`);
  }
  linhas.push(`- **Folha consolidada:** \`folha-conferencia.png\``);
  linhas.push('');
  linhas.push('> **Como usar:** esta lista funciona sem conhecer o projeto. Abra `folha-conferencia.png` (ou cada arquivo indicado) e responda **SIM** ou **NÃO** às 10 perguntas abaixo. A peça só avança com **10/10 SIM**.');
  linhas.push('');

  for (const q of PERGUNTAS_CONFERENCIA) {
    linhas.push(`## ${q.numero}. ${q.titulo}`);
    linhas.push(`- **Olhar:** \`${q.imagem}\``);
    linhas.push(`- **SIM:** ${q.sim} *(Ex.: ${q.exemploSim})*`);
    linhas.push(`- **NÃO:** ${q.nao} *(Ex.: ${q.exemploNao})*`);
    linhas.push(`- **Resposta:** [ ] SIM · [ ] NÃO`);
    linhas.push('');
  }
  return linhas.join('\n');
}

/**
 * Gera em `pastaSaida` TODAS as vistas pedidas pelas 10 perguntas + `folha-conferencia.png`
 * + `conferencia-visual.md`. Retorna lista de arquivos gerados.
 */
export async function gerarPacoteConferencia(geomInfo, relatorio, pastaSaida, opcoes = {}) {
  const { default: sharp } = await import('sharp');
  const dirAbs = path.resolve(pastaSaida);
  fs.mkdirSync(dirAbs, { recursive: true });
  const alturaH = relatorio.ficha?.alturaH ?? 1.0;
  const apoio = relatorio.ficha?.apoio ?? 'chao';
  const corId = escolherCorIdPeca(geomInfo, relatorio.ficha);
  const geomSimp = opcoes.geomSimp ?? null;

  const gravar = (nome, buf) => {
    fs.writeFileSync(path.join(dirAbs, nome), buf);
    return { arquivo: nome, buffer: buf };
  };

  // 1) Frente e 3/4 em cor e cinza (com linha do chão y = 0)
  const bufFrenteCor = renderizarVistaRgb(geomInfo, { largura: 420, altura: 340, modo: 'cor', azimuteGraus: 0, elevacaoGraus: 14, alturaH, apoio });
  const bufFrenteCinza = renderizarVistaRgb(geomInfo, { largura: 420, altura: 340, modo: 'cinza', azimuteGraus: 0, elevacaoGraus: 14, alturaH, apoio });
  const buf34Cor = renderizarVistaRgb(geomInfo, { largura: 420, altura: 340, modo: 'cor', azimuteGraus: 32, elevacaoGraus: 18, alturaH, apoio });
  const buf34Cinza = renderizarVistaRgb(geomInfo, { largura: 420, altura: 340, modo: 'cinza', azimuteGraus: 32, elevacaoGraus: 18, alturaH, apoio });

  gravar('vista-frente-cor.png', bufFrenteCor);
  gravar('vista-frente-cinza.png', bufFrenteCinza);
  gravar('vista-tres-quartos-cor.png', buf34Cor);
  gravar('vista-tres-quartos-cinza.png', buf34Cinza);

  // 2) 8 azimutes em argila cinza (0°, 45°, 90°, 135°, 180°, 225°, 270°, 315°) com linha y = 0
  const azs = [0, 45, 90, 135, 180, 225, 270, 315];
  const cw8 = 210, ch8 = 180;
  const cells8 = [];
  for (let i = 0; i < azs.length; i++) {
    const b = renderizarVistaRgb(geomInfo, {
      largura: cw8,
      altura: ch8,
      modo: 'cinza',
      azimuteGraus: azs[i],
      elevacaoGraus: 18,
      alturaH,
      apoio,
    });
    cells8.push({ input: b, left: i * cw8, top: 26 });
  }
  const svgAz = Buffer.from(
    `<svg width="${cw8 * 8}" height="26" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#ece9e2"/>
      ${azs.map((a, i) => `<text x="${i * cw8 + cw8 / 2}" y="18" text-anchor="middle" font-family="Segoe UI, Arial" font-size="13" font-weight="600" fill="#2b2b2b">${a}° (cinza · y=0)</text>`).join('')}
    </svg>`,
  );
  const buf8Az = await sharp({
    create: { width: cw8 * 8, height: ch8 + 26, channels: 4, background: '#faf9f7' },
  })
    .composite([{ input: svgAz, left: 0, top: 0 }, ...cells8])
    .png()
    .toBuffer();
  gravar('vista-8-azimutes-cinza.png', buf8Az);

  // 3) Celular 390 px SEM pós-processamento nem supersampling (1× bruto, embutida 1:1 na folha sem redução!)
  const celW = 390;
  const celH = 310; // altura oficial H ≈ 310 px no celular 390 px
  const bufCel390 = renderizarVistaRgb(geomInfo, {
    largura: celW,
    altura: celH,
    supersample: 1,
    modo: 'cor',
    azimuteGraus: 12,
    elevacaoGraus: 16,
    fatorDist: 1.50,
    linhaChaoY0: apoio !== 'flutuante',
    alturaH,
    apoio,
  });
  gravar('vista-celular-390px.png', bufCel390);

  // 4) Vitrine em cor e modo id (mesma câmera a 12°; pedestal abaixo de peça flutuante; cor oficial CORES_ID)
  const bufVitCor = renderizarVistaRgb(geomInfo, {
    largura: 420,
    altura: 340,
    modo: 'vitrine',
    azimuteGraus: 12,
    elevacaoGraus: 16,
    fatorDist: 1.65,
    linhaChaoY0: apoio !== 'flutuante',
    alturaH,
    apoio,
  });
  const bufVitId = renderizarVistaRgb(geomInfo, {
    largura: 420,
    altura: 340,
    supersample: 1,
    modo: 'id',
    azimuteGraus: 12,
    elevacaoGraus: 16,
    fatorDist: 1.65,
    linhaChaoY0: false,
    alturaH,
    apoio,
    corIdRgb: corId.rgb,
  });
  gravar('vista-vitrine-cor.png', bufVitCor);
  gravar('vista-vitrine-id.png', bufVitId);

  // 5) Quarto (usando simplificada se existir, vista mais distante) × Aproximação lado a lado
  const geomQuarto = geomSimp ?? geomInfo;
  const bufQuarto = renderizarVistaRgb(geomQuarto, {
    largura: 420,
    altura: 340,
    modo: 'cor',
    azimuteGraus: 12,
    elevacaoGraus: 18,
    fatorDist: 2.85,
    linhaChaoY0: apoio !== 'flutuante',
    alturaH,
    apoio,
  });
  const bufAprox = renderizarVistaRgb(geomInfo, {
    largura: 420,
    altura: 340,
    modo: 'cor',
    azimuteGraus: 12,
    elevacaoGraus: 16,
    fatorDist: 1.38,
    linhaChaoY0: apoio !== 'flutuante',
    alturaH,
    apoio,
  });
  const svgQA = Buffer.from(
    `<svg width="840" height="26" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#ece9e2"/>
      <text x="210" y="18" text-anchor="middle" font-family="Segoe UI, Arial" font-size="13" font-weight="600" fill="#2b2b2b">Quarto (longe${geomSimp ? ' · simplificada' : ''})</text>
      <text x="630" y="18" text-anchor="middle" font-family="Segoe UI, Arial" font-size="13" font-weight="600" fill="#2b2b2b">Aproximação (perto · completa)</text>
    </svg>`,
  );
  const bufQA = await sharp({
    create: { width: 840, height: 366, channels: 4, background: '#faf9f7' },
  })
    .composite([
      { input: svgQA, left: 0, top: 0 },
      { input: bufQuarto, left: 0, top: 26 },
      { input: bufAprox, left: 420, top: 26 },
    ])
    .png()
    .toBuffer();
  gravar('vista-quarto-vs-aproximacao.png', bufQA);

  // 6) Montagem da FOLHA ÚNICA POR PEÇA (`folha-conferencia.png`) com todas as vistas + as 10 perguntas numeradas embaixo
  const W = 1680;
  const headerH = 82;
  const row1Y = headerH + 12; // Painel 1 (3 silhuetas) + Painel 2 (Frente/3/4 cor e cinza)
  const row2Y = row1Y + 382; // Painel 3 (8 azimutes em cinza — largura total 1680)
  const row3Y = row2Y + 236; // Painel 4 (390x310 1:1!) + Painel 5 (Vitrine cor + id) + Painel 6 (Quarto vs Aproximação)
  const row3H = 382;
  const qStartY = row3Y + row3H + 16;

  // Renderiza as 3 silhuetas do Quarto em miniatura para o Painel 1 (reaproveitando buffers do gate se disponíveis)
  const silNomes = [
    ['silhueta-quarto-desktop-frente.png', 'Frente'],
    ['silhueta-quarto-desktop-tres-quartos.png', '3/4'],
    ['silhueta-quarto-desktop-lateral.png', 'Lateral'],
  ];
  const silBufs = [];
  for (const [arq] of silNomes) {
    const found = (relatorio.silhuetasPng ?? []).find((s) => s.arquivo === arq);
    if (found?.buffer) {
      silBufs.push(await sharp(found.buffer).resize(176, 160, { fit: 'contain', background: '#ffffff' }).png().toBuffer());
    } else if (fs.existsSync(path.join(dirAbs, arq))) {
      silBufs.push(await sharp(path.join(dirAbs, arq)).resize(176, 160, { fit: 'contain', background: '#ffffff' }).png().toBuffer());
    }
  }

  // Redimensiona vistas de Painel 2 e 6; Painel 4 usa bufCel390 1:1 (ZERO resize!) e Painel 5 ID renderiza nativo 292×260!
  const pFCor = await sharp(bufFrenteCor).resize(272, 220).png().toBuffer();
  const pFCin = await sharp(bufFrenteCinza).resize(272, 220).png().toBuffer();
  const p34Cor = await sharp(buf34Cor).resize(272, 220).png().toBuffer();
  const p34Cin = await sharp(buf34Cinza).resize(272, 220).png().toBuffer();

  const pCel = bufCel390; // EXATO 390×310 sem redução nem vizinho mais próximo!
  const pVCor = await sharp(bufVitCor).resize(292, 260).png().toBuffer();
  const pVId = renderizarVistaRgb(geomInfo, {
    largura: 292,
    altura: 260,
    supersample: 1,
    modo: 'id',
    azimuteGraus: 12,
    elevacaoGraus: 16,
    fatorDist: 1.65,
    linhaChaoY0: false,
    alturaH,
    apoio,
    corIdRgb: corId.rgb,
  });
  const pQuarto = await sharp(bufQuarto).resize(292, 260).png().toBuffer();
  const pAprox = await sharp(bufAprox).resize(292, 260).png().toBuffer();

  // Monta bloco SVG das 10 perguntas numeradas em 2 colunas (5 à esquerda, 5 à direita)
  const colW = 808;
  const qColBlocks = [[], []];
  for (let i = 0; i < PERGUNTAS_CONFERENCIA.length; i++) {
    const q = PERGUNTAS_CONFERENCIA[i];
    const col = i < 5 ? 0 : 1;
    const linSim = quebrarLinhas(`SIM: ${q.sim} (Ex.: ${q.exemploSim})`, 96);
    const linNao = quebrarLinhas(`NÃO: ${q.nao} (Ex.: ${q.exemploNao})`, 96);
    qColBlocks[col].push({ q, linSim, linNao });
  }

  const calcColH = (items) =>
    items.reduce((acc, it) => acc + 46 + (it.linSim.length + it.linNao.length) * 16 + 18, 0);
  const perguntasH = Math.max(calcColH(qColBlocks[0]), calcColH(qColBlocks[1])) + 64;
  const H_TOTAL = qStartY + perguntasH + 24;

  const ficha = relatorio.ficha ?? {};
  const regraTri = (relatorio.regras ?? []).find((r) => r.id === 'triangulos-e-desenho');
  const regraApoio = (relatorio.regras ?? []).find((r) => r.id === 'apoio-chao');
  const badgeCor = relatorio.veredito === 'PASS' ? '#27553b' : '#b42318';

  const svgPerguntasParts = [];
  for (let col = 0; col < 2; col++) {
    const baseX = 20 + col * (colW + 24);
    let curY = qStartY + 46;
    for (const it of qColBlocks[col]) {
      const boxH = 44 + (it.linSim.length + it.linNao.length) * 16 + 10;
      svgPerguntasParts.push(
        `<rect x="${baseX}" y="${curY}" width="${colW}" height="${boxH}" rx="6" fill="#ffffff" stroke="#d9d4cb"/>`,
      );
      svgPerguntasParts.push(
        `<text x="${baseX + 12}" y="${curY + 20}" font-family="Segoe UI, Arial" font-size="14" font-weight="700" fill="#181818">${it.q.numero}. ${escaparXml(it.q.titulo)}   [ ] SIM   [ ] NÃO</text>`,
      );
      svgPerguntasParts.push(
        `<text x="${baseX + 12}" y="${curY + 36}" font-family="Segoe UI, Arial" font-size="12" fill="#5b574f">Olhar: ${escaparXml(it.q.imagem)}</text>`,
      );
      let ty = curY + 54;
      for (const l of it.linSim) {
        svgPerguntasParts.push(
          `<text x="${baseX + 12}" y="${ty}" font-family="Segoe UI, Arial" font-size="12" fill="#1e5631">${escaparXml(l)}</text>`,
        );
        ty += 16;
      }
      for (const l of it.linNao) {
        svgPerguntasParts.push(
          `<text x="${baseX + 12}" y="${ty}" font-family="Segoe UI, Arial" font-size="12" fill="#8b261d">${escaparXml(l)}</text>`,
        );
        ty += 16;
      }
      curY += boxH + 10;
    }
  }

  const svgChrome = Buffer.from(
    `<svg width="${W}" height="${H_TOTAL}" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#f5f3ee"/>
      <!-- Cabeçalho -->
      <rect x="0" y="0" width="${W}" height="${headerH}" fill="#eae6dd"/>
      <text x="24" y="34" font-family="Segoe UI, Arial" font-size="24" font-weight="700" fill="#191919">Folha de Conferência Visual — ${escaparXml(ficha.nome ?? relatorio.modulo)}</text>
      <text x="24" y="60" font-family="Segoe UI, Arial" font-size="14" fill="#46433d">ID: ${escaparXml(ficha.id ?? '')} · Tipo: ${escaparXml(ficha.tipo ?? '')} (${escaparXml(ficha.categoria ?? '')}) · ${escaparXml(regraTri?.medido ?? '')} · ${escaparXml(regraApoio?.medido ?? '')} · Linha vermelha = chão y=0</text>
      <rect x="${W - 180}" y="18" width="156" height="44" rx="8" fill="${badgeCor}"/>
      <text x="${W - 102}" y="47" text-anchor="middle" font-family="Segoe UI, Arial" font-size="20" font-weight="700" fill="#ffffff">GATE: ${escaparXml(relatorio.veredito)}</text>

      <!-- Molduras dos painéis -->
      <rect x="16" y="${row1Y}" width="546" height="368" rx="6" fill="#ffffff" stroke="#d5d0c7"/>
      <text x="28" y="${row1Y + 24}" font-family="Segoe UI, Arial" font-size="14" font-weight="700" fill="#222">Painel 1 — Silhuetas em Preto (Quarto · Frente / 3/4 / Lateral)</text>

      <rect x="576" y="${row1Y}" width="1088" height="368" rx="6" fill="#ffffff" stroke="#d5d0c7"/>
      <text x="588" y="${row1Y + 24}" font-family="Segoe UI, Arial" font-size="14" font-weight="700" fill="#222">Painel 2 — Frente e 3/4 em Cor e Argila Cinza (com linha do chão y = 0)</text>
      <text x="720" y="${row1Y + 276}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="12" fill="#444">Frente (Cor)</text>
      <text x="992" y="${row1Y + 276}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="12" fill="#444">Frente (Cinza)</text>
      <text x="1264" y="${row1Y + 276}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="12" fill="#444">3/4 (Cor)</text>
      <text x="1536" y="${row1Y + 276}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="12" fill="#444">3/4 (Cinza)</text>
      <text x="596" y="${row1Y + 320}" font-family="Segoe UI, Arial" font-size="12" fill="#555">Famílias declaradas: ${escaparXml((ficha.familiasCor ?? []).join(', ') || 'não declaradas')}</text>
      <text x="596" y="${row1Y + 342}" font-family="Segoe UI, Arial" font-size="12" fill="#555">Frase mínima: ${escaparXml(ficha.fraseMinima ?? '')}</text>

      <rect x="0" y="${row2Y}" width="${W}" height="222" fill="#ffffff" stroke="#d5d0c7"/>
      <text x="20" y="${row2Y + 18}" font-family="Segoe UI, Arial" font-size="14" font-weight="700" fill="#222">Painel 3 — 8 Azimutes em Argila Cinza (0° a 315° · linha vermelha y = 0)</text>

      <rect x="16" y="${row3Y}" width="414" height="${row3H}" rx="6" fill="#ffffff" stroke="#d5d0c7"/>
      <text x="28" y="${row3Y + 24}" font-family="Segoe UI, Arial" font-size="14" font-weight="700" fill="#222">Painel 4 — Celular 390×310 px (1:1 sem pós)</text>

      <rect x="442" y="${row3Y}" width="606" height="${row3H}" rx="6" fill="#ffffff" stroke="#d5d0c7"/>
      <text x="454" y="${row3Y + 24}" font-family="Segoe UI, Arial" font-size="14" font-weight="700" fill="#222">Painel 5 — Vitrine em Cor e Modo ID (12° · ${escaparXml(corId.hex)})</text>
      <text x="598" y="${row3Y + 332}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="12" fill="#444">Vitrine (Cor · luz oficial${apoio === 'flutuante' ? ' · suspensa' : ''})</text>
      <text x="896" y="${row3Y + 332}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="12" fill="#444">Vitrine (Modo ID · peça ${escaparXml(corId.hex)} · base #404040)</text>

      <rect x="1060" y="${row3Y}" width="604" height="${row3H}" rx="6" fill="#ffffff" stroke="#d5d0c7"/>
      <text x="1072" y="${row3Y + 24}" font-family="Segoe UI, Arial" font-size="14" font-weight="700" fill="#222">Painel 6 — Quarto (Longe) × Aproximação (Perto)</text>
      <text x="1216" y="${row3Y + 332}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="12" fill="#444">Quarto${geomSimp ? ' (Simplificada)' : ''}</text>
      <text x="1512" y="${row3Y + 332}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="12" fill="#444">Aproximação (Completa)</text>

      <!-- Seção das 10 perguntas numeradas -->
      <text x="20" y="${qStartY + 28}" font-family="Segoe UI, Arial" font-size="18" font-weight="700" fill="#181818">Lista de Conferência Visual Obrigatória (10 perguntas auto-contidas — exige 10/10 SIM)</text>
      ${svgPerguntasParts.join('\n')}
    </svg>`,
  );

  const celLeft = 28;
  const celTop = row3Y + 46;
  const camadas = [{ input: svgChrome, left: 0, top: 0 }];
  for (let i = 0; i < silBufs.length; i++) {
    camadas.push({ input: silBufs[i], left: 22 + i * 178, top: row1Y + 96 });
  }
  camadas.push(
    { input: pFCor, left: 584, top: row1Y + 38 },
    { input: pFCin, left: 856, top: row1Y + 38 },
    { input: p34Cor, left: 1128, top: row1Y + 38 },
    { input: p34Cin, left: 1400, top: row1Y + 38 },
    { input: buf8Az, left: 0, top: row2Y + 22 },
    { input: pCel, left: celLeft, top: celTop },
    { input: pVCor, left: 452, top: row3Y + 46 },
    { input: pVId, left: 750, top: row3Y + 46 },
    { input: pQuarto, left: 1070, top: row3Y + 46 },
    { input: pAprox, left: 1366, top: row3Y + 46 },
  );

  const bufFolha = await sharp({
    create: { width: W, height: H_TOTAL, channels: 4, background: '#f5f3ee' },
  })
    .composite(camadas)
    .png()
    .toBuffer();

  gravar('folha-conferencia.png', bufFolha);
  const mdConf = formatarConferenciaMarkdown(relatorio);
  fs.writeFileSync(path.join(dirAbs, 'conferencia-visual.md'), mdConf, 'utf8');

  return {
    pasta: dirAbs,
    corIdUsada: corId,
    posicaoPainelCelular390: { left: celLeft, top: celTop, width: celW, height: celH },
    arquivos: [
      'vista-frente-cor.png',
      'vista-frente-cinza.png',
      'vista-tres-quartos-cor.png',
      'vista-tres-quartos-cinza.png',
      'vista-8-azimutes-cinza.png',
      'vista-celular-390px.png',
      'vista-vitrine-cor.png',
      'vista-vitrine-id.png',
      'vista-quarto-vs-aproximacao.png',
      'folha-conferencia.png',
      'conferencia-visual.md',
    ],
  };
}
