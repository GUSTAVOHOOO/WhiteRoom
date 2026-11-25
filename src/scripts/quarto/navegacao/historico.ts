import type { IdObra } from '../vitrines/medidas';
import type { NivelQuarto } from './tipos';

export type EstadoHistoricoWr = readonly [NivelQuarto, IdObra | null];

export interface ControladorHistoricoQuarto {
	iniciar: (s: AbortSignal) => void;
	marcar: (obra: IdObra) => void;
	voltar: (pular?: boolean) => boolean;
	tem: () => boolean;
	pausar: () => void;
	retomar: (s: AbortSignal) => EstadoHistoricoWr | null;
}

let iniciado = false;

const ler = (st: unknown): EstadoHistoricoWr | null => {
	const w = (st as { wr?: { nivel?: string; obra?: unknown } } | null)?.wr;
	if (!w || typeof w !== 'object') return null;
	if (w.nivel === 'obra' && typeof w.obra === 'string') return ['obra', w.obra as IdObra];
	return w.nivel === 'quarto' ? ['quarto', null] : null;
};

const env = (nivel: NivelQuarto, obra: IdObra | null) => ({
	...history.state,
	wr: { nivel, obra },
});

export function criarControladorHistorico(aoPop: (n: NivelQuarto, o: IdObra | null) => void): ControladorHistoricoQuarto {
	let emp = false;
	let volt = false;
	let paus = false;
	let tm: number | null = null;

	const clr = (): void => {
		if (tm !== null) {
			clearTimeout(tm);
			tm = null;
		}
	};

	const onPop = (ev: PopStateEvent): void => {
		if (
			paus ||
			document.documentElement.dataset.wrPassagem === '1' ||
			(location.pathname !== '/' && location.pathname !== '/index.html')
		) {
			return;
		}
		volt = false;
		clr();
		const w = ler(ev.state);
		emp = Boolean(w?.[0] === 'obra' && w[1]);
		aoPop(emp ? 'obra' : 'quarto', emp ? w![1] : null);
	};

	const repQ = (): void => history.replaceState(env('quarto', null), '', location.href);

	return {
		iniciar(s) {
			paus = false;
			addEventListener('popstate', onPop, { signal: s });
			try {
				const w = ler(history.state);
				if (!iniciado) {
					iniciado = true;
					if (w?.[0] === 'obra') {
						repQ();
						if (history.length > 1) history.back();
					} else if (!w) repQ();
					emp = false;
				} else {
					if (!w) repQ();
					emp = w?.[0] === 'obra';
				}
			} catch {
				emp = false;
			}
		},
		marcar(obra) {
			if (paus) return;
			try {
				const e = env('obra', obra);
				if (emp) history.replaceState(e, '', location.href);
				else {
					history.pushState(e, '', location.href);
					emp = true;
				}
			} catch {
				// ignora
			}
		},
		voltar(pular = false) {
			if (paus || !emp) return false;
			if (volt) return true;
			volt = true;
			emp = false;
			clr();
			try {
				if (pular) history.go(-2);
				else history.back();
			} catch {
				volt = false;
				return false;
			}
			tm = setTimeout(() => {
				if (!volt || paus) return;
				volt = false;
				tm = null;
				aoPop('quarto', null);
			}, 120);
			return true;
		},
		tem: () => emp,
		pausar() {
			paus = true;
			volt = false;
			clr();
		},
		retomar(s) {
			paus = false;
			addEventListener('popstate', onPop, { signal: s });
			if (location.pathname !== '/' && location.pathname !== '/index.html') return null;
			try {
				const w = ler(history.state);
				if (!w) repQ();
				emp = Boolean(w?.[0] === 'obra' && w[1]);
				return w;
			} catch {
				return null;
			}
		},
	};
}
