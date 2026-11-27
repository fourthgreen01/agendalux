'use strict';
/* Gera favicon.ico a partir de logo-nova.png.
   Embeds a imagem PNG original no formato ICO (suportado por navegadores modernos). */
const fs = require('fs');

const SRC = 'logo-nova.png';
const OUT = 'favicon.ico';

const png = fs.readFileSync(SRC);

/* ICO header */
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);   /* reservado */
header.writeUInt16LE(1, 2);   /* tipo 1 = ICO */
header.writeUInt16LE(1, 4);   /* 1 imagem */

/* Diretorio da imagem (16 bytes) */
const dir = Buffer.alloc(16);
const w = 256; /* declaramos 256; navegadores escalam */
const h = 256;
dir.writeUInt8(w >= 256 ? 0 : w, 0);
dir.writeUInt8(h >= 256 ? 0 : h, 1);
dir.writeUInt8(0, 2);
dir.writeUInt8(0, 3);
dir.writeUInt16LE(1, 4);   /* planos */
dir.writeUInt16LE(32, 6);   /* 32 bits */
dir.writeUInt32LE(png.length, 8); /* tamanho do bloco */
dir.writeUInt32LE(6 + 16, 12);   /* offset do bloco de imagem */

const ico = Buffer.concat([header, dir, png]);
fs.writeFileSync(OUT, ico);
console.log(`favicon.ico gerado: ${ico.length} bytes`);
