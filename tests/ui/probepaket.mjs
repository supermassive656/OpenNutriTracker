// Ein gemaltes Bilderpaket für die Tests. Das echte Foto liegt nur im privaten Repo.
export async function probepaket(page) {
  return page.evaluate(async () => {
    const W = 1430, H = 1683, MH = 761, X0 = 380, Y0 = 285, turm = [[600, 500, 270, 360], [1090, 370, 230, 490], [1390, 480, 200, 380]], fenster = [], mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
    for (const [x, y, w, h] of turm) for (let r = Math.floor(h / 28) - 1; r >= 0; r--) for (let k = 0; k < Math.floor(w / 34); k++) fenster.push([x + 10 + k * 34, y + 14 + r * 28, x + 28 + k * 34, y + 27 + r * 28]);
    const [p, a] = mk(W, H), [m, b] = mk(W, MH), [l, d] = mk(W / 2, MH / 2 | 0); a.translate(-X0, -Y0); b.translate(-X0, -Y0);
    const land = (c, haus, glas, baum, wand) => { for (const [x, y, w, h] of turm) { c.fillStyle = haus; c.fillRect(x, y, w, h); } c.fillStyle = glas; for (const [x0, y0, x1, y1] of fenster) c.fillRect(x0, y0, x1 - x0, y1 - y0); c.fillStyle = baum; for (let i = 0; i < 40; i++) { c.beginPath(); c.arc(360 + i * 40, 880 + (i * 37) % 50, 44, 0, 7); c.fill(); } c.fillRect(X0, 900, W, 100); c.fillStyle = wand; c.fillRect(X0, 995, W, 40); };
    a.fillStyle = '#dfe6ee'; a.fillRect(X0, Y0, W, H); land(a, '#c9cccb', '#39434a', '#3a4236', '#8a8478'); a.save(); a.translate(0, 2 * 1016); a.scale(1, -1); a.globalAlpha = 0.75; land(a, '#9a9c9a', '#2b3338', '#2a3028', '#6a655b'); a.restore();
    b.fillStyle = 'rgb(255 255 0)'; b.fillRect(X0, Y0, W, MH); land(b, 'rgb(0 130 0)', 'rgb(0 130 230)', 'rgb(0 97 0)', 'rgb(0 72 0)'); d.fillStyle = '#4a4a4a'; d.fillRect(0, 0, W, MH);
    const b64 = (c, t, q) => c.toDataURL(t, q).split(',')[1], himmel = [[0.74, 0.79, 0.86], [0.74, 0.79, 0.86]];
    const paket = { v: 1, mitte: 1095, achse: 1016, ufer: 1030, blick: { x: 1095, b: 1330, oben: -413 }, platte: [X0, Y0, W, H], maske: [X0, Y0, W, MH], licht: [470, 120, 1360, 940], platten: [{ id: 'winter', datei: 'winter.jpg', maske: 'winter.png', himmel }, { id: 'sommer', datei: 'winter.jpg', maske: 'winter.png', himmel }], jahr: [['winter', '11-15'], ['sommer', '05-01']], laternenlicht: 'laternen.png', fenster, nachbarn: [[841, 540, 848, 556]], laternen: [[989, 829, 1]], mond: [[1690, 700], [1700, 430], [1640, 110], [1530, -175]] };
    return { 'paket.json': btoa(JSON.stringify(paket)), 'winter.jpg': b64(p, 'image/jpeg', 0.8), 'winter.png': b64(m, 'image/png'), 'laternen.png': b64(l, 'image/png') };
  });
}
