// Compares the IK methods used in the lessons and checks the Jacobian against finite differences.
const K = require('../web/kin.js'), M = require('../web/methods.js'), D = K.DEF, assert = require('assert');
let worst = 0;
for (let i = 0; i < 2000; i++) { const q = [0, -90, -90].map(l => l + Math.random() * 180), J = M.jac(D, q), h = 1e-3;
  for (let j = 0; j < 3; j++) { const a = [...q], b = [...q]; a[j] += h; b[j] -= h; const A = M.joints(D, a)[3], B = M.joints(D, b)[3], s = 2 * h * Math.PI / 180; for (let k = 0; k < 2; k++) worst = Math.max(worst, Math.abs((A[k] - B[k]) / s - J[j][k])); } }
console.log('Jacobian vs finite difference, max', worst.toExponential(1), 'mm/rad'); assert(worst < 1e-3);
const B = M.bench(D, [110, -70, -70], +process.argv[2] || 1000);
console.table(B.map(b => ({ method: b.m, 'reach %': (b.reach * 100).toFixed(1), 'reach+safe %': (b.safe * 100).toFixed(1), 'median steps': b.n, 'us': b.us.toFixed(1), 'mean err mm': b.miss.toFixed(2) })));
assert(B[0].reach > 0.98 && B[0].reach === B[0].safe);
