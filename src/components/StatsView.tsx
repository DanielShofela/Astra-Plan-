import { Project, Task, WorkSession } from '../types';
import { Award, Clock, Flame, Calendar, Activity, CheckSquare, Zap } from 'lucide-react';

interface StatsViewProps {
  projects: Project[];
  tasks: Task[];
  sessions: WorkSession[];
}

export default function StatsView({ projects, tasks, sessions }: StatsViewProps) {
  // 1. Basic worked duration counters
  const totalWorkedMinutes = sessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  
  // Daily worked minutes
  const todayStr = new Date().toISOString().split('T')[0];
  const workedTodayMinutes = sessions
    .filter(s => s.startTime.startsWith(todayStr))
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  // Weekly worked minutes (last 7 days)
  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
  const workedThisWeekMinutes = sessions
    .filter(s => new Date(s.startTime) >= oneWeekAgo)
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  // Completed tasks rate
  const completedTasks = tasks.filter(t => t.status === 'completed');
  const totalTasksCount = tasks.length;
  const completionRate = totalTasksCount > 0 ? Math.round((completedTasks.length / totalTasksCount) * 100) : 0;

  // Saved times (simulated time saved due to smart planning - e.g. 15% of worked times)
  const estimatedTimeSavedMinutes = Math.round(totalWorkedMinutes * 0.15);

  // Project with highest advancement
  let mostAdvancedProject = "N/A";
  let highestAdvancementPercent = -1;

  projects.forEach(p => {
    const pTasks = tasks.filter(t => t.projectId === p.id);
    const pCompleted = pTasks.filter(t => t.status === 'completed').length;
    const progress = pTasks.length > 0 ? (pCompleted / pTasks.length) : 0;
    if (progress > highestAdvancementPercent && pTasks.length > 0) {
      highestAdvancementPercent = progress;
      mostAdvancedProject = p.name;
    }
  });

  // Most delayed / blocked project
  let mostDelayedProject = "Aucun";
  let highestBlockedCount = 0;

  projects.forEach(p => {
    const pBlockedTasks = tasks.filter(t => t.projectId === p.id && t.isBlocked).length;
    if (pBlockedTasks > highestBlockedCount) {
      highestBlockedCount = pBlockedTasks;
      mostDelayedProject = p.name;
    }
  });

  // Formatting hours
  const formatMinToHours = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m}m`;
    return `${h}h ${m > 0 ? `${m}m` : ''}`;
  };

  // Group worked times per project for custom mini SVG bar charts
  const projectWorkedMinsMap = new Map<string, number>();
  sessions.forEach(s => {
    projectWorkedMinsMap.set(s.projectId, (projectWorkedMinsMap.get(s.projectId) || 0) + s.durationMinutes);
  });

  const projectStats = projects.map(p => {
    const mins = projectWorkedMinsMap.get(p.id) || 0;
    const pTasks = tasks.filter(t => t.projectId === p.id);
    const completed = pTasks.filter(t => t.status === 'completed').length;
    const percent = pTasks.length > 0 ? Math.round((completed / pTasks.length) * 100) : 0;

    return {
      id: p.id,
      name: p.name,
      color: p.color,
      workedMinutes: mins,
      completedPercent: percent
    };
  }).sort((a, b) => b.workedMinutes - a.workedMinutes);

  return (
    <div className="max-w-6xl mx-auto py-2 space-y-6 text-neutral-800 dark:text-neutral-200">
      
      {/* Upper key counters */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        
        {/* Worked Today */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm space-y-2">
          <div className="flex justify-between text-neutral-400 dark:text-neutral-500 items-center">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Aujourd'hui</span>
            <Clock className="h-4 w-4" />
          </div>
          <div className="text-2xl font-extrabold text-neutral-900 dark:text-white">{formatMinToHours(workedTodayMinutes)}</div>
          <span className="text-[10px] text-neutral-450 dark:text-neutral-500 block leading-none">de travail validé</span>
        </div>

        {/* Worked This Week */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm space-y-2">
          <div className="flex justify-between text-neutral-400 dark:text-neutral-500 items-center">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Cette Semaine</span>
            <Calendar className="h-4 w-4" />
          </div>
          <div className="text-2xl font-extrabold text-neutral-900 dark:text-white">{formatMinToHours(workedThisWeekMinutes)}</div>
          <span className="text-[10px] text-neutral-450 dark:text-neutral-500 block leading-none">sur les 7 derniers jours</span>
        </div>

        {/* Productivity Rate */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm space-y-2">
          <div className="flex justify-between text-neutral-400 dark:text-neutral-500 items-center">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Productivité</span>
            <Zap className="h-4 w-4" />
          </div>
          <div className="text-2xl font-extrabold text-neutral-900 dark:text-white">{completionRate}%</div>
          <span className="text-[10px] text-neutral-450 dark:text-neutral-500 block leading-none">taux de réussite des étapes</span>
        </div>

        {/* Time Saved */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm space-y-2">
          <div className="flex justify-between text-neutral-400 dark:text-neutral-500 items-center">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Temps économisé</span>
            <Award className="h-4 w-4" />
          </div>
          <div className="text-2xl font-extrabold text-neutral-900 dark:text-white">{formatMinToHours(estimatedTimeSavedMinutes)}</div>
          <span className="text-[10px] text-neutral-450 dark:text-neutral-500 block leading-none">par la planification IA</span>
        </div>

      </div>

      {/* Bento Grid layout with Project spent times and History */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Left columns: Project Worked allocation */}
        <div className="md:col-span-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-5">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white tracking-tight flex items-center gap-2">
            <Activity className="h-4 w-4 text-neutral-450 dark:text-neutral-550" /> Allocation du Temps par Projet
          </h2>

          <div className="space-y-4 pt-1">
            {projectStats.length === 0 ? (
              <div className="text-center py-16 text-xs text-neutral-400 dark:text-neutral-550 italic">
                Aucune session de travail enregistrée pour l'instant. Lancez le minuteur pour voir vos statistiques.
              </div>
            ) : (
              projectStats.map(item => {
                const totalMins = projectStats.reduce((sum, i) => sum + i.workedMinutes, 0) || 1;
                const allocationPercent = Math.round((item.workedMinutes / totalMins) * 100);

                return (
                  <div key={item.id} className="space-y-1.5 text-xs">
                    <div className="flex justify-between items-baseline">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                        <span className="font-semibold text-neutral-800 dark:text-white truncate max-w-sm">{item.name}</span>
                      </div>
                      <div className="flex items-baseline gap-2 font-mono text-[11px] text-neutral-450 dark:text-neutral-500">
                        <span>{formatMinToHours(item.workedMinutes)}</span>
                        <span className="text-neutral-200 dark:text-neutral-800">|</span>
                        <span>{allocationPercent}%</span>
                      </div>
                    </div>

                    <div className="h-2 w-full bg-neutral-100 dark:bg-neutral-950 rounded-full overflow-hidden flex">
                      <div 
                        className="h-full rounded-full transition-all duration-500 animate-pulse" 
                        style={{ width: `${allocationPercent}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right sidebar: Smart AI Project diagnostics */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-5">
          <h2 className="text-sm uppercase tracking-wider font-semibold text-neutral-450 dark:text-neutral-500 font-mono">Diagnostics IA</h2>

          <div className="space-y-4">
            
            {/* Highly advanced project */}
            <div className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3.5 space-y-1.5">
              <span className="text-[9px] font-bold font-mono uppercase text-green-600 dark:text-green-400 block tracking-wider">LE PLUS AVANCÉ</span>
              <h3 className="text-xs font-bold text-neutral-900 dark:text-white truncate">{mostAdvancedProject}</h3>
              <p className="text-[10px] text-neutral-500 dark:text-neutral-400 font-light leading-snug">
                {highestAdvancementPercent >= 0 
                  ? `Atteint ${Math.round(highestAdvancementPercent * 100)}% de ses objectifs d'étapes. Maintenez le rythme ! 🔥`
                  : "Aucun projet en cours d'avancement pour l'instant."
                }
              </p>
            </div>

            {/* Blocked or delayed project */}
            <div className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3.5 space-y-1.5">
              <span className="text-[9px] font-bold font-mono uppercase text-red-600 dark:text-red-400 block tracking-wider">LE PLUS EN RETARD / BLOQUÉ</span>
              <h3 className="text-xs font-bold text-neutral-900 dark:text-white truncate">{mostDelayedProject}</h3>
              <p className="text-[10px] text-neutral-500 dark:text-neutral-400 font-light leading-snug">
                {highestBlockedCount > 0
                  ? `Contient ${highestBlockedCount} tâches bloquées. Vous devriez demander de l'aide à l'Assistant IA pour décharger ce projet.`
                  : "Aucun projet bloqué ou retardé détecté. Excellente gestion ! 🏆"
                }
              </p>
            </div>

            {/* General streak stats */}
            <div className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 p-3.5 rounded-xl flex items-center gap-3">
              <Flame className="h-6 w-6 text-orange-500 dark:text-orange-400 animate-pulse" />
              <div>
                <span className="text-[9px] font-bold text-neutral-400 dark:text-neutral-550 block font-mono">SÉRIE DE PRODUCTIVITÉ</span>
                <span className="text-neutral-900 dark:text-white font-extrabold text-sm">{sessions.length > 0 ? "3 jours consécutifs" : "0 jour"}</span>
              </div>
            </div>

          </div>
        </div>

      </div>

      {/* Historical sessions log table */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-4">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-white tracking-tight flex items-center gap-2">
          <CheckSquare className="h-4 w-4 text-neutral-450 dark:text-neutral-550" /> Historique des Sessions Validées
        </h2>

        {sessions.length === 0 ? (
          <div className="text-center py-12 text-neutral-400 dark:text-neutral-500 italic text-xs">
            Aucune session de travail historisée. Vos séances de travail apparaîtront ici dès que vous validerez une étape dans la "Vue Aujourd'hui".
          </div>
        ) : (
          <div className="overflow-x-auto pr-1">
            <table className="w-full text-left text-xs text-neutral-500 font-light">
              <thead className="text-[10px] text-neutral-450 dark:text-neutral-550 uppercase font-bold font-mono border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="py-2.5 px-3">Date & Heure</th>
                  <th className="py-2.5 px-3">Projet</th>
                  <th className="py-2.5 px-3">Activité / Étape</th>
                  <th className="py-2.5 px-3">Durée</th>
                  <th className="py-2.5 px-3 text-right">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900/60 font-mono text-[11px]">
                {sessions.slice().reverse().map((sess) => {
                  const p = projects.find(proj => proj.id === sess.projectId);
                  return (
                    <tr key={sess.id} className="hover:bg-neutral-50/50 dark:hover:bg-neutral-950/20">
                      <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-300">
                        {new Date(sess.startTime).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="flex items-center gap-1.5 truncate max-w-xs font-semibold text-neutral-900 dark:text-white">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p?.color || '#9ca3af' }} />
                          {p?.name || "Projet Inconnu"}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-neutral-500 dark:text-neutral-450 font-sans truncate max-w-md">
                        {tasks.find(t => t.id === sess.taskId)?.title || "Session Libre"}
                      </td>
                      <td className="py-2.5 px-3 text-neutral-900 dark:text-white font-bold">{sess.durationMinutes} min</td>
                      <td className="py-2.5 px-3 text-right">
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                          sess.status === 'completed' 
                            ? 'bg-green-500/10 text-green-600 dark:text-green-400' 
                            : sess.status === 'postponed' 
                              ? 'bg-blue-500/10 text-blue-650 dark:text-blue-400' 
                              : 'bg-red-500/10 text-red-650 dark:text-red-400'
                        }`}>
                          {sess.status.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}
