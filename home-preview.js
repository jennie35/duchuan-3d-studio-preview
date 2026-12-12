import * as THREE from "three";
import { GLTFLoader } from "./vendor/three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "./vendor/three/examples/jsm/environments/RoomEnvironment.js";

const views={hero:[.49,.34],side:[0,.10],top:[.18,1.21]};
const loader=new GLTFLoader();
const models=new Map();
function createShoeWall(){
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x1c2225);
  const camera=new THREE.PerspectiveCamera(39,1,.1,42);
  const cabinet=new THREE.Group();
  const displayed=new Map();
  scene.add(cabinet,new THREE.HemisphereLight(0xf1e9dc,0x737b81,1.55));
  const light=new THREE.DirectionalLight(0xffe7c6,1.65);
  light.position.set(-4,7,9);
  scene.add(light);
  const box=new THREE.BoxGeometry(1,1,1);
  const wood=new THREE.MeshStandardMaterial({color:0x5e5247,roughness:.86});
  const backing=new THREE.MeshStandardMaterial({color:0x38332e,roughness:.92});
  function board(material,x,y,z,w,h,d){
    const mesh=new THREE.Mesh(box,material);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    cabinet.add(mesh);
    return mesh;
  }
  board(backing,0,0,-.68,32,13,.18);
  for(let x=-15;x<=15;x+=2)board(wood,x,0,0,.1,13,1.25);
  for(let y=-6.5;y<=6.5;y+=1.3)board(wood,0,y,0,32,.085,1.25);
  const warmBack=new THREE.MeshStandardMaterial({color:0x614a34,emissive:0x543117,emissiveIntensity:.6,roughness:.89});
  const warmShelf=new THREE.MeshStandardMaterial({color:0x866649,emissive:0x3b210e,emissiveIntensity:.48,roughness:.86});
  const lightStrip=new THREE.MeshBasicMaterial({color:0xffd6a0,toneMapped:false});
  const litCell=new THREE.Group();
  litCell.add(
    board(warmBack,0,.65,-.577,1.89,1.21,.012),
    board(warmShelf,0,.045,0,1.89,.012,1.205),
    board(lightStrip,0,1.239,.13,1.62,.025,.055)
  );
  cabinet.add(litCell);
  const spotlight=new THREE.PointLight(0xffcf92,0,2.1,2);
  scene.add(spotlight);
  return {
    render(renderer,width,height,travel,highlight){
      if(camera.aspect!==width/height){
        camera.aspect=width/height;
        camera.updateProjectionMatrix();
      }
      const compact=width/height<1.14;
      const centerX=compact?-1:0;
      const drift=Math.sin(travel*.16)*.18;
      const fitCompact=2.02/(Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect);
      camera.position.set(centerX+drift,.30,compact?Math.max(10.25,fitCompact):9.65);
      camera.lookAt(centerX,compact?-.43:-.12,0);
      const slots=compact
        ? [[-2,0],[0,0],[-2,-1],[0,-1],[-2,-2]]
        : [[-2,0],[0,0],[2,0],[-2,-1],[2,-1]];
      for(const {holder,index} of displayed.values()){
        const [x,row]=slots[index];
        holder.position.set(x,row*1.3+.05,.02);
      }
      const active=displayed.get(highlight);
      litCell.visible=Boolean(active);
      spotlight.intensity=active?5.5:0;
      if(active){
        const {x,y}=active.holder.position;
        litCell.position.set(x,y-.05,0);
        spotlight.position.set(x,y+1.04,.43);
      }
      renderer.render(scene,camera);
      return [...displayed].map(([id,{holder,bounds}])=>{
        const min=new THREE.Vector2(Infinity,Infinity),max=new THREE.Vector2(-Infinity,-Infinity);
        for(const x of [bounds.min.x,bounds.max.x]){
          for(const y of [bounds.min.y,bounds.max.y]){
            for(const z of [bounds.min.z,bounds.max.z]){
              const point=holder.localToWorld(new THREE.Vector3(x,y,z)).project(camera);
              const pixel=new THREE.Vector2((point.x+1)*width/2,(1-point.y)*height/2);
              min.min(pixel);
              max.max(pixel);
            }
          }
        }
        return {id,x:min.x,y:min.y,width:max.x-min.x,height:max.y-min.y};
      });
    },
    display(models,redraw){
      models.forEach((id,index)=>{
        loadModel(id).then(source=>{
          const bounds=new THREE.Box3().setFromObject(source);
          const size=bounds.getSize(new THREE.Vector3());
          const center=bounds.getCenter(new THREE.Vector3());
          const featured=new THREE.Group();
          const model=source.clone(),factor=1.67/size.x;
          model.scale.setScalar(factor);
          model.position.set(-center.x*factor,-bounds.min.y*factor,-center.z*factor);
          featured.add(model);
          const localBounds=new THREE.Box3().setFromObject(featured);
          featured.rotation.y=index%2?-.32:.32;
          cabinet.add(featured);
          displayed.set(id,{holder:featured,index,bounds:localBounds});
          redraw();
        }).catch(()=>{});
      });
    }
  };
}

export function createExhibit(canvas,redraw,modelIds){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;
  const wall=createShoeWall();
  wall.display(modelIds,redraw);
  let width=0,height=0;
  return {
    render(scroll,highlight){
      const w=document.documentElement.clientWidth,h=innerHeight;
      if(w!==width||h!==height){
        width=w;height=h;
        renderer.setSize(w,h,false);
      }
      return wall.render(renderer,width,height,scroll/130,highlight);
    }
  };
}

function loadModel(id){
  if(!models.has(id)){
    const pending=loader.loadAsync("./models/footwear/"+id+"-display.glb").then(asset=>{
      asset.scene.traverse(object=>{
        if(object.isMesh){
          object.castShadow=true;
          object.receiveShadow=true;
        }
      });
      return asset.scene;
    });
    models.set(id,pending);
    pending.catch(()=>models.delete(id));
  }
  return models.get(id);
}

export function createHomePreview(canvas,{interactive=true}={}){
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.94;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;

  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(33,1,.1,50);
  const room=new RoomEnvironment();
  const pmrem=new THREE.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(room,.10).texture;
  scene.environmentIntensity=.78;
  room.dispose();
  pmrem.dispose();

  const key=new THREE.DirectionalLight(0xfff4e4,1.85);
  key.position.set(-1.6,5.2,2.6);
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-2.6,right:2.6,top:2.6,bottom:-2.6,near:.1,far:12});
  key.shadow.normalBias=.014;
  const rim=new THREE.DirectionalLight(0xc3dfff,1.4);
  rim.position.set(2.6,2,-3);
  const group=new THREE.Group();
  const target=new THREE.Vector3();
  let request=0;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.ShadowMaterial({opacity:.17}));
  floor.rotation.x=-Math.PI/2;
  floor.receiveShadow=true;
  scene.add(group,key,rim,floor);

  let [yaw,pitch]=views.hero;
  let magnification=1,frame=0,pointer,viewWidth,viewHeight;
  function paint(){
    frame=0;
    const {clientWidth:width,clientHeight:height}=canvas;
    if(!width||!height)return;
    if(width!==viewWidth||height!==viewHeight){
      viewWidth=width;viewHeight=height;
      renderer.setSize(width,height,false);
      camera.aspect=width/height;
      camera.updateProjectionMatrix();
    }
    const distance=5.3*Math.max(1,1.09/camera.aspect)/magnification;
    const horizontal=distance*Math.cos(pitch);
    camera.position.set(target.x+horizontal*Math.sin(yaw),target.y+distance*Math.sin(pitch),
      target.z+horizontal*Math.cos(yaw));
    camera.lookAt(target);
    renderer.render(scene,camera);
  }
  function draw(){
    if(!frame)frame=requestAnimationFrame(paint);
  }
  const move=(x,y)=>{
    yaw+=x;
    pitch=THREE.MathUtils.clamp(pitch+y,.10,1.40);
    draw();
  };
  if(interactive)canvas.addEventListener("pointerdown",event=>{
    if(pointer||event.button!==0)return;
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove",event=>{
    if(pointer?.id!==event.pointerId)return;
    move((pointer.x-event.clientX)*.012,(event.clientY-pointer.y)*.008);
    pointer.x=event.clientX;
    pointer.y=event.clientY;
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"]){
    canvas.addEventListener(type,event=>{if(pointer?.id===event.pointerId)pointer=null});
  }
  canvas.addEventListener("keydown",event=>{
    const steps={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]};
    if(!Object.hasOwn(steps,event.key))return;
    event.preventDefault();
    move(...steps[event.key]);
  });
  new ResizeObserver(draw).observe(canvas);
  return {
    async select(id){
      const version=++request;
      const model=await loadModel(id);
      if(version!==request)return;
      group.clear();
      group.add(model.clone());
      const bounds=new THREE.Box3().setFromObject(group);
      bounds.getCenter(target);
      target.y*=.92;
      floor.position.y=bounds.min.y-.085;
      this.view("hero");
    },
    show(side){group.scale.z=side==="L"?-1:1;draw()},
    view(name){[yaw,pitch]=views[name];draw()},
    zoom(value){magnification=value;draw()}
  };
}
