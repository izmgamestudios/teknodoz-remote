// deploy/remote-landing/share-pages.js
// HTML for browser screen sharing: sharer (/web/paylas), viewer (/web/izle) and the
// KVKK notice (/kvkk/ekran-paylasimi). Layout (shell) is injected from worker.js.
// Client scripts avoid template literals so they can live inside these templates.

import { SHARE_TEXT_VERSION, SESSION_TTL_MS, CONSENT_RETENTION_DAYS } from "./share.js";

const TTL_HOURS = SESSION_TTL_MS / 3600000;
const RETENTION_YEARS = Math.round(CONSENT_RETENTION_DAYS / 365);

const SHARE_CSS = `<style>
.sx{max-width:760px;margin:0 auto;padding:36px 20px 60px}
.sx h1{font-size:30px;letter-spacing:-.02em;margin:0 0 8px}
.sx .lead{color:var(--muted-fg);margin:0 0 22px}
.sx .card{padding:22px}
.sx label.chk{display:flex;gap:12px;align-items:flex-start;padding:14px;border:1px solid var(--border);border-radius:12px;margin:10px 0;cursor:pointer;line-height:1.5;font-size:14.5px}
.sx label.chk input{width:20px;height:20px;margin-top:2px;flex:0 0 auto;accent-color:#2D89FA}
.sx .btn.wide{width:100%;justify-content:center;padding:14px;font-size:16px}
.sx .btn[disabled]{opacity:.45;cursor:not-allowed}
.sx .status{min-height:22px;margin-top:12px;font-size:14px;color:var(--muted-fg)}
.sx .status.err{color:#dc2626}
.sx .codebox{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}
.sx .codebox div{border:1px solid var(--border);border-radius:14px;padding:16px;text-align:center}
.sx .codebox small{display:block;color:var(--muted-fg);font-size:12px;text-transform:uppercase;letter-spacing:.08em}
.sx .codebox b{display:block;font-size:34px;letter-spacing:.12em;font-variant-numeric:tabular-nums;margin-top:4px}
.sx .live{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:12px;background:rgba(220,38,38,.1);color:#dc2626;font-weight:600}
.sx .live i{width:10px;height:10px;border-radius:50%;background:#dc2626;animation:sxp 1.2s infinite}
@keyframes sxp{50%{opacity:.3}}
.sx .viewers{list-style:none;padding:0;margin:14px 0}
.sx .viewers li{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px;border:1px solid var(--border);border-radius:12px;margin-bottom:8px;flex-wrap:wrap}
.sx .viewers li.pending{border-color:#f59e0b;background:rgba(245,158,11,.08)}
.sx .viewers .acts{display:flex;gap:8px}
.sx .btn.danger{background:#dc2626;color:#fff;border-color:transparent}
.sx .btn.ok{background:#16a34a;color:#fff;border-color:transparent}
.sx video{width:100%;border-radius:12px;background:#0b1220;max-height:70vh}
.sx .field input{width:100%;box-sizing:border-box;font:inherit;font-size:18px;padding:12px 14px;border:1px solid var(--border);border-radius:10px;background:var(--card);color:var(--fg)}
.sx .field{display:block;margin:0 0 12px}
.sx .field span{display:block;font-size:13px;color:var(--muted-fg);margin-bottom:6px}
.sx .row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.sx .hide{display:none!important}
.sx .legal{font-size:12.5px;color:var(--muted-fg);margin-top:14px;line-height:1.5}
.sx .legal a,.sx label.chk a{text-decoration:underline}
.sx .watch{max-width:1200px}
@media(max-width:560px){.sx .row2,.sx .codebox{grid-template-columns:1fr}.sx h1{font-size:24px}}
</style>`;

// ---------------------------------------------------------------- sharer

export function sharePageBody() {
  return `${SHARE_CSS}<main class="sx">
  <span class="tag ok">Destek al</span>
  <h1>Ekranını paylaş</h1>
  <p class="lead">Destek veren kişi ekranını <b>yalnızca izleyebilir</b>, fare ve klavyeni kontrol edemez. Tam kontrol için <a href="/#indir" style="text-decoration:underline">uygulamayı indir</a>.</p>

  <div id="unsupported" class="card hide"><b>Bu tarayıcı ekran paylaşımını desteklemiyor.</b><p class="note">Telefon ve tabletlerde tarayıcılar ekran paylaşımına izin vermez. Bilgisayardan Chrome, Edge veya Firefox ile aç ya da telefonuna <a href="/dl/android" style="text-decoration:underline">Android uygulamasını</a> kur.</p></div>

  <section id="step-consent" class="card">
    <h3 style="margin-top:0">Başlamadan önce</h3>
    <ul class="note" style="margin:0 0 6px;padding-left:18px;line-height:1.7">
      <li>Paylaşmadan önce şifre, banka, sağlık bilgisi gibi gizli içerikleri <b>kapat</b>. Mümkünse tüm ekran yerine <b>tek bir pencere</b> seç.</li>
      <li>Kod ve PIN'i yalnızca güvendiğin kişiye ver. Her izleyiciyi <b>sen tek tek onaylarsın</b>.</li>
      <li>Görüntü <b>kaydedilmez</b>; oturum en geç ${TTL_HOURS} saat sonra kendiliğinden kapanır ve oturum verileri silinir.</li>
    </ul>
    <label class="chk"><input type="checkbox" id="c-notice"><span><a href="/kvkk/ekran-paylasimi" target="_blank" rel="noopener">Ekran Paylaşımı Aydınlatma Metni</a>'ni okudum ve anladım.</span></label>
    <label class="chk"><input type="checkbox" id="c-consent"><span><b>Açık rıza:</b> Seçeceğim ekran veya pencere görüntüsünün, bu oturum süresince yalnızca <b>benim onayladığım izleyicilere</b> gerçek zamanlı aktarılmasına; bu amaçla bağlantı verilerimin Cloudflare altyapısı (yurt dışı) üzerinden işlenmesine açık rıza veriyorum. Ekranımda özel nitelikli veya üçüncü kişilere ait veriler görünebileceğini, rızamı <b>"Paylaşımı durdur"</b> ile her an geri alabileceğimi biliyorum.</span></label>
    <button class="btn primary wide" id="start" type="button" disabled>Ekranı seç ve kod oluştur</button>
    <div class="status" id="status" role="status" aria-live="polite"></div>
  </section>

  <section id="step-live" class="hide">
    <div class="live" role="status"><i aria-hidden="true"></i><span id="live-text">Ekranın paylaşılıyor · henüz izleyen yok</span></div>
    <div class="codebox">
      <div><small>Kod</small><b id="code">— — —</b></div>
      <div><small>PIN</small><b id="pin">— — — —</b></div>
    </div>
    <p class="note" style="margin:0 0 6px">Destek veren kişi <b>${"remote.ortakofis.org/web/izle"}</b> adresine girip bu kod ve PIN'i yazacak. Bağlanmak istediğinde aşağıda onay isteği göreceksin.</p>
    <ul class="viewers" id="viewers"><li class="note" id="no-viewers">Bağlanma isteği bekleniyor…</li></ul>
    <video id="preview" muted playsinline autoplay aria-label="Paylaşılan ekranın önizlemesi"></video>
    <p class="note" id="expires" style="margin-top:8px"></p>
    <button class="btn danger wide" id="stop" type="button" style="margin-top:12px">■ Paylaşımı durdur</button>
  </section>

  <section id="step-ended" class="card hide">
    <h3 style="margin-top:0">Oturum sonlandı</h3>
    <p class="note" id="ended-text">Ekran paylaşımı durduruldu. Bu oturuma ait veriler silindi.</p>
    <a class="btn primary" href="/web/paylas">Yeni paylaşım başlat</a>
  </section>
  <p class="legal">Yasal bilgilendirme: <a href="/kvkk/ekran-paylasimi">Ekran Paylaşımı Aydınlatma Metni</a> · Metin sürümü ${SHARE_TEXT_VERSION}</p>
</main>
<script>
(function(){
  'use strict';
  var V='${SHARE_TEXT_VERSION}';
  var $=function(id){return document.getElementById(id)};
  var notice=$('c-notice'),consent=$('c-consent'),start=$('start'),statusEl=$('status');
  var stream=null,ws=null,session=null,ice=[],peers={},ended=false,timer=null;
  function setStatus(t,err){statusEl.textContent=t||'';statusEl.className='status'+(err?' err':'')}
  function show(id,on){$(id).classList.toggle('hide',!on)}
  function upd(){start.disabled=!(notice.checked&&consent.checked)}
  notice.addEventListener('change',upd);consent.addEventListener('change',upd);
  if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia){show('unsupported',true);show('step-consent',false);return}

  start.addEventListener('click',function(){
    start.disabled=true;setStatus('Paylaşılacak ekranı veya pencereyi seç…');
    navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'window',frameRate:{ideal:15,max:30}},audio:false,selfBrowserSurface:'exclude',surfaceSwitching:'include'})
    .then(function(s){
      stream=s;
      s.getVideoTracks()[0].addEventListener('ended',function(){stopShare('stopped')});
      setStatus('Güvenli oturum oluşturuluyor…');
      return fetch('/api/share/create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:{version:V,notice:notice.checked,transfer:consent.checked}})});
    },function(){setStatus('Ekran seçimi iptal edildi. Hiçbir oturum oluşturulmadı.');upd();throw null})
    .then(function(r){if(!r.ok)throw new Error('create');return r.json()})
    .then(function(s){session=s;return fetch('/api/share/ice').then(function(r){return r.json()}).catch(function(){return{iceServers:[]}})})
    .then(function(i){ice=i.iceServers||[];goLive()})
    .catch(function(e){if(e===null)return;releaseStream();setStatus('Oturum oluşturulamadı, lütfen tekrar dene.',true);upd()});
  });

  function goLive(){
    $('code').textContent=session.code.slice(0,3)+' '+session.code.slice(3);
    $('pin').textContent=session.pin;
    $('preview').srcObject=stream;
    show('step-consent',false);show('step-live',true);
    connect();
    timer=setInterval(function(){
      var left=Math.max(0,session.expiresAt-Date.now()),m=Math.floor(left/60000);
      $('expires').textContent='Oturum en geç '+Math.floor(m/60)+' sa '+(m%60)+' dk sonra otomatik kapanır.';
    },1000);
  }

  function connect(){
    ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/api/share/ws?code='+session.code);
    ws.onopen=function(){ws.send(JSON.stringify({type:'host-auth',token:session.hostToken}))};
    ws.onmessage=function(e){
      var m;try{m=JSON.parse(e.data)}catch(_){return}
      if(m.type==='viewers')renderViewers(m.viewers);
      else if(m.type==='join-request'){document.title='🔔 Bağlanma isteği · Teknodoz Remote';try{navigator.vibrate&&navigator.vibrate(200)}catch(_){}}
      else if(m.type==='start-peer')startPeer(m.id);
      else if(m.type==='signal')onSignal(m.from,m.data);
      else if(m.type==='viewer-left')closePeer(m.id);
      else if(m.type==='notice'&&m.notice==='pin_locked')alert('Çok sayıda hatalı PIN denendi. Bu kodla yeni bağlantı kabul edilmeyecek; gerekirse paylaşımı durdurup yeniden başlat.');
      else if(m.type==='ended')finish(m.reason);
    };
    ws.onclose=function(){if(!ended)finish('connection')};
  }

  function send(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o))}

  function renderViewers(list){
    var ul=$('viewers');ul.textContent='';
    var watching=0;
    if(!list.length){var li=document.createElement('li');li.className='note';li.textContent='Bağlanma isteği bekleniyor…';ul.appendChild(li)}
    list.forEach(function(v){
      var li=document.createElement('li');li.className=v.state;
      var name=document.createElement('span');
      name.textContent=(v.state==='pending'?'⏳ ':'👁 ')+v.name+(v.state==='pending'?' ekranını izlemek istiyor':' izliyor');
      var acts=document.createElement('div');acts.className='acts';
      function b(label,cls,type){var x=document.createElement('button');x.type='button';x.className='btn '+cls;x.textContent=label;x.onclick=function(){send({type:type,id:v.id});if(type!=='approve')closePeer(v.id)};acts.appendChild(x)}
      if(v.state==='pending'){b('İzin ver','ok','approve');b('Reddet','','deny')}else{watching++;b('Çıkar','danger','kick')}
      li.appendChild(name);li.appendChild(acts);ul.appendChild(li);
    });
    if(!list.some(function(v){return v.state==='pending'}))document.title='Ekranını paylaş · Teknodoz Remote';
    $('live-text').textContent='Ekranın paylaşılıyor · '+(watching?watching+' kişi izliyor':'henüz izleyen yok');
  }

  function startPeer(id){
    closePeer(id);
    var pc=new RTCPeerConnection({iceServers:ice});peers[id]=pc;
    stream.getTracks().forEach(function(t){pc.addTrack(t,stream)});
    pc.onicecandidate=function(e){if(e.candidate)send({type:'signal',to:id,data:{candidate:e.candidate}})};
    pc.createOffer().then(function(o){return pc.setLocalDescription(o)}).then(function(){send({type:'signal',to:id,data:{sdp:pc.localDescription}})});
  }
  function onSignal(from,data){
    var pc=peers[from];if(!pc||!data)return;
    if(data.sdp)pc.setRemoteDescription(data.sdp).catch(function(){});
    else if(data.candidate)pc.addIceCandidate(data.candidate).catch(function(){});
  }
  function closePeer(id){if(peers[id]){try{peers[id].close()}catch(_){}delete peers[id]}}
  function releaseStream(){if(stream){stream.getTracks().forEach(function(t){t.stop()});stream=null}}

  function stopShare(reason){if(ended)return;send({type:'end'});finish(reason||'host_ended')}
  function finish(reason){
    if(ended)return;ended=true;
    Object.keys(peers).forEach(closePeer);releaseStream();clearInterval(timer);
    try{ws&&ws.close()}catch(_){}
    var msg={expired:'Oturum süresi doldu ve otomatik kapatıldı.',connection:'Bağlantı koptu; güvenlik için oturum kapatıldı.'}[reason];
    if(msg)$('ended-text').textContent=msg+' Bu oturuma ait veriler silindi.';
    show('step-live',false);show('step-ended',true);document.title='Ekranını paylaş · Teknodoz Remote';
  }
  $('stop').addEventListener('click',function(){stopShare('host_ended')});
  window.addEventListener('beforeunload',function(){if(!ended)send({type:'end'})});
})();
</script>`;
}

// ---------------------------------------------------------------- viewer

export function watchPageBody() {
  return `${SHARE_CSS}<main class="sx" id="wrap">
  <span class="tag ok">Destek ver</span>
  <h1>Paylaşılan ekranı izle</h1>
  <p class="lead">Karşı taraf <a href="/web/paylas" style="text-decoration:underline">remote.ortakofis.org/web/paylas</a> sayfasından ekranını paylaştığında sana bir kod ve PIN verir.</p>

  <form id="join" class="card" autocomplete="off" novalidate>
    <div class="row2">
      <label class="field"><span>Kod (6 hane)</span><input id="code" inputmode="numeric" maxlength="7" placeholder="482 913" required></label>
      <label class="field"><span>PIN (4 hane)</span><input id="pin" inputmode="numeric" maxlength="4" placeholder="1234" required></label>
    </div>
    <label class="field"><span>Görünen adın (paylaşan kişi onay verirken görür)</span><input id="name" maxlength="40" placeholder="Örn. Ahmet · IT destek" required></label>
    <label class="chk"><input type="checkbox" id="c-notice"><span><a href="/kvkk/ekran-paylasimi" target="_blank" rel="noopener">Ekran Paylaşımı Aydınlatma Metni</a>'ni okudum ve anladım.</span></label>
    <label class="chk"><input type="checkbox" id="c-pledge"><span>İzleyeceğim görüntüleri <b>kaydetmeyeceğimi, ekran görüntüsü almayacağımı</b>, yalnızca destek amacıyla kullanacağımı ve gördüğüm kişisel verileri gizli tutacağımı taahhüt ederim.</span></label>
    <button class="btn primary wide" id="go" type="submit" disabled>Bağlanma isteği gönder</button>
    <div class="status" id="status" role="status" aria-live="polite"></div>
  </form>

  <section id="viewer" class="hide">
    <div class="live" style="background:rgba(45,137,250,.1);color:#2D89FA"><i style="background:#2D89FA" aria-hidden="true"></i><span id="vstate">Bağlanılıyor…</span></div>
    <video id="remote" playsinline autoplay muted style="margin-top:12px" aria-label="Paylaşılan ekran"></video>
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
      <button class="btn" id="fs" type="button">⛶ Tam ekran</button>
      <button class="btn danger" id="leave" type="button">Ayrıl</button>
    </div>
  </section>

  <section id="done" class="card hide">
    <h3 style="margin-top:0" id="done-title">Oturum sona erdi</h3>
    <p class="note" id="done-text"></p>
    <a class="btn primary" href="/web/izle">Yeni bağlantı</a>
  </section>
  <p class="legal">Yasal bilgilendirme: <a href="/kvkk/ekran-paylasimi">Ekran Paylaşımı Aydınlatma Metni</a> · Metin sürümü ${SHARE_TEXT_VERSION}</p>
</main>
<script>
(function(){
  'use strict';
  var V='${SHARE_TEXT_VERSION}';
  var $=function(id){return document.getElementById(id)};
  var form=$('join'),go=$('go'),statusEl=$('status'),ws=null,pc=null,ice=[],closed=false;
  function setStatus(t,err){statusEl.textContent=t||'';statusEl.className='status'+(err?' err':'')}
  function show(id,on){$(id).classList.toggle('hide',!on)}
  function digits(el,max,group){el.addEventListener('input',function(){var d=el.value.replace(/\\D/g,'').slice(0,max);el.value=group&&d.length>3?d.slice(0,3)+' '+d.slice(3):d;upd()})}
  digits($('code'),6,true);digits($('pin'),4,false);
  ['name','c-notice','c-pledge'].forEach(function(id){$(id).addEventListener('input',upd);$(id).addEventListener('change',upd)});
  var q=new URLSearchParams(location.search).get('kod');if(q){$('code').value=q.replace(/\\D/g,'').slice(0,6);$('code').dispatchEvent(new Event('input'))}
  function vals(){return{code:$('code').value.replace(/\\D/g,''),pin:$('pin').value,name:$('name').value.trim()}}
  function upd(){var v=vals();go.disabled=!(v.code.length===6&&v.pin.length===4&&v.name.length>0&&$('c-notice').checked&&$('c-pledge').checked)}

  form.addEventListener('submit',function(e){
    e.preventDefault();if(go.disabled)return;
    var v=vals();go.disabled=true;closed=false;try{ws&&ws.close()}catch(_){}setStatus('Bağlanılıyor…');
    fetch('/api/share/ice').then(function(r){return r.json()}).catch(function(){return{iceServers:[]}}).then(function(i){
      ice=i.iceServers||[];
      ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/api/share/ws?code='+v.code);
      ws.onopen=function(){ws.send(JSON.stringify({type:'viewer-join',pin:v.pin,name:v.name,notice:true,textVersion:V}))};
      ws.onmessage=onMessage;
      ws.onerror=function(){};
      ws.onclose=function(ev){
        if(closed)return;
        if(!$('viewer').classList.contains('hide')){done('Oturum sona erdi','Bağlantı kapandı.');return}
        setStatus(ev.code===4429?'Çok fazla hatalı deneme: bu oturum yeni bağlantılara kapatıldı.':'Kod bulunamadı veya oturum sona ermiş. Kodu kontrol et.',true);upd();
      };
    });
  });

  var ERR={bad_pin:'PIN hatalı.',locked:'Çok fazla hatalı deneme: bu oturum yeni bağlantılara kapatıldı.',full:'Bu oturumda izleyici sınırı dolu.',notice_required:'Lütfen aydınlatma metnini onayla.'};
  function onMessage(e){
    var m;try{m=JSON.parse(e.data)}catch(_){return}
    if(m.type==='error'){closed=true;setStatus(ERR[m.error]||'Bağlanılamadı.',true);upd();return}
    if(m.type==='pending'){show('join',false);show('viewer',true);$('vstate').textContent=m.hostOnline?'Paylaşan kişinin onayı bekleniyor…':'Paylaşan kişi şu an bağlı değil.';return}
    if(m.type==='approved'){$('vstate').textContent='Onaylandı, görüntü bekleniyor…';return}
    if(m.type==='signal')return onSignal(m.data);
    if(m.type==='denied')return done('İstek reddedildi','Paylaşan kişi bağlanma isteğini reddetti.');
    if(m.type==='kicked')return done('Oturumdan çıkarıldın','Paylaşan kişi izlemeyi sonlandırdı.');
    if(m.type==='ended')return done('Oturum sona erdi',m.reason==='expired'?'Oturum süresi doldu.':'Paylaşan kişi ekran paylaşımını durdurdu.');
  }
  function onSignal(d){
    if(!d)return;
    if(!pc){
      pc=new RTCPeerConnection({iceServers:ice});
      pc.ontrack=function(ev){$('remote').srcObject=ev.streams[0];$('vstate').textContent='Canlı izleniyor · yalnızca izleme';};
      pc.onicecandidate=function(ev){if(ev.candidate)send({type:'signal',data:{candidate:ev.candidate}})};
      pc.onconnectionstatechange=function(){if(pc&&pc.connectionState==='failed')$('vstate').textContent='Doğrudan bağlantı kurulamadı (ağ kısıtı). Karşı tarafa uygulamayı kurmasını önerebilirsin.'};
    }
    if(d.sdp){pc.setRemoteDescription(d.sdp).then(function(){return pc.createAnswer()}).then(function(a){return pc.setLocalDescription(a)}).then(function(){send({type:'signal',data:{sdp:pc.localDescription}})}).catch(function(){})}
    else if(d.candidate){pc.addIceCandidate(d.candidate).catch(function(){})}
  }
  function send(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o))}
  function done(t,x){closed=true;try{pc&&pc.close()}catch(_){}pc=null;$('remote').srcObject=null;try{ws&&ws.close()}catch(_){}$('done-title').textContent=t;$('done-text').textContent=x;show('viewer',false);show('join',false);show('done',true)}
  $('leave').addEventListener('click',function(){send({type:'leave'});done('Ayrıldın','İzleme oturumundan ayrıldın.')});
  $('fs').addEventListener('click',function(){var v=$('remote');(v.requestFullscreen||v.webkitRequestFullscreen||v.webkitEnterFullscreen).call(v)});
})();
</script>`;
}

// ---------------------------------------------------------------- KVKK notice

export function kvkkSharePageBody(contact) {
  const applyTo = contact.email
    ? `<a href="mailto:${contact.email}">${contact.email}</a> adresine e-posta ile`
    : `<a href="https://ortakofis.org">ortakofis.org</a> üzerindeki iletişim kanallarından`;
  return `${SHARE_CSS}<main class="sx" style="max-width:820px">
  <span class="tag">KVKK</span>
  <h1>Ekran Paylaşımı Aydınlatma Metni</h1>
  <p class="lead">6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) md. 10 kapsamında · Sürüm ${SHARE_TEXT_VERSION}</p>
  <div class="card" style="line-height:1.7;font-size:15px">
    <h3>1. Veri sorumlusu</h3>
    <p>IZM Game Studios ("Teknodoz"). Başvuru ve sorularını ${applyTo} iletebilirsin.</p>

    <h3>2. Hangi verileri işliyoruz?</h3>
    <p><b>Ekranını paylaşan kişi için:</b> seçtiğin ekran veya pencerenin <b>anlık görüntüsü</b> (kaydedilmez), oturum kodu ve PIN (yalnızca şifrelenmiş özet değeri olarak, oturum süresince), bağlantı kurmak için gereken teknik veriler (IP adresi ve ağ bağlantı adayları), açık rıza kaydı (metin sürümü, zaman, rastgele oturum referansı; IP veya ad içermez).</p>
    <p><b>İzleyen kişi için:</b> girdiği görünen ad (yalnızca oturum süresince, paylaşan kişinin onay vermesi için), PIN denemeleri, bağlantı için gereken teknik veriler, bilgilendirme onayı kaydı.</p>
    <p>Ekranda görünen içerik, ekranı paylaşan kişinin kontrolündedir ve özel nitelikli veya üçüncü kişilere ait veriler içerebilir. Bu nedenle paylaşmadan önce gizli içerikleri kapatman ve mümkünse yalnızca ilgili pencereyi seçmen önerilir.</p>

    <h3>3. Amaçlar ve hukuki sebepler</h3>
    <ul>
      <li><b>Ekran görüntüsünün onayladığın izleyicilere gerçek zamanlı aktarılması:</b> açık rızan (KVKK md. 5/1; ekranda özel nitelikli veri bulunabilmesi ihtimaline karşı md. 6/2).</li>
      <li><b>Bağlantının kurulması ve talep ettiğin hizmetin sunulması:</b> sözleşmenin kurulması/ifası (md. 5/2-c).</li>
      <li><b>Oturum güvenliği</b> (PIN, tek tek izleyici onayı, hatalı deneme sınırı, kötüye kullanımın önlenmesi): meşru menfaat (md. 5/2-f).</li>
      <li><b>Rıza ve bilgilendirme kayıtlarının saklanması:</b> bir hakkın tesisi, kullanılması veya korunması (md. 5/2-e).</li>
    </ul>

    <h3>4. Toplama yöntemi</h3>
    <p>Veriler, remote.ortakofis.org üzerinde tarayıcın aracılığıyla elektronik ortamda, yalnızca senin başlattığın işlem sırasında toplanır.</p>

    <h3>5. Kimlere aktarılır?</h3>
    <ul>
      <li><b>İzleyiciler:</b> ekran görüntün yalnızca <b>senin tek tek onay verdiğin</b> kişilere, mümkün olduğunda doğrudan (eşler arası, şifreli) bağlantıyla iletilir.</li>
      <li><b>Altyapı sağlayıcısı:</b> sayfa barındırma, oturum eşleştirme (sinyalleşme) ve ağ geçişi hizmetleri Cloudflare, Inc. tarafından sağlanır; sunucular yurt dışında bulunabilir. Bu aktarım KVKK md. 9 kapsamında öngörülen uygun güvencelerle yapılır. Doğrudan bağlantı kurulamadığında görüntü, uçtan uca şifreli olarak Cloudflare ağ geçişi sunucusundan geçebilir; içeriği Teknodoz tarafından görülemez ve saklanmaz.</li>
    </ul>

    <h3>6. Saklama süreleri</h3>
    <ul>
      <li>Ekran görüntüsü: <b>hiçbir şekilde kaydedilmez veya saklanmaz.</b></li>
      <li>Oturum verileri (kod, PIN özeti, izleyici adları): paylaşım durdurulduğunda veya bağlantı koptuğunda, en geç ${TTL_HOURS} saat sonra <b>otomatik silinir</b>.</li>
      <li>Rıza ve bilgilendirme kayıtları: ${RETENTION_YEARS} yıl saklanır, ardından otomatik olarak imha edilir.</li>
    </ul>

    <h3>7. Rızanı geri alma</h3>
    <p>Açık rızanı dilediğin an <b>"Paylaşımı durdur"</b> düğmesiyle, tarayıcının paylaşımı durdur çubuğuyla veya sayfayı kapatarak geri alabilirsin. Bu durumda aktarım hemen sona erer ve oturum verileri silinir. Ayrıca bir izleyiciyi istediğin an <b>"Çıkar"</b> ile oturumdan atabilirsin.</p>

    <h3>8. Haklarınız (KVKK md. 11)</h3>
    <p>Kişisel verilerinin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, işlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme, yurt içinde/yurt dışında aktarıldığı üçüncü kişileri bilme, eksik veya yanlış işlenmişse düzeltilmesini, KVKK md. 7 çerçevesinde silinmesini veya yok edilmesini isteme, bu işlemlerin aktarıldığı üçüncü kişilere bildirilmesini isteme, münhasıran otomatik sistemlerle analiz edilmesi sonucu aleyhine bir sonuç çıkmasına itiraz etme ve kanuna aykırı işleme nedeniyle zarara uğraman hâlinde zararın giderilmesini talep etme haklarına sahipsin. Başvurularını ${applyTo} iletebilirsin; en geç 30 gün içinde ücretsiz yanıtlanır.</p>

    <h3>9. İzleyicinin yükümlülükleri</h3>
    <p>İzleyiciler, bağlanmadan önce görüntüleri kaydetmeyeceklerini, ekran görüntüsü almayacaklarını ve gördükleri kişisel verileri yalnızca destek amacıyla kullanıp gizli tutacaklarını taahhüt eder. Teknik olarak tarayıcılar izleyicinin kendi cihazında ekran görüntüsü almasını engelleyemez; bu nedenle kodu yalnızca güvendiğin kişilerle paylaş.</p>
  </div>
</main>`;
}
