import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { avaliarModuloPeca } from '../gate.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const DIR_LOW_POLY = path.resolve(DIR_ATUAL, '..');
const DIR_FIXTURES = path.join(DIR_LOW_POLY, 'pecas-teste');
const GATE_CLI = path.join(DIR_LOW_POLY, 'gate.mjs');

function regrasReprovadas(relatorio) {
  return relatorio.regras.filter((r) => r.status === 'FAIL').map((r) => r.id);
}

test('fixture boa: pedra-boa.mjs (natureza) passa sem nenhum FAIL', async () => {
  const rel = await avaliarModuloPeca(path.join(DIR_FIXTURES, 'pedra-boa.mjs'), { gerarPngs: false });
  assert.equal(rel.veredito, 'PASS', `regras falhas: ${JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL'))}`);
  assert.deepEqual(regrasReprovadas(rel), []);
});

test('fixture boa: caixa-fabricada-boa.mjs (fabricado) passa sem nenhum FAIL', async () => {
  const rel = await avaliarModuloPeca(path.join(DIR_FIXTURES, 'caixa-fabricada-boa.mjs'), { gerarPngs: false });
  assert.equal(rel.veredito, 'PASS', `regras falhas: ${JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL'))}`);
  assert.deepEqual(regrasReprovadas(rel), []);
});

const CASOS_RUINS = [
  { arquivo: 'esfera-subdividida.mjs', regraEsperada: 'angulos' },
  { arquivo: 'ruido-por-triangulo.mjs', regraEsperada: 'variacao-cor-face' },
  { arquivo: 'preto-puro.mjs', regraEsperada: 'luminosidade' },
  { arquivo: 'sem-semente.mjs', regraEsperada: 'determinismo' },
  { arquivo: 'fenda-nao-indexada.mjs', regraEsperada: 'topologia-fechamento' },
  { arquivo: 'triangulos-demais.mjs', regraEsperada: 'triangulos-e-desenho' },
  { arquivo: 'material-com-map.mjs', regraEsperada: 'material-e-codigo' },
];

for (const caso of CASOS_RUINS) {
  test(`fixture ruim: ${caso.arquivo} reprova exclusivamente por ${caso.regraEsperada}`, async () => {
    const rel = await avaliarModuloPeca(path.join(DIR_FIXTURES, caso.arquivo), { gerarPngs: false });
    assert.equal(rel.veredito, 'FAIL');
    assert.deepEqual(
      regrasReprovadas(rel),
      [caso.regraEsperada],
      `esperado falhar só em [${caso.regraEsperada}], mas falhou em ${JSON.stringify(regrasReprovadas(rel))}`,
    );
  });
}

test('CLI gate.mjs sai com código 0 em peça boa, grava relatorio.json, relatorio.md e PNGs, e sai com != 0 em peça ruim', () => {
  const pastaTmp = mkdtempSync(path.join(tmpdir(), 'gate-low-poly-'));
  try {
    execFileSync(
      process.execPath,
      [GATE_CLI, path.join(DIR_FIXTURES, 'pedra-boa.mjs'), '--saida', pastaTmp],
      { stdio: 'pipe' },
    );

    const jsonPath = path.join(pastaTmp, 'relatorio.json');
    const mdPath = path.join(pastaTmp, 'relatorio.md');
    const pngPath = path.join(pastaTmp, 'silhueta-quarto-desktop-frente.png');

    assert.ok(existsSync(jsonPath), 'relatorio.json deve existir');
    assert.ok(existsSync(mdPath), 'relatorio.md deve existir');
    assert.ok(existsSync(pngPath), 'PNG de silhueta deve existir');

    const json = JSON.parse(readFileSync(jsonPath, 'utf8'));
    assert.equal(json.veredito, 'PASS');
    const md = readFileSync(mdPath, 'utf8');
    assert.ok(md.includes('PASS'));
    assert.ok(md.includes('HUMANO'));

    let codigoRuim = 0;
    try {
      execFileSync(
        process.execPath,
        [GATE_CLI, path.join(DIR_FIXTURES, 'preto-puro.mjs')],
        { stdio: 'pipe' },
      );
    } catch (err) {
      codigoRuim = err.status;
    }
    assert.notEqual(codigoRuim, 0, 'peça ruim deve sair com código diferente de 0');
  } finally {
    rmSync(pastaTmp, { recursive: true, force: true });
  }
});
