import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const gradeEnum = z.enum(['lop-1', 'lop-2', 'lop-3', 'lop-4', 'lop-5']);

const lessonItemSchema = z.object({
  id: z.string(),
  en: z.string(),
  audio: z.string().optional(),
  ipa: z.string().default(''),
  vi: z.string(),
  emoji: z.string().default('✨'),
  bg: z.string().optional(),
  border: z.string().optional(),
  hex: z.string().optional(),
  sentEn: z.string().default(''),
  sentVi: z.string().default(''),
});

const songTokenSchema = z.object({
  text: z.string(),
  part: z.string().optional(),
});

const lessons = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/lessons' }),
  schema: z.object({
    grade: gradeEnum,
    subject: z.string(),
    lessonSlug: z.string(),
    order: z.number(),
    unitLabel: z.string().default(''),
    emoji: z.string().default('📘'),
    title: z.string(),
    fullTitle: z.string(),
    subtitle: z.string().default(''),
    scene: z.string().optional(),
    items: z.array(lessonItemSchema).min(1),
    song: z.object({
      title: z.string(),
      videos: z.array(z.object({ id: z.string(), label: z.string() })).default([]),
      lines: z
        .array(
          z.object({
            tokens: z.array(songTokenSchema),
            vi: z.string(),
          })
        )
        .default([]),
    }),
    quizTitle: z.string().default('⭐ Trò chơi luyện tập'),
  }),
});

const vocabWordSchema = z.object({
  w: z.string(),
  chunks: z.array(z.string()).min(1),
  ipa: z.string().default(''),
  vi: z.string(),
  e: z.string().default('✨'),
  sent: z.string().default(''),
  related: z
    .array(
      z.object({
        w: z.string(),
        vi: z.string(),
        e: z.string().default('✨'),
      })
    )
    .default([]),
});

const reinforcements = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/reinforcements' }),
  schema: z.object({
    grade: gradeEnum,
    subject: z.string(),
    itemSlug: z.string(),
    order: z.number(),
    unitLabel: z.string().default(''),
    emoji: z.string().default('🚀'),
    title: z.string(),
    subtitle: z.string().default(''),
    topics: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          days: z.array(z.array(vocabWordSchema)),
        })
      )
      .min(1),
  }),
});

const workbookG1UnitSchema = z.object({
  id: z.string(),
  name: z.string(),
  vi: z.string(),
  words: z.array(
    z.object({
      w: z.string(),
      a: z.string().optional(),
      e: z.string(),
      vi: z.string(),
      miss: z.string(),
      ans: z.string(),
      opts: z.array(z.string()),
    })
  ),
});

const workbookG3UnitSchema = z.object({
  id: z.string(),
  name: z.string(),
  vi: z.string(),
  puzzles: z.array(
    z.object({
      e: z.string(),
      vi: z.string(),
      miss: z.string(),
      ans: z.string(),
      opts: z.array(z.string()),
      full: z.string(),
    })
  ),
  sentences: z.array(
    z.object({
      vi: z.string(),
      words: z.array(z.string()),
    })
  ),
  read: z.array(
    z.object({
      q: z.string(),
      opts: z.array(z.string()),
      ans: z.string(),
    })
  ),
});

const workbooks = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/workbooks' }),
  schema: z.discriminatedUnion('kind', [
    z.object({
      grade: gradeEnum,
      subject: z.string(),
      kind: z.literal('g1'),
      title: z.string(),
      subtitle: z.string(),
      units: z.array(workbookG1UnitSchema),
    }),
    z.object({
      grade: gradeEnum,
      subject: z.string(),
      kind: z.literal('g3'),
      title: z.string(),
      subtitle: z.string(),
      units: z.array(workbookG3UnitSchema),
    }),
  ]),
});

const baseQuestion = {
  id: z.string(),
  num: z.number(),
  points: z.number(),
  section: z.string().optional(),
  text: z.string(),
  mediaHtml: z.string().optional(),
  explain: z.string().optional(),
};

const examQuestionSchema = z.discriminatedUnion('type', [
  z.object({
    ...baseQuestion,
    type: z.literal('mcq'),
    options: z.array(z.object({ key: z.string(), text: z.string() })),
    answer: z.string(),
  }),
  z.object({
    ...baseQuestion,
    type: z.literal('match'),
    leftItems: z.array(z.object({ id: z.string(), label: z.string() })),
    rightItems: z.array(z.object({ id: z.string(), label: z.string() })),
    answer: z.record(z.string(), z.string()),
  }),
  z.object({
    ...baseQuestion,
    type: z.literal('tf'),
    items: z.array(z.object({ id: z.string(), text: z.string(), answer: z.enum(['Đ', 'S']) })),
  }),
  z.object({
    ...baseQuestion,
    type: z.literal('order'),
    items: z.array(z.object({ id: z.string(), text: z.string(), answer: z.string() })),
  }),
  z.object({
    ...baseQuestion,
    type: z.literal('fill'),
    wordBank: z.array(z.string()),
    parts: z.array(
      z.union([
        z.string(),
        z.object({ blankIndex: z.number(), answer: z.string() }),
      ])
    ),
  }),
  z.object({
    ...baseQuestion,
    type: z.literal('checkbox'),
    items: z.array(z.object({ id: z.string(), text: z.string(), correct: z.boolean() })),
  }),
  z.object({
    ...baseQuestion,
    type: z.literal('essay'),
    subPrompt: z.string().optional(),
    sampleAnswer: z.string(),
    scoreSteps: z.array(z.number()),
  }),
]);

const exams = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/exams' }),
  schema: z.object({
    grade: gradeEnum,
    subject: z.string(),
    termSlug: z.string(),
    termLabel: z.string(),
    title: z.string(),
    subtitle: z.string(),
    badge: z.string().default('KNTT'),
    description: z.string().default(''),
    emoji: z.string().default('📝'),
    theme: z.enum(['sky', 'indigo', 'rose', 'emerald', 'violet', 'amber']).default('sky'),
    order: z.number().default(99),
    exams: z.array(
      z.object({
        id: z.number(),
        title: z.string(),
        subtitle: z.string().default(''),
        questions: z.array(examQuestionSchema),
      })
    ),
  }),
});

export const collections = { lessons, reinforcements, workbooks, exams };
