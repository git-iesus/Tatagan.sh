import React from 'react';
import { ArrowRight, Clock, SkipForward } from 'lucide-react';
import type { ActiveRestTimerState } from '../hooks/useRestTimer';
import { formatTimerMMSS } from '../utils/fitness';

interface RestTimerPillProps {
  timer: ActiveRestTimerState;
  remainingSeconds: number;
  isSheetExpanded: boolean;
  onAdjust: (deltaSeconds: number) => void;
  onSelectPreset: (seconds: number) => void;
  onSkip: () => void;
  onJumpToExercise?: (exerciseInstanceId: string) => void;
}

const PRESETS = [30, 60, 90, 120];

export const RestTimerPill: React.FC<RestTimerPillProps> = ({
  timer,
  remainingSeconds,
  isSheetExpanded,
  onAdjust,
  onSelectPreset,
  onSkip,
  onJumpToExercise,
}) => {
  const progressPct =
    timer.totalSeconds > 0
      ? Math.max(0, Math.min(100, (remainingSeconds / timer.totalSeconds) * 100))
      : 0;
  const accentColor = timer.isTransition
    ? 'var(--hevy-purple)'
    : 'var(--hevy-blue)';

  return (
    <div
      style={{
        position: 'absolute',
        bottom: isSheetExpanded
          ? 'calc(12px + var(--safe-bottom))'
          : 'calc(70px + var(--safe-bottom))',
        left: 12,
        right: 12,
        zIndex: 55,
        backgroundColor: 'rgba(18, 18, 20, 0.96)',
        backdropFilter: 'blur(14px)',
        border: `1px solid ${
          timer.isTransition ? 'rgba(167, 32, 244, 0.5)' : 'rgba(0, 140, 255, 0.45)'
        }`,
        borderRadius: 16,
        overflow: 'hidden',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.72)',
      }}
    >
      {/* Top Progress Bar */}
      <div
        style={{
          width: '100%',
          height: 3,
          backgroundColor: 'rgba(255, 255, 255, 0.08)',
        }}
      >
        <div
          style={{
            width: `${progressPct}%`,
            height: '100%',
            backgroundColor: accentColor,
            transition: 'width 0.25s linear',
          }}
        />
      </div>

      <div
        style={{
          padding: '8px 10px 8px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        {/* Main One-Handed Controls Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              minWidth: 0,
              flex: 1,
            }}
          >
            <div
              style={{
                fontSize: 22,
                fontWeight: 800,
                fontVariantNumeric: 'tabular-nums',
                color: accentColor,
                lineHeight: 1,
                flexShrink: 0,
              }}
            >
              {formatTimerMMSS(remainingSeconds)}
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: 'var(--hevy-text)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Clock size={11} color={accentColor} style={{ flexShrink: 0 }} />
                <span
                  style={{
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {timer.label}
                </span>
              </div>
              {timer.nextHint && (
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--hevy-text-secondary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {timer.nextHint}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => onAdjust(-15)}
              aria-label="Subtrair 15 segundos"
              style={{
                minHeight: 44,
                minWidth: 44,
                padding: '0 8px',
                borderRadius: 10,
                border: '1px solid var(--hevy-border)',
                backgroundColor: 'var(--hevy-elevated)',
                color: 'var(--hevy-text)',
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              -15s
            </button>
            <button
              type="button"
              onClick={() => onAdjust(15)}
              aria-label="Adicionar 15 segundos"
              style={{
                minHeight: 44,
                minWidth: 44,
                padding: '0 8px',
                borderRadius: 10,
                border: '1px solid var(--hevy-border)',
                backgroundColor: 'var(--hevy-elevated)',
                color: 'var(--hevy-text)',
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              +15s
            </button>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Pular descanso"
              style={{
                minHeight: 44,
                minWidth: 54,
                padding: '0 10px',
                borderRadius: 10,
                border: 'none',
                backgroundColor: accentColor,
                color: '#FFFFFF',
                fontSize: 12,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
              }}
            >
              <SkipForward size={13} />
              Pular
            </button>
          </div>
        </div>

        {/* Presets + Optional Biset Quick Jump */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: 5,
              flex: 1,
            }}
          >
            {PRESETS.map((preset) => {
              const isSelected = timer.totalSeconds === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  style={{
                    minHeight: 44,
                    borderRadius: 9,
                    border: isSelected
                      ? `1px solid ${accentColor}`
                      : '1px solid var(--hevy-border)',
                    backgroundColor: isSelected
                      ? 'rgba(0, 140, 255, 0.16)'
                      : 'rgba(255, 255, 255, 0.04)',
                    color: isSelected
                      ? 'var(--hevy-text)'
                      : 'var(--hevy-text-secondary)',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {preset}s
                </button>
              );
            })}
          </div>

          {timer.targetExerciseId && onJumpToExercise && (
            <button
              type="button"
              onClick={() => onJumpToExercise(timer.targetExerciseId!)}
              style={{
                minHeight: 44,
                padding: '0 10px',
                borderRadius: 9,
                border: '1px solid rgba(167, 32, 244, 0.45)',
                backgroundColor: 'var(--hevy-purple-soft)',
                color: 'var(--hevy-purple)',
                fontSize: 12,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                flexShrink: 0,
              }}
            >
              Ir <ArrowRight size={13} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
