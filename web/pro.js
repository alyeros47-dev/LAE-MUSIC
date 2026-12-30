window.mountMulti = function (hooks, room, isBusy) {
  const { context, state, claimAudio, stopAll, saveBlob, decode, fmt } = hooks,
    A = window.MultiAudio;
  const el = (id) => document.getElementById(id),
    root = el('multi');
  const separate = new URLSearchParams(location.search).get('space') === 'separate';
  const defaultRoute = '/studio/recording?mode=pro';
  const separateRoute = defaultRoute + '&space=separate';
  const roles = [
    'Backing track',
    'Lead vocal',
    'Backing vocal',
    'Keyboard',
    'Guitar',
    'Bass',
    'Percussion',
    'Other instrument',
  ];
  const id = () => crypto.randomUUID(),
    esc = (x) => String(x).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const msg = (s) => (el('m-msg').textContent = s);
  const error = (e) =>
    msg(
      e.name === 'QuotaExceededError'
        ? 'Storage full. Download your takes and free space on this device.'
        : e.message || String(e),
    );
  const maxTracks = 12;
  let pro = false,
    db,
    p,
    sel,
    mode = '',
    cursor = 0,
    session = null,
    active = false,
    held = null,
    release,
    loading = false,
    token = 0,
    failed = false,
    device,
    virtual;
  const r = () => p?.rate || 44100,
    sec = (frames) => frames / r(),
    total = () => A.length(p.tracks, r()),
    track = () => p.tracks.find((t) => t.id === sel);
  const atTime = (n) => fmt(n) + '.' + String(Math.floor(n * 10) % 10);
  root.innerHTML = `
 <div id="m-access" hidden>
 <div role="status"><strong id="m-access-title"></strong><span id="m-access-note"></span></div>
 <button class="gold" id="m-retry">Try again</button>
 <a id="m-alternate" href="${separate ? defaultRoute : separateRoute}" hidden>${separate ? 'Return to main Studio' : 'Open a separate project'}</a></div>
 <div id="m-separate-note" ${separate ? '' : 'hidden'}>Separate session · Use this same link to reopen your work. <a href="${defaultRoute}">Main Studio</a></div>
 <div class="m-head">
 <input id="m-title" aria-label="Project name" maxlength="70" placeholder="Name your project"/>
 <button id="m-projects">Projects</button><button id="m-new">+ New</button></div>
 <div class="m-detail"><span id="m-save" role="status">Opening device storage…</span><button id="m-undo" class="link">↶ Undo</button></div>
 <div id="m-shelf" hidden></div>
 <div id="m-transport">
  <div class="m-row"><button id="m-zero" aria-label="Back to start" title="Back to start"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><path d="M3 3h2v12H3zM15 3v12L6 9z"/></svg></button>
  <button id="m-play" class="gold">Play</button><button id="m-stop">Stop all</button>
  <output id="m-time">0:00</output></div>
  <input type="range" id="m-seek" min="0" step=".01" value="0" max="0" aria-label="Playhead"/>
  <div class="m-detail"><span id="m-msg" role="status">Add a track to begin.</span><span id="m-dur"></span></div>
  <meter id="m-meter" hidden min="0" max="1" high=".95" low=".02" optimum=".5"></meter>
 </div>
 <div id="m-addbar"><select id="m-role" aria-label="Type of new track">${roles.map((s) => '<option>' + s + '</option>').join('')}</select><button class="gold" id="m-add">+ Add track</button>
 <button id="m-file">Import audio</button><button id="m-instrument">Play an instrument</button><button id="m-copy" hidden>Copy from Simple</button></div>
 <input id="m-input" type="file" accept="audio/*,.wav,.m4a,.mp3,.flac" hidden />
 <section id="m-timeline" aria-label="Multitrack timeline">
 <div class="m-toolbar"><h2>Tracks <small id="m-count"></small></h2>
 <div><button id="m-out" aria-label="Zoom out">−</button><output id="m-zoom"></output><button id="m-in" aria-label="Zoom in">+</button><button id="m-fit">Fit</button></div></div>
 <div id="m-grid">
 <div class="m-scale"><span>TIME</span><canvas id="m-ruler" aria-label="Tap the ruler to position the playhead"></canvas></div>
 <div id="m-tracks"></div>
 <div id="m-empty"><strong>Start your first track</strong><span>Play an instrument, import audio or add a microphone track.</span></div>
 <div id="m-needle" hidden></div></div>
 <label id="m-pan" hidden>Scroll<input id="m-scroll" type="range" min="0" max="0" step=".001" value="0" aria-label="Scroll timeline"/></label>
 </section>
 <p id="m-hint">Tap the ruler to seek. Select a track and drag its waveform to move it or its edges to trim. M mutes, S solos and ● records your microphone.</p>
 <div id="m-keys"></div>
 <div id="m-body">
 <section id="m-channel" hidden><h2>Track controls <small id="m-selected"></small></h2>
 <label class="check"><input id="m-permission" type="checkbox" />I have permission to record this performance.</label>
 <div id="m-edit"></div></section>
 <div class="m-col"><section><h2>Final mix</h2>
 <label class="check"><input id="m-master" type="checkbox" checked /> Balance loudness and control peaks</label>
 <button id="m-export" class="gold wide">Download stereo WAV</button>
 <small>24-bit stereo · Only audible tracks are included. Check mute and solo before exporting.</small>
 </section>
 <details id="m-setup"><summary>Recording &amp; timing</summary>
 <label>Audio input<select id="m-device"><option value="">Default microphone or interface</option></select></label>
 <button id="m-inputs">Find connected inputs</button>
 <label class="check"><input id="m-stereo" type="checkbox"/>Stereo input for keyboards or interfaces</label>
 <label>Recording delay correction (ms)<input type="number" id="m-latency" min="0" max="1500" step="1" placeholder="Auto"/></label>
 <small id="m-delay"></small>
 <p>If your take sounds late, increase this number before recording again. Fine-tune any recorded track under Timing. Wired headphones work best.</p>
 </details>
 </div></div>
 <p>Autosaved on this device in this browser. Keep WAV copies before clearing browser data or changing devices.</p>
 <dialog id="m-guide"><h2>Recording a band</h2><ol>
 <li>Use Play an instrument to record drums, piano or organ. Leave Replace off and return to the start (↤) before each layer. You can also import audio or copy from Simple Mode.</li>
 <li>Choose a part and add a track. Plug in headphones, move the playhead and tap Record. Other audible parts play while you perform.</li>
 <li>Press Stop all to finish. Tap the ruler to seek. Zoom in with + and use Scroll to move through the song. Drag the selected clip or its trim handles. Select a track to trim, adjust or download it. Mute silences a track. Solo plays only the tracks marked Solo.</li>
 <li>Use Undo to restore a take. Projects opens your local sessions. The final WAV contains what is audible across the entire timeline.</li>
 </ol><button class="gold">Close</button></dialog>`;
  el('m-guide').querySelector('button').onclick = () => el('m-guide').close();
  function route(next) {
    const music = next === 'recording';
    el('music-modes').hidden = !music;
    if (music) pro = new URLSearchParams(location.search).get('mode') === 'pro';
    display(music && pro);
  }
  function display(on) {
    active = on;
    root.hidden = !on;
    document.body.classList.toggle('multimode', on);
    for (const k of ['simple', 'pro'])
      el(k + '-mode').setAttribute('aria-pressed', String((k === 'pro') === on));
    if (on) {
      el('m-copy').hidden = !state.instrument;
      el('m-permission').checked = false;
      load();
    } else {
      cancelWait();
      if (release && !mode) leaveEditor();
    }
  }
  function switchMode(on) {
    if (isBusy() || mode) return;
    stopAll();
    pro = on;
    history.replaceState(
      null,
      '',
      on ? (separate ? separateRoute : defaultRoute) : location.pathname,
    );
    display(on);
  }
  el('simple-mode').onclick = () => switchMode(false);
  el('pro-mode').onclick = () => switchMode(true);
  const newProject = () => ({
    id: id(),
    title: separate ? 'Separate session' : 'New session',
    rate: context().sampleRate,
    tracks: [],
    undo: [],
    master: true,
  });
  const fresh = (role) => ({
    id: id(),
    role,
    name: role,
    src: null,
    frames: 0,
    ch: 1,
    vol: 100,
    ms: 0,
    at: 0,
    mute: false,
    solo: false,
    pan: 0,
    low: 0,
    high: 0,
    cut: 0,
    compress: 0,
    room: 0,
    left: 0,
    right: 0,
    peaks: [],
  });
  // Only the tab holding this lock may edit the shared local projects.
  // Queue the next editor so closing an older preview unblocks the waiting tab.
  const editorKey = separate ? 'lae-multitrack-separate-editor' : 'lae-multitrack-editor';
  let waiting,
    handoff,
    pendingActions = 0,
    picking = false,
    paused = false;
  const access = el('m-access');
  function alertAccess(title, note, action) {
    el('m-access-title').textContent = title;
    el('m-access-note').textContent = note;
    el('m-retry').textContent = action;
    el('m-alternate').hidden = action !== 'Use this tab';
    access.hidden = false;
  }
  function cancelWait() {
    clearTimeout(waiting?.timeout);
    waiting?.abort();
    waiting = null;
  }
  // A frozen tab or an older release may hold the lock without answering.
  // Cancel only our request. Never steal the lock or overwrite the original.
  function boundWait(request) {
    clearTimeout(request.timeout);
    request.timeout = setTimeout(() => {
      if (waiting !== request) return;
      cancelWait();
      el('m-save').textContent = 'Project in use';
      msg('This project is still open in another tab.');
      alertAccess(
        'Could not switch tabs',
        separate
          ? 'Finish saving and close the other separate session, then tap Use this tab. You can also return to the main Studio.'
          : 'Finish saving and close the older Studio tab, then tap Use this tab. Or open a separate project with its own saved recordings.',
        'Use this tab',
      );
    }, 4000);
  }
  // Keep the fallback link from navigating away during a take or save.
  for (const a of root.querySelectorAll('#m-separate-note a, #m-alternate')) {
    a.onclick = (e) => {
      if (mode || pendingActions || failed || picking) {
        e.preventDefault();
        msg('Stop and save your work before switching.');
      } else cancelWait();
    };
  }
  function leaveEditor() {
    db?.close();
    db = null;
    release?.();
    release = null;
    el('m-shelf').hidden = true;
    el('m-permission').checked = false;
    controls();
  }
  function yieldEditor() {
    if (!release || !db || mode || session || failed || pendingActions || picking) return false;
    // A focused selector or checkbox can remain focused indefinitely on a phone.
    // Protect uncommitted text and timing edits, not the focus itself.
    const field = document.activeElement;
    if (root.contains(field) && field.matches('input') && field.matches(':invalid')) return false;
    if (field === el('m-title') && field.value !== p.title) return false;
    if (field === el('m-name') && field.value !== track()?.name) return false;
    if (field?.dataset.frame && field.valueAsNumber !== sec(track()[field.dataset.frame]))
      return false;
    virtual?.stop();
    leaveEditor();
    paused = true;
    el('m-save').textContent = 'Editing paused';
    msg('Professional Mode moved to another tab.');
    alertAccess(
      'Editing in another tab',
      'Your saved project is safe. Return here when you are ready.',
      'Use this tab',
    );
    return true;
  }
  try {
    handoff = new BroadcastChannel(editorKey);
    handoff.onmessage = ({ data }) => {
      if (data === 'busy' && waiting) {
        cancelWait();
        el('m-save').textContent = 'Project in use';
        msg('The other tab is still busy.');
        alertAccess(
          'Project in use',
          'Finish recording or saving in the other tab, then tap Use this tab again.',
          'Use this tab',
        );
        el('m-alternate').hidden = true;
      }
      if (!release || (data !== 'switch' && data !== 'background')) return;
      if (data === 'background' && !document.hidden) return;
      if (!yieldEditor() && data === 'switch') handoff.postMessage('busy');
    };
  } catch {
    /* The queued browser lock still works if messaging is unavailable. */
  }
  el('m-retry').onclick = () => {
    if (!waiting) load(true);
    if (waiting) {
      boundWait(waiting);
      el('m-access-note').textContent =
        'Switching safely. If the older tab stays open, finish saving there and close it.';
      handoff?.postMessage('switch');
    }
  };
  function load(switchRequested = false) {
    if (!active || loading || waiting || db || release) return;
    paused = false;
    access.hidden = true;
    el('m-save').textContent = 'Opening device storage…';
    controls();
    if (!navigator.locks) return openProjectStore();
    const request = (waiting = new AbortController());
    boundWait(request);
    const notice = setTimeout(() => {
      if (waiting !== request) return;
      el('m-save').textContent = 'Waiting for access';
      msg('Waiting for the other tab to finish.');
      alertAccess(
        'Studio already open',
        switchRequested
          ? 'Trying to open this project safely…'
          : 'Tap Use this tab to switch. Finish any recording in the other tab first.',
        'Use this tab',
      );
      if (!switchRequested) handoff?.postMessage('background');
    }, 250);
    navigator.locks
      .request(editorKey, { signal: request.signal }, () => {
        if (request !== waiting || !active) return;
        clearTimeout(request.timeout);
        waiting = null;
        const held = new Promise((done) => {
          release = done;
        });
        openProjectStore();
        return held;
      })
      .catch((e) => {
        if (request !== waiting) return;
        waiting = null;
        storageError(e);
      })
      .finally(() => clearTimeout(notice));
  }
  function storageError(e) {
    leaveEditor();
    error(e);
    el('m-save').textContent = 'Autosave unavailable';
    alertAccess(
      'Could not open your project',
      'Try again in your usual browser with site storage enabled. Keep your browser data so your recordings stay safe.',
      'Try again',
    );
  }
  async function openProjectStore() {
    loading = true;
    access.hidden = true;
    mode = 'opening';
    msg('Opening your project…');
    controls();
    try {
      db = await window.openMulti(separate);
      const pending = await db.get('meta', 'pending');
      const current = pending?.project || (await db.get('meta', 'current'));
      p = (current && (await db.get('meta', 'project:' + current))) || newProject();
      if (p.rate !== context().sampleRate)
        throw Error('Reopen on the original audio device to keep project timing.');
      if (pending?.track.frames && pending.kind === 'take') {
        // Keep the previous track in Undo when recovering an interrupted replacement.
        await accept(pending, true);
        msg('Recovered your interrupted take. Check the ending before continuing.');
      } else {
        if (pending) await db.cancel(pending.track.src);
        await save();
        msg(p.tracks.length ? 'Last session restored.' : 'Ready to import or record.');
      }
      cursor = 0;
      sel = p.tracks.at(-1)?.id;
      el('m-delay').textContent = 'Automatic estimate · ' + latency() + ' ms. Device delays vary.';
      draw();
    } catch (e) {
      storageError(e);
    } finally {
      loading = false;
      mode = '';
      controls();
    }
  }
  let saveSeq = 0;
  async function save(final = false) {
    const seq = ++saveSeq;
    el('m-save').textContent = 'Saving…';
    try {
      await db.save(p, final);
      if (seq === saveSeq) {
        el('m-save').textContent = '✓ Saved on this device';
        failed = false;
      }
    } catch (e) {
      failed = true;
      el('m-save').textContent = 'Unsaved · keep this page open';
      error(e);
      throw e;
    }
  }
  function remember() {
    const old = db.sources(p);
    p.undo.push(structuredClone(p.tracks));
    if (p.undo.length > 20) p.undo.shift();
    return old;
  }
  async function change(fn, redraw = true) {
    const store = db,
      project = p,
      old = remember();
    fn();
    session?.setLevels?.();
    if (redraw) draw();
    await save();
    await store.prune(project, old);
  }
  async function accept(take, recovered = false) {
    const t = take.track,
      old = remember();
    const i = p.tracks.findIndex((v) => v.id === t.id);
    if (i < 0) p.tracks.push(t);
    else p.tracks[i] = t;
    sel = t.id;
    if (!recovered) {
      cursor = Math.max(0, sec(t.at));
      draw();
    }
    time();
    timeline.reveal();
    await save(true);
    await db.prune(p, old);
  }
  function controls() {
    const busy = !!mode || !db;
    for (const b of root.querySelectorAll('button,select,input')) {
      if (b.closest('dialog') || b.id === 'm-retry' || b.closest('#m-keys')) continue;
      if (b.id === 'm-stop') {
        b.disabled = !db;
        continue;
      }
      const live =
        mode === 'playing' &&
        b.matches('[data-select],[data-mute],[data-solo],[data-param=vol],[data-param=pan]');
      b.disabled = (!live && busy) || !!b.dataset.off;
    }
    el('m-undo').disabled = busy || !p?.undo.length;
    el('m-play').disabled = busy || !p || !total();
    el('m-export').disabled = el('m-play').disabled;
    el('m-seek').disabled = busy || !p || !total();
    el('m-add').disabled = el('m-file').disabled = busy || p.tracks.length >= maxTracks;
    el('simple-mode').disabled = !!mode;
    el('m-stop').classList.toggle('live', !!mode);
    el('m-meter').hidden = mode !== 'recording';
    el('m-keys').inert = !db;
    virtual?.update();
  }
  function busy(m) {
    mode = m;
    root.classList.toggle('tracking', m === 'recording');
    root.classList.toggle('playing-keys', m === 'recording' && session?.keys);
    hooks.wake(!!mode);
    hooks.refreshNavigation();
    controls();
  }
  function guard(fn) {
    return async (...args) => {
      if (!db) return;
      pendingActions++;
      try {
        await fn(...args);
      } catch (e) {
        error(e);
      } finally {
        pendingActions--;
      }
    };
  }
  function time(t = cursor, follow = true) {
    timeline.clock(t, follow);
    el('m-time').textContent = atTime(t);
    el('m-seek').value = t;
  }
  const timeline = window.multiTimeline({
    rate: r,
    tracks: () => p.tracks,
    selected: () => sel,
    idle: () => !!db && !mode,
    report: msg,
    select(id) {
      sel = id;
      draw();
    },
    seek(seconds) {
      cursor = A.limit(seconds, 0, sec(total()));
      time();
    },
    commit: guard(async (t, key, value) => {
      if (mode && !(mode === 'playing' && ['mute', 'solo'].includes(key))) return;
      await change(() => (t[key] = value));
    }),
    mic: guard(async (t) => {
      if (mode) return;
      sel = t.id;
      draw();
      await record(t);
    }),
  });
  el('m-instrument').onclick = () => {
    el('k-panel').open = true;
    el('k-panel').scrollIntoView({ block: 'center' });
  };
  function draw() {
    if (!track()) sel = p.tracks.at(-1)?.id;
    el('m-title').value = p.title;
    el('m-master').checked = p.master;
    el('m-count').textContent = p.tracks.length + ' / ' + maxTracks;
    el('m-dur').textContent = fmt(sec(total()));
    el('m-seek').max = sec(total());
    cursor = Math.min(cursor, sec(total()));
    timeline.render(null);
    time(
      mode === 'playing'
        ? session.from + Math.max(0, context().currentTime - session.start)
        : cursor,
      false,
    );
    editor();
    controls();
  }
  function editorFocus() {
    timeline.reveal();
    el('m-channel').scrollIntoView({ block: 'nearest' });
  }
  function editor() {
    const t = track();
    el('m-channel').hidden = !t;
    if (!t) return;
    el('m-selected').textContent = t.name;
    function range(k, name, min, max, step = 1, unit = '') {
      return `<label>${name}<output id="m-o-${k}">${t[k]}${unit}</output><input data-param="${k}" data-unit="${unit}" type="range" min="${min}" max="${max}" step="${step}" value="${t[k]}" /></label>`;
    }
    el('m-edit').innerHTML = `
  <input id="m-name" maxlength="64" aria-label="Track name" value="${esc(t.name)}"/>
  <div class="m-row"><button id="m-rec" class="record">● ${t.src ? 'New take' : 'Record'}</button><button id="m-replace">${t.src ? 'Replace file' : 'Import here'}</button></div>
  <small>Record from the playhead. The selected track stays silent as you perform.</small>
  ${range('vol', 'Volume', 0, 150, 1, '%')}${range('pan', 'Stereo · left / right', -100, 100)}
  <details><summary>Timing & trim</summary>
   <label>Track starts at (seconds)<input type="number" data-frame="at" step=".001" min="0" max="600" value="${sec(t.at)}"/></label>
   ${range('ms', 'Timing', -1500, 1500, 1, ' ms')}
   <div class="m-row">${['left', 'right'].map((k, i) => `<label>Trim ${i ? 'end' : 'start'} (s)<input type="number" data-frame="${k}" min="0" step=".001" value="${sec(t[k])}"/></label>`).join('')}</div>
   <small>Trimming silences the edges without moving the performance. Negative timing moves it earlier.</small>
  </details>
  <details><summary>Track effects</summary>
   ${range('cut', 'Low cut', 0, 240, 1, ' Hz')}${range('low', 'Bass', -10, 10, 1, ' dB')}${range('high', 'Clarity', -10, 10, 1, ' dB')}${range('compress', 'Compression', 0, 100, 1, '%')}${range('room', 'Room reverb', 0, 70, 1, '%')}
   <button id="m-reset">Reset effects</button></details>
  <details><summary>Download track</summary><div class="m-row">
   <button id="m-raw" ${t.src ? '' : 'data-off="yes"'}>Original WAV</button>
   <button id="m-print" ${t.src ? '' : 'data-off="yes"'}>With effects</button></div></details>
  <div class="m-row"><button class="link" id="m-revert">Undo track edit</button><button class="link m-danger" id="m-delete">Delete track</button></div>`;
    el('m-name').onchange = guard((e) => change(() => (t.name = e.target.value.trim() || t.role)));
    el('m-delete').onclick = guard(async () => {
      if (confirm('Remove ' + t.name + '? Undo will restore it.'))
        await change(() => (p.tracks = p.tracks.filter((x) => x !== t)));
    });
    el('m-revert').onclick = guard(async () => {
      const older = p.undo
        .slice()
        .reverse()
        .map((v) => v.find((x) => x.id === t.id))
        .find((x) => x && JSON.stringify(x) !== JSON.stringify(t));
      if (!older)
        return msg('No earlier edit on this track. Use Undo to remove the last addition.');
      await change(() => Object.assign(t, structuredClone(older)));
    });
    el('m-reset').onclick = guard(() =>
      change(() => Object.assign(t, { low: 0, high: 0, cut: 0, compress: 0, room: 0 })),
    );
    el('m-rec').onclick = guard(() => record(t));
    el('m-replace').onclick = () => pick(t);
    el('m-raw').onclick = guard(() => exportSong(t, true));
    el('m-print').onclick = guard(() => exportSong(t));
    for (const x of root.querySelectorAll('[data-param],[data-frame]')) {
      const k = x.dataset.param || x.dataset.frame;
      const original = () => (x.dataset.frame ? sec(t[k]) : t[k]);
      if (x.dataset.param) x.oninput = () => (el('m-o-' + k).value = x.value + x.dataset.unit);
      x.onchange = guard(async () => {
        const v = x.valueAsNumber,
          frames = x.dataset.frame ? Math.round(v * r()) : v;
        const check = { ...t, [k]: frames };
        if (
          !Number.isFinite(frames) ||
          v < +x.min ||
          (x.max && v > +x.max) ||
          ((check.left || check.right) && check.left + check.right >= t.frames) ||
          A.range(check, r()).end > r() * 600 ||
          (t.frames && A.range(check, r()).end <= 0)
        ) {
          x.value = original();
          if (x.dataset.param) x.oninput();
          return msg('Keep part of the track on the ten-minute timeline.');
        }

        await change(() => (t[k] = frames), false);
        el('m-seek').max = sec(total());
        el('m-dur').textContent = fmt(sec(total()));
        cursor = Math.min(cursor, sec(total()));
        time();
        timeline.refresh();
        controls();
      });
    }
  }
  el('m-title').onchange = guard(async (e) => {
    p.title = e.target.value.trim() || 'New session';
    e.target.value = p.title;
    await save();
  });
  el('m-master').onchange = guard(async (e) => {
    p.master = e.target.checked;
    await save();
  });
  el('m-undo').onclick = guard(async () => {
    if (!p.undo.length) return;
    const store = db,
      project = p,
      old = store.sources(project);
    p.tracks = p.undo.pop();
    draw();
    await save();
    await store.prune(project, old);
    msg('Change undone.');
  });
  el('m-add').onclick = guard(async () => {
    const t = fresh(el('m-role').value);
    await change(() => {
      p.tracks.push(t);
      sel = t.id;
    });
    msg('Tap Record or import an existing take.');
    editorFocus();
  });
  async function openProject(next) {
    if (next.rate !== context().sampleRate)
      throw Error('Open this session with its original audio device.');
    p = next;
    timeline.reset();
    cursor = 0;
    sel = null;
    el('m-shelf').hidden = true;
    await save();
    draw();
    msg('Project opened.');
  }
  el('m-new').onclick = guard(async () => {
    if (confirm('Start a new session? The current one stays in Projects.')) {
      await save();
      await openProject(newProject());
    }
  });
  el('m-projects').onclick = guard(async () => {
    const list = el('m-shelf');
    list.hidden = !list.hidden;
    if (list.hidden) return;
    list.replaceChildren();
    for (const item of await db.projects()) {
      const row = document.createElement('div');
      row.className = 'm-row';
      row.innerHTML =
        '<button>' +
        esc(item.title) +
        ' · ' +
        item.tracks.length +
        ' tracks · ' +
        new Date(item.updated).toLocaleDateString() +
        '</button><button>Delete</button>';
      row.firstChild.onclick = guard(async () => {
        if (mode) return;
        await save();
        await openProject(await db.get('meta', 'project:' + item.id));
      });
      row.lastChild.onclick = guard(async () => {
        if (mode) return;
        if (item.id === p.id) return msg('Open another project before deleting this one.');
        if (confirm('Permanently delete ' + item.title + ' and all its recordings?')) {
          await db.remove(item);
          row.remove();
        }
      });
      list.append(row);
    }
  });
  let replacing;
  function pick(t) {
    picking = true;
    replacing = t;
    el('m-input').click();
  }
  el('m-file').onclick = () => pick(null);
  function begin(t, kind, channels, start) {
    return {
      project: p.id,
      kind,
      track: {
        ...t,
        src: id(),
        frames: 0,
        ch: channels,
        at: start,
        left: 0,
        right: 0,
        ms: 0,
        peaks: [],
      },
    };
  }
  function append(take, chunk, index) {
    const t = take.track;
    t.frames += chunk[0].length;
    // The end of a track must always remain inside the project.
    if (take.kind === 'import' && A.range(t, r()).end > 600 * r()) t.ms = 0;
    for (let j = 0; j < chunk[0].length; j += Math.round(r() / 20)) {
      let peak = 0;
      for (const ch of chunk)
        for (let k = j; k < Math.min(j + Math.round(r() / 20), ch.length); k++)
          peak = Math.max(peak, Math.abs(ch[k]));
      t.peaks.push(Math.round(peak * 1000) / 1000);
      if (mode === 'recording') el('m-meter').value = peak;
    }
    return db.append(take, index, chunk);
  }
  async function importBlocks(t, ch, n, read) {
    if (n > 600 * r() || n < 1 || (!p.tracks.includes(t) && p.tracks.length >= maxTracks))
      throw Error('Choose up to ten minutes of audio and no more than 12 tracks.');
    const take = begin(t, 'import', ch, Math.min(t.at, 600 * r() - n)),
      size = A.block(r());
    try {
      for (let at = 0; at < n; at += size) {
        if (!active) throw Error('Import interrupted.');
        await append(take, await read(at, Math.min(n - at, size)), at / size);
        msg('Importing · ' + Math.round((100 * take.track.frames) / n) + '%');
      }
    } catch (e) {
      await db.cancel(take.track.src);
      throw e;
    }
    await accept(take);
    msg('Track saved. Tap Play to listen.');
  }
  async function fromBuffer(t, b) {
    if (b.sampleRate !== r()) throw Error('Audio rate mismatch.');
    return importBlocks(t, b.numberOfChannels, b.length, (start, n) =>
      Array.from({ length: b.numberOfChannels }, (_, i) =>
        b.getChannelData(i).slice(start, start + n),
      ),
    );
  }
  // PCM WAVs at the project rate stream in blocks. Compressed formats decode one file at a time.
  async function fromFile(t, file) {
    if (file.size > 250 * 1024 * 1024) throw Error('Choose a file up to 250 MB.');
    const head = new DataView(await file.slice(0, 65536).arrayBuffer());
    let format, ch, rate, bytes;
    if (
      head.byteLength > 44 &&
      head.getUint32(0) === 0x52494646 &&
      head.getUint32(8) === 0x57415645
    ) {
      for (let i = 12; i + 8 <= head.byteLength; ) {
        const tag = head.getUint32(i),
          len = head.getUint32(i + 4, true);
        i += 8;
        if (tag === 0x666d7420 && len >= 16 && i + 16 <= head.byteLength) {
          format = head.getUint16(i, true);
          ch = head.getUint16(i + 2, true);
          rate = head.getUint32(i + 4, true);
          bytes = head.getUint16(i + 14, true) / 8;
          if (format === 65534 && len >= 40 && i + 40 <= head.byteLength)
            format = head.getUint16(i + 24, true);
        }
        if (
          tag === 0x64617461 &&
          format === 1 &&
          [2, 3, 4].includes(bytes) &&
          [1, 2].includes(ch) &&
          rate === r() &&
          len % (ch * bytes) === 0 &&
          i + len <= file.size
        ) {
          return importBlocks(t, ch, len / (ch * bytes), async (start, n) => {
            const off = i + start * ch * bytes,
              block = new DataView(await file.slice(off, off + n * ch * bytes).arrayBuffer());
            return Array.from({ length: ch }, (_, c) => {
              const a = new Float32Array(n);
              for (let j = 0; j < n; j++) {
                const k = (j * ch + c) * bytes;
                a[j] =
                  bytes === 2
                    ? block.getInt16(k, true) / 32768
                    : bytes === 3
                      ? (block.getInt8(k + 2) * 65536 + block.getUint16(k, true)) / 8388608
                      : block.getInt32(k, true) / 2147483648;
              }
              return a;
            });
          });
        }
        i += len + (len % 2);
      }
    }
    await fromBuffer(t, await decode(file, 600));
  }
  el('m-input').oncancel = () => {
    picking = false;
  };
  el('m-input').onchange = guard(async (e) => {
    picking = false;
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || mode) return;
    if (replacing?.src && !confirm('Replace this take? Undo keeps the previous audio.')) return;
    const t = replacing || fresh(el('m-role').value);
    if (!replacing) t.name = file.name.replace(/\.[^.]+$/, '').slice(0, 64);
    busy('import');
    try {
      await fromFile(t, file);
      if (p.tracks.length === 1) el('m-role').value = 'Lead vocal';
    } finally {
      busy('');
    }
  });
  el('m-copy').onclick = guard(async () => {
    if (p.tracks.length + (state.voice ? 2 : 1) > maxTracks)
      return msg('Make space for the Simple Mode tracks first.');
    busy('import');
    try {
      const backing = fresh('Backing track');
      backing.vol = Number(el('music-volume').value);
      backing.name = el('source-title').textContent.slice(0, 64) || backing.name;
      await fromBuffer(backing, state.instrument);
      if (state.voice) {
        const voice = fresh('Lead vocal');
        voice.vol = Number(el('voice-volume').value);
        voice.ms = Number(el('offset').value);
        if (A.range({ ...voice, frames: state.voice.length }, r()).end > r() * 600) voice.ms = 0;
        await fromBuffer(voice, state.voice);
        msg(
          'Backing and original vocal copied. Import your enhanced WAV separately if you prefer it.',
        );
      }
    } finally {
      busy('');
    }
  });
  async function exportSong(t, raw = false) {
    const job = ++token;
    busy('export');
    try {
      const data = await A.render(
        db,
        t ? [{ ...t, mute: false, solo: false }] : p.tracks,
        r(),
        !t && p.master,
        (v) => msg('Creating WAV · ' + Math.round(v * 100) + '%'),
        raw,
        () => token === job,
      );
      saveBlob(data, (t ? t.name + (raw ? ' original' : ' mix') : p.title) + '.wav');
      msg('WAV ready. Check your downloads.');
    } finally {
      busy('');
    }
  }
  el('m-export').onclick = guard(() => exportSong());
  function latency() {
    const n = el('m-latency').valueAsNumber;
    if (Number.isFinite(n)) return A.limit(n, 0, 1500);
    const ctx = context();
    return Math.round(
      1000 * ((ctx.outputLatency || 0) + (ctx.baseLatency || 0) + (device?.latency || 0)),
    );
  }
  el('m-inputs').onclick = guard(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      el('m-device').length = 1;
      for (const d of devices.filter((d) => d.kind === 'audioinput'))
        el('m-device').add(new Option(d.label || 'Audio input', d.deviceId));
    } finally {
      stream.getTracks().forEach((t) => t.stop());
    }
  });
  el('m-seek').oninput = (e) => {
    cursor = +e.target.value;
    time();
  };
  el('m-zero').onclick = () => {
    cursor = 0;
    time();
  };
  function endSound(s) {
    clearInterval(s.timer);
    s.stopped = true;
    const now = context().currentTime;
    s.gain.gain.cancelScheduledValues(now);
    s.gain.gain.setTargetAtTime(0, now, 0.002);
    for (const node of s.nodes) node.stop(now + 0.012);
    setTimeout(() => {
      s.bus?.port.postMessage('stop');
      s.bus?.disconnect();
      s.gain.disconnect();
    }, 32);
  }
  function finish(s, reason) {
    if (!s || s !== session || s.stopped) return;
    endSound(s);
    if (s.capture) {
      busy('saving');
      msg('Saving your take…');
      s.capture.port.postMessage('stop');
      s.timeout = setTimeout(
        () => s.finalize('Recording interrupted. Saved the received audio.'),
        1300,
      );
      if (reason) s.reason = reason;
    } else {
      session = null;
      s.stream?.getTracks().forEach((t) => t.stop());
      if (mode === 'playing')
        cursor = A.limit(context().currentTime - s.start + s.from, 0, sec(total()));
      if (cursor >= sec(total()) - 0.015) cursor = 0;
      time();
      busy('');
      msg(reason || 'Stopped.');
    }
  }
  function stop() {
    token++;
    virtual?.stop();
    if (session) finish(session);
  }
  el('m-stop').onclick = stopAll;
  async function playback(s, tracks, duration, lead) {
    const ctx = context(),
      rate = r(),
      head = Math.round(cursor * rate);
    // Read independent lanes concurrently. All channels use one sample clock,
    // and mutes/faders stay responsive even with seconds of audio scheduled.
    s.bus = new AudioWorkletNode(ctx, 'multi-bus', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: 2,
      channelCountMode: 'explicit',
      outputChannelCount: [2],
      processorOptions: { master: p.master },
    });
    s.bus.connect(s.gain);
    s.bus.onprocessorerror = () =>
      finish(s, 'Playback interrupted. Your original tracks are safe.');
    const lanes = tracks.map((track) => {
      const split = ctx.createChannelSplitter(2),
        join = ctx.createChannelMerger(2);
      const levels = [0, 1].map((c) => {
        const level = ctx.createGain();
        split.connect(level, c);
        level.connect(join, 0, c);
        return level.gain;
      });
      join.connect(s.bus);
      const stream = A.mix(
        db,
        [{ ...track, mute: false, solo: false, vol: 100, pan: 0 }],
        rate,
        head,
        duration,
        () => !s.stopped,
      );
      return { split, track, levels, stream };
    });
    s.setLevels = () => {
      const audible = A.audible(tracks);
      for (const { track, levels } of lanes) {
        const { L, R } = A.gains(track, audible.includes(track));
        levels[0].setTargetAtTime(L, ctx.currentTime, 0.006);
        levels[1].setTargetAtTime(R, ctx.currentTime, 0.006);
      }
    };
    s.setLevels();
    async function readBlock() {
      const data = await Promise.all(lanes.map((l) => l.stream.next()));
      if (!data.length || data[0].done || s.stopped) return { done: true };
      const value = data.map(({ value }) => {
        const buffer = ctx.createBuffer(2, value[0].length, rate);
        buffer.copyToChannel(value[0], 0);
        buffer.copyToChannel(value[1], 1);
        return buffer;
      });
      return { done: false, value };
    }
    const queue = [];
    for (let i = 0; i < 5; i++) {
      const item = await readBlock();
      if (item.done) break;
      queue.push(item.value);
    }
    if (s.stopped) return;
    s.start = Math.ceil((ctx.currentTime + lead) * rate) / rate;
    s.from = head / rate;
    s.next = s.start;
    s.end = s.start + (duration - head) / rate;
    function schedule(buffers) {
      for (const [i, buffer] of buffers.entries()) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(lanes[i].split);
        source.onended = () => {
          s.nodes.delete(source);
          source.disconnect();
        };
        s.nodes.add(source);
        source.start(s.next);
      }
      s.next += buffers[0].duration;
    }
    s.gain.gain.setValueAtTime(0, s.start);
    s.gain.gain.linearRampToValueAtTime(1, s.start + 0.006);
    queue.forEach(schedule);
    let reading = false,
      done = false;
    s.timer = setInterval(async () => {
      if (s.stopped) return;
      const now = ctx.currentTime;
      time(s.from + Math.max(0, now - s.start));
      if (s.capture)
        msg(
          now < s.start
            ? 'Get ready…'
            : '● Recording · ' +
                s.take.track.name +
                (s.stream && s.take.track.frames > r() && !s.take.track.peaks.some((v) => v > 0)
                  ? ' · Check input level'
                  : ''),
        );

      if (now >= s.end && !s.capture) {
        finish(s, 'Playback finished.');
        return;
      }
      if (!reading && !done && s.next - now < 2.1) {
        reading = true;
        try {
          const item = await readBlock();
          done = item.done;
          if (!s.stopped && !done) {
            if (s.next <= ctx.currentTime + 0.006)
              return finish(s, 'Playback fell behind. Close other apps and try again.');
            schedule(item.value);
          }
        } catch (e) {
          finish(s, e.message);
        } finally {
          reading = false;
        }
      }
    }, 50);
  }
  async function start(t, keys = false) {
    if (mode) return;
    if (!t && !A.audible(p.tracks).some((x) => x.frames))
      return msg('Unmute a recorded track to listen.');
    if (!t && cursor >= sec(total()) - 0.01) cursor = 0;
    // An overdub immediately after playback starts with the backing, even on a fresh track.
    if (t && total() && cursor >= sec(total()) - 0.01) cursor = 0;
    const valid = claimAudio(),
      ctx = context();
    const s = (session = { keys, nodes: new Set(), gain: ctx.createGain(), stopped: false });
    s.gain.connect(ctx.destination);
    busy('opening');
    msg('Preparing audio…');
    try {
      await ctx.resume();
      {
        if ((t && !keys && !navigator.mediaDevices?.getUserMedia) || !ctx.audioWorklet)
          throw Error('Use a current browser with microphone access.');
        if (!held)
          held = ctx.audioWorklet.addModule('/web/pro-capture.js').catch((e) => {
            held = null;
            throw e;
          });
        await held;
        if (s.stopped) return;
      }
      if (t && !keys) {
        const stereo = el('m-stereo').checked;
        s.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            channelCount: stereo ? 2 : 1,
            ...(el('m-device').value ? { deviceId: { exact: el('m-device').value } } : {}),
          },
        });
        if (s.stopped) {
          s.stream.getTracks().forEach((x) => x.stop());
          return;
        }
        device = s.stream.getAudioTracks()[0].getSettings();
        s.channels = stereo && device.channelCount === 2 ? 2 : 1;
        s.input = ctx.createMediaStreamSource(s.stream);
      }
      if (!valid() || document.hidden || s.stopped) {
        finish(s);
        return;
      }
      const tracks = p.tracks.filter((x) => x.id !== t?.id && x.frames);
      const duration = t ? 600 * r() : total();
      if (t && cursor >= 599.95) throw Error('Move the playhead earlier to record.');
      // Do not schedule silence after the backing ends. Keep the recording clock running.
      await playback(s, tracks, Math.min(A.length(tracks, r()), duration), t ? 1 : 0.08);
      if (s.stopped) return;
      if (!t) {
        busy('playing');
        msg('Playing · adjust volume, pan, mute or solo.');
        return;
      }
      const ch = keys ? 2 : s.channels;
      const take = (s.take = begin(t, 'take', ch, Math.round(s.from * r())));
      const lag = keys ? 0 : latency(),
        start = Math.round((s.start + lag / 1000) * r()),
        end = start + duration - take.track.at;
      s.capture = new AudioWorkletNode(ctx, 'multi-take', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: ch,
        channelCountMode: 'explicit',
        processorOptions: { start, end, channels: ch, size: A.block(r()) },
      });
      const input = keys ? virtual.output() : s.input;
      let writes = Promise.resolve(),
        finalizing = false,
        failedChunk,
        unsaved = [];
      s.finalize = async (reason) => {
        if (finalizing) return;
        finalizing = true;
        clearTimeout(s.timeout);
        if (!s.stopped) endSound(s);
        busy('saving');
        s.capture.port.onmessage = null;
        s.capture.disconnect();
        try {
          input.disconnect(s.capture);
        } catch {}
        s.stream?.getTracks().forEach((x) => x.stop());
        virtual?.release();
        try {
          await writes;
          if (take.track.frames) {
            await accept(take);
            msg(
              reason ||
                s.reason ||
                'Take saved · ' +
                  sec(take.track.frames).toFixed(1) +
                  ' s · ' +
                  lag +
                  ' ms correction.',
            );
          } else msg('No sound captured. Your previous take is safe.');
          if (failedChunk) {
            emergency(unsaved, take.track);
            msg('Storage full. Download the unsaved ending now. Earlier audio was kept.');
          }
        } catch (e) {
          error(e);
        } finally {
          session = null;
          busy('');
          draw();
          timeline.reveal();
          time();
        }
      };
      s.capture.port.onmessage = ({ data }) => {
        if (data.peak !== undefined) {
          const t = take.track;
          if (!s.stopped && !failedChunk) {
            el('m-meter').value = data.peak;
            timeline.pulse(t, data);
          }
          return;
        }
        if (data.done) {
          s.finalize();
          return;
        }
        writes = writes.then(async () => {
          if (failedChunk) {
            unsaved.push(data.chunk);
            return;
          }
          const old = take.track.frames,
            count = take.track.peaks.length;
          try {
            await append(take, data.chunk, data.index);
            el('m-save').textContent = '✓ Saved through ' + atTime(sec(take.track.frames));
          } catch (e) {
            take.track.frames = old;
            take.track.peaks.length = count;
            failedChunk = true;
            unsaved.push(data.chunk);
            finish(s);
          }
        });
      };
      s.capture.onprocessorerror = () => finish(s, 'Microphone stopped. Check the saved take.');
      if (s.stream)
        s.stream.getAudioTracks()[0].onended = () =>
          finish(s, 'Input disconnected. Check your take.');
      input.connect(s.capture);
      s.capture.connect(ctx.destination);
      timeline.render(take.track);
      time();
      busy('recording');
      timeline.reveal();
      const top = el('m-transport').getBoundingClientRect().height + 8;
      el('m-timeline').style.scrollMarginTop = top + 'px';
      el('m-timeline').scrollIntoView({ block: 'start' });
      msg('Get ready…');
    } catch (e) {
      if (s.stopped) return;
      if (s.capture && !s.finalize) s.capture = null;
      finish(
        s,
        e.name === 'NotAllowedError'
          ? 'Allow microphone access to record. Your previous take is safe.'
          : e.message,
      );
    }
  }
  function emergency(chunks, t) {
    const b = document.createElement('button');
    b.textContent = 'Save unsaved audio ending';
    b.onclick = guard(async () => {
      const frames = chunks.reduce((n, c) => n + c[0].length, 0);
      const file = await A.render(
        { get: (_, k) => chunks[k[1]] },
        [{ ...t, frames }],
        r(),
        false,
        () => {},
        true,
      );
      saveBlob(file, 'Recovered ending.wav');
    });
    root.prepend(b);
  }
  async function record(t, keys = false) {
    if (t.src && !keys && t.role === 'Backing track') {
      if (p.tracks.length >= maxTracks) return msg('Choose an empty vocal track to keep your backing.');
      if (!confirm('Keep this backing track playing and record a new lead vocal above it?')) return;
      t = fresh('Lead vocal');
    }
    if (t.src && !confirm('Record a new take on this track? Undo keeps your previous recording.'))
      return;
    if (!keys && !el('m-permission').checked) {
      el('m-permission').scrollIntoView({ block: 'center' });
      el('m-permission').focus({ preventScroll: true });
      return msg('Confirm recording permission before starting.');
    }
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    await start(t, keys);
  }
  el('m-play').onclick = guard(() => start());
  document.addEventListener('visibilitychange', () => {
    if (!active) return;
    if (document.hidden) {
      stop();
      if (waiting) {
        cancelWait();
        paused = true;
      }
    } else if (paused) load();
  });
  window.addEventListener('pagehide', stop);
  document.addEventListener('freeze', () => {
    if (active && document.hidden) yieldEditor();
  });
  window.addEventListener('beforeunload', (e) => {
    if (failed || session?.capture || mode === 'import') {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  virtual = window.bandKeys({
    host: el('m-keys'),
    context,
    msg,
    claim: hooks.notifyOtherTabs,
    mode: () => (!db ? 'opening' : mode),
    allowed: () =>
      active && db && (!mode || mode === 'playing' || (session?.keys && mode === 'recording')),
    begin: guard(async (name, replace) => {
      if (mode) return;
      if (replace && !track()) return msg('Select a track first.');
      if (!replace && p.tracks.length >= maxTracks)
        return msg('Free a track or choose Replace selected track.');
      const t = replace
        ? { ...track() }
        : fresh(name === 'Drums & percussion' ? 'Percussion' : 'Keyboard');
      t.name = name;
      await record(t, true);
    }),
  });
  return { route, stop, locked: () => !!mode };
};
