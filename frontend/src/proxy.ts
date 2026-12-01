import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from 'next-auth/middleware';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';
import { homePathForRole, PublicRoutes, Routes } from './lib/routes';
import { getToken } from 'next-auth/jwt';
import { isRouteAllowed } from './lib/route-access';

const intlMiddleware = createMiddleware(routing);

function localizedLoginUrl(req: NextRequest, locale: string): URL {
  const path =
    locale === routing.defaultLocale ? Routes.Login : `/${locale}${Routes.Login}`;
  return new URL(path, req.url);
}

/** The student space has its own login; signed-out visitors of /espace/* must land there, not on the staff login. */
function localizedEspaceLoginUrl(req: NextRequest, locale: string): URL {
  const path =
    locale === routing.defaultLocale ? Routes.Espace.login : `/${locale}${Routes.Espace.login}`;
  return new URL(path, req.url);
}

function isEspacePath(pathWithoutLocale: string): boolean {
  return pathWithoutLocale === Routes.Espace.index || pathWithoutLocale.startsWith(`${Routes.Espace.index}/`);
}

function localizedHomeUrl(req: NextRequest, locale: string, role?: string): URL {
  const home = homePathForRole(role);
  const path =
    locale === routing.defaultLocale ? home : `/${locale}${home}`;
  return new URL(path, req.url);
}

const authMiddleware = withAuth(
  (req) => intlMiddleware(req),
  {
    callbacks: {
      authorized: ({ token }) => token != null,
    },
    pages: {
      signIn: '/login',
    },
  },
);

export default async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const localeMatch = pathname.match(`^/(${routing.locales.join('|')})(/.*)?$`);
  const locale = localeMatch?.[1] || routing.defaultLocale;
  const pathWithoutLocale = localeMatch?.[2] || pathname;

  const isHomePage =
    !pathWithoutLocale ||
    pathWithoutLocale === '/' ||
    pathWithoutLocale === `/${locale}`;
  const isActivatePath =
    pathWithoutLocale === '/activate' ||
    pathWithoutLocale.startsWith('/activate/');
  const isUnsubscribePath =
    pathWithoutLocale === '/newsletter/unsubscribe' ||
    pathWithoutLocale.startsWith('/newsletter/unsubscribe/');
  const isMenuPath = pathWithoutLocale === Routes.Menu || pathWithoutLocale.startsWith(`${Routes.Menu}/`);
  const isEspaceJoinPath =
    pathWithoutLocale === '/espace/join' || pathWithoutLocale.startsWith('/espace/join/');
  const isEspaceEnterPath =
    pathWithoutLocale === Routes.Espace.enter ||
    pathWithoutLocale.startsWith(`${Routes.Espace.enter}/`);
  const isPublicPage =
    isHomePage ||
    isActivatePath ||
    isUnsubscribePath ||
    isMenuPath ||
    isEspaceJoinPath ||
    isEspaceEnterPath ||
    PublicRoutes.some(
      (route) =>
        pathWithoutLocale === route || pathWithoutLocale.startsWith(route + '/'),
    );

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  const tokenUser = (token as { user?: { role?: string }; role?: string } | null) ?? null;
  const role = tokenUser?.user?.role ?? tokenUser?.role;

  if (isHomePage) {
    if (token) {
      return NextResponse.redirect(localizedHomeUrl(req, locale, role));
    }
    return NextResponse.redirect(localizedLoginUrl(req, locale));
  }

  if (isPublicPage) {
    // Menu / join / enter stay reachable while signed in (QR reception flow).
    if (
      token &&
      !isActivatePath &&
      !isUnsubscribePath &&
      !isMenuPath &&
      !isEspaceJoinPath &&
      !isEspaceEnterPath
    ) {
      return NextResponse.redirect(localizedHomeUrl(req, locale, role));
    }
    return intlMiddleware(req);
  }

  // Includes the installed app's start URL (/espace): after a logout it reopens on the student login.
  if (!token && isEspacePath(pathWithoutLocale)) {
    return NextResponse.redirect(localizedEspaceLoginUrl(req, locale));
  }

  if (token && (pathWithoutLocale === '/dashboard' || pathWithoutLocale.startsWith('/dashboard/'))) {
    return NextResponse.redirect(localizedHomeUrl(req, locale, role));
  }

  const authContext = { role };

  if (token && !isRouteAllowed(pathWithoutLocale, authContext)) {
    if (
      pathWithoutLocale.startsWith('/caisse') &&
      role !== 'PROFESSOR' &&
      role !== 'STUDENT'
    ) {
      const caisseHome = Routes.Pos.index;
      const target = locale === routing.defaultLocale ? caisseHome : `/${locale}${caisseHome}`;
      return NextResponse.redirect(new URL(target, req.url));
    }
    return NextResponse.redirect(localizedHomeUrl(req, locale, role));
  }

  // withAuth's type requires a fetch event; it is only forwarded to our wrapped middleware, which ignores it.
  return (authMiddleware as unknown as (request: NextRequest) => ReturnType<typeof authMiddleware>)(req);
}

export const config = {
  matcher: [
    '/((?!api|trpc|_next|_vercel|.*\\..*).*)',
    '/reset-password/:path*',
    '/(fr|en|ar)/reset-password/:path*',
    '/activate/:path*',
    '/(fr|en|ar)/activate/:path*',
  ],
};
