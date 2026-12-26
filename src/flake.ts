// Snowflake design and rasterising. Pure and deterministic: a seed always gives the same flake.
// Changing the order or number of r() calls in design() changes every existing flake.

export type Axial = [q: number, r: number];
type Stage = 'D' | 'P' | 'S' | 'F'; // dendrite, plate, stub, fern
/** Growth time per unit length at each branch level. Arms run ahead and finer branches fill in more slowly. */
export const PACE=[0.7,1,1.6,2.4,2.4];
/** start: when it begins growing. A branch starts when its parent's growing tip passes it. */
type Seg = [x1: number, y1: number, x2: number, y2: number, level: number, start: number];
interface Plate { x: number; y: number; start: number; rp: number; ridge: boolean; spokes: boolean; rings: number }
export interface Design { segs: Seg[]; plates: Plate[]; stages: Stage[]; seed: string; ink: number; boost: number; conv: boolean }
export interface RenderOptions {
  /** soft edge band in cells, 0 = hard edges */ dither?: number;
  /** twig tip fade 0..1 */ fade?: number;
  /** solid plate fill 0..1 */ tone?: number;
  /** how much lighter each finer branch level gets, 0..1 */ shade?: number;
}
type Prepared = ReturnType<typeof prepare>;

// Normalized geometry (arm length = 1), rendered onto a hex pixel lattice.
export const S3=Math.sqrt(3);
const D60=Math.PI/3,D30=Math.PI/6,T30=Math.tan(D30);
export function hash(s: string){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0}
export function rng(a: number){return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const NORM: [number,number][]=[];for(let k=0;k<6;k++)NORM.push([Math.cos(D30+k*D60),Math.sin(D30+k*D60)]);

// Design is built in the 0-30 degree wedge, arm along +x, arm length 1.
export function design(seed: string,boost=0,conv=false): Design {
  const r=rng(hash(seed)),U=(a: number,b: number)=>a+r()*(b-a),pick=<T,>(a: T[])=>a[Math.floor(r()*a.length)];
  const segs: Seg[]=[],plates: Plate[]=[];
  // envelope: hexagon (pinch 0) to star (pinch ~0.5), with optional waist
  const env={pinch:U(0,0.5),waist:r()<0.35?U(0.05,0.2):0,waistAt:U(0.4,0.7)};
  const E=(x: number,y: number)=>{const th=Math.atan2(y,x),f=th/D30;let e=Math.cos(D30)/Math.cos(th-D30);e*=1-env.pinch*f*f;
    const d=Math.hypot(x,y);if(env.waist){const z=(d-env.waistAt)/0.12;e*=1-env.waist*Math.exp(-z*z)*f;}return e;};
  const inside=(x: number,y: number,m: number)=>y>=m&&y<=x*T30-m/Math.cos(D30)&&Math.hypot(x,y)<=E(x,y)-m*0.5;
  // longest length from (x,y) in direction a that stays inside wedge + envelope
  function reach(x: number,y: number,a: number,m: number){const c=Math.cos(a),s=Math.sin(a);let L=0,st=0.02;
    while(L<1.2&&(L+st<3*m||inside(x+(L+st)*c,y+(L+st)*s,m)))L+=st;
    if(L<=3*m+st&&!inside(x+L*c,y+L*s,m))return 0;
    for(let i=0;i<4;i++){st/=2;if(inside(x+(L+st)*c,y+(L+st)*s,m))L+=st;}return L;}
  const M=0.025; // margin from wedge edges (normalized)
  // growth stages along the arm
  const stages=pick<Stage[]>([['D','D','D'],['P','D','D'],['D','P','D'],['D','D','P'],['S','D','D'],['P','D','P'],['D','S','D'],['D','D','F'],['P','S','D']]);
  const bounds=[0];let acc=0;const ws=stages.map(()=>U(0.7,1.3)),tot=ws.reduce((a,b)=>a+b,0);
  ws.forEach(w=>{acc+=w/tot;bounds.push(acc);});
  const stageAt=(t: number)=>{for(let i=0;i<stages.length;i++)if(t<=bounds[i+1])return stages[i];return stages[stages.length-1];};
  const st={fill1:U(0.7,0.98),fill2:U(0.45,0.85),fill3:U(0.35,0.7),gap1:U(0.08,0.13),gap2:U(0.055,0.085),gap3:U(0.04,0.06),ratio2:U(0.35,0.7),ratio3:U(0.3,0.6),p3:U(0.3,1),
    both:r()<0.75,tipPlate:r()<0.25,ridge:r()<0.7,rings:Math.floor(U(0,3)),gap4:U(0.028,0.04),ratio4:U(0.3,0.55),fill4:U(0.3,0.6),p4:U(0.2,0.9),lvMax:4};
  if(boost<0){const b=-boost;st.fill2*=Math.pow(0.85,b);st.fill3*=Math.pow(0.85,b);st.p3*=Math.pow(0.75,b);st.p4*=Math.pow(0.7,b);st.gap2*=Math.pow(1.15,b);st.gap3*=Math.pow(1.15,b);st.gap1*=Math.pow(1.06,b);}
  if(boost>0){const b=boost;st.fill1=Math.min(0.98,st.fill1+0.08*b);st.fill2=Math.min(0.95,st.fill2+0.12*b);st.fill3=Math.min(0.85,st.fill3+0.1*b);
    st.ratio2=Math.min(0.8,st.ratio2+0.1*b);st.ratio3=Math.min(0.7,st.ratio3+0.08*b);st.p3=Math.min(1,st.p3+0.3*b);st.p4=Math.min(1,st.p4+0.25*b);
    st.gap2*=Math.pow(0.88,b);st.gap3*=Math.pow(0.88,b);if(b>=2)st.both=true;}
  if(conv){for(let i=0;i<stages.length;i++)if(stages[i]==='S')stages[i]='D';}
  segs.push([0,0,1,0,0,0]);
  // center plate
  const core=r()<0.65?U(0.08,0.24):0;
  if(core)plates.push({x:0,y:0,start:0,rp:core,ridge:core>0.1,spokes:true,rings:core>0.15?st.rings:0});
  function branch(x: number,y: number,a: number,lv: number,fill: number,cap?: number,start=x*PACE[0]){
    const L=Math.min(reach(x,y,a,M)*fill,cap||9);if(L<0.025)return;
    const x2=x+L*Math.cos(a),y2=y+L*Math.sin(a);segs.push([x,y,x2,y2,lv,start]);const at=(t: number)=>start+t*L*PACE[lv];
    if(lv===1&&st.tipPlate&&L>0.2){const rp=Math.min(L*0.18,0.05);plates.push({x:x2,y:y2,start:at(1),rp,ridge:rp>0.035,spokes:true,rings:0});}
    if(lv>=st.lvMax)return;
    const gap=lv===1?st.gap2:lv===2?st.gap3:st.gap4,n=Math.floor(L*0.85/gap);
    for(let i=0;i<n;i++){
      const t=0.15+(i+U(0.25,0.75))/n*0.8,bx=x+(x2-x)*t,by=y+(y2-y)*t;
      if(lv===2&&r()>st.p3)continue;
      if(lv===3&&r()>st.p4)continue;
      const f=(lv===1?st.fill2:lv===2?st.fill3:st.fill4)*U(0.85,1.15),cap=L*(1-t)*(lv===1?st.ratio2:lv===2?st.ratio3:st.ratio4)*U(0.85,1.15);
      branch(bx,by,a+D60,lv+1,f,cap,at(t));
      if(st.both||lv===2)branch(bx,by,a-D60,lv+1,f,cap*U(0.7,1),at(t));
    }
  }
  const start=Math.max(core*1.05,0.1),n1=Math.floor((0.95-start)/st.gap1);
  for(let i=0;i<n1;i++){
    const x=start+(i+U(0.3,0.7))*st.gap1,sg=stageAt(x);
    if(sg==='D')branch(x,0,D60,1,st.fill1*U(0.9,1.08));
    else if(sg==='S')branch(x,0,D60,3,st.fill1*0.35);
    else if(sg==='F'){branch(x,0,D60,2,st.fill1*0.8);}
    else if(sg==='P'&&i%2===0){
      // plate on the arm: largest hex centered (x,0) whose upper vertex stays inside
      let rp=0;while(rp<0.22&&inside(x+(rp+0.005)*0.5,(rp+0.005)*S3/2,M)&&inside(x+rp+0.005,0.0001+M,0))rp+=0.005;
      rp*=U(0.7,0.95);if(rp>0.03)plates.push({x,y:0,start:x*PACE[0],rp,ridge:st.ridge&&rp>0.06,spokes:true,rings:rp>0.1?1:0});
      else branch(x,0,D60,1,st.fill1);
    }
  }
  // arm tip
  const tip=pick(['plate','arrow','none','plate']);
  if(tip==='plate'){const rp=U(0.04,0.08);plates.push({x:1-rp,y:0,start:(1-rp)*PACE[0],rp,ridge:rp>0.06&&st.ridge,spokes:true,rings:0});}
  else if(tip==='arrow'){branch(0.93,0,D60*2,3,0.25,0.06);}
  let ink=0;for(const g of segs)ink+=Math.hypot(g[2]-g[0],g[3]-g[1])*[1.7,1.25,1,0.8,0.7][g[4]];
  for(const p of plates)ink+=p.rp*(p.ridge?6:9);
  return{segs,plates,stages,seed,ink,boost,conv};
}
// Ink range every flake is pulled into, so none come out sparse or clotted.
export const MIN=5.0,MAX=7.0;
export function designMin(seed: string): Design {
  const D0=design(seed,0);if(D0.ink>=MIN&&D0.ink<=MAX)return D0;
  let best=D0,bd=1e9;const score=(D: Design)=>D.ink<MIN?MIN-D.ink:D.ink>MAX?D.ink-MAX:0;
  const tries: [number,boolean][]=[];
  if(D0.ink<MIN){for(let b=0.5;b<=5;b+=0.5)tries.push([b,false]);for(let b=-3;b<=5;b+=0.5)tries.push([b,true]);}
  else{for(let b=-0.5;b>=-5;b-=0.5)tries.push([b,false]);}
  for(const[b,c]of tries){const D=design(seed,b,c),d=score(D);if(d===0)return D;if(d<bd){bd=d;best=D;}}
  return bd<score(D0)?best:D0;}

// does folded point (x,y) light up? w = line half-width in normalized units
const WL=[1.7,1.25,1,0.8,0.7];
function prepare(D: Design,w: number,soft: number,fade: number,tone: number,shade: number){const lt=[1,1,1-0.15*shade,1-0.4*shade,1-0.55*shade];
  const m30=(x: number,y: number)=>[x*0.5+y*S3/2,x*S3/2-y*0.5],segs: number[][]=[],plates: Plate[]=[],pad=soft/2;
  for(const s of D.segs){const v: number[][]=[s,[s[0],-s[1],s[2],-s[3],s[4],s[5]]];const p=m30(s[0],s[1]),q=m30(s[2],s[3]);v.push([p[0],p[1],q[0],q[1],s[4],s[5]]);
    for(const t of v){const ww=w*WL[t[4]],e=ww+pad;segs.push([t[0],t[1],t[2],t[3],ww,Math.min(t[0],t[2])-e,Math.max(t[0],t[2])+e,Math.min(t[1],t[3])-e,Math.max(t[1],t[3])+e,t[4],t[5]]);}}
  for(const p of D.plates){const c=m30(p.x,p.y);plates.push(p);if(Math.hypot(p.x,p.y)>1e-6){plates.push(Object.assign({},p,{x:p.x,y:-p.y}),Object.assign({},p,{x:c[0],y:c[1]}));}}
  return{segs,plates,w,soft:Math.max(soft,1e-9),fade,tone,lt};
}
// coverage 0..1 at folded point: 1 = solid ink, ramps to 0 across a band of width soft centred on each edge
function cover(P: Prepared,x: number,y: number){
  const S=P.soft,ramp=(v: number)=>{v=0.5+v/S;return v<0?0:v>1?1:v;},LT=P.lt;let best=0;
  for(const s of P.segs){if(x<s[5]||x>s[6]||y<s[7]||y>s[8])continue;const dx=s[2]-s[0],dy=s[3]-s[1],L=dx*dx+dy*dy;let t=L?((x-s[0])*dx+(y-s[1])*dy)/L:0;t=t<0?0:t>1?1:t;
    const d=Math.hypot(x-s[0]-t*dx,y-s[1]-t*dy);let v=ramp(s[4]-d);
    v*=LT[s[9]];if(v>0&&P.fade&&s[9]>=1&&t>0.45){const u=(t-0.45)/0.55;v*=1-P.fade*u*u;}
    if(v>best){best=v;if(best>=1)return 1;}}
  const w=P.w;
  for(const p of P.plates){const px=x-p.x,py=y-p.y;if(Math.abs(px)>p.rp+w+S||Math.abs(py)>p.rp+w+S)continue;
    const a=p.rp*S3/2;let mx=-1e9;for(const n of NORM){const d=px*n[0]+py*n[1];if(d>mx)mx=d;}
    const outer=ramp(a-mx);if(outer<=0)continue;
    let v;
    if(!p.ridge)v=Math.min(outer,Math.max(ramp(w*1.6-(a-mx)),P.tone));
    else{v=ramp(w*1.6-(a-mx));
      if(p.spokes)for(let k=0;k<3;k++){const an=k*D60,d=Math.abs(-px*Math.sin(an)+py*Math.cos(an));v=Math.max(v,ramp(w*1.1-d));}
      for(let i=1;i<=p.rings;i++){const ra=a*i/(p.rings+1);v=Math.max(v,ramp(w*0.9-Math.abs(mx-ra)));}
      v=Math.min(v,outer);}
    if(v>best){best=v;if(best>=1)return 1;}
  }
  return best;
}
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
export function thresh(q: number,r: number){
  const col=q+((r-(r&1))>>1);return(BAYER[(((r%4)+4)%4)*4+(((col%4)+4)%4)]+0.5)/16;
}
// hex lattice render. R = cells from centre to arm tip; weight in cells.
export function render(D: Design,R: number,weight: number,opts: RenderOptions={}): Axial[] {
  const dither=opts.dither||0,P=prepare(D,weight/R,dither/R,opts.fade||0,opts.tone==null?1:opts.tone,opts.shade||0);
  const H=R+2,out: Axial[]=[],seen=new Set<string>(),rot=(q: number,r: number): Axial=>[-r,q+r],mir=(q: number,r: number): Axial=>[q+r,-r];
  for(let r=0;r<=H;r++)for(let q=-H;q<=H;q++){
    const mx=q+r/2,my=r*S3/2;if(my<0||my>mx*T30+1e-9)continue;const d=Math.hypot(mx,my);if(d>R+0.5)continue;
    const c=cover(P,mx/R,my/R);if(c<=0)continue;
    if(c<1&&c<=thresh(q,r))continue;
    let a: Axial=[q,r];for(let k=0;k<6;k++){for(const b of[a,mir(a[0],a[1])]){const key=b[0]+','+b[1];if(!seen.has(key)){seen.add(key);out.push(b);}}a=rot(a[0],a[1]);}
  }
  return out;
}

/** When each cell is first reached as the flake grows branch by branch, scaled to 0..1. */
export function growth(D: Design, R: number, weight: number, dither: number, cells: Axial[]): Float32Array {
  const P = prepare(D, weight / R, dither / R, 0, 1, 0), folded = new Map<string, number>();
  const reachedAt = (x: number, y: number) => {
    let first = Infinity;
    for (const [x1, y1, x2, y2, halfWidth, left, right, top, bottom, level, start] of P.segs) {
      if (x < left || x > right || y < top || y > bottom) continue;
      const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy);
      const t = Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / (length * length)));
      if (Math.hypot(x - x1 - t * dx, y - y1 - t * dy) <= halfWidth + P.soft / 2) first = Math.min(first, start + t * length * PACE[level]);
    }
    for (const p of P.plates) {
      const px = x - p.x, py = y - p.y, edge = Math.max(...NORM.map(n => px * n[0] + py * n[1]));
      if (edge <= (p.rp * S3) / 2 + P.soft / 2) first = Math.min(first, p.start + Math.hypot(px, py) * (p.start ? 1 : PACE[0]));
    }
    return first;
  };
  const times = cells.map(([q, r]) => {
    const mx = q + r / 2, my = (r * S3) / 2, turn = ((Math.atan2(my, mx) % D60) + D60) % D60, angle = Math.min(turn, D60 - turn);
    const d = Math.hypot(mx, my) / R, x = d * Math.cos(angle), y = d * Math.sin(angle), key = x.toFixed(6) + ',' + y.toFixed(6);
    let time = folded.get(key);
    if (time === undefined) folded.set(key, (time = reachedAt(x, y)));
    return time;
  });
  const last = times.reduce((a, b) => Math.max(a, b), 0);
  return Float32Array.from(times, v => v / last);
}
