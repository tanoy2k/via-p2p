import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { parseEpisodePattern, buildYouTubeEmbedUrl, extractHeatmapFromHtml, extractSubtitlesFromHtml } from '../core/link-preview.js';
import { readSyndicatedSocialEmbed } from '../core/social-syndication.js';
import { MediaCache, MEDIA_TTL_MS } from '../core/media-cache.js';

const v2Js = fs.readFileSync(new URL('../renderer/v2/v2.js', import.meta.url), 'utf8');
const coreApiJs = fs.readFileSync(new URL('../renderer/v2/modules/core-api.js', import.meta.url), 'utf8');

test('core-api applySnapshotToV2 preserves already-hydrated video links and slide index across live refreshes', () => {
  const sandbox = {
    window: {},
    location: { hash: '', pathname: '/v2/', search: '' },
    sessionStorage: { getItem: () => '', setItem: () => {} },
    history: { replaceState: () => {} },
    URL,
    Date,
    Number,
    Boolean,
    Array,
    Map,
    Object,
    String,
  };
  vm.createContext(sandbox);
  vm.runInContext(coreApiJs, sandbox);

  const { applySnapshotToV2 } = sandbox.window.ViaCoreApi;
  assert.equal(typeof applySnapshotToV2, 'function');

  const appState = {
    user: { name: 'Ana', handle: 'ana', device: 'Mac' },
    peers: [],
    messages: {
      'peer-1': [
        {
          id: 'm1',
          dir: 'out',
          text: '',
          time: '20:20',
          _slideIdx: 1,
          link: {
            url: 'https://example.com/watch/123',
            site: 'Example',
            title: 'HD Video',
            videoUrl: 'https://cdn.example.com/video.mp4',
            embedUrl: 'https://example.com/embed/123',
            slides: [{ kind: 'video', src: 'https://cdn.example.com/video.mp4', poster: 'https://cdn.example.com/poster.jpg' }],
            hasVideo: true,
            _detailLoaded: true,
            _hydrated: true,
          },
        },
      ],
    },
  };

  const snapshot = {
    device: { name: 'MacBook Pro' },
    identity: { person: 'Ana', handle: 'ana' },
    devices: [{ id: 'peer-1', name: 'Motorola Edge 40 Pro', online: true }],
    messages: [
      {
        id: 'm1',
        direct: true,
        peerId: 'peer-1',
        direction: 'out',
        at: Date.now(),
        text: 'https://example.com/watch/123',
        preview: {
          url: 'https://example.com/watch/123',
          site: 'Example',
          title: 'HD Video',
          hasVideo: true,
        },
      },
    ],
  };

  applySnapshotToV2(snapshot, appState);
  const updated = appState.messages['peer-1'][0];
  assert.equal(updated.link.videoUrl, 'https://cdn.example.com/video.mp4');
  assert.equal(updated.link._detailLoaded, true);
  assert.equal(updated.link.slides.length, 1);
  assert.equal(updated._slideIdx, 1);
});

test('v2 feedVideoPlayer clears activeVid before unloading and guards error/loadedmetadata listeners', () => {
  assert.match(v2Js, /const oldVid = activeVid;\s*\n\s*activeVid = null;\s*\n\s*if \(oldVid\)/);
  assert.match(v2Js, /v\.addEventListener\('error',\s*\(\)\s*=>\s*\{\s*\n\s*if \(activeVid !== v\) return;/);
  assert.match(v2Js, /v\.addEventListener\('loadedmetadata',\s*\(\)\s*=>\s*\{\s*\n\s*if \(activeVid !== v\) return;/);
});

test('v2 feed cards emit data-v2-hover-url and QuickLook supports 3-tier video -> proxy -> remote embed fallback', () => {
  assert.match(v2Js, /data-v2-hover-url=/);
  assert.match(v2Js, /\[data-v2-hover-video\],\s*\[data-v2-hover-embed\],\s*\[data-v2-hover-url\]/);
  assert.match(v2Js, /const mountRemoteEmbed = \(\) =>/);
  assert.match(v2Js, /data-embed-fallback=/);
  assert.match(v2Js, /stripPreviewBoilerplate/);
  assert.match(v2Js, /\/api\/link-video\?url=/);
});

test('parseEpisodePattern detects trailing series episode, season/episode, padded chapters, and ignores years', () => {
  const epDemo = parseEpisodePattern('https://example.org/series-demo-2026/7/');
  assert.ok(epDemo);
  assert.equal(epDemo.episode, 7);
  assert.equal(epDemo.season, null);
  assert.equal(epDemo.build(null, 8), 'https://example.org/series-demo-2026/8/');
  assert.equal(epDemo.build(null, 6), 'https://example.org/series-demo-2026/6/');

  const se = parseEpisodePattern('https://example.com/series/season-1/episode-12/');
  assert.ok(se);
  assert.equal(se.season, 1);
  assert.equal(se.episode, 12);
  assert.equal(se.build(2, 1), 'https://example.com/series/season-2/episode-1/');
  assert.equal(se.build(1, 13), 'https://example.com/series/season-1/episode-13/');

  const cap = parseEpisodePattern('https://example.com/docs/capitulo-04');
  assert.ok(cap);
  assert.equal(cap.episode, 4);
  assert.equal(cap.build(null, 5), 'https://example.com/docs/capitulo-05');

  assert.equal(parseEpisodePattern('https://example.com/news/2025/'), null);
  assert.equal(parseEpisodePattern('https://example.com/'), null);
});

test('v2 QuickLook renders compact Back/Forward + dropdown history pill in header', () => {
  assert.match(v2Js, /function renderReaderHistoryBar\(/);
  assert.match(v2Js, /data-v2-hist-step=/);
  assert.match(v2Js, /data-v2-hist-menu/);
  assert.match(v2Js, /data-v2-hist-goto=/);
});

test('core-api persistent preview cache survives full reload and ignores generic placeholders', () => {
  const store = new Map();
  const mockLocalStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const makeSandbox = () => {
    const sb = {
      window: {},
      location: { hash: '', pathname: '/v2/', search: '' },
      sessionStorage: { getItem: () => '', setItem: () => {} },
      localStorage: mockLocalStorage,
      history: { replaceState: () => {} },
      URL, Date, Number, Boolean, Array, Map, Set, Object, String, Math, JSON,
    };
    vm.createContext(sb);
    vm.runInContext(coreApiJs, sb);
    return sb.window.ViaCoreApi;
  };

  // Session 1: store rich preview, attempt to overwrite with generic X placeholder
  const api1 = makeSandbox();
  assert.equal(api1.setCachedLinkPreview('https://x.com/user/status/1', {
    url: 'https://x.com/user/status/1',
    site: 'X',
    title: 'Publicación en X',
    description: 'Publicación compartida en X',
  }), null);
  api1.setCachedLinkPreview('https://example.org/series-demo/5/?utm_source=test', {
    url: 'https://example.org/series-demo/5/',
    site: 'SeriesDemo',
    title: 'Series Demo - Episodio 5',
    description: 'Capitulo 5',
    image: 'https://cdn.example.org/ep5.jpg',
    hasVideo: true,
  });

  // Session 2 (cold reload): new vm context with same localStorage
  const api2 = makeSandbox();
  const appState = { user: { name: 'Ana', handle: 'ana' }, peers: [], messages: {} };
  api2.applySnapshotToV2({
    device: { name: 'Mac' },
    identity: { person: 'Ana', handle: 'ana' },
    devices: [{ id: 'p1', name: 'Moto', online: true }],
    messages: [{ id: 'm9', direct: true, peerId: 'p1', direction: 'out', at: Date.now(), text: 'https://example.org/series-demo/5/' }],
  }, appState);

  const restored = appState.messages.p1[0];
  assert.equal(restored.link.title, 'Series Demo - Episodio 5');
  assert.equal(restored.link.image, 'https://cdn.example.org/ep5.jpg');
  assert.equal(restored.link._hydrated, true);
  assert.equal(restored.link._fromCache, true);
});

test('MediaCache persists previews/thumbs across restarts and purges heavy videos after 3 days while keeping thumbnails', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'via-media-cache-test-'));
  try {
    const cache1 = new MediaCache(dir);
    cache1.savePreview('https://x.com/itsJKgirll/status/2127164508737315082?s=20', {
      url: 'https://x.com/itsJKgirll/status/2127164508737315082',
      site: 'X',
      title: 'Concierto completo',
      description: 'Video largo en X',
      image: `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')}`,
      videoUrl: 'https://video.twimg.com/amplify_video/1/vid/720p.mp4',
      hasVideo: true,
    });
    const entry = cache1.previews.get('https://x.com/itsJKgirll/status/2127164508737315082');
    const thumbFile = entry.thumbFile;
    assert.ok(thumbFile && thumbFile.endsWith('.jpg'));
    cache1.flushSync();

    const now = Date.now();
    const videoUrl = 'https://video.twimg.com/amplify_video/1/vid/720p.mp4';
    const oldCreatedAt = now - MEDIA_TTL_MS - 60_000; // > 3 days old
    cache1.saveMediaBufferSync(videoUrl, Buffer.from('fake-mp4-bytes'), 'video/mp4', oldCreatedAt);
    const freshVideoUrl = 'https://video.twimg.com/amplify_video/2/vid/360p.mp4';
    cache1.saveMediaBufferSync(freshVideoUrl, Buffer.from('fresh-mp4-bytes'), 'video/mp4', now - 1000);
    cache1.close();

    // Cold restart on a brand-new MediaCache instance (simulates Electron relaunch on new port)
    const cache2 = new MediaCache(dir);
    try {
      // Old >3d video was automatically purged on startup
      assert.equal(cache2.getMediaEntry(videoUrl), null);
      // Fresh <3d video is still cached on disk
      assert.ok(cache2.getMediaEntry(freshVideoUrl));
      // Thumbnail and preview metadata survived both restart AND 3-day video purge!
      const restored = cache2.getPreview('https://x.com/itsJKgirll/status/2127164508737315082');
      assert.ok(restored);
      assert.equal(restored.title, 'Concierto completo');
      assert.equal(restored.image, `/api/cache/thumb/${thumbFile}`);
      assert.ok(cache2.getThumbPath(thumbFile));
      const agentThumb = 'ag_8852212fd23c49ef.png';
      fs.writeFileSync(path.join(cache2.thumbsDir, agentThumb), Buffer.from('pngdata'));
      assert.equal(cache2.getThumbPath(agentThumb), path.join(cache2.thumbsDir, agentThumb));
      assert.equal(cache2.getThumbPath(`../${agentThumb}`), null);
    } finally {
      cache2.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('readSyndicatedSocialEmbed handles username-prefixed IG links, restricted profile fallback, and creator graphql_media grid', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/p/DcixbMfjPU6/embed/captioned/')) {
      return new Response('<html><body>Login required</body></html>', { status: 200 });
    }
    if (u === 'https://www.instagram.com/p/DcixbMfjPU6/') {
      return new Response('<html><head></head></html>', { status: 200 });
    }
    if (u === 'https://www.instagram.com/jobabyprivate/') {
      return new Response(
        '<html><head>'
        + '<meta property="og:title" content="ONLY JO (@jobabyprivate) • Instagram profile">'
        + '<meta property="og:description" content="89K Followers, 197 Following, 13 Posts">'
        + '<meta property="og:image" content="https://scontent.cdninstagram.com/v/t51/avatar.jpg">'
        + '</head></html>',
        { status: 200 },
      );
    }
    if (u === 'https://www.instagram.com/jobabyprivate/embed/') {
      return new Response('<html><body></body></html>', { status: 200 });
    }
    if (u === 'https://www.instagram.com/mumsfoodies/embed/') {
      return new Response(
        '<html><script>{"graphql_media":[{"shortcode_media":{"__typename":"GraphVideo","id":"1","shortcode":"DgVh1exIlD2","is_video":true,"display_url":"https:\\/\\/instagram.fepa10-1.fna.fbcdn.net\\/v\\/t51\\/a.jpg"}},{"shortcode_media":{"__typename":"GraphImage","id":"2","shortcode":"DgQXXqwoOUi","is_video":false,"display_url":"https:\\/\\/instagram.fepa10-2.fna.fbcdn.net\\/v\\/t51\\/b.jpg"}}]}</script></html>',
        { status: 200 },
      );
    }
    if (u === 'https://www.instagram.com/mumsfoodies/') {
      return new Response(
        '<html><head>'
        + '<meta property="og:title" content="Mums Foodies (@mumsfoodies) • Instagram">'
        + '<meta property="og:description" content="1M Followers, 715 Posts">'
        + '<meta property="og:image" content="https://scontent.cdninstagram.com/v/t51/mums.jpg">'
        + '</head></html>',
        { status: 200 },
      );
    }
    return new Response('', { status: 404 });
  };
  try {
    const restricted = await readSyndicatedSocialEmbed('https://www.instagram.com/jobabyprivate/p/DcixbMfjPU6/');
    assert.ok(restricted);
    assert.equal(restricted.author, 'ONLY JO');
    assert.equal(restricted.handle, '@jobabyprivate');
    assert.equal(restricted.pictures[0], 'https://scontent.cdninstagram.com/v/t51/avatar.jpg');
    assert.match(restricted.paragraphs[0], /89K Followers/);

    const profile = await readSyndicatedSocialEmbed('https://www.instagram.com/mumsfoodies/');
    assert.ok(profile);
    assert.equal(profile.author, 'Mums Foodies');
    assert.equal(profile.related.length, 2);
    assert.equal(profile.related[0].url, 'https://www.instagram.com/reel/DgVh1exIlD2/');
    assert.equal(profile.related[0].isVideo, true);
    assert.equal(profile.related[1].url, 'https://www.instagram.com/p/DgQXXqwoOUi/');
    assert.equal(profile.related[1].isVideo, false);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('buildYouTubeEmbedUrl builds privacy-enhanced embed URLs with official language and CC params', () => {
  const plainUrl = buildYouTubeEmbedUrl('jNQXAC9IVRw');
  assert.equal(plainUrl, 'https://www.youtube-nocookie.com/embed/jNQXAC9IVRw?enablejsapi=1&rel=0&playsinline=1');

  const esUrl = buildYouTubeEmbedUrl('jNQXAC9IVRw', { autoplay: true, lang: 'es', ccAuto: true });
  const parsed = new URL(esUrl);
  assert.equal(parsed.origin, 'https://www.youtube-nocookie.com');
  assert.equal(parsed.pathname, '/embed/jNQXAC9IVRw');
  assert.equal(parsed.searchParams.get('enablejsapi'), '1');
  assert.equal(parsed.searchParams.get('autoplay'), '1');
  assert.equal(parsed.searchParams.get('hl'), 'es');
  assert.equal(parsed.searchParams.get('cc_lang_pref'), 'es');
  assert.equal(parsed.searchParams.get('cc_load_policy'), '1');
  assert.equal(buildYouTubeEmbedUrl('not-valid'), '');
});

test('v2 exposes unified multi-language CC, YT feed autoplay, and Chat & multimedia settings', () => {
  assert.match(v2Js, /function attachVideoAccessibility\(/);
  assert.match(v2Js, /function buildClientYouTubeEmbedUrl\(/);
  assert.match(v2Js, /function extractClientYouTubeId\(/);
  assert.match(v2Js, /playEmbedInBox/);
  assert.match(v2Js, /function isUsableCueText\(/);
  assert.match(v2Js, /function bindCcHoldInteractions\(/);
  assert.match(v2Js, /data-v2-hover-embed/);
  assert.match(v2Js, /data-v2-cc-pop/);
  assert.doesNotMatch(v2Js, /data-v2-hover-dub/);
  assert.doesNotMatch(v2Js, /data-v2-ql-dub/);
  assert.match(v2Js, /data-v2-sub-list/);
  assert.match(v2Js, /data-v2-ql-sub-list/);
  assert.match(v2Js, /toggle-video-cc-auto/);
  // Local dubbing and offline subtitle translation were an experiment and are gone; plain captions stay.
  assert.doesNotMatch(v2Js, /getLocalDubbingCapabilities|translateSubtitleCue|speechSynthesis|toggle-video-dubbing|toggle-video-translate-cc|isLabsRuntime/);
  assert.match(v2Js, /data-v2-video-lang/);
  assert.match(v2Js, /function launchHeroMediaMorph\(/);
  assert.match(v2Js, /function animateElementFlip\(/);
  assert.match(v2Js, /preserveStage/);
  assert.match(v2Js, /detachForQuickLook/);
  assert.match(v2Js, /reclaimFromQuickLook/);
  assert.match(v2Js, /getEffectiveYtTime/);
  assert.match(v2Js, /function teardownReaderMedia\(/);
  assert.match(v2Js, /v2-embed-ql-btn/);
  assert.doesNotMatch(v2Js, /<div class="v2-embed-hit-shield"/);
  assert.match(v2Js, /is-fading-out/);
  assert.match(v2Js, /function scrollFeedToNewest\(/);
  assert.match(v2Js, /function positionStreamSilently\(/);
  assert.match(v2Js, /__viaProgScrollUntil/);
  assert.match(v2Js, /web-share; fullscreen/);
  const v2Css = fs.readFileSync(new URL('../renderer/v2/v2.css', import.meta.url), 'utf8');
  assert.doesNotMatch(v2Css, /\.v2-msg-row\s*\{[^}]*content-visibility:\s*auto/);
  assert.match(v2Css, /\.v2-fctrl-cc\.is-active\s*\{[^}]*background:\s*#fff;/);
  assert.match(v2Css, /\.v2-cc-pop\s*\{/);
  assert.match(v2Css, /\.v2-hero-morph-shell\s*\{/);
  assert.match(v2Css, /\.v2-card-media\.is-fading-out/);
  assert.match(v2Css, /\.v2-ql-iframe\s*\{[^}]*width:\s*100%;[^}]*height:\s*100%;/);
});

test('extractHeatmapFromHtml and extractSubtitlesFromHtml parse YT markers, object peaks, JSON tracks, and VTT URLs', () => {
  const ytHtml = '{"intensityScoreNormalized":0.2},{"intensityScoreNormalized":0.8},{"intensityScoreNormalized":1.0},{"intensityScoreNormalized":0.4},{"intensityScoreNormalized":0.6},{"intensityScoreNormalized":0.3}';
  const hm1 = extractHeatmapFromHtml(ytHtml);
  assert.equal(hm1.length, 6);
  assert.equal(hm1[2], 1);

  const objHtml = '{"heatMarkers":[{"score":10},{"score":40},{"score":80},{"score":100},{"score":50},{"score":20}]}';
  const hm2 = extractHeatmapFromHtml(objHtml);
  assert.equal(hm2.length, 6);
  assert.equal(hm2[3], 1);

  const subHtml = `
    <video>
      <track kind="subtitles" src="https://cdn.example.com/captions/en.vtt" srclang="en" label="English">
    </video>
    <script>var cfg = {"kind":"captions","srclang":"es","label":"Español","file":"https:\\/\\/cdn.example.com\\/subs\\/es.vtt"};</script>
    <script>var fallbackVtt = "https://cdn.example.com/tracks/video_pt.vtt";</script>
  `;
  const subs = extractSubtitlesFromHtml(subHtml);
  assert.equal(subs.length, 3);
  assert.deepEqual(subs.map(s => s.lang), ['en', 'es', 'pt']);
});

test('v2 QuickLook stage fullscreen hides sidebar and feed expand promotes live player without box.requestFullscreen', () => {
  const v2Css = fs.readFileSync(new URL('../renderer/v2/v2.css', import.meta.url), 'utf8');
  assert.match(v2Css, /\.v2-dialog\.v2-reader-wide\.is-stage-fullscreen\s+\.v2-ql-details[\s\S]*display:\s*none\s*!important;/);
  assert.match(v2Css, /\.v2-dialog\.v2-reader-wide\.is-stage-fullscreen\.has-details-drawer\s+\.v2-ql-details[\s\S]{0,120}display:\s*flex\s*!important;/);
  assert.match(v2Css, /\.v2-ql-media-opts\s*\{\s*display:\s*none\s*!important;\s*\}/);
  assert.match(v2Css, /\.v2-dialog\.v2-reader-wide\.is-stage-fullscreen\s+\.v2-ql-layout\s*\{\s*grid-template-columns:\s*1fr;/);

  assert.match(v2Js, /function toggleReaderStageFullscreen\(/);
  assert.match(v2Js, /document\.documentElement\.requestFullscreen\(\)/);
  assert.match(v2Js, /const gearBtn = e\.target\?\.closest\?\.\('\[data-v2-hover-gear\]'\);/);
  assert.match(v2Js, /const pipBtn = e\.target\?\.closest\?\.\('\[data-v2-hover-pip\]'\);[\s\S]{0,500}promoteActiveToPip\(pipTarget,\s*box\)/);
  assert.match(v2Js, /if \(tool === 'fullscreen'\)\s*\{\s*toggleReaderStageFullscreen\(\);/);
  assert.match(v2Js, /const qlFsStage = t\.closest\('\[data-v2-ql-fs-stage\]'\);[\s\S]{0,120}toggleReaderStageFullscreen\(\);/);
  assert.match(v2Js, /fsBtn\?\.addEventListener\('click'[\s\S]{0,100}toggleReaderStageFullscreen\(\);/);
  assert.match(v2Js, /const fsBtn = e\.target\?\.closest\?\.\('\[data-v2-hover-fs\]'\);[\s\S]{0,650}openLinkReader\(msgId,\s*readUrl,\s*slideIdx,\s*originRect,\s*box,\s*true\)/);
  assert.match(v2Js, /const fallbackYtId = \(!link\.slides\?\.length && !link\.videoUrl\)/);
});

test('v2 feed always renders an image carousel strip for multi-image posts even when link.hasVideo is set or only meta.images exist', () => {
  const apiJs = fs.readFileSync(new URL('../renderer/v2/modules/core-api.js', import.meta.url), 'utf8');
  assert.doesNotMatch(v2Js, /anySlideHasVideo = slides\.some\([^\n]*\|\| Boolean\(m\.link\.hasVideo \|\| msgYtId\)/);
  // Video-site cards (videoUrl) keep cover + preview video instead of a photo strip.
  assert.match(v2Js, /slides\.length > 1 && !slidesHaveVideo && !m\.link\.videoUrl && slides\.filter\(s => s && \(s\.kind === 'image'/);
  // Autoplayed videoUrl posts flagged hasVideo still get the OSD bar.
  assert.match(v2Js, /const anySlideHasVideo = slidesHaveVideo \|\| Boolean\(m\.link\.hasVideo\);/);
  assert.match(apiJs, /Array\.isArray\(p\?\.images\) && p\.images\.length > 1 && !p\?\.hasVideo && !p\?\.videoUrl/);
});

test('v2 Account settings panel keeps mobile avatar header aligned and prevents En línea wrapping', () => {
  const v2Css = fs.readFileSync(new URL('../renderer/v2/v2.css', import.meta.url), 'utf8');
  const pipHtml = fs.readFileSync(new URL('../renderer/v2/pip.html', import.meta.url), 'utf8');
  assert.match(v2Css, /\.v2-settings-content\s+\.v2-setting-line\s*>\s*div:first-child\s*\{/);
  assert.doesNotMatch(v2Css, /\.v2-settings-content\s+\.v2-setting-line\s*>\s*div\s*\{/);
  assert.match(v2Css, /\.v2-setting-online-pill[\s\S]{0,400}white-space:\s*nowrap;/);
  assert.match(v2Css, /\.v2-settings-content\s+\.v2-setting-line\.v2-setting-avatar-row\s*\.v2-avatar-lg\s*\{\s*width:\s*82px;/);
  assert.match(v2Js, /class="v2-setting-online-pill"/);
  assert.match(v2Js, /quicklookFullscreen:\s*false,/);
  assert.doesNotMatch(pipHtml, /id="v2-pip-pin"/);
});

test('v2 Invitations panel (received/sent) and bell badge sync are wired cleanly; no phone-number linking', () => {
  const indexHtml = fs.readFileSync(new URL('../renderer/v2/index.html', import.meta.url), 'utf8');
  assert.match(indexHtml, /id="v2-dock-invites"/);
  assert.match(indexHtml, /id="v2-dock-notif"/);
  // The phone "linking" stored a number in localStorage and claimed a discoverability that never existed: removed.
  assert.doesNotMatch(indexHtml, /id="v2-phone-link-dialog"/);
  assert.match(v2Js, /function getIncomingInvitations\(\)/);
  assert.match(v2Js, /function getOutgoingInvitations\(\)/);
  assert.match(v2Js, /function sendContactInvite\(/);
  assert.doesNotMatch(v2Js, /function openPhoneLinkModal\(\)/);
  assert.match(v2Js, /const bellTotal = unread \+ incomingInvites\.length;/);
  assert.match(v2Js, /id="v2-invites-panel"/);
  assert.match(v2Js, /callsFromTrustedOnly:\s*false,/);
  assert.match(v2Js, /reason:\s*'trusted_contacts_only'/);
});
