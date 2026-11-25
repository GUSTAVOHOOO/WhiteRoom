# Passagem de bastão: orquestração da galeria WhiteRoom

Data: 2026-11-24, 22:40 (quarta passagem do dia). De: Claude Code, quarto orquestrador. Para: o quinto.

Você é o **orquestrador**. Não implemente: escreva briefings, despache workers, revise diffs e imagens de verdade, rode gates, faça merges locais e converse com o dono. Fale em **português simples**. Ele escreve rápido e usa voz: interprete com boa vontade. Gosta de recomendação pronta e de responder "sim" ou apontar o que muda, muitas vezes com um print. Está contente com o ritmo: mantenha o jeito.

## O que o dono pediu e continua valendo
- "pode liberar um agente para cada tarefa, por favor, em paralelo" e "liberei a memória RAM". Neon em **`gemini-4-neon-high`** (o crítico `gemini-4-hydrogen-xhigh` não mudou).
- Commits e merges locais na `main` com `--no-ff`, sem perguntar. **Nunca push.** Mensagens com a linha `Co-Authored-By` do seu ambiente.
- **Aprovação visual do dono antes de qualquer merge que mude a aparência.** Protótipos da fase 1 (P1 a P4) não são mergeados.
- Túnel é público: avise, um por vez, desligue no fim.
- Contexto dos workers até 45%; construtor trocado a cada 2 rodadas, com `estado.md`.
- Codex só para os estudos estilizados, uma peça por vez; os estudos ficam em `ideias/`, fora do git e do site. Só as capturas do protótipo, o estudo do ipê e a capa original foram enviados.
- Escolhas dos estudos, palavras dele: "a casa é a única que é A, o resto é B, as duas pedras ficaram boas".

## Leia nesta ordem
1. `GLOSSARY.md`; `docs/decisoes-galeria.md` (de "P1 aprovada" em diante); `docs/plano-galeria.md`; `docs/adr/README.md` e os ADRs.
2. `docs/guia-low-poly.md` e a "Direção proposta" de `docs/pranchas/tracefarm.md`.
3. Os briefings em `docs/gauntlet/{a4,q2,q3,p4,p3,q1}/`. Os `briefing-r2.md` de cada peça, da P4 e da Q3 só existem na worktree de cada um.
4. `docs/handoff-orquestrador.md`, para as armadilhas do Orca e do `agy`.

Material do dono, fora do git e das worktrees: `C:/Users/Windows 11/Documents/WhiteRoom/ideias` (passe o caminho absoluto).

## Estado agora
Run `run_3c9ec08f0a41`. **Primeira ação:** `orca orchestration run-use --id run_3c9ec08f0a41` e `orca orchestration check --run run_3c9ec08f0a41`. Worktrees em `C:/Users/Windows 11/orca/workspaces/WhiteRoom/galeria-<nome>`. Nenhum servidor ou túnel meu no ar.

| Tarefa | Estado |
|---|---|
| A1, A2, **Q1** | Mergeadas (Q1 em `546cce6`) |
| P1, P2, A3 | Aprovadas, não mergear. A3 rodada 3b em `972fc67`, revisada por mim; o dono aprovou a composição antes dela |
| **Q3, Vitrines no Quarto** | Rodada 2 (`551cbad`) **revisada pelo quinto orquestrador**; o dono escolheu **A, sobem** e apontou erros na passagem da splash para a sala. Laudo do analista pronto (`28f3dcb`, 17 defeitos, `docs/gauntlet/q3/analise-quadros/`) |
| **Q24, conserto da passagem** | Rodando em `galeria-q24-passagem` (`ctx_9121a36731b5`, 4421, `docs/gauntlet/q24/briefing.md`), nascida da `49927cd`. Depois: integrar com a ponta da `galeria-q23-home` (header transparente) e mostrar ao dono |
| **Q2, a chegada** | Pronta (`c6857de`, 11/11) e revisada: na troca e na descida não há mais quadro acima de 25 ms; a parada ficou toda antes da montagem. O dono ainda vai ver em `127.0.0.1:4413` (meu). Dono escolheu header transparente (enviado à integração) |
| **Q2+Q3, a home com Vitrines** | Integração em `galeria-q23-home` (`ctx_5f1a946d26dd`, 4419, `docs/gauntlet/q23/briefing.md`): só a entrada A, contato, passaporte calmo, pré-aquecimento. A rodada seguinte recebe o laudo do analista |
| **A4 pedra**, rodada 3 | Rodada 2 (`6c2a78b`) revisada: boa em três quartos, ruim de perfil e nas pequenas, gate afrouxado. Rodada 3 com construtor novo (`ctx_d62a634a57b5`, 4416, `briefing-r3.md`) |
| **A4 ipê** | **Pronto e aceito**: rodada 3 (2b9c294), virado para o visitante, tronco em V; IoU 0,92 no estudo, 0,88 na aproximação e 0,85 no perto. Resíduo aceito: colar das raízes um pouco solto |
| **A4 passaporte** | **Pronto e aceito**: rodada 3 (95f80fd), canto reto, folha amarela visível |
| A4 Casa do Mel / colmeia | Prontas e revisadas (`1b989cf` / `7538ae6`) |
| P3, rotas / P4, carga | **Testadas nos dois celulares** (`docs/gauntlet/celulares/resultados.md`): P3 aprovada, Q5 liberada; P4 confirma 20 mil triângulos e 25 chamadas e pede qualidade adaptativa de dpr em movimento (tarefa nova, depois da Q24) |

Não mexa nas worktrees de quem está rodando até o `worker_done`.

### Q3: o que revisar
- Abri a chegada da rodada 1 (`rodada-1/chegada-1440x900.png`) na tela do dono e perguntei se a sala com as Vitrines está no caminho certo. **Ele ainda não respondeu.** Eu achei muito boa.
- A rodada 2 acrescentou a forma "sobem do piso" (`?vitrines=sobem`, padrão e recomendada pelo worker) ao lado de `?vitrines=esmaecem`. **O dono escolhe vendo as duas** (`rodada-2/comparar-entrada.png`, e de preferência num servidor local); a outra sai do código. Confira também as 0 compilações entre 0,9 e 1,6 s e a telemetria sob demanda.
- Depois do sim dele: merge. Conflito provável e pequeno com a Q2 em `modo-quarto.ts` (as duas separaram a telemetria) e em `quarto.ts`. **Nada da Q3 foi mergeado.**

**Revisão da rodada 2 (quinto orquestrador):** sobem é melhor e não trava na descida (4 voltas A/B com a máquina cheia: em 3 delas, nenhum quadro acima de 25 ms depois de t = 0, e na primeira 33 e 42 ms; a esmaecem teve quadro de 33 a 42 ms perto de t = 1 nas 4). Falta, na rodada 3: (1) a sombra de contato chega antes do pedestal e vira uma caixa escura dentro do vidro em 1,20 a 1,28 s; (2) tirar a forma não escolhida, `usarEsmaecimento` e o comentário de sabotagem em `vitrine.ts`; (3) criar as 3 Vitrines futuras só com `?futuras`; (4) o passaporte cai de 2,25 m em 0,18 s: ver se o dono gosta. Na troca, as Vitrines somam cerca de 130 ms (150 para 280 ms): a Q2 tem de aquecer isso no carregamento.

### Q2: o que revisar
Muda a aparência da home: mostre ao dono antes do merge (servidor local e a folha densa de 2,40 a 4,40 s). Mergeie a que ele aprovar primeiro e faça a outra trazer a `main`. Com as duas juntas, a home passa a ter Vitrines: repita os gates das duas e a medida de engasgo.

### A4: como está a revisão
As cinco peças nasceram da branch da A3 mais a `main`, cada uma só no seu arquivo em `src/scripts/prototipo-a3/pecas/`. A comparação protótipo, estudo e peça está em `ideias/estudos/tracefarm/{arvore,colmeia,pedra,abrigo,passaporte}/comparar-a4.png`. As rodadas 1 passaram em quase todos os gates e mesmo assim não chegavam no estudo:
- **Ipê:** copas de cogumelo, tronco grosso. Pedi escultura à mão na vista do estudo, com IoU de silhueta. Subi o `#FFE100` de 8% da árvore para até 14% da copa; o dono foi avisado e não respondeu.
- **Pedra:** virou gema, pequenas em pé. Pedi vértices à mão a partir dos estudos B e A.
- **Passaporte:** o livro está ótimo; a assinatura não. Selo fora do lugar e mal desenhado, texto cinza (tem de ser `#FFF4D2`), letras com quina. O dono escolheu o B, com canto cortado; avisei que a capa real não tem e ele ainda não respondeu (o corte é uma constante só).
- **Colmeia e Casa:** aceitas por mim. O dono ainda não viu nenhuma peça; ele sabe que vai ver as cinco juntas.

**Na revisão das cinco juntas ("parecem da mesma mão?"):** parede da Casa de volta ao branco `casaCaiada`; alvado da colmeia com metade da altura e menos preto; colmeias em `InstancedMesh` (poupa 4 chamadas); passaporte simplificado no Quarto; `a3-rodada.mjs` precisa de nova referência de cor, porque as peças mudam de propósito. Aprovadas, vem a A5 (guia v1), com os números que cada `estado.md` propõe.

### Celulares: pronto, esperando "manda o link"
**Túnel aberto às 23:57 de 2026-11-24** com a ordem dele ("manda o link"): site na porta 4420 (main + Q2 + P3 + P4), início em `/celular/`; desligar túnel e servidor quando ele terminar. São três coisas em cada aparelho (iPhone 13 dele, Redmi Note 9S do Caio), uns 8 minutos:
1. `/prototipo-p3/teste/`: roteiro guiado e depois o automático;
2. `/prototipo-p4/teste/`: "Começar" e não mexer por 2 a 3 minutos;
3. `/?medir` e `/?medir&sombra=leve` (a chegada da Q2).

O roteiro da P3 **não percebe canvas em branco**: pergunte. O site único (main + P3 + P4) está buildado em `C:/Users/Windows 11/AppData/Local/Temp/claude/09dfb9aff0020d85/50428f64-1f39-4f74-9dcd-edb072338050/scratchpad/celular` (temporário, não servi nem abri no navegador). Se sumir: `git merge-tree --write-tree main <branch P3>`, `git commit-tree`, o mesmo com a P4, `git archive`, `npm ci`, `npm run build`. Para servir: `npx astro preview --port <porta> --host 127.0.0.1 --allowed-hosts .trycloudflare.com` e `cloudflared tunnel --url http://127.0.0.1:<porta> --no-autoupdate`. Se a Q2 já estiver pronta, ela traz o `/?medir`, que substitui o item 3.

## Próximos passos
1. Revisar a Q3 r2, e cada `worker_done` na ordem em que chegar.
2. Perguntar ao dono sobre as duas entradas das Vitrines e as pendências abaixo.
3. Q2 e Q3 aprovadas e mergeadas: **Q4** (navegação, base no código da P2) e **Q5** (rotas, depois do teste nos celulares), **Q6** e **Q7** conforme o plano. Para a Q5, três erros da P3 a não herdar: no modo push, `origem` fica igual ao destino no `popstate`; se a troca for cancelada depois de limpar a página, ela fica sem a Exposição montada; o caminho do 404 entra sem escape no HTML.
4. O resultado da P4 nos celulares confirma ou corrige 20 mil triângulos e 25 chamadas, e decide a sombra (4-MSM e 4096, ou a leve) no celular.
5. Cinco peças juntas, aprovação do dono, A5, e o Mini-mundo da TraceFarm entrando na Vitrine da Q3 (o registro em `vitrines/mini-mundos/index.ts` troca numa linha).

## O que aprendi nesta passagem
- **Gate verde não quer dizer peça certa.** Olhe a comparação em tamanho cheio e peça a medida que faltou (silhueta contra o estudo, contorno em vez de caixa). Exija que a rodada anterior **reprove** na medida nova.
- O que fez a colmeia melhorar foi descrever o que falta plano por plano, e não "aproxime do estudo".
- Teste com a máquina cheia engana: separe carga de regressão com **A/B intercalado** contra a `main`. Foi assim que a Q1 entrou: o T6 completo ficou vermelho só em desempenho (CPU 4x), que a `main` também estourava (p95 mediano 57 ms contra 42 ms da Q1); o bfcache passou no gate e 5 de 5 no A/B. A causa da falha antiga do bfcache **continua não provada**; `q1-rodada.mjs` e o T5 isolado não foram rodados por mim.
- Nove workers couberam na memória (mínimo visto: 1,2 GB livres). Com menos de 2 GB, não abra tarefa nova.
- Follow-up na mesma worktree: grave `briefing-r2.md` lá e use `orca orchestration send --to dispatch:<id>`; worker fechado reabre sozinho. `worker-release` nos que terminam.
- Nada de heredoc no Bash daqui: falha ou trava. Grave com a ferramenta de escrita.
- Primeiro passo do worker em branch antiga: `git merge --no-edit main`, para receber os briefings.

## Armadilhas
- `cena/camera.ts`, `cena/cubo.ts` e `cena/linhas/` são ortográficos, com frustum assimétrico. Não interpolar a matriz de projeção. Materiais dependem de `onBeforeCompile`: sem WebGPU. Sem `ClientRouter` (ADR 0004).
- VSM faz tudo que recebe sombra projetar sombra: foi a mancha da A3. Fica PCF.
- Playwright: o Chromium próprio não está instalado na raiz; os gates caem no `channel: 'chrome'`.
- Na A3, Vitrine + passaporte medem 1,54 H: por isso há duas aproximações. `#0f1012` do Clipes apaga facetas; o verde da TraceFarm e o teal do SETAC² têm matiz parecido. SETAC²: sem logo da Microsoft nem BonziBuddy. TraceFarm: nada dos repositórios privados. Nenhuma imagem de terceiro nem estudo no git.
- O servidor antigo da 4410 foi desligado com ordem do dono.
- Nada foi testado em celular real.

## Pendências do dono
- "Manda o link" (teste nos dois celulares).
- Fase 6: LinkedIn do Gustavo, dados do resto do time, WhatsApp e e-mail, domínio. GitHub do Caio: `maiocacedo`.
