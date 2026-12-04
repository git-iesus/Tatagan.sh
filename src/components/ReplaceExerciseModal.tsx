import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Info, Search, ShieldCheck, X } from 'lucide-react';
import { Exercise } from '../types';
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '../utils/fitness';

interface ReplaceExerciseModalProps {
  currentExercise: Exercise;
  allExercises: Exercise[];
  onReplace: (replacement: Exercise) => void;
  onInspectExercise?: (exercise: Exercise) => void;
  onClose: () => void;
}

export const ReplaceExerciseModal: React.FC<ReplaceExerciseModalProps> = ({
  currentExercise,
  allExercises,
  onReplace,
  onInspectExercise,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'same_muscle' | 'all'>('same_muscle');

  const alternatives = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allExercises
      .filter((ex) => {
        if (ex.id === currentExercise.id) return false;
        if (scope === 'same_muscle' && ex.muscle_group !== currentExercise.muscle_group) {
          return false;
        }
        if (!q) return true;
        return (
          ex.title.toLowerCase().includes(q) ||
          ex.title_en.toLowerCase().includes(q) ||
          (MUSCLE_LABELS[ex.muscle_group] || '').toLowerCase().includes(q) ||
          (EQUIPMENT_LABELS[ex.equipment] || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aSameMuscle = a.muscle_group === currentExercise.muscle_group ? 1 : 0;
        const bSameMuscle = b.muscle_group === currentExercise.muscle_group ? 1 : 0;
        if (aSameMuscle !== bSameMuscle) return bSameMuscle - aSameMuscle;

        const aSameEq = a.equipment === currentExercise.equipment ? 1 : 0;
        const bSameEq = b.equipment === currentExercise.equipment ? 1 : 0;
        if (aSameEq !== bSameEq) return bSameEq - aSameEq;

        return (b.priority || 0) - (a.priority || 0);
      });
  }, [allExercises, currentExercise, query, scope]);

  const muscleName =
    MUSCLE_LABELS[currentExercise.muscle_group] || currentExercise.muscle_group;

  return (
    <div
      className="hevy-modal-backdrop"
      onClick={onClose}
      style={{ zIndex: 75 }}
    >
      <div
        className="hevy-modal-sheet"
        onClick={(e) => e.stopPropagation()}
        style={{ height: '88%', display: 'flex', flexDirection: 'column' }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 16px',
            borderBottom: '1px solid var(--hevy-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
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
              Substituir em 1 Toque
            </div>
            <h3
              style={{
                fontSize: 16,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {currentExercise.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar substituição"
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
              flexShrink: 0,
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Reassurance Strip + Search + Scope */}
        <div
          style={{
            padding: '10px 14px',
            borderBottom: '1px solid var(--hevy-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 10px',
              borderRadius: 9,
              backgroundColor: 'var(--hevy-green-soft)',
              color: 'var(--hevy-green)',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <ShieldCheck size={15} style={{ flexShrink: 0 }} />
            <span>Altera apenas esta sessão • sua rotina padrão não muda.</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              backgroundColor: 'var(--hevy-elevated)',
              borderRadius: 10,
              padding: '0 12px',
              height: 44,
            }}
          >
            <Search size={17} color="var(--hevy-text-muted)" />
            <input
              type="text"
              placeholder="Buscar substituto no catálogo..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{
                background: 'none',
                border: 'none',
                outline: 'none',
                width: '100%',
                color: 'var(--hevy-text)',
                fontSize: 16,
              }}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 8,
            }}
          >
            <button
              type="button"
              onClick={() => setScope('same_muscle')}
              style={{
                minHeight: 44,
                borderRadius: 10,
                border:
                  scope === 'same_muscle'
                    ? '1.5px solid var(--hevy-blue)'
                    : '1px solid var(--hevy-border)',
                backgroundColor:
                  scope === 'same_muscle'
                    ? 'var(--hevy-blue-soft)'
                    : 'var(--hevy-elevated)',
                color:
                  scope === 'same_muscle'
                    ? 'var(--hevy-blue)'
                    : 'var(--hevy-text-secondary)',
                fontSize: 12,
                fontWeight: 700,
                padding: '0 8px',
              }}
            >
              Mesmo Músculo ({muscleName})
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              style={{
                minHeight: 44,
                borderRadius: 10,
                border:
                  scope === 'all'
                    ? '1.5px solid var(--hevy-blue)'
                    : '1px solid var(--hevy-border)',
                backgroundColor:
                  scope === 'all'
                    ? 'var(--hevy-blue-soft)'
                    : 'var(--hevy-elevated)',
                color:
                  scope === 'all'
                    ? 'var(--hevy-blue)'
                    : 'var(--hevy-text-secondary)',
                fontSize: 12,
                fontWeight: 700,
                padding: '0 8px',
              }}
            >
              Todo o Catálogo ({allExercises.length})
            </button>
          </div>
        </div>

        {/* Alternatives List */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '10px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {alternatives.length === 0 ? (
            <div
              className="hevy-card"
              style={{
                textAlign: 'center',
                color: 'var(--hevy-text-secondary)',
                fontSize: 13,
                padding: 20,
              }}
            >
              Nenhum substituto encontrado para essa busca. Experimente mudar para{' '}
              <strong>Todo o Catálogo</strong>.
            </div>
          ) : (
            alternatives.slice(0, 100).map((ex) => (
              <div
                key={ex.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 12,
                  backgroundColor: 'var(--hevy-card)',
                  border: '1px solid var(--hevy-border)',
                  minHeight: 58,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    onReplace(ex);
                    onClose();
                  }}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    background: 'none',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    textAlign: 'left',
                    minHeight: 44,
                    padding: 0,
                  }}
                >
                  {ex.thumbnail_url ? (
                    <img
                      src={ex.thumbnail_url}
                      alt={ex.title}
                      loading="lazy"
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 9,
                        objectFit: 'cover',
                        backgroundColor: '#FFF',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 9,
                        backgroundColor: 'var(--hevy-elevated)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        color: 'var(--hevy-blue)',
                        flexShrink: 0,
                      }}
                    >
                      {ex.title.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 14,
                        color: 'var(--hevy-text)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {ex.title}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: 'var(--hevy-text-secondary)',
                      }}
                    >
                      {MUSCLE_LABELS[ex.muscle_group] || ex.muscle_group} •{' '}
                      {EQUIPMENT_LABELS[ex.equipment] || ex.equipment}
                    </div>
                  </div>
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {onInspectExercise && (
                    <button
                      type="button"
                      onClick={() => onInspectExercise(ex)}
                      title="Ver detalhes"
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 9,
                        border: 'none',
                        backgroundColor: 'var(--hevy-elevated)',
                        color: 'var(--hevy-text-secondary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Info size={16} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onReplace(ex);
                      onClose();
                    }}
                    title="Substituir exercício"
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 9,
                      border: 'none',
                      backgroundColor: 'var(--hevy-blue)',
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ArrowLeftRight size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
