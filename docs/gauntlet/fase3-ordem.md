# Fim da Fase 3 — Ordem, dependências e perguntas

Base comum de referência: home `0981091` (Q23r1), Q24 (`a028f4b`), Q5 (`2a2f96a`), Q4 (`7f050e2`).

## Tabela de tarefas e ordem de merge
| # | Tarefa | Porta | Depende de | Arquivos disputados | Merge |
|---|---|---|---|---|---|
| 1 | `Q23r2` + `Q24` | 4419 / 4421 | Dono (header transp. + folha W\|R) | `Header.astro`, `global.css`, `quarto/*`, `vitrines/*` | 1º |
| 2 | `Q5` (rotas) | 4424 | Q23r1 | `Base.astro`, `index.astro`, `palco/*`, `modo-quarto.ts`, `controlador.ts` | 2º |
| 3 | `Q4` (navegação) | 4423 | Q23r1, Q5 (`entrarNaObra`) | `index.astro`, `quarto.ts`, `modo-quarto.ts`, `vitrines/index.ts` | 3º |
| 4 | `Qualidade` (celular) | 4425 | Q5 (`palco`), Q24 (`luz`) | `palco/*`, `quarto/{luz,quarto,modo-quarto,medidor}.ts` | 4º |
| 5 | `Q6` (navbar/menu/porta) | 4426 | Q23r2, Q5 | `Header.astro`, `global.css`, `index.astro`, `quarto.ts` | 5º |
| 6 | `Q7` (hora/noite/relógio) | 4427 | Q24, Qualidade, Q6 | `Header.astro`, `quarto/{luz,quarto,modo-quarto}.ts`, `vitrines/luz.ts` | 6º |
| 7 | `Q8` (HTML/reduzido) | 4428 | Q5, Q4, Q6 (e Q7 no merge) | `index.astro`, `Header.astro`, `global.css`, `rotas/*`, `controlador.ts`, `modo-quarto.ts` | 7º |

## O que roda em paralelo
- **Agora (já em andamento):** `Q23r2`, `Q24`, `Q4`, `Q5`.
- **Onda 2 (assim que Q5 fechar):** `Qualidade` pode rodar em paralelo com a finalização de `Q4`; `Q6` começa após `Q23r2 + Q5` (ligando a porta na Q4 na integração).
- **Onda 3 (após Q6):** `Q7` e `Q8` rodam em paralelo (quase sem conflito: `Q7` mexe em iluminação/relógio, `Q8` em `index.astro`/`rotas/`/`modo-simples.ts`; `Q8` fecha a barra e o reduzido por último).
- **Fecho da Fase 3:** após o merge de `Qualidade` (e ao fim de `Q8`), rodar túnel único no iPhone 13 e Redmi Note 9S antes de abrir a Fase 4 (TraceFarm).

## Perguntas ao dono (lista única)
1. **Q6 — Frase inicial:** o texto está `"a definir"` em `docs/decisoes-galeria.md` ("Rodada 4"). Qual frase curta usar? **Recomendação:** `"Software sob medida, exposto como obra."`
2. **Q6 — "Contato" antes da Fase 6:** a página de contato/time é da Fase 6, mas a navbar e a porta já existem na Q6. Criar casca `/contato/` agora ou só reação visual na porta? **Recomendação:** criar `/contato/` em casca igual a `ExposicaoCasca.astro` (Q5), sem dados inventados, para evitar 404.
3. **Q6 — Idioma (`PT / EN`) antes da Fase 6:** `/en/` também é da Fase 6. O que exibir na navbar agora? **Recomendação:** `PT` ativo com `EN` discreto/desabilitado até a Fase 6 (sem link 404).
4. **Q8 — Movimento reduzido (`prefers-reduced-motion`):** "Plataforma" cita versão em HTML, mas "Movimento e toque" (posterior, seguido por Q2/Q4/Q5) define 3D montado + esmaecimento + botão `"Versão simples"`. Manter "Movimento e toque"? **Recomendação:** sim, preservar Q2/Q4/Q5 com Mini-mundos parados e `"Versão simples"` visível.
