# Q6: navbar, Menu de Obras, frase inicial e porta

Você é o construtor da barra e do acesso direto. Trabalhe só na sua worktree, nascida da `main` após `Q23` rodada 2 (header transparente) e `Q5` (`2a2f96a`). Nunca faça push. Código limpo e tipado, em português, com `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`; `docs/decisoes-galeria.md`: "Quarto", "Passagem", "Plataforma", "Rodada 4 (2026-11-24)", "Movimento e toque", "Header transparente no Quarto (2026-11-24)"
2. `docs/plano-galeria.md` (Fases 3 e 6); `docs/gauntlet/q4/briefing.md` e `q5/briefing.md`
3. `0981091`: `src/components/Header.astro`, `src/scripts/quarto/{logo-header,quarto,parametros}.ts`, `src/styles/global.css`; Q5 (`2a2f96a`): `src/data/obras.ts`, `src/layouts/Base.astro`, `src/scripts/rotas/{index,passagem}.ts`; porta de referência: `git show GUSTAVOHOOO/galeria-p2-composicoes:src/scripts/prototipo-p2/vitrines.ts` (`criarPortaInterativa`)

## O que construir
1. **Navbar em HTML (`Header.astro`):** mantém `[data-splash-alvo]` e desenho da logo intactos (`logo-header.ts`, `CLS = 0`), transparente no Quarto (`html.quarto-ativo`, Q23r2) e sólido (`bg-papel border-b border-parede`) fora dele. À direita: **Menu de Obras**, **Contato** e indicador de **Idioma**. Surge junto do header (`1,06–1,28 s` da descida ou ao pular).
2. **Menu de Obras (`MenuObras.astro`):** lista semântica das 4 Obras de `OBRAS_LANCAMENTO` (`src/data/obras.ts`) com links `<a href={obra.url}>`. **Um clique** navega direto à Exposição via roteador Q5 (`navegarPara`/link interceptado), sinalizando origem Menu de Obras para futura Passagem curta (~1 s na Fase 4). Abre/fecha por clique e teclado, fecha com Esc e clique fora; no celular, gaveta limpa com alvos `>= 44 px`.
3. **Frase inicial (`FraseInicial.astro`):** ("Rodada 4: texto a definir; a obra fala primeiro") `html.quarto-ativo main` recorta `<main>` para `1 px` em `global.css`, então a frase no 3D fica fora de `<main>` (exibida só na rota `/`, após `1,74 s` da chegada ou ao pular, nunca durante splash/descida e sem cobrir Vitrine ou Passaporte). **PERGUNTA AO DONO** pelo texto exato.
4. **Porta "Contato" (`src/scripts/quarto/porta.ts`):** ("Movimento e toque") plaqueta `"Contato"`, fresta de luz que acende no hover/foco e cursor `pointer`; janela e recortes W/R **nunca** reagem. Clique aciona o destino de Contato.
5. **PERGUNTA AO DONO (nada inventado):** (a) texto exato da frase inicial — **recomendação:** `"Software sob medida, exposto como obra."`; (b) destino de Contato (navbar e porta) antes da Fase 6 — **recomendação:** página-casca `/contato/` no modelo de `ExposicaoCasca.astro` (Q5), evitando 404; (c) idioma antes da Fase 6 (`/en/` só na Fase 6) — **recomendação:** `PT` ativo e `EN` discreto/desabilitado, sem link quebrado.

## Arquivos e contrato com outras tarefas
- **Pode:** `src/components/{Header,MenuObras,FraseInicial}.astro`, `src/scripts/quarto/porta.ts`, `src/scripts/interface/navbar.ts` (novo), `src/pages/contato.astro` (se dono confirmar casca), acréscimo mínimo em `index.astro`, `quarto.ts` (anexar/expor porta sem mexer em `t = 0`), `global.css`, `tools/gauntlet/q6-rodada.mjs`, `docs/gauntlet/q6/`.
- **Não pode:** `splash/`, `palco/`, `rotas/` (só consumir `navegarPara`), `quarto/{camera,geometria,linhas,luz,materiais,parametros}.ts`, `quarto/vitrines/`, `quarto/navegacao/`.
- **Disputas e ordem:** `Header.astro` e `global.css` dependem de **Q23r2** e precedem **Q7** (relógio de sol na barra) e **Q8** ("Versão simples"). `quarto.ts` e raycast da porta cruzam com **Q24** e **Q4** (`navegacao/gestos.ts`): exponha `obterPorta()` em `quarto.ts` para ligar na integração após Q4+Q24. **Merge após Q23r2+Q24+Q5+Q4+Qualidade, antes de Q7 e Q8.**

## Gate (`tools/gauntlet/q6-rodada.mjs`, porta 4426, build, `1440×900`, `1920×1080 dpr 1,25`, `390×844 dpr 3`)
1. Check, build e `0` erros console/WebGL; `q2-rodada.mjs` sem regressão de `CLS = 0` nem header.
2. **Menu de Obras:** 4 Obras de `OBRAS_LANCAMENTO`; 1 clique navega para `/obras/<slug>/` com mesmo `<canvas>` (`contextoId = 1`, `0` re-execuções da splash); com JS desligado, `<a href>` navega normal.
3. **Acessibilidade:** Tab percorre barra/itens, `aria-expanded`, `aria-current="page"`, Esc fecha e devolve foco, alvos `>= 44×44 px` no celular, zoom `200%` sem corte (`scrollWidth <= innerWidth`).
4. **Visibilidade:** frase inicial invisível em `t <= 2,60 s` e visível após `4,34 s`; área de interseção de navbar + frase inicial com bounding boxes das Vitrines e do Passaporte = `0%` nos 3 tamanhos.
5. **Porta "Contato":** hover/foco altera região da porta (`>= 8 sRGB`) e `cursor: pointer`; janela e recortes W/R têm `0%` mudança e sem `pointer`.
6. **Controle (versão anterior reprova):** na base `2a2f96a` / `0981091`, Menu de Obras, frase inicial e reação da porta não existem -> **FAIL**. Bytes extras na home `<= 6 KB` gzip.

## O que o dono precisa ver
Capturas em `1440×900` e `390×844`: Quarto com navbar transparente e frase inicial (menu fechado e aberto), Exposição com header sólido, comparação da porta em repouso vs hover.

Máquina compartilhada: 1 servidor (porta `4426`), 1 navegador, sem gates em paralelo, derrube pelo PID da porta, nunca `taskkill` por nome. Outros workers usam 4416, 4419–4425. Playwright: `channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`. `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%: pare num passo verde com `docs/gauntlet/q6/estado.md`. Commits em português.

## worker_done
Hash; tabela PASS/FAIL; bytes extras; confirmação das respostas do dono usadas; 3 maiores fraquezas.
