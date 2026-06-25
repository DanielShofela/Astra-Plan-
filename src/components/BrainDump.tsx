import { useState, useEffect, useRef, FormEvent } from 'react';
import { Brain, Inbox, Plus, Search, Filter, Trash2, Archive, FolderKanban, Sparkles, Mic, Image as ImageIcon, FileText, Link as LinkIcon, MapPin, Merge, Check, Edit3, AlertCircle, Calendar, ChevronDown, ChevronUp, RefreshCw, CheckCircle2, MessageSquare, Clock, ArrowRight, Send, Play, Square, X, Award, Eye, FileUp, CheckSquare } from 'lucide-react';
import { BrainDumpIdea, IdeaStatus, IdeaType, Project, Task, UserSettings } from '../types';
import { saveIdea, deleteIdea, getIdeas, auth } from '../lib/firebase';
import { motion, AnimatePresence } from 'motion/react';

interface BrainDumpProps {
  userId: string | null;
  settings: UserSettings;
  projects: Project[];
  tasks: Task[];
  onSaveProject: (project: Project, projTasks: Task[]) => Promise<void>;
  onNavigateTo: (view: 'dashboard' | 'today' | 'projects' | 'calendar' | 'stats' | 'chat' | 'braindump') => void;
}

export default function BrainDump({ userId, settings, projects, tasks, onSaveProject, onNavigateTo }: BrainDumpProps) {
  // State variables
  const [ideas, setIdeas] = useState<BrainDumpIdea[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  
  // Filters
  const [statusFilter, setStatusFilter] = useState<IdeaStatus | 'all'>('unprocessed');
  const [typeFilter, setTypeFilter] = useState<IdeaType | 'all'>('all');
  const [importanceFilter, setImportanceFilter] = useState<'high' | 'medium' | 'low' | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState<BrainDumpIdea['source'] | 'all'>('all');
  const [aiMatchingIds, setAiMatchingIds] = useState<string[] | null>(null);

  // Expanded card state
  const [expandedIdeaId, setExpandedIdeaId] = useState<string | null>(null);

  // Modal / Creator State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [newText, setNewText] = useState<string>('');
  const [selectedSource, setSelectedSource] = useState<BrainDumpIdea['source']>('text');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [docUrl, setDocUrl] = useState<string>('');
  const [linkUrl, setLinkUrl] = useState<string>('');
  const [audioBlobUrl, setAudioBlobUrl] = useState<string>('');
  const [gpsData, setGpsData] = useState<BrainDumpIdea['gps'] | undefined>(undefined);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);

  // Audio recording simulation & Speech to text
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingDuration, setRecordingDuration] = useState<number>(0);
  const recordingTimerRef = useRef<any>(null);
  const recognitionRef = useRef<any>(null);

  // Proximity & Similarities detection
  const [currentSuggestions, setCurrentSuggestions] = useState<any[]>([]);
  const [showProximityPanel, setShowProximityPanel] = useState<boolean>(false);

  // Inline editing state for expanded idea
  const [editingIdea, setEditingIdea] = useState<BrainDumpIdea | null>(null);

  // Weekly review mode state
  const [isWeeklyReviewMode, setIsWeeklyReviewMode] = useState<boolean>(false);
  const [reviewIndex, setReviewIndex] = useState<number>(0);

  // AI Assistant Search Chat state
  const [chatMessage, setChatMessage] = useState<string>('');
  const [chatHistory, setChatHistory] = useState<{ sender: 'user' | 'ai'; text: string }[]>([]);
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);
  const [showChatPanel, setShowChatPanel] = useState<boolean>(false);

  // Error notifications
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Load ideas on mount or userId change
  useEffect(() => {
    async function fetchIdeas() {
      setLoading(true);
      try {
        const fetched = await getIdeas(userId);
        setIdeas(fetched);
      } catch (err) {
        console.error("Failed to load ideas:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchIdeas();
  }, [userId]);

  // Handle GPS location request
  const requestLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setGpsData({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            address: "Localisation GPS Automatique"
          });
        },
        (error) => {
          console.warn("Geolocation warning:", error);
          setGpsData({
            latitude: 48.8566,
            longitude: 2.3522,
            address: "Paris, France (Position par défaut)"
          });
        }
      );
    } else {
      setGpsData({
        latitude: 48.8566,
        longitude: 2.3522,
        address: "Géolocalisation non supportée"
      });
    }
  };

  // Recording & speech synthesis helpers
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'fr-FR';

      rec.onresult = (event: any) => {
        let interimTranscript = '';
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }
        if (finalTranscript) {
          setNewText(prev => prev + ' ' + finalTranscript);
        }
      };

      rec.onerror = (err: any) => {
        console.error("Speech Recognition error:", err);
      };

      recognitionRef.current = rec;
    }
  }, []);

  const startVoiceRecording = () => {
    setSelectedSource('voice');
    setIsRecording(true);
    setRecordingDuration(0);
    setNewText('');

    if (recognitionRef.current) {
      try {
        recognitionRef.current.start();
      } catch (e) {
        console.warn("SpeechRecognition already started:", e);
      }
    }

    recordingTimerRef.current = setInterval(() => {
      setRecordingDuration(prev => prev + 1);
    }, 1000);
  };

  const stopVoiceRecording = () => {
    setIsRecording(false);
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        console.error("Error stopping SpeechRecognition:", e);
      }
    }
    // Set a mock audio play URL for preview
    setAudioBlobUrl("https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3");
  };

  // Analyze a new idea via Gemini API
  const handleSaveAndAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;

    setIsAnalyzing(true);
    setErrorMessage('');

    // Generate UUID
    const id = 'idea_' + Math.random().toString(36).substring(2, 9);
    
    // Auto-capture metadata
    const userEmail = userId ? (auth.currentUser?.email || "Utilisateur") : "Guest";
    const ideaObj: BrainDumpIdea = {
      id,
      text: newText,
      source: selectedSource,
      createdAt: new Date().toISOString(),
      author: userEmail,
      status: 'unprocessed',
      gps: gpsData,
      imageUrl: selectedSource === 'image' || selectedSource === 'photo' ? (imageUrl || "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?q=80&w=600&auto=format&fit=crop") : undefined,
      docUrl: selectedSource === 'document' ? (docUrl || "Document_Idee_Capture.pdf") : undefined,
      url: selectedSource === 'url' ? linkUrl : undefined,
      audioUrl: selectedSource === 'voice' || selectedSource === 'audio' ? audioBlobUrl : undefined,
    };

    try {
      // 1. Call Gemini to analyze the idea text
      const analyzeResponse = await fetch("/api/analyze-idea", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: newText, source: selectedSource })
      });

      if (!analyzeResponse.ok) {
        throw new Error("Impossible de joindre le service d'analyse d'idées IA.");
      }

      const aiAnalysis = await analyzeResponse.json();
      ideaObj.aiAnalysis = aiAnalysis;

      // 2. Save the idea to persistence (Firestore or LocalStorage)
      await saveIdea(userId, ideaObj);

      // 3. Compare with existing ideas for suggestions
      const compareResponse = await fetch("/api/compare-ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newIdea: ideaObj, existingIdeas: ideas })
      });

      if (compareResponse.ok) {
        const compareResult = await compareResponse.json();
        if (compareResult.suggestions && compareResult.suggestions.length > 0) {
          setCurrentSuggestions(compareResult.suggestions);
          setShowProximityPanel(true);
        }
      }

      // Prepend to current list
      setIdeas(prev => [ideaObj, ...prev]);

      // Reset fields
      setNewText('');
      setImageUrl('');
      setDocUrl('');
      setLinkUrl('');
      setAudioBlobUrl('');
      setGpsData(undefined);
      setIsCreateModalOpen(false);

    } catch (err: any) {
      console.error("Failed to analyze idea:", err);
      // Fallback: Save it with basic local parsing if Gemini call fails
      ideaObj.aiAnalysis = {
        title: "Idée Capturée : " + newText.slice(0, 25) + "...",
        summary: newText,
        tags: ["boite-a-idees", selectedSource],
        category: "Général",
        importance: "medium",
        urgency: "medium",
        type: "Idée"
      };
      await saveIdea(userId, ideaObj);
      setIdeas(prev => [ideaObj, ...prev]);
      setErrorMessage("L'analyse IA a échoué mais votre idée a été enregistrée hors ligne avec succès !");
      setIsCreateModalOpen(false);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Delete an idea
  const handleDeleteIdea = async (ideaId: string) => {
    if (confirm("Êtes-vous sûr de vouloir supprimer définitivement cette idée ?")) {
      try {
        await deleteIdea(userId, ideaId);
        setIdeas(prev => prev.filter(i => i.id !== ideaId));
        if (expandedIdeaId === ideaId) {
          setExpandedIdeaId(null);
          setEditingIdea(null);
        }
      } catch (err) {
        console.error("Failed to delete idea:", err);
      }
    }
  };

  // Toggle state: unprocessed / archived
  const handleToggleArchiveIdea = async (idea: BrainDumpIdea) => {
    const nextStatus: IdeaStatus = idea.status === 'archived' ? 'unprocessed' : 'archived';
    const updated = { ...idea, status: nextStatus };
    try {
      await saveIdea(userId, updated);
      setIdeas(prev => prev.map(i => i.id === idea.id ? updated : i));
      if (editingIdea && editingIdea.id === idea.id) {
        setEditingIdea(updated);
      }
    } catch (err) {
      console.error("Failed to archive/unarchive idea:", err);
    }
  };

  // Transform idea into Project and redirect to Project view
  const handleTransformToProject = async (idea: BrainDumpIdea) => {
    if (!idea.aiAnalysis) return;

    const projectId = 'proj_' + Math.random().toString(36).substring(2, 9);
    const newProj: Project = {
      id: projectId,
      name: idea.aiAnalysis.title || "Projet issu de la boîte à idées",
      description: idea.aiAnalysis.summary || idea.text,
      category: idea.aiAnalysis.category || "Général",
      priority: idea.aiAnalysis.importance === 'high' ? 'high' : idea.aiAnalysis.importance === 'low' ? 'low' : 'medium',
      objective: "Objectif principal : " + (idea.aiAnalysis.type || "Idée de départ"),
      startDate: new Date().toISOString().split('T')[0],
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days from now
      maxHoursPerDay: 4,
      maxHoursPerWeek: 20,
      estimatedTotalTime: 10,
      status: 'in_progress',
      tags: idea.aiAnalysis.tags || [],
      color: '#4F46E5', // Indigo color
      comments: [],
      attachments: []
    };

    // Auto-generate 3 primary sub-tasks using the idea context
    const initialTasks: Task[] = [
      {
        id: 'task_' + Math.random().toString(36).substring(2, 9),
        projectId,
        projectName: newProj.name,
        projectColor: newProj.color,
        title: "Étape de lancement : " + (idea.aiAnalysis.title),
        description: "Lancer le projet et poser les bases de l'idée : " + (idea.aiAnalysis.summary),
        durationMinutes: 60,
        difficulty: 'easy',
        dependencies: [],
        deliverables: "Document de cadrage initial",
        status: 'pending',
        order: 1,
        isBlocked: false
      },
      {
        id: 'task_' + Math.random().toString(36).substring(2, 9),
        projectId,
        projectName: newProj.name,
        projectColor: newProj.color,
        title: "Recherche et approfondissement de l'idée",
        description: "Collecter des données et mener des analyses sémantiques.",
        durationMinutes: 120,
        difficulty: 'medium',
        dependencies: [],
        deliverables: "Rapport de recherche",
        status: 'pending',
        order: 2,
        isBlocked: false
      },
      {
        id: 'task_' + Math.random().toString(36).substring(2, 9),
        projectId,
        projectName: newProj.name,
        projectColor: newProj.color,
        title: "Évaluation de la faisabilité et premier prototype",
        description: "Créer un MVP d'idée.",
        durationMinutes: 180,
        difficulty: 'hard',
        dependencies: [],
        deliverables: "Prototype ou maquette",
        status: 'pending',
        order: 3,
        isBlocked: false
      }
    ];

    try {
      await onSaveProject(newProj, initialTasks);
      
      // Update idea status to transformed
      const updatedIdea: BrainDumpIdea = {
        ...idea,
        status: 'transformed',
        associatedProjectId: projectId
      };
      await saveIdea(userId, updatedIdea);
      setIdeas(prev => prev.map(i => i.id === idea.id ? updatedIdea : i));

      alert("🎉 Félicitations ! Votre idée a été transformée en projet. Vous allez être redirigé vers l'onglet des Projets.");
      onNavigateTo('projects');
    } catch (err) {
      console.error("Failed to save transformed project:", err);
      alert("Erreur lors de la transformation en projet.");
    }
  };

  // Save manual modifications to the idea
  const handleSaveChanges = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingIdea) return;

    try {
      await saveIdea(userId, editingIdea);
      setIdeas(prev => prev.map(i => i.id === editingIdea.id ? editingIdea : i));
      setEditingIdea(null);
    } catch (err) {
      console.error("Failed to save changes:", err);
    }
  };

  // Run AI Search Assistant Chat
  const handleSendChatMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim()) return;

    const userMsg = chatMessage;
    setChatHistory(prev => [...prev, { sender: 'user', text: userMsg }]);
    setChatMessage('');
    setIsChatLoading(true);

    try {
      const response = await fetch("/api/chat-ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMsg, ideas })
      });

      if (!response.ok) {
        throw new Error("Impossible de joindre le chat IA.");
      }

      const result = await response.json();
      setChatHistory(prev => [...prev, { sender: 'ai', text: result.messageText }]);

      if (result.matchingIdeaIds && Array.isArray(result.matchingIdeaIds)) {
        setAiMatchingIds(result.matchingIdeaIds);
      } else {
        setAiMatchingIds(null);
      }

    } catch (err) {
      console.error("Chat error:", err);
      setChatHistory(prev => [...prev, { sender: 'ai', text: "Oups ! Je n'ai pas pu analyser vos idées pour cette question. Pouvez-vous répéter ?" }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // Reset chat search filter
  const clearAiFilter = () => {
    setAiMatchingIds(null);
    setChatHistory([]);
  };

  // Merge selected idea with another similar idea
  const handleMergeIdeas = async (mainIdea: BrainDumpIdea, ideaToMerge: BrainDumpIdea) => {
    if (confirm(`Fusionner l'idée "${ideaToMerge.aiAnalysis?.title}" avec "${mainIdea.aiAnalysis?.title}" ?`)) {
      const mergedText = `${mainIdea.text}\n\n--- Idée fusionnée le ${new Date().toLocaleDateString()} ---\n${ideaToMerge.text}`;
      
      const updatedMain: BrainDumpIdea = {
        ...mainIdea,
        text: mergedText,
        aiAnalysis: {
          ...mainIdea.aiAnalysis!,
          title: `[Fusionné] ${mainIdea.aiAnalysis?.title}`,
          summary: `${mainIdea.aiAnalysis?.summary} (Comprend également l'idée fusionnée: "${ideaToMerge.aiAnalysis?.title}")`
        }
      };

      try {
        await saveIdea(userId, updatedMain);
        await deleteIdea(userId, ideaToMerge.id);

        setIdeas(prev => prev.map(i => i.id === mainIdea.id ? updatedMain : i).filter(i => i.id !== ideaToMerge.id));
        setShowProximityPanel(false);
        setCurrentSuggestions([]);
        alert("Fusion réussie avec succès !");
      } catch (err) {
        console.error("Merge failed:", err);
        alert("Une erreur est survenue lors de la fusion.");
      }
    }
  };

  // Weekly review queue filtering
  const unprocessedIdeas = ideas.filter(i => i.status === 'unprocessed');

  const startWeeklyReview = () => {
    if (unprocessedIdeas.length === 0) {
      alert("Aucune idée non traitée dans votre boîte ! Félicitations !");
      return;
    }
    setReviewIndex(0);
    setIsWeeklyReviewMode(true);
  };

  const handleReviewAction = async (action: 'archive' | 'transform' | 'postpone' | 'delete') => {
    const currentIdea = unprocessedIdeas[reviewIndex];
    if (!currentIdea) return;

    if (action === 'archive') {
      await handleToggleArchiveIdea(currentIdea);
    } else if (action === 'delete') {
      await handleDeleteIdea(currentIdea.id);
    } else if (action === 'transform') {
      await handleTransformToProject(currentIdea);
    } else if (action === 'postpone') {
      const updated = { ...currentIdea, status: 'postponed' as IdeaStatus };
      await saveIdea(userId, updated);
      setIdeas(prev => prev.map(i => i.id === currentIdea.id ? updated : i));
    }

    if (reviewIndex < unprocessedIdeas.length - 1) {
      setReviewIndex(prev => prev + 1);
    } else {
      setIsWeeklyReviewMode(false);
      alert("✨ Révision terminée ! Bon travail de tri de votre boîte de capture.");
    }
  };

  // Main list filters computed
  const filteredIdeas = ideas.filter(idea => {
    // Text matching search
    const matchesSearch = 
      searchTerm === '' ||
      idea.text.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (idea.aiAnalysis?.title || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (idea.aiAnalysis?.summary || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (idea.aiAnalysis?.tags || []).some(t => t.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (idea.aiAnalysis?.category || '').toLowerCase().includes(searchTerm.toLowerCase());

    // Status filter
    const matchesStatus = statusFilter === 'all' || idea.status === statusFilter;

    // Type filter
    const matchesType = typeFilter === 'all' || idea.aiAnalysis?.type === typeFilter;

    // Importance filter
    const matchesImportance = importanceFilter === 'all' || idea.aiAnalysis?.importance === importanceFilter;

    // Source filter
    const matchesSource = sourceFilter === 'all' || idea.source === sourceFilter;

    // Chat Filter (if matching IDs exist)
    const matchesAiFilter = aiMatchingIds === null || aiMatchingIds.includes(idea.id);

    return matchesSearch && matchesStatus && matchesType && matchesImportance && matchesSource && matchesAiFilter;
  });

  // Calculate statistics for the display cards
  const countUnprocessed = ideas.filter(i => i.status === 'unprocessed').length;
  const countArchived = ideas.filter(i => i.status === 'archived').length;
  const countTransformed = ideas.filter(i => i.status === 'transformed').length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
      
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-gray-100 pb-5">
        <div>
          <h1 className="text-3xl font-semibold text-gray-900 tracking-tight flex items-center gap-2">
            <Brain className="w-8 h-8 text-indigo-500" />
            Brain Dump <span className="text-sm font-normal text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full">Boîte de capture intelligente</span>
          </h1>
          <p className="text-gray-500 mt-1.5 text-sm">
            Capturez instantanément vos idées brutes sans classement. L'Intelligence Artificielle s'occupe de les trier, les analyser et les transformer en actions.
          </p>
        </div>
        
        {/* Actions header buttons */}
        <div className="mt-4 md:mt-0 flex flex-wrap gap-2.5">
          <button
            onClick={startWeeklyReview}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-indigo-600 bg-indigo-50 border border-indigo-100 rounded-lg hover:bg-indigo-100 transition-all duration-200"
          >
            <Clock className="w-4 h-4" />
            Révision Hebdomadaire ({countUnprocessed})
          </button>
          
          <button
            onClick={() => setShowChatPanel(!showChatPanel)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium border rounded-lg transition-all duration-200 ${
              showChatPanel 
                ? 'bg-indigo-600 text-white border-indigo-600' 
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            Assistant IA d'idées
          </button>

          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-gray-900 rounded-lg hover:bg-gray-800 transition-all duration-200 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Capturer une Idée
          </button>
        </div>
      </div>

      {/* ERROR NOTICE */}
      {errorMessage && (
        <div className="p-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl flex items-center gap-2.5 text-sm">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
          <p>{errorMessage}</p>
        </div>
      )}

      {/* STATS TILES */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        
        <div 
          onClick={() => setStatusFilter('unprocessed')}
          className={`p-5 rounded-2xl border transition-all duration-200 cursor-pointer ${
            statusFilter === 'unprocessed' 
              ? 'bg-white border-indigo-400 shadow-sm ring-1 ring-indigo-400' 
              : 'bg-white border-gray-100 hover:border-gray-200 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-500">Idées non traitées</span>
            <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
              <Inbox className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-semibold text-gray-900 mt-2">{countUnprocessed}</p>
          <p className="text-xs text-indigo-600 mt-1 flex items-center gap-1 font-medium">
            <Sparkles className="w-3.5 h-3.5" /> En attente de triage
          </p>
        </div>

        <div 
          onClick={() => setStatusFilter('archived')}
          className={`p-5 rounded-2xl border transition-all duration-200 cursor-pointer ${
            statusFilter === 'archived' 
              ? 'bg-white border-indigo-400 shadow-sm ring-1 ring-indigo-400' 
              : 'bg-white border-gray-100 hover:border-gray-200 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-500">Idées archivées</span>
            <div className="p-1.5 bg-gray-50 text-gray-600 rounded-lg">
              <Archive className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-semibold text-gray-900 mt-2">{countArchived}</p>
          <p className="text-xs text-gray-400 mt-1">Sûres & consultables</p>
        </div>

        <div 
          onClick={() => setStatusFilter('transformed')}
          className={`p-5 rounded-2xl border transition-all duration-200 cursor-pointer ${
            statusFilter === 'transformed' 
              ? 'bg-white border-indigo-400 shadow-sm ring-1 ring-indigo-400' 
              : 'bg-white border-gray-100 hover:border-gray-200 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-500">Idées concrétisées</span>
            <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
              <FolderKanban className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-semibold text-gray-900 mt-2">{countTransformed}</p>
          <p className="text-xs text-emerald-600 mt-1 flex items-center gap-1 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" /> Devenues de vrais projets
          </p>
        </div>

      </div>

      {/* SPLIT LAYOUT FOR CHAT PANEL */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* CHAT PANEL SIDEBAR */}
        {showChatPanel && (
          <div className="lg:col-span-4 bg-gray-50 border border-gray-200 rounded-2xl p-5 flex flex-col h-[520px]">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-500" />
                <h3 className="font-medium text-gray-900">Recherche IA conversationnelle</h3>
              </div>
              <button 
                onClick={clearAiFilter}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-md hover:bg-gray-100"
                title="Réinitialiser les filtres de recherche IA"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Chat message display area */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-sm custom-scrollbar">
              {chatHistory.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-4 text-gray-400">
                  <Brain className="w-10 h-10 text-gray-300 mb-2" />
                  <p className="text-xs">Posez une question sur vos idées.</p>
                  <p className="text-[10px] mt-1 bg-gray-200/50 text-gray-600 px-2 py-1 rounded-full">
                    Ex: "Montre mes idées de marketing"
                  </p>
                </div>
              ) : (
                chatHistory.map((item, index) => (
                  <div key={index} className={`p-3 rounded-xl max-w-[90%] ${
                    item.sender === 'user' 
                      ? 'ml-auto bg-gray-900 text-white rounded-tr-none' 
                      : 'mr-auto bg-white border border-gray-100 text-gray-800 rounded-tl-none'
                  }`}>
                    {item.text}
                  </div>
                ))
              )}
              {isChatLoading && (
                <div className="p-3 bg-white border border-gray-100 text-gray-500 rounded-xl mr-auto max-w-[90%] flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-indigo-500" />
                  <span className="text-xs">L'IA parcourt votre boîte à idées...</span>
                </div>
              )}
            </div>

            {/* AI matching indicator */}
            {aiMatchingIds && (
              <div className="mt-3 p-2 bg-indigo-50 text-indigo-700 rounded-lg text-xs flex items-center justify-between font-medium">
                <span>🎯 {aiMatchingIds.length} idées correspondantes trouvées</span>
                <button onClick={clearAiFilter} className="underline text-[10px] text-indigo-600 hover:text-indigo-800">
                  Effacer
                </button>
              </div>
            )}

            {/* Chat Input form */}
            <form onSubmit={handleSendChatMessage} className="mt-4 flex gap-2">
              <input
                type="text"
                placeholder="Discuter ou filtrer par IA..."
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 bg-white"
              />
              <button 
                type="submit"
                disabled={isChatLoading}
                className="p-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* FEED & SEARCH SECTION */}
        <div className={showChatPanel ? 'lg:col-span-8 space-y-4' : 'lg:col-span-12 space-y-4'}>
          
          {/* SEARCH & FILTERS HEADER */}
          <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
            
            {/* Search Input bar */}
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Rechercher par mot, tag, catégorie..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 text-sm border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 transition"
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs">
                  Vider
                </button>
              )}
            </div>

            {/* Filtering parameters dropdowns */}
            <div className="flex flex-wrap gap-2 items-center w-full md:w-auto justify-end">
              
              {/* Type Filter */}
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as IdeaType | 'all')}
                className="text-xs border border-gray-200 rounded-lg bg-white px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-400"
              >
                <option value="all">Tous les types</option>
                <option value="Projet">Projet</option>
                <option value="Idée">Idée</option>
                <option value="Objectif">Objectif</option>
                <option value="Note">Note</option>
                <option value="Réflexion">Réflexion</option>
                <option value="Business">Business</option>
                <option value="Formation">Formation</option>
                <option value="Lecture">Lecture</option>
                <option value="Spiritualité">Spiritualité</option>
                <option value="Personnel">Personnel</option>
                <option value="Travail">Travail</option>
                <option value="Marketing">Marketing</option>
                <option value="Développement">Développement</option>
                <option value="Autre">Autre</option>
              </select>

              {/* Importance Filter */}
              <select
                value={importanceFilter}
                onChange={(e) => setImportanceFilter(e.target.value as any)}
                className="text-xs border border-gray-200 rounded-lg bg-white px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-400"
              >
                <option value="all">Toutes importances</option>
                <option value="high">Haute</option>
                <option value="medium">Moyenne</option>
                <option value="low">Basse</option>
              </select>

              {/* Source Filter */}
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as any)}
                className="text-xs border border-gray-200 rounded-lg bg-white px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-400"
              >
                <option value="all">Toutes sources</option>
                <option value="text">Texte</option>
                <option value="voice">Vocal/Audio</option>
                <option value="image">Image/Photo</option>
                <option value="document">Document</option>
                <option value="url">Lien URL</option>
              </select>

              {/* Clear filters button if active */}
              {(statusFilter !== 'all' || typeFilter !== 'all' || importanceFilter !== 'all' || sourceFilter !== 'all' || searchTerm !== '' || aiMatchingIds) && (
                <button 
                  onClick={() => {
                    setStatusFilter('unprocessed');
                    setTypeFilter('all');
                    setImportanceFilter('all');
                    setSourceFilter('all');
                    setSearchTerm('');
                    setAiMatchingIds(null);
                  }}
                  className="text-xs text-indigo-600 hover:text-indigo-800 font-medium px-2 py-1 hover:bg-indigo-50 rounded-md transition"
                >
                  Réinitialiser
                </button>
              )}

            </div>
          </div>

          {/* MAIN IDEAS FEED */}
          {loading ? (
            <div className="bg-white p-12 text-center rounded-2xl border border-gray-100 flex flex-col items-center justify-center space-y-3">
              <RefreshCw className="w-8 h-8 text-indigo-500 animate-spin" />
              <p className="text-gray-500 text-sm">Chargement de votre boîte à idées...</p>
            </div>
          ) : filteredIdeas.length === 0 ? (
            <div className="bg-white p-16 text-center rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center justify-center max-w-lg mx-auto">
              <div className="p-3 bg-gray-50 rounded-2xl text-gray-400 mb-4">
                <Brain className="w-8 h-8" />
              </div>
              <h3 className="font-medium text-gray-900 text-base">Aucune idée correspondante</h3>
              <p className="text-gray-400 text-xs mt-1 px-4">
                {searchTerm || aiMatchingIds
                  ? "Modifiez vos filtres de recherche ou réinitialisez l'Assistant conversationnel IA pour afficher vos idées."
                  : "Votre boîte à idées est vide ! Utilisez le bouton en haut à droite pour capturer instantanément vos pensées."}
              </p>
              {!searchTerm && !aiMatchingIds && (
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-white bg-gray-900 px-3 py-1.5 rounded-lg hover:bg-gray-800 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Commencer à capturer
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredIdeas.map((idea) => {
                const isExpanded = expandedIdeaId === idea.id;
                const analysis = idea.aiAnalysis;

                return (
                  <div
                    key={idea.id}
                    id={`idea-card-${idea.id}`}
                    className={`bg-white border border-gray-100 rounded-2xl p-4.5 shadow-sm transition-all duration-300 ${
                      isExpanded ? 'ring-1 ring-indigo-100 border-indigo-200' : 'hover:border-gray-200'
                    }`}
                  >
                    {/* Collapsed top row summary */}
                    <div className="flex items-start justify-between gap-3">
                      
                      <div className="space-y-1 min-w-0 flex-1">
                        
                        {/* Tags and badges */}
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-medium text-gray-400">
                          
                          {/* Source Icon Badge */}
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-gray-50 text-gray-600 rounded">
                            {idea.source === 'text' && <FileText className="w-3 h-3" />}
                            {idea.source === 'voice' && <Mic className="w-3 h-3 text-emerald-500" />}
                            {idea.source === 'image' && <ImageIcon className="w-3 h-3 text-blue-500" />}
                            {idea.source === 'url' && <LinkIcon className="w-3 h-3 text-indigo-500" />}
                            {idea.source === 'document' && <FileText className="w-3 h-3 text-amber-500" />}
                            {idea.source === 'photo' && <ImageIcon className="w-3 h-3 text-red-500" />}
                            <span className="capitalize">{idea.source}</span>
                          </span>

                          {/* Created date */}
                          <span>•</span>
                          <span>{new Date(idea.createdAt).toLocaleDateString()}</span>
                          
                          {/* Category Badge */}
                          {analysis?.category && (
                            <>
                              <span>•</span>
                              <span className="text-indigo-600 font-semibold bg-indigo-50/50 px-1.5 py-0.5 rounded">
                                {analysis.category}
                              </span>
                            </>
                          )}

                          {/* Importance Color coding */}
                          {analysis?.importance && (
                            <>
                              <span>•</span>
                              <span className={`px-1.5 py-0.5 rounded-md ${
                                analysis.importance === 'high' 
                                  ? 'bg-rose-50 text-rose-600' 
                                  : analysis.importance === 'medium' 
                                    ? 'bg-amber-50 text-amber-600' 
                                    : 'bg-gray-50 text-gray-600'
                              }`}>
                                {analysis.importance === 'high' ? 'Important' : analysis.importance === 'medium' ? 'Modéré' : 'Bas'}
                              </span>
                            </>
                          )}

                          {/* Type indicator */}
                          {analysis?.type && (
                            <>
                              <span>•</span>
                              <span className="bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded font-medium">
                                {analysis.type}
                              </span>
                            </>
                          )}
                        </div>

                        {/* Title of the idea */}
                        <h4 className="font-semibold text-gray-900 text-sm mt-1 sm:text-base leading-snug">
                          {analysis?.title || idea.text.slice(0, 50) + "..."}
                        </h4>
                        
                        {/* Brief summary preview */}
                        <p className="text-gray-500 text-xs sm:text-sm leading-relaxed mt-1 line-clamp-2">
                          {idea.text}
                        </p>

                        {/* Attached Image Thumbnail inside folded card */}
                        {idea.imageUrl && !isExpanded && (
                          <div className="mt-2.5">
                            <img 
                              src={idea.imageUrl} 
                              alt="Idea Preview" 
                              referrerPolicy="no-referrer"
                              className="w-24 h-16 object-cover rounded-lg border border-gray-100 shadow-sm"
                            />
                          </div>
                        )}

                        {/* Attached Audio Player Preview */}
                        {idea.audioUrl && !isExpanded && (
                          <div className="mt-2 flex items-center gap-1 text-[11px] text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md max-w-max">
                            <Play className="w-3 h-3 fill-emerald-600" />
                            <span>Note vocale enregistrée</span>
                          </div>
                        )}
                      </div>

                      {/* Expand / Collapse trigger */}
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => setExpandedIdeaId(isExpanded ? null : idea.id)}
                          className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-50 transition"
                          title={isExpanded ? "Replier" : "Développer l'analyse"}
                        >
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </div>

                    </div>

                    {/* EXPANDED INTERACTIVE WORKSPACE */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="mt-4 pt-4 border-t border-gray-100 space-y-4 text-sm"
                        >
                          {/* INLINE EDIT MODE OR ANALYSIS RESULTS */}
                          {editingIdea && editingIdea.id === idea.id ? (
                            <form onSubmit={handleSaveChanges} className="space-y-3 bg-gray-50/50 p-3.5 rounded-xl border border-gray-150">
                              <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1">Titre de l'idée (IA)</label>
                                <input
                                  type="text"
                                  value={editingIdea.aiAnalysis?.title || ''}
                                  onChange={(e) => setEditingIdea({
                                    ...editingIdea,
                                    aiAnalysis: { ...editingIdea.aiAnalysis!, title: e.target.value }
                                  })}
                                  className="w-full px-3 py-1.5 text-xs border border-gray-200 rounded-lg bg-white"
                                />
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Catégorie</label>
                                  <input
                                    type="text"
                                    value={editingIdea.aiAnalysis?.category || ''}
                                    onChange={(e) => setEditingIdea({
                                      ...editingIdea,
                                      aiAnalysis: { ...editingIdea.aiAnalysis!, category: e.target.value }
                                    })}
                                    className="w-full px-3 py-1.5 text-xs border border-gray-200 rounded-lg bg-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Type d'idée</label>
                                  <select
                                    value={editingIdea.aiAnalysis?.type || 'Idée'}
                                    onChange={(e) => setEditingIdea({
                                      ...editingIdea,
                                      aiAnalysis: { ...editingIdea.aiAnalysis!, type: e.target.value as IdeaType }
                                    })}
                                    className="w-full px-3 py-1.5 text-xs border border-gray-200 rounded-lg bg-white"
                                  >
                                    <option value="Projet">Projet</option>
                                    <option value="Idée">Idée</option>
                                    <option value="Objectif">Objectif</option>
                                    <option value="Note">Note</option>
                                    <option value="Réflexion">Réflexion</option>
                                    <option value="Business">Business</option>
                                    <option value="Formation">Formation</option>
                                    <option value="Lecture">Lecture</option>
                                    <option value="Spiritualité">Spiritualité</option>
                                    <option value="Personnel">Personnel</option>
                                    <option value="Travail">Travail</option>
                                    <option value="Marketing">Marketing</option>
                                    <option value="Développement">Développement</option>
                                    <option value="Autre">Autre</option>
                                  </select>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Importance</label>
                                  <select
                                    value={editingIdea.aiAnalysis?.importance || 'medium'}
                                    onChange={(e) => setEditingIdea({
                                      ...editingIdea,
                                      aiAnalysis: { ...editingIdea.aiAnalysis!, importance: e.target.value as any }
                                    })}
                                    className="w-full px-3 py-1.5 text-xs border border-gray-200 rounded-lg bg-white"
                                  >
                                    <option value="high">Haute</option>
                                    <option value="medium">Moyenne</option>
                                    <option value="low">Basse</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Urgence</label>
                                  <select
                                    value={editingIdea.aiAnalysis?.urgency || 'medium'}
                                    onChange={(e) => setEditingIdea({
                                      ...editingIdea,
                                      aiAnalysis: { ...editingIdea.aiAnalysis!, urgency: e.target.value as any }
                                    })}
                                    className="w-full px-3 py-1.5 text-xs border border-gray-200 rounded-lg bg-white"
                                  >
                                    <option value="high">Haute</option>
                                    <option value="medium">Moyenne</option>
                                    <option value="low">Basse</option>
                                  </select>
                                </div>
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1">Résumé / Synthèse IA</label>
                                <textarea
                                  value={editingIdea.aiAnalysis?.summary || ''}
                                  onChange={(e) => setEditingIdea({
                                    ...editingIdea,
                                    aiAnalysis: { ...editingIdea.aiAnalysis!, summary: e.target.value }
                                  })}
                                  rows={3}
                                  className="w-full px-3 py-1.5 text-xs border border-gray-200 rounded-lg bg-white resize-none focus:ring-1 focus:ring-indigo-400 focus:outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1">Description brute</label>
                                <textarea
                                  value={editingIdea.text}
                                  onChange={(e) => setEditingIdea({
                                    ...editingIdea,
                                    text: e.target.value
                                  })}
                                  rows={4}
                                  className="w-full px-3 py-1.5 text-xs border border-gray-200 rounded-lg bg-white resize-none focus:ring-1 focus:ring-indigo-400 focus:outline-none"
                                />
                              </div>

                              <div className="flex justify-end gap-1.5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingIdea(null)}
                                  className="px-3 py-1.5 text-xs text-gray-500 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                                >
                                  Annuler
                                </button>
                                <button
                                  type="submit"
                                  className="px-3 py-1.5 text-xs text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition font-medium"
                                >
                                  Enregistrer
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="space-y-3.5">
                              
                              {/* Display summary */}
                              <div className="p-3 bg-indigo-50/30 rounded-xl border border-indigo-100">
                                <div className="flex items-center gap-1.5 text-xs text-indigo-700 font-semibold mb-1">
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Synthèse Structurée de l'IA</span>
                                </div>
                                <p className="text-gray-700 text-xs sm:text-sm leading-relaxed">
                                  {analysis?.summary || "Aucune analyse disponible pour le moment."}
                                </p>
                              </div>

                              {/* Tags display list */}
                              {analysis?.tags && analysis.tags.length > 0 && (
                                <div>
                                  <span className="text-xs font-semibold text-gray-500">Mots-clés :</span>
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {analysis.tags.map((tag, idx) => (
                                      <span key={idx} className="bg-gray-100 text-gray-600 text-[10px] px-2 py-0.5 rounded-full font-medium">
                                        #{tag}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Location details */}
                              {idea.gps && (
                                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                                  <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
                                  <span>Coordonnées : {idea.gps.latitude.toFixed(4)}, {idea.gps.longitude.toFixed(4)} - {idea.gps.address}</span>
                                </div>
                              )}

                              {/* Media previews */}
                              {idea.imageUrl && (
                                <div className="border border-gray-100 rounded-xl p-2 bg-gray-50/50 max-w-sm">
                                  <img 
                                    src={idea.imageUrl} 
                                    alt="Uploaded Source" 
                                    referrerPolicy="no-referrer"
                                    className="w-full max-h-56 object-cover rounded-lg"
                                  />
                                </div>
                              )}

                              {idea.docUrl && (
                                <div className="flex items-center gap-2 p-2.5 bg-gray-50 rounded-xl border border-gray-150 max-w-sm">
                                  <FileText className="w-5 h-5 text-indigo-500 shrink-0" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-semibold text-gray-800 truncate">{idea.docUrl}</p>
                                    <p className="text-[10px] text-gray-400">Fichier PDF rattaché</p>
                                  </div>
                                </div>
                              )}

                              {idea.url && (
                                <div className="flex items-center gap-2 p-2.5 bg-gray-50 rounded-xl border border-gray-150 max-w-sm">
                                  <LinkIcon className="w-5 h-5 text-indigo-500 shrink-0" />
                                  <div className="min-w-0 flex-1">
                                    <a href={idea.url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-indigo-600 truncate block hover:underline">
                                      {idea.url}
                                    </a>
                                    <p className="text-[10px] text-gray-400">Lien web capturé</p>
                                  </div>
                                </div>
                              )}

                              {idea.audioUrl && (
                                <div className="flex items-center gap-2 p-2 bg-emerald-50 rounded-xl border border-emerald-150 max-w-sm">
                                  <Play className="w-5 h-5 text-emerald-600 shrink-0 fill-emerald-600 cursor-pointer" />
                                  <div className="flex-1">
                                    <div className="h-1.5 bg-emerald-200/50 rounded-full w-full overflow-hidden">
                                      <div className="h-full bg-emerald-500 w-1/3"></div>
                                    </div>
                                    <p className="text-[9px] text-emerald-600/80 mt-1 font-semibold">Note Vocale / Transcript audio disponible</p>
                                  </div>
                                </div>
                              )}

                              {/* PROXIMITY SIMILARITY PANEL IF RELEVANT */}
                              {showProximityPanel && currentSuggestions.some(s => s.relatedIdeaIds.includes(idea.id)) && (
                                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2 text-xs">
                                  <div className="flex items-center gap-1 text-amber-800 font-semibold">
                                    <Merge className="w-3.5 h-3.5 text-amber-600" />
                                    <span>Proximité IA détectée !</span>
                                  </div>
                                  {currentSuggestions
                                    .filter(s => s.relatedIdeaIds.includes(idea.id))
                                    .map((s, idx) => {
                                      const other = ideas.find(i => i.id !== idea.id && s.relatedIdeaIds.includes(i.id));
                                      return (
                                        <div key={idx} className="space-y-1.5 text-amber-700">
                                          <p>{s.explanation}</p>
                                          {other && (
                                            <button
                                              onClick={() => handleMergeIdeas(idea, other)}
                                              className="inline-flex items-center gap-1 bg-amber-600 text-white px-2.5 py-1 rounded hover:bg-amber-700 transition"
                                            >
                                              <Merge className="w-3 h-3" />
                                              Fusionner avec "{other.aiAnalysis?.title}"
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })}
                                </div>
                              )}

                              {/* ACTIONS GRID BUTTONS */}
                              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-gray-100">
                                <div className="flex flex-wrap gap-1.5">
                                  
                                  {/* Archive Toggle button */}
                                  <button
                                    onClick={() => handleToggleArchiveIdea(idea)}
                                    className="inline-flex items-center gap-1 text-xs text-gray-600 bg-gray-50 hover:bg-gray-100 border border-gray-200 px-2.5 py-1.5 rounded-lg transition"
                                  >
                                    <Archive className="w-3.5 h-3.5 text-gray-400" />
                                    {idea.status === 'archived' ? 'Sortir de l\'archive' : 'Archiver'}
                                  </button>

                                  {/* Edit toggle */}
                                  <button
                                    onClick={() => {
                                      setEditingIdea(idea);
                                    }}
                                    className="inline-flex items-center gap-1 text-xs text-gray-600 bg-gray-50 hover:bg-gray-100 border border-gray-200 px-2.5 py-1.5 rounded-lg transition"
                                  >
                                    <Edit3 className="w-3.5 h-3.5 text-gray-400" />
                                    Modifier l'idée
                                  </button>

                                  {/* Delete Idea */}
                                  <button
                                    onClick={() => handleDeleteIdea(idea.id)}
                                    className="inline-flex items-center gap-1 text-xs text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-100 px-2.5 py-1.5 rounded-lg transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Supprimer
                                  </button>
                                </div>

                                {/* Main Project transformation */}
                                {idea.status !== 'transformed' && (
                                  <button
                                    onClick={() => handleTransformToProject(idea)}
                                    className="inline-flex items-center gap-1.5 text-xs text-white bg-indigo-600 hover:bg-indigo-700 font-semibold px-3 py-1.5 rounded-lg transition shadow-sm"
                                  >
                                    <FolderKanban className="w-3.5 h-3.5" />
                                    Transformer en Projet
                                  </button>
                                )}
                              </div>

                            </div>
                          )}

                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          )}

        </div>

      </div>

      {/* DETAILED TRIAGE WEEKLY REVIEW SLIDING OVERLAY */}
      {isWeeklyReviewMode && unprocessedIdeas.length > 0 && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-150 max-w-lg w-full shadow-2xl p-5 space-y-4">
            
            <div className="flex items-center justify-between border-b border-gray-150 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-indigo-500" />
                <h3 className="font-semibold text-gray-900 text-sm sm:text-base">
                  Révision Hebdomadaire d'idées ({reviewIndex + 1} / {unprocessedIdeas.length})
                </h3>
              </div>
              <button 
                onClick={() => setIsWeeklyReviewMode(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-md hover:bg-gray-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Current idea in triage */}
            {unprocessedIdeas[reviewIndex] && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-indigo-600 bg-indigo-50/50 px-2 py-1 rounded-full max-w-max">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{unprocessedIdeas[reviewIndex].aiAnalysis?.type || 'Idée'} • {unprocessedIdeas[reviewIndex].aiAnalysis?.category || 'Général'}</span>
                </div>

                <h4 className="font-bold text-gray-900 text-base">
                  {unprocessedIdeas[reviewIndex].aiAnalysis?.title || "Idée sans titre"}
                </h4>

                <p className="text-gray-500 text-xs sm:text-sm bg-gray-50 p-3.5 rounded-xl border border-gray-150 max-h-48 overflow-y-auto leading-relaxed">
                  {unprocessedIdeas[reviewIndex].text}
                </p>

                {unprocessedIdeas[reviewIndex].aiAnalysis?.summary && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold text-gray-400 block">Résumé IA :</span>
                    <p className="text-xs text-gray-700 italic">
                      {unprocessedIdeas[reviewIndex].aiAnalysis?.summary}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Triage buttons action panel */}
            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-gray-150">
              <button
                onClick={() => handleReviewAction('archive')}
                className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-gray-700 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-xl transition"
              >
                <Archive className="w-4 h-4 text-gray-400" />
                Archiver
              </button>
              <button
                onClick={() => handleReviewAction('postpone')}
                className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-gray-700 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-xl transition"
              >
                <Clock className="w-4 h-4 text-gray-400" />
                Reporter à plus tard
              </button>
              <button
                onClick={() => handleReviewAction('delete')}
                className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-100 rounded-xl transition"
              >
                <Trash2 className="w-4 h-4" />
                Supprimer
              </button>
              <button
                onClick={() => handleReviewAction('transform')}
                className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition shadow-sm"
              >
                <FolderKanban className="w-4 h-4" />
                Transformer en Projet
              </button>
            </div>

          </div>
        </div>
      )}

      {/* CAPTURE MODAL DIALOG */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-150 max-w-lg w-full shadow-2xl p-5 space-y-4">
            
            <div className="flex items-center justify-between border-b border-gray-150 pb-3">
              <h3 className="font-semibold text-gray-900 text-sm sm:text-base flex items-center gap-1.5">
                <Brain className="w-5 h-5 text-indigo-500" />
                Capturer une idée instantanément
              </h3>
              <button 
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-md hover:bg-gray-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Source select buttons row */}
            <div className="flex flex-wrap gap-2 justify-center border-b border-gray-100 pb-3">
              <button
                onClick={() => { setSelectedSource('text'); stopVoiceRecording(); }}
                className={`flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg transition ${
                  selectedSource === 'text' ? 'bg-indigo-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Écrit
              </button>

              <button
                onClick={() => {
                  if (isRecording) {
                    stopVoiceRecording();
                  } else {
                    startVoiceRecording();
                  }
                }}
                className={`flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg transition ${
                  isRecording 
                    ? 'bg-rose-500 text-white animate-pulse' 
                    : selectedSource === 'voice' 
                      ? 'bg-indigo-600 text-white' 
                      : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                }`}
              >
                <Mic className="w-3.5 h-3.5" /> 
                {isRecording ? `Enregistrement... (${recordingDuration}s)` : 'Dicter'}
              </button>

              <button
                onClick={() => { setSelectedSource('image'); stopVoiceRecording(); }}
                className={`flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg transition ${
                  selectedSource === 'image' ? 'bg-indigo-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" /> Image
              </button>

              <button
                onClick={() => { setSelectedSource('document'); stopVoiceRecording(); }}
                className={`flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg transition ${
                  selectedSource === 'document' ? 'bg-indigo-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-amber-500" /> Fichier Doc
              </button>

              <button
                onClick={() => { setSelectedSource('url'); stopVoiceRecording(); }}
                className={`flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg transition ${
                  selectedSource === 'url' ? 'bg-indigo-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                }`}
              >
                <LinkIcon className="w-3.5 h-3.5" /> Lien URL
              </button>
            </div>

            {/* Conditionally rendered upload/input inputs */}
            {selectedSource === 'image' && (
              <div className="space-y-2 p-3 bg-gray-50 rounded-xl border border-dashed border-gray-300">
                <label className="block text-xs font-semibold text-gray-600">Simuler l'envoi d'une photo / image</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Coller l'adresse URL de l'image ou base64..."
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white focus:outline-none"
                  />
                  <button 
                    type="button"
                    onClick={() => setImageUrl("https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=600")}
                    className="text-[10px] bg-gray-200 text-gray-700 px-2.5 rounded hover:bg-gray-300 font-semibold"
                  >
                    Image Exemple
                  </button>
                </div>
                {imageUrl && (
                  <img src={imageUrl} alt="Preview" referrerPolicy="no-referrer" className="w-24 h-16 object-cover rounded-md border" />
                )}
              </div>
            )}

            {selectedSource === 'document' && (
              <div className="space-y-2 p-3 bg-gray-50 rounded-xl border border-dashed border-gray-300">
                <label className="block text-xs font-semibold text-gray-600">Simuler le dépôt d'un document (PDF, Docx...)</label>
                <input
                  type="text"
                  placeholder="Nom du fichier (ex: projet_finances.pdf)..."
                  value={docUrl}
                  onChange={(e) => setDocUrl(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white focus:outline-none"
                />
              </div>
            )}

            {selectedSource === 'url' && (
              <div className="space-y-2 p-3 bg-gray-50 rounded-xl border border-dashed border-gray-300">
                <label className="block text-xs font-semibold text-gray-600">Lien URL externe à capturer</label>
                <input
                  type="text"
                  placeholder="https://exemple.com/article-interessant..."
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white focus:outline-none"
                />
              </div>
            )}

            {/* TEXTAREA FOR BRAIN DUMP DESCRIPTION */}
            <form onSubmit={handleSaveAndAnalyze} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  {selectedSource === 'voice' ? 'Transcription vocale (en temps réel)' : 'Exprimez votre idée sans filtre'}
                </label>
                <textarea
                  required
                  placeholder={selectedSource === 'voice' ? "Parlez maintenant... le microphone transcrira ce que vous dites en temps réel." : "Écrivez tout ce qui vous passe par la tête, sans ordonner ni structurer. L'IA s'occupe de faire le tri..."}
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  rows={5}
                  className="w-full p-3.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 bg-gray-50 focus:bg-white resize-none"
                />
              </div>

              {/* GPS coordinates & action link */}
              <div className="flex items-center justify-between border-t border-b border-gray-100 py-3 text-xs text-gray-500">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-rose-500" />
                  <span>
                    {gpsData ? `GPS : ${gpsData.latitude.toFixed(3)}, ${gpsData.longitude.toFixed(3)}` : "Localisation non rattachée"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={requestLocation}
                  className="text-indigo-600 hover:text-indigo-800 font-semibold"
                >
                  {gpsData ? "Actualiser la position" : "Attacher ma position GPS"}
                </button>
              </div>

              {/* Dialog bottom controls */}
              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    stopVoiceRecording();
                    setIsCreateModalOpen(false);
                  }}
                  className="px-4 py-2 text-sm text-gray-500 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                >
                  Fermer
                </button>
                <button
                  type="submit"
                  disabled={isAnalyzing || !newText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition disabled:opacity-50 shadow-sm"
                >
                  {isAnalyzing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Analyse IA en cours...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Enregistrer & Analyser par l'IA
                    </>
                  )}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
}
