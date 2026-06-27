import { useState } from 'react';
import axios from 'axios';

interface LoginProps {
  onLogin: (token: string) => void;
}

export default function Login({ onLogin }: LoginProps) {
  const [isLoginTab, setIsLoginTab] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [birthdate, setBirthdate] = useState('2000-01-01');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const API_URL = 'http://localhost:3000';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!isLoginTab) {
      // Validate password strength locally to prevent backend 500 validation error
      const hasUppercase = /[A-Z]/.test(password);
      const hasLowercase = /[a-z]/.test(password);
      const hasNumber = /[0-9]/.test(password);
      if (password.length < 8 || !hasUppercase || !hasLowercase || !hasNumber) {
        setError('Password must be at least 8 characters long and contain at least 1 uppercase letter, 1 lowercase letter, and 1 number.');
        return;
      }
    }

    setLoading(true);

    try {
      if (isLoginTab) {
        // Authenticate
        const response = await axios.post(`${API_URL}/auth/login`, {
          email,
          password,
        });
        const token = response.data.data?.access_token || response.data.access_token;
        if (token) {
          onLogin(token);
        } else {
          setError('Failed to retrieve authentication token.');
        }
      } else {
        // Register new user (format birthdate from YYYY-MM-DD to DD/MM/YYYY)
        const [year, month, day] = birthdate.split('-');
        const formattedBirthdate = `${day}/${month}/${year}`;

        await axios.post(`${API_URL}/users`, {
          name,
          email,
          password,
          birthdate: formattedBirthdate,
        });
        setSuccess('Registration successful! You can now log in.');
        setIsLoginTab(true);
        setPassword('');
      }
    } catch (err: any) {
      console.error(err);
      const rawMsg = err.response?.data?.message;
      const parsedMsg = Array.isArray(rawMsg) ? rawMsg.join(', ') : rawMsg;
      setError(
        parsedMsg ||
        err.message ||
        'An error occurred. Please make sure the API Gateway is running.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 p-8 rounded-2xl shadow-xl transition-colors">
        <div>
          <h2 className="mt-2 text-center text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 tracking-tight">
            {isLoginTab ? 'Sign in to Admin Console' : 'Create Admin Account'}
          </h2>
          <p className="mt-2 text-center text-xs text-zinc-500 dark:text-zinc-400">
            {isLoginTab ? (
              <>
                Don't have an account?{' '}
                <button
                  onClick={() => {
                    setIsLoginTab(false);
                    setError(null);
                  }}
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Register one
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  onClick={() => {
                    setIsLoginTab(true);
                    setError(null);
                  }}
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
          {isLoginTab && (
            <div className="mt-3 p-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-[11px] text-zinc-500 leading-normal">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300">💡 Hint:</span> To test as a Super Admin, register an account using the email <code className="px-1 py-0.5 bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-mono rounded">admin@admin.com</code> and a strong password (e.g. <code className="px-1 py-0.5 bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-mono rounded">Admin123!</code>). The backend requires at least 8 characters, 1 uppercase, 1 lowercase, and 1 number.
            </div>
          )}
        </div>

        {error && (
          <div className="bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/30 text-rose-800 dark:text-rose-400 p-4 rounded-lg text-sm flex flex-col gap-1">
            <span className="font-semibold">Authentication Error</span>
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/30 text-emerald-800 dark:text-emerald-400 p-4 rounded-lg text-sm flex flex-col gap-1">
            <span className="font-semibold">Success</span>
            <span>{success}</span>
          </div>
        )}

        <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
          {!isLoginTab && (
            <div>
              <label htmlFor="name" className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                Full Name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#ffffff] dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all"
                placeholder="e.g. John Doe"
              />
            </div>
          )}

          <div>
            <label htmlFor="email-address" className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
              Email Address
            </label>
            <input
              id="email-address"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#ffffff] dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all"
              placeholder="e.g. admin@admin.com"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#ffffff] dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all"
              placeholder="••••••••"
            />
          </div>

          {!isLoginTab && (
            <div>
              <label htmlFor="birthdate" className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                Birthdate
              </label>
              <input
                id="birthdate"
                name="birthdate"
                type="date"
                required
                value={birthdate}
                onChange={(e) => setBirthdate(e.target.value)}
                className="w-full bg-[#ffffff] dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all"
              />
            </div>
          )}

          <div>
            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2.5 text-sm font-semibold shadow-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : isLoginTab ? (
                'Sign In'
              ) : (
                'Create Account'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
