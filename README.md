# Bilimsel Sabitler ve Katsayılar — ders sitesi

52 bilimsel sabit ve katsayının formüllerini, çıkarımlarını, makine mühendisliği önem düzeyini ve biyomimetik çalışma alanlarını gösteren statik bir sitedir. Öğrenciler katsayılarda arama yapabilir, konu havuzundan ödev seçebilir. Seçimleri ve görev atamalarını yalnızca yönetici (siz) değiştirebilir.

## Dosyalar

| Dosya | Görevi |
|---|---|
| `index.html` | Sitenin tamamı (içerik, arama, seçim formu, yönetim paneli) |
| `database.rules.json` | Realtime Database güvenlik kuralları (varsayılan); yönetici yetkisini asıl bu dosya belirler |
| `firestore.rules` | Cloud Firestore kullanılırsa güvenlik kuralları |
| `belgeler/` | İki Word belgesi; sitenin “Belgeler” sekmesinden indirilir |
| `veri.json` | Sitedeki 52 madde ve 16 konunun ham verisi (yalnızca bilgi için; site bunu `index.html` içinden okur) |

## 1. GitHub Pages ile yayınlama (Firebase olmadan, demo modu)

1. GitHub'da yeni bir depo açın (ör. `katsayilar`).
2. Bu klasördeki tüm dosyaları depoya yükleyin (`index.html` deponun kökünde olmalı).
3. Depoda **Settings → Pages** bölümünde **Source: Deploy from a branch**, **Branch: main / (root)** seçip kaydedin.
4. Birkaç dakika sonra site `https://KULLANICI-ADINIZ.github.io/katsayilar/` adresinde açılır.

Bu aşamada arama, madde ayrıntıları ve konu havuzu tam çalışır. Ödev seçimleri yalnızca her öğrencinin kendi tarayıcısında saklanır (demo modu). Sitenin üstündeki sarı şerit bunu belirtir.

## 2. Firebase'i bağlama (seçimlerin sizde toplanması için)

1. <https://console.firebase.google.com> adresinde yeni proje oluşturun. Google Analytics gerekmez.
2. **Build → Authentication → Get started → Sign-in method** bölümünde **Google** sağlayıcısını etkinleştirin.
3. **Authentication → Settings → Authorized domains** listesine `KULLANICI-ADINIZ.github.io` adresini ekleyin.
4. **Build → Firestore Database → Create database** ile veritabanını oluşturun (production mode, size yakın bir bölge, ör. `europe-west`).
5. **Firestore → Rules** sekmesine `firestore.rules` dosyasının içeriğini yapıştırın. `ornek.hoca@universite.edu.tr` yerine **kendi Google hesabınızın e-postasını** yazın ve **Publish** deyin.
6. **Project settings → General → Your apps → Web (`</>`)** ile bir web uygulaması ekleyin. Size verilen `firebaseConfig` nesnesini kopyalayın.
7. `index.html` dosyasının başındaki AYARLAR bölümünde:
   - `const FIREBASE_CONFIG = null;` satırını kopyaladığınız nesneyle değiştirin.
   - `ADMIN_EMAILS` listesine aynı e-posta adresinizi yazın.
8. Değişikliği GitHub'a gönderin. Siteye Google hesabınızla girince üst menüde **Yönetim** sekmesi görünür.
9. Yönetim sekmesinde **Varsayılan 16 konuyu yükle** düğmesine basın. Bundan sonra konuları buradan düzenleyebilir, kapatabilir veya yeni konu ekleyebilirsiniz.

> `firebaseConfig` içindeki `apiKey` gizli bir anahtar değildir; herkese açık sayfada bulunması normaldir. Verinin güvenliğini `firestore.rules` sağlar.

## Realtime Database ile kullanım (varsayılan ayar)

`index.html` içinde `const VERITABANI = "realtime";` ayarlıdır. Bu durumda:

1. Firebase konsolunda **Build → Realtime Database → Create Database** ile veritabanını oluşturun (konum: Belçika `europe-west1`, mod: **locked mode**).
2. **Rules** sekmesindeki metnin tamamını silip `database.rules.json` dosyasının içeriğini yapıştırın ve **Publish** deyin. Yönetici e-postaları dosyada yazılıdır; değiştirecekseniz dosyadaki tüm `auth.token.email.toLowerCase() == '…'` ifadelerini güncelleyin.
3. Realtime Database sayfasının üstünde görünen adresi (ör. `https://proje-default-rtdb.europe-west1.firebasedatabase.app`) `FIREBASE_CONFIG` içine `databaseURL` olarak ekleyin.

Cloud Firestore kullanmak isterseniz ayarı `"firestore"` yapın ve `firestore.rules` dosyasını kullanın.

## Yönetim panelinde neler yapılır?

- **Seçim dönemi:** Açık/Kapalı. Kapalıyken öğrenciler kayıt ekleyemez veya değiştiremez (kurallar da bunu zorlar).
- **Duyuru:** Sitenin üstünde herkese görünen kısa mesaj.
- **Öğrenci seçimleri:** Her kaydın durumunu (Beklemede / Onaylandı / Reddedildi), atanan konusunu ve öğretmen notunu değiştirme; kaydı silme; CSV olarak indirme (Excel'de açılır).
- **E-postaya görev ata:** Henüz seçim yapmamış bir öğrenciye görev verme. Öğrenci aynı e-postayla giriş yaptığında “Size atanan görev” kutusunu görür.
- **Konu havuzu:** Konu başlığı, madde numaraları, örnek soru ve açık/kapalı durumunu düzenleme. Her konuyu kaç öğrencinin seçtiği üstte sayılır.

## Güvenlik modeli

- Yönetim sekmesinin gizlenmesi yalnızca görünümdür. Asıl koruma Firestore kurallarındadır: yönetici olmayan biri tarayıcı konsolunu kullansa bile başkalarının kaydını okuyamaz, durum veya öğretmen notunu değiştiremez.
- Öğrenci yalnızca kendi kaydını okuyabilir ve kayıt “Beklemede” durumundayken kendi alanlarını (ad, numara, konu, maddeler, açıklama) değiştirebilir. Siz onayladığınız veya reddettiğiniz anda kayıt öğrenciye kilitlenir.
- Öğrencilerin üniversite e-postasıyla girmesini zorunlu kılmak isterseniz `firestore.rules` içindeki `create` kuralına şu koşulu ekleyin:
  `&& request.auth.token.email.matches('.*@universite[.]edu[.]tr$')`

## İçeriği güncelleme

Madde metinleri `index.html` içinde `const VERI = …` satırındadır. Belgeler değişirse verinin yeniden üretilmesi gerekir; bunun için `veri.json` dosyasını düzenleyip `index.html` içindeki aynı satıra yapıştırabilirsiniz.

## Giriş linki
https://seyitalikara.github.io/bilimsel-katsayilar/#katsayilar
