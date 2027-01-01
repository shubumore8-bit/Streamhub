import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const MEDIA_FUNCTION = `${SUPABASE_URL}/functions/v1/get-video-media`;
const videoId = new URLSearchParams(location.search).get("id");
let currentVideo = null;
let visitorId = localStorage.getItem("desivexa_visitor_id");
if (!visitorId) {
  visitorId = crypto.randomUUID();
  localStorage.setItem("desivexa_visitor_id", visitorId);
}
const root = document.getElementById("page") || document.querySelector("main") || document.body;

function esc(v = "") {
  return String(v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function views(v) { return Number(v || 0).toLocaleString("en-IN"); }
function message(v) { root.innerHTML = `<div style="padding:25px;background:#111;color:white;text-align:center">${esc(v)}</div>`; }
function cats(v) {
  if (Array.isArray(v)) return v.map(x => String(x).trim()).filter(Boolean);
  const s = String(v || "").trim();
  if (!s) return [];
  try { const a = JSON.parse(s); if (Array.isArray(a)) return a.map(x => String(x).trim()).filter(Boolean); } catch (_) {}
  return s.split(",").map(x => x.trim()).filter(Boolean);
}
async function getMedia(id) {
  const r = await fetch(MEDIA_FUNCTION, {
    method:"POST",
    headers:{"Content-Type":"application/json","apikey":SUPABASE_ANON_KEY,"Authorization":`Bearer ${SUPABASE_ANON_KEY}`},
    body:JSON.stringify({videoId:id,id})
  });
  if (!r.ok) throw new Error(`Media function error: ${r.status}`);
  const d = await r.json();
  return {videoUrl:d.videoUrl || d.signedUrl || d.url || "", thumbnailUrl:d.thumbnailUrl || d.thumbnail_url || d.thumbnail || ""};
}

async function loadVideo() {
  if (!videoId) return message("Video ID nahi mili. Homepage se video open karein.");
  try {
    const {data:v,error} = await supabase.from("videos").select("*").eq("id",videoId).maybeSingle();
    if (error) throw error;
    if (!v) return message("Video nahi mila ya delete ho chuka hai.");
    currentVideo = v;
    let media = {
      videoUrl:/^https?:\/\//i.test(String(v.video_url || "")) ? v.video_url : "",
      thumbnailUrl:/^https?:\/\//i.test(String(v.thumbnail_url || "")) ? v.thumbnail_url : ""
    };
    try {
      const m = await getMedia(v.id);
      media = {videoUrl:m.videoUrl || media.videoUrl, thumbnailUrl:m.thumbnailUrl || media.thumbnailUrl};
    } catch (e) { console.error("Media resolution failed:",e); }
    renderVideo(v,media);
    recordView(v.id); loadLikes(v.id); loadComments(v.id); loadRelatedVideos(v.id,v.category);
  } catch (e) {
    console.error("Video loading error:",e);
    message("Video load nahi ho paaya. Supabase settings aur browser console ka error check karein.");
  }
}

function renderVideo(v,m) {
  const thumb = m.thumbnailUrl || v.thumbnail_url || v.thumbnail || "";
  root.innerHTML = `
  <style>
    #page button{background:#191919;border:1px solid #383838;color:#fff;border-radius:8px;padding:10px 14px;font-size:14px;cursor:pointer}
    #page button:disabled{opacity:.55;cursor:wait}
    #page button:focus-visible,#page a:focus-visible{outline:2px solid #f21d35;outline-offset:3px}
    #page #mainVideo{touch-action:pan-y pinch-zoom}
    #page #adContainer{touch-action:pan-y pinch-zoom;-webkit-overflow-scrolling:touch}
    #page #adContainer iframe{touch-action:pan-y pinch-zoom}
    #page .dv-player{touch-action:pan-y pinch-zoom}
    #page .dv-player video{touch-action:pan-y pinch-zoom;-webkit-user-select:none;user-select:none}

    #page .dv-controls{touch-action:pan-y}
    #page .dv-player{position:relative;background:#000;overflow:hidden;border-radius:12px;box-shadow:0 12px 35px #0009}
    #page .dv-player video{width:100%;display:block;max-height:75vh;min-height:210px;object-fit:contain}
    /* Edge-to-edge fullscreen layout */
    #playerShell:fullscreen,#playerShell:-webkit-full-screen{
      width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;
      margin:0;padding:0;border:0;border-radius:0;background:#000;
      display:flex;align-items:center;justify-content:center;overflow:hidden;
    }
    #playerShell:fullscreen video,#playerShell:-webkit-full-screen video{
      width:100%;height:100%;max-width:100vw;max-height:100vh;max-height:100dvh;
      min-height:0;object-fit:contain;background:#000;
    }
    #playerShell:fullscreen .dv-controls,#playerShell:-webkit-full-screen .dv-controls{
      position:absolute;left:0;right:0;bottom:0;
      padding:48px 14px max(14px,env(safe-area-inset-bottom));
      z-index:10;background:linear-gradient(transparent,#000b 45%,#000e);
    }
    #playerShell:fullscreen #adContainer,#playerShell:-webkit-full-screen #adContainer{
      width:100%;height:100%;inset:0;
    }
    #playerShell:fullscreen .dv-big-play,#playerShell:-webkit-full-screen .dv-big-play{z-index:9;}

    #page .dv-controls{position:absolute;left:0;right:0;bottom:0;padding:42px 13px 12px;background:linear-gradient(transparent,#000e 40%,#000f);opacity:1;transition:opacity .2s;z-index:4}
    #page .dv-control-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
    #page .dv-control-left,#page .dv-control-right{display:flex;align-items:center;gap:8px;min-width:0}
    #page .dv-controls button{background:#242424d9;border:1px solid #ffffff30;color:#fff;border-radius:8px;padding:8px 11px;font-size:15px;min-height:36px}
    #page .dv-controls button:hover{background:#e51d36}
    #page .dv-more-wrap{position:relative}
    #page .dv-more-menu{display:none;position:absolute;right:0;bottom:44px;z-index:8;min-width:150px;padding:10px;background:#171717;border:1px solid #444;border-radius:10px;box-shadow:0 8px 24px #000b}
    #page .dv-more-menu.open{display:flex;flex-direction:column;align-items:stretch;gap:9px}
    #page .dv-more-menu button{width:100%;text-align:left}
    #page .dv-more-menu .dv-quality,#page .dv-more-menu .dv-speed{justify-content:space-between;font-size:12px}
    #page .dv-more-menu select{max-width:82px}
    #page .dv-seek{display:block;width:100%;height:4px;margin:0 0 10px;accent-color:#f21d35;cursor:pointer}
    #page #timeDisplay{font-size:12px;color:#eee;white-space:nowrap;font-variant-numeric:tabular-nums}
    #page .dv-controls select{background:#242424;color:white;border:1px solid #ffffff40;border-radius:6px;padding:7px 4px;font-size:12px;max-width:78px}
    #page .dv-quality,#page .dv-speed{font-size:11px;color:#ddd;display:flex;align-items:center;gap:4px}
    #page .dv-big-play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:66px;height:66px;border-radius:50%;border:1px solid #ffffff80;background:#e51d36e8;color:white;font-size:27px;z-index:3;display:grid;place-items:center;box-shadow:0 5px 25px #0009}
    #page .dv-player.is-playing .dv-big-play{display:none}
    #page .dv-player.is-ad .dv-controls,#page .dv-player.is-ad .dv-big-play{display:none}
    @media(max-width:600px){#page .dv-player video{min-height:190px;max-height:58vh}#page .dv-controls{padding:35px 8px 8px}#page .dv-controls button{padding:6px 8px;min-height:32px}#page .dv-control-left,#page .dv-control-right{gap:5px}#page .dv-controls select{max-width:65px;padding:6px 2px}#page .dv-quality,#page .dv-speed{font-size:10px}#page #timeDisplay{font-size:10px}}
    #page #playerError{overflow-wrap:anywhere}
    @media(max-width:600px){#page{padding:8px!important}#page h1{font-size:19px!important}#page #mainVideo{min-height:180px;max-height:58vh}}
  </style>
  <div style="background:#080808;color:#fff;min-height:100vh;padding:12px;font-family:Arial,sans-serif">
    <div style="display:flex;justify-content:space-between;margin-bottom:15px"><a href="index.html" style="color:#f33;font-size:24px;font-weight:bold;text-decoration:none">DesiVexa</a><a href="index.html" style="color:white;text-decoration:none">Home</a></div>
    <div style="position:relative;background:#000;border-radius:10px;overflow:hidden">
      <div id="playerShell" class="dv-player">
        <div id="adContainer" style="position:absolute;inset:0;z-index:5;display:none;background:#000"></div><video id="mainVideo" playsinline preload="none" webkit-playsinline poster="${esc(thumb)}" style="width:100%;max-height:75vh;min-height:200px;background:#000;display:block;object-fit:contain">Your browser does not support video playback.</video>
        <button id="bigPlay" class="dv-big-play" aria-label="Play video">▶</button>
        <div id="playerControls" class="dv-controls">
          <input id="seekBar" class="dv-seek" type="range" min="0" max="1000" value="0" aria-label="Seek video">
          <div class="dv-control-row">
            <div class="dv-control-left">
              <button id="back10Button" aria-label="Rewind 10 seconds" title="10 seconds back">↶ 10</button>
              <button id="forward10Button" aria-label="Forward 10 seconds" title="10 seconds forward">10 ↷</button>
              <button id="muteButton" aria-label="Mute">🔊</button>
              <span id="timeDisplay">0:00 / 0:00</span>
            </div>
            <div class="dv-control-right">
              <button id="playPause" aria-label="Play or pause" title="Play / Pause">▶</button>
              <button id="fullscreenButton" aria-label="Fullscreen" title="Fullscreen">⛶</button>
              <div class="dv-more-wrap">
                <button id="moreButton" aria-label="More player options" aria-expanded="false" title="More options">⋮</button>
                <div id="moreMenu" class="dv-more-menu">
                  <label class="dv-quality">Quality <select id="qualitySelect" aria-label="Video quality"><option value="auto">Auto</option></select></label>
                  <label class="dv-speed">Speed <select id="speedSelect" aria-label="Playback speed"><option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div id="dvVideoBanner" class="dv-video-banner" style="width:100%;max-width:100%;margin:14px auto;text-align:center;overflow:hidden"><div class="gdaBhF458814"></div></div>
    <p id="playerLoading" style="display:none;color:#aaa">Video loading…</p><p id="playerError" style="color:#f88;font-size:12px"></p>${!m.videoUrl?'<p style="color:#f88">Video URL nahi mili. Supabase media function/storage path check karein.</p>':""}
    <h1 style="font-size:21px">${esc(v.title || "Untitled video")}</h1>
    <p style="color:#aaa">👁 <span id="viewsCount">${views(v.views)}</span> views ${v.category?" · "+esc(cats(v.category).join(" · ")):""}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin:16px 0">
      <button id="likeButton">❤️ Like <span id="likeCount">0</span></button><button id="commentButton">💬 Comments</button><button id="shareButton">🔗 Share</button>
    </div>
    ${v.description?`<section style="background:#151515;padding:14px;border-radius:9px;white-space:pre-wrap">${esc(v.description)}</section>`:""}
    <section style="margin-top:28px"><h2>Related Videos</h2><div id="randomVideos" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">Loading related videos...</div></section>
    <section id="commentsSection" style="margin-top:35px;scroll-margin-top:70px"><h2>Comments</h2><form id="commentForm"><textarea id="commentInput" required maxlength="2000" placeholder="Apna comment likhein..." style="box-sizing:border-box;width:100%;min-height:90px;background:#171717;color:white;padding:12px"></textarea><button type="submit">Post Comment</button></form><div id="commentsList">Loading comments...</div></section>
    <footer style="text-align:center;color:#777;margin:30px">© ${new Date().getFullYear()} DesiVexa</footer>
  </div>`;
  // Load Kadam banner directly below the video player.
  window.k_init = window.k_init || [];
  window.k_init.push({id:"gdaBhF458814",type:"bn",domain:"hdbkome.com",refresh:false,next:0});
  const bannerLoader=document.createElement("script");
  bannerLoader.async=true;
  bannerLoader.charset="utf-8";
  bannerLoader.setAttribute("data-cfasync","false");
  bannerLoader.src="https://hdbkome.com/seesk3he.js";
  document.head.appendChild(bannerLoader);
  document.getElementById("likeButton").onclick=()=>toggleLike(v.id);
  document.getElementById("commentButton").onclick=()=>document.getElementById("commentsSection").scrollIntoView({behavior:"smooth"});
  document.getElementById("shareButton").onclick=shareVideo;
  document.getElementById("commentForm").onsubmit=e=>submitComment(e,v.id);
  const player=document.getElementById("mainVideo");
  player.addEventListener("error",()=>{document.getElementById("playerError").textContent="Video play nahi ho paayi. URL, Storage access aur network check karein.";});
  player.addEventListener("waiting",()=>{document.getElementById("playerLoading").style.display="block";});
  player.addEventListener("playing",()=>{document.getElementById("playerLoading").style.display="none";});
  setupPrerollAds(player,m.videoUrl);setupCustomControls(player);}


function setupPrerollAds(video, videoUrl) {
  const adContainer=document.getElementById("adContainer");
  const errorEl=document.getElementById("playerError");
  const VAST_TAG="https://hdacode.com/get_data?blockID=458839&format=vast";
  const RESUME_AD_COOLDOWN=5*60*1000;
  let adsLoader=null, adsManager=null, adDisplayContainer=null, displayInitialized=false;
  let firstPlay=true, adPlaying=false, contentReady=false, lastAdAt=0, adTimeout=null;

  const diagnostic=(stage,details="")=>{
    const line="[DesiVexa Ads] "+stage+(details?" | "+details:"");
    console.info(line);
    errorEl.textContent=line;
  };
  const playContent=()=>{
    adPlaying=false;
    if(adTimeout){clearTimeout(adTimeout);adTimeout=null;}
    adContainer.style.display="none";
    video.style.display="block";
    if(!contentReady){
      video.src=videoUrl;
      video.preload="metadata";
      video.load();
      contentReady=true;
    }
    video.play().catch(e=>{console.warn("[DesiVexa Ads] Content playback blocked:",e);diagnostic("Content playback blocked",e?.message||String(e));});
  };
  const cleanupAds=()=>{
    if(adTimeout){clearTimeout(adTimeout);adTimeout=null;}
    if(adsManager){try{adsManager.destroy();}catch(_){} adsManager=null;}
    adContainer.style.display="none";
  };
  const errorDetails=(event)=>{
    const err=event?.getError?.() || event;
    let code="", message="";
    try{code=err?.getErrorCode?.() ?? "";}catch(_){}
    try{message=err?.getMessage?.() ?? err?.message ?? "";}catch(_){}
    return [code?("IMA code "+code):"",message].filter(Boolean).join(": ") || "Unknown IMA error";
  };
  const fallback=(reason)=>{
    console.warn("[DesiVexa Ads] VAST ad unavailable:",reason);
    diagnostic("AD FAILED; content fallback",reason+" | Zone 458839");
    cleanupAds();
    playContent();
  };
  const startAd=()=>{
    if(adPlaying)return;
    adPlaying=true;
    video.pause();
    adContainer.style.display="block";
    video.style.display="block";
    if(!window.google?.ima){
      fallback("Google IMA SDK missing; check ima3.js load");
      return;
    }
    try{
      if(!adsLoader){
        adDisplayContainer=new google.ima.AdDisplayContainer(adContainer,video);
        adsLoader=new google.ima.AdsLoader(adDisplayContainer);
        adsLoader.addEventListener(google.ima.AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED,onAdsManagerLoaded,false);
        adsLoader.addEventListener(google.ima.AdErrorEvent.Type.AD_ERROR,onAdError,false);
        if(google.ima.AdEvent){
          adsLoader.addEventListener(google.ima.AdEvent.Type.LOG,event=>{
            const data=event.getAdData?.()||{};
            console.info("[DesiVexa Ads] IMA LOG",data);
          },false);
        }
      }
      if(!displayInitialized){
        adDisplayContainer.initialize();
        displayInitialized=true;
      }
      const width=Math.max(320,adContainer.clientWidth||video.clientWidth||640);
      const height=Math.max(180,adContainer.clientHeight||video.clientHeight||360);
      const request=new google.ima.AdsRequest();
      request.adTagUrl=VAST_TAG;
      request.linearAdSlotWidth=width;
      request.linearAdSlotHeight=height;
      request.nonLinearAdSlotWidth=width;
      request.nonLinearAdSlotHeight=Math.max(60,Math.round(height/3));
      if(typeof request.setAdWillAutoPlay==="function")request.setAdWillAutoPlay(true);
      if(typeof request.setAdWillPlayMuted==="function")request.setAdWillPlayMuted(!!video.muted);
      diagnostic("VAST REQUEST SENT","Zone 458839 | Slot "+width+"x"+height+" | autoplay=true | muted="+!!video.muted);
      adTimeout=setTimeout(()=>fallback("15s timeout; no AdsManager response"),20000);
      adsLoader.requestAds(request);
    }catch(e){
      fallback("Request setup exception: "+(e?.message||String(e)));
    }
  };
  function onAdsManagerLoaded(event){
    if(adTimeout){clearTimeout(adTimeout);adTimeout=null;}
    try{
      adsManager=event.getAdsManager(video);
      diagnostic("ADS MANAGER LOADED","VAST wrapper chain returned an ad manager");
      adsManager.addEventListener(google.ima.AdErrorEvent.Type.AD_ERROR,onAdError);
      adsManager.addEventListener(google.ima.AdEvent.Type.CONTENT_PAUSE_REQUESTED,()=>{video.pause();diagnostic("AD PLAYING","Content paused for pre-roll");});
      adsManager.addEventListener(google.ima.AdEvent.Type.CONTENT_RESUME_REQUESTED,()=>{
        lastAdAt=Date.now();
        diagnostic("AD COMPLETED","Resuming video content");
        cleanupAds();
        playContent();
      });
      adsManager.addEventListener(google.ima.AdEvent.Type.ALL_ADS_COMPLETED,()=>{lastAdAt=Date.now();diagnostic("ALL ADS COMPLETED");});
      adsManager.addEventListener(google.ima.AdEvent.Type.STARTED,()=>diagnostic("AD STARTED","Video ad playback began"));
      adsManager.addEventListener(google.ima.AdEvent.Type.LOG,event=>console.info("[DesiVexa Ads] IMA manager LOG",event.getAdData?.()||{}));
      adsManager.init(
        Math.max(320,adContainer.clientWidth||video.clientWidth||640),
        Math.max(180,adContainer.clientHeight||video.clientHeight||360),
        google.ima.ViewMode.NORMAL
      );
      adsManager.start();
    }catch(e){
      fallback("AdsManager start exception: "+(e?.message||String(e)));
    }
  }
  function onAdError(event){
    fallback(errorDetails(event));
  }
  video.requestContentPlay=()=>{
    if(adPlaying)return;
    const needsAd=firstPlay || (Date.now()-lastAdAt>=RESUME_AD_COOLDOWN);
    if(needsAd){
      firstPlay=false;
      startAd();
    }else{
      playContent();
    }
  };
}
function setupCustomControls(video) {
  const shell=document.getElementById("playerShell");
  const play=document.getElementById("playPause");
  const back10=document.getElementById("back10Button");
  const forward10=document.getElementById("forward10Button");
  const big=document.getElementById("bigPlay");
  const seek=document.getElementById("seekBar");
  const time=document.getElementById("timeDisplay");
  const mute=document.getElementById("muteButton");
  const speed=document.getElementById("speedSelect");
  const quality=document.getElementById("qualitySelect");
  const fullscreen=document.getElementById("fullscreenButton");
  const moreButton=document.getElementById("moreButton");
  const moreMenu=document.getElementById("moreMenu");
  if(!shell||!video)return;
  moreButton.addEventListener("click",e=>{
    e.stopPropagation();
    const opened=moreMenu.classList.toggle("open");
    moreButton.setAttribute("aria-expanded",String(opened));
  });
  moreMenu.addEventListener("click",e=>e.stopPropagation());
  document.addEventListener("click",()=>{
    moreMenu.classList.remove("open");
    moreButton.setAttribute("aria-expanded","false");
  });
  const fmt=n=>{if(!Number.isFinite(n))return "0:00";const x=Math.max(0,Math.floor(n));return Math.floor(x/60)+":"+String(x%60).padStart(2,"0");};
  const sync=()=>{
    const playing=!video.paused&&!video.ended;
    shell.classList.toggle("is-playing",playing);
    play.textContent=playing?"Ⅱ":"▶";big.textContent=playing?"Ⅱ":"▶";
    const duration=video.duration||0;
    seek.value=duration?String(Math.round(video.currentTime/duration*1000)):"0";
    time.textContent=fmt(video.currentTime)+" / "+fmt(duration);
    mute.textContent=(video.muted||video.volume===0)?"🔇":"🔊";
  };
  const toggle=()=>{if(video.paused){if(typeof video.requestContentPlay==="function")video.requestContentPlay();else video.play().catch(()=>{});}else video.pause();};
  play.addEventListener("click",toggle);big.addEventListener("click",toggle);
  back10.addEventListener("click",()=>{if(Number.isFinite(video.duration))video.currentTime=Math.max(0,video.currentTime-10);});
  forward10.addEventListener("click",()=>{if(Number.isFinite(video.duration))video.currentTime=Math.min(video.duration,video.currentTime+10);});
  video.addEventListener("click",()=>{toggle();});
  video.addEventListener("play",sync);video.addEventListener("pause",sync);video.addEventListener("timeupdate",sync);
  video.addEventListener("loadedmetadata",sync);video.addEventListener("durationchange",sync);video.addEventListener("volumechange",sync);
  seek.addEventListener("input",()=>{if(video.duration)video.currentTime=Number(seek.value)/1000*video.duration;});
  mute.addEventListener("click",()=>{video.muted=!video.muted;sync();});
  speed.addEventListener("change",()=>{video.playbackRate=Number(speed.value)||1;});
  quality.addEventListener("change",()=>{quality.value="auto";});
  fullscreen.addEventListener("click",async()=>{
    try{
      const isFull=!!(document.fullscreenElement||document.webkitFullscreenElement);
      if(isFull){
        if(document.exitFullscreen) await document.exitFullscreen();
        else if(document.webkitExitFullscreen) document.webkitExitFullscreen();
      }else if(shell.requestFullscreen){
        await shell.requestFullscreen({navigationUI:"hide"});
      }else if(shell.webkitRequestFullscreen){
        shell.webkitRequestFullscreen();
      }else if(video.webkitEnterFullscreen){
        video.webkitEnterFullscreen();
      }
    }catch(e){
      console.warn("Fullscreen unavailable",e);
      try{if(video.webkitEnterFullscreen)video.webkitEnterFullscreen();}catch(_){}
    }
  });
  document.addEventListener("fullscreenchange",()=>{fullscreen.textContent=document.fullscreenElement?"⛶":"⛶";});
  sync();
}

async function recordView(id) {
  try {
    const {data,error}=await supabase.rpc("increment_video_views_v2",{p_video_id:id});
    if(error){console.error("View count RPC failed:",error);return;}
    if(data!==null && data!==undefined){const el=document.getElementById("viewsCount");if(el)el.textContent=views(data);}
  } catch(e){console.error("View count error:",e);}
}
async function loadLikes(id) {
  try {
    const {count,error}=await supabase.from("video_likes").select("*",{count:"exact",head:true}).eq("video_id",id);
    if(error)throw error;
    document.getElementById("likeCount").textContent=views(count||0);
    const {data}=await supabase.from("video_likes").select("id").eq("video_id",id).eq("visitor_id",visitorId).maybeSingle();
    if(data)document.getElementById("likeButton").style.color="#f44";
  } catch(e){console.error("Likes load error:",e);}
}
async function toggleLike(id) {
  const b=document.getElementById("likeButton");b.disabled=true;
  try {
    const {data:old,error}=await supabase.from("video_likes").select("id").eq("video_id",id).eq("visitor_id",visitorId).maybeSingle();
    if(error)throw error;
    if(old){const r=await supabase.from("video_likes").delete().eq("id",old.id);if(r.error)throw r.error;b.style.color="";}
    else{const r=await supabase.from("video_likes").insert({video_id:id,visitor_id:visitorId});if(r.error)throw r.error;b.style.color="#f44";}
    await loadLikes(id);
  } catch(e){console.error("Like error:",e);alert("Like update nahi hua. Supabase video_likes table/policies check karein.");}
  finally{b.disabled=false;}
}
async function loadComments(id) {
  const list=document.getElementById("commentsList");
  try {
    const {data,error}=await supabase.from("video_comments").select("*").eq("video_id",id).order("created_at",{ascending:false}).limit(100);
    if(error)throw error;
    if(!data?.length){list.innerHTML='<p style="color:#888">Abhi koi comment nahi hai. Pehla comment karein!</p>';return;}
    list.innerHTML=data.map(c=>`<article style="background:#151515;padding:12px;margin:10px 0;border-radius:8px"><small style="color:#f66">${esc(c.created_at?new Date(c.created_at).toLocaleString("en-IN"):"")}</small><p style="white-space:pre-wrap">${esc(c.body??c.comment??"")}</p></article>`).join("");
  } catch(e){console.error("Comments error:",e);list.innerHTML='<p style="color:#f88">Comments load nahi hue. Table aur RLS policies check karein.</p>';}
}
async function submitComment(e,id) {
  e.preventDefault();const input=document.getElementById("commentInput"),b=document.querySelector("#commentForm button"),body=input.value.trim();
  if(!body)return alert("Pehle comment likhein.");
  b.disabled=true;b.textContent="Posting...";
  try{const {error}=await supabase.from("video_comments").insert({video_id:id,visitor_id:visitorId,body});if(error)throw error;input.value="";await loadComments(id);}
  catch(err){console.error("Comment submit error:",err);alert("Comment post nahi hua. Supabase columns/policies check karein.");}
  finally{b.disabled=false;b.textContent="Post Comment";}
}
async function loadRelatedVideos(id,category) {
  const box=document.getElementById("randomVideos");
  try {
    
const {data,error}=await supabase.from("videos").select("id,title,category,thumbnail_url,views,created_at").eq("published",true).neq("id",id).order("created_at",{ascending:false}).limit(60);
    
    if(error)throw error;
    const wanted=cats(category).map(x=>x.toLowerCase());
    const match=(data||[]).filter(v=>cats(v.category).some(c=>wanted.includes(c.toLowerCase())));
    const list=[...match,...(data||[]).filter(v=>!match.some(m=>m.id===v.id))].slice(0,20);
    if(!list.length){box.textContent="Abhi koi related video available nahi hai.";return;}
    const placeholder=`data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="100%" height="100%" fill="#202020"/><text x="50%" y="50%" fill="#ff4444" font-size="22" text-anchor="middle">DesiVexa</text></svg>')}`;
    box.innerHTML=list.map(v=>{
      const t=/^https?:\/\//i.test(String(v.thumbnail_url||v.thumbnail||""))?(v.thumbnail_url||v.thumbnail):placeholder;
      return `<a href="video.html?id=${encodeURIComponent(v.id)}" style="color:white;text-decoration:none;background:#151515;border-radius:8px;overflow:hidden"><img src="${esc(t)}" alt="${esc(v.title||"Video")}" loading="lazy" style="width:100%;aspect-ratio:16/10;object-fit:cover;display:block"><div style="padding:9px;font-size:13px;font-weight:bold">${esc(v.title||"Untitled video")}<p style="color:#999;font-size:11px">👁 ${views(v.views)} views</p></div></a>`;
    }).join("");
    list.filter(v=>!/^https?:\/\//i.test(String(v.thumbnail_url||v.thumbnail||""))).forEach(async v=>{try{const m=await getMedia(v.id);if(m.thumbnailUrl){const a=[...box.querySelectorAll("a")].find(a=>a.href.includes(encodeURIComponent(v.id)));if(a)a.querySelector("img").src=m.thumbnailUrl;}}catch(e){console.warn("Thumbnail resolution failed",e);}});
  } catch(e){console.error("Related videos error:",e);box.innerHTML='<p style="color:#f88">Related videos load nahi hue. Videos table/published column check karein.</p>';}
}
async function shareVideo() {
  const d={title:currentVideo?.title||"DesiVexa",text:currentVideo?.title||"Watch on DesiVexa",url:location.href};
  try{if(navigator.share)await navigator.share(d);else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(location.href);alert("Video link copy ho gaya!");}else prompt("Video link copy karein:",location.href);}
  catch(e){if(e.name!=="AbortError")console.error("Share error:",e);}
}
loadVideo();
