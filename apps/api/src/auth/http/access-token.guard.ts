import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';

import { DatabaseService } from '../../database/database.service';
import { AccessTokenService } from '../access-token';
import type { AuthenticatedRequest } from './auth-request';

const BEARER_CREDENTIAL_PATTERN = /^Bearer ([^\s]+)$/iu;

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    @Inject(AccessTokenService)
    private readonly accessTokenService: AccessTokenService,
    @Optional()
    @Inject(DatabaseService)
    private readonly databaseService?: DatabaseService,
  ) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const match =
      typeof authorization === 'string'
        ? BEARER_CREDENTIAL_PATTERN.exec(authorization)
        : undefined;
    const token = match?.[1];

    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    let principal;
    try {
      principal = this.accessTokenService.verify(token);
    } catch {
      throw new UnauthorizedException('Authentication required');
    }

    const cols = this.databaseService?.collections;
    if (!cols) {
      request.authPrincipal = principal;
      return true;
    }

    return this.verifyActiveSessionAndAccount(cols, principal, request);
  }

  private async verifyActiveSessionAndAccount(
    cols: NonNullable<DatabaseService['collections']>,
    principal: NonNullable<AuthenticatedRequest['authPrincipal']>,
    request: AuthenticatedRequest,
  ): Promise<boolean> {
    const [user, session] = await Promise.all([
      cols.users
        ? cols.users
            .findOne({ id: principal.userId } as any, {
              projection: { isSuspended: 1, suspendReason: 1 },
            })
            .catch(() => null)
        : null,
      cols.sessions
        ? cols.sessions
            .findOne({ id: principal.sessionId } as any, {
              projection: { revokedAt: 1 },
            })
            .catch(() => null)
        : null,
    ]);

    if ((user as any)?.isSuspended === true) {
      const reason = (user as any)?.suspendReason;
      throw new ForbiddenException(
        reason
          ? `Your account has been suspended: ${reason}`
          : 'Your account has been suspended. Please contact support.',
      );
    }

    if (session && (session as any).revokedAt) {
      throw new UnauthorizedException('Session has been revoked');
    }

    request.authPrincipal = principal;
    return true;
  }
}
