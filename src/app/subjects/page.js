'use client';

import { useRef, useState } from 'react';
import { Plus, Pencil, BookOpen } from 'lucide-react';
import { useChapterActions, SUBJECTS } from '@/lib/atoms';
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

function ChapterSummary({ chapters }) {
    const counts = { completed: 0, in_progress: 0, not_started: 0 };
    for (const chapter of chapters) counts[chapter.status]++;
    const share = count => chapters.length ? count * 100 / chapters.length : 0;
    const completed = share(counts.completed);
    return <section className="panel chapter-summary" aria-labelledby="chapter-heading">
        <header>
            <h2 id="chapter-heading">Chapter tracker</h2>
            <p>{chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'} across {SUBJECTS.length} subjects</p>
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

function SubjectCard({ subject, items, updateChapter }) {
    const [editor, setEditor] = useState(null);
    const list = useRef(null);
    const completed = items.filter(c => c.status === 'completed').length;
    const percent = items.length ? Math.round(completed * 100 / items.length) : 0;
    const revealAddedChapter = () => {
        if (list.current) list.current.scrollTop = list.current.scrollHeight;
    };
    return <section className="panel subject-card" aria-labelledby={subject.id} style={{ '--tint': subject.color }}>
        <header className="line">
            <i className="subject-icon"><SubjectIcon id={subject.id} size={23}/></i>
            <div>
                <h2 id={subject.id}>{subject.name}</h2>
                <p>{items.length ? completed + ' of ' + items.length + ' completed' : 'No chapters yet'}</p>
            </div>
            <strong>{percent}%</strong>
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
        <button className="add-chapter" aria-label={'Add chapter to ' + subject.name}
            onClick={() => setEditor({})}><Plus size={16}/>Add chapter</button>
        {editor && <ChapterForm subject={subject} chapter={editor.chapter} onAdded={revealAddedChapter}
            close={() => setEditor(active => active === editor ? null : active)}/>}
    </section>;
}

export default function SubjectsPage() {
    const { chapters, updateChapter } = useChapterActions();
    return <div className="chapter-tracker">
        <div className="subject-grid">
            <ChapterSummary chapters={chapters}/>
            {SUBJECTS.map(subject => <SubjectCard key={subject.id} subject={subject}
                items={chapters.filter(c => c.subject_id === subject.id)} updateChapter={updateChapter}/>)}
        </div>
    </div>;
}
