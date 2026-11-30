(() => {
  const target=document.getElementById('contestResults');
  if(!target)return;
  const db=window.pavizhidhalSupabase;
  const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const groups=[
    {key:'winner',title:'வெற்றியாளர்கள்',limit:20,desc:'“வெற்றியாளர்” மற்றும் “வளர்ந்து வரும் படைப்பாளர்” என இரண்டு சான்றிதழ்கள் பெறும் 20 பேர்.'},
    {key:'special',title:'இரண்டாம் நிலை – சிறப்பு நிலை',limit:20,desc:'“சிறப்பு நிலை” சான்றிதழ் மட்டும் பெறும் 20 பேர்.'},
    {key:'selected',title:'தேர்ந்தெடுக்கப்பட்ட படைப்புகள்',limit:60,desc:'“தேர்ந்தெடுக்கப்பட்ட படைப்பு” சான்றிதழ் பெறும் 60 பேர்.'}
  ];
  async function load(){
    if(!db){target.textContent='தற்போது முடிவுகளைப் பெற முடியவில்லை.';return;}
    const {data,error}=await db.from('sirar_contest_public_results').select('id,full_name,poem_title,poem_text,status,published_at').order('published_at',{ascending:true});
    if(error){target.textContent='முடிவுகளை ஏற்ற முடியவில்லை. பின்னர் முயற்சிக்கவும்.';return;}
    if(!data?.length){target.innerHTML='<div class="contest-empty"><h2>முடிவுகள் விரைவில்</h2><p>நடுவர் குழுவின் இறுதித் தேர்வு நிறைவடைந்ததும் இங்கே வெளியிடப்படும்.</p></div>';return;}
    target.innerHTML=groups.map(group=>{
      const rows=data.filter(item=>item.status===group.key);
      return '<section class="contest-result-group"><h2>'+group.title+' ('+rows.length+'/'+group.limit+')</h2><p class="contest-muted">'+group.desc+'</p>'+
        (rows.length?rows.map((item,index)=>'<article class="contest-result-card"><h3>'+String(index+1).padStart(2,'0')+'. '+esc(item.full_name)+'</h3><strong>'+esc(item.poem_title)+'</strong><details><summary>கவிதையை வாசிக்க</summary><p style="white-space:pre-wrap;margin-top:10px">'+esc(item.poem_text)+'</p></details></article>').join(''):'<p class="contest-muted">இந்தப் பிரிவு இன்னும் வெளியிடப்படவில்லை.</p>')+'</section>';
    }).join('');
  }
  load();
})();
