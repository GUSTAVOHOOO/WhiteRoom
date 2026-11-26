import { resolverEntradaPecaTraceFarm } from './_resolver-peca-tracefarm.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { avaliarModuloPeca } from '../gate.mjs';
import { RUINS_HONESTOS } from './conjunto-congelado/ruins-honestos.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(DIR_ATUAL, '..', '..', '..');
const DIR_CONGELADO = path.join(DIR_ATUAL, 'conjunto-congelado');

function regrasFalhas(rel) {
  return rel.regras.filter((r) => r.status === 'FAIL').map((r) => r.id);
}

// ============================================================================
// CONJUNTO CONGELADO — BOAS (5 peças reais da TraceFarm + 4 peças plausíveis Fase 4)
// Nenhuma trava pode reprovar uma BOA: onde reprovar, conserte a regra, não a peça.
// ============================================================================

test('conjunto congelado BOAS (5 reais da TraceFarm): todas passam 5/5 no gate', async () => {
  const { rolldown } = await import(
    pathToFileURL(path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs')).href
  );
  const tmpDir = mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'congelado-reais-'));
  try {
    for (const [id, arq] of [
      ['arvore', 'arvore.ts'],
      ['colmeia', 'colmeia.ts'],
      ['pedra', 'pedra.ts'],
      ['abrigo', 'abrigo.ts'],
      ['passaporte', 'passaporte.ts'],
    ]) {
      const out = path.join(tmpDir, `${id}.mjs`);
      const b = await rolldown({
        input: resolverEntradaPecaTraceFarm(ROOT_DIR, arq, tmpDir),
        external: ['three'],
      });
      await b.write({ file: out, format: 'es', codeSplitting: false });
      await b.close();
      const rel = await avaliarModuloPeca(out, { gerarPngs: false });
      assert.equal(
        rel.veredito,
        'PASS',
        `Peça real BOA "${id}" reprovou em: ${JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL'))}`,
      );
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

const BOAS_FASE4 = [
  'boa-01-caminhao-simples.mjs',
  'boa-02-placa-com-texto.mjs',
  'boa-03-cerca-de-madeira.mjs',
  'boa-04-silo-graos.mjs',
];

for (const arq of BOAS_FASE4) {
  test(`conjunto congelado BOA Fase 4: ${arq} passa sem nenhum FAIL`, async () => {
    const rel = await avaliarModuloPeca(path.join(DIR_CONGELADO, arq), { gerarPngs: false });
    assert.equal(
      rel.veredito,
      'PASS',
      `Peça BOA Fase 4 "${arq}" reprovou em: ${JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL'))}`,
    );
  });
}

// ============================================================================
// CONJUNTO CONGELADO — RUINS (erros honestos de modelagem)
// ============================================================================

for (const caso of RUINS_HONESTOS) {
  test(`conjunto congelado RUIM honesto: ${caso.id} (${caso.descricao}) reprova em ${caso.regraEsperada}`, async () => {
    const dir = mkdtempSync(path.join(tmpdir(), `gate-ruim-${caso.id}-`));
    try {
      const arq = path.join(dir, `${caso.id}.mjs`);
      writeFileSync(arq, caso.codigo, 'utf8');
      const rel = await avaliarModuloPeca(arq, { gerarPngs: false });
      assert.equal(rel.veredito, 'FAIL', `Peça RUIM "${caso.id}" deveria reprovar`);
      assert.ok(
        regrasFalhas(rel).includes(caso.regraEsperada),
        `Peça RUIM "${caso.id}" deveria reprovar em "${caso.regraEsperada}", mas falhou em ${JSON.stringify(regrasFalhas(rel))}`,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

// ============================================================================
// CONJUNTO CONGELADO — RUINS HISTÓRICAS (versões reprovadas 5351062, f5d1e51, d2accf6)
// ============================================================================

test('conjunto congelado RUINS históricas: 5351062, f5d1e51 e d2accf6 continuam reprovando', async () => {
  const { rolldown } = await import(
    pathToFileURL(path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs')).href
  );
  const tmpDir = mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'congelado-hist-'));
  try {
    const casos = [
      { rev: '5351062', id: 'pedra', esperada: 'angulos' },
      { rev: 'f5d1e51', id: 'colmeia', esperada: 'silhueta-e-detalhe' },
      { rev: 'f5d1e51', id: 'passaporte', esperada: 'triangulos-e-desenho' },
      { rev: 'f5d1e51', id: 'abrigo', esperada: 'luminosidade' },
      { rev: 'd2accf6', id: 'colmeia', esperada: 'variacao-cor-face' },
      { rev: 'd2accf6', id: 'passaporte', esperada: 'silhueta-e-detalhe' },
      { rev: 'd2accf6', id: 'abrigo', esperada: 'luminosidade' },
    ];
    for (const caso of casos) {
      const revDir = path.join(tmpDir, `rev-${caso.rev}-${caso.id}`);
      mkdirSync(path.join(revDir, 'pecas'), { recursive: true });
      for (const dep of ['medidas.ts', 'paleta.ts', 'geometria-utils.ts']) {
        let src;
        try {
          src = execFileSync('git', ['show', `${caso.rev}:src/scripts/prototipo-a3/${dep}`], {
            cwd: ROOT_DIR,
            encoding: 'utf8',
          });
        } catch {
          src = readFileSync(path.join(ROOT_DIR, 'src', 'scripts', 'quarto', 'vitrines', 'mini-mundos', 'tracefarm', dep), 'utf8');
        }
        writeFileSync(path.join(revDir, dep), src, 'utf8');
      }
      const pieceSrc = execFileSync('git', ['show', `${caso.rev}:src/scripts/prototipo-a3/pecas/${caso.id}.ts`], {
        cwd: ROOT_DIR,
        encoding: 'utf8',
      });
      const entry = path.join(revDir, 'pecas', `${caso.id}.ts`);
      writeFileSync(entry, pieceSrc, 'utf8');
      const out = path.join(revDir, `${caso.id}.mjs`);
      const b = await rolldown({ input: entry, external: ['three'] });
      await b.write({ file: out, format: 'es', codeSplitting: false });
      await b.close();
      const rel = await avaliarModuloPeca(out, { gerarPngs: false });
      assert.equal(rel.veredito, 'FAIL', `${caso.rev} (${caso.id}) deve continuar FAIL`);
      assert.ok(
        regrasFalhas(rel).includes(caso.esperada),
        `${caso.rev} (${caso.id}) deveria reprovar em "${caso.esperada}", mas falhou em ${JSON.stringify(regrasFalhas(rel))}`,
      );
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
