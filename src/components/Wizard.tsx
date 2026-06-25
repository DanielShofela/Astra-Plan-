import { useState } from 'react';
import { UserSettings, BlockedPeriod, WeeklyAvailability, DayAvailability } from '../types';
import { DEFAULT_SETTINGS } from '../lib/firebase';
import { Clock, Plus, Trash2, Calendar, User, Save, Sun, Moon, ArrowRight } from 'lucide-react';

interface WizardProps {
  onComplete: (settings: UserSettings) => void;
  initialSettings?: UserSettings;
}

export default function Wizard({ onComplete, initialSettings }: WizardProps) {
  const [settings, setSettings] = useState<UserSettings>(
    initialSettings || { ...DEFAULT_SETTINGS, theme: 'dark' }
  );
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [newBlockName, setNewBlockName] = useState('');
  const [newBlockStart, setNewBlockStart] = useState('14:00');
  const [newBlockEnd, setNewBlockEnd] = useState('15:00');
  const [newBlockDays, setNewBlockDays] = useState<number[]>([1, 2, 3, 4, 5]); // Mon-Fri

  const handleNext = () => {
    if (step < 3) setStep((prev) => (prev + 1) as any);
  };

  const handlePrev = () => {
    if (step > 1) setStep((prev) => (prev - 1) as any);
  };

  const updateProfile = (name: string) => {
    setSettings(prev => ({ ...prev, name }));
  };

  const updateFixedHour = (key: string, value: string) => {
    setSettings(prev => ({
      ...prev,
      fixedHours: {
        ...prev.fixedHours,
        [key]: value
      }
    }));
  };

  const addOtherBlockage = () => {
    if (!newBlockName.trim()) return;
    const newBlock: BlockedPeriod = {
      id: Math.random().toString(36).substring(7),
      name: newBlockName,
      startTime: newBlockStart,
      endTime: newBlockEnd,
      days: newBlockDays,
    };
    setSettings(prev => ({
      ...prev,
      fixedHours: {
        ...prev.fixedHours,
        otherBlockages: [...prev.fixedHours.otherBlockages, newBlock]
      }
    }));
    setNewBlockName('');
  };

  const removeOtherBlockage = (id: string) => {
    setSettings(prev => ({
      ...prev,
      fixedHours: {
        ...prev.fixedHours,
        otherBlockages: prev.fixedHours.otherBlockages.filter(b => b.id !== id)
      }
    }));
  };

  const toggleDayAvailability = (dayIndex: number) => {
    setSettings(prev => {
      const current = prev.weeklyAvailability[dayIndex];
      return {
        ...prev,
        weeklyAvailability: {
          ...prev.weeklyAvailability,
          [dayIndex]: {
            ...current,
            available: !current.available
          }
        }
      };
    });
  };

  const updateDayTimes = (dayIndex: number, start: string, end: string) => {
    setSettings(prev => {
      const current = prev.weeklyAvailability[dayIndex];
      return {
        ...prev,
        weeklyAvailability: {
          ...prev.weeklyAvailability,
          [dayIndex]: {
            ...current,
            startTime: start,
            endTime: end
          }
        }
      };
    });
  };

  const toggleBlockDay = (day: number) => {
    if (newBlockDays.includes(day)) {
      setNewBlockDays(prev => prev.filter(d => d !== day));
    } else {
      setNewBlockDays(prev => [...prev, day]);
    }
  };

  const handleFinish = () => {
    if (!settings.name.trim()) {
      alert("Veuillez saisir votre nom.");
      return;
    }
    const completedSettings: UserSettings = {
      ...settings,
      setupCompleted: true,
    };
    onComplete(completedSettings);
  };

  const dayNames = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

  return (
    <div className="w-full max-w-4xl mx-auto py-8 px-4 sm:px-6 text-neutral-800 dark:text-neutral-200">
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-850 rounded-2xl p-6 sm:p-8 shadow-sm">
        {/* Progress Bar */}
        <div className="mb-8">
          <div className="flex justify-between text-xs text-neutral-450 dark:text-neutral-500 mb-2">
            <span className={step >= 1 ? "text-neutral-900 dark:text-white font-semibold" : "font-light"}>1. Profil & Horaires</span>
            <span className={step >= 2 ? "text-neutral-900 dark:text-white font-semibold" : "font-light"}>2. Disponibilités</span>
            <span className={step >= 3 ? "text-neutral-900 dark:text-white font-semibold" : "font-light"}>3. Activités Récurrentes</span>
          </div>
          <div className="h-1 w-full bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
            <div 
              className="h-full transition-all duration-300" 
              style={{ width: `${(step / 3) * 100}%`, backgroundColor: settings.accentColor || '#007AFF' }}
            />
          </div>
        </div>

        {/* Step 1: Profile & Core Sleep/Meal Hours */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white mb-2">Configurez votre Chef de Projet IA</h2>
              <p className="text-neutral-500 dark:text-neutral-400 text-sm font-light">
                L'IA utilisera ces heures pour organiser intelligemment vos sessions de travail en évitant vos obligations de sommeil et de repas.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-neutral-450 dark:text-neutral-500 font-semibold mb-1">Votre Prénom</label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400 dark:text-neutral-500" />
                  <input
                    type="text"
                    placeholder="Saisissez votre prénom..."
                    value={settings.name}
                    onChange={(e) => updateProfile(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl py-2 pl-10 pr-4 text-neutral-800 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-600 focus:outline-none focus:border-neutral-350 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-450 dark:text-neutral-500 font-semibold mb-1">Heure de réveil</label>
                  <input
                    type="time"
                    value={settings.fixedHours.wakeTime}
                    onChange={(e) => updateFixedHour('wakeTime', e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-2 text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-450 dark:text-neutral-500 font-semibold mb-1">Heure de coucher</label>
                  <input
                    type="time"
                    value={settings.fixedHours.sleepTime}
                    onChange={(e) => updateFixedHour('sleepTime', e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-2 text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-450 dark:text-neutral-500 font-semibold mb-1">Pause Déjeuner</label>
                  <input
                    type="time"
                    value={settings.fixedHours.lunchTime}
                    onChange={(e) => updateFixedHour('lunchTime', e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-2 text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-450 dark:text-neutral-500 font-semibold mb-1">Pause Dîner</label>
                  <input
                    type="time"
                    value={settings.fixedHours.dinnerTime}
                    onChange={(e) => updateFixedHour('dinnerTime', e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-2 text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-450 dark:text-neutral-500 font-semibold mb-1">Transport (par jour)</label>
                  <input
                    type="time"
                    value={settings.fixedHours.commuteTime}
                    onChange={(e) => updateFixedHour('commuteTime', e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-2 text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-450 dark:text-neutral-500 font-semibold mb-1">Sport (par jour)</label>
                  <input
                    type="time"
                    value={settings.fixedHours.sportsTime}
                    onChange={(e) => updateFixedHour('sportsTime', e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-2 text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-450 dark:text-neutral-500 font-semibold mb-1">Prière / Recueillement</label>
                  <input
                    type="time"
                    value={settings.fixedHours.prayerTime}
                    onChange={(e) => updateFixedHour('prayerTime', e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-2 text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350 text-sm"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Weekly Availability times */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white mb-2">Vos disponibilités hebdomadaires</h2>
              <p className="text-neutral-500 dark:text-neutral-400 text-sm font-light">
                Déterminez les heures quotidiennes où vous êtes prêt à travailler sur vos projets. Cochez les jours disponibles.
              </p>
            </div>

            <div className="space-y-3">
              {[1, 2, 3, 4, 5, 6, 0].map((dayIdx) => {
                const dayAvail = settings.weeklyAvailability[dayIdx];
                return (
                  <div 
                    key={dayIdx} 
                    className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl border transition-colors ${
                      dayAvail.available 
                        ? 'bg-neutral-50/50 dark:bg-neutral-950/40 border-neutral-200 dark:border-neutral-800' 
                        : 'bg-neutral-50/20 dark:bg-neutral-900/10 border-neutral-100 dark:border-neutral-900 opacity-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 mb-2 sm:mb-0">
                      <input
                        type="checkbox"
                        checked={dayAvail.available}
                        onChange={() => toggleDayAvailability(dayIdx)}
                        className="h-4 w-4 rounded bg-white dark:bg-neutral-950 border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white focus:ring-0 focus:ring-offset-0 cursor-pointer"
                        style={{ accentColor: settings.accentColor }}
                      />
                      <span className="text-sm font-semibold text-neutral-800 dark:text-white w-24">{dayNames[dayIdx]}</span>
                    </div>

                    {dayAvail.available && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-neutral-400 dark:text-neutral-500">De</span>
                        <input
                          type="time"
                          value={dayAvail.startTime}
                          onChange={(e) => updateDayTimes(dayIdx, e.target.value, dayAvail.endTime)}
                          className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg px-2.5 py-1 text-xs text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350"
                        />
                        <span className="text-xs text-neutral-400 dark:text-neutral-500">à</span>
                        <input
                          type="time"
                          value={dayAvail.endTime}
                          onChange={(e) => updateDayTimes(dayIdx, dayAvail.startTime, e.target.value)}
                          className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg px-2.5 py-1 text-xs text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350"
                        />
                      </div>
                    )}

                    {!dayAvail.available && (
                      <span className="text-xs text-neutral-400 dark:text-neutral-500 italic">Indisponible</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 3: Other Custom Blockages (Classes, Work, Recurring meetings) */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white mb-2">Activités récurrentes & Blocages</h2>
              <p className="text-neutral-500 dark:text-neutral-400 text-sm font-light">
                Ajoutez vos cours fixes, réunions de travail, ou toute autre activité récurrente. L'IA bloquera automatiquement ces plages.
              </p>
            </div>

            {/* Blockage Form */}
            <div className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 space-y-4">
              <h3 className="text-sm font-semibold text-neutral-800 dark:text-white flex items-center gap-2">
                <Plus className="h-4 w-4 text-neutral-450 dark:text-neutral-500" /> Ajouter une période bloquée récurrente
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Ex: Cours d'Anglais, Réunion..."
                  value={newBlockName}
                  onChange={(e) => setNewBlockName(e.target.value)}
                  className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-2 text-xs text-neutral-800 dark:text-white focus:outline-none focus:border-neutral-350"
                />
                <div className="flex items-center gap-2">
                  <span className="text-xs text-neutral-400 dark:text-neutral-500">De</span>
                  <input
                    type="time"
                    value={newBlockStart}
                    onChange={(e) => setNewBlockStart(e.target.value)}
                    className="w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-2 text-xs text-neutral-800 dark:text-white focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-neutral-400 dark:text-neutral-500">À</span>
                  <input
                    type="time"
                    value={newBlockEnd}
                    onChange={(e) => setNewBlockEnd(e.target.value)}
                    className="w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-2 text-xs text-neutral-800 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Day selection */}
              <div className="space-y-2">
                <span className="text-xs text-neutral-450 dark:text-neutral-500 block font-semibold uppercase tracking-wider">Jours concernés :</span>
                <div className="flex flex-wrap gap-1">
                  {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleBlockDay(day)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors border ${
                        newBlockDays.includes(day)
                          ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 border-neutral-900 dark:border-white'
                          : 'bg-white dark:bg-neutral-900 text-neutral-500 dark:text-neutral-400 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-705'
                      }`}
                    >
                      {dayNames[day].substring(0, 3)}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={addOtherBlockage}
                className="w-full py-2 bg-neutral-800 dark:bg-neutral-800 text-white rounded-xl text-xs font-semibold hover:opacity-95 transition-all flex items-center justify-center gap-2"
                style={{ backgroundColor: settings.accentColor || '#007AFF' }}
              >
                <Plus className="h-4 w-4" /> Enregistrer le blocage
              </button>
            </div>

            {/* List of current blockages */}
            <div className="space-y-2">
              <h3 className="text-xs uppercase tracking-wider text-neutral-450 dark:text-neutral-500 font-semibold">Vos blocages enregistrés :</h3>
              {settings.fixedHours.otherBlockages.length === 0 ? (
                <div className="text-xs italic text-neutral-400 dark:text-neutral-500 bg-neutral-50/50 dark:bg-neutral-950/40 p-3 rounded-xl border border-dashed border-neutral-200 dark:border-neutral-800 text-center">
                  Aucun autre blocage récurrent enregistré. L'IA planifiera librement selon vos disponibilités.
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {settings.fixedHours.otherBlockages.map((block) => (
                    <div key={block.id} className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-850 rounded-xl p-3 flex justify-between items-center text-xs">
                      <div>
                        <div className="font-semibold text-neutral-850 dark:text-white">{block.name}</div>
                        <div className="text-neutral-400 dark:text-neutral-500 mt-0.5 font-light">
                          Tous les <span className="text-neutral-600 dark:text-neutral-400">{block.days.map(d => dayNames[d].substring(0, 3)).join(', ')}</span> de {block.startTime} à {block.endTime}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeOtherBlockage(block.id)}
                        className="text-neutral-450 hover:text-red-500 dark:hover:text-red-400 p-1 rounded-lg hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer Navigation */}
        <div className="flex justify-between mt-8 pt-4 border-t border-neutral-100 dark:border-neutral-800">
          <button
            type="button"
            onClick={handlePrev}
            disabled={step === 1}
            className={`px-4 py-2 text-xs font-semibold text-neutral-450 dark:text-neutral-500 hover:text-neutral-900 dark:hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors`}
          >
            Précédent
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2 text-white font-semibold rounded-xl text-xs hover:opacity-90 transition-all flex items-center gap-2 shadow-xs"
              style={{ backgroundColor: settings.accentColor || '#007AFF' }}
            >
              Suivant <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="px-5 py-2 text-white font-semibold rounded-xl text-xs hover:opacity-90 transition-all flex items-center gap-2 shadow-sm"
              style={{ backgroundColor: settings.accentColor || '#007AFF' }}
            >
              <Save className="h-4 w-4" /> Finaliser l'organisation
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
