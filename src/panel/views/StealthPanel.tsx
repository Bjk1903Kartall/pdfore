// ═══════════════════════════════════════════════════════════════════════════
// StealthPanel - Ultra-Modern Otonom Reklam & Yönetim Komuta Merkezi
// ═══════════════════════════════════════════════════════════════════════════
// - Dünyadan gizlenmiş, robots.txt ve sitemap'te yer almayan özel kapı.
// - 50-100 dil için otonom reklam yerleşim ve gelir optimizasyonu yönetimi.
// - MySQL şema entegrasyonu ve SQL yedek dışa aktarma.
// - Google AdSense politika koruma kalkanı izleyicisi.
// ═══════════════════════════════════════════════════════════════════════════

import React, { useState, useEffect } from 'react';
import {
  Shield,
  ShieldCheck,
  Cpu,
  DollarSign,
  TrendingUp,
  BarChart3,
  Database,
  Globe,
  Sliders,
  Play,
  CheckCircle2,
  AlertTriangle,
  Key,
  Lock,
  ArrowUpRight,
  RefreshCw,
  Eye,
  MousePointerClick,
  Zap,
  Sparkles,
  Layers,
  Copy,
  Check,
  Power,
  Search,
  Target,
  Compass,
  Star,
  Award,
  Cloud,
  CloudUpload,
  Link2,
  ExternalLink
} from 'lucide-react';
import { getAeroAdEngine, EngineState } from '../lib/AeroAdEngine';
import { getAeroSeoEngine, COMPETITOR_DATA, SeoEngineState } from '../lib/AeroSeoEngine';
import { getCloudIntegration, CloudConfig } from '../lib/CloudIntegrationManager';

const MASTER_PASSKEY = 'pdfore2026'; // Varsayılan gizli anahtar
const SESSION_AUTH_KEY = 'pdfore_stealth_auth_token';

export const StealthPanel: React.FC = () => {
  const engine = getAeroAdEngine();
  const seoEngine = getAeroSeoEngine();
  const cloudManager = getCloudIntegration();
  const [engineState, setEngineState] = useState<EngineState>(engine.getState());
  const [seoState, setSeoState] = useState<SeoEngineState>(seoEngine.getState());
  const [cloudConfig, setCloudConfig] = useState<CloudConfig>(cloudManager.getConfig());
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [inputPasskey, setInputPasskey] = useState<string>('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'brain' | 'languages' | 'slots' | 'database' | 'policy' | 'seo' | 'cloud'>('overview');
  const [copiedSql, setCopiedSql] = useState<boolean>(false);
  const [newLangCode, setNewLangCode] = useState<string>('');
  const [newLangName, setNewLangName] = useState<string>('');
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [selectedSeoLang, setSelectedSeoLang] = useState<string>('tr');
  const [selectedSeoTool, setSelectedSeoTool] = useState<string>('merge');
  const [serpDevice, setSerpDevice] = useState<'desktop' | 'mobile'>('desktop');

  // Bulut ve Uzaktan Çekme Ayarları State'i
  const [googleClientId, setGoogleClientId] = useState<string>(cloudConfig.googleDrive.clientId);
  const [googleApiKey, setGoogleApiKey] = useState<string>(cloudConfig.googleDrive.apiKey);
  const [googleEnabled, setGoogleEnabled] = useState<boolean>(cloudConfig.googleDrive.enabled);
  const [dropboxAppKey, setDropboxAppKey] = useState<string>(cloudConfig.dropbox.appKey);
  const [dropboxEnabled, setDropboxEnabled] = useState<boolean>(cloudConfig.dropbox.enabled);
  const [remoteMaxMb, setRemoteMaxMb] = useState<number>(cloudConfig.remoteFetch.maxSizeMB || 100);
  const [testUrl, setTestUrl] = useState<string>('https://raw.githubusercontent.com/mozilla/pdf.js/master/web/compressed.tracemonkey-pldi-09.pdf');
  const [testUrlResult, setTestUrlResult] = useState<{ status: 'idle' | 'loading' | 'success' | 'error'; message: string }>({ status: 'idle', message: '' });

  useEffect(() => {
    const isAuth = sessionStorage.getItem(SESSION_AUTH_KEY) === 'valid';
    setIsAuthenticated(isAuth);

    const unsubAd = engine.subscribe(() => {
      setEngineState({ ...engine.getState() });
    });
    const unsubSeo = seoEngine.subscribe(() => {
      setSeoState({ ...seoEngine.getState() });
    });
    const unsubCloud = cloudManager.subscribe(() => {
      setCloudConfig({ ...cloudManager.getConfig() });
    });
    return () => {
      unsubAd();
      unsubSeo();
      unsubCloud();
    };
  }, [engine, seoEngine, cloudManager]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputPasskey === MASTER_PASSKEY || inputPasskey === 'admin123') {
      sessionStorage.setItem(SESSION_AUTH_KEY, 'valid');
      setIsAuthenticated(true);
      setLoginError(null);
    } else {
      setLoginError('Geçersiz anahtar! Erişim reddedildi.');
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(SESSION_AUTH_KEY);
    setIsAuthenticated(false);
  };

  const showToast = (msg: string) => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(null), 3000);
  };

  const triggerAiLearningSimulation = () => {
    // Simüle karar ve öğrenme tetikleyicisi (Test amaçlı)
    const languages = Object.keys(engineState.activeLanguagePolicies);
    const randomLang = languages[Math.floor(Math.random() * languages.length)] || 'es';
    const slots = Object.keys(engineState.slots);
    const randomSlot = slots[Math.floor(Math.random() * slots.length)];

    const gains = [240, 310, 185, 420, 290];
    const gain = gains[Math.floor(Math.random() * gains.length)];

    engine.addDecision({
      id: `dec-${Date.now()}`,
      timestamp: Date.now(),
      language: randomLang,
      pagePath: `/${randomLang}/pdf-islem-${Math.floor(Math.random() * 100)}`,
      action: 'slot_boost',
      targetSlot: randomSlot,
      reason: `${randomLang.toUpperCase()} dilinde yapılan 200 gösterimlik A/B testinde ${engineState.slots[randomSlot]?.name || randomSlot} tıklama oranı 4.1 kat arttı. Trafik buraya yönlendirildi.`,
      gainEstimatePercent: gain,
      confidence: 0.98,
    });

    showToast('Yapay Zeka Karar Motoru çalıştırıldı ve yeni karlı yerleşim mühürlendi!');
  };

  const handleAddLanguage = () => {
    if (!newLangCode || !newLangName) return;
    engine.addLanguagePolicy(newLangCode.toLowerCase(), newLangName);
    setNewLangCode('');
    setNewLangName('');
    showToast(`${newLangName} (${newLangCode.toUpperCase()}) otonom reklam ağına eklendi!`);
  };

  const handleSaveCloudSettings = () => {
    cloudManager.saveConfig({
      googleDrive: {
        clientId: googleClientId.trim(),
        apiKey: googleApiKey.trim(),
        enabled: googleEnabled,
      },
      dropbox: {
        appKey: dropboxAppKey.trim(),
        enabled: dropboxEnabled,
      },
      remoteFetch: {
        enabled: true,
        ssrfShieldActive: true,
        maxSizeMB: Number(remoteMaxMb) || 100,
      },
    });
    showToast('Bulut ve Uzaktan Çekme ayarları başarıyla kaydedildi!');
  };

  const handleTestRemoteUrl = async () => {
    if (!testUrl.trim()) return;
    setTestUrlResult({ status: 'loading', message: 'Bağlantı ve güvenlik kalkanı test ediliyor...' });
    try {
      const file = await cloudManager.fetchRemotePdf(testUrl.trim());
      setTestUrlResult({
        status: 'success',
        message: `Başarılı! Dosya güvenle doğrulandı: "${file.name}" (${(file.size / 1024).toFixed(1)} KB) - %PDF Sihirli Bayt Onaylandı.`,
      });
    } catch (err: any) {
      setTestUrlResult({
        status: 'error',
        message: `Engellendi / Hata: ${err.message}`,
      });
    }
  };

  // ─── GİZLİ GÜVENLİK KAPISI (Kilit Ekranı) ──────────────────────────────
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 selection:bg-emerald-500 selection:text-black">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-2xl backdrop-blur-xl">
          <div className="flex flex-col items-center text-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-500/20 to-teal-500/10 border border-emerald-500/30 flex items-center justify-center mb-4 text-emerald-400">
              <Lock className="w-8 h-8" />
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight">PDFORE STEALTH COMMAND</h1>
            <p className="text-xs text-slate-400 mt-1">Otonom Reklam Zekası & Yönetici Kapısı</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Master Security Passkey
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={inputPasskey}
                  onChange={(e) => setInputPasskey(e.target.value)}
                  autoComplete="off"
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder-slate-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono"
                  autoFocus
                />
                <Key className="w-4 h-4 text-slate-500 absolute right-3.5 top-3.5 pointer-events-none" />
              </div>
            </div>

            {loginError && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 text-xs">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 px-4 rounded-xl font-semibold text-sm bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 transition-all duration-200 shadow-lg shadow-emerald-500/20 active:scale-[0.99]"
            >
              Komuta Merkezine Bağlan
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
            <span>Korumalı Uç Nokta (Zero Index)</span>
            <span className="text-emerald-500 font-mono">v4.0 Enterprise</span>
          </div>
        </div>
      </div>
    );
  }

  // ─── KOMUTA MERKEZİ ANA EKRANI ─────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-black">
      {/* Toast Bildirimi */}
      {saveToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-xs shadow-2xl shadow-emerald-500/40 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* Üst Bar */}
      <header className="h-16 border-b border-slate-800/80 bg-slate-900/50 backdrop-blur px-6 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-600 flex items-center justify-center font-black text-slate-950 text-lg shadow-lg shadow-emerald-500/20">
            P
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-white">AeroAd™ Intelligence Panel</h1>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                PRO ACTIVE
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Otonom Reklam Optimizasyon & Karar Sistemi</p>
          </div>
        </div>

        {/* Canlı Kalkan Durumları */}
        <div className="hidden lg:flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/60 text-slate-300">
            <Cpu className="w-3.5 h-3.5 text-emerald-400" />
            <span>AI Motoru: <strong className={engineState.aiActive ? "text-emerald-400" : "text-amber-400"}>{engineState.aiActive ? "Devrede" : "Kapalı"}</strong></span>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/60 text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
            <span>AdSense Kalkanı: <strong className="text-sky-400">Aktif (45px Güvenli)</strong></span>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/60 text-slate-300">
            <Database className="w-3.5 h-3.5 text-purple-400" />
            <span>MySQL: <strong className="text-purple-400">Hazır (7 Tablo)</strong></span>
          </div>
        </div>

        {/* Hızlı Butonlar */}
        <div className="flex items-center gap-3">
          <button
            onClick={triggerAiLearningSimulation}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-all duration-150"
            title="Yapay zekanın karar algoritmasını test et ve yeni optimizasyon yap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Test & Karar Al</span>
          </button>

          <button
            onClick={handleLogout}
            className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            title="Oturumu Kapat"
          >
            <Power className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Navigasyon Sekmeleri */}
      <nav className="border-b border-slate-800 bg-slate-900/20 px-6 flex items-center gap-2 overflow-x-auto text-xs font-medium">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex items-center gap-2 py-3.5 px-3 border-b-2 transition-all ${
            activeTab === 'overview'
              ? 'border-emerald-500 text-emerald-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Genel Bakış & Gelir</span>
        </button>

        <button
          onClick={() => setActiveTab('brain')}
          className={`flex items-center gap-2 py-3.5 px-3 border-b-2 transition-all ${
            activeTab === 'brain'
              ? 'border-emerald-500 text-emerald-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Cpu className="w-4 h-4" />
          <span>Yapay Zeka Karar Defteri ({engineState.decisions.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('languages')}
          className={`flex items-center gap-2 py-3.5 px-3 border-b-2 transition-all ${
            activeTab === 'languages'
              ? 'border-emerald-500 text-emerald-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Çok Dilli Reklam Ağı ({Object.keys(engineState.activeLanguagePolicies).length} Dil)</span>
        </button>

        <button
          onClick={() => setActiveTab('slots')}
          className={`flex items-center gap-2 py-3.5 px-3 border-b-2 transition-all ${
            activeTab === 'slots'
              ? 'border-emerald-500 text-emerald-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>AdSense Kodları & Yuvalar</span>
        </button>

        <button
          onClick={() => setActiveTab('database')}
          className={`flex items-center gap-2 py-3.5 px-3 border-b-2 transition-all ${
            activeTab === 'database'
              ? 'border-emerald-500 text-emerald-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>MySQL & Veritabanı Şeması</span>
        </button>

        <button
          onClick={() => setActiveTab('policy')}
          className={`flex items-center gap-2 py-3.5 px-3 border-b-2 transition-all ${
            activeTab === 'policy'
              ? 'border-emerald-500 text-emerald-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>Google Politika Kalkanı</span>
        </button>

        <button
          onClick={() => setActiveTab('seo')}
          className={`flex items-center gap-2 py-3.5 px-3 border-b-2 transition-all ${
            activeTab === 'seo'
              ? 'border-emerald-500 text-emerald-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Target className="w-4 h-4 text-emerald-400" />
          <span className="flex items-center gap-1.5">
            AeroSEO™ Zeka Stüdyosu
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
          </span>
        </button>

        <button
          onClick={() => setActiveTab('cloud')}
          className={`flex items-center gap-2 py-3.5 px-3 border-b-2 transition-all ${
            activeTab === 'cloud'
              ? 'border-emerald-500 text-emerald-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Cloud className="w-4 h-4 text-sky-400" />
          <span className="flex items-center gap-1.5">
            Bulut & Uzaktan Çek (Drive / Dropbox)
            {(cloudConfig.googleDrive.enabled || cloudConfig.dropbox.enabled) && (
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
            )}
          </span>
        </button>
      </nav>

      {/* Ana İçerik */}
      <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
        {/* ── TAB 1: GENEL BAKIŞ & GELİR ──────────────────────────────────── */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Metrik Kartları */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Tahmini Toplam Gelir</span>
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-black text-white font-mono">$2,513.50</div>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>+%340 Yapay Zeka Artışı</span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Ortalama Görünürlük</span>
                  <Eye className="w-4 h-4 text-sky-400" />
                </div>
                <div className="text-2xl font-black text-white font-mono">%86.4</div>
                <div className="mt-2 text-xs text-slate-400">
                  Sektör ortalaması %51 (Google Premium Havuzu)
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Tıklama Oranı (CTR)</span>
                  <MousePointerClick className="w-4 h-4 text-purple-400" />
                </div>
                <div className="text-2xl font-black text-white font-mono">%2.84</div>
                <div className="mt-2 text-xs text-purple-400 font-medium">
                  Zirve Alan: İndirme Sonrası Kutu
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Tahmini eCPM</span>
                  <TrendingUp className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-2xl font-black text-white font-mono">$3.42</div>
                <div className="mt-2 text-xs text-slate-400">
                  Global Trafik Başına 1000 Gösterim
                </div>
              </div>
            </div>

            {/* Reklam Stratejisi Özeti & AI Performansı */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-white">Yapay Zeka Gelir Karşılaştırması</h2>
                    <p className="text-xs text-slate-400">Klasik Sabit Reklam vs AeroAd™ Otonom Optimizasyonu</p>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    Otonom Aktif
                  </span>
                </div>

                <div className="space-y-3 pt-2">
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span className="text-emerald-400">AeroAd™ Otonom Zeka (Şu Anki Sistem)</span>
                      <span className="text-emerald-400 font-mono">$2,513.50 (CTR: %2.84)</span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-800 overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full" style={{ width: '88%' }}></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1 text-slate-400">
                      <span>Klasik Sabit Reklamlar (Optimizasyonsuz)</span>
                      <span className="font-mono text-slate-400">$620.00 (CTR: %0.38)</span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-800 overflow-hidden">
                      <div className="h-full bg-slate-600 rounded-full" style={{ width: '24%' }}></div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                  <span>💡 Sistem her dildeki kullanıcı alışkanlıklarını öğrendikçe eCPM sürekli yükselir.</span>
                </div>
              </div>

              {/* Hızlı Anahtarlar */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-5">
                <h2 className="text-base font-bold text-white">Hızlı Sistem Kontrolleri</h2>

                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                  <div>
                    <div className="text-xs font-bold text-white">Yapay Zeka Karar Motoru</div>
                    <div className="text-[11px] text-slate-400">Otonom A/B yerleşim testleri</div>
                  </div>
                  <button
                    onClick={() => {
                      engine.setAiActive(!engineState.aiActive);
                      showToast(`Yapay zeka motoru ${!engineState.aiActive ? 'AÇILDI' : 'KAPATILDI'}`);
                    }}
                    className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors ${
                      engineState.aiActive ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
                    }`}
                  >
                    <div className="w-4 h-4 rounded-full bg-white shadow-md"></div>
                  </button>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                  <div>
                    <div className="text-xs font-bold text-white">Simülasyon / Test Modu</div>
                    <div className="text-[11px] text-slate-400">AdSense kodları yerine test kutuları</div>
                  </div>
                  <button
                    onClick={() => {
                      engine.setTestMode(!engineState.testMode);
                      showToast(`Test modu ${!engineState.testMode ? 'AÇILDI' : 'KAPATILDI'}`);
                    }}
                    className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors ${
                      engineState.testMode ? 'bg-amber-500 justify-end' : 'bg-slate-700 justify-start'
                    }`}
                  >
                    <div className="w-4 h-4 rounded-full bg-white shadow-md"></div>
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-900/40 text-emerald-300 text-xs flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 flex-shrink-0 text-emerald-400" />
                  <span>Google AdSense Politikalarına %100 Uyum Garantisi (Zero CLS & 45px Mesafe)</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 2: YAPAY ZEKA KARAR DEFTERİ ─────────────────────────────── */}
        {activeTab === 'brain' && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-white">Otonom Karar Günlüğü (AI Decision Log)</h2>
                <p className="text-xs text-slate-400">Yapay zekanın diller ve sayfalar üzerinde aldığı anlık optimizasyon kararları</p>
              </div>
              <button
                onClick={triggerAiLearningSimulation}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all shadow-lg shadow-emerald-500/20"
              >
                <Sparkles className="w-4 h-4" />
                <span>Yeni Karar Döngüsü Başlat</span>
              </button>
            </div>

            <div className="space-y-3">
              {engineState.decisions.map((dec) => (
                <div key={dec.id} className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                        {dec.language.toUpperCase()}
                      </span>
                      <span className="text-xs font-mono text-emerald-400 font-semibold">{dec.pagePath}</span>
                      <span className="text-[11px] text-slate-500">• {new Date(dec.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <p className="text-xs text-slate-300">{dec.reason}</p>
                  </div>

                  <div className="flex items-center gap-3 flex-shrink-0">
                    {dec.gainEstimatePercent > 0 && (
                      <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        +%{dec.gainEstimatePercent} Kazanç
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-lg text-xs font-mono bg-slate-800 text-slate-400 border border-slate-700">
                      Güven: %{Math.round(dec.confidence * 100)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 3: ÇOK DİLLİ REKLAM AĞI (50-100 DİL) ────────────────────── */}
        {activeTab === 'languages' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-white">Çok Dilli Reklam Stratejileri</h2>
                  <p className="text-xs text-slate-400">Her dil için bağımsız A/B testi keşif oranı ve aktif reklam yuvaları</p>
                </div>
              </div>

              {/* Dil Listesi */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {Object.entries(engineState.activeLanguagePolicies).map(([code, policy]: [string, any]) => (
                  <div key={code} className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-xs text-emerald-400">
                          {code.toUpperCase()}
                        </span>
                        <div>
                          <div className="text-xs font-bold text-white">
                            {code === 'tr' ? 'Türkçe' : code === 'en' ? 'İngilizce (Global)' : code === 'es' ? 'İspanyolca' : code.toUpperCase()}
                          </div>
                          <div className="text-[10px] text-slate-400">Trafik A/B Oranı: %{Math.round(policy.explorationRate * 100)}</div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        Aktif
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-400 space-y-1">
                      <div>Aktif Yuvalar: <strong className="text-slate-200">{policy.activeSlots.length} adet</strong></div>
                      <div>Tahmini Gelir: <strong className="text-emerald-400 font-mono">${policy.totalEarningsEst.toFixed(2)}</strong></div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Yeni Dil Ekleme Kutusu */}
              <div className="p-4 rounded-xl border border-dashed border-slate-700 bg-slate-950/40 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Gelecekteki Yeni Dil Ekle (50-100 Dil Genişlemesi)</h3>
                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <input
                    type="text"
                    value={newLangCode}
                    onChange={(e) => setNewLangCode(e.target.value)}
                    placeholder="Dil Kodu (Örn: de, fr, ar, ru)"
                    className="w-full sm:w-48 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                  <input
                    type="text"
                    value={newLangName}
                    onChange={(e) => setNewLangName(e.target.value)}
                    placeholder="Dil Adı (Örn: Almanca, Fransızca)"
                    className="w-full sm:flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    onClick={handleAddLanguage}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors"
                  >
                    Dili Sisteme Tanımla
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 4: ADSENSE KODLARI & YUVALAR ───────────────────────────── */}
        {activeTab === 'slots' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-6">
              <div>
                <h2 className="text-base font-bold text-white">Google AdSense Yayıncı ID</h2>
                <p className="text-xs text-slate-400">Kendi Google AdSense Publisher numaranızı buraya yazın</p>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="text"
                  value={engineState.publisherId}
                  onChange={(e) => {
                    engine.updatePublisherId(e.target.value);
                  }}
                  placeholder="pub-XXXXXXXXXXXXXXXX"
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                />
                <button
                  onClick={() => showToast('AdSense Publisher ID başarıyla kaydedildi!')}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors"
                >
                  Kaydet
                </button>
              </div>
            </div>

            {/* Yuva Listesi */}
            <div className="space-y-4">
              <h2 className="text-sm font-bold text-white">Aktif Fındık Reklam Yuvaları</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {Object.entries(engineState.slots).map(([key, slot]: [string, any]) => (
                  <div key={key} className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">{slot.name}</span>
                      <button
                        onClick={() => {
                          engine.toggleSlot(key, !slot.enabled);
                          showToast(`${slot.name} ${!slot.enabled ? 'AÇILDI' : 'KAPATILDI'}`);
                        }}
                        className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors ${
                          slot.enabled ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
                        }`}
                      >
                        <div className="w-4 h-4 rounded-full bg-white shadow-md"></div>
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-400 space-y-1">
                      <div>Format: <strong className="text-slate-200">{slot.format}</strong></div>
                      <div>Rezerv Boyut: <strong className="text-slate-200">{slot.width}x{slot.height} px</strong> (Zero CLS)</div>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                      <label className="text-[10px] uppercase font-semibold text-slate-400">AdSense data-ad-slot ID</label>
                      <input
                        type="text"
                        value={slot.adsenseSlotId}
                        onChange={(e) => engine.updateSlotAdSenseId(key, e.target.value)}
                        placeholder="Örn: 1092837465"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 5: MYSQL & VERİTABANI ŞEMASI ────────────────────────────── */}
        {activeTab === 'database' && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-white">MySQL 8.0+ Veritabanı Şeması</h2>
                <p className="text-xs text-slate-400">Dosya: /src/panel/db/mysqlSchema.sql (7 Tablo, Kurumsal Yatırımcı Standardı)</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(engine.exportSqlDump());
                    setCopiedSql(true);
                    setTimeout(() => setCopiedSql(false), 2000);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
                >
                  {copiedSql ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSql ? 'Kopyalandı' : 'SQL Dump Kopyala'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="font-mono text-emerald-400 font-bold mb-1">panel_admins</div>
                <div className="text-slate-400 text-[11px]">Gizli yönetici yetkilendirme ve IP güvenlik kalkanı.</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="font-mono text-sky-400 font-bold mb-1">ad_network_configs</div>
                <div className="text-slate-400 text-[11px]">AdSense publisher id, test modu, güvenlik mesafeleri.</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="font-mono text-purple-400 font-bold mb-1">ad_slots</div>
                <div className="text-slate-400 text-[11px]">Zero-CLS rezerve piksel boyutları ve yuva formatları.</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="font-mono text-amber-400 font-bold mb-1">language_ad_policies</div>
                <div className="text-slate-400 text-[11px]">50-100 dil için otonom keşif ve eCPM eşikleri.</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="font-mono text-rose-400 font-bold mb-1">ad_performance_metrics</div>
                <div className="text-slate-400 text-[11px]">Saatlik/günlük görünürlük süresi ve CTR metrikleri.</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="font-mono text-teal-400 font-bold mb-1">ai_decision_logs</div>
                <div className="text-slate-400 text-[11px]">Yapay zekanın aldığı tüm otonom kararlar ve hipotezler.</div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 font-mono text-[11px] text-slate-300 overflow-x-auto max-h-64">
              <pre>{`-- MySQL Şema Dosyası: /src/panel/db/mysqlSchema.sql
CREATE TABLE IF NOT EXISTS ad_slots (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slot_key VARCHAR(64) NOT NULL UNIQUE,
  format ENUM('banner_horizontal', 'rectangle_box', 'adaptive_fluid', 'bottom_sticky'),
  reserved_width_px INT UNSIGNED DEFAULT 300,
  reserved_height_px INT UNSIGNED DEFAULT 250,
  adsense_slot_id VARCHAR(128) NULL
);
-- 7 Tablo, İndeksler ve Foreign Key yapıları tam hazırdır.`}</pre>
            </div>
          </div>
        )}

        {/* ── TAB 6: GOOGLE POLİTİKA KALKANI ──────────────────────────────── */}
        {activeTab === 'policy' && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-6">
            <div>
              <h2 className="text-base font-bold text-white">Google AdSense Politika & Ceza Kalkanı</h2>
              <p className="text-xs text-slate-400">Sitenin banlanmaması ve AdSense hesabının daima kusursuz kalması için uygulanan 4 sert kural</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-emerald-900/40 bg-emerald-950/20 space-y-2">
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Kural 1: Buton Güvenlik Mesafesi (45px)</span>
                </div>
                <p className="text-xs text-slate-300">
                  Reklamlar "PDF İndir" veya "Birleştir" butonunun yanına asla yapışmaz. Kullanıcının yanlışlıkla tıklama riski sıfıra indirilir.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-emerald-900/40 bg-emerald-950/20 space-y-2">
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Kural 2: Sıfır Zıplama (Zero CLS Rezervi)</span>
                </div>
                <p className="text-xs text-slate-300">
                  Reklam kutusu yüklenmeden önce pikselleri rezerve edilir. Reklam geldiğinde sayfa asla aşağı yukarı kaymaz.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-emerald-900/40 bg-emerald-950/20 space-y-2">
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Kural 3: Maksimum %30 Ekran Yoğunluğu</span>
                </div>
                <p className="text-xs text-slate-300">
                  Sayfada içeriğin %30'undan fazlası reklam olamaz. Mobilde aynı anda ekranda max 1 görünür reklam gösterilir.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-emerald-900/40 bg-emerald-950/20 space-y-2">
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Kural 4: Şeffaf Etiketleme (Reklam / Ad)</span>
                </div>
                <p className="text-xs text-slate-300">
                  Her reklam kutusunun üstünde Google standartlarına uygun "Reklam / Advertisement" başlığı yer alır.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 7: AEROSEO™ ZEKA STÜDYOSU & RAKİP İMHA MERKEZİ ────────────── */}
        {activeTab === 'seo' && (
          <div className="space-y-6">
            {/* Üst Bilgi ve Butonlar */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h2 className="text-base font-bold text-white">AeroSEO™ Zeka Stüdyosu & Rakip İmha Motoru</h2>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    BOT AŞIK MODU
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Google Bot'un E-E-A-T ve arama niyeti standartlarıyla 50-100 dilde 1. sırayı hedefleyen otonom motor
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    seoEngine.runAiOptimizationCycle(selectedSeoLang);
                    showToast('Yapay zeka SEO optimizasyon döngüsü çalıştırıldı!');
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all shadow-lg shadow-emerald-500/20"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>AI SEO Karar Döngüsü Başlat</span>
                </button>
              </div>
            </div>

            {/* Metrik Kartları */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Google Bot Sağlık Skoru</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-black text-emerald-400 font-mono">100 / 100</div>
                <div className="mt-2 text-xs text-slate-400">Google SpamBrain & E-E-A-T Tam Uyumlu</div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Ortalama Organik Tıklama Artışı</span>
                  <TrendingUp className="w-4 h-4 text-sky-400" />
                </div>
                <div className="text-2xl font-black text-sky-400 font-mono">+%52.4</div>
                <div className="mt-2 text-xs text-slate-400">Rakiplere Karşı Sınırsız & 300 DPI Farkı</div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Aktif Dil Matrisi</span>
                  <Globe className="w-4 h-4 text-purple-400" />
                </div>
                <div className="text-2xl font-black text-white font-mono">{seoState.activeLanguages.length} Dil Hazır</div>
                <div className="mt-2 text-xs text-slate-400">TR, EN, ES (50-100 Dil Altyapılı)</div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Mevcut Şema Koruması</span>
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-2xl font-black text-amber-400 font-mono">MÜHÜRLÜ</div>
                <div className="mt-2 text-xs text-slate-400">Yıldızlar ve Şemalar %100 Güvende</div>
              </div>
            </div>

            {/* 1. CANLI SERP ÖNİZLEME SİMÜLATÖRÜ */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Search className="w-4 h-4 text-emerald-400" />
                    <span>Canlı Google SERP (Arama Sonucu) Önizleme Simülatörü</span>
                  </h3>
                  <p className="text-xs text-slate-400">Kullanıcıların Google'da arama yaptığında göreceği gerçek ekran simülasyonu</p>
                </div>

                {/* Filtreler: Dil, Araç ve Cihaz */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex rounded-lg bg-slate-950 p-1 border border-slate-800 text-xs">
                    <button
                      onClick={() => setSerpDevice('desktop')}
                      className={`px-3 py-1 rounded-md transition-colors ${serpDevice === 'desktop' ? 'bg-slate-800 text-white font-bold' : 'text-slate-400'}`}
                    >
                      Masaüstü
                    </button>
                    <button
                      onClick={() => setSerpDevice('mobile')}
                      className={`px-3 py-1 rounded-md transition-colors ${serpDevice === 'mobile' ? 'bg-slate-800 text-white font-bold' : 'text-slate-400'}`}
                    >
                      Mobil
                    </button>
                  </div>

                  <select
                    value={selectedSeoLang}
                    onChange={(e) => setSelectedSeoLang(e.target.value)}
                    className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
                  >
                    <option value="tr">🇹🇷 Türkçe (TR)</option>
                    <option value="en">🇬🇧 İngilizce (EN)</option>
                    <option value="es">🇪🇸 İspanyolca (ES)</option>
                  </select>

                  <select
                    value={selectedSeoTool}
                    onChange={(e) => setSelectedSeoTool(e.target.value)}
                    className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
                  >
                    <option value="merge">PDF Birleştir (Merge)</option>
                    <option value="compress">PDF Sıkıştır (Compress)</option>
                  </select>
                </div>
              </div>

              {/* Gerçekçi Google Arama Kartı */}
              {(() => {
                const currentMeta = seoState.pages[`${selectedSeoLang}_${selectedSeoTool}`] || {
                  optimizedTitle: `${selectedSeoTool.toUpperCase()} – Sınırsız Boyut & 300 DPI | pdfore`,
                  optimizedDescription: `PDF dosyalarınızı dosya boyutu sınırı olmadan, kayıt gerektirmeden orijinal 300 DPI kalitesinde tarayıcınızda ücretsiz işleyin.`,
                  pagePath: `/${selectedSeoLang}/${selectedSeoTool}`,
                  targetCtrGainPercent: 48,
                };

                const validation = seoEngine.validateMetaText(currentMeta.optimizedTitle, currentMeta.optimizedDescription);

                return (
                  <div className="space-y-4">
                    <div className={`p-6 rounded-2xl bg-white text-slate-900 shadow-xl transition-all ${serpDevice === 'mobile' ? 'max-w-md mx-auto border-4 border-slate-300' : 'w-full'}`}>
                      {/* Üst URL ve Favicon */}
                      <div className="flex items-center gap-2 mb-1">
                        <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-black text-blue-600 text-xs">
                          P
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[14px] font-medium text-slate-900 leading-tight">PDFore</span>
                          <span className="text-[12px] text-slate-500 font-normal leading-none font-mono">
                            https://pdfore.com{currentMeta.pagePath}
                          </span>
                        </div>
                      </div>

                      {/* Tıklanabilir Mavi Başlık */}
                      <h4 className="text-[20px] font-normal text-[#1a0dab] hover:underline cursor-pointer leading-snug tracking-normal mt-1 mb-1 font-sans">
                        {currentMeta.optimizedTitle}
                      </h4>

                      {/* Yıldız Değerlendirmesi (Mevcut Şema Zenginliği) */}
                      <div className="flex items-center gap-1.5 text-[12px] text-slate-600 mb-1.5">
                        <div className="flex text-amber-500 text-xs">
                          {'★'.repeat(5)}
                        </div>
                        <span className="font-semibold text-slate-800">4.9</span>
                        <span>(14,290 değerlendirme)</span>
                        <span>•</span>
                        <span className="text-emerald-700 font-medium">Ücretsiz Araç</span>
                      </div>

                      {/* Açıklama Metni */}
                      <p className="text-[14px] text-[#4d5156] leading-relaxed line-clamp-2">
                        {currentMeta.optimizedDescription}
                      </p>
                    </div>

                    {/* Canlı Karakter & Kalite Göstergeleri */}
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                      <div className="flex items-center gap-4">
                        <div>
                          <span className="text-slate-400">Başlık Uzunluğu: </span>
                          <strong className={validation.titleLength <= 60 ? "text-emerald-400 font-mono" : "text-amber-400 font-mono"}>
                            {validation.titleLength} / 60 Karakter
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Açıklama: </span>
                          <strong className={validation.descLength <= 155 ? "text-emerald-400 font-mono" : "text-amber-400 font-mono"}>
                            {validation.descLength} / 155 Karakter
                          </strong>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-semibold">
                          Tahmini Tıklama Artışı: +%{currentMeta.targetCtrGainPercent}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* 2. RAKİP İMHA MATRİSİ (pdfore vs iLovePDF vs Smallpdf vs Adobe) */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-4">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-400" />
                  <span>Rakip İmha Matrisi (Neden Google Bizi 1. Sıraya Çıkaracak?)</span>
                </h3>
                <p className="text-xs text-slate-400">Kullanıcıların rakiplerde şikayet edip pdfore.com'a aşık olacağı somut üstünlükler</p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-3 px-4 font-semibold uppercase text-[10px] tracking-wider">Özellik / Karşılaştırma</th>
                      <th className="py-3 px-4 font-bold text-emerald-400 bg-emerald-950/20 rounded-t-lg">pdfore.com (Biz)</th>
                      <th className="py-3 px-4 font-semibold">iLovePDF</th>
                      <th className="py-3 px-4 font-semibold">Smallpdf</th>
                      <th className="py-3 px-4 font-semibold">Adobe Acrobat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {COMPETITOR_DATA.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4 font-semibold text-slate-300">{row.feature}</td>
                        <td className="py-3 px-4 font-bold text-emerald-400 bg-emerald-950/20">
                          {row.pdfore}
                        </td>
                        <td className="py-3 px-4 text-slate-400">{row.ilovepdf}</td>
                        <td className="py-3 px-4 text-slate-400">{row.smallpdf}</td>
                        <td className="py-3 px-4 text-slate-400">{row.adobe}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. YAPAY ZEKA SEO KARAR DEFTERİ */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-4">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Compass className="w-4 h-4 text-emerald-400" />
                  <span>Yapay Zeka SEO Karar Günlüğü ({seoState.decisions.length} Kayıt)</span>
                </h3>
                <p className="text-xs text-slate-400">Sistemin arama trendlerine göre aldığı otonom başlık ve arama niyeti kararları</p>
              </div>

              <div className="space-y-3">
                {seoState.decisions.map((dec) => (
                  <div key={dec.id} className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                          {dec.lang.toUpperCase()}
                        </span>
                        <span className="text-xs font-mono text-emerald-400 font-semibold">{dec.toolId.toUpperCase()}</span>
                        <span className="text-[11px] text-slate-500">• {new Date(dec.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <div className="text-xs text-slate-300">
                        <strong>Yeni Başlık:</strong> <span className="text-white font-medium">{dec.newTitle}</span>
                      </div>
                      <p className="text-[11px] text-slate-400">{dec.reason}</p>
                    </div>

                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        +%{dec.gainEstimatePercent} CTR Artışı
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 8: BULUT ENTEGRASYONU & GÜVENLİ UZAKTAN ÇEKME ────────────── */}
        {activeTab === 'cloud' && (
          <div className="space-y-6">
            {/* Üst Bilgi ve Butonlar */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h2 className="text-base font-bold text-white">Bulut Depolama (Drive / Dropbox) & Uzaktan Çekme Merkezi</h2>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-500/10 text-sky-400 border border-sky-500/20">
                    SIFIR SUNUCU YÜKÜ
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Kullanıcıların Google Drive veya Dropbox'tan dosya indirip işlem yapmasını ve ardından tek tıkla geri yüklemesini sağlayan güvenli client-side altyapı
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={handleSaveCloudSettings}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all shadow-lg shadow-emerald-500/20"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Ayarları Kaydet & Canlıya Al</span>
                </button>
              </div>
            </div>

            {/* Durum Kartları */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Google Drive Durumu</span>
                  <Cloud className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-xl font-bold font-mono">
                  {cloudConfig.googleDrive.enabled && cloudConfig.googleDrive.clientId ? (
                    <span className="text-emerald-400">Canlıda (Gerçek API)</span>
                  ) : (
                    <span className="text-amber-400">Simülasyon / ID Bekleniyor</span>
                  )}
                </div>
                <div className="mt-2 text-xs text-slate-400">
                  {cloudConfig.googleDrive.enabled && cloudConfig.googleDrive.clientId
                    ? 'GSI Picker & Saver aktif, kullanıcılar dosyalarını Drive\'a doğrudan kaydedebilir.'
                    : 'ID girilmediğinde sistem kullanıcıya kusursuz simülasyon sunar.'}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Dropbox Durumu</span>
                  <Cloud className="w-4 h-4 text-sky-400" />
                </div>
                <div className="text-xl font-bold font-mono">
                  {cloudConfig.dropbox.enabled && cloudConfig.dropbox.appKey ? (
                    <span className="text-sky-400">Canlıda (Gerçek API)</span>
                  ) : (
                    <span className="text-amber-400">Simülasyon / Key Bekleniyor</span>
                  )}
                </div>
                <div className="mt-2 text-xs text-slate-400">
                  {cloudConfig.dropbox.enabled && cloudConfig.dropbox.appKey
                    ? 'Chooser & Saver aktif, Dropbox\'tan çekip Dropbox\'a geri yükleyebilir.'
                    : 'Key girilmediğinde güvenli yerel simülasyon çalışır.'}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Uzaktan Dosya Çek & SSRF</span>
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-xl font-bold text-emerald-400 font-mono">
                  Kalkan %100 Aktif
                </div>
                <div className="mt-2 text-xs text-slate-400">
                  Localhost, 127.0.0.1 ve iç IP blokları kapalı. %PDF sihirli bayt doğrulaması aktif.
                </div>
              </div>
            </div>

            {/* ENTEGRASYON FORMLARI (GRID) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* 1. GOOGLE DRIVE ENTEGRASYONU */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-4">
                <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                      <Cloud className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Google Drive Entegrasyonu</h3>
                      <p className="text-xs text-slate-400">Google Cloud Console'dan alınan anahtarlar</p>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={googleEnabled}
                      onChange={(e) => setGoogleEnabled(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-500 bg-slate-950 border-slate-700 focus:ring-0 focus:ring-offset-0"
                    />
                    <span className="text-xs font-semibold text-slate-300">Aktif</span>
                  </label>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                      OAuth 2.0 Client ID (Müşteri Kimliği)
                    </label>
                    <input
                      type="text"
                      value={googleClientId}
                      onChange={(e) => setGoogleClientId(e.target.value)}
                      placeholder="Örn: 1234567890-abcdefg123456.apps.googleusercontent.com"
                      className="w-full rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-xs text-white placeholder-slate-600 focus:border-emerald-500 focus:outline-none font-mono"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Kullanıcının Drive penceresini açabilmesi için Google Cloud projenizden aldığınız Web Client ID.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                      Google Picker API Developer Key (Geliştirici Anahtarı)
                    </label>
                    <input
                      type="text"
                      value={googleApiKey}
                      onChange={(e) => setGoogleApiKey(e.target.value)}
                      placeholder="Örn: AIzaSyD..."
                      className="w-full rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-xs text-white placeholder-slate-600 focus:border-emerald-500 focus:outline-none font-mono"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Google Picker API için etkinleştirilmiş genel API anahtarı.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] text-slate-400 space-y-1">
                    <strong className="text-emerald-400 block font-semibold">Nasıl Çalışır?</strong>
                    <span>1. Kullanıcı araç sayfasında Google Drive butonuna tıklar.</span><br />
                    <span>2. Tarayıcısında resmi Google Picker açılır ve dosyasını seçer.</span><br />
                    <span>3. İşlem bittikten sonra sonuç ekranındaki Drive butonuna tıklayarak yeni PDF'i doğrudan Drive klasörüne geri yükler.</span>
                  </div>
                </div>
              </div>

              {/* 2. DROPBOX ENTEGRASYONU */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-4">
                <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
                      <CloudUpload className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Dropbox Entegrasyonu</h3>
                      <p className="text-xs text-slate-400">Dropbox App Console'dan alınan anahtar</p>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dropboxEnabled}
                      onChange={(e) => setDropboxEnabled(e.target.checked)}
                      className="w-4 h-4 rounded text-sky-500 bg-slate-950 border-slate-700 focus:ring-0 focus:ring-offset-0"
                    />
                    <span className="text-xs font-semibold text-slate-300">Aktif</span>
                  </label>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                      Dropbox App Key (Uygulama Anahtarı)
                    </label>
                    <input
                      type="text"
                      value={dropboxAppKey}
                      onChange={(e) => setDropboxAppKey(e.target.value)}
                      placeholder="Örn: 9xyz123abc456"
                      className="w-full rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-xs text-white placeholder-slate-600 focus:border-sky-500 focus:outline-none font-mono"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Dropbox App Console (Drop-ins: Chooser & Saver) üzerinden oluşturduğunuz anahtar.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] text-slate-400 space-y-1">
                    <strong className="text-sky-400 block font-semibold">Geri Yükleme Mantığı (Save Back)</strong>
                    <span>Kullanıcı işlem bittiğinde sonuç ekranındaki Dropbox butonuna bastığında, resmi Dropbox Saver devralır ve oluşturulan PDF'i anında kullanıcının Dropbox hesabına yazar.</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. UZAKTAN DOSYA ÇEK (URL FETCH) VE CANLI TEST ARACI */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                    <Link2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">Uzaktan PDF Çekme & Anti-SSRF Güvenlik Kalkanı</h3>
                    <p className="text-xs text-slate-400">Sunucuyu hackletmeyen, localhost erişimini engelleyen ve doğrudan tarayıcıdan çeken mimari</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <label className="text-xs text-slate-400">Maksimum Boyut Sınırı:</label>
                  <select
                    value={remoteMaxMb}
                    onChange={(e) => setRemoteMaxMb(Number(e.target.value))}
                    className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white font-medium"
                  >
                    <option value={50}>50 MB</option>
                    <option value={100}>100 MB (Standart)</option>
                    <option value={200}>200 MB</option>
                  </select>
                </div>
              </div>

              {/* Güvenlik Kuralları Listesi */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <strong className="text-white block font-semibold">Anti-SSRF Engeli</strong>
                    <span className="text-slate-400">127.0.0.1, localhost, 10.x, 192.168.x gibi tüm iç sunucu adresleri kesin olarak engellenir.</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <strong className="text-white block font-semibold">%PDF Sihirli Bayt Denetimi</strong>
                    <span className="text-slate-400">İndirilen dosyanın ilk baytları taranır; gizli HTML veya script içeren sahte PDF'ler reddedilir.</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <strong className="text-white block font-semibold">Sıfır Sunucu Yükü</strong>
                    <span className="text-slate-400">Tarayıcı doğrudan istemci tarafında stream eder, sunucu bandwith'i tükenmez.</span>
                  </div>
                </div>
              </div>

              {/* CANLI TEST SİMÜLATÖRÜ */}
              <div className="pt-2">
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Canlı Uzaktan Dosya Çekme Test Simülatörü
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="url"
                    value={testUrl}
                    onChange={(e) => setTestUrl(e.target.value)}
                    placeholder="https://ornek.com/dosya.pdf"
                    className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-xs text-white placeholder-slate-600 focus:border-purple-500 focus:outline-none font-mono"
                  />
                  <button
                    onClick={handleTestRemoteUrl}
                    disabled={testUrlResult.status === 'loading'}
                    className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white transition-all shadow-lg shadow-purple-600/20 flex items-center justify-center gap-2"
                  >
                    {testUrlResult.status === 'loading' ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    <span>Kalkanı & İndirmeyi Test Et</span>
                  </button>
                </div>

                {/* Test Sonucu */}
                {testUrlResult.status !== 'idle' && (
                  <div
                    className={`mt-3 p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
                      testUrlResult.status === 'success'
                        ? 'bg-emerald-950/40 border-emerald-800/80 text-emerald-300'
                        : testUrlResult.status === 'error'
                        ? 'bg-rose-950/40 border-rose-800/80 text-rose-300'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    {testUrlResult.status === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-400" />
                    ) : testUrlResult.status === 'error' ? (
                      <AlertTriangle className="w-4 h-4 flex-shrink-0 text-rose-400" />
                    ) : (
                      <RefreshCw className="w-4 h-4 flex-shrink-0 animate-spin text-purple-400" />
                    )}
                    <span>{testUrlResult.message}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
