'use client';

import { useMemo, useState } from 'react';
import { useAtom, useAtomValue } from 'jotai';
import { CalendarPlus2, PencilLine, Check, Clock3 } from 'lucide-react';
import { useSubjects, chaptersAtom, booksAtom, useTaskActions } from '@/lib/atoms';
import { dayjs } from '@/lib/dates';
import { hasChanged } from '@/lib/planner.mjs';
import { duration, endTime, rangeLabel, spanLabel } from '@/lib/schedule.mjs';
import { editorAtom } from '@/lib/view';
import { Modal, DeleteButton, SubjectIcon } from '../shared';

const categories = {
    lecture: 'Lecture', theory: 'Theory', revision: 'Revision', practice: 'Practice',
    test: 'Test / assignment', school: 'School', tuition: 'Tuition', others: 'Others',
};

function TaskForm({ task, date, time = '09:00', moving, close, initialSubject = '' }) {
    const { tasks, addTask, updateTask, deleteTask } = useTaskActions();
    const { all, active, byId } = useSubjects();
    const choices = all.filter(s => !s.archived_at || s.id === task?.subject_id);
    const [form, setForm] = useState(() => moving ? {
        ...task, date, start_time: time, end_time: endTime(time, duration(task)),
    } : task ? { ...task } : {
        id: crypto.randomUUID(), title: '', subject_id: initialSubject, chapter_id: '', book_id: '',
        category: active.length ? 'lecture' : 'others', priority: 'medium', status: 'pending', date, start_time: time,
        end_time: endTime(time, 60), notes: '',
        is_backlog: false, original_date: null,
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const allChapters = useAtomValue(chaptersAtom);
    const allBooks = useAtomValue(booksAtom);
    const chapters = useMemo(() => allChapters.filter(c => c.subject_id === form.subject_id), [allChapters, form.subject_id]);
    const books = useMemo(() => allBooks.filter(b => b.subject_id === form.subject_id), [allBooks, form.subject_id]);
    const length = duration(form);
    const nextDay = form.end_time < form.start_time;
    const field = name => ({
        value: form[name] ?? '',
        onChange: e => { setForm({ ...form, [name]: e.target.value }); setError(''); },
    });
    const choose = id => {
        setForm({ ...form, subject_id: id, chapter_id: '', book_id: '' });
        setError('');
    };
    const save = async (e, remove = false) => {
        e?.preventDefault();
        if (busy) return;
        if (!remove) {
            if (form.subject_id && (!byId[form.subject_id] ||
                (byId[form.subject_id].archived_at && task?.subject_id !== form.subject_id))) {
                return setError('This subject is no longer available. Choose another subject.');
            }
            if (!form.title.trim()) return setError('Give the task a title.');
            if (!form.subject_id && form.category !== 'others') return setError('Choose a subject or use the Others category.');
            if (!length) return setError('Choose different start and end times.');
        }
        if (hasChanged(tasks, task)) {
            return setError('This task changed elsewhere. Reopen it to review the latest version.');
        }
        setBusy(true);
        const record = { ...form, title: form.title.trim(), subject_id: form.subject_id || null,
            chapter_id: chapters.some(c => c.id === form.chapter_id) ? form.chapter_id : null,
            book_id: books.some(b => b.id === form.book_id) ? form.book_id : null };
        const saved = await (remove ? deleteTask(task.id) : task ? updateTask(task.id, record) : addTask(record));
        if (saved) close();
        else {
            setBusy(false);
            setError('Changes weren’t saved. Check your connection and try again.');
        }
    };

    return <Modal title={moving ? 'Move task' : task ? 'Edit task' : 'New task'} icon={task ? <PencilLine/> : <CalendarPlus2/>}
        onClose={close} className="task-editor">
        <form onSubmit={save}>
            <fieldset disabled={busy} className="fields">
                {moving && <p>Previously {dayjs(task.date).format('ddd, MMM D')} · {rangeLabel(task)}</p>}
                <input className="task-name" data-focus aria-label="Task title" placeholder="What will you study?" maxLength={300} {...field('title')}/>
                <div className="field"><span>Subject</span>
                    {!active.length && <p>Use Others for a task without a subject, or add a subject on the Subjects page.</p>}
                    <div className="subject-picker">{choices.map(s => <button type="button" key={s.id}
                        style={{ '--tint': s.tint }} aria-pressed={form.subject_id === s.id}
                        onClick={() => choose(form.subject_id === s.id ? '' : s.id)}>
                        <SubjectIcon id={s.id} size={16}/>{s.name}{s.archived_at && ' (archived)'}
                    </button>)}</div>
                </div>
                <div className="form-row schedule-fields">
                    <label>Date<input required type="date" {...field('date')}/></label>
                    <label>Start<input required type="time" {...field('start_time')}/></label>
                    <label>End<input required type="time" {...field('end_time')}/></label>
                </div>
                <div className="duration"><Clock3 size={14}/>{spanLabel(length)}{nextDay && ' · Ends tomorrow'}</div>
                <div className="form-row">
                    <label>Category<select {...field('category')}>{Object.entries(categories).map(([id, name]) =>
                        <option key={id} value={id}>{name}</option>)}</select></label>
                    <label>Priority<select {...field('priority')}>
                        <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
                    </select></label>
                    {task && <label>Status<select {...field('status')}>
                        <option value="pending">Pending</option><option value="in_progress">In progress</option>
                        <option value="done">Completed</option><option value="skipped">Skipped</option>
                        {task.status === 'missed' && <option value="missed">Missed</option>}
                    </select></label>}
                </div>
                {(chapters.length > 0 || books.length > 0) && <div className="form-row">
                    {chapters.length > 0 && <label>Chapter<select {...field('chapter_id')}>
                        <option value="">No chapter</option>{chapters.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
                    </select></label>}
                    {books.length > 0 && <label>Book<select {...field('book_id')}>
                        <option value="">No book</option>{books.map(b => <option value={b.id} key={b.id}>{b.title}</option>)}
                    </select></label>}
                </div>}
                <label>Notes<textarea {...field('notes')} rows={2} maxLength={16000} placeholder="Add details or a reminder…"/></label>
                {error && <p role="alert">{error}</p>}
            </fieldset>
            <footer>
                {task && <DeleteButton onDelete={() => save(null, true)}/>}
                <button type="button" className="btn" onClick={close}>Cancel</button>
                <button className="btn primary" type="submit" disabled={busy}><Check/>{busy ? 'Saving…' : task ? 'Save changes' : 'Create task'}</button>
            </footer>
        </form>
    </Modal>;
}

export default function TaskModal() {
    const [editor, setEditor] = useAtom(editorAtom);
    return editor && <TaskForm {...editor} close={() => setEditor(active => active === editor ? null : active)}/>;
}
