// node test/kin.test.js : FK against the DH matrices, and IK back through FK, on random poses
const K=require('../web/kin.js'),D={...K.DEF,a1:7};let e1=0,e2=0,miss=0;
const rnd=()=>K.LO.map((l,j)=>l+Math.random()*(K.HI[j]-l));
for(let i=0;i<20000;i++){const q=rnd(),f=K.fk(D,q),T=K.T05(D,q);for(let k=0;k<3;k++)e1=Math.max(e1,Math.abs(T[k][3]-f.tip[k]));
 const s=K.ik(D,f.tip,f.phi,q[4]);if(!s.some(c=>K.dist(c,q)<1e-3))miss++;for(const c of s){const g=K.fk(D,c).tip;e2=Math.max(e2,Math.hypot(...g.map((v,k)=>v-f.tip[k])))}}
console.log('FKvsDH',e1,'FK(IK)',e2,'orig pose not recovered',miss);
if(e1>1e-6||e2>1e-3||miss)process.exit(1);
