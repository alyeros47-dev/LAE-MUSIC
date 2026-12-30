// Projects reference immutable takes so edits and undo do not copy recordings.
window.openMulti = async function (separate = false) {
  // A separate session never reads or changes the other editor's pending take.
  const name = separate ? 'lae-multitrack-separate-v1' : 'lae-multitrack-v1';
  const db = await new Promise((resolve, reject) => {
    const q = indexedDB.open(name + '-' + document.body.dataset.owner, 1);
    q.onupgradeneeded = () => ['meta', 'pcm'].forEach((name) => q.result.createObjectStore(name));
    let expired = false;
    const timer = setTimeout(() => {
      expired = true;
      reject(Error('Device storage is slow to respond. Close older Studio tabs and retry.'));
    }, 12000);
    q.onsuccess = () => {
      clearTimeout(timer);
      if (expired) q.result.close();
      else resolve(q.result);
    };
    q.onerror = () => {
      clearTimeout(timer);
      reject(q.error);
    };
  });
  function write(fn, pcm = false) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(pcm ? ['meta', 'pcm'] : ['meta'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || Error('Storage unavailable'));
      try {
        fn(tx.objectStore('meta'), pcm && tx.objectStore('pcm'));
      } catch (e) {
        tx.abort();
        reject(e);
      }
    });
  }
  const get = (name, key) =>
    new Promise((resolve, reject) => {
      const q = db.transaction(name).objectStore(name).get(key);
      q.onsuccess = () => resolve(q.result);
      q.onerror = () => reject(q.error);
    });
  const projects = () =>
    new Promise((resolve, reject) => {
      const q = db
        .transaction('meta')
        .objectStore('meta')
        .getAll(IDBKeyRange.bound('project:', 'project;'));
      q.onsuccess = () => resolve(q.result.sort((a, b) => b.updated - a.updated));
      q.onerror = () => reject(q.error);
    });
  function save(project, final = false) {
    project.updated = Date.now();
    return write((meta) => {
      meta.put(project, 'project:' + project.id);
      meta.put(project.id, 'current');
      if (final) meta.delete('pending');
    });
  }
  function append(take, index, chunk) {
    return write((meta, pcm) => {
      pcm.put(chunk, [take.track.src, index]);
      meta.put(take, 'pending');
    }, true);
  }
  const drop = (pcm, src) =>
    pcm.delete(IDBKeyRange.bound([src, 0], [src, Number.MAX_SAFE_INTEGER]));
  const cancel = (src) =>
    write((meta, pcm) => {
      drop(pcm, src);
      meta.delete('pending');
    }, true);
  const sources = (p) => new Set([...p.tracks, ...p.undo.flat()].map((t) => t.src));
  async function remove(p) {
    await write((meta, pcm) => {
      meta.delete('project:' + p.id);
      for (const src of sources(p)) drop(pcm, src);
    }, true);
  }
  function prune(p, old) {
    const keep = sources(p);
    return write((meta, pcm) => {
      for (const src of old) if (!keep.has(src)) drop(pcm, src);
    }, true);
  }
  return { get, save, projects, append, cancel, remove, sources, prune, close: () => db.close() };
};
