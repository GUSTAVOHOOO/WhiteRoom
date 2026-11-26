import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { PERGUNTAS_CONFERENCIA } from '../conferencia.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const DIR_LOW_POLY = path.resolve(DIR_ATUAL, '..');
const GATE_CLI = path.join(DIR_LOW_POLY, 'gate.mjs');
const PLACA_PATH = path.join(DIR_ATUAL, 'conjunto-congelado', 'boa-02-placa-com-texto.mjs');

test('item 6 — perguntas de conferência são no máximo 10 e todas auto-contidas (imagem, SIM, NÃO e exemplos)', () => {
  assert.ok(PERGUNTAS_CONFERENCIA.length >= 8 && PERGUNTAS_CONFERENCIA.length <= 10);
  for (let i = 0; i < PERGUNTAS_CONFERENCIA.length; i++) {
    const q = PERGUNTAS_CONFERENCIA[i];
    assert.equal(q.numero, i + 1);
    assert.ok(q.titulo.length >= 8);
    assert.ok(q.imagem.length >= 8, `Q${q.numero} deve indicar qual imagem olhar`);
    assert.ok(q.sim.length >= 15, `Q${q.numero} deve explicar o que é SIM`);
    assert.ok(q.nao.length >= 15, `Q${q.numero} deve explicar o que é NÃO`);
    assert.ok(q.exemploSim.length >= 10, `Q${q.numero} deve dar exemplo de SIM`);
    assert.ok(q.exemploNao.length >= 10, `Q${q.numero} deve dar exemplo de NÃO`);
  }
});

test('item 6 — gate.mjs --saida gera sozinho numa pasta só TODAS as vistas pedidas, folha-conferencia.png e conferencia-visual.md', async () => {
  const pastaTmp = mkdtempSync(path.join(tmpdir(), 'gate-conferencia-r4-'));
  try {
    execFileSync(process.execPath, [GATE_CLI, PLACA_PATH, '--saida', pastaTmp], { stdio: 'pipe' });

    const esperados = [
      'relatorio.json',
      'relatorio.md',
      'conferencia-visual.md',
      'folha-conferencia.png',
      'silhueta-quarto-desktop-frente.png',
      'silhueta-quarto-desktop-tres-quartos.png',
      'silhueta-quarto-desktop-lateral.png',
      'vista-frente-cor.png',
      'vista-frente-cinza.png',
      'vista-tres-quartos-cor.png',
      'vista-tres-quartos-cinza.png',
      'vista-8-azimutes-cinza.png',
      'vista-celular-390px.png',
      'vista-vitrine-cor.png',
      'vista-vitrine-id.png',
      'vista-quarto-vs-aproximacao.png',
    ];
    for (const arq of esperados) {
      const fp = path.join(pastaTmp, arq);
      assert.ok(existsSync(fp), `Arquivo obrigatório ausente na pasta do gate: ${arq}`);
    }

    // Confere dimensões reais do PNG de celular (390 px) e da folha consolidada
    const metaCel = await sharp(path.join(pastaTmp, 'vista-celular-390px.png')).metadata();
    assert.equal(metaCel.width, 390, 'vista-celular-390px.png deve ter largura 390 px');

    const metaFolha = await sharp(path.join(pastaTmp, 'folha-conferencia.png')).metadata();
    assert.equal(metaFolha.width, 1680);
    assert.ok(metaFolha.height > 1200, 'folha-conferencia.png deve conter as vistas + as 10 perguntas embaixo');

    const mdConf = readFileSync(path.join(pastaTmp, 'conferencia-visual.md'), 'utf8');
    for (let n = 1; n <= PERGUNTAS_CONFERENCIA.length; n++) {
      assert.ok(mdConf.includes(`## ${n}.`), `conferencia-visual.md deve numerar a pergunta ${n}`);
    }
  } finally {
    rmSync(pastaTmp, { recursive: true, force: true });
  }
});
