# Passagem de bastão: orquestração da galeria WhiteRoom

Data: 2026-11-24 (segunda passagem do dia). De: Claude Code, que despachou e revisou P1, A1 e A2. Para: novo orquestrador.

Você é o **orquestrador**. Não implemente você mesmo: escreva briefings, despache workers, revise diffs de verdade, rode gates, faça merges e converse com o dono. Fale em **português simples**. Ele escreve rápido e usa voz, então o texto vem bagunçado: interprete com boa vontade. Ele gosta de receber recomendação pronta e responder "sim" ou apontar o que muda. Pergunte só o que for decisão dele. Está contente com o ritmo atual ("tá tudo seguindo do melhor jeito possível"): mantenha o jeito.

## Leia nesta ordem
1. `GLOSSARY.md`: use estes termos em briefings, código e conversa.
2. `docs/decisoes-galeria.md`: tudo que o dono decidiu. As duas últimas seções são de hoje.
3. `docs/plano-galeria.md`: as 6 fases e os critérios de pronto.
4. `docs/adr/`, começando pelo `README.md`: registros, não cercas.
5. `docs/handoff-orquestrador.md`: splash, regras de orquestração e armadilhas do Orca e do `agy`.
6. `docs/guia-low-poly.md` e `docs/pranchas/tracefarm.md`.
7. Da P1, na worktree dela: `docs/gauntlet/p1/estado.md`, `briefing-r3.md` e `briefing-r3b.md`.
8. Sob demanda: as pesquisas em `docs/pesquisa-*.md`.

Material bruto do dono: `C:/Users/Windows 11/Documents/WhiteRoom/ideias`, fora do git. Não existe nas worktrees: passe o caminho absoluto. É referência, não especificação.

## O que está rodando agora
Run do Orca: `run_3c9ec08f0a41`. **Primeira ação sua:** `orca orchestration run-use --id run_3c9ec08f0a41`, para o aviso do worker chegar a você. Depois, `orca orchestration check --run run_3c9ec08f0a41 --terminal <seu handle>`, caso ele já tenha terminado.

| Tarefa | Estado |
|---|---|
| **P1 rodada 3** (sala maior e luz do sol real) | Worker Neon rodando: dispatch `ctx_d7d394e0d650`, worktree `C:/Users/Windows 11/orca/workspaces/WhiteRoom/galeria-p1-entrada`. Na última olhada, conferia as imagens, com os arquivos ainda sem commit. Não mexa nela até o `worker_done` |
| **A1** (guia e gate) | Pronta, revisada e mergeada (`d7f692a`) |
| **A2** (prancha da TraceFarm) | Aprovada pelo dono e mergeada |
| **A3** (protótipo simples da Vitrine da TraceFarm) | **Liberada, ainda não despachada.** É o próximo worker |
| **P2** (três composições) | Espera a P1 aprovada: precisa da forma da sala |
| **P3** e medição da **P4** | Esperam o dono dizer quais celulares tem |

Nenhum servidor nem túnel no ar. Nada foi enviado por push.

## Como a P1 chegou até aqui
- **Rodada 1** (`dc22a7f`): técnica sólida (troca de projeção com 0,11 px de desvio; sem guinada nem rolagem; pular em 0,25 s; gate `tools/gauntlet/p1-rodada.mjs`). Varredura provou que um sol real não escreve W e R inteiros no piso, por causa da espessura de 0,135 e da quina comum.
- **Rodada 2** (`ea4da59`): sombra desenhada oblíqua (C), linhas grossas 3D que afinam sem degrau, enquadramento com olhos a 0,28 da parede. Gate todo verde.
- **Dono assistiu:** preferiu o sol real, disse que a sombra está muito falsa, que B e C não ficaram boas, e que a sala está pequena demais para as obras.
- **Rodada 3**, em curso: primeiro a sala maior (`?sala=menor|planta|mista|cubo`, régua `?vitrines`, alvo de 9 x 9 m), depois a luz (céu pelo topo, rebatimento, oclusão de canto, matiz na sombra, penumbra que abre com a distância, `?borda=dura` e `?projetor=espesso` para comparar). Também corrige a parede esquerda que clareava num quadro só (t = 0,70 s) e o pontilhado nas emendas do R.

**Quando chegar o `worker_done` da P1:** confira o escopo (`git diff main -- src/scripts/splash src/components src/layouts src/pages/index.astro src/assets package.json` vazio), abra as folhas de contato e as capturas em tamanho cheio, e gere uma folha densa (um quadro a cada 0,06 s, de 0,6 a 1,5 s): foi assim que apareceu o salto de luz que o gate não via. Se convencer, suba o servidor local (`npx astro dev --port 4406 --host 127.0.0.1` na worktree) e mande o link ao dono com as variantes lado a lado; ele está no computador, e túnel só se pedir para ver no celular. Se não convencer, use o Gauntlet com crítico novo, alvo: o retorno do dono, os briefings r3 e r3b e os critérios do plano. Depois de 2 rodadas, construtor novo. O worker atual está na primeira dele.

## A3: o que briefar
Worktree nova com `--base-branch main`. Protótipo simples em Three.js da Vitrine da TraceFarm: volumes, relevo e câmera de aproximação, seguindo a seção "Direção proposta" de `docs/pranchas/tracefarm.md` (1,10 x 1,00 x 0,85 H, 3 massas, 3 patamares, trilha em S com 3 marcos, peça-régua de 13% H, passaporte a 8% H do vidro). Em material cinza primeiro (regra 17 do guia) e depois com a paleta v0 chapada. Vidro sem `transmission`. Página própria de protótipo, sem tocar na splash. Capturas na câmera do Quarto e na de aproximação, em 1440x900 e 390x844, no formato que depois vai para o Codex estilizar. Pronto quando o dono aprova a composição. Não é a arte final (isso é A4). Depois dela: captura, `codex` gera o estudo estilizado, uma peça por vez, e o dono aprova.

## O que o dono autorizou
- Despachar workers com worktrees no Orca, usando Gauntlet quando precisar.
- Workers Antigravity com `gemini-4-neon-xhigh`. Crítico `gemini-4-hydrogen-xhigh`, novo a cada rodada, sem histórico.
- Commits e merges locais na `main` sem perguntar, com `--no-ff`. **Nunca push.** Mensagens terminam com a linha `Co-Authored-By` do seu próprio ambiente.

Continuam valendo: contexto dos workers até 45%, construtor trocado a cada 2 rodadas com `estado.md`; o dono aprova o visual antes de qualquer merge que mude a aparência; protótipo da fase 1 não é mergeado; túnel é público, avise e desligue; no máximo 2 workers, 1 dev server e 1 túnel (2,4 a 3,4 GB livres hoje).

## Como eu trabalhei (o que deu certo)
- **Briefing em arquivo**, commitado na `main` antes (`docs/gauntlet/<tarefa>/briefing.md`) ou gravado na worktree, e spec curta que só aponta para ele. Briefing longo digitado pelo Orca no `agy` chegou truncado na P1; e heredoc longo no Bash falha (não há Python na máquina; use Write, Edit ou PowerShell).
- **Levantar os fatos do código antes de briefar.** O cubo não tem piso, as máscaras de `materiais.ts` só valem na vista isométrica, a quina é coluna cheia, as paredes têm 0,135: isso evitou rodadas perdidas.
- **Não confiar no relatório.** Rodei os testes, sabotei peças (faces invertidas passavam no gate da A1) e olhei as imagens. Números verdes não provaram que ficou bonito.
- **Mudança de rumo no começo:** se o worker ainda não escreveu, pare (`worker-stop`) e refaça com `--task <id> --retry-of <dispatch>`; a mensagem por `send` só chega no fim do turno dele.
- `worker-start` com `--worktree new-child --name ... --base-branch main`; num construtor novo, `--worktree "path:<worktree>" --keep-open`. Aviso `turn_start_unobserved`: confira com `worker-show` e `worker-read` antes de dar Enter.
- Ao terminar com um worker, `worker-release`.

## Pendências do dono (pergunte com jeito; já perguntei várias vezes)
- **iPhone e Android para teste**: bloqueia P3 e a medição de P4.
- **Teto de rodadas do Gauntlet na P1**: propus 4; ele não respondeu. A rodada 3 está em curso.
- Chanfro útil de 0,5 a 0,8% H até a A5 (recomendação minha, sem resposta; o guia já usa).
- Para a fase 6: LinkedIn do Gustavo, dados do resto do time, WhatsApp e e-mail, domínio. GitHub do Caio: `maiocacedo`, com LinkedIn no perfil.

## Armadilhas do planejamento que ainda valem
- `cena/camera.ts`, `cena/cubo.ts` e `cena/linhas/` estão tipados para câmera ortográfica, com frustum assimétrico. Interpolar a matriz de projeção na mão quebra luz, linhas e clique no three r187.
- `materiais.ts` depende de `onBeforeCompile`: não migrar para WebGPU. Não usar `ClientRouter` (ADR 0004).
- `#0f1012` do Clipes apaga as facetas; o verde da TraceFarm e o teal do SETAC² têm matiz parecido. `#FFE100` é da TraceFarm; `#f5c802` é da marca do SETAC².
- SETAC²: sem logo da Microsoft nem BonziBuddy. TraceFarm: nada dos repositórios privados.
- Imagem gerada pelo Codex é estudo interno e nunca vai para o site. Nenhuma imagem de terceiro no git: as miniaturas da prancha ficam em `ideias/pranchas/tracefarm/`.
- Nada foi testado em celular real.
