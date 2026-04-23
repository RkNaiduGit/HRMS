-- Audit Logs Table
-- Applied automatically on server startup if missing.


CREATE TABLE IF NOT EXISTS audit_logs (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT         DEFAULT NULL,
  user_role  VARCHAR(30) NOT NULL DEFAULT 'anonymous',
  action     VARCHAR(50) NOT NULL COMMENT 'e.g. CREATE, UPDATE, DELETE, APPROVE',
  entity     VARCHAR(50) NOT NULL COMMENT 'e.g. employee, leave, salary',
  entity_id  VARCHAR(50) DEFAULT NULL,
  details    JSON        DEFAULT NULL COMMENT 'Sanitized request body snapshot',
  ip         VARCHAR(64) DEFAULT NULL,
  created_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user  (user_id),
  INDEX idx_entity (entity, entity_id),
  INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
