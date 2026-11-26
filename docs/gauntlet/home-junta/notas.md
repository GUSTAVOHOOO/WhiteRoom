# Integração da Home — Q23 (Header Transparente + Vitrines) + Q24 (Passagem)

- **Branch:** `GUSTAVOHOOO/galeria-home-junta` (nascida de `GUSTAVOHOOO/galeria-q23-home` em `d63c4c8`)
- **Merges realizados (`--no-ff`):**
  1. `084e42c`: `git merge --no-ff main` (`a18116a`) — limpo, `0` conflitos.
  2. `2424e95`: `git merge --no-ff GUSTAVOHOOO/galeria-q24-passagem` (`7396f8d`) — `1` conflito em `src/scripts/quarto/vitrines/index.ts`, auto-merge limpo em `src/scripts/quarto/quarto.ts` e `src/scripts/quarto/vitrines/vitrine.ts`.
- **Verificação de arquivos protegidos na Q24:** confirmado via `git diff --name-only 49927cd..7396f8d` que a Q24 **não tocou** em `src/styles/global.css`, `src/components/Header.astro`, `src/scripts/quarto/logo-header.ts` nem `src/scripts/splash/controlador.ts`.
- **Regra de escopo:** zero consertos de produto e zero alterações em limiares de gates. Defeitos encontrados foram registrados com evidência abaixo.
- **Porta isolada usada nos testes:** `4430`.

---

## 1. Conflito de merge e resolução

### `src/scripts/quarto/vitrines/index.ts` (único conflito)
- **Lado Q23 (`d63c4c8`):** refatorou `aplicarLayoutEPosicoes` para iterar sobre `cachePosicoes` (`c = cachePosicoes[i]`), calcular `pSubida` e `visivelNaEntrada = pSubida > 0.002` antes de `calcularPosicaoEntradaSemColisao`, pulando Vitrines ocultas com `continue` e mantendo rastreamento por obra em `estadoAnteriorSombra`.
- **Lado Q24 (`7396f8d`, commit `80ad221` — correção `#9`):** passou a exigir também que o topo do corpo já esteja acima do piso (`elevacaoBaseM + inst.alturaCorpoSemPassaporteM > 0.004`) para marcar `visivelNaEntrada = true`, evitando tampa/barras de vidro rente ao chão antes de a Vitrine subir (além de propagar `dpr` para `uInflacaoM` das barras).
- **Resolução aplicada (mantendo ambos os comportamentos):** calculado `const elevacaoBaseM = -(1 - pSubida) * (inst.alturaCorpoSemPassaporteM + 0.02);` imediatamente antes de `visivelNaEntrada` dentro do loop de `cachePosicoes`, combinando `const visivelNaEntrada = pSubida > 0.002 && elevacaoBaseM + inst.alturaCorpoSemPassaporteM > 0.004;`, preservando tanto o early-skip + `cachePosicoes` + `estadoAnteriorSombra` da Q23 quanto a ocultação abaixo do piso (`#9`) e a compensação de `dpr` (`#16`) da Q24.

---

## 2. Defeito de produto encontrado (registrado sem conserto)

### Avisos WebGL/ANGLE `warning X4000` em `wrEstaADireitaDoRNaTela`
- **Evidência (reproduzida em Q1, Q2, Q3, Q23 e T6 no Chrome/ANGLE D3D11):**
  ```text
  THREE.WebGLProgram: Program Info Log: (449,1): warning X4000: use of potentially uninitialized variable (f_wrEstaADireitaDoRNaTela)
  THREE.WebGLProgram: Program Info Log: (127,1): warning X4000: use of potentially uninitialized variable (f_wrEstaADireitaDoRNaTela)
  ```
- **Origem:** `src/scripts/quarto/materiais.ts` (linhas 187–199), introduzido pela Q24 no commit `c16a86f` (`fix(q24): torna mascara do R dinamica na tela via intersecao de raio sem estouro em 0,84s`). A função GLSL `wrEstaADireitaDoRNaTela` usa múltiplos `return` antecipados dentro de `if`, o que na tradução GLSL→HLSL do ANGLE gera o aviso `X4000`.
- **Por que não pegou na Q24:** `tools/gauntlet/q24-rodada.mjs` não reprova em `avisosWebgl`, ao passo que `q1`, `q2`, `q3`, `q23` e `t6` exigem `0` avisos WebGL (`checkBuildConsole` / `console`).
- **Status:** já reprovava na ponta da Q24 (`7396f8d`), **não** reprovava na `827eb14`.
- **Correção sugerida para a próxima rodada de produto:** reescrever `wrEstaADireitaDoRNaTela` em `src/scripts/quarto/materiais.ts` com variável local inicializada (`bool resultado = false;`) e `return resultado;` único ao final da função.

---

## 3. Resultados dos gates (executados um de cada vez na porta `4430`)

| Gate / Etapa | Resultado | Itens reprovados | Já reprovava antes ou novo? | Observação / evidência |
|---|---|---|---|---|
| `npm run check` | **PASS** | — | — | `0` erros, `0` avisos, `6` hints (RAM livre prévia: `4,17 GB`) |
| `npm run build` | **PASS** | — | — | `2` páginas estáticas geradas em `2,02 s` (`dist/` pronto) |
| **Q1 (`&vazio`)** | **FAIL** (parcial — ver nota P1) | `checkBuildConsole` (2 avisos WebGL `X4000`), `splashIntacta` (`t=3,10 s` = `7,4104%`), `custoPorQuadro` (`mob 4× = 8,1 ms > 5,72 ms`), `quartoIgualP1` (refs `/tmp/wr-p1-ref-capturas` ausentes nesta sessão + divergência proposital Q24; `diffPoseFinalVsQ1R1 = 0,1353%`) | `checkBuildConsole`: já na ponta Q24 (`c16a86f`); `splashIntacta t=3,10 s`: já na `827eb14` e na Q24 (voo SVG removido na Q2 `1191ce5`); `custoPorQuadro` 4×: contenção de máquina compartilhada (marcar p/ remedir); `quartoIgualP1`: já na Q24 (proposital) | Passaram integralmente na porta `4430`: `gerar-logo-svg` (`9/9`), `semThreeNoHtml` (`true`), `splash` até `2,60 s` (`0,0000%`), `trocaProjecao` (`0,1091 px`, `t=0` `0%` nos 3 viewports), `luminancia60Hz` (`FE 2,53 / FD 3,61 / Piso 3,44 sRGB <= 6`), `contextoUnico` (`1` ctx, `reutilizouPecas=true`, Escape, reduzido, `bfcache 0%`, `WEBGL_lose_context 0%`), `quadroParadoEMemoria` (`0/0` parado, `0` sombra em 5×, `20` ciclos `14/3/11` estável), `sabotagens` (`4/4` reprovaram, `sol+2° = 1,969%`), `desk 1× = 1,0 ms` |
| **Q2 (`q2-rodada.mjs`)** | **FAIL** (`8/11` PASS) | `checkBuildConsole` (2 avisos WebGL `X4000`), `descidaIgualQ1` (`maxDiff = 2,6107% > 0,1%`), `semEngasgo4x` (`mob 4× = 158,1 ms`, 2 quadros `> 50 ms`; `desk 4× = 33,2 ms` PASS) | `checkBuildConsole` e `descidaIgualQ1`: já na ponta Q24 (não na `827eb14`); `semEngasgo4x`: contenção de máquina compartilhada (já ocorria na ponta da Q23 `d63c4c8`) | Passaram: `ate260IgualT6` (`0%`), `projecaoELuminancia` (`0,1091 px`; `2,52 / 3,62 / 3,41 sRGB`), `folhaDensa`, `headerFinalECls` (`fora 0%/0%`; no Quarto `transp 0/0 px`, `pos 0/0 px`, `contr 14,75/17,15:1`, `CLS 0/0`), `caminhosExcecaoEMedidor` (`14/14` + medidor), `contextoParadoMemoria`, `sabotagens` (`5/5`), `artefatosAte8Mb` (`2,01 MB`). Em `descidaIgualQ1`, `t=0` = `0%` e `t=1,50` = `0,0753% / 0,0842%` (`<= 0,1%`) |
| **Q3 (`q3-rodada.mjs`)** | **FAIL** (`10/12` PASS) | `checkBuildConsole` (2 avisos WebGL `X4000`), `telemetriaSobDemanda` (`modoQuarto.gz`: `43630 → 46580 B`, `+2950 B`, chunk telemetria separado `8670 B gz`) | Ambos já na ponta Q24 (não na `827eb14`) | Passaram: `visibilidadeChegada` (`TF 221,6 px`, `ocl 4,5%`, `pass 1,42 m`, `WR 63,8%`), `luminanciaVitrines` (`spread 7,8%`), `semManchasForaVitrines` (`0%`), `custoChamadasEMs` (`41 dc / 9478 tris / 0,34 ms`), `entradaT0ESemInterpenetracao` (`0%/0%`, `pen 0 m`), `zeroCompilacoes09a16` (`0/0/0`), `poseParadaEMemoria20x` (`42/7/17` estável), `sabotagensReprovaram` (`5/5`), `nomesEmHtml` (`4`), `artefatosAte8Mb` (`4,78 MB`) |
| **Q23 (`q23-rodada.mjs`)** | **FAIL** (`7/8` PASS) | `checkBuildConsole` (6 avisos WebGL `X4000`, `0` erros JS/page) | Já na ponta Q24 (não na `827eb14`) | Passaram TODOS os 7 gates de comportamento/visual/desempenho: `engasgoIntercalado4x` (**4/4 PASS**: `desk 1× 25 ms`, `desk 4× 41,6 ms`, `mob 1× 33,1 ms`, `mob 4× 50,0 ms`, `>50 = 0`), `zeroCompilacoesETexturas` (`0/0`, `83/83` pré-aquecidos, `t=0 0%/0%`), `contatoSemCaixaEscura` (`HEAD 2,14 sRGB`, `551cbad 45,14 sRGB`), `passaporteCalmo` (`0,3399 m`, `0,3834 s`, `1,666 m/s`, `Δ² 0,00127 m`, `fim 1,6167 s`), `excecoesParadoMemoriaA11yFuturas` (`14/14`, `0/0`, `10×` estável, lista única, `?futuras` sob demanda, `238717 → 262276 B gz`), `headerTransparente` (4 tamanhos `>= 7:1`: `14,88 / 15,16 / 17,15 / 8,78:1`, descida `>= 7:1`, extras paisagem, `0` clarões, `splash 2,60 s 0%`, HTML/outras `0%`, ponteiro/foco, sabotagens), `artefatosNoLimite` (`1,78 MB <= 3 MB`) |
| **Q24 (`q24-rodada.mjs`)** | **FAIL** (`poseFinalVsBaseline` apenas) | `poseFinalVsBaseline` (`foraMascaraDiffPx = 22.333 px` = `2,285%`) | **Novo da junção (divergência proposital Q23 vs baseline `49927cd`)** — na ponta Q24 sozinha passava (`0 px`) porque `49927cd` ainda tinha header branco opaco | Passaram TODOS os 6 critérios de passagem no HEAD (`emendaT0`, `criterio1RelogioHome`, `criterio2ContornoETopo`, `criterio3UmaSombraECunha`, `criterio4PisoContinuo`, `criterio5MascaraEVitrines`), `performance` (`0` compilações, `custoRelativoBaseline = 0,774×`, `piorQuadroCpu4x = 25,7 ms <= 50 ms`), `poseFinalParada` (`0 px`), provas negativas (`49927cd`, `0981091`, `60411c6`) e `3/3` sabotagens. Análise pixel a pixel de `mascara-pose-final.png` comprovou **`22.333 / 22.333` pixels vermelhos em `y < 64`** (faixa do header transparente da Q23) e **`0` pixels fora dela (`y >= 64`)** |
| **T6 (`t6-rodada.mjs`)** | **FAIL** | `console` (6 avisos WebGL `X4000`), `testesRotacao` (`em1_0s`: `cuboCabe = false`), `desempenhoCelular` (`cpu4x prontoMs = 985,9 ms > 800 ms`; `p95 = 22,5 ms <= 33 ms` PASS) | `console`: já na ponta Q24; `testesRotacao`: já na `827eb14` e na ponta Q24 (checa `contorno` dentro do viewport em `t = 1,0 s`, quando a peça `R` ainda está entrando de fora da tela antes de pousar em `1,25 s` — ver `antesRect.right = 684,5 px > 390` e `depoisRect.right = 1008,0 px > 844`, regra introduzida em `1191ce5`); `desempenhoCelular prontoMs`: contenção de máquina compartilhada | Passaram: `astroCheck`, `astroBuild`, `geradorLogoSvgCheck` (`9/9`), `enquadramento` (`8/8`), `desktopDiffVsT5` (`0%` em `2,59 s` e `1024`), `entradasForaDaTela`, `alturaDinamicaERolagem`, `testesToque`, `reduzidoEFallbackCelular`, `regressaoT5` (`10/10`), `barraECarregamento` (Fast 3G, Slow 3G, reload/bfcache, cache quente, `?splash=lento`, `?splash=falha`, `10 s`, pular durante barra) |

---

## 4. Divergências propositais entre gates e mudança de referência proposta (sem alterar limiares)

Segundo as decisões do dono em `docs/decisoes-galeria.md`:

1. **`q2-rodada.mjs` (`descidaIgualQ1`) e `q1-rodada.mjs` (`quartoIgualP1`) vs Q24:**
   - **Versão certa:** **Q24** (aprovada pelas decisões *"Defeitos que o dono viu na chegada da Q2"*, *"O detalhe no começo da entrada"* e *"Folha do debug W|R confirmada"*). A Q24 corrige propositalmente linhas 3D/HLR, topo branco único, sombra unificada, piso contínuo `#FAFAF8` (incluindo soleira da porta/janela) e máscara dinâmica do R, gerando `0,02%–2,61%` de diferença na descida contra a Q1/P1 antiga na `main`.
   - **Mudança de referência proposta:** após o merge da home junta na `main`, atualizar a referência de `descidaIgualQ1` em `q2-rodada.mjs` para a nova `main` (pós-Q24) e aposentar/atualizar a comparação pixel a pixel contra a P1 antiga em `q1-rodada.mjs`.
2. **`q24-rodada.mjs` (`poseFinalVsBaseline`) vs Q23:**
   - **Versão certa:** **Q23 + Q24 juntos** (decisão *"Header transparente no Quarto (2026-11-24)"*: *"sim, header transparente"*). Os `22.333` pixels que divergem da baseline `49927cd` estão **100% na faixa `y < 64`** onde antes havia o fundo opaco `#FAFAF8` + borda inferior do header; abaixo de `y = 64` há `0` pixels diferentes fora das caixas documentadas da Q24.
   - **Mudança de referência proposta:** em `q24-rodada.mjs`, atualizar `COMMIT_BASELINE` de `49927cd` para a ponta da `q23` (`d63c4c8`) — ou incluir a faixa do header transparente (`y: 0..64`) na comparação quando a baseline for anterior à Q23.
3. **`q3-rodada.mjs` (`telemetriaSobDemanda`):**
   - **Versão certa:** **Q24** (a telemetria continua 100% em chunk separado sob demanda com `8.670 B gz`, sem carregar na home normal). O critério `modoQuarto.gz < 43630` comparava contra a Q3 rodada 1 (antes dos `~1.300` LOC de consertos da Q24 em `linhas.ts`/`materiais.ts`/`geometria.ts`, que levaram o chunk a `46.580 B gz`).
   - **Mudança de referência proposta:** atualizar `BASELINE_R1_QUARTO_BYTES` em `q3-rodada.mjs` para o pós-Q24 ou validar a separação do chunk diretamente (chunk `telemetria.*.js` existente e ausente das requisições da entrada normal, como já faz `q2`/`q23`).
4. **`q1-rodada.mjs` (`splashIntacta t=3,10 s`) e `t6-rodada.mjs` (`testesRotacao em1_0s`):**
   - **Versão certa:** pós-Q2 (`1191ce5` + T6b `2a5e9ca`), em que o voo/pouso SVG após `2,60 s` foi substituído pela entrada no Quarto 3D e o pouso da peça `R` ocorre em `1,25 s`.
   - **Mudança de referência proposta:** em `q1-rodada.mjs`, limitar `splashIntacta` até `2,60 s` (igual a `q2-rodada.mjs`); em `t6-rodada.mjs`, testar `cuboCabe` após o pouso do `R` (ex.: `t = 1,4 s` ou `2,0 s`) em vez de `t = 1,0 s`.

---

## 5. Itens de tempo para remedir com a máquina livre

Conforme regra de medição sob contenção na máquina compartilhada (não contam como regressão de código, mas ficam marcados para repetição em máquina ociosa):
- **Q2 `semEngasgo4x` (mobile `390×844 dpr 3`, CPU 4×):** `158,1 ms` (2 quadros `> 50 ms`; desktop passou com `33,2 ms`). Nota: no gate intercalado da **Q23** na mesma build, o mesmo cenário passou 4/4 com `mob 4× = 50,0 ms` (mediana `33,2 ms`, `0` quadros `> 50 ms`), e na **Q24** o pior quadro 4× foi `25,7 ms`.
- **Q1 `custoPorQuadro` (mobile `390×844 dpr 3`, CPU 4×):** mediana `8,1 ms` vs limite `5,72 ms` (`1,10×` da P1 `5,2 ms`; desktop passou com `1,0 ms`).
- **T6 `desempenhoCelular` (`cpu4x prontoMs`):** `985,9 ms` vs meta `<= 800 ms` (`p95 = 22,5 ms <= 33 ms` passou).

---

## 6. Servidor estático (`dist/` pronto em `http://localhost:4430`)

O diretório `dist/` está compilado e pronto na raiz desta worktree (servidor **não** deixado rodando). Para subir a home junta em `http://localhost:4430` com um único comando:

```bash
npx astro preview --host 127.0.0.1 --port 4430
```

Verificado durante os testes: `http://localhost:4430/` responde `200 OK` servindo `dist/`.

---

## 7. Capturas em tamanho cheio da chegada final

Salvas em `docs/gauntlet/home-junta/` (total da pasta: **`~2,23 MB <= 3,00 MB`**) e copiadas para `C:/Users/Windows 11/Documents/WhiteRoom/ideias/home-junta/`:

| Arquivo | Viewport / DPR | Dimensões físicas | Tamanho | Conferência visual |
|---|---|---:|---:|---|
| `chegada-1440x900.png` | `1440×900` dpr `1` | `1440×900 px` | `347 KB` | Header transparente limpo, 4 Vitrines + Passaporte, piso contínuo na porta, barras de vidro nítidas |
| `chegada-1920x1080-dpr125.png` | `1920×1080` dpr `1,25` | `2400×1350 px` | `742 KB` | Header transparente nítido com linha do teto acima dos glifos, sombras macias na SETAC², piso contínuo |
| `chegada-390x844.png` | `390×844` dpr `3` | `1170×2532 px` | `421 KB` | Retrato limpo, TraceFarm + Passaporte em destaque, SETAC² e porta ao fundo com piso contínuo |
| `chegada-844x390.png` | `844×390` dpr `3` | `2532×1170 px` | `756 KB` | Recuo `+26 px` da Q23 mantém a logo limpa fora das arestas escuras da abertura lateral esquerda (`>= 7:1`) |

---

## 8. 3 maiores riscos atuais

1. **Aviso WebGL `X4000` em `wrEstaADireitaDoRNaTela` (Q24 `c16a86f`):** bloqueia `checkBuildConsole` em 5 gates (`Q1`, `Q2`, `Q3`, `Q23`, `T6`) no Chrome/ANGLE Windows e precisa de correção simples (`return` único em `src/scripts/quarto/materiais.ts`) antes de mergear na `main`.
2. **Desalinhamento de referências cruzadas nos gates + decisão pendente do recuo `+26 px` em `844×390`:** `q2`, `q3` e `q24` usam baselines pré-integração (`main` / `Q3 R1` / `49927cd`) e só voltam a ficar 100% verdes após atualizar as referências pós-merge; além disso, o recuo horizontal de `+26 px` em paisagem estreita (`2c3c963`, Q23r3) ainda aguarda aprovação final do dono.
3. **Validação de desempenho 4× sob contenção e ausência de teste real em celulares após a junção:** o pico de `158,1 ms` em `q2` (`mob 4×`), `8,1 ms` em `q1` e `985,9 ms` (`prontoMs`) em `t6` ocorreram sob contenção da máquina compartilhada (enquanto `q23` passou `4/4` em `50,0 ms` e `q24` em `25,7 ms`), exigindo remedir em máquina livre e validar a home junta nos celulares de teste (iPhone 13 e Redmi Note 9S) conforme `docs/decisoes-galeria.md`.
