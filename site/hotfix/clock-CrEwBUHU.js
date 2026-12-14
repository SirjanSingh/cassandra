// Clock for the canvas scenes. On the hero desk it runs on real time, as before.
// The "What Cassandra checks" section (#how) is pinned while you scroll: the four
// cards come in one after another and each card's drawing follows the scroll.
var mc=typeof MessageChannel<`u`?new MessageChannel:null,mq=[];mc&&(mc.port1.onmessage=()=>{let e=mq.shift();e&&e()});
var tick=()=>new Promise(e=>{mc?(mq.push(e),mc.port2.postMessage(0)):setTimeout(e,0)});
var e=class{live=new Set;rate=1;paused=!1;host;virtual=!1;realtime=!1;now=0;items=[];waits=0;noHold=!1;
constructor(e){this.host=e;try{this.virtual=!!(e.closest&&e.closest(`#how`))&&!matchMedia(`(prefers-reduced-motion: reduce)`).matches&&typeof Animation<`u`}catch{this.virtual=!1}}
anim=(e,t,n)=>{if(this.virtual&&!this.realtime)return this.vanim(e,t,n);let r=e.animate(t,{fill:`forwards`,...n});r.playbackRate=this.rate,this.paused&&r.pause(),this.live.add(r);let i=()=>this.live.delete(r);return r.finished.then(i,i),r};
wait=e=>{if(this.virtual&&!this.realtime){this.waits++===0&&(e=0);return this.item(null,e,e>=2e3).p}return t(this.anim(this.host,[{opacity:1},{opacity:1}],{duration:e,fill:`none`}))};
item(e,t,n){let r,i=new Promise(e=>r=e),a={a:e,start:this.now,end:this.now+t,total:t,hold:!!n,done:!1,res:r,p:i};return this.items.push(a),a}
vanim(e,t,n={}){let r=e.animate(t,{fill:`forwards`,...n});r.pause();let i=null;try{i=r.effect.getComputedTiming()}catch{}let a=i&&isFinite(i.endTime)?i.endTime:(n.delay||0)+(n.duration||0),o=this.item(r,a,!1);try{r.currentTime=0}catch{}Object.defineProperty(r,`finished`,{configurable:!0,value:o.p});let s=r.cancel.bind(r);return r.cancel=()=>{s(),o.cut=!0,this.settle(o)},r}
settle(e){e.done||(e.done=!0,e.res())}
seek(){for(let e of this.items)if(e.a&&!e.cut)try{e.a.currentTime=Math.max(0,Math.min(e.total,this.now-e.start))}catch{}}
async advance(e){for(let t=0;t<5e3;t++){let t=1/0;for(let e of this.items)!e.done&&(!e.hold||this.noHold)&&e.end<t&&(t=e.end);if(t>e){e>this.now&&(this.now=e),this.seek();return}t>this.now&&(this.now=t),this.seek();for(let e of this.items)!e.done&&(!e.hold||this.noHold)&&e.end<=this.now&&this.settle(e);this.items=this.items.filter(e=>!e.done),await tick()}}
setRate=e=>{this.virtual||(this.rate=e,this.live.forEach(t=>t.playbackRate=e))};
setPaused=e=>{this.virtual||e!==this.paused&&(this.paused=e,this.live.forEach(t=>e?t.pause():t.play()))}},
t=e=>e.finished.then(()=>void 0,()=>void 0);
function n(e,t,n){Object.assign(t.style,n),e.cancel()}
// Pinned "What Cassandra checks" section. When the section reaches the screen it
// stays in place; each further bit of scrolling brings in the next card, and the
// page carries on once all four are shown. Wide screens keep the card grid; on
// screens too short for the grid the cards come in as a stack, one over another.
var PIN=null;
var clamp=e=>Math.min(1,Math.max(0,e)),ease=e=>1-Math.pow(1-clamp(e),3);
function pinBg(e){let t=[];for(let n=e;n&&n.nodeType===1;n=n.parentElement){let e=(getComputedStyle(n).backgroundColor.match(/[\d.]+/g)||[]).map(Number);if(e.length<3)continue;let r=e.length>3?e[3]:1;if(r<=0)continue;t.push([e[0],e[1],e[2],r]);if(r>=1)break}let n=[11,16,25];for(let e=t.length-1;e>=0;e--){let[r,i,a,o]=t[e];n=[r*o+n[0]*(1-o),i*o+n[1]*(1-o),a*o+n[2]*(1-o)]}return`rgb(${n.map(Math.round).join(`,`)})`}
function pinNavH(){let e=document.getElementById(`nav`);if(!e)return 0;let t=getComputedStyle(e).position;return t===`fixed`||t===`sticky`?e.getBoundingClientRect().height:0}
function pinWrapTop(){return PIN.spacer.getBoundingClientRect().top-PIN.wH}
function pinY(){return Math.min(PIN.L,Math.max(0,PIN.T-pinWrapTop()))}
function pinQ(e,t){return e<1?0:clamp((t-(e-1)*PIN.S)/PIN.S)}
// How far card i's drawing should have got, 0 to 1.
function pinDraw(e){if(!PIN||PIN.mode===`off`)return null;if(e<=0){let e=PIN.vh*.92,t=pinWrapTop();return clamp((e-t)/Math.max(1,e-PIN.T))}return clamp((pinQ(e,pinY())-.15)/.7)}
function pinApply(){let e=PIN;if(!e||e.mode===`off`)return;let t=pinY(),n=e.rows.map((n,r)=>r?ease(pinQ(r,t)):1);e.rows.forEach((t,r)=>{let i=n[r],a=r+1<n.length?n[r+1]:0;if(e.mode===`deck`){t.style.transform=`translateY(${((1-i)*(e.lH+12)).toFixed(1)}px) scale(${(1-.04*a).toFixed(4)})`,t.style.opacity=String(Math.max(0,1-1.6*a).toFixed(3)),t.style.zIndex=String(r+1)}else t.style.transform=r?`translateY(${((1-i)*26).toFixed(1)}px)`:``,t.style.opacity=r?String((.14+.86*i).toFixed(3)):``}),e.subs.forEach(e=>e())}
function pinLayout(e){let t=PIN;if(!t)return;let n=innerWidth,r=innerHeight;if(!e&&n===t.w&&Math.abs(r-t.vh)<160)return;t.w=n,t.vh=r;let{how:i,wrap:a,rows:o,spacer:s}=t;i.classList.remove(`pin-on`,`pin-deck`),t.ledger.style.maxWidth=``,t.ledger.style.marginInline=``,s.style.height=`0px`,o.forEach(e=>{e.style.transform=``,e.style.opacity=``,e.style.zIndex=``});let c=pinNavH(),l=r-c-24,u=`grid`;i.classList.add(`pin-on`);let d=a.getBoundingClientRect().height;if(d>l){i.classList.add(`pin-deck`),u=`deck`;for(let e of[0,640,560,480,420,360]){t.ledger.style.maxWidth=e?e+`px`:``,t.ledger.style.marginInline=e?`auto`:``,d=a.getBoundingClientRect().height;if(d<=l)break}d>l&&(i.classList.remove(`pin-on`,`pin-deck`),t.ledger.style.maxWidth=``,t.ledger.style.marginInline=``,u=`off`)}t.mode=u;if(u===`off`){t.L=0,t.subs.forEach(e=>e());return}t.wH=d,t.lH=t.ledger.getBoundingClientRect().height,t.T=Math.round(c+Math.max(12,(r-c-d)/2)),i.style.setProperty(`--pin-top`,t.T+`px`),i.style.setProperty(`--pin-bg`,pinBg(i)),t.S=Math.round(r*.5),t.L=t.S*(o.length-1)+Math.round(r*.3),s.style.height=t.L+`px`,pinApply()}
function pinSetup(){if(PIN)return;let e=document.getElementById(`how`);if(!e)return;try{if(matchMedia(`(prefers-reduced-motion: reduce)`).matches)return}catch{}let t=e.querySelector(`:scope > .wrap`),n=t&&t.querySelector(`.ledger`);if(!n)return;let r=[...n.children].filter(e=>e.classList.contains(`ledger-row`));if(r.length<2)return;let i=document.createElement(`style`);i.textContent=`#how .ledger-row,#how .sec-head{transition:none!important;animation:none!important}#how.pin-on>.wrap{position:sticky;top:var(--pin-top,0px)}#how.pin-deck .ledger{display:grid!important;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto!important;overflow:hidden;padding-bottom:0}#how.pin-deck .ledger>.ledger-row{grid-area:1/1!important;margin:0!important;background:var(--pin-bg);transform-origin:50% 0;will-change:transform}#how .pin-spacer{pointer-events:none}`,document.head.appendChild(i),r.forEach(e=>e.classList.add(`in`)),e.querySelector(`.sec-head`)?.classList.add(`in`);let a=document.createElement(`div`);a.className=`pin-spacer`,a.setAttribute(`aria-hidden`,`true`),t.after(a),PIN={how:e,wrap:t,ledger:n,rows:r,spacer:a,mode:`off`,T:0,L:0,S:1,vh:0,wH:0,lH:0,w:0,subs:new Set};let o=0,s=()=>{o||(o=requestAnimationFrame(()=>{o=0,pinApply()}))};addEventListener(`scroll`,s,{passive:!0}),addEventListener(`resize`,()=>pinLayout(!1),{passive:!0}),pinLayout(!0);let c=0,l=0,u=()=>{clearTimeout(l),l=setTimeout(()=>{c++<30&&pinLayout(!0)},120)};try{let e=new ResizeObserver(u);r.forEach(t=>e.observe(t,{box:`border-box`}))}catch{}document.fonts&&document.fonts.ready.then(()=>pinLayout(!0)),addEventListener(`load`,()=>pinLayout(!0))}
typeof document<`u`&&(document.readyState===`loading`?document.addEventListener(`DOMContentLoaded`,pinSetup):pinSetup());
// Scroll driver for one card's scene inside #how.
function s(e,t){let n=!1,r=()=>e.classList.toggle(`dk-off`,!n||document.hidden);new IntersectionObserver(([e])=>{n=e.isIntersecting,r()},{rootMargin:`60px`}).observe(e),document.addEventListener(`visibilitychange`,r),r();
let ix=-1;if(PIN){let t=e.closest(`.ledger-row`);ix=PIN.rows.indexOf(t)}
let i=0,a=0,o=0,c=!1,l=!1,u=!1,d=()=>t.items.find(e=>e.hold&&!e.done),
f=async()=>{for(let e=0;e<600&&!d();e++)await t.advance(t.now+500)},
p=async()=>{await f();let e=d();if(!e)return!1;e.hold=!1,await t.advance(e.end+740),i=t.now;return!0},
m=()=>innerHeight||document.documentElement.clientHeight||1,
below=()=>PIN&&PIN.mode!==`off`&&ix>=0?PIN.how.getBoundingClientRect().top>m():e.getBoundingClientRect().top>m(),
h=()=>{if(ix>=0){let e=pinDraw(ix);if(e!==null)return e}let t=e.getBoundingClientRect(),n=m(),r=document.scrollingElement||document.documentElement;return r.scrollTop+n>=r.scrollHeight-4&&t.top<n?1:Math.min(1,Math.max(0,(.92*n-t.top)/(.6*n)))},
g=async()=>{if(!c)return;if(l){u=!0;return}l=!0;try{do{u=!1;if(o>0&&below()){e.style.visibility=`hidden`;try{await p(),o=0}finally{e.style.visibility=``}}let n=h();n>o&&(o=n,await t.advance(i+n*a))}while(u)}finally{l=!1}},
_=0,v=()=>{_||(_=requestAnimationFrame(()=>{_=0,g()}))};
addEventListener(`scroll`,v,{passive:!0}),addEventListener(`resize`,v,{passive:!0}),PIN&&PIN.subs.add(v);
tick().then(async()=>{e.style.visibility=`hidden`;try{await t.advance(0);let z=t.now;await f();let n=d();if(!n){t.noHold=!0;let e=performance.now(),n=t.now,r=()=>t.advance(n+performance.now()-e).then(()=>requestAnimationFrame(r));r();return}a=n.start-z,await p(),c=!0}finally{e.style.visibility=``}g()})}
function r(e,t,n){if(t.virtual)return s(e,t);let r=!1,i=()=>{let n=!r||document.hidden;t.setPaused(n),e.classList.toggle(`dk-off`,n)};new IntersectionObserver(([e])=>{r=e.isIntersecting,r&&n?.(),i()},{rootMargin:`60px`}).observe(e),document.addEventListener(`visibilitychange`,i),i()}
function i(e,t,{rate:n=2.2,ms:r=2400}={}){let i;t.virtual&&document.addEventListener(`click`,()=>{t.realtime=!1});e.addEventListener(`click`,a=>{let o=e.getBoundingClientRect(),s=document.createElement(`i`);s.className=`dk-ring`,s.style.left=`${a.clientX-o.left}px`,s.style.top=`${a.clientY-o.top}px`,e.appendChild(s),setTimeout(()=>s.remove(),650);if(t.virtual){t.realtime=!0,setTimeout(()=>{t.realtime=!1},0);return}t.setRate(n),clearTimeout(i),i=window.setTimeout(()=>t.setRate(1),r)})}
export{i as a,n as i,t as n,r,e as t};
