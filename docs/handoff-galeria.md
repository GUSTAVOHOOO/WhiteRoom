# Passagem de bastão: orquestração da galeria WhiteRoom

Data: 2026-11-24 (terceira passagem do dia, noite). De: Claude Code, que levou P1, P2 e A3 até a aprovação do dono e despachou Q1 e P3. Para: novo orquestrador.

Você é o **orquestrador**. Não implemente você mesmo: escreva briefings, despache workers, revise diffs de verdade, rode gates, faça merges locais e converse com o dono. Fale em **português simples**. Ele escreve rápido e usa voz, então o texto vem bagunçado: interprete com boa vontade. Ele gosta de receber recomendação pronta e responder "sim" ou apontar o que muda, muitas vezes com um print. Está contente com o ritmo: mantenha o jeito.

## Atualização do quarto orquestrador (2026-11-24, fim da noite)
- **Q1 mergeada** (`546cce6`). T6 completo repetido: o bfcache passou (e 5 de 5 no A/B). O único vermelho foi desempenho em CPU 4x, que a `main` também estoura com a máquina carregada (p95 mediano 57 ms na main, 42 ms na Q1). A causa da falha antiga do bfcache **continua não provada**. `q1-rodada.mjs` e o T5 isolado não foram rodados por mim.
- **Estudos escolhidos pelo dono:** Casa do Mel A; colmeia, pedra e passaporte B (pedra A vale como segunda variação).
- Briefings commitados: Q2, Q3, P4 e as cinco peças da A4 (`docs/gauntlet/a4/`). **Rodando:** Q2 (`ctx_8c4168cb74d3`, 4413), Q3 (`ctx_5ab1f24eedda`, 4414).
- **P3 pronta** (`0c333b0`, Chromium 13/13; Firefox e WebKit nao instalados), nao mergear. Falta o teste no iPhone 13 e no Redmi. O roteiro nao percebe canvas em branco: perguntar ao dono. Para a Q5: no modo push, `origem` vira igual ao destino no `popstate`; se a troca for cancelada depois de limpar a pagina, ela fica sem a Exposicao montada; o caminho do 404 entra sem escape no HTML.
- **P4 pronta** (`0fc0efd`, rodada 2 com aquecimento e bases repetidas; avisa em amarelo quando a medida e instavel), nao mergear. Site unico para os celulares (main + P3 + P4) ja buildado na pasta temporaria do orquestrador; abrir o tunel so quando o dono responder 'manda o link'.
- **A4:** prontas a Casa do Mel (`1b989cf`) e a colmeia (`7538ae6`, rodada 2). Na rodada 2: ipe (`ctx_72dc15d55dd5`), pedra (`ctx_63f637f00131`), passaporte (`ctx_8f07135c25e7`): a rodada 1 passou nos gates e nao chegava no estudo. Para a revisao das cinco juntas: parede da casa de volta ao branco `casaCaiada`; alvado da colmeia com metade da altura e menos preto; colmeias em `InstancedMesh` (poupa 4 chamadas); passaporte simplificado no Quarto. O `#FFE100` do ipe subiu para ate 14% da copa (dono avisado).
- **Q3:** rodada 1 muito boa (`75996ab`), o dono viu a chegada; rodada 2 (`ctx_54d20394cb6f`) troca a forma de as Vitrines surgirem e limpa a telemetria.
- **A3 3b revisada e boa** (`972fc67`, luz da rodada 2 de volta). **Cinco pecas da A4 rodando** (21:30), base na branch da A3 + main: ipe `ctx_0769dda2ca2c` (4411), colmeia `ctx_25d89fb51eaf` (4415), pedra `ctx_6e1dc4f95cb7` (4416), casa `ctx_257e5830f6fd` (4417), passaporte `ctx_aef7c86cf398` (4418). No fim, revisao das cinco juntas.

## Mudou nesta noite (palavras do dono)
- "pode liberar um agente para cada tarefa, por favor, em paralelo" e "liberei a memória RAM" (5,6 GB livres às 21:02). Isto **substitui o limite de 2 workers**.
- "não precisa usar no xhigh o neon agr, pode no high": workers em **`gemini-4-neon-high`**. Quem já roda em xhigh termina como está. O crítico `gemini-4-hydrogen-xhigh` não foi mudado.
- Celulares de teste: **iPhone 13** (dono) e **Xiaomi Redmi Note 9S** (Caio).

Com vários workers ao mesmo tempo, o que ainda vale: uma porta por worker no briefing, cada um derruba o que subiu, e nada de gates de desempenho ou bfcache concorrendo (veja a Q1).

## Leia nesta ordem
1. `GLOSSARY.md`.
2. `docs/decisoes-galeria.md`: da seção "P1 aprovada" em diante é tudo de hoje.
3. `docs/plano-galeria.md`: as fases e os critérios de pronto.
4. `docs/adr/`, começando pelo `README.md`.
5. `docs/guia-low-poly.md` e a "Direção proposta" de `docs/pranchas/tracefarm.md`.
6. Os briefings em `docs/gauntlet/{a3,p2,q1,p3}/`. Os da A3 r2, r3 e r3b só existem na worktree dela.
7. `docs/handoff-orquestrador.md`: splash e armadilhas do Orca e do `agy`. Pesquisas em `docs/pesquisa-*.md`, sob demanda.

Material do dono, fora do git: `C:/Users/Windows 11/Documents/WhiteRoom/ideias`. Não existe nas worktrees: passe o caminho absoluto.

## Estado agora
Run do Orca: `run_3c9ec08f0a41`. **Primeira ação:** `orca orchestration run-use --id run_3c9ec08f0a41` e `orca orchestration check --run run_3c9ec08f0a41`. Nenhum servidor nem túnel meu no ar. Nada foi enviado por push.

| Tarefa | Estado |
|---|---|
| P1, entrada no cubo | Aprovada (`1ea4cda`, não mergear) |
| P2, composição | Aprovada: **C, caminho até a porta, com pedestal** (`c62553e`, não mergear) |
| **A3**, Vitrine da TraceFarm | Composição aprovada. Rodada 3 (`b7df0ab`): trilha e escadas em fita única, ficou ótima. **Rodada 3b rodando** (dispatch `ctx_05eadbc274b0`, xhigh, worktree `galeria-a3-vitrine`, porta 4407): a troca para VSM criou uma mancha escura sobre o ipê, as colmeias de trás e o telhado, e tem de voltar à luz da rodada 2, com gate de regressão de cor. Não mexa até o `worker_done` |
| **P3**, rotas e teste em celular | Rodando (dispatch `ctx_4dc2790aa7e7`, high, worktree `galeria-p3-rotas`, porta 4410) |
| **Q1**, palco único e Quarto | `worker_done` em `ddb1a51`, branch `GUSTAVOHOOO/galeria-q1-quarto`. **Revisada em parte, não mergeada**: ver abaixo |
| **Estudos Codex da TraceFarm** | Ipê: B aprovado. As outras quatro peças estão prontas e **o dono ainda não viu** |
| A4, Q2 em diante, P4 | Não despachadas |

### Q1: o que falta antes do merge
- Feito: escopo conferido; li os diffs de layout, palco e gates (nos T5/T6 só mudou o seletor do canvas) e as imagens; o Quarto bate com a P1 aprovada e os três defeitos sumiram. **Não li** por inteiro `quarto/materiais.ts`, `linhas.ts`, `quarto.ts` e `telemetria.ts`, nem rodei `q1-rodada.mjs`.
- Rodei `t6-rodada.mjs`: **tudo passou, menos reload/bfcache** (`persisted=false`), com 1,5 GB livres e outros workers na máquina. Isolado, o mesmo fluxo da Q1 deu certo 9 de 9. A falta de memória é minha **hipótese**, não provada; a comparação com a `main` não saiu (o preview dela não subiu). Rode o T6 inteiro de novo com a máquina livre. Passando, mergeie com `--no-ff`: a home não muda para o visitante.
- O T5 isolado falha em 3 asserções anteriores à T6, segundo o worker; não conferi.
- **A worktree da Q1 foi removida por volta das 20:58, e não por mim.** Pode ter sido o dono liberando memória; pergunte só se precisar dela. A branch e os commits estão inteiros. Para rodar, crie outra worktree a partir da branch ou use `git archive`. Há uma cópia já buildada em `C:/Users/WINDOW~1/AppData/Local/Temp/claude/09dfb9aff0020d85/3066841b-1917-456c-9d9f-c51bc747db7d/scratchpad/q1` (temporária).
- Para a Q2: `modo-quarto.ts` importa `telemetria.ts` estaticamente; separe antes de virar padrão. Teste a sombra 4-MSM e o mapa 4096 no Redmi e no iPhone.

### Estudos do Codex: mostre ao dono (próxima conversa)
Imagem única: `C:\Users\Windows 11\Documents\WhiteRoom\ideias\estudos\tracefarm\comparar-pecas.png` (protótipo, A e B de cada peça). Minha recomendação, ainda **não apresentada**:
- Colmeia **B** (dobra de papel no ninho combina com o ipê; manter a tampa plana).
- Pedra **B** (mais baixa e deitada).
- Casa do Mel **A** (no B a ponta do telhado cai e parece quebrada; se ele gostar da dobra, refazer com o canto limpo).
- Passaporte **A** (mais fiel à capa real; o B corta o canto, que a capa não tem). Logo, título e selo finais saem de vetor fiel à capa, e não da imagem.

## Próximos passos sugeridos
1. Mostrar os quatro estudos e pegar a escolha.
2. **A4, um agente por peça, em paralelo** (foi assim que o dono pediu). O ipê já pode começar quando a 3b terminar: estudo em `ideias/estudos/tracefarm/arvore/estudo-b.png`; ajustes: galhos entram na copa (sem forquilha cortada) e `#FFE100` só como acento. As outras esperam a escolha. Base: a branch da A3 depois da 3b. Cada peça segue o contrato e o gate de `docs/guia-low-poly.md` (seção 4), no arquivo dela em `src/scripts/prototipo-a3/pecas/`, com porta e pasta próprias para não haver conflito. No fim, uma revisão das cinco juntas: "parecem da mesma mão?".
3. Merge da Q1 depois do T6; então **Q2** (chegada de verdade, tira o voo até o header, logo do header em traço) e **Q3** (kit de Vitrines na composição C, luz própria discreta nas que ficam na sombra) e **Q4/Q5** conforme o plano. Q2 muda a aparência da home: o dono vê antes do merge.
4. **P3:** quando terminar, abrir um túnel temporário (avise que é público, desligue no fim) e pedir 3 minutos a cada um: iPhone 13 e Redmi. Aproveite para testar `/?quarto=entrada` da Q1.
5. **P4** (carga com 4 Mini-mundos densos): pode ser briefada já; a medição é no Redmi.
6. A5 (guia v1) depois da A4. Chanfro útil de 0,5 a 0,8% H segue sem resposta do dono até lá.

## O que o dono autorizou
- Workers com worktrees no Orca, em paralelo, um por tarefa; Gauntlet quando precisar, com crítico novo por rodada.
- Codex para os estudos estilizados, uma peça por vez ou um agente por peça. Só as capturas do protótipo, o estudo do ipê e a capa original foram enviados. Os estudos ficam em `ideias/`, fora do git e do site.
- Commits e merges locais na `main` com `--no-ff`, sem perguntar. **Nunca push.** Mensagens com a linha `Co-Authored-By` do seu ambiente.

Continuam valendo: contexto dos workers até 45%, construtor trocado a cada 2 rodadas com `estado.md`; aprovação visual antes de merge que mude a aparência; protótipos da fase 1 não são mergeados; túnel é público, avise e desligue.

## O que deu certo
- Briefing em arquivo, commitado na `main`, e spec curta apontando para ele. Follow-up na mesma worktree: grave `briefing-rN.md` lá e use `orca orchestration send --to dispatch:<id>`.
- **Olhar as imagens em tamanho cheio.** Os gates verdes deixaram passar trilha quebrada, copa furando o telhado e a mancha do VSM. Peça sempre ao worker a verificação que faltou, com sabotagem.
- Folha densa (um quadro a cada 0,06 s) para achar saltos de luz na entrada.
- Painel de botões no próprio protótipo: o dono escolhe mexendo. Na P1 e na P2 ele escolheu diferente da minha recomendação.
- Servidor para o dono: `npx astro preview --port <porta> --host 127.0.0.1` sobre o build (sem a barra do Astro). Derrube depois, pelo PID da porta.
- Codex: `codex exec --skip-git-repo-check -s workspace-write -i <imagens> - < pedido.md`, na pasta da peça, em segundo plano; cerca de 2 a 10 minutos.

## Armadilhas
- `cena/camera.ts`, `cena/cubo.ts` e `cena/linhas/` são ortográficos, com frustum assimétrico. Não interpolar a matriz de projeção.
- Materiais dependem de `onBeforeCompile`: sem WebGPU. Sem `ClientRouter` (ADR 0004).
- Na A3, Vitrine + passaporte medem 1,54 H: por isso há duas aproximações. A 6,6 m de distância, com H = 1,05 m, o passaporte e as colmeias perdem leitura (mínimo recomendado: 165 px de H).
- `#0f1012` do Clipes apaga as facetas; o verde da TraceFarm e o teal do SETAC² têm matiz parecido.
- SETAC²: sem logo da Microsoft nem BonziBuddy. TraceFarm: nada dos repositórios privados. Nenhuma imagem de terceiro no git.
- Nada foi testado em celular real.

## Pendências do dono
- Escolher os quatro estudos (colmeia, pedra, Casa do Mel, passaporte).
- Teste da P3 no iPhone 13 e no Redmi, quando ela estiver pronta.
- Para a fase 6: LinkedIn do Gustavo, dados do resto do time, WhatsApp e e-mail, domínio. GitHub do Caio: `maiocacedo`.
