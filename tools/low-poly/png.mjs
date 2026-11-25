import { deflateSync } from 'node:zlib';

const TABELA_CRC = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  TABELA_CRC[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = TABELA_CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function criarChunk(tipo, dados) {
  const tipoBuf = Buffer.from(tipo, 'ascii');
  const cabecalho = Buffer.alloc(8);
  cabecalho.writeUInt32BE(dados.length, 0);
  tipoBuf.copy(cabecalho, 4);

  const corpoCrc = Buffer.concat([tipoBuf, dados]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(corpoCrc), 0);

  return Buffer.concat([cabecalho, dados, crcBuf]);
}

/**
 * Codifica um buffer de pixels grayscale 8-bit (largura * altura bytes) em PNG válido,
 * usando apenas node:zlib (sem dependências externas).
 */
export function codificarPngGrayscale(largura, altura, pixels) {
  if (pixels.length !== largura * altura) {
    throw new Error(`Tamanho inválido de pixels: ${pixels.length} !== ${largura * altura}`);
  }
  const assinatura = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // color type: grayscale
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // Cada linha começa com 1 byte de filtro (0 = None)
  const bruto = Buffer.alloc((largura + 1) * altura);
  for (let y = 0; y < altura; y++) {
    const dest = y * (largura + 1);
    bruto[dest] = 0;
    const src = y * largura;
    for (let x = 0; x < largura; x++) {
      bruto[dest + 1 + x] = pixels[src + x];
    }
  }
  const comprimido = deflateSync(bruto, { level: 6 });

  return Buffer.concat([
    assinatura,
    criarChunk('IHDR', ihdr),
    criarChunk('IDAT', comprimido),
    criarChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Codifica um buffer RGB 8-bit (largura * altura * 3 bytes) em PNG válido,
 * usando apenas node:zlib (sem dependências externas).
 */
export function codificarPngRgb(largura, altura, rgb) {
  if (rgb.length !== largura * altura * 3) {
    throw new Error(`Tamanho inválido de pixels RGB: ${rgb.length} !== ${largura * altura * 3}`);
  }
  const assinatura = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = largura * 3;
  const bruto = Buffer.alloc((stride + 1) * altura);
  for (let y = 0; y < altura; y++) {
    const dest = y * (stride + 1);
    bruto[dest] = 0;
    const src = y * stride;
    bruto.set(rgb.subarray(src, src + stride), dest + 1);
  }
  const comprimido = deflateSync(bruto, { level: 6 });

  return Buffer.concat([
    assinatura,
    criarChunk('IHDR', ihdr),
    criarChunk('IDAT', comprimido),
    criarChunk('IEND', Buffer.alloc(0)),
  ]);
}
