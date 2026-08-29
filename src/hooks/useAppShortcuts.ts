import { useEffect, useRef } from 'react';

export type SidebarTab = 'file' | 'git' | 'calendar';

export interface AppShortcutHandlers {
  onSave: () => void;
  onCloseTab: () => void;
  onNewNote: () => void;
  onNewDailyNote: () => void;
  onOpenFolder: () => void;
  onToggleSidebar: () => void;
  onOpenSettings: () => void;
  onSelectSidebarTab: (tab: SidebarTab) => void;
  onCycleViewMode: () => void;
  onNextTab: () => void;
  onPrevTab: () => void;
  onEscape: () => void;
}

interface KeySpec {
  key: string;
  mod?: boolean;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
}

interface Binding {
  spec: KeySpec;
  handler: (handlers: AppShortcutHandlers) => void;
  preventDefault?: boolean;
  skipInForm?: boolean;
}

const isMac = () =>
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform);

function matchesKey(e: KeyboardEvent, spec: KeySpec): boolean {
  const mac = isMac();
  const modActive = mac ? e.metaKey : e.ctrlKey;
  if (spec.mod !== undefined && modActive !== spec.mod) return false;
  if (spec.ctrl !== undefined && e.ctrlKey !== spec.ctrl) return false;
  if (spec.shift !== undefined && e.shiftKey !== spec.shift) return false;
  if (spec.alt !== undefined && e.altKey !== spec.alt) return false;

  if (spec.key === '-') {
    return e.key === '\\' || e.key === '¥';
  }
  return e.key === spec.key;
}

const bindings: Binding[] = [
  {
    spec: { key: 's', mod: true },
    handler: (h) => h.onSave(),
    preventDefault: true,
    skipInForm: false,
  },
  {
    spec: { key: 'w', mod: true },
    handler: (h) => h.onCloseTab(),
    preventDefault: true,
    skipInForm: true,
  },
  {
    spec: { key: 'n', mod: true },
    handler: (h) => h.onNewNote(),
    skipInForm: true,
  },
  {
    spec: { key: 'd', mod: true, shift: true },
    handler: (h) => h.onNewDailyNote(),
    skipInForm: true,
  },
  {
    spec: { key: 'o', mod: true },
    handler: (h) => h.onOpenFolder(),
    skipInForm: true,
  },
  {
    spec: { key: '-', mod: true },
    handler: (h) => h.onToggleSidebar(),
    skipInForm: true,
  },
  {
    spec: { key: ',', mod: true },
    handler: (h) => h.onOpenSettings(),
    skipInForm: true,
  },
  {
    spec: { key: '1', mod: true },
    handler: (h) => h.onSelectSidebarTab('file'),
    skipInForm: true,
  },
  {
    spec: { key: '2', mod: true },
    handler: (h) => h.onSelectSidebarTab('git'),
    skipInForm: true,
  },
  {
    spec: { key: '3', mod: true },
    handler: (h) => h.onSelectSidebarTab('calendar'),
    skipInForm: true,
  },
  {
    spec: { key: 'p', mod: true },
    handler: (h) => h.onCycleViewMode(),
    skipInForm: true,
  },
  {
    spec: { key: 'Tab', ctrl: true },
    handler: (h) => h.onNextTab(),
    preventDefault: true,
    skipInForm: true,
  },
  {
    spec: { key: 'Tab', ctrl: true, shift: true },
    handler: (h) => h.onPrevTab(),
    preventDefault: true,
    skipInForm: true,
  },
  {
    spec: { key: 'ArrowLeft', mod: true, alt: true },
    handler: (h) => h.onPrevTab(),
    preventDefault: true,
    skipInForm: true,
  },
  {
    spec: { key: 'ArrowRight', mod: true, alt: true },
    handler: (h) => h.onNextTab(),
    preventDefault: true,
    skipInForm: true,
  },
  {
    spec: { key: 'Escape', mod: false },
    handler: (h) => h.onEscape(),
    skipInForm: false,
  },
];

export function useAppShortcuts(handlers: AppShortcutHandlers) {
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    const isFormControl = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT');

    const onKeyDown = (e: KeyboardEvent) => {
      const inForm = isFormControl(e.target);
      for (const binding of bindings) {
        if (binding.skipInForm && inForm) continue;
        if (!matchesKey(e, binding.spec)) continue;
        if (binding.preventDefault) e.preventDefault();
        binding.handler(handlersRef.current);
        break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
