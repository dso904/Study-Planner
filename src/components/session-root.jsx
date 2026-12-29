'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Toaster } from 'sonner';
import { monitorSession, useSession } from '@/lib/auth';
import { useTransferGuard } from '@/lib/account-client';
import './account-fields.css';

export default function SessionRoot({ children }) {
    useTransferGuard(usePathname(), useSession());
    useEffect(monitorSession, []);
    return <>
        {children}
        <Toaster theme="dark" position="top-right" closeButton/>
    </>;
}
