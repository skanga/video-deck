import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { CompositionDef, FrameProvider } from "./core";

declare global {
  interface Window {
    __deck?: {
      compositions: Omit<CompositionDef, "component">[];
      setFrame: (frame: number) => Promise<void>;
    };
  }
}

const Stage: React.FC<{ comp: CompositionDef; frame: number }> = ({ comp, frame }) => {
  const C = comp.component;
  return (
    <div style={{ position: "relative", width: comp.width, height: comp.height, overflow: "hidden", background: "#000" }}>
      <FrameProvider frame={frame} config={comp}>
        <C />
      </FrameProvider>
    </div>
  );
};

// Images referenced from inline CSS (background, mask) and SVG <image>, decoded once per URL.
const decoded = new Map<string, Promise<void>>();
const decodeUrl = (src: string) => {
  if (!decoded.has(src)) {
    const image = new Image();
    image.src = src;
    decoded.set(src, image.decode().then(
      () => { if (!image.naturalWidth || !image.naturalHeight) throw new Error(`Image has no decoded dimensions: ${src}`); },
      () => { throw new Error(`Image failed to load or decode: ${src}`); },
    ));
  }
  return decoded.get(src)!;
};
const cssUrls = () => Array.from(document.querySelectorAll<HTMLElement>('[style*="url("]')).flatMap((el) =>
  Array.from((el.getAttribute("style") ?? "").matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/g), (m) => m[2].replace(/&quot;/g, "")));
const svgUrls = () => Array.from(document.querySelectorAll("image"), (el) => (el as SVGImageElement).href.baseVal).filter(Boolean);

const settle = async () => {
  await document.fonts.ready;
  await Promise.all([
    ...Array.from(document.images).map(async (image) => {
      const src = image.currentSrc || image.src;
      try { await image.decode(); }
      catch { throw new Error(`Image failed to load or decode: ${src}`); }
      if (!image.naturalWidth || !image.naturalHeight) throw new Error(`Image has no decoded dimensions: ${src}`);
    }),
    ...[...new Set([...cssUrls(), ...svgUrls()])].map(decodeUrl),
  ]);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
};

// Headless mode used by the renderer: native size, frame driven from outside.
function mountRender(el: HTMLElement, comps: CompositionDef[], id: string) {
  const comp = comps.find((c) => c.id === id);
  if (!comp) throw new Error(`Unknown composition "${id}". Known: ${comps.map((c) => c.id).join(", ")}`);
  document.body.style.margin = "0";
  let renderError: Error | null = null;
  const root = createRoot(el, {
    onUncaughtError: (error) => { renderError = error instanceof Error ? error : new Error(String(error)); },
  });
  const check = (frame: number) => {
    if (renderError) throw new Error(`${id}, frame ${frame}: ${renderError.message}`);
  };
  const draw = (f: number) => flushSync(() => root.render(<Stage comp={comp} frame={f} />));
  draw(0);
  check(0);
  window.__deck = {
    compositions: comps.map(({ component: _c, ...rest }) => rest),
    setFrame: async (f) => { check(f); draw(f); check(f); await settle(); check(f); },
  };
}

const Preview: React.FC<{ comps: CompositionDef[] }> = ({ comps }) => {
  const params = new URLSearchParams(location.search);
  const [id, setId] = useState(params.get("comp") ?? comps[0]?.id);
  const comp = comps.find((c) => c.id === id) ?? comps[0];
  const [frame, setFrame] = useState(Number(params.get("frame") ?? 0));
  const [playing, setPlaying] = useState(false);
  const [box, setBox] = useState({ w: innerWidth, h: innerHeight });
  const start = useRef(0);

  useEffect(() => {
    const onResize = () => setBox({ w: innerWidth, h: innerHeight });
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);
  useEffect(() => {
    if (!playing) return;
    start.current = performance.now() - (frame / comp.fps) * 1000;
    let raf = 0;
    const tick = () => {
      const f = Math.floor(((performance.now() - start.current) / 1000) * comp.fps);
      if (f >= comp.durationInFrames) { setFrame(comp.durationInFrames - 1); setPlaying(false); return; }
      setFrame(f);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, comp]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space") { e.preventDefault(); setPlaying((p) => !p); }
      if (e.code === "ArrowRight") setFrame((f) => Math.min(comp.durationInFrames - 1, f + (e.shiftKey ? 30 : 1)));
      if (e.code === "ArrowLeft") setFrame((f) => Math.max(0, f - (e.shiftKey ? 30 : 1)));
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [comp]);

  const scale = Math.min((box.w - 40) / comp.width, (box.h - 120) / comp.height);
  const ui: React.CSSProperties = { font: "13px system-ui", color: "#ddd" };
  return (
    <div style={{ position: "fixed", inset: 0, background: "#1b1b1b", display: "flex", flexDirection: "column", alignItems: "center", ...ui }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", padding: 10 }}>
        <select value={comp.id} onChange={(e) => { setId(e.target.value); setFrame(0); setPlaying(false); }}>
          {comps.map((c) => <option key={c.id} value={c.id}>{c.id}</option>)}
        </select>
        <button onClick={() => setPlaying((p) => !p)}>{playing ? "Pause" : "Play"}</button>
        <span>frame {frame} / {comp.durationInFrames - 1} · {(frame / comp.fps).toFixed(2)}s</span>
        <span style={{ color: "#888" }}>space play · ←/→ step · shift = 1s</span>
      </div>
      <div style={{ width: comp.width * scale, height: comp.height * scale }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}><Stage comp={comp} frame={frame} /></div>
      </div>
      <input type="range" min={0} max={comp.durationInFrames - 1} value={frame} onChange={(e) => { setPlaying(false); setFrame(Number(e.target.value)); }} style={{ width: comp.width * scale, marginTop: 10 }} />
    </div>
  );
};

export function mount(comps: CompositionDef[]) {
  const el = document.getElementById("root")!;
  const params = new URLSearchParams(location.search);
  if (params.get("render")) mountRender(el, comps, params.get("comp") ?? comps[0].id);
  else createRoot(el).render(<Preview comps={comps} />);
}
