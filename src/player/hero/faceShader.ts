/** Yüzün çizimi: göz, kaş ve ağız başın dinlenen yüzeyindeki yere göre (m) çizilir; dokuda yüz yoktur. Ölçüler assets-src/kahraman2/bas.py ile aynı. */
export const FACE_PARS = /* glsl */ `
varying vec3 vRest;
/** açıklık sağ, sol; gülen kısılma; kapak kavisi */ uniform vec4 uEyes;
/** bakış x, y (m); göz bebeği payı */ uniform vec3 uGaze;
/** kaş kalkışı sağ, sol; iç ucun inişi; çatılma */ uniform vec4 uBrow;
/** ağız açıklığı, eni, gülümseme, diş */ uniform vec4 uMouth;
vec3 tone(float r, float g, float b) { vec3 c = vec3(r, g, b) / 255.0; return c * c * (0.28 + 0.72 * c); }
float under(float d, float aa) { return clamp(0.5 - d / aa, 0.0, 1.0); }

// Yerel ölçü milimetre. Gözün dış köşesi yukarı kalkar, kirpik orada sivrilir.
vec3 eyeAt(vec3 c, vec2 p, float side, float open, float aa, inout float shine) {
  const float radius = 17.8;
  float t = (p.x - 0.8) / radius, x = clamp(t, -1.0, 1.0);
  float arch = pow(max(0.0, 1.0 - x * x), 0.72);
  float corner = 0.55 * x - 0.85;
  float up = corner + (11.7 - x * 1.4) * arch * uEyes.w;
  float low = corner + mix(-9.7, 5.4, uEyes.z) * arch;
  float lid = mix(low, up, open);
  float gap = lid - p.y;
  float span = 1.0 - smoothstep(0.82, 1.02, abs(t));
  float fold = gap + 5.0 - 1.3 * x;
  c *= 1.0 - vec3(0.08, 0.18, 0.20) * span * under(abs(fold) - 4.0, 6.0);
  c = mix(c, tone(157.0, 90.0, 67.0), 0.58 * span * under(abs(fold) - 0.41, aa) * smoothstep(0.1, 0.7, open));
  float inside = under(max(max(-gap, low - p.y), (abs(t) - 1.0) * radius), aa);
  if (inside > 0.0) {
    float shadow = smoothstep(0.5, 6.8, gap);
    vec3 white = mix(tone(151.0, 129.0, 134.0), tone(253.0, 246.0, 233.0), shadow);
    white *= 1.0 - vec3(0.07, 0.17, 0.18) * smoothstep(0.64, 1.0, abs(x));
    vec2 q = (p - vec2(-0.3, 0.35) - uGaze.xy * vec2(side, 1.0) * 1000.0) / vec2(9.3, 11.5);
    float r = length(q);
    vec3 iris = mix(tone(250.0, 190.0, 72.0), tone(160.0, 92.0, 28.0), smoothstep(-0.91, 0.38, q.y));
    float ray = atan(q.x, q.y);
    iris *= 1.0 + 0.12 * sin(ray * 16.0 + 1.5 * sin(ray * 7.0)) * smoothstep(0.32, 0.75, r);
    float crescent = under(abs(r - 0.70) - 0.10, 0.18) * smoothstep(0.1, 0.67, -q.y);
    iris = mix(iris, tone(255.0, 226.0, 128.0), 0.57 * crescent);
    iris = mix(iris, tone(70.0, 38.0, 16.0), smoothstep(0.78, 0.96, r));
    iris = mix(iris, tone(38.0, 24.0, 16.0), under(length(q * vec2(2.59, 2.08)) - uGaze.z, 0.17));
    iris *= mix(vec3(0.36, 0.36, 0.50), vec3(1.0), shadow);
    vec3 eye = mix(white, iris, under((r - 1.0) * 10.0, aa));
    float spark = under(length(q - vec2(side * 0.38, 0.36)) - 0.208, aa / 10.0)
                + 0.70 * under(length(q - vec2(-side * 0.52, -0.29)) - 0.106, aa / 10.0);
    spark *= smoothstep(0.2, 1.8, gap);
    c = mix(c, mix(eye, vec3(1.0), spark), inside);
    shine += spark * inside * open;
  }
  float outer = smoothstep(-0.91, 0.58, t);
  float taper = smoothstep(-1.09, -0.72, t) * (1.0 - smoothstep(0.71, 1.25, t));
  float thick = mix(1.10, 2.26, outer) * taper;
  float wing = max(t - 0.91, 0.0) * 8.0;
  float lash = under(abs(gap + 0.42 * thick + wing) - thick, aa);
  vec3 ink = mix(tone(108.0, 66.0, 54.0), tone(51.0, 34.0, 31.0), smoothstep(-1.0, -0.36, t));
  c = mix(c, ink, lash * smoothstep(0.0, 0.22, taper));
  float rim = under(abs(p.y - low + 0.2) - 0.54, aa);
  c = mix(c, tone(124.0, 76.0, 62.0), rim * smoothstep(-0.54, 0.58, t) * span * open);
  return c;
}

float oval(vec2 p, vec2 radius) {
  vec2 d = p / radius;
  return 1.0 - smoothstep(0.0, 1.0, dot(d, d));
}

// Alındaki gölge perçemin iki yanına açılır. Ölçüler burun ucuna göre mm.
vec3 complexion(vec3 c, vec2 p) {
  float center = 1.0 - smoothstep(46.0, 63.0, p.x);
  float brow = smoothstep(43.0, 68.0, p.y);
  vec3 peach = tone(249.0, 212.0, 180.0);
  c = mix(c, peach, center * (0.37 + 0.40 * brow));
  float fringe = 76.0 - 27.0 * (1.0 - smoothstep(6.0, 22.0, p.x))
                     - 33.0 * smoothstep(29.0, 60.0, p.x);
  float shade = smoothstep(fringe - 8.0, fringe + 6.0, p.y);
  c *= 1.0 - shade * vec3(0.13, 0.21, 0.22);
  float nose = oval(p, vec2(11.0, 15.0));
  c = mix(c, tone(241.0, 179.0, 143.0), 0.71 * nose);
  float underNose = oval(p + vec2(0.0, 6.0), vec2(7.0, 3.4));
  c *= 1.0 - vec3(0.16, 0.26, 0.31) * underNose;
  float nostril = oval(p - vec2(4.0, -5.2), vec2(1.3, 1.9));
  c = mix(c, tone(128.0, 65.0, 48.0), nostril * 0.43);
  return mix(c, tone(255.0, 239.0, 211.0), 0.52 * oval(p - vec2(0.6, 2.0), vec2(1.3, 2.3)));
}

vec3 drawFace(vec3 c, vec3 rest, out float shine) {
  shine = 0.0;
  if (rest.z > -0.012 || rest.y < 1.392 || rest.y > 1.555) return c;
  float aa = max(length(fwidth(rest.xy)) * 0.75, 1e-5), side = rest.x > 0.0 ? 1.0 : -1.0, ax = abs(rest.x);
  float face = smoothstep(1.392, 1.415, rest.y) * (1.0 - smoothstep(-0.047, -0.012, rest.z))
             * (1.0 - smoothstep(1.536, 1.555, rest.y));
  c = mix(c, complexion(c, vec2(ax, rest.y - 1.446) * 1000.0), face);
  if (abs(rest.y - 1.4765) < 0.027 && ax < 0.066) c = eyeAt(c, vec2(ax - 0.031, rest.y - 1.4755) * 1000.0, side, side > 0.0 ? uEyes.x : uEyes.y, aa * 1000.0, shine);
  float b = (ax - 0.0135 + uBrow.w * 0.003) / 0.036;
  if (b > -0.1 && b < 1.1) {
    float s = clamp(b, 0.0, 1.0), line = 1.5000 + 0.0230 * s * (1.0 - s) + 0.0010 * s + (side > 0.0 ? uBrow.x : uBrow.y) * 0.0075 - uBrow.z * 0.0078 * (1.0 - s) * (1.0 - s) + max(0.0, -uBrow.z) * 0.002 * s;
    float half_ = 0.0036 * smoothstep(-0.07, 0.10, b) * (1.0 - 0.80 * smoothstep(0.35, 1.05, b)), hair = 0.45 + 0.19 * sin((rest.x * side - rest.y * 0.9) * 2600.0);
    c = mix(c, mix(tone(104.0, 76.0, 56.0), tone(142.0, 112.0, 86.0), hair * (1.0 - smoothstep(0.0004, 0.0014, aa))), 0.94 * under(abs(rest.y - line) - half_, aa * 1.3) * step(b, 1.06));
  }
  float w = 0.0200 * uMouth.y, u = rest.x / w, m = 1.0 - min(1.0, u * u), y = rest.y - 1.4234;
  if (abs(u) < 1.25 && abs(y) < 0.03) {
    float roundLip = (1.0 - smoothstep(0.60, 0.87, uMouth.y)) * smoothstep(0.21, 0.5, uMouth.x);
    float mid = uMouth.z * 0.0035 * (u * u * (0.6 + 0.4 * u * u) - 0.40), top = mid + uMouth.x * mix(0.0036 * m, 0.011 * sqrt(m), roundLip), bottom = mid - uMouth.x * 0.0128 * pow(m, 0.72 - roundLip * 0.22);
    vec2 lip = vec2(rest.x, y - bottom + 0.004);
    c = mix(c, tone(255.0, 219.0, 193.0), 0.56 * oval(lip, vec2(0.008, 0.002)));
    c *= 1.0 - vec3(0.09, 0.20, 0.23) * oval(lip + vec2(0.0, 0.0035), vec2(0.011, 0.0024));
    float inner = under(max(y - top, bottom - y), aa) * smoothstep(0.02, 0.08, uMouth.x);
    if (inner > 0.0) {
      vec3 g = mix(tone(92.0, 34.0, 34.0), tone(140.0, 58.0, 54.0), 1.0 - smoothstep(bottom, top + 0.00001, y));
      g = mix(g, tone(214.0, 112.0, 102.0), under(length(vec2(rest.x * 0.62, y - bottom - 0.0002)) - 0.0056 * min(1.0, uMouth.x * 1.4), aa));
      float grit = smoothstep(0.6, 1.0, uMouth.w); g = mix(g, tone(250.0, 243.0, 234.0), max(under(top - 0.0046 * uMouth.w - y, aa) * step(0.01, uMouth.w), grit)); g = mix(g, tone(190.0, 160.0, 150.0), grit * under(abs(y - (top + bottom) * 0.5) - 0.0003, aa));
      c = mix(c, g, inner);
    }
    vec3 ink = mix(tone(157.0, 90.0, 71.0), tone(78.0, 41.0, 33.0), smoothstep(0.55, 1.0, abs(u)));
    float reach = 1.0 - smoothstep(0.95, 1.02, abs(u)), closed = 1.0 - smoothstep(0.03, 0.12, uMouth.x), stroke = 0.00048 + 0.00046 * smoothstep(0.6, 1.0, abs(u));
    float corner = under(length(vec2(abs(rest.x) - w, y - mid)) - 0.00082, aa);
    c = mix(c, ink, corner);
    c = mix(c, ink, reach * max(under(abs(y - top) - stroke, aa), (1.0 - closed) * 0.7 * under(abs(y - bottom) - 0.0004, aa)));
  }
  return c;
}`;
/** Çene: ağız açılınca alt yüz iner. */
export const JAW = 'if (position.z < 0.03 && position.y > 1.375) { float drop = (1.0 - smoothstep(1.406, 1.424, position.y)) * (1.0 - smoothstep(-0.035, 0.02, position.z)) * uMouth.x; transformed.y -= 0.0105 * drop; transformed.z += 0.0030 * drop; }';
