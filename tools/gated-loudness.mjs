// BS.1770-4 gated loudness (LUFS-style) over a K-weighted signal, copied from drumline-radio
// (tools/browser/gated-loudness.mjs). 400 ms blocks every 100 ms, a -70 LUFS absolute gate and a
// 10 LU relative gate, so the silence between notes cannot pull a sparse song down. It is injected
// into page code with its own toString(), so it must use only its arguments, Math and locals.
//   gatedLoudness(data, from, to, rate) -> LUFS over data[from..to) (`to` exclusive)
export function gatedLoudness(data, from, to, rate) {
  const block = Math.round(0.4 * rate); // 400 ms
  const step = Math.round(0.1 * rate); // 100 ms
  const n = Math.max(0, to - from);
  const zs = [];
  if (n < block) {
    // A range shorter than one block is measured as it is, as a single block.
    let sq = 0;
    for (let i = from; i < to; i += 1) sq += data[i] * data[i];
    zs.push(sq / Math.max(1, n));
  } else {
    for (let s = from; s + block <= to; s += step) {
      let sq = 0;
      for (let i = s; i < s + block; i += 1) sq += data[i] * data[i];
      zs.push(sq / block);
    }
  }
  const loud = (z) => (z > 0 ? -0.691 + 10 * Math.log10(z) : -Infinity);
  // Absolute gate: drop the blocks too quiet to hear at all (BS.1770's -70 LUFS gate).
  const abs = zs.filter((z) => loud(z) > -70);
  if (abs.length === 0) return -120;
  // Relative gate: drop the blocks more than 10 dB under the absolute-gated mean, so silence
  // between notes cannot pull the result down.
  const meanAbs = abs.reduce((a, b) => a + b, 0) / abs.length;
  const rel = -0.691 + 10 * Math.log10(meanAbs) - 10;
  const kept = abs.filter((z) => loud(z) > rel);
  if (kept.length === 0) return -120;
  const mean = kept.reduce((a, b) => a + b, 0) / kept.length;
  return -0.691 + 10 * Math.log10(mean);
}
