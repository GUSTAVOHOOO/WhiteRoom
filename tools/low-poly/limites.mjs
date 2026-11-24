/**
 * Limites v0 do guia low-poly da WhiteRoom.
 * Todos os limiares ficam centralizados aqui para calibração em A4/A5
 * nas 5 peças da TraceFarm (árvore, colmeia, pedra, abrigo, passaporte).
 */
export const LIMITES = {
  versao: 'v0',
  calibracaoPendente: ['arvore', 'colmeia', 'pedra', 'abrigo', 'passaporte'],

  unidade: {
    // H = altura interna do vidro da Vitrine em unidades de mundo da peça
    alturaHPadrao: 1.0,
    razaoLarguraVidro: 1.1, // vidro 1,1x mais largo que alto (seção 6)
  },

  triangulosPorTipo: {
    'pedra-p': { min: 8, max: 20 },
    'pedra-g': { min: 24, max: 60 },
    'copa-p': { min: 20, max: 60 },
    'copa-g': { min: 80, max: 160 },
    'tronco': { min: 40, max: 120 },
    'tufo': { min: 4, max: 12 },
    'flor': { min: 8, max: 16 },
    'colmeia': { min: 60, max: 140 },
    'superficie-matematica': { min: 288, max: 800 },
    'fumaca': { min: 100, max: 400 },
    'construcao-pequena': { min: 300, max: 900 },
    'maquina': { min: 80, max: 300 },
    'cabo': { min: 60, max: 100 },
    'agua': { min: 150, max: 500 },
    'terreno': { min: 800, max: 2000 },
    'objeto-simbolo': { min: 150, max: 1200 },
  },

  miniMundo: {
    maxTriangulos: 20000,
    maxChamadasDesenho: 25,
  },

  geometria: {
    toleranciaSolda: 1e-4,
    toleranciaPlanoFracaoH: 1e-3,
    areaDegeneradaMin: 1e-10,
    arestaDegeneradaMin: 1e-7,
  },

  chanfro: {
    minFracaoH: 0.003, // 0,3% H (regra 3)
    maxFracaoH: 0.008, // 0,8% H (regra 3)
  },

  angulos: {
    coplanarMaxGraus: 3, // < 3° funde como mesma faceta
    visivelMinGraus: 12, // > 12° visível; 3°–12° é faixa proibida
    maxPorcentagemFaixaProibida: 5, // até 5% das arestas entre facetas
    medianaNaturezaMinGraus: 20,
    medianaNaturezaMaxGraus: 45,
    binsHistogramaGraus: [0, 3, 12, 20, 30, 45, 60, 90, 180],
  },

  tamanhos: {
    // Classificação por área de faceta relativa a a_ref = percentil 95 das facetas
    percentilReferencia: 0.95,
    limiarGFracaoRef: 0.40, // G >= 40% de a_ref
    limiarMFracaoRef: 0.15, // 15% <= M < 40% de a_ref; P < 15% de a_ref
    alvoPorcentagem: { G: 60, M: 30, P: 10 },
    bandasAceitasPorcentagem: {
      G: { min: 40, max: 80 },
      M: { min: 10, max: 50 },
      P: { min: 2, max: 30 },
    },
    razaoMaiorMenorMin: 2.5,
    minFacetasParaReguaFirme: 24, // abaixo disso, 60/30/10 em peça isolada é frágil (AVISO)
  },

  paleta: {
    degrausPorFamilia: 3,
    familiasMin: 5,
    familiasMax: 7,
    maxCoresBase: 24,
    degrauDeltaLMin: 0.06,
    degrauDeltaLMax: 0.12,
    degrauDeltaHMinGraus: 6,
    degrauDeltaHMaxGraus: 20,
    cromaMinimoParaMatiz: 0.01,
    luminosidadeMin: 0.28,
    luminosidadeMax: 0.94,
    excecoesLuminosidadePermitidas: ['fresta', 'tela', 'nucleo-luz'],
    toleranciaCorIgualDeltaE: 0.004,
    variacaoFaceDeltaLMin: 0.02,
    variacaoFaceDeltaLMax: 0.035,
    variacaoFaceDeltaHMinGraus: 4,
    variacaoFaceDeltaHMaxGraus: 8,
    variacaoFaceDeltaCMax: 0.012,
    grupoFacesMin: 2,
    grupoFacesMax: 4,
    // Acima desta fração de ilhas de cor com 1 só triângulo/faceta (quando há variação),
    // caracterizamos sorteio por triângulo isolado (ruído).
    maxFracaoIlhasUnitarias: 0.35,
    deltaEVisivelClaroMin: 0.02,
    deltaEVisivelSombraMin: 0.015,
    deltaEFracaoArestasMin: 0.90,
  },

  iluminacaoAnexoA: {
    // Modelo simplificado do Anexo A (direcional 0,65 + hemisférica 0,35)
    direcaoSol: [0.55, 0.78, 0.30],
    intensidadeDirecional: 0.65,
    corDirecionalHex: '#fff9ef',
    intensidadeHemisferica: 0.35,
    corCeuHex: '#fff2dc',
    corChaoHex: '#4a6482', // sombra com matiz azulado, L >= 0,18
    limiarLadoClaroNdotL: 0.15,
    limiarSombraNdotL: 0.0,
  },

  silhueta: {
    fovGraus: 35,
    cameras: {
      quarto: {
        // Vitrine vista do Quarto (~32% da altura de aproximação em v0; ajustar na Fase 3)
        desktop: { alturaHPx: 240, larguraPx: 264, alturaPx: 240 },
        celular: { alturaHPx: 120, larguraPx: 132, alturaPx: 120 },
      },
      aproximacao: {
        // Meta da seção 6: H ≈ 750 px desktop (1080p) e ≈ 310 px celular (390px)
        desktop: { alturaHPx: 750, larguraPx: 825, alturaPx: 750 },
        celular: { alturaHPx: 310, larguraPx: 341, alturaPx: 310 },
      },
    },
    angulos: [
      { nome: 'frente', azimuteGraus: 0, elevacaoGraus: 18 },
      { nome: 'tres-quartos', azimuteGraus: 45, elevacaoGraus: 22 },
      { nome: 'lateral', azimuteGraus: 90, elevacaoGraus: 18 },
    ],
    detalheIdentidadeMinFracaoH: 0.02, // 2% H (15 px desktop, 6 px celular)
    detalheTexturaMinFracaoH: 0.008, // 0,8% H (6 px desktop, 2,5 px celular)
    detalheMinimoAbsolutoFracaoH: 0.005, // 0,5% H (3,75 px desktop, 1,55 px celular)
    normalFrontalMinDot: 0.25, // ignora facetas vistas de perfil (foreshortening)
    preenchimentoMin: 0.005,
    preenchimentoMax: 0.92,
  },

  material: {
    excecoesPermitidas: ['texto-vetorial', 'tela-pixel'],
    toleranciaGradienteVerticeDeltaE: 0.005,
  },
};
