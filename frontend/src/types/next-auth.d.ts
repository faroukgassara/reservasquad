import 'next-auth';

interface AuthSessionUser {
    id?: string;
    email?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    status?: string;
    role?: string;
    creditClientId?: string | null;
    professorId?: string | null;
    tokenVersion?: number;
    imageUrl?: string | null;
    createdAt?: string | Date;
    updatedAt?: string | Date;
    archivedAt?: string | Date | null;
    deletedAt?: string | Date | null;
}

declare module 'next-auth' {
    interface Session {
        user: AuthSessionUser;
        accessToken?: string;
        error?: string;
        /** The last token refresh could not reach the server; it will be tried again. */
        refreshPending?: boolean;
    }

    interface User extends AuthSessionUser {
        access_token?: string;
        refresh_token?: string;
        expires_at?: number;
        expires_in?: number;
        refresh_expires_in?: number;
    }
}

declare module 'next-auth/jwt' {
    interface JWT {
        accessToken?: string;
        refreshToken?: string;
        expiresAt?: number;
        user?: AuthSessionUser;
        error?: string;
        refreshPending?: boolean;
        /** Unix seconds of the last session read; staff sessions end after 30 idle days. */
        lastActiveAt?: number;
    }
}
