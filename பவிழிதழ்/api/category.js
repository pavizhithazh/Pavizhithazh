const fs = require('fs');
const path = require('path');

const SUPABASE_URL = 'https://guuowevezqqscpppehcr.supabase.co';
const SUPABASE_PUBLIC_KEY = 'sb_publishable_HonZEhmBJBT5N34Ub3XAIg_UWZPKGkD';
const SITE = 'https://www.pavizhithazh.com';

const pages = {
  kavithai: { file: 'kavithai.html', label: 'கவிதை' },
  kathai: { file: 'kathai.html', label: 'சிறுகதை' },
  katturai: { file: 'katturai.html', label: 'கட்டுரை' },
  aaivukatturai: { file: 'ilakkiya-vimarsanam.html', label: 'இலக்கிய விமர்சனம்' },
  kulandhai: { file: 'kulandhai.html', label: 'குழந்தை இலக்கியம்' }
};

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch]);

const slugify = value => String(value || 'ilakkiya-padaippu')
  .normalize('NFC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, '-')
  .replace(/^-+|-+$/g, '').slice(0, 90).replace(/-+$/g, '') || 'ilakkiya-padaippu';

const plainText = value => String(value || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/\s+/g, ' ').trim();
const countWords = value => plainText(value).split(/\s+/).filter(Boolean).length;
const countLines = value => String(value || '').replace(/<br\s*\/?\s*>/gi, '\n').replace(/<[^>]*>/g, '').split(/\r?\n/).filter(line => line.trim()).length;

function renderPost(post, categoryLabel) {
  const title = post.title || 'தலைப்பிடப்படாத படைப்பு';
  const author = post.author || 'எழுத்தாளர்';
  const content = String(post.content || '');
  const plain = plainText(content);
  const excerpt = plain.slice(0, 220);
  const url = '/works/' + encodeURIComponent(slugify(title) + '--' + String(post.id));
  const image = post.image_url
    ? '<img class="post-preview-image" src="' + esc(post.image_url) + '" alt="' + esc(title) + '" loading="lazy">'
    : '';
  const avatar = post.author_avatar_url || '/images/default_author.svg';
  const date = post.display_date || (post.created_at ? new Date(post.created_at).toLocaleDateString('ta-IN') : '');
  return '<article class="post-card post-preview-card" data-server-rendered-post>' +
    '<div class="post-author-bar"><img src="' + esc(avatar) + '" class="author-avatar" alt="' + esc(author) + '" loading="lazy"><div><a class="author-name" href="/author.html?name=' + encodeURIComponent(author) + '">' + esc(author) + '</a><div class="post-preview-date">' + esc(date) + '</div></div></div>' +
    '<p class="work-category">' + esc(categoryLabel) + '</p><h3 class="post-preview-title">' + esc(title) + '</h3>' +
    '<div class="post-stats">📝 சொற்கள்: ' + countWords(content) + ' · 📃 வரிகள்: ' + countLines(content) + '</div>' +
    image +
    '<p class="post-preview-excerpt">' + esc(excerpt) + (plain.length > 220 ? '…' : '') + '</p>' +
    '<a class="issue-read-link" href="' + esc(url) + '">முழுப் படைப்பையும் வாசிக்க ↗</a></article>';
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).send('Method Not Allowed');
  }

  const category = String(req.query?.category || '');
  const page = pages[category];
  if (!page) return res.status(404).send('பக்கம் கிடைக்கவில்லை.');

  try {
    const filePath = path.join(__dirname, '..', page.file);
    let html = fs.readFileSync(filePath, 'utf8');

    const endpoint = new URL('/rest/v1/posts', SUPABASE_URL);
    endpoint.search = new URLSearchParams({
      select: 'id,title,author,category,content,author_avatar_url,image_url,display_date,created_at',
      category: 'eq.' + category,
      published: 'eq.true',
      order: 'created_at.desc',
      limit: '500'
    }).toString();

    const response = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_PUBLIC_KEY,
        Authorization: 'Bearer ' + SUPABASE_PUBLIC_KEY,
        Accept: 'application/json'
      }
    });
    if (!response.ok) {
      console.error('Category page Supabase response:', response.status, await response.text());
      return res.status(502).send('படைப்புகளை இப்போது ஏற்ற முடியவில்லை.');
    }

    const posts = await response.json();
    const cards = (Array.isArray(posts) ? posts : []).map(post => renderPost(post, page.label)).join('\n');
    const listing = cards || '<p class="editorial-empty">இந்தப் பிரிவில் தற்போது வெளியிடப்பட்ட படைப்புகள் இல்லை.</p>';
    const marker = '<div id="postsContainer"></div>';
    if (!html.includes(marker)) {
      console.error('Category page postsContainer marker missing:', page.file);
      return res.status(500).send('பக்கத்தை உருவாக்க முடியவில்லை.');
    }
    html = html.replace(marker, '<div id="postsContainer" data-server-rendered-category="' + esc(category) + '">' + listing + '</div>');
    if (cards) html = html.replace('id="comingSoonBox"', 'id="comingSoonBox" hidden');

    const categorySchema = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: page.label + ' – பவிழிதழ்',
      description: 'பவிழிதழில் வெளியாகியுள்ள தமிழ் ' + page.label + ' படைப்புகள் மற்றும் படைப்பாளர்களின் தொகுப்பு.',
      url: SITE + '/' + page.file,
      inLanguage: 'ta',
      isPartOf: { '@type': 'WebSite', name: 'பவிழிதழ்', url: SITE + '/' },
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: Array.isArray(posts) ? posts.length : 0,
        itemListElement: (Array.isArray(posts) ? posts : []).map((post, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: post.title || 'இலக்கியப் படைப்பு',
          url: SITE + '/works/' + encodeURIComponent(slugify(post.title) + '--' + String(post.id))
        }))
      }
    };
    html = html.replace('</head>', '<script type="application/ld+json">' + JSON.stringify(categorySchema).replace(/</g, '\\u003c') + '</script></head>');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).send(html);
  } catch (error) {
    console.error('Category page render error:', error);
    return res.status(500).send('பக்கத்தை இப்போது ஏற்ற முடியவில்லை.');
  }
};
