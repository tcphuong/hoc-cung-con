import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import confetti from 'canvas-confetti';
import AudioControlsBar from './AudioControlsBar';
import { playSfx, speakEnglish, speakVietnamese, stopAllSpeech, unlockAudio, type VoiceMode } from '../lib/audio';
import { recordLessonActivity, type ProfileId } from '../lib/progress';

export interface LessonItem {
  id: string;
  en: string;
  audio?: string;
  ipa: string;
  vi: string;
  emoji: string;
  bg?: string;
  border?: string;
  hex?: string;
  sentEn: string;
  sentVi: string;
}

export interface LessonData {
  grade: ProfileId;
  lessonSlug: string;
  unitLabel: string;
  emoji: string;
  title: string;
  fullTitle: string;
  subtitle: string;
  scene?: string;
  items: LessonItem[];
  song: {
    title: string;
    videos: { id: string; label: string }[];
    lines: { tokens: { text: string; part?: string }[]; vi: string }[];
  };
  quizTitle: string;
}

interface Props {
  lesson: LessonData;
  customSvg?: string;
}

type Mode = 'explore' | 'song' | 'quiz';

export default function LessonPlayer({ lesson, customSvg }: Props) {
  const [mode, setMode] = useState<Mode>('explore');
  const [selectedId, setSelectedId] = useState<string>(lesson.items[0]?.id ?? '');
  const [hoverEnabled, setHoverEnabled] = useState(true);
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);
  const [inlineVideo, setInlineVideo] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  // Quiz state
  const [quizTargetId, setQuizTargetId] = useState<string>(lesson.items[0]?.id ?? '');
  const [quizScore, setQuizScore] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<{ kind: 'idle' | 'ok' | 'err'; text: string }>({
    kind: 'idle',
    text: 'Chạm vào hình bên trái để trả lời nhé!',
  });

  const svgHostRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHoverRef = useRef<string | null>(null);

  const itemMap = useMemo(
    () => Object.fromEntries(lesson.items.map((it) => [it.id, it])),
    [lesson.items]
  );

  const selected = itemMap[selectedId] ?? lesson.items[0];
  const quizTarget = itemMap[quizTargetId] ?? lesson.items[0];
  const currentVideo = lesson.song.videos[activeVideoIdx] ?? lesson.song.videos[0];
  const lessonKey = `${lesson.grade}/tieng-anh/${lesson.lessonSlug}`;

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      stopAllSpeech();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Sync active highlight inside custom SVG scenes
  useEffect(() => {
    const host = svgHostRef.current;
    if (!host) return;
    host.querySelectorAll('[data-part]').forEach((el) => {
      const part = el.getAttribute('data-part');
      if (part === selectedId) el.classList.add('active-part');
      else el.classList.remove('active-part');
    });
  }, [selectedId, customSvg]);

  const speakItem = (item: LessonItem, overrideMode?: VoiceMode) => {
    speakEnglish(item.en, overrideMode, { humanWord: item.audio || item.en });
  };

  const selectPart = (id: string, speak = true) => {
    const item = itemMap[id];
    if (!item) return;
    setSelectedId(id);
    if (speak) speakItem(item);
  };

  const pickNextQuiz = (excludeId?: string) => {
    const pool = lesson.items.filter((i) => i.id !== excludeId);
    const next = pool[Math.floor(Math.random() * pool.length)] ?? lesson.items[0];
    setQuizTargetId(next.id);
    setQuizFeedback({ kind: 'idle', text: 'Nghe tiếng Anh và chạm đúng hình nhé!' });
    speakEnglish(`Find ${next.en}`);
  };

  const handleQuizAnswer = (clickedId: string) => {
    if (!quizTarget) return;
    setSelectedId(clickedId);
    if (clickedId === quizTarget.id) {
      playSfx('success');
      const nextScore = quizScore + 1;
      setQuizScore(nextScore);
      recordLessonActivity(lessonKey, 1, lesson.grade);
      setQuizFeedback({
        kind: 'ok',
        text: `🎉 Chính xác! "${quizTarget.en}" nghĩa là "${quizTarget.vi}"! (+1 ⭐)`,
      });
      if (nextScore % 5 === 0) {
        confetti({ particleCount: 70, spread: 65, origin: { y: 0.65 } });
      }
      setTimeout(() => pickNextQuiz(quizTarget.id), 1150);
    } else {
      playSfx('error');
      const wrong = itemMap[clickedId];
      setQuizFeedback({
        kind: 'err',
        text: `🤔 Đó là "${wrong?.en ?? ''}" (${wrong?.vi ?? ''}). Bé tìm "${quizTarget.en}" nhé!`,
      });
      speakEnglish(`Find ${quizTarget.en}`);
    }
  };

  const handleBoardInteraction = (partId: string) => {
    unlockAudio();
    if (mode === 'quiz') handleQuizAnswer(partId);
    else selectPart(partId, true);
  };

  const handleSvgEvent = (e: Event, kind: 'click' | 'hover') => {
    const target = (e.target as HTMLElement | null)?.closest?.('[data-part]') as HTMLElement | null;
    if (!target) return;
    const partId = target.getAttribute('data-part');
    if (!partId || !itemMap[partId]) return;

    if (kind === 'click') {
      handleBoardInteraction(partId);
    } else if (kind === 'hover' && mode === 'explore' && hoverEnabled) {
      if (lastHoverRef.current === partId) return;
      lastHoverRef.current = partId;
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = setTimeout(() => selectPart(partId, true), 65);
    }
  };

  const switchMode = (next: Mode) => {
    unlockAudio();
    stopAllSpeech();
    setMode(next);
    if (next === 'quiz') {
      pickNextQuiz();
    }
  };

  const isColorGrid = lesson.scene === 'colors-grid' || lesson.items.some((i) => i.hex);

  return (
    <div class="space-y-5">
      {/* Lesson Header Card */}
      <section class="bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-4 sm:p-5 space-y-4">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center text-2xl shadow-sm shrink-0">
              {lesson.emoji}
            </div>
            <div>
              {lesson.unitLabel && (
                <span class="inline-block text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 mb-0.5">
                  {lesson.unitLabel}
                </span>
              )}
              <h1 class="font-display text-xl sm:text-2xl font-black text-slate-900 leading-tight">
                {lesson.title}
              </h1>
              {lesson.subtitle && <p class="text-xs sm:text-sm text-slate-500">{lesson.subtitle}</p>}
            </div>
          </div>

          <nav
            class="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-2xl"
            aria-label="Chế độ học"
          >
            {(
              [
                ['explore', '✨ Khám phá'],
                ['song', '🎵 Bài hát'],
                ['quiz', '⭐ Trò chơi'],
              ] as [Mode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                class={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                  mode === m ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div class="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <AudioControlsBar
            onVoiceChange={(m) => {
              if (selected) speakItem(selected, m);
            }}
          />
          <label class="inline-flex items-center gap-2 cursor-pointer select-none bg-sky-50 px-3 py-1.5 rounded-xl border border-sky-100">
            <input
              type="checkbox"
              checked={hoverEnabled}
              onChange={(e) => setHoverEnabled((e.target as HTMLInputElement).checked)}
              class="w-4 h-4 accent-sky-600 rounded"
            />
            <span class="text-xs font-bold text-sky-900">Trỏ chuột là đọc</span>
          </label>
        </div>
      </section>

      {/* Main Two-Column Board + Practice */}
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Visual Interactive Board */}
        <section class="lg:col-span-6 bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-4 sm:p-5 flex flex-col items-center">
          <div class="float-badge mb-3 px-4 py-1.5 rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 text-white text-xs sm:text-sm font-bold shadow-sm text-center">
            {mode === 'quiz'
              ? `🎯 Tìm: ${quizTarget?.en ?? ''}`
              : selected
                ? `${selected.emoji} ${selected.en} — ${selected.vi}`
                : 'Chạm vào từng hình để học nhé!'}
          </div>

          {customSvg ? (
            <div
              ref={svgHostRef}
              class="w-full max-w-md mx-auto select-none"
              onClick={(e) => handleSvgEvent(e, 'click')}
              onMouseOver={(e) => handleSvgEvent(e, 'hover')}
              onMouseLeave={() => {
                lastHoverRef.current = null;
                if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
              }}
              dangerouslySetInnerHTML={{ __html: customSvg }}
            />
          ) : (
            <div class="w-full grid grid-cols-2 sm:grid-cols-3 gap-2.5 select-none">
              {lesson.items.map((item) => {
                const isActive = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleBoardInteraction(item.id)}
                    onMouseEnter={() => {
                      if (mode !== 'explore' || !hoverEnabled || lastHoverRef.current === item.id) return;
                      lastHoverRef.current = item.id;
                      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
                      hoverTimerRef.current = setTimeout(() => selectPart(item.id, true), 65);
                    }}
                    onMouseLeave={() => {
                      if (lastHoverRef.current === item.id) lastHoverRef.current = null;
                      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
                    }}
                    style={{
                      backgroundColor: isColorGrid && item.hex ? `${item.hex}18` : item.bg || '#f8fafc',
                      borderColor: isActive ? '#f59e0b' : item.border || '#e2e8f0',
                    }}
                    class={`group relative rounded-2xl border-2 p-3 flex flex-col items-center justify-center text-center transition-all duration-200 cursor-pointer ${
                      isActive
                        ? 'scale-[1.04] shadow-md ring-2 ring-amber-400/60 z-10'
                        : 'hover:scale-[1.03] hover:shadow-sm'
                    }`}
                  >
                    {isColorGrid && item.hex ? (
                      <div
                        class="w-11 h-11 rounded-full shadow-inner border-2 border-white mb-1.5 flex items-center justify-center text-xl"
                        style={{ backgroundColor: item.hex }}
                      >
                        {item.emoji}
                      </div>
                    ) : (
                      <div class="text-4xl mb-1.5 leading-none">{item.emoji}</div>
                    )}
                    <span class="font-display text-sm font-black text-slate-900 leading-tight">
                      {item.en}
                    </span>
                    <span class="text-[11px] font-semibold text-slate-500 mt-0.5 line-clamp-1">
                      {item.vi}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Mode-Specific Panel */}
        <section class="lg:col-span-6 space-y-5">
          {mode === 'explore' && selected && (
            <>
              <div class="bg-white/95 border border-rose-100 rounded-3xl shadow-sm p-5 sm:p-6">
                <div class="flex items-center gap-4">
                  <div
                    class="w-16 h-16 rounded-2xl border flex items-center justify-center text-4xl shrink-0"
                    style={{
                      backgroundColor: selected.hex ? `${selected.hex}25` : selected.bg || '#fff1f2',
                      borderColor: selected.border || '#fecdd3',
                    }}
                  >
                    {selected.emoji}
                  </div>
                  <div class="min-w-0">
                    <div class="flex items-baseline gap-2.5 flex-wrap">
                      <h2 class="font-display text-3xl sm:text-4xl font-black text-slate-900">
                        {selected.en}
                      </h2>
                      {selected.ipa && (
                        <span class="text-sm font-semibold text-sky-600 bg-sky-50 px-2.5 py-0.5 rounded-lg">
                          {selected.ipa}
                        </span>
                      )}
                    </div>
                    <p class="font-display text-xl sm:text-2xl font-bold text-rose-600 mt-1">
                      {selected.vi}
                    </p>
                  </div>
                </div>

                <div class="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      speakItem(selected, 'female');
                    }}
                    class="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-sm shadow-sm transition active:scale-95 cursor-pointer"
                  >
                    <span>👩</span> Nghe giọng Nữ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      speakItem(selected, 'male');
                    }}
                    class="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-sm shadow-sm transition active:scale-95 cursor-pointer"
                  >
                    <span>👨</span> Nghe giọng Nam
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      speakVietnamese(selected.vi);
                    }}
                    class="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-sm transition active:scale-95 cursor-pointer"
                  >
                    <span>🇻🇳</span> Tiếng Việt
                  </button>
                </div>

                {selected.sentEn && (
                  <div class="mt-5 bg-slate-50 border border-slate-100 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Câu mẫu cho bé
                      </p>
                      <p class="font-display text-base sm:text-lg font-extrabold text-slate-800">
                        {selected.sentEn}
                      </p>
                      <p class="text-sm text-slate-600 mt-0.5">{selected.sentVi}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        speakEnglish(selected.sentEn);
                      }}
                      class="shrink-0 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-sky-300 text-slate-700 font-bold text-sm shadow-sm transition cursor-pointer"
                    >
                      🔊 Đọc câu mẫu
                    </button>
                  </div>
                )}
              </div>

              <div class="bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-5">
                <div class="flex items-center justify-between mb-3">
                  <h3 class="font-display text-base font-extrabold text-slate-800">
                    📚 Danh sách {lesson.items.length} từ vựng
                  </h3>
                  <span class="text-xs font-semibold text-slate-400">Chạm thẻ để đọc</span>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {lesson.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        selectPart(item.id, true);
                      }}
                      class={`text-left px-3 py-2 rounded-2xl border transition flex items-center gap-2 cursor-pointer ${
                        item.id === selectedId
                          ? 'bg-rose-50 border-rose-300 shadow-sm'
                          : 'bg-slate-50/70 border-slate-100 hover:bg-rose-50 hover:border-rose-200'
                      }`}
                    >
                      <span class="text-xl shrink-0">{item.emoji}</span>
                      <div class="min-w-0">
                        <div class="font-display text-xs sm:text-sm font-extrabold text-slate-800 truncate">
                          {item.en}
                        </div>
                        <div class="text-[11px] text-slate-500 truncate">{item.vi}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {mode === 'song' && (
            <div class="bg-white/95 border border-violet-100 rounded-3xl shadow-sm p-5 sm:p-6 space-y-4">
              <div>
                <span class="inline-block px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-700 text-xs font-bold mb-1">
                  🎵 Bài hát theo chủ đề
                </span>
                <h2 class="font-display text-xl sm:text-2xl font-black text-slate-900">
                  {lesson.song.title}
                </h2>
                <p class="text-xs sm:text-sm text-slate-500">
                  Bé xem video hát theo hoặc chạm vào từng từ tô màu bên dưới để nghe lại (dùng được cả offline).
                </p>
              </div>

              {currentVideo && (
                <>
                  {lesson.song.videos.length > 1 && (
                    <div class="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
                      {lesson.song.videos.map((v, i) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setActiveVideoIdx(i)}
                          class={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                            i === activeVideoIdx
                              ? 'bg-white text-violet-700 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {!isOnline ? (
                    <div class="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 font-medium">
                      📡 Đang ở chế độ <strong>Offline</strong> nên không phát được video YouTube. Bé vẫn có thể chạm vào các từ tô màu trong lời bài hát bên dưới để nghe phát âm!
                    </div>
                  ) : (
                    <div class="space-y-2">
                      <div class="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-900 shadow-sm group">
                        {inlineVideo ? (
                          <iframe
                            class="w-full h-full border-0"
                            referrerPolicy="strict-origin-when-cross-origin"
                            src={`https://www.youtube.com/embed/${currentVideo.id}?rel=0`}
                            title={currentVideo.label}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        ) : (
                          <>
                            <img
                              src={`https://i.ytimg.com/vi/${currentVideo.id}/hqdefault.jpg`}
                              alt={currentVideo.label}
                              class="w-full h-full object-cover opacity-90 group-hover:scale-105 transition duration-300"
                            />
                            <div class="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/25 to-transparent flex flex-col items-center justify-center p-4 text-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => setInlineVideo(true)}
                                class="flex items-center gap-2 px-5 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-display font-extrabold text-sm sm:text-base shadow-lg transition cursor-pointer"
                              >
                                ▶️ Phát video tại đây
                              </button>
                              <a
                                href={`https://www.youtube.com/watch?v=${currentVideo.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                class="text-xs font-bold text-white/90 underline"
                              >
                                Mở trên YouTube ↗
                              </a>
                            </div>
                          </>
                        )}
                      </div>
                      {inlineVideo && (
                        <button
                          type="button"
                          onClick={() => setInlineVideo(false)}
                          class="text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                        >
                          🖼️ Thu gọn khung video
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              {lesson.song.lines.length > 0 && (
                <div class="space-y-2.5">
                  <h3 class="font-display text-sm font-extrabold text-slate-700">
                    📖 Lời bài hát song ngữ (chạm từ tô màu để nghe & làm sáng hình)
                  </h3>
                  <div class="space-y-2.5 bg-slate-50 border border-slate-100 rounded-2xl p-4">
                    {lesson.song.lines.map((line, idx) => (
                      <div key={idx} class="pb-2.5 border-b border-slate-200/60 last:border-b-0 last:pb-0">
                        <p class="font-display text-base sm:text-lg font-bold text-slate-800 leading-relaxed">
                          {line.tokens.map((t, ti) =>
                            t.part ? (
                              <button
                                key={ti}
                                type="button"
                                onClick={() => {
                                  unlockAudio();
                                  selectPart(t.part!, true);
                                }}
                                class="inline-block px-2 py-0.5 mx-0.5 rounded-lg bg-violet-100 hover:bg-rose-500 hover:text-white text-violet-900 font-extrabold transition cursor-pointer"
                              >
                                {t.text}
                              </button>
                            ) : (
                              <span key={ti}>{t.text}</span>
                            )
                          )}
                        </p>
                        <p class="text-xs sm:text-sm text-slate-500 mt-0.5">{line.vi}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {mode === 'quiz' && (
            <div class="bg-white/95 border border-emerald-100 rounded-3xl shadow-sm p-5 sm:p-6 space-y-4">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <h2 class="font-display text-xl sm:text-2xl font-black text-slate-900">
                    {lesson.quizTitle}
                  </h2>
                  <p class="text-xs sm:text-sm text-slate-500">
                    Nghe tiếng Anh và chạm đúng hình bên trái nhé!
                  </p>
                </div>
                <div class="px-4 py-2 rounded-2xl bg-amber-50 border border-amber-200 text-center shrink-0">
                  <div class="text-xs font-bold text-amber-700">Điểm lượt này</div>
                  <div class="font-display text-2xl font-black text-amber-600">{quizScore} ⭐</div>
                </div>
              </div>

              <div class="bg-gradient-to-br from-emerald-50 to-sky-50 border border-emerald-100 rounded-2xl p-5 text-center">
                <p class="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-2">
                  Câu hỏi hiện tại
                </p>
                <p class="font-display text-2xl sm:text-3xl font-black text-slate-900">
                  Find: {quizTarget?.en}
                </p>
                <p class="text-sm font-semibold text-slate-600 mt-1">Hãy chạm vào hình đúng bên trái!</p>
                <div class="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      if (quizTarget) speakEnglish(`Find ${quizTarget.en}`);
                    }}
                    class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm shadow-sm transition cursor-pointer"
                  >
                    🔊 Nghe lại câu hỏi
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      pickNextQuiz(quizTarget?.id);
                    }}
                    class="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 text-slate-700 font-bold text-sm transition cursor-pointer"
                  >
                    ⏭️ Đổi câu khác
                  </button>
                </div>
              </div>

              <div
                class={`min-h-[52px] rounded-2xl px-4 py-3 text-center font-display font-bold text-base flex items-center justify-center ${
                  quizFeedback.kind === 'ok'
                    ? 'bg-emerald-100 text-emerald-900'
                    : quizFeedback.kind === 'err'
                      ? 'bg-rose-100 text-rose-900'
                      : 'bg-slate-50 text-slate-500'
                }`}
              >
                {quizFeedback.text}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
