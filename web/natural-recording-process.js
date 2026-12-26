/* Offline DSP. The worker receives a copy, never the original take. */
'use strict';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  TAU = 2 * Math.PI;
function level(x, rate) {
  const n = Math.round(rate * 0.05);
  let max = 0,
    sum = 0,
    count = 0;
  const powers = [];
  for (let start = 0; start < x.length; start += n) {
    let p = 0;
    const end = Math.min(start + n, x.length);
    for (let i = start; i < end; i++) p += x[i] * x[i];
    p /= end - start;
    powers.push(p);
    max = Math.max(p, max);
  }
  for (const p of powers)
    if (p > Math.max(1e-9, max * 0.004)) {
      sum += p;
      count++;
    }
  return Math.sqrt(sum / (count || 1));
}
// Periodic square-root Hann analysis / synthesis for 50% overlapped spectra.
function reduceNoise(x, strength) {
  if (!strength) return;
  const size = 1024,
    half = size / 2,
    re = new Float64Array(size),
    im = re.slice(),
    cos = re.slice(),
    sin = re.slice(),
    window = re.slice(),
    rev = new Uint16Array(size);
  for (let i = 0; i < size; i++) {
    window[i] = Math.sin((Math.PI * i) / size);
    cos[i] = Math.cos((TAU * i) / size);
    sin[i] = Math.sin((TAU * i) / size);
    rev[i] = (rev[i >> 1] >> 1) | ((i & 1) * half);
  }
  function fft(dir) {
    for (let i = 0; i < size; i++) {
      const j = rev[i];
      if (i < j) {
        let t = re[i];
        re[i] = re[j];
        re[j] = t;
        t = im[i];
        im[i] = im[j];
        im[j] = t;
      }
    }
    for (let stride = 1; stride < size; stride *= 2) {
      const skip = half / stride;
      for (let i = 0; i < size; i += stride * 2)
        for (let j = 0; j < stride; j++) {
          const a = i + j,
            b = a + stride,
            c = cos[j * skip],
            s = dir * sin[j * skip];
          const r = re[b] * c - im[b] * s,
            v = im[b] * c + re[b] * s;
          re[b] = re[a] - r;
          im[b] = im[a] - v;
          re[a] += r;
          im[a] += v;
        }
    }
  }
  function analyze(at) {
    im.fill(0);
    for (let i = 0; i < size; i++) re[i] = (x[i + at] || 0) * window[i];
    fft(-1);
  }
  const floor = new Float32Array(half + 1),
    smooth = floor.slice().fill(1);
  const probes = Math.min(96, Math.ceil(x.length / half)),
    samples = Array.from(floor, () => new Float32Array(probes));
  for (let j = 0; j < probes; j++) {
    analyze(Math.floor((j * (x.length - size)) / probes));
    for (let i = 0; i <= half; i++) samples[i][j] = re[i] * re[i] + im[i] * im[i];
  }
  // Estimate stationary noise from quiet bins. Limit attenuation to avoid musical noise.
  for (let i = 0; i <= half; i++) floor[i] = samples[i].sort()[Math.floor(0.15 * probes)] * 5;
  const prev = new Float32Array(half);
  for (let at = -half; at < x.length; at += half) {
    analyze(at);
    for (let i = 0; i <= half; i++) {
      const power = re[i] * re[i] + im[i] * im[i];
      const gain = 1 - strength * Math.min(0.84, (1.8 * floor[i]) / (1e-15 + power + floor[i]));
      smooth[i] += (gain - smooth[i]) * (gain > smooth[i] ? 0.8 : 0.32);
      const g = smooth[i];
      re[i] *= g;
      im[i] *= g;
      if (i && i < half) {
        re[size - i] *= g;
        im[size - i] *= g;
      }
    }
    fft(1);
    for (let i = 0; i < half; i++) {
      if (at + i >= 0 && at + i < x.length) x[at + i] = prev[i] + (re[i] * window[i]) / size;
      prev[i] = (re[i + half] * window[i + half]) / size;
    }
  }
}
// Estimate periodicity at 8 kHz. Avoid assigning a pitch to breaths and consonants.
function tune(x, rate, strength) {
  if (!strength) return;
  const step = Math.round(rate / 8000),
    sr = rate / step,
    hop = Math.round(sr * 0.01),
    size = hop * 4;
  const small = new Float32Array(Math.floor(x.length / step));
  for (let i = 0; i < small.length; i++) {
    let sum = 0;
    for (let j = 0; j < step; j++) sum += x[i * step + j];
    small[i] = sum / step;
  }
  const periods = new Float32Array(Math.ceil(small.length / hop)),
    scores = new Float32Array(Math.ceil(sr / 72) + 1);
  for (let k = 2; k * hop + size / 2 < small.length; k++) {
    const start = k * hop - size / 2;
    let best = 0,
      lag = 0;
    for (let t = 1; t < scores.length; t++) {
      let ab = 0,
        energy = 0;
      for (let i = start; i < start + size - t; i++) {
        const a = small[i],
          b = small[i + t];
        ab += a * b;
        energy += a * a + b * b;
      }
      scores[t] = (2 * ab) / (energy + 1e-7);
      if (
        t > sr / 1000 &&
        t > 2 &&
        scores[t - 1] > scores[t] &&
        scores[t - 1] >= scores[t - 2] &&
        scores[t - 1] > best + 0.045
      ) {
        best = scores[t - 1];
        lag = t - 1;
      }
    }
    if (best < 0.8 || lag < sr / 950) continue;
    const denom = 2 * (2 * scores[lag] - scores[lag - 1] - scores[lag + 1]);
    periods[k] = (lag + (scores[lag + 1] - scores[lag - 1]) / (denom || 1)) * step;
  }
  // Pitch-synchronous overlap-add. Shift voiced epochs only, using the singer's
  // own waveform without stretching its spectral envelope or changing the clock.
  const frame = hop * step,
    output = x.slice();
  for (let k = 2; k < periods.length; ) {
    if (!periods[k]) {
      k++;
      continue;
    }
    const start = k++;
    while (periods[k] && Math.abs(periods[k] / periods[k - 1] - 1) < 0.06) k++;
    if (k - start < 8) continue;
    const from = frame * start,
      to = frame * (k - 1),
      marks = [from];
    const period = (pos) => periods[clamp(Math.round(pos / frame), start, k - 1)];
    while (marks.at(-1) < to) {
      const pos = marks.at(-1);
      marks.push(pos + period(pos));
    }
    const acc = new Float32Array(to - from + 1),
      weight = new Float32Array(to - from + 1);
    let idx = 0;
    for (let pos = from; pos < to; ) {
      while (idx + 1 < marks.length && Math.abs(marks[idx + 1] - pos) < Math.abs(marks[idx] - pos))
        idx++;
      const center = Math.round(marks[idx]),
        p = period(center),
        at = Math.round(pos);
      const radius = Math.round(p);
      for (let j = -radius; j <= radius; j++) {
        const dest = at + j - from;
        if (dest < 0 || dest >= acc.length) continue;
        const w = 0.5 + 0.5 * Math.cos((Math.PI * j) / radius);
        acc[dest] += w * x[center + j];
        weight[dest] += w;
      }
      // Tune the local note centre, retaining short-time pitch changes (vibrato).
      let mean = 0;
      for (let j = -4; j <= 4; j++) mean += period(pos + j * frame) / 9;
      const note = 69 + 12 * Math.log2(rate / (440 * mean));
      pos += p / Math.pow(2, ((Math.round(note) - note) * strength) / 12);
    }
    for (let i = from; i < to; i++) {
      const u = i - from,
        fade = Math.min(1, u / (frame * 1.5), (to - i) / (frame * 1.5));
      if (weight[u] > 0.01) output[i] = x[i] + fade * (acc[u] / weight[u] - x[i]);
    }
  }
  x.set(output);
}
function enhance(x, rate, { clean, pitch, clarity }) {
  if (!clean && !pitch && !clarity) return x;
  const rms = level(x, rate);
  let dc = 0,
    prev = 0;
  const hp = Math.exp((-TAU * 65) / rate);
  for (let i = 0; i < x.length; i++) {
    const a = x[i];
    dc = hp * (dc + a - prev);
    prev = a;
    x[i] = dc;
  }
  reduceNoise(x, clean);
  tune(x, rate, pitch);
  let lo = 0,
    hi = 0,
    env = 0,
    sibilance = 0;
  const low = 1 - Math.exp((-TAU * 1300) / rate),
    high = 1 - Math.exp((-TAU * 5900) / rate);
  const release = Math.exp(-1 / (0.085 * rate)),
    attack = 1 - Math.exp(-1 / (0.004 * rate));
  for (let i = 0; i < x.length; i++) {
    const a = x[i];
    lo += low * (a - lo);
    hi += high * (a - hi);
    sibilance = Math.max(Math.abs(a - hi), sibilance * release);
    const shaped =
      a + clarity * (0.37 * (hi - lo) - 0.38 * clamp(sibilance / (rms + 0.001) - 1, 0, 1) * (a - hi));
    env = Math.max(env * release, env + attack * (Math.abs(shaped) - env));
    x[i] = shaped * Math.pow(Math.min(1, (1.7 * rms + 0.001) / (env + 0.0001)), 0.52 * clarity);
  }
  const gain = clamp(rms / (level(x, rate) + 1e-8), 0.7, 1.75);
  for (let i = 0; i < x.length; i++) x[i] = clamp(x[i] * gain, -0.99, 0.99);
  return x;
}
function master(channels, v, rate, opt) {
  const offset = Math.round((rate * opt.offsetMs) / 1000);
  const len = Math.min(rate * 240, Math.max(channels[0].length, v.length + offset));
  const bed = level(channels[0], rate),
    voice = level(v, rate);
  const vg = opt.voiceGain * (opt.auto ? clamp(0.135 / (voice + 0.0001), 0.15, 5) : 1);
  const mg = opt.musicGain * (opt.auto ? clamp(0.12 / (bed + 0.0001), 0.12, 4) : 1);
  let peak = 0,
    envelope = 0;
  const release = Math.exp(-1 / (0.15 * rate));
  for (let c = 0; c < channels.length; c++)
    if (channels[c].length < len) {
      const buf = new Float32Array(len);
      buf.set(channels[c]);
      channels[c] = buf;
    }
  for (let i = 0; i < len; i++) {
    const vocal = (v[i - offset] || 0) * vg;
    envelope = Math.max(envelope * release, Math.abs(vocal));
    const duck = opt.auto ? 1 - 0.13 * Math.min(1, envelope * 5) : 1;
    for (let c = 0; c < channels.length; c++) {
      const ch = channels[c],
        value = mg * duck * ch[i] + vocal;
      ch[i] = value;
      peak = Math.max(peak, Math.abs(value));
    }
  }
  const gain = opt.auto
    ? Math.min(2.6, 0.16 / (level(channels[0], rate) + 0.0001), 1.35 / (peak + 0.0001))
    : Math.min(1, 0.96 / (peak + 0.0001));
  for (const ch of channels)
    for (let i = 0; i < len; i++) {
      const a = ch[i] * gain;
      ch[i] =
        opt.auto && Math.abs(a) > 0.72
          ? Math.sign(a) * (0.72 + 0.16 * Math.tanh((Math.abs(a) - 0.72) / 0.16))
          : a;
    }
  return channels;
}
if (typeof module === 'object') module.exports = { enhance, master, tune, reduceNoise, level };
else
  self.onmessage = ({ data }) => {
    const { channels, x, rate, options } = data;
    const result = channels ? master(channels, x, rate, options) : [enhance(x, rate, options)];
    self.postMessage(
      result,
      result.map((y) => y.buffer),
    );
  };
