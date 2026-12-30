// All times in the project are integer frames. Only the view uses seconds and ms.
globalThis.MultiAudio = (() => {
  const limit = (n, a, b) => Math.min(b, Math.max(a, n));
  const block = (r) => Math.round(r / 2);
  function range(t, r) {
    const start = Math.round(t.at + (t.ms * r) / 1000);
    return { start, first: start + t.left, end: start + t.frames - t.right };
  }
  const length = (tracks, r) => Math.max(0, ...tracks.map((t) => (t.frames ? range(t, r).end : 0)));
  const audible = (tracks) =>
    tracks.filter((t) => !t.mute && (!tracks.some((x) => x.solo) || t.solo));
  function gains(t, on) {
    const level = on ? t.vol / 100 : 0;
    return {
      L: level * Math.cos((Math.max(0, t.pan) * Math.PI) / 200),
      R: level * Math.cos((Math.min(0, t.pan) * Math.PI) / 200),
    };
  }
  function effect(t, r) {
    // Independent per-channel high-pass and shelves. Shared compressor detector.
    const coeff = (hz) => 1 - Math.exp((-2 * Math.PI * hz) / r),
      a = coeff(t.cut),
      b = coeff(240),
      c = coeff(3500);
    const low = 10 ** (t.low / 20) - 1,
      high = 10 ** (t.high / 20) - 1;

    if (!t.cut && !t.low && !t.high && !t.compress && !t.room) return null;
    const filter = () => {
      let hp = 0,
        bass = 0,
        body = 0;
      return (x) => {
        hp += a * (x - hp);
        x -= hp;
        bass += b * (x - bass);
        body += c * (x - body);
        return x + bass * low + (x - body) * high;
      };
    };
    const fl = filter(),
      fr = filter(),
      amt = t.compress / 100,
      atk = coeff(30),
      rel = coeff(1.4);
    let env = 0;
    const wet = t.room / 100;
    const delay = [0.0311, 0.0377, 0.0437, 0.0533].map(
      (sec) => new Float32Array(Math.round(r * sec)),
    );
    let n = 0;
    return (out, i, x, y, f, L, R) => {
      x = fl(x);
      y = fr(y);
      if (amt) {
        const peak = Math.max(Math.abs(x), Math.abs(y));
        env += (peak - env) * (peak > env ? atk : rel);
        const g = (1 + amt * 0.4) * Math.pow(Math.max(1, env / 0.19), -0.72 * amt);
        x *= g;
        y *= g;
      }
      if (wet) {
        let l = 0,
          h = 0;
        for (let k = 0; k < 4; k++) {
          const buf = delay[k],
            j = n % buf.length,
            v = buf[j];
          buf[j] = (k % 2 ? y : x) + v * 0.58;
          if (k < 2) l += v;
          else h += v;
        }
        n++;
        x += wet * l * 0.32;
        y += wet * h * 0.32;
      }
      out[0][i] += x * L * f;
      out[1][i] += y * R * f;
    };
  }
  async function* mix(db, tracks, r, from = 0, until = length(tracks, r), active = () => true) {
    const size = block(r);
    const stride = size;
    const sources = audible(tracks).map((t) => ({
      t,
      apply: effect(t, r),
      ...range(t, r),
    }));
    for (let pos = from; pos < until; pos += stride) {
      if (!active()) return;
      const len = Math.min(stride, until - pos),
        out = [new Float32Array(len), new Float32Array(len)];
      for (const s of sources) {
        const { t, start, first, end, apply } = s;
        const { L, R } = gains(t, true);
        if (!L && !R) continue;
        let at = Math.max(first, pos),
          stop = Math.min(end, pos + len);
        while (at < stop) {
          const index = Math.floor((at - start) / size);
          if (s.index !== index) {
            s.chunk = await db.get('pcm', [t.src, index]);
            s.index = index;
            if (!s.chunk)
              throw Error('A track is missing audio. Reopen a saved version or replace it.');
          }
          const [l, h = l] = s.chunk;
          let j = (at - start) % size;
          const count = Math.min(stop - at, l.length - j);
          if (count <= 0) throw Error('Incomplete audio block.');
          if (!apply && at >= first + r * 0.004 && at + count <= end - r * 0.004) {
            const d = at - pos;
            for (let i = 0; i < count; i++) {
              out[0][d + i] += l[j + i] * L;
              out[1][d + i] += h[j + i] * R;
            }
            at += count;
          } else
            for (let i = 0; i < count; i++, at++, j++) {
              const fade = Math.min(1, (at - first) / (r * 0.004), (end - 1 - at) / (r * 0.004));
              if (!apply) {
                out[0][at - pos] += l[j] * L * fade;
                out[1][at - pos] += h[j] * R * fade;
              } else apply(out, at - pos, l[j], h[j], fade, L, R);
            }
          if (!active()) return;
        }
      }
      yield out;
    }
  }
  // Link both channels. Use the same dynamics in preview and export.
  function bus(auto, r) {
    let env = 0;
    const slow = Math.exp(-1 / (0.18 * r)),
      fast = Math.exp(-1 / (0.004 * r));
    return (data, gain = 1) => {
      const [a, b] = data;
      for (let i = 0; i < a.length; i++) {
        let v = Math.max(Math.abs(a[i]), Math.abs(b[i])),
          g = gain;
        if (auto) {
          const k = v > env ? fast : slow;
          env = k * env + (1 - k) * v;
          g *= Math.max(1, env / 0.45) ** -0.36;
        }
        const peak = v * g;
        if (peak > 0.83) g *= (0.83 + 0.11 * Math.tanh((peak - 0.83) / 0.11)) / peak;
        a[i] *= g;
        b[i] *= g;
      }
      return data;
    };
  }
  function header(n, r, ch) {
    const a = new DataView(new ArrayBuffer(44));
    const str = (p, s) => [...s].forEach((x, i) => a.setUint8(p + i, x.charCodeAt(0)));
    const u = (p, x) => a.setUint32(p, x, true),
      b = (p, x) => a.setUint16(p, x, true);
    str(0, 'RIFF');
    u(4, 36 + n * ch * 3);
    str(8, 'WAVEfmt ');
    u(16, 16);
    b(20, 1);
    b(22, ch);
    u(24, r);
    u(28, r * ch * 3);
    b(32, ch * 3);
    b(34, 24);
    str(36, 'data');
    u(40, n * ch * 3);
    return a.buffer;
  }
  function encode(ch) {
    const buf = new Uint8Array(ch.length * ch[0].length * 3);
    let k = 0;
    for (let i = 0; i < ch[0].length; i++)
      for (let c = 0; c < ch.length; c++) {
        const x = ch[c][i];
        if (!Number.isFinite(x)) throw Error('Invalid audio level.');
        const y = limit(Math.round(x * 8388608), -8388608, 8388607);
        buf[k++] = y;
        buf[k++] = y >> 8;
        buf[k++] = y >> 16;
      }
    return buf;
  }
  async function render(db, tracks, r, master, progress, raw = false, active = () => true) {
    const t = tracks[0],
      n = raw ? t.frames : length(tracks, r);
    if (!n || (!raw && !audible(tracks).length)) throw Error('Enable at least one audible track.');
    let gain = 1;
    if (master && !raw) {
      let count = 0,
        sum = 0,
        pk = 0;
      for await (const [a, b] of mix(db, tracks, r, 0, n, active)) {
        let e = 0;
        for (let i = 0; i < a.length; i++) {
          e += a[i] ** 2 + b[i] ** 2;
          pk = Math.max(pk, Math.abs(a[i]), Math.abs(b[i]));
        }
        if (e > a.length * 0.000002) {
          sum += e;
          count += 2 * a.length;
        }
        progress(0.46 * Math.min(1, count / 2 / n));
      }
      if (pk < 0.000001) throw Error('The mix is silent. Check the track levels.');
      gain = Math.min(3, 0.145 / Math.sqrt(sum / Math.max(1, count)), 1.5 / pk);
    }
    const parts = [header(n, r, raw ? t.ch : 2)],
      process = bus(master, r);
    let written = 0;
    async function* original() {
      for (let i = 0; i < Math.ceil(n / block(r)); i++) yield await db.get('pcm', [t.src, i]);
    }
    for await (const chunk of raw ? original() : mix(db, tracks, r, 0, n, active)) {
      if (!active()) throw Error('Export stopped.');
      if (!raw) process(chunk, gain);
      parts.push(new Blob([encode(chunk)]));
      written += chunk[0].length;
      progress(master && !raw ? 0.46 + (0.54 * written) / n : written / n);
    }
    if (!active() || written !== n) throw Error('Export stopped.');
    return new Blob(parts, { type: 'audio/wav' });
  }
  return { length, block, range, mix, render, bus, audible, limit, gains };
})();
