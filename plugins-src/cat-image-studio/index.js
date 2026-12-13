var L=[{id:"onboard",label:"\u4EC5\u529E\u7406\u5165\u804C",text:"\u4EC5\u4F9B\u529E\u7406\u5165\u804C\u4F7F\u7528\uFF0C\u4ED6\u7528\u65E0\u6548"},{id:"rent",label:"\u4EC5\u79DF\u623F\u4F7F\u7528",text:"\u4EC5\u4F9B\u79DF\u623F\u6838\u9A8C\u4F7F\u7528\uFF0C\u4ED6\u7528\u65E0\u6548"},{id:"idcard",label:"\u4E2A\u4EBA\u8BC1\u4EF6\u9632\u76D7",text:"\u4EC5\u4F9B\u529E\u7406\u4E1A\u52A1\u4F7F\u7528\uFF0C\u4ED6\u7528\u65E0\u6548"},{id:"expense",label:"\u62A5\u9500\u4E13\u7528",text:"\u4EC5\u4F9B\u8D22\u52A1\u62A5\u9500\u51ED\u8BC1\u4F7F\u7528\uFF0C\u518D\u6B21\u590D\u5370\u65E0\u6548"}];function nt(t,r=""){if(t&&t.length>=12){if(t[0]===137&&t[1]===80&&t[2]===78&&t[3]===71)return"image/png";if(t[0]===255&&t[1]===216&&t[2]===255)return"image/jpeg";if(t[0]===82&&t[1]===73&&t[2]===70&&t[3]===70&&t[8]===87&&t[9]===69&&t[10]===66&&t[11]===80)return"image/webp";if(t[0]===71&&t[1]===73&&t[2]===70&&t[3]===56)return"image/gif";if(t[0]===66&&t[1]===77)return"image/bmp"}return r&&r.startsWith("image/")?r.toLowerCase():""}function Z(t){return t==="image/jpeg"?"jpg":t==="image/webp"?"webp":"png"}function J(t,r,n,s={}){let o=String(s.text||L[0].text).trim();if(!o)return;let i=s.appendDate?`${o} \xB7 ${s.dateText||""}`.trim():o,a=s.style==="stamp"?"stamp":"tiled",c=s.tone||"gray",u=Math.max(.08,Math.min(.65,Number(s.opacity??(a==="stamp"?.3:.23)))),m=Number(s.angle??-28),d={gray:`rgba(55, 44, 36, ${u})`,light:`rgba(255, 250, 242, ${Math.min(.7,u+.14)})`,red:`rgba(196, 60, 44, ${u})`},l=d[c]||d.gray,f=Math.max(13,Math.round(Math.min(r,n)*(a==="stamp"?.042:.029))),x=Math.max(12,Math.min(48,f));if(t.save(),t.font=`600 ${x}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei UI", sans-serif`,t.fillStyle=l,t.textAlign="center",t.textBaseline="middle",a==="stamp"){t.translate(r/2,n/2),t.rotate(m*Math.PI/180);let S=t.measureText(i),g=Math.round(x*.9),v=Math.round(x*.55),E=Math.min(r*.9,S.width+g*2),k=x+v*2;t.strokeStyle=l,t.lineWidth=Math.max(2,Math.round(x*.1)),t.strokeRect(-E/2,-k/2,E,k),t.fillText(i,0,1,E-g)}else{let S=t.measureText(i),g=s.density==="dense"?.8:s.density==="sparse"?1.32:.98,v=Math.max(x*4.4,Math.round((S.width+x*1.9)*g)),E=Math.max(x*2.9,Math.round(x*3.4*g)),k=Math.ceil(Math.hypot(r,n));t.translate(r/2,n/2),t.rotate(m*Math.PI/180);let C=0;for(let _=-k;_<=k;_+=E){let j=C%2===1?v*.5:0;for(let A=-k-v;A<=k+v;A+=v)t.fillText(i,A+j,_);C+=1}}t.restore()}var ft=(()=>{let t=new Uint32Array(256);for(let r=0;r<256;r+=1){let n=r;for(let s=0;s<8;s+=1)n=n&1?3988292384^n>>>1:n>>>1;t[r]=n>>>0}return t})();function xt(t){let r=4294967295;for(let n=0;n<t.length;n+=1)r=ft[(r^t[n])&255]^r>>>8;return(r^4294967295)>>>0}function ht(t=new Date){let r=Math.max(1980,t.getFullYear()),n=(t.getHours()&31)<<11|(t.getMinutes()&63)<<5|t.getSeconds()>>1&31,s=(r-1980&127)<<9|(t.getMonth()+1&15)<<5|t.getDate()&31;return{dosTime:n,dosDate:s}}function wt(t,r){let n=String(t||"file.bin").replace(/[\\:*?"<>|\x00-\x1f]/g,"_").replace(/^\/+/,"");if(!r.has(n))return r.add(n),n;let s=n.lastIndexOf("."),o=s>0?n.slice(0,s):n,i=s>0?n.slice(s):"",a=2;for(;r.has(`${o}_${a}${i}`);)a+=1;let c=`${o}_${a}${i}`;return r.add(c),c}function vt(t){if(!Array.isArray(t)||t.length===0)throw new Error("ZIP \u6253\u5305\u6761\u76EE\u4E0D\u80FD\u4E3A\u7A7A");let r=new TextEncoder,{dosTime:n,dosDate:s}=ht(),o=new Set,i=t.map(g=>{let v=wt(g.name,o),E=r.encode(v),k=g.data instanceof Uint8Array?g.data:new Uint8Array(g.data);return{nameBytes:E,data:k,crc:xt(k)}}),a=0,c=0;for(let g of i)a+=30+g.nameBytes.length+g.data.length,c+=46+g.nameBytes.length;let u=a+c+22,m=new Uint8Array(u),d=new DataView(m.buffer),l=0,f=[];for(let g of i)f.push(l),d.setUint32(l,67324752,!0),d.setUint16(l+4,20,!0),d.setUint16(l+6,2048,!0),d.setUint16(l+8,0,!0),d.setUint16(l+10,n,!0),d.setUint16(l+12,s,!0),d.setUint32(l+14,g.crc,!0),d.setUint32(l+18,g.data.length,!0),d.setUint32(l+22,g.data.length,!0),d.setUint16(l+26,g.nameBytes.length,!0),d.setUint16(l+28,0,!0),m.set(g.nameBytes,l+30),l+=30+g.nameBytes.length,m.set(g.data,l),l+=g.data.length;let x=l;for(let g=0;g<i.length;g+=1){let v=i[g];d.setUint32(l,33639248,!0),d.setUint16(l+4,20,!0),d.setUint16(l+6,20,!0),d.setUint16(l+8,2048,!0),d.setUint16(l+10,0,!0),d.setUint16(l+12,n,!0),d.setUint16(l+14,s,!0),d.setUint32(l+16,v.crc,!0),d.setUint32(l+20,v.data.length,!0),d.setUint32(l+24,v.data.length,!0),d.setUint16(l+28,v.nameBytes.length,!0),d.setUint16(l+30,0,!0),d.setUint16(l+32,0,!0),d.setUint16(l+34,0,!0),d.setUint16(l+36,0,!0),d.setUint32(l+38,0,!0),d.setUint32(l+42,f[g],!0),m.set(v.nameBytes,l+46),l+=46+v.nameBytes.length}let S=l-x;return d.setUint32(l,101010256,!0),d.setUint16(l+4,0,!0),d.setUint16(l+6,0,!0),d.setUint16(l+8,i.length,!0),d.setUint16(l+10,i.length,!0),d.setUint32(l+12,S,!0),d.setUint32(l+16,x,!0),d.setUint16(l+20,0,!0),m}function it(t){return new Blob([vt(t)],{type:"application/zip"})}function T(t,r){let n=kt(r),s=URL.createObjectURL(t),o=document.createElement("a");return o.href=s,o.download=n,o.rel="noopener",o.style.display="none",document.body.appendChild(o),o.click(),o.remove(),window.setTimeout(()=>URL.revokeObjectURL(s),12e3),n}async function R(t){if(!navigator.clipboard||typeof navigator.clipboard.write!="function"||typeof ClipboardItem>"u")return!1;let r=t;t.type!=="image/png"&&(r=await yt(t));try{return await navigator.clipboard.write([new ClipboardItem({"image/png":r})]),!0}catch{return!1}}async function yt(t){let r=await createImageBitmap(t);try{let n=document.createElement("canvas");n.width=r.width,n.height=r.height;let s=n.getContext("2d");if(!s)throw new Error("\u65E0\u6CD5\u521B\u5EFA\u7ED8\u56FE\u4E0A\u4E0B\u6587");return s.drawImage(r,0,0),await new Promise((o,i)=>{n.toBlob(a=>a?o(a):i(new Error("PNG \u8F6C\u6362\u5931\u8D25")),"image/png")})}finally{r.close()}}async function q(t,r="momoyu-export"){if(!t||t.length===0)return{mode:"empty",filename:""};if(t.length===1){let c=t[0],u=c.blob||new Blob([c.bytes],{type:c.mime||"application/octet-stream"});return{mode:"single",filename:T(u,c.filename)}}let n=[];for(let c of t){let u=c.bytes instanceof Uint8Array?c.bytes:new Uint8Array(await c.blob.arrayBuffer());n.push({name:c.filename,data:u})}let s=it(n),o=new Date,i=`${String(o.getMonth()+1).padStart(2,"0")}${String(o.getDate()).padStart(2,"0")}`,a=`${r}-${i}.zip`;return T(s,a),{mode:"zip",filename:a,count:t.length}}async function D(t){try{let r=typeof window<"u"?window.__TAURI_INTERNALS__:null;r&&typeof r.invoke=="function"&&await r.invoke("set_companion_pinned",{pinned:!!t})}catch{}}function kt(t){return String(t||"output").replace(/[\\/:*?"<>|\x00-\x1f]/g,"_").trim()||"output"}function y(t){let r=Math.max(0,Number(t)||0);return r<1024?`${r} B`:r<1024*1024?`${(r/1024).toFixed(r<10*1024?1:0)} KB`:`${(r/(1024*1024)).toFixed(2)} MB`}function at(t,r){return!t||t<=0?0:Math.round((t-r)/t*100)}function M(t){return String(t??"").replace(/[&<>"']/g,r=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[r]||r)}function I(){let t=new Date;return`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,"0")}-${String(t.getDate()).padStart(2,"0")}`}var F=class{constructor(r,n=null){this._getWorkerScript=r,this._fallbackExec=n,this._worker=null,this._workerUrl=null,this._seq=0,this._pending=new Map,this._disposedCount=0}get isAlive(){return this._worker!==null}get disposedCount(){return this._disposedCount}_ensureWorker(){if(this._worker)return this._worker;if(typeof Worker>"u"||typeof Blob>"u"||typeof URL>"u")return null;let r=this._getWorkerScript();if(!r)return null;let n=new Blob([r],{type:"text/javascript"});this._workerUrl=URL.createObjectURL(n);let s=new Worker(this._workerUrl);return s.onmessage=o=>{var c;let i=o.data||{},a=this._pending.get(i.id);if(a){if(i.type==="progress"){(c=a.onProgress)==null||c.call(a,i.progress);return}this._pending.delete(i.id),i.type==="error"?a.reject(new Error(i.message||"\u540E\u53F0\u5904\u7406\u5931\u8D25")):a.resolve(i.result)}},s.onerror=o=>{let i=(o==null?void 0:o.message)||"\u540E\u53F0\u5DE5\u4F5C\u7EBF\u7A0B\u53D1\u751F\u5F02\u5E38";for(let[,a]of this._pending)a.reject(new Error(i));this._pending.clear(),this.dispose()},this._worker=s,s}run(r,n,s={}){let o=this._ensureWorker();if(!o)return this._fallbackExec?this._fallbackExec(r,n,s.onProgress||(()=>{})):Promise.reject(new Error("\u5F53\u524D\u8FD0\u884C\u73AF\u5883\u4E0D\u652F\u6301\u540E\u53F0\u5904\u7406\u5F15\u64CE"));let i=++this._seq;return new Promise((a,c)=>{this._pending.set(i,{resolve:a,reject:c,onProgress:s.onProgress});try{o.postMessage({id:i,op:r,payload:n},s.transfer||[])}catch(u){this._pending.delete(i),c(u)}})}dispose(){for(let[,r]of this._pending)r.reject(new Error("\u5904\u7406\u5DF2\u53D6\u6D88"));if(this._pending.clear(),this._worker){try{this._worker.terminate()}catch{}this._worker=null,this._disposedCount+=1}if(this._workerUrl){try{URL.revokeObjectURL(this._workerUrl)}catch{}this._workerUrl=null}}};var st='<svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true" style="flex-shrink:0;"><rect x="3" y="7" width="10" height="7.5" rx="2.2" stroke="currentColor" stroke-width="1.7"/><path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',ct='<svg width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true" class="tbx-drop-icon"><rect x="7" y="10" width="28" height="24" rx="5.5" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.2"/><path d="M11 28.5l6.5-6.8 5.2 5.2 4-3.8 5.3 5.4" stroke="var(--cp-ink-2)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="15.5" cy="17.5" r="2.2" fill="var(--cp-gold)"/><ellipse cx="33" cy="33" rx="6.2" ry="5" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="2"/><circle cx="27.2" cy="25.8" r="2.2" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="1.7"/><circle cx="32.8" cy="23.8" r="2.3" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="1.7"/><circle cx="38.2" cy="26.2" r="2.1" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="1.7"/></svg>';var ot="momoyu-toolbox-p0-styles",$t=`
.tbx-root {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
  color: var(--cp-ink);
}
.tbx-root *, .tbx-root *::before, .tbx-root *::after {
  box-sizing: border-box;
}
.tbx-trust-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--cp-green-soft);
  color: var(--cp-green);
  font-size: 10.5px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  border: none;
  font-family: inherit;
}
.tbx-mode-bar {
  padding: 3px;
  border-radius: 999px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 3px;
  width: 100%;
}
.tbx-mode-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink-2);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  padding: 5px 2px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
}
.tbx-mode-btn:hover {
  color: var(--cp-ink);
}
.tbx-mode-btn.active {
  background: var(--cp-card);
  color: var(--cp-ink);
  box-shadow: var(--cp-card-shadow);
}
.tbx-dropzone {
  min-height: 142px;
  border: 1.5px dashed var(--cp-border-strong);
  background: var(--cp-soft);
  border-radius: 15px;
  padding: 16px 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  text-align: center;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease, transform 0.15s ease;
}
.tbx-dropzone:hover {
  border-color: var(--cp-accent);
  background: var(--cp-soft-hover);
}
.tbx-dropzone.dragover {
  border: 2px solid var(--cp-accent);
  background: var(--cp-accent-soft);
}
.tbx-dropzone.dragover .tbx-drop-icon {
  transform: scale(1.06);
}
.tbx-drop-icon {
  transition: transform 0.16s cubic-bezier(0.22, 1.15, 0.36, 1);
}
.tbx-drop-title {
  font-size: 12.5px;
  font-weight: 750;
  color: var(--cp-ink);
  line-height: 1.35;
}
.tbx-drop-sub {
  font-size: 11px;
  color: var(--cp-ink-2);
  line-height: 1.4;
}
.tbx-compact-bar {
  height: 36px;
  border: 1px dashed var(--cp-border-strong);
  background: var(--cp-soft);
  border-radius: 11px;
  padding: 0 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.tbx-compact-bar.dragover {
  border: 1.5px solid var(--cp-accent);
  background: var(--cp-accent-soft);
}
.tbx-compact-add {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink);
  font: inherit;
  font-size: 11.5px;
  font-weight: 700;
  padding: 4px 2px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  min-width: 0;
  flex: 1;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
}
.tbx-ellipsis-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tbx-chip-sep {
  width: 1px;
  height: 14px;
  background: var(--cp-border-strong);
  margin: 0 2px;
  flex-shrink: 0;
}
.tbx-compact-clear {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink-2);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  padding: 3px 6px;
  border-radius: 7px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.tbx-compact-clear:hover {
  background: var(--cp-soft-hover);
  color: var(--cp-red);
}
.tbx-card {
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  border-radius: 16px;
  padding: 10px 11px;
  box-shadow: var(--cp-card-shadow);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.tbx-chips-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
}
.tbx-chip {
  appearance: none;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  padding: 4px 9px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.13s ease;
}
.tbx-chip:hover {
  background: var(--cp-soft-hover);
  color: var(--cp-ink);
}
.tbx-chip.active {
  background: var(--cp-accent-soft);
  border-color: var(--cp-accent);
  color: var(--cp-ink);
  font-weight: 750;
}
.tbx-input {
  width: 100%;
  min-width: 0;
  border: 1px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink);
  border-radius: 10px;
  padding: 6px 9px;
  font: inherit;
  font-size: 12px;
  outline: none;
}
.tbx-input:focus {
  border-color: var(--cp-accent);
  background: var(--cp-card);
}
.tbx-input::placeholder {
  color: var(--cp-ink-2);
  opacity: 0.78;
}
.tbx-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 178px;
  overflow-y: auto;
  padding-right: 2px;
}
.tbx-item-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 7px;
  border-radius: 11px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  min-width: 0;
}
.tbx-thumb-36 {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
}
.tbx-item-meta {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.tbx-item-name {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--cp-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tbx-item-sub {
  font-size: 10.5px;
  color: var(--cp-ink-2);
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  font-variant-numeric: tabular-nums;
}
.tbx-tag-green {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--cp-green-soft);
  color: var(--cp-green);
  font-size: 10px;
  font-weight: 750;
  white-space: nowrap;
}
.tbx-tag-gold {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--cp-gold-soft);
  color: var(--cp-gold);
  font-size: 10px;
  font-weight: 750;
  white-space: nowrap;
}
.tbx-tag-soft {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  color: var(--cp-ink-2);
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
}
.tbx-icon-mini {
  appearance: none;
  border: 1px solid var(--cp-border);
  background: var(--cp-card);
  color: var(--cp-ink-2);
  width: 24px;
  height: 24px;
  border-radius: 7px;
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.tbx-icon-mini:hover {
  background: var(--cp-soft-hover);
  color: var(--cp-ink);
}
.tbx-preview-box {
  width: 100%;
  min-height: 120px;
  max-height: 184px;
  border-radius: 12px;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  position: relative;
  padding: 6px;
}
.tbx-preview-canvas {
  max-width: 100%;
  max-height: 170px;
  border-radius: 8px;
  display: block;
  box-shadow: var(--cp-card-shadow);
}
.tbx-order-strip {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding: 2px 0;
}
.tbx-order-chip {
  flex-shrink: 0;
  width: 64px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  border-radius: 10px;
  padding: 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.tbx-order-chip img {
  width: 54px;
  height: 40px;
  border-radius: 6px;
  object-fit: cover;
  display: block;
}
.tbx-order-acts {
  display: flex;
  gap: 2px;
  width: 100%;
  justify-content: center;
}
.tbx-order-acts button {
  appearance: none;
  border: none;
  background: var(--cp-card);
  color: var(--cp-ink-2);
  width: 16px;
  height: 16px;
  border-radius: 4px;
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
}
.tbx-order-acts button:hover {
  color: var(--cp-ink);
  background: var(--cp-soft-hover);
}
.tbx-result-banner {
  border-radius: 12px;
  padding: 8px 10px;
  background: var(--cp-green-soft);
  border: 1px solid var(--cp-border);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.tbx-result-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 750;
  color: var(--cp-ink);
  font-variant-numeric: tabular-nums;
}
.tbx-result-bar {
  height: 6px;
  border-radius: 999px;
  background: var(--cp-card);
  overflow: hidden;
}
.tbx-result-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--cp-green);
  transition: width 0.25s ease;
}
.tbx-notice-warn {
  border-radius: 11px;
  padding: 7px 9px;
  background: var(--cp-gold-soft);
  color: var(--cp-ink);
  font-size: 11px;
  line-height: 1.42;
}
.tbx-notice-err {
  border-radius: 11px;
  padding: 8px 10px;
  background: var(--cp-red-soft);
  color: var(--cp-red);
  font-size: 11px;
  font-weight: 650;
  line-height: 1.45;
}
.tbx-actions-row {
  display: flex;
  gap: 7px;
  width: 100%;
}
.tbx-actions-row .cp-btn {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tbx-actions-row .tbx-btn-grow {
  flex: 1;
  min-width: 0;
}
.tbx-progress-wrap {
  position: relative;
  overflow: hidden;
}
.tbx-progress-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  background: var(--cp-accent-hover);
  opacity: 0.35;
  transition: width 0.16s ease;
  pointer-events: none;
}
.tbx-page-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 7px;
  max-height: 218px;
  overflow-y: auto;
  padding: 2px;
}
.tbx-page-card {
  position: relative;
  border-radius: 11px;
  border: 1.5px solid var(--cp-border);
  background: var(--cp-soft);
  padding: 5px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  cursor: grab;
  transition: border-color 0.14s ease, opacity 0.14s ease, transform 0.14s ease;
  min-width: 0;
}
.tbx-page-card.selected {
  border-color: var(--cp-accent);
  background: var(--cp-card);
}
.tbx-page-card.dimmed {
  opacity: 0.46;
}
.tbx-page-card.drag-over {
  border-color: var(--cp-accent);
  transform: scale(1.03);
}
.tbx-page-thumb-wrap {
  width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: 7px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.tbx-page-thumb-wrap img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  transition: transform 0.16s ease;
}
.tbx-page-skel {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--cp-ink-2);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.tbx-page-num {
  position: absolute;
  top: 4px;
  left: 4px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--cp-ink);
  color: var(--cp-paper);
  font-size: 9.5px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-variant-numeric: tabular-nums;
}
.tbx-page-check {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  border: 1.5px solid var(--cp-border-strong);
  background: var(--cp-card);
  color: var(--cp-accent-fg);
  font-size: 10px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.tbx-page-card.selected .tbx-page-check {
  background: var(--cp-accent);
  border-color: var(--cp-accent);
}
.tbx-page-foot {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2px;
}
.tbx-page-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  flex-shrink: 0;
}
.tbx-page-ctrls {
  display: flex;
  gap: 2px;
}
.tbx-page-ctrl {
  appearance: none;
  border: none;
  background: var(--cp-card);
  color: var(--cp-ink-2);
  width: 17px;
  height: 17px;
  border-radius: 5px;
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.tbx-page-ctrl:hover {
  background: var(--cp-soft-hover);
  color: var(--cp-ink);
}
.tbx-link-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  color: var(--cp-ink-2);
}
.tbx-text-links {
  display: inline-flex;
  gap: 7px;
  flex-shrink: 0;
}
.tbx-text-link {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink);
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  padding: 0;
  cursor: pointer;
  white-space: nowrap;
}
.tbx-text-link:hover {
  color: var(--cp-accent);
}
.tbx-subtoggle {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 3px;
  border-radius: 11px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
}
.tbx-subtoggle button {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink-2);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  padding: 5px 6px;
  border-radius: 8px;
  cursor: pointer;
  white-space: nowrap;
}
.tbx-subtoggle button.active {
  background: var(--cp-card);
  color: var(--cp-ink);
  box-shadow: var(--cp-card-shadow);
}
.tbx-wm-preview-wrap {
  position: relative;
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  padding: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 108px;
  max-height: 142px;
  overflow: hidden;
}
.tbx-wm-preview-wrap canvas {
  max-width: 100%;
  max-height: 128px;
  border-radius: 7px;
  box-shadow: var(--cp-card-shadow);
  display: block;
}
.tbx-hint-line {
  font-size: 10.5px;
  color: var(--cp-ink-2);
  line-height: 1.4;
}
`;function dt(){if(typeof document>"u"||document.getElementById(ot))return;let t=document.createElement("style");t.id=ot,t.textContent=$t,document.head.appendChild(t)}var St='"use strict";(()=>{var jo=Object.create;var Ca=Object.defineProperty;var Po=Object.getOwnPropertyDescriptor;var Xo=Object.getOwnPropertyNames;var Ko=Object.getPrototypeOf,Vo=Object.prototype.hasOwnProperty;var Ia=(e=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(e,{get:(n,t)=>(typeof require<"u"?require:n)[t]}):e)(function(e){if(typeof require<"u")return require.apply(this,arguments);throw Error(\'Dynamic require of "\'+e+\'" is not supported\')});var ne=(e,n)=>()=>(n||e((n={exports:{}}).exports,n),n.exports);var Yo=(e,n,t,r)=>{if(n&&typeof n=="object"||typeof n=="function")for(let c of Xo(n))!Vo.call(e,c)&&c!==t&&Ca(e,c,{get:()=>n[c],enumerable:!(r=Po(n,c))||r.enumerable});return e};var Qo=(e,n,t)=>(t=e!=null?jo(Ko(e)):{},Yo(n||!e||!e.__esModule?Ca(t,"default",{value:e,enumerable:!0}):t,e));var ze=ne(se=>{"use strict";var Jo=typeof Uint8Array<"u"&&typeof Uint16Array<"u"&&typeof Int32Array<"u";function Go(e,n){return Object.prototype.hasOwnProperty.call(e,n)}se.assign=function(e){for(var n=Array.prototype.slice.call(arguments,1);n.length;){var t=n.shift();if(t){if(typeof t!="object")throw new TypeError(t+"must be non-object");for(var r in t)Go(t,r)&&(e[r]=t[r])}}return e};se.shrinkBuf=function(e,n){return e.length===n?e:e.subarray?e.subarray(0,n):(e.length=n,e)};var ef={arraySet:function(e,n,t,r,c){if(n.subarray&&e.subarray){e.set(n.subarray(t,t+r),c);return}for(var a=0;a<r;a++)e[c+a]=n[t+a]},flattenChunks:function(e){var n,t,r,c,a,i;for(r=0,n=0,t=e.length;n<t;n++)r+=e[n].length;for(i=new Uint8Array(r),c=0,n=0,t=e.length;n<t;n++)a=e[n],i.set(a,c),c+=a.length;return i}},tf={arraySet:function(e,n,t,r,c){for(var a=0;a<r;a++)e[c+a]=n[t+a]},flattenChunks:function(e){return[].concat.apply([],e)}};se.setTyped=function(e){e?(se.Buf8=Uint8Array,se.Buf16=Uint16Array,se.Buf32=Int32Array,se.assign(se,ef)):(se.Buf8=Array,se.Buf16=Array,se.Buf32=Array,se.assign(se,tf))};se.setTyped(Jo)});var en=ne(ut=>{"use strict";var rf=ze(),af=4,za=0,Da=1,nf=2;function st(e){for(var n=e.length;--n>=0;)e[n]=0}var of=0,Ha=1,ff=2,lf=3,sf=258,Cr=29,At=256,xt=At+1+Cr,lt=30,Ir=19,$a=2*xt+1,Ye=15,Er=16,uf=7,zr=256,Wa=16,Na=17,Ua=18,Mr=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0],Gt=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13],hf=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,3,7],qa=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15],cf=512,De=new Array((xt+2)*2);st(De);var yt=new Array(lt*2);st(yt);var kt=new Array(cf);st(kt);var Et=new Array(sf-lf+1);st(Et);var Dr=new Array(Cr);st(Dr);var er=new Array(lt);st(er);function Sr(e,n,t,r,c){this.static_tree=e,this.extra_bits=n,this.extra_base=t,this.elems=r,this.max_length=c,this.has_stree=e&&e.length}var ja,Pa,Xa;function Ar(e,n){this.dyn_tree=e,this.max_code=0,this.stat_desc=n}function Ka(e){return e<256?kt[e]:kt[256+(e>>>7)]}function St(e,n){e.pending_buf[e.pending++]=n&255,e.pending_buf[e.pending++]=n>>>8&255}function he(e,n,t){e.bi_valid>Er-t?(e.bi_buf|=n<<e.bi_valid&65535,St(e,e.bi_buf),e.bi_buf=n>>Er-e.bi_valid,e.bi_valid+=t-Er):(e.bi_buf|=n<<e.bi_valid&65535,e.bi_valid+=t)}function Se(e,n,t){he(e,t[n*2],t[n*2+1])}function Va(e,n){var t=0;do t|=e&1,e>>>=1,t<<=1;while(--n>0);return t>>>1}function df(e){e.bi_valid===16?(St(e,e.bi_buf),e.bi_buf=0,e.bi_valid=0):e.bi_valid>=8&&(e.pending_buf[e.pending++]=e.bi_buf&255,e.bi_buf>>=8,e.bi_valid-=8)}function _f(e,n){var t=n.dyn_tree,r=n.max_code,c=n.stat_desc.static_tree,a=n.stat_desc.has_stree,i=n.stat_desc.extra_bits,o=n.stat_desc.extra_base,u=n.stat_desc.max_length,l,f,h,g,p,s,m=0;for(g=0;g<=Ye;g++)e.bl_count[g]=0;for(t[e.heap[e.heap_max]*2+1]=0,l=e.heap_max+1;l<$a;l++)f=e.heap[l],g=t[t[f*2+1]*2+1]+1,g>u&&(g=u,m++),t[f*2+1]=g,!(f>r)&&(e.bl_count[g]++,p=0,f>=o&&(p=i[f-o]),s=t[f*2],e.opt_len+=s*(g+p),a&&(e.static_len+=s*(c[f*2+1]+p)));if(m!==0){do{for(g=u-1;e.bl_count[g]===0;)g--;e.bl_count[g]--,e.bl_count[g+1]+=2,e.bl_count[u]--,m-=2}while(m>0);for(g=u;g!==0;g--)for(f=e.bl_count[g];f!==0;)h=e.heap[--l],!(h>r)&&(t[h*2+1]!==g&&(e.opt_len+=(g-t[h*2+1])*t[h*2],t[h*2+1]=g),f--)}}function Ya(e,n,t){var r=new Array(Ye+1),c=0,a,i;for(a=1;a<=Ye;a++)r[a]=c=c+t[a-1]<<1;for(i=0;i<=n;i++){var o=e[i*2+1];o!==0&&(e[i*2]=Va(r[o]++,o))}}function vf(){var e,n,t,r,c,a=new Array(Ye+1);for(t=0,r=0;r<Cr-1;r++)for(Dr[r]=t,e=0;e<1<<Mr[r];e++)Et[t++]=r;for(Et[t-1]=r,c=0,r=0;r<16;r++)for(er[r]=c,e=0;e<1<<Gt[r];e++)kt[c++]=r;for(c>>=7;r<lt;r++)for(er[r]=c<<7,e=0;e<1<<Gt[r]-7;e++)kt[256+c++]=r;for(n=0;n<=Ye;n++)a[n]=0;for(e=0;e<=143;)De[e*2+1]=8,e++,a[8]++;for(;e<=255;)De[e*2+1]=9,e++,a[9]++;for(;e<=279;)De[e*2+1]=7,e++,a[7]++;for(;e<=287;)De[e*2+1]=8,e++,a[8]++;for(Ya(De,xt+1,a),e=0;e<lt;e++)yt[e*2+1]=5,yt[e*2]=Va(e,5);ja=new Sr(De,Mr,At+1,xt,Ye),Pa=new Sr(yt,Gt,0,lt,Ye),Xa=new Sr(new Array(0),hf,0,Ir,uf)}function Qa(e){var n;for(n=0;n<xt;n++)e.dyn_ltree[n*2]=0;for(n=0;n<lt;n++)e.dyn_dtree[n*2]=0;for(n=0;n<Ir;n++)e.bl_tree[n*2]=0;e.dyn_ltree[zr*2]=1,e.opt_len=e.static_len=0,e.last_lit=e.matches=0}function Ja(e){e.bi_valid>8?St(e,e.bi_buf):e.bi_valid>0&&(e.pending_buf[e.pending++]=e.bi_buf),e.bi_buf=0,e.bi_valid=0}function gf(e,n,t,r){Ja(e),r&&(St(e,t),St(e,~t)),rf.arraySet(e.pending_buf,e.window,n,t,e.pending),e.pending+=t}function Ba(e,n,t,r){var c=n*2,a=t*2;return e[c]<e[a]||e[c]===e[a]&&r[n]<=r[t]}function Tr(e,n,t){for(var r=e.heap[t],c=t<<1;c<=e.heap_len&&(c<e.heap_len&&Ba(n,e.heap[c+1],e.heap[c],e.depth)&&c++,!Ba(n,r,e.heap[c],e.depth));)e.heap[t]=e.heap[c],t=c,c<<=1;e.heap[t]=r}function Oa(e,n,t){var r,c,a=0,i,o;if(e.last_lit!==0)do r=e.pending_buf[e.d_buf+a*2]<<8|e.pending_buf[e.d_buf+a*2+1],c=e.pending_buf[e.l_buf+a],a++,r===0?Se(e,c,n):(i=Et[c],Se(e,i+At+1,n),o=Mr[i],o!==0&&(c-=Dr[i],he(e,c,o)),r--,i=Ka(r),Se(e,i,t),o=Gt[i],o!==0&&(r-=er[i],he(e,r,o)));while(a<e.last_lit);Se(e,zr,n)}function Rr(e,n){var t=n.dyn_tree,r=n.stat_desc.static_tree,c=n.stat_desc.has_stree,a=n.stat_desc.elems,i,o,u=-1,l;for(e.heap_len=0,e.heap_max=$a,i=0;i<a;i++)t[i*2]!==0?(e.heap[++e.heap_len]=u=i,e.depth[i]=0):t[i*2+1]=0;for(;e.heap_len<2;)l=e.heap[++e.heap_len]=u<2?++u:0,t[l*2]=1,e.depth[l]=0,e.opt_len--,c&&(e.static_len-=r[l*2+1]);for(n.max_code=u,i=e.heap_len>>1;i>=1;i--)Tr(e,t,i);l=a;do i=e.heap[1],e.heap[1]=e.heap[e.heap_len--],Tr(e,t,1),o=e.heap[1],e.heap[--e.heap_max]=i,e.heap[--e.heap_max]=o,t[l*2]=t[i*2]+t[o*2],e.depth[l]=(e.depth[i]>=e.depth[o]?e.depth[i]:e.depth[o])+1,t[i*2+1]=t[o*2+1]=l,e.heap[1]=l++,Tr(e,t,1);while(e.heap_len>=2);e.heap[--e.heap_max]=e.heap[1],_f(e,n),Ya(t,u,e.bl_count)}function La(e,n,t){var r,c=-1,a,i=n[1],o=0,u=7,l=4;for(i===0&&(u=138,l=3),n[(t+1)*2+1]=65535,r=0;r<=t;r++)a=i,i=n[(r+1)*2+1],!(++o<u&&a===i)&&(o<l?e.bl_tree[a*2]+=o:a!==0?(a!==c&&e.bl_tree[a*2]++,e.bl_tree[Wa*2]++):o<=10?e.bl_tree[Na*2]++:e.bl_tree[Ua*2]++,o=0,c=a,i===0?(u=138,l=3):a===i?(u=6,l=3):(u=7,l=4))}function Fa(e,n,t){var r,c=-1,a,i=n[1],o=0,u=7,l=4;for(i===0&&(u=138,l=3),r=0;r<=t;r++)if(a=i,i=n[(r+1)*2+1],!(++o<u&&a===i)){if(o<l)do Se(e,a,e.bl_tree);while(--o!==0);else a!==0?(a!==c&&(Se(e,a,e.bl_tree),o--),Se(e,Wa,e.bl_tree),he(e,o-3,2)):o<=10?(Se(e,Na,e.bl_tree),he(e,o-3,3)):(Se(e,Ua,e.bl_tree),he(e,o-11,7));o=0,c=a,i===0?(u=138,l=3):a===i?(u=6,l=3):(u=7,l=4)}}function pf(e){var n;for(La(e,e.dyn_ltree,e.l_desc.max_code),La(e,e.dyn_dtree,e.d_desc.max_code),Rr(e,e.bl_desc),n=Ir-1;n>=3&&e.bl_tree[qa[n]*2+1]===0;n--);return e.opt_len+=3*(n+1)+5+5+4,n}function wf(e,n,t,r){var c;for(he(e,n-257,5),he(e,t-1,5),he(e,r-4,4),c=0;c<r;c++)he(e,e.bl_tree[qa[c]*2+1],3);Fa(e,e.dyn_ltree,n-1),Fa(e,e.dyn_dtree,t-1)}function bf(e){var n=4093624447,t;for(t=0;t<=31;t++,n>>>=1)if(n&1&&e.dyn_ltree[t*2]!==0)return za;if(e.dyn_ltree[18]!==0||e.dyn_ltree[20]!==0||e.dyn_ltree[26]!==0)return Da;for(t=32;t<At;t++)if(e.dyn_ltree[t*2]!==0)return Da;return za}var Za=!1;function mf(e){Za||(vf(),Za=!0),e.l_desc=new Ar(e.dyn_ltree,ja),e.d_desc=new Ar(e.dyn_dtree,Pa),e.bl_desc=new Ar(e.bl_tree,Xa),e.bi_buf=0,e.bi_valid=0,Qa(e)}function Ga(e,n,t,r){he(e,(of<<1)+(r?1:0),3),gf(e,n,t,!0)}function yf(e){he(e,Ha<<1,3),Se(e,zr,De),df(e)}function xf(e,n,t,r){var c,a,i=0;e.level>0?(e.strm.data_type===nf&&(e.strm.data_type=bf(e)),Rr(e,e.l_desc),Rr(e,e.d_desc),i=pf(e),c=e.opt_len+3+7>>>3,a=e.static_len+3+7>>>3,a<=c&&(c=a)):c=a=t+5,t+4<=c&&n!==-1?Ga(e,n,t,r):e.strategy===af||a===c?(he(e,(Ha<<1)+(r?1:0),3),Oa(e,De,yt)):(he(e,(ff<<1)+(r?1:0),3),wf(e,e.l_desc.max_code+1,e.d_desc.max_code+1,i+1),Oa(e,e.dyn_ltree,e.dyn_dtree)),Qa(e),r&&Ja(e)}function kf(e,n,t){return e.pending_buf[e.d_buf+e.last_lit*2]=n>>>8&255,e.pending_buf[e.d_buf+e.last_lit*2+1]=n&255,e.pending_buf[e.l_buf+e.last_lit]=t&255,e.last_lit++,n===0?e.dyn_ltree[t*2]++:(e.matches++,n--,e.dyn_ltree[(Et[t]+At+1)*2]++,e.dyn_dtree[Ka(n)*2]++),e.last_lit===e.lit_bufsize-1}ut._tr_init=mf;ut._tr_stored_block=Ga;ut._tr_flush_block=xf;ut._tr_tally=kf;ut._tr_align=yf});var Br=ne((rs,tn)=>{"use strict";function Ef(e,n,t,r){for(var c=e&65535|0,a=e>>>16&65535|0,i=0;t!==0;){i=t>2e3?2e3:t,t-=i;do c=c+n[r++]|0,a=a+c|0;while(--i);c%=65521,a%=65521}return c|a<<16|0}tn.exports=Ef});var Or=ne((as,rn)=>{"use strict";function Sf(){for(var e,n=[],t=0;t<256;t++){e=t;for(var r=0;r<8;r++)e=e&1?3988292384^e>>>1:e>>>1;n[t]=e}return n}var Af=Sf();function Tf(e,n,t,r){var c=Af,a=r+t;e^=-1;for(var i=r;i<a;i++)e=e>>>8^c[(e^n[i])&255];return e^-1}rn.exports=Tf});var tr=ne((ns,an)=>{"use strict";an.exports={2:"need dictionary",1:"stream end",0:"","-1":"file error","-2":"stream error","-3":"data error","-4":"insufficient memory","-5":"buffer error","-6":"incompatible version"}});var dn=ne(Me=>{"use strict";var ue=ze(),ve=en(),ln=Br(),Ze=Or(),Mf=tr(),et=0,Rf=1,Cf=3,Ue=4,nn=5,Te=0,on=1,ge=-2,If=-3,Lr=-5,zf=-1,Df=1,rr=2,Bf=3,Of=4,Lf=0,Ff=2,or=8,Zf=9,Hf=15,$f=8,Wf=29,Nf=256,Zr=Nf+1+Wf,Uf=30,qf=19,jf=2*Zr+1,Pf=15,j=3,We=258,ye=We+j+1,Xf=32,fr=42,Hr=69,ar=73,nr=91,ir=103,Qe=113,Mt=666,re=1,Rt=2,Je=3,dt=4,Kf=3;function Ne(e,n){return e.msg=Mf[n],n}function fn(e){return(e<<1)-(e>4?9:0)}function $e(e){for(var n=e.length;--n>=0;)e[n]=0}function He(e){var n=e.state,t=n.pending;t>e.avail_out&&(t=e.avail_out),t!==0&&(ue.arraySet(e.output,n.pending_buf,n.pending_out,t,e.next_out),e.next_out+=t,n.pending_out+=t,e.total_out+=t,e.avail_out-=t,n.pending-=t,n.pending===0&&(n.pending_out=0))}function ie(e,n){ve._tr_flush_block(e,e.block_start>=0?e.block_start:-1,e.strstart-e.block_start,n),e.block_start=e.strstart,He(e.strm)}function X(e,n){e.pending_buf[e.pending++]=n}function Tt(e,n){e.pending_buf[e.pending++]=n>>>8&255,e.pending_buf[e.pending++]=n&255}function Vf(e,n,t,r){var c=e.avail_in;return c>r&&(c=r),c===0?0:(e.avail_in-=c,ue.arraySet(n,e.input,e.next_in,c,t),e.state.wrap===1?e.adler=ln(e.adler,n,c,t):e.state.wrap===2&&(e.adler=Ze(e.adler,n,c,t)),e.next_in+=c,e.total_in+=c,c)}function sn(e,n){var t=e.max_chain_length,r=e.strstart,c,a,i=e.prev_length,o=e.nice_match,u=e.strstart>e.w_size-ye?e.strstart-(e.w_size-ye):0,l=e.window,f=e.w_mask,h=e.prev,g=e.strstart+We,p=l[r+i-1],s=l[r+i];e.prev_length>=e.good_match&&(t>>=2),o>e.lookahead&&(o=e.lookahead);do if(c=n,!(l[c+i]!==s||l[c+i-1]!==p||l[c]!==l[r]||l[++c]!==l[r+1])){r+=2,c++;do;while(l[++r]===l[++c]&&l[++r]===l[++c]&&l[++r]===l[++c]&&l[++r]===l[++c]&&l[++r]===l[++c]&&l[++r]===l[++c]&&l[++r]===l[++c]&&l[++r]===l[++c]&&r<g);if(a=We-(g-r),r=g-We,a>i){if(e.match_start=n,i=a,a>=o)break;p=l[r+i-1],s=l[r+i]}}while((n=h[n&f])>u&&--t!==0);return i<=e.lookahead?i:e.lookahead}function Ge(e){var n=e.w_size,t,r,c,a,i;do{if(a=e.window_size-e.lookahead-e.strstart,e.strstart>=n+(n-ye)){ue.arraySet(e.window,e.window,n,n,0),e.match_start-=n,e.strstart-=n,e.block_start-=n,r=e.hash_size,t=r;do c=e.head[--t],e.head[t]=c>=n?c-n:0;while(--r);r=n,t=r;do c=e.prev[--t],e.prev[t]=c>=n?c-n:0;while(--r);a+=n}if(e.strm.avail_in===0)break;if(r=Vf(e.strm,e.window,e.strstart+e.lookahead,a),e.lookahead+=r,e.lookahead+e.insert>=j)for(i=e.strstart-e.insert,e.ins_h=e.window[i],e.ins_h=(e.ins_h<<e.hash_shift^e.window[i+1])&e.hash_mask;e.insert&&(e.ins_h=(e.ins_h<<e.hash_shift^e.window[i+j-1])&e.hash_mask,e.prev[i&e.w_mask]=e.head[e.ins_h],e.head[e.ins_h]=i,i++,e.insert--,!(e.lookahead+e.insert<j)););}while(e.lookahead<ye&&e.strm.avail_in!==0)}function Yf(e,n){var t=65535;for(t>e.pending_buf_size-5&&(t=e.pending_buf_size-5);;){if(e.lookahead<=1){if(Ge(e),e.lookahead===0&&n===et)return re;if(e.lookahead===0)break}e.strstart+=e.lookahead,e.lookahead=0;var r=e.block_start+t;if((e.strstart===0||e.strstart>=r)&&(e.lookahead=e.strstart-r,e.strstart=r,ie(e,!1),e.strm.avail_out===0)||e.strstart-e.block_start>=e.w_size-ye&&(ie(e,!1),e.strm.avail_out===0))return re}return e.insert=0,n===Ue?(ie(e,!0),e.strm.avail_out===0?Je:dt):(e.strstart>e.block_start&&(ie(e,!1),e.strm.avail_out===0),re)}function Fr(e,n){for(var t,r;;){if(e.lookahead<ye){if(Ge(e),e.lookahead<ye&&n===et)return re;if(e.lookahead===0)break}if(t=0,e.lookahead>=j&&(e.ins_h=(e.ins_h<<e.hash_shift^e.window[e.strstart+j-1])&e.hash_mask,t=e.prev[e.strstart&e.w_mask]=e.head[e.ins_h],e.head[e.ins_h]=e.strstart),t!==0&&e.strstart-t<=e.w_size-ye&&(e.match_length=sn(e,t)),e.match_length>=j)if(r=ve._tr_tally(e,e.strstart-e.match_start,e.match_length-j),e.lookahead-=e.match_length,e.match_length<=e.max_lazy_match&&e.lookahead>=j){e.match_length--;do e.strstart++,e.ins_h=(e.ins_h<<e.hash_shift^e.window[e.strstart+j-1])&e.hash_mask,t=e.prev[e.strstart&e.w_mask]=e.head[e.ins_h],e.head[e.ins_h]=e.strstart;while(--e.match_length!==0);e.strstart++}else e.strstart+=e.match_length,e.match_length=0,e.ins_h=e.window[e.strstart],e.ins_h=(e.ins_h<<e.hash_shift^e.window[e.strstart+1])&e.hash_mask;else r=ve._tr_tally(e,0,e.window[e.strstart]),e.lookahead--,e.strstart++;if(r&&(ie(e,!1),e.strm.avail_out===0))return re}return e.insert=e.strstart<j-1?e.strstart:j-1,n===Ue?(ie(e,!0),e.strm.avail_out===0?Je:dt):e.last_lit&&(ie(e,!1),e.strm.avail_out===0)?re:Rt}function ht(e,n){for(var t,r,c;;){if(e.lookahead<ye){if(Ge(e),e.lookahead<ye&&n===et)return re;if(e.lookahead===0)break}if(t=0,e.lookahead>=j&&(e.ins_h=(e.ins_h<<e.hash_shift^e.window[e.strstart+j-1])&e.hash_mask,t=e.prev[e.strstart&e.w_mask]=e.head[e.ins_h],e.head[e.ins_h]=e.strstart),e.prev_length=e.match_length,e.prev_match=e.match_start,e.match_length=j-1,t!==0&&e.prev_length<e.max_lazy_match&&e.strstart-t<=e.w_size-ye&&(e.match_length=sn(e,t),e.match_length<=5&&(e.strategy===Df||e.match_length===j&&e.strstart-e.match_start>4096)&&(e.match_length=j-1)),e.prev_length>=j&&e.match_length<=e.prev_length){c=e.strstart+e.lookahead-j,r=ve._tr_tally(e,e.strstart-1-e.prev_match,e.prev_length-j),e.lookahead-=e.prev_length-1,e.prev_length-=2;do++e.strstart<=c&&(e.ins_h=(e.ins_h<<e.hash_shift^e.window[e.strstart+j-1])&e.hash_mask,t=e.prev[e.strstart&e.w_mask]=e.head[e.ins_h],e.head[e.ins_h]=e.strstart);while(--e.prev_length!==0);if(e.match_available=0,e.match_length=j-1,e.strstart++,r&&(ie(e,!1),e.strm.avail_out===0))return re}else if(e.match_available){if(r=ve._tr_tally(e,0,e.window[e.strstart-1]),r&&ie(e,!1),e.strstart++,e.lookahead--,e.strm.avail_out===0)return re}else e.match_available=1,e.strstart++,e.lookahead--}return e.match_available&&(r=ve._tr_tally(e,0,e.window[e.strstart-1]),e.match_available=0),e.insert=e.strstart<j-1?e.strstart:j-1,n===Ue?(ie(e,!0),e.strm.avail_out===0?Je:dt):e.last_lit&&(ie(e,!1),e.strm.avail_out===0)?re:Rt}function Qf(e,n){for(var t,r,c,a,i=e.window;;){if(e.lookahead<=We){if(Ge(e),e.lookahead<=We&&n===et)return re;if(e.lookahead===0)break}if(e.match_length=0,e.lookahead>=j&&e.strstart>0&&(c=e.strstart-1,r=i[c],r===i[++c]&&r===i[++c]&&r===i[++c])){a=e.strstart+We;do;while(r===i[++c]&&r===i[++c]&&r===i[++c]&&r===i[++c]&&r===i[++c]&&r===i[++c]&&r===i[++c]&&r===i[++c]&&c<a);e.match_length=We-(a-c),e.match_length>e.lookahead&&(e.match_length=e.lookahead)}if(e.match_length>=j?(t=ve._tr_tally(e,1,e.match_length-j),e.lookahead-=e.match_length,e.strstart+=e.match_length,e.match_length=0):(t=ve._tr_tally(e,0,e.window[e.strstart]),e.lookahead--,e.strstart++),t&&(ie(e,!1),e.strm.avail_out===0))return re}return e.insert=0,n===Ue?(ie(e,!0),e.strm.avail_out===0?Je:dt):e.last_lit&&(ie(e,!1),e.strm.avail_out===0)?re:Rt}function Jf(e,n){for(var t;;){if(e.lookahead===0&&(Ge(e),e.lookahead===0)){if(n===et)return re;break}if(e.match_length=0,t=ve._tr_tally(e,0,e.window[e.strstart]),e.lookahead--,e.strstart++,t&&(ie(e,!1),e.strm.avail_out===0))return re}return e.insert=0,n===Ue?(ie(e,!0),e.strm.avail_out===0?Je:dt):e.last_lit&&(ie(e,!1),e.strm.avail_out===0)?re:Rt}function Ae(e,n,t,r,c){this.good_length=e,this.max_lazy=n,this.nice_length=t,this.max_chain=r,this.func=c}var ct;ct=[new Ae(0,0,0,0,Yf),new Ae(4,4,8,4,Fr),new Ae(4,5,16,8,Fr),new Ae(4,6,32,32,Fr),new Ae(4,4,16,16,ht),new Ae(8,16,32,32,ht),new Ae(8,16,128,128,ht),new Ae(8,32,128,256,ht),new Ae(32,128,258,1024,ht),new Ae(32,258,258,4096,ht)];function Gf(e){e.window_size=2*e.w_size,$e(e.head),e.max_lazy_match=ct[e.level].max_lazy,e.good_match=ct[e.level].good_length,e.nice_match=ct[e.level].nice_length,e.max_chain_length=ct[e.level].max_chain,e.strstart=0,e.block_start=0,e.lookahead=0,e.insert=0,e.match_length=e.prev_length=j-1,e.match_available=0,e.ins_h=0}function el(){this.strm=null,this.status=0,this.pending_buf=null,this.pending_buf_size=0,this.pending_out=0,this.pending=0,this.wrap=0,this.gzhead=null,this.gzindex=0,this.method=or,this.last_flush=-1,this.w_size=0,this.w_bits=0,this.w_mask=0,this.window=null,this.window_size=0,this.prev=null,this.head=null,this.ins_h=0,this.hash_size=0,this.hash_bits=0,this.hash_mask=0,this.hash_shift=0,this.block_start=0,this.match_length=0,this.prev_match=0,this.match_available=0,this.strstart=0,this.match_start=0,this.lookahead=0,this.prev_length=0,this.max_chain_length=0,this.max_lazy_match=0,this.level=0,this.strategy=0,this.good_match=0,this.nice_match=0,this.dyn_ltree=new ue.Buf16(jf*2),this.dyn_dtree=new ue.Buf16((2*Uf+1)*2),this.bl_tree=new ue.Buf16((2*qf+1)*2),$e(this.dyn_ltree),$e(this.dyn_dtree),$e(this.bl_tree),this.l_desc=null,this.d_desc=null,this.bl_desc=null,this.bl_count=new ue.Buf16(Pf+1),this.heap=new ue.Buf16(2*Zr+1),$e(this.heap),this.heap_len=0,this.heap_max=0,this.depth=new ue.Buf16(2*Zr+1),$e(this.depth),this.l_buf=0,this.lit_bufsize=0,this.last_lit=0,this.d_buf=0,this.opt_len=0,this.static_len=0,this.matches=0,this.insert=0,this.bi_buf=0,this.bi_valid=0}function un(e){var n;return!e||!e.state?Ne(e,ge):(e.total_in=e.total_out=0,e.data_type=Ff,n=e.state,n.pending=0,n.pending_out=0,n.wrap<0&&(n.wrap=-n.wrap),n.status=n.wrap?fr:Qe,e.adler=n.wrap===2?0:1,n.last_flush=et,ve._tr_init(n),Te)}function hn(e){var n=un(e);return n===Te&&Gf(e.state),n}function tl(e,n){return!e||!e.state||e.state.wrap!==2?ge:(e.state.gzhead=n,Te)}function cn(e,n,t,r,c,a){if(!e)return ge;var i=1;if(n===zf&&(n=6),r<0?(i=0,r=-r):r>15&&(i=2,r-=16),c<1||c>Zf||t!==or||r<8||r>15||n<0||n>9||a<0||a>Of)return Ne(e,ge);r===8&&(r=9);var o=new el;return e.state=o,o.strm=e,o.wrap=i,o.gzhead=null,o.w_bits=r,o.w_size=1<<o.w_bits,o.w_mask=o.w_size-1,o.hash_bits=c+7,o.hash_size=1<<o.hash_bits,o.hash_mask=o.hash_size-1,o.hash_shift=~~((o.hash_bits+j-1)/j),o.window=new ue.Buf8(o.w_size*2),o.head=new ue.Buf16(o.hash_size),o.prev=new ue.Buf16(o.w_size),o.lit_bufsize=1<<c+6,o.pending_buf_size=o.lit_bufsize*4,o.pending_buf=new ue.Buf8(o.pending_buf_size),o.d_buf=1*o.lit_bufsize,o.l_buf=3*o.lit_bufsize,o.level=n,o.strategy=a,o.method=t,hn(e)}function rl(e,n){return cn(e,n,or,Hf,$f,Lf)}function al(e,n){var t,r,c,a;if(!e||!e.state||n>nn||n<0)return e?Ne(e,ge):ge;if(r=e.state,!e.output||!e.input&&e.avail_in!==0||r.status===Mt&&n!==Ue)return Ne(e,e.avail_out===0?Lr:ge);if(r.strm=e,t=r.last_flush,r.last_flush=n,r.status===fr)if(r.wrap===2)e.adler=0,X(r,31),X(r,139),X(r,8),r.gzhead?(X(r,(r.gzhead.text?1:0)+(r.gzhead.hcrc?2:0)+(r.gzhead.extra?4:0)+(r.gzhead.name?8:0)+(r.gzhead.comment?16:0)),X(r,r.gzhead.time&255),X(r,r.gzhead.time>>8&255),X(r,r.gzhead.time>>16&255),X(r,r.gzhead.time>>24&255),X(r,r.level===9?2:r.strategy>=rr||r.level<2?4:0),X(r,r.gzhead.os&255),r.gzhead.extra&&r.gzhead.extra.length&&(X(r,r.gzhead.extra.length&255),X(r,r.gzhead.extra.length>>8&255)),r.gzhead.hcrc&&(e.adler=Ze(e.adler,r.pending_buf,r.pending,0)),r.gzindex=0,r.status=Hr):(X(r,0),X(r,0),X(r,0),X(r,0),X(r,0),X(r,r.level===9?2:r.strategy>=rr||r.level<2?4:0),X(r,Kf),r.status=Qe);else{var i=or+(r.w_bits-8<<4)<<8,o=-1;r.strategy>=rr||r.level<2?o=0:r.level<6?o=1:r.level===6?o=2:o=3,i|=o<<6,r.strstart!==0&&(i|=Xf),i+=31-i%31,r.status=Qe,Tt(r,i),r.strstart!==0&&(Tt(r,e.adler>>>16),Tt(r,e.adler&65535)),e.adler=1}if(r.status===Hr)if(r.gzhead.extra){for(c=r.pending;r.gzindex<(r.gzhead.extra.length&65535)&&!(r.pending===r.pending_buf_size&&(r.gzhead.hcrc&&r.pending>c&&(e.adler=Ze(e.adler,r.pending_buf,r.pending-c,c)),He(e),c=r.pending,r.pending===r.pending_buf_size));)X(r,r.gzhead.extra[r.gzindex]&255),r.gzindex++;r.gzhead.hcrc&&r.pending>c&&(e.adler=Ze(e.adler,r.pending_buf,r.pending-c,c)),r.gzindex===r.gzhead.extra.length&&(r.gzindex=0,r.status=ar)}else r.status=ar;if(r.status===ar)if(r.gzhead.name){c=r.pending;do{if(r.pending===r.pending_buf_size&&(r.gzhead.hcrc&&r.pending>c&&(e.adler=Ze(e.adler,r.pending_buf,r.pending-c,c)),He(e),c=r.pending,r.pending===r.pending_buf_size)){a=1;break}r.gzindex<r.gzhead.name.length?a=r.gzhead.name.charCodeAt(r.gzindex++)&255:a=0,X(r,a)}while(a!==0);r.gzhead.hcrc&&r.pending>c&&(e.adler=Ze(e.adler,r.pending_buf,r.pending-c,c)),a===0&&(r.gzindex=0,r.status=nr)}else r.status=nr;if(r.status===nr)if(r.gzhead.comment){c=r.pending;do{if(r.pending===r.pending_buf_size&&(r.gzhead.hcrc&&r.pending>c&&(e.adler=Ze(e.adler,r.pending_buf,r.pending-c,c)),He(e),c=r.pending,r.pending===r.pending_buf_size)){a=1;break}r.gzindex<r.gzhead.comment.length?a=r.gzhead.comment.charCodeAt(r.gzindex++)&255:a=0,X(r,a)}while(a!==0);r.gzhead.hcrc&&r.pending>c&&(e.adler=Ze(e.adler,r.pending_buf,r.pending-c,c)),a===0&&(r.status=ir)}else r.status=ir;if(r.status===ir&&(r.gzhead.hcrc?(r.pending+2>r.pending_buf_size&&He(e),r.pending+2<=r.pending_buf_size&&(X(r,e.adler&255),X(r,e.adler>>8&255),e.adler=0,r.status=Qe)):r.status=Qe),r.pending!==0){if(He(e),e.avail_out===0)return r.last_flush=-1,Te}else if(e.avail_in===0&&fn(n)<=fn(t)&&n!==Ue)return Ne(e,Lr);if(r.status===Mt&&e.avail_in!==0)return Ne(e,Lr);if(e.avail_in!==0||r.lookahead!==0||n!==et&&r.status!==Mt){var u=r.strategy===rr?Jf(r,n):r.strategy===Bf?Qf(r,n):ct[r.level].func(r,n);if((u===Je||u===dt)&&(r.status=Mt),u===re||u===Je)return e.avail_out===0&&(r.last_flush=-1),Te;if(u===Rt&&(n===Rf?ve._tr_align(r):n!==nn&&(ve._tr_stored_block(r,0,0,!1),n===Cf&&($e(r.head),r.lookahead===0&&(r.strstart=0,r.block_start=0,r.insert=0))),He(e),e.avail_out===0))return r.last_flush=-1,Te}return n!==Ue?Te:r.wrap<=0?on:(r.wrap===2?(X(r,e.adler&255),X(r,e.adler>>8&255),X(r,e.adler>>16&255),X(r,e.adler>>24&255),X(r,e.total_in&255),X(r,e.total_in>>8&255),X(r,e.total_in>>16&255),X(r,e.total_in>>24&255)):(Tt(r,e.adler>>>16),Tt(r,e.adler&65535)),He(e),r.wrap>0&&(r.wrap=-r.wrap),r.pending!==0?Te:on)}function nl(e){var n;return!e||!e.state?ge:(n=e.state.status,n!==fr&&n!==Hr&&n!==ar&&n!==nr&&n!==ir&&n!==Qe&&n!==Mt?Ne(e,ge):(e.state=null,n===Qe?Ne(e,If):Te))}function il(e,n){var t=n.length,r,c,a,i,o,u,l,f;if(!e||!e.state||(r=e.state,i=r.wrap,i===2||i===1&&r.status!==fr||r.lookahead))return ge;for(i===1&&(e.adler=ln(e.adler,n,t,0)),r.wrap=0,t>=r.w_size&&(i===0&&($e(r.head),r.strstart=0,r.block_start=0,r.insert=0),f=new ue.Buf8(r.w_size),ue.arraySet(f,n,t-r.w_size,r.w_size,0),n=f,t=r.w_size),o=e.avail_in,u=e.next_in,l=e.input,e.avail_in=t,e.next_in=0,e.input=n,Ge(r);r.lookahead>=j;){c=r.strstart,a=r.lookahead-(j-1);do r.ins_h=(r.ins_h<<r.hash_shift^r.window[c+j-1])&r.hash_mask,r.prev[c&r.w_mask]=r.head[r.ins_h],r.head[r.ins_h]=c,c++;while(--a);r.strstart=c,r.lookahead=j-1,Ge(r)}return r.strstart+=r.lookahead,r.block_start=r.strstart,r.insert=r.lookahead,r.lookahead=0,r.match_length=r.prev_length=j-1,r.match_available=0,e.next_in=u,e.input=l,e.avail_in=o,r.wrap=i,Te}Me.deflateInit=rl;Me.deflateInit2=cn;Me.deflateReset=hn;Me.deflateResetKeep=un;Me.deflateSetHeader=tl;Me.deflate=al;Me.deflateEnd=nl;Me.deflateSetDictionary=il;Me.deflateInfo="pako deflate (from Nodeca project)"});var $r=ne(_t=>{"use strict";var lr=ze(),_n=!0,vn=!0;try{String.fromCharCode.apply(null,[0])}catch{_n=!1}try{String.fromCharCode.apply(null,new Uint8Array(1))}catch{vn=!1}var Ct=new lr.Buf8(256);for(Be=0;Be<256;Be++)Ct[Be]=Be>=252?6:Be>=248?5:Be>=240?4:Be>=224?3:Be>=192?2:1;var Be;Ct[254]=Ct[254]=1;_t.string2buf=function(e){var n,t,r,c,a,i=e.length,o=0;for(c=0;c<i;c++)t=e.charCodeAt(c),(t&64512)===55296&&c+1<i&&(r=e.charCodeAt(c+1),(r&64512)===56320&&(t=65536+(t-55296<<10)+(r-56320),c++)),o+=t<128?1:t<2048?2:t<65536?3:4;for(n=new lr.Buf8(o),a=0,c=0;a<o;c++)t=e.charCodeAt(c),(t&64512)===55296&&c+1<i&&(r=e.charCodeAt(c+1),(r&64512)===56320&&(t=65536+(t-55296<<10)+(r-56320),c++)),t<128?n[a++]=t:t<2048?(n[a++]=192|t>>>6,n[a++]=128|t&63):t<65536?(n[a++]=224|t>>>12,n[a++]=128|t>>>6&63,n[a++]=128|t&63):(n[a++]=240|t>>>18,n[a++]=128|t>>>12&63,n[a++]=128|t>>>6&63,n[a++]=128|t&63);return n};function gn(e,n){if(n<65534&&(e.subarray&&vn||!e.subarray&&_n))return String.fromCharCode.apply(null,lr.shrinkBuf(e,n));for(var t="",r=0;r<n;r++)t+=String.fromCharCode(e[r]);return t}_t.buf2binstring=function(e){return gn(e,e.length)};_t.binstring2buf=function(e){for(var n=new lr.Buf8(e.length),t=0,r=n.length;t<r;t++)n[t]=e.charCodeAt(t);return n};_t.buf2string=function(e,n){var t,r,c,a,i=n||e.length,o=new Array(i*2);for(r=0,t=0;t<i;){if(c=e[t++],c<128){o[r++]=c;continue}if(a=Ct[c],a>4){o[r++]=65533,t+=a-1;continue}for(c&=a===2?31:a===3?15:7;a>1&&t<i;)c=c<<6|e[t++]&63,a--;if(a>1){o[r++]=65533;continue}c<65536?o[r++]=c:(c-=65536,o[r++]=55296|c>>10&1023,o[r++]=56320|c&1023)}return gn(o,r)};_t.utf8border=function(e,n){var t;for(n=n||e.length,n>e.length&&(n=e.length),t=n-1;t>=0&&(e[t]&192)===128;)t--;return t<0||t===0?n:t+Ct[e[t]]>n?t:n}});var Wr=ne((fs,pn)=>{"use strict";function ol(){this.input=null,this.next_in=0,this.avail_in=0,this.total_in=0,this.output=null,this.next_out=0,this.avail_out=0,this.total_out=0,this.msg="",this.state=null,this.data_type=2,this.adler=0}pn.exports=ol});var yn=ne(Dt=>{"use strict";var It=dn(),zt=ze(),Ur=$r(),qr=tr(),fl=Wr(),mn=Object.prototype.toString,ll=0,Nr=4,vt=0,wn=1,bn=2,sl=-1,ul=0,hl=8;function tt(e){if(!(this instanceof tt))return new tt(e);this.options=zt.assign({level:sl,method:hl,chunkSize:16384,windowBits:15,memLevel:8,strategy:ul,to:""},e||{});var n=this.options;n.raw&&n.windowBits>0?n.windowBits=-n.windowBits:n.gzip&&n.windowBits>0&&n.windowBits<16&&(n.windowBits+=16),this.err=0,this.msg="",this.ended=!1,this.chunks=[],this.strm=new fl,this.strm.avail_out=0;var t=It.deflateInit2(this.strm,n.level,n.method,n.windowBits,n.memLevel,n.strategy);if(t!==vt)throw new Error(qr[t]);if(n.header&&It.deflateSetHeader(this.strm,n.header),n.dictionary){var r;if(typeof n.dictionary=="string"?r=Ur.string2buf(n.dictionary):mn.call(n.dictionary)==="[object ArrayBuffer]"?r=new Uint8Array(n.dictionary):r=n.dictionary,t=It.deflateSetDictionary(this.strm,r),t!==vt)throw new Error(qr[t]);this._dict_set=!0}}tt.prototype.push=function(e,n){var t=this.strm,r=this.options.chunkSize,c,a;if(this.ended)return!1;a=n===~~n?n:n===!0?Nr:ll,typeof e=="string"?t.input=Ur.string2buf(e):mn.call(e)==="[object ArrayBuffer]"?t.input=new Uint8Array(e):t.input=e,t.next_in=0,t.avail_in=t.input.length;do{if(t.avail_out===0&&(t.output=new zt.Buf8(r),t.next_out=0,t.avail_out=r),c=It.deflate(t,a),c!==wn&&c!==vt)return this.onEnd(c),this.ended=!0,!1;(t.avail_out===0||t.avail_in===0&&(a===Nr||a===bn))&&(this.options.to==="string"?this.onData(Ur.buf2binstring(zt.shrinkBuf(t.output,t.next_out))):this.onData(zt.shrinkBuf(t.output,t.next_out)))}while((t.avail_in>0||t.avail_out===0)&&c!==wn);return a===Nr?(c=It.deflateEnd(this.strm),this.onEnd(c),this.ended=!0,c===vt):(a===bn&&(this.onEnd(vt),t.avail_out=0),!0)};tt.prototype.onData=function(e){this.chunks.push(e)};tt.prototype.onEnd=function(e){e===vt&&(this.options.to==="string"?this.result=this.chunks.join(""):this.result=zt.flattenChunks(this.chunks)),this.chunks=[],this.err=e,this.msg=this.strm.msg};function jr(e,n){var t=new tt(n);if(t.push(e,!0),t.err)throw t.msg||qr[t.err];return t.result}function cl(e,n){return n=n||{},n.raw=!0,jr(e,n)}function dl(e,n){return n=n||{},n.gzip=!0,jr(e,n)}Dt.Deflate=tt;Dt.deflate=jr;Dt.deflateRaw=cl;Dt.gzip=dl});var kn=ne((ss,xn)=>{"use strict";var sr=30,_l=12;xn.exports=function(n,t){var r,c,a,i,o,u,l,f,h,g,p,s,m,y,v,w,k,A,S,R,E,M,D,F,C;r=n.state,c=n.next_in,F=n.input,a=c+(n.avail_in-5),i=n.next_out,C=n.output,o=i-(t-n.avail_out),u=i+(n.avail_out-257),l=r.dmax,f=r.wsize,h=r.whave,g=r.wnext,p=r.window,s=r.hold,m=r.bits,y=r.lencode,v=r.distcode,w=(1<<r.lenbits)-1,k=(1<<r.distbits)-1;e:do{m<15&&(s+=F[c++]<<m,m+=8,s+=F[c++]<<m,m+=8),A=y[s&w];t:for(;;){if(S=A>>>24,s>>>=S,m-=S,S=A>>>16&255,S===0)C[i++]=A&65535;else if(S&16){R=A&65535,S&=15,S&&(m<S&&(s+=F[c++]<<m,m+=8),R+=s&(1<<S)-1,s>>>=S,m-=S),m<15&&(s+=F[c++]<<m,m+=8,s+=F[c++]<<m,m+=8),A=v[s&k];r:for(;;){if(S=A>>>24,s>>>=S,m-=S,S=A>>>16&255,S&16){if(E=A&65535,S&=15,m<S&&(s+=F[c++]<<m,m+=8,m<S&&(s+=F[c++]<<m,m+=8)),E+=s&(1<<S)-1,E>l){n.msg="invalid distance too far back",r.mode=sr;break e}if(s>>>=S,m-=S,S=i-o,E>S){if(S=E-S,S>h&&r.sane){n.msg="invalid distance too far back",r.mode=sr;break e}if(M=0,D=p,g===0){if(M+=f-S,S<R){R-=S;do C[i++]=p[M++];while(--S);M=i-E,D=C}}else if(g<S){if(M+=f+g-S,S-=g,S<R){R-=S;do C[i++]=p[M++];while(--S);if(M=0,g<R){S=g,R-=S;do C[i++]=p[M++];while(--S);M=i-E,D=C}}}else if(M+=g-S,S<R){R-=S;do C[i++]=p[M++];while(--S);M=i-E,D=C}for(;R>2;)C[i++]=D[M++],C[i++]=D[M++],C[i++]=D[M++],R-=3;R&&(C[i++]=D[M++],R>1&&(C[i++]=D[M++]))}else{M=i-E;do C[i++]=C[M++],C[i++]=C[M++],C[i++]=C[M++],R-=3;while(R>2);R&&(C[i++]=C[M++],R>1&&(C[i++]=C[M++]))}}else if((S&64)===0){A=v[(A&65535)+(s&(1<<S)-1)];continue r}else{n.msg="invalid distance code",r.mode=sr;break e}break}}else if((S&64)===0){A=y[(A&65535)+(s&(1<<S)-1)];continue t}else if(S&32){r.mode=_l;break e}else{n.msg="invalid literal/length code",r.mode=sr;break e}break}}while(c<a&&i<u);R=m>>3,c-=R,m-=R<<3,s&=(1<<m)-1,n.next_in=c,n.next_out=i,n.avail_in=c<a?5+(a-c):5-(c-a),n.avail_out=i<u?257+(u-i):257-(i-u),r.hold=s,r.bits=m}});var Cn=ne((us,Rn)=>{"use strict";var En=ze(),gt=15,Sn=852,An=592,Tn=0,Pr=1,Mn=2,vl=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258,0,0],gl=[16,16,16,16,16,16,16,16,17,17,17,17,18,18,18,18,19,19,19,19,20,20,20,20,21,21,21,21,16,72,78],pl=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577,0,0],wl=[16,16,16,16,17,17,18,18,19,19,20,20,21,21,22,22,23,23,24,24,25,25,26,26,27,27,28,28,29,29,64,64];Rn.exports=function(n,t,r,c,a,i,o,u){var l=u.bits,f=0,h=0,g=0,p=0,s=0,m=0,y=0,v=0,w=0,k=0,A,S,R,E,M,D=null,F=0,C,B=new En.Buf16(gt+1),N=new En.Buf16(gt+1),W=null,U=0,$,q,Z;for(f=0;f<=gt;f++)B[f]=0;for(h=0;h<c;h++)B[t[r+h]]++;for(s=l,p=gt;p>=1&&B[p]===0;p--);if(s>p&&(s=p),p===0)return a[i++]=1<<24|64<<16|0,a[i++]=1<<24|64<<16|0,u.bits=1,0;for(g=1;g<p&&B[g]===0;g++);for(s<g&&(s=g),v=1,f=1;f<=gt;f++)if(v<<=1,v-=B[f],v<0)return-1;if(v>0&&(n===Tn||p!==1))return-1;for(N[1]=0,f=1;f<gt;f++)N[f+1]=N[f]+B[f];for(h=0;h<c;h++)t[r+h]!==0&&(o[N[t[r+h]]++]=h);if(n===Tn?(D=W=o,C=19):n===Pr?(D=vl,F-=257,W=gl,U-=257,C=256):(D=pl,W=wl,C=-1),k=0,h=0,f=g,M=i,m=s,y=0,R=-1,w=1<<s,E=w-1,n===Pr&&w>Sn||n===Mn&&w>An)return 1;for(;;){$=f-y,o[h]<C?(q=0,Z=o[h]):o[h]>C?(q=W[U+o[h]],Z=D[F+o[h]]):(q=96,Z=0),A=1<<f-y,S=1<<m,g=S;do S-=A,a[M+(k>>y)+S]=$<<24|q<<16|Z|0;while(S!==0);for(A=1<<f-1;k&A;)A>>=1;if(A!==0?(k&=A-1,k+=A):k=0,h++,--B[f]===0){if(f===p)break;f=t[r+o[h]]}if(f>s&&(k&E)!==R){for(y===0&&(y=s),M+=g,m=f-y,v=1<<m;m+y<p&&(v-=B[m+y],!(v<=0));)m++,v<<=1;if(w+=1<<m,n===Pr&&w>Sn||n===Mn&&w>An)return 1;R=k&E,a[R]=s<<24|m<<16|M-i|0}}return k!==0&&(a[M+k]=f-y<<24|64<<16|0),u.bits=s,0}});var hi=ne(xe=>{"use strict";var de=ze(),Jr=Br(),Re=Or(),bl=kn(),Bt=Cn(),ml=0,ri=1,ai=2,In=4,yl=5,ur=6,rt=0,xl=1,kl=2,pe=-2,ni=-3,Gr=-4,El=-5,zn=8,ii=1,Dn=2,Bn=3,On=4,Ln=5,Fn=6,Zn=7,Hn=8,$n=9,Wn=10,dr=11,Oe=12,Xr=13,Nn=14,Kr=15,Un=16,qn=17,jn=18,Pn=19,hr=20,cr=21,Xn=22,Kn=23,Vn=24,Yn=25,Qn=26,Vr=27,Jn=28,Gn=29,Q=30,ea=31,Sl=32,Al=852,Tl=592,Ml=15,Rl=Ml;function ei(e){return(e>>>24&255)+(e>>>8&65280)+((e&65280)<<8)+((e&255)<<24)}function Cl(){this.mode=0,this.last=!1,this.wrap=0,this.havedict=!1,this.flags=0,this.dmax=0,this.check=0,this.total=0,this.head=null,this.wbits=0,this.wsize=0,this.whave=0,this.wnext=0,this.window=null,this.hold=0,this.bits=0,this.length=0,this.offset=0,this.extra=0,this.lencode=null,this.distcode=null,this.lenbits=0,this.distbits=0,this.ncode=0,this.nlen=0,this.ndist=0,this.have=0,this.next=null,this.lens=new de.Buf16(320),this.work=new de.Buf16(288),this.lendyn=null,this.distdyn=null,this.sane=0,this.back=0,this.was=0}function oi(e){var n;return!e||!e.state?pe:(n=e.state,e.total_in=e.total_out=n.total=0,e.msg="",n.wrap&&(e.adler=n.wrap&1),n.mode=ii,n.last=0,n.havedict=0,n.dmax=32768,n.head=null,n.hold=0,n.bits=0,n.lencode=n.lendyn=new de.Buf32(Al),n.distcode=n.distdyn=new de.Buf32(Tl),n.sane=1,n.back=-1,rt)}function fi(e){var n;return!e||!e.state?pe:(n=e.state,n.wsize=0,n.whave=0,n.wnext=0,oi(e))}function li(e,n){var t,r;return!e||!e.state||(r=e.state,n<0?(t=0,n=-n):(t=(n>>4)+1,n<48&&(n&=15)),n&&(n<8||n>15))?pe:(r.window!==null&&r.wbits!==n&&(r.window=null),r.wrap=t,r.wbits=n,fi(e))}function si(e,n){var t,r;return e?(r=new Cl,e.state=r,r.window=null,t=li(e,n),t!==rt&&(e.state=null),t):pe}function Il(e){return si(e,Rl)}var ti=!0,Yr,Qr;function zl(e){if(ti){var n;for(Yr=new de.Buf32(512),Qr=new de.Buf32(32),n=0;n<144;)e.lens[n++]=8;for(;n<256;)e.lens[n++]=9;for(;n<280;)e.lens[n++]=7;for(;n<288;)e.lens[n++]=8;for(Bt(ri,e.lens,0,288,Yr,0,e.work,{bits:9}),n=0;n<32;)e.lens[n++]=5;Bt(ai,e.lens,0,32,Qr,0,e.work,{bits:5}),ti=!1}e.lencode=Yr,e.lenbits=9,e.distcode=Qr,e.distbits=5}function ui(e,n,t,r){var c,a=e.state;return a.window===null&&(a.wsize=1<<a.wbits,a.wnext=0,a.whave=0,a.window=new de.Buf8(a.wsize)),r>=a.wsize?(de.arraySet(a.window,n,t-a.wsize,a.wsize,0),a.wnext=0,a.whave=a.wsize):(c=a.wsize-a.wnext,c>r&&(c=r),de.arraySet(a.window,n,t-r,c,a.wnext),r-=c,r?(de.arraySet(a.window,n,t-r,r,0),a.wnext=r,a.whave=a.wsize):(a.wnext+=c,a.wnext===a.wsize&&(a.wnext=0),a.whave<a.wsize&&(a.whave+=c))),0}function Dl(e,n){var t,r,c,a,i,o,u,l,f,h,g,p,s,m,y=0,v,w,k,A,S,R,E,M,D=new de.Buf8(4),F,C,B=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];if(!e||!e.state||!e.output||!e.input&&e.avail_in!==0)return pe;t=e.state,t.mode===Oe&&(t.mode=Xr),i=e.next_out,c=e.output,u=e.avail_out,a=e.next_in,r=e.input,o=e.avail_in,l=t.hold,f=t.bits,h=o,g=u,M=rt;e:for(;;)switch(t.mode){case ii:if(t.wrap===0){t.mode=Xr;break}for(;f<16;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}if(t.wrap&2&&l===35615){t.check=0,D[0]=l&255,D[1]=l>>>8&255,t.check=Re(t.check,D,2,0),l=0,f=0,t.mode=Dn;break}if(t.flags=0,t.head&&(t.head.done=!1),!(t.wrap&1)||(((l&255)<<8)+(l>>8))%31){e.msg="incorrect header check",t.mode=Q;break}if((l&15)!==zn){e.msg="unknown compression method",t.mode=Q;break}if(l>>>=4,f-=4,E=(l&15)+8,t.wbits===0)t.wbits=E;else if(E>t.wbits){e.msg="invalid window size",t.mode=Q;break}t.dmax=1<<E,e.adler=t.check=1,t.mode=l&512?Wn:Oe,l=0,f=0;break;case Dn:for(;f<16;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}if(t.flags=l,(t.flags&255)!==zn){e.msg="unknown compression method",t.mode=Q;break}if(t.flags&57344){e.msg="unknown header flags set",t.mode=Q;break}t.head&&(t.head.text=l>>8&1),t.flags&512&&(D[0]=l&255,D[1]=l>>>8&255,t.check=Re(t.check,D,2,0)),l=0,f=0,t.mode=Bn;case Bn:for(;f<32;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}t.head&&(t.head.time=l),t.flags&512&&(D[0]=l&255,D[1]=l>>>8&255,D[2]=l>>>16&255,D[3]=l>>>24&255,t.check=Re(t.check,D,4,0)),l=0,f=0,t.mode=On;case On:for(;f<16;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}t.head&&(t.head.xflags=l&255,t.head.os=l>>8),t.flags&512&&(D[0]=l&255,D[1]=l>>>8&255,t.check=Re(t.check,D,2,0)),l=0,f=0,t.mode=Ln;case Ln:if(t.flags&1024){for(;f<16;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}t.length=l,t.head&&(t.head.extra_len=l),t.flags&512&&(D[0]=l&255,D[1]=l>>>8&255,t.check=Re(t.check,D,2,0)),l=0,f=0}else t.head&&(t.head.extra=null);t.mode=Fn;case Fn:if(t.flags&1024&&(p=t.length,p>o&&(p=o),p&&(t.head&&(E=t.head.extra_len-t.length,t.head.extra||(t.head.extra=new Array(t.head.extra_len)),de.arraySet(t.head.extra,r,a,p,E)),t.flags&512&&(t.check=Re(t.check,r,p,a)),o-=p,a+=p,t.length-=p),t.length))break e;t.length=0,t.mode=Zn;case Zn:if(t.flags&2048){if(o===0)break e;p=0;do E=r[a+p++],t.head&&E&&t.length<65536&&(t.head.name+=String.fromCharCode(E));while(E&&p<o);if(t.flags&512&&(t.check=Re(t.check,r,p,a)),o-=p,a+=p,E)break e}else t.head&&(t.head.name=null);t.length=0,t.mode=Hn;case Hn:if(t.flags&4096){if(o===0)break e;p=0;do E=r[a+p++],t.head&&E&&t.length<65536&&(t.head.comment+=String.fromCharCode(E));while(E&&p<o);if(t.flags&512&&(t.check=Re(t.check,r,p,a)),o-=p,a+=p,E)break e}else t.head&&(t.head.comment=null);t.mode=$n;case $n:if(t.flags&512){for(;f<16;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}if(l!==(t.check&65535)){e.msg="header crc mismatch",t.mode=Q;break}l=0,f=0}t.head&&(t.head.hcrc=t.flags>>9&1,t.head.done=!0),e.adler=t.check=0,t.mode=Oe;break;case Wn:for(;f<32;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}e.adler=t.check=ei(l),l=0,f=0,t.mode=dr;case dr:if(t.havedict===0)return e.next_out=i,e.avail_out=u,e.next_in=a,e.avail_in=o,t.hold=l,t.bits=f,kl;e.adler=t.check=1,t.mode=Oe;case Oe:if(n===yl||n===ur)break e;case Xr:if(t.last){l>>>=f&7,f-=f&7,t.mode=Vr;break}for(;f<3;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}switch(t.last=l&1,l>>>=1,f-=1,l&3){case 0:t.mode=Nn;break;case 1:if(zl(t),t.mode=hr,n===ur){l>>>=2,f-=2;break e}break;case 2:t.mode=qn;break;case 3:e.msg="invalid block type",t.mode=Q}l>>>=2,f-=2;break;case Nn:for(l>>>=f&7,f-=f&7;f<32;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}if((l&65535)!==(l>>>16^65535)){e.msg="invalid stored block lengths",t.mode=Q;break}if(t.length=l&65535,l=0,f=0,t.mode=Kr,n===ur)break e;case Kr:t.mode=Un;case Un:if(p=t.length,p){if(p>o&&(p=o),p>u&&(p=u),p===0)break e;de.arraySet(c,r,a,p,i),o-=p,a+=p,u-=p,i+=p,t.length-=p;break}t.mode=Oe;break;case qn:for(;f<14;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}if(t.nlen=(l&31)+257,l>>>=5,f-=5,t.ndist=(l&31)+1,l>>>=5,f-=5,t.ncode=(l&15)+4,l>>>=4,f-=4,t.nlen>286||t.ndist>30){e.msg="too many length or distance symbols",t.mode=Q;break}t.have=0,t.mode=jn;case jn:for(;t.have<t.ncode;){for(;f<3;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}t.lens[B[t.have++]]=l&7,l>>>=3,f-=3}for(;t.have<19;)t.lens[B[t.have++]]=0;if(t.lencode=t.lendyn,t.lenbits=7,F={bits:t.lenbits},M=Bt(ml,t.lens,0,19,t.lencode,0,t.work,F),t.lenbits=F.bits,M){e.msg="invalid code lengths set",t.mode=Q;break}t.have=0,t.mode=Pn;case Pn:for(;t.have<t.nlen+t.ndist;){for(;y=t.lencode[l&(1<<t.lenbits)-1],v=y>>>24,w=y>>>16&255,k=y&65535,!(v<=f);){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}if(k<16)l>>>=v,f-=v,t.lens[t.have++]=k;else{if(k===16){for(C=v+2;f<C;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}if(l>>>=v,f-=v,t.have===0){e.msg="invalid bit length repeat",t.mode=Q;break}E=t.lens[t.have-1],p=3+(l&3),l>>>=2,f-=2}else if(k===17){for(C=v+3;f<C;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}l>>>=v,f-=v,E=0,p=3+(l&7),l>>>=3,f-=3}else{for(C=v+7;f<C;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}l>>>=v,f-=v,E=0,p=11+(l&127),l>>>=7,f-=7}if(t.have+p>t.nlen+t.ndist){e.msg="invalid bit length repeat",t.mode=Q;break}for(;p--;)t.lens[t.have++]=E}}if(t.mode===Q)break;if(t.lens[256]===0){e.msg="invalid code -- missing end-of-block",t.mode=Q;break}if(t.lenbits=9,F={bits:t.lenbits},M=Bt(ri,t.lens,0,t.nlen,t.lencode,0,t.work,F),t.lenbits=F.bits,M){e.msg="invalid literal/lengths set",t.mode=Q;break}if(t.distbits=6,t.distcode=t.distdyn,F={bits:t.distbits},M=Bt(ai,t.lens,t.nlen,t.ndist,t.distcode,0,t.work,F),t.distbits=F.bits,M){e.msg="invalid distances set",t.mode=Q;break}if(t.mode=hr,n===ur)break e;case hr:t.mode=cr;case cr:if(o>=6&&u>=258){e.next_out=i,e.avail_out=u,e.next_in=a,e.avail_in=o,t.hold=l,t.bits=f,bl(e,g),i=e.next_out,c=e.output,u=e.avail_out,a=e.next_in,r=e.input,o=e.avail_in,l=t.hold,f=t.bits,t.mode===Oe&&(t.back=-1);break}for(t.back=0;y=t.lencode[l&(1<<t.lenbits)-1],v=y>>>24,w=y>>>16&255,k=y&65535,!(v<=f);){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}if(w&&(w&240)===0){for(A=v,S=w,R=k;y=t.lencode[R+((l&(1<<A+S)-1)>>A)],v=y>>>24,w=y>>>16&255,k=y&65535,!(A+v<=f);){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}l>>>=A,f-=A,t.back+=A}if(l>>>=v,f-=v,t.back+=v,t.length=k,w===0){t.mode=Qn;break}if(w&32){t.back=-1,t.mode=Oe;break}if(w&64){e.msg="invalid literal/length code",t.mode=Q;break}t.extra=w&15,t.mode=Xn;case Xn:if(t.extra){for(C=t.extra;f<C;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}t.length+=l&(1<<t.extra)-1,l>>>=t.extra,f-=t.extra,t.back+=t.extra}t.was=t.length,t.mode=Kn;case Kn:for(;y=t.distcode[l&(1<<t.distbits)-1],v=y>>>24,w=y>>>16&255,k=y&65535,!(v<=f);){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}if((w&240)===0){for(A=v,S=w,R=k;y=t.distcode[R+((l&(1<<A+S)-1)>>A)],v=y>>>24,w=y>>>16&255,k=y&65535,!(A+v<=f);){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}l>>>=A,f-=A,t.back+=A}if(l>>>=v,f-=v,t.back+=v,w&64){e.msg="invalid distance code",t.mode=Q;break}t.offset=k,t.extra=w&15,t.mode=Vn;case Vn:if(t.extra){for(C=t.extra;f<C;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}t.offset+=l&(1<<t.extra)-1,l>>>=t.extra,f-=t.extra,t.back+=t.extra}if(t.offset>t.dmax){e.msg="invalid distance too far back",t.mode=Q;break}t.mode=Yn;case Yn:if(u===0)break e;if(p=g-u,t.offset>p){if(p=t.offset-p,p>t.whave&&t.sane){e.msg="invalid distance too far back",t.mode=Q;break}p>t.wnext?(p-=t.wnext,s=t.wsize-p):s=t.wnext-p,p>t.length&&(p=t.length),m=t.window}else m=c,s=i-t.offset,p=t.length;p>u&&(p=u),u-=p,t.length-=p;do c[i++]=m[s++];while(--p);t.length===0&&(t.mode=cr);break;case Qn:if(u===0)break e;c[i++]=t.length,u--,t.mode=cr;break;case Vr:if(t.wrap){for(;f<32;){if(o===0)break e;o--,l|=r[a++]<<f,f+=8}if(g-=u,e.total_out+=g,t.total+=g,g&&(e.adler=t.check=t.flags?Re(t.check,c,g,i-g):Jr(t.check,c,g,i-g)),g=u,(t.flags?l:ei(l))!==t.check){e.msg="incorrect data check",t.mode=Q;break}l=0,f=0}t.mode=Jn;case Jn:if(t.wrap&&t.flags){for(;f<32;){if(o===0)break e;o--,l+=r[a++]<<f,f+=8}if(l!==(t.total&4294967295)){e.msg="incorrect length check",t.mode=Q;break}l=0,f=0}t.mode=Gn;case Gn:M=xl;break e;case Q:M=ni;break e;case ea:return Gr;case Sl:default:return pe}return e.next_out=i,e.avail_out=u,e.next_in=a,e.avail_in=o,t.hold=l,t.bits=f,(t.wsize||g!==e.avail_out&&t.mode<Q&&(t.mode<Vr||n!==In))&&ui(e,e.output,e.next_out,g-e.avail_out)?(t.mode=ea,Gr):(h-=e.avail_in,g-=e.avail_out,e.total_in+=h,e.total_out+=g,t.total+=g,t.wrap&&g&&(e.adler=t.check=t.flags?Re(t.check,c,g,e.next_out-g):Jr(t.check,c,g,e.next_out-g)),e.data_type=t.bits+(t.last?64:0)+(t.mode===Oe?128:0)+(t.mode===hr||t.mode===Kr?256:0),(h===0&&g===0||n===In)&&M===rt&&(M=El),M)}function Bl(e){if(!e||!e.state)return pe;var n=e.state;return n.window&&(n.window=null),e.state=null,rt}function Ol(e,n){var t;return!e||!e.state||(t=e.state,(t.wrap&2)===0)?pe:(t.head=n,n.done=!1,rt)}function Ll(e,n){var t=n.length,r,c,a;return!e||!e.state||(r=e.state,r.wrap!==0&&r.mode!==dr)?pe:r.mode===dr&&(c=1,c=Jr(c,n,t,0),c!==r.check)?ni:(a=ui(e,n,t,t),a?(r.mode=ea,Gr):(r.havedict=1,rt))}xe.inflateReset=fi;xe.inflateReset2=li;xe.inflateResetKeep=oi;xe.inflateInit=Il;xe.inflateInit2=si;xe.inflate=Dl;xe.inflateEnd=Bl;xe.inflateGetHeader=Ol;xe.inflateSetDictionary=Ll;xe.inflateInfo="pako inflate (from Nodeca project)"});var ta=ne((cs,ci)=>{"use strict";ci.exports={Z_NO_FLUSH:0,Z_PARTIAL_FLUSH:1,Z_SYNC_FLUSH:2,Z_FULL_FLUSH:3,Z_FINISH:4,Z_BLOCK:5,Z_TREES:6,Z_OK:0,Z_STREAM_END:1,Z_NEED_DICT:2,Z_ERRNO:-1,Z_STREAM_ERROR:-2,Z_DATA_ERROR:-3,Z_BUF_ERROR:-5,Z_NO_COMPRESSION:0,Z_BEST_SPEED:1,Z_BEST_COMPRESSION:9,Z_DEFAULT_COMPRESSION:-1,Z_FILTERED:1,Z_HUFFMAN_ONLY:2,Z_RLE:3,Z_FIXED:4,Z_DEFAULT_STRATEGY:0,Z_BINARY:0,Z_TEXT:1,Z_UNKNOWN:2,Z_DEFLATED:8}});var _i=ne((ds,di)=>{"use strict";function Fl(){this.text=0,this.time=0,this.xflags=0,this.os=0,this.extra=null,this.extra_len=0,this.name="",this.comment="",this.hcrc=0,this.done=!1}di.exports=Fl});var gi=ne(Lt=>{"use strict";var pt=hi(),Ot=ze(),_r=$r(),G=ta(),ra=tr(),Zl=Wr(),Hl=_i(),vi=Object.prototype.toString;function at(e){if(!(this instanceof at))return new at(e);this.options=Ot.assign({chunkSize:16384,windowBits:0,to:""},e||{});var n=this.options;n.raw&&n.windowBits>=0&&n.windowBits<16&&(n.windowBits=-n.windowBits,n.windowBits===0&&(n.windowBits=-15)),n.windowBits>=0&&n.windowBits<16&&!(e&&e.windowBits)&&(n.windowBits+=32),n.windowBits>15&&n.windowBits<48&&(n.windowBits&15)===0&&(n.windowBits|=15),this.err=0,this.msg="",this.ended=!1,this.chunks=[],this.strm=new Zl,this.strm.avail_out=0;var t=pt.inflateInit2(this.strm,n.windowBits);if(t!==G.Z_OK)throw new Error(ra[t]);if(this.header=new Hl,pt.inflateGetHeader(this.strm,this.header),n.dictionary&&(typeof n.dictionary=="string"?n.dictionary=_r.string2buf(n.dictionary):vi.call(n.dictionary)==="[object ArrayBuffer]"&&(n.dictionary=new Uint8Array(n.dictionary)),n.raw&&(t=pt.inflateSetDictionary(this.strm,n.dictionary),t!==G.Z_OK)))throw new Error(ra[t])}at.prototype.push=function(e,n){var t=this.strm,r=this.options.chunkSize,c=this.options.dictionary,a,i,o,u,l,f=!1;if(this.ended)return!1;i=n===~~n?n:n===!0?G.Z_FINISH:G.Z_NO_FLUSH,typeof e=="string"?t.input=_r.binstring2buf(e):vi.call(e)==="[object ArrayBuffer]"?t.input=new Uint8Array(e):t.input=e,t.next_in=0,t.avail_in=t.input.length;do{if(t.avail_out===0&&(t.output=new Ot.Buf8(r),t.next_out=0,t.avail_out=r),a=pt.inflate(t,G.Z_NO_FLUSH),a===G.Z_NEED_DICT&&c&&(a=pt.inflateSetDictionary(this.strm,c)),a===G.Z_BUF_ERROR&&f===!0&&(a=G.Z_OK,f=!1),a!==G.Z_STREAM_END&&a!==G.Z_OK)return this.onEnd(a),this.ended=!0,!1;t.next_out&&(t.avail_out===0||a===G.Z_STREAM_END||t.avail_in===0&&(i===G.Z_FINISH||i===G.Z_SYNC_FLUSH))&&(this.options.to==="string"?(o=_r.utf8border(t.output,t.next_out),u=t.next_out-o,l=_r.buf2string(t.output,o),t.next_out=u,t.avail_out=r-u,u&&Ot.arraySet(t.output,t.output,o,u,0),this.onData(l)):this.onData(Ot.shrinkBuf(t.output,t.next_out))),t.avail_in===0&&t.avail_out===0&&(f=!0)}while((t.avail_in>0||t.avail_out===0)&&a!==G.Z_STREAM_END);return a===G.Z_STREAM_END&&(i=G.Z_FINISH),i===G.Z_FINISH?(a=pt.inflateEnd(this.strm),this.onEnd(a),this.ended=!0,a===G.Z_OK):(i===G.Z_SYNC_FLUSH&&(this.onEnd(G.Z_OK),t.avail_out=0),!0)};at.prototype.onData=function(e){this.chunks.push(e)};at.prototype.onEnd=function(e){e===G.Z_OK&&(this.options.to==="string"?this.result=this.chunks.join(""):this.result=Ot.flattenChunks(this.chunks)),this.chunks=[],this.err=e,this.msg=this.strm.msg};function aa(e,n){var t=new at(n);if(t.push(e,!0),t.err)throw t.msg||ra[t.err];return t.result}function $l(e,n){return n=n||{},n.raw=!0,aa(e,n)}Lt.Inflate=at;Lt.inflate=aa;Lt.inflateRaw=$l;Lt.ungzip=aa});var bi=ne((vs,wi)=>{"use strict";var Wl=ze().assign,Nl=yn(),Ul=gi(),ql=ta(),pi={};Wl(pi,Nl,Ul,ql);wi.exports=pi});var mi=ne((gs,na)=>{(function(){var e={},n;typeof na=="object"?na.exports=e:window.UPNG=e,typeof Ia=="function"?n=bi():n=window.pako;function t(){typeof process>"u"&&console.log.apply(console,arguments)}(function(r,c){r.toRGBA8=function(a){var i=a.width,o=a.height;if(a.tabs.acTL==null)return[r.toRGBA8.decodeImage(a.data,i,o,a).buffer];var u=[];a.frames[0].data==null&&(a.frames[0].data=a.data);for(var l,f=new Uint8Array(i*o*4),h=0;h<a.frames.length;h++){var g=a.frames[h],p=g.rect.x,s=g.rect.y,m=g.rect.width,y=g.rect.height,v=r.toRGBA8.decodeImage(g.data,m,y,a);if(h==0?l=v:g.blend==0?r._copyTile(v,m,y,l,i,o,p,s,0):g.blend==1&&r._copyTile(v,m,y,l,i,o,p,s,1),u.push(l.buffer),l=l.slice(0),g.dispose!=0){if(g.dispose==1)r._copyTile(f,m,y,l,i,o,p,s,0);else if(g.dispose==2){for(var w=h-1;a.frames[w].dispose==2;)w--;l=new Uint8Array(u[w]).slice(0)}}}return u},r.toRGBA8.decodeImage=function(a,i,o,u){var l=i*o,f=r.decode._getBPP(u),h=Math.ceil(i*f/8),g=new Uint8Array(l*4),p=new Uint32Array(g.buffer),s=u.ctype,m=u.depth,y=r._bin.readUshort;if(s==6){var v=l<<2;if(m==8)for(var w=0;w<v;w++)g[w]=a[w];if(m==16)for(var w=0;w<v;w++)g[w]=a[w<<1]}else if(s==2){var k=u.tabs.tRNS,A=-1,S=-1,R=-1;if(k&&(A=k[0],S=k[1],R=k[2]),m==8)for(var w=0;w<l;w++){var E=w<<2,M=w*3;g[E]=a[M],g[E+1]=a[M+1],g[E+2]=a[M+2],g[E+3]=255,A!=-1&&a[M]==A&&a[M+1]==S&&a[M+2]==R&&(g[E+3]=0)}if(m==16)for(var w=0;w<l;w++){var E=w<<2,M=w*6;g[E]=a[M],g[E+1]=a[M+2],g[E+2]=a[M+4],g[E+3]=255,A!=-1&&y(a,M)==A&&y(a,M+2)==S&&y(a,M+4)==R&&(g[E+3]=0)}}else if(s==3){var D=u.tabs.PLTE,F=u.tabs.tRNS,C=F?F.length:0;if(m==1)for(var B=0;B<o;B++)for(var N=B*h,W=B*i,w=0;w<i;w++){var E=W+w<<2,U=a[N+(w>>3)]>>7-((w&7)<<0)&1,$=3*U;g[E]=D[$],g[E+1]=D[$+1],g[E+2]=D[$+2],g[E+3]=U<C?F[U]:255}if(m==2)for(var B=0;B<o;B++)for(var N=B*h,W=B*i,w=0;w<i;w++){var E=W+w<<2,U=a[N+(w>>2)]>>6-((w&3)<<1)&3,$=3*U;g[E]=D[$],g[E+1]=D[$+1],g[E+2]=D[$+2],g[E+3]=U<C?F[U]:255}if(m==4)for(var B=0;B<o;B++)for(var N=B*h,W=B*i,w=0;w<i;w++){var E=W+w<<2,U=a[N+(w>>1)]>>4-((w&1)<<2)&15,$=3*U;g[E]=D[$],g[E+1]=D[$+1],g[E+2]=D[$+2],g[E+3]=U<C?F[U]:255}if(m==8)for(var w=0;w<l;w++){var E=w<<2,U=a[w],$=3*U;g[E]=D[$],g[E+1]=D[$+1],g[E+2]=D[$+2],g[E+3]=U<C?F[U]:255}}else if(s==4){if(m==8)for(var w=0;w<l;w++){var E=w<<2,q=w<<1,Z=a[q];g[E]=Z,g[E+1]=Z,g[E+2]=Z,g[E+3]=a[q+1]}if(m==16)for(var w=0;w<l;w++){var E=w<<2,q=w<<2,Z=a[q];g[E]=Z,g[E+1]=Z,g[E+2]=Z,g[E+3]=a[q+2]}}else if(s==0){var A=u.tabs.tRNS?u.tabs.tRNS:-1;if(m==1)for(var w=0;w<l;w++){var Z=255*(a[w>>3]>>7-(w&7)&1),J=Z==A*255?0:255;p[w]=J<<24|Z<<16|Z<<8|Z}if(m==2)for(var w=0;w<l;w++){var Z=85*(a[w>>2]>>6-((w&3)<<1)&3),J=Z==A*85?0:255;p[w]=J<<24|Z<<16|Z<<8|Z}if(m==4)for(var w=0;w<l;w++){var Z=17*(a[w>>1]>>4-((w&1)<<2)&15),J=Z==A*17?0:255;p[w]=J<<24|Z<<16|Z<<8|Z}if(m==8)for(var w=0;w<l;w++){var Z=a[w],J=Z==A?0:255;p[w]=J<<24|Z<<16|Z<<8|Z}if(m==16)for(var w=0;w<l;w++){var Z=a[w<<1],J=y(a,w<<1)==A?0:255;p[w]=J<<24|Z<<16|Z<<8|Z}}return g},r.decode=function(a){for(var i=new Uint8Array(a),o=8,u=r._bin,l=u.readUshort,f=u.readUint,h={tabs:{},frames:[]},g=new Uint8Array(i.length),p=0,s,m=0,y=[137,80,78,71,13,10,26,10],v=0;v<8;v++)if(i[v]!=y[v])throw"The input is not a PNG file!";for(;o<i.length;){var w=u.readUint(i,o);o+=4;var k=u.readASCII(i,o,4);if(o+=4,k=="IHDR")r.decode._IHDR(i,o,h);else if(k=="IDAT"){for(var v=0;v<w;v++)g[p+v]=i[o+v];p+=w}else if(k=="acTL")h.tabs[k]={num_frames:f(i,o),num_plays:f(i,o+4)},s=new Uint8Array(i.length);else if(k=="fcTL"){if(m!=0){var A=h.frames[h.frames.length-1];A.data=r.decode._decompress(h,s.slice(0,m),A.rect.width,A.rect.height),m=0}var S={x:f(i,o+12),y:f(i,o+16),width:f(i,o+4),height:f(i,o+8)},R=l(i,o+22);R=l(i,o+20)/(R==0?100:R);var E={rect:S,delay:Math.round(R*1e3),dispose:i[o+24],blend:i[o+25]};h.frames.push(E)}else if(k=="fdAT"){for(var v=0;v<w-4;v++)s[m+v]=i[o+v+4];m+=w-4}else if(k=="pHYs")h.tabs[k]=[u.readUint(i,o),u.readUint(i,o+4),i[o+8]];else if(k=="cHRM"){h.tabs[k]=[];for(var v=0;v<8;v++)h.tabs[k].push(u.readUint(i,o+v*4))}else if(k=="tEXt"){h.tabs[k]==null&&(h.tabs[k]={});var M=u.nextZero(i,o),D=u.readASCII(i,o,M-o),F=u.readASCII(i,M+1,o+w-M-1);h.tabs[k][D]=F}else if(k=="iTXt"){h.tabs[k]==null&&(h.tabs[k]={});var M=0,C=o;M=u.nextZero(i,C);var D=u.readASCII(i,C,M-C);C=M+1;var B=i[C],N=i[C+1];C+=2,M=u.nextZero(i,C);var W=u.readASCII(i,C,M-C);C=M+1,M=u.nextZero(i,C);var U=u.readUTF8(i,C,M-C);C=M+1;var F=u.readUTF8(i,C,w-(C-o));h.tabs[k][D]=F}else if(k=="PLTE")h.tabs[k]=u.readBytes(i,o,w);else if(k=="hIST"){var $=h.tabs.PLTE.length/3;h.tabs[k]=[];for(var v=0;v<$;v++)h.tabs[k].push(l(i,o+v*2))}else if(k=="tRNS")h.ctype==3?h.tabs[k]=u.readBytes(i,o,w):h.ctype==0?h.tabs[k]=l(i,o):h.ctype==2&&(h.tabs[k]=[l(i,o),l(i,o+2),l(i,o+4)]);else if(k=="gAMA")h.tabs[k]=u.readUint(i,o)/1e5;else if(k=="sRGB")h.tabs[k]=i[o];else if(k=="bKGD")h.ctype==0||h.ctype==4?h.tabs[k]=[l(i,o)]:h.ctype==2||h.ctype==6?h.tabs[k]=[l(i,o),l(i,o+2),l(i,o+4)]:h.ctype==3&&(h.tabs[k]=i[o]);else if(k=="IEND"){if(m!=0){var A=h.frames[h.frames.length-1];A.data=r.decode._decompress(h,s.slice(0,m),A.rect.width,A.rect.height),m=0}h.data=r.decode._decompress(h,g,h.width,h.height);break}o+=w;var q=u.readUint(i,o);o+=4}return delete h.compress,delete h.interlace,delete h.filter,h},r.decode._decompress=function(a,i,o,u){return a.compress==0&&(i=r.decode._inflate(i)),a.interlace==0?i=r.decode._filterZero(i,a,0,o,u):a.interlace==1&&(i=r.decode._readInterlace(i,a)),i},r.decode._inflate=function(a){return c.inflate(a)},r.decode._readInterlace=function(a,i){for(var o=i.width,u=i.height,l=r.decode._getBPP(i),f=l>>3,h=Math.ceil(o*l/8),g=new Uint8Array(u*h),p=0,s=[0,0,4,0,2,0,1],m=[0,4,0,2,0,1,0],y=[8,8,8,4,4,2,2],v=[8,8,4,4,2,2,1],w=0;w<7;){for(var k=y[w],A=v[w],S=0,R=0,E=s[w];E<u;)E+=k,R++;for(var M=m[w];M<o;)M+=A,S++;var D=Math.ceil(S*l/8);r.decode._filterZero(a,i,p,S,R);for(var F=0,C=s[w];C<u;){for(var B=m[w],N=p+F*D<<3;B<o;){if(l==1){var W=a[N>>3];W=W>>7-(N&7)&1,g[C*h+(B>>3)]|=W<<7-((B&3)<<0)}if(l==2){var W=a[N>>3];W=W>>6-(N&7)&3,g[C*h+(B>>2)]|=W<<6-((B&3)<<1)}if(l==4){var W=a[N>>3];W=W>>4-(N&7)&15,g[C*h+(B>>1)]|=W<<4-((B&1)<<2)}if(l>=8)for(var U=C*h+B*f,$=0;$<f;$++)g[U+$]=a[(N>>3)+$];N+=l,B+=A}F++,C+=k}S*R!=0&&(p+=R*(1+D)),w=w+1}return g},r.decode._getBPP=function(a){var i=[1,null,3,1,2,null,4][a.ctype];return i*a.depth},r.decode._filterZero=function(a,i,o,u,l){var f=r.decode._getBPP(i),h=Math.ceil(u*f/8),g=r.decode._paeth;f=Math.ceil(f/8);for(var p=0;p<l;p++){var s=o+p*h,m=s+p+1,y=a[m-1];if(y==0)for(var v=0;v<h;v++)a[s+v]=a[m+v];else if(y==1){for(var v=0;v<f;v++)a[s+v]=a[m+v];for(var v=f;v<h;v++)a[s+v]=a[m+v]+a[s+v-f]&255}else if(p==0){for(var v=0;v<f;v++)a[s+v]=a[m+v];if(y==2)for(var v=f;v<h;v++)a[s+v]=a[m+v]&255;if(y==3)for(var v=f;v<h;v++)a[s+v]=a[m+v]+(a[s+v-f]>>1)&255;if(y==4)for(var v=f;v<h;v++)a[s+v]=a[m+v]+g(a[s+v-f],0,0)&255}else{if(y==2)for(var v=0;v<h;v++)a[s+v]=a[m+v]+a[s+v-h]&255;if(y==3){for(var v=0;v<f;v++)a[s+v]=a[m+v]+(a[s+v-h]>>1)&255;for(var v=f;v<h;v++)a[s+v]=a[m+v]+(a[s+v-h]+a[s+v-f]>>1)&255}if(y==4){for(var v=0;v<f;v++)a[s+v]=a[m+v]+g(0,a[s+v-h],0)&255;for(var v=f;v<h;v++)a[s+v]=a[m+v]+g(a[s+v-f],a[s+v-h],a[s+v-f-h])&255}}}return a},r.decode._paeth=function(a,i,o){var u=a+i-o,l=Math.abs(u-a),f=Math.abs(u-i),h=Math.abs(u-o);return l<=f&&l<=h?a:f<=h?i:o},r.decode._IHDR=function(a,i,o){var u=r._bin;o.width=u.readUint(a,i),i+=4,o.height=u.readUint(a,i),i+=4,o.depth=a[i],i++,o.ctype=a[i],i++,o.compress=a[i],i++,o.filter=a[i],i++,o.interlace=a[i],i++},r._bin={nextZero:function(a,i){for(;a[i]!=0;)i++;return i},readUshort:function(a,i){return a[i]<<8|a[i+1]},writeUshort:function(a,i,o){a[i]=o>>8&255,a[i+1]=o&255},readUint:function(a,i){return a[i]*(256*256*256)+(a[i+1]<<16|a[i+2]<<8|a[i+3])},writeUint:function(a,i,o){a[i]=o>>24&255,a[i+1]=o>>16&255,a[i+2]=o>>8&255,a[i+3]=o&255},readASCII:function(a,i,o){for(var u="",l=0;l<o;l++)u+=String.fromCharCode(a[i+l]);return u},writeASCII:function(a,i,o){for(var u=0;u<o.length;u++)a[i+u]=o.charCodeAt(u)},readBytes:function(a,i,o){for(var u=[],l=0;l<o;l++)u.push(a[i+l]);return u},pad:function(a){return a.length<2?"0"+a:a},readUTF8:function(a,i,o){for(var u="",l,f=0;f<o;f++)u+="%"+r._bin.pad(a[i+f].toString(16));try{l=decodeURIComponent(u)}catch{return r._bin.readASCII(a,i,o)}return l}},r._copyTile=function(a,i,o,u,l,f,h,g,p){for(var s=Math.min(i,l),m=Math.min(o,f),y=0,v=0,w=0;w<m;w++)for(var k=0;k<s;k++)if(h>=0&&g>=0?(y=w*i+k<<2,v=(g+w)*l+h+k<<2):(y=(-g+w)*i-h+k<<2,v=w*l+k<<2),p==0)u[v]=a[y],u[v+1]=a[y+1],u[v+2]=a[y+2],u[v+3]=a[y+3];else if(p==1){var A=a[y+3]*.00392156862745098,S=a[y]*A,R=a[y+1]*A,E=a[y+2]*A,M=u[v+3]*(1/255),D=u[v]*M,F=u[v+1]*M,C=u[v+2]*M,B=1-A,N=A+M*B,W=N==0?0:1/N;u[v+3]=255*N,u[v+0]=(S+D*B)*W,u[v+1]=(R+F*B)*W,u[v+2]=(E+C*B)*W}else if(p==2){var A=a[y+3],S=a[y],R=a[y+1],E=a[y+2],M=u[v+3],D=u[v],F=u[v+1],C=u[v+2];A==M&&S==D&&R==F&&E==C?(u[v]=0,u[v+1]=0,u[v+2]=0,u[v+3]=0):(u[v]=S,u[v+1]=R,u[v+2]=E,u[v+3]=A)}else if(p==3){var A=a[y+3],S=a[y],R=a[y+1],E=a[y+2],M=u[v+3],D=u[v],F=u[v+1],C=u[v+2];if(A==M&&S==D&&R==F&&E==C)continue;if(A<220&&M>20)return!1}return!0},r.encode=function(a,i,o,u,l,f){u==null&&(u=0),f==null&&(f=!1);for(var h=new Uint8Array(a[0].byteLength*a.length+100),g=[137,80,78,71,13,10,26,10],p=0;p<8;p++)h[p]=g[p];var s=8,m=r._bin,y=r.crc.crc,v=m.writeUint,w=m.writeUshort,k=m.writeASCII,A=r.encode.compressPNG(a,i,o,u,f);v(h,s,13),s+=4,k(h,s,"IHDR"),s+=4,v(h,s,i),s+=4,v(h,s,o),s+=4,h[s]=A.depth,s++,h[s]=A.ctype,s++,h[s]=0,s++,h[s]=0,s++,h[s]=0,s++,v(h,s,y(h,s-17,17)),s+=4,v(h,s,1),s+=4,k(h,s,"sRGB"),s+=4,h[s]=1,s++,v(h,s,y(h,s-5,5)),s+=4;var S=a.length>1;if(S&&(v(h,s,8),s+=4,k(h,s,"acTL"),s+=4,v(h,s,a.length),s+=4,v(h,s,0),s+=4,v(h,s,y(h,s-12,12)),s+=4),A.ctype==3){var R=A.plte.length;v(h,s,R*3),s+=4,k(h,s,"PLTE"),s+=4;for(var p=0;p<R;p++){var E=p*3,M=A.plte[p],D=M&255,F=M>>8&255,C=M>>16&255;h[s+E+0]=D,h[s+E+1]=F,h[s+E+2]=C}if(s+=R*3,v(h,s,y(h,s-R*3-4,R*3+4)),s+=4,A.gotAlpha){v(h,s,R),s+=4,k(h,s,"tRNS"),s+=4;for(var p=0;p<R;p++)h[s+p]=A.plte[p]>>24&255;s+=R,v(h,s,y(h,s-R-4,R+4)),s+=4}}for(var B=0,N=0;N<A.frames.length;N++){var W=A.frames[N];S&&(v(h,s,26),s+=4,k(h,s,"fcTL"),s+=4,v(h,s,B++),s+=4,v(h,s,W.rect.width),s+=4,v(h,s,W.rect.height),s+=4,v(h,s,W.rect.x),s+=4,v(h,s,W.rect.y),s+=4,w(h,s,l[N]),s+=2,w(h,s,1e3),s+=2,h[s]=W.dispose,s++,h[s]=W.blend,s++,v(h,s,y(h,s-30,30)),s+=4);var U=W.cimg,R=U.length;v(h,s,R+(N==0?0:4)),s+=4;var $=s;k(h,s,N==0?"IDAT":"fdAT"),s+=4,N!=0&&(v(h,s,B++),s+=4);for(var p=0;p<R;p++)h[s+p]=U[p];s+=R,v(h,s,y(h,$,s-$)),s+=4}return v(h,s,0),s+=4,k(h,s,"IEND"),s+=4,v(h,s,y(h,s-4,4)),s+=4,h.buffer.slice(0,s)},r.encode.compressPNG=function(a,i,o,u,l){for(var f=r.encode.compress(a,i,o,u,!1,l),h=0;h<a.length;h++){var g=f.frames[h],p=g.rect.width,s=g.rect.height,m=g.bpl,y=g.bpp,v=new Uint8Array(s*m+s);g.cimg=r.encode._filterZero(g.img,s,y,m,v)}return f},r.encode.compress=function(a,i,o,u,l,f){f==null&&(f=!1);for(var h=6,g=8,p=4,s=255,m=0;m<a.length;m++)for(var y=new Uint8Array(a[m]),v=y.length,w=0;w<v;w+=4)s&=y[w+3];var k=s!=255,A={},S=[];if(a.length!=0&&(A[0]=0,S.push(0),u!=0&&u--),u!=0){var R=r.quantize(a,u,l);a=R.bufs;for(var w=0;w<R.plte.length;w++){var E=R.plte[w].est.rgba;A[E]==null&&(A[E]=S.length,S.push(E))}}else for(var m=0;m<a.length;m++)for(var M=new Uint32Array(a[m]),v=M.length,w=0;w<v;w++){var E=M[w];if((w<i||E!=M[w-1]&&E!=M[w-i])&&A[E]==null&&(A[E]=S.length,S.push(E),S.length>=300))break}var D=k?l:!1,F=S.length;F<=256&&f==!1&&(F<=2?g=1:F<=4?g=2:F<=16?g=4:g=8,l&&(g=8),k=!0);for(var C=[],m=0;m<a.length;m++){var B=new Uint8Array(a[m]),N=new Uint32Array(B.buffer),W=0,U=0,$=i,q=o,Z=0;if(m!=0&&!D){for(var J=l||m==1||C[C.length-2].dispose==2?1:2,fe=0,ae=1e9,Y=0;Y<J;Y++){for(var qt=new Uint8Array(a[m-1-Y]),Nt=new Uint32Array(a[m-1-Y]),Le=i,Fe=o,Ce=-1,qe=-1,le=0;le<o;le++)for(var P=0;P<i;P++){var w=le*i+P;N[w]!=Nt[w]&&(P<Le&&(Le=P),P>Ce&&(Ce=P),le<Fe&&(Fe=le),le>qe&&(qe=le))}var Ut=Ce==-1?1:(Ce-Le+1)*(qe-Fe+1);Ut<ae&&(ae=Ut,fe=Y,Ce==-1?(W=U=0,$=q=1):(W=Le,U=Fe,$=Ce-Le+1,q=qe-Fe+1))}var qt=new Uint8Array(a[m-1-fe]);fe==1&&(C[C.length-1].dispose=2);var ee=new Uint8Array($*q*4),la=new Uint32Array(ee.buffer);r._copyTile(qt,i,o,ee,$,q,-W,-U,0),r._copyTile(B,i,o,ee,$,q,-W,-U,3)?(r._copyTile(B,i,o,ee,$,q,-W,-U,2),Z=1):(r._copyTile(B,i,o,ee,$,q,-W,-U,0),Z=0),B=ee,N=new Uint32Array(B.buffer)}var je=4*$;if(F<=256&&f==!1){je=Math.ceil(g*$/8);for(var ee=new Uint8Array(je*q),le=0;le<q;le++){var w=le*je,nt=le*$;if(g==8)for(var P=0;P<$;P++)ee[w+P]=A[N[nt+P]];else if(g==4)for(var P=0;P<$;P++)ee[w+(P>>1)]|=A[N[nt+P]]<<4-(P&1)*4;else if(g==2)for(var P=0;P<$;P++)ee[w+(P>>2)]|=A[N[nt+P]]<<6-(P&3)*2;else if(g==1)for(var P=0;P<$;P++)ee[w+(P>>3)]|=A[N[nt+P]]<<7-(P&7)*1}B=ee,h=3,p=1}else if(k==!1&&a.length==1){for(var ee=new Uint8Array($*q*3),wr=$*q,w=0;w<wr;w++){var we=w*3,Pe=w*4;ee[we]=B[Pe],ee[we+1]=B[Pe+1],ee[we+2]=B[Pe+2]}B=ee,h=2,p=3,je=3*$}C.push({rect:{x:W,y:U,width:$,height:q},img:B,bpl:je,bpp:p,blend:Z,dispose:D?1:0})}return{ctype:h,depth:g,plte:S,gotAlpha:k,frames:C}},r.encode._filterZero=function(a,i,o,u,l){for(var f=[],h=0;h<5;h++)if(!(i*u>5e5&&(h==2||h==3||h==4))){for(var g=0;g<i;g++)r.encode._filterLine(l,a,g,u,o,h);if(f.push(c.deflate(l)),o==1)break}for(var p,s=1e9,m=0;m<f.length;m++)f[m].length<s&&(p=m,s=f[m].length);return f[p]},r.encode._filterLine=function(a,i,o,u,l,f){var h=o*u,g=h+o,p=r.decode._paeth;if(a[g]=f,g++,f==0)for(var s=0;s<u;s++)a[g+s]=i[h+s];else if(f==1){for(var s=0;s<l;s++)a[g+s]=i[h+s];for(var s=l;s<u;s++)a[g+s]=i[h+s]-i[h+s-l]+256&255}else if(o==0){for(var s=0;s<l;s++)a[g+s]=i[h+s];if(f==2)for(var s=l;s<u;s++)a[g+s]=i[h+s];if(f==3)for(var s=l;s<u;s++)a[g+s]=i[h+s]-(i[h+s-l]>>1)+256&255;if(f==4)for(var s=l;s<u;s++)a[g+s]=i[h+s]-p(i[h+s-l],0,0)+256&255}else{if(f==2)for(var s=0;s<u;s++)a[g+s]=i[h+s]+256-i[h+s-u]&255;if(f==3){for(var s=0;s<l;s++)a[g+s]=i[h+s]+256-(i[h+s-u]>>1)&255;for(var s=l;s<u;s++)a[g+s]=i[h+s]+256-(i[h+s-u]+i[h+s-l]>>1)&255}if(f==4){for(var s=0;s<l;s++)a[g+s]=i[h+s]+256-p(0,i[h+s-u],0)&255;for(var s=l;s<u;s++)a[g+s]=i[h+s]+256-p(i[h+s-l],i[h+s-u],i[h+s-l-u])&255}}},r.crc={table:(function(){for(var a=new Uint32Array(256),i=0;i<256;i++){for(var o=i,u=0;u<8;u++)o&1?o=3988292384^o>>>1:o=o>>>1;a[i]=o}return a})(),update:function(a,i,o,u){for(var l=0;l<u;l++)a=r.crc.table[(a^i[o+l])&255]^a>>>8;return a},crc:function(a,i,o){return r.crc.update(4294967295,a,i,o)^4294967295}},r.quantize=function(a,i,o){for(var u=[],l=0,f=0;f<a.length;f++)u.push(r.encode.alphaMul(new Uint8Array(a[f]),o)),l+=a[f].byteLength;for(var h=new Uint8Array(l),g=new Uint32Array(h.buffer),p=0,f=0;f<u.length;f++){for(var s=u[f],m=s.length,y=0;y<m;y++)h[p+y]=s[y];p+=m}var v={i0:0,i1:h.length,bst:null,est:null,tdst:0,left:null,right:null};v.bst=r.quantize.stats(h,v.i0,v.i1),v.est=r.quantize.estats(v.bst);for(var w=[v];w.length<i;){for(var k=0,A=0,f=0;f<w.length;f++)w[f].est.L>k&&(k=w[f].est.L,A=f);if(k<.001)break;var S=w[A],R=r.quantize.splitPixels(h,g,S.i0,S.i1,S.est.e,S.est.eMq255),E={i0:S.i0,i1:R,bst:null,est:null,tdst:0,left:null,right:null};E.bst=r.quantize.stats(h,E.i0,E.i1),E.est=r.quantize.estats(E.bst);var M={i0:R,i1:S.i1,bst:null,est:null,tdst:0,left:null,right:null};M.bst={R:[],m:[],N:S.bst.N-E.bst.N};for(var f=0;f<16;f++)M.bst.R[f]=S.bst.R[f]-E.bst.R[f];for(var f=0;f<4;f++)M.bst.m[f]=S.bst.m[f]-E.bst.m[f];M.est=r.quantize.estats(M.bst),S.left=E,S.right=M,w[A]=E,w.push(M)}w.sort(function(ae,Y){return Y.bst.N-ae.bst.N});for(var D=0;D<u.length;D++){for(var F=r.quantize.planeDst,C=new Uint8Array(u[D].buffer),B=new Uint32Array(u[D].buffer),N=C.length,W=[],U=0,f=0;f<N;f+=4){for(var $=C[f]*.00392156862745098,q=C[f+1]*(1/255),Z=C[f+2]*(1/255),J=C[f+3]*(1/255),fe=v;fe.left;)fe=F(fe.est,$,q,Z,J)<=0?fe.left:fe.right;B[f>>2]=fe.est.rgba}u[D]=B.buffer}return{bufs:u,plte:w}},r.quantize.getNearest=function(a,i,o,u,l){if(a.left==null)return a.tdst=r.quantize.dist(a.est.q,i,o,u,l),a;var f=r.quantize.planeDst(a.est,i,o,u,l),h=a.left,g=a.right;f>0&&(h=a.right,g=a.left);var p=r.quantize.getNearest(h,i,o,u,l);if(p.tdst<=f*f)return p;var s=r.quantize.getNearest(g,i,o,u,l);return s.tdst<p.tdst?s:p},r.quantize.planeDst=function(a,i,o,u,l){var f=a.e;return f[0]*i+f[1]*o+f[2]*u+f[3]*l-a.eMq},r.quantize.dist=function(a,i,o,u,l){var f=i-a[0],h=o-a[1],g=u-a[2],p=l-a[3];return f*f+h*h+g*g+p*p},r.quantize.splitPixels=function(a,i,o,u,l,f){var h=r.quantize.vecDot;u-=4;for(var g=0;o<u;){for(;h(a,o,l)<=f;)o+=4;for(;h(a,u,l)>f;)u-=4;if(o>=u)break;var p=i[o>>2];i[o>>2]=i[u>>2],i[u>>2]=p,o+=4,u-=4}for(;h(a,o,l)>f;)o-=4;return o+4},r.quantize.vecDot=function(a,i,o){return a[i]*o[0]+a[i+1]*o[1]+a[i+2]*o[2]+a[i+3]*o[3]},r.quantize.stats=function(a,i,o){for(var u=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],l=[0,0,0,0],f=o-i>>2,h=i;h<o;h+=4){var g=a[h]*.00392156862745098,p=a[h+1]*(1/255),s=a[h+2]*(1/255),m=a[h+3]*(1/255);l[0]+=g,l[1]+=p,l[2]+=s,l[3]+=m,u[0]+=g*g,u[1]+=g*p,u[2]+=g*s,u[3]+=g*m,u[5]+=p*p,u[6]+=p*s,u[7]+=p*m,u[10]+=s*s,u[11]+=s*m,u[15]+=m*m}return u[4]=u[1],u[8]=u[2],u[12]=u[3],u[9]=u[6],u[13]=u[7],u[14]=u[11],{R:u,m:l,N:f}},r.quantize.estats=function(a){var i=a.R,o=a.m,u=a.N,l=o[0],f=o[1],h=o[2],g=o[3],p=u==0?0:1/u,s=[i[0]-l*l*p,i[1]-l*f*p,i[2]-l*h*p,i[3]-l*g*p,i[4]-f*l*p,i[5]-f*f*p,i[6]-f*h*p,i[7]-f*g*p,i[8]-h*l*p,i[9]-h*f*p,i[10]-h*h*p,i[11]-h*g*p,i[12]-g*l*p,i[13]-g*f*p,i[14]-g*h*p,i[15]-g*g*p],m=s,y=r.M4,v=[.5,.5,.5,.5],w=0,k=0;if(u!=0)for(var A=0;A<10&&(v=y.multVec(m,v),k=Math.sqrt(y.dot(v,v)),v=y.sml(1/k,v),!(Math.abs(k-w)<1e-9));A++)w=k;var S=[l*p,f*p,h*p,g*p],R=y.dot(y.sml(255,S),v),E=S[3]<.001?0:1/S[3];return{Cov:s,q:S,e:v,L:w,eMq255:R,eMq:y.dot(v,S),rgba:(Math.round(255*S[3])<<24|Math.round(255*S[2]*E)<<16|Math.round(255*S[1]*E)<<8|Math.round(255*S[0]*E)<<0)>>>0}},r.M4={multVec:function(a,i){return[a[0]*i[0]+a[1]*i[1]+a[2]*i[2]+a[3]*i[3],a[4]*i[0]+a[5]*i[1]+a[6]*i[2]+a[7]*i[3],a[8]*i[0]+a[9]*i[1]+a[10]*i[2]+a[11]*i[3],a[12]*i[0]+a[13]*i[1]+a[14]*i[2]+a[15]*i[3]]},dot:function(a,i){return a[0]*i[0]+a[1]*i[1]+a[2]*i[2]+a[3]*i[3]},sml:function(a,i){return[a*i[0],a*i[1],a*i[2],a*i[3]]}},r.encode.alphaMul=function(a,i){for(var o=new Uint8Array(a.length),u=a.length>>2,l=0;l<u;l++){var f=l<<2,h=a[f+3];i&&(h=h<128?0:255);var g=h*(1/255);o[f+0]=a[f+0]*g,o[f+1]=a[f+1]*g,o[f+2]=a[f+2]*g,o[f+3]=h}return o}})(e,n)})()});var Si=Qo(mi(),1);var vr={},jl=(()=>{var e=vr.url;return(function(t={}){var t=typeof t<"u"?t:{},r,c;t.ready=new Promise(function(d,_){r=d,c=_});let i=globalThis.ServiceWorkerGlobalScope!==void 0&&typeof self<"u"&&globalThis.caches&&globalThis.caches.default!==void 0,o=typeof process=="object"&&process.release&&process.release.name==="node";(i||o)&&(globalThis.ImageData||(globalThis.ImageData=class{constructor(_,b,x){this.data=_,this.width=b,this.height=x}}),vr.url===void 0&&(vr.url="https://localhost"),typeof self<"u"&&self.location===void 0&&(self.location={href:""}));var u=Object.assign({},t),l=[],f="./this.program",h=(d,_)=>{throw _},g=typeof window=="object",p=typeof importScripts=="function",s=typeof process=="object"&&typeof process.versions=="object"&&typeof process.versions.node=="string",m="";function y(d){return t.locateFile?t.locateFile(d,m):m+d}var v,w,k,A;(g||p)&&(p?m=self.location.href:typeof document<"u"&&document.currentScript&&(m=document.currentScript.src),e&&(m=e),m.indexOf("blob:")!==0?m=m.substr(0,m.replace(/[?#].*/,"").lastIndexOf("/")+1):m="",v=d=>{var _=new XMLHttpRequest;return _.open("GET",d,!1),_.send(null),_.responseText},p&&(k=d=>{var _=new XMLHttpRequest;return _.open("GET",d,!1),_.responseType="arraybuffer",_.send(null),new Uint8Array(_.response)}),w=(d,_,b)=>{var x=new XMLHttpRequest;x.open("GET",d,!0),x.responseType="arraybuffer",x.onload=()=>{if(x.status==200||x.status==0&&x.response){_(x.response);return}b()},x.onerror=b,x.send(null)},A=d=>document.title=d);var S=t.print||console.log.bind(console),R=t.printErr||console.warn.bind(console);Object.assign(t,u),u=null,t.arguments&&(l=t.arguments),t.thisProgram&&(f=t.thisProgram),t.quit&&(h=t.quit);var E;t.wasmBinary&&(E=t.wasmBinary);var M=t.noExitRuntime||!0;typeof WebAssembly!="object"&&jt("no native wasm support detected");var D,F=!1,C;function B(d,_,b){for(var x=_+b,T="";!(_>=x);){var I=d[_++];if(!I)return T;if(!(I&128)){T+=String.fromCharCode(I);continue}var O=d[_++]&63;if((I&224)==192){T+=String.fromCharCode((I&31)<<6|O);continue}var z=d[_++]&63;if((I&240)==224?I=(I&15)<<12|O<<6|z:I=(I&7)<<18|O<<12|z<<6|d[_++]&63,I<65536)T+=String.fromCharCode(I);else{var L=I-65536;T+=String.fromCharCode(55296|L>>10,56320|L&1023)}}return T}function N(d,_){return d?B(Z,d,_):""}function W(d,_,b,x){if(!(x>0))return 0;for(var T=b,I=b+x-1,O=0;O<d.length;++O){var z=d.charCodeAt(O);if(z>=55296&&z<=57343){var L=d.charCodeAt(++O);z=65536+((z&1023)<<10)|L&1023}if(z<=127){if(b>=I)break;_[b++]=z}else if(z<=2047){if(b+1>=I)break;_[b++]=192|z>>6,_[b++]=128|z&63}else if(z<=65535){if(b+2>=I)break;_[b++]=224|z>>12,_[b++]=128|z>>6&63,_[b++]=128|z&63}else{if(b+3>=I)break;_[b++]=240|z>>18,_[b++]=128|z>>12&63,_[b++]=128|z>>6&63,_[b++]=128|z&63}}return _[b]=0,b-T}function U(d,_,b){return W(d,Z,_,b)}function $(d){for(var _=0,b=0;b<d.length;++b){var x=d.charCodeAt(b);x<=127?_++:x<=2047?_+=2:x>=55296&&x<=57343?(_+=4,++b):_+=3}return _}var q,Z,J,fe,ae,Y,Nt,Le;function Fe(){var d=D.buffer;t.HEAP8=q=new Int8Array(d),t.HEAP16=J=new Int16Array(d),t.HEAP32=ae=new Int32Array(d),t.HEAPU8=Z=new Uint8Array(d),t.HEAPU16=fe=new Uint16Array(d),t.HEAPU32=Y=new Uint32Array(d),t.HEAPF32=Nt=new Float32Array(d),t.HEAPF64=Le=new Float64Array(d)}var Ce,qe=[],le=[],P=[],Ut=!1;function qt(){if(t.preRun)for(typeof t.preRun=="function"&&(t.preRun=[t.preRun]);t.preRun.length;)je(t.preRun.shift());br(qe)}function ee(){Ut=!0,br(le)}function la(){if(t.postRun)for(typeof t.postRun=="function"&&(t.postRun=[t.postRun]);t.postRun.length;)wr(t.postRun.shift());br(P)}function je(d){qe.unshift(d)}function nt(d){le.unshift(d)}function wr(d){P.unshift(d)}var we=0,Pe=null,wt=null;function Di(d){we++,t.monitorRunDependencies&&t.monitorRunDependencies(we)}function Bi(d){if(we--,t.monitorRunDependencies&&t.monitorRunDependencies(we),we==0&&(Pe!==null&&(clearInterval(Pe),Pe=null),wt)){var _=wt;wt=null,_()}}function jt(d){t.onAbort&&t.onAbort(d),d="Aborted("+d+")",R(d),F=!0,C=1,d+=". Build with -sASSERTIONS for more info.";var _=new WebAssembly.RuntimeError(d);throw c(_),_}var Oi="data:application/octet-stream;base64,";function sa(d){return d.startsWith(Oi)}var Xe;t.locateFile?(Xe="webp_enc.wasm",sa(Xe)||(Xe=y(Xe))):Xe=new URL("webp_enc.wasm",vr.url).href;function ua(d){try{if(d==Xe&&E)return new Uint8Array(E);if(k)return k(d);throw"both async and sync fetching of the wasm failed"}catch(_){jt(_)}}function Li(d){return!E&&(g||p)&&typeof fetch=="function"?fetch(d,{credentials:"same-origin"}).then(function(_){if(!_.ok)throw"failed to load wasm binary file at \'"+d+"\'";return _.arrayBuffer()}).catch(function(){return ua(d)}):Promise.resolve().then(function(){return ua(d)})}function ha(d,_,b){return Li(d).then(function(x){return WebAssembly.instantiate(x,_)}).then(function(x){return x}).then(b,function(x){R("failed to asynchronously prepare wasm: "+x),jt(x)})}function Fi(d,_,b,x){return!d&&typeof WebAssembly.instantiateStreaming=="function"&&!sa(_)&&typeof fetch=="function"?fetch(_,{credentials:"same-origin"}).then(function(T){var I=WebAssembly.instantiateStreaming(T,b);return I.then(x,function(O){return R("wasm streaming compile failed: "+O),R("falling back to ArrayBuffer instantiation"),ha(_,b,x)})}):ha(_,b,x)}function Zi(){var d={a:$o};function _(x,T){var I=x.exports;return t.asm=I,D=t.asm.x,Fe(),Ce=t.asm.D,nt(t.asm.y),Bi("wasm-instantiate"),I}Di("wasm-instantiate");function b(x){_(x.instance)}if(t.instantiateWasm)try{return t.instantiateWasm(d,_)}catch(x){R("Module.instantiateWasm callback failed with error: "+x),c(x)}return Fi(E,Xe,d,b).catch(c),{}}function br(d){for(;d.length>0;)d.shift()(t)}function Hi(d){this.excPtr=d,this.ptr=d-24,this.set_type=function(_){Y[this.ptr+4>>2]=_},this.get_type=function(){return Y[this.ptr+4>>2]},this.set_destructor=function(_){Y[this.ptr+8>>2]=_},this.get_destructor=function(){return Y[this.ptr+8>>2]},this.set_refcount=function(_){ae[this.ptr>>2]=_},this.set_caught=function(_){_=_?1:0,q[this.ptr+12>>0]=_},this.get_caught=function(){return q[this.ptr+12>>0]!=0},this.set_rethrown=function(_){_=_?1:0,q[this.ptr+13>>0]=_},this.get_rethrown=function(){return q[this.ptr+13>>0]!=0},this.init=function(_,b){this.set_adjusted_ptr(0),this.set_type(_),this.set_destructor(b),this.set_refcount(0),this.set_caught(!1),this.set_rethrown(!1)},this.add_ref=function(){var _=ae[this.ptr>>2];ae[this.ptr>>2]=_+1},this.release_ref=function(){var _=ae[this.ptr>>2];return ae[this.ptr>>2]=_-1,_===1},this.set_adjusted_ptr=function(_){Y[this.ptr+16>>2]=_},this.get_adjusted_ptr=function(){return Y[this.ptr+16>>2]},this.get_exception_ptr=function(){var _=Ma(this.get_type());if(_)return Y[this.excPtr>>2];var b=this.get_adjusted_ptr();return b!==0?b:this.excPtr}}var $i=0,Wi=0;function Ni(d,_,b){var x=new Hi(d);throw x.init(_,b),$i=d,Wi++,d}var Pt={};function ca(d){for(;d.length;){var _=d.pop(),b=d.pop();b(_)}}function Xt(d){return this.fromWireType(ae[d>>2])}var it={},Ke={},Kt={},Ui=48,qi=57;function ji(d){if(d===void 0)return"_unknown";d=d.replace(/[^a-zA-Z0-9_]/g,"$");var _=d.charCodeAt(0);return _>=Ui&&_<=qi?"_"+d:d}function da(d,_){return d=ji(d),{[d]:function(){return _.apply(this,arguments)}}[d]}function mr(d,_){var b=da(_,function(x){this.name=_,this.message=x;var T=new Error(x).stack;T!==void 0&&(this.stack=this.toString()+`\n`+T.replace(/^Error(:[^\\n]*)?\\n/,""))});return b.prototype=Object.create(d.prototype),b.prototype.constructor=b,b.prototype.toString=function(){return this.message===void 0?this.name:this.name+": "+this.message},b}var _a=void 0;function va(d){throw new _a(d)}function ga(d,_,b){d.forEach(function(z){Kt[z]=_});function x(z){var L=b(z);L.length!==d.length&&va("Mismatched type converter count");for(var H=0;H<d.length;++H)ke(d[H],L[H])}var T=new Array(_.length),I=[],O=0;_.forEach((z,L)=>{Ke.hasOwnProperty(z)?T[L]=Ke[z]:(I.push(z),it.hasOwnProperty(z)||(it[z]=[]),it[z].push(()=>{T[L]=Ke[z],++O,O===I.length&&x(T)}))}),I.length===0&&x(T)}function Pi(d){var _=Pt[d];delete Pt[d];var b=_.rawConstructor,x=_.rawDestructor,T=_.fields,I=T.map(O=>O.getterReturnType).concat(T.map(O=>O.setterArgumentType));ga([d],I,O=>{var z={};return T.forEach((L,H)=>{var V=L.fieldName,K=O[H],te=L.getter,_e=L.getterContext,Ee=O[H+T.length],Ve=L.setter,me=L.setterContext;z[V]={read:mt=>K.fromWireType(te(_e,mt)),write:(mt,kr)=>{var Jt=[];Ve(me,mt,Ee.toWireType(Jt,kr)),ca(Jt)}}}),[{name:_.name,fromWireType:function(L){var H={};for(var V in z)H[V]=z[V].read(L);return x(L),H},toWireType:function(L,H){for(var V in z)if(!(V in H))throw new TypeError(\'Missing field:  "\'+V+\'"\');var K=b();for(V in z)z[V].write(K,H[V]);return L!==null&&L.push(x,K),K},argPackAdvance:8,readValueFromPointer:Xt,destructorFunction:x}]})}function Xi(d,_,b,x,T){}function Vt(d){switch(d){case 1:return 0;case 2:return 1;case 4:return 2;case 8:return 3;default:throw new TypeError("Unknown type size: "+d)}}function Ki(){for(var d=new Array(256),_=0;_<256;++_)d[_]=String.fromCharCode(_);pa=d}var pa=void 0;function oe(d){for(var _="",b=d;Z[b];)_+=pa[Z[b++]];return _}var wa=void 0;function ce(d){throw new wa(d)}function ke(d,_,b={}){if(!("argPackAdvance"in _))throw new TypeError("registerType registeredInstance requires argPackAdvance");var x=_.name;if(d||ce(\'type "\'+x+\'" must have a positive integer typeid pointer\'),Ke.hasOwnProperty(d)){if(b.ignoreDuplicateRegistrations)return;ce("Cannot register type \'"+x+"\' twice")}if(Ke[d]=_,delete Kt[d],it.hasOwnProperty(d)){var T=it[d];delete it[d],T.forEach(I=>I())}}function Vi(d,_,b,x,T){var I=Vt(b);_=oe(_),ke(d,{name:_,fromWireType:function(O){return!!O},toWireType:function(O,z){return z?x:T},argPackAdvance:8,readValueFromPointer:function(O){var z;if(b===1)z=q;else if(b===2)z=J;else if(b===4)z=ae;else throw new TypeError("Unknown boolean type size: "+_);return this.fromWireType(z[O>>I])},destructorFunction:null})}var yr=[],be=[{},{value:void 0},{value:null},{value:!0},{value:!1}];function ba(d){d>4&&--be[d].refcount===0&&(be[d]=void 0,yr.push(d))}function Yi(){for(var d=0,_=5;_<be.length;++_)be[_]!==void 0&&++d;return d}function Qi(){for(var d=5;d<be.length;++d)if(be[d]!==void 0)return be[d];return null}function Ji(){t.count_emval_handles=Yi,t.get_first_emval=Qi}var ot={toValue:d=>(d||ce("Cannot use deleted val. handle = "+d),be[d].value),toHandle:d=>{switch(d){case void 0:return 1;case null:return 2;case!0:return 3;case!1:return 4;default:{var _=yr.length?yr.pop():be.length;return be[_]={refcount:1,value:d},_}}}};function Gi(d,_){_=oe(_),ke(d,{name:_,fromWireType:function(b){var x=ot.toValue(b);return ba(b),x},toWireType:function(b,x){return ot.toHandle(x)},argPackAdvance:8,readValueFromPointer:Xt,destructorFunction:null})}function eo(d,_,b){if(d[_].overloadTable===void 0){var x=d[_];d[_]=function(){return d[_].overloadTable.hasOwnProperty(arguments.length)||ce("Function \'"+b+"\' called with an invalid number of arguments ("+arguments.length+") - expects one of ("+d[_].overloadTable+")!"),d[_].overloadTable[arguments.length].apply(this,arguments)},d[_].overloadTable=[],d[_].overloadTable[x.argCount]=x}}function ma(d,_,b){t.hasOwnProperty(d)?((b===void 0||t[d].overloadTable!==void 0&&t[d].overloadTable[b]!==void 0)&&ce("Cannot register public name \'"+d+"\' twice"),eo(t,d,d),t.hasOwnProperty(b)&&ce("Cannot register multiple overloads of a function with the same number of arguments ("+b+")!"),t[d].overloadTable[b]=_):(t[d]=_,b!==void 0&&(t[d].numArguments=b))}function to(d,_,b){switch(_){case 0:return function(x){var T=b?q:Z;return this.fromWireType(T[x])};case 1:return function(x){var T=b?J:fe;return this.fromWireType(T[x>>1])};case 2:return function(x){var T=b?ae:Y;return this.fromWireType(T[x>>2])};default:throw new TypeError("Unknown integer type: "+d)}}function ro(d,_,b,x){var T=Vt(b);_=oe(_);function I(){}I.values={},ke(d,{name:_,constructor:I,fromWireType:function(O){return this.constructor.values[O]},toWireType:function(O,z){return z.value},argPackAdvance:8,readValueFromPointer:to(_,T,x),destructorFunction:null}),ma(_,I)}function ya(d){var _=Ta(d),b=oe(_);return Ie(_),b}function xa(d,_){var b=Ke[d];return b===void 0&&ce(_+" has unknown type "+ya(d)),b}function ao(d,_,b){var x=xa(d,"enum");_=oe(_);var T=x.constructor,I=Object.create(x.constructor.prototype,{value:{value:b},constructor:{value:da(x.name+"_"+_,function(){})}});T.values[b]=I,T[_]=I}function no(d,_){switch(_){case 2:return function(b){return this.fromWireType(Nt[b>>2])};case 3:return function(b){return this.fromWireType(Le[b>>3])};default:throw new TypeError("Unknown float type: "+d)}}function io(d,_,b){var x=Vt(b);_=oe(_),ke(d,{name:_,fromWireType:function(T){return T},toWireType:function(T,I){return I},argPackAdvance:8,readValueFromPointer:no(_,x),destructorFunction:null})}function oo(d,_,b,x,T,I){var O=_.length;O<2&&ce("argTypes array size mismatch! Must at least get return value and \'this\' types!");for(var z=_[1]!==null&&b!==null,L=!1,H=1;H<_.length;++H)if(_[H]!==null&&_[H].destructorFunction===void 0){L=!0;break}var V=_[0].name!=="void",K=O-2,te=new Array(K),_e=[],Ee=[];return function(){arguments.length!==K&&ce("function "+d+" called with "+arguments.length+" arguments, expected "+K+" args!"),Ee.length=0;var Ve;_e.length=z?2:1,_e[0]=T,z&&(Ve=_[1].toWireType(Ee,this),_e[1]=Ve);for(var me=0;me<K;++me)te[me]=_[me+2].toWireType(Ee,arguments[me]),_e.push(te[me]);var mt=x.apply(null,_e);function kr(Jt){if(L)ca(Ee);else for(var ft=z?1:2;ft<_.length;ft++){var qo=ft===1?Ve:te[ft-2];_[ft].destructorFunction!==null&&_[ft].destructorFunction(qo)}if(V)return _[0].fromWireType(Jt)}return kr(mt)}}function fo(d,_){for(var b=[],x=0;x<d;x++)b.push(Y[_+x*4>>2]);return b}function lo(d,_,b){t.hasOwnProperty(d)||va("Replacing nonexistant public symbol"),t[d].overloadTable!==void 0&&b!==void 0?t[d].overloadTable[b]=_:(t[d]=_,t[d].argCount=b)}function so(d,_,b){var x=t["dynCall_"+d];return b&&b.length?x.apply(null,[_].concat(b)):x.call(null,_)}var Yt=[];function ka(d){var _=Yt[d];return _||(d>=Yt.length&&(Yt.length=d+1),Yt[d]=_=Ce.get(d)),_}function uo(d,_,b){if(d.includes("j"))return so(d,_,b);var x=ka(_).apply(null,b);return x}function ho(d,_){var b=[];return function(){return b.length=0,Object.assign(b,arguments),uo(d,_,b)}}function bt(d,_){d=oe(d);function b(){return d.includes("j")?ho(d,_):ka(_)}var x=b();return typeof x!="function"&&ce("unknown function pointer with signature "+d+": "+_),x}var Ea=void 0;function co(d,_){var b=[],x={};function T(I){if(!x[I]&&!Ke[I]){if(Kt[I]){Kt[I].forEach(T);return}b.push(I),x[I]=!0}}throw _.forEach(T),new Ea(d+": "+b.map(ya).join([", "]))}function _o(d,_,b,x,T,I,O){var z=fo(_,b);d=oe(d),T=bt(x,T),ma(d,function(){co("Cannot call "+d+" due to unbound types",z)},_-1),ga([],z,function(L){var H=[L[0],null].concat(L.slice(1));return lo(d,oo(d,H,null,T,I,O),_-1),[]})}function vo(d,_,b){switch(_){case 0:return b?function(T){return q[T]}:function(T){return Z[T]};case 1:return b?function(T){return J[T>>1]}:function(T){return fe[T>>1]};case 2:return b?function(T){return ae[T>>2]}:function(T){return Y[T>>2]};default:throw new TypeError("Unknown integer type: "+d)}}function go(d,_,b,x,T){_=oe(_),T===-1&&(T=4294967295);var I=Vt(b),O=K=>K;if(x===0){var z=32-8*b;O=K=>K<<z>>>z}var L=_.includes("unsigned"),H=(K,te)=>{},V;L?V=function(K,te){return H(te,this.name),te>>>0}:V=function(K,te){return H(te,this.name),te},ke(d,{name:_,fromWireType:O,toWireType:V,argPackAdvance:8,readValueFromPointer:vo(_,I,x!==0),destructorFunction:null})}function po(d,_,b){var x=[Int8Array,Uint8Array,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array],T=x[_];function I(O){O=O>>2;var z=Y,L=z[O],H=z[O+1];return new T(z.buffer,H,L)}b=oe(b),ke(d,{name:b,fromWireType:I,argPackAdvance:8,readValueFromPointer:I},{ignoreDuplicateRegistrations:!0})}function wo(d,_){_=oe(_);var b=_==="std::string";ke(d,{name:_,fromWireType:function(x){var T=Y[x>>2],I=x+4,O;if(b)for(var z=I,L=0;L<=T;++L){var H=I+L;if(L==T||Z[H]==0){var V=H-z,K=N(z,V);O===void 0?O=K:(O+="\\0",O+=K),z=H+1}}else{for(var te=new Array(T),L=0;L<T;++L)te[L]=String.fromCharCode(Z[I+L]);O=te.join("")}return Ie(x),O},toWireType:function(x,T){T instanceof ArrayBuffer&&(T=new Uint8Array(T));var I,O=typeof T=="string";O||T instanceof Uint8Array||T instanceof Uint8ClampedArray||T instanceof Int8Array||ce("Cannot pass non-string to std::string"),b&&O?I=$(T):I=T.length;var z=xr(4+I+1),L=z+4;if(Y[z>>2]=I,b&&O)U(T,L,I+1);else if(O)for(var H=0;H<I;++H){var V=T.charCodeAt(H);V>255&&(Ie(L),ce("String has UTF-16 code units that do not fit in 8 bits")),Z[L+H]=V}else for(var H=0;H<I;++H)Z[L+H]=T[H];return x!==null&&x.push(Ie,z),z},argPackAdvance:8,readValueFromPointer:Xt,destructorFunction:function(x){Ie(x)}})}function bo(d,_){for(var b="",x=0;!(x>=_/2);++x){var T=J[d+x*2>>1];if(T==0)break;b+=String.fromCharCode(T)}return b}function mo(d,_,b){if(b===void 0&&(b=2147483647),b<2)return 0;b-=2;for(var x=_,T=b<d.length*2?b/2:d.length,I=0;I<T;++I){var O=d.charCodeAt(I);J[_>>1]=O,_+=2}return J[_>>1]=0,_-x}function yo(d){return d.length*2}function xo(d,_){for(var b=0,x="";!(b>=_/4);){var T=ae[d+b*4>>2];if(T==0)break;if(++b,T>=65536){var I=T-65536;x+=String.fromCharCode(55296|I>>10,56320|I&1023)}else x+=String.fromCharCode(T)}return x}function ko(d,_,b){if(b===void 0&&(b=2147483647),b<4)return 0;for(var x=_,T=x+b-4,I=0;I<d.length;++I){var O=d.charCodeAt(I);if(O>=55296&&O<=57343){var z=d.charCodeAt(++I);O=65536+((O&1023)<<10)|z&1023}if(ae[_>>2]=O,_+=4,_+4>T)break}return ae[_>>2]=0,_-x}function Eo(d){for(var _=0,b=0;b<d.length;++b){var x=d.charCodeAt(b);x>=55296&&x<=57343&&++b,_+=4}return _}function So(d,_,b){b=oe(b);var x,T,I,O,z;_===2?(x=bo,T=mo,O=yo,I=()=>fe,z=1):_===4&&(x=xo,T=ko,O=Eo,I=()=>Y,z=2),ke(d,{name:b,fromWireType:function(L){for(var H=Y[L>>2],V=I(),K,te=L+4,_e=0;_e<=H;++_e){var Ee=L+4+_e*_;if(_e==H||V[Ee>>z]==0){var Ve=Ee-te,me=x(te,Ve);K===void 0?K=me:(K+="\\0",K+=me),te=Ee+_}}return Ie(L),K},toWireType:function(L,H){typeof H!="string"&&ce("Cannot pass non-string to C++ string type "+b);var V=O(H),K=xr(4+V+_);return Y[K>>2]=V>>z,T(H,K+4,V+_),L!==null&&L.push(Ie,K),K},argPackAdvance:8,readValueFromPointer:Xt,destructorFunction:function(L){Ie(L)}})}function Ao(d,_,b,x,T,I){Pt[d]={name:oe(_),rawConstructor:bt(b,x),rawDestructor:bt(T,I),fields:[]}}function To(d,_,b,x,T,I,O,z,L,H){Pt[d].fields.push({fieldName:oe(_),getterReturnType:b,getter:bt(x,T),getterContext:I,setterArgumentType:O,setter:bt(z,L),setterContext:H})}function Mo(d,_){_=oe(_),ke(d,{isVoid:!0,name:_,argPackAdvance:0,fromWireType:function(){},toWireType:function(b,x){}})}var Ro={};function Co(d){var _=Ro[d];return _===void 0?oe(d):_}function Sa(){if(typeof globalThis=="object")return globalThis;function d(_){_.$$$embind_global$$$=_;var b=typeof $$$embind_global$$$=="object"&&_.$$$embind_global$$$==_;return b||delete _.$$$embind_global$$$,b}if(typeof $$$embind_global$$$=="object"||(typeof global=="object"&&d(global)?$$$embind_global$$$=global:typeof self=="object"&&d(self)&&($$$embind_global$$$=self),typeof $$$embind_global$$$=="object"))return $$$embind_global$$$;throw Error("unable to get global object.")}function Io(d){return d===0?ot.toHandle(Sa()):(d=Co(d),ot.toHandle(Sa()[d]))}function zo(d){d>4&&(be[d].refcount+=1)}function Do(d){var _=new Array(d+1);return function(b,x,T){_[0]=b;for(var I=0;I<d;++I){var O=xa(Y[x+I*4>>2],"parameter "+I);_[I+1]=O.readValueFromPointer(T),T+=O.argPackAdvance}var z=new(b.bind.apply(b,_));return ot.toHandle(z)}}var Aa={};function Bo(d,_,b,x){d=ot.toValue(d);var T=Aa[_];return T||(T=Do(_),Aa[_]=T),T(d,b,x)}function Oo(){jt("")}function Lo(d,_,b){Z.copyWithin(d,_,_+b)}function Fo(){return 2147483648}function Zo(d){var _=D.buffer;try{return D.grow(d-_.byteLength+65535>>>16),Fe(),1}catch{}}function Ho(d){var _=Z.length;d=d>>>0;var b=Fo();if(d>b)return!1;let x=(L,H)=>L+(H-L%H)%H;for(var T=1;T<=4;T*=2){var I=_*(1+.2/T);I=Math.min(I,d+100663296);var O=Math.min(b,x(Math.max(d,I),65536)),z=Zo(O);if(z)return!0}return!1}_a=t.InternalError=mr(Error,"InternalError"),Ki(),wa=t.BindingError=mr(Error,"BindingError"),Ji(),Ea=t.UnboundTypeError=mr(Error,"UnboundTypeError");var $o={k:Ni,m:Pi,o:Xi,t:Vi,s:Gi,q:ro,d:ao,h:io,f:_o,c:go,b:po,i:wo,e:So,n:Ao,a:To,u:Mo,j:ba,w:Io,l:zo,v:Bo,g:Oo,r:Lo,p:Ho},Jl=Zi(),Wo=function(){return(Wo=t.asm.y).apply(null,arguments)},xr=function(){return(xr=t.asm.z).apply(null,arguments)},Ie=function(){return(Ie=t.asm.A).apply(null,arguments)},Ta=t.___getTypeName=function(){return(Ta=t.___getTypeName=t.asm.B).apply(null,arguments)},No=t.__embind_initialize_bindings=function(){return(No=t.__embind_initialize_bindings=t.asm.C).apply(null,arguments)},Uo=function(){return(Uo=t.asm.__errno_location).apply(null,arguments)},Ma=function(){return(Ma=t.asm.E).apply(null,arguments)},Qt;wt=function d(){Qt||Ra(),Qt||(wt=d)};function Ra(){if(we>0||(qt(),we>0))return;function d(){Qt||(Qt=!0,t.calledRun=!0,!F&&(ee(),r(t),t.onRuntimeInitialized&&t.onRuntimeInitialized(),la()))}t.setStatus?(t.setStatus("Running..."),setTimeout(function(){setTimeout(function(){t.setStatus("")},1),d()},1)):d()}if(t.preInit)for(typeof t.preInit=="function"&&(t.preInit=[t.preInit]);t.preInit.length>0;)t.preInit.pop()();return Ra(),t.ready})})(),yi=jl;var xi={quality:75,target_size:0,target_PSNR:0,method:4,sns_strength:50,filter_strength:60,filter_sharpness:0,filter_type:1,partitions:0,segments:4,pass:1,show_compressed:0,preprocessing:0,autofilter:0,partition_limit:0,alpha_compression:1,alpha_filtering:1,alpha_quality:100,lossless:0,exact:0,image_hint:0,emulate_jpeg_size:0,thread_level:0,low_memory:0,near_lossless:100,use_delta_palette:0,use_sharp_yuv:0};var Pl=50*1024*1024,Xl=8e7,gr=16384,ki=5e7,Ei={balanced:{id:"balanced",label:"\\u5747\\u8861\\u753B\\u8D28",jpegQuality:.78,webpQuality:.78,pngColors:192,targetBytes:0,maxEdge:0},target200k:{id:"target200k",label:"200KB \\u8FC7\\u5BA1",jpegQuality:.78,webpQuality:.78,pngColors:128,targetBytes:194*1024,maxEdge:1800},high:{id:"high",label:"\\u9AD8\\u4FDD\\u771F",jpegQuality:.88,webpQuality:.88,pngColors:256,targetBytes:0,maxEdge:0},lite:{id:"lite",label:"\\u6781\\u8F7B\\u7626\\u8EAB",jpegQuality:.6,webpQuality:.6,pngColors:64,targetBytes:0,maxEdge:1600}},Kl=[{id:"onboard",label:"\\u4EC5\\u529E\\u7406\\u5165\\u804C",text:"\\u4EC5\\u4F9B\\u529E\\u7406\\u5165\\u804C\\u4F7F\\u7528\\uFF0C\\u4ED6\\u7528\\u65E0\\u6548"},{id:"rent",label:"\\u4EC5\\u79DF\\u623F\\u4F7F\\u7528",text:"\\u4EC5\\u4F9B\\u79DF\\u623F\\u6838\\u9A8C\\u4F7F\\u7528\\uFF0C\\u4ED6\\u7528\\u65E0\\u6548"},{id:"idcard",label:"\\u4E2A\\u4EBA\\u8BC1\\u4EF6\\u9632\\u76D7",text:"\\u4EC5\\u4F9B\\u529E\\u7406\\u4E1A\\u52A1\\u4F7F\\u7528\\uFF0C\\u4ED6\\u7528\\u65E0\\u6548"},{id:"expense",label:"\\u62A5\\u9500\\u4E13\\u7528",text:"\\u4EC5\\u4F9B\\u8D22\\u52A1\\u62A5\\u9500\\u51ED\\u8BC1\\u4F7F\\u7528\\uFF0C\\u518D\\u6B21\\u590D\\u5370\\u65E0\\u6548"}],pr=null,Ft=null;function ia(e){return e&&e.length>=12&&e[0]===82&&e[1]===73&&e[2]===70&&e[3]===70&&e[8]===87&&e[9]===69&&e[10]===66&&e[11]===80}function Vl(e,n=""){if(e&&e.length>=12){if(e[0]===137&&e[1]===80&&e[2]===78&&e[3]===71)return"image/png";if(e[0]===255&&e[1]===216&&e[2]===255)return"image/jpeg";if(ia(e))return"image/webp";if(e[0]===71&&e[1]===73&&e[2]===70&&e[3]===56)return"image/gif";if(e[0]===66&&e[1]===77)return"image/bmp"}return n&&n.startsWith("image/")?n.toLowerCase():""}function Zt(e,n){let t=String(e||"keep").toLowerCase();return t==="jpeg"||t==="jpg"?"image/jpeg":t==="webp"?"image/webp":t==="png"?"image/png":n==="image/jpeg"||n==="image/jpg"?"image/jpeg":n==="image/webp"?"image/webp":"image/png"}function Ht(e){return e==="image/jpeg"?"jpg":e==="image/webp"?"webp":"png"}function $t(e,n="image"){if(!e||e.byteLength===0)throw new Error(`\\u300C${n}\\u300D\\u6587\\u4EF6\\u4E3A\\u7A7A\\uFF0C\\u65E0\\u6CD5\\u5904\\u7406`);if(e.byteLength>Pl)throw new Error(`\\u300C${n}\\u300D\\u8D85\\u8FC7 50 MB \\u5355\\u56FE\\u5B89\\u5168\\u4E0A\\u9650\\uFF0C\\u8BF7\\u5148\\u88C1\\u5C0F\\u540E\\u518D\\u8BD5`);let t=e instanceof Uint8Array?e:new Uint8Array(e),r=Vl(t);if(!r)throw new Error(`\\u300C${n}\\u300D\\u5DF2\\u635F\\u574F\\u6216\\u4E0D\\u662F\\u652F\\u6301\\u7684\\u5E38\\u89C1\\u56FE\\u7247\\u683C\\u5F0F\\uFF08\\u652F\\u6301 PNG / JPG / WebP\\uFF09`);return{arr:t,mime:r}}function Ai(e={}){let n=e.getWebpWasmBytes||null;async function t(){if(pr)return pr;let o=null;if(typeof n=="function"&&(o=await n()),!o)throw new Error("\\u5F53\\u524D\\u73AF\\u5883\\u7F3A\\u5C11\\u79BB\\u7EBF WebP \\u7F16\\u7801\\u6A21\\u5757");let u=await WebAssembly.compile(o);return pr=await yi({noInitialRun:!0,instantiateWasm(l,f){let h=new WebAssembly.Instance(u,l);return f(h),h.exports}}),pr}function r(o,u){if(typeof OffscreenCanvas<"u")return new OffscreenCanvas(o,u);if(typeof document<"u"){let l=document.createElement("canvas");return l.width=o,l.height=u,l}throw new Error("\\u5F53\\u524D\\u73AF\\u5883\\u4E0D\\u652F\\u6301\\u79BB\\u5C4F\\u753B\\u5E03\\u6E32\\u67D3")}function c(o){try{o.width=0,o.height=0}catch{}}async function a(o,u,l){if(typeof o.convertToBlob=="function"){let f=await o.convertToBlob({type:u,quality:l});return new Uint8Array(await f.arrayBuffer())}return new Promise((f,h)=>{o.toBlob(async g=>{if(!g){h(new Error("\\u753B\\u5E03\\u5BFC\\u51FA\\u56FE\\u7247\\u5931\\u8D25"));return}f(new Uint8Array(await g.arrayBuffer()))},u,l)})}async function i(){if(Ft!==null)return Ft;let o=r(2,2);try{let u=o.getContext("2d");u.fillStyle="#e46835",u.fillRect(0,0,2,2);let l=await a(o,"image/webp",.8);Ft=ia(l)}catch{Ft=!1}finally{c(o)}return Ft}return{async decodeImage(o,u){let l=new Blob([o],{type:u||"image/png"});if(typeof createImageBitmap=="function")try{let f=await createImageBitmap(l);return{width:f.width,height:f.height,drawTo(h,g,p,s,m,y,v,w,k){y!==void 0?h.drawImage(f,y,v,w,k,g,p,s,m):h.drawImage(f,g,p,s,m)},close(){try{f.close()}catch{}}}}catch{throw new Error("\\u56FE\\u7247\\u89E3\\u7801\\u5931\\u8D25\\uFF0C\\u6587\\u4EF6\\u53EF\\u80FD\\u5DF2\\u635F\\u574F\\u6216\\u622A\\u65AD")}throw new Error("\\u5F53\\u524D\\u73AF\\u5883\\u4E0D\\u652F\\u6301\\u56FE\\u7247\\u89E3\\u7801")},createSurface:r,releaseSurface:c,async encodeSurface(o,u,l={}){let f=Math.max(.1,Math.min(1,Number(l.quality??.8)));if(u==="image/png"){let g=o.getContext("2d",{willReadFrequently:!0}).getImageData(0,0,o.width,o.height),p=Math.max(0,Math.min(256,Math.round(Number(l.pngColors??192)))),s=Si.default.encode([g.data.buffer],o.width,o.height,p);return new Uint8Array(s)}if(u==="image/webp"){if(await i()){let y=await a(o,"image/webp",f);if(ia(y))return y}let p=o.getContext("2d",{willReadFrequently:!0}).getImageData(0,0,o.width,o.height),m=(await t()).encode(p.data,o.width,o.height,{...xi,quality:Math.round(f*100),low_memory:1});if(!m)throw new Error("WebP \\u7F16\\u7801\\u5931\\u8D25");return new Uint8Array(m.buffer,m.byteOffset,m.byteLength).slice()}return a(o,"image/jpeg",f)}}}function oa(e,n,t,r,c=null){let a=e.createSurface(t,r),i=a.getContext("2d",{willReadFrequently:!0});return c?(i.fillStyle=c,i.fillRect(0,0,t,r)):i.clearRect(0,0,t,r),i.imageSmoothingEnabled=!0,"imageSmoothingQuality"in i&&(i.imageSmoothingQuality="high"),n.drawTo(i,0,0,t,r),{surface:a,ctx:i}}function fa(e,n,t,r=1){let c=Math.max(1,Math.round(e*r)),a=Math.max(1,Math.round(n*r));if(t>0&&Math.max(c,a)>t){let i=t/Math.max(c,a);c=Math.max(1,Math.round(c*i)),a=Math.max(1,Math.round(a*i))}return{width:c,height:a}}async function Yl(e,n={},t){let r=e.name||"image.png",{arr:c,mime:a}=$t(e.bytes,r),i=Ei[n.preset]||Ei.balanced,o=Zt(n.format||"keep",a),u=o==="image/jpeg"?n.matteColor||"#ffffff":null,l=Number(n.targetBytes??i.targetBytes??0),f=Number(n.maxEdge??i.maxEdge??0),h=n.keepSmallerOriginal!==!1&&o===a&&l<=0&&f<=0,g=await t.decodeImage(c,a);try{if(g.width*g.height>Xl)throw new Error(`\\u300C${r}\\u300D\\u50CF\\u7D20\\u8FC7\\u9AD8\\uFF08${g.width}\\xD7${g.height}\\uFF09\\uFF0C\\u8D85\\u8FC7\\u5B89\\u5168\\u4E0A\\u9650`);let p=fa(g.width,g.height,f,1),s=null,m=p.width,y=p.height,v=!0;if(l>0){v=!1;let R=[1,.85,.72,.58,.45,.34];e:for(let E of R){let M=fa(g.width,g.height,f,E),{surface:D}=oa(t,g,M.width,M.height,u);try{if(o==="image/png"){let F=[192,128,64,32,16];for(let C of F){let B=await t.encodeSurface(D,"image/png",{pngColors:C});if((!s||B.byteLength<s.byteLength)&&(s=B,m=M.width,y=M.height),B.byteLength<=l){s=B,m=M.width,y=M.height,v=!0;break e}}}else{let F=.22,C=.9,B=null;for(let N=0;N<6;N+=1){let W=(F+C)/2,U=await t.encodeSurface(D,o,{quality:W});(!s||U.byteLength<s.byteLength)&&(s=U,m=M.width,y=M.height),U.byteLength<=l?(B=U,F=W):C=W}if(B){s=B,m=M.width,y=M.height,v=!0;break e}}}finally{t.releaseSurface(D)}}}else{let{surface:R}=oa(t,g,p.width,p.height,u);try{let E=Number(o==="image/webp"?n.quality??i.webpQuality:n.quality??i.jpegQuality),M=Number(n.pngColors??i.pngColors);s=await t.encodeSurface(R,o,{quality:E,pngColors:M})}finally{t.releaseSurface(R)}}let w=!1;h&&s&&s.byteLength>=c.byteLength&&(s=c.slice(),m=g.width,y=g.height,w=!0);let k=r.replace(/\\.[^.]+$/,"")||"image",A=Ht(o),S=`${k}${o!==a?"":"_compressed"}.${A}`;return{id:e.id||r,originalName:r,filename:S,originalMime:a,mime:o,originalBytes:c.byteLength,outputBytes:s.byteLength,width:m,height:y,keptOriginal:w,reachedTarget:v,targetBytes:l,bytes:s}}finally{g.close()}}async function Ti(e,n={},t,r=()=>{}){let c=[],a=[],i=e.length,o=0,u=0;for(let l=0;l<i;l+=1){let f=e[l];r({done:l,total:i,currentName:f.name});try{let h=await Yl(f,n,t);c.push(h),o+=h.originalBytes,u+=h.outputBytes}catch(h){a.push({id:f.id||f.name,name:f.name||`\\u7B2C ${l+1} \\u5F20`,message:h instanceof Error?h.message:String(h)})}}return r({done:i,total:i,currentName:""}),{results:c,errors:a,totalOriginal:o,totalOutput:u,savedBytes:Math.max(0,o-u),savedPercent:o>0?Math.round((o-u)/o*100):0}}function Mi(e,n,t,r={}){let c=String(r.text||"\\u4EC5\\u7528\\u4E8E\\u529E\\u7406 XX \\u4E1A\\u52A1\\uFF0C\\u4ED6\\u7528\\u65E0\\u6548").trim();if(!c)return;let a=r.appendDate?`${c} \\xB7 ${r.dateText||""}`.trim():c,i=r.style==="stamp"?"stamp":"tiled",o=r.tone||"gray",u=Math.max(.08,Math.min(.65,Number(r.opacity??(i==="stamp"?.3:.23)))),l=Number(r.angle??-28),f={gray:`rgba(55, 44, 36, ${u})`,light:`rgba(255, 250, 242, ${Math.min(.7,u+.14)})`,red:`rgba(196, 60, 44, ${u})`},h=f[o]||f.gray,g=Math.max(13,Math.round(Math.min(n,t)*(i==="stamp"?.042:.029))),p=Math.max(12,Math.min(48,g));if(e.save(),e.font=`600 ${p}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei UI", sans-serif`,e.fillStyle=h,e.textAlign="center",e.textBaseline="middle",i==="stamp"){e.translate(n/2,t/2),e.rotate(l*Math.PI/180);let s=e.measureText(a),m=Math.round(p*.9),y=Math.round(p*.55),v=Math.min(n*.9,s.width+m*2),w=p+y*2;e.strokeStyle=h,e.lineWidth=Math.max(2,Math.round(p*.1)),e.strokeRect(-v/2,-w/2,v,w),e.fillText(a,0,1,v-m)}else{let s=e.measureText(a),m=r.density==="dense"?.8:r.density==="sparse"?1.32:.98,y=Math.max(p*4.4,Math.round((s.width+p*1.9)*m)),v=Math.max(p*2.9,Math.round(p*3.4*m)),w=Math.ceil(Math.hypot(n,t));e.translate(n/2,t/2),e.rotate(l*Math.PI/180);let k=0;for(let A=-w;A<=w;A+=v){let S=k%2===1?y*.5:0;for(let R=-w-y;R<=w+y;R+=y)e.fillText(a,R+S,A);k+=1}}e.restore()}async function Ri(e,n={},t){let r=e.name||"image.png",{arr:c,mime:a}=$t(e.bytes,r),i=Zt(n.format||"keep",a),o=i==="image/jpeg"?"#ffffff":null,u=await t.decodeImage(c,a);try{let l=fa(u.width,u.height,Number(n.maxEdge||0),1),{surface:f,ctx:h}=oa(t,u,l.width,l.height,o);try{Mi(h,l.width,l.height,n);let g=await t.encodeSurface(f,i,{quality:Number(n.quality??.88),pngColors:Number(n.pngColors??256)}),p=r.replace(/\\.[^.]+$/,"")||"image",s=Ht(i);return{id:e.id||r,originalName:r,filename:`${p}_watermark.${s}`,mime:i,originalBytes:c.byteLength,outputBytes:g.byteLength,width:l.width,height:l.height,bytes:g}}finally{t.releaseSurface(f)}}finally{u.close()}}async function Ci(e,n={},t,r=()=>{}){if(!e||e.length<2)throw new Error("\\u8BF7\\u81F3\\u5C11\\u653E\\u5165 2 \\u5F20\\u56FE\\u7247\\u540E\\u518D\\u62FC\\u63A5\\u957F\\u56FE");let c=n.direction==="horizontal"?"horizontal":"vertical",a=Math.max(0,Math.min(64,Math.round(Number(n.gap??0)))),i=Math.max(0,Math.min(64,Math.round(Number(n.padding??0)))),o=n.background||"#faf6ef",u=Zt(n.format||"jpeg","image/jpeg"),l=[];try{for(let y=0;y<e.length;y+=1){r({done:y,total:e.length,stage:"decode"});let{arr:v,mime:w}=$t(e[y].bytes,e[y].name),k=await t.decodeImage(v,w);l.push(k)}let f=0,h=0,g=[];if(c==="vertical"){let y=Math.min(2048,Math.max(...l.map(w=>w.width))),v=i;for(let w=0;w<l.length;w+=1){let k=l[w],A=Math.max(1,Math.round(k.height*y/k.width));g.push({x:i,y:v,w:y,h:A}),v+=A+(w<l.length-1?a:0)}f=y+i*2,h=v+i}else{let y=Math.min(2048,Math.max(...l.map(w=>w.height))),v=i;for(let w=0;w<l.length;w+=1){let k=l[w],A=Math.max(1,Math.round(k.width*y/k.height));g.push({x:v,y:i,w:A,h:y}),v+=A+(w<l.length-1?a:0)}f=v+i,h=y+i*2}let p=1;f>gr&&(p=Math.min(p,gr/f)),h>gr&&(p=Math.min(p,gr/h)),f*h*p*p>ki&&(p=Math.min(p,Math.sqrt(ki/(f*h))));let s=p<.999;s&&(f=Math.max(1,Math.round(f*p)),h=Math.max(1,Math.round(h*p)),g=g.map(y=>({x:Math.round(y.x*p),y:Math.round(y.y*p),w:Math.max(1,Math.round(y.w*p)),h:Math.max(1,Math.round(y.h*p))})));let m=t.createSurface(f,h);try{let y=m.getContext("2d");(o!=="transparent"||u==="image/jpeg")&&(y.fillStyle=o==="transparent"?"#ffffff":o,y.fillRect(0,0,f,h)),y.imageSmoothingEnabled=!0,"imageSmoothingQuality"in y&&(y.imageSmoothingQuality="high");for(let k=0;k<l.length;k+=1){let A=g[k];l[k].drawTo(y,A.x,A.y,A.w,A.h)}r({done:e.length,total:e.length,stage:"encode"});let v=await t.encodeSurface(m,u,{quality:Number(n.quality??.86),pngColors:Number(n.pngColors??256)}),w=Ht(u);return{filename:`momoyu-stitch-${c}.${w}`,mime:u,width:f,height:h,outputBytes:v.byteLength,downscaled:s,bytes:v}}finally{t.releaseSurface(m)}}finally{for(let f of l)f.close()}}async function Ii(e,n={},t){let r=e.name||"photo.jpg",{arr:c,mime:a}=$t(e.bytes,r),i=n.grid===2?2:3,o=n.fit==="contain"?"contain":"cover",u=Zt(n.format||"jpeg",a),l=n.background||"#faf6ef",f=await t.decodeImage(c,a);try{let h=o==="cover"?Math.min(f.width,f.height):Math.max(f.width,f.height),g=Math.min(3e3,Math.max(i*64,h)),p=Math.floor(g/i),s=p*i,m=t.createSurface(s,s);try{let y=m.getContext("2d");if(y.fillStyle=l,y.fillRect(0,0,s,s),y.imageSmoothingEnabled=!0,"imageSmoothingQuality"in y&&(y.imageSmoothingQuality="high"),o==="cover"){let S=Math.min(f.width,f.height),R=Math.floor((f.width-S)/2),E=Math.floor((f.height-S)/2);f.drawTo(y,0,0,s,s,R,E,S,S)}else{let S=Math.min(s/f.width,s/f.height),R=Math.round(f.width*S),E=Math.round(f.height*S),M=Math.floor((s-R)/2),D=Math.floor((s-E)/2);f.drawTo(y,M,D,R,E)}let v=[],w=r.replace(/\\.[^.]+$/,"")||"grid",k=Ht(u),A=0;for(let S=0;S<i;S+=1)for(let R=0;R<i;R+=1){A+=1;let E=t.createSurface(p,p);try{E.getContext("2d").drawImage(m,R*p,S*p,p,p,0,0,p,p);let D=await t.encodeSurface(E,u,{quality:Number(n.quality??.9),pngColors:256});v.push({index:A,row:S,col:R,filename:`${w}_${String(A).padStart(2,"0")}.${k}`,mime:u,width:p,height:p,outputBytes:D.byteLength,bytes:D})}finally{t.releaseSurface(E)}}return{grid:i,cellSize:p,tiles:v}}finally{t.releaseSurface(m)}}finally{f.close()}}async function zi(e,n={},t){if(!e||e.length===0)throw new Error("\\u8BF7\\u5148\\u653E\\u5165\\u8BC1\\u4EF6\\u6B63\\u9762\\u548C\\u53CD\\u9762\\u7167\\u7247");let r=e.slice(0,2),c=[];try{for(let u of r){let{arr:l,mime:f}=$t(u.bytes,u.name);c.push(await t.decodeImage(l,f))}let a=1240,i=1754,o=t.createSurface(a,i);try{let u=o.getContext("2d");u.fillStyle="#ffffff",u.fillRect(0,0,a,i),u.imageSmoothingEnabled=!0,"imageSmoothingQuality"in u&&(u.imageSmoothingQuality="high");let l=Math.round(a*.66),f=Math.round(i*.34),h=c.length===1?[i*.5]:[i*.3,i*.7];for(let m=0;m<c.length;m+=1){let y=c[m],v=Math.min(l/y.width,f/y.height),w=Math.max(1,Math.round(y.width*v)),k=Math.max(1,Math.round(y.height*v)),A=Math.round((a-w)/2),S=Math.round(h[m]-k/2);y.drawTo(u,A,S,w,k)}n.withWatermark&&Mi(u,a,i,{text:n.watermarkText||Kl[0].text,style:n.watermarkStyle||"tiled",tone:n.watermarkTone||"gray",opacity:.23,appendDate:!!n.appendDate,dateText:n.dateText||""});let g=Zt(n.format||"jpeg","image/jpeg"),p=await t.encodeSurface(o,g,{quality:Number(n.quality??.86),pngColors:256});if(n.limit200k&&p.byteLength>194*1024){let m=.28,y=.85,v=p;for(let w=0;w<6;w+=1){let k=(m+y)/2,A=await t.encodeSurface(o,"image/jpeg",{quality:k});A.byteLength<=194*1024?(v=A,m=k):y=k}p=v}return{filename:`momoyu-\\u8BC1\\u4EF6\\u6B63\\u53CDA4.${Ht(g)}`,mime:g,width:a,height:i,outputBytes:p.byteLength,downscaled:!1,bytes:p}}finally{t.releaseSurface(o)}}finally{for(let a of c)a.close()}}var Wt=null;function Ql(e,n){return Ai({async getWebpWasmBytes(){if(n&&(Wt=n),Wt)return Wt;if(!e)return null;let t=await fetch(e);if(!t.ok)throw new Error(`\\u79BB\\u7EBF WebP \\u7F16\\u7801\\u5668\\u52A0\\u8F7D\\u5931\\u8D25 (${t.status})`);return Wt=await t.arrayBuffer(),Wt}})}self.onmessage=async e=>{let{id:n,op:t,payload:r}=e.data||{},c=a=>{self.postMessage({id:n,type:"progress",progress:a})};try{let a=Ql((r==null?void 0:r.wasmUrl)||"",(r==null?void 0:r.wasmBytes)||null);if(t==="batchCompress"){let i=await Ti(r.inputs,r.options,a,c),o=i.results.map(u=>u.bytes.buffer);self.postMessage({id:n,type:"result",result:i},o);return}if(t==="batchWatermark"){let i=r.inputs||[],o=[],u=[];for(let f=0;f<i.length;f+=1){c({done:f,total:i.length,currentName:i[f].name});try{let h=await Ri(i[f],r.options,a);o.push(h)}catch(h){u.push({id:i[f].id||i[f].name,name:i[f].name||`\\u7B2C ${f+1} \\u5F20`,message:h instanceof Error?h.message:String(h)})}}c({done:i.length,total:i.length,currentName:""});let l=o.map(f=>f.bytes.buffer);self.postMessage({id:n,type:"result",result:{results:o,errors:u}},l);return}if(t==="stitch"){let i=await Ci(r.inputs,r.options,a,c);self.postMessage({id:n,type:"result",result:i},[i.bytes.buffer]);return}if(t==="grid"){let i=await Ii(r.input,r.options,a),o=i.tiles.map(u=>u.bytes.buffer);self.postMessage({id:n,type:"result",result:i},o);return}if(t==="idCardA4"){let i=await zi(r.inputs,r.options,a);self.postMessage({id:n,type:"result",result:i},[i.bytes.buffer]);return}throw new Error(`\\u672A\\u77E5\\u56FE\\u50CF\\u5904\\u7406\\u6307\\u4EE4: ${t}`)}catch(a){self.postMessage({id:n,type:"error",message:a instanceof Error?a.message:String(a)})}};})();\n';function W(){var t;try{if(typeof import.meta<"u"&&import.meta.url&&/\/plugins(?:-src)?\/cat-image-studio\//.test(import.meta.url))return new URL("./webp_enc.wasm",import.meta.url).href;if(typeof window<"u"&&((t=window.location)!=null&&t.origin))return new URL("/plugins/cat-image-studio/webp_enc.wasm",window.location.origin).href}catch{}return"/plugins/cat-image-studio/webp_enc.wasm"}var P=new F(()=>St,null),lt=0,e={mode:"compress",files:[],busy:!1,progressText:"",progressPct:0,errorBanner:"",compressPreset:"balanced",convertFormat:"webp",stitchLayout:"vertical",stitchSpacing:"none",idCardWithWatermark:!0,idCardLimit200k:!1,wmPresetId:"onboard",wmText:L[0].text,wmStyle:"tiled",wmTone:"gray",wmAppendDate:!1,compressSummary:null,convertSummary:null,lastStitchOutput:null,lastGridOutput:null,lastWatermarkOutputs:null},O=null,U=null;function gt(){return typeof navigator<"u"&&navigator.onLine===!1}function G(){U&&typeof window<"u"&&(window.removeEventListener("online",U),window.removeEventListener("offline",U),U=null)}function Tt(){let t=document.getElementById("tbx-img-trust-text");t&&(t.textContent=gt()?"\u5DF2\u65AD\u7F51 \xB7 \u7167\u5E38\u53EF\u7528":"\u7EAF\u672C\u5730 \xB7 \u96F6\u4E0A\u4F20")}function Mt(){for(let t of e.files)if(t.previewUrl)try{URL.revokeObjectURL(t.previewUrl)}catch{}}function X(){e.compressSummary=null,e.convertSummary=null,e.lastStitchOutput=null,e.lastGridOutput=null,e.lastWatermarkOutputs=null,e.errorBanner=""}function H(t=!1){Mt(),e.files=[],X(),e.busy=!1,e.progressText="",e.progressPct=0,t&&P.dispose()}function N(){O&&typeof window<"u"&&(window.removeEventListener("paste",O),O=null)}async function Et(t){try{if(typeof createImageBitmap=="function"){let r=await createImageBitmap(t),n={width:r.width,height:r.height};return r.close(),n}}catch{}return{width:0,height:0}}async function V(t,r){let n=Array.from(t||[]);if(n.length===0)return;e.errorBanner="";let s=0,o=[];for(let i of n)try{let a=await i.arrayBuffer(),c=new Uint8Array(a);if(c.byteLength===0){o.push(`${i.name}\uFF08\u6587\u4EF6\u4E3A\u7A7A\uFF09`);continue}if(c.byteLength>50*1024*1024){o.push(`${i.name}\uFF08\u8D85\u8FC7 50 MB\uFF09`);continue}let u=nt(c,i.type);if(!u){o.push(`${i.name}\uFF08\u4E0D\u652F\u6301\u7684\u683C\u5F0F\uFF09`);continue}let m=new Blob([c],{type:u}),d=await Et(m);if(d.width===0||d.height===0){o.push(`${i.name}\uFF08\u56FE\u7247\u5DF2\u635F\u574F\uFF09`);continue}let l=URL.createObjectURL(m);e.files.push({id:`img-${++lt}`,name:i.name||`\u56FE\u7247_${lt}.${Z(u)}`,mime:u,size:c.byteLength,bytes:c,previewUrl:l,width:d.width,height:d.height}),s+=1}catch{o.push(`${i.name||"\u672A\u77E5\u6587\u4EF6"}\uFF08\u8BFB\u53D6\u5931\u8D25\uFF09`)}if(s>0&&(X(),r.pet.playSound("boop"),e.mode==="compress"&&(r.ui.requestRerender(),e.files.length<=12))){B(r,"compress",!1);return}o.length>0&&(e.errorBanner=`\u5DF2\u8DF3\u8FC7 ${o.length} \u4E2A\u5F02\u5E38\u6587\u4EF6\uFF1A${o.slice(0,2).join("\u3001")}${o.length>2?" \u7B49":""}`),r.ui.requestRerender()}function Y(){return e.files.map(t=>({id:t.id,name:t.name,bytes:t.bytes.slice()}))}async function B(t,r,n=!1){if(!(e.busy||e.files.length===0)){e.busy=!0,e.errorBanner="",e.progressPct=5,e.progressText=r==="convert"?"\u5C0F\u732B\u6B63\u5728\u8F6C\u6362\u683C\u5F0F\u2026":"\u5C0F\u732B\u6B63\u7528\u722A\u5B50\u538B\u7B2C 1 \u5F20\u2026",t.ui.requestRerender();try{let s=Y(),o=s.map(m=>m.bytes.buffer),i=r==="convert"?{preset:"high",format:e.convertFormat,keepSmallerOriginal:!1,matteColor:"#ffffff"}:{preset:e.compressPreset,format:"keep"},a=await P.run("batchCompress",{inputs:s,options:i,wasmUrl:W()},{transfer:o,onProgress(m){let d=Math.min(m.total||1,(m.done||0)+1),l=Math.max(1,m.total||1);e.progressPct=Math.round((m.done||0)/l*100),e.progressText=r==="convert"?`\u5C0F\u732B\u6B63\u5728\u8F6C\u7B2C ${d}/${l} \u5F20\u2026`:`\u5C0F\u732B\u6B63\u7528\u722A\u5B50\u538B\u7B2C ${d}/${l} \u5F20\u2026`,Q()}}),c=(a.results||[]).filter(m=>m.targetBytes>0&&!m.reachedTarget),u={...a,missedTarget:c};if(r==="convert"?e.convertSummary=u:e.compressSummary=u,a.errors&&a.errors.length>0&&(e.errorBanner=a.errors.map(m=>m.message).slice(0,2).join("\uFF1B")),n&&a.results.length>0){let m=await q(a.results.map(d=>({filename:d.filename,mime:d.mime,bytes:d.bytes})),r==="convert"?`momoyu-${e.convertFormat}`:"momoyu-compressed");t.pet.playSound("unlock"),t.pet.showToast(m.mode==="zip"?`\u5DF2\u6253\u5305\u4FDD\u5B58 ${m.count} \u5F20\u56FE\u7247\uFF08${m.filename}\uFF09`:`\u5DF2\u4FDD\u5B58 ${m.filename}`)}else a.results.length>0&&t.pet.playSound("unlock")}catch(s){e.errorBanner=s instanceof Error?s.message:String(s),t.pet.showToast(e.errorBanner,!0)}finally{e.busy=!1,e.progressText="",e.progressPct=0,t.ui.requestRerender()}}}async function pt(t,r=!1){if(!(e.busy||e.files.length===0)){if(e.stitchLayout!=="grid9"&&e.stitchLayout!=="idcardA4"&&e.files.length<2){t.pet.showToast("\u8BF7\u81F3\u5C11\u653E\u5165 2 \u5F20\u56FE\u7247\u540E\u518D\u62FC\u63A5\u957F\u56FE",!0);return}e.busy=!0,e.errorBanner="",e.progressPct=15,e.progressText=e.stitchLayout==="grid9"?"\u5C0F\u732B\u6B63\u5728\u5207\u5206\u4E5D\u5BAB\u683C\u2026":e.stitchLayout==="idcardA4"?"\u5C0F\u732B\u6B63\u5728\u6392\u7248\u8BC1\u4EF6\u6B63\u53CD A4\u2026":"\u5C0F\u732B\u6B63\u5728\u62FC\u63A5\u957F\u56FE\u2026",t.ui.requestRerender();try{if(e.stitchLayout==="idcardA4"){let n=Y().slice(0,2),s=n.map(a=>a.bytes.buffer),o=await P.run("idCardA4",{inputs:n,options:{withWatermark:e.idCardWithWatermark,watermarkText:e.wmText.trim()||L[0].text,watermarkStyle:e.wmStyle,watermarkTone:e.wmTone,appendDate:e.wmAppendDate,dateText:I(),limit200k:e.idCardLimit200k},wasmUrl:W()},{transfer:s});e.lastStitchOutput=o;let i=new Blob([o.bytes],{type:o.mime});if(r){let a=await R(i);t.pet.playSound("unlock"),t.pet.showToast(a?"\u8BC1\u4EF6\u6B63\u53CD A4 \u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F\uFF01":`\u5DF2\u4FDD\u5B58 ${o.filename}`),a||T(i,o.filename)}else T(i,o.filename),t.pet.playSound("unlock"),t.pet.showToast(`\u8BC1\u4EF6\u6B63\u53CD A4 \u5DF2\u4FDD\u5B58\uFF08${y(o.outputBytes)}\uFF09`)}else if(e.stitchLayout==="grid9"){let n=e.files[0],s={id:n.id,name:n.name,bytes:n.bytes.slice()},o=await P.run("grid",{input:s,options:{grid:3,fit:"cover",format:"jpeg",background:"#faf6ef"},wasmUrl:W()},{transfer:[s.bytes.buffer]});e.lastGridOutput=o;let i=await q(o.tiles.map(a=>({filename:a.filename,mime:a.mime,bytes:a.bytes})),"momoyu-grid9");t.pet.playSound("unlock"),t.pet.showToast(`\u4E5D\u5BAB\u683C 9 \u5F20\u5DF2\u6253\u5305\u4FDD\u5B58\uFF08${i.filename}\uFF09`)}else{let n=Y(),s=n.map(a=>a.bytes.buffer),o=await P.run("stitch",{inputs:n,options:{direction:e.stitchLayout==="horizontal"?"horizontal":"vertical",gap:e.stitchSpacing==="warm"?14:0,padding:e.stitchSpacing==="warm"?14:0,background:"#faf6ef",format:"jpeg"},wasmUrl:W()},{transfer:s,onProgress(a){e.progressPct=Math.min(95,Math.round(((a.done||0)+1)/((a.total||1)+1)*100)),Q()}});e.lastStitchOutput=o;let i=new Blob([o.bytes],{type:o.mime});if(r){let a=await R(i);t.pet.playSound("unlock"),a?t.pet.showToast("\u6210\u54C1\u56FE\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F\uFF0C\u76F4\u63A5\u7C98\u8D34\u53D1\u9001\uFF01"):(T(i,o.filename),t.pet.showToast(`\u5DF2\u76F4\u63A5\u4FDD\u5B58 ${o.filename}`))}else T(i,o.filename),t.pet.playSound("unlock"),t.pet.showToast(o.downscaled?"\u957F\u56FE\u5DF2\u5BFC\u51FA\uFF08\u5DF2\u81EA\u52A8\u4F18\u5316\u5C3A\u5BF8\u4FDD\u8BC1\u6E05\u6670\u4E0D\u5361\u987F\uFF09":`\u957F\u56FE\u5DF2\u4FDD\u5B58\uFF08${y(o.outputBytes)}\uFF09`)}}catch(n){e.errorBanner=n instanceof Error?n.message:String(n),t.pet.showToast(e.errorBanner,!0)}finally{e.busy=!1,e.progressText="",e.progressPct=0,t.ui.requestRerender()}}}async function ut(t,r=!1){if(!(e.busy||e.files.length===0)){e.busy=!0,e.errorBanner="",e.progressPct=10,e.progressText="\u5C0F\u732B\u6B63\u5728\u76D6\u9632\u76D7\u6C34\u5370\u2026",t.ui.requestRerender();try{let n=Y(),s=n.map(i=>i.bytes.buffer),o=await P.run("batchWatermark",{inputs:n,options:{text:e.wmText.trim()||L[0].text,style:e.wmStyle,tone:e.wmTone,appendDate:e.wmAppendDate,dateText:I(),format:"keep"},wasmUrl:W()},{transfer:s,onProgress(i){let a=Math.min(i.total||1,(i.done||0)+1),c=Math.max(1,i.total||1);e.progressPct=Math.round((i.done||0)/c*100),e.progressText=`\u5C0F\u732B\u6B63\u5728\u76D6\u7B2C ${a}/${c} \u5F20\u6C34\u5370\u2026`,Q()}});if(e.lastWatermarkOutputs=o,o.results.length>0)if(r&&o.results.length===1){let i=o.results[0],a=new Blob([i.bytes],{type:i.mime}),c=await R(a);t.pet.playSound("unlock"),c?t.pet.showToast("\u9632\u76D7\u6C34\u5370\u56FE\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F\uFF01"):(T(a,i.filename),t.pet.showToast(`\u5DF2\u4FDD\u5B58 ${i.filename}`))}else{let i=await q(o.results.map(a=>({filename:a.filename,mime:a.mime,bytes:a.bytes})),"momoyu-watermark");t.pet.playSound("unlock"),t.pet.showToast(i.mode==="zip"?`\u5DF2\u6253\u5305\u4FDD\u5B58 ${i.count} \u5F20\u9632\u76D7\u56FE\uFF08${i.filename}\uFF09`:`\u5DF2\u4FDD\u5B58\u9632\u76D7\u6C34\u5370\u56FE\uFF08${i.filename}\uFF09`)}o.errors.length>0&&(e.errorBanner=o.errors.map(i=>i.message).slice(0,2).join("\uFF1B"))}catch(n){e.errorBanner=n instanceof Error?n.message:String(n),t.pet.showToast(e.errorBanner,!0)}finally{e.busy=!1,e.progressText="",e.progressPct=0,t.ui.requestRerender()}}}function Q(){let t=document.getElementById("tbx-img-busy-label");t&&e.progressText&&(t.textContent=e.progressText);let r=document.getElementById("tbx-img-busy-fill");r&&(r.style.width=`${e.progressPct}%`)}async function Lt(t){if(!t||e.files.length===0)return;let r=t.getContext("2d");if(!r)return;if(e.stitchLayout==="idcardA4"){let s=e.files.slice(0,2),o=[];try{for(let d of s)o.push(await createImageBitmap(new Blob([d.bytes],{type:d.mime})));let i=118,a=166;t.width=i,t.height=a,r.fillStyle="#ffffff",r.fillRect(0,0,i,a);let c=Math.round(i*.68),u=Math.round(a*.34),m=o.length===1?[a*.5]:[a*.3,a*.7];for(let d=0;d<o.length;d+=1){let l=o[d],f=Math.min(c/l.width,u/l.height),x=Math.max(10,Math.round(l.width*f)),S=Math.max(10,Math.round(l.height*f));r.drawImage(l,Math.round((i-x)/2),Math.round(m[d]-S/2),x,S)}e.idCardWithWatermark&&J(r,i,a,{text:e.wmText.trim()||L[0].text,style:e.wmStyle,tone:e.wmTone,opacity:.24})}finally{for(let i of o)i.close()}return}if(e.stitchLayout==="grid9"){let s=e.files[0],o=new Blob([s.bytes],{type:s.mime}),i=await createImageBitmap(o);try{t.width=166,t.height=166,r.fillStyle="#faf6ef",r.fillRect(0,0,166,166);let c=Math.min(i.width,i.height),u=Math.floor((i.width-c)/2),m=Math.floor((i.height-c)/2);r.drawImage(i,u,m,c,c,0,0,166,166),r.strokeStyle="rgba(250, 246, 239, 0.92)",r.lineWidth=2.5;for(let d=1;d<3;d+=1){let l=Math.round(166*d/3);r.beginPath(),r.moveTo(l,0),r.lineTo(l,166),r.moveTo(0,l),r.lineTo(166,l),r.stroke()}}finally{i.close()}return}let n=[];try{for(let i of e.files.slice(0,8)){let a=await createImageBitmap(new Blob([i.bytes],{type:i.mime}));n.push(a)}if(n.length===0)return;let s=e.stitchSpacing==="warm"?5:0,o=e.stitchSpacing==="warm"?5:0;if(e.stitchLayout==="vertical"){let a=n.map(f=>Math.max(16,Math.round(f.height*140/f.width))),c=a.reduce((f,x)=>f+x,0)+s*Math.max(0,n.length-1)+o*2,u=c>168?168/c:1;t.width=Math.max(40,Math.round((140+o*2)*u)),t.height=Math.max(40,Math.round(c*u)),r.fillStyle="#faf6ef",r.fillRect(0,0,t.width,t.height);let m=Math.round(o*u),d=Math.max(10,Math.round(140*u)),l=Math.round(o*u);for(let f=0;f<n.length;f+=1){let x=Math.max(8,Math.round(a[f]*u));r.drawImage(n[f],l,m,d,x),m+=x+Math.round(s*u)}}else{let a=n.map(f=>Math.max(16,Math.round(f.width*110/f.height))),c=a.reduce((f,x)=>f+x,0)+s*Math.max(0,n.length-1)+o*2,u=c>286?286/c:1;t.width=Math.max(60,Math.round(c*u)),t.height=Math.max(40,Math.round((110+o*2)*u)),r.fillStyle="#faf6ef",r.fillRect(0,0,t.width,t.height);let m=Math.round(o*u),d=Math.max(10,Math.round(110*u)),l=Math.round(o*u);for(let f=0;f<n.length;f+=1){let x=Math.max(8,Math.round(a[f]*u));r.drawImage(n[f],m,l,x,d),m+=x+Math.round(s*u)}}}finally{for(let s of n)s.close()}}async function mt(t){if(!t||e.files.length===0)return;let r=e.files[0],n=await createImageBitmap(new Blob([r.bytes],{type:r.mime}));try{let i=Math.min(286/n.width,164/n.height,1),a=Math.max(60,Math.round(n.width*i)),c=Math.max(60,Math.round(n.height*i));t.width=a,t.height=c;let u=t.getContext("2d");if(!u)return;u.drawImage(n,0,0,a,c),J(u,a,c,{text:e.wmText.trim()||L[0].text,style:e.wmStyle,tone:e.wmTone,appendDate:e.wmAppendDate,dateText:I()})}finally{n.close()}}function Bt(){let t={compress:"\u652F\u6301 PNG / JPG / WebP \xB7 \u6279\u91CF\u62D6\u5165\uFF0C\u539F\u56FE\u7EDD\u4E0D\u5916\u4F20",convert:"\u79BB\u7EBF\u4E92\u8F6C WebP / JPG / PNG \xB7 \u652F\u6301\u900F\u660E\u5E95\u81EA\u52A8\u8865\u6696\u767D",stitch:"\u62D6\u5165\u591A\u5F20\u622A\u56FE\u62FC\u957F\u56FE\uFF0C\u6216\u653E 1 \u5F20\u7F8E\u56FE\u4E00\u952E\u5207\u4E5D\u5BAB\u683C",watermark:"\u8BC1\u4EF6\u3001\u5408\u540C\u672C\u5730\u52A0\u9632\u76D7\u659C\u89D2\u6C34\u5370\uFF0C\u539F\u56FE\u7EDD\u4E0D\u79BB\u5F00\u7535\u8111"}[e.mode];return`
    <div class="tbx-dropzone" id="tbx-img-dropzone" role="button" tabindex="0">
      ${ct}
      <div class="tbx-drop-title" id="tbx-img-drop-title">\u628A\u56FE\u7247\u62D6\u7ED9\u5C0F\u732B\uFF0C\u6216\u70B9\u8FD9\u91CC\u9009\u56FE</div>
      <div class="tbx-drop-sub">${t}</div>
    </div>`}function K(){return`
    <div class="tbx-compact-bar" id="tbx-img-compact-drop">
      <button type="button" class="tbx-compact-add" id="btn-img-add-more">+ \u518D\u52A0\u51E0\u5F20\uFF08\u5DF2\u9009 ${e.files.length} \u5F20\uFF09</button>
      <button type="button" class="tbx-compact-clear" id="btn-img-clear">\u6E05\u7A7A</button>
    </div>`}function Ut(){let t=e.compressSummary,r=new Map(((t==null?void 0:t.results)||[]).map(a=>[a.id,a])),n=e.files.map(a=>{let c=r.get(a.id),u=c?at(c.originalBytes,c.outputBytes):null,m=c?u>0?`<span class="tbx-tag-green">-${u}%</span>`:'<span class="tbx-tag-soft">\u5DF2\u662F\u6700\u5C0F</span>':'<span class="tbx-tag-soft">\u5F85\u538B\u7F29</span>',d=c?`${y(c.originalBytes)} \u2192 ${y(c.outputBytes)}`:`${y(a.size)} \xB7 ${a.width}\xD7${a.height}`;return`
        <div class="tbx-item-row">
          <img class="tbx-thumb-36" src="${a.previewUrl}" alt="" />
          <div class="tbx-item-meta">
            <div class="tbx-item-name" title="${M(a.name)}">${M(a.name)}</div>
            <div class="tbx-item-sub"><span>${d}</span>${m}</div>
          </div>
          ${c?`<button type="button" class="tbx-icon-mini" data-img-save-one="${a.id}" title="\u4FDD\u5B58\u8FD9\u5F20">\u2193</button>`:""}
          <button type="button" class="tbx-icon-mini" data-img-remove="${a.id}" title="\u79FB\u9664">\xD7</button>
        </div>`}).join(""),s="";if(t&&t.results.length>0){let a=Math.max(6,Math.min(100,t.savedPercent));if(s=`
      <div class="tbx-result-banner">
        <div class="tbx-result-top">
          <span>${e.compressPreset==="target200k"&&(!t.missedTarget||t.missedTarget.length===0)?t.results.length>=2?`\u5747 \u2264 200KB \u2713 \xB7 \u5171\u7701 ${t.savedPercent}% (${y(t.totalOriginal)} \u2192 ${y(t.totalOutput)})`:`200KB \u8FC7\u5BA1 \u2713 \xB7 ${y(t.totalOriginal)} \u2192 ${y(t.totalOutput)}`:`\u5171\u7626\u8EAB ${t.savedPercent}% \xB7 ${y(t.totalOriginal)} \u2192 ${y(t.totalOutput)}`}</span>
          <span class="tbx-tag-green">\u7ACB\u7701 ${y(t.savedBytes)}</span>
        </div>
        <div class="tbx-result-bar"><div class="tbx-result-fill" style="width:${a}%;"></div></div>
      </div>`,t.missedTarget&&t.missedTarget.length>0){let m=t.missedTarget[0];s+=`
        <div class="tbx-notice-warn">
          \u5DF2\u5C3D\u529B\u538B\u81F3 ${y(m.outputBytes)}\uFF08\u4FDD\u7559\u6587\u5B57\u6E05\u6670\uFF09\uFF0C\u53EF\u5207\u6362\u300C\u6781\u8F7B\u7626\u8EAB\u300D\u518D\u538B\u3002
        </div>`}}let o=e.files.length===1,i=!!(t&&t.results.length>0);return`
    <div class="tbx-card">
      <div class="tbx-list">${n}</div>
      <div class="tbx-chips-row">
        ${[{id:"balanced",label:"\u5747\u8861\u753B\u8D28"},{id:"target200k",label:"200KB \u8FC7\u5BA1"},{id:"high",label:"\u9AD8\u4FDD\u771F"},{id:"lite",label:"\u6781\u8F7B\u7626\u8EAB"}].map(a=>`<button type="button" class="tbx-chip ${e.compressPreset===a.id?"active":""}" data-comp-preset="${a.id}">${a.label}</button>`).join("")}
      </div>
    </div>
    ${s}
    <div class="tbx-actions-row">
      <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-img-compress-main" ${e.busy?"disabled":""}>
        ${e.busy?`<span class="tbx-progress-fill" id="tbx-img-busy-fill" style="width:${e.progressPct}%;"></span>`:""}
        <span id="tbx-img-busy-label">${e.busy?M(e.progressText||"\u5904\u7406\u4E2D\u2026"):i?o?"\u4FDD\u5B58\u56FE\u7247":`\u6253\u5305\u4FDD\u5B58\u5168\u90E8 (${t.results.length}\u5F20)`:`\u5F00\u59CB\u538B\u7F29 (${e.files.length}\u5F20)`}</span>
      </button>
      ${o?`<button type="button" class="cp-btn" id="btn-img-copy-first" ${e.busy?"disabled":""}>\u590D\u5236</button>`:`<button type="button" class="cp-btn" id="btn-img-rerun" ${e.busy?"disabled":""}>\u91CD\u538B</button>`}
    </div>`}function Pt(){let t=e.convertSummary,r=new Map(((t==null?void 0:t.results)||[]).map(i=>[i.id,i])),n=e.convertFormat.toUpperCase().replace("JPEG","JPG"),s=e.files.map(i=>{let a=Z(i.mime).toUpperCase(),c=r.get(i.id),u=c?`${y(c.originalBytes)} \u2192 ${y(c.outputBytes)}`:y(i.size);return`
        <div class="tbx-item-row">
          <img class="tbx-thumb-36" src="${i.previewUrl}" alt="" />
          <div class="tbx-item-meta">
            <div class="tbx-item-name" title="${M(i.name)}">${M(i.name)}</div>
            <div class="tbx-item-sub">
              <span class="tbx-tag-soft">${a}</span>
              <span>\u2192</span>
              <span class="tbx-tag-green">${n}</span>
              <span>${u}</span>
            </div>
          </div>
          <button type="button" class="tbx-icon-mini" data-img-remove="${i.id}" title="\u79FB\u9664">\xD7</button>
        </div>`}).join(""),o=e.files.length===1;return`
    <div class="tbx-card">
      <div class="tbx-list">${s}</div>
      <div class="tbx-chips-row">
        ${[{id:"webp",label:"WebP \u63A8\u8350"},{id:"jpeg",label:"JPG \u901A\u7528"},{id:"png",label:"PNG \u900F\u660E"}].map(i=>`<button type="button" class="tbx-chip ${e.convertFormat===i.id?"active":""}" data-conv-fmt="${i.id}">${i.label}</button>`).join("")}
      </div>
      ${e.convertFormat==="jpeg"?'<div class="tbx-hint-line">\u900F\u660E\u80CC\u666F\u56FE\u8F6C\u4E3A JPG \u65F6\uFF0C\u4F1A\u81EA\u52A8\u7528\u5E72\u51C0\u7EAF\u767D\u94FA\u5E95\u3002</div>':""}
    </div>
    <div class="tbx-actions-row">
      <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-img-convert-main" ${e.busy?"disabled":""}>
        ${e.busy?`<span class="tbx-progress-fill" id="tbx-img-busy-fill" style="width:${e.progressPct}%;"></span>`:""}
        <span id="tbx-img-busy-label">${e.busy?M(e.progressText||"\u8F6C\u6362\u4E2D\u2026"):`\u4E00\u952E\u8F6C\u6362\u5E76\u4FDD\u5B58 (${e.files.length}\u5F20)`}</span>
      </button>
      ${o?`<button type="button" class="cp-btn" id="btn-img-copy-convert" ${e.busy?"disabled":""}>\u590D\u5236</button>`:""}
    </div>`}function _t(){let t=e.stitchLayout==="grid9",r=e.stitchLayout==="idcardA4",n=e.files.map((s,o)=>`
      <div class="tbx-order-chip">
        <img src="${s.previewUrl}" alt="" />
        <div class="tbx-order-acts">
          <button type="button" data-stitch-move="${o}:-1" title="\u524D\u79FB">\u2190</button>
          <button type="button" data-stitch-move="${o}:1" title="\u540E\u79FB">\u2192</button>
          <button type="button" data-img-remove="${s.id}" title="\u79FB\u9664">\xD7</button>
        </div>
      </div>`).join("");return`
    <div class="tbx-card">
      <div class="tbx-preview-box">
        <canvas class="tbx-preview-canvas" id="tbx-stitch-preview"></canvas>
      </div>
      ${e.files.length>1&&!t?`<div class="tbx-order-strip">${n}</div>`:""}
      <div class="tbx-chips-row">
        ${[{id:"vertical",label:"\u7AD6\u5411\u957F\u56FE"},{id:"horizontal",label:"\u6A2A\u5411\u62FC\u63A5"},{id:"grid9",label:"\u4E5D\u5BAB\u683C"},{id:"idcardA4",label:"\u8BC1\u4EF6\u6B63\u53CDA4"}].map(s=>`<button type="button" class="tbx-chip ${e.stitchLayout===s.id?"active":""}" data-stitch-layout="${s.id}">${s.label}</button>`).join("")}
      </div>
      ${r?`<div class="tbx-chips-row">
              <button type="button" class="tbx-chip ${e.idCardWithWatermark?"active":""}" id="btn-idcard-wm">\u987A\u624B\u5957\u4E0D\u906E\u5B57\u6C34\u5370</button>
              <button type="button" class="tbx-chip ${e.idCardLimit200k?"active":""}" id="btn-idcard-200k">\u987A\u624B\u538B\u8FDB 200KB</button>
            </div>`:t?'<div class="tbx-hint-line">\u9ED8\u8BA4\u53D6\u9996\u5F20\u5C45\u4E2D\u5207\u4E3A 3\xD73 \u5171 9 \u5F20\u6B63\u65B9\u5F62\u7F8E\u56FE\uFF0C\u4E00\u952E\u6253\u5305\u4FDD\u5B58\u3002</div>':`<div class="tbx-chips-row">
                <button type="button" class="tbx-chip ${e.stitchSpacing==="none"?"active":""}" data-stitch-gap="none">\u65E0\u95F4\u8DDD</button>
                <button type="button" class="tbx-chip ${e.stitchSpacing==="warm"?"active":""}" data-stitch-gap="warm">\u6696\u767D\u7559\u767D</button>
              </div>`}
    </div>
    <div class="tbx-actions-row">
      <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-img-stitch-export" ${e.busy?"disabled":""}>
        ${e.busy?`<span class="tbx-progress-fill" id="tbx-img-busy-fill" style="width:${e.progressPct}%;"></span>`:""}
        <span id="tbx-img-busy-label">${e.busy?M(e.progressText||"\u5904\u7406\u4E2D\u2026"):t?"\u5BFC\u51FA\u4E5D\u5BAB\u683C (9\u5F20)":r?"\u5BFC\u51FA\u8BC1\u4EF6\u6B63\u53CD A4":"\u5BFC\u51FA\u6210\u54C1\u56FE"}</span>
      </button>
      ${t?"":`<button type="button" class="cp-btn" id="btn-img-stitch-copy" ${e.busy?"disabled":""}>\u590D\u5236\u56FE\u7247</button>`}
    </div>`}function At(){let t=e.files.length===1;return`
    <div class="tbx-card">
      <div class="tbx-wm-preview-wrap">
        <canvas id="tbx-wm-preview"></canvas>
      </div>
      <div class="tbx-chips-row">
        ${L.slice(0,3).map(r=>`<button type="button" class="tbx-chip ${e.wmPresetId===r.id?"active":""}" data-wm-preset="${r.id}">${r.label}</button>`).join("")}
      </div>
      <input type="text" class="tbx-input" id="inp-img-wm-text" maxlength="48" value="${M(e.wmText)}" placeholder="\u8F93\u5165\u81EA\u5B9A\u4E49\u9632\u76D7\u6C34\u5370\u6587\u6848" />
      <div class="tbx-chips-row">
        <button type="button" class="tbx-chip ${e.wmStyle==="tiled"?"active":""}" data-wm-style="tiled">\u8F7B\u659C\u94FA</button>
        <button type="button" class="tbx-chip ${e.wmStyle==="stamp"?"active":""}" data-wm-style="stamp">\u5C45\u4E2D\u5370\u7AE0</button>
        <span class="tbx-chip-sep" aria-hidden="true"></span>
        <button type="button" class="tbx-chip ${e.wmTone==="gray"?"active":""}" data-wm-tone="gray">\u6D45\u7070</button>
        <button type="button" class="tbx-chip ${e.wmTone==="light"?"active":""}" data-wm-tone="light">\u6696\u767D</button>
        <span class="tbx-chip-sep" aria-hidden="true"></span>
        <button type="button" class="tbx-chip ${e.wmAppendDate?"active":""}" id="btn-wm-date">\u5E26\u65E5\u671F</button>
      </div>
    </div>
    <div class="tbx-actions-row">
      <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-img-wm-save" ${e.busy?"disabled":""}>
        ${e.busy?`<span class="tbx-progress-fill" id="tbx-img-busy-fill" style="width:${e.progressPct}%;"></span>`:""}
        <span id="tbx-img-busy-label">${e.busy?M(e.progressText||"\u5904\u7406\u4E2D\u2026"):t?"\u4FDD\u5B58\u9632\u76D7\u56FE":`\u4FDD\u5B58\u9632\u76D7\u56FE (${e.files.length}\u5F20)`}</span>
      </button>
      ${t?`<button type="button" class="cp-btn" id="btn-img-wm-copy" ${e.busy?"disabled":""}>\u590D\u5236\u56FE\u7247</button>`:""}
    </div>`}function bt(t,r){t&&(t.addEventListener("dragenter",n=>{n.preventDefault(),t.classList.add("dragover");let s=t.querySelector("#tbx-img-drop-title");s&&(s.textContent="\u677E\u624B\u4EA4\u7ED9\u5C0F\u732B\u5904\u7406")}),t.addEventListener("dragover",n=>{n.preventDefault(),n.dataTransfer&&(n.dataTransfer.dropEffect="copy"),t.classList.add("dragover")}),t.addEventListener("dragleave",n=>{if(n.currentTarget===n.target||!t.contains(n.relatedTarget)){t.classList.remove("dragover");let s=t.querySelector("#tbx-img-drop-title");s&&(s.textContent="\u628A\u56FE\u7247\u62D6\u7ED9\u5C0F\u732B\uFF0C\u6216\u70B9\u8FD9\u91CC\u9009\u56FE")}}),t.addEventListener("drop",n=>{var o,i;n.preventDefault(),t.classList.remove("dragover");let s=t.querySelector("#tbx-img-drop-title");s&&(s.textContent="\u628A\u56FE\u7247\u62D6\u7ED9\u5C0F\u732B\uFF0C\u6216\u70B9\u8FD9\u91CC\u9009\u56FE"),(i=(o=n.dataTransfer)==null?void 0:o.files)!=null&&i.length&&V(n.dataTransfer.files,r)}))}var zt={id:"cat-image-studio",version:"1.0.0",renderView(t,r){var m,d,l,f,x,S,g,v,E,k,C,_,j,A,tt,et,rt;dt(),N(),G(),U=()=>{if(!document.body.contains(t)){G();return}Tt()},window.addEventListener("online",U),window.addEventListener("offline",U),O=p=>{var h;if(!document.body.contains(t)){N();return}let b=(h=p.clipboardData)==null?void 0:h.files;if(b&&b.length>0){let w=Array.from(b).filter($=>$.type.startsWith("image/"));w.length>0&&(p.preventDefault(),V(w,r))}},window.addEventListener("paste",O);let n=e.files.length>0,s="";n?e.mode==="compress"?s=K()+Ut():e.mode==="convert"?s=K()+Pt():e.mode==="stitch"?s=K()+_t():s=K()+At():s=Bt(),t.innerHTML=`
      <div class="tbx-root" data-plugin-view="cat-image-studio">
        <div class="cp-room-bar">
          <button type="button" class="cp-back-btn" id="btn-img-back">\u2039 \u767E\u5B9D\u7BB1</button>
          <button type="button" class="tbx-trust-badge" id="btn-img-trust" title="\u6240\u6709\u56FE\u7247\u4EC5\u5728\u4F60\u7684\u7535\u8111\u672C\u5730\u5904\u7406\uFF0C\u65AD\u7F51\u4E5F\u80FD\u7528\uFF0C\u7EDD\u4E0D\u4E0A\u4F20\u670D\u52A1\u5668">
            ${st}<span id="tbx-img-trust-text">${gt()?"\u5DF2\u65AD\u7F51 \xB7 \u7167\u5E38\u53EF\u7528":"\u7EAF\u672C\u5730 \xB7 \u96F6\u4E0A\u4F20"}</span>
          </button>
        </div>

        <div class="tbx-mode-bar" role="tablist">
          ${[{id:"compress",label:"\u538B\u56FE"},{id:"convert",label:"\u8F6C\u683C\u5F0F"},{id:"stitch",label:"\u62FC\u957F\u56FE"},{id:"watermark",label:"\u52A0\u6C34\u5370"}].map(p=>`<button type="button" role="tab" aria-selected="${e.mode===p.id}" class="tbx-mode-btn ${e.mode===p.id?"active":""}" data-img-mode="${p.id}">${p.label}</button>`).join("")}
        </div>

        ${e.errorBanner?`<div class="tbx-notice-err">${M(e.errorBanner)}</div>`:""}
        ${s}
        <input type="file" id="inp-img-file" accept="image/png,image/jpeg,image/webp,image/bmp,image/gif" multiple style="display:none;" />
      </div>`;let o=t.querySelector("#inp-img-file"),i=()=>{D(!0),o==null||o.click()};o==null||o.addEventListener("change",p=>{var h;let b=(h=p.target)==null?void 0:h.files;b&&b.length>0&&V(b,r),p.target&&(p.target.value="")}),(m=t.querySelector("#btn-img-back"))==null||m.addEventListener("click",()=>{N(),G(),H(!0),D(!1),r.ui.goBackToToolbox()}),(d=t.querySelector("#btn-img-trust"))==null||d.addEventListener("click",()=>{r.pet.showToast("\u6240\u6709\u56FE\u7247\u4EC5\u5728\u4F60\u7684\u7535\u8111\u672C\u5730\u5904\u7406\uFF0C\u65AD\u7F51\u4E5F\u80FD\u7528\uFF0C\u7EDD\u4E0D\u4E0A\u4F20\u670D\u52A1\u5668")}),t.querySelectorAll("[data-img-mode]").forEach(p=>{p.addEventListener("click",()=>{let b=p.getAttribute("data-img-mode");!b||b===e.mode||(e.mode=b,e.errorBanner="",r.pet.playSound("boop"),r.ui.requestRerender())})});let a=t.querySelector("#tbx-img-dropzone");a&&(a.addEventListener("click",i),a.addEventListener("keydown",p=>{(p.key==="Enter"||p.key===" ")&&(p.preventDefault(),i())}),bt(a,r));let c=t.querySelector("#tbx-img-compact-drop");c&&bt(c,r),(l=t.querySelector("#btn-img-add-more"))==null||l.addEventListener("click",i),(f=t.querySelector("#btn-img-clear"))==null||f.addEventListener("click",()=>{H(!0),r.ui.requestRerender()}),t.querySelectorAll("[data-img-remove]").forEach(p=>{p.addEventListener("click",()=>{let b=p.getAttribute("data-img-remove"),h=e.files.findIndex(w=>w.id===b);if(h>=0){let[w]=e.files.splice(h,1);w.previewUrl&&URL.revokeObjectURL(w.previewUrl),X(),e.files.length===0&&P.dispose(),r.ui.requestRerender()}})}),t.querySelectorAll("[data-img-save-one]").forEach(p=>{p.addEventListener("click",()=>{var w,$;let b=p.getAttribute("data-img-save-one"),h=($=(w=e.compressSummary)==null?void 0:w.results)==null?void 0:$.find(z=>z.id===b);h&&(T(new Blob([h.bytes],{type:h.mime}),h.filename),r.pet.playSound("unlock"),r.pet.showToast(`\u5DF2\u4FDD\u5B58 ${h.filename}`))})}),t.querySelectorAll("[data-comp-preset]").forEach(p=>{p.addEventListener("click",()=>{let b=p.getAttribute("data-comp-preset");b&&(e.compressPreset=b,e.compressSummary=null,r.pet.playSound("boop"),B(r,"compress",!1))})}),(x=t.querySelector("#btn-img-compress-main"))==null||x.addEventListener("click",async()=>{if(e.compressSummary&&e.compressSummary.results.length>0){let p=await q(e.compressSummary.results.map(b=>({filename:b.filename,mime:b.mime,bytes:b.bytes})),"momoyu-compressed");r.pet.playSound("unlock"),r.pet.showToast(p.mode==="zip"?`\u5DF2\u6253\u5305\u4FDD\u5B58 ${p.count} \u5F20\u56FE\u7247\uFF08${p.filename}\uFF09`:`\u5DF2\u4FDD\u5B58 ${p.filename}`)}else B(r,"compress",!0)}),(S=t.querySelector("#btn-img-rerun"))==null||S.addEventListener("click",()=>{e.compressSummary=null,B(r,"compress",!1)}),(g=t.querySelector("#btn-img-copy-first"))==null||g.addEventListener("click",async()=>{var h,w,$,z;(w=(h=e.compressSummary)==null?void 0:h.results)!=null&&w.length||await B(r,"compress",!1);let p=(z=($=e.compressSummary)==null?void 0:$.results)==null?void 0:z[0];if(!p)return;let b=await R(new Blob([p.bytes],{type:p.mime}));r.pet.playSound("unlock"),r.pet.showToast(b?"\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F\uFF0C\u76F4\u63A5\u7C98\u8D34\u53D1\u9001\uFF01":"\u5DF2\u4E3A\u4F60\u89E6\u53D1\u76F4\u63A5\u4FDD\u5B58",!b),b||T(new Blob([p.bytes],{type:p.mime}),p.filename)}),t.querySelectorAll("[data-conv-fmt]").forEach(p=>{p.addEventListener("click",()=>{e.convertFormat=p.getAttribute("data-conv-fmt")||"webp",e.convertSummary=null,r.pet.playSound("boop"),r.ui.requestRerender()})}),(v=t.querySelector("#btn-img-convert-main"))==null||v.addEventListener("click",()=>{B(r,"convert",!0)}),(E=t.querySelector("#btn-img-copy-convert"))==null||E.addEventListener("click",async()=>{var h,w;await B(r,"convert",!1);let p=(w=(h=e.convertSummary)==null?void 0:h.results)==null?void 0:w[0];if(!p)return;let b=await R(new Blob([p.bytes],{type:p.mime}));r.pet.playSound("unlock"),r.pet.showToast(b?"\u8F6C\u6362\u7ED3\u679C\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F\uFF01":"\u5F53\u524D\u683C\u5F0F\u5DF2\u6539\u4E3A\u76F4\u63A5\u4FDD\u5B58"),b||T(new Blob([p.bytes],{type:p.mime}),p.filename)}),t.querySelectorAll("[data-stitch-layout]").forEach(p=>{p.addEventListener("click",()=>{e.stitchLayout=p.getAttribute("data-stitch-layout")||"vertical",r.pet.playSound("boop"),r.ui.requestRerender()})}),t.querySelectorAll("[data-stitch-gap]").forEach(p=>{p.addEventListener("click",()=>{e.stitchSpacing=p.getAttribute("data-stitch-gap")||"none",r.ui.requestRerender()})}),(k=t.querySelector("#btn-idcard-wm"))==null||k.addEventListener("click",()=>{e.idCardWithWatermark=!e.idCardWithWatermark,r.ui.requestRerender()}),(C=t.querySelector("#btn-idcard-200k"))==null||C.addEventListener("click",()=>{e.idCardLimit200k=!e.idCardLimit200k,r.ui.requestRerender()}),t.querySelectorAll("[data-stitch-move]").forEach(p=>{p.addEventListener("click",()=>{let[b,h]=(p.getAttribute("data-stitch-move")||"").split(":"),w=Number(b),$=w+Number(h);if(w>=0&&$>=0&&$<e.files.length){let z=e.files[w];e.files[w]=e.files[$],e.files[$]=z,r.ui.requestRerender()}})}),(_=t.querySelector("#btn-img-stitch-export"))==null||_.addEventListener("click",()=>{pt(r,!1)}),(j=t.querySelector("#btn-img-stitch-copy"))==null||j.addEventListener("click",()=>{pt(r,!0)});let u=t.querySelector("#tbx-wm-preview");if(t.querySelectorAll("[data-wm-preset]").forEach(p=>{p.addEventListener("click",()=>{let b=p.getAttribute("data-wm-preset"),h=L.find(w=>w.id===b);h&&(e.wmPresetId=h.id,e.wmText=h.text,r.pet.playSound("boop"),r.ui.requestRerender())})}),(A=t.querySelector("#inp-img-wm-text"))==null||A.addEventListener("input",p=>{var b;e.wmText=String(((b=p.target)==null?void 0:b.value)||""),e.wmPresetId="",u&&mt(u)}),t.querySelectorAll("[data-wm-style]").forEach(p=>{p.addEventListener("click",()=>{e.wmStyle=p.getAttribute("data-wm-style")||"tiled",r.ui.requestRerender()})}),t.querySelectorAll("[data-wm-tone]").forEach(p=>{p.addEventListener("click",()=>{e.wmTone=p.getAttribute("data-wm-tone")||"gray",r.ui.requestRerender()})}),(tt=t.querySelector("#btn-wm-date"))==null||tt.addEventListener("click",()=>{e.wmAppendDate=!e.wmAppendDate,r.ui.requestRerender()}),(et=t.querySelector("#btn-img-wm-save"))==null||et.addEventListener("click",()=>{ut(r,!1)}),(rt=t.querySelector("#btn-img-wm-copy"))==null||rt.addEventListener("click",()=>{ut(r,!0)}),n&&e.mode==="stitch"){let p=t.querySelector("#tbx-stitch-preview");p&&Lt(p)}n&&e.mode==="watermark"&&u&&mt(u)},async onDropFiles(t,r,n){!t||t.length===0||(r==="watermark"?e.mode="watermark":r==="idcardA4"?(e.mode="stitch",e.stitchLayout="idcardA4"):(e.mode="compress",e.compressPreset="target200k"),H(!1),await V(t,n),r==="target200k"&&e.files.length>0&&await B(n,"compress",!1))},async onDisable(){N(),G(),H(!0),D(!1)}},Ht=zt;export{Ht as default};
