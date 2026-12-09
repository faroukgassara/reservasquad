import { redirect } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';

type AppLocale = Parameters<typeof redirect>[0]['locale'];

/** Old address, kept for bookmarks: both now live on the History page. */
export default async function Page({ params }: Readonly<{ params: Promise<{ locale: string }> }>) {
    const { locale } = await params;
    redirect({ href: `${Routes.History.index}?tab=audit`, locale: locale as AppLocale });
}
