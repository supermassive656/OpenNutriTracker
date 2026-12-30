// McGill Big 3: drei Halteübungen für den Rumpf, je 10 Sekunden, Wiederholungen 4, 3, 2.
export const BIG3 = [
  { name: 'Curl-up', how: 'Ein Bein angewinkelt, Hände unter dem Kreuz, nur Kopf und Schultern anheben.', sides: ['links', 'rechts'] },
  { name: 'Seitstütz', how: 'Auf dem Unterarm, Knie oder Füße am Boden, Hüfte hoch.', sides: ['links', 'rechts'] },
  { name: 'Bird Dog', how: 'Vierfüßlerstand, ein Arm und das Bein gegenüber lang. Rücken bleibt still.', sides: ['links', 'rechts'] },
] as const;
export interface Bit { ex: number; side: string; what: string; sec: number; rest: boolean }

export function plan3(hold = 10, sets = [4, 3, 2]): Bit[] {
  const out: Bit[] = [{ ex: 0, side: '', what: 'Bereit machen', sec: 8, rest: true }];
  BIG3.forEach((b, ex) => sets.forEach((n, si) => {
    b.sides.forEach((side, k) => {
      // Der Curl-up wechselt nur das Bein: halbe Wiederholungen je Seite.
      const reps = ex === 0 ? (k === 0 ? Math.ceil(n / 2) : Math.floor(n / 2)) : n;
      for (let r = 0; r < reps; r++) { out.push({ ex, side, what: b.name, sec: hold, rest: false }); out.push({ ex, side, what: '', sec: 2, rest: true }); }
    });
    const last = out[out.length - 1]!; last.sec = si === sets.length - 1 ? 12 : 6;
  }));
  out.pop();
  return out;
}

/** Strichfiguren, damit man nichts lesen muss. */
export function Figur({ i, s, mirror }: { i: number; s: number; mirror?: boolean }) {
  const body = [
    <><circle cx="20" cy="45" r="7.5" /><path d="M28 51 44 61H72L87 37 99 61M72 61H114" /></>,
    <><circle cx="25" cy="21" r="7.5" /><path d="M36 30 112 61M36 30V61H20M36 30 50 8" /></>,
    <><circle cx="33" cy="17" r="7.5" /><path d="M48 32H80M48 32V61M48 32H12M80 32V61H94M80 32 116 27" /></>,
  ][i];
  return <svg width={s} height={s * 0.62} viewBox="0 0 120 74" fill="none" stroke="currentColor" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style={mirror ? 'transform:scaleX(-1)' : ''}>
    <path d="M6 67h108" stroke="var(--rand)" stroke-width="2.5" />{body}
  </svg>;
}
