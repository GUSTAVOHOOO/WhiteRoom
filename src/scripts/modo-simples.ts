import { obterMain } from './rotas/caminho';
import { garantirERetomarQuarto, notificarRetomadaQuarto, obterPalcoAtivo, pausarQuarto } from './rotas/palco-ciclo';
import { definirModoSimplesSessao, estaModoSimplesAtivo } from './rotas/splash-estado';

let iniciado = false;
let alternando3d = false;
let webglDisponivel: boolean | null = null;

function anunciar(texto: string): void {
	const el = document.getElementById('wr-anuncio');
	if (el) el.textContent = texto;
}

function verificarWebglDisponivel(): boolean {
	const root = document.documentElement;
	if (
		root.dataset.wrSemWebgl === '1' ||
		window.__wrSplashEstado?.motivoFallback === 'sem-webgl' ||
		window.__wrSplashEstado?.motivoFallback === 'erro' ||
		(new URLSearchParams(location.search).get('splash') ?? '').toLowerCase().includes('falha')
	) {
		webglDisponivel = false;
		return false;
	}
	if (obterPalcoAtivo()) {
		webglDisponivel = true;
		return true;
	}
	if (webglDisponivel !== null) return webglDisponivel;
	try {
		const c = document.createElement('canvas');
		const gl = c.getContext('webgl2');
		if (!gl) return (webglDisponivel = false);
		(gl.getExtension('WEBGL_lose_context') as { loseContext?: () => void } | null)?.loseContext?.();
		return (webglDisponivel = true);
	} catch {
		return (webglDisponivel = false);
	}
}

function sincronizarInterface(): void {
	const root = document.documentElement;
	const btn = document.querySelector<HTMLButtonElement>('[data-btn-ver-3d]');
	const aviso = document.querySelector<HTMLElement>('[data-aviso-sem-webgl]');
	if (!btn && !aviso) return;

	if (root.dataset.wrSemWebgl === '1') {
		webglDisponivel = false;
		if (btn) {
			btn.hidden = true;
			btn.disabled = true;
		}
		if (aviso) aviso.hidden = false;
		return;
	}

	if (root.classList.contains('quarto-ativo') || root.classList.contains('splash-ativa')) {
		if (btn) btn.hidden = true;
		if (aviso) aviso.hidden = true;
		return;
	}

	const ok = verificarWebglDisponivel();
	if (btn) {
		btn.hidden = !ok;
		btn.disabled = !ok;
	}
	if (aviso) aviso.hidden = ok;
}

function limparParametroSimplesUrl(): void {
	const url = new URL(location.href);
	if (!url.searchParams.has('simples')) return;
	url.searchParams.delete('simples');
	try {
		history.replaceState(history.state, '', url.pathname + url.search + url.hash);
	} catch {}
}

function ativarVersaoSimples(): void {
	const menu = document.querySelector<HTMLDetailsElement>('[data-menu-obras][open]');
	if (menu) menu.open = false;
	definirModoSimplesSessao(true);
	document.documentElement.dataset.fraseDispensada = '1';
	pausarQuarto();
	sincronizarInterface();
	scrollTo(0, 0);
	anunciar('Versão simples em HTML ativada.');
	const btn3d = document.querySelector<HTMLButtonElement>('[data-btn-ver-3d]');
	if (btn3d && !btn3d.hidden && !btn3d.disabled) {
		btn3d.focus({ preventScroll: true });
	} else {
		obterMain()?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
	}
}

async function ativarModo3d(btn: HTMLButtonElement): Promise<void> {
	if (alternando3d) return;
	alternando3d = true;
	btn.disabled = true;
	btn.setAttribute('aria-busy', 'true');
	definirModoSimplesSessao(false);
	limparParametroSimplesUrl();

	const ok = await garantirERetomarQuarto(false, undefined, true);
	alternando3d = false;
	btn.removeAttribute('aria-busy');

	if (!ok) {
		document.documentElement.dataset.wrSemWebgl = '1';
		webglDisponivel = false;
		sincronizarInterface();
		anunciar('Quarto em 3D indisponível neste navegador.');
		return;
	}

	notificarRetomadaQuarto(obterMain());
	sincronizarInterface();
	anunciar('Quarto em 3D ativado.');
	const alvoFoco = matchMedia?.('(min-width: 640px)').matches
		? document.querySelector<HTMLElement>('[data-btn-modo-simples="barra"]')
		: document.querySelector<HTMLElement>('[data-menu-obras-gatilho]');
	alvoFoco?.focus({ preventScroll: true });
}

export function iniciarModoSimples(): void {
	if (iniciado) return;
	iniciado = true;

	const params = new URLSearchParams(location.search);
	if (params.get('simples') === '1') definirModoSimplesSessao(true);
	else if (params.get('simples') === '0') definirModoSimplesSessao(false);
	else estaModoSimplesAtivo();

	sincronizarInterface();

	document.addEventListener('click', (ev) => {
		if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
		const alvo = ev.target as Element | null;
		const btnSimples = alvo?.closest<HTMLButtonElement>('[data-btn-modo-simples]');
		if (btnSimples) {
			ev.preventDefault();
			ativarVersaoSimples();
			return;
		}
		const btn3d = alvo?.closest<HTMLButtonElement>('[data-btn-ver-3d]');
		if (btn3d) {
			ev.preventDefault();
			void ativarModo3d(btn3d);
		}
	});

	addEventListener('wr:rota-dom', sincronizarInterface);
	addEventListener('wr:navegacao-fim', sincronizarInterface);
	addEventListener('wr:sem-webgl', () => {
		webglDisponivel = false;
		sincronizarInterface();
	});
}
