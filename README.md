# Azercell · Yeni il güzgüsü 2027

Ofisdəki böyük monitor üçün Yeni il kamerası. Kameranın qarşısına kimsə gələndə proqram üzü avtomatik tapır və ona bayram geyimi geyindirir: Şaxta baba (papaq + saqqal), Maral (buynuzlar + qırmızı burun), Elf (papaq, qulaqlar, yanaqlar), Qar adamı (silindr papaq + yerkökü burun), 2027 ulduzu (eynək + kəpənək qalstuk), İşıqlar şahı (tac). Hər kəsə təsadüfi geyim düşür və üz izlənildiyi müddətdə dəyişmir. Kimsə yoxdursa ekranda qar, "Yeni iliniz mübarək!", "2027" və 2027-ə qədər geri sayım göstərilir.

Əlavə: foto an (3-2-1 və PNG), gülümsəyəndə qar partlayışı, "Günəş" effekti (oyun xarakterli, aşağıya bax), istəyə görə arxa fon dəyişimi.

## Məxfilik

- Kamera görüntüsü **yalnız brauzerdə** işlənir, heç bir serverə göndərilmir, heç yerdə yazılmır.
- Üz tanıma yoxdur. Ekrandakı yazılar adlar yox, ümumi geyim adlarıdır ("Maral", "Elf" və s.).
- Saytda backend yoxdur, tam statikdir. Şəkillər yalnız siz S/P düyməsini basanda kompüterə endirilir.

## Necə işə salmaq

Kamera yalnız təhlükəsiz kontekstdə (HTTPS və ya `localhost`) işləyir. Ən asanı Render-də yerləşdirməkdir (aşağıya bax). Lokal yoxlamaq üçün istənilən statik server kifayətdir (məsələn `python -m http.server` qovluqda), sonra `http://localhost:8000` açın. `file://` ilə ES modullar Chromium-da bloklanır.

1. Saytı Chrome/Edge-də açın, **Başla** düyməsini basın (kamera və tam ekran üçün klik lazımdır).
2. Kamera sorğusunda **İcazə ver** seçin ("həmişə" seçimi saxlanırsa, yenidən yükləmədən sonra özü başlayır).
3. Monitor yuxu rejiminə düşməsin: Windows güc ayarlarında "Ekranı heç vaxt söndürmə". Proqram öz tərəfindən Screen Wake Lock istəyir.

Davamlılıq: kamera ayrılsa avtomatik yenidən qoşulur; 10 saniyə kadr emal olunmasa kamera və model yenidən başladılır; səhifə hər gecə 04:00-da özü yenilənir; 3 saniyə sonra kursor və menyu gizlənir. 2027-01-01 00:00-dan (Bakı vaxtı, UTC+4) sonra sayğac təbrik mesajına keçir.

## Klaviatura

| Düymə | İş |
|---|---|
| F | tam ekran |
| M | güzgü rejimi |
| P | foto an: 3-2-1, PNG endirilir və 5 saniyə ekranda göstərilir |
| S | dərhal şəkil (PNG) |
| 1–7 | bütün üzlərə həmin geyimi ver (7 = Günəş) |
| 0 | təsadüfi geyimə qayıt |
| B | arxa fon dəyişimi (qarlı Azercell səhnəsi) |
| A | səs effektləri (susmaya görə söndürülüb) |
| H | kömək |

Sağ aşağıda mausu aparanda görünən kiçik ⚙ düyməsi eyni əməliyyatları verir.

## Günəş effekti

Başı keçəl görünən adamın başı üstündə parlaq qızılı günəş halosu, fırlanan şüalar və "Günəş kimi parlaq ☀" yazısı çıxır. Bu **oyun xarakterli evristikadır**: alın dərisinin rəngi ilə alnın üstündəki zolağın rəngi 10 ardıcıl aşkarlamada oxşardırsa, üz "keçəl" sayılır. Çox qısa və ya açıq rəngli saç yanlış işə sala bilər. Əlavə model və ya API yoxdur. Hədlər `js/config.js` içində (`baldDist`, `baldLum`, `baldFrames`).

## Arxa fon dəyişimi

Göndərilib (B düyməsi, susmaya görə söndürülüb). MediaPipe ImageSegmenter ilə qarlı bənövşəyi səhnə. Emal 30 aşkarlamanın orta müddəti 33 ms-dən çox olarsa avtomatik söndürülür və yenidən qoşulmur.

## Texniki quruluş

- `index.html`, `css/app.css`, `js/` (ES modullar): `app.js` (kamera, döngü, UI), `tracker.js` (üz izləmə), `costumes.js` (geyimlər), `effects.js` (qar, işıq çərçivəsi, səhnə), `config.js`.
- Bir canvas: video kadrı güzgülənərək `cover` ilə canvas-a çəkilir, geyimlər eyni koordinatda çəkilir. Aşkarlama 640 px genişlikdə, hər 2-ci kadrda. GPU delegate, alınmasa CPU.
- `assets/*.svg` – özümüz çəkdiyimiz geyimlər (yükləmədə bir dəfə rasterləşir).
- Vendor (internetdən asılı deyil): `vendor/tasks-vision/` (`@mediapipe/tasks-vision` **0.10.14**: `vision_bundle.mjs` + 4 wasm faylı), `models/face_landmarker.task`, `models/selfie_segmenter.tflite`, `fonts/` (Inter, OFL lisenziya, ə ı ş ğ ç ö ü dəstəklənir).
- **Rejim: tam vendor.** Əgər `models/` və ya `vendor/` faylı tapılmasa, proqram avtomatik olaraq jsDelivr (kitabxana) və Google storage (model) ünvanına keçir (`js/config.js`).

## Test rejimi

- `?src=<yol və ya URL>` kameranı şəkil/video ilə əvəz edir (`?src=test` = `test/face.jpg`). Şəkil üçün də artan zaman damğası verilir.
- `?debug=1` landmark nöqtələrini, qutunu, FPS və aşkarlama müddətini çəkir.
- `test/` qovluğu: bax `test/README.md`. `window.__nycam` avtomatik yoxlama üçün vəziyyəti verir.

## Logo

Rəsmi Azercell loqosu `assets/logo.webp` faylıdır və küncdə göstərilir. Fayl yoxdursa mətn yazısı ("Azercell") ehtiyat kimi çıxır. Fayl adını `logo.webp` saxlayın.

## Render-ə necə qoymaq

1. Layihəni GitHub repozitoriyasına push edin (`https://github.com/MrHerc/FaceCell`).
2. Render → **New** → **Blueprint** → həmin repozitoriyanı seçin. `render.yaml` avtomatik oxunur (Static Site `newyear-cam`, `staticPublishPath: .`).
3. Deploy bitəndən sonra Render-in HTTPS ünvanını kioskda açın. `render.yaml` başlıqları: `Permissions-Policy: camera=(self), microphone=()`, `index.html` üçün `no-cache`, `vendor/`, `models/`, `fonts/` üçün uzun keş. CSP əlavə edilməyib (MediaPipe wasm və worker tələb edir).

(Alternativ: New → Static Site, publish directory `.`, build command boş.)

## Məlum məhdudiyyətlər

- 2D geyimlər üzün dönməsini (yaw) izləmir; kəskin yan baxışda papaq bir az "üzə" bilər.
- Kamera ilə real test (icazə, sürət) kiosk kompüterində ayrıca aparılmalıdır.
