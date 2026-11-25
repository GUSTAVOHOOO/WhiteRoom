import type { IdObra } from './tipos';

const RE_OBRA = /^\/obras\/([^/]+)\/$/;
const RE_EXT = /\.[a-z0-9]+$/i;
const PARAMS_ESP = ['debug', 'quarto', 'splash', 'vazio', 'futuras', 'medir', 'gate'];

export const obterMain = (): HTMLElement | null =>
	document.getElementById('wr-conteudo') ?? document.querySelector<HTMLElement>('main');

export const limparOpacidade = (el: HTMLElement | null): void => {
	if (!el) return;
	el.style.removeProperty('opacity');
	if (!el.getAttribute('style')) el.removeAttribute('style');
};

export function normalizarCaminho(pathname: string): string {
	if (!pathname) return '/';
	const s = pathname.replace(/\/+/g, '/');
	if (s === '/' || s === '/index.html') return '/';
	return s.endsWith('.html') || s.endsWith('/') ? s : `${s}/`;
}

export const ehRotaQuarto = (pathname: string): boolean => normalizarCaminho(pathname) === '/';

export function extrairSlugObra(pathname: string): string | null {
	const m = RE_OBRA.exec(normalizarCaminho(pathname));
	if (!m) return null;
	try {
		return decodeURIComponent(m[1]);
	} catch {
		return m[1];
	}
}

export const urlParaObra = (id: IdObra): string => `/obras/${encodeURIComponent(id)}/`;

export const mesmaOrigem = (url: URL): boolean => url.origin === location.origin;

export const ehEstadoInternoQuarto = (state: unknown): boolean =>
	Boolean(state && typeof state === 'object' && (state as { wr?: unknown }).wr != null);

export function ehCaminhoForaDoRoteador(pathname: string): boolean {
	const s = normalizarCaminho(pathname);
	if (s.startsWith('/prototipo-t1/')) return true;
	return !s.endsWith('.html') && RE_EXT.test(s.replace(/\/$/, ''));
}

export function assinaturaModoEspecial(search: string): string {
	if (!search) return '';
	const p = new URLSearchParams(search);
	return PARAMS_ESP.filter((k) => p.has(k))
		.map((k) => `${k}=${p.get(k) ?? ''}`)
		.join('&');
}

export function searchSemSimples(search: string): string {
	if (!search || !search.includes('simples')) return search;
	const p = new URLSearchParams(search);
	p.delete('simples');
	const s = p.toString();
	return s ? `?${s}` : '';
}

export const prefereMovimentoReduzido = (): boolean =>
	Boolean(matchMedia?.('(prefers-reduced-motion: reduce)').matches);
