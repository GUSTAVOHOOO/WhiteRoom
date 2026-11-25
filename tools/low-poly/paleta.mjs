import { LIMITES } from './limites.mjs';
import {
  hexParaLinearSrgb,
  hexParaOklab,
  hexParaOklch,
  linearSrgbParaOklab,
  linearSrgbParaOklch,
  linearSrgbParaHex,
  deltaEOklab,
  diferencaMatizGraus,
} from './cor.mjs';

function normalizar(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function mediana(valores) {
  if (valores.length === 0) return 0;
  const ord = [...valores].sort((a, b) => a - b);
  const m = Math.floor(ord.length / 2);
  return ord.length % 2 === 1 ? ord[m] : (ord[m - 1] + ord[m]) / 2;
}

function extrairEntradasPaleta(paleta) {
  const familias = Array.isArray(paleta?.familias) ? paleta.familias : [];
  const coresBase = [];
  for (const fam of familias) {
    const degraus = Array.isArray(fam.degraus) ? fam.degraus : [];
    for (let i = 0; i < degraus.length; i++) {
      const hex = degraus[i];
      coresBase.push({
        origem: `familia:${fam.nome}[${i}]`,
        familia: fam.nome,
        hex,
        lab: hexParaOklab(hex),
        lch: hexParaOklch(hex),
        ehLuz: false,
      });
    }
  }
  if (paleta?.acento) {
    coresBase.push({
      origem: 'acento',
      familia: 'acento',
      hex: paleta.acento,
      lab: hexParaOklab(paleta.acento),
      lch: hexParaOklch(paleta.acento),
      ehLuz: false,
    });
  }
  if (paleta?.luz) {
    coresBase.push({
      origem: 'luz',
      familia: 'luz',
      hex: paleta.luz,
      lab: hexParaOklab(paleta.luz),
      lch: hexParaOklch(paleta.luz),
      ehLuz: true,
    });
  }
  return { familias, coresBase };
}

function validarExcecaoParedeCaiada(exc, lch, opcoes, lim) {
  if (!exc || exc.motivo !== 'parede-caiada') return { ok: true };
  if (opcoes.categoria !== 'fabricado') {
    return { ok: false, motivo: 'exceção "parede-caiada" só é permitida em peças fabricadas' };
  }
  const tipos = lim.paredeCaiadaTiposPermitidos ?? ['construcao-pequena'];
  if (opcoes.tipo && !tipos.includes(opcoes.tipo)) {
    return {
      ok: false,
      motivo: `exceção "parede-caiada" não permitida para tipo "${opcoes.tipo}" (permitidos: ${tipos.join(', ')})`,
    };
  }
  if (lch.L > lim.paredeCaiadaLMax + 1e-4) {
    return {
      ok: false,
      motivo: `"parede-caiada" com L=${lch.L.toFixed(4)} excede teto próprio L≤${lim.paredeCaiadaLMax}`,
    };
  }
  if (lch.C < lim.paredeCaiadaCMin - 1e-4 || lch.C > lim.paredeCaiadaCMax + 1e-4) {
    return {
      ok: false,
      motivo: `"parede-caiada" com C=${lch.C.toFixed(4)} fora da faixa mineral ${lim.paredeCaiadaCMin}–${lim.paredeCaiadaCMax}`,
    };
  }
  return { ok: true };
}

function correspondeExcecaoLuminosidade(lab, lch, excecoes, motivosPermitidos, opcoes, lim) {
  if (!Array.isArray(excecoes) || excecoes.length === 0) return { exc: null, erro: null };
  for (const exc of excecoes) {
    if (!exc || !exc.hex || !motivosPermitidos.includes(exc.motivo)) continue;
    const excLab = hexParaOklab(exc.hex);
    if (deltaEOklab(lab, excLab) <= 0.015) {
      if (exc.motivo === 'parede-caiada') {
        const val = validarExcecaoParedeCaiada(exc, lch, opcoes, lim);
        if (!val.ok) return { exc: null, erro: val.motivo };
      }
      return { exc, erro: null };
    }
  }
  return { exc: null, erro: null };
}

function validarExcecoesCor(excecoesCor, familias, lim) {
  const permitidas = lim.excecoesCorPermitidas ?? ['fenda-escura'];
  const validas = [];
  const problemas = [];
  if (!Array.isArray(excecoesCor)) return { validas, problemas };

  const mapaFamilias = new Map();
  for (const fam of familias) {
    if (!fam?.nome || !Array.isArray(fam.degraus) || fam.degraus.length === 0) continue;
    const lchs = fam.degraus.map((hex) => ({ hex, ...hexParaOklch(hex) })).sort((a, b) => a.L - b.L);
    mapaFamilias.set(fam.nome, { maisEscuro: lchs[0], lchs });
  }

  for (const exc of excecoesCor) {
    if (!exc || !exc.hex || !permitidas.includes(exc.motivo)) {
      problemas.push(`Exceção de cor inválida ou não permitida: "${exc?.motivo}"`);
      continue;
    }
    if (exc.motivo === 'fenda-escura') {
      const famInfo = mapaFamilias.get(exc.familia);
      if (!famInfo) {
        problemas.push(`"fenda-escura" (${exc.hex}) referencia família inexistente "${exc.familia}"`);
        continue;
      }
      const lch = hexParaOklch(exc.hex);
      const lab = hexParaOklab(exc.hex);
      const baseEscuro = famInfo.maisEscuro;
      const dL = baseEscuro.L - lch.L;
      const dH = diferencaMatizGraus(lch.h, baseEscuro.h);
      const dC = lch.C - baseEscuro.C;
      const erros = [];
      if (lch.L < lim.luminosidadeMin - 1e-4) {
        erros.push(`L=${lch.L.toFixed(4)} < ${lim.luminosidadeMin} (nunca preto puro)`);
      }
      if (dL <= 0 || dL > lim.fendaEscuraMaxDeltaL + 1e-4) {
        erros.push(`escurecimento ΔL=${dL.toFixed(4)} fora de (0, ${lim.fendaEscuraMaxDeltaL}] sobre ${baseEscuro.hex}`);
      }
      if (dH > lim.fendaEscuraMaxDeltaHGraus + 0.1) {
        erros.push(`Δmatiz=${dH.toFixed(1)}° > ${lim.fendaEscuraMaxDeltaHGraus}° da família "${exc.familia}"`);
      }
      if (dC > lim.fendaEscuraMaxDeltaC + 1e-4) {
        erros.push(`aumento de croma ΔC=+${dC.toFixed(4)} > +${lim.fendaEscuraMaxDeltaC}`);
      }
      if (erros.length > 0) {
        problemas.push(`Exceção "fenda-escura" (${exc.hex}, família "${exc.familia}") inválida: ${erros.join('; ')}`);
      } else {
        validas.push({ ...exc, lab, lch, baseHex: baseEscuro.hex, deltaL: dL, deltaHGraus: dH });
      }
    }
  }
  return { validas, problemas };
}

export function analisarPaletaECores(paleta, geomInfo, opcoes = {}) {
  const lim = (opcoes.limites ?? LIMITES).paleta;
  const limLuz = (opcoes.limites ?? LIMITES).iluminacaoAnexoA;
  const excecoesL = opcoes.excecoesLuminosidade ?? [];
  const excecoesCor = opcoes.excecoesCor ?? [];
  const { familias, coresBase } = extrairEntradasPaleta(paleta);

  // 1. Regra 7: Contagem de cores-base, famílias e degraus
  const problemasContagem = [];
  const avisosContagem = [];
  if (coresBase.length > lim.maxCoresBase) {
    problemasContagem.push(`Total de cores-base (${coresBase.length}) excede o teto de ${lim.maxCoresBase}`);
  }
  if (familias.length === 0) {
    problemasContagem.push('Paleta sem famílias declaradas');
  } else if (familias.length < lim.familiasMin || familias.length > lim.familiasMax) {
    const msg = `Número de famílias (${familias.length}) fora da faixa ${lim.familiasMin}–${lim.familiasMax}`;
    if (paleta?.escopo === 'peca') {
      avisosContagem.push(`${msg} (paleta parcial de peça; validar no Mini-mundo)`);
    } else {
      problemasContagem.push(msg);
    }
  }
  for (const fam of familias) {
    const qtd = Array.isArray(fam.degraus) ? fam.degraus.length : 0;
    if (qtd !== lim.degrausPorFamilia) {
      problemasContagem.push(`Família "${fam.nome}" tem ${qtd} degraus (esperado ${lim.degrausPorFamilia})`);
    }
  }

  const contagem = {
    status: problemasContagem.length > 0 ? 'FAIL' : avisosContagem.length > 0 ? 'AVISO' : 'PASS',
    totalCoresBase: coresBase.length,
    totalFamilias: familias.length,
    degrausPorFamilia: familias.map((f) => ({ nome: f.nome, degraus: f.degraus?.length ?? 0 })),
    problemas: problemasContagem,
    avisos: avisosContagem,
  };

  // 2. Regra 8: ΔL e Δmatiz entre degraus de cada família
  const problemasDegraus = [];
  const avisosDegraus = [];
  const detalhesDegraus = [];
  for (const fam of familias) {
    if (!Array.isArray(fam.degraus) || fam.degraus.length < 2) continue;
    const lchs = fam.degraus.map((hex) => ({ hex, ...hexParaOklch(hex) }));
    // Ordena do mais claro para o mais escuro
    lchs.sort((a, b) => b.L - a.L);
    for (let i = 0; i < lchs.length - 1; i++) {
      const dL = Math.abs(lchs[i].L - lchs[i + 1].L);
      const dH = diferencaMatizGraus(lchs[i].h, lchs[i + 1].h);
      const cromaMin = Math.min(lchs[i].C, lchs[i + 1].C);
      const cromaQuaseZero = cromaMin < lim.cromaMinimoParaMatiz;
      const okL = dL >= lim.degrauDeltaLMin - 1e-3 && dL <= lim.degrauDeltaLMax + 1e-3;
      const okH = cromaQuaseZero
        ? true
        : dH >= lim.degrauDeltaHMinGraus - 0.2 && dH <= lim.degrauDeltaHMaxGraus + 0.2;

      detalhesDegraus.push({
        familia: fam.nome,
        par: `${lchs[i].hex} -> ${lchs[i + 1].hex}`,
        deltaL: Number(dL.toFixed(4)),
        deltaHGraus: Number(dH.toFixed(2)),
        cromaMin: Number(cromaMin.toFixed(4)),
        cromaQuaseZero,
        okL,
        okH,
      });

      if (!okL) {
        problemasDegraus.push(
          `Família "${fam.nome}" (${lchs[i].hex}->${lchs[i + 1].hex}): ΔL=${dL.toFixed(3)} fora de ${lim.degrauDeltaLMin}–${lim.degrauDeltaLMax}`,
        );
      }
      if (cromaQuaseZero) {
        avisosDegraus.push(
          `Família "${fam.nome}" (${lchs[i].hex}->${lchs[i + 1].hex}): croma quase zero (${cromaMin.toFixed(4)}), Δmatiz dispensado — o matiz da sombra vem da luz (Regra 13)`,
        );
      } else if (!okH) {
        problemasDegraus.push(
          `Família "${fam.nome}" (${lchs[i].hex}->${lchs[i + 1].hex}): Δmatiz=${dH.toFixed(1)}° fora de ${lim.degrauDeltaHMinGraus}–${lim.degrauDeltaHMaxGraus}°`,
        );
      }
    }
  }

  const degraus = {
    status: problemasDegraus.length > 0 ? 'FAIL' : avisosDegraus.length > 0 ? 'AVISO' : 'PASS',
    pares: detalhesDegraus,
    problemas: problemasDegraus,
    avisos: avisosDegraus,
  };

  // 3. Regra 11: Luminosidade L entre 0,28 e 0,94 (paleta + faces da geometria)
  const violacoesL = [];
  const excecoesUsadas = [];
  let minL = Infinity;
  let maxL = -Infinity;

  for (const c of coresBase) {
    if (c.ehLuz) continue; // cor de luz pode ter L > 0,94
    minL = Math.min(minL, c.lch.L);
    maxL = Math.max(maxL, c.lch.L);
    if (c.lch.L < lim.luminosidadeMin - 1e-4 || c.lch.L > lim.luminosidadeMax + 1e-4) {
      const { exc, erro } = correspondeExcecaoLuminosidade(
        c.lab,
        c.lch,
        excecoesL,
        lim.excecoesLuminosidadePermitidas,
        opcoes,
        lim,
      );
      if (exc) {
        excecoesUsadas.push({ origem: c.origem, hex: c.hex, L: Number(c.lch.L.toFixed(4)), motivo: exc.motivo });
      } else {
        violacoesL.push({
          origem: `paleta:${c.origem}`,
          hex: c.hex,
          L: Number(c.lch.L.toFixed(4)),
          ...(erro ? { erro } : {}),
        });
      }
    }
  }

  // Verifica cores efetivas de cada faceta da geometria
  const coresFacetas = geomInfo.facetas.map((f) => {
    const lab = linearSrgbParaOklab(f.corLinear[0], f.corLinear[1], f.corLinear[2]);
    const lch = linearSrgbParaOklch(f.corLinear[0], f.corLinear[1], f.corLinear[2]);
    const hex = linearSrgbParaHex(f.corLinear[0], f.corLinear[1], f.corLinear[2]);
    return { indice: f.indice, area: f.area, lab, lch, hex };
  });

  const areaTotalFacetas = coresFacetas.reduce((acc, cf) => acc + cf.area, 0);
  let areaNucleoLuz = 0;

  const violacoesGeometriaVistas = new Set();
  for (const cf of coresFacetas) {
    minL = Math.min(minL, cf.lch.L);
    maxL = Math.max(maxL, cf.lch.L);
    if (cf.lch.L < lim.luminosidadeMin - 1e-4 || cf.lch.L > lim.luminosidadeMax + 1e-4) {
      const { exc, erro } = correspondeExcecaoLuminosidade(
        cf.lab,
        cf.lch,
        excecoesL,
        lim.excecoesLuminosidadePermitidas,
        opcoes,
        lim,
      );
      if (exc) {
        excecoesUsadas.push({ origem: `faceta:${cf.indice}`, hex: cf.hex, L: Number(cf.lch.L.toFixed(4)), motivo: exc.motivo });
        if (exc.motivo === 'nucleo-luz') areaNucleoLuz += cf.area;
      } else if (!violacoesGeometriaVistas.has(cf.hex)) {
        violacoesGeometriaVistas.add(cf.hex);
        violacoesL.push({
          origem: `geometria:faceta-${cf.indice}`,
          hex: cf.hex,
          L: Number(cf.lch.L.toFixed(4)),
          ...(erro ? { erro } : {}),
        });
      }
    }
  }

  const fracaoAreaNucleoLuz = areaTotalFacetas > 0 ? areaNucleoLuz / areaTotalFacetas : 0;
  const maxFracNucleoLuz = lim.nucleoLuzMaxFracaoArea ?? 0.10;
  if (areaNucleoLuz > 0 && fracaoAreaNucleoLuz > maxFracNucleoLuz + 1e-6) {
    violacoesL.push({
      origem: 'geometria:nucleo-luz-area',
      hex: paleta?.luz ?? '#fff4d2',
      L: Number(maxL.toFixed(4)),
      erro: `área de "nucleo-luz" (${(fracaoAreaNucleoLuz * 100).toFixed(1)}%) excede limite ≤ ${(maxFracNucleoLuz * 100).toFixed(0)}%`,
    });
  }

  const luminosidade = {
    status: violacoesL.length > 0 ? 'FAIL' : 'PASS',
    minL: Number.isFinite(minL) ? Number(minL.toFixed(4)) : 0,
    maxL: Number.isFinite(maxL) ? Number(maxL.toFixed(4)) : 0,
    fracaoAreaNucleoLuz: Number(fracaoAreaNucleoLuz.toFixed(4)),
    violacoes: violacoesL,
    excecoesUsadas,
  };

  // 4. Regra 9: Variação por face dentro da faixa e por grupos de 2–4 faces (reprova ruído por triângulo)
  const coresBaseSemLuz = coresBase.filter((c) => !c.ehLuz);
  const corLuzPaleta = coresBase.find((c) => c.ehLuz) ?? null;
  const { validas: excecoesCorValidas, problemas: problemasExcecoesCor } = validarExcecoesCor(excecoesCor, familias, lim);

  let maxDeltaL = 0;
  let maxDeltaH = 0;
  let maxDeltaC = 0;
  let maxDeltaEBase = 0;
  let facetasVariadas = 0;
  let areaFendaEscura = 0;

  for (const cf of coresFacetas) {
    if (coresBaseSemLuz.length === 0) break;

    // 4a. Cor oficial paleta.luz exata quando declarada como nucleo-luz em excecoesLuminosidade
    if (
      corLuzPaleta &&
      deltaEOklab(cf.lab, corLuzPaleta.lab) <= lim.toleranciaCorIgualDeltaE &&
      correspondeExcecaoLuminosidade(cf.lab, cf.lch, excecoesL, ['nucleo-luz'], opcoes, lim).exc
    ) {
      continue;
    }

    // 4b. Parede caiada declarada e válida (exata)
    const matchCaiada = correspondeExcecaoLuminosidade(cf.lab, cf.lch, excecoesL, ['parede-caiada'], opcoes, lim).exc;
    if (matchCaiada && deltaEOklab(cf.lab, hexParaOklab(matchCaiada.hex)) <= lim.toleranciaCorIgualDeltaE) {
      continue;
    }

    // 4c. Fenda escura declarada e válida dentro da família da paleta (exata)
    const matchFenda = excecoesCorValidas.find(
      (e) => e.motivo === 'fenda-escura' && deltaEOklab(cf.lab, e.lab) <= lim.toleranciaCorIgualDeltaE,
    );
    if (matchFenda) {
      areaFendaEscura += cf.area;
      continue;
    }

    let melhor = coresBaseSemLuz[0];
    let menorDE = deltaEOklab(cf.lab, melhor.lab);
    for (let i = 1; i < coresBaseSemLuz.length; i++) {
      const d = deltaEOklab(cf.lab, coresBaseSemLuz[i].lab);
      if (d < menorDE) {
        menorDE = d;
        melhor = coresBaseSemLuz[i];
      }
    }
    maxDeltaEBase = Math.max(maxDeltaEBase, menorDE);
    if (menorDE > lim.toleranciaCorIgualDeltaE) {
      facetasVariadas++;
      const dL = Math.abs(cf.lch.L - melhor.lch.L);
      const dC = Math.abs(cf.lch.C - melhor.lch.C);
      const dH =
        Math.min(cf.lch.C, melhor.lch.C) >= lim.cromaMinimoParaMatiz
          ? diferencaMatizGraus(cf.lch.h, melhor.lch.h)
          : 0;
      maxDeltaL = Math.max(maxDeltaL, dL);
      maxDeltaC = Math.max(maxDeltaC, dC);
      maxDeltaH = Math.max(maxDeltaH, dH);
    }
  }

  // Agrupa facetas vizinhas com a mesma cor (ΔE <= tolerância) em ilhas de cor
  const visitado = new Uint8Array(geomInfo.facetas.length);
  const tamanhosIlhas = [];
  for (let i = 0; i < geomInfo.facetas.length; i++) {
    if (visitado[i]) continue;
    visitado[i] = 1;
    const fila = [i];
    const corSeed = coresFacetas[i].lab;
    let tamanho = 1;
    while (fila.length > 0) {
      const atual = fila.shift();
      for (const viz of geomInfo.facetas[atual].vizinhos) {
        if (visitado[viz]) continue;
        if (deltaEOklab(corSeed, coresFacetas[viz].lab) <= lim.toleranciaCorIgualDeltaE) {
          visitado[viz] = 1;
          tamanho++;
          fila.push(viz);
        }
      }
    }
    tamanhosIlhas.push(tamanho);
  }

  const ilhasUnitarias = tamanhosIlhas.filter((t) => t === 1).length;
  const fracaoUnitarias = tamanhosIlhas.length > 0 ? ilhasUnitarias / tamanhosIlhas.length : 0;
  const medianaIlha = mediana(tamanhosIlhas);
  const variacaoDetectada = facetasVariadas > 0 || geomInfo.facetasComCorDividida > 0;

  const problemasVariacao = [...problemasExcecoesCor];
  const avisosVariacao = [];

  const fracaoAreaFendaEscura = areaTotalFacetas > 0 ? areaFendaEscura / areaTotalFacetas : 0;
  const maxFracFenda = lim.fendaEscuraMaxFracaoArea ?? 0.05;
  if (areaFendaEscura > 0 && fracaoAreaFendaEscura > maxFracFenda + 1e-6) {
    problemasVariacao.push(
      `Área de "fenda-escura" (${(fracaoAreaFendaEscura * 100).toFixed(1)}%) excede limite ≤ ${(maxFracFenda * 100).toFixed(0)}% da peça`,
    );
  }

  if (geomInfo.facetasComCorDividida > 0) {
    problemasVariacao.push(
      `${geomInfo.facetasComCorDividida} faceta(s) coplanar(es) têm cores diferentes por triângulo (sorteio por triângulo isolado)`,
    );
  }

  if (variacaoDetectada) {
    if (tamanhosIlhas.length > 1 && (fracaoUnitarias > lim.maxFracaoIlhasUnitarias || medianaIlha < lim.grupoFacesMin)) {
      problemasVariacao.push(
        `Variação por triângulo/face isolada: ${(fracaoUnitarias * 100).toFixed(1)}% de ilhas unitárias (limite ≤ ${(lim.maxFracaoIlhasUnitarias * 100).toFixed(0)}%), mediana=${medianaIlha.toFixed(1)} faces (esperado ${lim.grupoFacesMin}–${lim.grupoFacesMax})`,
      );
    }
    if (maxDeltaL > lim.variacaoFaceDeltaLMax + 0.002) {
      problemasVariacao.push(
        `ΔL máximo por face (${maxDeltaL.toFixed(4)}) excede limite ±${lim.variacaoFaceDeltaLMax}`,
      );
    }
    if (maxDeltaH > lim.variacaoFaceDeltaHMaxGraus + 0.5) {
      problemasVariacao.push(
        `Δmatiz máximo por face (${maxDeltaH.toFixed(1)}°) excede limite ±${lim.variacaoFaceDeltaHMaxGraus}°`,
      );
    }
    if (maxDeltaC > lim.variacaoFaceDeltaCMax + 0.002) {
      problemasVariacao.push(
        `Δcroma máximo por face (${maxDeltaC.toFixed(4)}) excede limite ±${lim.variacaoFaceDeltaCMax}`,
      );
    }
  } else if (opcoes.categoria === 'natureza' && geomInfo.facetas.length >= 6) {
    avisosVariacao.push(
      'Peça de natureza sem variação de cor por grupos de 2–4 faces (todas as facetas usam degrau exato)',
    );
  }

  const variacaoPorFace = {
    status: problemasVariacao.length > 0 ? 'FAIL' : avisosVariacao.length > 0 ? 'AVISO' : 'PASS',
    variacaoDetectada,
    facetasVariadas,
    facetasComCorDividida: geomInfo.facetasComCorDividida,
    maxDeltaL: Number(maxDeltaL.toFixed(4)),
    maxDeltaHGraus: Number(maxDeltaH.toFixed(2)),
    maxDeltaC: Number(maxDeltaC.toFixed(4)),
    totalIlhasCor: tamanhosIlhas.length,
    ilhasUnitarias,
    fracaoIlhasUnitarias: Number(fracaoUnitarias.toFixed(4)),
    medianaTamanhoIlha: Number(medianaIlha.toFixed(2)),
    problemas: problemasVariacao,
    avisos: avisosVariacao,
  };

  // 5. Regra 10: ΔE OKLab entre faces vizinhas (modelo de iluminação simplificado do Anexo A)
  const dirSol = normalizar(limLuz.direcaoSol);
  const corDir = hexParaLinearSrgb(limLuz.corDirecionalHex);
  const corCeu = hexParaLinearSrgb(limLuz.corCeuHex);
  const corChao = hexParaLinearSrgb(limLuz.corChaoHex);

  const labIluminado = geomInfo.facetas.map((f) => {
    const ndotl = dot3(f.normal, dirSol);
    const difusa = Math.max(0, ndotl) * limLuz.intensidadeDirecional;
    const tHemi = 0.5 * f.normal[1] + 0.5;
    const hr = (corChao.r + (corCeu.r - corChao.r) * tHemi) * limLuz.intensidadeHemisferica;
    const hg = (corChao.g + (corCeu.g - corChao.g) * tHemi) * limLuz.intensidadeHemisferica;
    const hb = (corChao.b + (corCeu.b - corChao.b) * tHemi) * limLuz.intensidadeHemisferica;

    const r = f.corLinear[0] * (corDir.r * difusa + hr);
    const g = f.corLinear[1] * (corDir.g * difusa + hg);
    const b = f.corLinear[2] * (corDir.b * difusa + hb);
    return { ndotl, lab: linearSrgbParaOklab(r, g, b) };
  });

  const deltasClaro = [];
  const deltasSombra = [];
  const deltasTransicao = [];

  for (const ar of geomInfo.arestasEntreFacetas) {
    const a = labIluminado[ar.a];
    const b = labIluminado[ar.b];
    const de = deltaEOklab(a.lab, b.lab);
    if (a.ndotl > limLuz.limiarLadoClaroNdotL && b.ndotl > limLuz.limiarLadoClaroNdotL) {
      deltasClaro.push(de);
    } else if (a.ndotl < limLuz.limiarSombraNdotL && b.ndotl < limLuz.limiarSombraNdotL) {
      deltasSombra.push(de);
    } else {
      deltasTransicao.push(de);
    }
  }

  const pctClaroOk =
    deltasClaro.length > 0
      ? deltasClaro.filter((d) => d >= lim.deltaEVisivelClaroMin).length / deltasClaro.length
      : 1;
  const pctSombraOk =
    deltasSombra.length > 0
      ? deltasSombra.filter((d) => d >= lim.deltaEVisivelSombraMin).length / deltasSombra.length
      : 1;

  const avisosDeltaE = [];
  if (deltasClaro.length > 0 && pctClaroOk < lim.deltaEFracaoArestasMin) {
    avisosDeltaE.push(
      `Lado claro (modelo Anexo A): ${(pctClaroOk * 100).toFixed(1)}% das arestas >= ${lim.deltaEVisivelClaroMin} (meta >= ${(lim.deltaEFracaoArestasMin * 100).toFixed(0)}%)`,
    );
  }
  if (deltasSombra.length > 0 && pctSombraOk < lim.deltaEFracaoArestasMin) {
    avisosDeltaE.push(
      `Sombra (modelo Anexo A, sem luzes locais): ${(pctSombraOk * 100).toFixed(1)}% das arestas >= ${lim.deltaEVisivelSombraMin} (meta >= ${(lim.deltaEFracaoArestasMin * 100).toFixed(0)}%)`,
    );
  }

  const deltaEVizinhos = {
    // Em peça isolada com iluminação simplificada do Anexo A, divergência gera AVISO
    // (a verificação definitiva da Regra 10 é na captura sem antisserrilhado da cena real).
    status: avisosDeltaE.length > 0 ? 'AVISO' : 'PASS',
    arestasClaro: deltasClaro.length,
    pctClaroAcimaLimiar: Number((pctClaroOk * 100).toFixed(1)),
    medianaDeltaEClaro: Number(mediana(deltasClaro).toFixed(4)),
    arestasSombra: deltasSombra.length,
    pctSombraAcimaLimiar: Number((pctSombraOk * 100).toFixed(1)),
    medianaDeltaESombra: Number(mediana(deltasSombra).toFixed(4)),
    arestasTransicao: deltasTransicao.length,
    medianaDeltaETransicao: Number(mediana(deltasTransicao).toFixed(4)),
    avisos: avisosDeltaE,
    notaModelo: 'Calculado com modelo Lambert simplificado do Anexo A (direcional 0,65 + hemisférica 0,35); confirmar na captura da cena real.',
  };

  return {
    contagem,
    degraus,
    luminosidade,
    variacaoPorFace,
    deltaEVizinhos,
  };
}
