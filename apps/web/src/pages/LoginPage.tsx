import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { Button } from '@/components/common/Button';
import { DomainAnimatedBackground } from '@/components/auth/DomainAnimatedBackground';
import { DomainHudAnimation } from '@/components/auth/DomainHudAnimation';
import { useAuth } from '@/auth/AuthContext';

export const LoginPage: React.FC = () => {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await auth.login({ email, password, rememberMe });
      const state = location.state as { from?: string } | null;
      navigate(state?.from ?? '/overview', { replace: true });
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 429) {
        const detail = (err as { detail?: string }).detail;
        setMessage(detail || 'Too many requests. Please wait a moment before trying again.');
      } else if (err && typeof err === 'object' && 'detail' in err && typeof (err as { detail: unknown }).detail === 'string') {
        setMessage((err as { detail: string }).detail);
      } else {
        setMessage('Sign-in failed. Check your email and password.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  /* Temporarily disabled: Sign in with Google
  const signInWithGoogle = async () => {
    setMessage(null);
    setGoogleSubmitting(true);
    try {
      // On success this navigates the whole page away to Google, so
      // `setGoogleSubmitting(false)` never needs to run in that case.
      await auth.startGoogleLogin(rememberMe);
    } catch {
      setMessage('Could not start Google sign-in. Please try again.');
      setGoogleSubmitting(false);
    }
  };
  */

  return (
    <AuthCard title="Welcome back" subtitle="Sign in to pick up where you left off.">
      <form className="flex flex-col gap-5" onSubmit={submit}>
        <LabeledInput label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
        <LabeledInput label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
        <div className="-mt-3 flex justify-end">
          <Link
            to="/forgot-password"
            className="text-caption-xs font-semibold text-primary underline-offset-4 hover:underline focus-visible:underline"
          >
            Forgot password?
          </Link>
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-body-sm text-on-surface">
          <input
            className="mt-0.5 h-4 w-4 shrink-0 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            checked={rememberMe}
            onChange={(event) => setRememberMe(event.target.checked)}
            type="checkbox"
          />
          <span>
            <span className="font-semibold">Remember me on this device</span>
            <span className="mt-0.5 block text-caption-xs font-normal text-secondary">Stay signed in when you reopen your browser.</span>
          </span>
        </label>
        {(message ?? auth.error) && <p role="alert" className="text-body-sm text-error">{message ?? auth.error}</p>}
        <Button type="submit" variant="primary" size="lg" className="h-12 w-full" disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </Button>
        {/* Temporarily disabled: Sign in with Google
        <div className="flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-outline-variant" />
          <span className="text-caption-xs text-secondary">OR</span>
          <span className="h-px flex-1 bg-outline-variant" />
        </div>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="h-12 w-full"
          disabled={googleSubmitting || submitting}
          onClick={() => void signInWithGoogle()}
        >
          {googleSubmitting ? 'Redirecting…' : 'Sign in with Google'}
        </Button>
        */}
        <p className="pt-2 text-center text-body-sm text-secondary">
          New to DomainExpert? <Link className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:underline" to="/register">Create an account</Link>
        </p>
      </form>
    </AuthCard>
  );
};

export const AuthCard: React.FC<React.PropsWithChildren<{ title: string; subtitle: string }>> = ({ children, subtitle, title }) => {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const landingUrl = env?.['VITE_LANDING_URL']?.trim() || '/';

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#321E48] px-4 py-6 sm:px-8 sm:py-10">
      <DomainAnimatedBackground />
      <section
        className="relative z-10 grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[#65DCD5]/35 bg-[#321E48]/25 shadow-[0_28px_80px_-15px_rgba(10,5,20,0.65)] backdrop-blur-md lg:grid-cols-[0.9fr_1.1fr]"
        aria-labelledby="auth-title"
      >
        <div className="relative hidden min-h-[490px] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#321E48]/60 via-[#3b2955]/55 to-[#43637E]/55 px-8 py-8 text-[#D9FFF4] backdrop-blur-sm lg:flex">
          <div aria-hidden="true" className="absolute -right-28 -top-24 h-64 w-64 rounded-full border border-[#65DCD5]/25 bg-[#65DCD5]/10 blur-xl" />
          <div aria-hidden="true" className="absolute -bottom-28 -left-28 h-72 w-72 rounded-full border border-[#D9FFF4]/20 bg-[#D9FFF4]/10 blur-xl" />
          <a href={landingUrl} className="relative z-10 inline-flex w-fit items-center gap-2.5 rounded-lg text-base font-bold tracking-tight text-[#D9FFF4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#65DCD5]">
            <img src="/logo.png" alt="DomainExpert" className="h-8 w-8 rounded-xl object-cover shadow-micro border border-[#65DCD5]/40" />
            DomainExpert
          </a>
          <div className="relative z-10">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#65DCD5]/40 bg-[#65DCD5]/15 px-3 py-1 text-[11px] font-bold tracking-wide text-[#D9FFF4]">
              <span className="h-2 w-2 rounded-full bg-[#65DCD5] animate-pulse" /> LIVE DOMAIN COMMAND
            </p>
            <h2 className="max-w-xs text-3xl font-bold leading-tight tracking-tight text-[#D9FFF4]">
              Every domain and server, in one clear view.
            </h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#D9FFF4]/80">
              Monitor renewals, SSL certificates, DNS records, and live servers in real time.
            </p>
            <DomainHudAnimation />
          </div>
          <p className="relative z-10 text-caption-xs text-[#65DCD5]/90">Unified domain &amp; infrastructure intelligence.</p>
        </div>
        <div className="flex min-w-0 flex-col bg-gradient-to-b from-white/75 to-[#D9FFF4]/65 backdrop-blur-md px-6 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-8">
          <div className="flex items-center justify-between gap-4 lg:hidden">
            <span className="flex items-center gap-2 text-body-sm font-bold tracking-tight text-[#321E48]">
              <img src="/logo.png" alt="DomainExpert" className="h-8 w-8 rounded-lg object-cover shadow-micro border border-[#43637E]/30" />
              DomainExpert
            </span>
          </div>
          <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-4 lg:py-6">
            <div className="mb-5">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#321E48] text-[#65DCD5] shadow-md">
                <span className="material-symbols-outlined text-[20px]">lock_open</span>
              </div>
              <h1 id="auth-title" className="text-2xl font-bold tracking-tight text-[#321E48] sm:text-3xl">{title}</h1>
              <p className="mt-1.5 text-sm text-[#43637E]">{subtitle}</p>
            </div>
            {children}
          </div>
          <p className="text-center text-caption-xs text-[#43637E]">Your workspace, right where you left it.</p>
        </div>
      </section>
      <footer className="relative z-10 mt-4 text-center text-caption-xs text-[#D9FFF4]/75">
        © {new Date().getFullYear()} WorknAi Technologies India Pvt. Ltd. All rights reserved.
      </footer>
    </main>
  );
};

export const LabeledInput: React.FC<{
  autoComplete?: string;
  label: string;
  minLength?: number;
  onChange(value: string): void;
  type?: string;
  value: string;
}> = ({ autoComplete, label, minLength, onChange, type = 'text', value }) => {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword && showPassword ? 'text' : type;

  return (
    <label className="flex flex-col gap-1.5 text-label-md font-semibold text-[#321E48]">
      {label}
      <div className="relative">
        <input
          autoComplete={autoComplete}
          className={`h-12 w-full rounded-xl border border-[#43637E]/30 bg-white px-3.5 text-body-md text-[#321E48] transition-colors placeholder:text-[#43637E]/60 focus:border-[#65DCD5] focus:ring-2 focus:ring-[#65DCD5]/35 focus-visible:outline-2 focus-visible:outline-[#65DCD5] ${isPassword ? 'pr-11' : ''}`}
          minLength={minLength}
          onChange={(event) => onChange(event.target.value)}
          required
          type={inputType}
          value={value}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            title={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#43637E] transition-colors hover:bg-[#43637E]/10 hover:text-[#321E48] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#65DCD5]"
          >
            {showPassword ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                <path d="m2 2 20 20" />
              </svg>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        )}
      </div>
    </label>
  );
};
