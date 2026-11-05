'use client';

import React, { useState, useEffect, Suspense, useId, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { useAuth } from '../../providers/AuthProvider';
import { ThemeToggle } from '../../components/layout/ThemeToggle';
import { authService } from '../../services/auth.service';
import {
  Lock,
  Mail,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  ArrowRight,
  Loader2,
  KeyRound,
  X,
  CheckCircle,
  Eye,
  EyeOff,
} from 'lucide-react';

const REMEMBERED_EMAIL_KEY = 'caresago_remembered_email';

/**
 * Universal Eye Toggle Button with Lucide Eye / EyeOff icons
 */
function EyeToggleButton({
  isVisible,
  onToggle,
  ariaLabel,
}: {
  isVisible: boolean;
  onToggle: () => void;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      onClick={onToggle}
      className="absolute inset-y-0 right-0 z-20 flex items-center pr-3 text-slate-400 hover:text-slate-600 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer focus:outline-none transition-colors"
      aria-label={ariaLabel || (isVisible ? 'Hide password' : 'Show password')}
    >
      {isVisible ? (
        <EyeOff className="h-4 w-4 shrink-0 transition-colors" />
      ) : (
        <Eye className="h-4 w-4 shrink-0 transition-colors" />
      )}
    </button>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  const reason = searchParams.get('reason');

  const { login } = useAuth();
  const emailInputId = useId();
  const passwordInputId = useId();

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Email DB Validation states
  const [isCheckingEmail, setIsCheckingEmail] = useState(false);
  const [emailDbStatus, setEmailDbStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [emailError, setEmailError] = useState('');

  // Password validation states
  const [passwordError, setPasswordError] = useState('');
  const [generalError, setGeneralError] = useState('');

  // Forgot Password Modal State
  const [isForgotOpen, setIsForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState<'EMAIL' | 'OTP'>('EMAIL');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotEmailStatus, setForgotEmailStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle');
  const [forgotEmailError, setForgotEmailError] = useState('');
  const [isForgotSubmitting, setIsForgotSubmitting] = useState(false);
  const [forgotOtp, setForgotOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [forgotOtpSentNotice, setForgotOtpSentNotice] = useState('');
  const [forgotSuccessMessage, setForgotSuccessMessage] = useState('');

  const emailCheckTimerRef = useRef<NodeJS.Timeout | null>(null);
  const forgotEmailCheckTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Load remembered email on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(REMEMBERED_EMAIL_KEY);
      if (saved) {
        setEmail(saved);
        setRememberMe(true);
        // Initial DB verification for remembered email
        checkEmailInDb(saved);
      }
    }
  }, []);

  // Handle URL session reason feedback (e.g. forced revocation from another browser)
  useEffect(() => {
    if (reason === 'session_revoked') {
      setGeneralError('Your previous session was revoked due to another sign-in.');
    }
  }, [reason]);

  // Format validation helper
  const isEmailFormatValid = (val: string): boolean => {
    const trimmed = val.trim();
    const regex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    return regex.test(trimmed);
  };

  // Helper to detect genuine network or server connectivity failures
  const isNetworkProblem = (err: unknown): boolean => {
    if (!err || typeof err !== 'object') return false;
    const e = err as { code?: string; message?: string; response?: unknown };
    return (
      !e.response ||
      e.code === 'ERR_NETWORK' ||
      e.code === 'ECONNABORTED' ||
      e.code === 'ECONNREFUSED' ||
      e.message?.toLowerCase().includes('network') ||
      false
    );
  };

  // Check login email in DB
  const checkEmailInDb = useCallback(async (emailVal: string) => {
    const trimmed = emailVal.trim();
    if (!trimmed) {
      setEmailError('Email address is required.');
      setEmailDbStatus('invalid');
      return;
    }
    if (!isEmailFormatValid(trimmed)) {
      setEmailError('Please enter a valid email address format (e.g. name@domain.com).');
      setEmailDbStatus('invalid');
      return;
    }

    setIsCheckingEmail(true);
    setEmailError('');

    try {
      const res = await authService.checkEmail(trimmed);
      if (res.exists) {
        setEmailDbStatus('valid');
        setEmailError('');
      } else {
        setEmailDbStatus('invalid');
        setEmailError('No registered user found with this email address.');
      }
    } catch (err: unknown) {
      if (isNetworkProblem(err)) {
        setEmailError('Network error: Unable to connect to server. Please check your network.');
      } else {
        setEmailError('Unable to verify email right now.');
      }
      setEmailDbStatus('invalid');
    } finally {
      setIsCheckingEmail(false);
    }
  }, []);

  // Realtime debounce email verification on login input
  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setEmail(val);
    setGeneralError('');
    setEmailDbStatus('idle');

    if (emailCheckTimerRef.current) {
      clearTimeout(emailCheckTimerRef.current);
    }

    if (!val.trim()) {
      setEmailError('Email address is required.');
      setEmailDbStatus('invalid');
      return;
    }

    if (!isEmailFormatValid(val)) {
      setEmailError('Please enter a valid email address format (e.g. name@domain.com).');
      setEmailDbStatus('invalid');
      return;
    }

    setEmailError('');

    // Debounce DB verification by 400ms
    emailCheckTimerRef.current = setTimeout(() => {
      checkEmailInDb(val);
    }, 400);
  };

  const handleEmailBlur = () => {
    if (emailCheckTimerRef.current) {
      clearTimeout(emailCheckTimerRef.current);
    }
    checkEmailInDb(email);
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setPassword(val);
    setGeneralError('');
    if (!val) {
      setPasswordError('Password is required.');
    } else if (val.length < 6) {
      setPasswordError('Password must be at least 6 characters long.');
    } else {
      setPasswordError('');
    }
  };

  const handlePasswordBlur = () => {
    if (!password) {
      setPasswordError('Password is required.');
    } else if (password.length < 6) {
      setPasswordError('Password must be at least 6 characters long.');
    }
  };

  // Submit Login
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setGeneralError('');

    if (!email.trim()) {
      setEmailError('Email address is required.');
      setEmailDbStatus('invalid');
      return;
    }
    if (!isEmailFormatValid(email)) {
      setEmailError('Please enter a valid email address format.');
      setEmailDbStatus('invalid');
      return;
    }
    if (emailDbStatus === 'invalid') {
      return;
    }
    if (!password) {
      setPasswordError('Password is required.');
      return;
    }
    if (password.length < 6) {
      setPasswordError('Password must be at least 6 characters long.');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await login(email.trim(), password);

      if (!res.success) {
        setIsSubmitting(false);

        // 1. If genuine network issue, display original network error in banner
        if (res.isNetworkError) {
          setGeneralError(res.message || 'Network Error: Cannot connect to server. Please check your network.');
          return;
        }

        const msg = res.message || 'Authentication failed.';

        // 2. If credentials issue, show exact error on password field
        if (
          msg.toLowerCase().includes('password') ||
          msg.toLowerCase().includes('username') ||
          msg.toLowerCase().includes('invalid') ||
          msg.toLowerCase().includes('auth_required')
        ) {
          setPasswordError('Incorrect password. Please verify and try again.');
        } else if (msg.toLowerCase().includes('disabled') || msg.toLowerCase().includes('suspended')) {
          setGeneralError('Your account is currently inactive or suspended. Contact administrator.');
        } else {
          setGeneralError(msg);
        }
      } else {
        // Remember Me preference
        if (rememberMe) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim());
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
      }
    } catch (err: unknown) {
      setIsSubmitting(false);
      if (isNetworkProblem(err)) {
        setGeneralError('Network Error: Unable to communicate with the CareSago API server. Please check your connection.');
      } else {
        const errorMsg =
          err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
            ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Server error.'
            : 'An unexpected error occurred.';
        setGeneralError(errorMsg);
      }
    }
  };

  // --- Forgot Password Email DB Check ---
  const checkForgotEmailInDb = useCallback(async (emailVal: string) => {
    const trimmed = emailVal.trim();
    if (!trimmed) {
      setForgotEmailError('Email address is required.');
      setForgotEmailStatus('invalid');
      return;
    }
    if (!isEmailFormatValid(trimmed)) {
      setForgotEmailError('Please enter a valid email address format.');
      setForgotEmailStatus('invalid');
      return;
    }

    setForgotEmailStatus('checking');
    setForgotEmailError('');

    try {
      const res = await authService.checkEmail(trimmed);
      if (res.exists) {
        setForgotEmailStatus('valid');
        setForgotEmailError('');
      } else {
        setForgotEmailStatus('invalid');
        setForgotEmailError('No registered user found with this email address.');
      }
    } catch (err: unknown) {
      setForgotEmailStatus('invalid');
      if (isNetworkProblem(err)) {
        setForgotEmailError('Network error: Unable to connect to server. Please check connection.');
      } else {
        setForgotEmailError('Unable to verify email address right now.');
      }
    }
  }, []);

  const handleForgotEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setForgotEmail(val);
    setForgotEmailStatus('idle');

    if (forgotEmailCheckTimerRef.current) {
      clearTimeout(forgotEmailCheckTimerRef.current);
    }

    if (!val.trim()) {
      setForgotEmailError('Email address is required.');
      setForgotEmailStatus('invalid');
      return;
    }

    if (!isEmailFormatValid(val)) {
      setForgotEmailError('Please enter a valid email address format.');
      setForgotEmailStatus('invalid');
      return;
    }

    setForgotEmailError('');
    forgotEmailCheckTimerRef.current = setTimeout(() => {
      checkForgotEmailInDb(val);
    }, 400);
  };

  const handleForgotEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isForgotSubmitting) return;
    setForgotEmailError('');
    setForgotOtpSentNotice('');

    const trimmed = forgotEmail.trim();
    if (!trimmed) {
      setForgotEmailError('Email address is required.');
      setForgotEmailStatus('invalid');
      return;
    }
    if (!isEmailFormatValid(trimmed)) {
      setForgotEmailError('Please enter a valid email address.');
      setForgotEmailStatus('invalid');
      return;
    }

    setIsForgotSubmitting(true);

    try {
      // 1. Verify existence in DB
      const checkRes = await authService.checkEmail(trimmed);
      if (!checkRes.exists) {
        setForgotEmailStatus('invalid');
        setForgotEmailError('No registered user found with this email address.');
        setIsForgotSubmitting(false);
        return;
      }

      setForgotEmailStatus('valid');

      // 2. Dispatch OTP
      const otpRes = await authService.sendForgotPasswordOtp(trimmed);
      setForgotStep('OTP');
      setForgotOtpSentNotice(otpRes.message);
      if (otpRes.otp) {
        setForgotOtpSentNotice(`${otpRes.message} (Development OTP: ${otpRes.otp})`);
      }
    } catch (err: unknown) {
      if (isNetworkProblem(err)) {
        setForgotEmailError('Network error: Unable to connect to server to send OTP.');
      } else {
        setForgotEmailError('Failed to send verification code. Please check email address.');
      }
    } finally {
      setIsForgotSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isForgotSubmitting) return;
    setForgotEmailError('');

    if (!forgotOtp || forgotOtp.trim().length < 4) {
      setForgotEmailError('Please enter a valid verification OTP code.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setForgotEmailError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setForgotEmailError('Passwords do not match. Please re-enter.');
      return;
    }

    setIsForgotSubmitting(true);

    try {
      const res = await authService.resetPasswordWithOtp({
        email: forgotEmail.trim(),
        otp: forgotOtp.trim(),
        newPassword,
      });

      setForgotSuccessMessage(res.message);
      setEmail(forgotEmail.trim());
      setPassword('');
      setTimeout(() => {
        setIsForgotOpen(false);
        setForgotStep('EMAIL');
        setForgotSuccessMessage('');
        setForgotOtp('');
        setNewPassword('');
        setConfirmPassword('');
      }, 2000);
    } catch (err: unknown) {
      if (isNetworkProblem(err)) {
        setForgotEmailError('Network error: Unable to connect to server.');
      } else {
        const msg =
          err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
            ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Password reset failed.'
            : 'Invalid or expired OTP code.';
        setForgotEmailError(msg);
      }
    } finally {
      setIsForgotSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-[#070b12] font-ubuntu transition-colors overflow-hidden">
      {/* Dynamic Background Glow Elements */}
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-emerald-500/15 blur-3xl dark:bg-emerald-500/10" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-teal-500/15 blur-3xl dark:bg-teal-500/10" />

      {/* Top Controls */}
      <div className="absolute top-6 right-6 z-10 flex items-center gap-3">
        <ThemeToggle />
      </div>

      {/* Main Login Card */}
      <div className="relative z-10 w-full max-w-[440px] overflow-hidden rounded-3xl border border-slate-200/80 bg-white/90 p-8 shadow-2xl backdrop-blur-xl dark:border-slate-800/90 dark:bg-slate-900/85">
        {/* Brand Header with VendSago Logo */}
        <div className="text-center flex flex-col items-center">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-white dark:bg-slate-800 p-2.5 shadow-xl shadow-teal-500/10 ring-4 ring-emerald-50 dark:ring-emerald-950/40 mb-3 border border-slate-200/80 dark:border-slate-700/80 transition-transform duration-200 hover:scale-105">
            <Image
              src="/logo/vendsago-icon.png"
              alt="VendSago Logo"
              width={52}
              height={52}
              unoptimized
              priority
              className="h-full w-full object-contain"
            />
          </div>

          <div className="relative mb-2 flex items-center justify-center">
            {/* Light mode brand name */}
            <Image
              src="/logo/vendsago-name.png"
              alt="VendSago"
              width={200}
              height={48}
              unoptimized
              priority
              className="h-10 w-auto object-contain dark:hidden"
            />
            {/* Dark mode brand name */}
            <Image
              src="/logo/vendsago-white-name.png"
              alt="VendSago"
              width={200}
              height={48}
              unoptimized
              priority
              className="h-10 w-auto object-contain hidden dark:block"
            />
          </div>

          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-medium">
            Sign in with your registered account email
          </p>
        </div>

        {/* General Alert Banner (Network errors, account suspension, etc.) */}
        {generalError && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/90 p-3.5 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-500 mt-0.5" />
            <span className="leading-relaxed font-medium">{generalError}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {/* Email Input Field */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor={emailInputId}
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Email Address
              </label>

              {/* Realtime DB Status Indicator */}
              {isCheckingEmail ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                  <Loader2 className="h-3 w-3 animate-spin text-emerald-500" />
                  Checking database...
                </span>
              ) : emailDbStatus === 'valid' ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Registered user found
                </span>
              ) : null}
            </div>

            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 z-10">
                <Mail
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    emailDbStatus === 'invalid'
                      ? 'text-red-500'
                      : emailDbStatus === 'valid'
                      ? 'text-emerald-500'
                      : 'text-slate-400'
                  }`}
                />
              </div>

              <input
                id={emailInputId}
                type="email"
                required
                autoComplete="email"
                placeholder="name@caresago.com"
                value={email}
                onChange={handleEmailChange}
                onBlur={handleEmailBlur}
                className={`w-full rounded-xl border bg-white/70 py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder-slate-400 backdrop-blur-sm transition-all focus:outline-none focus:ring-4 dark:bg-slate-800/80 dark:text-white ${
                  emailDbStatus === 'invalid'
                    ? 'border-red-400 ring-red-500/10 focus:border-red-500 focus:ring-red-500/20 dark:border-red-500/50'
                    : emailDbStatus === 'valid'
                    ? 'border-emerald-400 ring-emerald-500/10 focus:border-emerald-500 focus:ring-emerald-500/20 dark:border-emerald-500/50'
                    : 'border-slate-300 focus:border-emerald-500 focus:ring-emerald-500/15 dark:border-slate-700'
                }`}
              />

              {/* Trailing Icon Indicator */}
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 z-10">
                {isCheckingEmail && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" />}
                {!isCheckingEmail && emailDbStatus === 'invalid' && (
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-500 animate-in fade-in" />
                )}
                {!isCheckingEmail && emailDbStatus === 'valid' && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 animate-in fade-in" />
                )}
              </div>
            </div>

            {/* Exact Inline Email Error */}
            {emailError && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 animate-in slide-in-from-top-1 duration-150">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{emailError}</span>
              </p>
            )}
          </div>

          {/* Password Input Field with Manual Eye Toggle and Native Browser Password Reveal Suppression */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor={passwordInputId}
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Password
              </label>

              {/* Forgot Password Link */}
              <button
                type="button"
                onClick={() => {
                  const initialEmail = email.trim();
                  setForgotEmail(initialEmail);
                  setForgotStep('EMAIL');
                  setForgotEmailError('');
                  setIsForgotOpen(true);
                  if (initialEmail && isEmailFormatValid(initialEmail)) {
                    checkForgotEmailInDb(initialEmail);
                  }
                }}
                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 transition"
              >
                Forgot password?
              </button>
            </div>

            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 z-10">
                <Lock
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    passwordError ? 'text-red-500' : 'text-slate-400'
                  }`}
                />
              </div>

              <input
                id={passwordInputId}
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="••••••••••••"
                value={password}
                onChange={handlePasswordChange}
                onBlur={handlePasswordBlur}
                style={{ WebkitAppearance: 'none' }}
                className={`w-full rounded-xl border bg-white/70 py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder-slate-400 backdrop-blur-sm transition-all focus:outline-none focus:ring-4 dark:bg-slate-800/80 dark:text-white [&::-ms-reveal]:hidden [&::-ms-clear]:hidden [&::-webkit-credentials-auto-fill-button]:hidden ${
                  passwordError
                    ? 'border-red-400 ring-red-500/10 focus:border-red-500 focus:ring-red-500/20 dark:border-red-500/50'
                    : 'border-slate-300 focus:border-emerald-500 focus:ring-emerald-500/15 dark:border-slate-700'
                }`}
              />

              {/* Explicit Manual Eye Icon for universal cross-browser support */}
              <EyeToggleButton
                isVisible={showPassword}
                onToggle={() => setShowPassword((prev) => !prev)}
              />
            </div>

            {/* Exact Inline Password Error */}
            {passwordError && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 animate-in slide-in-from-top-1 duration-150">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{passwordError}</span>
              </p>
            )}
          </div>

          {/* Remember Me Checkbox */}
          <div className="flex items-center pt-1">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-800"
              />
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Remember my email address
              </span>
            </label>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting || isCheckingEmail}
            className="group relative mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 transition-all hover:from-emerald-500 hover:to-teal-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/20 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99]"
          >
            {isSubmitting ? (
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-white" />
                <span>Signing in...</span>
              </div>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </>
            )}
          </button>
        </form>
      </div>

      {/* Forgot Password Modal with Registered Email Verification & OTP Flow */}
      {isForgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                  <KeyRound className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Reset Password with OTP
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsForgotOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {forgotSuccessMessage ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center text-xs font-semibold text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle className="mx-auto h-8 w-8 text-emerald-600 mb-2" />
                <p>{forgotSuccessMessage}</p>
                <p className="mt-1 text-[11px] text-slate-500">Redirecting to sign-in...</p>
              </div>
            ) : (
              <div className="mt-4">
                {forgotOtpSentNotice && (
                  <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 dark:border-blue-900/40 dark:bg-blue-950/40 dark:text-blue-300">
                    {forgotOtpSentNotice}
                  </div>
                )}

                {forgotStep === 'EMAIL' ? (
                  <form onSubmit={handleForgotEmailSubmit} className="space-y-4 text-xs">
                    <p className="text-slate-600 dark:text-slate-400">
                      Enter your registered email address. Password reset is strictly available for accounts registered in our database.
                    </p>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-700 dark:text-slate-300">
                          Registered Email Address
                        </label>
                        {forgotEmailStatus === 'checking' && (
                          <span className="text-[11px] text-slate-400 flex items-center gap-1">
                            <Loader2 className="h-3 w-3 animate-spin text-emerald-500" />
                            Checking database...
                          </span>
                        )}
                        {forgotEmailStatus === 'valid' && (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                            Registered account confirmed
                          </span>
                        )}
                      </div>

                      <div className="relative">
                        <input
                          type="email"
                          required
                          placeholder="operator@caresago.com"
                          value={forgotEmail}
                          onChange={handleForgotEmailChange}
                          onBlur={() => checkForgotEmailInDb(forgotEmail)}
                          className={`w-full rounded-xl border p-2.5 text-sm dark:bg-slate-800 dark:text-white focus:outline-none ${
                            forgotEmailStatus === 'invalid'
                              ? 'border-red-400 focus:border-red-500'
                              : forgotEmailStatus === 'valid'
                              ? 'border-emerald-400 focus:border-emerald-500'
                              : 'border-slate-300 dark:border-slate-700 focus:border-emerald-500'
                          }`}
                        />
                      </div>

                      {/* Inline Error for Unregistered or Invalid Email */}
                      {forgotEmailError && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{forgotEmailError}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsForgotOpen(false)}
                        className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isForgotSubmitting || forgotEmailStatus === 'invalid' || forgotEmailStatus === 'checking'}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                      >
                        {isForgotSubmitting ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                            <span>Verifying...</span>
                          </>
                        ) : (
                          <span>Send Verification OTP</span>
                        )}
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleResetPasswordSubmit} className="space-y-4 text-xs">
                    {forgotEmailError && (
                      <div className="mb-2 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-300">
                        <AlertCircle className="h-4 w-4 shrink-0 text-red-500 mt-0.5" />
                        <span>{forgotEmailError}</span>
                      </div>
                    )}

                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        6-Digit Verification Code (OTP)
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        placeholder="e.g. 123456"
                        value={forgotOtp}
                        onChange={(e) => setForgotOtp(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-mono tracking-widest text-center dark:border-slate-700 dark:bg-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    {/* New Password with Manual Eye Toggle and Native Browser Reveal Suppression */}
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        New Password
                      </label>
                      <div className="relative">
                        <input
                          type={showNewPassword ? 'text' : 'password'}
                          required
                          placeholder="At least 6 characters"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          style={{ WebkitAppearance: 'none' }}
                          className="w-full rounded-xl border border-slate-300 p-2.5 pr-10 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden [&::-webkit-credentials-auto-fill-button]:hidden"
                        />
                        <EyeToggleButton
                          isVisible={showNewPassword}
                          onToggle={() => setShowNewPassword((prev) => !prev)}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Confirm New Password
                      </label>
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        placeholder="Repeat new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        style={{ WebkitAppearance: 'none' }}
                        className="w-full rounded-xl border border-slate-300 p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden [&::-webkit-credentials-auto-fill-button]:hidden"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => setForgotStep('EMAIL')}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
                      >
                        Change Email
                      </button>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setIsForgotOpen(false)}
                          className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isForgotSubmitting}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                        >
                          {isForgotSubmitting ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                              <span>Updating...</span>
                            </>
                          ) : (
                            <span>Update Password</span>
                          )}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center bg-slate-50 dark:bg-slate-950 font-ubuntu">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
