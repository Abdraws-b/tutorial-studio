export const TRACKS = [
  { id: "none", name: "No music", mood: "Voiceover only" },
  { id: "bright-pulse", name: "Bright Pulse", mood: "Upbeat, original" },
  { id: "corporate-rise", name: "Corporate Rise", mood: "Confident, polished" },
  { id: "steady-climb", name: "Steady Climb", mood: "Motivating, building" },
  { id: "warm-lofi", name: "Warm Lo-fi", mood: "Relaxed groove" },
  { id: "bright-morning", name: "Bright Morning", mood: "Sunny, acoustic" },
  { id: "neon-drive", name: "Neon Drive", mood: "Modern, upbeat pop" },
  { id: "soft-piano", name: "Soft Piano", mood: "Gentle, slow" },
  { id: "tech-grid", name: "Tech Grid", mood: "Electronic, driving" },
  { id: "fresh-start", name: "Fresh Start", mood: "Bright, sunny" },
  { id: "light-funk", name: "Light Funk", mood: "Groovy, playful" },
  { id: "easy-morning", name: "Easy Morning", mood: "Warm, acoustic" },
];
export const isTrack = (id) =>
  id === "none" || id === "custom" || TRACKS.some((t) => t.id === id);
export const trackUrl = (id) =>
  `${import.meta.env.BASE_URL}assets/music/${id}.mp3`;
