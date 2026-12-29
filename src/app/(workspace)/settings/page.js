'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, LockKeyhole, Monitor, RefreshCw, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { Modal } from '@/components/shared';
import { FormError, NewPasswordFields, PasswordField } from '@/components/account-fields';
import { useSession, isCurrentSession, sessionRevoked, updateSessionAccount } from '@/lib/auth';
import { accountRequest, stageTransfer, useSubmission, validatePassword } from '@/lib/account-client';
import { syncAtom } from '@/lib/atoms';
import './settings.css';

const actions = {
    password: {
        title: 'Change password', path: '/password', label: 'Change password',
        detail: 'You’ll be signed out on every device. Save the replacement recovery codes shown next.',
    },
    codes: {
        title: 'Recovery codes', path: '/codes', label: 'Generate new codes',
        detail: 'This replaces all previous codes and ends any pending password reset. Save the new set before leaving.',
    },
    revoke: {
        title: 'End this session?', path: '/sessions', method: 'DELETE', label: 'End session',
        detail: 'That session will no longer be able to load or save changes.',
    },
    all: {
        title: 'Log out everywhere?', path: '/sign-out-all', label: 'Log out everywhere',
        detail: 'This ends all your planner sessions, including this one.',
    },
    delete: {
        title: 'Delete your account?', path: '', method: 'DELETE', label: 'Delete permanently',
        detail: 'This permanently deletes your account, schedule, subjects, books, chapters and notes. You can’t undo this.',
    },
};

function Profile({ session }) {
    const { submit, busy, error } = useSubmission();
    const [saved, setSaved] = useState(false);
    async function save(data, signal) {
        setSaved(false);
        const displayName = data.displayName.trim();
        if (!displayName) throw new Error('Enter a display name.');
        await accountRequest('account', { method: 'PATCH', sessionId: session.id, body: { displayName }, signal });
        updateSessionAccount(session.id, { displayName });
        setSaved(true);
    }
    return <section className="panel">
        <h2><UserRound/> Profile</h2>
        <p>Signed in as <strong>@{session.account.username}</strong></p>
        <form className="dp-fields" method="post" onSubmit={event => submit(event, save)}>
            <fieldset disabled={busy}>
                <label className="dp-field">Display name
                    <input name="displayName" autoComplete="name" maxLength={100} required
                        onChange={() => setSaved(false)} defaultValue={session.account.displayName}/>
                </label>
                <FormError message={error}/>
                <div className="line"><button className="btn primary">{busy ? 'Saving…' : 'Save name'}</button>
                    {saved && <span role="status">Name saved</span>}</div>
            </fieldset>
        </form>
    </section>;
}

function Sessions({ id, open, refresh }) {
    const [list, setList] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        const controller = new AbortController();
        accountRequest('account/sessions', { method: 'GET', sessionId: id, signal: controller.signal })
            .then(result => {
                if (!controller.signal.aborted && isCurrentSession(id)) setList(result.sessions);
            }).catch(err => {
                if (!controller.signal.aborted && err.name !== 'AbortError') setError(err.message);
            });
        return () => controller.abort();
    }, [id]);
    return <section className="panel">
        <div className="section-head">
            <h2><Monitor/> Active sessions</h2>
            <button className="icon-btn" aria-label="Refresh sessions" onClick={refresh}><RefreshCw/></button>
        </div>
        <p>Times are shown in this device’s time zone. End any session you don’t recognize.</p>
        <FormError message={error}/>
        {!list && !error && <p role="status">Loading sessions…</p>}
        <ul>{list?.map(item => <li key={item.id}>
            <div><strong>{item.is_current ? 'This session' : 'Other session'}</strong>
                <p>Started {new Date(item.created_at).toLocaleString()}</p>
                <p>Expires by {new Date(item.expires_at).toLocaleString()}</p>
            </div>
            {!item.is_current && <button className="btn" onClick={() => open({ kind: 'revoke', item })}>End session</button>}
        </li>)}</ul>
        <button className="btn" onClick={() => open({ kind: 'all' })}>Log out everywhere</button>
    </section>;
}

function ConfirmAction({ session, action, close, refresh }) {
    const router = useRouter();
    const { submit, busy, error } = useSubmission();
    const { kind, item } = action;
    const config = actions[kind];
    const deleting = kind === 'delete';

    async function apply(data, signal) {
        const body = { currentPassword: data.currentPassword };
        if (kind === 'password') {
            validatePassword(data.newPassword, data.confirmation);
            if (data.newPassword === data.currentPassword) throw new Error('Choose a different password.');
            body.newPassword = data.newPassword;
        }
        if (deleting) {
            if (data.confirmUsername !== session.account.username || data.confirm !== 'DELETE') {
                throw new Error('Enter your username and the word DELETE exactly as shown.');
            }
            body.confirmUsername = data.confirmUsername;
            body.confirm = data.confirm;
        }
        if (kind === 'revoke') body.sessionId = item.id;
        if (kind === 'password' || kind === 'all') {
            const results = await session.store.get(syncAtom).flush();
            if (results.includes(false)) throw new Error('A recent change wasn’t saved. Review it before signing out.');
        }
        const result = await accountRequest('account' + config.path, {
            method: config.method || 'POST', body, sessionId: session.id, signal,
        });
        if (!isCurrentSession(session.id)) return;
        if (result.codes) {
            const sessionId = result.signedOut ? undefined : session.id;
            stageTransfer('/recovery-codes', { codes: result.codes, reason: kind, sessionId });
            if (!result.signedOut) updateSessionAccount(session.id, { needsCodes: false });
            router.replace('/recovery-codes');
        }
        if (result.signedOut) sessionRevoked(session.id);
        else {
            if (kind === 'revoke') refresh();
            close();
        }
    }

    return <Modal title={config.title} icon={deleting ? <Trash2/> : <LockKeyhole/>} onClose={() => { if (!busy) close(); }}>
        <form method="post" className="dp-fields dp-confirm-action" onSubmit={event => submit(event, apply)} aria-busy={busy}>
            <fieldset disabled={busy}>
                <p>{config.detail}</p>
                {item && <p>Started {new Date(item.created_at).toLocaleString()}</p>}
                {deleting ? <>
                    <label className="dp-field">Enter your username ({session.account.username})
                        <input name="confirmUsername" data-focus required autoComplete="off" autoCapitalize="none"/></label>
                    <label className="dp-field">Type DELETE to confirm
                        <input name="confirm" required autoComplete="off"/></label>
                </> : <input type="hidden" name="username" autoComplete="username" value={session.account.username}/>}
                <PasswordField name="currentPassword" label="Current password"/>
                {kind === 'password' && <NewPasswordFields name="newPassword"/>}
                <FormError message={error}/>
            </fieldset>
            <footer>
                <button type="button" className="btn" disabled={busy} onClick={close}>Cancel</button>
                <button disabled={busy} className={deleting ? 'btn dp-delete' : 'btn primary'}>
                    {busy ? 'Please wait…' : config.label}
                </button>
            </footer>
        </form>
    </Modal>;
}

export default function SettingsPage() {
    const session = useSession();
    const [action, open] = useState(null);
    const [generation, update] = useState(0);
    const refresh = () => update(n => n + 1);
    if (!session) return null;

    return <div className="dp-settings">
        <Profile session={session}/>
        <section id="recovery" className="panel">
            <h2><ShieldCheck/> Recovery codes</h2>
            <p>{session.account.needsCodes ? 'You have no unused recovery codes. Generate a set now.' :
                'Keep your saved codes private. You can replace the entire set if you misplace it.'}
                {' '}Without your password or a saved code, you can’t restore access.</p>
            <button className="btn" onClick={() => open({ kind: 'codes' })}>
                {session.account.needsCodes ? 'Set up recovery codes' : 'Replace recovery codes'}
            </button>
        </section>
        <section className="panel">
            <h2><KeyRound/> Password</h2>
            <p>A new password signs you out everywhere and replaces your recovery codes.</p>
            <button className="btn" onClick={() => open({ kind: 'password' })}>Change password</button>
        </section>
        <Sessions id={session.id} key={generation} open={open} refresh={refresh}/>
        <section className="panel dp-danger-zone">
            <h2><Trash2/> Delete account</h2>
            <p>Delete this account and all its planner data permanently.</p>
            <button className="btn dp-delete" onClick={() => open({ kind: 'delete' })}>Delete account</button>
        </section>
        {action && <ConfirmAction session={session} action={action} close={() => open(null)} refresh={refresh}/>}
    </div>;
}
