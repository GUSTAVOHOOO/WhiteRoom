# P1, rodada 3: luz do sol de verdade

Você é um construtor novo. Leia nesta ordem: `docs/gauntlet/p1/briefing.md`, `docs/gauntlet/p1/estado.md`, este arquivo e o código em `src/scripts/prototipo-p1/`. Não leia o resto da documentação.

## O que o dono disse depois de assistir
"O sol real fica mais massa, mas a sombra tá muito falsa, temos que melhorar isso. O sol real ficou mais bonito, os outros não ficaram bons não."

Portanto: a variante A (um sol real, sombra projetada de verdade pela geometria) é a base. **B e C saem do código.** Nada de letra desenhada no piso. A missão é fazer a luz da A parecer luz.

## Por que parece falsa hoje (veja `rodada-2/capturas/1440x900-t-1.50s-variante-a.png`)
1. A sombra é um cinza único (#C6C5C1) colado em piso, paredes e batentes: plano na sombra e plano na luz ficam com a mesma cor seja qual for a orientação. Não existe forma.
2. Borda com a mesma nitidez a 10 cm ou a 1 m do objeto que projeta.
3. Nenhuma luz do céu, embora o topo seja aberto; nenhum rebatimento do piso claro; nenhuma oclusão nos cantos; nenhuma temperatura de cor.
4. Quase tudo está na sombra: o sol entra por frestas finas e o quarto branco vira um quarto cinza.
5. Restos da splash (sombras pintadas, máscaras, ignorar sombra) ainda misturados.

## O que fazer, em ordem
**Antes de tudo, leia e faça `briefing-r3b.md` (a sala maior). A luz depende da forma da sala.**

### 1. Modelo de luz coerente em todas as superfícies do Quarto
Um só modelo para piso, paredes do fundo, batentes, topo e faces internas de W e R:
- sol direcional com N·L, levemente quente;
- luz do céu pelo topo aberto, levemente fria: mais forte no alto e no meio do piso, caindo nos cantos e na base. Prefira fórmula analítica (fator de forma de abertura retangular ou oclusão de caixa) a pós-processamento;
- rebatimento simples: parte do piso iluminado devolve luz quente para a base das paredes;
- escurecimento de contato nos encontros de planos, curto e suave;
- sombra com matiz (fria e clara), nunca cinza neutro chapado. É um quarto branco: a área em sombra continua clara e legível.
Continua estilizado: superfícies limpas, sem textura, sem ruído visível, sem faixa de gradiente (banding) e sem pós-processamento. Linha fina continua.

### 2. Borda de sombra que se abre com a distância
Nítida perto de quem projeta e mais macia longe (PCSS simplificado ou equivalente barato no shadow map). Sem serrilhado, sem granulado, sem "peter panning", sem luz vazando nos cantos. Durante a descida a sombra se move com o sol, sem tremular nem pular.
Entregue também `?borda=dura` (a mesma luz, borda dura) para o dono comparar, porque a decisão antiga era sombra dura de 2 tons.

### 3. Deixar o sol entrar
- Escolha azimute e elevação finais para que as manchas de sol no piso e nas paredes sejam o desenho principal: formas grandes, claras, que se reconhece virem dos vãos do W e do furo e da perna do R. A letra não precisa caber inteira no piso: pode subir pela parede. Meta: quem viu a logo se montar reconhece de onde veio cada mancha.
- A espessura de 0,135 fecha os vãos. É permitido que as paredes W e R projetem sombra por um projetor próprio, mais fino e invisível (só castShadow), com o perfil real de `w.svg` e `r.svg`, no plano interno da parede e com a projeção física do sol. Meça a diferença e mostre as duas (`?projetor=espesso` e o padrão). Se o fino contradisser o que se vê (por exemplo, o batente espesso ao lado da mancha), ache o meio-termo.
- Pelo menos 35% do piso visível com sol direto em paisagem e em retrato, e as duas paredes do fundo com leitura diferente entre si.

### 4. Sala ampla
Virou padrão e prioridade: ver `briefing-r3b.md`.

### 5. Defeitos vistos pelo orquestrador
- Perto de t = 0,70 s a parede esquerda do fundo passa de escura para clara de repente (um quadro). Tem de ser contínuo. Adicione ao gate: luminância média de cada plano (parede esquerda, direita, piso), amostrada a 60 Hz de 0 a 1,5 s, sem degrau (defina o limite).
- Pontilhado fraco nas emendas da face ocre do R e do topo branco perto de t = 0,75 s (fresta entre malhas coplanares). Elimine.
- A abertura do quadro corta porta e janela. Dentro do que a luz permitir, mostre mais delas.

## O que não muda
Troca de projeção, dolly zoom, trajetória sem guinada nem rolagem, duração, pular, movimento reduzido, linhas da rodada 2 e os limites de `briefing.md`. Em t = 0 o quadro continua igual ao da splash (0% de pixelmatch): a luz nova entra por mistura contínua depois.

## Entrega
- `tools/gauntlet/p1-rodada.mjs` atualizado e `node tools/gauntlet/p1-rodada.mjs 3` executado. A antiga legibilidade de letra no piso vira: fração do piso com sol direto, contraste e contagem de manchas nomeadas (2 vales do W, furo do R, vão sob o R), largura da penumbra medida perto e longe, degrau de luminância por plano. Confira também o custo: tempo de quadro a 1440x900 e em 390x844 dpr3 com CPU 4x mais lenta, contra a rodada 2.
- Folhas de contato em paisagem e retrato (padrão), e uma prancha `comparacao-luz.png` com o quadro final nas 4 versões: padrão, borda=dura, projetor=espesso e sala=cubo, em 1440x900 e em 390x844.
- `estado.md` atualizado (até 120 linhas), check e build com 0 erros, commit (inclua este briefing).
- OLHE suas imagens em tamanho cheio e compare com fotos que você conhece de sol entrando em quarto branco. Se ainda parecer recorte de papel cinza, não terminou.
- Memória curta: 1 servidor (porta 4406) e 1 navegador, derrube tudo no fim. Contexto até 45%: se apertar, pare depois do item completo, atualize estado.md e diga o que falta.

worker_done: hash, tabela PASS/FAIL, parâmetros finais da luz, custo por quadro e as 3 maiores fraquezas visuais.
