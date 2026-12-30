'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, KeyRound, LockKeyhole } from 'lucide-react';
import { useSession, verifyCredentials, workspacePath } from '@/lib/auth';
import { idleSeconds } from '@/lib/session-policy';
import { accountRequest, stageTransfer, useSubmission, useTransfer, validatePassword } from '@/lib/account-client';
import { FormError, NewPasswordFields, PasswordField } from './account-fields';

const pages = {
    login: ['Welcome back', 'Log in to pick up where you left off.', 'Log in'],
    register: ['Create your account', 'Start with a blank planner and make it yours.', 'Create account'],
    recover: ['Forgot your password?', 'Use one of the recovery codes you saved. Each code works once.', 'Verify code'],
    reset: ['Choose a new password', 'You have ten minutes after verification. Resetting signs you out on every device and replaces all previous codes.', 'Reset password'],
};

export default function LoginPage({ mode = 'login' }) {
    const session = useSession();
    const router = useRouter();
    const { submit, busy, error } = useSubmission();
    const grant = useTransfer('/reset-password');
    const [title, intro, action] = pages[mode];
    const signup = mode === 'register';
    const reset = mode === 'reset';
    const login = mode === 'login';
    const recover = mode === 'recover';

    useEffect(() => {
        if (session) router.replace(workspacePath(new URLSearchParams(window.location.search).get('next')));
    }, [router, session]);

    async function send(data, signal) {
        const username = data.username?.trim().toLowerCase();
        if (!reset && !/^[a-z0-9_][a-z0-9_.-]{2,31}$/.test(username)) {
            throw new Error('Use 3–32 letters, numbers, underscores, dots or hyphens. Start with a letter, number or underscore.');
        }
        if (login) {
            router.prefetch(workspacePath(new URLSearchParams(window.location.search).get('next')));
            if (!await verifyCredentials(username, data.password, signal)) throw new Error('Check your username and password.');
            return;
        }
        if (recover) {
            const code = data.code.trim();
            if (!/^[0-9a-f]{32}$/i.test(code.replaceAll('-', ''))) throw new Error('Enter one complete recovery code.');
            const result = await accountRequest('recovery/verify', { body: { username, code }, signal });
            stageTransfer('/reset-password', { proof: result.proof });
            router.replace('/reset-password');
            return;
        }
        if (signup && !data.displayName.trim()) throw new Error('Enter a display name.');
        validatePassword(data.password, data.confirmation);
        const body = signup ? { username, displayName: data.displayName.trim(), password: data.password } :
            { proof: grant.proof, password: data.password };
        const result = await accountRequest(signup ? 'register' : 'recovery/reset', { body, signal });
        stageTransfer('/recovery-codes', { codes: result.codes, reason: mode });
        router.replace('/recovery-codes');
    }

    if (session !== false) return <p role="status">Checking your session…</p>;
    if (reset && !grant) return busy ? <p role="status">Finishing reset…</p> : <>
        <h1>Start recovery again</h1>
        <p>This reset session has ended. Use another saved code to continue.</p>
        <Link href="/forgot-password" className="dp-button dp-primary">Verify a code <ArrowRight/></Link>
    </>;

    return <>
        <h1>{title}</h1><p>{intro}</p>
        <form method="post" className="dp-fields" onSubmit={event => submit(event, send)} aria-busy={busy}>
            <fieldset disabled={busy}>
                {signup && <label className="dp-field">Display name
                    <input name="displayName" required maxLength={100} autoComplete="name" placeholder="Your name"/>
                </label>}
                {!reset && <label className="dp-field">Username
                    <input name="username" required maxLength={32} autoComplete="username" autoCapitalize="none"
                        spellCheck={false} placeholder={signup ? 'Choose a username' : 'Enter your username'}/>
                    {signup && <small>3–32 characters. Start with a letter, number or underscore. You can also use dots and hyphens after that.</small>}
                </label>}
                {login && <><PasswordField/><Link className="dp-forgot" href="/forgot-password">Forgot password?</Link></>}
                {recover && <label className="dp-field">Recovery code
                    <input name="code" type="password" autoCapitalize="none" spellCheck={false} required
                        autoComplete="off" placeholder="Paste one saved code" maxLength={64}/>
                </label>}
                {(signup || reset) && <NewPasswordFields/>}
                {signup && <p className="dp-account-note"><KeyRound size={17}/>
                    Save your username and the recovery codes shown next. There’s no email reset if you lose both your password and your codes.</p>}
                {recover && <p className="dp-account-note">A username alone can’t restore access. If you still know your password, log in and replace lost codes in Settings.</p>}
                <FormError message={error}/>
                <button type="submit" className="dp-button dp-primary" disabled={busy}>
                    {busy ? 'Please wait…' : action}<ArrowRight/>
                </button>
            </fieldset>
        </form>
        <div className="dp-account-foot">
            {login ? <>New here? <Link href="/register">Create account</Link></> :
                <>{signup && 'Already registered? '}<Link href="/login">{signup ? 'Log in' : 'Back to login'}</Link></>}
            {reset && <> · <Link href="/forgot-password">Use another code</Link></>}
        </div>
        {login && <p className="dp-account-note"><LockKeyhole size={15}/>
            This tab locks after {idleSeconds / 60} minutes of inactivity. Log out when you finish on a shared device.</p>}
    </>;
}
