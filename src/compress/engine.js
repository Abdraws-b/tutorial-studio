import fixWebmDuration from "fix-webm-duration";

export const PRESETS = [
  {
    id: "balanced",
    name: "Balanced",
    desc: "720p, good for most uses",
    h: 720,
    v: 1500,
    a: 96,
    fps: 30,
  },
  {
    id: "small",
    name: "Small",
    desc: "540p, much smaller",
    h: 540,
    v: 800,
    a: 80,
    fps: 30,
  },
  {
    id: "tiny",
    name: "Very small",
    desc: "480p, smallest that stays easy to read",
    h: 480,
    v: 450,
    a: 64,
    fps: 24,
  },
  {
    id: "micro",
    name: "Tiny",
    desc: "360p, for quick sharing",
    h: 360,
    v: 250,
    a: 48,
    fps: 24,
  },
];
export const estimateBytes = (vkbps, akbps, dur) =>
  ((vkbps + akbps) * 1000 * dur) / 8;

// Works out quality settings that aim for a chosen file size.
export function settingsForTarget(targetMB, dur, srcH) {
  const total = (targetMB * 8e6 * 0.93) / dur / 1000; // kbps available, leaving room for the container
  const a = total > 600 ? 96 : total > 300 ? 64 : 48;
  const v = Math.max(60, total - a);
  const h = v >= 1200 ? 720 : v >= 650 ? 540 : v >= 350 ? 480 : 360;
  return {
    h: Math.min(h, srcH),
    v: Math.round(v),
    a,
    fps: v < 500 ? 24 : 30,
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

const abortErr = () =>
  Object.assign(new Error("Cancelled"), { name: "AbortError" });

// Plays the video through a smaller canvas and records it again at a lower bitrate, with the sound.
export async function compressVideo({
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
