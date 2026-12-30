// Shader für das Foto. Ort p: x = 0 in der Bildmitte, y = 0 am Wasserspiegel, nach oben positiv,
// Einheit `einheit` Pixel des Hauptbilds. Gerechnet wird in linearem Licht, erst am Ende wird daraus ein Bild.
export const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

/** Fensterlicht: ein Rechteck je Fenster, additiv in eine eigene Fläche. */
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
  float g = texture(tM, (b - uQ.xy) / uQ.zw).b, x = v.x - .5 - (a.y - .5) * .7, r1 = fract(a.y * 13.7), r2 = fract(a.y * 31.3), r3 = fract(a.y * 7.9);
  float l = .50 + .75 * exp(-x * x * 9.) * smoothstep(1.15, .05, v.y);
  if (r1 < .34) l *= mix(.38, 1., smoothstep(-.05, .05, (r2 < .5 ? 1. : -1.) * (v.x - .3 - .4 * r3)));   // Vorhang halb zu
  if (r2 > .78) l *= mix(.30, 1., smoothstep(-.05, .06, v.y - .25 - .35 * r3));                            // Rollo halb unten
  o = vec4(f * g * l, 1.);
}`;

/** Der Sternenhimmel wird einmal je Minute in eine eigene Fläche gezeichnet: erst die Milchstraße, dann jeder Stern als kleiner Fleck.
 *  uM: Drehmatrix aus core/sterne.ts, uS: Blickpunkt im Bild und Pixel je Grad, uZ: Richtung zum Zenit. */
export const VERT_STERN = `#version 300 es
precision highp float;
in vec2 p; in vec3 richt; in vec2 mf;
uniform mat3 uM; uniform vec4 uH; uniform vec3 uS, uZ;
out vec2 v; out vec3 f; flat out vec2 g;
void main() {
  vec3 q = richt * uM; if (q.z < -.2) { gl_Position = vec4(2., 2., 0., 1.); return; }
  vec2 s = q.xy * 2. / (1. + q.z) * 57.29578 * uS.z, m = uS.xy + vec2(s.x, -s.y); float hell = 1.15 * pow(10., -.4 * (mf.x - 2.3) * .60), gross = clamp((3.4 - mf.x) / 4.6, 0., 1.);
  float si = 1.02 + .85 * gross, r = mf.x < 3.2 ? 22. * (.45 + gross) : si * 3.2; v = p * r; g = vec2(si, gross); m += v;
  vec3 a = vec3(.60, .74, 1.), b = vec3(.90, .94, 1.), c = vec3(1., .90, .74), d = vec3(1., .66, .38); float t = mf.y;
  f = (t < .15 ? mix(a, b, clamp((t + .3) / .45, 0., 1.)) : t < .75 ? mix(b, c, (t - .15) / .6) : mix(c, d, clamp((t - .75) / .9, 0., 1.))) * min(hell, 3.2) * smoothstep(.03, .30, dot(richt, uZ));
  gl_Position = vec4((m - uH.xy) / uH.zw * 2. - 1., 0., 1.);
}`;
export const FRAG_STERN = `#version 300 es
precision highp float;
in vec2 v; in vec3 f; flat in vec2 g; out vec4 o;
void main() { float d = length(v); o = vec4(f * (exp(-d * d / (2. * g.x * g.x)) + g.y * g.y * .16 * exp(-d / 3.4) * smoothstep(22. * (.45 + g.y), 6., d)), 1.); }`;
export const FRAG_MILCH = `#version 300 es
precision highp float;
uniform mat3 uM; uniform vec4 uH; uniform vec3 uS, uZ; uniform vec2 uR; out vec4 o;
float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); return mix(mix(mix(hash(i), hash(i + e.yxx), f.x), mix(hash(i + e.xyx), hash(i + e.yyx), f.x), f.y), mix(mix(hash(i + e.xxy), hash(i + e.yxy), f.x), mix(hash(i + e.xyy), hash(i + e.yyy), f.x), f.y), f.z); }
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * n3(p); p = p * 2.03 + 7.1; a *= .54; } return s; }
void main() {
  vec2 m = uH.xy + gl_FragCoord.xy / uR * uH.zw, s = vec2(m.x - uS.x, uS.y - m.y) / uS.z / 57.29578; float r = dot(s, s); vec3 q = vec3(4. * s, 4. - r) / (4. + r), e = uM * q;
  const mat3 G = mat3(-.0548755604, .4941094279, -.8676661490, -.8734370902, -.4448296300, -.1980763734, -.4838350155, .7469822445, .4559837762);
  vec3 k = G * e; float b = asin(clamp(k.z, -1., 1.)) * 57.29578, l = atan(k.y, k.x) * 57.29578, a = abs(b);
  float w = fbm(k * 7.) , fein = fbm(k * 19. + 3.), lang = .40 + .60 * exp(-l * l / 3600.) + .22 * exp(-(l - 78.) * (l - 78.) / 700.), b1 = b + (w - .5) * 9.;
  float band = exp(-b1 * b1 / 46.) * .95 + exp(-b1 * b1 / 230.) * .34, kern = exp(-(l * l / 260. + b * b / 90.)) * .9;
  float riss = smoothstep(.36, .98, fein * .72 + .52 * exp(-pow(b1 - 1.2 * sin(l * .06) - .6, 2.) / 13.) * (.55 + .45 * exp(-(l - 25.) * (l - 25.) / 3200.)));
  float h = (band * lang * (.55 + .95 * w) + kern) * (1. - .80 * riss) * (.80 + .45 * fein);
  // Sternenstaub: im Band liegen Tausende, die einzeln keiner mehr zählt
  vec3 z = floor(k * 1250.); float d = hash(z + 9.), staub = step(1. - .16 * min(h, 1.3) - .004, d) * pow(hash(z + 41.), 4.) * .34;
  o = vec4((mix(vec3(.58, .70, 1.), vec3(1., .80, .62), clamp(band * lang * .95 + kern - .10, 0., 1.)) * h * .050 + vec3(.86, .92, 1.) * staub) * smoothstep(.02, .42, dot(e, uZ)), 1.);
}`;

export const FRAG = `#version 300 es
precision highp float;
uniform sampler2D tA, tB, tC, tD, tM, tE, tN, tS;   // Land a und b, Himmel a und b, Maske, Fensterlicht, Rauschen, Sterne
uniform vec4 uP, uH, uQ, uF;     // Lage von Land, Himmel, Maske und Fensterlicht: links, oben, Breite, Höhe (Bildpixel)
uniform vec4 uA;                 // Mitte x, Spiegelachse, Ufer, Bildpixel je Einheit
uniform vec3 uC;                 // Kamera: links, oben (Bildpixel), Bildpixel je Bildpunkt
uniform vec2 uR, uLod;           // Auflösung; Schärfestufe für Land und Himmel
uniform float uT, uMix, uNacht;
uniform vec3 uMid, uLow;         // Farbe des Himmels in der Mitte und am Horizont
uniform vec4 uMo;                // Mond: x, y (Bildpixel), Anteil, Helligkeit
uniform vec4 uW;                 // Nebel, Regen, Schnee, Wind
uniform vec4 uSt;                // Sterne: Stärke, seitlicher Zug in Bildpixeln; Sternschnuppen je Minute; Möwen
uniform int uFn; uniform vec4 uFa[14], uFb[14]; uniform vec3 uFl;   // Feuerwerk: Anzahl; Ort, Alter, Größe; Farbe, Zufall; Schein auf den Häusern
uniform vec2 uTeil, uFen;        // was in der Luft liegt: 1 Blüten, 2 Staub, 3 Blätter, 4 Glühwürmchen, und wie viel; Fensterlicht direkt und als Schein
uniform float uKorn;
out vec4 o;

vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float ex(float x) { return exp(-x); }
vec2 ort(vec2 p) { return vec2(uA.x + p.x * uA.w, uA.y - p.y * uA.w); }

vec3 land(vec2 m, float lod) { vec2 u = (m - uP.xy) / uP.zw; vec3 a = lin(textureLod(tA, u, lod + uLod.x).rgb); return uMix > .001 ? mix(a, lin(textureLod(tB, u, lod + uLod.x).rgb), uMix) : a; }
vec3 himmelroh(vec2 m, float lod) { vec2 u = (m - uH.xy) / uH.zw; vec3 a = lin(textureLod(tC, u, lod + uLod.y).rgb); return uMix > .001 ? mix(a, lin(textureLod(tD, u, lod + uLod.y).rgb), uMix) : a; }
/** Der Himmel zieht: zwei versetzte Kopien, die sich endlos ablösen. Oben schneller als am Horizont, dort steht die Sonne. */
vec3 zug(vec2 m, float lod) {
  float h = smoothstep(uA.y - uA.w * .15, uH.y + uA.w * .3, m.y), f1 = fract(uT / 52.), f2 = fract(uT / 52. + .5); vec2 d = vec2(1., -.05) * (22. + 95. * uW.w) * h;
  return mix(himmelroh(m + d * (f1 - .5), lod), himmelroh(m + d * (f2 - .5), lod), abs(2. * f1 - 1.));
}

/** Sternschnuppe: ein kurzer Strich, zufällig in Zeit, Ort und Richtung */
float schnuppe(vec2 p) {
  float T = 60. / uSt.z, k = floor(uT / T), f = (fract(uT / T) - .1 - .6 * hash(vec2(k, 3.))) * T; if (f < 0. || f > .8) return 0.;
  vec2 r = hash2(vec2(k, 8.)), d = normalize(vec2(r.x < .5 ? .9 : -.9, -.30 - .5 * r.y)), q = p - vec2((r.y - .5) * 1.1 - d.x * .2, .75 + .6 * r.x) - d * f * .62; float hinten = -dot(q, d), neben = abs(dot(q, vec2(d.y, -d.x)));
  return step(0., hinten) * ex(hinten / .055) * smoothstep(.0024, .0004, neben) * sin(3.1416 * f / .8);
}
/** Ein Zug Möwen. Er kommt von rechts, dreht über den Dächern und zieht wieder ab, links steht die Uhr. */
float moewen(vec2 p) {
  float T = 74., k = floor(uT / T), f = fract(uT / T) * T - 6.; if (f < 0. || f > 34.) return 0.;
  vec2 r = hash2(vec2(k, 21.)); float s = 0., n = 3. + floor(r.y * 4.);
  for (int i = 0; i < 6; i++) {
    float fi = float(i); if (fi >= n) break; vec2 h = hash2(vec2(k * 7. + fi, 5.)); float g1 = (f - fi * .9 - h.x) / 34.; vec2 o = vec2(.80 - (.42 + .16 * r.x) * sin(3.1416 * clamp(g1, 0., 1.)) + (h.x - .5) * .05, .50 + .55 * g1 * (.6 + .5 * r.y) + (h.y - .5) * .09 + .010 * sin(f * .7 + fi)); float g = .0105 + .006 * h.x; vec2 q = (p - o) / g; if (abs(q.x) > 1.1 || abs(q.y) > 1.1) continue;
    float gleit = smoothstep(-.2, .5, sin(f * .55 + fi * 1.9)), fl = mix(sin(f * 7.5 + fi * 2.), .35, gleit), x = abs(q.x); s = max(s, smoothstep(.16, .05, abs(q.y - (x * (.95 * fl + .25) - x * x * (.75 * fl + .45)) - .02) + .06 * x) * smoothstep(1.05, .9, x));
  }
  return s;
}
/** Feuerwerk. Jeder Funke zieht eine Spur, die nachglüht und fällt; die Richtungen sind über eine Kugel gestreut. */
vec3 feuer(vec2 p) {
  vec3 o = vec3(0.);
  for (int i = 0; i < uFn; i++) {
    vec4 a = uFa[i], b = uFb[i]; float t = a.z, R = a.w, z = b.w, f = .0011 + R * .0040; vec2 q = p - a.xy;
    if (t < 0.) {   // steigt noch: ein Punkt mit Schweif
      q -= vec2(.010 * R * sin(t * 13. + z * 40.), R * 2.4 * t * (1. - .45 * t)); q.y *= q.y < 0. ? .10 : 1.; o += vec3(1., .66, .32) * (ex(dot(q, q) / (f * f)) * 1.1 + ex(dot(q, q) / (f * f * 14.)) * .10); continue;
    }
    float d = length(q), weide = step(.64, z), br = mix(3.1, 2.2, weide), g = R * mix(.09, .16, weide), hell = ex(t * mix(1.05, .62, weide)) * smoothstep(2.6, 1.5, t), r = R * (1. - ex(t * br));
    // Blitz beim Platzen, danach beleuchteter Rauch
    o += b.rgb * (ex(t * 1.2) * .085 * ex(d * d / (R * R * .85)) * (.25 + 1.2 * texture(tN, q * .8 + z * 7. + t * .012).r) + ex(t * 10.) * 2.4 * ex(d * d / (R * R * .03)));
    if (d > R * 1.45) continue;
    for (int s = 0; s < 4; s++) {
      float fs = float(s), n = 13. + floor(z * 5.) + fs * 4., off = fs * .137, x = min(t, -log(max(.015, 1. - d / R)) / br); vec2 e = q + vec2(0., g * x * x);
      float k = floor((atan(e.y, e.x) / 6.2831853 + .5 + off) * n), h = hash(vec2(k + fs * 71., z * 97.)), h2 = hash(vec2(k * 3. + fs, z * 53. + 4.)), an = ((k + .5 + (h - .5) * .74) / n - .5 - off) * 6.2831853, kugel = sqrt(1. - .90 * h2 * h2) * (.90 + .14 * h);
      // Wann kam der Funke hier vorbei? So lange fällt und verglüht die Spur schon
      x = min(t, -log(max(.015, 1. - d / (R * kugel))) / br); e = q + vec2(0., g * x * x); vec2 v = vec2(cos(an), sin(an)); float l = r * kugel, laengs = dot(e, v), quer = abs(e.x * v.y - e.y * v.x), alt = t - x, spitze = length(e - v * l);
      float spur = ex(quer * quer / (f * f * .42)) * step(laengs, l) * step(0., laengs) * ex(alt * mix(5.5, 1.9, weide)), punkt = ex(spitze * spitze / (f * f * .9)), hof = ex(spitze * spitze / (f * f * 16.));
      float glitzer = mix(1., 2.4 * step(.60, hash(vec2(k + fs * 13., floor(uT * 15. + h * 9.)))), smoothstep(.8, 1.7, t) * (1. - .6 * weide));
      vec3 fa = mix(b.rgb, b.rgb * vec3(1., .45, .18), 1. - ex(alt * 2.2)); fa = mix(fa, vec3(1., .40, .10), .6 * smoothstep(1.1, 2.4, t));
      o += ((mix(vec3(1., .95, .86), fa, smoothstep(.0, .5, t)) * 2.6 + .5) * punkt * glitzer + fa * hof * .30 * glitzer + fa * spur * 1.35) * hell;
    }
  }
  return o;
}
float bank(vec2 p) { return texture(tN, vec2(p.x * .42 + uT * .0032, p.y * 1.1 + uT * .0006)).r; }
vec3 nebelfarbe(vec2 p) { return mix(uLow, uMid, .35) * (1. + .35 * uW.x * uNacht) + vec3(.34, .155, .046) * uNacht * (.01 + .10 * uW.x) * ex(max(0., p.y - .10) / .20) * (.7 + .6 * texture(tN, vec2(p.x * .5, .3)).g); }

/** Himmel mit Sternen, Mond und Nebel über dem gemalten Grund c. */
vec3 himmel(vec2 p, vec3 c) {
  // Frei ist der Himmel, wo er nicht heller ist als seine Umgebung (Wolken) und nicht im Schein der Stadt liegt
  float y = max(p.y, 0.), L = lum(c), frei = 1.; vec2 m = ort(p);
  // Verglichen wird weichgezeichnet und mitgezogen, sonst reißt jedes Korn ein Loch in die Milchstraße
  if (uNacht > .01 || uSt.x > .01) frei = mix(1., (1. - smoothstep(.14, .62, lum(zug(m, 3.6)) / max(lum(himmelroh(m, 6.)), 4e-4) - 1.)) * (1. - smoothstep(.09, .30, L)), max(uNacht, step(.01, uSt.x)));
  vec2 d = (p - vec2(uMo.x - uA.x, uA.y - uMo.y) / uA.w) / .034; float r2 = dot(d, d), mh = uMo.w * uMo.z;
  c *= 1. + 1.4 * mh * uNacht * ex(r2 * .0040) * (1. - frei) * (1. - smoothstep(.10, .35, L));   // Wolken in der Nähe des Mondes werden heller
  if (uSt.x > .01) {
    vec3 s = textureLod(tS, (m - vec2(uSt.y, 0.) - uH.xy) / uH.zw, 0.).rgb; c += s * (.70 + .60 * texture(tN, m * .0021 + uT * vec2(.019, .012)).r) * uSt.x * frei * (1. - .75 * mh * ex(r2 * .0022));
    if (uSt.z > .01) c += vec3(.85, .93, 1.) * schnuppe(p) * uSt.x * 1.6;
  }
  if (uMo.w > .001) {
    float rand = smoothstep(1.05, .95, sqrt(r2));
    if (rand > 0.) {
      vec3 n = vec3(d, sqrt(max(0., 1. - r2))); float th = acos(clamp(uMo.z * 2. - 1., -1., 1.)), l = smoothstep(-.03, .20, dot(n, vec3(sin(th), 0., cos(th))));
      float me = smoothstep(.35, .68, texture(tN, d * .055 + .37).r) * .55 + texture(tN, d * .17 + .1).g * .45;
      vec3 mc = mix(c + .30 * l, c * (1. - l) + vec3(1., .965, .89) * (.50 + .62 * me) * (1.15 * l + .012), smoothstep(.1, .8, uNacht)); c = mix(c, mc, rand * mix(1., mix(.45, 1., frei), uNacht));
    }
    c += vec3(.62, .78, 1.) * mh * uNacht * (.030 * ex(r2 * .16) + .0075 * ex(r2 * .008));
  }
  if (uFn > 0) c += feuer(p) + uFl * .030 * ex(max(0., p.y - .12) / .34);
  if (uSt.w > .01) c *= 1. - .72 * moewen(p) * uSt.w;
  return mix(c, nebelfarbe(p), 1. - ex(uW.x * (.45 + 1.1 * bank(p)) * 2.6 * ex(max(0., p.y - .15) / .42)));
}

vec3 fenster(vec2 m, float lod) { vec2 e = (m - uF.xy) / uF.zw; return e.x > 0. && e.x < 1. && e.y > 0. && e.y < 1. ? textureLod(tE, e, lod).rgb : vec3(0.); }
/** Büsche und Bäume am Ufer wiegen sich im Wind. */
vec2 laub(vec2 m) {
  float b = max(smoothstep(1420., 1462., m.y), smoothstep(1250., 1330., m.x) * smoothstep(1318., 1372., m.y)) * (1. - smoothstep(1520., 1585., m.y)); if (b < .01) return m;
  vec2 q = m / uA.w; return m + b * (.35 + 2.6 * uW.w) * (vec2(texture(tN, q * .9 + uT * vec2(.030, .011)).r, texture(tN, q * .9 + uT * vec2(.017, .023) + .4).g) - .5) * vec2(2.4, 1.1);
}
/** Was in der Luft liegt. rgb = Farbe, a = Deckung */
vec4 teilchen(vec2 p) {
  vec3 am = mix(uLow, uMid, .4); float amb = lum(am); am = mix(vec3(amb), am, .75); vec4 o = vec4(0.);
  if (uTeil.x > 3.5) {   // Glühwürmchen über der Wiese
    for (int i = 0; i < 18; i++) { float fi = float(i); vec2 h = hash2(vec2(fi, 11.)), z = vec2((h.x - .5) * 1.30 + .05 * sin(uT * (.13 + .09 * h.y) + fi), .045 + .125 * h.y + .018 * sin(uT * (.21 + .1 * h.x) + fi * 2.)); float d = length(p - z), an = pow(max(0., sin(uT * (.55 + .5 * h.y) + fi * 2.4)), 6.); o.rgb += vec3(.72, 1., .20) * an * (smoothstep(.0030, .0008, d) * 1.1 + ex(d * d / .00016) * .10); }
    o.rgb *= uTeil.y; return o;
  }
  for (int i = 0; i < 3; i++) {
    float f = float(i), g0 = (uTeil.x > 2.5 ? .140 : .095) + f * .050, zieh = .02 + .10 * uW.w; bool staub = uTeil.x > 1.5 && uTeil.x < 2.5;
    vec2 q = staub ? p + vec2(uT * .006 * (f + 1.) + .02 * sin(uT * .11 + f), -uT * .0035 * (f + 1.)) : p + vec2(-uT * zieh * (1. + f * .3) + .02 * sin(uT * .8 + f * 2. + p.y * 9.), uT * (.028 + f * .011)); q /= g0;
    vec2 g = floor(q), r = hash2(g + f * 19. + 3.); if (hash(g + f * 7. + 1.) > uTeil.y * .55) continue;
    vec2 d = (fract(q) - .22 - r * .56) * g0; float hoch = smoothstep(.62, .22, p.y) * smoothstep(-.42, -.12, p.y);
    if (staub) { float w = .0011 + .0016 * r.x + f * .0006; o.rgb += vec3(1., .80, .46) * amb * ex(dot(d, d) / (w * w)) * (.35 + .65 * sin(uT * (.4 + r.y) + r.x * 20.) * .5 + .3) * hoch * .9; continue; }
    float t = uT * (.9 + 1.4 * r.x) + r.y * 40., s = (uTeil.x > 2.5 ? .0056 : .0040) * (.75 + .5 * r.y) + .0021 * f; d = mat2(cos(t * .7), -sin(t * .7), sin(t * .7), cos(t * .7)) * d; d.x /= .30 + .70 * abs(sin(t * 1.3)); float a = smoothstep(s, s * .55, length(d * vec2(1.5, 1.))) * hoch * .9;
    vec3 fa = uTeil.x > 2.5 ? mix(vec3(.80, .27, .035), vec3(.42, .15, .04), r.x) * (amb * 1.5 + .02) : vec3(1., .88, .88) * (am * 1.25 + .03); o = vec4(mix(o.rgb, fa, a), max(o.a, a));
  }
  return o;
}
/** Land, Häuser und Himmel an der Stelle p. hi = Himmelsanteil, g = gemalter Himmel dort. */
vec3 szene(vec2 p, float lod, out float hi, out vec3 g) {
  vec2 m = ort(p); g = zug(m, lod); vec3 h = himmel(p, g); hi = 1.;
  if (m.y < uQ.y + 2.) return h;
  vec3 k = textureLod(tM, (m - uQ.xy) / uQ.zw, lod + uLod.x).rgb; hi = k.r; if (hi > .995) return h;
  vec3 c = land(laub(m), lod) * (1. + uFl * 1.5) + fenster(m, lod) * uFen.x;
  float fd = uW.x * (.45 + 1.1 * bank(p)), tief = max(.2, .35 + (k.g - .28) * 3.1), nb = 1. - ex((fd * 1.25 * ex(max(0., p.y - .12) / .30) + fd * .42) * tief);
  return mix(mix(c, nebelfarbe(p), nb), h, k.r);
}
/** Kleine Stufe des Fensterlichts, weich gelesen (kubisch): sonst stünde über den Dächern ein eckiger Fleck. */
vec3 weich(vec2 q, int l) {
  vec2 g = vec2(textureSize(tE, l)), t = q * g - .5, i = floor(t), f = t - i, u = 1. - f, w0 = u * u * u / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., w2 = 1. - w0 - w1 - w3, s0 = w0 + w1, s1 = w2 + w3;
  vec2 a = (i - .5 + w1 / s0) / g, b = (i + 1.5 + w3 / s1) / g; float z = float(l);
  return (textureLod(tE, a, z).rgb * s0.x + textureLod(tE, vec2(b.x, a.y), z).rgb * s1.x) * s0.y + (textureLod(tE, vec2(a.x, b.y), z).rgb * s0.x + textureLod(tE, b, z).rgb * s1.x) * s1.y;
}
/** Schein um die Fenster. In klarer Luft bleibt er am Haus, über den Dächern steht nur ein Hauch. */
vec3 schein(vec2 p, float luft) {
  vec2 m = ort(p), e = (m - uF.xy) / uF.zw, q = clamp(e, 0., 1.); float aus = ex(length((e - q) * uF.zw) / 60.) * uFen.y * mix(1., .30, luft); if (aus < .004) return vec3(0.);
  return (textureLod(tE, q, 3.).rgb * .20 + weich(q, 4) * .20 + weich(q, 5) * .24 + weich(q, 6) * .40) * aus;
}
float ringe(vec2 p) {
  float s = 0.;
  for (int i = 0; i < 2; i++) { vec2 q = p * (i == 0 ? 1. : 1.63) + float(i) * 13.7, g = floor(q); float z = hash(g) * 9., t = fract(uT * .8 + z), d = length(fract(q) - .3 - hash2(g + floor(uT * .8 + z) * 3.1) * .4); s += sin((d - t * .30) * 60.) * smoothstep(.05, 0., abs(d - t * .30)) * (1. - t); }
  return s;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uR.y - gl_FragCoord.y), m = uC.xy + px * uC.z, p = vec2(m.x - uA.x, uA.y - m.y) / uA.w; float hi; vec3 c, gr;
  if (m.y > uA.z) {
    // Wasser: das gemalte Spiegelbild, von Wellen bewegt, dazu Fenster, Mond, Sterne und Nebel als neue Spiegelungen
    float ufer = (uA.z - uA.y) / uA.w, z = -p.y - ufer + .068, t = uT; vec2 pl = vec2(p.x / z, .30 / z);
    vec2 n1 = texture(tN, pl * vec2(.055, .60) + vec2(t * .0050, t * .0085)).rg - .5, n2 = texture(tN, pl * vec2(.19, 1.9) + vec2(-t * .008, t * .015)).gr - .5;
    float wi = .10 + uW.w * 1.1, fern = smoothstep(.0, .10, z - .055), rg = uW.y > .01 ? ringe(vec2(p.x / z * 5.5, 1.7 / z)) * uW.y * fern : 0.;
    vec2 w = (n1 + n2 * .5) * wi * (.25 + fern) + rg * .05, q = vec2(p.x + w.x * .035, max(.028, -p.y + w.y * .16)), mq = ort(q);
    vec2 w2 = (n2 + n1.yx * .25) * wi * (.25 + fern) + rg * .05; c = land(m + vec2(w2.x * .012, w2.y * .030) * uA.w, wi * .5 + uW.y * .5);
    float R = mix(.86, .42, smoothstep(.06, .85, -p.y)), l1 = mq.y < uQ.y + 2. ? 1. : textureLod(tM, (mq - uQ.xy) / uQ.zw, 2. + wi + uLod.x).r;
    vec3 h0 = zug(mq, .6 + wi); c += max(vec3(0.), himmel(q, h0) - h0) * l1 * R;   // nur was am Himmel dazukommt, mit weichem Rand an den Dächern
    c += (fenster(mq, 1. + wi) * .62 + fenster(mq + vec2(0., n2.y * .05 * wi) * uF.zw, 2.6) * .5) * uFen.x * R + schein(q, l1) * R * .9 + rg * .05 * uLow;
    c = mix(c, nebelfarbe(vec2(p.x, 0.)), 1. - ex(uW.x * (.45 + 1.1 * bank(p)) * .58 * pow(.034 / (.034 - ufer - p.y), .6)));
  } else { c = szene(p, 0., hi, gr); c += schein(p, hi); }
  if (uW.y > .01) {
    float s = 0.; for (int i = 0; i < 3; i++) { float f = 1. + float(i) * .75; vec2 q = vec2(p.x - p.y * (.05 + uW.w * .12), -p.y) * vec2(78., 5.2) * f; q.y -= uT * (3.4 - float(i) * .5); q.y += hash(vec2(floor(q.x), 3. + float(i))) * 17.; vec2 g = floor(q), r = fract(q); s += step(.78, hash(g + float(i) * 31.)) * smoothstep(.5, .12, abs(r.x - .5)) * smoothstep(0., .3, r.y) * smoothstep(.9, .3, r.y) * (1. - float(i) * .25); }
    vec3 rf = mix(uLow, uMid, .5); c = mix(c, rf, uW.y * .14); c += (rf * .30 + .003) * s * uW.y;
  }
  if (uW.z > .01) {
    float s = 0.; for (int i = 0; i < 5; i++) { float f = float(i), g0 = .046 + f * .036, v = .035 + f * .030; vec2 q = vec2(p.x + sin(uT * (.32 + f * .06) + p.y * 3. + f * 2.) * (.016 + f * .006) - uT * uW.w * .05, p.y + uT * v) / g0, g = floor(q), r = hash2(g + f * 19.); float d = length(fract(q) - .2 - r * .6) * g0; s += step(1. - .48 * uW.z, hash(g + f * 7.)) * smoothstep(.0030 + f * .0015, .0005 + f * .0004, d) * (.8 - f * .1); }
    c = mix(c, mix(max(uLow, uMid) * 1.12 + .02, vec3(.115, .095, .085), uNacht), clamp(s, 0., 1.) * .84);
  }
  if (uTeil.y > .01) { vec4 t = teilchen(p); c = c * (1. - t.a) + t.rgb * (uTeil.x > 1.5 && uTeil.x < 2.5 || uTeil.x > 3.5 ? 1. : t.a); }
  c = mix(c, .85 + .15 * (1. - exp((.85 - c) / .15)), step(.85, c)); c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));   // die Bilder bleiben, wie sie sind, nur zusätzliches Licht läuft weich ins Weiß
  vec2 v = px / uR - .5; c *= 1. - dot(v, v) * .10; c += (hash(px + fract(uT) * 61.) - .5) * uKorn; o = vec4(c, 1.);
}`;
