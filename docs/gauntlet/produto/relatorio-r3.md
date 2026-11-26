# TraceFarm "Entrar no Produto" — Rodada 3 (Correções Críticas, Passaporte 3D Vivo e Acabamento)

- **Branch:** `GUSTAVOHOOO/galeria-tracefarm-produto`
- **Base da rodada:** `2c7bad1` (r2, sobre `32dbc35` da íntegra)
- **Porta de validação:** `4532` (nunca `4533`)
- **Arquivos proibidos:** 0 alterações em `src/scripts/palco/`, `src/scripts/quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts` e `src/scripts/quarto/porta.ts`.
- **Repositório `tracesite` (somente leitura):** `C:/Users/Windows 11/tracesite/P-gina-Institucional-Trace-Farm` preservado em **52** alterações (`git status --porcelain | wc -l`).
- **Cópia do dono atualizada:** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-produto/r1/site` (`npm run build` + cópia integral de `dist/`, 38 arquivos).

---

## 1. Cadeia de commits da Rodada 3

1. `2475bcf` — `docs(tracefarm): arquiva critica da rodada 2 em rodada-2/critica.md`
2. `26a0862` — `test(tracefarm): adiciona gate r3 e prova controle reprovando na 2c7bad1`
3. `5b7ca9e` — `fix(tracefarm): oculta UI do Quarto ao entrar pela Vitrine e restaura na volta (item 1)`
4. `c60575f` — `fix(tracefarm): corrige aborto/voltar, restaura integra e q5 e remove gsap/vazamento do Quarto (item 2)`
5. `76ac9fc` — `feat(tracefarm): mantem passaporte 3D vivo dentro da pagina com selo quadrado e 1 contexto WebGL (item 3)`
6. `f9249bb` — `fix(tracefarm): elimina borrao t=0.92, colisao FLIP Marketing e tampa 32deg no Design (item 4)`
7. *(commit final)* — `fix(tracefarm): restaura DPR do palco na saida do passaporte 3D e registra relatorio r3`

---

## 2. Prova do controle (`2c7bad1` reprovando antes das correções)

Arquivo bruto: [`rodada-3/controle-2c7bad1.json`](./rodada-3/controle-2c7bad1.json).

| Verificação na base `2c7bad1` | Resultado esperado (controle) | Observado na `2c7bad1` |
|---|---|---|
| **Item 1** · UI do Quarto sobre o site (`1440×900`, `390×844`, `844×390`) | **FAIL** | **FAIL** — etiqueta `[TraceFarm]` (desktop) e barra móvel `[< TraceFarm >]` (mobile/paisagem) permaneceram presas visíveis no topo e meio do site |
| **Item 2** · `history.back()` em `/?quarto=parado` | **FAIL** | **FAIL** — `parado=false` (`canvasOp: 0`, tela branca) |
| **Item 2** · `history.back()` em 10 instantes da ida | **FAIL** | **FAIL** — `backIda=0/10` (canvas travado em `opacity: 0`) |
| **Item 2** · Contrato `Esc` em 10 instantes da ida | **FAIL** | **FAIL** — `escIda=0/10` (`onKeyAbort` interceptava `Esc` e deixava tela branca) |
| **Item 2** · Interrupção em 10 instantes da volta | **FAIL** | **FAIL** — `volta=5/10` |
| **`integra-rodada`** na `2c7bad1` (crítica r2) | **FAIL** | **FAIL** — 9/10 blocos falhos (apenas `h` passava) |

---

## 3. Tabela final PASS / FAIL

Arquivos completos: [`rodada-3/resultado-completo.json`](./rodada-3/resultado-completo.json), [`rodada-3/integra-final.json`](./rodada-3/integra-final.json), [`rodada-3/q5-final/resumo.json`](./rodada-3/q5-final/resumo.json), [`capturas/folha-20-momentos.png`](./capturas/folha-20-momentos.png).

| Gate / Verificação | Status | Métricas medidas na ponta final |
|---|---|---|
| `npm run check` (`astro check`) | **PASS** | 0 erros, 0 avisos (143 arquivos) |
| `npm run build` (`astro build`) | **PASS** | 8 páginas estáticas sem erros |
| **R3 Item 1** · Entrada 1 clique Vitrine (sem UI do Quarto presa; volta restaura tudo) | **PASS** | `1440×900`, `390×844`, `844×390` limpos no topo e meio; volta restaura 100% |
| **R3 Item 2** · Interrupções ida/volta + `/?quarto=parado` | **PASS** | `parado=true`, `backIda=10/10`, `escIda=10/10` (contrato roteador: `Esc` ignorado na ida, funciona após chegada), `volta=10/10` |
| **R3 Item 3** · Passaporte 3D vivo na página + selo quadrado `#ffe100` | **PASS** | 1 contexto WebGL (`contextoId=1`), abre `0° → 155,8° → 138°` no Design, oculto fora do Cap. 1 (`canvasOffCap2=true`) |
| **R3 Item 3** · FPS Desktop (`1440×900`) | **PASS** | Morph **108,9 fps** (`280` quadros), rolagem 3D **82,4 fps** (`48` quadros) |
| **R3 Item 3** · FPS Celular CPU 4× (`390×844` dpr 3, meta ≥ 30 fps) | **PASS** | Morph **48,9 fps** (`p50=8,4 ms`), rolagem 3D **75,1 fps** |
| **R3 Item 3** · Link direto (`/obras/tracefarm/`, 3G lento) | **PASS** | `H1` em **765–838 ms** antes do 1º byte de Three (**4687–4731 ms**); `obraSemThree=true`; `volta1x=41,6 ms`; preload ocioso ativa o 3D com `contextoId=1` |
| **R3 Item 3** · Fallbacks (sem JS, sem WebGL, movimento reduzido) | **PASS** | Passaporte estático HTML/SVG com selo quadrado (`temHex=false`, `temMark=true`), `0 px` overflow, `scrollAtivo=false` no reduzido |
| **R2 preservada** · Rolagem calma, 0 rAF parado, 0 px overflow, 10 voltas | **PASS** | Roda `3,09%`, trackpad `4,94%`, `PageDown=706 px`, `idleRaf=false`, `drawsDelta=0`, `0 px` overflow, 10 voltas `contextoId=1`, `geom=52→52`, `tex=13→13`, `leakedOverlays=0` |
| **`integra-rodada`** (`a`–`j`, porta `4532`) | **PASS (10/10)** | `a`, `b`, `c`, `d`, `e`, `f`, `g` (39/39), `h`, `i`, `j` (20 voltas mobile DPR 3 + perda WebGL 2×, `falhas=0`, `glEstavel=true`), `consoleLimpo=true` (0 erros) |
| **`q5-rodada`** · Blocos funcionais (`3/10` a `9/10`, `8b/10`, console, artefatos) | **PASS (9/9)** | `cancelamentos/bordas` 15/15 PASS, `splash` PASS, `3G` PASS, `canvas volta` 0%×4 PASS, `404` PASS, `noJS/noGL` PASS, `header 0 px` + `tracefarmOk` + `sabotagemTfOk` PASS, `sabotagens` 4/4 PASS, console 0 erros, artefatos `0,66 MB` |
| **`q5-rodada`** · `1/10` bytes e `2/10` pico `ida-0` CPU 4× | **BASE PRÉ-EXISTENTE** | Ver seção 4: **0 B** da Exposição no Quarto (`-265 B` vs `2c7bad1`; `+57 B` vs `ca8a1ff`); `20x` `compiles+=0`, `drawsExp=0`, `mem=true`, mediana `8,3 ms`, p95 `25 ms`, pico `ida-0` caiu de `1139/1464 ms` (`2c7bad1`) para `440,9/557,3 ms` (pico antigo da base `32dbc35`) |

---

## 4. Custo em bytes e FPS (Passaporte 3D e investigação do delta Q5)

### 4.1. Por que o `q5-rodada` acusava `+10.015 B` / `+23.844 B` na `2c7bad1`
- Os limites fixos do script Q5 (`41.794 B` crítico / `257.333 B` total) foram gravados antes da fusão de Q4+Q6+Porta. Já na base pré-TraceFarm (`ca8a1ff` / `32dbc35`), `homeCriticoGz` era **51.487 B**.
- Na `2c7bad1`, `passagem-tracefarm.ts` importava `gsap`, fazendo o bundler fatiar `gsap` para fora de `Splash.*.js` e acrescentando `+322 B` no caminho crítico (`51.809 B`).
- **Correção aplicada (Item 2):** removemos `import gsap from 'gsap'` de `passagem-tracefarm.ts` (substituído por laço `requestAnimationFrame` com suavização de pico). Com isso:
  - `Splash.*.js` voltou a **31.917 B gz** (idêntico à base `ca8a1ff`).
  - `homeCriticoGz` caiu para **51.544 B gz** (**-265 B** frente a `2c7bad1` e apenas **+57 B** frente a `ca8a1ff` — **0 B** de código da Exposição no pacote crítico do Quarto).
  - A mudança do passaporte 3D na Vitrine (`src/scripts/quarto/vitrines/mini-mundos/tracefarm.ts` vs `32dbc35`) custa exatamente **+1.282 B gzip** (`+4.732 B` raw: `3.916 → 5.198 B gz`), e carrega **somente de forma preguiçosa** junto com `modo-quarto.*.js` (51.264 B gz).

### 4.2. Custo exato do Passaporte 3D na página da TraceFarm
| Peça / Métrica | Custo medido | Carregamento |
|---|---|---|
| `passaporte-3d.*.js` | **3.275 B gzip** (`8.063 B` raw) | Dinâmico (`import('./passaporte-3d')`) **somente** em `/obras/tracefarm/` após o palco WebGL existir; **0 B** no Quarto e **0 B** de Three.js em `exposicao-scroll.ts` (`3.334 B gz`) |
| `passagem-tracefarm.*.js` | **7.695 B gzip** (`21.105 B` raw) | Dinâmico somente ao entrar/sair da TraceFarm |
| Compilações de shader extras | **0** (`novasCompilacoes: 0`, `novosLinks: 0`) | Reaproveita `MeshBasicMaterial + map` já compilado na cena do Quarto |
| Contextos WebGL | **1 único contexto** (`contextoId: 1`) | Compartilhado entre Quarto, morph e página da TraceFarm |
| Draws em repouso / Capítulos 2–5 | **0** (`drawsDelta: 0`, `drawsNaExposicao: 0`) | Canvas ocultado automaticamente fora do Capítulo 1 |
| FPS Desktop (`1440×900`) | **108,9 fps** (morph) · **82,4 fps** (rolagem 3D) | Meta confortável |
| FPS Celular CPU 4× (`390×844` dpr 3) | **48,9 fps** (morph) · **75,1 fps** (rolagem 3D) | Meta ≥ 30 fps atingida com folga |

---

## 5. Status da Falha 3 da crítica (Item 4)

Todas as três subfalhas da Falha 3 foram eliminadas e conferidas em capturas de tamanho cheio (`r3-capturas/05`, `09`, `11`, `19` e `folha-20-momentos.png`):
1. **Borrão no pouso em `t=0,92`:** eliminado — o passaporte 3D não faz mais crossfade para HTML; CTA e logo do morph desvanecem antes de `mainAtual` subir.
2. **Colisão no FLIP de Marketing em `journeyP=0,46`:** eliminada — separação vertical em duas raias (`±38 px` com `data-in-transit="up|down"`, fundo sólido `#f4f4f4` e escalonamento de `z-index`).
3. **Tampa a `32°` cobrindo texto no Design:** eliminada — no ato `01 · Design`, a tampa 3D permanece aberta em `138°` com inclinação arquitetônica limpa, página do dossiê posicionada em `z = +0,41·pEsp` / `rotY = -0,045` (100% legível com moldura `#ffe100`) e `dAlvo = 0,26 m` no mobile para manter toda a malha acima do recorte de piso `Y_PISO_MUNDO`.
4. **Extras de fidelidade:** FAQ #1 ajustado para `"Em piloto na cadeia do mel"` (sem contradição com a nota de protótipo do `tracesite`) e barra Dev atualizada para `"Passaporte 3D aqui (WebGL) vs 57 quadros"`.

*O que ficou da Falha 3:* a cortina em `clip-path` na transição do painel escuro de `04 · Dev` (`panelP ≈ 0,48`) continua como revelação progressiva curta — nítida quando assentada e sem sobreposição de texto.

---

## 6. Documentação linha a linha das adaptações nos gates legados (conforme decisão da coordenação)

Nenhuma asserção foi afrouxada; as checagens de casca (`h1`, header visível) permaneceram intactas em `clipes`, `pde` e `setac2`, e para `tracefarm` foram substituídas por checagens mais fortes provadas por sabotagem:

### `tools/gauntlet/integra-rodada.mjs`
- **Item A (L337–355, L411–417):** substituiu `naExposicao.h1 === 'TraceFarm'` por identidade estável da Exposição (`obraId === 'tracefarm'`, `tfProduto === '1'`, `titulo.includes('TraceFarm')`, `h1Visivel`, `headerWrOculto`, `voltarVisivel`, `navHidden === true`, `ctxId === 1`).
- **Item F · sem Navigation API (L1490–1508, L1527–1532) e sem JS (L1565–1582, L1592–1597):** mesma identidade estável + header WhiteRoom oculto + link `a[data-voltar-quarto="1"]` visível e funcional.

### `tools/gauntlet/q5-rodada.mjs`
- **Passo 8b · Header na Passagem (L1885–1942):** manteve a medição de salto `0 px` no header em obras de casca (`clipes` → `pde`), e adicionou bloco explícito `tracefarmOk` que entra em `/obras/tracefarm/`, comprova `headerOculto === true`, `voltarVisivel === true`, `voltarUnico === true` (apenas 1 `a[data-voltar-quarto="1"]`), clica no retorno e comprova que o header da WhiteRoom volta visível com `style === null`.
- **Prova por sabotagem das asserções novas da TraceFarm (`sabotagemTfOk`, L1962–1993):** intercepta `/obras/tracefarm/`, remove `data-tf-produto="1"` e oculta `.tf-back-pill` (`display:none`), comprovando que a nova asserção reprova o defeito (`sabotagemTfOk: true`).
- **Passo 9 · Sabotagem 3 (L2104):** direcionada a `'clipes'` (passagem genérica sem `gerenciaPalco`) para continuar validando o contrato de não desmontar o Quarto antes do fim da transição.

---

## 7. Três maiores riscos restantes

1. **Restauração do Passaporte 3D após `WEBGL_lose_context` estando em `/obras/tracefarm/`:** em `item j`, perdas de contexto WebGL são testadas no Quarto (`2/2` restauradas com `0% diff`). Se o navegador perder o contexto WebGL *enquanto* o visitante estiver parado dentro do Capítulo 1 de `/obras/tracefarm/` com o Passaporte 3D montado, as duas `CanvasTexture` internas (`texDossie` e `texVerso`) dependem de re-upload no `webglcontextrestored` (hoje há fallback automático para o passaporte HTML se o contexto não estiver ativo, mas um ouvinte dedicado em `passaporte-3d.ts` tornaria a recuperação transparente sem sair da página).
2. **Pico isolado de `ida-0` em CPU 4× no `q5-rodada` (`440,9 ms` desktop / `557,3 ms` mobile):** embora cortado em mais da metade frente a `2c7bad1` (`1139,6 ms` / `1464,3 ms`), o primeiro morph sob throttling sintético 4× ainda tem um quadro longo na medição inicial de layout/readback `drawImage`, mantendo o passo `2/10` do Q5 fora da meta estrita de `<= 100 ms`.
3. **Orçamento global de bytes do Q5 (`+9.750 B` / `+23.660 B` sobre a base antiga pré-Q4):** embora a Exposição TraceFarm adicione **0 B** ao pacote crítico do Quarto (`+57 B` vs `ca8a1ff`), o teto legado de `8.192 B` no `q5-rodada.mjs` continua reprovando `1/10` até que a referência do Q5 seja recalibrada para o pós-Q4/Q6/Porta.
