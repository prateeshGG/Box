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
  var bw=xs[1]-xs[0],bh=ys[1]-ys[0],k=Math.min((VW-16)/bw,(VH-10)/bh);k=Math.max(8,Math.min(k,120));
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

function rollBox(f,t,th){
  var dx=(t.x0+t.w/2)-(f.x0+f.w/2),dy=(t.y0+t.d/2)-(f.y0+f.d/2),ax=Math.abs(dx)>Math.abs(dy),dir=ax?(dx>0?1:-1):(dy>0?1:-1);
  var piv=ax?(dir>0?Math.ceil(f.x0+f.w-1e-6):Math.floor(f.x0+1e-6)):(dir>0?Math.ceil(f.y0+f.d-1e-6):Math.floor(f.y0+1e-6));
  var c=Math.cos(th),s=Math.sin(th),V=[];
  for(var i=0;i<8;i++){var x=f.x0+((i&1)?f.w:0),y=f.y0+((i&2)?f.d:0),z=f.z0+((i&4)?f.h:0);
    var u=(ax?x:y)-piv,v=z-f.z0,u2=u*c+dir*v*s,v2=-dir*u*s+v*c;
    V.push(ax?[piv+u2,y,f.z0+v2]:[x,piv+u2,f.z0+v2])}
  var F=[[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]];
  F.forEach(function(q){
    var p0=V[q[0]],p1=V[q[1]],p2=V[q[2]],e1=[p1[0]-p0[0],p1[1]-p0[1],p1[2]-p0[2]],e2=[p2[0]-p0[0],p2[1]-p0[1],p2[2]-p0[2]];
    var n=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]],L=Math.hypot(n[0],n[1],n[2])||1;n=[n[0]/L,n[1]/L,n[2]/L];
    var cx=0,cy=0,cz=0;q.forEach(function(k){cx+=V[k][0]/4;cy+=V[k][1]/4;cz+=V[k][2]/4});
    var bx=f.x0+f.w/2,by=f.y0+f.d/2,bz=f.z0+f.h/2;
    var mx=0,my=0,mz=0;for(var i2=0;i2<8;i2++){mx+=V[i2][0]/8;my+=V[i2][1]/8;mz+=V[i2][2]/8}
    if((cx-mx)*n[0]+(cy-my)*n[1]+(cz-mz)*n[2]<0)n=[-n[0],-n[1],-n[2]];
    if(n[0]*.95+n[1]*.95+n[2]<=0.001)return;
    var fac=.66*Math.abs(n[1])+.82*Math.abs(n[0])+1.08*Math.abs(n[2]);
    poly(q.map(function(k){return sp(V[k][0],V[k][1],V[k][2])}),shade(f.col,fac),"rgba(0,0,0,.3)")});
}
function gtile(x,y,c){
  box({x0:x+.02,y0:y+.02,z0:-.3,w:.96,d:.96,h:.3},"rgba(220,244,255,.55)","rgba(160,215,248,.46)","rgba(185,228,252,.50)","rgba(255,255,255,.85)");
  var a=sp(x+.18,y+.82,0),b=sp(x+.5,y+.5,0),d=sp(x+.82,y+.18,0);
  ctx.strokeStyle="rgba(255,255,255,.75)";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
  ctx.lineWidth=1.2;ctx.strokeStyle="rgba(255,255,255,.55)";var e=sp(x+.3,y+.9,0),g=sp(x+.9,y+.3,0);ctx.beginPath();ctx.moveTo(e[0],e[1]);ctx.lineTo(g[0],g[1]);ctx.stroke();
}
function draw(now){
  requestAnimationFrame(draw);
  if(!B||!frame)return;
  ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,VW,VH);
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
      var gc=shade("#ec2f6b",.9+.25*pulse);
      box({x0:t.x+.02,y0:t.y+.02,z0:-.3,w:.96,d:.96,h:.3},gc,shade("#ec2f6b",.6),shade("#ec2f6b",.78),"rgba(255,255,255,.55)");
      var c0=sp(t.x+.5,t.y+.5,0);ctx.fillStyle="rgba(255,255,255,"+(.10+.18*pulse)+")";ctx.beginPath();ctx.ellipse(c0[0],c0[1],view.k*.55,view.k*.28,0,0,6.3);ctx.fill();return}
    if(t.t==="fragile"&&!dead){gtile(t.x,t.y);return}
    box({x0:t.x+.02,y0:t.y+.02,z0:-.3,w:.96,d:.96,h:.3},c,shade(c,.78),shade(c,.88),"rgba(120,130,170,.35)");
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
  var ps=shown,rolling=null;
  if(anim){var t=Math.min(1,(now-anim.t0)/anim.dur);var e=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
    if(anim.from.length===anim.to.length){
      ps=anim.to.map(function(q,i){var p=anim.from[i];if(Math.abs(p.x0-q.x0)+Math.abs(p.y0-q.y0)>.5){rolling={f:p,t:q,th:e*Math.PI/2};return null}return q});
    }else ps=anim.to;
    if(t>=1){shown=anim.to;anim=null;ps=shown;rolling=null}}
  ps=ps.filter(Boolean);
  ps=ps.slice().sort(function(p,q){return(p.x0+p.w+p.y0+p.d)-(q.x0+q.w+q.y0+q.d)});
  ps.forEach(function(p){box(p,shade(p.col,1.08),shade(p.col,.66),shade(p.col,.82),p.active?"#ffffff":"rgba(0,0,0,.3)");
    if(p.active){var c=sp(p.x0+p.w/2,p.y0+p.d/2,p.z0+p.h+.35);ctx.fillStyle="#fff";ctx.beginPath();ctx.moveTo(c[0]-6,c[1]-5);ctx.lineTo(c[0]+6,c[1]-5);ctx.lineTo(c[0],c[1]+4);ctx.closePath();ctx.fill()}});
  if(rolling)rollBox(rolling.f,rolling.t,rolling.th);
}
window.__bp={
  board:function(b){B=b;shown=null;anim=null;frame=null;resize()},
  frame:function(f){
    var np=pieces(f.desc);dead=!!f.dead;
    if(shown&&!f.jump){anim={t0:performance.now(),dur:230,from:shown,to:np}}else{shown=np;anim=null}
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
