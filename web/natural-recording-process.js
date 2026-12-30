/* The page processes its own copy of the take. The arrangement worker and
 * synchronous callers drain the same DSP without changing its sample clock. */
'use strict';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  TAU = 2 * Math.PI;
function drain(steps) {
  let step;
  do {
    step = steps.next();
  } while (!step.done);
  return step.value;
}
function level(x, rate) {
  return drain(levelSteps(x, rate));
}
function* levelSteps(x, rate) {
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
    if (powers.length % 64 === 0) yield;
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
  return drain(noiseSteps(x, strength));
}
function* noiseSteps(x, strength) {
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
    if (at % (half * 16) === 0) yield;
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
function trackPitch(x, rate) {
  return drain(pitchSteps(x, rate));
}
function* pitchSteps(x, rate) {
  const step = Math.round(rate / 8000),
    sr = rate / step,
    hop = Math.round(sr * 0.01),
    size = hop * 4;
  const small = new Float32Array(Math.floor(x.length / step));
  for (let i = 0; i < small.length; i++) {
    if (i % 32768 === 0) yield;
    let sum = 0;
    for (let j = 0; j < step; j++) sum += x[i * step + j];
    small[i] = sum / step;
  }
  const periods = new Float32Array(Math.ceil(small.length / hop)),
    scores = new Float32Array(Math.ceil(sr / 72) + 1);
  for (let k = 2; k * hop + size / 2 < small.length; k++) {
    if (k % 32 === 0) yield;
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
  return { periods, frame: hop * step };
}
function tune(x, rate, strength) {
  return drain(tuneSteps(x, rate, strength));
}
function* tuneSteps(x, rate, strength, shift = 0, harmony = 0) {
  if (!strength && !shift && !harmony) return;
  const { periods, frame } = yield* pitchSteps(x, rate);
  // Pitch-synchronous overlap-add. Shift voiced epochs only, using the singer's
  // own waveform without stretching its spectral envelope or changing the clock.
  // Write disjoint voiced runs in place after all source reads for that run.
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
    while (marks[marks.length - 1] < to) {
      const pos = marks[marks.length - 1];
      marks.push(pos + period(pos));
    }
    // Combine the lead and optional octave before writing back to the take.
    function* resample(octave) {
      const acc = new Float32Array(to - from + 1),
        weight = new Float32Array(to - from + 1);
      let idx = 0,
        nextPause = from;
      for (let pos = from; pos < to; ) {
        if (pos >= nextPause) {
          yield;
          nextPause += 16384;
        }
        while (
          idx + 1 < marks.length &&
          Math.abs(marks[idx + 1] - pos) < Math.abs(marks[idx] - pos)
        )
          idx++;
        const center = Math.round(marks[idx]),
          p = period(center),
          at = Math.round(pos);
        const radius = Math.round(octave ? p * 2 : p);
        for (let j = -radius; j <= radius; j++) {
          const dest = at + j - from;
          if (dest < 0 || dest >= acc.length) continue;
          if (center + j < 0 || center + j >= x.length) continue;
          const w = 0.5 + 0.5 * Math.cos((Math.PI * j) / radius);
          // Expand each grain as well as the spacing for the lower octave.
          // Spacing alone can reinforce the lead instead of sounding below it.
          if (octave) {
            const source = center + j * 0.5;
            const left = Math.floor(source);
            acc[dest] += w * (source === left ? x[left] : (x[left] + x[left + 1]) * 0.5);
          } else acc[dest] += w * x[center + j];
          weight[dest] += w;
        }
        // Tune the local note centre, retaining short-time pitch changes (vibrato).
        let mean = 0;
        for (let j = -4; j <= 4; j++) mean += period(pos + j * frame) / 9;
        const note = 69 + 12 * Math.log2(rate / (440 * mean));
        pos +=
          (p / Math.pow(2, ((Math.round(note) - note) * strength + shift) / 12)) * (octave ? 2 : 1);
      }
      for (let i = 0; i < acc.length; i++) {
        if (!(i % 65536)) yield;
        acc[i] = weight[i] > 0.01 ? acc[i] / weight[i] : x[from + i];
      }
      return acc;
    }
    const lead = yield* resample(false);
    const lower = harmony ? yield* resample(true) : null;
    for (let i = from; i < to; i++) {
      if (i % 65536 === 0) yield;
      const u = i - from,
        fade = Math.min(1, u / (frame * 1.5), (to - i) / (frame * 1.5));
      x[i] += fade * (lead[u] - x[i] + (lower ? harmony * 0.48 * lower[u] : 0));
    }
  }
}
// A second-order rumble filter followed by a gentle, look-ahead expander.
// The expander never closes completely. Quiet words and phrase tails fade smoothly.
function* breezeSteps(x, rate, strength = 1) {
  const k = Math.tan((Math.PI * 72 * Math.sqrt(strength)) / rate),
    norm = 1 / (1 + Math.SQRT2 * k + k * k),
    a1 = 2 * (k * k - 1) * norm,
    a2 = (1 - Math.SQRT2 * k + k * k) * norm;
  let s1 = 0,
    s2 = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % 65536 === 0) yield;
    const input = norm * x[i],
      y = input + s1;
    s1 = s2 - 2 * input - a1 * y;
    s2 = input - a2 * y;
    x[i] = y;
  }
  yield* expandPauses(x, rate, strength);
}
function* expandPauses(x, rate, strength) {
  const active = yield* levelSteps(x, rate);
  if (active < 1e-6) return;
  const look = Math.round(0.012 * rate),
    release = Math.exp(-1 / (0.075 * rate)),
    open = 1 - Math.exp(-1 / (0.003 * rate)),
    close = 1 - Math.exp(-1 / (0.055 * rate));
  let peak = 0,
    gain = 1;
  for (let i = -look; i < x.length; i++) {
    if (i % 65536 === 0) yield;
    peak = Math.max(peak * release, Math.abs(x[i + look] || 0));
    const fraction = clamp((peak / active - 0.055) / 0.19, 0, 1);
    const target = 0.28 + 0.72 * fraction * fraction * (3 - 2 * fraction);
    gain += (target - gain) * (target > gain ? open : close);
    if (i >= 0) x[i] *= 1 + strength * (gain - 1);
  }
}

// Parallel tone shaping and soft compression. No pitch, speed or timing changes.
// Filter and envelope state stay continuous while yielding to the phone UI.
function* polishSteps(x, rate, amount) {
  const rms = yield* levelSteps(x, rate);
  if (rms < 1e-6) return;
  const alpha = (hz) => 1 - Math.exp((-TAU * hz) / rate);
  const body = alpha(240),
    box = alpha(630),
    mid = alpha(1750),
    top = alpha(5600),
    attack = 1 - Math.exp(-1 / (rate * 0.008)),
    release = 1 - Math.exp(-1 / (rate * 0.105)),
    deEss = Math.exp(-1 / (rate * 0.045));
  let low = 0,
    lowMid = 0,
    core = 0,
    high = 0,
    hiss = 0,
    power = rms * rms;
  for (let i = 0; i < x.length; i++) {
    if (i % 32768 === 0) yield;
    const input = x[i];
    low += body * (input - low);
    lowMid += box * (input - lowMid);
    core += mid * (input - core);
    high += top * (input - high);
    const air = input - high;
    hiss = Math.max(Math.abs(air), hiss * deEss);
    const presence = 0.63 * (high - core),
      warmth = 0.18 * low - 0.48 * (lowMid - low),
      tame = clamp((hiss / rms - 0.32) * 0.55, 0, 0.72);
    const tone = input + presence + warmth - tame * air;
    power += (tone * tone - power) * (tone * tone > power ? attack : release);
    // Bring quieter syllables forward without lifting the room between phrases.
    const localLevel = Math.sqrt(power) / rms;
    const compression = Math.min(
      1 + 0.45 * clamp((localLevel - 0.08) / 0.24, 0, 1),
      Math.sqrt(1.45 / (localLevel + 0.45)),
    );
    const peak = 4.5 * rms;
    const finished = peak * Math.tanh((tone * compression) / peak);
    x[i] = input + amount * (finished - input);
  }
}
// Transposed direct form II biquads. Keep only two samples of history per band.
function vocalFilter(rate, type, hz, q, db = 0) {
  const w = TAU * Math.min(hz / rate, 0.44);
  const c = Math.cos(w),
    alpha = Math.sin(w) / (2 * q),
    a = 10 ** (db / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'shelf') {
    const t = 2 * Math.sqrt(a) * alpha;
    b0 = a * (a + 1 + (a - 1) * c + t);
    b1 = -2 * a * (a - 1 + (a + 1) * c);
    b2 = a * (a + 1 + (a - 1) * c - t);
    a0 = a + 1 - (a - 1) * c + t;
    a1 = 2 * (a - 1 - (a + 1) * c);
    a2 = a + 1 - (a - 1) * c - t;
  } else if (type === 'highpass') {
    b0 = b2 = (1 + c) / 2;
    b1 = -2 * b0;
    a0 = 1 + alpha;
    a1 = -2 * c;
    a2 = 1 - alpha;
  } else {
    b0 = 1 + alpha * a;
    b1 = a1 = -2 * c;
    b2 = 1 - alpha * a;
    a0 = 1 + alpha / a;
    a2 = 1 - alpha / a;
  }
  b0 /= a0;
  b1 /= a0;
  b2 /= a0;
  a1 /= a0;
  a2 /= a0;
  let z1 = 0,
    z2 = 0;
  return (x) => {
    const y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    return y;
  };
}

// Approximate gated K-weighted power for relative matching, not a delivery meter.
// 400 ms windows / 100 ms hop, excluding silence and very quiet sections.
function* listeningPower(x, rate) {
  const shelf = vocalFilter(rate, 'shelf', 1682, 0.707, 4);
  const hp = vocalFilter(rate, 'highpass', 38, 0.5);
  const hop = Math.round(rate / 10),
    powers = [],
    ring = [0, 0, 0, 0];
  for (let start = 0, n = 0; start < x.length; start += hop, n++) {
    if (!(n % 12)) yield;
    let p = 0;
    const end = Math.min(x.length, start + hop);
    for (let i = start; i < end; i++) {
      const v = hp(shelf(x[i]));
      p += v * v;
    }
    ring[n % 4] = p / hop;
    if (n >= 3 || (end === x.length && !powers.length))
      powers.push((ring[0] + ring[1] + ring[2] + ring[3]) / 4);
  }
  const average = (floor) => {
    let sum = 0,
      count = 0;
    for (const p of powers)
      if (p > floor) {
        sum += p;
        count++;
      }
    return sum / Math.max(count, 1);
  };
  return average(Math.max(1.17e-7, average(1.17e-7) * 0.1));
}

// Four damped delay lines with orthogonal feedback. No delay on the lead vocal.
function* vocalRoom(x, rate, wet) {
  const delay = [0.0297, 0.0371, 0.0411, 0.0437].map((t) => new Float32Array(Math.round(rate * t)));
  const tail = new Float64Array(4);
  const damping = 1 - Math.exp((-TAU * 5300) / rate);
  const low = 1 - Math.exp((-TAU * 210) / rate);
  let bass = 0;
  for (let i = 0; i < x.length; i++) {
    if (!(i % 32768)) yield;
    let sum = 0;
    for (let j = 0; j < 4; j++) {
      const line = delay[j];
      tail[j] += damping * (line[i % line.length] - tail[j]);
      sum += tail[j];
    }
    bass += low * (x[i] - bass);
    for (let j = 0; j < 4; j++) {
      const line = delay[j];
      line[i % line.length] = x[i] - bass + 0.53 * (tail[j] - sum * 0.5);
    }
    x[i] += wet * (tail[0] - tail[1] + tail[2] + tail[3]) * 0.5;
  }
}

function* productionSteps(x, rate, options, report) {
  const strength = clamp(options.intensity ?? 0.75, 0, 1);
  if (!strength) return x;
  const natural = options.mode === 'natural',
    creative = options.mode === 'advanced';
  const amount = strength * (natural ? 0.32 : 1);
  const custom = (name, standard, fallback = standard) =>
    creative ? clamp(options[name] ?? fallback, 0, 1) : standard;
  const clarity = custom('clarity', 0.84, 0.6);
  const depth = custom('depth', 0.63, 0.6);
  const air = custom('brightness', 0.6, 0.55);
  const mids = custom('tone', 0.5);
  const drive = custom('texture', 0.36, 0.35) * amount;
  const room = custom('space', natural ? 0 : 0.42, 0.45);
  const noise = custom('clean', natural ? 0.43 : 0.87, 0.55);
  const tuneAmount = custom('pitch', natural ? 0.09 : 0.32, 0.35) * strength;
  const shift = creative ? clamp(options.shift || 0, -2, 2) : 0;
  const harmony = custom('harmony', 0) * strength;
  report('Checking the original level…');
  const reference = yield* listeningPower(x, rate);
  if (!reference) return x;
  report('Reducing background noise…');
  if (options.breeze) yield* breezeSteps(x, rate, strength);
  else {
    const hp = vocalFilter(rate, 'highpass', (natural ? 50 : 70) * Math.sqrt(strength), 0.707);
    for (let i = 0; i < x.length; i++) {
      if (!(i % 65536)) yield;
      x[i] = hp(x[i]);
    }
  }
  yield* noiseSteps(x, Math.max(noise, options.breeze ? 0.93 : 0) * strength);
  if (tuneAmount || shift || harmony) {
    report('Refining held notes…');
    yield* tuneSteps(x, rate, tuneAmount, shift, harmony);
  }
  report('Shaping the vocal and softening sharp sounds…');
  const rms = yield* levelSteps(x, rate);
  if (!rms) return x;
  const body = vocalFilter(rate, 'peak', 175, 0.88, (depth * 12 - 4) * amount);
  const box = vocalFilter(rate, 'peak', 395, 1.05, -4.1 * amount);
  const tone = vocalFilter(rate, 'peak', 1050, 0.85, (mids * 10 - 5) * amount);
  const presence = vocalFilter(rate, 'peak', 3050, 0.77, 5.6 * clarity * amount);
  const top = vocalFilter(rate, 'shelf', 7600, 0.707, (air * 13 - 4) * amount);
  const ess = vocalFilter(rate, 'highpass', 5050, 0.707);
  const split = 1 - Math.exp((-TAU * 4400) / rate);
  const smooth = (ms) => 1 - Math.exp(-1000 / (rate * ms));
  const attack = smooth(6),
    release = smooth(105),
    fast = smooth(1.3),
    decay = smooth(47),
    smoothGain = smooth(15);
  let power = rms * rms,
    hiss = 0,
    low = 0,
    gain = 1;
  const sat = rms * (7 - 4 * drive);
  for (let i = 0; i < x.length; i++) {
    if (!(i % 32768)) yield;
    const y = top(presence(tone(box(body(x[i])))));
    const e = ess(y);
    hiss += (e * e - hiss) * (e * e > hiss ? fast : decay);
    low += split * (y - low);
    // Fast sidechain on sibilants attenuates the upper band only.
    const reduction = clamp((Math.sqrt(hiss) / rms - 0.17) * 1.35, 0, 0.82);
    const v = y - amount * reduction * (y - low);
    power += (v * v - power) * (v * v > power ? attack : release);
    // Soft knee near -5 dB relative to the active vocal. Taper below
    // phrase level so compression doesn't lift room noise in pauses.
    const relative = Math.sqrt(power) / rms;
    const compressed = Math.pow(1 + (relative / 0.6) ** 2, -0.34);
    const target = 1 + amount * (compressed - 1 - 0.64 * clamp(1 - relative / 0.25, 0, 1));
    gain += (target - gain) * (target < gain ? fast : smoothGain);
    const z = gain * v;
    x[i] = z + drive * (sat * Math.tanh(z / sat) - z);
  }
  if (room) {
    report('Adding room sound…');
    yield* vocalRoom(x, rate, room * 0.32 * amount);
  }
  // Let reverb decay but keep it from filling the space between lines.
  if (!options.breeze && noise) yield* expandPauses(x, rate, amount * noise);
  report('Matching playback levels…');
  const processed = yield* listeningPower(x, rate);
  const match = processed ? clamp(Math.sqrt(reference / processed), 0.35, 4) : 1;
  for (let i = 0; i < x.length; i++) {
    if (!(i % 65536)) yield;
    const y = x[i] * match;
    x[i] =
      Math.abs(y) < 0.86
        ? y
        : Math.sign(y) * (0.86 + 0.12 * Math.tanh((Math.abs(y) - 0.86) / 0.12));
  }
  return x;
}

function enhance(x, rate, options) {
  return drain(enhanceSteps(x, rate, options));
}
function* enhanceSteps(x, rate, options, report = () => {}) {
  if (options.mode) return yield* productionSteps(x, rate, options, report);
  // Keep the original speech and generic processor available for podcast edits.
  let { clean = 0, pitch = 0, clarity = 0, polish = 0, breeze = false } = options;
  if (!clean && !pitch && !clarity && !polish && !breeze) return x;
  report('Preparing vocal…');
  const rms = yield* levelSteps(x, rate);
  let dc = 0,
    prev = 0;
  const hp = Math.exp((-TAU * 65) / rate);
  for (let i = 0; i < x.length; i++) {
    if (i % 65536 === 0) yield;
    const a = x[i];
    dc = hp * (dc + a - prev);
    prev = a;
    x[i] = dc;
  }
  if (breeze) {
    report('Reducing wind and hiss…');
    yield* breezeSteps(x, rate);
    clean = Math.max(clean, 0.68);
  }
  if (clean) {
    report('Reducing background noise…');
    yield* noiseSteps(x, clean);
  }
  if (pitch) {
    report('Adjusting pitch…');
    yield* tuneSteps(x, rate, pitch);
  }
  report('Finishing the vocal…');
  let lo = 0,
    hi = 0,
    env = 0,
    sibilance = 0;
  const low = 1 - Math.exp((-TAU * 1300) / rate),
    high = 1 - Math.exp((-TAU * 5900) / rate);
  const release = Math.exp(-1 / (0.085 * rate)),
    attack = 1 - Math.exp(-1 / (0.004 * rate));
  for (let i = 0; i < x.length; i++) {
    if (i % 65536 === 0) yield;
    const a = x[i];
    lo += low * (a - lo);
    hi += high * (a - hi);
    sibilance = Math.max(Math.abs(a - hi), sibilance * release);
    const shaped =
      a +
      clarity * (0.37 * (hi - lo) - 0.38 * clamp(sibilance / (rms + 0.001) - 1, 0, 1) * (a - hi));
    env = Math.max(env * release, env + attack * (Math.abs(shaped) - env));
    x[i] = shaped * Math.pow(Math.min(1, (1.7 * rms + 0.001) / (env + 0.0001)), 0.52 * clarity);
  }
  if (polish > 0) {
    report('Polishing your voice…');
    yield* polishSteps(x, rate, clamp(polish, 0, 1));
  }
  const gain = clamp(rms / ((yield* levelSteps(x, rate)) + 1e-8), 0.7, 1.75);
  for (let i = 0; i < x.length; i++) {
    if (i % 65536 === 0) yield;
    x[i] = clamp(x[i] * gain, -0.99, 0.99);
  }
  return x;
}
function master(channels, v, rate, opt) {
  const audio =
    typeof module === 'object' ? require('./natural-recording-audio') : self.NaturalRecordingAudio;
  if (!audio) throw Error('Missing audio renderer.');
  const len = Math.min(
    rate * audio.MAX_SECONDS,
    Math.max(channels[0].length, v.length + Math.round((rate * opt.offsetMs) / 1000)),
  );
  const out = channels.map(() => new Float32Array(len));
  for (const progress of audio.masterBlocks(channels, v, rate, opt, out)) {
    /* synchronous renderer */
  }
  return out;
}
// Accompaniment runs in the audio worker. Times are in seconds on the original
// recording's clock. Nothing quantizes, pitch-shifts or re-sings the input.
const noteNames = 'C Db D Eb E F Gb G Ab A Bb B'.split(' ');
const scale = [0, 2, 4, 5, 7, 9, 11];
function transcribe(input, inputRate) {
  // Keep a common 10 ms analysis clock across 44.1 and 48 kHz devices.
  const rate = 8000,
    step = inputRate / rate;
  const x = new Float32Array(Math.floor(input.length / step));
  for (let i = 0; i < x.length; i++) {
    const a = i * step,
      b = Math.min(input.length, (i + 1) * step);
    let sum = 0;
    for (let j = Math.floor(a); j < b; j++) sum += input[j] * (Math.min(b, j + 1) - Math.max(a, j));
    x[i] = sum / step;
  }
  const { periods, frame } = trackPitch(x, rate);
  const dt = frame / rate,
    threshold = Math.max(0.00008, level(x, rate) * 0.09);
  const notes = [];
  let last = null;
  for (let i = 2; i < periods.length - 2; i++) {
    if (!periods[i]) continue;
    let power = 0;
    for (let j = i * frame; j < (i + 1) * frame; j++) power += x[j] * x[j];
    const energy = Math.sqrt(power / frame);
    if (energy < threshold) continue;
    const pitches = [];
    for (let j = i - 2; j <= i + 2; j++)
      if (periods[j]) pitches.push(69 + 12 * Math.log2(rate / periods[j] / 440));
    if (pitches.length < 3) continue;
    pitches.sort((a, b) => a - b);
    const pitch = pitches[pitches.length >> 1],
      time = i * dt;
    if (
      !last ||
      time - last.end > 0.075 ||
      Math.abs(pitch - last.pitch) > 0.85 ||
      (time - last.start > 0.16 && energy > last.energy * 2.3)
    ) {
      last = { start: time, pitch, energy, frames: 0 };
      notes.push(last);
    }
    last.end = time + dt;
    last.pitch += (pitch - last.pitch) / ++last.frames;
    last.attack = Math.max(last.attack || 0, energy);
    last.energy = energy;
  }
  const stable = [];
  const candidates = notes.filter((n) => n.frames * dt >= 0.065);
  for (const [i, n] of candidates.entries()) {
    // A breathy attack can lock onto twice the period for a few frames.
    // Only correct brief octave slips contiguous with a longer stable note.
    for (const other of [candidates[i - 1], candidates[i + 1]]) {
      if (
        !other ||
        other.frames <= n.frames ||
        n.frames * dt > 0.18 ||
        Math.max(other.start - n.end, n.start - other.end) > 0.04
      )
        continue;
      const d = other.pitch - n.pitch;
      if (Math.abs(Math.abs(d) - 12) < 0.8) n.pitch += 12 * Math.sign(d);
    }
    n.midi = Math.round(n.pitch);
    const prev = stable.at(-1);
    if (
      prev &&
      n.start - prev.end < 0.09 &&
      (prev.midi === n.midi ||
        (Math.abs(n.pitch - prev.pitch) < 1.1 && Math.min(n.frames, prev.frames) * dt < 0.12)) &&
      n.energy < prev.energy * 2
    ) {
      prev.end = n.end;
      prev.pitch = (prev.pitch * prev.frames + n.pitch * n.frames) / (prev.frames + n.frames);
      prev.attack = Math.max(prev.attack, n.attack);
      prev.frames += n.frames;
      prev.midi = Math.round(prev.pitch);
    } else stable.push(n);
  }
  if (stable.reduce((s, n) => s + n.end - n.start, 0) < 0.45)
    throw Error(
      'No clear melody yet. Sing a few steady notes close to the microphone without backing music.',
    );
  return stable;
}

function estimateKey(notes) {
  // Krumhansl-Kessler pitch-class profiles. Weight sustained tones and phrase endings.
  const profiles = [
    [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
    [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
  ];
  const histogram = new Float64Array(12);
  for (const [i, n] of notes.entries()) {
    const end = !notes[i + 1] || notes[i + 1].start - n.end > 0.55;
    histogram[n.midi % 12] += Math.min(1, n.end - n.start) * (end ? 1.45 : 1);
  }
  let best = -Infinity,
    key = 0;
  for (let i = 0; i < 24; i++) {
    const row = profiles[i >= 12 ? 1 : 0];
    const avg = row.reduce((s, v) => s + v, 0) / 12;
    const norm = Math.sqrt(row.reduce((s, v) => s + (v - avg) ** 2, 0));
    const score = histogram.reduce((s, v, j) => s + v * (row[(j + 24 - i) % 12] - avg), 0) / norm;
    if (score > best) {
      key = i;
      best = score;
    }
  }
  return key;
}

function estimateTempo(notes) {
  // Fit local onset intervals instead of assuming a fixed phase across a whole song.
  let best = -Infinity,
    tempo = 90;
  for (let bpm = 55; bpm <= 170; bpm++) {
    let score = 0;
    for (let i = 1; i < notes.length; i++) {
      for (let j = Math.max(0, i - 4); j < i; j++) {
        const beats = ((notes[i].start - notes[j].start) * bpm) / 60;
        if (beats < 0.28 || beats > 6) continue;
        const d = Math.abs(beats - Math.round(beats));
        const fit = Math.max(Math.exp(-45 * d * d), 0.61 * Math.exp(-55 * (d - 0.5) ** 2));
        score += (fit * (Math.round(beats) === 1 ? 1.3 : 1)) / (i - j);
      }
    }
    score -= notes.length * 0.035 * ((bpm - 96) / 60) ** 2;
    if (score > best) {
      best = score;
      tempo = bpm;
    }
  }
  return notes.length < 3 ? 90 : tempo;
}
function rhythm(notes, bpm) {
  const beat = 60 / bpm,
    phrases = [];
  for (const n of notes) {
    if (!phrases.length || n.start - phrases.at(-1).at(-1).end > Math.max(0.7, beat * 1.25))
      phrases.push([]);
    phrases.at(-1).push(n);
  }
  const bars = [];
  for (const phrase of phrases) {
    const end = phrase.at(-1).end;
    let time = phrase[0].start,
      k = 0,
      pulse = beat;
    const ticks = [time];
    while (time + 0.4 * beat < end) {
      const target = time + pulse;
      while (k < phrase.length && phrase[k].start < target - 0.22 * beat) k++;
      let next = target;
      for (let j = k; j < phrase.length && phrase[j].start < target + 0.22 * beat; j++) {
        if (next === target || Math.abs(phrase[j].start - target) < Math.abs(next - target))
          next = phrase[j].start;
        if (next === target) break;
      }
      pulse = clamp(0.65 * pulse + 0.35 * (next - time), 0.87 * beat, 1.13 * beat);
      if (next >= end - 0.1 * beat) break;
      ticks.push(next);
      time = next;
    }
    ticks.push(end);
    for (let i = 0; i < ticks.length - 1; i += 2) {
      const times = ticks.slice(i, i + 3),
        start = times[0],
        stop = times.at(-1);
      bars.push({
        times,
        start,
        stop,
        notes: phrase.filter((n) => n.end > start && n.start < stop),
      });
    }
  }
  return bars;
}

// Original style examples in scale degrees (major and relative minor).
// Estimate a smoothed first-order Markov model from the cadences. Viterbi
// decoding balances the transition probabilities with sung note durations.
const cadences = {
  gospel: ['141451', '16251', '134251', '414151', '641256', '63256'],
  praise: ['145451', '154151', '145141', '16451', '6456', '61456'],
  acoustic: ['1564', '16451', '1451', '6251', '64156', '63456'],
  reggae: ['1454', '1545', '1625', '1415', '6456', '6265'],
};
function harmonize(bars, key, style) {
  const tonic = key % 12,
    base = (tonic + (key >= 12 ? 3 : 0)) % 12;
  const chords = scale.slice(0, 6).map((s, i) => {
    const root = (base + s) % 12,
      minor = [1, 2, 5].includes(i);
    return {
      root,
      minor,
      name: noteNames[root] + (minor ? 'm' : ''),
      intervals: [0, minor ? 3 : 4, 7],
    };
  });
  const counts = chords.map(() => chords.map(() => 0.45));
  for (const line of cadences[style]) {
    for (let i = 1; i < line.length; i++) counts[line[i - 1] - 1][line[i] - 1]++;
  }
  const transitions = counts.map((row, i) => {
    row[i] += 2;
    const total = row.reduce((s, v) => s + v);
    return row.map((v) => Math.log(v / total));
  });
  let scores = chords.map((c) => (c.root === tonic ? 1.3 : 0));
  const paths = [];
  for (const bar of bars) {
    const links = [];
    scores = chords.map((c, j) => {
      const candidates = scores.map((s, i) => s + transitions[i][j]);
      const max = Math.max(...candidates);
      links.push(candidates.indexOf(max));
      let emission = 0;
      for (const n of bar.notes) {
        const duration = Math.min(bar.stop, n.end) - Math.max(n.start, bar.start);
        const degree = (n.midi - c.root) % 12;
        const fit =
          degree === 0
            ? 1.25
            : c.intervals.includes(degree)
              ? 1
              : [2, 9, 10].includes(degree)
                ? 0.05
                : -0.85;
        emission += duration * fit * (Math.abs(n.start - bar.start) < 0.09 ? 1.4 : 1);
      }
      return (
        max + (4 * emission) / Math.max(0.5, bar.stop - bar.start) + (c.root === tonic ? 0.38 : 0)
      );
    });
    paths.push(links);
  }
  const final = scores.map((v, i) => v + (chords[i].root === tonic ? 1.7 : 0));
  let index = final.indexOf(Math.max(...final));
  for (let i = bars.length - 1; i >= 0; i--) {
    bars[i].chord = chords[index];
    index = paths[i][index];
  }
}
// Render each timbre once per pitch, then sequence it against the vocal clock.
function orchestrate(x, rate, bars, notes, settings) {
  const output = new Float32Array(x.length),
    cache = new Map();
  const parts = new Set(settings.parts);
  let seed = 2759;
  function sample(part, midi) {
    const key = part + midi;
    if (cache.has(key)) return cache.get(key);
    const duration = {
      hat: 0.12,
      kick: 0.36,
      snare: 0.24,
      bass: 1.8,
      guitar: 1.6,
      keys: 2.7,
      strings: 2.7,
    }[part];
    const data = new Float32Array(Math.ceil(duration * rate));
    const hz = 440 * 2 ** ((midi - 69) / 12);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        p = TAU * hz * t;
      const noise = (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
      let a = 0;
      switch (part) {
        case 'keys':
          a =
            (Math.sin(p + 0.85 * Math.sin(2 * p) * Math.exp(-7 * t)) +
              0.34 * Math.sin(2.003 * p) +
              0.12 * Math.sin(3.008 * p)) *
            Math.exp(-1.65 * t);
          break;
        case 'strings':
          a =
            (0.45 * Math.sin(p) +
              0.33 * Math.sin(1.004 * p) +
              0.25 * Math.sin(0.996 * p) +
              0.16 * Math.sin(2.001 * p) +
              0.09 * Math.sin(3 * p)) *
            Math.min(1, t * 5);
          break;
        case 'guitar':
          a =
            (Math.sin(p) +
              0.55 * Math.sin(p * 2.002) +
              0.28 * Math.sin(p * 3) * Math.exp(-5 * t) +
              0.18 * Math.sin(p * 5.005)) *
            Math.exp(-3 * t);
          break;
        case 'bass':
          a = (Math.sin(p) + 0.31 * Math.sin(2 * p) + 0.13 * Math.sin(3 * p)) * Math.exp(-1.55 * t);
          break;
        case 'kick':
          a = Math.sin(TAU * (49 * t + 1.6 * (1 - Math.exp(-58 * t)))) * Math.exp(-10 * t);
          break;
        case 'hat':
          a = (noise - last) * Math.exp(-39 * t);
          break;
        case 'snare':
          a = (noise + 0.33 * Math.sin(TAU * 185 * t)) * Math.exp(-17 * t);
          break;
      }
      last = noise;
      data[i] = a * Math.min(1, t * 220);
    }
    cache.set(key, data);
    return data;
  }
  function play(part, midi, start, length, gain) {
    const data = sample(part, midi),
      at = Math.round(start * rate);
    const count = Math.min(data.length, Math.round(length * rate), output.length - at);
    const release = Math.min(count / 3, rate * (part === 'strings' ? 0.24 : 0.065));
    for (let i = 0; i < count; i++)
      output[at + i] += gain * data[i] * Math.min(1, (count - i) / release);
  }
  const { style } = settings,
    upbeat = style === 'praise',
    reggae = style === 'reggae',
    soft = style === 'acoustic';
  for (const { start, stop, times, chord } of bars) {
    const root = chord.root,
      bass = root < 5 ? 36 + root : 24 + root;
    const tones = chord.intervals.map((n) => 48 + ((root + n + 7) % 12) + 5).sort((a, b) => a - b);
    if (parts.has('strings'))
      for (const n of tones) play('strings', n + 12, start, stop - start + 0.19, 0.064);
    for (let j = 0; j < times.length - 1; j++) {
      const at = times[j],
        beat = times[j + 1] - at;
      if (parts.has('keys')) {
        if (reggae || upbeat || !j) {
          const off = reggae ? 0.5 : upbeat && j ? 0.5 : 0;
          tones.forEach((n, k) =>
            play(
              'keys',
              n,
              at + off * beat + 0.011 * k,
              reggae ? beat * 0.31 : upbeat ? beat * 0.75 : stop - at + 0.16,
              0.145,
            ),
          );
        } else play('keys', tones[0] + 12, at + 0.48 * beat, beat * 0.65, 0.085);
      }
      if (parts.has('guitar')) {
        const pattern = upbeat ? [2, 0, 1, 2] : reggae ? [0, 2] : [0, 1, 2, 1];
        pattern.forEach((k, m) =>
          play(
            'guitar',
            tones[k] + (upbeat ? 12 : 0),
            at + (beat * m) / pattern.length,
            beat * 0.85,
            m ? 0.079 : 0.109,
          ),
        );
      }
      if (parts.has('bass')) {
        play('bass', bass + (j && upbeat ? 7 : 0), at, beat * 0.88, j ? 0.19 : 0.28);
        if (reggae || upbeat) play('bass', bass + 12, at + beat * 0.72, beat * 0.24, 0.14);
      }
      if (parts.has('drums')) {
        if (!j || upbeat) play('kick', 0, at, 0.32, soft ? 0.17 : 0.38);
        if (j) play('snare', 0, at, 0.24, soft ? 0.08 : 0.16);
        play('hat', 0, at, 0.095, 0.04);
        play('hat', 0, at + beat * (style === 'gospel' ? 0.61 : 0.5), 0.12, upbeat ? 0.091 : 0.056);
      }
    }
  }
  if (parts.has('lead'))
    for (const n of notes)
      play('keys', clamp(n.midi, 36, 84), n.start, n.end - n.start + 0.09, 0.145);
  let peak = 0;
  const delay = Math.round(0.087 * rate);
  for (let i = 0; i < output.length; i++) {
    if (i >= delay) output[i] += output[i - delay] * 0.095;
    peak = Math.max(peak, Math.abs(output[i]));
  }
  const gain = Math.min(0.85 / (peak + 1e-6), 0.13 / (level(output, rate) + 1e-6));
  for (let i = 0; i < output.length; i++)
    output[i] *= gain * Math.min(1, (output.length - i) / (rate * 0.06));
  return output;
}
// LAE-MUSIC • interpret note attacks in seconds without moving the take.
// A beat is a dotted quarter for compound time and a quarter otherwise.
function pulseMap(input, manual = {}) {
  const meters = {
    '4/4': [4, 2],
    '3/4': [3, 2],
    '2/4': [2, 2],
    '6/8': [2, 3],
    '9/8': [3, 3],
    '12/8': [4, 3],
  };
  const notes = input.filter((n) => Number.isFinite(n.start) && n.end > n.start);
  if (!notes.length) throw Error('Sing a few clear notes before analysing the rhythm.');
  const rms = (n) => Math.max(0.00001, n.attack || n.energy || 0.1);
  const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const normal = median(notes.map(rms));
  const attacks = [];
  for (const [i, n] of notes.entries()) {
    const prior = notes[i - 1];
    if (prior && n.start - prior.start < 0.075) continue;
    const weight =
      Math.min(2.8, Math.sqrt(rms(n) / normal)) * (prior && n.start - prior.end > 0.42 ? 1.18 : 1);
    attacks.push({ t: n.start, w: weight });
  }
  if (manual.meter && !Object.hasOwn(meters, manual.meter))
    throw Error('Choose a listed time signature.');
  if (manual.bpm != null && !(Number.isFinite(manual.bpm) && manual.bpm >= 40 && manual.bpm <= 200))
    throw Error('Choose a tempo between 40 and 200 BPM.');
  // Score neighbouring intervals. A candidate should explain both short
  // subdivisions and recurring accents, including a syncopated pickup.
  const pairs = [];
  for (let i = 0; i < attacks.length; i++) {
    for (let j = i + 1; j < Math.min(attacks.length, i + 8); j++) {
      const gap = attacks[j].t - attacks[i].t;
      if (gap > 3) break;
      pairs.push({ gap, w: (attacks[i].w * attacks[j].w) / Math.sqrt(j - i) });
    }
  }
  // A run of even eighths or triplets should not be treated as individual beats
  // if recurring accents establish a slower pulse.
  const anchors = attacks.filter(
    (a, i) => a.w > 1.095 * Math.max(attacks[i - 1]?.w || 0, attacks[i + 1]?.w || 0),
  );
  const strongGaps = anchors
    .slice(1, 151)
    .map((a, i) => a.t - anchors[i].t)
    .filter((t) => t >= 0.29 && t < 1.55);
  const sample = pairs.filter((p, i) => !(i % Math.max(1, Math.ceil(pairs.length / 1600))));
  const peak = (d) => Math.exp(-0.5 * d * d);
  function score(bpm, div) {
    let total = 0,
      weight = 0;
    for (const pair of sample) {
      const d = (pair.gap * bpm) / 60;
      const sub = Math.round(d * div);
      const beat = Math.round(d);
      const sigma = Math.min(0.115, 0.045 + 0.014 * d);
      const fit = sub ? peak((d - sub / div) / sigma) : 0;
      const pulse = beat ? peak((d - beat) / sigma) : 0;
      const one = peak((d - 1) / sigma);
      total += pair.w * (0.54 * fit + 0.24 * pulse + 0.22 * one);
      weight += pair.w;
    }
    const accentFit =
      strongGaps.reduce((sum, gap) => sum + peak(((gap * bpm) / 60 - 1) / 0.075), 0) /
      Math.max(5, strongGaps.length);
    return (
      0.33 * accentFit +
      total / (weight || 1) -
      0.015 * Math.abs(Math.log2(bpm / 104)) -
      (div === 3 ? 0.006 : 0)
    );
  }
  const candidates = [];
  const fixedDiv = meters[manual.meter]?.[1];
  const tempi = manual.bpm != null ? [manual.bpm] : Array.from({ length: 161 }, (_, i) => i + 40);
  for (const bpm of tempi)
    for (const div of fixedDiv ? [fixedDiv] : [2, 3])
      candidates.push({ bpm, div, score: score(bpm, div) });
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  const alternate = candidates.find((c) => Math.abs(c.bpm - best.bpm) > 5);
  const beat = 60 / best.bpm;
  // Infer the pulse phase from attack salience, not necessarily the first note.
  const early = strongGaps.slice(0, 5).filter((d) => Math.abs(d - beat) < 0.16 * beat);
  const startPeriod = manual.bpm == null && early.length >= 3 ? median(early) : beat;
  const head = attacks.filter((a) => a.t - attacks[0].t < startPeriod * 5);
  function phaseFit(t) {
    let s = 0;
    for (const a of head) {
      const pos = (a.t - t) / startPeriod;
      s += a.w * a.w * peak((pos - Math.round(pos)) / 0.105);
    }
    return s;
  }
  let phase = attacks[0].t;
  for (let i = 1; i < best.div; i++) {
    const test = attacks[0].t + (i * startPeriod) / best.div;
    if (phaseFit(test) > phaseFit(phase) * 1.06) phase = test;
  }
  if (manual.downbeat != null) {
    if (
      !Number.isFinite(manual.downbeat) ||
      manual.downbeat < 0 ||
      manual.downbeat >= notes.at(-1).end
    )
      throw Error('Place the first strong beat inside the vocal recording.');
    phase = manual.downbeat;
  }
  const ticks = [],
    accents = [];
  let period = startPeriod,
    at = phase,
    cursor = 0;
  const end = notes.at(-1).end;
  while (at < end - 0.025) {
    const window = period * (best.div === 3 ? 0.142 : 0.19);
    while (cursor < attacks.length && attacks[cursor].t < at - window) cursor++;
    let match = null;
    for (let i = cursor; i < attacks.length && attacks[i].t <= at + window; i++) {
      if (!match || Math.abs(at - attacks[i].t) < Math.abs(at - match.t)) match = attacks[i];
    }
    if (ticks.length && match && manual.bpm == null) {
      const error = match.t - at;
      at += error * 0.82;
      period = Math.max(beat * 0.78, Math.min(beat * 1.23, period + 0.24 * error));
    }
    ticks.push(at);
    accents.push(match ? match.w : 0);
    at += period;
  }
  // Meter is ambiguous when there are no regularly stronger downbeats.
  const rankings = [];
  for (const span of [2, 3, 4]) {
    if (accents.length < span * 3) continue;
    const means = Array.from({ length: span }, (_, i) => {
      const slot = accents.filter((_, j) => j % span === i);
      const present = slot.filter((v) => v > 0);
      const ordered = (present.length > slot.length * 0.6 ? present : slot).sort((a, b) => a - b);
      const center =
        (ordered[Math.floor((ordered.length - 1) / 2)] + ordered[Math.floor(ordered.length / 2)]) /
        2;
      return center * 0.85 + (0.15 * slot.reduce((s, v) => s + v, 0)) / slot.length;
    });
    const sorted = [...means].sort((a, b) => b - a);
    rankings.push({
      span,
      contrast: (sorted[0] - sorted[1]) / (sorted[0] || 1),
      offset: means.indexOf(sorted[0]),
    });
  }
  rankings.sort((a, b) => b.contrast - a.contrast);
  const strong =
    rankings[0]?.contrast > 0.125 && rankings[0].contrast - (rankings[1]?.contrast || 0) > 0.055;
  const span = strong ? rankings[0].span : 4;
  const meter =
    manual.meter ||
    Object.keys(meters).find((k) => meters[k][0] === span && meters[k][1] === best.div);
  const [beats, division] = meters[meter];
  const offset = manual.downbeat == null && strong && span === beats ? rankings[0].offset : 0;
  const uncertain =
    (!manual.meter && !strong) ||
    (manual.bpm == null &&
      (attacks.length < 5 ||
        best.score < 0.44 ||
        (!!alternate && best.score - alternate.score < 0.033)));
  return {
    bpm: best.bpm,
    meter,
    beats,
    division,
    offset,
    ticks,
    uncertain,
    alternative: alternate?.bpm,
    fit: best.score,
  };
}

// Each profile references existing Gospel Music DNA IDs. Future language
// controls can target the same typed choices, without evaluating user input.
const gospelStyles = {
  pentecostal: {
    label: 'Nigerian Pentecostal Praise',
    ids: ['G4-01', 'G4-02'],
    harmony: 'praise',
    parts: ['keys', 'organ', 'bass', 'drums', 'talking', 'shekere', 'brass', 'electric'],
  },
  highlife: {
    label: 'Nigerian Gospel Highlife',
    ids: ['G6-01', 'G6-04'],
    harmony: 'praise',
    parts: ['acoustic', 'electric', 'bass', 'drums', 'ogene', 'ekwe', 'udu', 'shekere', 'organ'],
  },
  worship: {
    label: 'Deep Worship',
    ids: ['G1-03', 'G1-04', 'G1-05'],
    harmony: 'gospel',
    parts: ['keys', 'strings', 'pad', 'bass', 'acoustic', 'drums'],
  },
};

function planSections(notes, grid, duration, edits = []) {
  const { ticks, beats, bpm, offset } = grid;
  const beat = 60 / bpm;
  const roles = ['intro', 'verse', 'chorus', 'break', 'build', 'climax', 'ending'];
  const boundaries = [...edits].sort((a, b) => a.time - b.time);
  for (const [i, e] of boundaries.entries())
    if (
      !roles.includes(e.role) ||
      !Number.isFinite(e.time) ||
      e.time < 0 ||
      e.time >= duration ||
      (i && e.time - boundaries[i - 1].time < 0.08)
    )
      throw Error('Use different times within your recording for each section.');
  const points = [
    0,
    ...ticks.filter((t, i) => i % beats === offset && t > 0.08 && t < duration - 0.08),
  ];
  // Continue the clock through the recorded tail, never add time to the voice.
  const lastStep = ticks.length > 1 ? ticks.at(-1) - ticks.at(-2) : beat;
  let tail = ticks.at(-1) ?? 0;
  for (let i = ticks.length; tail + lastStep < duration - 0.08; i++) {
    tail += lastStep;
    if (i % beats === offset) points.push(tail);
  }
  for (const edit of boundaries) {
    const near = points.findIndex((p) => Math.abs(p - edit.time) < 0.08);
    if (near > 0) points[near] = edit.time;
    else if (near < 0) points.push(edit.time);
  }
  points.push(duration);
  points.sort((a, b) => a - b);
  const first = notes[0].start,
    last = notes.at(-1).end;
  let maximum = 0;
  const sections = points.slice(0, -1).map((start, i) => {
    const stop = points[i + 1];
    const sung = notes.filter((n) => n.end > start && n.start < stop);
    const length = (n) => Math.max(0, Math.min(stop, n.end) - Math.max(start, n.start));
    const energy = Math.sqrt(
      sung.reduce((sum, n) => sum + length(n) * (n.energy || 0.1) ** 2, 0) / (stop - start),
    );
    maximum = Math.max(maximum, energy);
    const motif = sung
      .filter((n) => n.start >= start)
      .slice(0, 7)
      .map((n) => n.midi);
    return { start, stop, energy, motif, notes: sung };
  });
  function echoes(a, b) {
    if (a.length < 4 || b.length < 4) return false;
    const size = Math.min(a.length, b.length);
    let matched = 0;
    for (let j = 1; j < size; j++) if (Math.abs(a[j] - a[0] - (b[j] - b[0])) < 1) matched++;
    return matched / (size - 1) > 0.75;
  }
  for (const [i, s] of sections.entries()) {
    const next = sections[i + 1];
    s.level = s.energy / (maximum || 1);
    const manual = boundaries.filter((e) => e.time <= s.start + 0.001).at(-1);
    if (manual) s.role = manual.role;
    else if (s.stop <= first + 0.04) s.role = 'intro';
    else if (!next || s.start >= last) s.role = 'ending';
    else if (!s.notes.length) s.role = 'break';
    else if (i >= sections.length * 0.58 && s.level >= 0.87) s.role = 'climax';
    else if (
      i > 1 &&
      s.level > 0.4 &&
      sections.slice(0, i - 1).some((b) => echoes(b.motif, s.motif))
    )
      s.role = 'chorus';
    else if (next.energy > s.energy * 1.45) s.role = 'build';
    else s.role = 'verse';
    s.manual = !!manual;
  }
  return sections;
}

// Schedule pitched and unpitched events on the measured clock. Times remain
// absolute seconds in the raw voice buffer. The sampler is a separate concern.
function gospelScore(notes, grid, chords, sections, settings) {
  const profile = gospelStyles[settings.style];
  if (!profile) throw Error('Choose a Gospel arrangement.');
  const voices = new Set(settings.parts || profile.parts);
  if (voices.has('drums')) for (const p of ['kick', 'hat', 'snare', 'tom']) voices.add(p);
  const high = settings.style === 'highlife',
    quiet = settings.style === 'worship';
  const events = [],
    limit = sections.at(-1).stop;
  const { ticks, beats, division, offset } = grid;
  const beat = 60 / grid.bpm;
  const clock = ticks.slice();
  const stride = ticks.length > 1 ? ticks.at(-1) - ticks.at(-2) : beat;
  if (!clock.length) clock.push(0);
  while (clock.at(-1) < limit) clock.push(clock.at(-1) + stride);
  let leadIn = 0;
  while (clock[0] > beat * 0.95) {
    clock.unshift(Math.max(0, clock[0] - beat));
    leadIn++;
  }
  if (clock[0] > 0.06) {
    clock.unshift(0);
    leadIn++;
  }
  const tones = (c) => c.intervals.map((k) => 53 + ((c.root + k + 7) % 12)).sort((a, b) => a - b);
  const chordAt = (t) => (chords.find((b) => b.stop > t) || chords.at(-1)).chord;
  const sound = (part, pitch, time, length, gain) => {
    if (!voices.has(part) || time >= limit || time < 0 || length <= 0) return;
    events.push({ part, pitch, time, length: Math.min(length, limit - time), gain });
  };
  for (let i = 0; i < clock.length - 1; i++) {
    const t = clock[i],
      d = clock[i + 1] - t;
    const pos = (((i - leadIn - offset) % beats) + beats) % beats;
    const idx = sections.findIndex((s) => s.start <= t && s.stop > t);
    if (idx < 0) continue;
    const section = sections[idx],
      role = section.role;
    const chord = chordAt(t),
      notes3 = tones(chord);
    const following = chordAt(t + d + 0.001);
    const root = 29 + ((chord.root + 7) % 12);
    const next = 29 + ((following.root + 7) % 12);
    const accent = role === 'climax' || role === 'chorus';
    const room = !notes.some((n) => n.start < t + d * 0.85 && n.end > t + 0.1 * d);
    const fill = t + d >= section.stop - 0.03 && sections[idx + 1]?.role !== role;
    const last = t + d >= limit - 0.04;
    const intensity =
      role === 'intro' ? 0.52 : role === 'ending' ? 0.72 : accent ? 1 : 0.59 + 0.24 * section.level;
    const divisionCount = division === 3 ? 3 : 4;
    const off = division === 3 ? 2 / 3 : 0.5;
    const play = (p, n, f, l, g) => sound(p, n, t + f * d, d * l, g * intensity);
    function triad(p, f, l, g, up = 0) {
      notes3.forEach((m, j) => play(p, m + up, f + j * 0.014, l, g * (j === 1 ? 0.84 : 1)));
    }
    if (pos === 0 || t === 0 || last || chordAt(t - 0.025).name !== chord.name) {
      triad('pad', 0, beats + 0.4, 0.082);
      triad('strings', 0, beats + 0.15, 0.068, 12);
      triad('organ', 0, high ? 0.92 : 1.6, 0.066);
      triad('keys', 0, quiet ? 2.4 : 0.85, 0.19);
    }
    if (last) {
      play('bass', root, 0, 1, 0.32);
      continue;
    }
    if (pos === 0 || !quiet || accent)
      play('bass', root + (pos % 2 && high ? 7 : 0), 0, quiet ? 1.9 : 0.68, 0.33);
    if (next !== root && (fill || !quiet)) {
      const approach = next + (next > root ? -1 : 1);
      play('bass', approach, division === 3 ? 2 / 3 : 0.75, 0.22, 0.19);
    } else if (!quiet && pos % 2) play('bass', root + 12, off, 0.25, 0.14);
    if (voices.has('electric') && quiet && pos % 2)
      play('electric', notes3[i % 3] + 12, off, 1, 0.083);
    if (!quiet && !high && voices.has('acoustic')) play('acoustic', notes3[i % 3], off, 0.62, 0.1);
    if (!high && pos === 0) play('udu', 0, 0, 0.52, 0.11);
    if (!high && pos % 2) play('ekwe', 0, off, 0.26, 0.092);
    if (!high && pos === 0) play('ogene', 0, 0, 0.51, 0.074);
    if ((quiet || high) && pos === beats - 1) play('talking', 0, off, 0.58, 0.122);
    if ((quiet || high) && pos === 0) triad('brass', 0, 0.53, 0.072);
    if (quiet && pos % 2) play('shekere', 0, off, 0.33, 0.048);
    if (quiet) {
      play('keys', notes3[(i + idx) % 3] + 12, off, 1.15, 0.095);
      if (pos % 2 || room) play('acoustic', notes3[(i + 2) % 3], 0.02, 0.9, 0.12);
    } else if (high) {
      const cycle = idx % 3;
      // Interlocking palm-muted rhythm and treble responses.
      play('acoustic', notes3[0], 0, 0.36, 0.15);
      play('acoustic', notes3[1], off, 0.25, 0.115);
      play('acoustic', notes3[2], off + 0.026, 0.22, 0.1);
      play('electric', notes3[(i + cycle) % 3] + 12, 1 / divisionCount, 0.4, 0.14);
      if (room || pos % 2 === 0)
        play('electric', notes3[(i + cycle + 1) % 3] + 12, division === 3 ? off : 0.75, 0.3, 0.11);
      if (pos % 2 === 0) play('udu', 0, 0, 0.65, 0.21);
      if (pos % 2 === 1) play('ekwe', 0, off, 0.32, 0.135);
      if (pos === 0 || pos % 2) play('ogene', 0, pos === 0 ? 0 : off, 0.52, 0.087);
    } else {
      if (pos % 2) triad('organ', off, 0.4, 0.106);
      if (pos % 2 === 0) triad('electric', off, 0.34, 0.064);
      if (room || (accent && pos === 0)) triad('brass', 0.015, 0.58, 0.095);
      if (fill || room) play('talking', 0, off, 0.65, 0.16);
    }
    if (room || role === 'break') {
      // Short answer to the last sung note. Choose a chord tone close to it.
      const lastNote = notes.findLast((n) => n.end <= t)?.midi ?? 60;
      const hit = notes3.reduce((a, b) =>
        Math.abs(b - lastNote) < Math.abs(a - lastNote) ? b : a,
      );
      play(high ? 'electric' : 'keys', hit + 12, 0, 0.7, 0.14);
      play(high ? 'electric' : 'keys', notes3[(i + idx + 2) % 3] + 12, off, 0.4, 0.13);
    }
    if (quiet && !accent && role !== 'build') {
      if (!pos) play('kick', 0, 0, 0.72, 0.118);
      continue;
    }
    if (pos === 0 || (!quiet && !high) || (accent && pos % 2 === 0))
      play('kick', 0, 0, 0.88, quiet ? 0.14 : 0.35);
    if (pos % 2) play('snare', 0, 0, 0.53, quiet ? 0.119 : 0.195);
    for (let j = 0; j < (division === 3 ? 3 : 2); j++) {
      play('hat', 0, j / (division === 3 ? 3 : 2), 0.17, j ? 0.048 : 0.072);
      play('shekere', 0, j / (division === 3 ? 3 : 2) + 0.022, 0.33, j ? 0.069 : 0.04);
    }
    if (fill || (role === 'build' && pos === beats - 1)) {
      for (let k = 1; k < divisionCount; k++)
        play(k === 1 ? 'snare' : 'tom', 0, k / divisionCount, 0.45, 0.095 + k * 0.034);
    }
  }
  if (voices.has('lead'))
    for (const n of notes) sound('lead', n.midi, n.start, n.end - n.start, 0.14);
  return events.sort((a, b) => a.time - b.time);
}

// Decode only the sampled voices actually used. Per-take worker lifetime
// bounds the cache. No network access is needed by the offline build.
function sampleLibrary() {
  if (typeof module === 'object') return require('./natural-recording-demo.js');
  if (!self.laeSamples) importScripts('/web/natural-recording-demo.js');
  return self.laeSamples;
}
function renderGospel(events, length, rate) {
  if (!events.length)
    throw Error('Choose instruments active in this section, such as piano or bass.');
  const bank = sampleLibrary(),
    cache = new Map(),
    counter = new Map(),
    out = new Float32Array(length);
  const curve = Float32Array.from(
    { length: 256 },
    (_, i) => (Math.sign(i - 128) * (256 ** (Math.abs(i - 128) / 127) - 1)) / 255,
  );
  const decode = (pair) => {
    if (!cache.has(pair)) {
      const bytes = atob(pair[1]),
        samples = new Float32Array(bytes.length);
      let p = 0;
      for (let i = 0; i < bytes.length; i++) {
        samples[i] = curve[bytes.charCodeAt(i)];
        if (i < 7200) p += samples[i] ** 2;
      }
      cache.set(pair, {
        samples,
        gain: clamp(0.138 / Math.sqrt(p / Math.min(7200, bytes.length) + 1e-7), 0.52, 2.5),
      });
    }
    return cache.get(pair);
  };
  for (const event of events) {
    const { part, pitch, time, gain } = event;
    const name = part === 'lead' ? 'keys' : part === 'pad' ? 'organ' : part;
    const group = bank[name];
    if (!group) throw Error('An instrument is missing. Reload the Studio and try again.');
    const count = counter.get(name) || 0;
    counter.set(name, count + 1);
    const pair = pitch
      ? group.reduce((a, b) => (Math.abs(a[0] - pitch) < Math.abs(b[0] - pitch) ? a : b))
      : group[count % group.length];
    const { samples, gain: volume } = decode(pair);
    const speed =
      (24000 / rate) *
      (pitch
        ? 2 ** ((pitch - pair[0]) / 12)
        : { talking: 1.18, udu: 0.68, kick: 1.4, ekwe: 1.09 }[part] || 1);
    const pad = part === 'pad',
      legato = pad || part === 'strings' || part === 'organ';
    const delay = part === 'lead' ? 0 : 0.0025 + 0.0024 * Math.sin(count * 1.49 + name.length);
    const at = Math.round((time + delay) * rate);
    const release = legato ? 0.21 : pitch ? 0.076 : 0.04;
    const n = Math.min(
      length - at,
      Math.ceil((event.length + release) * rate),
      Math.floor((samples.length - 1) / speed),
    );
    if (n <= 0) continue;
    const amplitude =
      gain *
      volume *
      (0.955 + 0.045 * Math.cos(count * 2.3)) *
      (name === 'bass' ? 1.16 : name === 'kick' ? 1.32 : 1);
    const attack = rate * (pad ? 0.23 : legato ? 0.041 : 0.001);
    const tail = Math.min(n * 0.38, release * rate);
    // A curved playback rate models changing drum tension. The udu colour
    // adds a short resonant air cavity to a recorded hand strike.
    let src = 0,
      filtered = 0;
    const bend = part === 'talking',
      pot = part === 'udu';
    for (let i = 0; i < n && src < samples.length - 1; i++) {
      const pos = Math.floor(src);
      let a = samples[pos] + (src - pos) * (samples[pos + 1] - samples[pos]);
      if (pad) {
        filtered += (a - filtered) * 0.09;
        a = filtered;
      }
      if (pot)
        a = 0.52 * a + 0.4 * Math.sin((TAU * 112 * i) / rate) * Math.exp(-i / (rate * 0.083));
      const envelope = Math.min(1, i / attack, (n - i) / tail);
      out[at + i] += a * amplitude * envelope;
      src += speed * (bend ? 1 + (count % 2 ? -0.23 : 0.31) * Math.sin((Math.PI * i) / n) : 1);
    }
  }
  // Subtle early reflections, then a short release and peak-safe gain.
  const a = Math.round(0.029 * rate),
    b = Math.round(0.061 * rate);
  let peak = 0;
  for (let i = 0; i < length; i++) {
    if (i >= b) out[i] += 0.085 * out[i - a] + 0.065 * out[i - b];
    out[i] *= Math.min(1, (length - i) / (0.09 * rate));
    peak = Math.max(peak, Math.abs(out[i]));
  }
  if (peak < 1e-6) throw Error('Choose another instrument for this phrase.');
  const scale = Math.min(0.87 / peak, 0.119 / level(out, rate));
  for (let i = 0; i < length; i++) out[i] *= scale;
  return out;
}
function gospelArrangement(notes, length, rate, key, settings) {
  const grid = pulseMap(notes, settings);
  const sections = planSections(notes, grid, length / rate, settings.edits);
  const bars = [];
  for (const section of sections) {
    const { start, stop } = section;
    const middle = grid.ticks.find(
      (t, i) =>
        t > start + 0.08 && t < stop - 0.08 && grid.beats === 4 && (i - grid.offset + 4) % 4 === 2,
    );
    const times = middle ? [start, middle, stop] : [start, stop];
    for (let i = 1; i < times.length; i++) {
      const left = times[i - 1],
        right = times[i];
      bars.push({
        start: left,
        stop: right,
        notes: section.notes.filter((n) => n.start < right && n.end > left),
      });
    }
  }
  harmonize(bars, key, gospelStyles[settings.style].harmony);
  for (const [i, name] of Object.entries(settings.overrides || {})) {
    if (!bars[i] || !name) continue;
    const minor = name.endsWith('m'),
      root = noteNames.indexOf(minor ? name.slice(0, -1) : name);
    if (root < 0) throw Error('Select a major or minor chord.');
    bars[i].chord = { name, minor, root, intervals: [0, minor ? 3 : 4, 7] };
  }
  const info = {
    key: noteNames[key % 12] + (key >= 12 ? ' minor' : ' major'),
    bpm: grid.bpm,
    meter: grid.meter,
    firstBeat: grid.ticks[grid.offset] ?? grid.ticks[0] ?? 0,
    count: notes.length,
    uncertain: grid.uncertain || notes.length < 4,
    sections: sections
      .filter((s, i) => !i || s.role !== sections[i - 1].role)
      .map((s) => ({ start: s.start, role: s.role })),
    chords: bars.map((b) => ({ start: b.start, name: b.chord.name })),
  };
  if (settings.analyseOnly) return { info };
  const events = gospelScore(notes, grid, bars, sections, settings);
  return { music: renderGospel(events, length, rate), info };
}

function arrange(x, rate, settings) {
  if (!settings.parts?.length) throw Error('Choose at least one instrument.');
  const notes = transcribe(x, rate);
  const key = settings.key ?? estimateKey(notes);
  if (!Number.isInteger(key) || key < 0 || key > 23) throw Error('Choose a valid key.');
  if (Object.hasOwn(gospelStyles, settings.style))
    return gospelArrangement(notes, x.length, rate, key, settings);
  const bpm = settings.bpm ?? estimateTempo(notes);
  if (
    !Number.isInteger(key) ||
    key < 0 ||
    key > 23 ||
    !Number.isFinite(bpm) ||
    bpm < 50 ||
    bpm > 180
  )
    throw Error('Choose a key and a tempo from 50 to 180 BPM.');
  const bars = rhythm(notes, bpm);
  harmonize(bars, key, settings.style);
  return {
    music: orchestrate(x, rate, bars, notes, settings),
    info: {
      key: noteNames[key % 12] + (key >= 12 ? ' minor' : ' major'),
      bpm,
      count: notes.length,
      uncertain: notes.length < 4,
      chords: bars.map((b) => ({ name: b.chord.name, start: b.start })),
    },
  };
}
// Use one output buffer and yield to touch and paint events between slices.
// No network or worker startup is required once the Studio has loaded.
async function enhanceTake(ctx, voice, options, report, active) {
  const output = ctx.createBuffer(1, voice.length, voice.sampleRate);
  const samples = output.getChannelData(0);
  voice.copyFromChannel(samples, 0);
  let last = performance.now();
  for (const step of enhanceSteps(samples, voice.sampleRate, options, report)) {
    if (performance.now() - last >= 10) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (active && !active()) throw Error('Playback stopped.');
      last = performance.now();
    }
  }
  return output;
}
if (typeof window === 'object') window.NaturalVocalProcessor = { enhanceTake };
else if (typeof module === 'object')
  module.exports = {
    enhanceTake,
    enhance,
    master,
    tune,
    reduceNoise,
    level,
    arrange,
    pulseMap,
    planSections,
    gospelScore,
    transcribe,
    gospelStyles,
  };
else
  self.onmessage = ({ data }) => {
    const { channels, x, rate, options } = data;
    if (options.arrange) {
      try {
        const result = arrange(x, rate, options.arrange);
        self.postMessage(result, result.music ? [result.music.buffer] : []);
      } catch (error) {
        self.postMessage({ error: error.message });
      }
      return;
    }
    if (channels && !self.NaturalRecordingAudio) importScripts('/web/natural-recording-audio.js');
    const result = channels ? master(channels, x, rate, options) : [enhance(x, rate, options)];
    self.postMessage(
      result,
      result.map((y) => y.buffer),
    );
  };
