import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Scale,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  BodyMeasurement,
  CompletedWorkout,
  Exercise,
  RestTimerMode,
  Routine,
  UserProfile,
} from '../types';
import {
  calculateVTaperIndex,
  calculateWaistToHeightRatio,
  calculateWeeklyWeightMovingAverage,
  getCurrentBodyWeightKg,
  getPrimaryWaistCm,
} from '../utils/fitness';
import {
  buildMeasurementsCsv,
  buildWorkoutsCsv,
  downloadTextFile,
  openPrintableReport,
} from '../utils/exportData';
import {
  HevySoundName,
  TIMER_SOUND_OPTIONS,
  playHevySound,
} from '../utils/sound';

interface BodyRecompPanelProps {
  userProfile: UserProfile;
  onUpdateUserProfile: (next: UserProfile) => void;
  measurements: BodyMeasurement[];
  onAddMeasurement: (entry: BodyMeasurement) => void;
  onDeleteMeasurement: (id: string) => void;
  workouts: CompletedWorkout[];
  routines: Routine[];
  exerciseMap: Record<string, Exercise>;
  restTimerMode: RestTimerMode;
  onChangeRestTimerMode: (mode: RestTimerMode) => void;
  timerSound: HevySoundName;
  onChangeTimerSound: (sound: HevySoundName) => void;
}

function parseOptionalPositive(raw: string): number | undefined {
  if (!raw.trim()) return undefined;
  const n = parseFloat(raw.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export const BodyRecompPanel: React.FC<BodyRecompPanelProps> = ({
  userProfile,
  onUpdateUserProfile,
  measurements,
  onAddMeasurement,
  onDeleteMeasurement,
  workouts,
  routines,
  exerciseMap,
  restTimerMode,
  onChangeRestTimerMode,
  timerSound,
  onChangeTimerSound,
}) => {
  const [quickHeight, setQuickHeight] = useState(
    userProfile.heightCm ? String(userProfile.heightCm) : ''
  );

  const [newWeightKg, setNewWeightKg] = useState('');
  const [newBodyFat, setNewBodyFat] = useState('');
  const [newWaistUmbilical, setNewWaistUmbilical] = useState('');
  const [newWaistMin, setNewWaistMin] = useState('');
  const [newChestCm, setNewChestCm] = useState('');
  const [newShouldersCm, setNewShouldersCm] = useState('');
  const [newArmsCm, setNewArmsCm] = useState('');
  const [newThighsCm, setNewThighsCm] = useState('');
  const [showExtraFields, setShowExtraFields] = useState(false);

  const bodyWeightKg = useMemo(
    () => getCurrentBodyWeightKg(measurements),
    [measurements]
  );

  const movingAvg = useMemo(
    () => calculateWeeklyWeightMovingAverage(measurements),
    [measurements]
  );

  const latestMeas = measurements[0] || null;
  const latestWaist = getPrimaryWaistCm(latestMeas);
  const whtr = useMemo(
    () => calculateWaistToHeightRatio(latestWaist, userProfile.heightCm),
    [latestWaist, userProfile.heightCm]
  );
  const vTaper = useMemo(
    () =>
      calculateVTaperIndex(
        latestMeas?.shouldersCm,
        latestWaist,
        latestMeas?.chestCm
      ),
    [latestMeas, latestWaist]
  );

  const handleRegisterMeasurement = (e: React.FormEvent) => {
    e.preventDefault();
    const w = parseOptionalPositive(newWeightKg);
    if (!w) return;

    const umb = parseOptionalPositive(newWaistUmbilical);
    const minW = parseOptionalPositive(newWaistMin);
    const entry: BodyMeasurement = {
      id: `m-${Date.now()}`,
      timestamp: Date.now(),
      date: new Date().toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'short',
      }),
      weightKg: w,
      ...(parseOptionalPositive(newBodyFat) !== undefined
        ? { bodyFatPct: parseOptionalPositive(newBodyFat) }
        : {}),
      ...(umb !== undefined ? { waistUmbilicalCm: umb } : {}),
      ...(minW !== undefined ? { waistMinCm: minW } : {}),
      ...(minW !== undefined || umb !== undefined
        ? { waistCm: minW ?? umb }
        : {}),
      ...(parseOptionalPositive(newChestCm) !== undefined
        ? { chestCm: parseOptionalPositive(newChestCm) }
        : {}),
      ...(parseOptionalPositive(newShouldersCm) !== undefined
        ? { shouldersCm: parseOptionalPositive(newShouldersCm) }
        : {}),
      ...(parseOptionalPositive(newArmsCm) !== undefined
        ? { armsCm: parseOptionalPositive(newArmsCm) }
        : {}),
      ...(parseOptionalPositive(newThighsCm) !== undefined
        ? { thighsCm: parseOptionalPositive(newThighsCm) }
        : {}),
    };

    onAddMeasurement(entry);
    setNewWeightKg('');
    setNewBodyFat('');
    setNewWaistUmbilical('');
    setNewWaistMin('');
    setNewChestCm('');
    setNewShouldersCm('');
    setNewArmsCm('');
    setNewThighsCm('');
  };

  const rceColor = !whtr
    ? 'var(--hevy-text)'
    : whtr.status === 'ideal'
    ? 'var(--hevy-green)'
    : whtr.status === 'attention'
    ? 'var(--hevy-orange)'
    : 'var(--hevy-red)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* ==================== BODY RECOMPOSITION DASHBOARD ==================== */}
      <div
        className="hevy-card"
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Scale size={17} color="var(--hevy-blue)" />
            <div>
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>
                Recomposição Corporal &amp; Medidas
              </h3>
              <p style={{ fontSize: 11, color: 'var(--hevy-text-secondary)' }}>
                Média móvel 7d, RCE (meta &lt; 0,50) e V-Taper
              </p>
            </div>
          </div>
          {userProfile.heightCm ? (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '4px 8px',
                borderRadius: 999,
                backgroundColor: 'var(--hevy-elevated)',
                color: 'var(--hevy-text-secondary)',
              }}
            >
              {userProfile.heightCm} cm
            </span>
          ) : null}
        </div>

        {/* Quick inline Height Setter when missing */}
        {!userProfile.heightCm && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: 8,
              borderRadius: 10,
              backgroundColor: 'var(--hevy-blue-soft)',
              border: '1px solid rgba(0, 140, 255, 0.35)',
            }}
          >
            <input
              type="number"
              inputMode="numeric"
              placeholder="Estatura em cm (ex: 175) p/ RCE"
              value={quickHeight}
              onChange={(e) => setQuickHeight(e.target.value)}
              className="hevy-set-input"
              style={{
                flex: 1,
                height: 44,
                textAlign: 'left',
                padding: '0 10px',
                fontSize: 14,
              }}
            />
            <button
              type="button"
              className="hevy-btn-primary"
              style={{ minHeight: 44, padding: '0 14px', fontSize: 12 }}
              onClick={() => {
                const h = parseOptionalPositive(quickHeight);
                if (!h) return;
                onUpdateUserProfile({
                  ...userProfile,
                  heightCm: Math.round(h),
                });
              }}
            >
              <Check size={14} /> Salvar
            </button>
          </div>
        )}

        {/* 3 Automatic Recomposition Metrics */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 6,
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--hevy-elevated)',
              borderRadius: 10,
              padding: '9px 6px',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                fontSize: 9,
                fontWeight: 700,
                color: 'var(--hevy-text-muted)',
              }}
            >
              MÉDIA MÓVEL 7D
            </div>
            <div
              style={{
                fontSize: 15,
                fontWeight: 800,
                marginTop: 3,
                color: 'var(--hevy-blue)',
              }}
            >
              {movingAvg.currentAvgKg !== null
                ? `${movingAvg.currentAvgKg.toFixed(1).replace('.', ',')} kg`
                : '—'}
            </div>
            <div
              style={{
                fontSize: 10,
                color: 'var(--hevy-text-secondary)',
                marginTop: 2,
              }}
            >
              {movingAvg.deltaKg !== null
                ? `${movingAvg.deltaKg > 0 ? '+' : ''}${movingAvg.deltaKg
                    .toFixed(1)
                    .replace('.', ',')} vs 7d`
                : `${movingAvg.sampleCount} pesag.`}
            </div>
          </div>

          <div
            style={{
              backgroundColor: 'var(--hevy-elevated)',
              borderRadius: 10,
              padding: '9px 6px',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                fontSize: 9,
                fontWeight: 700,
                color: 'var(--hevy-text-muted)',
              }}
            >
              RCE (&lt; 0,50)
            </div>
            <div
              style={{
                fontSize: 15,
                fontWeight: 800,
                marginTop: 3,
                color: rceColor,
              }}
            >
              {whtr ? whtr.ratio.toFixed(2).replace('.', ',') : '—'}
            </div>
            <div
              style={{
                fontSize: 10,
                color: 'var(--hevy-text-secondary)',
                marginTop: 2,
              }}
            >
              {whtr
                ? whtr.isWithinGoal
                  ? 'Na meta'
                  : 'Acima'
                : userProfile.heightCm
                ? 'Sem cintura'
                : 'Sem altura'}
            </div>
          </div>

          <div
            style={{
              backgroundColor: 'var(--hevy-elevated)',
              borderRadius: 10,
              padding: '9px 6px',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                fontSize: 9,
                fontWeight: 700,
                color: 'var(--hevy-text-muted)',
              }}
            >
              V-TAPER
            </div>
            <div
              style={{
                fontSize: 15,
                fontWeight: 800,
                marginTop: 3,
                color: vTaper ? 'var(--hevy-green)' : 'var(--hevy-text)',
              }}
            >
              {vTaper ? vTaper.ratio.toFixed(2).replace('.', ',') : '—'}
            </div>
            <div
              style={{
                fontSize: 10,
                color: 'var(--hevy-text-secondary)',
                marginTop: 2,
              }}
            >
              {vTaper
                ? vTaper.basis === 'shoulders'
                  ? 'Ombros/Cint.'
                  : 'Tórax/Cint.'
                : 'Ombros+Cint.'}
            </div>
          </div>
        </div>

        {/* RCE Goal Indicator Bar */}
        {whtr && (
          <div
            style={{
              padding: '8px 10px',
              borderRadius: 9,
              backgroundColor: 'rgba(255,255,255,0.03)',
              border: '1px solid var(--hevy-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              <span>Razão Cintura / Estatura: {whtr.ratio.toFixed(3).replace('.', ',')}</span>
              <span style={{ color: rceColor }}>{whtr.label}</span>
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
                  width: `${Math.min(100, Math.round((whtr.ratio / 0.65) * 100))}%`,
                  height: '100%',
                  backgroundColor: rceColor,
                }}
              />
            </div>
          </div>
        )}

        {/* Measurement Entry Form */}
        <form
          onSubmit={handleRegisterMeasurement}
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder="Peso (kg) *"
              value={newWeightKg}
              onChange={(e) => setNewWeightKg(e.target.value)}
              className="hevy-set-input"
              style={{ height: 44, fontSize: 14 }}
            />
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder="% Gordura"
              value={newBodyFat}
              onChange={(e) => setNewBodyFat(e.target.value)}
              className="hevy-set-input"
              style={{ height: 44, fontSize: 14 }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder="Cint. Umbilical (cm)"
              value={newWaistUmbilical}
              onChange={(e) => setNewWaistUmbilical(e.target.value)}
              className="hevy-set-input"
              style={{ height: 44, fontSize: 13 }}
            />
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder="Cint. Menor (cm)"
              value={newWaistMin}
              onChange={(e) => setNewWaistMin(e.target.value)}
              className="hevy-set-input"
              style={{ height: 44, fontSize: 13 }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder="Tórax (cm)"
              value={newChestCm}
              onChange={(e) => setNewChestCm(e.target.value)}
              className="hevy-set-input"
              style={{ height: 44, fontSize: 13 }}
            />
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder="Ombros (cm)"
              value={newShouldersCm}
              onChange={(e) => setNewShouldersCm(e.target.value)}
              className="hevy-set-input"
              style={{ height: 44, fontSize: 13 }}
            />
          </div>

          {showExtraFields && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <input
                type="number"
                step="0.1"
                inputMode="decimal"
                placeholder="Braços (cm)"
                value={newArmsCm}
                onChange={(e) => setNewArmsCm(e.target.value)}
                className="hevy-set-input"
                style={{ height: 44, fontSize: 13 }}
              />
              <input
                type="number"
                step="0.1"
                inputMode="decimal"
                placeholder="Coxas (cm)"
                value={newThighsCm}
                onChange={(e) => setNewThighsCm(e.target.value)}
                className="hevy-set-input"
                style={{ height: 44, fontSize: 13 }}
              />
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="hevy-btn-secondary"
              style={{ minHeight: 44, fontSize: 12, padding: '0 12px' }}
              onClick={() => setShowExtraFields((v) => !v)}
            >
              {showExtraFields ? 'Menos campos' : '+ Braços/Coxas'}
            </button>
            <button
              type="submit"
              className="hevy-btn-primary"
              style={{ flex: 1, minHeight: 44, fontSize: 13 }}
            >
              Registrar Medida
            </button>
          </div>
        </form>

        {/* Measurements History */}
        {measurements.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {measurements.map((m) => {
              const waistLabelParts: string[] = [];
              if (m.waistUmbilicalCm != null) {
                waistLabelParts.push(`Umb: ${m.waistUmbilicalCm}cm`);
              }
              if (m.waistMinCm != null) {
                waistLabelParts.push(`Min: ${m.waistMinCm}cm`);
              } else if (m.waistCm != null && m.waistUmbilicalCm == null) {
                waistLabelParts.push(`Cint: ${m.waistCm}cm`);
              }
              if (m.chestCm != null) waistLabelParts.push(`Tór: ${m.chestCm}cm`);
              if (m.shouldersCm != null) {
                waistLabelParts.push(`Omb: ${m.shouldersCm}cm`);
              }

              return (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: 10,
                    backgroundColor: 'var(--hevy-elevated)',
                    fontSize: 13,
                    gap: 8,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        style={{
                          color: 'var(--hevy-text-secondary)',
                          fontSize: 12,
                        }}
                      >
                        {m.date}
                      </span>
                      <span style={{ fontWeight: 800 }}>{m.weightKg} kg</span>
                      {m.bodyFatPct != null && (
                        <span
                          style={{
                            fontSize: 12,
                            color: 'var(--hevy-blue)',
                            fontWeight: 700,
                          }}
                        >
                          {m.bodyFatPct}% BF
                        </span>
                      )}
                    </div>
                    {waistLabelParts.length > 0 && (
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--hevy-text-secondary)',
                          marginTop: 2,
                        }}
                      >
                        {waistLabelParts.join(' • ')}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    title="Excluir registro de medida"
                    aria-label="Excluir registro de medida"
                    onClick={() => onDeleteMeasurement(m.id)}
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 8,
                      border: '1px solid rgba(255, 69, 58, 0.25)',
                      background: 'rgba(255, 69, 58, 0.1)',
                      color: 'var(--hevy-red)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      padding: 0,
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ==================== TRAINING TIMER SETTINGS ==================== */}
      <div
        className="hevy-card"
        style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Clock size={17} color="var(--hevy-blue)" />
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 700 }}>
              Configurações de Descanso
            </h3>
            <p style={{ fontSize: 11, color: 'var(--hevy-text-secondary)' }}>
              Escolha como o timer reage ao marcar uma série como concluída
            </p>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 6,
            backgroundColor: 'var(--hevy-elevated)',
            padding: 4,
            borderRadius: 11,
          }}
        >
          <button
            type="button"
            onClick={() => onChangeRestTimerMode('active')}
            style={{
              minHeight: 44,
              border: 'none',
              borderRadius: 8,
              backgroundColor:
                restTimerMode === 'active' ? 'var(--hevy-blue)' : 'transparent',
              color:
                restTimerMode === 'active'
                  ? '#FFFFFF'
                  : 'var(--hevy-text-secondary)',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            Cronômetro Ativo
          </button>
          <button
            type="button"
            onClick={() => onChangeRestTimerMode('passive')}
            style={{
              minHeight: 44,
              border: 'none',
              borderRadius: 8,
              backgroundColor:
                restTimerMode === 'passive' ? 'var(--hevy-blue)' : 'transparent',
              color:
                restTimerMode === 'passive'
                  ? '#FFFFFF'
                  : 'var(--hevy-text-secondary)',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            Aviso Passivo
          </button>
        </div>

        <div style={{ fontSize: 11, color: 'var(--hevy-text-secondary)' }}>
          {restTimerMode === 'active'
            ? 'Pílula regressiva automática no terço inferior (-15s / +15s / Pular), imune a bloqueio de tela e com som/vibração.'
            : 'Exibe apenas um aviso discreto do descanso sugerido sem abrir cronômetro regressivo.'}
        </div>

        <div>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: 'var(--hevy-text-muted)',
              marginBottom: 6,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Volume2 size={13} /> SOM DO ALERTA
          </div>
          <div className="hevy-chip-row">
            {TIMER_SOUND_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`hevy-chip ${timerSound === opt.id ? 'active' : ''}`}
                style={{ minHeight: 44 }}
                onClick={() => {
                  onChangeTimerSound(opt.id);
                  playHevySound(opt.id);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ==================== EXPORT & BACKUP ==================== */}
      <div
        className="hevy-card"
        style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Download size={17} color="var(--hevy-blue)" />
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 700 }}>
              Exportação &amp; Backup
            </h3>
            <p style={{ fontSize: 11, color: 'var(--hevy-text-secondary)' }}>
              Planilhas CSV, relatório imprimível em PDF ou backup completo JSON
            </p>
          </div>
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
            className="hevy-btn-secondary"
            style={{ minHeight: 48, fontSize: 12 }}
            onClick={() => {
              const csv = buildWorkoutsCsv(workouts, exerciseMap, bodyWeightKg);
              downloadTextFile(
                'tatagan-treinos.csv',
                csv,
                'text/csv;charset=utf-8'
              );
            }}
          >
            <FileSpreadsheet size={15} color="var(--hevy-green)" /> CSV Treinos
          </button>

          <button
            type="button"
            className="hevy-btn-secondary"
            style={{ minHeight: 48, fontSize: 12 }}
            onClick={() => {
              const csv = buildMeasurementsCsv(
                measurements,
                userProfile.heightCm
              );
              downloadTextFile(
                'tatagan-medidas.csv',
                csv,
                'text/csv;charset=utf-8'
              );
            }}
          >
            <FileSpreadsheet size={15} color="var(--hevy-blue)" /> CSV Medidas
          </button>

          <button
            type="button"
            className="hevy-btn-secondary"
            style={{ minHeight: 48, fontSize: 12 }}
            onClick={() =>
              openPrintableReport({
                userProfile,
                workouts,
                measurements,
                exerciseMap,
              })
            }
          >
            <FileText size={15} color="var(--hevy-orange)" /> Relatório PDF
          </button>

          <button
            type="button"
            className="hevy-btn-secondary"
            style={{ minHeight: 48, fontSize: 12 }}
            onClick={() => {
              const json = JSON.stringify(
                { userProfile, workouts, routines, measurements },
                null,
                2
              );
              downloadTextFile(
                'tatagan-backup.json',
                json,
                'application/json'
              );
            }}
          >
            <Download size={15} /> Backup JSON
          </button>
        </div>
      </div>
    </div>
  );
};
