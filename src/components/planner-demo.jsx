'use client';

import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { Atom, BookOpen, Calculator, Check, ChevronRight, Dna, ListRestart, Plus, RotateCcw } from 'lucide-react';
import { dayjs, getWeekRangeLabel } from '@/lib/dates';
import { Modal } from './shared';
import PlannerDate from './planner-date';

const subjects = [
    { name: 'Maths', color: '#ffad82', Icon: Calculator },
    { name: 'Biology', color: '#67e2c8', Icon: Dna },
    { name: 'Literature', color: '#efd194', Icon: BookOpen },
    { name: 'Physics', color: '#82c7ff', Icon: Atom },
];
const slots = ['9 AM','11 AM','2 PM','4 PM'];
const samples = [
    [0,0,0,'Algebra drills',true], [0,2,2,'Essay outline',true],
    [1,1,1,'Plant cells',true], [1,3,3,'Wave motion',true],
    [2,0,3,'Force diagrams',true], [2,1,0,'Practice set'], [2,3,2,'Read act two'],
    [3,0,1,'Cell division'], [3,2,0,'Graph sketching'],
    [4,1,2,'First draft'], [4,2,3,'Lab notes'],
    [5,0,0,'Mock exam'], [5,3,1,'Flashcards'], [6,1,3,'Weekly review'],
].map(([day, slot, subject, title, done = false], id) => ({ day, slot, subject, title, done, id }));

const missed = { id: 'missed', subject: 1, title: 'Review genetics', done: false };
const subscribe = () => () => {};
const subscribeWidth = notify => {
    const query = window.matchMedia('(max-width: 880px)');
    query.addEventListener('change', notify);
    return () => query.removeEventListener('change', notify);
};
const today = () => dayjs().format('YYYY-MM-DD');
const serverDate = () => null;
const phone = () => window.matchMedia('(max-width: 880px)').matches;
const freeSlot = (rows, day, slot, id) =>
    !rows.some(t => t.day === day && t.slot === slot && t.id !== id);

function SessionForm({ rows, dates, draft, save, close }) {
    const [day, setDay] = useState(draft.day);
    const [slot, setSlot] = useState(draft.slot);
    const [title, setTitle] = useState(draft.title);
    const available = freeSlot(rows, day, slot, draft.id);
    return <Modal title={draft.id == null ? 'Add a sample session' : 'Edit sample session'} onClose={close}>
        <form autoComplete="off" onSubmit={event => {
            event.preventDefault();
            if (available && title.trim()) save({ ...draft, title: title.trim(), day, slot,
                subject: Number(new FormData(event.currentTarget).get('subject')) });
        }}>
            <fieldset className="fields">
                <p>Temporary demo. Use sample details only. Changes disappear when you leave or reload.</p>
                <label>Task<input data-focus value={title} maxLength={48} required placeholder="e.g. Review chapter 3"
                    onChange={event => setTitle(event.target.value)}/></label>
                <label>Subject<select name="subject" defaultValue={draft.subject}>
                    {subjects.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
                </select></label>
                <div className="form-row">
                    <label>Day<select value={day} onChange={e => setDay(Number(e.target.value))}>
                        {dates.map((date, i) => <option key={i} value={i}>{date.format('ddd, MMM D')}</option>)}
                    </select></label>
                    <label>Start time<select value={slot} onChange={e => setSlot(Number(e.target.value))}>
                        {slots.map((time, i) => <option key={time} value={i}>{time}
                            {!freeSlot(rows, day, i, draft.id) && ' · taken'}</option>)}
                    </select></label>
                </div>
                {!available && <p role="alert">There’s already a task here. Pick a free slot.</p>}
            </fieldset>
            <footer><button className="btn" type="button" onClick={close}>Cancel</button>
                <button className="btn primary" disabled={!available || !title.trim()}>Save session</button></footer>
        </form>
    </Modal>;
}

function Block({ item, edit, toggle }) {
    const { color, name, Icon } = subjects[item.subject];
    return <div className="dp-block" data-done={item.done} style={{ '--ink': color }}>
        <button className="dp-edit" aria-label={'Edit ' + item.title} onClick={() => edit(item)}>
            <span><Icon size={14}/>{name}</span><b>{item.title}</b>
        </button>
        <button className="dp-tick" aria-pressed={item.done} aria-label={(item.done ? 'Reopen ' : 'Complete ') + item.title}
            onClick={() => toggle(item)}><i>{item.done && <Check size={13}/>}</i></button>
    </div>;
}

function SampleWeek({ reset }) {
    const localDate = useSyncExternalStore(subscribe, today, serverDate);
    const [rows, setRows] = useState(samples);
    const [selected, select] = useState(2);
    const mobile = useSyncExternalStore(subscribeWidth, phone, serverDate);
    const [choice, setView] = useState(null);
    const view = choice ?? (mobile ? 'Day' : 'Week');
    const [draft, edit] = useState(null);
    const [notice, announce] = useState('');
    const dates = Array.from({ length: 7 }, (_, i) => dayjs(localDate ?? '2026-01-07').add(i - 2, 'day'));
    const done = rows.filter(t => t.done).length;
    const complete = Math.round(100 * done / rows.length);
    const backlog = !rows.some(t => t.id === missed.id);
    const toggle = item => setRows(list => list.map(t => t.id === item.id ? { ...t, done: !t.done } : t));
    const open = (day, slot) => edit({ day, slot, subject: 0, title: '', done: false });
    const save = item => {
        if (item.id == null) setRows([...rows, { ...item, id: rows.length }]);
        else setRows(rows.map(t => t.id === item.id ? item : t));
        select(item.day);
        edit(null);
        announce('Session saved for ' + dates[item.day].format('dddd') + ' at ' + slots[item.slot] + '.');
    };
    const available = day => slots.findIndex((_, slot) => freeSlot(rows, day, slot));
    const addDay = available(selected) >= 0 ? selected : dates.findIndex((_, day) => available(day) >= 0);
    const reschedule = () => {
        const slot = available(3);
        if (slot < 0) return announce('Tomorrow is full. Move a session to make room first.');
        setRows([...rows, { ...missed, day: 3, slot }]);
        select(3);
        announce('Review genetics moved to tomorrow at ' + slots[slot] + '.');
    };
    const cell = (day, slot) => {
        const item = rows.find(t => t.day === day && t.slot === slot);
        return item ? <Block item={item} toggle={toggle} edit={edit}/> :
            <button className="dp-free" aria-label={'Add session on ' + dates[day].format('dddd') + ' at ' + slots[slot]}
                onClick={() => open(day, slot)}><Plus size={17}/></button>;
    };

    return <div className="dp-board">
        <div className="dp-controls">
            <div className="dp-period">
                <h2 id="demo-title">Study planner</h2>
                <span>{localDate && getWeekRangeLabel(dates[0])}</span>
            </div>
            <div className="dp-switch" role="group" aria-label="Planner view">
                {['Week','Day','Agenda'].map(mode => <button key={mode} aria-pressed={mode === view}
                    onClick={() => setView(mode)}>{mode}</button>)}
            </div>
            <button className="dp-add" disabled={addDay < 0} onClick={() => open(addDay, available(addDay))}>
                <Plus size={16}/>Add task</button>
        </div>
        <div className="dp-meter">
            <span role="status">{done} of {rows.length} complete</span>
            <div><i style={{ width: complete + '%' }}/></div><b>{complete}%</b>
            <button onClick={reset}><RotateCcw size={14}/>Reset demo</button>
        </div>
        {view === 'Agenda' ? <div className="dp-agenda">
            {[...rows].sort((a, b) => a.day - b.day || a.slot - b.slot).map(item =>
                <div key={item.id}><span>{dates[item.day].format('ddd D')} · {slots[item.slot]}</span>
                    <Block item={item} toggle={toggle} edit={edit}/></div>)}
        </div> : <div className="dp-scroll" data-view={view} tabIndex={0} role="region" aria-label="Sample schedule">
            <div className="dp-dates">
                {dates.map((date, i) => <PlannerDate key={i} date={localDate && date} today={i === 2}
                    selected={view === 'Day' ? i === selected : undefined} onClick={() => { select(i); setView('Day'); }}/>)}
            </div>
                <div className="dp-calendar" data-view={view}>
                    {slots.map((time, slot) => <div key={time} className="dp-row">
                        <span>{time}</span>
                        {dates.map((_, day) => (view === 'Week' || day === selected) &&
                            <div key={day} data-today={day === 2}>{cell(day, slot)}</div>)}
                    </div>)}
                </div>
        </div>}
        <div className="dp-missed">
            <ListRestart size={18}/><span>{backlog ? '1 missed task · Review genetics' : 'All caught up'}</span>
            {backlog && <button onClick={reschedule}>Move to tomorrow <ChevronRight size={16}/></button>}
        </div>
        <p role="status" className="dp-hint">{notice || 'Check off a task, select a day or tap a free slot to try it.'}</p>
        {draft && <SessionForm draft={draft} rows={rows} dates={dates} save={save} close={() => edit(null)}/>}
    </div>;
}

export default function PlannerDemo() {
    const [generation, setGeneration] = useState(0);
    // Also discard the demo if the router parks the page in a hidden Activity.
    useLayoutEffect(() => {
        const clear = () => setGeneration(n => n + 1);
        window.addEventListener('pagehide', clear);
        return () => { window.removeEventListener('pagehide', clear); clear(); };
    }, []);
    return <section id="demo" className="dp-demo" aria-labelledby="demo-title" tabIndex={-1}>
        <h2>Try a week in Study Planner.</h2>
        <p className="dp-demo-label">Edit this sample week without an account. Changes clear when you leave or refresh.</p>
        <SampleWeek key={generation} reset={() => setGeneration(n => n + 1)}/>
    </section>;
}
