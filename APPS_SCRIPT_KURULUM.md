# Ödev Görevlendirme Sistemi — kurulum

Site GitHub Pages'te (`odev.html`) çalışır. Veriler sizin Google E-Tablonuzda durur; öğrenciler e-tabloyu görmez. Bir kez yapılır, yaklaşık 15 dakika sürer.

> Daha önce birinci sürüm için e-tablo kurduysanız **yeni, boş bir e-tablo** açın; sayfa yapısı değişti.

## A. E-tablo ve betik

1. <https://sheets.new> ile yeni bir Google E-Tablosu açın, adını ör. **“Ödev Görevlendirme”** yapın.
2. **Uzantılar → Apps Script**. `Kod.gs` içindekileri silin, bu depodaki **`apps-script/Kod.gs`** dosyasının tamamını yapıştırın, **💾 Kaydet**.
3. E-tabloyu yenileyin (F5). Menüde **Ödev Sistemi** görünür.
4. **Ödev Sistemi → 1) Sayfaları kur**. Google izin isterse: *Devam → hesabınız → Gelişmiş → (güvenli değil) sayfasına git → İzin ver* (betiği siz eklediğiniz için bu uyarı normaldir).
5. **Ödev Sistemi → 2) Yönetici şifresi belirle**: sitede yönetim paneline girerken kullanacağınız şifre (en az 8 karakter). E-tabloda görünmez.
6. **Ödev Sistemi → 3) E-posta iznini ver**: izin verin; size test e-postası gelir. Bildirimler bu adrese gider (değiştirmek için panelde *Ayarlar → Bildirim e-postası*).
7. (İsteğe bağlı) **Örnek dersleri ekle**: Bitirme Tezi, Taşıt Teknolojileri ve Bilimsel Katsayılar dersleri eklenir. Diğer iki dersinizi panelden ekleyebilirsiniz.

## B. Web uygulaması olarak yayınlayın

8. Apps Script'te **Dağıt → Yeni dağıtım → ⚙️ Web uygulaması**:
   - *Şu kullanıcı olarak yürüt:* **Ben**
   - *Erişimi olan kullanıcılar:* **Herkes**
9. **Dağıt** → çıkan **`https://script.google.com/macros/s/…/exec`** adresini kopyalayın.

## C. Siteye bağlayın

10. GitHub'da **`odev.html`** dosyasını açın → ✏️ → şu satırı bulun ve adresi yapıştırın:
    ```js
    const API_URL = "https://script.google.com/macros/s/XXXXXXXX/exec";
    ```
    **Commit changes**. (`index.html` içindeki `API_URL` boş kalmalı.)
11. 1–2 dakika sonra: <https://seyitalikara.github.io/bilimsel-katsayilar/odev.html#yonetim> → yönetici şifresiyle girin.

## D. Panelden ilk ayarlar

12. **Ayarlar**: *İzin verilen e-posta uzantısı* alanına öğrenci e-posta uzantısını yazın (ör. `ogrenci.karabuk.edu.tr`). Böylece yalnızca okul e-postasıyla kayıt olunur.
13. **Dersler**: dört dersinizi ekleyin/düzenleyin. Açıklamaya dönem ve MÜDEK bilgisini yazabilirsiniz.
14. **Ödevler**: dersi seçin → *+ Yeni ödev* ya da *Toplu yükle*. Toplu yüklemede Excel'de sütunları **Başlık | Açıklama | Kategori | MÜDEK çıktıları | Kontenjan** sırasıyla hazırlayıp satırları kopyalayıp yapıştırın.
15. Öğrencilere bağlantıyı duyurun: `https://seyitalikara.github.io/bilimsel-katsayilar/odev.html`

## Günlük kullanım

- **Pano:** Her derste ödev sayısı, seçim, boş ödev ve teslim sayıları; seçilmemiş ödevler; son hareketler.
- **Seçimler:** Ders ve durum filtresi. Durumu (Seçildi / Hazırlanıyor / Teslim edildi / Değerlendirildi / İptal) ve öğretmen notunu değiştirin. **İptal et** ödevi boşaltır, öğrenciye e-posta gider, öğrenci yeni ödev seçebilir. Excel/CSV indirilebilir. Buradan bir öğrenciye elle ödev de atayabilirsiniz.
- **Öğrenciler:** Şifre sıfırlama (yeni şifre bir kez gösterilir), hesabı pasif yapma.
- **Ayarlar:** Kayıt açık/kapalı, bir derste öğrenci başına ödev sayısı, öğrencinin ödevi bırakıp bırakamayacağı, bildirimler, duyuru.
- Öğrenci ödev seçince ve “Teslim ettim” deyince size e-posta gelir. (Kişisel Gmail hesabında günlük ~100 e-posta sınırı vardır.)
- Tüm veriler e-tablodadır; `Kayit` sayfasında her işlemin zaman damgalı kaydı tutulur.

## Betiği güncellerseniz

`Kod.gs` değişirse **Dağıt → Dağıtımları yönet → ✏️ → Sürüm: Yeni sürüm → Dağıt**. Böylece `/exec` adresi değişmez.

## Güvenlik

- Öğrenci şifreleri tuzlanmış SHA-256 özetiyle saklanır; siz de dahil kimse açık hâlini göremez.
- Yönetici şifresi e-tabloda değil, betik özelliklerinde özet olarak durur.
- Tüm kurallar (tek ödev, dolu ödev, yetki) sunucuda denetlenir; tarayıcıdan atlatılamaz.
- 5 hatalı girişten sonra o hesap 15 dakika kilitlenir.
