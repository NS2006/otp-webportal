-- =====================================================================
-- Manual migration: split OTP content, add email notification log,
-- and split retention settings (content in days, history in months).
--
-- Run this ONCE on an existing database BEFORE deploying the new code.
-- (A fresh/empty database does not need it: `npx prisma db push` is enough.)
--
--   1. Back up the database first, e.g.:
--        mysqldump -u <user> -p <database> > backup-before-otp-split.sql
--   2. Run this file against the database, e.g.:
--        mysql -u <user> -p <database> < 2026-12-14_split-otp-content.sql
--   3. Regenerate the Prisma client:  npx prisma generate
--
-- Why not `prisma db push`? Prisma would DROP the code/message columns from
-- `otps` before anything copies them, so every stored OTP code would be lost.
-- This script copies the content first and only drops the old columns after
-- checking that every OTP has its content row.
--
-- Safe to re-run after a partial failure: each step checks the current state.
-- It refuses to run on a database that was already migrated.
-- Works on MySQL 8 and MariaDB 10.4+.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. Guard: only run on the old layout (otps.code still exists)
-- ---------------------------------------------------------------------
SET @old_layout := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'otps' AND COLUMN_NAME = 'code'
);
-- Selecting from a table that does not exist stops the script with an error
-- whose message explains why.
SET @stmt := IF(@old_layout = 1, 'DO 0',
  'SELECT * FROM `ABORTED_already_migrated_otps_code_column_not_found`');
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;


-- ---------------------------------------------------------------------
-- 1. otp_contents: encrypted code & message, 1:1 with otps
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `otp_contents` (
    `otpId` INTEGER NOT NULL,
    `code` TEXT NOT NULL,
    `codeNonce` LONGBLOB NOT NULL,
    `codeAuthTag` LONGBLOB NOT NULL,
    `message` TEXT NULL,
    `messageNonce` LONGBLOB NULL,
    `messageAuthTag` LONGBLOB NULL,

    PRIMARY KEY (`otpId`),
    CONSTRAINT `otp_contents_otpId_fkey` FOREIGN KEY (`otpId`) REFERENCES `otps`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Copy the content of every OTP that does not have a content row yet
INSERT INTO `otp_contents` (`otpId`, `code`, `codeNonce`, `codeAuthTag`, `message`, `messageNonce`, `messageAuthTag`)
SELECT o.`id`, o.`code`, o.`codeNonce`, o.`codeAuthTag`, o.`message`, o.`messageNonce`, o.`messageAuthTag`
FROM `otps` o
WHERE NOT EXISTS (SELECT 1 FROM `otp_contents` c WHERE c.`otpId` = o.`id`);


-- ---------------------------------------------------------------------
-- 2. otp_notifications: one row per email recipient per OTP
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `otp_notifications` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `otpId` INTEGER NOT NULL,
    `userId` INTEGER NULL,
    `recipientName` VARCHAR(255) NOT NULL,
    `recipientEmail` VARCHAR(255) NOT NULL,
    `status` VARCHAR(10) NOT NULL,
    `errorMessage` VARCHAR(255) NULL,
    `smtpMessageId` VARCHAR(255) NULL,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `otp_notifications_otpId_idx`(`otpId`),
    INDEX `otp_notifications_userId_idx`(`userId`),
    PRIMARY KEY (`id`),
    CONSTRAINT `otp_notifications_otpId_fkey` FOREIGN KEY (`otpId`) REFERENCES `otps`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `otp_notifications_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;


-- ---------------------------------------------------------------------
-- 3. system_settings: otpRetentionDays -> otpContentRetentionDays (days)
--    + otpHistoryRetentionMonths (months, default 6)
-- ---------------------------------------------------------------------
SET @has_new_settings := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'system_settings' AND COLUMN_NAME = 'otpContentRetentionDays'
);
SET @stmt := IF(@has_new_settings = 0,
  'ALTER TABLE `system_settings` ADD COLUMN `otpContentRetentionDays` INTEGER NOT NULL DEFAULT 7, ADD COLUMN `otpHistoryRetentionMonths` INTEGER NOT NULL DEFAULT 6',
  'DO 0');
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @has_old_setting := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'system_settings' AND COLUMN_NAME = 'otpRetentionDays'
);
-- Keep the old retention as the content retention, limited to the new allowed range (1-90 days)
SET @stmt := IF(@has_old_setting = 1,
  'UPDATE `system_settings` SET `otpContentRetentionDays` = LEAST(GREATEST(`otpRetentionDays`, 1), 90)',
  'DO 0');
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @stmt := IF(@has_old_setting = 1,
  'ALTER TABLE `system_settings` DROP COLUMN `otpRetentionDays`',
  'DO 0');
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;


-- ---------------------------------------------------------------------
-- 4. Safety check: every OTP must have its content row before the old
--    columns are dropped
-- ---------------------------------------------------------------------
SET @missing_content := (
  SELECT COUNT(*) FROM `otps` o
  LEFT JOIN `otp_contents` c ON c.`otpId` = o.`id`
  WHERE c.`otpId` IS NULL
);
SET @stmt := IF(@missing_content = 0, 'DO 0',
  'SELECT * FROM `ABORTED_some_otps_have_no_content_row_old_columns_not_dropped`');
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;


-- ---------------------------------------------------------------------
-- 5. otps becomes the header table
-- ---------------------------------------------------------------------
ALTER TABLE `otps`
    DROP COLUMN `code`,
    DROP COLUMN `codeNonce`,
    DROP COLUMN `codeAuthTag`,
    DROP COLUMN `message`,
    DROP COLUMN `messageNonce`,
    DROP COLUMN `messageAuthTag`,
    ADD COLUMN `contentPurgedAt` DATETIME(3) NULL AFTER `isRevealed`;


-- ---------------------------------------------------------------------
-- Result
-- ---------------------------------------------------------------------
SELECT
  (SELECT COUNT(*) FROM `otps`)          AS otps,
  (SELECT COUNT(*) FROM `otp_contents`)  AS otp_contents,
  (SELECT COUNT(*) FROM `otp_reveals`)   AS otp_reveals,
  (SELECT COUNT(*) FROM `otp_notifications`) AS otp_notifications;
SELECT * FROM `system_settings`;
