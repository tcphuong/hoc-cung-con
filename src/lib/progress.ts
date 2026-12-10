import { atom, computed } from 'nanostores';

export type ProfileId = 'lop-1' | 'lop-3';

export interface ProfileProgress {
  stars: number;
  completedLessons: Record<string, number>; // key -> count or best quiz score
  examBestScores: Record<string, Record<number, number>>; // "lop-3/toan/hoc-ky-1" -> { 1: 9.5 }
  lastActiveDate: string | null;
  streakDays: number;
}

export interface ProgressState {
  version: 1;
  activeProfile: ProfileId;
  profiles: Record<ProfileId, ProfileProgress>;
}

const STORAGE_KEY = 'hcc_progress_v1';

function emptyProfile(): ProfileProgress {
  return {
    stars: 0,
    completedLessons: {},
    examBestScores: {},
    lastActiveDate: null,
    streakDays: 0,
  };
}

function defaultState(): ProgressState {
  return {
    version: 1,
    activeProfile: 'lop-3',
    profiles: {
      'lop-1': emptyProfile(),
      'lop-3': emptyProfile(),
    },
  };
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadInitialState(): ProgressState {
  if (typeof window === 'undefined') return defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    return {
      version: 1,
      activeProfile: parsed.activeProfile === 'lop-1' ? 'lop-1' : 'lop-3',
      profiles: {
        'lop-1': { ...emptyProfile(), ...(parsed.profiles?.['lop-1'] ?? {}) },
        'lop-3': { ...emptyProfile(), ...(parsed.profiles?.['lop-3'] ?? {}) },
      },
    };
  } catch {
    return defaultState();
  }
}

export const progressStore = atom<ProgressState>(loadInitialState());

export const activeProfileStore = computed(progressStore, (s) => s.activeProfile);
export const activeProgressStore = computed(progressStore, (s) => s.profiles[s.activeProfile]);

function persist(next: ProgressState): void {
  progressStore.set(next);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
}

function touchStreak(p: ProfileProgress): ProfileProgress {
  const today = todayIso();
  if (p.lastActiveDate === today) return p;
  if (!p.lastActiveDate) {
    return { ...p, lastActiveDate: today, streakDays: 1 };
  }
  const prev = new Date(`${p.lastActiveDate}T00:00:00Z`);
  const cur = new Date(`${today}T00:00:00Z`);
  const diffDays = Math.round((cur.getTime() - prev.getTime()) / 86400000);
  return {
    ...p,
    lastActiveDate: today,
    streakDays: diffDays === 1 ? p.streakDays + 1 : 1,
  };
}

export function setActiveProfile(profile: ProfileId): void {
  const s = progressStore.get();
  if (s.activeProfile === profile) return;
  persist({ ...s, activeProfile: profile });
}

export function addStars(amount: number, grade?: ProfileId): void {
  const s = progressStore.get();
  const target = grade ?? s.activeProfile;
  const cur = touchStreak(s.profiles[target]);
  persist({
    ...s,
    profiles: {
      ...s.profiles,
      [target]: { ...cur, stars: Math.max(0, cur.stars + amount) },
    },
  });
}

export function recordLessonActivity(lessonKey: string, scoreDelta = 1, grade?: ProfileId): void {
  const s = progressStore.get();
  const target = grade ?? s.activeProfile;
  const cur = touchStreak(s.profiles[target]);
  const prev = cur.completedLessons[lessonKey] ?? 0;
  persist({
    ...s,
    profiles: {
      ...s.profiles,
      [target]: {
        ...cur,
        stars: cur.stars + scoreDelta,
        completedLessons: {
          ...cur.completedLessons,
          [lessonKey]: prev + scoreDelta,
        },
      },
    },
  });
}

export function recordExamScore(examSetKey: string, examId: number, score: number, grade?: ProfileId): void {
  const s = progressStore.get();
  const target = grade ?? s.activeProfile;
  const cur = touchStreak(s.profiles[target]);
  const existingSet = cur.examBestScores[examSetKey] ?? {};
  const prevBest = existingSet[examId] ?? null;

  let starGain = 0;
  let nextBest = prevBest;
  if (prevBest === null || score > prevBest) {
    starGain = Math.max(0, Math.round(score) - Math.round(prevBest ?? 0));
    nextBest = score;
  }

  persist({
    ...s,
    profiles: {
      ...s.profiles,
      [target]: {
        ...cur,
        stars: cur.stars + starGain,
        examBestScores: {
          ...cur.examBestScores,
          [examSetKey]: {
            ...existingSet,
            [examId]: nextBest ?? score,
          },
        },
      },
    },
  });
}

export function exportProgressJson(): string {
  return JSON.stringify(progressStore.get(), null, 2);
}

export function importProgressJson(raw: string): { ok: boolean; error?: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    if (parsed.version !== 1 || !parsed.profiles) {
      return { ok: false, error: 'File sao lưu không đúng định dạng Học Cùng Con.' };
    }
    const next: ProgressState = {
      version: 1,
      activeProfile: parsed.activeProfile === 'lop-1' ? 'lop-1' : 'lop-3',
      profiles: {
        'lop-1': { ...emptyProfile(), ...(parsed.profiles['lop-1'] ?? {}) },
        'lop-3': { ...emptyProfile(), ...(parsed.profiles['lop-3'] ?? {}) },
      },
    };
    persist(next);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Không đọc được nội dung JSON.' };
  }
}

export function resetProfileProgress(profile: ProfileId): void {
  const s = progressStore.get();
  persist({
    ...s,
    profiles: {
      ...s.profiles,
      [profile]: emptyProfile(),
    },
  });
}
