import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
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
  { arquivo: 'face-invertida.mjs', regraEsperada: 'topologia-fechamento' },
  { arquivo: 'casca-invertida.mjs', regraEsperada: 'topologia-fechamento' },
  { arquivo: 'natureza-lisa.mjs', regraEsperada: 'sombreamento-natureza' },
  { arquivo: 'densidade-uniforme.mjs', regraEsperada: 'tamanhos-facetas' },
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

test('gate aceita peça aberta com DoubleSide declarado, mas reprova aberta FrontSide e fechada DoubleSide', async () => {
  const pastaTmp = mkdtempSync(path.join(tmpdir(), 'gate-doubleside-'));
  const helpersUrl = new URL('../pecas-teste/_helpers.mjs', import.meta.url).href;
  const threeUrl = import.meta.resolve('three');
  const fazerModulo = (nome, fechada, sideExpr) => {
    const arq = path.join(pastaTmp, `${nome}.mjs`);
    writeFileSync(
      arq,
      `import * as THREE from ${JSON.stringify(threeUrl)};
import { PALETA_TESTE } from ${JSON.stringify(helpersUrl)};
export const ficha = {
  id: 'tmp/${nome}',
  nome: '${nome}',
  tipo: 'tufo',
  categoria: 'fabricado',
  fechada: ${fechada},
  alturaH: 1.0,
  fraseMinima: 'lâminas cruzadas de teste para DoubleSide',
  decisaoManual: 'lâminas abertas em ângulo para teste de orientação',
};
export const paleta = PALETA_TESTE;
export function criarPeca() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0,  0.22, 0, 0,  0.11, 0.24, 0,
    0, 0, 0,  0.22, 0, 0,  0.11, 0.22, 0.14,
    0, 0, 0,  0, 0, 0.22,  0.12, 0.22, 0.11,
    0, 0, 0,  0, 0, 0.22, -0.10, 0.20, 0.11,
  ], 3));
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: paleta.familias[0].degraus[1],
    flatShading: false,
    side: ${sideExpr},
  }));
}
`,
      'utf8',
    );
    return arq;
  };

  try {
    const arqAbertaDouble = fazerModulo('aberta-double', false, 'THREE.DoubleSide');
    const relAbertaDouble = await avaliarModuloPeca(arqAbertaDouble, { gerarPngs: false });
    assert.equal(relAbertaDouble.veredito, 'PASS', `aberta DoubleSide deve passar: ${JSON.stringify(relAbertaDouble.regras.filter((r) => r.status === 'FAIL'))}`);

    const arqAbertaFront = fazerModulo('aberta-front', false, 'THREE.FrontSide');
    const relAbertaFront = await avaliarModuloPeca(arqAbertaFront, { gerarPngs: false });
    assert.deepEqual(regrasReprovadas(relAbertaFront), ['topologia-fechamento']);

    const arqFechadaDouble = fazerModulo('fechada-double', true, 'THREE.DoubleSide');
    const relFechadaDouble = await avaliarModuloPeca(arqFechadaDouble, { gerarPngs: false });
    assert.ok(
      regrasReprovadas(relFechadaDouble).includes('topologia-fechamento'),
      `fechada DoubleSide deve reprovar em topologia-fechamento: ${JSON.stringify(regrasReprovadas(relFechadaDouble))}`,
    );
  } finally {
    rmSync(pastaTmp, { recursive: true, force: true });
  }
});
