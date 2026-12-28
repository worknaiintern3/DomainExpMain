import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { Button } from '@/components/common/Button';
import { resetPasswordRequest } from '@/lib/api/auth';
import { AuthCard, LabeledInput } from './LoginPage';

function extractErrorMessage(err: unknown, fallback: string): string {
  if (
    err &&
    typeof err === 'object' &&
    'detail' in err &&
    typeof (err as { detail: unknown }).detail === 'string'
  ) {
    return (err as { detail: string }).detail;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';
  const email = searchParams.get('email')?.trim().toLowerCase() || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await resetPasswordRequest({ email, token, newPassword });
      setDoneMessage(res.message);
    } catch (err) {
      setError(
        extractErrorMessage(
          err,
          'This reset link is invalid or has expired. Please request a new one.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!token || !email) {
    return (
      <AuthCard
        title="Invalid reset link"
        subtitle="This password reset link is missing required details or has expired."
      >
        <div className="flex flex-col gap-4">
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="h-12 w-full"
            onClick={() => navigate('/forgot-password', { replace: true })}
          >
            Request a new reset link
          </Button>
          <p className="text-center text-body-sm text-secondary">
            <Link className="font-semibold text-primary underline-offset-4 hover:underline" to="/login">
              Back to Sign in
            </Link>
          </p>
        </div>
      </AuthCard>
    );
  }

  if (doneMessage) {
    return (
      <AuthCard
        title="Password updated"
        subtitle="Your password has been reset successfully."
      >
        <div className="flex flex-col gap-5">
          <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-body-sm text-emerald-800">
            {doneMessage}
          </p>
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="h-12 w-full"
            onClick={() => navigate('/login', { replace: true })}
          >
            Sign in with new password
          </Button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Set a new password"
      subtitle={`Create a new password for ${email}.`}
    >
      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <LabeledInput
          label="New password"
          type="password"
          value={newPassword}
          onChange={setNewPassword}
          minLength={8}
          autoComplete="new-password"
        />
        <LabeledInput
          label="Confirm new password"
          type="password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          minLength={8}
          autoComplete="new-password"
        />
        {error && (
          <p role="alert" className="text-body-sm text-error">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" className="h-12 w-full" disabled={submitting}>
          {submitting ? 'Updating password…' : 'Update password'}
        </Button>
        <p className="pt-1 text-center text-body-sm text-secondary">
          Link expired?{' '}
          <Link className="font-semibold text-primary underline-offset-4 hover:underline" to="/forgot-password">
            Request a new link
          </Link>
        </p>
      </form>
    </AuthCard>
  );
};

