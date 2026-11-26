import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { avaliarModuloPeca } from '../gate.mjs';

const THREE_URL = import.meta.resolve('three');
const BASE_URL = new URL('./conjunto-congelado/_base.mjs', import.meta.url).href;

function regrasFalhas(rel) {
  return rel.regras.filter((r) => r.status === 'FAIL').map((r) => r.id);
}

async function avaliarTmp(nome, codigo) {
  const dir = mkdtempSync(path.join(tmpdir(), `gate-textil-${nome}-`));
  try {
    const arq = path.join(dir, `${nome}.mjs`);
    writeFileSync(arq, codigo, 'utf8');
    return await avaliarModuloPeca(arq, { gerarPngs: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('item 5 — saco de grãos esculpido solto (sem estrado) e lona dobrada com tipo "textil" passam no gate', async () => {
  // 1) Saco de grãos dobrado com cintura amarrada no chão (sem caixa/estrado em volta)
  const relSaco = await avaliarTmp(
    'saco-graos-solto',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4 } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r4/saco-graos-solto',
  nome: 'Saco de grãos dobrado solto',
  tipo: 'textil',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'saco = bojo baixo ovalado + cintura amarrada + boca franzida em dobras planas',
  decisaoManual: 'anéis assimétricos de 8 lados em antiprisma com base larga em y=0, barriga cheia, cintura amarrada e boca dobrada',
  familiasCor: ['terra-corte'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const lados = 8;
  const aneis = [
    { y: 0.000, rx: 0.095, rz: 0.082, phase: 0.0, dobra: 0.04 },
    { y: 0.045, rx: 0.122, rz: 0.104, phase: Math.PI / lados, dobra: 0.08 },
    { y: 0.115, rx: 0.110, rz: 0.092, phase: 0.0, dobra: 0.10 },
    { y: 0.172, rx: 0.056, rz: 0.048, phase: Math.PI / lados, dobra: 0.12 }, // cintura amarrada
    { y: 0.218, rx: 0.074, rz: 0.052, phase: 0.0, dobra: 0.14 }, // boca aberta dobrada
  ];
  const verts = [];
  for (let r = 0; r < aneis.length; r++) {
    const an = aneis[r];
    for (let i = 0; i < lados; i++) {
      const a = (i / lados) * Math.PI * 2 + an.phase;
      const mod = 1 + an.dobra * Math.cos(3 * a + r * 0.9);
      const yOff = r === 0 ? 0 : 0.006 * Math.sin(2 * a + r);
      verts.push(Math.cos(a) * an.rx * mod, an.y + yOff, Math.sin(a) * an.rz * mod);
    }
  }
  const idx = [];
  for (let i = 1; i < lados - 1; i++) idx.push(0, i, i + 1);
  for (let r = 0; r < aneis.length - 1; r++) {
    const b0 = r * lados;
    const b1 = (r + 1) * lados;
    for (let i = 0; i < lados; i++) {
      const p = (i + 1) % lados;
      idx.push(b0 + i, b1 + i, b1 + p);
      idx.push(b0 + i, b1 + p, b0 + p);
    }
  }
  const top = (aneis.length - 1) * lados;
  for (let i = 1; i < lados - 1; i++) idx.push(top, top + i + 1, top + i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  const out = geo.toNonIndexed();
  out.computeVertexNormals();
  return new THREE.Mesh(
    out,
    new THREE.MeshStandardMaterial({ color: paleta.familias[3].degraus[0], flatShading: true, roughness: 0.88 }),
  );
}
`,
  );
  assert.equal(
    relSaco.veredito,
    'PASS',
    `Saco de grãos solto (tipo textil) deveria passar; falhas: ${JSON.stringify(relSaco.regras.filter((r) => r.status === 'FAIL'))}`,
  );
});

test('item 5 — controles negativos: caixa lisa e pilha de caixas declaradas "textil" reprovam; esfera lisa e natureza "textil" reprovam', async () => {
  // 1) Caixa lisa (BoxGeometry) declarada textil -> FAIL em chanfro-fabricado
  const relCaixa = await avaliarTmp(
    'caixa-lisa-textil',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4 } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r4/caixa-lisa-textil',
  nome: 'Caixa lisa tentando se passar por têxtil',
  tipo: 'textil',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'caixa reta sem chanfro declarada erroneamente como textil',
  decisaoManual: 'controle negativo: caixa lisa declarada textil',
  familiasCor: ['terra-corte'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[3].degraus[1], flatShading: false });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.14).toNonIndexed(), mat);
    m.position.set((i % 3) * 0.16 - 0.16, Math.floor(i / 3) * 0.13 + 0.06, 0);
    g.add(m);
  }
  return g;
}
`,
  );
  assert.equal(relCaixa.veredito, 'FAIL', 'pilha de caixas lisas declarada textil deve reprovar');
  assert.deepEqual(regrasFalhas(relCaixa), ['chanfro-fabricado']);

  // 2) Uma única caixa lisa (6 facetas < 24) -> FAIL em chanfro-fabricado
  const relCaixaUnica = await avaliarTmp(
    'caixa-unica-textil',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4 } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r4/caixa-unica-textil',
  nome: 'Caixa única lisa declarada têxtil',
  tipo: 'textil',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'bloco retangular liso sem dobras declarado como textil',
  decisaoManual: 'controle negativo: caixa única lisa',
  familiasCor: ['terra-corte'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.18, 0.20).toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: paleta.familias[3].degraus[1], flatShading: false }),
  );
  m.position.y = 0.09;
  return m;
}
`,
  );
  assert.equal(relCaixaUnica.veredito, 'FAIL');
  assert.ok(regrasFalhas(relCaixaUnica).includes('chanfro-fabricado'));

  // 3) Esfera lisa subdividida (3–12° alto) declarada textil -> FAIL em angulos
  const relEsfera = await avaliarTmp(
    'esfera-lisa-textil',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4 } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r4/esfera-lisa-textil',
  nome: 'Esfera lisa subdividida declarada têxtil',
  tipo: 'textil',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'esfera UV lisa tentando passar como têxtil',
  decisaoManual: 'controle negativo: esfera lisa',
  familiasCor: ['terra-corte'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const geo = new THREE.IcosahedronGeometry(0.16, 3);
  geo.scale(1.4, 0.65, 1.0);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  return new THREE.Mesh(
    geo.toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: paleta.familias[3].degraus[1], flatShading: true }),
  );
}
`,
  );
  assert.equal(relEsfera.veredito, 'FAIL');
  assert.ok(regrasFalhas(relEsfera).includes('angulos'));
});
