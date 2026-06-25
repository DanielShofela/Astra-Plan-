import React, { useState } from 'react';
import { Project, Task, UserSettings, Priority, ProjectStatus, ProjectComment, ProjectAttachment } from '../types';
import { 
  FolderPlus, Plus, Sparkles, Loader2, Calendar, Target, 
  Trash2, Layers, CheckCircle, ChevronRight, MessageSquare, 
  Paperclip, Tag, AlertTriangle, Play, HelpCircle, Save 
} from 'lucide-react';
import { scheduleTasks } from '../lib/scheduler';

interface ProjectManagerProps {
  userId: string | null;
  settings: UserSettings;
  projects: Project[];
  tasks: Task[];
  onSaveProject: (project: Project, tasks: Task[]) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
}

export default function ProjectManager({ userId, settings, projects, tasks, onSaveProject, onDeleteProject }: ProjectManagerProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isPlanningAI, setIsPlanningAI] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Développement');
  const [priority, setPriority] = useState<Priority>('medium');
  const [objective, setObjective] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [deadline, setDeadline] = useState(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
  const [maxHoursPerDay, setMaxHoursPerDay] = useState(3);
  const [maxHoursPerWeek, setMaxHoursPerWeek] = useState(15);
  const [tagsString, setTagsString] = useState('');
  const [color, setColor] = useState('#3b82f6'); // Default Blue

  // Comments & Attachments states
  const [newCommentText, setNewCommentText] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const selectedProject = projects.find(p => p.id === selectedProjectId);
  const projectTasks = tasks.filter(t => t.projectId === selectedProjectId).sort((a, b) => a.order - b.order);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) return;

    setIsPlanningAI(true);
    try {
      // 1. Call our secure server-side endpoint `/api/plan-project` to plan with Gemini
      const response = await fetch('/api/plan-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description,
          category,
          priority,
          deadline,
          userSettings: settings,
          otherProjectsCount: projects.filter(p => p.status === 'in_progress').length
        })
      });

      if (!response.ok) {
        throw new Error("Impossible d'obtenir une réponse de planification IA.");
      }

      const aiPlan = await response.json();

      // Create new Project object
      const newProjId = Math.random().toString(36).substring(7);
      const tags = tagsString.split(',').map(t => t.trim()).filter(Boolean);

      const newProject: Project = {
        id: newProjId,
        name,
        description,
        category,
        priority,
        objective: aiPlan.objectiveSummary || objective,
        startDate,
        deadline,
        maxHoursPerDay,
        maxHoursPerWeek,
        estimatedTotalTime: aiPlan.estimatedTotalHours || 10,
        status: 'in_progress',
        tags,
        color,
        comments: [],
        attachments: []
      };

      // Create tasks from AI planning
      const newTasks: Task[] = (aiPlan.tasks || []).map((t: any, index: number) => ({
        id: Math.random().toString(36).substring(7),
        projectId: newProjId,
        projectName: name,
        projectColor: color,
        title: t.title,
        description: t.description,
        durationMinutes: t.durationMinutes || 90,
        difficulty: t.difficulty || 'medium',
        dependencies: [], // Resolve dependencies below
        deliverables: t.deliverables || '',
        status: 'pending',
        order: index,
        isBlocked: false,
      }));

      // Resolve dependencies inside generated plan
      (aiPlan.tasks || []).forEach((t: any, index: number) => {
        if (t.tempDependencies && Array.isArray(t.tempDependencies)) {
          t.tempDependencies.forEach((depIdx: number) => {
            if (newTasks[depIdx]) {
              newTasks[index].dependencies.push(newTasks[depIdx].id);
            }
          });
        }
      });

      // 2. Schedule all tasks (integrates new ones with existing ones)
      const allExistingTasks = tasks.filter(t => t.projectId !== newProjId);
      const allCombinedTasks = [...allExistingTasks, ...newTasks];
      const scheduledCombined = scheduleTasks(allCombinedTasks, [...projects, newProject], settings);

      // Save to Cloud / Local
      const projectTasksOnly = scheduledCombined.filter(t => t.projectId === newProjId);
      const updatedExistingTasks = scheduledCombined.filter(t => t.projectId !== newProjId);

      // Save new project
      await onSaveProject(newProject, projectTasksOnly);

      // Save updated scheduling for existing tasks as well
      if (updatedExistingTasks.length > 0) {
        // Save the rest as well to keep planning integrated
        for (const proj of projects) {
          const pTasks = updatedExistingTasks.filter(t => t.projectId === proj.id);
          await onSaveProject(proj, pTasks);
        }
      }

      // Reset form & view project
      setIsCreating(false);
      setName('');
      setDescription('');
      setObjective('');
      setSelectedProjectId(newProjId);

    } catch (error) {
      console.error(error);
      alert("Erreur lors de la création intelligente du projet par l'IA. Essai de création simple...");
      // Simple fallback if AI fails
      const fallbackId = Math.random().toString(36).substring(7);
      const fallbackProj: Project = {
        id: fallbackId,
        name,
        description,
        category,
        priority,
        objective: objective || name,
        startDate,
        deadline,
        maxHoursPerDay,
        maxHoursPerWeek,
        estimatedTotalTime: 5,
        status: 'in_progress',
        tags: [],
        color,
        comments: [],
        attachments: []
      };
      const fallbackTask: Task = {
        id: Math.random().toString(36).substring(7),
        projectId: fallbackId,
        projectName: name,
        projectColor: color,
        title: "Première étape de configuration",
        description: "Initialiser les tâches et objectifs du projet.",
        durationMinutes: 60,
        difficulty: 'easy',
        dependencies: [],
        deliverables: "Plan initial validé",
        status: 'pending',
        order: 0,
        isBlocked: false
      };
      await onSaveProject(fallbackProj, [fallbackTask]);
      setSelectedProjectId(fallbackId);
      setIsCreating(false);
    } finally {
      setIsPlanningAI(false);
    }
  };

  const handleAddTask = async () => {
    if (!selectedProject) return;
    const newTask: Task = {
      id: Math.random().toString(36).substring(7),
      projectId: selectedProject.id,
      projectName: selectedProject.name,
      projectColor: selectedProject.color,
      title: "Nouvelle sous-étape",
      description: "Description de l'action à réaliser.",
      durationMinutes: 60,
      difficulty: 'medium',
      dependencies: [],
      deliverables: "Livrable de l'étape",
      status: 'pending',
      order: projectTasks.length,
      isBlocked: false
    };

    const newTasks = [...projectTasks, newTask];
    const allOtherTasks = tasks.filter(t => t.projectId !== selectedProject.id);
    const scheduled = scheduleTasks([...allOtherTasks, ...newTasks], projects, settings);

    await onSaveProject(selectedProject, scheduled.filter(t => t.projectId === selectedProject.id));
  };

  const handleUpdateTaskField = async (taskId: string, field: keyof Task, value: any) => {
    if (!selectedProject) return;
    const updatedTasks = projectTasks.map(t => {
      if (t.id === taskId) {
        return { ...t, [field]: value };
      }
      return t;
    });

    const allOtherTasks = tasks.filter(t => t.projectId !== selectedProject.id);
    const scheduled = scheduleTasks([...allOtherTasks, ...updatedTasks], projects, settings);

    await onSaveProject(selectedProject, scheduled.filter(t => t.projectId === selectedProject.id));
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!selectedProject) return;
    const remainingTasks = projectTasks.filter(t => t.id !== taskId);
    const allOtherTasks = tasks.filter(t => t.projectId !== selectedProject.id);
    const scheduled = scheduleTasks([...allOtherTasks, ...remainingTasks], projects, settings);

    await onSaveProject(selectedProject, scheduled.filter(t => t.projectId === selectedProject.id));
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !newCommentText.trim()) return;

    const newComment: ProjectComment = {
      id: Math.random().toString(36).substring(7),
      authorName: settings.name || "Moi",
      text: newCommentText,
      timestamp: new Date().toISOString()
    };

    const updatedProj: Project = {
      ...selectedProject,
      comments: [...(selectedProject.comments || []), newComment]
    };

    await onSaveProject(updatedProj, projectTasks);
    setNewCommentText('');
  };

  const handleFileUpload = async (files: FileList) => {
    if (!selectedProject || files.length === 0) return;
    const file = files[0];

    // Simulate upload/attachment save
    const newAttachment: ProjectAttachment = {
      id: Math.random().toString(36).substring(7),
      name: file.name,
      type: file.type || 'application/octet-stream',
      url: '#'
    };

    const updatedProj: Project = {
      ...selectedProject,
      attachments: [...(selectedProject.attachments || []), newAttachment]
    };

    await onSaveProject(updatedProj, projectTasks);
  };

  return (
    <div className="max-w-6xl mx-auto py-2 grid grid-cols-1 md:grid-cols-3 gap-6 text-neutral-800 dark:text-neutral-200">
      
      {/* Left Sidebar: Project List */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm h-[calc(100vh-140px)] flex flex-col justify-between">
        <div className="space-y-4 overflow-y-auto pr-1">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-semibold tracking-tight text-neutral-900 dark:text-white flex items-center gap-2">
              <Layers className="h-4 w-4 text-neutral-450 dark:text-neutral-500" /> Vos Projets
            </h2>
            <button
              onClick={() => { setIsCreating(true); setSelectedProjectId(null); }}
              className="px-2.5 py-1.5 text-white hover:opacity-90 rounded-lg transition-all flex items-center gap-1 text-xs font-semibold"
              style={{ backgroundColor: settings.accentColor || '#007AFF' }}
            >
              <Plus className="h-3.5 w-3.5" /> Créer
            </button>
          </div>

          <div className="space-y-2 pt-2">
            {projects.length === 0 ? (
              <div className="text-center py-12 text-neutral-450 dark:text-neutral-500 italic text-xs">
                Aucun projet enregistré. Utilisez le bouton ci-dessus pour planifier un projet avec l'IA.
              </div>
            ) : (
              projects.map(p => {
                const pTasks = tasks.filter(t => t.projectId === p.id);
                const completed = pTasks.filter(t => t.status === 'completed').length;
                const progress = pTasks.length > 0 ? Math.round((completed / pTasks.length) * 100) : 0;

                return (
                  <button
                    key={p.id}
                    onClick={() => { setSelectedProjectId(p.id); setIsCreating(false); }}
                    className={`w-full p-3.5 rounded-xl text-left border transition-all flex flex-col justify-between h-24 ${
                      selectedProjectId === p.id && !isCreating
                        ? 'bg-neutral-50 dark:bg-neutral-950 border-neutral-400 dark:border-neutral-600 ring-1 ring-neutral-200 dark:ring-neutral-800 shadow-inner'
                        : 'bg-neutral-50 dark:bg-neutral-950/40 border-neutral-200 dark:border-neutral-850 hover:border-neutral-350 dark:hover:border-neutral-755'
                    }`}
                  >
                    <div className="flex items-center gap-2 justify-between w-full">
                      <div className="flex items-center gap-2 overflow-hidden">
                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
                        <span className="font-semibold text-neutral-900 dark:text-white text-xs truncate leading-none">{p.name}</span>
                      </div>
                      <span className={`text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded ${
                        p.priority === 'high' ? 'bg-red-500/10 text-red-500 dark:text-red-400' : p.priority === 'medium' ? 'bg-blue-500/10 text-blue-500 dark:text-blue-400' : 'bg-neutral-500/10 text-neutral-500 dark:text-neutral-400'
                      }`}>
                        {p.priority}
                      </span>
                    </div>

                    <div className="w-full space-y-1.5">
                      <div className="flex justify-between text-[10px] text-neutral-400 dark:text-neutral-500 font-mono">
                        <span>{completed}/{pTasks.length} étapes</span>
                        <span>{progress}%</span>
                      </div>
                      <div className="h-1 w-full bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                        <div className="h-full bg-neutral-900 dark:bg-white transition-all duration-300" style={{ width: `${progress}%`, backgroundColor: p.color }} />
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Small motivational AI info footer */}
        <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800/80 text-[10px] text-neutral-450 dark:text-neutral-500 italic flex items-center gap-2 leading-relaxed">
          <Sparkles className="h-4 w-4 text-neutral-400 dark:text-neutral-550 flex-shrink-0" />
          <span>L'IA planifie et équilibre vos projets automatiquement.</span>
        </div>
      </div>

      {/* Main Section: Create Form or Project Details */}
      <div className="md:col-span-2 space-y-4">
        
        {/* CREATE FORM */}
        {isCreating && (
          <form onSubmit={handleCreateProject} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-white mb-1 flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-neutral-450 dark:text-neutral-500" /> Planifier un nouveau projet par l'IA
              </h2>
              <p className="text-neutral-500 dark:text-neutral-400 text-xs leading-relaxed">
                Décrivez votre projet le plus précisément possible. Notre chef de projet IA va concevoir un plan d'action optimal, estimer les durées et intégrer de façon transparente ces tâches à votre agenda.
              </p>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-450 dark:text-neutral-500 uppercase tracking-wider mb-1">Nom du projet</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Refonte du site vitrine..."
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2.5 text-xs text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350 dark:focus:border-neutral-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-450 dark:text-neutral-500 uppercase tracking-wider mb-1">Catégorie</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2.5 text-xs text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350 dark:focus:border-neutral-700"
                  >
                    <option value="Développement">Développement</option>
                    <option value="Études & Scolaire">Études & Scolaire</option>
                    <option value="Sport & Bien-être">Sport & Bien-être</option>
                    <option value="Création & Design">Création & Design</option>
                    <option value="Perso & Maison">Perso & Maison</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-450 dark:text-neutral-500 uppercase tracking-wider mb-1">Description détaillée (L'IA l'utilisera pour découper les étapes)</label>
                <textarea
                  required
                  rows={4}
                  placeholder="Décrivez les objectifs, le travail nécessaire et les contraintes éventuelles..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2.5 text-xs text-neutral-800 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-600 focus:outline-none focus:border-neutral-350 dark:focus:border-neutral-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-450 dark:text-neutral-500 uppercase tracking-wider mb-1">Priorité</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as Priority)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2.5 text-xs text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350 dark:focus:border-neutral-700"
                  >
                    <option value="high">Haute urgence 🔴</option>
                    <option value="medium">Moyenne 🟡</option>
                    <option value="low">Basse priorité 🟢</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-450 dark:text-neutral-500 uppercase tracking-wider mb-1">Date de début</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2 text-xs text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-450 dark:text-neutral-500 uppercase tracking-wider mb-1">Date limite (Deadline)</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2 text-xs text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-450 dark:text-neutral-500 uppercase tracking-wider mb-1">Temps max / jour (heures)</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={maxHoursPerDay}
                    onChange={(e) => setMaxHoursPerDay(Number(e.target.value))}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2 text-xs text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-450 dark:text-neutral-500 uppercase tracking-wider mb-1">Couleur visuelle</label>
                  <div className="flex gap-2 items-center h-9">
                    {['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'].map(c => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setColor(c)}
                        className={`w-6 h-6 rounded-full border transition-transform ${color === c ? 'scale-115 border-white' : 'border-neutral-200 dark:border-neutral-800'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-450 dark:text-neutral-500 uppercase tracking-wider mb-1">Tags (séparés par virgule)</label>
                  <input
                    type="text"
                    placeholder="Ex: frontend, design"
                    value={tagsString}
                    onChange={(e) => setTagsString(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2 text-xs text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="flex-1 py-3 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-300 rounded-xl font-semibold text-xs hover:text-neutral-900 dark:hover:text-white transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isPlanningAI}
                className="flex-1 py-3 text-white font-semibold rounded-xl text-xs hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                style={{ backgroundColor: settings.accentColor || '#007AFF' }}
              >
                {isPlanningAI ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Analyse IA en cours...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Générer le plan d'action
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* PROJECT DETAILS VIEW */}
        {selectedProject && !isCreating && (
          <div className="space-y-4">
            
            {/* Upper Details Header */}
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: selectedProject.color }} />
                  <div>
                    <h1 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-white leading-tight">{selectedProject.name}</h1>
                    <p className="text-[10px] text-neutral-400 dark:text-neutral-500 mt-0.5 uppercase tracking-wider font-semibold font-mono">{selectedProject.category}</p>
                  </div>
                </div>
                
                <button
                  onClick={() => {
                    if(confirm("Voulez-vous vraiment supprimer ce projet ? Tout le calendrier sera recalculé.")) {
                      onDeleteProject(selectedProject.id);
                      setSelectedProjectId(null);
                    }
                  }}
                  className="p-1.5 text-neutral-400 hover:text-red-500 rounded-lg hover:bg-red-500/10 transition-colors"
                  title="Supprimer le projet"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="text-xs text-neutral-600 dark:text-neutral-300 font-light leading-relaxed">
                {selectedProject.description}
              </div>

              {selectedProject.objective && (
                <div className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-xl p-3 text-xs flex items-start gap-2.5">
                  <Target className="h-4 w-4 text-neutral-400 dark:text-neutral-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-neutral-800 dark:text-white block mb-0.5">Objectif IA Défini :</span>
                    <span className="text-neutral-500 dark:text-neutral-400 leading-relaxed">{selectedProject.objective}</span>
                  </div>
                </div>
              )}

              {/* Key metadata badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-[10px] font-mono">
                <div className="p-2.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-xl">
                  <span className="text-neutral-400 dark:text-neutral-500 block uppercase">DURÉE ESTIMÉE</span>
                  <span className="text-neutral-800 dark:text-white font-semibold text-xs">{selectedProject.estimatedTotalTime}h</span>
                </div>
                <div className="p-2.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-xl">
                  <span className="text-neutral-400 dark:text-neutral-500 block uppercase">DATE LIMITE</span>
                  <span className="text-neutral-800 dark:text-white font-semibold text-xs">{selectedProject.deadline}</span>
                </div>
                <div className="p-2.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-xl">
                  <span className="text-neutral-400 dark:text-neutral-500 block uppercase">MAX / JOUR</span>
                  <span className="text-neutral-800 dark:text-white font-semibold text-xs">{selectedProject.maxHoursPerDay}h</span>
                </div>
                <div className="p-2.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-xl">
                  <span className="text-neutral-400 dark:text-neutral-500 block uppercase">PRIORITÉ</span>
                  <span className={`font-semibold text-xs uppercase ${selectedProject.priority === 'high' ? 'text-red-500 dark:text-red-400' : 'text-blue-500 dark:text-blue-400'}`}>
                    {selectedProject.priority}
                  </span>
                </div>
              </div>
            </div>

            {/* Middle Section: Project Action Steps (Tasks) */}
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-sm uppercase tracking-wider text-neutral-400 dark:text-neutral-550 font-semibold flex items-center gap-2">
                  <Layers className="h-4 w-4" /> Les Étapes de Travail
                </h2>
                <button
                  onClick={handleAddTask}
                  className="px-2.5 py-1 text-white rounded text-[11px] font-medium flex items-center gap-1 hover:opacity-90 transition-all"
                  style={{ backgroundColor: settings.accentColor || '#007AFF' }}
                >
                  <Plus className="h-3.5 w-3.5" /> Ajouter
                </button>
              </div>

              <div className="space-y-2.5">
                {projectTasks.length === 0 ? (
                  <div className="text-center py-6 text-neutral-450 dark:text-neutral-500 text-xs italic">
                    Aucune étape pour ce projet. Ajoutez-en une manuellement.
                  </div>
                ) : (
                  projectTasks.map((task, idx) => (
                    <div key={task.id} className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-xl p-3.5 space-y-2 text-xs">
                      <div className="flex justify-between items-start gap-4">
                        <div className="flex-1 space-y-1.5">
                          <input
                            type="text"
                            value={task.title}
                            onChange={(e) => handleUpdateTaskField(task.id, 'title', e.target.value)}
                            className="w-full bg-transparent text-neutral-900 dark:text-white font-semibold focus:bg-neutral-100 dark:focus:bg-neutral-900 focus:outline-none p-1 rounded transition-colors text-xs"
                          />
                          <textarea
                            value={task.description}
                            rows={1}
                            onChange={(e) => handleUpdateTaskField(task.id, 'description', e.target.value)}
                            className="w-full bg-transparent text-neutral-500 dark:text-neutral-400 font-light focus:bg-neutral-100 dark:focus:bg-neutral-900 focus:outline-none p-1 rounded transition-colors text-xs"
                          />
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleDeleteTask(task.id)}
                            className="p-1.5 text-neutral-400 hover:text-red-500 rounded hover:bg-red-500/10 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Settings of the individual step */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-900/60 font-mono text-[10px] text-neutral-400 dark:text-neutral-500">
                        <div className="flex items-center gap-1.5">
                          <span>Durée :</span>
                          <select
                            value={task.durationMinutes}
                            onChange={(e) => handleUpdateTaskField(task.id, 'durationMinutes', Number(e.target.value))}
                            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded px-1.5 py-0.5 text-neutral-800 dark:text-white text-[10px]"
                          >
                            <option value={30}>30 min</option>
                            <option value={45}>45 min</option>
                            <option value={60}>1h</option>
                            <option value={90}>1h30</option>
                            <option value={120}>2h</option>
                            <option value={180}>3h</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span>Difficulté :</span>
                          <select
                            value={task.difficulty}
                            onChange={(e) => handleUpdateTaskField(task.id, 'difficulty', e.target.value)}
                            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded px-1.5 py-0.5 text-neutral-800 dark:text-white text-[10px]"
                          >
                            <option value="easy">Facile</option>
                            <option value="medium">Moyenne</option>
                            <option value="hard">Difficile</option>
                          </select>
                        </div>

                        <div className="flex items-center justify-end text-[10px] font-semibold text-neutral-500">
                          {task.scheduledDate ? (
                            <span className="text-green-600 dark:text-green-500">
                              📅 {task.scheduledDate} • {task.scheduledStartTime}
                            </span>
                          ) : (
                            <span className="text-yellow-600 dark:text-yellow-500 italic">Non planifié</span>
                          )}
                        </div>
                      </div>

                      {/* Deliverables display */}
                      <div className="bg-neutral-100/50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-900/80 rounded px-2.5 py-1 text-[10px] text-neutral-500 dark:text-neutral-400 mt-1.5">
                        <span className="text-neutral-400 dark:text-neutral-500 font-semibold uppercase font-mono mr-1">LIVRABLE :</span>
                        <input
                          type="text"
                          value={task.deliverables || ''}
                          onChange={(e) => handleUpdateTaskField(task.id, 'deliverables', e.target.value)}
                          className="bg-transparent text-neutral-700 dark:text-neutral-300 focus:outline-none w-[80%] font-light"
                          placeholder="Ex: Maquette finalisée..."
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Lower Section: Comments & Upload / Attachments */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              {/* File Upload / Attachments card */}
              <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm space-y-4">
                <h3 className="text-xs uppercase tracking-wider text-neutral-400 dark:text-neutral-500 font-semibold flex items-center gap-1.5">
                  <Paperclip className="h-4 w-4" /> Pièces jointes ({selectedProject.attachments?.length || 0})
                </h3>

                {/* Drag and Drop zone */}
                <div
                  onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={(e) => { e.preventDefault(); setIsDraggingFile(false); handleFileUpload(e.dataTransfer.files); }}
                  className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors text-xs ${
                    isDraggingFile 
                      ? 'border-neutral-400 bg-neutral-100/50 dark:border-white dark:bg-neutral-950/40 text-neutral-900 dark:text-white' 
                      : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-950/20 text-neutral-500'
                  }`}
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.onchange = (e: any) => { handleFileUpload(e.target.files); };
                    input.click();
                  }}
                >
                  <p className="font-semibold text-neutral-500 dark:text-neutral-400">Glissez-déposez un fichier ici</p>
                  <p className="text-[10px] text-neutral-400 dark:text-neutral-600 mt-0.5">ou cliquez pour parcourir les documents</p>
                </div>

                {/* File list */}
                {selectedProject.attachments && selectedProject.attachments.length > 0 && (
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {selectedProject.attachments.map(att => (
                      <div key={att.id} className="p-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-lg flex items-center justify-between text-xs font-mono">
                        <span className="text-neutral-700 dark:text-neutral-300 truncate w-3/4">{att.name}</span>
                        <span className="text-[9px] text-neutral-400 dark:text-neutral-600 uppercase">{att.type.split('/')[1] || 'FILE'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Comment discussion card */}
              <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm space-y-4">
                <h3 className="text-xs uppercase tracking-wider text-neutral-400 dark:text-neutral-500 font-semibold flex items-center gap-1.5">
                  <MessageSquare className="h-4 w-4" /> Commentaires & Journal ({selectedProject.comments?.length || 0})
                </h3>

                <form onSubmit={handleAddComment} className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="Ajoutez une note, une idée, un commentaire..."
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                    className="flex-1 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-3 text-white font-semibold rounded-lg text-xs hover:opacity-90 transition-all flex-shrink-0"
                    style={{ backgroundColor: settings.accentColor || '#007AFF' }}
                  >
                    Note
                  </button>
                </form>

                {/* Comment list */}
                {selectedProject.comments && selectedProject.comments.length > 0 ? (
                  <div className="space-y-2 max-h-32 overflow-y-auto pr-1">
                    {selectedProject.comments.map(c => (
                      <div key={c.id} className="p-2.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-xl text-xs space-y-1">
                        <div className="flex justify-between items-center text-[10px] font-mono">
                          <span className="font-semibold text-neutral-800 dark:text-white">{c.authorName}</span>
                          <span className="text-neutral-400 dark:text-neutral-500">
                            {new Date(c.timestamp).toLocaleDateString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-neutral-600 dark:text-neutral-300 font-light leading-relaxed">{c.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[10px] italic text-neutral-400 dark:text-neutral-650 py-3 text-center">
                    Aucune note ou commentaire sur ce projet.
                  </div>
                )}
              </div>

            </div>

          </div>
        )}

        {/* If neither creating nor selected */}
        {!selectedProject && !isCreating && (
          <div className="bg-white dark:bg-neutral-900/50 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center space-y-4 flex flex-col items-center justify-center h-[calc(100vh-140px)] shadow-xs">
            <FolderPlus className="h-10 w-10 text-neutral-400 dark:text-neutral-600" />
            <div>
              <h3 className="text-base font-semibold text-neutral-900 dark:text-white mb-1">Gérez vos projets intelligemment</h3>
              <p className="text-neutral-500 dark:text-neutral-400 text-xs max-w-sm mx-auto leading-relaxed">
                Sélectionnez un projet existant à gauche ou cliquez sur "Créer" pour planifier votre prochain grand objectif avec l'IA.
              </p>
            </div>
            <button
              onClick={() => setIsCreating(true)}
              className="py-2.5 px-5 text-white rounded-xl font-bold text-xs transition-all flex items-center gap-2 shadow-xs hover:opacity-90 transition-opacity"
              style={{ backgroundColor: settings.accentColor || '#007AFF' }}
            >
              <Sparkles className="h-4 w-4" /> Planifier avec l'IA
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
