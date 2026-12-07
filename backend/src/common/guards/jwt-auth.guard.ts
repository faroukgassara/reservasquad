import {
    CanActivate,
    ExecutionContext,
    Injectable,
    UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard, IAuthGuard } from '@nestjs/passport';
import { EJwtStrategy } from 'src/enum/common.enum';
import { IS_PUBLIC_KEY, STRATEGY_KEY } from '../decorator/public.decorator';

/**
 * A passport guard for exactly one kind of token. A failure while checking it (database down) is
 * passed on as a server error: answering 401 would make every client sign out.
 */
function guardFor(strategy: EJwtStrategy): IAuthGuard {
    class SingleStrategyGuard extends AuthGuard(strategy) {
        handleRequest<TUser>(err: unknown, user: TUser): TUser {
            if (err) throw err;
            if (!user) throw new UnauthorizedException('Unauthorized');
            return user;
        }
    }
    return new SingleStrategyGuard();
}

/**
 * Every route takes an access token, except those marked for the refresh token (refresh, logout).
 * Never both: only the access token is checked against the user's current state (token version,
 * deactivation, deletion), so a refresh token must not open ordinary routes. Passing a list of
 * strategies to AuthGuard would try each in turn and accept either.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
    private readonly accessGuard = guardFor(EJwtStrategy.accessToken);
    private readonly refreshGuard = guardFor(EJwtStrategy.refreshToken);

    constructor(private readonly reflector: Reflector) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const targets = [context.getHandler(), context.getClass()];
        if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) === true) return true;

        const strategy = this.reflector.getAllAndOverride<EJwtStrategy>(STRATEGY_KEY, targets);
        const guard = strategy === EJwtStrategy.refreshToken ? this.refreshGuard : this.accessGuard;
        return (await guard.canActivate(context)) as boolean;
    }
}
