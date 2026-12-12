"use strict";

function paperCorners(canvas) {
  const {width, height} = canvas;
  const pixels = canvas.getContext("2d").getImageData(0, 0, width, height).data;
  const corners = Array(4).fill(null), best = Array(4).fill(-Infinity);
  for (let y = 2; y < height-2; y += 2) {
    for (let x = 2; x < width-2; x += 2) {
      const p = (y*width+x)*4;
      const rgb = [pixels[p], pixels[p+1], pixels[p+2]];
      if (Math.min(...rgb) < 175 || Math.max(...rgb)-Math.min(...rgb) > 38) continue;
      const scores = [-x-y, x-y, x+y, y-x];
      scores.forEach((score, i) => {
        if (score > best[i]) { best[i] = score; corners[i] = [x, y]; }
      });
    }
  }
  if (corners.some(point => !point) || corners.some(([x,y]) => x < 8 || y < 8 || x > width-9 || y > height-9)) {
    throw Error("无法确认纸角。请在深色哑光背景重拍或手动标记。");
  }
  return corners;
}

function paperProjection(corners, imageWidth, imageHeight) {
  const targets = [[0,0],[210,0],[210,297],[0,297]];
  const equations = targets.flatMap(([x,y],i) => {
    const [u,v] = corners[i];
    return [[x,y,1,0,0,0,-x*u,-y*u,u],[0,0,0,x,y,1,-x*v,-y*v,v]];
  });
  const cross = (a,b,c) => (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
  if (corners.some((a,i) => cross(a,corners[(i+1)%4],corners[(i+2)%4]) < 150)) {
    throw Error("纸角顺序或位置无效，请依次标记左上、右上、右下、左下。");
  }
  if (corners.some(([x,y])=>x<3||y<3||x>imageWidth-4||y>imageHeight-4)) {
    throw Error("请留出四个纸角和纸边外的背景后重拍。");
  }
  const edges=corners.map(([x,y],i)=>{
    const [u,v]=corners[(i+1)%4];
    return Math.hypot(x-u,y-v);
  });
  if(Math.min(...edges)<140) throw Error("纸张在照片中太小，请靠近拍摄并保留四个纸角。");
  const oppositeRatio=i=>Math.max(edges[i],edges[i+2])/Math.min(edges[i],edges[i+2]);
  const aspect=(edges[1]+edges[3])/(edges[0]+edges[2]);
  if(oppositeRatio(0)>1.45||oppositeRatio(1)>1.45||aspect<1.05||aspect>1.85){
    throw Error("照片倾斜过大或纸角位置有误，请从正上方重拍并让纸张短边朝上。");
  }
  for (let n=0; n<8; n++) {
    let pivot=n;
    for (let k=n+1; k<8; k++) if (Math.abs(equations[k][n]) > Math.abs(equations[pivot][n])) pivot=k;
    if (Math.abs(equations[pivot][n]) < 1e-9) throw Error("纸张透视过大，请重新俯拍。");
    [equations[n],equations[pivot]]=[equations[pivot],equations[n]];
    equations[n]=equations[n].map(value=>value/equations[n][n]);
    for (let k=0; k<8; k++) if(k!==n) equations[k]=equations[k].map((value,j)=>value-equations[k][n]*equations[n][j]);
  }
  const [a,b,c,d,e,f,g,h]=equations.map(row=>row[8]);
  return (x,y)=>[(a*x+b*y+c)/(g*x+h*y+1),(d*x+e*y+f)/(g*x+h*y+1)];
}

function measurePaperFoot(canvas, corners) {
  const project=paperProjection(corners,canvas.width,canvas.height), ctx=canvas.getContext("2d");
  const image=ctx.getImageData(0,0,canvas.width,canvas.height);
  const width=210,height=297,mask=new Uint8Array(width*height);
  for(let y=3;y<height-3;y++) for(let x=3;x<width-3;x++) {
    const [u,v]=project(x,y).map(Math.round);
    if(u<0||v<0||u>=image.width||v>=image.height) throw Error("纸张未完整入镜。");
    const i=4*(v*image.width+u);
    if ((image.data[i]+image.data[i+1]+image.data[i+2])/3 < 118) mask[y*width+x]=1;
  }
  let largest=[], nextLargest=0;
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    const region=[i];mask[i]=0;
    for(let k=0;k<region.length;k++){
      const point=region[k];
      for(const neighbor of [point-1,point+1,point-width,point+width]){
        if(mask[neighbor]){mask[neighbor]=0;region.push(neighbor);}
      }
    }
    if(region.length>largest.length){
      nextLargest=largest.length;
      largest=region;
    }else{
      nextLargest=Math.max(nextLargest,region.length);
    }
  }
  if(nextLargest>=1200&&nextLargest>=largest.length*.35){
    throw Error("纸上有多个明显的深色轮廓。请移开其他物体，避开明显阴影后重拍。");
  }
  const points=largest.map(point=>[point%width,Math.floor(point/width)]);
  if(!points.length||points.some(([x,y])=>x<=3||x>=width-4||y<=3||y>=height-4)){
    throw Error("未找到完整脚部。请确保整只脚在纸内并避免阴影，超出纸面时可上传 3D 足扫。");
  }
  const centerX=points.reduce((sum,[x])=>sum+x,0)/points.length;
  const centerY=points.reduce((sum,[,y])=>sum+y,0)/points.length;
  let xx=0,yy=0,xy=0;
  for(const [x,y] of points){
    xx+=(x-centerX)**2;
    yy+=(y-centerY)**2;
    xy+=(x-centerX)*(y-centerY);
  }
  const angle=.5*Math.atan2(2*xy,yy-xx);
  if(Math.abs(angle)>Math.PI/6)throw Error("足部方向偏斜，请把脚尖朝向纸张上方的短边。");
  const sin=Math.sin(angle),cos=Math.cos(angle);
  const rows=new Map();
  for(const [x,y] of points){
    const across=(x-centerX)*cos-(y-centerY)*sin;
    const along=Math.round((x-centerX)*sin+(y-centerY)*cos);
    const [left,right]=rows.get(along)??[Infinity,-Infinity];
    rows.set(along,[Math.min(left,across),Math.max(right,across)]);
  }
  const occupied=[...rows].filter(([, [left,right]])=>right-left>=4).map(([along])=>along);
  const top=Math.min(...occupied),heel=Math.max(...occupied);
  const length=heel-top+1;
  if(length<100||largest.length<length*20){
    throw Error("未找到完整脚部。请确保脚在纸内、足趾朝上，使用深色袜子并避免阴影。大脚超出纸面时请上传 3D 足扫。");
  }
  const y=Math.round(heel-length*.70),[left,right]=rows.get(y)??[0,0],ball=Math.round(right-left+1);
  if(ball<25||ball>155)throw Error("前掌边缘不清晰，请重拍或上传 3D 足扫。");
  const line=(points,color)=>{
    ctx.strokeStyle=color; ctx.lineWidth=3; ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
  };
  line([...corners,corners[0]],"#19b873");
  const projectFoot=(across,along)=>project(
    centerX+across*cos+along*sin,centerY-across*sin+along*cos
  );
  line([projectFoot(0,top),projectFoot(0,heel)],"#19b873");
  line([projectFoot(left,y),projectFoot(right,y)],"#ffb447");
  return {length,ball};
}
