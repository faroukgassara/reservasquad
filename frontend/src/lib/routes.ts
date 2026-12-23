export const Routes = {
    Login: '/login',
    ForgotPassword: '/forgot-password',
    ResetPassword: '/reset-password',
    Activate: {
        show: (token: string) => `/activate/${token}`,
    },
    Home: '/',
    Launcher: '/home',
    Calendar: '/calendar',
    Rooms: {
        index: '/rooms',
    },
    Professors: {
        index: '/professors',
        show: (id: string) => `/professors/${id}`,
    },
    Reservations: {
        index: '/reservations',
        reports: '/reservations/reports',
    },
    DailyIncome: {
        index: '/daily-income',
    },
    Pos: {
        index: '/caisse',
        presence: '/caisse/presence',
        register: '/caisse/register',
        sessions: '/caisse/sessions',
        session: (id: string) => `/caisse/sessions/${id}`,
        products: '/caisse/products',
        product: (id: string) => `/caisse/products/${id}`,
        categories: '/caisse/categories',
        clients: '/caisse/clients',
        client: (id: string) => `/caisse/clients/${id}`,
        sales: '/caisse/sales',
        sale: (id: string) => `/caisse/sales/${id}`,
        invoices: '/caisse/invoices',
        invoice: (id: string) => `/caisse/invoices/${id}`,
        subscriptions: '/caisse/subscriptions',
        subscription: (id: string) => `/caisse/subscriptions/${id}`,
        newSubscriptionFor: (clientId: string) => `/caisse/subscriptions/new?client=${clientId}`,
        analytics: '/caisse/analytics',
    },
    Users: {
        index: '/users',
    },
    TeacherSpace: {
        index: '/teacher-space',
        show: (id: string) => `/teacher-space/${id}`,
    },
    StudentSpace: {
        index: '/student-space',
        stories: '/student-space/stories',
        show: (id: string) => `/student-space/${id}`,
    },
    /** Audit log and recycle bin, as two tabs. */
    History: {
        index: '/history',
    },
    AuditLog: {
        index: '/audit-log',
    },
    Feedback: {
        index: '/feedback',
    },
    RecycleBin: {
        index: '/recycle-bin',
    },
    Settings: {
        index: '/settings',
        /** Répartition / Caisse / Présences: sections of the settings page itself. */
        section: (tab: 'allocation' | 'caisse' | 'presence' | 'wheel' | 'hours') => `/settings?tab=${tab}`,
        /** Push notifications (formerly « Annonces »). */
        notifications: '/settings/notifications',
        /** Pop-up messages in the student app (formerly « Messages »). */
        announcements: '/settings/annonces',
        newsletters: '/settings/newsletters',
        newsletter: (id: string) => `/settings/newsletters/${id}`,
        /** People who asked to come, from the public page. */
        visits: '/settings/visits',
    },
    Portal: {
        index: '/portal',
        book: '/portal/book',
        history: '/portal/history',
    },
    Espace: {
        index: '/espace',
        enter: '/espace/enter',
        /** Poster for the till; under « enter » so it opens without signing in. */
        reviewPoster: '/espace/enter/print/avis',
        classement: '/espace/classement',
        buvette: '/espace/buvette',
        rooms: '/espace/rooms',
        games: '/espace/games',
        wheel: '/espace/wheel',
        /** All of my own stories, ended ones included. */
        stories: '/espace/stories',
        messages: '/espace/messages',
        conversation: (id: string) => `/espace/messages/${id}`,
        game: (slug: string) => `/espace/games/${slug}`,
        profil: '/espace/profil',
        signaler: '/espace/signaler',
        credit: '/espace/credit',
        parrainage: '/espace/parrainage',
        infos: '/espace/infos',
        login: '/espace/login',
        register: '/espace/register',
        join: (token: string) => `/espace/join/${token}`,
    },
    /** Public café menu, opened from the QR code — no login needed. */
    Menu: '/menu',
    /** Public first-visit page: the place, the prices and a visit request — no login needed. */
    Visit: {
        index: '/visite',
        profile: (slug: string) => `/visite/${slug}`,
    },
} as const;

/** Staff land on the module launcher; professors / students land on their spaces. */
export function homePathForRole(role?: string | null): string {
    if (role === 'PROFESSOR') return Routes.Portal.index;
    if (role === 'STUDENT') return Routes.Espace.index;
    return Routes.Launcher;
}

/** Says which login this browser uses, so "/" can bring a signed-out person back to it. */
export const SPACE_COOKIE = 'bs_space';
type Space = 'student' | 'team';

export function spaceOfRole(role?: string | null): Space | null {
    if (!role) return null;
    return role === 'STUDENT' ? 'student' : 'team';
}

/** "/" for a signed-out browser: its own login if it already had an account, otherwise who we are. */
export function signedOutHome(space: string | undefined): string {
    if (space === 'student') return Routes.Espace.login;
    return space === 'team' ? Routes.Login : Routes.Visit.index;
}

export const PublicRoutes = [
    Routes.Login,
    Routes.ForgotPassword,
    Routes.ResetPassword,
    Routes.Espace.enter,
    Routes.Espace.login,
    Routes.Espace.register,
    '/espace/join',
    '/newsletter/unsubscribe',
] as const;

/** Only allow same-origin relative paths under /espace/enter (entrance QR return). */
export function safeEspaceEnterCallback(callbackUrl: string | null | undefined): string | null {
    const url = callbackUrl?.trim();
    if (!url || !url.startsWith('/') || url.startsWith('//')) return null;
    if (url === Routes.Espace.enter || url.startsWith(`${Routes.Espace.enter}/`)) return url;
    return null;
}
