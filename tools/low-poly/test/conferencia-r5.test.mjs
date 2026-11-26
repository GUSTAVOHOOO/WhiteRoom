import { resolverEntradaPecaTraceFarm } from './_resolver-peca-tracefarm.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { avaliarModuloPeca } from '../gate.mjs';
import { analisarGeometria } from '../geometria.mjs';
import { renderizarVistaRgb, escolherCorIdPeca } from '../conferencia.mjs';
import { linearSrgbParaOklab, hexParaOklab, deltaEOklab } from '../cor.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(DIR_ATUAL, '..', '..', '..');

async function empacotarReal(arqTs, tmpDir) {
  const { rolldown } = await import(
    pathToFileURL(path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs')).href
  );
  const out = path.join(tmpDir, arqTs.replace('.ts', '.mjs'));
  const b = await rolldown({
    input: resolverEntradaPecaTraceFarm(ROOT_DIR, arqTs, tmpDir),
    external: ['three'],
  });
  await b.write({ file: out, format: 'es', codeSplitting: false });
  await b.close();
  return out;
}

test('item 2 (R5) — Passaporte flutuante NÃO afunda no pedestal (Painel 5): 0 pixels do livro ocluídos pelo pedestal', async () => {
  const tmpDir = mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'conf-r5-pass-'));
  try {
    const outMjs = await empacotarReal('passaporte.ts', tmpDir);
    const mod = await import(pathToFileURL(outMjs).href);
    const alturaH = mod.ficha.alturaH ?? 1.0;
    const geom = analisarGeometria(mod.criarPeca(mod.semente ?? mod.ficha.id), { alturaH });

    const corId = escolherCorIdPeca(geom, mod.ficha);
    // Compara render com pedestal (modo id oficial) vs sem pedestal (mesma câmera e enquadramento)
    const pngComPed = renderizarVistaRgb(geom, {
      largura: 420,
      altura: 340,
      supersample: 1,
      modo: 'id',
      azimuteGraus: 12,
      elevacaoGraus: 16,
      fatorDist: 1.65,
      linhaChaoY0: false,
      alturaH,
      apoio: mod.ficha.apoio,
      corIdRgb: corId.rgb,
      desenharPedestal: true,
    });
    const pngSemPed = renderizarVistaRgb(geom, {
      largura: 420,
      altura: 340,
      supersample: 1,
      modo: 'id',
      azimuteGraus: 12,
      elevacaoGraus: 16,
      fatorDist: 1.65,
      linhaChaoY0: false,
      alturaH,
      apoio: mod.ficha.apoio,
      corIdRgb: corId.rgb,
      desenharPedestal: false,
    });

    const rawCom = await sharp(pngComPed).raw().toBuffer();
    const rawSem = await sharp(pngSemPed).raw().toBuffer();
    let pxCom = 0;
    let pxSem = 0;
    let pxPedestal = 0;
    for (let i = 0; i < rawCom.length; i += 3) {
      if (rawCom[i] === corId.rgb[0] && rawCom[i + 1] === corId.rgb[1] && rawCom[i + 2] === corId.rgb[2]) pxCom++;
      if (rawSem[i] === corId.rgb[0] && rawSem[i + 1] === corId.rgb[1] && rawSem[i + 2] === corId.rgb[2]) pxSem++;
      if (rawCom[i] === 64 && rawCom[i + 1] === 64 && rawCom[i + 2] === 64) pxPedestal++;
    }
    assert.ok(pxSem > 1000, `Passaporte deveria aparecer no modo ID (px=${pxSem})`);
    assert.ok(pxPedestal > 500, `Pedestal deveria aparecer visível abaixo do Passaporte (px=${pxPedestal})`);
    assert.equal(
      pxCom,
      pxSem,
      `Passaporte flutuante teve ${pxSem - pxCom} pixel(s) engolido(s)/ocluído(s) pelo pedestal!`,
    );
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('item 2 (R5) — modo ID usa paleta oficial CORES_ID que não se confunde com a peça nem usa [230,184,0]', async () => {
  const tmpDir = mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'conf-r5-id-'));
  try {
    for (const arq of ['colmeia.ts', 'passaporte.ts', 'arvore.ts', 'pedra.ts', 'abrigo.ts']) {
      const outMjs = await empacotarReal(arq, tmpDir);
      const mod = await import(pathToFileURL(outMjs).href);
      const geom = analisarGeometria(mod.criarPeca(mod.semente ?? mod.ficha.id), { alturaH: mod.ficha.alturaH ?? 1.0 });
      const corId = escolherCorIdPeca(geom, mod.ficha);
      assert.notDeepEqual(corId.rgb, [230, 184, 0], `${arq} não pode usar o amarelo genérico [230,184,0]`);

      // Cor ID precisa estar bem distante da cor dominante da peça (>= 0,15), da base (#404040, >= 0,10) e do fundo (#000000, >= 0,25)
      const labId = hexParaOklab(corId.hex);
      assert.ok(deltaEOklab(labId, hexParaOklab('#000000')) >= 0.25, `cor ID ${corId.hex} muito perto do fundo`);
      assert.ok(deltaEOklab(labId, hexParaOklab('#404040')) >= 0.10, `cor ID ${corId.hex} muito perto da base`);

      // Calcula cor média ponderada por área da peça (ou cor de maior área)
      const buckets = new Map();
      for (const f of geom.facetas) {
        const k = f.corLinear.map((v) => Math.round(v * 20)).join(',');
        const prev = buckets.get(k) ?? { area: 0, cor: f.corLinear };
        prev.area += f.area;
        buckets.set(k, prev);
      }
      const areaTotal = [...buckets.values()].reduce((s, b) => s + b.area, 0);
      for (const b of buckets.values()) {
        if (b.area / areaTotal < 0.10) continue;
        const labPeca = linearSrgbParaOklab(b.cor[0], b.cor[1], b.cor[2]);
        const de = deltaEOklab(labId, labPeca);
        assert.ok(
          de >= 0.15,
          `${arq}: cor ID ${corId.hex} confunde-se com cor dominante da peça (ΔE=${de.toFixed(3)} < 0,15)`,
        );
      }
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('item 2 (R5) — vista 390 px é embutida 1:1 na folha-conferencia.png sem redução nem vizinho mais próximo', async () => {
  const tmpDir = mkdtempSync(path.join(tmpdir(), 'conf-r5-390-'));
  const tmpBundle = mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'conf-r5-390b-'));
  try {
    const outMjs = await empacotarReal('passaporte.ts', tmpBundle);
    const rel = await avaliarModuloPeca(outMjs, { gerarPngs: true, pastaConferencia: tmpDir });
    assert.equal(rel.veredito, 'PASS');

    const metaCel = await sharp(path.join(tmpDir, 'vista-celular-390px.png')).metadata();
    assert.equal(metaCel.width, 390, 'vista-celular-390px.png deve ter exatamente 390 px de largura');
    const rawCel = await sharp(path.join(tmpDir, 'vista-celular-390px.png')).removeAlpha().raw().toBuffer();

    // Extrai a região exata de 390 x metaCel.height do Painel 4 na folha-conferencia.png
    const metaFolha = await sharp(path.join(tmpDir, 'folha-conferencia.png')).metadata();
    assert.equal(metaFolha.width, 1680);
    const posPainel4 = rel.conferenciaVisual?.posicaoPainelCelular390;
    assert.ok(posPainel4, 'conferenciaVisual deve informar posicaoPainelCelular390');
    assert.equal(posPainel4.width, 390, 'Painel 4 na folha deve ter largura 390 px sem redução');
    assert.equal(posPainel4.height, metaCel.height, 'Painel 4 na folha deve ter a mesma altura sem redução');

    const recorteFolha = await sharp(path.join(tmpDir, 'folha-conferencia.png'))
      .extract({ left: posPainel4.left, top: posPainel4.top, width: 390, height: metaCel.height })
      .removeAlpha()
      .raw()
      .toBuffer();

    let diffs = 0;
    for (let i = 0; i < rawCel.length; i++) {
      if (rawCel[i] !== recorteFolha[i]) diffs++;
    }
    assert.equal(diffs, 0, `Painel 4 da folha difere em ${diffs} bytes de vista-celular-390px.png (deveria ser cópia 1:1 exata)`);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
    rmSync(tmpBundle, { recursive: true, force: true });
  }
});
