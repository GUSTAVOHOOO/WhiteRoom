# Q24: a passagem da splash para a sala, sem defeito

Você é o construtor do conserto. Trabalhe só na sua worktree, que nasceu da integração `GUSTAVOHOOO/galeria-q23-home` (`49927cd`). Nunca faça push. É produto: código limpo e tipado, em português, com os termos do `GLOSSARY.md`.

## Leia primeiro
1. `GLOSSARY.md`; `docs/decisoes-galeria.md`, de "P1 aprovada" ao fim
2. **O laudo:** `git merge --no-edit 28f3dcb` (só documentos) e leia `docs/gauntlet/q3/analise-quadros/{laudo.md,defeitos.png,curvas.png,medir.mjs}`
3. `src/scripts/quarto/{linhas,materiais,geometria,camera,quarto,luz,parametros}.ts`, `src/scripts/splash/cena/{pecas,cubo}.ts` e `cena/linhas/`
4. Imagens do orquestrador, para ver o defeito quadro a quadro com o relógio travado: `C:/Users/Windows 11/AppData/Local/Temp/claude/09dfb9aff0020d85/88d6c34b-5914-4c8c-b97d-4bc989c7f8fc/scratchpad/folha-rl-folha0.png` e `rw-b.png` (mesma pasta)

## O dono disse
"tem alguns frames antes da logo virar o quarto, tá o R bugando no W"; "dentro do cubo o chão tá com uma cor diferente em lugares que tem luz, como se tivesse chão fora do cubo e um dentro que é diferente"; "quando sai da splash e entra na sala as sombras estão bugadas e a imagem buga, um pequeno glitch".

## O que já foi resolvido (confirme, não refaça)
#1 clarão, #2 salto de 7 px e #17 travada: a Q2 já resolve na home. #6 caixa escura e #10 sombra do passaporte: a integração já mexeu. Se algum ainda reprovar na sua medida, conserte.

## O que fazer, nesta ordem, um commit por item
1. **Contorno e o R no W (#3, #12, #15).** Em `t = 0` as linhas 3D têm de mostrar exatamente as arestas que o HLR da splash mostra: nem a linha que corta o topo do pilar do W, nem as duas do pé, e com as que faltam (bordas do W e da lâmina do R, porta, encontro em bico no pé do R). Use as mesmas malhas e recortes do HLR (`malha-r-corpo` + `quina`), não o `malha-r-solido`. A troca do SVG pela linha 3D é invisível: nada de contorno duplo, buraco, dente ocre ou degrau de espessura; a espessura cai de forma contínua até o traço fino da sala. Bordas suaves (antisserrilhado de verdade nas linhas, em dpr 1 também).
2. **Topo branco único (#5).** Uma superfície só, do W ao R às Paredes do fundo: sem faixa cinza nas emendas e sem roer o contorno. Retire os selos e os `polygonOffset` negativos que deixarem de ser precisos.
3. **Um sol, uma sombra (#4).** Hoje a sombra dura da splash e a da sala são duas contas que se cruzam. Em qualquer instante cada objeto projeta **uma** sombra em cada parede: mesma direção do sol (a trajetória dele é aprovada, não mude), mesma borda; o que muda de forma contínua é a maciez (dura em `t = 0`, a penumbra da sala no fim) e as cores (dois tons para a luz da sala). Os truques pintados da splash (sombra do vão em diagonal, "ignorar sombra interna") se dissolvem sem sobrar mancha nem sumir no meio. A cunha da quina do fundo se move e clareia junto com o sol, sem cair de 100% para 20% em 0,1 s.
4. **Um chão só (#7).** Enquanto o piso é visto de fora (vãos do W e do R, porta, janela), ele continua para fora do cubo, na mesma cor do fundo onde há sol, e a sombra do W e do R atravessa a borda e se dissolve com a distância. Não existe quadrado creme nem corte reto. O tom final da sala entra aos poucos, quando a câmera já está dentro. Pela porta, o chão de fora e o de dentro são o mesmo.
5. **Máscara do R (#8).** Em `t = 0,84` a parede do fundo estoura de um quadro para o outro. Revele de forma contínua, ou quando a parte mascarada estiver de fato atrás do R na tela.
6. **Tampa do vidro no piso (#9).** Vidro e barras não aparecem enquanto o topo da Vitrine estiver abaixo do piso; ao cruzar, nascem do chão.
7. **Pequenos, se couber:** degraus na sombra da base da SETAC² (#14) e arestas do vidro em dpr 1 (#16). O #13 (texel que cresce) só se não mudar a pose final. O #11 **não**: é a trajetória, aprovada.

## Invariantes
- `t = 0`: 0,0000% contra o último quadro da splash, em 1440x900, 1920x1080 dpr 1,25 e 390x844 dpr 3.
- Pose final (`t = 1,50`): 0,00% contra a `49927cd` fora dos itens 6 e 7 e do chão visto pela porta e pela janela (máscara mostrada).
- Trajetória, duração, sol, composição, Vitrines, header: não mexa. A integração ainda está terminando o header e os gates em outra worktree: não toque em `global.css`, `Header.astro`, `logo-header.ts` nem `controlador.ts`.
- 0 compilações na descida; quadro até 10% mais caro que a `49927cd`; nenhum acima de 50 ms com CPU 4x.

## Gate (`tools/gauntlet/q24-rodada.mjs`, porta 4421, build de produção)
Transforme `medir.mjs` em gate com os limiares do laudo, mais:
1. **Relógio travado na home de verdade** (`/`): `page.clock.install()`, espere `animando`, `page.clock.pauseAt(...)`, `runFor(17)` e uma captura por quadro de 2,45 a 4,20 s de animação, 3 tamanhos. O salto entre quadros vizinhos, medido pela segunda diferença por região (topo, pé do R, quina da frente, quina do fundo, piso dentro, piso fora), até 8 sRGB.
2. Nenhum pixel escuro dentro do topo branco e nenhum cinza nas emendas; cada aresta visível com 98% de cobertura; espessura sem degrau maior que 0,3 px por quadro.
3. Uma sombra por objeto: nas Paredes do fundo, uma borda só por oclusor (conte transições ao longo de 12 linhas de amostra); contraste da cunha sem queda maior que 12% por quadro.
4. Piso: diferença dentro x fora ao sol de até 3 sRGB até a câmera passar da borda; sem gradiente em linha reta na borda do cubo.
5. A `49927cd` **reprova** em 1 a 4. Sabotagens: aresta extra de volta, selo de volta, máscara em degrau.
6. `q1` (com `&vazio`), `q2`, `q3` e `q23` continuam passando: onde a comparação com a Q1 mudar de propósito (linhas, sombra, piso entre 0 e 0,9 s), liste o que mudou e por quê; nenhum limite afrouxado.

Artefatos em `docs/gauntlet/q24/rodada-1/` (até 8 MB): folhas de **quadros seguidos** em recorte ampliado 2x das seis regiões, antes e depois; `defeitos-depois.png` no mesmo formato do laudo; `notas.md`. **Percorra os quadros em tamanho cheio**, um por um, antes de entregar: gate verde não quer dizer peça certa.

Máquina compartilhada: 1 servidor, 1 navegador, sem gates em paralelo, derrube o seu pelo PID da porta, nunca `taskkill` por nome. **Portas 4414 e 4420 e o `cloudflared` são do dono: não derrube.** `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%: se apertar, pare num passo verde e escreva `docs/gauntlet/q24/estado.md` (até 100 linhas). Commits em português, com a linha Co-Authored-By do seu ambiente, se houver.

## worker_done
Hash; tabela por defeito (antes, depois, PASS/FAIL); custo por quadro; o que mudou de propósito; o que ainda se vê quadro a quadro.
