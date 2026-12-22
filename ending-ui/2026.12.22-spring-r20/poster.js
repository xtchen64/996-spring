import {pickTitle,titles} from './titles.js';
import {endingCopy} from './ending-copy.js';

export const POSTER_VERSION='poster-v7-wealth';
export const PLAY_URL='https://xtchen64.github.io/996-spring/';
export function displayFinancial(g){
 const finite=(value,fallback)=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))?Number(value):fallback;
 const originalCash=finite(g.state?.c,0),f=g.financial||{};
 return {total_assets:finite(f.total_assets,originalCash),cash:finite(f.cash,originalCash),stock_value:finite(f.stock_value,0),reserved_cash:finite(f.reserved_cash,0),future_debt:finite(f.future_debt,0)};
}
export function buildPosterModel(g){
 const ending=endingCopy[g.ending];if(!ending)throw new Error('Unknown ending: '+g.ending);
 const title=g.qa_preview&&g.qa_representative?titles.find(t=>t.id===ending.titleId):pickTitle(g);
 return {brand:'《996：明天还要上班》',category:'职场生存模拟器',season:g.quarter||'春季',title:title.name,titleId:title.id,quote:title.id==='absence-regular'?`这周有${(g.commands||[]).filter(c=>c==='skip_work').length}天，公司没见到我。`:(g.ending==='quit'&&g.day!==1?'下次开会，不用算我。':ending.quote),ending:ending.label,endingKey:g.ending,day:g.day,rank:g.rank||(g.promoted?'Senior':'Junior'),cash:g.state.c,financial:displayFinancial(g),stats:{...g.state},artKey:ending.artKey||g.ending,playUrl:PLAY_URL};
}
const P={paper:'#f2ecd8',ink:'#173f36',red:'#ad4433',gold:'#af8c49',muted:'#807c65',line:'#ccc1a0',sage:'#718675',amber:'#b48c45',danger:'#ad4433'};
const ATTRS=[['体魄','b',10],['精神','s',10],['能力','a',20],['人际','r',20],['道德','m',20]];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function ramp(ratio,dark=false){
 const stops=dark?[[155,61,50],[143,107,40],[49,91,64]]:[[178,73,58],[198,158,76],[88,132,100]];
 const p=clamp(ratio,0,1)*2,i=Math.min(1,Math.floor(p)),t=p-i;
 return 'rgb('+stops[i].map((a,j)=>Math.round(a+(stops[i+1][j]-a)*t)).join(',')+')';
}

export function createPosterRenderer(canvas,assets){
 const ctx=canvas.getContext('2d');let records=[],regions={},warnings=[];
 canvas.width=1200;canvas.height=1600;
 function font(size,family='PosterBlack',weight=900){ctx.font=`${weight} ${size}px ${family}`;ctx.letterSpacing='0px';}
 function width(s,size,family='PosterBlack',weight=900){font(size,family,weight);return ctx.measureText(s).width;}
 function text(s,x,baseline,size,{color=P.ink,family='PosterBlack',weight=900,align='left',role='text'}={}){
  ctx.save();font(size,family,weight);ctx.textBaseline='alphabetic';ctx.textAlign=align;ctx.fillStyle=color;const m=ctx.measureText(s);ctx.fillText(s,x,baseline);
  const matrix=ctx.getTransform();const left=x-m.actualBoundingBoxLeft,top=baseline-m.actualBoundingBoxAscent,right=x+m.actualBoundingBoxRight,bottom=baseline+m.actualBoundingBoxDescent;
  const corners=[[left,top],[right,top],[right,bottom],[left,bottom]].map(([a,b])=>matrix.transformPoint({x:a,y:b}));const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y);
  records.push({text:s,role,size,family,x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)});ctx.restore();return m;
 }
 function fill(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
 function rule(x1,y1,x2,y2,color=P.line,weight=1.5){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.stroke();}
 function fit(s,maxWidth,maxSize,minSize=32,family='PosterBlack'){let n=maxSize;while(n>minSize&&width(s,n,family)>maxWidth)n--;if(width(s,n,family)>maxWidth)warnings.push('Text cannot fit: '+s);return n;}
 function wrap(s,size,maxWidth,family='PosterBlack'){
  const lines=[];let row='';for(const c of [...s]){if(c==='\n'){lines.push(row);row='';continue;}if(row&&width(row+c,size,family)>maxWidth){if(/[，。！？、；：」》）]/u.test(c)){row+=c;lines.push(row);row='';}else{lines.push(row);row=c;}}else row+=c;}if(row)lines.push(row);return lines;
 }
 function paragraph(s,{maxWidth,maxSize,minSize=42,maxLines=2}){for(let size=maxSize;size>=minSize;size--){const lines=wrap(s,size,maxWidth);if(lines.length<=maxLines&&lines.every(l=>width(l,size)<=maxWidth))return{size,lines,lineHeight:Math.round(size*1.25)};}const size=minSize,lines=wrap(s,size,maxWidth);if(lines.length>3)warnings.push('Copy exceeds three-line poster budget');return{size,lines,lineHeight:Math.round(size*1.23)};}
 function roughUnderline(x,y,w){ctx.save();ctx.strokeStyle=P.red;ctx.lineCap='round';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(x,y+4);ctx.quadraticCurveTo(x+w*.4,y-6,x+w,y);ctx.stroke();ctx.globalAlpha=.55;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+w*.08,y+9);ctx.quadraticCurveTo(x+w*.55,y+1,x+w*.96,y+8);ctx.stroke();ctx.restore();}
 function laurel(x,y,mirror=1){ctx.save();ctx.translate(x,y);ctx.scale(mirror*.78,.78);ctx.strokeStyle=P.gold;ctx.fillStyle=P.gold;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(24,62);ctx.quadraticCurveTo(-18,8,7,-64);ctx.stroke();for(let i=0;i<6;i++){const a=i/5,py=45-a*102,px=5-12*Math.sin(a*Math.PI);ctx.save();ctx.translate(px,py);ctx.rotate(-.65);ctx.beginPath();ctx.ellipse(-10,-4,6,16,0,0,Math.PI*2);ctx.fill();ctx.restore();ctx.save();ctx.translate(px+3,py-9);ctx.rotate(.65);ctx.beginPath();ctx.ellipse(9,-3,5,13,0,0,Math.PI*2);ctx.fill();ctx.restore();}ctx.restore();}
 function cover(image,x,y,w,h){const scale=Math.max(w/image.width,h/image.height),sw=w/scale,sh=h/scale;ctx.drawImage(image,(image.width-sw)*.5,(image.height-sh)*.17,sw,sh,x,y,w,h);}
 function paper(){fill(0,0,1200,1600,P.paper);ctx.save();ctx.globalAlpha=.075;let seed=996;for(let i=0;i<3700;i++){seed=(seed*1664525+1013904223)>>>0;const x=seed%1200;seed=(seed*1664525+1013904223)>>>0;const y=seed%1600;fill(x,y,i%4===0?2:1,1,P.gold);}ctx.restore();rule(37,26,79,26,P.gold);rule(37,26,37,61,P.gold);rule(1121,1574,1163,1574,P.gold);rule(1163,1539,1163,1574,P.gold);}
 function qr(x,y,size){const matrix=assets.qr,n=matrix.length,unit=size/n;fill(x,y,size,size,'#fff');for(let j=0;j<n;j++)for(let i=0;i<n;i++)if(matrix[j][i]==='1')fill(x+i*unit,y+j*unit,unit,unit,'#000');}
 function draw(model){
  ctx.setTransform(1,0,0,1,0,0);records=[];regions={};warnings=[];paper();const dataTop=1048;
  // Compact brand: game name is the brand, category is secondary.
  text(model.brand,64,72,40,{role:'brand'});text(model.category,1136,69,25,{family:'Body',weight:400,align:'right',color:P.muted,role:'category'});rule(64,106,1136,106,P.red,2);
  text(`${model.season} · 本轮称号`,600,153,27,{family:'Body',weight:400,align:'center',color:P.muted,role:'title-label'});
  const titleSize=fit(model.title,992,model.title.length<=5?160:144,72);const title={size:titleSize,lines:[model.title],lineHeight:Math.round(titleSize*1.2)};
  const titleTop=185;const titleHeight=title.size+(title.lines.length-1)*title.lineHeight;let titleBase=titleTop+title.size*.82;
  title.lines.forEach((line,i)=>text(line,600,titleBase+i*title.lineHeight,title.size,{align:'center',color:P.red,role:'achievement'}));
  const titleBottom=Math.max(...records.filter(r=>r.role==='achievement').map(r=>r.y+r.height));
  if(title.lines.length===1){laurel(88,260,1);laurel(1112,260,-1);}
  const quote=paragraph(model.quote,{maxWidth:1032,maxSize:Math.min(64,title.size-12),minSize:40,maxLines:2});const quoteHeight=quote.lines.length*quote.lineHeight;
  const imageTop=Math.max(354,titleBottom+28),imageBottom=Math.min(886,dataTop-quoteHeight-64),imageHeight=imageBottom-imageTop;
  if(imageHeight<300)warnings.push('Hero illustration below minimum height');
  const art=assets.art[model.artKey];if(!art)throw new Error('Illustration not yet adapted for ending: '+model.artKey);
  // A print with an offset shadow and a local, slightly tilted ending label.
  fill(70,imageTop+7,1072,imageHeight,'#c9bea0');fill(58,imageTop-6,1084,imageHeight+12,'#faf6e9');cover(art,64,imageTop,1072,imageHeight);
  regions.illustration={x:64,y:imageTop,width:1072,height:imageHeight};
  const label=`第${model.day}天 · ${model.ending}`;const labelSize=fit(label,500,46,32,'Body');const labelWidth=width(label,labelSize,'Body',700)+58;
  ctx.save();ctx.translate(84,imageBottom-78);ctx.rotate(-.022);fill(-3,5,labelWidth+6,77,'#eadfbd');fill(0,0,labelWidth,72,P.ink);text(label,28,51,labelSize,{family:'Body',weight:700,color:P.paper,role:'ending'});ctx.restore();
  const quoteTop=imageBottom+44;const firstQuoteBase=quoteTop+quote.size*.88;quote.lines.forEach((line,i)=>text(line,600,firstQuoteBase+i*quote.lineHeight,quote.size,{align:'center',role:'quote'}));
  const quoteBottom=Math.max(...records.filter(r=>r.role==='quote').map(r=>r.y+r.height));const lastWidth=width(quote.lines.at(-1),quote.size);roughUnderline(600-lastWidth*.28,quoteBottom+10,lastWidth*.57);
  // Three genuinely equal columns, common label/number baselines.
  const columnWidth=1072/3;rule(64,dataTop,1136,dataTop,P.line,1.5);
  const core=[['本轮生存',`${model.day} 天`],['最终职级',model.rank],['总资产',`¥${Number(model.financial?.total_assets??model.cash).toLocaleString('en-US')}`]];
  const columnSizes=core.map(([,value])=>fit(value,columnWidth-34,Math.min(78,title.size-6),34));
  core.forEach(([label,value],i)=>{const center=64+columnWidth*(i+.5);text(label,center,1089,27,{family:'Body',weight:400,align:'center',color:P.muted,role:'core-label'});text(value,center,1170,columnSizes[i],{align:'center',role:'core-value'});if(i)rule(64+columnWidth*i,1066,64+columnWidth*i,1182,P.line);});
  regions.core={x:64,y:dataTop,width:1072,height:136};
  // Label, value and bar each have their own aligned row and inner padding.
  const gap=28,cell=(1072-gap*4)/5;
  ATTRS.forEach(([label,key,max],i)=>{const x=64+i*(cell+gap),center=x+cell/2,value=model.stats[key]??0,ratio=clamp(value/max,0,1),barWidth=cell-32;
   text(label,center,1225,30,{family:'Body',weight:400,align:'center',role:'attribute-label'});
   text(`${value}/${max}`,center,1266,30,{color:ramp(ratio,true),align:'center',role:'attribute-value'});
   fill(x+16,1286,barWidth,12,'#dbd1b6');fill(x+16,1286,barWidth*ratio,12,ramp(ratio));});
  regions.attributes={x:64,y:1197,width:1072,height:107};
  // The QR is part of the invitation, separated completely from attributes.
  const footer={x:64,y:1324,width:1072,height:244};fill(footer.x,footer.y,footer.width,footer.height,P.ink);regions.invitation=footer;
  const qrSize=234,qrY=footer.y+(footer.height-qrSize)/2,qrX=footer.x+footer.width-qrSize-10;qr(qrX,qrY,qrSize);regions.qr={x:qrX,y:qrY,width:qrSize,height:qrSize};
  const cta='换你来，你能撑几天？';text(cta,94,1413,52,{color:P.paper,role:'cta'});text(model.playUrl.replace(/^https:\/\//,'').replace(/\/$/,''),94,1470,30,{family:'Body',weight:400,color:'#e1d7b7',role:'url'});text('扫码或长按识别，来上一次班。',94,1514,25,{family:'Body',weight:400,color:'#d0b57b',role:'invitation-note'});
  // Small print registration mark, decoration only — no invented statistics.

  const bounds={width:1200,height:1600,text:records.map(r=>({...r})),regions:structuredClone(regions),warnings:[...warnings],titleLines:title.lines.length,quoteLines:quote.lines.length};
  return bounds;
 }
 return{draw};
}
