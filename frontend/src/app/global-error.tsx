'use client';

/** Last resort, when the layout itself fails: no translations or styles are available here. */
export default function GlobalError({ retry }: Readonly<{ error: unknown; retry: () => void }>) {
    return (
        <html lang="fr">
            <body style={{ fontFamily: 'system-ui, sans-serif', textAlign: 'center', padding: '4rem 1rem' }}>
                <h2>Une erreur est survenue · Something went wrong</h2>
                <p dir="rtl" lang="ar">حدث خطأ</p>
                <button type="button" onClick={() => retry()} style={{ padding: '0.5rem 1rem', cursor: 'pointer' }}>
                    Réessayer · Retry
                </button>
            </body>
        </html>
    );
}
