'use strict';
// Shared links are untrusted input. Rebuild a small set of inert SVG geometry;
// never copy style, events, URLs, foreignObject, animation or embedded images.
(() => {
  const ns='http://www.w3.org/2000/svg';
  const tags=new Set(['svg','g','line','rect','circle','ellipse','path','polyline','polygon','text','tspan','title','desc']);
  const classes=new Set(['sven-chart','sven-chart-bars','sven-chart-axis','sven-chart-key','sven-chart-data','sven-chart-table',
    'sven-map','sven-map-key','sven-map-scale','sven-data-card','sven-data-title','sven-data-source','sven-number','sven-illustration','visually-hidden',
    'sven-chart-series-0','sven-chart-series-1','sven-chart-series-2','sven-chart-series-3']);
  const series=['#14594f','#c5452e','#14161a','#58544d'];
  const numbers=value=>typeof value==='string'&&value.length<=20000&&[...value.matchAll(/[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi)].every(match=>Number.isFinite(Number(match[0]))&&Math.abs(Number(match[0]))<=1e6);
  const scalar=value=>/^[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?%?$/i.test(value)&&numbers(value);
  const paint=value=>/^(?:none|currentColor|#[a-f\d]{3,8})$/i.test(value);
  const styles='.customer-shared-figure{display:block;width:100%;height:auto;max-width:480px;margin:12px auto}.sven-shared-copy figcaption{display:grid;gap:4px}.sven-shared-copy figure{margin:16px 0;padding:12px;border:1px solid #dcd6ca;border-radius:12px}.sven-shared-copy .sven-chart-key{display:flex;flex-wrap:wrap;gap:12px;list-style:none;padding:8px;background:#f7f5f0;color:#14161a}.sven-shared-copy .sven-chart-key li{display:flex;align-items:center;gap:5px}.sven-shared-copy .sven-chart-key span{display:block;width:15px;border-top:3px solid var(--series)}.sven-shared-copy .sven-chart-series-0{--series:#14594f}.sven-shared-copy .sven-chart-series-1{--series:#c5452e}.sven-shared-copy .sven-chart-series-2{--series:#14161a}.sven-shared-copy .sven-chart-series-3{--series:#58544d}.sven-shared-copy .sven-map-scale{display:flex;min-width:100px}.customer-map-swatch{display:block;width:20px;height:12px;flex:1}.sven-shared-copy .visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}';
  const style=document.createElement('style');style.textContent=styles;document.head.append(style);
  function cloneSvg(root) {
    if(root.classList.contains('icon')||root.classList.contains('iconbtn'))return null;
    const box=root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
    if(!box||box.length!==4||!box.every(Number.isFinite)||box.some(n=>Math.abs(n)>10000)||box[2]<1||box[3]<1||box[2]/box[3]<.1||box[2]/box[3]>10)return null;
    let count=0;
    function copy(node,color=series[0],depth=0) {
      if(++count>3000||depth>12)return null;
      if(node.nodeType===Node.TEXT_NODE)return document.createTextNode(node.data.slice(0,1000));
      if(node.nodeType!==Node.ELEMENT_NODE||node.namespaceURI!==ns||!tags.has(node.localName))return null;
      const tag=node.localName,element=document.createElementNS(ns,tag);
      for(let i=0;i<4;i++)if(node.classList.contains('sven-chart-series-'+i))color=series[i];
      for(const name of ['x','y','x1','x2','y1','y2','width','height','rx','ry','cx','cy','r','stroke-width','font-size','opacity','fill-opacity','stroke-opacity']) {
        const value=node.getAttribute(name);if(value!==null&&scalar(value))element.setAttribute(name,value);
      }
      for(const name of ['d','points','stroke-dasharray']) {
        const value=node.getAttribute(name),rule=name==='d'?/^[MmLlHhVvCcSsQqTtAaZz\deE+.,\s-]+$/:/^[\deE+.,\s-]+$/;
        if(value!==null&&value.length<=20000&&rule.test(value)&&numbers(value))element.setAttribute(name,value);
      }
      for(const name of ['fill','stroke']) {const value=node.getAttribute(name);if(value&&paint(value))element.setAttribute(name,value)}
      if(['start','middle','end'].includes(node.getAttribute('text-anchor')))element.setAttribute('text-anchor',node.getAttribute('text-anchor'));
      if(tag==='line'){element.setAttribute('stroke',element.getAttribute('stroke')||(node.classList.contains('sven-chart-zero')?'#58544d':'#e2ddd3'))}
      if(tag==='text'||tag==='tspan'){element.setAttribute('fill','#58544d');element.setAttribute('font-size',element.getAttribute('font-size')||'10');element.setAttribute('font-family','system-ui, sans-serif')}
      if(tag==='rect'||tag==='circle'||tag==='ellipse')element.setAttribute('fill',element.getAttribute('fill')||color);
      if(tag==='path'){const filled=element.getAttribute('fill')&&element.getAttribute('fill')!=='none';element.setAttribute('fill',element.getAttribute('fill')||'none');element.setAttribute('stroke',element.getAttribute('stroke')||(filled?'#f7f5f0':color));element.setAttribute('stroke-width',element.getAttribute('stroke-width')||(filled?'.65':'1.8'))}
      for(const child of node.childNodes){const safe=copy(child,color,depth+1);if(safe)element.append(safe)}
      return element;
    }
    const result=copy(root);if(!result)return null;
    result.setAttribute('viewBox',box.join(' '));result.setAttribute('width',String(box[2]));result.setAttribute('height',String(box[3]));result.setAttribute('class','customer-shared-figure');
    result.setAttribute('role','img');result.setAttribute('aria-label',root.getAttribute('aria-label')?.slice(0,500)||'Figur. Tallgrunnlag og kilder følger nedenfor.');
    const background=document.createElementNS(ns,'rect');
    for(const [key,value] of Object.entries({x:box[0],y:box[1],width:box[2],height:box[3],fill:'#f7f5f0'}))background.setAttribute(key,String(value));
    result.prepend(background);return result;
  }
  function cloneSwatch(node) {
    if(!(node.localName==='i'&&node.parentElement?.classList.contains('sven-map-scale')||node.classList.contains('customer-map-swatch')))return null;
    const color=node.style?.backgroundColor||'',channels=color.match(/^rgb\(\s*(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\s*\)$/);
    if(!channels||channels.slice(1).some(channel=>Number(channel)>255))return null;
    const safe=document.createElement('span');safe.className='customer-map-swatch';safe.style.backgroundColor=color;safe.setAttribute('aria-hidden','true');return safe;
  }
  window.FellestallShare={cloneSvg,cloneSwatch,styles,safeClasses:node=>[...node.classList].filter(name=>classes.has(name)).join(' ')};
})();
