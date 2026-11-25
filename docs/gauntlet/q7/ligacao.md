# Q7 — Receita de ligação (Parte 2)

Só iniciar após merge de **Q24**, **Qualidade**, **Q6** e **integração**; mergear Q7 antes de **Q8**.

## Ordem e pontos de ligação (arquivo → função)
1. `src/scripts/quarto/quarto.ts` → `criarQuarto`, `sincronizarCena`, `definirLuz`:
   - Guardar `estadoHoraAlvo = avaliarHoraDia(horaInicial)` + buffers pré-alocados `luzTmp` (`EstadoLuz`) e `vitTmp` (`EstadoLuzVitrines`).
   - Em `sincronizarCena` (quando `!luzExternaSobrescrita`), aplicar `misturarChegadaHoraDia(estadoHoraAlvo, tEntrada)` via `aplicarLuzPuraEmEstadoLuz` e `aplicarVitrinesPurasEmEstado` antes de `luz.atualizar`; garante `t = 0` com `0,0000%` contra `0981091` em qualquer hora.
   - Expor `definirHoraDia(hora: number, renderizar = true)` reutilizando os buffers (zero alocações no arraste).
2. `src/scripts/quarto/porta.ts` → `sincronizarEntrada` (**lacuna achada na captura**):
   - Hoje `matFolha` (`#e7e8ea`) e `matPlaqueta` usam `MeshBasicMaterial` e ignoram `estadoLuz`, brilhando como retângulo claro às `23:00`.
   - Mudança mínima (~6 linhas): multiplicar `corFolhaRepouso`/`matPlaqueta.color` pelo fator indireto de `estadoLuz` normalizado pela P1 (`12:30` = fator `1,000`).
3. `src/scripts/quarto/vitrines/index.ts` → `aplicarLayoutEPosicoes` (**lacuna achada na captura**):
   - Hoje atualiza só `barras.uniforms.uDirLuz`. Copiar também `uCorSol` e `uCorCeu` de `estadoLuz` (~3 linhas) para as 12 barras do vidro acompanharem o clima.
4. `src/scripts/quarto/modo-quarto.ts` → `iniciarModoQuarto`:
   - Ler `lerHoraDaQuery(location.search) ?? obterHoraDoRelogio()` (nunca geolocalização) e passar `horaInicial` a `criarQuarto`.
   - Ouvir `wr:relogio-hora` (chama `quarto.definirHoraDia(d.hora)` + `sinalizarMovimento()` da Qualidade quando `d.arrastando`) e `wr:relogio-arraste` (`ativo: false` libera parada para `0` desenhos/s).
   - No `destruir()`, remover ouvintes e manter `RelogioSol` sincronizado ao pausar/retomar (exposição → Quarto).
5. `src/components/Header.astro` + `src/scripts/interface/navbar.ts` → `iniciarNavbar`:
   - Inserir `<RelogioSol />` em `<nav>` antes de `<MenuObras />` (só visível com JS ativo e na home/Quarto).
   - Chamar `iniciarRelogioSol({ horaInicial })` dentro de `iniciarNavbar()` (ou sob demanda ao entrar no Quarto) e esconder fora da rota `/`.
6. Remover `src/pages/teste-q7-relogio/[slug].astro` no fim da Parte 2 e ampliar `tools/gauntlet/q7-rodada.mjs` com item 2 completo (`t = 0` vs `0981091` em `?hora=08:00/12:30/17:45/23:00`).

## Riscos com frentes paralelas
- **Q24 (`quarto.ts`, `materiais.ts`, `vitrines/luz.ts`)**: conferir assinatura de `criarQuarto`/`definirLuz` após rebase; preservar `uModoQuarto = 0` em `t = 0` e não tocar `linhas.ts`/`splash/`.
- **Qualidade (`luz.ts`, `modo-quarto.ts`)**: durante arraste, chamar `sinalizarMovimento()` e nunca re-alocar `ShaderMaterial`/`RenderTarget` (`0` compilações, `<= 50 ms` CPU 4×); ao soltar, não agendar `rAF` extra (`0` desenhos/s após 300 ms).
- **Navegação Q4/Q5 (`Header.astro`, `navbar.ts`)**: `RelogioSol` já faz `stopPropagation` em setas/Esc e `pointerdown` dentro de `<header>` já é ignorado por `modo-quarto.ts` (linha 281); checar que arrastar o slider não dispara `FraseInicial` se a barra estiver fechada e fecha `MenuObras` ao abrir.
- **Cabeçalho à noite**: com `paredes ~161 sRGB`, contraste de `#171717` sobre a parede azulada fica ~6,2:1 (ok); conferir se Q6 exige `>= 7:1` no texto da navbar às `23:00` (ajuste fino opcional no `corCavidade` ou halo leve).

## Orçamento em bytes previstos (teto: 6.144 B gzip na home)
- `hora-dia.ts` + `relogio-sol.ts` (minificado, sem harness de teste): **~4.093 B gz**
- `RelogioSol.html` (delta incremental em `dist/index.html`): **596 B gz**
- `RelogioSol.css` (delta incremental em `global.css`): **551 B gz**
- Cola da Parte 2 (`quarto.ts`, `modo-quarto.ts`, `porta.ts`, `vitrines/index.ts`, `Header.astro`): **~480 B gz**
- **Total previsto: ~5.720 B gz** (`424 B` abaixo do teto de `6 KB`; tende a ~5,3 KB ao compartilhar chunk com `quarto.ts`/`navbar.ts`). Se passar de 5,8 KB, compactar `PERFIS_VIT` (derivar cores intermediárias por lerp) economiza ~550 B gz.
