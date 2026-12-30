/** Sekme arkadayken de atan nabız: tarayıcı sayfanın saatini yavaşlatır, işçininkini yavaşlatmaz. */
const BEAT = 100;
setInterval(() => postMessage(0), BEAT);
