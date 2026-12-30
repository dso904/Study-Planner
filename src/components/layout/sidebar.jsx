'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAtomValue } from 'jotai';
import { CalendarDays, LayoutDashboard, BookOpen, LibraryBig, ListTodo, LogOut, PanelLeft, Flame, Check, Settings } from 'lucide-react';
import { destroySession } from '@/lib/auth';
import { backlogAtom, dailyAtom, todayAtom } from '@/lib/view';
import { dayjs } from '@/lib/dates';
import { Brand } from '../shared';

const routes = [
    ['/planner', 'Planner', CalendarDays], ['/dashboard', 'Dashboard', LayoutDashboard],
    ['/subjects', 'Subjects', BookOpen], ['/library', 'Library', LibraryBig],
    ['/backlogs', 'Backlogs', ListTodo],
];

export function Logout() {
    return <button className="logout" title="Log out" aria-label="Log out"
        onClick={() => destroySession()}>
        <LogOut size={18}/><span>Log out</span>
    </button>;
}

function Profile({ account, current }) {
    const panel = useRef(null);
    const { displayName, username } = account;
    const words = displayName.split(/\s+/);
    const initials = (words.length > 1 ? [words[0], words.at(-1)] : words)
        .map(word => Array.from(word)[0]).join('');
    const avatar = <span className="profile-avatar" aria-hidden="true">{initials}</span>;
    const identity = <span className="profile-identity">
        <strong dir="auto">{displayName}</strong>
        <small>@{username}</small>
    </span>;
    return <div className="sidebar-profile">
        <button className="profile-trigger" popoverTarget="profile-panel" aria-label="Profile"
            title={`Profile · ${displayName}`} aria-current={current}>
            {avatar}<span className="profile-label">Profile</span>
        </button>
        <Link className="profile-banner" href="/settings" title="Account settings"
            aria-label={`Account settings for ${displayName}`} aria-current={current}>
            {avatar}{identity}<Settings size={18}/>
        </Link>
        <div className="profile-panel" id="profile-panel" popover="auto" ref={panel}>
            <div className="line">{avatar}{identity}</div>
            <Link href="/settings" aria-current={current} onNavigate={() => panel.current.hidePopover()}>
                <Settings size={18}/>Account settings
            </Link>
        </div>
    </div>;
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

export default function Sidebar({ account }) {
    const [collapsed, setCollapsed] = useState(true);
    const pathname = usePathname();
    const backlogs = useAtomValue(backlogAtom);
    return <aside className={collapsed ? 'sidebar collapsed' : 'sidebar'}>
        <div className="brand-row">
            <Brand />
            <button className="icon-btn" title={collapsed ? 'Expand menu' : 'Collapse menu'}
                aria-expanded={!collapsed} onClick={() => setCollapsed(value => !value)}><PanelLeft size={19}/></button>
        </div>
        <nav aria-label="Workspace">
            {routes.map(([url, label, Icon]) => <Link key={url} href={url} title={label}
                aria-current={pathname === url ? 'page' : undefined} aria-label={label}>
                <Icon size={19}/><span>{label}</span>
                {url === '/backlogs' && backlogs.length > 0 && <b>{backlogs.length}</b>}
            </Link>)}
        </nav>
        <Streak />
        <Profile account={account} current={pathname === '/settings' ? 'page' : undefined} />
        <Logout />
    </aside>;
}
