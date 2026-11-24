# Pesquisa: sites-galeria e portfólios 3D

Data: 2026-11-24. Objeto: portfólio da WhiteRoom (Quarto, Vitrines, Passagem, Exposição, Demonstração, Menu de Obras). Vocabulário de `GLOSSARY.md`. A seção 7 foi conferida com `docs/decisoes-galeria.md`, que surgiu no repo durante a pesquisa.

**Como ler as marcas**

- **[F]** abri a fonte e ela diz isso. Quando a fonte é repositório, li o código no commit citado.
- **[O]** observação minha do site no ar em 2026-11-24: Chrome headless com GPU, 1440×900 e perfil iPhone 13 (390×664), capturas em 2, 6 e 14 s. O peso é a soma dos `content-length`, então é um piso. Não é aparelho real e várias capturas rodaram em paralelo: os tempos servem de ordem de grandeza. Quando a ficha não repete o link, a observação é do site ligado no título da ficha.
- **[I]** inferência minha para a WhiteRoom.
- **[NV]** não verifiquei. Não usar como prova.

## Resumo

- O padrão mais transferível vem de três sites: [basement.studio](https://basement.studio/) (navbar comum sobre escritório 3D, canvas que sobrevive às rotas), [RIRRI'S](https://world.irisli.dev/) (maquete low-poly com rótulos, mapa, barra inferior e versão sem 3D) e [davesocozy](https://davesocozy.com/) (movimento reduzido vira página HTML comum). **[O]**
- As aproximações de câmera que pude ler em código ficam entre **1,0 e 2,0 s**: 1 s no basement, 1 s e 2 s no Heffernan, 1,5 s no Ramen Shop. Links na seção 2.1. **[F]**
- Em tours de museu, a desorientação mais documentada é clicar numa peça e a câmera parar em outro lugar ou olhando para outro lado. Falta de volta e portas ou escadas que parecem clicáveis vêm junto. [Estudo com 14 pessoas](https://arxiv.org/pdf/2310.11176) **[F]**
- Ortográfica para perspectiva: `PerspectiveCamera` com FOV de 0,5° a 1° (desvio ≤ 0,5 px, conta na seção 3.3) e dolly zoom inverso. Interpolar a matriz à mão quebra partes do three.js que perguntam o tipo da câmera. **[F]** nos mecanismos, **[I]** na conclusão.
- Não encontrei prova de que site imersivo converte mais, ou menos, cliente de software house. Seção 5.

---

## 1. Sites comparáveis (18)

### 1.1 Quadro

| # | Site | Parentesco com a WhiteRoom | O que copiar | O que evitar |
|---|---|---|---|---|
| 1 | basement.studio | Estúdio, sala 3D como home, rotas reais | Canvas persistente + navbar + texto HTML | Câmera ignora movimento reduzido |
| 2 | RIRRI'S | Maquete low-poly, EN/中文, zoom até o projeto | Rótulos, mapa, Esc por níveis, versão sem 3D | `user-scalable=no`; projeto sem URL própria no 3D |
| 3 | davesocozy | Casa 3D de obras | Movimento reduzido = página HTML | Contato quase ausente |
| 4 | FIRST PAGE | Estúdio que vende sites 3D | Contato e CTA fixos no 1º quadro | Muitos modos e CTAs juntos |
| 5 | Igloo Inc | Objeto por projeto, transição por shader | Um objeto distinto por projeto | Nada no DOM |
| 6 | Unseen Studio | Câmera viaja entre salas | Cena por página + passe de mistura | "Enter" obrigatório |
| 7 | Lusion | Estúdio de 3D interativo | HTML com o 3D dentro | Carregador sem saída |
| 8 | Immersive Garden | Estúdio | "See all projects" sempre visível | Primeiros segundos quase vazios |
| 9 | Midwam | Projetos com URL, bilíngue | Navbar e URL por projeto | 37 MB |
| 10 | Bruno Simon | Mundo explorável | Mapa, "destravar", menus HTML | Exige aprender a dirigir |
| 11 | Henry Heffernan | Objeto → mundo | Quadros-chave simples e interrompíveis | Aviso "melhor no desktop" |
| 12 | Ramen Shop | Maquete com pontos de parada | Caixas de toque maiores | Tudo no canvas, zero link |
| 13 | Bartlett Summer Show 2020 | Exposição virtual, 3D ↔ página 2D | Índice, busca, URL por sala | ~130 MB no desktop |
| 14 | Closer to Johannes Vermeer | Museu online, visita guiada | Interface que recua; guiado e livre | Não aberto por mim |
| 15 | Joseph Santamaria | Abrir projeto como transição | "Entrar sem áudio", `noscript` | 33 MB e porta de entrada |
| 16 | Coastal World | Arquipélago de maquetes | Mapa com teleporte, retrato nativo | Experiência saiu do ar |
| 17 | Kode Sports Club | Visão de cima ↔ zonas | Transição sem corte, teto de peso | Não aberto por mim |
| 18 | Galaxy Portfolio | Zoom contínuo até a mesa | Pré-compilar cenas | Não aberto por mim |

### 1.2 Fichas

**1. basement.studio** — [site](https://basement.studio/) · [making of](https://basement.studio/post/new-digital-hq-pt-1) · [repositório](https://github.com/basementstudio/website-2k25) (lido no commit `439683c`)
- *Chegada e carregamento:* um canvas separado mostra o escritório em arame enquanto o resto carrega, para não travar a thread principal. [making of](https://basement.studio/post/new-digital-hq-pt-1) **[F]** Cena visível na captura de 6 s e navbar legível desde a de 2 s; ~16 MB no desktop, ~12 MB no celular. **[O]**
- *Seleção:* o plano inicial era um menu para trocar de setor; nos testes isso pareceu lento e trocaram por apontar e clicar. [making of](https://basement.studio/post/new-digital-hq-pt-1) **[F]** A navbar com todas as seções continua no topo. **[O]** Os dois caminhos convivem.
- *Transição:* posição, alvo e FOV interpolados juntos em 1 s com `easeInOutCubic`, partindo da posição atual. [camera-hooks.tsx L288–L296](https://github.com/basementstudio/website-2k25/blob/439683cacc3bf5643a1c83c7a554df49f6f0328c/src/components/camera/camera-hooks.tsx#L288-L296) **[F]**
- *Se a pessoa já rolou mais de uma tela, a câmera não anima* e entra outra transição. [use-handle-navigation.ts](https://github.com/basementstudio/website-2k25/blob/439683cacc3bf5643a1c83c7a554df49f6f0328c/src/hooks/use-handle-navigation.ts) **[F]** Ninguém espera uma câmera que não está vendo.
- *Canvas persistente:* montado uma vez no layout raiz e apenas escondido por rota. [canvas-layer.tsx](https://github.com/basementstudio/website-2k25/blob/439683cacc3bf5643a1c83c7a554df49f6f0328c/src/components/layout/canvas-layer.tsx) **[F]** É o ADR 0003 já em produção.
- *Celular:* em aparelho só de toque o canvas recebe `pointer-events: none` (menos no jogo de basquete) e o DPR cai para 1 abaixo de 1024 px. [scene/index.tsx L72–L184](https://github.com/basementstudio/website-2k25/blob/439683cacc3bf5643a1c83c7a554df49f6f0328c/src/components/scene/index.tsx#L72-L184) **[F]** A rolagem nunca briga com o 3D, ao custo de a cena virar cenário.
- *Sem WebGL:* detecta, registra e o CSS devolve o espaço reservado ao canvas. [use-canvas-availability.ts](https://github.com/basementstudio/website-2k25/blob/439683cacc3bf5643a1c83c7a554df49f6f0328c/src/hooks/use-canvas-availability.ts) **[F]** Há uma [versão de texto](https://basement.studio/ai). **[F]**
- *Ruim:* `prefers-reduced-motion` só aparece em duas regras de CSS da versão de texto; a câmera ignora a preferência (busca minha no `src` do commit). [globals.css L284](https://github.com/basementstudio/website-2k25/blob/439683cacc3bf5643a1c83c7a554df49f6f0328c/src/styles/globals.css#L284) **[F]** Na captura em retrato, o botão Human/Machine cobre o título. **[O]**

**2. RIRRI'S (Iris)** — [site](https://world.irisli.dev/) · [tópico do autor](https://discourse.threejs.org/t/rirris-a-rainy-night-convenience-store-as-a-portfolio/95930) · [nota técnica](https://irisli.dev/notes/fewer-draw-calls/)
- *Chegada e orientação:* maquete low-poly inteira num quadro, rótulos HTML presos às duas construções e mapa no canto. **[O]**
- *Seleção e leitura:* a câmera se aproxima ao escolher um projeto. [tópico](https://discourse.threejs.org/t/rirris-a-rainy-night-convenience-store-as-a-portfolio/95930) **[F]** Surge um cartão HTML com título, ficha e "View project". **[O]**
- *Volta:* botão sempre no mesmo canto, que sobe um nível por vez ("Back" → "Outside"); Esc fez o mesmo. **[O]**
- *Menu direto:* barra inferior fixa com Work, About e Contact me, visível também no celular em retrato. **[O]**
- *Teclado:* Tab revela uma bandeja com botões de todos os destinos. **[O]**
- *Sem WebGL:* nas capturas em que o contexto falhou, o site foi sozinho para `#/work`, com aviso e lista completa. Sem JavaScript, o HTML oferece "browse the work without 3D" e e-mail. **[O]**
- *Carregamento:* a primeira visita leva ~5,7 s no simulador iOS, quase tudo compilação de shaders; fundir malhas baixou de 846 para 531 chamadas por quadro no celular. [nota](https://irisli.dev/notes/fewer-draw-calls/) **[F]**
- *Ruim:* em retrato o toque às vezes pega a caixa de correio em vez da loja. [tópico](https://discourse.threejs.org/t/rirris-a-rainy-night-convenience-store-as-a-portfolio/95930) **[F]** A URL não mudou ao abrir projeto no 3D, e o `viewport` traz `user-scalable=no`. **[O]**

**3. davesocozy** — [site](https://davesocozy.com/) · [tópico do autor](https://discourse.threejs.org/t/davesocozy-my-art-portfolio-and-print-shop-as-a-3d-house-you-walk-through/95566.md)
- Casa 3D de obras, GSAP na câmera, cômodos fora de uso saem da renderização, versão suave para quem pede menos movimento. [tópico](https://discourse.threejs.org/t/davesocozy-my-art-portfolio-and-print-shop-as-a-3d-house-you-walk-through/95566.md) **[F]**
- Com movimento reduzido, a home vira página HTML com WORK, SHOP, CONTACT e um link "3D STUDIO". **[O]** É o melhor tratamento de movimento reduzido da amostra.
- No modo normal há `h1` descritivo e botões com a descrição de cada colagem no DOM; "SHOP" e "ENTER STUDIO" ficam nos cantos, também em retrato. **[O]**
- Ruim: 1 link real na home 3D (Instagram). **[O]**

**4. FIRST PAGE** — [site](https://firstpage3d.com/en/) · [tópico do autor](https://discourse.threejs.org/t/walk-into-the-website-a-3d-showroom-with-scroll-scenes-and-walkable-rooms/97006)
- Estúdio vendendo sites 3D: a rolagem conduz a câmera e há espaços caminháveis opcionais. O maior trabalho foi manter a rolagem suave no celular e em navegadores embutidos; a luz é assada. [tópico](https://discourse.threejs.org/t/walk-into-the-website-a-3d-showroom-with-scroll-scenes-and-walkable-rooms/97006) **[F]**
- "Contact us" e troca de idioma no topo desde 2 s, ~6 mil caracteres em HTML, ~1 MB na chegada. **[O]** Parece deixar o 3D pesado para quando é pedido: bom modelo para a Demonstração. **[I]**
- Um canvas caminhável tem `aria-label` com instrução de uso. Com movimento reduzido, o herói mostrou outro quadro, com título e CTA. **[O]**
- Ruim: em retrato o botão "Enter the 3D Expo Hall" cobre parte do título. **[O]**

**5. Igloo Inc (Abeto + Bureaux)** — [site](https://www.igloo.inc/) · [estudo de caso](https://awwwards.com/igloo-inc-case-study.html)
- Cada projeto é um objeto preso no gelo; blocos iguais ficavam parecidos demais e cada projeto ganhou desenho próprio. As transições misturam aberração cromática, deslocamento e geada. A abertura roda em tempo real e emenda na experiência. [estudo](https://awwwards.com/igloo-inc-case-study.html) **[F]** Lição direta para a silhueta de cada Mini-mundo. **[I]**
- Toda a interface é WebGL. [estudo](https://awwwards.com/igloo-inc-case-study.html) **[F]** Consequência: 0 links, 0 `h1` e 0 texto visível no DOM; sem JavaScript o HTML só traz "Igloo Inc." **[O]**
- Aos 6 s a abertura ainda rodava; a home estava legível aos 14 s. **[O]**

**6. Unseen Studio** — [site](https://unseen.co/) · [texto do estúdio](https://www.awwwards.com/unseen-studio-by-unseen-studio-wins-sotm-february-2023.html)
- Cada página principal é uma `Scene`; as duas renderizam em alvos separados e um passe de transição mistura as imagens em um shader. Da home ao contato a câmera segue uma curva feita no Blender. Entre home e projetos as câmeras são sincronizadas para parecerem conectadas. Há um portal para o "Unseen World". [texto](https://www.awwwards.com/unseen-studio-by-unseen-studio-wins-sotm-february-2023.html) **[F]** É a receita mais próxima da Passagem. **[I]**
- O carregador já diz o que o estúdio faz e oferece "Enter" e "Enter without audio"; 22 links no DOM. Ruim: aos 14 s eu continuava na porta, porque nada avança sem clique. **[O]**

**7. Lusion** — [site](https://lusion.co/) · [estudo de caso de uma versão anterior do site](https://awwwards.com/case-study-for-lusion-by-lusion-winner-of-site-of-the-month-may.html)
- HTML com o 3D dentro de um quadro; "Let's talk" e "Menu" no topo. **[O]** Na versão do estudo, o tecido do celular usa 1.024 vértices contra 4.096 do desktop, e a câmera de uma cena gira só ~1,7° com o cursor. [estudo](https://awwwards.com/case-study-for-lusion-by-lusion-winner-of-site-of-the-month-may.html) **[F]** Boa referência de parallax contido. **[I]**
- Cena pronta na captura de 6 s rodando sozinho; com outras abas disputando a GPU o contador ficou em "000" até 14 s, sem saída. **[O]**

**8. Immersive Garden** — [site](https://immersive-g.com/) · [estudo de caso](https://www.awwwards.com/case-study-immersive-gardens-new-website.html)
- Buscaram navegação de um clique e gastaram mais tempo removendo elementos do que adicionando. [estudo](https://www.awwwards.com/case-study-immersive-gardens-new-website.html) **[F]** "See all projects" fixo embaixo, também em retrato. **[O]**
- Ruim: cinza claro vazio aos 2 s, contador aos 6 s, objetos quase sem contraste aos 14 s. **[O]** Aviso para um quarto branco. **[I]**

**9. Midwam** — [site](https://midwam.com/en) (autoria do Immersive Garden: **[NV]**)
- Navbar com About, Projects, Services, News, Contact e idioma; cada projeto tem URL (`/en/experiences/...`). **[O]**
- Ruim: ~37 MB também no celular; em retrato só a logo até 14 s (captura em paralelo). **[O]**

**10. Bruno Simon, folio 2025** — [site](https://bruno-simon.com/) · [estudo de caso](https://www.awwwards.com/brunos-portfolio-case-study.html) · [repositório](https://github.com/brunosimon/folio-2025)
- Menus HTML para mapa, opções, controles e "I'm stuck" (volta ao ponto mais próximo); no toque, 1 dedo move o carro e 2 dedos movem a câmera. [site](https://bruno-simon.com/) **[F]**
- Qualidade menor automática no celular, sem desfoque de água nem profundidade de campo. [estudo](https://www.awwwards.com/brunos-portfolio-case-study.html) **[F]**
- Ruim para cliente apressado: é preciso aprender a dirigir. **[I]** Não achei tratamento de movimento reduzido no código (busca em `sources`). [commit `70764a9`](https://github.com/brunosimon/folio-2025/tree/70764a94756cc4de564e493c8ba46c4b5fe03ed1) **[F]** A chegada não apareceu no meu headless, então não a avalio. **[NV]**

**11. Henry Heffernan** — [site](https://henryheffernan.com/) · [repositório](https://github.com/henryjeff/portfolio-website) (commit `c53c5a5`)
- Objeto → mundo: mesa → monitor. Quadros-chave `loading`, `idle`, `desk`, `monitor`; 1 s por padrão, 2 s para entrar no monitor, 2,5 s na chegada. Novo destino cancela o anterior e parte da posição corrente. [Camera.ts L93–L186](https://github.com/henryjeff/portfolio-website/blob/c53c5a50183655eb83d70048403a5084f5d1214c/src/Application/Camera/Camera.ts#L93-L186) **[F]**
- Na mesa, o olhar segue o ponteiro com amortecimento de 5% (alvo) e 2,5% (posição) por quadro, e a câmera recua conforme a proporção da tela. [CameraKeyframes.ts L94–L108](https://github.com/henryjeff/portfolio-website/blob/c53c5a50183655eb83d70048403a5084f5d1214c/src/Application/Camera/CameraKeyframes.ts#L94-L108) **[F]** Amortecer por quadro faz 120 Hz andar mais rápido que 60 Hz. **[I]**
- Ruim: avisa no celular que é melhor no desktop e exige START; 0 links na página de fora. **[O]**

**12. Ramen Shop (Jesse Zhou)** — [site](https://www.jesse-zhou.com/) · [repositório](https://github.com/enderh3art/Ramen-Shop) (commit `e838f02`)
- Aproximações com `power1.inOut`, posição e alvo juntos, rotação e zoom desligados na viagem; distância maior em retrato; limites por parada configurados (±18° a ±36° de azimute), embora a rotação fique desligada nelas. [Camera.js](https://github.com/enderh3art/Ramen-Shop/blob/e838f02dc05fee1d685577ea7e71b635bfdf6364/src/Experience/Camera.js#L11-L214) **[F]** Duração 1,5 s em todas. [Controller.js L451–L482](https://github.com/enderh3art/Ramen-Shop/blob/e838f02dc05fee1d685577ea7e71b635bfdf6364/src/Experience/Controller.js#L451-L482) **[F]**
- No toque, o raycaster testa caixas invisíveis em vez das letras do letreiro, e só aceita o clique se houver um dedo e ele não tiver arrastado. [RayCaster.js L376–L451](https://github.com/enderh3art/Ramen-Shop/blob/e838f02dc05fee1d685577ea7e71b635bfdf6364/src/Experience/RayCaster.js#L376-L451) **[F]** A tolerância é de ±10% da distância ao centro da tela, então quase some perto do centro. **[I]**
- Ruim: 0 links e 5 caracteres de texto no DOM depois de carregado. **[O]** Botões travados por tempo fixo. [Controller.js L39–L46](https://github.com/enderh3art/Ramen-Shop/blob/e838f02dc05fee1d685577ea7e71b635bfdf6364/src/Experience/Controller.js#L39-L46) **[F]**

**13. Bartlett Summer Show 2020 (Hello Monday)** — [site](https://summer2020.bartlettarchucl.com/) · [página do estúdio](https://hellomonday.com/work/the-bartlett-school-of-architecture-summer-show-2020) · [Webby](https://www.webbyawards.com/crafted-with-code/bartlett-summer-show/)
- "Andares" empilhados levam a salas; som ambiente e rastros de visitantes dão presença. [estúdio](https://hellomonday.com/work/the-bartlett-school-of-architecture-summer-show-2020) **[F]** Escolher um projeto leva da sala 3D a uma página 2D rolável, e o inverso também; conciliar os dois foi o desafio declarado. [Webby](https://www.webbyawards.com/crafted-with-code/bartlett-summer-show/) **[F]**
- "Index of Works", filtros e links reais por sala (`/room/pg10`) no DOM. Ruim: ~130 MB no desktop; no celular ainda carregava aos 14 s; `user-scalable=no`. **[O]**

**14. Closer to Johannes Vermeer (Rijksmuseum, Fabrique, Q42)** — [caso Q42](https://q42.nl/en/work/johannes-vermeer) · [prêmios](https://blog.q42.nl/awards-vermeer-experience/) · [museu](https://www.rijksmuseum.nl/en/press/rijksmuseum-launches-vermeer-digital-experience-and-extends-exhibition-opening-hours-following-unprecedented-demand)
- Visita narrada e também comparação e coleções livres; a interface recua para segundo plano. [Q42](https://q42.nl/en/work/johannes-vermeer) **[F]** O júri citou média de pelo menos 12 minutos no site. [Q42](https://blog.q42.nl/awards-vermeer-experience/) **[F]** Público de museu, não de contratação. Experiência não aberta. **[NV]**

**15. Joseph Santamaria** — [site](https://joseph-san.com/) · [artigo no Codrops](https://tympanus.net/codrops/2026/04/28/more-than-a-portfolio-building-a-scroll-driven-3d-world-with-something-to-say/) **[NV]** (403 na leitura automática; só vi trecho de busca)
- Trata abrir um projeto como transição para um lugar, com shaders mais simples no celular. **[NV]**
- "Dive into the experience" e "Enter without audio" no fim do carregador; há `noscript`; ~33 MB e a porta aparece entre 6 e 14 s. **[O]**

**16. Coastal World (Merci-Michel)** — [estudo de caso](https://www.awwwards.com/coastal-world-by-merci-michel-wins-site-of-the-month-august-2022.html)
- Constataram que andar num mundo 3D não é fácil para o usuário médio; puseram mapa com teleporte, avisos quando a pessoa parece perdida e ícones que se expandem na aproximação. Retrato nativo com um botão, câmera e FOV ajustados à proporção. Qualidade adaptada pela taxa de quadros, porque detectar GPU é impreciso. [estudo](https://www.awwwards.com/coastal-world-by-merci-michel-wins-site-of-the-month-august-2022.html) **[F]**
- [coastalworld.com](https://coastalworld.com/) hoje redireciona ao site do banco. **[O]** Uma Obra que só existe no link do cliente pode sumir: guardar registro próprio. **[I]**

**17. Kode Sports Club (Merci-Michel)** — [estudo de caso](https://www.awwwards.com/kode-sports-club-by-merci-michel-wins-site-of-the-month-november-2020.html)
- Alterna visão de cima e zonas com transições sem corte; alvo de primeira carga < 10 MB, ficou em 7,6 MB; mapa de 12 MB caiu para ~2 MB sem duplicatas e com Draco. [estudo](https://www.awwwards.com/kode-sports-club-by-merci-michel-wins-site-of-the-month-november-2020.html) **[F]** Site não aberto. **[NV]**

**18. Galaxy Portfolio** — [tópico do autor](https://discourse.threejs.org/t/galaxy-portfolio-an-interactive-zoom-journey-from-milky-way-to-desk/82229)
- Zoom contínuo em sete cenas até um monitor (no celular, até um telefone) com HTML dentro. Pré-renderiza cenas fora da tela no carregamento para não engasgar na primeira transição. [tópico](https://discourse.threejs.org/t/galaxy-portfolio-an-interactive-zoom-journey-from-milky-way-to-desk/82229) **[F]** Site não aberto. **[NV]**

**Complementares**
- [Quarto low-poly em que se voa para dentro do CRT](https://discourse.threejs.org/t/a-low-poly-room-where-you-fly-into-the-crt/92694): HTML real alinhado por homografia; no celular vira terminal em tela cheia. **[F]** O site abriu em branco para mim. **[NV]**
- [Cartier Watches & Wonders](https://www.awwwards.com/watches-wonders-immersive-experience-for-cartier.html): seis alcovas, cada uma com identidade própria dentro de um universo único. **[F]** Mesma tensão das 4 Obras.
- [Noomo Labs](https://www.awwwards.com/noomo-labs-a-hub-for-cutting-edge-immersive-experiences.html): a câmera foi a parte mais difícil; média de quase 2 minutos por visita, dado do próprio estúdio. **[F]**
- [MDX](https://discourse.threejs.org/t/mdx-an-immersive-studio-website-built-with-three-js-gsap-and-astro/93782): mesma pilha da WhiteRoom (Astro, three, GSAP), com DOM por cima para não ser só canvas. **[F]** Carregador ainda na tela aos 14 s ([site](https://mdx.so/)). **[O]**
- [Active Theory](https://activetheory.net/): mandou meu headless para `/unsupported`, com 29 caracteres e nenhum link ou contato. **[O]** Não representa um visitante comum, mas mostra o custo de não ter saída.
- [Little Workshop Showroom](https://showroom.littleworkshop.fr/): entrada em HTML com imagem, explicação, botão "Enter the showroom" e instruções em texto. **[O]**
- [Google Pocket Gallery](https://techcrunch.com/2021/10/14/google-brings-its-3d-pocket-gallery-art-exhibition-experiences-to-the-web): galerias 3D no navegador e no celular, com ou sem AR. **[F]**
- Casos do Codrops que **não consegui abrir** (403) **[NV]**: [portfólio com portas e quartos](https://tympanus.net/codrops/2026/06/11/sketching-the-impossible-a-3d-portfolio-built-without-a-single-3d-model/), [They Call Me Giulio](https://tympanus.net/codrops/2026/04/14/they-call-me-giulio-the-making-of-a-cinematic-cyberpunk-portfolio/), [Aurel's Grand Theater](https://tympanus.net/codrops/2025/05/20/behind-the-curtain-building-aurels-grand-theater-from-design-to-code/), [Fan Museum](https://tympanus.net/codrops/2025/04/08/3d-world-in-the-browser-with-blender-and-three-js/).

### 1.3 O que se repete

- **[I]** Quem vende serviço tende a manter navbar e contato em HTML sobre o 3D (basement, FIRST PAGE, Midwam, Lusion). Quem põe tudo no canvas some para teclado, busca e leitor de tela (Igloo, Ramen Shop).
- **[I]** Nos melhores há dois caminhos paralelos para o mesmo destino: o espacial e a lista. A WhiteRoom já decidiu isso com o Menu de Obras.
- **[O]** Dos 4 sites que abri com movimento reduzido (basement, RIRRI'S, davesocozy, FIRST PAGE), só o davesocozy mudou claramente de formato.

---

## 2. Câmera guiada

### 2.1 Durações e curvas lidas em código

| Fonte | Movimento | Duração | Curva |
|---|---|---|---|
| [basement](https://github.com/basementstudio/website-2k25/blob/439683cacc3bf5643a1c83c7a554df49f6f0328c/src/components/camera/camera-hooks.tsx#L20) **[F]** | entre setores | 1,0 s | easeInOutCubic |
| [Heffernan](https://github.com/henryjeff/portfolio-website/blob/c53c5a50183655eb83d70048403a5084f5d1214c/src/Application/Camera/Camera.ts#L93-L145) **[F]** | padrão / entrar no monitor | 1,0 s / 2,0 s | Quintic.InOut / Bézier (0.13, 0.99, 0, 1) |
| [Heffernan](https://github.com/henryjeff/portfolio-website/blob/c53c5a50183655eb83d70048403a5084f5d1214c/src/Application/Camera/Camera.ts#L184-L188) **[F]** | chegada após carregar | 2,5 s | Exponential.Out |
| [Ramen Shop](https://github.com/enderh3art/Ramen-Shop/blob/e838f02dc05fee1d685577ea7e71b635bfdf6364/src/Experience/Controller.js#L451-L482) **[F]** | entre paradas | 1,5 s | power1.inOut |
| [camera-controls](https://github.com/yomotsu/camera-controls) **[F]** | `smoothTime` / arrastando | 0,25 s / 0,125 s (tempo aproximado até o alvo) | SmoothDamp |

### 2.2 O que a pesquisa diz

- **Animar ajuda a memória do espaço.** Transição animada melhorou a reconstrução do espaço sem piorar o tempo da tarefa. Os autores usaram 1 s por experiência e testes-piloto e deixam o tempo ótimo em aberto; o estudo é 2D. [Bederson e Boltman, 1998](https://www.cs.umd.edu/projects/hcil/jazz/learn/papers/CS-TR-3964.pdf) **[F]**
- **Zoom e deslocamento combinados por velocidade percebida.** Com 26 pessoas, a média preferida de ρ (troca zoom × pan) foi 1,42, com variação grande. [van Wijk e Nuij, 2003](https://vanwijk.win.tue.nl/zoompan.pdf) **[F]** O Mapbox cita esse 1,42 no `curve`. [docs](https://docs.mapbox.com/mapbox-gl-js/api/properties/) **[F]** O modelo é 2D; na WhiteRoom serve para dosar "recuar antes de ir à outra Vitrine". **[I]**
- **Interromper sem tranco.** O método acima tem salto de velocidade no início, no fim e quando o alvo muda. [Reach e North, 2018](https://arxiv.org/pdf/1801.09358) **[F]** Logo, o novo destino deve herdar posição e velocidade. **[I]**
- **Translação com rotação confunde mais; rotação automática enjoa mais.** Em quatro experimentos de VR, a interpolação animada deu melhor percepção dos objetos e o pior enjoo, sobretudo em rotação; juntar os dois movimentos foi o mais difícil de acompanhar. [Rahimi, Banigan e Ragan, 2019](https://www.cise.ufl.edu/~eragan/papers/Rahimi_TVCG2019.pdf) **[F]** É óculos de VR; não achei equivalente para tela comum.
- **Previsibilidade reduz desconforto**, e acelerações curtas e raras também. [Meta Horizon](https://developers.meta.com/horizon/design/locomotion-comfort-usability/) **[F]** Também é VR.
- **Evitar** balanço de câmera, desfoque de movimento e vaivém repetitivo; deixar desligar câmera automática e ajustar sensibilidade; cuidado com movimento atrás de texto. [Xbox XAG 117](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/117) **[F]**
- **Gatilhos na web:** zoom que simula avançar, giro, velocidades múltiplas (parallax), movimento periférico. Remover só os gatilhos e manter o resto. [WebKit](https://webkit.org/blog/7551/responsive-design-for-motion/) **[F]** A entrada no cubo e a Passagem são zoom que simula avançar. **[I]**
- **Interface comum é mais rápida:** 100 a 500 ms, ease-out. [NN/g](https://www.nngroup.com/articles/animation-duration/) **[F]** Vale para painéis e Menu de Obras; a câmera é viagem, não feedback. **[I]**

### 2.3 Olhar, limites, inércia e orientação

- No basement o deslocamento pelo ponteiro tem faixa máxima e amortecimento por tempo de 0,5 s (posição) e 0,25 s (alvo). [camera-hooks.tsx L238–L260](https://github.com/basementstudio/website-2k25/blob/439683cacc3bf5643a1c83c7a554df49f6f0328c/src/components/camera/camera-hooks.tsx#L238-L260) **[F]**
- O `camera-controls` tem limites de azimute e polar, atrito na borda e o evento `rest`, bom para abrir a interface quando a câmera parou aos olhos de quem vê. [README](https://github.com/yomotsu/camera-controls) **[F]** No drei, `PresentationControls` desacelera perto do limite em vez de parar seco. [docs](https://drei.docs.pmnd.rs/controls/presentation-controls) **[F]**
- **O clique deve terminar de frente para a peça.** Nos tours estudados isso não acontecia. 13 de 14 acabaram olhando o chão à procura de pontos; 8 de 14 ficaram presos no zoom; desfazer o último movimento era importante para a maioria e não existia; 12 de 14 não entenderam os limites do espaço, com tentativas em escadas e portas fechadas. O mapa existia escondido e ninguém o via; mostrado, a maioria achou muito útil. [arXiv 2310.11176](https://arxiv.org/pdf/2310.11176) **[F]** (n = 14, idade média 53,7, qualitativo.)
- Navegação assistida e experiência com jogos em museus: o [artigo da Springer](https://link.springer.com/article/10.1007/s10209-023-01034-6) parece relevante, mas não abriu. **[NV]**

### 2.4 Regras normativas

- Movimento disparado por interação deve poder ser desligado, salvo se essencial. [WCAG 2.3.3, AAA](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) **[F]**
- Movimento automático com mais de 5 s ao lado de outro conteúdo precisa de pausar, parar ou esconder. [WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) **[F]** Atinge Mini-mundos animados em loop e a rotação do passaporte da TraceFarm. **[I]**
- Tudo que se faz arrastando precisa de alternativa por ponteiro simples; o exemplo é o mapa com botões de direção. [WCAG 2.5.7, AA](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) **[F]** Gestos de trajeto ou de vários dedos também, e teclado não conta como alternativa. [2.5.1, A](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html) **[F]**
- Acionar ao soltar, com chance de cancelar. [2.5.2](https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html) **[F]**

---

## 3. Ortográfica para perspectiva sem salto

### 3.1 Técnicas

**A. Dolly zoom a partir de FOV minúsculo (recomendada).**
- Altura visível na distância `d`: `h = 2·d·tan(fov/2)`. [Unity, frustum](https://docs.unity3d.com/2018.3/Documentation/Manual/FrustumSizeAtDistance.html) **[F]** Fixar `h` no plano do alvo e recalcular o FOV a cada quadro mantém o tamanho do alvo. [Unity, dolly zoom](https://docs.unity3d.com/2018.3/Documentation/Manual/DollyZoom.html) **[F]**
- No fórum do three.js a receita é a mesma: afastar, reduzir o FOV e trocar para ortográfica quando já não se distingue; a volta é o inverso. [tópico 9470](https://discourse.threejs.org/t/how-to-animation-switch-camera-from-perspective-to-orthographic-like-3d-program-maya-blender-unity-etc-in-three-js/9470) **[F]**

**B. Um parâmetro `p` na matriz.** Câmera no centro do plano de foco e `p` como tangente do ângulo do raio: 0 é ortográfica, > 0 é perspectiva; o plano de foco não muda de tamanho. A última linha da matriz é `[0 0 −p 1]`. [reverse-perspective-threejs](https://github.com/bntre/reverse-perspective-threejs) **[F]**

**C. Interpolar as duas matrizes elemento a elemento.** Usado no Unity, com curva quadrática num sentido e raiz quadrada no outro. [Unity Discussions](https://discussions.unity.com/t/fluent-animation-from-orthographic-to-perspective-projection/87871) **[F]** No Babylon a saída é congelar ou sobrescrever a matriz. [fórum](https://forum.babylonjs.com/t/dynamic-camera-projection-matrix/4256) **[F]**

**D. Troca seca com frustum equivalente.** Copia a posição e dimensiona a ortográfica pela largura vista na distância do alvo. [gist](https://gist.github.com/nickyvanurk/9ac33a6aff7dd7bd5cd5b8a20d4db0dc) **[F]** Só é invisível com FOV muito pequeno ou cena quase plana. **[I]**

### 3.2 Por que B e C são perigosas no three r187

- O tipo da câmera vira uniforme: `isOrthographic = camera.isOrthographicCamera`. [WebGLRenderer.js L2645](https://github.com/mrdoob/three.js/blob/r187/src/renderers/WebGLRenderer.js#L2645) **[F]** Ele muda a direção de visão na iluminação ([lights_fragment_begin L18](https://github.com/mrdoob/three.js/blob/r187/src/renderers/shaders/ShaderChunk/lights_fragment_begin.glsl.js#L18)) e nos reflexos ([envmap_fragment L8](https://github.com/mrdoob/three.js/blob/r187/src/renderers/shaders/ShaderChunk/envmap_fragment.glsl.js#L8)). **[F]** Trocar a classe no meio pode dar salto de brilho em material especular mesmo com a geometria alinhada; difuso puro sofre menos. **[I]**
- Sprites, pontos, profundidade logarítmica e linhas grossas testam se `projectionMatrix[2][3] == −1`. [LineMaterial.js L127](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/lines/LineMaterial.js#L127) · [sprite L21](https://github.com/mrdoob/three.js/blob/r187/src/renderers/shaders/ShaderLib/sprite.glsl.js#L21) **[F]** Uma matriz intermediária cai no ramo errado. **[I]**
- O `Raycaster` usa raios paralelos ou saindo da câmera conforme a classe. [Raycaster.js](https://github.com/mrdoob/three.js/blob/r187/src/core/Raycaster.js) **[F]** Com matriz interpolada à mão o clique pode errar. **[I]**

### 3.3 Quanto FOV é invisível (conta minha)

Cubo isométrico com 60% da altura de uma tela de 900 px, plano de foco no centro do cubo, desvio máximo entre vértices projetados pelas duas câmeras do three 0.187:

| FOV | 0,5° | 1° | 2° | 5° | 10° | 20° | 50° |
|---|---|---|---|---|---|---|---|
| desvio máximo (px) | 0,25 | 0,50 | 1,0 | 2,5 | 5,1 | 10,5 | 29,6 |

- **[I]** Trocar em 0,5°. O desvio cresce com a altura em pixels físicos: em 3× DPR, 0,25 vira 0,75. Outra saída é usar a perspectiva de 0,5° desde o início da splash 3D e dispensar a troca.
- **[I]** Animar `tan(fov/2)`, que é proporcional a `1/d`, com ease-in-out: assim a perspectiva aparece em ritmo mais uniforme. Animar `d` em linha reta de 300 a 3 faz tudo acontecer no fim.
- **[I]** Ajustar `near` e `far` por quadro, justos ao cubo. Se faltar precisão, o three tem [`reversedDepthBuffer`](https://threejs.org/docs/pages/WebGLRenderer.html), que exige `EXT_clip_control`. **[F]**
- **[I]** Três cuidados com o código atual: `src/scripts/splash/cena/camera.ts` usa frustum assimétrico (`deslocamentoX/Y`), então a perspectiva precisa de `setViewOffset` ou das mesmas bordas em `makePerspective`; o HLR em `cena/linhas/visibilidade.ts` está tipado para `OrthographicCamera`, então as linhas devem sumir antes da mudança de projeção ou ser testadas com ela; aos 2,60 s o código troca o 3D por SVG, e é esse trecho que o ADR 0001 refaz.
- **[I]** A decisão é câmera no mesmo eixo, nada gira, ~1,5 s. Coerente com a seção 2.2: juntar translação, rotação e FOV é o pior caso. Sobra um ponto a fechar no protótipo: o eixo da logo olha para baixo, e pousar à altura dos olhos sem mudar a inclinação mostra muito piso. Se a inclinação mudar, concentrá-la no fim da descida, com a perspectiva já aberta.
- **[I]** Dentro de 1,5 s, a perspectiva pode nascer no primeiro terço, com o cubo quase parado na tela.

### 3.4 Passagem

- Duas cenas em alvos de renderização e um passe que mistura por shader. [Unseen](https://www.awwwards.com/unseen-studio-by-unseen-studio-wins-sotm-february-2023.html) **[F]** No drei, `MeshPortalMaterial` mistura mundo e portal com `blend` de 0 a 1, animável quando a câmera chega perto. [docs](https://drei.docs.pmnd.rs/portals/mesh-portal-material) **[F]**
- **[I]** Para "o mesmo Quarto se transforma", a mistura deve nascer da Vitrine (máscara em espaço de mundo que cresce do Objeto-símbolo), não cobrir a tela inteira de uma vez.
- Compilar antes: `compileAsync` usa `KHR_parallel_shader_compile` e evita o engasgo. [three](https://threejs.org/docs/pages/WebGLRenderer.html) · [MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) **[F]**

---

## 4. Celular em retrato

- **Três estratégias reais:**
  1. Canvas como cenário, sem toque, página rola normal. [basement](https://github.com/basementstudio/website-2k25/blob/439683cacc3bf5643a1c83c7a554df49f6f0328c/src/components/scene/index.tsx#L181-L184) **[F]**
  2. Tela cheia sem rolagem, canvas com `touch-action: none` e barra HTML fixa embaixo. [RIRRI'S](https://world.irisli.dev/) **[O]**
  3. Vertical para a página e horizontal para o 3D. É o padrão do `model-viewer`: `touch-action` começa em `pan-y` e só aceita `pan-y`, `pan-x` ou `none`. [docs](https://github.com/google/model-viewer/blob/master/packages/modelviewer.dev/data/docs.json) **[F]**
- Quando o navegador assume a rolagem, a página recebe `pointercancel`; mudar `touch-action` no meio do gesto não tem efeito. [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action) · [Pointer Events](https://www.w3.org/TR/pointerevents3/) **[F]** Tratar `pointercancel` como fim do arrasto, sem clique. **[I]**
- `touch-action: none` pode impedir o zoom de quem enxerga pouco; `pan-y` combina com `pinch-zoom`. [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action) **[F]** [RIRRI'S](https://world.irisli.dev/) e [Bartlett](https://summer2020.bartlettarchucl.com/) usam `user-scalable=no`. **[O]**
- **Mapas embutidos** resolvem o mesmo conflito com gesto cooperativo: rolar move a página e o mapa exige dois dedos. [Google Maps](https://developers.google.com/maps/documentation/javascript/interaction) · [Mapbox](https://docs.mapbox.com/mapbox-gl-js/example/cooperative-gestures/) **[F]** Serve à Demonstração dentro da Exposição; não ao Quarto. **[I]**
- **Scrolljacking** trouxe mais dor que benefício nos testes; pior no celular, com texto e quando a rolagem vertical vira movimento horizontal; navegação fixa ajuda a escapar. [NN/g](https://www.nngroup.com/articles/scrolljacking-101/) **[F]** "Rolar vai para a próxima Obra" é uma forma disso: um gesto = uma Obra, trava até a câmera assentar, nunca dentro da Exposição. **[I]**
- **Alvos:** mínimo 24×24 px CSS ou espaçamento equivalente. [WCAG 2.5.8, AA](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) **[F]** Recomendação física de 1 × 1 cm. [NN/g](https://www.nngroup.com/articles/touch-target-size/) **[F]** No canvas: caixas invisíveis (ficha 12), medidas em pixels projetados e não em unidades 3D. **[I]** O [erro de toque em retrato do RIRRI'S](https://discourse.threejs.org/t/rirris-a-rainy-night-convenience-store-as-a-portfolio/95930) **[F]** mostra o risco de alvos próximos. **[I]**
- **Retrato:** não travar a orientação. [WCAG 1.3.4](https://www.w3.org/WAI/WCAG22/Understanding/orientation.html) **[F]** Recuar a câmera conforme a proporção é comum: [Heffernan](https://github.com/henryjeff/portfolio-website/blob/c53c5a50183655eb83d70048403a5084f5d1214c/src/Application/Camera/CameraKeyframes.ts#L106-L107), [Ramen Shop](https://github.com/enderh3art/Ramen-Shop/blob/e838f02dc05fee1d685577ea7e71b635bfdf6364/src/Experience/Camera.js#L17-L26), [Coastal World](https://www.awwwards.com/coastal-world-by-merci-michel-wins-site-of-the-month-august-2022.html). **[F]** Com 4 Vitrines, o retrato provavelmente mostra 1 ou 2 por vez; o resto precisa ser anunciado por rótulo, setas ou contador. **[I]**
- **Navegação no celular:** menu escondido foi usado em 57% dos casos contra 86% com navegação combinada. [NN/g, n = 179](https://www.nngroup.com/articles/hamburger-menus/) **[F]** Barra de abas serve a poucas seções. [NN/g](https://www.nngroup.com/articles/mobile-navigation-patterns/) **[F]** A WhiteRoom tem poucas. **[I]**

---

## 5. Conversão

**O que tem base**
- Comunicar a proposta em 10 s para ganhar minutos de atenção; a chance de sair é muito alta nos primeiros segundos. [NN/g](https://www.nngroup.com/articles/how-long-do-users-stay-on-web-pages/) **[F]**
- 1 s mantém o fluxo do pensamento; 10 s é o limite da atenção, e acima disso é preciso indicador e saída. [NN/g](https://www.nngroup.com/articles/response-times-3-important-limits/) **[F]**
- Sites pouco complexos e com cara familiar foram julgados mais atraentes; a complexidade pesa já em 17 ms de exposição. [Tuch et al., 2012](https://research.google/pubs/the-role-of-visual-complexity-and-prototypicality-regarding-first-impression-of-websites-working-towards-understanding-aesthetic-judgments/) **[F]** Um quarto branco legível ajuda; home sem navbar reconhecível joga contra. **[I]**
- **Contato:** link na navegação e no rodapé; as pessoas procuram no canto superior direito ou no rodapé; formulário só em adição ao telefone. [NN/g](https://www.nngroup.com/articles/contact-us-pages/) **[F]** Contato fácil e organização real sustentam credibilidade. [Stanford](https://credibility.stanford.edu/guidelines/index.html) **[F]** Em B2B, a credibilidade vem antes de a pessoa dar seus dados. [NN/g](https://www.nngroup.com/articles/b2b-usability/) **[F]**
- Navegação escondida reduz a descoberta em mais de 20% e, no desktop, as tarefas levam ao menos 39% mais tempo. [NN/g](https://www.nngroup.com/articles/hamburger-menus/) **[F]** Sustenta deixar o acesso às Obras à vista no desktop. **[I]**

**O que existe, mas não responde à pergunta**
- Loja imersiva com óculos e luva aumentou engajamento e intenção de compra. [Bristol](https://research-information.bris.ac.uk/en/publications/to-immerse-or-not-experimenting-with-two-virtual-retail-environme/) **[F]** Varejo em laboratório.
- Site de agência de marketing com 3D avaliado por UEQ: a página não traz n nem resultado. [Hrčak](https://hrcak.srce.hr/en/342487) **[F]** Vale ler o PDF.
- 12 min médios ([Vermeer](https://blog.q42.nl/awards-vermeer-experience/)) e quase 2 min ([Noomo](https://www.awwwards.com/noomo-labs-a-hub-for-cutting-edge-immersive-experiences.html)): engajamento relatado, sem comparação nem conversão. **[F]**
- Testes A/B de 3D em e-commerce vêm quase todos de fornecedores de 3D; não abri e não uso. Os números de Google e Deloitte sobre velocidade e rejeição não abriram na fonte. **[NV]**

**Onde não encontrei evidência**
- Se cliente de software house contrata mais, ou menos, por causa de portfólio 3D.
- Quantos segundos de abertura são toleráveis num portfólio, e o efeito de um "pular". O mais perto são os limites de 1 s e 10 s e a regra dos 5 s da WCAG; o resto é inferência.
- O efeito de repetir a splash. A decisão atual é splash em todo carregamento da home, e só barra em link direto (`docs/decisoes-galeria.md`). Quanto mais se vê uma animação, mais curta e sutil ela deve ser. [NN/g](https://www.nngroup.com/articles/animation-duration/) **[F]**

---

## 6. Acessibilidade e SEO em WebGL

- `<canvas>` sozinho é um bitmap sem semântica. [MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/canvas) **[F]** A especificação pede relação um para um entre regiões interativas e elementos focáveis no conteúdo alternativo. [HTML](https://html.spec.whatwg.org/multipage/canvas.html#best-practices) **[F]**
- **DOM paralelo sincronizado.** `@react-three/a11y` usa papéis `button`, `link` e `content` e expõe `prefers-reduced-motion`. [docs](https://a11y.docs.pmnd.rs/introduction) **[F]** No fórum do three, o conselho mais detalhado é DOM semântico sincronizado, atalho direto às seções e não esconder com `display: none`. [tópico](https://discourse.threejs.org/t/accessibility-for-3d-websites/87092.md?page=1) **[F]**
- **Em produção:** bandeja de botões por Tab e versão sem 3D ([RIRRI'S](https://world.irisli.dev/) **[O]**); página HTML por movimento reduzido ([davesocozy](https://davesocozy.com/) **[O]**); espelho em texto e devolução do espaço do canvas ([basement](https://basement.studio/ai) **[F]**).
- **Foco ao trocar de rota:** o foco se perde com a tela anterior; mover para o `h1` (`tabindex="-1"`) só em mudança de rota, não na primeira carga. [BBC GEL](https://bbc.github.io/gel/foundations/routing/) **[F]** Link de pular é o primeiro item interativo. [WCAG G1](https://www.w3.org/WAI/WCAG22/Techniques/general/G1) **[F]**
- **Astro:** `transition:persist` mantém elementos entre páginas; o `ClientRouter` anuncia a rota (título, depois `h1`) e desliga as animações de transição com movimento reduzido. [docs](https://docs.astro.build/en/guides/view-transitions/) **[F]** É candidato para o canvas vivo; a continuidade do WebGL precisa de teste. **[I]**
- **Movimento reduzido:** oferecer variante e ouvir a mudança da preferência em JS. [web.dev](https://web.dev/articles/prefers-reduced-motion) **[F]** Se o movimento carrega significado, trocar por outra indicação visual. [WebKit](https://webkit.org/blog/7551/responsive-design-for-motion/) **[F]** No Mapbox, só animação marcada `essential` ignora a preferência. [docs](https://docs.mapbox.com/mapbox-gl-js/api/properties/) **[F]**
- **SEO:** History API em vez de fragmentos; links `<a href>`; pré-renderizar; título e descrição únicos. [Google](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) **[F]** Uma URL por idioma, `hreflang` recíproco e `x-default`. [Google](https://developers.google.com/search/docs/specialty/international/localized-versions) **[F]** Astro organiza rotas por idioma. [docs](https://docs.astro.build/en/guides/internationalization/) **[F]**
- **LCP** considera imagem, vídeo e bloco de texto; canvas não está na lista; meta 2,5 s no p75. [web.dev](https://web.dev/articles/lcp) **[F]** Logo, o texto HTML deve existir e poder ser pintado cedo; o que a splash cobrir precisa ser medido. **[I]** **INP** bom é ≤ 200 ms. [web.dev](https://web.dev/articles/inp) **[F]**
- **Falhas:** tratar perda de contexto e permitir qualidade menor. [MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) **[F]**
- **O que se perde sem isso:** sem JavaScript, [Igloo](https://www.igloo.inc/) entrega 12 caracteres e [basement](https://basement.studio/) ~2,9 mil. **[O]**

---

## 7. Recomendações para a WhiteRoom (todas **[I]**)

1. **Projeção.** `PerspectiveCamera` de 0,5° na fase 3D da splash, ou troca em 0,5°, com o mesmo enquadramento assimétrico; animar `tan(fov/2)` e derivar `d`. Gate: desvio ≤ 0,5 px físico no quadro da troca (calibrar o FOV pelo DPR) e nenhum salto de luz.
2. **Chegada.** Montagem até 2,60 s + entrada de ~1,5 s dá cerca de 4,1 s, o que cabe no limite de 5 s da WCAG e longe do teto de 10 s. Pular por clique, toque, tecla ou rolagem, sempre caindo na pose final do Quarto, com botão "Pular" visível. Como a splash da home toca em toda carga, vale medir quantos pulam a partir da segunda e, se forem muitos, encurtar só essas.
3. **Um elemento HTML para cada Vitrine.** `<a href>` real, na ordem do Quarto, com rótulo (nome e o que é). A decisão atual mostra o nome ao passar o mouse ou focar; no toque não há passar o mouse, então lá o nome da Vitrine enquadrada fica visível. Foco no link aproxima a câmera; Enter entra. Canvas com `aria-hidden` e fora do Tab. Uma URL por idioma com `hreflang`.
4. **Aproximação.** 1,0 a 1,2 s, ease-in-out, interrompível, herdando velocidade; terminar sempre de frente para a Vitrine. Entre Vitrines distantes, recuar um pouco antes. Volta pelo mesmo caminho em 0,8 a 1,0 s por botão fixo, Esc e "voltar" do navegador, um nível por vez.
5. **Olhar.** Ponteiro move no máximo 2° a 4°; arrasto até ±30° na horizontal e ±10° na vertical, desacelerando na borda; sem inclinar o horizonte, sem balanço ocioso, sem giroscópio. Setas visíveis como alternativa ao arrasto. Amortecer por tempo (`1 − e^(−k·dt)`), não por quadro.
6. **Retrato.** Composição própria, não o desktop recortado. Quarto em tela cheia sem rolagem de página, `touch-action: pan-y pinch-zoom`: arrasto horizontal é do 3D. Barra inferior com Obras e Contato. Clique só vale com deslocamento < 10 px e ao soltar; caixa de toque projetada ≥ 48 px e sem sobreposição. "Rolar para a próxima" por toque precisa de protótipo: é o gesto em conflito.
7. **Exposição.** Canvas como palco sem capturar toque; texto HTML rola normal sobre fundo opaco o bastante; cena quieta enquanto se lê. A Demonstração tem área própria, botão "Interagir"/"Sair", alternativa sem arrasto e Esc. "Próxima Obra" ao fim, por link.
8. **Contato.** Item fixo no canto superior direito; no fim de cada Exposição, chamada ligada àquela Obra, com e-mail ou WhatsApp além do formulário. Uma frase HTML na chegada dizendo o que a WhiteRoom faz, visível bem antes dos 10 s.
9. **Movimento reduzido.** Quarto já montado, seleção por esmaecimento de ~200 ms, Passagem como troca de cor e luz sem deslocamento, Mini-mundos parados. A decisão atual é a versão em HTML, que tem precedente no davesocozy; oferecer nela o link "ver em 3D" e, no 3D, um botão para sair, porque nem todos configuram o sistema. Pausa para loops acima de 5 s.
10. **Carregamento, falha e medida.** HTML e Quarto primeiro; compilar a próxima Exposição com `compileAsync` durante a parada na Vitrine e responder ao clique no mesmo quadro. Alvo de 5 MB e teto de 10 MB na primeira carga; DPR adaptado pela taxa de quadros. Sem WebGL: lista com as mesmas URLs. Medir splash pulada, tempo até a primeira Obra, Vitrine × Menu de Obras, Demonstração usada e contato: é a única forma de ter evidência própria.

### 5 armadilhas (todas **[I]**)

1. **Interpolar a matriz ou trocar de classe de câmera no meio do plano.** Geometria alinhada; luz, linhas e cliques errados (seção 3.2).
2. **Conteúdo atrás de portão.** "Entrar" obrigatório, carregador sem saída e interface só em WebGL barram o cliente com pressa, o leitor de tela e o buscador.
3. **Um gesto com três sentidos.** Arrastar para olhar, passar de Obra e rolar a página ao mesmo tempo. Com `user-scalable=no`, exclui gente.
4. **Cenário que promete.** 12 de 14 pessoas do estudo da seção 2.3 não entenderam os limites do espaço, e portas fechadas e escadas foram os exemplos. A porta já leva a contato e time: precisa parecer clicável. Janela e recortes do W e do R não levam a nada: não podem reagir nem mudar o cursor.
5. **Cinema repetido.** Aproximação (~1 s) e Passagem (1,6 a 2,4 s decididos) somam até 3,4 s por Obra, perto do teto das aproximações lidas em código (2 s por movimento), e sem desfazer viram atrito na terceira Obra. A segunda Passagem da sessão deve usar o mínimo da faixa, aceitar interrupção e o Menu de Obras deve cortar a aproximação.

---

## Limites desta pesquisa

- Codrops recusou leitura automática (403) e não contornei. Springer, Think with Google, Deloitte e a página de motion da Apple não abriram com conteúdo.
- Nenhum teste em aparelho físico, com leitor de tela ou com pessoas. As fichas 14, 16, 17 e 18 dependem do relato dos autores.
- Páginas web foram lidas por extração automática com resumo, sem conferência palavra por palavra. Código de repositórios e os PDFs do arXiv 2310.11176, Bederson, van Wijk, Reach e Rahimi foram lidos em texto, em partes.
- Enjoo e conforto vêm de VR; a transposição para tela é inferência.
- Não achei estudo sobre a combinação específica "logo vira quarto"; a recomendação 2 precisa de teste com pessoas.
