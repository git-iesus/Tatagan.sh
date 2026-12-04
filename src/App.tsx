import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Home,
  Dumbbell,
  Library,
  User,
  Calendar,
  Plus,
  Play,
  Check,
  Heart,
  MessageCircle,
  Share2,
  ChevronDown,
  ChevronUp,
  Trash2,
  Pencil,
  Volume2,
  Sun,
  Moon,
  FolderPlus,
  Download,
  Scale,
  Edit3,
  Flame,
  TrendingUp,
  Cloud,
  LogOut,
  GripVertical,
  Timer,
  CheckCircle2,
  RefreshCw,
  WifiOff,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import exercisesRaw from './data/exercises.json';
import {
  Exercise,
  CompletedWorkout,
  PostWorkoutCheckIn,
  RestTimerMode,
  Routine,
  WorkoutExercise,
  WorkoutSet,
  BodyMeasurement,
  UserProfile,
} from './types';
import {
  DEFAULT_REST_SECONDS,
  INITIAL_ROUTINES,
  INITIAL_WORKOUT_HISTORY,
  INITIAL_MEASUREMENTS,
  INITIAL_USER_PROFILE,
} from './data/initialData';
import {
  MUSCLE_LABELS,
  EQUIPMENT_LABELS,
  calculateExercisesVolume,
  calculateExercisesCompletedSets,
  computeMuscleDistributionFromExercises,
  countSessionPRs,
  formatWeightLabel,
  getCurrentBodyWeightKg,
  getHistoricalBestWeight,
  getSupersetSequenceInfo,
  getVolumeComparison,
  isAssistedExerciseMeta,
  isWorkingSetPR,
  formatDuration,
  formatTimerMMSS,
  rirToRpe,
  type GhostSetReference,
} from './utils/fitness';
import {
  playHevySound,
  HevySoundName,
  TIMER_SOUND_OPTIONS,
} from './utils/sound';
import { useDragReorder, moveItem } from './hooks/useDragReorder';
import { useRestTimer } from './hooks/useRestTimer';
import { useSupabaseSync, type SyncState } from './hooks/useSupabaseSync';
import { TataganLogo } from './components/TataganLogo';
import { MuscleHeatmap } from './components/MuscleHeatmap';
import { PlateCalculatorModal } from './components/PlateCalculatorModal';
import { ExerciseDetailModal } from './components/ExerciseDetailModal';
import { ExercisePickerModal } from './components/ExercisePickerModal';
import { WorkoutSummaryModal } from './components/WorkoutSummaryModal';
import { AuthModal } from './components/AuthModal';
import { AuthScreen } from './components/AuthScreen';
import {
  ActiveWorkoutSheet,
  type LiveWorkoutState,
} from './components/ActiveWorkoutSheet';
import { RoutineBuilderModal } from './components/RoutineBuilderModal';
import { RestTimerPill } from './components/RestTimerPill';
import { IsometricTimerModal } from './components/IsometricTimerModal';
import { ReplaceExerciseModal } from './components/ReplaceExerciseModal';
import { PostWorkoutCheckInModal } from './components/PostWorkoutCheckInModal';

type NavTab = 'feed' | 'workout' | 'week' | 'exercises' | 'profile';

const STORAGE_KEYS = {
  workouts: 'tatagan_workouts_v3',
  routines: 'tatagan_routines_v3',
  customExercises: 'tatagan_custom_exercises_v3',
  measurements: 'tatagan_measurements_v3',
  userProfile: 'tatagan_user_profile_v3',
  weekStartsOn: 'tatagan_week_starts_on_v3',
  activeWorkout: 'tatagan_active_workout_v3',
  timerSound: 'tatagan_timer_sound_v3',
  restTimerMode: 'tatagan_rest_timer_mode_v3',
  theme: 'tatagan_theme_v3',
  authSession: 'tatagan_auth_session_v3',
};

const MAJOR_MUSCLE_GROUPS: string[] = [
  'chest',
  'lats',
  'upper_back',
  'shoulders',
  'biceps',
  'triceps',
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
  'abdominals',
];

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('workout');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (
      (localStorage.getItem(STORAGE_KEYS.theme) as 'dark' | 'light') || 'dark'
    );
  });
  const [timerSound, setTimerSound] = useState<HevySoundName>(() => {
    return (
      (localStorage.getItem(STORAGE_KEYS.timerSound) as HevySoundName) ||
      'boxing_bell'
    );
  });
  const [restTimerMode, setRestTimerMode] = useState<RestTimerMode>(() => {
    return localStorage.getItem(STORAGE_KEYS.restTimerMode) === 'passive'
      ? 'passive'
      : 'active';
  });

  // Week Start Preference: 0 = Domingo, 1 = Segunda-feira
  const [weekStartsOn, setWeekStartsOn] = useState<0 | 1>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.weekStartsOn);
    return saved === '0' ? 0 : 1;
  });

  const [showAuthModal, setShowAuthModal] = useState(false);

  // User Profile State
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.userProfile);
    return saved ? JSON.parse(saved) : INITIAL_USER_PROFILE;
  });
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftDisplayName, setDraftDisplayName] = useState(
    userProfile.displayName
  );
  const [draftUsername, setDraftUsername] = useState(userProfile.username);

  // Persistent Data (Workouts start at 0 / empty array)
  const [customExercises, setCustomExercises] = useState<Exercise[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.customExercises);
    return saved ? JSON.parse(saved) : [];
  });

  const [workouts, setWorkouts] = useState<CompletedWorkout[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.workouts);
    return saved ? JSON.parse(saved) : INITIAL_WORKOUT_HISTORY;
  });

  const [routines, setRoutines] = useState<Routine[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.routines);
    return saved ? JSON.parse(saved) : INITIAL_ROUTINES;
  });

  const [measurements, setMeasurements] = useState<BodyMeasurement[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.measurements);
    return saved ? JSON.parse(saved) : INITIAL_MEASUREMENTS;
  });

  // Active Live Workout State
  const [activeWorkout, setActiveWorkout] = useState<LiveWorkoutState | null>(
    () => {
      const saved = localStorage.getItem(STORAGE_KEYS.activeWorkout);
      return saved ? JSON.parse(saved) : null;
    }
  );
  const [workoutSheetExpanded, setWorkoutSheetExpanded] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Rest Timer (timestamp-based) & Isometric / Replace / Check-in Modals
  const restTimer = useRestTimer({ mode: restTimerMode, sound: timerSound });
  const [workoutFeedbackToast, setWorkoutFeedbackToast] = useState<string | null>(
    null
  );
  const [showIsometricModal, setShowIsometricModal] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<{
    exerciseInstance: WorkoutExercise;
    meta: Exercise;
  } | null>(null);
  const [pendingCheckInWorkout, setPendingCheckInWorkout] =
    useState<CompletedWorkout | null>(null);

  // Modals State
  const [inspectExercise, setInspectExercise] = useState<Exercise | null>(null);
  const [pickerTarget, setPickerTarget] = useState<'active' | 'routine' | null>(
    null
  );
  const [plateCalcTarget, setPlateCalcTarget] = useState<{
    exerciseInstanceId: string;
    initialWeight: number;
  } | null>(null);
  const [completedSummary, setCompletedSummary] =
    useState<CompletedWorkout | null>(null);

  // Routine Builder / Editor Modal State
  const [buildingRoutine, setBuildingRoutine] = useState<Routine | null>(null);
  const [isEditingExistingRoutine, setIsEditingExistingRoutine] =
    useState<boolean>(false);

  // Routine Drag & Drop Reordering Hook (Pointer-based, mobile touch + desktop mouse)
  const routineScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const routineExerciseIds = useMemo(
    () => buildingRoutine?.exercises.map((e) => e.id) || [],
    [buildingRoutine?.exercises]
  );
  const handleMoveRoutineExercise = useCallback(
    (fromIndex: number, toIndex: number) => {
      setBuildingRoutine((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          exercises: moveItem(prev.exercises, fromIndex, toIndex),
        };
      });
    },
    []
  );
  const {
    draggingId: routineDraggingId,
    registerItem: registerRoutineItem,
    getHandleProps: getRoutineHandleProps,
  } = useDragReorder(
    routineExerciseIds,
    handleMoveRoutineExercise,
    routineScrollContainerRef
  );

  // Main Workout Tab - Routine Cards Drag & Drop Reordering Hook
  const mainScrollContainerRef = useRef<HTMLElement | null>(null);
  const routineListIds = useMemo(
    () => routines.map((r) => r.id),
    [routines]
  );
  const handleMoveRoutineCard = useCallback(
    (fromIndex: number, toIndex: number) => {
      setRoutines((prev) => moveItem(prev, fromIndex, toIndex));
    },
    []
  );
  const {
    draggingId: routineCardDraggingId,
    registerItem: registerRoutineCard,
    getHandleProps: getRoutineCardHandleProps,
  } = useDragReorder(
    routineListIds,
    handleMoveRoutineCard,
    mainScrollContainerRef
  );

  // Exercise Catalog Search State (Exercises Tab)
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogMuscle, setCatalogMuscle] = useState('all');
  const [catalogEquipment, setCatalogEquipment] = useState('all');

  // Feed Comment Input State
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>(
    {}
  );

  // Body Measurement Quick Input
  const [newWeightKg, setNewWeightKg] = useState('');
  const [newBodyFat, setNewBodyFat] = useState('');

  // Combine 434 official exercises + user custom exercises
  const allExercises = useMemo<Exercise[]>(() => {
    return [...customExercises, ...(exercisesRaw as Exercise[])];
  }, [customExercises]);

  const exerciseMap = useMemo<Record<string, Exercise>>(() => {
    const map: Record<string, Exercise> = {};
    allExercises.forEach((ex: Exercise) => {
      map[ex.id] = ex;
    });
    return map;
  }, [allExercises]);

  const currentBodyWeightKg = useMemo(
    () => getCurrentBodyWeightKg(measurements),
    [measurements]
  );

  // Persist to LocalStorage
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.timerSound, timerSound);
  }, [timerSound]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.restTimerMode, restTimerMode);
  }, [restTimerMode]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.weekStartsOn, String(weekStartsOn));
  }, [weekStartsOn]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.userProfile, JSON.stringify(userProfile));
  }, [userProfile]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.workouts, JSON.stringify(workouts));
  }, [workouts]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.routines, JSON.stringify(routines));
  }, [routines]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.customExercises,
      JSON.stringify(customExercises)
    );
  }, [customExercises]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.measurements,
      JSON.stringify(measurements)
    );
  }, [measurements]);

  useEffect(() => {
    if (activeWorkout) {
      localStorage.setItem(
        STORAGE_KEYS.activeWorkout,
        JSON.stringify(activeWorkout)
      );
    } else {
      localStorage.removeItem(STORAGE_KEYS.activeWorkout);
    }
  }, [activeWorkout]);

  // ==================== SUPABASE REALTIME CLOUD SYNC ====================
  const syncState = useMemo<SyncState>(
    () => ({
      routines,
      workouts,
      customExercises,
      measurements,
      settings: {
        userProfile,
        weekStartsOn,
        timerSound,
        theme,
        restTimerMode,
      },
    }),
    [
      routines,
      workouts,
      customExercises,
      measurements,
      userProfile,
      weekStartsOn,
      timerSound,
      theme,
      restTimerMode,
    ]
  );

  const {
    configured: isCloudConfigured,
    user: authUser,
    authReady,
    status: syncStatus,
    lastSyncedAt,
    lastError,
    signIn: handleSupabaseLogin,
    signUp: handleSupabaseRegister,
    signOut: handleSupabaseLogout,
    requestPasswordReset: handleSupabaseResetPassword,
    syncNow: handleForceSync,
    pushToCloud: handlePushToCloud,
    pullFromCloud: handlePullFromCloud,
  } = useSupabaseSync({
    state: syncState,
    seedState: {
      routines: INITIAL_ROUTINES,
      workouts: INITIAL_WORKOUT_HISTORY,
      customExercises: [],
      measurements: INITIAL_MEASUREMENTS,
      settings: {
        userProfile: INITIAL_USER_PROFILE,
        weekStartsOn: 1,
        timerSound: 'boxing_bell',
        theme: 'dark',
        restTimerMode: 'active',
      },
    },
    applyRemoteState: useCallback((next) => {
      setRoutines(next.routines);
      setWorkouts(next.workouts);
      setCustomExercises(next.customExercises);
      setMeasurements(next.measurements);
      if (next.settings) {
        if (next.settings.userProfile) setUserProfile(next.settings.userProfile);
        if (next.settings.weekStartsOn !== undefined)
          setWeekStartsOn(next.settings.weekStartsOn);
        if (next.settings.timerSound) setTimerSound(next.settings.timerSound);
        if (next.settings.theme) setTheme(next.settings.theme);
        if (next.settings.restTimerMode)
          setRestTimerMode(next.settings.restTimerMode);
      }
    }, []),
    resetLocalData: useCallback(() => {
      setRoutines(INITIAL_ROUTINES);
      setWorkouts(INITIAL_WORKOUT_HISTORY);
      setCustomExercises([]);
      setMeasurements(INITIAL_MEASUREMENTS);
      setUserProfile(INITIAL_USER_PROFILE);
      setWeekStartsOn(1);
      setTimerSound('boxing_bell');
      setRestTimerMode('active');
    }, []),
  });

  // Live Workout Elapsed Timer
  useEffect(() => {
    if (!activeWorkout) {
      setElapsedSeconds(0);
      return;
    }
    const updateElapsed = () => {
      const diff = Math.max(
        0,
        Math.floor((Date.now() - activeWorkout.startTime) / 1000)
      );
      setElapsedSeconds(diff);
    };
    updateElapsed();
    const interval = window.setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [activeWorkout]);

  // Helper to get user initials
  const getUserInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase() || 'TT';
  };

  const showSessionToast = useCallback((msg: string) => {
    setWorkoutFeedbackToast(msg);
    window.setTimeout(() => {
      setWorkoutFeedbackToast((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  // Start an empty workout or from a routine
  const startWorkout = (routine?: Routine) => {
    const clonedExercises: WorkoutExercise[] = routine
      ? routine.exercises.map((re: WorkoutExercise, idx: number) => ({
          ...re,
          id: `live-ex-${Date.now()}-${idx}`,
          restTimerSeconds: re.restTimerSeconds || DEFAULT_REST_SECONDS,
          isAssisted:
            re.isAssisted ?? isAssistedExerciseMeta(exerciseMap[re.exerciseId]),
          sets: re.sets.map((s: WorkoutSet, sIdx: number) => ({
            ...s,
            id: `live-set-${Date.now()}-${idx}-${sIdx}`,
            completed: false,
          })),
        }))
      : [];

    const session: LiveWorkoutState = {
      id: `session-${Date.now()}`,
      title: routine ? routine.title : 'Treino Livre Tatagan.sh',
      startTime: Date.now(),
      exercises: clonedExercises,
    };
    restTimer.skipRest();
    setActiveWorkout(session);
    setWorkoutSheetExpanded(true);
    playHevySound('set_complete_low');
  };

  const addExerciseToActiveWorkout = (exercise: Exercise) => {
    const isAssisted = isAssistedExerciseMeta(exercise);
    const hasHistory = workouts.some((w) =>
      w.exercises.some(
        (we) =>
          we.exerciseId === exercise.id &&
          we.sets.some((s) => s.completed && s.type !== 'warmup')
      )
    );

    const defaultSets: WorkoutSet[] = [0, 1, 2].map((i) => ({
      id: `set-${Date.now()}-${i + 1}`,
      type: 'normal',
      weightKg: hasHistory ? null : isAssisted ? -20 : 40,
      reps: hasHistory ? null : 10,
      rir: null,
      rpe: null,
      completed: false,
    }));

    const newEntry: WorkoutExercise = {
      id: `live-ex-${Date.now()}`,
      exerciseId: exercise.id,
      notes: '',
      restTimerSeconds: DEFAULT_REST_SECONDS, // Default 60s (01:00)
      supersetGroup: null,
      isAssisted,
      sets: defaultSets,
    };

    if (!activeWorkout) {
      setActiveWorkout({
        id: `session-${Date.now()}`,
        title: `Treino de ${MUSCLE_LABELS[exercise.muscle_group] || 'Força'}`,
        startTime: Date.now(),
        exercises: [newEntry],
      });
      setWorkoutSheetExpanded(true);
      return;
    }

    setActiveWorkout({
      ...activeWorkout,
      exercises: [...activeWorkout.exercises, newEntry],
    });
  };

  const handleToggleSetComplete = (
    exInstance: WorkoutExercise,
    setItem: WorkoutSet,
    ghost: GhostSetReference | null
  ) => {
    const nextCompleted = !setItem.completed;
    const isAssisted = Boolean(exInstance.isAssisted);

    let resolvedWeight = setItem.weightKg;
    let resolvedReps = setItem.reps;
    let resolvedRir = setItem.rir;
    let resolvedRpe = setItem.rpe;

    if (nextCompleted && ghost) {
      if (
        resolvedWeight === null ||
        resolvedWeight === undefined ||
        (!isAssisted &&
          resolvedWeight === 0 &&
          ghost.weightKg !== null &&
          ghost.weightKg > 0)
      ) {
        resolvedWeight = ghost.weightKg;
      }
      if (resolvedReps === null || resolvedReps === undefined || resolvedReps === 0) {
        resolvedReps = ghost.reps;
      }
      if (resolvedRir == null && ghost.rir != null) {
        resolvedRir = ghost.rir;
        resolvedRpe = rirToRpe(ghost.rir);
      }
    }

    setActiveWorkout((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) => {
          if (ex.id !== exInstance.id) return ex;
          return {
            ...ex,
            sets: ex.sets.map((s) =>
              s.id === setItem.id
                ? {
                    ...s,
                    weightKg: resolvedWeight,
                    reps: resolvedReps,
                    rir: resolvedRir,
                    rpe: resolvedRpe,
                    completed: nextCompleted,
                  }
                : s
            ),
          };
        }),
      };
    });

    if (nextCompleted) {
      const updatedSet: WorkoutSet = {
        ...setItem,
        weightKg: resolvedWeight,
        reps: resolvedReps,
        completed: true,
      };
      if (setItem.type === 'warmup') {
        playHevySound('set_complete_low');
      } else {
        const historicalBest = getHistoricalBestWeight(
          workouts,
          exInstance.exerciseId,
          isAssisted
        );
        if (isWorkingSetPR(updatedSet, historicalBest, isAssisted)) {
          playHevySound('livepr_normal');
        } else {
          playHevySound('set_complete_high');
        }
      }

      const exercisesSnapshot = activeWorkout?.exercises || [];
      const supersetInfo = getSupersetSequenceInfo(
        exercisesSnapshot,
        exInstance.id
      );
      const meta = exerciseMap[exInstance.exerciseId];
      const targetRest = exInstance.restTimerSeconds || DEFAULT_REST_SECONDS;

      if (
        supersetInfo.isSuperset &&
        !supersetInfo.isLastInGroup &&
        supersetInfo.nextExerciseInGroup
      ) {
        const partnerMeta =
          exerciseMap[supersetInfo.nextExerciseInGroup.exerciseId];
        restTimer.startRest(15, {
          label: `Biset ${supersetInfo.slotLabel} → ${partnerMeta?.title || 'Próximo'}`,
          nextHint: `Ir direto para ${partnerMeta?.title || '4B'}`,
          isTransition: true,
          targetExerciseId: supersetInfo.nextExerciseInGroup.id,
        });
      } else if (
        supersetInfo.isSuperset &&
        supersetInfo.isLastInGroup &&
        supersetInfo.firstExerciseInGroup
      ) {
        const firstMeta =
          exerciseMap[supersetInfo.firstExerciseInGroup.exerciseId];
        restTimer.startRest(targetRest, {
          label: `Descanso Biset (${meta?.title || supersetInfo.slotLabel})`,
          nextHint: `Próxima rodada: ${firstMeta?.title || '4A'}`,
          targetExerciseId: supersetInfo.firstExerciseInGroup.id,
        });
      } else {
        restTimer.startRest(targetRest, {
          label: meta?.title || 'Descanso',
        });
      }
    }
  };

  // Exclusão de Exercício Restrita à Sessão de Treino Ativa (Desvinculada do Template)
  const handleRemoveExerciseFromActiveSession = (exInstance: WorkoutExercise) => {
    if (!activeWorkout) return;
    const meta = exerciseMap[exInstance.exerciseId];
    const exName = meta?.title || 'Exercício';

    setActiveWorkout({
      ...activeWorkout,
      exercises: activeWorkout.exercises.filter((item) => item.id !== exInstance.id),
    });

    showSessionToast(
      `"${exName}" removido desta sessão. Sua rotina padrão não foi alterada.`
    );
  };

  // Substituição em 1 toque restrita à Sessão Ativa (Rotina padrão intacta)
  const handleReplaceExerciseInActiveSession = (
    exerciseInstanceId: string,
    replacement: Exercise
  ) => {
    setActiveWorkout((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map((item) => {
          if (item.id !== exerciseInstanceId) return item;
          return {
            ...item,
            exerciseId: replacement.id,
            isAssisted: isAssistedExerciseMeta(replacement),
            sets: item.sets.map((s) => ({ ...s, completed: false })),
          };
        }),
      };
    });

    showSessionToast(
      `Substituído por "${replacement.title}" apenas nesta sessão. Rotina padrão intacta.`
    );
  };

  const handleInjectWarmupSets = (
    exerciseInstanceId: string,
    warmups: { weightKg: number; reps: number }[]
  ) => {
    if (!activeWorkout) return;
    setActiveWorkout({
      ...activeWorkout,
      exercises: activeWorkout.exercises.map((ex: WorkoutExercise) => {
        if (ex.id !== exerciseInstanceId) return ex;
        const warmupSetObjects: WorkoutSet[] = warmups.map((w, idx) => ({
          id: `warmup-${Date.now()}-${idx}`,
          type: 'warmup',
          weightKg: w.weightKg,
          reps: w.reps,
          rpe: null,
          rir: null,
          completed: false,
        }));
        return {
          ...ex,
          sets: [...warmupSetObjects, ...ex.sets],
        };
      }),
    });
  };

  const handleFinishWorkout = () => {
    if (!activeWorkout) return;
    const completedSetsCount = calculateExercisesCompletedSets(
      activeWorkout.exercises
    );
    if (completedSetsCount === 0) {
      alert(
        'Marque pelo menos 1 série efetiva como concluída (✓) antes de finalizar o treino!'
      );
      return;
    }

    const prs = countSessionPRs(activeWorkout.exercises, workouts);
    const now = Date.now();
    const formattedDate = new Date(now).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

    const totalVolume = calculateExercisesVolume(
      activeWorkout.exercises,
      currentBodyWeightKg
    );
    const finalized: CompletedWorkout = {
      id: activeWorkout.id,
      title: activeWorkout.title,
      date: formattedDate,
      timestamp: now,
      durationSeconds: Math.max(60, elapsedSeconds),
      volumeKg: totalVolume,
      totalSets: completedSetsCount,
      prCount: prs,
      likes: 0,
      likedByMe: false,
      comments: [],
      user: {
        username: userProfile.username,
        displayName: userProfile.displayName,
        avatar: getUserInitials(userProfile.displayName),
        isPro: true,
        gymName: 'Tatagan.sh',
      },
      exercises: activeWorkout.exercises,
    };

    setWorkouts((prev) => [finalized, ...prev]);
    setActiveWorkout(null);
    restTimer.skipRest();
    setPendingCheckInWorkout(finalized);
    setActiveTab('feed');
  };

  const handleSavePostWorkoutCheckIn = (checkIn: PostWorkoutCheckIn) => {
    if (!pendingCheckInWorkout) return;
    const updated: CompletedWorkout = {
      ...pendingCheckInWorkout,
      checkIn,
    };
    setWorkouts((prev) =>
      prev.map((w) => (w.id === updated.id ? updated : w))
    );
    setPendingCheckInWorkout(null);
    setCompletedSummary(updated);
  };

  const handleSkipPostWorkoutCheckIn = () => {
    if (!pendingCheckInWorkout) return;
    const summaryTarget = pendingCheckInWorkout;
    setPendingCheckInWorkout(null);
    setCompletedSummary(summaryTarget);
  };

  // Delete a workout post from history
  const handleDeleteWorkoutPost = (workoutId: string) => {
    setWorkouts((prev) => prev.filter((w) => w.id !== workoutId));
  };

  // Open Routine Modal in Edit Mode (deep clone so cancel doesn't mutate)
  const handleOpenEditRoutine = (routine: Routine) => {
    const cloned: Routine = JSON.parse(JSON.stringify(routine));
    // Ensure every exercise has restTimerSeconds (defaulting to 60s)
    cloned.exercises = cloned.exercises.map((ex) => ({
      ...ex,
      restTimerSeconds: ex.restTimerSeconds || DEFAULT_REST_SECONDS,
    }));
    setIsEditingExistingRoutine(true);
    setBuildingRoutine(cloned);
  };

  // Open Routine Modal in Create Mode
  const handleOpenCreateRoutine = () => {
    setIsEditingExistingRoutine(false);
    setBuildingRoutine({
      id: `routine-${Date.now()}`,
      title: 'Nova Rotina Hipertrofia',
      folderId: 'folder-ppl',
      notes: '',
      lastPerformed: 'Criada no Tatagan.sh',
      exercises: [],
    });
  };

  // Save Routine (either updates existing routine in-place preserving `id`, or adds new routine)
  const handleSaveBuildingRoutine = () => {
    if (!buildingRoutine) return;
    if (!buildingRoutine.title.trim()) {
      alert('Informe um nome para a rotina!');
      return;
    }
    if (buildingRoutine.exercises.length === 0) {
      alert('Adicione pelo menos 1 exercício à rotina!');
      return;
    }

    if (isEditingExistingRoutine) {
      setRoutines((prev) =>
        prev.map((r) => (r.id === buildingRoutine.id ? buildingRoutine : r))
      );
    } else {
      setRoutines((prev) => [buildingRoutine, ...prev]);
    }

    setBuildingRoutine(null);
    setIsEditingExistingRoutine(false);
  };

  // Filtered Exercises for the Exercises Tab
  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return allExercises.filter((ex: Exercise) => {
      if (catalogMuscle !== 'all' && ex.muscle_group !== catalogMuscle)
        return false;
      if (catalogEquipment !== 'all' && ex.equipment !== catalogEquipment)
        return false;
      if (!q) return true;
      return (
        ex.title.toLowerCase().includes(q) ||
        ex.title_en.toLowerCase().includes(q) ||
        (MUSCLE_LABELS[ex.muscle_group] || '').toLowerCase().includes(q)
      );
    });
  }, [allExercises, catalogSearch, catalogMuscle, catalogEquipment]);

  // Factual Lifetime Profile Statistics (Starts at 0!)
  const lifetimeStats = useMemo(() => {
    const totalVolume = workouts.reduce(
      (acc: number, w: CompletedWorkout) =>
        acc +
        (w.exercises.length > 0
          ? calculateExercisesVolume(w.exercises, currentBodyWeightKg)
          : w.volumeKg),
      0
    );
    const totalSets = workouts.reduce(
      (acc: number, w: CompletedWorkout) =>
        acc +
        (w.exercises.length > 0
          ? calculateExercisesCompletedSets(w.exercises)
          : w.totalSets),
      0
    );
    const allWorkoutExercises = workouts.flatMap(
      (w: CompletedWorkout) => w.exercises
    );
    const muscleCounts = computeMuscleDistributionFromExercises(
      allWorkoutExercises,
      exerciseMap
    );
    const equivalence =
      totalVolume > 0 ? getVolumeComparison(totalVolume) : null;
    return {
      totalVolume,
      totalSets,
      muscleCounts,
      equivalence,
    };
  }, [workouts, exerciseMap, currentBodyWeightKg]);

  // ==================== WEEK TAB ANALYTICS ====================
  const weeklyReport = useMemo(() => {
    const now = new Date();
    const currentDay = now.getDay();
    const diffToStart = (currentDay - weekStartsOn + 7) % 7;

    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - diffToStart);
    startOfWeek.setHours(0, 0, 0, 0);

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    const weekWorkouts = workouts.filter((w) => {
      const ts = w.timestamp || 0;
      return ts >= startOfWeek.getTime() && ts <= endOfWeek.getTime();
    });

    const weekVolume = weekWorkouts.reduce(
      (acc, w) =>
        acc +
        (w.exercises.length > 0
          ? calculateExercisesVolume(w.exercises, currentBodyWeightKg)
          : w.volumeKg),
      0
    );
    const weekSets = weekWorkouts.reduce(
      (acc, w) =>
        acc +
        (w.exercises.length > 0
          ? calculateExercisesCompletedSets(w.exercises)
          : w.totalSets),
      0
    );
    const weekDuration = weekWorkouts.reduce(
      (acc, w) => acc + w.durationSeconds,
      0
    );
    const weekPRs = weekWorkouts.reduce((acc, w) => acc + w.prCount, 0);

    const weekExercises = weekWorkouts.flatMap((w) => w.exercises);
    const weekMuscleCounts = computeMuscleDistributionFromExercises(
      weekExercises,
      exerciseMap
    );

    const weekMuscleVolume: Record<string, number> = {};
    weekExercises.forEach((ex) => {
      const meta = exerciseMap[ex.exerciseId];
      if (!meta) return;
      const m = meta.muscle_group;
      const v = calculateExercisesVolume([ex], currentBodyWeightKg);
      weekMuscleVolume[m] = (weekMuscleVolume[m] || 0) + v;
    });

    const dayLabelsSun = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      const dayStart = new Date(d);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(d);
      dayEnd.setHours(23, 59, 59, 999);

      const dayWorkouts = weekWorkouts.filter(
        (w) =>
          (w.timestamp || 0) >= dayStart.getTime() &&
          (w.timestamp || 0) <= dayEnd.getTime()
      );
      const dayVol = dayWorkouts.reduce(
        (acc, w) =>
          acc +
          (w.exercises.length > 0
            ? calculateExercisesVolume(w.exercises, currentBodyWeightKg)
            : w.volumeKg),
        0
      );
      const isToday = d.toDateString() === now.toDateString();

      return {
        label: dayLabelsSun[d.getDay()],
        dateNum: d.getDate(),
        workoutsCount: dayWorkouts.length,
        volumeKg: dayVol,
        isToday,
      };
    });

    const untrainedMuscles = MAJOR_MUSCLE_GROUPS.filter(
      (m) => !weekMuscleCounts[m] || weekMuscleCounts[m] === 0
    );

    const rangeLabel = `${startOfWeek.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
    })} — ${endOfWeek.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
    })}`;

    return {
      rangeLabel,
      weekWorkouts,
      weekVolume,
      weekSets,
      weekDuration,
      weekPRs,
      weekMuscleCounts,
      weekMuscleVolume,
      days,
      untrainedMuscles,
      equivalence: weekVolume > 0 ? getVolumeComparison(weekVolume) : null,
    };
  }, [workouts, weekStartsOn, exerciseMap, currentBodyWeightKg]);

  // ==================== AUTH GATE & MANDATORY LOGIN ====================
  // Enquanto o Supabase inicializa a sessão salva no dispositivo
  if (!authReady) {
    return (
      <div
        className="hevy-viewport-wrapper"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#000000',
          minHeight: '100vh',
          color: '#FFFFFF',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <TataganLogo theme="dark" size={38} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Loader2
              size={18}
              color="var(--hevy-blue)"
              style={{ animation: 'spin 1s linear infinite' }}
            />
            <span
              style={{
                fontSize: 14,
                color: 'var(--hevy-text-secondary)',
                fontWeight: 500,
              }}
            >
              Carregando Tatagan.sh...
            </span>
          </div>
        </div>
      </div>
    );
  }

  // OBRIGATÓRIO: O usuário não entra nem visualiza o app sem estar logado
  if (!authUser) {
    return (
      <AuthScreen
        onLogin={handleSupabaseLogin}
        onRegister={handleSupabaseRegister}
        onRequestPasswordReset={handleSupabaseResetPassword}
        theme={theme}
      />
    );
  }

  return (
    <div className="hevy-viewport-wrapper">
      <div className="hevy-mobile-shell">
        {/* TOP HEADER */}
        <header className="hevy-header">
          <TataganLogo theme={theme} size={25} />

          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            {/* Google Sheets-Style Auto-Save Status Pill */}
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              title={
                syncStatus === 'syncing'
                  ? 'Salvando alterações na nuvem...'
                  : syncStatus === 'offline'
                  ? 'Modo Off-line: todas as alterações salvas neste aparelho'
                  : syncStatus === 'error'
                  ? `Erro ao salvar: ${lastError || 'Toque para detalhes'}`
                  : lastSyncedAt
                  ? `Todas as alterações salvas na nuvem (${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                  : 'Todas as alterações salvas na nuvem'
              }
              style={{
                border: '1px solid var(--hevy-border)',
                background: 'var(--hevy-elevated)',
                borderRadius: 20,
                height: 32,
                padding: '0 10px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 11,
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                userSelect: 'none',
              }}
            >
              {syncStatus === 'syncing' ? (
                <>
                  <RefreshCw
                    size={12}
                    color="var(--hevy-blue)"
                    style={{ animation: 'spin 1s linear infinite' }}
                  />
                  <span style={{ color: 'var(--hevy-blue)', fontWeight: 600 }}>
                    Salvando...
                  </span>
                </>
              ) : syncStatus === 'offline' ? (
                <>
                  <WifiOff size={12} color="var(--hevy-orange)" />
                  <span style={{ color: 'var(--hevy-orange)', fontWeight: 500 }}>
                    Off-line
                  </span>
                </>
              ) : syncStatus === 'error' ? (
                <>
                  <AlertCircle size={12} color="var(--hevy-red)" />
                  <span style={{ color: 'var(--hevy-red)', fontWeight: 500 }}>
                    Erro ao salvar
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={12} color="var(--hevy-green)" />
                  <span style={{ color: 'var(--hevy-text-secondary)', fontWeight: 500 }}>
                    Salvo na nuvem
                  </span>
                </>
              )}
            </button>
            {/* Sound Selector */}
            <button
              type="button"
              onClick={() => {
                const idx = TIMER_SOUND_OPTIONS.findIndex(
                  (o) => o.id === timerSound
                );
                const next =
                  TIMER_SOUND_OPTIONS[(idx + 1) % TIMER_SOUND_OPTIONS.length];
                setTimerSound(next.id);
                playHevySound(next.id);
              }}
              title="Trocar som do Timer Tatagan.sh"
              style={{
                border: '1px solid var(--hevy-border)',
                background: 'var(--hevy-elevated)',
                color: 'var(--hevy-text-secondary)',
                borderRadius: 8,
                width: 34,
                height: 34,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Volume2 size={16} />
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title="Alternar tema Escuro OLED / Claro"
              style={{
                border: '1px solid var(--hevy-border)',
                background: 'var(--hevy-elevated)',
                color: 'var(--hevy-text-secondary)',
                borderRadius: 8,
                width: 34,
                height: 34,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        {/* MAIN SCROLLABLE VIEWPORT */}
        <main ref={mainScrollContainerRef} className="hevy-scroll-area">
          {/* ==================== TAB 1: INÍCIO (HISTÓRICO DE POSTS DO USUÁRIO) ==================== */}
          {activeTab === 'feed' && (
            <div
              style={{
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div
                className="hevy-card"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(0,140,255,0.18) 0%, rgba(28,28,30,0.95) 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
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
                    MEU HISTÓRICO • TATAGAN.SH
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                    {workouts.length}{' '}
                    {workouts.length === 1
                      ? 'treino realizado'
                      : 'treinos realizados'}{' '}
                    • {lifetimeStats.totalVolume.toLocaleString('pt-BR')} kg
                  </div>
                </div>
                <button
                  type="button"
                  className="hevy-btn-primary"
                  style={{ padding: '8px 12px', fontSize: 12 }}
                  onClick={() => startWorkout()}
                >
                  <Plus size={15} /> Treinar
                </button>
              </div>

              {workouts.length === 0 ? (
                <div
                  className="hevy-card"
                  style={{
                    padding: '32px 18px',
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: '50%',
                      backgroundColor: 'var(--hevy-blue-soft)',
                      color: 'var(--hevy-blue)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Dumbbell size={26} />
                  </div>
                  <h3 style={{ fontSize: 17, fontWeight: 700 }}>
                    Seu histórico está zerado
                  </h3>
                  <p
                    style={{
                      fontSize: 13,
                      color: 'var(--hevy-text-secondary)',
                      maxWidth: 300,
                      lineHeight: 1.5,
                    }}
                  >
                    Cada treino que você finalizar no <strong>Tatagan.sh</strong>{' '}
                    será publicado aqui em formato de post com mapa muscular,
                    volume e recordes.
                  </p>
                  <button
                    type="button"
                    className="hevy-btn-primary"
                    style={{ marginTop: 4 }}
                    onClick={() => setActiveTab('workout')}
                  >
                    <Play size={15} /> Iniciar Meu Primeiro Treino
                  </button>
                </div>
              ) : (
                workouts.map((w: CompletedWorkout) => {
                  const vol =
                    w.exercises.length > 0
                      ? calculateExercisesVolume(w.exercises, currentBodyWeightKg)
                      : w.volumeKg;
                  const setsCount =
                    w.exercises.length > 0
                      ? calculateExercisesCompletedSets(w.exercises)
                      : w.totalSets;
                  const workoutMuscles = computeMuscleDistributionFromExercises(
                    w.exercises,
                    exerciseMap
                  );
                  const eq = vol > 0 ? getVolumeComparison(vol) : null;

                  return (
                    <article
                      key={w.id}
                      className="hevy-card"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                      }}
                    >
                      {/* Post Header with Author, Repeat & Trash Delete Icon */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <div
                            style={{
                              width: 38,
                              height: 38,
                              borderRadius: '50%',
                              background:
                                'linear-gradient(135deg, #008CFF, #0051A8)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 700,
                              fontSize: 14,
                              color: '#FFF',
                            }}
                          >
                            {getUserInitials(userProfile.displayName)}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 14 }}>
                              {userProfile.displayName}
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: 'var(--hevy-text-muted)',
                              }}
                            >
                              @{userProfile.username} • {w.date}
                            </div>
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          <button
                            type="button"
                            className="hevy-btn-secondary"
                            style={{ padding: '6px 10px', fontSize: 11 }}
                            onClick={() =>
                              startWorkout({
                                id: `from-feed-${w.id}`,
                                title: w.title,
                                folderId: 'folder-ppl',
                                exercises: w.exercises,
                              })
                            }
                          >
                            <Play size={12} /> Repetir
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteWorkoutPost(w.id)}
                            title="Excluir post do histórico"
                            style={{
                              background: 'var(--hevy-red-soft)',
                              color: 'var(--hevy-red)',
                              border: '1px solid rgba(255, 75, 75, 0.28)',
                              borderRadius: 8,
                              width: 32,
                              height: 32,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      {/* Workout Title & Metrics */}
                      <div>
                        <h3 style={{ fontSize: 17, fontWeight: 700 }}>
                          {w.title}
                        </h3>
                        {w.notes && (
                          <p
                            style={{
                              fontSize: 13,
                              color: 'var(--hevy-text-secondary)',
                              marginTop: 4,
                            }}
                          >
                            {w.notes}
                          </p>
                        )}
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, 1fr)',
                            gap: 8,
                            marginTop: 10,
                            padding: '10px 12px',
                            borderRadius: 10,
                            backgroundColor: 'var(--hevy-elevated)',
                          }}
                        >
                          <div>
                            <div
                              style={{
                                fontSize: 10,
                                color: 'var(--hevy-text-muted)',
                                fontWeight: 600,
                              }}
                            >
                              TEMPO
                            </div>
                            <div
                              style={{
                                fontSize: 14,
                                fontWeight: 700,
                                marginTop: 2,
                              }}
                            >
                              {formatDuration(w.durationSeconds)}
                            </div>
                          </div>
                          <div>
                            <div
                              style={{
                                fontSize: 10,
                                color: 'var(--hevy-text-muted)',
                                fontWeight: 600,
                              }}
                            >
                              VOLUME ({setsCount} séries)
                            </div>
                            <div
                              style={{
                                fontSize: 14,
                                fontWeight: 700,
                                color: 'var(--hevy-blue)',
                                marginTop: 2,
                              }}
                            >
                              {vol.toLocaleString('pt-BR')} kg
                            </div>
                          </div>
                          <div>
                            <div
                              style={{
                                fontSize: 10,
                                color: 'var(--hevy-text-muted)',
                                fontWeight: 600,
                              }}
                            >
                              RECORDES
                            </div>
                            <div
                              style={{
                                fontSize: 14,
                                fontWeight: 700,
                                color: 'var(--hevy-gold)',
                                marginTop: 2,
                              }}
                            >
                              🏆 {w.prCount} PRs
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Exercise Summary List */}
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        {w.exercises.map((we: WorkoutExercise) => {
                          const meta = exerciseMap[we.exerciseId];
                          if (!meta) return null;
                          const completedSets = we.sets.filter(
                            (s: WorkoutSet) => s.completed && s.type !== 'warmup'
                          );
                          const bestSet = completedSets.reduce<
                            WorkoutSet | undefined
                          >((best, cur) => {
                            if (!best) return cur;
                            return (cur.weightKg ?? -Infinity) >
                              (best.weightKg ?? -Infinity)
                              ? cur
                              : best;
                          }, undefined);
                          return (
                            <div
                              key={we.id}
                              onClick={() => setInspectExercise(meta)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 10,
                                cursor: 'pointer',
                                padding: '4px 0',
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 10,
                                  minWidth: 0,
                                }}
                              >
                                {meta.thumbnail_url ? (
                                  <img
                                    src={meta.thumbnail_url}
                                    alt={meta.title}
                                    style={{
                                      width: 36,
                                      height: 36,
                                      borderRadius: 8,
                                      objectFit: 'cover',
                                      backgroundColor: '#FFF',
                                      flexShrink: 0,
                                    }}
                                  />
                                ) : (
                                  <div
                                    style={{
                                      width: 36,
                                      height: 36,
                                      borderRadius: 8,
                                      backgroundColor: 'var(--hevy-elevated)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontWeight: 700,
                                      fontSize: 12,
                                    }}
                                  >
                                    {completedSets.length}x
                                  </div>
                                )}
                                <span
                                  style={{
                                    fontSize: 13,
                                    fontWeight: 600,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {completedSets.length} séries • {meta.title}
                                </span>
                              </div>
                              {bestSet && (
                                <span
                                  style={{
                                    fontSize: 12,
                                    fontWeight: 700,
                                    color: 'var(--hevy-text-secondary)',
                                    flexShrink: 0,
                                  }}
                                >
                                  Melhor:{' '}
                                  {formatWeightLabel(
                                    bestSet.weightKg,
                                    Boolean(we.isAssisted)
                                  )}{' '}
                                  × {bestSet.reps ?? 0}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {w.checkIn && !w.checkIn.skipped && (
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 6,
                            padding: '6px 10px',
                            borderRadius: 9,
                            backgroundColor: 'var(--hevy-elevated)',
                            fontSize: 11,
                            color: 'var(--hevy-text-secondary)',
                            fontWeight: 600,
                          }}
                        >
                          <span>Lombar {w.checkIn.lowerBackPain}/10</span>
                          <span>•</span>
                          <span>Cervical {w.checkIn.neckPain}/10</span>
                          <span>•</span>
                          <span>Sono {w.checkIn.sleepHours}h</span>
                          <span>•</span>
                          <span>Energia {w.checkIn.energyLevel}/5</span>
                        </div>
                      )}

                      {/* Volume Badge Strip */}
                      {eq && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            borderRadius: 10,
                            backgroundColor: 'rgba(0, 140, 255, 0.08)',
                            border: '1px solid rgba(0, 140, 255, 0.2)',
                          }}
                        >
                          <span style={{ fontSize: 12, fontWeight: 600 }}>
                            Equivalente a levantar {eq.article}{' '}
                            <strong>{eq.name}</strong>!
                          </span>
                          <img
                            src={eq.asset}
                            alt={eq.name}
                            style={{
                              height: 32,
                              width: 48,
                              objectFit: 'contain',
                            }}
                          />
                        </div>
                      )}

                      {/* Compact Anatomical Heatmap */}
                      <MuscleHeatmap
                        muscleCounts={workoutMuscles}
                        compact
                        showLegend={false}
                      />

                      {/* Post Actions (Like, Notes/Comment, Share) */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingTop: 8,
                          borderTop: '1px solid var(--hevy-border)',
                        }}
                      >
                        <div style={{ display: 'flex', gap: 14 }}>
                          <button
                            type="button"
                            onClick={() => {
                              setWorkouts((prev) =>
                                prev.map((item) =>
                                  item.id === w.id
                                    ? {
                                        ...item,
                                        likedByMe: !item.likedByMe,
                                        likes: item.likedByMe
                                          ? item.likes - 1
                                          : item.likes + 1,
                                      }
                                    : item
                                )
                              );
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: w.likedByMe
                                ? 'var(--hevy-red)'
                                : 'var(--hevy-text-secondary)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 5,
                              fontSize: 13,
                              fontWeight: 600,
                            }}
                          >
                            <Heart
                              size={17}
                              fill={w.likedByMe ? 'var(--hevy-red)' : 'none'}
                            />
                            {w.likes}
                          </button>
                          <span
                            style={{
                              color: 'var(--hevy-text-secondary)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 5,
                              fontSize: 13,
                              fontWeight: 600,
                            }}
                          >
                            <MessageCircle size={17} />
                            {w.comments.length}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setCompletedSummary(w)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--hevy-blue)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          <Share2 size={15} /> Card de Resumo
                        </button>
                      </div>

                      {/* Comments List & Quick Input */}
                      {w.comments.length > 0 && (
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                            backgroundColor: 'var(--hevy-elevated)',
                            padding: '8px 10px',
                            borderRadius: 8,
                          }}
                        >
                          {w.comments.map((c) => (
                            <div key={c.id} style={{ fontSize: 12 }}>
                              <strong>@{c.username}: </strong>
                              <span
                                style={{ color: 'var(--hevy-text-secondary)' }}
                              >
                                {c.text}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          type="text"
                          placeholder="Adicionar anotação a este post de treino..."
                          value={commentInputs[w.id] || ''}
                          onChange={(e) =>
                            setCommentInputs({
                              ...commentInputs,
                              [w.id]: e.target.value,
                            })
                          }
                          className="hevy-set-input"
                          style={{
                            textAlign: 'left',
                            padding: '0 10px',
                            fontSize: 13,
                            height: 34,
                          }}
                        />
                        <button
                          type="button"
                          className="hevy-btn-primary"
                          style={{ padding: '0 12px', fontSize: 12 }}
                          onClick={() => {
                            const txt = (commentInputs[w.id] || '').trim();
                            if (!txt) return;
                            setWorkouts((prev) =>
                              prev.map((item) =>
                                item.id === w.id
                                  ? {
                                      ...item,
                                      comments: [
                                        ...item.comments,
                                        {
                                          id: `c-${Date.now()}`,
                                          username: userProfile.username,
                                          avatar: getUserInitials(
                                            userProfile.displayName
                                          ),
                                          text: txt,
                                          createdAt: 'Agora',
                                        },
                                      ],
                                    }
                                  : item
                              )
                            );
                            setCommentInputs({ ...commentInputs, [w.id]: '' });
                          }}
                        >
                          Salvar
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}

          {/* ==================== TAB 2: WORKOUT & ROUTINES (+ EDIT & CSV) ==================== */}
          {activeTab === 'workout' && (
            <div
              style={{
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--hevy-text-secondary)',
                    textTransform: 'uppercase',
                    marginBottom: 8,
                  }}
                >
                  Início Rápido
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button
                    type="button"
                    className="hevy-btn-primary"
                    style={{ width: '100%', minHeight: 48, fontSize: 15 }}
                    onClick={() => startWorkout()}
                  >
                    <Plus size={18} /> Iniciar Treino Vazio
                  </button>
                  <button
                    type="button"
                    className="hevy-btn-secondary"
                    style={{
                      width: '100%',
                      minHeight: 46,
                      fontSize: 13,
                      justifyContent: 'space-between',
                      padding: '0 14px',
                    }}
                    onClick={() => setShowIsometricModal(true)}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Timer size={16} color="var(--hevy-blue)" />
                      Timer Isométrico • Vacuum &amp; Postura
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: 'var(--hevy-blue)',
                      }}
                    >
                      15 / 20 / 30s
                    </span>
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: 'var(--hevy-text-secondary)',
                    textTransform: 'uppercase',
                  }}
                >
                  Minhas Rotinas ({routines.length})
                </div>
                <button
                  type="button"
                  className="hevy-btn-secondary"
                  style={{ padding: '7px 12px', fontSize: 12 }}
                  onClick={handleOpenCreateRoutine}
                >
                  <FolderPlus size={14} /> Nova Manual
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {routines.map((routine: Routine, routineIdx: number) => {
                  const routineMuscleMap = computeMuscleDistributionFromExercises(
                    routine.exercises,
                    exerciseMap
                  );
                  const isDragging = routineCardDraggingId === routine.id;

                  return (
                    <div
                      key={routine.id}
                      ref={registerRoutineCard(routine.id)}
                      className="hevy-card"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                        transition: isDragging
                          ? 'none'
                          : 'transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease',
                        transform: isDragging ? 'scale(1.02)' : 'none',
                        boxShadow: isDragging
                          ? '0 12px 28px rgba(0,0,0,0.65), 0 0 0 2px var(--hevy-blue)'
                          : undefined,
                        borderColor: isDragging
                          ? 'var(--hevy-blue)'
                          : undefined,
                        opacity: isDragging ? 0.95 : 1,
                        zIndex: isDragging ? 20 : 1,
                        position: 'relative',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 8,
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: 'var(--hevy-blue)',
                              textTransform: 'uppercase',
                            }}
                          >
                            📁 {routine.lastPerformed || 'Rotina Tatagan.sh'}
                          </span>
                          <h3
                            style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}
                          >
                            {routine.title}
                          </h3>
                        </div>

                        {/* Action Icons: Move up/down, Drag Handle, Edit (Pencil), Delete (Trash) */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            flexShrink: 0,
                          }}
                        >
                          {/* Botões de subir/descer para reordenação com 1 clique */}
                          {routines.length > 1 && (
                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 2,
                              }}
                            >
                              <button
                                type="button"
                                disabled={routineIdx === 0}
                                onClick={() =>
                                  handleMoveRoutineCard(routineIdx, routineIdx - 1)
                                }
                                title="Mover rotina para cima"
                                aria-label="Mover rotina para cima"
                                style={{
                                  background: 'var(--hevy-elevated)',
                                  border: '1px solid var(--hevy-border)',
                                  borderRadius: 4,
                                  width: 22,
                                  height: 15,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  color:
                                    routineIdx === 0
                                      ? 'var(--hevy-border)'
                                      : 'var(--hevy-text-secondary)',
                                  cursor: routineIdx === 0 ? 'default' : 'pointer',
                                  padding: 0,
                                }}
                              >
                                <ChevronUp size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={routineIdx === routines.length - 1}
                                onClick={() =>
                                  handleMoveRoutineCard(routineIdx, routineIdx + 1)
                                }
                                title="Mover rotina para baixo"
                                aria-label="Mover rotina para baixo"
                                style={{
                                  background: 'var(--hevy-elevated)',
                                  border: '1px solid var(--hevy-border)',
                                  borderRadius: 4,
                                  width: 22,
                                  height: 15,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  color:
                                    routineIdx === routines.length - 1
                                      ? 'var(--hevy-border)'
                                      : 'var(--hevy-text-secondary)',
                                  cursor:
                                    routineIdx === routines.length - 1
                                      ? 'default'
                                      : 'pointer',
                                  padding: 0,
                                }}
                              >
                                <ChevronDown size={12} />
                              </button>
                            </div>
                          )}

                          {/* Handle de Arrastar (GripVertical) */}
                          {routines.length > 1 && (
                            <div
                              {...getRoutineCardHandleProps(routine.id)}
                              title="Segure e arraste para mudar a ordem das rotinas"
                              aria-label="Arrastar rotina para reordenar"
                              style={{
                                ...getRoutineCardHandleProps(routine.id).style,
                                background: isDragging
                                  ? 'var(--hevy-blue)'
                                  : 'var(--hevy-elevated)',
                                border: '1px solid var(--hevy-border)',
                                borderRadius: 8,
                                color: isDragging
                                  ? '#ffffff'
                                  : 'var(--hevy-text-secondary)',
                                width: 32,
                                height: 32,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: isDragging ? 'grabbing' : 'grab',
                                touchAction: 'none',
                              }}
                            >
                              <GripVertical size={16} />
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenEditRoutine(routine)}
                            style={{
                              background: 'var(--hevy-elevated)',
                              border: '1px solid var(--hevy-border)',
                              borderRadius: 8,
                              color: 'var(--hevy-blue)',
                              width: 32,
                              height: 32,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                            title="Editar rotina"
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Deseja excluir a rotina "${routine.title}"?`)) {
                                setRoutines((prev) =>
                                  prev.filter((r) => r.id !== routine.id)
                                );
                              }
                            }}
                            style={{
                              background: 'var(--hevy-elevated)',
                              border: '1px solid var(--hevy-border)',
                              borderRadius: 8,
                              color: 'var(--hevy-text-muted)',
                              width: 32,
                              height: 32,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                            title="Excluir rotina"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--hevy-text-secondary)',
                          lineHeight: 1.5,
                        }}
                      >
                        {routine.exercises
                          .map(
                            (re: WorkoutExercise) =>
                              `${
                                exerciseMap[re.exerciseId]?.title || 'Exercício'
                              } (${re.sets.length}x • ${
                                re.restTimerSeconds || DEFAULT_REST_SECONDS
                              }s)`
                          )
                          .join(' • ')}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {Object.entries(routineMuscleMap).map(([m, c]) => (
                          <span
                            key={m}
                            style={{
                              fontSize: 10,
                              fontWeight: 600,
                              padding: '3px 8px',
                              borderRadius: 999,
                              backgroundColor: 'var(--hevy-elevated)',
                              color: 'var(--hevy-text-secondary)',
                            }}
                          >
                            {MUSCLE_LABELS[m] || m}: {c} séries
                          </span>
                        ))}
                      </div>

                      <button
                        type="button"
                        className="hevy-btn-primary"
                        style={{ width: '100%', marginTop: 4 }}
                        onClick={() => startWorkout(routine)}
                      >
                        <Play size={15} /> Iniciar Rotina
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==================== TAB 3: WEEK (RELATÓRIO SEMANAL & IMPACTO NO FÍSICO) ==================== */}
          {activeTab === 'week' && (
            <div
              style={{
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div
                className="hevy-card"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(0,140,255,0.22) 0%, rgba(18,18,20,0.98) 100%)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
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
                      RELATÓRIO DA SEMANA • TATAGAN.SH
                    </div>
                    <h2 style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>
                      {weeklyReport.rangeLabel}
                    </h2>
                  </div>

                  {/* Toggle: Domingo vs Segunda-feira */}
                  <div
                    style={{
                      display: 'inline-flex',
                      backgroundColor: 'rgba(0,0,0,0.45)',
                      borderRadius: 9,
                      padding: 3,
                      border: '1px solid var(--hevy-border)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setWeekStartsOn(0)}
                      style={{
                        border: 'none',
                        padding: '5px 9px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        backgroundColor:
                          weekStartsOn === 0
                            ? 'var(--hevy-blue)'
                            : 'transparent',
                        color:
                          weekStartsOn === 0
                            ? '#FFF'
                            : 'var(--hevy-text-secondary)',
                      }}
                    >
                      Domingo
                    </button>
                    <button
                      type="button"
                      onClick={() => setWeekStartsOn(1)}
                      style={{
                        border: 'none',
                        padding: '5px 9px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        backgroundColor:
                          weekStartsOn === 1
                            ? 'var(--hevy-blue)'
                            : 'transparent',
                        color:
                          weekStartsOn === 1
                            ? '#FFF'
                            : 'var(--hevy-text-secondary)',
                      }}
                    >
                      Segunda
                    </button>
                  </div>
                </div>

                {/* 7-Day Frequency Strip */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, 1fr)',
                    gap: 6,
                    paddingTop: 4,
                  }}
                >
                  {weeklyReport.days.map((d, idx) => {
                    const trained = d.workoutsCount > 0;
                    return (
                      <div
                        key={idx}
                        style={{
                          backgroundColor: trained
                            ? 'rgba(42, 204, 88, 0.16)'
                            : 'rgba(255,255,255,0.04)',
                          border: d.isToday
                            ? '1.5px solid var(--hevy-blue)'
                            : trained
                            ? '1px solid rgba(42, 204, 88, 0.4)'
                            : '1px solid var(--hevy-border)',
                          borderRadius: 10,
                          padding: '8px 4px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            color: d.isToday
                              ? 'var(--hevy-blue)'
                              : 'var(--hevy-text-secondary)',
                          }}
                        >
                          {d.label}
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 700 }}>
                          {d.dateNum}
                        </span>
                        <div
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: '50%',
                            backgroundColor: trained
                              ? 'var(--hevy-green)'
                              : 'var(--hevy-elevated)',
                            color: trained ? '#FFF' : 'var(--hevy-text-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 10,
                            fontWeight: 700,
                          }}
                        >
                          {trained ? '✓' : '–'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 4 Key Weekly Metrics */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      backgroundColor: 'rgba(0,0,0,0.35)',
                      padding: '9px 6px',
                      borderRadius: 10,
                      textAlign: 'center',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 9,
                        color: 'var(--hevy-text-muted)',
                        fontWeight: 700,
                      }}
                    >
                      TREINOS
                    </div>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: 'var(--hevy-green)',
                        marginTop: 2,
                      }}
                    >
                      {weeklyReport.weekWorkouts.length}
                    </div>
                  </div>
                  <div
                    style={{
                      backgroundColor: 'rgba(0,0,0,0.35)',
                      padding: '9px 6px',
                      borderRadius: 10,
                      textAlign: 'center',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 9,
                        color: 'var(--hevy-text-muted)',
                        fontWeight: 700,
                      }}
                    >
                      VOLUME
                    </div>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: 'var(--hevy-blue)',
                        marginTop: 2,
                      }}
                    >
                      {weeklyReport.weekVolume.toLocaleString('pt-BR')}kg
                    </div>
                  </div>
                  <div
                    style={{
                      backgroundColor: 'rgba(0,0,0,0.35)',
                      padding: '9px 6px',
                      borderRadius: 10,
                      textAlign: 'center',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 9,
                        color: 'var(--hevy-text-muted)',
                        fontWeight: 700,
                      }}
                    >
                      SÉRIES
                    </div>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: 'var(--hevy-text)',
                        marginTop: 2,
                      }}
                    >
                      {weeklyReport.weekSets}
                    </div>
                  </div>
                  <div
                    style={{
                      backgroundColor: 'rgba(0,0,0,0.35)',
                      padding: '9px 6px',
                      borderRadius: 10,
                      textAlign: 'center',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 9,
                        color: 'var(--hevy-text-muted)',
                        fontWeight: 700,
                      }}
                    >
                      TEMPO
                    </div>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: 'var(--hevy-gold)',
                        marginTop: 2,
                      }}
                    >
                      {formatDuration(weeklyReport.weekDuration)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Anatomical Physique Impact Map for the Present Week */}
              <div
                className="hevy-card"
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Flame size={18} color="var(--hevy-blue)" />
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 700 }}>
                      Impacto no Físico na Semana Atual
                    </h3>
                    <p
                      style={{
                        fontSize: 11,
                        color: 'var(--hevy-text-secondary)',
                      }}
                    >
                      Músculos ativados pelos treinos acumulados desde{' '}
                      {weekStartsOn === 0 ? 'domingo' : 'segunda-feira'}
                    </p>
                  </div>
                </div>

                <MuscleHeatmap
                  muscleCounts={weeklyReport.weekMuscleCounts}
                  showLegend={false}
                />
              </div>

              {/* Detailed Muscle Hypertrophy Stimulus Breakdown */}
              <div
                className="hevy-card"
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <TrendingUp size={18} color="var(--hevy-green)" />
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 700 }}>
                      Resultado Físico por Grupamento Muscular
                    </h3>
                    <p
                      style={{
                        fontSize: 11,
                        color: 'var(--hevy-text-secondary)',
                      }}
                    >
                      Análise de volume semanal efetivo (meta de hipertrofia: 10
                      a 20 séries/semana)
                    </p>
                  </div>
                </div>

                {Object.keys(weeklyReport.weekMuscleCounts).length === 0 ? (
                  <div
                    style={{
                      padding: '18px 12px',
                      borderRadius: 10,
                      backgroundColor: 'var(--hevy-elevated)',
                      textAlign: 'center',
                      fontSize: 13,
                      color: 'var(--hevy-text-secondary)',
                    }}
                  >
                    Nenhum estímulo muscular registrado nesta semana ainda.
                    Finalize um treino para visualizar o relatório de impacto no
                    físico!
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    {Object.entries(weeklyReport.weekMuscleCounts)
                      .sort((a, b) => b[1] - a[1])
                      .map(([muscle, sets]) => {
                        const mVol = weeklyReport.weekMuscleVolume[muscle] || 0;
                        const pct = Math.min(100, Math.round((sets / 14) * 100));
                        let statusLabel = 'Ativação / Manutenção';
                        let statusColor = 'var(--hevy-orange)';
                        if (sets >= 10) {
                          statusLabel = 'Estímulo Forte de Hipertrofia';
                          statusColor = 'var(--hevy-green)';
                        } else if (sets >= 5) {
                          statusLabel = 'Construção Muscular Moderada';
                          statusColor = 'var(--hevy-blue)';
                        }

                        return (
                          <div
                            key={muscle}
                            style={{
                              backgroundColor: 'var(--hevy-elevated)',
                              padding: '10px 12px',
                              borderRadius: 10,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 6,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                              }}
                            >
                              <span style={{ fontWeight: 700, fontSize: 14 }}>
                                {MUSCLE_LABELS[muscle] || muscle}
                              </span>
                              <span
                                style={{
                                  fontSize: 12,
                                  fontWeight: 700,
                                  color: statusColor,
                                }}
                              >
                                {sets} {sets === 1 ? 'série' : 'séries'} •{' '}
                                {mVol.toLocaleString('pt-BR')} kg
                              </span>
                            </div>

                            <div
                              style={{
                                width: '100%',
                                height: 6,
                                backgroundColor: 'rgba(255,255,255,0.08)',
                                borderRadius: 999,
                                overflow: 'hidden',
                              }}
                            >
                              <div
                                style={{
                                  width: `${pct}%`,
                                  height: '100%',
                                  backgroundColor: statusColor,
                                  borderRadius: 999,
                                }}
                              />
                            </div>

                            <div
                              style={{
                                fontSize: 11,
                                color: 'var(--hevy-text-secondary)',
                              }}
                            >
                              Efeito fisiológico: <strong>{statusLabel}</strong>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}

                {weeklyReport.untrainedMuscles.length > 0 && (
                  <div
                    style={{
                      marginTop: 4,
                      padding: 12,
                      borderRadius: 10,
                      backgroundColor: 'rgba(255,255,255,0.03)',
                      border: '1px solid var(--hevy-border)',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: 'var(--hevy-text-muted)',
                        textTransform: 'uppercase',
                        marginBottom: 6,
                      }}
                    >
                      Músculos Ainda Não Estimulados Nesta Semana
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {weeklyReport.untrainedMuscles.map((m) => (
                        <span
                          key={m}
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '4px 9px',
                            borderRadius: 999,
                            backgroundColor: 'var(--hevy-elevated)',
                            color: 'var(--hevy-text-secondary)',
                          }}
                        >
                          {MUSCLE_LABELS[m] || m}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== TAB 4: 434 OFFICIAL EXERCISES ==================== */}
          {activeTab === 'exercises' && (
            <div
              style={{
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <h2 style={{ fontSize: 18, fontWeight: 700 }}>
                    Biblioteca ({allExercises.length} Exercícios)
                  </h2>
                  <p style={{ fontSize: 12, color: 'var(--hevy-text-secondary)' }}>
                    Catálogo completo Tatagan.sh com vídeos MP4 e instruções
                  </p>
                </div>
                <button
                  type="button"
                  className="hevy-btn-primary"
                  style={{ padding: '8px 12px', fontSize: 12 }}
                  onClick={() => setPickerTarget('active')}
                >
                  <Plus size={15} /> Criar
                </button>
              </div>

              <input
                type="text"
                placeholder="Pesquisar exercício em PT ou EN (ex: Supino, Squat, Remada)..."
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                className="hevy-set-input"
                style={{ textAlign: 'left', padding: '0 14px', height: 42 }}
              />

              <div className="hevy-chip-row">
                {['all', ...Object.keys(MUSCLE_LABELS)].map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`hevy-chip ${catalogMuscle === m ? 'active' : ''}`}
                    onClick={() => setCatalogMuscle(m)}
                  >
                    {m === 'all' ? 'Todos Músculos' : MUSCLE_LABELS[m]}
                  </button>
                ))}
              </div>

              <div className="hevy-chip-row">
                {['all', ...Object.keys(EQUIPMENT_LABELS)].map((eq) => (
                  <button
                    key={eq}
                    type="button"
                    className={`hevy-chip ${
                      catalogEquipment === eq ? 'active' : ''
                    }`}
                    onClick={() => setCatalogEquipment(eq)}
                  >
                    {eq === 'all' ? 'Todos Equipamentos' : EQUIPMENT_LABELS[eq]}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {filteredCatalog.slice(0, 100).map((ex: Exercise) => (
                  <div
                    key={ex.id}
                    onClick={() => setInspectExercise(ex)}
                    className="hevy-card"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      cursor: 'pointer',
                      gap: 12,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        minWidth: 0,
                      }}
                    >
                      {ex.thumbnail_url ? (
                        <img
                          src={ex.thumbnail_url}
                          alt={ex.title}
                          loading="lazy"
                          style={{
                            width: 52,
                            height: 52,
                            borderRadius: 10,
                            objectFit: 'cover',
                            backgroundColor: '#FFF',
                            flexShrink: 0,
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 52,
                            height: 52,
                            borderRadius: 10,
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
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: 14,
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
                            marginTop: 2,
                          }}
                        >
                          {MUSCLE_LABELS[ex.muscle_group] || ex.muscle_group} •{' '}
                          {EQUIPMENT_LABELS[ex.equipment] || ex.equipment}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        addExerciseToActiveWorkout(ex);
                      }}
                      className="hevy-btn-secondary"
                      style={{ padding: '7px 10px', fontSize: 12, flexShrink: 0 }}
                    >
                      <Plus size={14} /> Treinar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ==================== TAB 5: PROFILE (CLOUD SYNC, USERNAME & FACTUAL VOLUME) ==================== */}
          {activeTab === 'profile' && (
            <div
              style={{
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              {/* Cloud Account & Mobile/Desktop Sync Card */}
              <div
                className="hevy-card"
                style={{
                  background: authUser
                    ? 'linear-gradient(135deg, rgba(42,204,88,0.14) 0%, rgba(28,28,30,0.96) 100%)'
                    : 'linear-gradient(135deg, rgba(0,140,255,0.16) 0%, rgba(28,28,30,0.96) 100%)',
                  borderColor: authUser
                    ? 'rgba(42,204,88,0.35)'
                    : 'rgba(0,140,255,0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: authUser
                        ? 'var(--hevy-green)'
                        : 'var(--hevy-blue)',
                      textTransform: 'uppercase',
                    }}
                  >
                    {authUser
                      ? 'SINCRONIZAÇÃO EM NUVEM (SUPABASE) ATIVA'
                      : 'SINCRONIZAÇÃO MOBILE / DESKTOP'}
                  </div>
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      marginTop: 2,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {authUser
                      ? authUser.email
                      : 'Acesse no celular e no computador'}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--hevy-text-secondary)',
                      marginTop: 2,
                    }}
                  >
                    {authUser
                      ? `Rotinas e histórico vinculados ao ID ${authUser.id.slice(
                          0,
                          10
                        )}...`
                      : 'Entre ou crie sua conta para sincronizar rotinas e treinos.'}
                  </div>
                </div>

                {authUser ? (
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="hevy-btn-secondary"
                      style={{ padding: '8px 10px', fontSize: 12 }}
                      onClick={() => setShowAuthModal(true)}
                    >
                      <Cloud size={15} color="var(--hevy-green)" /> Conta
                    </button>
                    <button
                      type="button"
                      className="hevy-btn-secondary"
                      style={{
                        padding: '8px 10px',
                        fontSize: 12,
                        color: 'var(--hevy-red)',
                      }}
                      onClick={() => {
                        if (
                          confirm(
                            'Deseja realmente sair da sua conta Tatagan.sh neste aparelho?'
                          )
                        ) {
                          handleSupabaseLogout();
                        }
                      }}
                      title="Sair da conta (Logout)"
                    >
                      <LogOut size={15} /> Sair
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="hevy-btn-primary"
                    style={{ padding: '9px 13px', fontSize: 12, flexShrink: 0 }}
                    onClick={() => setShowAuthModal(true)}
                  >
                    <Cloud size={15} /> Entrar / Criar
                  </button>
                )}
              </div>

              {/* Editable Profile Card */}
              <div
                className="hevy-card"
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: 12 }}
                  >
                    <div
                      style={{
                        width: 58,
                        height: 58,
                        borderRadius: '50%',
                        background:
                          'linear-gradient(135deg, #008CFF, #0051A8)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 20,
                        fontWeight: 800,
                        color: '#FFF',
                        flexShrink: 0,
                      }}
                    >
                      {getUserInitials(userProfile.displayName)}
                    </div>
                    <div>
                      <h2 style={{ fontSize: 18, fontWeight: 700 }}>
                        {userProfile.displayName}
                      </h2>
                      <div
                        style={{
                          fontSize: 13,
                          color: 'var(--hevy-blue)',
                          fontWeight: 600,
                        }}
                      >
                        @{userProfile.username}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          gap: 14,
                          marginTop: 6,
                          fontSize: 12,
                          color: 'var(--hevy-text-secondary)',
                        }}
                      >
                        <span>
                          <strong>{workouts.length}</strong> Treinos
                        </span>
                        <span>
                          <strong>{lifetimeStats.totalSets}</strong> Séries
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="hevy-btn-secondary"
                    style={{ padding: '7px 11px', fontSize: 12 }}
                    onClick={() => {
                      setDraftDisplayName(userProfile.displayName);
                      setDraftUsername(userProfile.username);
                      setEditingProfile((v) => !v);
                    }}
                  >
                    <Edit3 size={14} /> Editar
                  </button>
                </div>

                {editingProfile && (
                  <div
                    style={{
                      paddingTop: 10,
                      borderTop: '1px solid var(--hevy-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div>
                      <label
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: 'var(--hevy-text-secondary)',
                        }}
                      >
                        NOME DE EXIBIÇÃO
                      </label>
                      <input
                        type="text"
                        value={draftDisplayName}
                        onChange={(e) => setDraftDisplayName(e.target.value)}
                        placeholder="Seu nome"
                        className="hevy-set-input"
                        style={{
                          textAlign: 'left',
                          padding: '0 12px',
                          height: 38,
                          marginTop: 4,
                        }}
                      />
                    </div>
                    <div>
                      <label
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: 'var(--hevy-text-secondary)',
                        }}
                      >
                        NOME DE USUÁRIO (@HANDLE)
                      </label>
                      <input
                        type="text"
                        value={draftUsername}
                        onChange={(e) =>
                          setDraftUsername(
                            e.target.value.replace(/^@/, '').replace(/\s+/g, '_')
                          )
                        }
                        placeholder="seu_usuario"
                        className="hevy-set-input"
                        style={{
                          textAlign: 'left',
                          padding: '0 12px',
                          height: 38,
                          marginTop: 4,
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      className="hevy-btn-primary"
                      onClick={() => {
                        const cleanName =
                          draftDisplayName.trim() || 'Atleta Tatagan.sh';
                        const cleanHandle =
                          draftUsername.trim() || 'atleta_tatagan';
                        setUserProfile({
                          displayName: cleanName,
                          username: cleanHandle,
                        });
                        setEditingProfile(false);
                      }}
                    >
                      <Check size={15} /> Salvar Nome de Usuário
                    </button>
                  </div>
                )}
              </div>

              {/* Factual Lifetime Volume Card (Starts at 0 kg) */}
              <div
                className="hevy-card"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: 'var(--hevy-blue)',
                    }}
                  >
                    VOLUME TOTAL ACUMULADO (FACTUAL)
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, marginTop: 2 }}>
                    {lifetimeStats.totalVolume.toLocaleString('pt-BR')} kg
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--hevy-text-secondary)',
                      marginTop: 2,
                    }}
                  >
                    {lifetimeStats.equivalence ? (
                      <>
                        Equivalente a {lifetimeStats.equivalence.article}{' '}
                        <strong>{lifetimeStats.equivalence.name}</strong> (
                        {lifetimeStats.totalSets} séries concluídas)
                      </>
                    ) : (
                      'Baseado nos seus treinos registrados (inicia em 0 kg)'
                    )}
                  </div>
                </div>
                {lifetimeStats.equivalence && (
                  <img
                    src={lifetimeStats.equivalence.asset}
                    alt={lifetimeStats.equivalence.name}
                    style={{ width: 84, height: 64, objectFit: 'contain' }}
                  />
                )}
              </div>

              {/* Full Anatomical Heatmap */}
              <div className="hevy-card">
                <MuscleHeatmap muscleCounts={lifetimeStats.muscleCounts} />
              </div>

              {/* Body Measurements Tracker */}
              <div
                className="hevy-card"
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Scale size={17} color="var(--hevy-blue)" />
                    <h3 style={{ fontSize: 15, fontWeight: 700 }}>
                      Medidas Corporais
                    </h3>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="number"
                    placeholder="Peso (kg)"
                    value={newWeightKg}
                    onChange={(e) => setNewWeightKg(e.target.value)}
                    className="hevy-set-input"
                    style={{ flex: 1, height: 36 }}
                  />
                  <input
                    type="number"
                    placeholder="% Gordura"
                    value={newBodyFat}
                    onChange={(e) => setNewBodyFat(e.target.value)}
                    className="hevy-set-input"
                    style={{ flex: 1, height: 36 }}
                  />
                  <button
                    type="button"
                    className="hevy-btn-primary"
                    style={{ padding: '0 14px', fontSize: 12 }}
                    onClick={() => {
                      const w = parseFloat(newWeightKg);
                      if (!w) return;
                      const entry: BodyMeasurement = {
                        id: `m-${Date.now()}`,
                        date: new Date().toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: 'short',
                        }),
                        weightKg: w,
                        bodyFatPct: parseFloat(newBodyFat) || 13.5,
                        chestCm: 107.5,
                        waistCm: 80,
                        armsCm: 41.5,
                      };
                      setMeasurements([entry, ...measurements]);
                      setNewWeightKg('');
                      setNewBodyFat('');
                    }}
                  >
                    Registrar
                  </button>
                </div>

                {measurements.length > 0 && (
                  <div
                    style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                  >
                    {measurements.map((m: BodyMeasurement) => (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: 8,
                          backgroundColor: 'var(--hevy-elevated)',
                          fontSize: 13,
                          gap: 8,
                        }}
                      >
                        <span style={{ color: 'var(--hevy-text-secondary)' }}>
                          {m.date}
                        </span>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <span style={{ fontWeight: 700 }}>
                            {m.weightKg} kg • {m.bodyFatPct}% BF
                          </span>
                          <button
                            type="button"
                            title="Excluir registro de medida"
                            aria-label="Excluir registro de medida"
                            onClick={() =>
                              setMeasurements((prev) =>
                                prev.filter((item) => item.id !== m.id)
                              )
                            }
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 6,
                              border: '1px solid rgba(255, 69, 58, 0.25)',
                              background: 'rgba(255, 69, 58, 0.1)',
                              color: 'var(--hevy-red)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              flexShrink: 0,
                              padding: 0,
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="hevy-card" style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="hevy-btn-secondary"
                  style={{ flex: 1 }}
                  onClick={() => {
                    const blob = new Blob(
                      [
                        JSON.stringify(
                          { userProfile, workouts, routines, measurements },
                          null,
                          2
                        ),
                      ],
                      { type: 'application/json' }
                    );
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'tatagan-backup.json';
                    a.click();
                  }}
                >
                  <Download size={15} /> Exportar Backup (JSON)
                </button>
              </div>
            </div>
          )}
        </main>

        {/* ==================== FLOATING MINI WORKOUT BAR & MINIMIZED REST PILL ==================== */}
        {activeWorkout && !workoutSheetExpanded && restTimer.activeTimer && (
          <RestTimerPill
            timer={restTimer.activeTimer}
            remainingSeconds={restTimer.remainingSeconds}
            isSheetExpanded={false}
            onAdjust={restTimer.adjustRest}
            onSelectPreset={restTimer.setPreset}
            onSkip={restTimer.skipRest}
          />
        )}

        {activeWorkout && !workoutSheetExpanded && (
          <div
            onClick={() => setWorkoutSheetExpanded(true)}
            style={{
              position: 'absolute',
              bottom: restTimer.activeTimer
                ? 'calc(184px + var(--safe-bottom))'
                : 'calc(68px + var(--safe-bottom))',
              left: 12,
              right: 12,
              backgroundColor: 'var(--hevy-card)',
              border: '1px solid var(--hevy-blue)',
              borderRadius: 14,
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: '0 10px 30px rgba(0,0,0,0.65)',
              cursor: 'pointer',
              zIndex: 40,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  backgroundColor: 'var(--hevy-green)',
                }}
              />
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>
                  {activeWorkout.title}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--hevy-blue)',
                    fontWeight: 600,
                  }}
                >
                  ⏱️ {formatTimerMMSS(elapsedSeconds)} • Treino em andamento
                </div>
              </div>
            </div>
            <ChevronUp size={20} color="var(--hevy-blue)" />
          </div>
        )}

        {/* ==================== FULL LIVE WORKOUT SHEET ==================== */}
        {activeWorkout && workoutSheetExpanded && (
          <ActiveWorkoutSheet
            activeWorkout={activeWorkout}
            setActiveWorkout={setActiveWorkout}
            workouts={workouts}
            exerciseMap={exerciseMap}
            bodyWeightKg={currentBodyWeightKg}
            elapsedSeconds={elapsedSeconds}
            restTimer={restTimer.activeTimer}
            restRemainingSeconds={restTimer.remainingSeconds}
            passiveToast={restTimer.passiveToast}
            onDismissPassiveToast={restTimer.dismissPassiveToast}
            onAdjustRest={restTimer.adjustRest}
            onSelectRestPreset={restTimer.setPreset}
            onSkipRest={restTimer.skipRest}
            feedbackToast={workoutFeedbackToast}
            onShowFeedbackToast={showSessionToast}
            onDismissFeedbackToast={() => setWorkoutFeedbackToast(null)}
            onMinimize={() => setWorkoutSheetExpanded(false)}
            onFinish={handleFinishWorkout}
            onDiscard={() => {
              if (confirm('Descartar o treino em andamento?')) {
                setActiveWorkout(null);
                restTimer.skipRest();
              }
            }}
            onOpenPicker={() => setPickerTarget('active')}
            onInspectExercise={(ex) => setInspectExercise(ex)}
            onOpenPlateCalc={(exId, initialWeight) =>
              setPlateCalcTarget({ exerciseInstanceId: exId, initialWeight })
            }
            onOpenReplaceExercise={(exInstance, meta) =>
              setReplaceTarget({ exerciseInstance: exInstance, meta })
            }
            onRemoveExercise={handleRemoveExerciseFromActiveSession}
            onToggleSetComplete={handleToggleSetComplete}
          />
        )}

        {/* ==================== ROUTINE CREATE / EDIT MODAL ==================== */}
        {buildingRoutine && (
          <RoutineBuilderModal
            routine={buildingRoutine}
            isEditingExisting={isEditingExistingRoutine}
            exerciseMap={exerciseMap}
            scrollContainerRef={routineScrollContainerRef}
            draggingId={routineDraggingId}
            registerItem={registerRoutineItem}
            getHandleProps={getRoutineHandleProps}
            onMoveExercise={handleMoveRoutineExercise}
            onChangeRoutine={setBuildingRoutine}
            onOpenExercisePicker={() => setPickerTarget('routine')}
            onSave={handleSaveBuildingRoutine}
            onCancel={() => {
              setBuildingRoutine(null);
              setIsEditingExistingRoutine(false);
            }}
          />
        )}

        {/* ==================== MODALS ==================== */}
        {showAuthModal && (
          <AuthModal
            user={authUser}
            status={syncStatus}
            configured={isCloudConfigured}
            lastSyncedAt={lastSyncedAt}
            lastError={lastError}
            routinesCount={routines.length}
            onClose={() => setShowAuthModal(false)}
            onLogin={handleSupabaseLogin}
            onRegister={handleSupabaseRegister}
            onRequestPasswordReset={handleSupabaseResetPassword}
            onLogout={handleSupabaseLogout}
            onForceSync={handleForceSync}
            onPushToCloud={handlePushToCloud}
            onPullFromCloud={handlePullFromCloud}
          />
        )}

        {pickerTarget && (
          <ExercisePickerModal
            exercises={allExercises}
            onClose={() => setPickerTarget(null)}
            onCreateCustomExercise={(newEx) =>
              setCustomExercises([newEx, ...customExercises])
            }
            onInspectExercise={(ex) => setInspectExercise(ex)}
            onSelectExercise={(ex) => {
              if (pickerTarget === 'active') {
                addExerciseToActiveWorkout(ex);
              } else if (pickerTarget === 'routine' && buildingRoutine) {
                setBuildingRoutine({
                  ...buildingRoutine,
                  exercises: [
                    ...buildingRoutine.exercises,
                    {
                      id: `re-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      exerciseId: ex.id,
                      notes: '',
                      restTimerSeconds: DEFAULT_REST_SECONDS, // Default 60s (01:00)
                      supersetGroup: null,
                      isAssisted: isAssistedExerciseMeta(ex),
                      sets: [
                        {
                          id: `rs-1-${Date.now()}`,
                          type: 'normal',
                          weightKg: 0,
                          reps: 10,
                          rpe: 8,
                          completed: false,
                        },
                        {
                          id: `rs-2-${Date.now()}`,
                          type: 'normal',
                          weightKg: 0,
                          reps: 10,
                          rpe: 8.5,
                          completed: false,
                        },
                        {
                          id: `rs-3-${Date.now()}`,
                          type: 'normal',
                          weightKg: 0,
                          reps: 10,
                          rpe: 9,
                          completed: false,
                        },
                      ],
                    },
                  ],
                });
                setPickerTarget(null);
              }
            }}
          />
        )}

        {inspectExercise && (
          <ExerciseDetailModal
            exercise={inspectExercise}
            workouts={workouts}
            bodyWeightKg={currentBodyWeightKg}
            onClose={() => setInspectExercise(null)}
            onAddToActiveWorkout={(ex) => {
              if (pickerTarget === 'routine' && buildingRoutine) {
                setBuildingRoutine({
                  ...buildingRoutine,
                  exercises: [
                    ...buildingRoutine.exercises,
                    {
                      id: `re-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      exerciseId: ex.id,
                      notes: '',
                      restTimerSeconds: DEFAULT_REST_SECONDS,
                      supersetGroup: null,
                      isAssisted: isAssistedExerciseMeta(ex),
                      sets: [
                        {
                          id: `rs-1-${Date.now()}`,
                          type: 'normal',
                          weightKg: 0,
                          reps: 10,
                          rpe: 8,
                          completed: false,
                        },
                        {
                          id: `rs-2-${Date.now()}`,
                          type: 'normal',
                          weightKg: 0,
                          reps: 10,
                          rpe: 8.5,
                          completed: false,
                        },
                        {
                          id: `rs-3-${Date.now()}`,
                          type: 'normal',
                          weightKg: 0,
                          reps: 10,
                          rpe: 9,
                          completed: false,
                        },
                      ],
                    },
                  ],
                });
                setPickerTarget(null);
                setInspectExercise(null);
              } else {
                addExerciseToActiveWorkout(ex);
                setInspectExercise(null);
              }
            }}
          />
        )}

        {plateCalcTarget && (
          <PlateCalculatorModal
            initialWeight={plateCalcTarget.initialWeight}
            onClose={() => setPlateCalcTarget(null)}
            onApplyWarmupSets={(warmups) =>
              handleInjectWarmupSets(
                plateCalcTarget.exerciseInstanceId,
                warmups
              )
            }
          />
        )}

        {completedSummary && (
          <WorkoutSummaryModal
            workout={completedSummary}
            exerciseCatalog={exerciseMap}
            bodyWeightKg={currentBodyWeightKg}
            onClose={() => setCompletedSummary(null)}
          />
        )}

        {showIsometricModal && (
          <IsometricTimerModal
            timerSound={timerSound}
            onClose={() => setShowIsometricModal(false)}
          />
        )}

        {replaceTarget && (
          <ReplaceExerciseModal
            currentExercise={replaceTarget.meta}
            allExercises={allExercises}
            onInspectExercise={(ex) => setInspectExercise(ex)}
            onReplace={(replacement) => {
              handleReplaceExerciseInActiveSession(
                replaceTarget.exerciseInstance.id,
                replacement
              );
              setReplaceTarget(null);
            }}
            onClose={() => setReplaceTarget(null)}
          />
        )}

        {pendingCheckInWorkout && (
          <PostWorkoutCheckInModal
            workoutTitle={pendingCheckInWorkout.title}
            onSave={handleSavePostWorkoutCheckIn}
            onSkip={handleSkipPostWorkoutCheckIn}
          />
        )}

        {/* BOTTOM NAVIGATION BAR */}
        <nav className="hevy-bottom-nav">
          <button
            type="button"
            className={`hevy-nav-btn ${activeTab === 'feed' ? 'active' : ''}`}
            onClick={() => setActiveTab('feed')}
          >
            <Home size={20} />
            <span>Início</span>
          </button>
          <button
            type="button"
            className={`hevy-nav-btn ${activeTab === 'workout' ? 'active' : ''}`}
            onClick={() => setActiveTab('workout')}
          >
            <Dumbbell size={20} />
            <span>Treino</span>
          </button>
          <button
            type="button"
            className={`hevy-nav-btn ${activeTab === 'week' ? 'active' : ''}`}
            onClick={() => setActiveTab('week')}
          >
            <Calendar size={20} />
            <span>Week</span>
          </button>
          <button
            type="button"
            className={`hevy-nav-btn ${
              activeTab === 'exercises' ? 'active' : ''
            }`}
            onClick={() => setActiveTab('exercises')}
          >
            <Library size={20} />
            <span>Exercícios</span>
          </button>
          <button
            type="button"
            className={`hevy-nav-btn ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            <User size={20} />
            <span>Perfil</span>
          </button>
        </nav>
      </div>
    </div>
  );
};

export default App;
