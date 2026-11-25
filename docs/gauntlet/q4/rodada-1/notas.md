# Q4 — Navegação guiada no Quarto (Rodada 1)

Implementação de produto da navegação guiada na home real (`/`), nascida de `GUSTAVOHOOO/galeria-q23-home` (`0981091`), reproduzindo o ritmo, curvas e sensação aprovados na P2 em módulos pequenos e tipados (`src/scripts/quarto/navegacao/` + `src/components/NavegacaoQuarto.astro`).

## Tabela PASS / FAIL — Gate `tools/gauntlet/q4-rodada.mjs` (porta `4423`)

| Critério | Status | Medida |
|---|---|---|
| `checkBuildConsole` | **PASS** | `astro check` 0 erros · `astro build` OK · `0` erros console · `0` avisos WebGL · `0` pageErrors |
| `viagens4e7Nos3Tamanhos` | **PASS** | 4 Obras e `?futuras` (7 Vitrines) em `1440×900`, `1920×1080 dpr 1,25` e `390×844 dpr 3`: folga mínima global `0,407 m` (`>= 0,25 m`), margem mínima na área útil `6,50%–6,50%` (`5%–8%`), alinhamento frontal `0,000°`, interrupções em `15/45/80%` com salto `0,00000` em posição e velocidade |
| `gestosHistoricoRotacaoAba` | **PASS** | Arrastar olhar (`±35°`/`±10°` macio), hover+cursor+etiqueta HTML, 2º clique aciona gancho Q5 `aoEntrar(obra)`, roda pulso único e inércia de trackpad com `40` eventos (`1` Obra), cliques rápidos (última vence), voltar do navegador `10/10`, reload com entrada empilhada abre no Quarto e voltar sai do site, celular (swipe, nome sempre visível, setas, toque aproxima, `pointercancel`, pinça 2 dedos `touch-action: pinch-zoom`), rotação no meio da viagem e aba escondida (`0` renders oculta) |
| `chegadaIdenticaEPuloToque` | **PASS** | `1440×900`: `t=0` `0,0000%` · final `0,0000%`; `390×844 dpr 3`: `t=0` `0,0000%` · final fora barra HTML `0,0000%`; pular chegada com toque não aproxima Obra |
| `paradoZeroGlCpu4x50Viagens` | **PASS** | Parado `1,2 s`: `0` renders / `0` passes sombra (Quarto e Obra); viagens: `0` `compileShader`/`linkProgram`, `0` envios de textura; pior quadro CPU 4×: **`25,1 ms`** (`1440×900` `24,9 ms`/`16,7 ms`, `390×844 dpr 3` `25,1 ms`, teto `<= 50 ms`); `50` viagens estáveis (`geom 44→44`, `tex 7→7`, `prog 15→15`, heap `-0,80 MB`) |
| `bytesHomeAte12KbGz` | **PASS** | `257.333 B` (`0981091`) → `268.395 B` (**`+11.062 B`** = `+10,80 KB` gzip `<= 12 KB`); telemetria `10.543 B` gzip apenas via `import()` em `?quarto`/`?gate` |
| `acessibilidade` | **PASS** | Lista única `main [data-quarto-obras]`, ordem Tab `tracefarm → clipes → pde → setac2`, foco visível na tela (`data-foco="1"`), Enter aproxima, Esc volta e devolve foco ao item, `aria-live`, alvos `>= 44×44 px`, zoom `200%` sem sobreposição, movimento reduzido por esmaecimento sem poses intermediárias |
| `sabotagens4de4` | **PASS** | `vitrine-no-caminho` (`folga < 0,25 m`), `roda-sem-trava`, `laco-nao-para` (`renders > 0` parado) e `voltar-pula-nivel` (sai direto do site) — `4/4` reprovaram como esperado |
| `artefatosAte8Mb` | **PASS** | `4,36 MB` (`<= 8 MB`) em `docs/gauntlet/q4/rodada-1/` |

## Regressão dos gates anteriores (`q1`, `q2`, `q3`, `t6`)

| Gate | Resultado | Comparação com `0981091` |
|---|---|---|
| `q2-rodada.mjs` (porta `4423`) | **11/11 PASS** | Melhor que `0981091` (`10/11`): `ate260IgualT6 = 0%`, `descidaIgualQ1 = 0%`, `headerFinalECls = 0% / CLS 0`, `CPU 4× desk = 16,8 ms / mob = 41,7 ms`, `14/14` exceções, `parado = 0/0`, `sabotagens 3/3`. |
| `q3-rodada.mjs` (porta `4423`) | **10/12** | Visibilidade, luminância, `0%` manchas fora, `0%` em `t=0`, `0` compilações, `0` draws parado, `mem20x` (`43→43`), `5/5` sabotagens e `nomesEmHtml` **PASS**. Os 2 `FAIL` são o já conhecido `custoChamadasEMs` (máquina compartilhada) e o teto legado da Q3 para o chunk `modo-quarto` (`43.630 → 48.362 B`, `+4.732 B` da navegação da Q4). |
| `q1-rodada.mjs` (`&vazio`) | Bloqueado por cache externo ausente | Igual à `0981091` (pasta `%TEMP%/wr-p1-ref-capturas` fora do git); paridade `0,0000%` de `/?quarto=entrada&vazio` contra Q1 da `main` comprovada no `q2-rodada.mjs`. |
| `t6-rodada.mjs` (porta `4403`) | Mesmas falhas pré-existentes da `0981091` | Enquadramento 8/8, `0%` vs T5, `9/9` logos, toque (`288 ms`, `0` fantasma), T5 `10/10`, 3G/reload/bfcache/lento/10 s **PASS**; mesmas falhas documentadas na Q2/Q23 (`rotação t=1,0 s` e `tempo3dProntoMs` CPU 4× vs teto legado `800 ms`). |

## O que ficou diferente da P2 e por quê

1. **Enquadramento na área útil (descontando header e barra móvel):** a P2 centralizava no viewport inteiro; na Q4 o alvo vertical da câmera é ajustado de forma iterativa mantendo `0,000°` de desvio horizontal na normal frontal para centralizar Vitrine + Passaporte dentro da área útil real (abaixo do `<header>` e acima da barra do celular + `visualViewport`/`safe-area`), garantindo `6,50%` exatos em todas as Obras.
2. **Laço sob demanda (0 desenhos parado) e 0 alocações por quadro:** a P2 mantinha um `requestAnimationFrame` contínuo sempre rodando; a Q4 agenda `rAF` apenas durante viagem ou amortecimento do olhar e desliga completamente quando assenta (`0` renders/s), com todos os vetores/quaternions reaproveitados.
3. **Curva Hermite C² no ponto médio (`velMeio = (1,5/dur)(P1 - P0) - 0,25·V0`):** elimina qualquer descontinuidade de aceleração na emenda entre os dois trechos do contorno entre Obras (segunda diferença máxima `<= 0,0015 u`).
4. **Trava de inércia de trackpad por cadência + decaimento:** além de travar durante a viagem, absorve caudas longas contínuas de eventos `wheel` (`40` eventos espaçados `32 ms`) sem disparar uma segunda troca ao assentar.
5. **Picking analítico 3D (raio vs OBB) e destaque por luz própria:** sem adicionar malhas extras nem tocar em `vitrines/vitrine.ts` (Q24 em paralelo), mantendo `0` chamadas extras e `0` compilações.
6. **Histórico limpo em `navegacao/historico.ts`:** usa `{ wr: { nivel: 'obra', obra } }` na mesma URL, substitui ao trocar entre Obras, descarta a entrada empilhada ao recarregar (`replaceState` + `back` sem recarga) para o voltar na visão geral sempre sair do site.
7. **Sem código descartável da P2:** removidos painel A/B/C, composições alternativas, porta de protótipo e modo debug no produto.

## O que precisou e não pôde tocar

- **`src/scripts/quarto/vitrines/vitrine.ts`** (em uso pela Q24): não foi possível adicionar hitbox nem realce dedicado na malha da Vitrine. Contornado sem perda com picking analítico raio-OBB em `navegacao/poses.ts` e destaque sutil pela luz própria existente (`definirDestaque` em `vitrines/index.ts`, `+0,34` de intensidade, `0` chamadas de desenho extras).
- **`src/components/Header.astro` e `src/styles/global.css`** (em uso pela Q23): o botão `Voltar` não pôde viver dentro do `<header>`. Contornado usando `display: contents` no contêiner `.wr-nav` com `.wr-nav-voltar` em `z-index: 20` alinhado à grade `max-w-5xl` do header (`top: 10px`, altura `44 px`), ficando sempre no mesmo lugar sem cobrir a logo nem a Vitrine — funcionando tanto com header sólido atual quanto quando o header ficar transparente na Q23.

## Inspeção visual em tamanho cheio

Foram inspecionadas em tamanho cheio as capturas em `docs/gauntlet/q4/rodada-1/` (`obra-tracefarm-{1440x900,1920x1080,390x844}.png`, `obra-{pde,clipes,setac2}-{1440x900,390x844}.png`, `visao-geral-destaque.png`, `visao-geral-foco.png` e as folhas de quadros em paisagem e retrato):
- Na primeira rodada, a inspeção visual e o gate revelaram que `.wr-nav` (`position: fixed`) criava stacking context atrás do `<header class="z-10">`, escondendo e bloqueando cliques no botão `Voltar`. Corrigido com `display: contents` em `.wr-nav` e `z-index: 20` no botão `Voltar`.
- Após o conserto, todas as Obras ficam de frente com Passaporte e plaqueta nítidos, margem equilibrada na área útil, rótulo de hover/foco sem cobrir vidro ou Passaporte e deslocamentos amplos pelo Quarto sem sensação de corte seco.

## As 3 maiores fraquezas

1. **Orçamento de bytes apertado (`+11.062 B` contra limite de `12.288 B` gzip):** restam apenas `1,2 KB` de folga no orçamento de bytes da Q4 porque toda a navegação entra junto do chunk `modo-quarto.*.js`. Se Q5/Q6 adicionarem mais lógica síncrona nesse chunk, valerá separar `navegacao/` num `import()` carregado durante a descida.
2. **Alinhamento do botão `Voltar` acoplado à geometria atual do `Header.astro` (`h-16`, `max-w-5xl`):** como não pudemos tocar no `Header.astro`, a posição fixa do botão `Voltar` assume a altura `64 px` e a largura máxima `64rem` do header atual; quando a Q6 introduzir a navbar definitiva com Menu de Obras e idioma no topo direito, o `Voltar` precisará ser coordenado com esses itens.
3. **Sem teste em aparelho físico (iPhone 13 / Redmi Note 9S) nesta rodada:** a barra dinâmica do navegador (`visualViewport`), `safe-area-inset-*` e pinça de 2 dedos foram validados via emulação Chromium (`390×844 dpr 3`, `touch-action: pinch-zoom` e eventos sintéticos), mas a sensação real de inércia no Safari iOS e no Chrome Android precisa de validação no hardware real antes do fechamento final.
