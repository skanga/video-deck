import React, { createContext, useContext } from "react";
import { AbsoluteFill, CompositionDef, Sequence, interpolate, useCurrentFrame } from "../engine";
import { C } from "./theme";

// Transition lengths in frames (30 fps). Slow enough to follow, fast enough not to drag.
export const DIP = 22; // fade through the background color
export const HAND = 30; // overlap where the next scene morphs in over the previous one
export const OUT = 18; // outgoing scene fades faster than the incoming morph, so nothing ghosts
export const READ = 120; // hold after the last text lands: ~4 s of reading time

export type Enter = "cut" | "dip" | "handoff";
// `len` is the scene's own length. Cuts/dips add no time; shots preceding a dip
// must be at least DIP frames long;
// each incoming handoff subtracts HAND frames from the sum. place() gives the exact length.
// `say` is the narration spoken over this shot, starting `sayAt` frames in (default 10).
export type Shot = { id: string; component: React.FC; len: number; enter?: Enter; say?: string; sayAt?: number };
// Narration voice for a film. See `npm run voice -- --voices`.
export type Narration = { voice?: string; speed?: number };

type Placed = Shot & { start: number; content: number; seqLen: number; exitAt: number | null };

export function validateShots(shots: Shot[]): void {
  if (!Array.isArray(shots) || !shots.length) throw new Error("A film needs at least one shot.");
  const ids = new Set<string>();
  shots.forEach((s, i) => {
    if (!s || typeof s.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(s.id)) {
      throw new Error(`Shot ${i + 1}: id must start with a letter or digit and contain only letters, digits, _ or -.`);
    }
    if (ids.has(s.id)) throw new Error(`Duplicate shot id "${s.id}".`);
    ids.add(s.id);
    if (!Number.isSafeInteger(s.len) || s.len <= 0) throw new Error(`Shot "${s.id}": len must be a positive safe integer.`);
    if (s.enter !== undefined && !["cut", "dip", "handoff"].includes(s.enter)) throw new Error(`Shot "${s.id}": enter must be cut, dip or handoff.`);
    if (s.say !== undefined && typeof s.say !== "string") throw new Error(`Shot "${s.id}": say must be a string.`);
    const sayAt = s.sayAt ?? (s.say?.trim() ? 10 : undefined);
    if (sayAt !== undefined && (!Number.isSafeInteger(sayAt) || sayAt < 0 || sayAt >= s.len)) {
      throw new Error(`Shot "${s.id}": sayAt must be a nonnegative integer smaller than len.`);
    }
    if (i > 0 && s.enter === "handoff" && (s.len < HAND || shots[i - 1].len < HAND)) {
      throw new Error(`Shot "${s.id}": handoff requires both adjacent shots to be at least ${HAND} frames.`);
    }
    if (i > 0 && (s.enter ?? "dip") === "dip" && shots[i - 1].len < DIP) {
      throw new Error(`Shot "${s.id}": dip requires the preceding shot "${shots[i - 1].id}" to be at least ${DIP} frames. Use enter: "cut" for shorter shots.`);
    }
  });
}

export function place(shots: Shot[]): { placed: Placed[]; length: number } {
  validateShots(shots);
  const placed: Placed[] = [];
  let end = 0;
  shots.forEach((s, i) => {
    const enter = i === 0 ? "cut" : s.enter ?? "dip";
    const start = enter === "dip" ? Math.max(0, end - DIP) : enter === "handoff" ? end - HAND : end;
    const content = enter === "dip" && i > 0 ? start + DIP : start;
    placed.push({ ...s, enter, start, content, seqLen: content - start + s.len, exitAt: null });
    end = content + s.len;
    if (!Number.isSafeInteger(end)) throw new Error(`Shot "${s.id}": total film length exceeds safe integer frame counts.`);
  });
  placed.forEach((p, i) => {
    const next = placed[i + 1];
    if (next?.enter === "handoff") p.exitAt = p.len - HAND; // relative to the shot's content start
  });
  return { placed, length: end };
}

// True in films with narration, whose exports carry subtitles over the bottom of the frame.
const SubtitledCtx = createContext(false);
export const useSubtitled = () => useContext(SubtitledCtx);
const narrated = (shots: Shot[]) => shots.some((s) => s.say?.trim());

const ExitCtx = createContext({ exit: 0, handing: false });
// 0 -> 1 while this scene hands off to the next one. Use it for custom exit motion.
export const useExit = () => useContext(ExitCtx).exit;
// True from the first frame the next shot is drawn on top. Hide shared elements the next shot redraws.
export const useHandingOff = () => useContext(ExitCtx).handing;

const Dip: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  const cl = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
  const bg = interpolate(f, [0, DIP], [0, 1], cl);
  const o = interpolate(f, [DIP, DIP + 16], [0, 1], cl);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: C.bg, opacity: bg }} />
      <Sequence from={DIP} layout="none">
        <AbsoluteFill style={{ opacity: o, filter: o < 1 ? `blur(${(1 - o) * 6}px)` : undefined }}>{children}</AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
};

const WithExit: React.FC<{ exitAt: number | null; children: React.ReactNode }> = ({ exitAt, children }) => {
  const f = useCurrentFrame();
  const exit = exitAt === null ? 0 : interpolate(f, [exitAt, exitAt + OUT], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <ExitCtx.Provider value={{ exit, handing: exitAt !== null && f >= exitAt }}>
      <AbsoluteFill style={{ opacity: 1 - exit, filter: exit > 0 ? `blur(${exit * 6}px)` : undefined }}>{children}</AbsoluteFill>
    </ExitCtx.Provider>
  );
};

// Plays the shots back to back on the shared background, applying each shot's entry transition.
export const Film: React.FC<{ shots: Shot[] }> = ({ shots }) => {
  const { placed } = place(shots);
  return (
    <SubtitledCtx.Provider value={narrated(shots)}>
    <AbsoluteFill style={{ background: C.bg }}>
      {placed.map((p) => {
        const Comp = p.component;
        const body = <WithExit exitAt={p.exitAt}><Comp /></WithExit>;
        return (
          <Sequence key={p.id} from={p.start} durationInFrames={p.seqLen}>
            {p.enter === "dip" && p.start !== p.content ? <Dip>{body}</Dip> : body}
          </Sequence>
        );
      })}
    </AbsoluteFill>
    </SubtitledCtx.Provider>
  );
};

const base = { width: 1920, height: 1080, fps: 30 };

// The full film plus one composition per shot, so each scene can be previewed and stilled on its own.
export function filmCompositions(id: string, shots: Shot[], narration?: Narration): CompositionDef[] {
  const FilmComp: React.FC = () => <Film shots={shots} />;
  const { placed, length } = place(shots);
  const meta = placed.map((p) => ({ id: p.id, start: p.content, len: p.len, say: p.say, sayAt: p.sayAt }));
  return [
    { id, component: FilmComp, durationInFrames: length, shots: meta, narration, ...base },
    ...shots.map((s) => {
      const Solo: React.FC = () => (
        <SubtitledCtx.Provider value={narrated(shots)}>
          <AbsoluteFill style={{ background: C.bg }}><s.component /></AbsoluteFill>
        </SubtitledCtx.Provider>
      );
      return { id: `${id}-${s.id}`, component: Solo, durationInFrames: s.len, ...base };
    }),
  ];
}

// Frame in the full film where a shot's own frame 0 lands. Handy for stills of transitions.
export const shotStart = (shots: Shot[], id: string) => place(shots).placed.find((p) => p.id === id)?.content ?? 0;
