import ClientLayout from '@/components/client-layout';

export const metadata = { robots: { index: false, follow: false } };

export default function WorkspaceLayout({ children }) {
    return <ClientLayout>{children}</ClientLayout>;
}
