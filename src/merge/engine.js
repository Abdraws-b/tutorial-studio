import fixWebmDuration from "fix-webm-duration";
import { createRenderer } from "../edit/render.js";
import { layoutTitle, drawTitle } from "../styles/titleOverlay.js";
import { INTROS, styleAsset } from "../styles/catalog.js";

const W = 1920,
  H = 1080,
  INTRO = 5.7,
  OUTRO = 7.5,
  SR = 48000;
const pr = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const eo = (x) => 1 - Math.pow(1 - x, 3);
const eio = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const asset = (n) => `${import.meta.env.BASE_URL}assets/${n}`;
const abortErr = () =>
  Object.assign(new Error("Cancelled"), { name: "AbortError" });

const loadVideo = (src) =>
  new Promise((res, rej) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadeddata = () => res(v);
    v.onerror = () =>
      rej(
        new Error(
          "A video file could not be loaded. Use an MP4 or MOV from a screen recorder.",
        ),
      );
    v.src = src;
  });
const seek = (v, t) =>
  new Promise((res) => {
    if (Math.abs(v.currentTime - t) < 0.01) return res();
    v.onseeked = () => res();
    v.currentTime = t;
  });

export function pickMime(format) {
  const mp4 = [
    "video/mp4;codecs=avc1.640028,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
  ];
  const webm = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return (format === "mp4" ? [...mp4, ...webm] : webm).find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
}

const analyseVoice = (voice) => {
  const ch = voice.getChannelData(0),
    win = Math.floor(SR * 0.1),
    env = [];
  for (let i = 0; i + win <= ch.length; i += win) {
    let s = 0;
    for (let j = i; j < i + win; j++) s += ch[j] * ch[j];
    env.push(Math.sqrt(s / win));
  }
  const act = env.filter((e) => e > 0.008);
  const rms = act.length ? act.reduce((a, b) => a + b) / act.length : 0.05;
  return { env, vGain: Math.min(6, Math.max(0.5, 0.1 / rms)) };
};
// Automatic loudness level the voiceover is brought to before the volume slider is applied.
export async function voiceAutoGain(blob) {
  return analyseVoice(
    await new OfflineAudioContext(2, 1, SR).decodeAudioData(
      await blob.arrayBuffer(),
    ),
  ).vGain;
}

// Mixes sound effects, voiceover and the chosen music (ducked under the voice) into one buffer.
const sliceFrom = (buf, sec) => {
  const s = Math.floor(sec * buf.sampleRate);
  if (s <= 0 || s >= buf.length - buf.sampleRate) return buf;
  const nb = new AudioBuffer({
    length: buf.length - s,
    sampleRate: buf.sampleRate,
    numberOfChannels: buf.numberOfChannels,
  });
  for (let c = 0; c < buf.numberOfChannels; c++)
    nb.copyToChannel(buf.getChannelData(c).subarray(s), c);
  return nb;
};
// The user's own track: plays once if long enough, otherwise repeats with a smooth crossfade between repeats.
function customBed(oc, buf, T) {
  const bus = oc.createGain(),
    len = buf.duration;
  if (len >= T + 0.05) {
    const s = oc.createBufferSource();
    s.buffer = buf;
    s.connect(bus);
    s.start(0);
    s.stop(T);
    return bus;
  }
  const xf = Math.min(2, len * 0.25),
    step = Math.max(0.5, len - xf);
  for (let k = 0; k * step < T; k++) {
    const s = oc.createBufferSource();
    s.buffer = buf;
    const g = oc.createGain(),
      t0 = k * step,
      end = t0 + len;
    g.gain.setValueAtTime(k === 0 ? 1 : 0, t0);
    if (k > 0) g.gain.linearRampToValueAtTime(1, t0 + xf);
    g.gain.setValueAtTime(1, end - xf);
    g.gain.linearRampToValueAtTime(0, end);
    s.connect(g);
    g.connect(bus);
    s.start(t0);
    s.stop(Math.min(end, T + 0.1));
  }
  return bus;
}

async function buildAudio(
  voiceBlob,
  trim,
  music,
  musicVol,
  voiceVol,
  intro,
  outro,
  custom,
) {
  const dec = new OfflineAudioContext(2, 1, SR);
  const get = async (u) =>
    dec.decodeAudioData(await (await fetch(asset(u))).arrayBuffer());
  const [introS, outroS, bed] = await Promise.all([
    get(`intros/${intro}_sfx.mp3`),
    get(`outros/${outro}_sfx.mp3`),
    music
      ? music === "custom"
        ? dec
            .decodeAudioData(await custom.blob.arrayBuffer())
            .then((b) => sliceFrom(b, custom.start || 0))
        : get("music/" + music + ".mp3")
      : null,
  ]);
  const voice = await dec.decodeAudioData(await voiceBlob.arrayBuffer());

  const trimLen = trim[1] - trim[0];
  const D = Math.max(trimLen, voice.duration - trim[0] + 0.6);
  const T = INTRO + D + OUTRO;
  const { env, vGain } = analyseVoice(voice);

  const oc = new OfflineAudioContext(2, Math.ceil(T * SR), SR);
  const limiter = oc.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  limiter.connect(oc.destination);
  const play = (buf, when, ...args) => {
    const s = oc.createBufferSource();
    s.buffer = buf;
    s.start(when, ...args);
    return s;
  };

  play(introS, 0).connect(limiter);
  play(outroS, INTRO + D).connect(limiter);

  if (trim[0] < voice.duration) {
    const s = play(voice, INTRO, trim[0], D);
    const hp = oc.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 80;
    const vc = oc.createDynamicsCompressor();
    vc.threshold.value = -26;
    vc.ratio.value = 3;
    const vg = oc.createGain();
    vg.gain.value = vGain * voiceVol;
    s.connect(hp);
    hp.connect(vc);
    vc.connect(vg);
    vg.connect(limiter);
  }

  if (bed) {
    // One track runs from start to end: lively under the intro and outro, lower and ducked under the voice.
    const LI = 0.72,
      LT = 0.45,
      LO = 0.72;
    let bs;
    if (music === "custom") {
      const bus = customBed(oc, bed, T),
        norm = oc.createGain();
      norm.gain.value = custom.gain || 1;
      bus.connect(norm);
      bs = norm;
    } else {
      bs = oc.createBufferSource();
      bs.buffer = bed;
      bs.loop = true;
      bs.start(0);
      bs.stop(T);
    }
    const seg = oc.createGain(),
      duck = oc.createGain(),
      vol = oc.createGain();
    vol.gain.value = musicVol;
    const g = seg.gain;
    g.setValueAtTime(0, 0);
    g.linearRampToValueAtTime(LI, 0.8);
    g.setValueAtTime(LI, INTRO - 0.6);
    g.linearRampToValueAtTime(LT, INTRO + 0.2);
    g.setValueAtTime(LT, INTRO + D - 1.5);
    g.linearRampToValueAtTime(0, INTRO + D - 0.2);
    g.setValueAtTime(0, INTRO + D);
    g.linearRampToValueAtTime(LO, INTRO + D + 0.6);
    g.setValueAtTime(LO, T - 0.9);
    g.linearRampToValueAtTime(0, T);
    duck.gain.value = 1;
    env.forEach((e, i) => {
      const t = i * 0.1 - trim[0];
      if (t >= 0)
        duck.gain.setTargetAtTime(e * vGain > 0.02 ? 0.37 : 1, INTRO + t, 0.15);
    });
    duck.gain.setValueAtTime(1, INTRO + D);
    bs.connect(seg);
    seg.connect(duck);
    duck.connect(vol);
    vol.connect(limiter);
  }
  return { mixed: await oc.startRendering(), D, T };
}

export async function mergeVideo({
  videoUrl,
  voiceBlob,
  edits = {},
  music = "bright-pulse",
  musicVol = 1,
  voiceVol = 1,
  intro = "classic",
  outro = "classic",
  musicBlob = null,
  musicGain = 1,
  musicStart = 0,
  title,
  subtitle,
  trim,
  format,
  onProgress,
  signal,
}) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream)
    throw new Error(
      "This browser cannot merge video. Please use Chrome or Edge.",
    );
  onProgress?.({ p: null, stage: 0, total: 0 });
  const mime = pickMime(format);
  if (!mime)
    throw new Error(
      "This browser cannot record video. Please use Chrome or Edge.",
    );
  const ac = new AudioContext({ sampleRate: SR });
  ac.resume();
  const isMp4 = mime.startsWith("video/mp4"),
    S = format === "mp4" ? 1 : 2 / 3;

  await Promise.all(
    ["700 80px Poppins", "600 28px Poppins", "500 36px Poppins"].map((f) =>
      document.fonts.load(f),
    ),
  );
  const [introV, srcV, outroV] = await Promise.all([
    loadVideo(styleAsset("intro", intro, "webm")),
    loadVideo(videoUrl),
    loadVideo(styleAsset("outro", outro, "webm")),
  ]);
  const { mixed, D, T } = await buildAudio(
    voiceBlob,
    trim,
    music,
    musicVol,
    voiceVol,
    intro,
    outro,
    { blob: musicBlob, gain: musicGain, start: musicStart },
  );
  if (signal?.aborted) throw abortErr();

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * S);
  canvas.height = Math.round(H * S);
  const ctx = canvas.getContext("2d");
  const spec = (INTROS.find((i) => i.id === intro) || INTROS[0]).spec;
  const L = layoutTitle(ctx, title, spec.maxW);

  await ac.resume();
  const dest = ac.createMediaStreamDestination();
  const src = ac.createBufferSource();
  src.buffer = mixed;
  src.connect(dest);
  const stream = new MediaStream([
    ...canvas.captureStream(30).getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);
  const rec = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: isMp4 ? 8e6 : 2.5e6,
    audioBitsPerSecond: 192000,
  });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise((r) => {
    rec.onstop = r;
  });

  await Promise.all([seek(introV, 0), seek(srcV, trim[0]), seek(outroV, 0)]);
  const cleanup = () => {
    [introV, srcV, outroV].forEach((v) => v.pause());
    stream.getTracks().forEach((t) => t.stop());
    ac.close();
  };
  const black = (a) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  };
  const renderer = createRenderer(srcV, () => edits);
  const tall = renderer.W / renderer.H < 1.6;
  const small = document.createElement("canvas");
  small.width = 64;
  small.height = 36;
  const mid = document.createElement("canvas");
  mid.width = 256;
  mid.height = 144;
  const sctx = small.getContext("2d"),
    mctx = mid.getContext("2d");
  const drawTutorial = () => {
    const fr = renderer.draw(srcV.currentTime),
      vw = fr.width,
      vh = fr.height;
    if (!tall) {
      const s = Math.min(W / vw, H / vh),
        dw = vw * s,
        dh = vh * s;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(fr, (W - dw) / 2, (H - dh) / 2, dw, dh);
      return;
    }
    // tall or square recording: soft blurred backdrop of the same video, sharp copy centred on top
    const cs = Math.max(64 / vw, 36 / vh);
    sctx.drawImage(
      fr,
      (64 - vw * cs) / 2,
      (36 - vh * cs) / 2,
      vw * cs,
      vh * cs,
    );
    mctx.imageSmoothingQuality = "high";
    mctx.drawImage(small, 0, 0, 256, 144);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(mid, 0, 0, W, H);
    ctx.fillStyle = "rgba(8,16,48,.45)";
    ctx.fillRect(0, 0, W, H);
    const s = Math.min((W * 0.92) / vw, (H * 0.92) / vh),
      dw = vw * s,
      dh = vh * s,
      x = (W - dw) / 2,
      y = (H - dh) / 2;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.55)";
    ctx.shadowBlur = 50;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.roundRect(x, y, dw, dh, 18);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, dw, dh, 18);
    ctx.clip();
    ctx.drawImage(fr, x, y, dw, dh);
    ctx.restore();
  };
  const started = { a: false, b: false, c: false };
  const t0 = ac.currentTime + 0.4;
  src.start(t0);
  rec.start(1000);

  await new Promise((resolve, reject) => {
    const frame = () => {
      if (signal?.aborted) {
        if (rec.state !== "inactive") rec.stop();
        cleanup();
        return reject(abortErr());
      }
      const t = ac.currentTime - t0;
      ctx.setTransform(S, 0, 0, S, 0, 0);
      if (t < 0) {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, W, H);
      } else if (t < INTRO) {
        if (!started.a) {
          introV.play();
          started.a = true;
        }
        ctx.drawImage(introV, 0, 0, W, H);
        drawTitle(ctx, t, L, subtitle, spec);
        black(Math.max(1 - pr(t, 0, 0.4), pr(t, 5.3, 5.7)));
      } else if (t < INTRO + D) {
        const tt = t - INTRO;
        if (!started.b) {
          srcV.play();
          started.b = true;
        }
        if (srcV.currentTime >= trim[1]) srcV.pause();
        drawTutorial();
        black(Math.max(1 - pr(tt, 0, 0.5), pr(tt, D - 1.2, D)));
      } else if (t < T) {
        const to = t - INTRO - D;
        if (!started.c) {
          srcV.pause();
          outroV.play();
          started.c = true;
        }
        ctx.drawImage(outroV, 0, 0, W, H);
        black(Math.max(1 - pr(to, 0, 0.4), pr(to, 6.9, 7.5)));
      } else {
        onProgress?.({ p: 1, stage: 3, total: T });
        return resolve();
      }
      onProgress?.({
        p: Math.min(1, Math.max(0, t / T)),
        stage: t < INTRO ? 1 : t < INTRO + D ? 2 : 3,
        total: T,
      });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });

  rec.stop();
  await stopped;
  cleanup();
  let blob = new Blob(chunks, { type: mime.split(";")[0] });
  if (!isMp4) {
    try {
      const r = fixWebmDuration(blob, Math.round(T * 1000), { logger: false });
      if (r && r.then) blob = await r;
    } catch {
      /* keep original */
    }
  }
  return {
    url: URL.createObjectURL(blob),
    ext: isMp4 ? "mp4" : "webm",
    size: blob.size,
    duration: T,
  };
}
