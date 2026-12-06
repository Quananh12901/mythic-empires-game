const g=c.getContext('2d'),map=new Image(),art=new Image(),names='Nhà chính|Nhà dân|Xưởng gỗ|Mỏ đá|Kho vàng|Nông trại|Học viện|Đại sảnh anh hùng'.split('|'),size=[6,3,4,4,3,4,4,4]
let s=JSON.parse(localStorage.getItem('mythic1')||'null')||{r:[500,300,200,10],b:[[0,19,19],[1,26,21],[2,13,20],[3,20,13],[4,27,15],[5,14,27],[6,13,13],[7,27,27]].map(([t,x,y])=>({t,x,y,l:1}))}
let z=1,dx=0,dy=0,k,X,Y,drag,pending=null,boxes=[]
function save(){localStorage.setItem('mythic1',JSON.stringify(s));draw()}
function zoom(f){z=Math.min(4,Math.max(.65,z*f));draw()}
function pos(x,y){return [X+(x-y)*16*k,Y+(x+y-44)*9*k]}
function draw(){
k=Math.max(c.width/1672,c.height/941)*z;X=c.width/2+dx;Y=c.height/2+dy
g.clearRect(0,0,c.width,c.height);if(map.naturalWidth)g.drawImage(map,X-836*k,Y-470*k,1672*k,941*k)
h.textContent=['🪙','🪵','🪨','📘'].map((a,i)=>a+s.r[i]).join('   ')
if(pending!==null||drag?.b){g.strokeStyle='#ffffff55';for(let i=0;i<=44;i++){g.beginPath();g.moveTo(...pos(i,0));g.lineTo(...pos(i,44));g.moveTo(...pos(0,i));g.lineTo(...pos(44,i));g.stroke()}}
boxes=[]
for(let b of [...s.b].sort((a,b)=>a.x+a.y+size[a.t]-b.x-b.y-size[b.t])){
let n=size[b.t],w=n*36*k,[x,y]=pos(b.x+n,b.y+n),t=b.t
x-=w/2;y-=w*.95
if(art.naturalWidth)g.drawImage(art,t%4*art.width/4,Math.floor(t/4)*art.height/2,art.width/4,art.height/2,x,y,w,w)
boxes.push({x,y,w,b})
}}
onresize=()=>{c.width=innerWidth;c.height=innerHeight;draw()};onresize()
map.onload=art.onload=draw;map.src='map.png';art.src='buildings.png'
function modal(title,items){d.replaceChildren();let a=document.createElement('h3');a.textContent=title;d.append(a);for(let [label,fn] of [...items,['Đóng',()=>{}]]){let el=document.createElement('button');el.textContent=label;el.onclick=()=>{d.close();fn()};d.append(el)}d.showModal()}
function pay(l,fn){let cost=[100*l,50*l,30*l,2*l];if(cost.some((v,i)=>v>s.r[i]))return tip.textContent='Thiếu tài nguyên. Hãy học thêm để nhận thưởng!';s.r=s.r.map((v,i)=>v-cost[i]);fn();save();tip.textContent='Đã lưu thay đổi'}
function shop(){pending=null;draw();modal('Xây mới · 100 vàng, 50 gỗ, 30 đá, 2 tri thức',names.slice(1).map((v,i)=>[v,()=>{pending=i+1;tip.textContent='Chạm đất để đặt '+v+' · Chạm nhà để hủy';draw()}]))}
function valid(b){let n=size[b.t];return b.x>=0&&b.y>=0&&b.x+n<=44&&b.y+n<=44&&!s.b.some(a=>a!==b&&a.x<b.x+n&&a.y<b.y+n&&b.x<a.x+size[a.t]&&b.y<a.y+size[a.t])}
function cell(x,y){let a=(x-X)/(32*k),b=(y-Y)/(18*k)+22;return [a+b,b-a]}
c.onwheel=e=>zoom(e.deltaY>0?.91:1.1)
c.onpointerdown=e=>{if(drag)return;c.setPointerCapture(e.pointerId);let x=e.clientX,y=e.clientY,b=boxes.slice().reverse().find(a=>x>a.x&&x<a.x+a.w&&y>a.y&&y<a.y+a.w)?.b;drag={x,y,b,old:{...b},dx,dy,id:e.pointerId}}
c.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;let u=e.clientX-drag.x,v=e.clientY-drag.y,b=drag.b;if(Math.hypot(u,v)<5&&!drag.m)return;drag.m=true;if(b){b.x=drag.old.x+Math.round((u/32+v/18)/k);b.y=drag.old.y+Math.round((v/18-u/32)/k)}else{dx=Math.max(-700*k,Math.min(700*k,drag.dx+u));dy=Math.max(-390*k,Math.min(390*k,drag.dy+v))}draw()}
c.onpointercancel=()=>{if(drag?.b)Object.assign(drag.b,drag.old);drag=null;draw()}
c.onpointerup=e=>{if(!drag||drag.id!==e.pointerId)return;let {b,m,old}=drag;drag=null
if(m&&b){if(!valid(b)){Object.assign(b,old);tip.textContent='Vị trí không hợp lệ'}else tip.textContent='Đã di chuyển';save()}
else if(!m&&pending!==null){let t=pending,[x,y]=cell(e.clientX,e.clientY),n=size[t]/2,a={t,x:Math.round(x-n),y:Math.round(y-n),l:1};if(b){pending=null;tip.textContent='Đã hủy'}else if(valid(a)){pending=null;pay(1,()=>s.b.push(a))}else tip.textContent='Chọn ô trống trong lưới'}
else if(!m&&b){let l=b.l;modal(names[b.t]+' · Cấp '+l,l>=5?[]:[['Nâng cấp · 🪙'+100*l+' 🪵'+50*l+' 🪨'+30*l+' 📘'+2*l,()=>pay(l,()=>b.l++)]])}draw()}
function quiz(){let a=2+Math.floor(Math.random()*18),b=2+Math.floor(Math.random()*12),n=a*b;modal('Luyện tập mẫu · '+a+' × '+b+' = ?', [n,n+a,n-b,n+1].sort(()=>Math.random()-.5).map(v=>[v,()=>{if(v!==n){tip.textContent='Đáp án đúng là '+n;return} s.r=s.r.map((x,i)=>x+[100,50,30,2][i]);save();tip.textContent='Chính xác! +100 vàng, +50 gỗ, +30 đá, +2 tri thức'}]))}
