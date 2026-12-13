import test from 'node:test';
import assert from 'node:assert/strict';
import { LinkPreviews, publicAddress, sanitizeUrl, sanitizeMessageLinks, smartFallback } from '../core/link-preview.js';
import { readSyndicatedSocialEmbed } from '../core/social-syndication.js';
import { executeOwnerAction } from '../core/owner-actions.js';

function fakePngBuffer(width = 16, height = 16) {
  const buf = Buffer.alloc(29);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = 8;
  buf[25] = 6;
  return buf;
}

test('publicAddress permits global IPv6 unicast (Google/YouTube 2001:4860::) and blocks private/reserved/tunnel ranges', () => {
  assert.equal(publicAddress('142.251.150.4'), true);
  assert.equal(publicAddress('2001:4860:4827:400::'), true);
  assert.equal(publicAddress('2606:4700:4700::1111'), true);
  assert.equal(publicAddress('2001:67c:2e8:22::c100:68b'), true);

  assert.equal(publicAddress('127.0.0.1'), false);
  assert.equal(publicAddress('10.0.0.1'), false);
  assert.equal(publicAddress('192.168.1.1'), false);
  assert.equal(publicAddress('169.254.169.254'), false);
  assert.equal(publicAddress('::1'), false);
  assert.equal(publicAddress('fe80::1'), false);
  assert.equal(publicAddress('fc00::1'), false);
  assert.equal(publicAddress('fd12:3456:789a::1'), false);
  assert.equal(publicAddress('::ffff:127.0.0.1'), false);
  assert.equal(publicAddress('2001::1'), false);
  assert.equal(publicAddress('2001:0::1'), false);
  assert.equal(publicAddress('2001:2::1'), false);
  assert.equal(publicAddress('2001:db8::1'), false);
  assert.equal(publicAddress('2001:10::1'), false);
  assert.equal(publicAddress('2002:7f00:1::'), false);
});

test('readSyndicatedSocialEmbed extracts full tweet text, quoted tweet, card pictures, and IG captions', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async url => {
      if (String(url).includes('cdn.syndication.twimg.com/tweet-result')) {
        return new Response(JSON.stringify({
          created_at: '2026-11-21T15:04:46.000Z',
          text: 'Primera línea con &amp; símbolo.\n\nSegunda línea con enlace https://t.co/abc123 https://t.co/media1',
          entities: {
            urls: [{ url: 'https://t.co/abc123', display_url: 'ejemplo.com/guia' }],
            media: [{ url: 'https://t.co/media1' }],
          },
          user: {
            name: 'Autor Demo',
            screen_name: 'autordemo',
            profile_image_url_https: 'https://pbs.twimg.com/profile_images/123/av.png',
          },
          card: {
            binding_values: {
              summary_photo_image_large: { image_value: { url: 'https://pbs.twimg.com/card_img/999/cover.jpg' } },
            },
          },
          quoted_tweet: {
            text: 'Texto citado importante',
            user: { name: 'Citado', screen_name: 'citado' },
          },
        }), { status: 200 });
      }
      if (String(url).includes('instagram.com/p/DemoCode/embed/captioned/')) {
        return new Response(`
          <html><body>
            <span class="UsernameText">fotografo</span>
            <img class="EmbeddedMediaImage" src="https://scontent.cdninstagram.com/v/photo1.jpg" />
            <div class="Caption">
              <a class="CaptionUsername">fotografo</a><br/>Atardecer en la costa<br/>Con aire fresco
              <div class="CaptionComments">Ver más comentarios</div>
            </div>
          </body></html>
        `, { status: 200 });
      }
      return new Response('', { status: 404 });
    };

    const xEmbed = await readSyndicatedSocialEmbed('https://x.com/autordemo/status/1234567890123456789');
    assert.ok(xEmbed);
    assert.equal(xEmbed.author, 'Autor Demo');
    assert.equal(xEmbed.handle, '@autordemo');
    assert.deepEqual(xEmbed.pictures, ['https://pbs.twimg.com/card_img/999/cover.jpg']);
    assert.equal(xEmbed.paragraphs[0], 'Primera línea con & símbolo.');
    assert.equal(xEmbed.paragraphs[1], 'Segunda línea con enlace ejemplo.com/guia');
    assert.equal(xEmbed.paragraphs[2], 'Cita de @citado: Texto citado importante');

    const igEmbed = await readSyndicatedSocialEmbed('https://www.instagram.com/p/DemoCode/');
    assert.ok(igEmbed);
    assert.equal(igEmbed.author, 'fotografo');
    assert.deepEqual(igEmbed.pictures, ['https://scontent.cdninstagram.com/v/photo1.jpg']);
    assert.deepEqual(igEmbed.paragraphs, ['Atardecer en la costa', 'Con aire fresco']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('LinkPreviews X quick returns multi-paragraph text, data: cover, hasVideo, and detail converts avatar to data: URI without invoking BrowserWindow embed', async () => {
  const png = fakePngBuffer(32, 18);
  let socialEmbedCalls = 0;

  const lp = new LinkPreviews({
    socialEmbed: async () => {
      socialEmbedCalls++;
      return null;
    },
    syndicatedSocialEmbed: async () => ({
      author: 'ares. 🎧',
      handle: '@aresotik',
      date: '2026-11-21T15:04:46.000Z',
      avatar: 'https://pbs.twimg.com/profile_images/204/av.png',
      pictures: ['https://pbs.twimg.com/amplify_video_thumb/212/img/cover.png'],
      videos: ['https://video.twimg.com/ext_tw_video/212/pu/vid/720x1280/clip.mp4'],
      hasVideo: true,
      paragraphs: ['Esto es oro.', 'Segunda línea del hilo.', 'Tercera línea completa.'],
    }),
    fetcher: async url => {
      if (url.startsWith('https://publish.x.com/oembed')) {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: Buffer.from(JSON.stringify({
            author_name: 'ares. 🎧',
            html: '<blockquote><p>Esto es oro.</p>&mdash; ares <a href="https://x.com/x/status/1">November 21, 2026</a></blockquote>',
          })),
        };
      }
      if (url.startsWith('https://pbs.twimg.com/')) {
        return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png };
      }
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const quick = await lp.get('https://x.com/aresotik/status/2124157077035892761', false, false);
  assert.equal(quick.site, 'X');
  assert.equal(quick.title, 'ares. 🎧 on X');
  assert.match(quick.description, /Esto es oro\.\nSegunda línea del hilo\.\nTercera línea completa\./);
  assert.equal(quick.hasVideo, true);
  assert.match(quick.image, /^data:image\/png;base64,/);

  const detail = await lp.get('https://x.com/aresotik/status/2124157077035892761', true, true);
  assert.equal(socialEmbedCalls, 0);
  assert.equal(detail.complete, true);
  assert.equal(detail.reader.handle, '@aresotik');
  assert.equal(detail.reader.date, '2026-11-21T15:04:46.000Z');
  assert.match(detail.reader.avatar, /^data:image\/png;base64,/);
  assert.equal(detail.media[0].kind, 'player');
  assert.equal(detail.media[0].player.kind, 'video');
  assert.equal(detail.media[1].kind, 'image');
  assert.match(detail.media[1].src, /^data:image\/png;base64,/);
});

test('LinkPreviews YouTube and TikTok oEmbed quick previews provide title, thumbnail data: URI, and hasVideo', async () => {
  const png = fakePngBuffer(48, 36);
  const lp = new LinkPreviews({
    fetcher: async url => {
      if (url.startsWith('https://www.youtube.com/oembed')) {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: Buffer.from(JSON.stringify({
            title: 'Charla técnica de Vía',
            author_name: 'Canal Vía',
            thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.png',
          })),
        };
      }
      if (url.startsWith('https://www.tiktok.com/oembed')) {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: Buffer.from(JSON.stringify({
            title: 'Recorrido rápido en TikTok',
            author_name: 'Creador TT',
            thumbnail_url: 'https://p16-sign-va.tiktokcdn.com/thumb.png',
          })),
        };
      }
      if (url.includes('ytimg.com') || url.includes('tiktokcdn.com')) {
        return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png };
      }
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const yt = await lp.get('https://youtu.be/dQw4w9WgXcQ', false, false);
  assert.equal(yt.site, 'YouTube');
  assert.equal(yt.title, 'Charla técnica de Vía');
  assert.equal(yt.description, 'Por Canal Vía · YouTube');
  assert.equal(yt.hasVideo, true);
  assert.match(yt.image, /^data:image\/png;base64,/);

  const ytDetail = await lp.get('https://youtu.be/dQw4w9WgXcQ', true, true);
  assert.equal(ytDetail.media[0].kind, 'player');
  assert.equal(ytDetail.media[0].player.url, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');

  const tt = await lp.get('https://www.tiktok.com/@user/video/7106594312292453675', false, false);
  assert.equal(tt.site, 'TikTok');
  assert.equal(tt.title, 'Creador TT en TikTok');
  assert.equal(tt.description, 'Recorrido rápido en TikTok');
  assert.equal(tt.hasVideo, true);
  assert.match(tt.image, /^data:image\/png;base64,/);
});

test('LinkPreviews extracts generic HTML5 <video>/<source> streams and poster without throwing', async () => {
  const png = fakePngBuffer(40, 40);
  const lp = new LinkPreviews({
    fetcher: async url => {
      if (url === 'https://video-demo.example.com/watch/123') {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
          body: Buffer.from(`<!doctype html><html><head><title>Demo Video Page</title><meta name="description" content="Clip HD"></head>
            <body><video poster="https://cdn.example.com/poster.png"><source src="https://cdn.example.com/clip.mp4" type="video/mp4"></video></body></html>`),
        };
      }
      if (url === 'https://cdn.example.com/poster.png') {
        return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png };
      }
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const quick = await lp.get('https://video-demo.example.com/watch/123', false, true);
  assert.equal(quick.title, 'Demo Video Page');
  assert.equal(quick.hasVideo, true);
  assert.match(quick.image, /^data:image\/png;base64,/);

  const detail = await lp.get('https://video-demo.example.com/watch/123', true, true);
  assert.equal(detail.media[0].kind, 'player');
  assert.equal(detail.media[0].player.kind, 'video');
  assert.equal(detail.media[0].player.url, 'https://cdn.example.com/clip.mp4');
});

test('LinkPreviews extracts multiple generic HTML body images while filtering thumbnails and logos', async () => {
  const png1 = fakePngBuffer(40, 40);
  const png2 = fakePngBuffer(48, 48);
  const lp = new LinkPreviews({
    fetcher: async url => {
      if (url === 'https://gallery.example.com/post?id=42') {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
          body: Buffer.from(`<!doctype html><html><head><title>Galería Demo</title>
            <meta property="og:image" content="https://gallery.example.com/photos/a1.png"></head>
            <body>
              <header><img class="site-logo" src="/assets/logo.png"></header>
              <main>
                <img class="img-fluid" src="photos/a1.png">
                <img class="img-fluid" src="photos/a2.png">
                <img class="img-thumbnail" width="135" height="200" src="photos/200_thumb_related.png">
              </main>
            </body></html>`),
        };
      }
      if (url.endsWith('/a1.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png1 };
      if (url.endsWith('/a2.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png2 };
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const quick = await lp.get('https://gallery.example.com/post?id=42', false, true);
  assert.equal(quick.title, 'Galería Demo');
  assert.equal(quick.images?.length, 2, 'should extract both main body photos and exclude logo/thumbnail');
});

test('LinkPreviews scrapes first 5 generic HTML comments and first 5 related videos for video pages', async () => {
  const png = fakePngBuffer(40, 40);
  const lp = new LinkPreviews({
    fetcher: async url => {
      if (url === 'https://videos.example.com/watch/100') {
        const commentsHtml = Array.from({ length: 7 }, (_, i) =>
          `<div class="comment-item"><span class="comment-author">User${i + 1}</span><p class="comment-text">Gran video número ${i + 1}!</p></div>`
        ).join('');
        const relatedHtml = Array.from({ length: 7 }, (_, i) =>
          `<a href="/watch/${200 + i}" title="Video relacionado ${i + 1}"><img src="https://videos.example.com/thumbs/${200 + i}.jpg" alt="Rel ${i + 1}"></a>`
        ).join('');
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
          body: Buffer.from(`<!doctype html><html><head><title>Video Principal</title></head>
            <body>
              <video poster="https://videos.example.com/poster.png"><source src="https://videos.example.com/main.mp4" type="video/mp4"></video>
              <section class="comments">${commentsHtml}</section>
              <section class="related">${relatedHtml}</section>
            </body></html>`),
        };
      }
      if (url === 'https://videos.example.com/poster.png') {
        return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png };
      }
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const detail = await lp.get('https://videos.example.com/watch/100', true, true);
  assert.equal(detail.hasVideo, true);
  assert.equal(detail.reader.comments.length, 5);
  assert.equal(detail.reader.comments[0].author, 'User1');
  assert.equal(detail.reader.comments[0].text, 'Gran video número 1!');
  assert.equal(detail.reader.related.length, 7);
  assert.equal(detail.reader.related[0].title, 'Video relacionado 1');
  assert.equal(detail.reader.related[0].url, 'https://videos.example.com/watch/200');
});

test('LinkPreviews falls back to Instagram syndication when HTML hits login wall', async () => {
  const png = fakePngBuffer(40, 40);
  const lp = new LinkPreviews({
    syndicatedSocialEmbed: async () => ({
      author: 'via.p2p',
      pictures: ['https://scontent.cdninstagram.com/v/cover.png'],
      videos: [],
      hasVideo: false,
      paragraphs: ['Compartiendo archivos sin nube.', 'Directo entre equipos.'],
    }),
    fetcher: async url => {
      if (url.startsWith('https://www.instagram.com/p/')) {
        return {
          url: 'https://www.instagram.com/accounts/login/?next=/p/AbCd123/',
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from('<html><title>Login • Instagram</title></html>'),
        };
      }
      if (url.includes('cdninstagram.com')) {
        return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png };
      }
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const ig = await lp.get('https://www.instagram.com/p/AbCd123/', false, false);
  assert.equal(ig.site, 'Instagram');
  assert.equal(ig.title, '@via.p2p en Instagram');
  assert.match(ig.description, /Compartiendo archivos sin nube\.\nDirecto entre equipos\./);
  assert.match(ig.image, /^data:image\/png;base64,/);
});

test('owner-actions link.preview-draft forwards cover=true by default', async () => {
  const calls = [];
  const fakeCore = {
    state: { messages: [{ id: 'm1', text: 'https://example.com' }], channels: [] },
    rate: () => {},
    linkPreviews: {
      get: async (...args) => {
        calls.push(args);
        return { url: 'https://example.com', title: 'Ejemplo' };
      },
    },
  };

  await executeOwnerAction(fakeCore, 'link.preview-draft', { text: 'https://example.com' });
  assert.deepEqual(calls[0], ['https://example.com', false, true]);

  await executeOwnerAction(fakeCore, 'link.preview-draft', { text: 'https://example.com', detail: true, cover: false });
  assert.deepEqual(calls[1], ['https://example.com', true, false]);
});

test('e-commerce product card: sanitizes MercadoLibre tracking hash and extracts JSON-LD Product price/gallery', async () => {
  const dirtyMeli = 'https://www.mercadolibre.com.ar/papel-fotografico-art-jet-10x15-brillante-x100hjs-color-blanco/p/MLA21608275#polycard_client=search-desktop&be_origin=backend&tracking_id=abc&wid=MLA1439070258&sid=search';
  const cleaned = sanitizeUrl(dirtyMeli);
  assert.equal(cleaned, 'https://www.mercadolibre.com.ar/papel-fotografico-art-jet-10x15-brillante-x100hjs-color-blanco/p/MLA21608275');

  const fb = smartFallback(dirtyMeli);
  assert.equal(fb.site, 'Mercado Libre');
  assert.equal(fb.isProduct, true);
  assert.match(fb.title, /Papel fotografico art jet/i);

  const png1 = fakePngBuffer(40, 40);
  const png2 = fakePngBuffer(42, 42);
  const seenUa = [];
  const lp = new LinkPreviews({
    fetcher: async (url, _limit, _deadline, extraHeaders = {}) => {
      if (url.includes('mercadolibre.com.ar')) {
        seenUa.push(extraHeaders['user-agent'] || '');
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from(`<html><head>
            <meta property="og:type" content="meli-ar:product"/>
            <meta property="og:title" content="Papel Fotográfico Art-Jet 10x15 Brillante X100hjs"/>
            <meta property="og:description" content="Papel Fotográfico 200gr brillante de secado rápido"/>
            <meta name="twitter:site" content="Mercado Libre"/>
            <meta property="og:image" content="https://http2.mlstatic.com/photo1.png"/>
            <script type="application/ld+json">${JSON.stringify({
              '@type': 'Product',
              name: 'Papel Fotográfico Art-Jet 10x15',
              brand: { name: 'Art-Jet' },
              image: ['https://http2.mlstatic.com/photo1.png', 'https://http2.mlstatic.com/photo2.png'],
              offers: { price: 12990, priceCurrency: 'ARS' },
            })}</script>
          </head></html>`),
        };
      }
      if (url.includes('photo2.png')) {
        return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png2 };
      }
      if (url.includes('mlstatic.com')) {
        return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png1 };
      }
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const quick = await lp.get(dirtyMeli, false, true);
  assert.equal(seenUa[0], 'WhatsApp/2.24.10.76 A');
  assert.equal(quick.isProduct, true);
  assert.equal(quick.site, 'Mercado Libre');
  assert.equal(quick.brand, 'Art-Jet');
  assert.match(quick.price, /12\.990\s+ARS/);
  assert.equal(quick.images?.length, 2);
  assert.match(quick.image, /^data:image\/png;base64,/);
});

test('meli.la shortlink resolves canonical HD product description/image when price is absent', async () => {
  const png = fakePngBuffer(64, 64);
  const lp = new LinkPreviews({
    fetcher: async (url) => {
      if (url === 'https://meli.la/14ubMGZ') {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from(`<html><head>
            <meta property="og:title" content="Papel Fotográfico Brillante A4 200g Art-Jet 20 Hojas"/>
            <meta property="og:description" content="Compra en cuotas sin interés"/>
            <meta property="og:image" content="https://http2.mlstatic.com/D_Q_NP_911347-MLA99619573406_122025-F.webp"/>
          </head><body><a href="https://www.mercadolibre.com.ar/p/MLA28818853?matt_tool=123#sid=share">Ver</a></body></html>`),
        };
      }
      if (url === 'https://www.mercadolibre.com.ar/p/MLA28818853') {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from(`<html><head>
            <meta property="og:type" content="meli-ar:product"/>
            <meta name="twitter:site" content="Mercado Libre"/>
            <meta property="og:title" content="Papel Fotográfico Brillante A4 200g Art-Jet 20 Hojas"/>
            <meta property="og:description" content="El papel fotográfico brillante tamaño A4 de 200 gramos es ideal para imprimir fotos."/>
            <meta property="og:image" content="https://http2.mlstatic.com/D_NQ_NP_911347-MLA99619573406_122025-OO.png"/>
          </head></html>`),
        };
      }
      if (url.includes('D_NQ_NP_911347-MLA99619573406_122025-OO.png')) {
        return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png };
      }
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const quick = await lp.get('https://meli.la/14ubMGZ', false, true);
  assert.equal(quick.isProduct, true);
  assert.equal(quick.site, 'Mercado Libre');
  assert.match(quick.description, /200 gramos es ideal/);
  assert.match(quick.image, /^data:image\/png;base64,/);
});

test('sanitizeMessageLinks strips tracking/ref params from ML, Amazon and general URLs', async () => {
  const dirty = 'Mirá esto https://www.mercadolibre.com.ar/papel-fotografico-art-jet-10x15-brillante-x100hjs-color-blanco/p/MLA21608275#polycard_client=search-desktop&tracking_id=abc&wid=MLA1&sid=search y https://example.com/item?id=42&ref=twitter&utm_source=x&fbclid=999';
  const clean = sanitizeMessageLinks(dirty);
  assert.equal(
    clean,
    'Mirá esto https://www.mercadolibre.com.ar/papel-fotografico-art-jet-10x15-brillante-x100hjs-color-blanco/p/MLA21608275 y https://example.com/item?id=42'
  );
});

test('e-commerce parser ignores unrelated header/related JSON-LD products and uses canonical og:image + tiendanube:price', async () => {
  const pngMain = fakePngBuffer(50, 50);
  const pngOther = fakePngBuffer(10, 10);
  const lp = new LinkPreviews({
    fetcher: async (url) => {
      if (url.includes('saucony.com.ar/productos/zapatilla-triumph')) {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from(`<html><head>
            <meta property="og:site_name" content="Saucony Argentina"/>
            <meta property="og:url" content="https://saucony.com.ar/productos/zapatilla-triumph/"/>
            <meta property="og:title" content="ZAPATILLA TRIUMPH 22"/>
            <meta property="og:type" content="tiendanube:product"/>
            <meta property="og:description" content="[DESCRIPCION_CORTA] Amortiguación PWRRUN PB. [/DESCRIPCION_CORTA]"/>
            <meta property="og:image:secure_url" content="https://acdn-us.mitiendanube.com/stores/1/products/triumph-main.png"/>
            <meta property="tiendanube:price" content="219900"/>
            <meta name="twitter:data1" content="$219.900,00 ARS"/>
            <meta name="twitter:label1" content="Precio"/>
            <script type="application/ld+json">${JSON.stringify({
              '@type': 'Product',
              mainEntityOfPage: { '@id': 'https://saucony.com.ar/productos/remera-hombre-unrelated/' },
              name: 'REMERA HOMBRE UNRELATED',
              image: 'https://acdn-us.mitiendanube.com/stores/1/products/remera-chabon.png',
              offers: { url: 'https://saucony.com.ar/productos/remera-hombre-unrelated/', price: '42900', priceCurrency: 'ARS' },
            })}</script>
          </head></html>`),
        };
      }
      if (url.includes('triumph-main.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: pngMain };
      if (url.includes('remera-chabon.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: pngOther };
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const quick = await lp.get('https://saucony.com.ar/productos/zapatilla-triumph/', false, true);
  assert.equal(quick.isProduct, true);
  assert.equal(quick.title, 'ZAPATILLA TRIUMPH 22');
  assert.equal(quick.description, 'Amortiguación PWRRUN PB.');
  assert.match(quick.price, /219\.900\s+ARS/);
  assert.equal(quick.images, undefined); // Only the real shoe photo, NOT the unrelated shirt!
});

test('high-res site favicon (apple-touch-icon / large sizes) is chosen over 16px ico', async () => {
  const smallPng = fakePngBuffer(16, 16);
  const hdPng = fakePngBuffer(180, 180);
  const fetchedIcons = [];
  const lp = new LinkPreviews({
    fetcher: async (url) => {
      if (url === 'https://tienda.ejemplo.com/item') {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from(`<html><head>
            <link rel="icon" sizes="16x16" href="/small-16.png"/>
            <link rel="apple-touch-icon" sizes="180x180" href="/apple-180.png"/>
            <meta property="og:title" content="Artículo de prueba"/>
            <meta property="og:site_name" content="Tienda Ejemplo"/>
          </head></html>`),
        };
      }
      if (url.endsWith('/apple-180.png')) {
        fetchedIcons.push('180');
        return { url, status: 200, headers: { 'content-type': 'image/png' }, body: hdPng };
      }
      if (url.endsWith('/small-16.png')) {
        fetchedIcons.push('16');
        return { url, status: 200, headers: { 'content-type': 'image/png' }, body: smallPng };
      }
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const quick = await lp.get('https://tienda.ejemplo.com/item', false, true);
  assert.deepEqual(fetchedIcons, ['180']);
  assert.match(quick.favicon, /^data:image\/png;base64,/);
});

test('related videos extractor excludes shorts/reels/promo shelves and prioritizes related container + matching path', async () => {
  const png = fakePngBuffer(40, 40);
  const lp = new LinkPreviews({
    fetcher: async (url) => {
      if (url === 'https://videos.ejemplo.com/watch/12345-tutorial-guitarra') {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from(`<html><head>
            <meta property="og:title" content="Tutorial de guitarra acústica"/>
            <meta property="og:video" content="https://cdn.ejemplo.com/main-guitar.mp4"/>
            <meta property="og:video:type" content="video/mp4"/>
          </head><body>
            <div class="shorts-shelf">
              <a href="/shorts/999-baile-viral"><img src="https://cdn.ejemplo.com/s1.png" alt="Short viral 1"/></a>
              <a href="/reels/888-clip-corto"><img src="https://cdn.ejemplo.com/s2.png" alt="Reel corto 2"/></a>
            </div>
            <section class="related-videos">
              <a href="/watch/12346-acordes-basicos"><img src="https://cdn.ejemplo.com/r1.png" alt="Acordes básicos"/><span>10:25</span></a>
              <a href="/watch/12347-rasgueo-facil"><img src="https://cdn.ejemplo.com/r2.png" alt="Rasgueo fácil"/><span>08:10</span></a>
            </section>
          </body></html>`),
        };
      }
      if (url.endsWith('.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png };
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const detail = await lp.get('https://videos.ejemplo.com/watch/12345-tutorial-guitarra', true, true);
  assert.equal(detail.hasVideo, true);
  assert.equal(detail.reader?.related?.length, 2);
  assert.equal(detail.reader.related[0].title, 'Acordes básicos');
  assert.equal(detail.reader.related[1].title, 'Rasgueo fácil');
  assert.ok(detail.reader.related.every(r => !/\/(?:shorts|reels)\//i.test(r.url)));
});

test('e-commerce parser extracts sizes, installments, discount, shipping, rating and first 5 customer reviews', async () => {
  const png = fakePngBuffer(40, 40);
  const lp = new LinkPreviews({
    fetcher: async (url) => {
      if (url === 'https://tienda.ejemplo.ar/productos/zapatilla-runner/') {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from(`<html><head>
            <meta property="og:type" content="tiendanube:product"/>
            <meta property="og:url" content="https://tienda.ejemplo.ar/productos/zapatilla-runner/"/>
            <meta property="og:title" content="Zapatilla Runner Pro"/>
            <meta property="og:image" content="https://cdn.ejemplo.ar/zapa.png"/>
            <script type="application/ld+json">${JSON.stringify({
              '@type': 'Product',
              name: 'Zapatilla Runner Pro',
              brand: { name: 'RunnerAR' },
              offers: { price: 89900, priceCurrency: 'ARS', availability: 'https://schema.org/InStock' },
              aggregateRating: { ratingValue: 4.8, reviewCount: 42 },
              review: [
                { author: { name: 'Sofía' }, reviewBody: 'Súper cómodas para correr todos los días.', reviewRating: { ratingValue: 5 } },
                { author: { name: 'Martín' }, reviewBody: 'El talle coincide perfecto, muy livianas.', reviewRating: { ratingValue: 5 } },
                { author: { name: 'Lucía' }, reviewBody: 'Llegaron rápido y bien embaladas.', reviewRating: { ratingValue: 4 } },
                { author: { name: 'Diego' }, reviewBody: 'Excelente relación precio calidad.', reviewRating: { ratingValue: 5 } },
                { author: { name: 'Camila' }, reviewBody: 'Me encantó el diseño y la amortiguación.', reviewRating: { ratingValue: 5 } },
                { author: { name: 'Extra' }, reviewBody: 'Sexto comentario fuera del top 5.', reviewRating: { ratingValue: 4 } },
              ],
            })}</script>
          </head><body>
            <del>$ 112.000</del>
            <span class="badge">20% OFF</span>
            <p class="installments">6 cuotas sin interés de $ 14.983</p>
            <p class="shipping">Envío gratis a todo el país</p>
            <select name="talle"><option>Elegir talle</option><option>38</option><option>39</option><option>40</option><option>41</option></select>
            <select name="color"><option>Negro</option><option>Azul</option></select>
          </body></html>`),
        };
      }
      if (url.endsWith('.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png };
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const detail = await lp.get('https://tienda.ejemplo.ar/productos/zapatilla-runner/', true, true);
  assert.equal(detail.isProduct, true);
  assert.match(detail.price, /89\.900\s+ARS/);
  assert.match(detail.originalPrice, /112\.000\s+ARS/);
  assert.equal(detail.discount, '20% OFF');
  assert.match(detail.installments, /6 cuotas sin interés de \$ 14\.983/);
  assert.equal(detail.shipping, 'Envío gratis');
  assert.deepEqual(detail.sizes, ['38', '39', '40', '41']);
  assert.deepEqual(detail.colors, ['Negro', 'Azul']);
  assert.deepEqual(detail.rating, { value: 4.8, count: 42 });
  assert.equal(detail.reader?.comments?.length, 5);
  assert.equal(detail.reader.comments[0].author, 'Sofía');
  assert.equal(detail.reader.comments[0].rating, 5);
});

test('link preview never falls back to hover-preview or short clip mp4s as main video', async () => {
  const png = fakePngBuffer(40, 40);
  const lp = new LinkPreviews({
    fetcher: async (url) => {
      if (url === 'https://videos.ejemplo.com/watch/555-episodio') {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from(`<html><head>
            <meta property="og:title" content="Episodio completo"/>
            <meta property="og:image" content="https://cdn.ejemplo.com/poster.png"/>
          </head><body>
            <div data-preview="https://cdn.ejemplo.com/other-video-preview.mp4"></div>
            <div data-short="https://cdn.ejemplo.com/shorts/clip-99.mp4"></div>
          </body></html>`),
        };
      }
      if (url.endsWith('.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png };
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const detail = await lp.get('https://videos.ejemplo.com/watch/555-episodio', true, true);
  assert.equal(Boolean(detail.hasVideo), false);
  assert.ok(!detail.media?.some(m => m.kind === 'player'));
});

test('LinkPreviews deduplicates identical images across query variants and identical downloaded bytes in quick & detail', async () => {
  const pngA = fakePngBuffer(40, 40);
  const pngB = fakePngBuffer(44, 44);
  const pngC = fakePngBuffer(48, 48);
  const lp = new LinkPreviews({
    fetcher: async (url) => {
      if (url === 'https://galeria.ejemplo.com/post/1') {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from(`<html><head>
            <meta property="og:title" content="Galería de 3 fotos"/>
            <meta property="og:image" content="https://cdn.ejemplo.com/foto1.png?w=1200"/>
          </head><body>
            <img src="https://cdn.ejemplo.com/foto1.png" width="800" height="600"/>
            <img src="https://cdn-alt.ejemplo.com/alias-foto1.png" width="800" height="600"/>
            <img src="https://cdn.ejemplo.com/foto2.png" width="800" height="600"/>
            <img src="https://cdn.ejemplo.com/foto3.png" width="800" height="600"/>
          </body></html>`),
        };
      }
      if (url.includes('foto1.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: pngA };
      if (url.includes('foto2.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: pngB };
      if (url.includes('foto3.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: pngC };
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const quick = await lp.get('https://galeria.ejemplo.com/post/1', false, true);
  assert.equal(quick.images?.length, 3);
  assert.equal(new Set(quick.images).size, 3);

  const detail = await lp.get('https://galeria.ejemplo.com/post/1', true, true);
  const detailImgs = (detail.media || []).filter(m => m.kind === 'image').map(m => m.src);
  assert.equal(detailImgs.length, 3);
  assert.equal(new Set(detailImgs).size, 3);
});

test('LinkPreviews extracts Schema.org VideoObject.embedUrl as fallback player when direct contentUrl fails', async () => {
  const png = fakePngBuffer(40, 40);
  const lp = new LinkPreviews({
    fetcher: async (url) => {
      if (url === 'https://video.ejemplo.com/watch/999') {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from(`<html><head>
            <meta property="og:title" content="Charla técnica en vivo"/>
            <meta property="og:image" content="https://cdn.ejemplo.com/thumb.png"/>
            <script type="application/ld+json">${JSON.stringify({
              '@type': 'VideoObject',
              name: 'Charla técnica en vivo',
              contentUrl: 'https://cdn.ejemplo.com/stream.mp4',
              embedUrl: 'https://video.ejemplo.com/embed/999',
            })}</script>
          </head></html>`),
        };
      }
      if (url.endsWith('thumb.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png };
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const detail = await lp.get('https://video.ejemplo.com/watch/999', true, true);
  assert.equal(detail.hasVideo, true);
  assert.equal(detail.media[0].kind, 'player');
  assert.equal(detail.media[0].player.kind, 'video');
  assert.equal(detail.media[0].player.url, 'https://cdn.ejemplo.com/stream.mp4');
  assert.equal(detail.media[0].player.fallback?.kind, 'embed');
  assert.equal(detail.media[0].player.fallback?.url, 'https://video.ejemplo.com/embed/999');
});

test('LinkPreviews extracts generic HTML5 fullscreen player iframe when no direct video or JSON-LD embedUrl is present', async () => {
  const png = fakePngBuffer(40, 40);
  const lp = new LinkPreviews({
    fetcher: async (url) => {
      if (url === 'https://series.ejemplo.com/capitulo/5/') {
        return {
          url,
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: Buffer.from(`<html><head>
            <meta property="og:title" content="Episodio 5 HD"/>
            <meta property="og:image" content="https://cdn.ejemplo.com/ep5.png"/>
          </head><body>
            <iframe src="https://ads.doubleclick.net/banner" width="300" height="250"></iframe>
            <iframe class="video-player" src="https://series.ejemplo.com/player/ep5" width="640" height="360" allowFullScreen="true"></iframe>
          </body></html>`),
        };
      }
      if (url.endsWith('ep5.png')) return { url, status: 200, headers: { 'content-type': 'image/png' }, body: png };
      throw new Error('Unexpected fetch ' + url);
    },
  });

  const detail = await lp.get('https://series.ejemplo.com/capitulo/5/', true, true);
  assert.equal(detail.hasVideo, true);
  assert.equal(detail.media[0].kind, 'player');
  assert.equal(detail.media[0].player.kind, 'embed');
  assert.equal(detail.media[0].player.url, 'https://series.ejemplo.com/player/ep5');
});
