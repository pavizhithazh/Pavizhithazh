(() => {
  const START = '2026-12-04';
  const END = '2027-01-05';
  const BUCKET = 'pavizhidhal-contest-private';
  const form = document.getElementById('sirarContestForm');
  if (!form) return;
  const status = document.getElementById('contestFormStatus');
  const button = document.getElementById('contestSubmitButton');
  const windowMessage = document.getElementById('contestWindowMessage');
  const client = window.pavizhidhalSupabase;
  const todayIndia = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const openingTime = new Date('2026-12-03T18:30:00Z').getTime(); // 04-12-2026, 00:00 IST\n  const deadline = new Date('2027-01-05T18:29:59.999Z').getTime(); // 05-01-2027, 23:59:59.999 IST\n  const open = () => Date.now() >= openingTime && Date.now() <= deadline;
  const ageOnDate = (dob, today) => {
    const b = new Date(dob + 'T00:00:00'), t = new Date(today + 'T00:00:00');
    let age = t.getFullYear()-b.getFullYear();
    if (t.getMonth()<b.getMonth() || (t.getMonth()===b.getMonth() && t.getDate()<b.getDate())) age--;
    return age;
  };
  // விண்ணப்பிக்கும் நாளின் அடிப்படையில் 18 வயதிற்குட்பட்டவர்களுக்கான பிறந்த தேதி வரம்பை அமைக்கவும்.
  const dobField = form.querySelector('[name="date_of_birth"]');
  if (dobField) {
    const today = todayIndia();
    const [year,month,day] = today.split('-').map(Number);
    const cutoff = new Date(Date.UTC(year-18,month-1,day));
    const minDob = new Date(cutoff.getTime()+86400000);
    dobField.min = minDob.toISOString().slice(0,10);
    dobField.max = today;
  }
  const deadline = new Date('2027-01-05T18:30:00Z').getTime();
  const updateWindowClock = () => {
    if (!windowMessage) return;
    if (!open()) {
      form.querySelectorAll('input,select,textarea,button').forEach(el => el.disabled = true);
      windowMessage.textContent = todayIndia() < START
        ? 'போட்டி விண்ணப்பங்கள் இன்னும் தொடங்கவில்லை.'
        : 'விண்ணப்ப நேரம் முடிந்துவிட்டது. 05 ஜனவரி 2027 இரவு 11:59 (இந்திய நேரம்) இறுதிக் காலக்கெடு முடிந்ததால் இனி புதிய படைப்புகளைச் சமர்ப்பிக்க முடியாது.';
      return;
    }
    const remaining = Math.max(0, deadline - Date.now());
    const days = Math.floor(remaining / 86400000);
    const hours = Math.floor((remaining % 86400000) / 3600000);
    const minutes = Math.floor((remaining % 3600000) / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    windowMessage.textContent = 'விண்ணப்பங்கள் திறந்துள்ளன. 05 ஜனவரி 2027 இரவு 11:59 (இந்திய நேரம்) வரை சமர்ப்பிக்கலாம். மீதமுள்ள நேரம்: ' + days + ' நாள் ' + hours + ' மணி ' + minutes + ' நிமிடம் ' + seconds + ' விநாடிகள்.';
  };
  updateWindowClock();
  const windowClockTimer = setInterval(() => {
    updateWindowClock();
    if (!open()) clearInterval(windowClockTimer);
  }, 1000);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    status.className='contest-status'; status.textContent='';
    if (!open()) { status.classList.add('error'); status.textContent=todayIndia() < START ? 'போட்டி விண்ணப்பங்கள் இன்னும் திறக்கப்படவில்லை.' : 'விண்ணப்பங்கள் நிறைவடைந்துவிட்டன. 05 ஜனவரி 2027 இறுதி நாள். போட்டி முடிவுகள் 09 ஜனவரி 2027 அன்று வெளியாகும். சான்றிதழ்கள் மற்றும் பவிழிதழின் முதல் இதழ் 25 ஜனவரி 2027 அன்று வெளியிடப்படும்.'; form.querySelectorAll('input,select,textarea,button').forEach(el => el.disabled=true); if(windowMessage) windowMessage.textContent=status.textContent; return; }
    if (!client) { status.classList.add('error'); status.textContent='இணையதள இணைப்பில் சிக்கல். பின்னர் மீண்டும் முயற்சிக்கவும்.'; return; }
    const fd = new FormData(form);
    const dob = String(fd.get('date_of_birth')||'');
    if (!dob || ageOnDate(dob,todayIndia()) >= 18 || ageOnDate(dob,todayIndia()) < 0) { status.classList.add('error'); status.textContent='18 வயதிற்குட்பட்டவர்கள் மட்டுமே பங்கேற்கலாம். பிறந்த தேதியைச் சரிபார்க்கவும்.'; return; }
    if (!String(fd.get('guardian_phone')||'').trim() && !String(fd.get('guardian_email')||'').trim()) { status.classList.add('error'); status.textContent='பெற்றோர் / பாதுகாவலரின் தொடர்பு எண் அல்லது மின்னஞ்சலை உள்ளிடவும்.'; return; }
    const photo = form.querySelector('[name="author_photo"]').files[0];
    if(photo && (!['image/jpeg','image/png','image/webp'].includes(photo.type) || photo.size > 3*1024*1024)){status.classList.add('error');status.textContent='JPG, PNG அல்லது WEBP புகைப்படம் 3 MB-க்குள் இருக்க வேண்டும்.';return;}
    const oldLabel=button.textContent; button.disabled=true; button.textContent='சமர்ப்பிக்கப்படுகிறது…';
    let photoPath='';
    try {
      if(photo){
        const ext=photo.type==='image/png'?'png':photo.type==='image/webp'?'webp':'jpg';
        photoPath='submissions/'+crypto.randomUUID()+'.'+ext;
        const up=await client.storage.from(BUCKET).upload(photoPath,photo,{contentType:photo.type,upsert:false});
        if(up.error) throw up.error;
      }
      const row={
        full_name:String(fd.get('full_name')).trim(), date_of_birth:dob,
        phone:String(fd.get('phone')).trim(), email:String(fd.get('email')).trim(),
        city_district:String(fd.get('city_district')).trim(),
        education_level:String(fd.get('education_level')).trim(),
        school_name:String(fd.get('school_name')||'').trim(),
        occupation:String(fd.get('occupation')||'').trim(),
        photo_path:photoPath||null, poem_title:String(fd.get('poem_title')).trim(),
        poem_text:String(fd.get('poem_text')).trim(), guardian_name:String(fd.get('guardian_name')).trim(),
        guardian_phone:String(fd.get('guardian_phone')||'').trim()||null,
        guardian_email:String(fd.get('guardian_email')||'').trim()||null,
        guardian_consent:fd.get('guardian_consent')==='on',
        publication_consent:fd.get('publication_consent')==='on'
      };
      const result=await client.from('contest_submissions').insert(row);
      if(result.error) throw result.error;
      form.reset();
      status.classList.add('success');
      status.textContent='உங்கள் கவிதை வெற்றிகரமாகப் பெறப்பட்டது. நடுவர் பரிசீலனை மற்றும் பெற்றோர் ஒப்புதல் சரிபார்ப்புக்குப் பிறகே முடிவு அறிவிக்கப்படும்.';
    } catch(error) {
      if(photoPath) await client.storage.from(BUCKET).remove([photoPath]).catch(()=>{});
      console.error('Sirar contest submission:',error);
      status.classList.add('error');
      status.textContent='சமர்ப்பிக்க முடியவில்லை. விண்ணப்ப காலம், விவரங்கள் மற்றும் இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.';
    } finally { button.disabled=false; button.textContent=oldLabel; }
  });
})();
