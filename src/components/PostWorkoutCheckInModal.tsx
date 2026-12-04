import React, { useState } from 'react';
import { Activity, Check, Moon, Zap } from 'lucide-react';
import type { PostWorkoutCheckIn } from '../types';

interface PostWorkoutCheckInModalProps {
  workoutTitle: string;
  onSave: (checkIn: PostWorkoutCheckIn) => void;
  onSkip: () => void;
}

const PAIN_QUICK_VALUES = [0, 2, 4, 6, 8];
const SLEEP_OPTIONS = [
  { label: '5h', hours: 5 },
  { label: '6h', hours: 6 },
  { label: '7h', hours: 7 },
  { label: '8h', hours: 8 },
  { label: '9h+', hours: 9 },
];

function getPainColor(val: number): string {
  if (val === 0) return 'var(--hevy-green)';
  if (val <= 3) return 'var(--hevy-blue)';
  if (val <= 6) return 'var(--hevy-orange)';
  return 'var(--hevy-red)';
}

export const PostWorkoutCheckInModal: React.FC<
  PostWorkoutCheckInModalProps
> = ({ workoutTitle, onSave, onSkip }) => {
  const [lowerBackPain, setLowerBackPain] = useState<number>(0);
  const [neckPain, setNeckPain] = useState<number>(0);
  const [sleepHours, setSleepHours] = useState<number>(7);
  const [energyLevel, setEnergyLevel] = useState<number>(4);

  const handleSave = () => {
    onSave({
      lowerBackPain,
      neckPain,
      sleepHours,
      energyLevel,
      skipped: false,
      recordedAt: Date.now(),
    });
  };

  return (
    <div
      className="hevy-modal-backdrop"
      onClick={onSkip}
      style={{ zIndex: 80 }}
    >
      <div
        className="hevy-modal-sheet"
        onClick={(e) => e.stopPropagation()}
        style={{ padding: 18, gap: 14, overflowY: 'auto' }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 10,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: 'var(--hevy-blue)',
                textTransform: 'uppercase',
              }}
            >
              Check-in Pós-Treino (10s)
            </div>
            <h3
              style={{
                fontSize: 17,
                fontWeight: 700,
                marginTop: 2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {workoutTitle}
            </h3>
          </div>

          <button
            type="button"
            className="hevy-btn-secondary"
            style={{ minHeight: 44, minWidth: 68, padding: '0 14px', fontSize: 13 }}
            onClick={onSkip}
          >
            Pular
          </button>
        </div>

        {/* Dor Lombar */}
        <div
          className="hevy-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12 }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span
              style={{
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Activity size={15} color="var(--hevy-blue)" /> Dor Lombar (0–10)
            </span>
            <span
              style={{
                fontSize: 13,
                fontWeight: 800,
                color: getPainColor(lowerBackPain),
                backgroundColor: 'var(--hevy-elevated)',
                padding: '3px 10px',
                borderRadius: 999,
              }}
            >
              {lowerBackPain} / 10
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={lowerBackPain}
            onChange={(e) => setLowerBackPain(Number(e.target.value))}
            aria-label="Dor lombar de 0 a 10"
            style={{ width: '100%', height: 34, accentColor: 'var(--hevy-blue)' }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
            {PAIN_QUICK_VALUES.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setLowerBackPain(val)}
                style={{
                  minHeight: 44,
                  borderRadius: 9,
                  border:
                    lowerBackPain === val
                      ? '1.5px solid var(--hevy-blue)'
                      : '1px solid var(--hevy-border)',
                  backgroundColor:
                    lowerBackPain === val
                      ? 'var(--hevy-blue-soft)'
                      : 'var(--hevy-elevated)',
                  color:
                    lowerBackPain === val
                      ? 'var(--hevy-blue)'
                      : 'var(--hevy-text-secondary)',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                {val}
              </button>
            ))}
          </div>
        </div>

        {/* Dor Cervical */}
        <div
          className="hevy-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12 }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span
              style={{
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Activity size={15} color="var(--hevy-orange)" /> Dor Cervical (0–10)
            </span>
            <span
              style={{
                fontSize: 13,
                fontWeight: 800,
                color: getPainColor(neckPain),
                backgroundColor: 'var(--hevy-elevated)',
                padding: '3px 10px',
                borderRadius: 999,
              }}
            >
              {neckPain} / 10
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={neckPain}
            onChange={(e) => setNeckPain(Number(e.target.value))}
            aria-label="Dor cervical de 0 a 10"
            style={{ width: '100%', height: 34, accentColor: 'var(--hevy-blue)' }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
            {PAIN_QUICK_VALUES.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setNeckPain(val)}
                style={{
                  minHeight: 44,
                  borderRadius: 9,
                  border:
                    neckPain === val
                      ? '1.5px solid var(--hevy-blue)'
                      : '1px solid var(--hevy-border)',
                  backgroundColor:
                    neckPain === val
                      ? 'var(--hevy-blue-soft)'
                      : 'var(--hevy-elevated)',
                  color:
                    neckPain === val
                      ? 'var(--hevy-blue)'
                      : 'var(--hevy-text-secondary)',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                {val}
              </button>
            ))}
          </div>
        </div>

        {/* Sono */}
        <div
          className="hevy-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12 }}
        >
          <span
            style={{
              fontSize: 13,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Moon size={15} color="var(--hevy-purple)" /> Sono (última noite)
          </span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
            {SLEEP_OPTIONS.map((opt) => (
              <button
                key={opt.hours}
                type="button"
                onClick={() => setSleepHours(opt.hours)}
                style={{
                  minHeight: 44,
                  borderRadius: 9,
                  border:
                    sleepHours === opt.hours
                      ? '1.5px solid var(--hevy-purple)'
                      : '1px solid var(--hevy-border)',
                  backgroundColor:
                    sleepHours === opt.hours
                      ? 'var(--hevy-purple-soft)'
                      : 'var(--hevy-elevated)',
                  color:
                    sleepHours === opt.hours
                      ? 'var(--hevy-purple)'
                      : 'var(--hevy-text)',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Energia */}
        <div
          className="hevy-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12 }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span
              style={{
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Zap size={15} color="var(--hevy-gold)" /> Energia no Treino (1–5)
            </span>
            <span style={{ fontSize: 12, color: 'var(--hevy-text-secondary)' }}>
              {energyLevel === 1
                ? 'Muito baixa'
                : energyLevel === 2
                ? 'Baixa'
                : energyLevel === 3
                ? 'Moderada'
                : energyLevel === 4
                ? 'Boa'
                : 'Máxima'}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
            {[1, 2, 3, 4, 5].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setEnergyLevel(lvl)}
                style={{
                  minHeight: 48,
                  borderRadius: 10,
                  border:
                    energyLevel === lvl
                      ? '1.5px solid var(--hevy-gold)'
                      : '1px solid var(--hevy-border)',
                  backgroundColor:
                    energyLevel === lvl
                      ? 'rgba(255, 198, 62, 0.16)'
                      : 'var(--hevy-elevated)',
                  color:
                    energyLevel === lvl
                      ? 'var(--hevy-gold)'
                      : 'var(--hevy-text)',
                  fontSize: 16,
                  fontWeight: 800,
                }}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {/* Footer Actions */}
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="hevy-btn-secondary"
            style={{ flex: 1, minHeight: 48 }}
            onClick={onSkip}
          >
            Pular
          </button>
          <button
            type="button"
            className="hevy-btn-primary"
            style={{ flex: 2, minHeight: 48 }}
            onClick={handleSave}
          >
            <Check size={17} /> Salvar Check-in
          </button>
        </div>
      </div>
    </div>
  );
};
