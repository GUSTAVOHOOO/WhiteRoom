// Captura a home de verdade quadro a quadro, com o relógio travado (revisão do orquestrador).
// node relogio.mjs <worktree com node_modules e tools/gauntlet/node_modules> <url> <inicio s> <fim s> <pasta de saida> [largura altura dpr]
// Os segundos contam do início da animação; a GSAP perde cerca de 1,5 s com o pauseAt, então a troca
// da splash para a sala apareceu em 4,18 s na medida de 2026-11-24. Confira pela mudança de fase.
import { createRequire } from 'node:module';
import path from 'node:path';

const [, , raiz, url, ini, fim, saida, larg = '1440', alt = '900', dpr = '1'] = process.argv;
const reqG = createRequire(path.join(raiz, 'tools/gauntlet/package.json'));
const { chromium } = reqG('playwright');
const navegador = await chromium.launch({
	channel: 'chrome',
	args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const pagina = await navegador.newPage({
	viewport: { width: +larg, height: +alt },
	deviceScaleFactor: +dpr,
});
await pagina.clock.install();
await pagina.goto(url, { waitUntil: 'load' });
await pagina.waitForFunction(() => window.__wrSplashEstado?.fase === 'animando');
const agora = await pagina.evaluate(() => Date.now());
await pagina.clock.pauseAt(agora + 1600);
for (let k = 0; k < 400; k++) {
	await pagina.clock.runFor(17);
	const [fase, ms] = await pagina.evaluate(() => {
		const e = window.__wrSplashEstado;
		return [e.fase, performance.now() - (window.__wrSplashHeadInicio + e.tempoAnimacaoInicioMs)];
	});
	const t = ms / 1000;
	if (t < +ini) continue;
	if (t > +fim) break;
	await pagina.screenshot({ path: path.join(saida, `q-${t.toFixed(3)}-${fase}.png`) });
}
await navegador.close();
