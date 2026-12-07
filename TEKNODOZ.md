# Teknodoz Remote

Teknodoz Remote, açık kaynak [RustDesk](https://github.com/rustdesk/rustdesk) (AGPL-3.0) üzerine kurulu, markalı bir uzaktan masaüstü istemcisidir. Bu fork'un kaynak kodu AGPL gereği açıktır.

- **Site / indirmeler:** https://remote.ortakofis.org
- **Tarayıcıdan bağlan:** https://remote.ortakofis.org/web
- **Sunucu:** `rustdesk.ortakofis.org` (hbbs/hbbr, self-hosted)

## Upstream'den farklar

| Alan | Dosya | Değişiklik |
|---|---|---|
| Sunucu + key + API + uygulama adı | `src/teknodoz.rs`, `src/common.rs` (1 satır hook) | `rustdesk.ortakofis.org`, public key ve hesap/adres defteri API'si `https://remote-api.ortakofis.org` (lejianwen/rustdesk-api) varsayılan; `APP_NAME = TeknodozRemote` (custom-client modu → upstream güncelleyici kapalı) |
| Android kimliği | `flutter/android/app/build.gradle`, `AndroidManifest.xml` | `applicationId com.teknodoz.remote`, etiket "Teknodoz Remote" (RustDesk ile yan yana kurulabilir) |
| İkon / logo | `flutter/android/.../mipmap-*`, `flutter/assets/icon.*`, `flutter/assets/logo.png`, `flutter/windows/runner/resources/app_icon.ico`, `res/*` | Teknodoz O + ^ ikonu, wordmark logo (`res/teknodoz-logo.svg`) |
| Tema | `flutter/lib/common.dart` (MyTheme.accent/button) | Marka mavisi `#2D89FA` |
| Güncelleme | `flutter/lib/teknodoz/update_check.dart` + hook'lar | Açılışta `remote.ortakofis.org/api/update` kontrolü, "Güncelle" ile indirme; Ayarlar → Hakkında → "Güncellemeleri denetle" |
| Masaüstü menü çubuğu | `flutter/lib/teknodoz/desktop_menu_bar.dart`, `desktop/pages/desktop_home_page.dart` | Dosya (Ayarlar, Ağ, Güvenlik, Çıkış) · Düzen (Kimlik/Parola kopyala) · Yardım (Güncellemeleri denetle, site, tarayıcıdan bağlan, kaynak kodu, Hakkında ve emeği geçenler) |
| Alt menü | `flutter/lib/teknodoz/devices_page.dart`, `mobile/pages/home_page.dart` | "Cihazlarım" sekmesi (son/favori/keşfedilen cihazlar) |
| CI | `.github/workflows/teknodoz-release.yml` | `td-N` tag'i → upstream build matrisi → GitHub Release |

## Sürüm çıkarma

1. `flutter/lib/teknodoz/update_check.dart` içinde `kTeknodozBuild` değerini 1 artır (görünen sürüm `1.0.<build>` olur).
2. Commit + `git tag td-<build>` + `git push origin td-<build>`.
3. Actions bitince Release'te `rustdesk-<ver>-x86_64.exe` ve `rustdesk-<ver>-aarch64-signed.apk` oluşur; remote.ortakofis.org otomatik olarak bu sürümü sunar ve uygulamalar güncellemeyi görür.

## Android imzalama (bir kerelik)

İmzasız APK Android'e kurulmaz. Anahtar yalnızca senin bilgisayarında üretilir; şifreler GitHub Secrets'a doğrudan `gh` ile girilir:

```powershell
keytool -genkeypair -v -keystore teknodoz-remote.jks -alias teknodoz -keyalg RSA -keysize 4096 -validity 10000
[Convert]::ToBase64String([IO.File]::ReadAllBytes("teknodoz-remote.jks")) | gh secret set ANDROID_SIGNING_KEY -R izmgamestudios/teknodoz-remote
gh secret set ANDROID_ALIAS -R izmgamestudios/teknodoz-remote --body teknodoz
gh secret set ANDROID_KEY_STORE_PASSWORD -R izmgamestudios/teknodoz-remote
gh secret set ANDROID_KEY_PASSWORD -R izmgamestudios/teknodoz-remote
```

`teknodoz-remote.jks` dosyasını ve şifreleri güvenli bir yerde yedekle: kaybedilirse güncellemeler mevcut kurulumların üstüne yüklenemez.

## Bilinen sınırlar

- Windows exe kod-imzasız → ilk çalıştırmada SmartScreen uyarısı ("Yine de çalıştır").
- Android "Ekranı paylaş" servisi yeniden başlatmadan sonra elle başlatılmalı (Android kısıtı).
- Upstream "Powered by RustDesk" ibaresi AGPL atfı olarak korunur.
