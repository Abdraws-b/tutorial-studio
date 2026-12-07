import { wavBlob } from "./denoise.js";
const SR = 48000;
const mono = (b) => {
  const out = new Float32Array(b.length);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < b.length; i++) out[i] += d[i] / b.numberOfChannels;
  }
  return out;
};

// Builds the voiceover from a new take. With an old voiceover it replaces only the part between "from" and "to"
// and keeps everything after it, joining the pieces with a short crossfade so there are no clicks.
// "lag" is how long the recorder ran before the video actually started, so the take lines up with the picture.
export async function stitchVoice({ oldBlob, newBlob, from, to, lag }) {
  const dec = new OfflineAudioContext(1, 1, SR);
  const nd = mono(await dec.decodeAudioData(await newBlob.arrayBuffer()));
  const old = oldBlob
    ? mono(
        await new OfflineAudioContext(1, 1, SR).decodeAudioData(
          await oldBlob.arrayBuffer(),
        ),
      )
    : new Float32Array(0);
  const lagS = Math.max(0, Math.round(lag * SR)),
    a = Math.round(from * SR);
  const segLen = Math.max(
    0,
    Math.min(Math.round((to - from) * SR), nd.length - lagS),
  );
  const seg = nd.subarray(lagS, lagS + segLen);
  const out = new Float32Array(Math.max(old.length, a + segLen));
  out.set(old);
  out.set(seg, a);
  const xf = Math.min(Math.round(0.02 * SR), lagS, a);
  if (old.length && xf > 0)
    for (let i = 0; i < xf; i++) {
      const w = i / xf,
        idx = a - xf + i;
      out[idx] = (old[idx] || 0) * (1 - w) + nd[lagS - xf + i] * w;
    }
  const end = a + segLen;
  if (old.length > end && segLen > xf && xf > 0)
    for (let i = 0; i < xf; i++) {
      const w = i / xf,
        idx = end - xf + i;
      out[idx] = seg[segLen - xf + i] * (1 - w) + old[idx] * w;
    }
  return wavBlob(out, SR);
}
