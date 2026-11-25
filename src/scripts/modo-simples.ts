import { obterMain } from './rotas/caminho';
import { garantirERetomarQuarto, notificarRetomadaQuarto, obterPalcoAtivo, pausarQuarto } from './rotas/palco-ciclo';
import { definirModoSimplesSessao, estaModoSimplesAtivo } from './rotas/splash-estado';

let iniciado = false;
let alternando3d = false;
let webglOk: boolean | null = null;

const root = () => document.documentElement;
const qs = <T extends Element>(s: string): T | null => document.querySelector<T>(s);
const anunciar = (t: string): void => {
	const el = document.getElementById('wr-anuncio');
	if (el) el.textContent = t;
};

function temWebgl(): boolean {
	const m = window.__wrSplashEstado?.motivoFallback;
	if (m === 'sem-webgl' || m === 'erro' || /falha/i.test(new URLSearchParams(location.search).get('splash') ?? '')) {
		return (webglOk = false);
	}
	if (obterPalcoAtivo()) return (webglOk = true);
	if (webglOk !== null) return webglOk;
	try {
		const gl = document.createElement('canvas').getContext('webgl2');
		(gl?.getExtension('WEBGL_lose_context') as { loseContext?: () => void } | null)?.loseContext?.();
		return (webglOk = Boolean(gl));
	} catch {
		return (webglOk = false);
	}
}

function sincronizar(): void {
	const btn = qs<HTMLButtonElement>('[data-btn-ver-3d]');
	const aviso = qs<HTMLElement>('[data-aviso-sem-webgl]');
	if (!btn && !aviso) return;
	const r = root();
	const sem = r.dataset.wrSemWebgl === '1';
	if (!sem && (r.classList.contains('quarto-ativo') || r.classList.contains('splash-ativa'))) {
		if (btn) btn.hidden = true;
		if (aviso) aviso.hidden = true;
		return;
	}
	const ok = !sem && temWebgl();
	if (btn) btn.hidden = btn.disabled = !ok;
	if (aviso) aviso.hidden = ok;
}

function ativarSimples(): void {
	const menu = qs<HTMLDetailsElement>('[data-menu-obras][open]');
	if (menu) menu.open = false;
	definirModoSimplesSessao(true);
	root().dataset.fraseDispensada = '1';
	pausarQuarto();
	sincronizar();
	scrollTo(0, 0);
	anunciar('Versão simples em HTML ativada.');
	const btn = qs<HTMLButtonElement>('[data-btn-ver-3d]');
	(btn && !btn.hidden ? btn : obterMain()?.querySelector<HTMLElement>('h1'))?.focus({ preventScroll: true });
}

async function ativar3d(btn: HTMLButtonElement): Promise<void> {
	if (alternando3d) return;
	alternando3d = true;
	btn.disabled = true;
	btn.setAttribute('aria-busy', 'true');
	definirModoSimplesSessao(false);
	const u = new URL(location.href);
	if (u.searchParams.has('simples')) {
		u.searchParams.delete('simples');
		try {
			history.replaceState(history.state, '', u.pathname + u.search + u.hash);
		} catch {}
	}
	const ok = await garantirERetomarQuarto(false, undefined, true);
	alternando3d = false;
	btn.removeAttribute('aria-busy');
	if (!ok) {
		root().dataset.wrSemWebgl = '1';
		webglOk = false;
		sincronizar();
		anunciar(qs('[data-aviso-sem-webgl]')?.textContent?.trim() || 'Quarto em 3D indisponível.');
		return;
	}
	notificarRetomadaQuarto(obterMain());
	sincronizar();
	anunciar('Quarto em 3D ativado.');
	qs<HTMLElement>(
		matchMedia?.('(min-width: 640px)').matches ? '[data-btn-modo-simples="barra"]' : '[data-menu-obras-gatilho]',
	)?.focus({ preventScroll: true });
}

export function iniciarModoSimples(): void {
	if (iniciado) return;
	iniciado = true;
	const s = new URLSearchParams(location.search).get('simples');
	if (s === '1' || s === '0') definirModoSimplesSessao(s === '1');
	else estaModoSimplesAtivo();
	sincronizar();
	document.addEventListener('click', (ev) => {
		if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
		const el = ev.target as Element | null;
		if (el?.closest('[data-btn-modo-simples]')) {
			ev.preventDefault();
			ativarSimples();
		} else {
			const b3 = el?.closest<HTMLButtonElement>('[data-btn-ver-3d]');
			if (b3) {
				ev.preventDefault();
				void ativar3d(b3);
			}
		}
	});
	addEventListener('wr:rota-dom', sincronizar);
	addEventListener('wr:navegacao-fim', sincronizar);
	addEventListener('wr:sem-webgl', () => {
		webglOk = false;
		sincronizar();
	});
}
