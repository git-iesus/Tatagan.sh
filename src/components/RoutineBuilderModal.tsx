import React from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  GripVertical,
  Link2,
  Plus,
  Scale,
  Trash2,
} from 'lucide-react';
import type {
  Exercise,
  Routine,
  SetType,
  WorkoutExercise,
  WorkoutSet,
} from '../types';
import { DEFAULT_REST_SECONDS } from '../data/initialData';
import {
  MUSCLE_LABELS,
  getEffectiveSetNumber,
  getSupersetSequenceInfo,
} from '../utils/fitness';

import type { useDragReorder } from '../hooks/useDragReorder';

interface RoutineBuilderModalProps {
  routine: Routine;
  isEditingExisting: boolean;
  exerciseMap: Record<string, Exercise>;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  draggingId: string | null;
  registerItem: (id: string) => (el: HTMLElement | null) => void;
  getHandleProps: ReturnType<typeof useDragReorder>['getHandleProps'];
  onMoveExercise: (fromIndex: number, toIndex: number) => void;
  onChangeRoutine: (next: Routine) => void;
  onOpenExercisePicker: () => void;
  onSave: () => void;
  onCancel: () => void;
}

const SET_TYPE_CONFIG: Record<
  SetType,
  { badge: string; label: string; color: string; bg: string }
> = {
  normal: {
    badge: '1',
    label: 'Normal',
    color: 'var(--hevy-text)',
    bg: 'var(--hevy-elevated)',
  },
  warmup: {
    badge: 'W',
    label: 'Aquecimento',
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
    label: 'Falha',
    color: 'var(--hevy-red)',
    bg: 'var(--hevy-red-soft)',
  },
};

const SET_TYPE_ORDER: SetType[] = ['normal', 'warmup', 'dropset', 'failure'];

export const RoutineBuilderModal: React.FC<RoutineBuilderModalProps> = ({
  routine,
  isEditingExisting,
  exerciseMap,
  scrollContainerRef,
  draggingId,
  registerItem,
  getHandleProps,
  onMoveExercise,
  onChangeRoutine,
  onOpenExercisePicker,
  onSave,
  onCancel,
}) => {
  const handleToggleBiset = (exIdx: number) => {
    const target = routine.exercises[exIdx];
    if (!target) return;

    if (target.supersetGroup !== null && target.supersetGroup !== undefined) {
      const oldGroup = target.supersetGroup;
      const remaining = routine.exercises.filter(
        (e) => e.id !== target.id && e.supersetGroup === oldGroup
      );
      const clearOrphan = remaining.length === 1;
      onChangeRoutine({
        ...routine,
        exercises: routine.exercises.map((e) => {
          if (e.id === target.id) return { ...e, supersetGroup: null };
          if (clearOrphan && e.supersetGroup === oldGroup) {
            return { ...e, supersetGroup: null };
          }
          return e;
        }),
      });
      return;
    }

    const partner =
      routine.exercises[exIdx + 1] ?? routine.exercises[exIdx - 1];
    if (!partner) return;

    const existingGroups = routine.exercises
      .map((e) => e.supersetGroup || 0)
      .filter((g) => g > 0);
    const nextGroupId =
      partner.supersetGroup ??
      (existingGroups.length > 0 ? Math.max(...existingGroups) + 1 : 1);

    onChangeRoutine({
      ...routine,
      exercises: routine.exercises.map((e) =>
        e.id === target.id || e.id === partner.id
          ? { ...e, supersetGroup: nextGroupId }
          : e
      ),
    });
  };

  return (
    <div className="hevy-modal-backdrop" onClick={onCancel}>
      <div
        className="hevy-modal-sheet"
        onClick={(e) => e.stopPropagation()}
        style={{ padding: 16, gap: 12, height: '90%' }}
      >
        {/* Modal Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <h3 style={{ fontSize: 17, fontWeight: 700 }}>
              {isEditingExisting ? 'Editar Rotina' : 'Criar Nova Rotina'}
            </h3>
            <span style={{ fontSize: 11, color: 'var(--hevy-text-secondary)' }}>
              Descanso padrão: 01:00 (60s) • Biset, assistidos e séries
            </span>
          </div>
          <button
            type="button"
            className="hevy-btn-secondary"
            style={{ minHeight: 44, padding: '0 12px', fontSize: 12 }}
            onClick={onCancel}
          >
            Cancelar
          </button>
        </div>

        {/* Routine Title Input */}
        <div>
          <label
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: 'var(--hevy-text-secondary)',
            }}
          >
            NOME DA ROTINA
          </label>
          <input
            type="text"
            value={routine.title}
            onChange={(e) =>
              onChangeRoutine({ ...routine, title: e.target.value })
            }
            placeholder="Título da Rotina"
            className="hevy-set-input"
            style={{
              textAlign: 'left',
              padding: '0 12px',
              height: 44,
              marginTop: 4,
            }}
          />
        </div>

        {/* Editable Exercises List inside Routine with Drag & Drop */}
        <div
          ref={scrollContainerRef}
          style={{
            flex: 1,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            paddingRight: 2,
          }}
        >
          {routine.exercises.length > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 10px',
                borderRadius: 8,
                backgroundColor: 'rgba(0, 114, 245, 0.08)',
                color: 'var(--hevy-blue)',
                fontSize: 11,
                fontWeight: 600,
              }}
            >
              <GripVertical size={14} />
              <span>
                Segure e arraste pelo ícone ⠿ para reorganizar os exercícios
              </span>
            </div>
          )}

          {routine.exercises.map((re: WorkoutExercise, exIdx: number) => {
            const meta = exerciseMap[re.exerciseId];
            const currentRest = re.restTimerSeconds || DEFAULT_REST_SECONDS;
            const isDragging = draggingId === re.id;
            const supersetInfo = getSupersetSequenceInfo(
              routine.exercises,
              re.id
            );
            const handleProps = getHandleProps(re.id);

            return (
              <div
                key={re.id}
                ref={registerItem(re.id)}
                className="hevy-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  position: 'relative',
                  borderLeft: supersetInfo.isSuperset
                    ? '4px solid var(--hevy-purple)'
                    : undefined,
                  transition:
                    'transform 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease, border-color 0.15s ease',
                  opacity: isDragging ? 0.6 : 1,
                  transform: isDragging ? 'scale(1.02)' : 'none',
                  boxShadow: isDragging
                    ? '0 10px 25px rgba(0, 114, 245, 0.3)'
                    : undefined,
                  borderColor: isDragging ? 'var(--hevy-blue)' : undefined,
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
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    <button
                      type="button"
                      {...handleProps}
                      title="Segure e arraste para reordenar"
                      aria-label="Segure e arraste para reordenar"
                      style={{
                        ...(handleProps.style || {}),
                        background: 'none',
                        border: 'none',
                        minWidth: 32,
                        minHeight: 44,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: isDragging
                          ? 'var(--hevy-blue)'
                          : 'var(--hevy-text-muted)',
                      }}
                    >
                      <GripVertical size={18} />
                    </button>

                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                      }}
                    >
                      <button
                        type="button"
                        disabled={exIdx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveExercise(exIdx, exIdx - 1);
                        }}
                        title="Subir posição"
                        aria-label="Subir posição"
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          width: 22,
                          height: 20,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color:
                            exIdx === 0
                              ? 'var(--hevy-border)'
                              : 'var(--hevy-text-muted)',
                        }}
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={exIdx === routine.exercises.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveExercise(exIdx, exIdx + 1);
                        }}
                        title="Descer posição"
                        aria-label="Descer posição"
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          width: 22,
                          height: 20,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color:
                            exIdx === routine.exercises.length - 1
                              ? 'var(--hevy-border)'
                              : 'var(--hevy-text-muted)',
                        }}
                      >
                        <ChevronDown size={14} />
                      </button>
                    </div>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: 14,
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
                              padding: '2px 5px',
                              borderRadius: 5,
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
                          {exIdx + 1}. {meta?.title || re.exerciseId}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--hevy-text-muted)',
                        }}
                      >
                        {meta
                          ? MUSCLE_LABELS[meta.muscle_group] || meta.muscle_group
                          : 'Exercício'}
                        {re.isAssisted ? ' • Assistido' : ''}
                      </div>
                    </div>
                  </div>

                  {/* Rest + Biset + Assisted + Delete */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 3,
                        backgroundColor: 'var(--hevy-elevated)',
                        padding: '0 6px',
                        height: 44,
                        borderRadius: 8,
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                      title="Tempo de descanso (segundos)"
                    >
                      <Clock size={12} color="var(--hevy-blue)" />
                      <input
                        type="number"
                        value={currentRest}
                        onChange={(e) => {
                          const val = Math.max(
                            0,
                            Number(e.target.value) || DEFAULT_REST_SECONDS
                          );
                          onChangeRoutine({
                            ...routine,
                            exercises: routine.exercises.map((item) =>
                              item.id === re.id
                                ? { ...item, restTimerSeconds: val }
                                : item
                            ),
                          });
                        }}
                        style={{
                          width: 36,
                          background: 'none',
                          border: 'none',
                          outline: 'none',
                          textAlign: 'center',
                          fontWeight: 700,
                          fontSize: 13,
                          color: 'var(--hevy-text)',
                        }}
                      />
                      <span>s</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleBiset(exIdx)}
                      title="Alternar Biset"
                      style={{
                        background: supersetInfo.isSuperset
                          ? 'var(--hevy-purple-soft)'
                          : 'var(--hevy-elevated)',
                        color: supersetInfo.isSuperset
                          ? 'var(--hevy-purple)'
                          : 'var(--hevy-text-secondary)',
                        border: 'none',
                        borderRadius: 8,
                        minWidth: 38,
                        height: 44,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Link2 size={14} />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onChangeRoutine({
                          ...routine,
                          exercises: routine.exercises.map((item) =>
                            item.id === re.id
                              ? { ...item, isAssisted: !item.isAssisted }
                              : item
                          ),
                        })
                      }
                      title="Alternar exercício assistido (carga negativa/extra)"
                      style={{
                        background: re.isAssisted
                          ? 'var(--hevy-orange-soft)'
                          : 'var(--hevy-elevated)',
                        color: re.isAssisted
                          ? 'var(--hevy-orange)'
                          : 'var(--hevy-text-secondary)',
                        border: 'none',
                        borderRadius: 8,
                        minWidth: 38,
                        height: 44,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Scale size={14} />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onChangeRoutine({
                          ...routine,
                          exercises: routine.exercises.filter(
                            (item) => item.id !== re.id
                          ),
                        })
                      }
                      title="Remover exercício da rotina"
                      style={{
                        background: 'var(--hevy-red-soft)',
                        color: 'var(--hevy-red)',
                        border: 'none',
                        borderRadius: 8,
                        minWidth: 38,
                        height: 44,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Exercise Notes */}
                <input
                  type="text"
                  value={re.notes || ''}
                  onChange={(e) =>
                    onChangeRoutine({
                      ...routine,
                      exercises: routine.exercises.map((item) =>
                        item.id === re.id
                          ? { ...item, notes: e.target.value }
                          : item
                      ),
                    })
                  }
                  placeholder="Notas do exercício na rotina..."
                  style={{
                    background: 'var(--hevy-elevated)',
                    border: 'none',
                    borderRadius: 7,
                    padding: '7px 10px',
                    fontSize: 12,
                    color: 'var(--hevy-text-secondary)',
                    outline: 'none',
                  }}
                />

                {/* Sets Editor Header */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: re.isAssisted
                      ? '44px 1fr 1fr 56px 44px'
                      : '44px 1fr 1fr 44px',
                    gap: 6,
                    fontSize: 10,
                    fontWeight: 700,
                    color: 'var(--hevy-text-muted)',
                    padding: '2px 4px',
                  }}
                >
                  <span style={{ textAlign: 'center' }}>SÉRIE</span>
                  <span style={{ textAlign: 'center' }}>CARGA (KG)</span>
                  <span style={{ textAlign: 'center' }}>REPS</span>
                  {re.isAssisted && (
                    <span style={{ textAlign: 'center' }}>MODO</span>
                  )}
                  <span style={{ textAlign: 'center' }}>DEL</span>
                </div>

                {/* Sets Rows */}
                {re.sets.map((sItem: WorkoutSet, sIdx: number) => {
                  const tCfg = SET_TYPE_CONFIG[sItem.type];
                  const effNum = getEffectiveSetNumber(re.sets, sIdx);
                  const isNegative = (sItem.weightKg ?? 0) < 0;
                  const isPositive = (sItem.weightKg ?? 0) > 0;

                  return (
                    <div
                      key={sItem.id}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: re.isAssisted
                          ? '44px 1fr 1fr 56px 44px'
                          : '44px 1fr 1fr 44px',
                        gap: 6,
                        alignItems: 'center',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const nextType =
                            SET_TYPE_ORDER[
                              (SET_TYPE_ORDER.indexOf(sItem.type) + 1) %
                                SET_TYPE_ORDER.length
                            ];
                          onChangeRoutine({
                            ...routine,
                            exercises: routine.exercises.map((item) =>
                              item.id === re.id
                                ? {
                                    ...item,
                                    sets: item.sets.map((st) =>
                                      st.id === sItem.id
                                        ? { ...st, type: nextType }
                                        : st
                                    ),
                                  }
                                : item
                            ),
                          });
                        }}
                        style={{
                          height: 44,
                          borderRadius: 8,
                          border: 'none',
                          backgroundColor: tCfg.bg,
                          color: tCfg.color,
                          fontWeight: 700,
                          fontSize: 12,
                        }}
                      >
                        {sItem.type === 'normal'
                          ? effNum ?? sIdx + 1
                          : tCfg.badge}
                      </button>

                      <input
                        type="number"
                        inputMode="decimal"
                        value={
                          sItem.weightKg === null || sItem.weightKg === undefined
                            ? ''
                            : re.isAssisted
                            ? Math.abs(sItem.weightKg)
                            : sItem.weightKg
                        }
                        onChange={(e) => {
                          const raw = e.target.value;
                          const val =
                            raw === ''
                              ? null
                              : re.isAssisted
                              ? isNegative
                                ? -Math.abs(Number(raw))
                                : Math.abs(Number(raw))
                              : Number(raw);
                          onChangeRoutine({
                            ...routine,
                            exercises: routine.exercises.map((item) =>
                              item.id === re.id
                                ? {
                                    ...item,
                                    sets: item.sets.map((st) =>
                                      st.id === sItem.id
                                        ? { ...st, weightKg: val }
                                        : st
                                    ),
                                  }
                                : item
                            ),
                          });
                        }}
                        className="hevy-set-input"
                        style={{ height: 44 }}
                      />

                      <input
                        type="number"
                        inputMode="numeric"
                        value={sItem.reps ?? ''}
                        onChange={(e) => {
                          const val =
                            e.target.value === ''
                              ? null
                              : Number(e.target.value);
                          onChangeRoutine({
                            ...routine,
                            exercises: routine.exercises.map((item) =>
                              item.id === re.id
                                ? {
                                    ...item,
                                    sets: item.sets.map((st) =>
                                      st.id === sItem.id
                                        ? { ...st, reps: val }
                                        : st
                                    ),
                                  }
                                : item
                            ),
                          });
                        }}
                        className="hevy-set-input"
                        style={{ height: 44 }}
                      />

                      {re.isAssisted && (
                        <button
                          type="button"
                          onClick={() => {
                            onChangeRoutine({
                              ...routine,
                              exercises: routine.exercises.map((item) =>
                                item.id === re.id
                                  ? {
                                      ...item,
                                      sets: item.sets.map((st) =>
                                        st.id === sItem.id
                                          ? {
                                              ...st,
                                              weightKg:
                                                st.weightKg === null ||
                                                st.weightKg === 0
                                                  ? -15
                                                  : -st.weightKg,
                                            }
                                          : st
                                      ),
                                    }
                                  : item
                              ),
                            });
                          }}
                          style={{
                            height: 44,
                            borderRadius: 8,
                            border: 'none',
                            backgroundColor: isNegative
                              ? 'var(--hevy-orange-soft)'
                              : isPositive
                              ? 'var(--hevy-blue-soft)'
                              : 'var(--hevy-elevated)',
                            color: isNegative
                              ? 'var(--hevy-orange)'
                              : isPositive
                              ? 'var(--hevy-blue)'
                              : 'var(--hevy-text-secondary)',
                            fontSize: 11,
                            fontWeight: 800,
                          }}
                        >
                          {isNegative ? '-Ass.' : isPositive ? '+Ext.' : 'PC'}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={re.sets.length <= 1}
                        onClick={() =>
                          onChangeRoutine({
                            ...routine,
                            exercises: routine.exercises.map((item) =>
                              item.id === re.id
                                ? {
                                    ...item,
                                    sets: item.sets.filter(
                                      (st) => st.id !== sItem.id
                                    ),
                                  }
                                : item
                            ),
                          })
                        }
                        style={{
                          height: 44,
                          borderRadius: 8,
                          border: 'none',
                          backgroundColor: 'var(--hevy-elevated)',
                          color:
                            re.sets.length <= 1
                              ? 'var(--hevy-border)'
                              : 'var(--hevy-red)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}

                <button
                  type="button"
                  className="hevy-btn-secondary"
                  style={{ minHeight: 44, fontSize: 12, marginTop: 2 }}
                  onClick={() => {
                    const lastSet = re.sets[re.sets.length - 1];
                    const newSet: WorkoutSet = {
                      id: `rs-${Date.now()}-${re.sets.length + 1}`,
                      type: 'normal',
                      weightKg:
                        lastSet && lastSet.weightKg !== null
                          ? lastSet.weightKg
                          : 0,
                      reps:
                        lastSet && lastSet.reps !== null ? lastSet.reps : 10,
                      rpe: lastSet?.rpe ?? null,
                      rir: lastSet?.rir ?? null,
                      completed: false,
                    };
                    onChangeRoutine({
                      ...routine,
                      exercises: routine.exercises.map((item) =>
                        item.id === re.id
                          ? { ...item, sets: [...item.sets, newSet] }
                          : item
                      ),
                    });
                  }}
                >
                  <Plus size={14} /> Adicionar Série
                </button>
              </div>
            );
          })}

          <button
            type="button"
            className="hevy-btn-secondary"
            style={{ minHeight: 46 }}
            onClick={onOpenExercisePicker}
          >
            <Plus size={16} /> Adicionar Exercício à Rotina
          </button>
        </div>

        <button
          type="button"
          className="hevy-btn-primary"
          style={{ width: '100%', minHeight: 48, fontSize: 15 }}
          onClick={onSave}
        >
          <Check size={17} />
          {isEditingExisting ? 'Salvar Alterações' : 'Salvar Rotina'}
        </button>
      </div>
    </div>
  );
};
