const SUPABASE_URL = 'https://guuowevezqqscpppehcr.supabase.co';
const SUPABASE_PUBLIC_KEY = 'sb_publishable_HonZEhmBJBT5N34Ub3XAIg_UWZPKGkD';
const SITE = 'https://www.pavizhithazh.com';

const categories = {
  kavithai: 'கவிதை',
  kathai: 'சிறுகதை',
  katturai: 'கட்டுரை',
  aaivukatturai: 'இலக்கிய விமர்சனம்',
  kulandhai: 'குழந்தை இலக்கியம்'
};

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch]);

const slugify = value => String(value || 'ilakkiya-padaippu')
  .normalize('NFC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, '-')
  .replace(/^-+|-+$/g, '').slice(0, 90).replace(/-+$/g, '') || 'ilakkiya-padaippu';

const workUrl = post => '/works/' + encodeURIComponent(slugify(post.title) + '--' + String(post.id));
const plainText = value => String(value || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
const wordCount = value => String(value || '').trim().split(/\s+/).filter(Boolean).length;
const lineCount = value => String(value || '').split(/\r?\n/).filter(line => line.trim()).length;

function featuredCard(post, index) {
  const category = categories[post.category] || 'இலக்கியப் படைப்பு';
  const excerpt = plainText(post.content).slice(0, 145);
  return '<article class="featured-work-card featured-work-' + (index + 1) + '">' +
    '<span class="featured-number">0' + (index + 1) + '</span>' +
    '<p class="work-category">' + esc(category) + '</p>' +
    '<h3>' + esc(post.title || 'தலைப்பிடப்படாத படைப்பு') + '</h3>' +
    '<p class="work-excerpt">' + esc(excerpt) + (plainText(post.content).length > 145 ? '…' : '') + '</p>' +
    '<div class="work-meta"><span>' + esc(post.author || 'பெயர் குறிப்பிடப்படவில்லை') + '</span><span>' + esc(post.display_date || '') + '</span></div>' +
    '<a href="' + esc(workUrl(post)) + '" class="work-read-link">படைப்பைப் படிக்க <span>❧</span></a></article>';
}

function recentRow(post) {
  const category = categories[post.category] || 'இலக்கியப் படைப்பு';
  return '<a class="new-work-row" href="' + esc(workUrl(post)) + '">' +
    '<span class="new-work-mark">❧</span><span class="new-work-main"><strong>' +
    esc(post.title || 'தலைப்பிடப்படாத படைப்பு') + '</strong><small>' + esc(category) + ' · ' +
    esc(post.author || 'எழுத்தாளர்') + '</small></span><span class="new-work-date">' +
    esc(post.display_date || '') + '</span><span class="new-work-arrow">↗</span></a>';
}

function workCard(post, index) {
  const category = categories[post.category] || 'இலக்கியப் படைப்பு';
  const content = plainText(post.content);
  const excerpt = content.slice(0, 220);
  const avatar = post.author_avatar_url || '/images/default_author.svg';
  const image = post.image_url
    ? '<img class="post-preview-image" src="' + esc(post.image_url) + '" alt="' + esc(post.title || 'படைப்பு') + '" loading="lazy">'
    : '';
  return '<article class="post-card post-preview-card" data-server-rendered-post data-home-index="' + index + '"' + (index >= 25 ? ' hidden' : '') + '>' +
    '<div class="post-author-bar"><img src="' + esc(avatar) + '" class="author-avatar" alt="' + esc(post.author || 'எழுத்தாளர்') + '" loading="lazy"><div>' +
    '<a class="author-name" href="/author.html?name=' + encodeURIComponent(post.author || '') + '">' + esc(post.author || 'எழுத்தாளர்') + '</a>' +
    '<div class="post-preview-date">' + esc(post.display_date || '') + '</div></div></div>' +
    '<p class="work-category">' + esc(category) + '</p><h3 class="post-preview-title">' + esc(post.title || 'தலைப்பிடப்படாத படைப்பு') + '</h3>' +
    '<div class="post-stats">📝 சொற்கள்: ' + wordCount(post.content) + ' · 📃 வரிகள்: ' + lineCount(post.content) + '</div>' +
    image + '<p class="post-preview-excerpt">' + esc(excerpt) + (content.length > 220 ? '…' : '') + '</p>' +
    '<a class="issue-read-link" href="' + esc(workUrl(post)) + '">முழுப் படைப்பையும் வாசிக்க ↗</a></article>';
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).send('Method Not Allowed');
  }

  try {
    const endpoint = new URL('/rest/v1/posts', SUPABASE_URL);
    endpoint.search = new URLSearchParams({
      select: 'id,title,author,category,content,author_avatar_url,image_url,display_date,created_at',
      published: 'eq.true',
      order: 'created_at.desc',
      limit: '1000'
    }).toString();

    const posts = [];
    let rangeStart = 0;
    while (true) {
      const rangeEnd = rangeStart + 999;
      const response = await fetch(endpoint, {
        headers: {
          apikey: SUPABASE_PUBLIC_KEY,
          Authorization: 'Bearer ' + SUPABASE_PUBLIC_KEY,
          Accept: 'application/json',
          Range: rangeStart + '-' + rangeEnd
        }
      });

      if (!response.ok) {
        console.error('Homepage Supabase response:', response.status, await response.text());
        return res.status(502).send('முகப்புப் பக்கப் படைப்புகளை இப்போது ஏற்ற முடியவில்லை.');
      }

      const rows = await response.json();
      const batch = Array.isArray(rows) ? rows : [];
      posts.push(...batch);
      if (batch.length < 1000) break;
      rangeStart += 1000;
    }
    const htmlPath = require('path').join(__dirname, '..', 'index.html');
    const fs = require('fs');
    let html = fs.readFileSync(htmlPath, 'utf8');

    const featured = posts.slice(0, 3).map(featuredCard).join('\n');
    const recent = posts.slice(0, 5).map(recentRow).join('\n');
    const archive = posts.slice(0, 100).map(workCard).join('\n');

    html = html.replace(
      '<div class="editorial-grid" id="featuredWorksGrid"></div>',
      '<div class="editorial-grid" id="featuredWorksGrid" data-server-rendered-home="true">' +
        (featured || '<p class="editorial-empty">விரைவில் புதிய படைப்புகள் வெளியாகும்.</p>') + '</div>'
    );
    html = html.replace(
      '<div class="new-works-list" id="newWorksList"></div>',
      '<div class="new-works-list" id="newWorksList" data-server-rendered-home="true">' +
        (recent || '<p class="editorial-empty">விரைவில் புதிய படைப்புகள் வெளியாகும்.</p>') + '</div>'
    );
    html = html.replace(
      '<div id="postsContainer"></div>',
      '<div id="postsContainer" data-server-rendered-home="true">' +
        (archive || '<p class="editorial-empty">இந்தப் பகுதியில் தற்போது வெளியிடப்பட்ட படைப்புகள் இல்லை.</p>') + '</div>' +
        (posts.length > 25 ? '<div class="home-load-more-wrap"><button type="button" id="homeLoadMore" class="home-load-more" data-load-stage="first">மேலும் ' + Math.min(75, posts.length - 25) + ' படைப்புகளைக் காண்க <span aria-hidden="true">↓</span></button><p class="home-load-more-status" id="homeLoadMoreStatus" aria-live="polite"></p></div>' : '')
    );
    if (posts.length) html = html.replace('id="comingSoonBox"', 'id="comingSoonBox" hidden');

    const description = posts.length
      ? 'பவிழிதழில் வெளியாகியுள்ள தமிழ் கவிதைகள், சிறுகதைகள், கட்டுரைகள், இலக்கிய விமர்சனங்கள் மற்றும் குழந்தை இலக்கியப் படைப்புகளைப் படைப்பாளர்களின் பெயர்களுடன் வாசிக்கவும்.'
      : 'பவிழிதழ் – தமிழ் இணைய இலக்கியக் காலாண்டிதழ். புதிய மற்றும் வளர்ந்து வரும் படைப்பாளர்களின் அசல் தமிழ் இலக்கியப் படைப்புகள்.';
    html = html.replace(
      '<meta name="description" content="பவிழிதழ் இளம் மற்றும் வளர்ந்து வரும் படைப்பாளர்களின் அசல் தமிழ் கவிதைகள், சிறுகதைகள், கட்டுரைகள், இலக்கிய விமர்சனங்கள் மற்றும் குழந்தை இலக்கியத்தை ஆசிரியர் குழு பரிசீலனையுடன் வெளியிடும் இணைய இலக்கியக் காலாண்டிதழ்.">',
      '<meta name="description" content="' + esc(description) + '">'
    );

    const homeSchema = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'பவிழிதழ் – தமிழ் இலக்கியப் படைப்புகள்',
      description,
      url: SITE + '/',
      inLanguage: 'ta',
      isPartOf: { '@type': 'WebSite', name: 'பவிழிதழ்', url: SITE + '/' },
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: Math.min(posts.length, 20),
        itemListElement: posts.slice(0, 20).map((post, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: post.title || 'இலக்கியப் படைப்பு',
          url: SITE + workUrl(post)
        }))
      }
    };
    html = html.replace('</head>', '<script type="application/ld+json">' + JSON.stringify(homeSchema).replace(/</g, '\\u003c') + '</script></head>');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).send(html);
  } catch (error) {
    console.error('Homepage render error:', error);
    return res.status(500).send('முகப்புப் பக்கத்தை இப்போது ஏற்ற முடியவில்லை.');
  }
};
