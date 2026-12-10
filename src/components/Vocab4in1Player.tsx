import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import confetti from 'canvas-confetti';
import AudioControlsBar from './AudioControlsBar';
import { playSfx, speakEnglish, stopAllSpeech, unlockAudio } from '../lib/audio';
import { recordLessonActivity, type ProfileId } from '../lib/progress';

export interface VocabWord {
  w: string;
  chunks: string[];
  ipa: string;
  vi: string;
  e: string;
  sent: string;
  related: { w: string; vi: string; e: string }[];
}

export interface ReinforcementData {
  grade: ProfileId;
  itemSlug: string;
  unitLabel: string;
  emoji: string;
  title: string;
  subtitle: string;
  topics: {
    id: string;
    name: string;
    days: VocabWord[][];
  }[];
}

const CHUNK_COLORS = [
  'text-rose-600',
  'text-sky-600',
  'text-emerald-600',
  'text-violet-600',
  'text-amber-600',
];

function shuffleLetters(word: string): { id: number; ch: string }[] {
  const letters = word
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .split('')
    .map((ch, idx) => ({ id: idx, ch }));
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  return letters;
}

export default function Vocab4in1Player({ data }: { data: ReinforcementData }) {
  const [topicIdx, setTopicIdx] = useState(0);
  const [dayIdx, setDayIdx] = useState(0);
  const [wordIdx, setWordIdx] = useState(0);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [sessionStars, setSessionStars] = useState(0);

  // Step 2: Canvas tracing
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [penColor, setPenColor] = useState('#f43f5e');
  const [traceMsg, setTraceMsg] = useState('');

  // Step 3: Spelling tiles
  const [pool, setPool] = useState<{ id: number; ch: string }[]>([]);
  const [picked, setPicked] = useState<{ id: number; ch: string }[]>([]);
  const [spellFb, setSpellFb] = useState<{ kind: 'idle' | 'ok' | 'err'; text: string }>({
    kind: 'idle',
    text: 'Chạm từng chữ cái bên dưới để ghép thành từ đúng!',
  });

  // Step 4: Speech recognition
  const [listening, setListening] = useState(false);
  const [speechResult, setSpeechResult] = useState('');
  const [speechStatus, setSpeechStatus] = useState<'idle' | 'ok' | 'err'>('idle');

  const topic = data.topics[topicIdx] ?? data.topics[0];
  const dayWords = topic.days[dayIdx] ?? topic.days[0] ?? [];
  const word = dayWords[wordIdx] ?? dayWords[0];
  const activityKey = `${data.grade}/tieng-anh/tang-cuong/${data.itemSlug}`;

  const cleanTarget = useMemo(() => (word?.w ?? '').replace(/[^a-zA-Z]/g, '').toUpperCase(), [word]);

  useEffect(() => {
    return () => stopAllSpeech();
  }, []);

  // Reset step states when word changes
  useEffect(() => {
    if (!word) return;
    setPool(shuffleLetters(word.w));
    setPicked([]);
    setSpellFb({ kind: 'idle', text: 'Chạm từng chữ cái bên dưới để ghép thành từ đúng!' });
    setTraceMsg('');
    setSpeechResult('');
    setSpeechStatus('idle');
  }, [word]);

  // Draw ghost guide on canvas
  const resetCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas || !word) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Primary school ruled lines
    ctx.save();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    [60, 120, 180].forEach((y) => {
      ctx.beginPath();
      ctx.setLineDash(y === 120 ? [6, 6] : []);
      ctx.moveTo(24, y);
      ctx.lineTo(canvas.width - 24, y);
      ctx.stroke();
    });
    ctx.restore();

    // Ghost text
    ctx.save();
    const fontSize = word.w.length > 10 ? 74 : word.w.length > 7 ? 92 : 112;
    ctx.font = `900 ${fontSize}px Nunito, Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(word.w, canvas.width / 2, canvas.height / 2 + 4);
    ctx.restore();
  };

  useEffect(() => {
    if (step === 2) resetCanvas();
  }, [step, word]);

  const getCanvasPos = (e: PointerEvent) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (e: PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getCanvasPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pos = getCanvasPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const onPointerUp = () => {
    drawingRef.current = false;
  };

  const rewardStar = (amount = 1) => {
    setSessionStars((s) => s + amount);
    recordLessonActivity(activityKey, amount, data.grade);
  };

  const pickLetter = (tile: { id: number; ch: string }) => {
    unlockAudio();
    playSfx('click');
    const nextPicked = [...picked, tile];
    const nextPool = pool.filter((t) => t.id !== tile.id);
    setPicked(nextPicked);
    setPool(nextPool);

    if (nextPool.length === 0) {
      const attempt = nextPicked.map((t) => t.ch).join('');
      if (attempt === cleanTarget) {
        playSfx('success');
        rewardStar(2);
        setSpellFb({ kind: 'ok', text: `🎉 Tuyệt vời! Bé ghép đúng từ "${word.w}"! (+2 ⭐)` });
        speakEnglish(word.w);
        confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
      } else {
        playSfx('error');
        setSpellFb({ kind: 'err', text: `Chưa đúng rồi ("${attempt}"). Bé bấm Xóa ghép lại nhé!` });
      }
    }
  };

  const unpickLetter = (tile: { id: number; ch: string }) => {
    setPicked(picked.filter((t) => t.id !== tile.id));
    setPool([...pool, tile]);
    setSpellFb({ kind: 'idle', text: 'Chạm từng chữ cái bên dưới để ghép thành từ đúng!' });
  };

  const startSpeakingCheck = () => {
    unlockAudio();
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognition; webkitSpeechRecognition?: new () => SpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechStatus('err');
      setSpeechResult('Trình duyệt này chưa hỗ trợ nhận diện giọng nói. Bé bấm nút nghe mẫu rồi đọc to cho ba/mẹ nghe nhé!');
      return;
    }

    stopAllSpeech();
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 3;

    setListening(true);
    setSpeechStatus('idle');
    setSpeechResult('🎤 Đang nghe bé nói...');

    rec.onresult = (event: SpeechRecognitionEvent) => {
      setListening(false);
      const alts: string[] = [];
      for (let i = 0; i < event.results[0].length; i++) {
        alts.push(event.results[0][i].transcript.trim());
      }
      const targetNorm = word.w.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
      const matched = alts.some((a) => a.toLowerCase().replace(/[^a-z0-9 ]/g, '').includes(targetNorm));
      if (matched) {
        playSfx('success');
        rewardStar(2);
        setSpeechStatus('ok');
        setSpeechResult(`🌟 Quá chuẩn! Máy nghe được: "${alts[0]}" (+2 ⭐)`);
        confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
      } else {
        playSfx('error');
        setSpeechStatus('err');
        setSpeechResult(`Máy nghe được: "${alts[0]}". Bé nghe mẫu lại rồi thử nói "${word.w}" nhé!`);
      }
    };

    rec.onerror = () => {
      setListening(false);
      setSpeechStatus('err');
      setSpeechResult('Chưa nghe rõ giọng bé (hoặc chưa cấp quyền Micro). Bé thử lại nhé!');
    };

    rec.onend = () => setListening(false);
    rec.start();
  };

  if (!word) return null;

  return (
    <div class="space-y-5">
      {/* Header */}
      <section class="bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-4 sm:p-5 space-y-4">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-rose-500 flex items-center justify-center text-2xl shadow-sm shrink-0">
              {data.emoji}
            </div>
            <div>
              {data.unitLabel && (
                <span class="inline-block text-[11px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200 mb-0.5">
                  Tăng cường 4-trong-1 • {data.unitLabel}
                </span>
              )}
              <h1 class="font-display text-xl sm:text-2xl font-black text-slate-900">{data.title}</h1>
              <p class="text-xs sm:text-sm text-slate-500">
                Mở rộng từ liên quan • Tách vần dễ nhớ • Tập tô viết • Luyện nói chấm điểm
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2 self-start md:self-auto">
            <span class="text-xs font-bold text-amber-800">Sao buổi này:</span>
            <span class="font-display text-xl font-black text-amber-600">{sessionStars} ⭐</span>
          </div>
        </div>

        <div class="pt-3 border-t border-slate-100 space-y-3">
          <AudioControlsBar
            onVoiceChange={(m) => speakEnglish(word.w, m)}
          />

          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-bold text-slate-500 uppercase">Lộ trình 3 ngày / tuần:</span>
            {topic.days.map((d, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setDayIdx(i);
                  setWordIdx(0);
                }}
                class={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  dayIdx === i
                    ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-violet-300'
                }`}
              >
                📅 Ngày {i + 1} ({d.length} từ)
              </button>
            ))}
          </div>

          {data.topics.length > 1 && (
            <div class="flex flex-wrap gap-1.5">
              {data.topics.map((t, i) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTopicIdx(i);
                    setDayIdx(0);
                    setWordIdx(0);
                  }}
                  class={`px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                    topicIdx === i ? 'bg-sky-600 text-white border-sky-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Main Workspace */}
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Word List */}
        <aside class="lg:col-span-4 bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-4">
          <h2 class="font-display text-base font-black text-slate-800 mb-3">
            📚 Từ vựng Ngày {dayIdx + 1} ({dayWords.length} từ)
          </h2>
          <div class="grid grid-cols-2 lg:grid-cols-1 gap-2">
            {dayWords.map((w, idx) => (
              <button
                key={w.w}
                type="button"
                onClick={() => {
                  unlockAudio();
                  setWordIdx(idx);
                  speakEnglish(w.w);
                }}
                class={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                  idx === wordIdx
                    ? 'bg-rose-50 border-rose-300 shadow-sm'
                    : 'bg-slate-50/70 border-slate-100 hover:bg-sky-50 hover:border-sky-200'
                }`}
              >
                <span class="text-2xl shrink-0">{w.e}</span>
                <div class="min-w-0">
                  <div class="font-display text-sm font-black text-slate-900 truncate">{w.w}</div>
                  <div class="text-xs text-slate-500 truncate">{w.vi}</div>
                </div>
              </button>
            ))}
          </div>
        </aside>

        {/* Right 4-Step Practice */}
        <section class="lg:col-span-8 bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-4 sm:p-6">
          <nav class="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-2xl mb-5">
            {(
              [
                [1, '1. Nhớ chữ & Mở rộng'],
                [2, '2. Tập tô & Viết'],
                [3, '3. Ghép chữ cái'],
                [4, '4. Nghe & Nói'],
              ] as [1 | 2 | 3 | 4, string][]
            ).map(([s, label]) => (
              <button
                key={s}
                type="button"
                onClick={() => setStep(s)}
                class={`px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                  step === s ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* STEP 1 */}
          {step === 1 && (
            <div class="space-y-5">
              <div class="bg-gradient-to-br from-sky-50 to-indigo-50 border border-sky-100 rounded-3xl p-6 text-center">
                <div class="text-6xl mb-2">{word.e}</div>
                <div class="font-display text-4xl sm:text-5xl font-black tracking-wide mb-2">
                  {word.chunks.map((c, i) => (
                    <span key={i} class={CHUNK_COLORS[i % CHUNK_COLORS.length]}>
                      {c}
                    </span>
                  ))}
                </div>
                {word.ipa && <p class="text-sm font-bold text-sky-700 mb-1">{word.ipa}</p>}
                <p class="font-display text-2xl font-extrabold text-rose-600 mb-4">{word.vi}</p>
                <div class="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      speakEnglish(word.w);
                    }}
                    class="px-5 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-sm shadow-sm cursor-pointer"
                  >
                    🔊 Nghe đọc từ
                  </button>
                  {word.sent && (
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        speakEnglish(word.sent);
                      }}
                      class="px-4 py-2.5 rounded-2xl bg-white border border-sky-200 hover:border-sky-400 text-sky-800 font-bold text-sm shadow-sm cursor-pointer"
                    >
                      💬 "{word.sent}"
                    </button>
                  )}
                </div>
              </div>

              {word.related.length > 0 && (
                <div class="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 sm:p-5">
                  <h3 class="font-display text-sm font-black uppercase text-amber-800 mb-3">
                    🕸️ Từ vựng mở rộng liên quan (chạm để nghe)
                  </h3>
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {word.related.map((r) => (
                      <button
                        key={r.w}
                        type="button"
                        onClick={() => {
                          unlockAudio();
                          speakEnglish(r.w);
                        }}
                        class="bg-white border border-amber-200 hover:border-rose-400 rounded-2xl p-3 text-center transition hover:scale-105 shadow-xs cursor-pointer"
                      >
                        <div class="text-3xl mb-1">{r.e}</div>
                        <div class="font-display text-sm font-black text-slate-900">{r.w}</div>
                        <div class="text-xs text-slate-500">{r.vi}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: TRACE CANVAS */}
          {step === 2 && (
            <div class="space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="font-display text-lg font-black text-slate-900">
                    ✍️ Bé tập tô theo nét chữ mờ: <span class="text-rose-600">{word.w}</span>
                  </h3>
                  <p class="text-xs text-slate-500">Dùng ngón tay, bút cảm ứng hoặc chuột tô theo nét bên dưới</p>
                </div>
                <div class="flex items-center gap-2">
                  {[
                    ['#f43f5e', 'bg-rose-500', 'Bút đỏ'],
                    ['#0ea5e9', 'bg-sky-500', 'Bút xanh'],
                    ['#10b981', 'bg-emerald-500', 'Bút xanh lá'],
                  ].map(([hex, bg, label]) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={label}
                      onClick={() => setPenColor(hex)}
                      class={`w-7 h-7 rounded-full ${bg} cursor-pointer ${
                        penColor === hex ? 'ring-2 ring-offset-2 ring-slate-600' : ''
                      }`}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      resetCanvas();
                      setTraceMsg('');
                    }}
                    class="ml-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    🗑️ Xóa viết lại
                  </button>
                </div>
              </div>

              <div class="bg-white border-2 border-dashed border-sky-300 rounded-3xl overflow-hidden flex justify-center">
                <canvas
                  ref={canvasRef}
                  width={600}
                  height={240}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                  style={{ touchAction: 'none' }}
                  class="w-full max-w-[600px] h-auto cursor-crosshair"
                />
              </div>

              <div class="text-center space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    playSfx('success');
                    rewardStar(1);
                    speakEnglish(word.w);
                    setTraceMsg(`🌟 Giỏi quá! Bé đã tập viết xong từ "${word.w}" (+1 ⭐)`);
                  }}
                  class="px-5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm shadow-sm cursor-pointer"
                >
                  ⭐ Con viết xong rồi!
                </button>
                {traceMsg && <p class="text-sm font-bold text-emerald-700">{traceMsg}</p>}
              </div>
            </div>
          )}

          {/* STEP 3: SPELLING TILES */}
          {step === 3 && (
            <div class="space-y-5 text-center">
              <div class="bg-sky-50 border border-sky-100 rounded-2xl p-4">
                <div class="text-5xl mb-1">{word.e}</div>
                <p class="font-display text-xl font-black text-slate-900">{word.vi}</p>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    speakEnglish(word.w);
                  }}
                  class="mt-2 px-4 py-1.5 rounded-xl bg-white border border-sky-200 text-sky-700 text-xs font-bold cursor-pointer"
                >
                  🔊 Nghe gợi ý
                </button>
              </div>

              {/* Answer slots */}
              <div class="flex flex-wrap justify-center gap-2 min-h-[58px] p-3 rounded-2xl bg-slate-50 border-2 border-dashed border-slate-200">
                {picked.length === 0 ? (
                  <span class="text-sm text-slate-400 self-center font-semibold">Chạm chữ cái bên dưới...</span>
                ) : (
                  picked.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => unpickLetter(t)}
                      class="w-12 h-12 rounded-xl bg-sky-500 text-white font-display text-2xl font-black shadow-sm cursor-pointer"
                    >
                      {t.ch}
                    </button>
                  ))
                )}
              </div>

              {/* Available letters */}
              <div class="flex flex-wrap justify-center gap-2">
                {pool.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => pickLetter(t)}
                    class="w-12 h-12 rounded-xl bg-white border-2 border-amber-300 hover:bg-amber-50 text-slate-900 font-display text-2xl font-black shadow-xs transition active:scale-95 cursor-pointer"
                  >
                    {t.ch}
                  </button>
                ))}
              </div>

              <div class="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPool(shuffleLetters(word.w));
                    setPicked([]);
                    setSpellFb({ kind: 'idle', text: 'Chạm từng chữ cái bên dưới để ghép thành từ đúng!' });
                  }}
                  class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  🔄 Xóa ghép lại
                </button>
              </div>

              <div
                class={`rounded-2xl px-4 py-3 font-display font-bold text-sm sm:text-base ${
                  spellFb.kind === 'ok'
                    ? 'bg-emerald-100 text-emerald-900'
                    : spellFb.kind === 'err'
                      ? 'bg-rose-100 text-rose-900'
                      : 'bg-slate-50 text-slate-500'
                }`}
              >
                {spellFb.text}
              </div>
            </div>
          )}

          {/* STEP 4: LISTEN & SPEAK */}
          {step === 4 && (
            <div class="space-y-5 text-center">
              <div class="bg-gradient-to-br from-rose-50 to-amber-50 border border-rose-100 rounded-3xl p-6">
                <div class="text-5xl mb-2">{word.e}</div>
                <div class="font-display text-3xl sm:text-4xl font-black text-slate-900">{word.w}</div>
                {word.ipa && <p class="text-sm font-bold text-sky-700 mt-1">{word.ipa}</p>}
                <p class="font-display text-lg font-bold text-rose-600 mt-1">{word.vi}</p>
                <div class="mt-4 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      speakEnglish(word.w);
                    }}
                    class="px-5 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-sm shadow-sm cursor-pointer"
                  >
                    🔊 1. Nghe mẫu chuẩn
                  </button>
                  <button
                    type="button"
                    onClick={startSpeakingCheck}
                    disabled={listening}
                    class={`px-6 py-2.5 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-sm shadow-sm cursor-pointer ${
                      listening ? 'mic-listening' : ''
                    }`}
                  >
                    {listening ? '🎤 Đang nghe bé nói...' : '🎙️ 2. Bấm & Đọc to'}
                  </button>
                </div>
              </div>

              {speechResult && (
                <div
                  class={`rounded-2xl p-4 font-display font-bold text-sm sm:text-base ${
                    speechStatus === 'ok'
                      ? 'bg-emerald-100 text-emerald-900'
                      : speechStatus === 'err'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-sky-50 text-sky-900'
                  }`}
                >
                  {speechResult}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
