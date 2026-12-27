'use client';

import { useState } from 'react';
import { useSetAtom } from 'jotai';
import { ArrowRight, Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react';
import { isAuthenticatedAtom, verifyCredentials } from '@/lib/auth';
import { idleSeconds } from '@/lib/session-policy';
import { Brand } from './shared';

export default function LoginPage() {
    const setAuth = useSetAtom(isAuthenticatedAtom);
    const [busy, setBusy] = useState(false);
    const [show, setShow] = useState(false);
    const [error, setError] = useState('');
    async function submit(e) {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        setShow(false);
        setBusy(true);
        setError('');
        try {
            if (await verifyCredentials(data.get('username').trim(), data.get('password'))) {
                setAuth(true);
            } else setError('Check your username and password.');
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }
    return <main className="login">
        <form method="post" onSubmit={submit} className="login-form" aria-busy={busy}>
            <Brand/>
            <h1>Welcome back</h1>
            <p>Sign in to your study planner.</p>
            <label>Username
                <span><UserRound/><input required name="username" autoComplete="username" placeholder="Enter username"/></span>
            </label>
            <label>Password
                <span><LockKeyhole/><input required name="password" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter password"/>
                    <button type="button" className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff/> : <Eye/>}</button>
                </span>
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="btn primary login-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight/></button>
            <small><LockKeyhole aria-hidden="true" size={14}/>You’ll sign out after {idleSeconds / 60} minutes of inactivity or when you close this tab.</small>
        </form>
    </main>;
}
