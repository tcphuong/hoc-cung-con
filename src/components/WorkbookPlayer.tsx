import { useEffect, useMemo, useState } from 'preact/hooks';
import confetti from 'canvas-confetti';
import AudioControlsBar from './AudioControlsBar';
import { playSfx, speakEnglish, stopAllSpeech, unlockAudio } from '../lib/audio';
import { recordLessonActivity, type ProfileId } from '../lib/progress';

interface G1Word {
  w: string;
  a?: string;
  e: string;
  vi: string;
  miss: string;
  ans: string;
  opts: string[];
}

interface G1Unit {
  id: string;
  name: string;
  vi: string;
  words: G1Word[];
}

interface G3Puzzle {
  e: string;
  vi: string;
  miss: string;
  ans: string;
  opts: string[];
  full: string;
}

interface G3Sentence {
  vi: string;
  words: string[];
}

interface G3Read {
  q: string;
  opts: string[];
  ans: string;
}

interface G3Unit {
  id: string;
  name: string;
  vi: string;
  puzzles: G3Puzzle[];
  sentences: G3Sentence[];
  read: G3Read[];
}

export type WorkbookData =
  | { grade: ProfileId; kind: 'g1'; title: string; subtitle: string; units: G1Unit[] }
  | { grade: ProfileId; kind: 'g3'; title: string; subtitle: string; units: G3Unit[] };

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function WorkbookPlayer({ data }: { data: WorkbookData }) {
  const [unitIdx, setUnitIdx] = useState(0);
  const [tab, setTab] = useState<1 | 2 | 3>(1);
  const [fontSize, setFontSize] = useState<'md' | 'lg' | 'xl'>('lg');
  const [sessionStars, setSessionStars] = useState(0);

  // G1 states
  const [g1ListenIdx, setG1ListenIdx] = useState(0);
  const [g1ListenFb, setG1ListenFb] = useState('');
  const [g1SelLeft, setG1SelLeft] = useState<string | null>(null);
  const [g1Matched, setG1Matched] = useState<string[]>([]);
  const [g1MatchFb, setG1MatchFb] = useState('Chạm hình bên trái rồi chạm từ tiếng Anh tương ứng bên phải!');
  const [g1FillIdx, setG1FillIdx] = useState(0);
  const [g1FillFb, setG1FillFb] = useState('');

  // G3 states
  const [g3PuzIdx, setG3PuzIdx] = useState(0);
  const [g3PuzFb, setG3PuzFb] = useState('');
  const [g3SentIdx, setG3SentIdx] = useState(0);
  const [g3Pool, setG3Pool] = useState<{ id: number; w: string }[]>([]);
  const [g3Picked, setG3Picked] = useState<{ id: number; w: string }[]>([]);
  const [g3SentFb, setG3SentFb] = useState('');
  const [g3ReadIdx, setG3ReadIdx] = useState(0);
  const [g3ReadFb, setG3ReadFb] = useState('');

  const activityKey = `${data.grade}/tieng-anh/bai-tap`;

  useEffect(() => {
    return () => stopAllSpeech();
  }, []);

  const reward = (n = 1) => {
    setSessionStars((s) => s + n);
    recordLessonActivity(activityKey, n, data.grade);
  };

  // G1 helpers
  const g1Unit = data.kind === 'g1' ? data.units[unitIdx] ?? data.units[0] : null;
  const g1ListenOptions = useMemo(() => {
    if (!g1Unit) return [];
    const target = g1Unit.words[g1ListenIdx % g1Unit.words.length];
    const others = shuffle(g1Unit.words.filter((x) => x.w !== target.w)).slice(0, 3);
    return shuffle([target, ...others]);
  }, [g1Unit, g1ListenIdx]);

  const g1MatchRight = useMemo(() => {
    if (!g1Unit) return [];
    return shuffle(g1Unit.words.slice(0, 6));
  }, [g1Unit]);

  const g1MatchLeft = useMemo(() => (g1Unit ? g1Unit.words.slice(0, 6) : []), [g1Unit]);

  // G3 helpers
  const g3Unit = data.kind === 'g3' ? data.units[unitIdx] ?? data.units[0] : null;
  const g3Sentence = g3Unit ? g3Unit.sentences[g3SentIdx % g3Unit.sentences.length] : null;

  useEffect(() => {
    setG1ListenIdx(0);
    setG1ListenFb('');
    setG1SelLeft(null);
    setG1Matched([]);
    setG1MatchFb('Chạm hình bên trái rồi chạm từ tiếng Anh tương ứng bên phải!');
    setG1FillIdx(0);
    setG1FillFb('');
    setG3PuzIdx(0);
    setG3PuzFb('');
    setG3SentIdx(0);
    setG3SentFb('');
    setG3ReadIdx(0);
    setG3ReadFb('');
  }, [unitIdx]);

  useEffect(() => {
    if (!g3Sentence) return;
    setG3Pool(shuffle(g3Sentence.words.map((w, i) => ({ id: i, w }))));
    setG3Picked([]);
    setG3SentFb('');
  }, [g3Sentence]);

  const wordTextCls =
    fontSize === 'xl'
      ? 'text-3xl sm:text-4xl'
      : fontSize === 'lg'
        ? 'text-2xl sm:text-3xl'
        : 'text-xl sm:text-2xl';
  const emojiCls = fontSize === 'xl' ? 'text-6xl' : fontSize === 'lg' ? 'text-5xl' : 'text-4xl';

  return (
    <div class="space-y-5">
      {/* Header */}
      <section class="bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-4 sm:p-5 space-y-4">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-rose-500 flex items-center justify-center text-2xl shadow-sm shrink-0">
              📘
            </div>
            <div>
              <h1 class="font-display text-xl sm:text-2xl font-black text-slate-900">{data.title}</h1>
              <p class="text-xs sm:text-sm text-slate-500">{data.subtitle}</p>
            </div>
          </div>

          <div class="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2 self-start md:self-auto">
            <span class="text-xs font-bold text-amber-800">Sao buổi này:</span>
            <span class="font-display text-xl font-black text-amber-600">{sessionStars} ⭐</span>
          </div>
        </div>

        <div class="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <AudioControlsBar compact />
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-bold text-slate-500">🔍 Cỡ chữ:</span>
            {(
              [
                ['md', 'Vừa'],
                ['lg', 'Lớn'],
                ['xl', 'Siêu lớn'],
              ] as ['md' | 'lg' | 'xl', string][]
            ).map(([sz, label]) => (
              <button
                key={sz}
                type="button"
                onClick={() => setFontSize(sz)}
                class={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  fontSize === sz ? 'bg-sky-500 text-white shadow-sm' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div class="pt-3 border-t border-slate-100">
          <p class="text-xs font-bold text-slate-400 uppercase mb-2">
            Chọn bài học ({data.units.length} bài):
          </p>
          <div class="flex flex-wrap gap-1.5">
            {data.units.map((u, idx) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setUnitIdx(idx)}
                class={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  idx === unitIdx
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-sky-300'
                }`}
              >
                {data.kind === 'g1' ? `Unit ${u.id}` : u.id}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Active Unit Card */}
      <section class="bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-4 sm:p-6 space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-black text-slate-900">
              {data.units[unitIdx]?.name}
            </h2>
            <p class="text-sm text-slate-500 font-semibold">{data.units[unitIdx]?.vi}</p>
          </div>
          <div class="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-2xl">
            {(data.kind === 'g1'
              ? ([
                  [1, '1. Nghe & Chọn'],
                  [2, '2. Nhìn & Nối'],
                  [3, '3. Điền chữ cái'],
                ] as [1 | 2 | 3, string][])
              : ([
                  [1, '1. Điền chữ cái'],
                  [2, '2. Sắp xếp câu'],
                  [3, '3. Đọc & Chọn'],
                ] as [1 | 2 | 3, string][])
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                class={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                  tab === t ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* ===================== GRADE 1 WORKBOOK ===================== */}
        {data.kind === 'g1' && g1Unit && (
          <>
            {tab === 1 && (() => {
              const target = g1Unit.words[g1ListenIdx % g1Unit.words.length];
              return (
                <div class="space-y-4">
                  <div class="bg-sky-50 border border-sky-100 rounded-2xl p-5 text-center">
                    <p class="text-xs font-bold uppercase text-sky-700 mb-2">
                      Bài 1: Nghe và chạm vào hình đúng (Câu {(g1ListenIdx % g1Unit.words.length) + 1}/{g1Unit.words.length})
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        speakEnglish(target.w, undefined, { humanWord: target.a || target.w });
                      }}
                      class="px-6 py-3 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-600 hover:to-indigo-600 text-white font-display font-black text-base sm:text-lg shadow-md cursor-pointer"
                    >
                      🔊 Nghe từ cần tìm
                    </button>
                  </div>
                  <div class="grid grid-cols-2 gap-4">
                    {g1ListenOptions.map((opt) => (
                      <button
                        key={opt.w}
                        type="button"
                        onClick={() => {
                          unlockAudio();
                          if (opt.w === target.w) {
                            playSfx('success');
                            reward(1);
                            setG1ListenFb(`🎉 Đúng rồi! ${target.e} ${target.w} (${target.vi}) (+1 ⭐)`);
                            setTimeout(() => {
                              setG1ListenIdx((i) => i + 1);
                              setG1ListenFb('');
                            }, 950);
                          } else {
                            playSfx('error');
                            setG1ListenFb(`🤔 Đó là "${opt.w}" (${opt.vi}). Bé nghe lại rồi chọn nhé!`);
                            speakEnglish(target.w);
                          }
                        }}
                        class="p-5 rounded-2xl border-2 border-slate-200 hover:border-sky-400 bg-white hover:bg-sky-50/50 transition text-center cursor-pointer"
                      >
                        <div class={`${emojiCls} mb-2`}>{opt.e}</div>
                        <div class="font-display font-bold text-sm text-slate-500">{opt.vi}</div>
                      </button>
                    ))}
                  </div>
                  {g1ListenFb && (
                    <div class="rounded-2xl p-3 text-center font-display font-bold bg-emerald-50 text-emerald-900">
                      {g1ListenFb}
                    </div>
                  )}
                </div>
              );
            })()}

            {tab === 2 && (
              <div class="space-y-4">
                <div class="bg-amber-50 border border-amber-100 rounded-2xl p-3.5 text-center text-xs font-bold uppercase text-amber-800">
                  Bài 2: Chạm 1 hình bên trái rồi chạm từ tiếng Anh tương ứng bên phải
                </div>
                <div class="grid grid-cols-2 gap-4 sm:gap-8">
                  <div class="space-y-2.5">
                    {g1MatchLeft.map((item) => {
                      const done = g1Matched.includes(item.w);
                      const sel = g1SelLeft === item.w;
                      return (
                        <button
                          key={item.w}
                          type="button"
                          disabled={done}
                          onClick={() => {
                            unlockAudio();
                            setG1SelLeft(item.w);
                            playSfx('click');
                          }}
                          class={`w-full p-3.5 rounded-2xl border-2 flex items-center justify-center gap-3 transition cursor-pointer ${
                            done
                              ? 'border-emerald-300 bg-emerald-50 opacity-60'
                              : sel
                                ? 'border-amber-500 bg-amber-50 shadow-md scale-[1.03]'
                                : 'border-slate-200 bg-white hover:border-sky-300'
                          }`}
                        >
                          <span class="text-4xl">{item.e}</span>
                          <span class="font-bold text-sm text-slate-600">{item.vi}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div class="space-y-2.5">
                    {g1MatchRight.map((item) => {
                      const done = g1Matched.includes(item.w);
                      return (
                        <button
                          key={item.w}
                          type="button"
                          disabled={done}
                          onClick={() => {
                            unlockAudio();
                            if (!g1SelLeft) {
                              setG1MatchFb('Bé chạm 1 hình bên trái trước nhé!');
                              return;
                            }
                            if (g1SelLeft === item.w) {
                              playSfx('success');
                              speakEnglish(item.w);
                              const next = [...g1Matched, item.w];
                              setG1Matched(next);
                              setG1SelLeft(null);
                              reward(1);
                              if (next.length === g1MatchLeft.length) {
                                confetti({ particleCount: 70, spread: 70, origin: { y: 0.65 } });
                                setG1MatchFb('🎉 Tuyệt vời! Bé đã nối đúng tất cả các từ! (+1 ⭐)');
                              } else {
                                setG1MatchFb(`✅ Chính xác! ${item.e} = ${item.w} (+1 ⭐)`);
                              }
                            } else {
                              playSfx('error');
                              setG1MatchFb('❌ Chưa khớp rồi, bé thử chọn từ khác nhé!');
                            }
                          }}
                          class={`w-full p-4 rounded-2xl border-2 font-display font-black transition cursor-pointer ${wordTextCls} ${
                            done
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 opacity-60'
                              : 'border-slate-200 bg-white hover:border-rose-300 text-slate-900'
                          }`}
                        >
                          {item.w}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div class="rounded-2xl p-3 text-center font-display font-bold bg-slate-50 text-slate-700">
                  {g1MatchFb}
                </div>
              </div>
            )}

            {tab === 3 && (() => {
              const cur = g1Unit.words[g1FillIdx % g1Unit.words.length];
              return (
                <div class="space-y-5">
                  <div class="bg-emerald-50 border border-emerald-100 rounded-2xl p-5 text-center">
                    <p class="text-xs font-bold uppercase text-emerald-700 mb-2">
                      Bài 3: Chọn chữ cái còn thiếu ({(g1FillIdx % g1Unit.words.length) + 1}/{g1Unit.words.length})
                    </p>
                    <div class={`${emojiCls} mb-2`}>{cur.e}</div>
                    <div class="text-base font-bold text-slate-600 mb-2">{cur.vi}</div>
                    <div class={`${wordTextCls} font-display font-black tracking-widest text-slate-900 mb-3`}>
                      {cur.miss.split('').join(' ')}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        speakEnglish(cur.w);
                      }}
                      class="px-4 py-2 rounded-xl bg-white border border-emerald-200 text-emerald-700 font-bold text-sm shadow-sm cursor-pointer"
                    >
                      🔊 Nghe gợi ý
                    </button>
                  </div>
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {cur.opts.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          unlockAudio();
                          if (opt === cur.ans) {
                            playSfx('success');
                            reward(1);
                            speakEnglish(cur.w);
                            setG1FillFb(`🎉 Chính xác! ${cur.w} (${cur.vi}) (+1 ⭐)`);
                            setTimeout(() => {
                              setG1FillIdx((i) => i + 1);
                              setG1FillFb('');
                            }, 950);
                          } else {
                            playSfx('error');
                            setG1FillFb(`🤔 Chưa phải chữ "${opt}", bé thử chữ khác nhé!`);
                          }
                        }}
                        class="py-4 rounded-2xl bg-white border-2 border-slate-200 hover:border-emerald-400 font-display text-3xl font-black text-slate-900 shadow-xs cursor-pointer"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {g1FillFb && (
                    <div class="rounded-2xl p-3 text-center font-display font-bold bg-emerald-50 text-emerald-900">
                      {g1FillFb}
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        )}

        {/* ===================== GRADE 3 WORKBOOK ===================== */}
        {data.kind === 'g3' && g3Unit && (
          <>
            {tab === 1 && (() => {
              const cur = g3Unit.puzzles[g3PuzIdx % g3Unit.puzzles.length];
              return (
                <div class="space-y-5">
                  <div class="bg-emerald-50 border border-emerald-100 rounded-2xl p-5 text-center">
                    <p class="text-xs font-bold uppercase text-emerald-700 mb-2">
                      Bài 1: Điền chữ cái còn thiếu ({(g3PuzIdx % g3Unit.puzzles.length) + 1}/{g3Unit.puzzles.length})
                    </p>
                    <div class={`${emojiCls} mb-2`}>{cur.e}</div>
                    <div class="text-base font-bold text-slate-600 mb-2">{cur.vi}</div>
                    <div class={`${wordTextCls} font-display font-black tracking-widest text-slate-900 mb-3`}>
                      {cur.miss.split('').join(' ')}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        speakEnglish(cur.full);
                      }}
                      class="px-4 py-2 rounded-xl bg-white border border-emerald-200 text-emerald-700 font-bold text-sm shadow-sm cursor-pointer"
                    >
                      🔊 Nghe từ gợi ý
                    </button>
                  </div>
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {cur.opts.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          unlockAudio();
                          if (opt === cur.ans) {
                            playSfx('success');
                            reward(1);
                            speakEnglish(cur.full);
                            setG3PuzFb(`🎉 Chuẩn luôn! ${cur.full} (${cur.vi}) (+1 ⭐)`);
                            setTimeout(() => {
                              setG3PuzIdx((i) => i + 1);
                              setG3PuzFb('');
                            }, 950);
                          } else {
                            playSfx('error');
                            setG3PuzFb(`🤔 Chưa phải chữ "${opt}", bé thử lại nhé!`);
                          }
                        }}
                        class="py-4 rounded-2xl bg-white border-2 border-slate-200 hover:border-emerald-400 font-display text-3xl font-black text-slate-900 shadow-xs cursor-pointer"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {g3PuzFb && (
                    <div class="rounded-2xl p-3 text-center font-display font-bold bg-emerald-50 text-emerald-900">
                      {g3PuzFb}
                    </div>
                  )}
                </div>
              );
            })()}

            {tab === 2 && g3Sentence && (
              <div class="space-y-5 text-center">
                <div class="bg-sky-50 border border-sky-100 rounded-2xl p-5">
                  <p class="text-xs font-bold uppercase text-sky-700 mb-1">
                    Bài 2: Sắp xếp từ thành câu đúng ({(g3SentIdx % g3Unit.sentences.length) + 1}/{g3Unit.sentences.length})
                  </p>
                  <p class="font-display text-xl sm:text-2xl font-black text-slate-900 mb-2">
                    "{g3Sentence.vi}"
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      speakEnglish(g3Sentence.words.join(' '));
                    }}
                    class="px-4 py-1.5 rounded-xl bg-white border border-sky-200 text-sky-700 text-xs font-bold cursor-pointer"
                  >
                    🔊 Nghe câu mẫu
                  </button>
                </div>

                <div class="min-h-[64px] p-3 rounded-2xl bg-slate-50 border-2 border-dashed border-slate-200 flex flex-wrap justify-center gap-2">
                  {g3Picked.length === 0 ? (
                    <span class="text-sm text-slate-400 self-center font-semibold">
                      Chạm các từ bên dưới để ghép câu...
                    </span>
                  ) : (
                    g3Picked.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setG3Picked(g3Picked.filter((x) => x.id !== item.id));
                          setG3Pool([...g3Pool, item]);
                          setG3SentFb('');
                        }}
                        class="px-4 py-2 rounded-xl bg-sky-600 text-white font-display text-lg font-extrabold shadow-sm cursor-pointer"
                      >
                        {item.w}
                      </button>
                    ))
                  )}
                </div>

                <div class="flex flex-wrap justify-center gap-2">
                  {g3Pool.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        playSfx('click');
                        const nextPicked = [...g3Picked, item];
                        const nextPool = g3Pool.filter((x) => x.id !== item.id);
                        setG3Picked(nextPicked);
                        setG3Pool(nextPool);
                        if (nextPool.length === 0) {
                          const target = g3Sentence.words.join(' ');
                          const attempt = nextPicked.map((x) => x.w).join(' ');
                          if (attempt === target) {
                            playSfx('success');
                            reward(2);
                            speakEnglish(target);
                            confetti({ particleCount: 55, spread: 65, origin: { y: 0.7 } });
                            setG3SentFb(`🎉 Tuyệt vời! "${target}" (+2 ⭐)`);
                            setTimeout(() => setG3SentIdx((i) => i + 1), 1200);
                          } else {
                            playSfx('error');
                            setG3SentFb('🤔 Thứ tự chưa đúng lắm, bé bấm vào từ để xếp lại nhé!');
                          }
                        }
                      }}
                      class="px-4 py-2.5 rounded-xl bg-white border-2 border-amber-300 hover:bg-amber-50 font-display text-lg font-extrabold text-slate-900 cursor-pointer"
                    >
                      {item.w}
                    </button>
                  ))}
                </div>

                {g3SentFb && (
                  <div class="rounded-2xl p-3 font-display font-bold bg-emerald-50 text-emerald-900">
                    {g3SentFb}
                  </div>
                )}
              </div>
            )}

            {tab === 3 && (() => {
              const cur = g3Unit.read[g3ReadIdx % g3Unit.read.length];
              return (
                <div class="space-y-5">
                  <div class="bg-violet-50 border border-violet-100 rounded-2xl p-5 text-center">
                    <p class="text-xs font-bold uppercase text-violet-700 mb-2">
                      Bài 3: Đọc và chọn đáp án đúng ({(g3ReadIdx % g3Unit.read.length) + 1}/{g3Unit.read.length})
                    </p>
                    <p class={`${wordTextCls} font-display font-black text-slate-900`}>{cur.q}</p>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {cur.opts.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          unlockAudio();
                          if (opt === cur.ans) {
                            playSfx('success');
                            reward(1);
                            setG3ReadFb(`🎉 Chính xác! Đáp án là "${cur.ans}" (+1 ⭐)`);
                            setTimeout(() => {
                              setG3ReadIdx((i) => i + 1);
                              setG3ReadFb('');
                            }, 950);
                          } else {
                            playSfx('error');
                            setG3ReadFb(`🤔 "${opt}" chưa đúng rồi, bé thử chọn lại nhé!`);
                          }
                        }}
                        class="py-4 px-4 rounded-2xl bg-white border-2 border-slate-200 hover:border-violet-400 font-display text-xl font-extrabold text-slate-900 cursor-pointer"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {g3ReadFb && (
                    <div class="rounded-2xl p-3 text-center font-display font-bold bg-emerald-50 text-emerald-900">
                      {g3ReadFb}
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        )}
      </section>
    </div>
  );
}
