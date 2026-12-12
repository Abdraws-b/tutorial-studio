import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from "mp4-muxer";
import {
  Muxer as WebmMuxer,
  ArrayBufferTarget as WebmTarget,
} from "webm-muxer";
import fixWebmDuration from "fix-webm-duration";

// Quality choices. Frame rates are lower on the smaller sizes because screen tutorials are mostly still,
// which lets the encoder spend its bits on sharpness instead of on repeated frames.
export const PRESETS = [
  {
    id: "excellent",
    name: "Excellent",
    desc: "Up to 1080p, looks like the original",
    h: 1080,
    v: 2000,
    a: 96,
    fps: 30,
    qv: 38,
    qa: 26,
  },
  {
    id: "great",
    name: "Great",
    desc: "720p, sharp text, much smaller",
    h: 720,
    v: 1000,
    a: 80,
    fps: 24,
    qv: 44,
    qa: 28,
  },
  {
    id: "good",
    name: "Good",
    desc: "540p, small and clear",
    h: 540,
    v: 600,
    a: 64,
    fps: 20,
    mono: true,
    qv: 48,
    qa: 30,
  },
  {
    id: "smallest",
    name: "Smallest",
    desc: "480p, tiny file, still readable",
    h: 480,
    v: 350,
    a: 48,
    fps: 15,
    mono: true,
    qv: 52,
    qa: 33,
  },
];
export const estimateBytes = (vkbps, akbps, dur) =>
  ((vkbps + akbps) * 1000 * dur) / 8;

// Works out quality settings that aim for a chosen file size.
export function settingsForTarget(targetMB, dur, srcH) {
  const total = (targetMB * 8e6 * 0.95) / dur / 1000;
  const a = total > 700 ? 96 : total > 300 ? 64 : 48;
  const v = Math.max(60, total - a);
  const h =
    v >= 1800 ? 1080 : v >= 900 ? 720 : v >= 520 ? 540 : v >= 300 ? 480 : 360;
  const qv = v >= 1800 ? 38 : v >= 900 ? 44 : v >= 520 ? 48 : 52;
  return {
    h: Math.min(h, srcH),
    v: Math.round(v),
    a,
    fps: v >= 1500 ? 30 : v >= 800 ? 24 : v >= 500 ? 20 : 15,
    mono: a <= 64,
    qv,
    qa: qv >= 52 ? 33 : qv >= 48 ? 30 : qv >= 44 ? 28 : 26,
    tooSmall: v < 120,
  };
}

const MP4 = [
  "video/mp4;codecs=avc1.640028,mp4a.40.2",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4",
];
const WEBM = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];
export function pickOutput(format, fileType) {
  const want =
    format === "auto" ? (/webm/.test(fileType || "") ? "web" : "mp4") : format;
  const first = (want === "mp4" ? MP4 : WEBM).find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
  if (first) return { mime: first, fellBack: false };
  const other = (want === "mp4" ? WEBM : MP4).find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
  return other ? { mime: other, fellBack: true } : null;
}

// Reads length and size of a video without playing it. Some WebM files report no length until forced.
export function probeVideo(blob) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(blob),
      v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const done = () => {
      const d = v.duration,
        w = v.videoWidth,
        h = v.videoHeight;
      URL.revokeObjectURL(url);
      res({ dur: d, w, h });
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      rej(
        new Error("This video could not be opened. Try an MP4 or WebM file."),
      );
    };
    v.onloadedmetadata = () => {
      if (isFinite(v.duration)) return done();
      v.onseeked = () => {
        v.onseeked = null;
        done();
      };
      v.currentTime = 1e8;
    };
    v.src = url;
  });
}

// ---------------------------------------------------------------------------------------------------------
// High quality path: a real video encoder tuned for sharpness, with proper MP4 and WebM files.
// ---------------------------------------------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const even = (n) => Math.max(2, Math.round(n / 2) * 2);
const fallbackErr = (msg) => Object.assign(new Error(msg), { fallback: true });

async function pickVideo(format, fileType, W, H, fps, bitrate) {
  const want =
    format === "auto" ? (/webm/.test(fileType || "") ? "web" : "mp4") : format;
  const base = {
    width: W,
    height: H,
    bitrate,
    framerate: fps,
    latencyMode: "quality",
    bitrateMode: "variable",
  };
  const lvl =
    W * H > 1280 * 720
      ? ["avc1.640028", "avc1.4d0028"]
      : ["avc1.64001f", "avc1.4d001f"];
  const mp4 = lvl.map((codec) => ({
    kind: "mp4",
    codec,
    mux: "avc",
    extra: { avc: { format: "avc" } },
  }));
  const webm = [
    { kind: "webm", codec: "vp09.00.41.08", mux: "V_VP9" },
    { kind: "webm", codec: "vp8", mux: "V_VP8" },
  ];
  for (const [list, fell] of want === "mp4"
    ? [
        [mp4, false],
        [webm, true],
      ]
    : [
        [webm, false],
        [mp4, true],
      ]) {
    for (const t of list) {
      const cfg = { ...base, codec: t.codec, ...(t.extra || {}) };
      try {
        const r = await VideoEncoder.isConfigSupported(cfg);
        if (r.supported) return { ...t, cfg, fellBack: fell };
      } catch {
        /* try next */
      }
    }
  }
  return null;
}

async function pickAudio(kind, ch, akbps) {
  const list =
    kind === "mp4"
      ? [
          { codec: "mp4a.40.2", mux: "aac" },
          { codec: "opus", mux: "opus" },
        ]
      : [{ codec: "opus", mux: "A_OPUS" }];
  for (const t of list) {
    const cfg = {
      codec: t.codec,
      sampleRate: 48000,
      numberOfChannels: ch,
      bitrate: akbps * 1000,
    };
    try {
      const r = await AudioEncoder.isConfigSupported(cfg);
      if (r.supported) return { ...t, cfg };
    } catch {
      /* try next */
    }
  }
  return null;
}

async function loadSource(file) {
  const url = URL.createObjectURL(file),
    v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  await new Promise((res, rej) => {
    v.onloadedmetadata = res;
    v.onerror = () =>
      rej(
        new Error("This video could not be opened. Try an MP4 or WebM file."),
      );
    v.src = url;
  });
  if (!isFinite(v.duration)) {
    await new Promise((r) => {
      v.onseeked = r;
      v.currentTime = 1e8;
    });
    v.onseeked = null;
    await new Promise((r) => {
      v.onseeked = r;
      v.currentTime = 0;
      setTimeout(r, 800);
    });
    v.onseeked = null;
  }
  return { v, url };
}

// One full pass: decode the video, keep every frame that changed, and encode it together with the sound.
async function codecPass({
  file,
  v,
  height,
  vkbps,
  akbps,
  fps,
  mono,
  format,
  speed,
  rate,
  qv,
  qa,
  onProgress,
  label,
  signal,
}) {
  const total = v.duration;
  const H = even(Math.min(height, v.videoHeight)),
    W = even((v.videoWidth * H) / v.videoHeight);
  const video = await pickVideo(format, file.type, W, H, fps, vkbps * 1000);
  if (!video) throw fallbackErr("no video encoder");

  // Sound is decoded from the file separately, so the picture can be processed without waiting for it.
  let pcm = null;
  try {
    const buf = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(
      await file.arrayBuffer(),
    );
    const ch = mono ? 1 : Math.min(2, buf.numberOfChannels),
      len = buf.length,
      planes = [];
    for (let c = 0; c < ch; c++) planes.push(new Float32Array(len));
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c),
        tgt = planes[mono ? 0 : Math.min(c, ch - 1)];
      const k = mono ? 1 / buf.numberOfChannels : 1;
      for (let i = 0; i < len; i++) tgt[i] += d[i] * k;
    }
    pcm = { planes, ch, len };
  } catch {
    pcm = null;
  }
  const audio = pcm ? await pickAudio(video.kind, pcm.ch, akbps) : null;
  if (pcm && !audio) throw fallbackErr("no audio encoder");

  const isMp4 = video.kind === "mp4",
    target = isMp4 ? new Mp4Target() : new WebmTarget();
  const muxer = isMp4
    ? new Mp4Muxer({
        target,
        video: { codec: video.mux, width: W, height: H },
        audio: audio
          ? { codec: audio.mux, numberOfChannels: pcm.ch, sampleRate: 48000 }
          : undefined,
        fastStart: "in-memory",
        firstTimestampBehavior: "offset",
      })
    : new WebmMuxer({
        target,
        video: { codec: video.mux, width: W, height: H, frameRate: fps },
        audio: audio
          ? { codec: audio.mux, numberOfChannels: pcm.ch, sampleRate: 48000 }
          : undefined,
        firstTimestampBehavior: "offset",
      });
  let encErr = null;
  const venc = new VideoEncoder({
    output: (c, m) => muxer.addVideoChunk(c, m),
    error: (e) => {
      encErr = e;
    },
  });
  const useCq = rate === "cq" && video.kind === "webm";
  venc.configure(
    useCq ? { ...video.cfg, bitrateMode: "quantizer" } : video.cfg,
  );
  let aenc = null;
  if (audio) {
    aenc = new AudioEncoder({
      output: (c, m) => muxer.addAudioChunk(c, m),
      error: (e) => {
        encErr = e;
      },
    });
    aenc.configure(audio.cfg);
  }
  let aPos = 0;
  const feedAudio = (upTo) => {
    if (!aenc) return;
    const end = Math.min(pcm.len, Math.floor(upTo * 48000));
    while (aPos < end) {
      const n = Math.min(9600, end - aPos),
        data = new Float32Array(n * pcm.ch);
      for (let c = 0; c < pcm.ch; c++)
        data.set(pcm.planes[c].subarray(aPos, aPos + n), c * n);
      const ad = new AudioData({
        format: "f32-planar",
        sampleRate: 48000,
        numberOfFrames: n,
        numberOfChannels: pcm.ch,
        timestamp: Math.round((aPos / 48000) * 1e6),
        data,
      });
      aenc.encode(ad);
      ad.close();
      aPos += n;
    }
  };

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.imageSmoothingQuality = "high";
  const SW = 320,
    SH = Math.max(2, Math.round((SW * H) / W)),
    small = document.createElement("canvas");
  small.width = SW;
  small.height = SH;
  const sctx = small.getContext("2d", { willReadFrequently: true });
  let slowChecked = false;
  let prev = null,
    lastSent = -1,
    lastKey = -1e9,
    lastTs = -1,
    sent = 0,
    seen = 0;
  const gap = (1 / fps) * 0.85;

  const changed = () => {
    sctx.drawImage(v, 0, 0, SW, SH);
    const d = sctx.getImageData(0, 0, SW, SH).data,
      n = SW * SH;
    if (!prev) {
      prev = new Uint8Array(n);
      for (let i = 0; i < n; i++) prev[i] = d[i * 4 + 1];
      return true;
    }
    let big = 0,
      sum = 0;
    for (let i = 0; i < n; i++) {
      const g = d[i * 4 + 1],
        df = Math.abs(g - prev[i]);
      sum += df;
      if (df > 14) big++;
      prev[i] = g;
    }
    return big >= 2 || sum / n > 0.35;
  };
  // A frame is held back until the next one arrives, so it can be given its exact on-screen duration.
  // This is what lets still moments cost almost nothing while keeping the timing exact.
  let pending = null;
  const emit = (durUs) => {
    if (!pending) return;
    const f = new VideoFrame(pending.frame, {
      timestamp: pending.ts,
      duration: Math.max(1000, durUs),
    });
    venc.encode(f, pending.opts);
    f.close();
    pending.frame.close();
    pending = null;
  };
  const send = (t) => {
    ctx.drawImage(v, 0, 0, W, H);
    let ts = Math.round(t * 1e6);
    if (ts <= lastTs) ts = lastTs + 1;
    if (pending) emit(ts - pending.ts);
    lastTs = ts;
    const key = t - lastKey >= 3 || sent === 0;
    if (key) lastKey = t;
    const opts = { keyFrame: key };
    if (useCq) opts.vp9 = { quantizer: qv };
    pending = { frame: new VideoFrame(canvas, { timestamp: ts }), ts, opts };
    lastSent = t;
    sent++;
  };

  v.muted = true;
  v.playbackRate = speed;
  v.currentTime = 0;
  await new Promise((r) => {
    v.onseeked = r;
    setTimeout(r, 600);
  });
  v.onseeked = null;
  await new Promise((resolve, reject) => {
    const onFrame = async (_now, meta) => {
      try {
        if (signal?.aborted)
          return reject(
            Object.assign(new Error("Cancelled"), { name: "AbortError" }),
          );
        if (encErr) return reject(encErr);
        const t = meta.mediaTime;
        seen++;
        if (!slowChecked && t >= 3) {
          slowChecked = true;
          if (v.playbackRate > 1 && seen / t < 18) v.playbackRate = 1;
        }
        if (t - lastSent >= gap || sent === 0) {
          if (sent === 0 || t - lastSent >= 1 || changed()) send(t);
          else changed(); // keep the comparison picture current
        }
        feedAudio(t + 1);
        onProgress?.(Math.min(1, t / total), label);
        if (venc.encodeQueueSize > 14) {
          v.pause();
          while (venc.encodeQueueSize > 3) await sleep(15);
          v.play();
        }
        if (!v.ended) v.requestVideoFrameCallback(onFrame);
      } catch (e) {
        reject(e);
      }
    };
    v.onended = () => resolve();
    v.requestVideoFrameCallback(onFrame);
    v.play().catch(reject);
  });
  if (total - lastSent > 0.05) send(Math.max(lastSent + 0.001, total - 0.001));
  emit(
    Math.max(
      Math.round(total * 1e6 - (pending ? pending.ts : 0)),
      Math.round(1e6 / fps),
    ),
  );
  feedAudio(total + 1);
  await venc.flush();
  if (aenc) await aenc.flush();
  if (encErr) throw encErr;
  muxer.finalize();
  const blob = new Blob([target.buffer], {
    type: isMp4 ? "video/mp4" : "video/webm",
  });
  return {
    blob,
    ext: isMp4 ? "mp4" : "webm",
    fellBack: video.fellBack,
    frames: sent,
    seen,
  };
}

async function compressWithCodecs({
  file,
  height,
  vkbps,
  akbps,
  fps = 30,
  mono = false,
  format = "auto",
  targetBytes,
  capBytes,
  speed = 2,
  qv = 44,
  qa = 28,
  onProgress,
  signal,
}) {
  const { v, url } = await loadSource(file);
  try {
    // First pass keeps a steady picture quality, which gives the sharpest result for the size.
    let out = await codecPass({
      file,
      v,
      height,
      vkbps,
      akbps,
      fps,
      mono,
      format,
      speed,
      rate: "cq",
      qv,
      qa,
      onProgress,
      label: "Compressing",
      signal,
    });
    const limit = targetBytes ? targetBytes * 1.05 : capBytes;
    const tooBig = !!limit && out.blob.size > limit;
    const inflated = !targetBytes && out.blob.size > file.size * 0.9;
    if ((tooBig || inflated) && !signal?.aborted) {
      const audioBytes = (akbps * 1000 * v.duration) / 8;
      if (tooBig) {
        // Larger than the size asked for: run again with the bitrate held to the target.
        const want = targetBytes
          ? ((targetBytes * 0.93 - audioBytes) * 8) / v.duration / 1000
          : vkbps;
        out = await codecPass({
          file,
          v,
          height,
          vkbps: Math.max(60, Math.round(want)),
          akbps,
          fps,
          mono,
          format,
          speed,
          rate: "vbr",
          qv,
          qa,
          onProgress,
          label: "Adjusting to reach your size",
          signal,
        });
      } else {
        // The video was already compact: try a lighter setting so the result is genuinely smaller.
        const lighter = await codecPass({
          file,
          v,
          height,
          vkbps: Math.round(vkbps * 0.55),
          akbps,
          fps,
          mono,
          format,
          speed,
          rate: "cq",
          qv: Math.min(63, qv + 10),
          qa,
          onProgress,
          label: "Making it smaller",
          signal,
        });
        if (lighter.blob.size < out.blob.size) out = lighter;
      }
    }
    return {
      blob: out.blob,
      url: URL.createObjectURL(out.blob),
      ext: out.ext,
      size: out.blob.size,
      fellBack: out.fellBack,
      frames: out.frames,
      seen: out.seen,
    };
  } finally {
    v.pause();
    URL.revokeObjectURL(url);
  }
}

export async function compressVideo(opts) {
  const ok =
    typeof VideoEncoder !== "undefined" &&
    typeof AudioEncoder !== "undefined" &&
    typeof VideoFrame !== "undefined" &&
    "requestVideoFrameCallback" in HTMLVideoElement.prototype;
  if (ok && opts.file.size <= 400 * 1024 * 1024 && !opts.forceRecorder) {
    try {
      return await compressWithCodecs(opts);
    } catch (e) {
      if (e.name === "AbortError" || !e.fallback) throw e;
    }
  }
  return compressWithRecorder(opts);
}

// Fallback for browsers or files the high quality path cannot handle: play the video and record it again.
const abortErr = () =>
  Object.assign(new Error("Cancelled"), { name: "AbortError" });

// Plays the video through a smaller canvas and records it again at a lower bitrate, with the sound.
async function compressWithRecorder({
  file,
  height,
  vkbps,
  akbps,
  fps = 30,
  format = "auto",
  onProgress,
  signal,
}) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream)
    throw new Error(
      "This browser cannot compress video. Please use Chrome or Edge.",
    );
  const out = pickOutput(format, file.type);
  if (!out)
    throw new Error(
      "This browser cannot record video. Please use Chrome or Edge.",
    );
  const isMp4 = out.mime.startsWith("video/mp4");
  const ac = new AudioContext();
  ac.resume();
  const url = URL.createObjectURL(file),
    v = document.createElement("video");
  v.playsInline = true;
  v.preload = "auto";
  await new Promise((res, rej) => {
    v.onloadedmetadata = res;
    v.onerror = () =>
      rej(
        new Error("This video could not be opened. Try an MP4 or WebM file."),
      );
    v.src = url;
  });
  if (!isFinite(v.duration)) {
    await new Promise((r) => {
      v.onseeked = r;
      v.currentTime = 1e8;
    });
    v.onseeked = null;
    v.currentTime = 0;
    await new Promise((r) => {
      v.onseeked = r;
      setTimeout(r, 800);
    });
  }
  const total = v.duration;
  const H = Math.round(Math.min(height, v.videoHeight) / 2) * 2,
    W = Math.round((v.videoWidth * H) / v.videoHeight / 2) * 2;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  const dest = ac.createMediaStreamDestination();
  ac.createMediaElementSource(v).connect(dest);
  const stream = new MediaStream([
    ...canvas.captureStream(fps).getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);
  const rec = new MediaRecorder(stream, {
    mimeType: out.mime,
    videoBitsPerSecond: vkbps * 1000,
    audioBitsPerSecond: akbps * 1000,
  });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise((r) => {
    rec.onstop = r;
  });
  const cleanup = () => {
    v.pause();
    stream.getTracks().forEach((t) => t.stop());
    ac.close();
    URL.revokeObjectURL(url);
  };
  v.currentTime = 0;
  rec.start(1000);
  await v.play();

  await new Promise((resolve, reject) => {
    const frame = () => {
      if (signal?.aborted) {
        if (rec.state !== "inactive") rec.stop();
        cleanup();
        return reject(abortErr());
      }
      ctx.drawImage(v, 0, 0, W, H);
      onProgress?.(Math.min(1, v.currentTime / total));
      if (v.ended || v.currentTime >= total - 0.05) return resolve();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  await new Promise((r) => setTimeout(r, 250));
  rec.stop();
  await stopped;
  cleanup();
  let blob = new Blob(chunks, { type: out.mime.split(";")[0] });
  if (!isMp4) {
    try {
      const r = fixWebmDuration(blob, Math.round(total * 1000), {
        logger: false,
      });
      if (r && r.then) blob = await r;
    } catch {
      /* keep original */
    }
  }
  return {
    blob,
    url: URL.createObjectURL(blob),
    ext: isMp4 ? "mp4" : "webm",
    size: blob.size,
    fellBack: out.fellBack,
  };
}
