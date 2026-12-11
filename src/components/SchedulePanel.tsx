import React, { useState } from 'react';
import { AlarmClock, Clock, Moon, Plus, Trash2 } from 'lucide-react';
import { validateAlarmInput } from '../utils/bleProtocols';
import { formatCountdown } from '../utils/colorMath';
import { COPY, Language } from '../utils/i18n';

export interface LampAlarm {
  id: string;
  time: string; // HH:MM
  label: string;
  colorHex: string;
  enabled: boolean;
}

interface SchedulePanelProps {
  lang: Language;
  clock24h: boolean;
  lastClockSync: string | null;
  sleepSecondsLeft: number | null;
  alarms: LampAlarm[];
  onToggleClockFormat: (is24h: boolean) => void;
  onSyncClock: () => void;
  onStartSleepTimer: (minutes: number) => void;
  onCancelSleepTimer: () => void;
  onAddAlarm: (alarm: Omit<LampAlarm, 'id' | 'enabled'>) => void;
  onToggleAlarm: (id: string) => void;
  onDeleteAlarm: (id: string) => void;
}

const ALARM_COLORS = ['#FF8A3D', '#FFD07B', '#38BDF8', '#34D399', '#F472B6'];

export const SchedulePanel: React.FC<SchedulePanelProps> = ({
  lang,
  clock24h,
  lastClockSync,
  sleepSecondsLeft,
  alarms,
  onToggleClockFormat,
  onSyncClock,
  onStartSleepTimer,
  onCancelSleepTimer,
  onAddAlarm,
  onToggleAlarm,
  onDeleteAlarm,
}) => {
  const t = COPY[lang];
  const [timeInput, setTimeInput] = useState('06:30');
  const [labelInput, setLabelInput] = useState('');
  const [selectedColor, setSelectedColor] = useState('#FF8A3D');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmitAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateAlarmInput(timeInput, labelInput);
    if (!validation.valid) {
      setFormError(
        validation.errorKey === 'invalid_time' ? t.errInvalidTime : t.errEmptyLabel
      );
      return;
    }
    setFormError(null);
    onAddAlarm({
      time: timeInput.trim(),
      label: labelInput.trim(),
      colorHex: selectedColor,
    });
    setLabelInput('');
  };

  return (
    <div className="space-y-7">
      {/* Device Clock Sync */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#F4F5F7] flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>{t.clockSyncTitle}</span>
            </h2>
            <p className="text-xs text-[#9CA3B2] mt-1">{t.clockSyncDesc}</p>
          </div>
          <div className="inline-flex p-1 rounded-lg bg-[#10131A] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => onToggleClockFormat(false)}
              aria-pressed={!clock24h}
              className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                !clock24h ? 'bg-[#232732] text-[#F4F5F7]' : 'text-[#9CA3B2]'
              }`}
            >
              {t.format12h}
            </button>
            <button
              type="button"
              onClick={() => onToggleClockFormat(true)}
              aria-pressed={clock24h}
              className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                clock24h ? 'bg-[#232732] text-[#F4F5F7]' : 'text-[#9CA3B2]'
              }`}
            >
              {t.format24h}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onSyncClock}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#232732] hover:bg-[#2E3444] text-sm font-medium text-[#F4F5F7] transition-colors whitespace-nowrap cursor-pointer"
          >
            {t.syncNow}
          </button>
          {lastClockSync && (
            <span className="text-xs text-[#9CA3B2] font-mono tabular-nums">
              {t.syncedAt}: {lastClockSync}
            </span>
          )}
        </div>
      </section>

      {/* Sleep Countdown Timer */}
      <section className="pt-6 border-t border-white/[0.08] space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#F4F5F7] flex items-center gap-2">
              <Moon className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>{t.sleepTimerTitle}</span>
            </h2>
            <p className="text-xs text-[#9CA3B2] mt-1">{t.sleepTimerDesc}</p>
          </div>
          {sleepSecondsLeft !== null && (
            <div className="text-right shrink-0">
              <div className="text-[11px] text-[#9CA3B2]">{t.timerActive}</div>
              <div
                data-testid="sleep-countdown"
                className="font-mono text-lg font-semibold text-amber-300 tabular-nums"
              >
                {formatCountdown(sleepSecondsLeft)}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-4 gap-2.5">
          {[15, 30, 45, 60].map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => onStartSleepTimer(mins)}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#10131A] hover:bg-[#1B202C] border border-white/[0.08] text-sm font-medium text-[#E5E7EB] tabular-nums transition-colors whitespace-nowrap cursor-pointer"
            >
              {mins} {t.minutesShort}
            </button>
          ))}
        </div>

        {sleepSecondsLeft !== null && (
          <button
            type="button"
            onClick={onCancelSleepTimer}
            className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 transition-colors cursor-pointer"
          >
            {t.cancelTimer}
          </button>
        )}
      </section>

      {/* Sunrise Wake-Up Alarms */}
      <section className="pt-6 border-t border-white/[0.08] space-y-4">
        <h2 className="text-base font-semibold text-[#F4F5F7] flex items-center gap-2">
          <AlarmClock className="w-4 h-4 text-amber-400" aria-hidden="true" />
          <span>{t.alarmsTitle}</span>
        </h2>

        <form onSubmit={handleSubmitAlarm} className="space-y-3" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="alarm-time-input"
                className="block text-xs text-[#9CA3B2] mb-1.5"
              >
                {t.alarmTime}
              </label>
              <input
                id="alarm-time-input"
                type="time"
                value={timeInput}
                onChange={(e) => setTimeInput(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#10131A] border border-white/[0.1] text-sm font-mono tabular-nums text-[#F4F5F7] focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="alarm-label-input"
                className="block text-xs text-[#9CA3B2] mb-1.5"
              >
                {t.alarmLabel}
              </label>
              <input
                id="alarm-label-input"
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder={t.alarmLabelPlaceholder}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#10131A] border border-white/[0.1] text-sm text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#9CA3B2]">{t.alarmColor}:</span>
              {ALARM_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Select wake light color ${hex}`}
                  aria-pressed={selectedColor === hex}
                  onClick={() => setSelectedColor(hex)}
                  className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                    selectedColor === hex
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#14171F] scale-105'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>

            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0E1014] text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{t.addAlarm}</span>
            </button>
          </div>

          {formError && (
            <p role="alert" className="text-xs text-rose-300">
              {formError}
            </p>
          )}
        </form>

        {/* Alarm List */}
        {alarms.length === 0 ? (
          <p className="text-sm text-[#9CA3B2] py-3">{t.noAlarms}</p>
        ) : (
          <ul className="divide-y divide-white/[0.08] border-t border-white/[0.08]">
            {alarms.map((alarm) => (
              <li
                key={alarm.id}
                className="py-3.5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: alarm.colorHex }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="font-mono text-base font-semibold tabular-nums text-[#F4F5F7]">
                      {alarm.time}
                    </div>
                    <div className="text-xs text-[#9CA3B2] truncate">{alarm.label}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={alarm.enabled}
                    aria-label={`Toggle alarm ${alarm.label}`}
                    onClick={() => onToggleAlarm(alarm.id)}
                    className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer ${
                      alarm.enabled ? 'bg-amber-400' : 'bg-[#2A303E]'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-[#0E1014] transition-transform ${
                        alarm.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    aria-label={`${t.deletePreset} ${alarm.label}`}
                    onClick={() => onDeleteAlarm(alarm.id)}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#9CA3B2] hover:text-rose-400 hover:bg-white/[0.04] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
