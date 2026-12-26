import { z } from 'zod';
import { SUBJECTS } from './subjects.mjs';
import { normalizeTask } from './planner.mjs';

const id = z.guid();
export const validId = value => id.safeParse(value).success;
const timestamp = z.iso.datetime({ offset: true });
const metadata = { id, created_at: timestamp.nullish(), updated_at: timestamp.nullish() };
const subject = z.enum(SUBJECTS.map(s => s.id));
const text = z.string().max(16000).refine(s => !s.includes('\0'));
const required = text.refine(s => s.trim().length > 0);
const nonnegative = z.int32().nonnegative().nullish();
const link = id.or(z.literal('')).nullish();
const time = z.iso.time({ precision: -1 });
const schemas = {
    tasks: z.strictObject({
        ...metadata, title: required, date: z.iso.date(),
        subject_id: subject.or(z.literal('')), subject_name: text.nullish(),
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
        ...metadata, subject_id: subject, name: required, notes: text.nullish(),
        status: z.enum(['not_started', 'in_progress', 'completed']), sort_order: nonnegative,
    }),
    notes: z.strictObject({ ...metadata, text: required, done: z.boolean() }),
    books: z.strictObject({
        ...metadata, subject_id: subject, title: required, author: text.nullish(),
        publisher: text.nullish(), sort_order: nonnegative,
    }),
};

export const columns = Object.fromEntries(Object.entries(schemas)
    .map(([table, schema]) => [table, Object.keys(schema.shape).join(',')]));

const deletion = z.strictObject({ id, updated_at: timestamp.nullable() });

export function parseRecord(table, method, body) {
    const schema = method === 'DELETE' ? deletion : schemas[table];
    const result = schema.safeParse(body);
    if (!result.success) return null;
    const record = result.data;
    if (method !== 'POST' && record.updated_at === undefined) return null;
    if (table !== 'tasks' || method === 'DELETE') return record;
    record.subject_name = SUBJECTS.find(s => s.id === record.subject_id)?.name || '';
    record.book_id ||= null;
    record.chapter_id ||= null;
    return normalizeTask(record);
}
