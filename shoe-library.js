"use strict";

const shoeCatalog = {
  fig0: {title:"Presq Fig.(0)",subtitle:"低帮鞋 · 参考样件 US 10",version:"fig0-us10-preview-v1",
    sourceFile:"Fig.0_US10_R.3mf",
    designer:"Presq Studio",sourceLicense:"Standard Digital File License",
    mesh:"./models/footwear/fig0.stl",soleHeight:.16},
  streetwalks: {title:"CityStep 休闲运动鞋",subtitle:"一体式日常运动鞋",version:"streetwalks-preview-v1",
    sourceFile:"StreetWalksX1P1.3mf",
    designer:"DjangoCashflow",sourceLicense:"Standard Digital File License",
    mesh:"./models/footwear/streetwalks.stl",markedSole:true},
  voronoi: {title:"Voronoi Slides",subtitle:"镂空鞋面拖鞋 · V1",version:"voronoi-v1-preview-v1",
    sourceFile:"Voronoi+Slides+-+Test+Settings.3mf",
    designer:"tsandome",sourceLicense:"BY-NC-SA",originalDesigner:"MakerVerse Designs",
    mesh:"./models/footwear/voronoi.stl",soleHeight:.14,decal:[0,.20]},
  a7: {title:"TPU A7",subtitle:"一体式 TPU 运动鞋",version:"a7-preview-v1",
    sourceFile:"27%+A7+zag+zig.3mf",
    designer:"潦草小狗爱吃雪糕",sourceLicense:"Standard Digital File License",
    mesh:"./models/footwear/a7.stl",soleHeight:.14},
  whaleberry: {title:"Whaleberry 鲸莓",subtitle:"厚底套穿鞋 · 参考样件 EU 43",version:"whaleberry-eu43-preview-v1",
    sourceFile:"whaleberryEU43_H2D_0.4_PLAsupport.3mf",
    designer:"CloudBerry",sourceLicense:"Standard Digital File License",
    mesh:"./models/footwear/whaleberry.stl",soleHeight:.19}
};
const defaultShoe = Object.keys(shoeCatalog)[0];
const shoeMeshRequests = new Map();

function loadShoeMesh(item, side) {
  const path = side === "L" && item.leftMesh ? item.leftMesh : item.mesh;
  if (!shoeMeshRequests.has(path)) {
    const request = fetch(path).then(response => {
      if (!response.ok) throw Error("无法读取内置鞋模");
      return response.arrayBuffer();
    }).then(buffer => {
      const view = new DataView(buffer);
      const count = view.byteLength >= 84 ? view.getUint32(80, true) : 0;
      if (!count || 84 + count * 50 !== view.byteLength) throw Error("内置鞋模格式有误");
      const lo = [Infinity,Infinity,Infinity], hi = [-Infinity,-Infinity,-Infinity];
      for (let i=0; i<count; i++) {
        const offset = 84 + i*50;
        for(let vertex=0;vertex<3;vertex++) for(let axis=0;axis<3;axis++){
          const value=view.getFloat32(offset+12+vertex*12+axis*4,true);
          if(!Number.isFinite(value))throw Error("内置鞋模网格有误");
          lo[axis]=Math.min(lo[axis],value);
          hi[axis]=Math.max(hi[axis],value);
        }
      }
      const scale = 2/(hi[0]-lo[0]);
      if (!Number.isFinite(scale)) throw Error("内置鞋模缺少有效尺寸");
      const center = [(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]];
      return Array.from({length:count},(_,i)=>{
        const offset=84+i*50;
        const points=Array.from({length:3},(_,vertex)=>[0,1,2].map(axis=>
          (view.getFloat32(offset+12+vertex*12+axis*4,true)-center[axis])*scale));
        const [a,b,c] = points;
        const u = b.map((n,i)=>n-a[i]), v = c.map((n,i)=>n-a[i]);
        const normal = [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
        return {points,normal:normal.map(n=>n/(Math.hypot(...normal)||1)),
          part:(item.markedSole ? view.getUint16(offset+48,true)===1 : points.reduce((sum,p)=>sum+p[2],0)/3 < (item.soleHeight ?? .14)) ? "sole" : "upper"};
      });
    });
    shoeMeshRequests.set(path,request);
    request.catch(()=>shoeMeshRequests.delete(path));
  }
  return shoeMeshRequests.get(path);
}
