// Self-contained canvas renderer shown inside a WebView (native GL was crashing on device).
export const BOARD_HTML = String.raw`<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>html,body{margin:0;height:100%;background:transparent;overflow:hidden;touch-action:none}canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}</style></head>
<body><canvas id="cv"></canvas>
<script>
(function(){
"use strict";
function post(o){try{window.ReactNativeWebView.postMessage(JSON.stringify(o))}catch(e){}}
window.onerror=function(m){post({t:"error",msg:String(m)})};
var cv=document.getElementById("cv"),ctx=cv.getContext("2d"),VW=1,VH=1,DPR=1,view={k:30,ox:0,oy:0};
var B=null,frame=null,shown=null,anim=null,dead=false;
function resize(){DPR=Math.min(window.devicePixelRatio||1,2.5);VW=Math.max(1,window.innerWidth);VH=Math.max(1,window.innerHeight);cv.width=Math.round(VW*DPR);cv.height=Math.round(VH*DPR);fit()}
function P(x,y,z){return[(x-y),(x+y)*0.5-z*0.95]}
function fit(){
  if(!B)return;var W=B.W,H=B.H;
  var xs=[P(0,H,0)[0],P(W,0,0)[0]],ys=[P(0,0,2.3)[1],P(W,H,-.35)[1]];
  var bw=xs[1]-xs[0],bh=ys[1]-ys[0],k=Math.min((VW-24)/bw,(VH-16)/bh);k=Math.max(8,Math.min(k,70));
  view.k=k;view.ox=VW/2-(xs[0]+bw/2)*k;view.oy=VH/2-(ys[0]+bh/2)*k;
}
function sp(x,y,z){var p=P(x,y,z);return[view.ox+p[0]*view.k,view.oy+p[1]*view.k]}
function poly(pts,fill,stroke){ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(var i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke()}}
function box(b,top,left,right,outline){
  var x0=b.x0,y0=b.y0,z0=b.z0,w=b.w,d=b.d,z1=z0+b.h;
  poly([sp(x0+w,y0,z0),sp(x0+w,y0+d,z0),sp(x0+w,y0+d,z1),sp(x0+w,y0,z1)],right);
  poly([sp(x0,y0+d,z0),sp(x0+w,y0+d,z0),sp(x0+w,y0+d,z1),sp(x0,y0+d,z1)],left);
  poly([sp(x0,y0,z1),sp(x0+w,y0,z1),sp(x0+w,y0+d,z1),sp(x0,y0+d,z1)],top,outline);
}
function shade(hex,f){var n=parseInt(hex.slice(1),16),r=(n>>16)&255,g=(n>>8)&255,b=n&255;function c(v){return Math.max(0,Math.min(255,Math.round(v*f)))}return"rgb("+c(r)+","+c(g)+","+c(b)+")"}
function pieces(d){
  if(d.mode==="block"){var a=d.cells[0];
    if(d.cells.length===1)return[{x0:a[0]+.04,y0:a[1]+.04,z0:0,w:.92,d:.92,h:1.92,col:"#ec2f6b"}];
    var b=d.cells[1];
    if(a[1]===b[1])return[{x0:a[0]+.04,y0:a[1]+.04,z0:0,w:1.92,d:.92,h:.92,col:"#ec2f6b"}];
    return[{x0:a[0]+.04,y0:a[1]+.04,z0:0,w:.92,d:1.92,h:.92,col:"#ec2f6b"}];}
  var cols=["#38bdf8","#ec2f6b"];
  return d.cells.map(function(c,i){return{x0:c[0]+.04,y0:c[1]+.04,z0:0,w:.92,d:.92,h:.92,col:cols[i],active:d.act===i}});
}
function lerpP(a,b,t){if(a.length!==b.length)return b;return b.map(function(q,i){var p=a[i],o={col:q.col,active:q.active};["x0","y0","z0","w","d","h"].forEach(function(k){o[k]=p[k]+(q[k]-p[k])*t});return o})}
function sky(now){
  var g=ctx.createLinearGradient(0,0,0,VH);g.addColorStop(0,"#5b4fd6");g.addColorStop(.45,"#c9a2f0");g.addColorStop(1,"#f4a77a");
  ctx.fillStyle=g;ctx.fillRect(0,0,VW,VH);
  var gl=ctx.createRadialGradient(VW*.5,VH*.42,10,VW*.5,VH*.42,Math.max(VW,VH)*.55);gl.addColorStop(0,"rgba(255,255,255,.35)");gl.addColorStop(1,"rgba(255,255,255,0)");ctx.fillStyle=gl;ctx.fillRect(0,0,VW,VH);
  ctx.fillStyle="rgba(255,255,255,.8)";
  for(var i=0;i<18;i++){var sx=(i*137.5)%VW,sy=((i*71.3)%(VH*.6)),tw=.5+.5*Math.sin(now/700+i);ctx.globalAlpha=.25+.5*tw;ctx.fillRect(sx,sy,2,2)}
  ctx.globalAlpha=1;
  function mount(cx,w,h,col){ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(cx-w,VH);ctx.lineTo(cx-w*.15,VH-h);ctx.lineTo(cx+w*.1,VH-h*.82);ctx.lineTo(cx+w,VH);ctx.closePath();ctx.fill()}
  mount(VW*.08,VW*.16,VH*.34,"rgba(176,120,200,.75)");mount(VW*.94,VW*.18,VH*.4,"rgba(168,110,196,.75)");mount(VW*.2,VW*.1,VH*.2,"rgba(205,140,190,.8)");mount(VW*.82,VW*.1,VH*.22,"rgba(214,150,184,.8)");
  function cloud(cx,cy,r,a){ctx.fillStyle="rgba(255,255,255,"+a+")";[[0,0,1],[.9,.15,.8],[-.9,.2,.75],[.4,-.35,.7],[-.4,-.25,.6]].forEach(function(q){ctx.beginPath();ctx.ellipse(cx+q[0]*r,cy+q[1]*r*.6,r*q[2],r*q[2]*.55,0,0,6.3);ctx.fill()})}
  var dr=(now/90)%(VW+300);
  cloud((VW*.18+dr*.3)%(VW+200)-100,VH*.2,VW*.07,.55);cloud((VW*.75+dr*.2)%(VW+200)-100,VH*.14,VW*.06,.45);cloud(VW*.3,VH*.9,VW*.09,.7);cloud(VW*.8,VH*.88,VW*.1,.7);
}
function draw(now){
  requestAnimationFrame(draw);
  if(!B||!frame)return;
  ctx.setTransform(DPR,0,0,DPR,0,0);sky(now);
  var W=B.W,H=B.H,open={};frame.desc.open.forEach(function(g){open[g]=1});
  var tiles=[];
  for(var y=0;y<H;y++)for(var x=0;x<W;x++){
    var i=y*W+x,k=B.kind[i],bo=B.bridgeOf[i];if(!k)continue;
    if(bo>=0)tiles.push({x:x,y:y,t:open[bo]?"bridge":"ghost"});else tiles.push({x:x,y:y,t:k===2?"fragile":"normal"});
  }
  var gx=B.goal%W,gy=Math.floor(B.goal/W);
  tiles.sort(function(a,b){return(a.x+a.y)-(b.x+b.y)});
  tiles.forEach(function(t){
    var c=dead?"#94a3b8":t.t==="fragile"?"#f0be8e":t.t==="bridge"?"#5eead4":"#e6edfb";
    if(t.t==="ghost"){var q=[sp(t.x+.1,t.y+.1,0),sp(t.x+.9,t.y+.1,0),sp(t.x+.9,t.y+.9,0),sp(t.x+.1,t.y+.9,0)];
      ctx.setLineDash([4,4]);ctx.strokeStyle="rgba(45,212,191,.45)";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(q[0][0],q[0][1]);for(var j=1;j<4;j++)ctx.lineTo(q[j][0],q[j][1]);ctx.closePath();ctx.stroke();ctx.setLineDash([]);return}
    if(t.x===gx&&t.y===gy){
      var pulse=.5+.5*Math.sin(now/380);
      poly([sp(t.x+.08,t.y+.08,0),sp(t.x+.92,t.y+.08,0),sp(t.x+.92,t.y+.92,0),sp(t.x+.08,t.y+.92,0)],"#2a1740","#f472b6");
      var c0=sp(t.x+.5,t.y+.5,0);ctx.fillStyle="rgba(236,72,153,"+(.18+.22*pulse)+")";ctx.beginPath();ctx.ellipse(c0[0],c0[1],view.k*.55,view.k*.28,0,0,6.3);ctx.fill();return}
    box({x0:t.x+.02,y0:t.y+.02,z0:-.3,w:.96,d:.96,h:.3},c,shade(c,.78),shade(c,.88),"rgba(120,130,170,.35)");
    if(t.t==="fragile"){ctx.strokeStyle="rgba(60,30,0,.7)";ctx.lineWidth=1.5;ctx.beginPath();
      var a1=sp(t.x+.2,t.y+.3,0),a2=sp(t.x+.5,t.y+.5,0),a3=sp(t.x+.8,t.y+.65,0),a4=sp(t.x+.55,t.y+.2,0);
      ctx.moveTo(a1[0],a1[1]);ctx.lineTo(a2[0],a2[1]);ctx.lineTo(a3[0],a3[1]);ctx.moveTo(a2[0],a2[1]);ctx.lineTo(a4[0],a4[1]);ctx.stroke()}
  });
  B.switches.forEach(function(s){var c=sp(s.x+.5,s.y+.5,.01),r=view.k*.36;ctx.save();ctx.translate(c[0],c[1]);ctx.scale(1,.5);
    ctx.beginPath();ctx.arc(0,0,r,0,6.3);ctx.fillStyle=s.type==="heavy"?"#ef4444":"#facc15";ctx.fill();ctx.lineWidth=2.5;ctx.strokeStyle="#fff";ctx.stroke();
    if(s.type==="heavy"){ctx.beginPath();ctx.moveTo(-r*.5,-r*.5);ctx.lineTo(r*.5,r*.5);ctx.moveTo(r*.5,-r*.5);ctx.lineTo(-r*.5,r*.5);ctx.stroke()}ctx.restore()});
  B.splitters.forEach(function(s){var c=sp(s.x+.5,s.y+.5,.01),r=view.k*.4;ctx.save();ctx.translate(c[0],c[1]);ctx.scale(1,.5);
    ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(r,0);ctx.lineTo(0,r);ctx.lineTo(-r,0);ctx.closePath();ctx.fillStyle="#a855f7";ctx.fill();ctx.lineWidth=2.5;ctx.strokeStyle="#f3e8ff";ctx.stroke();ctx.restore()});
  if(frame.hint&&frame.hint.length){var pts=frame.hint;ctx.strokeStyle="#fbbf24";ctx.lineWidth=3;ctx.setLineDash([6,5]);ctx.beginPath();
    pts.forEach(function(p,i){var q=sp(p[0],p[1],.02);if(i)ctx.lineTo(q[0],q[1]);else ctx.moveTo(q[0],q[1])});ctx.stroke();ctx.setLineDash([]);
    pts.forEach(function(p,i){if(!i)return;var q=sp(p[0],p[1],.02);ctx.fillStyle="#fbbf24";ctx.beginPath();ctx.arc(q[0],q[1],9,0,6.3);ctx.fill();
      ctx.fillStyle="#2a1b00";ctx.font="bold 11px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(String(i),q[0],q[1]+.5)})}
  var ps=shown;
  if(anim){var t=Math.min(1,(now-anim.t0)/anim.dur);var e=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
    ps=lerpP(anim.from,anim.to,e);var hop=Math.sin(t*Math.PI)*.22;ps=ps.map(function(p){var o=Object.assign({},p);o.z0+=hop;return o});
    if(t>=1){shown=anim.to;anim=null;ps=shown}}
  ps=ps.slice().sort(function(p,q){return(p.x0+p.w+p.y0+p.d)-(q.x0+q.w+q.y0+q.d)});
  ps.forEach(function(p){box(p,shade(p.col,1.08),shade(p.col,.66),shade(p.col,.82),p.active?"#ffffff":"rgba(0,0,0,.3)");
    if(p.active){var c=sp(p.x0+p.w/2,p.y0+p.d/2,p.z0+p.h+.35);ctx.fillStyle="#fff";ctx.beginPath();ctx.moveTo(c[0]-6,c[1]-5);ctx.lineTo(c[0]+6,c[1]-5);ctx.lineTo(c[0],c[1]+4);ctx.closePath();ctx.fill()}});
}
window.__bp={
  board:function(b){B=b;shown=null;anim=null;frame=null;resize()},
  frame:function(f){
    var np=pieces(f.desc);dead=!!f.dead;
    if(shown&&!f.jump){anim={t0:performance.now(),dur:150,from:shown,to:np}}else{shown=np;anim=null}
    if(shown&&!anim)shown=np;frame=f;
  }
};
var tp=null;
cv.addEventListener("pointerdown",function(e){tp={x:e.clientX,y:e.clientY}});
cv.addEventListener("pointerup",function(e){
  if(!tp)return;var dx=e.clientX-tp.x,dy=e.clientY-tp.y;tp=null;
  if(Math.hypot(dx,dy)<24)return;
  var c=[["R",1,1],["D",-1,1],["L",-1,-1],["U",1,-1]],best="R",bd=-1e9;
  c.forEach(function(q){var v=dx*q[1]+dy*q[2];if(v>bd){bd=v;best=q[0]}});
  post({t:"swipe",m:best});
});
cv.addEventListener("pointercancel",function(){tp=null});
window.addEventListener("resize",resize);
requestAnimationFrame(draw);
post({t:"ready"});
})();
</script></body></html>
`;
