/** Panelin görünüşü: sitenin kâğıdı, yazıları ve çizimleri (src/site/site.css ile aynı değerler). */
export const style = `
@font-face{font-family:'Logo';src:url(/ui/yazi/GrenzeGotisch-logo.woff2) format('woff2');font-display:block}
@font-face{font-family:'Faculty Glyphic';src:url(/ui/yazi/FacultyGlyphic.woff2) format('woff2');font-display:swap}
@font-face{font-family:'Hanken Grotesk';src:url(/ui/yazi/HankenGrotesk.woff2) format('woff2');font-weight:400 600;font-display:swap}
:root{color-scheme:light;--kagit:#F6ECD8;--acik:#FBF4E4;--murekkep:#1D2442;--soluk:#4C5169;--cizgi:rgb(29 36 66/.16);--tebesir:#FFF7E6;--altin:#EDB43C;
--mavi:#2C6FA8;--kizil:#C4672B;--baslik:'Faculty Glyphic','Trebuchet MS',sans-serif;--govde:'Hanken Grotesk',system-ui,sans-serif;--kenar:clamp(18px,4.4vw,72px)}
*,*::before,*::after{box-sizing:border-box}[hidden]{display:none!important}
html{background:var(--kagit) url(/site/kagit/kagit.webp);scrollbar-gutter:stable}
body{margin:0;min-height:100vh;color:var(--murekkep);font:400 16px/1.5 var(--govde);-webkit-font-smoothing:antialiased;overflow-x:clip}
h1,h2,h3,p,ul,ol,dl,dd,figure{margin:0;padding:0}ul,ol{list-style:none}img{display:block}a{color:inherit}
h2,h3{font:400 1em/1.1 var(--baslik);letter-spacing:-.018em;text-wrap:balance}
h2{font-size:clamp(25px,2.2vw,32px)}h3{font-size:22px}
button,input{font:inherit;color:inherit}button{background:none;border:0;padding:0;cursor:pointer;text-align:inherit}
:focus-visible{outline:2px solid currentColor;outline-offset:4px}::selection{background:var(--altin)}
.not{color:var(--soluk);font-size:15px;max-width:62ch;text-wrap:pretty}
.ana{display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:0 28px;border-radius:3px;background:var(--altin);color:#1A1408;font-weight:600}
.ana:hover{background:#FFCB5C}.ana:active{background:#DDA22B}
.ek{min-height:44px;font-weight:600;text-decoration:underline 1px;text-underline-offset:5px}.ek:hover{text-decoration-thickness:2px}

/* Üstteki tarla: canlı sayı gökyüzünde durur. */
.tepe{position:relative;isolation:isolate;height:clamp(250px,34vh,360px);color:var(--tebesir);background:#131A3A;overflow:hidden}
.tepe>img{position:absolute;z-index:-2;inset:0;width:100%;height:100%;object-fit:cover;object-position:60% 62%}
.tepe::before{content:'';position:absolute;z-index:-1;inset:0;background:linear-gradient(90deg,rgb(12 17 42/.82),rgb(12 17 42/.5) 38%,rgb(12 17 42/0) 70%)}
.tepe::after,.giris::after{content:'';position:absolute;inset:auto 0 -1px;height:18px;background:url(/site/kagit/yirtik.webp) 0 0/auto 18px repeat-x}
.tepe .ic{height:100%;padding:22px var(--kenar) 38px;display:flex;flex-direction:column;justify-content:space-between}
.ad{display:flex;align-items:baseline;gap:16px;font-size:17px;font-weight:500}
.logo{font:500 46px/.8 'Logo',serif}
.canli{display:flex;align-items:flex-end;gap:18px}
.canli b{font:400 clamp(76px,9vw,124px)/.8 var(--baslik);letter-spacing:-.04em}
.canli span{font:400 clamp(20px,1.8vw,26px)/1.15 var(--baslik);max-width:9em}

/* Sekmeler ve dönem tek satırda, sayfa kayınca üstte kalır. */
.cubuk{position:sticky;z-index:5;top:0;display:flex;align-items:center;justify-content:space-between;gap:12px 32px;padding:0 var(--kenar);background:var(--kagit) url(/site/kagit/kagit.webp);border-bottom:1px solid var(--cizgi)}
.sekme{display:flex;gap:clamp(18px,2.2vw,34px);overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}
.sekme button{position:relative;flex:none;min-height:60px;font-weight:500;color:var(--soluk)}
.sekme button:hover,.sekme [aria-selected=true]{color:var(--murekkep)}.sekme :focus-visible{outline-offset:-3px}
.sekme [aria-selected=true]::after{content:'';position:absolute;inset:auto 0 8px;border-bottom:3px solid var(--altin)}
.sekme i{font-style:normal;font-weight:600;margin-left:6px;padding:1px 7px;border-radius:9px;background:var(--altin);color:#1A1408;font-size:13px}
.arac{flex:none;display:flex;align-items:center;gap:18px}
.donem{display:flex;border:0;margin:0;padding:0;min-inline-size:0}
.donem label{position:relative;display:grid;place-items:center;min-height:44px;padding:0 13px;cursor:pointer;color:var(--soluk);font-weight:500}
.donem input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer}
.donem label:hover{color:var(--murekkep)}.donem label:has(:checked){color:var(--tebesir);background:var(--murekkep);border-radius:3px}
.donem label:has(:focus-visible){outline:2px solid var(--murekkep);outline-offset:3px}
#durum{padding:12px var(--kenar) 0;font-size:14px;color:var(--soluk);min-height:33px}

.yaprak{padding:clamp(14px,2vh,26px) var(--kenar) 72px;max-width:1560px;margin:auto;transition:opacity .15s}
.bekle .yaprak{opacity:.45}
.kisim{margin-top:clamp(40px,6vh,64px)}.kisim:first-child{margin-top:10px}
h2+.not{margin-top:9px}h2+.not+*,h2+:not(.not){margin-top:22px}
.iki{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr);gap:40px clamp(32px,4.5vw,80px);align-items:start}
.es{grid-template-columns:repeat(2,minmax(0,1fr))}
.sayilar{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));border-block:1px solid var(--cizgi)}
.sayilar div{padding:18px 20px 18px 0}.sayilar div+div{padding-left:20px;border-left:1px solid var(--cizgi)}
.sayilar dt{color:var(--soluk);font-size:15px}.sayilar dd{font-weight:600;font-size:clamp(28px,2.5vw,38px);line-height:1.2;letter-spacing:-.02em}
.sayilar p{font-size:14px;color:var(--soluk);line-height:1.4}

/* Göze çarpanlar */
.uyari li{display:grid;grid-template-columns:22px 1fr;gap:12px;padding:14px 0;border-top:1px solid var(--cizgi);line-height:1.45}
.uyari li:last-child{border-bottom:1px solid var(--cizgi)}
.uyari svg{margin-top:3px;fill:none;stroke:var(--kizil);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.uyari .iyi svg{stroke:var(--mavi)}

/* Resimli modlar */
.modlar{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(20px,2.6vw,44px)}
.cerceve{position:relative;aspect-ratio:16/9;overflow:hidden}.cerceve img{width:100%;height:100%;object-fit:cover}
.cerceve::after{content:'';position:absolute;inset:-1px;border:12px solid transparent;border-image:url(/site/kagit/cerceve.webp) 48 round}
.modlar h3{margin:12px 0 2px;font-size:27px}.modlar p{color:var(--soluk)}.modlar p b{color:var(--murekkep);font-weight:600}
.dort{grid-template-columns:repeat(5,minmax(0,1fr))}.dort h3{font-size:23px}
.modlar .not{margin-top:4px}.ara{margin-top:40px}

/* Ölüm haritası */
.harita{position:relative;max-width:820px}.harita img{width:100%;height:auto;clip-path:circle(50%)}.harita svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.harita circle{fill:rgb(196 103 43/.78);stroke:var(--tebesir);stroke-width:.22}.harita .alan{fill:transparent;stroke:none}
.harita g:focus{outline:none}.harita g:hover circle:not(.alan),.harita g:focus-visible circle:not(.alan){fill:var(--altin);stroke-width:.4}

/* Çubuklar: ad, çubuk, sayı. */
.cubuklar{display:grid;gap:3px}
.cubuklar li{display:grid;grid-template-columns:minmax(92px,31%) 1fr auto;gap:14px;align-items:center;min-height:34px;padding:0 6px;margin:0 -6px;border-radius:3px}
.cubuklar li:hover{background:rgb(29 36 66/.05)}
.cubuklar svg{display:block;width:100%;height:12px}.cubuklar rect{fill:var(--mavi)}
.cubuklar b{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}.cubuklar small{font-size:14px;color:var(--soluk);font-weight:400;margin-left:8px}

/* Günler */
.grafik{position:relative}.grafik svg{display:block;width:100%;height:270px;overflow:visible}
.grafik text{font:400 13px var(--govde);fill:var(--soluk)}.grafik .deger{font-weight:600;font-size:14px;fill:var(--murekkep)}
.grafik line{stroke:var(--cizgi)}.grafik .sutun path{fill:var(--mavi)}.grafik .suren path{fill:#7FA9CB}
.grafik g:hover path,.grafik g:focus path{fill:#1D4F7D}.grafik g:focus{outline:none}
.ipucu{position:absolute;z-index:3;pointer-events:none;padding:8px 12px;border-radius:3px;background:var(--murekkep);color:var(--tebesir);font-size:14px;white-space:nowrap;transform:translate(-50%,calc(-100% - 10px))}
.ipucu b{display:block;font-size:17px;font-weight:600}
details summary{width:max-content;min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:600;text-decoration:underline 1px;text-underline-offset:5px}

.kap{overflow:auto;max-height:max(460px,78vh)}table{width:100%;border-collapse:separate;border-spacing:0}
th,td{padding:11px 18px 11px 0;border-bottom:1px solid var(--cizgi);text-align:left;font-weight:400;vertical-align:baseline}
thead th{position:sticky;top:0;background:var(--kagit);color:var(--soluk);font-size:15px}tbody th{font-weight:500}
.sag{text-align:right;font-variant-numeric:tabular-nums}

/* Hikâye bölümleri */
.bolum{display:grid;grid-template-columns:clamp(150px,20vw,290px) minmax(0,1fr);gap:clamp(20px,3vw,48px);padding:26px 0;border-top:1px solid var(--cizgi);align-items:start}
.bolum h3{margin-bottom:10px;font-size:27px}.bolum+.not{max-width:none;padding-top:22px;border-top:1px solid var(--cizgi)}

/* Mesajlar */
.suz{display:flex;flex-wrap:wrap;gap:4px 24px}.suz button{min-height:44px;font-weight:500;color:var(--soluk);border-bottom:3px solid transparent}
.suz button:hover,.suz [aria-pressed=true]{color:var(--murekkep)}.suz [aria-pressed=true]{border-color:var(--altin)}
.mesaj{display:grid;grid-template-columns:minmax(0,1fr) clamp(220px,28vw,420px);gap:clamp(20px,3vw,48px);padding:28px 0;border-top:1px solid var(--cizgi);align-items:start}
.mesaj:last-child{border-bottom:1px solid var(--cizgi)}.mesaj .yazi{margin:10px 0 14px;font-size:18px;max-width:64ch;white-space:pre-wrap;overflow-wrap:anywhere}
.mesaj .cerceve img{object-fit:contain;background:var(--murekkep)}.mesaj .durumlar{display:flex;flex-wrap:wrap;gap:4px 22px;margin-top:10px}
.mesaj .durumlar button{min-height:44px;color:var(--soluk);font-weight:500;border-bottom:3px solid transparent}.mesaj .durumlar button:hover{color:var(--murekkep)}
.mesaj .durumlar [aria-pressed=true]{color:var(--murekkep);border-color:var(--altin)}.mesaj button:disabled{opacity:.5;cursor:default}

/* Giriş */
.giris{position:relative;isolation:isolate;min-height:100vh;display:grid;align-items:end;justify-items:end;padding:var(--kenar);color:var(--tebesir);background:#131A3A}
.giris>img{position:absolute;z-index:-2;inset:0;width:100%;height:100%;object-fit:cover}
.giris::before{content:'';position:absolute;z-index:-1;inset:0;background:linear-gradient(-14deg,rgb(12 17 42/.86),rgb(12 17 42/.5) 40%,rgb(12 17 42/0) 70%)}
.giris form{width:min(100%,440px);margin-bottom:5vh}.giris .logo{font-size:clamp(92px,10vw,132px);margin:0 0 26px -.04em}
.giris label{display:block;font-weight:500;margin-bottom:8px}
.giris input{width:100%;min-height:52px;padding:0 16px;margin-bottom:14px;border:0;border-radius:3px;background:var(--tebesir);color:var(--murekkep)}
.giris p{min-height:24px;margin-top:14px}

@media(max-width:1100px){.cubuk{flex-wrap:wrap;gap:0 24px}.sekme{width:100%}.sekme button{min-height:52px}.arac{width:100%;justify-content:space-between;padding-bottom:10px}}
@media(max-width:900px){.dort{grid-template-columns:1fr 1fr}.iki{grid-template-columns:minmax(0,1fr)}}
@media(max-width:640px){.tepe{height:236px}.tepe>img{object-position:72% 60%}
.sayilar{grid-template-columns:1fr 1fr}.sayilar div{padding:14px 12px 14px 0;border-top:1px solid var(--cizgi)}.sayilar div:nth-child(-n+2){border-top:0}.sayilar div+div{padding-left:0;border-left:0}.sayilar div:nth-child(even){padding-left:14px;border-left:1px solid var(--cizgi)}
.modlar,.mesaj{grid-template-columns:minmax(0,1fr)}.bolum{grid-template-columns:minmax(0,1fr)}.bolum .cerceve{aspect-ratio:21/9}
.cubuklar li{grid-template-columns:1fr auto;gap:2px 14px;padding-block:5px}.cubuklar svg{grid-row:2;grid-column:1/-1}
.donem label{padding:0 11px}.grafik svg{height:220px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;
