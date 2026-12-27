'use client';

import { createPortal } from 'react-dom';
import { useMemo, useState } from 'react';
import { useAtomValue } from 'jotai';
import {
    BookOpen, CalendarDays, CalendarRange, Check, CheckCircle2, Clock3,
    Flag, ListChecks, NotebookPen, Printer,
} from 'lucide-react';
import { booksAtom, chaptersAtom, tasksAtom, currentWeekStartAtom } from '@/lib/atoms';
import { plannerDayAtom, todayAtom } from '@/lib/view';
import { dayjs, getWeekRangeLabel, inWeek } from '@/lib/dates';
import { clockLabel, duration, minutes, rangeLabel, spanLabel } from '@/lib/schedule.mjs';
import { printPlan } from '@/lib/print-plan.mjs';
import { Modal, subjects, SubjectIcon } from './shared';
import PrintLandscape from './print-landscape';

const labels = { pending: 'Pending', in_progress: 'In progress', done: 'Completed', skipped: 'Skipped', missed: 'Missed' };
const themes = ['Sunrise', 'Lagoon', 'Lavender'];
const includeOptions = { notes: 'Task notes', materials: 'Chapters and books', lines: 'Writing space' };

function PlanHeading({ plan, weekly }) {
    const date = dayjs(plan.days[0].date);
    return <>
        <header className="plan-banner">
            <PrintLandscape/>
            <div className="plan-brand"><BookOpen size={17}/>Day Planner<span/> {weekly ? 'Weekly' : 'Daily'} plan</div>
            <h2>{weekly ? 'Week at a glance' : date.format('dddd')}</h2>
            <div className="plan-date">{weekly ? getWeekRangeLabel(date) : date.format('MMMM D, YYYY')}</div>
        </header>
        <div className="plan-stats">
            <div><ListChecks/><strong>{plan.total}</strong> {plan.total === 1 ? 'task' : 'tasks'}</div>
            <div><Clock3/><strong>{spanLabel(plan.minutes)}</strong> planned</div>
            <div><Flag/><strong>{plan.high}</strong> high priority</div>
            <div><CheckCircle2/><strong>{plan.done}/{plan.total}</strong> completed</div>
        </div>
    </>;
}

function Session({ task, weekly, details }) {
    const subject = subjects[task.subject_id];
    const chapter = details.chapters?.get(task.chapter_id);
    const book = details.books?.get(task.book_id);
    const overnight = task.end_time < task.start_time;
    const start = minutes(task.start_time);
    const end = minutes(task.end_time);
    return <section className="plan-session" style={{ '--subject': subject?.color || '#ad9aff' }}>
        <div className="session-time">
            {weekly || start == null || end == null ? <time>{rangeLabel(task)}</time> : <>
                <time>{clockLabel(start)}</time><time>to {clockLabel(end)}</time>
                <span>{spanLabel(duration(task))}</span>
            </>}
            {overnight && <b>+1 day</b>}
        </div>
        <div className="session-detail">
            <div className="session-meta">
                <b><SubjectIcon id={task.subject_id} size={14}/>{subject?.name || task.subject_name || 'Other'}</b>
                {!weekly && task.category !== 'others' && <span>{task.category === 'test' ? 'Test / assignment' : task.category}</span>}
            </div>
            <h3>{task.title}</h3>
            {(book || chapter) && <p className="session-links">{[chapter, book].filter(Boolean).join(' · ')}</p>}
        </div>
        <div className="session-state">
            <span className={'state-' + task.status}><i>{task.status === 'done' && <Check size={11}/>}</i>{labels[task.status]}</span>
            <span className={'level-' + task.priority}><Flag size={12}/>{task.priority[0].toUpperCase() + task.priority.slice(1)}{!weekly && ' priority'}</span>
        </div>
        {details.notes && task.notes?.trim() && <p className="session-note">{task.notes}</p>}
    </section>;
}

function WeekTable({ days, details }) {
    const rows = Math.max(...days.map(day => day.tasks.length));
    return <table className="plan-week" aria-label="Weekly schedule">
        <thead><tr>{days.map(day => <th scope="col" key={day.date}>
            {dayjs(day.date).format('ddd D')}<small>{spanLabel(day.minutes)}</small>
        </th>)}</tr></thead>
        <tbody>{Array.from({ length: rows }, (_, i) => <tr key={i}>
            {days.map(day => <td key={day.date}>
                {day.tasks[i] && <Session task={day.tasks[i]} weekly details={details}/>}
            </td>)}
        </tr>)}</tbody>
    </table>;
}

function PlanSheet({ plan, weekly, theme, details, lines }) {
    return <article className={'plan-sheet ' + (weekly ? 'weekly-sheet' : 'daily-sheet')} data-theme={theme}>
        <PlanHeading plan={plan} weekly={weekly}/>
        {weekly ? <WeekTable days={plan.days} details={details}/> :
            plan.days[0].tasks.map(task => <Session key={task.id} task={task} details={details}/>)}
        {lines && <section className="plan-lines">
            <h3><NotebookPen size={16}/>Notes &amp; reminders</h3>
            <div/><div/><div/>
        </section>}
    </article>;
}

export default function PrintModal({ onClose }) {
    const start = useAtomValue(currentWeekStartAtom);
    const today = useAtomValue(todayAtom);
    const selected = useAtomValue(plannerDayAtom);
    const [date, setDate] = useState(selected && inWeek(selected, start) ? selected : inWeek(today, start) ? today : start);
    const [weekly, setWeekly] = useState(false);
    const [theme, setTheme] = useState(themes[0]);
    const [options, setOptions] = useState({
        day: { notes: true, materials: true, lines: true },
        week: { notes: false, materials: false, lines: false },
    });
    const layout = weekly ? 'week' : 'day';
    const { notes, materials, lines } = options[layout];
    const tasks = useAtomValue(tasksAtom);
    const chapters = useAtomValue(chaptersAtom);
    const books = useAtomValue(booksAtom);
    const plan = useMemo(() => printPlan(tasks, date, weekly), [tasks, date, weekly]);
    const details = {
        notes,
        chapters: materials ? new Map(chapters.map(c => [c.id, c.name])) : null,
        books: materials ? new Map(books.map(b => [b.id, b.title])) : null,
    };
    const sheet = plan?.total ? <PlanSheet plan={plan} weekly={weekly} theme={theme} details={details} lines={lines}/> : null;

    return <Modal title="Print schedule" icon={<Printer/>} onClose={onClose} className="print-modal">
        <div className="print-body">
            <div className="print-options">
                <fieldset>
                    <legend>Layout</legend>
                    <div className="layout-options">
                        <button aria-pressed={!weekly} onClick={() => setWeekly(false)}><CalendarDays/>Day</button>
                        <button aria-pressed={weekly} onClick={() => setWeekly(true)}><CalendarRange/>Week</button>
                    </div>
                </fieldset>
                <label>{weekly ? 'Week containing' : 'Date'}
                    <input type="date" className="selector" value={date} onChange={e => setDate(e.target.value)}/>
                </label>
                <fieldset>
                    <legend>Color theme</legend>
                    <div className="theme-options">{themes.map(name =>
                        <button key={name} data-theme={name} aria-pressed={theme === name} onClick={() => setTheme(name)}>
                            <i/>{name}
                        </button>)}</div>
                </fieldset>
                <fieldset className="print-includes">
                    <legend>Include</legend>
                    {Object.entries(includeOptions).map(([key, label]) => <label key={key}>
                        <input type="checkbox" checked={options[layout][key]} onChange={e => setOptions({
                            ...options, [layout]: { ...options[layout], [key]: e.target.checked },
                        })}/>{label}
                    </label>)}
                </fieldset>
            </div>
            <div className="print-preview" role="region" aria-label="Print preview" tabIndex={0} key={layout + date}>
                {weekly && sheet && <p className="week-hint">Scroll across to preview all seven days.</p>}
                {sheet || <div className="print-empty" role="status">
                    <CalendarDays/>{plan ? 'No tasks scheduled this ' + (weekly ? 'week.' : 'day.') : 'Choose a date to preview your plan.'}
                </div>}
            </div>
        </div>
        <footer>
            <p>Choose Save as PDF in the print dialog to keep a copy.</p>
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn primary" disabled={!sheet} onClick={() => window.print()}><Printer/>Print / Save PDF</button>
        </footer>
        {sheet && createPortal(<div className="print-output">{sheet}</div>, document.body)}
    </Modal>;
}
