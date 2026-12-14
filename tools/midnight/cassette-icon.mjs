// A hand-pixelled version of the game's cassette for the Windows shell.
// Emit 32-bit BGRA icon DIBs and a 1-bit transparency mask for older views.
const palette = { '.': 0, '#': 0xff211832, r: 0xffff574f, y: 0xffffde48, w: 0xfffff2e0 };
const pixels = [
  '................',
  '................',
  '.##############.',
  '#wrrrrrrrrrrrrr#',
  '#ryyyyyyyyyyyyr#',
  '#ryyyyyyyyyyyyr#',
  '#ry##########yr#',
  '#ry#w#yyyy#w#yr#',
  '#ry##########yr#',
  '#rrrrrrrrrrrrrr#',
  '#rrr########rrr#',
  '#rr#rrryyrrr#rr#',
  '#r#rrrrrrrrrr#r#',
  '.##############.',
  '................',
  '................',
];

export function cassetteIcon() {
  const sizes = [16, 32, 48, 64, 128];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  const frames = sizes.map((size, i) => {
    const entry = 6 + 16 * i, mask = 40 + size * size * 4, stride = Math.ceil(size / 32) * 4;
    const frame = Buffer.alloc(mask + size * stride);
    header[entry] = header[entry + 1] = size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(frame.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += frame.length;
    frame.writeUInt32LE(40, 0);
    frame.writeUInt32LE(size, 4);
    frame.writeUInt32LE(2 * size, 8);
    frame.writeUInt16LE(1, 12);
    frame.writeUInt16LE(32, 14);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const color = palette[pixels[15 - Math.floor(y * 16 / size)][Math.floor(x * 16 / size)]];
      frame.writeUInt32LE(color, 40 + 4 * (x + size * y));
      if (!color) frame[mask + y * stride + (x >> 3)] |= 128 >> (x & 7);
    }
    return frame;
  });
  return Buffer.concat([header, ...frames]);
}
