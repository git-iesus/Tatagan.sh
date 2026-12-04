import { useCallback, useEffect, useRef, useState } from 'react';
import type { RestTimerMode } from '../types';
import { HevySoundName, playHevySound, triggerHaptic } from '../utils/sound';

const REST_TIMER_STORAGE_KEY = 'tatagan_rest_timer_v1';

export interface ActiveRestTimerState {
  endTimestamp: number;
  totalSeconds: number;
  label: string;
  nextHint?: string;
  isTransition?: boolean;
  targetExerciseId?: string;
}

export interface PassiveRestToast {
  id: number;
  exerciseTitle: string;
  restText: string;
  nextHint?: string;
  isTransition?: boolean;
  targetExerciseId?: string;
}

export function formatRestDurationLabel(seconds: number): string {
  if (seconds <= 0) return 'Livre';
  if (seconds < 60) return `${seconds}s`;
  if (seconds === 60) return '1 minuto';
  if (seconds % 60 === 0) return `${seconds / 60} minutos`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')} min`;
}

function loadStoredTimer(): ActiveRestTimerState | null {
  try {
    const raw = localStorage.getItem(REST_TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveRestTimerState;
    if (
      parsed &&
      typeof parsed.endTimestamp === 'number' &&
      parsed.endTimestamp > Date.now()
    ) {
      return parsed;
    }
    localStorage.removeItem(REST_TIMER_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

export function useRestTimer({
  mode,
  sound,
}: {
  mode: RestTimerMode;
  sound: HevySoundName;
}) {
  const [activeTimer, setActiveTimer] = useState<ActiveRestTimerState | null>(
    () => loadStoredTimer()
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => {
    const stored = loadStoredTimer();
    return stored
      ? Math.max(0, Math.ceil((stored.endTimestamp - Date.now()) / 1000))
      : 0;
  });
  const [passiveToast, setPassiveToast] = useState<PassiveRestToast | null>(
    null
  );

  const soundRef = useRef(sound);
  soundRef.current = sound;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const firedEndTimestampRef = useRef<number | null>(null);
  const passiveTimeoutRef = useRef<number | null>(null);

  // Persist active countdown to localStorage so reload / screen-lock keeps exact endTimestamp
  useEffect(() => {
    try {
      if (activeTimer) {
        localStorage.setItem(REST_TIMER_STORAGE_KEY, JSON.stringify(activeTimer));
      } else {
        localStorage.removeItem(REST_TIMER_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [activeTimer]);

  // Timestamp-driven countdown immune to mobile screen lock / tab throttling
  useEffect(() => {
    if (!activeTimer) {
      setRemainingSeconds(0);
      return;
    }

    const syncClock = () => {
      const rem = Math.max(
        0,
        Math.ceil((activeTimer.endTimestamp - Date.now()) / 1000)
      );
      setRemainingSeconds(rem);

      if (rem <= 0 && firedEndTimestampRef.current !== activeTimer.endTimestamp) {
        firedEndTimestampRef.current = activeTimer.endTimestamp;
        playHevySound(soundRef.current);
        triggerHaptic([200, 100, 200]);
        setActiveTimer(null);
      }
    };

    syncClock();
    const interval = window.setInterval(syncClock, 250);
    window.addEventListener('focus', syncClock);
    document.addEventListener('visibilitychange', syncClock);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', syncClock);
      document.removeEventListener('visibilitychange', syncClock);
    };
  }, [activeTimer]);

  useEffect(() => {
    return () => {
      if (passiveTimeoutRef.current) {
        clearTimeout(passiveTimeoutRef.current);
      }
    };
  }, []);

  const dismissPassiveToast = useCallback(() => {
    if (passiveTimeoutRef.current) {
      clearTimeout(passiveTimeoutRef.current);
      passiveTimeoutRef.current = null;
    }
    setPassiveToast(null);
  }, []);

  const skipRest = useCallback(() => {
    setActiveTimer(null);
    setRemainingSeconds(0);
    firedEndTimestampRef.current = null;
    try {
      localStorage.removeItem(REST_TIMER_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const startRest = useCallback(
    (
      seconds: number,
      opts: {
        label: string;
        nextHint?: string;
        isTransition?: boolean;
        targetExerciseId?: string;
      }
    ) => {
      if (passiveTimeoutRef.current) {
        clearTimeout(passiveTimeoutRef.current);
        passiveTimeoutRef.current = null;
      }

      if (seconds <= 0) {
        skipRest();
        return;
      }

      if (modeRef.current === 'passive') {
        skipRest();
        const id = Date.now();
        setPassiveToast({
          id,
          exerciseTitle: opts.label,
          restText: formatRestDurationLabel(seconds),
          nextHint: opts.nextHint,
          isTransition: opts.isTransition,
          targetExerciseId: opts.targetExerciseId,
        });
        passiveTimeoutRef.current = window.setTimeout(() => {
          setPassiveToast((curr) => (curr?.id === id ? null : curr));
        }, 4500);
        return;
      }

      setPassiveToast(null);
      firedEndTimestampRef.current = null;
      const endTimestamp = Date.now() + seconds * 1000;
      setRemainingSeconds(seconds);
      setActiveTimer({
        endTimestamp,
        totalSeconds: seconds,
        label: opts.label,
        nextHint: opts.nextHint,
        isTransition: opts.isTransition,
        targetExerciseId: opts.targetExerciseId,
      });
    },
    [skipRest]
  );

  const adjustRest = useCallback(
    (deltaSeconds: number) => {
      setActiveTimer((prev) => {
        if (!prev) return null;
        const currentRem = Math.max(
          0,
          Math.ceil((prev.endTimestamp - Date.now()) / 1000)
        );
        const nextRem = currentRem + deltaSeconds;
        if (nextRem <= 0) {
          setRemainingSeconds(0);
          return null;
        }
        const nextEnd = Date.now() + nextRem * 1000;
        firedEndTimestampRef.current = null;
        setRemainingSeconds(nextRem);
        return {
          ...prev,
          endTimestamp: nextEnd,
          totalSeconds: Math.max(prev.totalSeconds, nextRem),
        };
      });
    },
    []
  );

  const setPreset = useCallback((seconds: number) => {
    if (seconds <= 0) return;
    firedEndTimestampRef.current = null;
    const nextEnd = Date.now() + seconds * 1000;
    setRemainingSeconds(seconds);
    setActiveTimer((prev) => ({
      endTimestamp: nextEnd,
      totalSeconds: seconds,
      label: prev?.label || 'Descanso',
      nextHint: prev?.nextHint,
      isTransition: prev?.isTransition,
      targetExerciseId: prev?.targetExerciseId,
    }));
  }, []);

  return {
    activeTimer,
    remainingSeconds,
    passiveToast,
    startRest,
    adjustRest,
    setPreset,
    skipRest,
    dismissPassiveToast,
  };
}
