/**
 * DEV-ONLY. Drives the stress screen for as long as it is mounted: slow
 * scrolls, flings, rests, the full-screen viewer, a fake sheet (`active`
 * off) and scope changes, in a seeded order so a run can be repeated.
 */
import { useEffect, useRef } from "react";

export interface StressControls {
  scrollTo: (offset: number, animated: boolean) => void;
  /** Total scrollable height. */
  length: () => number;
  openViewer: () => Promise<void>;
  setSheet: (open: boolean) => void;
  nextScope: () => void;
  log: (line: string) => void;
}

const STEPS = ["slow", "slow", "rest", "fling", "fling", "rest", "slow", "viewer", "sheet", "scope", "jitter"] as const;

function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

export function useStressDriver(controls: StressControls, running: boolean, seed = 7): void {
  const ref = useRef(controls);
  ref.current = controls;
  useEffect(() => {
    if (!running) return;
    let alive = true;
    let offset = 0;
    let count = 0;
    const random = seeded(seed);
    const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
    const go = (to: number, animated: boolean) => {
      offset = Math.max(0, Math.min(to, ref.current.length()));
      ref.current.scrollTo(offset, animated);
    };
    /** `points` per 16 ms tick. */
    const crawl = async (to: number, points: number) => {
      const target = Math.max(0, Math.min(to, ref.current.length()));
      while (alive && Math.abs(target - offset) > 0.5) {
        go(offset + Math.sign(target - offset) * Math.min(points, Math.abs(target - offset)), false);
        await sleep(16);
      }
    };
    const run = async () => {
      await sleep(2000);
      while (alive) {
        const step = STEPS[Math.floor(random() * STEPS.length)];
        const down = offset < ref.current.length() * 0.2 || (offset < ref.current.length() * 0.8 && random() < 0.5);
        const sign = down ? 1 : -1;
        ref.current.log(`${++count} ${step} at ${Math.round(offset)}`);
        if (step === "slow") await crawl(offset + sign * (200 + random() * 700), 1 + Math.floor(random() * 5));
        else if (step === "fling") for (let i = 0; i < 3 && alive; i++) await crawl(offset + sign * 1400, 70);
        else if (step === "jitter") for (let i = 0; i < 8 && alive; i++) await crawl(offset + (i % 2 ? -90 : 90), 6);
        else if (step === "viewer") await ref.current.openViewer();
        else if (step === "sheet") {
          ref.current.setSheet(true);
          await sleep(200 + random() * 1500);
          ref.current.setSheet(false);
        } else if (step === "scope") {
          ref.current.nextScope();
          go(0, false);
        }
        await sleep(100 + random() * 2500);
      }
    };
    void run();
    return () => {
      alive = false;
      ref.current.setSheet(false);
    };
  }, [running, seed]);
}
