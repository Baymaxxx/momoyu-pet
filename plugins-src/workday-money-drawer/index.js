var M='-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Microsoft YaHei UI", sans-serif';var me='"SF Mono", "Menlo", "Consolas", "PingFang SC", monospace';function N(e){return String(e??"").replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t]||t)}function ae(e){return String(Math.max(0,Math.floor(Number(e)||0))).padStart(2,"0")}function ge(e=new Date){return`${e.getFullYear()}-${ae(e.getMonth()+1)}-${ae(e.getDate())}`}function $e(e=new Date){let t=["\u5468\u65E5","\u5468\u4E00","\u5468\u4E8C","\u5468\u4E09","\u5468\u56DB","\u5468\u4E94","\u5468\u516D"][e.getDay()]||"";return`${e.getFullYear()}\u5E74${ae(e.getMonth()+1)}\u6708${ae(e.getDate())}\u65E5 ${t}`}function T(e,t,a,r,l,p){let i=Math.min(p,r/2,l/2);e.beginPath(),e.moveTo(t+i,a),e.arcTo(t+r,a,t+r,a+l,i),e.arcTo(t+r,a+l,t,a+l,i),e.arcTo(t,a+l,t,a,i),e.arcTo(t,a,t+r,a,i),e.closePath()}function Me(e,t,a,r={}){let l=r.color||"rgba(128, 94, 62, 0.045)",p=r.count??480,i=r.seed??20261213;e.save(),e.fillStyle=l;for(let s=0;s<p;s+=1){i=i*1664525+1013904223>>>0;let n=i%t;i=i*1664525+1013904223>>>0;let d=i%a;e.fillRect(n,d,2,2)}e.restore()}function Te(e,t,a,r={}){let l=r.spacing??28,p=r.margin??36,i=r.radius??1.3;e.save(),e.fillStyle=r.color||"rgba(138, 108, 76, 0.08)";for(let s=p;s<a-p;s+=l)for(let n=p;n<t-p;n+=l)e.beginPath(),e.arc(n,s,i,0,Math.PI*2),e.fill();e.restore()}function Pe(e,t,a,r=1,l="#E46835"){e.save(),e.translate(t,a),e.scale(r,r),e.fillStyle=l,e.beginPath(),e.ellipse(0,6,11,8.5,0,0,Math.PI*2),e.fill();for(let[p,i]of[[-11,-5],[-4,-10],[4,-10],[11,-5]])e.beginPath(),e.arc(p,i,3.8,0,Math.PI*2),e.fill();e.restore()}function Ee(e,t,a,r,l={}){let p=(l.deg??-8)*Math.PI/180,i=l.color||"#C94B1E",s=l.fillBg||"rgba(250, 246, 239, 0.72)",n=l.fontSize||19,d=l.minWidth||136,o=l.height||46;e.save(),e.translate(t,a),e.rotate(p),e.font=`800 ${n}px ${M}`;let w=Math.ceil(e.measureText(r).width),v=Math.max(d,w+34);s&&(e.fillStyle=s,T(e,-v/2,-o/2,v,o,10),e.fill()),e.strokeStyle=i,e.lineWidth=2.4,e.setLineDash([7,4]),T(e,-v/2,-o/2,v,o,10),e.stroke(),e.setLineDash([]),e.strokeStyle=i,e.globalAlpha=.52,e.lineWidth=1.2,T(e,-v/2+5,-o/2+5,v-10,o-10,7),e.stroke(),e.globalAlpha=1,e.fillStyle=i,e.textAlign="center",e.textBaseline="middle",e.fillText(r,0,1),e.restore()}function Be(e,t,a,r=999){let l=String(t??"");if(!l.trim())return[];let p=l.split(/\r?\n/),i=[];for(let s of p){if(!s){i.push("");continue}let n="",d=Array.from(s);for(let o=0;o<d.length;o+=1){let w=d[o],v=n+w;if(e.measureText(v).width<=a||n.length===0)n=v;else if(i.push(n),n=w===" "?"":w,i.length>=r)break}if(i.length<r&&n&&i.push(n),i.length>=r)break}if(i.length>r&&(i.length=r),i.length===r&&r<999){let s=i.join("").length,n=l.replace(/\r?\n/g,"").length;if(s<n&&i[r-1]){let d=i[r-1];for(;d.length>1&&e.measureText(`${d}\u2026`).width>a;)d=d.slice(0,-1);i[r-1]=`${d}\u2026`}}return i}function Ce(e){return!e||typeof Image>"u"?Promise.resolve(null):new Promise(t=>{let a=new Image;a.crossOrigin="anonymous",a.onload=()=>t(a),a.onerror=()=>t(null),a.src=e})}function Ae(e){return new Promise((t,a)=>{e.toBlob(r=>{r?t(r):a(new Error("\u5BFC\u51FA\u56FE\u7247\u5931\u8D25"))},"image/png")})}function Je(e,t){let a=URL.createObjectURL(e),r=document.createElement("a");r.href=a,r.download=t,document.body.appendChild(r),r.click(),r.remove(),window.setTimeout(()=>URL.revokeObjectURL(a),4e3)}async function Ie(e,t,a,r=!1){var l;return!r&&((l=a==null?void 0:a.pet)!=null&&l.copyOrDownloadBlob)?a.pet.copyOrDownloadBlob(e,t):(Je(e,t),"downloaded")}var et=new Uint32Array(256);(()=>{for(let e=0;e<256;e+=1){let t=e;for(let a=0;a<8;a+=1)t=(t&1)!==0?3988292384^t>>>1:t>>>1;et[e]=t>>>0}})();var Fe="momoyu-wave1-plugin-styles";function De(){if(typeof document>"u"||document.getElementById(Fe))return;let e=document.createElement("style");e.id=Fe,e.textContent=`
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
`,document.head.appendChild(e)}var _=[{id:"black",name:"\u5C0F\u9ED1\u732B",shortName:"\u5C0F\u9ED1",badge:"\u7EFF\u773C\u673A\u7075"},{id:"ragdoll",name:"\u5E03\u5076\u732B",shortName:"\u5E03\u5076",badge:"\u51B0\u84DD\u751C\u7738"},{id:"calico",name:"\u4E09\u82B1\u732B",shortName:"\u4E09\u82B1",badge:"\u6696\u6A58\u5976\u6CB9"}],We=new Set(["black","ragdoll","calico"]);function F(e,t="ragdoll"){let a=String(e||"").trim().toLowerCase();return We.has(a)?a:We.has(t)?t:"ragdoll"}function Ue(e,t="ragdoll"){let a=F(e,t);return _.find(r=>r.id===a)||_[1]}function oe(e,t){var l,p,i,s;let a=((p=(l=e==null?void 0:e.pet)==null?void 0:l.getContext)==null?void 0:p.call(l))||{},r=F(t||a.breed,"ragdoll");try{let d=(((s=(i=e==null?void 0:e.pet)==null?void 0:i.renderCatPortrait)==null?void 0:s.call(i,r,128,"none"))||"").match(/src="([^"]+)"/);if(d&&d[1])return{breed:r,src:d[1]}}catch{}return{breed:r,src:""}}var re=18,ne=12,X={daily:["\u8001\u677F\u753B\u7684\u997C\u5543\u4E0D\u52A8\uFF0C\u6BCF\u79D2\u5165\u8D26\u6700\u8E0F\u5B9E\u3002","\u4ECA\u5929\u7684\u51B0\u7F8E\u5F0F\u548C\u5C0F\u9C7C\u5E72\uFF0C\u5C0F\u732B\u5148\u66FF\u4F60\u8BB0\u8D26\uFF01","\u5E26\u85AA\u53D1\u5446\u4E09\u5206\u949F\uFF0C\u4E5F\u662F\u8BA4\u771F\u6253\u5DE5\u7684\u4E00\u90E8\u5206\u3002","\u79BB\u4E0B\u73ED\u53C8\u8FD1\u4E86\u4E00\u6B65\uFF0C\u4ECA\u665A\u7ED9\u81EA\u5DF1\u52A0\u4E2A\u9910\u5427\u3002"],savings52:["\u6BCF\u4E00\u679A\u5C0F\u732B\u722A\u5370\uFF0C\u90FD\u662F\u7ED9\u672A\u6765\u6512\u4E0B\u7684\u5E95\u6C14\u3002","\u6162\u6162\u6512\u4E5F\u7B97\u6570\uFF0C\u79EF\u5C11\u6210\u591A\u6700\u8BA9\u4EBA\u5B89\u5FC3\u3002","\u4ECA\u5929\u5FCD\u4F4F\u6CA1\u4E71\u4E70\uFF0C\u5C0F\u732B\u7ED9\u4F60\u76D6\u4E00\u6735\u5C0F\u7EA2\u722A\uFF01","\u94B1\u5305\u9F13\u9F13\u7684\u8282\u594F\uFF0C\u6BD4\u5237\u624B\u673A\u6CBB\u6108\u591A\u4E86\u3002"]};function z(){return{schemaVersion:1,activeTab:"daily",calcMode:"mortgage",privacyMask:!1,breed:"calico",monthlySalary:12e3,workDaysPerMonth:21.75,startTime:"09:30",endTime:"18:30",savingsMode:"fixed",fixedWeeklyAmount:200,stepBaseAmount:10,stampedWeeks:[1,2,3,4,5,6,7,8],mortgagePrincipalWan:100,mortgageYears:30,mortgageRatePct:3.1,annualTaxableIncome:12e4,yearEndBonus:48e3,dailyQuoteIdx:0,savingsQuoteIdx:0}}function D(e){let t=z(),a=e&&typeof e=="object"?e:{},r=Array.isArray(a.stampedWeeks)?Array.from(new Set(a.stampedWeeks.map(l=>Math.floor(Number(l))).filter(l=>Number.isFinite(l)&&l>=1&&l<=52))).sort((l,p)=>l-p):t.stampedWeeks;return{schemaVersion:1,activeTab:a.activeTab==="savings52"||a.activeTab==="calc"?a.activeTab:"daily",calcMode:a.calcMode==="bonus"?"bonus":"mortgage",privacyMask:!!a.privacyMask,breed:F(a.breed,"calico"),monthlySalary:q(a.monthlySalary,1e3,5e5,t.monthlySalary),workDaysPerMonth:q(a.workDaysPerMonth,1,31,t.workDaysPerMonth),startTime:Ne(a.startTime)?a.startTime:t.startTime,endTime:Ne(a.endTime)?a.endTime:t.endTime,savingsMode:a.savingsMode==="step"?"step":"fixed",fixedWeeklyAmount:q(a.fixedWeeklyAmount,10,5e4,t.fixedWeeklyAmount),stepBaseAmount:q(a.stepBaseAmount,5,1e3,t.stepBaseAmount),stampedWeeks:r,mortgagePrincipalWan:q(a.mortgagePrincipalWan,1,5e3,t.mortgagePrincipalWan),mortgageYears:Math.round(q(a.mortgageYears,1,40,t.mortgageYears)),mortgageRatePct:q(a.mortgageRatePct,0,15,t.mortgageRatePct),annualTaxableIncome:q(a.annualTaxableIncome,-2e5,5e6,t.annualTaxableIncome),yearEndBonus:q(a.yearEndBonus,0,2e6,t.yearEndBonus),dailyQuoteIdx:Math.abs(Math.floor(Number(a.dailyQuoteIdx)||0))%X.daily.length,savingsQuoteIdx:Math.abs(Math.floor(Number(a.savingsQuoteIdx)||0))%X.savings52.length}}function q(e,t,a,r){let l=Number(e);return Number.isFinite(l)?Math.max(t,Math.min(a,l)):r}function Ne(e){return typeof e=="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(e.trim())}function qe(e){let[t,a]=String(e||"09:30").split(":"),r=Math.max(0,Math.min(23,Number(t)||0)),l=Math.max(0,Math.min(59,Number(a)||0));return r*3600+l*60}function Le(e){let t=Math.max(0,Math.floor(e)),a=Math.floor(t/3600),r=Math.floor(t%3600/60),l=t%60;return`${String(a).padStart(2,"0")}:${String(r).padStart(2,"0")}:${String(l).padStart(2,"0")}`}function y(e,t=2){return(Number(e)||0).toLocaleString("zh-CN",{minimumFractionDigits:t,maximumFractionDigits:t})}function Y(e,t=new Date){let a=D(e),r=qe(a.startTime),l=qe(a.endTime);l<=r&&(l=r+9*3600);let p=Math.max(60,l-r),i=a.monthlySalary/a.workDaysPerMonth,s=i/p,n=i/(p/3600),d=t.getHours()*3600+t.getMinutes()*60+t.getSeconds()+t.getMilliseconds()/1e3,o="working",w=0,v=0;d<r?(o="before",w=0,v=p):d>=l?(o="after",w=p,v=0):(o="working",w=d-r,v=l-d);let k=Math.max(0,Math.min(1,w/p)),S=Math.round(k*100),m=Number((i*k).toFixed(2)),x=Math.floor(m/re),u=Math.floor(m/ne);return{phase:o,progressRatio:k,progressPct:S,earnedToday:m,perSecond:s,perHour:n,remainSec:v,remainText:o==="after"?"\u5DF2\u4E0B\u73ED":o==="before"?"\u5C1A\u672A\u5F00\u73ED":Le(v),coffeeCount:x,canCount:u,statusLabel:o==="after"?"\u4ECA\u65E5\u5DF2\u6EE1\u989D\u843D\u888B":o==="before"?"\u65E9\u8D77\u6478\u9C7C\u51C6\u5907\u4E2D":`\u8DDD\u4E0B\u73ED ${Le(v)}`}}function tt(e,t){let a=Math.max(1,Math.min(52,Math.floor(e)));return t.savingsMode==="step"?Math.round(a*t.stepBaseAmount):Math.round(t.fixedWeeklyAmount)}function se(e){let t=D(e),a=new Set(t.stampedWeeks),r=[],l=0,p=0;for(let n=1;n<=52;n+=1){let d=tt(n,t),o=a.has(n);p+=d,o&&(l+=d),r.push({week:n,label:`W${String(n).padStart(2,"0")}`,amount:d,stamped:o})}let i=t.stampedWeeks.length,s=p>0?Math.round(l/p*100):0;return{mode:t.savingsMode,weeks:r,stampedCount:i,totalWeeks:52,savedAmount:l,targetAmount:p,remainingAmount:Math.max(0,p-l),progressPct:s}}function _e(e,t){let a=D(e),r=Math.floor(Number(t));if(!Number.isFinite(r)||r<1||r>52)return{nextState:a,added:!1};let l=new Set(a.stampedWeeks),p=!1;return l.has(r)?l.delete(r):(l.add(r),p=!0),{nextState:{...a,stampedWeeks:Array.from(l).sort((i,s)=>i-s)},added:p}}function be(e,t,a){let r=Math.max(0,Number(e)||0)*1e4,l=Math.max(1,Math.min(40,Math.round(Number(t)||30))),p=l*12,i=Math.max(0,Number(a)||0)/100/12,s=0,n=r,d=0;if(r>0)if(i===0)s=r/p,n=r,d=0;else{let u=Math.pow(1+i,p);s=r*i*u/(u-1),n=s*p,d=n-r}let o=r/p,w=o+r*i,v=o+o*i,k=o*i,S=(p+1)/2*r*i,m=r+S,x=Math.max(0,d-S);return{principal:r,months:p,years:l,annualRatePct:Math.max(0,Number(a)||0),equalInstallment:{monthlyPayment:B(s),totalInterest:B(d),totalPayment:B(n)},equalPrincipal:{firstMonthPayment:B(w),lastMonthPayment:B(v),monthlyDrop:B(k),totalInterest:B(S),totalPayment:B(m)},savedInterest:B(x),savedInterestWan:B(x/1e4)}}var at=[{limit:36e3,rate:.03,deduction:0},{limit:144e3,rate:.1,deduction:2520},{limit:3e5,rate:.2,deduction:16920},{limit:42e4,rate:.25,deduction:31920},{limit:66e4,rate:.3,deduction:52920},{limit:96e4,rate:.35,deduction:85920},{limit:1/0,rate:.45,deduction:181920}],ot=[{limit:3e3,rate:.03,deduction:0},{limit:12e3,rate:.1,deduction:210},{limit:25e3,rate:.2,deduction:1410},{limit:35e3,rate:.25,deduction:2660},{limit:55e3,rate:.3,deduction:4410},{limit:8e4,rate:.35,deduction:7160},{limit:1/0,rate:.45,deduction:15160}];function Re(e){let t=Math.max(0,Number(e)||0);if(t<=0)return 0;for(let a of at)if(t<=a.limit)return B(Math.max(0,t*a.rate-a.deduction));return 0}function rt(e){let t=Math.max(0,Number(e)||0);if(t<=0)return{tax:0,rate:.03,deduction:0};let a=t/12;for(let r of ot)if(a<=r.limit)return{tax:B(Math.max(0,t*r.rate-r.deduction)),rate:r.rate,deduction:r.deduction};return{tax:0,rate:.03,deduction:0}}function xe(e,t){let a=Number(e)||0,r=Math.max(0,Number(t)||0),l=Re(a),p=rt(r),i=p.tax,s=B(Math.max(0,r-i)),n=Re(a+r),d=B(Math.max(0,n-l)),o=B(Math.max(0,r-d)),w="equal";i<d?w="separate":d<i&&(w="merged");let v=B(Math.abs(i-d)),k=[[36e3,38566.67,"3.6\u4E07"],[144e3,160500,"14.4\u4E07"],[3e5,318333.33,"30\u4E07"],[42e4,447500,"42\u4E07"],[66e4,706538.46,"66\u4E07"],[96e4,112e4,"96\u4E07"]],S="";for(let[m,x,u]of k)if(r>m&&r<=x){S=`\u91D1\u989D\u7565\u9AD8\u4E8E ${u} \u8DF3\u6863\u7EBF\uFF0C\u5EFA\u8BAE\u7559\u610F\u5355\u72EC\u8BA1\u7A0E\u4E0E\u5E76\u5165\u5DEE\u989D`;break}return{annualTaxableIncome:a,bonus:r,separate:{tax:i,net:s,ratePct:Math.round(p.rate*100)},merged:{tax:d,net:o},recommended:w,saveTax:v,trapNote:S}}function B(e){return Math.round((Number(e)||0)*100)/100}var he=[{version:1,totalData:16,ecPerBlock:10,groups:[{count:1,dataCodewords:16}],alignments:[]},{version:2,totalData:28,ecPerBlock:16,groups:[{count:1,dataCodewords:28}],alignments:[6,18]},{version:3,totalData:44,ecPerBlock:26,groups:[{count:1,dataCodewords:44}],alignments:[6,22]},{version:4,totalData:64,ecPerBlock:18,groups:[{count:2,dataCodewords:32}],alignments:[6,26]},{version:5,totalData:86,ecPerBlock:24,groups:[{count:2,dataCodewords:43}],alignments:[6,30]},{version:6,totalData:108,ecPerBlock:16,groups:[{count:4,dataCodewords:27}],alignments:[6,34]},{version:7,totalData:124,ecPerBlock:18,groups:[{count:4,dataCodewords:31}],alignments:[6,22,38]},{version:8,totalData:154,ecPerBlock:22,groups:[{count:2,dataCodewords:38},{count:2,dataCodewords:39}],alignments:[6,24,42]},{version:9,totalData:182,ecPerBlock:22,groups:[{count:3,dataCodewords:36},{count:2,dataCodewords:37}],alignments:[6,26,46]},{version:10,totalData:216,ecPerBlock:26,groups:[{count:4,dataCodewords:43},{count:1,dataCodewords:44}],alignments:[6,28,50]}],K=new Uint8Array(512),ve=new Uint8Array(256);(()=>{let e=1;for(let t=0;t<255;t+=1)K[t]=e,ve[e]=t,e<<=1,e&256&&(e^=285);for(let t=255;t<512;t+=1)K[t]=K[t-255]})();function ze(e,t){return e===0||t===0?0:K[ve[e]+ve[t]]}function nt(e){let t=new Uint8Array([1]);for(let a=0;a<e;a+=1){let r=new Uint8Array(t.length+1),l=K[a];for(let p=0;p<t.length;p+=1)r[p]^=t[p],r[p+1]^=ze(t[p],l);t=r}return t}function st(e,t){let a=nt(t),r=new Uint8Array(t);for(let l=0;l<e.length;l+=1){let p=e[l]^r[0];if(r.copyWithin(0,1),r[t-1]=0,p!==0)for(let i=0;i<t;i+=1)r[i]^=ze(a[i+1],p)}return r}function lt(e){let t=0|e&7,a=t<<10;for(let r=14;r>=10;r-=1)a&1<<r&&(a^=1335<<r-10);return(t<<10|a)^21522}function it(e){let t=e<<12;for(let a=17;a>=12;a-=1)t&1<<a&&(t^=7973<<a-12);return e<<12|t}function ct(e){for(let t of he)if(4+(t.version<=9?8:16)+e*8<=t.totalData*8)return t;return he[he.length-1]}function dt(e,t){let a=[],r=(u,b)=>{for(let c=b-1;c>=0;c-=1)a.push(u>>>c&1)},l=t.version<=9?8:16,p=Math.floor((t.totalData*8-4-l)/8),i=e.length>p?e.subarray(0,p):e;r(4,4),r(i.length,l);for(let u=0;u<i.length;u+=1)r(i[u],8);let s=t.totalData*8,n=Math.min(4,s-a.length);for(let u=0;u<n;u+=1)a.push(0);for(;a.length%8!==0;)a.push(0);let d=new Uint8Array(t.totalData),o=a.length/8;for(let u=0;u<o;u+=1){let b=0;for(let c=0;c<8;c+=1)b=b<<1|a[u*8+c];d[u]=b}let w=[236,17];for(let u=o,b=0;u<t.totalData;u+=1,b+=1)d[u]=w[b&1];let v=[],k=[],S=0;for(let u of t.groups)for(let b=0;b<u.count;b+=1){let c=d.subarray(S,S+u.dataCodewords);v.push(c),k.push(st(c,t.ecPerBlock)),S+=u.dataCodewords}let m=[],x=Math.max(...v.map(u=>u.length));for(let u=0;u<x;u+=1)for(let b of v)u<b.length&&m.push(b[u]);for(let u=0;u<t.ecPerBlock;u+=1)for(let b of k)m.push(b[u]);return new Uint8Array(m)}function pt(e,t,a){switch(e){case 0:return(t+a)%2===0;case 1:return t%2===0;case 2:return a%3===0;case 3:return(t+a)%3===0;case 4:return(Math.floor(t/2)+Math.floor(a/3))%2===0;case 5:return t*a%2+t*a%3===0;case 6:return(t*a%2+t*a%3)%2===0;default:return((t+a)%2+t*a%3)%2===0}}function ut(e){let t=e.length,a=0;for(let s=0;s<t;s+=1){let n=1;for(let d=1;d<t;d+=1)e[s][d]===e[s][d-1]?(n+=1,n===5?a+=3:n>5&&(a+=1)):n=1}for(let s=0;s<t;s+=1){let n=1;for(let d=1;d<t;d+=1)e[d][s]===e[d-1][s]?(n+=1,n===5?a+=3:n>5&&(a+=1)):n=1}for(let s=0;s<t-1;s+=1)for(let n=0;n<t-1;n+=1){let d=e[s][n];d===e[s][n+1]&&d===e[s+1][n]&&d===e[s+1][n+1]&&(a+=3)}let r=(s,n)=>s(n)&&!s(n+1)&&s(n+2)&&s(n+3)&&s(n+4)&&!s(n+5)&&s(n+6)&&!s(n+7)&&!s(n+8)&&!s(n+9)&&!s(n+10),l=(s,n)=>!s(n)&&!s(n+1)&&!s(n+2)&&!s(n+3)&&s(n+4)&&!s(n+5)&&s(n+6)&&s(n+7)&&s(n+8)&&!s(n+9)&&s(n+10);for(let s=0;s<t;s+=1){let n=d=>e[s][d];for(let d=0;d<=t-11;d+=1)(r(n,d)||l(n,d))&&(a+=40)}for(let s=0;s<t;s+=1){let n=d=>e[d][s];for(let d=0;d<=t-11;d+=1)(r(n,d)||l(n,d))&&(a+=40)}let p=0;for(let s=0;s<t;s+=1)for(let n=0;n<t;n+=1)e[s][n]&&(p+=1);let i=p*100/(t*t);return a+=Math.floor(Math.abs(i-50)/5)*10,a}function ft(e){let t=new TextEncoder().encode(e||"https://lingjidan.cn/"),a=ct(t.length),r=17+a.version*4,l=dt(t,a),p=Array.from({length:r},()=>Array(r).fill(!1)),i=Array.from({length:r},()=>Array(r).fill(!1)),s=(m,x,u)=>{m<0||x<0||m>=r||x>=r||(p[m][x]=!0,i[m][x]=u)},n=(m,x)=>{for(let u=-1;u<=7;u+=1)for(let b=-1;b<=7;b+=1){let c=m+u,f=x+b;if(c<0||f<0||c>=r||f>=r)continue;let $=u>=0&&u<=6&&b>=0&&b<=6&&(u===0||u===6||b===0||b===6||u>=2&&u<=4&&b>=2&&b<=4);s(c,f,$)}};n(0,0),n(0,r-7),n(r-7,0);for(let m=8;m<r-8;m+=1)s(6,m,m%2===0),s(m,6,m%2===0);let d=a.alignments;for(let m=0;m<d.length;m+=1)for(let x=0;x<d.length;x+=1){let u=d[m],b=d[x];if(!(m===0&&x===0||m===0&&x===d.length-1||m===d.length-1&&x===0))for(let c=-2;c<=2;c+=1)for(let f=-2;f<=2;f+=1){let g=Math.max(Math.abs(c),Math.abs(f));s(u+c,b+f,g!==1)}}for(let m=0;m<9;m+=1)m!==6&&(s(8,m,!1),s(m,8,!1));for(let m=0;m<8;m+=1)s(8,r-1-m,!1),s(r-1-m,8,!1);if(s(r-8,8,!0),a.version>=7){let m=it(a.version);for(let x=0;x<18;x+=1){let u=(m>>>x&1)===1,b=Math.floor(x/3),c=r-11+x%3;s(b,c,u),s(c,b,u)}}let o=0,w=l.length*8,v=!0;for(let m=r-1;m>=1;m-=2){m===6&&(m=5);for(let x=0;x<r;x+=1){let u=v?r-1-x:x;for(let b=0;b<2;b+=1){let c=m-b;if(p[u][c])continue;let f=!1;o<w&&(f=(l[o>>>3]>>>7-(o&7)&1)===1),i[u][c]=f,o+=1}}v=!v}let k=i,S=Number.POSITIVE_INFINITY;for(let m=0;m<8;m+=1){let x=i.map((c,f)=>c.map((g,$)=>p[f][$]?g:g!==pt(m,f,$))),u=lt(m);for(let c=0;c<=5;c+=1)x[8][c]=(u>>>14-c&1)===1;x[8][7]=(u>>>8&1)===1,x[8][8]=(u>>>7&1)===1,x[7][8]=(u>>>6&1)===1;for(let c=0;c<=5;c+=1)x[5-c][8]=(u>>>5-c&1)===1;for(let c=0;c<7;c+=1)x[r-1-c][8]=(u>>>14-c&1)===1;for(let c=0;c<8;c+=1)x[8][r-8+c]=(u>>>7-c&1)===1;let b=ut(x);b<S&&(S=b,k=x)}return{size:r,version:a.version,modules:k}}function Ye(e,t,a,r,l,p={}){let i=ft(l),n=i.size+4*2,d=p.radius??14,o=p.darkColor||"#231C17",w=p.accentColor||"#C84F22",v=p.borderColor||"rgba(114, 86, 56, 0.22)",k=r/n,S=k>=2?Math.floor(k):k,m=S*i.size,x=t+(r-m)/2,u=a+(r-m)/2,b=S>=2?S:S+.12;e.save(),e.fillStyle="#FFFFFF",e.strokeStyle=v,e.lineWidth=2;let c=Math.min(d,r/2);e.beginPath(),e.moveTo(t+c,a),e.arcTo(t+r,a,t+r,a+r,c),e.arcTo(t+r,a+r,t,a+r,c),e.arcTo(t,a+r,t,a,c),e.arcTo(t,a,t+r,a,c),e.closePath(),e.fill(),e.stroke();for(let f=0;f<i.size;f+=1)for(let g=0;g<i.size;g+=1){if(!i.modules[f][g])continue;let $=f>=2&&f<=4&&g>=2&&g<=4||f>=2&&f<=4&&g>=i.size-5&&g<=i.size-3||f>=i.size-5&&f<=i.size-3&&g>=2&&g<=4;e.fillStyle=$?w:o,e.fillRect(x+g*S,u+f*S,b,b)}return e.restore(),i}var mt=900,gt=1200,bt="https://lingjidan.cn/tools/salary";async function ye(e,t,a={}){let r=D(t),l=a.mode==="savings52"?"savings52":"daily",p=a.nowDate||new Date,i=F(a.breed||r.breed,"calico"),s=Ue(i,"calico"),n=mt,d=gt;e.width=n,e.height=d;let o=e.getContext("2d");if(!o)return;o.fillStyle="#FAF6EF",o.fillRect(0,0,n,d),Me(o,n,d,{count:440,seed:l==="daily"?20261213:20265252}),Te(o,n,d,{spacing:30,margin:44,radius:1.25,color:"rgba(138, 108, 76, 0.085)"}),o.strokeStyle="rgba(114, 86, 56, 0.22)",o.lineWidth=2,T(o,36,36,n-72,d-72,26),o.stroke(),o.fillStyle="#76695E",o.font=`700 18px ${me}`,o.textAlign="left",o.textBaseline="middle",o.fillText("MOMOYU LEDGER \xB7 \u79BB\u7EBF\u9690\u79C1\u4FDD\u62A4",74,88),o.fillStyle="#8C7E71",o.font=`600 17px ${M}`,o.fillText($e(p),74,118);let w=l==="daily"?"\u4ECA\u65E5\u5DF2\u56DE\u672C":"\u7A33\u7A33\u6512\u94B1\u4E2D";Ee(o,n-154,102,w,{deg:-7,color:"#C94B1E",fillBg:"rgba(250, 246, 239, 0.9)",fontSize:21,minWidth:164,height:50}),o.strokeStyle="rgba(114, 86, 56, 0.16)",o.lineWidth=1.5,o.beginPath(),o.moveTo(74,152),o.lineTo(n-74,152),o.stroke();let v=Y(r,p),k=se(r);o.textAlign="left",o.textBaseline="alphabetic",o.fillStyle="#6E6054",o.font=`700 26px ${M}`,o.fillText(l==="daily"?"\u4ECA\u65E5\u5E26\u85AA\u5DF2\u5165\u8D26\uFF08\u8131\u654F\u6218\u62A5\uFF09":"52 \u5468\u732B\u722A\u624B\u8D26 \xB7 \u6512\u94B1\u8FDB\u5EA6",74,218);let S=l==="daily"?`\xA5 ${y(v.earnedToday,2)}`:`${k.stampedCount} / 52 \u5468`;o.fillStyle="#E46835";let m=112;for(o.font=`900 ${m}px ${M}`;o.measureText(S).width>n-148&&m>78;)m-=4,o.font=`900 ${m}px ${M}`;o.fillText(S,70,344),o.fillStyle="#27201B",o.font=`700 28px ${M}`;let x=l==="daily"?`\u6298\u5408 ${v.coffeeCount} \u676F\u51B0\u7F8E\u5F0F \xB7 \u6216 ${v.canCount} \u7F50\u5C0F\u732B\u4E3B\u98DF\u7F50`:`\u5DF2\u7A33\u7A33\u6512\u4E0B \xA5${y(k.savedAmount,0)} \xB7 \u5B8C\u6210\u76EE\u6807 ${k.progressPct}%`;o.fillText(x,74,398);let u=72,b=442,c=n-144,f=340;o.fillStyle="#F2EBE0",T(o,u,b,c,f,24),o.fill(),o.strokeStyle="rgba(114, 86, 56, 0.16)",o.lineWidth=1.5,T(o,u,b,c,f,24),o.stroke();let g=u+124,$=b+148;o.fillStyle="#FFFFFF",o.beginPath(),o.arc(g,$,84,0,Math.PI*2),o.fill(),o.strokeStyle="rgba(228, 104, 53, 0.34)",o.lineWidth=3,o.stroke();let E=await Ce(a.catImageSrc||"");if(E){o.save(),o.beginPath(),o.arc(g,$,76,0,Math.PI*2),o.clip();let R=Math.min(144/E.width,144/E.height),W=E.width*R,U=E.height*R;o.drawImage(E,g-W/2,$-U/2,W,U),o.restore()}else Pe(o,g,$,2.2,"#E46835");o.fillStyle="#27201B",T(o,g-66,b+252,132,38,19),o.fill(),o.fillStyle="#FAF6EF",o.font=`700 18px ${M}`,o.textAlign="center",o.textBaseline="middle",o.fillText(`\u638C\u67DC \xB7 ${s.name}`,g,b+272);let C=u+244,I=c-278;if(o.textAlign="left",l==="daily")[{label:"\u4ECA\u65E5\u4E0A\u73ED\u8FDB\u5EA6",val:`${v.progressPct}%`,sub:v.statusLabel,accent:!0},{label:`\u51B0\u7F8E\u5F0F\u6298\u7B97\uFF08\xA5${re}/\u676F\uFF09`,val:`${v.coffeeCount} \u676F`,sub:`\u7EA6 \xA5${y(v.coffeeCount*re,0)}`,accent:!1},{label:`\u4E3B\u98DF\u7F50\u6298\u7B97\uFF08\xA5${ne}/\u7F50\uFF09`,val:`${v.canCount} \u7F50`,sub:`\u7EA6 \xA5${y(v.canCount*ne,0)}`,accent:!1}].forEach((W,U)=>{let Q=b+36+U*92;o.fillStyle="#FFFFFF",T(o,C,Q,I,76,16),o.fill(),o.fillStyle="#76695E",o.font=`600 18px ${M}`,o.textBaseline="middle",o.fillText(W.label,C+20,Q+26),o.fillStyle="#8F8173",o.font=`500 15px ${M}`,o.fillText(W.sub,C+20,Q+53),o.fillStyle=W.accent?"#E46835":"#27201B",o.font=`900 30px ${M}`,o.textAlign="right",o.fillText(W.val,C+I-20,Q+39),o.textAlign="left"});else{o.fillStyle="#27201B",o.font=`800 22px ${M}`,o.textBaseline="middle",o.fillText(`\u5DF2\u6512 \xA5${y(k.savedAmount,0)} / \u76EE\u6807 \xA5${y(k.targetAmount,0)}`,C,b+50);let R=b+80;o.fillStyle="rgba(114, 86, 56, 0.16)",T(o,C,R,I,14,7),o.fill();let W=Math.max(14,Math.round(I*k.progressPct/100));o.fillStyle="#E46835",T(o,C,R,Math.min(I,W),14,7),o.fill();let U=13,Q=4,pe=7,J=Math.floor((I-pe*(U-1))/U),ee=38,Xe=b+114;for(let G=0;G<52;G+=1){let Ke=G%U,Ze=Math.floor(G/U),ue=C+Ke*(J+pe),fe=Xe+Ze*(ee+pe),te=k.weeks[G];o.fillStyle=te.stamped?"#E46835":"#FFFFFF",T(o,ue,fe,J,ee,8),o.fill(),te.stamped||(o.strokeStyle="rgba(114, 86, 56, 0.22)",o.lineWidth=1.2,T(o,ue,fe,J,ee,8),o.stroke()),o.fillStyle=te.stamped?"#FFFFFF":"#9B8D7F",o.font=`800 13px ${me}`,o.textAlign="center",o.textBaseline="middle",o.fillText(String(te.week),ue+J/2,fe+ee/2+1)}o.textAlign="left",o.fillStyle="#76695E",o.font=`600 16px ${M}`,o.fillText(`${r.savingsMode==="step"?`\u9012\u589E\u6311\u6218\uFF08\xA5${r.stepBaseAmount}\u2192\xA5${r.stepBaseAmount*52}\uFF09`:`\u7B49\u989D\u7A33\u6512\uFF08\xA5${r.fixedWeeklyAmount}/\u5468\uFF09`} \xB7 \u8FD8\u5DEE \xA5${y(k.remainingAmount,0)}`,C,b+308)}let V=l==="daily"?X.daily:X.savings52,Ve=l==="daily"?r.dailyQuoteIdx:r.savingsQuoteIdx,ke=(a.quoteText||V[Ve%V.length]||"").slice(0,24),H=816;o.fillStyle="#FFFFFF",T(o,72,H,n-144,114,20),o.fill(),o.strokeStyle="rgba(228, 104, 53, 0.28)",o.lineWidth=1.6,T(o,72,H,n-144,114,20),o.stroke(),o.fillStyle="#E46835",T(o,94,H+26,6,62,3),o.fill(),o.fillStyle="#8C7E71",o.font=`700 17px ${M}`,o.textAlign="left",o.textBaseline="middle",o.fillText(`${s.name}\u6279\u6CE8`,118,H+38),o.fillStyle="#27201B",o.font=`800 28px ${M}`;let He=Be(o,`\u300C${ke}\u300D`,n-260,1);o.fillText(He[0]||`\u300C${ke}\u300D`,114,H+78);let L=972;o.strokeStyle="rgba(114, 86, 56, 0.24)",o.lineWidth=1.6,o.setLineDash([8,6]),o.beginPath(),o.moveTo(72,L),o.lineTo(n-72,L),o.stroke(),o.setLineDash([]),o.fillStyle="#27201B",o.font=`800 26px ${M}`,o.textAlign="left",o.textBaseline="middle",o.fillText("\u6478\u6478\u9C7C Momoyu \xB7 \u5DE5\u4F4D\u7B97\u8D26\u5C0F\u62BD\u5C49",74,L+56),o.fillStyle="#76695E",o.font=`600 19px ${M}`,o.fillText("\u85AA\u8D44\u6570\u636E 0 \u4E0A\u4F20 \xB7 \u4EC5\u7559\u672C\u673A \xB7 \u626B\u7801\u514D\u8D39\u7528\u540C\u6B3E",74,L+96),o.fillStyle="rgba(44, 143, 93, 0.13)",T(o,74,L+122,232,34,17),o.fill(),o.fillStyle="#1F6F46",o.font=`700 16px ${M}`,o.fillText("\u25CF \u5DF2\u9690\u85CF\u6708\u85AA\u57FA\u6570 \xB7 \u5B89\u5168\u6652\u56FE",90,L+140);let Se=128,Qe=n-72-Se,Ge=L+30;Ye(o,Qe,Ge,Se,bt,{radius:14,darkColor:"#27201B",accentColor:"#C94B1E",borderColor:"rgba(114, 86, 56, 0.22)"})}async function Oe(e,t={}){let a=document.createElement("canvas");return await ye(a,e,t),Ae(a)}var xt='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12c2.5-4.5 5.8-6.5 9-6.5s6.5 2 9 6.5"/><path d="M5 14l-1.5 2.5M12 15.5V18.5M19 14l1.5 2.5"/></svg>',ht='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',vt='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><ellipse cx="12" cy="15.4" rx="5.2" ry="4" fill="currentColor"/><circle cx="6.8" cy="10.2" r="2.1" fill="currentColor"/><circle cx="10.4" cy="7.6" r="2.2" fill="currentColor"/><circle cx="14.2" cy="7.6" r="2.2" fill="currentColor"/><circle cx="17.5" cy="10.4" r="2" fill="currentColor"/></svg>',h=z(),ce=!1,we=null,le=!1,ie=!1,j=null,de=null;function yt(){De();let e="momoyu-wave2-salary-styles";if(typeof document>"u"||document.getElementById(e))return;let t=document.createElement("style");t.id=e,t.textContent=`
.w1-shell .w1-scroll-body {
  padding-bottom: 18px;
}
.sl-fold-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 36px;
  padding: 5px 10px;
  border-radius: 11px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  font-size: 11px;
  color: var(--cp-ink-2);
}
.sl-fold-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-accent);
  font: inherit;
  font-size: 11px;
  font-weight: 750;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  padding: 2px 4px;
}
[data-momoyu-theme="dark"] .sl-fold-btn,
[data-momoyu-theme="midnight"] .sl-fold-btn,
[data-momoyu-theme="forest"] .sl-fold-btn {
  color: #f5a26b;
}
.sl-stage-card {
  border-radius: 18px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border-strong);
  padding: 13px 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 6px 18px rgba(62, 40, 18, 0.06);
}
.sl-mask-pill {
  appearance: none;
  border: 1px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink);
  height: 26px;
  padding: 0 9px;
  border-radius: 999px;
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  flex-shrink: 0;
}
.sl-mask-pill.active {
  background: #27201b;
  color: #faf6ef;
  border-color: #27201b;
}
.sl-hero-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.sl-big-num {
  font-size: 36px;
  font-weight: 900;
  line-height: 1.08;
  letter-spacing: -0.025em;
  color: #e46835;
  font-variant-numeric: tabular-nums;
  min-width: 0;
  white-space: nowrap;
}
[data-momoyu-theme="dark"] .sl-big-num,
[data-momoyu-theme="midnight"] .sl-big-num,
[data-momoyu-theme="forest"] .sl-big-num {
  color: #f5a26b;
}
.sl-cat-stage {
  position: relative;
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: var(--cp-soft);
  border: 1.5px solid var(--cp-border-strong);
  display: grid;
  place-items: center;
  flex-shrink: 0;
  cursor: pointer;
}
.sl-cat-cover-paws {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: rgba(29, 25, 22, 0.42);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}
.sl-paw-shield {
  width: 14px;
  height: 11px;
  border-radius: 999px;
  background: #23252c;
  border: 1.5px solid #f5a26b;
  transform: rotate(-10deg);
}
.sl-paw-shield.right {
  transform: rotate(10deg);
}
.sl-prog-track {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: var(--cp-soft);
  overflow: hidden;
}
.sl-prog-fill {
  height: 100%;
  border-radius: 999px;
  background: #e46835;
  transition: width 260ms ease;
}
.sl-humor-bar {
  padding: 7px 10px;
  border-radius: 10px;
  background: rgba(228, 104, 53, 0.09);
  color: var(--cp-ink);
  font-size: 11.5px;
  font-weight: 650;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
}
[data-momoyu-theme="dark"] .sl-humor-bar,
[data-momoyu-theme="midnight"] .sl-humor-bar,
[data-momoyu-theme="forest"] .sl-humor-bar {
  background: rgba(228, 104, 53, 0.22);
  color: #f5a26b;
}
.sl-breed-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}
.sl-breed-pill {
  appearance: none;
  border: 1px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  height: 28px;
  border-radius: 999px;
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.sl-breed-pill.active {
  border-color: var(--cp-accent);
  background: var(--cp-card);
  color: var(--cp-accent);
}
[data-momoyu-theme="dark"] .sl-breed-pill.active,
[data-momoyu-theme="midnight"] .sl-breed-pill.active,
[data-momoyu-theme="forest"] .sl-breed-pill.active {
  color: #f5a26b;
}
.sl-w52-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}
.sl-w52-cell {
  position: relative;
  appearance: none;
  border: 1px dashed var(--cp-border-strong);
  background: var(--cp-card);
  color: var(--cp-ink);
  height: 46px;
  border-radius: 10px;
  padding: 4px 3px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  cursor: pointer;
  font: inherit;
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  transition: border-color 140ms ease, background 140ms ease, transform 120ms ease;
}
.sl-w52-cell:active {
  transform: scale(0.96);
}
.sl-w52-cell.stamped {
  border-style: solid;
  border-color: rgba(201, 75, 30, 0.45);
  background: rgba(228, 104, 53, 0.11);
}
[data-momoyu-theme="dark"] .sl-w52-cell.stamped,
[data-momoyu-theme="midnight"] .sl-w52-cell.stamped,
[data-momoyu-theme="forest"] .sl-w52-cell.stamped {
  background: rgba(228, 104, 53, 0.22);
}
.sl-w52-w {
  font-size: 9.5px;
  font-weight: 700;
  color: var(--cp-ink-2);
}
.sl-w52-amt {
  font-size: 11.5px;
  font-weight: 800;
  color: var(--cp-ink);
  white-space: nowrap;
}
.sl-w52-seal {
  position: absolute;
  right: 2px;
  bottom: 1px;
  color: rgba(201, 75, 30, 0.72);
  transform: rotate(-16deg);
  pointer-events: none;
}
[data-momoyu-theme="dark"] .sl-w52-seal,
[data-momoyu-theme="midnight"] .sl-w52-seal,
[data-momoyu-theme="forest"] .sl-w52-seal {
  color: rgba(245, 162, 107, 0.85);
}
.sl-cmp-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.sl-cmp-card {
  border-radius: 13px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  padding: 9px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}
.sl-cmp-card.recommended {
  border-color: rgba(44, 143, 93, 0.48);
  background: rgba(44, 143, 93, 0.08);
}
.sl-cmp-title {
  font-size: 11px;
  font-weight: 750;
  color: var(--cp-ink-2);
  white-space: nowrap;
}
.sl-cmp-val {
  font-size: 16px;
  font-weight: 900;
  color: var(--cp-ink);
  white-space: nowrap;
}
.sl-cmp-sub {
  font-size: 10.5px;
  color: var(--cp-ink-2);
  line-height: 1.4;
}
.sl-green-banner {
  border-radius: 11px;
  padding: 8px 10px;
  background: rgba(44, 143, 93, 0.13);
  border: 1px solid rgba(44, 143, 93, 0.32);
  color: #1f6f46;
  font-size: 11.5px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
[data-momoyu-theme="dark"] .sl-green-banner,
[data-momoyu-theme="midnight"] .sl-green-banner,
[data-momoyu-theme="forest"] .sl-green-banner {
  color: #7ee3ad;
  background: rgba(44, 143, 93, 0.2);
}
`,document.head.appendChild(t)}function O(){if(typeof document>"u")return;let e=document.getElementById("cp-toast");e&&(e.textContent="",e.classList.add("hidden"),e.classList.remove("show","err","error"))}async function wt(e){ce||(we||(we=e.storage.load(z()).then(t=>{h=D(t),ce=!0}).catch(()=>{h=z(),ce=!0})),await we)}function A(e){e.storage.save(h)}function Z(){de!==null&&(window.clearInterval(de),de=null)}function je(e,t){var p,i,s;Z();let a=j==="savings52"?"savings52":"daily",r=oe(t,h.breed);e.innerHTML=`
    <div class="w1-shell">
      <div class="cp-row" style="justify-content:space-between;align-items:center;gap:6px;flex-shrink:0;">
        <button type="button" class="cp-btn cp-btn-ghost w1-nowrap" id="btn-sl-share-back" style="padding:5px 9px;">\u2039 \u8FD4\u56DE</button>
        <strong style="font-size:12.5px;white-space:nowrap;">${a==="daily"?"3:4 \u6478\u9C7C\u8D22\u62A5\u5361":"3:4 \u5B58\u94B1\u6218\u62A5\u5361"}</strong>
        <span class="w1-trust-pill"><span class="w1-trust-dot"></span>\u5DF2\u8131\u654F</span>
      </div>

      <div class="w1-scroll-body">
        <div class="w1-preview-wrap">
          <canvas id="sl-share-canvas" class="w1-preview-canvas" width="900" height="1200"></canvas>
          <div style="font-size:10.5px;color:var(--cp-ink-2);text-align:center;">
            900 \xD7 1200 \u9AD8\u6E05\u56FE \xB7 \u4E0D\u542B\u6708\u85AA\u57FA\u6570 \xB7 \u9644\u79BB\u7EBF\u771F\u4E8C\u7EF4\u7801
          </div>
        </div>

        <div class="sl-breed-bar" role="group" aria-label="\u5207\u6362\u5361\u7247\u4E3B\u63A8\u732B\u79CD">
          ${_.map(n=>`<button type="button" class="sl-breed-pill w1-nowrap ${h.breed===n.id?"active":""}" data-sl-breed="${n.id}">${N(n.name)}</button>`).join("")}
        </div>
      </div>

      <div class="w1-act-bar">
        <button type="button" class="cp-btn primary w1-nowrap" id="btn-sl-export-png">\u4FDD\u5B58\u9AD8\u6E05 PNG</button>
        <button type="button" class="cp-btn w1-nowrap" id="btn-sl-next-quote">\u6362\u732B\u732B\u6279\u6CE8</button>
      </div>
    </div>
  `;let l=()=>{let n=e.querySelector("#sl-share-canvas");if(!n)return;let d=oe(t,h.breed);ye(n,h,{mode:a,breed:d.breed,catImageSrc:d.src})};l(),(p=e.querySelector("#btn-sl-share-back"))==null||p.addEventListener("click",()=>{O(),j=null,P(e,t)}),e.querySelectorAll("[data-sl-breed]").forEach(n=>{n.addEventListener("click",()=>{h.breed=F(n.dataset.slBreed,"calico"),A(t),je(e,t)})}),(i=e.querySelector("#btn-sl-next-quote"))==null||i.addEventListener("click",()=>{a==="daily"?h.dailyQuoteIdx=(h.dailyQuoteIdx+1)%4:h.savingsQuoteIdx=(h.savingsQuoteIdx+1)%4,A(t),l()}),(s=e.querySelector("#btn-sl-export-png"))==null||s.addEventListener("click",async()=>{try{let n=oe(t,h.breed),d=await Oe(h,{mode:a,breed:n.breed,catImageSrc:n.src}),o=a==="daily"?`\u6478\u6478\u9C7C-\u4ECA\u65E5\u6478\u9C7C\u8D22\u62A5-${ge()}.png`:`\u6478\u6478\u9C7C-52\u5468\u5B58\u94B1\u6218\u62A5-${ge()}.png`,w=await Ie(d,o,t,!0);t.pet.playSound("bell"),t.pet.showToast(w==="copied"?"\u9AD8\u6E05\u8D22\u62A5\u5DF2\u590D\u5236":"\u9AD8\u6E05\u8D22\u62A5\u5DF2\u4FDD\u5B58")}catch(n){t.pet.showToast(`\u5BFC\u51FA\u5931\u8D25\uFF1A${(n==null?void 0:n.message)||n}`,!0)}})}function P(e,t){var n,d,o,w,v,k,S,m,x,u,b;if(yt(),j){je(e,t);return}Z();let a=h,r=Y(a),l=se(a),p=a.privacyMask?"black":F(a.breed,"calico"),i="",s="";if(a.activeTab==="daily"){let c=a.privacyMask?"\xA5 ***.**":`\xA5 ${y(r.earnedToday,2)}`,f=a.privacyMask?"\u5C0F\u9ED1\u732B\u5DF2\u66FF\u4F60\u6342\u773C \xB7 \u8001\u677F\u8DEF\u8FC7\u5B8C\u5168\u770B\u4E0D\u89C1":`\u6BCF\u79D2 +\xA5${r.perSecond.toFixed(3)} \xB7 \u4ECA\u5929\u5DF2\u8D5A\u56DE ${r.coffeeCount} \u676F\u51B0\u7F8E\u5F0F`,g=t.pet.renderCatPortrait(p,44,"none");i=`
      <div class="sl-fold-bar">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${a.monthlySalary===12e3&&a.startTime==="09:30"&&a.endTime==="18:30"?"\u9ED8\u8BA4\u793A\u8303\u53E3\u5F84 \xB7 \u4EC5\u5B58\u672C\u673A":"\u81EA\u5B9A\u4E49\u53E3\u5F84 \xB7 \u4EC5\u5B58\u672C\u673A"}</span>
        <button type="button" class="sl-fold-btn" id="btn-sl-toggle-cfg">${le?"\u6536\u8D77\u53E3\u5F84 \u25B4":"\u6539\u85AA\u8D44\u53E3\u5F84 \u25BE"}</button>
      </div>

      ${le?`<div class="cp-card" style="padding:9px;display:flex;flex-direction:column;gap:7px;">
              <div class="w1-grid-2">
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-in-salary">\u6708\u85AA\uFF08\u5143\uFF09</label>
                  <input id="sl-in-salary" type="number" class="w1-input" min="1000" max="500000" step="500" value="${a.monthlySalary}" />
                </div>
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-in-days">\u6708\u5DE5\u4F5C\u5929\u6570</label>
                  <input id="sl-in-days" type="number" class="w1-input" min="1" max="31" step="0.25" value="${a.workDaysPerMonth}" />
                </div>
              </div>
              <div class="w1-grid-2">
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-in-start">\u4E0A\u73ED\u65F6\u95F4</label>
                  <input id="sl-in-start" type="time" class="w1-input" value="${N(a.startTime)}" />
                </div>
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-in-end">\u4E0B\u73ED\u65F6\u95F4</label>
                  <input id="sl-in-end" type="time" class="w1-input" value="${N(a.endTime)}" />
                </div>
              </div>
            </div>`:""}

      <div class="sl-stage-card">
        <div class="w1-row-between">
          <span style="font-size:12px;font-weight:700;color:var(--cp-ink-2);">\u4ECA\u65E5\u5E26\u85AA\u5DF2\u5165\u8D26</span>
          <button type="button" class="sl-mask-pill ${a.privacyMask?"active":""}" id="btn-sl-mask-top">
            ${a.privacyMask?ht:xt}
            <span>${a.privacyMask?"\u5C0F\u732B\u6342\u773C\u4E2D":"\u5C0F\u732B\u906E\u773C"}</span>
          </button>
        </div>

        <div class="sl-hero-row">
          <div class="sl-big-num" id="sl-live-earned">${N(c)}</div>
          <div class="sl-cat-stage" id="sl-cat-cycle" title="\u70B9\u70B9\u5207\u6362\u5C0F\u9ED1/\u5E03\u5076/\u4E09\u82B1\u732B">
            ${g}
            ${a.privacyMask?'<div class="sl-cat-cover-paws" aria-hidden="true"><span class="sl-paw-shield"></span><span class="sl-paw-shield right"></span></div>':""}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:5px;">
          <div class="sl-prog-track">
            <div class="sl-prog-fill" id="sl-live-prog-fill" style="width:${r.progressPct}%;"></div>
          </div>
          <div class="w1-row-between" style="font-size:10.5px;color:var(--cp-ink-2);font-variant-numeric:tabular-nums;">
            <span id="sl-live-prog-txt">\u4E0A\u73ED\u8FDB\u5EA6 ${r.progressPct}%</span>
            <span id="sl-live-remain">${N(r.statusLabel)}</span>
          </div>
        </div>

        <div class="sl-humor-bar" id="sl-live-humor">${N(f)}</div>
      </div>

      <div class="sl-breed-bar" role="group" aria-label="\u9009\u62E9\u62DB\u8D22\u732B\u638C\u67DC">
        ${_.map($=>`<button type="button" class="sl-breed-pill w1-nowrap ${a.breed===$.id?"active":""}" data-sl-main-breed="${$.id}">${N($.name)}</button>`).join("")}
      </div>
    `,s=`
      <button type="button" class="cp-btn primary w1-nowrap" id="btn-sl-open-daily-card">\u6652 3:4 \u6478\u9C7C\u8D22\u62A5</button>
      <button type="button" class="cp-btn w1-nowrap" id="btn-sl-mask-bot">${a.privacyMask?"\u7741\u773C\u6062\u590D":"\u906E\u773C\u9690\u85CF"}</button>
    `}else if(a.activeTab==="savings52")i=`
      <div class="cp-card" style="padding:10px 11px;display:flex;flex-direction:column;gap:8px;">
        <div class="w1-row-between" style="font-variant-numeric:tabular-nums;">
          <strong style="font-size:13px;color:var(--cp-ink);">\u5DF2\u6512 \xA5${y(l.savedAmount,0)} <span style="font-weight:600;color:var(--cp-ink-2);font-size:11px;">/ \u76EE\u6807 \xA5${y(l.targetAmount,0)}</span></strong>
          <span style="font-size:11px;font-weight:800;color:#e46835;">${l.stampedCount}/52 \u5468</span>
        </div>
        <div class="sl-prog-track" style="height:12px;">
          <div class="sl-prog-fill" style="width:${l.progressPct}%;"></div>
        </div>
        <div class="w1-tabs cols-2">
          <button type="button" class="w1-tab ${a.savingsMode==="fixed"?"active":""}" data-sl-smode="fixed">\u7B49\u989D\u7A33\u6512\uFF08\xA5${a.fixedWeeklyAmount}/\u5468\uFF09</button>
          <button type="button" class="w1-tab ${a.savingsMode==="step"?"active":""}" data-sl-smode="step">\u9012\u589E\u6311\u6218\uFF08\xA5${a.stepBaseAmount}\u8D77\uFF09</button>
        </div>
        ${ie?`<div class="w1-row-between" style="padding-top:2px;">
                <label class="w1-field-label" for="sl-goal-num">${a.savingsMode==="fixed"?"\u6BCF\u5468\u56FA\u5B9A\u91D1\u989D\uFF08\u5143\uFF09":"\u7B2C 1 \u5468\u8D77\u6B65\u91D1\u989D\uFF08\u5143\uFF09"}</label>
                <input id="sl-goal-num" type="number" class="w1-input" style="width:104px;text-align:right;" min="${a.savingsMode==="fixed"?10:5}" max="${a.savingsMode==="fixed"?5e4:1e3}" step="${a.savingsMode==="fixed"?50:5}" value="${a.savingsMode==="fixed"?a.fixedWeeklyAmount:a.stepBaseAmount}" />
              </div>`:""}
      </div>

      <div class="sl-w52-grid" role="grid" aria-label="52\u5468\u5B58\u94B1\u624B\u8D26\u683C">
        ${l.weeks.map(c=>`
            <button type="button" class="sl-w52-cell ${c.stamped?"stamped":""}" data-sl-week="${c.week}" aria-pressed="${c.stamped}">
              <span class="sl-w52-w">${c.label}</span>
              <span class="sl-w52-amt">\xA5${c.amount}</span>
              ${c.stamped?`<span class="sl-w52-seal">${vt}</span>`:""}
            </button>`).join("")}
      </div>
    `,s=`
      <button type="button" class="cp-btn primary w1-nowrap" id="btn-sl-open-save-card">\u5B58 3:4 \u5B58\u94B1\u8FDB\u5EA6\u5361</button>
      <button type="button" class="cp-btn w1-nowrap" id="btn-sl-goal-edit">${ie?"\u6536\u8D77\u76EE\u6807":"\u4E00\u952E\u6539\u76EE\u6807"}</button>
    `;else{let c=be(a.mortgagePrincipalWan,a.mortgageYears,a.mortgageRatePct),f=xe(a.annualTaxableIncome,a.yearEndBonus);i=`
      <div class="w1-tabs cols-2">
        <button type="button" class="w1-tab ${a.calcMode==="mortgage"?"active":""}" data-sl-cmode="mortgage">\u623F\u8D37\u5BF9\u6BD4</button>
        <button type="button" class="w1-tab ${a.calcMode==="bonus"?"active":""}" data-sl-cmode="bonus">\u5E74\u7EC8\u5956\u4E2A\u7A0E</button>
      </div>

      ${a.calcMode==="mortgage"?`<div class="cp-card" style="padding:10px;display:flex;flex-direction:column;gap:8px;">
              <div class="w1-grid-2">
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-m-wan">\u8D37\u6B3E\u603B\u989D\uFF08\u4E07\uFF09</label>
                  <input id="sl-m-wan" type="number" class="w1-input" min="1" max="5000" step="5" value="${a.mortgagePrincipalWan}" />
                </div>
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-m-yr">\u5E74\u9650\uFF08\u5E74\uFF09</label>
                  <input id="sl-m-yr" type="number" class="w1-input" min="1" max="40" step="1" value="${a.mortgageYears}" />
                </div>
              </div>
              <div class="w1-field-row">
                <label class="w1-field-label" for="sl-m-rate">\u5E74\u5229\u7387\uFF08%\uFF09</label>
                <input id="sl-m-rate" type="number" class="w1-input" min="0" max="15" step="0.05" value="${a.mortgageRatePct}" />
              </div>
            </div>

            <div class="sl-cmp-grid">
              <div class="sl-cmp-card">
                <span class="sl-cmp-title">\u7B49\u989D\u672C\u606F\uFF08\u6BCF\u6708\u76F8\u540C\uFF09</span>
                <span class="sl-cmp-val">\xA5${y(c.equalInstallment.monthlyPayment,0)}/\u6708</span>
                <span class="sl-cmp-sub">\u603B\u5229\u606F \xA5${y(c.equalInstallment.totalInterest/1e4,2)} \u4E07</span>
                <span class="sl-cmp-sub">\u603B\u8FD8\u6B3E \xA5${y(c.equalInstallment.totalPayment/1e4,2)} \u4E07</span>
              </div>
              <div class="sl-cmp-card recommended">
                <span class="sl-cmp-title">\u7B49\u989D\u672C\u91D1\uFF08\u9010\u6708\u9012\u51CF\uFF09</span>
                <span class="sl-cmp-val">\u9996\u6708 \xA5${y(c.equalPrincipal.firstMonthPayment,0)}</span>
                <span class="sl-cmp-sub">\u603B\u5229\u606F \xA5${y(c.equalPrincipal.totalInterest/1e4,2)} \u4E07</span>
                <span class="sl-cmp-sub">\u6BCF\u6708\u9012\u51CF \xA5${y(c.equalPrincipal.monthlyDrop,1)}</span>
              </div>
            </div>

            <div class="sl-green-banner">
              \u7B49\u989D\u672C\u91D1\u603B\u5229\u606F\u5C11\u4ED8 \xA5${y(c.savedInterestWan,2)} \u4E07\uFF08\u7EA6 \xA5${y(c.savedInterest,0)}\uFF09
            </div>`:`<div class="cp-card" style="padding:10px;display:flex;flex-direction:column;gap:8px;">
              <div class="w1-field-row">
                <label class="w1-field-label" for="sl-t-base">\u5E74\u5E94\u7EB3\u7A0E\u6240\u5F97\u989D\uFF08\u4E0D\u542B\u5E74\u7EC8\u5956\uFF0C\u5143\uFF09</label>
                <input id="sl-t-base" type="number" class="w1-input" min="-200000" max="5000000" step="5000" value="${a.annualTaxableIncome}" />
              </div>
              <div class="w1-field-row">
                <label class="w1-field-label" for="sl-t-bonus">\u5E74\u7EC8\u5956\u91D1\u989D\uFF08\u7A0E\u524D\uFF0C\u5143\uFF09</label>
                <input id="sl-t-bonus" type="number" class="w1-input" min="0" max="2000000" step="2000" value="${a.yearEndBonus}" />
              </div>
            </div>

            <div class="sl-cmp-grid">
              <div class="sl-cmp-card ${f.recommended==="separate"?"recommended":""}">
                <span class="sl-cmp-title">\u5355\u72EC\u8BA1\u7A0E\uFF08${f.separate.ratePct}% \u6863\uFF09</span>
                <span class="sl-cmp-val">\u5230\u624B \xA5${y(f.separate.net,0)}</span>
                <span class="sl-cmp-sub">\u6263\u7A0E \xA5${y(f.separate.tax,2)}</span>
              </div>
              <div class="sl-cmp-card ${f.recommended==="merged"?"recommended":""}">
                <span class="sl-cmp-title">\u5E76\u5165\u7EFC\u5408\u6240\u5F97</span>
                <span class="sl-cmp-val">\u5230\u624B \xA5${y(f.merged.net,0)}</span>
                <span class="sl-cmp-sub">\u6263\u7A0E \xA5${y(f.merged.tax,2)}</span>
              </div>
            </div>

            <div class="sl-green-banner">
              ${f.recommended==="equal"?"\u4E24\u5957\u65B9\u6848\u7A0E\u989D\u4E00\u81F4\uFF0C\u4EFB\u9009\u5176\u4E00\u5373\u53EF":`\u63A8\u8350\u65B9\u6848\uFF1A${f.recommended==="separate"?"\u5355\u72EC\u8BA1\u7A0E":"\u5E76\u5165\u7EFC\u5408\u6240\u5F97"} \xB7 \u7701\u7A0E \xA5${y(f.saveTax,2)}`}
            </div>
            ${f.trapNote?`<div style="font-size:11px;color:var(--cp-ink-2);padding:0 2px;">\u63D0\u793A\uFF1A${N(f.trapNote)}</div>`:""}`}
    `,s=`
      <button type="button" class="cp-btn primary w1-nowrap" id="btn-sl-copy-calc">\u590D\u5236\u5BF9\u6BD4\u7ED3\u8BBA</button>
      <button type="button" class="cp-btn w1-nowrap" id="btn-sl-reset-calc">\u6062\u590D\u793A\u8303\u6570</button>
    `}if(e.innerHTML=`
    <div class="w1-shell">
      <div class="cp-row" style="justify-content:space-between;align-items:center;gap:6px;flex-shrink:0;">
        <button type="button" class="cp-btn cp-btn-ghost w1-nowrap" id="btn-sl-back" style="padding:5px 9px;">\u2039 \u767E\u5B9D\u7BB1</button>
        <strong style="font-size:12.5px;white-space:nowrap;">\u5DE5\u4F4D\u7B97\u8D26\u5C0F\u62BD\u5C49</strong>
        <span class="w1-trust-pill"><span class="w1-trust-dot"></span>0 \u4E0A\u4F20</span>
      </div>

      <div class="w1-tabs" role="tablist" aria-label="\u5207\u6362\u5DE5\u4F4D\u7B97\u8D26\u529F\u80FD" style="flex-shrink:0;">
        <button type="button" class="w1-tab ${a.activeTab==="daily"?"active":""}" data-sl-tab="daily" role="tab" aria-selected="${a.activeTab==="daily"}">\u4ECA\u65E5\u6478\u9C7C\u8D5A</button>
        <button type="button" class="w1-tab ${a.activeTab==="savings52"?"active":""}" data-sl-tab="savings52" role="tab" aria-selected="${a.activeTab==="savings52"}">52\u5468\u5B58\u94B1</button>
        <button type="button" class="w1-tab ${a.activeTab==="calc"?"active":""}" data-sl-tab="calc" role="tab" aria-selected="${a.activeTab==="calc"}">\u901F\u7B97\u62BD\u5C49</button>
      </div>

      <div class="w1-scroll-body">
        ${i}
      </div>

      <div class="w1-act-bar">
        ${s}
      </div>
    </div>
  `,(n=e.querySelector("#btn-sl-back"))==null||n.addEventListener("click",()=>{Z(),O(),t.ui.goBackToToolbox()}),e.querySelectorAll("[data-sl-tab]").forEach(c=>{c.addEventListener("click",()=>{let f=c.dataset.slTab;f!==h.activeTab&&(O(),h.activeTab=f,A(t),P(e,t))})}),a.activeTab==="daily"){let c=()=>{h.privacyMask=!h.privacyMask,A(t),t.pet.playSound("boop"),P(e,t)};(d=e.querySelector("#btn-sl-mask-top"))==null||d.addEventListener("click",c),(o=e.querySelector("#btn-sl-mask-bot"))==null||o.addEventListener("click",c),(w=e.querySelector("#btn-sl-toggle-cfg"))==null||w.addEventListener("click",()=>{le=!le,P(e,t)});let f=(g,$)=>{var E;(E=e.querySelector(g))==null||E.addEventListener("change",C=>{h=D({...h,[$]:C.target.value}),A(t),P(e,t)})};f("#sl-in-salary","monthlySalary"),f("#sl-in-days","workDaysPerMonth"),f("#sl-in-start","startTime"),f("#sl-in-end","endTime"),(v=e.querySelector("#sl-cat-cycle"))==null||v.addEventListener("click",()=>{let g=_.map(E=>E.id),$=(g.indexOf(h.breed)+1)%g.length;h.breed=g[$],A(t),t.pet.playSound("boop"),P(e,t)}),e.querySelectorAll("[data-sl-main-breed]").forEach(g=>{g.addEventListener("click",()=>{h.breed=F(g.dataset.slMainBreed,"calico"),A(t),P(e,t)})}),(k=e.querySelector("#btn-sl-open-daily-card"))==null||k.addEventListener("click",()=>{O(),j="daily",P(e,t)}),de=window.setInterval(()=>{if(!document.body.contains(e)||h.activeTab!=="daily"||j){Z();return}if(h.privacyMask)return;let g=Y(h),$=e.querySelector("#sl-live-earned"),E=e.querySelector("#sl-live-prog-fill"),C=e.querySelector("#sl-live-prog-txt"),I=e.querySelector("#sl-live-remain"),V=e.querySelector("#sl-live-humor");$&&($.textContent=`\xA5 ${y(g.earnedToday,2)}`),E&&(E.style.width=`${g.progressPct}%`),C&&(C.textContent=`\u4E0A\u73ED\u8FDB\u5EA6 ${g.progressPct}%`),I&&(I.textContent=g.statusLabel),V&&(V.textContent=`\u6BCF\u79D2 +\xA5${g.perSecond.toFixed(3)} \xB7 \u4ECA\u5929\u5DF2\u8D5A\u56DE ${g.coffeeCount} \u676F\u51B0\u7F8E\u5F0F`)},1e3)}else if(a.activeTab==="savings52")e.querySelectorAll("[data-sl-smode]").forEach(c=>{c.addEventListener("click",()=>{h.savingsMode=c.dataset.slSmode==="step"?"step":"fixed",A(t),P(e,t)})}),(S=e.querySelector("#btn-sl-goal-edit"))==null||S.addEventListener("click",()=>{ie=!ie,P(e,t)}),(m=e.querySelector("#sl-goal-num"))==null||m.addEventListener("change",c=>{let f=h.savingsMode==="fixed"?"fixedWeeklyAmount":"stepBaseAmount";h=D({...h,[f]:c.target.value}),A(t),P(e,t)}),e.querySelectorAll("[data-sl-week]").forEach(c=>{c.addEventListener("click",()=>{let f=Number(c.dataset.slWeek),{nextState:g,added:$}=_e(h,f);h=g,A(t),$?(t.pet.playSound("bell"),t.pet.awardPoints(10,`52\u5468\u5B58\u94B1\u7B2C ${f} \u5468\u76D6\u7AE0`),t.pet.showDesktopNotice("52\u5468\u5B58\u94B1\u76D6\u732B\u722A +10 \u7ECF\u9A8C",2800),t.pet.showToast(`\u7B2C ${f} \u5468\u5DF2\u76D6\u732B\u722A \xB7 \u5C0F\u732B +10 \u7ECF\u9A8C`)):(t.pet.playSound("boop"),t.pet.showToast(`\u5DF2\u53D6\u6D88\u7B2C ${f} \u5468\u5370\u7AE0`)),P(e,t)})}),(x=e.querySelector("#btn-sl-open-save-card"))==null||x.addEventListener("click",()=>{O(),j="savings52",P(e,t)});else{e.querySelectorAll("[data-sl-cmode]").forEach(f=>{f.addEventListener("click",()=>{O(),h.calcMode=f.dataset.slCmode==="bonus"?"bonus":"mortgage",A(t),P(e,t)})});let c=(f,g)=>{var $;($=e.querySelector(f))==null||$.addEventListener("change",E=>{h=D({...h,[g]:E.target.value}),A(t),P(e,t)})};c("#sl-m-wan","mortgagePrincipalWan"),c("#sl-m-yr","mortgageYears"),c("#sl-m-rate","mortgageRatePct"),c("#sl-t-base","annualTaxableIncome"),c("#sl-t-bonus","yearEndBonus"),(u=e.querySelector("#btn-sl-copy-calc"))==null||u.addEventListener("click",async()=>{let f="";if(h.calcMode==="mortgage"){let g=be(h.mortgagePrincipalWan,h.mortgageYears,h.mortgageRatePct);f=`\u8D37\u6B3E ${h.mortgagePrincipalWan} \u4E07\uFF08${g.years} \u5E74 \xB7 ${g.annualRatePct}%\uFF09\uFF1A\u7B49\u989D\u672C\u606F\u6708\u4F9B \xA5${y(g.equalInstallment.monthlyPayment,0)}\uFF0C\u603B\u5229\u606F \xA5${y(g.equalInstallment.totalInterest/1e4,2)} \u4E07\uFF1B\u7B49\u989D\u672C\u91D1\u9996\u6708 \xA5${y(g.equalPrincipal.firstMonthPayment,0)}\uFF0C\u603B\u5229\u606F\u7701 \xA5${y(g.savedInterestWan,2)} \u4E07\u3002`}else{let g=xe(h.annualTaxableIncome,h.yearEndBonus);f=`\u5E74\u7EC8\u5956 \xA5${y(g.bonus,0)}\uFF1A\u5355\u72EC\u8BA1\u7A0E\u5230\u624B \xA5${y(g.separate.net,0)}\uFF08\u6263\u7A0E \xA5${y(g.separate.tax,2)}\uFF09\uFF0C\u5E76\u5165\u7EFC\u5408\u6240\u5F97\u5230\u624B \xA5${y(g.merged.net,0)}\uFF08\u6263\u7A0E \xA5${y(g.merged.tax,2)}\uFF09\uFF0C\u63A8\u8350${g.recommended==="separate"?"\u5355\u72EC\u8BA1\u7A0E":g.recommended==="merged"?"\u5E76\u5165\u7EFC\u5408\u6240\u5F97":"\u4EFB\u9009"}\uFF0C\u7701\u7A0E \xA5${y(g.saveTax,2)}\u3002`}try{await navigator.clipboard.writeText(f),t.pet.showToast("\u5BF9\u6BD4\u7ED3\u8BBA\u5DF2\u590D\u5236")}catch{t.pet.showToast("\u5DF2\u5B8C\u6210\u7CBE\u786E\u5BF9\u6BD4")}}),(b=e.querySelector("#btn-sl-reset-calc"))==null||b.addEventListener("click",()=>{let f=z();h.mortgagePrincipalWan=f.mortgagePrincipalWan,h.mortgageYears=f.mortgageYears,h.mortgageRatePct=f.mortgageRatePct,h.annualTaxableIncome=f.annualTaxableIncome,h.yearEndBonus=f.yearEndBonus,A(t),P(e,t)})}}var kt={id:"workday-money-drawer",version:"1.0.0",renderStatusStrip(){if(!ce||h.privacyMask)return null;let e=Y(h);return`\u4ECA\u65E5\u5E26\u85AA\u5DF2\u5165\u8D26 \xA5${y(e.earnedToday,2)} \xB7 \u4E0A\u73ED\u8FDB\u5EA6 ${e.progressPct}%`},renderView(e,t){wt(t).then(()=>{P(e,t)})},async onDisable(){Z()}},Lt=kt;export{Lt as default};
