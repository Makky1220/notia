import { useEffect, useRef } from 'react';

export interface AppShortcutHandlers {
  onSave: () => void;
  onOpenSettings: () => void;
  onCycleViewMode: () => void;
  onEscape: () => void;
}

interface KeySpec {
  key: string;
  mod?: boolean;
  ctrl?: boolean;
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
    spec: { key: ',', mod: true },
    handler: (h) => h.onOpenSettings(),
    skipInForm: true,
  },
  {
    spec: { key: 'p', mod: true },
    handler: (h) => h.onCycleViewMode(),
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
