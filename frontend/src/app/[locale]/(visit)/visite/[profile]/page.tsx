import { notFound } from 'next/navigation';
import VisitPage from '@/components/Organisms/Visit/VisitPage';
import { visitMetadata } from '@/components/Organisms/Visit/visitMetadata';
import { resolveLocale } from '@/i18n/resolve-locale';
import { profileOfSlug } from '@/lib/visit';
import { fetchVisitInfo } from '@/lib/visit-api';

interface VisitProfileRouteProps {
    params: Promise<{ locale: string; profile: string }>;
}

async function resolveProfile(params: VisitProfileRouteProps['params']) {
    return profileOfSlug((await params).profile) ?? notFound();
}

export async function generateMetadata({ params }: VisitProfileRouteProps) {
    return visitMetadata(await resolveLocale(params), await resolveProfile(params));
}

export default async function VisitProfileRoute({ params }: VisitProfileRouteProps) {
    const profile = await resolveProfile(params);
    return <VisitPage locale={await resolveLocale(params)} profile={profile} info={await fetchVisitInfo()} now={new Date()} />;
}
