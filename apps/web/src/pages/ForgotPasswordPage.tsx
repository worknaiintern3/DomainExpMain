import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { Button } from '@/components/common/Button';
import { forgotPasswordRequest, resetPasswordRequest } from '@/lib/api/auth';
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

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<'email' | 'sent' | 'done'>('email');
  const [showCodeForm, setShowCodeForm] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleRequestCode = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Please enter your registered email address.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      const res = await forgotPasswordRequest(cleanEmail);
      setEmail(cleanEmail);
      setInfo(res.message);
      setStep('sent');
    } catch (err) {
      setError(
        extractErrorMessage(err, 'Could not send reset code. Please check your email and try again.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      const res = await forgotPasswordRequest(email.trim().toLowerCase());
      setInfo(res.message || 'A new 6-digit code has been sent to your email.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to resend reset code. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setError('Please enter the 6-digit code sent to your email.');
      return;
    }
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
    setInfo(null);
    try {
      const res = await resetPasswordRequest({
        email: email.trim().toLowerCase(),
        code: cleanCode,
        newPassword,
      });
      setInfo(res.message);
      setStep('done');
    } catch (err) {
      setError(
        extractErrorMessage(err, 'Invalid or expired reset code. Please request a new one.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'done') {
    return (
      <AuthCard
        title="Password updated"
        subtitle="Your password has been reset successfully."
      >
        <div className="flex flex-col gap-5">
          {info && (
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-body-sm text-emerald-800">
              {info}
            </p>
          )}
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="h-12 w-full"
            onClick={() => navigate('/login', { replace: true })}
          >
            Back to Sign in
          </Button>
        </div>
      </AuthCard>
    );
  }

  if (step === 'sent') {
    return (
      <AuthCard
        title="Check your email"
        subtitle={`We sent a password reset link to ${email}.`}
      >
        <div className="flex flex-col gap-4">
          {info && (
            <p className="rounded-xl border border-[#65DCD5]/40 bg-[#65DCD5]/15 px-3.5 py-2.5 text-body-sm text-[#321E48]">
              {info}
            </p>
          )}
          <p className="text-body-sm text-[#43637E]">
            Open the email and click the <strong>Reset Password</strong> link to choose a new password. The link expires in 15 minutes.
          </p>

          {!showCodeForm ? (
            <button
              type="button"
              className="text-left text-caption-xs font-semibold text-primary underline-offset-4 hover:underline cursor-pointer"
              onClick={() => setShowCodeForm(true)}
            >
              Have a 6-digit code instead? Reset here
            </button>
          ) : (
            <form className="flex flex-col gap-3 rounded-xl border border-[#43637E]/20 bg-white/70 p-3.5" onSubmit={handleResetPassword}>
              <LabeledInput
                label="6-digit verification code"
                type="text"
                value={code}
                onChange={(val) => setCode(val.replace(/\D/g, '').slice(0, 6))}
                autoComplete="one-time-code"
              />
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
              <Button type="submit" variant="primary" size="lg" className="h-11 w-full" disabled={submitting}>
                {submitting ? 'Resetting password…' : 'Reset password'}
              </Button>
            </form>
          )}

          {!showCodeForm && error && (
            <p role="alert" className="text-body-sm text-error">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between pt-1 text-body-sm">
            <button
              type="button"
              className="font-semibold text-primary underline-offset-4 hover:underline cursor-pointer disabled:opacity-60"
              disabled={submitting}
              onClick={() => void handleResend()}
            >
              Resend link
            </button>
            <button
              type="button"
              className="font-medium text-[#43637E] hover:text-[#321E48] hover:underline cursor-pointer"
              onClick={() => {
                setStep('email');
                setShowCodeForm(false);
                setCode('');
                setError(null);
                setInfo(null);
              }}
            >
              Change email
            </button>
          </div>
          <p className="pt-1 text-center text-body-sm text-secondary">
            Remembered your password?{' '}
            <Link className="font-semibold text-primary underline-offset-4 hover:underline" to="/login">
              Sign in
            </Link>
          </p>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Forgot password?"
      subtitle="Enter your registered email and we'll send you a password reset link."
    >
      <form className="flex flex-col gap-5" onSubmit={handleRequestCode}>
        <LabeledInput
          label="Registered email"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
        />
        {error && (
          <p role="alert" className="text-body-sm text-error">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" className="h-12 w-full" disabled={submitting}>
          {submitting ? 'Sending reset link…' : 'Send reset link'}
        </Button>
        <p className="pt-2 text-center text-body-sm text-secondary">
          Remembered your password?{' '}
          <Link className="font-semibold text-primary underline-offset-4 hover:underline" to="/login">
            Back to Sign in
          </Link>
        </p>
      </form>
    </AuthCard>
  );
};

