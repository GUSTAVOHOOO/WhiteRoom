# Q8: versão simples em HTML e movimento reduzido

Você é o construtor da alternativa acessível. Trabalhe só na sua worktree, nascida da `main` após `Q5`, `Q4` e `Q6` (idealmente com `Q7` já mergeada). Nunca faça push. Código limpo e tipado, em português, com `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`; `docs/decisoes-galeria.md`: "Plataforma", "Movimento e toque", "Header transparente no Quarto (2026-11-24)"; `docs/guia-low-poly.md` (Regra 16)
2. `docs/gauntlet/q4/briefing.md` e `docs/gauntlet/q5/briefing.md`
3. `0981091`: `src/pages/index.astro`, `src/styles/global.css`, `src/scripts/quarto/modo-quarto.ts`, `src/scripts/splash/controlador.ts`; Q5 (`2a2f96a`): `src/pages/index.astro`, `src/data/obras.ts`, `src/scripts/rotas/{palco-ciclo,passagem,roteador,caminho}.ts`

## O que construir
Base em `docs/decisoes-galeria.md` ("Movimento e toque", "Plataforma", "Header transparente no Quarto"):
1. **Versão simples em HTML (`index.astro` + `global.css`):** hoje `<main>` em `index.astro` é uma lista crua oculta sob `html.quarto-ativo`. Estruture-a como página HTML limpa da marca: header **sólido** normal, título, frase inicial da Q6, as 4 Obras de `OBRAS_LANCAMENTO` apontando para `/obras/<slug>/`, acesso a Contato e botão **`"Ver em 3D"`**. **Preserve** `id="wr-conteudo"`, `data-wr-pagina="quarto"`, `[data-quarto-obras="1"]`, `li[data-obra-id]` e `a[data-obra-link]` usados por Q4 e Q5. Funciona **sem JS**.
2. **Alternância `"Versão simples"` ↔ `"Ver em 3D"` (`src/scripts/modo-simples.ts`):** no Quarto 3D, botão discreto `"Versão simples"` (na barra Q6 ou canto livre, sem cobrir Vitrines). Clicar salva preferência na sessão (`wr_modo_simples`), tira `html.quarto-ativo` (revelando `<main>` e header sólido) e **pausa** `palco` (`0` desenhos/s, sem destruir o WebGL). Clicar `"Ver em 3D"` retoma o mesmo contexto sem repetir splash (ou carrega `modo-quarto.ts` em pose final se abriu com `?simples=1`/sessão salva); sem WebGL, `"Ver em 3D"` fica oculto/desabilitado com aviso claro. `palco-ciclo.ts` e `splash/controlador.ts` respeitam o modo simples ativo ao carregar ou voltar de `/obras/<slug>/`.
3. **Movimento reduzido completo (`prefers-reduced-motion: reduce`):** conforme "Movimento e toque" (seguido em Q2/Q4/Q5), entra no 3D já montado por esmaecimento (`<= 0,26 s`), trocas por esmaecimento (`<= 0,14 s`) e **Mini-mundos parados** (Regra 16: pausar `atualizarQuadroMiniMundos`). Ouve `matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', ...)` em tempo real.
4. **PERGUNTA AO DONO:** "Plataforma" cita *"Sem WebGL ou com movimento reduzido: versão em HTML"*, mas "Movimento e toque" (posterior, base de Q2/Q4/Q5) define *"Com movimento reduzido, o 3D entra com o Quarto montado e trocas por esmaecimento"*. **Recomendação:** manter "Movimento e toque" (3D montado + esmaecimento + Mini-mundos parados + botão `"Versão simples"` visível).

## Arquivos e contrato com outras tarefas
- **Pode:** `src/pages/index.astro`, `src/scripts/modo-simples.ts` (novo), `src/components/AlternadorModo.astro` (novo), acréscimo mínimo em `Header.astro`, `global.css`, `modo-quarto.ts` (pausa dos Mini-mundos e `matchMedia`), `splash/controlador.ts` (pular splash quando `wr_modo_simples` ativo, igual a `wr_voltar_sem_splash` da Q5), `rotas/{palco-ciclo,roteador}.ts`, `tools/gauntlet/q8-rodada.mjs`, `docs/gauntlet/q8/`.
- **Não pode:** `splash/{animacao,cena/}`, `quarto/{camera,geometria,linhas,luz,materiais,parametros}.ts`, `quarto/vitrines/{composicao,medidas,vitrine}.ts`, `vitrines/mini-mundos/`, `quarto/navegacao/` (use `ControlavelQuarto.pausar`/`retomar` da Q5).
- **Disputas e ordem:** `index.astro`, `rotas/`, `controlador.ts` e `modo-quarto.ts` cruzam com **Q5**, **Q4** e **Q6**; `Header.astro` e `global.css` com **Q23r2**, **Q6** e **Q7**. **Última tarefa da Fase 3** (roda após Q6; merge após **Q7**).

## Gate (`tools/gauntlet/q8-rodada.mjs`, porta 4428, build, `1440×900`, `390×844 dpr 3`)
1. Check, build e `0` erros console/WebGL.
2. **Sem JS e sem WebGL:** com `javaScriptEnabled: false` e com WebGL bloqueado/`?splash=falha`, `/` fica visível, rolável, header sólido (`border-b`), 4 links `/obras/<slug>/` navegáveis, e sem WebGL `"Ver em 3D"` oculto/desabilitado.
3. **Alternância:** clicar `"Versão simples"` pausa `palco` (`0` desenhos/s em `1,5 s`), revela header sólido e `<main>`; ir a `/obras/tracefarm/` e voltar mantém versão simples; `"Ver em 3D"` retoma mesmo WebGL (`contextoId = 1`, `0` splashes, `0` perdas).
4. **Movimento reduzido:** com `reducedMotion: 'reduce'`, chegada `<= 300 ms` sem viagem, Passagem `<= 200 ms`, **0,00%** de mudança nos Mini-mundos em `2 s`; alterar `emulateMedia` ao vivo pausa na hora.
5. **Acessibilidade:** Tab/Enter entre modos, alvos `>= 44×44 px` no celular, zoom `200%` sem corte (`scrollWidth <= innerWidth`), `0%` sobreposição do botão nas Vitrines.
6. **Controle (versão anterior reprova):** na base `2a2f96a` / `0981091`, botões `"Versão simples"`/`"Ver em 3D"` não existem e alternância ao vivo de `reducedMotion` não pausa -> **FAIL**. Bytes extras na home `<= 5 KB` gzip.

## O que o dono precisa ver
Capturas em `1440×900` e `390×844` da versão simples em HTML (header sólido + `"Ver em 3D"`), do Quarto com `"Versão simples"`, e conferência de movimento reduzido.

Máquina compartilhada: 1 servidor (porta `4428`), 1 navegador, sem gates em paralelo, derrube pelo PID da porta, nunca `taskkill` por nome. Outros workers usam 4416, 4419–4427. Playwright: `channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`. `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%: pare num passo verde com `docs/gauntlet/q8/estado.md`. Commits em português.

## worker_done
Hash; tabela PASS/FAIL; contagem de contexto WebGL na ida e volta; bytes extras; confirmação da decisão de movimento reduzido; 3 maiores fraquezas.
