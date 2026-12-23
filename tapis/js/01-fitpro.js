/* PeakRun · Protocole FitPro (iFit) : trames Bluetooth des tapis et vélos ProForm / NordicTrack */
/* FitPro (port de QZ / OpenFit, GPL-3.0-or-later) */
// FitPro BLE protocol (ProForm / NordicTrack / iFit), port to JavaScript.
// Adapted from QZ (cagnulein/qdomyos-zwift, fitproprotocol.h) and OpenFit
// (BaconWappedBitcoin/openfit, UnlockCalculator.kt). GPL-3.0-or-later.
const FitPro = (() => {
  const sum = (a, n) => { let s = 0; for (let i = 0; i < n && i < a.length; i++) s = (s + a[i]) & 0xff; return s; };
  const validFrame = f => f.length >= 4 && f.length <= 255 && f[1] === f.length && f[f.length - 1] === sum(f, f.length - 1);
  function command(device, opcode, content = []) {
    if (content.length > 251) return [];
    const f = [device, content.length + 4, opcode, ...content];
    f.push(sum(f, f.length));
    return f;
  }
  function encode(frame) {
    if (!validFrame(frame) || frame.length > 251) return [];
    const p = [0x02, 0x04, 0x02, frame.length, ...frame];
    const count = Math.floor((p.length + 17) / 18);
    const out = [[0xfe, 0x02, p.length, count + 1]];
    for (let i = 0, pos = 0; pos < p.length; i++) {
      const rem = p.length - pos, n = Math.min(rem, 18);
      const c = [rem <= 18 ? 0xff : i, n, ...p.slice(pos, pos + n)];
      while (c.length < 20) c.push(0);
      out.push(c); pos += n;
    }
    return out;
  }
  function decodeReply(chunks) {
    if (chunks.length < 2 || chunks.length > 16) return [];
    const h = chunks[0];
    if (h.length < 4 || h.length > 20 || h[0] !== 0xfe || h[1] !== 0x02 || h[3] !== chunks.length) return [];
    const p = [];
    for (let i = 1; i < chunks.length; i++) {
      const c = chunks[i], last = i + 1 === chunks.length;
      if (c.length < 2 || c.length > 20 || c[0] !== (last ? 0xff : i - 1) || c[1] === 0 || c[1] > 18 ||
          (!last && c[1] !== 18) || c.length < 2 + c[1] || p.length + c[1] > h[2]) return [];
      p.push(...c.slice(2, 2 + c[1]));
    }
    if (p.length !== h[2] || p.length < 8 || p[0] !== 1 || p[1] !== 4 || p[2] !== 2 || p[3] !== p.length - 4) return [];
    const f = p.slice(4);
    return validFrame(f) ? f : [];
  }
  const le32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const sbyte = b => (b < 128 ? b : b - 256);
  const successfulReply = (f, op, min) => f.length >= min && validFrame(f) && (f[0] === 4 || (typeof FP_DEVS !== 'undefined' && FP_DEVS.includes(f[0]))) && f[2] === op && f[3] === 2;
  function computeUnlock(d, s, v) {
    if (!successfulReply(d, 0x81, 11) || !successfulReply(s, 0x82, 16) || !successfulReply(v, 0x84, 6)) return [];
    let mask = 0;
    for (let i = 0; i < 4; i++) mask = (mask + (sbyte(d[6 + i]) << (8 * i))) | 0;
    const factor = le32(s, 7);
    let key = le32(s, 11);
    if (key === 370357 && factor === 39915) key = 374677;
    const k = key | 0, r = new Array(36).fill(0);
    for (let i = 0; i < 32; i++) {
      const b = i + 1;
      let mixed;
      if (((mask >>> i) & 1) === 0) mixed = Math.imul((i + factor) | 0, b);
      else if (i < 16) mixed = ((k << 16) | (k >> 16)) >> i;
      else mixed = k >> i;
      r[i] = (b ^ mixed) & 0xff;
    }
    const secret = sbyte(v[4]) * 8;
    for (let i = 0; i < 4; i++) r[32 + i] = (secret >> (8 * i)) & 0xff;
    return r;
  }
  const SIZES = { 2: 2, 5: 2, 12: 1, 36: 1, 95: 1, 96: 1, 100: 1, 108: 1, 0: 2, 1: 2, 3: 2, 15: 2, 16: 2, 17: 2, 27: 2, 28: 2, 30: 2, 31: 2,
    34: 2, 35: 2, 46: 2, 52: 2, 54: 2, 71: 2, 4: 4, 10: 4, 20: 4, 21: 4, 69: 4, 70: 4, 75: 4, 76: 4 };
  const fieldSize = id => SIZES[id] || 0;
  const TELEMETRY = [0, 1, 3, 4, 10, 12, 15, 16, 20, 21, 46, 52, 54, 71, 75, 76, 96];
  const LIMITS = [12, 27, 28, 30, 31, 34, 35, 36, 46, 69, 70, 71, 100];
  function bitmap(ids) {
    if (!ids.length) return [0];
    const max = ids[ids.length - 1];
    if (max > 115) return [];
    const r = new Array(2 + Math.floor(max / 8)).fill(0);
    r[0] = r.length - 1;
    for (const id of ids) { if (id > max || !fieldSize(id)) return []; r[1 + (id >> 3)] |= 1 << (id % 8); }
    return r;
  }
  const readFields = ids => { const m = bitmap(ids); return m.length ? [0, ...m] : []; };
  function writeFields(fields) { // fields: object id -> value
    const ids = Object.keys(fields).map(Number).sort((a, b) => a - b);
    if (!ids.length) return [];
    const r = bitmap(ids);
    if (!r.length) return [];
    for (const id of ids) {
      const size = fieldSize(id), v = fields[id] >>> 0;
      if (!size || (size < 4 && v >= 2 ** (size * 8))) return [];
      for (let i = 0; i < size; i++) r.push((v >>> (8 * i)) & 0xff);
    }
    r.push(0);
    return r;
  }
  function decodeFields(f, ids) {
    if (!successfulReply(f, 2, 5)) return null;
    const out = {}; let o = 4;
    for (const id of ids) {
      const size = fieldSize(id);
      if (!size || o + size > f.length - 1 || id in out) return null;
      let v = 0;
      for (let i = 0; i < size; i++) v += f[o++] * 2 ** (8 * i);
      out[id] = v;
    }
    return o === f.length - 1 ? out : null;
  }
  const signedHundredths = v => (v < 0x8000 ? v : v - 65536) / 100;
  const wireHundredths = v => Math.round(v * 100) & 0xffff;
  class Assembler {
    constructor() { this.c = []; }
    reset() { this.c = []; }
    append(chunk) {
      if (!chunk.length) return [];
      if (chunk[0] === 0xfe) {
        this.reset();
        if (chunk.length >= 4 && chunk.length <= 20 && chunk[1] === 2 && chunk[3] >= 2 && chunk[3] <= 16) this.c.push(chunk);
        return [];
      }
      if (!this.c.length) return [];
      this.c.push(chunk);
      if (chunk[0] === 0xff || this.c.length >= this.c[0][3]) { const f = decodeReply(this.c); this.reset(); return f; }
      return [];
    }
  }
  return { command, encode, decodeReply, computeUnlock, successfulReply, readFields, writeFields, decodeFields,
    signedHundredths, wireHundredths, Assembler, TELEMETRY, LIMITS };
})();

