import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { LIMITES, obterFamiliaDoTipo } from './limites.mjs';
import { linearSrgbParaOklab, linearSrgbParaHex, deltaEOklab } from './cor.mjs';
import { analisarGeometria } from './geometria.mjs';
import { analisarPaletaECores } from './paleta.mjs';
import { analisarSilhueta } from './silhueta.mjs';
import { verificarMaterialECodigo } from './regras-codigo.mjs';
import { verificarDeterminismo } from './determinismo.mjs';
import { gerarPacoteConferencia } from './conferencia.mjs';

function formatarNum(n, casas = 2) {
  return Number.isFinite(n) ? Number(n).toFixed(casas) : String(n);
}

function avaliarChanfroDistribuido(chanfros, limChanfro) {
  const minFaixas = limChanfro.minFaixasNaFaixa ?? 4;
  const minFracQuinas = limChanfro.minFracaoQuinasExternas ?? 0.15;
  const minFracArea = limChanfro.minFracaoAreaCascasComChanfro ?? 0.50;
  const problemas = [];
  if ((chanfros?.faixasNaFaixa ?? 0) < minFaixas) {
    problemas.push(`apenas ${chanfros?.faixasNaFaixa ?? 0} faixa(s) na faixa (mínimo ≥ ${minFaixas})`);
  }
  if ((chanfros?.fracaoComprimentoQuinasNaFaixa ?? 0) < minFracQuinas - 1e-6) {
    problemas.push(
      `apenas ${formatarNum((chanfros?.fracaoComprimentoQuinasNaFaixa ?? 0) * 100, 1)}% do comprimento das quinas externas 70–115° chanfradas na faixa (mínimo ≥ ${formatarNum(minFracQuinas * 100, 0)}%)`,
    );
  }
  if ((chanfros?.fracaoAreaCascasComChanfro ?? 0) < minFracArea - 1e-6) {
    problemas.push(
      `apenas ${formatarNum((chanfros?.fracaoAreaCascasComChanfro ?? 0) * 100, 1)}% da área das cascas principais tem chanfro na faixa (mínimo ≥ ${formatarNum(minFracArea * 100, 0)}%)`,
    );
  }
  return problemas;
}

function avaliarDobraTextil(geom, limTextil, limChanfro) {
  const minFac = limTextil.minFacetas ?? 24;
  const angMin = limTextil.anguloDobraMinGraus ?? 15;
  const angMax = limTextil.anguloDobraMaxGraus ?? 65;
  const minFracDobra = limTextil.minFracaoArestasDobra ?? 0.50;
  const maxFracRigida = limTextil.maxFracaoArestasQuinaRigida ?? 0.25;
  const medMin = limTextil.medianaMinGraus ?? 20;
  const medMax = limTextil.medianaMaxGraus ?? 55;
  const razaoMin = limTextil.razaoMaiorMenorMin ?? 2.5;
  const quinaMin = limChanfro?.anguloVizinhosMinGraus ?? 70;
  const quinaMax = limChanfro?.anguloVizinhosMaxGraus ?? 115;

  const arestas = geom.arestasEntreFacetas ?? [];
  const totalAr = arestas.length;
  const setFaixasChanfro = new Set(
    (geom.chanfros?.facetasChanfroCandidatas ?? []).filter((fi) => (geom.facetas[fi]?.vertices?.length ?? 0) >= 4),
  );
  const qtdDobra = arestas.filter(
    (a) =>
      a.anguloGraus >= angMin &&
      a.anguloGraus <= angMax &&
      !setFaixasChanfro.has(a.a) &&
      !setFaixasChanfro.has(a.b),
  ).length;
  const qtdRigida = arestas.filter((a) => a.anguloGraus >= quinaMin && a.anguloGraus <= quinaMax).length;
  const fracDobra = totalAr > 0 ? qtdDobra / totalAr : 0;
  const fracRigida = totalAr > 0 ? qtdRigida / totalAr : 0;
  const med = geom.angulos?.medianaGraus ?? 0;
  const razao = geom.tamanhos?.razaoMaiorMenor ?? 0;
  const totalFac = geom.facetas?.length ?? 0;

  const problemas = [];
  if (totalFac < minFac) {
    problemas.push(`apenas ${totalFac} faceta(s) em têxtil esculpido (mínimo ≥ ${minFac})`);
  }
  if (fracDobra < minFracDobra - 1e-6) {
    problemas.push(
      `apenas ${formatarNum(fracDobra * 100, 1)}% das arestas são dobras esculpidas ${angMin}–${angMax}° fora de faixas de chanfro rígido (mínimo ≥ ${formatarNum(minFracDobra * 100, 0)}%)`,
    );
  }
  if (fracRigida > maxFracRigida + 1e-6) {
    problemas.push(
      `${formatarNum(fracRigida * 100, 1)}% das arestas são quinas rígidas ${quinaMin}–${quinaMax}° (teto ≤ ${formatarNum(maxFracRigida * 100, 0)}% em têxtil)`,
    );
  }
  if (med < medMin || med > medMax) {
    problemas.push(`mediana de dobra ${formatarNum(med, 1)}° fora de ${medMin}–${medMax}°`);
  }
  if (razao < razaoMin) {
    problemas.push(`razão maior/menor (${formatarNum(razao, 2)}x) < ${razaoMin}x em têxtil esculpido`);
  }
  return {
    problemas,
    detalhes: {
      totalFacetas: totalFac,
      fracaoArestasDobra: Number(fracDobra.toFixed(4)),
      fracaoArestasQuinaRigida: Number(fracRigida.toFixed(4)),
      medianaGraus: Number(med.toFixed(2)),
      razaoMaiorMenor: Number(razao.toFixed(2)),
    },
  };
}

function extrairClustersCor(geomInfo, maxDeltaE = 0.04) {
  const clusters = [];
  const areaTotal = geomInfo.tamanhos?.areaTotal || 0;
  if (areaTotal <= 0) return clusters;
  for (const f of geomInfo.facetas) {
    const lab = linearSrgbParaOklab(f.corLinear[0], f.corLinear[1], f.corLinear[2]);
    let alvo = null;
    for (const c of clusters) {
      if (deltaEOklab(lab, c.lab) <= maxDeltaE) {
        alvo = c;
        break;
      }
    }
    if (alvo) {
      alvo.area += f.area;
    } else {
      clusters.push({
        hex: linearSrgbParaHex(f.corLinear[0], f.corLinear[1], f.corLinear[2]),
        lab,
        area: f.area,
      });
    }
  }
  for (const c of clusters) {
    c.fracao = c.area / areaTotal;
  }
  clusters.sort((a, b) => b.fracao - a.fracao);
  return clusters;
}

function avaliarContratoFicha(modulo, limites = LIMITES) {
  const problemas = [];
  const ficha = modulo.ficha;
  if (!ficha || typeof ficha !== 'object') {
    problemas.push('Módulo não exporta `ficha`');
  } else {
    if (!ficha.id || typeof ficha.id !== 'string') problemas.push('ficha.id ausente');
    if (!ficha.tipo || !limites.triangulosPorTipo[ficha.tipo]) {
      problemas.push(`ficha.tipo inválido: "${ficha.tipo}"`);
    }
    if (!['natureza', 'fabricado'].includes(ficha.categoria)) {
      problemas.push(`ficha.categoria deve ser "natureza" ou "fabricado" (recebido: "${ficha.categoria}")`);
    }
    if (!ficha.fraseMinima || String(ficha.fraseMinima).trim().length < 5) {
      problemas.push('ficha.fraseMinima ausente (Regra 18)');
    }
    if (!ficha.decisaoManual || String(ficha.decisaoManual).trim().length < 5) {
      problemas.push('ficha.decisaoManual ausente (Regra 18)');
    }
  }
  if (!modulo.paleta || typeof modulo.paleta !== 'object') {
    problemas.push('Módulo não exporta `paleta`');
  }
  if (typeof modulo.criarPeca !== 'function') {
    problemas.push('Módulo não exporta função `criarPeca(semente)`');
  }

  return {
    id: 'ficha-contrato',
    regra: 'Contrato e Regra 18 (ficha da peça)',
    status: problemas.length > 0 ? 'FAIL' : 'PASS',
    medido: problemas.length === 0 ? `${ficha.tipo} (${ficha.categoria})` : problemas.join('; '),
    limite: 'id, tipo válido, categoria, fraseMinima, decisaoManual, paleta, criarPeca',
    detalhes: { problemas },
  };
}

export async function avaliarModuloPeca(caminhoModulo, opcoes = {}) {
  const caminhoAbs = path.resolve(caminhoModulo);
  const codigoFonte = readFileSync(caminhoAbs, 'utf8');
  const url = pathToFileURL(caminhoAbs).href;
  const modulo = await import(url);

  const limites = opcoes.limites ?? LIMITES;
  const regraContrato = avaliarContratoFicha(modulo, limites);
  if (regraContrato.status === 'FAIL') {
    return {
      versaoLimites: limites.versao,
      modulo: path.relative(process.cwd(), caminhoAbs).replace(/\\/g, '/'),
      ficha: modulo.ficha ?? null,
      veredito: 'FAIL',
      regras: [regraContrato],
      silhuetasPng: [],
    };
  }

  const ficha = modulo.ficha;
  const semente = modulo.semente ?? ficha.semente ?? ficha.id;
  const alturaH = ficha.alturaH ?? limites.unidade.alturaHPadrao;
  const objeto3d = modulo.criarPeca(semente);

  const familia = obterFamiliaDoTipo(ficha.tipo, limites);
  const cfgTextoVet = familia?.textoVetorial ?? null;
  const ehTextoVetorial =
    Boolean(cfgTextoVet) &&
    Array.isArray(ficha.excecoesMaterial) &&
    ficha.excecoesMaterial.includes('texto-vetorial');
  const ehObjetoSimboloVetorial = ehTextoVetorial && ficha.tipo === 'objeto-simbolo';

  const geom = analisarGeometria(objeto3d, { alturaH, limites });
  const pal = analisarPaletaECores(modulo.paleta, geom, {
    limites,
    alturaH,
    tipo: ficha.tipo,
    categoria: ficha.categoria,
    excecoesLuminosidade: ficha.excecoesLuminosidade ?? [],
    excecoesCor: ficha.excecoesCor ?? [],
    familiasCor: ficha.familiasCor,
  });
  const sil = analisarSilhueta(objeto3d, geom, {
    limites,
    alturaH,
    gerarPngs: opcoes.gerarPngs ?? true,
    ehTextoVetorial,
    cfgTextoVetorial: cfgTextoVet,
    malhaTipografica: ficha.malhaTipografica,
    detalheMinimo2DFracaoH: familia?.detalheMinimo2DFracaoH,
    detalheMinimoRaizArea3DFracaoH: familia?.detalheMinimoRaizArea3DFracaoH,
    detalheMinimoLargura3DFracaoH: familia?.detalheMinimoLargura3DFracaoH,
    detalheMinimoFacetaFracaoH: ehTextoVetorial ? cfgTextoVet?.detalheMinimoFacetaFracaoH : undefined,
  });
  const matCod = verificarMaterialECodigo(objeto3d, geom, ficha, codigoFonte, limites);
  const det = verificarDeterminismo(modulo.criarPeca, semente, codigoFonte);

  const faixaTri = ehTextoVetorial
    ? { min: cfgTextoVet.triangulosMin, max: cfgTextoVet.triangulosMax }
    : limites.triangulosPorTipo[ficha.tipo];
  const maxChamadasPeca = ehTextoVetorial
    ? cfgTextoVet.maxChamadasDesenhoPeca
    : limites.miniMundo.maxChamadasDesenho;
  const regras = [regraContrato];

  // a. Triângulos, chamadas de desenho, degenerados e orçamento de LOD simplificado
  const probTri = [];
  if (geom.triangulos < faixaTri.min || geom.triangulos > faixaTri.max) {
    probTri.push(
      `triângulos (${geom.triangulos}) fora da faixa ${faixaTri.min}–${faixaTri.max} para ${ficha.tipo}${ehTextoVetorial ? ' (texto-vetorial)' : ''}`,
    );
  }
  if (geom.chamadasDesenho > maxChamadasPeca) {
    probTri.push(`chamadas de desenho (${geom.chamadasDesenho}) excedem teto de ${maxChamadasPeca}`);
  }
  if (geom.triangulosDegenerados > 0) {
    probTri.push(`${geom.triangulosDegenerados} triângulo(s) degenerado(s)`);
  }
  let lodSimplificadaInfo = null;
  let objSimpRef = null;
  let geomSimpRef = null;
  const temFuncaoSimp = typeof modulo.criarPecaSimplificada === 'function';
  const lodObrigatoria =
    ehTextoVetorial &&
    (cfgTextoVet.lodObrigatoriaAcimaDe === 0 || geom.triangulos > (cfgTextoVet.lodObrigatoriaAcimaDe ?? 1200));
  if (lodObrigatoria && !temFuncaoSimp) {
    probTri.push(
      `${ficha.tipo} com texto-vetorial deve exportar criarPecaSimplificada(semente) com ≤ ${cfgTextoVet.triangulosSimplificadaMax} tris`,
    );
  } else if (temFuncaoSimp) {
    objSimpRef = modulo.criarPecaSimplificada(semente);
    geomSimpRef = analisarGeometria(objSimpRef, { alturaH, limites });
    const tetoSimp = cfgTextoVet?.triangulosSimplificadaMax ?? 1200;
    lodSimplificadaInfo = {
      triangulos: geomSimpRef.triangulos,
      chamadasDesenho: geomSimpRef.chamadasDesenho,
      triangulosDegenerados: geomSimpRef.triangulosDegenerados,
    };
    if (geomSimpRef.triangulos <= 0 || geomSimpRef.triangulos > tetoSimp) {
      probTri.push(
        `LOD simplificada (${geomSimpRef.triangulos} tris) excede teto de ${tetoSimp} tris`,
      );
    }
    if (geomSimpRef.chamadasDesenho > maxChamadasPeca) {
      probTri.push(
        `LOD simplificada (${geomSimpRef.chamadasDesenho} draw calls) excede teto de ${maxChamadasPeca}`,
      );
    }
    if (geomSimpRef.triangulosDegenerados > 0) {
      probTri.push(`LOD simplificada tem ${geomSimpRef.triangulosDegenerados} triângulo(s) degenerado(s)`);
    }
  }
  regras.push({
    id: 'triangulos-e-desenho',
    regra: 'Orçamento de triângulos, chamadas de desenho e degenerados (6.2)',
    status: probTri.length > 0 ? 'FAIL' : 'PASS',
    medido: `${geom.triangulos} tris, ${geom.chamadasDesenho} draw call(s), ${geom.triangulosDegenerados} degenerado(s)${lodSimplificadaInfo ? `; LOD simplificada: ${lodSimplificadaInfo.triangulos} tris` : ''}`,
    limite: `${faixaTri.min}–${faixaTri.max} tris (${ficha.tipo}${familia ? `/${familia.id}` : ''}${ehTextoVetorial ? `+texto-vetorial${lodObrigatoria ? `; LOD ≤ ${cfgTextoVet.triangulosSimplificadaMax}` : ''}` : ''}); ≤ ${maxChamadasPeca} draw calls; 0 degenerados`,
    detalhes: {
      familia: familia?.id ?? null,
      triangulos: geom.triangulos,
      chamadasDesenho: geom.chamadasDesenho,
      triangulosDegenerados: geom.triangulosDegenerados,
      ehObjetoSimboloVetorial,
      ehTextoVetorial,
      lodSimplificada: lodSimplificadaInfo,
      problemas: probTri,
    },
  });

  // b1. Topologia: bordas, não-manifold, orientação de arestas (winding) e cascas invertidas
  const fechada = ficha.fechada !== false;
  const abertaDoubleSide = !fechada && geom.todosMateriaisDoubleSide;
  let statusTopo = 'PASS';
  const notasTopo = [];
  if (geom.arestasBorda > 0) {
    if (fechada) {
      statusTopo = 'FAIL';
      notasTopo.push(`${geom.arestasBorda} aresta(s) de borda (fenda aberta) em peça declarada fechada`);
    } else {
      notasTopo.push(`${geom.arestasBorda} aresta(s) de borda (peça declarada aberta)`);
    }
  }
  if (geom.arestasNaoManifold > 0) {
    if (statusTopo === 'PASS') statusTopo = 'AVISO';
    notasTopo.push(`${geom.arestasNaoManifold} aresta(s) não-manifold`);
  }
  if (geom.arestasWindingInconsistente > 0) {
    if (abertaDoubleSide) {
      notasTopo.push(`${geom.arestasWindingInconsistente} aresta(s) com orientação mista permitida (peça aberta DoubleSide)`);
    } else {
      statusTopo = 'FAIL';
      notasTopo.push(`${geom.arestasWindingInconsistente} aresta(s) compartilhada(s) no mesmo sentido (face invertida)`);
    }
  }
  if (geom.cascasInvertidas > 0) {
    if (abertaDoubleSide) {
      notasTopo.push(`${geom.cascasInvertidas} casca(s) fechada(s) com volume negativo (ignorada por DoubleSide)`);
    } else {
      statusTopo = 'FAIL';
      notasTopo.push(`${geom.cascasInvertidas} casca(s) fechada(s) com volume assinado negativo (invertida para dentro)`);
    }
  }
  regras.push({
    id: 'topologia-fechamento',
    regra: 'Soldagem, fendas (bordas), não-manifold e orientação de faces',
    status: statusTopo,
    medido: `${geom.arestasBorda} borda(s), ${geom.arestasNaoManifold} não-manifold, ${geom.arestasWindingInconsistente} winding inconsistente, ${geom.cascasInvertidas} casca(s) invertida(s), ${geom.facetas.length} facetas`,
    limite: fechada
      ? '0 bordas (fechada); 0 não-manifold; 0 winding inconsistente; 0 cascas com volume negativo'
      : abertaDoubleSide
        ? 'peça aberta com DoubleSide declarado; 0 não-manifold'
        : 'peça aberta permitida; 0 não-manifold; 0 winding inconsistente; 0 cascas com volume negativo',
    detalhes: {
      fechada,
      abertaDoubleSide,
      arestasBorda: geom.arestasBorda,
      arestasNaoManifold: geom.arestasNaoManifold,
      arestasWindingInconsistente: geom.arestasWindingInconsistente,
      cascasInvertidas: geom.cascasInvertidas,
      facetas: geom.facetas.length,
      notas: notasTopo,
    },
  });

  // b1.4. Apoio no chão (minY entre -0,50% e +0,50% H; flutuante restrito a objeto-simbolo com faixa declarada ±1% H)
  const limApoio = limites.apoioChao ?? {
    minYFracaoH: -0.005,
    maxYFracaoH: 0.005,
    tiposFlutuantesPermitidos: ['objeto-simbolo'],
    folgaFlutuanteFracaoH: 0.01,
  };
  const avaliarApoioGeom = (gAlvo, prefixo = '') => {
    const probs = [];
    const minYFrac = gAlvo.caixaMundo.min[1] / alturaH;
    const modoApoio = ficha.apoio ?? 'chao';
    if (modoApoio === 'flutuante') {
      const permitidos = limApoio.tiposFlutuantesPermitidos ?? ['objeto-simbolo'];
      if (!permitidos.includes(ficha.tipo)) {
        probs.push(
          `${prefixo}apoio "flutuante" só é permitido para ${permitidos.join('/')} (recebido: "${ficha.tipo}")`,
        );
      }
      if (typeof ficha.minYEsperadoFracaoH !== 'number' || !Number.isFinite(ficha.minYEsperadoFracaoH)) {
        probs.push(`${prefixo}peça flutuante deve declarar ficha.minYEsperadoFracaoH numérico`);
      } else {
        const folga = limApoio.folgaFlutuanteFracaoH ?? 0.01;
        if (Math.abs(minYFrac - ficha.minYEsperadoFracaoH) > folga + 1e-6) {
          probs.push(
            `${prefixo}minY medido (${formatarNum(minYFrac * 100, 2)}% H) fora da faixa flutuante declarada ${formatarNum(ficha.minYEsperadoFracaoH * 100, 2)}% H ± ${formatarNum(folga * 100, 2)}% H`,
          );
        }
      }
    } else if (modoApoio !== 'chao') {
      probs.push(`${prefixo}ficha.apoio inválido: "${modoApoio}" (use "chao" ou "flutuante")`);
    } else {
      if (minYFrac < limApoio.minYFracaoH - 1e-6 || minYFrac > limApoio.maxYFracaoH + 1e-6) {
        probs.push(
          `${prefixo}base fora do chão: minY = ${formatarNum(minYFrac * 100, 2)}% H (permitido ${formatarNum(limApoio.minYFracaoH * 100, 2)}% a +${formatarNum(limApoio.maxYFracaoH * 100, 2)}% H)`,
        );
      } else if ((gAlvo.cascas?.length ?? 0) > 1) {
        // Confere cada parte/casca que deveria apoiar no chão:
        // 1) nenhuma casca desconectada do conjunto apoiado em y=0;
        // 2) nenhuma parte de apoio pendente (mínimo local estrito em Y, sem suporte abaixo em XZ, acima de +0,50% H).
        const caixas = gAlvo.cascas.map((c) => {
          const min = [Infinity, Infinity, Infinity];
          const max = [-Infinity, -Infinity, -Infinity];
          for (const fi of c.facetas) {
            for (const p of gAlvo.facetas[fi].vertices) {
              for (let d = 0; d < 3; d++) {
                if (p[d] < min[d]) min[d] = p[d];
                if (p[d] > max[d]) max[d] = p[d];
              }
            }
          }
          return { id: c.cascaId, malha: c.nomeMalha, min, max };
        });
        const distCaixasH = (a, b) => {
          let s = 0;
          for (let d = 0; d < 3; d++) {
            const gap = Math.max(0, a.min[d] - b.max[d], b.min[d] - a.max[d]);
            s += gap * gap;
          }
          return Math.sqrt(s) / alturaH;
        };
        const tolConexaoH = 0.01; // 1,0% H
        const vis = new Uint8Array(caixas.length);
        const fila = [];
        for (let i = 0; i < caixas.length; i++) {
          if (caixas[i].min[1] / alturaH <= limApoio.maxYFracaoH + 1e-6) {
            vis[i] = 1;
            fila.push(i);
          }
        }
        while (fila.length > 0) {
          const u = fila.shift();
          for (let v = 0; v < caixas.length; v++) {
            if (!vis[v] && distCaixasH(caixas[u], caixas[v]) <= tolConexaoH + 1e-6) {
              vis[v] = 1;
              fila.push(v);
            }
          }
        }
        const temSuporteAbaixoXZ = (idx) => {
          const c = caixas[idx];
          return caixas.some(
            (o, j) =>
              j !== idx &&
              o.min[1] < c.min[1] - 0.002 * alturaH &&
              o.max[0] > c.min[0] &&
              o.min[0] < c.max[0] &&
              o.max[2] > c.min[2] &&
              o.min[2] < c.max[2],
          );
        };
        const desconSemBase = caixas.filter((_, i) => !vis[i] && !temSuporteAbaixoXZ(i));
        if (desconSemBase.length > 0) {
          const minDescon = Math.min(...desconSemBase.map((c) => c.min[1] / alturaH));
          probs.push(
            `${prefixo}${desconSemBase.length} parte(s) desconectada(s) flutuando sem apoio no chão (menor minY = +${formatarNum(minDescon * 100, 2)}% H)`,
          );
        }
        const pendentes = [];
        for (let i = 0; i < caixas.length; i++) {
          if (!vis[i]) continue;
          const c = caixas[i];
          const minYC = c.min[1] / alturaH;
          if (minYC <= limApoio.maxYFracaoH + 1e-6) continue;
          const viz = caixas.filter((o, j) => j !== i && distCaixasH(c, o) <= tolConexaoH + 1e-6);
          if (viz.length === 0) continue;
          if (!temSuporteAbaixoXZ(i) && viz.every((o) => o.min[1] > c.min[1] + 0.002 * alturaH)) {
            pendentes.push(minYC);
          }
        }
        if (pendentes.length > 0) {
          probs.push(
            `${prefixo}${pendentes.length} parte(s) de apoio flutuando acima do chão (ex.: +${formatarNum(Math.min(...pendentes) * 100, 2)}% H > +${formatarNum(limApoio.maxYFracaoH * 100, 2)}% H)`,
          );
        }
      }
    }
    return { probs, minYFrac, modoApoio };
  };
  const apoioRes = avaliarApoioGeom(geom);
  regras.push({
    id: 'apoio-chao',
    regra: 'Base apoiada no chão (y = 0) ou flutuante declarado em objeto-símbolo',
    status: apoioRes.probs.length > 0 ? 'FAIL' : 'PASS',
    medido:
      apoioRes.probs.length === 0
        ? `minY = ${formatarNum(apoioRes.minYFrac * 100, 2)}% H (${apoioRes.modoApoio})`
        : apoioRes.probs.join('; '),
    limite:
      apoioRes.modoApoio === 'flutuante'
        ? `flutuante só em objeto-simbolo com minY dentro de minYEsperadoFracaoH ± ${formatarNum((limApoio.folgaFlutuanteFracaoH ?? 0.01) * 100, 2)}% H`
        : `${formatarNum(limApoio.minYFracaoH * 100, 2)}% H ≤ minY ≤ +${formatarNum(limApoio.maxYFracaoH * 100, 2)}% H`,
    detalhes: {
      apoio: apoioRes.modoApoio,
      minYFracaoH: Number(apoioRes.minYFrac.toFixed(5)),
      minYEsperadoFracaoH: ficha.minYEsperadoFracaoH ?? null,
      problemas: apoioRes.probs,
    },
  });

  // b1.5. Sombreamento facetado em natureza (Regra 3)
  const falhaSombreamento = ficha.categoria === 'natureza' && geom.malhasSemSombreamentoFacetado > 0;
  regras.push({
    id: 'sombreamento-natureza',
    regra: 'Sombreamento facetado em natureza (Regra 3)',
    status: falhaSombreamento ? 'FAIL' : 'PASS',
    medido:
      ficha.categoria === 'natureza'
        ? falhaSombreamento
          ? `${geom.malhasSemSombreamentoFacetado} malha(s) sem flatShading e com normais suaves/ausentes (${geom.triangulosComNormalSuave} triângulo(s))`
          : 'todas as malhas com flatShading ou normais iguais à normal da face'
        : 'não aplicável a fabricado (Regra 3: fabricado é liso com 1 chanfro)',
    limite:
      ficha.categoria === 'natureza'
        ? 'flatShading=true ou normais de vértice alinhadas à normal da face (< 3°)'
        : 'fabricado não exige flatShading',
    detalhes: {
      categoria: ficha.categoria,
      malhasSemSombreamentoFacetado: geom.malhasSemSombreamentoFacetado,
      triangulosComNormalSuave: geom.triangulosComNormalSuave,
    },
  });

  // b1.6. Chanfro distribuído em fabricados rígidos OU régua de dobra em fabricado têxtil/esculpido (Regra 3)
  const limChanfro = limites.chanfro ?? {};
  const limTextil = limites.dobraTextil ?? { tiposPermitidos: ['textil'] };
  const tiposTextil = limTextil.tiposPermitidos ?? ['textil'];
  const ehTipoTextil = tiposTextil.includes(ficha.tipo);
  const ehFabricadoTextil = ficha.categoria === 'fabricado' && ehTipoTextil;
  const minFaixasChanfro = limChanfro.minFaixasNaFaixa ?? 4;
  const minFracQuinas = limChanfro.minFracaoQuinasExternas ?? 0.15;
  const minFracAreaCascas = limChanfro.minFracaoAreaCascasComChanfro ?? 0.50;
  const aplicaChanfro = ficha.categoria === 'fabricado' && !ehFabricadoTextil && fechada && geom.arestasBorda === 0;
  const aplicaDobraTextil = ehFabricadoTextil && fechada && geom.arestasBorda === 0;
  let probChanfro = [];
  let detalhesTextil = null;
  if (ehTipoTextil && ficha.categoria !== 'fabricado') {
    probChanfro.push(`tipo "${ficha.tipo}" exige categoria "fabricado" (recebido: "${ficha.categoria}")`);
  } else if (ehFabricadoTextil && (!fechada || geom.arestasBorda > 0)) {
    probChanfro.push(
      `tipo "${ficha.tipo}" exige malha fechada com espessura (fechada: true e 0 arestas de borda; recebido fechada=${fechada}, bordas=${geom.arestasBorda})`,
    );
  } else if (aplicaDobraTextil) {
    const resTex = avaliarDobraTextil(geom, limTextil, limChanfro);
    probChanfro = resTex.problemas;
    detalhesTextil = resTex.detalhes;
  } else if (aplicaChanfro) {
    probChanfro = avaliarChanfroDistribuido(geom.chanfros, limChanfro);
  }
  regras.push({
    id: 'chanfro-fabricado',
    regra: ehFabricadoTextil
      ? 'Régua de dobra em fabricado têxtil/esculpido (Regra 3)'
      : 'Chanfro distribuído por quina externa em fabricados 0,50–0,80% H (Regra 3)',
    status: probChanfro.length > 0 ? 'FAIL' : 'PASS',
    medido: ehFabricadoTextil
      ? detalhesTextil
        ? `${detalhesTextil.totalFacetas} facetas, ${formatarNum(detalhesTextil.fracaoArestasDobra * 100, 1)}% dobras 15–65°, ${formatarNum(detalhesTextil.fracaoArestasQuinaRigida * 100, 1)}% quinas 70–115°, med=${detalhesTextil.medianaGraus}°, razão=${detalhesTextil.razaoMaiorMenor}x`
        : probChanfro.join('; ')
      : aplicaChanfro
        ? `${geom.chanfros.faixasNaFaixa} faixa(s), ${formatarNum(geom.chanfros.fracaoComprimentoQuinasNaFaixa * 100, 1)}% quinas externas, ${formatarNum(geom.chanfros.fracaoAreaCascasComChanfro * 100, 1)}% área das cascas principais (med=${formatarNum(geom.chanfros.medianaInsetNaFaixaFracaoH * 100, 2)}% H)`
        : probChanfro.length > 0
          ? probChanfro.join('; ')
          : 'não aplicável (natureza ou malha aberta)',
    limite: ehFabricadoTextil
      ? `≥ ${limTextil.minFacetas ?? 24} facetas; ≥ ${formatarNum((limTextil.minFracaoArestasDobra ?? 0.5) * 100, 0)}% dobras ${limTextil.anguloDobraMinGraus ?? 15}–${limTextil.anguloDobraMaxGraus ?? 65}°; ≤ ${formatarNum((limTextil.maxFracaoArestasQuinaRigida ?? 0.25) * 100, 0)}% quinas rígidas; mediana ${limTextil.medianaMinGraus ?? 20}–${limTextil.medianaMaxGraus ?? 55}°; razão ≥ ${limTextil.razaoMaiorMenorMin ?? 2.5}x`
      : aplicaChanfro
        ? `≥ ${minFaixasChanfro} faixas em ${(limChanfro.minFracaoH * 100).toFixed(2)}–${(limChanfro.maxFracaoH * 100).toFixed(2)}% H; ≥ ${formatarNum(minFracQuinas * 100, 0)}% quinas externas 70–115°; ≥ ${formatarNum(minFracAreaCascas * 100, 0)}% área das cascas principais`
        : 'aplicável a fabricado fechado',
    detalhes: {
      aplicaChanfro,
      aplicaDobraTextil,
      problemas: probChanfro,
      ...(detalhesTextil ? { dobraTextil: detalhesTextil } : {}),
      ...geom.chanfros,
    },
  });

  // b2. Ângulos entre faces vizinhas (Regra 4)
  const cfgOrg = limites.angulos.organicoEsculpido;
  const declaraOrg =
    Array.isArray(ficha.excecoesGeometria) &&
    cfgOrg &&
    ficha.excecoesGeometria.includes(cfgOrg.excecaoNome);
  const orgValido =
    declaraOrg &&
    ficha.categoria === 'natureza' &&
    cfgOrg.tiposPermitidos.includes(ficha.tipo);

  const maxPctFaixaProibida = orgValido
    ? cfgOrg.maxPorcentagemFaixaProibida
    : ehFabricadoTextil
      ? (limTextil.maxPorcentagemFaixaProibida ?? 10)
      : ehTextoVetorial
        ? cfgTextoVet.maxPorcentagemFaixaProibida
        : limites.angulos.maxPorcentagemFaixaProibida;
  const medNatMin = orgValido ? cfgOrg.medianaMinGraus : limites.angulos.medianaNaturezaMinGraus;
  const medNatMax = orgValido ? cfgOrg.medianaMaxGraus : limites.angulos.medianaNaturezaMaxGraus;

  const probAng = [];
  if (declaraOrg && !orgValido) {
    probAng.push(
      `exceção "${cfgOrg.excecaoNome}" só é permitida em natureza nos tipos ${cfgOrg.tiposPermitidos.join('/')} (recebido: ${ficha.categoria}/${ficha.tipo})`,
    );
  }
  if (geom.angulos.porcentagemFaixaProibida > maxPctFaixaProibida) {
    probAng.push(
      `${formatarNum(geom.angulos.porcentagemFaixaProibida, 1)}% das arestas entre 3° e 12° (limite ≤ ${maxPctFaixaProibida}%)`,
    );
  }
  if (ficha.categoria === 'natureza' && geom.angulos.arestasEntreFacetas > 0) {
    if (
      geom.angulos.medianaGraus < medNatMin ||
      geom.angulos.medianaGraus > medNatMax
    ) {
      probAng.push(
        `mediana ${formatarNum(geom.angulos.medianaGraus, 1)}° fora de ${medNatMin}–${medNatMax}° (natureza${orgValido ? ' orgânico esculpido' : ''})`,
      );
    }
  }
  // Trava geral em TODA peça orgânica (categoria === 'natureza'), com ou sem exceção na ficha:
  // valida cada sub-malha (THREE.Mesh) e cada casca conexa >= 24 facetas, e em peças multi-casca
  // bloqueia soma de cascas < 24 facetas > 10% da área (impede esconder tronco liso sob a copa).
  let areaCascasPequenasFrac = 0;
  if (ficha.categoria === 'natureza') {
    const minFacCasca = cfgOrg?.minFacetasCasca ?? 24;
    const maxAreaPeq = cfgOrg?.maxFracaoAreaCascasPequenas ?? 0.10;
    for (const sub of geom.angulosPorSubMalha ?? []) {
      if (sub.arestasEntreFacetas === 0) continue;
      if (sub.totalFacetas < minFacCasca && sub.fracaoAreaPeca <= maxAreaPeq) continue;
      if (sub.porcentagemFaixaProibida > maxPctFaixaProibida) {
        probAng.push(
          `sub-malha "${sub.nome}" tem ${formatarNum(sub.porcentagemFaixaProibida, 1)}% em 3°–12° (limite ≤ ${maxPctFaixaProibida}%)`,
        );
      }
      if (sub.medianaGraus < medNatMin || sub.medianaGraus > medNatMax) {
        probAng.push(
          `sub-malha "${sub.nome}" tem mediana ${formatarNum(sub.medianaGraus, 1)}° fora de ${medNatMin}–${medNatMax}°`,
        );
      }
    }
    for (const c of geom.cascas ?? []) {
      if (c.totalFacetas < minFacCasca) {
        areaCascasPequenasFrac += c.fracaoAreaPeca;
        continue;
      }
      if (c.arestasEntreFacetas === 0) continue;
      if (c.porcentagemFaixaProibida > maxPctFaixaProibida) {
        probAng.push(
          `casca #${c.cascaId} (${c.nomeMalha}, ${c.totalFacetas} facetas) tem ${formatarNum(c.porcentagemFaixaProibida, 1)}% em 3°–12° (limite ≤ ${maxPctFaixaProibida}%)`,
        );
      }
      if (c.medianaGraus < medNatMin || c.medianaGraus > medNatMax) {
        probAng.push(
          `casca #${c.cascaId} (${c.nomeMalha}, ${c.totalFacetas} facetas) tem mediana ${formatarNum(c.medianaGraus, 1)}° fora de ${medNatMin}–${medNatMax}°`,
        );
      }
    }
    if ((geom.cascas?.length ?? 0) > 1 && areaCascasPequenasFrac > maxAreaPeq + 1e-6) {
      probAng.push(
        `soma das cascas < ${minFacCasca} facetas (${formatarNum(areaCascasPequenasFrac * 100, 1)}% da área) excede teto ≤ ${formatarNum(maxAreaPeq * 100, 0)}% em natureza`,
      );
    }
  }
  regras.push({
    id: 'angulos',
    regra: 'Ângulos entre facetas vizinhas (Regra 4)',
    status: probAng.length > 0 ? 'FAIL' : 'PASS',
    medido: `${formatarNum(geom.angulos.porcentagemFaixaProibida, 1)}% em 3°–12°; mediana ${formatarNum(geom.angulos.medianaGraus, 1)}° (${geom.angulos.arestasEntreFacetas} arestas)`,
    limite:
      ficha.categoria === 'natureza'
        ? `≤ ${maxPctFaixaProibida}% em 3°–12°; mediana ${medNatMin}–${medNatMax}°${orgValido ? ' (organico-esculpido)' : ''}`
        : `≤ ${maxPctFaixaProibida}% em 3°–12°${ehTextoVetorial ? ` (${ficha.tipo}+texto-vetorial)` : ' (mediana só para natureza)'}`,
    detalhes: { ...geom.angulos, maxPctFaixaProibida, medNatMin, medNatMax, orgValido, problemas: probAng },
  });

  // c. Tamanhos de faceta G/M/P (60/30/10) e razão maior/menor (Regra 5)
  const tam = geom.tamanhos;
  const b = limites.tamanhos.bandasAceitasPorcentagem;
  const dentroBanda =
    tam.porcentagemArea.G >= b.G.min && tam.porcentagemArea.G <= b.G.max &&
    tam.porcentagemArea.M >= b.M.min && tam.porcentagemArea.M <= b.M.max &&
    tam.porcentagemArea.P >= b.P.min && tam.porcentagemArea.P <= b.P.max;
  const razaoOk = tam.razaoMaiorMenor >= limites.tamanhos.razaoMaiorMenorMin;
  const aplicaFalhaRazao =
    ficha.categoria === 'natureza' && tam.totalFacetas >= limites.tamanhos.minFacetasParaReguaFirme;
  const problemasTam = [];
  const avisosTam = [];
  if (!dentroBanda) {
    avisosTam.push(
      `Distribuição G/M/P (${formatarNum(tam.porcentagemArea.G, 0)}/${formatarNum(tam.porcentagemArea.M, 0)}/${formatarNum(tam.porcentagemArea.P, 0)}%) fora da banda 60/30/10 (AVISO informativo)`,
    );
  }
  if (!razaoOk) {
    if (aplicaFalhaRazao) {
      problemasTam.push(
        `Razão maior/menor (${formatarNum(tam.razaoMaiorMenor, 2)}x) < ${limites.tamanhos.razaoMaiorMenorMin}x em natureza com ${tam.totalFacetas} facetas (≥ ${limites.tamanhos.minFacetasParaReguaFirme}): densidade uniforme (Erro proibido nº 1)`,
      );
    } else {
      avisosTam.push(
        `Razão maior/menor (${formatarNum(tam.razaoMaiorMenor, 2)}x) < ${limites.tamanhos.razaoMaiorMenorMin}x (peça pequena ou fabricada; conferir no grupo de peças)`,
      );
    }
  }
  regras.push({
    id: 'tamanhos-facetas',
    regra: 'Distribuição G/M/P (60/30/10) e razão maior/menor (Regra 5)',
    status: problemasTam.length > 0 ? 'FAIL' : avisosTam.length > 0 ? 'AVISO' : 'PASS',
    medido: `G/M/P ${formatarNum(tam.porcentagemArea.G, 1)}/${formatarNum(tam.porcentagemArea.M, 1)}/${formatarNum(tam.porcentagemArea.P, 1)}%; razão ${formatarNum(tam.razaoMaiorMenor, 2)}x (${tam.totalFacetas} facetas)`,
    limite: `60/30/10% em AVISO informativo; razão ≥ ${limites.tamanhos.razaoMaiorMenorMin}x (FAIL em natureza com ≥ ${limites.tamanhos.minFacetasParaReguaFirme} facetas)`,
    detalhes: { ...tam, problemas: problemasTam, avisos: avisosTam },
  });

  // d. Paleta OKLCH (Regras 7, 8, 11, 9, 10)
  regras.push({
    id: 'paleta-contagem',
    regra: 'Contagem de cores-base, famílias e degraus (Regra 7)',
    status: pal.contagem.status,
    medido: `${pal.contagem.totalCoresBase} cores-base, ${pal.contagem.totalFamilias} famílias`,
    limite: `5–7 famílias × 3 degraus; ≤ ${limites.paleta.maxCoresBase} cores-base`,
    detalhes: pal.contagem,
  });

  regras.push({
    id: 'paleta-degraus',
    regra: 'ΔL e Δmatiz entre degraus (Regra 8)',
    status: pal.degraus.status,
    medido:
      pal.degraus.problemas.length > 0
        ? pal.degraus.problemas.join('; ')
        : pal.degraus.avisos.length > 0
          ? pal.degraus.avisos.join('; ')
          : `${pal.degraus.pares.length} pares dentro da faixa`,
    limite: `ΔL ${limites.paleta.degrauDeltaLMin}–${limites.paleta.degrauDeltaLMax}; Δmatiz ${limites.paleta.degrauDeltaHMinGraus}–${limites.paleta.degrauDeltaHMaxGraus}° (AVISO se croma < ${limites.paleta.cromaMinimoParaMatiz})`,
    detalhes: pal.degraus,
  });

  regras.push({
    id: 'luminosidade',
    regra: 'Luminosidade OKLCH dos materiais (Regra 11)',
    status: pal.luminosidade.status,
    medido: `L em [${formatarNum(pal.luminosidade.minL, 3)}, ${formatarNum(pal.luminosidade.maxL, 3)}] (${pal.luminosidade.violacoes.length} violação/ões)`,
    limite: `${limites.paleta.luminosidadeMin} ≤ L ≤ ${limites.paleta.luminosidadeMax} (salvo exceção declarada: fresta ≤ 3% escuro, tela ≤ 20% maquina/simbolo, nucleo-luz ≤ 5% área, parede-caiada ≤ 0,955)`,
    detalhes: pal.luminosidade,
  });

  regras.push({
    id: 'variacao-cor-face',
    regra: 'Variação por face em grupos de 2–4 faces (Regra 9)',
    status: pal.variacaoPorFace.status,
    medido: pal.variacaoPorFace.variacaoDetectada
      ? `ΔL≤${pal.variacaoPorFace.maxDeltaL}, ΔH≤${pal.variacaoPorFace.maxDeltaHGraus}°, ${pal.variacaoPorFace.totalIlhasCor} ilhas (unitárias: ${formatarNum(pal.variacaoPorFace.fracaoIlhasUnitarias * 100, 1)}%, mediana=${pal.variacaoPorFace.medianaTamanhoIlha})`
      : 'sem variação por face (cor sólida de paleta)',
    limite: `ΔL ±${limites.paleta.variacaoFaceDeltaLMin}–${limites.paleta.variacaoFaceDeltaLMax}; ΔH ±${limites.paleta.variacaoFaceDeltaHMinGraus}–${limites.paleta.variacaoFaceDeltaHMaxGraus}°; grupos 2–4 faces (unitárias ≤ ${limites.paleta.maxFracaoIlhasUnitarias * 100}%)`,
    detalhes: pal.variacaoPorFace,
  });

  regras.push({
    id: 'familias-cor',
    regra: 'Famílias de cor declaradas na ficha (dominante primeiro, não declaradas ≤ 2%, sem família vazia)',
    status: pal.familiasCor.status,
    medido:
      pal.familiasCor.problemas.length === 0
        ? `dominante "${pal.familiasCor.dominanteMedida}" (${pal.familiasCor.distribuicao.map((d) => `${d.nome} ${d.porcentagemArea}%`).join(', ')})`
        : pal.familiasCor.problemas.join('; '),
    limite: `dominante = ficha.familiasCor[0]; não declaradas ≤ ${formatarNum((limites.paleta.familiaNaoDeclaradaMaxFracaoArea ?? 0.02) * 100, 0)}%; declaradas usadas ≥ ${formatarNum((limites.paleta.familiaDeclaradaMinFracaoArea ?? 0.001) * 100, 1)}%`,
    detalhes: pal.familiasCor,
  });

  regras.push({
    id: 'contraste-faces-vizinhas',
    regra: 'ΔE OKLab entre faces vizinhas — modelo Anexo A (Regra 10)',
    status: pal.deltaEVizinhos.status,
    medido: `claro: ${pal.deltaEVizinhos.pctClaroAcimaLimiar}% ≥ 0,02 (mediana ${pal.deltaEVizinhos.medianaDeltaEClaro}); sombra: ${pal.deltaEVizinhos.pctSombraAcimaLimiar}% ≥ 0,015 (mediana ${pal.deltaEVizinhos.medianaDeltaESombra})`,
    limite: `≥ ${limites.paleta.deltaEVisivelClaroMin} (claro) e ≥ ${limites.paleta.deltaEVisivelSombraMin} (sombra) em ≥ 90% das arestas`,
    detalhes: pal.deltaEVizinhos,
  });

  // e. Silhueta e detalhe mínimo (Regras 2, 6, 19)
  const resumoVistas = sil.vistas.map(({ pngBuffer, ...resto }) => resto);
  const frenteQuartoDesk = resumoVistas.find(
    (v) => v.camera === 'quarto' && v.tela === 'desktop' && v.angulo === 'frente',
  );
  regras.push({
    id: 'silhueta-e-detalhe',
    regra: 'Silhueta (preenchimento, componentes) e detalhe mínimo ≥ 0,5% H (Regra 6)',
    status: sil.status,
    medido: `frente Quarto: ${formatarNum((frenteQuartoDesk?.fracaoPreenchida ?? 0) * 100, 1)}% preenchida, ${frenteQuartoDesk?.componentesConexos ?? 0} comp.; menor detalhe sub-malha=${formatarNum(sil.detalheMinimo.menorSubMalhaFracaoH * 100, 2)}% H, faceta=${formatarNum(sil.detalheMinimo.menorFacetaFrontalFracaoH * 100, 2)}% H`,
    limite: `preenchimento ≥ ${limites.silhueta.preenchimentoMin * 100}%; sub-malha ≥ ${limites.silhueta.detalheMinimoAbsolutoFracaoH * 100}% H; faceta ≥ ${(sil.detalheMinimo.limiarFacetaFracaoH * 100).toFixed(2)}% H`,
    detalhes: {
      problemas: sil.problemas,
      avisos: sil.avisos,
      detalheMinimo: sil.detalheMinimo,
      vistas: resumoVistas,
    },
  });

  regras.push({
    id: 'silhueta-reconhecimento',
    regra: 'Reconhecimento da silhueta em preto em 3 ângulos (Regras 2 e 19)',
    status: 'HUMANO',
    medido: `${sil.vistas.length} vistas geradas (Quarto e Aproximação, desktop e celular)`,
    limite: '4 de 5 pessoas descrevem o assunto em preto chapado',
    detalhes: sil.reconhecimentoHumano,
  });

  // f. Regra 1 no material e código
  regras.push({
    id: 'material-e-codigo',
    regra: 'Sem contorno (Line*), textura (map), gradiente ou transparência não declarada (Regra 1)',
    status: matCod.status,
    medido: matCod.violacoes.length === 0 ? '0 violações' : matCod.violacoes.join('; '),
    limite: '0 violações (exceções permitidas: texto-vetorial, tela-pixel)',
    detalhes: matCod,
  });

  // g. Determinismo (Regra 15)
  regras.push({
    id: 'determinismo',
    regra: 'Determinismo e independência de ordem (Regra 15)',
    status: det.status,
    medido:
      det.violacoes.length === 0
        ? 'buffers idênticos em 2 execuções e independentes da ordem'
        : det.violacoes.join('; '),
    limite: '0 divergências; sem MathUtils.seededRandom global nem Math.random()',
    detalhes: det,
  });

  // h. Validação completa da versão simplificada (LOD) — mesmo gate da completa + caixa ≤ 3% + cores dominantes
  if (objSimpRef && geomSimpRef) {
    const limLod = limites.lodSimplificada ?? {};
    const maxDiffCaixa = limLod.maxDiffCaixaFracao ?? 0.03;
    const corDomMin = limLod.corDominanteMinFracaoArea ?? 0.05;
    const corDomDE = limLod.corDominanteMaxDeltaE ?? 0.04;
    const corDomDiffMax = limLod.corDominanteMaxDiffFracaoArea ?? 0.15;
    const corNovaMax = limLod.corNovaMaxFracaoArea ?? 0.10;
    const probLod = [];

    // 1) Deve simplificar de verdade (menos triângulos que a completa)
    if (geomSimpRef.triangulos >= geom.triangulos) {
      probLod.push(
        `LOD simplificada (${geomSimpRef.triangulos} tris) não reduz triângulos frente à completa (${geom.triangulos} tris)`,
      );
    }

    // 2) Mesma caixa envolvente (cada lado dentro de 3%)
    const dimC = geom.caixaMundo.tamanho;
    const dimS = geomSimpRef.caixaMundo.tamanho;
    const eixos = ['X', 'Y', 'Z'];
    const diffCaixa = [];
    for (let i = 0; i < 3; i++) {
      const ref = Math.max(dimC[i], 1e-6);
      const rel = Math.abs(dimC[i] - dimS[i]) / ref;
      diffCaixa.push(Number((rel * 100).toFixed(2)));
      if (rel > maxDiffCaixa + 1e-6) {
        probLod.push(
          `lado ${eixos[i]} da LOD simplificada difere ${(rel * 100).toFixed(1)}% da completa (limite ≤ ${(maxDiffCaixa * 100).toFixed(0)}%)`,
        );
      }
    }

    // 3) Mesmas cores dominantes
    const clComp = extrairClustersCor(geom, corDomDE);
    const clSimp = extrairClustersCor(geomSimpRef, corDomDE);
    for (const cc of clComp) {
      if (cc.fracao < corDomMin) continue;
      const match = clSimp.find((cs) => deltaEOklab(cc.lab, cs.lab) <= corDomDE);
      if (!match) {
        probLod.push(
          `cor dominante ${cc.hex} (${(cc.fracao * 100).toFixed(1)}% na completa) ausente na LOD simplificada`,
        );
      } else if (Math.abs(cc.fracao - match.fracao) > corDomDiffMax + 1e-6) {
        probLod.push(
          `cor dominante ${cc.hex} variou de ${(cc.fracao * 100).toFixed(1)}% para ${(match.fracao * 100).toFixed(1)}% (limite ±${(corDomDiffMax * 100).toFixed(0)} pp)`,
        );
      }
    }
    for (const cs of clSimp) {
      if (cs.fracao < corNovaMax) continue;
      const match = clComp.find((cc) => deltaEOklab(cs.lab, cc.lab) <= corDomDE);
      if (!match) {
        probLod.push(
          `LOD simplificada introduz cor estranha ${cs.hex} em ${(cs.fracao * 100).toFixed(1)}% (limite ≤ ${(corNovaMax * 100).toFixed(0)}%)`,
        );
      }
    }

    // 4) Paleta (R11 + R9 + famílias de cor)
    const palSimp = analisarPaletaECores(modulo.paleta, geomSimpRef, {
      limites,
      alturaH,
      tipo: ficha.tipo,
      categoria: ficha.categoria,
      excecoesLuminosidade: ficha.excecoesLuminosidade ?? [],
      excecoesCor: ficha.excecoesCor ?? [],
      familiasCor: ficha.familiasCor,
      ignorarFamiliasVazias: true,
    });
    if (palSimp.luminosidade.status === 'FAIL') {
      probLod.push(`LOD simplificada reprovou em luminosidade (${palSimp.luminosidade.violacoes.length} violação/ões)`);
    }
    if (palSimp.variacaoPorFace.status === 'FAIL') {
      probLod.push(`LOD simplificada reprovou em variacao-cor-face (${palSimp.variacaoPorFace.problemas.join('; ')})`);
    }
    if (palSimp.familiasCor.status === 'FAIL') {
      probLod.push(`LOD simplificada reprovou em familias-cor (${palSimp.familiasCor.problemas.join('; ')})`);
    }

    // 5) Material (R1 + brilho + MeshBasicMaterial + emissive)
    const matSimp = verificarMaterialECodigo(objSimpRef, geomSimpRef, ficha, '', limites);
    if (matSimp.status === 'FAIL') {
      probLod.push(`LOD simplificada reprovou em material (${matSimp.violacoes.join('; ')})`);
    }

    // 6) Topologia e ângulos (permite plano tipográfico aberto apenas em malhaTipografica)
    if (geomSimpRef.arestasNaoManifold > 0) {
      probLod.push(`LOD simplificada tem ${geomSimpRef.arestasNaoManifold} aresta(s) não-manifold`);
    }
    if (!abertaDoubleSide && geomSimpRef.arestasWindingInconsistente > 0) {
      probLod.push(`LOD simplificada tem ${geomSimpRef.arestasWindingInconsistente} aresta(s) com winding inconsistente`);
    }
    if (!abertaDoubleSide && geomSimpRef.cascasInvertidas > 0) {
      probLod.push(`LOD simplificada tem ${geomSimpRef.cascasInvertidas} casca(s) invertida(s)`);
    }
    if (fechada) {
      for (const [nomeMalha, bordas] of Object.entries(geomSimpRef.arestasBordaPorMalha ?? {})) {
        if (bordas > 0 && nomeMalha !== ficha.malhaTipografica) {
          probLod.push(`LOD simplificada tem ${bordas} aresta(s) de borda aberta na malha "${nomeMalha}"`);
        }
      }
    }
    if (geomSimpRef.angulos.porcentagemFaixaProibida > maxPctFaixaProibida) {
      probLod.push(
        `LOD simplificada tem ${formatarNum(geomSimpRef.angulos.porcentagemFaixaProibida, 1)}% em 3°–12° (limite ≤ ${maxPctFaixaProibida}%)`,
      );
    }

    // 7) Chanfro distribuído (quando fabricado fechado) e apoio no chão
    if (ficha.categoria === 'fabricado' && fechada) {
      const probChSimp = avaliarChanfroDistribuido(geomSimpRef.chanfros, limChanfro);
      for (const p of probChSimp) {
        probLod.push(`LOD simplificada chanfro: ${p}`);
      }
    }
    const apoioSimp = avaliarApoioGeom(geomSimpRef, 'LOD simplificada ');
    for (const p of apoioSimp.probs) {
      probLod.push(p);
    }

    regras.push({
      id: 'lod-simplificada',
      regra: 'Validação completa da versão simplificada (paleta, material, chanfro, caixa ≤ 3% e cores dominantes)',
      status: probLod.length > 0 ? 'FAIL' : 'PASS',
      medido:
        probLod.length === 0
          ? `${geomSimpRef.triangulos} tris (< ${geom.triangulos}), caixa Δ=[${diffCaixa.join(', ')}]%`
          : probLod.join('; '),
      limite: `mesmo gate da completa; redução real de tris; cada lado da caixa ≤ ${(maxDiffCaixa * 100).toFixed(0)}%; cores dominantes preservadas`,
      detalhes: {
        diffCaixaPct: diffCaixa,
        problemas: probLod,
      },
    });
  }

  const totalFail = regras.filter((r) => r.status === 'FAIL').length;
  const totalAviso = regras.filter((r) => r.status === 'AVISO').length;
  const totalHumano = regras.filter((r) => r.status === 'HUMANO').length;
  const totalPass = regras.filter((r) => r.status === 'PASS').length;

  const resultado = {
    versaoLimites: limites.versao,
    modulo: path.relative(process.cwd(), caminhoAbs).replace(/\\/g, '/'),
    ficha,
    semente,
    veredito: totalFail === 0 ? 'PASS' : 'FAIL',
    resumo: {
      PASS: totalPass,
      FAIL: totalFail,
      AVISO: totalAviso,
      HUMANO: totalHumano,
    },
    regras,
    silhuetasPng: sil.vistas
      .filter((v) => v.pngBuffer)
      .map((v) => ({ arquivo: v.arquivo, buffer: v.pngBuffer })),
  };

  if (opcoes.pastaConferencia) {
    resultado.conferenciaVisual = await gerarPacoteConferencia(geom, resultado, opcoes.pastaConferencia, {
      geomSimp: geomSimpRef,
    });
  }

  return resultado;
}

export function formatarRelatorioMarkdown(rel) {
  const linhas = [];
  linhas.push(`# Gate low-poly (${rel.versaoLimites}) — ${rel.ficha?.nome ?? rel.modulo}`);
  linhas.push('');
  linhas.push(`- **Veredito:** \`${rel.veredito}\``);
  linhas.push(`- **Módulo:** \`${rel.modulo}\``);
  if (rel.ficha) {
    linhas.push(`- **Peça:** \`${rel.ficha.id}\` · tipo \`${rel.ficha.tipo}\` · categoria \`${rel.ficha.categoria}\` · fechada: \`${rel.ficha.fechada !== false}\``);
    linhas.push(`- **Frase mínima:** ${rel.ficha.fraseMinima}`);
    linhas.push(`- **Decisão manual:** ${rel.ficha.decisaoManual}`);
  }
  if (rel.resumo) {
    linhas.push(`- **Contagem:** ${rel.resumo.PASS} PASS · ${rel.resumo.FAIL} FAIL · ${rel.resumo.AVISO} AVISO · ${rel.resumo.HUMANO} HUMANO`);
  }
  linhas.push('');
  linhas.push('| Regra | Status | Medido | Limite |');
  linhas.push('|---|---|---|---|');
  for (const r of rel.regras) {
    linhas.push(`| ${r.regra} | **${r.status}** | ${String(r.medido).replace(/\|/g, '\\|')} | ${String(r.limite).replace(/\|/g, '\\|')} |`);
  }

  const angRegra = rel.regras.find((r) => r.id === 'angulos');
  if (angRegra?.detalhes?.histograma) {
    linhas.push('');
    linhas.push('## Histograma de ângulos entre facetas');
    linhas.push('');
    linhas.push('| Faixa | Arestas |');
    linhas.push('|---|---|');
    for (const h of angRegra.detalhes.histograma) {
      linhas.push(`| ${h.faixa} | ${h.contagem} |`);
    }
  }

  const silRegra = rel.regras.find((r) => r.id === 'silhueta-e-detalhe');
  if (silRegra?.detalhes?.vistas?.length) {
    linhas.push('');
    linhas.push('## Silhuetas geradas');
    linhas.push('');
    linhas.push('| Câmera | Tela | Quadro (px) | Ângulo | Preenchimento | Componentes | Caixa (px / % H) | Arquivo |');
    linhas.push('|---|---|---|---|---|---|---|---|');
    for (const v of silRegra.detalhes.vistas) {
      linhas.push(
        `| ${v.camera} | ${v.tela} | ${v.larguraPx}×${v.alturaPx} | ${v.angulo} | ${(v.fracaoPreenchida * 100).toFixed(1)}% | ${v.componentesConexos} | ${v.caixaProjetadaPx.larguraPx}×${v.caixaProjetadaPx.alturaPx} px (${(v.caixaFracaoH.largura * 100).toFixed(1)}×${(v.caixaFracaoH.altura * 100).toFixed(1)}%) | \`${v.arquivo}\` |`,
      );
    }
  }

  linhas.push('');
  return linhas.join('\n');
}

async function executarCli() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log('Uso: node tools/low-poly/gate.mjs <modulo-da-peca> [--saida <pasta>]');
    process.exit(args.length === 0 ? 1 : 0);
  }

  let moduloArg = null;
  let pastaSaida = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--saida') {
      pastaSaida = args[++i];
    } else if (!moduloArg) {
      moduloArg = args[i];
    }
  }

  if (!moduloArg) {
    console.error('Erro: informe o caminho do módulo da peça.');
    process.exit(1);
  }

  const rel = await avaliarModuloPeca(moduloArg, {
    gerarPngs: Boolean(pastaSaida),
    pastaConferencia: pastaSaida ? path.resolve(pastaSaida) : null,
  });
  const md = formatarRelatorioMarkdown(rel);

  if (pastaSaida) {
    const dirAbs = path.resolve(pastaSaida);
    mkdirSync(dirAbs, { recursive: true });
    const { silhuetasPng, ...jsonLimpo } = rel;
    writeFileSync(path.join(dirAbs, 'relatorio.json'), JSON.stringify(jsonLimpo, null, 2) + '\n', 'utf8');
    writeFileSync(path.join(dirAbs, 'relatorio.md'), md, 'utf8');
    for (const img of silhuetasPng) {
      writeFileSync(path.join(dirAbs, img.arquivo), img.buffer);
    }
  }

  console.log(md);
  process.exit(rel.veredito === 'PASS' ? 0 : 1);
}

const ehPrincipal =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (ehPrincipal) {
  executarCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
