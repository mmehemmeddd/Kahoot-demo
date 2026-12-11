# Video Viktorina (Kahoot Stilində Real-Time Oyun)

Node.js, Express, Socket.io və Web Audio API ilə hazırlanmış, eyni anda 50–60+ oyunçunu dəstəkləyən canlı video viktorina tətbiqi.

## Əsas Xüsusiyyətlər
- **Canlı Lobi:** 6 rəqəmli unikal PIN, lokal LAN QR kod generasiyası və canlı oyunçu kartları.
- **10 Saniyəlik Video Sistemi:** `public/videos/1.mp4` – `10.mp4` videolarını avtomatik səslə oynadır; video əlavə edilməyibsə animasiyalı placeholder göstərir.
- **Sürətə Əsaslanan Xal (500–1000):** Doğru cavablara sürətə görə 500–1000 xal, səhv cavablara 0 xal.
- **Sütunlu Qrafik, Top 5 və Final Podiumu:** Sual sonu bar chart, animasiyalı Top 5 Liderlər Cədvəli, konfeti və Web Audio API musiqi/səs effektləri (səsi açıb-bağlama düyməsi ilə).
- **Reconnect Dəstəyi:** Oyunçunun interneti qısa müddətə kəsilsə belə, eyni adla qaldığı yerdən (xalı qorunmaqla) oyuna davam edir.

---

## 10 Videonu `public/videos/` Qovluğuna Necə Atmalı?
1. 10 ədəd (tövsiyə olunan uzunluq: **10 saniyə**, format: `.mp4`) video faylınızı hazırlayın.
2. Faylları aşağıdakı adlarla birbaşa `public/videos/` qovluğunun içinə köçürün:
   - `public/videos/1.mp4` (1-ci sual)
   - `public/videos/2.mp4` (2-ci sual)
   - ...
   - `public/videos/10.mp4` (10-cu sual)
3. Əgər hər hansı sualın videosu hələ əlavə olunmayıbsa, sistem xəta vermir — yerində avtomatik 10 saniyəlik **Video Placeholder** animasiyası işləyir.

---

## `questions.json` Faylını Necə Redaktə Etməli?
Suallar `public/videos/questions.json` faylında saxlanılır. Hər sual obyekti bu sahələrdən ibarətdir:

```json
{
  "id": 1,
  "question": "Videoda gördüyünüz məşhur tarixi abidə hansı şəhərdə yerləşir?",
  "videoUrl": "/videos/1.mp4",
  "videoDuration": 10,
  "timeLimit": 15,
  "points": 1000,
  "options": ["Bakı", "Şəki", "Gəncə", "Naxçıvan"],
  "correctIndex": 0
}
```

- `question`: Proyektor ekranında görünəcək sual mətni.
- `videoUrl`: Video faylının yolu (məsələn, `/videos/1.mp4`).
- `videoDuration`: Videonun/placeholder-in saniyə ilə müddəti (standart: `10`).
- `timeLimit`: Cavab vermə müddəti (saniyə ilə, standart: `15`).
- `options`: 4 cavab variantı (`0` -> Qırmızı A, `1` -> Göy B, `2` -> Sarı C, `3` -> Yaşıl D).
- `correctIndex`: Doğru cavabın indeksi (`0`, `1`, `2` və ya `3`).

> **Qeyd:** Dəyişiklikləri etdikdən sonra serveri yenidən başlatmağa ehtiyac yoxdur — növbəti dəfə **Oyunu Başlat** basıldıqda `questions.json` yenidən oxunur.

---

## İşə Salma
```bash
npm install
npm start
```

- **Aparıcı / Proyektor ekranı:** `http://localhost:3000/host`
- **Oyunçu ekranı:** `http://localhost:3000/` (və ya ekrandakı QR kodu skan edin)
