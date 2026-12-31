"""يرسم كل صور الدروس في docs/img.   pip install matplotlib numpy pillow arabic-reshaper python-bidi"""
import sys
from math import hypot, atan2, degrees, acos, sqrt
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.animation import FuncAnimation, PillowWriter
from matplotlib.patches import Arc, Circle, Rectangle, Wedge
import arabic_reshaper
from bidi.algorithm import get_display
sys.path.insert(0, str(Path(__file__).parent))
import arm
from arm import fk, ik, servo, allowed, S, C, D1, A2, A3, L

OUT = Path(__file__).parent.parent / "img"
BLUE, RED, GREEN, INK, GREY, WOOD = "#1338c8", "#c4270f", "#1c7d45", "#17130f", "#9a9187", "#c78f4f"
LINKS = [("#7a4b2a", "a2"), (BLUE, "a3"), ("#c25a00", "L")]
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 13, "axes.spines.top": False, "axes.spines.right": False, "savefig.dpi": 110, "figure.facecolor": "white"})
NATIVE = tuple(map(int, matplotlib.__version__.split(".")[:2])) >= (3, 11)  # من 3.11 بيرسم العربي صح لحاله
ar = lambda s: s if NATIVE else "\n".join(get_display(arabic_reshaper.reshape(x)) for x in s.split("\n"))
HOME, TARGET, PHI = [0, 110, -70, -70], (200, -150, 25), -65


def save(f, name):
    f.savefig(OUT / name, bbox_inches="tight", pad_inches=.15); plt.close(f); print(name)


def side(q):  # نقاط الذراع في مستواها: r أفقي و z عمودي
    return [(0, 0), (0, D1)] + [(p[0], p[2]) for p in fk(0, *q[1:])[1:]]


def draw(ax, q, alpha=1, names=True, lw=7):
    P = side(q); ax.plot([0, 0], [0, D1], color=INK, lw=lw + 2, alpha=alpha, solid_capstyle="round")
    for (c, n), a, b in zip(LINKS, P[1:], P[2:]):
        ax.plot([a[0], b[0]], [a[1], b[1]], color=c, lw=lw, alpha=alpha, solid_capstyle="round", zorder=3)
        if names: 
            d = np.subtract(b, a) / hypot(*np.subtract(b, a)); m = np.add(a, b) / 2 + 15 * np.array([-d[1], d[0]]); ax.text(*m, n, color=c, weight="bold", ha="center", va="center")
    for p in P[1:4]: ax.add_patch(Circle(p, 6.5, fc="white", ec=INK, lw=2, zorder=4, alpha=alpha))
    ax.plot(*P[4], "o", color=RED, ms=8, zorder=5, alpha=alpha); return P


def table(ax, x0, x1, y0, y1, grid=True):
    ax.set_aspect("equal"); ax.set_xlim(x0, x1); ax.set_ylim(y0, y1); ax.axhline(0, color=WOOD, lw=5, zorder=0)
    ax.set_xlabel("r (mm)"); ax.set_ylabel("z (mm)")
    if grid: ax.grid(color="#e9e3da", zorder=0)


def angle(ax, p, a, b, R, txt, color=INK, k=1.35):
    ax.add_patch(Arc(p, 2 * R, 2 * R, theta1=min(a, b), theta2=max(a, b), color=color, lw=2, zorder=6)); m = (a + b) / 2
    ax.text(p[0] + k * R * C(m), p[1] + k * R * S(m), txt, color=color, ha="center", va="center", weight="bold", zorder=7)


def f_measure():
    f, ax = plt.subplots(figsize=(13, 4.6)); ax.imshow(plt.imread(OUT / "photo-arm.jpg")); ax.axis("off")
    xs, n = [20, 463, 857, 1300, 1960], ["d1", "a2", "a3", "L"]; mm = 40.7 / 155.5
    for x in xs: ax.axvline(x, color=RED, lw=2, ymin=-.12, ymax=1, clip_on=False)
    for a, b, t, use in zip(xs, xs[1:], n, [D1, A2, A3, L]):
        ax.annotate("", (a, 495), (b, 495), arrowprops=dict(arrowstyle="<->", color=RED, lw=2), annotation_clip=False)
        ax.text((a + b) / 2, 545, f"{t}: {b - a} px\n{(b - a) * mm:.0f} → {use} mm", ha="center", va="top", color=INK, weight="bold")
    ax.annotate("", (1383, 205), (1383, 50), arrowprops=dict(arrowstyle="<->", color="white", lw=2.5)); ax.text(1465, 32, "~155 px = 40.7 mm", color="white", ha="center", weight="bold", bbox=dict(fc=BLUE, ec="none"))
    save(f, "01-measure.png")


def f_joints():
    f, (a, b) = plt.subplots(1, 2, figsize=(12, 5.4), width_ratios=[1.35, 1]); table(a, -90, 300, -15, 330, False); P = draw(a, HOME)
    for i, (p, t, d) in enumerate([((0, 45), "1", (-48, 0)), (P[1], "2", (-48, 0)), (P[2], "3", (-46, 14)), (P[3], "4", (0, 32)), ((P[3][0] + 62, P[3][1] - 36), "5", (-8, -28))]):
        a.text(p[0] + d[0], p[1] + d[1], t, color="white", ha="center", va="center", weight="bold", bbox=dict(boxstyle="circle", fc=INK)); 
    a.text(-85, 18, ar("القاعدة"), ha="left"); a.set_title(ar("من الجنب: محركات 2 و3 و4 بتطوي الذراع"))
    b.set_aspect("equal"); b.set_xlim(-120, 260); b.set_ylim(-200, 200); b.grid(color="#e9e3da"); b.add_patch(Circle((0, 0), 26, fc=INK)); 
    for t, al in [(0, .25), (-37, 1), (40, .25)]: b.plot([0, 200 * C(t)], [0, 200 * S(t)], color=BLUE, lw=8, alpha=al, solid_capstyle="round")
    angle(b, (0, 0), 0, -37, 80, "θ1", RED); b.set_xlabel("x (mm)"); b.set_ylabel("y (mm)"); b.set_title(ar("من فوق: محرك 1 بيلف كل الذراع")); save(f, "02-joints.png")


def f_sincos():
    f, ax = plt.subplots(figsize=(7.2, 5.2)); ax.set_aspect("equal"); ax.set_xlim(-20, 125); ax.set_ylim(-18, 85); ax.grid(color="#e9e3da"); t = 35; x, y = 100 * C(t), 100 * S(t)
    ax.plot([0, x], [0, 0], color=GREEN, lw=4); ax.plot([x, x], [0, y], color=RED, lw=4); ax.plot([0, x], [0, y], color=BLUE, lw=8, solid_capstyle="round"); angle(ax, (0, 0), 0, t, 25, "35°")
    ax.text(x / 2 - 6, y / 2 + 8, "100", color=BLUE, weight="bold", ha="center"); ax.text(x / 2, -9, f"100·cos 35° = {x:.1f}", color=GREEN, ha="center", weight="bold"); ax.text(x + 3, y / 2, f"100·sin 35°\n= {y:.1f}", color=RED, weight="bold", va="center"); save(f, "03-sin-cos.png")


def f_two():
    f, ax = plt.subplots(figsize=(8, 5.6)); ax.set_aspect("equal"); ax.set_xlim(-15, 230); ax.set_ylim(-15, 150); ax.grid(color="#e9e3da"); t2, t3 = 60, -40; e = (105 * C(t2), 105 * S(t2)); w = (e[0] + 115 * C(t2 + t3), e[1] + 115 * S(t2 + t3))
    ax.plot([0, e[0]], [0, e[1]], color=LINKS[0][0], lw=8, solid_capstyle="round"); ax.plot([e[0], w[0]], [e[1], w[1]], color=BLUE, lw=8, solid_capstyle="round")
    ax.plot([e[0], e[0] + 60 * C(t2)], [e[1], e[1] + 60 * S(t2)], "--", color=GREY); ax.plot([e[0], e[0] + 85], [e[1], e[1]], ":", color=GREEN, lw=2)
    angle(ax, (0, 0), 0, 60, 28, "60°"); angle(ax, e, 60, 20, 36, "-40°", RED, 1.4); ax.add_patch(Arc(e, 130, 130, theta1=0, theta2=20, color=GREEN, lw=2)); ax.text(e[0] + 82, e[1] + 11, "60-40 = 20°", color=GREEN, weight="bold")
    for p, n in [((0, 0), "(0, 0)"), (e, f"({e[0]:.1f}, {e[1]:.1f})"), (w, f"({w[0]:.1f}, {w[1]:.1f})")]: ax.plot(*p, "o", color=INK, ms=11, zorder=5); ax.text(p[0] + 6, p[1] - 13, n)
    save(f, "04-two-links.png")


def f_fk():
    f, ax = plt.subplots(figsize=(8.6, 6.6)); table(ax, -150, 290, -15, 335); P = draw(ax, HOME)
    for p, d, ha in zip(P[1:], [(14, -6), (-14, 6), (6, 18), (10, -6)], ["left", "right", "left", "left"]): ax.text(p[0] + d[0], p[1] + d[1], f"({p[0]:.1f}, {p[1]:.1f})", ha=ha)
    save(f, "05-fk-home.png")


def f_top():
    f, ax = plt.subplots(figsize=(7, 5.6)); ax.set_aspect("equal"); ax.set_xlim(-30, 260); ax.set_ylim(-185, 45); ax.grid(color="#e9e3da"); ax.plot([0, 200], [0, 0], color=GREEN, lw=4); ax.plot([200, 200], [0, -150], color=RED, lw=4); ax.plot([0, 200], [0, -150], color=BLUE, lw=8, solid_capstyle="round")
    ax.add_patch(Circle((0, 0), 14, fc=INK, zorder=5)); angle(ax, (0, 0), 0, -36.87, 55, "θ1 = -36.9°", INK, 1.62); ax.text(100, 8, "x = 200", color=GREEN, weight="bold", ha="center"); ax.text(206, -75, "y = -150", color=RED, weight="bold"); ax.text(78, -88, "r = 250", color=BLUE, weight="bold", ha="right"); ax.set_xlabel("x (mm)"); ax.set_ylabel("y (mm)"); save(f, "06-top-view.png")


def f_ring():
    f, ax = plt.subplots(figsize=(7.4, 7)); ax.set_aspect("equal"); ax.set_xlim(-240, 240); ax.set_ylim(-240, 240); rmin = sqrt(A2**2 + A3**2)
    ax.add_patch(Wedge((0, 0), A2 + A3, 0, 360, width=A2 + A3 - rmin, fc="#cfd8fb", ec=BLUE)); ax.plot(0, 0, "o", color=INK, ms=12)
    ax.annotate("", (220 * C(150), 220 * S(150)), (0, 0), arrowprops=dict(arrowstyle="->", color=BLUE, lw=2)); ax.text(-60, 52, "220", color=BLUE, weight="bold", ha="center"); ax.annotate("", (rmin * C(-50), rmin * S(-50)), (0, 0), arrowprops=dict(arrowstyle="->", color=RED, lw=2)); ax.text(20, -78, f"{rmin:.1f}", color=RED, weight="bold", ha="center")
    ax.text(0, 188, ar("الرسغ لازم يكون بالحلقة الزرقا"), ha="center", va="center", color=BLUE, weight="bold"); ax.text(0, 22, ar("الكتف"), ha="center"); ax.plot(176.9, 66.8, "o", color=GREEN, ms=11); ax.text(178, 82, "D = 189.1", ha="center", color=GREEN, weight="bold"); ax.set_xlabel("rw (mm)"); ax.set_ylabel("zw (mm)"); save(f, "07-ring.png")


Q = [s for s in ik(*TARGET, PHI) if allowed(s)][0]; WR, WZ = 250 - L * C(PHI), 25 - L * S(PHI)


def f_wrist():
    f, ax = plt.subplots(figsize=(8.4, 6)); table(ax, -40, 320, -15, 260); ax.plot([0, 0], [0, D1], color=INK, lw=9); ax.plot([WR, 250], [WZ, 25], color=LINKS[2][0], lw=8, solid_capstyle="round"); ax.plot([WR, 250], [WZ, WZ], color=GREEN, lw=3, ls="--"); ax.plot([250, 250], [WZ, 25], color=RED, lw=3, ls="--")
    ax.plot(250, 25, "o", color=RED, ms=11); ax.plot(WR, WZ, "o", color=BLUE, ms=11); ax.plot(0, D1, "o", color=INK, ms=11); ax.text(258, 28, ar("الهدف") + "\n(250, 25)", color=RED, va="center"); ax.text(WR - 10, WZ + 4, ar("الرسغ") + f"\n({WR:.1f}, {WZ:.1f})", color=BLUE, ha="right", weight="bold"); ax.text(12, D1 - 8, ar("الكتف") + "\n(0, 115)", va="center")
    ax.text(WR + 4, WZ + 7, f"L·cos φ = {L * C(PHI):.1f}", color=GREEN, ha="left"); ax.text(256, 110, f"L·sin φ\n= {L * S(PHI):.1f}", color=RED); ax.text(200, 95, "L = 173", color=LINKS[2][0], weight="bold", ha="right"); save(f, "08-wrist.png")


def f_triangle():
    P = side(Q); f, ax = plt.subplots(figsize=(8.6, 6)); ax.set_aspect("equal"); ax.set_xlim(-45, 235); ax.set_ylim(95, 262); s, e, w = P[1:4]
    ax.fill(*zip(s, e, w), color="#eef1ff"); ax.plot(*zip(s, e), color=LINKS[0][0], lw=8, solid_capstyle="round"); ax.plot(*zip(e, w), color=BLUE, lw=8, solid_capstyle="round"); ax.plot(*zip(s, w), "--", color=GREEN, lw=3); ax.plot([0, 90], [D1, D1], ":", color=GREY, lw=2); d = 50; ax.plot([e[0], e[0] + d * C(Q[1])], [e[1], e[1] + d * S(Q[1])], ":", color=GREY, lw=2)
    g = degrees(atan2(w[1] - s[1], w[0])); angle(ax, s, 0, g, 62, "γ 20.7°", GREEN, 1.32); angle(ax, s, g, Q[1], 34, "32.3°", LINKS[0][0], 1.6); angle(ax, e, Q[1], Q[1] + Q[2], 30, "θ3 = -61.6°", RED, 2.1)
    ax.text(18, 165, "a2 = 105", color=LINKS[0][0], weight="bold", ha="right"); ax.text(122, 200, "a3 = 115", color=BLUE, weight="bold"); ax.text(112, 143, "D = 189.1", color=GREEN, weight="bold")
    for p, n, o in [(s, "الكتف", (-8, -9)), (e, "الكوع", (-22, 8)), (w, "الرسغ", (0, 9))]: ax.plot(*p, "o", color=INK, ms=11, zorder=6); ax.text(p[0] + o[0], p[1] + o[1], ar(n), ha="center")
    ax.axis("off"); save(f, "09-triangle.png")


def f_solutions():
    f, axs = plt.subplots(1, 2, figsize=(12.5, 5), sharey=True)
    for ax, q in zip(axs, ik(*TARGET, PHI)):
        ok = allowed(q); table(ax, -40, 300, -25, 260); draw(ax, q); s = servo(q); ax.set_title(ar(("مقبول: " if ok else "مرفوض: ") + ("الكوع لفوق" if q[2] < 0 else "الكوع لتحت")), color=GREEN if ok else RED, weight="bold"); ax.text(130, 246, "servo: " + "  ".join(f"{v:.0f}°" for v in s), ha="center", fontsize=12)
    save(f, "10-two-solutions.png")


def f_pitch():
    f, ax = plt.subplots(figsize=(8.4, 6)); table(ax, -60, 300, -15, 290)
    for p, c in zip([-70, -65, -60, -55], ["#0b1f7a", BLUE, "#6d86ee", "#a9b7f5"]):
        P = side([s for s in ik(*TARGET, p) if allowed(s)][0]); ax.plot(*zip(*P[1:]), color=c, lw=5, marker="o", label=f"φ = {p}°")
    ax.plot([0, 0], [0, D1], color=INK, lw=9); ax.plot(250, 25, "o", color=RED, ms=12, zorder=9); ax.legend(frameon=False); save(f, "11-pitch.png")


ease = lambda u: 10 * u**3 - 15 * u**4 + 6 * u**5


def paths(n=80):
    a, b = np.array(HOME, float), np.array(Q); p0, p1 = np.array(fk(*a)[-1]), np.array(TARGET, float); J, K, prev = [], [], a
    for u in np.linspace(0, 1, n + 1):
        s = ease(u); J.append(a + (b - a) * s); c = ik(*(p0 + (p1 - p0) * s), -30 + (PHI + 30) * s); prev = min((x for x in c if allowed(x)), key=lambda x: max(abs(np.subtract(x, prev)))); K.append(prev)
    return np.array(J), np.array(K)


def f_ease():
    u = np.linspace(0, 1, 200); f, (a, b) = plt.subplots(1, 2, figsize=(11, 4)); a.plot(u, u, "--", color=GREY, lw=2, label=ar("سرعة ثابتة")); a.plot(u, ease(u), color=BLUE, lw=3, label=ar("حركة ناعمة")); a.legend(frameon=False); a.set_title(ar("قديش قطعنا من الطريق")); b.plot(u, 0 * u + 1, "--", color=GREY, lw=2); b.plot(u, 30 * u**2 - 60 * u**3 + 30 * u**4, color=BLUE, lw=3); b.set_title(ar("السرعة")); b.set_ylim(0, 2.1); b.annotate("1.875", (.5, 1.875), (.62, 1.95), color=BLUE, weight="bold")
    for x in (a, b): x.set_xlabel(ar("الوقت (من 0 لـ 1)")); x.grid(color="#e9e3da")
    save(f, "12-ease.png")


def f_path():
    J, K = paths(); f, (a, b) = plt.subplots(1, 2, figsize=(13, 5)); N = ["θ1", "θ2", "θ3", "θ4"]
    for M, c, n in [(K, BLUE, "خط مستقيم"), (J, "#c25a00", "أقصر حركة محركات")]: p = np.array([fk(*q)[-1] for q in M]); a.plot(p[:, 1], p[:, 2], color=c, lw=3, label=ar(n))
    a.plot([0, -150], [201.1, 25], "o", color=RED, ms=9); a.set_aspect("equal"); a.set_xlabel("y (mm)"); a.set_ylabel("z (mm)"); a.grid(color="#e9e3da"); a.legend(frameon=False); a.set_title(ar("طريق رأس الملقط، من قدّام"))
    t = np.linspace(0, 1.61, len(K)); col = ["#7a4b2a", BLUE, RED, GREEN]
    for j in range(4): y = K[:, j] + arm.OFFSET[j]; b.plot(t, y, color=col[j], lw=3); b.text(1.64, y[-1] + (5 if j == 0 else -5 if j == 1 else 5 if j == 3 else -5), ar(f"محرك {j + 1}"), color=col[j], va="center", weight="bold")
    b.set_ylim(0, 180); b.set_yticks([0, 45, 90, 135, 180]); b.set_xlabel(ar("الوقت بالثواني")); b.set_ylabel(ar("زاوية السيرفو بالدرجات")); b.grid(color="#e9e3da"); b.set_title(ar("شو بيعمل كل محرك على الخط المستقيم")); save(f, "13-path.png")
    p = np.array([fk(*q)[-1] for q in K]); lin = p[0] + (p[-1] - p[0]) * np.clip(((p - p[0]) @ (p[-1] - p[0]) / np.sum((p[-1] - p[0])**2))[:, None], 0, 1); assert np.abs(p - lin).max() < 1e-6
    T = max(np.abs(np.diff(K, axis=0)).max(axis=1)) * 80 / 90; print("  T =", round(T, 3)); assert abs(T - 1.607) < .01


def f_gif():
    _, K = paths(44); f = plt.figure(figsize=(6.2, 5)); ax = f.add_subplot(projection="3d"); f.subplots_adjust(0, 0, 1, 1); tr = np.array([fk(*q)[-1] for q in K]); seq = list(range(45)) + [44] * 8
    def fr(i):
        ax.clear(); ax.set_xlim(-40, 260); ax.set_ylim(-190, 110); ax.set_zlim(0, 300); ax.set_box_aspect((1, 1, 1)); ax.view_init(24, -62); ax.set_xlabel("x"); ax.set_ylabel("y"); ax.set_zlabel("z"); P = [(0, 0, 0)] + fk(*K[i]); ax.plot([0, 0], [0, 0], [0, D1], color=INK, lw=8)
        for (c, _), a, b in zip(LINKS, P[1:], P[2:]): ax.plot(*zip(a, b), color=c, lw=6, marker="o", mfc="white", mec=INK, ms=7)
        ax.plot(*tr[:i + 1].T, color=RED, lw=2.5); ax.scatter(*TARGET, color=RED, s=60); s = servo(K[i]); ax.text2D(.03, .93, "servo  " + "  ".join(f"{v:.0f}°" for v in s), transform=ax.transAxes)
    FuncAnimation(f, fr, seq).save(OUT / "14-motion.gif", PillowWriter(fps=16), dpi=80); plt.close(f); print("14-motion.gif")


def ok_pose(r, z, phi, H):  # نفس شروط الموقع: كوع لفوق، مدى السيرفوات، بدون خبط بالطاولة أو القاعدة
    if not (sol := ik(r, 0, z - H, phi)): return False
    q = sol[0]
    if not allowed(q): return False
    P = [(p[0], p[2] + H) for p in fk(*q)]
    if P[1][1] < 28 or P[2][1] < 28 or P[3][1] < 0: return False
    for a, b in zip(P[1:], P[2:]):
        for i in range(1, 9):
            x, y = np.add(a, np.subtract(b, a) * i / 8)
            if abs(x) < 48 and y < D1 + H - 15: return False
    return True


def reachable(r, H):  # بيدق وملك: مسك، ورفع 8 مم، ووصول لارتفاع النقل
    for g in (13.5, 28):
        z = 8 + g
        if not any(ok_pose(r, z, p, H) and ok_pose(r, z + 8, p, H) for p in range(-135, -29, 3)): return False
        if not any(ok_pose(r, 62 + g, p, H) for p in range(-175, 25)): return False
    return True


def f_chess():
    f, axs = plt.subplots(1, 2, figsize=(11.5, 5.6))
    for ax, H, want in zip(axs, (0, 100), (52, 64)):
        n = 0
        for i in range(8):
            for j in range(8):
                x, y = 80 + (j + .5) * 25, (3.5 - i) * 25; ok = reachable(hypot(x, y), H); n += ok; ax.add_patch(Rectangle((i, j), 1, 1, fc=("#cfe6d6" if (i + j) % 2 else "#8cc3a0") if ok else "#e2917f", ec="white")); 
                if not ok: ax.text(i + .5, j + .5, "×", ha="center", va="center", fontsize=18, color="#7a1405")
        ax.set_xlim(0, 8); ax.set_ylim(-1.9, 8); ax.set_aspect("equal"); ax.set_xticks(np.arange(8) + .5, "abcdefgh"); ax.set_yticks(np.arange(8) + .5, range(1, 9)); ax.tick_params(length=0); [s.set_visible(False) for s in ax.spines.values()]; ax.xaxis.tick_top(); ax.add_patch(Rectangle((3.4, -1.7), 1.2, 1.2, fc=INK)); ax.text(4.8, -1.1, ar("الذراع"), va="center"); ax.set_title(ar(f"ارتفاع القاعدة {H} مم: {n} مربع من 64"), pad=26); print("  H", H, n); assert n == want
    save(f, "15-chess-reach.png")


def f_chess_pitch():
    f, ax = plt.subplots(figsize=(9, 5)); z = 21.5
    for r in range(8):
        x = 80 + (r + .5) * 25; d = hypot(x, 12.5); g = [p for p in range(-135, -29, 3) if ok_pose(d, z, p, 100) and ok_pose(d, z + 8, p, 100)]; ax.barh(r, g[-1] - g[0], left=g[0], color=BLUE if r in (0, 1, 7) else "#a9b7f5", height=.6); ax.text(g[-1] + 1.5, r, f"{g[0]}° .. {g[-1]}°", va="center", fontsize=11, bbox=dict(fc="white", ec="none", pad=1), zorder=5)
        if r in (0, 3, 7): print("  d", r + 1, g[0], g[-1])
    ax.axvline(-90, color=INK, ls=":"); ax.text(-90, 7.75, ar("عمودي لتحت"), ha="center"); ax.set_yticks(range(8), [f"d{i}" for i in range(1, 9)]); ax.set_xlabel("φ (°)"); ax.set_xlim(-130, -20); ax.grid(axis="x", color="#e9e3da"); save(f, "16-chess-pitch.png")


if __name__ == "__main__":
    for g in list(globals()):
        if g.startswith("f_") and (len(sys.argv) < 2 or g[2:] in sys.argv[1:]): globals()[g]()
