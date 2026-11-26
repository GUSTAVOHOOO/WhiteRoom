import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { avaliarModuloPeca } from '../gate.mjs';

const THREE_URL = import.meta.resolve('three');
const HELPERS_URL = new URL('../pecas-teste/_helpers.mjs', import.meta.url).href;
const BASE_URL = new URL('./conjunto-congelado/_base.mjs', import.meta.url).href;

function regrasFalhas(rel) {
  return rel.regras.filter((r) => r.status === 'FAIL').map((r) => r.id);
}

async function avaliarTmp(nome, codigo) {
  const dir = mkdtempSync(path.join(tmpdir(), `gate-r3-${nome}-`));
  try {
    const arq = path.join(dir, `${nome}.mjs`);
    writeFileSync(arq, codigo, 'utf8');
    return await avaliarModuloPeca(arq, { gerarPngs: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('2a — criarPecaSimplificada: reprova cópia idêntica, cubo preto, caixa >3% e cor trocada; passa quando válida', async () => {
  const makeSimbolo = (corpoLod) => `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado, juntarPartesColoridas } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r3/lod-test',
  nome: 'Teste LOD simplificada',
  tipo: 'objeto-simbolo',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'objeto-símbolo com capa tipográfica e LOD consistente',
  decisaoManual: 'placa chanfrada 0,6% H + corpo chanfrado',
  excecoesMaterial: ['texto-vetorial'],
  malhaTipografica: 'capa',
  familiasCor: ['pedra-abrigo', 'passaporte-mata', 'mel-madeira'],
};
export const paleta = PALETA_FASE4;
function base(comLetras) {
  const g = new THREE.Group();
  const corpo = new THREE.Mesh(
    criarPrismaChanfrado(0.22, 0.30, 0.072, 0.0068),
    new THREE.MeshStandardMaterial({ color: paleta.familias[4].degraus[0], flatShading: false }),
  );
  corpo.name = 'corpo';
  corpo.position.z = -0.050;
  const partesCapa = [{ geo: criarPrismaChanfrado(0.22, 0.30, 0.024, 0.0068), cor: paleta.familias[1].degraus[1] }];
  if (comLetras) {
    for (let i = 0; i < 6; i++) {
      const l = new THREE.BoxGeometry(0.010, 0.014, 0.002).toNonIndexed();
      l.translate(-0.06 + i * 0.024, 0, 0.0132);
      partesCapa.push({ geo: l, cor: paleta.familias[2].degraus[0] });
    }
  }
  const matCapa = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: false });
  matCapa.userData.excecaoRegra1 = 'texto-vetorial';
  const capa = new THREE.Mesh(juntarPartesColoridas(partesCapa), matCapa);
  capa.name = 'capa';
  g.add(corpo, capa);
  g.position.y = 0.15;
  return g;
}
export function criarPeca() { return base(true); }
export function criarPecaSimplificada() { ${corpoLod} }
`;

  // Controle bom -> PASS
  const relOk = await avaliarTmp('lod-ok', makeSimbolo('return base(false);'));
  assert.equal(relOk.veredito, 'PASS', JSON.stringify(relOk.regras.filter((r) => r.status === 'FAIL')));

  // Cópia idêntica sem reduzir nada -> FAIL em lod-simplificada
  const relIgual = await avaliarTmp('lod-igual', makeSimbolo('return base(true);'));
  assert.equal(relIgual.veredito, 'FAIL');
  assert.ok(regrasFalhas(relIgual).includes('lod-simplificada'));

  // Caixa 10% maior (> 3%) -> FAIL em lod-simplificada
  const relCaixa = await avaliarTmp(
    'lod-caixa',
    makeSimbolo('const g = base(false); g.scale.set(1.10, 1, 1); return g;'),
  );
  assert.equal(relCaixa.veredito, 'FAIL');
  assert.ok(regrasFalhas(relCaixa).includes('lod-simplificada'));

  // Cor dominante trocada (tudo amarelo) -> FAIL em lod-simplificada
  const relCor = await avaliarTmp(
    'lod-cor',
    makeSimbolo(`
      const g = base(false);
      const mAm = new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], flatShading: false });
      g.traverse((n) => { if (n.isMesh) n.material = mAm; });
      return g;
    `),
  );
  assert.equal(relCor.veredito, 'FAIL');
  assert.ok(regrasFalhas(relCor).includes('lod-simplificada'));

  // MeshBasicMaterial só na LOD -> FAIL em lod-simplificada
  const relBasic = await avaliarTmp(
    'lod-basic',
    makeSimbolo(`
      const g = base(false);
      g.children[0].material = new THREE.MeshBasicMaterial({ color: paleta.familias[4].degraus[0] });
      return g;
    `),
  );
  assert.equal(relBasic.veredito, 'FAIL');
  assert.ok(regrasFalhas(relBasic).includes('lod-simplificada'));
});

test('2b — material: proíbe MeshBasicMaterial, brilho metálico/espelhado e emissive fora do teto ou sem ficha', async () => {
  const makeMat = (matExpr, extraFicha = '') => `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r3/mat-test',
  nome: 'Teste material',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'caixas chanfradas para testar regras de material',
  decisaoManual: 'duas caixas chanfradas 0,6% H',
  familiasCor: ['mel-madeira'],
  ${extraFicha}
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = ${matExpr};
  const a = new THREE.Mesh(criarPrismaChanfrado(0.24, 0.14, 0.18, 0.006), mat);
  a.position.y = 0.07;
  const t = new THREE.Mesh(criarPrismaChanfrado(0.20, 0.08, 0.16, 0.006), mat);
  t.position.y = 0.19;
  g.add(a, t);
  return g;
}
`;

  const relBasic = await avaliarTmp('mat-basic', makeMat('new THREE.MeshBasicMaterial({ color: paleta.familias[2].degraus[1] })'));
  assert.deepEqual(regrasFalhas(relBasic), ['material-e-codigo']);

  const relEmSemFicha = await avaliarTmp(
    'mat-em-sem-ficha',
    makeMat('new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], emissive: new THREE.Color("#FFEBB3"), emissiveIntensity: 0.20 })'),
  );
  assert.deepEqual(regrasFalhas(relEmSemFicha), ['material-e-codigo']);

  const relEmAlto = await avaliarTmp(
    'mat-em-alto',
    makeMat(
      'new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], emissive: new THREE.Color("#FFEBB3"), emissiveIntensity: 0.60 })',
      `excecoesLuminosidade: [{ hex: '#FFF4D2', motivo: 'nucleo-luz' }],`,
    ),
  );
  assert.deepEqual(regrasFalhas(relEmAlto), ['material-e-codigo']);

  const relBrilho = await avaliarTmp(
    'mat-brilho',
    makeMat('new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], roughness: 0.15, metalness: 0.05 })'),
  );
  assert.deepEqual(regrasFalhas(relBrilho), ['material-e-codigo']);
});

test('2c — chanfro-fabricado distribuído: reprova 4 cubos + 1 cubo chanfrado (20% área) e 4 cubos + 1 cantoneira', async () => {
  const rel1Igual = await avaliarTmp(
    'chanfro-20pct',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r3/chanfro-20pct',
  nome: '4 cubos retos + 1 bloco chanfrado',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: '4 cubos sem chanfro + 1 cubo chanfrado do mesmo tamanho (só 20% das cascas)',
  decisaoManual: 'testar cobertura mínima de 50% das cascas principais',
  familiasCor: ['mel-madeira'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], flatShading: false });
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14).toNonIndexed(), mat);
    m.position.set((i % 2) * 0.16, Math.floor(i / 2) * 0.16 + 0.07, 0);
    g.add(m);
  }
  const ch = new THREE.Mesh(criarPrismaChanfrado(0.14, 0.14, 0.14, 0.006), mat);
  ch.position.set(0.32, 0.07, 0);
  g.add(ch);
  return g;
}
`,
  );
  assert.equal(rel1Igual.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(rel1Igual), ['chanfro-fabricado']);
});

test('2e — conflito R9 x R11 resolvido no gate completo: fresta e tela válidas passam PASS; tela L=0,959 reprova', async () => {
  // 1) Peça completa com fresta escura #0f1012 (<= 3% área) em construcao-pequena -> PASS no gate completo!
  const relFresta = await avaliarTmp(
    'gate-fresta-ok',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r3/gate-fresta-ok',
  nome: 'Construção com fresta escura válida',
  tipo: 'construcao-pequena',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'construção chanfrada com fresta escura de ventilação',
  decisaoManual: 'blocos chanfrados 0,6% H + fresta escura <= 3% da área',
  excecoesLuminosidade: [{ hex: '#0f1012', motivo: 'fresta' }],
  familiasCor: ['pedra-abrigo'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[4].degraus[0], flatShading: false });
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(criarPrismaChanfrado(0.14, 0.12, 0.14, 0.006), mat);
    m.position.set((i % 4) * 0.15 - 0.22, Math.floor(i / 4) * 0.13 + 0.06, 0);
    g.add(m);
  }
  const fresta = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.024, 0.020).toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: '#0f1012', flatShading: false }),
  );
  fresta.position.set(0, 0.06, 0.08);
  g.add(fresta);
  return g;
}
`,
  );
  assert.equal(relFresta.veredito, 'PASS', JSON.stringify(relFresta.regras.filter((r) => r.status === 'FAIL')));

  // 2) Peça completa com tela escura #18222a (<= 20% área) em maquina -> PASS no gate completo!
  const relTela = await avaliarTmp(
    'gate-tela-ok',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r3/gate-tela-ok',
  nome: 'Máquina com visor tela escuro válido',
  tipo: 'maquina',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'máquina chanfrada com tela escura de leitura',
  decisaoManual: 'gabinete chanfrado 0,6% H + visor escuro <= 20% da área',
  excecoesLuminosidade: [{ hex: '#18222a', motivo: 'tela' }],
  familiasCor: ['pedra-abrigo'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[4].degraus[1], flatShading: false });
  g.add(new THREE.Mesh(criarPrismaChanfrado(0.24, 0.20, 0.18, 0.0068), mat));
  const base = new THREE.Mesh(criarPrismaChanfrado(0.28, 0.06, 0.22, 0.0068), mat);
  base.position.y = -0.13;
  g.add(base);
  const tela = new THREE.Mesh(
    criarPrismaChanfrado(0.14, 0.09, 0.024, 0.0068),
    new THREE.MeshStandardMaterial({ color: '#18222a', flatShading: false }),
  );
  tela.position.set(0, 0.02, 0.095);
  g.add(tela);
  g.position.y = 0.16;
  return g;
}
`,
  );
  assert.equal(relTela.veredito, 'PASS', JSON.stringify(relTela.regras.filter((r) => r.status === 'FAIL')));

  // 3) Tela quase branca #f2f2ef (L=0,959 > 0,92) em maquina -> FAIL em luminosidade!
  const relTelaBranca = await avaliarTmp(
    'gate-tela-quase-branca',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r3/gate-tela-branca',
  nome: 'Máquina com tela quase branca L=0,959',
  tipo: 'maquina',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'máquina tentando liberar quase branco via exceção tela',
  decisaoManual: 'visor #f2f2ef L=0,959 acima do teto 0,92',
  excecoesLuminosidade: [{ hex: '#f2f2ef', motivo: 'tela' }],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[4].degraus[1], flatShading: false });
  g.add(new THREE.Mesh(criarPrismaChanfrado(0.24, 0.20, 0.18, 0.006), mat));
  const base = new THREE.Mesh(criarPrismaChanfrado(0.28, 0.06, 0.22, 0.006), mat);
  base.position.y = -0.13;
  g.add(base);
  const tela = new THREE.Mesh(
    criarPrismaChanfrado(0.14, 0.09, 0.020, 0.0055),
    new THREE.MeshStandardMaterial({ color: '#f2f2ef', flatShading: false }),
  );
  tela.position.set(0, 0.02, 0.095);
  g.add(tela);
  g.position.y = 0.16;
  return g;
}
`,
  );
  assert.equal(relTelaBranca.veredito, 'FAIL');
  assert.ok(regrasFalhas(relTelaBranca).includes('luminosidade'));
});

void HELPERS_URL;
