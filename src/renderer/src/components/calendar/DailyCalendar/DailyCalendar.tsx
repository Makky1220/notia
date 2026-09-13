import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { type DailyNote } from '#preload/index.d';
import { Button } from '../../ui/Button';

interface Props {
  onSelectNote: (note: DailyNote) => void;
  onCreateDailyNote: (dateStr: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

function formatMonth(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function toDateString(year: number, month: number, day: number): string {
  const m = String(month + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export const DailyCalendar = ({ onSelectNote, onCreateDailyNote }: Props) => {
  const today = new Date();
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [noteByDate, setNoteByDate] = useState<Map<string, number>>(new Map());

  const fetchDailyNotes = useCallback(async () => {
    const notes: DailyNote[] = await window.api.listDailyNotes();
    setNoteByDate(new Map(notes.map((n) => [n.date, n.noteId])));
  }, []);

  useEffect(() => {
    fetchDailyNotes();
  }, [fetchDailyNotes]);

  const goToPrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const goToNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const goToToday = () => {
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth());
  };

  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const firstDay = getFirstDayOfWeek(currentYear, currentMonth);

  const todayStr = toDateString(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const handleDayClick = (day: number) => {
    const dateStr = toDateString(currentYear, currentMonth, day);
    const noteId = noteByDate.get(dateStr);
    if (noteId != null) {
      onSelectNote({ date: dateStr, noteId });
    } else {
      onCreateDailyNote(dateStr);
    }
  };

  return (
    <div className="flex h-full flex-col px-3 py-2">
      <div className="mb-2 flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={goToPrevMonth}>
          <ChevronLeft size={14} />
        </Button>
        <button
          onClick={goToToday}
          className="cursor-pointer text-xs font-medium text-app-text-primary hover:text-app-accent"
        >
          {formatMonth(currentYear, currentMonth)}
        </button>
        <Button variant="ghost" size="sm" onClick={goToNextMonth}>
          <ChevronRight size={14} />
        </Button>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-0">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="py-1 text-center text-[10px] font-medium text-app-text-muted"
          >
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-0">
        {cells.map((day, i) => {
          if (day === null) {
            return <div key={`empty-${i}`} className="h-8" />;
          }

          const dateStr = toDateString(currentYear, currentMonth, day);
          const isToday = dateStr === todayStr;
          const hasNote = noteByDate.has(dateStr);

          return (
            <button
              key={dateStr}
              onClick={() => handleDayClick(day)}
              className={`relative flex h-8 cursor-pointer items-center justify-center rounded text-xs transition-colors ${
                isToday
                  ? 'bg-app-accent text-app-accent-fg'
                  : 'text-app-text-secondary hover:bg-app-surface-hover'
              }`}
            >
              {day}
              {hasNote && !isToday && (
                <span className="absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-app-accent" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
