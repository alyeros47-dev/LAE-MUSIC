// Original eight-bar electric piano progression. Render a stereo practice bed
// directly at the session sample rate, without downloads or licensed samples.
window.practiceTrack = function (ctx) {
  const bar = 3.2,
    rate = ctx.sampleRate,
    length = Math.round(rate * bar * 8),
    buffer = ctx.createBuffer(2, length, rate);
  const left = buffer.getChannelData(0),
    right = buffer.getChannelData(1);
  const chords = [
    [36, 52, 55, 59, 62],
    [35, 50, 55, 59, 62],
    [33, 48, 52, 55, 59],
    [31, 48, 52, 55, 60],
    [29, 48, 52, 55, 57],
    [28, 47, 50, 55, 60],
    [26, 45, 48, 53, 57],
    [31, 47, 53, 57, 62],
  ];
  function note(key, time, len, amp, pan, bass) {
    const start = Math.round(time * rate),
      end = Math.min(length, start + Math.round(len * rate)),
      w = Math.PI * 2 * 440 * Math.pow(2, (key - 69) / 12);
    for (let i = start; i < end; i++) {
      const t = (i - start) / rate,
        a = w * t;
      const tone =
        Math.sin(a + 0.64 * Math.exp(-5 * t) * Math.sin(2 * a)) +
        0.24 * Math.sin(2.003 * a) +
        0.08 * Math.sin(3.99 * a) * Math.exp(-t * 2);
      const s =
        tone * amp * Math.exp(-t * (bass ? 1.6 : 1.23)) * Math.min(1, t * 80, ((end - i) / rate) * 6);
      left[i] += s * (1 - pan);
      right[i] += s * (1 + pan);
    }
  }
  chords.forEach(([root, ...keys], i) => {
    const start = i * bar;
    note(root, start, 2.3, 0.15, 0, true);
    note(root + 12, start + 2.4, 0.76, 0.08, 0, true);
    keys.forEach((key, k) => {
      const pan = k * 0.18 - 0.23;
      note(key, start + 0.025 * k, 3.24, 0.087, pan);
      note(key + (k === 0 ? 12 : 0), start + 1.22 + 0.39 * k, 1.28, 0.059, -pan);
    });
  });
  for (let i = (rate * 0.28) | 0; i < length; i++) {
    left[i] += right[i - ((rate * 0.28) | 0)] * 0.165;
    right[i] += left[i - ((rate * 0.24) | 0)] * 0.165;
    const fade = Math.min(1, ((length - i) / rate) * 1.6);
    left[i] *= fade;
    right[i] *= fade;
  }
  return buffer;
};
