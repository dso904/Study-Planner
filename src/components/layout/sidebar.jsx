'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import { CalendarDays, LayoutDashboard, BookOpen, LibraryBig, ListTodo, LogOut, PanelLeft, Flame, Check } from 'lucide-react';
import { isAuthenticatedAtom, destroySession } from '@/lib/auth';
import { sidebarCollapsedAtom, SUBJECTS } from '@/lib/atoms';
import { backlogAtom, dailyAtom, filterAtom, todayAtom } from '@/lib/view';
import { dayjs } from '@/lib/dates';
import { Brand, SubjectIcon } from '../shared';

const routes = [
    ['/', 'Planner', CalendarDays], ['/dashboard', 'Dashboard', LayoutDashboard],
    ['/subjects', 'Subjects', BookOpen], ['/library', 'Library', LibraryBig],
    ['/backlogs', 'Backlogs', ListTodo],
];

export function Logout() {
    const setAuth = useSetAtom(isAuthenticatedAtom);
    return <button className="logout" title="Log out" aria-label="Log out"
        onClick={() => { destroySession(); setAuth(false); }}>
        <LogOut size={18}/><span>Log out</span>
    </button>;
}

function Streak() {
    const today = useAtomValue(todayAtom);
    const { streak, dates } = useAtomValue(dailyAtom);
    const start = dayjs(today).startOf('isoWeek');
    return <Link href="/dashboard" className="streak" aria-label={streak + ' day study streak. Open dashboard'}>
        <strong><Flame size={19} fill="#ffb56e" color="#ffb56e"/>{streak} day streak</strong>
        <div className="streak-days">{Array.from({ length: 7 }, (_, i) => {
            const date = start.add(i, 'day');
            const key = date.format('YYYY-MM-DD');
            const done = dates.has(key);
            return <span key={key} className={done ? 'lit' : key === today ? 'current' : ''}
                title={date.format('ddd, MMM D') + (done ? ' · Studied' : '')}>
                {date.format('dd')[0]}<i>{done && <Check size={12} strokeWidth={3}/>}</i>
            </span>;
        })}</div>
    </Link>;
}

export default function Sidebar() {
    const [collapsed, setCollapsed] = useAtom(sidebarCollapsedAtom);
    const pathname = usePathname();
    const router = useRouter();
    const backlogs = useAtomValue(backlogAtom);
    const [filter, setFilter] = useAtom(filterAtom);
    return <aside className="sidebar">
        <div className="brand-row">
            <Brand />
            <button className="icon-btn" title={collapsed ? 'Expand menu' : 'Collapse menu'}
                onClick={() => setCollapsed(v => !v)}><PanelLeft size={17}/></button>
        </div>
        <nav aria-label="Workspace">
            {routes.map(([url, label, Icon]) => <Link key={url} href={url} title={label}
                aria-current={pathname === url ? 'page' : undefined} aria-label={label}
                onClick={() => { if (url === '/') setFilter(''); }}>
                <Icon size={19}/><span>{label}</span>
                {url === '/backlogs' && backlogs.length > 0 && <b>{backlogs.length}</b>}
            </Link>)}
        </nav>
        <section className="side-subjects" aria-label="Filter planner by subject">
            <h2>Subjects</h2>
            {SUBJECTS.map(s => <button key={s.id} style={{ '--tint': s.color }} title={'Filter planner by ' + s.name}
                aria-label={'Filter planner by ' + s.name} aria-pressed={pathname === '/' && filter === s.id}
                onClick={() => {
                    setFilter(pathname === '/' && filter === s.id ? '' : s.id);
                    if (pathname !== '/') router.push('/');
                }}>
                <SubjectIcon id={s.id}/><span>{s.name}</span>
                {pathname === '/' && filter === s.id && <Check size={15}/>}
            </button>)}
        </section>
        <Streak />
        <Logout />
    </aside>;
}
