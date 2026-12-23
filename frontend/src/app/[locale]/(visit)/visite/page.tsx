import VisitPage from '@/components/Organisms/Visit/VisitPage';
import { visitMetadata } from '@/components/Organisms/Visit/visitMetadata';
import { resolveLocale } from '@/i18n/resolve-locale';
import { fetchVisitInfo } from '@/lib/visit-api';

interface VisitRouteProps {
    params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: VisitRouteProps) {
    return visitMetadata(await resolveLocale(params), null);
}

export default async function VisitRoute({ params }: VisitRouteProps) {
    return <VisitPage locale={await resolveLocale(params)} profile={null} info={await fetchVisitInfo()} now={new Date()} />;
}
