// Free walking in role play (v7 fix): W A S D / arrow keys and the virtual joystick turn into a short `move_to` ahead of the character,
// repeated while the input is held. Every step is an ordinary `move_to` SimCommand (recorded in the command log). The tap anywhere path
// and the Đi tới… list send the same command.
import { useCallback, useEffect, useRef } from 'react';
import type { MiniPhoenix } from '../../../diorama/index.ts';
import type { PlayerAction } from '../../../sim/types.ts';

/** Milliseconds between steps while a direction is held. */
export const STEP_EVERY_MS = 450;

const KEY_DIR: Record<string, [number, number]> = {
  w: [0, 1],
  arrowup: [0, 1],
  s: [0, -1],
  arrowdown: [0, -1],
  a: [-1, 0],
  arrowleft: [-1, 0],
  d: [1, 0],
  arrowright: [1, 0],
};

export interface FreeWalkOptions {
  /** A role that walks is being played and nothing modal is open. */
  active: boolean;
  handle: () => MiniPhoenix | null;
  act: (a: PlayerAction) => void;
  /** Nothing walkable that way (said once per press). */
  onBlocked: () => void;
}

export function useFreeWalk({ active, handle, act, onBlocked }: FreeWalkOptions): { stick: (right: number, up: number) => void } {
  const keys = useRef(new Set<string>());
  const stickRef = useRef({ x: 0, y: 0 });
  const timer = useRef<number | null>(null);
  const last = useRef('');
  const blockedSaid = useRef(false);
  const live = useRef({ active, handle, act, onBlocked });
  useEffect(() => {
    live.current = { active, handle, act, onBlocked };
  });

  const vector = (): [number, number] => {
    let x = stickRef.current.x;
    let y = stickRef.current.y;
    for (const k of keys.current) {
      const d = KEY_DIR[k];
      if (d) {
        x += d[0];
        y += d[1];
      }
    }
    return [x, y];
  };
  const stop = useCallback(() => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
    last.current = '';
    blockedSaid.current = false;
  }, []);
  const step = useCallback(() => {
    const { active: on, handle: h, act: send, onBlocked: blocked } = live.current;
    const [x, y] = vector();
    if (!on || (x === 0 && y === 0)) {
      if (!on || timer.current !== null) stop();
      return;
    }
    const res = h()?.walkInput(x, y);
    if (res?.ok) {
      blockedSaid.current = false;
      const key = `${res.target.zone}:${res.target.x}:${res.target.z}`;
      if (key !== last.current) {
        last.current = key;
        send({ kind: 'move_to', target: res.target });
      }
    } else if (!blockedSaid.current) {
      blockedSaid.current = true;
      blocked();
    }
  }, [stop]);
  const kick = useCallback(() => {
    step();
    if (timer.current === null && (vector()[0] !== 0 || vector()[1] !== 0)) timer.current = window.setInterval(step, STEP_EVERY_MS);
  }, [step]);

  useEffect(() => {
    if (!active) {
      keys.current.clear();
      stickRef.current = { x: 0, y: 0 };
      stop();
      return;
    }
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (!KEY_DIR[k] || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      e.preventDefault();
      if (!keys.current.has(k)) {
        keys.current.add(k);
        blockedSaid.current = false;
        kick();
      }
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.key.toLowerCase());
      if (vector()[0] === 0 && vector()[1] === 0) stop();
    };
    const clear = () => {
      keys.current.clear();
      stickRef.current = { x: 0, y: 0 };
      stop();
    };
    document.addEventListener('keydown', down);
    document.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      document.removeEventListener('keydown', down);
      document.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      clear();
    };
  }, [active, kick, stop]);

  const stick = useCallback(
    (right: number, up: number) => {
      stickRef.current = { x: right, y: up };
      if (right === 0 && up === 0) {
        if (keys.current.size === 0) stop();
      } else {
        blockedSaid.current = false;
        kick();
      }
    },
    [kick, stop]
  );
  return { stick };
}
