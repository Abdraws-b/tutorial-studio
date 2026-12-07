// Intro and outro styles. Intro specs describe where and how the typed title is drawn.
export const INTROS = [
  {
    id: "classic",
    name: "Classic",
    desc: "Logo reveal",
    mascot: false,
    spec: {
      align: "left",
      x: 870,
      cy: 455,
      maxW: 1000,
      colors: {
        tagBg: "#0000D2",
        tagFg: "#FFFFFF",
        title: "#0000D2",
        sub: "#3d4d73",
        bar: ["#0000D2", "#00A8FF", "#82FBF2"],
      },
      times: {
        tag: 2.7,
        line: 3.0,
        bar: 3.5,
        sub: 3.7,
      },
    },
  },
  {
    id: "welcome",
    name: "Welcome",
    desc: "Mascot slides in",
    mascot: true,
    spec: {
      align: "left",
      x: 1010,
      cy: 520,
      maxW: 800,
      colors: {
        tagBg: "#0000D2",
        tagFg: "#FFFFFF",
        title: "#0000D2",
        sub: "#3d4d73",
        bar: ["#0000D2", "#00A8FF", "#82FBF2"],
      },
      times: {
        tag: 2.6,
        line: 2.9,
        bar: 3.4,
        sub: 3.6,
      },
    },
  },
  {
    id: "stage",
    name: "Spotlight",
    desc: "Mascot rises up",
    mascot: true,
    spec: {
      align: "left",
      x: 1000,
      cy: 590,
      maxW: 820,
      colors: {
        tagBg: "#00A8FF",
        tagFg: "#0B1F4D",
        title: "#FFFFFF",
        sub: "#C9DAEE",
        bar: ["#00A8FF", "#82FBF2"],
      },
      times: {
        tag: 2.5,
        line: 2.8,
        bar: 3.3,
        sub: 3.5,
      },
    },
  },
  {
    id: "hop",
    name: "Hop In",
    desc: "Mascot hops in",
    mascot: true,
    spec: {
      align: "left",
      x: 110,
      cy: 560,
      maxW: 900,
      colors: {
        tagBg: "#0000D2",
        tagFg: "#FFFFFF",
        title: "#0000D2",
        sub: "#3d4d73",
        bar: ["#0000D2", "#00A8FF", "#82FBF2"],
      },
      times: {
        tag: 2.4,
        line: 2.7,
        bar: 3.2,
        sub: 3.4,
      },
    },
  },
  {
    id: "split",
    name: "Brand Bands",
    desc: "Colour bands, logo",
    mascot: false,
    spec: {
      align: "center",
      x: 960,
      cy: 770,
      maxW: 1400,
      colors: {
        tagBg: "#0000D2",
        tagFg: "#FFFFFF",
        title: "#0000D2",
        sub: "#3d4d73",
        bar: ["#0000D2", "#00A8FF", "#82FBF2"],
      },
      times: {
        tag: 2.9,
        line: 3.2,
        bar: 3.7,
        sub: 3.9,
      },
    },
  },
];
export const OUTROS = [
  {
    id: "classic",
    name: "Classic",
    desc: "Logo and socials",
    mascot: false,
  },
  {
    id: "thanks",
    name: "Thanks",
    desc: "Mascot and socials",
    mascot: true,
  },
  {
    id: "dark",
    name: "Spotlight",
    desc: "Mascot, dark",
    mascot: true,
  },
  {
    id: "icons",
    name: "Icon Row",
    desc: "Logo, social tiles",
    mascot: false,
  },
  {
    id: "hop",
    name: "Hop In",
    desc: "Mascot and socials",
    mascot: true,
  },
];
export const styleAsset = (kind, id, ext) =>
  `${import.meta.env.BASE_URL}assets/${kind}s/${id}.${ext}`;
