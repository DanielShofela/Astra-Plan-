import { Task, Project, UserSettings, BlockedPeriod } from '../types';

/**
 * Utility functions for times and dates
 */

// Convert "HH:MM" to minutes from midnight
export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

// Convert minutes from midnight to "HH:MM"
export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// Add minutes to a date string (YYYY-MM-DD) and return a new date string or time
export function getDayOfWeek(dateStr: string): number {
  return new Date(dateStr).getDay(); // 0 = Sunday, 1 = Monday, etc.
}

export function formatDate(date: Date): string {
  return date.toISOString().split('T')[0];
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return formatDate(d);
}

// Calculate intersection or overlap between two periods: [start1, end1] and [start2, end2]
export function hasOverlap(start1: number, end1: number, start2: number, end2: number): boolean {
  return Math.max(start1, start2) < Math.min(end1, end2);
}

/**
 * Returns a list of blocked time intervals (in minutes from midnight) for a specific date
 */
export function getBlockedIntervalsForDate(dateStr: string, settings: UserSettings): { start: number, end: number, name: string }[] {
  const dayIndex = getDayOfWeek(dateStr);
  const intervals: { start: number, end: number, name: string }[] = [];
  const { fixedHours } = settings;

  // 1. Sleep: from sleepTime to wakeTime (wraps around midnight)
  const wake = timeToMinutes(fixedHours.wakeTime);
  const sleep = timeToMinutes(fixedHours.sleepTime);
  if (sleep > wake) {
    // Normal day (e.g., wake at 7:00, sleep at 23:00)
    // Blocked: [0, wake] and [sleep, 1440]
    intervals.push({ start: 0, end: wake, name: 'Sommeil (Matin)' });
    intervals.push({ start: sleep, end: 1440, name: 'Sommeil (Soir)' });
  } else {
    // Nocturnal / wraps (e.g., sleep at 01:00, wake at 09:00)
    intervals.push({ start: sleep, end: wake, name: 'Sommeil' });
  }

  // 2. Lunch Time (Default duration: 60 minutes)
  const lunch = timeToMinutes(fixedHours.lunchTime);
  intervals.push({ start: lunch, end: lunch + 60, name: 'Déjeuner' });

  // 3. Dinner Time (Default duration: 60 minutes)
  const dinner = timeToMinutes(fixedHours.dinnerTime);
  intervals.push({ start: dinner, end: dinner + 60, name: 'Dîner' });

  // 4. Commute Time (Placed immediately after wake/before sleep or during day - let's place it around commute times: e.g. 8:00 - 8:30 and 17:30 - 18:00)
  // Or we can dynamically split commuteTime (e.g. 1 hour total = 30m morning, 30m evening)
  const commuteMin = timeToMinutes(fixedHours.commuteTime);
  if (commuteMin > 0) {
    const halfCommute = Math.floor(commuteMin / 2);
    // Morning commute: 30 minutes after waking up
    intervals.push({ start: wake + 30, end: wake + 30 + halfCommute, name: 'Transport Aller' });
    // Evening commute: 1.5 hours before dinner
    intervals.push({ start: dinner - 90, end: dinner - 90 + halfCommute, name: 'Transport Retour' });
  }

  // 5. Sports Time (Let's put it 1 hour before dinner or after work)
  const sportsMin = timeToMinutes(fixedHours.sportsTime);
  if (sportsMin > 0) {
    intervals.push({ start: dinner - 90 - sportsMin, end: dinner - 90, name: 'Sport' });
  }

  // 6. Prayer Time (E.g. 30m, let's place it at wake + 15m)
  const prayerMin = timeToMinutes(fixedHours.prayerTime);
  if (prayerMin > 0) {
    intervals.push({ start: wake + 5, end: wake + 5 + prayerMin, name: 'Prière' });
  }

  // 7. Custom otherBlockages
  if (fixedHours.otherBlockages) {
    fixedHours.otherBlockages.forEach((block: BlockedPeriod) => {
      if (block.days.includes(dayIndex)) {
        intervals.push({
          start: timeToMinutes(block.startTime),
          end: timeToMinutes(block.endTime),
          name: block.name,
        });
      }
    });
  }

  // Sort and merge overlapping intervals
  intervals.sort((a, b) => a.start - b.start);
  const merged: { start: number, end: number, name: string }[] = [];
  for (const item of intervals) {
    if (merged.length === 0) {
      merged.push(item);
    } else {
      const last = merged[merged.length - 1];
      if (item.start < last.end) {
        last.end = Math.max(last.end, item.end);
        last.name = `${last.name} & ${item.name}`;
      } else {
        merged.push(item);
      }
    }
  }

  return merged;
}

/**
 * Returns list of available work windows (free times) for a date based on weekly availability and blocked intervals
 */
export function getAvailableWindowsForDate(dateStr: string, settings: UserSettings): { start: number, end: number }[] {
  const dayIndex = getDayOfWeek(dateStr);
  const avail = settings.weeklyAvailability[dayIndex];
  
  if (!avail || !avail.available) {
    return []; // Totally unavailable day
  }

  const availStart = timeToMinutes(avail.startTime);
  const availEnd = timeToMinutes(avail.endTime);
  const blocked = getBlockedIntervalsForDate(dateStr, settings);

  const windows: { start: number, end: number }[] = [];
  let currentStart = availStart;

  for (const block of blocked) {
    if (block.end <= currentStart) continue;
    if (block.start >= availEnd) break;

    // There is a gap before this block
    if (block.start > currentStart) {
      windows.push({ start: currentStart, end: block.start });
    }
    currentStart = Math.max(currentStart, block.end);
  }

  if (currentStart < availEnd) {
    windows.push({ start: currentStart, end: availEnd });
  }

  // Return windows with at least 15 minutes of availability
  return windows.filter(w => (w.end - w.start) >= 15);
}

/**
 * Main Deterministic Scheduling Algorithm
 * Takes current tasks, projects list, and user settings to allocate tasks dynamically.
 */
export function scheduleTasks(
  tasks: Task[],
  projects: Project[],
  settings: UserSettings,
  startDateStr: string = formatDate(new Date())
): Task[] {
  // 1. Prepare sorting of tasks based on project priority, task dependencies, and deadlines
  const projectMap = new Map<string, Project>();
  projects.forEach(p => projectMap.set(p.id, p));

  // Determine priority weights
  const getPriorityWeight = (priority?: string) => {
    if (priority === 'high') return 3;
    if (priority === 'medium') return 2;
    return 1;
  };

  // Keep track of tasks already scheduled to resolve dependencies
  const scheduledTasksMap = new Map<string, Task>();
  
  // Separate tasks: those already completed remain untouched
  const completedTasks = tasks.filter(t => t.status === 'completed');
  completedTasks.forEach(t => scheduledTasksMap.set(t.id, t));

  const pendingTasks = tasks.filter(t => t.status !== 'completed');

  // Sort pending tasks:
  // - High priority projects first
  // - Close deadlines first
  // - Dependencies first (we'll perform a topological sort or an iterative placement)
  // For safety, let's order them first by priority weight, then by deadline closeness, then by existing order.
  const sortedTasks = [...pendingTasks].sort((a, b) => {
    const projA = projectMap.get(a.projectId);
    const projB = projectMap.get(b.projectId);

    const weightA = getPriorityWeight(projA?.priority || a.difficulty);
    const weightB = getPriorityWeight(projB?.priority || b.difficulty);

    if (weightA !== weightB) {
      return weightB - weightA; // Higher weight first
    }

    // Deadline check
    const deadA = projA?.deadline || '9999-12-31';
    const deadB = projB?.deadline || '9999-12-31';
    if (deadA !== deadB) {
      return deadA.localeCompare(deadB); // Earlier deadline first
    }

    return (a.order || 0) - (b.order || 0); // Preserved ordering
  });

  // Iterative Scheduling Grid
  let currentDateStr = startDateStr;
  const maxDaysToLookAhead = 120; // 4 months max scheduling window
  let daysOffset = 0;

  // Track daily load to avoid exceeding limits
  const dailyProjectHours = new Map<string, number>(); // Key: "YYYY-MM-DD_projectId", Value: minutes scheduled
  const dailyTotalMinutes = new Map<string, number>(); // Key: "YYYY-MM-DD", Value: minutes scheduled

  // We loop over each sorted task and find the first available slot that respects:
  // - Dependencies: Scheduled date must be after all dependencies are completed/scheduled
  // - Blocked times
  // - Daily caps per project or total
  const resultTasks: Task[] = [];

  for (const task of sortedTasks) {
    const proj = projectMap.get(task.projectId);
    
    // Dynamic cap adjustments based on urgency
    // If project is High Priority or close to deadline (< 5 days remaining from scheduledDate), we allow more hours!
    let maxMinutesPerDay = (proj?.maxHoursPerDay || 4) * 60;
    const deadlineStr = proj?.deadline;
    
    // Let's find the earliest date we can schedule this task based on its dependencies
    let earliestDateStr = startDateStr;
    if (task.dependencies && task.dependencies.length > 0) {
      let latestDepDate = startDateStr;
      let hasUnresolvedDep = false;
      
      for (const depId of task.dependencies) {
        const depTask = scheduledTasksMap.get(depId);
        if (depTask) {
          if (depTask.status !== 'completed' && depTask.scheduledDate) {
            if (depTask.scheduledDate > latestDepDate) {
              latestDepDate = depTask.scheduledDate;
            }
          }
        } else {
          hasUnresolvedDep = true;
        }
      }
      
      if (!hasUnresolvedDep) {
        earliestDateStr = latestDepDate;
      }
    }

    let scheduled = false;
    let checkDateStr = earliestDateStr;
    let localDaysOffset = 0;

    while (!scheduled && localDaysOffset < maxDaysToLookAhead) {
      // Get free intervals for this day
      const windows = getAvailableWindowsForDate(checkDateStr, settings);

      // Check current day's project limit
      const projDayKey = `${checkDateStr}_${task.projectId}`;
      const minutesScheduledForProjToday = dailyProjectHours.get(projDayKey) || 0;
      
      // Calculate remaining project allowance for today
      let projectAllowanceToday = maxMinutesPerDay - minutesScheduledForProjToday;
      
      // If project is extremely urgent, boost allowance
      if (proj?.priority === 'high') {
        projectAllowanceToday = Math.max(projectAllowanceToday, 8 * 60 - minutesScheduledForProjToday); // Boost up to 8 hours for critical items
      }

      if (projectAllowanceToday >= 15 && windows.length > 0) {
        // Find a window with enough continuous or sliceable time
        // Since we can split tasks if they are long (e.g. 2 hours), let's schedule what we can!
        // But for a better user experience, we can fit the task if the remaining duration fits in the available windows,
        // or schedule a chunk of it and create split sessions.
        // For simplicity and elegance, let's schedule the task as a whole in the first slot that fits its duration,
        // or split it if it's over 120 minutes.
        const taskDuration = task.durationMinutes;

        for (const win of windows) {
          // Find if there's scheduled items in this window already
          // Let's check what time is free in this window [win.start, win.end]
          // We can pack tasks from the beginning of the window
          let slotStart = win.start;
          
          // Let's check what has already been scheduled on checkDateStr
          const dayScheduledTasks = resultTasks.filter(t => t.scheduledDate === checkDateStr);
          dayScheduledTasks.sort((a, b) => timeToMinutes(a.scheduledStartTime || '00:00') - timeToMinutes(b.scheduledStartTime || '00:00'));

          for (const sTask of dayScheduledTasks) {
            const sStart = timeToMinutes(sTask.scheduledStartTime || '00:00');
            const sEnd = timeToMinutes(sTask.scheduledEndTime || '00:00');
            
            // If there's overlap or we're packing, shift slotStart to after this scheduled task
            if (hasOverlap(slotStart, slotStart + taskDuration, sStart, sEnd)) {
              slotStart = sEnd;
            }
          }

          // Verify if there's enough space in this window
          const spaceRemainingInWindow = win.end - slotStart;
          const durationToSchedule = Math.min(taskDuration, projectAllowanceToday);

          if (spaceRemainingInWindow >= durationToSchedule && durationToSchedule > 0) {
            // Found a valid slot!
            task.scheduledDate = checkDateStr;
            task.scheduledStartTime = minutesToTime(slotStart);
            task.scheduledEndTime = minutesToTime(slotStart + durationToSchedule);
            
            // Record load
            dailyProjectHours.set(projDayKey, minutesScheduledForProjToday + durationToSchedule);
            const totalDayKey = checkDateStr;
            dailyTotalMinutes.set(totalDayKey, (dailyTotalMinutes.get(totalDayKey) || 0) + durationToSchedule);

            scheduledTasksMap.set(task.id, task);
            resultTasks.push(task);
            scheduled = true;
            break;
          }
        }
      }

      if (!scheduled) {
        // Go to next day
        localDaysOffset++;
        checkDateStr = addDays(checkDateStr, 1);
      }
    }

    if (!scheduled) {
      // Fallback: if we exceed lookahead, schedule on the last checked day at the start of availabilities
      task.scheduledDate = checkDateStr;
      task.scheduledStartTime = '09:00';
      task.scheduledEndTime = minutesToTime(900 + task.durationMinutes);
      resultTasks.push(task);
    }
  }

  // Combine completed tasks back and return the full list
  return [...completedTasks, ...resultTasks].sort((a, b) => {
    if (!a.scheduledDate) return 1;
    if (!b.scheduledDate) return -1;
    if (a.scheduledDate !== b.scheduledDate) {
      return a.scheduledDate.localeCompare(b.scheduledDate);
    }
    return (a.scheduledStartTime || '').localeCompare(b.scheduledStartTime || '');
  });
}
