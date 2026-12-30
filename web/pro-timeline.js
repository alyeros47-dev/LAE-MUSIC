// View over the existing frame-based mix. Dragging previews a copy, then commits
// one undoable edit. No canvas or duplicate audio buffer spans the whole song.
window.multiTimeline = function ({
  rate,
  tracks,
  selected,
  select,
  seek,
  commit,
  idle,
  mic,
  report,
}) {
  const $ = (id) => document.getElementById('m-' + id);
  const A = window.MultiAudio;
  const board = $('timeline'),
    list = $('tracks'),
    ruler = $('ruler'),
    bar = $('scroll');
  let rows = [],
    head = 0,
    origin = 0,
    span = 10,
    zoom = 1,
    full = 10,
    live,
    drag,
    width;
  const palette = ['#f4c16e', '#6cdaca', '#adabff', '#ff9985', '#82c3ff', '#e0adf5'];
  const stamp = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const range = (t) => A.range(t, rate());
  const pixel = (seconds) => ((seconds - origin) * width) / span;
  const clamp = A.limit;
  const step = () =>
    [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((x) => (x * width) / span >= 56) || 600;
  function surface(c) {
    const scale = Math.min(2, devicePixelRatio || 1),
      h = c.clientHeight;
    if (c.width !== Math.round(width * scale)) c.width = Math.round(width * scale);
    if (c.height !== Math.round(h * scale)) c.height = Math.round(h * scale);
    const g = c.getContext('2d');
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, width, h);
    const major = step(),
      minor = major / 4;
    for (let j = Math.ceil(origin / minor); j * minor <= origin + span; j++) {
      const x = Math.round(pixel(j * minor)),
        big = j % 4 === 0;
      g.fillStyle = c === ruler ? (big ? '#aca695' : '#605e59') : big ? '#ffffff1f' : '#ffffff09';
      g.fillRect(x, c === ruler ? h - (big ? 10 : 5) : 0, 1, h);
      if (c === ruler && big) {
        const s = Math.round(j * minor * 10) / 10;
        g.font = '11px ui-monospace, monospace';
        g.fillStyle = '#ddd9cf';
        g.fillText(stamp(s) + (major < 1 ? '.' + Math.round((s % 1) * 10) : ''), x + 4, 15);
      }
    }
    return [g, h];
  }
  function paint(row, t = row.t) {
    const [g, h] = surface(row.canvas),
      color = row.color;
    const { start, first, end } = range(t);
    const x = pixel(first / rate()),
      right = pixel(end / rate());
    if (!t.frames) {
      g.font = '13px system-ui';
      g.fillStyle = t === live ? '#ffaca4' : '#99979b';
      g.fillText(t === live ? 'Get ready…' : 'Empty track', 12, h / 2 + 5);
      return;
    }
    if (right < 0 || x > width) return;
    const active = t.id === (live?.id || selected());
    g.fillStyle = color + (active ? '3b' : '20');
    g.fillRect(x, 5, right - x, h - 10);
    g.strokeStyle = color + (active ? 'e0' : '66');
    g.strokeRect(x + 0.5, 5.5, Math.max(0, right - x - 1), h - 11);
    g.save();
    g.beginPath();
    g.rect(x, 6, right - x, h - 12);
    g.clip();
    g.fillStyle = color;
    g.fillRect(x, h / 2, right - x, 1);
    // Peaks are stored in 50 ms bins by the recorder and file importer.
    const dx = width / span / 20,
      base = pixel(start / rate());
    const lo = Math.max(0, Math.floor(-base / dx));
    const hi = Math.min(t.peaks.length, Math.ceil((width - base) / dx));
    for (let i = lo; i < hi; i++) {
      const level = Math.max(0.5, Math.min(1, t.peaks[i]) * (h / 2 - 8));
      const a = Math.floor(base + i * dx);
      g.fillRect(
        a,
        h / 2 - level,
        Math.max(1, Math.ceil(base + (i + 1) * dx) - a - (dx > 3 ? 1 : 0)),
        2 * level,
      );
    }
    if (active && !live && right - x > 38) {
      for (const handle of [x, right - 10]) {
        g.fillStyle = color;
        g.fillRect(handle, h / 2 - 13, 10, 26);
        g.fillStyle = '#151517';
        g.fillRect(handle + 4, h / 2 - 7, 2, 14);
      }
    }
    g.restore();
  }
  function place() {
    const x = pixel(head);
    $('needle').hidden = !rows.length || x < -1 || x > width + 1;
    $('needle').style.left = ruler.offsetLeft + clamp(x, 0, width - 2) + 'px';
  }
  function redraw() {
    width = ruler.clientWidth;
    if (!width) return;
    origin = clamp(origin, 0, full - span);
    bar.max = full - span;
    bar.value = origin;
    $('pan').hidden = full <= span;
    $('zoom').textContent = (span < 1 ? span.toFixed(2) : +span.toFixed(1)) + ' s';
    surface(ruler);
    rows.forEach((row) => paint(row));
    place();
  }
  function fit() {
    full = Math.min(600, Math.max(10, Math.ceil((A.length(tracks(), rate()) / rate()) * 1.03)));
    span = Math.max(0.5, full / zoom);
    origin = zoom === 1 ? 0 : clamp(origin, 0, full - span);

    redraw();
  }
  function clock(seconds, follow) {
    head = seconds;
    if (!width) return;
    if (live && head > full - 0.5 && full < 600)
      full = Math.min(600, full + Math.max(2, span * 0.5));
    if (follow && (head < origin || head > origin + span * 0.94) && full > span) {
      const next = clamp(head - span * 0.15, 0, full - span);
      if (Math.abs(next - origin) > 0.0001) {
        origin = next;
        redraw();
      }
    }
    place();
  }
  function zoomBy(factor) {
    const fraction = clamp((head - origin) / span, 0, 1);
    zoom = factor ? clamp(zoom * factor, 1, full / 0.5) : 1;
    span = full / zoom;
    origin = head - span * fraction;
    redraw();
  }
  $('in').onclick = () => zoomBy(2);
  $('out').onclick = () => zoomBy(0.5);
  $('fit').onclick = () => zoomBy(0);
  bar.oninput = () => {
    origin = Number(bar.value);
    redraw();
  };
  board.addEventListener(
    'wheel',
    (e) => {
      if (full <= span || !idle() || (!e.deltaX && !e.shiftKey)) return;
      e.preventDefault();
      origin += ((e.deltaX || e.deltaY) * span) / width;
      redraw();
    },
    { passive: false },
  );
  function coordinate(e) {
    return (
      origin + (clamp(e.clientX - ruler.getBoundingClientRect().left, 0, width) * span) / width
    );
  }
  function down(e, row) {
    if (!idle() || !e.isPrimary || e.button !== 0) return;
    const t = row?.t;
    let action = 'seek';
    if (t?.frames && selected() === t.id) {
      const { first, end } = range(t),
        a = pixel(first / rate()),
        b = pixel(end / rate());
      const x = pixel(coordinate(e));
      if (b - a > 38 && Math.abs(x - a) < 14 && a >= 0) action = 'left';
      else if (b - a > 38 && Math.abs(x - b) < 14 && b <= width + 1) action = 'right';
      else if (x >= a && x <= b) action = 'at';
    }
    drag = { row, action, x: e.clientX, pointer: e.pointerId, origin };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!drag || drag.pointer !== e.pointerId || !idle()) return;
    const { row, action, x } = drag;
    const delta = e.clientX - x;
    if (!drag.moved && Math.abs(delta) < 4) return;
    drag.moved = true;
    if (action === 'seek') {
      if (!row) seek(coordinate(e));
      else {
        origin = drag.origin - (delta * span) / width;
        redraw();
      }
      return;
    }
    const t = row.t,
      frames = Math.round(((delta * span) / width) * rate());
    const { start, end } = range(t);
    const minimum = Math.min(t.frames - t.left - t.right, Math.ceil(0.02 * rate()));
    let value;
    if (action === 'at')
      value = clamp(
        t.at + frames,
        Math.max(0, t.at - end + minimum),
        Math.min(600 * rate(), 600 * rate() - end + t.at),
      );
    if (action === 'left') value = clamp(t.left + frames, 0, t.frames - t.right - minimum);
    if (action === 'right')
      value = clamp(
        t.right - frames,
        Math.max(0, start + t.frames - 600 * rate()),
        Math.min(t.frames - t.left - minimum, start + t.frames - minimum),
      );
    drag.value = value;
    paint(row, { ...t, [action]: value });
    report(
      { at: 'Position', left: 'Trim start', right: 'Trim end' }[action] +
        ' · ' +
        (value / rate()).toFixed(3) +
        ' s',
    );
  }
  function up(e) {
    if (!drag || drag.pointer !== e.pointerId) return;
    const { row, action, value, moved } = drag;
    drag = null;
    if (!idle() || e.type !== 'pointerup') return redraw();
    if (!moved) {
      const at = coordinate(e);
      if (row && row.t.id !== selected()) select(row.t.id);
      seek(at);
    } else if (value !== undefined && row.t[action] !== value) {
      commit(row.t, action, value);
    }
  }
  function wire(c, row) {
    c.onpointerdown = (e) => down(e, row);
    c.onpointermove = move;
    c.onpointerup = c.onpointercancel = c.onlostpointercapture = up;
  }
  wire(ruler);
  function render(pending) {
    drag = null;
    live = pending && { ...pending, peaks: [] };
    const items = [...tracks()];
    if (live) {
      const index = items.findIndex((t) => t.id === live.id);
      if (index < 0) items.push(live);
      else items[index] = live;
    }
    const top = list.scrollTop;
    list.replaceChildren();
    $('empty').hidden = !!items.length;
    rows = items.map((t, i) => {
      const chosen = (live?.id || selected()) === t.id;
      const lane = document.createElement('div');
      lane.className = 'm-lane' + (chosen ? ' chosen' : '') + (t === live ? ' capturing' : '');
      const color = t === live ? '#ff8179' : palette[i % palette.length];
      lane.style.setProperty('--part', color);
      lane.innerHTML =
        '<div class="m-strip"><button data-select><span></span><strong></strong></button><div><button data-mute>M</button><button data-solo>S</button><button data-mic>●</button></div></div><canvas></canvas>';
      const canvas = lane.querySelector('canvas');
      const row = { t, lane, canvas, color };
      lane.querySelector('span').textContent = String(i + 1).padStart(2, '0');
      lane.querySelector('strong').textContent =
        t.name === 'Drums & percussion' && innerWidth <= 700 ? 'Drums' : t.name;
      const button = (key, label, pressed, run) => {
        const b = lane.querySelector('[data-' + key + ']');
        b.dataset[key] = t.id;
        b.title = label + ' · ' + t.name;
        b.setAttribute('aria-label', b.title);
        if (pressed !== null) b.setAttribute('aria-pressed', String(pressed));
        b.onclick = run;
      };
      button('select', 'Edit ' + t.role, chosen, () => select(t.id));
      button('mute', 'Mute', t.mute, () => commit(t, 'mute', !t.mute));
      button('solo', 'Solo', t.solo, () => commit(t, 'solo', !t.solo));
      button('mic', 'Record microphone', null, () => mic(t));
      canvas.setAttribute('aria-label', t.name + ' waveform');
      if (!A.audible(items).includes(t) && t !== live) lane.classList.add('quiet');
      wire(canvas, row);
      list.append(lane);
      return row;
    });
    list.scrollTop = top;
    if (live) {
      const lane = rows.find((row) => row.t === live).lane;
      list.scrollTop = lane.offsetTop;
      redraw();
    } else fit();
  }
  const observer = new ResizeObserver(redraw);
  observer.observe(ruler);
  observer.observe(list);
  return {
    render,
    clock,
    refresh: fit,
    reset: () => {
      zoom = 1;
      origin = 0;
    },
    reveal() {
      const lane = list.querySelector('.chosen');
      if (lane) list.scrollTop = lane.offsetTop;
    },
    pulse(t, data) {
      if (live?.id !== t.id || !width) return;
      live.frames = data.frames;
      live.peaks.push(data.peak);
      const row = rows.find((row) => row.t === live);
      paint(row);
    },
  };
};
