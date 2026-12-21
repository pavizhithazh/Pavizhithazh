const fs = require('fs');
const path = require('path');
const SUPABASE_URL = 'https://guuowevezqqscpppehcr.supabase.co';
const SUPABASE_PUBLIC_KEY = 'sb_publishable_HonZEhmBJBT5N34Ub3XAIg_UWZPKGkD';
const SITE = 'https://www.pavizhithazh.com';
const categories = { kavithai:'கவிதை', kathai:'சிறுகதை', katturai:'கட்டுரை', aaivukatturai:'இலக்கிய விமர்சனம்', kulandhai:'குழந்தை இலக்கியம்' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const authorKey = name => {
  const value = String(name || '').normalize('NFC').trim();
  const compact = value.replace(/[\s\u200B-\u200D\uFEFF]/g, '');
  if (compact === 'ஆர்.சத்தியநாராயணன்') return 'ஆர்.சத்தியநாராயணன்';
  if (compact === 'பா.நூருல்லாஹ்') return 'பா.நூருல்லாஹ்';
  if (compact === 'க.மகேஸ்வரி(பள்ளிஆசிரியர்)' || compact === 'க.மகேஸ்வரிஆசிரியர்') return 'க.மகேஸ்வரி(பள்ளிஆசிரியர்)';
  if (compact === 'அ.ச.மு.முனியாண்டி' || compact === 'அ.சு.மு.முனியாண்டி.') return 'அ.ச.மு.முனியாண்டி';
  if (compact === 'எம்.வேலு' || compact === 'நாமக்கல்எம்.வேலு') return 'எம்.வேலு';
  return value;
};
const slugify = value => String(value || 'ilakkiya-padaippu').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,90).replace(/-+$/g,'') || 'ilakkiya-padaippu';
const countWords = value => String(value || '').trim().split(/\s+/).filter(Boolean).length;
const countLines = value => String(value || '').split(/\r?\n/).filter(x => x.trim()).length;
function renderPost(post) {
  const title = post.title || 'தலைப்பிடப்படாத படைப்பு';
  const author = post.author || 'எழுத்தாளர்';
  const category = categories[post.category] || 'இலக்கியப் படைப்பு';
  const content = String(post.content || '');
  const plain = content.replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/\s+/g,' ').trim();
  const excerpt = plain.slice(0,220);
  const url = '/works/' + encodeURIComponent(slugify(title) + '--' + String(post.id));
  const image = post.image_url ? '<img class="post-preview-image" src="' + esc(post.image_url) + '" alt="' + esc(title) + '" loading="lazy">' : '';
  const date = post.display_date || (post.created_at ? new Date(post.created_at).toLocaleDateString('ta-IN') : '');
  return '<article class="post-card post-preview-card" data-server-rendered-post><p class="work-category">' + esc(category) + '</p><h3 class="post-preview-title">' + esc(title) + '</h3><p class="post-stats">எழுத்தாளர்: ' + esc(author) + ' · தேதி: ' + esc(date) + '</p><div class="post-stats">📝 சொற்கள்: ' + countWords(content) + ' · 📃 வரிகள்: ' + countLines(content) + '</div>' + image + '<p class="post-preview-excerpt">' + esc(excerpt) + (plain.length > 220 ? '…' : '') + '</p><a class="issue-read-link" href="' + esc(url) + '">முழுப் படைப்பையும் வாசிக்க ↗</a></article>';
}
module.exports = async function handler(req,res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow','GET, HEAD'); return res.status(405).send('Method Not Allowed'); }
  const requestedName = String(req.query?.name || '').normalize('NFC').trim();
  if (!requestedName || requestedName.length > 160) return res.status(400).send('எழுத்தாளர் பெயர் குறிப்பிடப்படவில்லை.');
  try {
    const endpoint = new URL('/rest/v1/posts', SUPABASE_URL);
    endpoint.search = new URLSearchParams({select:'id,title,author,category,content,image_url,display_date,created_at',published:'eq.true',order:'created_at.desc',limit:'5000'}).toString();
    const response = await fetch(endpoint,{headers:{apikey:SUPABASE_PUBLIC_KEY,Authorization:'Bearer '+SUPABASE_PUBLIC_KEY,Accept:'application/json'}});
    if (!response.ok) { console.error('Author page Supabase response:',response.status,await response.text()); return res.status(502).send('எழுத்தாளர் படைப்புகளை இப்போது ஏற்ற முடியவில்லை.'); }
    const rows = await response.json();
    const posts = (Array.isArray(rows)?rows:[]).filter(post => authorKey(post.author) === authorKey(requestedName));
    if (!posts.length) return res.status(404).send('<!doctype html><html lang="ta"><meta charset="utf-8"><title>படைப்புகள் கிடைக்கவில்லை – பவிழிதழ்</title><body><h1>இந்த எழுத்தாளரின் வெளியிடப்பட்ட படைப்புகளைக் கண்டறிய முடியவில்லை.</h1><a href="/authors.html">எழுத்தாளர்கள் பட்டியலுக்குச் செல்லுங்கள்</a></body></html>');
    const displayName = posts[0].author || requestedName;
    const canonical = SITE + '/author.html?name=' + encodeURIComponent(displayName);
    const title = displayName + ' – எழுத்தாளர் படைப்புகள் | பவிழிதழ்';
    const description = displayName + ' அவர்களின் பவிழிதழில் வெளியான ' + posts.length + ' தமிழ் இலக்கியப் படைப்புகள்: கவிதைகள், சிறுகதைகள், கட்டுரைகள் மற்றும் பிற படைப்புகளை வாசிக்கவும்.';
    const templatePath = path.join(__dirname,'..','author.html');
    let html = fs.readFileSync(templatePath,'utf8');
    html = html.replace('<title>எழுத்தாளர் பக்கம் - பவிழிதழ்</title>','<title>'+esc(title)+'</title>');
    html = html.replace(/<meta name="description"[^>]*>/,'<meta name="description" content="'+esc(description)+'"/>');
    html = html.replace('</head>','<link rel="canonical" href="'+esc(canonical)+'"><meta property="og:type" content="profile"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+esc(canonical)+'"><script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@type':'ProfilePage','name':title,'url':canonical,'inLanguage':'ta','mainEntity':{'@type':'Person','name':displayName,'url':canonical,'worksFor':{'@type':'Organization','name':'பவிழிதழ்','url':SITE+'/'}}}).replace(/</g,'\\u003c')+'</script></head>');
    html = html.replace('<h2 class="page-heading" id="authorTitle">எழுத்தாளரின் படைப்புகள்</h2>','<h2 class="page-heading" id="authorTitle">'+esc(displayName)+' அவர்களின் படைப்புத் தொகுப்பு</h2><p class="post-stats">பவிழிதழில் வெளியான படைப்புகள்: '+posts.length+'</p>');
    html = html.replace('<div id="authorPostsContainer"></div>','<div id="authorPostsContainer" data-server-rendered-author="true">'+posts.map(renderPost).join('\n')+'</div>');
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=600');
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).send(html);
  } catch(error) { console.error('Author page render error:',error); return res.status(500).send('எழுத்தாளர் பக்கத்தை இப்போது ஏற்ற முடியவில்லை.'); }
};
