import * as THREE from 'three';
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
  const lMin = lim.paredeCaiadaLMin ?? 0.92;
  if (lch.L < lMin - 1e-4) {
    return {
      ok: false,
      motivo: `"parede-caiada" com L=${lch.L.toFixed(4)} abaixo do piso mineral L≥${lMin}`,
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

function validarExcecaoTela(exc, lch, opcoes, lim) {
  if (!exc || exc.motivo !== 'tela') return { ok: true };
  if (opcoes.categoria !== 'fabricado') {
    return { ok: false, motivo: 'exceção "tela" só é permitida em peças fabricadas' };
  }
  const tipos = lim.telaTiposPermitidos ?? ['maquina', 'objeto-simbolo'];
  if (!opcoes.tipo || !tipos.includes(opcoes.tipo)) {
    return {
      ok: false,
      motivo: `exceção "tela" não permitida para tipo "${opcoes.tipo ?? 'indefinido'}" (permitidos: ${tipos.join(', ')})`,
    };
  }
  const lMin = lim.telaLMin ?? 0.08;
  const lMax = lim.telaLMax ?? 0.96;
  if (lch.L < lMin - 1e-4 || lch.L > lMax + 1e-4) {
    return {
      ok: false,
      motivo: `"tela" com L=${lch.L.toFixed(4)} fora da faixa permitida ${lMin}–${lMax}`,
    };
  }
  return { ok: true };
}

function validarExcecaoFresta(exc, lch, opcoes, lim) {
  if (!exc || exc.motivo !== 'fresta') return { ok: true };
  if (opcoes.categoria !== 'fabricado') {
    return { ok: false, motivo: 'exceção "fresta" só é permitida em peças fabricadas' };
  }
  const tipos = lim.frestaTiposPermitidos ?? ['construcao-pequena', 'maquina', 'colmeia', 'objeto-simbolo'];
  if (!opcoes.tipo || !tipos.includes(opcoes.tipo)) {
    return {
      ok: false,
      motivo: `exceção "fresta" não permitida para tipo "${opcoes.tipo ?? 'indefinido'}" (permitidos: ${tipos.join(', ')})`,
    };
  }
  if (lch.L >= lim.luminosidadeMin + 1e-4) {
    return {
      ok: false,
      motivo: `"fresta" com L=${lch.L.toFixed(4)} não pode liberar cor clara (só escuro L < ${lim.luminosidadeMin})`,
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
      } else if (exc.motivo === 'tela') {
        const val = validarExcecaoTela(exc, lch, opcoes, lim);
        if (!val.ok) return { exc: null, erro: val.motivo };
      } else if (exc.motivo === 'fresta') {
        const val = validarExcecaoFresta(exc, lch, opcoes, lim);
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
    if (opcoes.permitirPaletaParcial) {
      avisosContagem.push(`${msg} (paleta parcial de teste)`);
    } else {
      problemasContagem.push(
        paleta?.escopo === 'peca'
          ? `${msg} (paleta local escopo:"peca" não substitui a paleta única de ${lim.familiasMin}–${lim.familiasMax} famílias do Mini-mundo)`
          : msg,
      );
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
  const corLuzPaletaRef = coresBase.find((c) => c.ehLuz) ?? null;
  let areaNucleoLuz = 0;
  let areaTela = 0;
  let areaFresta = 0;
  let areaParedeCaiada = 0;

  const violacoesGeometriaVistas = new Set();
  for (const cf of coresFacetas) {
    minL = Math.min(minL, cf.lch.L);
    maxL = Math.max(maxL, cf.lch.L);

    // Acumula área de nucleo-luz / paleta.luz, tela, fresta e parede-caiada INDEPENDENTE de L > 0,94 ou L < 0,28
    const matchNucleoExc = correspondeExcecaoLuminosidade(cf.lab, cf.lch, excecoesL, ['nucleo-luz'], opcoes, lim).exc;
    const ehCorLuzPaleta =
      Boolean(corLuzPaletaRef) && deltaEOklab(cf.lab, corLuzPaletaRef.lab) <= lim.toleranciaCorIgualDeltaE;
    if (matchNucleoExc || ehCorLuzPaleta) {
      areaNucleoLuz += cf.area;
    }
    const matchTelaExc = correspondeExcecaoLuminosidade(cf.lab, cf.lch, excecoesL, ['tela'], opcoes, lim).exc;
    if (matchTelaExc) {
      areaTela += cf.area;
    }
    const matchFrestaExc = correspondeExcecaoLuminosidade(cf.lab, cf.lch, excecoesL, ['fresta'], opcoes, lim).exc;
    if (matchFrestaExc) {
      areaFresta += cf.area;
    }
    const matchCaiadaExc = correspondeExcecaoLuminosidade(cf.lab, cf.lch, excecoesL, ['parede-caiada'], opcoes, lim).exc;
    if (matchCaiadaExc) {
      areaParedeCaiada += cf.area;
    }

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
  const maxFracNucleoLuz = lim.nucleoLuzMaxFracaoArea ?? 0.05;
  const nucleoLuzExcedeu = areaNucleoLuz > 0 && fracaoAreaNucleoLuz > maxFracNucleoLuz + 1e-6;
  if (nucleoLuzExcedeu) {
    violacoesL.push({
      origem: 'geometria:nucleo-luz-area',
      hex: paleta?.luz ?? '#fff4d2',
      L: Number(maxL.toFixed(4)),
      erro: `área de "nucleo-luz" / paleta.luz (${(fracaoAreaNucleoLuz * 100).toFixed(1)}%) excede limite ≤ ${(maxFracNucleoLuz * 100).toFixed(0)}%`,
    });
  }

  const fracaoAreaTela = areaTotalFacetas > 0 ? areaTela / areaTotalFacetas : 0;
  const maxFracTela = lim.telaMaxFracaoArea ?? 0.20;
  const telaExcedeu = areaTela > 0 && fracaoAreaTela > maxFracTela + 1e-6;
  if (telaExcedeu) {
    violacoesL.push({
      origem: 'geometria:tela-area',
      hex: excecoesL.find((e) => e?.motivo === 'tela')?.hex ?? '#0f1218',
      L: Number(minL.toFixed(4)),
      erro: `área de "tela" (${(fracaoAreaTela * 100).toFixed(1)}%) excede limite ≤ ${(maxFracTela * 100).toFixed(0)}%`,
    });
  }

  const fracaoAreaFresta = areaTotalFacetas > 0 ? areaFresta / areaTotalFacetas : 0;
  const maxFracFresta = lim.frestaMaxFracaoArea ?? 0.03;
  const frestaExcedeu = areaFresta > 0 && fracaoAreaFresta > maxFracFresta + 1e-6;
  if (frestaExcedeu) {
    violacoesL.push({
      origem: 'geometria:fresta-area',
      hex: excecoesL.find((e) => e?.motivo === 'fresta')?.hex ?? '#0f1012',
      L: Number(minL.toFixed(4)),
      erro: `área de "fresta" (${(fracaoAreaFresta * 100).toFixed(1)}%) excede limite ≤ ${(maxFracFresta * 100).toFixed(0)}%`,
    });
  }

  const fracaoAreaParedeCaiada = areaTotalFacetas > 0 ? areaParedeCaiada / areaTotalFacetas : 0;
  const maxFracCaiada = lim.paredeCaiadaMaxFracaoArea ?? 0.60;
  const caiadaExcedeu = areaParedeCaiada > 0 && fracaoAreaParedeCaiada > maxFracCaiada + 1e-6;
  if (caiadaExcedeu && Array.isArray(opcoes.familiasCor)) {
    violacoesL.push({
      origem: 'geometria:parede-caiada-area',
      hex: excecoesL.find((e) => e?.motivo === 'parede-caiada')?.hex ?? '#f2eee4',
      L: Number(maxL.toFixed(4)),
      erro: `área de "parede-caiada" (${(fracaoAreaParedeCaiada * 100).toFixed(1)}%) excede limite ≤ ${(maxFracCaiada * 100).toFixed(0)}%`,
    });
  }

  const luminosidade = {
    status: violacoesL.length > 0 ? 'FAIL' : 'PASS',
    minL: Number.isFinite(minL) ? Number(minL.toFixed(4)) : 0,
    maxL: Number.isFinite(maxL) ? Number(maxL.toFixed(4)) : 0,
    fracaoAreaNucleoLuz: Number(fracaoAreaNucleoLuz.toFixed(4)),
    fracaoAreaTela: Number(fracaoAreaTela.toFixed(4)),
    fracaoAreaFresta: Number(fracaoAreaFresta.toFixed(4)),
    fracaoAreaParedeCaiada: Number(fracaoAreaParedeCaiada.toFixed(4)),
    violacoes: violacoesL,
    excecoesUsadas,
  };

  // 4. Regra 9: Variação por face dentro da faixa e por grupos de 2–4 faces (reprova ruído por triângulo)
  const coresBaseSemLuz = coresBase.filter((c) => !c.ehLuz);
  const corLuzPaleta = corLuzPaletaRef;
  const { validas: excecoesCorValidas, problemas: problemasExcecoesCor } = validarExcecoesCor(excecoesCor, familias, lim);

  let maxDeltaL = 0;
  let maxDeltaH = 0;
  let maxDeltaC = 0;
  let maxDeltaEBase = 0;
  let facetasVariadas = 0;
  let areaFendaEscura = 0;
  let areaAcento = 0;
  const familiaPorFaceta = new Array(coresFacetas.length).fill(null);
  const areaPorFamilia = new Map();
  const fendaFacetasPorExc = new Map();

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

    // 4b2. Fresta e tela declaradas e válidas na Regra 11 (resolve conflito R9 × R11)
    const matchFresta = correspondeExcecaoLuminosidade(cf.lab, cf.lch, excecoesL, ['fresta'], opcoes, lim).exc;
    if (matchFresta && deltaEOklab(cf.lab, hexParaOklab(matchFresta.hex)) <= lim.toleranciaCorIgualDeltaE) {
      continue;
    }
    const matchTela = correspondeExcecaoLuminosidade(cf.lab, cf.lch, excecoesL, ['tela'], opcoes, lim).exc;
    if (matchTela && deltaEOklab(cf.lab, hexParaOklab(matchTela.hex)) <= lim.toleranciaCorIgualDeltaE) {
      continue;
    }

    // 4c. Fenda escura declarada e válida dentro da família da paleta (exata)
    const matchFenda = excecoesCorValidas.find(
      (e) => e.motivo === 'fenda-escura' && deltaEOklab(cf.lab, e.lab) <= lim.toleranciaCorIgualDeltaE,
    );
    if (matchFenda) {
      areaFendaEscura += cf.area;
      areaPorFamilia.set(matchFenda.familia, (areaPorFamilia.get(matchFenda.familia) ?? 0) + cf.area);
      let lista = fendaFacetasPorExc.get(matchFenda);
      if (!lista) {
        lista = [];
        fendaFacetasPorExc.set(matchFenda, lista);
      }
      lista.push(cf.indice);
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
    const dL = Math.abs(cf.lch.L - melhor.lch.L);
    const dC = Math.abs(cf.lch.C - melhor.lch.C);
    const dH =
      Math.min(cf.lch.C, melhor.lch.C) >= lim.cromaMinimoParaMatiz
        ? diferencaMatizGraus(cf.lch.h, melhor.lch.h)
        : 0;
    const dentroVariacaoFam =
      menorDE <= lim.toleranciaCorIgualDeltaE ||
      (dL <= lim.variacaoFaceDeltaLMax + 0.002 &&
        dH <= lim.variacaoFaceDeltaHMaxGraus + 0.5 &&
        dC <= lim.variacaoFaceDeltaCMax + 0.002);
    if (
      dentroVariacaoFam &&
      melhor.familia === 'acento' &&
      cf.lch.L >= lim.luminosidadeMin - 1e-4 &&
      cf.lch.L <= lim.luminosidadeMax + 1e-4
    ) {
      areaAcento += cf.area;
    } else if (dentroVariacaoFam && melhor.familia && melhor.familia !== 'acento') {
      familiaPorFaceta[cf.indice] = melhor.familia;
      areaPorFamilia.set(melhor.familia, (areaPorFamilia.get(melhor.familia) ?? 0) + cf.area);
    }

    if (menorDE > lim.toleranciaCorIgualDeltaE) {
      facetasVariadas++;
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

  if (nucleoLuzExcedeu) {
    problemasVariacao.push(
      `Área de "nucleo-luz" / paleta.luz (${(fracaoAreaNucleoLuz * 100).toFixed(1)}%) excede limite ≤ ${(maxFracNucleoLuz * 100).toFixed(0)}% da peça`,
    );
  }
  if (telaExcedeu) {
    problemasVariacao.push(
      `Área de "tela" (${(fracaoAreaTela * 100).toFixed(1)}%) excede limite ≤ ${(maxFracTela * 100).toFixed(0)}% da peça`,
    );
  }
  if (frestaExcedeu) {
    problemasVariacao.push(
      `Área de "fresta" (${(fracaoAreaFresta * 100).toFixed(1)}%) excede limite ≤ ${(maxFracFresta * 100).toFixed(0)}% da peça`,
    );
  }

  const fracaoAreaFendaEscura = areaTotalFacetas > 0 ? areaFendaEscura / areaTotalFacetas : 0;
  const maxFracFenda = lim.fendaEscuraMaxFracaoArea ?? 0.02;
  if (areaFendaEscura > 0 && fracaoAreaFendaEscura > maxFracFenda + 1e-6) {
    problemasVariacao.push(
      `Área de "fenda-escura" (${(fracaoAreaFendaEscura * 100).toFixed(1)}%) excede limite ≤ ${(maxFracFenda * 100).toFixed(0)}% da peça`,
    );
  }

  // Trava de presença e contorno da família de cada fenda-escura usada na peça:
  // família declarada deve ocupar >= 5% da área da própria peça,
  // >= 35% do perímetro do contorno da fenda deve encostar na família (aresta soldada ou <= 0,20% H)
  // e toda a fenda deve permanecer contida a distância máxima <= 1,5% H da família.
  const alturaH = opcoes.alturaH ?? (opcoes.limites ?? LIMITES).unidade.alturaHPadrao;
  const minFracFamPeca = lim.fendaEscuraMinFracaoAreaFamiliaPeca ?? 0.05;
  const maxDist3D = (lim.fendaEscuraProximidade3DMaxFracaoH ?? 0.002) * alturaH;
  const minFracContorno = lim.fendaEscuraMinFracaoContorno ?? 0.35;
  const maxDistContencao = (lim.fendaEscuraDistMaxFracaoH ?? 0.015) * alturaH;
  const triTmp = new THREE.Triangle();
  const closestTmp = new THREE.Vector3();
  const pATmp = new THREE.Vector3();
  const pBTmp = new THREE.Vector3();
  const pCTmp = new THREE.Vector3();
  const ptTmp = new THREE.Vector3();
  const chaveVert = (p) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)},${Math.round(p[2] * 1e4)}`;

  for (const [exc, fendaIndices] of fendaFacetasPorExc.entries()) {
    const areaFam = areaPorFamilia.get(exc.familia) ?? 0;
    const fracFam = areaTotalFacetas > 0 ? areaFam / areaTotalFacetas : 0;
    if (fracFam < minFracFamPeca - 1e-6) {
      problemasVariacao.push(
        `"fenda-escura" (${exc.hex}) declara família "${exc.familia}" presente em apenas ${(fracFam * 100).toFixed(1)}% da peça (mínimo ≥ ${(minFracFamPeca * 100).toFixed(0)}%)`,
      );
      continue;
    }

    const vertsTopoFam = new Set();
    const trisFam = [];
    for (let fi = 0; fi < geomInfo.facetas.length; fi++) {
      if (familiaPorFaceta[fi] !== exc.familia) continue;
      const fac = geomInfo.facetas[fi];
      for (const ti of fac.triangulos) {
        trisFam.push(geomInfo.triangulosMundo[ti].pontos);
      }
    }
    for (const fi of fendaIndices) {
      const fac = geomInfo.facetas[fi];
      const temVizFam = fac.vizinhos.some((vi) => familiaPorFaceta[vi] === exc.familia);
      if (temVizFam) {
        const vertsVizFam = new Set();
        for (const vi of fac.vizinhos) {
          if (familiaPorFaceta[vi] === exc.familia) {
            for (const vp of geomInfo.facetas[vi].vertices) vertsVizFam.add(chaveVert(vp));
          }
        }
        for (const vp of fac.vertices) {
          const ch = chaveVert(vp);
          if (vertsVizFam.has(ch)) vertsTopoFam.add(ch);
        }
      }
    }

    const distParaFamilia = (p) => {
      const ch = chaveVert(p);
      if (vertsTopoFam.has(ch)) return 0;
      ptTmp.set(p[0], p[1], p[2]);
      let melhor = Infinity;
      for (let t = 0; t < trisFam.length; t++) {
        const [a, b, c] = trisFam[t];
        pATmp.set(a[0], a[1], a[2]);
        pBTmp.set(b[0], b[1], b[2]);
        pCTmp.set(c[0], c[1], c[2]);
        triTmp.set(pATmp, pBTmp, pCTmp);
        triTmp.closestPointToPoint(ptTmp, closestTmp);
        const d = ptTmp.distanceTo(closestTmp);
        if (d < melhor) melhor = d;
      }
      return melhor;
    };

    // Extrai arestas do contorno da fenda: borda aberta da cavidade (count === 1) ou arestas entre facetas se fechada
    const arestasTriFenda = new Map();
    const facetaDoTriFenda = new Map();
    const vertsFendaMap = new Map();
    for (const fi of fendaIndices) {
      for (const vp of geomInfo.facetas[fi].vertices) {
        const ch = chaveVert(vp);
        if (!vertsFendaMap.has(ch)) vertsFendaMap.set(ch, vp);
      }
      for (const ti of geomInfo.facetas[fi].triangulos) {
        facetaDoTriFenda.set(ti, fi);
        const pts = geomInfo.triangulosMundo[ti].pontos;
        for (let k = 0; k < 3; k++) {
          const a = pts[k];
          const b = pts[(k + 1) % 3];
          const ka = chaveVert(a);
          const kb = chaveVert(b);
          const chAr = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
          let rec = arestasTriFenda.get(chAr);
          if (!rec) {
            rec = { a, b, count: 0, facetas: new Set() };
            arestasTriFenda.set(chAr, rec);
          }
          rec.count++;
          rec.facetas.add(fi);
        }
      }
    }

    const arestasBordaFenda = [...arestasTriFenda.values()].filter((e) => e.count === 1);
    const contornoFenda =
      arestasBordaFenda.length > 0
        ? arestasBordaFenda
        : [...arestasTriFenda.values()].filter((e) => e.facetas.size >= 2);

    const distVertCache = new Map();
    const getDistVert = (p) => {
      const ch = chaveVert(p);
      if (!distVertCache.has(ch)) distVertCache.set(ch, distParaFamilia(p));
      return distVertCache.get(ch);
    };

    let distMaxObs = 0;
    for (const vp of vertsFendaMap.values()) {
      const d = getDistVert(vp);
      if (d > distMaxObs) distMaxObs = d;
    }

    let perimTotal = 0;
    let perimEncostado = 0;
    for (const ar of contornoFenda) {
      const len = Math.hypot(ar.b[0] - ar.a[0], ar.b[1] - ar.a[1], ar.b[2] - ar.a[2]);
      if (len <= 1e-9) continue;
      perimTotal += len;
      const dA = getDistVert(ar.a);
      const dB = getDistVert(ar.b);
      if (dA <= maxDist3D + 1e-7 && dB <= maxDist3D + 1e-7) {
        perimEncostado += len;
      }
    }

    const fracContorno = perimTotal > 1e-9 ? perimEncostado / perimTotal : 0;
    if (fracContorno < minFracContorno - 1e-6) {
      problemasVariacao.push(
        `"fenda-escura" (${exc.hex}, família "${exc.familia}") tem apenas ${(fracContorno * 100).toFixed(1)}% do contorno encostado na família (mínimo ≥ ${(minFracContorno * 100).toFixed(0)}% em ≤ ${(lim.fendaEscuraProximidade3DMaxFracaoH * 100).toFixed(2)}% H)`,
      );
    }
    if (distMaxObs > maxDistContencao + 1e-6) {
      problemasVariacao.push(
        `"fenda-escura" (${exc.hex}, família "${exc.familia}") se afasta ${((distMaxObs / alturaH) * 100).toFixed(2)}% H da família (teto ≤ ${((maxDistContencao / alturaH) * 100).toFixed(2)}% H)`,
      );
    }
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

  // 4.5. Conferência das famílias de cor declaradas na ficha (ficha.familiasCor):
  // - obrigatória e não vazia, sem duplicatas, todas existentes em paleta.familias;
  // - dominante medida por área deve coincidir com ficha.familiasCor[0];
  // - nenhuma família não declarada pode exceder 2% da área da peça;
  // - toda família declarada precisa ser usada de fato (>= 0,1% da área), evitando lista "todas".
  const familiasValidasSet = new Set(familias.map((f) => f.nome).filter(Boolean));
  const declaradasBrutas = opcoes.familiasCor;
  const problemasFamiliasCor = [];
  const areaFamiliasOrdenadas = [...areaPorFamilia.entries()]
    .map(([nome, area]) => ({
      nome,
      area,
      fracao: areaTotalFacetas > 0 ? area / areaTotalFacetas : 0,
    }))
    .sort((a, b) => b.area - a.area);
  const dominanteMedida = areaFamiliasOrdenadas[0] ?? null;
  const maxFracNaoDecl = lim.familiaNaoDeclaradaMaxFracaoArea ?? 0.02;
  const minFracDecl = lim.familiaDeclaradaMinFracaoArea ?? 0.001;

  if (!Array.isArray(declaradasBrutas) || declaradasBrutas.length === 0) {
    problemasFamiliasCor.push(
      'ficha.familiasCor ausente ou vazia (declare as famílias de cor usadas na peça, com a dominante primeiro)',
    );
  } else {
    const vistas = new Set();
    const declaradas = [];
    for (const nomeFam of declaradasBrutas) {
      if (typeof nomeFam !== 'string' || !familiasValidasSet.has(nomeFam)) {
        problemasFamiliasCor.push(
          `ficha.familiasCor declara família inexistente na paleta: "${nomeFam}"`,
        );
        continue;
      }
      if (vistas.has(nomeFam)) {
        problemasFamiliasCor.push(`ficha.familiasCor contém família repetida: "${nomeFam}"`);
        continue;
      }
      vistas.add(nomeFam);
      declaradas.push(nomeFam);
    }

    if (declaradas.length > 0 && areaTotalFacetas > 0) {
      if (!dominanteMedida) {
        problemasFamiliasCor.push('nenhuma família da paleta detectada na geometria da peça');
      } else if (dominanteMedida.nome !== declaradas[0]) {
        problemasFamiliasCor.push(
          `família dominante medida "${dominanteMedida.nome}" (${(dominanteMedida.fracao * 100).toFixed(1)}%) difere de ficha.familiasCor[0]="${declaradas[0]}"`,
        );
      }

      for (const item of areaFamiliasOrdenadas) {
        if (!vistas.has(item.nome) && item.fracao > maxFracNaoDecl + 1e-6) {
          problemasFamiliasCor.push(
            `família não declarada "${item.nome}" ocupa ${(item.fracao * 100).toFixed(1)}% da peça (limite ≤ ${(maxFracNaoDecl * 100).toFixed(0)}%)`,
          );
        }
      }

      if (!opcoes.ignorarFamiliasVazias) {
        for (const nomeDecl of declaradas) {
          const areaDecl = areaPorFamilia.get(nomeDecl) ?? 0;
          const fracDecl = areaDecl / areaTotalFacetas;
          if (fracDecl < minFracDecl - 1e-6) {
            problemasFamiliasCor.push(
              `família declarada "${nomeDecl}" não é usada na peça (${(fracDecl * 100).toFixed(2)}% < ${(minFracDecl * 100).toFixed(1)}%) — liste apenas as famílias usadas`,
            );
          }
        }
      }

      // Cor de acento não pode estourar o teto da peça nem superar a família dominante declarada
      const fracaoAreaAcento = areaAcento / areaTotalFacetas;
      const maxFracAcento = lim.acentoMaxFracaoArea ?? 0.25;
      if (areaAcento > 0 && fracaoAreaAcento > maxFracAcento + 1e-6) {
        problemasFamiliasCor.push(
          `cor de "acento" ocupa ${(fracaoAreaAcento * 100).toFixed(1)}% da peça (limite ≤ ${(maxFracAcento * 100).toFixed(0)}%)`,
        );
      } else if (areaAcento > 0 && dominanteMedida && areaAcento > dominanteMedida.area + 1e-9) {
        problemasFamiliasCor.push(
          `cor de "acento" (${(fracaoAreaAcento * 100).toFixed(1)}%) supera a família dominante "${dominanteMedida.nome}" (${(dominanteMedida.fracao * 100).toFixed(1)}%)`,
        );
      }
      if (caiadaExcedeu) {
        problemasFamiliasCor.push(
          `"parede-caiada" ocupa ${(fracaoAreaParedeCaiada * 100).toFixed(1)}% da peça (limite ≤ ${(maxFracCaiada * 100).toFixed(0)}%)`,
        );
      }
    }
  }

  const familiasCor = {
    status: problemasFamiliasCor.length > 0 ? 'FAIL' : 'PASS',
    declaradas: Array.isArray(declaradasBrutas) ? [...declaradasBrutas] : [],
    dominanteMedida: dominanteMedida?.nome ?? null,
    distribuicao: areaFamiliasOrdenadas.map((x) => ({
      nome: x.nome,
      porcentagemArea: Number((x.fracao * 100).toFixed(2)),
    })),
    problemas: problemasFamiliasCor,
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
    familiasCor,
    deltaEVizinhos,
  };
}
