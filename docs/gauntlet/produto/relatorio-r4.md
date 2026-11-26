# TraceFarm "Entrar no Produto" — Rodada 4 (Acabamento Final)

- **Branch:** `GUSTAVOHOOO/galeria-tracefarm-produto`
- **Base da rodada:** `6df5374` (r3 aprovada em 8,6/10)
- **Porta de validação:** `4532` (nunca `4533`)
- **Arquivos proibidos:** 0 alterações em `src/scripts/palco/`, `src/scripts/quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts` e `src/scripts/quarto/porta.ts`.
- **Repositório `tracesite` (somente leitura):** `C:/Users/Windows 11/tracesite/P-gina-Institucional-Trace-Farm` preservado em **52** alterações.
- **Cópia do dono atualizada:** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-produto/r1/site` (`npm run build` + cópia integral de `dist/`, 38 arquivos).

---

## 1. Cadeia de commits da Rodada 4

1. `e2c5fa7` — `docs(tracefarm): arquiva critica da rodada 3 em rodada-3/critica.md`
2. `f830043` — `test(tracefarm): adiciona gate r4 e prova controle reprovando na 6df5374`
3. `b308844` — `fix(tracefarm): exibe reserva HTML na perda WebGL do Cap. 1 e restaura 3D sem warnings (item 1)`
4. `3835ec5` — `fix(tracefarm): garante passaporte inteiro e visivel em celular paisagem 844x390, 740x360 e 568x320 (item 2)`
5. `ffe5d96` — `fix(tracefarm): elimina sobreposicao FLIP no Marketing e corte de cortina no H2 do Dev (item 3)`
6. *(commit final)* — `docs(tracefarm): registra provas e relatorio da rodada 4`

---

## 2. Prova do controle (`6df5374` reprovando antes das correções)

Arquivo bruto: [`rodada-4/controle-6df5374.json`](./rodada-4/controle-6df5374.json).

| Verificação na base `6df5374` | Resultado esperado (controle) | Observado na `6df5374` |
|---|---|---|
| **Item 1** · Perda WebGL no Cap. 1 (`loseContext()` / `restoreContext()`) | **FAIL** | **FAIL** — `data-tf-passport3d="1"` permaneceu ativo, `.tf-passport-book` ficou em `opacity: 0` (buraco branco) e a restauração + retorno gerou **24** warnings `INVALID_OPERATION` (12 por ciclo) |
| **Item 2** · Celular paisagem (`844×390` dpr 3, `740×360`, `568×320`) | **FAIL** | **FAIL** — na entrada e em `heroP=0,50`, `#tf-hero-passport` caiu abaixo da tela (`top=475/443/432 px`, `canvasOp=0`); no Design (`0,74`/`0,86`), `bordaInfCortada=true`; `noJsLand` `dentro=false` nas 3 telas |
| **Item 3** · Marketing FLIP (`journeyP=0,453`) e cortina Dev (`panelP=0,40..0,56`) | **FAIL** | **FAIL** — sobreposição entre cards até `37.985 px²` (`1440×900`), `23.386 px²` (`390×844`) e `36.654 px²` (`844×390`); `h2Cortado=true` (`clip-path: inset(...)`) e `fantasmaDev=true` |

---

## 3. Correções aplicadas (1 commit por achado)

1. **Item 1 ([passaporte-3d.ts](../../../src/scripts/tracefarm-produto/passaporte-3d.ts), `b308844`):**
   - Passou a ouvir `webglcontextlost` e `webglcontextrestored` em `[data-palco]` (e consultar `palco.estaContextoPerdido()`).
   - Na perda do contexto, remove imediatamente `data-tf-passport3d`, oculta o canvas e desanexa `meshDossie`/`meshVerso` **sem** chamar `.dispose()` nos recursos da geração perdida (eliminando os 12 `INVALID_OPERATION: delete / deleteVertexArray` dos ouvintes antigos do Three.js), expondo na hora o passaporte HTML de reserva com o mesmo estado de rolagem.
   - Na restauração, recria instâncias limpas das páginas internas, restabelece `data-tf-passport3d="1"` e redesenha a pose atual com **0 warnings** e **0 erros**.
2. **Item 2 ([tracefarm-produto.source.css](../../../src/scripts/tracefarm-produto/tracefarm-produto.source.css), [tracefarm-produto.css](../../../public/assets/tracefarm/tracefarm-produto.css), [passaporte-3d.ts](../../../src/scripts/tracefarm-produto/passaporte-3d.ts), `3835ec5`):**
   - Adicionou layout compacto em `@media (orientation: landscape) and (max-height: 34rem)` com cabeçalho reduzido (`--tf-header-h: 3.05rem`), grade Hero em 2 colunas (`1.15fr 0.85fr`), `.tf-hero-divider` posicionado como `absolute` a partir de `44rem` para não ocupar célula da grade, e altura do passaporte escalada por `100svh` (`clamp(7.5rem, calc(100svh - 9.6rem), 13.4rem)`).
   - Ajustou `scaleFactor` e `desiredShift` em `passaporte-3d.ts` para paisagem compacta (`w > h && h <= 544`) e compacidade dos demais capítulos em paisagem (`repeat(3, 1fr)` no Caminho e 2 colunas no Painel).
3. **Item 3 ([exposicao-scroll.ts](../../../src/scripts/tracefarm-produto/exposicao-scroll.ts), [tracefarm-produto.source.css](../../../src/scripts/tracefarm-produto/tracefarm-produto.source.css), [tracefarm-produto.css](../../../public/assets/tracefarm/tracefarm-produto.css), `ffe5d96`):**
   - **Marketing FLIP:** substituiu a interpolação contínua com cruzamento de caixas por troca em duas batidas limpas (`0..0,45` recolhe suavemente nos slots originais com deslocamento uniforme sem invadir vizinhos; `0,45..0,55` troca os slots FLIP invisível; `0,55..1,0` assenta nos slots destino), garantindo **0 px²** de sobreposição em todos os instantes e nos 3 viewports.
   - **Painel Dev:** removeu `clip-path: inset(...)` das 4 camadas e separou `--dev-site-o` (`1 → 0` em `devP 0..0,44`) de `--dev-layer-o` (`0 → 1` em `devP 0,56..1,0`), eliminando tanto o corte horizontal no H2 quanto sobreposição fantasma.

---

## 4. Tabela final PASS / FAIL

Arquivos completos: [`rodada-4/resultado-completo.json`](./rodada-4/resultado-completo.json), [`rodada-4/integra-final.json`](./rodada-4/integra-final.json), [`rodada-4/q5-final/resumo.json`](./rodada-4/q5-final/resumo.json), [`capturas/folha-20-momentos.png`](./capturas/folha-20-momentos.png).

| Gate / Verificação | Status | Métricas medidas na ponta final |
|---|---|---|
| `npm run check` (`astro check`) | **PASS** | 0 erros, 0 avisos (144 arquivos) |
| `npm run build` (`astro build`) | **PASS** | 8 páginas estáticas em `2,56 s` |
| **R4 Item 1** · Perda WebGL no Cap. 1 + reserva HTML imediata + restauração sem warnings + sabotagem | **PASS** | Durante perda: `pp3d=null`, `ppHtmlOp=1`, `canvasOp=0`; após restaurar: `pp3d='1'`, `canvasOp=1`, `pixelsPassaporte=68.362`; `avisosWebgl=0` (2 ciclos); sabotagem reprova (`12` warnings, `pp3d='1'`) |
| **R4 Item 2** · Paisagem `844×390` dpr 3, `740×360`, `568×320` + fallback sem JS + sabotagem | **PASS** | Todas as 3 telas e todos os 5 momentos (`entrada`, `0,32`, `0,50`, `0,74`, `0,86`): `slotDentro=true`, `bordaInfCortada=false`, `bordaDirCortada=false`, `overflow=0`; `noJsLand` 3/3 `ok=true`; sabotagem reprova |
| **R4 Item 3** · Marketing FLIP `0 px²` colisão & Dev H2 sem corte + sabotagens | **PASS** | `1440×900`, `390×844`, `844×390`: `maxOverlapPx2=0` (incl. `journeyP=0,453` e `0,675`), `ordemEgoCorreta=true`, `ordemClienteCorreta=true`, `h2Cortado=false`, `fantasmaDev=false`; sabotagens reprovam (`21.483 px²` e `clip-path`) |
| **Regressões R3+R2** · FPS, rolagem por ato, 0 rAF parado, 0 px overflow, 10 voltas, 3G, fallbacks | **PASS** | Desktop Morph **107,8 fps**, Rolagem 3D **120,2 fps**; Mobile CPU 4× Morph **60,5 fps** (`p50=8,4 ms`), Rolagem 3D **75,3 fps**; roda `3,09%`, trackpad `4,94%`, `PageDown=768 px`, arrasto mobile `120 px = 4,44%`; `idleDesk.rafPending=false`, `drawsDelta=0`, `idleMob=false`; `overflow=0`; 10 voltas `contextoId=1`, `geom=52→52`, `tex=13→13`, `leakedOverlays=0`; 3G `H1=775 ms` < Three `4.723 ms`; `noJS` e `reducedMotion` PASS |
| **`integra-rodada`** (`a`–`j`, porta `4532`) | **PASS (10/10)** | `a`–`j` todos PASS (`20` voltas mobile DPR 3 + `2` perdas WebGL em `j`), `consoleLimpo=true` (0 erros) |
| **`q5-rodada`** (porta `4532` · blocos funcionais `3/10`–`9/10`, `8b/10`, console, artefatos) | **PASS (9/9)** | `cancelamentos/bordas` 15/15, `splash`, `3G` (`h1=781 ms`, `volta1x=24,9 ms`), `canvas volta` 0%×4, `404`, `noJS/noGL`, `header 0 px` + `tracefarmOk` + `sabotagemTfOk`, `sabotagens` 4/4, console 0 erros, artefatos `0,66 MB`; base pré-existente em `1/10` (`homeCriticoGz=51.538 B`, 0 B da Exposição) e `2/10` (`ida-0` 4× `465,9/499,1 ms`, `compiles+=0`, `drawsExp=0`, `mediana=8,3 ms`) |

---

## 5. Riscos e observações residuais

1. **Orçamento legado Q5 (`1/10` e `2/10`)**: mantido inalterado conforme escopo; a Exposição TraceFarm segue com **0 B** no pacote crítico do Quarto (`homeCriticoGz=51.538 B` vs `51.544 B` na r3) e `0` compilações / `0` draws fora do Cap. 1.
2. **Em `568×320` no modo Design (`heroP=0,74`)**: o passaporte 3D e os 5 tokens cabem inteiros e nítidos, mas na coluna esquerda estreita a etiqueta `.tf-spec-tag` quebra linha acima da régua tipográfica `.tf-ruler-cap` (sem afetar leitura nem o passaporte).
3. **`visibilitychange` real em headless**: limitação conhecida do Chromium headless já registrada em `q5-final/notas.md` (ciclo CDP `frozen→active` validado com `0%` diff).
