import { AppNotification } from '../types';
import { Bell, Trash2, ShieldAlert, CheckCircle2, Info, Star, Sparkles } from 'lucide-react';

interface NotificationCenterProps {
  notifications: AppNotification[];
  onReadNotification: (id: string) => void;
  onClearAll: () => void;
}

export default function NotificationCenter({ notifications, onReadNotification, onClearAll }: NotificationCenterProps) {
  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-sm max-w-sm w-full space-y-4 text-neutral-800 dark:text-neutral-200">
      <div className="flex justify-between items-center">
        <h3 className="text-xs font-semibold text-neutral-900 dark:text-white uppercase tracking-wider font-mono flex items-center gap-2">
          <Bell className="h-4 w-4 text-neutral-450 dark:text-neutral-500" /> Centre d'Alertes ({notifications.filter(n => !n.read).length})
        </h3>
        {notifications.length > 0 && (
          <button
            onClick={onClearAll}
            className="text-[10px] text-neutral-450 hover:text-red-500 dark:text-neutral-500 dark:hover:text-red-400 flex items-center gap-1 font-mono uppercase transition-colors"
          >
            <Trash2 className="h-3 w-3" /> Effacer
          </button>
        )}
      </div>

      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
        {notifications.length === 0 ? (
          <div className="text-center py-8 text-neutral-400 dark:text-neutral-500 italic text-[11px] border border-dashed border-neutral-150 dark:border-neutral-805 rounded-xl">
            Aucune notification intelligente active. L'IA vous alertera en cas de retard ou de surcharge.
          </div>
        ) : (
          notifications.map((notif) => (
            <div
              key={notif.id}
              onClick={() => onReadNotification(notif.id)}
              className={`p-3 rounded-xl border transition-all text-xs relative cursor-pointer ${
                notif.read 
                  ? 'bg-neutral-50/50 dark:bg-neutral-950/40 border-neutral-100 dark:border-neutral-950 opacity-50' 
                  : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
              }`}
            >
              {/* Unread circle */}
              {!notif.read && (
                <span className="absolute top-2.5 right-2.5 w-1.5 h-1.5 bg-neutral-900 dark:bg-white rounded-full" />
              )}

              <div className="flex gap-2 items-start">
                <div className="mt-0.5">
                  {notif.type === 'success' && <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />}
                  {notif.type === 'warning' && <ShieldAlert className="h-4 w-4 text-yellow-600 dark:text-yellow-400" />}
                  {notif.type === 'alert' && <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" />}
                  {notif.type === 'info' && <Info className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
                </div>

                <div className="space-y-0.5">
                  <span className="font-semibold text-neutral-900 dark:text-white block leading-tight">{notif.title}</span>
                  <p className="text-neutral-500 dark:text-neutral-400 text-[10px] leading-relaxed font-light">{notif.message}</p>
                  <span className="text-[9px] text-neutral-400 dark:text-neutral-650 block pt-1 font-mono">
                    {new Date(notif.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Info footer */}
      <div className="text-[9px] text-neutral-400 dark:text-neutral-600 leading-relaxed font-mono italic flex items-center gap-1.5 border-t border-neutral-100 dark:border-neutral-950 pt-2">
        <Sparkles className="h-3.5 w-3.5" />
        <span>Surveillé en continu par l'agent de planification.</span>
      </div>

    </div>
  );
}
