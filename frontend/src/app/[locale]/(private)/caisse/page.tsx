import { redirect } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { Routes } from '@/lib/routes';

/** The POS home is the till itself; this keeps old /caisse links and role redirects working. */
export default async function PosIndexPage({ params }: Readonly<{ params: Promise<{ locale: string }> }>) {
    const { locale } = await params;
    redirect(locale === routing.defaultLocale ? Routes.Pos.register : `/${locale}${Routes.Pos.register}`);
}
