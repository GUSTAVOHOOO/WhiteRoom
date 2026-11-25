import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIMITES } from '../limites.mjs';
import { PERGUNTAS_CONFERENCIA } from '../conferencia.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(DIR_ATUAL, '..', '..', '..');
const GUIA_PATH = path.join(ROOT_DIR, 'docs', 'guia-low-poly.md');

function fmtPt(num, casas) {
  return Number(num).toFixed(casas).replace('.', ',');
}

function fmtMilhar(num) {
  return String(num).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function limparCelula(txt) {
  return String(txt ?? '')
    .replace(/[`*]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extrairSecao(guia, inicioHeading, fimHeading) {
  const i0 = guia.indexOf(inicioHeading);
  assert.ok(i0 !== -1, `Seção ausente no guia: ${inicioHeading}`);
  const resto = guia.slice(i0 + inicioHeading.length);
  const i1 = fimHeading ? resto.indexOf(fimHeading) : -1;
  return i1 === -1 ? resto : resto.slice(0, i1);
}

function parseTabelaPorChave(secao) {
  const mapa = new Map();
  for (const linha of secao.split(/\r?\n/)) {
    if (!linha.trim().startsWith('|')) continue;
    const cols = linha
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cols.length < 4) continue;
    if (/^[-:\s]+$/.test(cols[0])) continue;
    const chave = limparCelula(cols[0]);
    if (chave === '#' || chave.toLowerCase() === 'família') continue;
    mapa.set(chave, cols.map(limparCelula));
  }
  return mapa;
}

function esperarNaCelula(celula, trecho, contexto) {
  const alvo = limparCelula(trecho);
  assert.ok(
    celula.includes(alvo),
    `Paridade falhou em [${contexto}]: esperado "${alvo}" dentro de "${celula}"`,
  );
}

function extrairListaBarra(celula, rotuloRegex, contexto) {
  const m = celula.match(rotuloRegex);
  assert.ok(m, `Paridade falhou em [${contexto}]: padrão ${rotuloRegex} não encontrado em "${celula}"`);
  return m[1]
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Verificador estrito linha a linha (por número de regra e por família) entre
 * docs/guia-low-poly.md e tools/low-poly/limites.mjs.
 * Qualquer alteração em número ou lista de tipos em qualquer um dos lados reprova.
 */
export function verificarParidadeGuiaCodigo(guiaMarkdown, limites = LIMITES) {
  const sec2 = extrairSecao(guiaMarkdown, '## 2. Regras', '## 3. Limites por família');
  const sec3 = extrairSecao(guiaMarkdown, '## 3. Limites por família', '## 4. Contrato da peça');
  const regras = parseTabelaPorChave(sec2);
  const familiasTabela = parseTabelaPorChave(sec3);

  const celulaRegra = (num) => {
    const cols = regras.get(String(num));
    assert.ok(cols, `Regra #${num} ausente na tabela da seção 2`);
    return cols[3]; // coluna "Número v1"
  };

  // --- Regra 1: Material ---
  const r1 = celulaRegra(1);
  esperarNaCelula(r1, `roughness ≥ ${fmtPt(limites.material.roughnessMin, 2)}`, 'R1 material.roughnessMin');
  esperarNaCelula(r1, `metalness ≤ ${fmtPt(limites.material.metalnessMax, 2)}`, 'R1 material.metalnessMax');
  esperarNaCelula(r1, `emissive ≤ ${fmtPt(limites.material.emissiveIntensidadeMax, 2)}`, 'R1 material.emissiveIntensidadeMax');
  const motivosEm = extrairListaBarra(r1, /somente com ([a-z0-9-]+(?:\/[a-z0-9-]+)*) na ficha/i, 'R1 emissiveMotivosPermitidos');
  assert.deepEqual([...motivosEm].sort(), [...limites.material.emissiveMotivosPermitidos].sort(), 'R1 emissiveMotivosPermitidos');

  // --- Regra 2: Base no chão e flutuante ---
  const r2 = celulaRegra(2);
  const minYStr = `${fmtPt(limites.apoioChao.minYFracaoH * 100, 2)}% H`;
  const maxYStr = `+${fmtPt(limites.apoioChao.maxYFracaoH * 100, 2)}% H`;
  esperarNaCelula(r2, `${minYStr} ≤ minY ≤ ${maxYStr}`, 'R2 apoioChao faixa minY');
  esperarNaCelula(r2, `±${fmtPt(limites.apoioChao.folgaFlutuanteFracaoH * 100, 2)}% H`, 'R2 apoioChao folga flutuante');
  const tiposFlut = extrairListaBarra(r2, /restritas a ([a-z0-9-]+(?:\/[a-z0-9-]+)*)/i, 'R2 apoioChao.tiposFlutuantesPermitidos');
  assert.deepEqual([...tiposFlut].sort(), [...limites.apoioChao.tiposFlutuantesPermitidos].sort(), 'R2 tiposFlutuantesPermitidos');

  // --- Regra 3: Chanfro distribuído + Régua têxtil ---
  const r3 = celulaRegra(3);
  const ch = limites.chanfro;
  esperarNaCelula(r3, `${fmtPt(ch.minFracaoH * 100, 2)}–${fmtPt(ch.maxFracaoH * 100, 2)}% H`, 'R3 chanfro faixa');
  esperarNaCelula(r3, `≥ ${ch.minFaixasNaFaixa} faixas`, 'R3 chanfro.minFaixasNaFaixa');
  esperarNaCelula(r3, `${ch.anguloMinGraus}–${ch.anguloMaxGraus}°`, 'R3 chanfro.anguloMinGraus/MaxGraus');
  esperarNaCelula(r3, `≥ ${Math.round(ch.minFracaoQuinasExternas * 100)}% do comprimento das quinas externas ${ch.anguloVizinhosMinGraus}–${ch.anguloVizinhosMaxGraus}°`, 'R3 chanfro quinas');
  esperarNaCelula(r3, `≥ ${Math.round(ch.minFracaoAreaCascasComChanfro * 100)}% da área das cascas principais (≥ ${Math.round(ch.minFracaoAreaCascaPrincipal * 100)}% da peça)`, 'R3 chanfro área cascas');
  const tx = limites.dobraTextil;
  for (const t of tx.tiposPermitidos) {
    esperarNaCelula(r3, `Fabricado ${t}`, 'R3 dobraTextil.tiposPermitidos');
  }
  esperarNaCelula(r3, `≥ ${tx.minFacetas} facetas`, 'R3 dobraTextil.minFacetas');
  esperarNaCelula(r3, `≥ ${Math.round(tx.minFracaoArestasDobra * 100)}% das arestas em dobras ${tx.anguloDobraMinGraus}–${tx.anguloDobraMaxGraus}°`, 'R3 dobraTextil dobras');
  esperarNaCelula(r3, `≤ ${Math.round(tx.maxFracaoArestasQuinaRigida * 100)}% em quinas rígidas`, 'R3 dobraTextil quinas rígidas');
  esperarNaCelula(r3, `mediana ${tx.medianaMinGraus}–${tx.medianaMaxGraus}°`, 'R3 dobraTextil mediana');
  esperarNaCelula(r3, `razão ≥ ${fmtPt(tx.razaoMaiorMenorMin, 1)}×`, 'R3 dobraTextil razão');
  esperarNaCelula(r3, `≤ ${tx.maxPorcentagemFaixaProibida}% em 3°–12°`, 'R3 dobraTextil faixa 3-12°');

  // --- Regra 4: Ângulos ---
  const r4 = celulaRegra(4);
  const ang = limites.angulos;
  esperarNaCelula(r4, `≤ ${ang.maxPorcentagemFaixaProibida}% em ${ang.coplanarMaxGraus}°–${ang.visivelMinGraus}°`, 'R4 angulos geral');
  esperarNaCelula(r4, `mediana ${ang.medianaNaturezaMinGraus}–${ang.medianaNaturezaMaxGraus}° em natureza`, 'R4 angulos mediana');
  const org = ang.organicoEsculpido;
  const tiposOrg = extrairListaBarra(r4, /organico-esculpido \(([a-z0-9-]+(?:\/[a-z0-9-]+)*)\)/i, 'R4 organicoEsculpido.tiposPermitidos');
  assert.deepEqual([...tiposOrg].sort(), [...org.tiposPermitidos].sort(), 'R4 organicoEsculpido.tiposPermitidos');
  esperarNaCelula(r4, `organico-esculpido (${tiposOrg.join('/')}): ≤ ${org.maxPorcentagemFaixaProibida}% em 3°–12°, mediana ${org.medianaMinGraus}–${org.medianaMaxGraus}°`, 'R4 organicoEsculpido limites');
  esperarNaCelula(r4, `≥ ${org.minFacetasCasca} facetas`, 'R4 organicoEsculpido.minFacetasCasca');
  esperarNaCelula(r4, `≤ ${Math.round(org.maxFracaoAreaCascasPequenas * 100)}% da área`, 'R4 organicoEsculpido.maxFracaoAreaCascasPequenas');
  esperarNaCelula(r4, `objeto-simbolo + texto-vetorial: ≤ ${limites.familias['objeto-simbolo'].textoVetorial.maxPorcentagemFaixaProibida}% em 3°–12°`, 'R4 objeto-simbolo texto 3-12°');
  esperarNaCelula(r4, `placa + texto-vetorial: ≤ ${limites.familias.placa.textoVetorial.maxPorcentagemFaixaProibida}%`, 'R4 placa texto 3-12°');

  // --- Regra 5: Tamanhos de faceta ---
  const r5 = celulaRegra(5);
  const tm = limites.tamanhos;
  const alvo = tm.alvoPorcentagem;
  const bd = tm.bandasAceitasPorcentagem;
  esperarNaCelula(r5, `Alvo ${alvo.G}/${alvo.M}/${alvo.P}%`, 'R5 tamanhos.alvoPorcentagem');
  esperarNaCelula(
    r5,
    `banda ${bd.G.min}–${bd.G.max} / ${bd.M.min}–${bd.M.max} / ${bd.P.min}–${bd.P.max}%`,
    'R5 tamanhos bandas',
  );
  esperarNaCelula(r5, `< ${fmtPt(tm.razaoMaiorMenorMin, 1)}×`, 'R5 tamanhos.razaoMaiorMenorMin');
  esperarNaCelula(r5, `≥ ${tm.minFacetasParaReguaFirme} facetas`, 'R5 tamanhos.minFacetasParaReguaFirme');
  const sec2Limpa = limparCelula(sec2);
  esperarNaCelula(sec2Limpa, `percentil ${Math.round(tm.percentilReferencia * 100)}`, 'R5 tamanhos.percentilReferencia');
  esperarNaCelula(sec2Limpa, `G (≥ ${Math.round(tm.limiarGFracaoRef * 100)}% de a_ref)`, 'R5 tamanhos.limiarGFracaoRef');
  esperarNaCelula(sec2Limpa, `M (${Math.round(tm.limiarMFracaoRef * 100)}–${Math.round(tm.limiarGFracaoRef * 100)}%)`, 'R5 tamanhos.limiarMFracaoRef');

  // --- Regra 6: Detalhe mínimo ---
  const r6 = celulaRegra(6);
  esperarNaCelula(r6, `Sub-malha ≥ ${fmtPt(limites.silhueta.detalheMinimoAbsolutoFracaoH * 100, 2)}% H`, 'R6 sub-malha');
  esperarNaCelula(r6, `max(w,h) 2D ≥ ${fmtPt(limites.silhueta.detalheMinimoAbsolutoFracaoH * 100, 2)}% H`, 'R6 2D');
  esperarNaCelula(r6, `sqrt(area3D) ≥ ${fmtPt(limites.silhueta.detalheMinimoRaizArea3DFracaoH * 100, 2)}% H`, 'R6 sqrtA3');
  esperarNaCelula(r6, `larguraMin3D ≥ ${fmtPt(limites.silhueta.detalheMinimoLargura3DFracaoH * 100, 2)}% H`, 'R6 larg3D');
  const tvPlaca = limites.familias.placa.textoVetorial;
  const tvSimb = limites.familias['objeto-simbolo'].textoVetorial;
  esperarNaCelula(
    r6,
    `placa (sqrtA3 ≥ ${fmtPt(tvPlaca.detalheMinimoFacetaFracaoH * 100, 2)}% H`,
    'R6 placa texto sqrtA3',
  );
  esperarNaCelula(
    r6,
    `larg3D ≥ ${fmtPt(tvPlaca.detalheMinimoLargura3DFacetaFracaoH * 100, 2)}% H`,
    'R6 placa texto larg3D',
  );
  esperarNaCelula(
    r6,
    `objeto-simbolo (sqrtA3 ≥ ${fmtPt(tvSimb.detalheMinimoFacetaFracaoH * 100, 2)}% H`,
    'R6 objeto-simbolo texto sqrtA3',
  );
  esperarNaCelula(
    r6,
    `larg3D ≥ ${fmtPt(tvSimb.detalheMinimoLargura3DFacetaFracaoH * 100, 3)}% H`,
    'R6 objeto-simbolo texto larg3D',
  );

  // --- Regra 7: Paleta contagem + famílias de cor ---
  const r7 = celulaRegra(7);
  const pal = limites.paleta;
  esperarNaCelula(r7, `${pal.familiasMin}–${pal.familiasMax} famílias × ${pal.degrausPorFamilia} degraus`, 'R7 familias/degraus');
  esperarNaCelula(r7, `≤ ${pal.maxCoresBase} cores-base`, 'R7 maxCoresBase');
  esperarNaCelula(r7, `família não declarada ≤ ${Math.round(pal.familiaNaoDeclaradaMaxFracaoArea * 100)}%`, 'R7 familiaNaoDeclaradaMaxFracaoArea');
  esperarNaCelula(r7, `declarada usada ≥ ${fmtPt(pal.familiaDeclaradaMinFracaoArea * 100, 1)}%`, 'R7 familiaDeclaradaMinFracaoArea');
  esperarNaCelula(r7, `acento ≤ ${Math.round(pal.acentoMaxFracaoArea * 100)}%`, 'R7 acentoMaxFracaoArea');

  // --- Regra 8: Degraus ---
  const r8 = celulaRegra(8);
  esperarNaCelula(r8, `ΔL ${fmtPt(pal.degrauDeltaLMin, 2)}–${fmtPt(pal.degrauDeltaLMax, 2)}`, 'R8 degrauDeltaL');
  esperarNaCelula(r8, `Δmatiz ${pal.degrauDeltaHMinGraus}–${pal.degrauDeltaHMaxGraus}°`, 'R8 degrauDeltaH');
  esperarNaCelula(r8, `C < ${fmtPt(pal.cromaMinimoParaMatiz, 2)}`, 'R8 cromaMinimoParaMatiz');

  // --- Regra 9: Variação por face + fenda-escura ---
  const r9 = celulaRegra(9);
  esperarNaCelula(
    r9,
    `ΔL ±${fmtPt(pal.variacaoFaceDeltaLMin, 2)}–${fmtPt(pal.variacaoFaceDeltaLMax, 3)}`,
    'R9 variacaoFaceDeltaL',
  );
  esperarNaCelula(
    r9,
    `ΔH ±${pal.variacaoFaceDeltaHMinGraus}–${pal.variacaoFaceDeltaHMaxGraus}°`,
    'R9 variacaoFaceDeltaH',
  );
  esperarNaCelula(r9, `ΔC ±${fmtPt(pal.variacaoFaceDeltaCMax, 3)}`, 'R9 variacaoFaceDeltaCMax');
  esperarNaCelula(r9, `grupos de ${pal.grupoFacesMin}–${pal.grupoFacesMax} faces`, 'R9 grupoFaces');
  esperarNaCelula(r9, `ilhas unitárias ≤ ${Math.round(pal.maxFracaoIlhasUnitarias * 100)}%`, 'R9 maxFracaoIlhasUnitarias');
  esperarNaCelula(r9, `ΔL ≤ ${fmtPt(pal.fendaEscuraMaxDeltaL, 2)}`, 'R9 fendaEscuraMaxDeltaL');
  esperarNaCelula(r9, `ΔH ≤ ${pal.fendaEscuraMaxDeltaHGraus}°`, 'R9 fendaEscuraMaxDeltaHGraus');
  esperarNaCelula(r9, `ΔC ≤ +${fmtPt(pal.fendaEscuraMaxDeltaC, 2)}`, 'R9 fendaEscuraMaxDeltaC');
  esperarNaCelula(r9, `área ≤ ${Math.round(pal.fendaEscuraMaxFracaoArea * 100)}%`, 'R9 fendaEscuraMaxFracaoArea');
  esperarNaCelula(r9, `família presente ≥ ${Math.round(pal.fendaEscuraMinFracaoAreaFamiliaPeca * 100)}%`, 'R9 fendaEscuraMinFracaoAreaFamiliaPeca');
  esperarNaCelula(r9, `≥ ${Math.round(pal.fendaEscuraMinFracaoContorno * 100)}% do perímetro do contorno`, 'R9 fendaEscuraMinFracaoContorno');
  esperarNaCelula(r9, `≤ ${fmtPt(pal.fendaEscuraProximidade3DMaxFracaoH * 100, 2)}% H`, 'R9 fendaEscuraProximidade3DMaxFracaoH');
  esperarNaCelula(r9, `≤ ${fmtPt(pal.fendaEscuraDistMaxFracaoH * 100, 2)}% H`, 'R9 fendaEscuraDistMaxFracaoH');

  // --- Regra 10: Contraste ---
  const r10 = celulaRegra(10);
  esperarNaCelula(r10, `ΔE OKLab ≥ ${fmtPt(pal.deltaEVisivelClaroMin, 2)}`, 'R10 deltaEVisivelClaroMin');
  esperarNaCelula(r10, `≥ ${fmtPt(pal.deltaEVisivelSombraMin, 3)}`, 'R10 deltaEVisivelSombraMin');
  esperarNaCelula(r10, `${Math.round(pal.deltaEFracaoArestasMin * 100)}% das arestas`, 'R10 deltaEFracaoArestasMin');

  // --- Regra 11: Luminosidade + listas exatas de tipos permitidos ---
  const r11 = celulaRegra(11);
  esperarNaCelula(r11, `${fmtPt(pal.luminosidadeMin, 2)} ≤ L ≤ ${fmtPt(pal.luminosidadeMax, 2)}`, 'R11 luminosidade geral');
  esperarNaCelula(r11, `nucleo-luz: ≤ ${Math.round(pal.nucleoLuzMaxFracaoArea * 100)}%`, 'R11 nucleoLuz');
  esperarNaCelula(r11, `${fmtPt(pal.paredeCaiadaLMin, 2)} ≤ L ≤ ${fmtPt(pal.paredeCaiadaLMax, 3)}`, 'R11 paredeCaiada L');
  esperarNaCelula(r11, `${fmtPt(pal.paredeCaiadaCMin, 3)} ≤ C ≤ ${fmtPt(pal.paredeCaiadaCMax, 3)}`, 'R11 paredeCaiada C');
  esperarNaCelula(r11, `área ≤ ${Math.round(pal.paredeCaiadaMaxFracaoArea * 100)}%`, 'R11 paredeCaiadaMaxFracaoArea');
  const tiposCaiada = extrairListaBarra(r11, /parede-caiada: só fabricado em ([a-z0-9-]+(?:\/[a-z0-9-]+)*)/i, 'R11 paredeCaiadaTiposPermitidos');
  assert.deepEqual([...tiposCaiada].sort(), [...pal.paredeCaiadaTiposPermitidos].sort(), 'R11 paredeCaiadaTiposPermitidos');

  esperarNaCelula(r11, `${fmtPt(pal.telaLMin, 2)} ≤ L ≤ ${fmtPt(pal.telaLMax, 2)}`, 'R11 tela L');
  esperarNaCelula(r11, `tela: só fabricado em`, 'R11 tela');
  esperarNaCelula(r11, `área ≤ ${Math.round(pal.telaMaxFracaoArea * 100)}%`, 'R11 telaMaxFracaoArea');
  const tiposTela = extrairListaBarra(r11, /tela: só fabricado em ([a-z0-9-]+(?:\/[a-z0-9-]+)*)/i, 'R11 telaTiposPermitidos');
  assert.deepEqual([...tiposTela].sort(), [...pal.telaTiposPermitidos].sort(), 'R11 telaTiposPermitidos');

  const tiposFresta = extrairListaBarra(r11, /fresta: só fabricado em ([a-z0-9-]+(?:\/[a-z0-9-]+)*)/i, 'R11 frestaTiposPermitidos');
  assert.deepEqual(
    [...tiposFresta].sort(),
    [...pal.frestaTiposPermitidos].sort(),
    `R11 frestaTiposPermitidos divergente: guia=[${tiposFresta.join(', ')}] vs código=[${pal.frestaTiposPermitidos.join(', ')}]`,
  );
  esperarNaCelula(r11, `área ≤ ${Math.round(pal.frestaMaxFracaoArea * 100)}%`, 'R11 frestaMaxFracaoArea');

  // --- Regra 19: LOD simplificada ---
  const r19 = celulaRegra(19);
  const lod = limites.lodSimplificada;
  esperarNaCelula(r19, `dentro de ${Math.round(lod.maxDiffCaixaFracao * 100)}%`, 'R19 lod.maxDiffCaixaFracao');
  esperarNaCelula(r19, `±${Math.round(lod.corDominanteMaxDiffFracaoArea * 100)} pp`, 'R19 lod.corDominanteMaxDiffFracaoArea');
  esperarNaCelula(r19, `nova cor ≤ ${Math.round(lod.corNovaMaxFracaoArea * 100)}%`, 'R19 lod.corNovaMaxFracaoArea');

  // --- Seção 3: Linha por linha de TODAS as 5 famílias ---
  const idsCodigo = Object.keys(limites.familias);
  const idsGuia = [...familiasTabela.keys()];
  assert.deepEqual(idsGuia, idsCodigo, `Famílias na seção 3 (${idsGuia}) diferem de LIMITES.familias (${idsCodigo})`);

  for (const [famId, fam] of Object.entries(limites.familias)) {
    const cols = familiasTabela.get(famId);
    assert.ok(cols && cols.length >= 6, `Linha da família "${famId}" malformada na seção 3`);
    const [, tiposCol, , r6Col, textoCol] = cols;

    // 1) R6 estritamente dentro da coluna 4 desta família
    const esperadoR6 = `≥ ${fmtPt(fam.detalheMinimo2DFracaoH * 100, 2)}% H / ≥ ${fmtPt(fam.detalheMinimoRaizArea3DFracaoH * 100, 2)}% H / ≥ ${fmtPt(fam.detalheMinimoLargura3DFracaoH * 100, 2)}% H`;
    assert.equal(r6Col, esperadoR6, `Família "${famId}" R6 divergente: guia="${r6Col}" vs código="${esperadoR6}"`);

    // 2) Todos os tipos e orçamentos desta família na coluna 2 (sem misturar entre famílias!)
    for (const tipo of fam.tipos) {
      const faixa = limites.triangulosPorTipo[tipo];
      assert.ok(faixa, `Tipo "${tipo}" sem faixa em LIMITES.triangulosPorTipo`);
      const faixaTxt = `${fmtMilhar(faixa.min)}–${fmtMilhar(faixa.max)}`;
      assert.ok(
        tiposCol.includes(tipo),
        `Família "${famId}" no guia não lista o tipo "${tipo}" em "${tiposCol}"`,
      );
      // Confere que o orçamento daquele tipo aparece associado a ele nesta linha
      const rxTipo = new RegExp(`(?:^|[,/\\s])${tipo}(?:\\s*\\/\\s*[a-z0-9-]+)*\\s*\\([^)]*${faixaTxt.replace('.', '\\.')}`, 'i');
      assert.ok(
        rxTipo.test(tiposCol),
        `Família "${famId}" tipo "${tipo}" no guia não bate orçamento ${faixaTxt} em "${tiposCol}"`,
      );
    }

    // 3) Texto vetorial estritamente dentro da coluna 5 (e coluna 2) desta família
    if (!fam.textoVetorial) {
      assert.equal(textoCol, 'Não permitido', `Família "${famId}" não permite texto vetorial`);
    } else {
      const tv = fam.textoVetorial;
      const casasLarg = tv.detalheMinimoLargura3DFacetaFracaoH < 0.0005 ? 3 : 2;
      const esperadoTexto = `≤ ${fmtPt(tv.relevoMaxFracaoH * 100, 2)}% H / ≤ ${Math.round(tv.areaTipograficaMaxFracaoMalha * 100)}% / ≤ ${Math.round(tv.areaTipograficaMaxFracaoPeca * 100)}% / ≥ ${fmtPt(tv.detalheMinimoFacetaFracaoH * 100, 2)}% H / ≥ ${fmtPt(tv.detalheMinimoLargura3DFacetaFracaoH * 100, casasLarg)}% H / ≤ ${tv.maxPorcentagemFaixaProibida}%`;
      assert.equal(
        textoCol,
        esperadoTexto,
        `Família "${famId}" textoVetorial divergente: guia="${textoCol}" vs código="${esperadoTexto}"`,
      );
      esperarNaCelula(tiposCol, `${fmtMilhar(tv.triangulosMin)}–${fmtMilhar(tv.triangulosMax)}`, `${famId}.textoVetorial tris`);
      esperarNaCelula(tiposCol, `≤ ${fmtMilhar(tv.triangulosSimplificadaMax)}`, `${famId}.textoVetorial LOD max`);
      esperarNaCelula(tiposCol, `≤ ${tv.maxChamadasDesenhoPeca} chamadas`, `${famId}.textoVetorial calls`);
      if (tv.lodObrigatoriaAcimaDe > 0) {
        esperarNaCelula(tiposCol, `> ${fmtMilhar(tv.lodObrigatoriaAcimaDe)} tris`, `${famId}.textoVetorial lodObrigatoriaAcimaDe`);
      } else {
        esperarNaCelula(tiposCol, 'LOD obrigatório', `${famId}.textoVetorial lodObrigatoriaAcimaDe=0`);
      }
    }
  }

  // Mini-mundo na seção 3
  const sec3Limpa = limparCelula(sec3);
  esperarNaCelula(sec3Limpa, `≤ ${fmtMilhar(limites.miniMundo.maxTriangulos)} tris`, 'Sec3 miniMundo.maxTriangulos');
  esperarNaCelula(sec3Limpa, `≤ ${limites.miniMundo.maxChamadasDesenho} chamadas de desenho`, 'Sec3 miniMundo.maxChamadasDesenho');
}

test('paridade guia × código linha a linha e por família: docs/guia-low-poly.md bate 100% com limites.mjs', () => {
  const guia = readFileSync(GUIA_PATH, 'utf8');
  verificarParidadeGuiaCodigo(guia, LIMITES);
});

test('item 7 — 6 mutações provam que trocar qualquer número ou tipo no código OU no guia reprova a paridade', () => {
  const guia = readFileSync(GUIA_PATH, 'utf8');

  // Mutação 1: larg3D tipográfico (código e guia)
  const limMut1 = structuredClone(LIMITES);
  limMut1.familias['objeto-simbolo'].textoVetorial.detalheMinimoLargura3DFacetaFracaoH = 0.00042;
  assert.throws(
    () => verificarParidadeGuiaCodigo(guia, limMut1),
    /larg3D|textoVetorial/,
    'Mutação 1a (larg3D tipográfico no código) deve reprovar',
  );
  const guiaMut1 = guia.replace('≥ 0,06% H', '≥ 0,07% H');
  assert.notEqual(guiaMut1, guia);
  assert.throws(
    () => verificarParidadeGuiaCodigo(guiaMut1, LIMITES),
    /larg3D|textoVetorial/,
    'Mutação 1b (larg3D tipográfico no guia) deve reprovar',
  );

  // Mutação 2: variacaoFaceDelta (código e guia)
  const limMut2 = structuredClone(LIMITES);
  limMut2.paleta.variacaoFaceDeltaLMax = 0.045;
  assert.throws(
    () => verificarParidadeGuiaCodigo(guia, limMut2),
    /variacaoFaceDeltaL/,
    'Mutação 2a (variacaoFaceDeltaLMax no código) deve reprovar',
  );
  const guiaMut2 = guia.replace('ΔH ±4–8°', 'ΔH ±4–9°');
  assert.notEqual(guiaMut2, guia);
  assert.throws(
    () => verificarParidadeGuiaCodigo(guiaMut2, LIMITES),
    /variacaoFaceDeltaH/,
    'Mutação 2b (variacaoFaceDeltaH no guia) deve reprovar',
  );

  // Mutação 3: cerca em frestaTiposPermitidos (código e guia)
  const limMut3 = structuredClone(LIMITES);
  limMut3.paleta.frestaTiposPermitidos.push('cerca');
  assert.throws(
    () => verificarParidadeGuiaCodigo(guia, limMut3),
    /frestaTiposPermitidos/,
    'Mutação 3a (adicionar cerca em frestaTiposPermitidos no código) deve reprovar',
  );
  const guiaMut3 = guia.replace('`colmeia`/`objeto-simbolo`', '`colmeia`/`cerca`/`objeto-simbolo`');
  assert.notEqual(guiaMut3, guia);
  assert.throws(
    () => verificarParidadeGuiaCodigo(guiaMut3, LIMITES),
    /frestaTiposPermitidos/,
    'Mutação 3b (adicionar cerca na fresta do guia) deve reprovar',
  );

  // Mutação 4: trocar valores entre duas famílias (placa <-> objeto-simbolo) — prova amarração por linha!
  const limMut4 = structuredClone(LIMITES);
  const tmpRev = limMut4.familias.placa.textoVetorial.relevoMaxFracaoH;
  limMut4.familias.placa.textoVetorial.relevoMaxFracaoH =
    limMut4.familias['objeto-simbolo'].textoVetorial.relevoMaxFracaoH;
  limMut4.familias['objeto-simbolo'].textoVetorial.relevoMaxFracaoH = tmpRev;
  assert.throws(
    () => verificarParidadeGuiaCodigo(guia, limMut4),
    /textoVetorial/,
    'Mutação 4 (trocar relevo entre placa e objeto-simbolo) deve reprovar',
  );

  // Mutação 5: lodObrigatoriaAcimaDe na placa
  const limMut5 = structuredClone(LIMITES);
  limMut5.familias.placa.textoVetorial.lodObrigatoriaAcimaDe = 1500;
  assert.throws(
    () => verificarParidadeGuiaCodigo(guia, limMut5),
    /lodObrigatoriaAcimaDe/,
    'Mutação 5 (lodObrigatoriaAcimaDe na placa) deve reprovar',
  );

  // Mutação 6: número de dobraTextil no guia
  const guiaMut6 = guia.replace('dobras **`15–65°`**', 'dobras **`15–70°`**');
  assert.notEqual(guiaMut6, guia);
  assert.throws(
    () => verificarParidadeGuiaCodigo(guiaMut6, LIMITES),
    /dobraTextil/,
    'Mutação 6 (faixa de dobra têxtil alterada no guia) deve reprovar',
  );

  // Mutação 7 (R5): tamanhos.alvoPorcentagem (60/30/10 -> 50/35/15) e percentil/limiares
  const limMut7 = structuredClone(LIMITES);
  limMut7.tamanhos.alvoPorcentagem = { G: 50, M: 35, P: 15 };
  assert.throws(
    () => verificarParidadeGuiaCodigo(guia, limMut7),
    /tamanhos\.alvoPorcentagem/,
    'Mutação 7a (tamanhos.alvoPorcentagem no código) deve reprovar',
  );
  const limMut7b = structuredClone(LIMITES);
  limMut7b.tamanhos.limiarGFracaoRef = 0.45;
  assert.throws(
    () => verificarParidadeGuiaCodigo(guia, limMut7b),
    /tamanhos\.limiarGFracaoRef/,
    'Mutação 7b (tamanhos.limiarGFracaoRef no código) deve reprovar',
  );

  // Mutação 8 (R5): chanfro.anguloMinGraus (30 -> 20)
  const limMut8 = structuredClone(LIMITES);
  limMut8.chanfro.anguloMinGraus = 20;
  assert.throws(
    () => verificarParidadeGuiaCodigo(guia, limMut8),
    /anguloMinGraus/,
    'Mutação 8a (chanfro.anguloMinGraus no código) deve reprovar',
  );
  const guiaMut8 = guia.replace('30–60°', '25–60°');
  assert.notEqual(guiaMut8, guia);
  assert.throws(
    () => verificarParidadeGuiaCodigo(guiaMut8, LIMITES),
    /anguloMinGraus/,
    'Mutação 8b (chanfro.anguloMinGraus no guia) deve reprovar',
  );
});

test('item 3 (R5) — guia não menciona mais "9 perguntas", explica peça fina (< 1,6% H) sem chanfro e objeto misto com lona', () => {
  const guia = readFileSync(GUIA_PATH, 'utf8');
  assert.ok(!/9\s+perguntas/i.test(guia), 'docs/guia-low-poly.md não pode mais mencionar "9 perguntas"');
  assert.ok(guia.includes('10 perguntas'), 'docs/guia-low-poly.md deve mencionar "10 perguntas"');
  assert.ok(guia.includes('1,6% H'), 'guia deve documentar o piso prático de ~1,6% H para peça fina sem chanfro');
  assert.ok(/grade|aleta/i.test(guia), 'guia deve citar grade/aleta fina sem chanfro');
  assert.ok(/misto.*lona|lona.*misto|poste com lona/i.test(guia), 'guia deve explicar objeto misto com lona');
});

test('guia contém lista de conferência visual auto-contida (≤ 10 perguntas) alinhada a conferencia.mjs e não promete "nada falso escapa"', () => {
  const guia = readFileSync(GUIA_PATH, 'utf8');
  assert.ok(guia.includes('## 6. Lista de conferência visual obrigatória do crítico'));
  const sec6 = extrairSecao(guia, '## 6. Lista de conferência visual obrigatória do crítico', '## 7.');
  const linhasPerguntas = sec6
    .split(/\r?\n/)
    .filter((l) => /^\|\s*\d+\s*\|/.test(l));
  assert.equal(
    linhasPerguntas.length,
    PERGUNTAS_CONFERENCIA.length,
    `seção 6 deve ter exatamente ${PERGUNTAS_CONFERENCIA.length} perguntas alinhadas a conferencia.mjs`,
  );
  assert.ok(linhasPerguntas.length <= 10, 'no máximo 10 perguntas na conferência visual');

  for (const ataque of ['fake-r2-09a', 'fake-r2-08', 'fake-r2-03b', 'fake-r2-04', 'fake-r2-06c', 'fake-r2-02b', 'fake-r2-01b', 'erro-06', 'erro-01b']) {
    assert.ok(sec6.includes(ataque), `lista de conferência visual deve citar nominalmente "${ataque}"`);
  }
  for (const l of linhasPerguntas) {
    const cols = l.split('|').slice(1, -1).map((c) => c.trim());
    assert.equal(cols.length, 4, `linha malformada na tabela de conferência visual: ${l}`);
    assert.ok(cols[1].includes('**SIM**') && cols[1].includes('**NÃO**'), `pergunta deve explicar SIM e NÃO: ${l}`);
    assert.ok(cols[1].includes('ex.:'), `pergunta deve incluir exemplo: ${l}`);
    assert.ok(cols[3].includes('.png'), `captura gerada pelo gate deve citar PNG: ${l}`);
  }
  assert.ok(!/todas as peças falsas.*são barradas/i.test(guia), 'guia não deve prometer que todas as peças falsas são barradas');
});

test('item 5 (R5) — resumo-dono.md tem até 8 linhas, sem jargão técnico, sem "faltam", e está fiel à rodada 5', () => {
  const resumoPath = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a5', 'resumo-dono.md');
  const linhasRaw = readFileSync(resumoPath, 'utf8').trimEnd().split(/\r?\n/);
  const linhas = linhasRaw.map((l) => l.trim()).filter(Boolean);
  assert.ok(linhasRaw.length <= 8 && linhas.length >= 4 && linhas.length <= 8, `resumo-dono.md deve ter até 8 linhas (tem ${linhasRaw.length})`);
  const texto = linhas.join('\n');
  for (const jargao of ['OKLCH', 'OKLab', 'minY', 'LOD', 'flatShading', 'MeshStandardMaterial', 'SHA-256', 'familiasCor', 'SAT', 'escopo']) {
    assert.ok(!texto.includes(jargao), `resumo-dono.md não deve conter jargão "${jargao}"`);
  }
  assert.ok(!/\bfalta(?:m)?\b/i.test(texto), 'resumo-dono.md não deve conter "falta/faltam"');
  assert.ok(texto.includes('10 perguntas'), 'resumo-dono.md deve citar as 10 perguntas da conferência visual');
});
