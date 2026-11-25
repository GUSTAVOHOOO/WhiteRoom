# Crítica — Q6 Rodada 1 (2026-11-25)

Nota: **7,5 (Reprovado)**

Capturas do crítico: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q6-critico/`

1. Conflitos com a Q4 de verdade, escondidos pelo gate: o botão `[data-nav-voltar]` da Q4 fica em `top 10 px` à direita (`z-index 20`), atrás e em cima de Obras e Contato (`Header z-30`), e `q6-rodada.mjs` checou uma zona falsa à esquerda em `minY 72`. No celular, a barra móvel da Q4 colide com a frase inicial (`bottom-6`). `ArrowDown`, `ArrowUp` e `Enter` em `navbar.ts:181-247` não param a propagação e disparam troca e aproximação na Q4 (`teclado.ts:286-298`). `porta.ts:315-416` compete com `gestos.ts`.
2. Menu de Obras não atualiza o marcador da página atual na troca sem recarregar (`navbar.ts:34-49`) nem estiliza `aria-current`. Em menos de 380 px, `global.css:194-198` (`column`) vence o `flex-row` de `MenuObras.astro:74` e o Contato fica empilhado. Foco preso em `role=region`. Em `844x390` o menu aberto cobre TraceFarm e Clipes. Sabotagens 1, 3 e 5 do gate são fracas.
3. O script separado em `Header.astro:43-46` soma `1.641 B` gz (crítico em `53.080 B`). A folha da porta gira atravessando a fresta, com o filete plano ficando na frente (`porta.ts:132-145` e `214`).
(bfcache `0,043%` e o seletor `'header a'` da `q23` são gate desatualizado: ajuste a referência sem afrouxar limite, com explicação.)
