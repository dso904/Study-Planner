'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useAtomValue, useSetAtom } from 'jotai';
import { ArrowUpRight, CheckCheck, Clock, Flame, ListTodo } from 'lucide-react';
import { tasksAtom, chaptersAtom, useSubjects } from '@/lib/atoms';
import { backlogAtom, dailyAtom, todayAtom, editorAtom } from '@/lib/view';
import { dayjs } from '@/lib/dates';
import { duration, spanLabel, rangeLabel } from '@/lib/schedule.mjs';
import { Progress, SubjectIcon } from '@/components/shared';

const percent = (part, total) => total ? Math.round(part * 100 / total) : 0;
const key = d => d.format('YYYY-MM-DD');

function summarize(tasks, chapters, today, subjects) {
    const now = dayjs(today);
    const monday = now.startOf('isoWeek');
    const days = Array.from({ length: 14 }, (_, i) => {
        const date = now.subtract(13 - i, 'day');
        return { date: key(date), label: date.format('D'), time: 0 };
    });
    const weeks = Array.from({ length: 4 }, (_, i) => {
        const date = monday.subtract(3 - i, 'week');
        return { date: key(date), label: date.format('MMM D'), time: 0, done: 0, total: 0 };
    });
    const nextMonday = key(monday.add(1, 'week'));
    const week = weeks.at(-1);
    const byDate = new Map(days.map(d => [d.date, d]));
    const breakdown = subjects.map(s => ({ ...s, total: 0, done: 0, time: 0, chapters: 0, completed: 0, started: 0 }));
    const bySubject = new Map(breakdown.map(s => [s.id, s]));
    const categories = new Map();
    const upcoming = [];
    let done = 0;
    for (const chapter of chapters) {
        const s = bySubject.get(chapter.subject_id);
        if (!s) continue;
        s.chapters++;
        if (chapter.status === 'completed') s.completed++;
        if (chapter.status === 'in_progress') s.started++;
    }
    for (const t of tasks) {
        const s = bySubject.get(t.subject_id);
        if (s) s.total++;
        const w = t.date < nextMonday && weeks.findLast(item => item.date <= t.date);
        if (w) w.total++;
        if (t.status !== 'done') {
            if (t.date >= today && t.status === 'pending' && !t.is_backlog) upcoming.push(t);
            continue;
        }
        done++;
        const time = duration(t);
        const day = byDate.get(t.date);
        if (day) day.time += time;
        if (w) { w.time += time; w.done++; }
        if (s) { s.done++; if (w === week) s.time += time; }
        const category = (t.category || 'other').replaceAll('_', ' ');
        categories.set(category, (categories.get(category) || 0) + 1);
    }
    upcoming.sort((a, b) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time));
    return { days, weeks, week, breakdown, done, categories: [...categories].sort((a, b) => b[1] - a[1]), upcoming: upcoming.slice(0, 8) };
}

function Activity({ days, weeks }) {
    const [weekly, setWeekly] = useState(false);
    const [selected, setSelected] = useState('');
    const series = weekly ? weeks : days;
    const active = series.find(d => d.date === selected) || series.at(-1);
    const ceiling = Math.max(60, ...series.map(d => d.time));
    return <section className="panel activity">
        <header className="section-head">
            <h2>Study time</h2>
            <div className="pills">
                <button aria-pressed={!weekly} onClick={() => { setWeekly(false); setSelected(''); }}>14 days</button>
                <button aria-pressed={weekly} onClick={() => { setWeekly(true); setSelected(''); }}>4 weeks</button>
            </div>
        </header>
        <div className="readout"><strong>{spanLabel(active.time)}</strong> {weekly && 'Week of '}{dayjs(active.date).format('MMM D')}{weekly && ' · ' + active.done + ' done'}</div>
        <div className="bars">
            {series.map(d => <button key={d.date} aria-pressed={active === d}
                aria-label={dayjs(d.date).format('MMM D') + ', ' + spanLabel(d.time)}
                onClick={() => setSelected(d.date)} onFocus={() => setSelected(d.date)} onPointerEnter={() => setSelected(d.date)}>
                <i style={{ height: (d.time * 100 / ceiling) + '%' }}/><span>{d.label}</span>
            </button>)}
        </div>
    </section>;
}

export default function DashboardPage() {
    const { all, byId } = useSubjects();
    const tasks = useAtomValue(tasksAtom);
    const chapters = useAtomValue(chaptersAtom);
    const today = useAtomValue(todayAtom);
    const daily = useAtomValue(dailyAtom);
    const late = useAtomValue(backlogAtom);
    const edit = useSetAtom(editorAtom);
    const { done, days, weeks, week, categories, breakdown, upcoming } =
        useMemo(() => summarize(tasks, chapters, today, all), [tasks, chapters, today, all]);
    const score = percent(week.done, week.total);
    return <div className="dashboard">
        <div className="metrics">
            <section className="panel"><p><CheckCheck/>Today</p><strong>{daily.done} / {daily.total}</strong><p>{spanLabel(daily.time)} studied</p></section>
            <section className="panel"><p><Clock/>This week</p><strong>{spanLabel(week.time)}</strong><p>{daily.streak} day streak <Flame size={15}/></p></section>
            <section className="panel"><p><ListTodo/>All tasks</p><strong>{percent(done, tasks.length)}%</strong><p>{done} of {tasks.length} done</p></section>
            <Link href="/backlogs" className="panel"><p><ArrowUpRight/>Backlogs</p><strong>{late.length}</strong><p>Review tasks</p></Link>
        </div>
        <Activity days={days} weeks={weeks}/>
        <section className="panel">
            <h2>This week</h2>
            <div className="line weekly"><div className="weekly-ring" style={{ '--score': score + '%' }}><strong>{score}%</strong></div>
                <p>{week.done} of {week.total} tasks complete</p></div>
            {breakdown.map(s => <div key={s.id} className="distribution" style={{ '--tint': s.tint }}>
                <span><SubjectIcon id={s.id}/>{s.name}</span><Progress value={percent(s.time, week.time)}/>{spanLabel(s.time)}
            </div>)}
        </section>
        <section className="panel">
            <header className="section-head"><h2>Subject progress</h2><Link href="/subjects">Chapters ↗</Link></header>
            <div className="progress-row"><span>Subject</span><span>Tasks done</span><span>Chapters done</span></div>
            {!all.length && <p><Link href="/subjects">Add your first subject</Link> to track progress.</p>}
            {breakdown.map(s => <div key={s.id} className="progress-row" style={{ '--tint': s.tint }}>
                <span><SubjectIcon id={s.id}/>{s.name}</span>
                <div>{s.done} / {s.total}<Progress value={percent(s.done, s.total)}/></div>
                <div>{s.completed} / {s.chapters}{s.started > 0 && <small> · {s.started} active</small>}<Progress value={percent(s.completed, s.chapters)}/></div>
            </div>)}
        </section>
        <section className="panel">
            <header className="section-head"><h2>Up next</h2><Link href="/planner">Planner ↗</Link></header>
            {!upcoming.length && <p>No upcoming tasks.</p>}
            {upcoming.map(t => <button key={t.id} className="upcoming line" style={{ '--tint': byId[t.subject_id]?.tint }} onClick={() => edit({ task: t })}>
                <i className="subject-icon"><SubjectIcon id={t.subject_id}/></i>
                <span><strong>{t.title}</strong><small>{t.date === today ? 'Today' : dayjs(t.date).format('MMM D')} · {rangeLabel(t)}</small></span>
            </button>)}
        </section>
        <section className="panel categories">
            <h2>Completed tasks by category</h2>
            {!done && <p>Mark tasks complete to see the breakdown.</p>}
            {categories.map(([name, count]) => <div key={name} className="distribution">
                <span>{name}</span><Progress value={percent(count, done)}/>{count}
            </div>)}
        </section>
    </div>;
}
