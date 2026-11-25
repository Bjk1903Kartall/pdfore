# Kurallar ve Talimatlar

Kullanıcı ile iletişim kurarken **HER ZAMAN TÜRKÇE** konuşulmalıdır. Kesinlikle İngilizce veya başka bir dil kullanılmamalıdır. Yanıtlar, açıklamalar, güncellemeler ve her türlü iletişim sadece Türkçe olmalıdır.

## 🛑 AJAN DAVRANIŞ KURALLARI (KESİN VE TAVİZ VERİLEMEZ)

**EN ÖNEMLİ KURAL:** Kullanıcı AÇIKÇA ONAY VERMEDEN hiçbir yapay zeka ajanının kendi inisiyatifiyle işlem yapması, dosya değiştirmesi veya kod yazması KESİNLİKLE YASAKTIR. Bu kuralları çiğnemeyeceksin.

1.  **Kod Yazma Yasağı:** Kullanıcı "kod yaz", "değişikliği yap", "uygula" gibi bir talimat vermeden hiçbir dosyada kod yazılamaz veya değiştirilemez.
2.  **server.ts Hassasiyeti:** `server.ts` dosyasına kullanıcının haberi ve doğrudan onayı olmadan KİMSE EL SÜRMEYECEK.
3.  **İşlem Yasağı:** Plan yapılsa bile uygulanmadan önce her zaman "Bu değişiklikleri yapmamı onaylıyor musunuz?" diye sorulacak ve onay beklenecek.

## 🛑 KRİTİK KORUMA ALANLARI (MÜHÜRLÜDÜR)

**DİKKAT!** Aşağıdaki bölümler hatasız çalışmaktadır ve **MÜHÜRLENMİŞTİR**. Başka bir aracı tamir ederken veya yeni özellik eklerken bu alanlardaki mantığa, akışa ve koda **ASLA DOKUNMA**, değiştirmeye çalışma!

1.  **Merge PDF / PDF Birleştirme:** Bu aracın tüm çalışma mantığı, dosya sıralaması ve birleştirme süreci kusursuzdur. Bozma!
2.  **Sanal Klasör (Workspace):** Dosyaların çalışma alanına düşme, sürükle-bırak ve genel yönetim mantığı mühürlüdür.
3.  **QR Çoklu Yükleme (20 Dosya):** Home ve ToolView üzerindeki QR polling ve indirme mekanizması dokunulmazdır.
4.  **300 DPI Standartları:** Sistem genelindeki yüksek kalite (300 DPI) ayarları ve metadata enjeksiyonu korunmalıdır.

**NOT:** Bu kuralı okumadan ve anlamadan herhangi bir dosyada değişiklik yapmak kesinlikle yasaktır!
