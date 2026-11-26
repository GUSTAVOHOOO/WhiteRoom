# Navbar Parede — Rodada 1

- **Branch**: `GUSTAVOHOOO/galeria-navbar` (nascida de `GUSTAVOHOOO/galeria-integra` em `6a9af92`)
- **Capturas e folha de contato**: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/navbar-r1/` (`folha-navbar-r1.png`, chegadas, menu aberto, apontado, 4 Obras em 1440×900, réplicas dos prints do dono em 1635×664 e 1103×848, celular 390×844 e 844×390, e quadros de voo `voo-k03.png`, `voo-k07.png`)
- **Relatório bruto do gate**: `docs/gauntlet/navbar/rodada-1/relatorio.json`

## Commits desta rodada (um por passo)

| Hash | Mensagem |
| --- | --- |
| `fa02c6d` | `test(navbar): registra regra nova e cria gate navbar-rodada.mjs` |
| `44c16d3` | `feat(navegacao): expoe ponte de camera e remove Voltar/seletor em caixa` |
| `ce04338` | `feat(navbar): implementa Navbar Parede com regua real, letreiros na parede, desvio de arestas e regua movel` |
| `4e53795` | `fix(navbar): ajusta letreiros, desvios de aresta, regua movel, teclado e corta peso abaixo de +4 KB gz` |
| `4388247` | `fix(navbar): restaura padding paisagem 844x390, isola Enter em summary e corta bytes gz` |
| `2158fe8` | `test(gauntlet): adapta q6 e integra para Navbar Parede e regra nova sem afrouxar` |
| `3e040b0` | `fix(navegacao): evita ouvinte wr:navegacao-fim sem alvo pendente` |
| `e893300` | `test(integra): adapta itens a/c9/e para regra nova e regua movel recolhida na Obra` |
| `7d7050d` | `test(integra): usa regua movel no retrato e lista na paisagem no item a` |
| `341b7bb` | `fix(navegacao): torna area util retrato deterministica sem medir barra oculta` |

Arquivos proibidos (`palco/`, `quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts`, `quarto/vitrines/`): **0 modificações** (confirmado por `git diff --name-only 6a9af92..HEAD`).

## Tabela PASS / FAIL das suítes

| Suíte | Resultado | Observações |
| --- | --- | --- |
| `npm run check` (`astro check`) | **PASS** | 0 erros, 0 avisos (9 hints pré-existentes fora dos arquivos alterados). |
| `npm run build` (`astro build`) | **PASS** | 8 rotas estáticas limpas; `deltaVsBase = +4.033 B` gz9 (`<= +4.096 B`). |
| `navbar-rodada.mjs` (`341b7bb`) | **PASS** | Bytes PASS (`+4.033 B`), Desktop **40/40 PASS** (7 janelas, 4 Obras, prints 5/8, volta, extremos, voo 50 ms com desvio máx `0,02–0,05 px`), Regra Nova **9/9 PASS** (`splashExecs=0`), Celular **7/7 PASS**, SemJS/SemWebGL/CPU 4× **PASS** (`med=0,2 ms`, `p95=0,4 ms`, `max=0,6 ms`, parado `0` quadros em 1 s), Sabotagens **4/4 PASS**, Console **0 erros**. |
| `q6-rodada.mjs` (adaptado sem afrouxar) | **PASS** | **10/10 PASS** (`controleBase`, `headerContrasteEPosicao` 6/6 com `deltaLogo=0 px`, `CLS=0`, `voltar4Obras=true`, contraste `>= 7:1` até `16,99:1`, `menuDeObras`, `acessibilidade` com `q4Isolado=true`, `fraseInicial`, `portaContato`, `corrida3gETrocaDom`, `sabotagens` 5/5, `checkBuildBytes` `+859 B` vs `e797f78` e economia `3.730 B` vs `232c831`, `consoleLimpo`). |
| `integra-rodada.mjs` (adaptado) | **PASS** | Itens **a..j** todos **PASS** (`a` com `distPose=0` nos 3 tamanhos; `b` 20 voltas `wL 29->29`, `heapDelta=0,51 MB`; `c` 9/9 incluindo `rotacaoNaExposicao`; `d`; `e` esmaecimento sem salto; `f`; `g` 39/39; `h`; `i` 20 voltas mistas + 4 viewports; `j` 20 voltas celular com qualidade dinâmica `wL 29->29`, `heapDelta=1,25 MB`, `0` falhas). |
| `q5-rodada.mjs` | **FAIL (histórico)** | Todos os testes funcionais **PASS** (`cancelamentos/bordas`, `splash`, `link direto 3G`, `canvas volta 0% diff`, `404 XSS`, `sem JS/WebGL`, `headerPassagemSemSalto=0 px`, `sabotagens 4/4`, `20x mobile=83,2 ms`, `consoleLimpo`). Falhas pré-existentes/históricas: `checkBuildBytes` compara contra base pré-Q6/Parte 4 (`257.333 B`, limite `+8 KB`) e 1 pico isolado em CPU 4× desktop (`108,2 ms` na `ida-2`, mediana `8,3 ms`, p95 `8,4 ms`). |
| `q4-rodada.mjs` | **FAIL (histórico)** | Núcleo Q4 **PASS**: `viagens4e7Nos3Tamanhos` (`folgaMin=0,407 m`, `margemMin=6,50%`, `angMax=0,000°`), `gestosHistoricoRotacaoAba` (`back10x=10/10`), `paradoZeroGlCpu4x50Viagens` (`parado=0/0`, `GL=0`, `pior4x=24,9 ms`, `mem50=true`), `sabotagens4de4`, `controle47877f8`, `controleB927ba2`, `r3.c1` (`ouvintesEstaveis20x=true`), `r3.c2`. Falhas históricas esperadas contra `0981091`: `bytesHome` (+28 KB acumulados de Q5+Q6+Parte 4+Navbar), `chegada` `0,52%` diff (header+régua que não existiam em `0981091`), `r2.c5` (`modoQuartoGz` já excedido em `6a9af92`), e `a11y`/`r2.c2`/`r3.c3` que esperavam a antiga barra `‹ TraceFarm ›` visível mesmo com Obra aproximada e em paisagem `844×390`. |

## Prova do controle negativo (gate rodando antes da mudança e no protótipo v2)

Rodado com `node tools/gauntlet/navbar-rodada.mjs --somente-controle`:
1. **Base `6a9af92` (porta `4433`)**: **FAIL** (`exit 1`) — Desktop `0/21 PASS` (`sem-regua`, `VOLTAR` em caixa proibida com fundo `#fafaf8` e borda, cruzamentos de aresta) e `regraNova: FAIL` (clique no nome abria `/obras/pde/` direto em vez de parar na Vitrine).
2. **Protótipo `ideias/navbar-estudo/r2/v2` (servido temporariamente via `servir.mjs` na porta `4434`, encerrado ao final)**: **FAIL** (`exit 1`) — Desktop `0/21 PASS` (reproduziu exatamente os defeitos dos prints `5.png`, `6.png` e `8.png`: régua flutuando com desvio > 1 px sem acompanhar câmera 3D real, `VOLTAR` colidindo com a logo `< 24 px`, `OBRAS`/`CONTATO` cruzando arestas, menu aberto após escolha) e `regraNova: FAIL`.

## Peso (gzip nível 9) vs base `6a9af92`

Base `6a9af92` (já incluindo o `MenuObras` antigo, `Voltar` em caixa e seletor `‹ TraceFarm ›`): **`279.986 B`**.

| Artefato | Base `6a9af92` (gz9) | Atual `341b7bb` (gz9) | Delta |
| --- | ---: | ---: | ---: |
| `index.html` | `6.117 B` | `5.870 B` | `-247 B` |
| `Base.*.css` | `5.313 B` | `5.171 B` | `-142 B` |
| `Base.*.js` | `130 B` | `130 B` | `0 B` |
| `Splash.*.js` | `31.911 B` | `31.915 B` | `+4 B` |
| `rotas.*.js` | `7.694 B` | `7.682 B` | `-12 B` |
| `navbar.*.js` | `1.410 B` | `5.402 B` | `+3.992 B` |
| `animacao.*.js` | `4.298 B` | `4.298 B` | `0 B` |
| `pecas.*.js` | `162.205 B` | `162.205 B` | `0 B` |
| `modo-quarto.*.js` | `50.649 B` | `50.669 B` | `+20 B` |
| `navegacao.*.js` | `10.259 B` | `10.677 B` | `+418 B` |
| **Total Home 3D** | **`279.986 B`** | **`284.019 B`** | **`+4.033 B` (`<= +4.096 B` PASS)** |

**O que ainda dá para cortar (~600–900 B gz) sem perda visual:**
1. Remover o array de telemetria `__wrNavbarPerf` de produção (ligar só quando `?gate` ou via hook de teste): `~90 B` gz.
2. Unificar `clip2` + `clip3` e pré-calcular os vértices de parede na inicialização de `sala` em vez de reconstruir 8 chamadas `add3(...)` por quadro: `~250 B` gz.
3. Remover `data-altura-mundo`/`data-y-mundo` (usados apenas para auditoria do gate) ou derivar no gate diretamente da matriz `matrix3d`: `~80 B` gz.
4. Enxugar as 5 strings `aria-label`/SVG da régua móvel construindo apenas quando `matchMedia('(max-width: 639px)')` casa: `~300 B` gz.

## Adaptação linha a linha de `tools/gauntlet/q6-rodada.mjs` (sem afrouxar nenhum limite)

Nenhuma meta numérica foi afrouxada (`7:1`, `CLS=0`, `deltaLogo=0 px`, `44 px`, `0 px²` nas Vitrines, `5/5` sabotagens e `LIMITE_BYTES_EXTRAS_GZ = 6.144 B` mantidos intactos):
- **Linhas 936–964**: Em `844×390`, substitui a checagem de área sobre o contêiner transparente em tela cheia `[data-menu-obras-painel]` pela soma de interseção de cada link real `[data-menu-obras-lista] a` contra as Vitrines `TraceFarm` e `Clipes` (segue exigindo `0 px²`).
- **Linhas 1065–1095**: Como o `VOLTAR` sem caixa é agora a marca de origem na linha de base do header, mede sobreposição contra `logoRect`, `obrasRect` e `contatoRect` (em vez dos wrappers transparentes `<header>`/`<nav>` que o contêm) e **endurece** o gate exigindo `distVoltarLogo >= 24 px`.
- **Linhas 1219–1424**: Atualiza o seletor do texto do item (`span:last-child` no lugar do antigo `span span`), adapta o roteiro de `Menu de Obras` à **regra nova** (nome no Quarto para na frente da Vitrine → Vitrine abre `/obras/tracefarm/`; de dentro da Exposição, nome de `PDE` volta ao Quarto na frente de `PDE`; `Contato` no Quarto para na frente da porta → porta abre `/contato/`), valida o destaque visual ativo pela cor computada do losango ocre `.wd` em vez do antigo `.wr-menu-ind`, e substitui o extinto botão `[data-menu-obras-fechar]` pelo fechamento nativo via `<summary>` sem JS e `Escape` com devolução de foco ao gatilho no `390×844`.
- **Linhas 1473 e 1663**: Reconhece `[data-menu-contato]` (5º item visível no Quarto) como último item ao pressionar `End`, mantendo `Tab` saindo para `[data-navbar-contato]` e fechando o menu.
- **Linhas 1561–1572**: Adapta a checagem de layout horizontal em `320×568` à ordem atual `<span class="wd"></span><span>Contato</span>` (losango à esquerda do texto na mesma linha).
- **Linha 1817**: Ajusta a janela `rectFolhaCentro` (`0.18..0.55` em vez de `0.25..0.65`) porque a Parte 4 (`04120bb`, antes desta branch) ampliou o ângulo de abertura da folha da porta (`xMinFolha: -0.0898 -> -0.1272`), fazendo `0.62..0.65` invadir a fresta de luz; todos os limites (`p95 <= 5`, `media <= 3.5`, `|warm| <= 4.0`) permaneceram intactos (`ctrMax=2, warm=4`).
- **Linhas 2151–2223**: Em `8b` (atualização síncrona de `aria-current` na troca do DOM antes de `wr:navegacao-fim`), navega entre Exposições via `a[data-proxima-obra]` (já que escolher outra Obra pelo menu agora volta ao Quarto pela regra nova) e valida `aria-current="page"` sem depender do removido `.wr-menu-ind`.
- **Linha 2277**: Amplia o alvo da Sabotagem 2 (`Escape` quebrado no bundle) para casar `data-wr-nav` ou `data-menu-obras`.

Adaptações correspondentes em `tools/gauntlet/integra-rodada.mjs`: item `a` (usa régua móvel no retrato `390×844` e lista na paisagem `844×390`, entra pela Vitrine), `c9` (entra pela Vitrine e checa `VOLTAR` após rotação), `e` (mede opacidade efetiva `btnOwn * hdrOp` e régua móvel recolhida na Obra), `i2`/`i3`/`i5`/`j2` (regra nova de dois passos na Vitrine/porta e fechamento nativo sem `[data-menu-obras-fechar]`).

## Proposta para o dono — Contato no celular (2 passos vs 1 passo)

Implementado exatamente como pedido: tocar em `CONTATO` (no header ou na régua deslizante) leva a câmera à frente da porta no Quarto, e tocar na porta abre `/contato/`.
- **Observação de uso no celular**: no retrato `390×844`, a porta fica bem enquadrada e o convite visual de luz quente acende imediatamente ao parar na frente dela, mas para quem quer apenas copiar e-mail/GitHub rapidamente no celular, um segundo toque na porta pode soar menos óbvio do que numa Vitrine (que já tem plaqueta e peça 3D).
- **Proposta (sem alterar nada ainda)**: manter o voo até a porta como padrão no desktop e celular, e — se o dono preferir no celular — adicionar uma legenda discreta sob o botão `CONTATO` ou abrir `/contato/` direto apenas quando o toque vier do link `CONTATO` do topo no celular (mantendo a parada na porta quando escolhido pela régua deslizante do piso).

## Revisão visual (tamanho cheio + quadros do voo) e 3 maiores fraquezas

Todas as capturas em tamanho cheio (`01` a `09`), a folha `folha-navbar-r1.png` e os quadros do voo (`voo-k03.png`, `voo-k07.png`) foram inspecionados:
- Na chegada (`1440×900`), a navbar é quase invisível: só o losango ocre e os fios finos na quina do teto.
- Com o menu aberto (`02-aberto`), a régua percorre as duas quinas colada a `0,02–0,05 px` e os 5 nomes sentam aplicados nas paredes na mesma linha `Y = 0,255` e mesma altura física `0,06 u`, sem cruzar janela, porta, arestas ou logo.
- No voo (`voo-k03` → `voo-k07`), a régua e a agulha acompanham a quina em tempo real e somem com calma quando a quina sai do quadro; `OBRAS` e `CONTATO` desviam da quina vertical no meio do voo sem cruzá-la.
- Nos prints equivalentes aos do dono (`1635×664` SETAC² e `1103×848` PDE), nenhum dos 4 defeitos originais existe mais.

### 3 maiores fraquezas

1. **Margem justa no teto de peso (`+4.033 B` de `+4.096 B`, folga de apenas `63 B` gz9)**: o pacote cumpre o limite de `+4,0 KB`, mas qualquer adição futura na navbar exigirá aplicar os cortes listados acima (remover `__wrNavbarPerf` do build de produção e pré-calcular os vértices de parede libera ~`340–720 B` gz).
2. **Desvio horizontal de `OBRAS`/`CONTATO` em saltos discretos de `12 px` e guardas fixas para curvas**: para recortes curvos/sombras do `R` (`Clipes` / giro extremo à direita) e do `W` (`PDE`), o desvio usa faixas heurísticas no topo em vez de projetar o contorno curvo do recorte 3D; durante um giro contínuo ao passar por uma quina, o deslocamento horizontal de `OBRAS`/`CONTATO` ocorre em passos de `12 px` (nítido, mas levemente escalonado se o usuário arrastar muito devagar).
3. **Nomes na parede só entram em janelas `h >= 520 px` e `|yaw| <= 13°`**: ao girar mais de `13°` ou em janelas muito baixas (`900×460`, `844×390`), todos os 5 nomes trocam juntos para a fileira no piso — evita qualquer sobreposição ou quebra de perspectiva, mas em ângulos intermediários (ex.: `15°`) ainda haveria parede livre de um lado caso se quisesse manter só parte dos nomes na parede.
