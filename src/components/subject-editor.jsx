'use client';

import { useState } from 'react';
import { useAtomValue } from 'jotai';
import { Archive, ArchiveRestore, Check } from 'lucide-react';
import { booksAtom, chaptersAtom, tasksAtom, useSubjectActions, useSubjects } from '@/lib/atoms';
import { hasChanged } from '@/lib/planner.mjs';
import { subjectIcons, subjectTint } from '@/lib/subjects.mjs';
import { DeleteButton, Modal, SubjectIcon } from './shared';

const palette = ['#b7a3ff', '#79baff', '#56dfb3', '#ffca69', '#ff827d', '#f889ce', '#9ce6ff'];

export default function SubjectEditor({ subject, close }) {
    const { all, active } = useSubjects();
    const { add, update, remove } = useSubjectActions();
    const tasks = useAtomValue(tasksAtom);
    const chapters = useAtomValue(chaptersAtom);
    const books = useAtomValue(booksAtom);
    const linked = !!subject && [tasks, chapters, books].some(rows => rows.some(row => row.subject_id === subject.id));
    const [name, setName] = useState(subject?.name ?? '');
    const [color, setColor] = useState(subject?.color ?? palette[all.length % palette.length]);
    const [icon, setIcon] = useState(subject?.icon ?? 'book-open');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const archived = !!subject?.archived_at;

    async function save(action) {
        if (busy) return;
        if (hasChanged(all, subject)) return setError('This subject changed. Reopen it before editing.');
        if (action === 'delete' && linked) return setError('Archive this subject to keep its history.');
        const label = name.trim();
        if (action === 'save') {
            if (!label) return setError('Enter a subject name.');
            if (all.some(s => s.id !== subject?.id && s.name.toLowerCase() === label.toLowerCase())) {
                return setError('You already have a subject with that name. Check archived subjects too.');
            }
        }
        setBusy(true);
        const fields = { name: label, color, icon };
        let saved;
        if (action === 'delete') saved = await remove(subject.id);
        else if (action === 'archive') {
            saved = await update(subject.id, { archived_at: archived ? null : new Date().toISOString() });
        } else if (subject) saved = await update(subject.id, fields);
        else saved = await add({
            ...fields, id: crypto.randomUUID(), archived_at: null,
            sort_order: Math.min(2147483647, (active.at(-1)?.sort_order ?? -1) + 1),
        });
        if (saved) close();
        else {
            setBusy(false);
            setError('Couldn’t save this change. Check the latest subject details and try again.');
        }
    }

    return <Modal className="subject-editor" title={subject ? 'Edit subject' : 'New subject'}
        icon={<SubjectIcon icon={icon}/>} onClose={() => { if (!busy) close(); }}>
        <form onSubmit={e => { e.preventDefault(); save('save'); }} style={{ '--tint': subjectTint(color) }}>
            <fieldset className="fields" disabled={busy}>
                <label>Subject name
                    <input data-focus required maxLength={100} value={name} placeholder="e.g. World history"
                        onChange={e => setName(e.target.value)}/>
                </label>
                <div className="field">
                    <span>Color</span>
                    <div className="subject-colors" role="group" aria-label="Subject color">
                        {palette.map(value => <button key={value} type="button" aria-pressed={value === color}
                            aria-label={'Use color ' + value} style={{ backgroundColor: value }}
                            onClick={() => setColor(value)}>{value === color && <Check size={16}/>}</button>)}
                        <input type="color" aria-label="Custom color" value={color} onChange={e => setColor(e.target.value)}/>
                    </div>
                </div>
                <div className="field">
                    <span>Icon</span>
                    <div className="subject-symbols" role="group" aria-label="Subject icon">
                        {subjectIcons.map(key => <button className="icon-btn" key={key} type="button"
                            aria-label={key.replaceAll('-', ' ')} title={key.replaceAll('-', ' ')}
                            aria-pressed={key === icon} onClick={() => setIcon(key)}>
                            <SubjectIcon icon={key} size={19}/>
                        </button>)}
                    </div>
                </div>
                <div className="line subject-preview">
                    <SubjectIcon icon={icon} size={22}/>{name.trim() || 'Subject preview'}
                </div>
                {subject && <div className="subject-retention">
                    <p>{archived ? 'Restore to use this subject in new work.' :
                        'Archive to keep past work and hide this subject from new assignments.'}</p>
                    {linked && <p>Linked records must be removed before you can delete this subject.</p>}
                    <div className="line">
                        <button className="btn" type="button" onClick={() => save('archive')}>
                            {archived ? <ArchiveRestore/> : <Archive/>}{archived ? 'Restore' : 'Archive'}
                        </button>
                        {!linked && <DeleteButton onDelete={() => save('delete')}/>}
                    </div>
                </div>}
                {error && <p role="alert">{error}</p>}
            </fieldset>
            <footer>
                <button type="button" className="btn" disabled={busy} onClick={close}>Cancel</button>
                <button type="submit" className="btn primary" disabled={busy || !name.trim()}>
                    {busy ? 'Saving…' : subject ? 'Save changes' : 'Create subject'}
                </button>
            </footer>
        </form>
    </Modal>;
}
