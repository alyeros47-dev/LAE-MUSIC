// Played notes only. All sources and performance audio stay in this AudioContext.
window.bandKeys = function ({ host, context, msg, allowed, mode, claim, begin }) {
  const $ = (id) => document.getElementById('k-' + id);
  const presets = {
    grand: 'Grand piano',
    electric: 'Electric piano',
    organ: 'Gospel organ',
    keys: 'Layered keyboard',
    drums: 'Drums & percussion',
    pad: 'Worship pad',
  };
  const kit = {
    kick: 'Kick',
    sn: 'Snare',
    hat: 'Hi-hat',
    open: 'Open hat',
    low: 'Low tom',
    high: 'High tom',
    crash: 'Crash',
    ride: 'Ride',
    conga: 'Conga',
    bell: 'Bell',
    clap: 'Clap',
    shake: 'Shaker',
  };
  const chars = 'awsedftgyhujk',
    notes = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  host.innerHTML = `<details id="k-panel"><summary>Play an instrument</summary>
 <select id="k-sound" aria-label="Instrument sound">${Object.entries(presets)
   .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
   .join('')}</select>
 <div class="m-row" id="k-tools"><button id="k-down" aria-label="Octave down">−</button><span id="k-oct"></span><button id="k-up" aria-label="Octave up">+</button><button id="k-hold" aria-pressed="false">Sustain</button></div>
 <div id="k-board"></div>
 <label>Touch strength<output id="k-power">76%</output><input id="k-vel" type="range" min="15" max="100" value="76"/></label>
 <small id="k-info" role="status"></small>
 <label class="check"><input id="k-replace" type="checkbox"/>Replace selected track instead of adding</label>
 <button id="k-record" class="wide record">● Record instrument</button>
 <small>Play the keys when the count-in ends. Use Stop all to finish. Samples from Versilian Studios’ VCSL · CC0.</small></details>`;
  let patch = 'grand',
    base = 60,
    generation = 0,
    ready = false,
    ac,
    output,
    index,
    bank = [],
    hold = false,
    arm = false,
    shut,
    first = 0;
  const players = new Map(),
    sustained = new Set(),
    voices = new Set();
  function update() {
    const busy = !!mode(),
      disabled = !ready || !allowed();
    for (const k of ['sound', 'down', 'up', 'record', 'replace'])
      $(k).disabled = busy || (!ready && k === 'record');
    $('down').disabled ||= base <= 36;
    $('up').disabled ||= base >= 72;
    for (const b of $('board').children) b.disabled = disabled;
    $('record').textContent =
      mode() === 'recording' ? 'Recording · use Stop all' : '● Record instrument';
  }
  function outputNode() {
    if (!output) {
      ac = context();
      output = ac.createDynamicsCompressor();
      output.threshold.value = -10;
      output.ratio.value = 3;
      output.attack.value = 0.004;
      output.release.value = 0.14;
      output.connect(ac.destination);
    }
    return output;
  }
  const fired = {};
  function kill(v, fast = false) {
    if (!v || v.released) return;
    v.released = true;
    sustained.delete(v);
    const now = ac.currentTime,
      tail = fast ? 0.005 : v.release;
    const g = v.level.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now);
    else {
      const value = g.value;
      g.cancelScheduledValues(now);
      g.setValueAtTime(value, now);
    }
    g.setTargetAtTime(0, now, tail);
    for (const n of v.nodes)
      try {
        n.stop(now + tail * 6 + 0.01);
      } catch {}
  }
  function release() {
    for (const v of voices) kill(v, true);
    for (const b of $('board').children) b.classList.remove('down');
    players.clear();
    sustained.clear();
    arm = false;
    hold = false;
    $('hold').setAttribute('aria-pressed', 'false');
  }
  function stop() {
    release();
    clearTimeout(shut);
    if (output) {
      const old = output;
      output = null;
      setTimeout(() => old.disconnect(), 40);
    }
  }
  async function load() {
    const seq = ++generation;
    release();
    ready = false;
    bank = [];
    update();
    const drum = patch === 'drums',
      pitches = drum ? Object.keys(kit) : Array.from({ length: 13 }, (_, i) => base + i);
    $('tools').hidden = drum;
    $('oct').textContent = 'Octave ' + (base / 12 - 1);
    $('board').className = drum ? 'pads' : 'ivory';
    $('board').replaceChildren();
    let whites = 0;
    for (const [i, n] of pitches.entries()) {
      const b = document.createElement('button'),
        black = !drum && notes[i % 12].includes('♯');
      b.dataset.key = chars[i];
      b.dataset.note = n;
      b.title = drum ? kit[n] : notes[i % 12] + (Math.floor(n / 12) - 1);
      b.setAttribute('aria-label', b.title);
      b.disabled = true;
      if (black) {
        b.className = 'black';
        b.style.left = whites * 12.5 - 3.8 + '%';
      } else whites++;
      b.innerHTML =
        '<span>' +
        (drum ? kit[n] : black ? '' : notes[i % 12]) +
        '</span><small>' +
        chars[i].toUpperCase() +
        '</small>';
      b.oncontextmenu = (e) => e.preventDefault();
      b.onpointerdown = (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        press(b, e.pointerId, e);
      };
      b.onpointerup = b.onpointercancel = b.onlostpointercapture = (e) => lift(e.pointerId);
      b.onclick = (e) => {
        if (e.detail === 0) {
          press(b, 'key-' + i);
          setTimeout(() => lift('key-' + i), 380);
        }
      };
      $('board').append(b);
    }
    $('info').textContent = 'Opening instrument…';
    try {
      if (!['pad', 'organ'].includes(patch)) {
        if (!index) index = await (await fetch('/web/sounds/bank.json')).json();
        if (seq !== generation) return;
        const rows = index.filter((x) =>
          drum
            ? Object.hasOwn(kit, x.kind)
            : (patch === 'keys'
                ? ['grand', 'electric'].includes(x.kind) && x.layer === (x.kind === 'grand' ? 1 : 3)
                : x.kind === patch) &&
              x.key >= base &&
              x.key <= base + 12,
        );
        if (!rows.length) throw Error();
        const loaded = [];
        for (let i = 0; i < rows.length; i += 3) {
          if (seq !== generation) return;
          loaded.push(
            ...(await Promise.all(
              rows.slice(i, i + 3).map(async (x) => {
                const res = await fetch('/web/sounds/' + x.file);
                if (!res.ok) throw Error();
                const buffer = await context().decodeAudioData(await res.arrayBuffer());
                return { ...x, buffer };
              }),
            )),
          );
        }
        if (seq !== generation) return;
        bank = loaded;
      }
      ready = true;
      $('info').textContent = drum
        ? 'Tap the pads or use the letter keys.'
        : 'Play by touch or use the letter keys. Tap lower on a key for a stronger note.';
    } catch (e) {
      if (seq === generation)
        $('info').textContent = 'Instrument unavailable. Reopen this panel to retry.';
    }
    update();
  }
  function press(btn, id, event) {
    if (!ready || btn.disabled || players.has(id) || !allowed() || !$('panel').open) return;
    if (!arm && !mode()) {
      claim();
      arm = true;
    }
    clearTimeout(shut);
    outputNode();
    ac.resume().catch(() => msg('Tap again to start audio.'));
    const now = ac.currentTime,
      box = btn.getBoundingClientRect();
    const velocity = Math.min(
      1,
      (+$('vel').value / 100) *
        (event?.pressure && event.pressure !== 0.5
          ? 0.6 + event.pressure * 0.75
          : event?.clientY?.valueOf()
            ? 0.67 + (0.55 * (event.clientY - box.top)) / box.height
            : 1),
    );
    const drum = patch === 'drums',
      n = btn.dataset.note,
      num = Number(n);
    if (voices.size >= 14)
      kill(
        [...voices].find((v) => !v.released),
        true,
      );
    const level = ac.createGain(),
      v = {
        btn,
        n,
        nodes: [],
        level,
        release: patch === 'pad' ? 0.36 : patch === 'organ' ? 0.035 : 0.095,
      };
    const amp = velocity ** 1.22;
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(amp, now + (patch === 'pad' ? 0.38 : drum ? 0.001 : 0.005));
    level.connect(output);
    btn.classList.add('down');
    players.set(id, v);
    voices.add(v);
    const note = 440 * 2 ** ((num - 69) / 12);
    function start(src, vol, pan = 0, dest = level) {
      const g = ac.createGain(),
        st = ac.createStereoPanner();
      g.gain.value = vol;
      st.pan.value = pan;
      src.connect(g).connect(st).connect(dest);
      v.nodes.push(src);
      src.start(now);
      if (!src.buffer) src.stop(now + 40);
    }
    function sample(row, gain) {
      const s = ac.createBufferSource();
      s.buffer = row.buffer;
      if (!drum) s.playbackRate.value = 2 ** ((num - row.midi) / 12);
      start(s, gain);
    }
    if (drum) {
      if (n === 'hat') for (const hit of voices) if (hit.n === 'open') kill(hit, true);
      const candidates = bank.filter((x) => x.kind === n);
      fired[n] = ((fired[n] ?? -1) + 1) % candidates.length;
      sample(candidates[fired[n]], 0.95);
    } else if (patch === 'organ' || patch === 'pad') {
      const organ = patch === 'organ',
        filter = ac.createBiquadFilter();
      filter.frequency.value = organ ? 5200 : 1800;
      filter.Q.value = 0.3;
      const rotary = ac.createStereoPanner(),
        lfo = ac.createOscillator(),
        motion = ac.createGain();
      lfo.frequency.value = organ ? 4.9 : 0.23;
      motion.gain.value = organ ? 0.36 : 0.19;
      lfo.connect(motion).connect(rotary.pan);
      lfo.start();
      lfo.stop(now + 40);
      v.nodes.push(lfo);
      filter.connect(rotary).connect(level);
      if (organ) {
        // Drawbar footage 16, 5 1/3, 8, 4, 2 2/3, 2, 1 3/5, 1 1/3 and 1 foot.
        const harmonic = [
          0, 0.67, 1, 0.58, 0.55, 0, 0.19, 0, 0.08, 0, 0.07, 0, 0.035, 0, 0, 0, 0.02,
        ];
        const src = ac.createOscillator();
        src.frequency.value = note / 2;
        src.setPeriodicWave(
          ac.createPeriodicWave(new Float32Array(17), Float32Array.from(harmonic)),
        );
        const vibrato = ac.createGain();
        vibrato.gain.value = 3.8;
        lfo.connect(vibrato).connect(src.detune);
        start(src, 0.32, 0, filter);
        const perc = ac.createOscillator();
        perc.frequency.value = note * 3;
        const pg = ac.createGain();
        pg.gain.setValueAtTime(0.072, now);
        pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
        pg.connect(filter);
        start(perc, 1, 0, pg);
        perc.stop(now + 0.3);
      } else {
        filter.frequency.setValueAtTime(540, now);
        filter.frequency.exponentialRampToValueAtTime(1250 + velocity * 950, now + 1.4);
        for (const [hz, det, pan, vol] of [
          [1, -6, -0.64, 0.1],
          [1, 6, 0.64, 0.1],
          [2, 3, 0.23, 0.042],
          [0.5, -1, -0.2, 0.06],
        ]) {
          const src = ac.createOscillator();
          src.type = hz === 1 ? 'sawtooth' : 'triangle';
          src.frequency.value = note * hz;
          src.detune.value = det;
          start(src, vol, pan, filter);
        }
      }
    } else {
      for (const kind of patch === 'keys' ? ['grand', 'electric'] : [patch]) {
        let pool = bank.filter((x) => x.kind === kind);
        const layer = velocity < 0.63 ? 1 : 3;
        if (patch !== 'keys') pool = pool.filter((x) => x.layer === layer);
        const row = pool.reduce((a, b) => (Math.abs(a.key - num) <= Math.abs(b.key - num) ? a : b));
        sample(row, patch === 'keys' ? (kind === 'grand' ? 0.67 : 0.46) : 0.87);
      }
    }
    v.nodes[0].onended = () => {
      voices.delete(v);
      sustained.delete(v);
      level.disconnect();
    };
  }
  function lift(id) {
    const v = players.get(id);
    if (!v) return;
    v.btn.classList.remove('down');
    players.delete(id);
    if (patch !== 'drums') {
      if (hold) sustained.add(v);
      else kill(v);
    }
    if (!players.size && !hold) arm = false;
  }
  document.addEventListener('keydown', (e) => {
    if (
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.repeat ||
      e.target.matches('input,select,textarea') ||
      !allowed() ||
      !$('panel').open
    )
      return;
    const b = $('board').querySelector(
      '[data-key="' + (chars.includes(e.key.toLowerCase()) ? e.key.toLowerCase() : '-') + '"]',
    );
    if (b) {
      e.preventDefault();
      press(b, e.code);
    }
  });
  document.addEventListener('keyup', (e) => lift(e.code));
  $('panel').ontoggle = () => {
    if ($('panel').open) {
      if (!ready) load();
    } else stop();
  };
  $('vel').oninput = () => ($('power').value = $('vel').value + '%');
  $('hold').onclick = () => {
    hold = !hold;
    $('hold').setAttribute('aria-pressed', String(hold));
    if (!hold) for (const v of sustained) kill(v);
  };
  $('sound').onchange = (e) => {
    patch = e.target.value;
    load();
  };
  $('up').onclick = () => {
    base += 12;
    load();
  };
  $('down').onclick = () => {
    base -= 12;
    load();
  };
  $('record').onclick = () => {
    const replace = $('replace').checked;
    $('replace').checked = false;
    begin(presets[patch], replace);
  };
  return { output: outputNode, release, stop, update };
};
