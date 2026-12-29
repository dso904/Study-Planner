'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { hasNewCodes } from '@/lib/account-client';
import { Provider, useAtomValue } from 'jotai';
import { usePathname, useRouter } from 'next/navigation';
import { useSession, workspacePath } from '@/lib/auth';
import { hydrationStatusAtom } from '@/lib/atoms';
import Sidebar from './layout/sidebar';
import Topbar from './layout/topbar';
import StoreHydrator from './store-hydrator';
import ErrorBoundary from './error-boundary';
import QuickNotes from './quick-notes/quick-notes';
import TaskModal from './tasks/task-modal';
import { Brand } from './shared';

function Shell({ children, path }) {
    const session = useSession();
    const [dismissed, setDismissed] = useState(false);
    const status = useAtomValue(hydrationStatusAtom);
    if (status === 'idle') return <p role="status" className="page">Loading your planner…</p>;
    const error = <div className="notice" role="alert">Couldn’t refresh your planner.
        <button className="btn" onClick={() => location.reload()}>Retry</button></div>;
    if (status === 'failed') return <div className="splash">{error}</div>;
    return <div className="app-shell">
        <a className="skip" href="#main">Skip to content</a>
        <Sidebar />
        <div className="workspace">
            <Topbar />
            {session?.account.needsCodes && !dismissed && path !== '/settings' &&
                <aside className="dp-code-warning">
                    <span>Protect your account in case you forget your password.</span>
                    <Link href="/settings#recovery">Set up recovery codes</Link>
                    <button aria-label="Dismiss for this session" onClick={() => setDismissed(true)}><X size={16}/></button>
                </aside>}
            {status === 'error' && error}
            <main key={path} id="main" className={path === '/planner' ? 'planner-page' : 'page'}>
                {children}
            </main>
        </div>
        <QuickNotes />
        <TaskModal />
    </div>;
}

export default function ClientLayout({ children }) {
    const session = useSession();
    const path = usePathname();
    const router = useRouter();
    useEffect(() => {
        if (session === false && !hasNewCodes()) router.replace('/login?next=' + encodeURIComponent(workspacePath(path)));
    }, [session, path, router]);
    if (!session) return <div className="splash" role="status"><Brand/></div>;
    return <Provider key={session.id} store={session.store}>
        <ErrorBoundary>
            <StoreHydrator/>
            <Shell path={path}>{children}</Shell>
        </ErrorBoundary>
    </Provider>;
}
