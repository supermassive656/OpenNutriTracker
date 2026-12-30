// Shader für das Foto. Ort p: x = 0 in der Bildmitte, y = 0 am Wasserspiegel, nach oben positiv,
// Einheit 1000 Pixel des Hauptbilds. Gerechnet wird in linearem Licht, erst am Ende wird daraus ein Bild.
export const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

/** Fensterlicht und Laternen: ein Rechteck je Licht, additiv in eine eigene Fläche. */
export const VERT_LICHT = `#version 300 es
precision highp float;
in vec2 p; in vec4 ort; in vec4 farbe; in vec2 art;
uniform vec4 uF; uniform float uT;
out vec2 v; out vec2 b; out vec3 f; flat out vec2 a;
void main() {
  v = p * .5 + .5; a = art;
  float fl = art.x > .5 && art.x < 1.5 ? .74 + .26 * sin(uT * 2.3 + art.y * 40.) * sin(uT * 5.1 + art.y * 90.) + .10 * sin(uT * 13. + art.y * 7.) : 1.;
  f = farbe.rgb * farbe.a * fl; b = mix(ort.xy, ort.zw, v);
  vec2 q = (b - uF.xy) / uF.zw * 2. - 1.; gl_Position = vec4(q.x, q.y, 0., 1.);
}`;
export const FRAG_LICHT = `#version 300 es
precision highp float;
in vec2 v; in vec2 b; in vec3 f; flat in vec2 a;
uniform sampler2D tM; uniform vec4 uQ; out vec4 o;
void main() {
  if (a.x > 1.5) { float d = length(v * 2. - 1.); o = vec4(f * (smoothstep(1., 0., d) * smoothstep(1., 0., d) * .45 + smoothstep(.36, .10, d) * 1.7), 1.); return; }
  float g = texture(tM, (b - uQ.xy) / uQ.zw).b, x = v.x - .5 - (a.y - .5) * .7, r1 = fract(a.y * 13.7), r2 = fract(a.y * 31.3), r3 = fract(a.y * 7.9);
  float l = .50 + .75 * exp(-x * x * 9.) * smoothstep(1.15, .05, v.y);
  if (r1 < .34) l *= mix(.38, 1., smoothstep(-.05, .05, (r2 < .5 ? 1. : -1.) * (v.x - .3 - .4 * r3)));   // Vorhang halb zu
  if (r2 > .78) l *= mix(.30, 1., smoothstep(-.05, .06, v.y - .25 - .35 * r3));                            // Rollo halb unten
  o = vec4(f * g * l, 1.);
}`;

export const FRAG = `#version 300 es
precision highp float;
uniform sampler2D tA, tB, tM, tO, tE, tN, tL;
uniform vec4 uP, uQ, uF;         // Lage von Platte, Maske und Lichtfläche: links, oben, Breite, Höhe (Bildpixel)
uniform vec4 uA;                 // Mitte x, Spiegelachse, Ufer, Bildpixel je Einheit
uniform vec3 uC;                 // Kamera: links, oben (Bildpixel), Bildpixel je Bildpunkt
uniform vec2 uR;
uniform float uT, uMix;
uniform vec3 uTop, uMid, uLow;   // Himmel jetzt
uniform vec3 uPt[2], uPl[2];     // Himmel, wie er auf den beiden Platten zu sehen war
uniform vec3 uAmb[2], uLamp[2];  // Licht auf den beiden Platten
uniform vec2 uEig;               // 1 = Platte bringt ihr Licht und ihren Himmel selbst mit (Nacht)
uniform vec4 uMo;                // Mond: x, y (Bildpixel), Anteil, Helligkeit
uniform vec3 uGlow;
uniform vec4 uW1;                // Wolken, Nebel, Regen, Schneefall
uniform vec4 uW2;                // Wind, Sterne, Nässe, Dunst
uniform vec3 uCl, uCd;           // Wolken: Lichtseite, Schattenseite
uniform vec4 uS;                 // tiefe Sonne: Farbe, Stärke
uniform vec2 uFen; uniform float uGrain, uBlitz, uLook;
out vec4 o;

vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float ex(float x) { return exp(-x); }
vec2 ort(vec2 p) { return vec2(uA.x + p.x * uA.w, uA.y - p.y * uA.w); }

vec3 grad(float y) { return mix(mix(uLow, uMid, smoothstep(.10, .62, y)), uTop, smoothstep(.45, 1.45, y)); }
vec3 gradP(int i, float y) { return mix(uPl[i], uPt[i], smoothstep(.15, 1.05, y)); }
vec3 pA(vec2 m, float lod) { return lin(textureLod(tA, (m - uP.xy) / uP.zw, lod).rgb); }
vec3 pB(vec2 m, float lod) { return lin(textureLod(tB, (m - uP.xy) / uP.zw, lod).rgb); }
vec3 maske(vec2 u, float lod) { vec3 k = textureLod(tM, u, lod).rgb; return uMix > .001 ? mix(k, textureLod(tO, u, lod).rgb, uMix) : k; }

/** Grundton des Himmels: gerechneter Verlauf, oder der gemalte Himmel der Platte. Oben geht er in den Verlauf über. */
vec3 grund(vec2 p, float lod) {
  vec3 g = grad(max(p.y, 0.)); if (uEig.x + uEig.y < .001) return g;
  vec2 m = ort(p); float w = smoothstep(uP.y + 6., uP.y + uA.w * .24, m.y); if (w < .001) return g;
  vec3 a = uEig.x > .001 ? mix(g, pA(m, lod), uEig.x * w) : g; if (uMix < .001) return a;
  return mix(a, uEig.y > .001 ? mix(g, pB(m, lod), uEig.y * w) : g, uMix);
}

float sterne(vec2 p) {
  float s = 0.;
  for (int i = 0; i < 3; i++) {
    float c = i == 0 ? .021 : i == 1 ? .034 : .083, fi = float(i); vec2 g = floor(p / c + fi * 7.3), f = fract(p / c + fi * 7.3) - .5, r = hash2(g + fi * 57.);
    f -= (r - .5) * .74; float k = hash(g + 91. + fi * 13.), h = hash(g + 5. + fi);
    float an = step(i == 2 ? .80 : i == 1 ? .74 : .50, k), hell = i == 0 ? .035 + .13 * h * h : i == 1 ? .10 + .42 * h * h * h : .30 + 1.5 * h * h * h * h;
    s += an * hell * smoothstep((i == 2 ? .0024 + .0016 * h * h : .0019) / c, 0., length(f)) * (.82 + .18 * sin(uT * (.9 + r.x * 1.8) + r.y * 40.));
  }
  return s;
}
vec3 nebelfarbe(vec2 p) { return mix(uLow, uMid, .30) * (1. + .5 * uW1.y) + mix(uLamp[0], uLamp[1], uMix) * (.012 + .055 * uW1.y) * ex(max(0., p.y - .10) / .20) * (.7 + .6 * texture(tN, vec2(p.x * .5, .3)).g); }

/** Himmel mit Wolken, Sternen und Mond über dem Grundton c. */
vec3 himmel(vec2 p, vec3 c) {
  float y = max(p.y, 0.), frei = 1., eig = mix(uEig.x, uEig.y, uMix), ganz = lum(c);
  vec2 s = (p - vec2(-.02, .20)) / vec2(1.05, .40); c += uGlow * ex(dot(s, s) * 1.7) * (1. - eig);
  vec2 d = (p - vec2(uMo.x - uA.x, uA.y - uMo.y) / uA.w) / .034; float r2 = dot(d, d);
  float decke = eig > .001 ? mix(uW1.x, smoothstep(.45, .9, uW1.x), eig) : uW1.x;   // der gemalte Himmel hat schon Wolken
  if (decke > .01) {
    vec2 q = vec2(p.x * .60, 1.12) / (y * .8 + .32) + vec2(uT * .0021 * (.35 + uW2.x), uT * .0004);
    float wa = texture(tN, q * .31 + .2).g - .5; vec2 qq = q * .43 + wa * .16; float n = texture(tN, qq).r, f1 = texture(tN, q * 1.37 + wa * .3 + uT * .0011).g, f2 = texture(tN, q * 3.9 - uT * .0013).r;
    float w = n * .64 + f1 * .25 + f2 * .11, cov = mix(.70, .22, decke), a = smoothstep(cov - .02, cov + .17, w);
    float li = (texture(tN, qq + vec2(-.012, .022)).r * .72 + texture(tN, q * 1.37 + wa * .3 + vec2(-.02, .04)).g * .28) - (n * .72 + f1 * .28);
    vec3 wc = mix(uCd, uCl, clamp(.52 - li * 4.2 - (w - cov) * 1.1, 0., 1.)); wc = mix(wc, uLow, smoothstep(.62, .05, y) * .72);
    a *= mix(1., .72, smoothstep(.55, .1, y)); frei = 1. - a; c = mix(c, wc, a * .97);
    c += vec3(.75, .84, 1.) * uMo.w * uMo.z * a * (1. - a * .55) * (.30 * ex(r2 * .012) + .10 * ex(r2 * .0016));
  }
  float dunkel = mix(1., 1. - smoothstep(.006, .05, ganz), eig); frei *= mix(1., dunkel, .85);
  c += vec3(.76, .87, 1.) * sterne(p) * uW2.y * smoothstep(.16, .75, y) * frei * frei * (1. - .8 * uMo.w * uMo.z * ex(r2 * .004));
  if (uMo.w > .001) {
    float rand = smoothstep(1.05, .95, sqrt(r2));
    if (rand > 0.) {
      vec3 n = vec3(d, sqrt(max(0., 1. - r2))); float th = acos(clamp(uMo.z * 2. - 1., -1., 1.)), l = smoothstep(-.03, .20, dot(n, vec3(sin(th), 0., cos(th))));
      float me = smoothstep(.35, .68, texture(tN, d * .055 + .37).r) * .55 + texture(tN, d * .17 + .1).g * .45;
      vec3 mc = vec3(1., .965, .89) * (.50 + .62 * me) * (1.15 * l + .012); c = mix(c, c * (1. - l) + mc, rand * min(1., uMo.w * 1.6) * mix(.35, 1., frei));
    }
    c += vec3(.62, .78, 1.) * uMo.w * uMo.z * (.030 * ex(r2 * .16) + .0075 * ex(r2 * .008)) * (1. + uW2.w * 2.);
  }
  c += vec3(.8, .88, 1.) * uBlitz * (.2 + .8 * ex(dot(s, s)));
  float bank = texture(tN, vec2(p.x * .42 + uT * .0032, p.y * 1.1 + uT * .0006)).r;
  return mix(c, nebelfarbe(p), 1. - ex(uW1.y * (.45 + 1.1 * bank) * 2.6 * ex(max(0., p.y - .15) / .42)));
}

/** Eine Platte im Licht dieser Stunde. */
vec3 licht(vec3 b, vec3 amb, vec3 la, vec3 L, float tiefe, float y) {
  b = mix(b, b * vec3(.60, .64, .68), uW2.z * smoothstep(.46, .40, tiefe) * .8);
  return b * (amb + uS.rgb * uS.a * smoothstep(.45, .50, tiefe) * smoothstep(.10, .62, y) + la * L);
}
vec3 fenster(vec2 m, float lod) { vec2 e = (m - uF.xy) / uF.zw; return e.x > 0. && e.x < 1. && e.y > 0. && e.y < 1. ? textureLod(tE, e, lod).rgb : vec3(0.); }

/** Land, Häuser und Himmel an der Stelle p. hi = Himmelsanteil, g = Grundton des Himmels dort. */
vec3 szene(vec2 p, float lod, out float hi, out vec3 g) {
  vec2 m = ort(p); g = grund(p, lod); vec3 h = himmel(p, g); hi = 1.;
  if (m.y < uQ.y + 2.) return h;
  vec2 u = (m - uQ.xy) / uQ.zw; vec3 k = maske(u, lod), L = lin(textureLod(tL, u, lod).rgb) * 3.; float tiefe = k.g; hi = k.r;
  vec3 c = licht(pA(m, lod), uAmb[0], uLamp[0], L, tiefe, p.y); if (uMix > .001) c = mix(c, licht(pB(m, lod), uAmb[1], uLamp[1], L, tiefe, p.y), uMix);
  c += fenster(m, lod) * uFen.x;
  float bank = texture(tN, vec2(p.x * .42 + uT * .0032, p.y * 1.1 + uT * .0006)).r, fd = uW1.y * (.45 + 1.1 * bank);
  float tief = max(.2, .35 + (tiefe - .28) * 3.1), nb = 1. - ex((fd * 1.25 * ex(max(0., p.y - .12) / .30) + fd * .42 + uW2.w * .07 * (1. - mix(uEig.x, uEig.y, uMix))) * tief);
  return mix(mix(c, nebelfarbe(p), nb), h, k.r);
}

vec3 schein(vec2 p) {
  vec2 m = ort(p), e = (m - uF.xy) / uF.zw, q = clamp(e, 0., 1.); float aus = ex(length((e - q) * uF.zw) / 60.);
  return (textureLod(tE, q, 3.).rgb * .20 + textureLod(tE, q, 4.6).rgb * .34 + textureLod(tE, q, 6.).rgb * .50) * aus * uFen.y;
}
float ringe(vec2 p) {
  float s = 0.;
  for (int i = 0; i < 2; i++) { vec2 q = p * (i == 0 ? 1. : 1.63) + float(i) * 13.7, g = floor(q); float z = hash(g) * 9., t = fract(uT * .8 + z), d = length(fract(q) - .3 - hash2(g + floor(uT * .8 + z) * 3.1) * .4); s += sin((d - t * .30) * 60.) * smoothstep(.05, 0., abs(d - t * .30)) * (1. - t); }
  return s;
}
/** Wasser einer Platte: bleibt mit allem, was darauf treibt, und bekommt nur das neue Licht (neuer Himmel zu altem, neues Land zu altem). */
vec3 nass(int i, vec3 b, float y, float g, vec3 L) { return b * mix(mix(uAmb[i], grad(y) / gradP(i, y), g), uAmb[i], i == 0 ? uEig.x : uEig.y) + b * uLamp[i] * L * .8; }

void main() {
  vec2 px = vec2(gl_FragCoord.x, uR.y - gl_FragCoord.y), m = uC.xy + px * uC.z, p = vec2(m.x - uA.x, uA.y - m.y) / uA.w; float hi; vec3 c, gr;
  if (m.y > uA.z) {
    float ufer = (uA.z - uA.y) / uA.w, z = -p.y - ufer + .068, t = uT; vec2 pl = vec2(p.x / z, .30 / z);
    vec2 n1 = texture(tN, pl * vec2(.055, .60) + vec2(t * .0050, t * .0085)).rg - .5, n2 = texture(tN, pl * vec2(.19, 1.9) + vec2(-t * .008, t * .015)).gr - .5;
    float wi = .10 + uW2.x * 1.1, fern = smoothstep(.0, .10, z - .055), rg = uW1.z > .01 ? ringe(vec2(p.x / z * 5.5, 1.7 / z)) * uW1.z * fern : 0.;
    vec2 w = (n1 + n2 * .5) * wi * (.25 + fern) + rg * .05, q = vec2(p.x + w.x * .035, max(.028, -p.y + w.y * .16)), mq = ort(q); float g = maske((mq - uQ.xy) / uQ.zw, 3.5).r; if (mq.y < uQ.y + 4.) g = 1.;
    vec3 L = lin(textureLod(tL, (mq - uQ.xy) / uQ.zw, 1.).rgb) * 3.; vec2 mw = m + vec2(w.x * .022, w.y * .026) * uA.w; float lw = wi * .8 + uW1.z * .6;
    c = nass(0, pA(mw, lw), q.y, g, L); if (uMix > .001) c = mix(c, nass(1, pB(mw, lw), q.y, g, L), uMix);
    float R = mix(.86, .42, smoothstep(.06, .85, -p.y)), l1; vec3 h0, s = szene(q, .6 + wi, l1, h0); c += max(vec3(0.), (s - h0) * l1) * R; c = mix(c, c * (.35 + .65 * min(vec3(1.), s / max(h0, vec3(1e-4)))), l1 * step(.01, uW1.x));
    c += (fenster(mq, 1. + wi) * .62 + fenster(mq + vec2(0., n2.y * .05 * wi) * uF.zw, 2.6) * .5) * uFen.x * R + schein(q) * R * .9 + rg * .035 * (uAmb[0] * .6 + uLow * .5);
    float fw = uW1.y * (.45 + 1.1 * texture(tN, vec2(p.x * .42 + uT * .0032, p.y * 1.1)).r); c = mix(c, nebelfarbe(vec2(p.x, 0.)), 1. - ex(fw * 1.67 * .35 * pow(.034 / (.034 - ufer - p.y - .014 + .014), .6)));
  } else c = szene(p, 0., hi, gr) + schein(p);
  vec3 hell = mix(uAmb[0], uAmb[1] * mix(1., .05, uEig.y), uMix) * mix(1., .05, uEig.x), la = mix(uLamp[0], uLamp[1], uMix) + vec3(.62, .285, .084) * mix(uEig.x, uEig.y, uMix);
  if (uW1.z > .01) {
    float s = 0.; for (int i = 0; i < 3; i++) { float f = 1. + float(i) * .75; vec2 q = vec2(p.x - p.y * (.05 + uW2.x * .12), -p.y) * vec2(78., 5.2) * f; q.y -= uT * (3.4 - float(i) * .5); q.y += hash(vec2(floor(q.x), 3. + float(i))) * 17.; vec2 g = floor(q), r = fract(q); s += step(.78, hash(g + float(i) * 31.)) * smoothstep(.5, .12, abs(r.x - .5)) * smoothstep(0., .3, r.y) * smoothstep(.9, .3, r.y) * (1. - float(i) * .25); }
    vec3 rf = mix(uLow, uMid, .5); c = mix(c, rf, uW1.z * .16); c += (rf * .34 + .003) * s * uW1.z;
  }
  if (uW1.w > .01) {
    float s = 0.; for (int i = 0; i < 5; i++) { float f = float(i), g0 = .046 + f * .036, v = .035 + f * .030; vec2 q = vec2(p.x + sin(uT * (.32 + f * .06) + p.y * 3. + f * 2.) * (.016 + f * .006) - uT * uW2.x * .05, p.y + uT * v) / g0, g = floor(q), r = hash2(g + f * 19.); float d = length(fract(q) - .2 - r * .6) * g0; s += step(1. - .48 * uW1.w, hash(g + f * 7.)) * smoothstep(.0030 + f * .0015, .0005 + f * .0004, d) * (.8 - f * .1); }
    c = mix(c, hell * .72 + la * .10 + .030, clamp(s, 0., 1.) * .84);
  }
  c *= 1.04; c = c * (1. + c * .10) / (1. + c * .26); c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  // Blick wie auf Film: Schatten kühl und leicht angehoben, Lichter warm, etwas weniger Farbe. Fertige Nachtbilder haben das schon.
  float y = lum(c), lk = uLook * (1. - .8 * mix(uEig.x, uEig.y, uMix)); c = mix(vec3(y), c, 1. - .07 * lk); c = mix(c, c * vec3(1.035, 1., .945), smoothstep(.35, .95, y) * lk); c += vec3(-.004, .014, .026) * (1. - smoothstep(0., .5, y)) * lk; c = mix(c, c * c * (3. - 2. * c), .16 * lk);
  vec2 v = px / uR - .5; c *= 1. - dot(v, v) * mix(.14, .30, lk); c += (hash(px + fract(uT) * 61.) - .5) * uGrain; o = vec4(c, 1.);
}`;
