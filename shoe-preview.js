"use strict";

function shoePreview(canvas, setStatus=()=>{}) {
  const ctx = canvas.getContext("2d");
  let mesh=null, meshKey=null, frame=0, renderer;
  const draw=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;paint()})};
  const views = {hero:[-.43,.9],side:[0,1.47],top:[-.10,.22]};
  let angle=-.43, tilt=.9, zoom=1, last=null, design, model=defaultShoe, side="R", bitmap=null, bitmapSource;
  let decalAnchor, decalLayer, decalLayerKey="", placementMode=false, placementCallback=()=>{};
  const shade=(hex,factor)=>"#"+[1,3,5].map(i=>Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*factor)).toString(16).padStart(2,"0")).join("");
  function paint() {
    if (!design) return;
    const width=canvas.clientWidth,height=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
    if (!width || !height) return;
    if (canvas.width!==Math.round(width*dpr)) canvas.width=Math.round(width*dpr);
    if (canvas.height!==Math.round(height*dpr)) canvas.height=Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    const item=shoeCatalog[model];
    if(!mesh)return;
    const mirrorSide=side==="L"?-1:1;
    const scale=Math.min(width*.40,height*.74)*zoom, c=Math.cos(angle),s=Math.sin(angle);
    const tiltCos=Math.cos(tilt),tiltSin=Math.sin(tilt);
    const project=([x,y,z])=>{
      const r=x*s+y*mirrorSide*c;
      return [width*.5+(x*c-y*mirrorSide*s)*scale,
        height*.58-r*tiltCos*scale-z*tiltSin*scale,
        r*tiltSin-z*tiltCos];
    };
    const trace=points=>{
      ctx.beginPath();
      for(const [i,p] of points.entries()) i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]);
      ctx.closePath();
    };
    ctx.save();ctx.filter="blur(15px)";ctx.fillStyle="#26302340";
    ctx.beginPath();ctx.ellipse(width*.5,height*.61,scale*.9,scale*.16,0,0,Math.PI*2);ctx.fill();ctx.restore();
    if(mesh&&renderer===undefined)renderer=shoeMeshRenderer();
    const solid=mesh&&renderer?.render(mesh,design,project,canvas.width,canvas.height,width,height,mirrorSide);
    if(solid)ctx.drawImage(solid,0,0,width,height);
    const showDecal=(bitmap||design.text)&&c>.15;
    const visible=(solid ? [] : mesh).map(f=>{
      const points=f.points.map(project);
      return {...f,points,depth:points.reduce((sum,p)=>sum+p[2],0)/points.length};
    });
    if(!solid)visible.sort((a,b)=>b.depth-a.depth);
    if(!solid)for(const f of visible) {
      trace(f.points);
      const light=.62+.47*Math.max(-.2,f.normal[2]*.70-f.normal[1]*mirrorSide*.62-f.normal[0]*.34);
      ctx.fillStyle=shade(design[f.part],light);
      ctx.fill();
      ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.65;ctx.stroke();
    }
    if(showDecal) {
      if(decalAnchor?.mesh!==mesh||decalAnchor.side!==side||decalAnchor.x!==design.x||decalAnchor.y!==design.y){
        decalAnchor={mesh,side,x:design.x,y:design.y,point:meshAnchor(item,design.x*.57,design.y,side)};
      }
      const anchor=decalAnchor.point;
      if(!anchor)return;
      const [x,y,z]=anchor;
      const p=project(anchor), right=project([x+.22,y,z]), down=project([x,y,z-.22]);
      const ratio=bitmap?Math.min(125/bitmap.width,67/bitmap.height):1;
      const imageWidth=bitmap?bitmap.width*ratio*design.scale:0,imageHeight=bitmap?bitmap.height*ratio*design.scale:0;
      const rotate=(u,v)=>{
        const r=design.roll*Math.PI/180,cos=Math.cos(r),sin=Math.sin(r);
        return [u*cos-v*sin,u*sin+v*cos];
      };
      const sourcePoint=point=>{
        const local=rotate((point[0]-x)*70/.22,(z-point[2])*70/.22);
        return [local[0]+imageWidth/2,local[1]+imageHeight/2];
      };
      const affine=(a,b,c,A,B,C)=>{
        const det=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
        if(Math.abs(det)<.0001)return null;
        const ia=(c[1]-a[1])/det,ib=(a[1]-c[1])/det,ic=(b[1]-a[1])/det,id=(b[0]-a[0])/det;
        return [
          ia*(B[0]-A[0])+ib*(C[0]-A[0]), ia*(B[1]-A[1])+ib*(C[1]-A[1]),
          ic*(B[0]-A[0])+id*(C[0]-A[0]), ic*(B[1]-A[1])+id*(C[1]-A[1]),
          A[0],A[1]
        ];
      };
      let decalContext=ctx;
      if(solid){
        decalLayer??=document.createElement("canvas");
        // The decal is a preview layer; keep it at CSS resolution instead of
        // device-pixel resolution. This avoids multiplying thousands of clip
        // operations on Retina/high-DPI displays.
        if(decalLayer.width!==Math.round(width))decalLayer.width=Math.round(width);
        if(decalLayer.height!==Math.round(height))decalLayer.height=Math.round(height);
        decalContext=decalLayer.getContext("2d");
        decalContext.setTransform(1,0,0,1,0,0);
      }
      if(bitmap&&solid){
        // STL has no UV coordinates. Project the uploaded image onto every
        // visible upper triangle independently, so each triangle follows the
        // shoe surface instead of drawing one floating screen-space plane.
        const layerKey=[bitmapSource,design.x,design.y,design.scale,design.roll,angle,tilt,zoom,width,height,side,model].join("|");
        if(decalLayerKey!==layerKey){
          decalLayerKey=layerKey;
          decalContext.clearRect(0,0,width,height);
          const textured=(mesh.map(face=>({...face,modelPoints:face.points,points:face.points.map(project),depth:face.points.reduce((sum,point)=>sum+project(point)[2],0)/3}))
            .filter(face=>face.part==="upper").sort((a,b)=>a.depth-b.depth));
          for(const face of textured){
            const source=face.modelPoints.map(point=>sourcePoint(point));
            const destination=face.points;
            const matrix=affine(source[0],source[1],source[2],destination[0],destination[1],destination[2]);
            if(!matrix)continue;
            decalContext.save();
            trace(destination);
            decalContext.clip();
            decalContext.transform(...matrix);
            decalContext.drawImage(bitmap,0,0,imageWidth,imageHeight);
            decalContext.restore();
          }
          // Some coarse/irregular STL triangles can sit completely outside
          // the local source rectangle. Keep a masked planar pass as a
          // guaranteed fallback so a selected sticker never disappears.
          decalContext.save();
          const mirror=right[0]<p[0]?-1:1;
          decalContext.transform((right[0]-p[0])*mirror/70,(right[1]-p[1])*mirror/70,(down[0]-p[0])/70,(down[1]-p[1])/70,p[0],p[1]);
          decalContext.rotate(design.roll*Math.PI/180);
          decalContext.scale(design.scale,design.scale);
          decalContext.globalAlpha=.88;
          decalContext.drawImage(bitmap,-bitmap.width*ratio/2,-bitmap.height*ratio/2,bitmap.width*ratio,bitmap.height*ratio);
          decalContext.restore();
        }
      } else {
        decalContext.save();
        if(!solid){
        const silhouette=new Path2D();
        for(const face of visible) {
          const signed=face.points.reduce((area,[x,y],i)=>{
            const [u,v]=face.points[(i+1)%face.points.length];
            return area+x*v-u*y;
          },0);
          const [first,...rest]=signed>=0?face.points:face.points.slice().reverse();
          silhouette.moveTo(first[0],first[1]);
          rest.forEach(point=>silhouette.lineTo(point[0],point[1]));
          silhouette.closePath();
        }
        decalContext.clip(silhouette);
        }
        const mirror=right[0]<p[0]?-1:1;
        decalContext.transform((right[0]-p[0])*mirror/70,(right[1]-p[1])*mirror/70,(down[0]-p[0])/70,(down[1]-p[1])/70,p[0],p[1]);
        decalContext.rotate(design.roll*Math.PI/180);
        decalContext.scale(design.scale,design.scale);
        if(design.text) {
          decalContext.fillStyle="#fff";decalContext.strokeStyle="#172018";decalContext.lineWidth=2;decalContext.textAlign="center";
          decalContext.font="bold 19px system-ui";
          decalContext.strokeText(design.text,0,bitmap?39:7,190);
          decalContext.fillText(design.text,0,bitmap?39:7,190);
        }
        decalContext.restore();
      }
      if(solid){
        decalContext.globalCompositeOperation="destination-in";
        decalContext.drawImage(solid,0,0,width,height);
        decalContext.globalCompositeOperation="source-over";
        ctx.drawImage(decalLayer,0,0,width,height);
      }
    }
  }

  function meshAnchor(item, x, y, side) {
    if(!mesh)return null;
    const target=item.decal ?? [0,.25];
    const sign=side==="L" ? -1 : 1;
    // Keep the decal inside the model's declared upper zone. The UI values are
    // normalized, while each shoe can provide a different safe placement range.
    const range=item.decalRange??1;
    const requestedX=target[0]+Math.max(-1,Math.min(1,x))*range;
    const requestedZ=target[1]+Math.max(-1,Math.min(1,y))*.08;
    let result, best=Infinity;
    for(const face of mesh) {
      if(face.part!=="upper")continue;
      // Score the face center first, then use its closest vertex. This makes
      // neighboring slider positions stay on the same local surface instead
      // of jumping between unrelated mesh vertices.
      const center=face.points.reduce((sum,point)=>sum.map((value,index)=>value+point[index]),[0,0,0]).map(value=>value/face.points.length);
      const centerCost=(center[0]-requestedX)**2+(center[2]-requestedZ)**2+center[1]*sign*.15;
      if(centerCost<best) {
        best=centerCost;
        result=face.points.reduce((closest,point)=>{
          const cost=(point[0]-requestedX)**2+(point[2]-requestedZ)**2;
          return cost<closest.cost?{point,cost}:{...closest};
        },{point:center,cost:Infinity}).point;
      }
    }
    return result;
  }

  canvas.addEventListener("pointerdown",e=>{
    if(last!==null||e.button!==0)return;
    if(placementMode){
      const rect=canvas.getBoundingClientRect();
      const scale=Math.min(rect.width*.40,rect.height*.74)*zoom;
      const x=Math.max(-1,Math.min(1,(e.clientX-rect.left-rect.width*.5)/Math.max(1,scale)));
      const y=Math.max(-1,Math.min(1,(rect.height*.58-(e.clientY-rect.top))/Math.max(1,scale)));
      placementCallback(x,y);
      placementMode=false;
      canvas.style.cursor="grab";
      e.preventDefault();
      return;
    }
    last={id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(last?.id!==e.pointerId)return;
    angle+=(e.clientX-last.x)*.012;
    if(e.pointerType==="mouse"||canvas.id==="gallery-model")tilt=Math.max(.15,Math.min(1.55,tilt+(e.clientY-last.y)*.009));
    last.x=e.clientX;last.y=e.clientY;draw();
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"]){
    canvas.addEventListener(type,e=>{if(last?.id===e.pointerId)last=null});
  }
  canvas.addEventListener("wheel",e=>{
    e.preventDefault();
    const delta=Math.max(-120,Math.min(120,e.deltaY));
    zoom=Math.max(.7,Math.min(1.35,zoom*Math.exp(-delta*.0015)));
    draw();
  },{passive:false});
  canvas.addEventListener("keydown",e=>{
    const horizontal=["ArrowLeft","ArrowRight"].includes(e.key);
    const vertical=canvas.id==="gallery-model"&&["ArrowUp","ArrowDown"].includes(e.key);
    if(!horizontal&&!vertical)return;
    e.preventDefault();
    if(horizontal)angle+=e.key==="ArrowLeft"?-.15:.15;
    if(vertical)tilt=Math.max(.15,Math.min(1.55,tilt+(e.key==="ArrowUp"?-.12:.12)));
    paint();
  });
  new ResizeObserver(paint).observe(canvas);
  return {
    show(next,nextSide,nextModel=defaultShoe) {
      design=next;side=nextSide;model=nextModel;
      const item=shoeCatalog[model];
      const key=item?.mesh ? model+(item.leftMesh ? side : "") : model;
      if(meshKey!==key) {
        meshKey=key;mesh=null;decalAnchor=undefined;decalLayerKey="";
        setStatus(item?.mesh?"正在加载内置鞋模…":"");
        if(item?.mesh) loadShoeMesh(item,side).then(data=>{
          if(meshKey===key){mesh=data;setStatus("");draw()}
        }).catch(()=>{
          if(meshKey===key){meshKey=null;setStatus("鞋模加载失败，请重新选择鞋款。")}
        });
      }
      if(bitmapSource!==design.image) {
        bitmapSource=design.image;bitmap=null;
        decalLayerKey="";
        if(bitmapSource) {
          const image=new Image(),source=bitmapSource;
          image.onload=()=>{if(source===bitmapSource){bitmap=image;paint()}};
          image.src=source;
        }
      }
      paint();
    },
    view(name){[angle,tilt]=views[name];paint()},
    zoom(value){zoom=value;paint()},
    setPlacementMode(callback){placementCallback=callback||(()=>{});placementMode=Boolean(callback);canvas.style.cursor=placementMode?"crosshair":"grab";}
  };
}
