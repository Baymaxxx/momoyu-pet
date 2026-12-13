var O=[{level:1,title:"\u4F38\u61D2\u8170\u5B66\u5F92",minExp:0},{level:2,title:"\u51C6\u65F6\u4F38\u722A\u5458",minExp:80},{level:3,title:"\u6696\u7EB8\u6253\u5361\u732B",minExp:200},{level:4,title:"\u81EA\u5F8B\u5C0F\u638C\u67DC",minExp:360},{level:5,title:"\u6C89\u7A33\u5C0F\u732B\u7BA1",minExp:560},{level:6,title:"\u5DE5\u4F4D\u5B9A\u5FC3\u4E38",minExp:800},{level:7,title:"\u6668\u5149\u4E66\u623F\u732B",minExp:1100},{level:8,title:"\u9547\u5C71\u5927\u732B\u4ED9",minExp:1480}],q=["paw","fish","coffee","moon"],se=[{id:"exam",label:"\u5907\u8003\u51B2\u523A",tasks:[{title:"\u80CC\u5B8C 30 \u4E2A\u9AD8\u9891\u8BCD",exp:15,stampType:"paw"},{title:"\u5237\u5B8C 1 \u5957\u771F\u9898\u5E76\u590D\u76D8",exp:25,stampType:"coffee"},{title:"\u7761\u524D\u590D\u8FF0 3 \u4E2A\u6838\u5FC3\u8003\u70B9",exp:15,stampType:"moon"}]},{id:"work",label:"\u6253\u5DE5\u9632\u6446\u70C2",tasks:[{title:"\u4E0A\u5348\u5E72\u5B8C\u6700\u91CD\u8981\u7684 1 \u4EF6\u4E8B",exp:20,stampType:"coffee"},{title:"\u559D\u591F 6 \u676F\u6E29\u6C34",exp:10,stampType:"fish"},{title:"\u4E0B\u73ED\u524D\u6574\u7406\u597D\u660E\u65E5\u6E05\u5355",exp:15,stampType:"paw"}]},{id:"sleep",label:"\u65E9\u7761\u517B\u751F",tasks:[{title:"\u665A 11 \u70B9\u524D\u653E\u4E0B\u624B\u673A",exp:20,stampType:"moon"},{title:"\u7AD9\u8D77\u6765\u62C9\u4F38 10 \u5206\u949F",exp:15,stampType:"paw"},{title:"\u559D\u591F 6 \u676F\u6E29\u6C34\u4E0D\u70B9\u5976\u8336",exp:15,stampType:"fish"}]}];function ve(e){return String(Math.max(0,Math.floor(Number(e)||0))).padStart(2,"0")}function P(e=new Date){return`${e.getFullYear()}-${ve(e.getMonth()+1)}-${ve(e.getDate())}`}function Re(e){let t=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(e||""));return t?new Date(Number(t[1]),Number(t[2])-1,Number(t[3]),0,0,0,0):new Date}function R(e,t){let o=new Date(e.getFullYear(),e.getMonth(),e.getDate(),0,0,0,0);return o.setDate(o.getDate()+t),o}function je(e=new Date){let t=new Date(e.getFullYear(),0,1,0,0,0,0),o=new Date(e.getFullYear(),e.getMonth(),e.getDate(),0,0,0,0);return Math.floor((o.getTime()-t.getTime())/864e5)+1}function de(e=new Date){let t=je(e),o=Math.min(360,Math.max(1,t)),r=Math.min(36,Math.floor((o-1)/10)+1),l=Math.min(9,(o-1)%10);return{year:e.getFullYear(),period:r,slotIndex:l,dayOfYear:t}}function ce(e,t){let r=(Math.max(1,Math.min(36,Math.floor(t)))-1)*10,l=new Date(e,0,1,0,0,0,0),s=[];for(let n=0;n<10;n+=1){let i=R(l,r+n);s.push({slotIndex:n,dateKey:P(i),shortLabel:`${i.getMonth()+1}/${i.getDate()}`,dayNum:i.getDate()})}return s}function G(e){let t=Math.max(0,Math.floor(Number(e)||0)),o=O[0],r=O[1]||null;for(let n=0;n<O.length;n+=1)t>=O[n].minExp&&(o=O[n],r=O[n+1]||null);if(!r)return{level:o.level,title:o.title,totalExp:t,expInLevel:t-o.minExp,expForNext:0,progressPct:100};let l=Math.max(1,r.minExp-o.minExp),s=t-o.minExp;return{level:o.level,title:o.title,totalExp:t,expInLevel:s,expForNext:l,progressPct:Math.max(4,Math.min(100,Math.round(s/l*100)))}}function pe(e=new Date){let t=R(e,84),o=R(e,21);return{schemaVersion:1,totalExp:0,tasks:[{id:"t-words",title:"\u80CC\u5B8C 30 \u4E2A\u9AD8\u9891\u8BCD",exp:15,stampType:"paw"},{id:"t-water",title:"\u559D\u591F 6 \u676F\u6E29\u6C34",exp:10,stampType:"fish"},{id:"t-sleep",title:"\u665A 11 \u70B9\u524D\u653E\u4E0B\u624B\u673A",exp:20,stampType:"moon"}],dailyLogs:{},periodGoals:{},countdowns:[{id:"cd-main",title:"\u4ECA\u5E74\u6700\u60F3\u62FF\u4E0B\u7684\u76EE\u6807",targetDate:P(t),pinned:!0},{id:"cd-sub",title:"\u4E0B\u4E00\u4E2A\u5C0F\u957F\u5047\u653E\u677E",targetDate:P(o),pinned:!1}],pinToCorner:!1}}function xe(e,t=new Date){let o=pe(t);if(!e||typeof e!="object")return o;let r=Array.isArray(e.tasks)&&e.tasks.length>0?e.tasks.slice(0,12).map((u,v)=>({id:String(u.id||`t-${v+1}`),title:String(u.title||"\u6BCF\u65E5\u5C0F\u76EE\u6807").trim().slice(0,20)||"\u6BCF\u65E5\u5C0F\u76EE\u6807",exp:Math.max(5,Math.min(50,Math.round(Number(u.exp)||15))),stampType:q.includes(u.stampType)?u.stampType:q[v%q.length]})):o.tasks,l=e.dailyLogs&&typeof e.dailyLogs=="object"?{...e.dailyLogs}:{},s=e.periodGoals&&typeof e.periodGoals=="object"?{...e.periodGoals}:{},n=Array.isArray(e.countdowns)&&e.countdowns.length>0?e.countdowns.slice(0,6).map((u,v)=>({id:String(u.id||`cd-${v+1}`),title:String(u.title||"\u91CD\u8981\u5012\u6570").trim().slice(0,18)||"\u91CD\u8981\u5012\u6570",targetDate:/^\d{4}-\d{2}-\d{2}$/.test(String(u.targetDate||""))?String(u.targetDate):P(R(t,30)),pinned:!!u.pinned})):o.countdowns,i=0;for(let u of Object.values(l))u&&typeof u=="object"&&(i+=Math.max(0,Number(u.exp)||0));return{schemaVersion:1,totalExp:Math.max(i,Math.max(0,Number(e.totalExp)||0)),tasks:r,dailyLogs:l,periodGoals:s,countdowns:n,pinToCorner:!!e.pinToCorner}}function Y(e,t){let o=e.dailyLogs[t];if(!o||typeof o!="object")return{doneIds:[],taskCount:e.tasks.length,exp:0,focusMinutes:0,stampType:"paw",manualStamp:!1};let r=Array.isArray(o.doneIds)?o.doneIds.map(String):[];return{doneIds:r,taskCount:Math.max(r.length,Number(o.taskCount)||e.tasks.length),exp:Math.max(0,Number(o.exp)||0),focusMinutes:Math.max(0,Number(o.focusMinutes)||0),stampType:q.includes(o.stampType)?o.stampType:"paw",manualStamp:!!o.manualStamp}}function H(e,t){let o=e.dailyLogs[t];return o?!!o.manualStamp||Array.isArray(o.doneIds)&&o.doneIds.length>0||Number(o.focusMinutes)>0:!1}function we(e,t,o=P()){let r=e.tasks.find(y=>y.id===t);if(!r)return{state:e,deltaExp:0,checked:!1};let l=Y(e,o),s=l.doneIds.includes(t),n=s?l.doneIds.filter(y=>y!==t):[...l.doneIds,t],i=s?-r.exp:r.exp,c=Math.max(0,l.exp+i),u=Math.max(0,e.totalExp+i),v={...e.dailyLogs,[o]:{...l,doneIds:n,taskCount:Math.max(e.tasks.length,n.length),exp:c,stampType:r.stampType||l.stampType||"paw"}};return{state:{...e,totalExp:u,dailyLogs:v},deltaExp:i,checked:!s,task:r}}function ke(e,t,o=0){let r=Y(e,t);if(H(e,t)){if(r.doneIds.length>0)return{state:e,deltaExp:0,stamped:!0,lockedByTasks:!0};let c=-Math.min(r.exp,15),u={...e.dailyLogs};return delete u[t],{state:{...e,totalExp:Math.max(0,e.totalExp+c),dailyLogs:u},deltaExp:c,stamped:!1,lockedByTasks:!1}}let s=15,n=q[o%q.length],i={...e.dailyLogs,[t]:{...r,manualStamp:!0,taskCount:Math.max(1,r.taskCount),exp:r.exp+s,stampType:n}};return{state:{...e,totalExp:e.totalExp+s,dailyLogs:i},deltaExp:s,stamped:!0,lockedByTasks:!1}}function ue(e,t=25,o=P()){let r=Math.max(1,Math.round(Number(t)||25)),l=Math.max(10,Math.round(r)),s=Y(e,o),n={...e.dailyLogs,[o]:{...s,focusMinutes:s.focusMinutes+r,exp:s.exp+l,stampType:s.stampType||"coffee"}};return{state:{...e,totalExp:e.totalExp+l,dailyLogs:n},deltaExp:l,minutes:r}}function ee(e,t=new Date){let o=P(t),r=H(e,o)?t:R(t,-1),l=0;for(let s=0;s<400&&H(e,P(r));s+=1)l+=1,r=R(r,-1);return l}function Se(e,t){let o=[];for(let r=1;r<=36;r+=1){let l=ce(t,r),s=0;for(let i of l)H(e,i.dateKey)&&(s+=1);let n=s===0?0:s<=3?1:s<=7?2:3;o.push({period:r,count:s,level:n})}return o}function te(e,t=new Date){let o=new Date(t.getFullYear(),t.getMonth(),t.getDate(),0,0,0,0),r=Re(e);return Math.round((r.getTime()-o.getTime())/864e5)}function Te(e,t=new Date){var k;let o=new Date(t.getFullYear(),t.getMonth(),t.getDate(),0,0,0,0),r=o.getDay(),l=r===0?-6:1-r,s=R(o,l),n=["\u5468\u4E00","\u5468\u4E8C","\u5468\u4E09","\u5468\u56DB","\u5468\u4E94","\u5468\u516D","\u5468\u65E5"],i=[],c=0,u=0,v=0,y=0,h=0,w=new Map;for(let S=0;S<7;S+=1){let T=R(s,S),U=P(T),E=e.dailyLogs[U],N=!!E,F=N&&Array.isArray(E.doneIds)?E.doneIds.map(String):[],le=N&&E.manualStamp&&F.length===0?1:0,W=F.length+le,Z=Math.max(W,N&&Number(E.taskCount)||e.tasks.length),D=N?Math.max(0,Number(E.exp)||0):0,j=N?Math.max(0,Number(E.focusMinutes)||0):0,z=W>0||j>0;z&&(c+=1),u+=W,v+=Z,y+=D,h+=j;for(let J of F)w.set(J,(w.get(J)||0)+1);i.push({label:n[S],dateKey:U,dayNum:T.getDate(),doneCount:W,plannedCount:Z,stamped:z,exp:D,focusMinutes:j,stampType:N&&q.includes(E.stampType)&&E.stampType||q[S%q.length],isFuture:T.getTime()>o.getTime(),isToday:T.getTime()===o.getTime()})}let x=((k=e.tasks[0])==null?void 0:k.title)||"\u575A\u6301\u6BCF\u65E5\u5C0F\u76EE\u6807",f=0;for(let[S,T]of w.entries())if(T>f){f=T;let U=e.tasks.find(E=>E.id===S);U&&(x=U.title)}let m=G(e.totalExp),a=ee(e,t),p=de(t),d=Math.round(h/60*10)/10,b="\u300C\u4ECA\u5929\u4E5F\u6CA1\u5077\u61D2\uFF0C\u5956\u52B1\u672C\u55B5\u8E6D\u4F60\u4E00\u4E0B\u624B\u80CC\u3002\u300D";return c>=7?b="\u300C\u672C\u5468\u6EE1\u52E4\u5927\u6EE1\u8D2F\uFF01\u672C\u55B5\u5BA3\u5E03\u4F60\u5C31\u662F\u5DE5\u4F4D\u81EA\u5F8B\u51A0\u519B\u3002\u300D":c===0?b="\u300C\u5148\u4ECE\u4ECA\u5929\u6700\u5C0F\u7684\u4E00\u4EF6\u5C0F\u4E8B\u76D6\u7AE0\u5F00\u59CB\uFF0C\u672C\u55B5\u966A\u4F60\u3002\u300D":a>=5&&(b=`\u300C\u5DF2\u7ECF\u7A33\u7A33\u8FDE\u7B7E ${a} \u5929\u5566\uFF0C\u7EE7\u7EED\u4FDD\u6301\u8FD9\u4EFD\u677E\u5F1B\u8282\u594F\uFF01\u300D`),{periodNumber:p.period,levelInfo:m,streakDays:a,checkedDays:c,totalDoneItems:u,totalPlannedItems:v,weeklyExp:y,totalFocusMinutes:h,focusHours:d,days:i,bestHabitTitle:x,bestHabitCount:f,catQuote:b}}var fe=[{version:1,totalData:16,ecPerBlock:10,groups:[{count:1,dataCodewords:16}],alignments:[]},{version:2,totalData:28,ecPerBlock:16,groups:[{count:1,dataCodewords:28}],alignments:[6,18]},{version:3,totalData:44,ecPerBlock:26,groups:[{count:1,dataCodewords:44}],alignments:[6,22]},{version:4,totalData:64,ecPerBlock:18,groups:[{count:2,dataCodewords:32}],alignments:[6,26]},{version:5,totalData:86,ecPerBlock:24,groups:[{count:2,dataCodewords:43}],alignments:[6,30]},{version:6,totalData:108,ecPerBlock:16,groups:[{count:4,dataCodewords:27}],alignments:[6,34]},{version:7,totalData:124,ecPerBlock:18,groups:[{count:4,dataCodewords:31}],alignments:[6,22,38]},{version:8,totalData:154,ecPerBlock:22,groups:[{count:2,dataCodewords:38},{count:2,dataCodewords:39}],alignments:[6,24,42]},{version:9,totalData:182,ecPerBlock:22,groups:[{count:3,dataCodewords:36},{count:2,dataCodewords:37}],alignments:[6,26,46]},{version:10,totalData:216,ecPerBlock:26,groups:[{count:4,dataCodewords:43},{count:1,dataCodewords:44}],alignments:[6,28,50]}],V=new Uint8Array(512),be=new Uint8Array(256);(()=>{let e=1;for(let t=0;t<255;t+=1)V[t]=e,be[e]=t,e<<=1,e&256&&(e^=285);for(let t=255;t<512;t+=1)V[t]=V[t-255]})();function Me(e,t){return e===0||t===0?0:V[be[e]+be[t]]}function He(e){let t=new Uint8Array([1]);for(let o=0;o<e;o+=1){let r=new Uint8Array(t.length+1),l=V[o];for(let s=0;s<t.length;s+=1)r[s]^=t[s],r[s+1]^=Me(t[s],l);t=r}return t}function _e(e,t){let o=He(t),r=new Uint8Array(t);for(let l=0;l<e.length;l+=1){let s=e[l]^r[0];if(r.copyWithin(0,1),r[t-1]=0,s!==0)for(let n=0;n<t;n+=1)r[n]^=Me(o[n+1],s)}return r}function We(e){let t=0|e&7,o=t<<10;for(let r=14;r>=10;r-=1)o&1<<r&&(o^=1335<<r-10);return(t<<10|o)^21522}function Oe(e){let t=e<<12;for(let o=17;o>=12;o-=1)t&1<<o&&(t^=7973<<o-12);return e<<12|t}function Ye(e){for(let t of fe)if(4+(t.version<=9?8:16)+e*8<=t.totalData*8)return t;return fe[fe.length-1]}function Ge(e,t){let o=[],r=(a,p)=>{for(let d=p-1;d>=0;d-=1)o.push(a>>>d&1)},l=t.version<=9?8:16,s=Math.floor((t.totalData*8-4-l)/8),n=e.length>s?e.subarray(0,s):e;r(4,4),r(n.length,l);for(let a=0;a<n.length;a+=1)r(n[a],8);let i=t.totalData*8,c=Math.min(4,i-o.length);for(let a=0;a<c;a+=1)o.push(0);for(;o.length%8!==0;)o.push(0);let u=new Uint8Array(t.totalData),v=o.length/8;for(let a=0;a<v;a+=1){let p=0;for(let d=0;d<8;d+=1)p=p<<1|o[a*8+d];u[a]=p}let y=[236,17];for(let a=v,p=0;a<t.totalData;a+=1,p+=1)u[a]=y[p&1];let h=[],w=[],x=0;for(let a of t.groups)for(let p=0;p<a.count;p+=1){let d=u.subarray(x,x+a.dataCodewords);h.push(d),w.push(_e(d,t.ecPerBlock)),x+=a.dataCodewords}let f=[],m=Math.max(...h.map(a=>a.length));for(let a=0;a<m;a+=1)for(let p of h)a<p.length&&f.push(p[a]);for(let a=0;a<t.ecPerBlock;a+=1)for(let p of w)f.push(p[a]);return new Uint8Array(f)}function Ve(e,t,o){switch(e){case 0:return(t+o)%2===0;case 1:return t%2===0;case 2:return o%3===0;case 3:return(t+o)%3===0;case 4:return(Math.floor(t/2)+Math.floor(o/3))%2===0;case 5:return t*o%2+t*o%3===0;case 6:return(t*o%2+t*o%3)%2===0;default:return((t+o)%2+t*o%3)%2===0}}function Ke(e){let t=e.length,o=0;for(let i=0;i<t;i+=1){let c=1;for(let u=1;u<t;u+=1)e[i][u]===e[i][u-1]?(c+=1,c===5?o+=3:c>5&&(o+=1)):c=1}for(let i=0;i<t;i+=1){let c=1;for(let u=1;u<t;u+=1)e[u][i]===e[u-1][i]?(c+=1,c===5?o+=3:c>5&&(o+=1)):c=1}for(let i=0;i<t-1;i+=1)for(let c=0;c<t-1;c+=1){let u=e[i][c];u===e[i][c+1]&&u===e[i+1][c]&&u===e[i+1][c+1]&&(o+=3)}let r=(i,c)=>i(c)&&!i(c+1)&&i(c+2)&&i(c+3)&&i(c+4)&&!i(c+5)&&i(c+6)&&!i(c+7)&&!i(c+8)&&!i(c+9)&&!i(c+10),l=(i,c)=>!i(c)&&!i(c+1)&&!i(c+2)&&!i(c+3)&&i(c+4)&&!i(c+5)&&i(c+6)&&i(c+7)&&i(c+8)&&!i(c+9)&&i(c+10);for(let i=0;i<t;i+=1){let c=u=>e[i][u];for(let u=0;u<=t-11;u+=1)(r(c,u)||l(c,u))&&(o+=40)}for(let i=0;i<t;i+=1){let c=u=>e[u][i];for(let u=0;u<=t-11;u+=1)(r(c,u)||l(c,u))&&(o+=40)}let s=0;for(let i=0;i<t;i+=1)for(let c=0;c<t;c+=1)e[i][c]&&(s+=1);let n=s*100/(t*t);return o+=Math.floor(Math.abs(n-50)/5)*10,o}function Qe(e){let t=new TextEncoder().encode(e||"https://lingjidan.cn/"),o=Ye(t.length),r=17+o.version*4,l=Ge(t,o),s=Array.from({length:r},()=>Array(r).fill(!1)),n=Array.from({length:r},()=>Array(r).fill(!1)),i=(f,m,a)=>{f<0||m<0||f>=r||m>=r||(s[f][m]=!0,n[f][m]=a)},c=(f,m)=>{for(let a=-1;a<=7;a+=1)for(let p=-1;p<=7;p+=1){let d=f+a,b=m+p;if(d<0||b<0||d>=r||b>=r)continue;let S=a>=0&&a<=6&&p>=0&&p<=6&&(a===0||a===6||p===0||p===6||a>=2&&a<=4&&p>=2&&p<=4);i(d,b,S)}};c(0,0),c(0,r-7),c(r-7,0);for(let f=8;f<r-8;f+=1)i(6,f,f%2===0),i(f,6,f%2===0);let u=o.alignments;for(let f=0;f<u.length;f+=1)for(let m=0;m<u.length;m+=1){let a=u[f],p=u[m];if(!(f===0&&m===0||f===0&&m===u.length-1||f===u.length-1&&m===0))for(let d=-2;d<=2;d+=1)for(let b=-2;b<=2;b+=1){let k=Math.max(Math.abs(d),Math.abs(b));i(a+d,p+b,k!==1)}}for(let f=0;f<9;f+=1)f!==6&&(i(8,f,!1),i(f,8,!1));for(let f=0;f<8;f+=1)i(8,r-1-f,!1),i(r-1-f,8,!1);if(i(r-8,8,!0),o.version>=7){let f=Oe(o.version);for(let m=0;m<18;m+=1){let a=(f>>>m&1)===1,p=Math.floor(m/3),d=r-11+m%3;i(p,d,a),i(d,p,a)}}let v=0,y=l.length*8,h=!0;for(let f=r-1;f>=1;f-=2){f===6&&(f=5);for(let m=0;m<r;m+=1){let a=h?r-1-m:m;for(let p=0;p<2;p+=1){let d=f-p;if(s[a][d])continue;let b=!1;v<y&&(b=(l[v>>>3]>>>7-(v&7)&1)===1),n[a][d]=b,v+=1}}h=!h}let w=n,x=Number.POSITIVE_INFINITY;for(let f=0;f<8;f+=1){let m=n.map((d,b)=>d.map((k,S)=>s[b][S]?k:k!==Ve(f,b,S))),a=We(f);for(let d=0;d<=5;d+=1)m[8][d]=(a>>>14-d&1)===1;m[8][7]=(a>>>8&1)===1,m[8][8]=(a>>>7&1)===1,m[7][8]=(a>>>6&1)===1;for(let d=0;d<=5;d+=1)m[5-d][8]=(a>>>5-d&1)===1;for(let d=0;d<7;d+=1)m[r-1-d][8]=(a>>>14-d&1)===1;for(let d=0;d<8;d+=1)m[8][r-8+d]=(a>>>7-d&1)===1;let p=Ke(m);p<x&&(x=p,w=m)}return{size:r,version:o.version,modules:w}}function $e(e,t,o,r,l,s={}){let n=Qe(l),c=n.size+4*2,u=s.radius??14,v=s.darkColor||"#231C17",y=s.accentColor||"#C84F22",h=s.borderColor||"rgba(114, 86, 56, 0.22)",w=r/c,x=w>=2?Math.floor(w):w,f=x*n.size,m=t+(r-f)/2,a=o+(r-f)/2,p=x>=2?x:x+.12;e.save(),e.fillStyle="#FFFFFF",e.strokeStyle=h,e.lineWidth=2;let d=Math.min(u,r/2);e.beginPath(),e.moveTo(t+d,o),e.arcTo(t+r,o,t+r,o+r,d),e.arcTo(t+r,o+r,t,o+r,d),e.arcTo(t,o+r,t,o,d),e.arcTo(t,o,t+r,o,d),e.closePath(),e.fill(),e.stroke();for(let b=0;b<n.size;b+=1)for(let k=0;k<n.size;k+=1){if(!n.modules[b][k])continue;let S=b>=2&&b<=4&&k>=2&&k<=4||b>=2&&b<=4&&k>=n.size-5&&k<=n.size-3||b>=n.size-5&&b<=n.size-3&&k>=2&&k<=4;e.fillStyle=S?y:v,e.fillRect(m+k*x,a+b*x,p,p)}return e.restore(),n}var $='-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Microsoft YaHei UI", sans-serif';function M(e){return String(e??"").replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t]||t)}function K(e){return String(Math.max(0,Math.floor(Number(e)||0))).padStart(2,"0")}function Ee(e=new Date){return`${e.getFullYear()}-${K(e.getMonth()+1)}-${K(e.getDate())}`}function A(e,t,o,r,l,s){let n=Math.min(s,r/2,l/2);e.beginPath(),e.moveTo(t+n,o),e.arcTo(t+r,o,t+r,o+l,n),e.arcTo(t+r,o+l,t,o+l,n),e.arcTo(t,o+l,t,o,n),e.arcTo(t,o,t+r,o,n),e.closePath()}function De(e,t,o,r={}){let l=r.spacing??28,s=r.margin??36,n=r.radius??1.3;e.save(),e.fillStyle=r.color||"rgba(138, 108, 76, 0.08)";for(let i=s;i<o-s;i+=l)for(let c=s;c<t-s;c+=l)e.beginPath(),e.arc(c,i,n,0,Math.PI*2),e.fill();e.restore()}function ge(e,t,o,r=1,l="#E46835"){e.save(),e.translate(t,o),e.scale(r,r),e.fillStyle=l,e.beginPath(),e.ellipse(0,6,11,8.5,0,0,Math.PI*2),e.fill();for(let[s,n]of[[-11,-5],[-4,-10],[4,-10],[11,-5]])e.beginPath(),e.arc(s,n,3.8,0,Math.PI*2),e.fill();e.restore()}function Pe(e,t,o,r,l={}){let s=(l.deg??-8)*Math.PI/180,n=l.color||"#C94B1E",i=l.fillBg||"rgba(250, 246, 239, 0.72)",c=l.fontSize||19,u=l.minWidth||136,v=l.height||46;e.save(),e.translate(t,o),e.rotate(s),e.font=`800 ${c}px ${$}`;let y=Math.ceil(e.measureText(r).width),h=Math.max(u,y+34);i&&(e.fillStyle=i,A(e,-h/2,-v/2,h,v,10),e.fill()),e.strokeStyle=n,e.lineWidth=2.4,e.setLineDash([7,4]),A(e,-h/2,-v/2,h,v,10),e.stroke(),e.setLineDash([]),e.strokeStyle=n,e.globalAlpha=.52,e.lineWidth=1.2,A(e,-h/2+5,-v/2+5,h-10,v-10,7),e.stroke(),e.globalAlpha=1,e.fillStyle=n,e.textAlign="center",e.textBaseline="middle",e.fillText(r,0,1),e.restore()}function Ce(e){return!e||typeof Image>"u"?Promise.resolve(null):new Promise(t=>{let o=new Image;o.crossOrigin="anonymous",o.onload=()=>t(o),o.onerror=()=>t(null),o.src=e})}function Ae(e){var t,o,r,l;try{let s=(o=(t=e==null?void 0:e.pet)==null?void 0:t.getContext)==null?void 0:o.call(t),i=(((l=(r=e==null?void 0:e.pet)==null?void 0:r.renderCatPortrait)==null?void 0:l.call(r,s==null?void 0:s.breed,128,(s==null?void 0:s.collarColor)||"none"))||"").match(/src="([^"]+)"/);return i?i[1]:""}catch{return""}}function Ie(e){return new Promise((t,o)=>{e.toBlob(r=>{r?t(r):o(new Error("\u5BFC\u51FA\u56FE\u7247\u5931\u8D25"))},"image/png")})}function Xe(e,t){let o=URL.createObjectURL(e),r=document.createElement("a");r.href=o,r.download=t,document.body.appendChild(r),r.click(),r.remove(),window.setTimeout(()=>URL.revokeObjectURL(o),4e3)}async function Be(e,t,o,r=!1){var l;return!r&&((l=o==null?void 0:o.pet)!=null&&l.copyOrDownloadBlob)?o.pet.copyOrDownloadBlob(e,t):(Xe(e,t),"downloaded")}var Ze=new Uint32Array(256);(()=>{for(let e=0;e<256;e+=1){let t=e;for(let o=0;o<8;o+=1)t=(t&1)!==0?3988292384^t>>>1:t>>>1;Ze[e]=t>>>0}})();function Je(e,t,o,r,l,s=-6){e.save(),e.translate(t,o),e.rotate(s*Math.PI/180),e.strokeStyle=l,e.lineWidth=2.2,e.setLineDash([4,3]),e.beginPath(),e.arc(0,0,26,0,Math.PI*2),e.stroke(),e.setLineDash([]),e.fillStyle=l,e.strokeStyle=l,e.lineWidth=2.2,e.lineCap="round",e.lineJoin="round",r==="fish"?(e.beginPath(),e.moveTo(-13,0),e.quadraticCurveTo(-3,-10,7,-4),e.lineTo(14,-9),e.lineTo(14,9),e.lineTo(7,4),e.quadraticCurveTo(-3,10,-13,0),e.closePath(),e.globalAlpha=.2,e.fill(),e.globalAlpha=1,e.stroke(),e.beginPath(),e.arc(-6,-1.5,1.8,0,Math.PI*2),e.fill()):r==="coffee"?(A(e,-10,-4,16,13,4),e.globalAlpha=.18,e.fill(),e.globalAlpha=1,e.stroke(),e.beginPath(),e.arc(6,2,4.5,-Math.PI/2,Math.PI/2),e.stroke(),e.beginPath(),e.moveTo(-5,-9),e.lineTo(-5,-13),e.moveTo(1,-9),e.lineTo(1,-13),e.stroke()):r==="moon"?(e.beginPath(),e.arc(0,0,11.5,.55*Math.PI,1.85*Math.PI,!1),e.arc(5.5,-2.5,9.5,1.68*Math.PI,.72*Math.PI,!0),e.closePath(),e.globalAlpha=.24,e.fill(),e.globalAlpha=1,e.stroke()):ge(e,0,1,.82,l),e.restore()}function et(e,t,o,r){e.save(),e.translate(t,o),e.fillStyle="#FAF5EC",e.strokeStyle="#725638",e.lineWidth=3,e.beginPath(),e.moveTo(-r*.56,-r*.18),e.lineTo(-r*.62,-r*.72),e.lineTo(-r*.14,-r*.44),e.closePath(),e.fill(),e.stroke(),e.beginPath(),e.moveTo(r*.56,-r*.18),e.lineTo(r*.62,-r*.72),e.lineTo(r*.14,-r*.44),e.closePath(),e.fill(),e.stroke(),e.beginPath(),e.ellipse(0,6,r*.62,r*.52,0,0,Math.PI*2),e.fill(),e.stroke(),e.strokeStyle="#27201B",e.lineWidth=3.5,e.lineCap="round",e.beginPath(),e.arc(-22,0,10,Math.PI*1.15,Math.PI*1.85),e.stroke(),e.beginPath(),e.arc(22,0,10,Math.PI*1.15,Math.PI*1.85),e.stroke(),e.fillStyle="rgba(228, 104, 53, 0.28)",e.beginPath(),e.ellipse(-36,14,10,6,0,0,Math.PI*2),e.ellipse(36,14,10,6,0,0,Math.PI*2),e.fill(),e.strokeStyle="#725638",e.lineWidth=2.6,e.beginPath(),e.arc(-6,15,6,0,Math.PI),e.arc(6,15,6,0,Math.PI),e.stroke(),e.restore()}async function he(e,t,o={}){let r=o.scale===2?2:1,l=900,s=1200;e.width=l*r,e.height=s*r;let n=e.getContext("2d");n.save(),n.scale(r,r),n.fillStyle="#FAF6EF",n.fillRect(0,0,l,s),De(n,l,s,{spacing:28,margin:36,color:"rgba(138, 108, 76, 0.08)"}),n.strokeStyle="rgba(114, 86, 56, 0.22)",n.lineWidth=2.5,A(n,36,36,l-72,s-72,36),n.stroke(),n.textAlign="left",n.textBaseline="alphabetic",n.fillStyle="#B84417",n.font=`700 20px ${$}`,n.fillText(`MOMOYU HABIT \xB7 \u7B2C ${t.periodNumber} \u4E2A 10 \u5929`,72,114),Pe(n,748,110,"\u81EA\u5F8B\u76D6\u7AE0",{deg:-8,color:"#C94B1E",fillBg:"rgba(250, 246, 239, 0.76)",minWidth:136,height:48,fontSize:20}),n.textAlign="left",n.fillStyle="#76695E",n.font=`600 26px ${$}`,n.fillText("\u672C\u5468\u548C\u5C0F\u732B\u4E00\u8D77\u7A33\u7A33\u62FF\u4E0B",72,198);let i=`${t.checkedDays} \u5929`,c=t.checkedDays>=7?"\u5168\u52E4\u6253\u5361":t.checkedDays>0?"\u7A33\u7A33\u6253\u5361":"\u6574\u88C5\u51FA\u53D1";n.fillStyle="#E46835",n.font=`900 112px ${$}`,n.fillText(i,68,294);let u=n.measureText(i).width;n.fillStyle="#27201B",n.font=`800 34px ${$}`,n.fillText(c,68+u+20,290);let v=72,y=324,h=756,w=444;n.fillStyle="#F2EBE0",A(n,v,y,h,w,32),n.fill(),n.strokeStyle="rgba(114, 86, 56, 0.16)",n.lineWidth=1.5,n.stroke();let x=v+132,f=y+110;n.save(),n.fillStyle="#FAF6EF",n.beginPath(),n.arc(x,f,86,0,Math.PI*2),n.fill(),n.strokeStyle="rgba(228, 104, 53, 0.24)",n.lineWidth=2,n.stroke(),n.restore();let m=await Ce(o.catImageSrc||"");m?(n.save(),n.shadowColor="rgba(62, 40, 18, 0.12)",n.shadowBlur=14,n.shadowOffsetY=5,n.drawImage(m,x-96,f-96,192,192),n.restore()):et(n,x,f+4,82);let a=v+256,p=h-256-42,d=o.petName?`${o.petName} \xB7 `:"";n.textAlign="left",n.fillStyle="#27201B",n.font=`800 34px ${$}`,n.fillText(`Lv.${t.levelInfo.level} ${t.levelInfo.title}`,a,y+78);let b=y+104;n.fillStyle="rgba(114, 86, 56, 0.14)",A(n,a,b,p,14,7),n.fill();let k=Math.max(24,Math.round(p*t.levelInfo.progressPct/100));n.fillStyle="#E46835",A(n,a,b,k,14,7),n.fill(),n.fillStyle="#76695E",n.font=`600 22px ${$}`,n.fillText(`${d}\u672C\u5468\u5582\u51FA +${t.weeklyExp} \u7ECF\u9A8C \xB7 \u8FDE\u7EED ${t.streakDays} \u5929`,a,y+158);let S=y+218;n.strokeStyle="rgba(114, 86, 56, 0.24)",n.lineWidth=1.5,n.setLineDash([7,6]),n.beginPath(),n.moveTo(v+34,S),n.lineTo(v+h-34,S),n.stroke(),n.setLineDash([]);let T=86,U=116,E=14,N=v+Math.floor((h-(T*7+E*6))/2),F=S+26,le=[-7,5,-4,6,-8,4,-5];t.days.forEach((D,j)=>{let z=N+j*(T+E);if(n.fillStyle=D.stamped?"#FFFFFF":"rgba(250, 246, 239, 0.72)",A(n,z,F,T,U,16),n.fill(),n.strokeStyle=D.stamped?"rgba(228, 104, 53, 0.34)":D.isToday?"#E46835":"rgba(114, 86, 56, 0.18)",n.lineWidth=D.isToday&&!D.stamped?2:1.5,D.stamped||n.setLineDash([5,4]),A(n,z,F,T,U,16),n.stroke(),n.setLineDash([]),n.textAlign="center",n.fillStyle=D.stamped?"#27201B":"#76695E",n.font=`700 18px ${$}`,n.fillText(D.label,z+T/2,F+28),D.stamped){let J=j%3===2?"#2C8F5D":"#C94B1E";Je(n,z+T/2,F+74,D.stampType,J,le[j])}else n.fillStyle="rgba(114, 86, 56, 0.28)",n.font=`600 20px ${$}`,n.fillText(`${D.dayNum}`,z+T/2,F+80)}),n.textAlign="center",n.fillStyle="#27201B",n.font=`700 22px ${$}`;let W=t.focusHours>0?`${t.focusHours} \u5C0F\u65F6`:"0 \u5C0F\u65F6";n.fillText(`\u672C\u5468\u5B8C\u6210 ${t.totalDoneItems} / ${t.totalPlannedItems} \u9879 \xB7 \u684C\u89D2\u4E13\u6CE8 ${W}`,v+h/2,y+w-32),n.fillStyle="#FFFFFF",A(n,72,804,756,120,24),n.fill(),n.strokeStyle="rgba(114, 86, 56, 0.14)",n.lineWidth=1.5,n.stroke(),ge(n,118,864,1.05,"#E46835"),n.textAlign="left",n.fillStyle="#B84417",n.font=`700 20px ${$}`;let Z=t.bestHabitCount>0?`\u6700\u7A33\u4E60\u60EF \xB7 ${t.bestHabitTitle}\uFF08${t.bestHabitCount} / 7\uFF09`:`\u672C\u5468\u6838\u5FC3\u76EE\u6807 \xB7 ${t.bestHabitTitle}`;return n.fillText(Z,154,848),n.fillStyle="#27201B",n.font=`600 24px ${$}`,n.fillText(t.catQuote,154,892),n.strokeStyle="rgba(114, 86, 56, 0.18)",n.lineWidth=1.5,n.beginPath(),n.moveTo(72,978),n.lineTo(l-72,978),n.stroke(),n.textAlign="left",n.fillStyle="#27201B",n.font=`800 26px ${$}`,n.fillText("\u6478\u6478\u9C7C Momoyu \xB7 \u5C0F\u732B\u81EA\u5F8B\u6253\u5361\u672C",72,1046),n.fillStyle="#76695E",n.font=`600 20px ${$}`,n.fillText("\u7EAF\u672C\u5730\u514D\u767B\u5F55 \xB7 \u5B98\u7F51\u9886\u540C\u6B3E\u684C\u9762\u5C0F\u732B\uFF1Alingjidan.cn",72,1086),$e(n,732,1008,96,o.qrUrl||"https://lingjidan.cn",{radius:12,darkColor:"#27201B",accentColor:"#C94B1E"}),n.restore(),e}async function Le(e,t={}){let o=document.createElement("canvas");return await he(o,e,t),Ie(o)}var Fe="momoyu-wave1-plugin-styles";function qe(){if(typeof document>"u"||document.getElementById(Fe))return;let e=document.createElement("style");e.id=Fe,e.textContent=`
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
`,document.head.appendChild(e)}var ae="momoyu_plugin_corner_pin_v1",tt='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12M6 21h12M7 3v4.2c0 2.1 2.2 3.7 5 4.8 2.8-1.1 5-2.7 5-4.8V3M7 21v-4.2c0-2.1 2.2-3.7 5-4.8 2.8 1.1 5 2.7 5 4.8V21"/></svg>',Ue='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><ellipse cx="12" cy="15.5" rx="5.2" ry="4" fill="currentColor"/><circle cx="6.8" cy="10.2" r="2.1" fill="currentColor"/><circle cx="10.4" cy="7.6" r="2.2" fill="currentColor"/><circle cx="14.2" cy="7.6" r="2.2" fill="currentColor"/><circle cx="17.5" cy="10.4" r="2" fill="currentColor"/></svg>',ot='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12c2.8-4 7-5.2 11-3.2l4-2.8v12l-4-2.8c-4 2-8.2.8-11-3.2Z"/><circle cx="9.2" cy="11.2" r="1.1" fill="currentColor" stroke="none"/></svg>',nt='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9Z"/><path d="M16 10.5h1.8a2.5 2.5 0 0 1 0 5H16"/><path d="M8.5 5.5V4M12.5 5.5V4"/></svg>',rt='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z"/></svg>';function at(e){return e==="fish"?ot:e==="coffee"?nt:e==="moon"?rt:Ue}var g=pe(),ie=!1,Q=null,I="today",C=de().period,X=!1,oe=!1,_="",L=0,ne=25;function it(){qe();let e="momoyu-habit-rpg-styles";if(typeof document>"u"||document.getElementById(e))return;let t=document.createElement("style");t.id=e,t.textContent=`
.hb-hero {
  height: 76px;
  border-radius: 18px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  padding: 10px 11px;
  display: flex;
  align-items: center;
  gap: 10px;
}
.hb-avatar-box {
  position: relative;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--cp-card);
  border: 1.5px solid var(--cp-border-strong);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.hb-lv-badge {
  position: absolute;
  right: -3px;
  bottom: -2px;
  padding: 1px 5px;
  border-radius: 999px;
  background: #e46835;
  color: #ffffff;
  font-size: 9.5px;
  font-weight: 800;
  line-height: 1.3;
  box-shadow: 0 2px 5px rgba(180, 68, 23, 0.28);
}
.hb-hero-mid {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.hb-rank-title {
  font-size: 13.5px;
  font-weight: 800;
  color: var(--cp-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hb-exp-track {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: rgba(114, 86, 56, 0.14);
  overflow: hidden;
}
.hb-exp-fill {
  height: 100%;
  border-radius: 999px;
  background: #e46835;
  transition: width 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
.hb-hero-sub {
  font-size: 10.5px;
  font-weight: 650;
  color: var(--cp-ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hb-report-pill {
  appearance: none;
  height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--cp-card);
  border: 1px solid rgba(228, 104, 53, 0.36);
  color: #b84417;
  font: inherit;
  font-size: 11.5px;
  font-weight: 750;
  cursor: pointer;
  flex-shrink: 0;
  white-space: nowrap;
}
[data-momoyu-theme="dark"] .hb-report-pill,
[data-momoyu-theme="midnight"] .hb-report-pill,
[data-momoyu-theme="forest"] .hb-report-pill {
  color: #ffa275;
}
.hb-task-card {
  min-height: 52px;
  border-radius: 14px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  padding: 8px 10px;
  display: flex;
  align-items: center;
  gap: 9px;
  transition: border-color 160ms ease, background 160ms ease;
}
.hb-task-card.done {
  border-color: rgba(201, 75, 30, 0.32);
  background: rgba(228, 104, 53, 0.06);
}
.hb-stamp-slot {
  appearance: none;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 1.5px dashed var(--cp-border-strong);
  background: var(--cp-soft);
  color: transparent;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
  padding: 0;
  transition: transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1), border-color 140ms ease, background 140ms ease;
}
.hb-task-card.done .hb-stamp-slot {
  border-style: solid;
  border-color: #c94b1e;
  background: rgba(201, 75, 30, 0.14);
  color: #c94b1e;
  transform: rotate(-10deg) scale(1.04);
}
.hb-task-body {
  flex: 1;
  min-width: 0;
}
.hb-task-name {
  font-size: 13px;
  font-weight: 650;
  color: var(--cp-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hb-task-card.done .hb-task-name {
  text-decoration: line-through;
  opacity: 0.7;
}
.hb-task-exp {
  font-size: 11px;
  font-weight: 650;
  color: #b84417;
  margin-top: 1px;
}
[data-momoyu-theme="dark"] .hb-task-exp,
[data-momoyu-theme="midnight"] .hb-task-exp,
[data-momoyu-theme="forest"] .hb-task-exp {
  color: #ffa275;
}
.hb-focus-icon-btn {
  appearance: none;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
  padding: 0;
}
.hb-focus-icon-btn:hover {
  border-color: rgba(228, 104, 53, 0.45);
  color: #b84417;
}
.hb-add-dashed {
  appearance: none;
  width: 100%;
  height: 40px;
  border-radius: 13px;
  border: 1.5px dashed var(--cp-border-strong);
  background: transparent;
  color: var(--cp-ink-2);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.hb-add-dashed:hover {
  border-color: rgba(228, 104, 53, 0.45);
  color: var(--cp-ink);
}
.hb-focus-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 13px;
  background: rgba(228, 104, 53, 0.10);
  border: 1px solid rgba(228, 104, 53, 0.34);
}
.hb-ten-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
}
.hb-ten-slot {
  appearance: none;
  height: 54px;
  border-radius: 12px;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font: inherit;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  padding: 2px;
}
.hb-ten-slot.is-today {
  border: 1.5px dashed #e46835;
}
.hb-ten-slot.stamped {
  background: var(--cp-card);
  border: 1.5px solid rgba(201, 75, 30, 0.36);
  color: #c94b1e;
}
.hb-ten-slot.stamped.green {
  border-color: rgba(44, 143, 93, 0.38);
  color: #2c8f5d;
}
.hb-year-matrix {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 4px;
}
.hb-ym-cell {
  appearance: none;
  height: 16px;
  border-radius: 4px;
  border: 1px solid transparent;
  background: #efe7dc;
  cursor: pointer;
  padding: 0;
}
[data-momoyu-theme="dark"] .hb-ym-cell,
[data-momoyu-theme="midnight"] .hb-ym-cell,
[data-momoyu-theme="forest"] .hb-ym-cell {
  background: rgba(255, 228, 198, 0.10);
}
.hb-ym-cell.lv1 { background: #f5ceb8; }
.hb-ym-cell.lv2 { background: #ed9b73; }
.hb-ym-cell.lv3 { background: #e46835; }
.hb-ym-cell.selected {
  border-color: var(--cp-ink);
  box-shadow: 0 0 0 1px var(--cp-ink);
}
.hb-cd-hero {
  min-height: 84px;
  border-radius: 16px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  padding: 12px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.hb-cd-days {
  font-size: 34px;
  font-weight: 900;
  color: #e46835;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.hb-cd-sub-card {
  min-height: 52px;
  border-radius: 13px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  padding: 8px 11px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
`,document.head.appendChild(t)}async function me(e){if(!ie)return Q||(Q=(async()=>{let t=await e.storage.load(null);g=xe(t),ie=!0,ze(),e.ui.requestRerender()})().finally(()=>{Q=null}),Q)}async function B(e){await e.storage.save(g),ze()}function Ne(){return g.countdowns.find(e=>e.pinned)||g.countdowns[0]||null}function ze(){try{if(!g.pinToCorner){window.localStorage.removeItem(ae),window.dispatchEvent(new CustomEvent("momoyu-corner-pin-local",{detail:null}));return}let e=Ne();if(!e){window.localStorage.removeItem(ae);return}let t=te(e.targetDate),o=e.title.slice(0,6),l={pluginId:"cat-habit-rpg",text:(t>0?`\u8DDD${o}\u8FD8\u6709 ${t} \u5929`:t===0?`\u4ECA\u5929\u5C31\u662F${o}`:`${o}\u5DF2\u8FC7 ${Math.abs(t)} \u5929`).slice(0,14),updatedAt:Date.now()};window.localStorage.setItem(ae,JSON.stringify(l)),window.dispatchEvent(new CustomEvent("momoyu-corner-pin-local",{detail:l}))}catch{}}function ye(){if(!L)return"";let e=Math.max(0,Math.ceil((L-Date.now())/1e3)),t=Math.floor(e/60),o=e%60;return`${K(t)}:${K(o)}`}function re(){var e;try{(e=document.getElementById("cp-toast"))==null||e.classList.add("hidden")}catch{}}var lt={id:"cat-habit-rpg",version:"1.0.0",renderStatusStrip(e){me(e);let t=ee(g),o=Y(g,P());return L>Date.now()?`
        <div class="cp-plugin-strip" data-open-plugin="cat-habit-rpg">
          <div class="cp-plugin-strip-main">
            <span class="cp-plugin-strip-badge">\u81EA\u5F8B\u4E13\u6CE8</span>
            <strong id="cp-habit-strip-val" style="font-variant-numeric:tabular-nums;">${ye()} \xB7 ${M(_.slice(0,8))}</strong>
          </div>
          <span class="cp-plugin-strip-cta">\u6253\u5F00 \u203A</span>
        </div>`:o.doneIds.length>0||t>0?`
        <div class="cp-plugin-strip" data-open-plugin="cat-habit-rpg">
          <div class="cp-plugin-strip-main">
            <span class="cp-plugin-strip-badge">\u81EA\u5F8B\u6253\u5361</span>
            <strong id="cp-habit-strip-val">\u4ECA\u65E5 ${o.doneIds.length}/${g.tasks.length} \xB7 \u8FDE\u7B7E ${t} \u5929</strong>
          </div>
          <span class="cp-plugin-strip-cta">\u53BB\u76D6\u7AE0 \u203A</span>
        </div>`:null},bindStatusStrip(e,t){var o;(o=e.querySelector('[data-open-plugin="cat-habit-rpg"]'))==null||o.addEventListener("click",()=>t.ui.openPluginView("cat-habit-rpg"))},onTick(e){if(!ie){me(e);return}if(!L)return;if(Date.now()>=L){let s=ne,n=_||"\u684C\u89D2\u8F7B\u4E13\u6CE8";L=0,_="";let i=ue(g,s);g=i.state,B(e),e.pet.playSound("unlock"),e.pet.awardPoints(5,"\u81EA\u5F8B\u4E13\u6CE8\u5B8C\u6210"),e.pet.showToast(`\u4E13\u6CE8 ${s} \u5206\u949F\u5B8C\u6210\uFF01\u5C0F\u732B +${i.deltaExp} \u7ECF\u9A8C`),e.pet.showDesktopNotice(`\u4E13\u6CE8\u641E\u5B9A\u300C${n.slice(0,8)}\u300D+${i.deltaExp} \u7ECF\u9A8C`,2800),e.ui.requestRerender();return}let o=ye(),r=document.getElementById("cp-habit-strip-val");r&&(r.textContent=`${o} \xB7 ${_.slice(0,8)}`);let l=document.getElementById("hb-focus-clock");l&&(l.textContent=o)},renderView(e,t){if(it(),!ie){e.innerHTML='<div class="cp-card" style="text-align:center;padding:24px 12px;color:var(--cp-ink-2);">\u6B63\u5728\u644A\u5F00\u5C0F\u732B\u81EA\u5F8B\u6253\u5361\u672C\u2026</div>',me(t);return}let o=new Date,r=P(o),l=Y(g,r),s=G(g.totalExp),n=ee(g,o),i=t.pet.getContext(),c=t.pet.renderCatPortrait(i.breed,40,i.collarColor);if(I==="report"){this._renderReportView(e,t,i);return}let u=L>Date.now(),v="";if(I==="today"){let y=g.tasks.map(h=>{let w=l.doneIds.includes(h.id);return`
            <div class="hb-task-card ${w?"done":""}">
              <button type="button" class="hb-stamp-slot" data-hb-toggle="${M(h.id)}" aria-label="\u6253\u5361 ${M(h.title)}" aria-pressed="${w}">
                ${w?Ue:""}
              </button>
              <div class="hb-task-body">
                <div class="hb-task-name">${M(h.title)}</div>
                <div class="hb-task-exp">+${h.exp} \u7ECF\u9A8C${w?" \xB7 \u5DF2\u76D6\u7AE0":""}</div>
              </div>
              <button type="button" class="hb-focus-icon-btn" data-hb-focus="${M(h.id)}" title="\u5F00\u59CB 25 \u5206\u949F\u8F7B\u4E13\u6CE8" aria-label="\u5F00\u59CB 25 \u5206\u949F\u4E13\u6CE8">
                ${tt}
              </button>
              ${g.tasks.length>1?`<button type="button" class="w1-icon-del" data-hb-del-task="${M(h.id)}" title="\u79FB\u9664\u6B64\u6761" aria-label="\u79FB\u9664\u6B64\u6761">\xD7</button>`:""}
            </div>`}).join("");v=`
        ${u?`<div class="hb-focus-bar">
                <div style="min-width:0;">
                  <div style="font-size:11px;font-weight:700;color:#b84417;">\u684C\u89D2\u8F7B\u4E13\u6CE8\u4E2D \xB7 ${M(_.slice(0,10))}</div>
                  <div id="hb-focus-clock" style="font-size:18px;font-weight:850;font-variant-numeric:tabular-nums;color:var(--cp-ink);">${ye()}</div>
                </div>
                <div style="display:flex;gap:5px;">
                  <button type="button" class="cp-btn primary" id="btn-hb-focus-finish" style="padding:4px 10px;font-size:11px;">\u63D0\u524D\u5B8C\u6210</button>
                  <button type="button" class="cp-btn" id="btn-hb-focus-stop" style="padding:4px 8px;font-size:11px;">\u7ED3\u675F</button>
                </div>
              </div>`:""}
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${y}
        </div>
        ${X?`<div class="cp-card" style="gap:7px;">
                <div class="w1-field-label">
                  <span>\u6DFB\u4E00\u6761\u4ECA\u65E5\u5C0F\u76EE\u6807</span>
                  <button type="button" class="w1-icon-del" id="btn-hb-close-add" aria-label="\u6536\u8D77">\xD7</button>
                </div>
                <input type="text" class="w1-input" id="inp-hb-task-title" maxlength="16" placeholder="\u4F8B\u5982\uFF1A\u8BFB\u5B8C 20 \u9875\u4E66\u3001\u6563\u6B65 30 \u5206\u949F" />
                <div class="w1-row-between">
                  <span style="font-size:11px;color:var(--cp-ink-2);font-weight:650;">\u5B8C\u6210\u5956\u52B1</span>
                  <div style="display:flex;gap:4px;">
                    <button type="button" class="cp-chip active" data-hb-new-exp="15">+15 \u7ECF\u9A8C</button>
                    <button type="button" class="cp-chip" data-hb-new-exp="25">+25 \u7ECF\u9A8C</button>
                  </div>
                </div>
                <button type="button" class="cp-btn primary" id="btn-hb-save-task" style="width:100%;">\u52A0\u5165\u4ECA\u65E5\u6253\u5361</button>
                <div style="border-top:1px solid var(--cp-border);padding-top:7px;display:flex;flex-direction:column;gap:5px;">
                  <span style="font-size:10.5px;color:var(--cp-ink-2);font-weight:650;">\u6216\u4E00\u952E\u5957\u7528\u5FEB\u6377\u573A\u666F\u9884\u8BBE\uFF1A</span>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;">
                    ${se.map(h=>`<button type="button" class="cp-chip" data-hb-pack="${h.id}">${M(h.label)}</button>`).join("")}
                  </div>
                </div>
              </div>`:'<button type="button" class="hb-add-dashed" id="btn-hb-open-add">+ \u6DFB\u4E00\u6761\u4ECA\u65E5\u5C0F\u76EE\u6807</button>'}
      `}else if(I==="ten36"){let y=o.getFullYear(),h=ce(y,C),w=h.filter(a=>H(g,a.dateKey)).length,x=Se(g,y),f=g.periodGoals[String(C)]||"",m=[-6,4,-3,5,-5,3,-4,6,-5,4];v=`
        <div class="cp-card" style="gap:9px;">
          <div class="w1-row-between">
            <strong style="font-size:12.5px;color:var(--cp-ink);">\u7B2C ${C} \u4E2A 10 \u5929 \xB7 \u672C\u671F\u5DF2\u76D6 ${w} / 10 \u679A</strong>
            <div style="display:flex;gap:4px;">
              <button type="button" class="cp-btn" id="btn-hb-prev-p" style="padding:2px 8px;font-size:12px;" aria-label="\u4E0A\u4E00\u671F">\u2039</button>
              <button type="button" class="cp-btn" id="btn-hb-next-p" style="padding:2px 8px;font-size:12px;" aria-label="\u4E0B\u4E00\u671F">\u203A</button>
            </div>
          </div>

          <input type="text" class="w1-input" id="inp-hb-period-goal" maxlength="20" value="${M(f)}" placeholder="\u7ED9\u7B2C ${C} \u4E2A 10 \u5929\u5199\u53E5\u4E3B\u9898\uFF0C\u5982\uFF1A\u65E9\u7761\u4E0D\u71AC\u591C" />

          <div class="hb-ten-grid">
            ${h.map((a,p)=>{let d=H(g,a.dateKey),b=g.dailyLogs[a.dateKey],k=(b==null?void 0:b.stampType)||["paw","fish","coffee","moon"][p%4],S=a.dateKey===r,T=p%3===2;return`
                  <button type="button" class="hb-ten-slot ${d?"stamped":""} ${T?"green":""} ${S?"is-today":""}" data-hb-ten-date="${a.dateKey}" data-hb-ten-idx="${p}" title="${a.dateKey} \u70B9\u51FB\u76D6\u7AE0">
                    ${d?`<span style="display:inline-flex;transform:rotate(${m[p]}deg);">${at(k)}</span>`:`<span style="font-size:11.5px;font-weight:800;">${a.dayNum}</span>`}
                    <span style="font-size:9.5px;opacity:0.78;">${a.shortLabel}</span>
                  </button>`}).join("")}
          </div>
          <div style="font-size:10.5px;color:var(--cp-ink-2);">\u70B9\u4EFB\u610F\u65B9\u683C\u5373\u53EF\u624B\u5DE5\u538B\u76D6\u4E00\u679A\u5C0F\u732B\u6696\u7EB8\u5370\u7AE0</div>
        </div>

        <div class="cp-card" style="gap:7px;">
          <div class="w1-row-between">
            <span style="font-size:11.5px;font-weight:750;color:var(--cp-ink);">${y} \u5168\u5E74 36 \u671F\u70ED\u529B\u957F\u5377</span>
            <span style="font-size:10.5px;color:var(--cp-ink-2);">\u70B9\u8272\u5757\u56DE\u770B\u5BF9\u5E94\u671F</span>
          </div>
          <div class="hb-year-matrix">
            ${x.map(a=>`
                <button type="button" class="hb-ym-cell ${a.level?`lv${a.level}`:""} ${a.period===C?"selected":""}" data-hb-jump-p="${a.period}" title="\u7B2C ${a.period} \u4E2A 10 \u5929\uFF1A\u5DF2\u76D6 ${a.count}/10 \u679A" aria-label="\u7B2C ${a.period} \u4E2A 10 \u5929"></button>`).join("")}
          </div>
        </div>
      `}else{let y=Ne(),h=g.countdowns.filter(x=>x.id!==(y==null?void 0:y.id)).slice(0,3),w=y?te(y.targetDate,o):0;v=`
        ${y?`<div class="hb-cd-hero">
                <div style="min-width:0;flex:1;">
                  <span class="cp-breed-pill" style="background:var(--cp-accent-soft);color:var(--cp-accent);">\u7F6E\u9876\u4E3B\u76EE\u6807</span>
                  <div style="font-size:14px;font-weight:800;color:var(--cp-ink);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${M(y.title)}</div>
                  <div style="font-size:11px;color:var(--cp-ink-2);margin-top:2px;">\u76EE\u6807\u65E5 ${M(y.targetDate)}</div>
                </div>
                <div style="text-align:right;flex-shrink:0;">
                  <div class="hb-cd-days">${w>=0?w:Math.abs(w)}<span style="font-size:14px;font-weight:750;margin-left:2px;">\u5929</span></div>
                  <div style="font-size:10.5px;color:var(--cp-ink-2);margin-top:2px;">${w>0?"\u5269\u4F59\u51B2\u523A":w===0?"\u5C31\u662F\u4ECA\u5929":"\u5DF2\u8FC7\u53BB"}</div>
                </div>
              </div>`:""}

        <div class="cp-card" style="gap:7px;">
          <div class="w1-row-between">
            <div>
              <div style="font-size:12px;font-weight:750;color:var(--cp-ink);">\u9489\u5728\u684C\u89D2\u966A\u4F34</div>
              <div style="font-size:10.5px;color:var(--cp-ink-2);margin-top:1px;">\u5728\u684C\u9762\u5C0F\u732B\u5934\u9876\u8F7B\u663E 1 \u884C\u5012\u6570\uFF0C\u9047\u793C\u76D2\u81EA\u52A8\u8BA9\u4F4D</div>
            </div>
            <button type="button" class="cp-switch ${g.pinToCorner?"on":""}" id="btn-hb-pin-corner" aria-label="\u9489\u5728\u684C\u89D2\u966A\u4F34"></button>
          </div>
        </div>

        ${h.length>0?`<div style="display:flex;flex-direction:column;gap:6px;">
                ${h.map(x=>{let f=te(x.targetDate,o);return`
                      <div class="hb-cd-sub-card">
                        <div style="min-width:0;flex:1;">
                          <div style="font-size:12.5px;font-weight:700;color:var(--cp-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${M(x.title)}</div>
                          <div style="font-size:10.5px;color:var(--cp-ink-2);">${M(x.targetDate)}</div>
                        </div>
                        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                          <strong style="font-size:15px;font-weight:850;color:#b84417;font-variant-numeric:tabular-nums;">${f>=0?`${f} \u5929`:`\u8FC7 ${Math.abs(f)} \u5929`}</strong>
                          <button type="button" class="cp-chip" data-hb-pin-cd="${M(x.id)}" style="padding:2px 7px;font-size:10.5px;">\u7F6E\u9876</button>
                          <button type="button" class="w1-icon-del" data-hb-del-cd="${M(x.id)}" aria-label="\u5220\u9664">\xD7</button>
                        </div>
                      </div>`}).join("")}
              </div>`:""}

        ${oe?`<div class="cp-card" style="gap:7px;">
                <div class="w1-field-label">
                  <span>\u65B0\u589E\u91CD\u8981\u5012\u6570\u65E5</span>
                  <button type="button" class="w1-icon-del" id="btn-hb-close-cd" aria-label="\u6536\u8D77">\xD7</button>
                </div>
                <input type="text" class="w1-input" id="inp-hb-cd-title" maxlength="16" placeholder="\u4F8B\u5982\uFF1A\u7701\u8003\u7B14\u8BD5\u3001\u4F5C\u54C1\u96C6\u622A\u7A3F\u3001\u53D1\u85AA\u65E5" />
                <input type="date" class="w1-input" id="inp-hb-cd-date" value="${P(new Date(Date.now()+30*864e5))}" />
                <button type="button" class="cp-btn primary" id="btn-hb-save-cd" style="width:100%;">\u4FDD\u5B58\u5012\u6570\u65E5</button>
              </div>`:'<button type="button" class="hb-add-dashed" id="btn-hb-open-cd">+ \u65B0\u589E\u4E00\u4E2A\u684C\u89D2\u5012\u6570\u65E5</button>'}
      `}e.innerHTML=`
      <div class="w1-root">
        <div class="cp-room-bar">
          <button type="button" class="cp-back-btn" id="btn-hb-back">\u2039 \u767E\u5B9D\u7BB1</button>
          <span class="w1-trust-pill"><span class="w1-trust-dot"></span>\u7EAF\u672C\u5730 \xB7 \u96F6\u4E0A\u4F20</span>
        </div>

        <div class="hb-hero">
          <div class="hb-avatar-box">
            ${c}
            <span class="hb-lv-badge">Lv.${s.level}</span>
          </div>
          <div class="hb-hero-mid">
            <div class="hb-rank-title">Lv.${s.level} ${M(s.title)}</div>
            <div class="hb-exp-track">
              <div class="hb-exp-fill" style="width:${s.progressPct}%;"></div>
            </div>
            <div class="hb-hero-sub">\u4ECA\u65E5 +${l.exp} \u7ECF\u9A8C \xB7 \u8FDE\u7B7E ${n} \u5929</div>
          </div>
          <button type="button" class="hb-report-pill" id="btn-hb-open-report">\u5468\u62A5\u5361</button>
        </div>

        <div class="w1-tabs" role="tablist">
          <button type="button" class="w1-tab ${I==="today"?"active":""}" data-hb-tab="today" role="tab" aria-selected="${I==="today"}">\u4ECA\u65E5\u6253\u5361</button>
          <button type="button" class="w1-tab ${I==="ten36"?"active":""}" data-hb-tab="ten36" role="tab" aria-selected="${I==="ten36"}">36\u4E2A10\u5929</button>
          <button type="button" class="w1-tab ${I==="countdown"?"active":""}" data-hb-tab="countdown" role="tab" aria-selected="${I==="countdown"}">\u684C\u89D2\u5012\u6570</button>
        </div>

        ${v}
      </div>
    `,this._bindMainEvents(e,t)},_renderReportView(e,t,o){var i,c,u;let r=Te(g);e.innerHTML=`
      <div class="w1-shell">
        <div class="cp-room-bar" style="flex-shrink:0;">
          <button type="button" class="cp-back-btn w1-nowrap" id="btn-hb-report-back">\u2039 \u8FD4\u56DE\u6253\u5361\u672C</button>
          <span class="w1-trust-pill"><span class="w1-trust-dot"></span>\u672C\u5468\u81EA\u5F8B\u6218\u62A5</span>
        </div>
        <div class="w1-scroll-body">
          <div class="w1-preview-wrap">
            <canvas id="hb-report-preview" class="w1-preview-canvas" width="900" height="1200" style="max-width:210px;"></canvas>
            <div style="font-size:11px;color:var(--cp-ink-2);text-align:center;">
              900 \xD7 1200 \u7AD6\u7248\u6696\u7EB8\u6218\u62A5 \xB7 \u6570\u636E\u81EA\u52A8\u6C47\u603B\u96F6\u7A7F\u5E2E
            </div>
          </div>
        </div>
        <div class="w1-act-bar">
          <button type="button" class="cp-btn primary" id="btn-hb-save-png">\u4FDD\u5B58 3:4 \u6218\u62A5\u5361</button>
          <button type="button" class="cp-btn" id="btn-hb-copy-png">\u590D\u5236\u56FE\u7247</button>
        </div>
      </div>
    `;let l=e.querySelector("#hb-report-preview"),s=Ae(t);l&&he(l,r,{catImageSrc:s,petName:o.petName||"\u6478\u6478\u9C7C",qrUrl:"https://lingjidan.cn"}),(i=e.querySelector("#btn-hb-report-back"))==null||i.addEventListener("click",()=>{re(),I="today",t.ui.requestRerender()});let n=async v=>{try{let y=await Le(r,{catImageSrc:s,petName:o.petName||"\u6478\u6478\u9C7C",qrUrl:"https://lingjidan.cn"}),h=await Be(y,`\u6478\u6478\u9C7C\u672C\u5468\u81EA\u5F8B\u6218\u62A5-${Ee()}.png`,t,v);t.pet.playSound("bell"),t.pet.showToast(h==="copied"?"\u6218\u62A5\u5361\u5DF2\u590D\u5236\uFF0C\u76F4\u63A5\u7C98\u8D34\u53D1\u670B\u53CB\u5708/\u5C0F\u7EA2\u4E66":"\u672C\u5468\u81EA\u5F8B\u6218\u62A5\u5DF2\u4FDD\u5B58")}catch(y){t.pet.showToast(`\u5BFC\u51FA\u5931\u8D25\uFF1A${y instanceof Error?y.message:String(y)}`,!0)}};(c=e.querySelector("#btn-hb-save-png"))==null||c.addEventListener("click",()=>void n(!0)),(u=e.querySelector("#btn-hb-copy-png"))==null||u.addEventListener("click",()=>void n(!1))},_bindMainEvents(e,t){var r,l,s,n,i,c,u,v,y,h,w,x,f,m;(r=e.querySelector("#btn-hb-back"))==null||r.addEventListener("click",()=>{re(),t.ui.goBackToToolbox()}),(l=e.querySelector("#btn-hb-open-report"))==null||l.addEventListener("click",()=>{re(),I="report",t.ui.requestRerender()}),e.querySelectorAll("[data-hb-tab]").forEach(a=>{a.addEventListener("click",()=>{re(),I=a.getAttribute("data-hb-tab")||"today",t.ui.requestRerender()})});let o=15;e.querySelectorAll("[data-hb-new-exp]").forEach(a=>{a.addEventListener("click",()=>{o=Number(a.getAttribute("data-hb-new-exp"))||15,e.querySelectorAll("[data-hb-new-exp]").forEach(p=>p.classList.remove("active")),a.classList.add("active")})}),e.querySelectorAll("[data-hb-toggle]").forEach(a=>{a.addEventListener("click",()=>{let p=a.getAttribute("data-hb-toggle");if(!p)return;let d=G(g.totalExp).level,b=we(g,p);if(g=b.state,B(t),b.checked){let k=G(g.totalExp).level;t.pet.playSound(k>d?"unlock":"bell"),t.pet.awardPoints(2,"\u81EA\u5F8B\u6253\u5361\u76D6\u7AE0");let S=k>d?`\u5347\u7EA7\u5230 Lv.${k}\uFF01\u5543\u6389\u5C0F\u9C7C\u5E72 +${b.deltaExp} \u7ECF\u9A8C`:`\u5543\u6389\u5C0F\u9C7C\u5E72 +${b.deltaExp} \u7ECF\u9A8C`;t.pet.showDesktopNotice(S,2200),t.pet.showToast(S)}else t.pet.playSound("boop");t.ui.requestRerender()})}),e.querySelectorAll("[data-hb-focus]").forEach(a=>{a.addEventListener("click",()=>{let p=a.getAttribute("data-hb-focus"),d=g.tasks.find(b=>b.id===p);_=(d==null?void 0:d.title)||"\u684C\u89D2\u8F7B\u4E13\u6CE8",ne=25,L=Date.now()+ne*60*1e3,t.pet.playSound("boop"),t.pet.showDesktopNotice("\u5F00\u542F 25 \u5206\u949F\u8F7B\u4E13\u6CE8\uFF0C\u5C0F\u732B\u966A\u4F60",2400),t.ui.requestRerender()})}),(s=e.querySelector("#btn-hb-focus-finish"))==null||s.addEventListener("click",()=>{let a=Math.max(1,Math.round((ne*60*1e3-Math.max(0,L-Date.now()))/6e4));L=0;let p=ue(g,a);g=p.state,B(t),t.pet.playSound("unlock"),t.pet.awardPoints(3,"\u5B8C\u6210\u684C\u89D2\u4E13\u6CE8"),t.pet.showDesktopNotice(`\u4E13\u6CE8 ${a} \u5206\u949F\uFF01\u5C0F\u732B +${p.deltaExp} \u7ECF\u9A8C`,2400),t.ui.requestRerender()}),(n=e.querySelector("#btn-hb-focus-stop"))==null||n.addEventListener("click",()=>{L=0,_="",t.ui.requestRerender()}),e.querySelectorAll("[data-hb-del-task]").forEach(a=>{a.addEventListener("click",()=>{let p=a.getAttribute("data-hb-del-task");!p||g.tasks.length<=1||(g={...g,tasks:g.tasks.filter(d=>d.id!==p)},B(t),t.ui.requestRerender())})}),(i=e.querySelector("#btn-hb-open-add"))==null||i.addEventListener("click",()=>{X=!0,t.ui.requestRerender()}),(c=e.querySelector("#btn-hb-close-add"))==null||c.addEventListener("click",()=>{X=!1,t.ui.requestRerender()}),(u=e.querySelector("#btn-hb-save-task"))==null||u.addEventListener("click",()=>{let a=e.querySelector("#inp-hb-task-title"),p=String((a==null?void 0:a.value)||"").trim().slice(0,16);if(!p){t.pet.showToast("\u8BF7\u5148\u5199\u4E00\u53E5\u4ECA\u65E5\u5C0F\u76EE\u6807",!0);return}let d=`t-${Date.now().toString(36)}`,b=["paw","fish","coffee","moon"];g={...g,tasks:[...g.tasks,{id:d,title:p,exp:o,stampType:b[g.tasks.length%4]}]},X=!1,B(t),t.pet.playSound("boop"),t.ui.requestRerender()}),e.querySelectorAll("[data-hb-pack]").forEach(a=>{a.addEventListener("click",()=>{let p=a.getAttribute("data-hb-pack"),d=se.find(b=>b.id===p);d&&(g={...g,tasks:d.tasks.map((b,k)=>({id:`p-${d.id}-${k+1}`,title:b.title,exp:b.exp,stampType:b.stampType}))},X=!1,B(t),t.pet.playSound("bell"),t.pet.showToast(`\u5DF2\u5207\u6362\u300C${d.label}\u300D3 \u6761\u793A\u8303\u76EE\u6807`),t.ui.requestRerender())})}),(v=e.querySelector("#btn-hb-prev-p"))==null||v.addEventListener("click",()=>{C=C<=1?36:C-1,t.ui.requestRerender()}),(y=e.querySelector("#btn-hb-next-p"))==null||y.addEventListener("click",()=>{C=C>=36?1:C+1,t.ui.requestRerender()}),(h=e.querySelector("#inp-hb-period-goal"))==null||h.addEventListener("change",a=>{var d;let p=String(((d=a.target)==null?void 0:d.value)||"").trim().slice(0,20);g={...g,periodGoals:{...g.periodGoals,[String(C)]:p}},B(t)}),e.querySelectorAll("[data-hb-ten-date]").forEach(a=>{a.addEventListener("click",()=>{let p=a.getAttribute("data-hb-ten-date"),d=Number(a.getAttribute("data-hb-ten-idx")||"0");if(!p)return;let b=ke(g,p,d);if(b.lockedByTasks){t.pet.showToast("\u8FD9\u4E00\u5929\u5DF2\u5B8C\u6210\u4ECA\u65E5\u4EFB\u52A1\u6253\u5361\uFF0C\u5982\u9700\u4FEE\u6539\u8BF7\u56DE\u300C\u4ECA\u65E5\u6253\u5361\u300D");return}g=b.state,B(t),b.stamped?(t.pet.playSound("bell"),t.pet.showDesktopNotice(`10 \u5929\u96C6\u7AE0\u76D6\u597D\u5566 +${b.deltaExp} \u7ECF\u9A8C`,2e3)):t.pet.playSound("boop"),t.ui.requestRerender()})}),e.querySelectorAll("[data-hb-jump-p]").forEach(a=>{a.addEventListener("click",()=>{C=Number(a.getAttribute("data-hb-jump-p")||"1"),t.ui.requestRerender()})}),(w=e.querySelector("#btn-hb-pin-corner"))==null||w.addEventListener("click",()=>{g={...g,pinToCorner:!g.pinToCorner},B(t),t.pet.playSound("boop"),t.pet.showToast(g.pinToCorner?"\u5DF2\u9489\u5728\u684C\u9762\u5C0F\u732B\u5934\u9876\uFF0C\u9047\u793C\u76D2\u81EA\u52A8\u8BA9\u4F4D":"\u5DF2\u53D6\u6D88\u684C\u89D2\u966A\u4F34\u80F6\u56CA"),t.ui.requestRerender()}),e.querySelectorAll("[data-hb-pin-cd]").forEach(a=>{a.addEventListener("click",()=>{let p=a.getAttribute("data-hb-pin-cd");g={...g,countdowns:g.countdowns.map(d=>({...d,pinned:d.id===p}))},B(t),t.pet.playSound("boop"),t.ui.requestRerender()})}),e.querySelectorAll("[data-hb-del-cd]").forEach(a=>{a.addEventListener("click",()=>{let p=a.getAttribute("data-hb-del-cd");if(g.countdowns.length<=1)return;let d=g.countdowns.filter(b=>b.id!==p);!d.some(b=>b.pinned)&&d[0]&&(d[0].pinned=!0),g={...g,countdowns:d},B(t),t.ui.requestRerender()})}),(x=e.querySelector("#btn-hb-open-cd"))==null||x.addEventListener("click",()=>{oe=!0,t.ui.requestRerender()}),(f=e.querySelector("#btn-hb-close-cd"))==null||f.addEventListener("click",()=>{oe=!1,t.ui.requestRerender()}),(m=e.querySelector("#btn-hb-save-cd"))==null||m.addEventListener("click",()=>{var d,b;let a=String(((d=e.querySelector("#inp-hb-cd-title"))==null?void 0:d.value)||"").trim().slice(0,16),p=String(((b=e.querySelector("#inp-hb-cd-date"))==null?void 0:b.value)||"").trim();if(!a||!/^\d{4}-\d{2}-\d{2}$/.test(p)){t.pet.showToast("\u8BF7\u586B\u597D\u76EE\u6807\u540D\u79F0\u4E0E\u65E5\u671F",!0);return}g={...g,countdowns:[...g.countdowns.slice(0,5),{id:`cd-${Date.now().toString(36)}`,title:a,targetDate:p,pinned:!1}]},oe=!1,B(t),t.pet.playSound("bell"),t.ui.requestRerender()})},async onDisable(){L=0;try{window.localStorage.removeItem(ae),window.dispatchEvent(new CustomEvent("momoyu-corner-pin-local",{detail:null}))}catch{}}},vt=lt;export{vt as default};
