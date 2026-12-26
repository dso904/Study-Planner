'use client';

import { useState } from 'react';
import { useAtom } from 'jotai';
import { notesPanelOpenAtom, useNoteActions } from '@/lib/atoms';
import { hasChanged } from '@/lib/planner.mjs';
import { StickyNote, Plus, Trash2, Check, X } from 'lucide-react';
import { Modal, DeleteButton } from '../shared';

function Notes({ close }) {
    const { notes, addNote, toggleNote, deleteNote, editNote } = useNoteActions();
    const [input, setInput] = useState('');
    const [editing, setEditing] = useState(null);
    const [busy, setBusy] = useState(false);
    const [savingEdit, setSavingEdit] = useState(false);
    const stale = hasChanged(notes, editing);
    const done = notes.filter(n => n.done);
    const remaining = notes.filter(n => !n.done);
    const rows = [...remaining, ...done];
    if (editing && !rows.some(n => n.id === editing.id)) rows.unshift(editing);
    const save = async e => {
        e.preventDefault();
        if (!input.trim() || busy) return;
        setBusy(true);
        if (await addNote(input.trim())) setInput('');
        setBusy(false);
    };
    return <Modal title="Quick notes" icon={<StickyNote/>} onClose={close} className="notes-panel">
        <div className="fields">
            <form className="line" onSubmit={save}>
                <input data-focus readOnly={busy} aria-label="New note" value={input} maxLength={16000} onChange={e => setInput(e.target.value)} placeholder="Add a note…"/>
                <button className="btn primary" disabled={busy || !input.trim()} aria-label="Add note"><Plus/></button>
            </form>
            {rows.length === 0 && <p>Capture an idea, a reminder or a question for later.</p>}
            {stale && !savingEdit && <p role="alert">This note changed elsewhere. Copy your draft and cancel to see the latest notes.</p>}
            {rows.map(n => <div key={n.id} className="note line">
                <input type="checkbox" disabled={editing?.id === n.id} checked={n.done} onChange={() => toggleNote(n.id)} aria-label={'Complete ' + n.text}/>
                {editing?.id === n.id ? <form className="line" onSubmit={async e => {
                    e.preventDefault();
                    if (savingEdit || stale || !editing.text.trim()) return;
                    setSavingEdit(true);
                    if (await editNote(n.id, editing.text.trim())) setEditing(null);
                    setSavingEdit(false);
                }}>
                    <input aria-label="Edit note" readOnly={savingEdit} maxLength={16000} value={editing.text} onChange={e => setEditing({ ...editing, text: e.target.value })}/>
                    <button className="icon-btn" disabled={savingEdit || stale || !editing.text.trim()} aria-label="Save note"><Check/></button>
                    <button type="button" className="icon-btn" disabled={savingEdit} aria-label="Cancel edit" onClick={() => setEditing(null)}><X/></button>
                </form> : <>
                    <button className="note-text" disabled={!!editing} title="Edit note" onClick={() => setEditing(n)}>{n.text}</button>
                    <button className="icon-btn" title="Delete note" onClick={() => deleteNote(n.id)}><Trash2/></button>
                </>}
            </div>)}
            {done.length > 0 && !editing && <DeleteButton label={'Clear completed (' + done.length + ')'} onDelete={() => done.forEach(n => deleteNote(n.id))}/>}
        </div>
    </Modal>;
}

export default function QuickNotes() {
    const [open, setOpen] = useAtom(notesPanelOpenAtom);
    return open && <Notes close={() => setOpen(false)}/>;
}
