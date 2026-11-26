// @ts-check
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

/**
 * Minifica uma parte estática de template literal GLSL preservando diretivas
 * de pré-processador (`#include`, `#if`, `#ifdef`, `#else`, `#endif`, `#define`, etc.).
 * @param {string} trecho
 * @param {boolean} aposExpr
 * @param {boolean} antesExpr
 */
function minificarTrechoGlsl(trecho, aposExpr, antesExpr) {
	const tinhaNlInicio = aposExpr && /^\s*\r?\n/.test(trecho);
	const tinhaNlFim = antesExpr && /\r?\n\s*$/.test(trecho);

	// Remove comentários /* ... */ e // ... (GLSL não possui literais de string)
	const semComentarios = trecho
		.replace(/\/\*[\s\S]*?\*\//g, ' ')
		.replace(/\/\/[^\r\n]*/g, '');

	const linhas = semComentarios.split(/\r?\n/);
	let out = '';
	let ultimoFoiDir = false;

	for (const linhaBruta of linhas) {
		const linha = linhaBruta.trim();
		if (!linha) continue;

		if (linha.startsWith('#')) {
			if (out.length > 0 && !out.endsWith('\n')) out += '\n';
			out += `${linha}\n`;
			ultimoFoiDir = true;
			continue;
		}

		let compacta = linha
			.replace(/\s+/g, ' ')
			.replace(/ *([;,{}\[\]()=<>!?:&|*^%/]) */g, '$1')
			.replace(/ *([+-]) */g, (m, op, off, str) => {
				const prev = off > 0 ? str[off - 1] : '';
				const next = off + m.length < str.length ? str[off + m.length] : '';
				if (prev === op || next === op) return m;
				return op;
			});

		if (out.length > 0 && !ultimoFoiDir) {
			const ult = out[out.length - 1];
			const pri = compacta[0];
			if (/[\w.]/.test(ult) && /[\w.]/.test(pri)) {
				out += ' ';
			}
		}
		out += compacta;
		ultimoFoiDir = false;
	}

	if (tinhaNlInicio && out.length > 0 && !out.startsWith('\n')) {
		out = `\n${out}`;
	}
	if (tinhaNlFim && out.length > 0 && !out.endsWith('\n')) {
		out = `${out}\n`;
	} else if (!antesExpr && out.endsWith('\n') && !ultimoFoiDir) {
		out = out.slice(0, -1);
	}
	return out;
}

/**
 * Minifica template literals anotados com `/* glsl *\/` durante o build,
 * preservando alvos de `.replace(/* glsl *\/ \`...\`, ...)` intactos.
 * @param {string} codigo
 */
function minificarGlslEmCodigo(codigo) {
	const marcador = /\/\*\s*glsl\s*\*\//g;
	let out = '';
	let cursor = 0;
	let alterou = false;

	/** @type {RegExpExecArray | null} */
	let m;
	while ((m = marcador.exec(codigo)) !== null) {
		const iniMarcador = m.index;
		let pos = iniMarcador + m[0].length;
		while (pos < codigo.length && /\s/.test(codigo[pos])) pos++;
		if (codigo[pos] !== '`') continue;

		// Não altera o 1º argumento de `.replace(/* glsl */ `...`, ...)` usado para casar shader do Three.js
		const antes = codigo.slice(Math.max(0, iniMarcador - 40), iniMarcador).trimEnd();
		if (antes.endsWith('.replace(')) continue;

		// Lê template literal até o backtick de fechamento, preservando interpolações ${...}
		pos++; // pula backtick de abertura
		const iniConteudo = pos;
		/** @type {string[]} */
		const quasis = [];
		/** @type {string[]} */
		const exprs = [];
		let bufInicio = pos;
		let fechou = false;

		while (pos < codigo.length) {
			const ch = codigo[pos];
			if (ch === '\\') {
				pos += 2;
				continue;
			}
			if (ch === '`') {
				quasis.push(codigo.slice(bufInicio, pos));
				fechou = true;
				pos++;
				break;
			}
			if (ch === '$' && codigo[pos + 1] === '{') {
				quasis.push(codigo.slice(bufInicio, pos));
				const exprIni = pos;
				pos += 2;
				let prof = 1;
				while (pos < codigo.length && prof > 0) {
					const c = codigo[pos];
					if (c === '\\') {
						pos += 2;
						continue;
					}
					if (c === "'" || c === '"' || c === '`') {
						const q = c;
						pos++;
						while (pos < codigo.length) {
							if (codigo[pos] === '\\') {
								pos += 2;
								continue;
							}
							if (codigo[pos] === q) {
								pos++;
								break;
							}
							pos++;
						}
						continue;
					}
					if (c === '{') prof++;
					else if (c === '}') prof--;
					pos++;
				}
				exprs.push(codigo.slice(exprIni, pos));
				bufInicio = pos;
				continue;
			}
			pos++;
		}

		if (!fechou) continue;

		let minificado = '';
		for (let i = 0; i < quasis.length; i++) {
			minificado += minificarTrechoGlsl(quasis[i], i > 0, i < exprs.length);
			if (i < exprs.length) minificado += exprs[i];
		}

		out += codigo.slice(cursor, iniConteudo - 1);
		out += `\`${minificado}\``;
		cursor = pos;
		marcador.lastIndex = pos;
		alterou = true;
	}

	if (!alterou) return null;
	out += codigo.slice(cursor);
	return out;
}

/** @type {ReadonlyArray<{ rotulo: string; padrao: RegExp; minOcorrencias?: number }>} */
const ANCORAS_LINE_MATERIAL = [
	{ rotulo: 'uniform float linewidth;', padrao: /uniform float linewidth;/g, minOcorrencias: 2 },
	{ rotulo: 'vec4 clipStart = projectionMatrix * start;', padrao: /vec4 clipStart\s*=\s*projectionMatrix\s*\*\s*start;/ },
	{ rotulo: 'offset *= linewidth;', padrao: /offset\s*\*=\s*linewidth;/ },
	{ rotulo: 'gl_Position = clip;', padrao: /gl_Position\s*=\s*clip;/ },
	{
		rotulo: '#ifdef USE_ALPHA_TO_COVERAGE ... #endif',
		padrao: /#ifdef USE_ALPHA_TO_COVERAGE\s*(?:\/\/[^\n]*\n\s*)?float a\s*=\s*vUv\.x;[\s\S]*?#endif/,
	},
];

/** @returns {import('vite').Plugin} */
function pluginMinificarGlsl() {
	return {
		name: 'whiteroom-minificar-glsl',
		apply: 'build',
		enforce: 'pre',
		transform(code, id) {
			const ehLineMaterial = /three[/\\]examples[/\\]jsm[/\\]lines[/\\]LineMaterial\.js$/.test(id);
			if (id.includes('node_modules') && !ehLineMaterial) return null;
			if (!/\.[cm]?[jt]sx?$/.test(id)) return null;
			if (!code.includes('glsl') && !ehLineMaterial) return null;
			const transformado = minificarGlslEmCodigo(code);
			if (ehLineMaterial) {
				const codigoFinal = transformado ?? code;
				for (const { rotulo, padrao, minOcorrencias = 1 } of ANCORAS_LINE_MATERIAL) {
					const encontrados = padrao.global
						? (codigoFinal.match(padrao)?.length ?? 0)
						: padrao.test(codigoFinal)
							? 1
							: 0;
					if (encontrados < minOcorrencias) {
						throw new Error(
							`[whiteroom] Âncora esperada ausente no LineMaterial do Three.js (${rotulo}).`,
						);
					}
				}
			}
			if (!transformado) return null;
			return { code: transformado, map: null };
		},
	};
}

// https://astro.build/config
export default defineConfig({
	vite: { plugins: [pluginMinificarGlsl(), tailwindcss()] },
});
