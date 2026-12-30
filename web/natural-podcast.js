/* Spoken audio stays on the device. Edits are ranges into a single original take. */
'use strict';
window.mountPodcast = function ({
  $,
  text,
  audio,
  resource,
  offline,
  saveBlob,
  fmt,
  busyChanged,
  claimAudio,
  announce,
}) {
  const rate = 24000,
    limit = 1800 * rate,
    rangesLength = (parts) => parts.reduce((n, [a, b]) => n + b - a, 0);
  const get = (id) => $('pod-' + id),
    say = (msg) => text('pod-status', msg),
    report = (msg) => text('pod-render', msg);
  const settings = ['polish', 'noise', 'wind', 'level', 'volume', 'loop'];
  let ctx,
    original,
    parts = [],
    undo = [],
    bg,
    rendered,
    playing,
    live,
    opening = false,
    working = false,
    paused = false,
    tone = 'clear',
    loaded = false,
    cursor = 0,
    timer,
    peakBars = [];
  const context = () => ctx || (ctx = new AudioContext({ sampleRate: rate }));
  const length = () => rangesLength(parts);
  const wait = () => new Promise((resolve) => setTimeout(resolve, 0));
  const locked = () => !!live || working;
  const checkLength = (count) => {
    if (count < rate / 2 || count > limit)
      throw Error('Choose between half a second and 30 minutes of audio.');
  };
  function controls() {
    const off = locked();
    get('record').hidden = !!live;
    get('record').disabled = off || !get('consent').checked;
    get('consent').disabled = off;
    get('import').disabled = off;
    get('import').textContent = original ? 'Replace' : 'Import';
    get('delete').hidden = !original;
    get('delete').disabled = off;
    get('pause').hidden = !live;
    get('stop').disabled = !live && !playing;
    get('stop-preview').hidden = !playing;
    get('meter').hidden = !live;
    get('cursor').disabled = off || !original || !!playing?.raw;
    for (const id of ['raw', 'original', 'preview', 'mp3', 'wav'])
      get(id).disabled = off || !original;
    for (const el of $('pod-editor').querySelectorAll('button,input'))
      el.disabled = off || !original;
    for (const el of $('speech-settings').querySelectorAll('button,input')) el.disabled = off;
    get('undo').disabled = off || !undo.length;
    get('reset').disabled = off || !original || length() === original.length;
    get('bg-panel').hidden = !bg;
    get('name').disabled = off;
    busyChanged(off);
  }
  function clock(t = cursor, duration = length() / rate) {
    get('time').textContent = fmt(t) + ' / ' + fmt(duration);
    if (!live) get('cursor').value = t;
  }
  function draw() {
    const canvas = get('wave'),
      pen = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height;
    pen.clearRect(0, 0, w, h);
    if (!original) return;
    const start = Number(get('from').value) * rate,
      end = Number(get('to').value) * rate;
    pen.fillStyle = '#f6cb701c';
    pen.fillRect((w * start) / length(), 0, (w * (end - start)) / length(), h);
    pen.fillStyle = '#f9cc78';
    for (let i = 0; i < peakBars.length; i++) {
      const height = Math.max(3, h * Math.min(1, peakBars[i] * 1.8));
      pen.fillRect(i * 5, (h - height) / 2, 3, height);
    }
  }
  function refresh() {
    rendered = null;
    cursor = 0;
    const total = length(),
      samples = original.getChannelData(0);
    get('cursor').max = total / rate;
    get('from').value = 0;
    get('to').value = (total / rate).toFixed(5);
    for (const id of ['to', 'from']) get(id).max = get('to').value;
    peakBars = new Float32Array(220);
    let offset = 0;
    for (const [a, b] of parts) {
      for (let i = a; i < b; i += Math.max(1, Math.floor(total / 150000))) {
        const index = Math.floor(((offset + i - a) * 220) / total);
        peakBars[index] = Math.max(peakBars[index], Math.abs(samples[i]));
      }
      offset += b - a;
    }
    clock();
    draw();
    report('');
    controls();
  }
  function install(buffer, name) {
    checkLength(buffer.length);
    original = buffer;
    parts = [[0, buffer.length]];
    undo = [];
    get('filename').textContent = name;
    get('name').value = name.replace(/\.[^.]+$/, '').slice(0, 80);
    text('edit-status', '');
    refresh();
    say('Ready. Preview your voice or select a passage below.');
  }
  function stop(reset = false) {
    if (playing) {
      if (!playing.raw) cursor = playing.start + ctx.currentTime - playing.at;
      playing.node.onended = null;
      playing.node.stop();
      playing.node.disconnect();
      playing = null;
      announce('Stopped');
      report('');
      if ($('edit-status').textContent === 'Playing selection.') editStatus('');
    }
    clearInterval(timer);
    if (reset || cursor >= length() / rate) cursor = 0;
    clock();
    controls();
  }
  async function action(fn, status = say, keepCursor = true) {
    if (locked()) return;
    stop(!keepCursor);
    working = true;
    controls();
    try {
      await fn();
    } catch (e) {
      if ($('now-playing').textContent === 'Preparing audio…') announce('Stopped');
      status(e.message || 'Unable to process this recording. Save your original and retry.');
    } finally {
      working = false;
      controls();
    }
  }
  function play(buffer, start = 0, end = buffer.duration, raw = false) {
    if (start >= end) start = 0;
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(ctx.destination);
    announce(raw ? 'Playing · original' : 'Playing · podcast');
    playing = { node, at: ctx.currentTime, start, raw };
    node.onended = () => {
      stop(true);
      report('Playback finished.');
    };
    node.start(0, start, end - start);
    timer = setInterval(() => {
      if (!playing) return;
      const t = start + ctx.currentTime - playing.at;
      if (!raw) cursor = t;
      clock(t, buffer.duration);
    }, 70);
    controls();
  }
  function resetLive(capture) {
    capture.node.port.onmessage = null;
    capture.input.disconnect();
    capture.node.disconnect();
    capture.stream.getTracks().forEach((t) => t.stop());
    live = null;
    paused = false;
    get('pause').textContent = 'Pause';
    get('meter').value = 0;
  }
  function endCapture() {
    if (!live) return;
    const capture = live;
    resetLive(capture);
    announce('Stopped');
    try {
      checkLength(capture.count);
      const buffer = ctx.createBuffer(1, capture.count, rate);
      let pos = 0;
      for (const chunk of capture.chunks) {
        buffer.copyToChannel(chunk, 0, pos);
        pos += chunk.length;
      }
      install(buffer, 'New episode');
      if (capture.peak < 0.001)
        say('Very little sound detected. Check the microphone before recording again.');
      else if (capture.peak >= 0.999)
        say('The microphone reached its limit. Move a little farther away next time.');
    } catch (e) {
      say(e.message);
      clock();
      draw();
    }
    controls();
  }
  const replace = () =>
    !original || confirm('Replace this episode? Save the current recording first.');
  get('record').onclick = () => {
    if (!get('consent').checked || !replace()) return;
    const active = claimAudio();
    opening = true;
    action(async () => {
      say('Opening microphone…');
      const ac = context();
      await ac.resume();
      if (!ac.audioWorklet || !navigator.mediaDevices?.getUserMedia)
        throw Error('Use a current browser with microphone access.');
      if (!loaded) {
        const url = resource('worklet');
        try {
          await ac.audioWorklet.addModule(url);
          loaded = true;
        } finally {
          if (offline) URL.revokeObjectURL(url);
        }
      }
      if (!active()) return say('Recording cancelled.');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          autoGainControl: false,
          noiseSuppression: false,
          echoCancellation: false,
        },
        video: false,
      });
      try {
        await ac.resume();
        if (!active() || document.hidden) throw Error('Recording cancelled.');
        const input = ac.createMediaStreamSource(stream);
        const node = new AudioWorkletNode(ac, 'lae-natural-capture', {
          processorOptions: {
            startFrame: Math.ceil(ac.currentTime * rate),
            endFrame: Number.MAX_SAFE_INTEGER,
          },
        });
        live = { input, node, stream, count: 0, chunks: [], peak: 0 };
        node.port.onmessage = ({ data }) => {
          if (!live || node !== live.node) return;
          if (data.type === 'done') return endCapture();
          if (paused) return;
          const chunk = data.samples.subarray(0, limit - live.count);
          live.chunks.push(chunk);
          live.count += chunk.length;
          let peak = 0;
          for (const v of chunk) peak = Math.max(peak, Math.abs(v));
          live.peak = Math.max(peak, live.peak);
          get('meter').value = Math.sqrt(peak);
          clock(live.count / rate, limit / rate);
          const wave = get('wave'),
            pen = wave.getContext('2d'),
            h = Math.min(180, peak * 310);
          pen.drawImage(wave, -8, 0);
          pen.clearRect(wave.width - 8, 0, 8, 180);
          pen.fillStyle = '#f6c973';
          pen.fillRect(wave.width - 8, 90 - h / 2, 5, h);
          if (live.count === limit) endCapture();
        };
        stream.getAudioTracks()[0].onended = () => {
          if (live?.node === node) node.port.postMessage('stop');
        };
        input.connect(node).connect(ac.destination);
        get('wave').getContext('2d').clearRect(0, 0, 1100, 180);
        announce('Recording · microphone');
        say('Recording… Keep this tab open.');
        report('');
      } catch (e) {
        stream.getTracks().forEach((t) => t.stop());
        live = null;
        throw e;
      }
    }).finally(() => {
      opening = false;
    });
  };
  get('consent').onchange = controls;
  get('pause').onclick = () => {
    paused = !paused;
    announce(paused ? 'Microphone paused' : 'Recording · microphone');
    get('pause').textContent = paused ? 'Resume' : 'Pause';
    say(paused ? 'Paused. The microphone remains open.' : 'Recording…');
  };
  get('stop').onclick = () => {
    if (live) live.node.port.postMessage('stop');
    else {
      stop();
      report('Stopped.');
    }
  };
  get('stop-preview').onclick = () => get('stop').click();
  async function importFile(f) {
    if (!f.size || f.size > 250 * 1024 * 1024) throw Error('Choose a file up to 250 MB.');
    const ac = context();
    let b;
    try {
      b = await ac.decodeAudioData(await f.arrayBuffer());
    } catch {
      throw Error('Unable to open the file. Try MP3 or WAV.');
    }
    checkLength(b.length);
    if (b.numberOfChannels === 1) return b;
    if (b.numberOfChannels !== 2) throw Error('Choose mono or stereo audio.');
    const mono = ac.createBuffer(1, b.length, rate),
      a = b.getChannelData(0),
      right = b.getChannelData(1),
      out = mono.getChannelData(0);
    for (let i = 0; i < a.length; i++) out[i] = (a[i] + right[i]) / 2;
    return mono;
  }
  for (const [id, input] of [
    ['import', 'source'],
    ['bed', 'bed-file'],
  ]) {
    get(id).onclick = () => get(input).click();
    get(input).onchange = () => {
      const f = get(input).files[0];
      get(input).value = '';
      if (!f || (id === 'import' && !replace())) return;
      action(
        async () => {
          const b = await importFile(f);
          if (id === 'import') install(b, f.name);
          else {
            bg = b;
            get('bg-title').textContent = f.name;
            rendered = null;
            report('Background added. Preview to hear the balance.');
          }
        },
        id === 'import' ? say : report,
      );
    };
  }
  get('remove').onclick = () => {
    stop();
    bg = null;
    rendered = null;
    controls();
    report('Background removed.');
  };
  function segment(start, end) {
    const result = [];
    let pos = 0;
    for (const [a, b] of parts) {
      const lo = Math.max(0, start - pos),
        hi = Math.min(b - a, end - pos);
      if (hi > lo) result.push([a + lo, a + hi]);
      pos += b - a;
    }
    return result;
  }
  const editStatus = (msg) => text('edit-status', msg);
  function selection() {
    const a = Math.round(get('from').valueAsNumber * rate),
      b = Math.round(get('to').valueAsNumber * rate);
    if (!(a >= 0 && b <= length() && b > a))
      throw Error('Choose a start before the end, within the recording.');
    return [a, b];
  }
  function edit(next) {
    if (rangesLength(next) < rate * 0.5) throw Error('Leave at least half a second of speech.');
    if (rangesLength(next) === length()) throw Error('No change. Try a different selection.');
    undo.push(parts);
    if (undo.length > 30) undo.shift();
    parts = next;
    refresh();
    editStatus('Edit applied. Your original is safe.');
  }
  for (const id of ['from', 'to']) get(id).oninput = draw;
  for (const [id, target] of [
    ['in', 'from'],
    ['out', 'to'],
  ])
    get(id).onclick = () => {
      get(target).value = Math.round(cursor * rate) / rate;
      draw();
    };
  for (const id of ['cut', 'trim', 'range'])
    get(id).onclick = () =>
      action(async () => {
        const [a, b] = selection();
        if (id === 'range') {
          const active = claimAudio();
          await context().resume();
          if (!active()) return editStatus('Playback stopped.');
          play(assemble(), a / rate, b / rate);
          editStatus('Playing selection.');
        } else edit(id === 'trim' ? segment(a, b) : [...segment(0, a), ...segment(b, length())]);
      }, editStatus);
  get('undo').onclick = () => {
    stop();
    parts = undo.pop();
    refresh();
    editStatus('Last edit undone.');
  };
  get('reset').onclick = () => {
    stop();
    edit([[0, original.length]]);
  };
  function assemble() {
    if (length() === original.length) return original;
    const b = ctx.createBuffer(1, length(), rate),
      out = b.getChannelData(0),
      src = original.getChannelData(0);
    let pos = 0;
    for (const [a, end] of parts) {
      const n = end - a,
        fade = Math.min(96, Math.floor(n / 2));
      out.set(src.subarray(a, end), pos);
      for (let i = 0; i < fade; i++) {
        if (a > 0) out[pos + i] *= i / fade;
        if (end < original.length) out[pos + n - i - 1] *= i / fade;
      }
      pos += n;
    }
    return b;
  }
  get('shorten').onclick = () =>
    action(async () => {
      const x = assemble().getChannelData(0),
        block = rate / 50,
        energy = [];
      let peak = 0;
      for (let i = 0; i < x.length; i += block) {
        if (i % (block * 600) === 0) await wait();
        let p = 0;
        for (let j = i; j < Math.min(i + block, x.length); j++) p += x[j] * x[j];
        energy.push(p / block);
        peak = Math.max(peak, p / block);
      }
      const threshold = Math.max(1e-9, Math.min(1e-4, peak * 0.00035));
      let i = 0,
        last = 0;
      const kept = [];
      while (i < energy.length) {
        if (energy[i] >= threshold) {
          i++;
          continue;
        }
        const begin = i;
        while (i < energy.length && energy[i] < threshold) i++;
        if (i - begin >= 40) {
          kept.push(...segment(last, (begin + 10) * block));
          last = (i - 10) * block;
        }
      }
      if (!last) {
        editStatus('No long, quiet pauses found.');
        return;
      }
      if (peak < 1e-9) throw Error('No clear speech detected.');
      kept.push(...segment(last, x.length));
      edit(kept);
      editStatus('Pauses of 0.8 seconds or more shortened to about 0.4 seconds.');
    }, editStatus);
  get('cursor').oninput = () => {
    const t = Number(get('cursor').value);
    stop();
    cursor = t;
    clock();
  };
  function choose(v) {
    tone = v;
    for (const key of ['natural', 'warm', 'clear'])
      get(key).setAttribute('aria-pressed', String(key === v));
  }
  for (const key of ['natural', 'warm', 'clear'])
    get(key).onclick = () => {
      stop();
      choose(key);
      rendered = null;
      report('Preview to hear this tone.');
    };
  for (const id of settings)
    get(id).oninput = () => {
      stop();
      rendered = null;
      if (get(id + '-label')) get(id + '-label').textContent = get(id).value + '%';
    };
  async function render(activePreview) {
    if (rendered) return rendered;
    const voice = await window.NaturalVocalProcessor.enhanceTake(
      ctx,
      assemble(),
      {
        clean: get('noise').value / 100,
        pitch: 0,
        breeze: get('wind').checked,
        clarity: { natural: 0.08, clear: 0.56, warm: 0.17 }[tone],
        polish: get('polish').value / 100,
      },
      report,
      activePreview,
    );
    report('Balancing speech…');
    const samples = voice.getChannelData(0),
      music = bg?.getChannelData(0),
      auto = get('level').checked;
    const repeat = get('loop').checked,
      amount = get('volume').value / 100;
    const windowSize = rate / 2,
      levels = [];
    let max = 0;
    for (let i = 0; i < samples.length; i += windowSize) {
      const end = Math.min(i + windowSize, samples.length);
      let e = 0;
      for (let j = i; j < end; j++) e += samples[j] * samples[j];
      const rms = Math.sqrt(e / (end - i));
      levels.push(rms);
      max = Math.max(rms, max);
      if (levels.length % 100 === 0) await wait();
    }
    const active = levels.filter((n) => n > max * 0.08).sort((a, b) => a - b),
      typical = active[Math.floor(active.length / 2)] || 0.1;
    const base = auto ? Math.min(6, 0.126 / Math.max(0.001, typical)) : 1;
    let gain = base,
      env = 0,
      bass = 0;
    const release = Math.exp(-1 / (rate * 0.24)),
      fade = rate * 0.15;
    for (let i = 0; i < samples.length; i += windowSize) {
      const rms = levels[i / windowSize],
        target = auto
          ? base * Math.max(0.4, Math.min(1.65, Math.sqrt(typical / Math.max(rms, 0.00001))))
          : 1;
      const adjust = (target - gain) / windowSize;
      for (let j = i; j < Math.min(samples.length, i + windowSize); j++) {
        gain += adjust;
        bass += 0.063 * (samples[j] - bass);
        const v = (samples[j] + (tone === 'warm' ? 0.3 * bass : 0)) * gain;
        env = Math.max(env * release, Math.abs(v));
        let under = 0;
        if (music && (repeat || j < music.length)) {
          const at = j % music.length;
          const ramp = Math.min(
            1,
            j / fade,
            (samples.length - j) / fade,
            at / 240,
            (music.length - at) / 240,
          );
          under = music[at] * amount * ramp * (1 - 0.72 * Math.min(1, env / 0.08));
        }
        const y = v + under;
        samples[j] =
          Math.abs(y) > 0.76
            ? Math.sign(y) * (0.76 + 0.18 * Math.tanh((Math.abs(y) - 0.76) / 0.18))
            : y;
      }
      if (i % (windowSize * 20) === 0) await wait();
    }
    rendered = voice;
    return voice;
  }
  get('original').onclick = () =>
    action(async () => {
      const active = claimAudio();
      await ctx.resume();
      if (!active()) return report('Playback stopped.');
      play(original, 0, original.duration, true);
      report('Playing the unedited original.');
    }, report);
  get('preview').onclick = () =>
    action(async () => {
      const active = claimAudio();
      await ctx.resume();
      const result = await render(active);
      if (!active()) return report('Playback stopped.');
      play(result, cursor);
      report('Playing the finished episode.');
    }, report);
  async function mp3(b) {
    if (!window.lamejs) throw Error('MP3 encoder unavailable. Save WAV instead.');
    const encoder = new window.lamejs.Mp3Encoder(1, rate, 96),
      files = [],
      x = b.getChannelData(0);
    let last = performance.now();
    for (let i = 0; i < x.length; i += 1152 * 20) {
      const pcm = new Int16Array(Math.min(1152 * 20, x.length - i));
      for (let k = 0; k < pcm.length; k++)
        pcm[k] = Math.round(32767 * Math.max(-1, Math.min(1, x[i + k])));
      files.push(encoder.encodeBuffer(pcm));
      if (performance.now() - last > 24) {
        report('Encoding MP3 · ' + Math.round((i * 100) / x.length) + '%');
        await wait();
        last = performance.now();
      }
    }
    files.push(encoder.flush());
    return new Blob(files, { type: 'audio/mpeg' });
  }
  for (const id of ['wav', 'mp3', 'raw'])
    get(id).onclick = () =>
      action(
        async () => {
          const update = id === 'raw' ? say : report;
          update('Preparing audio…');
          const b = id === 'raw' ? original : await render();
          const file =
            id === 'mp3'
              ? await mp3(b)
              : await audio.wavBlob(b, (n) => update('Encoding WAV · ' + n + '%'));
          const name = (get('name').value.trim() || 'Episode').replace(/[^\p{L}\p{N} _-]/gu, '_');
          saveBlob(file, name + { raw: '-original.wav', mp3: '.mp3', wav: '.wav' }[id]);
          update('File ready. Check your downloads.');
        },
        id === 'raw' ? say : report,
      );
  function snapshot() {
    if (!original) throw Error('Record or import speech first.');
    return {
      samples: original.getChannelData(0),
      parts,
      tone,
      title: get('name').value,
      bg: bg?.getChannelData(0),
      bgTitle: get('bg-title').textContent,
      settings: Object.fromEntries(
        settings.map((k) => [k, get(k).type === 'checkbox' ? get(k).checked : get(k).value]),
      ),
    };
  }
  function restore(data) {
    if (!replace()) return false;
    stop();
    function buffer(x) {
      checkLength(x.length);
      const b = context().createBuffer(1, x.length, rate);
      b.copyToChannel(x, 0);
      return b;
    }
    const src = buffer(data.samples),
      bed = data.bg ? buffer(data.bg) : null;
    original = src;
    bg = bed;
    parts = data.parts;
    undo = [];
    choose(data.tone);
    get('bg-title').textContent = data.bgTitle;
    get('filename').textContent = data.title || 'Saved recording';
    get('name').value = data.title;
    for (const k of settings) {
      if (get(k).type === 'checkbox') get(k).checked = data.settings[k];
      else get(k).value = data.settings[k];
      get(k).oninput();
    }
    refresh();
    editStatus('');
    say('Episode reopened.');
    return true;
  }
  window.addEventListener('beforeunload', (e) => {
    if (original || live) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  window.addEventListener('pagehide', () => {
    if (live) resetLive(live);
    ctx?.close();
  });
  controls();
  function clear(reset, takeOnly = false) {
    stop(true);
    original = rendered = null;
    parts = [];
    undo = [];
    peakBars = [];
    get('name').value = '';
    get('filename').textContent = 'Ready to record';
    get('consent').checked = false;
    for (const k of ['cursor', 'from', 'to']) {
      get(k).value = 0;
      get(k).max = 0;
    }
    if (!takeOnly) {
      bg = null;
      get('bg-title').textContent = '';
    }
    if (reset) {
      choose('clear');
      for (const k of settings) {
        if (get(k).type === 'checkbox') get(k).checked = get(k).defaultChecked;
        else get(k).value = get(k).defaultValue;
        get(k).oninput();
      }
    }
    draw();
    clock();
    say(takeOnly ? 'Recording deleted.' : '');
    editStatus('');
    report('');
    controls();
  }
  get('delete').onclick = () => {
    if (
      original &&
      confirm('Delete this recording and its edits? Saved projects and background audio will stay.')
    )
      clear(false, true);
  };
  return {
    snapshot,
    restore,
    clear,
    microphoneBusy: () => opening || !!live,
    halt() {
      if (live) live.node.port.postMessage('stop');
      else stop();
    },
  };
};
