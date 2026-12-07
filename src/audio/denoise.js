// Spectral noise reduction: learns the background noise from the quietest moments, then subtracts it.
const N = 1024,
  HOP = 256,
  K = N / 2 + 1;
const PARAMS = {
  standard: { alpha: 1.6, floor: 0.15 },
  strong: { alpha: 2.4, floor: 0.07 },
};

function fft(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((2 * Math.PI) / len) * (inv ? 1 : -1),
      wr = Math.cos(ang),
      wi = Math.sin(ang),
      half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1,
        ci = 0;
      for (let j = 0; j < half; j++) {
        const a = i + j,
          b = a + half;
        const vr = re[b] * cr - im[b] * ci,
          vi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - vr;
        im[b] = im[a] - vi;
        re[a] += vr;
        im[a] += vi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
  if (inv)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}

const tick = () => new Promise((r) => setTimeout(r, 0));

export async function denoiseSamples(x, level = "standard") {
  const { alpha, floor } = PARAMS[level] || PARAMS.standard;
  const F = Math.max(1, Math.ceil((x.length - N) / HOP) + 1),
    total = (F - 1) * HOP + N;
  const src = new Float32Array(total);
  src.set(x);
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++)
    win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const re = new Float64Array(N),
    im = new Float64Array(N);
  const analyse = (f) => {
    for (let i = 0; i < N; i++) {
      re[i] = src[f * HOP + i] * win[i];
      im[i] = 0;
    }
    fft(re, im, false);
  };

  // Pass 1: find the quietest frames and average their spectrum as the noise profile.
  const energy = new Float64Array(F),
    mags = new Float32Array(F * K);
  for (let f = 0; f < F; f++) {
    analyse(f);
    let e = 0;
    for (let k = 0; k < K; k++) {
      const m = Math.hypot(re[k], im[k]);
      mags[f * K + k] = m;
      e += m * m;
    }
    energy[f] = e;
    if (f % 400 === 0) await tick();
  }
  const order = Array.from(energy.keys()).sort((a, b) => energy[a] - energy[b]);
  const take = Math.max(5, Math.floor(F * 0.1)),
    noise = new Float64Array(K);
  for (let i = 0; i < take; i++)
    for (let k = 0; k < K; k++) noise[k] += mags[order[i] * K + k] / take;

  // Pass 2: gain per frequency, smoothed, applied to every frame, then overlap-add back to audio.
  const out = new Float32Array(total),
    g = new Float64Array(K),
    prev = new Float64Array(K).fill(1);
  for (let f = 0; f < F; f++) {
    analyse(f);
    for (let k = 0; k < K; k++)
      g[k] = Math.max(floor, 1 - (alpha * noise[k]) / (mags[f * K + k] + 1e-9));
    for (let k = 0; k < K; k++) {
      const s =
        (g[Math.max(0, k - 1)] + 2 * g[k] + g[Math.min(K - 1, k + 1)]) / 4;
      const gk = Math.max(s, prev[k] * 0.75);
      prev[k] = gk;
      re[k] *= gk;
      im[k] *= gk;
      if (k > 0 && k < K - 1) {
        re[N - k] *= gk;
        im[N - k] *= gk;
      }
    }
    fft(re, im, true);
    for (let i = 0; i < N; i++) out[f * HOP + i] += (re[i] * win[i]) / 1.5;
    if (f % 400 === 0) await tick();
  }
  return out.subarray(0, x.length);
}

export function wavBlob(samples, rate) {
  const buf = new ArrayBuffer(44 + samples.length * 2),
    v = new DataView(buf);
  const w = (o, s) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  w(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++)
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Blob([buf], { type: "audio/wav" });
}

export async function denoiseBlob(blob, level) {
  const SR = 48000;
  const audio = await new OfflineAudioContext(1, 1, SR).decodeAudioData(
    await blob.arrayBuffer(),
  );
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const d = audio.getChannelData(c);
    for (let i = 0; i < d.length; i++) mono[i] += d[i] / audio.numberOfChannels;
  }
  return wavBlob(await denoiseSamples(mono, level), audio.sampleRate);
}
