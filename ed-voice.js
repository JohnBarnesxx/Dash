// George: a free British voice that runs on this device. It is the Piper voice
// "northern_english_male" (OpenSLR 83, CC BY-SA 4.0). A worker, so that making
// speech does not freeze Ed's animation. Downloaded once, then kept by the browser.
import * as piper from 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.3/+esm';

const VOICE = 'en_GB-northern_english_male-medium';
let loading = null;

// Older Safari cannot save files the way the library does. It then leaves an
// empty file behind and reads that forever after, so the download never works.
const handle = self.FileSystemFileHandle && self.FileSystemFileHandle.prototype;
if (handle && !handle.createWritable && handle.createSyncAccessHandle) {
  handle.createWritable = async function () {
    const file = this;
    let data;
    return {
      write: async (blob) => { data = blob; },
      close: async () => {
        const bytes = new Uint8Array(await data.arrayBuffer());
        const access = await file.createSyncAccessHandle();
        try { access.truncate(0); access.write(bytes, { at: 0 }); access.flush(); } finally { access.close(); }
      },
    };
  };
}

// Clears files left empty by a failed save, so they are fetched again.
async function removeEmpty() {
  try {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('piper');
    const empty = [];
    for await (const [name, file] of dir.entries()) if (file.kind === 'file' && !(await file.getFile()).size) empty.push(name);
    for (const name of empty) await dir.removeEntry(name);
  } catch { /* nothing saved yet */ }
}
function load() {
  loading = loading || (async () => {
    await removeEmpty();
    await piper.download(VOICE, (p) => {
      if (p.total && /onnx$/.test(p.url)) postMessage({ progress: Math.round(p.loaded * 100 / p.total) });
    });
    await removeEmpty();
    // The first sentence is slow to prepare, so get that over with now.
    await piper.predict({ voiceId: VOICE, text: 'Ready.' });
  })().catch((e) => { loading = null; throw e; });
  return loading;
}

onmessage = async (event) => {
  const { id, text } = event.data;
  try {
    await load();
    // An empty request only gets him ready.
    const wav = text ? await (await piper.predict({ voiceId: VOICE, text })).arrayBuffer() : null;
    postMessage({ id, wav }, wav ? [wav] : []);
  } catch (e) {
    postMessage({ id, error: String((e && e.message) || e) });
  }
};
