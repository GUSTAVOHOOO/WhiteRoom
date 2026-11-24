# P3: rotas com o 3D vivo (protótipo descartável)

Você é o construtor da P3. Trabalhe só nesta worktree (nasceu da `main`). Nunca faça push. Protótipo **descartável** para responder a um risco; o código pode servir de base para a Q5. Código e textos em português, com os termos do `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`; `docs/adr/0003` e `0004`
2. `docs/decisoes-galeria.md`: "Chegada", "Passagem", "Plataforma", "Movimento e toque", "Celulares de teste"
3. `docs/pesquisa-stack-galeria.md`: 1.1 a 1.4, 8 e "Riscos principais"
4. `src/layouts/Base.astro` e `src/pages/index.astro`

## A pergunta
O canvas sobrevive à navegação entre páginas reais, no **iPhone 13 (Safari e Chrome)** e no **Redmi Note 9S (Chrome)**, com Voltar, gesto de voltar, bfcache, cliques em sequência e link direto, sem perder o contexto WebGL e sem repetir a splash?

Você não tem os aparelhos: prepare o teste para que o dono, que não é técnico, o faça em 3 minutos e o resultado saia sozinho.

## O que construir
- Páginas Astro reais em `/prototipo-p3/` (Quarto), `/prototipo-p3/obras/tracefarm/`, `/pde/`, `/setac2/`, `/clipes/` e uma inexistente (404), todas com o mesmo layout: `<canvas>` fixo parado no DOM, `<header>`, `<main>` com texto de verdade, `h1` e rolagem longa.
- `src/scripts/prototipo-p3/rota.ts`: roteador próprio sobre a Navigation API (`navigate` + `intercept`), que troca só o `<main>`, o `<title>`, o `lang` e os metadados. Duas alternativas para navegador sem a API, escolhidas por parâmetro: `?rota=carga` (link normal, carga completa, com marca em `sessionStorage` para não repetir a splash na volta) e `?rota=push` (`pushState` síncrono no clique + `popstate`). Recomende uma com base no que medir.
- Cena 3D simples: Quarto cinza com 4 Vitrines; **Passagem** falsa de 1,8 s (linha que sai da aresta do vidro, piso muda de cor), interrompível, 1 s na repetição; Passagem inversa curta na volta. A Passagem começa no mesmo instante do clique, e o `fetch` corre em paralelo.
- Splash falsa de 1 s, só na entrada pela home; link direto para Obra mostra só uma barra de carregamento.
- Cubra a lista da seção 1.3: modificador e `target`, `hash`, erro de rede (vira carga normal), destino sem `<main>`, cliques rápidos, Voltar no meio da Passagem, foco no `h1`, `aria-live`, limpeza da página anterior, 404, `hasUAVisualTransition`, `pagehide`/`pageshow`, aba oculta, rotação da tela.
- **Roteiro no aparelho** em `/prototipo-p3/teste/`: página com um passo por vez, letra grande ("Toque em Começar", "Agora deslize da borda esquerda para voltar", "Bloqueie a tela e volte", "Vire o celular"), que detecta sozinha se cada passo funcionou (contexto vivo por um id único, quadros acima de 100 ms, splash repetida, URL, foco, posição da rolagem). No fim mostra o resumo em português, um botão "Copiar resultado" e uma imagem simples verde/vermelho para o dono mandar print. Também um modo automático: 20 idas e voltas sozinho, com contador.

## Gate (`tools/gauntlet/p3-rodada.mjs`, porta 4410, build de produção)
Chromium com bfcache ligado (`ignoreDefaultArgs: ['--disable-back-forward-cache']`, `waitUntil: 'commit'`), Firefox e WebKit do Playwright se já estiverem instalados (não baixe nada; diga o que faltou): 20 idas e voltas sem perda de contexto e com o mesmo id; nenhum quadro acima de 100 ms em CPU 4x; Voltar nunca sai do site; clique duplo em Obras diferentes termina na última; link direto correto; movimento reduzido; perda de contexto forçada volta sozinha; leitura com teclado; as duas alternativas sem API (apague `window.navigation` antes do script). Sabote (recriar o canvas na troca; repetir a splash na volta) e mostre os FAIL.

## Entrega
`docs/gauntlet/p3/estado.md` (até 100 linhas): arquitetura, decisão recomendada, tabela do gate, o que só o aparelho real responde, como rodar por túnel. Folha de contato da Passagem e prints do roteiro em 390x844 em `docs/gauntlet/p3/rodada-1/` (até 4 MB). `npm run check` e `npm run build` com 0 erros.

## Limites
Só `src/pages/prototipo-p3/`, `src/scripts/prototipo-p3/`, `src/layouts/` **novo** (não mude o `Base.astro`), `tools/gauntlet/p3-rodada.mjs`, `docs/gauntlet/p3/`. Sem dependência nova, sem `ClientRouter`, sem View Transition como motor. Instale antes: `npm ci` na raiz e em `tools/gauntlet`. Memória curta: 1 servidor, 1 navegador por vez, derrube tudo no fim. Não abra túnel: quem abre é o orquestrador. Contexto até 45%. Commit em português, com a linha Co-Authored-By do seu próprio ambiente, se houver.

## worker_done
Hash; tabela PASS/FAIL por motor; a alternativa recomendada e por quê; o que o teste no aparelho precisa confirmar; as 3 maiores fraquezas.
