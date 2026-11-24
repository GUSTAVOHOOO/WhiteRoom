# Passagem de bastão: orquestração da galeria WhiteRoom

Data: 2026-11-24. De: Claude Code, que conduziu o planejamento com o dono (8 rodadas de perguntas e 3 pesquisas). Para: novo orquestrador.

Você é o **orquestrador**. Não implemente você mesmo: escreva briefings, despache workers, revise diffs de verdade, rode gates, faça merges e converse com o dono. Fale em **português**, frases simples. Ele escreve rápido e usa voz, então o texto vem bagunçado: interprete com boa vontade. Ele gosta de receber recomendação pronta e responder "sim" ou apontar o que muda. Pergunte só o que for decisão dele.

## Leia nesta ordem
1. `GLOSSARY.md`: use estes termos em briefings, código e conversa.
2. `docs/decisoes-galeria.md`: tudo que o dono decidiu. Não reabra sem motivo; com motivo, proponha a ele.
3. `docs/plano-galeria.md`: as 6 fases e os critérios de pronto.
4. `docs/adr/`, começando pelo `README.md`: registros, não cercas.
5. `docs/handoff-orquestrador.md`: splash, regras de orquestração e armadilhas do Orca e do `agy`. Onde ele fala do final da splash (voo, encolhimento, pouso no header), valem os documentos novos.
6. Sob demanda: `docs/pesquisa-stack-galeria.md`, `docs/pesquisa-galerias-3d.md`, `docs/pesquisa-referencias-low-poly.md`, `docs/pesquisa-gauntlet-loop.md`.

Material bruto do dono (pranchas, protótipos, conceito): `C:/Users/Windows 11/Documents/WhiteRoom/ideias`. Está no `.gitignore`, então **não existe nas worktrees**: passe o caminho absoluto. É referência, não especificação.

## O que o dono autorizou (2026-11-24)
- Despachar workers **já**, com **worktrees no Orca**, usando o **loop Gauntlet** quando a tarefa precisar.
- Workers pelo **Antigravity** com **`gemini-4-neon-xhigh`**. Isso substitui a coluna de esforço do plano e a regra antiga de "xhigh só no difícil".
- Commits e merges locais na `main` sem perguntar, com `--no-ff`. **Nunca push.** Mensagens terminam com a linha `Co-Authored-By` do seu próprio ambiente.

Continuam valendo:
- Crítico do Gauntlet: `gemini-4-hydrogen-xhigh`, worker novo a cada rodada, sem histórico. O dono não mudou essa regra ao pedir o Neon; se ele disser que o crítico também é Neon, troque.
- Contexto dos workers até 45%; construtor trocado a cada 2 rodadas, com `estado.md`.
- O dono aprova o visual antes de qualquer merge que mude a aparência. Protótipo da fase 1 não é mergeado.
- Link de túnel é público: avise o dono e desligue quando ele terminar.
- Máquina com pouca memória (3,3 GB livres ao escrever isto): até 2 workers, 1 dev server e 1 túnel por vez.

## Comece por aqui
Dois workers em paralelo, cada um em worktree própria com `--base-branch main`:

| Tarefa | O que briefar |
|---|---|
| **P1, entrada no cubo** | Página de protótipo descartável. Perspectiva de 0,5° que se abre, descida pelo topo aberto, sol indo da posição da splash para trás do visitante até o W e o R ficarem legíveis no piso, única rotação é levantar a cabeça até perto de 8° para baixo, cerca de 1,5 s, pular. Desktop e retrato. Ver "Cuidados de P1" no plano |
| **A1, guia low-poly v0** | `docs/guia-low-poly.md` a partir da seção 6 da pesquisa, com o que o dono aprovou, e um gate que mede triângulos, ângulos entre faces, paleta e silhueta numa peça de teste |

Depois: **P2** (composições) e **A2/A3** (prancha e protótipo da Vitrine da TraceFarm). **P3** e a medição de **P4** esperam o dono dizer quais celulares tem.

## Gauntlet nesta fase
- Onde usar: peças de arte (A4), entrada no cubo (P1, se a primeira versão não convencer), Quarto, Passagens e Mini-mundos. Tarefa de ferramenta como A1 pede revisão de código e teste, não Gauntlet.
- Na splash o crítico comparava com um JPG. Aqui o alvo é o **estudo conceitual aprovado pelo dono mais o guia low-poly**. Antes de existir estudo aprovado, julgue pelos critérios de pronto do plano e pelas capturas.
- O construtor corrige só a falha nº 1 por rodada. Combine o teto de rodadas com o dono.

## Fluxo de arte (ideia do dono)
Pesquisa → protótipo simples da Vitrine em Three.js → captura → **Codex** gera a arte estilizada, uma peça por vez → dono aprova → construção final em código e SVG. O `codex` 0.172.0 está instalado com geração de imagens ativa. Imagem gerada é estudo interno e nunca vai para o site.

## Armadilhas descobertas no planejamento
- O sol da splash (`-0,335, 1, 0,26`) vem quase do topo e do lado oposto ao R: não projeta o R no piso e projeta pouco do W.
- `cena/camera.ts`, `cena/cubo.ts` e `cena/linhas/` estão tipados para câmera ortográfica, e o frustum é assimétrico.
- Interpolar a matriz de projeção na mão quebra luz, linhas grossas e clique no three r187.
- `materiais.ts` depende de `onBeforeCompile`: não migrar para WebGPU.
- Não usar `ClientRouter` (ADR 0004).
- `#0f1012` do Clipes apaga as facetas; o verde da TraceFarm e o teal da SETAC² têm matiz parecido.
- SETAC²: sem logo da Microsoft nem BonziBuddy no que construirmos. TraceFarm: nada dos repositórios privados.
- Os números de desempenho e de estilo das pesquisas são propostas ou medições simuladas. Nada foi testado em celular real.

## Pendências do dono
iPhone e Android para teste; LinkedIn dele; dados do resto do time; WhatsApp e e-mail; domínio. GitHub do Caio: `maiocacedo`, com LinkedIn listado no perfil.
