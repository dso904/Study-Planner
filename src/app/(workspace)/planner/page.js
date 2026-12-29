'use client';

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import {
    CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Ellipsis, Flag,
    List, Columns3, Plus, SkipForward, PencilLine, RotateCcw,
} from 'lucide-react';
import { chaptersAtom, booksAtom, tasksAtom, useWeekNavigation, useTaskActions, useSubjects } from '@/lib/atoms';
import { todayAtom, editorAtom, plannerDayAtom } from '@/lib/view';
import { dayjs, getWeekDays, getWeekRangeLabel, getTimeSlots } from '@/lib/dates';
import { rangeLabel, daySegments, duration, spanLabel } from '@/lib/schedule.mjs';
import { SubjectIcon } from '@/components/shared';
import { useIsMobile } from '@/hooks/use-mobile';
import '../../calendar.css';

const hours = getTimeSlots();

function TaskMenu({ task, update, edit }) {
    const ref = useRef(null);
    const [position, setPosition] = useState(null);
    useLayoutEffect(() => {
        if (position) ref.current.showPopover();
    }, [position]);
    const toggle = e => {
        if (position) return setPosition(null);
        if (!('showPopover' in HTMLElement.prototype)) return edit({ task });
        const rect = e.currentTarget.getBoundingClientRect();
        setPosition({
            left: Math.max(8, Math.min(rect.right - 178, window.innerWidth - 190)),
            top: rect.bottom + 220 < window.innerHeight ? rect.bottom + 4 : Math.max(8, rect.top - 205),
        });
    };
    const change = patch => {
        setPosition(null);
        update(task.id, patch);
    };
    return <>
        <button className="event-more" aria-expanded={!!position} aria-label={'Options for ' + task.title} onClick={toggle}><Ellipsis size={16}/></button>
        {position && <div className="task-menu" ref={ref} popover="auto" style={position}
            onToggle={e => { if (e.newState === 'closed') setPosition(null); }}>
            <button onClick={() => { setPosition(null); edit({ task }); }}><PencilLine/>Edit task</button>
            <button onClick={() => change({ status: task.status === 'skipped' ? 'pending' : 'skipped' })}>
                {task.status === 'skipped' ? <><RotateCcw/>Restore</> : <><SkipForward/>Skip task</>}
            </button>
            <span>Priority</span>
            {['high', 'medium', 'low'].map(priority => <button key={priority} onClick={() => change({ priority })}>
                <Flag className={priority}/>{priority}{task.priority === priority && <Check/>}
            </button>)}
        </div>}
    </>;
}

function TaskBlock({ entry, chapter, book, update, edit, dragRef, agenda = false }) {
    const { task, start, end, lane, count } = entry;
    const completed = task.status === 'done';
    const subject = useSubjects().byId[task.subject_id];
    const label = rangeLabel(task);
    const detail = [chapter, book].filter(Boolean).join(' · ');
    const style = { '--tint': subject?.tint || '#ad9aff' };
    if (!agenda) Object.assign(style, {
        '--start': start, '--duration': end - start, '--lane': lane, '--lanes': count,
    });
    return <article style={style} className={'event ' + task.status + (agenda ? ' agenda-event' : '')}>
        <button type="button" className="event-body" title={[task.title, label, detail, task.category, task.priority + ' priority'].filter(Boolean).join(' · ')}
            draggable={!!dragRef}
            onDragStart={e => {
                if (!dragRef || !window.matchMedia('(pointer: fine)').matches) return e.preventDefault();
                dragRef.current = task;
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('application/x-planner-task', task.id);
            }}
            onDragEnd={() => { if (dragRef) dragRef.current = null; }}
            onClick={() => edit({ task })}>
            <span className="event-subject"><SubjectIcon id={task.subject_id} size={13}/>{subject?.name || 'Other'}</span>
            <strong>{task.title}</strong>
            <time>{label}</time>
            {detail && <span className="event-detail">{detail}</span>}
            <span className="event-type">{task.category}</span>
        </button>
        <button className="event-check" aria-label={(completed ? 'Reopen ' : 'Complete ') + task.title}
            aria-pressed={completed} onClick={() => update(task.id, { status: completed ? 'pending' : 'done' })}>
            <i>{completed && <Check size={12} strokeWidth={3}/>}</i>
        </button>
        {task.priority === 'high' && !completed && <Flag className="event-flag" size={12} fill="currentColor" aria-label="High priority"/>}
        <TaskMenu task={task} update={update} edit={edit}/>
    </article>;
}

function NowLine() {
    const [now, setNow] = useState(() => dayjs());
    useEffect(() => {
        const tick = () => setNow(dayjs());
        const timer = setInterval(tick, 30000);
        document.addEventListener('visibilitychange', tick);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', tick);
        };
    }, []);
    return <div className="now-line" style={{ '--start': now.hour() * 60 + now.minute() }}><span>{now.format('h:mm')}</span></div>;
}

function CalendarGrid({ days, blocks, links, update, edit, focusDay }) {
    const scroll = useRef(null);
    const dragRef = useRef(null);
    const previous = useRef(null);
    useLayoutEffect(() => {
        // Keep the user's scroll position when tasks change.
        if (previous.current === days) return;
        previous.current = days;
        const el = scroll.current;
        // The full 24h is scrollable. Begin at 6am or the first earlier session.
        const first = Math.min(360, ...blocks.map(col => col[0]?.start ?? 360));
        el.scrollTop = first / 60 * el.querySelector('.slot').offsetHeight;
    }, [days, blocks]);

    // Native drag feedback stays local to one cell. A drop opens a draft
    // so a mistaken move can be cancelled before anything is written.
    const over = e => {
        if (!dragRef.current) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        e.currentTarget.classList.add('drop-target');
    };
    const leave = e => e.currentTarget.classList.remove('drop-target');
    const drop = (event, date, time) => {
        leave(event);
        const task = dragRef.current;
        if (!task) return;
        event.preventDefault();
        dragRef.current = null;
        if (task.start_time !== time || task.date !== date) edit({ task, date, time, moving: true });
    };

    const move = event => {
        const button = event.target;
        if (!button.classList.contains('slot')) return;
        const steps = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: -24, ArrowRight: 24 };
        const step = steps[event.key];
        if (!step) return;
        event.preventDefault();
        const index = Number(button.dataset.index);
        if ((step === -1 && index % 24 === 0) || (step === 1 && index % 24 === 23)) return;
        const next = scroll.current.querySelector('[data-index="' + (index + step) + '"]');
        if (next) {
            button.tabIndex = -1;
            next.tabIndex = 0;
            next.focus();
        }
    };
    return <div className="calendar" ref={scroll} style={{ '--days': days.length }} onKeyDown={move}>
        <div className="cal-head">
            <div className="time-head"><Clock3 size={17}/></div>
            {days.map(day => <button key={day.date} className={day.isToday ? 'today' : ''} onClick={() => focusDay(day.date)}
                title={days.length === 1 ? 'Back to week' : 'View day'}>
                <span>{day.dayName}</span><strong>{day.dayNumber}</strong>
            </button>)}
        </div>
        <div className="cal-body">
            <div className="time-axis">{hours.map(hour => <span key={hour.time}>{hour.label}</span>)}</div>
            {days.map((day, i) => <div key={day.date} className={'column' + (day.isToday ? ' today' : '')}>
                {hours.map((hour, j) => <button key={hour.time} data-index={i * 24 + j} tabIndex={!i && j === 6 ? 0 : -1}
                    className="slot" aria-label={'Add task ' + day.date + ' at ' + hour.label}
                    data-time={hour.label} onDragOver={over} onDragLeave={leave} onDrop={e => drop(e, day.date, hour.time)}
                    onClick={() => edit({ date: day.date, time: hour.time })}/>)}
                {blocks[i].map(entry => <TaskBlock key={entry.task.id} entry={entry} edit={edit} update={update} dragRef={dragRef}
                    chapter={links.chapters.get(entry.task.chapter_id)} book={links.books.get(entry.task.book_id)}/>)}
                {day.isToday && <NowLine/>}
            </div>)}
        </div>
    </div>;
}

function Agenda({ days, tasks, links, edit, update }) {
    return <div className="agenda">
        {days.map(day => {
            const items = tasks.filter(t => t.date === day.date).sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));
            return <section key={day.date}>
                <header><h3>{dayjs(day.date).format('dddd, MMM D')}</h3>
                    <span>{spanLabel(items.reduce((sum, t) => sum + duration(t), 0))}</span>
                    <button className="icon-btn" title="Add task" onClick={() => edit({ date: day.date })}><Plus/></button>
                </header>
                {items.length === 0 && <button className="agenda-empty" onClick={() => edit({ date: day.date })}>+ Plan a session</button>}
                {items.map(task => <TaskBlock agenda key={task.id} entry={{ task }} edit={edit} update={update}
                    chapter={links.chapters.get(task.chapter_id)} book={links.books.get(task.book_id)}/>)}
            </section>;
        })}
    </div>;
}

const Schedule = memo(function Schedule({ days, agenda, focusDay }) {
    const { tasks, updateTask } = useTaskActions();
    const chapters = useAtomValue(chaptersAtom);
    const books = useAtomValue(booksAtom);
    const edit = useSetAtom(editorAtom);
    const links = useMemo(() => ({
        chapters: new Map(chapters.map(c => [c.id, c.name])),
        books: new Map(books.map(b => [b.id, b.title])),
    }), [chapters, books]);
    const blocks = useMemo(() => daySegments(tasks, days, dayjs(days[0].date).subtract(1, 'day').format('YYYY-MM-DD')), [days, tasks]);
    const props = { days, edit, links, update: updateTask };
    return agenda ? <Agenda {...props} tasks={tasks}/> : <CalendarGrid {...props} blocks={blocks} focusDay={focusDay}/>;
});

export default function WeeklyPlannerPage() {
    const { currentWeekStart: start, setCurrentWeekStart: setStart, goToNextWeek, goToPreviousWeek } = useWeekNavigation();
    const today = useAtomValue(todayAtom);
    const [agenda, setAgenda] = useState(false);
    const [date, setDate] = useAtom(plannerDayAtom);
    const { all, active } = useSubjects();
    const tasks = useAtomValue(tasksAtom);
    const [dismissed, setDismissed] = useState(false);
    const edit = useSetAtom(editorAtom);
    const mobile = useIsMobile();
    const calendar = useRef(null);
    const dateInput = useRef(null);
    const week = useMemo(() => getWeekDays(start, today), [start, today]);
    const defaultDate = week.find(d => d.isToday)?.date || start;
    const selected = week.find(d => d.date === date)?.date || defaultDate;
    const single = !agenda && (mobile || !!date);
    const days = useMemo(() => single ? week.filter(d => d.date === selected) : week, [week, selected, single]);
    const jump = target => {
        if (!target) return;
        setStart(dayjs(target).startOf('isoWeek').format('YYYY-MM-DD'));
        setDate(single ? target : null);
    };
    const navigate = direction => {
        if (!single || mobile) {
            setDate(null);
            if (direction < 0) goToPreviousWeek();
            else goToNextWeek();
        } else jump(dayjs(selected).add(direction, 'day').format('YYYY-MM-DD'));
    };
    const goToday = () => {
        jump(today);
        const grid = calendar.current.querySelector('.calendar');
        if (grid && selected === today) grid.scrollTop = Math.max(0, dayjs().hour() - 2) * grid.querySelector('.slot').offsetHeight;
    };
    useEffect(() => {
        const shortcut = e => {
            if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]') || e.target.matches('input, textarea, select')) return;
            if (e.key.toLowerCase() === 'n') edit({ date: selected });
        };
        document.addEventListener('keydown', shortcut);
        return () => document.removeEventListener('keydown', shortcut);
    }, [selected, edit]);

    return <div className="schedule" ref={calendar}>
        {!dismissed && !tasks.length && (!all.length || !!active.length) &&
            <div className="subject-prompt">
                {!all.length ? <>
                    <Link href="/subjects">Create your first subject →</Link>
                    <button onClick={() => { setDismissed(true); edit({ date: selected }); }}>Plan without a subject</button>
                </> : <>
                    <button className="first-session" onClick={() => edit({ date: selected, initialSubject: active[0].id })}>
                        Schedule your first study session →
                    </button>
                    <button onClick={() => setDismissed(true)}>Dismiss</button>
                </>}
            </div>}
        <div className="toolbar">
            <div className="date-nav">
                <button className="icon-btn" aria-label="Previous" onClick={() => navigate(-1)}><ChevronLeft/></button>
                <button className="icon-btn" aria-label="Next" onClick={() => navigate(1)}><ChevronRight/></button>
            </div>
            <button className="date-jump" title="Jump to date" onClick={() => {
                const input = dateInput.current;
                if (input.showPicker) input.showPicker();
                else input.focus();
            }}>
                {mobile ? dayjs(selected).format('MMM YYYY') : single ? dayjs(selected).format('ddd, MMM D, YYYY') : getWeekRangeLabel(start)}
                <CalendarDays size={16}/>
            </button>
            <input className="date-input" aria-label="Jump to date" type="date" ref={dateInput} value={selected} onChange={e => jump(e.target.value)}/>
            <button className="btn today-btn" onClick={goToday}>Today</button>
            <div className="view-switch">
                <button aria-label={mobile ? 'Day view' : 'Week view'} aria-pressed={!agenda && (mobile || !single)} onClick={() => { setAgenda(false); if (!mobile) setDate(null); }}>
                    <Columns3/><span>Week</span>
                </button>
                {!mobile && <button aria-label="Day view" aria-pressed={single} onClick={() => { setAgenda(false); setDate(selected); }}><CalendarDays/><span>Day</span></button>}
                <button aria-label="Agenda view" aria-pressed={agenda} onClick={() => setAgenda(true)}><List/><span>Agenda</span></button>
            </div>
            <button className="btn primary new-task" title="New task (N)" onClick={() => edit({ date: selected })}><Plus/>New task</button>
        </div>
        {mobile && !agenda && <div className="mobile-dates">{week.map(d => <button key={d.date} aria-pressed={d.date === selected}
            className={d.isToday ? 'today' : ''} onClick={() => setDate(d.date)}>
            {d.dayName}<strong>{d.dayNumber}</strong>
        </button>)}</div>}
        <Schedule days={days} agenda={agenda} focusDay={d => setDate(single ? null : d)}/>
    </div>;
}
