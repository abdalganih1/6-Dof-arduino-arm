"""Teach a small neural network the arm's IK (elbow up) and measure how far the gripper lands. Needs numpy only."""
import numpy as np
rng = np.random.default_rng(0)
D1, A2, A3, L = 115, 105, 115, 173

def fk(q):
    a = np.cumsum(np.radians(q), 1); l = np.array([A2, A3, L])
    return np.c_[(l*np.cos(a)).sum(1), D1 + (l*np.sin(a)).sum(1), np.degrees(a[:, 2])]

def poses(n):
    q = np.c_[rng.uniform(0, 180, 4*n), rng.uniform(-90, 0, 4*n), rng.uniform(-90, 90, 4*n)]
    p = fk(q); ok = (p[:, 0] > 20) & (p[:, 1] > 0)
    return p[ok][:n], q[ok][:n]

def features(p):  # position plus sin/cos of the pitch
    return np.c_[p[:, 0]/200, (p[:, 1] - 200)/200, np.cos(np.radians(p[:, 2])), np.sin(np.radians(p[:, 2]))]

sizes = [4, 64, 64, 3]
W = [rng.normal(0, 1/np.sqrt(a), (a, b)) for a, b in zip(sizes, sizes[1:])]; B = [np.zeros(b) for b in sizes[1:]]
P = W + B; m = [0*x for x in P]; v = [0*x for x in P]

def forward(x):
    h = [x]
    for i in range(3):
        x = h[-1] @ W[i] + B[i]; h.append(np.tanh(x) if i < 2 else x)
    return h

STEPS = 20000
for t in range(1, STEPS + 1):
    p, q = poses(256); h = forward(features(p)); g = 2*(h[-1] - q/90)/256
    gw, gb = [], []
    for i in (2, 1, 0):
        gw.insert(0, h[i].T @ g); gb.insert(0, g.sum(0)); g = (g @ W[i].T)*(1 - h[i]**2)
    lr = 3e-3*(1 - t/STEPS) + 1e-5
    for k, gr in enumerate(gw + gb):
        m[k] = .9*m[k] + .1*gr; v[k] = .999*v[k] + .001*gr**2
        P[k] -= lr*(m[k]/(1 - .9**t))/(np.sqrt(v[k]/(1 - .999**t)) + 1e-8)

p, q = poses(5000); e = np.hypot(*(fk(forward(features(p))[-1]*90) - p)[:, :2].T)
print(f'examples seen: {STEPS*256:,}  parameters: {sum(x.size for x in P):,}')
print(f'gripper error on 5,000 new targets: mean {e.mean():.1f} mm, 95% under {np.percentile(e, 95):.1f} mm, worst {e.max():.1f} mm')
