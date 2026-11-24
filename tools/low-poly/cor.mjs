/**
 * Conversão própria sRGB <-> linear sRGB <-> OKLab <-> OKLCH
 * Coeficientes oficiais de Björn Ottosson (https://bottosson.github.io/posts/oklab/).
 */

export function hexParaSrgb(hex) {
  const limpo = String(hex).trim().replace(/^#/, '');
  let completo = limpo;
  if (limpo.length === 3) {
    completo = limpo[0] + limpo[0] + limpo[1] + limpo[1] + limpo[2] + limpo[2];
  }
  if (!/^[0-9a-fA-F]{6}$/.test(completo)) {
    throw new Error(`Hex inválido: "${hex}"`);
  }
  const n = parseInt(completo, 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
  };
}

export function srgbParaHex(r, g, b) {
  const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const rr = clampByte(r).toString(16).padStart(2, '0');
  const gg = clampByte(g).toString(16).padStart(2, '0');
  const bb = clampByte(b).toString(16).padStart(2, '0');
  return `#${rr}${gg}${bb}`;
}

export function srgbParaLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearParaSrgb(c) {
  const v = Math.max(0, Math.min(1, c));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

export function linearSrgbParaOklab(r, g, b) {
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return {
    L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
  };
}

export function oklabParaLinearSrgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return {
    r: +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  };
}

export function oklabParaOklch({ L, a, b }) {
  const C = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { L, C, h: C < 1e-7 ? 0 : h };
}

export function oklchParaOklab(L, C, hGraus) {
  const rad = (hGraus * Math.PI) / 180;
  return {
    L,
    a: C * Math.cos(rad),
    b: C * Math.sin(rad),
  };
}

export function hexParaLinearSrgb(hex) {
  const s = hexParaSrgb(hex);
  return {
    r: srgbParaLinear(s.r),
    g: srgbParaLinear(s.g),
    b: srgbParaLinear(s.b),
  };
}

export function hexParaOklab(hex) {
  const lin = hexParaLinearSrgb(hex);
  return linearSrgbParaOklab(lin.r, lin.g, lin.b);
}

export function hexParaOklch(hex) {
  return oklabParaOklch(hexParaOklab(hex));
}

export function linearSrgbParaOklch(r, g, b) {
  return oklabParaOklch(linearSrgbParaOklab(r, g, b));
}

export function linearSrgbParaHex(r, g, b) {
  return srgbParaHex(linearParaSrgb(r), linearParaSrgb(g), linearParaSrgb(b));
}

export function oklchParaHex(L, C, hGraus) {
  const lab = oklchParaOklab(L, C, hGraus);
  const lin = oklabParaLinearSrgb(lab.L, lab.a, lab.b);
  return linearSrgbParaHex(lin.r, lin.g, lin.b);
}

export function deltaEOklab(c1, c2) {
  return Math.hypot(c1.L - c2.L, c1.a - c2.a, c1.b - c2.b);
}

export function diferencaMatizGraus(h1, h2) {
  return Math.abs((((h1 - h2) % 360) + 540) % 360 - 180);
}
