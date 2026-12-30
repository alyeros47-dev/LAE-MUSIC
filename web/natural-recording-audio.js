(function (root) {
  'use strict';
  const MAX_SECONDS = 600,
    MELODY_SECONDS = 240;
  const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
  const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
  function offset(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < -1000 || n > 1000)
      throw Error('Timing adjustment must be between -1000 and 1000 ms.');
    return n / 1000;
  }
  function sample(buffer, channel, index) {
    if (index < 0 || index >= buffer.length) return 0;
    const value = buffer.getChannelData(Math.min(channel, buffer.numberOfChannels - 1))[index];
    return Number.isFinite(value) ? value : 0;
  }
  function mixedSample(instrument, voice, channel, index, options) {
    const v = index - Math.round(offset(options.offsetMs) * instrument.sampleRate);
    return (
      sample(instrument, channel, index) * options.musicGain +
      sample(voice, 0, v) * options.voiceGain
    );
  }
  function validate(instrument, voice, options) {
    if (!instrument || !voice || instrument.sampleRate !== voice.sampleRate)
      throw Error('The recording and instrumental must use the same recording clock.');
    for (const key of ['musicGain', 'voiceGain'])
      if (!Number.isFinite(options[key]) || options[key] < 0 || options[key] > 1)
        throw Error('Volume must be between 0 and 100%.');
    offset(options.offsetMs);
  }
  function frames(instrument, voice, options) {
    return Math.min(
      Math.round(instrument.sampleRate * MAX_SECONDS),
      Math.max(
        instrument.length,
        voice.length + Math.round(offset(options.offsetMs) * instrument.sampleRate),
      ),
    );
  }
  function renderer(instrument, voice, options) {
    const music = Array.from({ length: Math.min(2, instrument.numberOfChannels) }, (_, c) =>
        instrument.getChannelData(c),
      ),
      vocal = voice.getChannelData(0),
      shift = Math.round(offset(options.offsetMs) * instrument.sampleRate);
    return (channel, index) => {
      const m = music[channel][index] || 0,
        v = vocal[index - shift] || 0;
      return (
        (Number.isFinite(m) ? m : 0) * options.musicGain +
        (Number.isFinite(v) ? v : 0) * options.voiceGain
      );
    };
  }
  async function mixScale(instrument, voice, options) {
    validate(instrument, voice, options);
    let peak = 0;
    const length = frames(instrument, voice, options),
      channels = Math.min(2, instrument.numberOfChannels),
      render = renderer(instrument, voice, options);
    // Yield between blocks on mobile instead of blocking the interface for a song.
    for (let block = 0; block < length; block += 65536) {
      for (let c = 0; c < channels; c++)
        for (let i = block; i < Math.min(length, block + 65536); i++)
          peak = Math.max(peak, Math.abs(render(c, i)));
      await new Promise((r) => setTimeout(r, 0));
    }
    return peak > 0.98 ? 0.98 / peak : 1;
  }
  function* measure(x, rate) {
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
      if ((powers.length & 63) === 63) yield;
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
  function* masterBlocks(channels, v, rate, opt, out) {
    const offset = Math.round((rate * opt.offsetMs) / 1000);
    const len = Math.min(rate * MAX_SECONDS, Math.max(channels[0].length, v.length + offset));
    const bed = yield* measure(channels[0], rate),
      voice = yield* measure(v, rate);
    const vg = opt.voiceGain * (opt.auto ? clamp(0.135 / (voice + 0.0001), 0.15, 5) : 1);
    const mg = opt.musicGain * (opt.auto ? clamp(0.12 / (bed + 0.0001), 0.12, 4) : 1);
    let peak = 0,
      envelope = 0;
    const release = Math.exp(-1 / (0.15 * rate));
    for (let i = 0; i < len; i++) {
      if ((i & 65535) === 65535) yield;
      const vocal = (v[i - offset] || 0) * vg;
      envelope = Math.max(envelope * release, Math.abs(vocal));
      const duck = opt.auto ? 1 - 0.13 * Math.min(1, envelope * 5) : 1;
      for (let c = 0; c < channels.length; c++) {
        const ch = channels[c],
          value = mg * duck * (ch[i] || 0) + vocal;
        out[c][i] = value;
        peak = Math.max(peak, Math.abs(value));
      }
    }
    const gain = opt.auto
      ? Math.min(2.6, 0.16 / ((yield* measure(out[0], rate)) + 0.0001), 1.35 / (peak + 0.0001))
      : Math.min(1, 0.96 / (peak + 0.0001));
    for (const ch of out)
      for (let i = 0; i < len; i++) {
        if ((i & 65535) === 65535) yield;
        const a = ch[i] * gain;
        ch[i] =
          opt.auto && Math.abs(a) > 0.72
            ? Math.sign(a) * (0.72 + 0.16 * Math.tanh((Math.abs(a) - 0.72) / 0.16))
            : a;
      }
    return out;
  }

  // One destination AudioBuffer. Keep the compressor envelope across yields.
  async function renderMix(ctx, instrument, voice, options) {
    validate(instrument, voice, options);
    const channels = Array.from({ length: instrument.numberOfChannels }, (_, i) =>
      instrument.getChannelData(i),
    );
    const buffer = ctx.createBuffer(
      channels.length,
      frames(instrument, voice, options),
      ctx.sampleRate,
    );
    const out = channels.map((_, i) => buffer.getChannelData(i));
    let last = performance.now();
    for (const progress of masterBlocks(
      channels,
      voice.getChannelData(0),
      ctx.sampleRate,
      options,
      out,
    )) {
      if (performance.now() - last >= 10) {
        await pause();
        if (options.active && !options.active()) throw Error('Playback stopped.');
        last = performance.now();
      }
    }
    return buffer;
  }
  function wav(instrument, voice, options, scale) {
    validate(instrument, voice, options);
    if (!Number.isFinite(scale) || scale <= 0 || scale > 1)
      throw Error('Check the mix before saving.');
    const length = frames(instrument, voice, options),
      channels = Math.min(2, instrument.numberOfChannels),
      bytes = new ArrayBuffer(44 + length * channels * 2),
      view = new DataView(bytes),
      rate = instrument.sampleRate,
      render = renderer(instrument, voice, options);
    writeHeader(view, bytes.byteLength, channels, rate);
    for (let i = 0; i < length; i++)
      for (let c = 0; c < channels; c++) {
        const n = Math.max(-1, Math.min(1, render(c, i) * scale));
        view.setInt16(44 + (i * channels + c) * 2, Math.round(n * (n < 0 ? 32768 : 32767)), true);
      }
    return bytes;
  }
  function writeHeader(view, byteLength, channels, rate) {
    function text(at, s) {
      for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i));
    }
    text(0, 'RIFF');
    view.setUint32(4, byteLength - 8, true);
    text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, byteLength - 44, true);
  }
  // Encode the already rendered take in bounded chunks instead of allocating
  // a second full-length stereo WAV while preview audio is resident.
  async function wavBlob(buffer, progress) {
    const { length, numberOfChannels: channels, sampleRate: rate } = buffer;
    const header = new ArrayBuffer(44);
    writeHeader(new DataView(header), 44 + length * channels * 2, channels, rate);
    const parts = [header],
      data = Array.from({ length: channels }, (_, i) => buffer.getChannelData(i));
    let last = performance.now();
    for (let at = 0; at < length; at += 131072) {
      const count = Math.min(131072, length - at);
      const view = new DataView(new ArrayBuffer(count * channels * 2));
      for (let i = 0; i < count; i++)
        for (let c = 0; c < channels; c++) {
          const n = Math.max(-1, Math.min(1, data[c][at + i] || 0));
          view.setInt16((i * channels + c) * 2, Math.round(n * (n < 0 ? 32768 : 32767)), true);
        }
      parts.push(new Blob([view]));
      if (performance.now() - last >= 12) {
        progress?.(Math.floor((100 * (at + count)) / length));
        await pause();
        last = performance.now();
      }
    }
    return new Blob(parts, { type: 'audio/wav' });
  }
  const api = {
    MAX_SECONDS,
    MELODY_SECONDS,
    masterBlocks,
    renderMix,
    wavBlob,
    offset,
    mixedSample,
    mixScale,
    wav,
    frames,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaturalRecordingAudio = api;
})(typeof window === 'object' ? window : globalThis);
