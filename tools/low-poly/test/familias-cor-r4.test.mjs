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
  const dir = mkdtempSync(path.join(tmpdir(), `gate-famcor-${nome}-`));
  try {
    const arq = path.join(dir, `${nome}.mjs`);
    writeFileSync(arq, codigo, 'utf8');
    return await avaliarModuloPeca(arq, { gerarPngs: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function makeColmeiaCor(corA, corB, familiasCorExpr) {
  return `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r4/famcor',
  nome: 'Colmeia teste famílias de cor',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'colmeia chanfrada para testar famílias de cor declaradas na ficha',
  decisaoManual: 'duas caixas chanfradas com famílias de cor controladas',
  ${familiasCorExpr ? `familiasCor: ${familiasCorExpr},` : ''}
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const a = new THREE.Mesh(
    criarPrismaChanfrado(0.24, 0.14, 0.18, 0.006),
    new THREE.MeshStandardMaterial({ color: ${corA}, flatShading: false }),
  );
  a.position.y = 0.07;
  const b = new THREE.Mesh(
    criarPrismaChanfrado(0.20, 0.10, 0.16, 0.006),
    new THREE.MeshStandardMaterial({ color: ${corB}, flatShading: false }),
  );
  b.position.y = 0.19;
  g.add(a, b);
  return g;
}
`;
}

test('item 4 — erro-01b (colmeia em agua-nascente) reprova em familias-cor; dominante errada, não declarada > 2%, vazia e ausente reprovam', async () => {
  // Controle bom: mel-madeira dominante (~62%) + terra-corte (~38%) -> PASS
  const relOk = await avaliarTmp(
    'fam-ok',
    makeColmeiaCor(
      'paleta.familias[2].degraus[1]',
      'paleta.familias[3].degraus[1]',
      `['mel-madeira', 'terra-corte']`,
    ),
  );
  assert.equal(relOk.veredito, 'PASS', JSON.stringify(relOk.regras.filter((r) => r.status === 'FAIL')));

  // erro-01b: colmeia pintada inteira em agua-nascente mas ficha declara mel-madeira/terra-corte -> FAIL exclusivo em familias-cor
  const relErro01b = await avaliarTmp(
    'erro-01b-agua',
    makeColmeiaCor(
      'paleta.familias[5].degraus[1]',
      'paleta.familias[5].degraus[0]',
      `['mel-madeira', 'terra-corte']`,
    ),
  );
  assert.equal(relErro01b.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(relErro01b), ['familias-cor']);

  // Ordem invertida (dominante errada: terra-corte primeiro mas mel-madeira é maior) -> FAIL
  const relOrdem = await avaliarTmp(
    'fam-ordem-errada',
    makeColmeiaCor(
      'paleta.familias[2].degraus[1]',
      'paleta.familias[3].degraus[1]',
      `['terra-corte', 'mel-madeira']`,
    ),
  );
  assert.equal(relOrdem.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(relOrdem), ['familias-cor']);

  // Lista "todas" (declara família não usada na peça) -> FAIL
  const relTodas = await avaliarTmp(
    'fam-todas-vazia',
    makeColmeiaCor(
      'paleta.familias[2].degraus[1]',
      'paleta.familias[3].degraus[1]',
      `['mel-madeira', 'terra-corte', 'agua-nascente']`,
    ),
  );
  assert.equal(relTodas.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(relTodas), ['familias-cor']);

  // Família não declarada ocupando > 2% (terra-corte ~38% mas só declarou mel-madeira) -> FAIL
  const relNaoDecl = await avaliarTmp(
    'fam-nao-declarada',
    makeColmeiaCor(
      'paleta.familias[2].degraus[1]',
      'paleta.familias[3].degraus[1]',
      `['mel-madeira']`,
    ),
  );
  assert.equal(relNaoDecl.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(relNaoDecl), ['familias-cor']);

  // Omitir ficha.familiasCor -> FAIL
  const relAusente = await avaliarTmp(
    'fam-ausente',
    makeColmeiaCor('paleta.familias[2].degraus[1]', 'paleta.familias[3].degraus[1]', ''),
  );
  assert.equal(relAusente.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(relAusente), ['familias-cor']);
});

test('item 4 — as 5 peças reais passam em familias-cor com hashes de geometria E materiais 100% idênticos aos da R3', async () => {
  const { rolldown } = await import(
    pathToFileURL(path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs')).href
  );
  const tmpDir = mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'test-hashes-reais-'));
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
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      for (const m of mats) {
        if (!m) continue;
        h.update(
          JSON.stringify([
            m.type,
            m.color?.getHex(),
            m.roughness,
            m.metalness,
            m.flatShading,
            m.emissive?.getHex(),
            m.emissiveIntensity,
          ]),
        );
      }
    });
    return h.digest('hex');
  };

  const esperados = [
    ['arvore', 'arvore.ts', 'bd25f909438f9df60b4f33cd722b012bd689b9f36c969b6e773132d62c32ea8a', null],
    ['colmeia', 'colmeia.ts', 'cd6cbc861d99f8e7be3c19bc0617e0be4b45111b1741925d585e5fcbd4f25271', null],
    ['pedra', 'pedra.ts', 'e69c7cbe1cad076ecc4a4b8e23d1ca11ce21e0a7fbda2ffe6893cf3c7a5ff9af', null],
    ['abrigo', 'abrigo.ts', '891e83ce51ebb704f8a69b953d87eca4d67943cce92f4461d0d77bce28986926', null],
    [
      'passaporte',
      'passaporte.ts',
      'c18c9d12286f87adbaf1f9bab1819b0559d6b6cc7b9066acc556eedc96744cc4',
      'f45fb413bbd1f9a70329f89e459b5789db1c33606ff0f83a2dc154c0a2e1ad18',
    ],
  ];

  try {
    for (const [id, arq, hashComp, hashLod] of esperados) {
      const out = path.join(tmpDir, `${id}.mjs`);
      const b = await rolldown({
        input: resolverEntradaPecaTraceFarm(ROOT_DIR, arq, tmpDir),
        external: ['three'],
      });
      await b.write({ file: out, format: 'es', codeSplitting: false });
      await b.close();

      const mod = await import(pathToFileURL(out).href);
      assert.equal(hashObj(mod.criarPeca(mod.semente ?? mod.ficha.id)), hashComp, `hash de ${id} mudou!`);
      if (hashLod) {
        assert.equal(
          hashObj(mod.criarPecaSimplificada(mod.semente ?? mod.ficha.id)),
          hashLod,
          `hash LOD de ${id} mudou!`,
        );
      }

      const rel = await avaliarModuloPeca(out, { gerarPngs: false });
      assert.equal(
        rel.veredito,
        'PASS',
        `Peça real ${id} reprovou: ${JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL'))}`,
      );
      assert.equal(rel.regras.find((r) => r.id === 'familias-cor')?.status, 'PASS');
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
