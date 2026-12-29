'use client';

import { useMemo, useState } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { CalendarDays, Check, CheckCheck, SkipForward } from 'lucide-react';
import { useTaskActions, chaptersAtom, useSubjects } from '@/lib/atoms';
import { backlogAtom, editorAtom, todayAtom } from '@/lib/view';
import { dayjs } from '@/lib/dates';
import { rangeLabel } from '@/lib/schedule.mjs';
import { DeleteButton, SubjectIcon } from '@/components/shared';

export default function BacklogsPage() {
    const { byId } = useSubjects();
    const { updateTask, deleteTask } = useTaskActions();
    const tasks = useAtomValue(backlogAtom);
    const allChapters = useAtomValue(chaptersAtom);
    const chapters = useMemo(() => new Map(allChapters.map(c => [c.id, c.name])), [allChapters]);
    const [limit, setLimit] = useState(50);
    const today = useAtomValue(todayAtom);
    const edit = useSetAtom(editorAtom);
    const [selected, setSelected] = useState(new Set());
    const visible = tasks.slice(0, limit);
    const active = visible.filter(t => selected.has(t.id));
    const all = active.length === visible.length;
    const toggle = id => {
        const next = new Set(selected);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelected(next);
    };
    const bulk = patch => {
        active.forEach(t => patch ? updateTask(t.id, patch) : deleteTask(t.id));
        setSelected(new Set());
    };
    if (!tasks.length) return <section className="empty panel">
        <CheckCheck size={38}/><h2>All caught up</h2><p>Your unfinished tasks will appear here when they’re overdue.</p>
    </section>;

    return <>
        <div className="bulk">
            <label><input type="checkbox" checked={all}
                onChange={() => setSelected(new Set(all ? [] : visible.map(t => t.id)))}/>
                {active.length ? active.length + ' selected' : visible.length < tasks.length
                    ? 'Select shown (' + visible.length + ' of ' + tasks.length + ')' : 'Select all (' + tasks.length + ')'}</label>
            {active.length > 0 && <>
                <button className="btn" onClick={() => bulk({ status: 'done' })}><Check/>Done</button>
                <button className="btn" onClick={() => bulk({ date: today })}><CalendarDays/>Today</button>
                <button className="btn" onClick={() => bulk({ date: dayjs(today).add(1, 'day').format('YYYY-MM-DD') })}>Tomorrow</button>
                <button className="btn" onClick={() => bulk({ status: 'skipped' })}><SkipForward/>Skip</button>
                <DeleteButton onDelete={() => bulk(null)}/>
            </>}
        </div>
        <div className="backlog-list">
            {visible.map(task => {
                const days = dayjs(today).diff(task.date, 'day');
                return <div className="backlog-row" key={task.id} style={{ '--tint': byId[task.subject_id]?.tint }}>
                    <input type="checkbox" aria-label={'Select ' + task.title} checked={selected.has(task.id)} onChange={() => toggle(task.id)}/>
                    <i className="subject-icon"><SubjectIcon id={task.subject_id}/></i>
                    <button onClick={() => edit({ task })}>
                        <strong>{task.title}</strong>
                        <span>{[dayjs(task.date).format('MMM D'), rangeLabel(task), byId[task.subject_id]?.name, chapters.get(task.chapter_id), task.category].filter(Boolean).join(' · ')}</span>
                    </button>
                    <small className={days > 7 ? 'late' : ''}>{days > 0 ? days + 'd overdue' : 'Backlog'}</small>
                    <button className="icon-btn" title="Mark complete" onClick={() => updateTask(task.id, { status: 'done' })}><Check/></button>
                </div>;
            })}
        </div>
        {tasks.length > limit && <button className="btn" onClick={() => setLimit(limit + 50)}>
            Show more ({tasks.length - limit} remaining)
        </button>}
    </>;
}
