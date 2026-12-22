(function (root) {
  'use strict';
  const MAX_SECONDS = 240;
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
      sample(instrument, channel, index) * options.musicGain + sample(voice, 0, v) * options.voiceGain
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
  function wav(instrument, voice, options, scale) {
    validate(instrument, voice, options);
    if (!Number.isFinite(scale) || scale <= 0 || scale > 1) throw Error('Check the mix before saving.');
    const length = frames(instrument, voice, options),
      channels = Math.min(2, instrument.numberOfChannels),
      bytes = new ArrayBuffer(44 + length * channels * 2),
      view = new DataView(bytes),
      rate = instrument.sampleRate,
      render = renderer(instrument, voice, options);
    function text(at, s) {
      for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i));
    }
    text(0, 'RIFF');
    view.setUint32(4, bytes.byteLength - 8, true);
    text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, bytes.byteLength - 44, true);
    for (let i = 0; i < length; i++)
      for (let c = 0; c < channels; c++) {
        const n = Math.max(-1, Math.min(1, render(c, i) * scale));
        view.setInt16(44 + (i * channels + c) * 2, Math.round(n * (n < 0 ? 32768 : 32767)), true);
      }
    return bytes;
  }
  const api = { MAX_SECONDS, offset, mixedSample, mixScale, wav, frames };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaturalRecordingAudio = api;
})(typeof window === 'object' ? window : globalThis);
