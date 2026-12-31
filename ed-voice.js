// George: a free British voice that runs on this device. It is the Piper voice
// "northern_english_male" (OpenSLR 83, CC BY-SA 4.0). A worker, so that making
// speech does not freeze Ed's animation. Downloaded once, then kept by the browser.
import * as piper from 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.3/+esm';

const VOICE = 'en_GB-northern_english_male-medium';
let loading = null;
function load() {
  loading = loading || (async () => {
    await piper.download(VOICE, (p) => {
      if (p.total && /onnx$/.test(p.url)) postMessage({ progress: Math.round(p.loaded * 100 / p.total) });
    });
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
