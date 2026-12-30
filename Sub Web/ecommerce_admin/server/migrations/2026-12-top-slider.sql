-- Top Slider Management. Additive only: creates new tables, touches nothing that exists.
-- Safe to run more than once. DATETIME columns hold UTC.
CREATE TABLE IF NOT EXISTS top_slides (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(150) NOT NULL,
  status      ENUM('draft','active','inactive') NOT NULL DEFAULT 'draft',
  sort_order  INT NOT NULL DEFAULT 0,
  start_at    DATETIME NULL,
  end_at      DATETIME NULL,
  content     JSON NOT NULL,
  updated_by  VARCHAR(190) NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_top_slides_name (name),
  KEY idx_top_slides_status_order (status, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS top_slider_settings (
  id          TINYINT UNSIGNED NOT NULL,
  settings    JSON NOT NULL,
  updated_by  VARCHAR(190) NULL,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Audit trail; the snapshot is what "restore" brings back. No foreign key on purpose:
-- history must outlive a deleted slide.
CREATE TABLE IF NOT EXISTS top_slider_history (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  action      VARCHAR(30) NOT NULL,
  slide_id    INT UNSIGNED NULL,
  label       VARCHAR(190) NOT NULL DEFAULT '',
  snapshot    JSON NULL,
  admin_name  VARCHAR(190) NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_top_slider_history_slide (slide_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
