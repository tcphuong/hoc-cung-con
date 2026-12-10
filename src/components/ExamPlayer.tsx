import { useStore } from '@nanostores/preact';
import { useState } from 'preact/hooks';
import confetti from 'canvas-confetti';
import { playSfx } from '../lib/audio';
import { progressStore, recordExamScore, type ProfileId } from '../lib/progress';

export type ExamQuestion =
  | {
      id: string;
      num: number;
      type: 'mcq';
      points: number;
      section?: string;
      text: string;
      mediaHtml?: string;
      options: { key: string; text: string }[];
      answer: string;
      explain?: string;
    }
  | {
      id: string;
      num: number;
      type: 'match';
      points: number;
      section?: string;
      text: string;
      mediaHtml?: string;
      leftItems: { id: string; label: string }[];
      rightItems: { id: string; label: string }[];
      answer: Record<string, string>;
      explain?: string;
    }
  | {
      id: string;
      num: number;
      type: 'tf';
      points: number;
      section?: string;
      text: string;
      mediaHtml?: string;
      items: { id: string; text: string; answer: 'Đ' | 'S' }[];
      explain?: string;
    }
  | {
      id: string;
      num: number;
      type: 'order';
      points: number;
      section?: string;
      text: string;
      mediaHtml?: string;
      items: { id: string; text: string; answer: string }[];
      explain?: string;
    }
  | {
      id: string;
      num: number;
      type: 'fill';
      points: number;
      section?: string;
      text: string;
      mediaHtml?: string;
      wordBank: string[];
      parts: (string | { blankIndex: number; answer: string })[];
      explain?: string;
    }
  | {
      id: string;
      num: number;
      type: 'checkbox';
      points: number;
      section?: string;
      text: string;
      mediaHtml?: string;
      items: { id: string; text: string; correct: boolean }[];
      explain?: string;
    }
  | {
      id: string;
      num: number;
      type: 'essay';
      points: number;
      section?: string;
      text: string;
      mediaHtml?: string;
      subPrompt?: string;
      sampleAnswer: string;
      scoreSteps: number[];
      explain?: string;
    };

export interface ExamItem {
  id: number;
  title: string;
  subtitle: string;
  questions: ExamQuestion[];
}

export interface ExamSetData {
  grade: ProfileId;
  subject: string;
  termSlug: string;
  termLabel: string;
  title: string;
  subtitle: string;
  emoji: string;
  theme: 'sky' | 'indigo' | 'rose' | 'emerald' | 'violet' | 'amber';
  exams: ExamItem[];
}

const THEMES = {
  sky: {
    iconBg: 'bg-sky-500',
    titleText: 'text-sky-900',
    tabActive: 'bg-sky-600 text-white shadow-sm',
    cardBorder: 'border-sky-200',
    badge: 'bg-sky-100 text-sky-800',
    section: 'text-sky-800',
    progress: 'text-sky-700',
  },
  indigo: {
    iconBg: 'bg-indigo-500',
    titleText: 'text-indigo-900',
    tabActive: 'bg-indigo-600 text-white shadow-sm',
    cardBorder: 'border-indigo-200',
    badge: 'bg-indigo-100 text-indigo-800',
    section: 'text-indigo-800',
    progress: 'text-indigo-700',
  },
  rose: {
    iconBg: 'bg-rose-500',
    titleText: 'text-rose-900',
    tabActive: 'bg-rose-600 text-white shadow-sm',
    cardBorder: 'border-rose-200',
    badge: 'bg-rose-100 text-rose-800',
    section: 'text-rose-800',
    progress: 'text-rose-700',
  },
  emerald: {
    iconBg: 'bg-emerald-500',
    titleText: 'text-emerald-900',
    tabActive: 'bg-emerald-600 text-white shadow-sm',
    cardBorder: 'border-emerald-200',
    badge: 'bg-emerald-100 text-emerald-800',
    section: 'text-emerald-800',
    progress: 'text-emerald-700',
  },
  violet: {
    iconBg: 'bg-violet-500',
    titleText: 'text-violet-900',
    tabActive: 'bg-violet-600 text-white shadow-sm',
    cardBorder: 'border-violet-200',
    badge: 'bg-violet-100 text-violet-800',
    section: 'text-violet-800',
    progress: 'text-violet-700',
  },
  amber: {
    iconBg: 'bg-amber-500',
    titleText: 'text-amber-900',
    tabActive: 'bg-amber-600 text-white shadow-sm',
    cardBorder: 'border-amber-200',
    badge: 'bg-amber-100 text-amber-800',
    section: 'text-amber-800',
    progress: 'text-amber-700',
  },
} as const;

interface ExamAttemptState {
  answers: Record<string, unknown>;
  submitted: boolean;
  essayScores: Record<string, number>;
}

function evaluateQuestion(q: ExamQuestion, st: ExamAttemptState): { earned: number; full: boolean } {
  const ans = st.answers[q.id];
  if (q.type === 'mcq') {
    const ok = ans === q.answer;
    return { earned: ok ? q.points : 0, full: ok };
  }
  if (q.type === 'match') {
    const cur = (ans as Record<string, string>) || {};
    const keys = Object.keys(q.answer);
    let hits = 0;
    keys.forEach((k) => {
      if (cur[k] === q.answer[k]) hits++;
    });
    const earned = Number(((hits / Math.max(1, keys.length)) * q.points).toFixed(2));
    return { earned, full: hits === keys.length };
  }
  if (q.type === 'tf' || q.type === 'order') {
    const cur = (ans as Record<string, string>) || {};
    let hits = 0;
    q.items.forEach((it) => {
      if (cur[it.id] === it.answer) hits++;
    });
    const earned = Number(((hits / Math.max(1, q.items.length)) * q.points).toFixed(2));
    return { earned, full: hits === q.items.length };
  }
  if (q.type === 'fill') {
    const cur = (ans as Record<number, string>) || {};
    const blanks = q.parts.filter((p): p is { blankIndex: number; answer: string } => typeof p === 'object');
    let hits = 0;
    blanks.forEach((b) => {
      if (cur[b.blankIndex] === b.answer) hits++;
    });
    const earned = Number(((hits / Math.max(1, blanks.length)) * q.points).toFixed(2));
    return { earned, full: hits === blanks.length };
  }
  if (q.type === 'checkbox') {
    const cur = (ans as Record<string, boolean>) || {};
    const correctCount = q.items.filter((it) => it.correct).length || 1;
    const step = q.points / correctCount;
    let score = 0;
    q.items.forEach((it) => {
      const checked = !!cur[it.id];
      if (it.correct && checked) score += step;
      if (!it.correct && checked) score -= step;
    });
    score = Number(Math.max(0, Math.min(q.points, score)).toFixed(2));
    return { earned: score, full: score >= q.points - 0.001 };
  }
  if (q.type === 'essay') {
    const sc = st.essayScores[q.id] ?? 0;
    return { earned: sc, full: sc === q.points };
  }
  return { earned: 0, full: false };
}

function computeTotal(exam: ExamItem, st: ExamAttemptState): number {
  let total = 0;
  for (const q of exam.questions) {
    total += evaluateQuestion(q, st).earned;
  }
  return Number(total.toFixed(2));
}

export default function ExamPlayer({ data }: { data: ExamSetData }) {
  const T = THEMES[data.theme] ?? THEMES.sky;
  const examSetKey = `${data.grade}/${data.subject}/${data.termSlug}`;
  const allProgress = useStore(progressStore);
  const savedBest = allProgress.profiles[data.grade]?.examBestScores[examSetKey] ?? {};

  const [currentExamId, setCurrentExamId] = useState<number>(data.exams[0]?.id ?? 1);
  const [fontScale, setFontScale] = useState<'normal' | 'large' | 'xl'>('normal');
  const [attempts, setAttempts] = useState<Record<number, ExamAttemptState>>(() =>
    Object.fromEntries(data.exams.map((e) => [e.id, { answers: {}, submitted: false, essayScores: {} }]))
  );

  const exam = data.exams.find((e) => e.id === currentExamId) ?? data.exams[0];
  const st = attempts[exam.id] ?? { answers: {}, submitted: false, essayScores: {} };

  const updateAttempt = (updater: (prev: ExamAttemptState) => ExamAttemptState) => {
    setAttempts((prev) => ({
      ...prev,
      [exam.id]: updater(prev[exam.id] ?? { answers: {}, submitted: false, essayScores: {} }),
    }));
  };

  const setAnswer = (qId: string, val: unknown) => {
    updateAttempt((prev) => ({
      ...prev,
      answers: { ...prev.answers, [qId]: val },
    }));
  };

  const setNestedAnswer = (qId: string, key: string | number, val: unknown) => {
    updateAttempt((prev) => {
      const cur = (prev.answers[qId] as Record<string | number, unknown>) || {};
      return {
        ...prev,
        answers: { ...prev.answers, [qId]: { ...cur, [key]: val } },
      };
    });
  };

  const handleSubmit = () => {
    const nextState: ExamAttemptState = { ...st, submitted: true };
    updateAttempt(() => nextState);
    const total = computeTotal(exam, nextState);
    recordExamScore(examSetKey, exam.id, total, data.grade);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (total >= 7) {
      playSfx('success');
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
    }
  };

  const handleReset = () => {
    updateAttempt(() => ({ answers: {}, submitted: false, essayScores: {} }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const answeredCount = exam.questions.reduce((acc, q) => {
    const a = st.answers[q.id];
    if (!a) return acc;
    if (typeof a === 'string' && a.trim().length > 0) return acc + 1;
    if (typeof a === 'object' && Object.values(a as Record<string, unknown>).some((v) => v !== '' && v !== false)) {
      return acc + 1;
    }
    return acc;
  }, 0);

  const totalScore = st.submitted ? computeTotal(exam, st) : 0;
  const hasEssay = exam.questions.some((q) => q.type === 'essay');
  const maxPoints = exam.questions.reduce((sum, q) => sum + q.points, 0);

  const scaleClass =
    fontScale === 'xl' ? 'text-xl-mode' : fontScale === 'large' ? 'text-large-mode' : '';

  return (
    <div class={`space-y-5 ${scaleClass}`}>
      {/* Header + Exam Tabs */}
      <section class="bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class={`w-12 h-12 rounded-2xl ${T.iconBg} text-white flex items-center justify-center text-2xl shadow-sm shrink-0`}>
              {data.emoji}
            </div>
            <div>
              <h1 class={`font-display text-xl sm:text-2xl font-black ${T.titleText} leading-tight`}>
                {data.title}
              </h1>
              <p class="text-xs sm:text-sm text-slate-500 font-medium">{data.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setFontScale((prev) => (prev === 'normal' ? 'large' : prev === 'large' ? 'xl' : 'normal'))
            }
            class="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs sm:text-sm font-bold transition cursor-pointer"
          >
            🔍 Cỡ chữ: {fontScale === 'normal' ? 'Vừa' : fontScale === 'large' ? 'Lớn' : 'Rất lớn'}
          </button>
        </div>

        <div class="flex gap-2 overflow-x-auto pb-1">
          {data.exams.map((item) => {
            const best = savedBest[item.id];
            const active = item.id === exam.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setCurrentExamId(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                class={`shrink-0 px-3.5 py-2 rounded-xl font-bold text-xs sm:text-sm transition cursor-pointer flex items-center gap-1.5 ${
                  active ? T.tabActive : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>📝 Đề {item.id}</span>
                <span
                  class={`text-xs px-2 py-0.5 rounded-full ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {best !== undefined ? `${best.toFixed(1)}đ` : 'Chưa làm'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Score Banner */}
      {st.submitted && (
        <div
          class={`rounded-2xl p-5 border-2 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
            totalScore >= 8
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div>
            <div class="text-xs font-extrabold uppercase tracking-wider opacity-80">Kết quả bài làm</div>
            <div class="font-display text-3xl sm:text-4xl font-black mt-1">
              {totalScore} / {maxPoints} điểm
            </div>
            <p class="text-sm sm:text-base mt-1 font-medium">
              {totalScore >= 8
                ? hasEssay
                  ? '🎉 Xuất sắc! Con nắm kiến thức rất vững (tự luận có thể bấm chấm thêm bên dưới).'
                  : '🎉 Xuất sắc! Con đã hoàn thành rất tốt đề thi này!'
                : hasEssay
                  ? '💪 Cố lên! Con xem lại các câu màu đỏ và đừng quên chấm phần Tự luận bên dưới nhé.'
                  : '💪 Cố lên! Con xem lại giải thích ở các câu màu đỏ rồi thử làm lại nhé.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            class="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-sm shadow-sm cursor-pointer"
          >
            🔄 Làm lại đề này
          </button>
        </div>
      )}

      {/* Exam Title Card */}
      <div class={`bg-white rounded-2xl p-5 border ${T.cardBorder} shadow-sm flex flex-wrap items-center justify-between gap-2`}>
        <div>
          <h2 class={`font-display text-xl sm:text-2xl font-black ${T.titleText}`}>{exam.title}</h2>
          {exam.subtitle && <p class="text-sm text-slate-500 mt-0.5">{exam.subtitle}</p>}
        </div>
        <span class={`px-3 py-1 rounded-full ${T.badge} text-xs font-bold`}>Tổng: {maxPoints} điểm</span>
      </div>

      {/* Questions */}
      <div class="space-y-5">
        {exam.questions.map((q) => {
          const evalRes = st.submitted && q.type !== 'essay' ? evaluateQuestion(q, st) : null;
          return (
            <div key={q.id} class="space-y-2.5">
              {q.section && (
                <div class={`pt-2 pb-1 text-base sm:text-lg font-extrabold ${T.section} uppercase tracking-wide`}>
                  {q.section}
                </div>
              )}

              <article class="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-sm">
                <div class="flex items-start justify-between gap-3 mb-4">
                  <div class="q-title font-bold text-slate-900 text-base sm:text-lg leading-snug">
                    <span class={`inline-block px-2.5 py-0.5 rounded-lg ${T.badge} text-sm font-extrabold mr-1.5`}>
                      Câu {q.num}
                    </span>
                    <span dangerouslySetInnerHTML={{ __html: q.text }} />
                  </div>
                  <span class="shrink-0 text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600">
                    {q.points} điểm
                  </span>
                </div>

                {q.mediaHtml && (
                  <div class="mb-4" dangerouslySetInnerHTML={{ __html: q.mediaHtml }} />
                )}

                {/* MCQ */}
                {q.type === 'mcq' && (
                  <div class="space-y-2.5">
                    {q.options.map((opt) => {
                      const chosen = st.answers[q.id] === opt.key;
                      let cls =
                        'w-full text-left p-3.5 rounded-xl border-2 flex items-start gap-3 transition ';
                      if (st.submitted) {
                        if (opt.key === q.answer) cls += 'border-emerald-500 bg-emerald-50 text-emerald-950';
                        else if (chosen) cls += 'border-rose-400 bg-rose-50 text-rose-950';
                        else cls += 'border-slate-200 bg-slate-50/50 text-slate-500';
                      } else {
                        cls += chosen
                          ? 'border-sky-500 bg-sky-50 text-sky-950 shadow-sm cursor-pointer'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-sky-300 cursor-pointer';
                      }
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          disabled={st.submitted}
                          onClick={() => setAnswer(q.id, opt.key)}
                          class={cls}
                        >
                          <span
                            class={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center font-extrabold text-sm ${
                              chosen ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {opt.key}
                          </span>
                          <span class="opt-text font-medium pt-0.5">{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* MATCH */}
                {q.type === 'match' && (
                  <div class="space-y-3">
                    {q.leftItems.map((left) => {
                      const cur = (st.answers[q.id] as Record<string, string>) || {};
                      const val = cur[left.id] || '';
                      const isOk = st.submitted && val === q.answer[left.id];
                      const isBad = st.submitted && val !== q.answer[left.id];
                      return (
                        <div
                          key={left.id}
                          class={`p-3 rounded-xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                            isOk
                              ? 'border-emerald-400 bg-emerald-50'
                              : isBad
                                ? 'border-rose-300 bg-rose-50'
                                : 'border-slate-200 bg-slate-50/60'
                          }`}
                        >
                          <div class="opt-text font-bold text-slate-800 sm:w-2/5">{left.label}</div>
                          <select
                            disabled={st.submitted}
                            value={val}
                            onChange={(e) => setNestedAnswer(q.id, left.id, (e.target as HTMLSelectElement).value)}
                            class="sm:w-3/5 p-2.5 rounded-xl border border-slate-300 bg-white text-sm sm:text-base font-medium text-slate-800"
                          >
                            <option value="">-- Chọn đáp án phù hợp --</option>
                            {q.rightItems.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* TRUE / FALSE */}
                {q.type === 'tf' && (
                  <div class="space-y-2.5">
                    {q.items.map((item) => {
                      const cur = (st.answers[q.id] as Record<string, string>) || {};
                      const val = cur[item.id] || '';
                      const isOk = st.submitted && val === item.answer;
                      const isBad = st.submitted && val !== item.answer;
                      return (
                        <div
                          key={item.id}
                          class={`p-3.5 rounded-xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isOk
                              ? 'border-emerald-400 bg-emerald-50'
                              : isBad
                                ? 'border-rose-300 bg-rose-50'
                                : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div class="opt-text font-medium text-slate-800">{item.text}</div>
                          <div class="flex gap-2 shrink-0">
                            {(['Đ', 'S'] as const).map((choice) => (
                              <button
                                key={choice}
                                type="button"
                                disabled={st.submitted}
                                onClick={() => setNestedAnswer(q.id, item.id, choice)}
                                class={`px-4 py-2 rounded-xl font-extrabold text-sm border-2 transition cursor-pointer ${
                                  val === choice
                                    ? choice === 'Đ'
                                      ? 'bg-sky-600 border-sky-600 text-white'
                                      : 'bg-amber-500 border-amber-500 text-white'
                                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {choice === 'Đ' ? 'Đúng (Đ)' : 'Sai (S)'}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* ORDER */}
                {q.type === 'order' && (
                  <div class="space-y-2.5">
                    {q.items.map((item) => {
                      const cur = (st.answers[q.id] as Record<string, string>) || {};
                      const val = cur[item.id] || '';
                      const isOk = st.submitted && val === item.answer;
                      const isBad = st.submitted && val !== item.answer;
                      return (
                        <div
                          key={item.id}
                          class={`p-3.5 rounded-xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isOk
                              ? 'border-emerald-400 bg-emerald-50'
                              : isBad
                                ? 'border-rose-300 bg-rose-50'
                                : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div class="opt-text font-medium text-slate-800">{item.text}</div>
                          <div class="flex gap-1.5 shrink-0">
                            {q.items.map((_, idx) => {
                              const num = String(idx + 1);
                              return (
                                <button
                                  key={num}
                                  type="button"
                                  disabled={st.submitted}
                                  onClick={() => setNestedAnswer(q.id, item.id, num)}
                                  class={`w-10 h-10 rounded-xl font-extrabold text-base border-2 transition cursor-pointer ${
                                    val === num
                                      ? 'bg-sky-600 border-sky-600 text-white'
                                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  {num}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* FILL IN BLANKS */}
                {q.type === 'fill' && (
                  <div>
                    <div class="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center gap-2">
                      <span class="text-xs font-extrabold uppercase text-amber-800 mr-1">
                        Từ / Giá trị gợi ý:
                      </span>
                      {q.wordBank.map((w, i) => (
                        <span
                          key={`${w}-${i}`}
                          class="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 text-sm font-bold"
                        >
                          {w}
                        </span>
                      ))}
                    </div>
                    <div class="opt-text leading-loose text-slate-800 font-medium bg-slate-50 p-4 rounded-xl border border-slate-200 whitespace-pre-line">
                      {q.parts.map((part, idx) => {
                        if (typeof part === 'string') return <span key={idx}>{part}</span>;
                        const cur = (st.answers[q.id] as Record<number, string>) || {};
                        const val = cur[part.blankIndex] || '';
                        const isOk = st.submitted && val === part.answer;
                        const isBad = st.submitted && val !== part.answer;
                        return (
                          <select
                            key={idx}
                            disabled={st.submitted}
                            value={val}
                            onChange={(e) =>
                              setNestedAnswer(q.id, part.blankIndex, (e.target as HTMLSelectElement).value)
                            }
                            class={`mx-1 px-2.5 py-1 rounded-lg border-2 font-bold text-sm sm:text-base ${
                              isOk
                                ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                                : isBad
                                  ? 'border-rose-400 bg-rose-50 text-rose-900'
                                  : 'border-sky-300 bg-white text-sky-900'
                            }`}
                          >
                            <option value="">(chọn)</option>
                            {q.wordBank.map((w, wi) => (
                              <option key={`${w}-${wi}`} value={w}>
                                {w}
                              </option>
                            ))}
                          </select>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* CHECKBOX */}
                {q.type === 'checkbox' && (
                  <div class="space-y-2">
                    {q.items.map((item) => {
                      const cur = (st.answers[q.id] as Record<string, boolean>) || {};
                      const checked = !!cur[item.id];
                      let cls = 'w-full text-left p-3.5 rounded-xl border-2 flex items-start gap-3 transition ';
                      if (st.submitted) {
                        if (item.correct && checked) cls += 'border-emerald-500 bg-emerald-50 text-emerald-950';
                        else if (item.correct && !checked) cls += 'border-amber-400 bg-amber-50 text-amber-950';
                        else if (!item.correct && checked) cls += 'border-rose-400 bg-rose-50 text-rose-950';
                        else cls += 'border-slate-200 bg-slate-50/50 text-slate-500';
                      } else {
                        cls += checked
                          ? 'border-sky-500 bg-sky-50 text-sky-950 cursor-pointer'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-sky-300 cursor-pointer';
                      }
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={st.submitted}
                          onClick={() => setNestedAnswer(q.id, item.id, !checked)}
                          class={cls}
                        >
                          <span
                            class={`w-6 h-6 rounded-md shrink-0 flex items-center justify-center border-2 font-extrabold text-sm mt-0.5 ${
                              checked
                                ? 'bg-sky-600 border-sky-600 text-white'
                                : 'border-slate-300 bg-white text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                          <span class="opt-text font-medium">{item.text}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* ESSAY */}
                {q.type === 'essay' && (
                  <div class="space-y-3">
                    {q.subPrompt && (
                      <div class="text-sm sm:text-base text-slate-600 whitespace-pre-line bg-slate-50 p-3.5 rounded-xl border border-slate-200 font-medium">
                        {q.subPrompt}
                      </div>
                    )}
                    <textarea
                      rows={4}
                      value={(st.answers[q.id] as string) || ''}
                      onInput={(e) => setAnswer(q.id, (e.target as HTMLTextAreaElement).value)}
                      placeholder="Con gõ câu trả lời vào đây (hoặc trả lời miệng cho ba/mẹ nghe rồi xem gợi ý đáp án bên dưới)..."
                      class="w-full p-3.5 rounded-xl border-2 border-slate-200 focus:border-sky-400 focus:outline-none text-sm sm:text-base text-slate-800"
                    />
                    {st.submitted && (
                      <div class="p-4 rounded-xl bg-sky-50 border border-sky-200 space-y-3">
                        <div class="font-bold text-sky-900 text-sm">
                          💡 Đáp án gợi ý (Ba/mẹ hoặc con tự chấm điểm phần này):
                        </div>
                        <div class="text-sm sm:text-base text-slate-800 whitespace-pre-line font-medium">
                          {q.sampleAnswer}
                        </div>
                        <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-sky-200/70">
                          <span class="text-xs font-bold text-sky-800 mr-1">Chấm điểm câu {q.num}:</span>
                          {q.scoreSteps.map((sc) => {
                            const active = (st.essayScores[q.id] ?? 0) === sc;
                            return (
                              <button
                                key={sc}
                                type="button"
                                onClick={() => {
                                  const nextState: ExamAttemptState = {
                                    ...st,
                                    essayScores: { ...st.essayScores, [q.id]: sc },
                                  };
                                  updateAttempt(() => nextState);
                                  const total = computeTotal(exam, nextState);
                                  recordExamScore(examSetKey, exam.id, total, data.grade);
                                }}
                                class={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold border transition cursor-pointer ${
                                  active
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-white border-sky-300 text-sky-900 hover:bg-sky-100'
                                }`}
                              >
                                {sc} đ
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Feedback after submit */}
                {evalRes && (
                  <div
                    class={`mt-4 p-3.5 rounded-xl text-sm font-medium border ${
                      evalRes.full
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : evalRes.earned > 0
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    <div class="font-bold mb-0.5">
                      {evalRes.full
                        ? '✅ Chính xác!'
                        : evalRes.earned > 0
                          ? `⚠️ Đúng một phần (+${evalRes.earned}đ)`
                          : '❌ Chưa đúng'}{' '}
                      ({evalRes.earned}/{q.points} điểm)
                    </div>
                    {q.explain && <div>{q.explain}</div>}
                  </div>
                )}
              </article>
            </div>
          );
        })}
      </div>

      {/* Bottom Submit Bar */}
      <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div class="text-sm text-slate-600">
          <span class={`font-bold ${T.progress}`}>
            Đã trả lời: {answeredCount}/{exam.questions.length} câu
          </span>
        </div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            onClick={handleReset}
            class="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm sm:text-base transition cursor-pointer"
          >
            🔄 Làm lại
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            class="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm sm:text-base shadow-md transition cursor-pointer"
          >
            ✅ Nộp bài &amp; Chấm điểm
          </button>
        </div>
      </div>
    </div>
  );
}
