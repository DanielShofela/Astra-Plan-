import { useState, useEffect, useRef } from 'react';
import { Project, Task, UserSettings, WorkSession, TaskStatus } from '../types';
import { formatDate, minutesToTime, scheduleTasks } from '../lib/scheduler';
import { 
  Play, Pause, RotateCcw, Check, SkipForward, AlertOctagon, 
  Clock, Target, Compass, Award, HelpCircle, Save 
} from 'lucide-react';

interface TodayViewProps {
  settings: UserSettings;
  projects: Project[];
  tasks: Task[];
  onUpdateTasks: (tasks: Task[]) => Promise<void>;
  onSaveWorkSession: (session: WorkSession) => Promise<void>;
}

export default function TodayView({ settings, projects, tasks, onUpdateTasks, onSaveWorkSession }: TodayViewProps) {
  const todayStr = formatDate(new Date());
  const todayTasks = tasks.filter(t => t.scheduledDate === todayStr).sort((a, b) => 
    (a.scheduledStartTime || '').localeCompare(b.scheduledStartTime || '')
  );

  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  
  // Timer States
  const [timeLeft, setTimeLeft] = useState<number>(0); // in seconds
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [totalTimerDuration, setTotalTimerDuration] = useState<number>(0);
  const timerIntervalRef = useRef<any>(null);

  // Blocking flow states
  const [isBlockingModalOpen, setIsBlockingModalOpen] = useState(false);
  const [blockedReasonText, setBlockedReasonText] = useState('');

  // Postpone flow states
  const [isPostponeModalOpen, setIsPostponeModalOpen] = useState(false);
  const [postponeDate, setPostponeDate] = useState(todayStr);

  const activeTask = tasks.find(t => t.id === activeTaskId);

  // Clean timer on unmount
  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, []);

  // Timer Countdown Logic
  useEffect(() => {
    if (isTimerRunning && timeLeft > 0) {
      timerIntervalRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            setIsTimerRunning(false);
            clearInterval(timerIntervalRef.current);
            // Notify or complete session
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    }

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [isTimerRunning, timeLeft]);

  const startTaskTimer = (task: Task) => {
    setActiveTaskId(task.id);
    setTimeLeft(task.durationMinutes * 60);
    setTotalTimerDuration(task.durationMinutes * 60);
    setIsTimerRunning(true);
  };

  const pauseTimer = () => {
    setIsTimerRunning(false);
  };

  const resumeTimer = () => {
    setIsTimerRunning(true);
  };

  const resetTimer = () => {
    setIsTimerRunning(false);
    if (activeTask) {
      setTimeLeft(activeTask.durationMinutes * 60);
    }
  };

  // Mark task completed and log session
  const handleCompleteTask = async () => {
    if (!activeTaskId || !activeTask) return;

    setIsTimerRunning(false);

    // 1. Update task in state
    const updatedTasks = tasks.map(t => {
      if (t.id === activeTaskId) {
        return { ...t, status: 'completed' as TaskStatus };
      }
      return t;
    });

    // 2. Create and save work session log
    const workedMinutes = Math.round((totalTimerDuration - timeLeft) / 60);
    const newSession: WorkSession = {
      id: Math.random().toString(36).substring(7),
      taskId: activeTaskId,
      projectId: activeTask.projectId,
      startTime: new Date().toISOString(),
      durationMinutes: workedMinutes > 0 ? workedMinutes : activeTask.durationMinutes,
      status: 'completed'
    };

    await onSaveWorkSession(newSession);
    await onUpdateTasks(updatedTasks);

    setActiveTaskId(null);
    setTimeLeft(0);
  };

  // Blocked task flow
  const handleBlockTaskTrigger = () => {
    setIsTimerRunning(false);
    setIsBlockingModalOpen(true);
  };

  const handleApplyBlockTask = async () => {
    if (!activeTaskId || !activeTask || !blockedReasonText.trim()) return;

    // 1. Mark task as blocked
    const updatedTasks = tasks.map(t => {
      if (t.id === activeTaskId) {
        return { 
          ...t, 
          isBlocked: true, 
          blockedReason: blockedReasonText,
          status: 'pending' as TaskStatus // remains pending but blocked
        };
      }
      return t;
    });

    // 2. Create session log
    const workedMinutes = Math.round((totalTimerDuration - timeLeft) / 60);
    const newSession: WorkSession = {
      id: Math.random().toString(36).substring(7),
      taskId: activeTaskId,
      projectId: activeTask.projectId,
      startTime: new Date().toISOString(),
      durationMinutes: workedMinutes,
      status: 'blocked',
      blockedReason: blockedReasonText
    };

    await onSaveWorkSession(newSession);
    
    // 3. Rebalance task scheduling around blocked item (smart AI behavior!)
    const rebalanced = scheduleTasks(updatedTasks, projects, settings);
    await onUpdateTasks(rebalanced);

    setIsBlockingModalOpen(false);
    setBlockedReasonText('');
    setActiveTaskId(null);
    setTimeLeft(0);
  };

  // Postpone task flow
  const handlePostponeTaskTrigger = () => {
    setIsTimerRunning(false);
    setIsPostponeModalOpen(true);
    // Suggest tomorrow's date by default
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setPostponeDate(formatDate(tomorrow));
  };

  const handleApplyPostpone = async () => {
    if (!activeTaskId || !activeTask) return;

    // 1. Postpone task date
    const updatedTasks = tasks.map(t => {
      if (t.id === activeTaskId) {
        return {
          ...t,
          scheduledDate: postponeDate,
          scheduledStartTime: '09:00',
          scheduledEndTime: minutesToTime(900 + t.durationMinutes)
        };
      }
      return t;
    });

    // 2. Log work session as postponed
    const workedMinutes = Math.round((totalTimerDuration - timeLeft) / 60);
    const newSession: WorkSession = {
      id: Math.random().toString(36).substring(7),
      taskId: activeTaskId,
      projectId: activeTask.projectId,
      startTime: new Date().toISOString(),
      durationMinutes: workedMinutes,
      status: 'postponed'
    };

    await onSaveWorkSession(newSession);

    // 3. Re-run scheduler to push everything beautifully
    const rebalanced = scheduleTasks(updatedTasks, projects, settings);
    await onUpdateTasks(rebalanced);

    setIsPostponeModalOpen(false);
    setActiveTaskId(null);
    setTimeLeft(0);
  };

  // Convert seconds to HH:MM:SS
  const formatSecsToTime = (secs: number): string => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${h > 0 ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const getTimerPercentage = () => {
    if (totalTimerDuration === 0) return 0;
    return (timeLeft / totalTimerDuration) * 100;
  };

  return (
    <div className="max-w-6xl mx-auto py-2 grid grid-cols-1 md:grid-cols-3 gap-6 text-neutral-800 dark:text-neutral-200">
      
      {/* LEFT & CENTER: Focused Active Timer */}
      <div className="md:col-span-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center min-h-[480px] shadow-sm relative overflow-hidden">
        
        {activeTask ? (
          <div className="w-full space-y-8 flex flex-col items-center text-center">
            
            {/* Active task details card */}
            <div className="space-y-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 p-4 rounded-xl w-full max-w-md">
              <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider font-mono inline-block mb-1" style={{ backgroundColor: `${activeTask.projectColor}15`, color: activeTask.projectColor }}>
                {activeTask.projectName}
              </span>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white tracking-tight leading-tight">{activeTask.title}</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-light max-w-sm mx-auto line-clamp-2 leading-relaxed">{activeTask.description}</p>
            </div>

            {/* BIG ANALOG CHRONO TIMER */}
            <div className="relative w-56 h-56 flex items-center justify-center">
              {/* Circular track border */}
              <svg className="absolute w-full h-full transform -rotate-90">
                <circle
                  cx="112"
                  cy="112"
                  r="98"
                  className="stroke-neutral-100 dark:stroke-neutral-800 fill-transparent"
                  strokeWidth="4"
                />
                <circle
                  cx="112"
                  cy="112"
                  r="98"
                  fill="transparent"
                  stroke={settings.accentColor || '#007AFF'}
                  className="transition-all duration-300"
                  strokeWidth="4.5"
                  strokeDasharray={2 * Math.PI * 98}
                  strokeDashoffset={2 * Math.PI * 98 * (1 - getTimerPercentage() / 100)}
                  strokeLinecap="round"
                />
              </svg>

              <div className="space-y-1.5 z-10">
                <div className="text-4xl font-light tracking-tighter text-neutral-900 dark:text-white font-mono">
                  {formatSecsToTime(timeLeft)}
                </div>
                <span className="text-[10px] uppercase tracking-wider text-neutral-400 dark:text-neutral-500 block font-mono">temps restant</span>
              </div>
            </div>

            {/* Timer Actions */}
            <div className="flex items-center gap-3 w-full max-w-xs">
              <button
                type="button"
                onClick={resetTimer}
                className="flex-1 py-2.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1"
                title="Réinitialiser"
              >
                <RotateCcw className="h-4 w-4" /> Reset
              </button>

              {isTimerRunning ? (
                <button
                  type="button"
                  onClick={pauseTimer}
                  className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white hover:opacity-90 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                >
                  <Pause className="h-4 w-4" /> Pause
                </button>
              ) : (
                <button
                  type="button"
                  onClick={resumeTimer}
                  disabled={timeLeft === 0}
                  className="flex-1 py-2.5 text-white font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 disabled:opacity-40"
                  style={{ backgroundColor: settings.accentColor || '#007AFF' }}
                >
                  <Play className="h-4 w-4" /> Démarrer
                </button>
              )}
            </div>

            {/* Completion & Postpone / Block Options */}
            <div className="grid grid-cols-3 gap-2 w-full max-w-md pt-4 border-t border-neutral-200 dark:border-neutral-800 text-[10px] font-mono">
              <button
                type="button"
                onClick={handleBlockTaskTrigger}
                className="py-2 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/30 hover:bg-red-100 dark:hover:bg-red-900/40 transition-all rounded-lg flex flex-col items-center justify-center gap-1"
              >
                <AlertOctagon className="h-4 w-4" />
                <span>Bloqué</span>
              </button>
              
              <button
                type="button"
                onClick={handlePostponeTaskTrigger}
                className="py-2 bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-all rounded-lg flex flex-col items-center justify-center gap-1"
              >
                <SkipForward className="h-4 w-4" />
                <span>Reporter</span>
              </button>

              <button
                type="button"
                onClick={handleCompleteTask}
                className="py-2 bg-green-50 dark:bg-green-950/20 text-green-600 dark:text-green-400 border border-green-200 dark:border-green-900/30 hover:bg-green-100 dark:hover:bg-green-900/40 transition-all rounded-lg flex flex-col items-center justify-center gap-1 font-bold"
              >
                <Check className="h-4 w-4" />
                <span>Terminée</span>
              </button>
            </div>

          </div>
        ) : (
          <div className="text-center space-y-4 max-w-md py-12">
            <Compass className="h-10 w-10 text-neutral-450 dark:text-neutral-600 mx-auto" />
            <div>
              <h3 className="text-base font-semibold text-neutral-900 dark:text-white mb-1">Prêt pour votre session de travail ?</h3>
              <p className="text-neutral-500 dark:text-neutral-400 text-xs leading-relaxed">
                Sélectionnez l'une de vos tâches planifiées aujourd'hui dans le volet de droite pour lancer le chronomètre intelligent et commencer à accumuler de la productivité.
              </p>
            </div>
          </div>
        )}

      </div>

      {/* RIGHT SIDEBAR: Today's Tasks List */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm space-y-4 h-[calc(100vh-140px)] overflow-y-auto">
        <h2 className="text-xs uppercase tracking-wider font-semibold text-neutral-400 dark:text-neutral-500 font-mono">Vos activités aujourd'hui</h2>

        {todayTasks.length === 0 ? (
          <div className="text-center py-12 italic text-neutral-400 dark:text-neutral-500 text-xs border border-dashed border-neutral-200 dark:border-neutral-800 rounded-xl">
            Rien à planifier pour ce jour. Reposez-vous ! 🌴
          </div>
        ) : (
          <div className="space-y-2">
            {todayTasks.map((task) => {
              const isSelected = activeTaskId === task.id;
              const isCompleted = task.status === 'completed';

              return (
                <div 
                  key={task.id}
                  className={`p-3 rounded-xl border text-xs transition-all flex flex-col justify-between ${
                    isCompleted 
                      ? 'bg-neutral-50/50 dark:bg-neutral-950/40 border-neutral-100 dark:border-neutral-950/60 opacity-40' 
                      : isSelected
                        ? 'bg-neutral-50 dark:bg-neutral-950 border-neutral-450 dark:border-neutral-600 ring-1 ring-neutral-200 dark:ring-neutral-800'
                        : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-850 hover:border-neutral-350 dark:hover:border-neutral-750'
                  }`}
                >
                  <div className="flex items-start gap-2.5 justify-between">
                    <div className="flex items-start gap-2">
                      <div className="w-2 h-2 rounded-full flex-shrink-0 mt-1" style={{ backgroundColor: task.projectColor }} />
                      <div>
                        <span className={`font-medium text-neutral-900 dark:text-white block ${isCompleted ? 'line-through text-neutral-400 dark:text-neutral-500' : ''}`}>{task.title}</span>
                        <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-light leading-none mt-1">{task.projectName}</span>
                      </div>
                    </div>

                    {!isCompleted && !isSelected && (
                      <button
                        onClick={() => startTaskTimer(task)}
                        className="p-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded hover:bg-neutral-50 dark:hover:bg-neutral-850 text-neutral-700 dark:text-neutral-200 flex items-center justify-center"
                        title="Démarrer la tâche"
                      >
                        <Play className="h-3 w-3 fill-current" />
                      </button>
                    )}
                  </div>

                  <div className="flex justify-between items-center mt-3 pt-2 border-t border-neutral-200 dark:border-neutral-900/60 text-[9px] font-mono text-neutral-500">
                    <span>⏱️ {task.scheduledStartTime}</span>
                    <span>{task.durationMinutes} min</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* BLOCKING MODAL REASON FORM */}
      {isBlockingModalOpen && activeTask && (
        <div className="fixed inset-0 bg-neutral-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 w-full max-w-md shadow-lg space-y-5">
            <div>
              <h3 className="text-base font-semibold text-neutral-900 dark:text-white mb-1">Pourquoi cette tâche est-elle bloquée ?</h3>
              <p className="text-neutral-500 dark:text-neutral-400 text-xs">
                Saisissez la raison ou la dépendance manquante. Notre chef de projet IA étudiera le blocage et adaptera automatiquement vos prochaines sessions pour décharger cette étape.
              </p>
            </div>

            <div className="space-y-4">
              <div className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 p-3 rounded-lg text-xs font-mono">
                <span className="text-neutral-405 dark:text-neutral-500">TÂCHE :</span> <span className="text-neutral-800 dark:text-white font-medium">{activeTask.title}</span>
              </div>

              <div>
                <label className="block text-[10px] uppercase text-neutral-400 dark:text-neutral-500 font-semibold font-mono mb-1">Raison du blocage</label>
                <textarea
                  required
                  rows={3}
                  value={blockedReasonText}
                  onChange={(e) => setBlockedReasonText(e.target.value)}
                  placeholder="Ex: En attente des retours de validation du client sur l'étape 1..."
                  className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2.5 text-xs text-neutral-800 dark:text-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsBlockingModalOpen(false)}
                className="flex-1 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 rounded-lg text-xs"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleApplyBlockTask}
                className="flex-1 py-2 bg-red-650 hover:bg-red-700 text-white rounded-lg text-xs font-bold"
              >
                Signaler bloqué
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POSTPONE MODAL TARGET SELECTOR */}
      {isPostponeModalOpen && activeTask && (
        <div className="fixed inset-0 bg-neutral-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 w-full max-w-md shadow-lg space-y-5">
            <div>
              <h3 className="text-base font-semibold text-neutral-900 dark:text-white mb-1">Reporter l'étape de travail</h3>
              <p className="text-neutral-500 dark:text-neutral-400 text-xs">
                Sélectionnez la date de report de cette tâche. L'ordonnanceur intelligent replacera cette session sans casser vos blocages récurrents.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] uppercase text-neutral-400 dark:text-neutral-500 font-semibold font-mono mb-1">Reporter au :</label>
                <input
                  type="date"
                  value={postponeDate}
                  onChange={(e) => setPostponeDate(e.target.value)}
                  className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2 text-xs text-neutral-800 dark:text-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsPostponeModalOpen(false)}
                className="flex-1 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 rounded-lg text-xs"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleApplyPostpone}
                className="flex-1 py-2 text-white rounded-lg text-xs font-bold"
                style={{ backgroundColor: settings.accentColor || '#007AFF' }}
              >
                Reporter & Replanifier
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
