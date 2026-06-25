import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut, 
  onAuthStateChanged, 
  User,
  signInAnonymously
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  getDoc, 
  setDoc, 
  collection, 
  getDocs, 
  query, 
  where, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  writeBatch
} from 'firebase/firestore';
import { UserSettings, Project, Task, WorkSession, AppNotification, BrainDumpIdea } from '../types';

// Load configurations from firebase-applet-config.json
const firebaseConfig = {
  projectId: "gen-lang-client-0936329776",
  appId: "1:328590170993:web:7510ac9584f28a8928f4d0",
  apiKey: "AIzaSyBtHlSBupNhAeDv7xmD_yLCCdFVN94u93Q",
  authDomain: "gen-lang-client-0936329776.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-b05b68c2-7df9-4ad3-9c3b-ca9ff9c096c6",
  storageBucket: "gen-lang-client-0936329776.firebasestorage.app",
  messagingSenderId: "328590170993",
};

// Initialize Firebase App
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);
export const db = getFirestore(app);

// Provider for Google Auth
export const googleProvider = new GoogleAuthProvider();

// Local Storage keys for guest fallback
const STORAGE_KEYS = {
  SETTINGS: 'planner_settings',
  PROJECTS: 'planner_projects',
  TASKS: 'planner_tasks',
  SESSIONS: 'planner_sessions',
  NOTIFICATIONS: 'planner_notifications',
  IDEAS: 'planner_ideas',
};

// Default initial settings for configuration
export const DEFAULT_SETTINGS: UserSettings = {
  name: '',
  fixedHours: {
    wakeTime: '07:00',
    sleepTime: '23:00',
    lunchTime: '12:30',
    dinnerTime: '19:30',
    commuteTime: '01:00',
    sportsTime: '01:00',
    prayerTime: '00:30',
    otherBlockages: []
  },
  weeklyAvailability: {
    0: { available: false, startTime: '09:00', endTime: '18:00' }, // Sun
    1: { available: true, startTime: '09:00', endTime: '18:00' },  // Mon
    2: { available: true, startTime: '09:00', endTime: '18:00' },  // Tue
    3: { available: true, startTime: '09:00', endTime: '18:00' },  // Wed
    4: { available: true, startTime: '09:00', endTime: '18:00' },  // Thu
    5: { available: true, startTime: '09:00', endTime: '18:00' },  // Fri
    6: { available: false, startTime: '09:00', endTime: '18:00' }, // Sat
  },
  accentColor: '#3b82f6', // Tailwind blue
  theme: 'dark',
  setupCompleted: false,
};

/**
 * Authentication Helper Functions
 */
export async function loginWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Error signing in with Google: ", error);
    return null;
  }
}

export async function loginAnonymously(): Promise<User | null> {
  try {
    const result = await signInAnonymously(auth);
    return result.user;
  } catch (error) {
    console.error("Error signing in anonymously: ", error);
    return null;
  }
}

export async function logoutUser(): Promise<void> {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Error signing out: ", error);
  }
}

/**
 * Data Access Helpers (Supporting both Guest & Authenticated modes)
 */

// User Settings
export async function saveUserSettings(userId: string | null, settings: UserSettings): Promise<void> {
  if (userId) {
    try {
      await setDoc(doc(db, 'users', userId), settings, { merge: true });
    } catch (e) {
      console.error("Firebase error saving settings, writing locally:", e);
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    }
  } else {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }
}

export async function getUserSettings(userId: string | null): Promise<UserSettings> {
  if (userId) {
    try {
      const docRef = doc(db, 'users', userId);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return docSnap.data() as UserSettings;
      }
    } catch (e) {
      console.error("Firebase error reading settings, reading locally:", e);
    }
  }
  
  const local = localStorage.getItem(STORAGE_KEYS.SETTINGS);
  if (local) {
    try {
      return JSON.parse(local) as UserSettings;
    } catch {
      return DEFAULT_SETTINGS;
    }
  }
  return DEFAULT_SETTINGS;
}

// Projects
export async function saveProject(userId: string | null, project: Project): Promise<void> {
  if (userId) {
    try {
      await setDoc(doc(db, 'users', userId, 'projects', project.id), project);
    } catch (e) {
      console.error("Firebase error saving project, writing locally:", e);
      saveLocalProject(project);
    }
  } else {
    saveLocalProject(project);
  }
}

function saveLocalProject(project: Project) {
  const local = getLocalProjects();
  const index = local.findIndex(p => p.id === project.id);
  if (index >= 0) {
    local[index] = project;
  } else {
    local.push(project);
  }
  localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(local));
}

export async function deleteProject(userId: string | null, projectId: string): Promise<void> {
  if (userId) {
    try {
      await deleteDoc(doc(db, 'users', userId, 'projects', projectId));
      
      // Also delete associated tasks
      const tasksSnap = await getDocs(
        query(collection(db, 'users', userId, 'tasks'), where('projectId', '==', projectId))
      );
      const batch = writeBatch(db);
      tasksSnap.forEach(tDoc => {
        batch.delete(tDoc.ref);
      });
      await batch.commit();
    } catch (e) {
      console.error("Firebase error deleting project, writing locally:", e);
      deleteLocalProject(projectId);
    }
  } else {
    deleteLocalProject(projectId);
  }
}

function deleteLocalProject(projectId: string) {
  const localP = getLocalProjects().filter(p => p.id !== projectId);
  const localT = getLocalTasks().filter(t => t.projectId !== projectId);
  localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(localP));
  localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(localT));
}

export async function getProjects(userId: string | null): Promise<Project[]> {
  if (userId) {
    try {
      const q = collection(db, 'users', userId, 'projects');
      const querySnapshot = await getDocs(q);
      const projects: Project[] = [];
      querySnapshot.forEach((docSnap) => {
        projects.push(docSnap.data() as Project);
      });
      return projects;
    } catch (e) {
      console.error("Firebase error getting projects, reading locally:", e);
    }
  }
  return getLocalProjects();
}

function getLocalProjects(): Project[] {
  const local = localStorage.getItem(STORAGE_KEYS.PROJECTS);
  return local ? JSON.parse(local) : [];
}

// Tasks
export async function saveTasks(userId: string | null, tasks: Task[]): Promise<void> {
  if (userId) {
    try {
      const batch = writeBatch(db);
      tasks.forEach(task => {
        const docRef = doc(db, 'users', userId, 'tasks', task.id);
        batch.set(docRef, task);
      });
      await batch.commit();
    } catch (e) {
      console.error("Firebase error saving tasks, writing locally:", e);
      saveLocalTasks(tasks);
    }
  } else {
    saveLocalTasks(tasks);
  }
}

function saveLocalTasks(tasks: Task[]) {
  const local = getLocalTasks();
  tasks.forEach(task => {
    const idx = local.findIndex(t => t.id === task.id);
    if (idx >= 0) {
      local[idx] = task;
    } else {
      local.push(task);
    }
  });
  localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(local));
}

export async function saveTask(userId: string | null, task: Task): Promise<void> {
  await saveTasks(userId, [task]);
}

export async function deleteTask(userId: string | null, taskId: string): Promise<void> {
  if (userId) {
    try {
      await deleteDoc(doc(db, 'users', userId, 'tasks', taskId));
    } catch (e) {
      console.error("Firebase error deleting task, writing locally:", e);
      deleteLocalTask(taskId);
    }
  } else {
    deleteLocalTask(taskId);
  }
}

function deleteLocalTask(taskId: string) {
  const local = getLocalTasks().filter(t => t.id !== taskId);
  localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(local));
}

export async function getTasks(userId: string | null): Promise<Task[]> {
  if (userId) {
    try {
      const q = collection(db, 'users', userId, 'tasks');
      const querySnapshot = await getDocs(q);
      const tasks: Task[] = [];
      querySnapshot.forEach((docSnap) => {
        tasks.push(docSnap.data() as Task);
      });
      return tasks;
    } catch (e) {
      console.error("Firebase error getting tasks, reading locally:", e);
    }
  }
  return getLocalTasks();
}

function getLocalTasks(): Task[] {
  const local = localStorage.getItem(STORAGE_KEYS.TASKS);
  return local ? JSON.parse(local) : [];
}

// Work Sessions (for analytics)
export async function saveWorkSession(userId: string | null, session: WorkSession): Promise<void> {
  if (userId) {
    try {
      await setDoc(doc(db, 'users', userId, 'sessions', session.id), session);
    } catch (e) {
      console.error("Firebase error saving work session, writing locally:", e);
      saveLocalSession(session);
    }
  } else {
    saveLocalSession(session);
  }
}

function saveLocalSession(session: WorkSession) {
  const local = getLocalSessions();
  local.push(session);
  localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(local));
}

export async function getWorkSessions(userId: string | null): Promise<WorkSession[]> {
  if (userId) {
    try {
      const q = collection(db, 'users', userId, 'sessions');
      const querySnapshot = await getDocs(q);
      const sessions: WorkSession[] = [];
      querySnapshot.forEach((docSnap) => {
        sessions.push(docSnap.data() as WorkSession);
      });
      return sessions;
    } catch (e) {
      console.error("Firebase error getting work sessions, reading locally:", e);
    }
  }
  return getLocalSessions();
}

function getLocalSessions(): WorkSession[] {
  const local = localStorage.getItem(STORAGE_KEYS.SESSIONS);
  return local ? JSON.parse(local) : [];
}

// Notifications
export async function saveNotification(userId: string | null, notification: AppNotification): Promise<void> {
  if (userId) {
    try {
      await setDoc(doc(db, 'users', userId, 'notifications', notification.id), notification);
    } catch (e) {
      console.error("Firebase error saving notification, writing locally:", e);
      saveLocalNotification(notification);
    }
  } else {
    saveLocalNotification(notification);
  }
}

function saveLocalNotification(notification: AppNotification) {
  const local = getLocalNotifications();
  local.unshift(notification); // Newest first
  localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(local));
}

export async function getNotifications(userId: string | null): Promise<AppNotification[]> {
  if (userId) {
    try {
      const q = collection(db, 'users', userId, 'notifications');
      const querySnapshot = await getDocs(q);
      const notifications: AppNotification[] = [];
      querySnapshot.forEach((docSnap) => {
        notifications.push(docSnap.data() as AppNotification);
      });
      return notifications.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    } catch (e) {
      console.error("Firebase error getting notifications, reading locally:", e);
    }
  }
  return getLocalNotifications();
}

function getLocalNotifications(): AppNotification[] {
  const local = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS);
  return local ? JSON.parse(local) : [];
}

// Brain Dump Ideas
export async function saveIdea(userId: string | null, idea: BrainDumpIdea): Promise<void> {
  if (userId) {
    try {
      await setDoc(doc(db, 'users', userId, 'ideas', idea.id), idea);
    } catch (e) {
      console.error("Firebase error saving idea, writing locally:", e);
      saveLocalIdea(idea);
    }
  } else {
    saveLocalIdea(idea);
  }
}

function saveLocalIdea(idea: BrainDumpIdea) {
  const local = getLocalIdeas();
  const idx = local.findIndex(i => i.id === idea.id);
  if (idx >= 0) {
    local[idx] = idea;
  } else {
    local.push(idea);
  }
  localStorage.setItem(STORAGE_KEYS.IDEAS, JSON.stringify(local));
}

export async function saveIdeas(userId: string | null, ideas: BrainDumpIdea[]): Promise<void> {
  if (userId) {
    try {
      const batch = writeBatch(db);
      ideas.forEach(idea => {
        const docRef = doc(db, 'users', userId, 'ideas', idea.id);
        batch.set(docRef, idea);
      });
      await batch.commit();
    } catch (e) {
      console.error("Firebase error saving ideas, writing locally:", e);
      ideas.forEach(idea => saveLocalIdea(idea));
    }
  } else {
    ideas.forEach(idea => saveLocalIdea(idea));
  }
}

export async function deleteIdea(userId: string | null, ideaId: string): Promise<void> {
  if (userId) {
    try {
      await deleteDoc(doc(db, 'users', userId, 'ideas', ideaId));
    } catch (e) {
      console.error("Firebase error deleting idea, writing locally:", e);
      deleteLocalIdea(ideaId);
    }
  } else {
    deleteLocalIdea(ideaId);
  }
}

function deleteLocalIdea(ideaId: string) {
  const local = getLocalIdeas().filter(i => i.id !== ideaId);
  localStorage.setItem(STORAGE_KEYS.IDEAS, JSON.stringify(local));
}

export async function getIdeas(userId: string | null): Promise<BrainDumpIdea[]> {
  if (userId) {
    try {
      const q = collection(db, 'users', userId, 'ideas');
      const querySnapshot = await getDocs(q);
      const ideas: BrainDumpIdea[] = [];
      querySnapshot.forEach((docSnap) => {
        ideas.push(docSnap.data() as BrainDumpIdea);
      });
      return ideas.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (e) {
      console.error("Firebase error getting ideas, reading locally:", e);
    }
  }
  return getLocalIdeas();
}

function getLocalIdeas(): BrainDumpIdea[] {
  const local = localStorage.getItem(STORAGE_KEYS.IDEAS);
  return local ? JSON.parse(local) : [];
}

/**
 * Migration Function: Sync Local Storage data to Cloud Firestore upon login
 */
export async function migrateLocalDataToCloud(userId: string): Promise<void> {
  try {
    const settingsLocal = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (settingsLocal) {
      const settings = JSON.parse(settingsLocal) as UserSettings;
      await saveUserSettings(userId, settings);
    }
    
    const projectsLocal = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    if (projectsLocal) {
      const projects = JSON.parse(projectsLocal) as Project[];
      for (const proj of projects) {
        await saveProject(userId, proj);
      }
    }
    
    const tasksLocal = localStorage.getItem(STORAGE_KEYS.TASKS);
    if (tasksLocal) {
      const tasks = JSON.parse(tasksLocal) as Task[];
      await saveTasks(userId, tasks);
    }

    const sessionsLocal = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    if (sessionsLocal) {
      const sessions = JSON.parse(sessionsLocal) as WorkSession[];
      for (const sess of sessions) {
        await saveWorkSession(userId, sess);
      }
    }

    const notificationsLocal = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS);
    if (notificationsLocal) {
      const notifications = JSON.parse(notificationsLocal) as AppNotification[];
      for (const notif of notifications) {
        await saveNotification(userId, notif);
      }
    }

    const ideasLocal = localStorage.getItem(STORAGE_KEYS.IDEAS);
    if (ideasLocal) {
      const ideas = JSON.parse(ideasLocal) as BrainDumpIdea[];
      for (const idea of ideas) {
        await saveIdea(userId, idea);
      }
    }
    
    console.log("Local data successfully migrated to Firebase!");
  } catch (err) {
    console.error("Migration to cloud failed:", err);
  }
}
