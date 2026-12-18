import React, { useState } from 'react';
import { Eye, EyeOff, ArrowRight, ShieldCheck } from 'lucide-react';
import { safeFetchJson } from '../utils/api';
import { TermsModal } from './TermsModal';

export interface AuthUser {
  id: number;
  email: string;
  username: string;
}

interface AuthViewsProps {
  onAuthenticated: (token: string, user: AuthUser) => void;
}

type AuthMode = 'login' | 'signup' | 'forgot';

export const AuthViews: React.FC<AuthViewsProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Signup fields
  const [signupUser, setSignupUser] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPass, setSignupPass] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);
  const [securityQuestion, setSecurityQuestion] = useState('');
  const [securityAnswer, setSecurityAnswer] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);

  // Forgot password fields
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [forgotEmail, setForgotEmail] = useState('');
  const [fetchedQuestion, setFetchedQuestion] = useState('');
  const [forgotAnswer, setForgotAnswer] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [showForgotPass, setShowForgotPass] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setSuccessMsg('');
    setAcceptedTerms(false);
    if (next === 'forgot') {
      setForgotStep(1);
      setFetchedQuestion('');
      setForgotAnswer('');
      setForgotNewPass('');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!loginEmail.trim() || !loginPass.trim()) {
      setError('Enter your email address and password.');
      return;
    }
    setLoading(true);
    try {
      const data = await safeFetchJson<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPass.trim() }),
        skipSessionExpiredEvent: true,
      });
      onAuthenticated(data.token, data.user);
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    const email = signupEmail.trim();
    const pass = signupPass.trim();
    const user = signupUser.trim();
    const sq = securityQuestion.trim();
    const sa = securityAnswer.trim();

    if (!email || !pass || !user || !sq || !sa) {
      setError('All fields including security question and answer are required.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please read and accept the Terms & Conditions to create an account.');
      return;
    }
    const gmailRegex = /^[a-zA-Z0-9][a-zA-Z0-9\.]{4,28}[a-zA-Z0-9]@gmail\.com$/;
    if (!gmailRegex.test(email.toLowerCase())) {
      setError('Please enter a valid Gmail address (6-30 alphanumeric characters and periods).');
      return;
    }

    setLoading(true);
    try {
      await safeFetchJson('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password: pass,
          username: user,
          securityQuestion: sq,
          securityAnswer: sa,
          acceptedTerms: true,
        }),
        skipSessionExpiredEvent: true,
      });
      setSignupUser('');
      setSignupEmail('');
      setSignupPass('');
      setSecurityQuestion('');
      setSecurityAnswer('');
      setAcceptedTerms(false);
      setMode('login');
      setLoginEmail(email);
      setSuccessMsg('Account created successfully. Please sign in.');
    } catch (err: any) {
      setError(err.message || 'Account creation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGetQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!forgotEmail.trim()) {
      setError('Enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      const data = await safeFetchJson<{ question: string }>('/api/auth/forgot-password/question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim() }),
        skipSessionExpiredEvent: true,
      });
      setFetchedQuestion(data.question);
      setForgotStep(2);
    } catch (err: any) {
      setError(err.message || 'Account not found');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!forgotAnswer.trim() || !forgotNewPass.trim()) {
      setError('Security answer and new password are required.');
      return;
    }
    setLoading(true);
    try {
      await safeFetchJson('/api/auth/forgot-password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          answer: forgotAnswer.trim(),
          newPassword: forgotNewPass.trim(),
        }),
        skipSessionExpiredEvent: true,
      });
      setMode('login');
      setLoginEmail(forgotEmail.trim());
      setSuccessMsg('Password updated successfully. Sign in with your new password.');
    } catch (err: any) {
      setError(err.message || 'Password reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5EFE6] flex flex-col justify-center items-center px-4 pt-6 pb-24">
      <div className="w-full max-w-md bg-[#FBF8F3] border border-[#E2D7C5] shadow-sm rounded-xl p-6 sm:p-7">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-700 font-display text-lg font-bold">
            φ
          </div>
          <div>
            <h1 className="text-lg font-display font-bold tracking-tight text-stone-900">
              FibTracer
            </h1>
            <p className="text-xs text-stone-600">
              Worldwide Stock, Indicator &amp; Fibonacci AI Terminal
            </p>
          </div>
        </div>

        <h2 className="text-base font-display font-semibold text-stone-900 mb-0.5">
          {mode === 'login' && 'Sign in to workspace'}
          {mode === 'signup' && 'Create trading account'}
          {mode === 'forgot' && 'Reset account password'}
        </h2>
        <p className="text-xs text-stone-600 mb-4">
          {mode === 'login' && 'Access real-time global stock charts, indicators, and AI targets.'}
          {mode === 'signup' && 'Register with your Gmail address and a recovery question.'}
          {mode === 'forgot' && 'Verify your security question to set a new password.'}
        </p>

        {error && (
          <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-700 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">Email address</label>
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 placeholder-stone-500 text-sm focus:outline-none focus:border-amber-600 transition-colors"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showLoginPass ? 'text' : 'password'}
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 placeholder-stone-500 text-sm focus:outline-none focus:border-amber-600 transition-colors"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPass(!showLoginPass)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800 cursor-pointer"
                >
                  {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{loading ? 'Signing in...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="pt-2 flex items-center justify-between text-xs text-stone-600">
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="text-amber-700 hover:text-amber-800 hover:underline cursor-pointer font-medium"
              >
                Forgot password?
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className="text-stone-700 hover:text-stone-900 hover:underline cursor-pointer font-medium"
              >
                Create account
              </button>
            </div>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handleSignup} className="space-y-2.5">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Full Name / Trader ID</label>
              <input
                type="text"
                value={signupUser}
                onChange={(e) => setSignupUser(e.target.value)}
                placeholder="e.g. Anand S"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 placeholder-stone-500 text-sm focus:outline-none focus:border-amber-600"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Gmail Address</label>
              <input
                type="email"
                value={signupEmail}
                onChange={(e) => setSignupEmail(e.target.value)}
                placeholder="yourname@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 placeholder-stone-500 text-sm focus:outline-none focus:border-amber-600"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Password</label>
              <div className="relative">
                <input
                  type={showSignupPass ? 'text' : 'password'}
                  value={signupPass}
                  onChange={(e) => setSignupPass(e.target.value)}
                  placeholder="Create password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 placeholder-stone-500 text-sm focus:outline-none focus:border-amber-600"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowSignupPass(!showSignupPass)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800 cursor-pointer"
                >
                  {showSignupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Custom Security Question</label>
              <input
                type="text"
                value={securityQuestion}
                onChange={(e) => setSecurityQuestion(e.target.value)}
                placeholder="e.g. What was my first stock?"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 placeholder-stone-500 text-sm focus:outline-none focus:border-amber-600"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Security Answer</label>
              <input
                type="text"
                value={securityAnswer}
                onChange={(e) => setSecurityAnswer(e.target.value)}
                placeholder="Your answer"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 placeholder-stone-500 text-sm focus:outline-none focus:border-amber-600"
                required
              />
            </div>
            <div className="p-3 rounded-lg bg-[#EFE6D8]/70 border border-[#D6C7B2] flex items-start gap-2.5">
              <input
                id="signup-terms-checkbox"
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#D6C7B2] accent-amber-600 cursor-pointer shrink-0"
              />
              <label htmlFor="signup-terms-checkbox" className="text-xs text-stone-700 leading-relaxed cursor-pointer">
                I have read and agree to the{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setTermsModalOpen(true);
                  }}
                  className="text-amber-700 hover:text-amber-800 underline font-semibold cursor-pointer"
                >
                  Terms &amp; Conditions
                </button>
                .
              </label>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
            <div className="pt-2 text-center text-xs text-stone-600">
              Already registered?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-amber-700 hover:text-amber-800 hover:underline cursor-pointer font-medium"
              >
                Sign in
              </button>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <div className="space-y-4">
            {forgotStep === 1 ? (
              <form onSubmit={handleGetQuestion} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">Registered Email</label>
                  <input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="name@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 placeholder-stone-500 text-sm focus:outline-none focus:border-amber-600"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {loading ? 'Looking up...' : 'Continue'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="p-3 rounded-lg bg-[#EFE6D8] border border-[#D6C7B2] text-sm text-amber-800 font-medium">
                  {fetchedQuestion}
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">Security Answer</label>
                  <input
                    type="text"
                    value={forgotAnswer}
                    onChange={(e) => setForgotAnswer(e.target.value)}
                    placeholder="Enter your answer"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 placeholder-stone-500 text-sm focus:outline-none focus:border-amber-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">New Password</label>
                  <div className="relative">
                    <input
                      type={showForgotPass ? 'text' : 'password'}
                      value={forgotNewPass}
                      onChange={(e) => setForgotNewPass(e.target.value)}
                      placeholder="Enter new password"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 placeholder-stone-500 text-sm focus:outline-none focus:border-amber-600"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowForgotPass(!showForgotPass)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800 cursor-pointer"
                    >
                      {showForgotPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {loading ? 'Updating...' : 'Reset Password'}
                </button>
              </form>
            )}
            <div className="pt-2 text-center text-xs text-stone-600">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-amber-700 hover:text-amber-800 hover:underline cursor-pointer font-medium"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        )}
      </div>

      <TermsModal
        open={termsModalOpen}
        onClose={() => setTermsModalOpen(false)}
        showAcceptButton={mode === 'signup'}
        onAccept={() => setAcceptedTerms(true)}
      />
    </div>
  );
};
