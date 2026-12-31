// Bausteine: Knöpfe, Zeilen, Blätter. Alles, was man drücken kann, ist ein Fenster:
// hell erleuchtet für das Wichtigste, dunkel für den Rest.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { close, toast } from '../app/store';

const PATHS = {
  haus: 'M6 21V4h12v17M3 21h18M9.5 8h1.5M13 8h1.5M9.5 12h1.5M13 12h1.5M10.5 21v-4.5h3V21',
  waage: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.6l-1 11.9A1.6 1.6 0 0 1 17.900 20H6.100a1.6 1.6 0 0 1-1.600-1.500l-1-11.900A1.500 1.500 0 0 1 5 5ZM8 9.800a5.800 5.800 0 0 1 8 0L13.500 12h-3ZM12 10.500l1.200-2',
  teller: 'M4 12a8 8 0 0 0 16 0ZM2.500 12h19M9 20h6M9 8.500c0-1.500 1.500-1.500 1.500-3M13 8.500c0-1.500 1.500-1.500 1.500-3',
  mond: 'M19.500 14.200A7.800 7.800 0 1 1 9.800 4.500a6.300 6.300 0 0 0 9.700 9.700Z',
  mehr: 'M5 5h5v5H5ZM14 5h5v5h-5ZM5 14h5v5H5ZM14 14h5v5h-5Z',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', zu: 'M6 6l12 12M18 6 6 18', weiter: 'M9 5l7 7-7 7', zurueck: 'M15 5l-7 7 7 7',
  haken: 'M5 12.500l4.500 4.500L19 7.500', stift: 'M5 19l1-4L16.500 4.500l3 3L9 18ZM14.500 6.500l3 3', muell: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5',
  foto: 'M4 8h3.500L9 5.500h6L16.500 8H20v11H4ZM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7Z', suche: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM15.500 15.500 20 20',
  wecker: 'M12 20.500a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM12 10v3.500l2.500 1.500M4 6.500l3-2.500M20 6.500l-3-2.500', glocke: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15ZM10 20.500h4',
  zettel: 'M6 4h12v16H6ZM9 8.500h6M9 12h6M9 15.500h3.500', hantel: 'M8 9V7.500a4 4 0 0 1 8 0V9M7 9h10l2 4.500a5.500 5.500 0 0 1-2.500 6.500h-9A5.500 5.500 0 0 1 5 13.500Z',
  uhr: 'M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17ZM12 7.500V12l3 2', kabel: 'M9 4v4M15 4v4M7 8h10v3.500a5 5 0 0 1-10 0ZM12 16.500V21', datei: 'M7 3.500h7l4 4V20.500H7ZM14 3.500v4h4M12.500 11v6M10 14.500l2.500 2.500 2.500-2.500',
  mensch: 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.500 20.500a7.500 7.500 0 0 1 15 0', regler: 'M5 7h9M18 7h1M5 17h1M10 17h9M16 9.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400ZM8 19.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400Z',
  brief: 'M3.500 6h17v12.500h-17ZM3.500 6.500l8.500 7 8.500-7', info: 'M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17ZM12 11v5.500M12 7.500v.500', schloss: 'M6 11h12v9.500H6ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3', strich: 'M4 6v12M7 6v12M10 6v12M12.500 6v12M16 6v12M20 6v12',
  kompass: 'M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17ZM15.800 8.200l-2.300 5.300-5.300 2.300 2.300-5.300Z',
  schuh: 'M4 8.500l5 4.500 5.500 1.500c3 .800 5.500 1.500 5.500 4H4Z',
} as const;
export type IconName = keyof typeof PATHS;
export const Icon = ({ n, s = 24 }: { n: IconName; s?: number }) => (
  <svg class="icon" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={PATHS[n]} /></svg>
);

type BtnProps = { art?: 'licht' | 'still' | 'leise' | 'gefahr'; icon?: IconName; onClick: () => void; children?: ComponentChildren; sub?: string; disabled?: boolean; label?: string; klein?: boolean };
export const Btn = ({ art = 'still', icon, onClick, children, sub, disabled, label, klein }: BtnProps) => (
  <button type="button" class={`btn ${art}${klein ? ' klein' : ''}${children ? '' : ' nur-icon'}${sub ? ' zwei' : ''}`} onClick={onClick} disabled={disabled} aria-label={label}>{icon && <Icon n={icon} s={klein ? 18 : 21} />}{sub ? <span>{children}<small>{sub}</small></span> : children}</button>
);

export const Row = ({ icon, title, sub, value, onClick, right }: { icon?: IconName; title: ComponentChildren; sub?: ComponentChildren; value?: ComponentChildren; onClick?: () => void; right?: ComponentChildren }) => {
  const inner = <>{icon && <Icon n={icon} s={22} />}<span class="zt"><b>{title}</b>{sub && <small>{sub}</small>}</span>{value != null && <span class="zw">{value}</span>}{right}{onClick && !right && <Icon n="weiter" s={18} />}</>;
  return onClick ? <button type="button" class="zeile" onClick={onClick}>{inner}</button> : <div class="zeile">{inner}</div>;
};

export const Platte = ({ title, side, children, klasse = '' }: { title?: ComponentChildren; side?: ComponentChildren; children: ComponentChildren; klasse?: string }) => (
  <section class={`platte ${klasse}`}>{title && <header><h2>{title}</h2>{side && <span class="seite">{side}</span>}</header>}{children}</section>
);

export const Switch = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} class="schalter" onClick={() => set(!on)}><i /></button>
);
export const RowSwitch = ({ title, sub, on, set }: { title: string; sub?: string; on: boolean; set: (v: boolean) => void }) => (
  <Row title={title} sub={sub} right={<Switch on={on} set={set} label={title} />} />
);

/** Auswahl in einer Reihe. Ein dritter Text steht klein darunter, `breit` bekommt eine eigene Zeile. */
export function Chips<T extends string | number>({ list, value, set, label, breit }: { list: readonly (readonly [T, string, string?])[]; value: T | null; set: (v: T) => void; label: string; breit?: T }) {
  return <div class={`chips${list.some((x) => x[2]) ? ' zwei' : ''}`} role="radiogroup" aria-label={label}>{list.map(([v, t, sub]) => <button type="button" role="radio" aria-checked={v === value} key={String(v)} class={v === breit ? 'ganz' : undefined} onClick={() => set(v)}>{t}{sub && <small>{sub}</small>}</button>)}</div>;
}
export const Days = ({ value, set }: { value: number[]; set: (v: number[]) => void }) => (
  <div class="chips tage">{[1, 2, 3, 4, 5, 6, 0].map((d) => <button type="button" aria-pressed={value.includes(d)} key={d} onClick={() => set(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort())}>{['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d]}</button>)}</div>
);

export const Field = ({ label, children, hint }: { label: string; children: ComponentChildren; hint?: ComponentChildren }) => (
  <label class="feld"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
);
/** Wie Field, aber für Reihen aus Knöpfen. Ein <label> würde beim Tippen auf die Überschrift den ersten Knopf drücken. */
export const Gruppe = ({ label, children, hint }: { label: string; children: ComponentChildren; hint?: ComponentChildren }) => (
  <div class="feld" role="group" aria-label={label}><span aria-hidden="true">{label}</span>{children}{hint && <small>{hint}</small>}</div>
);
export const Time = ({ label, value, set, hint }: { label: string; value: string; set: (v: string) => void; hint?: string }) => (
  <Field label={label} hint={hint}><input type="time" value={value} onChange={(e) => { const v = e.currentTarget.value; if (v) set(v); }} /></Field>
);

/** Zahl mit Komma oder Punkt. Meldet null, solange nichts Sinnvolles dasteht. */
export function Num({ label, value, set, unit, hint, auto }: { label: string; value: number | null | undefined; set: (v: number | null) => void; unit?: string; hint?: ComponentChildren; auto?: boolean }) {
  const show = (v: number | null | undefined) => (v == null ? '' : String(v).replace('.', ','));
  const [t, setT] = useState(show(value));
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (parse(t) !== (value ?? null)) setT(show(value)); }, [value]);
  useEffect(() => { if (auto) ref.current?.focus(); }, []);
  return <Field label={label} hint={hint}><span class="mit-einheit"><input ref={ref} type="text" inputMode="decimal" value={t} placeholder="–" onInput={(e) => { const v = e.currentTarget.value; setT(v); set(parse(v)); }} />{unit && <i>{unit}</i>}</span></Field>;
}
const parse = (t: string): number | null => { const n = parseFloat(t.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

export function Sheet({ title, children, voll }: { title: string; children: ComponentChildren; voll?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // Ein Feld mit eigenem Fokus (z. B. Gewicht) behält ihn.
    if (!ref.current?.contains(before)) ref.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', key);
    document.documentElement.classList.add('gesperrt');
    return () => { removeEventListener('keydown', key); document.documentElement.classList.remove('gesperrt'); };
  }, []);
  // Runterziehen schließt
  const y0 = useRef<number | null>(null);
  const drag = {
    onPointerDown: (e: PointerEvent) => { y0.current = e.clientY; },
    onPointerMove: (e: PointerEvent) => { if (y0.current != null && ref.current) ref.current.style.transform = `translateY(${Math.max(0, e.clientY - y0.current)}px)`; },
    onPointerUp: (e: PointerEvent) => { const d = y0.current == null ? 0 : e.clientY - y0.current; y0.current = null; if (ref.current) ref.current.style.transform = ''; if (d > 90) close(); },
    onPointerCancel: () => { y0.current = null; if (ref.current) ref.current.style.transform = ''; },
  };
  return <div class="dunkel-hinten" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class={`blatt${voll ? ' voll' : ''}`} ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
      <header {...drag}><h2>{title}</h2><button type="button" class="btn leise nur-icon" onClick={close} onPointerDown={(e) => e.stopPropagation()} aria-label="Schließen"><Icon n="zu" /></button></header>
      <div class="inhalt">{children}</div>
    </div>
  </div>;
}

export function Meldung() {
  const t = toast.value;
  return <div class="meldung-platz" role="status" aria-live="polite">{t && <div class="meldung" key={t.id}><span>{t.text}</span>{t.undo && <button type="button" onClick={t.undo}>Zurück</button>}</div>}</div>;
}
