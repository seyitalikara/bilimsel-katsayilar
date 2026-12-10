# Bilimsel Sabitler ve Katsayılar + Ödev Görevlendirme Sistemi

Bu depoda iki sayfa var:

| Sayfa | Adres | Görevi |
|---|---|---|
| `index.html` | https://seyitalikara.github.io/bilimsel-katsayilar/ | 52 bilimsel sabit ve katsayı, konu havuzu, belgeler |
| `odev.html` | https://seyitalikara.github.io/bilimsel-katsayilar/odev.html | Tüm dersler için ödev seçimi, takip ve yönetim paneli |

## Ödev Görevlendirme Sistemi

- Öğrenciler okul e-postasıyla **kayıt olur**, giriş yapar, dersini seçip **boş** bir ödev alır.
- Bir ödev kontenjanı (varsayılan 1) dolunca başka öğrenci alamaz; her öğrenci bir derste en fazla 1 ödev alır (ayarlanabilir).
- Öğrenci ödevini “Hazırlanıyor” / “Teslim ettim” olarak işaretler.
- Öğretmen **yönetim panelinden** (`odev.html#yonetim`): ders ekler, ödev ekler/düzenler/toplu yükler (Excel'den yapıştırma), MÜDEK çıktılarını ve kategoriyi girer, seçimleri iptal eder, durum/not girer, kim neyi seçmiş, kim teslim etmiş, hangi ödevler boş görür, CSV indirir.
- Seçim ve teslimde öğretmene, seçim ve iptalde öğrenciye e-posta bildirimi gider.

Arka uç: Google E-Tablosu + Apps Script (`apps-script/Kod.gs`). Kurulum: **[APPS_SCRIPT_KURULUM.md](APPS_SCRIPT_KURULUM.md)**

## Dosyalar

| Dosya | Görevi |
|---|---|
| `index.html` | Katsayılar sitesi (içerik `const VERI = …` satırında) |
| `odev.html` | Ödev sistemi (öğrenci + yönetim) — `API_URL` satırına Apps Script adresi yazılır |
| `apps-script/Kod.gs` | Google Apps Script arka ucu |
| `belgeler/` | Word belgeleri |
| `veri.json` | 52 madde ve 16 konunun ham verisi |

`database.rules.json` ve `firestore.rules` eski Firebase denemesinden kalmadır, artık kullanılmaz; silebilirsiniz.
