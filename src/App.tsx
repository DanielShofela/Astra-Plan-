import { useState, useEffect } from 'react';
import { 
  auth, db, loginWithGoogle, loginAnonymously, logoutUser, 
  getUserSettings, saveUserSettings, getProjects, saveProject, 
  deleteProject, getTasks, saveTasks, deleteTask, 
  getWorkSessions, saveWorkSession, getNotifications, saveNotification,
  migrateLocalDataToCloud
} from './lib/firebase';
import { User, onAuthStateChanged } from 'firebase/auth';
import { UserSettings, Project, Task, WorkSession, AppNotification } from './types';
import Wizard from './components/Wizard';
import Dashboard from './components/Dashboard';
import ProjectManager from './components/ProjectManager';
import CalendarView from './components/CalendarView';
import TodayView from './components/TodayView';
import StatsView from './components/StatsView';
import ChatAssistant from './components/ChatAssistant';
import NotificationCenter from './components/NotificationCenter';
import BrainDump from './components/BrainDump';
import { scheduleTasks } from './lib/scheduler';
import { 
  Sparkles, Layers, Calendar as CalendarIcon, CheckSquare, 
  BarChart3, MessageSquare, LogOut, Sun, Moon, Bell, LogIn, 
  Loader2, Settings, User as UserIcon, RefreshCw, AlertCircle,
  Brain
} from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);

  // App core states
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Navigation state
  const [currentView, setCurrentView] = useState<'dashboard' | 'today' | 'projects' | 'calendar' | 'stats' | 'chat' | 'braindump'>('dashboard');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSettingsDropdown, setShowSettingsDropdown] = useState(false);

  // Listen to Auth State
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
      
      if (currentUser) {
        setDataLoading(true);
        try {
          // Perform automatic local-to-cloud migration if they had a previous guest session
          await migrateLocalDataToCloud(currentUser.uid);
          
          // Load settings, projects, tasks, sessions, notifications
          const fetchedSettings = await getUserSettings(currentUser.uid);
          const fetchedProjects = await getProjects(currentUser.uid);
          const fetchedTasks = await getTasks(currentUser.uid);
          const fetchedSessions = await getWorkSessions(currentUser.uid);
          const fetchedNotifs = await getNotifications(currentUser.uid);

          setSettings(fetchedSettings);
          setProjects(fetchedProjects);
          setTasks(fetchedTasks);
          setSessions(fetchedSessions);
          setNotifications(fetchedNotifs);
        } catch (err) {
          console.error("Error loading user data:", err);
        } finally {
          setDataLoading(false);
        }
      } else {
        // Guest mode fallback
        const fetchedSettings = await getUserSettings(null);
        const fetchedProjects = await getProjects(null);
        const fetchedTasks = await getTasks(null);
        const fetchedSessions = await getWorkSessions(null);
        const fetchedNotifs = await getNotifications(null);

        setSettings(fetchedSettings);
        setProjects(fetchedProjects);
        setTasks(fetchedTasks);
        setSessions(fetchedSessions);
        setNotifications(fetchedNotifs);
      }
    });

    return () => unsubscribe();
  }, []);

  // Theme effect (Clair vs Sombre)
  useEffect(() => {
    if (settings) {
      const root = window.document.documentElement;
      if (settings.theme === 'dark') {
        root.classList.add('dark');
        root.style.backgroundColor = '#0a0a0a';
      } else {
        root.classList.remove('dark');
        root.style.backgroundColor = '#fafafa';
      }
    }
  }, [settings?.theme]);

  // Periodic Smart Assistant Alerts & Background Auditor Check
  useEffect(() => {
    if (!settings || !settings.setupCompleted) return;

    // Check for late tasks or daily overloads
    const runBackgroundAudit = async () => {
      const todayStr = new Date().toISOString().split('T')[0];
      const todayPendingTasks = tasks.filter(t => t.scheduledDate === todayStr && t.status !== 'completed');
      
      const updatedNotifications = [...notifications];
      let changesOccured = false;

      // 1. Audit Overload: if total minutes scheduled today exceeds 360m (6 hours), flag a warning!
      const totalMinsToday = todayPendingTasks.reduce((sum, t) => sum + t.durationMinutes, 0);
      if (totalMinsToday > 360) {
        const overloadId = `overload_${todayStr}`;
        if (!notifications.some(n => n.id === overloadId)) {
          const newNotif: AppNotification = {
            id: overloadId,
            title: "Surcharge planifiée aujourd'hui ⚠️",
            message: `Vous avez plus de ${Math.round(totalMinsToday / 60)}h d'étapes de travail prévues aujourd'hui. Pensez à étaler vos objectifs ou parlez au Chat IA pour alléger.`,
            type: 'warning',
            timestamp: new Date().toISOString(),
            read: false
          };
          updatedNotifications.unshift(newNotif);
          await saveNotification(user?.uid || null, newNotif);
          changesOccured = true;
        }
      }

      // 2. Audit Late: check if any task scheduled in the past is still pending
      const pastPending = tasks.filter(t => t.scheduledDate && t.scheduledDate < todayStr && t.status === 'pending');
      if (pastPending.length > 0) {
        const lateId = `late_${todayStr}`;
        if (!notifications.some(n => n.id === lateId)) {
          const newNotif: AppNotification = {
            id: lateId,
            title: "Retards de projets détectés ⏰",
            message: `L'IA a détecté ${pastPending.length} étape(s) non réalisée(s) dans le passé. Lancez une replanification ou reportez ces étapes.`,
            type: 'alert',
            timestamp: new Date().toISOString(),
            read: false
          };
          updatedNotifications.unshift(newNotif);
          await saveNotification(user?.uid || null, newNotif);
          
          // Mark those past pending tasks as overdue in state
          const updatedTasks = tasks.map(t => {
            if (t.scheduledDate && t.scheduledDate < todayStr && t.status === 'pending') {
              return { ...t, status: 'overdue' as any };
            }
            return t;
          });
          setTasks(updatedTasks);
          await saveTasks(user?.uid || null, updatedTasks);
          
          changesOccured = true;
        }
      }

      if (changesOccured) {
        setNotifications(updatedNotifications);
      }
    };

    runBackgroundAudit();
  }, [tasks.length, settings?.setupCompleted]);

  // Auth Handlers
  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    const u = await loginWithGoogle();
    if (u) {
      const s = await getUserSettings(u.uid);
      setSettings(s);
    }
    setAuthLoading(false);
  };

  const handleGuestLogin = async () => {
    setAuthLoading(true);
    const u = await loginAnonymously();
    if (u) {
      const s = await getUserSettings(u.uid);
      setSettings(s);
    }
    setAuthLoading(false);
  };

  const handleLogout = async () => {
    if (confirm("Voulez-vous vous déconnecter de votre session ?")) {
      await logoutUser();
      setSettings(null);
      setProjects([]);
      setTasks([]);
      setSessions([]);
      setNotifications([]);
      setCurrentView('dashboard');
    }
  };

  // Settings update callback
  const handleUpdateSettings = async (newSettings: UserSettings) => {
    setSettings(newSettings);
    await saveUserSettings(user?.uid || null, newSettings);
  };

  // Toggle Theme helper
  const handleToggleTheme = async () => {
    if (!settings) return;
    const newSettings: UserSettings = {
      ...settings,
      theme: settings.theme === 'dark' ? 'light' : 'dark'
    };
    await handleUpdateSettings(newSettings);
  };

  // Project manager saving callback
  const handleSaveProjectAndTasks = async (project: Project, projTasks: Task[]) => {
    // 1. Update Project in state
    const updatedProjects = projects.some(p => p.id === project.id)
      ? projects.map(p => p.id === project.id ? project : p)
      : [...projects, project];
    
    // 2. Filter out old tasks of this project, and replace with new ones
    const remainingTasks = tasks.filter(t => t.projectId !== project.id);
    const updatedTasks = [...remainingTasks, ...projTasks];

    setProjects(updatedProjects);
    setTasks(updatedTasks);

    // Save to Firestore / local
    await saveProject(user?.uid || null, project);
    await saveTasks(user?.uid || null, projTasks);

    // Send visual Toast notification
    const newNotif: AppNotification = {
      id: Math.random().toString(36).substring(7),
      title: `Planification de "${project.name}" mise à jour`,
      message: `${projTasks.length} étapes planifiées équitablement dans votre calendrier.`,
      type: 'success',
      timestamp: new Date().toISOString(),
      read: false
    };
    setNotifications(prev => [newNotif, ...prev]);
    await saveNotification(user?.uid || null, newNotif);
  };

  const handleDeleteProjectCallback = async (projectId: string) => {
    const updatedProjects = projects.filter(p => p.id !== projectId);
    const remainingTasks = tasks.filter(t => t.projectId !== projectId);

    setProjects(updatedProjects);
    setTasks(remainingTasks);

    await deleteProject(user?.uid || null, projectId);
  };

  const handleSaveWorkSessionCallback = async (session: WorkSession) => {
    setSessions(prev => [...prev, session]);
    await saveWorkSession(user?.uid || null, session);

    // Give break recommendations or achievement notifications!
    if (session.status === 'completed') {
      const restMinutes = session.durationMinutes >= 120 ? 20 : 10;
      const newNotif: AppNotification = {
        id: Math.random().toString(36).substring(7),
        title: "Session terminée ! Recommandation de pause 🧘",
        message: `Félicitations pour votre session de ${session.durationMinutes} min. Nous vous conseillons de vous étirer et de vous reposer pendant ${restMinutes} minutes avant de reprendre.`,
        type: 'success',
        timestamp: new Date().toISOString(),
        read: false
      };
      setNotifications(prev => [newNotif, ...prev]);
      await saveNotification(user?.uid || null, newNotif);
    }
  };

  // Notification handlers
  const handleReadNotification = async (id: string) => {
    const updated = notifications.map(n => n.id === id ? { ...n, read: true } : n);
    setNotifications(updated);
    // If authenticated, we could update firestore
    const selectNotif = updated.find(n => n.id === id);
    if (selectNotif) {
      await saveNotification(user?.uid || null, selectNotif);
    }
  };

  const handleClearAllNotifications = () => {
    setNotifications([]);
    // Clear in localStorage/DB if needed
  };

  // Accent Color Setter
  const updateAccentColor = async (color: string) => {
    if (!settings) return;
    const newSettings: UserSettings = {
      ...settings,
      accentColor: color
    };
    await handleUpdateSettings(newSettings);
  };

  // Splash screen loader
  if (authLoading || dataLoading) {
    return (
      <div className="min-h-screen bg-neutral-950 flex flex-col items-center justify-center gap-4 text-xs font-mono text-neutral-400">
        <Loader2 className="h-6 w-6 animate-spin text-white" />
        <span>Organisation de vos projets en cours...</span>
      </div>
    );
  }

  // AUTHENTICATION AND SIGN IN SCREEN
  if (!user && !settings) {
    return (
      <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full space-y-8 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-8 rounded-2xl shadow-sm text-center">
          <div className="space-y-3">
            <div className="w-12 h-12 bg-neutral-900 dark:bg-white text-white dark:text-black flex items-center justify-center rounded-2xl font-black text-xl mx-auto shadow-sm">
              P
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-neutral-900 dark:text-white">Chef de Projet IA</h1>
            <p className="text-neutral-500 dark:text-neutral-400 text-xs leading-relaxed max-w-xs mx-auto">
              Planifiez intelligemment vos projets dans le temps et pilotez vos objectifs au quotidien avec l'intelligence artificielle.
            </p>
          </div>

          <div className="space-y-3 pt-4">
            <button
              onClick={handleGoogleLogin}
              className="w-full py-3 px-4 bg-neutral-900 dark:bg-white text-white dark:text-black hover:opacity-90 transition-opacity rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-sm"
            >
              <LogIn className="h-4 w-4" /> Se connecter avec Google
            </button>
            
            <button
              onClick={handleGuestLogin}
              className="w-full py-3 px-4 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors rounded-xl text-xs font-semibold"
            >
              Continuer en mode Invité (Local)
            </button>
          </div>

          <div className="text-[10px] text-neutral-400 dark:text-neutral-600 font-mono italic">
            Hébergé de manière sécurisée et privée.
          </div>
        </div>
      </div>
    );
  }

  // WIZARD CONFIGURATION FOR FIRST-USE ONBOARDING
  if (settings && !settings.setupCompleted) {
    return (
      <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 flex items-center justify-center py-6">
        <Wizard onComplete={handleUpdateSettings} initialSettings={settings} />
      </div>
    );
  }

  const isDark = settings?.theme === 'dark';
  const accent = settings?.accentColor || '#007AFF';

  return (
    <div className={`min-h-screen ${isDark ? 'bg-neutral-950 text-neutral-200 font-sans' : 'bg-white text-neutral-800 font-sans'} transition-colors duration-200 flex flex-col justify-between`}>
      
      {/* GLOBAL APPLICATION TOP NAVIGATION RAIL */}
      <header className={`sticky top-0 z-40 border-b ${isDark ? 'bg-neutral-950/85 border-neutral-900' : 'bg-white/85 border-neutral-200'} backdrop-blur-md`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex justify-between items-center text-xs">
          
          {/* Logo Title */}
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setCurrentView('dashboard')}
              className="w-7 h-7 text-white rounded-lg flex items-center justify-center font-bold text-sm hover:opacity-85"
              style={{ backgroundColor: accent }}
            >
              P
            </button>
            <div>
              <span className={`font-semibold text-sm ${isDark ? 'text-white' : 'text-neutral-900'} leading-none`}>Astra Plan</span>
              <span className="text-[9px] uppercase font-mono tracking-widest text-neutral-400 block leading-none mt-0.5">PLANIFICATION INTELLIGENTE</span>
            </div>
          </div>

          {/* Nav views actions buttons */}
          <nav className="hidden md:flex items-center gap-1 bg-neutral-100 dark:bg-neutral-950/50 p-1 border border-neutral-200 dark:border-neutral-850 rounded-xl">
            {(['dashboard', 'today', 'projects', 'calendar', 'braindump', 'stats', 'chat'] as const).map(view => {
              const label = {
                dashboard: 'Tableau de bord',
                today: 'Aujourd\'hui',
                projects: 'Mes Projets',
                calendar: 'Calendrier IA',
                braindump: 'Brain Dump',
                stats: 'Statistiques',
                chat: 'Chat IA'
              }[view];

              const icon = {
                dashboard: <CheckSquare className="h-3.5 w-3.5" />,
                today: <Layers className="h-3.5 w-3.5" />,
                projects: <Settings className="h-3.5 w-3.5" />,
                calendar: <CalendarIcon className="h-3.5 w-3.5" />,
                braindump: <Brain className="h-3.5 w-3.5" />,
                stats: <BarChart3 className="h-3.5 w-3.5" />,
                chat: <MessageSquare className="h-3.5 w-3.5" />
              }[view];

              const isSelected = currentView === view;

              return (
                <button
                  key={view}
                  onClick={() => setCurrentView(view)}
                  className={`px-3 py-1.5 font-medium rounded-lg transition-all flex items-center gap-2 ${
                    isSelected 
                      ? isDark ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-900 shadow-sm border border-neutral-200/60'
                      : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-250'
                  }`}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Tools Center: Alerts bell, theme switcher, profile dropdown */}
          <div className="flex items-center gap-2 relative">
            
            {/* Theme Toggle */}
            <button
              onClick={handleToggleTheme}
              className={`p-2 rounded-xl border transition-colors ${isDark ? 'border-neutral-900 hover:bg-neutral-900 text-neutral-400' : 'border-neutral-200 hover:bg-neutral-100 text-neutral-650'}`}
              title="Changer de thème"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notification Center Trigger */}
            <button
              onClick={() => { setShowNotifications(!showNotifications); setShowSettingsDropdown(false); }}
              className={`p-2 rounded-xl border relative transition-colors ${
                notifications.some(n => !n.read) 
                  ? 'border-neutral-300 dark:border-neutral-750 bg-neutral-100 dark:bg-white/5 text-neutral-900 dark:text-white' 
                  : isDark ? 'border-neutral-900 hover:bg-neutral-900 text-neutral-400' : 'border-neutral-200 hover:bg-neutral-100 text-neutral-600'
              }`}
            >
              <Bell className="h-4 w-4" />
              {notifications.some(n => !n.read) && (
                <span className="absolute top-1 right-1 w-2 h-2 bg-neutral-900 dark:bg-white rounded-full" />
              )}
            </button>

            {/* Dropdown triggers for Settings */}
            <div className="relative">
              <button
                onClick={() => { setShowSettingsDropdown(!showSettingsDropdown); setShowNotifications(false); }}
                className={`p-2 rounded-xl border flex items-center gap-1.5 transition-colors ${isDark ? 'border-neutral-900 hover:bg-neutral-900 text-neutral-400' : 'border-neutral-200 hover:bg-neutral-100 text-neutral-600'}`}
              >
                <UserIcon className="h-4 w-4" />
              </button>

              {/* Settings and user drop panel */}
              {showSettingsDropdown && (
                <div className={`absolute right-0 mt-2.5 w-56 rounded-xl border p-4 shadow-md text-xs space-y-3 z-50 ${isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-white border-neutral-200 text-neutral-800'}`}>
                  <div className="border-b border-neutral-100 dark:border-neutral-805/40 pb-2">
                    <span className="font-semibold text-neutral-900 dark:text-white block truncate">{settings?.name || "Invité"}</span>
                    <span className="text-[10px] text-neutral-400 dark:text-neutral-500 font-mono truncate">{user?.email || "Mode local hors ligne"}</span>
                  </div>

                  {/* Accent color choosing tool */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] uppercase font-bold text-neutral-400 dark:text-neutral-500 font-mono">Couleur d'accent</span>
                    <div className="flex gap-1.5 items-center">
                      {['#007AFF', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'].map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => updateAccentColor(c)}
                          className={`w-5 h-5 rounded-full border transition-transform ${accent === c ? 'scale-110 border-neutral-900 dark:border-white' : 'border-neutral-200 dark:border-neutral-800'}`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={handleLogout}
                    className="w-full text-left py-2 font-medium text-red-500 hover:text-red-650 flex items-center gap-1.5 pt-2 border-t border-neutral-100 dark:border-neutral-805/40"
                  >
                    <LogOut className="h-4 w-4" /> Se déconnecter
                  </button>
                </div>
              )}
            </div>

          </div>
        </div>
      </header>

      {/* MOBILE LOWER NAVIGATION RAIL BAR */}
      <nav className={`md:hidden fixed bottom-0 left-0 right-0 z-40 border-t flex justify-around py-2.5 px-3 ${isDark ? 'bg-neutral-950 border-neutral-900' : 'bg-white border-neutral-200'}`}>
        {(['dashboard', 'today', 'projects', 'calendar', 'braindump', 'chat'] as const).map(view => {
          const icon = {
            dashboard: <CheckSquare className="h-5 w-5" />,
            today: <Layers className="h-5 w-5 animate-pulse" />,
            projects: <Settings className="h-5 w-5" />,
            calendar: <CalendarIcon className="h-5 w-5" />,
            braindump: <Brain className="h-5 w-5" />,
            chat: <MessageSquare className="h-5 w-5" />
          }[view];

          const isSelected = currentView === view;

          return (
            <button
              key={view}
              onClick={() => setCurrentView(view)}
              className={`p-2 rounded-xl transition-all ${isSelected ? 'text-white' : 'text-neutral-600'}`}
              style={isSelected ? { color: accent } : {}}
            >
              {icon}
            </button>
          );
        })}
      </nav>

      {/* MAIN LAYOUT CANVAS WRAPPER */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12 relative">
        
        {/* Absolute notification drawer layout */}
        {showNotifications && (
          <div className="absolute right-4 top-1.5 z-50">
            <NotificationCenter
              notifications={notifications}
              onReadNotification={handleReadNotification}
              onClearAll={handleClearAllNotifications}
            />
          </div>
        )}

        {/* Dynamic conditional view router */}
        <div className="transition-all duration-200">
          {currentView === 'dashboard' && (
            <Dashboard
              settings={settings}
              projects={projects}
              tasks={tasks}
              sessions={sessions}
              onNavigateTo={setCurrentView}
            />
          )}

          {currentView === 'today' && (
            <TodayView
              settings={settings}
              projects={projects}
              tasks={tasks}
              onUpdateTasks={async (t) => { setTasks(t); await saveTasks(user?.uid || null, t); }}
              onSaveWorkSession={handleSaveWorkSessionCallback}
            />
          )}

          {currentView === 'projects' && (
            <ProjectManager
              userId={user?.uid || null}
              settings={settings}
              projects={projects}
              tasks={tasks}
              onSaveProject={handleSaveProjectAndTasks}
              onDeleteProject={handleDeleteProjectCallback}
            />
          )}

          {currentView === 'calendar' && (
            <CalendarView
              settings={settings}
              projects={projects}
              tasks={tasks}
              onUpdateTasks={async (t) => { setTasks(t); await saveTasks(user?.uid || null, t); }}
            />
          )}

          {currentView === 'stats' && (
            <StatsView
              projects={projects}
              tasks={tasks}
              sessions={sessions}
            />
          )}

          {currentView === 'chat' && (
            <ChatAssistant
              settings={settings}
              projects={projects}
              tasks={tasks}
              onUpdateUserSettings={handleUpdateSettings}
              onUpdateTasks={async (t) => { setTasks(t); await saveTasks(user?.uid || null, t); }}
              onSaveProject={handleSaveProjectAndTasks}
            />
          )}

          {currentView === 'braindump' && settings && (
            <BrainDump
              userId={user?.uid || null}
              settings={settings}
              projects={projects}
              tasks={tasks}
              onSaveProject={handleSaveProjectAndTasks}
              onNavigateTo={setCurrentView}
            />
          )}
        </div>

      </main>

    </div>
  );
}
