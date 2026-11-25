# A4: peças finais da TraceFarm (regras comuns às cinco)

Cinco construtores em paralelo, **uma peça cada um**, cada um na sua worktree (todas nascem da branch da A3, depois da rodada 3b). No fim, uma revisão das cinco juntas pergunta: **"parecem da mesma mão?"**. Nunca faça push. Código e textos em português, com os termos do `GLOSSARY.md`.

## Leia primeiro (só isto)
1. O briefing da sua peça, nesta pasta, e este arquivo
2. `GLOSSARY.md`; `docs/guia-low-poly.md` (inteiro; a seção 4 é o contrato)
3. `docs/pranchas/tracefarm.md`: "Direção proposta" e as notas da sua peça
4. `docs/gauntlet/a3/estado.md`; em `src/scripts/prototipo-a3/`, só `medidas.ts`, `paleta.ts`, `geometria-utils.ts` e a sua peça
5. As imagens, em tamanho cheio, só para olhar (estudo interno: **nunca copie para o git**): o estudo da sua peça e `C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/arvore/estudo-b.png`, que é a referência de estilo das cinco

## A mesma mão
- Corrente: escultura facetada, papel dobrado, miniatura de museu. Dobra decidida, plano grande ao lado de plano pequeno, nunca densidade igual.
- Natureza facetada; fabricado liso com um único chanfro fino (0,5 a 0,8% H).
- Cor chapada por face, por grupos de 2 a 4 faces vizinhas; as 20 cores da prancha e mais nenhuma. `#FFE100` só como acento.
- O estudo manda na **forma e no ritmo das facetas**; a prancha manda em medida, cor e identidade. Copie a intenção, não o pixel: o estudo tem erros (o briefing da peça diz quais).
- Luz, câmera e vizinhança são as da A3 aprovada; não ajuste nada disso para a peça ficar melhor.

## Arquivos
- A peça: **só** `src/scripts/prototipo-a3/pecas/<peca>.ts`. Auxiliar novo fica dentro dela. A função que a Vitrine já chama mantém nome e assinatura, a origem e a altura declarada. Exporta também o contrato da seção 4 (`ficha`, `paleta`, `criarPeca`).
- Gate: `tools/gauntlet/a4-<peca>-rodada.mjs`. Documentos: `docs/gauntlet/a4/<peca>/`.
- Não mexa em outra peça, `medidas.ts`, `paleta.ts`, `geometria-utils.ts`, `vitrine.ts`, `luz.ts`, `camera.ts`, `controlador.ts`, `a3-rodada.mjs`, `tools/low-poly`, `package.json`. Se a medida ou a utilidade comum estiver errada para a sua peça, **diga no estado.md** em vez de mudar.

## Passos
1. Cinza primeiro (`?cor=cinza`): forma e silhueta. Só depois a cor.
2. `tools/low-poly/gate.mjs`: ele lê um módulo ESM. Empacote a peça com o `esbuild` que já vem com o Vite, com `three` externo, numa pasta temporária, e rode o gate sobre esse arquivo **e** confira as regras de código na fonte `.ts`. Meta: 0 FAIL. Se um número v0 brigar com a forma certa, entregue a forma certa, mostre o FAIL e proponha o número novo para a A5. Vale para no máximo 2 regras, com motivo medido; nunca para fendas, faces invertidas, degenerados, paleta, determinismo ou linhas.
3. Gate da peça: check, build e console limpos; altura e caixa iguais às declaradas (até 0,5%); a Vitrine inteira com `a3-rodada.mjs` continua verde, fora a regressão de cor, em que só a área da sua peça e da sombra dela pode mudar (máscara e diferença mostradas); triângulos e chamadas da peça; duas execuções idênticas; nenhuma interpenetração nova. Sabote duas vezes (a da sua peça está no briefing dela) e mostre os FAIL.
4. Capturas em `docs/gauntlet/a4/<peca>/rodada-1/` (até 3 MB): peça isolada em três quartos, frente, perfil e topo, cinza e cor, 1536x1536, fundo `#FAFAF8`; silhueta preta em 3 ângulos; a Vitrine na aproximação e no perto, antes e depois; recorte em 390x844. Fora do repositório, grave `C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/<pasta da peça>/comparar-a4.png` com o **protótipo, o estudo aprovado e a sua peça lado a lado**, rotulados, para o dono ver de uma vez.
5. **Compare com o estudo em tamanho cheio** e escreva as 5 maiores diferenças. Corrija as 3 primeiras. Repita até três voltas. Números verdes não bastam.
6. `docs/gauntlet/a4/<peca>/estado.md` (até 60 linhas): decisão manual, medidas, o que ficou diferente do estudo e por quê, números propostos para a A5, fraquezas, como rodar.

Máquina compartilhada com outros workers: 1 servidor (a porta da sua peça, `--host 127.0.0.1`), 1 navegador, sem gates em paralelo, derrube tudo no fim (pelo PID da porta, nunca `taskkill` por nome). O `a3-rodada.mjs` usa a porta 4407, que outro worker pode estar usando: se ela estiver ocupada, espere; não derrube. Instale antes: `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%. Commit em português, com a linha Co-Authored-By do seu próprio ambiente, se houver.

## worker_done
Hash; tabela PASS/FAIL; triângulos e chamadas; números propostos para a A5; as 3 maiores diferenças que sobraram para o estudo.
