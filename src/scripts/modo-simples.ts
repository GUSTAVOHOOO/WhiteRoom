import { obterMain } from './rotas/caminho';
import {
	garantirERetomarQuarto,
	notificarRetomadaQuarto,
	obterPalcoAtivo,
	obterUltimoErroQuarto,
	palcoContextoPerdido,
	pausarQuarto,
} from './rotas/palco-ciclo';
import { definirModoSimplesSessao, estaModoSimplesAtivo } from './rotas/splash-estado';

const MSG_SEM_WEBGL = 'Quarto em 3D indisponível neste navegador.';
const MSG_ERRO_REDE = 'Falha de rede ao carregar o 3D. Tente novamente.';

let iniciado = false;
let webglOk: boolean | null = null;
let erroRede = false;
let ac3d: AbortController | null = null;

const root = () => document.documentElement;
const qs = <T extends Element>(s: string): T | null => document.querySelector<T>(s);
const anunciar = (t: string): void => {
	const el = document.getElementById('wr-anuncio');
	if (el) el.textContent = t;
};
const fecharMenuAberto = (): void => {
	const menu = qs<HTMLDetailsElement>('[data-menu-obras][open]');
	if (menu) menu.open = false;
};

function temWebgl(): boolean {
	const m = window.__wrSplashEstado?.motivoFallback;
	if (m === 'sem-webgl' || m === 'erro' || /falha/i.test(location.search)) return (webglOk = false);
	const palco = obterPalcoAtivo();
	if (palco) return !palcoContextoPerdido(palco);
	if (webglOk !== null) return webglOk;
	try {
		const gl = document.createElement('canvas').getContext('webgl2');
		const ok = Boolean(gl && !gl.isContextLost());
		(gl?.getExtension('WEBGL_lose_context') as { loseContext?: () => void } | null)?.loseContext?.();
		return (webglOk = ok);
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
	if (btn) {
		btn.hidden = !ok;
		if (!btn.hasAttribute('aria-busy')) btn.disabled = !ok;
	}
	if (aviso) {
		if (!ok) {
			aviso.textContent = MSG_SEM_WEBGL;
			aviso.hidden = false;
		} else if (erroRede) {
			aviso.textContent = MSG_ERRO_REDE;
			aviso.hidden = false;
		} else {
			aviso.hidden = true;
		}
	}
}

function ativarSimples(): void {
	ac3d?.abort();
	ac3d = null;
	erroRede = false;
	fecharMenuAberto();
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
	if (btn.disabled || root().dataset.wrPassagem === '1') return;
	if (!temWebgl()) {
		sincronizar();
		anunciar(MSG_SEM_WEBGL);
		return;
	}
	fecharMenuAberto();
	erroRede = false;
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
	ac3d?.abort();
	const ac = (ac3d = new AbortController());
	const ok = await garantirERetomarQuarto(false, ac.signal, true);
	if (ac3d === ac) ac3d = null;
	btn.removeAttribute('aria-busy');
	if (ac.signal.aborted) {
		btn.disabled = false;
		sincronizar();
		return;
	}
	if (!ok) {
		if (obterUltimoErroQuarto() === 'rede') {
			definirModoSimplesSessao(true);
			erroRede = true;
			btn.disabled = false;
			sincronizar();
			anunciar(MSG_ERRO_REDE);
			btn.focus({ preventScroll: true });
			return;
		}
		if (!obterPalcoAtivo()) {
			root().dataset.wrSemWebgl = '1';
			webglOk = false;
		}
		sincronizar();
		anunciar(MSG_SEM_WEBGL);
		return;
	}
	btn.disabled = false;
	notificarRetomadaQuarto(obterMain());
	sincronizar();
	anunciar('Quarto em 3D ativado.');
	qs<HTMLElement>(
		matchMedia?.('(min-width: 769px)').matches ? '[data-btn-modo-simples="canto"]' : '[data-menu-obras-gatilho]',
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
	const aoTrocarRota = (): void => {
		ac3d?.abort();
		ac3d = null;
		erroRede = false;
		sincronizar();
	};
	addEventListener('wr:rota-dom', aoTrocarRota);
	addEventListener('wr:navegacao-fim', sincronizar);
	addEventListener('wr:sem-webgl', () => {
		webglOk = false;
		sincronizar();
	});
	const canvas = qs<HTMLCanvasElement>('[data-palco]');
	canvas?.addEventListener('webglcontextlost', () => {
		const r = root();
		if (r.classList.contains('quarto-ativo') || r.classList.contains('splash-ativa')) {
			pausarQuarto();
			anunciar(MSG_SEM_WEBGL);
		}
		sincronizar();
	});
	canvas?.addEventListener('webglcontextrestored', () => {
		webglOk = null;
		queueMicrotask(sincronizar);
	});
}
