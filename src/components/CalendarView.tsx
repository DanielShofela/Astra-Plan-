import { useState } from 'react';
import { Project, Task, UserSettings } from '../types';
import { 
  addDays, formatDate, getDayOfWeek, scheduleTasks, 
  minutesToTime, timeToMinutes 
} from '../lib/scheduler';
import { 
  ChevronLeft, ChevronRight, Calendar, List, 
  Clock, ArrowUpRight, Check, AlertCircle, RefreshCw 
} from 'lucide-react';

interface CalendarViewProps {
  settings: UserSettings;
  projects: Project[];
  tasks: Task[];
  onUpdateTasks: (tasks: Task[]) => Promise<void>;
}

export default function CalendarView({ settings, projects, tasks, onUpdateTasks }: CalendarViewProps) {
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('week');
  const [currentPivotDate, setCurrentPivotDate] = useState<string>(formatDate(new Date()));
  const [activeRescheduleTask, setActiveRescheduleTask] = useState<Task | null>(null);
  const [rescheduleDateInput, setRescheduleDateInput] = useState('');

  // Project map for metadata lookup
  const projectMap = new Map<string, Project>();
  projects.forEach(p => projectMap.set(p.id, p));

  // Date Navigation Helpers
  const shiftPivotDate = (days: number) => {
    const d = new Date(currentPivotDate);
    d.setDate(d.getDate() + days);
    setCurrentPivotDate(formatDate(d));
  };

  const setPivotToToday = () => {
    setCurrentPivotDate(formatDate(new Date()));
  };

  // Build the list of dates to show based on view mode
  const getDatesToShow = (): string[] => {
    if (viewMode === 'day') {
      return [currentPivotDate];
    }
    
    if (viewMode === 'week') {
      // Find Sunday of pivot date's week, and return Sunday through Saturday
      const dates: string[] = [];
      const current = new Date(currentPivotDate);
      const dayIndex = current.getDay(); // 0 is Sunday
      current.setDate(current.getDate() - dayIndex); // Start at Sunday
      
      for (let i = 0; i < 7; i++) {
        dates.push(formatDate(new Date(current)));
        current.setDate(current.getDate() + 1);
      }
      return dates;
    }

    // Month View (Show 35 or 42 days grid starting at Sunday of first week of the month)
    const dates: string[] = [];
    const current = new Date(currentPivotDate);
    current.setDate(1); // Go to 1st of month
    const startDay = current.getDay(); // 0-6
    current.setDate(current.getDate() - startDay); // Shift to nearest Sunday

    for (let i = 0; i < 35; i++) {
      dates.push(formatDate(new Date(current)));
      current.setDate(current.getDate() + 1);
    }
    return dates;
  };

  const dates = getDatesToShow();
  const dayNames = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
  const fullDayNames = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

  // Open reschedule drawer / overlay
  const triggerReschedule = (task: Task) => {
    setActiveRescheduleTask(task);
    setRescheduleDateInput(task.scheduledDate || currentPivotDate);
  };

  // Apply new date / reschedule task and trigger smart scheduler recalculation
  const handleApplyReschedule = async () => {
    if (!activeRescheduleTask) return;

    // Shift this task to the targeted date
    const updatedTasks = tasks.map(t => {
      if (t.id === activeRescheduleTask.id) {
        return {
          ...t,
          scheduledDate: rescheduleDateInput,
          // Shift start time to starting available period
          scheduledStartTime: '09:00',
          scheduledEndTime: minutesToTime(900 + t.durationMinutes),
        };
      }
      return t;
    });

    // Re-run scheduler to balance all other pending tasks automatically around this shift!
    const rebalancedTasks = scheduleTasks(updatedTasks, projects, settings);

    await onUpdateTasks(rebalancedTasks);
    setActiveRescheduleTask(null);
  };

  return (
    <div className="max-w-6xl mx-auto py-2 space-y-4 text-neutral-800 dark:text-neutral-200">
      
      {/* Calendar Header / Navigation Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Calendar className="h-5 w-5 text-neutral-400 dark:text-neutral-500" />
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-white tracking-tight font-mono uppercase">
            {viewMode === 'day' && new Date(currentPivotDate).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
            {viewMode === 'week' && `Semaine du ${new Date(dates[0]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} au ${new Date(dates[6]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`}
            {viewMode === 'month' && new Date(currentPivotDate).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
          </h2>
        </div>

        {/* Navigation and views switcher */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          <div className="flex items-center bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-lg p-0.5">
            <button
              onClick={() => shiftPivotDate(viewMode === 'day' ? -1 : viewMode === 'week' ? -7 : -30)}
              className="p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white rounded"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={setPivotToToday}
              className="px-3 py-1 text-xs text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white font-medium"
            >
              Aujourd'hui
            </button>
            <button
              onClick={() => shiftPivotDate(viewMode === 'day' ? 1 : viewMode === 'week' ? 7 : 30)}
              className="p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white rounded"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-lg p-0.5">
            {(['day', 'week', 'month'] as const).map(mode => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors uppercase ${viewMode === mode ? 'bg-neutral-900 dark:bg-white text-white dark:text-black shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'}`}
              >
                {mode === 'day' ? 'Jour' : mode === 'week' ? 'Semaine' : 'Mois'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* CALENDAR BODY */}
      
      {/* 1. Day View */}
      {viewMode === 'day' && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm space-y-3">
          <h3 className="text-xs uppercase tracking-wider font-semibold text-neutral-400 dark:text-neutral-500 mb-2 font-mono">Planning de la journée</h3>
          
          {tasks.filter(t => t.scheduledDate === currentPivotDate).length === 0 ? (
            <div className="py-24 text-center italic text-neutral-400 dark:text-neutral-500 text-xs">
              Rien à faire aujourd'hui. L'IA n'a planifié aucune session sur ce jour.
            </div>
          ) : (
            <div className="space-y-2">
              {tasks
                .filter(t => t.scheduledDate === currentPivotDate)
                .sort((a, b) => (a.scheduledStartTime || '').localeCompare(b.scheduledStartTime || ''))
                .map(task => (
                  <div 
                    key={task.id}
                    onClick={() => triggerReschedule(task)}
                    className="p-4 bg-neutral-50 dark:bg-neutral-950 hover:bg-neutral-100/50 dark:hover:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-850 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs cursor-pointer transition-all"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-2 h-2 rounded-full flex-shrink-0 mt-1" style={{ backgroundColor: task.projectColor }} />
                      <div>
                        <span className="font-medium text-neutral-900 dark:text-white block">{task.title}</span>
                        <span className="text-neutral-500 dark:text-neutral-400 font-light block mt-0.5">{task.projectName} • {task.description}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[10px] text-neutral-500 self-end sm:self-center">
                      <span className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded px-2 py-1 flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {task.scheduledStartTime} - {task.scheduledEndTime}
                      </span>
                      <span className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded px-2 py-1">
                        {task.durationMinutes}m
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Week View */}
      {viewMode === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3 h-[600px] overflow-hidden">
          {dates.map((dateStr, idx) => {
            const dayIdx = getDayOfWeek(dateStr);
            const isToday = dateStr === formatDate(new Date());
            const dayTasks = tasks.filter(t => t.scheduledDate === dateStr).sort((a, b) => (a.scheduledStartTime || '').localeCompare(b.scheduledStartTime || ''));

            return (
              <div 
                key={dateStr}
                className={`bg-white dark:bg-neutral-900 border rounded-2xl p-3 flex flex-col justify-between ${isToday ? 'border-neutral-450 dark:border-neutral-500 shadow-sm' : 'border-neutral-200 dark:border-neutral-800/80'}`}
              >
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-[10px] uppercase font-bold text-neutral-400 dark:text-neutral-500 font-mono">{dayNames[dayIdx]}</span>
                    <span className={`text-xs font-mono font-bold h-6 w-6 rounded-full flex items-center justify-center ${isToday ? 'bg-neutral-900 dark:bg-white text-white dark:text-black' : 'text-neutral-400 dark:text-neutral-500'}`}>
                      {dateStr.split('-')[2]}
                    </span>
                  </div>

                  <div className="space-y-1.5 overflow-y-auto max-h-[460px] pr-0.5">
                    {dayTasks.length === 0 ? (
                      <span className="text-[10px] text-neutral-400 dark:text-neutral-600 block italic py-4 text-center">Aucune tâche</span>
                    ) : (
                      dayTasks.map(task => (
                        <div
                          key={task.id}
                          onClick={() => triggerReschedule(task)}
                          className={`p-2 rounded-xl text-[10px] border cursor-pointer hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors ${task.status === 'completed' ? 'bg-neutral-50/50 dark:bg-neutral-950/40 border-neutral-100 dark:border-neutral-950/60 opacity-40' : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-850'}`}
                          title={`${task.title} - Click to edit/reschedule`}
                        >
                          <div className="flex items-center gap-1.5 mb-1 justify-between">
                            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: task.projectColor }} />
                            <span className="text-neutral-400 dark:text-neutral-500 text-[8px] font-mono">{task.scheduledStartTime}</span>
                          </div>
                          <span className="font-semibold text-neutral-900 dark:text-white block truncate leading-none mb-1">{task.title}</span>
                          <span className="text-neutral-500 dark:text-neutral-400 text-[9px] truncate block font-light leading-none">{task.projectName}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="text-[9px] text-neutral-400 dark:text-neutral-500 font-mono pt-2 border-t border-neutral-100 dark:border-neutral-955 text-right">
                  {dayTasks.reduce((sum, t) => sum + t.durationMinutes, 0)}m trav.
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Month View */}
      {viewMode === 'month' && (
        <div className="grid grid-cols-7 gap-1.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 shadow-sm">
          {dayNames.map(day => (
            <span key={day} className="text-[10px] font-bold uppercase tracking-wider text-neutral-450 dark:text-neutral-500 text-center py-1 font-mono">{day}</span>
          ))}

          {dates.map((dateStr) => {
            const dayIdx = getDayOfWeek(dateStr);
            const isToday = dateStr === formatDate(new Date());
            const dayTasks = tasks.filter(t => t.scheduledDate === dateStr);
            const isCurrentMonth = dateStr.split('-')[1] === currentPivotDate.split('-')[1];

            return (
              <div 
                key={dateStr}
                className={`bg-neutral-50 dark:bg-neutral-950 border min-h-24 p-1.5 rounded-xl flex flex-col justify-between ${isToday ? 'border-neutral-450 dark:border-neutral-500 ring-1 ring-neutral-200 dark:ring-neutral-850' : 'border-neutral-200 dark:border-neutral-850'} ${isCurrentMonth ? '' : 'opacity-25'}`}
              >
                <div className="flex justify-between items-center">
                  <span className={`text-[10px] font-bold font-mono h-5 w-5 rounded-full flex items-center justify-center ${isToday ? 'bg-neutral-900 dark:bg-white text-white dark:text-black' : 'text-neutral-400 dark:text-neutral-500'}`}>
                    {dateStr.split('-')[2]}
                  </span>
                  
                  {dayTasks.length > 0 && (
                    <span className="text-[9px] bg-white dark:bg-neutral-900 text-neutral-500 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-800 px-1 rounded-md font-mono">
                      {dayTasks.length} act.
                    </span>
                  )}
                </div>

                <div className="mt-1 space-y-0.5 overflow-hidden max-h-12">
                  {dayTasks.slice(0, 2).map(task => (
                    <div 
                      key={task.id} 
                      onClick={() => triggerReschedule(task)}
                      className="text-[8px] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-1 py-0.5 rounded text-neutral-600 dark:text-neutral-300 truncate font-light cursor-pointer hover:border-neutral-350 dark:hover:border-neutral-700"
                      title={task.title}
                    >
                      {task.title}
                    </div>
                  ))}
                  {dayTasks.length > 2 && (
                    <div className="text-[7px] text-neutral-400 dark:text-neutral-655 text-right pr-1">+{dayTasks.length - 2} de plus</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* RESCHEDULE OVERLAY DRAWER */}
      {activeRescheduleTask && (
        <div className="fixed inset-0 bg-neutral-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 w-full max-w-md shadow-lg space-y-5">
            <div>
              <h3 className="text-base font-semibold text-neutral-900 dark:text-white mb-1">Repositionner l'Étape de Travail</h3>
              <p className="text-neutral-500 dark:text-neutral-400 text-xs">
                Sélectionnez une nouvelle date cible pour cette étape. L'ordonnanceur intelligent replanifiera automatiquement toutes les tâches suivantes pour éviter toute surcharge de travail.
              </p>
            </div>

            <div className="space-y-4 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-xl p-3.5">
              <div className="flex gap-2.5 items-center">
                <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: activeRescheduleTask.projectColor }} />
                <div>
                  <span className="font-semibold text-neutral-900 dark:text-white block text-xs">{activeRescheduleTask.title}</span>
                  <span className="text-neutral-500 dark:text-neutral-450 text-[10px]">{activeRescheduleTask.projectName} • {activeRescheduleTask.durationMinutes} min</span>
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-neutral-450 dark:text-neutral-500 font-mono mb-1">Nouvelle Date de Planification</label>
                <input
                  type="date"
                  value={rescheduleDateInput}
                  onChange={(e) => setRescheduleDateInput(e.target.value)}
                  className="w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2 text-xs text-neutral-800 dark:text-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setActiveRescheduleTask(null)}
                className="flex-1 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 rounded-lg text-xs font-semibold hover:text-neutral-900 dark:hover:text-white"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleApplyReschedule}
                className="flex-1 py-2 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 hover:opacity-90 transition-opacity"
                style={{ backgroundColor: settings.accentColor || '#007AFF' }}
              >
                <RefreshCw className="h-3 w-3" /> Repositionner & Ordonnancer
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
