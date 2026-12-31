export class InvalidCredentialsError extends Error {
  readonly code = 'INVALID_CREDENTIALS';

  constructor() {
    super('Invalid email or password');
    this.name = 'InvalidCredentialsError';
  }
}

export class AccountSuspendedError extends Error {
  readonly code = 'ACCOUNT_SUSPENDED';

  constructor(reason?: string | null) {
    super(
      reason
        ? `Your account has been suspended: ${reason}`
        : 'Your account has been suspended. Please contact support.',
    );
    this.name = 'AccountSuspendedError';
  }
}

export class LoginPersistenceError extends Error {
  readonly code = 'LOGIN_PERSISTENCE_ERROR';

  constructor(message?: string) {
    super(message || 'Login could not be completed');
    this.name = 'LoginPersistenceError';
  }
}
