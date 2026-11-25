import type { IdObra } from './tipos';

const REGEX_OBRA = /^\/obras\/([^/]+)\/$/;
const REGEX_EXTENSAO_NAO_HTML = /\.[a-z0-9]+$/i;
const PARAMS_MODO_ESPECIAL = ['debug', 'quarto', 'splash', 'vazio', 'futuras', 'medir', 'gate'];

export function normalizarCaminho(pathname: string): string {
	if (!pathname) return '/';
	const semMultiplas = pathname.replace(/\/+/g, '/');
	if (semMultiplas === '/' || semMultiplas === '/index.html') return '/';
	if (semMultiplas.endsWith('.html')) return semMultiplas;
	return semMultiplas.endsWith('/') ? semMultiplas : `${semMultiplas}/`;
}

export function ehRotaQuarto(pathname: string): boolean {
	return normalizarCaminho(pathname) === '/';
}

export function extrairSlugObra(pathname: string): string | null {
	const limpo = normalizarCaminho(pathname);
	const m = REGEX_OBRA.exec(limpo);
	if (!m) return null;
	try {
		return decodeURIComponent(m[1]);
	} catch {
		return m[1];
	}
}

export function urlParaObra(id: IdObra): string {
	return `/obras/${encodeURIComponent(id)}/`;
}

export function mesmaOrigem(url: URL): boolean {
	return url.origin === window.location.origin;
}

/**
 * Contrato com a Q4: ignora navegações no mesmo caminho que carregam estado interno `{ wr: ... }`.
 */
export function ehEstadoInternoQuarto(state: unknown): boolean {
	if (!state || typeof state !== 'object') return false;
	return 'wr' in state && (state as { wr?: unknown }).wr != null;
}

export function ehCaminhoForaDoRoteador(pathname: string): boolean {
	const limpo = normalizarCaminho(pathname);
	if (limpo.startsWith('/prototipo-t1/')) return true;
	if (limpo.endsWith('.html')) return false;
	const semBarraFinal = limpo.endsWith('/') ? limpo.slice(0, -1) : limpo;
	return REGEX_EXTENSAO_NAO_HTML.test(semBarraFinal);
}

export function assinaturaModoEspecial(search: string): string {
	if (!search) return '';
	const params = new URLSearchParams(search);
	const partes: string[] = [];
	for (const chave of PARAMS_MODO_ESPECIAL) {
		if (params.has(chave)) {
			partes.push(`${chave}=${params.get(chave) ?? ''}`);
		}
	}
	return partes.join('&');
}

export function prefereMovimentoReduzido(): boolean {
	return (
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches
	);
}
