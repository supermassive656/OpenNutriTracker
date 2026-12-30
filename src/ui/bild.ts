// Zeichnet das Foto mit WebGL2: Platte + Masken + Lichter. Kennt keine Gesundheitsdaten,
// nur "so viele Fenster sind an" und eine Stimmung (Licht und Wetter) aus core/stimmung.ts.
import { FRAG, FRAG_LICHT, VERT, VERT_LICHT } from './bild.glsl';
import type { Stimmung } from '../core/stimmung';
import type { Jahr, Saison, Wahl } from '../core/jahr';

/** Ein Paket beschreibt ein Hauptbild: wo die Platten liegen, wo die Fenster sind. Orte in Pixeln des Hauptbilds. */
export interface Paket {
  v: number; mitte: number; achse: number; ufer: number; einheit: number;
  /** Ausschnitt fürs Handy: Mitte und Breite, Oberkante der Bühne, dazu ihre Höhe bei 419 Breite */
  blick: { x: number; b: number; oben: number; hoch: number };
  platte: Rechteck; maske: Rechteck; licht: Rechteck;
  platten: Saison[]; jahr: Jahr; laternenlicht: string;
  /** x0, y0, x1, y1; Reihenfolge = Reihenfolge des Angehens */
  fenster: Rechteck[]; nachbarn: Rechteck[];
  laternen: [number, number, number][]; mond: [number, number][];
}
type Rechteck = [number, number, number, number];
export interface Zustand { an: number; st: Stimmung; mond: { t: number; hell: number } | null; wach: number; wahl: Wahl; zeit: number }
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

export class Maler {
  private gl: WebGL2RenderingContext; private haupt: WebGLProgram; private licht: WebGLProgram;
  private u = new Map<string, WebGLUniformLocation | null>(); private tex: Record<string, WebGLTexture> = {}; private lager = new Map<string, WebGLTexture>();
  private fbo: WebGLFramebuffer; private quad: WebGLBuffer; private inst: WebGLBuffer; private vaoH: WebGLVertexArrayObject; private vaoL: WebGLVertexArrayObject;
  private E = { w: 1024, h: 512 }; 

  constructor(readonly canvas: HTMLCanvasElement, readonly p: Paket) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 fehlt'); this.gl = gl;
    this.haupt = this.prog(VERT, FRAG); this.licht = this.prog(VERT_LICHT, FRAG_LICHT);
    this.quad = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.vaoH = gl.createVertexArray()!; gl.bindVertexArray(this.vaoH); this.attr(this.haupt, 'p', 2, 0, 0, 0);
    this.inst = gl.createBuffer()!; this.vaoL = gl.createVertexArray()!; gl.bindVertexArray(this.vaoL); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); this.attr(this.licht, 'p', 2, 0, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); this.attr(this.licht, 'ort', 4, 40, 0, 1); this.attr(this.licht, 'farbe', 4, 40, 16, 1); this.attr(this.licht, 'art', 2, 40, 32, 1); gl.bindVertexArray(null);
    const n = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, n); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, rauschen()); gl.generateMipmap(gl.TEXTURE_2D); this.par(gl.REPEAT); this.tex.N = n;
    this.E.h = Math.round(this.E.w * p.licht[3] / p.licht[2]);
    const e = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, e); const half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, this.E.w, this.E.h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.E.w, this.E.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.par(gl.CLAMP_TO_EDGE); this.tex.E = e; this.fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, e, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Legt Bilder ab. Was nicht mehr gebraucht wird, fliegt raus: Ein Bild belegt auf dem Grafikchip rund 15 MB. */
  hat(name: string) { return this.lager.has(name); }
  lege(name: string, b: TexImageSource) { if (!this.lager.has(name)) this.lager.set(name, this.bild(b)); }
  nur(namen: string[]) { for (const [n, t] of this.lager) if (!namen.includes(n)) { this.gl.deleteTexture(t); this.lager.delete(n); } }
  bereit(w: Wahl) { return [w.a.datei, w.a.maske, w.b.datei, w.b.maske, this.p.laternenlicht].every((n) => this.lager.has(n)); }
  frei() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  get verloren() { return this.gl.isContextLost(); }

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
    const gl = this.gl, p = this.p, s = z.st, w = z.wahl; if (gl.isContextLost() || !this.bereit(w)) return;
    const T = (n: string) => this.lager.get(n)!, ganzNacht = w.eigen[1] * w.mix + w.eigen[0] * (1 - w.mix); Object.assign(this.tex, { A: T(w.a.datei), M: T(w.a.maske), B: T(w.b.datei), O: T(w.b.maske), L: T(p.laternenlicht) });
    // 1. Lichter
    const L: number[] = [], add = (r: readonly number[], f: readonly [number, number, number, number, number], k: number, i: number) => L.push(r[0]!, r[1]!, r[2]!, r[3]!, f[0], f[1], f[2], f[3] * k, f[4], rnd(i * 5 + 2));
    for (let i = 0; i < Math.min(z.an, p.fenster.length); i++) add(p.fenster[i]!, lampe(i), 1, i);
    p.nachbarn.forEach((r, i) => { if (rnd(i * 41 + 9) < z.wach) add(r, lampe(i + 5000), 0.62, i + 5000); });
    const lk = s.lampen * (w.lampen[0] * (1 - w.mix) + w.lampen[1] * w.mix), r = p.einheit * 0.015; if (lk > 0.01) p.laternen.forEach(([x, y, k], i) => add([x - r, y - r, x + r, y + r], [1, 0.52, 0.17, 1.15 * k * lk, 2], 1, i));
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.E.w, this.E.h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    if (L.length) {
      gl.useProgram(this.licht); gl.bindVertexArray(this.vaoL); gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(L), gl.DYNAMIC_DRAW);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.M!); gl.uniform1i(this.loc(this.licht, 'tM'), 0); gl.uniform4fv(this.loc(this.licht, 'uQ'), p.maske); gl.uniform4fv(this.loc(this.licht, 'uF'), p.licht); gl.uniform1f(this.loc(this.licht, 'uT'), z.zeit);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, L.length / 10); gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.tex.E!); gl.generateMipmap(gl.TEXTURE_2D);
    // 2. Bild
    const H = this.haupt, W = this.canvas.width, hh = this.canvas.height; gl.viewport(0, 0, W, hh); gl.useProgram(H); gl.bindVertexArray(this.vaoH);
    ([['tA', 'A'], ['tB', 'B'], ['tM', 'M'], ['tE', 'E'], ['tN', 'N'], ['tL', 'L'], ['tO', 'O']] as const).forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[t]!); gl.uniform1i(this.loc(H, n), i); });
    const f1 = (n: string, a: number) => gl.uniform1f(this.loc(H, n), a), f2 = (n: string, a: number, c: number) => gl.uniform2f(this.loc(H, n), a, c), f3 = (n: string, a: readonly number[]) => gl.uniform3f(this.loc(H, n), a[0]!, a[1]!, a[2]!), f4 = (n: string, a: readonly number[]) => gl.uniform4f(this.loc(H, n), a[0]!, a[1]!, a[2]!, a[3]!);
    f4('uP', p.platte); f4('uQ', p.maske); f4('uF', p.licht); f4('uA', [p.mitte, p.achse, p.ufer, p.einheit]); f3('uC', [b.x - b.b / 2, b.oben, b.b / W]); f2('uR', W, hh); f1('uT', z.zeit); f1('uMix', w.mix);
    // Der gerechnete Himmel nimmt nachts die Farben des Nachtbilds an, damit oben keine Kante bleibt.
    const nb = w.eigen[1] ? w.b : w.eigen[0] ? w.a : null, misch = (c: readonly number[], k: 0 | 1 | 2) => { const h = nb?.himmel[k], zu = Math.max(s.nebel, s.regen, s.wolken > 0.6 ? s.wolken : 0) * 0.7, m = ganzNacht * (1 - zu); return h ? c.map((v, i) => v * (1 - m) + h[i]! * m) : c; };
    f3('uTop', misch(s.oben, 0)); f3('uMid', misch(s.mitte, 1)); f3('uLow', misch(s.unten, 2));
    const v3 = (n: string, x: readonly number[], y: readonly number[]) => gl.uniform3fv(this.loc(H, n), [x[0]!, x[1]!, x[2]!, y[0]!, y[1]!, y[2]!]), dunkler = 1 - 0.28 * Math.max(s.regen, s.nebel * 0.6);
    v3('uPt', w.a.himmel[0]!, w.b.himmel[0]!); v3('uPl', w.a.himmel.at(-1)!, w.b.himmel.at(-1)!); f2('uEig', w.eigen[0], w.eigen[1]);
    const amb = (e: number) => (e ? [dunkler, dunkler, dunkler] : s.land), lp = (l: number) => (l ? s.lampe : [0, 0, 0]); v3('uAmb', amb(w.eigen[0]), amb(w.eigen[1])); v3('uLamp', lp(w.lampen[0]), lp(w.lampen[1])); f3('uGlow', s.schein);
    const mo = z.mond ? this.bahn(z.mond.t) : [0, -9999]; f4('uMo', [mo[0]!, mo[1]!, z.mond ? Math.max(0.06, z.mond.t) : 0, z.mond ? z.mond.hell : 0]);
    f4('uW1', [s.wolken, s.nebel, s.regen, s.schnee]); f4('uW2', [s.wind, s.sterne, s.nass, s.dunst]); f3('uCl', s.wolkeHell); f3('uCd', s.wolkeDunkel); f4('uS', s.sonne); f2('uFen', s.fenster, s.glanz); f1('uGrain', s.korn); f1('uBlitz', s.blitz); f1('uLook', s.look);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Ort des Mondes auf seiner Bahn, t von 0 (geht auf) bis 1 (steht oben) */
  bahn(t: number): [number, number] { const [a, b, c, d] = this.p.mond as [[number, number], [number, number], [number, number], [number, number]], u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const; return [0, 1].map((i) => k[0] * a[i]! + k[1] * b[i]! + k[2] * c[i]! + k[3] * d[i]!) as [number, number]; }
}
