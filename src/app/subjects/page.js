'use client';

import { useState } from 'react';
import { Plus, Pencil, BookOpen } from 'lucide-react';
import { useChapterActions, SUBJECTS } from '@/lib/atoms';
import { hasChanged } from '@/lib/planner.mjs';
import { DeleteButton, Modal, Progress, SubjectIcon } from '@/components/shared';

const statuses = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' };

function ChapterForm({ subject, chapter, close }) {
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
        if (saved) close();
        else { setBusy(false); setError('Unable to save. Please try again.'); }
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

export default function SubjectsPage() {
    const { chapters, updateChapter } = useChapterActions();
    const [editor, setEditor] = useState(null);
    const done = chapters.filter(c => c.status === 'completed').length;
    return <>
        <header className="section-head"><h2>Chapter tracker</h2><p>{done} of {chapters.length} completed</p></header>
        <div className="subject-grid">
            {SUBJECTS.map(subject => {
                const items = chapters.filter(c => c.subject_id === subject.id);
                const completed = items.filter(c => c.status === 'completed').length;
                const percent = items.length ? Math.round(completed * 100 / items.length) : 0;
                return <section className="panel subject-card" key={subject.id} style={{ '--tint': subject.color }}>
                    <header className="line">
                        <i className="subject-icon"><SubjectIcon id={subject.id} size={23}/></i>
                        <div><h2>{subject.name}</h2><p>{completed} of {items.length} chapters</p></div>
                        <strong>{percent}%</strong>
                    </header>
                    <Progress value={percent}/>
                    {items.map((chapter, index) => <div className="chapter line" key={chapter.id}>
                        <small>{String(index + 1).padStart(2, '0')}</small>
                        <button onClick={() => setEditor({ subject, chapter })} title="Edit chapter">{chapter.name}</button>
                        <select aria-label={'Status of ' + chapter.name} className={'selector ' + chapter.status} value={chapter.status}
                            onChange={e => updateChapter(chapter.id, { status: e.target.value })}>
                            {Object.entries(statuses).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                        </select>
                        <button className="icon-btn" title={'Edit ' + chapter.name} onClick={() => setEditor({ subject, chapter })}><Pencil/></button>
                    </div>)}
                    <button className="add-chapter" onClick={() => setEditor({ subject })}><Plus size={16}/>Add chapter</button>
                </section>;
            })}
        </div>
        {editor && <ChapterForm {...editor} close={() => setEditor(active => active === editor ? null : active)}/>}
    </>;
}
