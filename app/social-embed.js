import { BrowserWindow, session } from 'electron';

const PARTITION = 'via-public-social-preview';
const INSPECT_MEDIA = `(() => {
  const pictures = [];
  const videos = [];
  const instagram = location.hostname === 'www.instagram.com';
  const root = instagram ? document.querySelector('.Content.EmbedFrame') || document.querySelector('.EmbeddedMedia') : document;
  if (!root) return { pictures, videos, hasVideo: false };
  let avatar = '';
  for (const image of root.querySelectorAll('img')) {
    const url = image.currentSrc || image.src;
    if (image.closest('.Tweet-authorAvatar, .Avatar, .Header, .HoverCard') || /\/profile_images\//i.test(url) || /profile_pic|avatar/i.test(url)) {
      if (!avatar && url) avatar = url;
      continue;
    }
    const size = image.getBoundingClientRect();
    if (image.naturalWidth >= 100 && image.naturalHeight >= 100 && size.width >= 100 && size.height >= 100) pictures.push(url);
  }
  for (const video of root.querySelectorAll('video')) {
    if (video.poster) pictures.push(video.poster);
    for (const source of [video.currentSrc, video.src, ...Array.from(video.querySelectorAll('source'), node => node.src)]) {
      if (source) videos.push(source);
    }
  }
  if (instagram && videos.length === 0) {
    const playEl = root.querySelector('.PlayButton, .EmbeddedMediaVideo, .VideoSpritePlayButton, [aria-label*="Play"], [aria-label*="Reproducir"]');
    if (playEl && !playEl.dataset?.viaClicked) {
      try { if (playEl.dataset) playEl.dataset.viaClicked = '1'; playEl.click(); } catch {}
    }
  }
  return { pictures: pictures.slice(0, 24), videos: videos.slice(0, 12), hasVideo: !!root.querySelector('video'), avatar };
})()`;

function embedFor(value) {
  const url = new URL(value);
  if (url.username || url.password || url.protocol !== 'https:') return null;
  const host = url.hostname.replace(/^www\./, '');
  if (['x.com', 'twitter.com'].includes(host)) {
    const id = url.pathname.match(/\/status\/(\d{1,24})(?:\/|$)/)?.[1];
    if (id) return { url: `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true`, provider: 'x' };
  }
  if (host === 'instagram.com') {
    const post = url.pathname.match(/^\/(?:[^/]+\/)?(p|reel|reels)\/([\w-]{1,40})(?:\/|$)/i);
    if (post) return { url: `https://www.instagram.com/${post[1].toLowerCase() === 'reels' ? 'reel' : post[1].toLowerCase()}/${post[2]}/embed/captioned/`, provider: 'instagram' };
  }
  return null;
}
function safeMedia(value, provider) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    if (provider === 'x') {
      return (url.hostname === 'pbs.twimg.com' && /^\/(media|ext_tw_video_thumb|amplify_video_thumb)\//.test(url.pathname))
        || url.hostname === 'video.twimg.com';
    }
    return url.hostname.endsWith('.cdninstagram.com') || url.hostname.endsWith('.fbcdn.net');
  } catch { return false; }
}

let profile;
const liveVideoRequests = new Map();
function previewSession() {
  if (profile) return profile;
  profile = session.fromPartition(PARTITION, { cache: false });
  profile.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  profile.setPermissionCheckHandler(() => false);
  profile.on('will-download', event => event.preventDefault());
  profile.webRequest.onBeforeRequest((details, callback) => {
    let allowed = false;
    try {
      const url = new URL(details.url);
      const host = url.hostname;
      allowed = url.protocol === 'https:' && !url.port &&
        (['platform.twitter.com', 'cdn.syndication.twimg.com', 'syndication.x.com', 'pbs.twimg.com', 'video.twimg.com', 'www.instagram.com'].includes(host)
          || host.endsWith('.cdninstagram.com') || host.endsWith('.fbcdn.net'));
    } catch {}
    callback({ cancel: !allowed });
  });
  profile.webRequest.onCompleted({ urls: ['https://video.twimg.com/*'] }, details => {
    const live = liveVideoRequests.get(details.webContentsId);
    if (!live || details.statusCode < 200 || details.statusCode >= 400) return;
    const path = new URL(details.url).pathname;
    if (/\.mp4$/i.test(path)) live.videos.add(details.url);
    if (/\.(?:m3u8|mp4|m4s)$/i.test(path)) live.hasVideo = true;
  });
  return profile;
}
let queue = Promise.resolve();
let queued = 0;
export function readPublicSocialEmbed(value) {
  let embed;
  try { embed = embedFor(value); } catch { return Promise.resolve(null); }
  if (!embed || queued >= 4) return Promise.resolve(null);
  queued++;
  const result = queue.then(() => inspect(embed)).finally(() => { queued--; });
  queue = result.catch(() => null);
  return result;
}
async function inspect(embed) {
  const view = new BrowserWindow({
    show: false, width: 720, height: 960,
    webPreferences: {
      session: previewSession(), sandbox: true, contextIsolation: true,
      nodeIntegration: false, webviewTag: false, backgroundThrottling: false,
    },
  });
  const contents = view.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', event => event.preventDefault());
  contents.on('will-redirect', event => event.preventDefault());
  contents.setAudioMuted(true);
  const pictures = new Set(), videos = new Set();
  const media = { videos, hasVideo: false };
  const contentsId = contents.id;
  liveVideoRequests.set(contentsId, media);
  const deadline = Date.now() + 9000;
  const expiry = setTimeout(() => { if (!view.isDestroyed()) view.destroy(); }, 9500);
  const expectedOrigin = new URL(embed.url).origin;
  try {
    void view.loadURL(embed.url).catch(() => {});
    while (Date.now() < deadline && !view.isDestroyed()) {
      await new Promise(resolve => setTimeout(resolve, Math.min(400, Math.max(0, deadline - Date.now()))));
      if (view.isDestroyed() || Date.now() >= deadline) break;
      const curUrl = contents.getURL() || '';
      if (contents.isLoadingMainFrame() || !curUrl.startsWith(expectedOrigin)) continue;
      const data = await contents.executeJavaScript(INSPECT_MEDIA);
      for (const url of data.pictures) if (safeMedia(url, embed.provider)) pictures.add(url);
      media.hasVideo ||= data.hasVideo;
      for (const url of data.videos) if (safeMedia(url, embed.provider)) videos.add(url);
      if (videos.size > 0) break;
    }
  } catch {}
  finally {
    clearTimeout(expiry);
    liveVideoRequests.delete(contentsId);
    if (!view.isDestroyed()) view.destroy();
  }
  return { pictures: [...pictures], videos: [...videos], hasVideo: media.hasVideo };
}
