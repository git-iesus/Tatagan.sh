import { describe, expect, it } from 'vitest';
import type {
  BodyMeasurement,
  CompletedWorkout,
  Exercise,
  WorkoutExercise,
  WorkoutSet,
} from '../types';
import {
  calculateExercisesCompletedSets,
  calculateExercisesVolume,
  calculateOneRepMax,
  calculatePlates,
  calculateSetEffectiveVolume,
  calculateVTaperIndex,
  calculateWaistToHeightRatio,
  calculateWeeklyWeightMovingAverage,
  compareSetLoadForPR,
  computeMuscleDistributionFromExercises,
  countSessionPRs,
  formatDuration,
  formatRirChip,
  formatTimerMMSS,
  formatWeightLabel,
  generateWarmupSets,
  getCurrentBodyWeightKg,
  getEffectiveSetNumber,
  getHistoricalBestWeight,
  getPreviousWorkingSetReference,
  getPrimaryWaistCm,
  getSupersetSequenceInfo,
  getVolumeComparison,
  isAssistedExerciseMeta,
  isEffectiveSet,
  isWorkingSetPR,
  normalizeMuscleKeyForAsset,
  rirToRpe,
} from './fitness';
import {
  isAuthInvalidError,
  isNetworkOrOfflineError,
} from '../hooks/useSupabaseSync';
import {
  buildMeasurementsCsv,
  buildWorkoutsCsv,
  escapeCsvCell,
} from './exportData';

const makeSet = (overrides: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: 's1',
  type: 'normal',
  weightKg: 80,
  reps: 10,
  completed: true,
  ...overrides,
});

const makeCatalog = (): Record<string, Exercise> => ({
  bench: {
    id: 'bench',
    title: 'Supino Reto',
    title_en: 'Bench Press',
    priority: 10,
    muscle_group: 'chest',
    exercise_type: 'weight_reps',
    equipment: 'barbell',
    video_url: null,
    thumbnail_url: null,
    instructions: null,
  },
  pullup: {
    id: 'pullup',
    title: 'Barra Fixa',
    title_en: 'Pull Up',
    priority: 10,
    muscle_group: 'lats',
    exercise_type: 'reps_only',
    equipment: 'machine',
    video_url: null,
    thumbnail_url: null,
    instructions: null,
  },
  curl: {
    id: 'curl',
    title: 'Rosca Direta',
    title_en: 'Barbell Curl',
    priority: 10,
    muscle_group: 'biceps',
    exercise_type: 'weight_reps',
    equipment: 'barbell',
    video_url: null,
    thumbnail_url: null,
    instructions: null,
  },
});

const makeWorkout = (
  id: string,
  exercises: WorkoutExercise[],
  extra: Partial<CompletedWorkout> = {}
): CompletedWorkout => ({
  id,
  title: 'Treino Teste',
  date: '04 dez 10:00',
  timestamp: 1_700_000_000_000,
  durationSeconds: 3600,
  volumeKg: 0,
  totalSets: 0,
  prCount: 0,
  likes: 0,
  likedByMe: false,
  comments: [],
  user: { username: 'tatagan', displayName: 'Tatagan', avatar: 'TT' },
  exercises,
  ...extra,
});

describe('Time formatting', () => {
  it('formats durations across seconds, minutes, and hours', () => {
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(125)).toBe('2min 5s');
    expect(formatDuration(3660)).toBe('1h 1min');
    expect(formatDuration(-10)).toBe('0s');
  });

  it('formats MM:SS timer cleanly and clamps negative values', () => {
    expect(formatTimerMMSS(0)).toBe('00:00');
    expect(formatTimerMMSS(65)).toBe('01:05');
    expect(formatTimerMMSS(600)).toBe('10:00');
    expect(formatTimerMMSS(-5)).toBe('00:00');
  });
});

describe('1RM, Plates, Warmup & Volume Comparisons', () => {
  it('calculates Epley 1RM and handles edge inputs', () => {
    expect(calculateOneRepMax(0, 10)).toBe(0);
    expect(calculateOneRepMax(100, 0)).toBe(0);
    expect(calculateOneRepMax(-20, 8)).toBe(0);
    expect(calculateOneRepMax(100, 1)).toBe(100);
    expect(calculateOneRepMax(100, 10)).toBe(133);
  });

  it('calculates barbell plates per side accurately', () => {
    expect(calculatePlates(20, 20)).toEqual({
      plates: [],
      achievedWeight: 20,
      perSideWeight: 0,
    });

    const p100 = calculatePlates(100, 20);
    expect(p100.perSideWeight).toBe(40);
    expect(p100.achievedWeight).toBe(100);
    expect(p100.plates.map((p) => [p.weight, p.countPerSide])).toEqual([
      [25, 1],
      [15, 1],
    ]);

    const p62 = calculatePlates(62.5, 20);
    expect(p62.perSideWeight).toBe(21.25);
    expect(p62.achievedWeight).toBe(62.5);
  });

  it('generates warmup sets properly for light and heavy working weights', () => {
    const emptyBar = generateWarmupSets(20, 20);
    expect(emptyBar).toHaveLength(1);
    expect(emptyBar[0].weightKg).toBe(20);

    const heavy = generateWarmupSets(100, 20);
    expect(heavy).toHaveLength(4);
    expect(heavy.map((s) => s.weightKg)).toEqual([20, 50, 70, 85]);
  });

  it('matches volume comparisons and normalizes muscle keys', () => {
    expect(getVolumeComparison(100).name).toBe('Moto Esportiva');
    expect(getVolumeComparison(1500).name).toBe('Carro Esportivo');
    expect(normalizeMuscleKeyForAsset('upper_back')).toBe('upperback');
    expect(normalizeMuscleKeyForAsset('lower_back')).toBe('lowerback');
    expect(normalizeMuscleKeyForAsset('back')).toBe('upperback');
  });
});

describe('Warmup exclusion & working set numbering', () => {
  it('excludes warmup sets from volume, completed set count, and muscle heatmap', () => {
    const catalog = makeCatalog();
    const exercises: WorkoutExercise[] = [
      {
        id: 'we1',
        exerciseId: 'bench',
        notes: '',
        restTimerSeconds: 60,
        sets: [
          makeSet({ id: 'w1', type: 'warmup', weightKg: 40, reps: 15, completed: true }),
          makeSet({ id: 'w2', type: 'warmup', weightKg: 60, reps: 8, completed: true }),
          makeSet({ id: 's1', type: 'normal', weightKg: 80, reps: 10, completed: true }),
          makeSet({ id: 's2', type: 'dropset', weightKg: 60, reps: 10, completed: true }),
          makeSet({ id: 's3', type: 'failure', weightKg: 80, reps: 8, completed: false }),
        ],
      },
    ];

    expect(isEffectiveSet(exercises[0].sets[0])).toBe(false);
    expect(isEffectiveSet(exercises[0].sets[2])).toBe(true);
    expect(calculateExercisesVolume(exercises)).toBe(80 * 10 + 60 * 10);
    expect(calculateExercisesCompletedSets(exercises)).toBe(2);
    expect(computeMuscleDistributionFromExercises(exercises, catalog)).toEqual({
      chest: 2,
    });

    // Routine template preview (no sets completed yet) still excludes warmups
    const routinePreview: WorkoutExercise[] = [
      {
        ...exercises[0],
        sets: exercises[0].sets.map((s) => ({ ...s, completed: false })),
      },
    ];
    expect(computeMuscleDistributionFromExercises(routinePreview, catalog)).toEqual({
      chest: 3,
    });
  });

  it('numbers working sets starting from 1 independently from W sets', () => {
    const sets: WorkoutSet[] = [
      makeSet({ id: '1', type: 'warmup' }),
      makeSet({ id: '2', type: 'warmup' }),
      makeSet({ id: '3', type: 'normal' }),
      makeSet({ id: '4', type: 'normal' }),
      makeSet({ id: '5', type: 'dropset' }),
      makeSet({ id: '6', type: 'failure' }),
    ];

    expect(getEffectiveSetNumber(sets, 0)).toBeNull();
    expect(getEffectiveSetNumber(sets, 1)).toBeNull();
    expect(getEffectiveSetNumber(sets, 2)).toBe(1);
    expect(getEffectiveSetNumber(sets, 3)).toBe(2);
    expect(getEffectiveSetNumber(sets, 4)).toBe(3);
    expect(getEffectiveSetNumber(sets, 5)).toBe(4);
  });
});

describe('Assisted exercises & algebraic PR engine', () => {
  it('detects assisted exercises from catalog metadata while excluding hanging raises', () => {
    expect(
      isAssistedExerciseMeta({
        title: 'Barra Fixa',
        title_en: 'Pull Up',
        exercise_type: 'reps_only',
      })
    ).toBe(true);
    expect(
      isAssistedExerciseMeta({
        title: 'Elevação de Pernas na Barra Fixa',
        title_en: 'Hanging Leg Raise',
        exercise_type: 'reps_only',
      })
    ).toBe(false);
    expect(
      isAssistedExerciseMeta({
        title: 'Supino Reto',
        title_en: 'Bench Press',
        exercise_type: 'weight_reps',
      })
    ).toBe(false);
  });

  it('computes effective volume = max(0, bodyWeightKg + weightKg) * reps for assisted exercises', () => {
    const assistedSet = makeSet({ weightKg: -20, reps: 10, completed: true });
    expect(
      calculateSetEffectiveVolume(assistedSet, {
        isAssisted: true,
        bodyWeightKg: 80,
      })
    ).toBe(600);

    // Extra load (+5 kg) on 80 kg athlete
    expect(
      calculateSetEffectiveVolume(makeSet({ weightKg: 5, reps: 8, completed: true }), {
        isAssisted: true,
        bodyWeightKg: 80,
      })
    ).toBe(680);

    // Clamps to 0 when assistance exceeds bodyweight or bodyweight is missing
    expect(
      calculateSetEffectiveVolume(makeSet({ weightKg: -90, reps: 10, completed: true }), {
        isAssisted: true,
        bodyWeightKg: 80,
      })
    ).toBe(0);
    expect(
      calculateSetEffectiveVolume(assistedSet, {
        isAssisted: true,
        bodyWeightKg: 0,
      })
    ).toBe(0);
  });

  it('compares assisted PRs algebraically (-20 > -25, 0 > -5, +5 > 0) and skips warmups', () => {
    expect(compareSetLoadForPR(-20, -25, true)).toBe(true);
    expect(compareSetLoadForPR(0, -5, true)).toBe(true);
    expect(compareSetLoadForPR(5, 0, true)).toBe(true);
    expect(compareSetLoadForPR(-30, -25, true)).toBe(false);
    expect(compareSetLoadForPR(-25, -25, true)).toBe(false);

    const history = [
      makeWorkout('w-old', [
        {
          id: 'we-old',
          exerciseId: 'pullup',
          notes: '',
          restTimerSeconds: 60,
          isAssisted: true,
          sets: [
            makeSet({ id: 'w1', type: 'warmup', weightKg: -10, reps: 5, completed: true }),
            makeSet({ id: 's1', type: 'normal', weightKg: -25, reps: 8, completed: true }),
          ],
        },
      ]),
    ];

    // Warmup -10 MUST NOT count as historical best
    expect(getHistoricalBestWeight(history, 'pullup', true)).toBe(-25);

    expect(
      isWorkingSetPR(
        makeSet({ type: 'warmup', weightKg: -5, reps: 5, completed: true }),
        -25,
        true
      )
    ).toBe(false);
    expect(
      isWorkingSetPR(
        makeSet({ type: 'normal', weightKg: -20, reps: 8, completed: true }),
        -25,
        true
      )
    ).toBe(true);

    const currentSession: WorkoutExercise[] = [
      {
        id: 'we-cur',
        exerciseId: 'pullup',
        notes: '',
        restTimerSeconds: 60,
        isAssisted: true,
        sets: [
          makeSet({ type: 'warmup', weightKg: 0, reps: 5, completed: true }),
          makeSet({ type: 'normal', weightKg: -20, reps: 8, completed: true }),
        ],
      },
    ];
    expect(countSessionPRs(currentSession, history)).toBe(1);
    expect(formatWeightLabel(-20, true)).toBe('-20kg');
    expect(formatWeightLabel(0, true)).toBe('PC (0kg)');
    expect(formatWeightLabel(5, true)).toBe('+5kg');
  });
});

describe('Ghost references, RIR/RPE & Biset sequence', () => {
  it('matches previous working sets separately from warmup sets', () => {
    const history = [
      makeWorkout('w1', [
        {
          id: 'we1',
          exerciseId: 'bench',
          notes: '',
          restTimerSeconds: 60,
          sets: [
            makeSet({ id: 'hw', type: 'warmup', weightKg: 40, reps: 12, completed: true }),
            makeSet({ id: 'h1', type: 'normal', weightKg: 90, reps: 8, rir: 2, completed: true }),
            makeSet({ id: 'h2', type: 'normal', weightKg: 95, reps: 6, rir: 1, completed: true }),
          ],
        },
      ]),
    ];

    const currentSets: WorkoutSet[] = [
      makeSet({ id: 'cw', type: 'warmup', weightKg: null, reps: null, completed: false }),
      makeSet({ id: 'c1', type: 'normal', weightKg: null, reps: null, completed: false }),
      makeSet({ id: 'c2', type: 'normal', weightKg: null, reps: null, completed: false }),
    ];

    expect(
      getPreviousWorkingSetReference(history, 'bench', currentSets, 0)?.label
    ).toBe('40×12');
    expect(
      getPreviousWorkingSetReference(history, 'bench', currentSets, 1)
    ).toEqual({
      weightKg: 90,
      reps: 8,
      rir: 2,
      label: '90×8',
    });
    expect(
      getPreviousWorkingSetReference(history, 'bench', currentSets, 2)?.label
    ).toBe('95×6');
  });

  it('converts RIR to RPE and formats compact chips', () => {
    expect(rirToRpe(0)).toBe(10);
    expect(rirToRpe(1)).toBe(9);
    expect(rirToRpe(2)).toBe(8);
    expect(rirToRpe(3)).toBe(7);
    expect(rirToRpe(null)).toBeNull();
    expect(formatRirChip(null)).toBe('+ RIR');
    expect(formatRirChip(1)).toBe('RIR 1');
    expect(formatRirChip(3)).toBe('RIR 3+');
  });

  it('computes 4A / 4B biset slot labels and next partner exercise', () => {
    const exs: WorkoutExercise[] = [
      { id: '1', exerciseId: 'bench', notes: '', restTimerSeconds: 60, sets: [] },
      { id: '2', exerciseId: 'bench', notes: '', restTimerSeconds: 60, sets: [] },
      { id: '3', exerciseId: 'bench', notes: '', restTimerSeconds: 60, sets: [] },
      { id: '4a', exerciseId: 'pullup', notes: '', restTimerSeconds: 60, supersetGroup: 1, sets: [] },
      { id: '4b', exerciseId: 'curl', notes: '', restTimerSeconds: 90, supersetGroup: 1, sets: [] },
    ];

    const infoA = getSupersetSequenceInfo(exs, '4a');
    expect(infoA.isSuperset).toBe(true);
    expect(infoA.slotLabel).toBe('4A');
    expect(infoA.isLastInGroup).toBe(false);
    expect(infoA.nextExerciseInGroup?.id).toBe('4b');

    const infoB = getSupersetSequenceInfo(exs, '4b');
    expect(infoB.isSuperset).toBe(true);
    expect(infoB.slotLabel).toBe('4B');
    expect(infoB.isLastInGroup).toBe(true);
    expect(infoB.nextExerciseInGroup).toBeNull();
    expect(infoB.firstExerciseInGroup?.id).toBe('4a');
  });
});

describe('Body recomposition metrics', () => {
  it('calculates 7-day rolling weight average and delta vs previous 7 days', () => {
    const day = 86_400_000;
    const base = 1_700_000_000_000;
    const measurements: BodyMeasurement[] = [
      { id: '1', date: 'd10', timestamp: base + 10 * day, weightKg: 79.0 },
      { id: '2', date: 'd8', timestamp: base + 8 * day, weightKg: 79.4 },
      { id: '3', date: 'd2', timestamp: base + 2 * day, weightKg: 80.2 },
      { id: '4', date: 'd0', timestamp: base, weightKg: 80.6 },
    ];

    expect(getCurrentBodyWeightKg(measurements)).toBe(79.0);
    const avg = calculateWeeklyWeightMovingAverage(measurements, 7, base + 10 * day);
    expect(avg.currentAvgKg).toBe(79.2);
    expect(avg.previousAvgKg).toBe(80.4);
    expect(avg.deltaKg).toBe(-1.2);
    expect(avg.sampleCount).toBe(2);
  });

  it('computes waist-to-height ratio (< 0.50 goal) and V-Taper index', () => {
    expect(
      getPrimaryWaistCm({
        id: 'm1',
        date: 'hoje',
        weightKg: 78,
        waistUmbilicalCm: 82,
        waistMinCm: 78,
      })
    ).toBe(78);

    const idealRce = calculateWaistToHeightRatio(78, 175);
    expect(idealRce?.ratio).toBe(0.446);
    expect(idealRce?.isWithinGoal).toBe(true);
    expect(idealRce?.status).toBe('ideal');

    const highRce = calculateWaistToHeightRatio(98, 175);
    expect(highRce?.isWithinGoal).toBe(false);
    expect(highRce?.status).toBe('high');

    const vTaperShoulders = calculateVTaperIndex(122, 78, 108);
    expect(vTaperShoulders?.basis).toBe('shoulders');
    expect(vTaperShoulders?.ratio).toBe(1.56);

    const vTaperChest = calculateVTaperIndex(undefined, 78, 108);
    expect(vTaperChest?.basis).toBe('chest');
    expect(vTaperChest?.ratio).toBe(1.38);
  });
});

describe('Offline sync error classification & CSV export', () => {
  it('classifies network errors separately from genuine auth failures', () => {
    expect(isNetworkOrOfflineError({ message: 'Failed to fetch' })).toBe(true);
    expect(
      isNetworkOrOfflineError({ name: 'AuthRetryableFetchError', status: 0 })
    ).toBe(true);
    expect(isNetworkOrOfflineError(new TypeError('Load failed'))).toBe(true);
    expect(isAuthInvalidError({ message: 'Failed to fetch' })).toBe(false);

    expect(
      isAuthInvalidError({ status: 401, message: 'Invalid JWT' })
    ).toBe(true);
    expect(
      isAuthInvalidError({ message: 'session_not_found' })
    ).toBe(true);
    expect(isNetworkOrOfflineError({ status: 401, message: 'Invalid JWT' })).toBe(
      false
    );
  });

  it('builds UTF-8 BOM CSV exports with warmup excluded and check-in / recomposition fields', () => {
    const catalog = makeCatalog();
    const workouts = [
      makeWorkout(
        'wk1',
        [
          {
            id: 'we1',
            exerciseId: 'pullup',
            notes: '',
            restTimerSeconds: 60,
            isAssisted: true,
            sets: [
              makeSet({ id: 'w', type: 'warmup', weightKg: -30, reps: 5, completed: true }),
              makeSet({
                id: 'e1',
                type: 'normal',
                weightKg: -20,
                reps: 8,
                rir: 1,
                rpe: 9,
                completed: true,
              }),
            ],
          },
        ],
        {
          checkIn: {
            lowerBackPain: 1,
            neckPain: 0,
            sleepHours: 8,
            energyLevel: 5,
            recordedAt: 1_700_000_000_000,
          },
        }
      ),
    ];

    const wCsv = buildWorkoutsCsv(workouts, catalog, 80);
    expect(wCsv.startsWith('\uFEFFTreino_ID')).toBe(true);
    // Warmup set has Volume_Efetivo_Kg = 0; working assisted set = (80 - 20) * 8 = 480
    expect(wCsv).toContain(',W,warmup,-30,5,,,0,1,0,8,5');
    expect(wCsv).toContain(',1,normal,-20,8,1,9,480,1,0,8,5');

    const mCsv = buildMeasurementsCsv(
      [
        {
          id: 'm1',
          date: '04 dez',
          weightKg: 78,
          waistUmbilicalCm: 81,
          waistMinCm: 77,
          chestCm: 106,
          shouldersCm: 121,
        },
      ],
      175
    );
    expect(mCsv.startsWith('\uFEFFData,Peso_Kg')).toBe(true);
    expect(mCsv).toContain('04 dez,78,,81,77,106,121,,,0.440,1.57');
    expect(escapeCsvCell('Supino, Reto "Barra"')).toBe('"Supino, Reto ""Barra"""');
  });
});
