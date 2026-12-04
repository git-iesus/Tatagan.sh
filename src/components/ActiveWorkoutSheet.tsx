import React, { useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  Clock,
  Disc,
  Info,
  Link2,
  MoreVertical,
  Plus,
  Scale,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CompletedWorkout,
  Exercise,
  SetType,
  WorkoutExercise,
  WorkoutSet,
} from '../types';
import { DEFAULT_REST_SECONDS } from '../data/initialData';
import type {
  ActiveRestTimerState,
  PassiveRestToast,
} from '../hooks/useRestTimer';
import {
  MUSCLE_LABELS,
  calculateExercisesVolume,
  formatRirChip,
  formatTimerMMSS,
  getEffectiveSetNumber,
  getPreviousWorkingSetReference,
  getSupersetSequenceInfo,
  rirToRpe,
  type GhostSetReference,
} from '../utils/fitness';
import { triggerHaptic } from '../utils/sound';
import { RestTimerPill } from './RestTimerPill';

export interface LiveWorkoutState {
  id: string;
  title: string;
  startTime: number;
  exercises: WorkoutExercise[];
}

interface ActiveWorkoutSheetProps {
  activeWorkout: LiveWorkoutState;
  setActiveWorkout: React.Dispatch<
    React.SetStateAction<LiveWorkoutState | null>
  >;
  workouts: CompletedWorkout[];
  exerciseMap: Record<string, Exercise>;
  bodyWeightKg: number;
  elapsedSeconds: number;
  restTimer: ActiveRestTimerState | null;
  restRemainingSeconds: number;
  passiveToast: PassiveRestToast | null;
  onDismissPassiveToast: () => void;
  onAdjustRest: (deltaSeconds: number) => void;
  onSelectRestPreset: (seconds: number) => void;
  onSkipRest: () => void;
  feedbackToast: string | null;
  onShowFeedbackToast: (msg: string) => void;
  onDismissFeedbackToast: () => void;
  onMinimize: () => void;
  onFinish: () => void;
  onDiscard: () => void;
  onOpenPicker: () => void;
  onInspectExercise: (exercise: Exercise) => void;
  onOpenPlateCalc: (exerciseInstanceId: string, initialWeight: number) => void;
  onOpenReplaceExercise: (
    exerciseInstance: WorkoutExercise,
    meta: Exercise
  ) => void;
  onRemoveExercise: (exerciseInstance: WorkoutExercise) => void;
  onToggleSetComplete: (
    exInstance: WorkoutExercise,
    setItem: WorkoutSet,
    ghost: GhostSetReference | null
  ) => void;
}

const SET_TYPE_CONFIG: Record<
  SetType,
  { badge: string; label: string; color: string; bg: string }
> = {
  normal: {
    badge: '1',
    label: 'Série Normal',
    color: 'var(--hevy-text)',
    bg: 'var(--hevy-elevated)',
  },
  warmup: {
    badge: 'W',
    label: 'Aquecimento (fora do volume e PRs)',
    color: 'var(--hevy-orange)',
    bg: 'var(--hevy-orange-soft)',
  },
  dropset: {
    badge: 'D',
    label: 'Drop Set',
    color: 'var(--hevy-purple)',
    bg: 'var(--hevy-purple-soft)',
  },
  failure: {
    badge: 'F',
    label: 'Até a Falha (Failure)',
    color: 'var(--hevy-red)',
    bg: 'var(--hevy-red-soft)',
  },
};

const SET_TYPE_ORDER: SetType[] = ['normal', 'warmup', 'dropset', 'failure'];
const REST_PRESETS = [30, 60, 90, 120];

const RIR_OPTIONS = [
  {
    rir: 0,
    title: 'RIR 0',
    subtitle: 'Falha Muscular · RPE 10',
    color: 'var(--hevy-red)',
  },
  {
    rir: 1,
    title: 'RIR 1',
    subtitle: '1 rep na reserva · RPE 9',
    color: 'var(--hevy-orange)',
  },
  {
    rir: 2,
    title: 'RIR 2',
    subtitle: '2 reps na reserva · RPE 8',
    color: 'var(--hevy-blue)',
  },
  {
    rir: 3,
    title: 'RIR 3+',
    subtitle: '3 ou mais reservas · RPE ≤7',
    color: 'var(--hevy-green)',
  },
];

function formatSuggestedRest(seconds: number): string {
  if (seconds <= 0) return 'Livre';
  if (seconds < 60) return `${seconds}s`;
  if (seconds === 60) return '1 min';
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const ActiveWorkoutSheet: React.FC<ActiveWorkoutSheetProps> = ({
  activeWorkout,
  setActiveWorkout,
  workouts,
  exerciseMap,
  bodyWeightKg,
  elapsedSeconds,
  restTimer,
  restRemainingSeconds,
  passiveToast,
  onDismissPassiveToast,
  onAdjustRest,
  onSelectRestPreset,
  onSkipRest,
  feedbackToast,
  onShowFeedbackToast,
  onDismissFeedbackToast,
  onMinimize,
  onFinish,
  onDiscard,
  onOpenPicker,
  onInspectExercise,
  onOpenPlateCalc,
  onOpenReplaceExercise,
  onRemoveExercise,
  onToggleSetComplete,
}) => {
  const [activeExerciseMenuId, setActiveExerciseMenuId] = useState<
    string | null
  >(null);
  const [assistedModeMap, setAssistedModeMap] = useState<
    Record<string, 'assist' | 'extra'>
  >({});
  const [rirTarget, setRirTarget] = useState<{
    exerciseInstanceId: string;
    setId: string;
    currentRir: number | null;
  } | null>(null);

  const exerciseCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const jumpToExercise = (exerciseInstanceId: string) => {
    const el = exerciseCardRefs.current[exerciseInstanceId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      triggerHaptic(12);
    }
  };

  const updateSetField = (
    exerciseInstanceId: string,
    setId: string,
    updater: (s: WorkoutSet) => WorkoutSet
  ) => {
    setActiveWorkout((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) => {
          if (ex.id !== exerciseInstanceId) return ex;
          return {
            ...ex,
            sets: ex.sets.map((s) => (s.id === setId ? updater(s) : s)),
          };
        }),
      };
    });
  };

  const handleCycleSetType = (
    exerciseInstanceId: string,
    setItem: WorkoutSet
  ) => {
    const idx = SET_TYPE_ORDER.indexOf(setItem.type);
    const nextType = SET_TYPE_ORDER[(idx + 1) % SET_TYPE_ORDER.length];
    updateSetField(exerciseInstanceId, setItem.id, (s) => ({
      ...s,
      type: nextType,
    }));
  };

  const handleAddSet = (exerciseInstanceId: string) => {
    setActiveWorkout((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) => {
          if (ex.id !== exerciseInstanceId) return ex;
          const lastSet = ex.sets[ex.sets.length - 1];
          const newSet: WorkoutSet = {
            id: `set-${Date.now()}-${ex.sets.length + 1}`,
            type: 'normal',
            weightKg: lastSet ? lastSet.weightKg : null,
            reps: lastSet ? lastSet.reps : 10,
            rir: lastSet?.rir ?? null,
            rpe: lastSet?.rpe ?? null,
            completed: false,
          };
          return { ...ex, sets: [...ex.sets, newSet] };
        }),
      };
    });
  };

  const handleRemoveSet = (exerciseInstanceId: string, setId: string) => {
    setActiveWorkout((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) => {
          if (ex.id !== exerciseInstanceId) return ex;
          return {
            ...ex,
            sets: ex.sets.filter((s) => s.id !== setId),
          };
        }),
      };
    });
  };

  const handleToggleBiset = (exIndex: number) => {
    const target = activeWorkout.exercises[exIndex];
    if (!target) return;

    // If already in a superset, unlink it (and unlink orphan partner if alone)
    if (target.supersetGroup !== null && target.supersetGroup !== undefined) {
      const oldGroup = target.supersetGroup;
      setActiveWorkout((prev) => {
        if (!prev) return null;
        const remainingInGroup = prev.exercises.filter(
          (e) => e.id !== target.id && e.supersetGroup === oldGroup
        );
        const clearSingleOrphan = remainingInGroup.length === 1;
        return {
          ...prev,
          exercises: prev.exercises.map((e) => {
            if (e.id === target.id) return { ...e, supersetGroup: null };
            if (clearSingleOrphan && e.supersetGroup === oldGroup) {
              return { ...e, supersetGroup: null };
            }
            return e;
          }),
        };
      });
      return;
    }

    if (activeWorkout.exercises.length < 2) {
      onShowFeedbackToast(
        'Adicione mais um exercício para formar um Biset (4A / 4B).'
      );
      return;
    }

    const partner =
      activeWorkout.exercises[exIndex + 1] ??
      activeWorkout.exercises[exIndex - 1];
    if (!partner) return;

    const existingGroups = activeWorkout.exercises
      .map((e) => e.supersetGroup || 0)
      .filter((g) => g > 0);
    const nextGroupId =
      partner.supersetGroup ??
      (existingGroups.length > 0 ? Math.max(...existingGroups) + 1 : 1);

    setActiveWorkout((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map((e) =>
          e.id === target.id || e.id === partner.id
            ? { ...e, supersetGroup: nextGroupId }
            : e
        ),
      };
    });
    triggerHaptic(15);
  };

  const getExerciseInputMode = (ex: WorkoutExercise): 'assist' | 'extra' => {
    if (assistedModeMap[ex.id]) return assistedModeMap[ex.id];
    const hasPositiveWorking = ex.sets.some(
      (s) => s.type !== 'warmup' && (s.weightKg ?? 0) > 0
    );
    return hasPositiveWorking ? 'extra' : 'assist';
  };

  const setExerciseInputMode = (
    ex: WorkoutExercise,
    mode: 'assist' | 'extra'
  ) => {
    setAssistedModeMap((prev) => ({ ...prev, [ex.id]: mode }));
    setActiveWorkout((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map((item) => {
          if (item.id !== ex.id) return item;
          return {
            ...item,
            sets: item.sets.map((s) => {
              if (s.completed || s.weightKg === null || s.weightKg === 0) {
                return s;
              }
              const absVal = Math.abs(s.weightKg);
              return {
                ...s,
                weightKg: mode === 'assist' ? -absVal : absVal,
              };
            }),
          };
        }),
      };
    });
  };

  const totalEffectiveVolume = calculateExercisesVolume(
    activeWorkout.exercises,
    bodyWeightKg
  );

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: 'var(--hevy-bg)',
        zIndex: 50,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          padding: '10px 12px',
          backgroundColor: 'var(--hevy-surface-1)',
          borderBottom: '1px solid var(--hevy-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <button
          type="button"
          onClick={onMinimize}
          className="hevy-btn-secondary"
          style={{ minWidth: 44, minHeight: 44, padding: '0 10px' }}
          title="Minimizar treino"
          aria-label="Minimizar treino"
        >
          <ChevronDown size={19} />
        </button>

        <div style={{ textAlign: 'center', flex: 1, minWidth: 0 }}>
          <input
            type="text"
            value={activeWorkout.title}
            onChange={(e) =>
              setActiveWorkout({ ...activeWorkout, title: e.target.value })
            }
            style={{
              background: 'none',
              border: 'none',
              outline: 'none',
              fontWeight: 700,
              fontSize: 15,
              textAlign: 'center',
              width: '100%',
            }}
          />
          <div
            style={{
              fontSize: 12,
              color: 'var(--hevy-blue)',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <span>⏱️ {formatTimerMMSS(elapsedSeconds)}</span>
            <span>•</span>
            <span>{totalEffectiveVolume.toLocaleString('pt-BR')} kg</span>
          </div>
        </div>

        <button
          type="button"
          className="hevy-btn-primary"
          style={{ minHeight: 44, padding: '0 14px', fontSize: 13 }}
          onClick={onFinish}
        >
          Finalizar
        </button>
      </div>

      {/* Passive Rest Notification (when user picks Passive Mode in Settings) */}
      {passiveToast && (
        <div
          onClick={() => {
            if (passiveToast.targetExerciseId) {
              jumpToExercise(passiveToast.targetExerciseId);
            }
            onDismissPassiveToast();
          }}
          style={{
            margin: '8px 12px 0',
            padding: '10px 12px',
            borderRadius: 10,
            backgroundColor: passiveToast.isTransition
              ? 'var(--hevy-purple-soft)'
              : 'rgba(0, 140, 255, 0.14)',
            border: passiveToast.isTransition
              ? '1px solid rgba(167, 32, 244, 0.4)'
              : '1px solid rgba(0, 140, 255, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            color: 'var(--hevy-text)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <Clock
            size={16}
            color={
              passiveToast.isTransition
                ? 'var(--hevy-purple)'
                : 'var(--hevy-blue)'
            }
            style={{ flexShrink: 0 }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                color: 'var(--hevy-text-secondary)',
                fontSize: 11,
                fontWeight: 600,
              }}
            >
              {passiveToast.exerciseTitle}
              {passiveToast.nextHint ? ` • ${passiveToast.nextHint}` : ''}
            </div>
            <div>
              Descanso sugerido:{' '}
              <strong
                style={{
                  color: passiveToast.isTransition
                    ? 'var(--hevy-purple)'
                    : 'var(--hevy-blue)',
                }}
              >
                {passiveToast.restText}
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Session Action Feedback Toast */}
      {feedbackToast && (
        <div
          style={{
            margin: '8px 12px 0',
            padding: '10px 12px',
            borderRadius: 10,
            backgroundColor: 'rgba(42, 204, 88, 0.14)',
            border: '1px solid rgba(42, 204, 88, 0.4)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            color: 'var(--hevy-text)',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          <ShieldCheck
            size={16}
            color="var(--hevy-green)"
            style={{ flexShrink: 0 }}
          />
          <span style={{ flex: 1 }}>{feedbackToast}</span>
          <button
            type="button"
            onClick={onDismissFeedbackToast}
            aria-label="Fechar aviso"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--hevy-text-muted)',
              minWidth: 36,
              minHeight: 36,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Exercises Scroll Area */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: 12,
          paddingBottom: restTimer ? 156 : 32,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {activeWorkout.exercises.map(
          (exInstance: WorkoutExercise, exIdx: number) => {
            const meta = exerciseMap[exInstance.exerciseId];
            if (!meta) return null;

            const firstWeight = exInstance.sets[0]?.weightKg || 60;
            const exRest =
              exInstance.restTimerSeconds || DEFAULT_REST_SECONDS;
            const isAssisted = Boolean(exInstance.isAssisted);
            const inputMode = getExerciseInputMode(exInstance);
            const supersetInfo = getSupersetSequenceInfo(
              activeWorkout.exercises,
              exInstance.id
            );

            return (
              <div
                key={exInstance.id}
                ref={(el) => {
                  exerciseCardRefs.current[exInstance.id] = el;
                }}
                className="hevy-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  borderLeft: supersetInfo.isSuperset
                    ? '4px solid var(--hevy-purple)'
                    : undefined,
                }}
              >
                {/* Exercise Header */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <div
                    onClick={() => onInspectExercise(meta)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      cursor: 'pointer',
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    {meta.thumbnail_url && (
                      <img
                        src={meta.thumbnail_url}
                        alt={meta.title}
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 8,
                          objectFit: 'cover',
                          backgroundColor: '#FFF',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: 15,
                          color: 'var(--hevy-blue)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        {supersetInfo.isSuperset && (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              padding: '2px 6px',
                              borderRadius: 6,
                              backgroundColor: 'var(--hevy-purple-soft)',
                              color: 'var(--hevy-purple)',
                              flexShrink: 0,
                            }}
                          >
                            {supersetInfo.slotLabel}
                          </span>
                        )}
                        <span
                          style={{
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {meta.title}
                        </span>
                        <Info size={13} style={{ flexShrink: 0 }} />
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--hevy-text-muted)',
                        }}
                      >
                        {MUSCLE_LABELS[meta.muscle_group] || meta.muscle_group}
                        {isAssisted ? ' • Assistido / PC' : ''}
                      </div>
                    </div>
                  </div>

                  {/* Toolbar Actions (>= 44px touch targets) */}
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => {
                        const curIdx = REST_PRESETS.indexOf(exRest);
                        const nextRest =
                          REST_PRESETS[(curIdx + 1) % REST_PRESETS.length] ||
                          DEFAULT_REST_SECONDS;
                        setActiveWorkout((prev) => {
                          if (!prev) return null;
                          return {
                            ...prev,
                            exercises: prev.exercises.map((item) =>
                              item.id === exInstance.id
                                ? { ...item, restTimerSeconds: nextRest }
                                : item
                            ),
                          };
                        });
                      }}
                      title="Descanso do exercício (toque para alternar)"
                      style={{
                        background: 'var(--hevy-elevated)',
                        color: 'var(--hevy-text-secondary)',
                        border: 'none',
                        borderRadius: 9,
                        minHeight: 44,
                        padding: '0 8px',
                        fontSize: 11,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <Clock size={12} color="var(--hevy-blue)" />
                      {formatSuggestedRest(exRest)}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleBiset(exIdx)}
                      title="Alternar Biset (4A / 4B)"
                      aria-label="Alternar Biset"
                      style={{
                        background: supersetInfo.isSuperset
                          ? 'var(--hevy-purple-soft)'
                          : 'var(--hevy-elevated)',
                        color: supersetInfo.isSuperset
                          ? 'var(--hevy-purple)'
                          : 'var(--hevy-text-secondary)',
                        border: 'none',
                        borderRadius: 9,
                        minWidth: 44,
                        minHeight: 44,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Link2 size={15} />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenPlateCalc(exInstance.id, firstWeight)
                      }
                      title="Calculadora de Anilhas e Aquecimento"
                      aria-label="Calculadora de Anilhas"
                      style={{
                        background: 'var(--hevy-elevated)',
                        color: 'var(--hevy-blue)',
                        border: 'none',
                        borderRadius: 9,
                        minWidth: 44,
                        minHeight: 44,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Disc size={15} />
                    </button>

                    {/* Menu ⋮ */}
                    <div style={{ position: 'relative' }}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveExerciseMenuId((prev) =>
                            prev === exInstance.id ? null : exInstance.id
                          );
                        }}
                        title="Opções do exercício"
                        aria-label="Opções do exercício"
                        style={{
                          background:
                            activeExerciseMenuId === exInstance.id
                              ? 'var(--hevy-elevated)'
                              : 'transparent',
                          color: 'var(--hevy-text-secondary)',
                          border: 'none',
                          borderRadius: 9,
                          minWidth: 44,
                          minHeight: 44,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <MoreVertical size={17} />
                      </button>

                      {activeExerciseMenuId === exInstance.id && (
                        <>
                          <div
                            style={{
                              position: 'fixed',
                              inset: 0,
                              zIndex: 59,
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveExerciseMenuId(null);
                            }}
                          />
                          <div
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              position: 'absolute',
                              top: '100%',
                              right: 0,
                              marginTop: 4,
                              zIndex: 60,
                              backgroundColor: 'var(--hevy-surface-1)',
                              border: '1px solid var(--hevy-border)',
                              borderRadius: 12,
                              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.55)',
                              minWidth: 245,
                              padding: 6,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 4,
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveExerciseMenuId(null);
                                onOpenReplaceExercise(exInstance, meta);
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                padding: '10px 12px',
                                minHeight: 44,
                                background: 'none',
                                border: 'none',
                                borderRadius: 8,
                                color: 'var(--hevy-blue)',
                                fontSize: 13,
                                fontWeight: 700,
                                textAlign: 'left',
                                width: '100%',
                              }}
                            >
                              <ArrowLeftRight size={16} />
                              <div>
                                <div>Substituir Exercício</div>
                                <div
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 400,
                                    color: 'var(--hevy-text-muted)',
                                  }}
                                >
                                  Alternativas equivalentes nesta sessão
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setActiveExerciseMenuId(null);
                                setActiveWorkout((prev) => {
                                  if (!prev) return null;
                                  return {
                                    ...prev,
                                    exercises: prev.exercises.map((item) =>
                                      item.id === exInstance.id
                                        ? { ...item, isAssisted: !item.isAssisted }
                                        : item
                                    ),
                                  };
                                });
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                padding: '10px 12px',
                                minHeight: 44,
                                background: 'none',
                                border: 'none',
                                borderRadius: 8,
                                color: 'var(--hevy-text)',
                                fontSize: 13,
                                fontWeight: 600,
                                textAlign: 'left',
                                width: '100%',
                              }}
                            >
                              <Scale size={16} color="var(--hevy-orange)" />
                              <div>
                                <div>
                                  {isAssisted
                                    ? 'Desativar Modo Assistido'
                                    : 'Modo Assistido (Graviton / Barra Fixa)'}
                                </div>
                                <div
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 400,
                                    color: 'var(--hevy-text-muted)',
                                  }}
                                >
                                  Toggle - Assist. / + Extra sem sinal -
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setActiveExerciseMenuId(null);
                                onRemoveExercise(exInstance);
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                padding: '10px 12px',
                                minHeight: 44,
                                background: 'none',
                                border: 'none',
                                borderRadius: 8,
                                color: 'var(--hevy-red)',
                                fontSize: 13,
                                fontWeight: 600,
                                textAlign: 'left',
                                width: '100%',
                              }}
                            >
                              <Trash2 size={16} />
                              <div>
                                <div>Remover deste treino</div>
                                <div
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 400,
                                    color: 'var(--hevy-text-muted)',
                                  }}
                                >
                                  Sua rotina padrão permanece intacta
                                </div>
                              </div>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Assisted Quick Toggle Bar (- Assist. | + Extra) */}
                {isAssisted && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      padding: 8,
                      borderRadius: 10,
                      backgroundColor: 'rgba(245, 158, 11, 0.08)',
                      border: '1px solid rgba(245, 158, 11, 0.25)',
                    }}
                  >
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: 6,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setExerciseInputMode(exInstance, 'assist')}
                        style={{
                          minHeight: 44,
                          borderRadius: 8,
                          border:
                            inputMode === 'assist'
                              ? '1.5px solid var(--hevy-orange)'
                              : '1px solid var(--hevy-border)',
                          backgroundColor:
                            inputMode === 'assist'
                              ? 'var(--hevy-orange-soft)'
                              : 'var(--hevy-elevated)',
                          color:
                            inputMode === 'assist'
                              ? 'var(--hevy-orange)'
                              : 'var(--hevy-text-secondary)',
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        - Assist. (Graviton)
                      </button>
                      <button
                        type="button"
                        onClick={() => setExerciseInputMode(exInstance, 'extra')}
                        style={{
                          minHeight: 44,
                          borderRadius: 8,
                          border:
                            inputMode === 'extra'
                              ? '1.5px solid var(--hevy-blue)'
                              : '1px solid var(--hevy-border)',
                          backgroundColor:
                            inputMode === 'extra'
                              ? 'var(--hevy-blue-soft)'
                              : 'var(--hevy-elevated)',
                          color:
                            inputMode === 'extra'
                              ? 'var(--hevy-blue)'
                              : 'var(--hevy-text-secondary)',
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        + Extra (Peso)
                      </button>
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--hevy-text-secondary)',
                      }}
                    >
                      {bodyWeightKg > 0
                        ? `Peso corporal ref.: ${bodyWeightKg} kg • Volume efetivo = (PC + carga) × reps`
                        : 'Registre seu peso no Perfil para calcular o volume corporal real.'}
                    </div>
                  </div>
                )}

                {/* Exercise Notes */}
                <input
                  type="text"
                  placeholder="Adicionar nota ao exercício (ex: banco 30°, pegada pronada)..."
                  value={exInstance.notes}
                  onChange={(e) => {
                    const val = e.target.value;
                    setActiveWorkout((prev) => {
                      if (!prev) return null;
                      return {
                        ...prev,
                        exercises: prev.exercises.map((item) =>
                          item.id === exInstance.id
                            ? { ...item, notes: val }
                            : item
                        ),
                      };
                    });
                  }}
                  style={{
                    background: 'var(--hevy-elevated)',
                    border: 'none',
                    borderRadius: 8,
                    padding: '8px 10px',
                    fontSize: 13,
                    color: 'var(--hevy-text-secondary)',
                    outline: 'none',
                  }}
                />

                {/* Set Table Column Headers */}
                <div
                  className="hevy-set-row"
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: 'var(--hevy-text-muted)',
                    padding: '2px 2px',
                  }}
                >
                  <span style={{ textAlign: 'center' }}>SÉRIE</span>
                  <span>ANTERIOR</span>
                  <span style={{ textAlign: 'center' }}>KG</span>
                  <span style={{ textAlign: 'center' }}>REPS</span>
                  <span style={{ textAlign: 'center' }}>✓</span>
                </div>

                {/* Sets List */}
                {exInstance.sets.map((setItem: WorkoutSet, sIdx: number) => {
                  const typeCfg = SET_TYPE_CONFIG[setItem.type];
                  const effectiveNum = getEffectiveSetNumber(
                    exInstance.sets,
                    sIdx
                  );
                  const ghost = getPreviousWorkingSetReference(
                    workouts,
                    exInstance.exerciseId,
                    exInstance.sets,
                    sIdx,
                    isAssisted
                  );

                  const isFirstWorkingAfterWarmup =
                    setItem.type !== 'warmup' &&
                    exInstance.sets
                      .slice(0, sIdx)
                      .some((s) => s.type === 'warmup') &&
                    !exInstance.sets
                      .slice(0, sIdx)
                      .some((s) => s.type !== 'warmup');

                  const setIsNegative =
                    setItem.weightKg !== null && setItem.weightKg < 0;
                  const setIsPositive =
                    setItem.weightKg !== null && setItem.weightKg > 0;
                  const activeSignMode: 'assist' | 'extra' = setIsNegative
                    ? 'assist'
                    : setIsPositive
                    ? 'extra'
                    : inputMode;

                  const displayWeightValue =
                    setItem.weightKg === null || setItem.weightKg === undefined
                      ? ''
                      : isAssisted
                      ? Math.abs(setItem.weightKg)
                      : setItem.weightKg;

                  return (
                    <React.Fragment key={setItem.id}>
                      {isFirstWorkingAfterWarmup && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            margin: '4px 2px 2px',
                          }}
                        >
                          <div
                            style={{
                              flex: 1,
                              height: 1,
                              backgroundColor: 'var(--hevy-border)',
                            }}
                          />
                          <span
                            style={{
                              fontSize: 9,
                              fontWeight: 800,
                              letterSpacing: 0.6,
                              color: 'var(--hevy-blue)',
                              textTransform: 'uppercase',
                            }}
                          >
                            Séries Efetivas
                          </span>
                          <div
                            style={{
                              flex: 1,
                              height: 1,
                              backgroundColor: 'var(--hevy-border)',
                            }}
                          />
                        </div>
                      )}

                      <div
                        className={`hevy-set-row ${
                          setItem.completed ? 'completed' : ''
                        }`}
                        style={{
                          borderLeft:
                            setItem.type === 'warmup'
                              ? '2px solid var(--hevy-orange)'
                              : undefined,
                        }}
                      >
                        {/* Badge Button (>= 44x44) */}
                        <button
                          type="button"
                          onClick={() =>
                            handleCycleSetType(exInstance.id, setItem)
                          }
                          title={`${typeCfg.label} (Toque para alternar)`}
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 9,
                            border: 'none',
                            backgroundColor: typeCfg.bg,
                            color: typeCfg.color,
                            fontWeight: 800,
                            fontSize: 13,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {setItem.type === 'normal'
                            ? effectiveNum ?? sIdx + 1
                            : typeCfg.badge}
                        </button>

                        {/* Ghost Value 1-Tap Fill */}
                        {ghost ? (
                          <button
                            type="button"
                            onClick={() => {
                              updateSetField(exInstance.id, setItem.id, (s) => ({
                                ...s,
                                weightKg: ghost.weightKg,
                                reps: ghost.reps,
                                rir: ghost.rir ?? s.rir,
                                rpe:
                                  ghost.rir != null
                                    ? rirToRpe(ghost.rir)
                                    : s.rpe,
                              }));
                              triggerHaptic(12);
                            }}
                            title="1 toque para preencher Carga e Reps da última sessão"
                            style={{
                              minHeight: 44,
                              width: '100%',
                              background: 'transparent',
                              border: 'none',
                              padding: '0 2px',
                              display: 'flex',
                              alignItems: 'center',
                              textAlign: 'left',
                            }}
                          >
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                color: 'var(--hevy-text-secondary)',
                                backgroundColor: 'rgba(255,255,255,0.05)',
                                border: '1px dashed var(--hevy-border)',
                                borderRadius: 7,
                                padding: '5px 6px',
                                width: '100%',
                                textAlign: 'center',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {ghost.label}
                            </span>
                          </button>
                        ) : (
                          <div
                            style={{
                              fontSize: 12,
                              color: 'var(--hevy-text-muted)',
                              fontWeight: 600,
                              textAlign: 'center',
                            }}
                          >
                            {setItem.previous || '—'}
                          </div>
                        )}

                        {/* Kg Input (with sign prefix when assisted) */}
                        <div style={{ position: 'relative', width: '100%' }}>
                          {isAssisted && (
                            <span
                              style={{
                                position: 'absolute',
                                left: 5,
                                top: '50%',
                                transform: 'translateY(-50%)',
                                fontSize: 12,
                                fontWeight: 800,
                                color:
                                  setItem.weightKg === 0
                                    ? 'var(--hevy-text-muted)'
                                    : activeSignMode === 'assist'
                                    ? 'var(--hevy-orange)'
                                    : 'var(--hevy-blue)',
                                pointerEvents: 'none',
                              }}
                            >
                              {setItem.weightKg === 0
                                ? ''
                                : activeSignMode === 'assist'
                                ? '-'
                                : '+'}
                            </span>
                          )}
                          <input
                            type="number"
                            inputMode="decimal"
                            min={isAssisted ? 0 : undefined}
                            placeholder={
                              ghost?.weightKg != null
                                ? String(
                                    isAssisted
                                      ? Math.abs(ghost.weightKg)
                                      : ghost.weightKg
                                  )
                                : '0'
                            }
                            value={displayWeightValue}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') {
                                updateSetField(exInstance.id, setItem.id, (s) => ({
                                  ...s,
                                  weightKg: null,
                                }));
                                return;
                              }
                              const num = Number(raw);
                              if (!Number.isFinite(num)) return;
                              const signed = isAssisted
                                ? num === 0
                                  ? 0
                                  : activeSignMode === 'assist'
                                  ? -Math.abs(num)
                                  : Math.abs(num)
                                : num;
                              updateSetField(exInstance.id, setItem.id, (s) => ({
                                ...s,
                                weightKg: signed,
                              }));
                            }}
                            className="hevy-set-input"
                            style={{
                              paddingLeft: isAssisted ? 14 : 4,
                              paddingRight: 4,
                            }}
                          />
                        </div>

                        {/* Reps Input */}
                        <input
                          type="number"
                          inputMode="numeric"
                          placeholder={
                            ghost?.reps != null ? String(ghost.reps) : '0'
                          }
                          value={setItem.reps ?? ''}
                          onChange={(e) =>
                            updateSetField(exInstance.id, setItem.id, (s) => ({
                              ...s,
                              reps:
                                e.target.value === ''
                                  ? null
                                  : Number(e.target.value),
                            }))
                          }
                          className="hevy-set-input"
                        />

                        {/* Complete Check Button (>= 44x44) */}
                        <button
                          type="button"
                          onClick={() =>
                            onToggleSetComplete(exInstance, setItem, ghost)
                          }
                          aria-label={
                            setItem.completed
                              ? 'Desmarcar série'
                              : 'Concluir série'
                          }
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 9,
                            border: 'none',
                            backgroundColor: setItem.completed
                              ? 'var(--hevy-green)'
                              : 'var(--hevy-elevated)',
                            color: setItem.completed
                              ? '#FFF'
                              : 'var(--hevy-text-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Check size={19} />
                        </button>
                      </div>

                      {/* Optional Compact RIR/RPE & Assisted Per-Set Sign Row (Zero Horizontal Pressure on 360px!) */}
                      {(setItem.type !== 'warmup' || isAssisted) && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: isAssisted
                              ? 'space-between'
                              : 'flex-end',
                            padding: '0 4px',
                            marginTop: -6,
                            marginBottom: -2,
                          }}
                        >
                          {isAssisted && (
                            <button
                              type="button"
                              onClick={() => {
                                updateSetField(exInstance.id, setItem.id, (s) => {
                                  if (s.weightKg === null || s.weightKg === 0) {
                                    return {
                                      ...s,
                                      weightKg: inputMode === 'assist' ? -10 : 5,
                                    };
                                  }
                                  return {
                                    ...s,
                                    weightKg: -s.weightKg,
                                  };
                                });
                              }}
                              style={{
                                minHeight: 44,
                                background: 'transparent',
                                border: 'none',
                                padding: '0 2px',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  padding: '3px 9px',
                                  borderRadius: 999,
                                  backgroundColor: setIsNegative
                                    ? 'var(--hevy-orange-soft)'
                                    : setIsPositive
                                    ? 'var(--hevy-blue-soft)'
                                    : 'var(--hevy-elevated)',
                                  color: setIsNegative
                                    ? 'var(--hevy-orange)'
                                    : setIsPositive
                                    ? 'var(--hevy-blue)'
                                    : 'var(--hevy-text-secondary)',
                                }}
                              >
                                {setIsNegative
                                  ? `${setItem.weightKg}kg Assist.`
                                  : setIsPositive
                                  ? `+${setItem.weightKg}kg Extra`
                                  : 'PC (0kg) • Alternar sinal'}
                              </span>
                            </button>
                          )}

                          {setItem.type !== 'warmup' && (
                            <button
                              type="button"
                              onClick={() =>
                                setRirTarget({
                                  exerciseInstanceId: exInstance.id,
                                  setId: setItem.id,
                                  currentRir: setItem.rir ?? null,
                                })
                              }
                              style={{
                                minHeight: 44,
                                background: 'transparent',
                                border: 'none',
                                padding: '0 2px',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  padding: '3px 10px',
                                  borderRadius: 999,
                                  border:
                                    setItem.rir !== null &&
                                    setItem.rir !== undefined
                                      ? '1px solid rgba(0, 140, 255, 0.4)'
                                      : '1px solid var(--hevy-border)',
                                  backgroundColor:
                                    setItem.rir !== null &&
                                    setItem.rir !== undefined
                                      ? 'var(--hevy-blue-soft)'
                                      : 'var(--hevy-elevated)',
                                  color:
                                    setItem.rir !== null &&
                                    setItem.rir !== undefined
                                      ? 'var(--hevy-blue)'
                                      : 'var(--hevy-text-muted)',
                                }}
                              >
                                {setItem.rir !== null &&
                                setItem.rir !== undefined
                                  ? `${formatRirChip(setItem.rir)} • RPE ${
                                      setItem.rpe ?? rirToRpe(setItem.rir)
                                    }`
                                  : '+ RIR / RPE'}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}

                <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
                  <button
                    type="button"
                    className="hevy-btn-secondary"
                    style={{ flex: 1, minHeight: 44, fontSize: 12 }}
                    onClick={() => handleAddSet(exInstance.id)}
                  >
                    <Plus size={14} /> Adicionar Série
                  </button>
                  {exInstance.sets.length > 1 && (
                    <button
                      type="button"
                      className="hevy-btn-secondary"
                      style={{
                        minHeight: 44,
                        padding: '0 14px',
                        fontSize: 12,
                        color: 'var(--hevy-red)',
                      }}
                      onClick={() =>
                        handleRemoveSet(
                          exInstance.id,
                          exInstance.sets[exInstance.sets.length - 1].id
                        )
                      }
                    >
                      Remover
                    </button>
                  )}
                </div>
              </div>
            );
          }
        )}

        <button
          type="button"
          className="hevy-btn-primary"
          style={{ width: '100%', minHeight: 48 }}
          onClick={onOpenPicker}
        >
          <Plus size={18} /> Adicionar Exercício
        </button>

        <button
          type="button"
          className="hevy-btn-secondary"
          style={{
            width: '100%',
            minHeight: 46,
            color: 'var(--hevy-red)',
            marginBottom: 16,
          }}
          onClick={onDiscard}
        >
          Descartar Treino
        </button>
      </div>

      {/* Discreet Floating Rest Timer Pill in Lower Third */}
      {restTimer && (
        <RestTimerPill
          timer={restTimer}
          remainingSeconds={restRemainingSeconds}
          isSheetExpanded={true}
          onAdjust={onAdjustRest}
          onSelectPreset={onSelectRestPreset}
          onSkip={onSkipRest}
          onJumpToExercise={jumpToExercise}
        />
      )}

      {/* RIR / RPE Compact Popover Sheet */}
      {rirTarget && (
        <div
          className="hevy-modal-backdrop"
          onClick={() => setRirTarget(null)}
          style={{ zIndex: 70 }}
        >
          <div
            className="hevy-modal-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{ padding: 18, gap: 10 }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--hevy-blue)',
                    textTransform: 'uppercase',
                  }}
                >
                  Esforço Percebido (Opcional)
                </div>
                <h3 style={{ fontSize: 17, fontWeight: 700 }}>
                  Repetições na Reserva (RIR / RPE)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRirTarget(null)}
                aria-label="Fechar seletor RIR"
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  border: 'none',
                  backgroundColor: 'var(--hevy-elevated)',
                  color: 'var(--hevy-text)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {RIR_OPTIONS.map((opt) => {
                const selected = rirTarget.currentRir === opt.rir;
                return (
                  <button
                    key={opt.rir}
                    type="button"
                    onClick={() => {
                      updateSetField(
                        rirTarget.exerciseInstanceId,
                        rirTarget.setId,
                        (s) => ({
                          ...s,
                          rir: opt.rir,
                          rpe: rirToRpe(opt.rir),
                        })
                      );
                      triggerHaptic(10);
                      setRirTarget(null);
                    }}
                    style={{
                      minHeight: 50,
                      padding: '8px 14px',
                      borderRadius: 12,
                      border: selected
                        ? `1.5px solid ${opt.color}`
                        : '1px solid var(--hevy-border)',
                      backgroundColor: selected
                        ? 'var(--hevy-blue-soft)'
                        : 'var(--hevy-card)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      textAlign: 'left',
                    }}
                  >
                    <span
                      style={{
                        fontSize: 15,
                        fontWeight: 800,
                        color: opt.color,
                      }}
                    >
                      {opt.title}
                    </span>
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: 'var(--hevy-text-secondary)',
                      }}
                    >
                      {opt.subtitle}
                    </span>
                  </button>
                );
              })}

              {rirTarget.currentRir !== null && (
                <button
                  type="button"
                  className="hevy-btn-secondary"
                  style={{ minHeight: 44 }}
                  onClick={() => {
                    updateSetField(
                      rirTarget.exerciseInstanceId,
                      rirTarget.setId,
                      (s) => ({
                        ...s,
                        rir: null,
                        rpe: null,
                      })
                    );
                    setRirTarget(null);
                  }}
                >
                  Limpar RIR / RPE
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
