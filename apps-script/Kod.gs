/**
 * ÖDEV GÖREVLENDİRME SİSTEMİ — Google E-Tablolar + Apps Script arka ucu (sürüm 2)
 * -------------------------------------------------------------------------------
 * Site (GitHub Pages) bu betiğe istek gönderir; veriler sizin Google E-Tablonuzda tutulur.
 * Kurulum: APPS_SCRIPT_KURULUM.md
 *
 *  - Öğrenciler siteden kayıt olur (öğrenci no, ad soyad, okul e-postası, şifre).
 *    Şifreler tuzlanmış SHA-256 özeti olarak saklanır; açık hâli hiçbir yerde tutulmaz.
 *  - Birden fazla ders (Bitirme Tezi, Taşıt Teknolojileri …) ve her derste ödevler.
 *  - Her ödevin kontenjanı vardır (varsayılan 1). Kontenjan dolunca ödev "dolu" olur.
 *  - Öğrenci her derste en fazla DERS_BASINA_ODEV kadar ödev alabilir (varsayılan 1).
 *  - Seçimler LockService ile kilitlenir; aynı anda basan iki öğrenciden yalnızca biri alır.
 *  - Seçim, bırakma ve teslimde öğretmene e-posta bildirimi gider.
 *  - Öğretmen siteden yönetici şifresiyle girer: ders/ödev ekler, düzenler, toplu yükler,
 *    seçimleri iptal eder, durum ve not girer, öğrenci şifresi sıfırlar.
 */

var T = {
  Dersler:    { k: ['id', 'ad', 'aciklama', 'acik', 'secimAcik', 'olusturma'],
                b: ['ID', 'Ders adı', 'Açıklama', 'Görünür', 'Seçim açık', 'Oluşturma'] },
  Odevler:    { k: ['id', 'dersId', 'baslik', 'aciklama', 'kategori', 'mudek', 'kontenjan', 'acik', 'olusturma'],
                b: ['ID', 'Ders ID', 'Başlık', 'Açıklama', 'Kategori', 'MÜDEK çıktıları', 'Kontenjan', 'Açık', 'Oluşturma'] },
  Ogrenciler: { k: ['no', 'ad', 'eposta', 'sifreHash', 'tuz', 'kayit', 'durum'],
                b: ['Öğrenci No', 'Ad Soyad', 'E-posta', 'Şifre özeti (dokunmayın)', 'Tuz (dokunmayın)', 'Kayıt', 'Durum'] },
  Secimler:   { k: ['id', 'odevId', 'dersId', 'no', 'ad', 'eposta', 'durum', 'secim', 'guncelleme', 'ogretmenNotu', 'ogrenciNotu'],
                b: ['ID', 'Ödev ID', 'Ders ID', 'Öğrenci No', 'Ad Soyad', 'E-posta', 'Durum', 'Seçim zamanı', 'Güncelleme', 'Öğretmen notu', 'Öğrenci notu'] },
  Ayarlar:    { k: ['anahtar', 'deger', 'aciklama'], b: ['Anahtar', 'Değer', 'Açıklama'] },
  Kayit:      { k: ['zaman', 'kim', 'islem', 'detay'], b: ['Zaman', 'Kim', 'İşlem', 'Ayrıntı'] }
};
var VARSAYILAN_AYARLAR = [
  ['KAYIT_ACIK', 'EVET', 'HAYIR: yeni öğrenci kaydı alınmaz.'],
  ['KAYIT_SADECE_LISTE', 'HAYIR', 'EVET: yalnızca Ogrenciler sayfasına numarasını önceden yazdığınız öğrenciler kayıt olabilir.'],
  ['EPOSTA_ALAN_ADI', '', 'Ör. ogrenci.karabuk.edu.tr — doluysa yalnızca bu uzantılı e-postalarla kayıt olunur (virgülle birden fazla).'],
  ['DERS_BASINA_ODEV', '1', 'Bir öğrencinin aynı derste alabileceği en fazla ödev sayısı.'],
  ['OGRENCI_BIRAKABILIR', 'HAYIR', 'EVET: öğrenci "Seçildi" durumundaki ödevini kendisi bırakabilir.'],
  ['DOLU_ISIM_GOSTER', 'HAYIR', 'EVET: dolu ödevde seçen öğrencinin adı herkese görünür.'],
  ['BILDIRIM_EPOSTA', '', 'Bildirimlerin gideceği adres. Boşsa betiği yayınlayan hesabın adresi kullanılır.'],
  ['BILDIRIM_SECIM', 'EVET', 'Öğrenci ödev seçince e-posta gönder.'],
  ['BILDIRIM_TESLIM', 'EVET', 'Öğrenci "Teslim ettim" deyince ya da ödevi bırakınca e-posta gönder.'],
  ['OGRENCIYE_ONAY', 'EVET', 'Seçim ve iptal durumunda öğrenciye de bilgi e-postası gönder.'],
  ['DUYURU', '', 'Sitenin üstünde görünen kısa mesaj.']
];
var DURUMLAR = { secildi: 'Seçildi', hazirlaniyor: 'Hazırlanıyor', teslim: 'Teslim edildi', degerlendirildi: 'Değerlendirildi', iptal: 'İptal' };
var OGRENCI_DURUMLARI = ['hazirlaniyor', 'teslim'];
var OTURUM = 6 * 60 * 60, MAKS_HATALI = 5, KILIT = 15 * 60;

/* ================================ WEB UYGULAMASI ================================ */

function doGet() { return cevap_(guvenli_(function () { return durum_(null); })); }
function doPost(e) {
  var q;
  try { q = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return cevap_({ ok: false, hata: 'Geçersiz istek.' }); }
  return cevap_(guvenli_(function () { return yonlendir_(q); }));
}
function cevap_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function guvenli_(f) { try { return f(); } catch (err) { return { ok: false, oturumYok: !!err.oturum, hata: err.kullanici ? err.message : 'Sunucu hatası: ' + err.message }; } }
function hata_(m) { var e = new Error(m); e.kullanici = true; throw e; }

function yonlendir_(q) {
  var ogr = { ben: ben_, sec: sec_, ogrDurum: ogrDurum_, birak: birak_, sifreDegistir: sifreDegistir_ };
  var adm = { adminVeri: adminVeri_, dersKaydet: dersKaydet_, dersSil: dersSil_, odevKaydet: odevKaydet_, odevSil: odevSil_,
              odevTopluEkle: odevTopluEkle_, secimGuncelle: secimGuncelle_, adminAta: adminAta_,
              ogrenciSifirla: ogrenciSifirla_, ogrenciDurum: ogrenciDurum_, ayarKaydet: ayarKaydet_ };
  switch (q.islem) {
    case 'durum': return durum_(q.token);
    case 'kayit': return kayit_(q);
    case 'giris': return giris_(q.kimlik, q.sifre);
    case 'adminGiris': return adminGiris_(q.sifre);
    case 'cikis': if (q.token) CacheService.getScriptCache().remove('t_' + q.token); return { ok: true };
  }
  if (ogr[q.islem]) { var o = oturum_(q.token, 'ogrenci'); return ogr[q.islem](o, q); }
  if (adm[q.islem]) { oturum_(q.token, 'admin'); return adm[q.islem](q); }
  hata_('Bilinmeyen işlem.');
}

/* ================================ TABLO YARDIMCILARI ================================ */

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sh_(ad) {
  var s = ss_().getSheetByName(ad);
  if (!s) hata_('"' + ad + '" sayfası yok. E-tabloda Ödev Sistemi → Sayfaları kur menüsünü çalıştırın.');
  return s;
}
function oku_(ad) {
  var s = sh_(ad), n = s.getLastRow(), k = T[ad].k;
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, k.length).getValues().map(function (r, i) {
    var o = { _satir: i + 2 };
    k.forEach(function (key, j) { o[key] = r[j] instanceof Date ? r[j].toISOString() : String(r[j] == null ? '' : r[j]).trim(); });
    return o;
  }).filter(function (o) { return o[k[0]] !== ''; });
}
function satir_(ad, o) { return T[ad].k.map(function (key) { return o[key] == null ? '' : String(o[key]); }); }
function ekle_(ad, o) { var s = sh_(ad); s.getRange(s.getLastRow() + 1, 1, 1, T[ad].k.length).setValues([satir_(ad, o)]); }
function yaz_(ad, o) { sh_(ad).getRange(o._satir, 1, 1, T[ad].k.length).setValues([satir_(ad, o)]); }
function sil_(ad, o) { sh_(ad).deleteRow(o._satir); }
function simdi_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Europe/Istanbul', 'yyyy-MM-dd HH:mm'); }
function yeniId_(on) { return on + Utilities.getUuid().replace(/-/g, '').slice(0, 7); }
function evet_(v) { var s = String(v == null ? '' : v).trim().toLocaleUpperCase('tr'); return ['EVET', 'E', 'TRUE', 'DOĞRU', '1', 'AÇIK', 'ACIK'].indexOf(s) >= 0; }
function evetBos_(v) { return String(v == null ? '' : v).trim() === '' ? true : evet_(v); }
function str_(v, max) { var s = String(v == null ? '' : v).trim(); return max ? s.slice(0, max) : s; }
function kucuk_(v) { return str_(v).toLocaleLowerCase('tr'); }
function aktif_(s) { return s.durum !== 'iptal'; }
function log_(kim, islem, detay) { try { ekle_('Kayit', { zaman: simdi_(), kim: kim, islem: islem, detay: detay || '' }); } catch (e) { } }
function kilitle_(f) {
  var l = LockService.getScriptLock();
  if (!l.tryLock(25000)) hata_('Sistem şu an yoğun. Birkaç saniye sonra tekrar deneyin.');
  try { var r = f(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}

function ayarlar_() {
  var a = {};
  VARSAYILAN_AYARLAR.forEach(function (r) { a[r[0]] = r[1]; });
  var s = ss_().getSheetByName('Ayarlar');
  if (s) oku_('Ayarlar').forEach(function (r) { a[r.anahtar.toUpperCase()] = r.deger; });
  return a;
}
function ozet_(sifre, tuz) {
  var h = tuz + '|' + sifre;
  for (var i = 0; i < 150; i++) {
    h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h, Utilities.Charset.UTF_8)
      .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  }
  return h;
}
function esit_(a, b) { if (a.length !== b.length) return false; var f = 0; for (var i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; }
function tokenUret_(veri) {
  var t = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('t_' + t, JSON.stringify(veri), OTURUM);
  return t;
}
function oturum_(token, rol) {
  if (!token || typeof token !== 'string') hata_oturum_();
  var c = CacheService.getScriptCache(), v = c.get('t_' + token);
  if (!v) hata_oturum_();
  var o = JSON.parse(v);
  if (o.rol !== rol) hata_('Bu işlem için yetkiniz yok.');
  c.put('t_' + token, v, OTURUM);
  if (rol === 'ogrenci') {
    var ogr = oku_('Ogrenciler').filter(function (x) { return x.no === o.no; })[0];
    if (!ogr || ogr.durum === 'pasif') hata_oturum_();
    return ogr;
  }
  return o;
}
function hata_oturum_() { var e = new Error('Oturumunuz sona erdi. Lütfen yeniden giriş yapın.'); e.kullanici = true; e.oturum = true; throw e; }
function denemeKontrol_(anahtar) {
  var c = CacheService.getScriptCache(), n = Number(c.get(anahtar) || 0);
  if (n >= MAKS_HATALI) hata_('Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.');
  return { hatali: function () { c.put(anahtar, String(n + 1), KILIT); }, temiz: function () { c.remove(anahtar); } };
}
function posta_(kime, konu, govde) {
  if (!kime) return;
  try { MailApp.sendEmail({ to: kime, subject: konu, body: govde, name: 'Ödev Sistemi' }); }
  catch (e) { log_('sistem', 'e-posta hatası', kime + ': ' + e.message); }
}
function ogretmenPostasi_(a) { return str_(a.BILDIRIM_EPOSTA) || Session.getEffectiveUser().getEmail(); }

/* ================================ HERKESE AÇIK ================================ */

function durum_(token) {
  var a = ayarlar_(), dersler = oku_('Dersler'), odevler = oku_('Odevler'), secimler = oku_('Secimler').filter(aktif_);
  var benNo = null, gecerli = false;
  if (token) { try { benNo = oturum_(token, 'ogrenci').no; gecerli = true; } catch (e) { } }
  var gorunur = {};
  dersler = dersler.filter(function (d) { return evetBos_(d.acik); }).map(function (d) {
    gorunur[d.id] = true;
    return { id: d.id, ad: d.ad, aciklama: d.aciklama, secimAcik: evetBos_(d.secimAcik) };
  });
  var isim = evet_(a.DOLU_ISIM_GOSTER);
  var liste = odevler.filter(function (o) { return gorunur[o.dersId]; }).map(function (o) {
    var ss = secimler.filter(function (s) { return s.odevId === o.id; });
    var kont = Math.max(1, Number(o.kontenjan) || 1);
    var r = { id: o.id, dersId: o.dersId, baslik: o.baslik, aciklama: o.aciklama, kategori: o.kategori, mudek: o.mudek,
              kontenjan: kont, alan: ss.length, dolu: ss.length >= kont, acik: evetBos_(o.acik),
              benim: !!(benNo && ss.some(function (s) { return s.no === benNo; })) };
    if (isim && ss.length) r.sahipler = ss.map(function (s) { return s.ad; });
    return r;
  });
  var r = { ok: true, dersler: dersler, odevler: liste,
           ayarlar: { kayitAcik: evet_(a.KAYIT_ACIK), alanAdi: str_(a.EPOSTA_ALAN_ADI), dersBasina: Number(a.DERS_BASINA_ODEV) || 1,
                      birakabilir: evet_(a.OGRENCI_BIRAKABILIR), duyuru: str_(a.DUYURU) } };
  if (token) r.oturumGecerli = gecerli;
  return r;
}

function kayit_(q) {
  var a = ayarlar_();
  if (!evet_(a.KAYIT_ACIK)) hata_('Kayıtlar şu an kapalı.');
  var no = str_(q.no), ad = str_(q.ad, 80), ep = kucuk_(q.eposta), sifre = String(q.sifre || '');
  if (!/^[A-Za-z0-9]{3,20}$/.test(no)) hata_('Öğrenci numarası 3–20 harf/rakam olmalı.');
  if (ad.length < 3) hata_('Ad soyad girin.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ep)) hata_('Geçerli bir e-posta girin.');
  var alanlar = str_(a.EPOSTA_ALAN_ADI).split(/[,\s]+/).filter(String).map(function (x) { return x.replace(/^@/, '').toLowerCase(); });
  if (alanlar.length && !alanlar.some(function (d) { return ep.slice(-(d.length + 1)) === '@' + d; }))
    hata_('Yalnızca okul e-postasıyla kayıt olunabilir (' + alanlar.map(function (d) { return '@' + d; }).join(', ') + ').');
  if (sifre.length < 6 || sifre.length > 100) hata_('Şifre en az 6 karakter olmalı.');
  return kilitle_(function () {
    var list = oku_('Ogrenciler');
    var mevcut = list.filter(function (x) { return kucuk_(x.no) === kucuk_(no); })[0];
    if (list.some(function (x) { return x.eposta && x.eposta.toLowerCase() === ep && x !== mevcut; })) hata_('Bu e-posta ile zaten kayıt var.');
    if (mevcut && mevcut.sifreHash) hata_('Bu öğrenci numarasıyla zaten kayıt var. Şifrenizi unuttuysanız öğretmeninize başvurun.');
    if (!mevcut && evet_(a.KAYIT_SADECE_LISTE)) hata_('Numaranız ders listesinde yok. Öğretmeninize başvurun.');
    var tuz = Utilities.getUuid();
    var o = mevcut || { no: no, durum: 'aktif' };
    o.ad = mevcut && mevcut.ad ? mevcut.ad : ad; o.eposta = ep; o.tuz = tuz; o.sifreHash = ozet_(sifre, tuz); o.kayit = simdi_();
    if (mevcut) yaz_('Ogrenciler', o); else ekle_('Ogrenciler', o);
    log_(no, 'kayıt', ep);
    var d = benSonuc_(o, 'Kaydınız oluşturuldu.'); d.token = tokenUret_({ rol: 'ogrenci', no: o.no });
    return d;
  });
}

function giris_(kimlik, sifre) {
  kimlik = kucuk_(kimlik); sifre = String(sifre || '');
  if (!kimlik || !sifre) hata_('Öğrenci no/e-posta ve şifre gerekli.');
  var d = denemeKontrol_('f_' + kimlik);
  var o = oku_('Ogrenciler').filter(function (x) { return kucuk_(x.no) === kimlik || (x.eposta && x.eposta.toLowerCase() === kimlik); })[0];
  if (!o || !o.sifreHash || !esit_(o.sifreHash, ozet_(sifre, o.tuz))) { d.hatali(); log_(kimlik, 'giriş', 'hatalı'); hata_('Öğrenci no/e-posta veya şifre hatalı.'); }
  if (o.durum === 'pasif') hata_('Hesabınız pasif. Öğretmeninize başvurun.');
  d.temiz();
  log_(o.no, 'giriş', 'başarılı');
  var r = benSonuc_(o); r.token = tokenUret_({ rol: 'ogrenci', no: o.no });
  return r;
}

function adminGiris_(sifre) {
  var p = PropertiesService.getScriptProperties(), h = p.getProperty('ADMIN_HASH'), tuz = p.getProperty('ADMIN_TUZ');
  if (!h) hata_('Yönetici şifresi belirlenmemiş. E-tabloda Ödev Sistemi → Yönetici şifresi belirle menüsünü çalıştırın.');
  var d = denemeKontrol_('f_admin');
  if (!esit_(h, ozet_(String(sifre || ''), tuz))) { d.hatali(); log_('yönetici', 'giriş', 'hatalı'); hata_('Yönetici şifresi hatalı.'); }
  d.temiz(); log_('yönetici', 'giriş', 'başarılı');
  var r = adminVeri_(); r.token = tokenUret_({ rol: 'admin' });
  return r;
}

/* ================================ ÖĞRENCİ ================================ */

function profil_(o) {
  var odevler = {}; oku_('Odevler').forEach(function (x) { odevler[x.id] = x; });
  var dersler = {}; oku_('Dersler').forEach(function (x) { dersler[x.id] = x; });
  return { no: o.no, ad: o.ad, eposta: o.eposta,
    secimler: oku_('Secimler').filter(function (s) { return s.no === o.no; }).map(function (s) {
      return { id: s.id, odevId: s.odevId, dersId: s.dersId, baslik: (odevler[s.odevId] || {}).baslik || '(silinmiş ödev)',
               ders: (dersler[s.dersId] || {}).ad || '', durum: s.durum, secim: s.secim, guncelleme: s.guncelleme,
               ogretmenNotu: s.ogretmenNotu, ogrenciNotu: s.ogrenciNotu };
    }).reverse() };
}
function benSonuc_(o, mesaj) { var d = durum_(null); d.ben = profil_(o); d.odevler.forEach(function (x) { x.benim = d.ben.secimler.some(function (s) { return s.odevId === x.id && s.durum !== 'iptal'; }); }); if (mesaj) d.mesaj = mesaj; return d; }
function ben_(o) { return benSonuc_(o); }

function sec_(o, q) {
  var a = ayarlar_();
  var sonuc = kilitle_(function () {
    var odev = oku_('Odevler').filter(function (x) { return x.id === str_(q.odevId); })[0];
    if (!odev) hata_('Ödev bulunamadı.');
    var ders = oku_('Dersler').filter(function (x) { return x.id === odev.dersId; })[0];
    if (!ders || !evetBos_(ders.acik)) hata_('Ders bulunamadı.');
    if (!evetBos_(ders.secimAcik)) hata_('Bu derste ödev seçimi şu an kapalı.');
    if (!evetBos_(odev.acik)) hata_('Bu ödev seçime kapalı.');
    var aktifler = oku_('Secimler').filter(aktif_);
    if (aktifler.some(function (s) { return s.no === o.no && s.odevId === odev.id; })) hata_('Bu ödevi zaten seçtiniz.');
    var sinir = Number(a.DERS_BASINA_ODEV) || 1;
    var bendeki = aktifler.filter(function (s) { return s.no === o.no && s.dersId === odev.dersId; });
    if (bendeki.length >= sinir) hata_(sinir === 1 ? '"' + ders.ad + '" dersinde zaten bir ödeviniz var. Her öğrenci bu derste yalnızca bir ödev alabilir.' : 'Bu derste en fazla ' + sinir + ' ödev alabilirsiniz.');
    var kont = Math.max(1, Number(odev.kontenjan) || 1);
    if (aktifler.filter(function (s) { return s.odevId === odev.id; }).length >= kont) { log_(o.no, 'seçim reddedildi (dolu)', odev.id); hata_('Bu ödev dolu. Başka bir öğrenci tarafından seçildi.'); }
    var s = { id: yeniId_('s'), odevId: odev.id, dersId: odev.dersId, no: o.no, ad: o.ad, eposta: o.eposta, durum: 'secildi', secim: simdi_(), guncelleme: simdi_(), ogretmenNotu: '', ogrenciNotu: str_(q.not, 500) };
    ekle_('Secimler', s);
    log_(o.no, 'seçim', odev.id + ' ' + odev.baslik);
    return { odev: odev, ders: ders };
  });
  if (evet_(a.BILDIRIM_SECIM)) posta_(ogretmenPostasi_(a), '[Ödev seçimi] ' + sonuc.ders.ad + ' — ' + o.ad,
    o.ad + ' (' + o.no + ', ' + o.eposta + ') şu ödevi seçti:\n\nDers: ' + sonuc.ders.ad + '\nÖdev: ' + sonuc.odev.baslik + '\nZaman: ' + simdi_() +
    '\n\nHatalıysa yönetim panelinden iptal edebilirsiniz.');
  if (evet_(a.OGRENCIYE_ONAY)) posta_(o.eposta, 'Ödev seçiminiz alındı: ' + sonuc.odev.baslik,
    'Merhaba ' + o.ad + ',\n\n"' + sonuc.ders.ad + '" dersinde "' + sonuc.odev.baslik + '" ödevi size ayrıldı.\n\nBu e-posta otomatik gönderilmiştir.');
  return benSonuc_(o, '"' + sonuc.odev.baslik + '" ödevi size ayrıldı. Öğretmeninize bildirim gönderildi.');
}

function benimSecimim_(o, id) {
  var s = oku_('Secimler').filter(function (x) { return x.id === str_(id) && x.no === o.no; })[0];
  if (!s) hata_('Seçim bulunamadı.');
  if (s.durum === 'iptal') hata_('Bu seçim iptal edilmiş.');
  return s;
}

function ogrDurum_(o, q) {
  var a = ayarlar_(), yeni = str_(q.durum);
  if (OGRENCI_DURUMLARI.indexOf(yeni) < 0) hata_('Geçersiz durum.');
  var s = kilitle_(function () {
    var s = benimSecimim_(o, q.secimId);
    if (s.durum === 'degerlendirildi') hata_('Değerlendirilmiş ödevin durumu değiştirilemez.');
    s.durum = yeni; s.guncelleme = simdi_(); if (q.not != null) s.ogrenciNotu = str_(q.not, 500);
    yaz_('Secimler', s); log_(o.no, 'durum: ' + yeni, s.odevId);
    return s;
  });
  if (yeni === 'teslim' && evet_(a.BILDIRIM_TESLIM)) {
    var od = oku_('Odevler').filter(function (x) { return x.id === s.odevId; })[0] || {};
    posta_(ogretmenPostasi_(a), '[Ödev teslim] ' + o.ad + ' — ' + (od.baslik || s.odevId),
      o.ad + ' (' + o.no + ') ödevini teslim ettiğini bildirdi.\n\nÖdev: ' + (od.baslik || s.odevId) + (s.ogrenciNotu ? '\nÖğrenci notu: ' + s.ogrenciNotu : ''));
  }
  return benSonuc_(o, 'Durum güncellendi: ' + DURUMLAR[yeni]);
}

function birak_(o, q) {
  var a = ayarlar_();
  if (!evet_(a.OGRENCI_BIRAKABILIR)) hata_('Ödevi bırakmak için öğretmeninize başvurun.');
  var s = kilitle_(function () {
    var s = benimSecimim_(o, q.secimId);
    if (s.durum !== 'secildi') hata_('Yalnızca "Seçildi" durumundaki ödev bırakılabilir.');
    s.durum = 'iptal'; s.guncelleme = simdi_(); s.ogretmenNotu = (s.ogretmenNotu ? s.ogretmenNotu + ' | ' : '') + 'Öğrenci bıraktı';
    yaz_('Secimler', s); log_(o.no, 'bıraktı', s.odevId);
    return s;
  });
  if (evet_(a.BILDIRIM_TESLIM)) posta_(ogretmenPostasi_(a), '[Ödev bırakıldı] ' + o.ad, o.ad + ' (' + o.no + ') ' + s.odevId + ' kimlikli ödevi bıraktı.');
  return benSonuc_(o, 'Ödev bırakıldı.');
}

function sifreDegistir_(o, q) {
  var yeni = String(q.yeni || '');
  if (!esit_(o.sifreHash, ozet_(String(q.eski || ''), o.tuz))) hata_('Mevcut şifre hatalı.');
  if (yeni.length < 6 || yeni.length > 100) hata_('Yeni şifre en az 6 karakter olmalı.');
  return kilitle_(function () {
    var x = oku_('Ogrenciler').filter(function (r) { return r.no === o.no; })[0];
    x.tuz = Utilities.getUuid(); x.sifreHash = ozet_(yeni, x.tuz); yaz_('Ogrenciler', x);
    log_(o.no, 'şifre değiştirdi', '');
    return benSonuc_(x, 'Şifreniz değiştirildi.');
  });
}

/* ================================ YÖNETİCİ ================================ */

function adminVeri_() {
  var a = ayarlar_();
  return { ok: true,
    dersler: oku_('Dersler'), odevler: oku_('Odevler'), secimler: oku_('Secimler'),
    ogrenciler: oku_('Ogrenciler').map(function (o) { return { no: o.no, ad: o.ad, eposta: o.eposta, kayit: o.kayit, durum: o.durum || 'aktif', kayitli: !!o.sifreHash }; }),
    ayarlar: VARSAYILAN_AYARLAR.map(function (r) { return { anahtar: r[0], deger: a[r[0]] == null ? '' : String(a[r[0]]), aciklama: r[2] }; }),
    durumlar: DURUMLAR, bildirim: ogretmenPostasi_(a) };
}
function sonra_(mesaj) { var r = adminVeri_(); r.mesaj = mesaj; return r; }
function evetHayir_(v) { return v === true || evet_(v) ? 'EVET' : 'HAYIR'; }

function dersKaydet_(q) {
  var d = q.ders || {};
  var ad = str_(d.ad, 120); if (!ad) hata_('Ders adı gerekli.');
  return kilitle_(function () {
    var list = oku_('Dersler'), x = d.id ? list.filter(function (r) { return r.id === d.id; })[0] : null;
    var o = x || { id: yeniId_('d'), olusturma: simdi_() };
    o.ad = ad; o.aciklama = str_(d.aciklama, 1000); o.acik = evetHayir_(d.acik); o.secimAcik = evetHayir_(d.secimAcik);
    if (x) yaz_('Dersler', o); else ekle_('Dersler', o);
    log_('yönetici', 'ders kaydet', o.id + ' ' + ad);
    return sonra_('Ders kaydedildi.');
  });
}
function dersSil_(q) {
  return kilitle_(function () {
    var x = oku_('Dersler').filter(function (r) { return r.id === q.id; })[0];
    if (!x) hata_('Ders bulunamadı.');
    if (oku_('Odevler').some(function (o) { return o.dersId === x.id; })) hata_('Bu derste ödevler var. Önce ödevleri silin ya da dersi "Görünür: HAYIR" yapın.');
    sil_('Dersler', x); log_('yönetici', 'ders sil', x.id);
    return sonra_('Ders silindi.');
  });
}
function odevNesne_(d, x) {
  var o = x || { id: yeniId_('o'), olusturma: simdi_() };
  o.dersId = str_(d.dersId); o.baslik = str_(d.baslik, 300); o.aciklama = str_(d.aciklama, 3000);
  o.kategori = str_(d.kategori, 80); o.mudek = str_(d.mudek, 300);
  o.kontenjan = String(Math.min(50, Math.max(1, parseInt(d.kontenjan, 10) || 1))); o.acik = evetHayir_(d.acik == null ? true : d.acik);
  if (!o.baslik) hata_('Ödev başlığı gerekli.');
  return o;
}
function odevKaydet_(q) {
  var d = q.odev || {};
  return kilitle_(function () {
    if (!oku_('Dersler').some(function (r) { return r.id === str_(d.dersId); })) hata_('Ders seçin.');
    var x = d.id ? oku_('Odevler').filter(function (r) { return r.id === d.id; })[0] : null;
    var o = odevNesne_(d, x);
    if (x) yaz_('Odevler', o); else ekle_('Odevler', o);
    log_('yönetici', 'ödev kaydet', o.id + ' ' + o.baslik);
    return sonra_('Ödev kaydedildi.');
  });
}
function odevSil_(q) {
  return kilitle_(function () {
    var x = oku_('Odevler').filter(function (r) { return r.id === q.id; })[0];
    if (!x) hata_('Ödev bulunamadı.');
    if (oku_('Secimler').some(function (s) { return s.odevId === x.id && aktif_(s); })) hata_('Bu ödevi seçmiş öğrenci var. Önce seçimi iptal edin ya da ödevi kapatın.');
    sil_('Odevler', x); log_('yönetici', 'ödev sil', x.id + ' ' + x.baslik);
    return sonra_('Ödev silindi.');
  });
}
function odevTopluEkle_(q) {
  var satirlar = (q.satirlar || []).slice(0, 500);
  if (!satirlar.length) hata_('Eklenecek satır yok.');
  return kilitle_(function () {
    if (!oku_('Dersler').some(function (r) { return r.id === str_(q.dersId); })) hata_('Ders seçin.');
    var rows = satirlar.map(function (r) { r.dersId = q.dersId; return satir_('Odevler', odevNesne_(r, null)); });
    var s = sh_('Odevler'); s.getRange(s.getLastRow() + 1, 1, rows.length, T.Odevler.k.length).setValues(rows);
    log_('yönetici', 'toplu ödev', q.dersId + ': ' + rows.length);
    return sonra_(rows.length + ' ödev eklendi.');
  });
}
function secimGuncelle_(q) {
  var a = ayarlar_(), yeni = str_(q.durum);
  if (!DURUMLAR[yeni]) hata_('Geçersiz durum.');
  var s = kilitle_(function () {
    var s = oku_('Secimler').filter(function (r) { return r.id === q.id; })[0];
    if (!s) hata_('Seçim bulunamadı.');
    if (s.durum === 'iptal' && yeni !== 'iptal') {
      var od = oku_('Odevler').filter(function (o) { return o.id === s.odevId; })[0];
      var kont = Math.max(1, Number(od && od.kontenjan) || 1);
      if (oku_('Secimler').filter(function (r) { return r.odevId === s.odevId && aktif_(r); }).length >= kont) hata_('Bu ödev şimdi başka öğrencide; seçim geri alınamaz.');
    }
    var eski = s.durum;
    s.durum = yeni; s.guncelleme = simdi_(); if (q.ogretmenNotu != null) s.ogretmenNotu = str_(q.ogretmenNotu, 1000);
    yaz_('Secimler', s); log_('yönetici', 'seçim ' + eski + '→' + yeni, s.id + ' ' + s.no);
    return { s: s, eski: eski };
  });
  if (yeni === 'iptal' && s.eski !== 'iptal' && evet_(a.OGRENCIYE_ONAY)) {
    var od = oku_('Odevler').filter(function (o) { return o.id === s.s.odevId; })[0] || {};
    posta_(s.s.eposta, 'Ödev seçiminiz iptal edildi: ' + (od.baslik || ''), 'Merhaba ' + s.s.ad + ',\n\n"' + (od.baslik || s.s.odevId) +
      '" ödevi için seçiminiz öğretmeniniz tarafından iptal edildi.' + (s.s.ogretmenNotu ? '\nNot: ' + s.s.ogretmenNotu : '') + '\n\nSisteme girip yeni bir ödev seçebilirsiniz.');
  }
  return sonra_('Seçim güncellendi: ' + DURUMLAR[yeni]);
}
function adminAta_(q) {
  return kilitle_(function () {
    var od = oku_('Odevler').filter(function (o) { return o.id === q.odevId; })[0]; if (!od) hata_('Ödev bulunamadı.');
    var ogr = oku_('Ogrenciler').filter(function (o) { return kucuk_(o.no) === kucuk_(q.no); })[0]; if (!ogr) hata_('Öğrenci bulunamadı.');
    var akt = oku_('Secimler').filter(aktif_);
    if (akt.some(function (s) { return s.odevId === od.id && s.no === ogr.no; })) hata_('Öğrenci bu ödeve zaten atanmış.');
    if (akt.filter(function (s) { return s.odevId === od.id; }).length >= Math.max(1, Number(od.kontenjan) || 1)) hata_('Ödevin kontenjanı dolu.');
    ekle_('Secimler', { id: yeniId_('s'), odevId: od.id, dersId: od.dersId, no: ogr.no, ad: ogr.ad, eposta: ogr.eposta, durum: 'secildi', secim: simdi_(), guncelleme: simdi_(), ogretmenNotu: 'Öğretmen atadı', ogrenciNotu: '' });
    log_('yönetici', 'atama', od.id + ' → ' + ogr.no);
    return sonra_(ogr.ad + ' öğrencisine atandı.');
  });
}
function ogrenciSifirla_(q) {
  return kilitle_(function () {
    var x = oku_('Ogrenciler').filter(function (r) { return r.no === q.no; })[0]; if (!x) hata_('Öğrenci bulunamadı.');
    var h = 'abcdefghjkmnpqrstuvwxyz23456789', s = ''; for (var i = 0; i < 8; i++) s += h.charAt(Math.floor(Math.random() * h.length));
    x.tuz = Utilities.getUuid(); x.sifreHash = ozet_(s, x.tuz); yaz_('Ogrenciler', x);
    log_('yönetici', 'şifre sıfırla', x.no);
    var r = sonra_(x.ad + ' için yeni şifre: ' + s + ' (öğrenciye iletin; bir daha gösterilmez)'); r.yeniSifre = s; return r;
  });
}
function ogrenciDurum_(q) {
  return kilitle_(function () {
    var x = oku_('Ogrenciler').filter(function (r) { return r.no === q.no; })[0]; if (!x) hata_('Öğrenci bulunamadı.');
    x.durum = q.durum === 'pasif' ? 'pasif' : 'aktif'; yaz_('Ogrenciler', x); log_('yönetici', 'öğrenci ' + x.durum, x.no);
    return sonra_('Öğrenci ' + (x.durum === 'pasif' ? 'pasif yapıldı.' : 'aktif yapıldı.'));
  });
}
function ayarKaydet_(q) {
  var g = q.ayarlar || {};
  return kilitle_(function () {
    var list = oku_('Ayarlar');
    VARSAYILAN_AYARLAR.forEach(function (r) {
      if (!(r[0] in g)) return;
      var x = list.filter(function (y) { return y.anahtar.toUpperCase() === r[0]; })[0];
      var v = str_(g[r[0]], 500);
      if (x) { x.deger = v; yaz_('Ayarlar', x); } else ekle_('Ayarlar', { anahtar: r[0], deger: v, aciklama: r[2] });
    });
    log_('yönetici', 'ayarlar', '');
    return sonra_('Ayarlar kaydedildi.');
  });
}

/* ================================ MENÜ VE KURULUM ================================ */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Ödev Sistemi')
    .addItem('1) Sayfaları kur', 'sayfalariKur')
    .addItem('2) Yönetici şifresi belirle', 'yoneticiSifresiBelirle')
    .addItem('3) E-posta iznini ver (test e-postası)', 'epostaTest')
    .addSeparator()
    .addItem('Örnek dersleri ekle (Bitirme Tezi, Taşıt Teknolojileri…)', 'ornekDersler')
    .addToUi();
}
function sayfalariKur() {
  var ss = ss_();
  Object.keys(T).forEach(function (ad) {
    var s = ss.getSheetByName(ad);
    if (s && s.getLastRow() > 0) {
      var ilk = String(s.getRange(1, 1).getValue()), beklenen = T[ad].b[0];
      if (ilk && ilk !== beklenen) { SpreadsheetApp.getUi().alert('"' + ad + '" sayfası eski/farklı bir yapıda. Yeni, boş bir e-tabloda kurulum yapın.'); throw new Error('Uyumsuz sayfa: ' + ad); }
    }
    s = s || ss.insertSheet(ad);
    s.getRange(1, 1, 1, T[ad].b.length).setValues([T[ad].b]).setFontWeight('bold').setBackground('#e2eaf0');
    s.setFrozenRows(1);
    s.getRange(2, 1, Math.max(1, s.getMaxRows() - 1), T[ad].b.length).setNumberFormat('@');
  });
  if (oku_('Ayarlar').length === 0) VARSAYILAN_AYARLAR.forEach(function (r) { ekle_('Ayarlar', { anahtar: r[0], deger: r[1], aciklama: r[2] }); });
  ['Sayfa1', 'Sheet1'].forEach(function (n) { var s = ss.getSheetByName(n); if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s); });
  SpreadsheetApp.getUi().alert('Sayfalar hazır. Şimdi "2) Yönetici şifresi belirle" adımını yapın.');
}
function yoneticiSifresiBelirle() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Yönetici şifresi', 'Sitedeki yönetim paneline girerken kullanacağınız şifreyi yazın (en az 8 karakter):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var s = r.getResponseText();
  if (s.length < 8) { ui.alert('Şifre en az 8 karakter olmalı.'); return; }
  var tuz = Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperties({ ADMIN_HASH: ozet_(s, tuz), ADMIN_TUZ: tuz });
  ui.alert('Yönetici şifresi kaydedildi. Şifre e-tabloda görünmez; unutursanız bu menüden yenisini belirleyin.');
}
function epostaTest() {
  var a = ayarlar_(), kime = ogretmenPostasi_(a);
  MailApp.sendEmail(kime, 'Ödev Sistemi test e-postası', 'Bildirimler bu adrese gelecek.');
  SpreadsheetApp.getUi().alert('Test e-postası gönderildi: ' + kime + '\nKalan günlük e-posta kotası: ' + MailApp.getRemainingDailyQuota());
}
function ornekDersler() {
  var var_ = oku_('Dersler').map(function (d) { return d.ad; });
  ['Bitirme Tezi', 'Taşıt Teknolojileri', 'Bilimsel Sabitler ve Katsayılar (Biyomimetik)'].forEach(function (ad) {
    if (var_.indexOf(ad) < 0) ekle_('Dersler', { id: yeniId_('d'), ad: ad, aciklama: '', acik: 'EVET', secimAcik: 'EVET', olusturma: simdi_() });
  });
  SpreadsheetApp.getUi().alert('Örnek dersler eklendi. Adlarını ve diğer derslerinizi sitedeki yönetim panelinden düzenleyebilirsiniz.');
}
