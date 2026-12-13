var q='-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Microsoft YaHei UI", sans-serif';var H='"SF Mono", "Menlo", "Consolas", "PingFang SC", monospace';function Z(e){return String(e??"").replace(/[&<>"']/g,o=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[o]||o)}function ie(e){return String(Math.max(0,Math.floor(Number(e)||0))).padStart(2,"0")}function se(e=new Date){return`${e.getFullYear()}-${ie(e.getMonth()+1)}-${ie(e.getDate())}`}function F(e,o,t,r,n,a){let s=Math.min(a,r/2,n/2);e.beginPath(),e.moveTo(o+s,t),e.arcTo(o+r,t,o+r,t+n,s),e.arcTo(o+r,t+n,o,t+n,s),e.arcTo(o,t+n,o,t,s),e.arcTo(o,t,o+r,t,s),e.closePath()}function le(e,o,t,r={}){let n=r.color||"rgba(128, 94, 62, 0.045)",a=r.count??480,s=r.seed??20261213;e.save(),e.fillStyle=n;for(let d=0;d<a;d+=1){s=s*1664525+1013904223>>>0;let i=s%o;s=s*1664525+1013904223>>>0;let y=s%t;e.fillRect(i,y,2,2)}e.restore()}function de(e,o,t,r=1,n="#E46835"){e.save(),e.translate(o,t),e.scale(r,r),e.fillStyle=n,e.beginPath(),e.ellipse(0,6,11,8.5,0,0,Math.PI*2),e.fill();for(let[a,s]of[[-11,-5],[-4,-10],[4,-10],[11,-5]])e.beginPath(),e.arc(a,s,3.8,0,Math.PI*2),e.fill();e.restore()}function pe(e){return!e||typeof Image>"u"?Promise.resolve(null):new Promise(o=>{let t=new Image;t.crossOrigin="anonymous",t.onload=()=>o(t),t.onerror=()=>o(null),t.src=e})}function ce(e){return new Promise((o,t)=>{e.toBlob(r=>{r?o(r):t(new Error("\u5BFC\u51FA\u56FE\u7247\u5931\u8D25"))},"image/png")})}function Se(e,o){let t=URL.createObjectURL(e),r=document.createElement("a");r.href=t,r.download=o,document.body.appendChild(r),r.click(),r.remove(),window.setTimeout(()=>URL.revokeObjectURL(t),4e3)}async function me(e,o,t,r=!1){var n;return!r&&((n=t==null?void 0:t.pet)!=null&&n.copyOrDownloadBlob)?t.pet.copyOrDownloadBlob(e,o):(Se(e,o),"downloaded")}var Te=new Uint32Array(256);(()=>{for(let e=0;e<256;e+=1){let o=e;for(let t=0;t<8;t+=1)o=(o&1)!==0?3988292384^o>>>1:o>>>1;Te[e]=o>>>0}})();var fe="momoyu-wave1-plugin-styles";function he(){if(typeof document>"u"||document.getElementById(fe))return;let e=document.createElement("style");e.id=fe,e.textContent=`
.cp-body:has(.w1-shell) {
  overflow: hidden !important;
  padding-bottom: 0 !important;
}
.w1-root {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: var(--cp-ink);
  font-size: 12px;
}
.w1-shell {
  height: 100%;
  min-height: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: var(--cp-ink);
  font-size: 12px;
}
.w1-scroll-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 12px;
  padding-right: 1px;
}
.w1-scroll-body::-webkit-scrollbar {
  width: 4px;
}
.w1-scroll-body::-webkit-scrollbar-thumb {
  background: var(--cp-scroll, rgba(114, 86, 56, 0.22));
  border-radius: 999px;
}
.w1-nowrap {
  white-space: nowrap !important;
  flex-shrink: 0 !important;
}
.w1-trust-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(44, 143, 93, 0.12);
  color: #1f6f46;
  font-size: 10.5px;
  font-weight: 700;
  white-space: nowrap;
}
[data-momoyu-theme="dark"] .w1-trust-pill,
[data-momoyu-theme="midnight"] .w1-trust-pill,
[data-momoyu-theme="forest"] .w1-trust-pill {
  color: #6ce0a2;
  background: rgba(69, 196, 134, 0.16);
}
.w1-trust-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #2c8f5d;
  flex-shrink: 0;
}
.w1-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 12px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
}
.w1-tabs.cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.w1-tabs.cols-4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.w1-tab {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink-2);
  padding: 5px 4px;
  border-radius: 9px;
  font: inherit;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: background 140ms ease, color 140ms ease;
}
.w1-tab.active {
  background: var(--cp-card);
  color: var(--cp-ink);
  box-shadow: 0 2px 6px rgba(62, 40, 18, 0.08);
}
.w1-input,
.w1-textarea,
.w1-select {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink);
  border-radius: 10px;
  padding: 6px 9px;
  font: inherit;
  font-size: 12px;
  line-height: 1.45;
  outline: none;
  transition: border-color 140ms ease, background 140ms ease;
}
.w1-input:focus,
.w1-textarea:focus,
.w1-select:focus {
  border-color: var(--cp-accent);
  background: var(--cp-card);
}
.w1-textarea {
  resize: vertical;
  min-height: 92px;
}
.w1-field-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.w1-field-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--cp-ink-2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.w1-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.w1-row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.w1-preview-wrap {
  width: 100%;
  border-radius: 14px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  padding: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.w1-preview-canvas {
  width: 100%;
  max-width: 170px;
  aspect-ratio: 3 / 4;
  border-radius: 10px;
  display: block;
  box-shadow: 0 8px 20px rgba(62, 40, 18, 0.10);
  background: #faf6ef;
}
.w1-act-bar {
  flex-shrink: 0;
  display: flex;
  gap: 6px;
  width: 100%;
  padding: 8px 0 9px;
  background: var(--cp-paper, #faf6ef);
  border-top: 1px solid var(--cp-border-strong);
}
.w1-act-bar .cp-btn {
  flex: 1;
  min-width: 0;
}
.w1-task-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 11px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  transition: border-color 140ms ease, background 140ms ease;
}
.w1-task-row.done {
  border-color: rgba(228, 104, 53, 0.34);
  background: rgba(228, 104, 53, 0.08);
}
.w1-check-btn {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  border: 1.5px solid var(--cp-border-strong);
  background: var(--cp-card);
  color: transparent;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  cursor: pointer;
  padding: 0;
  transition: all 140ms ease;
}
.w1-task-row.done .w1-check-btn {
  background: var(--cp-accent);
  border-color: var(--cp-accent);
  color: #ffffff;
}
.w1-task-main {
  flex: 1;
  min-width: 0;
}
.w1-task-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--cp-ink);
  word-break: break-word;
}
.w1-task-row.done .w1-task-title {
  text-decoration: line-through;
  opacity: 0.72;
}
.w1-task-meta {
  font-size: 10.5px;
  color: var(--cp-ink-2);
  margin-top: 1px;
}
.w1-icon-del {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink-3, var(--cp-ink-2));
  width: 22px;
  height: 22px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  flex-shrink: 0;
}
.w1-icon-del:hover {
  background: rgba(114, 86, 56, 0.12);
  color: var(--cp-ink);
}
.w1-ten-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 5px;
}
.w1-ten-cell {
  appearance: none;
  border: 1px dashed var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  border-radius: 10px;
  padding: 6px 2px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  font: inherit;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 140ms ease;
}
.w1-ten-cell.stamped {
  border-style: solid;
  border-color: rgba(228, 104, 53, 0.45);
  background: rgba(228, 104, 53, 0.12);
  color: #b84417;
}
.w1-matrix-36 {
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  gap: 4px;
}
.w1-m36-dot {
  appearance: none;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  height: 24px;
  border-radius: 6px;
  font: inherit;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  padding: 0;
}
.w1-m36-dot.active {
  border-color: var(--cp-accent);
  box-shadow: 0 0 0 1.5px rgba(228, 104, 53, 0.25);
  color: var(--cp-ink);
}
.w1-m36-dot.lv1 { background: rgba(228, 104, 53, 0.16); color: #9a3914; }
.w1-m36-dot.lv2 { background: rgba(228, 104, 53, 0.36); color: #6e260c; }
.w1-m36-dot.lv3 { background: #e46835; color: #ffffff; border-color: #e46835; }
.w1-item-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 72px 22px;
  gap: 4px;
  align-items: center;
}
.w1-swatch-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.w1-swatch-grid-4 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.w1-swatch-grid-4 .w1-swatch {
  justify-content: center;
  padding: 5px 8px;
  font-size: 11px;
}
.w1-swatch {
  appearance: none;
  border: 1.5px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink);
  border-radius: 999px;
  padding: 3px 7px;
  font: inherit;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.w1-swatch.active {
  border-color: var(--cp-accent);
  background: var(--cp-card);
  color: var(--cp-accent);
}
.w1-swatch-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid rgba(114, 86, 56, 0.28);
  flex-shrink: 0;
}
.w1-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 6px;
}
.w1-pager-txt {
  font-size: 11px;
  font-weight: 700;
  color: var(--cp-ink-2);
  font-variant-numeric: tabular-nums;
}
`,document.head.appendChild(e)}var J=[{id:"black",name:"\u5C0F\u9ED1\u732B",shortName:"\u5C0F\u9ED1",badge:"\u7EFF\u773C\u673A\u7075"},{id:"ragdoll",name:"\u5E03\u5076\u732B",shortName:"\u5E03\u5076",badge:"\u51B0\u84DD\u751C\u7738"},{id:"calico",name:"\u4E09\u82B1\u732B",shortName:"\u4E09\u82B1",badge:"\u6696\u6A58\u5976\u6CB9"}],ge=new Set(["black","ragdoll","calico"]);function W(e,o="ragdoll"){let t=String(e||"").trim().toLowerCase();return ge.has(t)?t:ge.has(o)?o:"ragdoll"}function ue(e,o="ragdoll"){let t=W(e,o);return J.find(r=>r.id===t)||J[1]}function ee(e,o){var n,a,s,d;let t=((a=(n=e==null?void 0:e.pet)==null?void 0:n.getContext)==null?void 0:a.call(n))||{},r=W(o||t.breed,"ragdoll");try{let y=(((d=(s=e==null?void 0:e.pet)==null?void 0:s.renderCatPortrait)==null?void 0:d.call(s,r,128,"none"))||"").match(/src="([^"]+)"/);if(y&&y[1])return{breed:r,src:y[1]}}catch{}return{breed:r,src:""}}var O=.55,z=.06;var te=.45;var be=[{id:"compact9",label:"9\u33A1 \u7D27\u51D1\u6B21\u5367",subtitle:"3.0 \xD7 3.0m",roomW:3,roomH:3,door:{wall:"bottom",offsetM:.25,widthM:.85,swingDir:"right"},window:{wall:"top",offsetM:.8,widthM:1.4},items:[{id:"f-bed",type:"bed15",name:"\u53CC\u4EBA\u5E8A",x:0,y:0,w:1.5,h:2,rot:0},{id:"f-desk",type:"desk12",name:"\u4E66\u684C",x:2.4,y:.15,w:.6,h:1.2,rot:90},{id:"f-chair",type:"chair",name:"\u4EBA\u4F53\u5DE5\u5B66\u6905",x:1.75,y:.45,w:.6,h:.6,rot:0},{id:"f-cat",type:"cattree",name:"\u732B\u722C\u67B6",x:2.35,y:2.35,w:.6,h:.6,rot:0}],cat:{visible:!0,breed:"ragdoll",x:1.65,y:1.65}},{id:"master14",label:"14\u33A1 \u6807\u51C6\u4E3B\u5367",subtitle:"4.2 \xD7 3.4m",roomW:4.2,roomH:3.4,door:{wall:"bottom",offsetM:.3,widthM:.85,swingDir:"right"},window:{wall:"right",offsetM:.75,widthM:1.8},items:[{id:"f-bed",type:"bed15",name:"\u53CC\u4EBA\u5E8A",x:1.9,y:.05,w:1.5,h:2,rot:0},{id:"f-night",type:"nightstand",name:"\u5E8A\u5934\u67DC",x:3.45,y:.05,w:.45,h:.45,rot:0},{id:"f-ward",type:"wardrobe",name:"\u8863\u67DC",x:.05,y:.05,w:.6,h:1.5,rot:90},{id:"f-desk",type:"desk12",name:"\u4E66\u684C",x:2.75,y:2.75,w:1.2,h:.6,rot:0},{id:"f-chair",type:"chair",name:"\u4EBA\u4F53\u5DE5\u5B66\u6905",x:3.05,y:2.1,w:.6,h:.6,rot:0},{id:"f-cat",type:"cattree",name:"\u732B\u722C\u67B6",x:.05,y:1.6,w:.6,h:.6,rot:0}],cat:{visible:!0,breed:"ragdoll",x:1.15,y:1.45}},{id:"studio22",label:"22\u33A1 \u72EC\u5C45\u4E00\u5C45\u5BA4",subtitle:"5.5 \xD7 4.0m",roomW:5.5,roomH:4,door:{wall:"left",offsetM:2.9,widthM:.85,swingDir:"up"},window:{wall:"top",offsetM:1.6,widthM:2.2},items:[{id:"f-bed",type:"bed18",name:"1.8m\u5927\u5E8A",x:3.6,y:.1,w:1.8,h:2,rot:0},{id:"f-night",type:"nightstand",name:"\u5E8A\u5934\u67DC",x:3.1,y:.1,w:.45,h:.45,rot:0},{id:"f-ward",type:"wardrobe",name:"\u8863\u67DC",x:.05,y:.05,w:1.5,h:.6,rot:0},{id:"f-sofa",type:"sofa",name:"\u5C0F\u6C99\u53D1",x:.05,y:1.3,w:.8,h:1.6,rot:90},{id:"f-desk",type:"desk14",name:"\u5927\u4E66\u684C",x:3.9,y:3.25,w:1.4,h:.7,rot:0},{id:"f-chair",type:"chair",name:"\u4EBA\u4F53\u5DE5\u5B66\u6905",x:4.3,y:2.6,w:.6,h:.6,rot:0},{id:"f-cat",type:"cattree",name:"\u732B\u722C\u67B6",x:2,y:.05,w:.6,h:.6,rot:0},{id:"f-lit",type:"litterbox",name:"\u732B\u7802\u76C6",x:1.9,y:3.5,w:.55,h:.45,rot:0}],cat:{visible:!0,breed:"black",x:2.1,y:1.75}}];function T(e){return Math.round((Number(e)||0)*100)/100}function Pe(e="master14"){var t;let o=be.find(r=>r.id===e)||be[1];return{schemaVersion:1,presetId:o.id,title:`${o.label}\u5E73\u9762\u5E03\u7F6E\u56FE`,roomW:o.roomW,roomH:o.roomH,door:{...o.door},window:{...o.window},items:o.items.map(r=>({...r})),cat:{visible:o.cat.visible,breed:W(o.cat.breed,"ragdoll"),x:o.cat.x,y:o.cat.y},selectedId:((t=o.items[0])==null?void 0:t.id)||null,showSignature:!0}}function G(e){var v,k,S,E,b,B,I;let o=Pe("master14"),t=e&&typeof e=="object"?e:{},r=T(Math.max(2,Math.min(10,Number(t.roomW)||o.roomW))),n=T(Math.max(2,Math.min(10,Number(t.roomH)||o.roomH))),a=["top","right","bottom","left"].includes((v=t.door)==null?void 0:v.wall)?t.door.wall:o.door.wall,s=T(Math.max(.7,Math.min(1.1,Number((k=t.door)==null?void 0:k.widthM)||.85))),d=(a==="top"||a==="bottom"?r:n)-s,i=T(Math.max(.05,Math.min(Math.max(.05,d),Number(((S=t.door)==null?void 0:S.offsetM)??o.door.offsetM)))),y=["top","right","bottom","left"].includes((E=t.window)==null?void 0:E.wall)?t.window.wall:o.window.wall,p=T(Math.max(.8,Math.min(3.2,Number((b=t.window)==null?void 0:b.widthM)||1.6))),c=(y==="top"||y==="bottom"?r:n)-p,l=T(Math.max(.1,Math.min(Math.max(.1,c),Number(((B=t.window)==null?void 0:B.offsetM)??o.window.offsetM)))),m=Array.isArray(t.items)?t.items.map((f,x)=>{let $=T(Math.max(.3,Math.min(r,Number(f.w)||.8))),X=T(Math.max(.3,Math.min(n,Number(f.h)||.6))),N=T(Math.max(0,Math.min(r-$,Number(f.x)||0))),Q=T(Math.max(0,Math.min(n-X,Number(f.y)||0)));return{id:String(f.id||`f-${x+1}`),type:String(f.type||"desk12"),name:String(f.name||"\u5BB6\u5177").slice(0,14),x:N,y:Q,w:$,h:X,rot:(Math.round(Number(f.rot)||0)%360+360)%360}}):o.items,g=t.cat||o.cat,w=T(Math.max(.05,Math.min(r-te-.05,Number(g.x??o.cat.x)))),u=T(Math.max(.05,Math.min(n-.35,Number(g.y??o.cat.y))));return{schemaVersion:1,presetId:String(t.presetId||"master14"),title:String(t.title||o.title).slice(0,24),roomW:r,roomH:n,door:{wall:a,offsetM:i,widthM:s,swingDir:((I=t.door)==null?void 0:I.swingDir)||o.door.swingDir},window:{wall:y,offsetM:l,widthM:p},items:m,cat:{visible:g.visible!==!1,breed:W(g.breed,"ragdoll"),x:w,y:u},selectedId:t.selectedId??null,showSignature:t.showSignature!==!1}}function Ee(e,o,t){let r=t.widthM||.85,n=t.offsetM||.3;if(t.wall==="bottom"){let d=n,i=o;return{hingeX:d,hingeY:i,radius:r,startAngle:-Math.PI/2,endAngle:0,closedEndX:d+r,closedEndY:i,openEndX:d,openEndY:i-r,bbox:{x:d,y:i-r,w:r,h:r}}}if(t.wall==="top"){let d=n;return{hingeX:d,hingeY:0,radius:r,startAngle:0,endAngle:Math.PI/2,closedEndX:d+r,closedEndY:0,openEndX:d,openEndY:r,bbox:{x:d,y:0,w:r,h:r}}}if(t.wall==="left"){let i=n+r;return{hingeX:0,hingeY:i,radius:r,startAngle:-Math.PI/2,endAngle:0,closedEndX:0,closedEndY:n,openEndX:r,openEndY:i,bbox:{x:0,y:n,w:r,h:r}}}let a=e,s=n+r;return{hingeX:a,hingeY:s,radius:r,startAngle:-Math.PI,endAngle:-Math.PI/2,closedEndX:e,closedEndY:n,openEndX:e-r,openEndY:s,bbox:{x:e-r,y:n,w:r,h:r}}}function we(e,o,t=.015){return e.x<o.x+o.w-t&&e.x+e.w>o.x+t&&e.y<o.y+o.h-t&&e.y+e.h>o.y+t}function Fe(e,o){let t=o.bbox,r=Math.max(e.x,t.x),n=Math.max(e.y,t.y),a=Math.min(e.x+e.w,t.x+t.w),s=Math.min(e.y+e.h,t.y+t.h);if(a-r<=.015||s-n<=.015)return!1;let d=Math.max(r,Math.min(o.hingeX,a)),i=Math.max(n,Math.min(o.hingeY,s));return Math.hypot(d-o.hingeX,i-o.hingeY)<o.radius-.015}function ye(e,o){let t=[e.type,o.type].sort().join(":");return t==="chair:desk12"||t==="chair:desk14"||t==="bed15:nightstand"||t==="bed18:nightstand"}function $e(e,o){let t=Math.min(e.y+e.h,o.y+o.h)-Math.max(e.y,o.y),r=Math.min(e.x+e.w,o.x+o.w)-Math.max(e.x,o.x);if(t>.2){if(e.x+e.w<=o.x+.001)return{axis:"x",gap:o.x-(e.x+e.w)};if(o.x+o.w<=e.x+.001)return{axis:"x",gap:e.x-(o.x+o.w)}}if(r>.2){if(e.y+e.h<=o.y+.001)return{axis:"y",gap:o.y-(e.y+e.h)};if(o.y+o.h<=e.y+.001)return{axis:"y",gap:e.y-(o.y+o.h)}}return null}function V(e){let o=G(e),t=Ee(o.roomW,o.roomH,o.door),r=new Set,n=new Set,a=new Set,s=[];for(let c of o.items)Fe(c,t)&&(r.add(c.id),s.push({level:"error",kind:"door",itemIds:[c.id],text:`\u6CE8\u610F\uFF1A${c.name}\u6321\u4F4F\u5F00\u95E8\u5566`}));let d=1/0;for(let c=0;c<o.items.length;c+=1)for(let l=c+1;l<o.items.length;l+=1){let m=o.items[c],g=o.items[l];if(we(m,g)){n.add(m.id),n.add(g.id),s.push({level:"error",kind:"overlap",itemIds:[m.id,g.id],text:`\u6CE8\u610F\uFF1A${m.name}\u4E0E${g.name}\u6446\u653E\u91CD\u53E0\u4E86`});continue}let w=$e(m,g);if(w&&w.gap>z&&!ye(m,g)&&(w.gap<d&&(d=w.gap),w.gap<O)){a.add(m.id),a.add(g.id);let u=Math.round(w.gap*100);s.push({level:"warn",kind:"aisle",itemIds:[m.id,g.id],gapCm:u,text:`${m.name}\u4E0E${g.name}\u8FC7\u9053\u4EC5 ${u}cm\uFF0C\u504F\u7A84`})}}for(let c of o.items){if(c.type!=="bed15"&&c.type!=="bed18"&&c.type!=="wardrobe")continue;let l=[{label:"\u5DE6\u5899",gap:c.x},{label:"\u53F3\u5899",gap:o.roomW-(c.x+c.w)},{label:"\u4E0A\u5899",gap:c.y},{label:"\u4E0B\u5899",gap:o.roomH-(c.y+c.h)}];for(let m of l)if(m.gap>z&&m.gap<O){if(o.items.some(u=>u.id!==c.id&&ye(c,u)&&!we(c,u))&&(m.label==="\u5DE6\u5899"||m.label==="\u53F3\u5899"))continue;m.gap<d&&(d=m.gap),a.add(c.id);let w=Math.round(m.gap*100);s.push({level:"warn",kind:"wall-aisle",itemIds:[c.id],gapCm:w,text:`${c.name}\u8DDD${m.label}\u4EC5 ${w}cm\uFF0C\u8FC7\u9053\u504F\u7A84`})}}let i=T(o.roomW*o.roomH),y=T(o.items.reduce((c,l)=>c+l.w*l.h,0)),p=s.length===0;return{ok:p,areaSqm:i,usedArea:y,freeRatioPct:i>0?Math.max(0,Math.round((i-y)/i*100)):0,doorGeom:t,doorConflictIds:r,overlapIds:n,narrowIds:a,warnings:s,minWalkAisleCm:Number.isFinite(d)?Math.round(d*100):null,summaryText:p?"\u653E\u5F97\u4E0B \xB7 \u5F00\u95E8\u96F6\u963B\u6321\uFF0C\u8FC7\u9053\u5BBD\u655E":s[0].text}}function ke(e,o){let t=e.items.find(l=>l.id===o);if(!t)return[];let r=[],n=0;for(let l of e.items)l.id!==t.id&&Math.min(t.y+t.h,l.y+l.h)-Math.max(t.y,l.y)>.12&&l.x+l.w<=t.x+.01&&(n=Math.max(n,l.x+l.w));let a=Math.max(0,t.x-n);a>z&&r.push({dir:"left",x1:n,y1:t.y+t.h/2,x2:t.x,y2:t.y+t.h/2,gapCm:Math.round(a*100),warn:a<O});let s=e.roomW;for(let l of e.items)l.id!==t.id&&Math.min(t.y+t.h,l.y+l.h)-Math.max(t.y,l.y)>.12&&l.x>=t.x+t.w-.01&&(s=Math.min(s,l.x));let d=Math.max(0,s-(t.x+t.w));d>z&&r.push({dir:"right",x1:t.x+t.w,y1:t.y+t.h/2,x2:s,y2:t.y+t.h/2,gapCm:Math.round(d*100),warn:d<O});let i=0;for(let l of e.items)l.id!==t.id&&Math.min(t.x+t.w,l.x+l.w)-Math.max(t.x,l.x)>.12&&l.y+l.h<=t.y+.01&&(i=Math.max(i,l.y+l.h));let y=Math.max(0,t.y-i);y>z&&r.push({dir:"top",x1:t.x+t.w/2,y1:i,x2:t.x+t.w/2,y2:t.y,gapCm:Math.round(y*100),warn:y<O});let p=e.roomH;for(let l of e.items)l.id!==t.id&&Math.min(t.x+t.w,l.x+l.w)-Math.max(t.x,l.x)>.12&&l.y>=t.y+t.h-.01&&(p=Math.min(p,l.y));let c=Math.max(0,p-(t.y+t.h));return c>z&&r.push({dir:"bottom",x1:t.x+t.w/2,y1:t.y+t.h,x2:t.x+t.w/2,y2:p,gapCm:Math.round(c*100),warn:c<O}),r}function oe(e,o,t,r="ragdoll"){let n=T(Math.max(2.2,Math.min(8,Number(e)||4.2))),a=T(Math.max(2.2,Math.min(8,Number(o)||3.4))),s=[];if(t.bed!==!1){let d=Math.min(1.5,n-.1),i=Math.min(2,a-.1);s.push({id:"q-bed",type:"bed15",name:"1.5m\u5E8A",x:T(Math.max(.05,n-d-.05)),y:.05,w:d,h:i,rot:0})}if(t.wardrobe!==!1&&s.push({id:"q-ward",type:"wardrobe",name:"1.5m\u8863\u67DC",x:.05,y:.05,w:Math.min(1.5,n-.1),h:.6,rot:0}),t.desk!==!1){let d=Math.min(1.2,n-.1);s.push({id:"q-desk",type:"desk12",name:"1.2m\u4E66\u684C",x:T(Math.max(.05,n-d-.05)),y:T(Math.max(.05,a-.65)),w:d,h:.6,rot:0})}return t.cattree!==!1&&s.push({id:"q-cat",type:"cattree",name:"\u732B\u722C\u67B6",x:.05,y:T(Math.max(.75,Math.min(a-1.55,1.25))),w:.6,h:.6,rot:0}),G({presetId:"quick",title:`\u79DF\u623F\u901F\u6D4B \xB7 ${n.toFixed(1)}\xD7${a.toFixed(1)}m`,roomW:n,roomH:a,door:{wall:"bottom",offsetM:.25,widthM:.85,swingDir:"right"},window:{wall:"right",offsetM:T(Math.max(.3,a*.25)),widthM:T(Math.min(1.6,a*.5))},items:s,cat:{visible:!0,breed:W(r,"ragdoll"),x:T(Math.max(.85,Math.min(n-.6,n*.36))),y:T(Math.max(.85,Math.min(a-.6,a*.48)))},selectedId:null,showSignature:!0})}function Be(e,o,t,r,n,a,s={}){let{isSelected:d,isConflict:i,isNarrow:y,scalePxPerM:p}=s;e.save(),e.fillStyle=i?"rgba(201, 75, 30, 0.14)":d?"#FFF8F1":"#FDFBF6",F(e,t,r,n,a,Math.min(8,n*.12,a*.12)),e.fill();let c=i?"rgba(201, 75, 30, 0.52)":"rgba(92, 76, 62, 0.42)";e.strokeStyle=c,e.lineWidth=Math.max(1,p*.012);let l=n>a;if(o.type==="bed15"||o.type==="bed18"){let f=Math.min(n,a)*.08;if(l){e.fillStyle=i?"rgba(201, 75, 30, 0.12)":"rgba(230, 218, 202, 0.65)",e.fillRect(t+2,r+2,Math.max(6,n*.06),a-4);let x=(a-f*3)/2,$=Math.min(n*.18,x*.65);F(e,t+n*.09,r+f,$,x,5),e.stroke(),F(e,t+n*.09,r+f*2+x,$,x,5),e.stroke(),e.beginPath(),e.moveTo(t+n*.36,r+4),e.lineTo(t+n*.36,r+a-4),e.stroke()}else{e.fillStyle=i?"rgba(201, 75, 30, 0.12)":"rgba(230, 218, 202, 0.65)",e.fillRect(t+2,r+2,n-4,Math.max(6,a*.06));let x=(n-f*3)/2,$=Math.min(a*.18,x*.65);F(e,t+f,r+a*.09,x,$,5),e.stroke(),F(e,t+f*2+x,r+a*.09,x,$,5),e.stroke(),e.beginPath(),e.moveTo(t+4,r+a*.36),e.lineTo(t+n-4,r+a*.36),e.stroke()}}else if(o.type==="wardrobe")e.save(),e.setLineDash([4,4]),e.beginPath(),n>=a?(e.moveTo(t+8,r+a*.5),e.lineTo(t+n-8,r+a*.5)):(e.moveTo(t+n*.5,r+8),e.lineTo(t+n*.5,r+a-8)),e.stroke(),e.restore(),e.beginPath(),n>=a?(e.moveTo(t+n*.5,r+2),e.lineTo(t+n*.5,r+a-2)):(e.moveTo(t+2,r+a*.5),e.lineTo(t+n-2,r+a*.5)),e.stroke();else if(o.type==="desk12"||o.type==="desk14"){let f=Math.min(n,a)*.12;F(e,t+f,r+f,n-f*2,a-f*2,3),e.stroke()}else if(o.type==="chair"){let f=t+n/2,x=r+a/2,$=Math.min(n,a)*.34;e.beginPath(),e.arc(f,x,$,0,Math.PI*2),e.stroke(),e.beginPath(),e.arc(f,x,$*1.18,Math.PI*.15,Math.PI*.85),e.stroke()}else if(o.type==="sofa"){let f=Math.min(n,a)*.16;n>=a?(e.strokeRect(t+3,r+3,n-6,f),e.strokeRect(t+3,r+3,f,a-6),e.strokeRect(t+n-f-3,r+3,f,a-6)):(e.strokeRect(t+3,r+3,f,a-6),e.strokeRect(t+3,r+3,n-6,f),e.strokeRect(t+3,r+a-f-3,n-6,f))}else o.type==="cattree"?(e.beginPath(),e.arc(t+n*.38,r+a*.4,Math.min(n,a)*.24,0,Math.PI*2),e.stroke(),e.beginPath(),e.arc(t+n*.68,r+a*.66,Math.min(n,a)*.18,0,Math.PI*2),e.stroke()):o.type==="litterbox"?(F(e,t+5,r+5,n-10,a-10,Math.min(n,a)*.25),e.stroke()):o.type==="nightstand"&&(e.beginPath(),e.arc(t+n/2,r+a/2,Math.min(n,a)*.22,0,Math.PI*2),e.stroke());e.strokeStyle=i?"#C94B1E":d?"#E46835":y?"#B85A32":"#3E332B",e.lineWidth=i||d?2.4:1.5,F(e,t,r,n,a,Math.min(8,n*.12,a*.12)),e.stroke();let m=t+n/2,g=r+a/2,w=Math.min(n,a),u=Math.max(9.5,Math.min(14,w*.22)),v=Math.max(8.5,Math.min(11.5,u*.84)),k=`${o.w.toFixed(2).replace(/\.00$/,"").replace(/(\.\d)0$/,"$1")}\xD7${o.h.toFixed(2).replace(/\.00$/,"").replace(/(\.\d)0$/,"$1")}m`;e.font=`750 ${u}px ${q}`;let S=e.measureText(o.name).width;e.font=`600 ${v}px ${H}`;let E=e.measureText(k).width,b=Math.min(n-6,Math.max(S,E)+10),B=a>=36,I=B?u+v+8:u+6;b>18&&a>=20&&(e.fillStyle=i?"rgba(255, 243, 239, 0.92)":"rgba(253, 251, 246, 0.88)",F(e,m-b/2,g-I/2,b,I,5),e.fill(),e.textAlign="center",e.textBaseline="middle",e.fillStyle=i?"#B53812":"#27201B",e.font=`750 ${u}px ${q}`,B?(e.fillText(o.name,m,g-v*.52,n-8),e.fillStyle=i?"#C94B1E":"#76695E",e.font=`600 ${v}px ${H}`,e.fillText(k,m,g+u*.56,n-8)):e.fillText(o.name,m,g,n-6)),e.restore()}async function Me(e,o,t,r={}){let n=G(o),a=V(n),s=!!r.compact,d=s?28:48,i=s?28:44,y=s?16:28,p=s?16:26,c=Math.max(80,t.w-d-y),l=Math.max(80,t.h-i-p),m=Math.min(c/n.roomW,l/n.roomH),g=n.roomW*m,w=n.roomH*m,u=t.x+d+(c-g)/2,v=t.y+i+(l-w)/2,k=h=>u+h*m,S=h=>v+h*m;e.save(),e.fillStyle="#FFFFFF",e.fillRect(u,v,g,w);for(let h=.5;h<n.roomW-.001;h+=.5){let M=Math.abs(h-Math.round(h))<.01;e.strokeStyle=M?"rgba(114, 86, 56, 0.14)":"rgba(114, 86, 56, 0.07)",e.lineWidth=M?1:.75,e.beginPath(),e.moveTo(k(h),v),e.lineTo(k(h),v+w),e.stroke()}for(let h=.5;h<n.roomH-.001;h+=.5){let M=Math.abs(h-Math.round(h))<.01;e.strokeStyle=M?"rgba(114, 86, 56, 0.14)":"rgba(114, 86, 56, 0.07)",e.lineWidth=M?1:.75,e.beginPath(),e.moveTo(u,S(h)),e.lineTo(u+g,S(h)),e.stroke()}e.strokeStyle="#3B3028",e.lineWidth=s?3.2:4.5,e.strokeRect(u,v,g,w);let E=n.window;if(e.save(),e.strokeStyle="#6E8FA8",e.lineWidth=s?4:5.5,e.beginPath(),E.wall==="top"||E.wall==="bottom"){let h=E.wall==="top"?v:v+w;e.moveTo(k(E.offsetM),h),e.lineTo(k(E.offsetM+E.widthM),h)}else{let h=E.wall==="left"?u:u+g;e.moveTo(h,S(E.offsetM)),e.lineTo(h,S(E.offsetM+E.widthM))}e.stroke(),e.strokeStyle="#FAF6EF",e.lineWidth=1.6,e.stroke(),e.restore();let b=a.doorGeom,B=a.doorConflictIds.size>0;if(e.save(),e.strokeStyle="#FAF6EF",e.lineWidth=s?5:6.5,e.beginPath(),e.moveTo(k(b.hingeX),S(b.hingeY)),e.lineTo(k(b.closedEndX),S(b.closedEndY)),e.stroke(),e.fillStyle=B?"rgba(201, 75, 30, 0.16)":"rgba(228, 104, 53, 0.08)",e.beginPath(),e.moveTo(k(b.hingeX),S(b.hingeY)),e.arc(k(b.hingeX),S(b.hingeY),b.radius*m,b.startAngle,b.endAngle,!1),e.closePath(),e.fill(),e.strokeStyle=B?"#C94B1E":"#C97B4B",e.lineWidth=B?2:1.5,e.setLineDash([5,4]),e.beginPath(),e.arc(k(b.hingeX),S(b.hingeY),b.radius*m,b.startAngle,b.endAngle,!1),e.stroke(),e.setLineDash([]),e.strokeStyle=B?"#C94B1E":"#3B3028",e.lineWidth=s?2.4:3.2,e.beginPath(),e.moveTo(k(b.hingeX),S(b.hingeY)),e.lineTo(k(b.openEndX),S(b.openEndY)),e.stroke(),!s){let h=(b.startAngle+b.endAngle)/2,M=k(b.hingeX)+Math.cos(h)*b.radius*m*.56,R=S(b.hingeY)+Math.sin(h)*b.radius*m*.56;e.fillStyle=B?"#B53812":"#8A674D",e.font=`700 10.5px ${q}`,e.textAlign="center",e.textBaseline="middle",e.fillText(B?"\u5F00\u95E8\u53D7\u963B":"\u5F00\u95E8\u533A",M,R)}e.restore();for(let h of n.items){let M=a.doorConflictIds.has(h.id)||a.overlapIds.has(h.id),R=a.narrowIds.has(h.id),A=!r.forExport&&n.selectedId===h.id;Be(e,h,k(h.x),S(h.y),h.w*m,h.h*m,{isSelected:A,isConflict:M,isNarrow:R,scalePxPerM:m})}if(!s&&!r.forExport&&n.selectedId){let h=ke(n,n.selectedId);for(let M of h){let R=M.warn?"#C94B1E":"#5E5146";e.save(),e.strokeStyle=R,e.lineWidth=M.warn?1.5:1.1,e.setLineDash([3,3]),e.beginPath(),e.moveTo(k(M.x1),S(M.y1)),e.lineTo(k(M.x2),S(M.y2)),e.stroke(),e.setLineDash([]);let A=k((M.x1+M.x2)/2),C=S((M.y1+M.y2)/2),D=`${M.gapCm}cm`;e.font=`750 10.5px ${H}`;let L=e.measureText(D).width+10;e.fillStyle=M.warn?"#C94B1E":"#FAF6EF",F(e,A-L/2,C-9,L,18,9),e.fill(),M.warn||(e.strokeStyle="rgba(114, 86, 56, 0.35)",e.lineWidth=1,F(e,A-L/2,C-9,L,18,9),e.stroke()),e.fillStyle=M.warn?"#FFFFFF":"#27201B",e.textAlign="center",e.textBaseline="middle",e.fillText(D,A,C+.5),e.restore()}}if(n.cat.visible){let h=W(n.cat.breed,"ragdoll"),M=ue(h,"ragdoll"),R=Math.max(s?26:36,te*m),A=R*.88,C=k(n.cat.x)+R/2,D=S(n.cat.y)+A/2;e.save(),e.fillStyle="rgba(228, 104, 53, 0.14)",e.beginPath(),e.ellipse(C,D+A*.08,R*.56,A*.44,0,0,Math.PI*2),e.fill(),e.strokeStyle="rgba(228, 104, 53, 0.52)",e.lineWidth=1.3,e.setLineDash([3,2]),e.stroke(),e.setLineDash([]);let L=r.catArtMap&&r.catArtMap[h]||r.catImageSrc||"",Y=await pe(L);if(Y){let j=Math.min(R*.96/Y.width,A*.96/Y.height),U=Y.width*j,_=Y.height*j;e.drawImage(Y,C-U/2,D-_/2,U,_)}else de(e,C,D,s?.65:.9,"#E46835");if(!s){let j=`${M.shortName} 45cm \u6BD4\u4F8B\u53C2\u8003`;e.font=`700 10px ${q}`;let U=e.measureText(j).width+10,_=D+A*.52+8;e.fillStyle="rgba(250, 246, 239, 0.94)",F(e,C-U/2,_-8,U,16,8),e.fill(),e.strokeStyle="rgba(228, 104, 53, 0.34)",e.lineWidth=1,F(e,C-U/2,_-8,U,16,8),e.stroke(),e.fillStyle="#B84417",e.textAlign="center",e.textBaseline="middle",e.fillText(j,C,_+.5)}e.restore()}e.save(),e.strokeStyle="#76695E",e.fillStyle="#4B3E34",e.lineWidth=1.1;let I=s?12:18,f=5,x=v-I;e.beginPath(),e.moveTo(u,x),e.lineTo(u+g,x),e.moveTo(u,x-f),e.lineTo(u,x+f),e.moveTo(u+g,x-f),e.lineTo(u+g,x+f),e.stroke();let $=`${n.roomW.toFixed(2)} m`;e.font=`750 ${s?10:12}px ${H}`;let X=e.measureText($).width+10;e.fillStyle="#FAF6EF",e.fillRect(u+g/2-X/2,x-8,X,16),e.fillStyle="#27201B",e.textAlign="center",e.textBaseline="middle",e.fillText($,u+g/2,x);let N=u-I;e.beginPath(),e.moveTo(N,v),e.lineTo(N,v+w),e.moveTo(N-f,v),e.lineTo(N+f,v),e.moveTo(N-f,v+w),e.lineTo(N+f,v+w),e.stroke();let Q=`${n.roomH.toFixed(2)} m`;e.save(),e.translate(N,v+w/2),e.rotate(-Math.PI/2);let ae=e.measureText(Q).width+10;return e.fillStyle="#FAF6EF",e.fillRect(-ae/2,-8,ae,16),e.fillStyle="#27201B",e.textAlign="center",e.textBaseline="middle",e.fillText(Q,0,0),e.restore(),e.restore(),e.restore(),{originX:u,originY:v,pxPerM:m,roomPxW:g,roomPxH:w,evalRes:a}}async function ve(e,o,t={}){let r=e.getContext("2d");if(!r)return null;let n=e.width,a=e.height;return r.clearRect(0,0,n,a),r.fillStyle="#FAF6EF",r.fillRect(0,0,n,a),Me(r,o,{x:0,y:0,w:n,h:a},t)}async function Ae(e,o,t={}){let r=G(o),n=V(r),a=r.roomH>r.roomW*1.08,s=a?900:1200,d=a?1200:900;e.width=s,e.height=d;let i=e.getContext("2d");if(!i)return;i.fillStyle="#FAF6EF",i.fillRect(0,0,s,d),le(i,s,d,{count:380,seed:20260404}),i.strokeStyle="rgba(114, 86, 56, 0.24)",i.lineWidth=1.8,F(i,28,28,s-56,d-56,18),i.stroke(),i.fillStyle="#27201B",i.font=`850 28px ${q}`,i.textAlign="left",i.textBaseline="middle",i.fillText(r.title||"\u79DF\u623F\u5C3A\u5BF8\u6446\u5BB6\u5177\u5E73\u9762\u56FE",56,68),i.fillStyle="#76695E",i.font=`650 15px ${H}`,i.fillText(`${r.roomW.toFixed(2)} m \xD7 ${r.roomH.toFixed(2)} m \xB7 \u5B9E\u6D4B\u9762\u79EF ${n.areaSqm.toFixed(2)} \u33A1 \xB7 \u5BB6\u5177 ${r.items.length} \u4EF6`,56,102);let y=n.ok?"\u2713 \u5F00\u95E8\u96F6\u963B\u6321 \xB7 \u8FC7\u9053\u5BBD\u655E":`\u26A0 ${n.warnings[0].text}`;i.font=`750 15px ${q}`;let p=Math.min(460,i.measureText(y).width+32),c=s-56-p,l=54;i.fillStyle=n.ok?"rgba(44, 143, 93, 0.13)":"rgba(201, 75, 30, 0.14)",F(i,c,l,p,38,19),i.fill(),i.strokeStyle=n.ok?"rgba(44, 143, 93, 0.36)":"rgba(201, 75, 30, 0.45)",i.lineWidth=1.4,F(i,c,l,p,38,19),i.stroke(),i.fillStyle=n.ok?"#1F6F46":"#B53812",i.textAlign="center",i.fillText(y,c+p/2,l+19.5,p-16),i.strokeStyle="rgba(114, 86, 56, 0.16)",i.lineWidth=1.2,i.beginPath(),i.moveTo(56,126),i.lineTo(s-56,126),i.stroke();let m=a?210:178,g={x:44,y:136,w:s-88,h:d-136-m-36};await Me(i,r,g,{...t,forExport:!0,compact:!1});let w=d-m-22;i.fillStyle="#F2EBE0",F(i,56,w,s-112,m-18,16),i.fill(),i.strokeStyle="rgba(114, 86, 56, 0.16)",i.lineWidth=1.2,F(i,56,w,s-112,m-18,16),i.stroke(),i.textAlign="left",i.fillStyle="#27201B",i.font=`800 15px ${q}`,i.fillText("\u5BB6\u5177\u5C3A\u5BF8\u6E05\u5355 & \u7A7A\u95F4\u6821\u9A8C",76,w+26);let u=a?2:3,k=(s-152)/u,S=r.items.slice(0,a?8:9);i.font=`600 13.5px ${q}`,S.forEach((E,b)=>{let B=b%u,I=Math.floor(b/u),f=76+B*k,x=w+54+I*28,$=n.doorConflictIds.has(E.id)||n.overlapIds.has(E.id);i.fillStyle=$?"#C94B1E":"#5E5146",i.fillText(`\u2022 ${E.name}  ${E.w.toFixed(2)}\xD7${E.h.toFixed(2)}m${$?"\uFF08\u51B2\u7A81\uFF09":""}`,f,x,k-12)}),r.showSignature!==!1&&(i.textAlign="right",i.fillStyle="#8A7B6D",i.font=`600 12.5px ${H}`,i.fillText("\u6BD4\u4F8B\u7F51\u683C 0.5m \xB7 \u6478\u6478\u9C7C\u5C0F\u4F5C\u574A",s-76,w+m-36))}async function xe(e,o={}){let t=document.createElement("canvas");return await Ae(t,e,o),ce(t)}var We="https://lingjidan.cn/tools/room/",P={roomW:4.2,roomH:3.4,breed:"ragdoll",flags:{bed:!0,desk:!0,wardrobe:!0,cattree:!0}},re=!1,ne=null;function Ie(){he();let e="momoyu-wave2-quickroom-styles";if(typeof document>"u"||document.getElementById(e))return;let o=document.createElement("style");o.id=e,o.textContent=`
.qr-check-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.qr-toggle-pill {
  appearance: none;
  border: 1px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  height: 28px;
  padding: 0 7px;
  border-radius: 9px;
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.qr-toggle-pill.active {
  border-color: var(--cp-accent);
  background: var(--cp-card);
  color: var(--cp-ink);
  box-shadow: 0 2px 6px rgba(228, 104, 53, 0.12);
}
.qr-stage-box {
  border-radius: 13px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.qr-canvas {
  width: 100%;
  height: 142px;
  border-radius: 9px;
  display: block;
  background: #faf6ef;
  border: 1px solid rgba(114, 86, 56, 0.16);
}
.qr-verdict {
  padding: 6px 9px;
  border-radius: 9px;
  font-size: 11.5px;
  font-weight: 750;
  line-height: 1.4;
}
.qr-verdict.ok {
  background: rgba(44, 143, 93, 0.13);
  color: #1f6f46;
}
.qr-verdict.warn {
  background: rgba(201, 75, 30, 0.14);
  color: #b53812;
}
[data-momoyu-theme="dark"] .qr-verdict.ok,
[data-momoyu-theme="midnight"] .qr-verdict.ok,
[data-momoyu-theme="forest"] .qr-verdict.ok {
  color: #7ee3ad;
  background: rgba(44, 143, 93, 0.22);
}
[data-momoyu-theme="dark"] .qr-verdict.warn,
[data-momoyu-theme="midnight"] .qr-verdict.warn,
[data-momoyu-theme="forest"] .qr-verdict.warn {
  color: #f5a26b;
  background: rgba(228, 104, 53, 0.22);
}
`,document.head.appendChild(o)}async function Re(e){re||(ne||(ne=e.storage.load(P).then(o=>{var t,r,n,a;o&&typeof o=="object"&&(P={roomW:Number(o.roomW)||4.2,roomH:Number(o.roomH)||3.4,breed:W(o.breed,"ragdoll"),flags:{bed:((t=o.flags)==null?void 0:t.bed)!==!1,desk:((r=o.flags)==null?void 0:r.desk)!==!1,wardrobe:((n=o.flags)==null?void 0:n.wardrobe)!==!1,cattree:((a=o.flags)==null?void 0:a.cattree)!==!1}}),re=!0}).catch(()=>{re=!0})),await ne)}function K(e,o){var i,y;Ie();let t=oe(P.roomW,P.roomH,P.flags,P.breed),r=V(t),n=ee(o,P.breed),a=[{key:"bed",label:"1.5m \u53CC\u4EBA\u5E8A"},{key:"wardrobe",label:"1.5m \u8863\u67DC"},{key:"desk",label:"1.2m \u4E66\u684C"},{key:"cattree",label:"\u732B\u722C\u67B6"}];e.innerHTML=`
    <div class="w1-shell">
      <div class="cp-row" style="justify-content:space-between;align-items:center;gap:6px;flex-shrink:0;">
        <button type="button" class="cp-btn cp-btn-ghost w1-nowrap" id="btn-qr-back" style="padding:5px 9px;">\u2039 \u767E\u5B9D\u7BB1</button>
        <strong style="font-size:12.5px;white-space:nowrap;">\u79DF\u623F\u901F\u6D4B\u653E\u4E0D\u653E\u5F97\u4E0B</strong>
        <span class="w1-trust-pill"><span class="w1-trust-dot"></span>${r.areaSqm.toFixed(1)}\u33A1</span>
      </div>

      <div class="w1-scroll-body">
        <div class="cp-card" style="padding:9px;display:flex;flex-direction:column;gap:7px;">
          <div class="w1-grid-2">
            <div class="w1-field-row">
              <label class="w1-field-label" for="qr-in-w">\u623F\u5BBD\uFF08\u7C73\uFF09</label>
              <input id="qr-in-w" type="number" class="w1-input" min="2.2" max="8.0" step="0.1" value="${P.roomW.toFixed(1)}" />
            </div>
            <div class="w1-field-row">
              <label class="w1-field-label" for="qr-in-h">\u623F\u957F\uFF08\u7C73\uFF09</label>
              <input id="qr-in-h" type="number" class="w1-input" min="2.2" max="8.0" step="0.1" value="${P.roomH.toFixed(1)}" />
            </div>
          </div>

          <div class="w1-field-label"><span>\u52FE\u9009\u60F3\u653E\u7684\u5BB6\u5177</span><span>\u81EA\u52A8\u6D4B\u95E8\u5F27\u4E0E\u8FC7\u9053</span></div>
          <div class="qr-check-grid">
            ${a.map(p=>`<button type="button" class="qr-toggle-pill w1-nowrap ${P.flags[p.key]?"active":""}" data-qr-flag="${p.key}">${P.flags[p.key]?"\u2713 ":""}${Z(p.label)}</button>`).join("")}
          </div>
        </div>

        <div class="qr-stage-box">
          <canvas id="qr-preview-canvas" class="qr-canvas" width="600" height="356"></canvas>
          <div class="qr-verdict ${r.ok?"ok":"warn"}">${Z(r.summaryText)}</div>
          <div class="w1-tabs" role="group" aria-label="\u5207\u636245cm\u6BD4\u4F8B\u5C0F\u732B">
            ${J.map(p=>`<button type="button" class="w1-tab ${P.breed===p.id?"active":""}" data-qr-breed="${p.id}">${Z(p.name)}\u6BD4\u4F8B</button>`).join("")}
          </div>
        </div>
      </div>

      <div class="w1-act-bar">
        <button type="button" class="cp-btn primary w1-nowrap" id="btn-qr-save">\u4FDD\u5B58\u5E73\u9762\u56FE</button>
        <a class="cp-btn w1-nowrap" id="btn-qr-web" href="${We}" target="_blank" rel="noreferrer" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center;">\u7F51\u9875\u7CBE\u7EC6\u62D6\u62FD \u203A</a>
      </div>
    </div>
  `;let s=e.querySelector("#qr-preview-canvas");s&&ve(s,t,{compact:!0,catImageSrc:n.src}),(i=e.querySelector("#btn-qr-back"))==null||i.addEventListener("click",()=>{let p=document.getElementById("cp-toast");p&&(p.textContent="",p.classList.add("hidden"),p.classList.remove("show","err","error")),o.ui.goBackToToolbox()});let d=(p,c)=>{var l;(l=e.querySelector(p))==null||l.addEventListener("change",m=>{let g=Number(m.target.value);Number.isFinite(g)&&(P[c]=Math.max(2.2,Math.min(8,Math.round(g*10)/10)),o.storage.save(P),K(e,o))})};d("#qr-in-w","roomW"),d("#qr-in-h","roomH"),e.querySelectorAll("[data-qr-flag]").forEach(p=>{p.addEventListener("click",()=>{let c=p.dataset.qrFlag;P.flags[c]=!P.flags[c],o.storage.save(P),o.pet.playSound("boop"),K(e,o)})}),e.querySelectorAll("[data-qr-breed]").forEach(p=>{p.addEventListener("click",()=>{P.breed=W(p.dataset.qrBreed,"ragdoll"),o.storage.save(P),K(e,o)})}),(y=e.querySelector("#btn-qr-save"))==null||y.addEventListener("click",async()=>{try{let p=oe(P.roomW,P.roomH,P.flags,P.breed),c=ee(o,P.breed),l=await xe(p,{catImageSrc:c.src}),m=await me(l,`\u6478\u6478\u9C7C-\u623F\u95F4\u5E73\u9762\u56FE-${se()}.png`,o,!0);o.pet.playSound("bell"),o.pet.showToast(m==="copied"?"\u9AD8\u6E05\u5E73\u9762\u56FE\u5DF2\u590D\u5236":"\u9AD8\u6E05\u5E73\u9762\u56FE\u5DF2\u4FDD\u5B58")}catch(p){o.pet.showToast(`\u4FDD\u5B58\u5931\u8D25\uFF1A${(p==null?void 0:p.message)||p}`,!0)}})}var Ce={id:"room-layout-sim",version:"1.0.0",renderView(e,o){Re(o).then(()=>{K(e,o)})}},Qe=Ce;export{Qe as default};
