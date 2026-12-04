import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured, SYNC_TABLE } from '../lib/supabase';
import type {
  BodyMeasurement,
  CompletedWorkout,
  Exercise,
  RestTimerMode,
  Routine,
  UserProfile,
} from '../types';
import type { HevySoundName } from '../utils/sound';

// ==================== TYPES ====================

export interface SyncedSettings {
  userProfile: UserProfile;
  weekStartsOn: 0 | 1;
  timerSound: HevySoundName;
  theme: 'dark' | 'light';
  restTimerMode?: RestTimerMode;
}

export interface SyncState {
  routines: Routine[];
  workouts: CompletedWorkout[];
  customExercises: Exercise[];
  measurements: BodyMeasurement[];
  settings: SyncedSettings;
}

export type SyncStatus =
  | 'disabled'
  | 'signed-out'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error';

export interface AuthResult {
  ok: boolean;
  error?: string;
  info?: string;
}

interface UseSupabaseSyncOptions {
  state: SyncState;
  seedState: SyncState;
  applyRemoteState: (next: SyncState) => void;
  resetLocalData: () => void;
}

// ==================== HELPERS ====================

const PENDING_OFFLINE_PUSH_KEY = 'tatagan_pending_push_v1';

function markPendingOfflinePush(): void {
  try {
    localStorage.setItem(PENDING_OFFLINE_PUSH_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function clearPendingOfflinePush(): void {
  try {
    localStorage.removeItem(PENDING_OFFLINE_PUSH_KEY);
  } catch {
    // ignore storage errors
  }
}

function hasPendingOfflinePush(): boolean {
  try {
    return localStorage.getItem(PENDING_OFFLINE_PUSH_KEY) === '1';
  } catch {
    return false;
  }
}

export function isNetworkOrOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (!err) return false;

  const obj = typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const name = typeof obj?.name === 'string' ? obj.name : '';
  const status = typeof obj?.status === 'number' ? obj.status : undefined;
  const rawMessage =
    typeof err === 'string'
      ? err
      : typeof obj?.message === 'string'
      ? obj.message
      : '';
  const msg = rawMessage.toLowerCase();

  if (
    name === 'AuthRetryableFetchError' ||
    name === 'TypeError' ||
    name === 'AbortError' ||
    status === 0
  ) {
    return true;
  }

  return (
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('load failed') ||
    msg.includes('fetch') ||
    msg.includes('timeout') ||
    msg.includes('offline') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound') ||
    msg.includes('dns')
  );
}

export function isAuthInvalidError(err: unknown): boolean {
  if (isNetworkOrOfflineError(err)) return false;
  if (!err) return false;

  const obj = typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const status = typeof obj?.status === 'number' ? obj.status : undefined;
  const rawMessage =
    typeof err === 'string'
      ? err
      : typeof obj?.message === 'string'
      ? obj.message
      : '';
  const msg = rawMessage.toLowerCase();

  if (status === 401 || status === 403) {
    return true;
  }

  return (
    msg.includes('invalid jwt') ||
    msg.includes('jwt expired') ||
    msg.includes('user from sub claim') ||
    msg.includes('session_not_found') ||
    msg.includes('refresh_token_not_found') ||
    msg.includes('invalid refresh token') ||
    msg.includes('bad_jwt') ||
    msg.includes('auth session missing') ||
    msg.includes('not authenticated')
  );
}

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (m.includes('email not confirmed'))
    return 'E-mail ainda não confirmado. Verifique sua caixa de entrada (ou spam).';
  if (
    m.includes('user already registered') ||
    m.includes('already been registered')
  )
    return 'Este e-mail já está cadastrado. Use a aba "Login".';
  if (m.includes('password should be at least'))
    return 'A senha é muito curta (mínimo de 6 caracteres).';
  if (
    m.includes('rate limit') ||
    m.includes('too many') ||
    m.includes('over_email_send_rate_limit')
  ) {
    if (m.includes('email') || m.includes('send')) {
      return 'Limite de e-mails do Supabase atingido (máx. 2 por hora no plano grátis). Desative "Confirm email" no painel do Supabase (Authentication > Providers > Email) para cadastros instantâneos e ilimitados.';
    }
    return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos ou desative a confirmação de e-mail no painel do Supabase.';
  }
  if (m.includes('failed to fetch') || m.includes('network'))
    return 'Sem conexão com o servidor. Verifique sua internet.';
  if (m.includes('signups not allowed'))
    return 'Novos cadastros estão desativados neste projeto Supabase.';
  return message;
}

function getFingerprint(state: SyncState): string {
  try {
    return JSON.stringify({
      r: state.routines,
      w: state.workouts,
      c: state.customExercises,
      m: state.measurements,
      s: state.settings,
    });
  } catch {
    return '';
  }
}

// ==================== HOOK ====================

export function useSupabaseSync({
  state,
  seedState,
  applyRemoteState,
  resetLocalData,
}: UseSupabaseSyncOptions) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [status, setStatus] = useState<SyncStatus>(
    isSupabaseConfigured ? 'signed-out' : 'disabled'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [recoveryMode, setRecoveryMode] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;
  const seedStateRef = useRef(seedState);
  seedStateRef.current = seedState;
  const applyRef = useRef(applyRemoteState);
  applyRef.current = applyRemoteState;
  const resetRef = useRef(resetLocalData);
  resetRef.current = resetLocalData;

  const userRef = useRef<User | null>(null);
  const isPushingRef = useRef(false);
  const isPullingRef = useRef(false);
  const hasPendingPushRef = useRef(false);
  const lastPushedFpRef = useRef('');
  const lastPulledFpRef = useRef('');
  const firstDirtyAtRef = useRef(0);
  const localPushTimestampRef = useRef(0);
  const pushTimerRef = useRef<number | null>(null);
  const pullTimerRef = useRef<number | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);

  // Constantes de auto-salvamento no padrão Google Sheets
  const SAVE_DEBOUNCE_MS = 1500; // 1.5s de pausa na edição
  const MAX_WAIT_MS = 4000; // Máximo de 4s em digitação contínua

  // ---------- SESSION CLEANUP ----------
  const stopSession = useCallback(() => {
    if (supabase && channelRef.current) {
      void supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    userRef.current = null;
    setUser(null);
    lastPushedFpRef.current = '';
    lastPulledFpRef.current = '';
    setLastError(null);
    setStatus(isSupabaseConfigured ? 'signed-out' : 'disabled');
  }, []);

  // ---------- PUSH (Local -> Cloud) ----------
  const push = useCallback(
    async (opts?: { force?: boolean }): Promise<void> => {
      if (!supabase) return;
      if (isPushingRef.current) {
        hasPendingPushRef.current = true;
        return;
      }
      if (isPullingRef.current && !opts?.force) return;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        markPendingOfflinePush();
        setStatus('offline');
        return;
      }

      // Valida sessão atual diretamente com o Supabase Auth no servidor (preservando sessão local em erros de rede)
      let currentUser: User | null = null;
      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError) {
          if (isNetworkOrOfflineError(authError)) {
            console.warn(
              '[Tatagan Cloud] Push adiado (offline/erro de rede): mantendo sessão local.'
            );
            markPendingOfflinePush();
            setStatus('offline');
            return;
          }
          if (isAuthInvalidError(authError)) {
            console.warn(
              '[Tatagan Cloud] Push ignorado: usuário não autenticado no servidor.'
            );
            stopSession();
            return;
          }
          if (userRef.current) {
            markPendingOfflinePush();
            setStatus('offline');
            return;
          }
          stopSession();
          return;
        }

        currentUser = authData?.user ?? null;
      } catch (err) {
        if (isNetworkOrOfflineError(err) || userRef.current) {
          console.warn(
            '[Tatagan Cloud] Push adiado (erro de rede em getUser): mantendo sessão local.'
          );
          markPendingOfflinePush();
          setStatus('offline');
          return;
        }
        stopSession();
        return;
      }

      if (!currentUser) {
        if (
          typeof navigator !== 'undefined' &&
          navigator.onLine === false &&
          userRef.current
        ) {
          markPendingOfflinePush();
          setStatus('offline');
          return;
        }
        console.warn(
          '[Tatagan Cloud] Push ignorado: usuário não autenticado no servidor.'
        );
        stopSession();
        return;
      }

      userRef.current = currentUser;
      setUser(currentUser);

      const currentState = stateRef.current;
      const currentFp = getFingerprint(currentState);
      if (!currentFp) return;

      if (!opts?.force) {
        if (
          currentFp === lastPushedFpRef.current ||
          currentFp === lastPulledFpRef.current
        ) {
          return;
        }
      }

      isPushingRef.current = true;
      localPushTimestampRef.current = Date.now();
      setStatus('syncing');

      try {
        const now = new Date().toISOString();
        const rows = [
          {
            user_id: currentUser.id,
            collection: 'settings',
            item_id: 'main',
            data: currentState.settings,
            sort_key: 0,
            updated_at: now,
          },
          {
            user_id: currentUser.id,
            collection: 'routine',
            item_id: 'all',
            data: currentState.routines,
            sort_key: 0,
            updated_at: now,
          },
          {
            user_id: currentUser.id,
            collection: 'workout',
            item_id: 'all',
            data: currentState.workouts,
            sort_key: 0,
            updated_at: now,
          },
          {
            user_id: currentUser.id,
            collection: 'custom_exercise',
            item_id: 'all',
            data: currentState.customExercises,
            sort_key: 0,
            updated_at: now,
          },
          {
            user_id: currentUser.id,
            collection: 'measurement',
            item_id: 'all',
            data: currentState.measurements,
            sort_key: 0,
            updated_at: now,
          },
        ];

        console.log('[Tatagan Cloud] Enviando dados para o Supabase...', {
          userId: currentUser.id,
          rotinas: currentState.routines.length,
          treinos: currentState.workouts.length,
        });

        const { error } = await supabase
          .from(SYNC_TABLE)
          .upsert(rows, { onConflict: 'user_id,collection,item_id' });

        if (error) {
          console.error('[Tatagan Cloud] Erro no envio (push):', error);
          throw error;
        }

        console.log('[Tatagan Cloud] Dados salvos com sucesso na nuvem!');
        clearPendingOfflinePush();
        lastPushedFpRef.current = currentFp;
        firstDirtyAtRef.current = 0;
        setLastError(null);
        setLastSyncedAt(Date.now());
        setStatus(navigator.onLine === false ? 'offline' : 'synced');
      } catch (err: any) {
        console.error('[Tatagan Cloud] Falha no push:', err);
        if (isNetworkOrOfflineError(err)) {
          markPendingOfflinePush();
          setLastError(null);
          setStatus('offline');
        } else {
          const rawMsg = err?.message || '';
          let displayMsg = rawMsg || 'Falha ao salvar na nuvem.';
          if (rawMsg.includes('row-level security') || rawMsg.includes('42501')) {
            displayMsg =
              'Erro de RLS no Supabase. Execute o script supabase_reset_all.sql no SQL Editor.';
          }
          setLastError(displayMsg);
          setStatus('error');
        }
      } finally {
        isPushingRef.current = false;
        if (hasPendingPushRef.current) {
          hasPendingPushRef.current = false;
          if (typeof navigator === 'undefined' || navigator.onLine !== false) {
            window.setTimeout(() => void push(), 100);
          }
        }
      }
    },
    [stopSession]
  );

  // ---------- PULL (Cloud -> Local) ----------
  const pull = useCallback(
    async (opts?: { force?: boolean; isInitial?: boolean }): Promise<void> => {
      if (!supabase) return;
      if (isPullingRef.current && !opts?.force) return;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setStatus('offline');
        return;
      }

      let currentUser: User | null = null;
      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError) {
          if (isNetworkOrOfflineError(authError)) {
            console.warn(
              '[Tatagan Cloud] Pull adiado (offline/erro de rede): mantendo sessão local.'
            );
            setStatus('offline');
            return;
          }
          if (isAuthInvalidError(authError)) {
            console.warn(
              '[Tatagan Cloud] Pull ignorado: usuário não autenticado no servidor.'
            );
            stopSession();
            return;
          }
          if (userRef.current) {
            setStatus('offline');
            return;
          }
          stopSession();
          return;
        }

        currentUser = authData?.user ?? null;
      } catch (err) {
        if (isNetworkOrOfflineError(err) || userRef.current) {
          console.warn(
            '[Tatagan Cloud] Pull adiado (erro de rede em getUser): mantendo sessão local.'
          );
          setStatus('offline');
          return;
        }
        stopSession();
        return;
      }

      if (!currentUser) {
        if (
          typeof navigator !== 'undefined' &&
          navigator.onLine === false &&
          userRef.current
        ) {
          setStatus('offline');
          return;
        }
        console.warn(
          '[Tatagan Cloud] Pull ignorado: usuário não autenticado no servidor.'
        );
        stopSession();
        return;
      }

      userRef.current = currentUser;
      setUser(currentUser);

      isPullingRef.current = true;
      setStatus('syncing');

      try {
        console.log('[Tatagan Cloud] Buscando dados do Supabase...', {
          userId: currentUser.id,
        });

        const { data, error } = await supabase
          .from(SYNC_TABLE)
          .select('collection, item_id, data, updated_at')
          .eq('user_id', currentUser.id);

        if (error) {
          console.error('[Tatagan Cloud] Erro na busca (pull):', error);
          throw error;
        }

        console.log(
          '[Tatagan Cloud] Dados recebidos do Supabase:',
          data?.length || 0,
          'registros'
        );

        // Se for o primeiro login e o banco estiver 100% vazio, faz upload dos dados locais para inicializar a conta
        if (opts?.isInitial && (!data || data.length === 0)) {
          console.log(
            '[Tatagan Cloud] Banco na nuvem vazio para esta conta. Inicializando com dados locais...'
          );
          isPullingRef.current = false;
          void push({ force: true });
          return;
        }

        if (data && data.length > 0) {
          const settingsRow = data.find(
            (r) => r.collection === 'settings' && r.item_id === 'main'
          );
          const routineRow = data.find(
            (r) => r.collection === 'routine' && r.item_id === 'all'
          );
          const workoutRow = data.find(
            (r) => r.collection === 'workout' && r.item_id === 'all'
          );
          const customRow = data.find(
            (r) => r.collection === 'custom_exercise' && r.item_id === 'all'
          );
          const measureRow = data.find(
            (r) => r.collection === 'measurement' && r.item_id === 'all'
          );

          // Suporte retrocompatível caso existam linhas individuais legadas
          const legacyRoutines = data
            .filter((r) => r.collection === 'routine' && r.item_id !== 'all')
            .map((r) => r.data as Routine);
          const legacyWorkouts = data
            .filter((r) => r.collection === 'workout' && r.item_id !== 'all')
            .map((r) => r.data as CompletedWorkout);

          const remoteRoutines = routineRow
            ? (routineRow.data as Routine[])
            : legacyRoutines.length > 0
            ? legacyRoutines
            : seedStateRef.current.routines;

          const remoteWorkouts = workoutRow
            ? (workoutRow.data as CompletedWorkout[])
            : legacyWorkouts.length > 0
            ? legacyWorkouts
            : seedStateRef.current.workouts;

          const remoteState: SyncState = {
            settings:
              (settingsRow?.data as SyncedSettings) ||
              seedStateRef.current.settings,
            routines: remoteRoutines,
            workouts: remoteWorkouts,
            customExercises:
              (customRow?.data as Exercise[]) ||
              seedStateRef.current.customExercises,
            measurements:
              (measureRow?.data as BodyMeasurement[]) ||
              seedStateRef.current.measurements,
          };

          const remoteFp = getFingerprint(remoteState);
          const currentLocalFp = getFingerprint(stateRef.current);

          // Se o usuário estiver no meio de edições locais pendentes (modelo Google Sheets ou offline), não sobrescreve
          const isLocallyDirty =
            hasPendingOfflinePush() ||
            Boolean(
              currentLocalFp &&
                lastPushedFpRef.current &&
                currentLocalFp !== lastPushedFpRef.current
            );

          if (isLocallyDirty && !opts?.force) {
            console.log(
              '[Tatagan Cloud] Pull pausado: alterações locais pendentes de salvamento.'
            );
            return;
          }

          // Aplica dados da nuvem se forem diferentes ou se for pull forçado
          if (opts?.force || (remoteFp && remoteFp !== currentLocalFp)) {
            console.log(
              '[Tatagan Cloud] Aplicando dados da nuvem ao aparelho!',
              {
                rotinas: remoteState.routines.length,
                treinos: remoteState.workouts.length,
              }
            );
            lastPulledFpRef.current = remoteFp;
            lastPushedFpRef.current = remoteFp;
            applyRef.current(remoteState);
          } else {
            console.log(
              '[Tatagan Cloud] Aparelho já está alinhado com a nuvem.'
            );
          }
        }

        setLastError(null);
        setLastSyncedAt(Date.now());
        setStatus(navigator.onLine === false ? 'offline' : 'synced');
      } catch (err: any) {
        console.error('[Tatagan Cloud] Falha no pull:', err);
        if (isNetworkOrOfflineError(err)) {
          setLastError(null);
          setStatus('offline');
        } else {
          setLastError(err?.message || 'Falha ao baixar da nuvem.');
          setStatus('error');
        }
      } finally {
        isPullingRef.current = false;
      }
    },
    [push, stopSession]
  );

  // ---------- SESSION MANAGEMENT & REALTIME ----------
  const startSession = useCallback(
    (nextUser: User) => {
      if (!supabase) return;
      userRef.current = nextUser;
      setUser(nextUser);

      // Limpa canal anterior se houver
      if (channelRef.current) {
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }

      // Se houver pendências offline salvas antes do fechamento, envia antes de puxar da nuvem
      if (hasPendingOfflinePush()) {
        void push({ force: true }).then(() => void pull());
      } else {
        // Realiza o primeiro pull limpo da nuvem com force=true
        void pull({ force: true, isInitial: true });
      }

      // Configura canal em tempo real para sincronização instantânea
      channelRef.current = supabase
        .channel(`tatagan-realtime-${nextUser.id}-${Date.now()}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: SYNC_TABLE,
          },
          (payload) => {
            const newRow = payload.new as { user_id?: string } | undefined;
            const oldRow = payload.old as { user_id?: string } | undefined;
            const rowUid = newRow?.user_id || oldRow?.user_id;

            // Só processa evento se pertencer a este usuário
            if (rowUid && rowUid !== nextUser.id) return;

            // Se o próprio cliente acabou de enviar alterações (menos de 2s), ignora o eco
            if (Date.now() - localPushTimestampRef.current < 2000) {
              return;
            }

            console.log(
              '[Tatagan Cloud] Atualização recebida via Realtime de outro dispositivo!'
            );
            // Modelo Google Sheets: só busca da nuvem se o usuário não estiver com digitação local pendente
            const currentFp = getFingerprint(stateRef.current);
            const isLocallyDirty =
              currentFp &&
              lastPushedFpRef.current &&
              currentFp !== lastPushedFpRef.current;

            if (!isLocallyDirty) {
              if (pullTimerRef.current) clearTimeout(pullTimerRef.current);
              pullTimerRef.current = window.setTimeout(() => {
                void pull();
              }, 1200);
            }
          }
        )
        .subscribe((subStatus) => {
          console.log('[Tatagan Cloud] Status Realtime:', subStatus);
        });
    },
    [pull, push]
  );

  // ---------- AUTH LISTENER ----------
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let isMounted = true;

    const initAuth = async () => {
      try {
        const { data: sessionData } = await client.auth.getSession();
        if (!isMounted) return;
        const localSessionUser = sessionData?.session?.user ?? null;

        // Se o aparelho abrir sem internet, preserva a sessão salva localmente sem derrubar o usuário
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          if (localSessionUser) {
            userRef.current = localSessionUser;
            setUser(localSessionUser);
            setStatus('offline');
          } else {
            stopSession();
          }
          return;
        }

        // Valida a sessão diretamente com o servidor Supabase Auth quando online
        try {
          const { data, error } = await client.auth.getUser();
          if (!isMounted) return;
          if (error || !data.user) {
            if (error && isNetworkOrOfflineError(error)) {
              if (localSessionUser) {
                userRef.current = localSessionUser;
                setUser(localSessionUser);
                setStatus('offline');
              } else {
                stopSession();
              }
            } else {
              // Token inválido, expirado ou usuário excluído do banco
              await client.auth.signOut();
              try {
                localStorage.removeItem('tatagan-auth');
              } catch {
                // ignore
              }
              stopSession();
            }
          } else {
            startSession(data.user);
          }
        } catch (err) {
          if (!isMounted) return;
          if (localSessionUser && isNetworkOrOfflineError(err)) {
            userRef.current = localSessionUser;
            setUser(localSessionUser);
            setStatus('offline');
          } else if (localSessionUser) {
            userRef.current = localSessionUser;
            setUser(localSessionUser);
            setStatus('offline');
          } else {
            stopSession();
          }
        }
      } finally {
        if (isMounted) setAuthReady(true);
      }
    };

    void initAuth();

    const { data: authListener } = client.auth.onAuthStateChange(
      (event, session) => {
        if (!isMounted) return;
        if (event === 'PASSWORD_RECOVERY') {
          setRecoveryMode(true);
        }

        const sessionUser = session?.user ?? null;
        if (sessionUser && userRef.current?.id !== sessionUser.id) {
          startSession(sessionUser);
        } else if (
          !sessionUser &&
          (event === 'SIGNED_OUT' ||
            (userRef.current &&
              (typeof navigator === 'undefined' || navigator.onLine !== false)))
        ) {
          stopSession();
        }
      }
    );

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
      if (pullTimerRef.current) clearTimeout(pullTimerRef.current);
    };
  }, [startSession, stopSession]);

  // ---------- AUTO-SAVE MODELO GOOGLE SHEETS (Debounce 1.5s + Max Wait 4s) ----------
  useEffect(() => {
    if (!user) return;

    const currentFp = getFingerprint(state);
    if (!currentFp) return;

    // Detecta se houve alteração nos dados locais
    if (currentFp !== lastPushedFpRef.current) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        markPendingOfflinePush();
        setStatus('offline');
        if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
        return;
      }

      // 1) Feedback visual imediato igual ao Google Sheets ("Salvando...")
      setStatus('syncing');

      if (!firstDirtyAtRef.current) {
        firstDirtyAtRef.current = Date.now();
      }

      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);

      // 2) Se o usuário estiver editando sem pausa há mais de 4s, salva em lote
      if (Date.now() - firstDirtyAtRef.current >= MAX_WAIT_MS) {
        firstDirtyAtRef.current = 0;
        void push();
      } else {
        // 3) Aguarda 1.5s de pausa na digitação/edição para salvar suavemente
        pushTimerRef.current = window.setTimeout(() => {
          firstDirtyAtRef.current = 0;
          void push();
        }, SAVE_DEBOUNCE_MS);
      }
    }

    return () => {
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
    };
  }, [state, user, push]);

  // ---------- LISTENERS DE REDE, FOCO & UNLOAD + SINCRONIZAÇÃO EM SEGUNDO PLANO ----------
  useEffect(() => {
    if (!user) return;

    const handleFocusOrVisible = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setStatus('offline');
        return;
      }
      if (document.visibilityState === 'visible') {
        const currentFp = getFingerprint(stateRef.current);
        const isLocallyDirty =
          hasPendingOfflinePush() ||
          Boolean(currentFp && currentFp !== lastPushedFpRef.current);

        // Se houver edições pendentes, salva; caso contrário, checa novidades da nuvem
        if (isLocallyDirty) {
          void push({ force: true });
        } else {
          const elapsedSinceLastSync = Date.now() - (lastSyncedAt || 0);
          if (elapsedSinceLastSync >= 15000) {
            void pull();
          }
        }
      } else if (document.visibilityState === 'hidden') {
        // Ao minimizar ou trocar de aba no smartphone/PC, salva pendências imediatamente
        const currentFp = getFingerprint(stateRef.current);
        if (currentFp && currentFp !== lastPushedFpRef.current) {
          void push({ force: true });
        }
      }
    };

    const handleBeforeUnload = () => {
      const currentFp = getFingerprint(stateRef.current);
      if (currentFp && currentFp !== lastPushedFpRef.current) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          markPendingOfflinePush();
        } else {
          void push({ force: true });
        }
      }
    };

    const handleOnline = () => {
      setStatus('syncing');
      if (!channelRef.current && userRef.current) {
        startSession(userRef.current);
        return;
      }

      const currentFp = getFingerprint(stateRef.current);
      const isLocallyDirty =
        hasPendingOfflinePush() ||
        Boolean(currentFp && currentFp !== lastPushedFpRef.current);

      if (isLocallyDirty) {
        void push({ force: true }).then(() => void pull());
      } else {
        void pull({ force: true });
      }
    };

    const handleOffline = () => setStatus('offline');

    // Intervalo suave em segundo plano a cada 15s (só busca se não estiver com edições locais)
    const syncInterval = window.setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setStatus('offline');
        return;
      }
      if (document.visibilityState === 'visible') {
        const currentFp = getFingerprint(stateRef.current);
        if (
          hasPendingOfflinePush() ||
          (currentFp && currentFp !== lastPushedFpRef.current)
        ) {
          void push();
        } else {
          void pull();
        }
      }
    }, 15000);

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearInterval(syncInterval);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [user, lastSyncedAt, pull, push, startSession]);

  // ==================== AUTH PUBLIC METHODS ====================

  const signIn = async (
    email: string,
    password: string
  ): Promise<AuthResult> => {
    if (!supabase) return { ok: false, error: 'Supabase não configurado.' };
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) return { ok: false, error: translateAuthError(error.message) };
    if (data.user) {
      startSession(data.user);
    }
    return { ok: true };
  };

  const signUp = async (
    email: string,
    password: string,
    displayName: string
  ): Promise<AuthResult> => {
    if (!supabase) return { ok: false, error: 'Supabase não configurado.' };
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { display_name: displayName },
        emailRedirectTo: window.location.origin,
      },
    });

    if (error) return { ok: false, error: translateAuthError(error.message) };

    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      return {
        ok: false,
        error: 'Este e-mail já está cadastrado. Use a aba "Login".',
      };
    }

    if (!data.session) {
      return {
        ok: true,
        info: 'Conta criada! Verifique seu e-mail caso a confirmação seja exigida, ou faça login.',
      };
    }

    if (data.user) {
      startSession(data.user);
    }
    return { ok: true };
  };

  const signOut = async () => {
    if (!supabase) return;
    try {
      await push({ force: true });
    } catch {
      // ignora falha de envio ao sair
    }
    clearPendingOfflinePush();
    stopSession();
    resetRef.current();
    await supabase.auth.signOut();
    try {
      localStorage.removeItem('tatagan-auth');
    } catch {
      // ignore
    }
  };

  const requestPasswordReset = async (email: string): Promise<AuthResult> => {
    if (!supabase) return { ok: false, error: 'Supabase não configurado.' };
    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      {
        redirectTo: window.location.origin,
      }
    );
    if (error) return { ok: false, error: translateAuthError(error.message) };
    return {
      ok: true,
      info: 'Se o e-mail estiver cadastrado, enviamos as instruções de recuperação.',
    };
  };

  const updatePassword = async (newPassword: string): Promise<AuthResult> => {
    if (!supabase) return { ok: false, error: 'Supabase não configurado.' };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, error: translateAuthError(error.message) };
    setRecoveryMode(false);
    return { ok: true, info: 'Senha atualizada com sucesso!' };
  };

  const syncNow = async () => {
    const currentFp = getFingerprint(stateRef.current);
    const isLocallyDirty =
      hasPendingOfflinePush() ||
      Boolean(
        currentFp &&
          lastPushedFpRef.current &&
          currentFp !== lastPushedFpRef.current
      );

    if (isLocallyDirty) {
      await push({ force: true });
      await pull();
    } else {
      await pull({ force: true });
      await push({ force: true });
    }
  };

  return {
    configured: isSupabaseConfigured,
    authReady,
    user,
    status,
    lastSyncedAt,
    lastError,
    recoveryMode,
    setRecoveryMode,
    signIn,
    signUp,
    signOut,
    requestPasswordReset,
    updatePassword,
    syncNow,
    pushToCloud: () => push({ force: true }),
    pullFromCloud: () => pull({ force: true }),
  };
}
