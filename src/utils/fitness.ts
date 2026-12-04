import {
  BodyMeasurement,
  CompletedWorkout,
  Exercise,
  WorkoutExercise,
  WorkoutSet,
} from '../types';

export const MUSCLE_LABELS: Record<string, string> = {
  chest: 'Peito',
  lats: 'Dorsais',
  upper_back: 'Costas Superiores',
  lower_back: 'Lombar',
  back: 'Costas',
  shoulders: 'Ombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearms: 'Antebraços',
  quadriceps: 'Quadríceps',
  hamstrings: 'Posterior de Coxa',
  glutes: 'Glúteos',
  calves: 'Panturrilhas',
  abdominals: 'Abdômen',
  traps: 'Trapézio',
  abductors: 'Abdutores',
  adductors: 'Adutores',
  neck: 'Pescoço',
  cardio: 'Cardio',
  full_body: 'Corpo Inteiro',
  other: 'Outros',
};

export const MUSCLE_LABELS_PT = MUSCLE_LABELS;

export const EQUIPMENT_LABELS: Record<string, string> = {
  barbell: 'Barra',
  dumbbell: 'Halter',
  machine: 'Máquina',
  cable: 'Cabo',
  bodyweight: 'Peso Corporal',
  kettlebell: 'Kettlebell',
  resistance_band: 'Elástico',
  suspension: 'Suspensão',
  plate: 'Anilha',
  none: 'Peso Corporal',
  other: 'Outros',
};

export const EQUIPMENT_LABELS_PT = EQUIPMENT_LABELS;

export const FRONT_MUSCLES: string[] = [
  'abdominals',
  'abductors',
  'adductors',
  'biceps',
  'calves',
  'chest',
  'forearms',
  'neck',
  'quadriceps',
  'shoulders',
  'traps',
];

export const BACK_MUSCLES: string[] = [
  'abductors',
  'calves',
  'forearms',
  'glutes',
  'hamstrings',
  'lats',
  'lowerback',
  'neck',
  'shoulders',
  'traps',
  'triceps',
  'upperback',
];

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}min`;
  }
  if (mins > 0) {
    return `${mins}min ${secs}s`;
  }
  return `${secs}s`;
}

export function formatTimerMMSS(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const formatClock = formatTimerMMSS;

export function calculateOneRepMax(weightKg: number, reps: number): number {
  if (
    !Number.isFinite(weightKg) ||
    !Number.isFinite(reps) ||
    weightKg <= 0 ||
    reps <= 0
  ) {
    return 0;
  }
  if (reps === 1) return Math.round(weightKg);
  return Math.round(weightKg * (1 + reps / 30));
}

// ==================== WARMUP & ASSISTED HELPERS ====================

export function isEffectiveSet(set: WorkoutSet): boolean {
  return Boolean(set.completed) && set.type !== 'warmup';
}

export function getEffectiveSetNumber(
  sets: WorkoutSet[],
  index: number
): number | null {
  if (index < 0 || index >= sets.length) return null;
  if (sets[index]?.type === 'warmup') return null;

  let count = 0;
  for (let i = 0; i <= index; i++) {
    if (sets[i]?.type !== 'warmup') {
      count += 1;
    }
  }
  return count;
}

const ASSISTED_MATCH_RE =
  /assist|graviton|barra fixa|pull[\s-]?up|chin[\s-]?up|tr[ií]ceps na paralela|peito na paralela|\bdip\b/i;
const ASSISTED_EXCLUDE_RE =
  /hanging knee|hanging leg|eleva[çc][ãa]o de (joelhos|pernas)|seated dip|bench dip|floor triceps dip|mergulho sentado|tr[ií]ceps no banco|tr[ií]ceps no ch[aã]o/i;

export function isAssistedExerciseMeta(
  exercise?: Pick<Exercise, 'title' | 'title_en' | 'exercise_type'> | null
): boolean {
  if (!exercise) return false;
  const combined = `${exercise.title || ''} ${exercise.title_en || ''} ${
    exercise.exercise_type || ''
  }`;
  return ASSISTED_MATCH_RE.test(combined) && !ASSISTED_EXCLUDE_RE.test(combined);
}

export function calculateSetEffectiveVolume(
  set: WorkoutSet,
  options?: { isAssisted?: boolean; bodyWeightKg?: number }
): number {
  if (!set.completed || set.type === 'warmup') return 0;
  const reps = Math.max(0, set.reps || 0);
  if (reps <= 0) return 0;

  const weight = set.weightKg ?? 0;
  if (!Number.isFinite(weight)) return 0;

  if (options?.isAssisted) {
    const bw = Math.max(0, options.bodyWeightKg ?? 0);
    return Math.max(0, bw + weight) * reps;
  }

  return Math.max(0, weight) * reps;
}

export function calculateExercisesVolume(
  exercises: WorkoutExercise[],
  bodyWeightKg = 0
): number {
  let vol = 0;
  for (const ex of exercises) {
    for (const s of ex.sets) {
      vol += calculateSetEffectiveVolume(s, {
        isAssisted: Boolean(ex.isAssisted),
        bodyWeightKg,
      });
    }
  }
  return Math.round(vol);
}

export function calculateExercisesCompletedSets(
  exercises: WorkoutExercise[]
): number {
  let count = 0;
  for (const ex of exercises) {
    for (const s of ex.sets) {
      if (s.completed && s.type !== 'warmup') count += 1;
    }
  }
  return count;
}

export function computeMuscleDistributionFromExercises(
  exercises: WorkoutExercise[],
  catalog: Record<string, Exercise>
): Record<string, number> {
  const counts: Record<string, number> = {};
  const hasAnyCompleted = exercises.some((ex) =>
    ex.sets.some((s) => s.completed)
  );

  for (const ex of exercises) {
    const meta = catalog[ex.exerciseId];
    if (!meta) continue;
    const effectiveCount = hasAnyCompleted
      ? ex.sets.filter((s) => s.completed && s.type !== 'warmup').length
      : ex.sets.filter((s) => s.type !== 'warmup').length;

    if (effectiveCount > 0) {
      const key = meta.muscle_group;
      counts[key] = (counts[key] || 0) + effectiveCount;
    }
  }
  return counts;
}

// ==================== PR ENGINE ====================

export function compareSetLoadForPR(
  candidateWeight: number,
  bestWeight: number | null,
  isAssisted = false
): boolean {
  if (!Number.isFinite(candidateWeight)) return false;

  if (isAssisted) {
    return bestWeight === null ? true : candidateWeight > bestWeight;
  }

  if (candidateWeight <= 0) return false;
  return bestWeight === null || candidateWeight > bestWeight;
}

export function getHistoricalBestWeight(
  workouts: CompletedWorkout[],
  exerciseId: string,
  isAssisted = false
): number | null {
  let best: number | null = null;

  for (const w of workouts) {
    for (const we of w.exercises) {
      if (we.exerciseId !== exerciseId) continue;
      for (const s of we.sets) {
        if (!s.completed || s.type === 'warmup') continue;
        if (s.weightKg === null || s.weightKg === undefined) continue;
        if (!Number.isFinite(s.weightKg) || (s.reps ?? 0) <= 0) continue;
        if (!isAssisted && s.weightKg <= 0) continue;

        if (best === null || s.weightKg > best) {
          best = s.weightKg;
        }
      }
    }
  }

  return best;
}

export function isWorkingSetPR(
  set: WorkoutSet,
  historicalBest: number | null,
  isAssisted = false
): boolean {
  if (!set.completed || set.type === 'warmup') return false;
  if (set.weightKg === null || set.weightKg === undefined) return false;
  if ((set.reps ?? 0) <= 0) return false;
  return compareSetLoadForPR(set.weightKg, historicalBest, isAssisted);
}

export function countSessionPRs(
  sessionExercises: WorkoutExercise[],
  historyWorkouts: CompletedWorkout[]
): number {
  let prs = 0;

  for (const ex of sessionExercises) {
    const assisted = Boolean(ex.isAssisted);
    const historicalBest = getHistoricalBestWeight(
      historyWorkouts,
      ex.exerciseId,
      assisted
    );

    const candidateWeights = ex.sets
      .filter(
        (s) =>
          s.completed &&
          s.type !== 'warmup' &&
          s.weightKg !== null &&
          s.weightKg !== undefined &&
          Number.isFinite(s.weightKg) &&
          (s.reps ?? 0) > 0 &&
          (assisted || (s.weightKg ?? 0) > 0)
      )
      .map((s) => s.weightKg as number);

    if (candidateWeights.length === 0) continue;

    const sessionMax = Math.max(...candidateWeights);
    if (compareSetLoadForPR(sessionMax, historicalBest, assisted)) {
      prs += 1;
    }
  }

  return prs;
}

export function formatWeightLabel(
  weightKg: number | null | undefined,
  isAssisted = false
): string {
  if (weightKg === null || weightKg === undefined || !Number.isFinite(weightKg)) {
    return '—';
  }
  if (isAssisted) {
    if (weightKg > 0) return `+${weightKg}kg`;
    if (weightKg === 0) return 'PC (0kg)';
    return `${weightKg}kg`;
  }
  return `${weightKg}kg`;
}

// ==================== GHOST REFERENCE & RIR ====================

export interface GhostSetReference {
  weightKg: number | null;
  reps: number | null;
  rir?: number | null;
  label: string;
}

export function getPreviousWorkingSetReference(
  workouts: CompletedWorkout[],
  exerciseId: string,
  setList: WorkoutSet[],
  currentIndex: number,
  isAssisted = false
): GhostSetReference | null {
  const currentSet = setList[currentIndex];
  if (!currentSet) return null;

  const isWarmup = currentSet.type === 'warmup';
  const bucketIdx =
    setList
      .slice(0, currentIndex + 1)
      .filter((s) => (isWarmup ? s.type === 'warmup' : s.type !== 'warmup'))
      .length - 1;

  for (const w of workouts) {
    const found = w.exercises.find((we) => we.exerciseId === exerciseId);
    if (!found) continue;

    const matchingBucket = found.sets.filter(
      (s) =>
        s.completed && (isWarmup ? s.type === 'warmup' : s.type !== 'warmup')
    );

    if (matchingBucket.length === 0) continue;

    const matched =
      matchingBucket[bucketIdx] ?? matchingBucket[matchingBucket.length - 1];
    const weightVal = matched.weightKg ?? null;
    const repsVal = matched.reps ?? null;

    let weightPart = '—';
    if (weightVal !== null && Number.isFinite(weightVal)) {
      if (isAssisted) {
        weightPart =
          weightVal > 0 ? `+${weightVal}` : weightVal === 0 ? 'PC' : `${weightVal}`;
      } else {
        weightPart = `${weightVal}`;
      }
    }

    return {
      weightKg: weightVal,
      reps: repsVal,
      rir: matched.rir ?? null,
      label: `${weightPart}×${repsVal ?? 0}`,
    };
  }

  return null;
}

export function rirToRpe(rir: number | null | undefined): number | null {
  if (rir === null || rir === undefined || !Number.isFinite(rir)) return null;
  if (rir <= 0) return 10;
  if (rir === 1) return 9;
  if (rir === 2) return 8;
  return 7;
}

export function formatRirChip(rir: number | null | undefined): string {
  if (rir === null || rir === undefined || !Number.isFinite(rir)) return '+ RIR';
  if (rir >= 3) return 'RIR 3+';
  return `RIR ${Math.max(0, Math.round(rir))}`;
}

// ==================== BISET / SUPERSET SEQUENCE ====================

export interface SupersetSequenceInfo {
  isSuperset: boolean;
  groupId: number | null;
  slotLabel: string;
  partnerExercise: WorkoutExercise | null;
  firstExerciseInGroup: WorkoutExercise | null;
  isLastInGroup: boolean;
  nextExerciseInGroup: WorkoutExercise | null;
}

export function getSupersetSequenceInfo(
  exercises: WorkoutExercise[],
  exerciseInstanceId: string
): SupersetSequenceInfo {
  const empty: SupersetSequenceInfo = {
    isSuperset: false,
    groupId: null,
    slotLabel: '',
    partnerExercise: null,
    firstExerciseInGroup: null,
    isLastInGroup: false,
    nextExerciseInGroup: null,
  };

  const target = exercises.find((ex) => ex.id === exerciseInstanceId);
  if (!target) return empty;

  const groupBlockMap = new Map<number, number>();
  let nextBlock = 1;
  const blockByExerciseId = new Map<string, number>();

  for (const ex of exercises) {
    if (ex.supersetGroup !== null && ex.supersetGroup !== undefined) {
      let block = groupBlockMap.get(ex.supersetGroup);
      if (block === undefined) {
        block = nextBlock++;
        groupBlockMap.set(ex.supersetGroup, block);
      }
      blockByExerciseId.set(ex.id, block);
    } else {
      blockByExerciseId.set(ex.id, nextBlock++);
    }
  }

  const blockNum = blockByExerciseId.get(target.id) ?? 1;
  if (target.supersetGroup === null || target.supersetGroup === undefined) {
    return {
      ...empty,
      slotLabel: String(blockNum),
    };
  }

  const groupExercises = exercises.filter(
    (ex) => ex.supersetGroup === target.supersetGroup
  );
  const posInGroup = groupExercises.findIndex((ex) => ex.id === target.id);
  const letter = String.fromCharCode(65 + Math.max(0, posInGroup));
  const isLastInGroup = posInGroup >= groupExercises.length - 1;
  const partnerExercise =
    groupExercises.find((ex) => ex.id !== target.id) ?? null;
  const nextExerciseInGroup =
    !isLastInGroup && posInGroup >= 0 ? groupExercises[posInGroup + 1] : null;

  return {
    isSuperset: true,
    groupId: target.supersetGroup,
    slotLabel: `${blockNum}${letter}`,
    partnerExercise,
    firstExerciseInGroup: groupExercises[0] ?? null,
    isLastInGroup,
    nextExerciseInGroup,
  };
}

// ==================== BODY RECOMPOSITION FORMULAS ====================

export function getCurrentBodyWeightKg(measurements: BodyMeasurement[]): number {
  const valid = measurements.filter(
    (m) => Number.isFinite(m.weightKg) && m.weightKg > 0
  );
  if (valid.length === 0) return 0;

  const withTs = valid.filter(
    (m) => typeof m.timestamp === 'number' && Number.isFinite(m.timestamp)
  );
  if (withTs.length > 0) {
    const latest = withTs.reduce((best, cur) =>
      (cur.timestamp || 0) >= (best.timestamp || 0) ? cur : best
    );
    return latest.weightKg;
  }

  return valid[0].weightKg;
}

export function calculateWeeklyWeightMovingAverage(
  measurements: BodyMeasurement[],
  windowDays = 7,
  referenceTimestamp?: number
): {
  currentAvgKg: number | null;
  previousAvgKg: number | null;
  deltaKg: number | null;
  sampleCount: number;
} {
  const valid = measurements.filter(
    (m) => Number.isFinite(m.weightKg) && m.weightKg > 0
  );
  if (valid.length === 0) {
    return {
      currentAvgKg: null,
      previousAvgKg: null,
      deltaKg: null,
      sampleCount: 0,
    };
  }

  const withTs = valid.filter(
    (m) => typeof m.timestamp === 'number' && Number.isFinite(m.timestamp)
  );

  let currItems: BodyMeasurement[];
  let prevItems: BodyMeasurement[];

  if (withTs.length > 0) {
    const refTs =
      referenceTimestamp ??
      Math.max(...withTs.map((m) => m.timestamp as number));
    const dayMs = 86_400_000;
    const currStart = refTs - windowDays * dayMs;
    const prevStart = refTs - 2 * windowDays * dayMs;

    currItems = withTs.filter(
      (m) => (m.timestamp as number) >= currStart && (m.timestamp as number) <= refTs
    );
    prevItems = withTs.filter(
      (m) =>
        (m.timestamp as number) >= prevStart &&
        (m.timestamp as number) < currStart
    );
  } else {
    currItems = valid.slice(0, windowDays);
    prevItems = valid.slice(windowDays, windowDays * 2);
  }

  const round2 = (v: number) => Math.round(v * 100) / 100;
  const currentAvgKg =
    currItems.length > 0
      ? round2(currItems.reduce((acc, m) => acc + m.weightKg, 0) / currItems.length)
      : null;
  const previousAvgKg =
    prevItems.length > 0
      ? round2(prevItems.reduce((acc, m) => acc + m.weightKg, 0) / prevItems.length)
      : null;
  const deltaKg =
    currentAvgKg !== null && previousAvgKg !== null
      ? round2(currentAvgKg - previousAvgKg)
      : null;

  return {
    currentAvgKg,
    previousAvgKg,
    deltaKg,
    sampleCount: currItems.length,
  };
}

export function getPrimaryWaistCm(m?: BodyMeasurement | null): number | null {
  if (!m) return null;
  const candidates = [m.waistMinCm, m.waistUmbilicalCm, m.waistCm];
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      return val;
    }
  }
  return null;
}

export function calculateWaistToHeightRatio(
  waistCm?: number | null,
  heightCm?: number | null
): {
  ratio: number;
  isWithinGoal: boolean;
  status: 'ideal' | 'attention' | 'high';
  label: string;
} | null {
  if (
    typeof waistCm !== 'number' ||
    typeof heightCm !== 'number' ||
    !Number.isFinite(waistCm) ||
    !Number.isFinite(heightCm) ||
    waistCm <= 0 ||
    heightCm <= 0
  ) {
    return null;
  }

  const ratio = Math.round((waistCm / heightCm) * 1000) / 1000;
  const isWithinGoal = ratio < 0.5;
  const status: 'ideal' | 'attention' | 'high' =
    ratio < 0.5 ? 'ideal' : ratio < 0.55 ? 'attention' : 'high';
  const label =
    status === 'ideal'
      ? 'Na meta (< 0,50)'
      : status === 'attention'
      ? 'Atenção (0,50–0,54)'
      : 'Acima da meta (≥ 0,55)';

  return { ratio, isWithinGoal, status, label };
}

export function calculateVTaperIndex(
  shouldersCm?: number | null,
  waistCm?: number | null,
  chestCm?: number | null
): {
  ratio: number;
  basis: 'shoulders' | 'chest';
  label: string;
} | null {
  if (
    typeof waistCm !== 'number' ||
    !Number.isFinite(waistCm) ||
    waistCm <= 0
  ) {
    return null;
  }

  let numerator: number | null = null;
  let basis: 'shoulders' | 'chest' = 'shoulders';

  if (
    typeof shouldersCm === 'number' &&
    Number.isFinite(shouldersCm) &&
    shouldersCm > 0
  ) {
    numerator = shouldersCm;
    basis = 'shoulders';
  } else if (
    typeof chestCm === 'number' &&
    Number.isFinite(chestCm) &&
    chestCm > 0
  ) {
    numerator = chestCm;
    basis = 'chest';
  }

  if (numerator === null) return null;

  const ratio = Math.round((numerator / waistCm) * 100) / 100;
  let label = 'Base (< 1,30)';
  if (ratio >= 1.6) {
    label = 'Áureo / Elite (≥ 1,60)';
  } else if (ratio >= 1.45) {
    label = 'Atlético (1,45–1,59)';
  } else if (ratio >= 1.3) {
    label = 'Em Evolução (1,30–1,44)';
  }

  return { ratio, basis, label };
}

// ==================== PLATES, WARMUP & VOLUME COMPARISONS ====================

export interface PlateResult {
  weight: number;
  countPerSide: number;
  color: string;
  heightPct: number;
}

const AVAILABLE_PLATES = [
  { weight: 25, color: '#E34B37', heightPct: 100 },
  { weight: 20, color: '#008CFF', heightPct: 96 },
  { weight: 15, color: '#F59E0B', heightPct: 86 },
  { weight: 10, color: '#2ACC58', heightPct: 76 },
  { weight: 5, color: '#F2F4F7', heightPct: 62 },
  { weight: 2.5, color: '#4A4A4A', heightPct: 52 },
  { weight: 1.25, color: '#AEB3B7', heightPct: 44 },
];

export function calculatePlates(
  targetWeightKg: number,
  barWeightKg = 20
): {
  plates: PlateResult[];
  achievedWeight: number;
  perSideWeight: number;
} {
  const remainingTotal = Math.max(0, targetWeightKg - barWeightKg);
  let perSide = remainingTotal / 2;
  const result: PlateResult[] = [];

  for (const p of AVAILABLE_PLATES) {
    const count = Math.floor((perSide + 0.001) / p.weight);
    if (count > 0) {
      result.push({
        weight: p.weight,
        countPerSide: count,
        color: p.color,
        heightPct: p.heightPct,
      });
      perSide -= count * p.weight;
    }
  }

  const achievedPerSide = result.reduce(
    (acc, r) => acc + r.weight * r.countPerSide,
    0
  );
  return {
    plates: result,
    achievedWeight: barWeightKg + achievedPerSide * 2,
    perSideWeight: achievedPerSide,
  };
}

export function generateWarmupSets(
  workingWeightKg: number,
  barWeightKg = 20
): Array<{
  weightKg: number;
  reps: number;
  pct: number;
  label: string;
}> {
  const roundTo2_5 = (v: number) =>
    Math.max(barWeightKg, Math.round(v / 2.5) * 2.5);
  if (workingWeightKg <= barWeightKg) {
    return [
      {
        weightKg: barWeightKg,
        reps: 10,
        pct: 50,
        label: 'Barra Vazia (50%)',
      },
    ];
  }
  return [
    {
      weightKg: barWeightKg,
      reps: 10,
      pct: Math.round((barWeightKg / workingWeightKg) * 100),
      label: 'Aquecimento Articular (Barra)',
    },
    {
      weightKg: roundTo2_5(workingWeightKg * 0.5),
      reps: 8,
      pct: 50,
      label: 'Série de Aproximação 1 (50%)',
    },
    {
      weightKg: roundTo2_5(workingWeightKg * 0.7),
      reps: 5,
      pct: 70,
      label: 'Série de Aproximação 2 (70%)',
    },
    {
      weightKg: roundTo2_5(workingWeightKg * 0.85),
      reps: 3,
      pct: 85,
      label: 'Aclimatização de Carga (85%)',
    },
  ];
}

export interface VolumeComparison {
  name: string;
  article: string;
  weightKg: number;
  asset: string;
  description: string;
}

export const VOLUME_COMPARISONS: VolumeComparison[] = [
  { name: 'Moto Esportiva', article: 'uma', weightKg: 250, asset: '/assets/volume/motorcycle.png', description: 'O peso de uma motocicleta esportiva!' },
  { name: 'Grande Tubarão Branco', article: 'um', weightKg: 1100, asset: '/assets/volume/shark.png', description: 'O peso de um tubarão branco adulto!' },
  { name: 'Carro Esportivo', article: 'um', weightKg: 1500, asset: '/assets/volume/car.png', description: 'Você levantou um carro inteiro hoje!' },
  { name: 'Caminhonete Pickup', article: 'uma', weightKg: 2500, asset: '/assets/volume/pickuptruck.png', description: 'O equivalente a uma picape pesada!' },
  { name: 'Van de Carga', article: 'uma', weightKg: 3500, asset: '/assets/volume/van.png', description: 'O peso de uma van comercial lotada!' },
  { name: 'Helicóptero', article: 'um', weightKg: 4800, asset: '/assets/volume/helicopter.png', description: 'O peso de um helicóptero de resgate!' },
  { name: 'Elefante Africano', article: 'um', weightKg: 6000, asset: '/assets/volume/elephant.png', description: 'O equivalente a um elefante africano!' },
  { name: 'Tiranossauro Rex', article: 'um', weightKg: 8000, asset: '/assets/volume/trex.png', description: 'Você levantou o peso de um T-Rex!' },
  { name: 'Caminhão Pesado', article: 'um', weightKg: 11000, asset: '/assets/volume/truck.png', description: 'O equivalente a um caminhão de carga!' },
  { name: 'Ônibus Urbano', article: 'um', weightKg: 14000, asset: '/assets/volume/bus.png', description: 'O peso de um ônibus inteiro!' },
  { name: 'Iate de Luxo', article: 'um', weightKg: 20000, asset: '/assets/volume/yacht.png', description: 'O equivalente a um iate de luxo!' },
  { name: 'Caça Supersônico', article: 'um', weightKg: 28000, asset: '/assets/volume/jet.png', description: 'O peso de um jato militar!' },
  { name: 'Avião Comercial', article: 'um', weightKg: 45000, asset: '/assets/volume/airplane.png', description: 'O peso de um avião comercial!' },
];

export function getVolumeComparison(volumeKg: number): VolumeComparison {
  let chosen = VOLUME_COMPARISONS[0];
  for (const item of VOLUME_COMPARISONS) {
    if (volumeKg >= item.weightKg * 0.7) {
      chosen = item;
    }
  }
  return chosen;
}

const MUSCLE_HEATMAP_KEY: Record<string, string> = {
  chest: 'chest',
  lats: 'lats',
  upper_back: 'upperback',
  lower_back: 'lowerback',
  back: 'upperback',
  shoulders: 'shoulders',
  biceps: 'biceps',
  triceps: 'triceps',
  forearms: 'forearms',
  quadriceps: 'quadriceps',
  hamstrings: 'hamstrings',
  glutes: 'glutes',
  calves: 'calves',
  abdominals: 'abdominals',
  traps: 'traps',
  abductors: 'abductors',
  adductors: 'adductors',
  neck: 'neck',
};

export function normalizeMuscleKeyForAsset(muscle: string): string {
  return MUSCLE_HEATMAP_KEY[muscle] || muscle;
}
