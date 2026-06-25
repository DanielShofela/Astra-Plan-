import React, { useState, useRef, useEffect } from 'react';
import { Project, Task, UserSettings, ChatMessage } from '../types';
import { Sparkles, Send, Loader2, ArrowRight, Activity, Smile, RefreshCw, Calendar } from 'lucide-react';
import { scheduleTasks, addDays, formatDate, minutesToTime } from '../lib/scheduler';

interface ChatAssistantProps {
  settings: UserSettings;
  projects: Project[];
  tasks: Task[];
  onUpdateUserSettings: (settings: UserSettings) => Promise<void>;
  onUpdateTasks: (tasks: Task[]) => Promise<void>;
  onSaveProject: (project: Project, tasks: Task[]) => Promise<void>;
}

export default function ChatAssistant({ settings, projects, tasks, onUpdateUserSettings, onUpdateTasks, onSaveProject }: ChatAssistantProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: `Bonjour ${settings.name || "Aventurier"} ! Je suis votre Chef de Projet IA personnel. 
      Je peux réajuster l'intégralité de votre calendrier en fonction de votre état physique ou de vos contraintes. 
      N'hésitez pas à me confier vos besoins :
      
      • "Je suis fatigué aujourd'hui." (divisera la charge de travail)
      • "Je pars trois jours en vacances." (bloquera les prochains jours et repoussera les tâches)
      • "Je veux finir ce projet plus vite." (augmentera le rythme quotidien autorisépour un projet)
      • "Ajoute une étape de test final pour mon projet." (insérera l'étape au bon endroit)`,
      timestamp: new Date().toISOString()
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: Math.random().toString(36).substring(7),
      sender: 'user',
      text: inputText,
      timestamp: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputText('');
    setIsLoading(true);

    try {
      // Fetch Gemini analysis from our proxy API
      const response = await fetch('/api/chat-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage.text,
          activeProjects: projects.filter(p => p.status === 'in_progress'),
          pendingTasks: tasks.filter(t => t.status !== 'completed'),
          userSettings: settings
        })
      });

      if (!response.ok) throw new Error("Erreur de communication avec l'IA.");

      const data = await response.json();

      const aiMessage: ChatMessage = {
        id: Math.random().toString(36).substring(7),
        sender: 'ai',
        text: data.messageText,
        timestamp: new Date().toISOString(),
        suggestedActions: data.suggestedActions || []
      };

      setMessages(prev => [...prev, aiMessage]);

    } catch (error) {
      console.error(error);
      const errMessage: ChatMessage = {
        id: Math.random().toString(36).substring(7),
        sender: 'ai',
        text: "Désolé, je rencontre une petite difficulté pour analyser cette requête. Essayons une autre approche.",
        timestamp: new Date().toISOString()
      };
      setMessages(prev => [...prev, errMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExecuteAction = async (actionType: string, payload: any) => {
    try {
      if (actionType === 'reduce_load') {
        // Reduce user's active availability times or project caps for today
        const factor = payload.factor || 0.5;
        const todayStr = formatDate(new Date());

        // We can temporarily divide the max hours allowed per day for ALL projects by half
        const updatedProjects = projects.map(proj => ({
          ...proj,
          maxHoursPerDay: Math.max(1, Math.round(proj.maxHoursPerDay * factor))
        }));

        // Re-schedule all tasks with these tighter project constraints
        const rebalanced = scheduleTasks(tasks, updatedProjects, settings);
        
        // Save back
        for (const proj of updatedProjects) {
          const pTasks = rebalanced.filter(t => t.projectId === proj.id);
          await onSaveProject(proj, pTasks);
        }

        alert("Charge de travail allégée ! Les tâches ont été réparties sur les jours suivants.");
      }

      else if (actionType === 'reschedule') {
        // Vacation block: push all tasks scheduled in next X days
        const daysToBlock = payload.days || 3;
        const today = new Date();
        
        // Let's gather the dates to free
        const datesToBlock: string[] = [];
        for (let i = 0; i < daysToBlock; i++) {
          datesToBlock.push(addDays(formatDate(today), i));
        }

        // Shift task scheduledDates to after the blocked window
        const targetStartDate = addDays(formatDate(today), daysToBlock);

        // Create temporary settings that makes these days unavailable for the scheduler
        const updatedTasks = tasks.map(t => {
          if (t.scheduledDate && datesToBlock.includes(t.scheduledDate)) {
            // Push it forward
            return {
              ...t,
              scheduledDate: targetStartDate,
              scheduledStartTime: '09:00',
              scheduledEndTime: minutesToTime(900 + t.durationMinutes)
            };
          }
          return t;
        });

        // Recalculate everything starting from targetStartDate for the shifted ones
        const rebalanced = scheduleTasks(updatedTasks, projects, settings);
        await onUpdateTasks(rebalanced);

        alert(`Planning recalculé ! Les ${daysToBlock} prochains jours ont été libérés pour vos vacances.`);
      }

      else if (actionType === 'speed_up') {
        // Boost project limits
        const targetProjId = payload.projectId || (projects[0]?.id);
        if (!targetProjId) return;

        const updatedProjects = projects.map(proj => {
          if (proj.id === targetProjId) {
            return {
              ...proj,
              maxHoursPerDay: Math.min(10, proj.maxHoursPerDay + 2), // Boost allowed hours per day
              priority: 'high' as any
            };
          }
          return proj;
        });

        const rebalanced = scheduleTasks(tasks, updatedProjects, settings);
        for (const proj of updatedProjects) {
          const pTasks = rebalanced.filter(t => t.projectId === proj.id);
          await onSaveProject(proj, pTasks);
        }

        alert("Mode accélération activé pour ce projet ! Le rythme de planification quotidien a été augmenté.");
      }

      else if (actionType === 'add_task') {
        // Add a specific task to the first available project
        const targetProj = projects[0];
        if (!targetProj) {
          alert("Veuillez d'abord créer un projet.");
          return;
        }

        const newTask: Task = {
          id: Math.random().toString(36).substring(7),
          projectId: targetProj.id,
          projectName: targetProj.name,
          projectColor: targetProj.color,
          title: payload.taskTitle || "Étape additionnelle IA",
          description: "Généré automatiquement par vos consignes de discussion.",
          durationMinutes: payload.taskDuration || 60,
          difficulty: 'medium',
          dependencies: [],
          deliverables: "Livrable validé",
          status: 'pending',
          order: tasks.filter(t => t.projectId === targetProj.id).length,
          isBlocked: false
        };

        const rebalanced = scheduleTasks([...tasks, newTask], projects, settings);
        await onUpdateTasks(rebalanced);

        alert("Nouvelle étape de travail insérée avec succès dans votre calendrier !");
      }

      // Append a success message from AI in chat
      setMessages(prev => [...prev, {
        id: Math.random().toString(36).substring(7),
        sender: 'ai',
        text: "J'ai bien appliqué les ajustements nécessaires et replanifié l'ensemble de votre calendrier de projet. Vous pouvez consulter les changements sur votre Tableau de Bord ou le Calendrier.",
        timestamp: new Date().toISOString()
      }]);

    } catch (err) {
      console.error(err);
      alert("Erreur lors de l'exécution de l'ajustement IA.");
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-2 h-[calc(100vh-140px)] flex flex-col justify-between bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
      
      {/* Discussion Header */}
      <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-855 flex items-center gap-3">
        <Sparkles className="h-5 w-5 text-neutral-500 dark:text-neutral-400 animate-pulse" />
        <div>
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-white tracking-tight">Discussion Chef de Projet IA</h2>
          <span className="text-[10px] text-neutral-450 dark:text-neutral-500 font-mono">EN DIRECT • MODÈLE GEMINI 2.5 FLASH</span>
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 p-5 overflow-y-auto space-y-4">
        {messages.map((msg) => {
          const isAI = msg.sender === 'ai';
          return (
            <div key={msg.id} className={`flex ${isAI ? 'justify-start' : 'justify-end'} w-full`}>
              <div className={`max-w-xl p-4 rounded-2xl text-xs leading-relaxed space-y-3 ${
                isAI 
                  ? 'bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 text-neutral-800 dark:text-neutral-200' 
                  : 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-medium self-end shadow-sm'
              }`}>
                {/* Text render */}
                <div className="whitespace-pre-line font-light">{msg.text}</div>

                {/* Suggested AI actions buttons */}
                {isAI && msg.suggestedActions && msg.suggestedActions.length > 0 && (
                  <div className="pt-2 border-t border-neutral-200 dark:border-neutral-900 space-y-2">
                    <span className="text-[9px] font-bold text-neutral-400 dark:text-neutral-500 font-mono block uppercase tracking-wider">Ajustements suggérés :</span>
                    <div className="flex flex-col gap-1.5">
                      {msg.suggestedActions.map((act, index) => (
                        <button
                          key={index}
                          onClick={() => handleExecuteAction(act.type, act.payload)}
                          className="w-full p-2.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-350 dark:hover:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-850 text-neutral-800 dark:text-white font-semibold rounded-xl text-left flex items-center justify-between group transition-all text-xs"
                        >
                          <span className="flex items-center gap-2">
                            {act.type === 'reduce_load' && <Activity className="h-3.5 w-3.5 text-yellow-500" />}
                            {act.type === 'reschedule' && <Calendar className="h-3.5 w-3.5 text-blue-500" />}
                            {act.type === 'speed_up' && <RefreshCw className="h-3.5 w-3.5 text-green-500" />}
                            {act.type === 'add_task' && <Sparkles className="h-3.5 w-3.5 text-purple-500" />}
                            {act.label}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-neutral-450 group-hover:text-neutral-900 dark:group-hover:text-white transition-transform group-hover:translate-x-0.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex justify-start w-full">
            <div className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 text-neutral-500 dark:text-neutral-400 p-3 rounded-2xl text-xs flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-neutral-450 dark:text-neutral-500" />
              <span>Analyse de vos charges de travail en cours...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input box */}
      <form onSubmit={handleSendMessage} className="p-4 bg-neutral-50 dark:bg-neutral-955 border-t border-neutral-200 dark:border-neutral-850 flex gap-2">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Dites à l'IA : 'Je suis trop fatigué' ou 'Décale de 3 jours'..."
          className="flex-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl px-4 py-3 text-xs text-neutral-850 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-600 focus:outline-none focus:border-neutral-350"
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={!inputText.trim() || isLoading}
          className="p-3 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 hover:opacity-90 disabled:opacity-30 rounded-xl transition-all flex items-center justify-center flex-shrink-0"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

    </div>
  );
}
