import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hexParaSrgb,
  srgbParaLinear,
  linearParaSrgb,
  linearSrgbParaOklab,
  oklabParaLinearSrgb,
  hexParaOklab,
  hexParaOklch,
  linearSrgbParaOklch,
  oklabParaOklch,
  oklchParaHex,
  deltaEOklab,
  diferencaMatizGraus,
} from '../cor.mjs';

function perto(atual, esperado, tol = 1e-4, msg = '') {
  assert.ok(
    Math.abs(atual - esperado) <= tol,
    `${msg} esperado ${esperado} ± ${tol}, obtido ${atual}`,
  );
}

test('conversão sRGB -> OKLab bate com valores de referência publicados (Ottosson / CSS Color 4)', () => {
  // Referências oficiais de Björn Ottosson (https://bottosson.github.io/posts/oklab/) e CSS Color 4
  const casos = [
    { hex: '#000000', L: 0.0, a: 0.0, b: 0.0, C: 0.0 },
    { hex: '#ffffff', L: 1.0, a: 0.0, b: 0.0, C: 0.0 },
    { hex: '#ff0000', L: 0.627955, a: 0.224863, b: 0.125846, C: 0.257683, h: 29.2339 },
    { hex: '#00ff00', L: 0.866440, a: -0.233887, b: 0.179498, C: 0.294827, h: 142.4953 },
    { hex: '#0000ff', L: 0.452014, a: -0.032457, b: -0.311528, C: 0.313214, h: 264.0520 },
    { hex: '#808080', L: 0.599871, a: 0.0, b: 0.0, C: 0.0 },
  ];

  for (const c of casos) {
    const lab = hexParaOklab(c.hex);
    const lch = hexParaOklch(c.hex);
    perto(lab.L, c.L, 1e-4, `${c.hex} L`);
    perto(lab.a, c.a, 1e-4, `${c.hex} a`);
    perto(lab.b, c.b, 1e-4, `${c.hex} b`);
    perto(lch.C, c.C, 1e-4, `${c.hex} C`);
    if (c.h !== undefined) {
      perto(lch.h, c.h, 0.02, `${c.hex} h`);
    }
  }
});

test('cores citadas na pesquisa WhiteRoom (#FFE100, #2a2c31, #0f1012)', () => {
  const amarelo = hexParaOklch('#FFE100');
  perto(amarelo.L, 0.91, 0.01, '#FFE100 L');

  const grafite = hexParaOklch('#2a2c31');
  assert.ok(grafite.L >= 0.28 && grafite.L <= 0.32, `#2a2c31 L=${grafite.L}`);

  const pretoQuase = hexParaOklch('#0f1012');
  assert.ok(pretoQuase.L < 0.20, `#0f1012 L=${pretoQuase.L} deveria ser < 0.20`);
});

test('ida e volta sRGB <-> linear <-> OKLab <-> OKLCH preserva valores', () => {
  for (const hex of ['#7a8a4b', '#e6b83a', '#3c4d6b', '#d46a34', '#2a2c31']) {
    const srgb = hexParaSrgb(hex);
    const lin = {
      r: srgbParaLinear(srgb.r),
      g: srgbParaLinear(srgb.g),
      b: srgbParaLinear(srgb.b),
    };
    const lab = linearSrgbParaOklab(lin.r, lin.g, lin.b);
    const linVolta = oklabParaLinearSrgb(lab.L, lab.a, lab.b);
    perto(linVolta.r, lin.r, 1e-5, `${hex} r`);
    perto(linVolta.g, lin.g, 1e-5, `${hex} g`);
    perto(linVolta.b, lin.b, 1e-5, `${hex} b`);

    perto(linearParaSrgb(linVolta.r), srgb.r, 1e-5, `${hex} sr`);
    const lch = linearSrgbParaOklch(lin.r, lin.g, lin.b);
    const lch2 = oklabParaOklch(lab);
    perto(lch.L, lch2.L, 1e-6);
    perto(lch.C, lch2.C, 1e-6);
    perto(lch.h, lch2.h, 1e-6);

    const hexVolta = oklchParaHex(lch.L, lch.C, lch.h);
    assert.equal(hexVolta.toLowerCase(), hex.toLowerCase());
  }
});

test('deltaE OKLab e diferença circular de matiz', () => {
  const c1 = hexParaOklab('#000000');
  const c2 = hexParaOklab('#ffffff');
  perto(deltaEOklab(c1, c2), 1.0, 1e-4);
  perto(deltaEOklab(c1, c1), 0.0, 1e-9);

  perto(diferencaMatizGraus(355, 5), 10, 1e-6);
  perto(diferencaMatizGraus(5, 355), 10, 1e-6);
  perto(diferencaMatizGraus(10, 190), 180, 1e-6);
  perto(diferencaMatizGraus(40, 52), 12, 1e-6);
});
