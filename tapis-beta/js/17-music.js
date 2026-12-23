/* PeakRun · Lecteur de musique locale */
(function(){

  const audio=new Audio();
  audio.preload='metadata';
  let files=[], index=-1, bar=null, visible=false, wasTraining=false;
  const name=f=>f.name.replace(/\.[^.]+$/,'');
  async function readTitle(file,item){
    try{
      const b=new Uint8Array(await file.slice(0,262144).arrayBuffer());
      if(b[0]!==73 || b[1]!==68 || b[2]!==51 || ![3,4].includes(b[3]) || b[5]&0x40) return;
      const syncsafe=(i)=>((b[i]&127)<<21)|((b[i+1]&127)<<14)|((b[i+2]&127)<<7)|(b[i+3]&127);
      const limit=Math.min(b.length,10+syncsafe(6)); let title='',artist='';
      for(let i=10;i+10<=limit;){
        const tag=String.fromCharCode(...b.slice(i,i+4));
        const n=b[3]===4?syncsafe(i+4):((b[i+4]<<24)|(b[i+5]<<16)|(b[i+6]<<8)|b[i+7]);
        if(!n || n<1 || i+10+n>limit) break;
        if(tag==='TIT2' || tag==='TPE1'){
          const enc=b[i+10], bytes=b.slice(i+11,i+10+n);
          const codec=enc===0?'iso-8859-1':enc===1?'utf-16':enc===2?'utf-16be':'utf-8';
          const value=new TextDecoder(codec).decode(bytes).replace(/\0/g,'').trim();
          if(tag==='TIT2') title=value; else artist=value;
        }
        i+=10+n;
      }
      if(title){item.title=(artist?artist+' — ':'')+title; paint();}
    }catch(e){}
  }
  function ensure(){
    if(bar) return;
    bar=document.createElement('section'); bar.id='prAudioBar'; bar.hidden=true;
    bar.setAttribute('aria-label','Lecteur audio');
    bar.innerHTML='<div class="prAudioInfo"><div class="prAudioLabel">Musique · audio local</div><div id="prAudioTitle" aria-live="polite">Aucun titre sélectionné</div><div id="prAudioHint">Choisis des fichiers audio sur cet appareil.</div></div>'+
      '<div class="prAudioControls"><button id="prPrev" aria-label="Titre précédent">⏮</button><button id="prPlay" class="primary" aria-label="Lecture ou pause">▶</button><button id="prNext" aria-label="Titre suivant">⏭</button><button id="prChoose">Choisir des fichiers</button><button id="prClose" aria-label="Fermer le lecteur">✕</button></div>'+
      '<input id="prFiles" type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" multiple hidden>';
    document.body.appendChild(bar);
    const el=id=>document.getElementById(id);
    el('prChoose').onclick=()=>el('prFiles').click();
    el('prFiles').onchange=e=>{
      const chosen=[...e.target.files]; if(!chosen.length) return;
      audio.pause(); files.forEach(x=>URL.revokeObjectURL(x.url));
      files=chosen.map(f=>({url:URL.createObjectURL(f),title:name(f)}));
      chosen.forEach((f,i)=>readTitle(f,files[i])); index=-1;
      e.target.value=''; select(0,true);
    };
    el('prPrev').onclick=()=>select(index-1,true);
    el('prNext').onclick=()=>select(index+1,true);
    el('prPlay').onclick=()=>{if(index<0){el('prFiles').click();return;} if(audio.paused) play(); else audio.pause();};
    el('prClose').onclick=()=>{audio.pause();show(false);};
    audio.onplay=paint; audio.onpause=paint; audio.onended=()=>{if(index+1<files.length) select(index+1,true); else paint();};
    audio.onerror=()=>{el('prAudioHint').textContent='Ce format audio ne peut pas être lu par ce navigateur.';};
    if(typeof ResizeObserver!=='undefined') new ResizeObserver(size).observe(bar);
    document.addEventListener('fullscreenchange',()=>{
      const parent=document.fullscreenElement || document.body;
      if(bar.parentElement!==parent) parent.appendChild(bar);
      size();
    });
  }
  function size(){if(bar && visible) document.body.style.setProperty('--pr-audio-height',bar.getBoundingClientRect().height+'px');}
  function show(on){
    ensure(); visible=on; MUS.open=on; bar.hidden=!on;
    document.body.classList.toggle('pr-audio-visible',on);
    if(on){paint();size();}
  }
  function paint(){
    if(!bar) return;
    $('prAudioTitle').textContent=index>=0?files[index].title:'Aucun titre sélectionné';
    $('prPlay').textContent=audio.paused?'▶':'⏸';
    $('prPrev').disabled=files.length<2; $('prNext').disabled=files.length<2;
    $('prAudioHint').textContent=index>=0?(index+1)+' / '+files.length:'Choisis des fichiers audio sur cet appareil.';
    document.querySelectorAll('.musBtn').forEach(b=>b.classList.toggle('on',!audio.paused));
    size();
  }
  function play(){

    const promise=audio.play();
    if(promise) promise.catch(()=>{if(bar) $('prAudioHint').textContent='Appuie sur Lecture pour démarrer.';});
  }
  function select(i,start){
    if(!files.length) return;
    index=(i+files.length)%files.length; audio.src=files[index].url;
    if(start) play(); paint();
  }
  openLocalMusic=function(open){show(open==null ? !visible : !!open);};
  musicAutoStart=function(){
    if(!settings.musAuto) return;
    show(true);
    if(index>=0 && audio.paused) play();
  };

})();
