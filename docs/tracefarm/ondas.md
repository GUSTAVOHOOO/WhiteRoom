# Fase 4 (TraceFarm) — Ondas, provas, tetos e riscos

## Pré-condição e o que roda em paralelo
- **Pré-condição para fechar/mergear:** respostas de `docs/tracefarm/perguntas.md`; **Fase 3** na `main` (`Q23r2`, `Q24`, `Q4`, `Q5`, `Qualidade`, `Q6`, `Q7`, `Q8`, em `docs/gauntlet/fase3-ordem.md`); e **A5** (`tools/low-poly/`, `docs/guia-low-poly.md` v1).
- **Paralelo na Onda 1:** **T4.1** (vizinhança + Mini-mundo no Quarto), **T4.2** (Exposição 6 capítulos HTML/CSS) e **T4.3** (Demo Canvas 2D `TF-0426`) rodam ao mesmo tempo em worktrees separadas, sem disputar arquivos.
- **Onda 2 (após T4.1 + Q5/Q6 na `main`):** **T4.4** (Passagem da TraceFarm).
- **Onda 3 (após T4.1–T4.4):** **T4.5** (integração final + gate em celular real + aprovação visual do dono).

## Tarefas, dependências, arquivos e provas
| # | Tarefa | Depende de | Arquivos | Prova (gate) |
|---|---|---|---|---|
| **T4.1** | Acabamento da vizinhança A3 + portar Mini-mundo TraceFarm para o Quarto | Pergunta 8 + `galeria-a4-juntas` R2 + A5 + Q3 | Portar `src/scripts/prototipo-a3/pecas/{arvore,colmeia,pedra,abrigo,passaporte}.ts` e refazer A3 (`vegetacao,trilha,terreno,agua.ts`) em `src/scripts/quarto/vitrines/mini-mundos/tracefarm/` (ou `tracefarm.ts`), ligar `mini-mundos/index.ts`, expor `dobradica-capa` | `tools/low-poly/gate.mjs` (`0 FAIL` pós-A5), 0 interpenetração nova nem raiz×arbusto, `≤ 20k` tris e `≤ 25` calls no Quarto (`q3-rodada`), LOD do Passaporte 78/90 px sem estalo, aprovação visual do dono |
| **T4.2** | Exposição TraceFarm (6 capítulos em PT, Bitter/Archivo OFL) | Perguntas 1, 2, 4, 6, 7 + Q5 (`[slug].astro`, `obras.ts`) | `src/components/exposicoes/TraceFarmExposicao.astro` (novo), `src/pages/obras/[slug].astro`, `src/data/obras.ts`, fontes OFL só na rota | `check`/`build` limpos, 6 capítulos na ordem fechada, 100% legível **sem JS/WebGL**, foco no `h1`, `0` bytes de Three no link direto (`q5-rodada`), link externo + `/contato/` + próxima Obra |
| **T4.3** | Demonstração "Do pote ao apiário" (Canvas 2D, lote `TF-0426`) | Perguntas 4, 5 + Q5 | `src/components/TraceFarmDemo.astro` (novo), `src/scripts/exposicoes/tracefarm-demo.ts` (novo) | Playwright desktop + `390×844`: 4 etapas (teclado/clique/toque), selo *"Lote fictício de demonstração"* visível, *"Interagir"*/*"Sair"* no celular sem travar scroll, `0` erros console |
| **T4.4** | Passagem TraceFarm (Passaporte abre + verde avança como terra) | Pergunta 3 + T4.1 + Q5 (`passagem.ts`) + Q6 (Menu) | `src/scripts/rotas/passagem-tracefarm.ts` (novo), `src/scripts/rotas/passagem.ts`, acréscimo mínimo em `quarto/{quarto,materiais}.ts` e `vitrines/vitrine.ts` (sem mudar `t = 0`) | `q5-rodada` estendido: `contextoId = 1` em 20 idas/voltas, `0` perdas/compilações pós-1ª, `0` draws/s lendo Exposição, cancelamento ida/volta sem tela morta, `~1 s` no Menu, reduzido em esmaecimento, folha de quadros desktop e `390×844` |
| **T4.5** | Integração TraceFarm + medição em celular real | T4.1–T4.4 + `Qualidade` | `mini-mundos/index.ts`, `[slug].astro`, `passagem.ts`, `tools/gauntlet/f4-tracefarm-rodada.mjs`, `docs/gauntlet/f4/` | Túnel único (link limpo) no **Redmi Note 9S** (`≥ 30 fps`) e **iPhone 13** (`60 fps`), `≤ 1,5 MB` até Quarto utilizável, 0 tela branca no voltar, aprovação visual do dono antes de `--no-ff` na `main` |

## Tetos obrigatórios
- **Mini-mundo TraceFarm:** `≤ 20.000` triângulos e `≤ 25` chamadas de desenho (base atual em `a4-juntas` R2: `11.028` tris / `20` calls em aproximação; `6.960` / `20` no Quarto).
- **Desempenho e peso:** `≥ 30 fps` no **Redmi Note 9S** e `60 fps` no **iPhone 13**/notebook; `≤ 1,5 MB` até Quarto utilizável; `0` desenhos/s em repouso e lendo a Exposição; `0` bytes de Three no link direto para `/obras/tracefarm/`.

## Riscos e atenção
- **Vizinhança da Vitrine ainda é do protótipo A3:** em `a4/juntas` R2, **arbustos/mata** (domos arredondados + contato residual `0,0196 H` com raiz do ipê), **marcos de lote** (`0,16–0,30% H`, abaixo do chanfro `0,50–0,80% H`), **muros de arrimo** e **escadas** lisos sem chanfro destoam e precisam do acabamento das cinco peças; T4.1 precisa fundir malhas/materiais para não estourar os `20k` tris / `25` calls.
- **Orçamento de pixel/sombra no Redmi Note 9S:** em P4 (`celulares/resultados.md`), a sala vazia já custa ~28 ms e `dpr` alto derruba fps; planos da Passagem em T4.4 precisam pré-aquecer shader no boot do Quarto (`aquecerShaders`), sem criar material novo nem aumentar chamadas na troca.
- **Dependência da A5:** sem atualizar `tools/low-poly/` para os 4 FAILs honestos da A4 (`arvore`, `paleta.luz`, `#F2EEE4`, `objeto-simbolo`), `gate.mjs` segue reprovando em T4.1.
- **Disputa de arquivos e escopo privado:** só abrir T4.4 após `Q4`/`Q5`/`Qualidade`/`Q6` na `main`; revisar `git diff` contra qualquer menção privada ou fonte sem licença OFL.
