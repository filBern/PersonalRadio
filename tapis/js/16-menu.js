/* PeakRun · Menu secondaire */

/* PeakRun — menu secondaire : aucune section n'est supprimée. */
(function(){
  const nav=document.getElementById('tabs');
  if(!nav || nav.querySelector('[data-pr-more]')) return;

  const more=document.createElement('button');
  more.type='button';
  more.setAttribute('data-pr-more','');
  more.setAttribute('aria-expanded','false');
  more.textContent='Plus';
  more.addEventListener('click',function(){
    const open=nav.classList.toggle('pr-more-open');
    more.setAttribute('aria-expanded',String(open));
    more.textContent=open?'Fermer':'Plus';
  });
  nav.appendChild(more);

})();

