/**
 * Types globaux pour l'application de Planification de Projets IA
 */

export type Priority = 'high' | 'medium' | 'low';
export type ProjectStatus = 'draft' | 'in_progress' | 'completed';
export type TaskStatus = 'pending' | 'completed' | 'overdue';

export interface FixedHours {
  wakeTime: string; // HH:MM
  sleepTime: string; // HH:MM
  lunchTime: string; // HH:MM
  dinnerTime: string; // HH:MM
  commuteTime: string; // HH:MM (e.g. "01:00")
  sportsTime: string; // HH:MM (e.g. "01:00")
  prayerTime: string; // HH:MM
  otherBlockages: BlockedPeriod[];
}

export interface BlockedPeriod {
  id: string;
  name: string;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  days: number[]; // 0 for Sunday, 1 for Monday, etc.
}

export interface DayAvailability {
  available: boolean;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
}

export interface WeeklyAvailability {
  [dayIndex: number]: DayAvailability; // 0 = Sunday, 1 = Monday, etc.
}

export interface UserSettings {
  name: string;
  fixedHours: FixedHours;
  weeklyAvailability: WeeklyAvailability;
  accentColor: string; // Hex color or Tailwind class
  theme: 'light' | 'dark';
  setupCompleted: boolean;
}

export interface ProjectComment {
  id: string;
  authorName: string;
  text: string;
  timestamp: string; // ISO string
}

export interface ProjectAttachment {
  id: string;
  name: string;
  type: string;
  url: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  category: string;
  priority: Priority;
  objective: string;
  startDate: string; // YYYY-MM-DD
  deadline: string; // YYYY-MM-DD
  maxHoursPerDay: number;
  maxHoursPerWeek: number;
  estimatedTotalTime: number; // in hours
  status: ProjectStatus;
  tags: string[];
  color: string; // Hex or color name
  comments: ProjectComment[];
  attachments: ProjectAttachment[];
}

export interface Task {
  id: string;
  projectId: string;
  projectName: string;
  projectColor: string;
  title: string;
  description: string;
  durationMinutes: number;
  difficulty: 'easy' | 'medium' | 'hard';
  dependencies: string[]; // task IDs
  deliverables: string;
  status: TaskStatus;
  scheduledDate?: string; // YYYY-MM-DD
  scheduledStartTime?: string; // HH:MM
  scheduledEndTime?: string; // HH:MM
  order: number;
  isBlocked: boolean;
  blockedReason?: string;
}

export interface WorkSession {
  id: string;
  taskId: string;
  projectId: string;
  startTime: string; // ISO string
  durationMinutes: number;
  status: 'completed' | 'interrupted' | 'postponed' | 'blocked';
  blockedReason?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'alert';
  timestamp: string; // ISO string
  read: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string; // ISO string
  suggestedActions?: {
    type: 'apply_plan' | 'reduce_load' | 'reschedule' | 'speed_up' | 'add_task';
    label: string;
    payload: any;
  }[];
}

export type IdeaStatus = 'unprocessed' | 'archived' | 'transformed' | 'postponed';

export type IdeaType = 
  | 'Projet' | 'Idée' | 'Objectif' | 'Note' | 'Réflexion' | 'Business' 
  | 'Formation' | 'Lecture' | 'Spiritualité' | 'Personnel' | 'Travail' 
  | 'Marketing' | 'Développement' | 'Autre';

export interface BrainDumpIdea {
  id: string;
  text: string;
  audioUrl?: string;
  imageUrl?: string;
  docUrl?: string;
  url?: string;
  createdAt: string; // ISO string
  author: string;
  gps?: {
    latitude: number;
    longitude: number;
    address?: string;
  };
  source: 'text' | 'voice' | 'image' | 'document' | 'url' | 'photo' | 'audio';
  status: IdeaStatus;
  aiAnalysis?: {
    title: string;
    summary: string;
    tags: string[];
    category: string;
    importance: 'high' | 'medium' | 'low';
    urgency: 'high' | 'medium' | 'low';
    type: IdeaType;
  };
  associatedProjectId?: string;
}

