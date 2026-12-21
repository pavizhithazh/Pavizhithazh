const SUPABASE_URL = 'https://guuowevezqqscpppehcr.supabase.co';
const SUPABASE_PUBLIC_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd1dW93ZXZlenFxc2NwcHBlaGNyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM4MjQyNDQsImV4cCI6MjEwOTQwMDI0NH0.5Sc8JkcR_Njv2Oy9lI4TRfqQy0ikIRTS-Y10Ud0Cp2o';
const SITE = 'https://www.pavizhithazh.com';
const categories = { kavithai: 'கவிதை', kathai: 'சிறுகதை', katturai: 'கட்டுரை', aaivukatturai: 'இலக்கிய விமர்சனம்', kulandhai: 'குழந்தை இலக்கியம்' };

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch]);

const slugify = value => String(value || 'ilakkiya-padaippu')
  .normalize('NFC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, '-')
  .replace(/^-+|-+$/g, '').slice(0, 90).replace(/-+$/g, '') || 'ilakkiya-padaippu';

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const query = String(req.query?.q || '').normalize('NFC').replace(/[,*()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (query.length < 2) return res.status(200).json({ results: [] });

  try {
    const endpoint = new URL('/rest/v1/posts', SUPABASE_URL);
    endpoint.search = new URLSearchParams({
      select: 'id,title,author,category,display_date,created_at',
      published: 'eq.true',
      or: '(title.ilike.*' + query + '*,author.ilike.*' + query + '*)',
      order: 'created_at.desc',
      limit: '50'
    }).toString();

    const response = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_PUBLIC_KEY,
        Accept: 'application/json'
      }
    });
    if (!response.ok) {
      const errorText = await response.text();
      console.error('Search Supabase response:', response.status, errorText);
      return res.status(502).json({ error: 'தேடலை இப்போது முடிக்க முடியவில்லை.' });
    }
    const rows = await response.json();
    const results = (Array.isArray(rows) ? rows : []).map(post => ({
      title: post.title || 'தலைப்பிடப்படாத படைப்பு',
      author: post.author || 'எழுத்தாளர்',
      authorUrl: '/author.html?name=' + encodeURIComponent(post.author || ''),
      category: categories[post.category] || 'இலக்கியப் படைப்பு',
      date: post.display_date || '',
      url: '/works/' + encodeURIComponent(slugify(post.title) + '--' + String(post.id))
    }));
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).json({ results });
  } catch (error) {
    console.error('Search error:', error);
    return res.status(500).json({ error: 'தேடலில் தற்காலிகப் பிழை ஏற்பட்டுள்ளது.' });
  }
};
