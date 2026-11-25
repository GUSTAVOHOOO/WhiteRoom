# Qualidade automática no celular

Você é o construtor da qualidade adaptativa. Trabalhe só na sua worktree, nascida de `GUSTAVOHOOO/galeria-q5-rotas` (`2a2f96a`) após merge de `Q23`/`Q24` (ou da `main` pós-Q5). Nunca faça push. É produto: código limpo e tipado, em português, com `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`; `docs/decisoes-galeria.md`: "Plataforma", "Celulares de teste (2026-11-24)", "Depois do teste nos celulares (2026-11-25)", "Respostas do dono (2026-11-25, madrugada)"
2. `docs/gauntlet/celulares/resultados.md` (iPhone 13 e Redmi Note 9S: pixels e sombra mandam)
3. `0981091`: `src/scripts/palco/{palco,tipos,index}.ts`, `src/scripts/quarto/{luz,quarto,modo-quarto,medidor}.ts`; da Q5 (`2a2f96a`): `palco/{palco,tipos}.ts` e `modo-quarto.ts`

## O que construir
Base autorizada pelo dono ("Respostas do dono", "Depois do teste nos celulares"):
1. **Escopo:** só celular (`Math.min(largura, altura) <= 500`, mesmo critério de `POLITICA_DPR_SPLASH`). **Desktop não muda** (`POLITICA_DPR_PADRAO`, `4096` + momentos, `0` sobrecarga).
2. **Em movimento (degraus em ordem):** começa com `dpr = Math.min(dprDispositivo, 2)`. Se a mediana de uma janela curta (ou >= 3 quadros seguidos) em movimento passar de **20 ms**, cai para `dpr = Math.min(dprDispositivo, 1.5)` com histerese (`>= 500 ms` entre trocas para não piscar).
3. **Último degrau (sombra leve):** só se já em `dpr 1.5` os quadros continuarem `> 28 ms` por >= `500 ms`, reduz a sombra (`tamanhoMapa: 2048`, `desativarMomentos: true`) via `luz.ts` sem apagar o Quarto nem gerar erro WebGL.
4. **Parado (um quadro cheio):** ao encerrar movimento (fim da descida ou fim de viagem/arraste; exponha `sinalizarMovimento(ativo: boolean)` no palco/Quarto), desenha **exatamente 1 quadro** em `dpr` cheio (`Math.min(dprDispositivo, 3)`) e para (`0` desenhos/s). Antes do próximo movimento, retorna ao degrau de movimento.
5. **Invariantes:** splash (`0..2,60 s`, `POLITICA_DPR_SPLASH`) e `t = 0` da chegada permanecem idênticos (`0,0000%`); `fixarDimensoes` e `?medir&sombra=leve` mantêm prioridade para gates; `?medir` exibe o degrau e o `dpr` ativos.

## Arquivos e contrato com outras tarefas
- **Pode:** `src/scripts/palco/qualidade.ts` (novo), acréscimos mínimos em `palco/{palco,tipos,index}.ts`, `quarto/{luz,quarto,modo-quarto,medidor}.ts`, `tools/gauntlet/qualidade-rodada.mjs`, `docs/gauntlet/qualidade/`.
- **Não pode:** `splash/`, `linhas.ts`, `geometria.ts`, `camera.ts`, `parametros.ts`, `vitrines/`, `navegacao/`, `rotas/`, `Header.astro`, `global.css`, `Base.astro`, `index.astro`.
- **Disputas e ordem:** `palco/{palco,tipos}.ts` e `modo-quarto.ts` vêm de **Q5** (`2a2f96a` adicionou `pausar`/`retomar`); `quarto.ts` disputa com **Q24** (`a028f4b`), **Q4** e **Q7**; `luz.ts` disputa com **Q7**. Nasce após **Q5** e mergeia **após Q23r2+Q24+Q5+Q4**, **antes de Q7** (Q4 e Q7 chamam `sinalizarMovimento` ao mover câmera ou arrastar relógio).

## Gate (`tools/gauntlet/qualidade-rodada.mjs`, porta 4425, build, `1440×900`, `1920×1080 dpr 1,25`, `390×844 dpr 3`)
1. Check, build e `0` erros console/WebGL; `q23-rodada.mjs` sem regressão.
2. **Desktop:** em `1440×900` e `1920×1080 dpr 1,25` (inclusive CPU 4×), `dprWebgl` nunca cai e sombra fica em `4096` + momentos (`0` trocas).
3. **Celular em movimento:** em `390×844 dpr 3`, descida e movimento contínuo rodam com `dprWebgl <= 2.0` (`canvas.width <= 780`). Sob quadros `> 20 ms` (CPU 4× / carga controlada), cai a `1.5` (`width = 585`) com `<= 1` troca por `500 ms`; persistindo `> 28 ms`, ativa `2048` + `momentosAtivos = false`.
4. **Celular parado:** até `250 ms` após parar, renderiza **1** quadro em `dpr 3.0` (`width === 1170`), depois `0` desenhos/s por `1,5 s`.
5. **Controle (versão anterior reprova):** rodar na base (`0981091` ou `2a2f96a`) em `390×844 dpr 3` mostra movimento pós-ativação em `dpr 3` (`width === 1170`) e `0` quedas para `1.5` ou sombra `2048` -> **FAIL**.
6. Estabilidade e custo: 20 ciclos movimento↔parado sem crescer geometrias/texturas/programas nem perda de contexto; bytes extras na home `<= 2 KB` gzip.

## O que o dono precisa ver
Medição em **aparelho real** (Redmi Note 9S e iPhone 13 por túnel temporário com `?medir` e link limpo, após Q4) comparando fps/p95/pior quadro com as 4 Vitrines vs `celulares/resultados.md`, mais captura da TraceFarm parada em `390×844 dpr 3` mostrando plaqueta nítida em dpr cheio.

Máquina compartilhada, memória curta: 1 servidor (porta `4425`), 1 navegador, sem gates em paralelo, derrube pelo PID da porta, nunca `taskkill` por nome. Outros workers usam 4416, 4419–4424. Playwright: `channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`. `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%: pare num passo verde com `docs/gauntlet/qualidade/estado.md`. Commits em português.

## worker_done
Hash; tabela PASS/FAIL; `dpr` e tempo de quadro por degrau (desktop e celular); prova da reprovação da base; bytes extras; 3 maiores fraquezas.
