import { stripTypeScriptTypes } from "node:module"; import fs from "node:fs";
import { loadSandbox, runBattle, systemArenas } from "../../packages/engine/src/index.ts"; globalThis.VARIANT="slide";
const [,,set,N]=process.argv; const P="prototypes/version-two-api/", A="apps/web/src/samples/";
const F={G:["Guard",P+"1-guard"],S:["Scavenger",P+"2-scavenger"],B:["Bull",P+"3-bull"],H:["Hunter",A+"hunter"],D:["Dodger",A+"dodger"],W:["Wall-hugger",A+"wallHugger"],P:["Spinner",A+"spinner"],K:["Duck",A+"sittingDuck"]};
const robots=[...set].map((k,i)=>{const p=fs.readFileSync(F[k][1]+".ts","utf8"),j=stripTypeScriptTypes(p);return{name:F[k][0]+i,program:p,converted:{javascript:j,lines:j.split("\n").map((_,i)=>i+1)}}});
const sb=await loadSandbox(),len=[],T={},won=robots.map(()=>0),harm={};let n=0,lim=0,shield=0,errs=[];
for(const arena of systemArenas)for(let seed=1;seed<=+N;seed++){const r=runBattle({arena,robots,seed,timeLimit:4320},sb),t=globalThis.TALLY;n++;len.push(r.result.ticks);
 if(r.result.ended==="time-limit"&&!t.drainEnded)lim++;for(const k in t)if(typeof t[k]==="number"||typeof t[k]==="boolean")T[k]=(T[k]??0)+ +t[k];shield+=t.shieldTicks.reduce((a,b)=>a+b,0)/r.result.ticks/robots.length;
 for(const f of r.frames)for(const h of f.happened)if(h.type==="hit"&&h.by!==h.robot)harm[h.weapon]=(harm[h.weapon]??0)+h.damage;
 const f=r.result.ranking.filter(x=>x.place===1);for(const x of f)won[x.robot]+=1/f.length;for(const p of r.private)for(const l of p.log)if("note"in l)errs.push(l.message)}
len.sort((a,b)=>a-b);const q=p=>(len[Math.floor(len.length*p)]/24).toFixed(0);
console.log(`${set.padEnd(8)} n${n} len ${q(.1)}/${q(.5)}/${q(.9)}s limit ${lim} drain-ended ${T.drainEnded} won ${won.map((w,i)=>robots[i].name+" "+w.toFixed(0)).join(", ")} | dmg ${Object.entries(harm).map(([k,v])=>k+" "+(v/n).toFixed(0)).join(" ")} | per battle: charges ${(T.charges/n).toFixed(1)} rams ${(T.rams/n).toFixed(1)} mines ${(T.mines/n).toFixed(1)} minehits ${(T.mineHits/n).toFixed(1)} stopped ${(T.stopped/n).toFixed(0)} repairs ${(T.repairs/n).toFixed(1)} restocks ${(T.restocks/n).toFixed(1)} shield up ${(100*shield/n).toFixed(1)}% ${errs.length?"NOTES "+errs.length+" "+errs[0]:""}`);
