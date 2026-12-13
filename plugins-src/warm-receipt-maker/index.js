var F=[{id:"cream",label:"\u5976\u6CB9\u6696\u7EB8",bg:"#EAE1D3",swatch:"#EAE1D3",isDark:!1},{id:"walnut",label:"\u6DF1\u80E1\u6843\u6728",bg:"#241E1A",swatch:"#241E1A",isDark:!0},{id:"matcha",label:"\u62B9\u8336\u4E9A\u9EBB",bg:"#DDE4D9",swatch:"#DDE4D9",isDark:!1}],re=[{id:"workday",label:"\u6478\u9C7C\u5C0F\u7968",badge:"\u5DE5\u4F4D\u60C5\u7EEA"},{id:"adoption",label:"\u5BA0\u7269\u9886\u517B\u8BC1",badge:"\u840C\u5BA0\u6863\u6848"},{id:"commission",label:"\u7EA6\u7A3F\u7ED3\u5355",badge:"\u81EA\u52A8\u6C42\u548C"},{id:"memory",label:"\u7EAA\u5FF5\u5B58\u6839",badge:"\u65F6\u5149\u73CD\u85CF"}];function q(e){return String(Math.max(0,Math.floor(Number(e)||0))).padStart(2,"0")}function ve(e=new Date){return`${e.getFullYear()}-${q(e.getMonth()+1)}-${q(e.getDate())} ${q(e.getHours())}:${q(e.getMinutes())}`}function ye(e=new Date,t=1){return`MOMOYU-${e.getFullYear()}${q(e.getMonth()+1)}${q(e.getDate())}-${String(t).padStart(3,"0")}`}function Y(e,t=new Date){let r=ve(t),a=ye(t,1);return e==="adoption"?{templateId:"adoption",backdropId:"walnut",tilted:!0,shopName:"\u5C0F\u732B\u5C45\u59D4\u4F1A\u9886\u517B\u51ED\u8BC1",dateTime:r,serialNo:a,sumMode:"status",items:[{name:"\u732B\u54AA\u5927\u540D",valueText:"\u5E03\u4E01\uFF08\u5E03\u5076\u732B\uFF09",amount:0,qty:1},{name:"\u6BDB\u8272\u7279\u5F81",valueText:"\u51B0\u84DD\u751C\u7738 \xB7 \u5976\u6CB9\u624B\u5957",amount:0,qty:1},{name:"\u62FF\u624B\u7EDD\u6280",valueText:"\u51C6\u70B9\u50AC\u4E0B\u73ED \xB7 \u547C\u565C\u89E3\u538B",amount:0,qty:1},{name:"\u767B\u8BB0\u94F2\u5C4E\u5B98",valueText:"\u6797\u5C0F\u74DC",amount:0,qty:1}],totalLabel:"\u51ED\u8BC1\u72B6\u6001",totalCustomValue:"\u7EC8\u8EAB\u6709\u6548",stampText:"\u6C38\u4E45\u94F2\u5C4E\u5B98",footerNote:"\u9886\u517B\u5373\u627F\u8BFA\uFF0C\u6BCF\u5929\u8BB0\u5F97\u591A\u6478\u4E24\u4E0B\u5C0F\u732B\u5934",qrText:"https://lingjidan.cn/tools/receipt",petPhotoUrl:"",petPhotoStyle:"polaroid"}:e==="commission"?{templateId:"commission",backdropId:"cream",tilted:!0,shopName:"\u6696\u7EB8\u624B\u4F5C\u7ED3\u5355\u660E\u7EC6",dateTime:r,serialNo:a,sumMode:"currency",items:[{name:"\u5355\u4E3B\uFF1A\u9752\u67DA\u5B50 \xB7 Q\u7248\u53CC\u4EBA\u5934\u50CF",valueText:"",amount:168,qty:1},{name:"\u5C0F\u732B\u6000\u62B1\u914D\u9970\u52A0\u7ED8",valueText:"",amount:42,qty:1},{name:"\u65E0\u6C34\u5370\u9AD8\u6E05\u539F\u56FE\u4E0E\u7CBE\u4FEE",valueText:"",amount:30,qty:1},{name:"\u5468\u672B\u52A0\u6025\u6392\u5355\uFF08\u5DF2\u4EA4\u4ED8\uFF09",valueText:"",amount:20,qty:1}],totalLabel:"\u7ED3\u5355\u5408\u8BA1",totalCustomValue:"",stampText:"\u7A3F\u4EF6\u5DF2\u7ED3\u6E05",footerNote:"\u611F\u8C22\u7EA6\u7A3F\u4E0E\u4FE1\u4EFB\uFF0C\u795D\u65B0\u5934\u50CF\u6BCF\u5929\u90FD\u6709\u597D\u5FC3\u60C5",qrText:"https://lingjidan.cn/tools/receipt",petPhotoUrl:"",petPhotoStyle:"polaroid"}:e==="memory"?{templateId:"memory",backdropId:"matcha",tilted:!0,shopName:"\u65F6\u5149\u6536\u94F6\u53F0 \xB7 \u7EAA\u5FF5\u5B58\u6839",dateTime:r,serialNo:a,sumMode:"count",items:[{name:"\u68A7\u6850\u8857\u89D2\u624B\u51B2\u62FF\u94C1",valueText:"2 \u676F",amount:1,qty:1},{name:"\u5348\u540E\u8001\u7535\u5F71\u573A\u6B21",valueText:"\u7B2C 6 \u6392",amount:1,qty:1},{name:"\u665A\u98CE\u6563\u6B65\u4E09\u516C\u91CC",valueText:"1 \u8D9F",amount:1,qty:1},{name:"\u987A\u8DEF\u64B8\u5230\u80D6\u6A58\u732B",valueText:"1 \u53EA",amount:1,qty:1}],totalLabel:"\u73CD\u85CF\u5C0F\u4E8B",totalCustomValue:"",stampText:"\u73CD\u85CF\u6709\u6548",footerNote:"\u628A\u5E73\u51E1\u53C8\u53D1\u5149\u7684\u4E00\u5929\uFF0C\u6495\u4E0B\u6765\u5939\u8FDB\u624B\u8D26\u672C",qrText:"https://lingjidan.cn/tools/receipt",petPhotoUrl:"",petPhotoStyle:"polaroid"}:{templateId:"workday",backdropId:"cream",tilted:!0,shopName:"\u6478\u6478\u9C7C\u5DE5\u4F4D\u4FBF\u5229\u5E97",dateTime:r,serialNo:a,sumMode:"mood",items:[{name:"\u5E26\u85AA\u559D\u6E29\u6C34\u7EED\u547D",valueText:"+25%",amount:25,qty:1},{name:"\u6539\u5B8C\u7B2C 3 \u7248\u65B9\u6848",valueText:"+30%",amount:30,qty:1},{name:"\u6DF1\u547C\u5438\u5FCD\u4F4F\u6CA1\u53D1\u706B",valueText:"+25%",amount:25,qty:1},{name:"\u684C\u9762\u5C0F\u732B\u966A\u6572\u952E\u76D8",valueText:"+20%",amount:20,qty:1}],totalLabel:"\u4ECA\u65E5\u56DE\u8840\u5408\u8BA1",totalCustomValue:"",stampText:"\u51C6\u4E88\u4E0B\u73ED",footerNote:"\u4ECA\u5929\u4E5F\u8F9B\u82E6\u6491\u4F4F\u5566\uFF0C\u5230\u70B9\u5408\u76D6\u53BB\u5439\u665A\u98CE\u5427",qrText:"https://lingjidan.cn/tools/receipt",petPhotoUrl:"",petPhotoStyle:"polaroid"}}function V(e){let t=Array.isArray(e==null?void 0:e.items)?e.items:[],r=(e==null?void 0:e.sumMode)||"mood";if(r==="currency"){let s=0,p=t.map(o=>{let n=Math.max(1,Math.round(Number(o.qty)||1)),l=Math.max(0,Number(o.amount)||0),d=Math.round(l*n*100)/100;return s+=d,{name:String(o.name||"").trim()||"\u54C1\u9879",rightText:n>1?`\xD7${n}  \xA5${H(d)}`:`\xA5${H(d)}`,numericValue:d}});return s=Math.round(s*100)/100,{mode:r,items:p,totalLabel:e.totalLabel||"\u7ED3\u5355\u5408\u8BA1",totalDisplay:`\xA5${H(s)}`,numericSum:s}}if(r==="mood"){let s=0,p=t.map(n=>{let l=Se(n.valueText),d=l!==null?l:Number(n.amount)||0;s+=d;let w=String(n.valueText||"").trim()||`${d>=0?"+":""}${d}%`;return{name:String(n.name||"").trim()||"\u6478\u9C7C\u77AC\u95F4",rightText:w,numericValue:d}}),o=Math.round(s);return{mode:r,items:p,totalLabel:e.totalLabel||"\u4ECA\u65E5\u56DE\u8840\u5408\u8BA1",totalDisplay:`${o>=0?"+":""}${o}%`,numericSum:o}}if(r==="count"){let s=t.map(p=>({name:String(p.name||"").trim()||"\u7EAA\u5FF5\u5C0F\u4E8B",rightText:String(p.valueText||"1 \u4EF6").trim(),numericValue:1}));return{mode:r,items:s,totalLabel:e.totalLabel||"\u73CD\u85CF\u5C0F\u4E8B",totalDisplay:`\u5171 ${s.length} \u9879`,numericSum:s.length}}let a=t.map(s=>({name:String(s.name||"").trim()||"\u9879\u76EE",rightText:String(s.valueText||"").trim()||"\u2014",numericValue:0}));return{mode:"status",items:a,totalLabel:e.totalLabel||"\u51ED\u8BC1\u72B6\u6001",totalDisplay:String(e.totalCustomValue||"\u7EC8\u8EAB\u6709\u6548").trim(),numericSum:a.length}}function Se(e){let t=/([+-]?\d+(?:\.\d+)?)/.exec(String(e||""));return t?Number(t[1]):null}function H(e){let t=Number(e||0).toFixed(2);return t.endsWith(".00")?t.slice(0,-3):t}var X=[{version:1,totalData:16,ecPerBlock:10,groups:[{count:1,dataCodewords:16}],alignments:[]},{version:2,totalData:28,ecPerBlock:16,groups:[{count:1,dataCodewords:28}],alignments:[6,18]},{version:3,totalData:44,ecPerBlock:26,groups:[{count:1,dataCodewords:44}],alignments:[6,22]},{version:4,totalData:64,ecPerBlock:18,groups:[{count:2,dataCodewords:32}],alignments:[6,26]},{version:5,totalData:86,ecPerBlock:24,groups:[{count:2,dataCodewords:43}],alignments:[6,30]},{version:6,totalData:108,ecPerBlock:16,groups:[{count:4,dataCodewords:27}],alignments:[6,34]},{version:7,totalData:124,ecPerBlock:18,groups:[{count:4,dataCodewords:31}],alignments:[6,22,38]},{version:8,totalData:154,ecPerBlock:22,groups:[{count:2,dataCodewords:38},{count:2,dataCodewords:39}],alignments:[6,24,42]},{version:9,totalData:182,ecPerBlock:22,groups:[{count:3,dataCodewords:36},{count:2,dataCodewords:37}],alignments:[6,26,46]},{version:10,totalData:216,ecPerBlock:26,groups:[{count:4,dataCodewords:43},{count:1,dataCodewords:44}],alignments:[6,28,50]}],L=new Uint8Array(512),Q=new Uint8Array(256);(()=>{let e=1;for(let t=0;t<255;t+=1)L[t]=e,Q[e]=t,e<<=1,e&256&&(e^=285);for(let t=255;t<512;t+=1)L[t]=L[t-255]})();function ae(e,t){return e===0||t===0?0:L[Q[e]+Q[t]]}function Te(e){let t=new Uint8Array([1]);for(let r=0;r<e;r+=1){let a=new Uint8Array(t.length+1),s=L[r];for(let p=0;p<t.length;p+=1)a[p]^=t[p],a[p+1]^=ae(t[p],s);t=a}return t}function ke(e,t){let r=Te(t),a=new Uint8Array(t);for(let s=0;s<e.length;s+=1){let p=e[s]^a[0];if(a.copyWithin(0,1),a[t-1]=0,p!==0)for(let o=0;o<t;o+=1)a[o]^=ae(r[o+1],p)}return a}function Pe(e){let t=0|e&7,r=t<<10;for(let a=14;a>=10;a-=1)r&1<<a&&(r^=1335<<a-10);return(t<<10|r)^21522}function xe(e){let t=e<<12;for(let r=17;r>=12;r-=1)t&1<<r&&(t^=7973<<r-12);return e<<12|t}function Ce(e){for(let t of X)if(4+(t.version<=9?8:16)+e*8<=t.totalData*8)return t;return X[X.length-1]}function Ee(e,t){let r=[],a=(c,m)=>{for(let i=m-1;i>=0;i-=1)r.push(c>>>i&1)},s=t.version<=9?8:16,p=Math.floor((t.totalData*8-4-s)/8),o=e.length>p?e.subarray(0,p):e;a(4,4),a(o.length,s);for(let c=0;c<o.length;c+=1)a(o[c],8);let n=t.totalData*8,l=Math.min(4,n-r.length);for(let c=0;c<l;c+=1)r.push(0);for(;r.length%8!==0;)r.push(0);let d=new Uint8Array(t.totalData),w=r.length/8;for(let c=0;c<w;c+=1){let m=0;for(let i=0;i<8;i+=1)m=m<<1|r[c*8+i];d[c]=m}let y=[236,17];for(let c=w,m=0;c<t.totalData;c+=1,m+=1)d[c]=y[m&1];let h=[],S=[],k=0;for(let c of t.groups)for(let m=0;m<c.count;m+=1){let i=d.subarray(k,k+c.dataCodewords);h.push(i),S.push(ke(i,t.ecPerBlock)),k+=c.dataCodewords}let f=[],b=Math.max(...h.map(c=>c.length));for(let c=0;c<b;c+=1)for(let m of h)c<m.length&&f.push(m[c]);for(let c=0;c<t.ecPerBlock;c+=1)for(let m of S)f.push(m[c]);return new Uint8Array(f)}function Me(e,t,r){switch(e){case 0:return(t+r)%2===0;case 1:return t%2===0;case 2:return r%3===0;case 3:return(t+r)%3===0;case 4:return(Math.floor(t/2)+Math.floor(r/3))%2===0;case 5:return t*r%2+t*r%3===0;case 6:return(t*r%2+t*r%3)%2===0;default:return((t+r)%2+t*r%3)%2===0}}function De(e){let t=e.length,r=0;for(let n=0;n<t;n+=1){let l=1;for(let d=1;d<t;d+=1)e[n][d]===e[n][d-1]?(l+=1,l===5?r+=3:l>5&&(r+=1)):l=1}for(let n=0;n<t;n+=1){let l=1;for(let d=1;d<t;d+=1)e[d][n]===e[d-1][n]?(l+=1,l===5?r+=3:l>5&&(r+=1)):l=1}for(let n=0;n<t-1;n+=1)for(let l=0;l<t-1;l+=1){let d=e[n][l];d===e[n][l+1]&&d===e[n+1][l]&&d===e[n+1][l+1]&&(r+=3)}let a=(n,l)=>n(l)&&!n(l+1)&&n(l+2)&&n(l+3)&&n(l+4)&&!n(l+5)&&n(l+6)&&!n(l+7)&&!n(l+8)&&!n(l+9)&&!n(l+10),s=(n,l)=>!n(l)&&!n(l+1)&&!n(l+2)&&!n(l+3)&&n(l+4)&&!n(l+5)&&n(l+6)&&n(l+7)&&n(l+8)&&!n(l+9)&&n(l+10);for(let n=0;n<t;n+=1){let l=d=>e[n][d];for(let d=0;d<=t-11;d+=1)(a(l,d)||s(l,d))&&(r+=40)}for(let n=0;n<t;n+=1){let l=d=>e[d][n];for(let d=0;d<=t-11;d+=1)(a(l,d)||s(l,d))&&(r+=40)}let p=0;for(let n=0;n<t;n+=1)for(let l=0;l<t;l+=1)e[n][l]&&(p+=1);let o=p*100/(t*t);return r+=Math.floor(Math.abs(o-50)/5)*10,r}function $e(e){let t=new TextEncoder().encode(e||"https://lingjidan.cn/"),r=Ce(t.length),a=17+r.version*4,s=Ee(t,r),p=Array.from({length:a},()=>Array(a).fill(!1)),o=Array.from({length:a},()=>Array(a).fill(!1)),n=(f,b,c)=>{f<0||b<0||f>=a||b>=a||(p[f][b]=!0,o[f][b]=c)},l=(f,b)=>{for(let c=-1;c<=7;c+=1)for(let m=-1;m<=7;m+=1){let i=f+c,u=b+m;if(i<0||u<0||i>=a||u>=a)continue;let T=c>=0&&c<=6&&m>=0&&m<=6&&(c===0||c===6||m===0||m===6||c>=2&&c<=4&&m>=2&&m<=4);n(i,u,T)}};l(0,0),l(0,a-7),l(a-7,0);for(let f=8;f<a-8;f+=1)n(6,f,f%2===0),n(f,6,f%2===0);let d=r.alignments;for(let f=0;f<d.length;f+=1)for(let b=0;b<d.length;b+=1){let c=d[f],m=d[b];if(!(f===0&&b===0||f===0&&b===d.length-1||f===d.length-1&&b===0))for(let i=-2;i<=2;i+=1)for(let u=-2;u<=2;u+=1){let v=Math.max(Math.abs(i),Math.abs(u));n(c+i,m+u,v!==1)}}for(let f=0;f<9;f+=1)f!==6&&(n(8,f,!1),n(f,8,!1));for(let f=0;f<8;f+=1)n(8,a-1-f,!1),n(a-1-f,8,!1);if(n(a-8,8,!0),r.version>=7){let f=xe(r.version);for(let b=0;b<18;b+=1){let c=(f>>>b&1)===1,m=Math.floor(b/3),i=a-11+b%3;n(m,i,c),n(i,m,c)}}let w=0,y=s.length*8,h=!0;for(let f=a-1;f>=1;f-=2){f===6&&(f=5);for(let b=0;b<a;b+=1){let c=h?a-1-b:b;for(let m=0;m<2;m+=1){let i=f-m;if(p[c][i])continue;let u=!1;w<y&&(u=(s[w>>>3]>>>7-(w&7)&1)===1),o[c][i]=u,w+=1}}h=!h}let S=o,k=Number.POSITIVE_INFINITY;for(let f=0;f<8;f+=1){let b=o.map((i,u)=>i.map((v,T)=>p[u][T]?v:v!==Me(f,u,T))),c=Pe(f);for(let i=0;i<=5;i+=1)b[8][i]=(c>>>14-i&1)===1;b[8][7]=(c>>>8&1)===1,b[8][8]=(c>>>7&1)===1,b[7][8]=(c>>>6&1)===1;for(let i=0;i<=5;i+=1)b[5-i][8]=(c>>>5-i&1)===1;for(let i=0;i<7;i+=1)b[a-1-i][8]=(c>>>14-i&1)===1;for(let i=0;i<8;i+=1)b[8][a-8+i]=(c>>>7-i&1)===1;let m=De(b);m<k&&(k=m,S=b)}return{size:a,version:r.version,modules:S}}function ne(e,t,r,a,s,p={}){let o=$e(s),l=o.size+4*2,d=p.radius??14,w=p.darkColor||"#231C17",y=p.accentColor||"#C84F22",h=p.borderColor||"rgba(114, 86, 56, 0.22)",S=a/l,k=S>=2?Math.floor(S):S,f=k*o.size,b=t+(a-f)/2,c=r+(a-f)/2,m=k>=2?k:k+.12;e.save(),e.fillStyle="#FFFFFF",e.strokeStyle=h,e.lineWidth=2;let i=Math.min(d,a/2);e.beginPath(),e.moveTo(t+i,r),e.arcTo(t+a,r,t+a,r+a,i),e.arcTo(t+a,r+a,t,r+a,i),e.arcTo(t,r+a,t,r,i),e.arcTo(t,r,t+a,r,i),e.closePath(),e.fill(),e.stroke();for(let u=0;u<o.size;u+=1)for(let v=0;v<o.size;v+=1){if(!o.modules[u][v])continue;let T=u>=2&&u<=4&&v>=2&&v<=4||u>=2&&u<=4&&v>=o.size-5&&v<=o.size-3||u>=o.size-5&&u<=o.size-3&&v>=2&&v<=4;e.fillStyle=T?y:w,e.fillRect(b+v*k,c+u*k,m,m)}return e.restore(),o}var P='-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Microsoft YaHei UI", sans-serif';var _='"SF Mono", "Menlo", "Consolas", "PingFang SC", monospace';function x(e){return String(e??"").replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t]||t)}function le(e){return String(Math.max(0,Math.floor(Number(e)||0))).padStart(2,"0")}function ie(e=new Date){return`${e.getFullYear()}-${le(e.getMonth()+1)}-${le(e.getDate())}`}function M(e,t,r,a,s,p){let o=Math.min(p,a/2,s/2);e.beginPath(),e.moveTo(t+o,r),e.arcTo(t+a,r,t+a,r+s,o),e.arcTo(t+a,r+s,t,r+s,o),e.arcTo(t,r+s,t,r,o),e.arcTo(t,r,t+a,r,o),e.closePath()}function N(e,t,r,a={}){let s=a.color||"rgba(128, 94, 62, 0.045)",p=a.count??480,o=a.seed??20261213;e.save(),e.fillStyle=s;for(let n=0;n<p;n+=1){o=o*1664525+1013904223>>>0;let l=o%t;o=o*1664525+1013904223>>>0;let d=o%r;e.fillRect(l,d,2,2)}e.restore()}function se(e,t,r,a=1,s="#E46835"){e.save(),e.translate(t,r),e.scale(a,a),e.fillStyle=s,e.beginPath(),e.ellipse(0,6,11,8.5,0,0,Math.PI*2),e.fill();for(let[p,o]of[[-11,-5],[-4,-10],[4,-10],[11,-5]])e.beginPath(),e.arc(p,o,3.8,0,Math.PI*2),e.fill();e.restore()}function de(e,t,r,a,s={}){let p=(s.deg??-8)*Math.PI/180,o=s.color||"#C94B1E",n=s.fillBg||"rgba(250, 246, 239, 0.72)",l=s.fontSize||19,d=s.minWidth||136,w=s.height||46;e.save(),e.translate(t,r),e.rotate(p),e.font=`800 ${l}px ${P}`;let y=Math.ceil(e.measureText(a).width),h=Math.max(d,y+34);n&&(e.fillStyle=n,M(e,-h/2,-w/2,h,w,10),e.fill()),e.strokeStyle=o,e.lineWidth=2.4,e.setLineDash([7,4]),M(e,-h/2,-w/2,h,w,10),e.stroke(),e.setLineDash([]),e.strokeStyle=o,e.globalAlpha=.52,e.lineWidth=1.2,M(e,-h/2+5,-w/2+5,h-10,w-10,7),e.stroke(),e.globalAlpha=1,e.fillStyle=o,e.textAlign="center",e.textBaseline="middle",e.fillText(a,0,1),e.restore()}function K(e,t,r,a,s,p=20,o=10){let n=Math.max(8,Math.floor(a/p)),l=a/n;e.beginPath(),e.moveTo(t,r+o);for(let d=0;d<n;d+=1){let w=t+(d+.5)*l,y=t+(d+1)*l;e.lineTo(w,r),e.lineTo(y,r+o)}e.lineTo(t+a,r+s-o);for(let d=n-1;d>=0;d-=1){let w=t+(d+.5)*l,y=t+d*l;e.lineTo(w,r+s),e.lineTo(y,r+s-o)}e.closePath()}function ce(e){return!e||typeof Image>"u"?Promise.resolve(null):new Promise(t=>{let r=new Image;r.crossOrigin="anonymous",r.onload=()=>t(r),r.onerror=()=>t(null),r.src=e})}function pe(e){var t,r,a,s;try{let p=(r=(t=e==null?void 0:e.pet)==null?void 0:t.getContext)==null?void 0:r.call(t),n=(((s=(a=e==null?void 0:e.pet)==null?void 0:a.renderCatPortrait)==null?void 0:s.call(a,p==null?void 0:p.breed,128,(p==null?void 0:p.collarColor)||"none"))||"").match(/src="([^"]+)"/);return n?n[1]:""}catch{return""}}function ue(e){return new Promise((t,r)=>{e.toBlob(a=>{a?t(a):r(new Error("\u5BFC\u51FA\u56FE\u7247\u5931\u8D25"))},"image/png")})}function Ae(e,t){let r=URL.createObjectURL(e),a=document.createElement("a");a.href=r,a.download=t,document.body.appendChild(a),a.click(),a.remove(),window.setTimeout(()=>URL.revokeObjectURL(r),4e3)}async function fe(e,t,r,a=!1){var s;return!a&&((s=r==null?void 0:r.pet)!=null&&s.copyOrDownloadBlob)?r.pet.copyOrDownloadBlob(e,t):(Ae(e,t),"downloaded")}var Ue=new Uint32Array(256);(()=>{for(let e=0;e<256;e+=1){let t=e;for(let r=0;r<8;r+=1)t=(t&1)!==0?3988292384^t>>>1:t>>>1;Ue[e]=t>>>0}})();function Ie(e,t,r,a){let s=F.find(o=>o.id===a)||F[0];if(s.id==="walnut"){let o=e.createLinearGradient(0,0,t,r);o.addColorStop(0,"#2C2520"),o.addColorStop(.5,"#241E1A"),o.addColorStop(1,"#1A1512"),e.fillStyle=o,e.fillRect(0,0,t,r);let n=e.createRadialGradient(t*.78,r*.14,24,t*.78,r*.14,580);n.addColorStop(0,"rgba(240, 166, 98, 0.24)"),n.addColorStop(.55,"rgba(228, 104, 53, 0.08)"),n.addColorStop(1,"rgba(24, 18, 14, 0)"),e.fillStyle=n,e.fillRect(0,0,t,r),e.strokeStyle="rgba(255, 224, 190, 0.032)",e.lineWidth=2;for(let l=18;l<r;l+=26)e.beginPath(),e.moveTo(0,l),e.bezierCurveTo(t*.35,l+6,t*.65,l-6,t,l+2),e.stroke();N(e,t,r,{color:"rgba(255, 232, 206, 0.035)",count:620,seed:8821});return}if(s.id==="matcha"){let o=e.createLinearGradient(0,0,t,r);o.addColorStop(0,"#E3EAE0"),o.addColorStop(.55,"#DDE4D9"),o.addColorStop(1,"#D1DACB"),e.fillStyle=o,e.fillRect(0,0,t,r),e.strokeStyle="rgba(72, 92, 68, 0.045)",e.lineWidth=1;for(let l=0;l<t;l+=14)e.beginPath(),e.moveTo(l,0),e.lineTo(l,r),e.stroke();for(let l=0;l<r;l+=14)e.beginPath(),e.moveTo(0,l),e.lineTo(t,l),e.stroke();let n=e.createRadialGradient(140,120,30,140,120,520);n.addColorStop(0,"rgba(255, 252, 240, 0.45)"),n.addColorStop(1,"rgba(255, 252, 240, 0)"),e.fillStyle=n,e.fillRect(0,0,t,r),N(e,t,r,{color:"rgba(64, 82, 58, 0.04)",count:540,seed:4412});return}let p=e.createLinearGradient(0,0,t,r);p.addColorStop(0,"#EFE7DA"),p.addColorStop(.5,"#EAE1D3"),p.addColorStop(1,"#E0D4C2"),e.fillStyle=p,e.fillRect(0,0,t,r),e.save(),e.fillStyle="rgba(255, 251, 244, 0.32)",e.beginPath(),e.moveTo(0,80),e.lineTo(t,-120),e.lineTo(t,290),e.lineTo(0,490),e.closePath(),e.fill(),e.fillStyle="rgba(114, 86, 56, 0.055)",e.beginPath(),e.moveTo(0,520),e.lineTo(t,320),e.lineTo(t,400),e.lineTo(0,600),e.closePath(),e.fill(),e.restore(),N(e,t,r,{color:"rgba(114, 86, 56, 0.045)",count:650,seed:3109})}function Be(e,t,r,a){if(e.save(),e.translate(t,r),e.strokeStyle="#231D18",e.fillStyle="#231D18",e.lineWidth=2.6,e.lineCap="round",e.lineJoin="round",a==="commission")e.beginPath(),e.arc(0,0,20,0,Math.PI*2),e.stroke(),e.beginPath(),e.moveTo(-7,7),e.lineTo(5,-5),e.lineTo(8,-8),e.lineTo(5,-5),e.stroke(),e.beginPath(),e.moveTo(-8,8),e.lineTo(-4,2),e.lineTo(2,6),e.closePath(),e.stroke();else if(a==="memory"){e.beginPath(),e.arc(0,0,10,0,Math.PI*2),e.stroke();for(let s=0;s<8;s+=1){let p=s*Math.PI/4;e.beginPath(),e.moveTo(Math.cos(p)*14,Math.sin(p)*14),e.lineTo(Math.cos(p)*19,Math.sin(p)*19),e.stroke()}}else e.beginPath(),e.moveTo(-14,-4),e.lineTo(-16,-18),e.lineTo(-4,-12),e.lineTo(4,-12),e.lineTo(16,-18),e.lineTo(14,-4),e.quadraticCurveTo(17,13,0,15),e.quadraticCurveTo(-17,13,-14,-4),e.closePath(),e.stroke(),e.beginPath(),e.arc(-6,1,1.9,0,Math.PI*2),e.arc(6,1,1.9,0,Math.PI*2),e.fill(),e.beginPath(),e.arc(-2.5,6,2.5,0,Math.PI),e.arc(2.5,6,2.5,0,Math.PI),e.stroke();e.restore()}function me(e,t,r,a){e.save(),e.strokeStyle="rgba(54, 42, 32, 0.34)",e.lineWidth=1.6,e.setLineDash([7,5]),e.beginPath(),e.moveTo(t,a),e.lineTo(r,a),e.moveTo(t,a+6),e.lineTo(r,a+6),e.stroke(),e.setLineDash([]),e.restore()}function qe(e,t,r,a){e.save(),e.strokeStyle="rgba(54, 42, 32, 0.30)",e.lineWidth=1.5,e.setLineDash([6,5]),e.beginPath(),e.moveTo(t,a),e.lineTo(r,a),e.stroke(),e.setLineDash([]),e.restore()}function Re(e,t,r,a,s,p){let o=String(p||"MOMOYU-001"),n=2166136261;for(let y=0;y<o.length;y+=1)n^=o.charCodeAt(y),n=Math.imul(n,16777619)>>>0;e.save(),e.fillStyle="#231D18";let l=t,d=t+a,w=0;for(;l<d-4;){n=Math.imul(n,1664525)+1013904223>>>0;let y=w<2||l>d-14?3:[2,3,5,2,4,6][n%6],h=[2,3,4,2,5][(n>>>4)%5];l+y<=d&&e.fillRect(l,r,y,s),l+=y+h,w+=1}e.restore()}function Fe(e,t,r,a,s,p){if(e.save(),e.fillStyle="#FFFFFF",e.strokeStyle="rgba(54, 42, 32, 0.22)",e.lineWidth=1.8,M(e,r-12,a-10,s+24,s+30,14),e.fill(),e.stroke(),t){let o=t.naturalWidth||t.width||1,n=t.naturalHeight||t.height||1,l=Math.min(o,n),d=(o-l)/2,w=(n-l)/2;if(p==="dither"&&typeof document<"u"){let y=document.createElement("canvas"),h=96;y.width=h,y.height=h;let S=y.getContext("2d");S.fillStyle="#FAF6EF",S.fillRect(0,0,h,h),S.drawImage(t,d,w,l,l,0,0,h,h);let k=S.getImageData(0,0,h,h),f=k.data,b=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];for(let c=0;c<h;c+=1)for(let m=0;m<h;m+=1){let i=(c*h+m)*4,u=.299*f[i]+.587*f[i+1]+.114*f[i+2],v=(b[c&3][m&3]+.5)/16*255,T=u<v*.94;f[i]=T?35:253,f[i+1]=T?29:251,f[i+2]=T?24:246,f[i+3]=255}S.putImageData(k,0,0),e.save(),M(e,r,a,s,s,8),e.clip(),e.imageSmoothingEnabled=!1,e.drawImage(y,r,a,s,s),e.restore()}else e.save(),M(e,r,a,s,s,8),e.clip(),e.fillStyle="#F5EFE4",e.fillRect(r,a,s,s),e.drawImage(t,d,w,l,l,r,a,s,s),e.restore()}else e.fillStyle="#F5EFE4",M(e,r,a,s,s,8),e.fill(),se(e,r+s/2,a+s/2-4,2.3,"rgba(228, 104, 53, 0.68)");e.fillStyle="#76695E",e.textAlign="center",e.font=`600 13px ${P}`,e.fillText(p==="dither"?"\u70ED\u654F\u70B9\u9635\u7559\u5F71":"\u6478\u6478\u9C7C\u9886\u517B\u6863\u6848\u7167",r+s/2,a+s+15),e.restore()}function D(e,t,r){let a=String(t??"");if(e.measureText(a).width<=r)return a;let s=a;for(;s.length>1&&e.measureText(`${s}\u2026`).width>r;)s=s.slice(0,-1);return`${s}\u2026`}async function J(e,t,r={}){let a=r.scale===2?2:1,s=900,p=1200;e.width=s*a,e.height=p*a;let o=e.getContext("2d");o.save(),o.scale(a,a),Ie(o,s,p,t.backdropId||"cream");let n=V(t),l=640,d=980,w=130,y=110,h=w+40,S=w+l-40,k=S-h,f=null;if(t.templateId==="adoption"){let $=t.petPhotoUrl||r.defaultCatImageSrc||"";f=await ce($)}o.save(),t.tilted!==!1&&(o.translate(s/2,p/2),o.rotate(-1.2*Math.PI/180),o.translate(-s/2,-p/2)),o.save(),o.shadowColor=t.backdropId==="walnut"?"rgba(0, 0, 0, 0.42)":"rgba(45, 32, 18, 0.16)",o.shadowBlur=42,o.shadowOffsetX=0,o.shadowOffsetY=18,o.fillStyle="#FDFBF6",K(o,w,y,l,d,16,9),o.fill(),o.restore(),o.save(),K(o,w,y,l,d,16,9),o.clip(),o.fillStyle="#FDFBF6",o.fillRect(w,y,l,d);let b=o.createLinearGradient(w,y,w,y+d);b.addColorStop(0,"rgba(138, 108, 76, 0.045)"),b.addColorStop(.12,"rgba(255, 255, 255, 0)"),b.addColorStop(.88,"rgba(255, 255, 255, 0)"),b.addColorStop(1,"rgba(138, 108, 76, 0.055)"),o.fillStyle=b,o.fillRect(w,y,l,d),N(o,l,d,{color:"rgba(92, 70, 48, 0.038)",count:440,seed:5527});let c=y+12;Be(o,w+l/2,c+34,t.templateId),o.textAlign="center",o.textBaseline="alphabetic",o.fillStyle="#231D18",o.font=`900 38px ${P}`,o.fillText(D(o,t.shopName||"\u6478\u6478\u9C7C\u5DE5\u4F4D\u4FBF\u5229\u5E97",k),w+l/2,c+104),o.fillStyle="#76695E",o.font=`600 18px ${_}`;let m=`NO.${t.serialNo||"MOMOYU-001"}  \xB7  ${t.dateTime||""}`;o.fillText(D(o,m,k),w+l/2,c+138);let i=y+174;me(o,h,S,i);let u=i+24;if(t.templateId==="adoption"){let G=w+(l-188)/2,W=u+14;Fe(o,f,G,W,188,t.petPhotoStyle||"polaroid");let I=W+188+68,j=n.items.slice(0,4);j.forEach((A,R)=>{let B=I+R*48;o.textAlign="left",o.fillStyle="#76695E",o.font=`600 22px ${P}`,o.fillText(D(o,A.name,175),h,B),o.textAlign="right",o.fillStyle="#231D18",o.font=`750 23px ${P}`,o.fillText(D(o,A.rightText,365),S,B),R<j.length-1&&(o.strokeStyle="rgba(54, 42, 32, 0.10)",o.lineWidth=1,o.beginPath(),o.moveTo(h,B+16),o.lineTo(S,B+16),o.stroke())})}else{o.textAlign="left",o.fillStyle="#76695E",o.font=`700 17px ${P}`,o.fillText("\u54C1\u9879\u660E\u7EC6",h,u+16),o.textAlign="right",o.fillText(t.sumMode==="currency"?"\u91D1\u989D":t.sumMode==="mood"?"\u56DE\u8840\u503C":"\u8BB0\u5F55",S,u+16);let $=n.items.slice(0,7),G=$.length<=4?84:$.length===5?68:56,W=u+76;if($.forEach((I,j)=>{let A=W+j*G;o.textAlign="left",o.fillStyle="#231D18",o.font=`650 24px ${P}`;let R=D(o,I.name,370);o.fillText(R,h,A);let B=o.measureText(R).width;o.textAlign="right",o.font=`700 24px ${_}`;let ee=D(o,I.rightText,170),we=o.measureText(ee).width;o.fillText(ee,S,A);let te=h+B+12,oe=S-we-12;oe-te>20&&(o.save(),o.strokeStyle="rgba(114, 86, 56, 0.22)",o.lineWidth=1.4,o.setLineDash([2,6]),o.beginPath(),o.moveTo(te,A-4),o.lineTo(oe,A-4),o.stroke(),o.setLineDash([]),o.restore())}),$.length<=4){o.textAlign="center",o.fillStyle="rgba(118, 105, 94, 0.72)",o.font=`500 17px ${P}`;let I=t.sumMode==="currency"?"\u2014 \u4EE5\u4E0A\u660E\u7EC6\u5DF2\u7531\u5C0F\u7968\u673A\u81EA\u52A8\u9010\u9879\u6838\u7B97 \u2014":"\u2014 \u4EE5\u4E0A\u5C0F\u4E8B\u5747\u7531\u684C\u9762\u5C0F\u732B\u8BA4\u771F\u8BB0\u6863 \u2014";o.fillText(I,w+l/2,y+636)}}let v=y+670;qe(o,h,S,v),o.textAlign="left",o.fillStyle="#76695E",o.font=`700 22px ${P}`,o.fillText(n.totalLabel,h,v+56),o.textAlign="right",o.fillStyle=t.sumMode==="mood"?"#E46835":"#231D18",o.font=`900 46px ${P}`,o.fillText(D(o,n.totalDisplay,310),S,v+62),String(t.stampText||"").trim()&&(o.save(),o.globalAlpha=.85,de(o,w+324,v+6,String(t.stampText).trim().slice(0,8),{deg:-12,color:"#C94B1E",fillBg:"rgba(253, 251, 246, 0.72)",minWidth:144,height:46,fontSize:21}),o.restore());let T=v+96;me(o,h,S,T);let E=T+28;Re(o,h,E,330,54,t.serialNo||t.shopName),o.textAlign="left",o.fillStyle="#76695E",o.font=`600 16px ${_}`,o.fillText(t.serialNo||"MOMOYU-20261213-001",h,E+78),o.fillStyle="#5B4F45",o.font=`600 20px ${P}`,o.fillText(D(o,t.footerNote||"\u7EAF\u672C\u5730\u79BB\u7EBF\u5236\u4F5C\uFF0C\u4ECA\u5929\u4E5F\u8981\u5F00\u5FC3\u6478\u9C7C",415),h,E+114);let z=String(t.qrText||"").trim()||"https://lingjidan.cn/tools/receipt";return ne(o,S-120,T+20,120,z,{radius:10,darkColor:"#1E1814",accentColor:"#C94B1E",borderColor:"rgba(54, 42, 32, 0.24)"}),o.fillStyle="#76695E",o.textAlign="center",o.font=`600 13px ${P}`,o.fillText("\u626B\u7801\u770B\u5F69\u86CB",S-60,T+157),o.restore(),o.restore(),o.restore(),e}async function ge(e,t={}){let r=document.createElement("canvas");return await J(r,e,t),ue(r)}var be="momoyu-wave1-plugin-styles";function he(){if(typeof document>"u"||document.getElementById(be))return;let e=document.createElement("style");e.id=be,e.textContent=`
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
`,document.head.appendChild(e)}var g=Y("workday"),Z=!1,O=null,U="preview";async function Le(e){if(!Z)return O||(O=(async()=>{let t=await e.storage.load(null);t&&typeof t=="object"&&t.templateId&&(g={...Y(t.templateId),...t}),Z=!0,e.ui.requestRerender()})().finally(()=>{O=null}),O)}async function C(e){let t={...g,petPhotoUrl:g.petPhotoUrl&&g.petPhotoUrl.length>64e3?"":g.petPhotoUrl};await e.storage.save(t)}var Ne={id:"warm-receipt-maker",version:"1.0.0",renderView(e,t){var d,w,y,h,S,k,f,b,c,m;if(he(),!Z){e.innerHTML='<div class="cp-card" style="text-align:center;padding:24px 12px;color:var(--cp-ink-2);">\u6B63\u5728\u88C5\u5165\u70ED\u654F\u6696\u7EB8\u5377\u2026</div>',Le(t);return}let r=V(g),a=pe(t),s=re.map(i=>`<button type="button" class="cp-chip ${g.templateId===i.id?"active":""}" data-rc-tpl="${i.id}" style="flex-shrink:0;">${x(i.label)}</button>`).join(""),p=F.map(i=>`<button type="button" class="w1-swatch ${g.backdropId===i.id?"active":""}" data-rc-bg="${i.id}">
        <span class="w1-swatch-dot" style="background:${i.swatch};"></span>${x(i.label)}
      </button>`).join(""),o="";if(U==="preview")o=`
        <div class="w1-preview-wrap">
          <canvas id="rc-preview-canvas" class="w1-preview-canvas" width="900" height="1200"></canvas>
          <div class="w1-swatch-row" style="justify-content:center;">
            ${p}
          </div>
          <div style="font-size:11px;color:var(--cp-ink-2);text-align:center;">
            ${x(r.totalLabel)}\uFF1A<strong>${x(r.totalDisplay)}</strong> \xB7 \u79BB\u7EBF\u751F\u6210\u771F\u4E8C\u7EF4\u7801
          </div>
        </div>
      `;else{let i=g.sumMode==="currency",u=g.templateId==="adoption",v=g.items.map((T,E)=>{let z=i?`<input type="number" class="w1-input" data-rc-item-amt="${E}" value="${Number(T.amount)||0}" min="0" step="1" placeholder="\u91D1\u989D" />`:`<input type="text" class="w1-input" data-rc-item-val="${E}" value="${x(T.valueText||"")}" maxlength="16" placeholder="${g.sumMode==="mood"?"+20%":"\u586B\u5199\u5185\u5BB9"}" />`;return`
            <div class="w1-item-row">
              <input type="text" class="w1-input" data-rc-item-name="${E}" value="${x(T.name||"")}" maxlength="20" placeholder="\u9879\u76EE\u540D" />
              ${z}
              ${g.items.length>1?`<button type="button" class="w1-icon-del" data-rc-item-del="${E}" aria-label="\u5220\u9664">\xD7</button>`:'<span style="width:22px;"></span>'}
            </div>`}).join("");o=`
        <div class="cp-card" style="gap:8px;">
          <div class="w1-field-row">
            <span class="w1-field-label"><span>\u62AC\u5934\u5E97\u540D</span></span>
            <input type="text" class="w1-input" id="inp-rc-shop" maxlength="20" value="${x(g.shopName)}" />
          </div>

          ${u?`<div class="w1-field-row">
                  <span class="w1-field-label"><span>\u5C0F\u732B\u6863\u6848\u7167</span></span>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;">
                    <label class="cp-btn" style="cursor:pointer;padding:4px 9px;font-size:11px;">
                      \u4F20\u81EA\u5BB6\u5BA0\u7167
                      <input type="file" id="inp-rc-photo" accept="image/*" style="display:none;" />
                    </label>
                    <button type="button" class="cp-chip ${g.petPhotoStyle!=="dither"?"active":""}" data-rc-pstyle="polaroid">\u6696\u8272\u62CD\u7ACB\u5F97</button>
                    <button type="button" class="cp-chip ${g.petPhotoStyle==="dither"?"active":""}" data-rc-pstyle="dither">\u70ED\u654F\u70B9\u9635</button>
                  </div>
                </div>`:""}

          <div class="w1-field-row">
            <span class="w1-field-label">
              <span>${u?"\u9886\u517B\u6863\u6848\u9879":"\u5C0F\u7968\u660E\u7EC6\uFF08\u81EA\u52A8\u6C42\u548C\uFF09"}</span>
              ${g.items.length<7?'<button type="button" class="cp-chip w1-nowrap" id="btn-rc-add-item" style="padding:2px 8px;font-size:10.5px;">+ \u52A0\u4E00\u884C</button>':""}
            </span>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${v}
            </div>
            <div style="font-size:11px;color:#b84417;font-weight:700;text-align:right;">
              \u5F53\u524D${x(r.totalLabel)}\uFF1A${x(r.totalDisplay)}
            </div>
          </div>

          <div class="w1-grid-2">
            <div class="w1-field-row">
              <span class="w1-field-label"><span>\u6731\u7EA2\u5370\u7AE0</span></span>
              <input type="text" class="w1-input" id="inp-rc-stamp" maxlength="8" value="${x(g.stampText)}" />
            </div>
            <div class="w1-field-row">
              <span class="w1-field-label"><span>\u6446\u62CD\u5FAE\u503E</span></span>
              <button type="button" class="cp-btn" id="btn-rc-tilt" style="width:100%;padding:5px 8px;font-size:11.5px;">${g.tilted!==!1?"\u81EA\u7136\u5FAE\u503E \xB7 \u5F00":"\u7AEF\u6B63\u5E73\u94FA"}</button>
            </div>
          </div>

          <div class="w1-field-row">
            <span class="w1-field-label"><span>\u5E95\u90E8\u5BC4\u8BED</span></span>
            <input type="text" class="w1-input" id="inp-rc-note" maxlength="26" value="${x(g.footerNote)}" />
          </div>

          <div class="w1-field-row">
            <span class="w1-field-label"><span>\u4E8C\u7EF4\u7801\u5F69\u86CB\u6587\u5B57\u6216\u94FE\u63A5</span></span>
            <input type="text" class="w1-input" id="inp-rc-qr" maxlength="90" value="${x(g.qrText)}" placeholder="\u586B\u4E00\u53E5\u6697\u53F7\u6216\u94FE\u63A5\uFF0C\u670B\u53CB\u626B\u7801\u53EF\u770B" />
          </div>

          <div class="w1-field-row">
            <span class="w1-field-label"><span>\u684C\u5E03\u886C\u5E95</span></span>
            <div class="w1-swatch-row">${p}</div>
          </div>
        </div>
      `}e.innerHTML=`
      <div class="w1-shell">
        <div class="cp-room-bar" style="flex-shrink:0;">
          <button type="button" class="cp-back-btn w1-nowrap" id="btn-rc-back">\u2039 \u767E\u5B9D\u7BB1</button>
          <span class="w1-trust-pill"><span class="w1-trust-dot"></span>\u65AD\u7F51\u53EF\u7528 \xB7 \u96F6\u4E0A\u4F20</span>
        </div>

        <div style="display:flex;gap:5px;overflow-x:auto;padding-bottom:2px;scrollbar-width:none;flex-shrink:0;">
          ${s}
        </div>

        <div class="w1-tabs cols-2" role="tablist" style="flex-shrink:0;">
          <button type="button" class="w1-tab ${U==="edit"?"active":""}" data-rc-view="edit" role="tab" aria-selected="${U==="edit"}">\u6539\u5185\u5BB9</button>
          <button type="button" class="w1-tab ${U==="preview"?"active":""}" data-rc-view="preview" role="tab" aria-selected="${U==="preview"}">\u770B\u5C0F\u7968</button>
        </div>

        <div class="w1-scroll-body">
          ${o}
        </div>

        <div class="w1-act-bar">
          <button type="button" class="cp-btn primary" id="btn-rc-save">\u4FDD\u5B58 3:4 \u5C0F\u7968</button>
          <button type="button" class="cp-btn" id="btn-rc-copy">\u590D\u5236\u56FE\u7247</button>
        </div>
      </div>
    `;let n=e.querySelector("#rc-preview-canvas");n&&J(n,g,{defaultCatImageSrc:a}),(d=e.querySelector("#btn-rc-back"))==null||d.addEventListener("click",()=>t.ui.goBackToToolbox()),e.querySelectorAll("[data-rc-tpl]").forEach(i=>{i.addEventListener("click",()=>{let u=i.getAttribute("data-rc-tpl");u&&(g=Y(u),C(t),t.pet.playSound("boop"),t.ui.requestRerender())})}),e.querySelectorAll("[data-rc-view]").forEach(i=>{i.addEventListener("click",()=>{U=i.getAttribute("data-rc-view")||"preview",t.ui.requestRerender()})}),e.querySelectorAll("[data-rc-bg]").forEach(i=>{i.addEventListener("click",()=>{g={...g,backdropId:i.getAttribute("data-rc-bg")||"cream"},C(t),t.pet.playSound("boop"),t.ui.requestRerender()})}),(w=e.querySelector("#inp-rc-shop"))==null||w.addEventListener("input",i=>{var u;g.shopName=String(((u=i.target)==null?void 0:u.value)||""),C(t)}),(y=e.querySelector("#inp-rc-stamp"))==null||y.addEventListener("input",i=>{var u;g.stampText=String(((u=i.target)==null?void 0:u.value)||""),C(t)}),(h=e.querySelector("#inp-rc-note"))==null||h.addEventListener("input",i=>{var u;g.footerNote=String(((u=i.target)==null?void 0:u.value)||""),C(t)}),(S=e.querySelector("#inp-rc-qr"))==null||S.addEventListener("input",i=>{var u;g.qrText=String(((u=i.target)==null?void 0:u.value)||""),C(t)}),(k=e.querySelector("#btn-rc-tilt"))==null||k.addEventListener("click",()=>{g={...g,tilted:g.tilted===!1},C(t),t.ui.requestRerender()}),e.querySelectorAll("[data-rc-pstyle]").forEach(i=>{i.addEventListener("click",()=>{g={...g,petPhotoStyle:i.getAttribute("data-rc-pstyle")||"polaroid"},C(t),t.ui.requestRerender()})}),(f=e.querySelector("#inp-rc-photo"))==null||f.addEventListener("change",i=>{var T,E;let u=(E=(T=i.target)==null?void 0:T.files)==null?void 0:E[0];if(!u)return;let v=new FileReader;v.onload=()=>{typeof v.result=="string"&&(g={...g,petPhotoUrl:v.result},U="preview",t.pet.playSound("bell"),t.ui.requestRerender())},v.readAsDataURL(u)}),e.querySelectorAll("[data-rc-item-name]").forEach(i=>{i.addEventListener("input",u=>{var T;let v=Number(i.getAttribute("data-rc-item-name"));g.items[v]&&(g.items[v].name=String(((T=u.target)==null?void 0:T.value)||""),C(t))})}),e.querySelectorAll("[data-rc-item-val]").forEach(i=>{i.addEventListener("input",u=>{var T;let v=Number(i.getAttribute("data-rc-item-val"));g.items[v]&&(g.items[v].valueText=String(((T=u.target)==null?void 0:T.value)||""),C(t))})}),e.querySelectorAll("[data-rc-item-amt]").forEach(i=>{i.addEventListener("input",u=>{var T;let v=Number(i.getAttribute("data-rc-item-amt"));g.items[v]&&(g.items[v].amount=Math.max(0,Number((T=u.target)==null?void 0:T.value)||0),C(t))})}),e.querySelectorAll("[data-rc-item-del]").forEach(i=>{i.addEventListener("click",()=>{let u=Number(i.getAttribute("data-rc-item-del"));g.items.length<=1||(g.items.splice(u,1),C(t),t.ui.requestRerender())})}),(b=e.querySelector("#btn-rc-add-item"))==null||b.addEventListener("click",()=>{g.items.length>=7||(g.items.push(g.sumMode==="currency"?{name:"\u65B0\u589E\u54C1\u9879",valueText:"",amount:25,qty:1}:g.sumMode==="mood"?{name:"\u5C0F\u786E\u5E78\u52A0\u5206",valueText:"+10%",amount:10,qty:1}:{name:"\u65B0\u8BB0\u5F55\u9879",valueText:"1 \u9879",amount:1,qty:1}),C(t),t.ui.requestRerender())});let l=async i=>{try{let u=await ge(g,{defaultCatImageSrc:a}),v=await fe(u,`\u6478\u6478\u9C7C\u6696\u7EB8\u5C0F\u7968-${g.templateId}-${ie()}.png`,t,i);t.pet.playSound("bell"),t.pet.awardPoints(2,"\u6253\u5370\u6696\u7EB8\u5C0F\u7968"),t.pet.showToast(v==="copied"?"\u5C0F\u7968\u56FE\u5DF2\u590D\u5236\uFF0C\u53EF\u76F4\u63A5\u7C98\u8D34\u5206\u4EAB":"3:4 \u9AD8\u6E05\u5C0F\u7968\u5DF2\u4FDD\u5B58")}catch(u){t.pet.showToast(`\u5BFC\u51FA\u5931\u8D25\uFF1A${u instanceof Error?u.message:String(u)}`,!0)}};(c=e.querySelector("#btn-rc-save"))==null||c.addEventListener("click",()=>void l(!0)),(m=e.querySelector("#btn-rc-copy"))==null||m.addEventListener("click",()=>void l(!1))},async onDisable(){}},Je=Ne;export{Je as default};
