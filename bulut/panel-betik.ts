/** Panelin tarayıcıda çalışan betiği. Gelen veri yalnız textContent ve SVG sayısı olur; HTML hiç kurulmaz. */
export const script = String.raw`
'use strict';
const el = id => document.getElementById(id);
const sayi = (n,kesir=0) => n.toLocaleString('tr-TR',{maximumFractionDigits:kesir});
const yuzde = (n,toplam) => toplam ? '%'+sayi(100*n/toplam) : '—';
const saniye = ms => sayi(ms/1000,1)+' sn';
const gunAdi = (s,uzun) => new Date(s+'T12:00:00Z').toLocaleDateString('tr-TR',{day:'numeric',month:uzun?'long':'short',weekday:uzun?'long':undefined,timeZone:'UTC'});
const ADLAR = {hikaye:'Hikâye',duello:'Düello',turnuva:'Turnuva',birlikte:'Birlikte',hafta:'Haftanın koruyucusu',takim:'Takım',masaustu:'Bilgisayar',tablet:'Tablet',
  telefon:'Telefon',diger:'Bilinmiyor',XX:'Bilinmiyor',low:'Düşük',mid:'Orta',high:'Yüksek',ultra:'Ultra'};
const ad = s => Object.hasOwn(ADLAR,s) ? ADLAR[s] : s;
const ulkeler = new Intl.DisplayNames('tr',{type:'region'});
const ulke = s => /^[A-Z]{2}$/.test(s) && s!=='XX' ? ulkeler.of(s) : 'Bilinmiyor';
const BOLUMLER = JSON.parse(el('bolumler').textContent), YERLER = JSON.parse(el('yerler').textContent), ISIM = JSON.parse(el('adlar').textContent);
const yer = s => YERLER[s] ?? 'Dövüş alanı', adi = (tur,s) => Object.hasOwn(ISIM[tur],s) ? ISIM[tur][s] : s;
const sure = sn => sn<60 ? sayi(sn)+' sn' : sayi(sn/60,1)+' dk';
/** Satırları anahtara göre toplar: [anahtar, toplam] büyükten küçüğe. */
const topla = (liste,anahtar,deger=o=>o.n) => { const m = new Map(); for (const o of liste) m.set(anahtar(o),(m.get(anahtar(o))??0)+deger(o)); return [...m].sort((a,b)=>b[1]-a[1]); };
const ortala = (liste,alan) => { const n = liste.reduce((t,o)=>t+o.n,0); return n ? liste.reduce((t,o)=>t+o[alan]*o.n,0)/n : null; };

function ekle(ust,etiket,yazi,sinif) {
  const n = document.createElement(etiket);
  if (yazi !== undefined) n.textContent = yazi;
  if (sinif) n.className = sinif;
  ust.append(n); return n;
}
function ciz(ust,etiket,olculer,yazi) {
  const n = document.createElementNS('http://www.w3.org/2000/svg',etiket);
  for (const [k,v] of Object.entries(olculer)) n.setAttribute(k,v);
  if (yazi !== undefined) n.textContent = yazi;
  ust.append(n); return n;
}
function kisim(ust,baslik,not) {
  const k = ekle(ust,'section',undefined,'kisim');
  ekle(k,'h2',baslik); if (not) ekle(k,'p',not,'not'); return k;
}
const bos = (ust,yazi='Bu dönemde veri yok.') => ekle(ust,'p',yazi,'not');
function resim(ust,yol) {
  const c = ekle(ust,'div',undefined,'cerceve'), i = ekle(c,'img');
  i.alt = ''; i.loading = 'lazy'; i.decoding = 'async'; i.src = yol;
}
function sayilar(ust,ogeler) {
  const d = ekle(ust,'dl',undefined,'sayilar');
  for (const [etiket,deger,not] of ogeler) {
    const k = ekle(d,'div'); ekle(k,'dt',etiket); ekle(k,'dd',deger); if (not) ekle(k,'p',not);
  }
}
/** ogeler: [ad, sayı, küçük not?]. Çubuk en büyüğe (ya da verilen tepeye) göre uzar. */
function cubuklar(ust,ogeler,tepe,pay=true) {
  if (!ogeler.length) return bos(ust);
  const l = ekle(ust,'ul',undefined,'cubuklar'), toplam = ogeler.reduce((t,o)=>t+o[1],0);
  tepe ??= Math.max(1,...ogeler.map(o=>o[1]));
  for (const [isim,n,not] of ogeler) {
    const s = ekle(l,'li'); ekle(s,'span',isim);
    const g = ciz(s,'svg',{'aria-hidden':true});
    // Sol köşeler kesilir: çubuğun yalnız ucu yuvarlaktır.
    if (n) ciz(g,'rect',{x:-4,height:12,rx:4}).style.width = 'calc('+100*n/tepe+'% + 4px)';
    const b = ekle(s,'b',sayi(n)), k = not ?? (pay ? yuzde(n,toplam) : ''); if (k) ekle(b,'small',k);
  }
}
function tablo(ust,isim,sutunlar,satirlar) {
  const k = ekle(ust,'div',undefined,'kap'); k.tabIndex = 0; k.setAttribute('role','region'); k.setAttribute('aria-label',isim);
  const t = ekle(k,'table'), bas = ekle(ekle(t,'thead'),'tr'), govde = ekle(t,'tbody');
  sutunlar.forEach((s,i) => { ekle(bas,'th',s,i?'sag':'').scope = 'col'; });
  for (const satir of satirlar) {
    const r = ekle(govde,'tr');
    satir.forEach((h,i) => { const c = ekle(r,i?'td':'th',h,i?'sag':''); if (!i) c.scope = 'row'; });
  }
}
/** 1, 2, 5 katları: eksende yalnız yuvarlak sayı durur. */
function yuvarla(n) {
  const on = 10**Math.floor(Math.log10(Math.max(1,n)));
  return Math.max(1,[1,2,5,10].find(k=>k*on>=n)*on);
}
function gunler(ust,liste) {
  const kutu = ekle(ust,'div',undefined,'grafik'), svg = ciz(kutu,'svg',{role:'group','aria-label':'Günlük oyuncu sayısı'});
  const ipucu = ekle(kutu,'div',undefined,'ipucu'); ipucu.hidden = true;
  const enCok = Math.max(...liste.map(g=>g[1])), adim = yuvarla(enCok/4), tepe = Math.max(adim,Math.ceil(enCok/adim)*adim);
  const yeniden = () => {
    const W = svg.clientWidth, H = svg.clientHeight, sol = 34, alt = H-28, ust = 22;
    if (!W) return;
    svg.replaceChildren(); ipucu.hidden = true;
    const y = n => alt-(alt-ust)*n/tepe, dilim = (W-sol)/liste.length, en = Math.min(24,dilim*.62);
    for (let n=0;n<=tepe;n+=adim) {
      ciz(svg,'line',{x1:sol,x2:W,y1:y(n),y2:y(n)}); ciz(svg,'text',{x:sol-10,y:y(n)+4,'text-anchor':'end'},sayi(n));
    }
    const seyrek = Math.ceil(64/dilim), zirve = liste.findIndex(g=>g[1]===enCok), son = liste.length-1;
    liste.forEach(([gun,n],i) => {
      const x = sol+dilim*(i+.5), r = Math.min(4,alt-y(n)), bugun = i===son;
      const g = ciz(svg,'g',{class:'sutun'+(bugun?' suren':''),tabindex:0,role:'img','aria-label':gunAdi(gun,true)+': '+sayi(n)+' oyuncu'});
      ciz(g,'rect',{x:sol+dilim*i,y:0,width:dilim,height:alt,fill:'transparent'});
      if (n) ciz(g,'path',{d:'M'+(x-en/2)+' '+alt+'V'+(y(n)+r)+'q0 '+-r+' '+r+' '+-r+'h'+(en-2*r)+'q'+r+' 0 '+r+' '+r+'V'+alt+'z'});
      if (n && (i===zirve || bugun)) ciz(g,'text',{x,y:y(n)-8,'text-anchor':'middle',class:'deger'},sayi(n));
      if ((son-i)%seyrek===0) ciz(svg,'text',{x,y:H-6,'text-anchor':'middle'},bugun?'Bugün':gunAdi(gun));
      const goster = () => {
        ipucu.replaceChildren(); ekle(ipucu,'b',sayi(n)+' oyuncu'); ipucu.append(gunAdi(gun,true)+(bugun?', sürüyor':''));
        ipucu.hidden = false; const yari = ipucu.offsetWidth/2;
        ipucu.style.left = Math.min(W-yari,Math.max(yari,x))+'px'; ipucu.style.top = Math.max(58,y(n))+'px';
      };
      const gizle = () => { ipucu.hidden = true; };
      g.addEventListener('pointerenter',goster); g.addEventListener('focus',goster);
      g.addEventListener('pointerleave',gizle); g.addEventListener('blur',gizle);
    });
  };
  bakan.observe(svg); cizimler.set(svg,yeniden);
}
const cizimler = new Map(), bakan = new ResizeObserver(l => { for (const {target} of l) cizimler.get(target)?.(); });

/** Hikâyenin sırayla dizilmiş adımları: kaç kişi tamamladı, kaçı orada kaldı. */
function adimlar(d) {
  const biten = new Map(d.hikaye), kalan = new Map(d.sonAdim);
  return BOLUMLER.flatMap(b => b.adimlar.map((isim,i) => ({bolum:b,isim,id:b.id+'.'+i,n:biten.get(b.id+'.'+i)??0,kalan:kalan.get(b.id+'.'+i)??0})));
}
/** Sayılara bakıp söylenecek şey. Az veride susar: üç kişiden sonuç çıkmaz. */
function gozeCarpan(d) {
  const l = [], yol = adimlar(d).filter(a=>a.n), oran = a => a.kalan/a.n;
  const takilan = yol.slice(0,-1).filter(a=>a.n>=10 && a.kalan>=3).sort((a,b)=>oran(b)-oran(a))[0];
  if (takilan) l.push(takilan.bolum.ad+' bölümünde “'+takilan.isim+'” adımını bitiren '+sayi(takilan.n)+' kişiden '+sayi(takilan.kalan)+' kişi daha ileri gitmedi.');
  if (d.sahne && d.sahne[1]>10000) l.push('En yavaş cihazlarda oyunun açılması '+saniye(d.sahne[1])+' sürüyor.');
  if (d.fps && d.fps[1]<30) l.push('Yoğun anlarda FPS '+sayi(d.fps[1])+' civarına iniyor.');
  const zor = koruyucular(d).filter(b=>b.n>=10 && b.kazandi/b.n<.3).sort((a,b)=>a.kazandi/a.n-b.kazandi/b.n)[0];
  if (zor) l.push(zor.ad+' '+sayi(zor.n)+' denemenin yalnız '+sayi(zor.kazandi)+' tanesinde yenildi.');
  const agir = d.kart.filter(k=>k.p50<40 && k.kare>=20000).sort((a,b)=>b.kare-a.kare)[0];
  if (agir) l.push(agir.kart+' kartlarda '+ad(agir.kalite).toLocaleLowerCase('tr')+' kalite '+sayi(agir.p50)+' FPS veriyor.');
  const tuzak = d.olum.filter(o=>o.bolge!=='arena').sort((a,b)=>b.n-a.n)[0];
  if (tuzak && tuzak.n>=10) l.push(yer(tuzak.bolge)+' içinde aynı noktada '+sayi(tuzak.n)+' ölüm var. Yeri Savaş sekmesindeki haritada.');
  if (d.akis[0]>=20 && d.akis[1]<d.akis[0]*.25) l.push('Siteye gelen '+sayi(d.akis[0])+' kişiden '+sayi(d.akis[1])+' kişi oyunu açtı.');
  if (d.baglam>=3) l.push('Ekran kartı oyunu '+sayi(d.baglam)+' kez yarıda kesti.');
  if (d.hata.length) l.push('En sık hata '+d.hata[0][0]+': '+sayi(d.hata[0][1])+' kez.');
  if (d.onceki>=10 && d.tekil<d.onceki*.8) l.push('Oyuncu sayısı önceki döneme göre '+yuzde(d.onceki-d.tekil,d.onceki)+' azaldı.');
  return l.slice(0,5);
}
function koruyucular(d) {
  return Object.entries(ISIM.boss).map(([id,b]) => {
    const l = d.boss.filter(o=>o.kim===id), say = s => l.filter(o=>o.sonuc===s), n = l.reduce((t,o)=>t+o.n,0), adet = s => say(s).reduce((t,o)=>t+o.n,0);
    return {...b,n,kazandi:adet('kazandi'),oldu:adet('oldu'),birakti:adet('birakti'),sure:ortala(say('kazandi'),'sure'),can:ortala(say('oldu'),'can')};
  });
}
/** Oyunun haritası üstünde ölümler. Hücre 32 metre, dünya 60 × 60 hücre. */
function harita(ust,liste) {
  const kutu = ekle(ust,'div',undefined,'harita'), i = ekle(kutu,'img'); i.src = '/site/kagit/harita.avif'; i.alt = ''; i.width = i.height = 1000; i.loading = 'lazy';
  const svg = ciz(kutu,'svg',{viewBox:'0 0 60 60',role:'group','aria-label':'Ölüm yerleri'}), ipucu = ekle(kutu,'div',undefined,'ipucu'); ipucu.hidden = true;
  const yerler = new Map();
  for (const o of liste) { const a = o.x+' '+o.z, y = yerler.get(a) ?? {...o,n:0,neden:[]}; y.n += o.n; y.neden.push(o); yerler.set(a,y); }
  const sirali = [...yerler.values()].sort((a,b)=>b.n-a.n), tepe = sirali[0]?.n ?? 1;
  for (const y of sirali) {
    const x = y.x+30.5, z = y.z+30.5, r = .4+1.3*Math.sqrt(y.n/tepe), en = topla(y.neden,o=>adi('neden',o.neden))[0][0];
    const g = ciz(svg,'g',{tabindex:sirali.indexOf(y)<12?0:-1,role:'img','aria-label':yer(y.bolge)+': '+sayi(y.n)+' ölüm, en çok '+en});
    ciz(g,'circle',{cx:x,cy:z,r:Math.max(r,1.2),fill:'transparent',class:'alan'}); ciz(g,'circle',{cx:x,cy:z,r});
    const goster = () => {
      ipucu.replaceChildren(); ekle(ipucu,'b',sayi(y.n)+' ölüm'); ipucu.append(yer(y.bolge)+', en çok: '+en); ipucu.hidden = false;
      const W = kutu.clientWidth, yari = ipucu.offsetWidth/2; ipucu.style.left = Math.min(W-yari,Math.max(yari,x/60*W))+'px'; ipucu.style.top = Math.max(62,(z-r)/60*W)+'px';
    }, gizle = () => { ipucu.hidden = true; };
    g.addEventListener('pointerenter',goster); g.addEventListener('focus',goster); g.addEventListener('pointerleave',gizle); g.addEventListener('blur',gizle);
  }
}
function uyarilar(ust,liste) {
  const l = ekle(ust,'ul',undefined,'uyari');
  const satir = (yazi,iyi) => {
    const s = ekle(l,'li',undefined,iyi?'iyi':''), g = ciz(s,'svg',{viewBox:'0 0 22 22',width:22,height:22,'aria-hidden':true});
    ciz(g,'path',{d:iyi?'M4 12l5 5L18 6':'M11 3L20 19H2zM11 9v4M11 16v.1'}); ekle(s,'span',yazi);
  };
  if (liste.length) liste.forEach(y=>satir(y,false)); else satir('Dikkat isteyen bir şey görünmüyor.',true);
}
const EKRANLAR = {title:'Ana menü',play:'Oyun içi',pause:'Mola',settings:'Ayarlar',map:'Harita',gear:'Çanta',mastery:'Ustalık',photo:'Fotoğraf',poster:'Afiş',duel:'Düello dövüşü','duel-end':'Düello sonucu',birlikte:'Birlikte dövüşü','birlikte-son':'Birlikte sonucu'};
const MODLAR = [['hikaye','/site/anime/oyun-ucus-kucuk.avif'],['duello','/site/anime/duello-hava-kucuk.avif'],['birlikte','/site/anime/boss-geyik-kucuk.avif'],['takim','/site/klip/takim.avif'],['hafta','/site/anime/boss-ejder-kucuk.avif']];

/** Haftalık liste herkese açık uçtan gelir; gizleme panel oturumuyla gider. */
async function haftalik(k) {
  let l; try { const r = await fetch('/hat/hafta',{cache:'no-store'}); if (!r.ok) throw Error(r.status); l = await r.json(); } catch { return void bos(k,'Liste alınamadı.'); }
  if (!l.top.length) return void bos(k,'Bu hafta henüz bitiren yok.');
  const zaman = ms => Math.floor(ms/60000)+':'+(ms/1000%60).toFixed(2).padStart(5,'0').replace('.',',');
  const kap = ekle(k,'div',undefined,'kap'); kap.tabIndex = 0; kap.setAttribute('role','region'); kap.setAttribute('aria-label','Haftanın koruyucusu');
  const t = ekle(kap,'table'), bas = ekle(ekle(t,'thead'),'tr'), govde = ekle(t,'tbody');
  ['Oyuncu','Süre','Listede'].forEach((s,i)=>{ ekle(bas,'th',s,i?'sag':'').scope = 'col'; });
  l.top.forEach((o,i) => {
    const r = ekle(govde,'tr'); ekle(r,'th',(i+1)+'. '+o.name).scope = 'row'; ekle(r,'td',zaman(o.ms),'sag');
    const b = ekle(ekle(r,'td',undefined,'sag'),'button','Gizle','ek'); b.type = 'button'; b.setAttribute('aria-label',o.name+' adlı süreyi gizle'); let gizli = false;
    b.onclick = async () => {
      b.disabled = true;
      try {
        const y = await fetch('/hat/panel/hafta',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:o.id,gizli:!gizli})}); if (!y.ok) throw Error(y.status);
        gizli = !gizli; r.style.opacity = gizli ? .5 : ''; b.textContent = gizli ? 'Geri al' : 'Gizle'; b.setAttribute('aria-label',o.name+(gizli?' adlı süreyi geri al':' adlı süreyi gizle'));
      } catch { el('durum').textContent = 'Kaydedilemedi. Tekrar dene.'; }
      b.disabled = false; b.focus();
    };
  });
}
const sayfalar = {
  genel(k,d) {
    const fark = d.tekil-d.onceki, ust = ekle(k,'div',undefined,'iki kisim'), sol = ekle(ust,'section'), sag = ekle(ust,'section');
    ekle(sol,'h2',sayi(d.tekil)+' farklı oyuncu');
    ekle(sol,'p',d.onceki ? 'Önceki dönemde '+sayi(d.onceki)+' kişiydi, '+(fark ? yuzde(Math.abs(fark),d.onceki)+(fark>0?' arttı.':' azaldı.') : 'değişmedi.') : 'Karşılaştırılacak önceki dönem yok.','not');
    if (d.gunler.length>1) {
      gunler(sol,d.gunler);
      const t = ekle(sol,'details'); ekle(t,'summary','Günleri tablo olarak göster');
      tablo(t,'Günlük oyuncu',['Gün','Oyuncu'],d.gunler.map(([g,n])=>[gunAdi(g,true),sayi(n)]).reverse());
    } else bos(sol,'Günlük çizim için 7 ya da 30 günü seç.');
    ekle(sag,'h2','Göze çarpanlar'); ekle(sag,'p','Seçili dönemin sayılarından çıkarıldı.','not'); uyarilar(sag,gozeCarpan(d));
    const s = ekle(k,'section',undefined,'kisim');
    sayilar(s,[['Bugün',sayi(d.bugun),'farklı oyuncu'],['Son 7 gün',sayi(d.hafta),'farklı oyuncu'],['Son 30 gün',sayi(d.ay),'farklı oyuncu'],
      ['Oturum süresi',d.ortalama==null?'—':sayi(d.ortalama/60,1)+' dk','ortalama']]);
    const m = kisim(k,'Ne oynuyorlar'), izgara = ekle(m,'div',undefined,'modlar dort'), say = new Map(d.mod), toplam = d.mod.reduce((t,o)=>t+o[1],0);
    for (const [mod,yol] of MODLAR) {
      const a = ekle(izgara,'article'); resim(a,yol); ekle(a,'h3',ad(mod));
      const p = ekle(a,'p'); ekle(p,'b',sayi(say.get(mod)??0)+' oturum'); p.append(', '+yuzde(say.get(mod)??0,toplam));
    }
    const iki = ekle(k,'div',undefined,'iki es kisim'), a = ekle(iki,'section'), n = ekle(iki,'section');
    ekle(a,'h2','Siteden oyuna'); ekle(a,'p','Bu dönemde her adıma gelen kişi. Yüzde, siteye gelenlere göredir.','not');
    cubuklar(a,['Siteye geldi','Oyunu açtı','Oynamaya başladı','İlk görevi bitirdi'].map((s,i)=>[s,d.akis[i],i?yuzde(d.akis[i],d.akis[0]):'']),d.akis[0]||undefined);
    ekle(n,'h2','Nereden geldiler'); ekle(n,'p','Kişi sayısı, en çok 12 kaynak','not');
    cubuklar(n,d.kaynak.slice(0,12).map(([s,x])=>[s==='dogrudan'?'Doğrudan':s.startsWith('utm:')?s.slice(4)+' (kampanya)':s,x]));
  },
  oyuncular(k,d) {
    const donus = ([n,t]) => t ? [yuzde(n,t),sayi(t)+' kişiden '+sayi(n)] : ['—','Henüz günü dolan yok'];
    const g = kisim(k,'Geri geliyorlar mı','İlk kez gelenlerden kaçının tam 1 ve tam 7 gün sonra yeniden oynadığı.');
    sayilar(g,[['İlk kez gelen',sayi(d.yeni),yuzde(d.yeni,d.tekil)+' oyuncu'],['Daha önce gelmiş',sayi(d.geri),yuzde(d.geri,d.tekil)+' oyuncu'],['Ertesi gün dönen',...donus(d.d1)],['Bir hafta sonra dönen',...donus(d.d7)]]);
    const b = ekle(k,'div',undefined,'iki es kisim');
    for (const [baslik,liste,cevir] of [['Ülke',d.ulke,ulke],['Cihaz',d.cihaz,ad],['Tarayıcı',d.tarayici,ad],['Görüntü kalitesi',d.kalite,ad]]) {
      const s = ekle(b,'section'); ekle(s,'h2',baslik); ekle(s,'p','Oturum sayısı','not'); cubuklar(s,liste.map(([a,n])=>[cevir(a),n]));
    }
    const c = ekle(k,'div',undefined,'iki es kisim'), g2 = ekle(c,'section'), s2 = ekle(c,'section');
    ekle(g2,'h2','Neyle oynuyorlar'); ekle(g2,'p','Yarım dakikalık oyun dilimi sayısı','not'); cubuklar(g2,d.girdi.map(([a,n])=>[{keys:'Klavye ve fare',touch:'Dokunmatik',pad:'Oyun kolu'}[a]??a,n]));
    ekle(s2,'h2','Değiştirdikleri ayarlar'); ekle(s2,'p','Kaç kez değiştirildiği','not'); cubuklar(s2,d.ayar.slice(0,8).map(([a,n])=>[adi('ayar',a),n]),undefined,false);
  },
  hikaye(k,d) {
    const yol = adimlar(d), tepe = Math.max(1,...yol.map(a=>a.n)), gecen = new Map(d.gorev.map(g=>[g.adim,g.ms/1000]));
    const h = kisim(k,'Hikâyede nereye kadar geldiler','Çubuk, adımı bitiren kişi sayısıdır. Yanında o adımda geçen ortalama süre ve son bitirdiği adım bu olan kişi sayısı yazar.');
    if (!yol.some(a=>a.n)) return void bos(h);
    const gelinmeyen = [];
    for (const b of BOLUMLER) {
      const bunlar = yol.filter(a=>a.bolum===b); if (!bunlar.some(x=>x.n)) { gelinmeyen.push(b.ad); continue; }
      const a = ekle(h,'article',undefined,'bolum'); resim(a,b.resim); const s = ekle(a,'div'); ekle(s,'h3',b.ad);
      cubuklar(s,bunlar.map(x=>[x.isim,x.n,[gecen.has(x.id)&&sure(gecen.get(x.id)),x.kalan&&sayi(x.kalan)+' kaldı'].filter(Boolean).join(', ')]),tepe,false);
    }
    if (gelinmeyen.length) bos(h,'Bu dönemde kimsenin adım bitirmediği bölümler: '+gelinmeyen.join(', ')+'.');
    if (!d.film.length) return;
    const f = kisim(k,'Filmler','Ara filmleri sonuna kadar izleyenler ve geçenler.'), say = (id,s) => d.film.filter(o=>o.film===id&&o.sonuc===s).reduce((t,o)=>t+o.n,0);
    tablo(f,'Filmler',['Film','İzledi','Geçti','İzleme oranı'],Object.keys(ISIM.film).map(id=>[id,say(id,'izledi'),say(id,'atladi')]).filter(o=>o[1]+o[2]).map(([id,a,b])=>[adi('film',id),sayi(a),sayi(b),yuzde(a,a+b)]));
  },
  maclar(k,d) {
    haftalik(kisim(k,'Haftanın koruyucusu','Bu haftanın ilk 50’si. Gizlediğin süre listeden hemen düşer.'));
    const satirlar = new Map();
    for (const [isim,n] of d.mac) {
      const [mod,kim,durum] = isim.split(' · '), anahtar = ad(mod)+(mod==='hafta'?'':kim==='robot'?', robotla':', gerçek oyuncuyla');
      const s = satirlar.get(anahtar) ?? [0,0]; s[durum==='bitti'?1:0] += n; satirlar.set(anahtar,s);
    }
    const m = kisim(k,'Maçlar','Başlayan ve sonuna kadar oynanan maçlar.');
    if (!satirlar.size) return void bos(m);
    tablo(m,'Maçlar',['Tür','Başlayan','Biten','Yarıda kalan'],[...satirlar].map(([a,[b,c]])=>[a,sayi(b),sayi(c),b>=c?yuzde(b-c,b):'—']));
    const canli = d.karsilasma.filter(o=>o.yol!=='robot'), teke = canli.filter(o=>o.mod!=='birlikte'), adet = l => l.reduce((t,o)=>t+o.n,0);
    if (!canli.length) return;
    const b = kisim(k,'Gerçek oyuncularla','Maça katılan her oyuncu ayrı sayılır.');
    sayilar(b,[['Rakip bekleme',sure(ortala(canli,'bekleme')),'ortalama'],['Maç süresi',sure(ortala(canli,'sure')),'ortalama'],['Yarıda bırakma',yuzde(adet(canli.filter(o=>o.sonuc==='birakti')),adet(canli)),'katılanların']]);
    const c = ekle(k,'div',undefined,'iki es kisim'), s = ekle(c,'section'), g = ekle(c,'section');
    ekle(s,'h2','Düelloda silahlar'); ekle(s,'p','Kazanma oranı %50’den uzaklaşan silah dengesizdir.','not');
    if (teke.length) tablo(s,'Düelloda silahlar',['Silah','Biten maç','Kazanma'],Object.keys(ISIM.silah).map(w=>[w,adet(teke.filter(o=>o.silah===w&&o.sonuc==='kazandi')),adet(teke.filter(o=>o.silah===w&&o.sonuc==='kaybetti'))]).map(([w,a,x])=>[adi('silah',w),sayi(a+x),yuzde(a,a+x)])); else bos(s);
    ekle(g,'h2','Bağlantı gecikmesi'); ekle(g,'p','Milisaniye. 100’ün altı iyi, 200’ün üstü hissedilir.','not');
    const dilim = new Map(topla(canli,o=>o.gecikme)); cubuklar(g,['0-49','50-99','100-199','200+','yok'].filter(x=>dilim.has(x)).map(x=>[x==='yok'?'Ölçülemedi':x,dilim.get(x)]));
  },
  savas(k,d) {
    const dis = d.olum.filter(o=>o.bolge!=='arena'), ust = ekle(k,'div',undefined,'iki kisim'), sol = ekle(ust,'section'), sag = ekle(ust,'section');
    ekle(sol,'h2','Nerede ölüyorlar'); ekle(sol,'p','Daire büyüdükçe o noktadaki ölüm artar.','not'); harita(sol,dis);
    ekle(sag,'h2','Bölgeye göre'); cubuklar(sag,topla(d.olum,o=>yer(o.bolge)));
    const n = ekle(sag,'h2','Neden öldüler'); n.className = 'ara'; cubuklar(sag,topla(d.olum,o=>adi('neden',o.neden)));
    const b = kisim(k,'Koruyucular','Hikâyede ve birlikte modunda verilen dövüşler.'), izgara = ekle(b,'div',undefined,'modlar');
    for (const g of koruyucular(d)) {
      const a = ekle(izgara,'article'); resim(a,g.resim); ekle(a,'h3',g.ad); const p = ekle(a,'p');
      if (!g.n) { p.textContent = 'Bu dönemde dövüşen yok.'; continue; }
      ekle(p,'b',yuzde(g.kazandi,g.n)+' yenildi'); p.append(', '+sayi(g.n)+' deneme');
      ekle(a,'p',[g.sure!=null&&'Yenmek '+sure(g.sure)+' sürüyor.',g.can!=null&&'Ölenler düştüğünde koruyucunun ortalama %'+sayi(g.can)+' canı kalıyor.',g.birakti&&sayi(g.birakti)+' kişi dövüşten çıktı.'].filter(Boolean).join(' '),'not');
    }
    const c = ekle(k,'div',undefined,'iki es kisim'), s = ekle(c,'section'), y = ekle(c,'section');
    ekle(s,'h2','Silahlar'); ekle(s,'p','Kullanım sayısı','not'); cubuklar(s,d.silah.map(([a,x])=>[adi('silah',a),x]));
    const u = ekle(s,'h2','Element ustalığı'); u.className = 'ara'; ekle(s,'p','Oyuncuların ulaştığı en yüksek basamaklar','not');
    if (d.ustalik.length) tablo(s,'Element ustalığı',['Element','1','2','3','4','5'],['fire','frost','wind','storm'].map(e=>[adi('neden',e),...[1,2,3,4,5].map(i=>sayi(d.ustalik.filter(o=>o.element===e&&o.basamak===i).reduce((t,o)=>t+o.n,0)))])); else bos(s);
    ekle(y,'h2','En çok kullanılan büyüler'); ekle(y,'p','Kullanım sayısı','not'); cubuklar(y,d.buyu.slice(0,14).map(([a,x])=>[adi('buyu',a),x]));
  },
  hiz(k,d) {
    const h = kisim(k,'Oyun ne kadar hızlı','İlk sayı ortadaki oyuncunun gördüğü, altındaki en yavaş yüzde beşin gördüğüdür.');
    sayilar(h,[['Menünün gelmesi',d.menu?saniye(d.menu[0]):'—',d.menu?'en yavaşlarda '+saniye(d.menu[1]):''],
      ['Oyunun açılması',d.sahne?saniye(d.sahne[0]):'—',d.sahne?'en yavaşlarda '+saniye(d.sahne[1]):''],
      ['FPS',d.fps?sayi(d.fps[0]):'—',d.fps?'yoğun anlarda '+sayi(d.fps[1]):''],['Ekran kartı koptu',sayi(d.baglam),'kez']]);
    const [asama] = d.asama;
    if (asama) { const a = kisim(k,'Açılış nerede geçiyor','Ortalama süre, milisaniye.'); cubuklar(a,[['Kodun gelmesi',asama.kod],['Menünün çizilmesi',asama.menu],['Dünyanın kurulması',asama.sahne]].map(([s,n])=>[s,Math.round(n)])); }
    const kt = kisim(k,'Ekran kartları','Uyarlanan: oyunun akıcı kalmak için çözünürlüğü kıstığı karelerin payı.');
    if (d.kart.length) tablo(kt,'Ekran kartları',['Kart','Kalite','FPS','Yoğun anda','Uyarlanan'],d.kart.map(o=>[o.kart==='diger'?'Bilinmiyor':o.kart,ad(o.kalite),sayi(o.p50),sayi(o.p5),yuzde(o.uyarlanan,o.kare)])); else bos(kt);
    const c = ekle(k,'div',undefined,'iki es kisim'), t = ekle(c,'section'), z = ekle(c,'section');
    ekle(t,'h2','Takılmalar'); ekle(t,'p','Saniyenin onda birinden uzun donmalar. Çeyrek saniyeyi aşanlar “uzun” sayılır.','not'); cubuklar(t,d.takilma.map(o=>[yer(o.bolge),o.yuz,o.uzun?sayi(o.uzun)+' uzun':'']),undefined,false);
    ekle(z,'h2','Nerede çıkıyorlar'); ekle(z,'p','Oyundan ayrılırken açık olan ekran','not'); cubuklar(z,topla(d.ayrilis.map(([a,n])=>({a,n})),o=>EKRANLAR[o.a]??(o.a.startsWith('duel')?'Düello odası':o.a.startsWith('birlikte')?'Birlikte odası':'Öteki')));
    const e = kisim(k,'Hatalar','En sık 20 hata, türü ve dosyadaki satırıyla.');
    if (d.hata.length) tablo(e,'Hatalar',['Hata','Kaç kez'],d.hata.map(([a,n])=>[a,sayi(n)])); else bos(e,'Bu dönemde hata yok.');
  },
};

const TURLER = {goruntu:'Görüntü sorunu',takilma:'Takılma',ceviri:'Çeviri',oneri:'Öneri',oteki:'Başka bir şey',sikayet:'Şikâyet',hata:'Hata',begendim:'Beğendim'};
const DURUMLAR = [['yeni','Yeni'],['bakılıyor','Bakılıyor'],['bitti','Bitti']];
async function mesajAl(durum,once) {
  const q = new URLSearchParams(); if (durum) q.set('durum',durum); if (once) q.set('once',once);
  const r = await fetch('/hat/panel/bildirimler?'+q,{cache:'no-store'}); if (!r.ok) throw Error(r.status); return r.json();
}
async function mesajSayisi() {
  const s = el('s-mesajlar'); s.querySelector('i')?.remove();
  try { const {satirlar,once} = await mesajAl('yeni'); s.querySelector('i')?.remove(); if (satirlar.length) ekle(s,'i',satirlar.length+(once?'+':'')).title = 'yeni mesaj'; gorunsun(document.querySelector('[role=tab][aria-selected=true]')); }
  catch { /* Sayı süstür; hata Mesajlar sekmesinde söylenir. */ }
}
function mesaj(liste,m) {
  const a = ekle(liste,'article',undefined,'mesaj'), sol = ekle(a,'div'), y = m.yer;
  ekle(sol,'h3',TURLER[m.tur] ?? m.tur);
  ekle(sol,'p',new Date(m.an).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+(m.kaynak==='oyun'?', oyundan':', siteden')+(m.ad?', '+m.ad:''),'not');
  ekle(sol,'p',m.metin,'yazi');
  if (m.eposta) { const e = ekle(sol,'a',m.eposta+' adresine yanıt yaz','ek'); e.href = 'mailto:'+encodeURIComponent(m.eposta); }
  if (y) {
    const b = BOLUMLER.find(b=>b.id===y.adim?.split('.')[0]);
    ekle(sol,'p',[yer(y.bolge),'x '+sayi(y.x)+', y '+sayi(y.y)+', z '+sayi(y.z),ad(y.mod),b&&b.ad,ad(y.kalite)+' kalite',sayi(y.fps)+' FPS',y.tarayici,y.kart,'sürüm '+y.surum].filter(Boolean).join(' · '),'not');
  }
  const d = ekle(sol,'div',undefined,'durumlar'); d.setAttribute('role','group'); d.setAttribute('aria-label','Mesajın durumu');
  const dugmeler = DURUMLAR.map(([deger,isim]) => {
    const b = ekle(d,'button',isim); b.type = 'button'; b.setAttribute('aria-pressed',m.durum===deger);
    b.onclick = async () => {
      if (m.durum===deger) return;
      dugmeler.forEach(x=>{x.disabled=true;});
      try {
        const r = await fetch('/hat/panel/bildirim/'+m.id,{method:'POST',body:JSON.stringify({durum:deger})}); if (!r.ok) throw Error(r.status);
        m.durum = deger; dugmeler.forEach((x,i)=>x.setAttribute('aria-pressed',DURUMLAR[i][0]===deger)); mesajSayisi();
      } catch { el('durum').textContent = 'Durum kaydedilemedi. Tekrar dene.'; }
      dugmeler.forEach(x=>{x.disabled=false;}); b.focus();
    };
    return b;
  });
  if (m.resim) {
    const g = ekle(a,'a'); g.href = '/hat/panel/resim/'+m.resim; g.target = '_blank'; g.rel = 'noopener'; g.setAttribute('aria-label','Ekran görüntüsünü büyük aç'); resim(g,g.href);
  }
}
let suzgec = '';
async function mesajlar() {
  const k = el('mesajlar'); k.replaceChildren();
  const s = kisim(k,'Oyunculardan gelenler','Oyundaki “Sorun bildir” düğmesinden ve sitedeki geri bildirim sayfasından.');
  const suz = ekle(s,'div',undefined,'suz'), liste = ekle(s,'div'); suz.setAttribute('role','group'); suz.setAttribute('aria-label','Duruma göre süz');
  for (const [deger,isim] of [['','Hepsi'],...DURUMLAR]) {
    const b = ekle(suz,'button',isim); b.type = 'button'; b.setAttribute('aria-pressed',suzgec===deger);
    b.onclick = async () => { suzgec = deger; await mesajlar(); el('mesajlar').querySelector('.suz [aria-pressed=true]')?.focus(); };
  }
  const devam = async once => {
    const bu = suzgec;
    try {
      const {satirlar,once:sonraki} = await mesajAl(suzgec,once); if (bu!==suzgec || !liste.isConnected) return;
      satirlar.forEach(m=>mesaj(liste,m)); if (!liste.firstChild) bos(liste,'Burada mesaj yok.');
      if (sonraki) { const b = ekle(s,'button','Daha eskileri göster','ek'); b.type = 'button'; b.onclick = () => { b.remove(); devam(sonraki); }; }
    } catch { bos(liste,'Mesajlar alınamadı. Yenile düğmesiyle tekrar dene.'); }
  };
  await devam();
}
function goster(d) {
  bakan.disconnect(); cizimler.clear();
  el('canli').textContent = sayi(d.canli);
  for (const [id,yap] of Object.entries(sayfalar)) { const k = el(id); k.replaceChildren(); yap(k,d); }
}

const sekmeler = [...document.querySelectorAll('[role=tab]')];
/** Yalnız sekme sırası kayar, sayfa yerinde kalır. */
const gorunsun = s => { const k = s.parentElement; k.scrollLeft = Math.max(Math.min(k.scrollLeft,s.offsetLeft-k.offsetLeft),s.offsetLeft-k.offsetLeft+s.offsetWidth-k.clientWidth); };
function sec(sekme,odak) {
  for (const s of sekmeler) {
    const acik = s===sekme; s.setAttribute('aria-selected',acik); s.tabIndex = acik?0:-1; el(s.id.slice(2)).hidden = !acik;
  }
  if (odak) sekme.focus();
  gorunsun(sekme); history.replaceState(null,'','#/'+sekme.id.slice(2)); // Eğik çizgi: tarayıcı aynı adlı yaprağa kaydırmasın.
}
sekmeler.forEach((s,i) => {
  s.onclick = () => sec(s);
  s.onkeydown = e => {
    const n = sekmeler.length, j = {ArrowRight:i+1,ArrowLeft:i-1+n,Home:0,End:n-1}[e.key];
    if (j!==undefined) { e.preventDefault(); sec(sekmeler[j%n],true); }
  };
});
const ilk = sekmeler.find(s=>s.id==='s-'+location.hash.slice(2)); if (ilk) sec(ilk);

let sira = 0;
async function yukle() {
  const bu = ++sira; document.body.classList.add('bekle');
  try {
    const r = await fetch('/hat/panel/veri?gun='+document.querySelector('[name=gun]:checked').value,{cache:'no-store'});
    if (bu!==sira) return;
    el('giris').hidden = r.status!==401; el('pano').hidden = r.status===401;
    if (r.status===401) return false;
    if (!r.ok) throw Error(r.status);
    const d = await r.json(); if (bu!==sira) return;
    goster(d); mesajSayisi(); if (!el('mesajlar').firstChild) mesajlar();
    el('durum').textContent = 'Güncellendi: '+new Date().toLocaleTimeString('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit'});
    return true;
  } catch { if (bu===sira) { el('pano').hidden = false; el('durum').textContent = 'Veri alınamadı. Yenile düğmesiyle tekrar dene.'; } }
  finally { if (bu===sira) document.body.classList.remove('bekle'); }
}
el('form').onsubmit = async e => {
  e.preventDefault(); const govde = el('anahtar').value; el('anahtar').value = ''; el('girisDurum').textContent = 'Bakılıyor…';
  try {
    const r = await fetch('/hat/panel/giris',{method:'POST',body:govde,redirect:'error'});
    if (!r.ok) { el('girisDurum').textContent = r.status===429?'Çok sık denendi. Biraz bekle.':'Anahtar yanlış.'; return; }
    el('girisDurum').textContent = await yukle()===false ? 'Tarayıcı oturumu saklamadı. Çerezlere izin ver.' : '';
  } catch { el('girisDurum').textContent = 'Bağlantı kurulamadı. Tekrar dene.'; }
};
el('donem').onchange = yukle;
el('yenile').onclick = () => { el('mesajlar').replaceChildren(); yukle(); };
yukle();
`;
