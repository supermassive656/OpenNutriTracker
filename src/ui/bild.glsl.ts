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
uniform vec4 uA;                 // Mitte x, Spiegelachse, Ufer, 0
uniform vec3 uC;                 // Kamera: links, oben (Bildpixel), Bildpixel je Bildpunkt
uniform vec2 uR;
uniform float uT, uMix;
uniform vec3 uTop, uMid, uLow, uPt, uPl;  // Himmel jetzt, Himmel auf der Platte
uniform vec3 uAmb, uLamp;
uniform vec4 uMo;                // Mond: x, y (Bildpixel), Anteil, Helligkeit
uniform vec3 uGlow;
uniform vec4 uW1;                // Wolken, Nebel, Regen, Schneefall
uniform vec4 uW2;                // Wind, Sterne, Nässe, Dunst
uniform vec3 uCl, uCd;           // Wolken: Lichtseite, Schattenseite
uniform vec4 uS;                 // tiefe Sonne: Farbe, Stärke
uniform vec2 uFen; uniform float uGrain, uBlitz;
out vec4 o;

vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float ex(float x) { return exp(-x); }

vec3 grad(float y) { return mix(mix(uLow, uMid, smoothstep(.10, .62, y)), uTop, smoothstep(.45, 1.45, y)); }
vec3 gradP(float y) { return mix(uPl, uPt, smoothstep(.15, 1.05, y)); }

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

vec3 nebelfarbe(vec2 p) { return mix(uLow, uMid, .30) * (1. + .5 * uW1.y) + uLamp * (.012 + .055 * uW1.y) * ex(max(0., p.y - .10) / .20) * (.7 + .6 * texture(tN, vec2(p.x * .5, .3)).g); }

vec3 himmel(vec2 p, out float frei) {
  float y = max(p.y, 0.); vec3 c = grad(y); frei = 1.;
  vec2 s = (p - vec2(-.02, .20)) / vec2(1.05, .40); c += uGlow * ex(dot(s, s) * 1.7);
  vec2 d = (p - vec2(uMo.x - uA.x, uA.y - uMo.y) / 1000.) / .036; float r2 = dot(d, d);
  if (uW1.x > .01) {
    vec2 q = vec2(p.x * .60, 1.12) / (y * .8 + .32) + vec2(uT * .0021 * (.35 + uW2.x), uT * .0004);
    float wa = texture(tN, q * .31 + .2).g - .5; vec2 qq = q * .43 + wa * .16; float n = texture(tN, qq).r, f1 = texture(tN, q * 1.37 + wa * .3 + uT * .0011).g, f2 = texture(tN, q * 3.9 - uT * .0013).r;
    float w = n * .64 + f1 * .25 + f2 * .11, cov = mix(.70, .22, uW1.x), a = smoothstep(cov - .02, cov + .17, w);
    float li = (texture(tN, qq + vec2(-.012, .022)).r * .72 + texture(tN, q * 1.37 + wa * .3 + vec2(-.02, .04)).g * .28) - (n * .72 + f1 * .28);
    vec3 wc = mix(uCd, uCl, clamp(.52 - li * 4.2 - (w - cov) * 1.1, 0., 1.)); wc = mix(wc, uLow, smoothstep(.62, .05, y) * .72);
    a *= mix(1., .72, smoothstep(.55, .1, y)); frei = 1. - a; c = mix(c, wc, a * .97);
    c += vec3(.75, .84, 1.) * uMo.w * uMo.z * a * (1. - a * .55) * (.30 * ex(r2 * .012) + .10 * ex(r2 * .0016));
  }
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

vec3 platte(vec2 m, float lod) { vec2 u = (m - uP.xy) / uP.zw; vec3 b = lin(textureLod(tA, u, lod).rgb); return uMix > .001 ? mix(b, lin(textureLod(tB, u, lod).rgb), uMix) : b; }

vec3 maske(vec2 u, float lod) { vec3 k = textureLod(tM, u, lod).rgb; return uMix > .001 ? mix(k, textureLod(tO, u, lod).rgb, uMix) : k; }
/** Land, Häuser und Himmel an der Stelle p. so = nur Himmelsanteil, der im Wasser dazukommt. */
vec3 szene(vec2 p, float lod, out float hi) {
  vec2 m = vec2(uA.x + p.x * 1000., uA.y - p.y * 1000.); float frei; vec3 h = himmel(p, frei); hi = 1.;
  if (m.y < uQ.y + 2.) return h;
  vec2 u = (m - uQ.xy) / uQ.zw; vec3 k = maske(u, lod); float tiefe = k.g; hi = k.r;
  vec3 b = platte(m, lod), L = lin(textureLod(tL, u, lod).rgb) * 3.;
  b = mix(b, b * vec3(.60, .64, .68), uW2.z * smoothstep(.46, .40, tiefe) * .8);
  vec3 c = b * uAmb;
  // tiefe Sonne streift die Fassaden von links, nach unten immer weniger
  c += b * uS.rgb * uS.a * smoothstep(.45, .50, tiefe) * smoothstep(.10, .62, p.y);
  c += b * uLamp * L;
  vec2 e = (m - uF.xy) / uF.zw; if (e.x > 0. && e.x < 1. && e.y > 0. && e.y < 1.) c += textureLod(tE, e, lod).rgb * uFen.x;
  float bank = texture(tN, vec2(p.x * .42 + uT * .0032, p.y * 1.1 + uT * .0006)).r, fd = uW1.y * (.45 + 1.1 * bank);
  float tief = max(.2, .35 + (tiefe - .28) * 3.1), nb = 1. - ex((fd * 1.25 * ex(max(0., p.y - .12) / .30) + fd * .42 + uW2.w * .07) * tief);
  vec3 nf = nebelfarbe(p); c = mix(c, nf, nb);
  return mix(c, h, k.r);
}

vec3 schein(vec2 p) {
  vec2 m = vec2(uA.x + p.x * 1000., uA.y - p.y * 1000.), e = (m - uF.xy) / uF.zw, q = clamp(e, 0., 1.); float aus = ex(length((e - q) * uF.zw) / 60.);
  return (textureLod(tE, q, 3.).rgb * .20 + textureLod(tE, q, 4.6).rgb * .34 + textureLod(tE, q, 6.).rgb * .50) * aus * uFen.y;
}
float ringe(vec2 p) {
  float s = 0.;
  for (int i = 0; i < 2; i++) { vec2 q = p * (i == 0 ? 1. : 1.63) + float(i) * 13.7, g = floor(q); float z = hash(g) * 9., t = fract(uT * .8 + z), d = length(fract(q) - .3 - hash2(g + floor(uT * .8 + z) * 3.1) * .4); s += sin((d - t * .30) * 60.) * smoothstep(.05, 0., abs(d - t * .30)) * (1. - t); }
  return s;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uR.y - gl_FragCoord.y), m = uC.xy + px * uC.z, p = vec2(m.x - uA.x, uA.y - m.y) / 1000.; float hi; vec3 c;
  if (m.y > uA.z) {
    float z = -p.y + .055, t = uT; vec2 pl = vec2(p.x / z, .30 / z);
    vec2 n1 = texture(tN, pl * vec2(.055, .60) + vec2(t * .0050, t * .0085)).rg - .5, n2 = texture(tN, pl * vec2(.19, 1.9) + vec2(-t * .008, t * .015)).gr - .5;
    float wi = .10 + uW2.x * 1.1, fern = smoothstep(.0, .10, z - .055), rg = uW1.z > .01 ? ringe(vec2(p.x / z * 5.5, 1.7 / z)) * uW1.z * fern : 0.;
    vec2 w = (n1 + n2 * .5) * wi * (.25 + fern) + rg * .05;
    vec2 q = vec2(p.x + w.x * .035, max(.028, -p.y + w.y * .16)); float g = maske((vec2(uA.x + q.x * 1000., uA.y - q.y * 1000.) - uQ.xy) / uQ.zw, 3.5).r;
    if (q.y > (uA.y - uQ.y) / 1000. - .004) g = 1.;
    // Das Wasser der Platte bleibt mit allem, was darauf treibt. Es bekommt nur das neue Licht: neuer Himmel zu altem Himmel, neues Land zu altem.
    vec3 b = platte(m + vec2(w.x * 22., w.y * 26.), wi * .8 + uW1.z * .6), rs = grad(q.y) / gradP(q.y);
    c = b * mix(uAmb, rs, g);
    float R = mix(.86, .42, smoothstep(.06, .85, -p.y)), l1; vec3 s = szene(q, .6 + wi, l1); float fr; vec3 h0 = grad(q.y);
    c += max(vec3(0.), (s - h0) * l1) * R; c = mix(c, c * (.35 + .65 * min(vec3(1.), s / max(h0, vec3(1e-4)))), l1 * step(.01, uW1.x));
    vec2 mq = vec2(uA.x + q.x * 1000., uA.y - q.y * 1000.), e = (mq - uF.xy) / uF.zw;
    if (e.x > 0. && e.x < 1. && e.y > 0. && e.y < 1.) c += (textureLod(tE, e, 1. + wi).rgb * .62 + textureLod(tE, e + vec2(0., n2.y * .05 * wi), 2.6).rgb * .5) * uFen.x * R;
    vec3 L = lin(textureLod(tL, (mq - uQ.xy) / uQ.zw, 1.).rgb) * 3.; c += b * uLamp * L * .8;
    c += schein(q) * R * .9 + rg * .035 * (uAmb * .6 + uLow * .5);
    float fw = uW1.y * (.45 + 1.1 * texture(tN, vec2(p.x * .42 + uT * .0032, p.y * 1.1)).r); c = mix(c, nebelfarbe(vec2(p.x, 0.)), 1. - ex(fw * 1.67 * .35 * pow(.034 / (.020 - p.y), .6)));
  } else c = szene(p, 0., hi) + schein(p);
  if (uW1.z > .01) {
    float s = 0.; for (int i = 0; i < 3; i++) { float f = 1. + float(i) * .75; vec2 q = vec2(p.x - p.y * (.05 + uW2.x * .12), -p.y) * vec2(78., 5.2) * f; q.y -= uT * (3.4 - float(i) * .5); q.y += hash(vec2(floor(q.x), 3. + float(i))) * 17.; vec2 g = floor(q), r = fract(q); s += step(.78, hash(g + float(i) * 31.)) * smoothstep(.5, .12, abs(r.x - .5)) * smoothstep(0., .3, r.y) * smoothstep(.9, .3, r.y) * (1. - float(i) * .25); }
    vec3 rf = mix(uLow, uMid, .5); c = mix(c, rf, uW1.z * .16); c += (rf * .34 + .003) * s * uW1.z;
  }
  if (uW1.w > .01) {
    float s = 0.; for (int i = 0; i < 5; i++) { float f = float(i), g0 = .046 + f * .036, v = .035 + f * .030; vec2 q = vec2(p.x + sin(uT * (.32 + f * .06) + p.y * 3. + f * 2.) * (.016 + f * .006) - uT * uW2.x * .05, p.y + uT * v) / g0, g = floor(q), r = hash2(g + f * 19.); float d = length(fract(q) - .2 - r * .6) * g0; s += step(1. - .48 * uW1.w, hash(g + f * 7.)) * smoothstep(.0030 + f * .0015, .0005 + f * .0004, d) * (.8 - f * .1); }
    c = mix(c, uAmb * .72 + uLamp * .10 + .030, clamp(s, 0., 1.) * .84);
  }
  c *= 1.04; c = c * (1. + c * .10) / (1. + c * .26); c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  vec2 v = px / uR - .5; c *= 1. - dot(v, v) * .14; c += (hash(px + fract(uT) * 61.) - .5) * uGrain; o = vec4(c, 1.);
}`;
