import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_PADRAO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
mkdirSync(path.join(ROOT_PADRAO, 'node_modules', '.cache'), { recursive: true });

export const DIR_TRACEFARM = path.join('src', 'scripts', 'quarto', 'vitrines', 'mini-mundos', 'tracefarm');

export function resolverEntradaPecaTraceFarm(rootDir, arq, tmpDir) {
	mkdirSync(tmpDir, { recursive: true });
	const dirAbs = path.join(rootDir, DIR_TRACEFARM);
	const caminhoVivo = path.join(dirAbs, 'pecas', arq);
	if (existsSync(caminhoVivo)) return caminhoVivo;
	// Para o passaporte historico A4 usado apenas como fixture de regressao do guia v1
	// (em producao vale o passaporte em codigo com selo quadrado #FFE100 em tracefarm.ts).
	const src = execFileSync('git', ['show', 'c05ef34:src/scripts/prototipo-a3/pecas/' + arq], {
		cwd: rootDir,
		encoding: 'utf8',
		maxBuffer: 8 * 1024 * 1024,
	}).replace(/from '\.\.\/(medidas|paleta|geometria-utils)'/g, (_, m) => {
		const abs = path.join(dirAbs, m + '.ts').replace(/\\/g, '/');
		return "from '" + abs + "'";
	});
	const out = path.join(tmpDir, arq);
	writeFileSync(out, src, 'utf8');
	return out;
}
