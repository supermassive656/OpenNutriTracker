// Ein gemaltes Bilderpaket für die Tests. Die echten Bilder liegen nur im privaten Repo.
export async function probepaket(page) {
  return page.evaluate(async () => {
    const W = 952, H = 1125, k = 0.5, MH = 550, Y0 = 760, HO = -330, HH = 930, turm = [[373, 890, 410, 610], [876, 900, 375, 600], [1267, 1010, 322, 480]], fenster = [];
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.scale(k, k); return [c, x]; };
    for (const [x, y, w, h] of turm) for (let r = Math.floor(h / 40) - 1; r >= 0; r--) for (let i = 0; i < Math.floor(w / 46); i++) fenster.push([x + 12 + i * 46, y + 18 + r * 40, x + 40 + i * 46, y + 36 + r * 40]);
    const verlauf = (c, y0, y1, f) => { const g = c.createLinearGradient(0, y0, 0, y1); f.forEach((x, i) => g.addColorStop(i / (f.length - 1), x)); return g; };
    const land = (c, haus, glas, baum, wiese) => { for (const [x, y, w, h] of turm) { c.fillStyle = haus; c.fillRect(x, y, w, h); } c.fillStyle = glas; for (const [x0, y0, x1, y1] of fenster) c.fillRect(x0, y0, x1 - x0, y1 - y0); c.fillStyle = baum; for (let i = 0; i < 40; i++) { c.beginPath(); c.arc(i * 52, 1470 + (i * 37) % 50, 56, 0, 7); c.fill(); } c.fillStyle = wiese; c.fillRect(0, 1500, 1904, 340); };
    const bild = (oben, unten, l, w, lampe) => {
      const [p, a] = mk(W, H), [h, b] = mk(W, HH); b.translate(0, -HO); b.fillStyle = verlauf(b, HO, 1530, [oben, unten]); b.fillRect(0, HO, 1904, 1860); a.fillStyle = verlauf(a, HO, 1530, [oben, unten]); a.fillRect(0, 0, 1904, 2250); land(a, ...l);
      a.save(); a.translate(0, 2 * 1670); a.scale(1, -1); land(a, ...w); a.restore(); a.fillStyle = w[3]; a.fillRect(0, 1842, 1904, 12);
      if (lampe) for (const x of [130, 743, 1147, 1537]) { const r = a.createRadialGradient(x, 1455, 2, x, 1455, 150); r.addColorStop(0, 'rgb(255 190 90)'); r.addColorStop(0.1, 'rgb(230 120 40 / .7)'); r.addColorStop(1, 'rgb(230 120 40 / 0)'); a.fillStyle = r; a.fillRect(x - 150, 1305, 300, 300); }
      return [p, h];
    };
    const b64 = (c, t, q) => c.toDataURL(t, q).split(',')[1], [tl, th] = bild('#7fa6c6', '#e8e4d8', ['#c9cccb', '#39434a', '#3a4236', '#8a8478'], ['#9a9c9a', '#2b3338', '#2a3028', '#5d6a72']), [nl, nh] = bild('#03060c', '#1b3f55', ['#2b2c2e', '#0c0f12', '#17130d', '#1d1a16'], ['#15171a', '#07090b', '#0b0907', '#0a1016'], true);
    const [m, c] = mk(W, MH); c.translate(0, -Y0); c.fillStyle = 'rgb(255 230 0)'; c.fillRect(0, Y0, 1904, 1100); land(c, 'rgb(0 130 0)', 'rgb(0 130 230)', 'rgb(0 105 0)', 'rgb(0 90 0)');
    const frei = '9'.repeat(fenster.length), tag = { datei: 'tag.jpg', himmel: 'tag-himmel.jpg', farben: [[0.21, 0.38, 0.56], [0.45, 0.55, 0.62], [0.78, 0.76, 0.68]], text: [0.3, 0.36, 0.44, 0.5], nacht: 0, gold: 0.3, frei }, nacht = { datei: 'nacht.jpg', himmel: 'nacht-himmel.jpg', farben: [[0.001, 0.002, 0.004], [0.004, 0.018, 0.035], [0.011, 0.05, 0.09]], text: [0.002, 0.003, 0.006, 0.012], nacht: 1, gold: 0, frei };
    const lauf = [{ ab: 0, frueh: [[-7, ['nacht']], [3, ['tag']]], spaet: [[-7, ['nacht']], [3, ['tag', 'tag2']]] }, { ab: 0.6, frueh: [[-7, ['nacht']], [1, ['tag2']]], spaet: [[-7, ['nacht']], [1, ['tag2']]] }];
    const paket = { v: 3, mitte: 952, achse: 1670, ufer: 1848, einheit: 1353, blick: { x: 952, b: 1800, oben: -306, hoch: 580 }, land: [0, 0, 1904, 2250], himmel: [0, HO, 1904, 1860], maske: { datei: 'maske.png', lage: [0, Y0, 1904, 1100] }, licht: [200, 560, 1704, 1010], bilder: { tag, nacht, tag2: tag }, saisons: [{ id: 'winter', laeufe: lauf }, { id: 'sommer', laeufe: lauf }], jahr: [['winter', '11-15'], ['sommer', '05-01']], fenster, nachbarn: [[840, 1057, 869, 1072]], mond: [[1730, 1190], [1772, 820], [1716, 420], [1585, 55]] };
    return { 'paket.json': btoa(JSON.stringify(paket)), 'tag.jpg': b64(tl, 'image/jpeg', 0.8), 'tag-himmel.jpg': b64(th, 'image/jpeg', 0.8), 'nacht.jpg': b64(nl, 'image/jpeg', 0.8), 'nacht-himmel.jpg': b64(nh, 'image/jpeg', 0.8), 'maske.png': b64(m, 'image/png') };
  });
}
