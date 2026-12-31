// Zeichnet das Foto mit WebGL2: fertige Bilder, dazwischen Überblendung, dazu alles, was sich bewegt:
// Fenster, Mond, Sterne, Wasser, Wind, Nebel, Regen, Schnee. Kennt keine Gesundheitsdaten, nur "so viele
// Fenster sind an" und eine Stimmung aus core/stimmung.ts.
import { FRAG, FRAG_LICHT, FRAG_MILCH, FRAG_STERN, VERT, VERT_LICHT, VERT_STERN } from './bild.glsl';
import type { Album, Stimmung } from '../core/stimmung';
import type { Wahl } from '../core/jahr';
import { PLAETZE, raketen } from '../core/silvester';
import { blickmatrix } from '../core/sterne';
import type { Sterne } from '../core/sterne';

type Rechteck = [number, number, number, number];
/** Alle Bilder zeigen dieselben Häuser am selben Ort. Orte in Pixeln der gemeinsamen Vorlage: links, oben, Breite, Höhe. */
export interface Paket extends Album {
  v: number; mitte: number; achse: number; ufer: number; einheit: number;
  /** Ausschnitt fürs Handy: Mitte und Breite, Oberkante der Bühne, dazu ihre Höhe bei 419 Breite */
  blick: { x: number; b: number; oben: number; hoch: number };
  land: Rechteck; himmel: Rechteck; maske: { datei: string; lage: Rechteck }; licht: Rechteck;
  /** x0, y0, x1, y1; Reihenfolge = Reihenfolge des Angehens */
  fenster: Rechteck[]; nachbarn: Rechteck[]; mond: [number, number][];
}
export interface Zustand { an: number; st: Stimmung; tag: Date; mond: { t: number; hell: number } | null; wach: number; zeit: number; /** Nach einem kleinen Sieg läuft einmal Licht durch alle Fenster, 0 bis 1 */ welle?: number }
export interface Blick { x: number; oben: number; b: number }

const rnd = (i: number) => { let x = Math.imul(i ^ 0x5bd1e995, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
/** Wohnlicht: meist Glühbirne, manchmal Neonröhre in der Küche, selten ein Fernseher. */
function lampe(i: number): [number, number, number, number, number] {
  const r = rnd(i * 7 + 3), s = 0.42 + 1.05 * rnd(i * 11 + 1) ** 1.35;
  if (r < 0.46) return [1, 0.47, 0.13, 1.15 * s, 0]; if (r < 0.76) return [1, 0.58, 0.22, 1.1 * s, 0]; if (r < 0.91) return [1, 0.74, 0.42, 1.05 * s, 0];
  return r < 0.955 ? [0.70, 0.90, 1, 0.8 * s, 0] : [0.36, 0.58, 1, 0.75 * s, 1];
}

/** Kachelbares Wolkenrauschen, 256², drei Kanäle. */
function rauschen(n = 256): Uint8Array {
  const grad = (s: number) => { const g = new Float32Array(64 * 64 * 2); for (let i = 0; i < 4096; i++) { const a = rnd(i * 3 + s) * Math.PI * 2; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); } return g; };
  const out = new Uint8Array(n * n * 4), sets = [grad(1), grad(50021), grad(90007)], fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const perlin = (g: Float32Array, x: number, y: number, per: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = fade(xf), v = fade(yf);
    const d = (cx: number, cy: number) => { const k = (((yi + cy) % per) * 64 + ((xi + cx) % per)) * 2; return g[k]! * (xf - cx) + g[k + 1]! * (yf - cy); };
    const a = d(0, 0) + u * (d(1, 0) - d(0, 0)), b = d(0, 1) + u * (d(1, 1) - d(0, 1)); return a + v * (b - a);
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 3; c++) {
    let s = 0, am = 0.5, f = 4; for (let o = 0; o < 5; o++) { s += am * perlin(sets[c]!, (x / n) * f, (y / n) * f, f); am *= 0.55; f *= 2; }
    out[(y * n + x) * 4 + c] = Math.max(0, Math.min(255, 127.5 + s * 235)); out[(y * n + x) * 4 + 3] = 255;
  }
  return out;
}

/** Blick nach Süden: Höhe der Bildmitte in Grad, Höhe des Horizonts im Bild, Bildpixel je Grad */
const HOCH = 32, HORIZONT = 1500, GRAD = 30;
/** So viele Bilder bleiben auf dem Grafikchip, damit beim Schieben durch den Tag nichts nachlädt. Eines braucht rund 17 MB. */
const PLATZ = 6;

export class Maler {
  private gl: WebGL2RenderingContext; private haupt: WebGLProgram; private licht: WebGLProgram;
  private u = new Map<string, WebGLUniformLocation | null>(); private tex: Record<string, WebGLTexture> = {}; private lager = new Map<string, { t: WebGLTexture; b: number }>();
  private fbo: WebGLFramebuffer; private quad: WebGLBuffer; private inst: WebGLBuffer; private vaoH: WebGLVertexArrayObject; private vaoL: WebGLVertexArrayObject;
  private E = { w: 1024, h: 512 };
  /** Sternenhimmel: eigene Fläche, nur nachts gebraucht und erst dann angelegt */
  private S: { f: WebGLFramebuffer; t: WebGLTexture; w: number; h: number; stern: WebGLProgram; milch: WebGLProgram; vs: WebGLVertexArrayObject; vm: WebGLVertexArrayObject; n: number; at: number; hdr: boolean } | null = null; private leer: WebGLTexture;

  private links: number; private weit: number; // linke Kante aller Fenster und wie weit sie reichen
  constructor(readonly canvas: HTMLCanvasElement, readonly p: Paket) {
    this.links = Math.min(...p.fenster.map((r) => r[0]!)); this.weit = Math.max(1, Math.max(...p.fenster.map((r) => r[0]!)) - this.links);
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 fehlt'); this.gl = gl;
    this.haupt = this.prog(VERT, FRAG); this.licht = this.prog(VERT_LICHT, FRAG_LICHT);
    this.quad = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.vaoH = gl.createVertexArray()!; gl.bindVertexArray(this.vaoH); this.attr(this.haupt, 'p', 2, 0, 0, 0);
    this.inst = gl.createBuffer()!; this.vaoL = gl.createVertexArray()!; gl.bindVertexArray(this.vaoL); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); this.attr(this.licht, 'p', 2, 0, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); this.attr(this.licht, 'ort', 4, 40, 0, 1); this.attr(this.licht, 'farbe', 4, 40, 16, 1); this.attr(this.licht, 'art', 2, 40, 32, 1); gl.bindVertexArray(null);
    const n = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, n); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, rauschen()); gl.generateMipmap(gl.TEXTURE_2D); this.par(gl.REPEAT); this.tex.N = n;
    this.leer = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.leer); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    this.E.h = Math.round(this.E.w * p.licht[3] / p.licht[2]);
    const e = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, e); const half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, this.E.w, this.E.h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.E.w, this.E.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.par(gl.CLAMP_TO_EDGE); this.tex.E = e; this.fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, e, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Dateien, die diese Auswahl braucht */
  dateien(w: Wahl): string[] { const a = this.p.bilder[w.a]!, b = this.p.bilder[w.b]!; return [...new Set([this.p.maske.datei, a.datei, a.himmel, b.datei, b.himmel])]; }
  hat(name: string) { return this.lager.has(name); }
  lege(name: string, s: ImageBitmap) { if (!this.lager.has(name)) this.lager.set(name, { t: this.bild(s), b: s.width }); }
  /** Was am längsten nicht zu sehen war, fliegt zuerst raus. */
  raeume(w: Wahl) { const jetzt = this.dateien(w); for (const [n, x] of this.lager) { if (this.lager.size <= PLATZ * 2 + 1) return; if (!jetzt.includes(n)) { this.gl.deleteTexture(x.t); this.lager.delete(n); } } }
  bereit(w: Wahl) { return this.dateien(w).every((n) => this.lager.has(n)); }
  /** Wartet, bis das Bild wirklich gezeichnet ist */
  fertig() { this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4)); }
  frei() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }

  sterne(d: Sterne, w = 1428) {
    if (this.S) return; const gl = this.gl, hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'), h = Math.round(w * this.p.himmel[3] / this.p.himmel[2]);
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); if (hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.par(gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const stern = this.prog(VERT_STERN, FRAG_STERN), milch = this.prog(VERT, FRAG_MILCH), vm = gl.createVertexArray()!, vs = gl.createVertexArray()!;
    gl.bindVertexArray(vm); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); this.attr(milch, 'p', 2, 0, 0, 0); gl.bindVertexArray(vs); this.attr(stern, 'p', 2, 0, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d.daten, gl.STATIC_DRAW); this.attr(stern, 'richt', 3, 20, 0, 1); this.attr(stern, 'mf', 2, 20, 12, 1); gl.bindVertexArray(null);
    this.S = { f, t, w, h, stern, milch, vs, vm, n: d.n, at: -1e15, hdr };
  }
  /** Zeichnet den Himmel für diese Uhrzeit neu, wenn er sich um mehr als eine Minute gedreht hat. Dazwischen zieht er nur zur Seite. */
  private drehe(tag: Date): number {
    const S = this.S!, gl = this.gl, p = this.p, t = tag.getTime(); if (Math.abs(t - S.at) > 60_000) {
      S.at = t; const M = blickmatrix(tag, HOCH), zen = [0, 1, 2].map((i) => M[3 + i]! * Math.cos(HOCH * Math.PI / 180) + M[6 + i]! * Math.sin(HOCH * Math.PI / 180)), bl = [p.mitte, HORIZONT - HOCH * GRAD, GRAD];
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.f); gl.viewport(0, 0, S.w, S.h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (const [pr, vao, n] of [[S.milch, S.vm, 0], [S.stern, S.vs, S.n]] as const) {
        const u = (x: string) => gl.getUniformLocation(pr, x); gl.useProgram(pr); gl.bindVertexArray(vao); gl.uniformMatrix3fv(u('uM'), false, M); gl.uniform4fv(u('uH'), p.himmel); gl.uniform3fv(u('uS'), bl); gl.uniform3fv(u('uZ'), zen); gl.uniform2f(u('uR'), S.w, S.h);
        if (n) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); else gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    return (t - S.at) / 1000 * GRAD * 15 / 3600 * 0.9;
  }

  private prog(v: string, f: string): WebGLProgram {
    const gl = this.gl, pr = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(pr, sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh) ?? 'Shader'); }
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(pr) ?? 'Programm'); return pr;
  }
  private attr(pr: WebGLProgram, name: string, size: number, stride: number, off: number, div: number) { const gl = this.gl, l = gl.getAttribLocation(pr, name); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(l, div); }
  private par(wrap: number) { const gl = this.gl; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  private bild(s: TexImageSource): WebGLTexture { const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, s); gl.generateMipmap(gl.TEXTURE_2D); this.par(gl.CLAMP_TO_EDGE); return t; }
  private loc(pr: WebGLProgram, n: string) { const k = (pr === this.haupt ? 'h' : 'l') + n; let l = this.u.get(k); if (l === undefined) { l = this.gl.getUniformLocation(pr, n); this.u.set(k, l); } return l; }

  zeichne(z: Zustand, b: Blick) {
    const gl = this.gl, p = this.p, s = z.st, w = s.wahl; if (gl.isContextLost() || !this.bereit(w)) return;
    const A = p.bilder[w.a]!, B = p.bilder[w.b]!, T = (n: string) => { const x = this.lager.get(n)!; if (n !== p.maske.datei) { this.lager.delete(n); this.lager.set(n, x); } return x; }, la = T(A.datei), hi = T(A.himmel);
    const tex = { tA: la.t, tB: T(B.datei).t, tC: hi.t, tD: T(B.himmel).t, tM: T(p.maske.datei).t, tE: this.tex.E!, tN: this.tex.N!, tS: this.S?.t ?? this.leer };
    const zug = this.S && s.sterne > 0.01 ? this.drehe(z.tag) : 0;
    // 1. Lichter. Hinter Laub bleibt von einem Fenster nur ein Schimmer.
    const L: number[] = [], add = (r: readonly number[], f: readonly [number, number, number, number, number], k: number, i: number) => L.push(r[0]!, r[1]!, r[2]!, r[3]!, f[0], f[1], f[2], f[3] * k, f[4], rnd(i * 5 + 2)), frei = (x: string, i: number) => Number(x[i] ?? 9) / 9;
    const licht = (i: number) => { const f = lampe(i); if (f[2] >= f[0]) f[3] *= 0.2 + 0.8 * s.dunkel; return f; }; // Fernseher sieht man tagsüber kaum
    // Am Tag ist die Welle ein Sonnenreflex, sonst sähe man sie auf der hellen Wand kaum.
    const W0 = z.welle, sonne = 1 - s.dunkel, kamm = (r: readonly number[]) => (W0 == null ? 0 : Math.exp(-((((r[0]! - this.links) / this.weit + 0.10 * Math.sin(r[1]! * 0.02) + 0.18 - W0 * 1.36) / 0.10) ** 2)));
    for (let i = 0; i < (W0 == null ? Math.min(z.an, p.fenster.length) : p.fenster.length); i++) { const c = kamm(p.fenster[i]!), an = i < z.an; if (an || c > 0.03) add(p.fenster[i]!, licht(i), (frei(A.frei, i) * (1 - w.mix) + frei(B.frei, i) * w.mix) * (an ? 1 + 1.4 * c : 1.1 * c), i); if (c > 0.03 && sonne > 0.02) add(p.fenster[i]!, [1, 0.80, 0.46, 4.2 * sonne, 0], (frei(A.frei, i) * (1 - w.mix) + frei(B.frei, i) * w.mix) * c, i); }
    p.nachbarn.forEach((r, i) => { if (rnd(i * 41 + 9) < z.wach) add(r, licht(i + 5000), 0.62, i + 5000); });
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.E.w, this.E.h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    if (L.length) {
      gl.useProgram(this.licht); gl.bindVertexArray(this.vaoL); gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(L), gl.DYNAMIC_DRAW);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.tM); gl.uniform1i(this.loc(this.licht, 'tM'), 0); gl.uniform4fv(this.loc(this.licht, 'uQ'), p.maske.lage); gl.uniform4fv(this.loc(this.licht, 'uF'), p.licht); gl.uniform1f(this.loc(this.licht, 'uT'), z.zeit);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, L.length / 10); gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tex.tE); gl.generateMipmap(gl.TEXTURE_2D);
    // 2. Bild
    const H = this.haupt, W = this.canvas.width, hh = this.canvas.height, je = b.b / W, stufe = (breit: number, r: Rechteck) => Math.max(0, Math.log2(je * breit / r[2]) - 0.25); gl.viewport(0, 0, W, hh); gl.useProgram(H); gl.bindVertexArray(this.vaoH);
    (Object.keys(tex) as (keyof typeof tex)[]).forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[n]); gl.uniform1i(this.loc(H, n), i); });
    const f1 = (n: string, x: number) => gl.uniform1f(this.loc(H, n), x), f2 = (n: string, x: number, y: number) => gl.uniform2f(this.loc(H, n), x, y), f3 = (n: string, x: readonly number[]) => gl.uniform3f(this.loc(H, n), x[0]!, x[1]!, x[2]!), f4 = (n: string, x: readonly number[]) => gl.uniform4f(this.loc(H, n), x[0]!, x[1]!, x[2]!, x[3]!);
    f4('uP', p.land); f4('uH', p.himmel); f4('uQ', p.maske.lage); f4('uF', p.licht); f4('uA', [p.mitte, p.achse, p.ufer, p.einheit]); f3('uC', [b.x - b.b / 2, b.oben, je]); f2('uR', W, hh); f2('uLod', stufe(la.b, p.land), stufe(hi.b, p.himmel));
    f1('uT', z.zeit); f1('uMix', w.mix); f1('uNacht', s.dunkel); f3('uMid', s.mitte); f3('uLow', s.unten); f4('uW', [s.nebel, s.regen, s.schnee, s.wind]); f4('uSt', [this.S ? s.sterne : 0, zug, s.schnuppen, s.moewen]); f2('uTeil', s.teile, s.menge); f2('uFen', s.fenster, s.glanz);
    // Raketen: was gerade platzt, wirft für einen Moment farbiges Licht auf die Häuser
    const R = raketen(z.zeit, s.feuer), Fa = new Float32Array(PLAETZE * 4), Fb = new Float32Array(PLAETZE * 4), Fl = [0, 0, 0]; R.forEach((x, i) => { Fa.set([x.x, x.y, x.t, x.r], i * 4); Fb.set([...x.farbe, x.z], i * 4); const h = x.t < 0 ? 0 : x.r * 4.2 * Math.exp(-x.t * 2.6); x.farbe.forEach((c, k) => { Fl[k]! += c * h; }); });
    gl.uniform1i(this.loc(H, 'uFn'), R.length); f3('uFl', Fl); if (R.length) { gl.uniform4fv(this.loc(H, 'uFa'), Fa); gl.uniform4fv(this.loc(H, 'uFb'), Fb); }
    f1('uKorn', 0.020 + 0.012 * s.dunkel);
    const mo = z.mond ? this.bahn(z.mond.t) : [0, -9999]; f4('uMo', [mo[0]!, mo[1]!, z.mond ? Math.max(0.06, z.mond.t) : 0, z.mond ? z.mond.hell : 0]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Ort des Mondes auf seiner Bahn, t von 0 (geht auf) bis 1 (steht oben) */
  bahn(t: number): [number, number] { const [a, b, c, d] = this.p.mond as [[number, number], [number, number], [number, number], [number, number]], u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const; return [0, 1].map((i) => k[0] * a[i]! + k[1] * b[i]! + k[2] * c[i]! + k[3] * d[i]!) as [number, number]; }
}
