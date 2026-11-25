# Q8 — Crítica da Rodada 1 (nota 7,5 — reprovada)

- **Ponta avaliada:** `a71304d` (branch `GUSTAVOHOOO/galeria-q8-simples`, base `4ea7185`)
- **Aprovado (preservar):** 10 alternâncias com um único contexto WebGL, sem flash, 0 desenhos em pausa, versão simples limpa e fiel à marca, sem JS, rotas e teclado.

## Itens reprovados (exigem teste que reprove na `a71304d` antes do conserto, 1 commit por item)

1. **Movimento reduzido ao vivo (`modo-quarto.ts:630-650` e `698-708`):**
   - Ligado na versão simples ou na Exposição e voltando ao 3D, a navegação fica com `movimentoReduzido=false` e faz viagem de 928 ms.
   - No Quarto ativo, recriar a navegação zera o olhar (`yaw -26,14°` vira `0°`) e no celular troca a Obra em foco.
   - **Esperado:** a preferência é lida na hora e reconciliada em `retomar()`, sem recriar a navegação e sem mexer no olhar, na Obra em foco, no arrasto em curso nem no foco de teclado. Se precisar tocar `quarto/navegacao/index.ts`, alteração mínima e documentada sem conflitar com `GUSTAVOHOOO/galeria-qualidade` (`3691076`).

2. **WebGL perdido de vez (`modo-simples.ts:18,67`; `roteador.ts:684`; `palco-ciclo.ts:145`):**
   - `temWebgl()` aceita palco com contexto perdido e `"Ver em 3D"` abre tela branca: conferir `isContextLost` e oferecer o 3D só se houver contexto válido.
   - O `replaceState` que tira `?simples` dispara troca fantasma no roteador, que substitui o `<main>` e apaga o anúncio do leitor de tela; mudança só de `?simples` não é navegação.
   - Falha de rede ao baixar `modo-quarto` não pode marcar `semWebGL=1`: erro de rede deve ter nova tentativa e mensagem própria.

3. **Contraste 2,65:1 em `"SOFTWARE HOUSE"` (`index.astro:25`, ocre 12 px) e `@media print`:**
   - Exigência: `>= 4,5:1` medido no pixel, sem inventar cor fora da paleta; procurar e corrigir outros textos ocre pequenos no site todo (`ExposicaoCasca.astro`, `contato.astro`, `404.astro`).
   - `@media print`: imprimir o conteúdo em HTML mesmo com o 3D na tela.

4. **`q8-rodada.mjs` e código morto (`envolverMiniMundos`):**
   - Adicionar sabotagens de verdade (mutações no código que cada caso do gate tem de pegar, uma por exigência).
   - Validar `focoNoSimples` (que estava medido mas fora da expressão `ok`) e a impressão (`@media print`).
   - `envolverMiniMundos` sem chamador: ligar ou remover.
   - Nenhum limite afrouxado; documentar linha a linha o que mudou no gate.

5. **Peso e ponto único do alternador:**
   - Hoje `+1.899 B` gz sobre `4ea7185`, com 1 B de folga no teto solo da Q6. A Q8 terminada não pode passar de `+2.000 B` e de preferência diminui.
   - Navbar e frase do rodapé serão trocadas em outro trabalho: deixar o acesso à `"Versão simples"` num ponto único e fácil de mover, sem depender das classes do menu atual, e sem ajustes para desviar da frase.

## Cenários extras exigidos nos testes
- Alternar 3D e simples no meio da chegada, da Passagem, com Obra aproximada, menu aberto, aba oculta, rede lenta, e contexto perdido em cada um.
