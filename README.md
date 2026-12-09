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
| 1–7 | bütün üzlərə həmin geyimi ver (v1 sırası, 7 = Günəş) |
| E | elflər rejimi (3 elf variantı bərabər paylanır) |
| , . | bütün geyimlər üzrə əvvəlki / sonrakı |
| 0 | təsadüfi geyimə qayıt |
| B | arxa fon dəyişimi (qarlı Azercell səhnəsi) |
| H | kömək |
| K | kamera həmişə açıq (yan səhnə), aşağıya bax |

Sol yuxarıda mausu aparanda görünən kiçik ayarlar düyməsi eyni əməliyyatları verir (v3).

## Kamera həmişə açıq (v3.2, KIOSK)

Kiçik kamera düyməsi (ekranın kənarı, orta hissə) və ya **K** düyməsi rejimi açıb-bağlayır. Standart: söndürülüb. Vəziyyət brauzerdə (`localStorage`, açar `nycam.aon`) saxlanır.

- **Açıq:** kamera, üz tapma və geyimlər hər zaman işləyir. Boş səhnələr (Plaza, şaxta baba, yolka) çıxmır, kliklə səhnə dəyişmir. Ekranın sağ tərəfində (eninin ~26 %-i) çərçivəli yan səhnə var: kiçik süjetlər (vignette) hər ~40 saniyədən bir yumşaq keçidlə dəyişir. Üz və ya geyim yan səhnəyə çatanda səhnə solur, sahə boşalandan 1,5 s sonra qayıdır. Şaquli (portrait) ekranda yan səhnə aşağıda zolaq olur. Səhnə logo və geri sayım lövhələrinin üstünə düşmür.
- **Söndürülüb:** əvvəlki davranış tam qayıdır (boş səhnələr, klik ilə səhnə dəyişimi). Kamera düymə ilə yenidən başlamır.
- **Düymənin görünməsi:** normal rejimdə kursorla birlikdə 3 s sonra solur. `?kiosk=1` rejimində düymə gizlidir, yalnız yerinin üstünə mausu aparanda və ya Tab ilə fokus alanda görünür; `?kiosk=1&aon=1` ilə isə qalıcı görünür (kursor ilə solur).
- **URL:** `?aon=1` rejimi açıq başladır, `?aon=0` söndürülü, `?aonside=left` yan səhnəni sola qoyur (düymə sağ kənara keçir). Test: `?aonrot=<san>` dəyişmə intervalı, `?aonmods=a,b` süjet siyahısı.
- Süjet modullarının yazılması: `js/aon/CONTRACT.md`. Siyahı: `js/aon/manifest.js`.

## Günəş effekti

Başı keçəl görünən adamın başı üstündə parlaq qızılı günəş halosu, fırlanan şüalar və "Günəş kimi parlaq ☀" yazısı çıxır. Bu **oyun xarakterli evristikadır**: alın dərisinin rəngi ilə alnın üstündəki zolağın rəngi 10 ardıcıl aşkarlamada oxşardırsa, üz "keçəl" sayılır. Çox qısa və ya açıq rəngli saç yanlış işə sala bilər. Əlavə model və ya API yoxdur. Hədlər `js/config.js` içində (`baldDist`, `baldLum`, `baldFrames`).

## Arxa fon dəyişimi

Göndərilib (B düyməsi, susmaya görə söndürülüb). MediaPipe ImageSegmenter ilə qarlı bənövşəyi səhnə. Emal 30 aşkarlamanın orta müddəti 33 ms-dən çox olarsa avtomatik söndürülür və yenidən qoşulmur.

## Texniki quruluş

- `index.html`, `css/app.css`, `js/` (ES modullar): `app.js` (kamera, döngü, UI), `tracker.js` (üz izləmə), `costumes.js` (geyimlər), `effects.js` (qar, işıq çərçivəsi, səhnə), `config.js`.
- Bir canvas: video kadrı güzgülənərək `cover` ilə canvas-a çəkilir, geyimlər eyni koordinatda çəkilir. Aşkarlama 640 px genişlikdə, hər 2-ci kadrda. GPU delegate, alınmasa CPU.
- `assets/*.svg` – özümüz çəkdiyimiz geyimlər (yükləmədə bir dəfə rasterləşir).
- Vendor (internetdən asılı deyil): `vendor/tasks-vision/` (`@mediapipe/tasks-vision` **0.10.14**: `vision_bundle.mjs` (əsas axın), `vision_bundle_classic.js` (eyni paketin CJS bundle-ı, worker üçün) + 4 wasm faylı), `models/face_landmarker.task`, `models/selfie_segmenter.tflite`, `fonts/` (Inter, OFL lisenziya, ə ı ş ğ ç ö ü dəstəklənir).
- **Rejim: tam vendor.** Əgər `models/` və ya `vendor/` faylı tapılmasa, proqram avtomatik olaraq jsDelivr (kitabxana) və Google storage (model) ünvanına keçir (`js/config.js`).

## v2 mühərriki (engine)

- 10 üzə qədər, 2.5D: hər üzün 3D pozası (MediaPipe transformation matrix) hesablanır, geyim hissələri adlandırılmış nöqtələrə (`js/pose.js` → `ANCHORS`) 3 nöqtəli affine ilə bağlanır (`js/render.js`). Bədən geyimi üzləri örtmür (üz ovalı kəsilir).
- Aşkarlama ayrıca işçidə (classic Web Worker, `js/worker.js` + `js/detector_core.js`) gedir; işləməsə avtomatik əsas axına keçir. Uzaq üzlər üçün kadr kafel-kafel (tile) və hər üz üçün ROI ilə yoxlanır: 1920x1080 kadrda ~60 px enində üz tapılır (headless testdə ~1.6 s), 40 px tapılmır.
- Keyfiyyət idarəçisi (governor, səviyyə 0-3) yavaş cihazda kafel sıxlığını, ROI sayını, tam kadr ölçüsünü azaldır; `?debug=1` səviyyəni və ms-ləri göstərir.
- Saat məntiqi UTC + sabit +04:00 (Bakı). 04:00 yenilənməsi Yeni il gecəsi (hədəf −10 dəq .. +6 saat) atlanır.

**Uzaq üz həddi (ölçülüb):** headless testdə 1920x1080 kadrda üz eni (gicgah-gicgah) 60 px olanda tapılır, 40 px olanda tapılmır. Tipik 1080p veb-kamera (üfüqi görmə bucağı ~78°, fokus ~1185 px) və real üz eni ~15 sm üçün bu təxminən **3 metr** məsafədir (100 px ≈ 1.8 m, 130 px ≈ 1.4 m). Qərar: ayrıca `FaceDetector` taskı ilə kiçik kafel taraması (review M5, variant 1) **əlavə edilmədi**, çünki mövcud landmarker kafel taraması artıq 60 px-ə çatır və ofis monitoru qarşısında insanlar adətən 1-3 m-dədir. Daha uzaq (40 px, ~4.5 m) lazım olsa, o variant ayrıca iş kimi əlavə oluna bilər.

**Göz vurma yoxlaması (kioskda bir dəfə):** kameraya baxıb **sol** gözünüzü vurun. Ulduz sizin sol gözünüzdə (güzgü rejimində ekranın sağ tərəfində) görünməlidir. Səhv gözdə görünsə, ünvana `?wink=swap` əlavə edin.
*Wink check (once at the kiosk): wink your LEFT eye at the camera. The star must appear on your own left eye (screen right in mirror mode). If it shows on the wrong eye, add `?wink=swap` to the URL.*

**Statik üz (poster, şəkil) basdırılması:** 45 s ərzində yeri, ölçüsü və mimikası dəyişməyən üz yavaşca sönür və ekran boş rejimə keçir; yenidən tərpənəndə qayıdır. `?ghost=0` söndürür, `?ghost=<saniyə>` müddəti dəyişir.

Yeni klaviatura: <kbd>E</kbd> elflər rejimi, <kbd>,</kbd> / <kbd>.</kbd> əvvəlki / sonrakı geyim, <kbd>Esc</kbd> tam ekrandan çıxır və ayarlar kartını açır. Tam ekranda sağ yuxarıda dəyirmi "X" düyməsi (mausu tərpədəndə görünür, 3 s sonra gizlənir). Hərflər `e.code` ilə oxunur (Azərbaycan/kiril klaviaturada da işləyir).

URL parametrləri:

| parametr | nə edir |
|---|---|
| `?src=<yol/URL>` | kamera əvəzinə şəkil/video |
| `?debug=1` | landmark nöqtələri, qutular, FPS, detector rejimi, səviyyə, iş sayları |
| `?mock=N` (1-10), `?mock=far&size=60` | model olmadan sintetik üzlər (render/perf testi) |
| `?costume=all` | geyimlər hər 2 s dövr edir |
| `?worker=0` / `?worker=1` | aşkarlamanı əsas axında / işçidə məcburi işlət |
| `?kiosk=1` | X düyməsi yoxdur, ilk klikdə tam ekrana qayıdır |
| `?scene=<ad>&idle=1` | bir səhnəni və boş rejimi məcburi göstər |
| `?fakeTime=2026-12-31T23:58:50+04:00` | saatı test üçün sürüşdür |
| `?elfparty=1`, `?mockYaw=30`, `?smile=all`, `?slow=40` | QA köməkçiləri |

`file://` ilə açmaq yalnız test üçündür və Edge/Chrome `--allow-file-access-from-files` bayrağı tələb edir (ES modul + worker). Real istifadə Render (HTTPS) üzərindədir.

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

## v3: brend görünüşü (Azercell guideline)

Rənglər, şrift, loqo qaydaları `js/theme.js` (canvas kodu üçün) və `css/app.css` (`--az-*` dəyişənləri) içindədir. Hex yalnız bu cədvəldəki dəyərlərdir. Qradiyent, qaranlıq tema və parıltı yoxdur; istisna yalnız loqo qutusunun ətrafında gəzən işıqdır (aşağıya bax).

| Token | Dəyər | İstifadə |
|---|---|---|
| `--az-primary` | `#5C2483` | mətn, düymə, ikon |
| `--az-mid` | `#7C6EB0` | hover, nazik haşiyə |
| `--az-blue` | `#00B0DB` | axtarış / tapılma vəziyyəti, loqo işığı |
| `--az-silver` | `#EDEDED` | fon |
| `--az-white` | `#FFFFFF` | kartlar, pill-lər |
| `--az-hl-yellow`, `--az-hl-orange`, `--az-hl-green` | `#EBBD00`, `#EA5B0C`, `#BCCF00` | yalnız kiçik vurğu (məs. kamera xətası nöqtəsi) |
| `--az-unit` | ekranın hündürlüyü / 24 | şəbəkə vahidi, kənar boşluq = 2 vahid |
| Yazı ölçüsü | Y = 2.2vh, 2Y = 4.4vh, 4Y = 8.8vh | kiçik / orta / başlıq |

Çəkilər 400 / 700 / 900, başlıq sətir hündürlüyü 1.15. Loqo qutusu sağ aşağıda, loqo şəkli ən azı 60 px və 1.6 vahid, ətrafında 0.5 hündürlük boş yer; altında nazik xətt və "Security Department" yazısı. Sol aşağıda vəziyyət pill-i (`#status`): `body[data-boot]` və `body[data-detect]` nöqtənin formasını dəyişir.

**Lota Grotesque.** Fayllar brend komandasından alınmayıb. Bu kompüterdə şrift sistemə quraşdırılıb və `font-family` onu tapır; başqa kompüterdə Arial işləyir. Fayllar gələndə: `fonts/` qovluğuna `lota-regular.woff2`, `lota-bold.woff2`, `lota-black.woff2` qoyun və `css/app.css` başındakı üç `@font-face` sətrinin ətrafındakı şərh işarələrini silin. Sonra `node test/p1_brand_check.mjs` işlədin.

**Loqo işığı.** Loqo şəkli toxunulmazdır; işıq qutunun xaricində 7 saniyəlik dövrə ilə gəzir. `prefers-reduced-motion` və `?calm=1` zamanı gəzinti yoxdur, yalnız zəif halo qalır.

**Debug paneli.** Standart olaraq gizlidir. `?debug=1` və ya D düyməsi ilə sol aşağıda açılır, `?kiosk=1` ilə heç vaxt görünmür (portret və 600 px-dən dar ekranda da gizlidir).

### Sahibin 15 dəqiqəlik kiosk yoxlaması (P1 hissəsi)

1. Səhifəni `?kiosk=1` ilə tam ekranda açın. Debug paneli görünməməlidir; konsolda `__nycam.motion.calm` `false` olmalıdır.
2. Fon Silver (açıq boz), mətn bənövşəyi olmalıdır; qaranlıq sahə və rəngli parıltı olmamalıdır.
3. 3 metrdən oxuyun: başlıq, "Başla" düyməsi, sol aşağıdakı vəziyyət yazısı və "Security Department" oxunmalıdır.
4. Loqo qutusunun ətrafında bir işıq yavaş dövr edir (təxminən 7 saniyə). Başqa heç nə parlamır.
5. Kameranı açıb bağlayın: sol aşağıda "Kamera açılmır" və narıncı kvadrat; qayıdanda nöqtə dəyişir.
6. Windows-da "Animasiyaları göstər" söndürülübsə işıq dövr etmir, yalnız zəif halo görünür.
7. (P2 və CAMERA_FIX öz bəndlərini bura əlavə edəcək.)
