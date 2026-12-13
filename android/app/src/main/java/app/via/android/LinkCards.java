package app.via.android;

import android.graphics.*;
import android.net.Uri;
import android.text.Html;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import okhttp3.*;

/** Metadata only: no WebView, cookies, script execution or intranet requests. */
final class LinkCards {
  record Link(int start,String raw,String url){}
  record CommentItem(String author,String text){}
  record RelatedItem(String title,String url,String thumb){}
  record SubtitleItem(String label,String lang,String src){}
  record Preview(String title,String description,Bitmap image,Bitmap favicon,String price,String brand,String siteName,List<Bitmap> gallery,boolean isVideo,String videoUrl,String embedUrl,List<CommentItem> comments,List<RelatedItem> related,List<SubtitleItem> subtitles){
    Preview(String title,String description,Bitmap image,Bitmap favicon){this(title,description,image,favicon,"","","",image!=null?List.of(image):List.of(),false,"","",List.of(),List.of(),List.of());}
    Preview(String title,String description,Bitmap image,Bitmap favicon,String price,String brand,String siteName){this(title,description,image,favicon,price,brand,siteName,image!=null?List.of(image):List.of(),false,"","",List.of(),List.of(),List.of());}
    Preview(String title,String description,Bitmap image,Bitmap favicon,String price,String brand,String siteName,List<Bitmap> gallery,boolean isVideo){this(title,description,image,favicon,price,brand,siteName,gallery,isVideo,"","",List.of(),List.of(),List.of());}
    Preview(String title,String description,Bitmap image,Bitmap favicon,String price,String brand,String siteName,List<Bitmap> gallery,boolean isVideo,String videoUrl){this(title,description,image,favicon,price,brand,siteName,gallery,isVideo,videoUrl,"",List.of(),List.of(),List.of());}
    Preview(String title,String description,Bitmap image,Bitmap favicon,String price,String brand,String siteName,List<Bitmap> gallery,boolean isVideo,String videoUrl,String embedUrl){this(title,description,image,favicon,price,brand,siteName,gallery,isVideo,videoUrl,embedUrl,List.of(),List.of(),List.of());}
    Preview(String title,String description,Bitmap image,Bitmap favicon,String price,String brand,String siteName,List<Bitmap> gallery,boolean isVideo,String videoUrl,String embedUrl,List<CommentItem> comments,List<RelatedItem> related){this(title,description,image,favicon,price,brand,siteName,gallery,isVideo,videoUrl,embedUrl,comments,related,List.of());}
  }
  static final Pattern URLS=Pattern.compile("\\b(?:https?://|www\\.)[^\\s<>\"']+",Pattern.CASE_INSENSITIVE);
  static final Map<String,Preview> cache=Collections.synchronizedMap(new LinkedHashMap<>());
  static final ExecutorService workers=new ThreadPoolExecutor(4,4,30L,TimeUnit.SECONDS,new PriorityBlockingQueue<>(16,(r1,r2)->{
    long p1=r1 instanceof PriorityFetch pf?pf.priorityAt:Long.MAX_VALUE;
    long p2=r2 instanceof PriorityFetch pf?pf.priorityAt:Long.MAX_VALUE;
    return Long.compare(p2,p1);
  }));
  static final ExecutorService mediaWorkers=Executors.newFixedThreadPool(10);
  static final ConcurrentMap<String,CompletableFuture<Preview>> pending=new ConcurrentHashMap<>();
  static final class PriorityFetch implements Runnable,Comparable<PriorityFetch>{
    final long priorityAt;final Runnable task;
    PriorityFetch(long priorityAt,Runnable task){this.priorityAt=priorityAt;this.task=task;}
    public void run(){task.run();}
    public int compareTo(PriorityFetch other){return Long.compare(other.priorityAt,this.priorityAt);}
  }
  static final String USER_AGENT="Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  static final String DESKTOP_CHROME_UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  static final String DESKTOP_USER_AGENT="Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
  static final String API_USER_AGENT="Via-LinkPreview/1.0";
  static final String CRAWLER_USER_AGENT="WhatsApp/2.24.10.76 A";
  static final OkHttpClient client=new OkHttpClient.Builder().followRedirects(false).followSslRedirects(false).connectTimeout(5,TimeUnit.SECONDS).readTimeout(7,TimeUnit.SECONDS).callTimeout(10,TimeUnit.SECONDS).dns(host->{List<InetAddress> list=Arrays.asList(InetAddress.getAllByName(host));for(InetAddress a:list)if(!isPublic(a))throw new UnknownHostException("Dirección no pública");return list;}).build();
  static boolean isPublic(InetAddress a){byte[] b=a.getAddress();if(a.isAnyLocalAddress()||a.isLoopbackAddress()||a.isLinkLocalAddress()||a.isSiteLocalAddress()||a.isMulticastAddress())return false;if(b.length==4){int x=b[0]&255,y=b[1]&255;return x!=0&&x<224&&x!=198&&!(x==100&&y>=64&&y<=127)&&!(x==192&&y==0);}return b.length==16&&(b[0]&0xe0)==0x20&&!(b[0]==0x20&&b[1]==1&&b[2]==0&&b[3]==0)&&!(b[0]==0x20&&b[1]==2);}
  static List<Link> links(String text){ArrayList<Link> out=new ArrayList<>();Matcher m=URLS.matcher(text);while(m.find()&&out.size()<10){String raw=m.group().replaceAll("[.,;!?]+$","");while(raw.endsWith(")")&&raw.chars().filter(c->c==')').count()>raw.chars().filter(c->c=='(').count())raw=raw.substring(0,raw.length()-1);try{URI u=new URI(raw.toLowerCase(Locale.ROOT).startsWith("www.")?"https://"+raw:raw);if(u.getHost()!=null&&u.getUserInfo()==null&&List.of("http","https").contains(u.getScheme().toLowerCase(Locale.ROOT)))out.add(new Link(m.start(),raw,u.toString()));}catch(Exception ignored){}}return out;}
  static HttpUrl permitted(String value)throws Exception{HttpUrl u=HttpUrl.get(value);String host=u.host();if(!List.of("http","https").contains(u.scheme())||!u.username().isEmpty()||!u.password().isEmpty()||!List.of(80,443).contains(u.port())||host.equals("localhost")||host.endsWith(".local")||u.encodedPath().startsWith("/s/"))throw new IOException("Sin vista previa");for(String key:u.queryParameterNames())if(key.matches("(?i).*(token|secret|password|signature|credential).*|(?i)(key|code|auth)"))throw new IOException("Enlace privado");if(host.matches("[0-9.]+")||host.contains(":"))if(!isPublic(InetAddress.getByName(host)))throw new IOException("Dirección no pública");return u.newBuilder().fragment(null).build();}
  record Download(byte[] bytes,String type,String url){}
  static Download download(String value,int limit,long deadline)throws Exception{return download(value,limit,deadline,USER_AGENT);}
  static Download download(String value,int limit,long deadline,String ua)throws Exception{for(int n=0;n<5;n++){if(System.currentTimeMillis()>deadline)throw new IOException("Tiempo agotado");HttpUrl url=permitted(value);try(Response r=client.newCall(new Request.Builder().url(url).header("User-Agent",ua).header("Accept","text/html,application/xhtml+xml,application/json,image/png,image/jpeg,image/webp,*/*").build()).execute()){if(List.of(301,302,303,307,308).contains(r.code())){String location=r.header("Location");if(location==null)throw new IOException("Sin destino");HttpUrl next=url.resolve(location);if(next==null)throw new IOException("Destino inválido");value=next.toString();continue;}if(r.code()!=200||r.body()==null)throw new IOException("Sin contenido");try(InputStream in=r.body().byteStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[4096];int count;while((count=in.read(b))!=-1){if(out.size()+count>limit){if(r.header("Content-Type","").toLowerCase(Locale.ROOT).contains("html")){out.write(b,0,Math.max(0,limit-out.size()));return new Download(out.toByteArray(),r.header("Content-Type",""),url.toString());}throw new IOException("Vista previa demasiado grande");}out.write(b,0,count);}return new Download(out.toByteArray(),r.header("Content-Type",""),url.toString());}}}throw new IOException("Demasiadas redirecciones");}
  static String plain(String text,int limit){String s=Html.fromHtml(text.replaceAll("<[^>]*>",""),Html.FROM_HTML_MODE_LEGACY).toString().replaceAll("\\s+"," ").trim();return s.substring(0,Math.min(limit,s.length()));}
  static Bitmap decodeImage(String imgUrl){
    if(imgUrl==null||imgUrl.isEmpty()||imgUrl.contains("/profile_images/")||imgUrl.matches("(?i).*(profile_pic|avatar).*"))return null;
    try{
      Download picture=download(imgUrl,3*1024*1024,System.currentTimeMillis()+4000);
      BitmapFactory.Options options=new BitmapFactory.Options();options.inJustDecodeBounds=true;
      BitmapFactory.decodeByteArray(picture.bytes(),0,picture.bytes().length,options);
      if(options.outWidth>0&&options.outHeight>0&&(long)options.outWidth*options.outHeight<=16777216){
        options.inJustDecodeBounds=false;options.inSampleSize=1;
        while(options.outWidth/options.inSampleSize>720)options.inSampleSize*=2;
        return BitmapFactory.decodeByteArray(picture.bytes(),0,picture.bytes().length,options);
      }
    }catch(Exception ignored){}
    return null;
  }
  static Bitmap decodeAvatar(String url){
    if(url==null||url.isEmpty()||!url.startsWith("http"))return null;
    try{
      Download d=download(url,256*1024,System.currentTimeMillis()+2500);
      Bitmap raw=BitmapFactory.decodeByteArray(d.bytes(),0,d.bytes().length);
      if(raw==null)return null;
      int size=Math.min(96,Math.min(raw.getWidth(),raw.getHeight()));
      if(size<=0)return null;
      Bitmap scaled=Bitmap.createScaledBitmap(raw,size,size,true);
      Bitmap out=Bitmap.createBitmap(size,size,Bitmap.Config.ARGB_8888);
      Canvas canvas=new Canvas(out);
      Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
      canvas.drawCircle(size/2f,size/2f,size/2f,paint);
      paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
      canvas.drawBitmap(scaled,0,0,paint);
      return out;
    }catch(Exception ignored){return null;}
  }
  static List<Bitmap> decodeImagesParallel(Collection<String> urls,int max){
    ArrayList<String> list=new ArrayList<>();
    for(String u:urls){if(u!=null&&!u.isEmpty()&&list.size()<max)list.add(u);}
    if(list.isEmpty())return new ArrayList<>();
    if(list.size()==1){Bitmap b=decodeImage(list.get(0));return b!=null?new ArrayList<>(List.of(b)):new ArrayList<>();}
    ArrayList<CompletableFuture<Bitmap>> futs=new ArrayList<>();
    for(String u:list)futs.add(CompletableFuture.supplyAsync(()->decodeImage(u),mediaWorkers));
    ArrayList<Bitmap> out=new ArrayList<>();
    for(CompletableFuture<Bitmap> f:futs){try{Bitmap b=f.get(6500,TimeUnit.MILLISECONDS);if(b!=null)out.add(b);}catch(Exception ignored){}}
    return out;
  }
  static String syndicationToken(String id){
    try{
      double v=(Double.parseDouble(id)/1e15)*Math.PI;
      long intPart=(long)v;
      double frac=v-intPart;
      StringBuilder sb=new StringBuilder(Long.toString(intPart,36));
      for(int i=0;i<10&&frac>1e-12;i++){frac*=36.0;int d=(int)frac;sb.append(Character.forDigit(d,36));frac-=d;}
      return sb.toString().replaceAll("0+","");
    }catch(Exception e){return "1";}
  }
  static String cleanMp4Url(String u){if(u==null||!u.startsWith("https://"))return "";int q=u.indexOf('?');return q>0&&u.contains("video.twimg.com")?u.substring(0,q):u;}
  static boolean isSafeXSubtitleUrl(String u){
    if(u==null||!u.startsWith("https://"))return false;
    try{
      String h=HttpUrl.get(u).host().toLowerCase(Locale.ROOT);
      return h.equals("video.twimg.com")||h.endsWith(".twimg.com")||h.equals("x.com")||h.equals("twitter.com");
    }catch(Exception ignored){return false;}
  }
  static List<SubtitleItem> extractXHlsSubtitles(String hlsUrl){
    ArrayList<SubtitleItem> out=new ArrayList<>();
    if(hlsUrl==null||!isSafeXSubtitleUrl(hlsUrl))return out;
    try{
      Download master=download(hlsUrl,256*1024,System.currentTimeMillis()+2000,USER_AGENT);
      String m3u8=new String(master.bytes(),java.nio.charset.StandardCharsets.UTF_8);
      if(!m3u8.contains("SUBTITLES"))return out;
      Pattern uriPat=Pattern.compile("URI=\"([^\"]+)\"",Pattern.CASE_INSENSITIVE);
      Pattern namePat=Pattern.compile("NAME=\"([^\"]+)\"",Pattern.CASE_INSENSITIVE);
      Pattern langPat=Pattern.compile("LANGUAGE=\"([^\"]+)\"",Pattern.CASE_INSENSITIVE);
      for(String line:m3u8.split("\\r?\\n")){
        if(!line.toUpperCase(Locale.ROOT).startsWith("#EXT-X-MEDIA:")||!line.toUpperCase(Locale.ROOT).contains("TYPE=SUBTITLES"))continue;
        Matcher um=uriPat.matcher(line);if(!um.find())continue;
        Matcher nm=namePat.matcher(line);Matcher lm=langPat.matcher(line);
        try{
          HttpUrl resolved=HttpUrl.get(hlsUrl).resolve(um.group(1));
          if(resolved==null)continue;
          String subUrl=resolved.toString();
          if(!isSafeXSubtitleUrl(subUrl))continue;
          if(subUrl.toLowerCase(Locale.ROOT).matches(".*\\.m3u8(?:\\?.*)?$")){
            try{
              Download subPl=download(subUrl,256*1024,System.currentTimeMillis()+1800,USER_AGENT);
              String plTxt=new String(subPl.bytes(),java.nio.charset.StandardCharsets.UTF_8);
              for(String plLine:plTxt.split("\\r?\\n")){
                String trimmed=plLine.trim();
                if(trimmed.isEmpty()||trimmed.startsWith("#"))continue;
                if(trimmed.toLowerCase(Locale.ROOT).matches(".*\\.vtt(?:\\?.*)?$")){
                  HttpUrl vttRes=HttpUrl.get(subUrl).resolve(trimmed);
                  if(vttRes!=null&&isSafeXSubtitleUrl(vttRes.toString())){subUrl=vttRes.toString();break;}
                }
              }
            }catch(Exception ignored){}
          }
          if(subUrl.toLowerCase(Locale.ROOT).matches(".*\\.vtt(?:\\?.*)?$")){
            String lbl=nm.find()?nm.group(1):(lm.find()?lm.group(1):"CC");
            String lang=lm.reset().find()?lm.group(1):"und";
            if(lbl.length()>32)lbl=lbl.substring(0,32);
            if(lang.length()>12)lang=lang.substring(0,12);
            out.add(new SubtitleItem(lbl,lang,subUrl));
            if(out.size()>=6)break;
          }
        }catch(Exception ignored){}
      }
    }catch(Exception ignored){}
    return out;
  }
  static void collectSyndicationMedia(org.json.JSONObject tw,LinkedHashSet<String> xImgs,String[] vidOut,boolean[] isVidOut,String[] hlsOut){
    if(tw==null)return;
    org.json.JSONArray md=tw.optJSONArray("mediaDetails");
    if(md!=null)for(int i=0;i<Math.min(24,md.length());i++){
      org.json.JSONObject item=md.optJSONObject(i);
      if(item==null)continue;
      String type=item.optString("type","");
      if("video".equals(type)||"animated_gif".equals(type)){
        isVidOut[0]=true;
        org.json.JSONObject vi=item.optJSONObject("video_info");
        org.json.JSONArray vars=vi!=null?vi.optJSONArray("variants"):null;
        int bestBr=-1,fallbackBr=Integer.MAX_VALUE;
        String bestUrl="",fallbackUrl="";
        if(vars!=null)for(int j=0;j<vars.length();j++){
          org.json.JSONObject va=vars.optJSONObject(j);
          if(va==null)continue;
          String ct=va.optString("content_type","");
          String rawU=va.optString("url","");
          if(hlsOut[0].isEmpty()&&"application/x-mpegURL".equalsIgnoreCase(ct)&&rawU.startsWith("https://")){
            hlsOut[0]=rawU;
          }
          if(vidOut[0].isEmpty()&&"video/mp4".equals(ct)&&rawU.startsWith("https://")){
            int br=va.optInt("bitrate",0);
            String u=cleanMp4Url(rawU);
            if(br<=2500000&&br>bestBr){bestBr=br;bestUrl=u;}
            if(br<fallbackBr){fallbackBr=br;fallbackUrl=u;}
          }
        }
        if(vidOut[0].isEmpty()){
          if(!bestUrl.isEmpty())vidOut[0]=bestUrl;
          else if(!fallbackUrl.isEmpty())vidOut[0]=fallbackUrl;
        }
      }
      String mu=item.optString("media_url_https","");if(!mu.isEmpty())xImgs.add(mu);
    }
  }
  static Preview fetchX(String url){
    try{
      Matcher xm=Pattern.compile("^https?://(?:mobile\\.|www\\.)?(?:x\\.com|twitter\\.com|fxtwitter\\.com|vxtwitter\\.com)/([^/?#]+)/status/(\\d+)",Pattern.CASE_INSENSITIVE).matcher(url);
      if(!xm.find())return null;
      String handle=xm.group(1),id=xm.group(2);
      String title="",desc="",avatarUrl="";
      String[] vidOut={""};boolean[] isVidOut={false};String[] hlsOut={""};
      LinkedHashSet<String> xImgs=new LinkedHashSet<>();
      // 1. Primary: Official X syndication API (matches Mac/Web core/social-syndication.js for instant video resolution)
      try{
        String synUrl="https://cdn.syndication.twimg.com/tweet-result?id="+id+"&token="+URLEncoder.encode(syndicationToken(id),"UTF-8")+"&lang=es";
        Download res=download(synUrl,1024*1024,System.currentTimeMillis()+3500,USER_AGENT);
        org.json.JSONObject data=new org.json.JSONObject(new String(res.bytes(),java.nio.charset.StandardCharsets.UTF_8));
        org.json.JSONObject user=data.optJSONObject("user");
        if(user!=null){
          String name=plain(user.optString("name",handle),120);
          if(!name.isEmpty())title=name+" en X";
          avatarUrl=user.optString("profile_image_url_https","");
        }
        String rawText=data.optString("text","").replaceAll("https?://t\\.co/\\w+","").trim();
        if(!rawText.isEmpty())desc=plain(rawText,1800);
        collectSyndicationMedia(data,xImgs,vidOut,isVidOut,hlsOut);
        if(xImgs.isEmpty()&&vidOut[0].isEmpty())collectSyndicationMedia(data.optJSONObject("quoted_tweet"),xImgs,vidOut,isVidOut,hlsOut);
        if(xImgs.isEmpty()){
          org.json.JSONObject card=data.optJSONObject("card");
          if(card==null&&data.optJSONObject("quoted_tweet")!=null)card=data.optJSONObject("quoted_tweet").optJSONObject("card");
          org.json.JSONObject bv=card!=null?card.optJSONObject("binding_values"):null;
          if(bv!=null)for(String k:new String[]{"photo_image_full_size_large","summary_photo_image_large","thumbnail_image_large","player_image_large"}){
            org.json.JSONObject entry=bv.optJSONObject(k);
            String cu=entry!=null?(entry.optJSONObject("image_value")!=null?entry.optJSONObject("image_value").optString("url",""):entry.optString("string_value","")):"";
            if(cu.startsWith("https://")){xImgs.add(cu);break;}
          }
        }
      }catch(Exception ignored){}
      // 2. Fallback: fxtwitter API if title/desc/media or video URL still missing
      if(title.isEmpty()||desc.isEmpty()||xImgs.isEmpty()||(isVidOut[0]&&vidOut[0].isEmpty())){
        try{
          String fxUrl="https://api.fxtwitter.com/"+URLEncoder.encode(handle,"UTF-8")+"/status/"+id;
          Download res=download(fxUrl,512*1024,System.currentTimeMillis()+3000,API_USER_AGENT);
          org.json.JSONObject root=new org.json.JSONObject(new String(res.bytes(),java.nio.charset.StandardCharsets.UTF_8));
          org.json.JSONObject tw=root.optJSONObject("tweet");
          if(tw!=null){
            org.json.JSONObject author=tw.optJSONObject("author");
            if(title.isEmpty()){String name=author!=null?author.optString("name",handle):handle;title=name+" en X";}
            if(avatarUrl.isEmpty()&&author!=null)avatarUrl=author.optString("avatar_url","");
            if(desc.isEmpty())desc=tw.optString("text","");
            org.json.JSONObject media=tw.optJSONObject("media");
            if(media==null&&tw.optJSONObject("quote")!=null)media=tw.optJSONObject("quote").optJSONObject("media");
            if(media!=null){
              org.json.JSONArray photos=media.optJSONArray("photos");
              if(photos!=null)for(int i=0;i<Math.min(24,photos.length());i++){String pu=photos.optJSONObject(i).optString("url","");if(!pu.isEmpty())xImgs.add(pu);}
              org.json.JSONArray videos=media.optJSONArray("videos");
              if(videos!=null&&videos.length()>0){
                isVidOut[0]=true;
                org.json.JSONObject v0=videos.optJSONObject(0);
                if(vidOut[0].isEmpty()){
                  String vu=cleanMp4Url(v0.optString("url",""));
                  if(!vu.isEmpty())vidOut[0]=vu;
                  else{
                    org.json.JSONArray vars=v0.optJSONArray("variants");
                    int bestBr=-1;
                    if(vars!=null)for(int i=0;i<vars.length();i++){
                      org.json.JSONObject va=vars.optJSONObject(i);
                      if(va!=null&&"video/mp4".equals(va.optString("content_type",""))&&va.optString("url","").startsWith("https://")){
                        int br=va.optInt("bitrate",0);
                        if(br>bestBr){bestBr=br;vidOut[0]=cleanMp4Url(va.optString("url",""));}
                      }
                    }
                  }
                }
                String vt=v0.optString("thumbnail_url","");if(!vt.isEmpty())xImgs.add(vt);
              }
            }
          }
        }catch(Exception ignored){}
      }
      if(title.isEmpty()&&desc.isEmpty()&&xImgs.isEmpty())return null;
      if(desc.length()>1800)desc=desc.substring(0,1800)+"…";
      final String finalAvatar=avatarUrl;
      final String finalHls=hlsOut[0];
      CompletableFuture<Bitmap> avatarFut=CompletableFuture.supplyAsync(()->decodeAvatar(finalAvatar),mediaWorkers);
      CompletableFuture<List<SubtitleItem>> subFut=CompletableFuture.supplyAsync(()->extractXHlsSubtitles(finalHls),mediaWorkers);
      List<Bitmap> xGallery=decodeImagesParallel(xImgs,24);
      Bitmap avatar=null;try{avatar=avatarFut.get(2000,TimeUnit.MILLISECONDS);}catch(Exception ignored){}
      List<SubtitleItem> subs=List.of();try{subs=subFut.get(2500,TimeUnit.MILLISECONDS);}catch(Exception ignored){}
      return new Preview(title.isEmpty()?"Publicación en X":title,desc,xGallery.isEmpty()?null:xGallery.get(0),avatar,"","","𝕏",xGallery,isVidOut[0],vidOut[0],"",List.of(),List.of(),subs);
    }catch(Exception ignored){return null;}
  }
  static Preview fetchYouTube(String url){
    try{
      HttpUrl u=HttpUrl.get(url);String host=u.host().replaceAll("^(?:www|m)\\.","").toLowerCase(Locale.ROOT);
      String id=null;
      if(host.equals("youtu.be")){List<String> segs=u.pathSegments();if(!segs.isEmpty())id=segs.get(0);}
      else if(host.equals("youtube.com")||host.equals("youtube-nocookie.com")){
        id=u.queryParameter("v");
        if(id==null||id.isEmpty()){Matcher m=Pattern.compile("^/(?:shorts|embed|live|v)/([\\w-]{11})(?:/|$)").matcher(u.encodedPath());if(m.find())id=m.group(1);}
      }
      if(id==null||!id.matches("[\\w-]{11}"))return null;
      String title="Video de YouTube",author="",thumb="https://i.ytimg.com/vi/"+id+"/hqdefault.jpg";
      try{
        String oe="https://www.youtube.com/oembed?url="+URLEncoder.encode("https://www.youtube.com/watch?v="+id,"UTF-8")+"&format=json";
        Download res=download(oe,64*1024,System.currentTimeMillis()+3500);
        org.json.JSONObject d=new org.json.JSONObject(new String(res.bytes(),java.nio.charset.StandardCharsets.UTF_8));
        if(!d.optString("title","").isEmpty())title=plain(d.optString("title"),180);
        if(!d.optString("author_name","").isEmpty())author=plain(d.optString("author_name"),120);
        if(!d.optString("thumbnail_url","").isEmpty())thumb=d.optString("thumbnail_url");
      }catch(Exception ignored){}
      Bitmap ytImg=decodeImage(thumb);
      return new Preview(title,author.isEmpty()?"Video compartido en YouTube":"Por "+author+" · YouTube",ytImg,null,"","","YouTube",ytImg!=null?List.of(ytImg):List.of(),true,"","https://www.youtube-nocookie.com/embed/"+id+"?autoplay=1&rel=0");
    }catch(Exception ignored){return null;}
  }
  static Preview fetchTikTok(String url){
    try{
      HttpUrl u=HttpUrl.get(url);String host=u.host().replaceAll("^(?:www|m)\\.","").toLowerCase(Locale.ROOT);
      if(!List.of("tiktok.com","vm.tiktok.com","vt.tiktok.com").contains(host))return null;
      String oe="https://www.tiktok.com/oembed?url="+URLEncoder.encode(url,"UTF-8");
      Download res=download(oe,64*1024,System.currentTimeMillis()+3500);
      org.json.JSONObject d=new org.json.JSONObject(new String(res.bytes(),java.nio.charset.StandardCharsets.UTF_8));
      String author=plain(d.optString("author_name",""),120),caption=plain(d.optString("title",""),300),thumb=d.optString("thumbnail_url","");
      if(author.isEmpty()&&caption.isEmpty()&&thumb.isEmpty())return null;
      return new Preview(author.isEmpty()?"Video de TikTok":author+" en TikTok",caption,decodeImage(thumb),null);
    }catch(Exception ignored){return null;}
  }
  static Preview fetchInstagram(String url){
    try{
      HttpUrl u=HttpUrl.get(url);String host=u.host().replaceAll("^www\\.","").toLowerCase(Locale.ROOT);
      if(!host.equals("instagram.com"))return null;
      Matcher m=Pattern.compile("^/(p|reel|reels)/([\\w-]{1,40})(?:/|$)").matcher(u.encodedPath());
      if(!m.find())return null;
      String kind=m.group(1).equals("reels")?"reel":m.group(1),code=m.group(2);
      LinkedHashSet<String> igImgs=new LinkedHashSet<>();
      String igVid="";
      String author="";
      String igAvatarUrl="";
      String caption="";
      ArrayList<CommentItem> igComments=new ArrayList<>();
      ArrayList<RelatedItem> igRelated=new ArrayList<>();
      try{
        Download res=download("https://www.instagram.com/"+kind+"/"+code+"/embed/captioned/",640*1024,System.currentTimeMillis()+5000,DESKTOP_USER_AGENT);
        String html=new String(res.bytes(),java.nio.charset.StandardCharsets.UTF_8);
        String cleanHtml=html.replace("\\\\/","/").replace("\\/","/").replace("\\\"","\"").replace("\\u0026","&").replace("\\u0025","%").replace("&amp;","&");
        Matcher imgM=Pattern.compile("class=\"EmbeddedMediaImage\"[^>]*?src=\"(https?://[^\"]+)\"").matcher(cleanHtml);
        while(imgM.find()&&igImgs.size()<24)igImgs.add(imgM.group(1));
        Matcher dispM=Pattern.compile("\"display_url\"\\s*:\\s*\"(https?://[^\"]+)\"").matcher(cleanHtml);
        while(dispM.find()&&igImgs.size()<24)igImgs.add(dispM.group(1));
        Matcher vidM=Pattern.compile("\"video_url\"\\s*:\\s*\"(https?://[^\"]+)\"").matcher(cleanHtml);
        if(vidM.find())igVid=vidM.group(1);
        Matcher um=Pattern.compile("class=\"(?:UsernameText|CaptionUsername)\"[^>]*>([^<]+)<",Pattern.CASE_INSENSITIVE).matcher(html);
        if(um.find())author=plain(um.group(1),80).replaceAll("^@+","");
        Matcher avM=Pattern.compile("\"profile_pic_url\"\\s*:\\s*\"(https?://[^\"]+)\"").matcher(cleanHtml);
        if(avM.find())igAvatarUrl=avM.group(1);
        Matcher cm=Pattern.compile("class=\"Caption\"[^>]*>([\\s\\S]*?)<(?:div\\b[^>]*class=\"CaptionComments\"|footer\\b)",Pattern.CASE_INSENSITIVE).matcher(html);
        if(cm.find())caption=plain(cm.group(1).replaceAll("(?i)<a\\b[^>]*class=\"CaptionUsername\"[^>]*>[\\s\\S]*?</a>",""),1200);
        HashSet<String> seenC=new HashSet<>();
        Matcher cmtM=Pattern.compile("<li\\b[^>]*class=\"[^\"]*CaptionComment[^\"]*\"[^>]*>([\\s\\S]{4,1000}?)</li>",Pattern.CASE_INSENSITIVE).matcher(html);
        while(cmtM.find()&&igComments.size()<5){
          String inner=cmtM.group(1);
          Matcher auM=Pattern.compile("<a\\b[^>]*class=\"[^\"]*CaptionUsername[^\"]*\"[^>]*>([^<]+)</a>",Pattern.CASE_INSENSITIVE).matcher(inner);
          String au=auM.find()?plain(auM.group(1),60).replaceAll("^@+",""):"Instagram";
          String txt=plain(auM.reset().replaceFirst(" "),300);
          if(txt.length()>=2&&seenC.add(txt.toLowerCase(Locale.ROOT)))igComments.add(new CommentItem("@"+au,txt));
        }
        HashSet<String> seenRel=new HashSet<>();seenRel.add(code);
        Matcher relM=Pattern.compile("\"shortcode\"\\s*:\\s*\"([\\w-]{5,40})\"[\\s\\S]{0,600}?\"(?:display_url|thumbnail_src)\"\\s*:\\s*\"(https?://[^\"]+)\"").matcher(cleanHtml);
        while(relM.find()&&igRelated.size()<6){
          String sc=relM.group(1),th=relM.group(2);
          if(seenRel.add(sc))igRelated.add(new RelatedItem(author.isEmpty()?"Publicación relacionada":"@"+author,"https://www.instagram.com/p/"+sc+"/",th));
        }
      }catch(Exception ignored){}
      if(author.isEmpty()&&caption.isEmpty()&&igImgs.isEmpty()&&igVid.isEmpty()){
        Download ogRes=download("https://www.instagram.com/"+kind+"/"+code+"/",260*1024,System.currentTimeMillis()+4000,"Twitterbot/1.0");
        String ogHtml=new String(ogRes.bytes(),java.nio.charset.StandardCharsets.UTF_8);
        Map<String,String> ogMeta=parseMeta(ogHtml);
        String ogImg=ogMeta.getOrDefault("og:image","");
        String ogTitle=ogMeta.getOrDefault("og:title","");
        String ogDesc=ogMeta.getOrDefault("og:description",ogMeta.getOrDefault("description",""));
        String ogUrl=ogMeta.getOrDefault("og:url","");
        if(!ogImg.isEmpty())igImgs.add(ogImg);
        if(!ogUrl.isEmpty()){
          Matcher hm=Pattern.compile("^https?://(?:www\\.)?instagram\\.com/([^/]+)/(?:p|reel|reels)/",Pattern.CASE_INSENSITIVE).matcher(ogUrl);
          if(hm.find()&&!List.of("p","reel","reels","explore","stories").contains(hm.group(1).toLowerCase(Locale.ROOT)))author=hm.group(1);
        }
        Matcher qm=Pattern.compile("^(.+?)\\s+on\\s+Instagram:\\s*\"([\\s\\S]*)\"$",Pattern.CASE_INSENSITIVE).matcher(ogTitle);
        if(qm.find()){
          author=plain(qm.group(1),80);
          caption=plain(qm.group(2),1200);
        }else if(!ogDesc.isEmpty()){
          caption=plain(ogDesc,1200);
        }
        if(author.isEmpty()&&caption.isEmpty()&&igImgs.isEmpty())return null;
      }
      final String finalIgAvatar=igAvatarUrl;
      CompletableFuture<Bitmap> igAvFut=CompletableFuture.supplyAsync(()->decodeAvatar(finalIgAvatar),mediaWorkers);
      List<Bitmap> igGallery=decodeImagesParallel(igImgs,igVid.isEmpty()?24:1);
      Bitmap igAv=null;try{igAv=igAvFut.get(1500,TimeUnit.MILLISECONDS);}catch(Exception ignored){}
      String title=author.isEmpty()?(kind.equals("reel")?"Reel de Instagram":"Publicación de Instagram"):"@"+author+" en Instagram";
      String igEmbed=igVid.isEmpty()&&kind.equals("reel")?("https://www.instagram.com/"+kind+"/"+code+"/embed/"):"";
      return new Preview(title,caption,igGallery.isEmpty()?null:igGallery.get(0),igAv,"","","Instagram",igGallery,kind.equals("reel")||!igVid.isEmpty(),igVid,igEmbed,igComments,igRelated);
    }catch(Exception ignored){return null;}
  }
  static Preview fetch(String url){
    Preview xp=fetchX(url);if(xp!=null&&(!xp.title().isEmpty()||xp.image()!=null))return xp;
    Preview ytp=fetchYouTube(url);if(ytp!=null)return ytp;
    Preview ttp=fetchTikTok(url);if(ttp!=null)return ttp;
    Preview igp=fetchInstagram(url);if(igp!=null)return igp;
    try{
      HttpUrl parsedTarget=HttpUrl.get(url);
      String lowerHost=parsedTarget.host().toLowerCase(Locale.ROOT);
      boolean isMeliShort=lowerHost.equals("meli.la")||lowerHost.endsWith(".meli.la");
      boolean isMeli=isMeliShort||lowerHost.contains("mercadolibre.")||lowerHost.contains("mercadolivre.");
      Download html=download(url,1024*1024,System.currentTimeMillis()+6500,isMeli?CRAWLER_USER_AGENT:DESKTOP_CHROME_UA);
      if(!html.type().toLowerCase(Locale.ROOT).contains("html"))throw new IOException();
      String source=new String(html.bytes(),java.nio.charset.StandardCharsets.UTF_8);
      Map<String,String> meta=parseMeta(source);
      if(isMeliShort){
        Matcher cm=Pattern.compile("<a\\b[^>]*href\\s*=\\s*[\"'](https?://(?:www\\.|articulo\\.|produto\\.)?mercadoli[bv]re\\.[^\"']+)[\"']",Pattern.CASE_INSENSITIVE).matcher(source);
        if(cm.find()){
          try{
            HttpUrl canon=HttpUrl.get(plain(cm.group(1),2048));
            String cleanCanon=canon.scheme()+"://"+canon.host()+canon.encodedPath();
            Download full=download(cleanCanon,512*1024,System.currentTimeMillis()+4000,CRAWLER_USER_AGENT);
            if(full.type().toLowerCase(Locale.ROOT).contains("html")){
              String fullSrc=new String(full.bytes(),java.nio.charset.StandardCharsets.UTF_8);
              Map<String,String> fullMeta=parseMeta(fullSrc);
              if(!fullMeta.getOrDefault("og:title","").isEmpty()||!fullMeta.getOrDefault("og:image","").isEmpty()){
                html=full;source=fullSrc;
                for(Map.Entry<String,String> e:meta.entrySet())fullMeta.putIfAbsent(e.getKey(),e.getValue());
                meta=fullMeta;
              }
            }
          }catch(Exception ignored){}
        }
      }
      if(!isMeli&&meta.getOrDefault("og:title","").isEmpty()&&meta.getOrDefault("og:image","").isEmpty()){
        try{
          Download retry=download(url,512*1024,System.currentTimeMillis()+3500,CRAWLER_USER_AGENT);
          if(retry.type().toLowerCase(Locale.ROOT).contains("html")){
            String retrySrc=new String(retry.bytes(),java.nio.charset.StandardCharsets.UTF_8);
            Map<String,String> retryMeta=parseMeta(retrySrc);
            if(!retryMeta.getOrDefault("og:title","").isEmpty()||!retryMeta.getOrDefault("og:image","").isEmpty()){html=retry;source=retrySrc;meta=retryMeta;}
          }
        }catch(Exception ignored){}
      }
      Pattern attributes=Pattern.compile("([\\w:-]+)\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))");
      Matcher titleTag=Pattern.compile("<title[^>]*>([\\s\\S]{0,4096}?)</title>",Pattern.CASE_INSENSITIVE).matcher(source);
      String title=plain(meta.getOrDefault("og:title",meta.getOrDefault("twitter:title",titleTag.find()?titleTag.group(1):"")),180);
      String description=plain(meta.getOrDefault("og:description",meta.getOrDefault("description",meta.getOrDefault("twitter:description",""))),420);
      String siteName=plain(meta.getOrDefault("og:site_name",""),80);
      String brand=plain(meta.getOrDefault("product:brand",meta.getOrDefault("og:brand","")),80);
      if(brand.isEmpty()){
        Matcher bm=Pattern.compile("\"brand\"\\s*:\\s*(?:\\{[^{}]*\"name\"\\s*:\\s*\"([^\"]+)\"|\"([^\"]+)\")",Pattern.CASE_INSENSITIVE).matcher(source);
        if(bm.find())brand=plain(bm.group(1)!=null?bm.group(1):bm.group(2),80);
      }
      String price=extractProductPrice(source,meta,html.url());
      String rawVid=meta.getOrDefault("og:video:secure_url",meta.getOrDefault("og:video:url",meta.getOrDefault("og:video","")));
      String videoUrl=rawVid.matches("(?i)^https://.*\\.(?:mp4|webm|m3u8)(?:\\?.*)?$")?rawVid:"";
      if(videoUrl.isEmpty()){
        Matcher vm=Pattern.compile("<(?:video|source)\\b[^>]*?(?:data-src|src)\\s*=\\s*[\"'](https://[^\"'\\s>]+\\.(?:mp4|webm|m3u8)(?:\\?[^\"'\\s>]*)?)[\"']",Pattern.CASE_INSENSITIVE).matcher(source);
        if(vm.find())videoUrl=vm.group(1).replace("&amp;","&");
      }
      if(videoUrl.isEmpty()){
        Matcher cu=Pattern.compile("\"(?:contentUrl|video_url|videoUrl|mp4|720p|480p|360p|fallback_url)\"\\s*:\\s*\"(https?:\\\\?/\\\\?/[^\"\\\\]+\\.(?:mp4|webm)(?:\\\\?[^\"\\\\]*)?)\"",Pattern.CASE_INSENSITIVE).matcher(source);
        if(cu.find())videoUrl=cu.group(1).replace("\\/","/").replace("\\u0026","&").replace("&amp;","&");
      }
      if(videoUrl.isEmpty()){
        Matcher sv=Pattern.compile("setVideoUrl(?:High|Low)\\s*\\(\\s*['\"](https://[^'\"\\s]+\\.(?:mp4|webm)(?:\\?[^'\"\\s]*)?)['\"]",Pattern.CASE_INSENSITIVE).matcher(source);
        if(sv.find())videoUrl=sv.group(1).replace("\\/","/").replace("&amp;","&");
      }
      if(videoUrl.isEmpty()){
        Matcher anyMp4=Pattern.compile("(https:\\\\?/\\\\?/[^\"'\\s<>\\\\]{12,512}\\.mp4(?:\\?[^\"'\\s<>\\\\]{0,240})?)",Pattern.CASE_INSENSITIVE).matcher(source);
        while(anyMp4.find()){
          String cand=anyMp4.group(1).replace("\\/","/").replace("\\u0026","&").replace("&amp;","&");
          if(!cand.toLowerCase(Locale.ROOT).contains("preview")&&!cand.toLowerCase(Locale.ROOT).contains("trailer")){videoUrl=cand;break;}
          if(videoUrl.isEmpty())videoUrl=cand;
        }
      }
      String embedUrl=extractEmbedUrl(source,meta,html.url());
      boolean isVideo=!videoUrl.isEmpty()||!embedUrl.isEmpty()||!rawVid.isEmpty()||!meta.getOrDefault("twitter:player","").isEmpty()||source.contains("\"VideoObject\"");
      LinkedHashSet<String> imgUrls=new LinkedHashSet<>();
      String primaryImg=meta.getOrDefault("og:image",meta.getOrDefault("og:image:secure_url",meta.getOrDefault("og:image:url",meta.getOrDefault("twitter:image",meta.getOrDefault("twitter:image:src","")))));
      if(!primaryImg.isEmpty())imgUrls.add(primaryImg);
      Matcher ldImgs=Pattern.compile("\"image\"\\s*:\\s*\\[([^\\]]{1,4096})\\]",Pattern.CASE_INSENSITIVE).matcher(source);
      if(ldImgs.find()){
        Matcher uq=Pattern.compile("\"(https?://[^\"\\\\]{8,512})\"").matcher(ldImgs.group(1));
        while(uq.find()&&imgUrls.size()<6)imgUrls.add(uq.group(1).replace("\\/","/"));
      }
      ArrayList<Bitmap> gallery=new ArrayList<>();
      int maxImgs=isVideo?1:5;
      long imgDeadline=System.currentTimeMillis()+(isVideo?2200:5500);
      for(String rawImg:imgUrls){
        if(gallery.size()>=maxImgs||System.currentTimeMillis()>imgDeadline)break;
        String candidate=rawImg.contains("mlstatic.com")?rawImg.replace("/D_Q_NP_","/D_NQ_NP_2X_"):rawImg;
        try{HttpUrl resolved=HttpUrl.get(html.url()).resolve(plain(candidate,4096));if(resolved!=null){Bitmap bmp=decodeImage(resolved.toString());if(bmp!=null)gallery.add(bmp);}}catch(Exception ignored){}
      }
      Bitmap image=gallery.isEmpty()?null:gallery.get(0);
      ArrayList<RelatedItem> relatedList=new ArrayList<>();
      try{
        HttpUrl baseU=HttpUrl.get(html.url());
        String baseHost=baseU!=null?baseU.host().toLowerCase(Locale.ROOT):"";
        String baseDom=registrableDomain(baseHost);
        HashSet<String> seenRel=new HashSet<>();
        seenRel.add(html.url());
        Pattern skipPath=Pattern.compile("/(?:login|signin|signup|register|account|privacy|terms|contact|about|tags?|categor(?:y|ies)|search|users?|profiles?|channels?|ads?|promo|shorts?|stories)\\b",Pattern.CASE_INSENSITIVE);
        Pattern aPat=Pattern.compile("<a\\b([^>]{0,800})>([\\s\\S]{10,3600}?)</a>",Pattern.CASE_INSENSITIVE);
        // Pass 1: prioritize explicit related/recommended sections (matches core/link-preview.js)
        ArrayList<String> scanChunks=new ArrayList<>();
        Matcher relSec=Pattern.compile("<(?:section|div|aside|ul)\\b[^>]*(?:class|id)\\s*=\\s*[\"'][^\"']*\\b(?:related|recommend(?:ed|ations)?|similar|more[-_]?videos?|more[-_]?from|other[-_]?videos?|up[-_]?next|watch[-_]?next|suggest(?:ed|ions)?|also[-_]?watch|playlist|episodes?|chapters?|gallery|albums?)\\b[^\"']*[\"'][^>]*>([\\s\\S]{40,120000}?)(?:</(?:section|aside)>|$)",Pattern.CASE_INSENSITIVE).matcher(source);
        while(relSec.find()&&scanChunks.size()<4)scanChunks.add(relSec.group(1));
        scanChunks.add(source);
        for(String chunk:scanChunks){
        if(relatedList.size()>=8)break;
        Matcher aTag=aPat.matcher(chunk);
        while(aTag.find()&&relatedList.size()<8){
          String attrsStr=aTag.group(1);
          String inner=aTag.group(2);
          String lowInner=inner.toLowerCase(Locale.ROOT);
          if(!lowInner.contains("<img")&&!lowInner.contains("srcset"))continue;
          Matcher hM=Pattern.compile("\\bhref\\s*=\\s*[\"']([^\"'#]+)[\"']",Pattern.CASE_INSENSITIVE).matcher(attrsStr);
          if(!hM.find())continue;
          String rawHref=plain(hM.group(1),1024);
          HttpUrl rUrl=baseU!=null?baseU.resolve(rawHref):null;
          if(rUrl==null||!registrableDomain(rUrl.host().toLowerCase(Locale.ROOT)).equals(baseDom))continue;
          if(skipPath.matcher(rUrl.encodedPath()).find())continue;
          String rHref=rUrl.toString();
          if(rHref.equals(html.url())||!seenRel.add(rHref))continue;
          String th="";
          Matcher imgTag=Pattern.compile("<img\\b([^>]{0,1200})>",Pattern.CASE_INSENSITIVE).matcher(inner);
          if(imgTag.find()){
            Map<String,String> ia=new HashMap<>();
            Matcher am=attributes.matcher(imgTag.group(1));
            while(am.find())ia.put(am.group(1).toLowerCase(Locale.ROOT),am.group(2)!=null?am.group(2):am.group(3)!=null?am.group(3):am.group(4));
            String[] keys={"data-original","data-lazy-src","data-src","data-thumb","data-poster","src"};
            for(String k:keys){
              String v=plain(ia.getOrDefault(k,""),1024);
              if(!v.isEmpty()&&!v.startsWith("data:")&&!v.matches("(?i).*(?:logo|avatar|icon|sprite|blank|spacer|placeholder|1x1).*")){
                HttpUrl thU=baseU.resolve(v);
                if(thU!=null){th=thU.toString();break;}
              }
            }
            if(th.isEmpty()){
              String ssVal=plain(ia.getOrDefault("data-srcset",ia.getOrDefault("srcset","")),2048);
              if(!ssVal.isEmpty()){
                String first=ssVal.split("\\s+(?:\\d+(?:\\.\\d+)?[wx])(?:\\s*,\\s*|$)")[0].trim().split("\\s+")[0];
                if(!first.isEmpty()&&!first.startsWith("data:")){
                  HttpUrl thU=baseU.resolve(first);
                  if(thU!=null)th=thU.toString();
                }
              }
            }
          }
          if(th.isEmpty()){
            Matcher ss=Pattern.compile("\\b(?:data-srcset|srcset)\\s*=\\s*[\"']([^\"']+)[\"']",Pattern.CASE_INSENSITIVE).matcher(inner);
            if(ss.find()){
              String first=plain(ss.group(1),2048).split("\\s+(?:\\d+(?:\\.\\d+)?[wx])(?:\\s*,\\s*|$)")[0].trim().split("\\s+")[0];
              if(!first.isEmpty()&&!first.startsWith("data:")){
                HttpUrl thU=baseU.resolve(first);
                if(thU!=null)th=thU.toString();
              }
            }
          }
          if(th.isEmpty())continue;
          String rTitle="";
          Matcher tAttr=Pattern.compile("\\btitle\\s*=\\s*[\"']([^\"']{3,120})[\"']",Pattern.CASE_INSENSITIVE).matcher(attrsStr);
          if(tAttr.find())rTitle=plain(tAttr.group(1),120);
          if(rTitle.length()<3){
            Matcher altM=Pattern.compile("\\b(?:alt|title)\\s*=\\s*[\"']([^\"']{3,120})[\"']",Pattern.CASE_INSENSITIVE).matcher(inner);
            if(altM.find())rTitle=plain(altM.group(1),120);
          }
          if(rTitle.length()<3)rTitle=plain(inner,120);
          if(rTitle.length()<3){
            List<String> segs=rUrl.pathSegments();
            String last=segs.isEmpty()?"":segs.get(segs.size()-1);
            if(last.isEmpty()&&segs.size()>1)last=segs.get(segs.size()-2);
            String slug=last.replaceAll("\\.[a-zA-Z0-9]{2,5}$","").replaceAll("[-_+]+"," ").trim();
            if(slug.length()>=3&&!slug.matches("^\\d+$"))rTitle=Character.toUpperCase(slug.charAt(0))+slug.substring(1,Math.min(slug.length(),100));
          }
          if(rTitle.length()>=3)relatedList.add(new RelatedItem(rTitle,rHref,th));
        }
        }
        // Fallback: extract related items embedded in SSR JSON state (handles nested objects safely via sliding window)
        if(relatedList.size()<4&&baseU!=null){
          Matcher jm=Pattern.compile("\"(?:pageURL|pageUrl|videoUrl|url)\"\\s*:\\s*\"(https?:\\\\?/\\\\?/[^\"\\\\]{12,512})\"",Pattern.CASE_INSENSITIVE).matcher(source);
          while(jm.find()&&relatedList.size()<8){
            String rawU=jm.group(1).replace("\\/","/").replace("\\u0026","&").replace("&amp;","&");
            HttpUrl rUrl=baseU.resolve(rawU);
            if(rUrl==null||!registrableDomain(rUrl.host().toLowerCase(Locale.ROOT)).equals(baseDom))continue;
            if(skipPath.matcher(rUrl.encodedPath()).find())continue;
            String rHref=rUrl.toString();
            if(rHref.equals(html.url())||!seenRel.add(rHref))continue;
            int wStart=Math.max(0,jm.start()-600);
            int wEnd=Math.min(source.length(),jm.end()+900);
            String win=source.substring(wStart,wEnd);
            Matcher thM=Pattern.compile("\"(?:thumbURL|thumbUrl|thumb|imageURL|imageUrl|poster|thumbnail)\"\\s*:\\s*\"(https?:\\\\?/\\\\?/[^\"\\\\]{12,512})\"",Pattern.CASE_INSENSITIVE).matcher(win);
            if(!thM.find())continue;
            String th=thM.group(1).replace("\\/","/").replace("\\u0026","&").replace("&amp;","&");
            if(th.matches("(?i).*(?:logo|avatar|icon|sprite|blank|spacer|placeholder|1x1).*"))continue;
            String rTitle="";
            Matcher tiM=Pattern.compile("\"(?:title|name)\"\\s*:\\s*\"([^\"\\\\]{3,160})\"",Pattern.CASE_INSENSITIVE).matcher(win);
            if(tiM.find())rTitle=plain(tiM.group(1),120);
            if(rTitle.length()<3){
              List<String> segs=rUrl.pathSegments();
              String last=segs.isEmpty()?"":segs.get(segs.size()-1);
              String slug=last.replaceAll("\\.[a-zA-Z0-9]{2,5}$","").replaceAll("[-_+]+"," ").trim();
              if(slug.length()>=3&&!slug.matches("^\\d+$"))rTitle=Character.toUpperCase(slug.charAt(0))+slug.substring(1,Math.min(slug.length(),100));
            }
            if(rTitle.length()>=3)relatedList.add(new RelatedItem(rTitle,rHref,th));
          }
        }
      }catch(Exception ignored){}
      ArrayList<String[]> scoredIcons=new ArrayList<>();Matcher iconTags=Pattern.compile("<link\\b[^>]{0,4096}>",Pattern.CASE_INSENSITIVE).matcher(source);while(iconTags.find()){Map<String,String> attrs=new HashMap<>();Matcher a=attributes.matcher(iconTags.group());while(a.find())attrs.put(a.group(1).toLowerCase(Locale.ROOT),a.group(2)!=null?a.group(2):a.group(3)!=null?a.group(3):a.group(4));String rel=attrs.getOrDefault("rel","").toLowerCase(Locale.ROOT);if(rel.matches("(?i).*(icon|apple-touch-icon).*")&&attrs.containsKey("href")){String href=plain(attrs.get("href"),4096);if(href.matches("(?i).*\\.svg(?:\\?.*)?$"))continue;int sc=rel.contains("apple-touch-icon")?220:0;Matcher sm=Pattern.compile("(\\d{2,4})x(\\d{2,4})",Pattern.CASE_INSENSITIVE).matcher(attrs.getOrDefault("sizes",""));int mx=0;while(sm.find())mx=Math.max(mx,Math.max(Integer.parseInt(sm.group(1)),Integer.parseInt(sm.group(2))));sc+=Math.min(mx,256);if(href.matches("(?i).*\\.(png|webp)(?:\\?.*)?$"))sc+=45;scoredIcons.add(new String[]{href,String.valueOf(sc)});}}
      scoredIcons.sort((x,y)->Integer.compare(Integer.parseInt(y[1]),Integer.parseInt(x[1])));
      ArrayList<String> icons=new ArrayList<>();for(String[] si:scoredIcons)icons.add(si[0]);icons.add("/apple-touch-icon.png");icons.add("/favicon.ico");
      Bitmap favicon=null;long iconDeadline=System.currentTimeMillis()+1500;for(String candidate:icons.subList(0,Math.min(4,icons.size())))try{if(System.currentTimeMillis()>iconDeadline)break;HttpUrl resolved=HttpUrl.get(html.url()).resolve(candidate);if(resolved==null)continue;Download icon=download(resolved.toString(),256*1024,iconDeadline);favicon=iconBitmap(icon.bytes());if(favicon!=null)break;}catch(Exception ignored){}
      return new Preview(title,description,image,favicon,price,brand,siteName,gallery,isVideo,videoUrl,embedUrl,List.of(),relatedList);
    }catch(Exception e){return new Preview("","",null,null);}}
  static String registrableDomain(String host){
    if(host==null||host.isEmpty())return "";
    String[] p=host.split("\\.");
    if(p.length<=2)return host;
    String last2=p[p.length-2]+"."+p[p.length-1];
    if(p.length>=3&&p[p.length-2].matches("^(?:com|net|org|co|gob|gov|edu)$")&&p[p.length-1].length()==2){
      return p[p.length-3]+"."+last2;
    }
    return last2;
  }
  static String extractEmbedUrl(String source,Map<String,String> meta,String baseUrl){
    String tp=meta.getOrDefault("twitter:player","");
    if(tp.startsWith("https://"))return tp;
    Matcher ld=Pattern.compile("\"embedUrl\"\\s*:\\s*\"(https?:\\\\?/\\\\?/[^\"\\\\]+)\"",Pattern.CASE_INSENSITIVE).matcher(source);
    if(ld.find()){String u=ld.group(1).replace("\\/","/");if(u.startsWith("https://"))return u;}
    Pattern ifr=Pattern.compile("<iframe\\b([^>]{0,2048})>",Pattern.CASE_INSENSITIVE);
    Matcher m=ifr.matcher(source);
    while(m.find()){
      String tag=m.group(1);
      String low=tag.toLowerCase(Locale.ROOT);
      if(!low.contains("allowfullscreen")&&!low.contains("player")&&!low.contains("embed"))continue;
      Matcher sm=Pattern.compile("(?:src|data-src)\\s*=\\s*[\"']([^\"'\\s>]+)[\"']",Pattern.CASE_INSENSITIVE).matcher(tag);
      if(!sm.find())continue;
      String raw=sm.group(1).replace("\\/","/").replace("&amp;","&");
      if(raw.isEmpty()||raw.startsWith("about:")||raw.startsWith("javascript:"))continue;
      if(raw.matches("(?i).*(doubleclick|googlesyndication|googletagmanager|facebook\\.com/plugins|recaptcha|hcaptcha|turnstile|ads\\.|adserver|tracker|analytics).*"))continue;
      try{
        HttpUrl resolved=HttpUrl.get(baseUrl).resolve(raw);
        if(resolved!=null&&"https".equals(resolved.scheme()))return resolved.toString();
      }catch(Exception ignored){}
    }
    return "";
  }
  static Map<String,String> parseMeta(String source){
    Map<String,String> meta=new HashMap<>();
    Matcher tags=Pattern.compile("<meta\\b[^>]{0,4096}>",Pattern.CASE_INSENSITIVE).matcher(source);
    Pattern attributes=Pattern.compile("([\\w:-]+)\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))");
    while(tags.find()){
      Map<String,String> attrs=new HashMap<>();
      Matcher a=attributes.matcher(tags.group());
      while(a.find())attrs.put(a.group(1).toLowerCase(Locale.ROOT),a.group(2)!=null?a.group(2):a.group(3)!=null?a.group(3):a.group(4));
      String key=attrs.getOrDefault("property",attrs.getOrDefault("name","")).toLowerCase(Locale.ROOT);
      if(attrs.containsKey("content"))meta.putIfAbsent(key,attrs.get("content"));
    }
    return meta;
  }
  static String extractProductPrice(String source,Map<String,String> meta,String pageUrl){
    String amt=meta.getOrDefault("product:price:amount",meta.getOrDefault("og:price:amount",meta.getOrDefault("tiendanube:price","")));
    String curr=meta.getOrDefault("product:price:currency",meta.getOrDefault("og:price:currency",""));
    if(curr.isEmpty()&&meta.containsKey("twitter:data1")){
      Matcher cm=Pattern.compile("\\b(ARS|USD|EUR|BRL|GBP|MXN|CLP|COP|UYU)\\b",Pattern.CASE_INSENSITIVE).matcher(meta.get("twitter:data1"));
      if(cm.find())curr=cm.group(1).toUpperCase(Locale.ROOT);
    }
    if(amt.isEmpty()&&meta.getOrDefault("twitter:label1","").matches("(?i).*(price|precio).*")&&!meta.getOrDefault("twitter:data1","").isEmpty()){
      amt=meta.get("twitter:data1");
    }
    if(amt.isEmpty()){
      String canonPath="";
      try{canonPath=HttpUrl.get(meta.getOrDefault("og:url",pageUrl)).encodedPath().replaceAll("/+$","").toLowerCase(Locale.ROOT);}catch(Exception ignored){}
      Matcher ld=Pattern.compile("<script\\b[^>]*type\\s*=\\s*[\"']application/ld\\+json[\"'][^>]*>([\\s\\S]*?)</script\\s*>",Pattern.CASE_INSENSITIVE).matcher(source);
      while(ld.find()&&amt.isEmpty()){
        String block=ld.group(1);
        if(!block.contains("Product"))continue;
        if(!canonPath.isEmpty()&&block.contains("http")&&!block.toLowerCase(Locale.ROOT).contains(canonPath))continue;
        Matcher pm=Pattern.compile("\"price\"\\s*:\\s*\"?([0-9]+(?:[.,][0-9]+)?)\"?").matcher(block);
        if(pm.find())amt=pm.group(1);
        Matcher cm=Pattern.compile("\"priceCurrency\"\\s*:\\s*\"([A-Z]{3})\"").matcher(block);
        if(cm.find())curr=cm.group(1);
      }
    }
    if(amt.isEmpty())return "";
    try{
      String cleaned=amt.replaceAll("[^0-9.,]","").trim();
      if(cleaned.isEmpty())return "";
      double val;
      if(cleaned.contains(".")&&cleaned.contains(",")){
        val=Double.parseDouble(cleaned.lastIndexOf(',')>cleaned.lastIndexOf('.')?cleaned.replace(".","").replace(",","."):cleaned.replace(",",""));
      }else if(cleaned.contains(",")){
        val=Double.parseDouble(cleaned.matches(".*,\\d{3}(?:,\\d{3})*$")?cleaned.replace(",",""):cleaned.replace(",","."));
      }else if(cleaned.contains(".")){
        val=Double.parseDouble(cleaned.matches(".*\\.\\d{3}(?:\\.\\d{3})*$")?cleaned.replace(".",""):cleaned);
      }else{
        val=Double.parseDouble(cleaned);
      }
      if(val<=0)return "";
      java.text.NumberFormat nf=java.text.NumberFormat.getNumberInstance(new Locale("es","AR"));
      nf.setMaximumFractionDigits(Math.abs(val-Math.rint(val))>0.001?2:0);
      String sym="USD".equalsIgnoreCase(curr)?"US$":"EUR".equalsIgnoreCase(curr)?"€":"BRL".equalsIgnoreCase(curr)?"R$":"$";
      String suffix=(!curr.isEmpty()&&!"USD".equalsIgnoreCase(curr)&&!"EUR".equalsIgnoreCase(curr)&&!"BRL".equalsIgnoreCase(curr))?" "+curr.toUpperCase(Locale.ROOT):"";
      return sym+" "+nf.format(val)+suffix;
    }catch(Exception e){return "";}
  }
  static Bitmap iconBitmap(byte[] bytes){BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(bytes,0,bytes.length,o);if(o.outWidth>0&&o.outHeight>0&&o.outWidth<=512&&o.outHeight<=512)return BitmapFactory.decodeByteArray(bytes,0,bytes.length);
    try{java.nio.ByteBuffer b=java.nio.ByteBuffer.wrap(bytes).order(java.nio.ByteOrder.LITTLE_ENDIAN);if(bytes.length<22||b.getShort(0)!=0||b.getShort(2)!=1)return null;int size=b.getInt(14),offset=b.getInt(18);if(size<40||offset<22||offset+size>bytes.length)return null;Bitmap embedded=BitmapFactory.decodeByteArray(bytes,offset,size);if(embedded!=null&&embedded.getWidth()<=512&&embedded.getHeight()<=512)return embedded;int header=b.getInt(offset),w=b.getInt(offset+4),h=b.getInt(offset+8)/2,bits=b.getShort(offset+14);if(header<40||w<=0||h<=0||w>256||h>256||bits!=32||offset+header+(long)w*h*4>bytes.length)return null;int[] pixels=new int[w*h];for(int y=0;y<h;y++)for(int x=0;x<w;x++)pixels[(h-y-1)*w+x]=b.getInt(offset+header+(y*w+x)*4);return Bitmap.createBitmap(pixels,w,h,Bitmap.Config.ARGB_8888);}catch(Exception e){return null;}
  }
  static String friendlyTitle(String url){
    Uri u=Uri.parse(url);
    String host=u.getHost()==null?"":u.getHost().replaceAll("^(?:www|m|mobile)\\.","").toLowerCase(Locale.ROOT);
    String path=u.getPath()==null?"":u.getPath();
    if(host.equals("x.com")||host.equals("twitter.com")||host.equals("fxtwitter.com")||host.equals("vxtwitter.com"))return "Publicación en X";
    if(host.equals("instagram.com"))return path.contains("/reel")?"Reel de Instagram":"Publicación de Instagram";
    if(host.equals("youtube.com")||host.equals("youtu.be"))return path.contains("/shorts")?"YouTube Short":"Video de YouTube";
    if(host.contains("tiktok.com"))return "Video de TikTok";
    if(host.equals("github.com")){
      String[] segs=path.replaceAll("^/+|/+$","").split("/");
      if(segs.length>=2)return segs[0]+"/"+segs[1];
    }
    if(host.equals("meli.la")||host.contains("mercadolibre.")||host.contains("mercadolivre.")){
      if(!host.equals("meli.la")){
        for(String seg:path.replaceAll("^/+|/+$","").split("/")){
          if(seg.length()>6&&!seg.matches("(?i)^(p|up|jm|ML[A-Z]\\d+)$")){
            String cleaned=seg.replaceAll("(?i)^ML[A-Z]-\\d+-","").replace('-',' ').replace('_',' ').trim();
            if(!cleaned.isEmpty())return Character.toUpperCase(cleaned.charAt(0))+cleaned.substring(1,Math.min(cleaned.length(),90));
          }
        }
      }
      return "Producto en Mercado Libre";
    }
    if(path.isEmpty()||path.equals("/"))return "Enlace compartido";
    String[] parts=path.replaceAll("^/+|/+$","").split("/");
    return String.join(" / ",Arrays.copyOfRange(parts,Math.max(0,parts.length-2),parts.length)).replace('_',' ').replace('-',' ');
  }
  static String cacheKey(String url){try{byte[] d=java.security.MessageDigest.getInstance("SHA-256").digest(url.getBytes(java.nio.charset.StandardCharsets.UTF_8));StringBuilder sb=new StringBuilder();for(int i=0;i<16;i++)sb.append(String.format(Locale.ROOT,"%02x",d[i]));return sb.toString();}catch(Exception e){return Integer.toHexString(url.hashCode());}}
  static Preview readDiskCache(android.content.Context c,String url){
    try{
      File dir=new File(c.getCacheDir(),"linkcards");
      String key=cacheKey(url);
      File metaFile=new File(dir,key+".json");
      if(!metaFile.isFile())return null;
      org.json.JSONObject j=new org.json.JSONObject(new String(java.nio.file.Files.readAllBytes(metaFile.toPath()),java.nio.charset.StandardCharsets.UTF_8));
      String title=j.optString("title",""),desc=j.optString("description",""),price=j.optString("price",""),brand=j.optString("brand",""),site=j.optString("siteName",""),vid=j.optString("videoUrl",""),emb=j.optString("embedUrl","");
      boolean isVid=j.optBoolean("isVideo",false);
      int ver=j.optInt("v",1);
      if(ver<7&&url.matches("(?i)^https?://(?:mobile\\.|www\\.)?(?:x\\.com|twitter\\.com|fxtwitter\\.com|vxtwitter\\.com)/.+")&&(vid.isEmpty()||j.optInt("imageCount",0)>=4||isVid))return null;
      if(ver<6&&url.matches("(?i)^https?://(?:www\\.)?instagram\\.com/(?:reel|reels|p)/.+")&&(vid.isEmpty()||j.optInt("imageCount",0)>=4))return null;
      long cachedAt=j.optLong("at",0L);
      if(!vid.isEmpty()&&cachedAt>0L&&(System.currentTimeMillis()-cachedAt)>15L*60_000L)return null;
      int count=Math.min(24,j.optInt("imageCount",0));
      ArrayList<Bitmap> gallery=new ArrayList<>();
      for(int i=0;i<count;i++){
        File f=new File(dir,key+"_"+i+".jpg");
        if(f.isFile()){Bitmap b=BitmapFactory.decodeFile(f.getAbsolutePath());if(b!=null)gallery.add(b);}
      }
      if(gallery.isEmpty()){
        File imgFile=new File(dir,key+".jpg");
        if(imgFile.isFile()){Bitmap b=BitmapFactory.decodeFile(imgFile.getAbsolutePath());if(b!=null)gallery.add(b);}
      }
      Bitmap img=gallery.isEmpty()?null:gallery.get(0);
      Bitmap fav=null;File favFile=new File(dir,key+"_fav.png");
      if(favFile.isFile())fav=BitmapFactory.decodeFile(favFile.getAbsolutePath());
      ArrayList<SubtitleItem> subs=new ArrayList<>();
      org.json.JSONArray subArr=j.optJSONArray("subtitles");
      if(subArr!=null)for(int i=0;i<Math.min(6,subArr.length());i++){
        org.json.JSONObject so=subArr.optJSONObject(i);
        if(so!=null&&!so.optString("src","").isEmpty()){
          subs.add(new SubtitleItem(so.optString("label","CC"),so.optString("lang","es"),so.optString("src","")));
        }
      }
      if(title.isEmpty()&&desc.isEmpty()&&img==null)return null;
      return new Preview(title,desc,img,fav,price,brand,site,gallery,isVid,vid,emb,List.of(),List.of(),subs);
    }catch(Exception ignored){return null;}
  }
  static void writeDiskCache(android.content.Context c,String url,Preview p){
    if(p==null||(p.title().isEmpty()&&p.description().isEmpty()&&p.image()==null))return;
    try{
      File dir=new File(c.getCacheDir(),"linkcards");
      if(!dir.isDirectory()&&!dir.mkdirs())return;
      String key=cacheKey(url);
      List<Bitmap> gal=(p.gallery()!=null&&!p.gallery().isEmpty())?p.gallery():(p.image()!=null?List.of(p.image()):List.of());
      int saved=0;
      for(int i=0;i<Math.min(24,gal.size());i++){
        Bitmap b=gal.get(i);
        if(b==null)continue;
        try(FileOutputStream out=new FileOutputStream(new File(dir,key+"_"+saved+".jpg"))){b.compress(Bitmap.CompressFormat.JPEG,85,out);saved++;}
      }
      if(p.favicon()!=null){try(FileOutputStream out=new FileOutputStream(new File(dir,key+"_fav.png"))){p.favicon().compress(Bitmap.CompressFormat.PNG,100,out);}}
      org.json.JSONArray subArr=new org.json.JSONArray();
      if(p.subtitles()!=null)for(SubtitleItem si:p.subtitles()){
        if(si!=null&&si.src()!=null&&!si.src().isEmpty()){
          subArr.put(new org.json.JSONObject().put("label",si.label()!=null?si.label():"CC").put("lang",si.lang()!=null?si.lang():"es").put("src",si.src()));
        }
      }
      org.json.JSONObject j=new org.json.JSONObject()
        .put("v",7).put("title",p.title()).put("description",p.description())
        .put("price",p.price()!=null?p.price():"").put("brand",p.brand()!=null?p.brand():"").put("siteName",p.siteName()!=null?p.siteName():"")
        .put("videoUrl",p.videoUrl()!=null?p.videoUrl():"").put("embedUrl",p.embedUrl()!=null?p.embedUrl():"")
        .put("isVideo",p.isVideo()).put("imageCount",saved).put("at",System.currentTimeMillis());
      if(subArr.length()>0)j.put("subtitles",subArr);
      java.nio.file.Files.write(new File(dir,key+".json").toPath(),j.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }catch(Exception ignored){}
  }
}
