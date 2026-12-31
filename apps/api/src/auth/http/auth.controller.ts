import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import type { z } from 'zod';

import {
  AccountService,
  InvalidCurrentPasswordError,
  LastLoginMethodError,
  PasswordAlreadySetError,
  PasswordNotSetError,
} from '../account';
import {
  AuthenticatedIdentityNotFoundError,
  IdentityService,
} from '../identity';
import { AccountSuspendedError, InvalidCredentialsError } from '../login';
import {
  GoogleAccountAlreadyConnectedError,
  GoogleAccountEmailConflictError,
  GoogleAuthenticationFailedError,
  GoogleIdentityAlreadyLinkedError,
  GoogleOAuthService,
} from '../oauth';
import {
  RegistrationEmailConflictError,
  RegistrationService,
} from '../registration';
import { AuthenticationService } from '../runtime';
import {
  InvalidRefreshTokenError,
  LogoutService,
} from '../session';
import { AccessTokenGuard } from './access-token.guard';
import type { AuthenticatedRequest } from './auth-request';
import {
  InvalidResetCodeError,
  PasswordResetService,
} from '../password-reset/password-reset.service';
import {
  AddPasswordRequestSchema,
  ChangePasswordRequestSchema,
  ForgotPasswordRequestSchema,
  GoogleLinkStartRequestSchema,
  GoogleOAuthCallbackRequestSchema,
  GoogleOAuthStartRequestSchema,
  LoginRequestSchema,
  RefreshRequestSchema,
  RegisterRequestSchema,
  ResetPasswordRequestSchema,
} from './auth-input.schemas';

function parseRequest<T>(
  schema: z.ZodType<T>,
  input: unknown,
  failureMessage: string,
): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException(failureMessage);
  }

  return result.data;
}

function getPrincipal(request: AuthenticatedRequest) {
  if (!request.authPrincipal) {
    throw new UnauthorizedException('Authentication required');
  }

  return request.authPrincipal;
}

function toPublicUser(user: {
  readonly createdAt: Date;
  readonly displayName: string | null;
  readonly email: string;
  readonly id: string;
  readonly platformRole?: string;
  readonly updatedAt: Date;
}) {
  return {
    createdAt: user.createdAt,
    displayName: user.displayName,
    email: user.email,
    id: user.id,
    platformRole: (user.platformRole || 'USER').toUpperCase(),
    updatedAt: user.updatedAt,
  };
}

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(RegistrationService)
    private readonly registrationService: RegistrationService,
    @Inject(AuthenticationService)
    private readonly authenticationService: AuthenticationService,
    @Inject(LogoutService)
    private readonly logoutService: LogoutService,
    @Inject(IdentityService)
    private readonly identityService: IdentityService,
    @Inject(GoogleOAuthService)
    private readonly googleOAuthService: GoogleOAuthService,
    @Inject(AccountService)
    private readonly accountService: AccountService,
    @Inject(PasswordResetService)
    private readonly passwordResetService: PasswordResetService,
  ) {}

  @Post('register')
  async register(@Body() body: unknown) {
    const input = parseRequest(
      RegisterRequestSchema,
      body,
      'Invalid registration request',
    );

    try {
      const user = await this.registrationService.register({
        ...(input.displayName === undefined
          ? {}
          : { displayName: input.displayName }),
        email: input.email,
        password: input.password,
      });
      return { user: toPublicUser(user) };
    } catch (error) {
      if (error instanceof RegistrationEmailConflictError) {
        throw new ConflictException('Email is unavailable');
      }

      throw error;
    }
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: unknown) {
    const input = parseRequest(LoginRequestSchema, body, 'Invalid login request');

    try {
      const result = await this.authenticationService.login(input);
      return {
        accessToken: result.accessToken,
        accessTokenExpiresAt: result.accessTokenExpiresAt,
        refreshToken: result.refreshToken,
        session: result.session,
        user: toPublicUser(result.user),
      };
    } catch (error) {
      if (error instanceof AccountSuspendedError) {
        throw new ForbiddenException(error.message);
      }
      if (error instanceof InvalidCredentialsError) {
        throw new UnauthorizedException('Invalid email or password');
      }

      throw error;
    }
  }

  @Post('google/start')
  @HttpCode(200)
  async googleStart(@Body() body: unknown) {
    parseRequest(GoogleOAuthStartRequestSchema, body, 'Invalid request');
    return await this.googleOAuthService.startLogin();
  }

  @Post('google/callback')
  @HttpCode(200)
  async googleCallback(@Body() body: unknown) {
    const input = parseRequest(
      GoogleOAuthCallbackRequestSchema,
      body,
      'Invalid Google callback request',
    );

    try {
      const result = await this.googleOAuthService.completeCallback(
        input.code,
        input.state,
      );
      return {
        accessToken: result.accessToken,
        accessTokenExpiresAt: result.accessTokenExpiresAt,
        refreshToken: result.refreshToken,
        session: result.session,
        user: toPublicUser(result.user),
      };
    } catch (error) {
      if (error instanceof AccountSuspendedError) {
        throw new ForbiddenException(error.message);
      }
      if (error instanceof GoogleAccountEmailConflictError) {
        // Exact locked copy (multi-login delta) -- this is the `detail`
        // field the frontend renders verbatim. Now that Connect Google
        // exists, the copy points the user at it, but this endpoint itself
        // still never auto-links -- email is never authorization.
        throw new ConflictException(
          'An account with this email already exists. Sign in with your password, then connect Google from Security settings.',
        );
      }
      if (error instanceof GoogleAuthenticationFailedError) {
        throw new UnauthorizedException('Authentication failed');
      }

      throw error;
    }
  }

  @Post('google/mobile/start')
  @HttpCode(200)
  async googleMobileStart(
    @Body() body: { mobileRedirectUri?: string },
    @Req() req: AuthenticatedRequest,
  ) {
    const mobileRedirectUri =
      typeof body?.mobileRedirectUri === 'string' ? body.mobileRedirectUri.trim() : '';
    if (!mobileRedirectUri) {
      throw new BadRequestException('mobileRedirectUri is required');
    }

    const configuredCallback = process.env.GOOGLE_OAUTH_MOBILE_REDIRECT_URI?.trim();
    const rawProto = (req.headers['x-forwarded-proto'] as string) || 'http';
    const proto = (rawProto.split(',')[0] || 'http').trim();
    const rawHost =
      (req.headers['x-forwarded-host'] as string) ||
      (req.headers['host'] as string) ||
      'localhost:4000';
    const host = (rawHost.split(',')[0] || 'localhost:4000').trim();
    const backendCallbackUrl =
      configuredCallback || `${proto}://${host}/api/v1/auth/google/mobile-callback`;

    try {
      return await this.googleOAuthService.startMobileLogin(
        mobileRedirectUri,
        backendCallbackUrl,
      );
    } catch (error) {
      if (error instanceof GoogleAuthenticationFailedError) {
        throw new BadRequestException('Invalid mobile redirect URI');
      }
      throw error;
    }
  }

  @Get('google/mobile-callback')
  async googleMobileCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Res() reply: FastifyReply,
  ) {
    const appendParam = (baseUrl: string, key: string, value: string) => {
      const sep = baseUrl.includes('?') ? '&' : '?';
      return `${baseUrl}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
    };

    if (oauthError) {
      const redirectBase = state
        ? await this.googleOAuthService.consumeMobileRedirectOnCancel(state)
        : null;
      if (redirectBase) {
        return reply.code(302).redirect(appendParam(redirectBase, 'error', oauthError));
      }
      return reply.code(400).type('text/html').send('<h3>Google Sign-In was cancelled.</h3>');
    }

    if (!code || !state) {
      return reply.code(400).type('text/html').send('<h3>Missing Google OAuth code or state.</h3>');
    }

    try {
      const { mobileRedirectUri, exchangeCode } =
        await this.googleOAuthService.completeMobileCallback(code, state);
      return reply
        .code(302)
        .redirect(appendParam(mobileRedirectUri, 'exchangeCode', exchangeCode));
    } catch (error: any) {
      const redirectBase = error?.mobileRedirectUri as string | undefined;
      const errCode =
        error instanceof AccountSuspendedError
          ? 'account_suspended'
          : error instanceof GoogleAccountEmailConflictError
          ? 'email_exists'
          : 'auth_failed';
      if (redirectBase) {
        return reply.code(302).redirect(appendParam(redirectBase, 'error', errCode));
      }
      return reply.code(401).type('text/html').send('<h3>Google authentication failed.</h3>');
    }
  }

  @Post('google/mobile/exchange')
  @HttpCode(200)
  async googleMobileExchange(@Body() body: { exchangeCode?: string }) {
    const exchangeCode =
      typeof body?.exchangeCode === 'string' ? body.exchangeCode.trim() : '';
    if (!exchangeCode) {
      throw new BadRequestException('exchangeCode is required');
    }

    try {
      const result = await this.googleOAuthService.exchangeMobileCode(exchangeCode);
      return {
        accessToken: result.accessToken,
        accessTokenExpiresAt: result.accessTokenExpiresAt,
        refreshToken: result.refreshToken,
        session: result.session,
        user: toPublicUser(result.user),
      };
    } catch (error) {
      if (error instanceof GoogleAuthenticationFailedError) {
        throw new UnauthorizedException('Invalid or expired Google sign-in code');
      }
      throw error;
    }
  }

  @Get('login-methods')
  @UseGuards(AccessTokenGuard)
  async loginMethods(@Req() request: AuthenticatedRequest) {
    return await this.accountService.getLoginMethods(
      getPrincipal(request).userId,
    );
  }

  @Post('password/add')
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  async addPassword(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const input = parseRequest(
      AddPasswordRequestSchema,
      body,
      'Invalid password request',
    );
    const userId = getPrincipal(request).userId;

    try {
      await this.accountService.addPassword(userId, input.password);
    } catch (error) {
      if (error instanceof PasswordAlreadySetError) {
        throw new ConflictException(
          'A password is already set for this account',
        );
      }

      throw error;
    }

    return await this.accountService.getLoginMethods(userId);
  }

  @Post('forgot-password')
  @HttpCode(200)
  async forgotPassword(
    @Body() body: unknown,
    @Req() request: AuthenticatedRequest,
  ) {
    const input = parseRequest(
      ForgotPasswordRequestSchema,
      body,
      'Please enter a valid registered email address.',
    );
    const originHeader =
      typeof request.headers?.origin === 'string'
        ? request.headers.origin
        : undefined;

    return await this.passwordResetService.requestReset(
      input.email,
      originHeader,
      input.client ?? 'web',
    );
  }

  @Post('reset-password')
  @HttpCode(200)
  async resetPassword(@Body() body: unknown) {
    const input = parseRequest(
      ResetPasswordRequestSchema,
      body,
      'Invalid reset request. Use the link or 6-digit code from your email and a password of at least 8 characters.',
    );

    try {
      return await this.passwordResetService.resetPassword({
        email: input.email,
        ...(input.code ? { code: input.code } : {}),
        ...(input.token ? { token: input.token } : {}),
        newPassword: input.newPassword,
      });
    } catch (error) {
      if (error instanceof InvalidResetCodeError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Post('change-password')
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  async changePassword(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const input = parseRequest(
      ChangePasswordRequestSchema,
      body,
      'Invalid password change request. New password must be at least 8 characters.',
    );
    if (input.currentPassword === input.newPassword) {
      throw new BadRequestException(
        'New password cannot be the same as your current password.',
      );
    }

    const userId = getPrincipal(request).userId;
    try {
      await this.accountService.changePassword(
        userId,
        input.currentPassword,
        input.newPassword,
      );
      return { success: true, message: 'Password updated successfully.' };
    } catch (error) {
      if (error instanceof InvalidCurrentPasswordError) {
        throw new UnauthorizedException('Current password is incorrect.');
      }
      if (error instanceof PasswordNotSetError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Post('google/link/start')
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  async googleLinkStart(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    parseRequest(GoogleLinkStartRequestSchema, body, 'Invalid request');
    return await this.googleOAuthService.startLink(
      getPrincipal(request).userId,
    );
  }

  @Post('google/link/callback')
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  async googleLinkCallback(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const input = parseRequest(
      GoogleOAuthCallbackRequestSchema,
      body,
      'Invalid Google callback request',
    );

    try {
      return await this.googleOAuthService.completeLinkCallback(
        getPrincipal(request).userId,
        input.code,
        input.state,
      );
    } catch (error) {
      if (error instanceof GoogleIdentityAlreadyLinkedError) {
        throw new ConflictException(
          'This Google account is already connected to a different account',
        );
      }
      if (error instanceof GoogleAccountAlreadyConnectedError) {
        throw new ConflictException(
          'A different Google account is already connected. Disconnect it before connecting a new one.',
        );
      }
      if (error instanceof GoogleAuthenticationFailedError) {
        throw new UnauthorizedException('Authentication failed');
      }

      throw error;
    }
  }

  @Delete('google/link')
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  async unlinkGoogle(@Req() request: AuthenticatedRequest) {
    const userId = getPrincipal(request).userId;

    try {
      await this.accountService.unlinkGoogle(userId);
    } catch (error) {
      if (error instanceof LastLoginMethodError) {
        throw new ConflictException(
          'Add a password before disconnecting Google, so you always have a way to sign in',
        );
      }

      throw error;
    }

    return await this.accountService.getLoginMethods(userId);
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() body: unknown) {
    const input = parseRequest(
      RefreshRequestSchema,
      body,
      'Invalid refresh request',
    );

    try {
      return await this.authenticationService.refresh(input.refreshToken);
    } catch (error) {
      if (error instanceof InvalidRefreshTokenError) {
        throw new UnauthorizedException('Authentication failed');
      }

      throw error;
    }
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(AccessTokenGuard)
  async logout(@Req() request: AuthenticatedRequest): Promise<void> {
    await this.logoutService.logout(getPrincipal(request));
  }

  @Get('me')
  @UseGuards(AccessTokenGuard)
  async me(@Req() request: AuthenticatedRequest) {
    try {
      const user = await this.identityService.getAuthenticatedUser(
        getPrincipal(request).userId,
      );
      return { user: toPublicUser(user) };
    } catch (error) {
      if (error instanceof AuthenticatedIdentityNotFoundError) {
        throw new UnauthorizedException('Authentication failed');
      }

      throw error;
    }
  }

  @Delete('account')
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  async deleteAccount(@Req() request: AuthenticatedRequest) {
    const userId = getPrincipal(request).userId;
    await this.accountService.deleteAccount(userId);
    return {
      success: true,
      message: 'Account and associated resources deleted successfully.',
    };
  }

  @Post('delete-account')
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  async postDeleteAccount(@Req() request: AuthenticatedRequest) {
    const userId = getPrincipal(request).userId;
    await this.accountService.deleteAccount(userId);
    return {
      success: true,
      message: 'Account and associated resources deleted successfully.',
    };
  }
}

