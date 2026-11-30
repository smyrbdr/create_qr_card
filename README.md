# QR Kart

Kişi kartı (vCard), bağlantı/metin veya Wi-Fi bilgisi için iki renkli, ince 3B baskı dosyası üreten tek sayfalık araç. Her şey tarayıcıda çalışır, girilen bilgiler hiçbir sunucuya gönderilmez.

## Çıktılar

- **3MF**: tek nesne, iki parça (beyaz gövde + siyah QR). Bambu Studio / Orca Slicer'da doğrudan açılır.
- **STL**: beyaz ve siyah parça ayrı dosyalar.
- **PNG**: kâğıda basmak için düz QR görseli.

## Baskı

- Varsayılan: 1,0 mm kalınlık, QR katmanı 0,4 mm, katman yüksekliği 0,2 mm.
- "QR yüzü: Altta" seçiliyse kod tablaya bakan yüzde basılır; renk değişimi sadece ilk iki katmanda olur.
- Modül boyu 1 mm ve üstü önerilir.

## GitHub Pages'te yayınlama

1. Bu klasördeki dosyaları bir depoya yükleyin (`index.html` kökte olmalı).
2. Settings → Pages → Branch: `main`, klasör: `/ (root)` → Save.
3. Birkaç dakika sonra `https://<kullanıcı-adı>.github.io/<depo-adı>/` adresinden açılır.

Sayfa ES modülleri kullandığı için dosyaya çift tıklayarak değil, bir sunucu üzerinden açılmalıdır (GitHub Pages ya da yerelde `python -m http.server`).

## Kullanılan kütüphaneler

- [manifold-3d](https://github.com/elalish/manifold) (Apache-2.0) – `lib/manifold.js`, `lib/manifold.wasm`
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT) – `lib/qrcode.mjs`
