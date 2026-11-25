import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Settings, User, FileText, Activity, Clock, LogOut } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { tools } from '../data/tools';
import { SEO } from '../components/SEO';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';

export default function Dashboard({ onNavigate }: { onNavigate: (route: string) => void }) {
  const { t } = useTranslation();
  const { user, logout, token } = useAuthStore();
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      onNavigate('home');
      return;
    }

    const fetchTasks = async () => {
      try {
        const { data, error } = await supabase
            .from('tasks')
            .select('*')
            .eq('user_id', user?.id)
            .order('created_at', { ascending: false })
            .limit(50);
            
        if (error) {
            // Tablo henuz Supabase'de olusturulmamadiysa sessizce gec, mock veriden dolayi hata vermesin
            if(error.code === '42P01') { 
                setTasks([]);
            } else {
                throw error;
            }
        } else {
            setTasks(data || []);
        }
      } catch (err) {
        console.error("Failed to fetch tasks", err);
      } finally {
        setLoading(false);
      }
    };

    fetchTasks();
  }, [user, token, onNavigate]);

  const handleLogout = () => {
    logout();
    onNavigate('home');
  };

  if (!user) return null;

  return (
    <div className="bg-slate-50 min-h-[80vh] py-12">
      <SEO 
        title={t('pages.dashboard.title')}
        description={t('pages.dashboard.description')}
        keywords={t('pages.dashboard.keywords')}
        canonical={`${window.location.origin}/dashboard`}
      />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        
        <div className="flex flex-col md:flex-row gap-8">
          {/* Sidebar */}
          <div className="w-full md:w-80 flex-shrink-0">
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-white rounded-[2rem] shadow-sm border border-slate-200 p-8"
            >
              <div className="flex flex-col items-center text-center border-b border-slate-100 pb-8 mb-8">
                <div className="w-24 h-24 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-4">
                  <User size={40} strokeWidth={2} />
                </div>
                <h2 className="text-2xl font-bold text-slate-800 tracking-tight">{user.name}</h2>
                <p className="text-slate-500 mt-1">{user.email}</p>
              </div>

              <div className="space-y-2">
                <button className="w-full flex items-center gap-3 px-4 py-3 bg-blue-50 text-blue-600 font-semibold rounded-xl transition-colors">
                  <Activity size={20} />
                  Aktivitelerim
                </button>
                <button className="w-full flex items-center gap-3 px-4 py-3 text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium rounded-xl transition-colors">
                  <Settings size={20} />
                  Hesap Ayarları
                </button>
                <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-3 text-rose-600 hover:bg-rose-50 font-medium rounded-xl transition-colors mt-8">
                  <LogOut size={20} />
                  Çıkış Yap
                </button>
              </div>
            </motion.div>
          </div>

          {/* Main Content */}
          <div className="flex-grow">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-[2rem] shadow-sm border border-slate-200 p-8 min-h-[500px]"
            >
              <h3 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                <Clock className="text-blue-500" /> Son İşlemler
              </h3>

              {loading ? (
                <div className="flex justify-center items-center h-64">
                   <div className="animate-spin w-8 h-8 rounded-full border-4 border-blue-100 border-t-blue-600"></div>
                </div>
              ) : tasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-slate-400">
                  <FileText size={48} className="mb-4 opacity-20" />
                  <p>Henüz hiçbir PDF işlemi yapmadınız.</p>
                  <button onClick={() => onNavigate('home')} className="mt-4 text-blue-600 font-semibold hover:underline">
                    Bir araç seçerek başlayın
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {tasks.map((task, idx) => {
                    const tool = tools.find(t => t.id === task.tool_type);
                    const ToolIcon = tool?.icon || FileText;
                    return (
                      <div key={idx} className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 hover:bg-slate-50 transition-colors">
                        <div className="flex items-center gap-4">
                          <div className={`p-3 rounded-xl ${tool ? tool.bg + ' ' + tool.color : 'bg-slate-100 text-slate-500'}`}>
                            <ToolIcon size={24} />
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-800">{tool ? tool.title : task.tool_type}</h4>
                            <p className="text-xs text-slate-500 mt-0.5">Durum: {task.status === 'completed' ? 'Tamamlandı' : task.status}</p>
                          </div>
                        </div>
                        <div className="text-sm font-medium text-slate-400 text-right">
                          {new Date(task.created_at).toLocaleDateString()}
                          <div className="text-xs font-normal">{new Date(task.created_at).toLocaleTimeString()}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}
