"use strict";

function alignedSection(lines) {
  const points=lines.flat(),xs=points.map(([x])=>x),zs=points.map(([,z])=>z);
  const low=Math.min(...xs),high=Math.max(...xs),floor=Math.min(...zs);
  const center=(low+high)/2;
  return {lines:lines.map(pair=>pair.map(([x,z])=>[x-center,z-floor])),
    width:high-low,height:Math.max(...zs)-floor};
}

function isClosedSection(lines) {
  const degrees=new Map(),edges=new Set();
  for(const pair of lines){
    const [a,b]=pair.map(point=>point.map(n=>n.toFixed(2)).join(","));
    if(a===b)continue;
    const edge=a<b?a+"/"+b:b+"/"+a;
    if(edges.has(edge))continue;
    edges.add(edge);
    degrees.set(a,(degrees.get(a)??0)+1);
    degrees.set(b,(degrees.get(b)??0)+1);
  }
  return degrees.size>=3 && [...degrees.values()].every(degree=>degree===2);
}

function sampleSectionClearance(foot, cavity) {
  if(!isClosedSection(cavity))return null;
  const unique=new Map(cavity.map(pair=>[pair.map(point=>point.join(",")).sort().join("/"),pair]));
  const boundaries=[...unique.values()];
  let minimum=Infinity,total=0,outside=0;
  const points=[];
  for(const [[x0,z0],[x1,z1]] of foot){
    const count=Math.max(1,Math.ceil(Math.hypot(x1-x0,z1-z0)/2));
    for(let i=0;i<count;i++){
      const fraction=(i+.5)/count,x=x0+(x1-x0)*fraction,z=z0+(z1-z0)*fraction;
      let inside=false,squared=Infinity;
      for(const [[a,b],[c,d]] of boundaries){
        if((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
        const dx=c-a,dz=d-b,length=dx*dx+dz*dz;
        const t=length?Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/length)):0;
        squared=Math.min(squared,(x-a-t*dx)**2+(z-b-t*dz)**2);
      }
      const distance=Math.sqrt(squared);
      minimum=Math.min(minimum,inside?distance:-distance);
      total++;
      if(!inside&&distance>.1){outside++;points.push([x,z]);}
    }
  }
  return total?{min:Math.round(minimum*10)/10,outside,total,points}:null;
}
