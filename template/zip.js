// A ZIP archive without compression: PNG files are already compressed.
function zip(files) { // [[name, Uint8Array]] -> Blob parts
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const pack = (...fields) => { // [bytes, value]...
    const out = new DataView(new ArrayBuffer(fields.reduce((s, f) => s + f[0], 0)));
    fields.reduce((at, [size, v]) => { size === 2 ? out.setUint16(at, v, true) : out.setUint32(at, v, true); return at + size; }, 0);
    return new Uint8Array(out.buffer);
  };
  const now = new Date(), day = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate(), time = now.getHours() << 11 | now.getMinutes() << 5;
  const body = [], index = [];
  let at = 0, indexSize = 0;
  for (const [name, data] of files) {
    const n = new TextEncoder().encode(name);
    const common = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, day], [4, crc(data)], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
    const head = pack([4, 0x04034b50], ...common), entry = pack([4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]);
    body.push(head, n, data); index.push(entry, n);
    at += head.length + n.length + data.length; indexSize += entry.length + n.length;
  }
  return [...body, ...index, pack([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, indexSize], [4, at], [2, 0])];
}
