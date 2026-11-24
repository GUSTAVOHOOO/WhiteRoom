# A3: protótipo simples da Vitrine da TraceFarm

Você é o construtor da A3. Trabalhe só nesta worktree. Nunca faça push. Código, nomes e textos em português, com os termos do `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`
2. `docs/decisoes-galeria.md`: seções "Arte" e "TraceFarm: prancha aprovada"
3. `docs/pranchas/tracefarm.md`: "Direção proposta" (aprovada pelo dono) e as notas R01, R02, R03, R07 e R09
4. `docs/pranchas/tracefarm-esquema.svg`: abra como imagem e leia as coordenadas
5. `docs/guia-low-poly.md`
6. Material do dono, só para olhar: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/white-room-low-poly/04-tracefarm-terrario-alto.png` (clima, densidade e enquadramento que ele gosta) e `C:/Users/Windows 11/Documents/WhiteRoom/ideias/white-room-referencias-visuais/04-capa-original-tracefarm.png` (a capa). Onde a imagem 04 e a prancha divergirem, **a prancha manda**: sem pinheiro, sem cabana com lanterna, sem colmeia de telhado pontudo, sem abelha na capa, sem muro de pedras redondas, sem teal na água.

## Objetivo
Uma Vitrine navegável em Three.js, com **volumes simples**, que deixe o dono aprovar a **composição**: massas, relevo, percurso, escala, posição do passaporte e câmera. Não é a arte final; isso é a A4. Mas é volume com intenção (copa em guarda-chuva, telhado largo, terreno em curva de nível), e não caixas empilhadas: a silhueta já conta a história.

A pergunta que a tela responde em 3 segundos, sem texto: **este mel tem um caminho, e o passaporte conta esse caminho.**

## Escopo de arquivos
- `src/pages/prototipo-a3.astro` e `src/scripts/prototipo-a3/` (página própria, sem splash e sem o Layout da home)
- `tools/gauntlet/a3-rodada.mjs`
- `docs/gauntlet/a3/`
- Não toque em `src/scripts/splash`, `src/components`, `src/layouts`, `src/pages/index.astro`, `src/assets`, `package.json`, `tools/low-poly`, outros documentos.

Organização, para a A4 trocar peça por peça: `medidas.ts` (todas as medidas em fração de H, num lugar só), `paleta.ts` (as 20 cores da prancha), uma peça por arquivo em `pecas/` (função pura e determinística, sem DOM, que devolve `THREE.Object3D`), `vitrine.ts` (base, vidro, plaqueta, montagem), `luz.ts`, `camera.ts`, `controlador.ts`.

## Medidas (fração de H, a altura interna do vidro)
Use `H = 1,05 m` (largura do vidro 1,155 m).
- Vidro 1,10 x 1,00 x 0,85 H. Base branca compacta de 12% H, com plaqueta simples na frente.
- Terreno sólido que preenche a planta com folga de 2% H até o vidro e **assenta na base** (nada de ilha flutuante). 3 patamares em curva de nível, a 16%, 26% e 38% H. O corte da frente e das laterais mostra 4 estratos alinhados aos patamares, em camadas horizontais, e não em diagonais soltas.
- Planta: o esquema tem 300 px = 1 H, com a origem no canto fundo-esquerdo em (660, 132). Na elevação de frente, 240 px = 1 H. Se planta e elevação divergirem, vale a tabela "Peça-régua e medidas relativas" (por exemplo, copa do ipê com 44% H de largura).
- Peça-régua: colmeia 13% H (cavalete 4,5 + fundo 0,8 + ninho 4,0 + melgueira 2,5 + tampa plana 1,2). 5 colmeias em arco, com leves giros, a primeira mais perto da frente. Casa do Mel 26% H. Ipê 58% H. Pedra grande 8% H, degrau 3% H. Passaporte 34 x 24 x 4,5% H.
- Trilha em S de terra clara, da borda da frente até a porta da Casa do Mel, com degraus nos desníveis e 3 marcos de lote com faixa `#FFE100`. Ela precisa ser lida inteira, sem trecho escondido, na câmera de aproximação.
- Água rasa em 2 degraus opacos no canto frente-esquerdo (cerca de 10% da planta).
- Passaporte fora do vidro, 8% H acima da tampa, sobre o eixo do caminho, com sombra projetada de verdade no tampo. Fechado, levemente inclinado e com a folha interna `#FFE100` aparecendo. Capa com a assinatura vetorial simplificada: linha amarela, título em duas faixas cor de creme (sem texto ainda), selo botânico circular em relevo chapado e hexágono. Ele tem de ser lido como passaporte/livro, e não como placa, de frente, em três quartos e de perfil.
- Vegetação de apoio: poucas massas baixas (arbustos, tufos grandes) para assentar as 3 massas. Rica junto à trilha, calma nas bordas. Nada menor que 0,8% H.

## Vidro
Sem `transmission` e sem reflexo de ambiente: painéis quase transparentes (opacidade baixa, `depthWrite: false`, ordem de desenho fixa) e arestas como barras finas de geometria (não `Line`). O vidro não pode lavar as cores de dentro nem esconder a trilha. Confira de frente, de três quartos e de cima.

## Dois materiais
- `?cor=cinza` (regra 17, vem **primeiro**): um único cinza claro em todo o Mini-mundo, com a luz final. A composição tem de funcionar aqui.
- `?cor=v0` (padrão): a paleta da prancha chapada, um degrau por face ou plano conforme a orientação ou a peça, sem variação sorteada. Natureza com `flatShading`; fabricado liso. `#FFE100` só em marco, selo/folha do passaporte e poucas flores do ipê (5 a 10% dos pixels do Mini-mundo no máximo).

Luz igual nos dois: 1 direcional com sombra, vindo de trás e da direita do visitante (`0,55; 0,78; 0,30` com o visitante em +Z), 1 hemisférica com matiz, até 1 pontual sem sombra na janela da Casa do Mel. Sem pós-processamento. Cores de saída fiéis à paleta: sem curva de tom que dessature, sem estourar o branco.

## Palco
Fundo branco quente liso e um piso, só o bastante para receber a sombra. Não recrie o Quarto: a luz e a forma dele estão sendo decididas na P1.

## Câmeras (fatos que você precisa respeitar)
- **Conflito conhecido:** o guia pede H com cerca de 750 px na aproximação a 1080 de altura, mas Vitrine + passaporte medem 1,54 H e não caberiam (1.155 px). Por isso faça duas aproximações e compare:
  - `aproximacao` (padrão): Vitrine e passaporte inteiros, com 5 a 8% de margem;
  - `perto`: o Mini-mundo domina (H perto de 69% da altura da tela em 1440x900), e o passaporte aparece cortado no alto ou volta quando o visitante olha para cima. Proponha a melhor solução.
- `quarto`: olhos a 1,60 m, FOV 65° em paisagem e 78° em retrato, 6° para baixo. Duas distâncias: 3,7 m (H perto de 200 px em 1440x900) e 6,6 m (a da régua da sala nova da P1). **Nas duas, o Objeto-símbolo e as 3 massas têm de ser reconhecíveis.** Se a 6,6 m não forem, diga isso e o tamanho que precisaria ter.
- Base: `?base=baixa` (só os 12% H, direto no piso) e `?base=alta` (a mesma base sobre um pedestal branco de 0,70 m). Compare nas câmeras do Quarto e recomende uma.
- Aproximação de frente para a Obra, de cima (perto de 18°). Teste giro de 0°, 12° e 20° e escolha.
- Em 390x844 o enquadramento é próprio: Vitrine inteira na largura, passaporte visível, sem corte lateral.
- Interação: clicar ou tocar na Vitrine (ou Enter, com foco visível) aproxima em cerca de 0,9 s com GSAP; Esc, botão "Voltar" e clique fora voltam; pode interromper no meio sem salto. Na aproximação, arrastar gira no máximo 25° para cada lado e volta suave. Com movimento reduzido, troca por esmaecimento. O passaporte pode flutuar bem devagar (ciclo de 6 s ou mais, até 1% H), parado em movimento reduzido.
- Painel mínimo em HTML para o dono alternar: Quarto/Aproximar/Perto, Cinza/Cor, Base baixa/alta. Some com `?limpo`.

## Orçamento
Até 20 mil triângulos e 25 chamadas de desenho para o Mini-mundo (as massas devem ficar muito abaixo). Sem texturas, sem `Line*`, sem `Math.random`.

## Entrega
1. `npm run check` e `npm run build` com 0 erros.
2. `tools/gauntlet/a3-rodada.mjs` (siga o estilo dos outros gates; Chromium via o Playwright de `tools/gauntlet`), rodado como `node tools/gauntlet/a3-rodada.mjs 1`. Mede e reprova: cada altura da tabela (erro até 2% do valor), vão de 8% H, peças fora do vidro ou enterradas/soltas do terreno, colmeias se cruzando com outras peças, triângulos e chamadas de desenho, geometria de cada peça com `analisarGeometria` de `tools/low-poly/geometria.mjs` (degenerados, faces invertidas e fendas em peça fechada), dois carregamentos idênticos, fração visível da trilha na aproximação (por cor de identificação: pelo menos 85% do comprimento), fração de `#FFE100`, interrupção da câmera sem salto, console sem erros nem avisos. **Prove que o gate reprova:** sabote uma peça por vez (altura, face invertida, colmeia flutuando) e mostre o FAIL no `resumo.md`.
3. Capturas em `docs/gauntlet/a3/rodada-1/`, em 1440x900 e 390x844 (dpr 1 e 2): `quarto` (2 distâncias x 2 bases), `aproximacao`, `perto`, cada uma em cinza e cor; três quartos esquerda e direita, topo e silhueta preta da Vitrine inteira e do passaporte nos 3 ângulos. Uma prancha `folha.png` que junta tudo com rótulo, para o dono ver de uma vez. Total até 8 MB.
4. `docs/gauntlet/a3/rodada-1/para-codex/`: PNG 1536x1536, fundo `#FAFAF8` liso, sem painel: a composição inteira (cinza e cor) e, isoladas em três quartos, ocupando cerca de 80% do quadro, as 5 peças da A4 (árvore, colmeia, pedra, abrigo, passaporte), cada uma em cinza e cor. É a entrada do estudo estilizado.
5. `docs/gauntlet/a3/estado.md` (até 100 linhas): decisões, medidas finais, o que você mudou em relação ao esquema e por quê, fraquezas, como rodar.

**Olhe as suas imagens em tamanho cheio antes de terminar** e pergunte: a trilha leva o olho? As 3 massas têm pesos diferentes? Há vazio para respirar? O passaporte conversa com o caminho ou parece colado? Parece miniatura de museu ou tela de jogo genérica? Corrija antes de entregar; números verdes não bastam.

Instale antes: `npm ci` na raiz e em `tools/gauntlet` (o `node_modules` não vem na worktree).

Memória curta na máquina: 1 servidor (porta 4407, `npx astro dev --port 4407 --host 127.0.0.1`) e 1 navegador; derrube tudo no fim. Contexto até 45%: se apertar, entregue a composição com as capturas e diga o que falta. Commit na branch desta worktree, em português, com a linha Co-Authored-By do seu próprio ambiente, se houver.

## worker_done
Hash; tabela PASS/FAIL; triângulos e chamadas de desenho; recomendação de base, de aproximação e de giro, uma frase cada; tamanho mínimo da Vitrine na tela para ser reconhecida; as 3 maiores fraquezas visuais.
