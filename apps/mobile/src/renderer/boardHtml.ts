// Self-contained 2D canvas isometric WebView renderer & rigid-body physics engine
// ported verbatim from tile_block_reference.html, gameplay.html, rolling_physics.html,
// falling_physics.html, switches_bridges_physics.html, and split_cube_physics.html.
// Zero gameplay rule logic here: every outcome and event comes from packages/core.
// Note: avoid backticks and template interpolation inside String.raw.
export const BOARD_HTML = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<style>
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
  html,body{
    width:100%;height:100%;overflow:hidden;user-select:none;touch-action:none;
    background:
      radial-gradient(ellipse 68% 72% at 50% 48%, rgba(30, 44, 78, 0.34) 0%, transparent 64%),
      radial-gradient(ellipse 46% 52% at 78% 74%, rgba(236, 47, 107, 0.08) 0%, transparent 64%),
      linear-gradient(155deg, #080b13 0%, #101627 52%, #151c32 100%);
  }
  canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
</style>
</head>
<body>
<canvas id="cv"></canvas>
<script>
(function(){
  "use strict";

  function post(o){
    try{
      if(window.ReactNativeWebView&&window.ReactNativeWebView.postMessage){
        window.ReactNativeWebView.postMessage(JSON.stringify(o));
      }
    }catch(e){}
  }
  window.onerror=function(m){post({t:"error",msg:String(m)});};

  // ============================================================
  // SHARED COLOUR TOKENS & MATERIAL PALETTES
  // (Verbatim from tile_block_reference.html)
  // ============================================================
  var COLORS={
    stone:{
      top:[56,67,94],
      left:[37,45,66],
      right:[26,32,50],
      deep:[17,22,36],
      stroke:"rgba(255, 255, 255, 0.09)"
    },
    start:{
      top:[64,78,108],
      left:[42,52,76],
      right:[29,36,56],
      deep:[19,24,39],
      accent:"#e2ecff",
      accentSoft:"rgba(226, 236, 255, 0.24)",
      stroke:"rgba(226, 236, 255, 0.22)"
    },
    goalRim:{
      top:[92,34,62],
      left:[68,22,46],
      right:[48,14,34],
      deep:[30,8,22],
      lip:"#ff5c93",
      glow:"rgba(236, 47, 107, 0.28)",
      well:"#050810",
      stroke:"rgba(255, 132, 178, 0.34)"
    },
    glass:{
      top:"rgba(138, 214, 255, 0.26)",
      left:"rgba(92, 174, 232, 0.19)",
      right:"rgba(64, 134, 194, 0.15)",
      strokeFront:"rgba(195, 238, 255, 0.56)",
      strokeBack:"rgba(145, 210, 245, 0.20)",
      sheen:"rgba(220, 248, 255, 0.30)",
      etch:"rgba(215, 245, 255, 0.62)"
    },
    bridgeDeck:{
      top:[82,98,130],
      left:[58,71,98],
      right:[42,52,74],
      deep:[28,36,54],
      stroke:"rgba(220, 236, 255, 0.24)"
    },
    bridgeAnchor:{
      top:[54,65,90],
      left:[36,44,64],
      right:[25,31,48],
      deep:[16,20,32],
      gapFill:"rgba(5, 8, 16, 0.44)",
      stroke:"rgba(255, 255, 255, 0.14)"
    },
    splitter:{
      top:[66,52,92],
      left:[46,36,68],
      right:[32,24,50],
      deep:[22,16,36],
      accent:"#d29bff",
      accentBright:"#f1dbff",
      stroke:"rgba(210, 155, 255, 0.28)"
    },
    variants:{
      amber:{name:"Amber",hex:"#f4c462",wall:"#9e7730",bright:"#ffd98a",rgb:[244,196,98],soft:"rgba(244, 196, 98, 0.24)",symbol:"circle"},
      cyan:{name:"Cyan",hex:"#6fe3ff",wall:"#2a6f8a",bright:"#ccf5ff",rgb:[111,227,255],soft:"rgba(111, 227, 255, 0.24)",symbol:"diamond"},
      emerald:{name:"Emerald",hex:"#5ee6b8",wall:"#24785d",bright:"#b8fce4",rgb:[94,230,184],soft:"rgba(94, 230, 184, 0.24)",symbol:"triangle"}
    },
    shadow:"rgba(4, 7, 15, 0.38)",
    inlayDark:"#121826",
    blockActive:{
      deep:[111,13,46],
      right:[158,20,67],
      left:[236,47,107],
      top:[255,92,147],
      spec:[255,158,194],
      rim:"rgba(255, 236, 244, 0.70)",
      stroke:"rgba(255, 195, 218, 0.18)",
      ring:"rgba(255, 128, 174, 0.85)"
    },
    blockInactive:{
      deep:[56,14,38],
      right:[84,22,56],
      left:[124,36,82],
      top:[158,54,106],
      spec:[188,84,136],
      rim:"rgba(248, 196, 222, 0.28)",
      stroke:"rgba(232, 152, 192, 0.22)"
    }
  };

  var THICK={normal:0.28,glass:0.16,bridge:0.14};
  var CHANNEL_KEYS=["amber","cyan","emerald"];
  var BOX_FACES=[
    {idx:[4,7,6,5],name:"top"},
    {idx:[0,1,2,3],name:"bottom"},
    {idx:[0,4,5,1],name:"back"},
    {idx:[3,2,6,7],name:"front"},
    {idx:[0,3,7,4],name:"left"},
    {idx:[1,5,6,2],name:"right"}
  ];

  // ============================================================
  // PHYSICS CONSTANTS (Verbatim from previews + EXCESS_ENERGY = 16)
  // ============================================================
  var GRAVITY=72.0;
  var AIR_DAMPING=0.32;
  var RESTITUTION=0.11;
  var SLEEP_OMEGA=0.55;
  var EXCESS_ENERGY=16.0;
  var SUBSTEP_DT=1/480;
  var MU_STATIC=0.42;
  var EDGE_RESTITUTION=0.28;
  var GONE_Y=-9.0;

  var PLATE_K_PRESS=250.0;
  var PLATE_C_PRESS=13.0;
  var PLATE_K_RETURN=210.0;
  var PLATE_C_RETURN=10.5;
  var BRIDGE_ACCEL=10.5;
  var BRIDGE_DRAG=1.5;

  // Deterministic starfield matching tile_block_reference.html
  var STARS=[];
  var seed=88421;
  function rand(){
    seed=(seed*16807)%2147483647;
    return(seed-1)/2147483646;
  }
  for(var si=0;si<105;si++){
    STARS.push({
      u:rand(),
      v:rand(),
      radius:0.45+rand()*1.15,
      alpha:0.14+rand()*0.44,
      twinkleSpeed:0.35+rand()*1.0,
      phase:rand()*Math.PI*2
    });
  }

  var LIGHT_VEC=(function(){
    var v=[-0.40,0.84,0.36];
    var len=Math.hypot(v[0],v[1],v[2]);
    return[v[0]/len,v[1]/len,v[2]/len];
  })();

  var YAW=-0.66;
  var PITCH=0.64;

  var canvas=document.getElementById("cv");
  var ctx=canvas.getContext("2d");
  var viewW=844;
  var viewH=390;
  var dpr=1;

  var B=null;
  var frame=null;
  var finishActive=COLORS.blockActive;
  var finishInactive=COLORS.blockInactive;
  var cam={cx:422,cy:195,scale:54,originX:0,originZ:0};
  var customCam=null;
  var starsEnabled=true;

  // ============================================================
  // LIVE MOTION STATE (Driven strictly by packages/core payloads)
  // ============================================================
  var sim={
    phase:"Ready",      // "Ready" | "Rolling" | "Overhang" | "Freefall" | "Splitting" | "Joining" | "Swapping" | "Gone"
    desc:null,          // currently displayed resting desc
    lastSeq:-1,
    queue:[],           // queued { prevDesc, nextDesc, moveEvent }
    roll:null,          // active RK4 roll or overhang-tip simulation
    free:null,          // active 3D rigid-body freefall (block or active cube)
    freeCubeIdx:-1,     // -1 for full block, 0 or 1 for split cube freefall
    shards:[],          // shattered glass shards
    brokenGlass:{},     // "x,z" -> true
    bridges:[
      {pos:0,vel:0,target:0,moving:false,shudderAmp:0,shudderPhase:0},
      {pos:0,vel:0,target:0,moving:false,shudderAmp:0,shudderPhase:0},
      {pos:0,vel:0,target:0,moving:false,shudderAmp:0,shudderPhase:0}
    ],
    switches:{},        // "x,z" -> { dep, vel, engaged }
    splitAnim:null,     // physical hop + flight split animation
    joinAnim:null,      // physical slide + fuse join animation
    seamFlash:null,     // { axis, x, y, z, alpha }
    splitterPulse:0,
    swapAnim:null,      // { fromX, fromZ, toX, toZ, t, fromAct, toAct }
    cubeHighlight:[1,0],
    totalEdgeHits:0,
    activeSeq:-1,
    activeKind:null
  };

  function cloneDesc(d){
    if(!d)return null;
    if(d.mode==="block"){
      return{
        mode:"block",
        cells:d.cells.map(function(c){return[c[0],c[1]];}),
        open:d.open.slice()
      };
    }
    return{
      mode:"split",
      cells:[[d.cells[0][0],d.cells[0][1]],[d.cells[1][0],d.cells[1][1]]],
      act:d.act,
      open:d.open.slice()
    };
  }

  function makeProjector(cx,cy,scale,yaw,pitch,originX,originZ){
    var cosY=Math.cos(yaw),sinY=Math.sin(yaw);
    var cosP=Math.cos(pitch),sinP=Math.sin(pitch);
    var ox=originX||0,oz=originZ||0;
    return function project(x,y,z){
      var lx=x-ox;
      var lz=z-oz;
      var rx=lx*cosY-lz*sinY;
      var rz=lx*sinY+lz*cosY;
      var py=y*cosP-rz*sinP;
      var pz=y*sinP+rz*cosP;
      var persp=16/(16-pz*0.36);
      return{
        x:cx+rx*scale*persp,
        y:cy-py*scale*persp,
        depth:pz,
        horizDepth:rz*cosP,
        scale:scale*persp
      };
    };
  }

  function fitCamera(){
    if(customCam){
      cam={
        cx:customCam.cx,
        cy:customCam.cy,
        scale:customCam.scale,
        originX:customCam.originX||0,
        originZ:customCam.originZ||0
      };
      return;
    }
    if(!B)return;
    var W=B.W,H=B.H;
    var minX=W,maxX=0,minZ=H,maxZ=0,found=false;
    for(var y=0;y<H;y++){
      for(var x=0;x<W;x++){
        if(B.kind[y*W+x]){
          if(x<minX)minX=x;
          if(x+1>maxX)maxX=x+1;
          if(y<minZ)minZ=y;
          if(y+1>maxZ)maxZ=y+1;
          found=true;
        }
      }
    }
    if(!found){minX=0;maxX=W;minZ=0;maxZ=H;}
    var ox=(minX+maxX)*0.5;
    var oz=(minZ+maxZ)*0.5;

    var unitProj=makeProjector(0,0,1,YAW,PITCH,ox,oz);
    var bxMin=1e9,bxMax=-1e9,byMin=1e9,byMax=-1e9;
    for(var gz=minZ;gz<=maxZ;gz++){
      for(var gx=minX;gx<=maxX;gx++){
        var ys=[-0.28,0,2.0];
        for(var yi=0;yi<ys.length;yi++){
          var pt=unitProj(gx,ys[yi],gz);
          if(pt.x<bxMin)bxMin=pt.x;
          if(pt.x>bxMax)bxMax=pt.x;
          if(pt.y<byMin)byMin=pt.y;
          if(pt.y>byMax)byMax=pt.y;
        }
      }
    }
    var spanW=Math.max(0.5,bxMax-bxMin);
    var spanH=Math.max(0.5,byMax-byMin);
    var padX=Math.max(24,viewW*0.06);
    var padTop=Math.max(48,viewH*0.14);
    var padBot=Math.max(44,viewH*0.13);
    var availW=Math.max(120,viewW-padX*2);
    var availH=Math.max(120,viewH-padTop-padBot);
    var scale=Math.min(availW/spanW,availH/spanH,66);
    scale=Math.max(16,scale);

    var midX=(bxMin+bxMax)*0.5;
    var midY=(byMin+byMax)*0.5;
    cam={
      cx:viewW*0.5-midX*scale,
      cy:padTop+availH*0.5-midY*scale,
      scale:scale,
      originX:ox,
      originZ:oz
    };
  }

  var MAX_DPR=2;
  var starCanvas=document.createElement("canvas");
  var starCtx=starCanvas.getContext("2d");
  var boardCanvas=document.createElement("canvas");
  var boardCtx=boardCanvas.getContext("2d");
  var starCacheDirty=true;
  var boardCacheDirty=true;
  var boardMeta={swMap:{},spMap:{},tiles:[],project:null};

  function rebuildStarCache(){
    starCacheDirty=false;
    if(!starCtx||viewW<1||viewH<1)return;
    starCanvas.width=Math.round(viewW*dpr);
    starCanvas.height=Math.round(viewH*dpr);
    starCtx.setTransform(dpr,0,0,dpr,0,0);
    starCtx.clearRect(0,0,viewW,viewH);
    if(!starsEnabled)return;
    for(var i=0;i<STARS.length;i++){
      var st=STARS[i];
      var a=st.alpha*(0.65+0.35*Math.sin(st.phase));
      starCtx.fillStyle="rgba(218, 228, 255, "+a.toFixed(3)+")";
      starCtx.beginPath();
      starCtx.arc(st.u*viewW,st.v*viewH,st.radius,0,Math.PI*2);
      starCtx.fill();
    }
  }

  function rebuildBoardMeta(){
    var swMap={};
    var spMap={};
    var tiles=[];
    var project=makeProjector(cam.cx,cam.cy,cam.scale,YAW,PITCH,cam.originX,cam.originZ);
    if(B){
      if(B.switches){
        for(var si=0;si<B.switches.length;si++)swMap[B.switches[si].x+","+B.switches[si].y]=B.switches[si];
      }
      if(B.splitters){
        for(var spi=0;spi<B.splitters.length;spi++)spMap[B.splitters[spi].x+","+B.splitters[spi].y]=true;
      }
      var W=B.W,H=B.H;
      for(var gz=0;gz<H;gz++){
        for(var gx=0;gx<W;gx++){
          var idx=gz*W+gx;
          var k=B.kind[idx];
          if(!k)continue;
          var key=gx+","+gz;
          var tp=project(gx+0.5,-0.14,gz+0.5);
          tiles.push({
            x:gx,z:gz,idx:idx,k:k,key:key,
            bo:B.bridgeOf[idx],
            swInfo:swMap[key]||null,
            isSplitter:Boolean(spMap[key]),
            isGoal:idx===B.goal,
            isStart:idx===B.start,
            depth:tp.depth,
            horizDepth:tp.horizDepth
          });
        }
      }
      tiles.sort(function(a,b){return a.depth-b.depth;});
    }
    boardMeta={swMap:swMap,spMap:spMap,tiles:tiles,project:project};
    boardCacheDirty=true;
  }

  function getTileRenderInfo(tl){
    if(sim.brokenGlass[tl.key])return null;
    if(tl.bo>=0){
      var ch=CHANNEL_KEYS[tl.bo]||"amber";
      var br=sim.bridges[tl.bo];
      if(br.moving||br.shudderAmp>0.0008){
        return{animating:true,animBridge:{ch:ch,br:br},kind:null,extra:null};
      }
      return{animating:false,animBridge:null,kind:br.pos>=0.5?("bridge_"+ch):("bridge_closed_"+ch),extra:null};
    }
    if(tl.isGoal)return{animating:false,animBridge:null,kind:"goal",extra:null};
    if(tl.swInfo){
      var swCh=tl.swInfo.channel||CHANNEL_KEYS[tl.swInfo.bridge]||"amber";
      var swState=sim.switches[tl.key];
      var dep=swState?swState.dep:0;
      var swAnim=Boolean(swState&&(Math.abs(swState.dep-swState.target)>0.004||Math.abs(swState.vel)>0.004));
      return{animating:swAnim,animBridge:null,kind:tl.swInfo.type+"_"+swCh+"_"+(dep>0.55?"down":"up"),extra:{dep:dep}};
    }
    if(tl.isSplitter)return{animating:false,animBridge:null,kind:"splitter",extra:null};
    if(tl.k===2)return{animating:false,animBridge:null,kind:"glass",extra:null};
    if(tl.isStart)return{animating:false,animBridge:null,kind:"start",extra:null};
    return{animating:false,animBridge:null,kind:"normal",extra:null};
  }

  function rebuildBoardCache(){
    boardCacheDirty=false;
    if(!boardCtx||viewW<1||viewH<1)return;
    var bw=Math.round(viewW*dpr),bh=Math.round(viewH*dpr);
    if(boardCanvas.width!==bw||boardCanvas.height!==bh){
      boardCanvas.width=bw;
      boardCanvas.height=bh;
    }
    boardCtx.setTransform(dpr,0,0,dpr,0,0);
    boardCtx.clearRect(0,0,viewW,viewH);
    if(!B||!boardMeta.project)return;
    var prevCtx=ctx;
    ctx=boardCtx;
    var project=boardMeta.project;
    var tiles=boardMeta.tiles;
    for(var ti=0;ti<tiles.length;ti++){
      var tl=tiles[ti];
      var info=getTileRenderInfo(tl);
      if(!info||info.animating)continue;
      drawSingleTile(info.kind,tl.x,tl.z,project,info.extra);
    }
    ctx=prevCtx;
  }

  function resize(){
    dpr=Math.min(window.devicePixelRatio||1,MAX_DPR);
    viewW=Math.max(1,window.innerWidth);
    viewH=Math.max(1,window.innerHeight);
    canvas.width=Math.round(viewW*dpr);
    canvas.height=Math.round(viewH*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    fitCamera();
    starCacheDirty=true;
    rebuildBoardMeta();
  }

  function lerpRGB(c1,c2,t){
    var cl=Math.max(0,Math.min(1,t));
    return"rgb("+Math.round(c1[0]+(c2[0]-c1[0])*cl)+","+Math.round(c1[1]+(c2[1]-c1[1])*cl)+","+Math.round(c1[2]+(c2[2]-c1[2])*cl)+")";
  }

  function mixBlockPalette(palA,palB,t){
    var cl=Math.max(0,Math.min(1,t));
    if(cl>=0.999)return palA;
    if(cl<=0.001)return palB;
    function mixT(a,b){
      return[
        Math.round(b[0]+(a[0]-b[0])*cl),
        Math.round(b[1]+(a[1]-b[1])*cl),
        Math.round(b[2]+(a[2]-b[2])*cl)
      ];
    }
    return{
      deep:mixT(palA.deep,palB.deep),
      right:mixT(palA.right,palB.right),
      left:mixT(palA.left,palB.left),
      top:mixT(palA.top,palB.top),
      spec:mixT(palA.spec,palB.spec),
      rim:cl>0.5?palA.rim:palB.rim,
      stroke:cl>0.5?palA.stroke:palB.stroke,
      ring:palA.ring
    };
  }

  function getBoxCorners(x0,y0,z0,x1,y1,z1){
    return[
      [x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],
      [x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]
    ];
  }

  function drawPoly(pts,fill,stroke,lineWidth){
    ctx.beginPath();
    ctx.moveTo(pts[0].x,pts[0].y);
    for(var i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);
    ctx.closePath();
    if(fill){
      ctx.fillStyle=fill;
      ctx.fill();
    }
    if(stroke){
      ctx.strokeStyle=stroke;
      ctx.lineWidth=lineWidth||1;
      ctx.lineJoin="round";
      ctx.stroke();
    }
  }

  function shadeStoneFace(pal,nx,ny,nz){
    var L=LIGHT_VEC;
    var dot=Math.max(-1,Math.min(1,nx*L[0]+ny*L[1]+nz*L[2]));
    var lit=Math.max(0,Math.min(1,(dot+0.55)/1.40));
    if(lit<0.35)return lerpRGB(pal.deep,pal.right,lit/0.35);
    if(lit<0.72)return lerpRGB(pal.right,pal.left,(lit-0.35)/0.37);
    return lerpRGB(pal.left,pal.top,(lit-0.72)/0.28);
  }

  function shadeBlockRamp(pal,t){
    var cl=Math.max(0,Math.min(1,t));
    if(cl<0.35)return lerpRGB(pal.deep,pal.right,cl/0.35);
    if(cl<0.72)return lerpRGB(pal.right,pal.left,(cl-0.35)/0.37);
    if(cl<0.92)return lerpRGB(pal.left,pal.top,(cl-0.72)/0.20);
    return lerpRGB(pal.top,pal.spec,(cl-0.92)/0.08);
  }

  function drawBox(corners3D,project,opts){
    var palette=opts.palette;
    var isGlass=Boolean(opts.isGlass);
    var isBlock=Boolean(opts.isBlock);
    var p=[];
    var center=[0,0,0];
    for(var ci=0;ci<corners3D.length;ci++){
      var c=corners3D[ci];
      p.push(project(c[0],c[1],c[2]));
      center[0]+=c[0];center[1]+=c[1];center[2]+=c[2];
    }
    center[0]/=8;center[1]/=8;center[2]/=8;

    var prepared=[];
    for(var fi=0;fi<BOX_FACES.length;fi++){
      var f=BOX_FACES[fi];
      var pts=[p[f.idx[0]],p[f.idx[1]],p[f.idx[2]],p[f.idx[3]]];
      var depth=(pts[0].depth+pts[1].depth+pts[2].depth+pts[3].depth)*0.25;
      var avg=[0,0,0];
      for(var k=0;k<4;k++){
        var idx=f.idx[k];
        avg[0]+=corners3D[idx][0];
        avg[1]+=corners3D[idx][1];
        avg[2]+=corners3D[idx][2];
      }
      avg[0]*=0.25;avg[1]*=0.25;avg[2]*=0.25;
      var ax=pts[1].x-pts[0].x,ay=pts[1].y-pts[0].y;
      var bx=pts[2].x-pts[0].x,by=pts[2].y-pts[0].y;
      var frontFacing=(ax*by-ay*bx)<0;
      prepared.push({pts:pts,depth:depth,avg:avg,frontFacing:frontFacing,name:f.name});
    }
    prepared.sort(function(a,b){return a.depth-b.depth;});

    var L=LIGHT_VEC;
    for(var pi=0;pi<prepared.length;pi++){
      var face=prepared[pi];
      if(!isGlass&&!face.frontFacing)continue;

      var nx=face.avg[0]-center[0];
      var ny=face.avg[1]-center[1];
      var nz=face.avg[2]-center[2];
      var len=Math.hypot(nx,ny,nz)||1;
      nx/=len;ny/=len;nz/=len;

      var stroke=isGlass
        ?(face.frontFacing?palette.strokeFront:palette.strokeBack)
        :(palette.stroke||"rgba(255, 255, 255, 0.08)");
      var rimAlpha=0;
      if(isBlock){
        var dot=Math.max(-1,Math.min(1,nx*L[0]+ny*L[1]+nz*L[2]));
        var lit=Math.max(0,Math.min(1,(dot+0.55)/1.40));
        var litIdx=(lit*31+0.5)|0;
        if(!palette._grads)palette._grads=new Array(32);
        var uGrad=palette._grads[litIdx];
        if(!uGrad){
          var qLit=litIdx/31;
          uGrad=ctx.createLinearGradient(0,0,1,0);
          uGrad.addColorStop(0,shadeBlockRamp(palette,qLit+0.14));
          uGrad.addColorStop(0.45,shadeBlockRamp(palette,qLit));
          uGrad.addColorStop(1,shadeBlockRamp(palette,qLit-0.18));
          palette._grads[litIdx]=uGrad;
        }
        var fp0=face.pts[0],fp2=face.pts[2];
        var gdx=fp2.x-fp0.x,gdy=fp2.y-fp0.y;
        ctx.beginPath();
        ctx.moveTo(fp0.x,fp0.y);
        ctx.lineTo(face.pts[1].x,face.pts[1].y);
        ctx.lineTo(fp2.x,fp2.y);
        ctx.lineTo(face.pts[3].x,face.pts[3].y);
        ctx.closePath();
        ctx.save();
        ctx.transform(gdx,gdy,-gdy,gdx,fp0.x,fp0.y);
        ctx.fillStyle=uGrad;
        ctx.fill();
        ctx.restore();
        if(stroke){
          ctx.strokeStyle=stroke;
          ctx.lineWidth=0.9;
          ctx.lineJoin="round";
          ctx.stroke();
        }
        rimAlpha=Math.max(0,Math.min(1,(ny-0.65)/0.30));
      }else{
        var fill=isGlass
          ?(ny>0.65?palette.top:(nx*L[0]+nz*L[2]>0?palette.left:palette.right))
          :shadeStoneFace(palette,nx,ny,nz);
        drawPoly(face.pts,fill,stroke,0.85);
      }

      if(isGlass&&ny>0.65){
        if(!palette._sheenGrad){
          var sg=ctx.createLinearGradient(0,0,1,0);
          sg.addColorStop(0,"rgba(255,255,255,0)");
          sg.addColorStop(0.45,palette.sheen);
          sg.addColorStop(1,"rgba(255,255,255,0)");
          palette._sheenGrad=sg;
        }
        var sp0=face.pts[0],sp2=face.pts[2];
        var sdx=sp2.x-sp0.x,sdy=sp2.y-sp0.y;
        ctx.beginPath();
        ctx.moveTo(sp0.x,sp0.y);
        ctx.lineTo(face.pts[1].x,face.pts[1].y);
        ctx.lineTo(sp2.x,sp2.y);
        ctx.lineTo(face.pts[3].x,face.pts[3].y);
        ctx.closePath();
        ctx.save();
        ctx.transform(sdx,sdy,-sdy,sdx,sp0.x,sp0.y);
        ctx.fillStyle=palette._sheenGrad;
        ctx.fill();
        ctx.restore();
      }

      if(isBlock&&rimAlpha>0.04){
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(face.pts[0].x,face.pts[0].y);
        ctx.lineTo(face.pts[1].x,face.pts[1].y);
        ctx.lineTo(face.pts[2].x,face.pts[2].y);
        ctx.strokeStyle=palette.rim;
        ctx.lineWidth=1.25;
        ctx.lineCap="round";
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function projectRing(cx,cz,r,y,segs,project){
    var pts=[];
    for(var i=0;i<segs;i++){
      var a=(i/segs)*Math.PI*2;
      pts.push(project(cx+Math.cos(a)*r,y,cz+Math.sin(a)*r));
    }
    return pts;
  }

  function drawChannelSymbol(cx,cz,y,r,variant,project,lw,opts){
    var alpha=(opts&&opts.alpha!==undefined)?opts.alpha:1;
    var solidColor=opts&&opts.solidColor;
    var strokeColor=solidColor||variant.hex;
    var fillColor=solidColor?null:variant.soft;
    var coreColor=solidColor||variant.hex;
    ctx.save();
    if(alpha<1)ctx.globalAlpha=alpha;
    if(variant.symbol==="circle"){
      var pts=projectRing(cx,cz,r,y,16,project);
      drawPoly(pts,fillColor,strokeColor,lw);
      var dot=projectRing(cx,cz,r*0.42,y+0.004,12,project);
      drawPoly(dot,coreColor,null);
    }else if(variant.symbol==="diamond"){
      var dpts=[
        project(cx,y,cz-r*1.15),
        project(cx+r*1.15,y,cz),
        project(cx,y,cz+r*1.15),
        project(cx-r*1.15,y,cz)
      ];
      drawPoly(dpts,fillColor,strokeColor,lw);
      var dinner=[
        project(cx,y+0.004,cz-r*0.48),
        project(cx+r*0.48,y+0.004,cz),
        project(cx,y+0.004,cz+r*0.48),
        project(cx-r*0.48,y+0.004,cz)
      ];
      drawPoly(dinner,coreColor,null);
    }else{
      var tpts=[
        project(cx,y,cz-r*1.15),
        project(cx+r*1.1,y,cz+r*0.85),
        project(cx-r*1.1,y,cz+r*0.85)
      ];
      drawPoly(tpts,fillColor,strokeColor,lw);
      var tinner=[
        project(cx,y+0.004,cz-r*0.45),
        project(cx+r*0.48,y+0.004,cz+r*0.42),
        project(cx-r*0.48,y+0.004,cz+r*0.42)
      ];
      drawPoly(tinner,coreColor,null);
    }
    ctx.restore();
  }

  // Goal hole split into back & front rim passes for clipped shaft drop (falling_physics.html)
  function drawGoalHolePart(tx,tz,project,part){
    var gap=0.032;
    var x0=tx+gap,x1=tx+1-gap;
    var z0=tz+gap,z1=tz+1-gap;
    var cx=tx+0.5,cz=tz+0.5;
    var yTop=0.008;
    var t=0.17;
    var h=THICK.normal;

    if(part==="back"){
      var well=[
        project(x0+t,-h*0.6,z0+t),
        project(x1-t,-h*0.6,z0+t),
        project(x1-t,-h*0.6,z1-t),
        project(x0+t,-h*0.6,z1-t)
      ];
      drawPoly(well,COLORS.goalRim.well,null);
      var backBars=[
        getBoxCorners(x0,-h,z0,x1,0,z0+t),
        getBoxCorners(x1-t,-h,z0+t,x1,0,z1-t)
      ].map(function(c){
        var dd=0;
        for(var bi=0;bi<c.length;bi++)dd+=project(c[bi][0],c[bi][1],c[bi][2]).depth;
        return{c:c,d:dd/8};
      }).sort(function(a,b){return a.d-b.d;});
      for(var i=0;i<backBars.length;i++)drawBox(backBars[i].c,project,{palette:COLORS.goalRim});
      return;
    }

    if(part==="front"){
      var frontBars=[
        getBoxCorners(x0,-h,z0+t,x0+t,0,z1-t),
        getBoxCorners(x0,-h,z1-t,x1,0,z1)
      ].map(function(c){
        var dd=0;
        for(var bi=0;bi<c.length;bi++)dd+=project(c[bi][0],c[bi][1],c[bi][2]).depth;
        return{c:c,d:dd/8};
      }).sort(function(a,b){return a.d-b.d;});
      for(var j=0;j<frontBars.length;j++)drawBox(frontBars[j].c,project,{palette:COLORS.goalRim});
      var cProj=project(cx,yTop,cz);
      var lip=[
        project(x0+t,yTop,z0+t),
        project(x1-t,yTop,z0+t),
        project(x1-t,yTop,z1-t),
        project(x0+t,yTop,z1-t)
      ];
      drawPoly(lip,null,COLORS.goalRim.lip,Math.max(1.6,cProj.scale*0.036));
    }
  }

  // Animated bridge tile when bridge actuator is in motion (switches_bridges_physics.html)
  function drawAnimatedBridgeTile(tx,tz,vKey,br,project){
    var gap=0.032;
    var x0=tx+gap,x1=tx+1-gap;
    var z0=tz+gap,z1=tz+1-gap;
    var cx=tx+0.5,cz=tz+0.5;
    var yTop=0.008;
    var v=COLORS.variants[vKey]||COLORS.variants.amber;
    var cProj=project(cx,0,cz);
    var lw=Math.max(1.15,cProj.scale*0.024);

    if(br.pos<0.98){
      var gapQuad=[
        project(x0+0.17,-0.06,z0+0.08),
        project(x1-0.17,-0.06,z0+0.08),
        project(x1-0.17,-0.06,z1-0.08),
        project(x0+0.17,-0.06,z1-0.08)
      ];
      ctx.save();
      ctx.setLineDash([3.5,3.5]);
      drawPoly(gapQuad,COLORS.bridgeAnchor.gapFill,v.hex,lw*0.85);
      ctx.restore();
      drawChannelSymbol(cx,cz,-0.03,0.18,v,project,lw*0.9,{alpha:0.56*(1-br.pos)});
    }

    var ancW=0.16,hAnc=0.24;
    var anchors=[
      getBoxCorners(x0,-hAnc,z0,x0+ancW,0,z1),
      getBoxCorners(x1-ancW,-hAnc,z0,x1,0,z1)
    ].map(function(c){
      var dd=0;
      for(var i=0;i<c.length;i++)dd+=project(c[i][0],c[i][1],c[i][2]).depth;
      return{c:c,d:dd/8};
    }).sort(function(a,b){return a.d-b.d;});

    var shudderY=br.shudderAmp*Math.sin(br.shudderPhase);
    var deckLen=Math.max(0,br.pos*(x1-x0));
    var deckX0=x0;
    var deckX1=x0+deckLen;
    var deckYTop=-(1-br.pos)*0.12+shudderY;

    drawBox(anchors[0].c,project,{palette:COLORS.bridgeAnchor});
    if(deckLen>0.06){
      drawBox(getBoxCorners(deckX0,deckYTop-THICK.bridge,z0,deckX1,deckYTop,z1),project,{palette:COLORS.bridgeDeck});
      if(br.pos>0.35){
        var deckCx=(deckX0+deckX1)*0.5;
        drawChannelSymbol(deckCx,cz,deckYTop+yTop+0.004,0.20*Math.min(1,br.pos),v,project,lw);
      }
    }
    drawBox(anchors[1].c,project,{palette:COLORS.bridgeAnchor});
  }

  function drawSingleTile(kind,tx,tz,project,extra){
    var gap=0.032;
    var x0=tx+gap,x1=tx+1-gap;
    var z0=tz+gap,z1=tz+1-gap;
    var cx=tx+0.5,cz=tz+0.5;
    var yTop=0.008;

    // 1. NORMAL STONE TILE
    if(kind==="normal"){
      drawBox(getBoxCorners(x0,-THICK.normal,z0,x1,0,z1),project,{palette:COLORS.stone});
      return;
    }

    // 2. START TILE
    if(kind==="start"){
      drawBox(getBoxCorners(x0,-THICK.normal,z0,x1,0,z1),project,{palette:COLORS.start});
      var m=0.16,arm=0.21;
      var corners=[
        [[tx+m,tz+m+arm],[tx+m,tz+m],[tx+m+arm,tz+m]],
        [[tx+1-m-arm,tz+m],[tx+1-m,tz+m],[tx+1-m,tz+m+arm]],
        [[tx+1-m,tz+1-m-arm],[tx+1-m,tz+1-m],[tx+1-m-arm,tz+1-m]],
        [[tx+m+arm,tz+1-m],[tx+m,tz+1-m],[tx+m,tz+1-m-arm]]
      ];
      ctx.save();
      ctx.strokeStyle=COLORS.start.accent;
      ctx.lineWidth=Math.max(1.3,project(cx,0,cz).scale*0.034);
      ctx.lineCap="round";
      ctx.lineJoin="round";
      for(var ci=0;ci<corners.length;ci++){
        var br=corners[ci];
        var p0=project(br[0][0],yTop,br[0][1]);
        var p1=project(br[1][0],yTop,br[1][1]);
        var p2=project(br[2][0],yTop,br[2][1]);
        ctx.beginPath();
        ctx.moveTo(p0.x,p0.y);ctx.lineTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);
        ctx.stroke();
      }
      var d=0.14;
      drawPoly([
        project(cx,yTop,cz-d),
        project(cx+d,yTop,cz),
        project(cx,yTop,cz+d),
        project(cx-d,yTop,cz)
      ],COLORS.start.accentSoft,COLORS.start.accent,Math.max(1.1,project(cx,0,cz).scale*0.024));
      ctx.restore();
      return;
    }

    // 3. GOAL HOLE TILE
    if(kind==="goal"){
      var t=0.17;
      var h=THICK.normal;
      var well=[
        project(x0+t,-h*0.6,z0+t),
        project(x1-t,-h*0.6,z0+t),
        project(x1-t,-h*0.6,z1-t),
        project(x0+t,-h*0.6,z1-t)
      ];
      drawPoly(well,COLORS.goalRim.well,null);

      var rawBars=[
        getBoxCorners(x0,-h,z0,x1,0,z0+t),
        getBoxCorners(x0,-h,z0+t,x0+t,0,z1-t),
        getBoxCorners(x1-t,-h,z0+t,x1,0,z1-t),
        getBoxCorners(x0,-h,z1-t,x1,0,z1)
      ];
      var bars=rawBars.map(function(c){
        var dd=0;
        for(var bi=0;bi<c.length;bi++)dd+=project(c[bi][0],c[bi][1],c[bi][2]).depth;
        return{c:c,d:dd/8};
      }).sort(function(a,b){return a.d-b.d;});

      for(var bj=0;bj<bars.length;bj++){
        drawBox(bars[bj].c,project,{palette:COLORS.goalRim});
      }

      var cProj=project(cx,yTop,cz);
      var halo=ctx.createRadialGradient(cProj.x,cProj.y,1,cProj.x,cProj.y,cProj.scale*0.52);
      halo.addColorStop(0,COLORS.goalRim.glow);
      halo.addColorStop(1,"rgba(236, 47, 107, 0)");
      ctx.fillStyle=halo;
      ctx.beginPath();
      ctx.arc(cProj.x,cProj.y,cProj.scale*0.52,0,Math.PI*2);
      ctx.fill();

      var lip=[
        project(x0+t,yTop,z0+t),
        project(x1-t,yTop,z0+t),
        project(x1-t,yTop,z1-t),
        project(x0+t,yTop,z1-t)
      ];
      drawPoly(lip,null,COLORS.goalRim.lip,Math.max(1.6,cProj.scale*0.036));
      return;
    }

    // 4. FRAGILE GLASS TILE
    if(kind==="glass"){
      drawBox(getBoxCorners(x0,-THICK.glass,z0,x1,0,z1),project,{palette:COLORS.glass,isGlass:true});
      ctx.save();
      ctx.strokeStyle=COLORS.glass.etch;
      ctx.lineWidth=Math.max(1.0,project(cx,0,cz).scale*0.022);
      var l1a=project(tx+0.18,yTop,tz+0.34);
      var l1b=project(tx+0.36,yTop,tz+0.16);
      var l2a=project(tx+0.62,yTop,tz+0.84);
      var l2b=project(tx+0.84,yTop,tz+0.62);
      var l3a=project(tx+0.28,yTop,tz+0.72);
      var l3b=project(tx+0.72,yTop,tz+0.28);
      ctx.beginPath();
      ctx.moveTo(l1a.x,l1a.y);ctx.lineTo(l1b.x,l1b.y);
      ctx.moveTo(l2a.x,l2a.y);ctx.lineTo(l2b.x,l2b.y);
      ctx.stroke();
      ctx.strokeStyle="rgba(215, 245, 255, 0.34)";
      ctx.beginPath();
      ctx.moveTo(l3a.x,l3a.y);ctx.lineTo(l3b.x,l3b.y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 5a. BRIDGE CLOSED (GAP)
    if(kind.indexOf("bridge_closed")===0){
      var vKey=kind.slice(-4)==="cyan"?"cyan":kind.slice(-7)==="emerald"?"emerald":"amber";
      var variant=COLORS.variants[vKey];
      var bcProj=project(cx,0,cz);
      var blw=Math.max(1.15,bcProj.scale*0.024);

      var gapQuad=[
        project(x0+0.17,-0.06,z0+0.08),
        project(x1-0.17,-0.06,z0+0.08),
        project(x1-0.17,-0.06,z1-0.08),
        project(x0+0.17,-0.06,z1-0.08)
      ];
      ctx.save();
      ctx.setLineDash([3.5,3.5]);
      drawPoly(gapQuad,COLORS.bridgeAnchor.gapFill,variant.hex,blw*0.85);
      ctx.restore();

      drawChannelSymbol(cx,cz,-0.03,0.18,variant,project,blw*0.95,{alpha:0.56});

      var ancW=0.16;
      var hAnc=0.24;
      var rawBlocks=[
        getBoxCorners(x0,-hAnc,z0,x0+ancW,0,z1),
        getBoxCorners(x1-ancW,-hAnc,z0,x1,0,z1),
        getBoxCorners(x0+ancW,-0.14,tz+0.34,x0+ancW+0.08,-0.02,tz+0.66),
        getBoxCorners(x1-ancW-0.08,-0.14,tz+0.34,x1-ancW,-0.02,tz+0.66)
      ];
      var blocks=rawBlocks.map(function(c){
        var dd=0;
        for(var bi=0;bi<c.length;bi++)dd+=project(c[bi][0],c[bi][1],c[bi][2]).depth;
        return{c:c,d:dd/8};
      }).sort(function(a,b){return a.d-b.d;});

      for(var bk=0;bk<blocks.length;bk++){
        drawBox(blocks[bk].c,project,{palette:COLORS.bridgeAnchor});
      }

      var pxs=[x0+ancW*0.5,x1-ancW*0.5];
      for(var pi=0;pi<pxs.length;pi++){
        var pA=project(pxs[pi],yTop,tz+0.22);
        var pB=project(pxs[pi],yTop,tz+0.78);
        ctx.save();
        ctx.strokeStyle=variant.hex;
        ctx.lineWidth=Math.max(1.4,blw);
        ctx.lineCap="round";
        ctx.beginPath();ctx.moveTo(pA.x,pA.y);ctx.lineTo(pB.x,pB.y);ctx.stroke();
        ctx.restore();
      }
      return;
    }

    // 5b & 6. BRIDGE OPEN (AMBER / CYAN / EMERALD)
    if(kind==="bridge_amber"||kind==="bridge_cyan"||kind==="bridge_emerald"){
      var ovKey=kind==="bridge_amber"?"amber":kind==="bridge_cyan"?"cyan":"emerald";
      var ovariant=COLORS.variants[ovKey];
      drawBox(getBoxCorners(x0,-THICK.bridge,z0,x1,0,z1),project,{palette:COLORS.bridgeDeck});

      var ocProj=project(cx,0,cz);
      var olw=Math.max(1.2,ocProj.scale*0.026);
      ctx.save();
      ctx.strokeStyle=ovariant.hex;
      ctx.lineWidth=olw;

      if(ovKey==="amber"){
        var fxs=[0.18,0.82];
        for(var fi=0;fi<fxs.length;fi++){
          var a1=project(tx+fxs[fi],yTop,tz+0.12);
          var b1=project(tx+fxs[fi],yTop,tz+0.88);
          ctx.beginPath();ctx.moveTo(a1.x,a1.y);ctx.lineTo(b1.x,b1.y);ctx.stroke();
        }
      }else if(ovKey==="cyan"){
        var fzs=[0.20,0.80];
        for(var fj=0;fj<fzs.length;fj++){
          var a2=project(tx+0.14,yTop,tz+fzs[fj]);
          var b2=project(tx+0.86,yTop,tz+fzs[fj]);
          ctx.beginPath();ctx.moveTo(a2.x,a2.y);ctx.lineTo(b2.x,b2.y);ctx.stroke();
        }
      }else{
        var g1a=project(tx+0.14,yTop,tz+0.34),g1b=project(tx+0.34,yTop,tz+0.14);
        var g2a=project(tx+0.66,yTop,tz+0.14),g2b=project(tx+0.86,yTop,tz+0.34);
        var g3a=project(tx+0.14,yTop,tz+0.66),g3b=project(tx+0.34,yTop,tz+0.86);
        var g4a=project(tx+0.66,yTop,tz+0.86),g4b=project(tx+0.86,yTop,tz+0.66);
        ctx.beginPath();
        ctx.moveTo(g1a.x,g1a.y);ctx.lineTo(g1b.x,g1b.y);
        ctx.moveTo(g2a.x,g2a.y);ctx.lineTo(g2b.x,g2b.y);
        ctx.moveTo(g3a.x,g3a.y);ctx.lineTo(g3b.x,g3b.y);
        ctx.moveTo(g4a.x,g4a.y);ctx.lineTo(g4b.x,g4b.y);
        ctx.stroke();
      }
      ctx.restore();

      drawChannelSymbol(cx,cz,yTop+0.004,0.20,ovariant,project,olw);
      return;
    }

    // 7. SOFT SWITCHES (3 channels x continuous dep 0..1)
    if(kind.indexOf("soft_")===0){
      var sparts=kind.split("_");
      var sv=COLORS.variants[sparts[1]]||COLORS.variants.amber;
      var sDep=(extra&&extra.dep!==undefined)?extra.dep:(sparts[2]==="down"?1:0);
      var spressed=sDep>0.55;
      drawBox(getBoxCorners(x0,-THICK.normal,z0,x1,0,z1),project,{palette:COLORS.stone});
      var scProj=project(cx,0,cz);
      var slw=Math.max(1.2,scProj.scale*0.026);

      var outer=projectRing(cx,cz,0.34,yTop,20,project);
      drawPoly(outer,spressed?sv.soft:"rgba(14, 20, 34, 0.60)",sv.hex,slw);

      var btnH=Math.max(0.012,0.075-(0.075-0.012)*Math.max(0,Math.min(1.1,sDep)));
      var rBtn=0.24;
      if(btnH>0.015){
        var baseR=projectRing(cx,cz,rBtn,yTop,16,project);
        var topR=projectRing(cx,cz,rBtn,btnH,16,project);
        for(var ri=0;ri<16;ri++){
          var nri=(ri+1)%16;
          drawPoly([baseR[ri],baseR[nri],topR[nri],topR[ri]],sv.wall,null);
        }
      }
      var cap=projectRing(cx,cz,rBtn,btnH,18,project);
      drawPoly(cap,spressed?sv.bright:sv.hex,"rgba(255, 255, 255, 0.55)",0.9);

      drawChannelSymbol(cx,cz,btnH+0.006,0.125,sv,project,Math.max(1.1,slw*0.85),{solidColor:COLORS.inlayDark});
      return;
    }

    // 8. HEAVY SWITCHES (3 channels x continuous dep 0..1)
    if(kind.indexOf("heavy_")===0){
      var hparts=kind.split("_");
      var hv=COLORS.variants[hparts[1]]||COLORS.variants.cyan;
      var hDep=(extra&&extra.dep!==undefined)?extra.dep:(hparts[2]==="down"?1:0);
      var hpressed=hDep>0.55;
      drawBox(getBoxCorners(x0,-THICK.normal,z0,x1,0,z1),project,{palette:COLORS.stone});
      var hcProj=project(cx,0,cz);
      var hlw=Math.max(1.2,hcProj.scale*0.026);

      var hm=0.14;
      drawPoly([
        project(tx+hm,yTop,tz+hm),
        project(tx+1-hm,yTop,tz+hm),
        project(tx+1-hm,yTop,tz+1-hm),
        project(tx+hm,yTop,tz+1-hm)
      ],hpressed?hv.soft:"rgba(12, 18, 32, 0.64)",hv.hex,hlw);

      var hPlate=Math.max(0.014,0.085-(0.085-0.014)*Math.max(0,Math.min(1.1,hDep)));
      var harm=0.28,hthick=0.088;
      function xBarQuads(dirSign){
        var dx=harm,dz=harm*dirSign;
        var px=-hthick*dirSign,pz=hthick;
        return{
          topPts:[
            project(cx-dx+px,hPlate,cz-dz+pz),
            project(cx+dx+px,hPlate,cz+dz+pz),
            project(cx+dx-px,hPlate,cz+dz-pz),
            project(cx-dx-px,hPlate,cz-dz-pz)
          ],
          botPts:[
            project(cx-dx+px,yTop,cz-dz+pz),
            project(cx+dx+px,yTop,cz+dz+pz),
            project(cx+dx-px,yTop,cz+dz-pz),
            project(cx-dx-px,yTop,cz-dz-pz)
          ]
        };
      }
      var barA=xBarQuads(1);
      var barB=xBarQuads(-1);
      if(hPlate>0.017){
        var hbars=[barA,barB];
        for(var hbi=0;hbi<hbars.length;hbi++){
          var bar=hbars[hbi];
          for(var qi=0;qi<4;qi++){
            var nqi=(qi+1)%4;
            drawPoly([bar.botPts[qi],bar.botPts[nqi],bar.topPts[nqi],bar.topPts[qi]],hv.wall,null);
          }
        }
      }
      var fillCol=hpressed?hv.bright:hv.hex;
      drawPoly(barA.topPts,fillCol,null);
      drawPoly(barB.topPts,fillCol,null);

      drawChannelSymbol(cx,cz,hPlate+0.006,0.115,hv,project,Math.max(1.05,hlw*0.8),{solidColor:COLORS.inlayDark});
      return;
    }

    // 9. SPLITTER TILE
    if(kind==="splitter"){
      drawBox(getBoxCorners(x0,-THICK.normal,z0,x1,0,z1),project,{palette:COLORS.splitter});
      var spProj=project(cx,0,cz);
      var splw=Math.max(1.3,spProj.scale*0.028);
      var offs=[-0.20,0.20];
      for(var oi=0;oi<offs.length;oi++){
        var r=0.14;
        var px=cx+offs[oi],pz=cz+offs[oi];
        drawPoly([
          project(px-r,yTop+0.01,pz-r),
          project(px+r,yTop+0.01,pz-r),
          project(px+r,yTop+0.01,pz+r),
          project(px-r,yTop+0.01,pz+r)
        ],"rgba(210, 155, 255, 0.30)",COLORS.splitter.accentBright,splw);
      }
      var s1=project(cx-0.16,yTop+0.012,cz+0.16);
      var s2=project(cx+0.16,yTop+0.012,cz-0.16);
      ctx.save();
      ctx.strokeStyle=COLORS.splitter.accentBright;
      ctx.lineWidth=splw*1.15;
      ctx.lineCap="round";
      ctx.beginPath();
      ctx.moveTo(s1.x,s1.y);ctx.lineTo(s2.x,s2.y);
      ctx.stroke();
      if(sim.splitterPulse>0){
        var pr=0.22+sim.splitterPulse*0.55;
        var ring=projectRing(cx,cz,pr,yTop+0.02,20,project);
        ctx.globalAlpha=Math.max(0,1-sim.splitterPulse);
        drawPoly(ring,null,COLORS.splitter.accentBright,2.0);
      }
      ctx.restore();
    }
  }

  function drawBlockOnTiles(x0,y0,z0,x1,y1,z1,project,opts){
    var active=opts.active!==false;
    var showRing=Boolean(opts.showRing);
    var pal=opts.palette||(active?finishActive:finishInactive);

    var sh=[
      project(x0+0.03,0.005,z0+0.03),
      project(x1+0.06,0.005,z0+0.03),
      project(x1+0.06,0.005,z1+0.06),
      project(x0+0.03,0.005,z1+0.06)
    ];
    drawPoly(sh,COLORS.shadow,null);

    if(showRing&&active){
      var m=0.07;
      var ring=[
        project(x0-m,0.012,z0-m),
        project(x1+m,0.012,z0-m),
        project(x1+m,0.012,z1+m),
        project(x0-m,0.012,z1+m)
      ];
      drawPoly(ring,"rgba(255, 92, 147, 0.14)",pal.ring||COLORS.blockActive.ring,1.8);
    }

    drawBox(getBoxCorners(x0,y0,z0,x1,y1,z1),project,{palette:pal,isBlock:true});
  }

  function drawHintOverlay(pts,project){
    if(!pts||pts.length<2)return;
    ctx.save();
    ctx.strokeStyle="#f4c462";
    ctx.lineWidth=2.6;
    ctx.setLineDash([6,5]);
    ctx.lineCap="round";
    ctx.lineJoin="round";
    ctx.beginPath();
    for(var i=0;i<pts.length;i++){
      var q=project(pts[i][0],0.04,pts[i][1]);
      if(i===0)ctx.moveTo(q.x,q.y);
      else ctx.lineTo(q.x,q.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    for(var j=1;j<pts.length;j++){
      var qn=project(pts[j][0],0.04,pts[j][1]);
      ctx.fillStyle="#f4c462";
      ctx.beginPath();
      ctx.arc(qn.x,qn.y,8.5,0,Math.PI*2);
      ctx.fill();
      ctx.fillStyle="#121826";
      ctx.font="700 10.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.textAlign="center";
      ctx.textBaseline="middle";
      ctx.fillText(String(j),qn.x,qn.y+0.5);
    }
    ctx.restore();
  }

  // ============================================================
  // RIGID-BODY RK4 ROLL, OVERHANG, FREEFALL, GLASS, BRIDGES, SPLIT/JOIN
  // ============================================================
  function moveCharToDir(mv){
    if(mv==="R")return"right";
    if(mv==="L")return"left";
    if(mv==="D")return"down";
    return"up";
  }

  function descToBlockOri(desc){
    if(desc.cells.length===1)return{ori:"standing",x:desc.cells[0][0],z:desc.cells[0][1]};
    var a=desc.cells[0],b=desc.cells[1];
    if(a[1]===b[1])return{ori:"lyingX",x:Math.min(a[0],b[0]),z:a[1]};
    return{ori:"lyingY",x:a[0],z:Math.min(a[1],b[1])};
  }

  function getBlockBounds(ori,gx,gz){
    if(ori==="standing")return{x0:gx,x1:gx+1,y0:0,y1:2,z0:gz,z1:gz+1};
    if(ori==="lyingX")return{x0:gx,x1:gx+2,y0:0,y1:1,z0:gz,z1:gz+1};
    return{x0:gx,x1:gx+1,y0:0,y1:1,z0:gz,z1:gz+2};
  }

  function getBlockCells(ori,gx,gz){
    if(ori==="standing")return[[gx,gz]];
    if(ori==="lyingX")return[[gx,gz],[gx+1,gz]];
    return[[gx,gz],[gx,gz+1]];
  }

  function computeGeoNextBlock(ori,gx,gz,dir){
    if(ori==="standing"){
      if(dir==="right")return{ori:"lyingX",x:gx+1,z:gz};
      if(dir==="left")return{ori:"lyingX",x:gx-2,z:gz};
      if(dir==="down")return{ori:"lyingY",x:gx,z:gz+1};
      return{ori:"lyingY",x:gx,z:gz-2};
    }
    if(ori==="lyingX"){
      if(dir==="right")return{ori:"standing",x:gx+2,z:gz};
      if(dir==="left")return{ori:"standing",x:gx-1,z:gz};
      if(dir==="down")return{ori:"lyingX",x:gx,z:gz+1};
      return{ori:"lyingX",x:gx,z:gz-1};
    }
    if(dir==="right")return{ori:"lyingY",x:gx+1,z:gz};
    if(dir==="left")return{ori:"lyingY",x:gx-1,z:gz};
    if(dir==="down")return{ori:"standing",x:gx,z:gz+2};
    return{ori:"standing",x:gx,z:gz-1};
  }

  function isTileWalkableInMask(gx,gz,openArr){
    if(!B)return false;
    if(gx<0||gz<0||gx>=B.W||gz>=B.H)return false;
    var idx=gz*B.W+gx;
    if(!B.kind[idx])return false;
    if(sim.brokenGlass[gx+","+gz])return false;
    var bo=B.bridgeOf[idx];
    if(bo<0)return true;
    for(var i=0;i<openArr.length;i++)if(openArr[i]===bo)return true;
    return false;
  }

  function createRollSim(bounds,dir,landing,meta){
    var axis=(dir==="left"||dir==="right")?"x":"z";
    var sign=(dir==="right"||dir==="down")?1:-1;
    var Lroll=axis==="x"?(bounds.x1-bounds.x0):(bounds.z1-bounds.z0);
    var H=bounds.y1-bounds.y0;
    var a=Lroll*0.5;
    var h=H*0.5;
    var R=Math.hypot(a,h);
    var Icm=(Lroll*Lroll+H*H)/12;
    var Ip=(Lroll*Lroll+H*H)/3;
    var thetaCrit=Math.atan2(a,h);
    var omegaMin=Math.sqrt((2*GRAVITY*(R-h))/Ip);
    var omega0=Math.sqrt(omegaMin*omegaMin+(2*EXCESS_ENERGY)/Ip);

    var pivotCoord=axis==="x"?(sign>0?bounds.x1:bounds.x0):(sign>0?bounds.z1:bounds.z0);
    var startCorners=getBoxCorners(bounds.x0,bounds.y0,bounds.z0,bounds.x1,bounds.y1,bounds.z1);
    var startCom=[(bounds.x0+bounds.x1)*0.5,(bounds.y0+bounds.y1)*0.5,(bounds.z0+bounds.z1)*0.5];

    return{
      mode:"roll",
      dir:dir,
      axis:axis,
      sign:sign,
      a:a,h:h,R:R,Icm:Icm,Ip:Ip,
      thetaCrit:thetaCrit,
      pivotCoord:pivotCoord,
      startCorners:startCorners,
      startCom:startCom,
      theta:0,
      omega:omega0,
      elapsed:0,
      contactTime:-1,
      settledOnce:false,
      done:false,
      landing:landing,
      meta:meta||{}
    };
  }

  function createOverhangTipSim(ori,gx,gz,hangDir,carryOmega,meta){
    var b=getBlockBounds(ori,gx,gz);
    var axis=(hangDir==="left"||hangDir==="right")?"x":"z";
    var sign=(hangDir==="right"||hangDir==="down")?1:-1;
    var Lroll=axis==="x"?(b.x1-b.x0):(b.z1-b.z0);
    var H=b.y1-b.y0;
    // Pivot sits at the island edge (midline of the 2-tile lying block!) -> a = 0, CoM right over edge
    var pivotCoord=axis==="x"?(b.x0+1):(b.z0+1);
    var a=0.0;
    var h=H*0.5;
    var Icm=(Lroll*Lroll+H*H)/12;
    var Ip=Icm+a*a+h*h;
    var startCorners=getBoxCorners(b.x0,b.y0,b.z0,b.x1,b.y1,b.z1);
    var startCom=[(b.x0+b.x1)*0.5,(b.y0+b.y1)*0.5,(b.z0+b.z1)*0.5];

    return{
      mode:"overhang-tip",
      dir:hangDir,
      axis:axis,
      sign:sign,
      a:a,h:h,R:h,Icm:Icm,Ip:Ip,
      thetaCrit:0,
      pivotCoord:pivotCoord,
      startCorners:startCorners,
      startCom:startCom,
      theta:0,
      omega:Math.max(1.4,carryOmega),
      elapsed:0,
      contactTime:-1,
      settledOnce:false,
      done:false,
      landing:{kind:"void"},
      meta:meta||{}
    };
  }

  function transformRollPoint(r,pt){
    var c=Math.cos(r.theta),s=Math.sin(r.theta);
    var x=pt[0],y=pt[1],z=pt[2];
    if(r.axis==="x"){
      var u=(x-r.pivotCoord)*r.sign;
      return[r.pivotCoord+(u*c+y*s)*r.sign,-u*s+y*c,z];
    }else{
      var uz=(z-r.pivotCoord)*r.sign;
      return[x,-uz*s+y*c,r.pivotCoord+(uz*c+y*s)*r.sign];
    }
  }

  function getPivotComVelocity(r){
    var c=Math.cos(r.theta),s=Math.sin(r.theta);
    var du=(r.a*s+r.h*c)*r.omega;
    var dy=(r.a*c-r.h*s)*r.omega;
    if(r.axis==="x")return[du*r.sign,dy,0];
    return[0,dy,du*r.sign];
  }

  function angularAccel(r,theta,omega){
    var uCm=-r.a*Math.cos(theta)+r.h*Math.sin(theta);
    return(GRAVITY*uCm-AIR_DAMPING*omega)/r.Ip;
  }

  function launchFreefallFromPivot(r,isHoleDrop,holeCenter){
    var cmPos=transformRollPoint(r,r.startCom);
    var cmVel=isHoleDrop?[0,Math.min(-1.2,getPivotComVelocity(r)[1]),0]:getPivotComVelocity(r);
    var localCorners=r.startCorners.map(function(pt){
      return[pt[0]-r.startCom[0],pt[1]-r.startCom[1],pt[2]-r.startCom[2]];
    });
    sim.free={
      axis:r.axis,
      sign:r.sign,
      Icm:r.Icm,
      pos:isHoleDrop?[holeCenter[0],cmPos[1],holeCenter[1]]:cmPos,
      vel:cmVel,
      theta:isHoleDrop?Math.PI*0.5:r.theta,
      omega:isHoleDrop?0:r.omega,
      localCorners:localCorners,
      isHoleDrop:Boolean(isHoleDrop),
      holeCell:isHoleDrop?[Math.floor(holeCenter[0]),Math.floor(holeCenter[1])]:null,
      edgeHits:0
    };
    sim.freeCubeIdx=(r.meta&&r.meta.cubeIdx!==undefined)?r.meta.cubeIdx:-1;
    sim.roll=null;
    sim.phase="Freefall";
  }

  function shatterGlassTile(gx,gz,impactSpeed){
    sim.brokenGlass[gx+","+gz]=true;boardCacheDirty=true;
    var shardPolys=[
      [[0.04,0.04],[0.52,0.04],[0.46,0.44],[0.04,0.48]],
      [[0.52,0.04],[0.96,0.04],[0.96,0.42],[0.54,0.46]],
      [[0.04,0.48],[0.46,0.44],[0.42,0.96],[0.04,0.96]],
      [[0.46,0.44],[0.54,0.46],[0.96,0.42],[0.96,0.72],[0.56,0.70]],
      [[0.42,0.96],[0.46,0.44],[0.56,0.70],[0.68,0.96]],
      [[0.56,0.70],[0.96,0.72],[0.96,0.96],[0.68,0.96]],
      [[0.36,0.34],[0.64,0.36],[0.58,0.62],[0.38,0.58]]
    ];
    var baseDown=-Math.max(2.2,impactSpeed*0.45);
    for(var i=0;i<shardPolys.length;i++){
      var poly=shardPolys[i];
      var mx=0,mz=0;
      for(var j=0;j<poly.length;j++){mx+=poly[j][0];mz+=poly[j][1];}
      mx/=poly.length;mz/=poly.length;
      var localPts=poly.map(function(pt){return[pt[0]-mx,0,pt[1]-mz];});
      var dx=mx-0.5,dz=mz-0.5;
      var radial=2.6+(i%3)*0.95;
      sim.shards.push({
        pos:[gx+mx,-0.06,gz+mz],
        vel:[dx*radial,baseDown-1.2-(i%4)*0.7,dz*radial],
        rx:0,rz:0,
        wx:(dz>=0?1:-1)*(3.2+i*0.75),
        wz:(dx>=0?-1:1)*(2.8+(i%3)*1.1),
        localPts:localPts
      });
    }
  }

  function syncBridgesFromOpen(openArr,instant){
    var openSet={};
    for(var i=0;i<openArr.length;i++)openSet[openArr[i]]=true;
    for(var b=0;b<3;b++){
      var target=openSet[b]?1.0:0.0;
      var br=sim.bridges[b];
      if(instant){
        br.pos=target;br.vel=0;br.target=target;br.moving=false;br.shudderAmp=0;boardCacheDirty=true;br.shudderPhase=0;
      }else if(br.target!==target){
        br.target=target;
        br.moving=true;
      }
    }
  }

  function syncSwitchesFromDesc(desc,instant){
    if(!B||!B.switches)return;
    var occAll={},occStand={};
    if(desc&&desc.cells){
      for(var i=0;i<desc.cells.length;i++)occAll[desc.cells[i][0]+","+desc.cells[i][1]]=true;
      if(desc.mode==="block"&&desc.cells.length===1)occStand[desc.cells[0][0]+","+desc.cells[0][1]]=true;
    }
    for(var j=0;j<B.switches.length;j++){
      var sw=B.switches[j];
      var key=sw.x+","+sw.y;
      var engaged=sw.type==="heavy"?Boolean(occStand[key]):Boolean(occAll[key]);
      if(!sim.switches[key])sim.switches[key]={dep:engaged?1:0,vel:0,engaged:engaged};
      else{
        sim.switches[key].engaged=engaged;
        if(instant){sim.switches[key].dep=engaged?1:0;sim.switches[key].vel=0;}
      }
    }
  }

  function startPhysicalSplit(spX,spZ,targetDesc){
    sim.splitterPulse=0.001;
    sim.phase="Splitting";
    var aCell=targetDesc.cells[0],bCell=targetDesc.cells[1];
    sim.splitAnim={
      t:0,
      hopDur:0.16,
      flightDur:0.34,
      targetDesc:targetDesc,
      halfA:{x:spX,y:0,z:spZ,x0:spX,y0:0,z0:spZ,tx:aCell[0],tz:aCell[1]},
      halfB:{x:spX,y:1,z:spZ,x0:spX,y0:1,z0:spZ,tx:bCell[0],tz:bCell[1]}
    };
  }

  function startPhysicalJoin(fromA,fromB,targetDesc){
    sim.phase="Joining";
    var info=descToBlockOri(targetDesc);
    var toA,toB,seamAxis,seamPos;
    if(info.ori==="lyingX"){
      var leftIsA=fromA[0]<=fromB[0];
      toA={x:leftIsA?info.x:info.x+1,y:0,z:info.z};
      toB={x:leftIsA?info.x+1:info.x,y:0,z:info.z};
      seamAxis="x";
      seamPos={x:info.x+1,y:0.5,z:info.z+0.5};
    }else{
      var topIsA=fromA[1]<=fromB[1];
      toA={x:info.x,y:0,z:topIsA?info.z:info.z+1};
      toB={x:info.x,y:0,z:topIsA?info.z+1:info.z};
      seamAxis="z";
      seamPos={x:info.x+0.5,y:0.5,z:info.z+1};
    }
    sim.joinAnim={
      t:0,
      dur:0.34,
      targetDesc:targetDesc,
      fromA:{x:fromA[0],y:0,z:fromA[1]},
      fromB:{x:fromB[0],y:0,z:fromB[1]},
      toA:toA,toB:toB,
      seamAxis:seamAxis,seamPos:seamPos
    };
  }

  function classifyMoveKind(ev){
    if(!ev)return"roll";
    if(ev.resultCode===2)return"goal";
    if(ev.resultCode===0){
      var evs=ev.events||[];
      for(var ei=0;ei<evs.length;ei++){
        if(String(evs[ei]).indexOf("crack:")===0)return"shatter";
      }
      return"fall";
    }
    return"roll";
  }

  function emitMotionDoneIfReady(){
    if(sim.activeSeq<0)return;
    if(sim.roll||sim.free||sim.splitAnim||sim.joinAnim||sim.swapAnim||sim.shards.length>0)return;
    var doneSeq=sim.activeSeq;
    var doneKind=sim.activeKind||"roll";
    sim.activeSeq=-1;
    sim.activeKind=null;
    post({type:"motionDone",seq:doneSeq,kind:doneKind});
  }

  function startQueuedMove(item){
    var evM=item.moveEvent;
    sim.activeSeq=(evM&&evM.seq!==undefined)?evM.seq:-1;
    sim.activeKind=classifyMoveKind(evM);
    var prev=item.prevDesc;
    var next=item.nextDesc;
    var ev=item.moveEvent;
    var mv=ev.move;
    var res=ev.resultCode;
    var events=ev.events||[];

    // Swap active cube (move === 'S')
    if(mv==="S"&&prev.mode==="split"&&next.mode==="split"){
      var fromC=prev.cells[prev.act];
      var toC=next.cells[next.act];
      sim.desc=cloneDesc(next);
      sim.swapAnim={
        fromX:fromC[0],fromZ:fromC[1],
        toX:toC[0],toZ:toC[1],
        t:0
      };
      sim.phase="Swapping";
      return;
    }

    var dir=moveCharToDir(mv);

    // Split-mode single cube move
    if(prev.mode==="split"){
      var actIdx=prev.act;
      var cur=prev.cells[actIdx];
      var cBounds={x0:cur[0],x1:cur[0]+1,y0:0,y1:1,z0:cur[1],z1:cur[1]+1};
      var hasMerge=events.indexOf("merge")>=0;
      var landing;
      if(res===0){
        landing={kind:"void"};
      }else if(hasMerge){
        landing={kind:"merge",nextDesc:next,cubeIdx:actIdx,otherCell:prev.cells[actIdx^1]};
      }else{
        landing={kind:"solid",nextDesc:next};
      }
      sim.roll=createRollSim(cBounds,dir,landing,{isCube:true,cubeIdx:actIdx,nextDesc:next});
      sim.phase="Rolling";
      return;
    }

    // Full 1x1x2 block move
    var blk=descToBlockOri(prev);
    var bBounds=getBlockBounds(blk.ori,blk.x,blk.z);
    var geoNext=computeGeoNextBlock(blk.ori,blk.x,blk.z,dir);
    var crackEv=null,splitEv=null;
    for(var ei=0;ei<events.length;ei++){
      if(events[ei].indexOf("crack:")===0)crackEv=events[ei];
      if(events[ei].indexOf("split:")===0)splitEv=events[ei];
    }

    var bLanding;
    if(res===2){
      // RES.WIN -> goal drop clipped inside shaft
      bLanding={kind:"goal-drop",holeX:B.goal%B.W,holeZ:Math.floor(B.goal/B.W),nextDesc:next};
    }else if(res===0){
      // RES.FALL
      if(crackEv){
        var cIdx=parseInt(crackEv.slice(6),10);
        bLanding={kind:"glass-break",gx:cIdx%B.W,gz:Math.floor(cIdx/B.W),geoNext:geoNext};
      }else{
        var destCells=getBlockCells(geoNext.ori,geoNext.x,geoNext.z);
        var sup=[];
        for(var di=0;di<destCells.length;di++){
          sup.push(isTileWalkableInMask(destCells[di][0],destCells[di][1],prev.open));
        }
        if(destCells.length===2&&(sup[0]!==sup[1])){
          var hangDir;
          if(geoNext.ori==="lyingX")hangDir=sup[0]?"right":"left";
          else hangDir=sup[0]?"down":"up";
          bLanding={kind:"overhang",geoNext:geoNext,hangDir:hangDir};
        }else if(sup.every(Boolean)){
          bLanding={kind:"bridge-close-fall",geoNext:geoNext};
        }else{
          bLanding={kind:"void",geoNext:geoNext};
        }
      }
    }else if(splitEv){
      var sIdx=parseInt(splitEv.slice(6),10);
      bLanding={kind:"split",spX:sIdx%B.W,spZ:Math.floor(sIdx/B.W),nextDesc:next};
    }else{
      bLanding={kind:"solid",nextDesc:next};
    }

    sim.roll=createRollSim(bBounds,dir,bLanding,{isCube:false,cubeIdx:-1,nextDesc:next});
    sim.phase="Rolling";
  }

  function commitRollLanding(r){
    var next=r.meta&&r.meta.nextDesc;
    if(next){
      sim.desc=cloneDesc(next);
      syncBridgesFromOpen(next.open,false);
      syncSwitchesFromDesc(next,false);
    }
    sim.roll=null;
    sim.phase="Ready";
  }

  function stepRollSubstep(r,h){
    var HALF_PI=Math.PI*0.5;
    var th0=r.theta,om0=r.omega;

    var k1t=om0;
    var k1o=angularAccel(r,th0,om0);
    var k2t=om0+0.5*h*k1o;
    var k2o=angularAccel(r,th0+0.5*h*k1t,k2t);
    var k3t=om0+0.5*h*k2o;
    var k3o=angularAccel(r,th0+0.5*h*k2t,k3t);
    var k4t=om0+h*k3o;
    var k4o=angularAccel(r,th0+h*k3t,k4t);

    r.theta=th0+(h/6)*(k1t+2*k2t+2*k3t+k4t);
    r.omega=om0+(h/6)*(k1o+2*k2o+2*k3o+k4o);
    r.elapsed+=h;

    var uCm=-r.a*Math.cos(r.theta)+r.h*Math.sin(r.theta);

    // Void or overhang tip: check normal force / friction cone slip once CoM crosses edge
    if(r.mode==="overhang-tip"||r.landing.kind==="void"){
      if(uCm>0){
        sim.phase="Overhang";
        var alpha=angularAccel(r,r.theta,r.omega);
        var yCm=r.a*Math.sin(r.theta)+r.h*Math.cos(r.theta);
        var ayCm=alpha*uCm-r.omega*r.omega*yCm;
        var normalForce=GRAVITY+ayCm;
        var slipAngle=r.mode==="overhang-tip"?r.theta:Math.max(0,r.theta-r.thetaCrit);
        if(normalForce<=0.5||Math.tan(slipAngle)>MU_STATIC||r.theta>=HALF_PI*0.92){
          launchFreefallFromPivot(r,false,null);
          return;
        }
      }
      return;
    }

    // Contact with target tile plane at theta = PI/2
    if(r.theta>=HALF_PI){
      r.theta=HALF_PI;
      var impactSpeed=Math.abs(r.omega);

      if(r.landing.kind==="goal-drop"){
        if(r.landing.nextDesc){
          sim.desc=cloneDesc(r.landing.nextDesc);
          syncBridgesFromOpen(r.landing.nextDesc.open,false);
        }
        launchFreefallFromPivot(r,true,[r.landing.holeX+0.5,r.landing.holeZ+0.5]);
        return;
      }

      if(r.landing.kind==="glass-break"){
        shatterGlassTile(r.landing.gx,r.landing.gz,impactSpeed);
        var vDown=Math.min(-2.2,getPivotComVelocity(r)[1]);
        var nb=getBlockBounds(r.landing.geoNext.ori,r.landing.geoNext.x,r.landing.geoNext.z);
        var cm=[(nb.x0+nb.x1)*0.5,(nb.y0+nb.y1)*0.5,(nb.z0+nb.z1)*0.5];
        sim.free={
          axis:r.axis,sign:r.sign,Icm:r.Icm,
          pos:cm,vel:[0,vDown,0],
          theta:0,omega:r.omega*0.02,
          localCorners:[
            [-0.5,-1,-0.5],[0.5,-1,-0.5],[0.5,-1,0.5],[-0.5,-1,0.5],
            [-0.5,1,-0.5],[0.5,1,-0.5],[0.5,1,0.5],[-0.5,1,0.5]
          ],
          isHoleDrop:false,holeCell:null,edgeHits:0
        };
        sim.freeCubeIdx=-1;
        sim.roll=null;
        sim.phase="Freefall";
        return;
      }

      if(r.landing.kind==="overhang"){
        var gn=r.landing.geoNext;
        var transferOmega=Math.max(1.4,impactSpeed*0.34);
        sim.roll=createOverhangTipSim(gn.ori,gn.x,gn.z,r.landing.hangDir,transferOmega,r.meta);
        sim.phase="Overhang";
        return;
      }

      if(r.landing.kind==="bridge-close-fall"){
        var gn2=r.landing.geoNext;
        var nb2=getBlockBounds(gn2.ori,gn2.x,gn2.z);
        var cm2=[(nb2.x0+nb2.x1)*0.5,(nb2.y0+nb2.y1)*0.5,(nb2.z0+nb2.z1)*0.5];
        var hx=(nb2.x1-nb2.x0)*0.5,hy=(nb2.y1-nb2.y0)*0.5,hz=(nb2.z1-nb2.z0)*0.5;
        sim.free={
          axis:r.axis,sign:r.sign,Icm:r.Icm,
          pos:cm2,vel:[0,-1.8,0],
          theta:0,omega:0.15,
          localCorners:[
            [-hx,-hy,-hz],[hx,-hy,-hz],[hx,-hy,hz],[-hx,-hy,hz],
            [-hx,hy,-hz],[hx,hy,-hz],[hx,hy,hz],[-hx,hy,hz]
          ],
          isHoleDrop:false,holeCell:null,edgeHits:0
        };
        sim.freeCubeIdx=-1;
        sim.roll=null;
        sim.phase="Freefall";
        return;
      }

      if(r.landing.kind==="split"){
        var spNext=r.landing.nextDesc;
        syncBridgesFromOpen(spNext.open,false);
        sim.roll=null;
        startPhysicalSplit(r.landing.spX,r.landing.spZ,spNext);
        return;
      }

      if(r.landing.kind==="merge"){
        var mgNext=r.landing.nextDesc;
        syncBridgesFromOpen(mgNext.open,false);
        var landedCorners=r.startCorners.map(function(pt){return transformRollPoint(r,pt);});
        var minX=1e9,minZ=1e9;
        for(var li=0;li<landedCorners.length;li++){
          if(landedCorners[li][0]<minX)minX=landedCorners[li][0];
          if(landedCorners[li][2]<minZ)minZ=landedCorners[li][2];
        }
        var landedCell=[Math.round(minX),Math.round(minZ)];
        var otherCell=r.landing.otherCell;
        var fromA=r.landing.cubeIdx===0?landedCell:otherCell;
        var fromB=r.landing.cubeIdx===1?landedCell:otherCell;
        sim.roll=null;
        startPhysicalJoin(fromA,fromB,mgNext);
        return;
      }

      // Solid landing: first contact!
      if(!r.settledOnce){
        r.settledOnce=true;
        r.contactTime=r.elapsed;
        if(r.meta&&r.meta.nextDesc){
          syncBridgesFromOpen(r.meta.nextDesc.open,false);
          syncSwitchesFromDesc(r.meta.nextDesc,false);
        }
        // QUEUE ACCEPTED AT FIRST CONTACT (User Decision #1)
        if(sim.queue.length>0){
          commitRollLanding(r);
          var nextItem=sim.queue.shift();
          startQueuedMove(nextItem);
          return;
        }
      }

      var rebound=impactSpeed*RESTITUTION;
      if(rebound<SLEEP_OMEGA){
        r.omega=0;
        r.done=true;
      }else{
        r.omega=-rebound;
      }
    }

    if(r.theta<0){
      r.theta=0;
      r.omega=Math.abs(r.omega)*0.5;
    }
  }

  function getFreeBlockCorners(f){
    var c=Math.cos(f.theta),s=Math.sin(f.theta);
    return f.localCorners.map(function(lc){
      var lx=lc[0],ly=lc[1],lz=lc[2];
      if(f.axis==="x"){
        var u=lx*f.sign;
        return[f.pos[0]+(u*c+ly*s)*f.sign,f.pos[1]+(-u*s+ly*c),f.pos[2]+lz];
      }else{
        var uz=lz*f.sign;
        return[f.pos[0]+lx,f.pos[1]+(-uz*s+ly*c),f.pos[2]+(uz*c+ly*s)*f.sign];
      }
    });
  }

  // Exact 3D rigid-body freefall + intact island-edge collision impulse (falling_physics.html)
  function stepFreefallSubstep(f,h){
    f.vel[1]-=GRAVITY*h;
    f.pos[0]+=f.vel[0]*h;
    f.pos[1]+=f.vel[1]*h;
    f.pos[2]+=f.vel[2]*h;
    f.theta+=f.omega*h;

    if(!f.isHoleDrop&&B){
      var corners=getFreeBlockCorners(f);
      var W=B.W,H=B.H;
      for(var gz=0;gz<H;gz++){
        for(var gx=0;gx<W;gx++){
          var idx=gz*W+gx;
          if(!B.kind[idx])continue;
          if(idx===B.goal)continue;
          if(sim.brokenGlass[gx+","+gz])continue;
          var bo=B.bridgeOf[idx];
          if(bo>=0&&sim.bridges[bo].pos<0.5)continue;

          var tx0=gx,tx1=gx+1;
          var ty0=-0.28,ty1=0;
          var tz0=gz,tz1=gz+1;

          for(var ci=0;ci<corners.length;ci++){
            var c=corners[ci];
            var cx=f.axis==="z"?(c[0]+(c[0]<f.pos[0]?0.02:-0.02)):c[0];
            var cz=f.axis==="x"?(c[2]+(c[2]<f.pos[2]?0.02:-0.02)):c[2];
            if(cx>tx0&&cx<tx1&&c[1]>ty0&&c[1]<ty1&&cz>tz0&&cz<tz1){
              var dx0=cx-tx0,dx1=tx1-cx;
              var dy0=c[1]-ty0,dy1=ty1-c[1];
              var dz0=cz-tz0,dz1=tz1-cz;
              var minPen=Math.min(dx0,dx1,dy0,dy1,dz0,dz1);
              var nx=0,ny=0,nz=0;
              if(minPen===dx0)nx=-1;
              else if(minPen===dx1)nx=1;
              else if(minPen===dy1)ny=1;
              else if(minPen===dy0)ny=-1;
              else if(minPen===dz0)nz=-1;
              else nz=1;

              f.pos[0]+=nx*minPen;
              f.pos[1]+=ny*minPen;
              f.pos[2]+=nz*minPen;

              var rx=c[0]-f.pos[0];
              var ry=c[1]-f.pos[1];
              var rz=c[2]-f.pos[2];
              var ox=f.axis==="z"?f.omega*f.sign:0;
              var oz=f.axis==="x"?-f.omega*f.sign:0;
              var vcx=f.vel[0]+(-oz*ry);
              var vcy=f.vel[1]+(oz*rx-ox*rz);
              var vcz=f.vel[2]+(ox*ry);
              var vn=vcx*nx+vcy*ny+vcz*nz;
              if(vn<0){
                var rCrossN=f.axis==="x"
                  ?-(rx*ny-ry*nx)*f.sign
                  :(ry*nz-rz*ny)*f.sign;
                var denom=1+(rCrossN*rCrossN)/f.Icm;
                var J=-(1+EDGE_RESTITUTION)*vn/denom;
                f.vel[0]+=J*nx;
                f.vel[1]+=J*ny;
                f.vel[2]+=J*nz;
                f.omega+=(J*rCrossN)/f.Icm;
                f.edgeHits++;
                sim.totalEdgeHits++;
              }
            }
          }
        }
      }
    }

    if(f.pos[1]<GONE_Y){
      sim.phase="Gone";
      sim.free=null;
    }
  }

  function stepPhysics(dt){
    if(dt<=0)return;
    var rem=Math.min(dt,0.08);
    while(rem>1e-9){
      var h=Math.min(rem,SUBSTEP_DT);

      // 1. Shards
      if(sim.shards.length>0){
        for(var si=sim.shards.length-1;si>=0;si--){
          var sh=sim.shards[si];
          sh.vel[1]-=GRAVITY*0.72*h;
          sh.pos[0]+=sh.vel[0]*h;
          sh.pos[1]+=sh.vel[1]*h;
          sh.pos[2]+=sh.vel[2]*h;
          sh.rx+=sh.wx*h;
          sh.rz+=sh.wz*h;
          if(sh.pos[1]<GONE_Y-3)sim.shards.splice(si,1);
        }
      }

      // 2. Splitter pulse & seam flash
      if(sim.splitterPulse>0){
        sim.splitterPulse+=h*1.9;
        if(sim.splitterPulse>=1)sim.splitterPulse=0;
      }
      if(sim.seamFlash){
        sim.seamFlash.alpha-=h*1.8;
        if(sim.seamFlash.alpha<=0)sim.seamFlash=null;
      }

      // 3. Switch plate spring-dampers
      for(var swKey in sim.switches){
        var sw=sim.switches[swKey];
        var target=sw.engaged?1.0:0.0;
        var k=sw.engaged?PLATE_K_PRESS:PLATE_K_RETURN;
        var c=sw.engaged?PLATE_C_PRESS:PLATE_C_RETURN;
        var acc=k*(target-sw.dep)-c*sw.vel;
        sw.vel+=acc*h;
        sw.dep+=sw.vel*h;
        if(sw.dep>1.16){sw.dep=1.16;sw.vel*=-0.25;}
        if(sw.dep<-0.10){sw.dep=-0.10;sw.vel*=-0.25;}
        if(Math.abs(target-sw.dep)<=0.008&&Math.abs(sw.vel)<=0.05){
          sw.dep=target;sw.vel=0;
        }
      }

      // 4. Bridge actuators + anchor-lock shudder
      for(var bi=0;bi<3;bi++){
        var br=sim.bridges[bi];
        if(br.moving){
          var dir=br.target>br.pos?1:-1;
          var bAcc=BRIDGE_ACCEL*dir-BRIDGE_DRAG*br.vel;
          br.vel+=bAcc*h;
          br.pos+=br.vel*h;
          if((dir>0&&br.pos>=1.0)||(dir<0&&br.pos<=0.0)){
            br.pos=dir>0?1.0:0.0;
            var imp=Math.abs(br.vel);
            br.vel=0;
            br.moving=false;
            br.shudderAmp=Math.min(0.055,0.015+imp*0.012);
            br.shudderPhase=0;
          }
        }
        if(br.shudderAmp>0.0008){
          br.shudderPhase+=58.0*h;
          br.shudderAmp*=Math.exp(-13.5*h);
        }else{
          br.shudderAmp=0;
        }
      }

      // 5. Swap ring & cube highlight crossfade
      if(sim.swapAnim){
        sim.swapAnim.t=Math.min(1,sim.swapAnim.t+h/0.22);
        if(sim.swapAnim.t>=1){
          sim.swapAnim=null;
          sim.phase="Ready";
          if(sim.queue.length>0)startQueuedMove(sim.queue.shift());
        }
      }
      if(sim.desc&&sim.desc.mode==="split"){
        for(var hi=0;hi<2;hi++){
          var tgt=sim.desc.act===hi?1:0;
          var diff=tgt-sim.cubeHighlight[hi];
          if(Math.abs(diff)>0.01)sim.cubeHighlight[hi]+=Math.sign(diff)*Math.min(Math.abs(diff),h/0.22);
          else sim.cubeHighlight[hi]=tgt;
        }
      }

      // 6. Split animation
      if(sim.splitAnim){
        var sa=sim.splitAnim;
        sa.t+=h;
        var totalDur=sa.hopDur+sa.flightDur;
        if(sa.t<=sa.hopDur){
          var u=sa.t/sa.hopDur;
          sa.halfA.y=sa.halfA.y0+Math.sin(u*Math.PI)*0.32;
          sa.halfB.y=sa.halfB.y0+Math.sin(u*Math.PI)*0.48;
        }else{
          var f=Math.min(1,(sa.t-sa.hopDur)/sa.flightDur);
          var e=1-Math.pow(1-f,3);
          var arc=Math.sin(f*Math.PI)*1.15;
          sa.halfA.x=sa.halfA.x0+(sa.halfA.tx-sa.halfA.x0)*e;
          sa.halfA.z=sa.halfA.z0+(sa.halfA.tz-sa.halfA.z0)*e;
          sa.halfA.y=arc;
          sa.halfB.x=sa.halfB.x0+(sa.halfB.tx-sa.halfB.x0)*e;
          sa.halfB.z=sa.halfB.z0+(sa.halfB.tz-sa.halfB.z0)*e;
          sa.halfB.y=sa.halfB.y0*(1-e)+arc*1.1;
        }
        if(sa.t>=totalDur){
          sim.desc=cloneDesc(sa.targetDesc);
          sim.cubeHighlight=[sim.desc.act===0?1:0,sim.desc.act===1?1:0];
          syncSwitchesFromDesc(sim.desc,false);
          sim.splitAnim=null;
          sim.phase="Ready";
          if(sim.queue.length>0)startQueuedMove(sim.queue.shift());
        }
      }

      // 7. Join animation
      if(sim.joinAnim){
        var ja=sim.joinAnim;
        ja.t+=h;
        if(ja.t>=ja.dur){
          sim.desc=cloneDesc(ja.targetDesc);
          syncSwitchesFromDesc(sim.desc,false);
          sim.seamFlash={axis:ja.seamAxis,x:ja.seamPos.x,y:ja.seamPos.y,z:ja.seamPos.z,alpha:1.0};
          sim.joinAnim=null;
          sim.phase="Ready";
          if(sim.queue.length>0)startQueuedMove(sim.queue.shift());
        }
      }

      // 8. Active RK4 Roll or Freefall
      if(sim.roll){
        // If a queued move arrived while already settling, launch immediately!
        if(sim.roll.settledOnce&&sim.queue.length>0){
          commitRollLanding(sim.roll);
          startQueuedMove(sim.queue.shift());
        }else{
          stepRollSubstep(sim.roll,h);
          if(sim.roll&&sim.roll.done){
            commitRollLanding(sim.roll);
            if(sim.queue.length>0)startQueuedMove(sim.queue.shift());
          }
        }
      }else if(sim.free){
        stepFreefallSubstep(sim.free,h);
      }

      rem-=h;
    }
  }

  function drawShards(project){
    for(var i=0;i<sim.shards.length;i++){
      var s=sim.shards[i];
      var cx=Math.cos(s.rx),sx=Math.sin(s.rx);
      var cz=Math.cos(s.rz),sz=Math.sin(s.rz);
      var pts=[];
      for(var j=0;j<s.localPts.length;j++){
        var lp=s.localPts[j];
        var y1=lp[1]*cx-lp[2]*sx;
        var z1=lp[1]*sx+lp[2]*cx;
        var x2=lp[0]*cz-y1*sz;
        var y2=lp[0]*sz+y1*cz;
        pts.push(project(s.pos[0]+x2,s.pos[1]+y2,s.pos[2]+z1));
      }
      drawPoly(pts,"rgba(150, 224, 255, 0.42)","rgba(220, 248, 255, 0.78)",0.9);
    }
  }

  function drawGoalClippedBlock(corners,holeCell,project){
    var gx=holeCell[0],gz=holeCell[1];
    var gap=0.032,t=0.17;
    var x0=gx+gap,x1=gx+1-gap;
    var z0=gz+gap,z1=gz+1-gap;
    // Clip the sinking block so it can never draw below/outside the front shaft rim
    var pBackLeft=project(x0+t,0,z0+t);
    var pBackRight=project(x1-t,0,z0+t);
    var pFrontRight=project(x1-t,0,z1-t);
    var pFrontLeft=project(x0+t,0,z1-t);
    var topY=Math.min(pBackLeft.y,pBackRight.y)-cam.scale*4.0;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pBackLeft.x,topY);
    ctx.lineTo(pBackRight.x,topY);
    ctx.lineTo(pFrontRight.x,pFrontRight.y);
    ctx.lineTo(pFrontLeft.x,pFrontLeft.y);
    ctx.lineTo(pBackLeft.x,pBackLeft.y);
    ctx.closePath();
    ctx.clip();
    drawBox(corners,project,{palette:finishActive,isBlock:true});
    ctx.restore();
  }

  function renderFrame(nowMs){
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,viewW,viewH);

    // 1. Pre-rendered starfield cache (1 blit instead of 105 arcs)
    if(starsEnabled){
      if(starCacheDirty)rebuildStarCache();
      if(starCanvas.width>0&&starCanvas.height>0)ctx.drawImage(starCanvas,0,0,viewW,viewH);
    }

    if(!B||!frame||!sim.desc)return;

    var project=boardMeta.project||makeProjector(cam.cx,cam.cy,cam.scale,YAW,PITCH,cam.originX,cam.originZ);
    var desc=sim.desc;
    var tiles=boardMeta.tiles;

    // Check if an active falling block is below y = 0 so front tiles occlude it cleanly
    var freeCorners=sim.free?getFreeBlockCorners(sim.free):null;
    var freeMinY=1;
    var freeHorizDepth=1e9;
    if(freeCorners){
      var fcx=0,fcz=0;
      for(var fc=0;fc<freeCorners.length;fc++){
        if(freeCorners[fc][1]<freeMinY)freeMinY=freeCorners[fc][1];
        fcx+=freeCorners[fc][0];fcz+=freeCorners[fc][2];
      }
      freeHorizDepth=project(fcx/8,0,fcz/8).horizDepth;
    }
    var blockBelowSurface=Boolean(freeCorners&&freeMinY<-0.02);
    var inGoalHole=Boolean(sim.free&&sim.free.isHoleDrop&&blockBelowSurface);

    // 2. Blit static tile layer cache + draw only animating tiles
    if(boardCacheDirty)rebuildBoardCache();
    if(boardCanvas.width>0&&boardCanvas.height>0)ctx.drawImage(boardCanvas,0,0,viewW,viewH);

    for(var ti=0;ti<tiles.length;ti++){
      var tl=tiles[ti];
      if(inGoalHole&&tl.isGoal){
        drawGoalHolePart(tl.x,tl.z,project,"back");
        continue;
      }
      var info=getTileRenderInfo(tl);
      if(!info||!info.animating)continue;
      if(blockBelowSurface&&tl.horizDepth>freeHorizDepth+0.05)continue;
      if(info.animBridge)drawAnimatedBridgeTile(tl.x,tl.z,info.animBridge.ch,info.animBridge.br,project);
      else drawSingleTile(info.kind,tl.x,tl.z,project,info.extra);
    }

    // 3. Hint overlay path
    if(frame.hint&&frame.hint.length>1){
      drawHintOverlay(frame.hint,project);
    }

    // 4. Shards & Active Pieces (Block, Rolling, Freefall, Split, Join, or Cubes)
    if(sim.shards.length>0)drawShards(project);

    if(sim.free){
      if(sim.free.isHoleDrop&&sim.free.holeCell){
        drawGoalClippedBlock(freeCorners,sim.free.holeCell,project);
      }else{
        drawBox(freeCorners,project,{palette:finishActive,isBlock:true});
      }
      // If a single split cube fell, still draw the other safe cube
      if(sim.freeCubeIdx>=0&&desc.mode==="split"){
        var otherIdx=sim.freeCubeIdx^1;
        var oc=desc.cells[otherIdx];
        drawBlockOnTiles(oc[0],0,oc[1],oc[0]+1,1.0,oc[1]+1,project,{active:false,showRing:false});
      }
    }else if(sim.splitAnim){
      var sa=sim.splitAnim;
      var halves=[
        {h:sa.halfA,active:true},
        {h:sa.halfB,active:false}
      ].sort(function(a,b){
        return project(a.h.x+0.5,a.h.y+0.5,a.h.z+0.5).depth-project(b.h.x+0.5,b.h.y+0.5,b.h.z+0.5).depth;
      });
      for(var hi=0;hi<halves.length;hi++){
        var hh=halves[hi].h;
        drawBox(getBoxCorners(hh.x,hh.y,hh.z,hh.x+1,hh.y+1,hh.z+1),project,{
          palette:halves[hi].active?finishActive:finishInactive,
          isBlock:true
        });
      }
    }else if(sim.joinAnim){
      var ja=sim.joinAnim;
      var je=1-Math.pow(1-Math.min(1,ja.t/ja.dur),3);
      var ax=ja.fromA.x+(ja.toA.x-ja.fromA.x)*je;
      var az=ja.fromA.z+(ja.toA.z-ja.fromA.z)*je;
      var bx=ja.fromB.x+(ja.toB.x-ja.fromB.x)*je;
      var bz=ja.fromB.z+(ja.toB.z-ja.fromB.z)*je;
      var jCubes=[
        {x:ax,z:az,pal:finishActive},
        {x:bx,z:bz,pal:mixBlockPalette(finishActive,finishInactive,je)}
      ].sort(function(a,b){
        return project(a.x+0.5,0.5,a.z+0.5).depth-project(b.x+0.5,0.5,b.z+0.5).depth;
      });
      for(var ji=0;ji<jCubes.length;ji++){
        drawBlockOnTiles(jCubes[ji].x,0,jCubes[ji].z,jCubes[ji].x+1,1.0,jCubes[ji].z+1,project,{
          active:true,showRing:false,palette:jCubes[ji].pal
        });
      }
    }else if(sim.roll){
      var rCorners=sim.roll.startCorners.map(function(pt){return transformRollPoint(sim.roll,pt);});
      if(sim.roll.meta&&sim.roll.meta.isCube&&desc.mode==="split"){
        var rIdx=sim.roll.meta.cubeIdx;
        var wIdx=rIdx^1;
        var wc=desc.cells[wIdx];
        var rcDepth=project(sim.roll.startCom[0],0.5,sim.roll.startCom[2]).depth;
        var wcDepth=project(wc[0]+0.5,0.5,wc[1]+0.5).depth;
        if(wcDepth<rcDepth){
          drawBlockOnTiles(wc[0],0,wc[1],wc[0]+1,1.0,wc[1]+1,project,{active:false,showRing:false});
          drawBox(rCorners,project,{palette:finishActive,isBlock:true});
        }else{
          drawBox(rCorners,project,{palette:finishActive,isBlock:true});
          drawBlockOnTiles(wc[0],0,wc[1],wc[0]+1,1.0,wc[1]+1,project,{active:false,showRing:false});
        }
      }else{
        // Soft ground shadow under rolling block
        var minRX=1e9,maxRX=-1e9,minRZ=1e9,maxRZ=-1e9;
        for(var ri=0;ri<rCorners.length;ri++){
          if(rCorners[ri][0]<minRX)minRX=rCorners[ri][0];
          if(rCorners[ri][0]>maxRX)maxRX=rCorners[ri][0];
          if(rCorners[ri][2]<minRZ)minRZ=rCorners[ri][2];
          if(rCorners[ri][2]>maxRZ)maxRZ=rCorners[ri][2];
        }
        drawPoly([
          project(minRX+0.03,0.005,minRZ+0.03),
          project(maxRX+0.06,0.005,minRZ+0.03),
          project(maxRX+0.06,0.005,maxRZ+0.06),
          project(minRX+0.03,0.005,maxRZ+0.06)
        ],COLORS.shadow,null);
        drawBox(rCorners,project,{palette:finishActive,isBlock:true});
      }
    }else if(sim.phase!=="Gone"){
      // Resting block or split cubes
      if(desc.mode==="block"&&desc.cells&&desc.cells.length>0){
        var c0=desc.cells[0];
        if(desc.cells.length===1){
          drawBlockOnTiles(c0[0],0,c0[1],c0[0]+1,2.0,c0[1]+1,project,{active:true,showRing:false});
        }else{
          var c1=desc.cells[1];
          var xMin=Math.min(c0[0],c1[0]);
          var xMax=Math.max(c0[0],c1[0])+1;
          var zMin=Math.min(c0[1],c1[1]);
          var zMax=Math.max(c0[1],c1[1])+1;
          drawBlockOnTiles(xMin,0,zMin,xMax,1.0,zMax,project,{active:true,showRing:false});
        }
        // Subtle rose fuse seam flash right after join
        if(sim.seamFlash){
          var sf=sim.seamFlash;
          ctx.save();
          ctx.globalAlpha=sf.alpha;
          ctx.strokeStyle="#ff9ec2";
          ctx.lineWidth=2.4;
          var pA=sf.axis==="x"?project(sf.x,1.01,sf.z-0.48):project(sf.x-0.48,1.01,sf.z);
          var pB=sf.axis==="x"?project(sf.x,1.01,sf.z+0.48):project(sf.x+0.48,1.01,sf.z);
          ctx.beginPath();ctx.moveTo(pA.x,pA.y);ctx.lineTo(pB.x,pB.y);ctx.stroke();
          ctx.restore();
        }
      }else if(desc.mode==="split"&&desc.cells&&desc.cells.length===2){
        // Animated ring during swap
        if(sim.swapAnim){
          var se=1-Math.pow(1-sim.swapAnim.t,3);
          var rx=sim.swapAnim.fromX+(sim.swapAnim.toX-sim.swapAnim.fromX)*se;
          var rz=sim.swapAnim.fromZ+(sim.swapAnim.toZ-sim.swapAnim.fromZ)*se;
          var rm=0.07;
          drawPoly([
            project(rx-rm,0.012,rz-rm),
            project(rx+1+rm,0.012,rz-rm),
            project(rx+1+rm,0.012,rz+1+rm),
            project(rx-rm,0.012,rz+1+rm)
          ],"rgba(255, 92, 147, 0.14)",finishActive.ring||COLORS.blockActive.ring,1.8);
        }
        var cubes=[
          {x:desc.cells[0][0],z:desc.cells[0][1],active:desc.act===0,hl:sim.cubeHighlight[0]},
          {x:desc.cells[1][0],z:desc.cells[1][1],active:desc.act===1,hl:sim.cubeHighlight[1]}
        ];
        cubes.sort(function(a,b){
          return project(a.x+0.5,0.5,a.z+0.5).depth-project(b.x+0.5,0.5,b.z+0.5).depth;
        });
        for(var ki=0;ki<cubes.length;ki++){
          var cb=cubes[ki];
          var cPal=sim.swapAnim?mixBlockPalette(finishActive,finishInactive,cb.hl):(cb.active?finishActive:finishInactive);
          drawBlockOnTiles(cb.x,0,cb.z,cb.x+1,1.0,cb.z+1,project,{
            active:cb.active,
            showRing:Boolean(!sim.swapAnim&&cb.active),
            palette:cPal
          });
        }
      }
    }

    // Draw front tiles occluding falling block / front goal rim bars
    if(blockBelowSurface){
      for(var fj=0;fj<tiles.length;fj++){
        var ftl=tiles[fj];
        if(inGoalHole&&ftl.isGoal){
          drawGoalHolePart(ftl.x,ftl.z,project,"front");
        }else if(ftl.horizDepth>freeHorizDepth+0.05){
          var finfo=getTileRenderInfo(ftl);
          if(!finfo)continue;
          if(finfo.animBridge)drawAnimatedBridgeTile(ftl.x,ftl.z,finfo.animBridge.ch,finfo.animBridge.br,project);
          else drawSingleTile(finfo.kind,ftl.x,ftl.z,project,finfo.extra);
        }
      }
    }

    // 5. Subtle dead-end atmospheric wash when dead-end hint is active
    if(frame.dead){
      ctx.save();
      ctx.fillStyle="rgba(8, 12, 24, 0.24)";
      ctx.fillRect(0,0,viewW,viewH);
      ctx.restore();
    }
  }

  var loopRunning=true;
  var rafPending=false;
  var lastNowMs=0;
  var perfDebug=false;
  var perfStats={frames:0,sumMs:0,worstMs:0};

  function isSimActive(){
    if(sim.roll||sim.free||sim.splitAnim||sim.joinAnim||sim.swapAnim||sim.queue.length>0)return true;
    if(sim.shards.length>0||sim.seamFlash||sim.splitterPulse>0.002)return true;
    for(var bi=0;bi<sim.bridges.length;bi++){
      if(sim.bridges[bi].moving||sim.bridges[bi].shudderAmp>0.0008)return true;
    }
    for(var sk in sim.switches){
      var sw=sim.switches[sk];
      if(Math.abs(sw.dep-sw.target)>0.004||Math.abs(sw.vel)>0.004)return true;
    }
    return false;
  }

  function wakeLoop(){
    if(!loopRunning||rafPending)return;
    rafPending=true;
    requestAnimationFrame(rafLoop);
  }

  function rafLoop(nowMs){
    rafPending=false;
    if(!loopRunning)return;
    var dt=lastNowMs>0?Math.min(0.05,(nowMs-lastNowMs)*0.001):0;
    lastNowMs=nowMs;
    var t0=perfDebug?performance.now():0;
    var hadActiveSwitch=false;
    for(var sk0 in sim.switches){
      var sw0=sim.switches[sk0];
      if(Math.abs(sw0.dep-sw0.target)>0.004||Math.abs(sw0.vel)>0.004){hadActiveSwitch=true;break;}
    }
    if(dt>0)stepPhysics(dt);
    emitMotionDoneIfReady();
    if(hadActiveSwitch){
      var stillActiveSwitch=false;
      for(var sk1 in sim.switches){
        var sw1=sim.switches[sk1];
        if(Math.abs(sw1.dep-sw1.target)>0.004||Math.abs(sw1.vel)>0.004){stillActiveSwitch=true;break;}
      }
      if(!stillActiveSwitch)boardCacheDirty=true;
    }
    renderFrame(nowMs);
    if(perfDebug){
      var ms=performance.now()-t0;
      perfStats.frames++;
      perfStats.sumMs+=ms;
      if(ms>perfStats.worstMs)perfStats.worstMs=ms;
    }
    if(isSimActive()){
      rafPending=true;
      requestAnimationFrame(rafLoop);
    }else{
      lastNowMs=0;
    }
  }

  function resetSimToDesc(desc){
    sim.phase="Ready";
    sim.desc=cloneDesc(desc);
    sim.queue=[];
    sim.roll=null;
    sim.free=null;
    sim.freeCubeIdx=-1;
    sim.shards=[];
    sim.brokenGlass={};
    sim.splitAnim=null;
    sim.joinAnim=null;
    sim.seamFlash=null;
    sim.splitterPulse=0;
    sim.swapAnim=null;
    sim.totalEdgeHits=0;
    sim.activeSeq=-1;
    sim.activeKind=null;
    if(desc){
      syncBridgesFromOpen(desc.open,true);
      syncSwitchesFromDesc(desc,true);
      boardCacheDirty=true;
      sim.cubeHighlight=desc.mode==="split"?[desc.act===0?1:0,desc.act===1?1:0]:[1,0];
    }
  }

  window.__bp={
    setMaxDpr:function(v){MAX_DPR=v;resize();wakeLoop();},
    setPerfDebug:function(on){perfDebug=Boolean(on);perfStats={frames:0,sumMs:0,worstMs:0};},
    getPerfStats:function(){return{frames:perfStats.frames,avgMs:perfStats.frames?+(perfStats.sumMs/perfStats.frames).toFixed(2):0,worstMs:+perfStats.worstMs.toFixed(2)};},
    board:function(b){
      B=b;
      frame=null;
      sim.lastSeq=-1;
      sim.switches={};
      resetSimToDesc(null);
      resize();
      wakeLoop();
    },
    frame:function(f){
      frame=f;
      if(f&&f.finish){
        finishActive=f.finish.active||COLORS.blockActive;
        finishInactive=f.finish.inactive||COLORS.blockInactive;
      }
      if(!f||!f.desc)return;
      if(f.jump||!sim.desc){
        sim.lastSeq=(f.moveEvent&&f.moveEvent.seq!==undefined)?f.moveEvent.seq:-1;
        resetSimToDesc(f.desc);
        boardCacheDirty=true;
        wakeLoop();
        return;
      }
      var ev=f.moveEvent;
      if(ev&&ev.seq!==undefined&&ev.seq!==sim.lastSeq){
        sim.lastSeq=ev.seq;
        // Baseline previous desc is the end of the queue (if queued), active roll's nextDesc, or current resting sim.desc
        var basePrev=sim.desc;
        if(sim.queue.length>0)basePrev=sim.queue[sim.queue.length-1].nextDesc;
        else if(sim.roll&&sim.roll.meta&&sim.roll.meta.nextDesc)basePrev=sim.roll.meta.nextDesc;
        else if(sim.splitAnim)basePrev=sim.splitAnim.targetDesc;
        else if(sim.joinAnim)basePrev=sim.joinAnim.targetDesc;

        var item={prevDesc:cloneDesc(basePrev),nextDesc:cloneDesc(f.desc),moveEvent:ev};
        if(!sim.roll&&!sim.free&&!sim.splitAnim&&!sim.joinAnim&&!sim.swapAnim){
          startQueuedMove(item);
        }else if(sim.roll&&sim.roll.settledOnce&&!sim.roll.done&&sim.queue.length===0){
          // Already in settle phase -> accept immediately at first contact!
          commitRollLanding(sim.roll);
          startQueuedMove(item);
        }else{
          sim.queue.push(item);
        }
        wakeLoop();
      }else if(!sim.roll&&!sim.free&&!sim.splitAnim&&!sim.joinAnim&&!sim.swapAnim&&sim.phase!=="Gone"){
        sim.desc=cloneDesc(f.desc);
        boardCacheDirty=true;
        wakeLoop();
        syncBridgesFromOpen(f.desc.open,false);
        syncSwitchesFromDesc(f.desc,false);
      }
    },
    finish:function(pal){
      if(pal&&pal.active&&pal.inactive){
        finishActive=pal.active;
        finishInactive=pal.inactive;
      }
    },
    // Deterministic verification hooks (unused in normal gameplay)
    setCamera:function(c){
      customCam=c||null;
      fitCamera();
    },
    setStarsEnabled:function(v){
      starsEnabled=Boolean(v);
    },
    renderNow:function(timeMs){
      loopRunning=false;
      renderFrame(timeMs||0);
    },
    stepSim:function(dtSec){
      loopRunning=false;
      var left=dtSec;
      while(left>1e-9){
        var chunk=Math.min(left,0.05);
        stepPhysics(chunk);
        left-=chunk;
      }
      renderFrame(0);
    },
    getSimState:function(){
      var bMinY=0;
      if(sim.free){
        var fc=getFreeBlockCorners(sim.free);
        bMinY=1e9;
        for(var i=0;i<fc.length;i++)if(fc[i][1]<bMinY)bMinY=fc[i][1];
      }
      return{
        phase:sim.phase,
        rolling:Boolean(sim.roll),
        settledOnce:Boolean(sim.roll&&sim.roll.settledOnce),
        freefall:Boolean(sim.free),
        isHoleDrop:Boolean(sim.free&&sim.free.isHoleDrop),
        edgeHits:sim.totalEdgeHits,
        shardsCount:sim.shards.length,
        brokenGlass:Object.keys(sim.brokenGlass),
        bridgePos:sim.bridges.map(function(b){return Number(b.pos.toFixed(4));}),
        switchDep:Object.keys(sim.switches).reduce(function(acc,k){acc[k]=Number(sim.switches[k].dep.toFixed(4));return acc;},{}),
        splitAnim:Boolean(sim.splitAnim),
        joinAnim:Boolean(sim.joinAnim),
        swapAnim:Boolean(sim.swapAnim),
        queueLen:sim.queue.length,
        desc:sim.desc,
        blockMinY:Number(bMinY.toFixed(4)),
        freeVel:sim.free?sim.free.vel.map(function(v){return Number(v.toFixed(3));}):null,
        freeOmega:sim.free?Number(sim.free.omega.toFixed(3)):null
      };
    },
    run12RollAudit:function(){
      var oris=["standing","lyingX","lyingY"];
      var dirs=["left","right","up","down"];
      var rows=[];
      for(var oi=0;oi<oris.length;oi++){
        for(var di=0;di<dirs.length;di++){
          var ori=oris[oi],dir=dirs[di];
          var b=getBlockBounds(ori,4,4);
          var r=createRollSim(b,dir,{kind:"solid"},{});
          var steps=0;
          while(!r.done&&steps<4000){
            stepRollSubstep(r,SUBSTEP_DT);
            steps++;
          }
          var contactMs=Math.round(r.contactTime*1000);
          var totalMs=Math.round(r.elapsed*1000);
          rows.push({
            ori:ori,dir:dir,
            contactMs:contactMs,
            settleMs:totalMs-contactMs,
            totalMs:totalMs
          });
        }
      }
      return{excessEnergy:EXCESS_ENERGY,substepDt:SUBSTEP_DT,rows:rows};
    }
  };

  // Isometric-aligned swipe detection matching yaw = -0.66, pitch = 0.64
  var swipeBasis=(function(){
    var cosY=Math.cos(YAW),sinY=Math.sin(YAW),sinP=Math.sin(PITCH);
    function norm(vx,vy){var l=Math.hypot(vx,vy)||1;return[vx/l,vy/l];}
    return[
      ["R",norm(cosY,-sinY*sinP)],
      ["L",norm(-cosY,sinY*sinP)],
      ["D",norm(-sinY,cosY*sinP)],
      ["U",norm(sinY,-cosY*sinP)]
    ];
  })();

  var tp=null;
  canvas.addEventListener("pointerdown",function(e){tp={x:e.clientX,y:e.clientY};});
  canvas.addEventListener("pointerup",function(e){
    if(!tp)return;
    var dx=e.clientX-tp.x,dy=e.clientY-tp.y;
    tp=null;
    if(Math.hypot(dx,dy)<24)return;
    var best="R",bd=-1e9;
    for(var i=0;i<swipeBasis.length;i++){
      var q=swipeBasis[i];
      var v=dx*q[1][0]+dy*q[1][1];
      if(v>bd){bd=v;best=q[0];}
    }
    post({t:"swipe",m:best});
  });
  canvas.addEventListener("pointercancel",function(){tp=null;});

  window.addEventListener("resize",function(){resize();wakeLoop();});
  resize();
  wakeLoop();
  post({t:"ready"});
})();
</script>
</body>
</html>`;
