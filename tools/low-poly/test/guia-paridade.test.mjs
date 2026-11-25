import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIMITES } from '../limites.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(DIR_ATUAL, '..', '..', '..');
const GUIA_PATH = path.join(ROOT_DIR, 'docs', 'guia-low-poly.md');

function fmtPt(num, casas) {
  const s = Number(num).toFixed(casas).replace('.', ',');
  return s;
}

function fmtMilhar(num) {
  return String(num).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

test('paridade guia × código: todos os limites numéricos de limites.mjs batem número por número com docs/guia-low-poly.md', () => {
  const guiaBruto = readFileSync(GUIA_PATH, 'utf8');
  const guia = guiaBruto.replace(/[`*]/g, '');

  const esperar = (trecho, rotulo) => {
    const alvo = trecho.replace(/[`*]/g, '');
    assert.ok(
      guia.includes(alvo),
      `Guia (${GUIA_PATH}) não contém "${alvo}" para ${rotulo}`,
    );
  };

  // 1) Material
  esperar(`roughness ≥ ${fmtPt(LIMITES.material.roughnessMin, 2)}`, 'material.roughnessMin');
  esperar(`metalness ≤ ${fmtPt(LIMITES.material.metalnessMax, 2)}`, 'material.metalnessMax');
  esperar(`emissive ≤ ${fmtPt(LIMITES.material.emissiveIntensidadeMax, 2)}`, 'material.emissiveIntensidadeMax');

  // 2) Chanfro distribuído
  esperar(
    `${fmtPt(LIMITES.chanfro.minFracaoH * 100, 2)}–${fmtPt(LIMITES.chanfro.maxFracaoH * 100, 2)}% H`,
    'chanfro faixa H',
  );
  esperar(`≥ ${LIMITES.chanfro.minFaixasNaFaixa}`, 'chanfro.minFaixasNaFaixa');
  esperar(`≥ ${Math.round(LIMITES.chanfro.minFracaoQuinasExternas * 100)}%`, 'chanfro.minFracaoQuinasExternas');
  esperar(`≥ ${Math.round(LIMITES.chanfro.minFracaoAreaCascasComChanfro * 100)}%`, 'chanfro.minFracaoAreaCascasComChanfro');
  esperar(`≥ ${Math.round(LIMITES.chanfro.minFracaoAreaCascaPrincipal * 100)}%`, 'chanfro.minFracaoAreaCascaPrincipal');

  // 3) Ângulos e orgânico
  esperar(`≤ ${LIMITES.angulos.maxPorcentagemFaixaProibida}%`, 'angulos.maxPorcentagemFaixaProibida');
  esperar(
    `${LIMITES.angulos.medianaNaturezaMinGraus}–${LIMITES.angulos.medianaNaturezaMaxGraus}°`,
    'angulos mediana natureza',
  );
  const org = LIMITES.angulos.organicoEsculpido;
  esperar(`≤ ${org.maxPorcentagemFaixaProibida}%`, 'organicoEsculpido.maxPorcentagemFaixaProibida');
  esperar(`${org.medianaMinGraus}–${org.medianaMaxGraus}°`, 'organicoEsculpido mediana');
  esperar(`≥ ${org.minFacetasCasca}`, 'organicoEsculpido.minFacetasCasca');
  esperar(`≤ ${Math.round(org.maxFracaoAreaCascasPequenas * 100)}%`, 'organicoEsculpido.maxFracaoAreaCascasPequenas');

  // 4) Tamanhos
  esperar(`${fmtPt(LIMITES.tamanhos.razaoMaiorMenorMin, 1)}×`, 'tamanhos.razaoMaiorMenorMin');

  // 5) Paleta, R9 e R11
  const pal = LIMITES.paleta;
  esperar(`${pal.familiasMin}–${pal.familiasMax}`, 'paleta.familiasMin-Max');
  esperar(`≤ ${pal.maxCoresBase}`, 'paleta.maxCoresBase');
  esperar(`${fmtPt(pal.degrauDeltaLMin, 2)}–${fmtPt(pal.degrauDeltaLMax, 2)}`, 'paleta.degrauDeltaL');
  esperar(`${pal.degrauDeltaHMinGraus}–${pal.degrauDeltaHMaxGraus}°`, 'paleta.degrauDeltaH');
  esperar(`${fmtPt(pal.luminosidadeMin, 2)} ≤ L ≤ ${fmtPt(pal.luminosidadeMax, 2)}`, 'paleta.luminosidade geral');
  esperar(`≤ ${Math.round(pal.nucleoLuzMaxFracaoArea * 100)}%`, 'paleta.nucleoLuzMaxFracaoArea');
  esperar(
    `${fmtPt(pal.paredeCaiadaLMin, 2)} ≤ L ≤ ${fmtPt(pal.paredeCaiadaLMax, 3)}`,
    'paleta.paredeCaiada L',
  );
  esperar(
    `${fmtPt(pal.paredeCaiadaCMin, 3)} ≤ C ≤ ${fmtPt(pal.paredeCaiadaCMax, 3)}`,
    'paleta.paredeCaiada C',
  );
  esperar(`${fmtPt(pal.telaLMin, 2)} ≤ L ≤ ${fmtPt(pal.telaLMax, 2)}`, 'paleta.tela L');
  esperar(`≤ ${Math.round(pal.telaMaxFracaoArea * 100)}%`, 'paleta.telaMaxFracaoArea');
  esperar(`≤ ${Math.round(pal.frestaMaxFracaoArea * 100)}%`, 'paleta.frestaMaxFracaoArea');
  esperar(`ΔL ≤ ${fmtPt(pal.fendaEscuraMaxDeltaL, 2)}`, 'paleta.fendaEscuraMaxDeltaL');
  esperar(`ΔH ≤ ${pal.fendaEscuraMaxDeltaHGraus}°`, 'paleta.fendaEscuraMaxDeltaHGraus');
  esperar(`ΔC ≤ +${fmtPt(pal.fendaEscuraMaxDeltaC, 2)}`, 'paleta.fendaEscuraMaxDeltaC');
  esperar(`≤ ${Math.round(pal.fendaEscuraMaxFracaoArea * 100)}%`, 'paleta.fendaEscuraMaxFracaoArea');
  esperar(`≥ ${Math.round(pal.fendaEscuraMinFracaoAreaFamiliaPeca * 100)}%`, 'paleta.fendaEscuraMinFracaoAreaFamiliaPeca');
  esperar(`≥ ${Math.round(pal.fendaEscuraMinFracaoContorno * 100)}%`, 'paleta.fendaEscuraMinFracaoContorno');
  esperar(`≤ ${fmtPt(pal.fendaEscuraProximidade3DMaxFracaoH * 100, 2)}% H`, 'paleta.fendaEscuraProximidade3DMaxFracaoH');
  esperar(`≤ ${fmtPt(pal.fendaEscuraDistMaxFracaoH * 100, 2)}% H`, 'paleta.fendaEscuraDistMaxFracaoH');
  esperar(`≤ ${Math.round(pal.maxFracaoIlhasUnitarias * 100)}%`, 'paleta.maxFracaoIlhasUnitarias');

  // 6) LOD simplificada e Mini-mundo
  esperar(`${Math.round(LIMITES.lodSimplificada.maxDiffCaixaFracao * 100)}%`, 'lodSimplificada.maxDiffCaixaFracao');
  esperar(`±${Math.round(LIMITES.lodSimplificada.corDominanteMaxDiffFracaoArea * 100)} pp`, 'lodSimplificada.corDominanteMaxDiffFracaoArea');
  esperar(`≤ ${fmtMilhar(LIMITES.miniMundo.maxTriangulos)}`, 'miniMundo.maxTriangulos');
  esperar(`≤ ${LIMITES.miniMundo.maxChamadasDesenho}`, 'miniMundo.maxChamadasDesenho');

  // 7) Todas as 5 famílias: orçamentos por tipo, R6 corpo e texto vetorial
  for (const [famId, fam] of Object.entries(LIMITES.familias)) {
    esperar(`\`${famId}\``, `família ${famId}`);
    esperar(
      `≥ ${fmtPt(fam.detalheMinimo2DFracaoH * 100, 2)}% H / ≥ ${fmtPt(fam.detalheMinimoRaizArea3DFracaoH * 100, 2)}% H / ≥ ${fmtPt(fam.detalheMinimoLargura3DFracaoH * 100, 2)}% H`,
      `família ${famId} detalhe mínimo R6`,
    );
    for (const tipo of fam.tipos) {
      const faixa = LIMITES.triangulosPorTipo[tipo];
      const faixaTxt = `${fmtMilhar(faixa.min)}–${fmtMilhar(faixa.max)}`;
      esperar(faixaTxt, `orçamento ${tipo} (${faixaTxt})`);
    }
    if (fam.textoVetorial) {
      const tv = fam.textoVetorial;
      esperar(`${fmtMilhar(tv.triangulosMin)}–${fmtMilhar(tv.triangulosMax)}`, `${famId}.textoVetorial tris`);
      esperar(`≤ ${fmtMilhar(tv.triangulosSimplificadaMax)}`, `${famId}.textoVetorial LOD`);
      esperar(`≤ ${tv.maxChamadasDesenhoPeca}`, `${famId}.textoVetorial calls`);
      esperar(`≤ ${fmtPt(tv.relevoMaxFracaoH * 100, 2)}% H`, `${famId}.textoVetorial relevo`);
      esperar(`≤ ${Math.round(tv.areaTipograficaMaxFracaoMalha * 100)}%`, `${famId}.textoVetorial areaMalha`);
      esperar(`≤ ${Math.round(tv.areaTipograficaMaxFracaoPeca * 100)}%`, `${famId}.textoVetorial areaPeca`);
      esperar(`≥ ${fmtPt(tv.detalheMinimoFacetaFracaoH * 100, 2)}% H`, `${famId}.textoVetorial sqrtA3`);
      esperar(`≤ ${tv.maxPorcentagemFaixaProibida}%`, `${famId}.textoVetorial 3-12°`);
    }
  }
});

test('guia contém lista de conferência visual (≤ 10 perguntas com captura) e não promete "nada falso escapa"', () => {
  const guia = readFileSync(GUIA_PATH, 'utf8');
  assert.ok(guia.includes('## 6. Lista de conferência visual obrigatória do crítico'));
  const sec6 = guia.split('## 6. Lista de conferência visual obrigatória do crítico')[1].split('## 7.')[0];
  const linhasPerguntas = sec6
    .split(/\r?\n/)
    .filter((l) => /^\|\s*\d+\s*\|/.test(l));
  assert.ok(
    linhasPerguntas.length >= 5 && linhasPerguntas.length <= 10,
    `esperava entre 5 e 10 perguntas na conferência visual, encontrado ${linhasPerguntas.length}`,
  );
  // Ataques da R2 explicitamente delegados à conferência visual
  for (const ataque of ['fake-r2-09a', 'fake-r2-08', 'fake-r2-03b', 'fake-r2-04', 'fake-r2-06c', 'fake-r2-02b', 'fake-r2-01b']) {
    assert.ok(sec6.includes(ataque), `lista de conferência visual deve citar nominalmente "${ataque}"`);
  }
  // Cada linha tem captura na 4ª coluna (não vazia)
  for (const l of linhasPerguntas) {
    const cols = l.split('|').map((c) => c.trim()).filter(Boolean);
    assert.equal(cols.length, 4, `linha malformada na tabela de conferência visual: ${l}`);
    assert.ok(cols[3].length >= 5, `captura ausente na pergunta: ${l}`);
  }
  // Não promete que nada falso escapa
  assert.ok(!/todas as peças falsas.*são barradas/i.test(guia), 'guia não deve prometer que todas as peças falsas são barradas');
});
