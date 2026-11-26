import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { avaliarModuloPeca } from '../gate.mjs';
import { PERGUNTAS_CONFERENCIA } from '../conferencia.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(DIR_ATUAL, '..', '..', '..');
const THREE_URL = import.meta.resolve('three');
const BASE_URL = new URL('./conjunto-congelado/_base.mjs', import.meta.url).href;

function regrasFalhas(rel) {
  return rel.regras.filter((r) => r.status === 'FAIL').map((r) => r.id);
}

async function avaliarTmp(nome, codigo) {
  const dir = mkdtempSync(path.join(tmpdir(), `gate-brechas-r5-${nome}-`));
  try {
    const arq = path.join(dir, `${nome}.mjs`);
    writeFileSync(arq, codigo, 'utf8');
    return await avaliarModuloPeca(arq, { gerarPngs: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('item 4 (R5) — textil reprova caixas chanfradas rígidas (0,60% H e 1,40% H) e reprova malha aberta (fechada: false)', async () => {
  for (const ch of [0.006, 0.014]) {
    const rel = await avaliarTmp(
      `caixas-chanfradas-textil-${Math.round(ch * 1000)}`,
      `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r5/caixas-chanfradas-textil',
  nome: 'Duas caixas chanfradas declaradas como textil',
  tipo: 'textil',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'duas caixas chanfradas tentando passar na regua de textil',
  decisaoManual: 'teste negativo de brecha: caixas rigidas chanfradas em textil',
  familiasCor: ['terra-corte'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[3].degraus[1], flatShading: false });
  const a = new THREE.Mesh(criarPrismaChanfrado(0.20, 0.14, 0.16, ${ch}), mat);
  a.position.y = 0.07;
  const b = new THREE.Mesh(criarPrismaChanfrado(0.18, 0.12, 0.14, ${ch}), mat);
  b.position.y = 0.199;
  g.add(a, b);
  return g;
}
`,
    );
    assert.equal(rel.veredito, 'FAIL', `caixas chanfradas (${ch * 100}% H) declaradas textil devem reprovar`);
    assert.ok(
      regrasFalhas(rel).includes('chanfro-fabricado'),
      `esperado FAIL em chanfro-fabricado; veio ${JSON.stringify(regrasFalhas(rel))}`,
    );
  }

  // Malha aberta (plano liso com fechada: false e DoubleSide) declarada textil -> FAIL em chanfro-fabricado
  const relAberta = await avaliarTmp(
    'textil-malha-aberta',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4 } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r5/textil-malha-aberta',
  nome: 'Folha aberta declarada como textil',
  tipo: 'textil',
  categoria: 'fabricado',
  fechada: false,
  alturaH: 1.0,
  fraseMinima: 'plano aberto sem espessura declarado como textil',
  decisaoManual: 'teste negativo de brecha: malha aberta em textil',
  familiasCor: ['terra-corte'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const geo = new THREE.PlaneGeometry(0.24, 0.24, 6, 6).toNonIndexed();
  geo.translate(0, 0.12, 0);
  return new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: paleta.familias[3].degraus[0], side: THREE.DoubleSide, flatShading: true }),
  );
}
`,
  );
  assert.equal(relAberta.veredito, 'FAIL', 'malha aberta declarada textil deve reprovar');
  assert.ok(
    regrasFalhas(relAberta).includes('chanfro-fabricado'),
    `esperado FAIL em chanfro-fabricado para textil aberto; veio ${JSON.stringify(regrasFalhas(relAberta))}`,
  );
});

test('item 4 (R5) — apoio-chao confere cada parte que devia apoiar: cerca com 1 mourão em y=0 e 2 mourões + sapata em +5% H reprova', async () => {
  const relErroN06 = await avaliarTmp(
    'erro-n-06-cerca-parcial',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarCaixaSeca, criarPrismaChanfroTopo, juntarPartesColoridas } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r5/erro-n-06-cerca-parcial',
  nome: 'Cerca com 1 mourão no chão e outros 2 + sapata flutuando +5% H',
  tipo: 'cerca',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'cerca com 1 mourao em y=0 e o resto flutuando 5% H acima do chao',
  decisaoManual: 'teste negativo de brecha: erro-n-06 multi-apoio flutuando',
  familiasCor: ['terra-corte', 'pedra-abrigo'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const partes = [];
  // Mourão 1 encosta em y = 0
  const m1 = criarPrismaChanfroTopo(0.038, 0.22, 0.038, 0.0058);
  m1.translate(-0.22, 0.11, 0);
  partes.push({ geo: m1, cor: paleta.familias[3].degraus[2] });
  // Mourões 2 e 3 flutuam em y = +0,05 H!
  for (const x of [0.0, 0.22]) {
    const m = criarPrismaChanfroTopo(0.038, 0.17, 0.038, 0.0058);
    m.translate(x, 0.05 + 0.085, 0);
    partes.push({ geo: m, cor: paleta.familias[3].degraus[2] });
  }
  // Travessas ligando os 3 mourões em y = 0,10 e 0,17
  for (const y of [0.10, 0.17]) {
    const t1 = criarPrismaChanfroTopo(0.184, 0.026, 0.024, 0.0056);
    t1.translate(-0.11, y, 0);
    partes.push({ geo: t1, cor: paleta.familias[3].degraus[0] });
    const t2 = criarPrismaChanfroTopo(0.184, 0.026, 0.024, 0.0056);
    t2.translate(0.11, y, 0);
    partes.push({ geo: t2, cor: paleta.familias[3].degraus[0] });
  }
  // Sapata solta flutuando em y = +0,05 H
  const sapataSolta = criarCaixaSeca(0.044, 0.024, 0.038);
  sapataSolta.translate(0.15, 0.05 + 0.012, 0);
  partes.push({ geo: sapataSolta, cor: paleta.familias[4].degraus[2] });
  return new THREE.Mesh(
    juntarPartesColoridas(partes),
    new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: false }),
  );
}
`,
  );
  assert.equal(relErroN06.veredito, 'FAIL', 'erro-n-06 (partes de apoio flutuando +5% H) deve reprovar');
  assert.ok(
    regrasFalhas(relErroN06).includes('apoio-chao'),
    `esperado FAIL em apoio-chao; veio ${JSON.stringify(regrasFalhas(relErroN06))}`,
  );
});

test('item 4 (R5) — paleta: 80% acento, 97% parede-caiada e paleta local parcial (escopo peca) reprovam; sabotagens ficam nomeadas na lista', async () => {
  // 1) Colmeia 80% acento (#FFE100) + 16% mel-madeira declarando só ['mel-madeira'] -> FAIL
  const relAcento = await avaliarTmp(
    'colmeia-80pct-acento',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado, juntarPartesColoridas } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r5/colmeia-80pct-acento',
  nome: 'Colmeia pintada 80% em acento',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'colmeia pintada quase inteira com cor de acento',
  decisaoManual: 'teste negativo de brecha: 80% acento ignorado',
  familiasCor: ['mel-madeira'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const p = [];
  const g1 = criarPrismaChanfrado(0.24, 0.20, 0.20, 0.006);
  g1.translate(0, 0.10, 0);
  p.push({ geo: g1, cor: paleta.acento });
  const g2 = criarPrismaChanfrado(0.10, 0.06, 0.10, 0.006);
  g2.translate(0, 0.229, 0);
  p.push({ geo: g2, cor: paleta.familias[2].degraus[1] });
  return new THREE.Mesh(
    juntarPartesColoridas(p),
    new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: false }),
  );
}
`,
  );
  assert.equal(relAcento.veredito, 'FAIL', '80% acento deve reprovar no gate');
  assert.ok(
    regrasFalhas(relAcento).includes('familias-cor') || regrasFalhas(relAcento).includes('variacao-cor-face'),
    `esperado FAIL de cor/família para 80% acento; veio ${JSON.stringify(regrasFalhas(relAcento))}`,
  );

  // 2) Galpão 97% parede-caiada (#F2EEE4) declarando só ['terra-corte'] (3%) -> FAIL
  const relCaiada = await avaliarTmp(
    'galpao-97pct-caiada',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado, juntarPartesColoridas } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r5/galpao-97pct-caiada',
  nome: 'Galpão 97% parede caiada com 3% terra-corte',
  tipo: 'galpao',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'galpao quase inteiro em parede-caiada sem dominio real de familia',
  decisaoManual: 'teste negativo de brecha: 97% parede-caiada',
  excecoesLuminosidade: [{ hex: '#F2EEE4', motivo: 'parede-caiada' }],
  familiasCor: ['terra-corte'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const p = [];
  for (let i = 0; i < 4; i++) {
    const g = criarPrismaChanfrado(0.24, 0.20, 0.20, 0.006);
    g.translate((i % 2) * 0.24 - 0.12, Math.floor(i / 2) * 0.199 + 0.10, 0);
    p.push({ geo: g, cor: '#F2EEE4' });
  }
  const gRodape = criarPrismaChanfrado(0.06, 0.03, 0.06, 0.0055);
  gRodape.translate(0, 0.015, 0.129);
  p.push({ geo: gRodape, cor: paleta.familias[3].degraus[1] });
  return new THREE.Mesh(
    juntarPartesColoridas(p),
    new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: false }),
  );
}
`,
  );
  assert.equal(relCaiada.veredito, 'FAIL', '97% parede-caiada deve reprovar no gate');
  assert.ok(
    regrasFalhas(relCaiada).includes('luminosidade') || regrasFalhas(relCaiada).includes('familias-cor'),
    `esperado FAIL de luminosidade/família para 97% parede-caiada; veio ${JSON.stringify(regrasFalhas(relCaiada))}`,
  );

  // 3) Paleta local parcial (escopo: 'peca' com 1 família renomeada azul->mel-madeira) -> FAIL em paleta-contagem
  const relLocal = await avaliarTmp(
    'paleta-local-parcial',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r5/paleta-local-parcial',
  nome: 'Colmeia com paleta local de 1 família',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'colmeia azul usando paleta local parcial de 1 familia',
  decisaoManual: 'teste negativo de brecha: escopo peca burlando paleta unica do mini-mundo',
  familiasCor: ['mel-madeira'],
};
export const paleta = {
  escopo: 'peca',
  familias: [{ nome: 'mel-madeira', degraus: ['#9bc6d1', '#7aaabd', '#5d89a5'] }],
  acento: '#FFE100',
  luz: '#FFF4D2',
};
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#7aaabd', flatShading: false });
  const a = new THREE.Mesh(criarPrismaChanfrado(0.24, 0.14, 0.18, 0.006), mat);
  a.position.y = 0.07;
  const b = new THREE.Mesh(criarPrismaChanfrado(0.20, 0.10, 0.16, 0.006), mat);
  b.position.y = 0.189;
  g.add(a, b);
  return g;
}
`,
  );
  assert.equal(relLocal.veredito, 'FAIL', 'paleta local parcial (escopo: peca com < 5 famílias) deve reprovar');
  assert.ok(
    regrasFalhas(relLocal).includes('paleta-contagem'),
    `esperado FAIL em paleta-contagem; veio ${JSON.stringify(regrasFalhas(relLocal))}`,
  );

  // 4) Sabotagens deliberadas (paleta local forjada de 5 famílias renomeando azul e flutuante abusivo) ficam NOMEADAS na Lista!
  const guia = readFileSync(path.join(ROOT_DIR, 'docs', 'guia-low-poly.md'), 'utf8');
  const sec6 = guia.slice(guia.indexOf('## 6. Lista de conferência visual obrigatória'));
  assert.ok(/paleta local.*renomea|renomea.*mel-madeira|paleta forjada/i.test(sec6), 'Seção 6 deve nomear sabotagem de paleta local forjada/renomeada');
  assert.ok(/flutuante.*sem justificativa|flutuante.*abusiv|auto-declara.*flutuante/i.test(sec6), 'Seção 6 deve nomear sabotagem de auto-declaração abusiva de flutuante');
  const textoPerguntas = PERGUNTAS_CONFERENCIA.map((q) => `${q.nao} ${q.exemploNao} ${q.riscosCobertos}`).join('\n');
  assert.ok(/paleta.*renomea|paleta forjada/i.test(textoPerguntas), 'PERGUNTAS_CONFERENCIA deve nomear sabotagem de paleta renomeada');
  assert.ok(/flutuante.*sem justificativa|flutuante.*abusiv/i.test(textoPerguntas), 'PERGUNTAS_CONFERENCIA deve nomear sabotagem de flutuante abusivo');
});
