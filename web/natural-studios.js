/* Studio navigation, device-local projects and the independent stem audition desk. */
'use strict';
window.mountStudios = function (hooks) {
  const {
    $,
    text,
    audio,
    fmt,
    state,
    offline,
    context,
    claimAudio,
    announce,
    silence,
    stopAll,
    clearMusic,
    decode,
    draw,
    saveBlob,
    task,
    local,
    retryRead,
    stemFile,
    discard,
    uploadSong,
    transfer,
    musicSnapshot,
    musicRestore,
  } = hooks;
  const rooms = {
    recording: [
      'Music Recording',
      'Studio',
      'Record over a backing track, refine your voice and finish your song.',
    ],
    podcast: [
      'Podcast &',
      'Voice-over',
      'Record speech, edit pauses and export a polished episode.',
    ],
    stems: [
      'Stem Separation',
      'Studio',
      'Isolate vocals and instruments, then compare and download your tracks.',
    ],
  };
  const nav = [...document.querySelectorAll('[data-room]')];
  let room = 'recording',
    speechBusy = false,
    draftBusy = false;
  function path(name) {
    return offline ? '#' + name : '/studio/' + name;
  }
  function current() {
    const id = offline ? location.hash.slice(1) : location.pathname.split('/').pop();
    return Object.hasOwn(rooms, id) && (!offline || id !== 'stems') ? id : 'recording';
  }
  const basic = document.body.dataset.tier === 'basic';
  function upgrade() {
    if (locked()) return;
    silence();
    window.open('/studio/upgrade', '_blank', 'noopener');
  }
  if (basic) {
    $('pro-mode').onclick = upgrade;
    rooms.recording[2] = 'Bring an instrumental, sing along and download your mix.';
  }
  const pro = basic ? {locked:()=>false,stop(){},route(next){$('music-modes').hidden=next!=='recording';}} : window.mountMulti({...hooks, refreshNavigation: draftControls}, () => room, () => locked());
  function locked() {
    if(pro.locked()) return true;
    return (
      state.recording || state.busy || state.starting || state.waiting || speechBusy || draftBusy
    );
  }
  function draftControls() {
    for (const id of ['draft-name', 'draft-save', 'draft-open', 'new-project', 'clear-project'])
      $(id).disabled = locked();
    for (const btn of $('draft-list').querySelectorAll('button')) btn.disabled = locked();
    for (const a of nav) a.setAttribute('aria-disabled', String(!!locked()));
  }
  const podcast = basic ? {halt(){},microphoneBusy:()=>false} : window.mountPodcast({
    ...hooks,
    busyChanged(value) {
      speechBusy = value;
      draftControls();
      hooks.wake(value);
    },
  });
  const sc = (id) => $('stem-' + id),
    tell = (msg) => text('stem-status', msg),
    result = (msg) => text('stem-result', msg);
  let key,
    mode = 'compare',
    source,
    selected,
    clip,
    sourceName = '',
    aborter,
    seek = 0,
    playAt = 0,
    player;
  const names = {
    instrumental: 'Clear instrumental',
    stronger: 'Stronger removal',
    isolate: 'BS-RoFormer instrumental',
    vocals: 'Vocals',
    drums: 'Drums',
    bass: 'Bass',
    piano: 'Piano',
    other: 'Other instruments',
  };
  function update() {
    draftControls();
    const noticeOnly = room === 'stems' && !state.local;
    sc('notice').hidden = !noticeOnly;
    for (const panel of $('stems-room').querySelectorAll(':scope > section'))
      panel.hidden = !state.local;
    $('help').hidden = noticeOnly;
    $('privacy-text').closest('footer').hidden = noticeOnly;
    document.querySelector('.hero p').hidden = noticeOnly;
    const busy = locked();
    for (const id of ['pick', 'basic', 'full', 'isolate', 'offset', 'consent'])
      sc(id).disabled = busy;
    sc('examples').querySelector('a').toggleAttribute('inert', busy);
    sc('run').disabled = busy || !state.local || !source || !sc('consent').checked;
    sc('play').disabled = busy || !clip;
    sc('cursor').disabled = busy || !clip;
    for (const el of sc('list').querySelectorAll('button')) el.disabled = busy;
  }
  function stopStem(reset = false) {
    if (clip && sc('play').classList.contains('playing'))
      seek = Math.min(clip.duration, context().currentTime - playAt);
    if (reset || !clip || seek >= clip.duration) seek = 0;
    if (player) {
      hooks.auditionStop(player.node, player.gain);
      player = null;
      announce('Stopped');
    }
    sc('play').classList.remove('playing');
    sc('play').textContent = 'Play';
    sc('cursor').value = seek;
    text('stem-time', fmt(seek) + (clip ? ' / ' + fmt(clip.duration) : ''));
  }
  function route(next, initial = false) {
    if (!initial) {
      if (locked()) return false;
      silence();
      window.scrollTo(0, 0);
    }
    room = next;
    pro.route(next);
    for (const a of nav) {
      const id = a.dataset.room;
      a.href = path(id);
      a.hidden = !!offline && id === 'stems';
      if (id === room) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
      $(id + '-room').hidden = id !== room;
    }
    const [title, accent, description] = rooms[room],
      em = document.createElement('em');
    em.textContent = accent;
    document.querySelector('h1').replaceChildren(title + ' ', em);
    document.title = title + ' ' + accent + ' · LAE-MUSIC';
    document.querySelector('.hero p').textContent = description;
    document.querySelector('.kicker').textContent = 'NATURAL VOICE STUDIO';
    $('drafts').hidden = room === 'stems';
    text(
      'privacy-text',
      room === 'stems'
        ? 'Separated tracks expire after 30 minutes of inactivity. Save your files before leaving.'
        : 'Your voice stays on this device. Save your project or download your recording before leaving.',
    );
    $('draft-list').hidden = true;
    $('draft-list').replaceChildren();
    $('draft-name').value = projectNames[room] || '';
    text('draft-status', '');
    $('room-help').hidden = room === 'recording';
    $('music-help').hidden = room !== 'recording';
    text('room-title', title + ' ' + accent);
    text(
      'room-tip',
      room === 'podcast'
        ? 'Import a recording or confirm permission and tap Record. Use Pause for breaks, then Stop. Mark the start and end of a mistake and choose Cut selection. Preview the episode and save your WAV or MP3. Save a project to return to your edits.'
        : 'Upload a song you can process. Basic gives you vocals and two instrumental options when available. Full splits drums, bass, piano and other parts. Compare at the same point, save WAV files or take a backing track into Music.',
    );
    update();
    return true;
  }
  function visit(next) {
    if (basic && next === 'podcast') return upgrade();
    if (next === room) return;
    if (route(next)) history.pushState(null, '', path(next));
  }
  for (const a of nav)
    a.onclick = (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      visit(a.dataset.room);
    };
  window.addEventListener('popstate', () => {
    if (!route(current())) history.replaceState(null, '', path(room));
  });
  function resetTracks() {
    stopStem(true);
    if (key) discard(key);
    key = clip = selected = null;
    sc('list').replaceChildren();
    draw('stem-wave');
    text('stem-playing', 'No track selected');
    result('');
    sc('progress').hidden = true;
  }
  sc('pick').onclick = () => sc('input').click();
  sc('input').onchange = () => {
    const file = sc('input').files[0];
    sc('input').value = '';
    if (!file) return;
    if (!file.size || file.size > 250 * 1024 * 1024) {
      tell('Choose a file up to 250 MB.');
      return;
    }
    if (key && !confirm('Save any tracks you need first. Change this song?')) return;
    resetTracks();
    source = file;
    sc('offset').value = '0';
    previewRange();
    sourceName = file.name;
    sc('consent').checked = false;
    text('stem-name', sourceName);
    tell('Choose your separation and confirm permission.');
    update();
  };
  sc('examples').querySelector('a').onclick = () => {
    if (
      locked() ||
      ((key || state.voice || state.instrument || source) &&
        !confirm('Open the comparison page? Save any unsaved work here first.'))
    )
      return false;
  };
  sc('consent').onchange = () => {
    update();
    if (source && !key) tell(sc('consent').checked ? '' : 'Confirm permission before separating.');
  };
  function previewRange() {
    const offset = sc('offset').valueAsNumber;
    const ok = Number.isInteger(offset) && offset >= 0 && offset < 600;
    text(
      'stem-range',
      ok
        ? 'Selected passage · ' + fmt(offset) + ' – ' + fmt(offset + 8) + ' or the end of the song'
        : 'Enter a whole number from 0 to 599.',
    );
    return ok;
  }
  sc('offset').oninput = previewRange;
  const modes = ['basic', 'full', 'isolate'];
  for (const id of modes)
    sc(id).onclick = () => {
      mode = id === 'basic' ? 'compare' : id;
      for (const choice of modes) sc(choice).setAttribute('aria-pressed', String(id === choice));
      const preview = mode === 'isolate';
      sc('window').hidden = !preview;
      if (preview) previewRange();
      sc('run').lastChild.textContent = preview ? ' Separate excerpt' : ' Separate song';
      text(
        'stem-info',
        preview
          ? 'BS-RoFormer · Choose a part with singing. Only the excerpt is sent. Allow about 9 minutes, longer when busy. Keep this page open.'
          : id === 'basic'
            ? 'Compare clear and stronger vocal removal. Stronger may soften some instruments.'
            : 'Vocals, drums, bass, piano, other instruments and the combined backing track.',
      );
    };
  function playStem() {
    if (!clip || player || room !== 'stems') return;
    if (seek >= clip.duration - 0.02) seek = 0;
    const ac = context(),
      node = ac.createBufferSource(),
      gain = ac.createGain();
    gain.channelCount = 1;
    gain.channelCountMode = sc('mono').checked ? 'explicit' : 'max';
    node.buffer = clip;
    node.connect(gain).connect(ac.destination);
    player = { node, gain };
    node.onended = () => stopStem(true);
    playAt = ac.currentTime - seek;
    hooks.auditionStart(node, gain, seek);
    announce('Playing · ' + names[selected]);
    sc('play').classList.add('playing');
    sc('play').textContent = 'Pause';
  }
  sc('mono').onchange = () => {
    if (sc('play').classList.contains('playing'))
      player.gain.channelCountMode = sc('mono').checked ? 'explicit' : 'max';
  };
  sc('play').onclick = async () => {
    if (sc('play').classList.contains('playing')) return stopStem();
    const active = claimAudio();
    await context().resume();
    if (active()) playStem();
  };
  sc('cursor').oninput = () => {
    const t = Number(sc('cursor').value),
      resume = sc('play').classList.contains('playing');
    stopStem();
    seek = t;
    sc('cursor').value = t;
    text('stem-time', fmt(t) + ' / ' + fmt(clip.duration));
    if (resume) playStem();
  };
  setInterval(() => {
    if (room !== 'stems' || !sc('play').classList.contains('playing')) return;
    seek = context().currentTime - playAt;
    sc('cursor').value = seek;
    text('stem-time', fmt(seek) + ' / ' + fmt(clip.duration));
  }, 150);
  function showTracks(tracks) {
    for (const label of tracks) {
      const row = document.createElement('div'),
        heading = document.createElement('strong');
      row.className = 'stem-line';
      heading.textContent = names[label];
      row.append(heading);
      const backing = ['instrumental', 'stronger', 'isolate'].includes(label);
      for (const action of backing
        ? ['Listen', 'Save WAV', 'Use in Music']
        : ['Listen', 'Save WAV']) {
        const button = document.createElement('button');
        button.textContent = action;
        button.setAttribute('aria-label', action + ' · ' + names[label]);
        button.onclick = async () => {
          let use = false;
          await task('stem-result', async () => {
            const active = action === 'Listen' ? claimAudio() : null;
            stopStem();
            await context().resume();
            if (action === 'Save WAV') {
              const file = await stemFile(label, key, undefined, result);
              saveBlob(file, 'LAE-' + label + '.wav');
              result('WAV ready. Check Downloads.');
              return;
            }
            if (selected !== label) {
              const next = await decode(
                await stemFile(label, key, undefined, result),
                audio.MAX_SECONDS,
              );
              clip = next;
              selected = label;
              draw('stem-wave', clip);
              text('stem-playing', names[label]);
              sc('cursor').max = clip.duration;
              for (const item of sc('list').children) item.classList.toggle('chosen', item === row);
            }
            if (action === 'Listen') {
              if (!active()) return result('Playback stopped.');
              playStem();
              result('Switch tracks to compare at the same point.');
            } else use = transfer(clip, sourceName + ' · ' + names[label]);
          });
          if (use) visit('recording');
        };
        row.append(button);
      }
      sc('list').append(row);
    }
  }
  sc('cancel').onclick = () => aborter?.abort();
  sc('run').onclick = () => {
    if (!state.local || !source || !sc('consent').checked) return;
    if (mode === 'isolate' && !previewRange()) return sc('offset').focus();
    if (key && !confirm('Save any tracks you need before starting a new separation. Continue?'))
      return;
    task('stem-status', async () => {
      resetTracks();
      aborter = new AbortController();
      const signal = aborter.signal;
      sc('cancel').hidden = false;
      sc('progress').hidden = false;
      sc('progress').value = 0;
      try {
        tell('Opening song…');
        await uploadSong(
          signal,
          tell,
          (k) => {
            key = k;
          },
          { file: source, offset: sc('offset').valueAsNumber },
          mode,
        );
        for (;;) {
          await new Promise((r) => setTimeout(r, 1200));
          const data = await retryRead(() => local('status', key, { signal }), signal);
          if (data.state === 'failed')
            throw Error('Separation failed. The original is safe. Please try again.');
          if (data.state === 'ready') {
            sc('progress').value = 100;
            showTracks(data.tracks);
            tell(
              mode === 'isolate'
                ? 'Excerpt ready from ' +
                    fmt(sc('offset').valueAsNumber) +
                    '. Listen and save below.'
                : 'Tracks ready. Listen and save below.',
            );
            break;
          }
          sc('progress').value = data.progress;
          tell(
            (mode === 'isolate' ? 'BS-RoFormer · Keep this page open · ' : 'Separating tracks · ') +
              data.progress +
              '%',
          );
        }
      } catch (e) {
        resetTracks();
        tell(signal.aborted ? 'Separation cancelled.' : e.message);
      } finally {
        aborter = null;
        sc('cancel').hidden = true;
      }
    });
  };
  // Keep the lightweight list separate from the audio, including on small phones.
  const projectNames = {};
  const draftMessage = (m) => text('draft-status', m);
  const database = () =>
    new Promise((resolve, reject) => {
      const req = indexedDB.open('lae-studio-projects-' + document.body.dataset.owner, 1);
      req.onupgradeneeded = () => {
        for (const key of ['titles', 'audio']) req.result.createObjectStore(key);
      };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
    });
  async function store(mode, fn) {
    const db = await database();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(['titles', 'audio'], mode);
        tx.onabort = () => reject(tx.error);
        const r = fn(tx.objectStore('titles'), tx.objectStore('audio'));
        tx.oncomplete = () => resolve(r?.result);
      });
    } finally {
      db.close();
    }
  }
  async function operation(fn) {
    if (locked()) return;
    draftBusy = true;
    draftControls();
    const panel = $(room + '-room');
    panel.inert = true;
    try {
      await fn();
    } catch (e) {
      draftMessage(
        e.name === 'Error'
          ? e.message
          : 'Cannot use device storage. Save a WAV and check available space.',
      );
    } finally {
      panel.inert = false;
      draftBusy = false;
      draftControls();
    }
  }
  $('draft-name').oninput = () => {
    projectNames[room] = $('draft-name').value;
  };
  $('draft-save').onclick = () =>
    operation(async () => {
      if (state.melody && room === 'recording')
        throw Error('Use Save to melody history under your arrangement.');
      const title =
        $('draft-name').value.trim() ||
        (room === 'podcast' ? $('pod-name').value.trim() : '') ||
        'Untitled project';
      const id = crypto.randomUUID();
      const data = room === 'podcast' ? podcast.snapshot() : musicSnapshot();
      draftMessage('Saving on this device…');
      await store('readwrite', (titles, tracks) => {
        titles.put({ id, room, title, time: Date.now() }, id);
        tracks.put(data, id);
      });
      $('draft-name').value = projectNames[room] = title;
      draftMessage('Saved on this device. Open projects to return.');
      if (!$('draft-list').hidden) await list();
    });
  async function list() {
    const entries = await store('readonly', (titles) => titles.getAll());
    const target = $('draft-list');
    target.replaceChildren();
    target.hidden = false;
    for (const item of entries.filter((it) => it.room === room).sort((a, b) => b.time - a.time)) {
      const row = document.createElement('div'),
        name = document.createElement('span');
      row.className = 'draft-entry';
      name.textContent = item.title + ' · ' + new Date(item.time).toLocaleString();
      row.append(name);
      for (const action of ['Open', 'Delete']) {
        const btn = document.createElement('button');
        btn.textContent = action;
        btn.onclick = () =>
          operation(async () => {
            if (action === 'Delete') {
              if (!confirm('Delete this saved version from this device?')) return;
              await store('readwrite', (titles, tracks) => {
                titles.delete(item.id);
                tracks.delete(item.id);
              });
              await list();
              return;
            }
            const saved = await store('readonly', (_, tracks) => tracks.get(item.id));
            if (!saved) throw Error('This project is no longer available.');
            const ok = room === 'podcast' ? podcast.restore(saved) : await musicRestore(saved);
            if (ok) {
              $('draft-name').value = projectNames[room] = item.title;
              draftMessage('Project reopened.');
              window.scrollTo(0, 0);
            }
          });
        row.append(btn);
      }
      target.append(row);
    }
    draftMessage(
      target.children.length
        ? 'Each save keeps a new version.'
        : 'No saved projects for this studio in this browser.',
    );
  }
  $('draft-open').onclick = () => operation(list);
  for (const id of ['new-project', 'clear-project']) {
    $(id).onclick = () => {
      if (locked()) return;
      const reset = id === 'new-project';
      const question = reset
        ? 'Start a new project with default settings?'
        : 'Clear this project and keep your sound settings?';
      if (
        !confirm(
          question + ' Unsaved work in this studio will be removed. Saved projects will stay.',
        )
      )
        return;
      stopAll();
      if (room === 'recording') clearMusic(reset);
      else if (room === 'podcast') podcast.clear(reset);
      else {
        resetTracks();
        source = null;
        sourceName = '';
        sc('offset').value = '0';
        previewRange();
        sc('consent').checked = false;
        text('stem-name', 'Upload a full song');
        if (reset) {
          sc('basic').click();
          sc('mono').checked = false;
        }
        tell('');
      }
      $('draft-name').value = projectNames[room] = '';
      $('draft-list').hidden = true;
      $('draft-list').replaceChildren();
      draftMessage('');
      update();
      announce(reset ? 'New project' : 'Project cleared');
      window.scrollTo(0, 0);
    };
  }
  route(current(), true);
  return {
    update,
    microphoneBusy: podcast.microphoneBusy,
    stopOthers() {
      pro.stop();
      podcast.halt();
      stopStem();
    },
  };
};
