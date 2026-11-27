# Decisões da galeria

Fechadas com o dono em 2026-11-24. Termos em `GLOSSARY.md`, decisões difíceis de desfazer em `docs/adr/`. Os arquivos de `ideias/` são referência, não especificação.

## Objetivo
- Público: cliente que pode contratar. O site é a própria prova de capacidade técnica e artística. Ação final: falar com a WhiteRoom.

## Leis
1. A home é um Quarto branco.
2. Cada projeto é uma Obra com Vitrine própria.
3. Entrar na Obra transforma o próprio Quarto.
4. A apresentação acontece dentro da WhiteRoom.
5. A cor vem das Obras.
6. Os Mini-mundos são low-poly.

## Obras
- Lançamento: TraceFarm (site), Clipes, PDE Solver Studio, SETAC² 2026. Cada uma terá um plano próprio.
- Depois: sistema de rastreabilidade da TraceFarm (Obra separada) e Vitrines da casa (sobre, contato). O espaço já é composto contando com elas. Nada de vitrine vazia nem "em breve".
- TraceFarm: só marca, paleta, fontes, stack, site público e conceito do passaporte. Nenhum código, tela interna ou dado real. Lote fictício, rotulado na tela.
- SETAC²: é uma homenagem e isso é dito. O que construímos usa um desktop retrô nosso, sem logo da Microsoft nem BonziBuddy.
- PDE Solver Studio: do Caio, que é do time e autoriza tudo.

## Quarto
- É o interior do cubo da logo, ampliado: porta e janela nas Paredes do fundo, topo aberto, recortes do W e do R nas outras paredes. Branco por dentro; preto e ocre só por fora.
- Linguagem da marca (branco quente, plano chapado, sombra dura de 2 tons, linha fina). Mini-mundo low-poly sem contorno, com cor e luz ricas.
- Posição das Vitrines: escolher num protótipo em blocos cinza com 3 composições.
- Navegação guiada: arrastar para olhar, clicar para aproximar, rolar ou setas para a próxima. Navbar simples com Menu de Obras, contato e idioma, sempre em HTML.
- A porta leva à página simples de contato e time.

## Chegada
- A montagem de W, R e Paredes do fundo não muda. O cubo não encolhe mais: a câmera segue no eixo em que está, passa sobre a quina da frente, desce pelo topo aberto e pousa na altura dos olhos. Nada gira, exceto um "levantar a cabeça" suave que termina perto de 8° para baixo. Cerca de 1,5 s, com pular.
- O sol vai para trás do visitante durante a descida e as sombras do W e do R param legíveis no piso. (O sol da splash, sozinho, não projeta o R.)
- A logo do header se desenha em traço no fim.
- Home: splash em todo carregamento. Link direto para Obra: só barra de carregamento. Volta ao Quarto: Passagem inversa curta, sem splash.

## Passagem
- Dois cliques explorando (aproximar, entrar); um clique pelo Menu de Obras.
- Três tempos comuns, de 1,6 a 2,4 s: o Objeto-símbolo reage, uma linha sai da aresta do vidro e corre pelo piso, o Quarto assume a Obra. O gesto é de cada Obra.

## Exposição
- Ordem: abertura, problema e público, Demonstração, identidade visual, como foi feito, link do projeto + próxima Obra + contato.
- Uma Demonstração por Obra, refeita, com dados de exemplo. Textos escritos pelo Claude e aprovados pelo dono.

## Plataforma
- Fixos: Three.js, WebGL, GSAP, TypeScript. Resto da stack na seção Stack, abaixo.
- Mesma experiência no celular, com enquadramento próprio. Sem WebGL ou com movimento reduzido: versão em HTML.
- Português na raiz e inglês em `/en/`, sem redirecionamento automático. Texto que é parte da Obra fica em português.
- Som: decidir depois.
- Blender: o dono instala depois.

## Ordem
1. Pesquisa de referências: guia low-poly, prancha por Obra, estudo conceitual, modelagem. Aprovação do dono em cada passo.
2. Fatia completa: Quarto, chegada e TraceFarm do começo ao fim, com as outras em blocos cinza. Depois, uma Obra por vez.

## Rodada 4 (2026-11-24)
- Time na página da porta: com GitHub e LinkedIn de cada um. Gustavo e Caio já autorizados; o dono envia os dados dos demais.
- Sem prazo. Deploy e domínio são pensados depois do site pronto. SEO completo também vem depois, mas URLs e HTML já nascem preparados.
- Processo: Claude orquestra, workers `agy` Neon implementam, crítico Hydrogen novo por rodada, aprovação visual do dono antes de cada merge. O alvo do crítico é o estudo conceitual aprovado mais o guia low-poly.
- Fluxo de cada asset: (1) pesquisa de low-poly; (2) protótipo simplificado em Three.js, com a composição da Vitrine; (3) captura do protótipo vai para o Codex, que gera a arte estilizada, uma peça por vez; (4) aprovação do dono; (5) construção final em código e SVG. Imagem gerada é estudo interno e não vai para o site.
- Plaqueta na base identifica a Obra (primeira versão); nome em HTML ao passar o mouse ou focar.
- Quarto parado: só um movimento próprio por Mini-mundo; a Obra em foco ganha vida e as outras pausam.
- O sol do Quarto segue a hora do visitante. Entra no lançamento.
- Medição com cookies e consentimento.
- Frase inicial curta existe, texto a definir. A obra fala primeiro.

## Rodadas 5 a 8 (2026-11-24, aprovadas em bloco)

### Hora do dia
- Quatro climas contínuos: manhã, meio-dia, fim de tarde dourado e noite. Usa só o relógio do aparelho, sem localização.
- À noite o Quarto continua branco, em meia-luz azulada. Cada Mini-mundo acende por dentro e uma luz de lua fraca ainda desenha o W e o R no piso.
- Sol coreografado: a hora define cor, comprimento e um arco limitado de direção. As letras leem sempre e nenhuma Vitrine fica no escuro. Na chegada, o sol viaja da posição da splash até a da hora atual.
- Um relógio de sol pequeno na barra permite arrastar a hora. O padrão é a hora real.

### Arte
- Corrente: facetado de escultura e papel dobrado, montado como miniatura de museu.
- Natureza facetada; objeto fabricado liso, com um chanfro fino. Vale para todas as Obras.
- Cor dominante no Mini-mundo: TraceFarm oliva e mel; Clipes grafite clareado com laranja; PDE índigo, com mapa de calor na superfície; SETAC² teal e cinza, com o amarelo só na marca. A marca original continua intacta na Exposição.
- Texto e marca reais nas peças: permitidos como plano vetorial. Pós-processamento: fora da aprovação de forma e cor; depois, no máximo um brilho leve à noite, se o celular aguentar.
- O guia de `docs/pesquisa-referencias-low-poly.md` (seção 6) é a versão 0. Os números são calibrados em 5 peças da TraceFarm: árvore, colmeia, pedra, abrigo e passaporte.

### Movimento e toque
- Celular: no Quarto, tela cheia sem rolagem, arrastar para o lado troca de Obra, tocar aproxima, nome da Obra enquadrada sempre visível. Na Exposição, rolagem normal. Na Demonstração, botões "Interagir" e "Sair".
- Voltar: botão sempre no mesmo lugar, Esc e voltar do navegador, um nível por vez. A aproximação termina de frente para a Obra e pode ser interrompida.
- Passagem completa na primeira vez em cada Obra na sessão; curta (cerca de 1 s) nas repetidas e pelo Menu de Obras.
- A porta tem plaqueta "Contato", fresta de luz e reage. Janela e recortes do W e do R nunca reagem.
- A versão simples em HTML oferece "ver em 3D", e o 3D oferece "versão simples". Com movimento reduzido, o 3D entra com o Quarto montado e trocas por esmaecimento.

### Cookies
- Aviso pequeno, depois da chegada, com "Aceitar" e "Recusar" do mesmo tamanho. Sem aceite, nenhum cookie de medição. Ferramenta escolhida na fase de SEO e deploy.

### Stack
- Astro 7 estático, Tailwind 4, Three.js r187 com `WebGLRenderer`, GSAP 3.15, TypeScript. Sem React. Rolagem nativa. Roteador próprio (ADR 0004).
- Vidro sem `transmission`; um único renderer para splash e Quarto; PDE em JS num Worker.
- Hospedagem (Cloudflare) e Blender por script são só recomendação, a decidir depois.

### Fases
- Ordem em `docs/plano-galeria.md`: protótipos de risco, calibração da arte em paralelo, Quarto e chegada, TraceFarm, PDE, SETAC², Clipes, acabamento.

## TraceFarm: prancha aprovada (2026-11-24)
O dono viu `docs/pranchas/tracefarm.md` e aprovou ("tá perfeito, eu amei"). Vale para A3, A4 e a fase 4:
- Objeto-símbolo: Passaporte de origem, fora do vidro (8% H acima), com a capa vetorial original (selo botânico e hexágono, sem abelha inventada).
- Abrigo: Casa do Mel brasileira limpa, no lugar da cabana com lanterna.
- Natureza do Brasil: ipê-amarelo no lugar dos pinheiros; colmeia Langstroth de tampa plana em cavalete, com as medidas da Embrapa.
- Paleta v0 de 20 cores (oliva, mel e verde-mata `#27553b`), com `#FFE100` só como acento.
- Percurso: trilha em S com 3 marcos de lote, da borda da frente até a Casa do Mel.

## P1 aprovada: entrada no cubo (2026-11-24)
O dono viu a rodada 3 e aprovou com a configuração `sala=planta`, borda macia, `projetor=espesso` e vitrines na sala ("assim tá perfeito demais"). Substitui "sombra dura de 2 tons", "W e R legíveis no piso" e o interior do mesmo tamanho do cubo (seções Quarto e Chegada):
- Sol real único (azimute 51°, elevação 41°), com a sombra projetada pela espessura verdadeira do W e do R e borda que abre com a distância. Nada de letra desenhada no piso.
- Luz do céu fria pelo topo, rebatimento quente do piso, sombra azulada e clara.
- A sala se abre durante a descida: 9,66 x 9,66 m e pé-direito de 5,71 m, com olhos a 1,60 m. FOV 64° em paisagem e 78° em retrato.
- Código de referência: branch `GUSTAVOHOOO/galeria-p1-entrada` (`1ea4cda`), que não é mergeada. A Q1 e a Q2 refazem a partir dela.
- A resolver na Q1/Q2: celular com piso de perto todo em sombra, camadas finas na borda macia e pontinhos nas linhas em dpr 3.

## P2 aprovada: composição do Quarto (2026-11-24)
O dono navegou pelas três e escolheu a **C, caminho até a porta, com pedestal** ("o caminho ficou mais legal, com o pedestal"; "achei muito massa como tá ficando, adorei"):
- TraceFarm baixa à direita (base de 0,36 m); as outras sobem em curva até a porta de Contato (0,60, 0,80 e 1,02 m). Há lugar para a 5ª Obra e as 2 Vitrines da casa.
- Navegação e ritmo da câmera do protótipo valem como ponto de partida da Q4 (cerca de 1 s, de frente, interrompível, um nível por vez).
- Na chegada, o vidro da TraceFarm tem cerca de 222 px em 1440x900 e 160 px em 390x844.
- A resolver na Q3: luz própria discreta nas Vitrines que ficam na sombra do W e do R (TraceFarm, PDE e Clipes), sem mexer no sol; com 7 Vitrines, aliviar o fundo.
- Código de referência: branch `GUSTAVOHOOO/galeria-p2-composicoes` (`c62553e`), que não é mergeada.

## A3 aprovada: composição da Vitrine da TraceFarm (2026-11-24)
O dono viu a rodada 2 e aprovou ("de resto tá perfeito, perfeito mesmo, eu aprovo"), com um conserto: as escadas e as emendas da trilha. Ficam a composição, o relevo, as massas, o percurso, a posição do passaporte, a paleta e a luz. Próximo passo: conserto (rodada 3), estudo estilizado pelo Codex, uma peça por vez, e A4.

## Celulares de teste (2026-11-24)
- iPhone 13 (do dono) e Xiaomi Redmi Note 9S (do Caio). O Redmi é o "Android intermediário" das metas.
- Nada pode ser marcado como aprovado em celular sem rodar neles. O teste é feito por túnel temporário, com o dono avisado.

## Estudos estilizados da TraceFarm (2026-11-24)
- Ipê: aprovado o **estudo B** (copa em cortes de papel dobrado, tronco torcido, raízes). Vale como referência de estilo das cinco peças. Ajustes na construção: galhos entram na copa (sem forquilha cortada) e o `#FFE100` continua só como acento.
- Demais peças, escolha do dono ("a casa é a única que é A, o resto é B, as duas pedras ficaram boas"): **Casa do Mel A**; **colmeia B**, **Passaporte B** e **pedra B**. O estudo A da pedra também vale, como segunda variação da mesma família. O Passaporte B tem o canto de cima cortado, que a capa real não tem: entra porque o dono escolheu; logo, título e selo seguem a capa real.
- Processo: um agente por peça, em paralelo. Workers Neon passam de `xhigh` para **`gemini-4-neon-high`** por ordem do dono.
- Os estudos ficam em `ideias/estudos/tracefarm/`, fora do git, e nunca vão para o site.

## Entrada das Vitrines (2026-11-24)
O dono comparou as duas formas e escolheu a **A, sobem do piso** ("o modelo A é melhor, porém tem alguns erros"). A `esmaecem` sai do código na rodada 3 da Q3. Ele apontou riscos nas emendas do topo do cubo e o contorno roído (t = 0,12 s), sombras erradas e um pequeno glitch na passagem da splash para a sala, e pediu um agente só para analisar quadro a quadro. A Q3 só entra na `main` com esses erros corrigidos e vistos por ele.

## Respostas do dono sobre as peças (2026-11-24, noite)
Ele respondeu "sim, canto reto, pode desligar a 4410" às recomendações do orquestrador:
- **Passaporte com canto reto**, como a capa real. Substitui o canto cortado do estudo B.
- **Pouso do passaporte na entrada mais calmo:** desce de mais perto e pousa por último.
- **Ipê:** `#FFE100` em até 14% da área visível da copa.

## Defeitos que o dono viu na chegada da Q2 (2026-11-24)
- "Tem alguns frames antes da logo virar o quarto, tá o R bugando no W": linha preta que nasce no topo, entre o pilar do W e a barra do R, no segundo quadro da entrada, com falhas no contorno.
- "Dentro do cubo o chão tá com uma cor diferente em lugares que tem luz, como se tivesse chão fora do cubo e um dentro": o piso acaba na base do cubo e o tom ao sol difere do fundo. O chão tem de parecer um só.
- Os dois entram no laudo e na rodada de conserto, antes de qualquer merge da Q2 ou da Q3.

## Header transparente no Quarto (2026-11-24)
O dono aprovou ("sim, header transparente"): com o Quarto na tela, só a logo e o nome por cima da sala, sem faixa branca nem linha. A versão simples em HTML e as outras páginas ficam com o header de antes. Substitui, no Quarto, a exigência de header idêntico pixel a pixel da Q2; a posição e o desenho da logo continuam iguais.

## Depois do teste nos celulares (2026-11-25)
- O dono andou na P2 pelo iPhone e gostou: "tá perfeito, muito bom mesmo". A navegação da P2 continua sendo a base da Q4.
- "Só que ainda tem um detalhe na transição da logo para a sala, quando a câmera vai começar a entrar": mandado à Q24, com atenção aos trechos 2,55 a 3,00 s e 3,30 a 3,70 s.
- Qualidade adaptativa em movimento (dpr até 2, descendo a 1,5 se os quadros passarem de 20 ms; parado, um quadro em dpr cheio): proposta do orquestrador, a confirmar com ele.

## "O detalhe" no começo da entrada (2026-11-25)
O dono explicou: "é que quando o R encosta no W, quando eles estão começando a virar a sala, buga um em cima do outro; ache esse problema, faça um debug dessa animação". Depurado pelo orquestrador com relógio travado: no topo branco, em 3 quadros depois da troca, a emenda entre o W e o R vira uma linha preta e o contorno é mordido, então o R parece pousar em cima do W. Causa: a malha das linhas 3D tem arestas internas que o HLR da splash esconde, mais os selos do topo. A Q24 (`60411c6`) já tira essa linha, mas abriu outra no fim da barra do R e afina metade do contorno de uma vez: os cinco achados (A a E) foram mandados a ela. Nenhum merge antes de o dono ver a folha do encontro W|R.

## Respostas do dono (2026-11-25, madrugada)
- **Qualidade automática no celular autorizada** ("sobre a qualidade automatica pode ligar"): confirma a proposta de "Depois do teste nos celulares (2026-11-25)". Em movimento, dpr até 2, descendo a 1,5 se os quadros passarem de 20 ms; parado, um quadro em dpr cheio; sombra leve (`2048` sem momentos) só como último degrau. Desktop não muda.
- **Folha do debug W|R confirmada** ("as imagens mostram os defeitos perfeitamente"): valida a folha do encontro do R em cima do W usada como referência visual para os consertos e o aceite da Q24 antes do merge.

## Navbar Parede e regra de escolha (2026-11-25)
Escolha do dono após o estudo de navbar rodada 2 (`v2` Parede + régua deslizante do celular da `v1`). Substitui **"um clique pelo Menu de Obras"** (seção *Passagem*), o Menu de Obras em caixa/gaveta, o botão Voltar em caixa solta e o seletor móvel `‹ TraceFarm ›`:
- **Escolher um nome leva à Vitrine, não à página:** escolher qualquer Obra (na parede, no piso, na régua deslizante do celular, por teclado ou no menu) fecha o menu, leva a câmera à frente da Vitrine correspondente e para ali (agulha corre até a Obra junto com a câmera; nome fica aceso). **Só a própria Vitrine** (clique, toque, `Enter` com ela em foco ou o convite de entrar existente) abre a Exposição (`/obras/<slug>/`).
- **Contato leva à porta:** no Quarto, escolher **Contato** (barra ou parede) leva a câmera à frente da porta "Contato" e para ali; clicar, tocar ou acionar a porta abre `/contato/`. *(Em aberto para decisão do dono: avaliar se no celular esse passo extra em Contato deve permanecer ou ir direto.)*
- **De dentro de uma Exposição:** escolher o nome de outra Obra na navbar volta ao Quarto (mesmo `<canvas>`, sem splash) e para na frente da Vitrine dela.
- **Sem JS ou sem WebGL:** a lista continua em HTML real com `<a href>` indo direto à página da Obra ou `/contato/`.
- **Desenho invisível e artístico:** sem faixa, fundo, caixa ou sombra; régua colada à quina real parede-teto acompanhando a câmera real quadro a quadro (esmaece com calma se a quina sair da tela); nomes na parede em perspectiva real, na mesma altura física e mesma linha, migrando juntos para uma lista curta alinhada no piso quando não houver parede livre para todos; `OBRAS` e `CONTATO` na linha de base da logo, afastando-se de arestas quando necessário; `VOLTAR` como marca de origem da régua em lugar fixo por formato, a pelo menos `24 px` da logo.
