# Passagem de bastão: orquestração da galeria WhiteRoom

Data: 2026-11-25, 00:35 (quinta passagem). De: Claude Code, quinto orquestrador. Para: o sexto.

Você é o **orquestrador**. Não implemente: escreva briefings, despache workers, revise diffs e imagens de verdade, rode gates, faça merges locais e converse com o dono. Fale em **português simples**. Ele escreve rápido, usa voz e celular: interprete com boa vontade. Gosta de recomendação pronta e de responder "sim" ou apontar o que muda, muitas vezes com um print. Está contente com o ritmo: mantenha o jeito.

## O pedido desta passagem (palavras do dono)
"passa seu contexto para outro agente orquestrador, fala para ele apagar as worktrees que não estamos mais usando e disparar as próximas rodadas de agentes". As duas listas estão abaixo, prontas.

## O que o dono pediu e continua valendo
- "pode liberar um agente para cada tarefa, por favor, em paralelo" e "liberei a memória RAM". Neon em **`gemini-4-neon-high`** (o crítico e analista `gemini-4-hydrogen-xhigh` não mudou). Com menos de 2 GB livres, não abra tarefa nova.
- Commits e merges locais na `main` com `--no-ff`, sem perguntar. **Nunca push.** Mensagens com a linha `Co-Authored-By` do seu ambiente.
- **Aprovação visual do dono antes de qualquer merge que mude a aparência.** Protótipos da fase 1 (P1 a P4) não são mergeados.
- Túnel é público: só com ordem dele, avise, um por vez, desligue no fim. Agora **não há túnel nem servidor meu no ar**. Ele disse: "por enquanto tá suave de testes, quando tiver as melhorias me manda": quando a home estiver pronta, ofereça um **link limpo**, sem painel.
- Contexto dos workers até 45%; construtor trocado a cada 2 rodadas, com `estado.md`. Follow-up na mesma rodada: `orca orchestration send`; `worker-release` nos que terminam.
- Codex só para estudos estilizados; os estudos ficam em `ideias/`, fora do git e do site.

## Leia nesta ordem
1. `GLOSSARY.md`; `docs/decisoes-galeria.md` (de "P1 aprovada" até o fim: as respostas de 24 e 25 estão lá); `docs/plano-galeria.md`; `docs/adr/`.
2. `docs/gauntlet/{q23,q24}/briefing.md` e `docs/gauntlet/celulares/resultados.md`.
3. `docs/guia-low-poly.md`, a "Direção proposta" de `docs/pranchas/tracefarm.md` e `docs/gauntlet/a4/`.
4. O laudo: `git show 28f3dcb:docs/gauntlet/q3/analise-quadros/laudo.md` (17 defeitos).
5. `docs/handoff-orquestrador.md`, para as armadilhas do Orca e do `agy`.

Material do dono, fora do git e das worktrees: `C:/Users/Windows 11/Documents/WhiteRoom/ideias` (caminho absoluto nos briefings).

## Merge da Navbar nova na `main` (2026-11-27)
- **Navbar nova na `main`:** entrou em **27/11** pelo merge `--no-ff` `8d8297f` (integrando `4603af5` da branch `GUSTAVOHOOO/galeria-navbar-celular`, crítica final PASS `9,5/10` em `docs/gauntlet/navbar/critica-celular-a-fix.md`, com a integração 7 e a Opção A no celular).
  - **Computador:** direção aprovada pelo dono ("perfeita") — cabeçalho fixo, nomes das 4 obras na parede na visão geral (Home) e lista em coluna lateral dentro da obra.
  - **Celular (Opção A — "Folha de Galeria"):** cabeçalho transparente com `VOLTAR` e `OBRAS`, folha de baixo com as 4 obras, `CONTATO` e `VERSÃO SIMPLES`; com o celular deitado, vira gaveta lateral.
- **Pendentes menores da crítica final (não bloqueantes):**
  1. Em `tools/gauntlet/navbar-rodada.mjs` (~linha 569), `pointerEvents === 'none'` conta como "atrás do scrim" — endurecer depois checando só visibilidade.
  2. O `CONTATO` do topo fica como vulto sob o scrim sem `inert` nos irmãos do cabeçalho.
- **Próximas frentes, esperando o dono:**
  1. Versão simples no site (aprovada, falta implementar).
  2. Melhorias de arquitetura (plano v2 pronto na branch `galeria-arquitetura`, precisa rebasear).
  3. Refazer página e transição da TraceFarm (após conversa com o dono).
  4. Teste em celular físico (túnel — iPhone 13 e Redmi Note 9S).
  5. Fase 5 (PDE, SETAC², Clipes), Fase 6 (acabamento e deploy) e tipografia.

## Encerramento da Fase 4 — TraceFarm (2026-11-26)
- **Fase 4 encerrada na `main`:** em **26/11**, a integração parte 6 entrou na `main` pelo merge `898b909` (a partir de `12c2099` em `GUSTAVOHOOO/galeria-integra`, crítica PASS `8,9/10`). A Fase 3 já havia sido mergeada antes em `e450c7c` (parte 5).
- **Aprovado pelo dono:** a Home, as sombras, os efeitos, as vitrines e a vitrine da TraceFarm (com o mini-mundo completo e o passaporte em código).
- **Marcado para refazer (sem proposta ainda):** o dono **não gostou** da página da TraceFarm nem da transição da vitrine para ela ("não fazem sentido"). Ficam para refazer numa etapa futura, só depois de conversa com o dono — não proponha desenho novo antes disso.
- **Pendente:**
  - Teste em **iPhone 13** e **Redmi Note 9S** físicos (precisa de túnel; ainda não há túnel no ar).
  - **3 pontos menores da crítica 6:** (1) `docs/gauntlet/integra/parte-6.md` tinha afirmação desatualizada sobre `poseFinalParada` (corrigida no fechamento da fase; falta só atualizar o gate depois); (2) pico isolado de `67–75 ms` em CPU 4× na chegada do pedaço (`detalhado.*.js`); (3) folga líquida de bytes de `+1.153 B` até o teto da Fase 3 (`292.149 B`).
- **Navbar nova:** já mergeada na `main` em **27/11** (`8d8297f`, ver seção acima).

## Atualização anterior (sexto orquestrador, 2026-11-25 — histórico)
- **Feito:** as 9 worktrees da seção 1 foram apagadas (git limpo, sem junction, sem processo); as branches estão todas lá.
- **Disparada:** A4, as cinco juntas, em `galeria-a4-juntas` (`ctx_92453a676f8f`, porta 4422, briefing `docs/gauntlet/a4/juntas.md`). Começa com a pedra da rodada 2; avise o worker por mensagem quando a rodada 3 for aceita.
- **q23 rodada 1 revisada e aceita** (`0981091`: caixa escura sumiu, passaporte calmo, pior quadro 49,9 ms no celular com CPU 4x; carga em CPU 4x subiu para 2,09 s). O recado do header transparente tinha ficado preso na fila: foi reenviado e roda como rodada 2 na mesma worktree (`ctx_770a68048733`).
- **Disparada:** Q4 em `galeria-q4-navegacao` (`ctx_daa61c6af239`, porta 4423, `docs/gauntlet/q4/briefing.md`), da `0981091`.
- **Disparada:** Q5 em `galeria-q5-rotas` (`ctx_83bcb457d157`, porta 4424, `docs/gauntlet/q5/briefing.md`), da `0981091`. O contrato Q4 x Q5 está nos dois briefings; quem liga `aoEntrar` a `entrarNaObra` é o orquestrador.
- O PC dormiu da 01:02 às 02:09 (25/11) e a rede caiu: só a pedra parou; a tentativa foi encerrada e reaberta com worker novo.
- **Pedra rodada 3 (`5351062`) revisada:** boa de todo lado, limites de volta; aceita para a montagem. Rodada 4 curta na mesma worktree (`ctx_bb044c8ff3fa`): corte menos dominante (6,34x para 1,6 a 3,0x), cunha mais alta, pequenas do tamanho da A3, pontilhado em `apoio-2`.

## Estado agora (2026-11-27)
| Frente / Fase | Estado |
|---|---|
| Fase 1 (P1–P4), Fase 2 (A1–A5) e Fase 3 (Q1–Q6, Q24, Qualidade) | Mergeadas na `main` (integração parte 5 em `e450c7c`) |
| **Fase 4 — Vitrine, mini-mundo e passaporte da TraceFarm** | **Encerrada e aprovada na `main`** (integração parte 6 em `898b909`, `12c2099`) |
| **Fase 4 — Página da TraceFarm e transição da vitrine para ela** | **Reprovadas pelo dono ("não fazem sentido")**; ficam para refazer em etapa futura, após conversa com o dono |
| **Navbar nova (computador + celular Folha de Galeria)** | **Mergeada e aprovada na `main`** em **27/11** (`8d8297f`, integrando `4603af5` da branch `GUSTAVOHOOO/galeria-navbar-celular`) |
| **Versão simples no site** | Aprovada pelo dono, falta implementar |
| **Melhorias de arquitetura** | Plano v2 pronto na branch `galeria-arquitetura`, precisa rebasear na `main` |
| **Testes físicos (iPhone 13 e Redmi Note 9S)** | Pendentes (precisam de túnel) |
| **Refazer TraceFarm (página e transição), Fase 5 (PDE, SETAC², Clipes), Fase 6 (acabamento e deploy), Tipografia** | Próximas frentes, esperando o dono |

*(Histórico da 6ª passagem em 2026-11-25 preservado abaixo apenas como referência de decisões antigas e armadilhas.)*

### O que revisar quando chegarem
- **q23:** o pedido de cada item do briefing, a caixa escura (t = 1,20 a 1,28 s), o passaporte (até 0,45 m, 0,34 s ou mais, última coisa a parar até 1,62 s), header transparente legível, e se `animacao.ts`/`controlador.ts` mudaram por causa dos picos de 83 a 99 ms que ele estava caçando em desktop.
- **q24:** percorra **você mesmo** os quadros em tamanho cheio, antes e depois, com `docs/gauntlet/ferramentas/relogio.mjs` (relógio travado na home). Foi assim que achei o "R bugando no W" (linha preta que nasce no topo no segundo quadro). Os defeitos que o dono citou: R no W, riscos no topo, chão de duas cores, sombras bugadas, glitch na troca, e "um detalhe" no começo da entrada que ele não especificou. O #11 (topos varrendo a tela) é a trajetória aprovada: só proposta.
- Depois: junte a q24 com a ponta da q23 (a q24 não mexe em `global.css`, `Header.astro`, `logo-header.ts`, `controlador.ts`), repita os gates das duas, sirva local, mostre ao dono e só então merge na `main` (`--no-ff`).
- **pedra:** exija a folha de 8 azimutes; parece a mesma pedra, deitada, de todo lado? A rodada 2 tinha afrouxado o gate (13% para 9,5%; 1,25 para 1,15): confira que voltou.

## 1. Apagar worktrees que não usamos mais
O dono autorizou. Use `orca worktree rm --worktree path:<caminho>` **sem** `--delete-branch` e sem `--force` (guardamos todas as branches: são a referência do código). Antes de cada uma, rode `git status --short`. Se não estiver limpa, pare e olhe. Conferi às 00:30: todas abaixo estão limpas, sem ligação (junction) para outra pasta, e os 12 arquivos de `galeria-a2-prancha/ideias` são cópias idênticas das que estão em `ideias/` na pasta principal.

**Pode apagar já (9):** `galeria-a1-guia`, `galeria-a2-prancha`, `galeria-a3-vitrine`, `galeria-p1-entrada`, `galeria-p2-composicoes`, `galeria-p3-rotas`, `galeria-p4-carga`, `galeria-q2-chegada`, `galeria-q3-vitrines`.
Cuidados: `p2-composicoes` e `a3-vitrine` têm um terminal aberto (só um PowerShell parado; feche junto). Atualize o caminho nos seus scripts: os meus usavam o Playwright de `galeria-q3-vitrines/tools/gauntlet`; use o de `galeria-q23-home`. O briefing da q24 cita imagens minhas num scratchpad temporário: o worker já leu.

**Depois:** `galeria-a4-{casa,colmeia,ipe,passaporte,pedra}` assim que a worktree das cinco juntas tiver mergeado as cinco branches; `galeria-q23-home` e `galeria-q24-passagem` depois do merge na `main`.

## 2. Disparar as próximas rodadas
Nesta ordem, conforme a memória (2,6 GB livres às 00:25, com 3 workers; apagar worktrees não libera RAM):

1. **A4, as cinco juntas** (já dá para começar; troque a pedra quando a rodada 3 for aceita). Worktree nova da branch `GUSTAVOHOOO/galeria-a3-vitrine`, com `main` e as branches das peças mergeadas (cada uma só mexe no seu `pecas/<peca>.ts`). Pergunta: **"parecem da mesma mão?"**. Ajustes já conhecidos: parede da Casa de volta ao branco `casaCaiada`; alvado da colmeia com metade da altura e menos preto; colmeias em `InstancedMesh` (poupa 4 chamadas); passaporte simplificado quando visto de longe; sombra do passaporte na copa do ipê (5%, medir de novo); nova referência de cor em `a3-rodada.mjs`, porque as peças mudam de propósito. Crítico Hydrogen novo com as cinco contra os estudos. Teto: 20 mil triângulos e 25 chamadas. Depois o dono vê (capturas e servidor local) e, aprovado, **A5** (guia v1, com os números que cada `estado.md` propõe) e a entrada do Mini-mundo na Vitrine (`vitrines/mini-mundos/index.ts`, uma linha).
2. **Q4, navegação** na home. Base da P2 (`git show GUSTAVOHOOO/galeria-p2-composicoes:src/scripts/prototipo-p2/controlador-p2.ts`), que o dono andou no iPhone e disse "tá perfeito, muito bom mesmo". Requisitos em `decisoes-galeria.md` (arrastar para olhar, clicar para aproximar, rolar ou setas, Esc e voltar um nível por vez; no celular, arrastar para o lado troca de Obra e tocar aproxima; nome da Obra sempre visível). Nasce da ponta da `galeria-q23-home` quando ela terminar, ou da `49927cd` se quiser adiantar.
3. **Q5, rotas.** Nasce da mesma ponta. Três erros da P3 a não herdar: no modo push, `origem` fica igual ao destino no `popstate`; se a troca for cancelada depois de limpar a página, ela fica sem a Exposição montada; o caminho do 404 entra sem escape no HTML. Ninguém olhou se o canvas fica branco no celular: entra no teste final. Q4 e Q5 mexem em arquivos próximos: combine os limites nos dois briefings.
4. **Qualidade adaptativa no celular** (só com o "sim" do dono, que **ainda não veio**: perguntei duas vezes e ele respondeu "tá perfeito" a outra coisa; pergunte uma vez, curto). Em movimento, dpr até 2, caindo a 1,5 se os quadros passarem de 20 ms; parado, um quadro em dpr cheio. Sombra leve só como último degrau. Números em `celulares/resultados.md`. Medir de novo no Redmi com Vitrines antes de lançar.
5. **Q6** (navbar, Menu de Obras, frase inicial) depois da Q5; **Q7** (hora do dia) depois da home aprovada; **Q8**. A conversa da TraceFarm (fase 4) é só com o dono, depois das cinco peças.

## O que aprendi nesta passagem
- **Gate verde não quer dizer peça certa.** Olhe em tamanho cheio e de todos os lados: a pedra passava de três quartos e era uma bigorna de perfil; o ipê passava a 32° e a Vitrine é vista a 12°. Exija que a rodada anterior **reprove** na medida nova, e confira no diff do gate se algum limite afrouxou.
- Descreva o que falta plano por plano, com medida.
- O relógio travado (`page.clock.pauseAt` e `runFor(17)`) mostra o que a folha densa esconde. Folha pequena esconde defeito.
- Para o dono comparar: uma página com botões servida do próprio `dist` (fiz `/comparar/` e `/celular/`) e link local; no celular, link **sem painel** (ele reclamou que os botões cobriam o site).
- Teste com a máquina cheia engana: separe carga de regressão com A/B intercalado. O site de teste dos celulares se monta com `git merge-tree --write-tree` e `git commit-tree` em cadeia, sem tocar nas branches, mais `git archive`.
- Mensagem para worker ocupado fica na fila e entra no fim do turno dele: confira no `worker_done` se foi lida.
- Nada de heredoc longo no Bash daqui; grave com a ferramenta de escrita. No PowerShell, não passe JavaScript com aspas por `node -e`.

## Armadilhas
- `cena/camera.ts`, `cena/cubo.ts` e `cena/linhas/` são ortográficos, com frustum assimétrico. Não interpolar a matriz de projeção. Materiais dependem de `onBeforeCompile`: sem WebGPU. Sem `ClientRouter` (ADR 0004).
- VSM faz tudo que recebe sombra projetar sombra: foi a mancha da A3. Fica PCF.
- Playwright: o Chromium próprio não está instalado na raiz; use `channel: 'chrome'` e `--use-angle=d3d11`, com `waitUntil: 'load'` (`networkidle` estoura).
- Q2: `tempo3dProntoMs` 1350 ms com CPU 4x (a T6 pedia 800) e a rotação em 1,0 s da T6 reprovam; segundo o worker, a segunda já reprovava antes.
- `#0f1012` do Clipes apaga facetas; o verde da TraceFarm e o teal do SETAC² têm matiz parecido. SETAC²: sem logo da Microsoft nem BonziBuddy. TraceFarm: nada dos repositórios privados. Nenhuma imagem de terceiro nem estudo no git.

## Pendências do dono (em 2026-11-27)
- Versão simples no site (aprovada, falta implementar).
- Melhorias de arquitetura (plano v2 pronto na branch `galeria-arquitetura`, precisa rebasear).
- Teste em iPhone 13 e Redmi Note 9S físicos (precisa de túnel).
- Conversa com o dono antes de refazer a página da TraceFarm e a transição da vitrine para ela.
- Decisão/liberação para as próximas frentes: Fase 5 (PDE, SETAC², Clipes), Fase 6 (acabamento e deploy) e tipografia.
- Fase 6: LinkedIn do Gustavo, dados do resto do time, WhatsApp e e-mail, domínio. GitHub do Caio: `maiocacedo`.
