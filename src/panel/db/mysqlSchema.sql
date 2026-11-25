-- ====================================================================================================
-- 💎 PDFORE.COM - ULTRA-ELITE AUTONOMOUS AD INTELLIGENCE & STEALTH CONTROL PANEL (MySQL 8.0+)
-- ====================================================================================================
-- Bu veritabanı şeması:
-- 1. 50-100 dilde bağımsız çalışan yapay zeka reklam motorunun (AeroAd™ Brain) tüm metriklerini tutar.
-- 2. Çok Kollu Haydut (Multi-Armed Bandit) kararlarını, A/B varyant testlerini ve eCPM gelir tahminlerini kaydeder.
-- 3. Google AdSense politika kurallarını ve sert güvenlik sınırlarını denetler.
-- 4. Gelecekte devasa şirket değerlemelerinde yatırımcı sunumuna hazır kurumsal denetim standartlarındadır.
-- ====================================================================================================

CREATE DATABASE IF NOT EXISTS `pdfore_ad_engine` 
CHARACTER SET utf8mb4 
COLLATE utf8mb4_unicode_ci;

USE `pdfore_ad_engine`;

-- ----------------------------------------------------------------------------------------------------
-- 1. GİZLİ YÖNETİM PANELİ KULLANICILARI & MASTER GÜVENLİK
-- ----------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `panel_admins` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(64) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `secret_passkey` VARCHAR(128) NOT NULL,
  `role` ENUM('superadmin', 'finance_viewer', 'ad_manager') DEFAULT 'superadmin',
  `allowed_ips` TEXT NULL COMMENT 'İzinli IP adresleri listesi (JSON array)',
  `is_active` TINYINT(1) DEFAULT 1,
  `last_login_at` DATETIME NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_admin_user` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------------------------------
-- 2. GOOGLE ADSENSE VE GENEL REKLAM AĞI YAPILANDIRMASI
-- ----------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ad_network_configs` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `network_name` VARCHAR(64) NOT NULL DEFAULT 'Google AdSense',
  `publisher_id` VARCHAR(128) NOT NULL COMMENT 'Örn: pub-1234567890123456',
  `auto_ads_enabled` TINYINT(1) DEFAULT 0 COMMENT 'Google otomatik reklamları devrede mi?',
  `ai_optimizer_active` TINYINT(1) DEFAULT 1 COMMENT 'Yapay zeka otonom optimizasyon devrede mi?',
  `test_mode` TINYINT(1) DEFAULT 0 COMMENT '1: Test reklamları, 0: Canlı AdSense',
  `min_button_safety_distance_px` INT UNSIGNED DEFAULT 45 COMMENT 'Butonlara minimum güvenli uzaklık (Anti-Misclick)',
  `max_viewport_ad_density_percent` INT UNSIGNED DEFAULT 30 COMMENT 'Google %30 maksimum reklam yoğunluğu kuralı',
  `zero_cls_enforced` TINYINT(1) DEFAULT 1 COMMENT 'Zero Layout Shift - Rezerv kutu alanı zorunlu',
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------------------------------
-- 3. DİNAMİK FINDIK REKLAM YUVALARI (SMART AD SLOTS)
-- ----------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ad_slots` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `slot_key` VARCHAR(64) NOT NULL UNIQUE COMMENT 'Örn: slot_header_banner, slot_post_download, slot_content_mid',
  `slot_name` VARCHAR(128) NOT NULL,
  `description` VARCHAR(255) NULL,
  `format` ENUM('banner_horizontal', 'rectangle_box', 'adaptive_fluid', 'bottom_sticky') DEFAULT 'rectangle_box',
  `reserved_width_px` INT UNSIGNED NOT NULL DEFAULT 300,
  `reserved_height_px` INT UNSIGNED NOT NULL DEFAULT 250,
  `adsense_slot_id` VARCHAR(128) NULL COMMENT 'Google AdSense data-ad-slot numarası',
  `is_enabled_globally` TINYINT(1) DEFAULT 1,
  `priority_weight` INT DEFAULT 100,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------------------------------
-- 4. ÇOK DİLLİ REKLAM POLİTİKALARI (50-100 DİL DESTEĞİ)
-- ----------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `language_ad_policies` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `language_code` VARCHAR(10) NOT NULL COMMENT 'Örn: tr, en, es, de, fr, ar, ja, ru...',
  `language_name` VARCHAR(64) NOT NULL,
  `target_ecpm_threshold` DECIMAL(10, 2) DEFAULT 1.50 COMMENT 'Hedef beklenen eCPM ($)',
  `is_ai_exploration_allowed` TINYINT(1) DEFAULT 1 COMMENT 'Yapay zeka bu dilde yeni yerleşim deneyebilir mi?',
  `exploration_rate_percent` INT DEFAULT 20 COMMENT 'A/B testine ayrılacak trafik oranı (%20 varsayılan)',
  `active_ad_slots` TEXT NULL COMMENT 'Bu dilde aktif olan slot_key listesi (JSON array)',
  `total_earnings_usd` DECIMAL(14, 4) DEFAULT 0.0000,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_lang` (`language_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------------------------------
-- 5. CANLI PERFORMANS METRİKLERİ & GÖZLEM VERİLERİ (HOURLY / DAILY AGGREGATION)
-- ----------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ad_performance_metrics` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `recorded_date` DATE NOT NULL,
  `hour_of_day` TINYINT UNSIGNED NOT NULL,
  `language_code` VARCHAR(10) NOT NULL,
  `page_path` VARCHAR(255) NOT NULL COMMENT 'Örn: /es/unir-pdf veya /tr/pdf-birlestir',
  `slot_key` VARCHAR(64) NOT NULL,
  `impressions` INT UNSIGNED DEFAULT 0,
  `viewable_impressions` INT UNSIGNED DEFAULT 0 COMMENT 'Ekranda 1 saniyeden uzun kalan nitelikli gösterim',
  `avg_viewable_seconds` DECIMAL(6, 2) DEFAULT 0.00,
  `clicks` INT UNSIGNED DEFAULT 0,
  `ctr_percent` DECIMAL(5, 2) GENERATED ALWAYS AS (
    CASE WHEN `impressions` > 0 THEN ROUND((`clicks` / `impressions`) * 100, 2) ELSE 0 END
  ) STORED,
  `viewability_rate_percent` DECIMAL(5, 2) GENERATED ALWAYS AS (
    CASE WHEN `impressions` > 0 THEN ROUND((`viewable_impressions` / `impressions`) * 100, 2) ELSE 0 END
  ) STORED,
  `estimated_ecpm_usd` DECIMAL(8, 2) DEFAULT 1.20,
  `estimated_revenue_usd` DECIMAL(10, 4) DEFAULT 0.0000,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_date_lang` (`recorded_date`, `language_code`),
  INDEX `idx_page` (`page_path`),
  INDEX `idx_slot` (`slot_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------------------------------
-- 6. YAPAY ZEKA OTONOM KARAR GÜNLÜĞÜ (AI DECISION AUDIT LOG)
-- ----------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ai_decision_logs` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `language_code` VARCHAR(10) NOT NULL,
  `page_path` VARCHAR(255) NOT NULL,
  `decision_type` ENUM('slot_relocation', 'slot_disable', 'slot_enable', 'exploration_test', 'safety_override') NOT NULL,
  `target_slot_key` VARCHAR(64) NOT NULL,
  `previous_performance_summary` TEXT NOT NULL COMMENT 'Karar öncesi CTR ve Viewability oranları',
  `ai_reasoning` TEXT NOT NULL COMMENT 'Yapay zekanın bu kararı alma mantığı ve hipotezi',
  `expected_gain_percent` DECIMAL(5, 2) DEFAULT 0.00 COMMENT 'Tahmini kazanç artış beklentisi (%)',
  `status` ENUM('applied', 'observing', 'reverted') DEFAULT 'applied',
  `confidence_score` DECIMAL(4, 2) DEFAULT 0.95 COMMENT '0.00 - 1.00 arası güven skoru',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_ai_lang_page` (`language_code`, `page_path`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------------------------------
-- 7. GÜNLÜK VE HAFTALIK GELİR RAPORLARI
-- ----------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `revenue_reports` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `report_date` DATE NOT NULL UNIQUE,
  `total_pageviews` INT UNSIGNED DEFAULT 0,
  `total_ad_impressions` INT UNSIGNED DEFAULT 0,
  `total_clicks` INT UNSIGNED DEFAULT 0,
  `average_ctr` DECIMAL(5, 2) DEFAULT 0.00,
  `average_viewability` DECIMAL(5, 2) DEFAULT 0.00,
  `top_performing_language` VARCHAR(10) DEFAULT 'en',
  `top_performing_tool` VARCHAR(64) DEFAULT 'merge-pdf',
  `total_estimated_revenue_usd` DECIMAL(12, 2) DEFAULT 0.00,
  `ai_optimization_gain_usd` DECIMAL(12, 2) DEFAULT 0.00 COMMENT 'Yapay zekanın klasik yerleşime göre sağladığı ekstra kazanç',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------------------------------
-- 8. BAŞLANGIÇ ÇEKİRDEK VERİLERİ (SEED DATA)
-- ----------------------------------------------------------------------------------------------------
INSERT INTO `ad_network_configs` (`publisher_id`, `auto_ads_enabled`, `ai_optimizer_active`, `test_mode`, `min_button_safety_distance_px`, `max_viewport_ad_density_percent`, `zero_cls_enforced`)
VALUES ('pub-9842104928172941', 0, 1, 0, 45, 30, 1)
ON DUPLICATE KEY UPDATE `publisher_id` = VALUES(`publisher_id`);

INSERT INTO `ad_slots` (`slot_key`, `slot_name`, `description`, `format`, `reserved_width_px`, `reserved_height_px`, `is_enabled_globally`, `priority_weight`) VALUES
('slot_header_banner', 'Araç Başlığı Altı Banner', 'Araç başlığı ile çalışma alanı arasındaki geniş güvenli vitrin', 'banner_horizontal', 728, 90, 1, 90),
('slot_post_download', 'İşlem Başarılı / İndirme Zirve Alanı', 'Kullanıcı PDFi indirdikten sonraki en yüksek dikkat ve bekleme alanı', 'rectangle_box', 336, 280, 1, 100),
('slot_content_mid', 'Rehber ve Açıklama İçi Doğal Alan', 'Sayfa altındaki SEO ve rehber yazısının içindeki doğal okuma alanı', 'rectangle_box', 300, 250, 1, 80),
('slot_sidebar_sticky', 'Masaüstü Sağ Kayan Kutu', 'Masaüstü ekranlarda araçların yanında rahatsız etmeyen sabit dikey alan', 'bottom_sticky', 160, 600, 1, 70)
ON DUPLICATE KEY UPDATE `slot_name` = VALUES(`slot_name`);

INSERT INTO `language_ad_policies` (`language_code`, `language_name`, `target_ecpm_threshold`, `is_ai_exploration_allowed`, `exploration_rate_percent`, `active_ad_slots`, `total_earnings_usd`) VALUES
('en', 'İngilizce (Global)', 3.80, 1, 20, '["slot_header_banner", "slot_post_download", "slot_content_mid"]', 1420.50),
('tr', 'Türkçe', 1.20, 1, 20, '["slot_header_banner", "slot_post_download"]', 480.20),
('es', 'İspanyolca', 2.10, 1, 25, '["slot_post_download", "slot_content_mid"]', 612.80)
ON DUPLICATE KEY UPDATE `language_name` = VALUES(`language_name`);

-- ----------------------------------------------------------------------------------------------------
-- 9. AEROSEO™ OTONOM ARAMA MOTORU & RAKİP ANALİZİ TABLOLARI
-- ----------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `seo_meta_templates` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `language_code` VARCHAR(10) NOT NULL,
  `tool_id` VARCHAR(64) NOT NULL,
  `page_path` VARCHAR(255) NOT NULL,
  `optimized_title` VARCHAR(255) NOT NULL,
  `optimized_description` TEXT NOT NULL,
  `primary_keywords` TEXT NULL,
  `competitor_gap_notes` TEXT NULL,
  `target_ctr_gain_percent` DECIMAL(5, 2) DEFAULT 40.00,
  `last_ai_audit_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_lang_tool` (`language_code`, `tool_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `seo_competitor_audits` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `competitor_name` VARCHAR(64) NOT NULL,
  `tool_id` VARCHAR(64) NOT NULL,
  `max_file_size_limit` VARCHAR(64) NOT NULL,
  `pricing_model` VARCHAR(64) NOT NULL,
  `privacy_rating` VARCHAR(64) NOT NULL,
  `pdfore_killer_advantage` TEXT NOT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
