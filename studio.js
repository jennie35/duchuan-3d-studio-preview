"use strict";

const $ = id => document.getElementById(id);
const storageKey = "duchan-studio-v1";
const defaults = (upper, sole) => ({upper,sole,text:"",image:null,x:0,y:0,scale:1,roll:0});
const defaultSides=()=>({L:defaults("#536a60","#272e2a"),R:defaults("#536a60","#272e2a")});
const initial = () => ({fitReferences:{},model:defaultShoe,sides:defaultSides(),feet:{}});
let draft = initial(), side = "R";
try { const stored=JSON.parse(localStorage.getItem(storageKey)); if(stored?.sides?.L && stored?.sides?.R && stored?.feet) draft=stored; } catch {}
draft.fitReferences ??= {};
if (!Object.hasOwn(shoeCatalog,draft.model)) draft.model=defaultShoe;
const historyBySide={L:[],R:[]};
const preview=shoePreview($("shoe"),message=>{
  $("mesh-status").textContent=message;
  $("mesh-status").hidden=!message;
});
let stickerReady=false;
preview.setPlacementMode?.((x,y)=>{if(stickerReady)edit({x,y});});
const reviewPreviews={L:shoePreview($("left-review")),R:shoePreview($("right-review"))};
const controls=[...document.querySelectorAll("[data-design]")];
const buttons=[...document.querySelectorAll("[data-side]")];
const galleryModels=["whaleberry",...Object.keys(shoeCatalog).filter(id=>id!=="whaleberry")];
const galleryColors={fig0:"#536a60",streetwalks:"#646d7d",voronoi:"#9b4d36",a7:"#b59c77",whaleberry:"#687e8b"};
let galleryIndex=0,homePreview,homePreviewPromise,requestedModel,displayedModel,fallbackModel,showroomRequest=0;
const wideShowroom=matchMedia("(min-width: 900px)");
const neighbors=[-1,1].map(step=>{
  const button=$(step<0?"neighbor-prev":"neighbor-next");
  button.addEventListener("click",()=>changeGallery(step));
  return {step,button};
});
wideShowroom.addEventListener("change",()=>{if(!$("home-panel").hidden)updateNeighbors()});
const galleryButtons=galleryModels.map((id,index)=>{
  const button=document.createElement("button");
  button.type="button";
  button.textContent=shoeCatalog[id].title;
  button.addEventListener("click",()=>changeGallery(index-galleryIndex));
  $("model-picker").append(button);
  return button;
});

function changeGallery(step){
  galleryIndex=(galleryIndex+step+galleryModels.length)%galleryModels.length;
  refresh();
}

$("shoe-prev").addEventListener("click",()=>changeGallery(-1));
$("shoe-next").addEventListener("click",()=>changeGallery(1));

function updateNeighbors(){
  if(!wideShowroom.matches||exhibitMain.dataset.exhibit==="space")return;
  for(const slot of neighbors){
    const {button,step}=slot;
    const id=galleryModels[(galleryIndex+step+galleryModels.length)%galleryModels.length];
    button.querySelector("span").textContent=shoeCatalog[id].title;
    button.setAttribute("aria-label",(step<0?"上一款 ":"下一款 ")+shoeCatalog[id].title);
    if(slot.model===id)continue;
    slot.model=id;
    const canvas=button.querySelector("canvas");
    canvas.style.visibility="hidden";
    slot.viewer??=import("./home-preview.js").then(module=>module.createHomePreview(canvas,{interactive:false}));
    slot.viewer.then(async viewer=>{
      if(slot.model!==id)return;
      await viewer.select(id);
      if(slot.model===id)canvas.style.visibility="";
    }).catch(()=>{});
  }
}

function updateHomePreview(){
  const id=galleryModels[galleryIndex], item=shoeCatalog[id];
  $("gallery-title").textContent=item.title;
  $("gallery-subtitle").textContent=item.subtitle;
  $("gallery-design").href="#design/"+id;
  $("gallery-measure").href="#measure/"+id;
  galleryButtons.forEach((button,index)=>button.setAttribute("aria-pressed",String(index===galleryIndex)));
  if(displayedModel===id&&requestedModel===id){
    homePreview.show(side);
    return;
  }
  if(fallbackModel===id&&requestedModel===id){
    preview.show(defaults(galleryColors[id],"#272e2a"),side,id);
    return;
  }
  if(requestedModel===id)return;

  requestedModel=id;
  const request=++showroomRequest;
  displayedModel=null;
  fallbackModel=null;
  const status=$("mesh-status");
  status.textContent="正在加载 "+item.title+"…";
  status.hidden=false;
  homePreviewPromise??=import("./home-preview.js").then(module=>
    module.createHomePreview($("hero-shoe")));
  homePreviewPromise.then(async viewer=>{
    if(request!==showroomRequest)return;
    homePreview=viewer;
    await viewer.select(id);
    if(request===showroomRequest){
      displayedModel=id;
    }
  }).catch(()=>{
    if(request===showroomRequest)fallbackModel=id;
  }).finally(()=>{
    if(request===showroomRequest&&!$("home-panel").hidden){
      status.hidden=true;
      refresh();
    }
  });
}

const stages=["home","design","measure","confirm","orders"];
const names={L:"左脚",R:"右脚"};
const metrics={length:"足长",ball:"前掌宽",heel:"后跟宽",instep:"脚背高"};
let measuring=false;
const recentFootFiles={},recentCavityFiles=new Map();

function save() {
  try { localStorage.setItem(storageKey,JSON.stringify(draft)); }
  catch { $("notice").textContent="浏览器存储空间不足。本次方案仍可下载。"; }
}

function selectDesignModel(model){
  if(model===draft.model)return;
  const designs=(draft.otherShoeDesigns??={});
  designs[draft.model]=draft.sides;
  draft.sides=designs[model]??defaultSides();
  delete designs[model];
  draft.model=model;
  historyBySide.L.length=0;
  historyBySide.R.length=0;
}

function edit(values, target=side) {
  historyBySide[target].push({...draft.sides[target]});
  if(historyBySide[target].length>24) historyBySide[target].shift();
  Object.assign(draft.sides[target],values);
  save();refresh();
}

function readFile(file) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error("无法读取文件"));
    reader.readAsDataURL(file);
  });
}

function details(parent,title,line) {
  const item=document.createElement("div");item.className="summary";
  const name=document.createElement("strong");name.textContent=title;
  const body=document.createElement("span");body.textContent=line;
  item.append(name,body);parent.append(item);
}

const photoScans={};
function displayScan(job){
  photoScans[job.side]=job;
  refresh();
}

async function showPhotoMesh(panel,link,dense){
  try{
    const [T,response]=await Promise.all([import("three"),fetch(link.href)]);
    if(!response.ok)return;
    const [header,body]=(await response.text()).replaceAll("\r","").split("end_header\n");
    const count=Number(header.match(/element vertex (\d+)/)[1]);
    const rows=body.trim().split("\n");
    if(!panel.isConnected)return;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(rows.slice(0,count).flatMap(row=>row.trim().split(/\s+/).slice(0,3).map(Number)),3));
    geometry.setIndex(rows.slice(count).flatMap(row=>row.trim().split(/\s+/).slice(1,4).map(Number)));
    geometry.center();
    geometry.computeVertexNormals();
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
    renderer.setSize(800,560,false);
    const canvas=renderer.domElement;
    canvas.style.cssText="width:100%;height:auto;touch-action:none;cursor:grab";
    canvas.tabIndex=0;
    canvas.setAttribute("aria-label","足部外形网格，拖动或用方向键旋转");
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-86,86,60.2,-60.2,1,600);
    camera.position.z=300;
    const material=new T.MeshStandardMaterial({color:0xe3b991,roughness:.82,side:T.DoubleSide});
    const mesh=new T.Mesh(geometry,material);
    mesh.rotation.set(-Math.PI/2,0,-Math.PI/2);
    const pivot=new T.Group();
    pivot.rotation.set(.48,-.42,0);
    pivot.add(mesh);
    const light=new T.DirectionalLight(0xfff6ea,2.3);
    light.position.set(-2,4,2);
    scene.add(pivot,light,new T.HemisphereLight(0xfffafa,0x82756f,1.4));
    function rotate(dx,dy){
      pivot.rotation.y+=dx*.012;
      pivot.rotation.x+=dy*.012;
      renderer.render(scene,camera);
    }
    canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
    canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))rotate(e.movementX,e.movementY);};
    canvas.onkeydown=e=>{
      if(e.key.startsWith("Arrow")){
        e.preventDefault();
        rotate(e.key==="ArrowLeft"?-12:e.key==="ArrowRight"?12:0,e.key==="ArrowUp"?-12:e.key==="ArrowDown"?12:0);
      }
    };
    canvas.addEventListener("wheel",event=>{
      event.preventDefault();
      camera.zoom=Math.min(3,Math.max(.65,camera.zoom*Math.exp(-event.deltaY*.001)));
      camera.updateProjectionMatrix();
      rotate(0,0);
    },{passive:false});
    rotate(0,0);
    const cloud=panel.querySelector("canvas");
    if(dense&&cloud){
      const toggle=document.createElement("button");
      toggle.type="button";
      toggle.textContent="查看点云抽样";
      cloud.hidden=true;
      toggle.onclick=()=>{
        canvas.hidden=!canvas.hidden;
        cloud.hidden=!canvas.hidden;
        toggle.textContent=canvas.hidden?"查看三维网格":"查看点云抽样";
      };
      panel.append(canvas,toggle);
    }else panel.replaceChildren(canvas);
    const observer=new MutationObserver(()=>{
      if(panel.isConnected)return;
      observer.disconnect();
      geometry.dispose();material.dispose();renderer.dispose();
    });
    observer.observe($("foot-report-scan"),{childList:true});
  }catch{ /* Keep the interactive point cloud on devices without WebGL. */ }
}

function renderFootConfirmation(assessment){
  const scan=$("foot-report-scan"),metricsBox=$("foot-report-metrics"),fit=$("foot-report-fit");
  if(!scan||!metricsBox||!fit)return;
  for(const box of [scan,metricsBox,fit])box.replaceChildren();
  const sides=["L","R"].filter(side=>photoScans[side]||draft.feet[side]);
  if(!sides.length){
    reportMessage(scan,"选择单侧照片后点击「上传并重建当前脚」。");
    reportMessage(metricsBox,"照片重建仅提供相对比例。");
    reportMessage(fit,"需先校准真实尺寸。");
    return;
  }
  for(const side of sides){
    const job=photoScans[side];
    if(job){
      const data=job.result;
      reportMessage(scan,names[side]+" · 拖动旋转足部外形");
      scan.append(footScanPreview(side,data.previewPoints,false,{compact:true,pointColor:exhibitMode==="space"?"#ead0a3":"#386b5b"}));
      const link=document.createElement("a");
      link.href="/api/footscan/mesh?jobId="+encodeURIComponent(job.jobId);
      link.download="foot-"+side+".ply";
      link.textContent="下载 "+names[side]+" PLY 网格（无毫米标定）";
      void showPhotoMesh(scan.lastElementChild,link,job.mode==="dense");
      scan.append(link);
      if(job.mode==="dense"){
        const points=link.cloneNode();
        points.href=link.href.replace("/mesh?","/points?");
        points.download="foot-"+side+"-points.ply";
        points.textContent="下载稠密点云";
        scan.append("　",points);
        reportMessage(scan,`精细重建 · ${data.registered}/${job.count} 个视角 · ${data.points} 个足部点 · ${data.faces} 个三角面`);
      }else reportMessage(scan,`定位 ${data.registered}/${job.count} 张 · 融合 ${data.views} 个轮廓 · ${data.faces} 个三角面 · 重投影误差 ${data.error} px`);
      reportMessage(metricsBox,names[side]+" · 缺少已知尺度，无法确定毫米尺寸和鞋码。");
      reportMessage(fit,names[side]+" · 接地足底和遮挡部分未经测量。未用于生产或鞋楦匹配。");
      continue;
    }
    const foot=draft.feet[side],title=document.createElement("h4"); title.textContent=names[side];
    metricsBox.append(title);
    const list=document.createElement("dl"); list.className="confirmation-clearances";
    for(const [key,label] of Object.entries(metrics)){if(Number.isFinite(foot.metrics?.[key])){const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=label;dd.textContent=foot.metrics[key]+" mm";list.append(dt,dd);}}
    const size=document.createElement("p"); size.textContent=`推荐鞋码：${assessment[side]?.size??"待计算"}`; metricsBox.append(list,size);
    const scanTitle=document.createElement("h4"); scanTitle.textContent=names[side]; scan.append(scanTitle);
    if(foot.previewPoints?.length)scan.append(footScanPreview(side,foot.previewPoints,true)); else reportMessage(scan,"足扫模型将在重建完成后显示。");
    const fitTitle=document.createElement("h4"); fitTitle.textContent=names[side]; fit.append(fitTitle);
    reportMessage(fit,assessment[side]?.text??"等待适配计算");
    const review=assessment[side]?.review??[];
    reportMessage(fit,review.length?"需要复核："+review.map(key=>metrics[key]).join("、"):"当前尺寸没有触发复核项。");
  }
}

function refresh() {
  const design=draft.sides[side];
  const home=!$("home-panel").hidden;
  if(home)updateHomePreview();
  const selected=galleryModels[galleryIndex];
  if(home&&(displayedModel===selected||fallbackModel===selected))updateNeighbors();
  $("hero-shoe").hidden=!home||displayedModel!==selected;
  $("shoe").hidden=home&&fallbackModel!==selected;
  if(!home&&$("orders-panel").hidden&&$("confirm-panel").hidden)preview.show(design,side,draft.model);
  const item=shoeCatalog[draft.model];
  $("product-caption").textContent=home?shoeCatalog[selected].title:item.title+" / "+item.subtitle;
  document.querySelector(".header-action").href=home?"#design/"+selected:"#design";
  $("design-model").textContent=item.title+" · 配色与标识用于外观预览";
  $("model-description").textContent="源工程 "+item.sourceFile+"。网页使用简化 STL 和镜像预览。"+
    "切片时请使用保留部件和工艺参数的原始 3MF 或经复核的试制工程。";
  $("model-attribution").textContent=[
    item.designer&&"作者 "+item.designer,item.originalDesigner&&"原作 "+item.originalDesigner,
    item.sourceLicense&&"原文件许可标记 "+item.sourceLicense
  ].filter(Boolean).join(" · ");
  $("model-files").hidden=!item.sourceFile&&!item.license;
  for(const [id,url] of Object.entries({"model-left-stl":item.leftStl,"model-right-stl":item.stl,
    "model-original":item.sourceFile?"/api/shoe-source?"+new URLSearchParams({model:draft.model}):item.original,
    "model-license":item.license})) {
    const link=$(id);
    link.hidden=!url;
    if(url)link.href=url;
    else link.removeAttribute("href");
  }
  if(!$("confirm-panel").hidden&&!reportExample){
    for(const index of ["L","R"])reviewPreviews[index].show(draft.sides[index],index,draft.model);
  }
  buttons.forEach(button=>button.setAttribute("aria-pressed",button.dataset.side===side));
  controls.forEach(input=>{input.value=design[input.dataset.design]});
  $("editing-side").textContent="正在编辑"+names[side].replace("脚","鞋")+"。图片和文字放在鞋身外侧。";
  $("undo").disabled=!historyBySide[side].length;
  $("remove-decal").disabled=!design.image;
  $("placement").hidden=!design.image&&!design.text;
  $("measurements").replaceChildren();
  $("photo-progress").textContent=["L","R"].filter(hasRealFoot).map(side=>names[side]+"已完成 FootScan 采集").join(" · ");
  $("review").replaceChildren();
  for(const index of ["L","R"]) {
    const foot=draft.feet[index], options=draft.sides[index];
    const result=foot ? Object.entries(foot.metrics).map(([key,value])=>metrics[key]+" "+value+" mm").join(" · ")+"（"+foot.source+(foot.session?" / "+foot.session:"")+"）" : "";
    if(foot)details($("measurements"),names[index],result);
    const size=referenceEuropeanSize(foot?.metrics?.length);
    if(size)details($("measurements"),names[index]+"参考欧码","EU "+size);
    if(hasRealFoot(index)){
      const earlier=Object.values(draft.footComparisons?.[index]??{});
      for(const prior of earlier){
        const differences=Object.fromEntries(Object.entries(foot.metrics).flatMap(([key,value])=>
          Number.isFinite(prior.metrics[key])&&!sectionNeedsReview(foot.sections?.[key]) ?
            [[key,Math.round((value-prior.metrics[key])*100)/100]] : []
        ));
        if(Object.keys(differences).length){
          const label=prior.source===foot.source?"同方法复测 · 当前减上次":"当前读数减去"+prior.source;
          details($("measurements"),names[index]+" · "+label,
            [formatFitClearance(differences),prior.recordedAt&&"前次记录 "+prior.recordedAt].filter(Boolean).join(" · "));
        }
      }
    }
    if(foot?.recordedAt || foot?.filename || foot?.fileHash){
      const evidence=document.createElement("section");
      const title=document.createElement("h3");
      evidence.className="measurement-section";
      title.textContent=names[index]+"采集记录";
      evidence.append(title);
      if(foot.recordedAt)details(evidence,"录入时间",new Date(foot.recordedAt).toLocaleString());
      if(foot.filename)details(evidence,"原文件",foot.filename);
      if(foot.inputUnit)details(evidence,"导入单位",foot.inputUnit);
      if(foot.toeDirection)details(evidence,"原始足趾朝向",foot.toeDirection);
      if(foot.fileHash)details(evidence,"文件 SHA-256",foot.fileHash);
      if(foot.method)details(evidence,"测量方式",foot.method);
      $("measurements").append(evidence);
    }
    if(foot?.previewPoints?.length)$("measurements").append(footScanPreview(index,foot.previewPoints));
    if(foot?.sections) {
      const sections=document.createElement("div");
      sections.className="foot-sections";
      for(const [key,section] of Object.entries(foot.sections)){
        const figure=document.createElement("figure"),caption=document.createElement("figcaption");
        const canvas=document.createElement("canvas");
        canvas.width=180;canvas.height=110;
        caption.textContent=metrics[key]+" · 距后跟 "+section.position+" mm";
        const quality=section.quality;
        if(sectionNeedsReview(section)){
          caption.textContent+=" · 需复核轮廓（"+quality.contours+" 段，"+quality.openEnds+" 个开口端，"+
            quality.branchPoints+" 个分支点）";
        }
        const context=canvas.getContext("2d"),points=section.lines.flat();
        const min=Math.min(...points.map(([x])=>x)),max=Math.max(...points.map(([x])=>x));
        const height=Math.max(...points.map(([,z])=>z));
        const scale=Math.min(160/Math.max(1,max-min),90/Math.max(1,height));
        context.strokeStyle="#396759";
        context.beginPath();
        for(const [[a,b],[c,d]] of section.lines){
          context.moveTo(90+(a-(max+min)/2)*scale,100-b*scale);
          context.lineTo(90+(c-(max+min)/2)*scale,100-d*scale);
        }
        context.stroke();
        figure.append(canvas,caption);sections.append(figure);
      }
      $("measurements").append(sections);
    }
    details($("review"),names[index].replace("脚","鞋"),"鞋面 "+options.upper+" · 鞋底 "+options.sole+
      (options.image?" · 已放置 Logo":"")+(options.text?" · "+options.text:"")+" / "+result);
  }
  $("fit-references").replaceChildren();
  for(const reference of draft.fitReferences[draft.model]??[]){
    const row=document.createElement("div"), label=document.createElement("span"), remove=document.createElement("button");
    row.className="fit-reference-row";
    label.textContent=reference.size+" · "+(names[reference.side]??"两侧通用")+" · "+(reference.name??"手填尺寸")+" · "+reference.length+" × "+reference.ball+" mm";
    remove.type="button";remove.textContent="移除";
    remove.setAttribute("aria-label","移除内腔参考 "+reference.size);
    remove.addEventListener("click",()=>{
      draft.fitReferences[draft.model]=draft.fitReferences[draft.model].filter(item=>item!==reference);
      save();refresh();
    });
    row.append(label,remove);$("fit-references").append(row);
  }
  const result=fitAssessment();
  renderFootConfirmation(result);
  $("fit-results").replaceChildren();
  const targetForm=$("fit-target-form");
  const targetKey=fitTargetKey();
  if(targetForm.dataset.targetKey!==targetKey){
    for(const [key,value] of Object.entries(currentFitTargets()))targetForm.elements.namedItem(key).value=value;
    targetForm.dataset.targetKey=targetKey;
    $("fit-target-status").textContent="";
  }
  for(const [index,assessment] of Object.entries(result)){
    details($("fit-results"),names[index],assessment.text);
    if(assessment.missing?.length||assessment.uncertain?.length){
      const upload=document.createElement("button");
      upload.type="button";
      upload.textContent="补充"+names[index]+"足扫";
      upload.addEventListener("click",()=>{
        const mode=$("capture-mode"),form=$("foot-form");
        mode.value="scan";
        mode.dispatchEvent(new Event("change"));
        if(form.elements.side.value!==index)form.elements.mesh.value="";
        form.elements.side.value=index;
        syncStudioFields();
        form.elements.mesh.scrollIntoView({block:"center"});
        form.elements.mesh.focus({preventScroll:true});
      });
      $("fit-results").append(upload);
    }
    if(assessment.ranked?.length>1||assessment.manualChoice){
      const comparison=document.createElement("section"),summary=document.createElement("h3");
      comparison.className="measurement-section";
      summary.textContent=names[index]+"候选尺码余量对照";
      comparison.append(summary);
      for(const [rank,{reference,clearance}] of assessment.ranked.entries()){
        const source={last:"鞋楦参考",cavity:"鞋腔网格",manual:"手工录入"}[reference.kind]??"参考尺寸";
        const scope=names[reference.side]??"左右通用";
        const chosen=reference===assessment.reference;
        details(comparison,reference.size+" · "+source+" · "+scope+
          (chosen?" · 当前采用":"")+(rank===0?" · 推荐":""),
          formatFitClearance(clearance));
        if(!chosen||assessment.manualChoice){
          const button=document.createElement("button");
          button.type="button";
          button.textContent=chosen?"恢复自动推荐":"采用 "+reference.size;
          button.addEventListener("click",()=>{
            const selection=(draft.fitChoices??={})[fitTargetKey()]??={};
            if(chosen)delete selection[index];
            else selection[index]=fitReferenceKey(reference);
            save();refresh();
          });
          comparison.append(button);
        }
      }
      $("fit-results").append(comparison);
    }
    const sections=draft.feet[index]?.sections;
    if(sections&&assessment.reference?.outlines)renderFitSections($("fit-results"),sections,assessment.reference,assessment.sampledSections);
    details($("review"),names[index]+"适配",assessment.text);
  }
  renderVolumeFit(result);
  if(!$("confirm-panel").hidden)renderConfirmationReport(result);
  renderProduction();
  syncStudioFields();

}

const exhibitToolbar=$("exhibit-toolbar");
const exhibitMain=exhibitToolbar.closest("main");
const exhibitModes=[...exhibitToolbar.querySelectorAll("[data-exhibit-mode]")];
const exhibitLinks=[...$("exhibit-nav").querySelectorAll("[data-exhibit-stop]")];
const exhibitStops=exhibitLinks.map(link=>$(link.dataset.exhibitStop));
const exhibitCanvas=$("exhibit-world");
const cabinetGallery=$("cabinet-gallery");
const cabinetDetail=$("cabinet-detail");
const showroom=$("exhibit-shoes");
const cabinetModels=$("cabinet-models");
let hoveredCabinetShoe,focusedCabinetShoe;
const cabinetButtons=new Map(galleryModels.map((id,index)=>{
  const button=document.createElement("button");
  button.type="button";
  button.setAttribute("aria-haspopup","dialog");
  const label=document.createElement("span");
  label.textContent=shoeCatalog[id].title;
  button.append(label);
  button.addEventListener("pointerenter",event=>{
    if(event.pointerType==="touch")return;
    hoveredCabinetShoe=id;
    scheduleExhibit();
  });
  button.addEventListener("pointerleave",()=>{
    if(hoveredCabinetShoe===id)hoveredCabinetShoe=undefined;
    scheduleExhibit();
  });
  button.addEventListener("focus",()=>{
    if(button.matches(":focus-visible"))focusedCabinetShoe=id;
    scheduleExhibit();
  });
  button.addEventListener("blur",()=>{
    if(focusedCabinetShoe===id)focusedCabinetShoe=undefined;
    scheduleExhibit();
  });
  button.addEventListener("click",()=>{
    if(exhibitMain.dataset.exhibit!=="space")return;
    cabinetDetail.showModal();
    changeGallery(index-galleryIndex);
  });
  cabinetModels.append(button);
  return [id,button];
}));
const reducedExhibitMotion=matchMedia("(prefers-reduced-motion: reduce)");
let exhibitMode=wideShowroom.matches?"space":"flat",exhibitFrame=0,exhibitWorld,exhibitWorldPromise;
try {
  const savedView=localStorage.getItem("duchan-exhibit-view");
  if(savedView==="space"||savedView==="flat") exhibitMode=savedView;
} catch {}

const exhibitTop=panel=>panel.getBoundingClientRect().top+scrollY;

function drawExhibit() {
  exhibitFrame=0;
  if(exhibitMain.dataset.workflowTheme==="cabinet"){
    exhibitWorld?.render(0);
    return;
  }
  if(exhibitMain.dataset.exhibit!=="space")return;
  const anchor=scrollY+innerHeight*.38;
  let current=0,nearest=Infinity;
  exhibitStops.forEach((panel,index)=>{
    const distance=exhibitTop(panel)+Math.min(panel.offsetHeight*.36,innerHeight*.29)-anchor;
    if(Math.abs(distance)<nearest){nearest=Math.abs(distance);current=index;}
  });
  exhibitLinks.forEach((link,index)=>{
    if(index===current)link.setAttribute("aria-current","location");
    else link.removeAttribute("aria-current");
  });
  if(!exhibitWorld||cabinetDetail.open)return;
  const galleryRect=cabinetGallery.getBoundingClientRect();
  const highlight=hoveredCabinetShoe??focusedCabinetShoe;
  for(const location of exhibitWorld.render(reducedExhibitMotion.matches?0:scrollY,highlight)){
    const {id,x,y,width,height}=location;
    const button=cabinetButtons.get(id);
    button.style.left=x-galleryRect.left+"px";
    button.style.top=y-galleryRect.top+"px";
    button.style.width=width+"px";
    button.style.height=height+"px";
    button.classList.add("cabinet-shoe-ready");
    button.classList.toggle("cabinet-shoe-lit",id===highlight);
  }
}

function scheduleExhibit() {
  if((exhibitMain.dataset.exhibit==="space"||exhibitMain.dataset.workflowTheme==="cabinet")&&!exhibitFrame)exhibitFrame=requestAnimationFrame(drawExhibit);
}

function showExhibitSpace(isHome) {
  const space=isHome&&exhibitMode==="space";
  const confirming=showroom.dataset.view==="confirm";
  const cabinetWorkflow=!isHome&&exhibitMode==="space"&&["design","measure","confirm"].includes(showroom.dataset.view);
  exhibitToolbar.hidden=!isHome&&!confirming;
  $("exhibit-nav").hidden=!space;
  $("exhibit-fit").hidden=!space;
  cabinetGallery.hidden=!space;
  exhibitMain.dataset.exhibit=space?"space":"flat";
  exhibitMain.dataset.workflowTheme=cabinetWorkflow?"cabinet":"plain";
  exhibitCanvas.hidden=!(space||cabinetWorkflow)||!exhibitWorld;
  if((space||cabinetWorkflow)&&!exhibitWorld)loadExhibitWorld();
  if(space&&showroom.parentElement!==cabinetDetail)cabinetDetail.append(showroom);
  if(!space&&showroom.parentElement===cabinetDetail){
    cabinetDetail.close();
    cabinetDetail.after(showroom);
  }
  exhibitModes.forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.exhibitMode===exhibitMode)));
  if(space){
    const chart=$("exhibit-measurements");
    chart.replaceChildren();
    const sides=["L","R"].filter(hasRealFoot);
    if(!sides.length){
      const empty=document.createElement("p");
      empty.textContent="录入实测尺寸后，这里会显示左右脚对比。";
      chart.append(empty);
    }
    for(const [key,label] of [["length","足长"],["ball","前掌宽"]]){
      const values=sides.map(side=>({side,value:draft.feet[side].metrics?.[key]})).filter(item=>Number.isFinite(item.value)&&item.value>0);
      if(!values.length)continue;
      const heading=document.createElement("h3"),list=document.createElement("dl");
      heading.textContent=label;
      const max=Math.max(...values.map(item=>item.value))*1.12;
      for(const {side,value} of values){
        const name=document.createElement("dt"),reading=document.createElement("dd"),bar=document.createElement("span");
        name.textContent=side==="L"?"左脚":"右脚";
        bar.setAttribute("aria-hidden","true");
        bar.style.setProperty("--exhibit-bar",100*value/max+"%");
        reading.append(bar,document.createTextNode(value.toFixed(1)+" mm"));
        list.append(name,reading);
      }
      chart.append(heading,list);
    }
  }else if(isHome)updateNeighbors();
  scheduleExhibit();
}

$("cabinet-close").addEventListener("click",()=>cabinetDetail.close());
cabinetDetail.addEventListener("click",event=>{
  if(event.target===cabinetDetail)cabinetDetail.close();
});
cabinetDetail.addEventListener("close",()=>{
  hoveredCabinetShoe=undefined;
  scheduleExhibit();
});

function loadExhibitWorld(){
  if(exhibitWorldPromise)return;
  exhibitWorldPromise=import("./home-preview.js")
    .then(({createExhibit})=>createExhibit(exhibitCanvas,scheduleExhibit,galleryModels))
    .then(world=>{
      exhibitWorld=world;
      if(exhibitMain.dataset.exhibit==="space"||exhibitMain.dataset.workflowTheme==="cabinet"){
        exhibitCanvas.hidden=false;
        scheduleExhibit();
      }
    }).catch(()=>{exhibitWorldPromise=undefined;});
}

exhibitModes.forEach(button=>button.addEventListener("click",()=>{
  exhibitMode=button.dataset.exhibitMode;
  try { localStorage.setItem("duchan-exhibit-view",exhibitMode); } catch {}
  showExhibitSpace(!$("home-panel").hidden);
  if(!$("confirm-panel").hidden)renderConfirmationReport();
}));
exhibitLinks.forEach((link,index)=>link.addEventListener("click",event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  const panel=exhibitStops[index];
  if(event.detail===0){
    panel.tabIndex=-1;
    panel.focus({preventScroll:true});
  }
  window.scrollTo({top:Math.max(0,exhibitTop(panel)-exhibitToolbar.offsetHeight-30),behavior:reducedExhibitMotion.matches?"instant":"smooth"});
}));
addEventListener("scroll",scheduleExhibit,{passive:true});
addEventListener("resize",scheduleExhibit);
reducedExhibitMotion.addEventListener("change",()=>showExhibitSpace(!$("home-panel").hidden));

function route() {
  const hash=location.hash.slice(1);
  if(hash==="cabinet")exhibitMode="space";
  const [page,model,section]=hash.split("/");
  const active=stages.includes(page)?page:"home";
  const showPublicExample=active==="confirm"&&model==="example";
  if(showPublicExample&&section==="space")exhibitMode="space";
  setConfirmationExample(showPublicExample);
  if(["design","measure","confirm"].includes(active) && model && Object.hasOwn(shoeCatalog,model)) {
    selectDesignModel(model);
    galleryIndex=galleryModels.indexOf(model);
    save();
  }
  document.querySelector(".workbench").dataset.view=active;
  $("flow").hidden=active==="home";
  for(const step of stages) $(step+"-panel").hidden=step!==active;
  document.querySelectorAll(".steps a").forEach(link=>{
    if(link.hash==="#"+active) link.setAttribute("aria-current","step");
    else link.removeAttribute("aria-current");
  });
  $("notice").textContent="";
  if(active==="orders") loadOrders();
  if(active==="measure"&&!["scan-L","scan-R"].includes(section)) $("foot-form").elements.side.value=side;
  refresh();
  $("process").hidden=active!=="home";
  showExhibitSpace(active==="home");
  if(showPublicExample)void loadConfirmationExample();
  if(active==="measure"&&model==="result"&&/^[a-f0-9]{32}$/.test(section)&&!photoConfirm.disabled){
    runPhotoScan({id:section});
    return;
  }
  if(active==="confirm"&&section==="production-review"){
    $("production-review").open=true;
    $("production-review").scrollIntoView();
  } else if(active==="measure"&&["scan-L","scan-R"].includes(section)) {
    const captureMode=$("capture-mode"),scanForm=$("foot-form");
    const scanSide=section.slice(-1);
    if(scanForm.elements.side.value!==scanSide)scanForm.elements.mesh.value="";
    scanForm.elements.side.value=scanSide;
    captureMode.value="scan";
    captureMode.dispatchEvent(new Event("change",{bubbles:true}));
    syncStudioFields();
    scanForm.elements.mesh.scrollIntoView({block:"center"});
    scanForm.elements.mesh.focus({preventScroll:true});
  } else if(active==="measure"&&["fit-results","fit-reference","volume-fit"].includes(section)) {
    $(section).scrollIntoView();
    $(section).querySelector("[tabindex='-1']")?.focus({preventScroll:true});
  }
  else if(hash==="process") $("process").scrollIntoView();
  else window.scrollTo(0,0);
}

buttons.forEach(button=>button.addEventListener("click",()=>{
  side=button.dataset.side;$("foot-form").elements.side.value=side;refresh();
}));
document.querySelectorAll("[data-angle]").forEach(button=>button.addEventListener("click",()=>{
  ($("home-panel").hidden||displayedModel!==galleryModels[galleryIndex]?preview:homePreview).view(button.dataset.angle);
}));
document.querySelectorAll("[data-color]").forEach(button=>button.addEventListener("click",()=>edit({upper:button.dataset.color})));
controls.forEach(input=>{
  const field=input.dataset.design;
  const value=()=>input.type==="range"?Number(input.value):input.value;
  input.addEventListener("input",()=>preview.show({...draft.sides[side],[field]:value()},side,draft.model));
  input.addEventListener("change",()=>edit({[field]:value()}));
});
$("undo").addEventListener("click",()=>{
  const item=historyBySide[side].pop();
  if(item){draft.sides[side]=item;save();refresh()}
});
$("remove-decal").addEventListener("click",()=>edit({image:null}));
const stickers=[
  ["星轨","data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 100'%3E%3Crect width='160' height='100' rx='18' fill='%23f2c14e'/%3E%3Cpath d='M35 70 80 12l10 38 35-8-45 46-8-38z' fill='%231c355e'/%3E%3C/svg%3E"],
  ["山形","data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 100'%3E%3Crect width='160' height='100' rx='18' fill='%23dce8df'/%3E%3Cpath d='m10 82 48-55 24 28 16-18 52 45z' fill='%234d7464'/%3E%3Cpath d='m58 27 12 27-12-8-10 11z' fill='%23fff'/%3E%3C/svg%3E"],
  ["圆点","data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 100'%3E%3Crect width='160' height='100' rx='18' fill='%23edddd0'/%3E%3Cg fill='%23a64b35'%3E%3Ccircle cx='40' cy='30' r='13'/%3E%3Ccircle cx='85' cy='65' r='18'/%3E%3Ccircle cx='125' cy='30' r='9'/%3E%3C/g%3E%3C/svg%3E"],
  ["闪电","data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 100'%3E%3Crect width='160' height='100' rx='18' fill='%2322292b'/%3E%3Cpath d='m92 8-54 52h35L55 96l67-60H87z' fill='%23f2c14e'/%3E%3C/svg%3E"]
];
const stickerLibrary=$("sticker-library");
stickers.forEach(([name,image])=>{
  const button=document.createElement("button");button.type="button";button.className="sticker-card";button.setAttribute("aria-pressed","false");
  const previewImage=new Image();previewImage.src=image;previewImage.alt=name+"贴纸预览";
  const label=document.createElement("span");label.textContent=name;button.append(previewImage,label);stickerLibrary.append(button);
  button.addEventListener("click",()=>{stickerReady=true;stickerLibrary.querySelectorAll("button").forEach(item=>item.setAttribute("aria-pressed","false"));button.setAttribute("aria-pressed","true");edit({image});preview.setPlacementMode?.((x,y)=>{if(stickerReady){edit({x,y});$("placement-note").textContent="贴纸已放置，可继续调整大小或旋转。";}});$("placement-note").textContent="已选择「"+name+"」，请点击左侧鞋面放置贴纸。";});
});
let decalRequest=0;
$("decal").addEventListener("change",async event=>{
  const input=event.target,file=input.files[0],target=side;
  if(!file)return;
  const request=++decalRequest,model=draft.model,sourceSides=draft.sides;
  input.value="";
  try {
    if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>8_000_000)
      throw Error("请选择 8 MB 以内的 PNG、JPG 或 WebP 图片。");
    const bitmap=await createImageBitmap(file);
    if(request!==decalRequest||model!==draft.model||sourceSides!==draft.sides){
      bitmap.close();
      if(request===decalRequest)$("notice").textContent="设计草稿已切换，请在对应鞋款重新上传标识。";
      return;
    }
    const shrink=Math.min(1,512/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(bitmap.width*shrink));
    canvas.height=Math.max(1,Math.round(bitmap.height*shrink));
    canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    stickerReady=true;
    edit({image:canvas.toDataURL("image/png")},target);
    preview.setPlacementMode?.((x,y)=>{if(stickerReady){edit({x,y});$("placement-note").textContent="自定义贴纸已放置，可继续调整大小或旋转。";}});
    $("placement-note").textContent="已选择自定义贴纸，请点击左侧鞋面放置。";
  } catch(error) { if(request===decalRequest&&model===draft.model)$("notice").textContent=error.message; }
});

function readDesignTransfer(file){
  if(file?.format!=="duchan-shoe-design"||file.version!==1||!Object.hasOwn(shoeCatalog,file.model)){
    throw Error("请选择有效的兜川设计稿。");
  }
  if(file.modelVersion!==shoeCatalog[file.model].version)throw Error("鞋款模型版本与本机不一致。");
  const ranges={x:[-1,1],y:[-1,1],scale:[.55,1.5],roll:[-180,180]};
  const sides=Object.fromEntries(["L","R"].map(side=>{
    const design=file.sides?.[side];
    if(!design||![design.upper,design.sole].every(color=>typeof color==="string"&&/^#[a-f0-9]{6}$/i.test(color))||
        typeof design.text!=="string"||design.text.length>24){
      throw Error("设计稿的颜色或文字无效。");
    }
    for(const [key,[min,max]] of Object.entries(ranges)){
      if(!Number.isFinite(design[key])||design[key]<min||design[key]>max)throw Error("设计稿的标识位置无效。");
    }
    if(design.image!==null){
      const prefix="data:image/png;base64,";
      if(typeof design.image!=="string"||design.image.length>1_500_000||!design.image.startsWith(prefix)||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(design.image.slice(prefix.length))){
        throw Error("设计稿的标识图片无效。");
      }
      const header=atob(design.image.slice(prefix.length,prefix.length+32));
      const bytes=Uint8Array.from(header,value=>value.charCodeAt(0));
      const view=new DataView(bytes.buffer);
      const width=bytes.length>=24?view.getUint32(16):0,height=bytes.length>=24?view.getUint32(20):0;
      if(!header.startsWith("\x89PNG\r\n\x1a\n")||header.slice(12,16)!=="IHDR"||
          width<1||height<1||width>512||height>512){
        throw Error("标识 PNG 的尺寸无效。");
      }
    }
    const {upper,sole,text,image,x,y,scale,roll}=design;
    return [side,{upper,sole,text,image,x,y,scale,roll}];
  }));
  return {model:file.model,sides};
}

$("download-design").addEventListener("click",()=>{
  const file={format:"duchan-shoe-design",version:1,model:draft.model,
    modelVersion:shoeCatalog[draft.model].version,sides:draft.sides};
  const link=document.createElement("a"),uri=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:"application/json"}));
  link.href=uri;link.download="DUCHAN-"+draft.model+"-design.json";link.click();
  setTimeout(()=>URL.revokeObjectURL(uri),1000);
  $("design-transfer-status").textContent="已下载设计稿。";
});

$("import-design").addEventListener("change",async event=>{
  const input=event.currentTarget,file=input.files[0],status=$("design-transfer-status");
  if(!file)return;
  input.disabled=true;
  try{
    if(file.size>3_100_000)throw Error("设计稿文件过大。");
    const {model,sides}=readDesignTransfer(JSON.parse(await file.text()));
    selectDesignModel(model);
    draft.sides=sides;
    galleryIndex=galleryModels.indexOf(model);
    historyBySide.L.length=0;historyBySide.R.length=0;
    save();
    const hash="#design/"+model;
    if(location.hash===hash)refresh();
    else location.hash=hash;
    status.textContent="已导入 "+shoeCatalog[model].title+" 的左右鞋设计。";
  }catch(error){status.textContent=error instanceof SyntaxError?"无法读取 JSON 设计稿。":error.message;}
  finally{input.value="";input.disabled=false;}
});

async function fetchMeasurement(spec) {
  const response=await fetch("/api/foot",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(spec)});
  const value=await response.json();
  if(!response.ok)throw Error(value.error);
  return value;
}

async function measure(task) {
  if(measuring)return;
  measuring=true;
  const buttons=[...document.querySelectorAll("#foot-form button,#photo-form button,#manual-foot-form button,#store-inbox-form button,#sample")];
  buttons.forEach(button=>{button.disabled=true});
  $("notice").textContent="正在测量足部…";
  try {
    const results=await task();
    if(!results.length){
      $("notice").textContent="采集内容已切换，请确认当前测量结果。";
      return false;
    }
    const pair={...draft.feet,...Object.fromEntries(results.map(item=>[item.side,item]))};
    if(pair.L?.fileHash&&pair.L.fileHash===pair.R?.fileHash){
      throw Error("左右脚使用了同一个采集文件，请为当前脚侧选择单独拍摄或扫描的文件。");
    }
    const recordedAt=new Date().toISOString();
    for(const {rawFile,...item} of results){
      const previous=draft.feet[item.side];
      if(previous&&previous.source!=="合成足模"&&(!item.fileHash||previous.fileHash!==item.fileHash||previous.source!==item.source)){
        const bySource=(draft.footComparisons??={})[item.side]??={};
        bySource[previous.source]={source:previous.source,recordedAt:previous.recordedAt,metrics:Object.fromEntries(
          Object.entries(previous.metrics).filter(([key])=>!sectionNeedsReview(previous.sections?.[key]))
        )};
      }
      draft.feet[item.side]={...item,recordedAt};
      if(rawFile)recentFootFiles[item.side]={file:rawFile,hash:item.fileHash};
    }
    $("notice").textContent="测量已带入当前方案。";
    save();refresh();
    return true;
  } catch(error) { $("notice").textContent=error.message; }
  finally { measuring=false;buttons.forEach(button=>{button.disabled=false}); }
}
function hasRealFoot(side){
  const foot=draft.feet[side];
  return Boolean(foot&&foot.source!=="合成足模");
}

const profileRanges={length:[100,400],ball:[25,210],heel:[10,210],instep:[10,250]};

function readFootProfile(profile){
  if(profile?.format!=="duchan-foot-profile"||profile.version!==1||
      !profile.feet||typeof profile.feet!=="object"||Array.isArray(profile.feet)){
    throw Error("请选择有效的兜川尺寸档案。");
  }
  const entries=Object.entries(profile.feet);
  if(!entries.length||entries.some(([side])=>!["L","R"].includes(side)))throw Error("足型档案缺少有效侧别。");
  return entries.map(([side,record])=>{
    const values=record?.metrics;
    if(!values||!Number.isFinite(values.length)||Object.entries(values).some(([key,value])=>{
      if(!Object.hasOwn(profileRanges,key)||!Number.isFinite(value))return true;
      const [min,max]=profileRanges[key];
      return value<min||value>max||(key!=="length"&&value>=values.length);
    }))throw Error(names[side]+"档案尺寸无效，请核对毫米单位。");
    const origin=typeof record.source==="string"&&record.source.trim()?record.source.trim().slice(0,80):"未记录";
    if(origin==="合成足模")throw Error("该档案含示例足模，请使用实测档案。");
    const capturedAt=typeof record.capturedAt==="string"&&record.capturedAt.length<=40&&
      Number.isFinite(Date.parse(record.capturedAt))?new Date(record.capturedAt).toISOString():undefined;
    return {side,source:"尺寸档案导入",metrics:values,origin,capturedAt,
      method:["原始来源 · "+origin,capturedAt&&"原始采集时间 "+capturedAt].filter(Boolean).join(" · ")};
  });
}

$("export-foot-profile").addEventListener("click",()=>{
  const feet=Object.fromEntries(["L","R"].filter(hasRealFoot).map(side=>{
    const foot=draft.feet[side];
    const values=Object.fromEntries(Object.entries(foot.metrics).filter(([key])=>
      Object.hasOwn(profileRanges,key)&&!sectionNeedsReview(foot.sections?.[key])));
    return [side,{source:foot.origin??foot.source,metrics:values,
      capturedAt:foot.source==="尺寸档案导入"?foot.capturedAt:foot.recordedAt}];
  }));
  const profile={format:"duchan-foot-profile",version:1,feet};
  const status=$("foot-profile-status");
  try{readFootProfile(profile);}catch(error){status.textContent=error.message;return;}
  const uri=URL.createObjectURL(new Blob([JSON.stringify(profile,null,2)],{type:"application/json"}));
  const link=document.createElement("a");
  link.href=uri;link.download="duchan-foot-profile.json";link.click();
  setTimeout(()=>URL.revokeObjectURL(uri),1000);
  status.textContent="已下载尺寸档案。";
});

$("import-foot-profile").addEventListener("change",async event=>{
  const input=event.currentTarget,file=input.files[0],status=$("foot-profile-status");
  if(!file)return;
  input.disabled=true;
  try{
    if(file.size>8192)throw Error("尺寸档案超过 8 KB。");
    const profile=readFootProfile(JSON.parse(await file.text()));
    if(await measure(()=>profile))status.textContent="已导入 "+profile.map(foot=>names[foot.side]).join("、")+"尺寸。";
  }catch(error){status.textContent=error instanceof SyntaxError?"无法读取 JSON 尺寸档案。":error.message;}
  finally{input.value="";input.disabled=false;}
});

$("sample").addEventListener("click",()=>{
  const sides=["L","R"].filter(side=>!hasRealFoot(side));
  if(!sides.length){
    $("notice").textContent="左右脚已有实测记录。";
    return;
  }
  measure(()=>Promise.all(sides.map(side=>fetchMeasurement({side,sample:true}))));
});
$("foot-form").addEventListener("submit",event=>{
  event.preventDefault();
  const data=new FormData(event.target),file=data.get("mesh"),origin=$("capture-mode").value;
  measure(async()=>{
    if(!file.size||file.size>8_000_000)throw Error("请选择 8 MB 以内的足扫网格。");
    const encoded=(await readFile(file)).split(",")[1];
    const result=await fetchMeasurement({name:file.name,data:encoded,side:data.get("side"),unit:data.get("unit"),
      toeDirection:data.get("toeDirection"),origin,session:data.get("session")});
    return [{...result,rawFile:file}];
  });
});
$("capture-mode").addEventListener("change",()=>{
  const mode=$("capture-mode").value;
  $("photo-form").hidden=mode!=="photo";
  $("manual-foot-form").hidden=mode!=="manual";
  $("foot-form").hidden=mode!=="scan"&&mode!=="store";
  $("store-session").hidden=mode!=="store";
  $("store-inbox-form").hidden=mode!=="store";
  if(mode==="manual")loadManualFoot();
  updateReferenceSize();
  if(mode==="store")showStoreCaptureStatus();
});

async function showStoreCaptureStatus(){
  const output=$("store-inbox-status");
  output.textContent="正在检查扫描目录…";
  try{
    const response=await fetch("/api/store-capture-status",{cache:"no-store"});
    if(!response.ok)throw Error("无法检查扫描目录。");
    const {configured,available}=await response.json();
    output.textContent=available?"扫描目录可用。设备完成导出后可按编号导入。":
      configured?"扫描目录目前不可访问，可继续手动上传。":"本机尚未配置扫描目录，可手动上传足扫。";
  }catch(error){output.textContent="无法检查扫描目录，可手动上传足扫。";}
}
$("manual-foot-form").addEventListener("submit",async event=>{
  event.preventDefault();
  const form=event.currentTarget,{side,length,ball}=Object.fromEntries(new FormData(form));
  const measurements={length:Number(length),ball:Number(ball)};
  const status=$("manual-foot-status");
  if(!["L","R"].includes(side)||!Number.isFinite(measurements.length)||!Number.isFinite(measurements.ball)||
      measurements.length<100||measurements.length>400||measurements.ball<25||measurements.ball>210||
      measurements.ball>=measurements.length){
    status.textContent="请核对毫米单位、足长和前掌宽。";
    return;
  }
  if(!await measure(()=>[{side,source:"手工实测录入",metrics:measurements,method:"足长与前掌宽"}]))return;
  const other=side==="L"?"R":"L";
  manualEdits.delete(side);
  if(!hasRealFoot(other))form.elements.side.value=other;
  syncStudioFields();
  status.textContent=names[side]+"已保存。"+(hasRealFoot(other)?"左右脚实测尺寸均已录入。":"请继续录入"+names[other]+"。");
});
$("store-inbox-form").addEventListener("submit",event=>{
  event.preventDefault();
  const {session,unit,toeDirection}=Object.fromEntries(new FormData(event.currentTarget));
  measure(async()=>{
    const response=await fetch("/api/store-capture",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({session,unit,toeDirection,includeMesh:true})});
    const results=await response.json();
    if(!response.ok)throw Error(results.error);
    const captured=results.map(({meshData,...measurement})=>{
      const file=meshData?new File([Uint8Array.from(atob(meshData),character=>character.charCodeAt(0))],
        measurement.filename,{type:"application/octet-stream"}):null;
      return {...measurement,rawFile:file};
    });
    return captured;
  });
});

function saveFitReference(model,reference){
  const refs=draft.fitReferences[model]??=[];
  const index=refs.findIndex(row=>row.size===reference.size&&(row.side??"")===reference.side&&
    (row.kind??"manual")===reference.kind);
  if(index<0)refs.push(reference);
  else refs[index]=reference;
  save();refresh();
}

$("fit-form").addEventListener("submit",event=>{
  event.preventDefault();
  const form=new FormData(event.target),size=form.get("size").trim();
  if(!size)return;
  const values=Object.fromEntries(Object.keys(metrics).map(key=>[key,Number(form.get(key))]));
  saveFitReference(draft.model,{size,side:form.get("side"),kind:"manual",...values});
});

$("fit-mesh-reference").addEventListener("submit",async event=>{
  event.preventDefault();
  const form=event.currentTarget,data=new FormData(form),file=data.get("mesh"),size=data.get("size").trim();
  const output=$("fit-reference-status"),button=form.querySelector("button"),model=draft.model;
  if(!size||!file?.size||file.size>8_000_000){output.textContent="请输入尺码并选择 8 MB 以内的参考网格。";return;}
  button.disabled=true;output.textContent="正在提取参考截面…";
  try {
    const encoded=(await readFile(file)).split(",")[1];
    const response=await fetch("/api/cavity",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({name:file.name,data:encoded,side:data.get("side"),unit:data.get("unit")})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    if(model!==draft.model)throw Error("当前鞋款已切换，请返回原鞋款重新导入。");
    const values=Object.fromEntries(Object.entries(result.measurements).map(([key,value])=>[key,Math.round(value*100)/100]));
    if(data.get("kind")==="cavity"){
      recentCavityFiles.delete(result.sha256);
      recentCavityFiles.set(result.sha256,file);
      if(recentCavityFiles.size>6)recentCavityFiles.delete(recentCavityFiles.keys().next().value);
    }
    saveFitReference(model,{size,side:result.side,kind:data.get("kind"),name:result.name,hash:result.sha256,unit:data.get("unit"),
      outlines:result.outlines,positions:result.sections,...values});
    output.textContent="已保存 "+names[result.side]+" "+size+" 的参考尺寸。";
  } catch(error){output.textContent=error.message;}
  finally{button.disabled=false;}
});

function renderFitSections(parent,sections,reference,sampledSections){
  const group=document.createElement("div"),legend=document.createElement("p");
  legend.className="quiet";
  legend.textContent="绿线为足扫，蓝线为"+(reference.kind==="last"?"鞋楦":"鞋内腔")+"。各截面按底部和宽度中心对齐，红点表示参考轮廓外的抽样点。";
  group.className="foot-sections";
  for(const [key,section] of Object.entries(sections)){
    const matching=reference.outlines[key];
    if(!matching?.length||!section.lines.length)continue;
    const figure=document.createElement("figure"),canvas=document.createElement("canvas"),caption=document.createElement("figcaption");
    canvas.width=180;canvas.height=110;
    const context=canvas.getContext("2d");
    const profiles=[section.lines,matching].map(alignedSection);
    const scale=Math.min(160/Math.max(1,...profiles.map(profile=>profile.width)),94/Math.max(1,...profiles.map(profile=>profile.height)));
    profiles.forEach(({lines},i)=>{
      context.strokeStyle=i?"#485fac":"#23855b";
      context.beginPath();
      for(const [[a,b],[c,d]] of lines){context.moveTo(90+a*scale,100-b*scale);context.lineTo(90+c*scale,100-d*scale);}
      context.stroke();
    });
    const sampled=sampledSections?.[key];
    caption.textContent=metrics[key]+" · "+(sampled ? (sampled.outside ? sampled.outside+" 点超出" : "未抽到超出点") : "轮廓需复核");
    if(sampled){
      context.fillStyle="#aa252d";
      for(const [x,z] of sampled.points){
        context.beginPath();context.arc(90+x*scale,100-z*scale,1.8,0,2*Math.PI);context.fill();
      }
    }
    figure.append(canvas,caption);group.append(figure);
  }
  if(group.childElementCount)parent.append(legend,group);
}

const fitTargets={length:10,ball:3,heel:2,instep:3};
function fitTargetKey(){
  return draft.model+":"+shoeCatalog[draft.model].version;
}

function currentFitTargets(){
  return draft.fitTargetsByProduct?.[fitTargetKey()]??fitTargets;
}

$("fit-target-form").addEventListener("submit",event=>{
  event.preventDefault();
  const values=Object.fromEntries([...new FormData(event.currentTarget)].map(([key,value])=>[key,Number(value)]));
  if(Object.keys(fitTargets).some(key=>!Number.isFinite(values[key])||values[key]<0||values[key]>30)){
    $("fit-target-status").textContent="目标余量须在 0 至 30 mm 之间。";
    return;
  }
  (draft.fitTargetsByProduct??={})[fitTargetKey()]=values;
  save();refresh();
  $("fit-target-status").textContent="已保存当前鞋款版本的目标余量。";
});

$("reset-fit-targets").addEventListener("click",()=>{
  if(draft.fitTargetsByProduct)delete draft.fitTargetsByProduct[fitTargetKey()];
  $("fit-target-form").dataset.targetKey="";
  save();refresh();
  $("fit-target-status").textContent="已恢复原型默认余量。";
});
function sectionNeedsReview(section){
  const quality=section?.quality;
  return Boolean(quality&&(quality.openEnds||quality.branchPoints||quality.contours!==1));
}

function formatFitClearance(clearance){
  return Object.entries(clearance).map(([key,value])=>metrics[key]+" "+(value>0?"+":"")+value+" mm").join(" · ");
}

function fitReferenceKey(reference){
  return JSON.stringify([reference.size,reference.side??"",reference.kind??"",reference.hash??""]);
}

function fitAssessment(){
  const refs=draft.fitReferences[draft.model]??[];
  const targets=currentFitTargets();
  return Object.fromEntries(["L","R"].map(side=>{
    const foot=draft.feet[side];
    if(!foot)return [side,{text:"请先完成该脚的测量。"}];
    let eligible=refs.filter(row=>!row.side||row.side===side);
    if(!eligible.length){
      const length=Number(foot.metrics.length),size=referenceEuropeanSize(length);
      const clearance=Object.fromEntries(Object.entries(targets).map(([key,value])=>[key,value]));
      const fallback={size:size?`EU ${size}`:"按足长推荐",kind:"auto",length:length+targets.length,
        ball:Number(foot.metrics.ball||0)+targets.ball,heel:Number(foot.metrics.heel||0)+targets.heel,
        instep:Number(foot.metrics.instep||0)+targets.instep};
      return [side,{size:fallback.size,reference:fallback,clearance,review:[],missing:Object.keys(metrics).filter(key=>!Number.isFinite(foot.metrics[key])),uncertain:[],sampledSections:{},ranked:[{reference:fallback,clearance,score:0}],manualChoice:false,
        text:`${fallback.size} · 根据${names[side]}足扫尺寸自动推荐 · ${formatFitClearance(clearance)}`}];
    }
    const uncertain=Object.keys(metrics).filter(key=>sectionNeedsReview(foot.sections?.[key]));
    const keys=Object.keys(metrics).filter(key=>Number.isFinite(foot.metrics[key])&&!uncertain.includes(key));
    if(!keys.length)return [side,{text:"没有可用于适配的尺寸，请复核足扫。"}];
    const ranked=eligible.map(reference=>{
      const clearance=Object.fromEntries(keys.map(key=>[key,Math.round((reference[key]-foot.metrics[key])*10)/10]));
      const score=keys.reduce((sum,key)=>sum+Math.abs(clearance[key]-targets[key])*(clearance[key]<0?4:1),0);
      return {reference,clearance,score};
    }).sort((a,b)=>Number(a.reference.kind==="last")-Number(b.reference.kind==="last")||a.score-b.score);
    const selection=draft.fitChoices?.[fitTargetKey()]?.[side];
    const chosen=ranked.find(item=>fitReferenceKey(item.reference)===selection);
    const {reference,clearance}=chosen??ranked[0];
    const sampledSections={};
    for(const [key,section] of Object.entries(foot.sections??{})){
      const cavity=reference.outlines?.[key];
      if(uncertain.includes(key)||!cavity?.length||!section.lines.length||!isClosedSection(section.lines))continue;
      const sampled=sampleSectionClearance(alignedSection(section.lines).lines,alignedSection(cavity).lines);
      if(sampled)sampledSections[key]=sampled;
    }
    const review=keys.filter(key=>clearance[key]<targets[key]||clearance[key]>targets[key]*2||sampledSections[key]?.outside);
    const missing=Object.keys(metrics).filter(key=>!Number.isFinite(foot.metrics[key]));
    return [side,{size:reference.size,reference,clearance,review,missing,uncertain,sampledSections,ranked,manualChoice:Boolean(chosen),text:
      (({last:"鞋楦参考",cavity:"鞋腔网格",manual:"实测内腔"}[reference.kind]??"参考尺码")+" "+reference.size)+
      "｜"+(reference.kind==="last"?"鞋楦与足型尺寸差 ":"内腔与足型尺寸差 ")+formatFitClearance(clearance)+
      (review.length?"｜复核 "+review.map(key=>metrics[key]).join("、"):"")+
      (uncertain.length?"｜轮廓待复核 "+uncertain.map(key=>metrics[key]).join("、"):"")+
      (missing.length?"｜待足扫 "+missing.map(key=>metrics[key]).join("、"):"")+
      (targets===fitTargets?"｜原型余量规则，需试穿确认":"｜使用当前鞋款设定余量，需试穿确认")}];
  }));
}

const photo=$("photo-canvas"),photoStatus=$("photo-status");
const photoForm=$("photo-form"), photoConfirm=$("photo-confirm");
const scanStatus=$("foot-generation-status"),bar=$("scan-progress");
const captureSlots=[
  ["top","正上方"],["front-left","左前上方"],["front-right","右前上方"],["side-left","左侧中位"],
  ["side-right","右侧中位"],["arch-left","左足弓低位"],["arch-right","右足弓低位"],["heel-left","左后方"],
  ["heel-right","右后方"],["heel","后跟低位"]
];
const captureShotsPerSlot=3;
let captureIndex=0,captureStream=null,captureFrames=Array.from({length:captureSlots.length},()=>[]);
const captureVideo=$("capture-video"),captureSlotsEl=$("capture-slots");
function renderCaptureSlots(){
  captureSlotsEl.replaceChildren(...captureSlots.map(([id,label],index)=>{
    const item=document.createElement("button"); item.type="button"; item.className="capture-slot";
    item.textContent=`${index+1} ${label}`; item.dataset.index=index; item.setAttribute("role","listitem");
    item.textContent=`${index+1} ${label} · ${captureFrames[index].length}/${captureShotsPerSlot}`;
    item.classList.toggle("is-current",index===captureIndex); item.classList.toggle("is-done",captureFrames[index].length>=captureShotsPerSlot);
    item.addEventListener("click",()=>{captureIndex=index;renderCaptureSlots();updateCaptureGuide();}); return item;
  }));
}
function updateCaptureGuide(){
  const [id,label]=captureSlots[captureIndex]??captureSlots[0];
  $("capture-slot-label").textContent=`${label} · ${captureIndex+1} / ${captureSlots.length}`;
  $("capture-guide").textContent=`请将${photoForm.elements.side.value==="L"?"左":"右"}脚完整放入轮廓内 · ${label}`;
  $("capture-height").textContent=`高度：${id==="top"?"高位":"中/低位"}`;
  const total=captureFrames.reduce((sum,files)=>sum+files.length,0);
  $("capture-cover").textContent=captureFrames[captureIndex].length?`覆盖：已记录 ${captureFrames[captureIndex].length}/${captureShotsPerSlot}`:"覆盖：等待对齐";
  $("capture-quality").textContent=total?`已完成 ${total} 张 · 机位 ${captureIndex+1}/${captureSlots.length}`:"等待摄像头";
  renderCaptureSlots();
}
async function stopCaptureCamera(){
  captureStream?.getTracks().forEach(track=>track.stop()); captureStream=null; captureVideo.srcObject=null;
  $("capture-start").disabled=false; $("capture-shot").disabled=true; $("capture-stop").disabled=true;
}
$("capture-start").addEventListener("click",async()=>{
  try{
    captureStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment",width:{ideal:1280},height:{ideal:1280}},audio:false});
    captureVideo.srcObject=captureStream; await captureVideo.play();
    $("capture-start").disabled=true; $("capture-shot").disabled=false; $("capture-stop").disabled=false;
    $("capture-quality").textContent="请按轮廓对齐"; $("capture-still").textContent="稳定：请保持不动";
  }catch(error){$("capture-quality").textContent="摄像头不可用，请选择照片文件";$("capture-guide").textContent="请允许摄像头权限，或使用下方照片选择";}
});
$("capture-stop").addEventListener("click",stopCaptureCamera);
$("capture-shot").addEventListener("click",async()=>{
  if(!captureVideo.videoWidth)return;
  const canvas=document.createElement("canvas"); canvas.width=captureVideo.videoWidth; canvas.height=captureVideo.videoHeight;
  canvas.getContext("2d").drawImage(captureVideo,0,0);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.9));
  captureFrames[captureIndex].push(new File([blob],`footscan-${photoForm.elements.side.value}-${String(captureIndex+1).padStart(2,"0")}-${captureFrames[captureIndex].length+1}.jpg`,{type:"image/jpeg"}));
  const currentCount=captureFrames[captureIndex].length;
  if(currentCount>=captureShotsPerSlot){const next=captureFrames.findIndex(files=>files.length<captureShotsPerSlot);if(next>=0)captureIndex=next;}
  updateCaptureGuide();
  $("capture-cover").textContent="覆盖：已记录"; $("capture-sharpness").textContent="清晰度：待重建校验";
  const allFrames=captureFrames.flat();
  if(allFrames.length>=captureSlots.length*captureShotsPerSlot){
    const transfer=new DataTransfer(); allFrames.forEach(file=>transfer.items.add(file)); $("foot-photo").files=transfer.files;
    $("foot-photo").dispatchEvent(new Event("change"));
    $("photo-progress").textContent="已完成 10 个规范机位，共 30 张照片。可继续在任意机位补拍，最多 60 张。";
    photoStatus.textContent="可以继续补拍或上传并重建。";
  }
});
photoForm.elements.side.addEventListener("change",()=>{captureFrames=Array.from({length:captureSlots.length},()=>[]);captureIndex=0;updateCaptureGuide();});
renderCaptureSlots(); updateCaptureGuide();

const inputPhotos=$("foot-photo");
const onPages=location.hostname.endsWith(".github.io");
const scanOrigin="http://127.0.0.1:62155";
const previewOrigin="https://jennie35.github.io";
if(onPages){
  $("scan-host-note").hidden=false;
  photoConfirm.textContent="在本机打开重建";
  inputPhotos.required=false;
}else if(location.origin===scanOrigin&&location.hash==="#measure/import"&&window.opener){
  const sender=window.opener;
  function receivePhotos(event){
    if(event.origin!==previewOrigin||event.source!==sender||event.data?.type!=="duchan-photos")return;
    const {files,side,mode}=event.data;
    if(!["L","R"].includes(side)||!["quick","dense"].includes(mode)||!Array.isArray(files)||files.length>60||!files.every(f=>f instanceof File))return;
    window.removeEventListener("message",receivePhotos);
    photoForm.elements.side.value=side;
    photoForm.elements.side.dispatchEvent(new Event("change"));
    photoForm.elements.scanMode.value=mode;
    const transfer=new DataTransfer();
    files.forEach(file=>transfer.items.add(file));
    inputPhotos.files=transfer.files;
    inputPhotos.dispatchEvent(new Event("change"));
    sender.postMessage({type:"duchan-received"},previewOrigin);
    window.opener=null;
    history.replaceState(null,"","#measure");
    (files.length?photoConfirm:inputPhotos).scrollIntoView({block:"center"});
  }
  window.addEventListener("message",receivePhotos);
  sender.postMessage({type:"duchan-ready"},previewOrigin);
}
function openLocalScan(files,side,mode){
  const target=window.open(scanOrigin+"/#measure/import","_blank");
  if(!target){photoStatus.textContent="请允许打开本机重建窗口。";return;}
  photoConfirm.disabled=true;
  photoStatus.textContent="正在连接本机重建服务…";
  function finish(message){
    clearTimeout(timer);
    window.removeEventListener("message",reply);
    photoConfirm.disabled=false;
    photoStatus.textContent=message;
  }
  function reply(event){
    if(event.origin!==scanOrigin||event.source!==target)return;
    if(event.data?.type==="duchan-ready")target.postMessage({type:"duchan-photos",files,side,mode},scanOrigin);
    if(event.data?.type==="duchan-received")finish(files.length?"照片已送到本机窗口，请点击「上传并重建当前脚」。":"请在本机窗口选图并重建。");
  }
  const timer=setTimeout(()=>finish("未连接到本机窗口。请在运行重建服务的电脑上打开 127.0.0.1:62155/#measure。"),12000);
  window.addEventListener("message",reply);
}
let selection=0;
inputPhotos.addEventListener("change",async()=>{
  const id=++selection,files=inputPhotos.files;
  photo.hidden=true;
  photoStatus.textContent=files.length?names[photoForm.elements.side.value]+" · 已选 "+files.length+" 张，点击「"+photoConfirm.textContent+"」。":"";
  if(!files.length)return;
  try{
    const image=await createImageBitmap(files[0]);
    if(id===selection){
      const scale=Math.min(1,360/Math.max(image.width,image.height));
      photo.width=image.width*scale;
      photo.height=image.height*scale;
      photo.getContext("2d").drawImage(image,0,0,photo.width,photo.height);
      photo.hidden=false;
    }
    image.close();
  }catch{photoStatus.textContent="首张照片无法预览，请检查文件格式。";}
});
photoForm.elements.side.addEventListener("change",()=>{
  inputPhotos.value="";
  inputPhotos.dispatchEvent(new Event("change"));
  renderCaptureSlots();
});

async function scanRequest(url,options){
  const response=await fetch(url,{cache:"no-store",...options,signal:AbortSignal.timeout(90000)});
  if(!response.headers.get("Content-Type")?.includes("application/json"))
    throw Error("未连接本机重建服务，请通过本机 Python 服务打开网页。");
  const value=await response.json();
  if(!response.ok)throw Error(value.error);
  return value;
}

let activeScanId;
const cancelScan=$("scan-cancel");
cancelScan.onclick=async()=>{
  cancelScan.disabled=true;
  try{
    await scanRequest("/api/footscan/cancel",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jobId:activeScanId})});
  }catch(error){photoStatus.textContent=error.message;cancelScan.disabled=false;}
};
function scanDuration(seconds){
  const n=Math.ceil(seconds);
  return n<60?n+" 秒":Math.floor(n/60)+" 分 "+n%60+" 秒";
}
photoForm.addEventListener("submit",async event=>{
  event.preventDefault();
  if(photoConfirm.disabled)return;
  const files=[...inputPhotos.files],side=photoForm.elements.side.value;
  const mode=photoForm.elements.scanMode.value;
  if(onPages&&!files.length)return openLocalScan(files,side,mode);
  if(files.length<30||files.length>60){
    photoStatus.textContent="请为同一只脚选择 30–60 张照片。";return;
  }
  if(files.reduce((s,f)=>s+f.size,0)>74000000||files.some(f=>f.size>12000000)){
    photoStatus.textContent="请缩小照片后重试，每张最多 12 MB，合计最多 74 MB。";return;
  }
  if(onPages)return openLocalScan(files,side,mode);
  await runPhotoScan({files,side,mode});
});

async function runPhotoScan({id,files,side,mode}){
  stopCaptureCamera();
  const grid=$("foot-confirmation-grid");
  grid.hidden=true;
  const controls=[...photoForm.querySelectorAll("button,input,select")].filter(el=>!el.disabled);
  controls.forEach(el=>el.disabled=true);
  bar.hidden=false;bar.removeAttribute("value");
  scanStatus.textContent=id?"读取重建记录…":"读取并上传 "+files.length+" 张照片…";
  photoStatus.textContent=scanStatus.textContent;
  $("foot-confirmation").scrollIntoView({block:"center"});
  try{
    let job;
    if(id){
      job=await scanRequest("/api/footscan/status?jobId="+id);
      photoForm.elements.scanMode.value=job.mode;
      photoForm.elements.side.value=job.side;
      enhanceChoice(photoForm.elements.side)?.();
      updateCaptureGuide();
    }else{
      const photos=await Promise.all(files.map(async file=>(await readFile(file)).split(",")[1]));
      job=await scanRequest("/api/footscan/start",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({side,photos,mode})});
      if(location.hash.startsWith("#measure"))history.replaceState(null,"","#measure/result/"+job.jobId);
    }
    side=job.side;
    const title=names[side]+" · "+(job.mode==="dense"?"精细重建":"快速重建");
    activeScanId=job.jobId;
    photoStatus.textContent=title+" · "+job.count+" 张照片";
    cancelScan.hidden=job.status!=="running";
    cancelScan.disabled=false;
    const timing=$("scan-timing");
    timing.hidden=job.status!=="running";
    while(job.status==="running"){
      bar.value=job.progress;
      const stage=title+" · "+job.message+" · "+job.progress+"%";
      if(scanStatus.textContent!==stage)scanStatus.textContent=stage;
      $("scan-elapsed").textContent=scanDuration(job.elapsed);
      $("scan-eta").textContent=job.eta>0?scanDuration(job.eta):"估算中";
      await new Promise(resolve=>setTimeout(resolve,job.mode==="dense"?1200:750));
      job=await scanRequest("/api/footscan/status?jobId="+encodeURIComponent(job.jobId));
    }
    if(job.status!=="completed")throw Error(job.message);
    grid.hidden=false;
    displayScan(job);
    bar.value=100;
    scanStatus.textContent=title+"完成 · 100% · 耗时 "+scanDuration(job.elapsed);
    photoStatus.textContent=names[side]+"已生成，报告中可旋转预览或下载。";
    if(location.hash.startsWith("#measure"))$("foot-confirmation").scrollIntoView({block:"start"});
  }catch(error){
    bar.hidden=true;
    scanStatus.textContent=photoStatus.textContent="重建未完成 · "+error.message;
  }finally{
    $("scan-timing").hidden=true;
    grid.hidden=false;
    cancelScan.hidden=true;
    activeScanId=null;
    controls.forEach(el=>el.disabled=false);
  }
}

const volumeZones={heel:"后跟",instep:"中足与脚背",ball:"前掌",toe:"足趾"};
function volumeReportIssue(side,report,assessment){
  const foot=draft.feet[side];
  if(report.modelVersion!==shoeCatalog[draft.model].version)return "请按当前鞋款版本重做复核";
  if(foot?.fileHash!==report.footHash||foot?.inputUnit!==report.footUnit)return "足扫文件或单位与当前录入不一致";
  if((foot?.toeDirection??"+Y")!==(report.toeDirection??"+Y"))return "足扫趾端朝向与当前录入不一致";
  const reference=assessment?.[side]?.reference;
  return reference?.kind==="cavity"&&reference.hash===report.cavityHash&&reference.unit===report.cavityUnit ?
    "" : "鞋腔文件或单位与该脚当前采用的尺码参考不一致";
}

function currentVolumeReports(){
  const reports=Object.entries(draft.volumeReports?.[draft.model]??{});
  if(!reports.length)return {};
  const assessment=fitAssessment();
  return Object.fromEntries(reports.filter(([side,report])=>!volumeReportIssue(side,report,assessment)));
}

function plotVolumeSamples(points){
  const group=document.createElement("div");
  group.className="volume-plots";
  for(const [axis,label] of [[2,"侧面 Y–Z"],[0,"俯视 Y–X"]]){
    const figure=document.createElement("figure"),canvas=document.createElement("canvas");
    const caption=document.createElement("figcaption");
    canvas.width=360;canvas.height=160;
    caption.textContent=label+" · 左侧为后跟，红点位于鞋腔外";
    canvas.setAttribute("aria-label",caption.textContent);
    const context=canvas.getContext("2d"),padding=12;
    const start=Math.min(...points.map(point=>point[1]));
    const low=Math.min(...points.map(point=>point[axis])),high=Math.max(...points.map(point=>point[axis]));
    const span=Math.max(...points.map(point=>point[1]))-start;
    const scale=Math.min((360-2*padding)/Math.max(1,span),(160-2*padding)/Math.max(1,high-low));
    for(const outside of [0,1]){
      context.fillStyle=outside?"#a13e32":"#668f82";
      for(const point of points){
        if(point[3]!==outside)continue;
        const x=padding+(point[1]-start)*scale,y=160-padding-(point[axis]-low)*scale;
        context.beginPath();context.arc(x,y,outside?2.8:1.9,0,Math.PI*2);context.fill();
      }
    }
    figure.append(canvas,caption);group.append(figure);
  }
  return group;
}

function footScanPreview(side,points,showOutside=false,{compact=false,pointColor="#386b5b"}={}){
  const panel=document.createElement("section"),label=document.createElement("h3");
  const canvas=document.createElement("canvas");
  label.textContent=names[side]+(showOutside?"三维鞋腔偏差":"足扫三维点云");
  canvas.width=compact?400:640;canvas.height=280;canvas.tabIndex=0;
  canvas.setAttribute("aria-label",label.textContent+"，可拖动或用方向键旋转");
  panel.className="foot-scan-preview measurement-section";
  if(!compact)panel.append(label);
  let zoneFilter;
  if(showOutside&&points.some(point=>Object.hasOwn(volumeZones,point[4]))){
    const field=document.createElement("label");
    field.textContent="显示部位";
    zoneFilter=document.createElement("select");
    zoneFilter.add(new Option("整只脚",""));
    for(const [key,title] of Object.entries(volumeZones))zoneFilter.add(new Option(title,key));
    zoneFilter.addEventListener("change",()=>render());
    field.append(zoneFilter);
    panel.append(field);
    enhanceChoice(zoneFilter);
  }
  panel.append(canvas);
  if(showOutside){
    const hint=document.createElement("p");
    hint.textContent="红点位于鞋腔外。图中显示的是足部抽样点。";
    panel.append(hint);
  }
  const center=[0,1,2].map(axis=>{
    const coordinates=points.map(point=>point[axis]);
    return (Math.min(...coordinates)+Math.max(...coordinates))/2;
  });
  const centered=points.map(([x,y,z,outside,zone])=>[x-center[0],y-center[1],z-center[2],Boolean(outside),zone]);
  const scale=116/Math.max(1,...centered.map(([x,y,z])=>Math.hypot(x,y,z)));
  const ctx=canvas.getContext("2d");
  let yaw=.25,tilt=.35,pointer=null;
  function render(){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const c=Math.cos(yaw),s=Math.sin(yaw),down=Math.sin(tilt),up=Math.cos(tilt);
    for(const outside of showOutside?[false,true]:[false]){
      ctx.fillStyle=outside?"#a13e32":pointColor;
      for(const [x,y,z,marked,zone] of centered){
        if(marked!==outside||(zoneFilter?.value&&zone!==zoneFilter.value))continue;
        const horizontal=c*y+s*x, depth=c*x-s*y;
        const vertical=z*up+depth*down;
        const size=outside?5:3;
        ctx.fillRect(canvas.width/2+horizontal*scale,canvas.height/2-vertical*scale,size,size);
      }
    }
  }
  function rotate(dx,dy){
    yaw+=dx;
    tilt=Math.max(-1.4,Math.min(1.4,tilt+dy));
    render();
  }
  canvas.addEventListener("pointerdown",event=>{
    canvas.setPointerCapture(event.pointerId);
    pointer=[event.clientX,event.clientY];
  });
  canvas.addEventListener("pointermove",event=>{
    if(!pointer)return;
    rotate((event.clientX-pointer[0])*.012,(event.clientY-pointer[1])*.012);
    pointer=[event.clientX,event.clientY];
  });
  canvas.addEventListener("lostpointercapture",()=>{pointer=null;});
  canvas.addEventListener("keydown",event=>{
    const delta={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.15],ArrowDown:[0,.15]}[event.key];
    if(!delta)return;
    event.preventDefault();rotate(...delta);
  });
  render();
  return panel;
}

function reusableFitFiles(side,foot,cavity){
  const scanned=recentFootFiles[side],reference=recentCavityFiles.get(cavity?.hash);
  const files={};
  if(scanned&&scanned.hash===foot?.fileHash)files.foot=scanned.file;
  if(reference)files.cavity=reference;
  return files;
}

function syncVolumeInputs(assessment){
  const form=$("volume-fit-form"),side=form.elements.side.value;
  const foot=draft.feet[side],reference=assessment[side]?.reference;
  const cavity=reference?.kind==="cavity"?reference:null;
  const files=reusableFitFiles(side,foot,cavity),reuse=$("reuse-fit-files");
  reuse.hidden=typeof DataTransfer!=="function"||(!files.foot&&!files.cavity);
  reuse.textContent=files.foot&&files.cavity?"带入足扫和鞋腔":files.foot?"带入当前侧足扫":"带入当前鞋腔";
  const direction=foot?.toeDirection??"+Y";
  const footKey=JSON.stringify([draft.model,side,foot?.fileHash,foot?.inputUnit,direction]);
  const cavityKey=JSON.stringify([draft.model,side,cavity?.hash,cavity?.unit]);
  const footChanged=form.dataset.footKey!==footKey,cavityChanged=form.dataset.cavityKey!==cavityKey;
  if(footChanged||cavityChanged){
    if(form.dataset.footKey){
      if(footChanged)form.elements.foot.value="";
      if(cavityChanged)form.elements.cavity.value="";
      for(const axis of ["dx","dy","dz"])form.elements[axis].value="0";
      $("volume-fit-status").textContent="参考文件已变更，请重新核对网格和偏移。";
    }
    if(footChanged){
      form.elements.footUnit.value=foot?.inputUnit??"mm";
      form.elements.toeDirection.value=direction;
    }
    if(cavityChanged)form.elements.cavityUnit.value=cavity?.unit??"mm";
    form.dataset.footKey=footKey;
    form.dataset.cavityKey=cavityKey;
  }
  for(const field of form.querySelectorAll("select"))choiceFields.get(field)?.();
  $("volume-fit-sources").textContent=[
    foot?.filename&&"当前足扫 "+foot.filename,
    cavity&&"当前鞋腔 "+cavity.size+" · "+cavity.name
  ].filter(Boolean).join(" ｜ ");
}

function renderVolumeFit(assessment){
  const box=$("volume-fit-results");
  box.replaceChildren();
  syncVolumeInputs(assessment);
  for(const [side,report] of Object.entries(draft.volumeReports?.[draft.model]??{})){
    const label=document.createElement("h3");
    label.textContent=names[side]+" · "+report.footName+" / "+report.cavityName;
    box.append(label);
    const issue=volumeReportIssue(side,report,assessment);
    if(issue){
      details(box,"试验记录 · 待纳入方案",issue);
      if(issue==="鞋腔文件或单位与该脚当前采用的尺码参考不一致"){
        const action=document.createElement("button");
        action.type="button";
        action.textContent="查看鞋腔参考设置";
        action.addEventListener("click",()=>{
          const reference=$("fit-reference");
          reference.scrollIntoView({block:"start"});
          reference.querySelector("h2").focus({preventScroll:true});
        });
        box.append(action);
      }
    }
    details(box,"配准偏移 X / Y / Z",report.offset.join(" / ")+" mm");
    if(report.plot?.length)box.append(plotVolumeSamples(report.plot),footScanPreview(side,report.plot,true));
    for(const [key,zone] of Object.entries(report.zones)){
      details(box,volumeZones[key],volumeZoneText(zone));
      if(zone.points.length){
        const item=document.createElement("section"),summary=document.createElement("h4"),text=document.createElement("p");
        item.className="measurement-section";
        summary.textContent=volumeZones[key]+"鞋腔外点的 XYZ 坐标";
        text.textContent=zone.points.map(point=>point.join(", ")).join(" · ");
        item.append(summary,text);box.append(item);
      }
    }
    if(!issue)details($("review"),names[side]+"三维复核 · "+assessment[side].size,
      Object.entries(report.zones).map(([key,zone])=>volumeZones[key]+" "+zone.outside+"/"+zone.total).join(" · "));
  }
}

function volumeZoneText(zone){
  if(!zone.total)return "未采到可用表面";
  const counts=zone.baselineOutside===undefined ? String(zone.outside) :
    zone.baselineOutside+" → "+zone.outside;
  return "鞋腔外 "+counts+" / "+zone.total+" 抽样点"+
    (zone.baselineOutside===undefined?"":"（零偏移 → 当前偏移）");
}

const reportTabs=[...document.querySelectorAll("[data-report-side]")];
const pressureBySide=new Map();
let reportSide="L",savedReportSide="L",reportExample=false,publicExample,publicExampleRequest;
const pressureStops=[[47,73,91],[63,126,129],[130,162,108],[236,183,93],[191,74,54]];

function reportMessage(parent,message,link){
  const text=document.createElement("p");
  text.className="confirmation-note";
  text.textContent=message;
  parent.append(text);
  if(link){
    const action=document.createElement("a");
    action.className="confirmation-link";
    action.href=link[0];
    action.textContent=link[1];
    parent.append(action);
  }
}

function renderPressureMap(parent,{grid,filename,source}){
  const canvas=document.createElement("canvas"),legend=document.createElement("div");
  const peak=Math.max(...grid.flat());
  const width=grid[0].length,height=grid.length;
  canvas.width=300;canvas.height=250;
  canvas.setAttribute("role","img");
  canvas.setAttribute("aria-label",`${source?"公开样本":names[reportSide]}足底压力热力图，足趾在上，后跟在下。最大压力 ${peak} kPa`);
  const ctx=canvas.getContext("2d");
  const cell=Math.min(242/height,284/width),left=(canvas.width-width*cell)/2,top=(canvas.height-height*cell)/2;
  for(const [row,values] of grid.entries()){
    for(const [column,value] of values.entries()){
      if(value===0)continue;
      const scaled=value/peak*(pressureStops.length-1);
      const index=Math.min(Math.floor(scaled),pressureStops.length-2),fraction=scaled-index;
      const color=pressureStops[index].map((channel,i)=>Math.round(channel+(pressureStops[index+1][i]-channel)*fraction));
      ctx.fillStyle=`rgb(${color.join(",")})`;
      const x=left+column*cell,y=top+row*cell;
      ctx.fillRect(Math.round(x),Math.round(y),Math.round(x+cell)-Math.round(x),Math.round(y+cell)-Math.round(y));
    }
  }
  legend.className="confirmation-legend";
  const start=document.createElement("span"),ramp=document.createElement("span"),end=document.createElement("span");
  start.textContent="0";
  ramp.className="confirmation-pressure-scale";
  ramp.setAttribute("aria-hidden","true");
  end.textContent=`${peak} kPa`;
  legend.append(start,ramp,end);
  parent.append(canvas,legend);
  reportMessage(parent,source??"导入文件 · "+filename+" · 单帧");
}

function renderReportFit(parent,assessment,volume){
  const reference=assessment.reference;
  reportMessage(parent,assessment.source??(
    reference?`${{last:"鞋楦参考",cavity:"鞋腔网格",manual:"内腔尺寸"}[reference.kind]??"参考尺码"} · ${reference.size}`+
      (hasRealFoot(reportSide)?"":" · 合成足模"):assessment.text));
  if(!assessment.clearance){
    reportMessage(parent,"完成测量和鞋腔录入后显示各区余量。",[`#measure/${draft.model}/fit-reference`,"前往鞋腔设置"]);
    return;
  }
  const list=document.createElement("dl");
  list.className="confirmation-clearances";
  for(const [key,label] of Object.entries({length:"足趾 / 长度",ball:"前掌",heel:"后跟",instep:"脚背"})){
    const zone=document.createElement("dt"),clearance=document.createElement("dd"),value=assessment.clearance[key];
    zone.textContent=label;
    if(Number.isFinite(value)){
      clearance.textContent=(value>0?"+":"")+value+" mm";
      if(assessment.review?.includes(key)){
        clearance.className="confirmation-warning";
        clearance.append(" · 需复核");
      }
    }else clearance.textContent=assessment.uncertain?.includes(key)?"轮廓待复核":"待补测";
    list.append(zone,clearance);
  }
  parent.append(list);
  if(volume){
    const counts=Object.entries(volume.zones).map(([key,zone])=>`${volumeZones[key]} ${zone.outside}/${zone.total}`).join(" · ");
    reportMessage(parent,(reportExample?"鞋楦包络外抽样点 · ":"鞋腔外抽样点 · ")+counts);
    if(reportExample)reportMessage(parent,"按足底和后跟初始对齐，未做额外装配偏移。");
  }else if(!reportExample){
    reportMessage(parent,"以上为尺寸差。录入有效的三维鞋腔复核后，可查看分区鞋腔外抽样点。",[`#measure/${draft.model}/volume-fit`,"前往三维复核"]);
  }
}

function renderCustomerSummary(assessment=fitAssessment()){
  const box=$("customer-shoe-summary"); if(!box)return;
  box.replaceChildren();
  for(const index of ["L","R"]){
    const card=document.createElement("article"),canvas=document.createElement("canvas"),title=document.createElement("h3"),meta=document.createElement("p");
    card.className="customer-shoe-card"; canvas.setAttribute("aria-label",names[index]+"专属鞋预览"); title.textContent=names[index].replace("脚","鞋");
    const foot=draft.feet[index],size=assessment[index]?.size??"待测量";
    meta.textContent=`推荐鞋码 ${size}`+(foot?.metrics?.length?` · 足长 ${Number(foot.metrics.length).toFixed(1)} mm`:"");
    card.append(canvas,title,meta); box.append(card);
    reviewPreviews[index].show(draft.sides[index],index,draft.model);
    const source=$(index==="L"?"left-review":"right-review");
    if(source){canvas.width=source.width;canvas.height=source.height;canvas.getContext("2d").drawImage(source,0,0,canvas.width,canvas.height);}
  }
}

$("generate-fit-file").addEventListener("click",()=>{
  const assessment=fitAssessment();
  if(["L","R"].some(index=>!draft.feet[index])){
    $("generate-fit-status").textContent="请先完成左右脚拍摄。"; return;
  }
  const payload={schema:"duchan-print-fit-v1",product:draft.model,createdAt:new Date().toISOString(),shoes:draft.sides,feet:draft.feet,sizes:{L:assessment.L.size,R:assessment.R.size},fit:assessment,format:{preview:"GLB",manufacturing:"STL/3MF"}};
  const uri=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
  const link=document.createElement("a"); link.href=uri; link.download=`DUCHAN-${draft.model}-专属打印参数.json`; link.click(); setTimeout(()=>URL.revokeObjectURL(uri),1000);
  $("generate-fit-status").textContent="专属打印参数文件已生成。技术端可据此生成 STL / 3MF 打印文件。";
});

function renderConfirmationReport(assessment=fitAssessment()){
  const scan=$("report-scan"),pressure=$("report-pressure"),fit=$("report-fit");
  renderCustomerSummary(assessment);
  for(const panel of [scan,pressure,fit])panel.replaceChildren();
  reportTabs.forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.reportSide===reportSide)));
  $("report-pressure-controls").hidden=reportExample;
  if(reportExample&&!publicExample){
    for(const panel of [scan,pressure,fit])reportMessage(panel,"正在加载公开样本。");
    return;
  }
  const foot=reportExample?publicExample.foot:draft.feet[reportSide];
  if(foot?.previewPoints?.length){
    scan.append(footScanPreview(reportSide,foot.previewPoints,false,{compact:true,pointColor:exhibitMode==="space"?"#ead0a3":"#386b5b"}));
    const size=referenceEuropeanSize(foot.metrics?.length);
    const length=foot.metrics?.length,ball=foot.metrics?.ball;
    reportMessage(scan,[foot.source,Number.isFinite(length)&&`足长 ${length} mm`,Number.isFinite(ball)&&`前掌 ${ball} mm`,size&&"参考欧码 "+size,"拖动或用方向键旋转点云"].filter(Boolean).join(" · "));
  }else{
    reportMessage(scan,foot?"已有足部尺寸，上传足扫可查看三维点云。":"当前脚暂无足扫记录。",[`#measure/${draft.model}/scan-${reportSide}`,"前往上传足扫"]);
  }
  const pressureData=reportExample?publicExample.pressure:pressureBySide.get(reportSide);
  if(pressureData)renderPressureMap(pressure,pressureData);
  else reportMessage(pressure,"导入压力垫的单帧数据后显示热力图。");
  $("confirmation-pressure-remove").hidden=!pressureBySide.has(reportSide);
  const volume=draft.volumeReports?.[draft.model]?.[reportSide];
  if(reportExample)renderReportFit(fit,publicExample.fit,publicExample.volume);
  else renderReportFit(fit,assessment[reportSide],volume&&!volumeReportIssue(reportSide,volume,assessment)?volume:null);
}

function reportStatus(id,value){
  const status=$(id);
  status.textContent=value;
  status.hidden=!value;
}

async function loadConfirmationExample(){
  publicExampleRequest??=fetch("./models/confirmation-demo/report.json").then(response=>{
    if(!response.ok)throw Error("无法读取本地公开样本");
    return response.json();
  });
  try{
    publicExample=await publicExampleRequest;
    if(reportExample)renderConfirmationReport();
  }catch{
    publicExampleRequest=undefined;
    if(reportExample){
      for(const id of ["report-scan","report-pressure","report-fit"])$(id).replaceChildren();
      reportStatus("confirmation-example-status","公开样本加载失败。退出后可重新加载。");
    }
  }
}

function setConfirmationExample(value){
  if(value===reportExample)return;
  if(value)savedReportSide=reportSide;
  reportExample=value;
  reportSide=value?"R":savedReportSide;
  $("confirm-panel").dataset.example=String(value);
  for(const button of reportTabs)button.hidden=value&&button.dataset.reportSide!==reportSide;
  $("confirmation-example").setAttribute("aria-pressed",String(value));
  $("confirmation-example").textContent=value?"退出示例":"查看公开样本";
  $("confirmation-example-sources").hidden=!value;
  reportStatus("confirmation-pressure-status","");
  reportStatus("confirmation-example-status",value?"右脚足扫与独立压力样本。鞋楦用于几何对照。示例数据不会写入方案或工单。":"");
}

for(const button of reportTabs)button.addEventListener("click",()=>{
  reportSide=button.dataset.reportSide;
  reportStatus("confirmation-pressure-status","");
  renderConfirmationReport();
});

$("confirmation-example").addEventListener("click",()=>{
  location.hash=reportExample?"confirm":"confirm/example";
});

$("confirmation-pressure-template").href="data:application/json;charset=utf-8,"+encodeURIComponent(JSON.stringify({
  unit:"kPa",grid:[[0,24,16,0],[19,77,52,12],[0,18,11,0],[0,55,43,0]]
},null,2));

$("confirmation-pressure-file").addEventListener("change",async event=>{
  const input=event.currentTarget,file=input.files[0],selected=reportSide;
  if(!file)return;
  input.disabled=true;
  try{
    if(file.size>512_000)throw Error("请选择 512 KB 以内的压力文件。");
    const {unit,grid}=JSON.parse(await file.text())??{};
    const columns=grid?.[0]?.length;
    if(unit!=="kPa"||!Array.isArray(grid)||grid.length<2||grid.length>128||columns<2||columns>128||
       !grid.every(row=>Array.isArray(row)&&row.length===columns&&row.every(value=>Number.isFinite(value)&&value>=0))||
       !grid.some(row=>row.some(value=>value>0)))throw Error("请使用 kPa 单位以及 2–128 行、2–128 列的非负数矩阵，并保留至少一个接触点。");
    pressureBySide.set(selected,{grid,filename:file.name});
    renderConfirmationReport();
    if(!reportExample)reportStatus("confirmation-pressure-status",names[selected]+"压力数据已导入。");
  }catch(error){
    if(!reportExample)reportStatus("confirmation-pressure-status",error instanceof SyntaxError?"无法读取压力 JSON。":error.message);
  }finally{input.value="";input.disabled=false;}
});

$("confirmation-pressure-remove").addEventListener("click",()=>{
  pressureBySide.delete(reportSide);
  renderConfirmationReport();
  $("confirmation-pressure-file").focus();
  reportStatus("confirmation-pressure-status",names[reportSide]+"压力数据已移除。");
});

$("volume-fit-form").elements.side.addEventListener("change",()=>syncVolumeInputs(fitAssessment()));
$("reuse-fit-files").addEventListener("click",()=>{
  const form=$("volume-fit-form"),side=form.elements.side.value;
  const foot=draft.feet[side],reference=fitAssessment()[side]?.reference;
  const cavity=reference?.kind==="cavity"?reference:null;
  const files=reusableFitFiles(side,foot,cavity);
  for(const [key,file] of Object.entries(files)){
    const transfer=new DataTransfer();
    transfer.items.add(file);
    form.elements[key].files=transfer.files;
  }
  if(files.foot){
    form.elements.footUnit.value=foot.inputUnit;
    form.elements.toeDirection.value=foot.toeDirection??"+Y";
  }
  if(files.cavity)form.elements.cavityUnit.value=cavity.unit;
  $("volume-fit-status").textContent=files.foot&&files.cavity?"足扫、鞋腔及对应单位已带入。":
    files.foot?"已带入当前侧足扫。请确认同侧鞋腔和单位。":"已带入当前鞋腔。请确认同侧足扫和单位。";
});
$("volume-fit-form").addEventListener("submit",async event=>{
  event.preventDefault();
  const form=event.currentTarget,data=new FormData(form),b=form.querySelector("button"),model=draft.model;
  const status=$("volume-fit-status"),side=data.get("side");
  const namesOfFiles={foot:data.get("foot"),cavity:data.get("cavity")};
  if(Object.values(namesOfFiles).some(file=>!file?.size||file.size>8_000_000)){
    status.textContent="两个网格都需小于 8 MB。";
    return;
  }
  b.disabled=true;status.textContent="正在对齐网格并检查足部表面…";
  try{
    const files=Object.fromEntries(await Promise.all(Object.entries(namesOfFiles).map(async ([key,file])=>[
      key,{name:file.name,unit:data.get(key+"Unit"),data:(await readFile(file)).split(",")[1]}
    ])));
    files.foot.toeDirection=data.get("toeDirection");
    const offset=["dx","dy","dz"].map(key=>Number(data.get(key)));
    const response=await fetch("/api/fit-volumes",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...files,side,offset})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    draft.volumeReports??={};
    const report={...result,footName:files.foot.name,cavityName:files.cavity.name,
      footUnit:files.foot.unit,cavityUnit:files.cavity.unit,toeDirection:files.foot.toeDirection,
      modelVersion:shoeCatalog[model].version};
    (draft.volumeReports[model]??={})[side]=report;
    save();refresh();
    const issue=model===draft.model?volumeReportIssue(side,report,fitAssessment()):"当前鞋款已切换";
    if(model===draft.model&&side===form.elements.side.value){
      status.textContent=issue ? "已保存试验记录。"+issue+"。" : names[side]+"的三维复核已带入当前方案。";
    }
  }catch(error){if(model===draft.model&&side===form.elements.side.value)status.textContent=error.message;}
  finally{b.disabled=false;}
});

const productionStages={review:"待技术复核",sliced:"已切片复核",printed:"已试印",fitted:"已试穿",delivered:"已交付"};
let productionBusy=false;

function productionRevision(){
  const feet=Object.fromEntries(Object.entries(draft.feet).map(([side,foot])=>{
    const record=[foot.source,foot.session,foot.metrics];
    if(foot.fileHash || foot.recordedAt)record.push(foot.fileHash,foot.recordedAt,foot.inputUnit);
    if(foot.toeDirection&&foot.toeDirection!=="+Y")record.push(foot.toeDirection);
    const uncertain=Object.keys(metrics).filter(key=>sectionNeedsReview(foot.sections?.[key]));
    if(uncertain.length)record.push(uncertain);
    return [side,record];
  }));
  const inputs=[draft.model,shoeCatalog[draft.model].version,draft.sides,feet,draft.fitReferences[draft.model]];
  const volumes=currentVolumeReports();
  if(Object.keys(volumes).length)inputs.push(["L","R"].map(side=>{
    const report=volumes[side];
    if(!report)return null;
    const reference=[report.footHash,report.cavityHash,report.offset];
    if(Object.values(report.zones).some(zone=>zone.baselineOutside!==undefined)){
      reference.push(Object.values(report.zones).map(zone=>zone.baselineOutside));
    }
    return reference;
  }));
  if(currentFitTargets()!==fitTargets)inputs.push(currentFitTargets());
  const choices=draft.fitChoices?.[fitTargetKey()];
  if(choices&&Object.keys(choices).length)inputs.push(["L","R"].map(side=>choices[side]));
  const snapshot=JSON.stringify(inputs);
  // Scope recorded evidence to the currently selected model and design inputs.
  let hash=0x811c9dc5;
  for(let i=0;i<snapshot.length;i++)hash=Math.imul(hash ^ snapshot.charCodeAt(i),0x01000193);
  return (hash>>>0).toString(16)+"-"+snapshot.length;
}

function currentProduction(){
  const revision=productionRevision();
  return draft.production?.revision===revision ? draft.production : {revision,checks:{},status:"review"};
}

function meshReady(check){
  return Boolean(check?.passed && (!check.wall || (!check.wall.skipped && check.wall.measured>0 && !check.wall.below)));
}

const logoStatuses={
  partial:"采到相交和外露点",embedded:"抽样点全在鞋体内",
  separate:"包围范围分离","no-overlap-found":"未采到相交点",insufficient:"有效样本不足"
};

function renderLogoChecks(production){
  const results=$("logo-connection-results");
  results.replaceChildren();
  for(const [side,check] of Object.entries(production.logoChecks??{})){
    if(check.bodyHash!==production.checks[side]?.sha256)continue;
    details(results,names[side]+" · "+check.logoName,check.parts.map(part=>
      "部件 "+part.part+" "+logoStatuses[part.status]+(part.samples?"（鞋体内 "+part.inside+"/"+part.samples+" 点）":"")
    ).join(" · "));
  }
}

async function rasterLogo(design){
  const text=design.text.trim();
  const bitmap=design.image?await createImageBitmap(await (await fetch(design.image)).blob()):null;
  if(!text&&!bitmap)throw Error("请先在设计页为这一侧添加文字或图案。");
  const canvas=document.createElement("canvas");
  canvas.width=384;canvas.height=384;
  const ctx=canvas.getContext("2d");
  ctx.translate(192,192);
  ctx.rotate(design.roll*Math.PI/180);
  if(bitmap){
    const scale=Math.min(240/bitmap.width,(text?135:240)/bitmap.height);
    const w=bitmap.width*scale,h=bitmap.height*scale;
    ctx.drawImage(bitmap,-w/2,-h/2-(text?38:0),w,h);
    bitmap.close();
  }
  if(text){
    ctx.fillStyle="#000";ctx.font="bold 42px sans-serif";ctx.textAlign="center";
    ctx.textBaseline="middle";ctx.fillText(text,0,bitmap?72:0,258);
  }
  const pixels=ctx.getImageData(0,0,384,384).data;
  const ink=document.createElement("canvas");
  ink.width=384;ink.height=384;
  const inkContext=ink.getContext("2d"),image=inkContext.createImageData(384,384);
  let left=384,top=384,right=-1,bottom=-1;
  for(let i=0;i<384*384;i++){
    const index=i*4,[r,g,b,a]=pixels.subarray(index,index+4);
    if(a<140 || (r>235 && g>235 && b>235))continue;
    const x=i%384,y=Math.floor(i/384);
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    image.data[index+3]=255;
  }
  if(right<0)throw Error("未识别到标识轮廓。请使用深色文字或透明背景图案。");
  inkContext.putImageData(image,0,0);
  const width=right-left+1,height=bottom-top+1,scale=48/Math.max(width,height);
  const result=document.createElement("canvas");
  result.width=Math.max(1,Math.round(width*scale));result.height=Math.max(1,Math.round(height*scale));
  const out=result.getContext("2d");
  out.drawImage(ink,left,top,width,height,0,0,result.width,result.height);
  const alpha=out.getImageData(0,0,result.width,result.height).data;
  return Array.from({length:result.height},(_,y)=>Array.from({length:result.width},(_,x)=>
    alpha[(y*result.width+x)*4+3]>=128?"1":"0").join(""));
}

const generatedLogoFiles={};
const mergedLogoFiles={};
function reusableRaisedLogo(){
  const source=$("production-mesh-form"),side=source.elements.side.value;
  const recent=generatedLogoFiles[side],production=currentProduction();
  return recent&&recent.revision===production.revision&&recent.body===source.elements.mesh.files[0]&&
    recent.bodyHash===production.checks[side]?.sha256 ? recent.file : null;
}

function refreshRaisedLogoReuse(){
  $("reuse-raised-logo").hidden=typeof DataTransfer!=="function"||!reusableRaisedLogo();
  $("check-merged-logo").hidden=typeof DataTransfer!=="function"||!reusableMergedLogo();
}

function reusableMergedLogo(){
  const source=$("production-mesh-form"),side=source.elements.side.value;
  const recent=mergedLogoFiles[side],production=currentProduction();
  return recent&&recent.revision===production.revision&&recent.body===source.elements.mesh.files[0]&&
    recent.bodyHash===production.checks[side]?.sha256 ? recent.file : null;
}

$("check-merged-logo").addEventListener("click",()=>{
  const file=reusableMergedLogo();
  if(!file)return;
  const transfer=new DataTransfer();
  transfer.items.add(file);
  $("production-mesh-form").elements.mesh.files=transfer.files;
  refreshRaisedLogoReuse();
  $("production-status").textContent="已选合并后的 STL。请填写壁厚阈值后运行生产网格检查。";
});

$("production-mesh-form").addEventListener("change",refreshRaisedLogoReuse);
$("reuse-raised-logo").addEventListener("click",()=>{
  const file=reusableRaisedLogo();
  if(!file)return;
  const transfer=new DataTransfer();
  transfer.items.add(file);
  $("logo-connection-form").elements.logo.files=transfer.files;
  $("logo-connection-status").textContent="已带入标识 STL，可抽检连接或合并。";
});

function logoStartingPosition(bounds,design,aspect=1){
  const [low,high]=bounds;
  return {
    center_y:low[1]+(high[1]-low[1])*(.5+.25*design.x),
    center_z:low[2]+(high[2]-low[2])*(.45+.20*design.y),
    width:Math.max(8,30*design.scale*Math.min(1,aspect))
  };
}

$("seed-logo-position").addEventListener("click",async event=>{
  const source=$("production-mesh-form"),side=source.elements.side.value;
  const status=$("raised-logo-status"),form=$("raised-logo-form");
  const production=currentProduction(),check=production.checks[side],design=draft.sides[side],button=event.currentTarget;
  if(!check?.passed||!check.bounds){status.textContent="请先校验该侧的生产 STL。";return;}
  if(!design.image&&!design.text.trim()){status.textContent="请先为该侧添加图案或文字。";return;}
  button.disabled=true;
  try{
    const mask=await rasterLogo(design);
    if(source.elements.side.value!==side||productionRevision()!==production.revision||
        currentProduction().checks[side]?.sha256!==check.sha256)throw Error("鞋体或设计已变化，请重新带入。");
    for(const [key,value] of Object.entries(logoStartingPosition(check.bounds,design,mask[0].length/mask.length))){
      form.elements.namedItem(key).value=value.toFixed(1);
    }
    status.textContent="已按鞋体范围和图案比例填写初值。请核对足趾朝 +Y、鞋底朝下，再按实际表面调整。";
  }catch(error){status.textContent=error.message;}
  finally{button.disabled=false;}
});

$("raised-logo-form").addEventListener("submit",async event=>{
  event.preventDefault();
  if(productionBusy)return;
  const form=event.currentTarget,source=$("production-mesh-form"),side=source.elements.side.value;
  const body=source.elements.mesh.files[0],production=currentProduction();
  const status=$("raised-logo-status"),button=form.querySelector('button[type="submit"]');
  if(!production.checks[side]?.passed||!body?.size||body.size>8_000_000){
    status.textContent="请先选择并校验该侧的生产 STL。";return;
  }
  productionBusy=true;button.disabled=true;status.textContent="正在投影图案并生成实体…";
  try{
    const parameters=Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,Number(value)]));
    const mask=await rasterLogo(draft.sides[side]);
    const encoded=(await readFile(body)).split(",")[1];
    const response=await fetch("/api/raised-logo",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...parameters,side,mask,body:{name:body.name,data:encoded,sha256:production.checks[side].sha256}})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    if(productionRevision()!==production.revision)throw Error("方案已改变，请重新校验并生成标识。");
    const bytes=Uint8Array.from(atob(result.data),c=>c.charCodeAt(0));
    const file=new File([bytes],side+"-"+result.name,{type:"model/stl"});
    const link=document.createElement("a"),uri=URL.createObjectURL(file);
    link.href=uri;link.download=file.name;link.click();
    setTimeout(()=>URL.revokeObjectURL(uri),1000);
    (production.raisedLogos??={})[side]={name:link.download,bodyHash:result.bodyHash,logoHash:result.logoHash,
      dimensions:result.dimensions,triangles:result.triangles};
    draft.production=production;save();
    generatedLogoFiles[side]={file,body,bodyHash:result.bodyHash,revision:production.revision};
    refreshRaisedLogoReuse();
    status.textContent="已生成独立标识 STL，可在下方抽检连接或合并到鞋体。";
  }catch(error){status.textContent=error.message;}
  finally{productionBusy=false;button.disabled=false;}
});

$("logo-connection-form").addEventListener("submit",async event=>{
  event.preventDefault();
  if(productionBusy)return;
  const form=event.currentTarget,source=$("production-mesh-form"),side=source.elements.side.value;
  const pair={body:source.elements.mesh.files[0],logo:form.elements.logo.files[0]};
  const status=$("logo-connection-status"),buttons=[...form.querySelectorAll("button")],production=currentProduction();
  const merging=event.submitter?.value==="merge";
  if(!production.checks[side]?.passed || Object.values(pair).some(file=>!file?.size||file.size>8_000_000)){
    status.textContent="请先校验该侧鞋体，并选择两份 8 MB 以内的 STL。";return;
  }
  productionBusy=true;buttons.forEach(button=>button.disabled=true);
  status.textContent=merging?"正在合并实体并复核 STL…":"正在抽检标识连接…";
  try {
    const files=Object.fromEntries(await Promise.all(Object.entries(pair).map(async ([key,file])=>[
      key,{name:file.name,data:(await readFile(file)).split(",")[1]}
    ])));
    const response=await fetch(merging?"/api/merge-logo":"/api/logo-connection",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...files,bodyHash:production.checks[side].sha256})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    if(result.bodyHash!==production.checks[side].sha256||productionRevision()!==production.revision){
      throw Error("鞋体文件或方案已变化，请校验当前鞋体后重试。");
    }
    if(merging){
      const bytes=Uint8Array.from(atob(result.data),character=>character.charCodeAt(0));
      const file=new File([bytes],side+"-"+result.name,{type:"model/stl"});
      const uri=URL.createObjectURL(file);
      const link=document.createElement("a");
      link.href=uri;link.download=file.name;link.click();
      setTimeout(()=>URL.revokeObjectURL(uri),1000);
      mergedLogoFiles[side]={file,body:pair.body,bodyHash:result.bodyHash,revision:production.revision};
      (production.mergedLogos??={})[side]={body:result.bodyHash,logo:result.logoHash,output:result.mesh.sha256};
      draft.production=production;save();refreshRaisedLogoReuse();
      status.textContent="合并 STL 已通过拓扑复核并下载。可带入生产网格检查抽检壁厚。";
    }else{
      (production.logoChecks??={})[side]=result;
      draft.production=production;save();renderLogoChecks(production);
      status.textContent="抽检已记录到工单。请复核连接深度与标识外露效果。";
    }
  }catch(error){status.textContent=error.message;}
  finally{productionBusy=false;buttons.forEach(button=>button.disabled=false);}
});

function renderProduction(){
  const production=currentProduction(), form=$("production-record");
  refreshRaisedLogoReuse();
  renderSliceComparison(draft.model,production.revision);
  if(!$("confirm-panel").hidden&&$("local-slice").open)showOriginalPlateList();
  const trialResults=$("fit-trial-results");
  trialResults.replaceChildren();
  for(const [side,trial] of Object.entries(production.trials??{})){
    const checked=production.checks[side];
    const sameFile=checked?.sha256===trial.output.sha256;
    details(trialResults,names[side]+"试制文件",sameFile ?
      (meshReady(checked)?"已核对为当前生产 STL，网格检查已通过":"已核对为当前生产 STL，检查尚待完成") :
      "试制 STL 尚未作为当前生产文件校验");
    for(const [key,values] of Object.entries(trial.measurements??{})){
      const deviation=Math.round((trial.achieved[key]-trial.adjustments[key])*100)/100;
      details(trialResults,names[side]+" · "+metrics[key],
        values.before+" → "+values.after+" mm · 目标变化 "+trial.adjustments[key]+" mm · 实测变化 "+trial.achieved[key]+
        " mm · 偏差 "+deviation+" mm"+(Math.abs(deviation)>.5?"（需复核）":""));
    }
  }
  if(form.dataset.productionRevision!==production.revision){
    form.elements.replaceReview.checked=false;
    for(const input of form.querySelectorAll('#try-on-sides select'))input.value="";
    for(const input of form.querySelectorAll('#print-run-fields input,#print-run-fields textarea'))input.value="";
    $("sliced-project-selection").textContent="";
    for(const key of ["order","quote","due","status","notes","deliveredOn","reworkOf"]){
      form.elements[key].value=production[key]??"";
    }
    form.dataset.productionRevision=production.revision;
  }
  $("actual-delivery-field").hidden=form.elements.status.value!=="delivered";
  renderLogoChecks(production);
  $("production-checks").replaceChildren();
  for(const index of ["L","R"]){
    const check=production.checks[index];
    const line=check ? [check.name,check.passed?"基础网格通过":"需修复或复核",
      check.extents.join(" × ")+" mm",check.triangles+" 面",check.shells+" 个表面连通分量",
      "开口边 "+check.boundary,"非流形边 "+check.nonmanifold,
      "退化面 "+check.degenerate,"重复面 "+check.duplicate,
      check.enclosed?"封闭且定向一致":"体积或法线方向需复核"].join(" · ") : "待检查生产 STL";
    details($("production-checks"),names[index].replace("脚","鞋"),line);
    const wall=check?.wall;
    if(wall){
      const text=wall.skipped??("阈值 "+wall.threshold+" mm · 有效测点 "+wall.measured+"/"+wall.samples+
        " · 最薄测点 "+(wall.minimum===null?"无":wall.minimum+" mm")+" · 低于阈值 "+wall.below+" 点");
      details($("production-checks"),"壁厚抽检",text);
      if(wall.points?.length){
        const coordinates=document.createElement("details"),summary=document.createElement("summary"),list=document.createElement("ul");
        summary.textContent="查看最薄测点的模型坐标";
        for(const point of wall.points){
          const item=document.createElement("li");
          item.textContent=point.thickness+" mm · XYZ "+point.xyz.join(", ");
          list.append(item);
        }
        coordinates.append(summary,list);$("production-checks").append(coordinates);
      }
    }
  }
  if(draft.production?.revision && draft.production.revision!==production.revision) {
    $("production-status").textContent="测量或设计已变化，请为当前方案重新校验。";
  }
}

$("production-mesh-form").addEventListener("submit",async event=>{
  event.preventDefault();
  if(productionBusy)return;
  const form=event.currentTarget,data=new FormData(form),file=data.get("mesh"),side=data.get("side");
  const revision=productionRevision(),button=form.querySelector("button");
  productionBusy=true;button.disabled=true;
  try{
    if(!file?.size||file.size>8_000_000)throw Error("请选择 8 MB 以内的生产 STL。");
    $("production-status").textContent="正在检查网格…";
    const encoded=(await readFile(file)).split(",")[1];
    const response=await fetch("/api/production-mesh",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:file.name,data:encoded,wall_threshold:data.get("wall")===""?null:Number(data.get("wall"))})});
    const check=await response.json();
    if(!response.ok)throw Error(check.error);
    if(revision!==productionRevision())throw Error("方案已变化，请重新上传当前方案的生产 STL。");
    const production=currentProduction();
    if(production.checks[side]?.sha256!==check.sha256 || !meshReady(check)){
      production.status="review";
      delete production.package;
      if(production.logoChecks)delete production.logoChecks[side];
      if(production.raisedLogos)delete production.raisedLogos[side];
    }
    production.checks[side]=check;draft.production=production;
    save();renderProduction();
    const trial=production.trials?.[side];
    $("production-status").textContent=(trial?.output.sha256===check.sha256 ?
      names[side]+"文件与生成的试制 STL 一致。" : "")+
      "网格检查已记录。请复核壁厚抽检结果、标识连接和切片。";
  } catch(error){
    $("production-status").textContent=error.message;
  } finally{
    productionBusy=false;button.disabled=false;
  }
});

$("load-fit-trial").addEventListener("click",()=>{
  const side=$("production-mesh-form").elements.side.value;
  const assessment=fitAssessment()[side];
  const status=$("fit-trial-status");
  if(!assessment.clearance){
    status.textContent="请先完成该脚测量并录入该鞋款的内腔尺寸。";
    return;
  }
  if(assessment.reference?.kind==="last"){
    status.textContent="当前采用鞋楦参考。请选用鞋腔网格或实测内腔尺寸，再自动带入试制调整量。";
    return;
  }
  const form=$("fit-trial-form");
  const limited=[];
  for(const [key,target] of Object.entries(currentFitTargets())){
    const input=form.elements.namedItem(key),clearance=assessment.clearance[key];
    const adjustment=Number.isFinite(clearance)?target-clearance:0;
    input.value=Math.max(Number(input.min),Math.min(Number(input.max),Math.round(adjustment*10)/10));
    if(adjustment<Number(input.min)||adjustment>Number(input.max))limited.push(metrics[key]);
  }
  status.textContent=names[side]+" · "+assessment.size+
    (assessment.missing.length?" · 缺少 "+assessment.missing.map(key=>metrics[key]).join("、")+"，对应调整为 0":"")+
    (assessment.uncertain.length?" · "+assessment.uncertain.map(key=>metrics[key]).join("、")+"轮廓待复核，对应调整为 0":"")+
    (limited.length?" · "+limited.join("、")+"超出试制范围，已限制调整量":"");
});

$("fit-trial-form").addEventListener("submit",async event=>{
  event.preventDefault();
  if(productionBusy)return;
  const source=$("production-mesh-form"),file=source.elements.mesh.files[0],side=source.elements.side.value;
  const status=$("fit-trial-status");
  if(!file?.size||file.size>8_000_000){status.textContent="请在上方选择 8 MB 以内的源 STL。";return;}
  const revision=productionRevision(),button=event.currentTarget.querySelector("button[type=submit]");
  const adjustments=Object.fromEntries([...new FormData(event.currentTarget)].map(([key,value])=>[key,Number(value)]));
  button.disabled=true;productionBusy=true;status.textContent="正在生成并校验网格…";
  try {
    const encoded=(await readFile(file)).split(",")[1];
    const response=await fetch("/api/fit-mesh",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({name:file.name,data:encoded,adjustments})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    if(revision!==productionRevision())throw Error("设计方案已变化，请重新生成试制 STL。");
    const bytes=Uint8Array.from(atob(result.data),character=>character.charCodeAt(0));
    const uri=URL.createObjectURL(new Blob([bytes],{type:"model/stl"}));
    const link=document.createElement("a");
    link.href=uri;link.download=side+"-"+result.name;link.click();
    setTimeout(()=>URL.revokeObjectURL(uri),1000);
    const production=currentProduction();
    const trials=production.trials??={};
    trials[side]={source:result.source,output:result.mesh,adjustments:result.adjustments,
      achieved:result.achieved,measurements:result.measurements};
    draft.production=production;
    save();renderProduction();
    status.textContent="试制 STL 已生成。外形截面变化："+Object.entries(result.achieved).map(([key,value])=>metrics[key]+" "+value+" mm").join(" · ")+"。请切片和试穿复核。";
  } catch(error) {
    status.textContent=error.message;
  } finally {
    button.disabled=false;productionBusy=false;
  }
});

$("trial-package-form").addEventListener("submit",async event=>{
  event.preventDefault();
  if(productionBusy)return;
  const form=event.currentTarget,fields=new FormData(form),production=currentProduction();
  const status=$("trial-package-status"),button=form.querySelector("button");
  const entries=[["L",fields.get("left")],["R",fields.get("right")]];
  if(entries.some(([side,file])=>!meshReady(production.checks[side])||!file?.size||file.size>8_000_000)){
    status.textContent="请先处理两侧生产网格检查的问题，并选择对应的 8 MB 以内 STL。";
    return;
  }
  productionBusy=true;button.disabled=true;status.textContent="正在核对文件并打包…";
  try {
    const shoes=Object.fromEntries(await Promise.all(entries.map(async ([side,file])=>[
      side,{name:file.name,data:(await readFile(file)).split(",")[1],sha256:production.checks[side].sha256,
        angle:Number(fields.get(side==="L"?"leftAngle":"rightAngle"))}
    ])));
    const width=Number(fields.get("width")),depth=Number(fields.get("depth")),layout=fields.get("layout");
    const height=fields.get("height")===""?null:Number(fields.get("height"));
    const response=await fetch("/api/trial-package",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({shoes,width,depth,height,layout})});
    if(!response.ok)throw Error((await response.json()).error);
    const packageFile=await response.blob();
    if(productionRevision()!==production.revision)throw Error("方案已变化，请对当前方案重新打包。");
    const filename=draft.model+(layout==="separate"?"-plates.zip":"-pair.3mf"),uri=URL.createObjectURL(packageFile);
    const link=document.createElement("a");link.href=uri;link.download=filename;link.click();
    setTimeout(()=>URL.revokeObjectURL(uri),1000);
    production.package={filename,width,depth,height,layout,angles:{L:shoes.L.angle,R:shoes.R.angle},sources:{L:shoes.L.sha256,R:shoes.R.sha256},createdAt:new Date().toISOString()};
    draft.production=production;save();
    status.textContent="打样包已生成并记录到工单。请在切片软件中打开各 3MF 并复核摆放。";
  } catch(error){status.textContent=error.message;}
  finally{productionBusy=false;button.disabled=false;}
});

async function orderDesignSnapshot(){
  const sides=Object.entries(draft.sides);
  return Object.fromEntries(await Promise.all(sides.map(async ([side,shoe])=>{
    const {upper,sole,text,image,x,y,scale,roll}=shoe;
    let logoHash="";
    if(image&&globalThis.crypto?.subtle){
      const bytes=Uint8Array.from(atob(image.split(",")[1]),character=>character.charCodeAt(0));
      const digest=await crypto.subtle.digest("SHA-256",bytes);
      logoHash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
    }
    return [side,{upper,sole,text,x,y,scale,roll,hasImage:Boolean(image),logoHash}];
  })));
}

function orderFittingSnapshot(){
  const assessment=fitAssessment(),volumes=currentVolumeReports();
  const measurements=Object.fromEntries(Object.entries(draft.feet).map(([side,foot])=>{
    const {source,metrics,session,fileHash,inputUnit,recordedAt,method}=foot;
    return [side,{source,metrics,session,fileHash,inputUnit,recordedAt,method,
      toeDirection:foot.toeDirection!=="+Y"?foot.toeDirection:undefined,
      ballNeedsReview:sectionNeedsReview(foot.sections?.ball)||undefined}];
  }));
  const fit=Object.fromEntries(Object.entries(assessment).map(([side,result])=>{
    const {reference,clearance,text}=result;
    return [side,{text,clearance,reference:reference&&{size:reference.size,kind:reference.kind,hash:reference.hash}}];
  }));
  const volumeFit=Object.fromEntries(Object.entries(volumes).map(([side,report])=>{
    const {footHash,cavityHash,offset,zones}=report;
    return [side,{footHash,cavityHash,offset,zones:Object.fromEntries(
      Object.entries(zones).map(([key,{outside,total,baselineOutside}])=>[key,{outside,total,baselineOutside}])
    )}];
  }));
  return {modelVersion:shoeCatalog[draft.model].version,measurements,fit,volumeFit,targets:currentFitTargets()};
}

const tryOnZones={toe:"足趾",ball:"前掌",instep:"脚背",heel:"后跟"};
const tryOnOptions={ok:"合适",tight:"偏紧",loose:"偏松",rub:"摩擦",slip:"滑动"};
for(const side of ["L","R"]){
  const group=document.createElement("fieldset"),legend=document.createElement("legend");
  legend.textContent=names[side];
  group.append(legend);
  for(const [zone,title] of Object.entries(tryOnZones)){
    const label=document.createElement("label"),select=document.createElement("select");
    label.textContent=title;
    select.name="tryOn-"+side+"-"+zone;
    select.add(new Option("未记录",""));
    for(const [key,description] of Object.entries(tryOnOptions))select.add(new Option(description,key));
    label.append(select);group.append(label);
  }
  $("try-on-sides").append(group);
}

async function inspectSlicedProject(file){
  if(file.size>64*1024*1024)throw Error("切片项目需小于 64 MB。");
  const bytes=await file.arrayBuffer(),view=new DataView(bytes),decoder=new TextDecoder();
  let end=view.byteLength-22;
  while(end>=Math.max(0,view.byteLength-65557)){
    if(view.getUint32(end,true)===0x06054b50&&end+22+view.getUint16(end+20,true)===view.byteLength)break;
    end--;
  }
  if(end<Math.max(0,view.byteLength-65557))throw Error("无法读取 3MF 项目的 ZIP 目录。");
  const count=view.getUint16(end+10,true),plates=new Set();
  const metadata={};
  let offset=view.getUint32(end+16,true);
  for(let i=0;i<count;i++){
    if(offset+46>end||view.getUint32(offset,true)!==0x02014b50)throw Error("3MF 文件目录损坏。");
    const length=view.getUint16(offset+28,true),nameEnd=offset+46+length;
    if(nameEnd>end)throw Error("3MF 文件目录损坏。");
    const name=decoder.decode(new Uint8Array(bytes,offset+46,length));
    const plate=name.match(/^Metadata\/plate_(\d+)\.gcode$/i);
    if(plate&&view.getUint32(offset+24,true)>0)plates.add(Number(plate[1]));
    if(name==="Metadata/slice_info.config"||name==="Metadata/project_settings.config"){
      metadata[name]={offset:view.getUint32(offset+42,true),size:view.getUint32(offset+20,true),
        length:view.getUint32(offset+24,true),method:view.getUint16(offset+10,true)};
    }
    offset=nameEnd+view.getUint16(offset+30,true)+view.getUint16(offset+32,true);
  }
  if(!plates.size)throw Error("项目中找不到打印盘 G-code。请在切片软件中导出已切片的 3MF。");
  if(!globalThis.crypto?.subtle)throw Error("请在本机预览或 HTTPS 中登记切片文件。");
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  const estimates=await readSliceEstimates(view,metadata["Metadata/slice_info.config"],plates);
  const settings=await readZipText(view,metadata["Metadata/project_settings.config"]);
  let process;
  try{if(settings)process=sliceProcess(JSON.parse(settings));}catch{}
  return {name:file.name.slice(0,160),plates:plates.size,plateNumbers:[...plates].sort((a,b)=>a-b),estimates,process,
    sha256:Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("")};
}

async function readZipText(view,entry){
  if(!entry||entry.length>262144||entry.offset+30>view.byteLength||![0,8].includes(entry.method)||
      view.getUint32(entry.offset,true)!==0x04034b50)return "";
  const start=entry.offset+30+view.getUint16(entry.offset+26,true)+view.getUint16(entry.offset+28,true);
  if(start+entry.size>view.byteLength||entry.size>262144)return "";
  const bytes=new Uint8Array(view.buffer,start,entry.size);
  let decoded=bytes;
  if(entry.method===8){
    let reader;
    try{
      reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      decoded=new Uint8Array(entry.length);
      let written=0;
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        if(written+value.length>decoded.length){await reader.cancel();return "";}
        decoded.set(value,written);
        written+=value.length;
      }
      if(written!==decoded.length)return "";
    }catch{return "";}
    finally{reader?.releaseLock();}
  }
  return new TextDecoder().decode(decoded);
}

function sliceProcess(settings){
  const pick=value=>typeof value==="string"?value.slice(0,160):"";
  const listed=value=>Array.isArray(value)?pick(value.map(pick).filter(Boolean).join(" / ")):pick(value);
  const printer=pick(settings.printer_settings_id),bed=pick(settings.curr_bed_type);
  const preset=listed(settings.filament_settings_id),material=listed(settings.filament_type);
  const filament=pick([preset,material].filter(Boolean).join(" · "));
  const key={"Textured PEI Plate":"textured_plate","Smooth PEI Plate":"hot_plate",
    "High Temp Plate":"hot_plate","Engineering Plate":"eng_plate","Cool Plate":"cool_plate"}[bed];
  const first=key?listed(settings[key+"_temp_initial_layer"]):"";
  const normal=key?listed(settings[key+"_temp"]):"";
  return printer||bed||filament?{printer,bed,filament,first,normal}:undefined;
}

async function readSliceEstimates(view,entry,plates){
  const text=await readZipText(view,entry);
  if(!text)return [];
  const xml=new DOMParser().parseFromString(text,"application/xml");
  return [...xml.querySelectorAll("plate")].flatMap(node=>{
    const fields=Object.fromEntries([...node.querySelectorAll("metadata")].map(item=>
      [item.getAttribute("key"),item.getAttribute("value")]));
    const plate=Number(fields.index),seconds=Number(fields.prediction),grams=Number(fields.weight);
    if(!plates.has(plate)||!Number.isFinite(seconds)||seconds<=0||!Number.isFinite(grams)||grams<0)return [];
    const warnings=[...node.querySelectorAll("warning")].map(item=>
      item.getAttribute("msg")?.slice(0,120)).filter(Boolean).slice(0,10);
    return [{plate,seconds,grams,warnings}];
  }).slice(0,20);
}

const localSliceForm=$("local-slice-form");
const localSliceButton=localSliceForm.querySelector('button[type="submit"]');
const localSliceSource=$("local-slice-source");
const localSliceStatus=$("local-slice-status");
const sliceAttach=$("local-slice-attach");
let latestSlice=null, attachedSlice=null, comparisonSlice=null;
const originalSlices=new Map();
const originalPlateRequests=new Map();

async function showOriginalPlateList(){
  const model=draft.model,output=$("original-plate-list");
  if(output.dataset.model===model)return;
  output.dataset.model=model;
  output.textContent="正在读取原工程的打印盘…";
  if(!originalPlateRequests.has(model)){
    originalPlateRequests.set(model,fetch("/api/shoe-source-plates?"+new URLSearchParams({model}))
      .then(response=>{if(!response.ok)throw Error();return response.json();}));
  }
  try{
    const {plates}=await originalPlateRequests.get(model);
    if(output.dataset.model!==model)return;
    output.textContent=plates.length?"原工程打印盘 · "+plates.map(({plate,name})=>
      "第 "+plate+" 盘"+(name?" "+name:"")).join(" ｜ "):"原工程未提供打印盘名称。";
  }catch{
    originalPlateRequests.delete(model);
    if(output.dataset.model===model){
      delete output.dataset.model;
      output.textContent="暂时无法读取原工程打印盘。";
    }
  }
}

$("local-slice").addEventListener("toggle",event=>{
  if(event.currentTarget.open)showOriginalPlateList();
});

function sliceEstimateText(plate){
  const minutes=Math.round(plate.seconds/60);
  const warnings=plate.warnings.map(code=>code==="bed_temperature_too_high_than_filament"?"热床温度高于耗材配置要求":code);
  return "第 "+plate.plate+" 盘 · 约 "+Math.floor(minutes/60)+" 小时 "+minutes%60+" 分钟 · "+plate.grams+" g"+
    (warnings.length?" · "+warnings.join("、"):"");
}

function sliceProcessText({printer,bed,filament,first,normal}){
  const thermal=first&&normal?"首层 "+first+" °C，其余层 "+normal+" °C":"";
  return [printer,filament,bed,thermal].filter(Boolean).join(" · ");
}

function sliceDeltas(baseline,project){
  const byPlate=new Map(baseline.estimates.map(row=>[row.plate,row]));
  return project.estimates.flatMap(row=>{
    const reference=byPlate.get(row.plate);
    return reference?[{plate:row.plate,seconds:row.seconds-reference.seconds,
      grams:Math.round((row.grams-reference.grams)*100)/100}]:[];
  });
}

function renderSliceComparison(model,revision){
  const box=$("local-slice-comparison");
  box.replaceChildren();
  const original=originalSlices.get(model),project=comparisonSlice?.revision===revision?comparisonSlice.artifact:null;
  if(!original||!project||comparisonSlice.model!==model)return;
  showSliceDeltas(box,original,project);
}

function showSliceDeltas(box,original,project){
  const rows=sliceDeltas(original,project);
  if(!rows.length){
    details(box,"切片估算对照","找不到两份文件都有估算数据的打印盘。");
    return;
  }
  details(box,"切片估算对照",original.name+" → "+project.name+"。按打印盘编号比较，请核对同盘的摆放与配置。");
  if(original.process)details(box,"基准工程配置",sliceProcessText(original.process));
  if(project.process)details(box,"待比较工程配置",sliceProcessText(project.process));
  const signed=value=>value>0?"+"+value:String(value);
  for(const row of rows){
    details(box,"第 "+row.plate+" 盘",signed(Math.round(row.seconds/60))+" 分钟 · "+signed(row.grams)+" g");
  }
}

$("saved-slice-comparison").addEventListener("submit",async event=>{
  event.preventDefault();
  const form=event.currentTarget,button=form.querySelector("button");
  const baseline=form.elements.baseline.files[0],project=form.elements.project.files[0];
  const status=$("saved-slice-status"),box=$("saved-slice-results");
  if(!baseline||!project)return;
  button.disabled=true;
  box.replaceChildren();
  status.textContent="正在读取文件…";
  try{
    const [original,changed]=await Promise.all([inspectSlicedProject(baseline),inspectSlicedProject(project)]);
    if(form.elements.baseline.files[0]!==baseline||form.elements.project.files[0]!==project){
      status.textContent="已更换文件，请重新比较。";
      return;
    }
    showSliceDeltas(box,original,changed);
    status.textContent="已读取两份切片文件。";
  }catch(error){status.textContent=error.message;}
  finally{button.disabled=false;}
});

function clearSliceRegistration(form){
  for(const field of ["leftSlicePlate","rightSlicePlate","actualPlate","actualMinutes","actualGrams","warningReview"]){
    form.elements[field].value="";
  }
}

sliceAttach.addEventListener("click",()=>{
  if(latestSlice?.revision!==productionRevision()){
    localSliceStatus.textContent="切片期间方案已变化，请核对后重新切片。";
    return;
  }
  const form=$("production-record");
  if(attachedSlice!==latestSlice||form.elements.slicedProject.files.length)clearSliceRegistration(form);
  attachedSlice=latestSlice;
  form.elements.slicedProject.value="";
  $("print-run-fields").open=true;
  $("sliced-project-selection").textContent="已选 "+attachedSlice.artifact.name+"。请核对工程与左右鞋对应后再登记。";
});
$("production-record").elements.slicedProject.addEventListener("change",event=>{
  clearSliceRegistration(event.currentTarget.form);
  attachedSlice=null;
  $("sliced-project-selection").textContent="";
});
$("local-slice-refresh").addEventListener("click",async event=>{
  const button=event.currentTarget;
  button.disabled=true;localSliceButton.disabled=true;
  try{
    const response=await fetch("/api/slice-projects",{cache:"no-store"});
    if(!response.ok)throw Error("无法读取本机切片工程目录。");
    const {configured,projects}=await response.json();
    localSliceForm.elements.project.replaceChildren(...projects.map(name=>new Option(name,name)));
    localSliceButton.disabled=!projects.length;
    localSliceStatus.textContent=!configured?"请先在本机服务配置 Bambu Studio 和工程目录。":
      projects.length?"请选择需要切片的工程。":"工作站目录中暂无 3MF。";
  }catch(error){localSliceStatus.textContent=error.message;}
  finally{button.disabled=false;}
});

localSliceForm.addEventListener("submit",event=>{
  event.preventDefault();
  const name=localSliceForm.elements.project.value;
  if(name)runLocalSlice(name,{name});
});
localSliceSource.addEventListener("click",()=>{
  runLocalSlice(shoeCatalog[draft.model].sourceFile,{sourceModel:draft.model});
});

async function runLocalSlice(name,request){
  const refreshButton=$("local-slice-refresh");
  if(localSliceSource.disabled)return;
  const plateInput=localSliceForm.elements.plate;
  if(!plateInput.reportValidity())return;
  const plate=Number(plateInput.value);
  const revision=productionRevision(),model=draft.model;
  latestSlice=null;
  sliceAttach.hidden=true;
  $("local-slice-estimates").replaceChildren();
  $("local-slice-comparison").replaceChildren();
  localSliceButton.disabled=true;refreshButton.disabled=true;localSliceSource.disabled=true;
  localSliceStatus.textContent="Bambu Studio 正在切片，请保持页面打开。";
  try{
    const response=await fetch("/api/slice-project",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...request,plate})});
    if(!response.ok)throw Error((await response.json()).error);
    const file=new File([await response.blob()],name.replace(/\.3mf$/i,"-sliced.3mf"),{type:"model/3mf"});
    const artifact=await inspectSlicedProject(file);
    if(plate&&artifact.plates===1)artifact.name=name.replace(/\.3mf$/i,"-plate-"+plate+"-sliced.3mf");
    const uri=URL.createObjectURL(file),link=document.createElement("a");
    link.href=uri;link.download=artifact.name;link.click();
    setTimeout(()=>URL.revokeObjectURL(uri),1000);
    const warningCount=artifact.estimates.filter(plate=>plate.warnings.length).length;
    if(artifact.process)details($("local-slice-estimates"),"切片工程配置",sliceProcessText(artifact.process));
    for(const plate of artifact.estimates)details($("local-slice-estimates"),"打印盘估算",sliceEstimateText(plate));
    if(request.sourceModel)originalSlices.set(model,artifact);
    else{
      latestSlice={revision,artifact};
      comparisonSlice={model,revision,artifact};
    }
    if(revision===productionRevision())renderSliceComparison(model,revision);
    sliceAttach.hidden=!latestSlice||revision!==productionRevision();
    localSliceStatus.textContent="已下载 "+artifact.plates+" 盘切片结果。"+
      (plate&&artifact.plates>1?"本次请求第 "+plate+" 盘，切片器返回了多盘。请在切片软件中核对后选择实际打印盘。":"")+
      (warningCount?"其中 "+warningCount+" 盘有切片警告。":"")+
      (request.sourceModel?"结果对应原始 3MF，可用于比较原工程切片参数。":
        sliceAttach.hidden?"切片期间方案已变化，请核对后重新切片。":"可将结果带入当前工单。");
  }catch(error){localSliceStatus.textContent=error.message;}
  finally{
    localSliceButton.disabled=!localSliceForm.elements.project.value;
    refreshButton.disabled=false;localSliceSource.disabled=false;
  }
}

$("production-record").elements.status.addEventListener("change",event=>{
  $("actual-delivery-field").hidden=event.currentTarget.value!=="delivered";
});
$("production-record").addEventListener("submit",async event=>{
  event.preventDefault();
  const form=event.currentTarget,fields=Object.fromEntries(new FormData(form));
  const production=currentProduction(),status=$("production-status");
  const pendingFeet=["L","R"].filter(side=>{
    const foot=draft.feet[side],{length,ball}=foot?.metrics??{};
    return !hasRealFoot(side)||!Number.isFinite(length)||!Number.isFinite(ball)||
      length<100||length>400||ball<25||ball>210||ball>=length||sectionNeedsReview(foot.sections?.ball);
  });
  if(fields.status!=="review"&&pendingFeet.length){
    status.textContent="请补齐"+pendingFeet.map(side=>names[side]).join("、")+"的有效实测足长和前掌宽。";
    return;
  }
  if(fields.status!=="review" && (!["L","R"].every(side=>meshReady(production.checks[side]))||!fields.notes.trim())){
    status.textContent="推进进度前，请处理两侧网格检查发现的问题并填写实际复核记录。";
    return;
  }
  const number=fields.order.trim(),button=form.querySelector("button[type=submit]");
  const {printer,material,sliceProfile}=fields;
  const attached=attachedSlice?.revision===production.revision?attachedSlice.artifact:null;
  const hasSlicedProject=fields.slicedProject?.size>0||Boolean(attached);
  const printRun=["sliced","printed"].includes(fields.status)&&(hasSlicedProject||[printer,material,sliceProfile].some(value=>value.trim())) ? {
    printer:printer.trim(),material:material.trim(),sliceProfile:sliceProfile.trim(),
    shoes:Object.fromEntries(["L","R"].map(side=>[side,production.checks[side]?.sha256]))
  } : undefined;
  if(printRun){
    if(fields.status==="printed"&&fields.warningReview?.trim())printRun.warningReview=fields.warningReview.trim();
    const {actualPlate,actualMinutes,actualGrams}=fields;
    if(fields.status==="printed"&&[actualPlate,actualMinutes,actualGrams].some(Boolean)){
      if(!actualPlate||!actualMinutes||!actualGrams){
        status.textContent="请补全实测打印盘、耗时和用料。";
        return;
      }
      printRun.actual={plate:Number(actualPlate),minutes:Number(actualMinutes),grams:Number(actualGrams)};
    }
    const adapted=Object.fromEntries(Object.entries(production.trials??{})
      .filter(([side,trial])=>printRun.shoes[side]===trial.output.sha256)
      .map(([side,trial])=>[side,{source:trial.source,output:trial.output.sha256}]));
    if(Object.keys(adapted).length)printRun.adapted=adapted;
    const logoMerge=Object.fromEntries(Object.entries(production.mergedLogos??{})
      .filter(([side,record])=>printRun.shoes[side]===record.output));
    if(Object.keys(logoMerge).length)printRun.logoMerge=logoMerge;
  }
  if(printRun&&[printer,material,sliceProfile].some(value=>!value.trim())){
    status.textContent="请补全本次试制的设备、材料和切片配置。";
    return;
  }
  const tryOn={};
  for(const side of ["L","R"]){
    const ratings=Object.fromEntries(Object.keys(tryOnZones).map(zone=>[zone,fields["tryOn-"+side+"-"+zone]])
      .filter(([,rating])=>rating));
    if(Object.keys(ratings).length)tryOn[side]={ratings,meshHash:production.checks[side]?.sha256};
  }
  if(Object.keys(tryOn).length && !["fitted","delivered"].includes(fields.status)){
    status.textContent="请将试穿反馈登记在已试穿或已交付进度。";
    return;
  }
  button.disabled=true;status.textContent="正在登记工单…";
  try {
    if(printRun&&hasSlicedProject){
      const artifact=attached??await inspectSlicedProject(fields.slicedProject);
      const shoePlates=Object.fromEntries([["L",fields.leftSlicePlate],["R",fields.rightSlicePlate]]
        .filter(([,value])=>value).map(([side,value])=>[side,Number(value)]));
      if(Object.values(shoePlates).some(plate=>!artifact.plateNumbers.includes(plate))){
        throw Error("左右鞋盘号必须对应此 3MF 内含 G-code 的打印盘。");
      }
      printRun.artifact={...artifact,shoePlates};
    }
    let expectedVersion=production.order===number ? production.orderVersion??0 : 0;
    const replaceReview=Boolean(fields.replaceReview);
    if(replaceReview){
      if(fields.status!=="review")throw Error("更新待复核方案时，请先选择待技术复核。");
      const history=await fetch("/api/order-history?"+new URLSearchParams({number}),{cache:"no-store"});
      if(!history.ok)throw Error("无法读取待复核工单。");
      const [latest]=await history.json();
      if(!latest||latest.status!=="review"||latest.product!==draft.model)throw Error("请选择同款、仍待技术复核的工单。");
      expectedVersion=latest.version;
      fields.quote ||= latest.quote;
      fields.due ||= latest.due;
      fields.notes ||= latest.notes;
    }
    const design=await orderDesignSnapshot();
    if(production.revision!==productionRevision())throw Error("方案已变化，请对当前方案重新登记。");
    const response=await fetch("/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({number,revision:production.revision,product:draft.model,status:fields.status,
        due:fields.due,quote:fields.quote,notes:fields.notes,fitting:orderFittingSnapshot(),design,tryOn,printRun,
        deliveredOn:fields.status==="delivered"?fields.deliveredOn:undefined,
        expectedVersion,replaceReview,reworkOf:fields.reworkOf.trim()})});
    const record=await response.json();
    if(!response.ok)throw Error(record.error);
    if(productionRevision()===record.revision){
      draft.production={...production,status:fields.status,due:fields.due,quote:fields.quote,notes:fields.notes,
        deliveredOn:record.deliveredOn,
        reworkOf:record.reworkOf,
        order:number,orderVersion:record.version,updatedAt:record.recordedAt};
      save();
      if(replaceReview&&form.elements.order.value.trim()===number){
        form.elements.replaceReview.checked=false;
        for(const key of ["quote","due","notes"]){
          if(!form.elements[key].value)form.elements[key].value=record[key]??"";
        }
      }
    }
    status.textContent="工单 "+number+" 已登记，台账已记录此次变更。";
  } catch(error){status.textContent=error.message;}
  finally {button.disabled=false;}
});

function orderDescription(record){
  const title=shoeCatalog[record.product]?.title??record.product;
  return [title,productionStages[record.status],record.quote?"报价 ¥"+record.quote:"待报价",
    record.due?"预计 "+record.due:"待定交期",record.deliveredOn&&"实际交付 "+record.deliveredOn,
    new Date(record.recordedAt).toLocaleString("zh-CN")].filter(Boolean).join(" · ");
}

async function loadOrders(){
  const list=$("order-list");
  $("order-history").hidden=true;
  list.textContent="正在读取台账…";
  try {
    const response=await fetch("/api/orders");
    if(!response.ok)throw Error("无法读取本机订单台账。");
    const orders=await response.json();
    list.replaceChildren();
    if(!orders.length)list.textContent="暂无工单。可在确认方案页登记。";
    for(const record of orders){
      const row=document.createElement("div"),select=document.createElement("button");
      row.className="order-row";
      details(row,record.number,orderDescription(record));
      select.type="button";select.textContent="查看记录";
      select.setAttribute("aria-label","查看 "+record.number+" 的记录");
      select.addEventListener("click",()=>showOrderHistory(record.number));
      row.append(select);list.append(row);
    }
  } catch(error){list.textContent=error.message;}
}

let historyRequest=0;
let orderTermsRecord=null;
const orderTermsForm=$("order-terms");
const orderExportButton=$("order-export");
orderExportButton.addEventListener("click",async()=>{
  const record=orderTermsRecord;
  if(!record)return;
  const request=historyRequest,status=$("order-export-status");
  orderExportButton.disabled=true;
  try{
    const response=await fetch("/api/order-export?"+new URLSearchParams({number:record.number}),{cache:"no-store"});
    if(!response.ok)throw Error("无法导出该工单。");
    if(request!==historyRequest)return;
    const number=record.number.replace(/[\\/:*?"<>|\x00-\x1f]/g,"-");
    const uri=URL.createObjectURL(await response.blob()),link=document.createElement("a");
    if(request!==historyRequest){URL.revokeObjectURL(uri);return;}
    link.href=uri;link.download="DUCHAN-"+number+"-registered-order.json";link.click();
    setTimeout(()=>URL.revokeObjectURL(uri),1000);
    status.textContent="已下载该工单的完整版本历史。";
  }catch(error){if(request===historyRequest)status.textContent=error.message;}
  finally{if(request===historyRequest)orderExportButton.disabled=false;}
});
orderTermsForm.addEventListener("submit",async event=>{
  event.preventDefault();
  const record=orderTermsRecord;
  if(!record)return;
  const request=historyRequest,button=orderTermsForm.querySelector("button");
  const status=$("order-terms-status");
  button.disabled=true;
  status.textContent="正在保存…";
  try{
    const {quote,due}=Object.fromEntries(new FormData(orderTermsForm));
    const response=await fetch("/api/order-terms",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({number:record.number,expectedVersion:record.version,quote,due})});
    const updated=await response.json();
    if(!response.ok)throw Error(updated.error);
    const production=currentProduction();
    if(production.order===updated.number&&production.revision===updated.revision&&production.orderVersion===record.version){
      draft.production={...production,quote:updated.quote,due:updated.due,
        orderVersion:updated.version,updatedAt:updated.recordedAt};
      save();
      const form=$("production-record");
      if(form.dataset.productionRevision===updated.revision&&form.elements.order.value.trim()===updated.number){
        for(const key of ["quote","due"]){
          if(form.elements[key].value===(production[key]??""))form.elements[key].value=updated[key];
        }
      }
    }
    if(request!==historyRequest)return;
    await loadOrders();
    if(request!==historyRequest)return;
    await showOrderHistory(updated.number);
    if(orderTermsRecord?.number===updated.number)status.textContent="已更新报价与交期。";
  }catch(error){if(request===historyRequest)status.textContent=error.message;}
  finally{button.disabled=false;}
});

async function showOrderHistory(number){
  const request=++historyRequest,rows=$("order-history-rows");
  $("order-history").hidden=false;$("order-history-title").textContent=number;
  orderTermsForm.hidden=true;
  orderTermsRecord=null;
  orderExportButton.disabled=true;
  $("order-export-status").textContent="";
  $("order-terms-status").textContent="";
  rows.textContent="正在读取进度记录…";
  try{
    const response=await fetch("/api/order-history?"+new URLSearchParams({number}));
    if(!response.ok)throw Error("无法读取工单进度记录。");
    const history=await response.json();
    if(request!==historyRequest)return;
    rows.replaceChildren();
    orderTermsRecord=history[0]??null;
    orderExportButton.disabled=!orderTermsRecord;
    if(orderTermsRecord){
      orderTermsForm.elements.quote.value=orderTermsRecord.quote??"";
      orderTermsForm.elements.due.value=orderTermsRecord.due??"";
      orderTermsForm.hidden=false;
      if(orderTermsRecord.reworkOf){
        const original=document.createElement("button");
        original.type="button";
        original.textContent="查看返修原工单 "+orderTermsRecord.reworkOf;
        original.addEventListener("click",()=>showOrderHistory(history[0].reworkOf));
        rows.append(original);
      }
    }
    const revisionsShown=new Set();
    for(const {revision,version,fitting,design} of history){
      if((!fitting&&!design)||revisionsShown.has(revision))continue;
      revisionsShown.add(revision);
      const section=document.createElement("details"), summary=document.createElement("summary");
      summary.textContent=(revision===history[0].revision?"当前方案":"历史方案")+
        " · "+revision+" · 版本 "+version+" 的设计与适配";
      section.append(summary);
      if(fitting?.modelVersion)details(section,"鞋款模型版本",fitting.modelVersion);
      if(fitting?.targets)details(section,"目标余量",formatFitClearance(fitting.targets));
      for(const side of ["L","R"]){
        const foot=fitting?.measurements?.[side], fit=fitting?.fit?.[side], volume=fitting?.volumeFit?.[side];
        const shoe=design?.[side];
        if(shoe)details(section,names[side]+"设计",["鞋面 "+shoe.upper,"鞋底 "+shoe.sole,shoe.text,
          shoe.hasImage?"Logo"+(shoe.logoHash?" "+shoe.logoHash.slice(0,12):""):"",
          (shoe.hasImage||shoe.text)?"位置 "+shoe.x+" / "+shoe.y+" · 缩放 "+shoe.scale+" · 旋转 "+shoe.roll+"°":""]
          .filter(Boolean).join(" · "));
        details(section,names[side],foot?.metrics ? [foot.source,...Object.entries(foot.metrics).map(
          ([key,value])=>(metrics[key]??key)+" "+value+" mm"
        )].join(" · ") : "测量待补充");
        const provenance=[foot?.session&&"门店采集编号 "+foot.session,
          foot?.recordedAt&&"采集时间 "+foot.recordedAt,
          foot?.method,foot?.inputUnit&&"足扫原始单位 "+foot.inputUnit,
          foot?.ballNeedsReview&&"前掌宽待复核",
          (foot?.fileHash||volume?.footHash)&&"足扫 SHA-256 "+(foot?.fileHash||volume?.footHash),
          volume?.footHash&&foot?.fileHash&&volume.footHash!==foot.fileHash&&"三维复核足扫 SHA-256 "+volume.footHash,
          volume?.cavityHash&&"鞋腔 SHA-256 "+volume.cavityHash].filter(Boolean);
        if(provenance.length)details(section,names[side]+"测量来源",provenance.join(" · "));
        if(fit?.text)details(section,names[side]+"尺码适配",fit.text);
        if(fit?.reference?.hash)details(section,names[side]+"尺码参考模型","SHA-256 "+fit.reference.hash);
        if(volume?.zones)details(section,names[side]+"三维复核",[
          Array.isArray(volume.offset)&&"配准偏移 X / Y / Z "+volume.offset.join(" / ")+" mm",
          ...Object.entries(volume.zones).map(([key,zone])=>volumeZones[key]+" "+volumeZoneText(zone))
        ].filter(Boolean).join(" · "));
      }
      rows.append(section);
    }
    for(const record of history){
      const feedback=Object.entries(record.tryOn??{}).map(([side,{ratings,meshHash}])=>
        names[side]+" "+Object.entries(ratings).map(([zone,rating])=>tryOnZones[zone]+" "+tryOnOptions[rating]).join("、")+
        " · STL "+meshHash.slice(0,12)
      );
      const run=record.printRun;
      if(run)feedback.push([run.printer,run.material,run.sliceProfile,
        "左鞋 STL "+run.shoes.L.slice(0,12),"右鞋 STL "+run.shoes.R.slice(0,12)].join(" · "));
      for(const [side,item] of Object.entries(run?.adapted??{})){
        feedback.push(names[side]+"改型源 STL "+item.source.slice(0,12)+" → "+item.output.slice(0,12));
      }
      for(const [side,item] of Object.entries(run?.logoMerge??{})){
        feedback.push(names[side]+"合并标识 · 鞋体 "+item.body.slice(0,12)+" + 标识 "+item.logo.slice(0,12)+
          " → "+item.output.slice(0,12));
      }
      if(run?.artifact)feedback.push(run.artifact.name+" · "+run.artifact.plates+" 个 G-code 打印盘 · SHA-256 "+run.artifact.sha256);
      if(run?.artifact?.process)feedback.push(sliceProcessText(run.artifact.process));
      for(const [side,plate] of Object.entries(run?.artifact?.shoePlates??{})){
        feedback.push(names[side]+"样件 · 人工核对第 "+plate+" 盘");
      }
      if(run?.warningReview)feedback.push("切片警告复核 · "+run.warningReview);
      for(const plate of run?.artifact?.estimates??[])feedback.push(sliceEstimateText(plate));
      if(run?.actual){
        const {plate,minutes,grams}=run.actual;
        const estimate=run.artifact?.estimates?.find(row=>row.plate===plate);
        feedback.push("第 "+plate+" 盘实测 · "+minutes+" 分钟 · "+grams+" g"+
          (estimate?"（相较估算："+(minutes-Math.round(estimate.seconds/60))+" 分钟，"+
            Math.round((grams-estimate.grams)*100)/100+" g）":""));
      }
      details(rows,"版本 "+record.version+" · "+orderDescription(record),
        ["方案 "+record.revision,record.notes||"已登记",...feedback].join("｜"));
    }
  }catch(error){if(request===historyRequest)rows.textContent=error.message;}
}

$("export").addEventListener("click",()=>{
  const production=currentProduction();
  const documentData={schema:2,product:draft.model,modelVersion:shoeCatalog[draft.model].version,productionStatus:productionStages[production.status],production,fit:fitAssessment(),volumeFit:currentVolumeReports(),sides:draft.sides,measurements:draft.feet,measurementComparisons:draft.footComparisons??{}};
  const uri=URL.createObjectURL(new Blob([JSON.stringify(documentData,null,2)],{type:"application/json"}));
  const link=document.createElement("a");link.href=uri;link.download="DUCHAN-定制工单草稿.json";link.click();
  setTimeout(()=>URL.revokeObjectURL(uri),1000);
});
const choiceFields=new WeakMap();
const mmPerEuropeanSize=20/3;
const manualForm=$("manual-foot-form");
const footLengthInput=manualForm.elements.namedItem("length"),footWidthInput=manualForm.elements.ball;
// Cao et al. (2023), table II, half weight bearing. Weighted by 162 men and 155 women.
const meanFoot={L:{length:243.6,ball:93.8},R:{length:243.7,ball:94}};
const manualEdits=new Map();

function loadManualFoot(){
  const side=manualForm.elements.side.value;
  const saved=hasRealFoot(side)?draft.feet[side].metrics:{};
  const edits=manualEdits.get(side);
  for(const input of [footLengthInput,footWidthInput]){
    const value=saved[input.name];
    input.value=edits?.[input.name]??(Number.isFinite(value)?Number(value.toFixed(1)):meanFoot[side][input.name]);
  }
}

// Adult technical conversion, ISO 19407:2023 §4.2. Display whole sizes only.
function referenceEuropeanSize(mm){
  return Number.isFinite(mm)&&mm>=215&&mm<=320 ? Math.round(mm/mmPerEuropeanSize+2) : null;
}

function enhanceChoice(select){
  if(choiceFields.has(select))return choiceFields.get(select);
  const label=select.closest("label");
  if(!label)return;
  const field=document.createElement("fieldset"),legend=document.createElement("legend");
  const group=document.createElement("div");
  field.className="choice-field";
  group.className="choice-buttons";
  legend.textContent=[...label.childNodes].filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent).join("").trim();
  label.replaceWith(field);
  select.hidden=true;
  field.append(legend,group,select);
  const options=[...select.options].map(option=>{
    const button=document.createElement("button");
    button.type="button";
    button.textContent=option.textContent;
    button.disabled=option.disabled;
    button.addEventListener("click",()=>{
      select.value=option.value;
      select.dispatchEvent(new Event("change",{bubbles:true}));
    });
    group.append(button);
    return [button,option];
  });
  const update=()=>options.forEach(([button,option])=>{
    button.setAttribute("aria-pressed",String(option.selected));
    button.disabled=select.disabled||option.disabled;
  });
  select.addEventListener("change",update);
  choiceFields.set(select,update);
  update();
  return update;
}

function enhanceDimension(input,index){
  const original=input.closest("label");
  const field=document.createElement("div"),label=document.createElement("label");
  const wheel=document.createElement("div"),grip=document.createElement("span");
  const previous=document.createElement("button"),next=document.createElement("button");
  const caption=original.textContent.trim();
  input.id||="millimeters-"+index;
  input.inputMode="decimal";
  label.htmlFor=input.id;
  label.textContent=caption;
  field.className="dimension-field";
  wheel.className="dimension-wheel";
  grip.className="dimension-grip";
  grip.setAttribute("aria-hidden","true");
  previous.type=next.type="button";
  previous.className="dimension-previous";
  next.className="dimension-next";
  previous.textContent="−";
  next.textContent="+";
  previous.setAttribute("aria-label",caption+" 减少");
  next.setAttribute("aria-label",caption+" 增加");
  original.replaceWith(field);
  field.append(label);
  if(input===footLengthInput){
    const header=document.createElement("div"),hint=document.createElement("span");
    header.className="dimension-caption";
    hint.className="dimension-size";
    hint.id="foot-length-eu";
    input.setAttribute("aria-describedby",hint.id);
    header.append(label,hint);
    field.append(header);
  }
  field.append(wheel);
  wheel.append(previous,input,next,grip);

  const min=input.min===""?-Infinity:Number(input.min),max=input.max===""?Infinity:Number(input.max);
  const step=Number(input.step)||1,origin=Number.isFinite(min)?min:0;
  const preferred=()=>input.form===manualForm?meanFoot[manualForm.elements.side.value][input.name]:
    input.form.id==="fit-form"?{length:255,ball:95,heel:60,instep:70}[input.name]:0;
  const clamp=value=>Math.min(max,Math.max(min,value));
  const value=()=>Number.isFinite(input.valueAsNumber)?input.valueAsNumber:clamp(preferred());
  const format=number=>String(Number(number.toFixed(3)));
  function move(amount){
    if(input.disabled||input.readOnly)return;
    const target=Number.isFinite(input.valueAsNumber)?value()+amount:value();
    input.value=format(clamp(origin+Math.round((target-origin)/step)*step));
    input.dispatchEvent(new Event("input",{bubbles:true}));
    input.dispatchEvent(new Event("change",{bubbles:true}));
  }
  previous.addEventListener("click",()=>move(-1));
  next.addEventListener("click",()=>move(1));
  wheel.addEventListener("wheel",event=>{
    if(!wheel.contains(document.activeElement)||!event.deltaY||event.ctrlKey||event.metaKey)return;
    event.preventDefault();
    move(Math.sign(event.deltaY)*(event.shiftKey?10:event.altKey?step:1));
  },{passive:false});
  let drag;
  grip.addEventListener("pointerdown",event=>{
    if(event.button!==0||drag)return;
    drag={id:event.pointerId,y:event.clientY};
    grip.setPointerCapture(drag.id);
  });
  grip.addEventListener("pointermove",event=>{
    if(drag?.id!==event.pointerId)return;
    const distance=Math.trunc((drag.y-event.clientY)/12);
    if(!distance)return;
    move(distance);
    drag.y-=distance*12;
  });
  grip.addEventListener("lostpointercapture",()=>{drag=undefined});
}

manualForm.elements.side.addEventListener("change",()=>{
  loadManualFoot();
  updateReferenceSize();
});
manualForm.addEventListener("input",event=>{
  if(event.target!==footLengthInput&&event.target!==footWidthInput)return;
  const side=manualForm.elements.side.value;
  manualEdits.set(side,{...manualEdits.get(side),[event.target.name]:event.target.value});
  updateReferenceSize();
});

function updateReferenceSize(){
  if(!$("reference-size-value")||!$("foot-length-eu")||!manualForm)return;
  const mode=$("capture-mode").value;
  const manualSize=referenceEuropeanSize(footLengthInput.valueAsNumber);
  $("foot-length-eu").textContent=manualSize?`欧码 ${manualSize}`:"";
  let readings;
  if(mode==="manual"){
    const side=manualForm.elements.side.value;
    const label=manualEdits.get(side)?.length!==undefined?"当前输入":hasRealFoot(side)?"已记录":"样本均值";
    readings=[[names[side]+label,footLengthInput.valueAsNumber]];
  }else{
    readings=["L","R"].flatMap(side=>{
      const foot=draft.feet[side];
      return foot?.metrics?.length?[[names[side]+(hasRealFoot(side)?"":"示例"),foot.metrics.length]]:[];
    });
    if(!readings.length)readings=[["左脚样本均值",meanFoot.L.length]];
  }
  const result=readings.map(([label,mm])=>{
    const size=referenceEuropeanSize(mm);
    if(!Number.isFinite(mm))return label+" · 等待输入足长";
    return `${label} ${mm} mm · ${size?size+" 码":"超出成人参考范围"}`;
  }).join("\n");
  const output=$("reference-size-value");
  if(output.textContent!==result)output.textContent=result;
}

function syncStudioFields(){
  for(const select of document.querySelectorAll("#design-panel select,#measure-panel select"))enhanceChoice(select)?.();
  loadManualFoot();
  updateReferenceSize();
}

[...document.querySelectorAll('input[type="number"]')]
  .filter(input=>/mm|毫米/i.test(input.closest("label")?.textContent??""))
  .forEach(enhanceDimension);
syncStudioFields();
window.addEventListener("hashchange",route);
route();
