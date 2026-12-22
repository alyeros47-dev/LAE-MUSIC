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
  const offline = window.studioFiles;
  function resource(name) {
    if (!offline) return '/web/natural-recording-' + name + '.js';
    return URL.createObjectURL(new Blob([offline[name]], { type: 'text/javascript' }));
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
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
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
  function controls() {
    $('meter').hidden = !state.recording;
    const locked = state.busy || state.recording || state.starting || state.waiting;
    const has = !!state.instrument;
    for (const id of [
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
      'offset',
      'music-volume',
      'voice-volume',
    ])
      $(id).disabled = locked;
    $('song').disabled = locked || !$('generation').value;
    $('voice-consent').disabled = locked;
    $('separate').disabled =
      locked ||
      !$('rights').checked ||
      has ||
      !((state.source && state.local) || ($('song').value && (state.local || state.paid)));
    $('record').disabled = locked || !has || !$('voice-consent').checked;
    $('listen').disabled = locked || !has;
    $('import').disabled = locked || !has;
    for (const id of ['original', 'enhanced', 'preview', 'save-voice', 'save-enhanced', 'save-mix'])
      $(id).disabled = locked || !state.voice;
    $('stop').disabled = !state.recording && !state.playing.length;
    $('position').disabled = locked || !has;
    $('cancel').hidden = !state.separating;
    for (const b of $('stems').querySelectorAll('button')) b.disabled = locked;
  }
  function context() {
    if (!state.context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw Error('This browser cannot record audio. Try the latest Chrome.');
      state.context = new Audio();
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
  function stopPlayback() {
    if (state.playing.length) {
      text('compare-status', '');
      text('mix-status', '');
    }
    if (state.playing.length)
      state.position = Math.max(
        0,
        Math.min(state.instrument?.duration || 0, state.playStart + context().currentTime - state.clock),
      );
    for (const entry of state.playing) {
      entry.source.onended = null;
      try {
        entry.source.stop();
      } catch {}
      entry.source.disconnect();
      entry.gain?.disconnect();
    }
    state.playing = [];
    document.querySelectorAll('.playing').forEach((el) => el.classList.remove('playing'));
    controls();
  }
  function updateTime() {
    if (state.recording)
      state.position = Math.max(
        0,
        Math.min(state.instrument.duration, context().currentTime - state.captureAt),
      );
    else if (state.playing.length)
      state.position = Math.max(
        0,
        Math.min(state.instrument.duration, state.playStart + context().currentTime - state.clock),
      );
    $('position').value = String(state.position);
    text('time', fmt(state.position) + ' / ' + fmt(state.instrument?.duration || 0));
    if (!state.destroyed) requestAnimationFrame(updateTime);
  }
  function processAudio(options, x, channels) {
    return new Promise((resolve, reject) => {
      const src = resource('process'),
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
  async function enhanced() {
    if (!state.enhanced) {
      const config =
        state.preset === 'natural'
          ? { clean: 0.16, pitch: 0, clarity: 0.12 }
          : state.preset === 'studio'
            ? { clean: 0.55, pitch: 0.35, clarity: 0.6 }
            : Object.fromEntries(
                ['clean', 'pitch', 'clarity'].map((id) => [id, Number($(id).value) / 100]),
              );
      state.enhanced = await processAudio(config, state.voice.getChannelData(0).slice());
    }
    return state.enhanced;
  }
  async function mix() {
    if (!state.mix) {
      const voice = await enhanced();
      const channels = Array.from({ length: state.instrument.numberOfChannels }, (_, i) =>
        state.instrument.getChannelData(i).slice(),
      );
      state.mix = await processAudio(
        { ...options(), auto: $('master').checked },
        voice.getChannelData(0).slice(),
        channels,
      );
    }
    return state.mix;
  }
  function startAudio(buffer, id, gain = 1, from = 0) {
    const ctx = context(),
      source = ctx.createBufferSource(),
      level = ctx.createGain();
    source.buffer = buffer;
    level.gain.value = gain;
    source.connect(level).connect(ctx.destination);
    state.clock = ctx.currentTime;
    state.position = state.playStart = from;
    source.onended = () => {
      stopPlayback();
      state.position = 0;
      if (id.startsWith('stem-')) text('separation-status', 'Playback finished.');
    };
    state.playing = [{ source, gain: level }];
    source.start(0, from);
    $(id)?.classList.add('playing');
    controls();
  }
  async function audition(id) {
    if ($(id).classList.contains('playing')) {
      stopPlayback();
      return;
    }
    const comparing = ['original', 'enhanced'].includes(id);
    const from =
      comparing && state.playing.length && document.querySelector('#original.playing,#enhanced.playing')
        ? state.position
        : comparing
          ? 0
          : state.position;
    stopPlayback();
    const status = comparing ? 'compare-status' : 'mix-status';
    await task(status, async () => {
      await context().resume();
      text(status, id === 'preview' ? 'Preparing your mix…' : 'Preparing audio…');
      const buffer =
        id === 'original'
          ? state.voice
          : id === 'enhanced'
            ? await enhanced()
            : id === 'preview'
              ? await mix()
              : state.instrument;
      startAudio(
        buffer,
        id,
        id === 'listen' ? options().musicGain : 1,
        from >= buffer.duration - 0.05 ? 0 : from,
      );
      text(
        status,
        {
          original: 'Playing the untouched take.',
          enhanced: 'Playing the enhanced vocal.',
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
    if (state.captured > context().sampleRate / 2) {
      state.voice = context().createBuffer(1, state.captured, context().sampleRate);
      invalidate();
      state.voice.copyToChannel(state.raw.subarray(0, state.captured), 0);
      draw('voice-wave', state.voice);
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
    if (!state.instrument || !$('voice-consent').checked || !replaceVoice()) return;
    stopPlayback();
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
      state.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
        video: false,
      });
      if (state.destroyed) {
        cleanupCapture();
        return;
      }
      await ctx.resume();
      state.input = ctx.createMediaStreamSource(state.stream);
      const startFrame = Math.ceil((ctx.currentTime + 0.25) * ctx.sampleRate),
        length = Math.min(state.instrument.length, Math.round(audio.MAX_SECONDS * ctx.sampleRate));
      state.signal = 0;
      state.micPeak = 0;
      $('meter').value = 0;
      draw('voice-wave');
      state.raw = new Float32Array(length);
      state.captured = 0;
      state.captureAt = startFrame / ctx.sampleRate;
      state.recording = true;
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
            state.raw.set(chunk, offset);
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
      const source = ctx.createBufferSource(),
        gain = ctx.createGain();
      source.buffer = state.instrument;
      gain.gain.value = options().musicGain;
      source.connect(gain).connect(ctx.destination);
      source.start(state.captureAt);
      state.playing = [{ source, gain }];
      // No microphone monitoring: the raw capture is never sent to the speakers.
      text('recording-status', 'Recording… Use headphones and keep this page open.');
    } catch (error) {
      state.recording = false;
      cleanupCapture();
      text(
        'recording-status',
        error.name === 'NotAllowedError'
          ? 'Microphone access was denied. Allow it in your browser and try again.'
          : error.message,
      );
    } finally {
      state.starting = false;
      controls();
    }
  }
  function replaceVoice() {
    return (
      !state.voice || window.confirm('Replace this vocal take? Save it first if you want to keep it.')
    );
  }
  function clearTrack() {
    stopPlayback();
    invalidate();
    clearTimeout(state.poll);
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
  function validate(buffer) {
    if (buffer.duration > audio.MAX_SECONDS + 0.001 || buffer.duration < 1)
      throw Error('Choose a recording from 1 second to 4 minutes long.');
    if (buffer.numberOfChannels > 2) throw Error('Choose mono or stereo audio.');
    return buffer;
  }
  async function decode(blob) {
    if (!blob.size || blob.size > 100 * 1024 * 1024) throw Error('Choose an audio file up to 100 MB.');
    let buffer;
    try {
      buffer = await context().decodeAudioData(await blob.arrayBuffer());
    } catch {
      throw Error('This browser cannot open that audio. Try MP3 or WAV.');
    }
    return validate(buffer);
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
        if (buffer.duration > state.instrument.duration + 0.1)
          throw Error('Choose a vocal no longer than the backing track.');
        const mono = context().createBuffer(1, buffer.length, buffer.sampleRate);
        const out = mono.getChannelData(0),
          a = buffer.getChannelData(0),
          b = buffer.getChannelData(buffer.numberOfChannels - 1);
        for (let i = 0; i < out.length; i++) out[i] = (a[i] + b[i]) * 0.5;
        state.voice = mono;
        invalidate();
        state.position = 0;
        draw('voice-wave', mono);
        text(status, 'Vocal imported. Your original is preserved.');
        return;
      }
      clearTrack();
      if (state.kind === 'bed') install(buffer, file.name);
      else {
        state.source = buffer;
        sourceTitle(file.name);
        separationOptions();
      }
    });
  }
  async function local(action, key, params = {}) {
    const { headers, ...rest } = params;
    const r = await fetch('/api/recording/local/' + action, {
      ...rest,
      headers: { 'X-Studio-Client': 'recording', 'X-Studio-Job': key || '', ...headers },
    });
    if (!r.ok)
      throw Error(
        (await r.json().catch(() => ({}))).error || 'Separation interrupted. Please reconnect.',
      );
    return r.headers.get('content-type')?.includes('audio/') ? r.blob() : r.json();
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
          stopPlayback();
          await context().resume();
          text('separation-status', 'Opening ' + label + '…');
          const data = await local(label, key);
          if (action === 'Play') startAudio(await decode(data), b.id);
          else saveBlob(data, 'LAE-MUSIC-' + label + '.wav');
          text('separation-status', label + ' · ' + (action === 'Play' ? 'Playing' : 'WAV ready'));
        });
      row.append(b);
    }
    $('stems').append(row);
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
      let buffer = state.source;
      if (!buffer) {
        const response = await fetch(
          '/api/music/sonic/output?' +
            new URLSearchParams({ task: $('generation').value, clip: $('song').value }),
          { signal },
        );
        if (!response.ok) throw Error('Unable to open this Studio song. Try importing your saved file.');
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
      const a = buffer.getChannelData(0),
        b = buffer.getChannelData(buffer.numberOfChannels - 1);
      const init = await local('start', null, {
        method: 'POST',
        signal,
        headers: {
          'X-Studio-Size': String(a.length * 4),
          'X-Studio-Mode': state.mode,
          'X-Studio-Rights': 'confirmed',
        },
      });
      key = init.key;
      const block = 262144;
      for (let start = 0; start < a.length; start += block) {
        const n = Math.min(block, a.length - start),
          pcm = new Int16Array(n * 2);
        for (let i = 0; i < n; i++) {
          pcm[2 * i] = Math.round(32767 * Math.max(-1, Math.min(1, a[start + i])));
          pcm[2 * i + 1] = Math.round(32767 * Math.max(-1, Math.min(1, b[start + i])));
        }
        status('Sending to private processor · ' + Math.round((start * 100) / a.length) + '%');
        await local('chunk', key, {
          method: 'POST',
          signal,
          body: pcm,
          headers: { 'X-Studio-Offset': String(start * 4) },
        });
      }
      status('Separating tracks…');
      for (;;) {
        await new Promise((r) => setTimeout(r, 1250));
        const data = await local('status', key, { signal });
        if (data.state === 'failed')
          throw Error('The processor could not separate this file. Your song is unchanged.');
        if (data.state === 'ready') {
          const bed = await decode(await local('instrumental', key, { signal }));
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
        status('Separating tracks · ' + data.progress + '%');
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
          'This recording test supports songs up to four minutes. Your original song is unchanged.',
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
            text('separation-status', error.message + ' Reload this page to resume the same request.');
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
      text('separation-status', error.message + ' Reload to check this request before trying again.');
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
      const buffer = kind === 'mix' ? await mix() : kind === 'enhanced' ? await enhanced() : state.voice;
      const file =
        kind === 'mix' ? 'my-recording' : kind === 'enhanced' ? 'enhanced-voice' : 'my-natural-voice';
      const bytes = audio.wav(buffer, buffer, { offsetMs: 0, musicGain: 1, voiceGain: 0 }, 1);
      saveBlob(new Blob([bytes], { type: 'audio/wav' }), 'LAE-MUSIC-' + file + '.wav');
      text('mix-status', 'WAV ready. Check your downloads or save it to Files.');
    });
  }
  function preset(key) {
    stopPlayback();
    invalidate();
    state.preset = key;
    for (const name of ['natural', 'studio', 'advanced'])
      $(name).setAttribute('aria-pressed', name === key);
    $('tweaks').hidden = key !== 'advanced';
    text(
      'preset-info',
      {
        natural: 'Light cleanup with your original pitch and phrasing.',
        studio: 'Clean up background noise, gently tune sustained notes and bring your voice forward.',
        advanced: 'Adjust cleanup, tuning and clarity. Your original take stays untouched.',
      }[key],
    );
  }
  $('help').onclick = () => $('guide').showModal();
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
  for (const id of ['listen', 'preview', 'original', 'enhanced']) $(id).onclick = () => audition(id);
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
  for (const id of ['music-volume', 'voice-volume', 'offset', 'clean', 'pitch', 'clarity', 'master'])
    $(id).oninput = () => {
      stopPlayback();
      invalidate(['clean', 'pitch', 'clarity'].includes(id));
      if (id !== 'master') text(id + '-label', $(id).value + (id === 'offset' ? ' ms' : '%'));
    };
  for (const id of ['voice', 'enhanced', 'mix']) $('save-' + id).onclick = () => save(id);
  window.addEventListener('beforeunload', (event) => {
    if (state.recording || state.voice) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  window.addEventListener('pagehide', () => {
    state.destroyed = true;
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
      state.paid = !state.local && info.paid_separation_enabled === true;
      state.sources = info.sources;
      state.jobs = info.jobs;
      $('library').hidden = !state.sources.length || !!state.instrument;
      $('pick-song').hidden = !state.local;
      if (!state.local) $('source-picker').classList.add('bed-only');
      for (const source of state.sources)
        $('generation').add(new Option(new Date(source.created_at).toLocaleString(), source.task_id));
      controls();
    } catch {
      text(
        'separation-status',
        'Library unavailable. Import an instrumental or try the practice track.',
      );
      $('pick-song').hidden = true;
    }
  }
  init();
})();
