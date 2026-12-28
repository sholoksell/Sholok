-- Discount Management. Adds new tables only; no existing table is altered. Safe to run twice.
-- All DATETIME values are UTC (admins work in Asia/Dhaka).
CREATE TABLE IF NOT EXISTS discounts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  description TEXT NULL,
  value_type ENUM('percentage','fixed') NOT NULL,
  value DECIMAL(12,2) NOT NULL,
  provider ENUM('sholok','seller') NOT NULL DEFAULT 'sholok',
  vendor_id INT NULL,
  include_seller_products TINYINT(1) NOT NULL DEFAULT 0,
  funding ENUM('sholok','seller','shared') NOT NULL DEFAULT 'sholok',
  seller_share DECIMAL(5,2) NOT NULL DEFAULT 0,
  customer_scope ENUM('all','specific','groups') NOT NULL DEFAULT 'all',
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  min_purchase DECIMAL(12,2) NULL,
  max_discount DECIMAL(12,2) NULL,
  max_usage INT NULL,
  usage_per_customer INT NULL,
  used_count INT NOT NULL DEFAULT 0,
  priority INT NOT NULL DEFAULT 100,
  stackable TINYINT(1) NOT NULL DEFAULT 0,
  with_coupon TINYINT(1) NOT NULL DEFAULT 1,
  with_flash TINYINT(1) NOT NULL DEFAULT 0,
  state ENUM('draft','published','inactive','paused') NOT NULL DEFAULT 'draft',
  created_by_type ENUM('admin','vendor') NOT NULL,
  created_by_id INT NOT NULL,
  created_by_name VARCHAR(255) NOT NULL,
  created_by_role VARCHAR(30) NOT NULL,
  modified_by_name VARCHAR(255) NULL,
  created_at DATETIME NOT NULL,
  modified_at DATETIME NOT NULL,
  deleted_at DATETIME NULL,
  KEY idx_discounts_live (state, deleted_at, starts_at, ends_at),
  KEY idx_discounts_vendor (vendor_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS discount_targets (
  discount_id INT NOT NULL,
  target_type ENUM('product','category','brand','customer','group') NOT NULL,
  target_id VARCHAR(20) NOT NULL,
  PRIMARY KEY (discount_id, target_type, target_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One row per discount per order. snapshot keeps exactly what was applied, whatever happens to the discount later.
CREATE TABLE IF NOT EXISTS discount_usages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  discount_id INT NOT NULL,
  order_id INT NOT NULL,
  customer_id INT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  sholok_amount DECIMAL(12,2) NOT NULL,
  seller_amount DECIMAL(12,2) NOT NULL,
  funding ENUM('sholok','seller','shared') NOT NULL,
  snapshot LONGTEXT NOT NULL,
  status ENUM('applied','cancelled') NOT NULL DEFAULT 'applied',
  created_at DATETIME NOT NULL,
  UNIQUE KEY uq_usage_order (discount_id, order_id),
  KEY idx_usage_customer (discount_id, customer_id, status),
  KEY idx_usage_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS discount_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  discount_id INT NOT NULL,
  action VARCHAR(30) NOT NULL,
  actor_type ENUM('admin','vendor') NOT NULL,
  actor_id INT NOT NULL,
  actor_name VARCHAR(255) NOT NULL,
  before_data LONGTEXT NULL,
  after_data LONGTEXT NULL,
  created_at DATETIME NOT NULL,
  KEY idx_history_discount (discount_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS discount_settings (
  id TINYINT PRIMARY KEY,
  allow_stacking TINYINT(1) NOT NULL DEFAULT 0,
  allow_with_coupon TINYINT(1) NOT NULL DEFAULT 1,
  allow_with_flash TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO discount_settings (id) VALUES (1);
