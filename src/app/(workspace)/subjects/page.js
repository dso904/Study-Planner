'use client';

import { useMemo, useRef, useState } from 'react';
import { useAtomValue } from 'jotai';
import Link from 'next/link';
import { Plus, Pencil, BookOpen, ArrowUp, ArrowDown, Settings2 } from 'lucide-react';
import { tasksAtom, useChapterActions, useSubjectActions, useSubjects } from '@/lib/atoms';
import SubjectEditor from '@/components/subject-editor';
import { hasChanged } from '@/lib/planner.mjs';
import { DeleteButton, Modal, Progress, SubjectIcon } from '@/components/shared';

const statuses = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' };

function ChapterForm({ subject, chapter, close, onAdded }) {
    const [name, setName] = useState(chapter?.name || '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const { chapters, addChapter, updateChapter, deleteChapter } = useChapterActions();
    const save = async (e, remove = false) => {
        e?.preventDefault();
        if (busy) return;
        if (!chapter && subject.archived_at) return setError('Restore this subject before adding chapters.');
        if (hasChanged(chapters, chapter)) {
            return setError('This chapter changed. Close and reopen it to review the latest version.');
        }
        setBusy(true);
        const patch = { name: name.trim() };
        const saved = await (remove ? deleteChapter(chapter.id) : chapter ? updateChapter(chapter.id, patch)
            : addChapter({ ...patch, id: crypto.randomUUID(), subject_id: subject.id, status: 'not_started' }));
        if (!saved) {
            setBusy(false);
            return setError('Unable to save. Please try again.');
        }
        if (!chapter) onAdded();
        close();
    };
    return <Modal title={chapter ? 'Edit chapter' : 'New chapter'} icon={<BookOpen/>} onClose={close}>
        <form onSubmit={save}>
            <fieldset className="fields" disabled={busy}>
                <label>{subject.name} chapter<input data-focus value={name} onChange={e => setName(e.target.value)} required placeholder="Chapter name" maxLength={300}/></label>
                {error && <p role="alert">{error}</p>}
            </fieldset>
            <footer>
                {chapter && <DeleteButton onDelete={() => save(null, true)}/>}
                <button type="button" className="btn" onClick={close}>Cancel</button>
                <button className="btn primary" disabled={busy || !name.trim()}>{chapter ? 'Save changes' : 'Add chapter'}</button>
            </footer>
        </form>
    </Modal>;
}

function ChapterSummary({ chapters, count }) {
    const counts = { completed: 0, in_progress: 0, not_started: 0 };
    for (const chapter of chapters) counts[chapter.status]++;
    const share = count => chapters.length ? count * 100 / chapters.length : 0;
    const completed = share(counts.completed);
    return <section className="panel chapter-summary" aria-labelledby="chapter-heading">
        <header>
            <h2 id="chapter-heading">Chapter tracker</h2>
            <p>{chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'} across {count} {count === 1 ? 'subject' : 'subjects'}</p>
        </header>
        <div className="chapter-breakdown">
            <div className="chapter-ring" style={{
                '--complete': completed + '%',
                '--started': share(counts.completed + counts.in_progress) + '%',
            }}>
                <strong>{Math.round(completed)}%</strong>
                <span>complete</span>
            </div>
            <dl>{Object.entries(counts).map(([status, count]) =>
                <div key={status} className={status}>
                    <dt>{statuses[status]}</dt><dd>{count}</dd>
                </div>)}
            </dl>
        </div>
    </section>;
}

function SubjectCard({ subject, items, updateChapter, manage, index, move, count, moving }) {
    const [editor, setEditor] = useState(null);
    const list = useRef(null);
    const completed = items.filter(c => c.status === 'completed').length;
    const percent = items.length ? Math.round(completed * 100 / items.length) : 0;
    const revealAddedChapter = () => {
        if (list.current) list.current.scrollTop = list.current.scrollHeight;
    };
    return <section className="panel subject-card" aria-labelledby={subject.id} style={{ '--tint': subject.tint }}>
        <header className="line">
            <i className="subject-icon"><SubjectIcon id={subject.id} size={23}/></i>
            <div>
                <h2 id={subject.id}>{subject.name}</h2>
                {subject.archived_at && <small>Archived</small>}
                <p>{items.length ? completed + ' of ' + items.length + ' completed' : 'No chapters yet'}</p>
            </div>
            <strong>{percent}%</strong>
            <button className="icon-btn" title="Manage subject" aria-label={'Manage ' + subject.name}
                disabled={moving || !subject.updated_at} onClick={() => manage({ subject })}><Settings2/></button>
        </header>
        <Progress value={percent}/>
        {items.length > 0 && <ol className="chapter-list" ref={list}>
            {items.map((chapter, index) => <li className="chapter line" key={chapter.id}>
                <small>{String(index + 1).padStart(2, '0')}</small>
                <button onClick={() => setEditor({ chapter })} title={chapter.name}><span>{chapter.name}</span></button>
                <select aria-label={'Status of ' + chapter.name} className={'selector ' + chapter.status} value={chapter.status}
                    onChange={e => updateChapter(chapter.id, { status: e.target.value })}>
                    {Object.entries(statuses).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
                <button className="icon-btn" title={'Edit ' + chapter.name} onClick={() => setEditor({ chapter })}><Pencil/></button>
            </li>)}
        </ol>}
        {!subject.archived_at && <div className="line subject-actions">
            <button className="add-chapter" aria-label={'Add chapter to ' + subject.name}
                disabled={!subject.updated_at} onClick={() => setEditor({})}><Plus size={16}/>Add chapter</button>
            {count > 1 && <>
                <button className="icon-btn" title="Move earlier" aria-label={'Move ' + subject.name + ' earlier'}
                    disabled={moving || !index} onClick={() => move(index, -1)}><ArrowUp/></button>
                <button className="icon-btn" title="Move later" aria-label={'Move ' + subject.name + ' later'}
                    disabled={moving || index === count - 1} onClick={() => move(index, 1)}><ArrowDown/></button>
            </>}
        </div>}
        {editor && <ChapterForm subject={subject} chapter={editor.chapter} onAdded={revealAddedChapter}
            close={() => setEditor(active => active === editor ? null : active)}/>}
    </section>;
}

export default function SubjectsPage() {
    const { chapters, updateChapter } = useChapterActions();
    const { all, active, archived } = useSubjects();
    const tasks = useAtomValue(tasksAtom);
    const { reorder } = useSubjectActions();
    const [editor, setEditor] = useState(null);
    const [moving, setMoving] = useState(false);
    const [message, setMessage] = useState('');
    const grouped = useMemo(() => {
        const groups = new Map();
        for (const chapter of chapters) {
            if (!groups.has(chapter.subject_id)) groups.set(chapter.subject_id, []);
            groups.get(chapter.subject_id).push(chapter);
        }
        return groups;
    }, [chapters]);
    async function move(index, direction) {
        if (moving) return;
        setMoving(true);
        const saved = await reorder(active[index], active[index + direction], direction);
        setMessage(saved ? active[index].name + ' moved to position ' + (index + direction + 1) :
            'Couldn’t move the subject. Check the latest order and try again.');
        setMoving(false);
    }
    function card(subject, index) {
        return <SubjectCard key={subject.id} subject={subject} items={grouped.get(subject.id) ?? []}
            updateChapter={updateChapter} manage={setEditor} index={index} count={active.length} move={move} moving={moving}/>;
    }
    return <div className="chapter-tracker">
        <div className="section-head">
            <p role="status">{message || (active.length ? active.length + ' active' : 'No active subjects')}</p>
            <button className="btn primary" disabled={moving} onClick={() => setEditor({})}><Plus/>New subject</button>
        </div>
        {!!active.length && !tasks.length && <div className="subject-start">
            <Link href="/planner">Plan your first study session →</Link>
        </div>}
        {!active.length && <section className="panel subject-start">
            <h2>{archived.length ? 'Ready for a new term?' : 'What are you learning?'}</h2>
            <p>Add a subject to organize chapters, books and study sessions.
                {!!archived.length && ' You can also restore a subject below.'}</p>
            <Link href="/planner">Continue without a subject →</Link>
        </section>}
        {!!all.length && <div className="subject-grid">
            <ChapterSummary chapters={chapters} count={all.length}/>
            {active.map(card)}
        </div>}
        {!!archived.length && <details className="subject-archive">
            <summary>Archived subjects ({archived.length})</summary>
            <div className="subject-grid">{archived.map(card)}</div>
        </details>}
        {editor && <SubjectEditor subject={editor.subject}
            close={() => setEditor(current => current === editor ? null : current)}/>}
    </div>;
}
