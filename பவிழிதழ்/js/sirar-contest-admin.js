(() => {
  const section=document.getElementById('sirarContestAdmin');
  if(!section)return;
  const db=window.pavizhidhalSupabase;
  const bucket='pavizhidhal-contest-private';
  const list=document.getElementById('sirarContestAdminList');
  const summary=document.getElementById('sirarContestAdminSummary');
  const statusText=document.getElementById('sirarContestAdminStatus');
  const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const labels={pending:'பரிசீலனையில்',winner:'வெற்றியாளர் + வளர்ந்து வரும் படைப்பாளர் (இரண்டு சான்றிதழ்கள்)',special:'சிறப்பு நிலைச் சான்றிதழ் மட்டும்',selected:'தேர்ந்தெடுக்கப்பட்ட படைப்பு',rejected:'தேர்வு செய்யப்படவில்லை'};
  const caps={winner:20,special:20,selected:60};
  let rows=[];
  const showStatus=(message,error=false)=>{statusText.textContent=message;statusText.className='contest-status '+(error?'error':'success');};
  async function load(){
    const {data,error}=await db.from('contest_submissions').select('*').order('created_at',{ascending:false});
    if(error){showStatus('விண்ணப்பங்களைப் பெற முடியவில்லை: '+error.message,true);return;}
    rows=data||[];
    const published=rows.filter(x=>x.is_published);
    summary.innerHTML='<div><strong>'+rows.length+'</strong><span>மொத்த விண்ணப்பங்கள்</span></div>'+
      '<div><strong>'+rows.filter(x=>x.status==='pending').length+'</strong><span>பரிசீலனையில்</span></div>'+
      '<div><strong>'+published.length+'/100</strong><span>வெளியிடப்பட்டவை</span></div>'+
      '<div><strong>'+rows.filter(x=>!x.guardian_consent_verified).length+'</strong><span>ஒப்புதல் சரிபார்க்க வேண்டியவை</span></div>';
    if(!rows.length){list.innerHTML='<div class="post-card">இன்னும் விண்ணப்பங்கள் வரவில்லை.</div>';return;}
    list.innerHTML=rows.map(row=>{
      const selected=published.filter(x=>x.status===row.status).length;
      const photoButton=row.photo_path?'<button type="button" class="admin-secondary" data-photo="'+row.id+'">புகைப்படம் பார்க்க</button>':'';
      return '<article class="post-card sirar-admin-row" data-id="'+row.id+'">'+
        '<div class="sirar-admin-head"><div><h3>'+esc(row.full_name)+'</h3><p>'+esc(row.poem_title)+' · '+esc(labels[row.status]||row.status)+'</p></div><small>'+new Date(row.created_at).toLocaleDateString('ta-IN')+'</small></div>'+
        '<div class="sirar-admin-details"><p><b>வயது / பிறந்த தேதி:</b> '+esc(row.date_of_birth)+' · <b>தொடர்பு:</b> '+esc(row.phone)+' · '+esc(row.email)+'</p>'+
        '<p><b>ஊர்:</b> '+esc(row.city_district)+' · <b>கல்வி:</b> '+esc(row.education_level)+' · '+esc(row.school_name||row.occupation||'')+'</p>'+
        '<p><b>பெற்றோர் / பாதுகாவலர்:</b> '+esc(row.guardian_name)+' · '+esc(row.guardian_phone||'')+' · '+esc(row.guardian_email||'')+'</p>'+
        '<p><b>பெற்றோர் ஒப்புதல்:</b> '+(row.guardian_consent?'அளிக்கப்பட்டதாக விண்ணப்பத்தில் குறிக்கப்பட்டுள்ளது':'இல்லை')+' · <b>நிர்வாகச் சரிபார்ப்பு:</b> '+(row.guardian_consent_verified?'உறுதி செய்யப்பட்டது':'இன்னும் உறுதி செய்யப்படவில்லை')+'</p>'+
        '<p><b>இணைய வெளியீட்டு ஒப்புதல்:</b> '+(row.publication_consent?'அளிக்கப்பட்டுள்ளது':'அளிக்கப்படவில்லை')+'</p>'+
        '<details><summary>முழுக் கவிதையை வாசிக்க</summary><p class="sirar-poem-text">'+esc(row.poem_text)+'</p></details></div>'+
        '<div class="sirar-admin-actions">'+photoButton+
        '<label class="sirar-inline-check"><input type="checkbox" data-verify="'+row.id+'" '+(row.guardian_consent_verified?'checked':'')+'> பெற்றோர் ஒப்புதல் நேரடியாகச் சரிபார்க்கப்பட்டது</label>'+
        '<label class="sirar-inline-check"><input type="checkbox" data-pubconsent="'+row.id+'" '+(row.publication_consent?'checked':'')+' disabled> படைப்பாளர் / பாதுகாவலரின் இணைய வெளியீட்டு ஒப்புதல் (விண்ணப்பத்தில் அளித்தது)</label>'+
        '<select data-rank="'+row.id+'"><option value="pending" '+(row.status==='pending'?'selected':'')+'>பரிசீலனையில்</option><option value="winner" '+(row.status==='winner'?'selected':'')+'>வெற்றியாளர் (20)</option><option value="special" '+(row.status==='special'?'selected':'')+'>இரண்டாம் நிலை – சிறப்பு நிலைச் சான்றிதழ் (20)</option><option value="selected" '+(row.status==='selected'?'selected':'')+'>தேர்ந்தெடுக்கப்பட்ட படைப்பு (60)</option><option value="rejected" '+(row.status==='rejected'?'selected':'')+'>தேர்வு செய்யப்படவில்லை</option></select>'+
        '<label class="sirar-inline-check"><input type="checkbox" data-publish="'+row.id+'" '+(row.is_published?'checked':'')+'> பொதுவெளியில் வெளியிடு</label>'+
        '<button class="admin-primary" type="button" data-save="'+row.id+'">தேர்வைச் சேமி</button>'+
        '<button class="admin-danger" type="button" data-delete="'+row.id+'">நிரந்தரமாக நீக்கு</button></div></article>';
    }).join('');
    list.querySelectorAll('[data-photo]').forEach(button=>button.addEventListener('click',async()=>{
      const row=rows.find(x=>x.id===button.dataset.photo);if(!row?.photo_path)return;
      const {data,error}=await db.storage.from(bucket).createSignedUrl(row.photo_path,180);
      if(error){showStatus('புகைப்படத்தைத் திறக்க முடியவில்லை.',true);return;}
      window.open(data.signedUrl,'_blank','noopener');
    }));
    list.querySelectorAll('[data-save]').forEach(button=>button.addEventListener('click',async()=>{
      const id=button.dataset.save;
      const rank=list.querySelector('[data-rank="'+id+'"]').value;
      const verified=list.querySelector('[data-verify="'+id+'"]').checked;
      const publish=list.querySelector('[data-publish="'+id+'"]').checked;
      const publicationConsent=!!rows.find(x=>x.id===id)?.publication_consent;
      if(publish&&!publicationConsent){showStatus('படைப்பாளர் / பாதுகாவலரின் இணைய வெளியீட்டு ஒப்புதல் இல்லாமல் வெளியிட முடியாது.',true);return;}
      if(publish&&!verified){showStatus('பெற்றோர் / பாதுகாவலர் ஒப்புதலை நேரடியாகச் சரிபார்த்த பிறகே வெளியிடலாம்.',true);return;}
      if(publish&&!['winner','special','selected'].includes(rank)){showStatus('வெளியீட்டிற்கு வெற்றியாளர் / சிறப்பிடம் / தேர்ந்தெடுக்கப்பட்ட பிரிவைத் தேர்ந்தெடுக்கவும்.',true);return;}
      const already=rows.filter(x=>x.is_published&&x.status===rank&&x.id!==id).length;
      if(publish&&already>=caps[rank]){showStatus('இந்தப் பிரிவில் '+caps[rank]+' இடங்கள் நிரம்பிவிட்டன.',true);return;}
      const total=rows.filter(x=>x.is_published&&x.id!==id).length;
      if(publish&&total>=100){showStatus('மொத்தம் 100 படைப்புகள் மட்டுமே வெளியிடலாம்.',true);return;}
      button.disabled=true;
      const {error}=await db.from('contest_submissions').update({status:rank,guardian_consent_verified:verified,is_published:publish}).eq('id',id);
      button.disabled=false;
      if(error){showStatus('சேமிக்க முடியவில்லை: '+error.message,true);return;}
      showStatus('நடுவர் தேர்வு மற்றும் வெளியீட்டு நிலை சேமிக்கப்பட்டது.');await load();
    }));
    list.querySelectorAll('[data-delete]').forEach(button=>button.addEventListener('click',async()=>{
      const id=button.dataset.delete;if(!confirm('இந்த விண்ணப்பத்தையும் அதன் விவரங்களையும் நிரந்தரமாக நீக்கவா?'))return;
      const row=rows.find(x=>x.id===id);
      const {error}=await db.from('contest_submissions').delete().eq('id',id);
      if(error){showStatus('நீக்க முடியவில்லை: '+error.message,true);return;}
      if(row?.photo_path)await db.storage.from(bucket).remove([row.photo_path]);
      showStatus('விண்ணப்பம் நீக்கப்பட்டது.');await load();
    }));
  }
  document.getElementById('sirarContestRefresh').addEventListener('click',load);
  document.getElementById('sirarContestExport').addEventListener('click',()=>{
    // பெற்றோர் ஒப்புதலும் இணைய வெளியீட்டு ஒப்புதலும் உறுதி செய்யப்பட்டு நிராகரிக்கப்படாதவர்கள் மட்டும் ஏற்றுமதியில் சேர்வர்.
    // 20 + 20 + 60 தேர்வுப் பிரிவுகளுக்கு வெளியேயுள்ள தகுதியானவர்களும் இதில் சேர்க்கப்படுவர்.
    const eligible=rows.filter(x=>x.guardian_consent_verified && x.publication_consent && x.status!=='rejected');
    const certificateLabel=x=>x.status==='winner'?'வெற்றியாளர் சான்றிதழ் + வளர்ந்து வரும் படைப்பாளர் சான்றிதழ்':x.status==='special'?'சிறப்பு நிலைச் சான்றிதழ் மட்டும்':x.status==='selected'?'தேர்ந்தெடுக்கப்பட்ட படைப்பு சான்றிதழ்':'பங்கேற்புச் சான்றிதழ்';
    const csv=[['வகை','பெயர்','கவிதைத் தலைப்பு','மின்னஞ்சல்','தொடர்பு','சான்றிதழ் நிலை'],...eligible.map(x=>[labels[x.status]||'பங்கேற்பாளர்',x.full_name,x.poem_title,x.email,x.phone,certificateLabel(x)])];
    const content='\uFEFF'+csv.map(line=>line.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='pavizhithazh-sirar-contest-all-eligible-certificates.csv';a.click();URL.revokeObjectURL(url);
  });
  const observer=new MutationObserver(()=>{
    const overlay=document.getElementById('adminAuthOverlay');
    if(!overlay && !document.body.classList.contains('admin-auth-open')){
      observer.disconnect();load();
    }
  });
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  if(!document.getElementById('adminAuthOverlay')&&!document.body.classList.contains('admin-auth-open'))load();
})();
