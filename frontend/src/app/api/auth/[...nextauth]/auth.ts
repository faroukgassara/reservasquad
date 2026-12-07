import { Routes } from '@/lib/routes';
import { Api } from '@/common/StandardApi/api';
import CredentialsProvider from 'next-auth/providers/credentials';
import type { Session, User } from 'next-auth';
import type { JWT } from 'next-auth/jwt';

const api = new Api(process.env.NEXT_PUBLIC_API_URL);

const SESSION_MAX_AGE_SECONDS = 10 * 365 * 24 * 60 * 60; // ~10 years
/**
 * The long cookie above exists for students only. Staff sessions (shared till and admin PCs)
 * keep the previous behaviour: they end after 30 days without activity.
 */
const STAFF_IDLE_TIMEOUT_SECONDS = 30 * 24 * 60 * 60;

function stripTokenFields(source: Record<string, unknown>) {
    const {
        access_token: _accessToken,
        refresh_token: _refreshToken,
        expires_at: _expiresAt,
        expires_in: _expiresIn,
        refresh_expires_in: _refreshExpiresIn,
        password: _password,
        ...safeUser
    } = source;
    void _accessToken;
    void _refreshToken;
    void _expiresAt;
    void _expiresIn;
    void _refreshExpiresIn;
    void _password;
    return safeUser;
}

export const authOptions = {
    secret: process.env.NEXTAUTH_SECRET,
    session: {
        strategy: 'jwt' as const,
        // Students keep long-lived API tokens; cookie must outlive them until logout.
        maxAge: SESSION_MAX_AGE_SECONDS,
    },
    jwt: {
        maxAge: SESSION_MAX_AGE_SECONDS,
    },
    providers: [
        CredentialsProvider({
            name: 'Credentials',
            credentials: {
                email: { label: 'Email', type: 'email' },
                password: { label: 'Password', type: 'password' },
            },
            async authorize(credentials) {
                try {
                    const apiRes = await api.post(
                        '/auth/login',
                        {
                            email: credentials?.email,
                            password: credentials?.password,
                        },
                        {
                            'Content-Type': 'application/json',
                        },
                    );

                    const data = apiRes.data;

                    if (apiRes.status >= 200 && apiRes.status < 300 && data.data) {
                        return {
                            ...data.data,
                            expires_at: Math.floor(Date.now() / 1000) + (data.data.expires_in || 0),
                        };
                    }
                    return null;
                } catch (error) {
                    console.error('Login error:', error);
                    return null;
                }
            },
        }),
    ],
    pages: {
        signIn: Routes.Login,
    },
    events: {
        async signOut({ token }: { token: JWT }) {
            const refreshToken = token?.refreshToken;
            if (!refreshToken) return;

            try {
                await api.post(
                    '/auth/logout',
                    {},
                    {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${refreshToken}`,
                    },
                );
            } catch (error) {
                console.error('Logout API error:', error);
            }
        },
    },
    callbacks: {
        async jwt({ token, user }: { token: JWT; user?: User }) {
            const now = Math.floor(Date.now() / 1000);
            if (user) {
                const safeUser = stripTokenFields(user as unknown as Record<string, unknown>);
                return {
                    accessToken: user.access_token,
                    refreshToken: user.refresh_token,
                    expiresAt: user.expires_at,
                    user: safeUser,
                    lastActiveAt: now,
                };
            }

            const role = (token.user as { role?: string } | undefined)?.role;
            if (
                role !== 'STUDENT' &&
                token.lastActiveAt !== undefined &&
                now - token.lastActiveAt > STAFF_IDLE_TIMEOUT_SECONDS
            ) {
                // AuthSessionListener signs the user out on this error.
                return { ...token, error: 'RefreshAccessTokenError' as const };
            }
            token = { ...token, lastActiveAt: now };

            // Still valid — keep the session as-is (no forced refresh).
            if (token.expiresAt !== undefined && Date.now() / 1000 < token.expiresAt - 60) {
                return token;
            }

            return refreshAccessToken(token);
        },
        async session({ session, token }: { session: Session; token: JWT }) {
            if (token) {
                session.user = token.user as Session['user'];
                session.accessToken = token.accessToken;
                session.error = token.error;
                session.refreshPending = token.refreshPending;
            }
            return session;
        },
    },
};

/**
 * Only the backend saying no (401/403) ends the session. A network error, a 5xx or a restart
 * keeps it, marked as pending, and the next read tries again: a redeploy must not sign out a till.
 */
async function refreshAccessToken(token: JWT) {
    if (!token.refreshToken) {
        return { ...token, error: 'RefreshAccessTokenError' as const };
    }

    try {
        const apiRes = await api.post(
            '/auth/refresh-token',
            {},
            {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token.refreshToken}`,
            },
            undefined,
            false,
            undefined,
            { skipAuthRetry: true },
        );

        if (apiRes.status === 401 || apiRes.status === 403) {
            return { ...token, refreshPending: false, error: 'RefreshAccessTokenError' as const };
        }

        const data = apiRes.data;

        if (!(apiRes.status >= 200 && apiRes.status < 300) || !data?.data) {
            throw new Error(`Refresh answered HTTP ${apiRes.status}`);
        }

        const payload = data.data as Record<string, unknown>;
        const accessToken = (payload.access_token as string | undefined) || token.accessToken;
        const refreshToken = (payload.refresh_token as string | undefined) || token.refreshToken;
        const expiresIn = Number(payload.expires_in) || 24 * 60 * 60;
        const safeUser = stripTokenFields(payload);

        return {
            ...token,
            accessToken,
            refreshToken,
            expiresAt: Math.floor(Date.now() / 1000) + expiresIn,
            user: Object.keys(safeUser).length > 0 ? { ...token.user, ...safeUser } : token.user,
            error: undefined,
            refreshPending: false,
        };
    } catch (error) {
        console.error('Refresh token unavailable, keeping the session:', error);
        return { ...token, refreshPending: true };
    }
}
