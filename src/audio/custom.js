// Reads a user's own audio file: its length and how loud it is, so it can be levelled like the built-in tracks.
export const AUDIO_MAX = 100 * 1024 * 1024;
const TARGET_RMS = 0.112; // about -19 dBFS, the level of the built-in tracks

export async function analyseAudioFile(file) {
  const buf = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(
    await file.arrayBuffer(),
  );
  const win = 4800,
    rms = [];
  const chans = Array.from({ length: buf.numberOfChannels }, (_, c) =>
    buf.getChannelData(c),
  );
  for (let i = 0; i + win <= buf.length; i += win) {
    let s = 0;
    for (const d of chans) for (let j = i; j < i + win; j++) s += d[j] * d[j];
    rms.push(Math.sqrt(s / (win * chans.length)));
  }
  const active = rms.filter((r) => r > 0.005);
  const avg = active.length
    ? active.reduce((a, b) => a + b) / active.length
    : 0.1;
  return {
    duration: buf.duration,
    gain: Math.min(20, Math.max(0.05, TARGET_RMS / avg)),
  };
}
export const fmtDur = (s) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
