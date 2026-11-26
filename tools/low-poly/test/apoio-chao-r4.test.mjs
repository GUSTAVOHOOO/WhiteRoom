import { resolverEntradaPecaTraceFarm } from './_resolver-peca-tracefarm.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { avaliarModuloPeca } from '../gate.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(DIR_ATUAL, '..', '..', '..');
const THREE_URL = import.meta.resolve('three');
const BASE_URL = new URL('./conjunto-congelado/_base.mjs', import.meta.url).href;

function regrasFalhas(rel) {
  return rel.regras.filter((r) => r.status === 'FAIL').map((r) => r.id);
}

async function avaliarTmp(nome, codigo) {
  const dir = mkdtempSync(path.join(tmpdir(), `gate-apoio-${nome}-`));
  try {
    const arq = path.join(dir, `${nome}.mjs`);
    writeFileSync(arq, codigo, 'utf8');
    return await avaliarModuloPeca(arq, { gerarPngs: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function makeCaixa(tipo, yMin, extraFicha = '', categoria = 'fabricado') {
  return `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r4/apoio-${tipo}',
  nome: 'Teste apoio ${tipo}',
  tipo: ${JSON.stringify(tipo)},
  categoria: ${JSON.stringify(categoria)},
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'bloco chanfrado para testar apoio no chão y=0',
  decisaoManual: 'bloco posicionado com minY controlado',
  familiasCor: ['mel-madeira'],
  ${extraFicha}
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], flatShading: false });
  const a = new THREE.Mesh(criarPrismaChanfrado(0.24, 0.14, 0.18, 0.006), mat);
  a.position.y = ${yMin} + 0.07;
  const b = new THREE.Mesh(criarPrismaChanfrado(0.20, 0.10, 0.16, 0.006), mat);
  b.position.y = ${yMin} + 0.19;
  g.add(a, b);
  return g;
}
`;
}

test('item 3 — erro-06 (base flutuando em +9% H) e base afundada (-5% H) reprovam em apoio-chao; base em [-0,5%, +0,5%] H passa', async () => {
  const relOkZero = await avaliarTmp('chao-ok-0', makeCaixa('colmeia', 0.0));
  assert.equal(relOkZero.veredito, 'PASS', JSON.stringify(relOkZero.regras.filter((r) => r.status === 'FAIL')));

  const relOkNeg = await avaliarTmp('chao-ok-neg', makeCaixa('colmeia', -0.003));
  assert.equal(relOkNeg.veredito, 'PASS', JSON.stringify(relOkNeg.regras.filter((r) => r.status === 'FAIL')));

  const relErro06 = await avaliarTmp('erro-06-flutuando', makeCaixa('colmeia', 0.09));
  assert.equal(relErro06.veredito, 'FAIL', 'erro-06 (+9% H) deve reprovar');
  assert.deepEqual(regrasFalhas(relErro06), ['apoio-chao']);

  const relAfundada = await avaliarTmp('base-afundada', makeCaixa('colmeia', -0.05));
  assert.equal(relAfundada.veredito, 'FAIL', 'base afundada (-5% H) deve reprovar');
  assert.deepEqual(regrasFalhas(relAfundada), ['apoio-chao']);
});

test('item 3 — flutuante só vale para objeto-simbolo com minYEsperadoFracaoH dentro de ±1% H; outras famílias reprovam', async () => {
  // objeto-simbolo flutuante válido dentro de ±1% H -> PASS
  const relSimbOk = await avaliarTmp(
    'simb-flut-ok',
    makeCaixa('objeto-simbolo', -0.17, `apoio: 'flutuante', minYEsperadoFracaoH: -0.17,`),
  );
  // (colmeia tem 88 tris < 150 de objeto-simbolo, então só verificamos que apoio-chao é PASS)
  assert.equal(relSimbOk.regras.find((r) => r.id === 'apoio-chao')?.status, 'PASS');

  // objeto-simbolo flutuante fora da faixa declarada (-0,12 vs -0,17 ± 0,01) -> FAIL em apoio-chao
  const relSimbDesvio = await avaliarTmp(
    'simb-flut-desvio',
    makeCaixa('objeto-simbolo', -0.12, `apoio: 'flutuante', minYEsperadoFracaoH: -0.17,`),
  );
  assert.equal(relSimbDesvio.regras.find((r) => r.id === 'apoio-chao')?.status, 'FAIL');

  // objeto-simbolo flutuante sem minYEsperadoFracaoH -> FAIL em apoio-chao
  const relSimbSemFaixa = await avaliarTmp(
    'simb-flut-sem-faixa',
    makeCaixa('objeto-simbolo', -0.17, `apoio: 'flutuante',`),
  );
  assert.equal(relSimbSemFaixa.regras.find((r) => r.id === 'apoio-chao')?.status, 'FAIL');

  // Estrutura, veículo, placa e orgânico declarando flutuante -> TODOS REPROVAM em apoio-chao!
  for (const [tipo, cat] of [
    ['colmeia', 'fabricado'],
    ['veiculo', 'fabricado'],
    ['placa', 'fabricado'],
    ['pedra-g', 'natureza'],
  ]) {
    const rel = await avaliarTmp(
      `flut-proibido-${tipo}`,
      makeCaixa(tipo, 0.09, `apoio: 'flutuante', minYEsperadoFracaoH: 0.09,`, cat),
    );
    assert.equal(
      rel.regras.find((r) => r.id === 'apoio-chao')?.status,
      'FAIL',
      `tipo "${tipo}" não pode declarar apoio "flutuante"`,
    );
  }
});

test('item 3 — Passaporte real passa em apoio-chao com hashes de atributos e materiais idênticos', async () => {
  const { rolldown } = await import(
    pathToFileURL(path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs')).href
  );
  const tmpDir = mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'test-passaporte-apoio-'));
  try {
    const out = path.join(tmpDir, 'passaporte.mjs');
    const b = await rolldown({
      input: resolverEntradaPecaTraceFarm(ROOT_DIR, 'passaporte.ts', tmpDir),
      external: ['three'],
    });
    await b.write({ file: out, format: 'es', codeSplitting: false });
    await b.close();

    const mod = await import(pathToFileURL(out).href);
    const hashObj = (obj) => {
      const h = crypto.createHash('sha256');
      obj.traverse((n) => {
        if (!n.isMesh) return;
        h.update(n.name);
        for (const attr of ['position', 'normal', 'color']) {
          const a = n.geometry.attributes[attr];
          if (a) h.update(Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength));
        }
        if (n.geometry.index) {
          const idx = n.geometry.index;
          h.update(Buffer.from(idx.array.buffer, idx.array.byteOffset, idx.array.byteLength));
        }
      });
      return h.digest('hex');
    };
    assert.equal(hashObj(mod.criarPeca()), '006e1962860b461f281cef0988982ad65ecae25186a75110791e4eeddf748fa9');
    assert.equal(hashObj(mod.criarPecaSimplificada()), '0054a5c293346e8f2fcd8654b36853356ee660aed25d060bddc729b5fde2f205');

    const rel = await avaliarModuloPeca(out, { gerarPngs: false });
    assert.equal(rel.veredito, 'PASS', JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL')));
    assert.equal(rel.regras.find((r) => r.id === 'apoio-chao')?.status, 'PASS');
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
