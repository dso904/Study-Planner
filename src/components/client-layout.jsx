'use client';

import { useEffect } from 'react';
import { Provider, useAtomValue, useSetAtom } from 'jotai';
import { Toaster } from 'sonner';
import { usePathname } from 'next/navigation';
import { isAuthenticatedAtom } from '@/lib/auth';
import { hydrationStatusAtom, sidebarCollapsedAtom } from '@/lib/atoms';
import { editorAtom, filterAtom } from '@/lib/view';
import Sidebar from './layout/sidebar';
import Topbar from './layout/topbar';
import StoreHydrator from './store-hydrator';
import ErrorBoundary from './error-boundary';
import LoginPage from './login-page';
import QuickNotes from './quick-notes/quick-notes';
import TaskModal from './tasks/task-modal';
import { Brand } from './shared';

function Workspace({ children }) {
    const status = useAtomValue(hydrationStatusAtom);
    if (status === 'idle') return <p role="status" className="page">Loading your planner…</p>;
    return <>
        {status === 'error' && <div className="notice" role="alert">Couldn’t refresh your planner.
            <button className="btn" onClick={() => location.reload()}>Retry</button></div>}
        {children}
    </>;
}

function Shell({ children }) {
    const authenticated = useAtomValue(isAuthenticatedAtom);
    const collapsed = useAtomValue(sidebarCollapsedAtom);
    const path = usePathname();
    const setEditor = useSetAtom(editorAtom);
    const setFilter = useSetAtom(filterAtom);
    useEffect(() => {
        if (!authenticated) {
            setEditor(null);
            setFilter('');
        }
    }, [authenticated, setEditor, setFilter]);
    if (authenticated === null) return <div className="splash" role="status"><Brand/></div>;
    if (!authenticated) return <LoginPage />;
    return <div className={'app-shell' + (collapsed ? ' collapsed' : '')}>
        <a className="skip" href="#main">Skip to content</a>
        <StoreHydrator />
        <Sidebar />
        <div className="workspace">
            <Topbar />
            <Workspace>
                <main key={path} id="main" className={path === '/' ? 'planner-page' : 'page'}>
                    {children}
                </main>
            </Workspace>
        </div>
        <QuickNotes />
        <TaskModal />
    </div>;
}

export default function ClientLayout({ children }) {
    return <Provider>
        <ErrorBoundary><Shell>{children}</Shell></ErrorBoundary>
        <Toaster theme="dark" position="top-right" closeButton />
    </Provider>;
}
