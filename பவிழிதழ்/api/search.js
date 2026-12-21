const SUPABASE_URL = 'https://guuowevezqqscpppehcr.supabase.co';
const SUPABASE_PUBLIC_KEY = 'sb_publishable_HonZEhmBJBT5N34Ub3XAIg_UWZPKGk';
const SITE = 'https://www.pavizhithazh.com';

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
      limit: '20'
    }).toString();

    const response = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_PUBLIC_KEY,
        Authorization: 'Bearer ' + SUPABASE_PUBLIC_KEY,
        Accept: 'application/json'
      }
    });
    if (!response.ok) {
      console.error('Search Supabase response:', response.status, await response.text());
      return res.status(502).json({ error: 'தேடலை இப்போது முடிக்க முடியவில்லை.' });
    }
    const rows = await response.json();
    const results = (Array.isArray(rows) ? rows : []).map(post => ({
      title: post.title || 'தலைப்பிடப்படாத படைப்பு',
      author: post.author || 'எழுத்தாளர்',
      category: post.category || '',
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
