import { staticFile } from "../engine";

// Design tokens. Change these to re-skin every scene at once.
export const C = {
  bg: "#E9E7E2", // warm off-white canvas
  ink: "#0B0B0B",
  card: "#FFFFFF",
  line: "#E4E1DA",
  dim: "#8A8782",
  accent: "#FF5A1F", // the one highlight color; use sparingly
  red: "#E5484D",
  amber: "#F5A524",
  green: "#30A46C",
  blue: "#3E63DD",
};

export const FONT = "'Source Sans 3', system-ui, sans-serif";
export const MONO = "'Source Code Pro', ui-monospace, monospace";
export const SHADOW = "0 1px 2px rgba(20,18,14,.06), 0 10px 30px -8px rgba(20,18,14,.16)";
export const RADIUS = 32;

// Type scale for 1920x1080. Nothing a viewer must read goes below `small`.
export const TYPE = { hero: 162, title: 82, heading: 48, body: 32, small: 24, kicker: 34 };

export const fontFaces = `
@font-face{font-family:'Source Sans 3';src:url(${staticFile("fonts/SourceSans3-Variable.woff2")}) format('woff2');font-weight:100 900}
@font-face{font-family:'Source Code Pro';src:url(${staticFile("fonts/SourceCodePro-Variable.woff2")}) format('woff2');font-weight:100 900}
`;
