# A2: prancha de referências da TraceFarm

Você é o pesquisador da A2. Trabalhe só nesta worktree. Nunca faça push. Escreva em português simples: quem lê é o dono, que não é técnico.

## Leia primeiro (só isto)
1. `GLOSSARY.md`
2. `docs/decisoes-galeria.md` (TraceFarm em "Obras", "Arte", "Passagem")
3. `docs/guia-low-poly.md`
4. `docs/pesquisa-referencias-low-poly.md`: seções 2, 3.5, 3.7, 4 e 5.1
5. Material do dono, só leitura: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/white-room-low-poly/` (imagens 02 e 04 e `base-artistica-low-poly.md`) e `C:/Users/Windows 11/Documents/WhiteRoom/ideias/white-room-referencias-visuais/` (imagem 04, a capa original do passaporte). É referência, não especificação.

## Objetivo
Uma prancha com 8 a 12 referências que ensinem como construir o Mini-mundo da TraceFarm: um apiário em relevo, com o passaporte de origem como Objeto-símbolo, em facetado de escultura, papel dobrado e miniatura de museu, dominante oliva e mel. O dono vai aprovar a prancha antes do protótipo da Vitrine (A3).

A pergunta que a prancha responde: como mostrar **origem rastreável**, e não só um apiário bonito?

## O que cobrir (cada peça da A4 precisa de pelo menos uma referência forte)
árvore; colmeia (caixa Langstroth brasileira, de manual técnico: proporções e partes); pedra; abrigo rural brasileiro (sem cabana de conto e sem telhado vermelho de banco de imagens); passaporte e documento dobrado; relevo em patamares e corte de terra com estratos; água; luz de dentro; composição de Vitrine de museu; um caminho que conte o percurso do pote ao apiário.

Prefira fontes de fora do low-poly de jogo: escultura, dobra de papel, maquete e relevo de museu, cartografia, manual de apicultura, flora e paisagem de apiário no Brasil. No máximo 3 jogos. Pode reaproveitar até 5 referências já citadas na pesquisa, desde que traga nota nova e específica; as outras são novas.

## Regras
- Abra cada fonte de verdade e descreva só o que viu. Marque **[F]** o que a fonte diz, **[O]** o que você observou, **[I]** o que é inferência sua. Fonte que não abriu não entra.
- Nenhuma imagem de terceiro no git. Baixe no máximo uma miniatura por referência para `ideias/pranchas/tracefarm/` (a pasta `ideias/` já está no .gitignore desta worktree), com largura de até 900 px, só para consulta interna do dono.
- TraceFarm: nada de repositórios privados, código, telas internas ou dados reais. Só o material público e o do dono citado acima.
- Nada que leve a copiar cena, marca, personagem ou paleta assinada de alguém.

## Entregas
1. `docs/pranchas/tracefarm.md` (até 200 linhas): resumo de 5 linhas; a tabela das referências; e, para cada uma: nome, autor, link, o que é, **o que aprender** (forma, proporção, dobra, luz ou composição, o mais concreto possível), **o que não copiar** e a qual peça serve.
2. No mesmo arquivo, "**Direção proposta**": 
   - paleta v0 do Mini-mundo em OKLCH e hex (5 a 7 famílias x 3 degraus, acento e luz), dentro das regras 7, 8 e 11 do guia e separada do teal do SETAC². Valide com o código de `tools/low-poly/paleta.mjs` e cole o resultado;
   - proporção da Vitrine e as 3 massas principais, com o percurso e a posição do passaporte, em um esquema SVG simples (`docs/pranchas/tracefarm-esquema.svg`, vista de frente e de cima);
   - uma peça-régua e as medidas relativas (altura da colmeia, do abrigo, da árvore grande e do passaporte em % de H);
   - a frase mínima e a operação (dobrar, cortar, soltar) de cada uma das 5 peças da A4;
   - os 3 candidatos a Objeto-símbolo da seção 5.1 comparados, com uma recomendação.
3. `docs/pranchas/tracefarm.html`: a prancha visual, um arquivo só, que abre no navegador sem servidor e usa as miniaturas locais de `../../ideias/pranchas/tracefarm/` (com texto e link quando a imagem faltar). Funciona em 1440 px e em 390 px. Sóbria, fundo branco quente, na linguagem da marca.
4. Uma lista curta de decisões para o dono (no máximo 5), cada uma com a recomendação pronta, para ele responder "sim" ou apontar o que muda.

## Limites
Não altere `src/`, `tools/`, `package.json` nem outros documentos. Sem servidor. No máximo 1 navegador, só para conferir a página, e feche no fim (outro worker usa a máquina). Contexto abaixo de 45%: se apertar, entregue o que está pronto e diga o que falta.

## Prova de conclusão
Todos os links conferidos (liste o status), a página aberta e olhada em 1440 e 390 px, `git status` sem imagens de terceiros, tudo commitado na branch desta worktree (mensagem em português; linha Co-Authored-By do seu próprio ambiente, se houver). No worker_done: hash, lista das referências em uma linha cada, a direção proposta em 5 linhas, as decisões para o dono e o caminho das miniaturas.
