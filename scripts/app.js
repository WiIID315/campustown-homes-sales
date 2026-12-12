const SCOPE_MIN = 10000, SCOPE_MAX = 5000000;
const status = document.querySelector("#status");
const page = document.querySelector("#page");
const $ = (id) => document.getElementById(id);
let records = [], sortKey = "sale_date", sortDirection = "desc";

function parseCsv(text) {
  const rows = [], fieldRows = []; let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (c === '"' && quoted && n === '"') { field += '"'; i++; }
    else if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) { row.push(field); field = ""; }
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && n === '\n') i++;
      row.push(field);
      if (row.some(v => v !== "")) rows.push(row);
      row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}
function escapeHtml(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c])); }
function number(v) { const n = Number(v); return Number.isFinite(n) ? n : NaN; }
function optionalNumber(v) { return typeof v === "string" && v.trim() === "" ? NaN : number(v); }
function livingArea(v) { return v === null || v === undefined || (typeof v === "string" && v.trim() === "") ? NaN : number(v); }
function finitePrice(r) { const n = number(r.sale_price); return Number.isFinite(n) ? n : NaN; }
function cityLabel(r) { return `${r.city}, ${r.state}`; }
function mean(values) { return values.length ? values.reduce((a,b) => a+b,0) / values.length : NaN; }
function median(values) {
  const v = values.filter(Number.isFinite).sort((a,b) => a-b);
  if (!v.length) return NaN;
  const m = Math.floor(v.length/2);
  return v.length % 2 ? v[m] : (v[m-1]+v[m])/2;
}
function currency(v) { return Number.isFinite(v) ? new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(v) : "No data"; }
function integer(v) { return Number.isFinite(v) ? new Intl.NumberFormat("en-US",{maximumFractionDigits:0}).format(v) : "No data"; }
function percent(v, digits=1) { return Number.isFinite(v) ? `${v.toFixed(digits)}%` : "No data"; }
function oneDecimal(v) { return Number.isFinite(v) ? v.toFixed(1) : "No data"; }
function answerDetail(title, items, extraClass="") {
  return `<div class="answer-detail"><h3>${escapeHtml(title)}</h3><div class="answer-grid ${extraClass}">${items.join("")}</div></div>`;
}
function answerItem(label, value, detail="") {
  return `<div class="answer-item"><strong>${escapeHtml(label)}</strong>${value}${detail?`<br><span class="muted">${detail}</span>`:""}</div>`;
}
function daysOnMarket(r) {
  if (!r.list_date || !r.contract_date) return NaN;
  const a = Date.parse(r.list_date + "T00:00:00Z"), b = Date.parse(r.contract_date + "T00:00:00Z");
  return Number.isFinite(a) && Number.isFinite(b) ? (b-a)/86400000 : NaN;
}
function inScope(r) { const p=finitePrice(r); return p >= SCOPE_MIN && p <= SCOPE_MAX; }
function group(rows, key) {
  const map = new Map();
  rows.forEach(r => { const k=r[key] || "Unknown"; if(!map.has(k)) map.set(k,[]); map.get(k).push(r); });
  return map;
}
function svgText(x,y,text,attrs="") { return `<text x="${x}" y="${y}" ${attrs}>${escapeHtml(text)}</text>`; }
function chartLabelMargin(items, minimum=210) {
  return Math.max(minimum,...items.map(d=>String(d.label).length*7.5+20));
}
function horizontalBar(container, items, label, formatter, maxOverride) {
  const el=$(container); const usable=items.filter(d=>d.value!==null&&d.value!==undefined&&Number.isFinite(d.value));
  if(!usable.length){ el.innerHTML="<p class='muted'>No data for these settings.</p>"; return; }
  const width=1100, left=chartLabelMargin(usable), right=320, top=20, row=34, height=Math.max(220,top+usable.length*row+35);
  const max=maxOverride ?? (Math.max(...usable.map(d=>d.value)) || 1);
  let out=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)}">`;
  usable.forEach((d,i)=>{
    const y=top+i*row+10, bw=left+((d.value/max)*(width-left-right));
    out+=`<text x="${left-10}" y="${y+11}" text-anchor="end">${escapeHtml(d.label)}</text>`;
    const detail=d.count===undefined?"":` (${integer(d.count)} sales)`;
    out+=`<rect class="bar" x="${left}" y="${y}" width="${Math.max(1,bw-left)}" height="20" rx="3"><title>${escapeHtml(d.label)}: ${escapeHtml(formatter(d.value))}${escapeHtml(detail)}</title></rect>`;
    out+=svgText(width-right+10,y+15,`${formatter(d.value)}${detail}`,"font-weight='700'");
  });
  el.innerHTML=out+"</svg>";
}
function quantile(sortedValues, probability) {
  const position=(sortedValues.length-1)*probability, lower=Math.floor(position), upper=Math.ceil(position);
  return sortedValues[lower]+(sortedValues[upper]-sortedValues[lower])*(position-lower);
}
function boxPlot(container, values, label) {
  const el=$(container), sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
  if(!sorted.length){el.innerHTML="<p class='muted'>No data for these settings.</p>";return;}
  const q1=quantile(sorted,.25), med=quantile(sorted,.5), q3=quantile(sorted,.75), iqr=q3-q1;
  const lowFence=q1-1.5*iqr, highFence=q3+1.5*iqr;
  const low=sorted.find(v=>v>=lowFence), high=[...sorted].reverse().find(v=>v<=highFence);
  const outliers=sorted.filter(v=>v<lowFence||v>highFence), max=sorted[sorted.length-1]||1;
  const width=1100,left=70,right=70,top=28,plotBottom=175,centerY=96,plotRight=width-right;
  const x=value=>left+(value/max)*(plotRight-left);
  let out=`<svg viewBox="0 0 ${width} 220" role="img" aria-label="${escapeHtml(label)}. ${integer(sorted.length)} sales; first quartile ${q1.toFixed(1)} miles, median ${med.toFixed(1)} miles, third quartile ${q3.toFixed(1)} miles; whiskers from ${low.toFixed(1)} to ${high.toFixed(1)} miles; ${integer(outliers.length)} outliers.">`;
  for(let i=0;i<=4;i++){
    const value=max*i/4,xx=x(value);
    out+=`<line class="grid-line" x1="${xx}" x2="${xx}" y1="${top}" y2="${plotBottom}"/>`;
    out+=svgText(xx,plotBottom+25,`${value.toFixed(1)} mi`,"text-anchor='middle' class='muted-text'");
  }
  out+=`<line class="box-whisker" x1="${x(low)}" x2="${x(high)}" y1="${centerY}" y2="${centerY}"/>`;
  out+=`<line class="box-whisker" x1="${x(low)}" x2="${x(low)}" y1="${centerY-15}" y2="${centerY+15}"/>`;
  out+=`<line class="box-whisker" x1="${x(high)}" x2="${x(high)}" y1="${centerY-15}" y2="${centerY+15}"/>`;
  out+=`<rect class="box-body" x="${x(q1)}" y="${centerY-22}" width="${Math.max(2,x(q3)-x(q1))}" height="44" rx="3"><title>Middle 50%: ${q1.toFixed(1)} to ${q3.toFixed(1)} miles</title></rect>`;
  out+=`<line class="box-median" x1="${x(med)}" x2="${x(med)}" y1="${centerY-22}" y2="${centerY+22}"><title>Median: ${med.toFixed(1)} miles</title></line>`;
  outliers.forEach((value,i)=>{
    const y=centerY+((i%5)-2)*5;
    out+=`<circle class="box-outlier" cx="${x(value)}" cy="${y}" r="4"><title>Outlier: ${value.toFixed(1)} miles</title></circle>`;
  });
  out+=svgText((left+plotRight)/2,215,"Straight-line distance to campus","text-anchor='middle' class='muted-text'");
  el.innerHTML=out+"</svg>";
}
function pairedBar(container, items, label, firstName, secondName, formatter) {
  const el=$(container), width=1250, left=chartLabelMargin(items,220), right=390, top=35, groupHeight=48;
  const max=Math.max(...items.flatMap(d=>[d.first,d.second]).filter(Number.isFinite))||1;
  if(!items.length){el.innerHTML="<p class='muted'>No data.</p>";return;}
  let out=`<svg viewBox="0 0 ${width} ${top+items.length*groupHeight+15}" role="img" aria-label="${escapeHtml(label)}">`;
  out+=`<text x="${left}" y="18" font-weight="700">${escapeHtml(firstName)} and ${escapeHtml(secondName)}</text>`;
  items.forEach((d,i)=>{
    const y=top+i*groupHeight, firstWidth=(d.first/max)*(width-left-right), secondWidth=(d.second/max)*(width-left-right);
    out+=svgText(left-10,y+12,d.label,"text-anchor='end'");
    out+=`<rect class="bar" x="${left}" y="${y}" width="${Math.max(1,firstWidth)}" height="14" rx="2"><title>${escapeHtml(d.label)} ${escapeHtml(firstName)}: ${escapeHtml(formatter(d.first))}${d.extra?`; ${escapeHtml(d.extra)}`:""}</title></rect>`;
    out+=svgText(width-right+8,y+12,`${firstName}: ${formatter(d.first)}`,"font-size='11'");
    out+=`<rect class="bar-alt" x="${left}" y="${y+18}" width="${Math.max(1,secondWidth)}" height="14" rx="2"><title>${escapeHtml(d.label)} ${escapeHtml(secondName)}: ${escapeHtml(formatter(d.second))}${d.extra?`; ${escapeHtml(d.extra)}`:""}</title></rect>`;
    out+=svgText(width-right+8,y+30,`${secondName}: ${formatter(d.second)}`,"font-size='11'");
  });
  el.innerHTML=out+"</svg>";
}
function divergingBar(container, items, label, formatter) {
  const el=$(container), width=1100, left=chartLabelMargin(items), right=250, plotRight=width-right, center=(left+plotRight)/2, halfWidth=(plotRight-left)/2, top=20, row=34;
  const max=Math.max(...items.map(d=>Math.abs(d.value)).filter(Number.isFinite))||1;
  let out=`<svg viewBox="0 0 ${width} ${top+items.length*row+35}" role="img" aria-label="${escapeHtml(label)}">`;
  out+=`<line class="grid-line" x1="${center}" x2="${center}" y1="8" y2="${top+items.length*row}"/>`;
  items.forEach((d,i)=>{
    const y=top+i*row+8, barWidth=Math.abs(d.value)/max*halfWidth;
    const x=d.value<0?center-barWidth:center;
    out+=svgText(left-10,y+12,d.label,"text-anchor='end'");
    out+=`<rect class="${d.value<0?'bar-alt':'bar'}" x="${x}" y="${y}" width="${Math.max(1,barWidth)}" height="20" rx="3"><title>${escapeHtml(d.label)}: ${escapeHtml(formatter(d.value))}</title></rect>`;
    out+=svgText(width-right+10,y+15,formatter(d.value),"font-weight='700'");
  });
  el.innerHTML=out+"</svg>";
}
function dotPlot(container, items, label, formatter) {
  const el=$(container);
  if(!items.length){el.innerHTML="<p class='muted'>No data.</p>";return;}
  const width=1100,left=chartLabelMargin(items),right=150,top=20,row=34,plotRight=width-right;
  const height=top+items.length*row+42,max=Math.max(...items.map(d=>d.value).filter(Number.isFinite))||1;
  const x=value=>left+(value/max)*(plotRight-left);
  let out=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)}">`;
  for(let i=0;i<=4;i++){
    const value=max*i/4,xx=x(value);
    out+=`<line class="grid-line" x1="${xx}" x2="${xx}" y1="${top}" y2="${top+items.length*row}"/>`;
    out+=svgText(xx,top+items.length*row+24,formatter(value),"text-anchor='middle' class='muted-text'");
  }
  items.forEach((d,i)=>{
    const cy=top+i*row+12, cx=x(d.value);
    out+=svgText(left-10,cy+4,d.label,"text-anchor='end'");
    out+=`<circle class="dot" cx="${cx}" cy="${cy}" r="6"><title>${escapeHtml(d.label)}: ${escapeHtml(formatter(d.value))}</title></circle>`;
    out+=svgText(cx+10,cy+4,formatter(d.value),"font-weight='700'");
  });
  el.innerHTML=out+"</svg>";
}
function lineChart(container, labels, series) {
  const el=$(container), width=900, height=320, left=65,right=25,top=25,bottom=55;
  const values=series.flatMap(s=>s.values).filter(Number.isFinite), min=Math.min(...values), max=Math.max(...values)||1;
  const pad=(max-min)*.12 || 1, lo=min-pad, hi=max+pad;
  const x=i=>left+(i*(width-left-right))/(labels.length-1||1), y=v=>top+(hi-v)*(height-top-bottom)/(hi-lo||1);
  let out=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(container)} chart">`;
  for(let i=0;i<5;i++){const yy=top+i*(height-top-bottom)/4;out+=`<line class="grid-line" x1="${left}" x2="${width-right}" y1="${yy}" y2="${yy}"/>`;}
  labels.forEach((label,i)=>{out+=svgText(x(i),height-18,label,"text-anchor='middle'");});
  series.forEach((s,si)=>{
    const cls=si?"line":"line", points=s.values.map((v,i)=>`${x(i)},${y(v)}`).join(" ");
    out+=`<polyline class="${cls}" points="${points}" ${si?'stroke="#d97706"':''}/>`;
    s.values.forEach((v,i)=>out+=`<circle class="${si?'dot-alt':'dot'}" cx="${x(i)}" cy="${y(v)}" r="5"><title>${escapeHtml(s.name)} ${escapeHtml(labels[i])}: ${escapeHtml(s.format(v))}</title></circle>`);
  });
  el.innerHTML=out+"</svg>";
}
function renderFixed() {
  const cities=[...new Set(records.map(cityLabel))].sort();
  const q1=cities.map(city=>({label:city,value:median(records.filter(r=>cityLabel(r)===city&&inScope(r)).map(finitePrice))})).sort((a,b)=>b.value-a.value);
  const q1Ties=q1.filter(d=>d.value===q1[0].value);
  $("q1-answer").innerHTML=`${q1Ties.map(d=>`<strong>${escapeHtml(d.label)}</strong>`).join(", ")} ${q1Ties.length===1?"has":"have"} the highest median sale price: <strong>${currency(q1[0].value)}</strong>.`;
  horizontalBar("q1-chart",q1,"Median sale price by city",currency);

  const q2=cities.map(city=>{
    const ps=records.filter(r=>cityLabel(r)===city).map(finitePrice).filter(Number.isFinite);
    const med=median(ps), av=mean(ps), gap=(av-med)/med*100;
    return {label:city,mean:av,median:med,gap};
  }).sort((a,b)=>b.gap-a.gap);
  const largest=q2[0];
  const q2Ties=q2.filter(d=>d.gap===largest.gap);
  const highRows=records.filter(r=>cityLabel(r)===largest.label&&finitePrice(r)>SCOPE_MAX);
  const highMax=Math.max(...highRows.map(finitePrice));
  const q2Summary=`${q2Ties.map(d=>`<strong>${escapeHtml(d.label)}</strong>`).join(", ")} ${q2Ties.length===1?"has":"have"} the largest mean-minus-median gap: <strong>${percent(largest.gap)}</strong> (mean ${currency(largest.mean)}, median ${currency(largest.median)}). ${highRows.length?`${integer(highRows.length)} sale${highRows.length===1?"":"s"} above $5,000,000, including a ${currency(highMax)} sale, create a high-price tail that pulls the mean upward.`:"The city's upper-priced sales pull the mean above the median."}`;
  $("q2-answer").innerHTML=`<p class="answer-summary">${q2Summary}</p>${answerDetail("Every city",q2.map(d=>answerItem(d.label,`Mean ${currency(d.mean)}<br>Median ${currency(d.median)}`,`Gap ${percent(d.gap)}`)))}`;
  pairedBar("q2-chart",q2.map(d=>({label:d.label,first:d.mean,second:d.median,extra:`gap ${percent(d.gap)}`})),"Mean and median sale price by city","Mean","Median",currency);

  const q3=cities.map(city=>{
    const all=records.filter(r=>cityLabel(r)===city).map(finitePrice).filter(Number.isFinite);
    const scoped=records.filter(r=>cityLabel(r)===city&&inScope(r)).map(finitePrice).filter(Number.isFinite);
    return {label:city,all:mean(all),scoped:mean(scoped)};
  });
  const rankBy=key=>[...q3].sort((a,b)=>b[key]-a[key]).map((d,i,sorted)=>({
    ...d,rank:i>0&&d[key]===sorted[i-1][key]?sorted[i-1].rank:i+1
  }));
  const allRank=rankBy("all").map(d=>({...d,allRank:d.rank}));
  const scopedRank=rankBy("scoped").map(d=>({...d,scopedRank:d.rank}));
  const rankMap=new Map(scopedRank.map(d=>[d.label,d.scopedRank]));
  const changes=allRank.map(d=>({...d,scopedRank:rankMap.get(d.label),change:Math.abs(d.allRank-rankMap.get(d.label))})).sort((a,b)=>b.change-a.change);
  const changedCount=changes.filter(d=>d.change).length;
  $("q3-answer").innerHTML=`<p class="answer-summary">${integer(changedCount)} of ${integer(changes.length)} cities changed rank after applying the $10,000-$5,000,000 price scope. Tied mean values share the same rank.</p>${answerDetail("Rank changes",changes.map(d=>answerItem(d.label,d.change?`Rank ${d.allRank} → Rank ${d.scopedRank}`:`Stayed at Rank ${d.allRank}`,d.change?`${d.change} position${d.change===1?"":"s"}`:"")))}${answerDetail("Both rankings",allRank.map(d=>answerItem(d.label,`All rows: #${d.allRank}<br>Scoped: #${rankMap.get(d.label)}`)))}`;
  pairedBar("q3-chart",allRank.map(d=>({label:d.label,first:d.allRank,second:rankMap.get(d.label)})),"City rank by mean sale price using all rows and scoped prices","All rows rank","$10,000-$5,000,000 rank",v=>`#${integer(v)}`);

  const campuses=[...new Set(records.map(r=>r.university))].sort();
  const q4=campuses.map(campus=>{
    const rows=records.filter(r=>r.university===campus&&inScope(r));
    const price2024=median(rows.filter(r=>r.sale_date?.startsWith("2024")).map(r=>finitePrice(r)).filter(Number.isFinite));
    const price2025=median(rows.filter(r=>r.sale_date?.startsWith("2025")).map(r=>finitePrice(r)).filter(Number.isFinite));
    return {label:campus,p24:price2024,p25:price2025,change:(price2025-price2024)/price2024*100};
  }).filter(d=>Number.isFinite(d.change));
  const q4Largest=[...q4].sort((a,b)=>b.change-a.change)[0], q4Ties=q4.filter(d=>d.change===q4Largest.change), decreases=q4.filter(d=>d.change<0).sort((a,b)=>a.change-b.change);
  const q4Summary=`${q4Ties.map(d=>`<strong>${escapeHtml(d.label)}</strong>`).join(", ")} had the largest increase: <strong>${percent(q4Largest.change)}</strong>. ${decreases.length?`${integer(decreases.length)} campus area${decreases.length===1?"":"s"} had a decrease.`:"No campus area had a decrease."}`;
  $("q4-answer").innerHTML=`<p class="answer-summary">${q4Summary}</p>${answerDetail("Percent change by campus area",q4.map(d=>answerItem(d.label,percent(d.change),`2024 ${currency(d.p24)} · 2025 ${currency(d.p25)}`)))}`;
  divergingBar("q4-chart",q4.sort((a,b)=>b.change-a.change).map(d=>({label:d.label,value:d.change})),"Percent change in campus-area median sale price, 2024 to 2025",v=>percent(v));

  const q5=campuses.map(campus=>{
    const ds=records.filter(r=>r.university===campus&&inScope(r)).map(daysOnMarket).filter(Number.isFinite);
    return {label:campus,value:median(ds)};
  }).filter(d=>Number.isFinite(d.value)).sort((a,b)=>b.value-a.value);
  const slow=q5[0], fast=q5[q5.length-1], slowTies=q5.filter(d=>d.value===slow.value), fastTies=q5.filter(d=>d.value===fast.value);
  $("q5-answer").innerHTML=`Slowest: ${slowTies.map(d=>`<strong>${escapeHtml(d.label)}, ${oneDecimal(d.value)} days</strong>`).join(", ")}. Fastest: ${fastTies.map(d=>`<strong>${escapeHtml(d.label)}, ${oneDecimal(d.value)} days</strong>`).join(", ")}.`;
  dotPlot("q5-chart",q5,"Median days on market by campus area",v=>`${oneDecimal(v)} days`);

  const q6=campuses.map(campus=>{
    const rows=records.filter(r=>r.university===campus&&inScope(r));
    const taxRows=rows.filter(r=>{const p=finitePrice(r),t=number(r.tax_annual_amount);return Number.isFinite(t)&&t>0&&t<.1*p;});
    const tax=sum(taxRows.map(r=>number(r.tax_annual_amount))), prices=sum(taxRows.map(r=>finitePrice(r)));
    return {label:campus,value:tax/prices*100};
  }).filter(d=>Number.isFinite(d.value)).sort((a,b)=>b.value-a.value);
  const high=q6[0], low=q6[q6.length-1], highTies=q6.filter(d=>d.value===high.value), lowTies=q6.filter(d=>d.value===low.value);
  $("q6-answer").innerHTML=`Highest: ${highTies.map(d=>`<strong>${escapeHtml(d.label)}, ${percent(d.value)}</strong>`).join(", ")}. Lowest: ${lowTies.map(d=>`<strong>${escapeHtml(d.label)}, ${percent(d.value)}</strong>`).join(", ")}.`;
  horizontalBar("q6-chart",q6,"Annual property tax as percent of sale price",v=>percent(v));
}
function sum(values){return values.reduce((a,b)=>a+(Number.isFinite(b)?b:0),0);}

function getExplorerRows() {
  const campus=$("filter-campus").value, city=$("filter-city").value, year=$("filter-year").value, beds=number($("filter-beds").value);
  const pmin=number($("filter-price-min").value), pmax=number($("filter-price-max").value);
  const amin=optionalNumber($("area-min-number").value), amax=optionalNumber($("area-max-number").value);
  function feature(row,key,choice){if(choice==="any")return true;const v=row[key];if(choice==="unknown")return v===""||v===null||v===undefined;if(choice==="yes")return v==="1";return v==="0";}
  return records.filter(r=>{
    const p=finitePrice(r), area=livingArea(r.living_area_sqft);
    return (!campus||r.university===campus)&&(!city||cityLabel(r)===city)&&(!year||r.sale_date?.startsWith(year))&&
      (!$("filter-beds").value||number(r.beds)>=beds)&&(!$("filter-price-min").value||p>=pmin)&&(!$("filter-price-max").value||p<=pmax)&&
      (!Number.isFinite(amin)||!Number.isFinite(area)||area>=amin)&&(!Number.isFinite(amax)||!Number.isFinite(area)||area<=amax)&&
      feature(r,"has_garage",$("filter-garage").value)&&feature(r,"has_basement",$("filter-basement").value)&&feature(r,"has_fireplace",$("filter-fireplace").value);
  });
}
function renderExplorer() {
  const rows=getExplorerRows(), ps=rows.map(r=>finitePrice(r)).filter(Number.isFinite), areas=rows.map(r=>livingArea(r.living_area_sqft)).filter(Number.isFinite);
  $("key-count").textContent=integer(rows.length); $("key-median").textContent=currency(median(ps)); $("key-area").textContent=`${integer(median(areas))} sq ft`;
  const sorted=[...rows].sort((a,b)=>{
    let av=a[sortKey]??"", bv=b[sortKey]??"", cmp;
    if(["sale_price","beds","living_area_sqft"].includes(sortKey)){cmp=(number(av)||0)-(number(bv)||0);}
    else cmp=String(av).localeCompare(String(bv));
    return sortDirection==="asc"?cmp:-cmp;
  }).slice(0,200);
  $("results-body").innerHTML=sorted.map(r=>`<tr><td>${escapeHtml(r.address_street)}</td><td>${escapeHtml(cityLabel(r))}</td><td>${escapeHtml(r.sale_date||"Not reported")}</td><td>${escapeHtml(currency(finitePrice(r)))}</td><td>${escapeHtml(r.beds)}</td><td>${escapeHtml(r.living_area_sqft||"Not reported")}</td></tr>`).join("")||`<tr><td colspan="6" class="muted">No matching sales.</td></tr>`;
  renderComparison();
  updateUrl();
}
function renderComparison() {
  const locations=[...new Set(records.map(cityLabel))].sort();
  ["compare-one","compare-two"].forEach((id,i)=>{if(!$(id).options.length)$(id).innerHTML=locations.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");});
  const one=$("compare-one").value, two=$("compare-two").value;
  $("comparison").innerHTML=[one,two].map(city=>{
    const rows=records.filter(r=>cityLabel(r)===city), ps=rows.map(r=>finitePrice(r)).filter(Number.isFinite);
    return `<article class="compare-card"><h3>${escapeHtml(city)}</h3><p><strong>${currency(median(ps))}</strong><br><span class="muted">median sale price</span></p><p><strong>${integer(rows.length)}</strong><br><span class="muted">sales</span></p></article>`;
  }).join("");
}
function renderMap() {
  const map=$("map"), cityMap=new Map();
  if(!window.L){
    map.innerHTML='<p class="map-error">The map could not load. Check your connection and reload the page.</p>';
    throw new Error("The Leaflet map library could not be loaded.");
  }
  records.forEach(r=>{const label=cityLabel(r);if(!cityMap.has(label))cityMap.set(label,[]);cityMap.get(label).push(r);});
  const points=[...cityMap].map(([city,rs])=>({
    city,
    lat:median(rs.map(r=>number(r.latitude)).filter(Number.isFinite)),
    lng:median(rs.map(r=>number(r.longitude)).filter(Number.isFinite))
  })).filter(d=>Number.isFinite(d.lat)&&Number.isFinite(d.lng));
  const cityMapView=L.map(map,{scrollWheelZoom:false});
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{
    maxZoom:19,
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(cityMapView);
  const markers=L.featureGroup().addTo(cityMapView);
  points.forEach(point=>{
    const marker=L.marker([point.lat,point.lng],{title:point.city,alt:`Filter by ${point.city}`})
      .bindTooltip(point.city)
      .bindPopup(`<strong>${escapeHtml(point.city)}</strong><br>Select this marker to filter matching sales.`);
    marker.on("click",()=>{
      $("filter-city").value=point.city;$("filter-campus").value="";renderExplorer();
    });
    marker.addTo(markers);
  });
  if(points.length)cityMapView.fitBounds(markers.getBounds().pad(.08),{maxZoom:6});
}
function renderLive() {
  const cities=[...new Set(records.map(cityLabel))].sort();
  const bRaw=$("q7-beds").value;
  const b=number(bRaw);
  const validBedrooms=Number.isFinite(b)&&bRaw!==""&&b>=0&&Number.isInteger(b);
  const q7All=validBedrooms?cities.map(city=>{
    const rs=records.filter(r=>cityLabel(r)===city&&Number(r.beds)===b&&inScope(r)), ps=rs.map(r=>finitePrice(r)).filter(Number.isFinite);
    return {label:city,value:median(ps),count:rs.length};
  }):[];
  const q7=q7All.filter(d=>Number.isFinite(d.value)).sort((a,b)=>a.value-b.value);
  const q7Ties=q7.length?q7.filter(d=>d.value===q7[0].value):[];
  $("q7-answer").innerHTML=!validBedrooms
    ?'<p class="answer-summary">Enter a whole number of bedrooms that is zero or greater.</p>'
    :q7.length
    ?`<p class="answer-summary">${q7Ties.map(d=>`<strong>${escapeHtml(d.label)}</strong>`).join(", ")} ${q7Ties.length===1?"has":"have"} the lowest median sale price for exactly ${integer(b)} bedrooms: <strong>${currency(q7[0].value)}</strong>.</p>${answerDetail("Every city",q7All.map(d=>answerItem(d.label,Number.isFinite(d.value)?currency(d.value):"No matching sales",`${integer(d.count)} sale${d.count===1?"":"s"}`)))}`
    :`<p class="answer-summary">No sales match exactly ${integer(b)} bedrooms in the $10,000-$5,000,000 scope. Every city has 0 matching sales.</p>`;
  horizontalBar("q7-chart",validBedrooms?q7.map(d=>({label:d.label,value:d.value,count:d.count})):[],"Q7 median sale price and sales count",v=>currency(v));
  const minValue=$("q8-min").value, maxValue=$("q8-max").value;
  const inputMin=number(minValue), inputMax=number(maxValue);
  const minValid=minValue!==""&&Number.isFinite(inputMin);
  const maxValid=maxValue!==""&&Number.isFinite(inputMax);
  const lo=Math.max(SCOPE_MIN,minValid?inputMin:SCOPE_MIN), hi=Math.min(SCOPE_MAX,maxValid?inputMax:SCOPE_MAX);
  const q8All=lo<=hi?cities.map(city=>{
    const rs=records.filter(r=>cityLabel(r)===city&&finitePrice(r)>=lo&&finitePrice(r)<=hi&&inScope(r));
    const ds=rs.map(daysOnMarket).filter(Number.isFinite);
    return {label:city,value:median(ds),count:ds.length};
  }).map(d=>Number.isFinite(d.value)?d:{...d,count:0}):cities.map(city=>({label:city,value:NaN,count:0}));
  const q8=q8All.filter(d=>Number.isFinite(d.value)).sort((a,b)=>a.value-b.value);
  const q8Ties=q8.length?q8.filter(d=>d.value===q8[0].value):[];
  $("q8-answer").innerHTML=lo>hi
    ?"<p class=\"answer-summary\">The minimum price is greater than the maximum price. Reverse or widen the range to see results.</p>"
    :q8.length
    ?`<p class="answer-summary">${q8Ties.map(d=>`<strong>${escapeHtml(d.label)}</strong>`).join(", ")} ${q8Ties.length===1?"has":"have"} the shortest median days on market in the effective range ${currency(lo)}-${currency(hi)}: <strong>${oneDecimal(q8[0].value)} days</strong>.</p>${answerDetail("Every city",q8All.map(d=>answerItem(d.label,Number.isFinite(d.value)?`${oneDecimal(d.value)} days`:"No usable sales",`${integer(d.count)} usable sale${d.count===1?"":"s"}`)))}`
    :"<p class=\"answer-summary\">No sales have both list and contract dates in this price range. Every city has 0 usable sales.</p>";
  horizontalBar("q8-chart",lo<=hi?q8.map(d=>({label:d.label,value:d.value,count:d.count})) :[],"Median days on market",v=>`${oneDecimal(v)} days`);

  const city=$("q9-city").value, year=$("q9-year").value;
  const counts=Array.from({length:12},(_,i)=>{
    const prefix=`${year}-${String(i+1).padStart(2,"0")}-`;
    return records.filter(r=>cityLabel(r)===city&&r.sale_date?.startsWith(prefix)).length;
  });
  const max=Math.max(...counts), monthNames=["January","February","March","April","May","June","July","August","September","October","November","December"];
  const total=sum(counts);
  const peak=total>0?counts.map((v,i)=>({v,i})).filter(d=>d.v===max).map(d=>monthNames[d.i]).join(" and "):"";
  const q9Summary=total>0
    ?`<strong>${escapeHtml(city)}</strong> recorded <strong>${integer(total)} sales</strong> in ${escapeHtml(year)}. ${escapeHtml(peak)} had the most, with <strong>${integer(max)} sales</strong>.`
    :`<strong>${escapeHtml(city)}</strong> recorded <strong>0 sales</strong> in ${escapeHtml(year)}.`;
  $("q9-answer").innerHTML=`<p class="answer-summary">${q9Summary}</p>${answerDetail("Monthly counts",monthNames.map((m,i)=>answerItem(m,`${integer(counts[i])} sales`)),"month-grid")}`;
  lineChart("q9-chart",monthNames.map(m=>m.slice(0,3)),[{name:"Sales",values:counts,format:v=>`${integer(v)} sales`}]);

  const campus=$("q10-campus").value, budgetValue=$("q10-budget").value, bedsValue=$("q10-beds").value;
  const enteredBudget=number(budgetValue), enteredBeds=number(bedsValue);
  const validBudget=budgetValue!==""&&Number.isFinite(enteredBudget);
  const validBeds=bedsValue!==""&&Number.isFinite(enteredBeds)&&enteredBeds>=0&&Number.isInteger(enteredBeds);
  const budget=Math.min(SCOPE_MAX,enteredBudget);
  const beds=Math.floor(enteredBeds);
  const rs=validBudget&&validBeds?records.filter(r=>budget>=SCOPE_MIN&&r.university===campus&&finitePrice(r)>=SCOPE_MIN&&finitePrice(r)<=budget&&number(r.beds)>=beds):[];
  const ds=rs.map(r=>number(r.miles_to_campus)).filter(Number.isFinite);
  const med=median(ds);
  $("q10-answer").innerHTML=!validBudget||!validBeds
    ?'<p class="answer-summary">Enter a valid maximum budget and a whole number of bedrooms that is zero or greater.</p>'
    :Number.isFinite(med)
      ?`<p class="answer-summary">Matching sales at <strong>${escapeHtml(campus)}</strong> priced at or below <strong>${currency(budget)}</strong> with at least <strong>${integer(beds)} bedrooms</strong>:</p><div class="q10-stats"><div><span class="muted">Median distance</span><strong>${med.toFixed(1)} mi</strong></div><div><span class="muted">Matching sales</span><strong>${integer(rs.length)}</strong></div></div><p class="q10-chart-note">The box spans the middle 50% of distances; whiskers reach the furthest values within 1.5 times the interquartile range, and dots mark outliers.</p>`
      :`<p class="answer-summary">No sales at ${escapeHtml(campus)} meet a maximum budget of ${currency(budget)} and at least ${integer(beds)} bedrooms.</p>`;
  boxPlot("q10-chart",ds,"Distance to campus for matching sales");
}
function bindLive() {
  ["q7-beds","q8-min","q8-max","q9-city","q9-year","q10-campus","q10-budget","q10-beds"].forEach(id=>$(id).addEventListener("input",()=>{renderLive();updateUrl();}));
  ["q7-beds","q8-min","q8-max","q9-city","q9-year","q10-campus","q10-budget","q10-beds"].forEach(id=>$(id).addEventListener("change",()=>{renderLive();updateUrl();}));
}
function initializeRange() {
  const areas=records.map(r=>livingArea(r.living_area_sqft)).filter(v=>Number.isFinite(v)&&v>0), max=Math.ceil(Math.max(...areas)/100)*100;
  ["area-min-range","area-max-range"].forEach(id=>{$(id).max=max;$(id).value=id.includes("min")?"0":max;});
  $("area-min-number").max=max;$("area-max-number").max=max;
  const sync=(numberId,rangeId,otherId)=>{
    $(rangeId).addEventListener("input",()=>{$(numberId).value=$(rangeId).value;renderExplorer();});
    $(numberId).addEventListener("input",()=>{let v=$(numberId).value;if(v===""){$(rangeId).value=otherId.includes("min")?"0":$(rangeId).max;}else{$(rangeId).value=Math.max($(rangeId).min,Math.min($(rangeId).max,number(v)));}renderExplorer();});
  };
  sync("area-min-number","area-min-range","area-min");
  sync("area-max-number","area-max-range","area-max");
}
function setTheme(theme) {
  document.documentElement.dataset.theme=theme; localStorage.setItem("theme",theme);
  const dark=theme==="dark";$("theme-toggle").textContent=dark?"Light mode":"Dark mode";$("theme-toggle").setAttribute("aria-label",dark?"Switch to light mode":"Switch to dark mode");
  updateUrl();
}
function stateParams() {
  return ["filter-campus","filter-city","filter-year","filter-beds","filter-price-min","filter-price-max","filter-garage","filter-basement","filter-fireplace","area-min-number","area-max-number","q7-beds","q8-min","q8-max","q9-city","q9-year","q10-campus","q10-budget","q10-beds","compare-one","compare-two"].map(id=>[id,$(id).value]);
}
function updateUrl() {
  const url=new URL(location.href), p=url.searchParams;
  stateParams().forEach(([id,v])=>{if(v!=""&&v!==undefined)p.set(id,v);else p.delete(id);});
  p.set("theme",document.documentElement.dataset.theme||"light");
  history.replaceState(null,"",url);
}
function restoreUrl() {
  const p=new URL(location.href).searchParams;
  stateParams().forEach(([id])=>{if(p.has(id)&&$(id).options||p.has(id))$(id).value=p.get(id);});
  if(p.has("theme"))setTheme(p.get("theme"));
  if(p.has("area-min-number")){$("area-min-range").value=p.get("area-min-number");}
  if(p.has("area-max-number")){$("area-max-range").value=p.get("area-max-number");}
}
function initialize(rows) {
  const headers=rows[0]; records=rows.slice(1).map(row=>Object.fromEntries(headers.map((h,i)=>[h,row[i]||""])));
  const cities=[...new Set(records.map(cityLabel))].sort(), campuses=[...new Set(records.map(r=>r.university))].sort();
  const years=[...new Set(records.map(r=>r.sale_date?.slice(0,4)).filter(Boolean))].sort((a,b)=>b.localeCompare(a));
  $("filter-campus").insertAdjacentHTML("beforeend",campuses.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join(""));
  $("filter-city").insertAdjacentHTML("beforeend",cities.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join(""));
  $("filter-year").insertAdjacentHTML("beforeend",years.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join(""));
  $("q9-city").innerHTML=cities.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
  $("q9-year").innerHTML=years.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
  $("q10-campus").innerHTML=campuses.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
  $("compare-one").innerHTML=cities.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
  $("compare-two").innerHTML=cities.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
  if(cities[1])$("compare-two").value=cities[1];
  initializeRange();
  restoreUrl();
  ["filter-campus","filter-city","filter-year","filter-beds","filter-price-min","filter-price-max","filter-garage","filter-basement","filter-fireplace","compare-one","compare-two"].forEach(id=>$(id).addEventListener("change",()=>{renderExplorer();if(id.startsWith("filter-"))renderLive();}));
  ["filter-beds","filter-price-min","filter-price-max"].forEach(id=>$(id).addEventListener("input",renderExplorer));
  document.querySelectorAll("[data-sort]").forEach(button=>button.addEventListener("click",()=>{sortDirection=sortKey===button.dataset.sort&&sortDirection==="asc"?"desc":"asc";sortKey=button.dataset.sort;renderExplorer();}));
  $("theme-toggle").addEventListener("click",()=>setTheme(document.documentElement.dataset.theme==="dark"?"light":"dark"));
  bindLive();
  renderFixed();renderLive();renderExplorer();
  page.hidden=false;renderMap();
  status.textContent=`Loaded ${integer(records.length)} sales from data/college_town_home_sales.csv.`;
}
setTheme(localStorage.getItem("theme")==="dark"?"dark":"light");
fetch("data/college_town_home_sales.csv").then(r=>{if(!r.ok)throw new Error(`Could not load the sales data (${r.status}).`);return r.text();}).then(t=>initialize(parseCsv(t))).catch(e=>{status.className="status error";status.textContent=e.message;});
