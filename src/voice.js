// Voice notes: speech to text with the browser's own speech recognition
// (Chrome's webkitSpeechRecognition). Note: Chrome does the recognising on
// Google's servers, so what you say while it is listening goes there. Nothing is
// recorded or kept by this app except the text.
//   const v = makeVoice({ onText(text, final), onState(listening), onError(code) })
//   v.toggle()
export function makeVoice({ onText, onState, onError, lang } = {}) {
  let rec = null;
  let listening = false;
  let heard = '';
  let quiet = 0;

  const stop = () => {
    clearTimeout(quiet);
    try {
      rec?.stop();
    } catch {
      /* already stopped */
    }
  };

  function start() {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition; // looked up each time, so a page can swap it in
    if (!Rec) return onError?.('unsupported');
    if (listening) return;
    heard = '';
    rec = new Rec();
    rec.lang = lang || navigator.language || 'en-GB';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onstart = () => {
      listening = true;
      onState?.(true);
    };
    rec.onresult = (e) => {
      let done = '';
      let live = '';
      for (const r of e.results) (r.isFinal ? (done += r[0].transcript) : (live += r[0].transcript));
      heard = (done + ' ' + live).replace(/\s+/g, ' ').trim();
      onText?.(heard, false);
      clearTimeout(quiet);
      quiet = setTimeout(stop, 4000); // four seconds of silence ends the note
    };
    rec.onerror = (e) => onError?.(e.error || 'error');
    rec.onend = () => {
      clearTimeout(quiet);
      listening = false;
      rec = null;
      onState?.(false);
      if (heard) onText?.(heard, true);
    };
    try {
      rec.start();
      quiet = setTimeout(stop, 9000); // nothing said at all
    } catch (err) {
      onError?.(String(err?.name || err));
    }
  }

  return {
    get supported() {
      return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    },
    get listening() {
      return listening;
    },
    start,
    stop,
    toggle: () => (listening ? stop() : start()),
  };
}
