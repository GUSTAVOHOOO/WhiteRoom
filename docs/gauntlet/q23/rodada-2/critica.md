# Parecer Crítico — Home (Q23) Rodada 2: Header Transparente no Quarto

**Veredito:** **FAIL** — **Nota: 7,5 / 10**  
**Alvo inspecionado:** branch `GUSTAVOHOOO/galeria-q23-home`, commit `827eb14` (base `0981091`)

---

## 1. Veredito dos gates

- **`node tools/gauntlet/q23-rodada.mjs 2`** (executado 1× na porta `4419`, RAM livre prévia `2,15 GB`, arquivos gerados restaurados depois — `git status --short` limpo):
  - `checkBuildConsole`: **PASS** (`astro check` 42,7 s, `astro build` 9,8 s, 0 erros/avisos WebGL).
  - `engasgoIntercalado4x`: **FAIL** — registrado e **não julgado** por contenção na máquina compartilhada (`1440×900` cpu1× `24,5 ms` e cpu4× `33,3 ms` PASS; `390×844` cpu1× `66,6 ms` e cpu4× `108,2 ms` FAIL enquanto a própria Q2 isolada `c6857de` também falhou com `66,5 ms` e `257,9 ms`).
  - `zeroCompilacoesETexturas`: **PASS** (`0` compilações e `0` envios de textura em `2,55–4,40 s`; `77/77` pré-aquecidos; `t=0` `0%`/`0%`).
  - `contatoSemCaixaEscura`: **PASS** (HEAD `1,21 sRGB`, 0 violações; `551cbad` reprovou com `45,14 sRGB`).
  - `passaporteCalmo`: **PASS** (`0,3399 m`, `0,3834 s`, `1,666 m/s`, `Δ² = 0,00127 m`, folga `0,084 m`, fim `1,6167 s`).
  - `excecoesParadoMemoriaA11yFuturas`: **PASS** (`14/14` exceções incluindo `bfcache` `0%`, `0/0` parado, memória 10 ciclos estável, lista acessível única, `?futuras` sob demanda, `238717 → 257532 B gz`).
  - `headerTransparente`: **FAIL** — `844×390 dpr 3` reprovou na logo com **`4,11:1`** (`< 4,5:1`); passaram `1440×900` (`14,88:1`), `1920×1080 dpr 1,25` (`6,42:1` na caixa do nome, `15,13:1` na logo), `390×844` (`17,15:1`), 12 quadros da descida (`14,58`/`17,15:1`), 8 fluxos sem clarão, splash `<= 2,60 s` (`0,0000%`), HTML/sem JS/`/prototipo-t1/` (`0,0000%`), ponteiro/foco e sabotagem fundo/linha.
  - `artefatosNoLimite`: **PASS** (`2,35 MB <= 3 MB`).
- **`tools/gauntlet/q2-rodada.mjs`**: não executado nesta rodada (regra de rodar só `q23-rodada.mjs 2`); código auditado na Fase 1.

---

## 2. Principais falhas (da mais grave para a menor)

1. **[GRAVE] Contraste `4,11:1` na logo em `844×390 dpr 3` (reprova no gate e incomoda visualmente)**  
   - **Evidência:** `C:\Users\Windows 11\orca\workspaces\WhiteRoom\galeria-q23-home\docs\gauntlet\q23\rodada-2\chegada-844x390.png` (e recorte ampliado `C:\Users\Windows 11\.gemini\antigravity-cli\brain\66dfd0eb-5749-4161-b25e-8dd4f4afaf0c\scratch\zoom-844x390.png`; `docs\gauntlet\q23\rodada-2\metricas.json:1145-1208`). Duas arestas cinza-escuras (`rgb(119, 121, 124)`) da abertura lateral esquerda cruzam diretamente a logo, derrubando o contraste do contorno `#171717` para **`4,11:1`** tanto na caixa `40×40` (`(134, 81)`) quanto nos próprios pixels escuros renderizados da logo (`(142, 139)`).  
   - **O que mudar (menor correção sem fundo/sombra e sem mexer na câmera):** em paisagem estreita de celular (`@media (orientation: landscape) and (max-height: 500px)`), deslocar o conteúdo do header à direita em **`+26 px` a `+32 px`** (`padding-inline-start: 56px`, passando `x` de `24 px` para `56 px`), com aceite explícito do dono para essa exceção de posição horizontal nesse formato (também protege a logo do entalhe esquerdo do iPhone 13 deitado). Medido na captura real: `+24 px` ainda dá `4,11:1`, `+26 px` já sobe para **`8,68:1`** e `+32 px` atinge **`8,78:1`** (passa `4,5:1` e `7:1`).

2. **[MÉDIA / DECISÃO EM ABERTO] Divergência de meta (`7:1` vs `4,5:1`) e tangência teto/parede em `1920×1080 dpr 1,25`**  
   - **Evidência:** o texto original do item 8 pedia **`7:1`**, mas `tools/gauntlet/q2-rodada.mjs:46` e `tools/gauntlet/q23-rodada.mjs:48` aplicam `META_CONTRASTE_HEADER_MIN = 4.5`. Em `C:\Users\Windows 11\orca\workspaces\WhiteRoom\galeria-q23-home\docs\gauntlet\q23\rodada-2\chegada-1920x1080-dpr125.png` (e `metricas.json:1062-1080`), a linha teto/parede (`rgb(154, 155, 153)`) tangencia o canto superior direito da caixa de `"WhiteRoom"` em `(741, 21)`, dando **`6,42:1`** na caixa (reprovaria em `7:1`), embora a tinta real desenhada das letras (`inkRendered`) fique em **`15,26:1`** com folga limpa acima de `"eRoom"`.  
   - **O que mudar:** fechar com o dono o critério definitivo — **recomendação: `7:1` para o texto `"WhiteRoom"` medido nos glifos/faixa útil do texto (e `4,5:1` ou `3:1` gráfico para a logo, que após o `+32 px` em `844×390` já passa até `7:1` em todos os 4 tamanhos: `14,88`, `15,13`, `17,15` e `8,78:1`)**. Se o dono mantiver `7:1` na caixa inteira do `<span>`, seria preciso descer o link `+8 px` (`dy +8 px` → `7,89:1`) em `1920×1080` ou recortar a caixa de medição pelos glifos reais.

3. **[MÉDIA] Lacunas nos gates (`q2-rodada.mjs` / `q23-rodada.mjs`) e registro ausente no `briefing.md`**  
   - **Evidência:**  
     - `tools/gauntlet/q2-rodada.mjs:1148-1169` substituiu a comparação por pixel do header por `rects` + `svgHtml` no Quarto, sem comparar o recorte sem fundo da logo + `"WhiteRoom"` contra a `main` como pedia o item 8 original (nem verificar `color` e `opacity` do link).  
     - `medirTransparenciaFaixaHeader` (`tools/gauntlet/q2-rodada.mjs:300-332`, `tools/gauntlet/q23-rodada.mjs:261-293`) mascara `linkRect + 2 px` sem checar `getComputedStyle(link).backgroundColor` (um fundo colocado no próprio `<a>` não seria pego).  
     - `tools/gauntlet/q23-rodada.mjs:520` permite `maxDeltaPx <= 0.5` (em `q2-rodada.mjs:1163` é `0`), e não executa o Gate 6 diretamente contra o build da `0981091` (usa apenas sabotagem inline).  
     - `docs/gauntlet/q23/briefing.md:1-34` e `docs/decisoes-galeria.md:1-143` nesta worktree não registram o item 8 / decisão "Header transparente no Quarto" (que existe só na `main`).  
   - **O que mudar:** adicionar comparação por recorte sem fundo de logo + texto (ou checagem de `color`/`opacity` + `linkBg === 'rgba(0, 0, 0, 0)'`) nos dois gates, travar `maxDeltaPx === 0` em `q23-rodada.mjs:520` (exceto viewport com exceção aprovada) e registrar o item 8 em `docs/gauntlet/q23/briefing.md`.

---

## 3. Conferência das exigências do item 8 (Fase 1) e estados de borda

| Exigência | Status | Evidência (`arquivo:linha`) |
| --- | --- | --- |
| Quarto sem fundo, blur nem linha; sala até o topo | Atendida | `src/styles/global.css:62-70`, `src/layouts/Base.astro:27-32` |
| HTML simples e outras páginas idênticos | Atendida | `src/styles/global.css:66-83` (escopado a `html.quarto-ativo`), `src/components/Header.astro:5-10` |
| Surge sem estalo (traço + nome juntos, sem faixa branca) | Atendida | `src/scripts/quarto/logo-header.ts:3-8,51-86,88-174`, `src/scripts/splash/controlador.ts:608` |
| Toque/clique passam fora de logo/link; CLS 0; posição/tamanho iguais | Parcial | `src/styles/global.css:66-83` + `logo-header.ts:133-140` liberam o header (`CLS = 0`, `0 px`), porém `<canvas data-palco>` tem `pointer-events-none` em `src/layouts/Base.astro:30` (clique cai em `BODY` até a Q4) |
| Contraste (7:1 original / 4,5:1 gate) | Reprovada em `844×390` | `844×390`: `4,11:1` na logo; `1920×1080`: `6,42:1` na caixa do nome (`15,26:1` na tinta) |
| Gate: recorte sem fundo + faixa `0%` + sabotagem | Parcial | Faixa `0%` e sabotagem OK (`q2-rodada.mjs:1141,1931`; `q23-rodada.mjs:500,2225`); faltou comparação por pixel do recorte sem fundo no `q2-rodada.mjs` |
| Capturas + `briefing.md` + `notas.md` | Parcial | `docs/gauntlet/q23/rodada-2/notas.md` ok; `docs/gauntlet/q23/briefing.md` sem item 8 |

- **A `0981091` reprova na medida nova?** Sim (por inspeção de `0981091:src/styles/global.css`): lá `header` mantém `bg-papel` (`#fafaf8`), `border-parede` (`#ebeae6`) e `pointer-events: auto` em `quarto-ativo`, reprovando em CSS, transparência da faixa, monitor de clarão e `pointer-events`.
- **Estado preso (classes do header):** nenhum encontrado em código nem em Playwright:
  - Voltar / `bfcache`: `src/pages/index.astro:33-38`, `src/scripts/quarto/modo-quarto.ts:325-333`, `src/scripts/splash/controlador.ts:693-696` — testado com `persisted: true` (`quarto-ativo`, transparente, `opacity: 1`).
  - Pular: `src/scripts/quarto/modo-quarto.ts:238,256,369` chama `concluirImediatamente()` — testado em `t ~ 1,20 s` (`style` limpo, `quarto-ativo`).
  - Movimento reduzido / erro WebGL / fallback: `modo-quarto.ts:369`, `controlador.ts:208,529,608`, `index.astro:53`.
  - Redimensionar: testado ao vivo `390×844 → 844×390 → 1440×900 → 1920×1080 → 390×844` sem alteração de classes.
  - Sem JS: testado em `1440×900` e `390×844` (`classesRoot: []`, header sólido `#fafaf8` + borda `#ebeae6`).

---

## 4. Inspeção visual em tamanho cheio (`chrome`, `--use-angle=d3d11`, `waitUntil: 'load'`)

- **Faces brancas da logo (`#FFFFFF`):** não somem em nenhum dos 4 formatos — em `1440×900` (`1,18:1`), `1920×1080 dpr 1,25` (`1,17:1`) e `844×390` (`1,47:1`), a parede sombreada destaca o branco do topo da logo mais que o antigo `#fafaf8`; em `390×844` (`1,05:1`), o fundo do teto é `#fafaf8`, idêntico ao header anterior.
- **Troca quadro a quadro (`490` quadros ao vivo em `1440×900`, `444` em `390×844` + 15 tempos por `seek`):** 0 clarões, 0 faixa branca, 0 linha de fundo e 0 px de salto na logo (`x=232, y=11.5` em `1440×900`; `x=24, y=11.5` em `390×844`).
- **Hover e foco de teclado:** `cursor: pointer`, sem sublinhado ou fundo; `Tab` exibe `:focus-visible` (`2px solid rgb(23, 23, 23)`, `outline-offset: 4px`, `rounded-sm`) nítido tanto em `1440×900` quanto em `844×390`.

---

## 5. 4 capturas para mostrar ao dono (caminhos absolutos)

1. `C:\Users\Windows 11\orca\workspaces\WhiteRoom\galeria-q23-home\docs\gauntlet\q23\rodada-2\chegada-844x390.png` — falha de contraste `4,11:1` sobre a aresta da abertura esquerda.
2. `C:\Users\Windows 11\orca\workspaces\WhiteRoom\galeria-q23-home\docs\gauntlet\q23\rodada-2\chegada-1920x1080-dpr125.png` — tangência da linha teto/parede na caixa de `"WhiteRoom"` (`6,42:1` caixa / `15,26:1` glifos).
3. `C:\Users\Windows 11\orca\workspaces\WhiteRoom\galeria-q23-home\docs\gauntlet\q23\rodada-2\chegada-1440x900.png` — chegada desktop limpa (`14,88:1`).
4. `C:\Users\Windows 11\orca\workspaces\WhiteRoom\galeria-q23-home\docs\gauntlet\q23\rodada-2\chegada-390x844.png` — chegada celular retrato limpa (`17,15:1`).

---

## 6. O que ficou sem conferir

- Execução presencial de `node tools/gauntlet/q2-rodada.mjs` (não rodado por restrição de rodar só `q23-rodada.mjs 2`).
- Teste em aparelhos físicos (iPhone 13 e Redmi Note 9S via túnel), inclusive safe-area/notch no iPhone 13 deitado (`844×390`).
- Recepção real de clique/arraste pelo `<canvas data-palco>` através da área vazia do header (atualmente `<canvas>` tem `pointer-events-none` em `src/layouts/Base.astro:30` aguardando a Q4).
- Execução direta do Gate 6 sobre o build da `0981091` (reprovação verificada por leitura do CSS de `0981091` e pelas sabotagens inline).
- Julgamento do critério `engasgoIntercalado4x` (inválido por contenção da máquina compartilhada).
