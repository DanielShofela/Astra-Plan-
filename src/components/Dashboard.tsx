import { useState, useEffect } from 'react';
import { Project, Task, UserSettings, WorkSession } from '../types';
import { CheckSquare, Calendar, Folder, Target, Award, Hourglass, TrendingUp } from 'lucide-react';
import { formatDate } from '../lib/scheduler';

interface DashboardProps {
  settings: UserSettings;
  projects: Project[];
  tasks: Task[];
  sessions: WorkSession[];
  onNavigateTo: (view: 'today' | 'projects' | 'calendar' | 'stats' | 'chat') => void;
}

const MOTIVATIONAL_QUOTES = [
  "La meilleure façon de prédire l'avenir, c'est de le créer. — Peter Drucker",
  "Rien n'est particulièrement difficile si vous le divisez en petites tâches. — Henry Ford",
  "La productivité n'est jamais un accident. C'est le résultat d'un engagement envers l'excellence. — Paul J. Meyer",
  "Faites chaque jour quelque chose qui vous rapproche d'un avenir meilleur. — Les Brown",
  "Il n'y a pas de secret pour réussir. C'est le résultat de la préparation et du travail acharné. — Colin Powell",
];

export default function Dashboard({ settings, projects, tasks, sessions, onNavigateTo }: DashboardProps) {
  const [quote, setQuote] = useState('');
  const todayStr = formatDate(new Date());

  useEffect(() => {
    // Pick a quote based on current day
    const idx = new Date().getDate() % MOTIVATIONAL_QUOTES.length;
    setQuote(MOTIVATIONAL_QUOTES[idx]);
  }, []);

  // Compute metrics
  const activeProjects = projects.filter(p => p.status === 'in_progress');
  const completedProjects = projects.filter(p => p.status === 'completed');

  const todayTasks = tasks.filter(t => t.scheduledDate === todayStr);
  const completedTasksToday = todayTasks.filter(t => t.status === 'completed');
  
  // Calculate today's workload in minutes
  const totalMinutesToday = todayTasks.reduce((sum, t) => sum + t.durationMinutes, 0);
  const completedMinutesToday = completedTasksToday.reduce((sum, t) => sum + t.durationMinutes, 0);

  // Overall progress
  const totalTasksCount = tasks.length;
  const completedTasksCount = tasks.filter(t => t.status === 'completed').length;
  const overallProgressPercent = totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

  // Next upcoming task for today
  const pendingTodayTasks = todayTasks.filter(t => t.status !== 'completed').sort((a, b) => 
    (a.scheduledStartTime || '').localeCompare(b.scheduledStartTime || '')
  );
  const nextTask = pendingTodayTasks[0];

  const formatHoursAndMinutes = (totalMin: number) => {
    const hours = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    if (hours === 0) return `${mins}m`;
    return `${hours}h ${mins > 0 ? `${mins}m` : ''}`;
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2 text-neutral-800 dark:text-neutral-200">
      {/* Header section with quote and custom greetings */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm">
        <div>
          <h1 className="text-2xl sm:text-3xl font-light text-neutral-500 dark:text-neutral-450 tracking-tight mb-1">
            Bonjour, <span className="font-semibold text-neutral-900 dark:text-white">{settings.name || "Aventurier"}</span>.
          </h1>
          <p className="text-xs text-neutral-450 dark:text-neutral-400 font-medium">
            {new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
        <div className="max-w-md bg-neutral-50 dark:bg-neutral-950/60 rounded-xl p-3.5 border border-neutral-200 dark:border-neutral-800/80">
          <p className="text-xs italic text-neutral-600 dark:text-neutral-300 font-light text-right leading-relaxed">
            "{quote}"
          </p>
        </div>
      </div>

      {/* Bento Metric Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Core Progression */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between h-36">
          <div className="flex justify-between items-start">
            <span className="text-xs uppercase tracking-wider text-neutral-400 dark:text-neutral-500 font-mono font-bold">Progression globale</span>
            <TrendingUp className="h-4 w-4 text-neutral-400 dark:text-neutral-500" />
          </div>
          <div className="space-y-2">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-light text-neutral-900 dark:text-white">
                {overallProgressPercent}%
              </span>
              <span className="text-xs text-neutral-400 dark:text-neutral-500 font-mono">des objectifs</span>
            </div>
            <div className="h-1.5 w-full bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
              <div 
                className="h-full rounded-full transition-all duration-500" 
                style={{ width: `${overallProgressPercent}%`, backgroundColor: settings.accentColor || '#007AFF' }} 
              />
            </div>
          </div>
        </div>

        {/* Temps de travail prévu aujourd'hui */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between h-36">
          <div className="flex justify-between items-start">
            <span className="text-xs uppercase tracking-wider text-neutral-400 dark:text-neutral-500 font-mono font-bold">Temps de travail prévu</span>
            <Hourglass className="h-4 w-4 text-neutral-400 dark:text-neutral-500" />
          </div>
          <div className="space-y-1">
            <div className="text-3xl font-light text-neutral-900 dark:text-white">{formatHoursAndMinutes(totalMinutesToday)}</div>
            <p className="text-xs text-neutral-400 dark:text-neutral-500">répartis sur {todayTasks.length} sessions</p>
          </div>
        </div>

        {/* Projets Actifs */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between h-36">
          <div className="flex justify-between items-start">
            <span className="text-xs uppercase tracking-wider text-neutral-400 dark:text-neutral-500 font-mono font-bold">Projets Actifs</span>
            <Folder className="h-4 w-4 text-neutral-400 dark:text-neutral-500" />
          </div>
          <div className="space-y-1">
            <div className="text-3xl font-light text-neutral-900 dark:text-white">{activeProjects.length}</div>
            <p className="text-xs text-neutral-400 dark:text-neutral-500">{completedProjects.length} projets déjà archivés</p>
          </div>
        </div>

        {/* Tâches du jour */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between h-36">
          <div className="flex justify-between items-start">
            <span className="text-xs uppercase tracking-wider text-neutral-400 dark:text-neutral-500 font-mono font-bold">Objectif du jour</span>
            <CheckSquare className="h-4 w-4 text-neutral-400 dark:text-neutral-500" />
          </div>
          <div className="space-y-1">
            <div className="text-3xl font-light text-neutral-900 dark:text-white">
              {completedTasksToday.length}/{todayTasks.length}
            </div>
            <p className="text-xs text-neutral-400 dark:text-neutral-500">
              {totalMinutesToday - completedMinutesToday > 0 
                ? `${formatHoursAndMinutes(totalMinutesToday - completedMinutesToday)} restants`
                : "Toutes les tâches terminées ! 🎉"
              }
            </p>
          </div>
        </div>
      </div>

      {/* Primary columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Task Focus Area */}
        <div className="lg:col-span-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">Aujourd'hui</h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider font-mono text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-150 dark:border-blue-900/40">
                Planification IA
              </span>
            </div>
            <button 
              onClick={() => onNavigateTo('today')} 
              className="text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors flex items-center gap-1"
            >
              Lancer le chronomètre &rarr;
            </button>
          </div>

          {todayTasks.length === 0 ? (
            <div className="py-12 text-center space-y-2 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-xl">
              <Calendar className="h-8 w-8 text-neutral-450 dark:text-neutral-650 mx-auto" />
              <p className="text-sm text-neutral-500 dark:text-neutral-400 font-medium">Aucune tâche planifiée aujourd'hui.</p>
              <p className="text-xs text-neutral-400 dark:text-neutral-500 max-w-sm mx-auto">
                Créez un projet ou parlez à l'Assistant IA pour planifier vos premières étapes d'activité.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
              {todayTasks.map((task) => (
                <div 
                  key={task.id} 
                  className={`p-3.5 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                    task.status === 'completed'
                      ? 'bg-neutral-50/50 dark:bg-neutral-950/40 border-neutral-100 dark:border-neutral-950 opacity-50'
                      : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-850 hover:border-neutral-300 dark:hover:border-neutral-750'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div 
                      className="w-2 h-2 rounded-full flex-shrink-0" 
                      style={{ backgroundColor: task.projectColor || '#007AFF' }}
                    />
                    <div>
                      <div className={`font-medium text-neutral-900 dark:text-white ${task.status === 'completed' ? 'line-through text-neutral-400 dark:text-neutral-500' : ''}`}>
                        {task.title}
                      </div>
                      <div className="text-neutral-500 dark:text-neutral-400 mt-1 flex items-center gap-2 font-mono text-[10px]">
                        <span className="font-semibold text-neutral-600 dark:text-neutral-350">{task.projectName}</span>
                        <span>•</span>
                        <span>{task.scheduledStartTime} - {task.scheduledEndTime}</span>
                        <span>•</span>
                        <span className="uppercase text-neutral-400 dark:text-neutral-500">{task.difficulty}</span>
                      </div>
                    </div>
                  </div>
                  <span className="font-medium text-neutral-600 dark:text-neutral-400 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded px-2 py-0.5 font-mono text-[11px]">
                    {task.durationMinutes} min
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Action Assistant & Projets Actifs Widget */}
        <div className="space-y-6">
          {/* Next upcoming focus session */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-4">
            <h2 className="text-xs uppercase tracking-wider text-neutral-400 dark:text-neutral-500 font-mono font-bold">Session suivante</h2>
            {nextTask ? (
              <div className="space-y-4">
                <div className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-xl p-4">
                  <div className="flex justify-between items-center gap-2 mb-2">
                    <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider font-mono" style={{ backgroundColor: `${nextTask.projectColor}15`, color: nextTask.projectColor }}>
                      {nextTask.projectName}
                    </span>
                    <span className="text-[10px] font-mono text-neutral-400 dark:text-neutral-500">
                      {nextTask.scheduledStartTime}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-neutral-900 dark:text-white leading-snug">{nextTask.title}</h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-450 mt-1 line-clamp-2 leading-relaxed">{nextTask.description}</p>
                </div>
                <button
                  onClick={() => onNavigateTo('today')}
                  className="w-full py-2.5 bg-neutral-900 dark:bg-white text-white dark:text-black font-semibold text-xs rounded-xl hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-sm"
                >
                  <Target className="h-4 w-4" /> Démarrer la session
                </button>
              </div>
            ) : (
              <div className="bg-neutral-50/50 dark:bg-neutral-950/40 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-xl p-6 text-center text-xs text-neutral-400 dark:text-neutral-500">
                <Award className="h-8 w-8 text-neutral-400 dark:text-neutral-600 mx-auto mb-2" />
                Excellent travail ! Aucune tâche en attente pour le reste de la journée.
              </div>
            )}
          </div>

          {/* Quick Stats list */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm space-y-3 text-xs">
            <h2 className="text-xs uppercase tracking-wider text-neutral-400 dark:text-neutral-500 font-mono font-bold">Raccourcis intelligents</h2>
            <div className="grid grid-cols-2 gap-2">
              <button 
                onClick={() => onNavigateTo('projects')}
                className="p-3 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 hover:border-neutral-350 dark:hover:border-neutral-750 rounded-xl transition-colors text-left"
              >
                <div className="font-semibold text-neutral-900 dark:text-white mb-0.5">Nouveau Projet</div>
                <div className="text-[10px] text-neutral-400 dark:text-neutral-500">Planification IA</div>
              </button>
              <button 
                onClick={() => onNavigateTo('chat')}
                className="p-3 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 hover:border-neutral-350 dark:hover:border-neutral-750 rounded-xl transition-colors text-left"
              >
                <div className="font-semibold text-neutral-900 dark:text-white mb-0.5">Assistant IA</div>
                <div className="text-[10px] text-neutral-400 dark:text-neutral-500">Adapter l'agenda</div>
              </button>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
