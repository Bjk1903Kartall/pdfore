import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, Mail, Lock, User, AlertCircle, Eye, EyeOff, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/useAuthStore';
import { SEO } from '../components/SEO';
import { supabase } from '../lib/supabase';

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" xmlns="http://www.w3.org/2000/svg">
    <g transform="matrix(1, 0, 0, 1, 27.009001, -39.238598)">
      <path fill="#4285F4" d="M -3.264 51.509 C -3.264 50.719 -3.334 49.969 -3.454 49.239 L -14.754 49.239 L -14.754 53.749 L -8.284 53.749 C -8.574 55.229 -9.424 56.479 -10.684 57.329 L -10.684 60.329 L -6.824 60.329 C -4.564 58.239 -3.264 55.159 -3.264 51.509 Z"/>
      <path fill="#34A853" d="M -14.754 63.239 C -11.514 63.239 -8.804 62.159 -6.824 60.329 L -10.684 57.329 C -11.764 58.049 -13.134 58.489 -14.754 58.489 C -17.884 58.489 -20.534 56.379 -21.484 53.529 L -25.464 53.529 L -25.464 56.619 C -23.494 60.539 -19.444 63.239 -14.754 63.239 Z"/>
      <path fill="#FBBC05" d="M -21.484 53.529 C -21.734 52.809 -21.864 52.039 -21.864 51.239 C -21.864 50.439 -21.724 49.669 -21.484 48.949 L -21.484 45.859 L -25.464 45.859 C -26.284 47.479 -26.754 49.299 -26.754 51.239 C -26.754 53.179 -26.284 54.999 -25.464 56.619 L -21.484 53.529 Z"/>
      <path fill="#EA4335" d="M -14.754 43.989 C -12.984 43.989 -11.404 44.599 -10.154 45.789 L -6.734 42.369 C -8.804 40.429 -11.514 39.239 -14.754 39.239 C -19.444 39.239 -23.494 41.939 -25.464 45.859 L -21.484 48.949 C -20.534 46.099 -17.884 43.989 -14.754 43.989 Z"/>
    </g>
  </svg>
);

type AuthMode = 'login' | 'signup' | 'forgot';

export default function AuthPage({ onNavigate, initialMode = 'signup' }: { onNavigate: (route: string) => void; initialMode?: AuthMode }) {
  const { t, i18n } = useTranslation();
  const login = useAuthStore(state => state.login);
  
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const switchMode = (newMode: AuthMode) => {
    setMode(newMode);
    setError('');
    setSuccessMessage('');
  };

  const handleForgotPassword = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (!email) {
      setError(t('auth.emailRequiredForReset', 'Şifre sıfırlama bağlantısı göndermek için lütfen önce e-posta adresinizi girin.'));
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccessMessage('');

    try {
      const currentLocale = i18n.language || 'en';
      const redirectTo = `${window.location.origin}${currentLocale === 'en' ? '' : '/' + currentLocale}/reset-password`;

      const { error: supabaseError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: redirectTo,
      });

      if (supabaseError) throw supabaseError;

      setSuccessMessage(t('auth.resetEmailSent', 'Şifre sıfırlama bağlantısı e-posta adresinize gönderildi!'));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const { data, error: supabaseError } = await supabase.auth.signInWithPassword({ email, password });
      if (supabaseError) throw supabaseError;

      if (data.user && data.session) {
        login({ id: data.user.id, name: data.user.user_metadata?.full_name || 'User', email: data.user.email || '' }, data.session.access_token);
        onNavigate('home');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('Şifre en az 6 karakter olmalıdır.');
      return;
    }
    setIsLoading(true);
    setError('');
    setSuccessMessage('');

    try {
      const currentLocale = i18n.language || 'en';
      const { data, error: supabaseError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name, locale: currentLocale } }
      });
      if (supabaseError) throw supabaseError;

      if (data.user && data.session) {
        login({ id: data.user.id, name: data.user.user_metadata?.full_name || 'User', email: data.user.email || '' }, data.session.access_token);
        onNavigate('home');
      } else {
        setSuccessMessage('Kayıt başarılı! Lütfen e-postanızı doğrulayın.');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setIsGoogleLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/` },
      });
      if (error) throw error;
    } catch (err: any) {
      setError(err.message);
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex bg-white">
      <SEO 
        title={mode === 'login' ? t('authPage.seoLoginTitle') : t('authPage.seoSignupTitle')}
        description={t('authPage.seoDesc')}
      />

      {/* LEFT PANEL — Minimalist & Clean (50% Width) */}
      <div className="hidden lg:block lg:w-1/2 bg-[#0f172a] border-r border-slate-800 relative">
        <div className="sticky top-[64px] h-[calc(100vh-64px)] w-full flex items-center justify-center px-16">
          <div className="max-w-md w-full relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <h1 className="text-[40px] font-black text-white leading-tight mb-6">
              {t('authPage.leftTitle1')} <br />
              <span className="text-blue-500">{t('authPage.leftTitle2')}</span>
            </h1>
            <p className="text-slate-400 text-lg mb-12 font-medium">
              {t('authPage.leftDesc')}
            </p>

            {/* Single Elegant Mockup Element */}
            <div className="relative">
              <div className="absolute inset-0 bg-blue-500/10 blur-3xl rounded-full" />
              <div className="relative bg-slate-800/50 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl">
                <div className="flex items-center gap-4 mb-6 pb-6 border-b border-white/5">
                  <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
                    <ShieldCheck size={28} />
                  </div>
                  <div>
                    <div className="text-white font-bold">{t('authPage.feat1Title')}</div>
                    <div className="text-slate-400 text-sm">{t('authPage.feat1Desc')}</div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-500">
                    <CheckCircle2 size={24} />
                  </div>
                  <div className="text-slate-300 font-medium">{t('authPage.feat2Title')}</div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
        </div>
      </div>

      {/* RIGHT PANEL — Centered Auth Form (50% Width) */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 sm:p-12 bg-slate-50/50">
        <motion.div 
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-[440px]"
        >
          {/* Tab Switcher */}
          {mode !== 'forgot' && (
            <div className="flex bg-slate-200/50 rounded-2xl p-1 mb-10">
              <button
                onClick={() => switchMode('login')}
                className={`flex-1 py-3.5 px-4 rounded-xl text-sm font-bold transition-all ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {t('authPage.loginTab')}
              </button>
              <button
                onClick={() => switchMode('signup')}
                className={`flex-1 py-3.5 px-4 rounded-xl text-sm font-bold transition-all ${
                  mode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {t('authPage.signupTab')}
              </button>
            </div>
          )}

          <div className="mb-8">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">
              {mode === 'login' ? t('authPage.welcome') : mode === 'signup' ? t('authPage.createAccount') : t('auth.forgotPassword', 'Şifremi Unuttum')}
            </h2>
            <p className="text-slate-500 mt-2 font-medium">
              {mode === 'login' ? t('authPage.welcomeSubtitle') : mode === 'signup' ? t('authPage.createAccountSubtitle') : t('auth.forgotPasswordDesc', 'E-posta adresinizi girin, sıfırlama bağlantısını gönderelim.')}
            </p>
          </div>

          {error && (
            <div className="mb-6 p-4 text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl flex items-start gap-3">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span className="font-medium">{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="mb-6 p-4 text-sm text-green-700 bg-green-50 border border-green-100 rounded-xl flex items-start gap-3">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              <span className="font-medium">{successMessage}</span>
            </div>
          )}

          {mode !== 'forgot' && (
            <>
              <button
                onClick={handleGoogleAuth}
                disabled={isLoading || isGoogleLoading}
                className="w-full flex items-center justify-center gap-3 py-3.5 px-4 rounded-xl text-[15px] font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-all active:scale-[0.98] mb-8 shadow-sm"
              >
                {isGoogleLoading ? <div className="w-5 h-5 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin" /> : <GoogleIcon />}
                {t('authPage.googleContinue')}
              </button>

              <div className="relative mb-8 text-center">
                <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200" /></div>
                <span className="relative px-4 bg-slate-50 text-slate-400 text-xs font-bold uppercase tracking-widest">{t('authPage.orEmail')}</span>
              </div>
            </>
          )}

          {mode === 'forgot' ? (
            <form className="space-y-4" onSubmit={handleForgotPassword}>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2 uppercase tracking-wider">{t('authPage.emailLabel')}</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none"><Mail size={18} className="text-slate-400" /></div>
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="w-full pl-11 py-3.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" placeholder={t('authPage.emailPlaceholder')} />
                </div>
              </div>

              <button type="submit" disabled={isLoading} className="w-full flex justify-center items-center py-4 px-4 rounded-xl text-base font-bold text-white bg-[#de3029] hover:bg-[#d62828] transition-all active:scale-[0.98] shadow-lg shadow-red-500/20 mt-4">
                {isLoading ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <>{t('auth.sendResetLink', 'Bağlantı Gönder')} <ArrowRight className="ml-2 h-5 w-5" /></>}
              </button>

              <div className="mt-6 text-center">
                <button type="button" onClick={() => switchMode('login')} className="text-sm font-bold text-slate-500 hover:text-slate-700 transition-colors">
                  ← {t('auth.backToLogin', "Giriş Yap'a Geri Dön")}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={mode === 'login' ? handleLogin : handleSignup}>
              <AnimatePresence initial={false}>
                {mode === 'signup' && (
                  <motion.div
                    key="name-field"
                    initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                    animate={{ opacity: 1, height: 'auto', marginBottom: 16 }}
                    exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                    transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
                    className="overflow-hidden"
                  >
                    <label className="block text-xs font-bold text-slate-700 mb-2 uppercase tracking-wider">{t('authPage.nameLabel')}</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none"><User size={18} className="text-slate-400" /></div>
                      <input type="text" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="w-full pl-11 py-3.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" placeholder={t('authPage.namePlaceholder')} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2 uppercase tracking-wider">{t('authPage.emailLabel')}</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none"><Mail size={18} className="text-slate-400" /></div>
                    <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete={mode === 'login' ? 'username' : 'email'} className="w-full pl-11 py-3.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" placeholder={t('authPage.emailPlaceholder')} />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">{t('authPage.passwordLabel')}</label>
                    {mode === 'login' && (
                      <span
                        onClick={() => switchMode('forgot')}
                        className="text-xs font-bold text-blue-600 hover:text-blue-500 hover:underline cursor-pointer transition-colors"
                      >
                        {t('auth.forgotPassword', 'Şifremi Unuttum?')}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none"><Lock size={18} className="text-slate-400" /></div>
                    <input type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="w-full pl-11 pr-11 py-3.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" placeholder={t('authPage.passwordPlaceholder')} />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 w-12 pr-4 flex items-center justify-end text-slate-400 hover:text-slate-600 outline-none transition-colors">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                  </div>
                </div>

                <button type="submit" disabled={isLoading} className="w-full flex justify-center items-center py-4 px-4 rounded-xl text-base font-bold text-white bg-[#de3029] hover:bg-[#d62828] transition-all active:scale-[0.98] shadow-lg shadow-red-500/20 mt-4">
                  {isLoading ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <>{mode === 'login' ? t('authPage.loginBtn') : t('authPage.signupBtn')} <ArrowRight className="ml-2 h-5 w-5" /></>}
                </button>
              </div>
            </form>
          )}

          <p className="mt-8 text-center text-xs text-slate-400">
            {t('authPage.agreementText')} <button onClick={() => onNavigate('terms')} className="underline hover:text-slate-600 inline-block py-4 md:py-0 -my-4 md:my-0">{t('authPage.termsLink')}</button> {t('authPage.andText')} <button onClick={() => onNavigate('privacy')} className="underline hover:text-slate-600 inline-block py-4 md:py-0 -my-4 md:my-0">{t('authPage.privacyLink')}</button>{t('authPage.acceptText')}
          </p>
        </motion.div>
      </div>
    </div>
  );
}
