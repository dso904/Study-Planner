'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Copy, Download, ShieldCheck } from 'lucide-react';
import { clearTransfer, useTransfer } from '@/lib/account-client';
import { useSession } from '@/lib/auth';

export default function SaveCodes() {
    const batch = useTransfer('/recovery-codes');
    const session = useSession();
    const router = useRouter();
    const [confirmed, setConfirmed] = useState(false);
    const [message, setMessage] = useState('');
    if (session === null) return <p role="status">Preparing your account…</p>;
    if (!batch?.codes || batch.sessionId !== session?.id) return <>
        <h1>Codes no longer visible</h1>
        <p>Use your password to log in and generate a replacement set in Settings. Keep your new codes somewhere safe.</p>
        <Link className="dp-button dp-primary" href={session ? '/settings' : '/login'}>{session ? 'Open settings' : 'Log in'}</Link>
    </>;

    async function copy() {
        try {
            await navigator.clipboard.writeText(batch.codes.join('\n'));
            setMessage('Copied. Save them securely, then clear your clipboard.');
        } catch {
            setMessage('Copy was blocked. Select the codes manually or download the file.');
        }
    }

    function download() {
        const contents = ['Study Planner recovery codes', 'Store privately. Each code works once.', '', ...batch.codes].join('\n');
        const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'study-planner-recovery-codes.txt';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage('Move the file to a private location and remove any extra copies.');
    }

    return <>
        <p className="dp-kicker"><ShieldCheck/>{batch.reason === 'register' ? 'Account created' :
            batch.reason === 'codes' ? 'New codes ready' : 'Password changed'}</p>
        <h1>Save your recovery codes</h1>
        <p>Each code works once. This list disappears when you leave, reload or wait ten minutes.
            {batch.reason !== 'register' && ' All earlier codes have been replaced.'}</p>
        <div className="dp-codes">
            {batch.codes.map((code, index) => <code key={index}>{code}</code>)}
        </div>
        <div className="dp-actions">
            <button className="dp-button" onClick={copy}><Copy/>Copy all</button>
            <button className="dp-button" onClick={download}><Download/>Download</button>
        </div>
        <p role="status" className="dp-copy-status">{message}</p>
        <p className="dp-account-note">Don’t leave these on a shared device. If you lose both your password and all codes, you can’t recover your planner.</p>
        <label className="dp-confirm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/>
            I’ve saved my codes and know my username.</label>
        <button className="dp-button dp-primary" disabled={!confirmed} onClick={() => {
            clearTransfer();
            router.replace(session ? '/settings' : '/login');
        }}>{session ? 'Back to settings' : 'Continue to login'}<ArrowRight/></button>
    </>;
}
