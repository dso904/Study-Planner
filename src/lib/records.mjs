import { z } from 'zod';
import { subjectIcons } from './subjects.mjs';
import { normalizeTask } from './planner.mjs';

const id = z.guid().toLowerCase();
export const validId = value => id.safeParse(value).success;
const timestamp = z.iso.datetime({ offset: true });
const metadata = { id, created_at: timestamp.nullish(), updated_at: timestamp.nullish() };
const text = z.string().max(16000).refine(s => s.isWellFormed() && !s.includes('\0'));
const required = text.refine(s => s.trim().length > 0);
const nonnegative = z.int32().nonnegative().nullish();
const link = id.or(z.literal('')).nullish();
const time = z.iso.time({ precision: -1 });
const schemas = {
    subjects: z.strictObject({
        ...metadata,
        name: z.string().trim().min(1).max(100).refine(s => s.isWellFormed() && !/\p{Cc}/u.test(s)),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).toLowerCase(),
        icon: z.enum(subjectIcons), sort_order: z.int32().nonnegative(), archived_at: timestamp.nullable(),
    }),
    tasks: z.strictObject({
        ...metadata, title: required, date: z.iso.date(),
        subject_id: link,
        chapter_id: link, book_id: link,
        category: z.enum(['lecture', 'theory', 'revision', 'practice', 'test', 'school', 'tuition', 'others']),
        status: z.enum(['pending', 'in_progress', 'done', 'skipped', 'missed']),
        priority: z.enum(['high', 'medium', 'low']),
        start_time: time, end_time: time, notes: text.nullish(),
        original_date: z.iso.date().nullish(), time_spent: nonnegative,
        is_backlog: z.boolean().nullish(),
    }).refine(t => t.subject_id || (t.category === 'others' && !t.chapter_id && !t.book_id))
        .refine(t => t.start_time !== t.end_time),
    chapters: z.strictObject({
        ...metadata, subject_id: id, name: required, notes: text.nullish(),
        status: z.enum(['not_started', 'in_progress', 'completed']), sort_order: nonnegative,
    }),
    notes: z.strictObject({ ...metadata, text: required, done: z.boolean() }),
    books: z.strictObject({
        ...metadata, subject_id: id, title: required, author: text.nullish(),
        publisher: text.nullish(), sort_order: nonnegative,
    }),
};

export const columns = Object.freeze(Object.fromEntries(Object.entries(schemas)
    .map(([table, schema]) => [table, Object.keys(schema.shape).join(',')])));

const deletion = z.strictObject({ id, updated_at: timestamp.nullable() });
const position = z.strictObject({ id, updated_at: timestamp });
export const subjectMove = z.strictObject({
    item: position, neighbor: position, direction: z.literal(-1).or(z.literal(1)),
});

export function parseRecord(table, method, body) {
    if (!Object.hasOwn(schemas, table) || !['POST','PATCH','DELETE'].includes(method)) return null;
    const schema = method === 'DELETE' ? deletion : schemas[table];
    const result = schema.safeParse(body);
    if (!result.success) return null;
    const record = result.data;
    if (method !== 'POST' && record.updated_at === undefined) return null;
    if (table !== 'tasks' || method === 'DELETE') return record;
    record.subject_id ||= null;
    record.book_id ||= null;
    record.chapter_id ||= null;
    return normalizeTask(record);
}
