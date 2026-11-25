import { create } from 'zustand';
import { supabase } from '../lib/supabase';

interface User {
  id: string; // Supabase uses UUID strings instead of number
  name: string;
  email: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isInitialized: boolean;
  login: (user: User, token: string) => void;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
}

// Helper to build user object from Supabase session
const buildUser = (supabaseUser: any): User => ({
  id: supabaseUser.id,
  name: supabaseUser.user_metadata?.full_name || supabaseUser.email?.split('@')[0] || 'User',
  email: supabaseUser.email || ''
});

// İLK RENDER'DA TİTREMEYİ ÖNLEMEK İÇİN:
// Supabase oturumunu localStorage'dan SENKRON oku.
// Böylece sayfa açıldığında doğru butonlar hemen gösterilir.
const getInitialAuth = (): { user: User | null; token: string | null; isAuthenticated: boolean } => {
  try {
    const keys = Object.keys(localStorage);
    const sbKey = keys.find(k => k.startsWith('sb-') && k.endsWith('-auth-token'));
    if (sbKey) {
      const raw = localStorage.getItem(sbKey);
      if (raw) {
        const data = JSON.parse(raw);
        if (data?.access_token && data?.user) {
          return {
            user: buildUser(data.user),
            token: data.access_token,
            isAuthenticated: true
          };
        }
      }
    }
  } catch (e) {
    // localStorage okunamazsa sessizce devam et
  }
  return { user: null, token: null, isAuthenticated: false };
};

const initialAuth = getInitialAuth();

export const useAuthStore = create<AuthState>((set) => ({
  user: initialAuth.user,
  token: initialAuth.token,
  isAuthenticated: initialAuth.isAuthenticated,
  isInitialized: initialAuth.isAuthenticated, // Eğer localStorage'da oturum varsa zaten hazır
  login: (user, token) => {
    set({ user, token, isAuthenticated: true, isInitialized: true });
  },
  logout: async () => {
    await supabase.auth.signOut();
    set({ user: null, token: null, isAuthenticated: false });
  },
  checkAuth: async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (session && session.user) {
        set({ 
          user: buildUser(session.user), 
          token: session.access_token, 
          isAuthenticated: true,
          isInitialized: true
        });
      } else {
        set({ user: null, token: null, isAuthenticated: false, isInitialized: true });
      }
    } catch (e) {
      console.error("Auth check failed:", e);
      set({ isInitialized: true });
    }
  }
}));

// Tek seferlik oturum dinleyicisi - store oluşturulduğunda bir kez çalışır
supabase.auth.onAuthStateChange((_event, currentSession) => {
  if (currentSession && currentSession.user) {
    useAuthStore.setState({ 
      user: buildUser(currentSession.user),
      token: currentSession.access_token, 
      isAuthenticated: true,
      isInitialized: true
    });
  } else {
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false, isInitialized: true });
  }
});
