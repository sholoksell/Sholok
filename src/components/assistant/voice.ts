/** Browser speech in and out. No audio leaves the page except through the browser's own speech service. */
export const SPEECH_LANG: Record<string, string> = { bn: "bn-BD", en: "en-US", hi: "hi-IN", ar: "ar-SA" };

export type VoiceError = "denied" | "unsupported" | "nothing" | "network" | "failed";

/**
 * Keeps listening through pauses: browsers end a session after a short silence, so it is restarted
 * until the customer stops, or nothing new is heard for `quietMs`.
 */
export function listen(lang: string, handlers: { text: (t: string) => void; error: (e: VoiceError) => void; end: () => void }, quietMs = 8000) {
  const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!Recognition) {
    handlers.error("unsupported");
    return null;
  }
  let done = false;
  let kept = "";
  let session = "";
  let timer = 0;
  let r: any = null;
  const whole = () => `${kept} ${session}`.replace(/\s+/g, " ").trim().slice(0, 2000);
  const finish = () => {
    if (done) return;
    done = true;
    window.clearTimeout(timer);
    handlers.end();
  };
  const stop = () => {
    window.clearTimeout(timer);
    try { r?.stop(); } catch { /* already stopped */ }
    finish();
  };
  const cancel = () => {
    done = true;
    window.clearTimeout(timer);
    try { r?.abort(); } catch { /* already stopped */ }
  };
  const waitForSilence = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { if (!whole()) handlers.error("nothing"); stop(); }, quietMs);
  };
  const start = () => {
    r = new Recognition();
    r.lang = SPEECH_LANG[lang] || "en-US";
    r.interimResults = true;
    r.continuous = true;
    r.onresult = (e: any) => {
      if (done) return;
      session = Array.from(e.results).map((x: any) => x[0].transcript).join(" ");
      handlers.text(whole());
      waitForSilence();
    };
    r.onerror = (e: any) => {
      if (done || e.error === "no-speech" || e.error === "aborted") return; // handled by onend
      handlers.error(e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture" ? "denied" : e.error === "network" ? "network" : "failed");
      finish();
    };
    r.onend = () => {
      if (done) return;
      kept = whole();
      session = "";
      try { start(); } catch { finish(); }
    };
    r.start();
  };
  try {
    start();
    waitForSilence();
  } catch {
    handlers.error("failed");
    return null;
  }
  return { stop, cancel };
}

const voices = () => new Promise<SpeechSynthesisVoice[]>(resolve => {
  const now = window.speechSynthesis.getVoices();
  if (now.length) return resolve(now);
  const ready = () => resolve(window.speechSynthesis.getVoices());
  window.speechSynthesis.addEventListener("voiceschanged", ready, { once: true });
  window.setTimeout(ready, 1500);
});

let generation = 0;

export function stopSpeaking() {
  generation += 1;
  window.speechSynthesis?.cancel();
}

/** Returns "no-voice" when this device cannot pronounce the language, instead of staying silent. */
export async function speakText(text: string, lang: string, onDone: () => void): Promise<"playing" | "no-voice" | "unsupported"> {
  if (!window.speechSynthesis) return "unsupported";
  stopSpeaking();
  const turn = generation;
  const code = SPEECH_LANG[lang] || "en-US";
  const all = await voices();
  if (turn !== generation) return "playing";
  const voice = all.find(v => v.lang.replace("_", "-") === code) || all.find(v => v.lang.toLowerCase().startsWith(code.slice(0, 2)));
  if (!voice && all.length) return "no-voice";
  // Long utterances are cut off by some browsers, so speak sentence by sentence.
  const parts = text.replace(/৳/g, lang === "bn" ? "টাকা " : "taka ").match(/[^.!?।\n]+[.!?।]?/g) || [text];
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part.trim());
    u.lang = code;
    if (voice) u.voice = voice;
    u.onerror = () => { if (turn === generation) onDone(); };
    if (i === parts.length - 1) u.onend = () => { if (turn === generation) onDone(); };
    window.speechSynthesis.speak(u);
  });
  return "playing";
}
