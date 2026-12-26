'use client';

import { useState } from 'react';
import { LibraryBig, Plus, Search } from 'lucide-react';
import { SUBJECTS, useBookActions } from '@/lib/atoms';
import { hasChanged } from '@/lib/planner.mjs';
import { DeleteButton, Modal, SubjectIcon, subjects } from '@/components/shared';

function BookEditor({ book, subject, close }) {
    const { books, addBook, updateBook, deleteBook } = useBookActions();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function save(event, remove = false) {
        event?.preventDefault();
        if (busy) return;
        if (hasChanged(books, book)) {
            return setError('This book changed. Reopen it to see the latest version.');
        }
        const fields = remove ? {} : Object.fromEntries(new FormData(event.currentTarget));
        if (!remove && !fields.title.trim()) return setError('Enter the book title.');
        if (!remove) fields.title = fields.title.trim();
        setBusy(true);
        const saved = await (remove ? deleteBook(book.id) : book ? updateBook(book.id, fields)
            : addBook({ ...fields, id: crypto.randomUUID() }));
        if (saved) close();
        else { setBusy(false); setError('Unable to save. Please try again.'); }
    }
    return <Modal title={book ? 'Edit book' : 'Add book'} icon={<LibraryBig/>} onClose={close}>
        <form onSubmit={save}>
            <fieldset className="fields" disabled={busy}>
                <label>Title<input data-focus required name="title" placeholder="Book title" defaultValue={book?.title} maxLength={300}/></label>
                <label>Subject<select name="subject_id" defaultValue={book?.subject_id || subject || SUBJECTS[0].id} disabled={!!book}>
                    {SUBJECTS.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}
                </select></label>
                <div className="form-row">
                    <label>Author<input name="author" defaultValue={book?.author} maxLength={300}/></label>
                    <label>Publisher<input name="publisher" defaultValue={book?.publisher} maxLength={300}/></label>
                </div>
                {error && <p role="alert">{error}</p>}
            </fieldset>
            <footer>
                {book && <DeleteButton onDelete={() => save(null, true)}/>}
                <button type="button" className="btn" onClick={close}>Cancel</button>
                <button className="btn primary" disabled={busy}>{book ? 'Save changes' : 'Add book'}</button>
            </footer>
        </form>
    </Modal>;
}

export default function LibraryPage() {
    const { books } = useBookActions();
    const [subject, setSubject] = useState('');
    const [query, setQuery] = useState('');
    const [editor, setEditor] = useState(null);
    const items = books.filter(b => (!subject || subject === b.subject_id) &&
        [b.title, b.author, b.publisher].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
    const add = () => setEditor({ subject });
    return <>
        <div className="section-head">
            <label className="search"><Search size={17}/><input type="search" placeholder="Search your library" aria-label="Search books" value={query} onChange={e => setQuery(e.target.value)}/></label>
            <button className="btn primary" onClick={add}><Plus/>Add book</button>
        </div>
        <div className="pills">
            <button aria-pressed={!subject} onClick={() => setSubject('')}>All books · {books.length}</button>
            {SUBJECTS.map(s => <button key={s.id} style={{ '--tint': s.color }} aria-pressed={subject === s.id} onClick={() => setSubject(s.id)}>
                <SubjectIcon id={s.id} size={15}/>{s.name} · {books.filter(b => b.subject_id === s.id).length}
            </button>)}
        </div>
        <div className="shelf">
            {items.map(book => <button key={book.id} className="book" style={{ '--tint': subjects[book.subject_id]?.color }}
                title={[book.title, book.author, book.publisher].filter(Boolean).join(' · ')} onClick={() => setEditor({ book })}>
                <span>{subjects[book.subject_id]?.name}</span>
                <strong>{book.title}</strong>
                <SubjectIcon id={book.subject_id} size={58}/>
                <small>{book.author || book.publisher}</small>
            </button>)}
            <button className="empty-cover" onClick={add}><Plus/>Add book</button>
        </div>
        {items.length === 0 && <p>{books.length ? 'No books match this filter.' : 'Add a book to link it to your study sessions.'}</p>}
        {editor && <BookEditor {...editor} close={() => setEditor(active => active === editor ? null : active)}/>}
    </>;
}
