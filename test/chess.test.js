// node test/chess.test.js [x0 H s] : plans random carries on random positions and checks every pose
const C=require('../web/chess-plan.js'),K=require('../web/kin.js');const[x0=80,H=100,s=25,N=120]=process.argv.slice(2).map(Number);
let seed=5;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const S=C.setup(K.DEF,{s,x0,H}),sq=Object.keys(S.spots).filter(i=>i[1]!=='x');console.log('unreachable squares',S.reach().join()||'none');
const back='rnbqkbnr',start={};'abcdefgh'.split('').forEach((f,i)=>{start[f+1]=start[f+8]=back[i];start[f+2]=start[f+7]='p'});
const st={fail:0,hops:{},tight:0,neg:0,time:0,badpose:0,tilt:0,start:[]},t0=Date.now();
function run(occ,a,b){const jobs=[];if(occ[b])jobs.push({a:b,b:'bx0',t:occ[b]});jobs.push({a,b,t:occ[a]});const p=S.program(S.HOME,jobs,occ);if(p.bad){st.fail++;return p}
 st.hops[p.moves-jobs.length]=(st.hops[p.moves-jobs.length]||0)+1;if(p.worst<0)st.neg++;else if(p.worst<1)st.tight++;let grab;
 for(const g of p.segs){st.time+=C.time(g,90);for(const q of g.qs)if(K.check(S.D,q))st.badpose++;const e=g.qs[g.qs.length-1];if(g.grab)grab=e;if(g.drop){st.tilt=Math.max(st.tilt,Math.abs(K.fk(S.D,e).phi-K.fk(S.D,grab).phi),Math.abs(e[4]-grab[4]));const t=K.fk(S.D,e).tip,[x,y]=S.spots[g.drop];if(Math.hypot(t[0]-x,t[1]-y)>.01)st.badpose++}}return p}
for(const[a,b]of[['e2','e4'],['g1','f3'],['b8','c6'],['d7','d5'],['a7','a5'],['h2','h3'],['g8','f6']]){const p=run(start,a,b);st.start.push(a+b+':'+(p.bad||p.moves+'/'+p.worst.toFixed(1)))}
for(let i=0;i<N;i++){const occ={};const n=8+Math.floor(rnd()*20);for(let j=0;j<n;j++)occ[sq[Math.floor(rnd()*64)]]='ppprnbqk'[Math.floor(rnd()*8)];const o=Object.keys(occ),a=o[Math.floor(rnd()*o.length)];let b;do b=sq[Math.floor(rnd()*64)];while(b===a);run(occ,a,b)}
console.log(st,'ms per plan',((Date.now()-t0)/(N+7)).toFixed(0),'s per move',(st.time/(N+7)).toFixed(1));
if(st.fail||st.badpose||st.tilt>1e-6)process.exitCode=1;
