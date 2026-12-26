'use client';

import { createPortal } from 'react-dom';
import { useState } from 'react';
import { useAtomValue } from 'jotai';
import { Printer } from 'lucide-react';
import { chaptersAtom, tasksAtom, currentWeekStartAtom } from '@/lib/atoms';
import { todayAtom } from '@/lib/view';
import { dayjs, inWeek } from '@/lib/dates';
import { rangeLabel, spanLabel, duration } from '@/lib/schedule.mjs';
import { Modal, subjects } from './shared';

export default function PrintModal({ onClose }) {
    const start = useAtomValue(currentWeekStartAtom);
    const today = useAtomValue(todayAtom);
    const [date, setDate] = useState(inWeek(today, start) ? today : start);
    const chapters = new Map(useAtomValue(chaptersAtom).map(c => [c.id, c.name]));
    const tasks = useAtomValue(tasksAtom).filter(t => t.date === date)
        .sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));
    const sheet = (
        <article>
            <h2>{date && dayjs(date).format('dddd, MMMM D, YYYY')}</h2>
            <p>{tasks.length} tasks · {spanLabel(tasks.reduce((sum, task) => sum + duration(task), 0))} planned</p>
            {tasks.map(task => <section className="print-task" key={task.id} style={{ '--tint': subjects[task.subject_id]?.color }}>
                <time>{rangeLabel(task)}</time><strong>{task.title}</strong>
                <p>{[task.subject_name, chapters.get(task.chapter_id), task.category, task.priority + ' priority', task.status.replace('_',' ')].filter(Boolean).join(' · ')}</p>
                {task.notes && <p>{task.notes}</p>}
            </section>)}
        </article>
    );
    return <Modal title="Print schedule" icon={<Printer/>} onClose={onClose} className="print-modal">
        <div className="fields">
            <label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)}/></label>
            {sheet}
            {createPortal(<div className="print-sheet">{sheet}</div>, document.body)}
        </div>
        <footer><button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn primary" disabled={!tasks.length} onClick={() => window.print()}><Printer/>Print</button>
        </footer>
    </Modal>;
}
