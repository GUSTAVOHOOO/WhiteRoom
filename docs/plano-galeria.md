# Plano da galeria

Ponto de partida para o orquestrador. O que foi decidido está em `docs/decisoes-galeria.md`, os termos em `GLOSSARY.md` e os porquês em `docs/adr/`. Este plano pode mudar: ideia melhor no meio do caminho é proposta ao dono.

## Andamento (atualizado em 2026-11-27)
- **Navbar nova na `main` (27/11):** merge `--no-ff` `8d8297f` (integrando `4603af5` da branch `GUSTAVOHOOO/galeria-navbar-celular`, crítica final PASS `9,5/10` em `docs/gauntlet/navbar/critica-celular-a-fix.md`).
  - No **computador**, entrou a direção aprovada pelo dono ("perfeita"): cabeçalho fixo, nomes na parede na Home e lista em coluna lateral dentro das obras.
  - No **celular**, entrou a Opção A ("Folha de Galeria"): cabeçalho transparente com `VOLTAR` e `OBRAS`, folha de baixo com as 4 obras, `CONTATO` e `VERSÃO SIMPLES`, virando gaveta lateral quando o celular está deitado.
  - **Pendentes menores da crítica final (não bloqueantes):** em `tools/gauntlet/navbar-rodada.mjs` (~linha 569), `pointerEvents === 'none'` conta como "atrás do scrim" (endurecer checando só visibilidade); o `CONTATO` do topo fica como vulto sob o scrim sem `inert` nos irmãos do cabeçalho.
- **Fase 4 (TraceFarm) encerrada na `main`:** fechada em **26/11** com o merge da integração parte 6 na `main` (commit `898b909`, integrando `12c2099` de `GUSTAVOHOOO/galeria-integra`, crítica PASS `8,9/10`). O dono aprovou a Home, as sombras, os efeitos, as vitrines e a vitrine da TraceFarm.
- **O que ficou para refazer:** o dono **não gostou** da página da TraceFarm nem da transição da vitrine para ela ("não fazem sentido"). As duas ficam marcadas para refazer numa etapa futura, depois de conversa com o dono (sem propor desenho novo antes dessa conversa).
- **Pendências abertas da Fase 4:**
  - **3 pontos menores da crítica 6:** (1) afirmação desatualizada de `poseFinalParada` em `docs/gauntlet/integra/parte-6.md` (já corrigida no commit de encerramento, restando ajustar o gate de `q24-rodada.mjs` depois); (2) pico de `67–75 ms` em CPU 4× na chegada do pedaço (`detalhado.*.js`); (3) folga líquida de bytes de `+1.153 B` até o teto da Fase 3.
- **Próximas frentes, esperando o dono:**
  - Versão simples no site (aprovada, falta implementar).
  - Melhorias de arquitetura (plano v2 pronto na branch `galeria-arquitetura`, precisa rebasear).
  - Refazer a página e a transição da TraceFarm (após conversa com o dono).
  - Teste em celular físico — iPhone 13 e Redmi Note 9S (precisa de túnel).
  - Fase 5 (PDE, SETAC², Clipes), Fase 6 (acabamento e deploy) e tipografia.

## Regras do processo
- Claude orquestra. Workers Antigravity `gemini-4-neon-high` implementam (ordem do dono em 2026-11-24, que trocou o `xhigh`; a coluna "Esforço" das tabelas vale só como indicação de dificuldade). Crítico `gemini-4-hydrogen-xhigh` novo por rodada. Contexto de worker até 45%. Um agente por tarefa, em paralelo (ordem do dono em 2026-11-24, com a memória liberada); 1 túnel por vez.
- O alvo do crítico é o estudo conceitual aprovado mais o guia low-poly.
- O dono aprova o visual antes de cada merge. Commits e merges locais na `main`; nunca push.
- `ideias/` fica fora do git e não aparece nas worktrees: passe o caminho absoluto nos briefings.
- Cada fase ganha briefings detalhados só quando começa.

## Metas (viram gates)
| Meta | Valor |
|---|---|
| Notebook comum | 60 fps |
| Android intermediário de ~4 anos | pelo menos 30 fps |
| Quarto utilizável | até 1,5 MB baixados |
| Mini-mundo | até 20 mil triângulos e 25 chamadas de desenho (proposta, a medir em P4) |
| Troca de projeção na chegada | desvio de até 0,5 px físico |
| Chegada depois da montagem | cerca de 1,5 s, com pular |

Fps só vale em aparelho real. Em CI: bytes, chamadas de desenho, triângulos e captura.

## Fase 1. Protótipos de risco (descartáveis, não mergear)
| # | Tarefa | Esforço | Pronto quando |
|---|---|---|---|
| P1 | **Entrada no cubo**: perspectiva de 0,5° que se abre, descida pelo topo, sol indo para trás do visitante | xhigh | Sem salto na troca; só a inclinação gira; W e R legíveis no piso em paisagem e retrato; dono aprova |
| P2 | **Três composições em blocos cinza**, navegáveis, com 4 Vitrines, lugar da 5ª Obra e das Vitrines da casa; gestos de celular | high | Dono escolhe uma |
| P3 | **Rotas**: roteador próprio, canvas parado, Passagem falsa, link direto, voltar, bfcache, caminho sem Navigation API | xhigh | Funciona em iPhone e Android reais, sem perder o contexto WebGL |
| P4 | **Carga**: 4 Mini-mundos densos falsos com vidro e sombra | medium | Fps, chamadas e triângulos medidos no Android; tetos confirmados ou corrigidos |

P1 primeiro. P2 e P4 podem ir em paralelo. P3 e a medição de P4 dependem dos celulares.

Cuidados de P1:
- O HLR e `cena/camera.ts` estão tipados para câmera ortográfica e o frustum é assimétrico.
- As linhas em SVG precisam sumir antes de a perspectiva se abrir.
- Não interpolar a matriz de projeção na mão (`docs/pesquisa-galerias-3d.md`, seção 3).
- O sol da splash vem de `(-0,335, 1, 0,26)` e não projeta o R no piso.

## Fase 2. Calibração da arte (em paralelo com a fase 1)
Fluxo por peça: protótipo simples em Three.js → captura → Codex estiliza → dono aprova → código e SVG finais.

| # | Tarefa | Esforço | Pronto quando |
|---|---|---|---|
| A1 | `docs/guia-low-poly.md` v0 e um gate que mede triângulos, ângulos, paleta e silhueta | high | Gate roda numa peça de teste |
| A2 | Prancha de referências da TraceFarm (8 a 12, com nota do que aprender) | pesquisa | Dono aprova |
| A3 | Protótipo simples da Vitrine da TraceFarm: volumes, relevo e câmera de aproximação | high | Dono aprova a composição |
| A4 | Cinco peças: árvore, colmeia, pedra, abrigo e passaporte | xhigh | As cinco parecem da mesma mão; dono aprova |
| A5 | Guia v1 com os números calibrados | medium | Dono aprova |

## Fase 3. Quarto e chegada
| # | Tarefa | Esforço | Depende de |
|---|---|---|---|
| Q1 | Renderer único para splash e Quarto; arquitetura do Quarto a partir do cubo | xhigh | P1 |
| Q2 | Chegada de verdade, com pular e logo do header em traço; remove o voo até o header | xhigh | Q1 |
| Q3 | Kit de Vitrines (base, vidro, plaqueta) na composição escolhida | high | P2, Q1 |
| Q4 | Navegação guiada: mouse, toque, teclado, voltar por níveis | high | Q3 |
| Q5 | Roteador próprio e carregamento aos poucos | xhigh | P3, Q1 |
| Q6 | Navbar, Menu de Obras, frase inicial | medium | Q5 |
| Q7 | Hora do dia, noite e relógio de sol | high | Q2, Q3 |
| Q8 | Versão simples em HTML e movimento reduzido | medium | Q5 |

A montagem até 2,60 s não muda: os gates da splash para esse trecho continuam valendo. Os que testam o voo e o pouso no header são substituídos.

## Fase 4. TraceFarm completa *(encerrada em 26/11 na `main`, commit `898b909`)*
> **Fechamento:** o dono aprovou a Home, sombras, efeitos, as vitrines e a vitrine da TraceFarm (mini-mundo e passaporte). Não gostou da página da TraceFarm nem da transição da vitrine para ela ("não fazem sentido"): ficam para refazer em etapa futura, após conversa com o dono. Teste nos celulares físicos (iPhone 13 e Redmi Note 9S) segue pendente.

1. Conversa só da TraceFarm com o dono.
2. Mini-mundo e passaporte.
3. Passagem: o passaporte abre e o verde avança como terra.
4. Exposição nos seis capítulos, texto em português.
5. Demonstração: do pote ao apiário, com lote fictício rotulado.
6. Gate de desempenho em celular real e aprovação do dono.

## Fase 5. As outras Obras, uma por vez
Ordem: **PDE**, **SETAC²**, **Clipes**. Cada uma repete: conversa própria → prancha → estudo conceitual → protótipo simples → Codex → Mini-mundo → Passagem → Exposição → Demonstração.

| Obra | Passagem (ponto de partida) | Demonstração (ponto de partida) | Já se sabe |
|---|---|---|---|
| PDE | Onda de calor que vira malha no piso | Mexer num parâmetro e ver a superfície reagir, com cálculo real | Diferenças finitas em malha regular: a célula é a faceta. Há um exemplo de onda 2D |
| SETAC² | O monitor liga e o Quarto vira tela | Abrir e arrastar janelas | Teal `#008080`, cinza `#c0c0c0`, marca `#f5c802`. Desktop retrô nosso |
| Clipes | Um cursor de timeline corta o Quarto | Cortar uma fala numa timeline | `#0f1012` apaga as facetas; modelar a partir de um grafite mais claro |

## Fase 6. Acabamento
Porta e página de contato e time, inglês em `/en/`, cookies e medição, SEO, revisão de acessibilidade, domínio e deploy.

## Depois do lançamento
Sistema de rastreabilidade da TraceFarm (5ª Obra), Vitrines da casa, som, janela mostrando o céu da hora.

## Pendências do dono
- ~~Um iPhone e um Android intermediário para testar~~: iPhone 13 (dono) e Redmi Note 9S (Caio).
- LinkedIn do Gustavo, dados dos demais do time, WhatsApp e e-mail (fase 6).
- Domínio (fase 6).
