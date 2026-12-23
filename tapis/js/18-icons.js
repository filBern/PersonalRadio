/* PeakRun · Icônes de navigation */
(function(){
  const icons={
    career:'<path d="m3 19 7-12 4 7 2-3 5 8H3Z"/><path d="m8 11 2-4 3 5"/>',
    training:'<path d="M3 13h4l3-8 4 14 3-7h4"/>',
    flag:'<path d="M5 21V4m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',
    gear:'<path d="m8 4-5 4 3 5 3-2v9h6v-9l3 2 3-5-5-4c-1 3-7 3-8 0Z"/>',
    book:'<path d="M5 4h13a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2V6a2 2 0 0 1 1-2Zm-1 13h16M8 8h8"/>',
    settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="white"/><circle cx="15" cy="17" r="2.5" fill="white"/>',
    music:'<path d="M9 18V6l11-2v12M9 9l11-2"/><ellipse cx="6.5" cy="18.5" rx="2.5" ry="1.8"/><ellipse cx="17.5" cy="16.5" rx="2.5" ry="1.8"/>',
    camera:'<rect x="3" y="7" width="12" height="11" rx="2"/><path d="m15 11 6-3v9l-6-3Z"/>',
    full:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
    edit:'<path d="m4 20 4-1 12-12-3-3L5 16l-1 4Zm11-14 3 3"/>',
    heart:'<path d="M12 20 4 12C-1 6 8 2 12 8c4-6 13-2 8 4Z"/>'
  };
  const navIcons={car:'career',prog:'training',race:'flag',gear:'gear',hist:'book',set:'settings'};
  const actionIcons={'🎵':['music','Musique'],'🎥':['camera','Caméra'],'⛶':['full','Plein écran'],'✎':['edit','Modifier'],'❤':['heart','Cardio'],'❤️':['heart','Cardio']};
  function svg(name){
    return '<svg class="prFlatIcon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+icons[name]+'</svg>';
  }
  document.querySelectorAll('#tabs button[data-t]').forEach(b=>{
    const slot=b.querySelector('.ti'), name=navIcons[b.dataset.t];
    if(slot && name){slot.innerHTML=svg(name);slot.setAttribute('aria-hidden','true');}
  });
  const pictographs=/\p{Extended_Pictographic}[\uFE0E\uFE0F]?(?:\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F]?(?:\p{Emoji_Modifier})?)*/gu;
  const leading=/^(\s*)(?:\p{Extended_Pictographic}[\uFE0E\uFE0F]?(?:\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F]?(?:\p{Emoji_Modifier})?)*\s*)+/u;
  const targets='button,.glabel,.gtitle,.gh2,h2,h3,h4,.lb,.tag,.glink,.chip,.stats,.gsub,.gnews,.hint,label';
  function clean(el){
    if(!el || el.namespaceURI==='http://www.w3.org/2000/svg' || el.closest('svg,canvas,script,style,textarea,input,#prAudioTitle,.gav')) return;
    if(el.matches('button') && !el.querySelector('svg')){
      const a=actionIcons[el.textContent.trim()];
      if(a){
        el.innerHTML=svg(a[0]);
        if(!el.getAttribute('aria-label'))el.setAttribute('aria-label',el.title || a[1]);
        return;
      }
    }
    if(!el.matches(targets)) return;
    // Les commandes composées uniquement d’un symbole restent utilisables.
    if(el.matches('button') && !/[\p{L}\p{N}]/u.test(el.textContent)) return;
    for(const n of el.childNodes){
      if(n.nodeType===3){
        const value=n.nodeValue.replace(leading,'$1').replace(pictographs,'');
        if(value!==n.nodeValue) n.nodeValue=value;
      }
    }
  }
  document.querySelectorAll(targets).forEach(clean);
  const observer=new MutationObserver(records=>{
    for(const r of records) for(const n of r.addedNodes){
      if(n.nodeType===1){
        clean(n);
        if(!n.closest('svg,canvas,script,style,textarea,input')) n.querySelectorAll(targets).forEach(clean);
      } else if(n.nodeType===3 && n.parentElement && n.parentElement.matches(targets)) clean(n.parentElement);
    }
  });
  observer.observe(document.body,{childList:true,subtree:true});
})();
