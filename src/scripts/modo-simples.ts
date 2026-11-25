import {
	garantirERetomarQuarto,
	houveErroRedeQuarto,
	notificarRetomadaQuarto,
	obterPalcoAtivo,
	pausarQuarto,
} from './rotas/palco-ciclo';
import { definirModoSimplesSessao, estaModoSimplesAtivo } from './rotas/splash-estado';

const MSG_REDE = 'Falha de rede ao carregar o 3D. Tente novamente.';

let iniciado = false;
let webglOk: boolean | null = null;
let erroRede = false;
let ac3d: AbortController | null = null;
let msgSem = '';

const r = document.documentElement;
const qs = <T extends Element>(s: string): T | null => document.querySelector<T>(s);
const focar = (el: HTMLElement | null | undefined): void => el?.focus({ preventScroll: true });
const em3d = (): boolean => r.classList.contains('quarto-ativo') || r.classList.contains('splash-ativa');
const cancelar = (): void => {
	ac3d?.abort();
	ac3d = null;
	erroRede = false;
	const m = qs<HTMLDetailsElement>('[data-menu-obras][open]');
	if (m) m.open = false;
};
const avisar = (t: string): void => {
	sincronizar();
	const el = document.getElementById('wr-anuncio');
	if (el) el.textContent = t;
};

function temWebgl(): boolean {
	if (r.dataset.wrSemWebgl === '1' || /falha/i.test(location.search)) return (webglOk = false);
	const p = obterPalcoAtivo();
	if (p) return !p.estaContextoPerdido() && !p.renderer.getContext().isContextLost();
	if (webglOk !== null) return webglOk;
	try {
		const gl = document.createElement('canvas').getContext('webgl2');
		webglOk = Boolean(gl && !gl.isContextLost());
		gl?.getExtension('WEBGL_lose_context')?.loseContext();
		return webglOk;
	} catch {
		return (webglOk = false);
	}
}

function sincronizar(): void {
	const btn = qs<HTMLButtonElement>('[data-btn-ver-3d]');
	const aviso = qs<HTMLElement>('[data-aviso-sem-webgl]');
	if (!btn && !aviso) return;
	if (aviso && !msgSem) msgSem = aviso.textContent?.trim() || '';
	const sem = r.dataset.wrSemWebgl === '1';
	const ativo3d = !sem && em3d();
	const ok = !sem && !ativo3d && temWebgl();
	if (btn) {
		btn.hidden = !ok;
		if (!btn.hasAttribute('aria-busy')) btn.disabled = !ok;
	}
	if (aviso) {
		aviso.hidden = ativo3d || (ok && !erroRede);
		if (!aviso.hidden) aviso.textContent = ok ? MSG_REDE : msgSem;
	}
}

function ativarSimples(): void {
	cancelar();
	definirModoSimplesSessao(true);
	r.dataset.fraseDispensada = '1';
	pausarQuarto();
	scrollTo(0, 0);
	avisar('Versão simples em HTML ativada.');
	const btn = qs<HTMLButtonElement>('[data-btn-ver-3d]');
	focar(btn && !btn.hidden ? btn : qs<HTMLElement>('#wr-conteudo h1'));
}

async function ativar3d(btn: HTMLButtonElement): Promise<void> {
	if (btn.disabled || r.dataset.wrPassagem === '1') return;
	if (!temWebgl()) return avisar(msgSem);
	cancelar();
	btn.disabled = true;
	btn.setAttribute('aria-busy', 'true');
	definirModoSimplesSessao(false);
	const u = new URL(location.href);
	if (u.searchParams.has('simples')) {
		u.searchParams.delete('simples');
		try {
			history.replaceState(history.state, '', u.href);
		} catch {}
	}
	const ac = (ac3d = new AbortController());
	const ok = await garantirERetomarQuarto(false, ac.signal, true);
	if (ac3d === ac) ac3d = null;
	btn.removeAttribute('aria-busy');
	btn.disabled = false;
	if (ac.signal.aborted) return sincronizar();
	if (!ok) {
		if (houveErroRedeQuarto()) {
			definirModoSimplesSessao(true);
			erroRede = true;
			avisar(MSG_REDE);
			return focar(btn);
		}
		if (!obterPalcoAtivo()?.estaContextoPerdido()) {
			r.dataset.wrSemWebgl = '1';
			webglOk = false;
		}
		return avisar(msgSem);
	}
	notificarRetomadaQuarto(document.getElementById('wr-conteudo'));
	avisar('Quarto em 3D ativado.');
	focar(qs<HTMLElement>('[data-btn-modo-simples]'));
}

export function iniciarModoSimples(): void {
	if (iniciado) return;
	iniciado = true;
	const s = new URL(location.href).searchParams.get('simples');
	if (s === '1' || s === '0') definirModoSimplesSessao(s === '1');
	else estaModoSimplesAtivo();
	sincronizar();
	document.addEventListener('click', (ev) => {
		if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
		const el = ev.target as Element | null;
		const b3 = el?.closest<HTMLButtonElement>('[data-btn-ver-3d]');
		if (el?.closest('[data-btn-modo-simples]')) (ev.preventDefault(), ativarSimples());
		else if (b3) (ev.preventDefault(), void ativar3d(b3));
	});
	addEventListener('wr:rota-dom', () => (cancelar(), sincronizar()));
	addEventListener('wr:navegacao-fim', sincronizar);
	addEventListener('wr:sem-webgl', () => ((webglOk = false), sincronizar()));
	const canvas = qs<HTMLCanvasElement>('[data-palco]');
	canvas?.addEventListener('webglcontextlost', () => {
		if (em3d()) {
			pausarQuarto();
			avisar(msgSem);
		} else sincronizar();
	});
	canvas?.addEventListener('webglcontextrestored', () => ((webglOk = null), queueMicrotask(sincronizar)));
}
