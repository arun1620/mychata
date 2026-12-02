import { useEffect, useRef, useState } from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  ArrowLeft,
  CheckCheck,
  Lock,
  MessageSquare,
  Mic,
  Moon,
  Phone,
  Sun,
  Users,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { normalizePhoneNumber } from '../types/chat';

const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+971', label: 'UAE +971' },
  { code: '+65', label: 'SG +65' },
  { code: '+60', label: 'MY +60' },
  { code: '+61', label: 'AU +61' },
];

interface AuthScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onPhoneVerified: (user: User, displayName: string) => Promise<void>;
  isDark: boolean;
  onToggleTheme: () => void;
  authError: string | null;
}

export function AuthScreen({
  onGoogleSignIn,
  onPhoneVerified,
  isDark,
  onToggleTheme,
  authError,
}: AuthScreenProps) {
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneInput, setPhoneInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [loadingPhone, setLoadingPhone] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        recaptchaRef.current.clear();
        recaptchaRef.current = null;
      }
    };
  }, []);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const fullPhone = normalizePhoneNumber(phoneInput, countryCode);
    if (!fullPhone) {
      setLocalError('Enter a valid mobile number (7–15 digits).');
      return;
    }

    setLoadingPhone(true);
    try {
      if (recaptchaRef.current) {
        recaptchaRef.current.clear();
        recaptchaRef.current = null;
      }
      if (!recaptchaContainerRef.current) {
        throw new Error('Verification container unavailable.');
      }

      const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'invisible',
      });
      recaptchaRef.current = verifier;

      const result = await signInWithPhoneNumber(auth, fullPhone, verifier);
      setConfirmation(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed') || msg.includes('auth/operation-not-allowed')) {
        setLocalError(
          'Phone sign-in is not yet enabled in Firebase Console. Enable Authentication → Sign-in method → Phone (or add test phone numbers there), or sign in with Google below.'
        );
      } else if (msg.includes('invalid-phone-number')) {
        setLocalError('Invalid mobile number format. Check your country code and digits.');
      } else if (msg.includes('too-many-requests')) {
        setLocalError('Too many verification attempts. Please wait a moment or use Google sign-in.');
      } else {
        setLocalError(msg);
      }
    } finally {
      setLoadingPhone(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation || !otpCode.trim()) return;
    setLocalError(null);
    setLoadingPhone(true);
    try {
      const cred = await confirmation.confirm(otpCode.trim());
      await onPhoneVerified(cred.user, displayNameInput.trim());
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLocalError(
        msg.includes('invalid-verification-code')
          ? 'Incorrect OTP code. Please check and try again.'
          : msg
      );
    } finally {
      setLoadingPhone(false);
    }
  };

  const handleGoogle = async () => {
    setLocalError(null);
    setLoadingGoogle(true);
    try {
      await onGoogleSignIn();
    } finally {
      setLoadingGoogle(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen flex flex-col bg-[#F0F2F5] dark:bg-[#0B141A] text-slate-900 dark:text-slate-100">
      {/* Top Emerald Accent Strip */}
      <div className="h-52 bg-[#00A884] dark:bg-[#005C4B] w-full shrink-0">
        <header className="max-w-5xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center text-white">
              <MessageSquare className="w-5 h-5" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-white">
              ChatLine
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>
      </div>

      {/* Elevated Main Card */}
      <main className="flex-1 px-4 -mt-28 pb-12 flex items-start justify-center">
        <div className="w-full max-w-4xl bg-white dark:bg-[#111B21] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-lg overflow-hidden grid md:grid-cols-5">
          {/* Left Column: Mobile Number & Google Login */}
          <div className="md:col-span-3 p-7 sm:p-9 flex flex-col justify-between">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight text-balance">
                Sign in with your mobile number or Google.
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Message friends online by phone number or handle, customize your DP, and sync chats across devices.
              </p>

              {/* Mobile Number Form */}
              {!confirmation ? (
                <form onSubmit={handleSendOtp} className="mt-6 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Mobile Number
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        aria-label="Country code"
                        className="h-11 px-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm font-mono-nums text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <div className="relative flex-1 flex items-center">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                        <input
                          type="tel"
                          value={phoneInput}
                          onChange={(e) => setPhoneInput(e.target.value)}
                          placeholder="98765 43210"
                          className="w-full h-11 pl-9 pr-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm font-mono-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-200/80 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Your Name (for new accounts)
                    </label>
                    <input
                      type="text"
                      value={displayNameInput}
                      onChange={(e) => setDisplayNameInput(e.target.value)}
                      placeholder="e.g. Arun Kumar"
                      maxLength={80}
                      className="w-full h-11 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-200/80 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loadingPhone || loadingGoogle}
                    className="w-full min-h-[46px] px-5 rounded-xl bg-[#00A884] hover:bg-[#008F72] disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{loadingPhone ? 'Sending OTP...' : 'Send Verification OTP'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="mt-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#00A884]">
                      OTP sent to {normalizePhoneNumber(phoneInput, countryCode)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmation(null);
                        setOtpCode('');
                        setLocalError(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Change number
                    </button>
                  </div>

                  <input
                    type="text"
                    inputMode="numeric"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    className="w-full h-11 px-4 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-center tracking-[0.35em] font-mono-nums text-base text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
                  />

                  <button
                    type="submit"
                    disabled={loadingPhone || otpCode.length < 6}
                    className="w-full min-h-[46px] px-5 rounded-xl bg-[#00A884] hover:bg-[#008F72] disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {loadingPhone ? 'Verifying...' : 'Verify & Continue'}
                  </button>
                </form>
              )}

              <div ref={recaptchaContainerRef} />

              {displayError && (
                <p className="mt-3 text-xs leading-relaxed text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-900 rounded-xl px-3.5 py-2.5">
                  {displayError}
                </p>
              )}

              {/* Divider + Google Sign In */}
              <div className="my-5 flex items-center gap-3">
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                <span className="text-xs text-slate-400">or</span>
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={loadingGoogle || loadingPhone}
                className="w-full min-h-[46px] px-5 rounded-xl bg-white dark:bg-[#202C33] hover:bg-slate-50 dark:hover:bg-[#2A3942] disabled:opacity-60 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 font-medium text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span className="whitespace-nowrap">
                  {loadingGoogle ? 'Connecting Google...' : 'Continue with Google'}
                </span>
              </button>
            </div>

            <div className="mt-8 pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Hashed phone discovery · Private profile details · Real-time cloud sync</span>
            </div>
          </div>

          {/* Right Column: Live Conversation Preview */}
          <div className="md:col-span-2 chat-wallpaper-classic p-6 flex flex-col justify-center gap-3 border-t md:border-t-0 md:border-l border-slate-200/80 dark:border-slate-800">
            <div className="self-start max-w-[85%] bg-white dark:bg-[#202C33] rounded-xl rounded-tl-sm px-3.5 py-2.5 shadow-xs">
              <p className="text-xs font-semibold text-[#00A884]">Priya</p>
              <p className="text-sm text-slate-800 dark:text-slate-100 mt-0.5">
                Updated my new DP! Did you get my message?
              </p>
              <span className="block text-right text-[11px] font-mono-nums text-slate-400 mt-1">
                18:40
              </span>
            </div>

            <div className="self-end max-w-[85%] bg-[#D9FDD3] dark:bg-[#005C4B] rounded-xl rounded-tr-sm px-3.5 py-2.5 shadow-xs">
              <p className="text-sm text-slate-900 dark:text-slate-100">
                Looks great! Sending the voice note now.
              </p>
              <div className="flex items-center justify-end gap-1 mt-1">
                <span className="text-[11px] font-mono-nums text-slate-600 dark:text-slate-300">
                  18:41
                </span>
                <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />
              </div>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-300">
              <div className="bg-white/85 dark:bg-[#202C33]/90 rounded-xl p-3 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#00A884] shrink-0" />
                <span>Group rooms</span>
              </div>
              <div className="bg-white/85 dark:bg-[#202C33]/90 rounded-xl p-3 flex items-center gap-2">
                <Mic className="w-4 h-4 text-[#00A884] shrink-0" />
                <span>Voice notes</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
