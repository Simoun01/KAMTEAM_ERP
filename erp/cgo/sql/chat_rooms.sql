-- KAM ERP // CGO Chat Rooms (additive migration; safe to import on top of the current DB).
-- Isolated feature: the CGO designates GROUPS where certain clients and employees can talk.
-- No existing table is touched. Rolling back = DROP TABLE on the three tables below.
--
-- Scope model:
--   cgo_chatrooms_tb1   - one row per room (group chat). Created by CGO / managers.
--   cgo_chatmembers_tb1 - membership: each row ties ONE user (staff) OR ONE client to ONE room.
--                         Kind1 = 'STAFF' => Uid1 points to users_tb1.
--                         Kind1 = 'CLIENT' => CLIid1 points to cgo_clients_tb1.
--   cgo_chatmessages_tb1- messages posted in a room, by a user OR by a client (via portal).
--
-- A client only sees the rooms they are a member of (portal side, future work).
-- An employee only sees the rooms they are a member of, plus all rooms if they hold cgo.chat.manage.

SET NAMES utf8mb4;
START TRANSACTION;

CREATE TABLE IF NOT EXISTS `cgo_chatrooms_tb1` (
    `CRMid1`    INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`      INT NOT NULL,                                          -- creator (users_tb1)
    `Name1`     VARCHAR(120) NOT NULL,                                 -- room display name
    `Purpose1`  VARCHAR(300) NULL,                                     -- short description shown in UI
    `Kind1`     VARCHAR(20)  NOT NULL DEFAULT 'Mixed',                 -- Mixed | Internal | Client
    `Status1`   VARCHAR(20)  NOT NULL DEFAULT 'Active',                -- Active | Archived
    `CRMdate1`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_crm_uid` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1` (`Uid1`),
    INDEX `ix_crm_status` (`Status1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cgo_chatmembers_tb1` (
    `CMBid1`     INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CRMid1`     INT NOT NULL,                                         -- room
    `Kind1`      VARCHAR(10) NOT NULL,                                 -- 'STAFF' | 'CLIENT'
    `MemberUid1` INT NULL,                                             -- users_tb1.Uid1  (Kind1='STAFF')
    `CLIid1`     INT NULL,                                             -- cgo_clients_tb1.CLIid1 (Kind1='CLIENT')
    `Role1`      VARCHAR(20) NOT NULL DEFAULT 'Member',                -- Owner | Moderator | Member | ReadOnly
    `Uid1`       INT NOT NULL,                                         -- who added them
    `Status1`    VARCHAR(20) NOT NULL DEFAULT 'Active',                -- Active | Removed
    `CMBdate1`   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_cmb_crm` FOREIGN KEY (`CRMid1`)     REFERENCES `cgo_chatrooms_tb1` (`CRMid1`),
    CONSTRAINT `fk_cmb_u`   FOREIGN KEY (`MemberUid1`) REFERENCES `users_tb1` (`Uid1`),
    CONSTRAINT `fk_cmb_cli` FOREIGN KEY (`CLIid1`)     REFERENCES `cgo_clients_tb1` (`CLIid1`),
    CONSTRAINT `fk_cmb_add` FOREIGN KEY (`Uid1`)       REFERENCES `users_tb1` (`Uid1`),
    INDEX `ix_cmb_room` (`CRMid1`, `Status1`),
    INDEX `ix_cmb_u`    (`MemberUid1`, `Status1`),
    INDEX `ix_cmb_cli`  (`CLIid1`, `Status1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cgo_chatmessages_tb1` (
    `CMSid1`     INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CRMid1`     INT NOT NULL,                                         -- room
    `Uid1`       INT NULL,                                             -- staff author (users_tb1)
    `CLIid1`     INT NULL,                                             -- client author (cgo_clients_tb1)
    `AuthorKind1` VARCHAR(10) NOT NULL,                                -- 'STAFF' | 'CLIENT'
    `Body1`      TEXT NOT NULL,                                        -- message text (plain)
    `Status1`    VARCHAR(20) NOT NULL DEFAULT 'Sent',                  -- Sent | Hidden
    `CMSdate1`   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_cms_crm` FOREIGN KEY (`CRMid1`) REFERENCES `cgo_chatrooms_tb1` (`CRMid1`),
    CONSTRAINT `fk_cms_u`   FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1` (`Uid1`),
    CONSTRAINT `fk_cms_cli` FOREIGN KEY (`CLIid1`) REFERENCES `cgo_clients_tb1` (`CLIid1`),
    INDEX `ix_cms_room` (`CRMid1`, `CMSdate1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

COMMIT;
