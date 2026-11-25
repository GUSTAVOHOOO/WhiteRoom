# Resumo do Gate A4 Colmeia — Rodada 2

Veredito: **PASS** · Triângulos: **260** · Draw calls: **1** · Tamanho: **0.71 MB** (limite 3 MB).

| Critério | Status | Medido |
|---|---|---|
| astro check (0 erros) | **PASS** | exit 0 |
| astro build (0 erros) | **PASS** | exit 0 |
| Regras de código na fonte .ts | **PASS** | 0 violações |
| tools/low-poly/gate.mjs (v0; exceções medidas em tris e Regra 9 fresta) | **PASS** | 11 PASS, 2 FAIL (triangulos-e-desenho, variacao-cor-face), 260 <= 260 tris |
| Altura (13,0% H) e caixa (10,2×13,0×12,0% H) <= 0,5% | **PASS** | L=10.20% (err 0.00%), A=13.00% (err 0.00%), P=12.00% (err 0.00%) |
| Tampa estritamente plana (nunca inclinada) | **PASS** | ang max=0°, Δy=0.000% H |
| Proporção ninho/melgueira (4,0% vs 2,5% H ≈ 1,60:1) | **PASS** | ninho=3.97% H, melg=2.3% H (1.726:1) |
| Alvado em fenda escura (luminância tela <= 45% do ninho, frente e 3/4) | **PASS** | frente=3.9% lin/19.7% sRGB; 3/4=3.4% lin/18% sRGB |
| Dobra do ninho (45°–55° da vertical e ΔL OKLab >= 0,04 das vizinhas) | **PASS** | ang=47.73°; 3/4 ΔL frente=0.0865, asa=0.0626, junta=0.3398 |
| Topologia fechada (0 fendas, 0 invertidas, 0 degenerados) | **PASS** | 260 tris, 1 call, 0 bordas/inv/degen |
| Determinismo (2 execuções Node + 2 recargas Web idênticas) | **PASS** | hash=b2816fead4545033, diffWeb=0px |
| Vitrine: 5 colmeias assentadas, dentro do vidro e 0 interpenetrações | **PASS** | 5/5 encaixe, 0 interpenetrações |
| Regressão de cor vs A3 fora da máscara das colmeias/sombras | **PASS** | aproximacao-cor: μ=0.0003/p99=0.0082; aproximacao-cinza: μ=0.0005/p99=0.0102; perto-cor: μ=0.0007/p99=0.0117; perto-cinza: μ=0.0009/p99=0.0133 |
| Sabotagem 1: tampa inclinada reprova no gate | **PASS** | FAIL detectado (ang=8.246°, errAltura=12.3%) |
| Sabotagem 2: ninho e melgueira da mesma altura reprova no gate | **PASS** | FAIL detectado (razão=1.056:1) |
| Sabotagem 3: alvado sem o escuro reprova no gate (> 45% luminância) | **PASS** | FAIL detectado (frente=74.3% sRGB/51.8% lin, 3/4=73.9% sRGB) |
| Console limpo (0 erros, 0 avisos) | **PASS** | 0 erros, 0 avisos |
| Tamanho total da rodada <= 3 MB | **PASS** | 0.71 MB |
