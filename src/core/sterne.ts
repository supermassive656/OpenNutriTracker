// Der echte Sternenhimmel über dem Haus: Blick nach Süden, 50° Nord, zur wirklichen Uhrzeit. Im Winter steht
// abends Orion über den Dächern, im Sommer steigt dort die Milchstraße auf. Reine Rechnung, gezeichnet wird in ui/bild.ts.
const R = Math.PI / 180;

/** Sternzeit am Ort in Grad. Die Länge kommt wie beim Sonnenstand aus der Zeitzone. */
export function sternzeit(d: Date, lon = -new Date(d.getFullYear(), 0, 1).getTimezoneOffset() / 4 - 5): number {
  const t = d.getTime() / 864e5 + 2440587.5 - 2451545; return (((280.46061837 + 360.98564736629 * t + lon) % 360) + 360) % 360;
}

/** Drehmatrix (zeilenweise): Himmelsrichtung im Äquatorsystem -> rechts (Westen), oben, vorn (Süden, um `hoch` Grad angehoben). */
export function blickmatrix(d: Date, hoch: number, lat = 50, lon?: number): number[] {
  const t = sternzeit(d, lon) * R, s = Math.sin(lat * R), c = Math.cos(lat * R), ch = Math.cos(hoch * R), sh = Math.sin(hoch * R), x = [Math.cos(t), Math.sin(t), 0];
  const rechts = [Math.sin(t), -Math.cos(t), 0], vor = [s * x[0]!, s * x[1]!, -c], auf = [c * x[0]!, c * x[1]!, s];
  return [...rechts, ...auf.map((v, i) => ch * v - sh * vor[i]!), ...vor.map((v, i) => ch * v + sh * auf[i]!)];
}

/** Richtung -> Ort im Bild in Grad vom Blickpunkt (stereografisch). null, wenn es hinter dem Betrachter liegt. */
export function ort(m: number[], ra: number, de: number): [x: number, y: number] | null {
  const e = [Math.cos(de * R) * Math.cos(ra * R), Math.cos(de * R) * Math.sin(ra * R), Math.sin(de * R)], z = (i: number) => m[i]! * e[0]! + m[i + 1]! * e[1]! + m[i + 2]! * e[2]!, f = z(6);
  return f < -0.5 ? null : [z(0) * 2 / (1 + f) / R, z(3) * 2 / (1 + f) / R];
}

export interface Sterne { n: number; daten: Float32Array } // je Stern: x, y, z (Richtung), Helligkeit in Größenklassen, Farbe B-V
/** Entpackt public/sterne.bin: je 6 Byte Rektaszension, Deklination, Helligkeit, Farbe, die hellsten zuerst. */
export function lies(b: ArrayBuffer): Sterne {
  const v = new DataView(b), n = Math.floor(b.byteLength / 6), o = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) { const a = v.getUint16(i * 6, true) / 65535 * 360 * R, d = v.getInt16(i * 6 + 2, true) / 32767 * 90 * R; o.set([Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d), v.getUint8(i * 6 + 4) / 25 - 2, v.getUint8(i * 6 + 5) / 100 - 0.4], i * 5); }
  return { n, daten: o };
}

/** Sternschnuppen je Minute. In den Nächten der großen Schwärme deutlich mehr. */
export function schnuppen(d: Date): number {
  const t = (d.getMonth() + 1) * 100 + d.getDate() + (d.getHours() < 12 ? -1 : 0), nah = (m: number, b: number) => Math.max(0, 1 - Math.abs(t - m) / b);
  return 0.9 + 9 * Math.max(nah(812, 3), nah(1213, 3), nah(103, 1.5)) + 2 * Math.max(nah(422, 2), nah(1021, 3), nah(1117, 2));
}
