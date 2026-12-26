'use client';

import { useState } from 'react';
import { useAtom } from 'jotai';
import { notesPanelOpenAtom, useNoteActions } from '@/lib/atoms';
import { StickyNote, Plus, Trash2, Check, X } from 'lucide-react';
import { Modal, DeleteButton } from '../shared';

function Notes({ close }) {
    const { notes, addNote, toggleNote, deleteNote, editNote } = useNoteActions();
    const [input, setInput] = useState('');
    const [editing, setEditing] = useState(null);
    const [busy, setBusy] = useState(false);
    const done = notes.filter(n => n.done);
    const remaining = notes.filter(n => !n.done);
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
                <input data-focus aria-label="New note" value={input} maxLength={16000} onChange={e => setInput(e.target.value)} placeholder="Add a note…"/>
                <button className="btn primary" disabled={busy || !input.trim()} aria-label="Add note"><Plus/></button>
            </form>
            {notes.length === 0 && <p>Capture an idea, a reminder or a question for later.</p>}
            {[...remaining, ...done].map(n => <div key={n.id} className="note line">
                <input type="checkbox" checked={n.done} onChange={() => toggleNote(n.id)} aria-label={'Complete ' + n.text}/>
                {editing?.id === n.id ? <form className="line" onSubmit={async e => {
                    e.preventDefault();
                    if (editing.text.trim() && await editNote(n.id, editing.text.trim())) setEditing(null);
                }}>
                    <input aria-label="Edit note" maxLength={16000} value={editing.text} onChange={e => setEditing({ ...n, text: e.target.value })}/>
                    <button className="icon-btn" aria-label="Save note"><Check/></button>
                    <button type="button" className="icon-btn" aria-label="Cancel edit" onClick={() => setEditing(null)}><X/></button>
                </form> : <>
                    <button className="note-text" title="Edit note" onClick={() => setEditing(n)}>{n.text}</button>
                    <button className="icon-btn" title="Delete note" onClick={() => deleteNote(n.id)}><Trash2/></button>
                </>}
            </div>)}
            {done.length > 0 && <DeleteButton label={'Clear completed (' + done.length + ')'} onDelete={() => done.forEach(n => deleteNote(n.id))}/>}
        </div>
    </Modal>;
}

export default function QuickNotes() {
    const [open, setOpen] = useAtom(notesPanelOpenAtom);
    return open && <Notes close={() => setOpen(false)}/>;
}
