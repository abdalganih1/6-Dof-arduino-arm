"""النموذج الرياضي للذراع، بأبسط شكل ممكن. الأطوال بالمليمتر والزوايا بالدرجات.
التشغيل:  python arm.py
"""
from math import sin, cos, atan2, acos, sqrt, hypot, radians, degrees

D1, A2, A3, L = 115, 105, 115, 173          # أطوال مقدّرة من الصورة، بدّلها بقياساتك
OFFSET = [90, 0, 90, 90, 90]                 # زاوية السيرفو = الزاوية الرياضية + هذا الرقم

S = lambda a: sin(radians(a))
C = lambda a: cos(radians(a))


def fk(t1, t2, t3, t4):
    """من الزوايا إلى مكان كل مفصل. يرجّع نقاط: الكتف، الكوع، الرسغ، رأس الملقط."""
    points, r, z = [(0, D1)], 0, D1
    for length, angle in [(A2, t2), (A3, t2 + t3), (L, t2 + t3 + t4)]:
        r, z = r + length * C(angle), z + length * S(angle)
        points.append((r, z))
    return [(r * C(t1), r * S(t1), z) for r, z in points]


def wrap(a):
    return (a + 180) % 360 - 180


def ik(x, y, z, phi):
    """من النقطة وميلان الملقط إلى الزوايا. يرجّع كل الحلول (كوع لفوق وكوع لتحت)."""
    t1 = degrees(atan2(y, x))                                    # 1) لفّة القاعدة
    r = hypot(x, y)                                              # 2) البعد الأفقي
    rw, zw = r - L * C(phi), z - D1 - L * S(phi)                 # 3) مكان الرسغ بالنسبة للكتف
    c3 = (rw**2 + zw**2 - A2**2 - A3**2) / (2 * A2 * A3)         # 4) قانون جيب التمام
    if abs(c3) > 1:
        return []                                                # النقطة برا مدى الذراع
    out = []
    for t3 in (-degrees(acos(c3)), degrees(acos(c3))):           # 5) حلّين للكوع
        t2 = degrees(atan2(zw, rw) - atan2(A3 * S(t3), A2 + A3 * C(t3)))   # 6) الكتف
        out.append([t1, t2, t3, wrap(phi - t2 - t3)])            # 7) الرسغ يكمّل الميلان
    return out


def servo(q):
    return [a + o for a, o in zip(q, OFFSET)]


def allowed(q):
    """هل كل السيرفوات بين 0 و180؟"""
    return all(0 <= s <= 180 for s in servo(q))


if __name__ == "__main__":
    import random
    print("FK:", [round(v, 1) for v in fk(0, 110, -70, -70)[-1]])
    for q in ik(200, -150, 25, -65):
        print("IK:", [round(v, 1) for v in q], "servo", [round(v, 1) for v in servo(q)], "OK" if allowed(q) else "برا المدى")
    worst = 0
    for _ in range(20000):                                       # الفحص: IK ثم FK لازم يرجّع نفس النقطة
        q = [random.uniform(-90, 90), random.uniform(0, 180), random.uniform(-90, 90), random.uniform(-90, 90)]
        p = fk(*q)[-1]
        for s in ik(*p, q[1] + q[2] + q[3]):
            worst = max(worst, max(abs(a - b) for a, b in zip(p, fk(*s)[-1])))
    print("أكبر خطأ بعد 20000 تجربة (مم):", worst)
