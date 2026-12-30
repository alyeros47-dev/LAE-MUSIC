(function () {
  'use strict';
  const icons = {
    mic: 'M8 6a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6',
    note: 'M9 17V6l11-3v12M9 10l11-3M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0M20 15a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    layers: 'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
    play: 'M6 3l14 9-14 9Z',
    stop: 'M5 5h14v14H5Z',
    upload: 'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',
    download: 'M12 3v13m-6-6 6 6 6-6M3 16v5h18v-5',
    headphones: 'M3 17v-5a9 9 0 1 1 18 0v5M3 13h4v8H5a2 2 0 0 1-2-2zM21 13h-4v8h2a2 2 0 0 0 2-2z',
    spark: 'M10 3l2.5 7L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2zM19 2v5m-2.5-2.5h5',
    lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
    help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.3c-1.5.9-2 1-2 2.7M12 17v.1',
  };
  for (const i of document.querySelectorAll('[data-icon]'))
    i.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[i.dataset.icon] + '"/></svg>';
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
          tone *
          amp *
          Math.exp(-t * (bass ? 1.6 : 1.23)) *
          Math.min(1, t * 80, ((end - i) / rate) * 6);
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

  const basic = document.body.dataset.tier === 'basic';
  const offline = window.studioFiles;
  function resource(name, includeBank = false) {
    if (!offline) return '/web/natural-recording-' + name + '.js';
    return URL.createObjectURL(
      new Blob([includeBank ? offline.bank : '', offline[name]], { type: 'text/javascript' }),
    );
  }
  const $ = (id) => document.getElementById(id),
    audio = window.NaturalRecordingAudio;
  const state = {
    context: null,
    instrument: null,
    voice: null,
    job: null,
    jobs: [],
    sources: [],
    playing: [],
    preset: 'studio',
    stream: null,
    node: null,
    input: null,
    recording: false,
    starting: false,
    busy: false,
    waiting: false,
    worklet: false,
    position: 0,
    clock: 0,
    playStart: 0,
    destroyed: false,
    poll: null,
    epoch: 0,
    raw: null,
    captured: 0,
  };
  const text = (id, message) => {
    $(id).textContent = message;
  };
  const fmt = (seconds) => {
    seconds = Math.max(0, seconds);
    return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  };
  const options = () => ({
    offsetMs: Number($('offset').value),
    musicGain: Number($('music-volume').value) / 100,
    voiceGain: Number($('voice-volume').value) / 100,
  });
  async function request(url, body) {
    const r = await fetch(url, {
      credentials: 'same-origin',
      ...(body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : {}),
    });
    const data = await r.json();
    if (!r.ok) throw Error(data.error || 'This request could not be completed.');
    return data;
  }
  for (let i = 0; i < 29; i++) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute(
      'd',
      'M0 83 C135 ' +
        (90 - i * 2) +
        ' 166 ' +
        (144 - i * 4.6) +
        ' 249 73 S376 ' +
        (30 + i * 4.4) +
        ' 510 ' +
        (74 - i * 0.6),
    );
    path.setAttribute('opacity', 0.18 + i * 0.016);
    $('threads').append(path);
  }
  Object.assign(state, { mode: 'basic', preset: 'studio', separating: false, session: false });
  // Best effort only. Permission or power-saving restrictions must never block recording.
  let studios,
    podcastBusy = false;
  let wakeLock = null,
    requestingWake = false;
  function needsWake() {
    return !state.destroyed && !document.hidden && (state.recording || state.busy || podcastBusy);
  }
  async function updateWake() {
    if (!navigator.wakeLock || requestingWake) return;
    if (!needsWake()) {
      const lock = wakeLock;
      wakeLock = null;
      if (lock) await lock.release().catch(() => {});
      return;
    }
    if (wakeLock && !wakeLock.released) return;
    requestingWake = true;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      if (!needsWake()) await wakeLock.release();
    } catch {
      /* The page can still be kept open manually. */
    } finally {
      requestingWake = false;
    }
  }
  document.addEventListener('visibilitychange', updateWake);
  // A play request owns the transport only until the next play or stop, even
  // if its audio is still decoding. Other tabs receive a stop signal only.
  let transportId = 0,
    channel;
  const focusKey = 'lae-natural-studio-focus';
  const announce = (label) => text('now-playing', label);
  function silence() {
    transportId++;
    studios?.stopOthers();
    if (state.recording) state.node?.port.postMessage('stop');
    stopPlayback();
    announce('Stopped');
  }
  try {
    channel = new BroadcastChannel(focusKey);
    channel.onmessage = silence;
  } catch {
    window.addEventListener('storage', (event) => {
      if (event.key === focusKey) silence();
    });
  }
  function stopAll() {
    silence();
    notifyOtherTabs();
  }
  function notifyOtherTabs() {
    if (channel) channel.postMessage('stop');
    else {
      try {
        localStorage.setItem(focusKey, String(Math.random()));
      } catch {
        /* Device storage may be restricted. */
      }
    }
  }
  function claimAudio() {
    stopAll();
    const id = transportId;
    announce('Preparing audio…');
    return () => id === transportId && !state.destroyed;
  }
  $('stop-all').onclick = stopAll;
  document.addEventListener('visibilitychange', () => {
    // Do not discard a performance when a system permission dialog opens.
    if (document.hidden && !state.recording && !state.starting && !studios?.microphoneBusy())
      silence();
  });
  const effects = ['depth', 'brightness', 'tone', 'texture', 'shift', 'harmony', 'space'];
  function controls() {
    updateWake();
    $('meter').hidden = !state.recording;
    const locked = state.busy || state.recording || state.starting || state.waiting;
    const has = !!state.instrument;
    for (const id of [
      'melody',
      'history-open',
      'history-close',
      'raw-vocal',
      'generation',
      'pick-bed',
      'pick-song',
      'demo',
      'change',
      'basic',
      'full',
      'rights',
      'natural',
      'advanced',
      'studio',
      'master',
      'pitch',
      'clean',
      'clarity',
      'polish',
      'breeze',
      ...effects,
      'offset',
      'music-volume',
      'voice-volume',
    ])
      $(id).disabled = locked;
    for (const el of document.querySelectorAll(
      '#arranger input,#arranger select,#arranger button,#projects button',
    ))
      el.disabled = locked;
    $('arrange').disabled = locked || !state.melody || !state.voice;
    $('song').disabled = locked || !$('generation').value;
    $('voice-consent').disabled = locked;
    $('separate').disabled =
      locked ||
      !$('rights').checked ||
      has ||
      !((state.source && state.local) || ($('song').value && (state.local || state.paid)));
    $('record').disabled = locked || (!has && !state.melody) || !$('voice-consent').checked;
    $('listen').disabled = locked || !has;
    $('import').disabled = locked || (!has && !state.melody);
    $('take-tools').hidden = !state.voice;
    $('delete-take').disabled = locked || !state.voice;
    text('import-label', state.voice ? 'Replace vocal' : 'Import vocal');
    if (state.voice) text('take-name', 'Current take · ' + fmt(state.voice.duration));
    for (const id of [
      'compare',
      'original',
      'enhanced',
      'preview',
      'save-voice',
      'save-enhanced',
      'save-mix',
    ])
      $(id).disabled = locked || !state.voice || (!has && ['preview', 'save-mix'].includes(id));
    $('stop').disabled = !state.recording && !state.playing.length;
    $('position').disabled = locked || !has;
    $('cancel').hidden = !state.separating;
    for (const b of $('stems').querySelectorAll('button')) b.disabled = locked;
    studios?.update();
  }
  function context() {
    if (!state.context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw Error('This browser cannot record audio. Try the latest Chrome.');
      // Use the separator's native rate when supported, avoiding an offline stereo copy.
      try {
        state.context = new Audio({ sampleRate: 44100 });
      } catch {
        state.context = new Audio();
      }
    }
    return state.context;
  }
  function draw(id, buffer) {
    const canvas = $(id),
      pen = canvas.getContext('2d');
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = id === 'music-wave' ? '#85d7ca' : '#ffce74';
    if (!buffer) return;
    const samples = buffer.getChannelData(0),
      stride = Math.max(1, Math.floor(samples.length / canvas.width));
    for (let x = 0; x < canvas.width; x++) {
      let peak = 0;
      for (
        let i = x * stride;
        i < Math.min(samples.length, (x + 1) * stride);
        i += Math.max(1, Math.floor(stride / 40))
      )
        peak = Math.max(peak, Math.abs(samples[i]));
      const h = Math.max(1, peak * (canvas.height - 4));
      pen.fillRect(x, (canvas.height - h) / 2, 1, h);
    }
  }
  // Ramp only the speaker path. Do not fade the exported samples or microphone input.
  function auditionStart(node, gain, from, volume = 1) {
    const now = node.context.currentTime;
    const remaining = Math.max(0, node.buffer.duration - from);
    const edge = Math.min(0.008, remaining / 3);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + edge);
    gain.gain.setValueAtTime(volume, now + remaining - edge);
    gain.gain.linearRampToValueAtTime(0, now + remaining);
    node.start(now, from);
  }
  let tailDone;
  function auditionStop(node, gain) {
    const now = node.context.currentTime;
    const level = gain.gain.value;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(level, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.008);
    // Wait for the previous output to finish before A/B or immediate replay.
    // Suspended mobile contexts may not deliver an ended event.
    tailDone = new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timeout);
        node.onended = null;
        node.disconnect();
        gain.disconnect();
        resolve();
      };
      const timeout = setTimeout(finish, 100);
      node.onended = finish;
      node.stop(now + 0.009);
    });
  }
  function stopPlayback() {
    if (state.playing.length) {
      if (document.querySelector('#play-bed.playing,#play-song.playing'))
        text('arrange-status', '');
      text('compare-status', '');
      text('mix-status', '');
    }
    if (state.playing.length)
      state.position = Math.max(
        0,
        Math.min(duration(), state.playStart + context().currentTime - state.clock),
      );
    for (const entry of state.playing) {
      entry.source.onended = null;
      if (entry.preview) {
        auditionStop(entry.source, entry.gain);
        continue;
      }
      try {
        entry.source.stop();
      } catch {}
      entry.source.disconnect();
      entry.gain?.disconnect();
    }
    state.playing = [];
    if (document.querySelector('#recording-room .playing')) {
      announce('Stopped');
      text('compare', 'Compare original / enhanced');
    }
    if (document.querySelector('#stems .playing')) text('separation-status', 'Playback stopped.');
    document
      .querySelectorAll('#recording-room .playing')
      .forEach((el) => el.classList.remove('playing'));
    controls();
  }
  function duration() {
    if (state.melody && state.recording) return audio.MELODY_SECONDS;
    return state.instrument?.duration || state.voice?.duration || 0;
  }
  function updateTime() {
    if (state.recording)
      state.position = Math.max(0, Math.min(duration(), context().currentTime - state.captureAt));
    else if (state.playing.length)
      state.position = Math.max(
        0,
        Math.min(duration(), state.playStart + context().currentTime - state.clock),
      );
    $('position').value = String(state.position);
    text('time', fmt(state.position) + ' / ' + fmt(Math.round(duration())));
    if (!state.destroyed) requestAnimationFrame(updateTime);
  }
  function processAudio(options, x, channels) {
    return new Promise((resolve, reject) => {
      const src = resource(
          'process',
          !!options.arrange && !options.arrange.analyseOnly && !!choices[options.arrange.style],
        ),
        worker = new Worker(src);
      function finish() {
        worker.terminate();
        if (offline) URL.revokeObjectURL(src);
      }
      worker.onerror = (e) => {
        finish();
        reject(Error('Audio processing stopped. Try a shorter take.'));
      };
      worker.onmessage = ({ data }) => {
        finish();
        try {
          if (data.error) throw Error(data.error);
          if (options.arrange?.analyseOnly) {
            resolve({ info: data.info });
            return;
          }
          if (options.arrange) {
            const ctx = context(),
              buffer = ctx.createBuffer(1, data.music.length, ctx.sampleRate);
            buffer.copyToChannel(data.music, 0);
            resolve({ buffer, info: data.info });
            return;
          }
          const ctx = context(),
            b = ctx.createBuffer(data.length, data[0].length, ctx.sampleRate);
          data.forEach((y, i) => b.copyToChannel(y, i));
          resolve(b);
        } catch (e) {
          reject(e);
        }
      };
      worker.postMessage({ x, channels, rate: context().sampleRate, options }, [
        x.buffer,
        ...(channels || []).map((a) => a.buffer),
      ]);
    });
  }
  function invalidate(vocal = true) {
    if (vocal) state.enhanced = null;
    state.mix = null;
  }
  async function enhanced(status, active) {
    if (basic) return state.voice;
    if (!state.enhanced) {
      const config = {
        mode: state.preset,
        intensity: Number($('polish').value) / 100,
        breeze: $('breeze').checked,
      };
      if (state.preset === 'advanced') {
        for (const id of ['clean', 'pitch', 'clarity', ...effects])
          config[id] = Number($(id).value) / (id === 'shift' ? 1 : 100);
      }
      try {
        // The processor loads with the page, before a long recording or a lost connection.
        state.enhanced = window.NaturalVocalProcessor
          ? await window.NaturalVocalProcessor.enhanceTake(
              context(),
              state.voice,
              state.legacySound || config,
              (message) => text(status, message),
              active,
            )
          : await processAudio(state.legacySound || config, state.voice.getChannelData(0).slice());
      } catch {
        if (active && !active()) throw Error('Playback stopped.');
        if ($('raw-choice').hidden) {
          $('raw-choice').hidden = false;
          $('raw-vocal').checked = false;
        }
        throw Error(
          'Could not enhance this take. Save your original vocal. To mix without effects, select “Use my original voice in the mix”.',
        );
      }
    }
    return state.enhanced;
  }
  async function mix(active) {
    if (!state.mix) {
      const voice =
        !$('raw-choice').hidden && $('raw-vocal').checked
          ? state.voice
          : await enhanced('mix-status', active);
      text('mix-status', 'Mixing your tracks…');
      state.mix = await audio.renderMix(context(), state.instrument, voice, {
        ...options(),
        auto: !basic && $('master').checked,
        active,
      });
    }
    return state.mix;
  }
  // Only the speaker path is downmixed. Capture and WAV export never pass through it.
  function monitor(node) {
    node.channelInterpretation = 'speakers';
    node.channelCount = 1;
    node.channelCountMode = $('mono-monitor').checked ? 'explicit' : 'max';
  }
  $('mono-monitor').onchange = () => {
    for (const entry of state.playing) if (entry.gain) monitor(entry.gain);
  };
  function startAudio(buffer, id, gain = 1, from = 0) {
    if (state.playing.length) stopPlayback();
    const ctx = context(),
      source = ctx.createBufferSource(),
      level = ctx.createGain();
    source.buffer = buffer;
    monitor(level);
    source.connect(level).connect(ctx.destination);
    state.clock = ctx.currentTime;
    state.position = state.playStart = from;
    source.onended = () => {
      stopPlayback();
      state.position = 0;
      if (id.startsWith('stem-')) text('separation-status', 'Playback finished.');
    };
    state.playing = [{ source, gain: level, preview: true }];
    auditionStart(source, level, from, gain);
    $(id)?.classList.add('playing');
    announce('Playing · ' + (id.startsWith('stem-') ? id.split('-')[1] : $(id).textContent.trim()));
    if (id === 'original' || id === 'enhanced')
      text('compare', id === 'original' ? 'Switch to enhanced' : 'Switch to original');
    controls();
  }
  async function audition(id) {
    if ($(id).classList.contains('playing')) {
      stopPlayback();
      return;
    }
    const quick = ['play-bed', 'play-song'].includes(id);
    const comparing = ['original', 'enhanced'].includes(id);
    const switching = comparing && document.querySelector('#original.playing,#enhanced.playing');
    const current = claimAudio();
    const from = comparing && !switching ? 0 : state.position;
    const status = quick ? 'arrange-status' : comparing ? 'compare-status' : 'mix-status';
    await task(status, async () => {
      if (id === 'preview' || id === 'enhanced')
        text(comparing ? 'mix-status' : 'compare-status', '');
      await context().resume();
      text(
        status,
        ['preview', 'play-song'].includes(id) ? 'Preparing your mix…' : 'Preparing audio…',
      );
      const buffer =
        id === 'original'
          ? state.voice
          : id === 'enhanced'
            ? await enhanced(status, current)
            : ['preview', 'play-song'].includes(id)
              ? await mix(current)
              : state.instrument;
      await tailDone;
      if (!current()) return text(status, 'Playback stopped.');
      startAudio(
        buffer,
        id,
        ['listen', 'play-bed'].includes(id) ? options().musicGain : 1,
        quick || from >= buffer.duration - 0.05 ? 0 : from,
      );
      text(
        status,
        {
          original: 'Playing the untouched take.',
          enhanced: 'Playing the enhanced vocal.',
          'play-song': 'Playing with your voice.',
          'play-bed': 'Playing the instruments.',
          preview: 'Playing your natural recording.',
          listen: 'Playing the instrumental.',
        }[id],
      );
    });
  }
  async function task(status, fn) {
    if (state.busy || state.recording || state.starting) return;
    state.busy = true;
    controls();
    try {
      await fn();
    } catch (e) {
      if ($('now-playing').textContent === 'Preparing audio…') announce('Stopped');
      text(status, e.message || 'Unable to open audio. Try MP3 or WAV.');
    } finally {
      state.busy = false;
      controls();
    }
  }
  function cleanupCapture() {
    if (state.node) {
      state.node.port.onmessage = null;
      state.node.disconnect();
      state.node = null;
    }
    state.input?.disconnect();
    state.input = null;
    state.stream?.getTracks().forEach((t) => t.stop());
    state.stream = null;
    stopPlayback();
  }
  function finishCapture() {
    if (!state.recording) return;
    state.recording = false;
    cleanupCapture();
    announce('Stopped');
    if (state.captured > context().sampleRate / 2) {
      invalidate();
      if (state.captured === state.raw.length) {
        state.voice = state.raw;
      } else {
        state.voice = context().createBuffer(1, state.captured, context().sampleRate);
        state.voice.copyToChannel(state.raw.getChannelData(0).subarray(0, state.captured), 0);
      }
      draw('voice-wave', state.voice);
      freshMelody();
      text(
        'recording-status',
        state.micPeak < 0.001
          ? 'Almost no sound detected. Check your microphone before recording again.'
          : state.micPeak > 0.999
            ? 'Your voice reached the input limit. Try singing farther from the mic.'
            : 'Recording ready. Listen below or record again.',
      );
    } else {
      draw('voice-wave', state.voice);
      text('recording-status', 'The recording was too short. Please try again.');
    }
    state.raw = null;
    state.position = 0;
    controls();
  }
  async function record() {
    if ((!state.instrument && !state.melody) || !$('voice-consent').checked || !replaceVoice())
      return;
    const current = claimAudio();
    state.mix = null;
    state.enhanced = null;
    state.starting = true;
    controls();
    text('recording-status', 'Opening your microphone…');
    try {
      const ctx = context();
      await ctx.resume();
      if (!navigator.mediaDevices?.getUserMedia || !ctx.audioWorklet)
        throw Error('Microphone recording needs HTTPS and a current browser.');
      if (!state.worklet) {
        const src = resource('worklet');
        try {
          await ctx.audioWorklet.addModule(src);
          state.worklet = true;
        } finally {
          if (offline) URL.revokeObjectURL(src);
        }
      }
      if (!current()) return text('recording-status', 'Recording cancelled.');
      state.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
        video: false,
      });
      await ctx.resume();
      if (!current() || document.hidden) {
        cleanupCapture();
        return text('recording-status', 'Recording cancelled.');
      }
      state.input = ctx.createMediaStreamSource(state.stream);
      const startFrame = Math.ceil((ctx.currentTime + 0.25) * ctx.sampleRate),
        length = state.melody
          ? Math.round(audio.MELODY_SECONDS * ctx.sampleRate)
          : Math.min(state.instrument.length, Math.round(audio.MAX_SECONDS * ctx.sampleRate));
      state.signal = 0;
      state.micPeak = 0;
      $('meter').value = 0;
      draw('voice-wave');
      state.raw = ctx.createBuffer(1, length, ctx.sampleRate);
      state.captured = 0;
      state.captureAt = startFrame / ctx.sampleRate;
      state.recording = true;
      announce('Recording · microphone');
      state.position = 0;
      state.node = new AudioWorkletNode(ctx, 'lae-natural-capture', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        processorOptions: { startFrame, endFrame: startFrame + length },
      });
      state.node.port.onmessage = (event) => {
        if (!state.recording) return;
        const message = event.data;
        if (message.type === 'done') {
          finishCapture();
          return;
        }
        if (message.type === 'samples') {
          const offset = message.startFrame - startFrame;
          if (offset >= 0 && offset < length) {
            const chunk = message.samples.subarray(0, length - offset);
            state.raw.copyToChannel(chunk, 0, offset);
            let peak = 0;
            for (const value of chunk) peak = Math.max(peak, Math.abs(value));
            state.micPeak = Math.max(peak, state.micPeak);
            state.signal = Math.max(peak, 0.82 * state.signal);
            $('meter').value = Math.sqrt(state.signal);
            const canvas = $('voice-wave'),
              ctx = canvas.getContext('2d');
            ctx.fillStyle = '#85d7ca';
            const h = Math.min(canvas.height, Math.sqrt(peak) * canvas.height);
            ctx.fillRect(
              (offset * canvas.width) / length,
              (canvas.height - h) / 2,
              Math.max(1, (chunk.length * canvas.width) / length),
              h,
            );
            state.captured = Math.max(state.captured, offset + chunk.length);
          }
        }
      };
      state.input.connect(state.node).connect(ctx.destination);
      for (const track of state.stream.getAudioTracks())
        track.onended = () => {
          if (state.recording) state.node?.port.postMessage('stop');
        };
      if (!state.melody) {
        const source = ctx.createBufferSource(),
          gain = ctx.createGain();
        source.buffer = state.instrument;
        monitor(gain);
        gain.gain.value = options().musicGain;
        source.connect(gain).connect(ctx.destination);
        source.start(state.captureAt);
        state.playing = [{ source, gain }];
      }
      // No microphone monitoring: the raw capture is never sent to the speakers.
      text('recording-status', 'Recording… Use headphones and keep this page open.');
    } catch (error) {
      state.recording = false;
      state.raw = null;
      cleanupCapture();
      text(
        'recording-status',
        error.name === 'NotAllowedError'
          ? 'Microphone access was denied. Allow it in your browser and try again.'
          : error.message,
      );
    } finally {
      state.starting = false;
      if (!state.recording) announce('Stopped');
      controls();
    }
  }
  function replaceVoice() {
    return (
      !state.voice ||
      window.confirm('Replace this vocal take? Save it first if you want to keep it.')
    );
  }
  function clearTrack() {
    stopPlayback();
    invalidate();
    clearTimeout(state.poll);
    if (state.melody) applyMix(state.priorMix);
    if (state.legacySound) preset(state.preset);
    $('project-name').value = '';
    text('chords', '');
    text('analysis', '');
    state.melody = false;
    state.arrangement = null;
    $('arranger').hidden = $('solo-tip').hidden = $('raw-choice').hidden = true;
    state.epoch++;
    if (state.localKey) discard(state.localKey);
    Object.assign(state, {
      instrument: null,
      voice: null,
      source: null,
      job: null,
      position: 0,
      localKey: null,
      waiting: false,
    });
    draw('music-wave');
    draw('voice-wave');
    $('stems').replaceChildren();
    $('rights').checked = false;
    $('voice-consent').checked = false;
    $('separation').hidden = true;
    $('source-picker').hidden = false;
    $('current').hidden = true;
    $('library').hidden = !state.sources.length;
    for (const id of ['recording-status', 'separation-status', 'mix-status', 'compare-status'])
      text(id, '');
    controls();
  }
  function sourceTitle(title) {
    $('source-picker').hidden = true;
    $('current').hidden = false;
    $('library').hidden = true;
    text('source-title', title);
  }
  function install(buffer, title) {
    state.instrument = buffer;
    state.source = null;
    state.position = 0;
    invalidate();
    draw('music-wave', buffer);
    $('position').max = buffer.duration;
    sourceTitle(title);
    $('separation').hidden = true;
    controls();
    text('recording-status', 'Ready. Listen to the music or start recording.');
  }
  function validate(buffer, limit = state.melody ? audio.MELODY_SECONDS : audio.MAX_SECONDS) {
    if (buffer.duration > limit || buffer.duration < 1)
      throw Error('Choose a recording from 1 second to ' + limit / 60 + ' minutes long.');
    if (buffer.numberOfChannels > 2) throw Error('Choose mono or stereo audio.');
    return buffer;
  }
  async function pcmWave(blob, limit) {
    const head = new DataView(await blob.slice(0, 4096).arrayBuffer());
    if (
      head.byteLength < 44 ||
      head.getUint32(0) !== 0x52494646 ||
      head.getUint32(8) !== 0x57415645
    )
      return;
    let rate, channels;
    for (let at = 12; at + 8 <= head.byteLength; ) {
      const id = head.getUint32(at),
        size = head.getUint32(at + 4, true);
      at += 8;
      if (id === 0x666d7420) {
        if (
          size < 16 ||
          at + 16 > head.byteLength ||
          head.getUint16(at, true) !== 1 ||
          head.getUint16(at + 14, true) !== 16
        )
          return;
        rate = head.getUint32(at + 4, true);
        channels = head.getUint16(at + 2, true);
      }
      if (
        id === 0x64617461 &&
        rate === context().sampleRate &&
        (channels === 1 || channels === 2)
      ) {
        const length = size / (channels * 2);
        if (!Number.isInteger(length) || at + size > blob.size) return;
        validate({ duration: length / rate, numberOfChannels: channels }, limit);
        const buffer = context().createBuffer(channels, length, rate);
        const out = Array.from({ length: channels }, (_, i) => buffer.getChannelData(i));
        const step = 262144;
        for (let pos = 0; pos < length; pos += step) {
          const start = at + pos * channels * 2;
          const block = new DataView(
            await blob.slice(start, Math.min(at + size, start + step * channels * 2)).arrayBuffer(),
          );
          const n = block.byteLength / (channels * 2);
          for (let c = 0; c < channels; c++)
            for (let i = 0; i < n; i++)
              out[c][pos + i] = block.getInt16(2 * (i * channels + c), true) / 32768;
        }
        return buffer;
      }
      at += size + (size % 2);
    }
  }
  async function decode(blob, limit) {
    if (!blob.size || blob.size > 250 * 1024 * 1024)
      throw Error('Choose an audio file up to 250 MB.');
    const pcm = await pcmWave(blob, limit);
    if (pcm) return pcm;
    let buffer;
    try {
      buffer = await context().decodeAudioData(await blob.arrayBuffer());
    } catch {
      throw Error('This browser cannot open that audio. Try MP3 or WAV.');
    }
    return validate(buffer, limit);
  }
  function showMode(full) {
    state.mode = full ? 'full' : 'basic';
    $('basic').setAttribute('aria-pressed', !full);
    $('full').setAttribute('aria-pressed', full);
    text(
      'mode-detail',
      full
        ? 'Vocals, drums, bass, piano, other and the full backing track.'
        : 'Vocals and instrumental.',
    );
  }
  function separationOptions() {
    $('separation').hidden = false;
    $('modes').hidden = !state.local;
    $('storage-note').hidden = !state.local;
    if (!state.local && !state.paid)
      text(
        'separation-status',
        'Separation is awaiting authorization. You can still choose an instrumental.',
      );
    controls();
  }
  async function chooseFile(input) {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    const vocal = input.id === 'take';
    if (vocal && !replaceVoice()) return;
    stopPlayback();
    const status = vocal ? 'recording-status' : 'separation-status';
    await task(status, async () => {
      text(status, 'Opening audio…');
      const buffer = await decode(file);
      if (vocal) {
        if (!state.melody && buffer.duration > state.instrument.duration + 0.1)
          throw Error('Choose a vocal no longer than the backing track.');
        const mono =
          buffer.numberOfChannels === 1
            ? buffer
            : context().createBuffer(1, buffer.length, buffer.sampleRate);
        const out = mono.getChannelData(0),
          a = buffer.getChannelData(0),
          b = buffer.getChannelData(buffer.numberOfChannels - 1);
        if (mono !== buffer) for (let i = 0; i < out.length; i++) out[i] = (a[i] + b[i]) * 0.5;
        state.voice = mono;
        invalidate();
        state.position = 0;
        draw('voice-wave', mono);
        freshMelody(file.name);
        text(status, 'Vocal imported. Your original is preserved.');
        return;
      }
      clearTrack();
      if (state.kind === 'bed') install(buffer, file.name);
      else {
        state.source = { file, buffer };
        sourceTitle(file.name);
        separationOptions();
        text(
          'separation-status',
          fmt(Math.round(buffer.duration)) + ' · Choose Basic or Full and confirm permission.',
        );
      }
    });
  }
  async function local(action, key, params = {}) {
    const { headers, ...rest } = params;
    const r = await fetch('/api/recording/local/' + action, {
      ...rest,
      headers: { 'X-Studio-Client': 'recording', 'X-Studio-Job': key || '', ...headers },
    });
    if (!r.ok) {
      const msg = await r.json().catch(() => ({}));
      const err = Error(msg.error || 'Separation interrupted. Please reconnect.');
      err.retryable = r.status >= 500 || r.status === 408 || r.status === 429;
      throw err;
    }
    if (r.headers.get('content-type')?.includes('audio/')) return r;
    return r.json();
  }
  async function retryRead(fn, signal) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fn();
      } catch (e) {
        if (signal?.aborted || e.retryable === false || attempt >= 3) throw e;
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
        signal?.throwIfAborted();
      }
    }
  }
  // Keep individual responses small for phone browsers and preview proxies.
  async function stemFile(label, key, signal, status) {
    const pieces = [],
      step = 4 * 1024 * 1024;
    let position = 0,
      total;
    do {
      const part = await retryRead(async () => {
        const response = await local(label, key, {
          signal,
          headers: { Range: 'bytes=' + position + '-' + (position + step - 1) },
        });
        const blob = await response.blob();
        if (response.status === 200 && !position && blob.size) {
          total = blob.size;
          return blob;
        }
        const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('Content-Range'));
        if (
          !range ||
          +range[1] !== position ||
          +range[2] + 1 !== position + blob.size ||
          !blob.size ||
          (total && total !== +range[3]) ||
          +range[3] > 44100 * 4 * audio.MAX_SECONDS + 44
        )
          throw Error('Incomplete track. Please try again.');
        total = +range[3];
        return blob;
      }, signal);
      pieces.push(part);
      position += part.size;
      status('Loading ' + label + ' · ' + Math.round((position * 100) / total) + '%');
    } while (position < total);
    return new Blob(pieces, { type: 'audio/wav' });
  }
  async function sendBlock(key, pcm, at, signal) {
    let attempted = false;
    await retryRead(async () => {
      if (attempted) {
        const { bytes } = await local('status', key, { signal });
        if (bytes === at + pcm.byteLength) return;
        if (bytes !== at) throw Error('Upload out of sequence. Try again.');
      }
      attempted = true;
      await local('chunk', key, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/octet-stream', 'X-Studio-Offset': String(at) },
        body: pcm,
      });
    }, signal);
  }
  function discard(key) {
    local('discard', key, { method: 'POST' }).catch(() => {});
  }
  function addStem(label, key) {
    const row = document.createElement('div');
    row.className = 'stem';
    row.append(label);
    for (const action of ['Play', 'Save WAV']) {
      const b = document.createElement('button');
      b.textContent = action;
      b.setAttribute('aria-label', action + ' ' + label);
      b.id = 'stem-' + label + '-' + action.split(' ')[0];
      b.onclick = () =>
        task('separation-status', async () => {
          if (b.classList.contains('playing')) {
            stopPlayback();
            text('separation-status', 'Playback stopped.');
            return;
          }
          const current = action === 'Play' ? claimAudio() : null;
          stopPlayback();
          await context().resume();
          await tailDone;
          if (current && !current()) return text('separation-status', 'Playback stopped.');
          text('separation-status', 'Opening ' + label + '…');
          if (action === 'Play' && label === 'instrumental') {
            startAudio(state.instrument, b.id);
            text('separation-status', 'Playing the instrumental.');
            return;
          }
          const data = await stemFile(label, key, undefined, (m) => text('separation-status', m));
          if (action === 'Play') {
            const buffer = await decode(data);
            if (!current()) return text('separation-status', 'Playback stopped.');
            startAudio(buffer, b.id);
          } else saveBlob(data, 'LAE-MUSIC-' + label + '.wav');
          text('separation-status', label + ' · ' + (action === 'Play' ? 'Playing' : 'WAV ready'));
        });
      row.append(b);
    }
    $('stems').append(row);
  }
  async function uploadSong(signal, status, remember, song = state.source, mode = state.mode) {
    let buffer = song?.buffer;
    if (song && !buffer) buffer = await decode(song.file, audio.MAX_SECONDS);
    if (!buffer) {
      const response = await fetch(
        '/api/music/sonic/output?' +
          new URLSearchParams({ task: $('generation').value, clip: $('song').value }),
        { signal },
      );
      if (!response.ok)
        throw Error('Unable to open this Studio song. Try importing your saved file.');
      buffer = await decode(await response.blob());
    }
    if (buffer.sampleRate !== 44100) {
      const offlineCtx = new OfflineAudioContext(2, Math.round(44100 * buffer.duration), 44100),
        source = offlineCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(offlineCtx.destination);
      source.start();
      buffer = await offlineCtx.startRendering();
    }
    const begin = mode === 'isolate' ? song.offset * 44100 : 0;
    if (!Number.isSafeInteger(begin) || begin < 0 || begin + 44100 > buffer.length)
      throw Error('Choose a start time with at least one second left in your song.');
    const end = mode === 'isolate' ? begin + 8 * 44100 : buffer.length;
    const a = buffer.getChannelData(0).subarray(begin, end),
      b = buffer.getChannelData(buffer.numberOfChannels - 1).subarray(begin, end);
    // Decoders and sample-rate converters can return floats outside the PCM range.
    // Link both channels for the entire selection to preserve the image across uploads.
    let peak = 0;
    for (let i = 0; i < a.length; i++)
      peak = Math.max(peak, Math.abs(a[i]), Math.abs(b[i]));
    if (!Number.isFinite(peak)) throw Error('This recording contains invalid audio.');
    const scale = peak > 1 ? (32767 * 0.94) / peak : 32767;
    signal?.throwIfAborted?.();
    const init = await local('start', null, {
      method: 'POST',
      signal,
      headers: {
        'X-Studio-Size': String(a.length * 4),
        'X-Studio-Mode': mode,
        'X-Studio-Rights': 'confirmed',
      },
    });
    const key = init.key;
    remember(key);
    const block = 262144;
    for (let start = 0; start < a.length; start += block) {
      const n = Math.min(block, a.length - start),
        pcm = new Int16Array(n * 2);
      for (let i = 0; i < n; i++) {
        pcm[2 * i] = Math.round(scale * a[start + i]);
        pcm[2 * i + 1] = Math.round(scale * b[start + i]);
      }
      status('Sending to private processor · ' + Math.round((start * 100) / a.length) + '%');
      await sendBlock(key, pcm, start * 4, signal);
    }
    if (song) song.buffer = null;
    status('Separating tracks…');
  }
  async function split() {
    const ac = new AbortController(),
      signal = ac.signal;
    state.abort = ac;
    state.separating = true;
    controls();
    const status = (m) => text('separation-status', m);
    let key;
    try {
      status('Preparing song…');
      await uploadSong(signal, status, (id) => {
        key = id;
      });
      for (;;) {
        await new Promise((r) => setTimeout(r, 1250));
        const data = await retryRead(() => local('status', key, { signal }), signal);
        if (data.state === 'failed')
          throw Error('The processor could not separate this file. Your song is unchanged.');
        if (data.state === 'ready') {
          const bed = await decode(await stemFile('instrumental', key, signal, status));
          if (signal.aborted) throw Error('Cancelled');
          const name = state.source
            ? $('source-title').textContent
            : $('song').selectedOptions[0].textContent;
          install(bed, name);
          state.localKey = key;
          for (const label of data.tracks) addStem(label, key);
          status('Backing track loaded. Save individual tracks within 30 minutes.');
          break;
        }
        status('Separating tracks · ' + data.progress + '% · Keep this page open.');
      }
    } catch (e) {
      if (key) discard(key);
      status(signal.aborted ? 'Separation cancelled.' : e.message);
    } finally {
      state.separating = false;
      state.abort = null;
      controls();
    }
  }
  async function importInstrument(job, epoch) {
    state.busy = true;
    controls();
    text('separation-status', 'Adding the instrumental to your timeline…');
    try {
      const response = await fetch(job.instrumental, { credentials: 'same-origin' });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw Error(error.error || 'The instrumental could not be loaded.');
      }
      const decoded = await context().decodeAudioData(await response.arrayBuffer());
      if (epoch !== state.epoch) return;
      if (decoded.duration > audio.MAX_SECONDS)
        throw Error(
          'This recording test supports songs up to ten minutes. Your original song is unchanged.',
        );
      install(decoded, $('song').selectedOptions[0].textContent);
      text('separation-status', 'Instrumental added to your timeline.');
      text('recording-status', 'Ready. Confirm your voice consent, then record.');
    } catch (error) {
      text('separation-status', error.message);
    } finally {
      state.busy = false;
      controls();
    }
  }
  async function followJob(job, epoch) {
    if (epoch !== state.epoch) return;
    state.job = job;
    const waiting = ['pending', 'running', 'submitting'].includes(job.status);
    state.waiting = waiting;
    controls();
    if (job.status === 'succeeded') {
      await importInstrument(job, epoch);
      return;
    }
    text(
      'separation-status',
      job.message ||
        (waiting
          ? 'Separating your song… You can return to this request later.'
          : 'This separation needs review.'),
    );
    if (waiting)
      state.poll = setTimeout(async () => {
        try {
          await followJob(await request('/api/recording/jobs/' + job.id), epoch);
        } catch (error) {
          if (epoch === state.epoch) {
            state.waiting = false;
            controls();
            text(
              'separation-status',
              error.message + ' Reload this page to resume the same request.',
            );
          }
        }
      }, 20000);
  }
  async function chooseSong() {
    clearTrack();
    const existing =
      !state.local &&
      state.jobs.find(
        (j) => j.source_task_id === $('generation').value && j.clip_id === $('song').value,
      );
    if (existing) await followJob(existing, state.epoch);
    else if ($('song').value) separationOptions();
    controls();
  }
  async function chooseGeneration() {
    clearTrack();
    $('song').replaceChildren(new Option('Choose a song', ''));
    if (!$('generation').value) return;
    state.busy = true;
    controls();
    try {
      const result = await request(
        '/api/recording/songs?task=' + encodeURIComponent($('generation').value),
      );
      for (const song of result.songs) $('song').add(new Option(song.title, song.clip_id));
    } catch (error) {
      text('separation-status', error.message);
    } finally {
      state.busy = false;
      controls();
    }
  }
  async function separate() {
    state.busy = true;
    controls();
    text('separation-status', 'Submitting your separation request…');
    try {
      const job = await request('/api/recording/separate', {
        source_task_id: $('generation').value,
        clip_id: $('song').value,
        rightsConfirmed: $('rights').checked,
      });
      state.jobs = [job, ...state.jobs.filter((j) => j.id !== job.id)];
      await followJob(job, state.epoch);
    } catch (error) {
      text(
        'separation-status',
        error.message + ' Reload to check this request before trying again.',
      );
    } finally {
      state.busy = false;
      controls();
    }
  }
  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob),
      link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function save(kind) {
    stopPlayback();
    return task('mix-status', async () => {
      text('mix-status', 'Preparing WAV…');
      const buffer =
        kind === 'backing'
          ? state.instrument
          : kind === 'mix'
            ? await mix()
            : kind === 'enhanced'
              ? await enhanced('mix-status')
              : state.voice;
      const file =
        kind === 'backing'
          ? 'instrumental'
          : kind === 'mix'
            ? 'my-recording'
            : kind === 'enhanced'
              ? 'enhanced-voice'
              : 'my-natural-voice';
      const wav = await audio.wavBlob(buffer, (percent) =>
        text('mix-status', 'Preparing WAV · ' + percent + '%'),
      );
      saveBlob(wav, 'LAE-MUSIC-' + file + '.wav');
      text('mix-status', 'WAV ready. Check your downloads or save it to Files.');
    });
  }
  const intensityHint = $('polish-tip').textContent;
  function preset(key) {
    state.legacySound = null;
    text('polish-tip', intensityHint);
    stopPlayback();
    invalidate();
    state.preset = key;
    for (const name of ['natural', 'studio', 'advanced'])
      $(name).setAttribute('aria-pressed', name === key);
    $('tweaks').hidden = key !== 'advanced';
    text(
      'preset-info',
      {
        natural: 'Gentle cleanup and light tuning on held notes. Your phrasing stays intact.',
        studio:
          'Smooth loud notes, soften sharp sounds and add warmth, clarity and a little room sound.',
        advanced:
          'Shape your tone and add optional effects. Pitch shift and harmony use your own voice.',
      }[key],
    );
  }
  const partInputs = Array.from($('parts').querySelectorAll('input'));
  const mixFields = [
    'clean',
    'pitch',
    'clarity',
    'music-volume',
    'voice-volume',
    'offset',
    'master',
    'raw-vocal',
    'polish',
    'breeze',
    ...effects,
  ];
  function getMix() {
    return {
      preset: state.preset,
      legacySound: state.legacySound,
      values: mixFields.map((id) => ($(id).type === 'checkbox' ? $(id).checked : $(id).value)),
    };
  }
  function applyMix(mix) {
    preset(mix.preset || 'studio');
    const legacy = mix.values.length <= 10;
    mixFields.forEach((id, i) => {
      if ($(id).type === 'checkbox') $(id).checked = mix.values[i] ?? false;
      else
        $(id).value =
          legacy && id === 'polish' ? $(id).defaultValue : (mix.values[i] ?? $(id).defaultValue);
      $(id).oninput();
    });
    // An older saved mix keeps its original processor until a vocal control changes.
    if (legacy) {
      const saved =
        mix.preset === 'natural'
          ? [16, 0, 12]
          : mix.preset === 'studio'
            ? [55, 35, 60]
            : mix.values;
      state.legacySound = {
        clean: saved[0] / 100,
        pitch: saved[1] / 100,
        clarity: saved[2] / 100,
        polish: (mix.values[8] || 0) / 100,
        breeze: !!mix.values[9],
      };
    } else state.legacySound = mix.legacySound;
    if (state.legacySound) {
      text(
        'polish-tip',
        'Using your saved vocal sound. Choose a mode or adjust the vocal controls to switch to the new processing.',
      );
      text('compare-status', '');
    }
  }
  function setParts(parts) {
    for (const input of partInputs) input.checked = parts.includes(input.value);
  }
  const choices = {
    pentecostal: {
      parts: ['keys', 'organ', 'bass', 'drums', 'talking', 'shekere', 'brass', 'electric'],
      note: 'Live-band feel with punchy bass, organ accents and brass responses.',
    },
    highlife: {
      parts: ['acoustic', 'electric', 'bass', 'drums', 'ogene', 'ekwe', 'udu', 'shekere', 'organ'],
      note: 'Interlocking lead and rhythm guitars with moving bass and bell accents.',
    },
    worship: {
      parts: ['keys', 'strings', 'pad', 'bass', 'acoustic', 'drums'],
      note: 'Spacious piano, warm strings and an acoustic guitar that answers each phrase.',
    },
  };
  const sections = ['intro', 'verse', 'chorus', 'break', 'build', 'climax', 'ending'];
  function marker(time = 0, role = 'verse') {
    const row = document.createElement('div'),
      sec = document.createElement('input'),
      choice = document.createElement('select'),
      remove = document.createElement('button');
    row.className = 'marker';
    Object.assign(sec, { type: 'number', min: '0', step: '0.01', value: String(time) });
    sec.setAttribute('aria-label', 'Section start in seconds');
    choice.setAttribute('aria-label', 'Section type');
    sections.forEach((n) => choice.add(new Option(n[0].toUpperCase() + n.slice(1), n)));
    choice.value = role;
    remove.textContent = 'Remove';
    remove.onclick = () => {
      row.remove();
      resetReading();
    };
    row.append(sec, choice, remove);
    $('markers').append(row);
  }
  function resetReading() {
    state.overrides = {};
    state.reading = null;
    $('song-map').hidden = true;
    text('reading', '');
  }
  function selectStyle() {
    const config = choices[$('style').value];
    $('gospel-panel').hidden = $('meter-choice').hidden = $('sample-note').hidden = !config;
    text('style-note', config?.note || '');
    for (const input of partInputs) {
      const common = ['lead', 'drums', 'bass', 'strings', 'keys'].includes(input.value);
      input.closest('label').hidden =
        !common && (config ? input.value === 'guitar' : input.value !== 'guitar');
    }
  }
  function resetSong() {
    $('markers').replaceChildren();
    $('signature').value = $('downbeat').value = $('tempo').value = $('key').value = '';
    resetReading();
    selectStyle();
  }
  function showReading(info) {
    if (!info.meter) return;
    state.reading = info;
    $('song-map').hidden = false;
    text(
      'reading',
      info.key +
        ' · ' +
        info.bpm +
        ' BPM · ' +
        info.meter +
        ' · First strong beat near ' +
        info.firstBeat.toFixed(2) +
        ' s' +
        (info.uncertain ? ' · The beat or meter is uncertain. Check it below.' : ''),
    );
    $('phrases').replaceChildren();
    for (const s of info.sections) {
      const el = document.createElement('span');
      el.textContent = fmt(s.start) + ' ' + s.role;
      $('phrases').append(el);
    }
    $('bar').replaceChildren();
    info.chords.forEach((c, i) =>
      $('bar').add(new Option(c.start.toFixed(2) + ' s · ' + c.name, String(i))),
    );
    $('bar').onchange();
  }
  $('bar').onchange = () => ($('new-chord').value = state.overrides[$('bar').value] || '');
  for (const suffix of ['', 'm'])
    for (const name of 'C Db D Eb E F Gb G Ab A Bb B'.split(' '))
      $('new-chord').add(new Option(name + suffix, name + suffix));
  $('new-chord').onchange = () => {
    state.overrides[$('bar').value] = $('new-chord').value;
  };
  $('add-section').onclick = () => {
    marker(Number(state.position.toFixed(2)));
    resetReading();
  };
  $('reset-beat').onclick = () => {
    resetSong();
    text('arrange-status', 'Automatic detection restored. Generate again to apply it.');
  };
  $('analyse').onclick = () =>
    task('reading', async () => {
      stopPlayback();
      const config = settings();
      text('reading', 'Checking your singing…');
      const { info } = await processAudio(
        { arrange: { ...config, analyseOnly: true } },
        state.voice.getChannelData(0).slice(),
      );
      showReading(info);
    });
  function defaultParts() {
    selectStyle();
    $('tempo').min = choices[$('style').value] ? 40 : 50;
    $('tempo').max = choices[$('style').value] ? 200 : 180;
    if (choices[$('style').value]) return setParts(choices[$('style').value].parts);
    setParts(
      {
        gospel: ['keys', 'strings', 'bass', 'drums', 'lead'],
        praise: ['keys', 'guitar', 'bass', 'drums'],
        acoustic: ['guitar', 'strings', 'bass'],
        reggae: ['keys', 'bass', 'drums'],
      }[$('style').value],
    );
  }
  for (const mode of ['major', 'minor'])
    for (const note of 'C Db D Eb E F Gb G Ab A Bb B'.split(' ')) {
      $('key').add(new Option(note + ' ' + mode, String($('key').options.length - 1)));
    }
  function beginMelody() {
    clearTrack();
    state.priorMix = getMix();
    state.melody = true;
    $('solo-tip').hidden = $('raw-choice').hidden = false;
    sourceTitle('Start with your voice');
    $('style').value = 'pentecostal';
    resetSong();

    $('key').value = $('tempo').value = '';
    defaultParts();
    $('raw-vocal').checked = true;
    $('offset').value = '0';
    $('offset').oninput();
    preset('natural');
    $('position').max = audio.MELODY_SECONDS;
    text('recording-status', 'Record or import a solo vocal to choose your instruments.');
    controls();
  }
  function freshMelody(name) {
    if (!state.melody) return;
    resetSong();
    state.instrument = state.arrangement = null;
    $('solo-tip').hidden = true;
    $('position').max = state.voice.duration;
    draw('music-wave');
    $('project-name').value = (name || '').replace(/\.[^.]+$/, '').slice(0, 80);
    sourceTitle('Your vocal melody');
    $('arranger').hidden = false;
    $('arranged').hidden = true;
    text('project-status', '');
    text('arrange-status', '');
  }
  function arrangementReady(buffer, settings, info) {
    state.arrangement = { settings, info };
    showReading(info);
    $('solo-tip').hidden = true;
    install(buffer, $('style').selectedOptions[0].text + ' · ' + info.key);
    text('recording-status', 'Your vocal is ready. Recording again will replace this take.');
    $('arranger').hidden = $('arranged').hidden = false;
    text(
      'analysis',
      (settings.key === null || settings.bpm === null ? 'Estimate · ' : '') +
        info.key +
        ' · ' +
        info.bpm +
        ' BPM · ' +
        info.count +
        ' notes',
    );
    text('chords', info.chords.map((c) => c.name).join('  ›  '));
    text(
      'arrange-status',
      info.uncertain
        ? 'Check the estimated beat and key by ear. You can correct them above.'
        : 'Ready. Listen to the instruments alone or with your voice.',
    );
    text('project-status', '');
  }
  function settings() {
    const gospel = !!choices[$('style').value];
    for (const el of $('arranger').querySelectorAll('input[type=number]'))
      if (!el.validity.valid) throw Error('Check the tempo and start times.');
    const edits = Array.from($('markers').children, (row) => ({
      time: row.querySelector('input').valueAsNumber,
      role: row.querySelector('select').value,
    }));
    return {
      ...(gospel
        ? {
            meter: $('signature').value || null,
            downbeat: $('downbeat').value ? Number($('downbeat').value) : null,
            edits,
            overrides: { ...state.overrides },
          }
        : {}),
      style: $('style').value,
      parts: partInputs.filter((i) => i.checked).map((i) => i.value),
      bpm: $('tempo').value ? Number($('tempo').value) : null,
      key: $('key').value ? Number($('key').value) : null,
    };
  }
  $('melody').onclick = beginMelody;
  $('arranger').onchange = (e) => {
    if (['project-name', 'bar'].includes(e.target.id)) return;
    if (
      ['key', 'tempo', 'signature', 'downbeat', 'style'].includes(e.target.id) ||
      e.target.closest('#markers')
    )
      resetReading();
    if (e.target.id === 'style') defaultParts();
    if (state.arrangement)
      text(
        'arrange-status',
        'Generate again to hear these changes. Your current track stays available until then.',
      );
  };
  $('arrange').onclick = () =>
    task('arrange-status', async () => {
      stopPlayback();
      if (!$('tempo').validity.valid)
        throw Error(
          'Enter a whole tempo from ' +
            $('tempo').min +
            ' to ' +
            $('tempo').max +
            ' BPM or leave it blank.',
        );
      const config = settings();
      text('arrange-status', 'Listening for notes and rhythm, then arranging your instruments…');
      const { buffer, info } = await processAudio(
        { arrange: config },
        state.voice.getChannelData(0).slice(),
      );
      arrangementReady(buffer, config, info);
    });

  // Only save after an explicit click. Index titles separately from large
  // waveforms so opening history never reads every song into memory.
  async function historyStore(mode, run) {
    let db;
    try {
      db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('lae-melodies-' + document.body.dataset.owner, 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore('songs');
          req.result.createObjectStore('titles');
        };
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve(req.result);
      });
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(['songs', 'titles'], mode);
        tx.onabort = () => reject(tx.error);
        const request = run(tx.objectStore('songs'), tx.objectStore('titles'));
        tx.oncomplete = () => resolve(request?.result);
      });
    } catch {
      throw Error(
        'Device storage unavailable or full. Download your WAV and check browser storage.',
      );
    } finally {
      db?.close();
    }
  }
  $('save-project').onclick = () =>
    task('project-status', async () => {
      const title = $('project-name').value.trim() || 'My song';
      const date = Date.now(),
        id = crypto.randomUUID();
      text('project-status', 'Saving on this device…');
      const song = {
        title,
        rate: state.voice.sampleRate,
        voice: state.voice.getChannelData(0),
        music: state.instrument.getChannelData(0),
        mix: getMix(),
        ...state.arrangement,
      };
      await historyStore('readwrite', (songs, titles) => {
        songs.add(song, id);
        titles.add({ id, title, date }, id);
      });
      text('project-status', 'Saved. Open Melody history at the top of the Studio to return.');
    });
  async function restoreTrack(samples, rate) {
    const ctx = context(),
      buffer = ctx.createBuffer(1, samples.length, rate);
    buffer.copyToChannel(samples, 0);
    if (rate === ctx.sampleRate) return buffer;
    const off = new OfflineAudioContext(
      1,
      Math.round(buffer.duration * ctx.sampleRate),
      ctx.sampleRate,
    );
    const src = off.createBufferSource();
    src.buffer = buffer;
    src.connect(off.destination);
    src.start();
    return off.startRendering();
  }
  async function reopen(id) {
    if (!replaceVoice()) return;
    const song = await historyStore('readonly', (songs) => songs.get(id));
    if (!song) throw Error('This song was removed. Reopen Melody history.');
    const voice = await restoreTrack(song.voice, song.rate);
    const music = await restoreTrack(song.music, song.rate);
    beginMelody();
    state.voice = voice;
    draw('voice-wave', voice);
    if (!choices[song.settings.style])
      $('style').querySelector('optgroup:last-child').hidden = false;
    $('style').value = song.settings.style;
    selectStyle();
    setParts(song.settings.parts);
    $('signature').value = song.settings.meter || '';
    $('downbeat').value = song.settings.downbeat ?? '';
    for (const item of song.settings.edits || []) marker(item.time, item.role);
    state.overrides = { ...song.settings.overrides };
    $('key').value = song.settings.key ?? '';
    $('tempo').value = song.settings.bpm ?? '';
    $('project-name').value = song.title;
    applyMix(song.mix);
    arrangementReady(music, song.settings, song.info);
    $('history').close();
  }
  async function listSongs() {
    const saved = await historyStore('readonly', (_, titles) => titles.getAll());
    $('projects').replaceChildren();
    text(
      'history-status',
      saved.length ? '' : 'No saved melodies yet. Generate instruments and save a song here.',
    );
    for (const item of saved.sort((a, b) => b.date - a.date)) {
      const div = document.createElement('div'),
        name = document.createElement('span');
      div.className = 'stem';
      name.textContent = item.title + ' · ' + new Date(item.date).toLocaleString();
      div.append(name);
      for (const action of ['Open', 'Delete']) {
        const button = document.createElement('button');
        button.textContent = action;
        button.setAttribute('aria-label', action + ' ' + item.title);
        button.onclick = () =>
          task('history-status', async () => {
            if (action === 'Open') return reopen(item.id);
            if (!window.confirm('Delete this saved copy of “' + item.title + '” from this device?'))
              return;
            await historyStore('readwrite', (songs, titles) => {
              songs.delete(item.id);
              titles.delete(item.id);
            });
            await listSongs();
          });
        div.append(button);
      }
      $('projects').append(div);
    }
  }
  $('history-open').onclick = () => {
    stopPlayback();
    $('history').showModal();
    task('history-status', listSongs);
  };
  $('history-close').onclick = () => $('history').close();
  $('history').onclose = () => $('projects').replaceChildren();
  $('history').oncancel = (e) => {
    if (state.busy) e.preventDefault();
  };
  $('help').onclick = () => {
    const professional = !basic && (document.body.classList.contains('multimode') || !$('podcast-room').hidden);
    window.open('/studio/how-to/' + (professional ? 'professional' : 'basic'), '_blank', 'noopener');
  };
  $('close-guide').onclick = () => $('guide').close();
  $('pick-bed').onclick = () => {
    state.kind = 'bed';
    $('file').click();
  };
  $('pick-song').onclick = () => {
    state.kind = 'song';
    $('file').click();
  };
  $('import').onclick = () => $('take').click();
  for (const id of ['file', 'take']) $(id).onchange = () => chooseFile($(id));
  $('change').onclick = () => {
    if (replaceVoice()) {
      clearTrack();
      $('generation').value = '';
      $('song').replaceChildren(new Option('Choose a song', ''));
      controls();
    }
  };
  $('demo').onclick = () =>
    task('separation-status', async () => {
      clearTrack();
      await context().resume();
      install(window.practiceTrack(context()), 'Sunday Keys · Practice track');
    });
  $('generation').onchange = chooseGeneration;
  $('song').onchange = chooseSong;
  $('basic').onclick = () => showMode(false);
  $('full').onclick = () => showMode(true);
  $('separate').onclick = () => (state.local ? task('separation-status', split) : separate());
  $('cancel').onclick = () => state.abort?.abort();
  for (const id of ['rights', 'voice-consent']) $(id).onchange = controls;
  $('record').onclick = record;
  $('compare').onclick = () =>
    audition($('enhanced').classList.contains('playing') ? 'original' : 'enhanced');
  $('delete-take').onclick = () => {
    if (
      !state.voice ||
      !confirm(
        state.melody
          ? 'Delete this take and its generated arrangement? Saved versions will stay on this device.'
          : 'Delete this vocal take? Your backing track and saved projects will stay.',
      )
    )
      return;
    stopAll();
    if (state.melody) return beginMelody();
    state.voice = null;
    state.position = 0;
    invalidate();
    draw('voice-wave');
    $('raw-choice').hidden = true;
    $('raw-vocal').checked = false;
    text('recording-status', 'Take deleted. Record or import another vocal.');
    text('compare-status', '');
    text('mix-status', '');
    controls();
  };
  for (const id of ['listen', 'preview', 'original', 'enhanced', 'play-bed', 'play-song'])
    $(id).onclick = () => audition(id);
  $('stop').onclick = () => {
    if (state.recording) {
      state.node?.port.postMessage('stop');
      return;
    }
    stopPlayback();
    text('mix-status', '');
    text('compare-status', '');
  };
  $('position').oninput = () => {
    stopPlayback();
    state.position = Number($('position').value);
  };
  for (const id of ['natural', 'studio', 'advanced']) $(id).onclick = () => preset(id);
  for (const id of [
    'music-volume',
    'voice-volume',
    'offset',
    'clean',
    'pitch',
    'clarity',
    'master',
    'raw-vocal',
    'polish',
    'breeze',
    ...effects,
  ])
    $(id).oninput = () => {
      stopPlayback();
      const vocal = ['clean', 'pitch', 'clarity', 'polish', 'breeze', ...effects].includes(id);
      if (vocal && state.legacySound) preset(state.preset);
      invalidate(vocal);
      if ((id === 'polish' || id === 'breeze') && state.voice) {
        text('compare-status', 'Tap Enhanced to hear your changes.');
      }
      if ($(id).type !== 'checkbox')
        text(
          id + '-label',
          $(id).value + (id === 'offset' ? ' ms' : id === 'shift' ? ' semitones' : '%'),
        );
    };
  for (const id of ['voice', 'enhanced', 'mix', 'backing'])
    $('save-' + id).onclick = () => save(id);
  window.addEventListener('beforeunload', (event) => {
    if (state.recording || state.voice) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  window.addEventListener('pagehide', () => {
    state.destroyed = true;
    transportId++;
    channel?.close();
    clearTimeout(state.poll);
    state.abort?.abort();
    cleanupCapture();
    state.context?.close();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload();
  });
  async function init() {
    controls();
    requestAnimationFrame(updateTime);
    try {
      const info = offline ? { sources: [], jobs: [] } : await request('/api/recording/session');
      state.local = !!info.local_separation;
      $('stem-examples').hidden = !info.stem_examples;
      $('stem-isolate').hidden = !state.local || !info.bs_preview;
      state.paid = !state.local && info.paid_separation_enabled === true;
      state.sources = info.sources;
      state.jobs = info.jobs;
      $('library').hidden = !state.sources.length || !!state.instrument || state.melody;
      $('pick-song').hidden = !state.local;
      $('source-picker').classList.toggle('bed-only', !state.local);
      for (const source of state.sources)
        $('generation').add(
          new Option(new Date(source.created_at).toLocaleString(), source.task_id),
        );
      if (!state.local) text('stem-status', 'Private separation is unavailable in this session.');
      controls();
    } catch {
      text('stem-status', 'Reconnect and reopen the Studio to start separation.');
      text(
        'separation-status',
        'Library unavailable. Import an instrumental or try the practice track.',
      );
      $('pick-song').hidden = true;
    }
  }
  function transfer(buffer, title) {
    if (
      (state.voice || state.instrument || state.source) &&
      !confirm('Replace your current music session? Save your work before continuing.')
    )
      return false;
    clearTrack();
    install(buffer, title);
    return true;
  }
  function musicSnapshot() {
    if (!state.instrument) throw Error('Choose a backing track before saving.');
    return {
      title: $('source-title').textContent,
      rate: state.instrument.sampleRate,
      channels: Array.from({ length: state.instrument.numberOfChannels }, (_, i) =>
        state.instrument.getChannelData(i),
      ),
      voice: state.voice?.getChannelData(0),
      mix: getMix(),
      raw: !$('raw-choice').hidden && $('raw-vocal').checked,
    };
  }
  async function musicRestore(data) {
    if (
      (state.voice || state.instrument || state.source) &&
      !confirm('Open this version and replace your current music session?')
    )
      return false;
    stopPlayback();
    const ac = context();
    const bed = ac.createBuffer(
      data.channels.length,
      Math.round((data.channels[0].length * ac.sampleRate) / data.rate),
      ac.sampleRate,
    );
    for (let i = 0; i < data.channels.length; i++) {
      const samples = data.channels[i];
      bed.copyToChannel(
        ac.sampleRate === data.rate
          ? samples
          : (await restoreTrack(samples, data.rate)).getChannelData(0),
        i,
      );
    }
    const voice = data.voice ? await restoreTrack(data.voice, data.rate) : null;
    clearTrack();
    install(bed, data.title);
    state.voice = voice;
    draw('voice-wave', voice);
    applyMix(data.mix);
    $('raw-choice').hidden = !data.raw;
    $('raw-vocal').checked = !!data.raw;
    text('recording-status', 'Project reopened. Your original recording and settings are ready.');
    controls();
    return true;
  }
  const initialMix = getMix();
  function clearMusic(reset) {
    clearTrack();
    $('generation').value = '';
    $('song').replaceChildren(new Option('Choose a song', ''));
    $('raw-vocal').checked = false;
    if (reset) {
      applyMix(initialMix);
      showMode(false);
    }
    controls();
  }
  studios = window.mountStudios({
    clearMusic,
    notifyOtherTabs,
    auditionStart,
    auditionStop,
    claimAudio,
    announce,
    silence,
    stopAll,
    $,
    text,
    fmt,
    context,
    resource,
    offline,
    saveBlob,
    audio,
    state,
    stopPlayback,
    decode,
    draw,
    task,
    local,
    retryRead,
    stemFile,
    discard,
    uploadSong,
    transfer,
    musicSnapshot,
    musicRestore,
    wake(value) {
      podcastBusy = value;
      updateWake();
    },
  });
  if (location.hash === '#gospel') {
    // Keep the older presets available on the standard Studio route.
    $('style').querySelector('optgroup:last-child').hidden = true;
    beginMelody();
  }
  init();
})();
