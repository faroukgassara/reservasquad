/**
 * Only for addresses outside every language (app/[locale]/not-found.tsx covers the rest):
 * no translations are available here, so the three languages are written together.
 */
export default function NotFound() {
    return (
        <html lang="fr">
            <body style={{ fontFamily: 'system-ui, sans-serif', textAlign: 'center', padding: '4rem 1rem' }}>
                <h1>Page introuvable · Page not found</h1>
                <p dir="rtl" lang="ar">
                    الصفحة غير موجودة
                </p>
                <p>
                    {/* A full page load on purpose: there is no app shell to navigate within. */}
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                    <a href="/">Retour à l’accueil · Back to home</a>
                </p>
            </body>
        </html>
    );
}
