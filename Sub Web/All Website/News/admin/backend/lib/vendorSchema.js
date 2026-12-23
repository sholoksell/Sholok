// Additive, idempotent schema for the multi-vendor platform.
// Only CREATE TABLE IF NOT EXISTS — never alters, drops or truncates existing news tables.
const T = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

const STATUSES = "'draft','submitted','under_review','revision_required','approved','scheduled','published','rejected','archived'";

const TABLES = [
`CREATE TABLE IF NOT EXISTS vendors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_code VARCHAR(24) NULL,
  name VARCHAR(150) NOT NULL,
  contact_person VARCHAR(150) NULL,
  email VARCHAR(255) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  organization VARCHAR(200) NULL,
  vendor_type ENUM('individual_journalist','news_reporter','freelance_journalist','news_agency','media_organization','content_contributor','photojournalist') NOT NULL,
  country VARCHAR(80) NULL, division VARCHAR(80) NULL, district VARCHAR(80) NULL, upazila VARCHAR(80) NULL,
  address TEXT NULL, website VARCHAR(500) NULL, logo VARCHAR(500) NULL,
  password_hash VARCHAR(255) NOT NULL,
  status ENUM('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
  rejection_reason TEXT NULL, suspension_reason TEXT NULL,
  email_verified TINYINT(1) NOT NULL DEFAULT 0, docs_verified TINYINT(1) NOT NULL DEFAULT 0,
  permissions TEXT NULL,
  author_id INT NULL,
  approved_by INT NULL, approved_at DATETIME NULL,
  last_login DATETIME NULL, failed_logins INT NOT NULL DEFAULT 0, locked_until DATETIME NULL,
  reset_token_hash CHAR(64) NULL, reset_expires DATETIME NULL,
  token_version INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vendor_email (email), UNIQUE KEY uq_vendor_mobile (mobile), UNIQUE KEY uq_vendor_code (vendor_code),
  KEY idx_vendor_status (status), KEY idx_vendor_type (vendor_type), KEY idx_vendor_reset (reset_token_hash)
) ${T}`,
`CREATE TABLE IF NOT EXISTS vendor_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_id INT NOT NULL,
  doc_type VARCHAR(40) NOT NULL DEFAULT 'verification',
  file_name VARCHAR(255) NOT NULL, original_name VARCHAR(255) NULL,
  mime_type VARCHAR(100) NULL, size INT NULL,
  verified TINYINT(1) NOT NULL DEFAULT 0, verified_by INT NULL, verified_at DATETIME NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_vdoc_vendor (vendor_id),
  CONSTRAINT fk_vdoc_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
) ${T}`,
`CREATE TABLE IF NOT EXISTS vendor_articles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_id INT NOT NULL,
  title VARCHAR(500) NOT NULL DEFAULT '',
  subtitle VARCHAR(500) NULL, summary TEXT NULL, body LONGTEXT NULL,
  language ENUM('en','bn') NOT NULL DEFAULT 'en',
  category_id INT NULL, subcategory VARCHAR(120) NULL,
  tags TEXT NULL, featured_image VARCHAR(500) NULL, gallery TEXT NULL, video_url VARCHAR(500) NULL,
  image_caption VARCHAR(500) NULL, image_credit VARCHAR(255) NULL,
  news_source VARCHAR(255) NULL, reporter_name VARCHAR(150) NULL, location VARCHAR(255) NULL,
  seo_title VARCHAR(255) NULL, seo_description TEXT NULL, seo_keywords TEXT NULL,
  status ENUM(${STATUSES}) NOT NULL DEFAULT 'draft',
  content_hash CHAR(64) NULL, revision_no INT NOT NULL DEFAULT 1,
  published_article_id INT NULL, slug VARCHAR(500) NULL,
  assigned_editor_id INT NULL, review_note TEXT NULL,
  scheduled_at DATETIME NULL, submitted_at DATETIME NULL, reviewed_at DATETIME NULL, published_at DATETIME NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vart_published (published_article_id),
  KEY idx_vart_vendor_status (vendor_id, status), KEY idx_vart_status_sub (status, submitted_at),
  KEY idx_vart_hash (content_hash), KEY idx_vart_updated (vendor_id, updated_at),
  CONSTRAINT fk_vart_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT,
  CONSTRAINT fk_vart_cat FOREIGN KEY (category_id) REFERENCES news_categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_vart_pub FOREIGN KEY (published_article_id) REFERENCES news_articles(id) ON DELETE SET NULL
) ${T}`,
`CREATE TABLE IF NOT EXISTS vendor_article_revisions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  article_id INT NOT NULL, revision_no INT NOT NULL, snapshot LONGTEXT NOT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_vrev_article (article_id),
  CONSTRAINT fk_vrev_article FOREIGN KEY (article_id) REFERENCES vendor_articles(id) ON DELETE CASCADE
) ${T}`,
`CREATE TABLE IF NOT EXISTS vendor_article_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  article_id INT NOT NULL, from_status VARCHAR(30) NULL, to_status VARCHAR(30) NOT NULL,
  actor_type ENUM('vendor','admin','system') NOT NULL, actor_id INT NULL, actor_name VARCHAR(150) NULL,
  note TEXT NULL, created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_vhist_article (article_id, created_at),
  CONSTRAINT fk_vhist_article FOREIGN KEY (article_id) REFERENCES vendor_articles(id) ON DELETE CASCADE
) ${T}`,
`CREATE TABLE IF NOT EXISTS vendor_notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_id INT NOT NULL, type VARCHAR(40) NOT NULL, title VARCHAR(255) NOT NULL,
  message TEXT NULL, link VARCHAR(255) NULL, is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_vnotif_vendor (vendor_id, is_read, created_at),
  CONSTRAINT fk_vnotif_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
) ${T}`,
`CREATE TABLE IF NOT EXISTS vendor_activity_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_id INT NULL, actor_type ENUM('vendor','admin','system') NOT NULL, actor_id INT NULL, actor_name VARCHAR(150) NULL,
  action VARCHAR(80) NOT NULL, entity_type VARCHAR(40) NULL, entity_id INT NULL,
  details TEXT NULL, ip VARCHAR(45) NULL, created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_vlog_vendor (vendor_id, created_at), KEY idx_vlog_created (created_at), KEY idx_vlog_action (action)
) ${T}`,
`CREATE TABLE IF NOT EXISTS vendor_media (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_id INT NOT NULL, kind ENUM('image','video') NOT NULL DEFAULT 'image',
  filename VARCHAR(255) NOT NULL, url VARCHAR(500) NOT NULL, original_name VARCHAR(255) NULL,
  mime_type VARCHAR(100) NULL, size INT NOT NULL DEFAULT 0, width INT NULL, height INT NULL,
  caption VARCHAR(500) NULL, alt_text VARCHAR(255) NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_vmedia_vendor (vendor_id, created_at),
  CONSTRAINT fk_vmedia_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
) ${T}`,
`CREATE TABLE IF NOT EXISTS vendor_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_id INT NOT NULL, thread_id INT NULL, sender ENUM('vendor','admin') NOT NULL, sender_name VARCHAR(150) NULL,
  subject VARCHAR(255) NULL, body TEXT NOT NULL, is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_vmsg_vendor (vendor_id, thread_id, created_at),
  CONSTRAINT fk_vmsg_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
) ${T}`,
];

async function ensureVendorSchema(pool) {
  for (const sql of TABLES) await pool.query(sql);
  // additive column (idempotent): admin "request more information" note shown to a pending applicant
  const [[c]] = await pool.query("SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='vendors' AND COLUMN_NAME='info_request'");
  if (!Number(c.n)) await pool.query('ALTER TABLE vendors ADD COLUMN info_request TEXT NULL');
}

module.exports = { ensureVendorSchema };
