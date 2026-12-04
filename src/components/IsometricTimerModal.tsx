import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Play, RotateCcw, Timer, X } from 'lucide-react';
import { HevySoundName, playHevySound, triggerHaptic } from '../utils/sound';

interface IsometricTimerModalProps {
  timerSound: HevySoundName;
  onClose: () => void;
}

type IsometricMode = 'vacuum' | 'postural';
type IsometricPhase = 'idle' | 'prep' | 'hold' | 'done';

const PRESET_SECONDS = [15, 20, 30];

const MODE_INFO: Record<
  IsometricMode,
  { title: string; badge: string; cue: string }
> = {
  vacuum: {
    title: 'Stomach Vacuum',
    badge: 'TRANSVERSO ABDOMINAL',
    cue: 'Expire todo o ar, sugue o umbigo em direção à coluna e mantenha sem prender a garganta.',
  },
  postural: {
    title: 'Microrrotina Postural',
    badge: 'CERVICAL & ESCÁPULAS',
    cue: 'Queixo retraído (chin tuck), ombros para baixo/trás, costelas neutras e glúteos firmes.',
  },
};

export const IsometricTimerModal: React.FC<IsometricTimerModalProps> = ({
  timerSound,
  onClose,
}) => {
  const [mode, setMode] = useState<IsometricMode>('vacuum');
  const [presetSeconds, setPresetSeconds] = useState<number>(20);
  const [phase, setPhase] = useState<IsometricPhase>('idle');
  const [displaySeconds, setDisplaySeconds] = useState<number>(20);
  const [roundsCompleted, setRoundsCompleted] = useState<number>(0);

  const endTimestampRef = useRef<number>(0);
  const lastPrepTickRef = useRef<number | null>(null);
  const soundRef = useRef(timerSound);
  soundRef.current = timerSound;

  const startSession = () => {
    lastPrepTickRef.current = 3;
    endTimestampRef.current = Date.now() + 3000;
    setDisplaySeconds(3);
    setPhase('prep');
    playHevySound('set_complete_low');
    triggerHaptic(30);
  };

  const cancelSession = () => {
    lastPrepTickRef.current = null;
    setPhase('idle');
    setDisplaySeconds(presetSeconds);
  };

  useEffect(() => {
    if (phase !== 'prep' && phase !== 'hold') return;

    const tick = () => {
      const remMs = endTimestampRef.current - Date.now();
      const remSec = Math.max(0, Math.ceil(remMs / 1000));

      if (phase === 'prep') {
        if (remMs <= 0) {
          endTimestampRef.current = Date.now() + presetSeconds * 1000;
          lastPrepTickRef.current = null;
          setDisplaySeconds(presetSeconds);
          setPhase('hold');
          playHevySound('set_complete_medium');
          triggerHaptic(60);
          return;
        }
        setDisplaySeconds(remSec);
        if (remSec > 0 && lastPrepTickRef.current !== remSec) {
          lastPrepTickRef.current = remSec;
          playHevySound('set_complete_low');
          triggerHaptic(30);
        }
      } else if (phase === 'hold') {
        if (remMs <= 0) {
          setDisplaySeconds(0);
          setPhase('done');
          setRoundsCompleted((r) => r + 1);
          playHevySound(soundRef.current);
          triggerHaptic([200, 100, 200]);
          return;
        }
        setDisplaySeconds(remSec);
      }
    };

    tick();
    const interval = window.setInterval(tick, 100);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [phase, presetSeconds]);

  const info = MODE_INFO[mode];
  const progressPct =
    phase === 'hold'
      ? Math.max(0, Math.min(100, (displaySeconds / presetSeconds) * 100))
      : phase === 'prep'
      ? (displaySeconds / 3) * 100
      : 100;

  return (
    <div
      className="hevy-modal-backdrop"
      onClick={onClose}
      style={{ zIndex: 75 }}
    >
      <div
        className="hevy-modal-sheet"
        onClick={(e) => e.stopPropagation()}
        style={{ padding: 18, gap: 14 }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Timer size={20} color="var(--hevy-blue)" />
            <div>
              <h3 style={{ fontSize: 17, fontWeight: 700 }}>
                Mini Timer Isométrico
              </h3>
              <span style={{ fontSize: 11, color: 'var(--hevy-text-secondary)' }}>
                Séries concluídas hoje: <strong>{roundsCompleted}</strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar timer isométrico"
            style={{
              background: 'var(--hevy-elevated)',
              border: 'none',
              borderRadius: '50%',
              width: 44,
              height: 44,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--hevy-text)',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            backgroundColor: 'var(--hevy-elevated)',
            padding: 4,
            borderRadius: 12,
          }}
        >
          {(['vacuum', 'postural'] as IsometricMode[]).map((m) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                disabled={phase === 'prep' || phase === 'hold'}
                onClick={() => setMode(m)}
                style={{
                  minHeight: 44,
                  border: 'none',
                  borderRadius: 9,
                  backgroundColor: active ? 'var(--hevy-blue)' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--hevy-text-secondary)',
                  fontSize: 13,
                  fontWeight: 700,
                  opacity:
                    (phase === 'prep' || phase === 'hold') && !active ? 0.5 : 1,
                }}
              >
                {MODE_INFO[m].title}
              </button>
            );
          })}
        </div>

        {/* Cue Card */}
        <div
          className="hevy-card"
          style={{ padding: '10px 12px', backgroundColor: 'var(--hevy-card)' }}
        >
          <div
            style={{
              fontSize: 10,
              fontWeight: 700,
              color: 'var(--hevy-blue)',
              letterSpacing: 0.5,
            }}
          >
            {info.badge}
          </div>
          <p
            style={{
              fontSize: 13,
              color: 'var(--hevy-text-secondary)',
              marginTop: 4,
              lineHeight: 1.45,
            }}
          >
            {info.cue}
          </p>
        </div>

        {/* Duration Presets */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
          }}
        >
          {PRESET_SECONDS.map((sec) => {
            const active = presetSeconds === sec;
            return (
              <button
                key={sec}
                type="button"
                disabled={phase === 'prep' || phase === 'hold'}
                onClick={() => {
                  setPresetSeconds(sec);
                  if (phase === 'idle' || phase === 'done') {
                    setDisplaySeconds(sec);
                    setPhase('idle');
                  }
                }}
                style={{
                  minHeight: 44,
                  borderRadius: 10,
                  border: active
                    ? '1.5px solid var(--hevy-blue)'
                    : '1px solid var(--hevy-border)',
                  backgroundColor: active
                    ? 'var(--hevy-blue-soft)'
                    : 'var(--hevy-elevated)',
                  color: active ? 'var(--hevy-blue)' : 'var(--hevy-text)',
                  fontSize: 15,
                  fontWeight: 700,
                }}
              >
                {sec}s
              </button>
            );
          })}
        </div>

        {/* Central Countdown Display */}
        <div
          className="hevy-card"
          style={{
            padding: '22px 16px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            borderColor:
              phase === 'prep'
                ? 'var(--hevy-orange)'
                : phase === 'hold'
                ? 'var(--hevy-blue)'
                : phase === 'done'
                ? 'var(--hevy-green)'
                : 'var(--hevy-border)',
          }}
        >
          <span
            style={{
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: 0.8,
              padding: '4px 10px',
              borderRadius: 999,
              backgroundColor:
                phase === 'prep'
                  ? 'var(--hevy-orange-soft)'
                  : phase === 'hold'
                  ? 'var(--hevy-blue-soft)'
                  : phase === 'done'
                  ? 'var(--hevy-green-soft)'
                  : 'var(--hevy-elevated)',
              color:
                phase === 'prep'
                  ? 'var(--hevy-orange)'
                  : phase === 'hold'
                  ? 'var(--hevy-blue)'
                  : phase === 'done'
                  ? 'var(--hevy-green)'
                  : 'var(--hevy-text-secondary)',
            }}
          >
            {phase === 'prep'
              ? 'PREPARE-SE (3-2-1)'
              : phase === 'hold'
              ? 'SEGURE A CONTRAÇÃO!'
              : phase === 'done'
              ? 'SÉRIE CONCLUÍDA!'
              : 'PRONTO PARA INICIAR'}
          </span>

          <div
            style={{
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1,
              fontVariantNumeric: 'tabular-nums',
              color:
                phase === 'prep'
                  ? 'var(--hevy-orange)'
                  : phase === 'done'
                  ? 'var(--hevy-green)'
                  : 'var(--hevy-text)',
            }}
          >
            {phase === 'idle' ? `${presetSeconds}s` : `${displaySeconds}s`}
          </div>

          <div
            style={{
              width: '100%',
              height: 6,
              borderRadius: 999,
              backgroundColor: 'var(--hevy-elevated)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${phase === 'done' ? 100 : progressPct}%`,
                height: '100%',
                backgroundColor:
                  phase === 'prep'
                    ? 'var(--hevy-orange)'
                    : phase === 'done'
                    ? 'var(--hevy-green)'
                    : 'var(--hevy-blue)',
                transition: 'width 0.1s linear',
              }}
            />
          </div>
        </div>

        {/* One-Handed Primary Actions */}
        {phase === 'idle' && (
          <button
            type="button"
            className="hevy-btn-primary"
            style={{ width: '100%', minHeight: 52, fontSize: 16 }}
            onClick={startSession}
          >
            <Play size={18} /> Iniciar (3-2-1 → {presetSeconds}s)
          </button>
        )}

        {(phase === 'prep' || phase === 'hold') && (
          <button
            type="button"
            className="hevy-btn-secondary"
            style={{
              width: '100%',
              minHeight: 48,
              color: 'var(--hevy-red)',
              borderColor: 'rgba(255, 75, 75, 0.35)',
            }}
            onClick={cancelSession}
          >
            Cancelar Série
          </button>
        )}

        {phase === 'done' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="hevy-btn-secondary"
              style={{ flex: 1, minHeight: 48 }}
              onClick={onClose}
            >
              <CheckCircle2 size={16} /> Fechar
            </button>
            <button
              type="button"
              className="hevy-btn-primary"
              style={{ flex: 2, minHeight: 48 }}
              onClick={startSession}
            >
              <RotateCcw size={16} /> Próxima Série
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
